// Social studies: U.S. states, world countries and time zones.
import { L, mcq, multiQ, num, cap } from "./util.js";
import { STATES, US_REGIONS, COUNTRIES, REGIONS6, TZ_CITIES, US_ZONES } from "./banks-geo.js";

const G = {};
const usgrid = (abbr, extra = {}) => ({ type: "social-usgrid", highlight: abbr, ...extra });

G["soc.stateCapital"] = {
  lesson: "Each of the 50 U.S. states has a **capital city**, where the state government meets in the **capitol** building.\n\nThe capital is often **not** the biggest city. New York's capital is Albany, not New York City; California's is Sacramento, not Los Angeles; Illinois's is Springfield, not Chicago; and Texas's is Austin, not Houston.\n\nA good way to learn capitals is region by region, saying the state and capital together: \"Ohio, Columbus; Indiana, Indianapolis.\"",
  gen(r, level, p = {}) {
    const s = r.pick(STATES);
    const text = p.mode === "text" && level >= 3;
    const reverse = p.mode !== "text" && level === 5 && r.chance(0.5);
    const hints = [`${s.name} is in the ${s.region} region (highlighted on the map).`, `The capital of ${s.name} starts with "${s.capital[0]}".`];
    const steps = [`The capital of ${s.name} is **${s.capital}**.`, ...(s.bigCity ? [`(${s.bigCity} is a large city in ${s.name}, but it is not the capital.)`] : [])];
    const visual = usgrid(s.abbr);
    if (text) {
      return { q: level === 5 ? `Type the capital of **${s.name}**.` : `Type the capital of the highlighted state, **${s.name}**.`,
        a: { kind: "text", accept: s.accept }, keypad: "text", ...(level < 5 ? { visual } : {}), hints, steps, data: { key: s.key, mode: "text" } };
    }
    if (reverse) {
      const sameReg = STATES.filter((x) => x.region === s.region && x !== s).map((x) => x.name);
      const { choices, a } = mcq(r, s.name, sameReg, 5);
      return { q: `**${s.capital}** is the capital of which state?`, a, choices, keypad: "choice", hints: [`It is in the ${s.region}.`, `Think of the state's government buildings in ${s.capital}.`], steps,
        data: { key: s.key, mode: "reverse" } };
    }
    const n = L(level, [3, 3, 4, 4, 5]);
    const pool = level >= 3
      ? [s.bigCity, ...STATES.filter((x) => x.region === s.region && x !== s).map((x) => x.capital)].filter(Boolean)
      : STATES.filter((x) => x !== s).map((x) => x.capital);
    const extra = STATES.filter((x) => x !== s).map((x) => x.capital);
    const wr = r.shuffle(pool.filter((w) => !s.accept.includes(w)));
    if (s.bigCity && level >= 3) { wr.splice(wr.indexOf(s.bigCity), 1); wr.unshift(s.bigCity); }
    const opts = [s.capital, ...[...new Set([...wr, ...r.shuffle(extra.slice())])].filter((w) => w !== s.capital).slice(0, n - 1)];
    r.shuffle(opts);
    return { q: `What is the capital of **${s.name}**?`, a: { kind: "choice", index: opts.indexOf(s.capital) }, choices: opts, keypad: "choice", visual, hints, steps,
      data: { key: s.key, mode: "choice" } };
  },
};

