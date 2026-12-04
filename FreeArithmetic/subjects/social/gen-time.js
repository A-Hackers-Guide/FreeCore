// Social studies: chronology, amendments, lawmaking and elections.
import { L, mcq, orderQ, num, cap, ordinal, yearText, yearsBetween, centuryOf, centuryText, NAMES } from "./util.js";
import { EVENTS, ERA_NAMES, AMENDMENTS, BILL_STEPS } from "./banks-time.js";
import { ELECTORAL } from "./banks-geo.js";

const G = {};
const evText = (e, showYear, era) => (showYear ? `${e.text} (${e.about ? "about " : ""}${yearText(e.year, era)})` : e.text);

// Personal timeline events for young learners.
const LIFE = [["is born", 0], ["learns to walk", 1], ["starts preschool", 3], ["starts kindergarten", 5], ["learns to ride a bike", 6],
  ["loses a first tooth", 7], ["joins a soccer team", 8], ["goes to summer camp", 9], ["starts middle school", 11]];

function pickEvents(r, era, k, minGap) {
  const pool = EVENTS.filter((e) => e.eras.includes(era));
  for (let t = 0; t < 300; t++) {
    const pick = r.sample(pool, k).sort((a, b) => a.year - b.year);
    let ok = true;
    for (let i = 1; i < pick.length; i++) if (pick[i].year - pick[i - 1].year < minGap) ok = false;
    if (ok) return pick;
  }
  return null;
}

G["soc.timelineOrder"] = {
  lesson: "**Chronological order** means the order in which events happened, from earliest to latest. A **timeline** shows events in order along a line.\n\nWhen years are given, compare them: smaller years came first. Watch out for **BCE** years (Before the Common Era): they count *backward*, so 500 BCE came *before* 200 BCE, and every BCE year came before every CE year.\n\nWhen no years are given, think about cause and effect: a war must begin before it ends, and a document must be written before it can be signed or changed.",
  gen(r, level, p = {}) {
    const era = p.era || "us19";
    const showYears = era === "personal" || level <= 2;
    const k = L(level, [3, 4, 3, 4, 5]);
    if (era === "personal") {
      const name = r.pick(NAMES), born = r.int(2008, 2016);
      const picks = r.sample(LIFE.slice(1), k - 1).sort((a, b) => a[1] - b[1]);
      const items = [LIFE[0], ...picks].map(([t, age]) => ({ text: `${name} ${t} (${born + age})`, year: born + age }));
      const shown = level >= 4 ? items.slice(1) : items;
      const { choices, a } = orderQ(r, shown.map((e) => e.text));
      return { q: `Put the events in ${name}'s life in order, from earliest to latest.`, a, choices, keypad: "choice",
        hints: ["Look at the year in brackets after each event.", "The smallest year happened first."],
        steps: shown.map((e, i) => `${i + 1}. ${e.text}`), data: { era, years: shown.map((e) => e.year), labels: shown.map((e) => e.text) } };
    }
    const minGap = L(level, [8, 4, 6, 3, 2]);
    const evs = pickEvents(r, era, k, minGap) || pickEvents(r, era, k, 1);
    const anyBce = evs.some((e) => e.year < 0);
    const labels = evs.map((e) => evText(e, showYears, anyBce));
    const { choices, a } = orderQ(r, labels);
    return { q: `Put these events from **${ERA_NAMES[era]}** in chronological order, from earliest to latest.`, a, choices, keypad: "choice",
      hints: [showYears ? "Compare the years. BCE years count backward, so a bigger BCE number is earlier." : "Think about causes and effects: what had to happen first?",
        `The earliest event is "${labels[0]}".`],
      steps: evs.map((e, i) => `${i + 1}. ${e.text}: ${e.about ? "about " : ""}${yearText(e.year, e.year < 0 || evs.some((x) => x.year < 0))}.`),
      data: { era, keys: evs.map((e) => e.key), showYears } };
  },
};