G["soc.stateAbbr"] = {
  lesson: "The U.S. Postal Service gives every state a **two-letter abbreviation**, written in capital letters with no period, such as **TX** for Texas and **CA** for California.\n\nMany are simply the first two letters (**AL** Alabama, **CO** Colorado), but watch out for tricky ones: **AK** is Alaska and **AZ** is Arizona; **MI** is Michigan, **MN** Minnesota, **MS** Mississippi, **MO** Missouri, **MA** Massachusetts and **ME** Maine.\n\nTwo-word states usually use the first letter of each word: **NY** New York, **NC** North Carolina, **WV** West Virginia.",
  gen(r, level, p = {}) {
    const s = r.pick(STATES);
    const toName = p.dir === "toName" || (level === 5 && r.chance(0.5));
    const similar = STATES.filter((x) => x !== s && (x.abbr[0] === s.abbr[0] || x.name[0] === s.name[0]));
    const hints = [`Postal abbreviations are two capital letters.`, `It begins with "${toName ? s.name[0] : s.abbr[0]}".`];
    const steps = [`${s.name} = **${s.abbr}**.`];
    if (!toName && level >= 4) {
      return { q: `Type the two-letter postal abbreviation for **${s.name}**.`, a: { kind: "text", accept: [s.abbr], spell: true }, keypad: "text", hints, steps, data: { key: s.key, dir: "toAbbr", mode: "text" } };
    }
    const n = L(level, [3, 3, 4, 4, 5]);
    if (toName) {
      const { choices, a } = mcq(r, s.name, [...r.shuffle(similar.map((x) => x.name)), ...r.shuffle(STATES.map((x) => x.name))], n);
      return { q: `Which state has the postal abbreviation **${s.abbr}**?`, a, choices, keypad: "choice", hints, steps, data: { key: s.key, dir: "toName" } };
    }
    const fake = [s.name.slice(0, 2).toUpperCase(), (s.name[0] + s.name[s.name.length - 1]).toUpperCase()].filter((x) => !STATES.some((y) => y.abbr === x) || true);
    const wr = [...fake, ...similar.map((x) => x.abbr)].filter((x) => x !== s.abbr);
    const { choices, a } = mcq(r, s.abbr, [...r.shuffle(wr), ...r.shuffle(STATES.map((x) => x.abbr))], n);
    return { q: `What is the postal abbreviation for **${s.name}**?`, a, choices, keypad: "choice", hints, steps, data: { key: s.key, dir: "toAbbr" } };
  },
};

G["soc.stateRegion"] = {
  lesson: "The U.S. Census Bureau groups the 50 states into four **regions**.\n\nThe **Northeast** includes New England (Maine, New Hampshire, Vermont, Massachusetts, Rhode Island, Connecticut) plus New York, New Jersey and Pennsylvania. The **Midwest** stretches from Ohio and Michigan to the Dakotas, Nebraska and Kansas. The **South** runs from Delaware and Maryland down to Florida and west to Texas and Oklahoma. The **West** covers the Rocky Mountain and Pacific states, including Alaska and Hawaii.\n\nOn the tile map, each square is a state placed roughly where it is on a real map.",
  gen(r, level) {
    const showRegions = level <= 2;
    if (level >= 4) {
      const reg = r.pick(US_REGIONS);
      const k = level === 4 ? 4 : 5;
      const yes = STATES.filter((s) => s.region === reg), no = STATES.filter((s) => s.region !== reg);
      const ny = r.int(1, k - 1);
      const picks = [...r.sample(yes, ny), ...r.sample(no, k - ny)];
      const { choices, a } = multiQ(r, picks.map((s) => ({ label: s.name, ok: s.region === reg })));
      return { q: `Select **all** the states in the **${reg}** region.`, a, choices, keypad: "choice", visual: { type: "social-usgrid", regions: false },
        hints: ["Find each state on the tile map.", `The ${reg} region is in the ${{ Northeast: "upper right", Midwest: "upper middle", South: "lower right and middle", West: "left side" }[reg]} of the map.`],
        steps: [...choices.map((nm) => { const s = STATES.find((x) => x.name === nm); return `${s.name}: ${s.region}.`; })], data: { mode: "multi", reg, keys: choices } };
    }
    const s = r.pick(STATES);
    const choices = US_REGIONS.slice();
    return { q: `In which U.S. region is **${s.name}** (highlighted)?`, a: { kind: "choice", index: choices.indexOf(s.region) }, choices, keypad: "choice",
      visual: usgrid(s.abbr, { regions: showRegions }),
      hints: ["Look at where the highlighted square sits on the map.", "Northeast: upper right. Midwest: upper middle. South: lower right. West: left side."],
      steps: [`${s.name} is in the **${s.region}**.`], data: { mode: "one", key: s.key } };
  },
};