G["soc.yearsBetween"] = {
  lesson: "To find how many years passed between two events in the **Common Era** (CE, or AD), subtract the earlier year from the later year: from 1776 to 1865 is 1865 − 1776 = 89 years.\n\nFor two **BCE** years, subtract the smaller number from the larger: from 490 BCE to 323 BCE is 490 − 323 = 167 years.\n\nWhen the span crosses from BCE to CE, **add** the two numbers and then **subtract 1**, because the calendar has **no year 0**: 1 BCE is followed directly by 1 CE. From 44 BCE to 79 CE is 44 + 79 − 1 = 122 years.",
  gen(r, level, p = {}) {
    const era = p.era || "us19";
    if (era === "personal") {
      const span = r.int(L(level, [2, 5, 10, 20, 30]), L(level, [9, 15, 40, 60, 80]));
      const name = r.pick(NAMES), y1 = r.int(level <= 2 ? 1995 : 1920, 2025 - span);
      const y2 = y1 + span;
      const rel = r.pick(["grandmother", "grandfather", "aunt", "uncle", "neighbour"]);
      return { q: `${name}'s ${rel} was born in ${y1}. How old did they turn on their birthday in ${y2}?`, a: num(y2 - y1, { unit: "years" }), unit: "years old", keypad: "num",
        hints: ["Subtract the birth year from the later year.", `${y2} − ${y1}`], steps: [`${y2} − ${y1} = **${y2 - y1}**.`], data: { era, y1, y2 } };
    }
    const pool = EVENTS.filter((e) => e.eras.includes(era));
    let A, B;
    for (let t = 0; t < 300; t++) {
      [A, B] = r.sample(pool, 2).sort((x, y) => x.year - y.year);
      const span = B.year - A.year;
      if (span <= 0) continue;
      if (era === "ancient") {
        const cross = A.year < 0 && B.year > 0;
        if (level >= 4 && !cross) continue;
        if (level <= 2 && (A.year > 0 || B.year > 0)) continue;
      }
      if (level === 1 && span > 60) continue;
      if (level === 5 && span < 40) continue;
      break;
    }
    const ans = yearsBetween(A.year, B.year);
    const both = A.year < 0 || B.year < 0;
    const cross = A.year < 0 && B.year > 0;
    const yt = (y) => yearText(y, both);
    const how = cross ? `${-A.year} + ${B.year} − 1 = ${ans}` : A.year < 0 ? `${-A.year} − ${-B.year} = ${ans}` : `${B.year} − ${A.year} = ${ans}`;
    return { q: `First event: ${A.text} (${A.about ? "about " : ""}${yt(A.year)}).
Second event: ${B.text} (${B.about ? "about " : ""}${yt(B.year)}).
How many years passed between these two events?`,
      a: num(ans, { unit: "years" }), unit: "years", keypad: "num",
      ...(level <= 3 ? { visual: { type: "social-timeline", events: [{ year: A.year, label: yt(A.year) }, { year: B.year, label: yt(B.year) }] } } : {}),
      hints: [cross ? "This span crosses from BCE to CE. Add the two numbers." : A.year < 0 ? "Both years are BCE, which count backward. Subtract the smaller number from the larger." : "Subtract the earlier year from the later year.",
        cross ? "Then subtract 1, because there is no year 0." : `Write it as a subtraction.`],
      steps: [how.replace(/= (\d+)$/, "= **$1**") + " years."], data: { era, a: A.year, b: B.year } };
  },
};