const tierOk = (c, level) => (level <= 2 ? c.tier === 1 : true);
G["soc.countryCapital"] = {
  lesson: "Every country has a **capital**, the city where its national government is based. Capitals are often, but not always, the largest city: Canada's capital is Ottawa (not Toronto), Australia's is Canberra (not Sydney), Brazil's is Brasília (not São Paulo), and Türkiye's is Ankara (not Istanbul).\n\nA few countries officially have more than one capital. South Africa has three (Pretoria, Cape Town and Bloemfontein), and Bolivia's constitutional capital is Sucre while its government sits in La Paz.\n\nLearning capitals continent by continent, with a map, makes them easier to remember.",
  gen(r, level, p = {}) {
    const conts = p.cont || null;
    const pool = COUNTRIES.filter((c) => !c.noCap && (!conts || conts.includes(c.continent)) && tierOk(c, level));
    const c = r.pick(pool);
    const text = p.mode === "text" && level >= 3;
    const note = c.note ? [c.note] : [];
    const hints = [`${c.name} is in ${c.continent}.`, `Its capital starts with "${c.capital[0]}".`];
    if (text) return { q: `Type the capital of **${c.name}**.`, a: { kind: "text", accept: c.accept }, keypad: "text", hints, steps: [`The capital of ${c.name} is **${c.capital}**.`, ...note], data: { key: c.key, mode: "text" } };
    const n = L(level, [3, 3, 4, 4, 5]);
    if (level === 5 && r.chance(0.5)) {
      const others = COUNTRIES.filter((x) => x !== c && !x.noCap && x.continent === c.continent).map((x) => x.name);
      const { choices, a } = mcq(r, c.name, others, n);
      return { q: `**${c.capital}** is the capital of which country?`, a, choices, keypad: "choice", hints: [`It is in ${c.continent}.`, "Picture the map of that continent."],
        steps: [`${c.capital} is the capital of **${c.name}**.`, ...note], data: { key: c.key, mode: "reverse" } };
    }
    const same = COUNTRIES.filter((x) => x !== c && !x.noCap && x.continent === c.continent).map((x) => x.capital);
    const any = COUNTRIES.filter((x) => x !== c && !x.noCap).map((x) => x.capital);
    const wr = (level >= 3 ? r.shuffle(same).concat(r.shuffle(any)) : r.shuffle(any)).filter((w) => !c.accept.includes(w));
    const { choices, a } = mcq(r, c.capital, wr.slice(0, 12), n);
    return { q: `What is the capital of **${c.name}**?`, a, choices, keypad: "choice", hints, steps: [`The capital of ${c.name} is **${c.capital}**.`, ...note], data: { key: c.key, mode: "choice" } };
  },
};

G["soc.countryContinent"] = {
  lesson: "Every country lies on a continent (some, like Russia and Türkiye, span two). In this practice, **Oceania** means Australia, New Zealand and the Pacific island nations, and the countries of Central America and the Caribbean count as part of **North America**.\n\nUse clues: countries in the Sahara or south of it are in Africa; countries in the Andes or Amazon are in South America; the Arabian Peninsula, India and China are in Asia.\n\nA world map is your best tool: find the country, then see which continent it sits on.",
  gen(r, level, p = {}) {
    const pool = COUNTRIES.filter((c) => !c.noCont && tierOk(c, level));
    if (level === 5 && r.chance(0.5)) {
      const cont = r.pick(REGIONS6);
      const yes = pool.filter((c) => c.continent === cont), no = pool.filter((c) => c.continent !== cont);
      const ny = r.int(1, 3);
      const picks = [...r.sample(yes, ny), ...r.sample(no, 5 - ny)];
      const { choices, a } = multiQ(r, picks.map((c) => ({ label: c.name, ok: c.continent === cont })));
      return { q: `Select **all** the countries in **${cont}**.`, a, choices, keypad: "choice",
        hints: ["Picture each country on a world map.", "Check each one separately."],
        steps: choices.map((nm) => { const c = COUNTRIES.find((x) => x.name === nm); return `${c.name}: ${c.continent}.`; }), data: { mode: "multi", cont, keys: choices } };
    }
    const c = r.pick(pool);
    const { choices, a } = mcq(r, c.continent, REGIONS6, L(level, [3, 3, 4, 5, 5]));
    return { q: `On which continent is **${c.name}**?`, a, choices, keypad: "choice",
      hints: ["Picture the country on a world map.", c.noCap ? "Think about which countries are its neighbours." : `Its capital is ${c.capital}.`],
      steps: [`${c.name} is in **${c.continent}**.`], data: { mode: "one", key: c.key } };
  },
};