G["soc.century"] = {
  lesson: "A **century** is 100 years. The 1st century CE was the years 1 to 100, the 2nd century was 101 to 200, and so on. Because there was no year 0, a century **ends** on a year ending in 00: the 20th century ran from 1901 to 2000.\n\nShortcut: for most years, take the hundreds part and add 1. The year 1776 → 17 + 1 → the **18th century**. But a year ending in 00 belongs to the century named by its first digits: 1900 → the **19th century**.\n\nBCE centuries count backward the same way: 1 to 100 BCE is the 1st century BCE, 101 to 200 BCE is the 2nd century BCE, so 450 BCE is in the **5th century BCE**.",
  gen(r, level) {
    const mode = level === 4 ? "range" : "which";
    let y;
    if (level === 1) { do { y = r.int(101, 2099); } while (y % 100 === 0); }
    else if (level === 2) y = r.chance(0.5) ? r.int(2, 20) * 100 : r.int(101, 2099);
    else if (level === 3) y = -r.int(1, 3000);
    else y = r.chance(0.5) ? -r.int(1, 3000) : r.int(1, 2100);
    const c = centuryOf(y);
    if (mode === "range") {
      const right = y < 0 ? `${c * 100} BCE to ${c * 100 - 99} BCE` : `${c * 100 - 99} to ${c * 100}`;
      const wrongs = y < 0 ? [`${(c - 1) * 100} BCE to ${(c - 1) * 100 - 99} BCE`, `${(c + 1) * 100} BCE to ${(c + 1) * 100 - 99} BCE`, `${c * 100 - 100} BCE to ${c * 100 - 199} BCE`, `${c * 100 - 99} to ${c * 100}`]
        : [`${c * 100} to ${c * 100 + 99}`, `${c * 100 - 100} to ${c * 100 - 1}`, `${(c + 1) * 100 - 99} to ${(c + 1) * 100}`, `${c * 100 - 99} BCE to ${c * 100} BCE`];
      const { choices, a } = mcq(r, right, wrongs.filter((w) => !/^-|^0 |\b0 BCE| -/.test(w)), 4);
      return { q: `Which years make up **${centuryText(y)}**?`, a, choices, keypad: "choice",
        hints: ["Each century has 100 years and ends on a year ending in 00.", y < 0 ? "BCE years count backward, so the century starts on its biggest number." : `The ${ordinal(c)} century ends in the year ${c * 100}.`],
        steps: [`${cap(centuryText(y))} runs from **${right}**.`], data: { mode, y } };
    }
    return { q: `In which century is the year **${yearText(y, y < 0)}**? (Type the century number.)`, a: num(c), prompt: "century:", keypad: "num",
      hints: [y % 100 === 0 ? "A year ending in 00 is the last year of its century." : "Take the hundreds part of the year and add 1.", y < 0 ? "BCE centuries work the same way, counting backward." : `For example, 1776 is in the 18th century.`],
      steps: [y % 100 === 0 ? `${Math.abs(y)} is the last year of a century: ${Math.abs(y) / 100} hundreds → the ${ordinal(c)}.` : `Hundreds part of ${Math.abs(y)} is ${Math.floor(Math.abs(y) / 100)}; add 1 → ${c}.`,
        `So ${yearText(y, y < 0)} is in **${centuryText(y)}**.`], data: { mode, y } };
  },
};

const amLabel = (n) => `${ordinal(n)} Amendment`;
G["soc.amendment"] = {
  lesson: (p = {}) => (p.set === "all"
    ? "The Constitution has **27 amendments**. The first ten, the **Bill of Rights** (1791), protect individual freedoms. Later amendments expanded rights and changed how government works.\n\nThe **Reconstruction amendments** ended slavery (13th, 1865), made all people born in the U.S. citizens with equal protection (14th, 1868) and barred racial discrimination in voting (15th, 1870). Voting expanded further with direct election of senators (17th), women's suffrage (19th, 1920), the ban on poll taxes (24th, 1964) and the voting age of 18 (26th, 1971).\n\nThe 18th Amendment began Prohibition and the 21st ended it; the 22nd limits presidents to two terms."
    : "The **Bill of Rights** is the first ten amendments to the Constitution, ratified in 1791 to protect people's rights from the government.\n\nThe **1st** protects speech, religion, press, assembly and petition. The **2nd** protects keeping and bearing arms. The **3rd** bans forcing people to house soldiers in peacetime. The **4th** bans unreasonable searches and seizures. The **5th**, **6th**, **7th** and **8th** protect people accused of crimes or involved in trials: no forced self-incrimination, a speedy public trial with a lawyer, juries in civil cases, and no cruel and unusual punishment.\n\nThe **9th** says people keep rights not listed, and the **10th** reserves other powers to the states or the people."),
  gen(r, level, p = {}) {
    const all = p.set === "all";
    const pool = all ? AMENDMENTS : AMENDMENTS.filter((x) => x.n <= 10);
    const am = r.pick(level <= 2 && all ? pool.filter((x) => [1, 2, 4, 5, 13, 14, 15, 19, 26].includes(x.n)) : pool);
    const scenario = !all && level >= 3 && level <= 4 && am.scen;
    const q = scenario ? `${am.scen} Which amendment applies most directly?` : `Which amendment protects or establishes this: **${am.text}**?`;
    const hints = [all && am.n > 10 ? `It was ratified in ${am.year}.` : "Think through the Bill of Rights in order: speech, arms, soldiers, searches, self-incrimination, trial, jury, punishment, unlisted rights, states.",
      `It is ${am.n <= 10 ? "in the Bill of Rights" : "one of the later amendments"}.`];
    const steps = [`The **${amLabel(am.n)}** covers ${am.text}.`];
    if (level === 5) return { q: q + " Type the amendment number.", a: num(am.n), prompt: "Amendment:", keypad: "num", hints, steps, data: { n: am.n, scenario: !!scenario } };
    const near = pool.filter((x) => x !== am).sort((a, b) => Math.abs(a.n - am.n) - Math.abs(b.n - am.n)).map((x) => amLabel(x.n));
    const { choices, a } = mcq(r, amLabel(am.n), level >= 3 ? near.slice(0, 5) : r.shuffle(near), L(level, [3, 4, 4, 5, 5]));
    return { q, a, choices, keypad: "choice", hints, steps, data: { n: am.n, scenario: !!scenario } };
  },
};

G["soc.billOrder"] = {
  lesson: "A **bill** is a proposed law. In Congress, a bill follows a set path.\n\nA member **introduces** the bill. A **committee** studies it, holds hearings and may change it. The **full chamber** debates and votes. Then the **other chamber** must pass the same bill; if the two versions differ, a **conference committee** works out a compromise that both chambers approve. The bill goes to the **President**, who can **sign** it into law or **veto** it.\n\nCongress can **override** a veto with a **two-thirds** vote in both the House and the Senate. Two-thirds of 435 House members is 290 votes (always round up), and two-thirds of 100 senators is 67.",
  gen(r, level, p = {}) {
    const full = !!p.full;
    if (level === 5 && full) {
      const chamber = r.pick(["House", "Senate"]);
      const present = chamber === "House" ? r.int(380, 435) : r.int(80, 100);
      const need = Math.ceil((2 * present) / 3);
      return { q: `The President vetoes a bill. To override, two-thirds of the members present and voting must agree. If ${present} members of the **${chamber}** vote, at least how many must vote to override?`,
        a: num(need), keypad: "num", unit: "votes",
        hints: ["Multiply the number voting by 2, then divide by 3.", "If the result is not a whole number, round up: you cannot have part of a vote."],
        steps: [`${present} × 2 ÷ 3 = ${(2 * present / 3).toFixed(2).replace(/\.00$/, "")}.`, `Round up: **${need}** votes.`], data: { mode: "override", present } };
    }
    const k = Math.min(6, BILL_STEPS.length, L(level, full ? [4, 5, 6, 6, 6] : [3, 4, 5, 5, 6]));
    const idx = level >= 4 || full ? r.sample(BILL_STEPS.map((_, i) => i), k).sort((a, b) => a - b) : r.sample([0, 1, 2, 3, 5, 6], k).sort((a, b) => a - b);
    const items = idx.map((i) => BILL_STEPS[i]);
    const { choices, a } = orderQ(r, items);
    return { q: "Put these steps in how a bill becomes a law in the correct order.", a, choices, keypad: "choice",
      hints: ["A bill must be introduced before anything else happens.", "The President acts only after both chambers have passed the same bill."],
      steps: items.map((s, i) => `${i + 1}. ${s}.`), data: { mode: "order", idx } };
  },
};