// Time helpers: minutes since midnight, day offsets.
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const clock = (mins) => {
  const m = ((mins % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60), mm = m % 60;
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${String(mm).padStart(2, "0")} ${h24 < 12 ? "AM" : "PM"}`;
};
export const dayShift = (mins) => Math.floor(mins / 1440);
const fmtOff = (o) => (o === 0 ? "UTC+0" : `UTC${o > 0 ? "+" : "-"}${Math.floor(Math.abs(o))}${Math.abs(o) % 1 ? ":30" : ""}`);

G["soc.timeZone"] = {
  lesson: (p = {}) => (p.mode === "us"
    ? "The United States has six main **time zones**. From east to west: **Eastern**, **Central**, **Mountain**, **Pacific**, **Alaska** and **Hawaii-Aleutian**. Each zone to the west is **one hour earlier**.\n\nWhen it is 3:00 PM in New York (Eastern), it is 2:00 PM in Chicago (Central), 1:00 PM in Denver (Mountain) and 12:00 PM in Los Angeles (Pacific).\n\nTo convert: count how many zones apart the places are. Going **west**, subtract that many hours; going **east**, add. (These questions use standard time and ignore daylight saving time.)"
    : "Earth is divided into **time zones**, written as offsets from **UTC** (Coordinated Universal Time, the time at 0° longitude). London is UTC+0, Tokyo is UTC+9 and New York is UTC-5 (standard time).\n\nTo convert a time: find the difference between the two offsets. Tokyo − New York = 9 − (−5) = 14 hours, so Tokyo is 14 hours ahead.\n\nAdd hours when going to a place with a bigger offset; subtract when going to a smaller one. If you pass midnight, the **day** changes too. A few places, like India (UTC+5:30), use half-hour offsets. (Daylight saving time is ignored here.)"),
  gen(r, level, p = {}) {
    const us = p.mode === "us";
    let A, B, offA, offB, nameA, nameB, zA = "", zB = "";
    for (let t = 0; t < 100; t++) {
      if (us) {
        const zones = level <= 2 ? US_ZONES.slice(0, 4) : US_ZONES;
        const za = r.pick(zones), zb = r.pick(zones);
        if (za === zb) continue;
        if (level === 1 && Math.abs(za.off - zb.off) !== 1) continue;
        A = za; B = zb; offA = za.off; offB = zb.off; nameA = r.pick(za.cities); nameB = r.pick(zb.cities); zA = ` (${za.key})`; zB = ` (${zb.key})`;
      } else {
        const pool = level >= 5 ? TZ_CITIES : TZ_CITIES.filter((c) => c.off % 1 === 0);
        A = r.pick(pool); B = r.pick(pool);
        if (A.off === B.off) continue;
        if (level <= 2 && (A.off < 0 || B.off < 0)) continue;
        if (level === 5 && A.off % 1 === 0 && B.off % 1 === 0 && r.chance(0.6)) continue;
        offA = A.off; offB = B.off; nameA = A.name; nameB = B.name; zA = ` (${fmtOff(offA)})`; zB = ` (${fmtOff(offB)})`;
      }
      break;
    }
    const diff = offB - offA;
    if (!us && level === 1) {
      const ahead = Math.abs(diff);
      return { q: `${nameA} is ${fmtOff(offA)} and ${nameB} is ${fmtOff(offB)}. How many hours ${diff > 0 ? "ahead of" : "behind"} ${nameA} is ${nameB}?`,
        a: num(ahead, { unit: "hours" }), unit: "hours", keypad: "num",
        hints: ["Subtract the smaller offset from the bigger one.", `${Math.max(offA, offB)} − ${Math.min(offA, offB)}`],
        steps: [`${Math.max(offA, offB)} − ${Math.min(offA, offB)} = **${ahead}** hours.`], data: { mode: "diff", offA, offB } };
    }
    const crossDay = level >= 4;
    let start;
    for (let t = 0; t < 100; t++) {
      start = r.int(0, 23) * 60 + (level >= 3 ? r.pick([0, 15, 30, 45]) : 0);
      const flight = level === 5 ? r.int(2, 12) * 60 : 0;
      const end = start + flight + diff * 60;
      const crosses = end < 0 || end >= 1440;
      if (crossDay ? true : !crosses) break;
    }
    const flight = level === 5 ? (r.int(2, 12) * 60) : 0;
    const end = start + flight + diff * 60;
    const dayIdx = r.int(0, 6);
    const showDay = crossDay;
    const label = (m) => (showDay ? `${DAYS[(dayIdx + dayShift(m) + 7) % 7]} ${clock(m)}` : clock(m));
    const right = label(end);
    const wrongs = [label(end - 2 * diff * 60), label(end + 60), label(end - 60), label(end - diff * 60), ...(showDay ? [`${DAYS[(dayIdx + dayShift(end) + 8) % 7]} ${clock(end)}`, `${DAYS[(dayIdx + dayShift(end) + 6) % 7]} ${clock(end)}`] : [])];
    const { choices, a } = mcq(r, right, wrongs.filter((w) => w !== right), L(level, [3, 4, 4, 4, 5]));
    const startText = label(start);
    const q = flight
      ? `A flight leaves ${nameA}${zA} at ${startText} local time and flies for ${flight / 60} hours to ${nameB}${zB}. What is the local time in ${nameB} when it lands?`
      : `It is ${startText} in ${nameA}${zA}. What time is it in ${nameB}${zB}?`;
    const dirText = diff > 0 ? `${nameB} is ${diff} hour${Math.abs(diff) === 1 ? "" : "s"} ahead` : `${nameB} is ${-diff} hour${Math.abs(diff) === 1 ? "" : "s"} behind`;
    return { q, a, choices, keypad: "choice",
      ...(us && level <= 3 ? { visual: { type: "social-usgrid", zones: true } } : {}),
      hints: [us ? "Each zone to the west is one hour earlier." : `Find the difference: ${fmtOff(offB)} minus ${fmtOff(offA)}.`, `${dirText}.${flight ? " Add the flight time first." : ""}`],
      steps: [...(flight ? [`Landing time in ${nameA} time: ${startText} + ${flight / 60} hours = ${label(start + flight)}.`] : []),
        `${dirText} of ${nameA}.`, `${flight ? label(start + flight) : startText} ${diff > 0 ? "+" : "−"} ${Math.abs(diff)} hour${Math.abs(diff) === 1 ? "" : "s"} = **${right}**.`],
      data: { mode: flight ? "flight" : "convert", offA, offB, start, flight, dayIdx, showDay } };
  },
};

export const GENERATORS = G;
export { DAYS };