const STATE_NAMES = Object.keys(ELECTORAL);
G["soc.electoral"] = {
  lesson: "The President is chosen by the **Electoral College**. Each state gets electors equal to its number of **representatives in the House plus its 2 senators**; Washington, D.C. gets 3. That makes **538** electoral votes in all.\n\nTo win, a candidate needs a **majority**: more than half of 538, which is **270**. In most states, the candidate who wins the state's popular vote takes all of its electoral votes.\n\nThe numbers used here are for the 2024 and 2028 elections, based on the 2020 census. Example: Ohio has 15 representatives + 2 senators = 17 electoral votes.",
  gen(r, level) {
    if (level === 1) {
      const have = r.int(180, 265);
      return { q: `A candidate has won **${have}** electoral votes so far. How many more do they need to reach 270?`, a: num(270 - have), keypad: "num",
        hints: ["A candidate needs 270 electoral votes to win.", `270 − ${have}`], steps: [`270 − ${have} = **${270 - have}**.`], data: { mode: "more", have } };
    }
    if (level === 3) {
      const st = r.pick(STATE_NAMES.filter((s) => s !== "District of Columbia"));
      const reps = ELECTORAL[st] - 2;
      return { q: `${st} has ${reps} member${reps === 1 ? "" : "s"} in the House of Representatives. How many electoral votes does ${st} have?`, a: num(reps + 2), keypad: "num",
        hints: ["Electoral votes = House members + senators.", "Every state has 2 senators."], steps: [`${reps} + 2 = **${reps + 2}** electoral votes.`], data: { mode: "reps", st } };
    }
    if (level === 2 || level === 4) {
      const k = level === 2 ? 3 : r.int(4, 5);
      const sts = r.sample(STATE_NAMES, k);
      const tot = sts.reduce((s, x) => s + ELECTORAL[x], 0);
      const rows = sts.map((s) => [s, ELECTORAL[s]]);
      return { q: `A candidate wins these states. How many electoral votes do they get from them in total?`, a: num(tot), keypad: "num",
        visual: { type: "table", head: ["State", "Electoral votes"], rows },
        hints: ["Add the electoral votes of all the states won.", "Add two at a time to keep it simple."],
        steps: [`${rows.map((x) => x[1]).join(" + ")} = **${tot}**.`], data: { mode: "sum", sts } };
    }
    // Level 5: which single state puts the candidate at 270 or more?
    for (let t = 0; t < 200; t++) {
      const have = r.int(230, 266);
      const need = 270 - have;
      const opts = r.sample(STATE_NAMES, 4);
      const winners = opts.filter((s) => ELECTORAL[s] >= need);
      if (winners.length !== 1) continue;
      const labels = opts.map((s) => `${s} (${ELECTORAL[s]})`);
      const right = labels[opts.indexOf(winners[0])];
      return { q: `A candidate has **${have}** electoral votes. Only one of these states would give them at least 270 by itself. Which one?`,
        a: { kind: "choice", index: labels.indexOf(right) }, choices: labels, keypad: "choice",
        hints: [`They need 270 − ${have} = ${need} more votes.`, `Look for the only state with ${need} or more electoral votes.`],
        steps: [`Needed: 270 − ${have} = ${need}.`, `Only ${winners[0]} has at least ${need} (${ELECTORAL[winners[0]]}), giving ${have + ELECTORAL[winners[0]]}.`, `Answer: **${right}**.`],
        data: { mode: "which", have, opts } };
    }
    throw new Error("electoral L5");
  },
};

export const GENERATORS = G;
