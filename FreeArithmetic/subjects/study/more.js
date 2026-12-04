// FreeArithmetic "Study skills & typing": extra skills (8+ per grade). Generator prefix "sk.", skill ids "sk-".
// Pure ES module, no DOM. Merged into subjects/study/index.js. All content is original.
// Generators here: alphabetical order, guide words, tables of contents & indexes, timetables, picture
// schedules, keyboard rows/hands, charts, sorting & filtering tables, countdowns, free-time planning,
// estimation, typing rates, test scores, GPA, mnemonics, syllogisms & conditionals, "who did it?" puzzles,
// concept banks (more-banks.js) and a study-skills glossary (glossary.js).
import { MBANKS } from "./more-banks.js";
import { GLOSSARY } from "./glossary.js";
import { vocabGen } from "../../engine/vocab.js";

/* =============================================================== helpers */
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const L = (level, arr) => arr[clamp(level | 0, 1, arr.length) - 1];
const D = (level, p) => clamp((level | 0) + ((p && p.tier) || 0), 1, 7);
const sum = (a) => a.reduce((s, x) => s + x, 0);
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const num = (value, extra = {}) => ({ kind: "num", value, ...extra });
const th = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const pad = (m) => String(m).padStart(2, "0");
const fmtT = (t) => { const h24 = Math.floor(t / 60), m = t % 60; return `${h24 % 12 || 12}:${pad(m)} ${h24 < 12 ? "a.m." : "p.m."}`; };
const tAns = (t) => ({ kind: "time", h: Math.floor(t / 60) % 12 || 12, m: t % 60 });
const r2 = (x) => Math.round(x * 100) / 100;
const fmt2 = (x) => String(r2(x));

function choice(r, correct, wrongs, n) {
  const key = (v) => JSON.stringify(v);
  const seen = new Set([key(correct)]), pool = [];
  for (const w of wrongs) { const k = key(w); if (!seen.has(k)) { seen.add(k); pool.push(w); } }
  const opts = [correct, ...r.shuffle(pool).slice(0, Math.max(1, n - 1))];
  r.shuffle(opts);
  return { opts, index: opts.findIndex((o) => key(o) === key(correct)) };
}
function mc(r, { q, correct, wrongs, n = 4, label = (v) => String(v), hints, steps, data, ...extra }) {
  const { opts, index } = choice(r, correct, wrongs, n);
  return { q, a: { kind: "choice", index }, choices: opts.map(label), hints, steps, data: { ...data, correct, opts }, keypad: "choice", ...extra };
}
// fixed-order choices (e.g. Yes / No / Not enough information)
function fixed(q, opts, correct, hints, steps, data, extra = {}) {
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts.slice(), hints, steps, data: { ...data, correct, opts: opts.slice() }, keypad: "choice", ...extra };
}
function pickWindow(r, level, arr) {
  const n = arr.length, w = Math.min(n, Math.max(3, Math.ceil(n * 0.6)));
  const start = Math.round((n - w) * (clamp(level, 1, 5) - 1) / 4);
  return arr[start + r.int(0, w - 1)];
}

const G = {};

/* ================================================= words for ABC order */
export const WORDS = (
  "ant apple apron arm arrow art ask axe bag bake ball band bank barn bat bath batch bead beam bean bear bed bee beet bell belt bench " +
  "berry best bike bird boat bone book boot box brick bridge bring brush bug bus cab cabin cake calm camel camp can candle canoe cap cape " +
  "car card care carrot cart cat catch cave chain chair chalk cheese chest chin city clap class clay cliff clock cloud clown coat comb " +
  "corn cow crab crane crow cup dance dark day deer den desk dime dish dog doll dolphin door dot dove drum duck eagle ear earth echo egg " +
  "elbow elf end fan farm feather fence fern fig fish flag flame flute fog fork fox frog fruit game garden gate gift glass glove goat gold " +
  "goose grape grass gull hat hay hen hill hive home honey hop horse house ice igloo ink jam jar jeans jelly jet jug kettle key king kite " +
  "kitten lace ladder lake lamb lamp land lane leaf lemon lid light lime lion lip lock log map maple marble mask mat match math meal melon " +
  "mint mitt moon moss moth mud mule nail nap nest net night nose note nut oak oar ocean olive orange owl pan panda pancake panel park parrot " +
  "path peach pear pen pencil pig pin pine pink pint plant plate plum pond pony pot puppy queen quilt rabbit rain rake rat ring river road " +
  "robin rock roof rope rose rug sail salad salt sand sandal sandwich seal seed shell ship shoe sky snail snow sock soup spoon star starch " +
  "start stone storm sun swan swing table tack tail tent tiger toad toast tooth top towel toy train tree tulip turtle van vase vest wagon " +
  "wall wand wave web well whale wheat wheel wind window wing wolf yard yarn zebra zip"
).split(/\s+/);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const SORTED = [...new Set(WORDS)].sort(cmp);
const LET = "abcdefghijklmnopqrstuvwxyz";

function pickWords(r, depth, n) {
  if (depth === 0) {
    const byFirst = {};
    for (const w of SORTED) (byFirst[w[0]] = byFirst[w[0]] || []).push(w);
    return r.sample(Object.keys(byFirst), n).map((c) => r.pick(byFirst[c]));
  }
  const groups = {};
  for (const w of SORTED) if (w.length > depth) { const k = w.slice(0, depth); (groups[k] = groups[k] || {}); (groups[k][w[depth]] = groups[k][w[depth]] || []).push(w); }
  const ok = Object.keys(groups).filter((k) => Object.keys(groups[k]).length >= n);
  const g = groups[r.pick(ok)];
  return r.sample(Object.keys(g), n).map((c) => r.pick(g[c]));
}

G["sk.abcOrder"] = {
  lesson: (p = {}) => p.stage === "next"
    ? "The **alphabet** is the letters in a fixed order: A, B, C, D, E and so on, all the way to Z.\n\nTo find the letter that comes **next**, say the alphabet in your head from a letter you know. If you hear \"D, E, F\", the next letter is G.\n\nTo find the letter that comes **before**, say the letters leading up to it: \"... K, L, M\" means L comes just before M.\n\nAlphabet songs and charts on the wall are great helpers while you learn."
    : "Putting words in **alphabetical (ABC) order** means sorting them the way a dictionary does.\n\nFirst look at the **first letter** of each word. The word whose first letter comes earliest in the alphabet goes first: *bird* comes before *frog* because B comes before F.\n\nIf two words start with the same letter, look at the **second letter**: *cake* comes before *cup* because A comes before U. If those match too, move to the third letter, and so on.\n\nA short word that is the start of a longer word comes first: *car* comes before *card*.\n\nClass lists, glossaries and library shelves all use this order, so it is a skill you will use for years.",
  gen(r, level, p = {}) {
    const st = p.stage || "first";
    if (st === "next") {
      const len = L(level, [3, 3, 3, 2, 2]), before = level >= 4 && r.chance(0.6), hi = L(level, [8, 13, 20, 26, 26]);
      let s, ans;
      if (!before) { s = r.int(0, hi - len - 1); ans = s + len; } else { s = r.int(1, hi - len); ans = s - 1; }
      const shown = Array.from({ length: len }, (_, i) => LET[s + i].toUpperCase());
      const A = LET[ans].toUpperCase();
      const wrongs = [ans + 1, ans - 1, ans + 2, ans - 2, ans + 3].filter((x) => x >= 0 && x < 26 && x !== ans).map((x) => LET[x].toUpperCase());
      return mc(r, {
        q: before ? `Which letter comes just **before** these letters?\n\n**___, ${shown.join(", ")}**` : `Which letter comes **next**?\n\n**${shown.join(", ")}, ___**`,
        correct: A, wrongs, n: 3, label: (c) => `**${c}**`,
        hints: ["Sing or say the alphabet slowly.", before ? `Say the letters that lead up to ${shown[0]}.` : `Say the letters after ${shown[len - 1]}.`],
        steps: [before ? `In the alphabet, **${A}** comes just before ${shown[0]}.` : `After ${shown.join(", ")} comes **${A}**.`, `Answer: **${A}**`],
        data: { mode: before ? "before" : "next", start: s, len, letter: A },
      });
    }
    if (st === "order") {
      const n = L(level, [3, 3, 4, 4, 5]), depth = L(level, [0, 0, 0, 1, 1]);
      const ws = pickWords(r, depth, n);
      const opts = r.shuffle(ws.slice());
      const sorted = ws.slice().sort(cmp);
      return {
        q: "Put these words in **ABC order** (first to last).", choices: opts.slice(), a: { kind: "order", order: sorted.map((w) => opts.indexOf(w)) }, keypad: "choice",
        hints: [depth ? "These words start with the same letter, so compare the **second** letters." : "Look at the **first letter** of each word.", "Say the alphabet and stop at each letter you need."],
        steps: [depth ? `Second letters: ${sorted.map((w) => `${w} (${w[1]})`).join(", ")}.` : `First letters: ${sorted.map((w) => `${w} (${w[0]})`).join(", ")}.`, `ABC order: **${sorted.join(", ")}**`],
        data: { words: opts, depth },
      };
    }
    // "first" (k) or "second" (grade 2)
    const n = st === "first" ? L(level, [3, 3, 4, 4, 4]) : L(level, [3, 4, 4, 4, 4]);
    const depth = st === "first" ? 0 : L(level, [0, 1, 1, 1, 2]);
    const last = level >= 3 && r.chance(0.4);
    const ws = pickWords(r, depth, n), sorted = ws.slice().sort(cmp), ans = last ? sorted[n - 1] : sorted[0];
    const pos = depth === 0 ? "first" : depth === 1 ? "second" : "third";
    return mc(r, {
      q: `Which word comes **${last ? "last" : "first"}** in ABC order?`, correct: ans, wrongs: ws.filter((w) => w !== ans), n, label: (w) => w,
      hints: [depth ? `The words share their first ${depth === 1 ? "letter" : "two letters"}, so compare the **${pos}** letter.` : "Compare the **first letter** of each word.", `Which ${pos} letter comes ${last ? "latest" : "earliest"} in the alphabet?`],
      steps: [`${cap(pos)} letters: ${ws.map((w) => `${w} → ${w[depth].toUpperCase()}`).join(", ")}.`, `ABC order: ${sorted.join(", ")}.`, `Answer: **${ans}**`],
      data: { words: ws, depth, last },
    });
  },
};

/* ======================================================== guide words */
G["sk.guideWords"] = {
  lesson: "At the top of every dictionary page are two **guide words**. The left one is the **first** word on the page and the right one is the **last** word on the page.\n\nA word belongs on that page if it comes **after** the first guide word and **before** the last guide word in ABC order.\n\nExample: a page with guide words *lamp* and *lid* would hold *lane* and *leaf*, but not *lake* (it comes before *lamp*) or *light* (it comes after *lid*).\n\nGuide words save time: you can flip pages and only stop when your word fits between them.",
  gen(r, level, p = {}) {
    const d = D(level, p);
    if (p.pages && level >= 3) {
      const sizes = [r.int(3, 6), r.int(3, 6), r.int(3, 6)];
      const start = r.int(2, SORTED.length - sum(sizes) - 3), pn = r.int(20, 400);
      const pages = []; let i = start;
      for (const s of sizes) { pages.push([SORTED[i], SORTED[i + s - 1]]); i += s; }
      const k = r.int(0, 2), a = start + sum(sizes.slice(0, k));
      const word = SORTED[r.int(a + 1, a + sizes[k] - 2)];
      const lab = (j) => `Page ${pn + j} (**${pages[j][0]}** – **${pages[j][1]}**)`;
      return mc(r, {
        q: `On which dictionary page would you find the word **${word}**?`, correct: k, wrongs: [0, 1, 2].filter((x) => x !== k), n: 3, label: lab,
        hints: ["Each page holds the words from its first guide word to its last guide word.", `Find the page where **${word}** comes after the first guide word and before the last one.`],
        steps: [`**${word}** comes after **${pages[k][0]}** and before **${pages[k][1]}**.`, `Answer: **page ${pn + k}**`],
        data: { mode: "page", pages, word, pn },
      });
    }
    const span = d <= 2 ? r.int(8, 14) : d <= 4 ? r.int(4, 8) : r.int(3, 5);
    const i = r.int(4, SORTED.length - span - 5), j = i + span;
    const word = SORTED[r.int(i + 1, j - 1)];
    const near = [i - 1, j + 1, i - 2, j + 2, i - 3, j + 3, i - 4, j + 4].map((x) => SORTED[x]);
    const far = r.sample(SORTED.filter((_, x) => x < i - 4 || x > j + 4), 6);
    const n = d <= 1 ? 3 : 4;
    return mc(r, {
      q: `A dictionary page has the guide words **${SORTED[i]}** and **${SORTED[j]}**. Which word would be on this page?`,
      correct: word, wrongs: d >= 3 ? near : far, n, label: (w) => w,
      hints: [`The word must come **after** ${SORTED[i]} and **before** ${SORTED[j]} in ABC order.`, "Compare letters one at a time, starting with the first letter."],
      steps: [`**${word}** comes after **${SORTED[i]}** and before **${SORTED[j]}**.`, "Each of the other words comes before the first guide word or after the last one.", `Answer: **${word}**`],
      data: { mode: "pick", g1: SORTED[i], g2: SORTED[j], word },
    });
  },
};

/* ===================================== table of contents and index */
const CH_TITLES = ["Seeds and Sprouts", "Rivers on the Move", "Life in a Rock Pool", "How Bridges Stand", "Clouds and Weather", "Night Sky Watching",
  "Busy Bees", "Building a Shelter", "Maps and Compasses", "Animals in Winter", "Volcano Basics", "Simple Machines", "Our Changing Coast",
  "Food from Farms", "Sound and Echoes", "Trees Through the Year", "Light and Shadow", "Tiny Creatures", "Weaving and Knots", "Desert Plants",
  "Storms at Sea", "Ancient Roads", "Caves and Crystals", "Kites and Wind", "Saving Water"];
const BOOKS = ["Outdoor Explorer", "The Curious Builder", "Nature Notebook", "Wonders Close to Home", "Field Guide for Young Scientists", "The Big Book of How"];
const IDX_TERMS = ["ants", "beetles", "bridges", "camels", "caves", "clouds", "comets", "coral", "deserts", "dolphins", "eagles", "fossils", "glaciers", "gravity",
  "hurricanes", "lighthouses", "magnets", "mountains", "owls", "pyramids", "rainbows", "rivers", "salmon", "satellites", "tides", "tornadoes", "volcanoes", "wetlands"];
const fmtPages = (list) => list.map(([a, b]) => (a === b ? String(a) : `${a}–${b}`)).join(", ");

G["sk.toc"] = {
  lesson: (p = {}) => p.stage === "index"
    ? "An **index** is an alphabetical list of topics at the **back** of a nonfiction book. Next to each topic are the pages where it appears.\n\nA dash shows a **range**: *15–17* means pages 15, 16 and 17. A comma separates different places: *8, 22* means page 8 and page 22.\n\nExample: if the index says *volcanoes 12, 40–42*, you could read about volcanoes on page 12 and on pages 40, 41 and 42.\n\nUse the index when you are hunting for one exact fact; use the table of contents when you want a whole chapter."
    : "A **table of contents** is at the **front** of a book. It lists each chapter in order with the page where the chapter **starts**.\n\nA chapter keeps going until the page **before** the next chapter starts. If Chapter 2 starts on page 14 and Chapter 3 starts on page 23, then Chapter 2 is pages 14 to 22, which is 23 − 14 = 9 pages.\n\nTo find which chapter a page belongs to, look for the last chapter that starts **on or before** that page.\n\nReaders use the table of contents to get a quick overview and to jump straight to the part they need.",
  gen(r, level, p = {}) {
    const d = D(level, p);
    const st = p.stage === "mix" ? (r.chance() ? "index" : "toc") : p.stage || "toc";
    const book = r.pick(BOOKS);
    if (st === "toc") {
      const nCh = L(d, [4, 5, 5, 6, 6, 7, 8]);
      const titles = r.sample(CH_TITLES, nCh);
      const starts = []; let pg = r.int(3, 9);
      for (let i = 0; i < nCh; i++) { starts.push(pg); pg += r.int(L(d, [4, 5, 6, 6, 7, 8, 8]), L(d, [9, 12, 15, 18, 22, 25, 30])); }
      const end = pg - 1;
      const rows = titles.map((t, i) => [String(i + 1), t, String(starts[i])]);
      const visual = { type: "table", head: ["Chapter", "Title", "Page"], rows };
      const ask = L(d, ["start", r.pick(["start", "inChapter"]), "inChapter", "length", r.pick(["inChapter", "length"]), r.pick(["inChapter", "length"]), "length"]);
      const k = r.int(0, nCh - 1);
      const head = `Here is the table of contents of *${book}*. The book ends on page ${end}.`;
      if (ask === "start") {
        return { q: `${head}\n\nOn which page does the chapter **${titles[k]}** begin?`, a: num(starts[k]), visual,
          hints: ["Find the chapter title in the table.", "The number in the Page column is where it starts."],
          steps: [`**${titles[k]}** is chapter ${k + 1}.`, `It starts on page **${starts[k]}**.`], data: { ask, titles, starts, end, k } };
      }
      if (ask === "inChapter") {
        const lo = starts[k], hi = k + 1 < nCh ? starts[k + 1] - 1 : end, page = r.int(lo, hi);
        return mc(r, { q: `${head}\n\nPage **${page}** is part of which chapter?`, correct: titles[k], wrongs: titles.filter((t) => t !== titles[k]), n: 4, label: (t) => t, visual,
          hints: ["Find the last chapter that starts on or before that page.", "The next chapter must start after the page."],
          steps: [`**${titles[k]}** starts on page ${lo}${k + 1 < nCh ? ` and the next chapter starts on page ${starts[k + 1]}` : ` and runs to the end of the book (page ${end})`}.`, `${page} is in that range, so the answer is **${titles[k]}**.`],
          data: { ask, titles, starts, end, page } });
      }
      const len = (k + 1 < nCh ? starts[k + 1] : end + 1) - starts[k];
      return { q: `${head}\n\nHow many pages long is chapter ${k + 1}, **${titles[k]}**? (A chapter runs from its first page up to the page before the next chapter starts.)`, a: num(len), visual,
        hints: [k + 1 < nCh ? "Subtract its start page from the start page of the next chapter." : "It is the last chapter, so it runs to the last page of the book.", k + 1 < nCh ? `${starts[k + 1]} − ${starts[k]} = ?` : `Count pages ${starts[k]} to ${end}: ${end} − ${starts[k]} + 1.`],
        steps: [k + 1 < nCh ? `${starts[k + 1]} − ${starts[k]} = ${len}` : `${end} − ${starts[k]} + 1 = ${len}`, `The chapter is **${len}** pages long.`], data: { ask, titles, starts, end, k } };
    }
    // index
    const nE = L(d, [4, 5, 5, 6, 6, 7, 7]);
    const terms = r.sample(IDX_TERMS, nE).sort(cmp);
    const used = new Set(), entries = [];
    for (const t of terms) {
      const list = [], parts = r.int(1, L(d, [2, 2, 3, 3, 3, 3, 3]));
      for (let tries = 0; list.length < parts && tries < 60; tries++) {
        const a = r.int(2, 160), len = r.chance(d >= 3 ? 0.5 : 0.25) ? r.int(1, 4) : 0;
        let clash = false;
        for (let x = a - 1; x <= a + len + 1; x++) if (used.has(x)) clash = true;
        if (clash) continue;
        for (let x = a; x <= a + len; x++) used.add(x);
        list.push([a, a + len]);
      }
      list.sort((x, y) => x[0] - y[0]);
      entries.push({ term: t, pages: list });
    }
    const visual = { type: "table", head: ["Topic", "Pages"], rows: entries.map((e) => [e.term, fmtPages(e.pages)]) };
    const head = `Here is part of the index of *${book}*.`;
    const ask = L(d, ["turn", "turn", "topic", r.pick(["topic", "count"]), "count", r.pick(["turn", "topic", "count"]), "count"]);
    const e = r.pick(entries);
    if (ask === "turn") {
      const mine = []; for (const [a, b] of e.pages) for (let x = a; x <= b; x++) mine.push(x);
      const others = []; for (const o of entries) if (o !== e) for (const [a, b] of o.pages) for (let x = a; x <= b; x++) others.push(x);
      const pg = r.pick(mine);
      return mc(r, { q: `${head}\n\nWhich page could you turn to for information about **${e.term}**?`, correct: pg, wrongs: others, n: 4, label: (x) => `page ${x}`, visual,
        hints: [`Find **${e.term}** in the Topic column.`, "A range like 15–17 includes every page from 15 to 17."],
        steps: [`The index lists **${e.term}** on pages ${fmtPages(e.pages)}.`, `Page **${pg}** is one of them.`], data: { ask, entries, term: e.term } });
    }
    if (ask === "topic") {
      const [a, b] = r.pick(e.pages), pg = r.int(a, b);
      return mc(r, { q: `${head}\n\nWhich topic is covered on page **${pg}**?`, correct: e.term, wrongs: entries.filter((o) => o !== e).map((o) => o.term), n: 4, label: (t) => t, visual,
        hints: ["Look through the Pages column for that page number.", "Remember that a range covers every page between its two ends."],
        steps: [`**${e.term}**: ${fmtPages(e.pages)}.`, `Page ${pg} is listed there, so the answer is **${e.term}**.`], data: { ask, entries, page: pg } });
    }
    const total = sum(e.pages.map(([a, b]) => b - a + 1));
    return { q: `${head}\n\nHow many different pages does the index list for **${e.term}**? (A range such as 15–17 counts every page in it.)`, a: num(total), visual,
      hints: ["Count each single page as 1.", "A range from a to b has b − a + 1 pages."],
      steps: [...e.pages.map(([a, b]) => (a === b ? `Page ${a}: 1 page` : `Pages ${a}–${b}: ${b} − ${a} + 1 = ${b - a + 1} pages`)), `Total: **${total}** pages.`], data: { ask, entries, term: e.term } };
  },
};

/* ======================================================== timetables */
const STOPS = ["Library", "Park Gate", "Market Square", "Hill Road", "Station", "School", "Hospital", "Museum", "Harbour", "Sports Centre"];
G["sk.timetable"] = {
  lesson: "A **timetable** is a table that shows when buses or trains leave each stop. Each **column** is one bus (it moves down the column as it travels), and each **row** is one stop.\n\nTo find when you arrive, find your bus's column, then read down to the row of the stop you want.\n\nTo find how long a journey takes, subtract the start time from the arrival time. Example: leaving at 8:10 a.m. and arriving at 8:45 a.m. takes 35 minutes.\n\nWhen you must arrive by a certain time, look for the **latest** bus that still gets there on time, and leave a little spare time in real life.",
  gen(r, level, p = {}) {
    const d = D(level, p);
    const nS = L(d, [3, 3, 4, 4, 5, 5, 5]), nT = L(d, [3, 3, 4, 4, 4, 5, 5]);
    const stops = r.sample(STOPS, nS);
    let times;
    for (let tries = 0; tries < 50; tries++) {
      const seg = Array.from({ length: nS - 1 }, () => (d <= 2 ? 5 * r.int(1, 4) : r.int(3, 16)));
      const base = 5 * r.int(78, d <= 2 ? 120 : 190), gap = d <= 3 ? r.pick([15, 20, 30]) : 0;
      const deps = []; let t = base;
      for (let k = 0; k < nT; k++) { deps.push(t); t += gap || 5 * r.int(3, 8); }
      times = deps.map((t0) => { const col = [t0]; seg.forEach((s, i) => col.push(col[i] + s + (d >= 5 ? r.pick([0, 0, 2, 5]) : 0))); return col; });
      let mono = true;
      for (let s = 0; s < nS; s++) for (let k = 1; k < nT; k++) if (times[k][s] <= times[k - 1][s]) mono = false;
      if (mono && times[nT - 1][nS - 1] < 23 * 60) break;
    }
    const names = Array.from({ length: nT }, (_, k) => `Bus ${k + 1}`);
    const visual = { type: "table", head: ["Stop", ...names], rows: stops.map((s, i) => [s, ...times.map((col) => fmtT(col[i]))]) };
    const ask = L(d, ["arrive", "duration", "latest", "wait", r.pick(["arrive", "duration", "latest", "wait"]), r.pick(["latest", "wait"]), r.pick(["latest", "wait", "duration"])]);
    const a = r.int(0, nS - 2), b = r.int(a + 1, nS - 1), k = r.int(0, nT - 1);
    const head = "Use the bus timetable. Each column is one bus; the buses run exactly on time.";
    if (ask === "arrive") {
      return { q: `${head}\n\nYou catch **${names[k]}** at **${stops[a]}** at ${fmtT(times[k][a])}; what time do you reach **${stops[b]}**?`, a: tAns(times[k][b]), keypad: "time", visual,
        hints: [`Stay in the ${names[k]} column.`, `Read down to the ${stops[b]} row.`],
        steps: [`${names[k]} reaches ${stops[b]} at **${fmtT(times[k][b])}**.`], data: { ask, times, a, b, k } };
    }
    if (ask === "duration") {
      const m = times[k][b] - times[k][a];
      return { q: `${head}\n\nHow many minutes does **${names[k]}** take to go from **${stops[a]}** to **${stops[b]}**?`, a: num(m, { unit: "minutes" }), unit: "minutes", visual,
        hints: [`Find when ${names[k]} leaves ${stops[a]} and when it reaches ${stops[b]}.`, "Count on from the first time to the second."],
        steps: [`${fmtT(times[k][a])} to ${fmtT(times[k][b])} is ${m} minutes.`, `Answer: **${m}** minutes`], data: { ask, times, a, b, k } };
    }
    if (ask === "latest") {
      const arr = times.map((col) => col[b]);
      const kk = r.int(0, nT - 1);
      const gapNext = kk + 1 < nT ? arr[kk + 1] - arr[kk] : 20;
      const T = arr[kk] + r.int(0, gapNext - 1);
      return mc(r, { q: `${head}\n\nTo be at **${stops[b]}** by **${fmtT(T)}**, what is the **latest** time you can leave **${stops[a]}**?`,
        correct: times[kk][a], wrongs: times.map((col) => col[a]), n: Math.min(nT, 4), label: fmtT, visual,
        hints: [`Look along the ${stops[b]} row for buses that arrive at ${fmtT(T)} or earlier.`, "Of those buses, choose the one that leaves last."],
        steps: [`${names[kk]} reaches ${stops[b]} at ${fmtT(arr[kk])}, which is in time${kk + 1 < nT ? `; ${names[kk + 1]} arrives at ${fmtT(arr[kk + 1])}, which is too late` : ""}.`, `So leave ${stops[a]} at **${fmtT(times[kk][a])}**.`],
        data: { ask, times, a, b, T } });
    }
    // wait
    const kk = r.int(1, nT - 1), lo = times[kk - 1][a], hi = times[kk][a], X = r.int(lo + 1, hi - 1);
    return { q: `${head}\n\nYou get to **${stops[a]}** at **${fmtT(X)}**, just after a bus has left. How many minutes must you wait for the next bus?`, a: num(hi - X, { unit: "minutes" }), unit: "minutes", visual,
      hints: [`Look along the ${stops[a]} row for the first time after ${fmtT(X)}.`, "Count the minutes from your arrival to that time."],
      steps: [`The next bus leaves ${stops[a]} at ${fmtT(hi)}.`, `${fmtT(X)} to ${fmtT(hi)} is **${hi - X}** minutes.`], data: { ask, times, a, X } };
  },
};

/* =================================================== picture schedules */
export const ROUTINES = [
  ["morning", [["⏰", "wake up"], ["🚿", "wash"], ["👕", "get dressed"], ["🥣", "eat breakfast"], ["🪥", "brush teeth"], ["🎒", "pack your bag"], ["🚌", "ride the bus"]]],
  ["school day", [["👋", "say hello"], ["📖", "story time"], ["✏️", "writing"], ["🍎", "snack"], ["🛝", "play outside"], ["🔢", "number games"], ["🎨", "painting"], ["🧹", "clean up"], ["🏠", "go home"]]],
  ["evening", [["🍝", "eat dinner"], ["🧸", "tidy toys"], ["🛁", "take a bath"], ["👖", "put on pyjamas"], ["📚", "read a book"], ["🛏️", "go to sleep"]]],
  ["park trip", [["🧢", "put on a hat"], ["🚶", "walk to the park"], ["🦆", "feed the ducks"], ["🛝", "go down the slide"], ["🧃", "have a drink"], ["🏡", "walk home"]]],
];
const actLabel = (x) => `${x[0]} ${x[1]}`;
G["sk.picSchedule"] = {
  lesson: "A **picture schedule** shows the plan for the day, one step at a time, from top to bottom.\n\nThe step at the top happens **first**. The step at the bottom happens **last**. The step under another one happens **after** it, and the step above happens **before** it.\n\nExample: if the schedule says *snack*, then *play outside*, then *story time*, you play outside after snack and before story time.\n\nChecking the schedule helps you know what is coming next, so changes feel less surprising.",
  gen(r, level, p = {}) {
    const d = D(level, p);
    const [name, all] = r.pick(ROUTINES);
    const k = Math.min(all.length, L(d, [3, 4, 4, 5, 5, 6, 6]));
    const s = r.int(0, all.length - k), items = all.slice(s, s + k);
    const visual = { type: "table", head: ["Step", "What we do"], rows: items.map((x, i) => [String(i + 1), actLabel(x)]) };
    const ask = L(d, [r.pick(["first", "last"]), "after", "before", r.pick(["after", "before", "two"]), "two", r.pick(["two", "before"]), "two"]);
    let i, ans, q;
    if (ask === "first") { ans = 0; q = "What do we do **first**?"; }
    else if (ask === "last") { ans = k - 1; q = "What do we do **last**?"; }
    else if (ask === "after") { i = r.int(0, k - 2); ans = i + 1; q = `What do we do right **after** ${actLabel(items[i])}?`; }
    else if (ask === "before") { i = r.int(1, k - 1); ans = i - 1; q = `What do we do right **before** ${actLabel(items[i])}?`; }
    else { i = r.int(0, k - 3); ans = i + 2; q = `What do we do **two steps after** ${actLabel(items[i])}?`; }
    return mc(r, {
      q: `Look at the ${name} schedule.\n\n${q}`, correct: actLabel(items[ans]), wrongs: items.filter((_, j) => j !== ans && j !== i).map(actLabel), n: Math.min(3 + (d >= 4 ? 1 : 0), k - (i === undefined ? 0 : 1)), label: (x) => x, visual,
      hints: ["The schedule goes from top (first) to bottom (last).", i === undefined ? "Look at the very top or the very bottom." : `Find ${actLabel(items[i])}, then move ${ask === "before" ? "up one step" : ask === "two" ? "down two steps" : "down one step"}.`],
      steps: [i === undefined ? `Step ${ans + 1} is ${actLabel(items[ans])}.` : `${actLabel(items[i])} is step ${i + 1}; step ${ans + 1} is ${actLabel(items[ans])}.`, `Answer: **${actLabel(items[ans])}**`],
      data: { items: items.map(actLabel), ask, i: i === undefined ? -1 : i },
    });
  },
};

/* ================================================== keyboard rows & hands */
const KB_ROWS = ["`1234567890-=", "qwertyuiop[]", "asdfghjkl;'", "zxcvbnm,./"];
const ROW_NAMES = ["number row", "top row", "home row", "bottom row"];
export const LEFT_KEYS = "`12345qwertasdfgzxcvb", RIGHT_KEYS = "67890-=yuiop[]hjkl;'nm,./";
const rowOf = (k) => KB_ROWS.findIndex((row) => row.includes(k));
const KN = { ";": "semicolon (;)", "'": "apostrophe (')", ",": "comma (,)", ".": "full stop (.)", "/": "slash (/)", "[": "left bracket ([)", "]": "right bracket (])", "-": "minus (-)", "=": "equals (=)", "`": "backtick (`)" };
const keyName = (k) => KN[k] || k.toUpperCase();
export const LEFT_WORDS = "bad bag bear beat bed best brave cab cafe card care cart case cast cat crab crew dare dear deer draft dress drew east egg era face fact fade far fast fear feet few gas gate gave grab grass great greet raft rag rare rat raw read rest safe sat saw sea seat set star start stew tax tea test tree vase vast wade war was wave wax web west".split(" ");
export const RIGHT_WORDS = "hill him hip hook hop hum ill inn ion jolly join joy kiln kin lily link lion lip loop lump mill milk mink mom monk moon noon nil oil only onion pin pink pull pulp pump puppy union yolk you yum hymn".split(" ");
const usesBoth = (w) => [...w].some((c) => LEFT_KEYS.includes(c)) && [...w].some((c) => RIGHT_KEYS.includes(c));
const BOTH_WORDS = SORTED.filter(usesBoth);
const LOOK = [["b", "d", "p", "q"], ["m", "n", "w"], ["i", "l", "j"], ["u", "v", "y"]];

G["sk.keyRow"] = {
  lesson: (p = {}) => p.stage === "match"
    ? "The letters printed on keyboard keys are **capital letters**, like A, B and C. Pressing a key types the small letter unless you hold Shift.\n\nSo to type a small **m**, you press the key that shows **M**.\n\nSome letters look alike, like **b** and **d**, or **m** and **n**. Look carefully at which way the letter faces before you press.\n\nPractise by finding the letters of your own name on a keyboard."
    : "Touch typists split the keyboard down the middle. The **left hand** types Q W E R T, A S D F G, Z X C V B (and 1 to 5). The **right hand** types Y U I O P, H J K L ;, N M , . / (and 6 to 0).\n\nThe keys are also arranged in **rows**: the **number row** at the top, then the **top row** (Q W E R T Y...), the **home row** (A S D F G H J K L) where your fingers rest, and the **bottom row** (Z X C V B N M).\n\nExample: the word *cat* uses C, A and T, so it is typed with the left hand only, while *you* is typed with the right hand only.\n\nKnowing which hand and row a key lives in is the first step to typing without looking.",
  gen(r, level, p = {}) {
    const st = p.stage || "hand";
    const lab = (k) => `**${keyName(k)}**`;
    if (st === "match") {
      let letter, wrongs;
      if (level <= 2) { letter = r.pick("aeiostcmhrgk".split("")); wrongs = r.shuffle("bfjlnpuvwxyz".split("")); }
      else { const g = r.pick(LOOK); letter = r.pick(g); wrongs = [...r.shuffle(g.filter((c) => c !== letter)), ...r.shuffle("aefhkrst".split(""))]; }
      return mc(r, { q: `Which key do you press to type the small letter **${letter}**?`, correct: letter, wrongs, n: 3, label: (c) => `key **${c.toUpperCase()}**`,
        visual: { type: "study-keyboard" },
        hints: ["Keys show capital letters.", `The capital of ${letter} is ${letter.toUpperCase()}.`],
        steps: [`Small **${letter}** and capital **${letter.toUpperCase()}** are the same letter.`, `Press the **${letter.toUpperCase()}** key.`], data: { mode: st, letter } });
    }
    if (st === "row") {
      if (level >= 5) {
        const k = r.pick("qwertyuiopasdfghjklzxcvbnm".split("")), ri = rowOf(k);
        const same = r.pick(KB_ROWS[ri].split("").filter((c) => c !== k && /[a-z]/.test(c)));
        const others = KB_ROWS.filter((_, i) => i !== ri && i !== 0).join("").split("").filter((c) => /[a-z]/.test(c));
        return mc(r, { q: `Which key is on the **same row** as **${keyName(k)}**?`, correct: same, wrongs: r.sample(others, 6), n: 4, label: lab,
          visual: { type: "study-keyboard", highlight: [k] },
          hints: [`${keyName(k)} is on the ${ROW_NAMES[ri]}.`, "Look along that row from left to right."],
          steps: [`${keyName(k)} and ${keyName(same)} are both on the **${ROW_NAMES[ri]}**.`], data: { mode: "same", key: k } });
      }
      const pool = L(level, ["qwertyuiopasdfghjkl", "qwertyuiopasdfghjklzxcvbnm", "qwertyuiopasdfghjklzxcvbnm1234567890", "qwertyuiopasdfghjklzxcvbnm1234567890;,./"]);
      const k = r.pick(pool.split("")), ri = rowOf(k);
      return mc(r, { q: `Which row is the **${keyName(k)}** key on?`, correct: ROW_NAMES[ri], wrongs: ROW_NAMES, n: 4, label: cap,
        visual: { type: "study-keyboard" },
        hints: ["From the top: number row, top row, home row, bottom row.", "The home row is where your fingers rest: A S D F G H J K L."],
        steps: [`**${keyName(k)}** is on the **${ROW_NAMES[ri]}**.`], data: { mode: st, key: k } });
    }
    if (st === "oneHand") {
      const left = r.chance();
      const word = r.pick(left ? (level <= 2 ? LEFT_WORDS.filter((w) => w.length <= 4) : LEFT_WORDS) : (level <= 2 ? RIGHT_WORDS.filter((w) => w.length <= 4) : RIGHT_WORDS));
      const wrongs = r.sample(BOTH_WORDS.filter((w) => (level >= 4 ? Math.abs(w.length - word.length) <= 1 : true)), 6);
      return mc(r, { q: `Which word can you type using **only your ${left ? "left" : "right"} hand** (in touch typing)?`, correct: word, wrongs, n: L(level, [3, 3, 4, 4, 4]), label: (w) => `**${w}**`,
        hints: ["Left hand: Q W E R T, A S D F G, Z X C V B. Right hand: Y U I O P, H J K L, N M.", "Check every letter of each word."],
        steps: [`Every letter of **${word}** (${[...word].map((c) => c.toUpperCase()).join(", ")}) is a ${left ? "left" : "right"}-hand key.`, "Each other word has at least one letter for the other hand."],
        data: { mode: st, word, left } });
    }
    // hand
    if (level >= 4) {
      const right = r.chance();
      const pick = (s) => s.split("").filter((c) => /[a-z]/.test(c));
      const k = r.pick(pick(right ? RIGHT_KEYS : LEFT_KEYS));
      const wrongs = r.sample(pick(right ? LEFT_KEYS : RIGHT_KEYS), 5);
      return mc(r, { q: `Which of these letters is typed with your **${right ? "right" : "left"} hand**?`, correct: k, wrongs, n: 4, label: lab,
        ...(level === 4 ? { visual: { type: "study-keyboard" } } : {}),
        hints: ["Imagine a line down the middle of the keyboard between T/Y, G/H and B/N.", `${right ? "Right" : "Left"}-hand keys are on the ${right ? "right" : "left"} of that line.`],
        steps: [`**${keyName(k)}** is on the ${right ? "right" : "left"} side of the keyboard.`], data: { mode: "which", key: k, right } });
    }
    const pool = L(level, ["asdfjkl", "asdfghjklqwertyuiop", "qwertyuiopasdfghjklzxcvbnm"]);
    const k = r.pick(pool.split("")), right = RIGHT_KEYS.includes(k);
    return fixed(`In touch typing, which hand types the **${keyName(k)}** key?`, ["Left hand", "Right hand"], right ? "Right hand" : "Left hand",
      ["The left hand types the left half of the keyboard: Q W E R T, A S D F G, Z X C V B.", "The right hand types Y U I O P, H J K L, N M."],
      [`**${keyName(k)}** is on the ${right ? "right" : "left"} half of the keyboard.`, `So the **${right ? "right" : "left"} hand** types it.`], { mode: st, key: k }, { visual: { type: "study-keyboard", highlight: [k] } });
  },
};

/* ======================================================= reading charts */
const PICTO = [["🍎 apples", "🍌 bananas", "🍇 grapes", "🍓 strawberries"], ["🐶 dogs", "🐱 cats", "🐟 fish", "🐰 rabbits"], ["☀️ sunny", "🌧️ rainy", "☁️ cloudy", "❄️ snowy"]];
const PICTO_Q = ["Children chose their favourite fruit.", "Children voted for their favourite pet.", "The class recorded the weather each day."];
const DAYS5 = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const VENN_SETS = [["play football", "play chess"], ["like cats", "like dogs"], ["have a bike", "have a scooter"], ["read comics", "read novels"], ["take art", "take music"]];
const PIE_CATS = ["walk", "bus", "car", "bike", "scooter"];
function uniqueExt(values, max) { const m = max ? Math.max(...values) : Math.min(...values); return values.filter((v) => v === m).length === 1; }

G["sk.chartRead"] = {
  lesson: (p = {}) => ({
    picto: "A **pictograph** uses little pictures to show amounts. The **key** tells you what one picture stands for.\n\nIf the key says one star = 1 child, count the stars. If one star = 2 children, count the stars and then count by twos.\n\nExample: 4 stars with a key of 2 means 2, 4, 6, 8 children.\n\nThe row with the most pictures shows the biggest amount.",
    bars: "A **bar graph** uses bars of different heights to compare amounts. Read the number at the top of a bar by looking across to the scale.\n\nThe tallest bar is the **most**; the shortest is the **least**. To find **how many more**, subtract the smaller amount from the bigger one. To find a **total**, add all the bars.\n\nExample: if Kai read 25 minutes on Monday and 15 on Tuesday, he read 10 more minutes on Monday and 40 minutes altogether.",
    venn: "A **Venn diagram** sorts things into overlapping circles. Each circle is a group. The **overlap** in the middle holds things that belong to **both** groups.\n\nThe number in the part of a circle outside the overlap counts things in **only** that group. The number outside both circles counts things in **neither** group.\n\nExample: if 6 students play football only, 4 play chess only and 3 play both, then 6 + 3 = 9 students play football altogether.\n\nVenn diagrams are a popular **graphic organiser** for comparing two things.",
    pie: "A **circle graph** (pie chart) shows how a whole is split into parts. Each slice is a **percent** of the whole, and all the slices add up to 100%.\n\nTo turn a percent into a number of people, find that percent of the total: 25% of 80 students is 80 × 25 ÷ 100 = 20 students.\n\nThe biggest slice is the most common choice.",
    line: "A **line graph** shows how something changes over time. Each point is one measurement and the line joins them in order.\n\nA line going **up** means an increase; going **down** means a decrease. The steepest part shows the biggest change.\n\nTo find a **percent change**, divide the change by the starting value and multiply by 100. Example: a score rising from 60 to 75 is a change of 15, and 15 ÷ 60 × 100 = 25%.",
  })[p.stage || "bars"],
  gen(r, level, p = {}) {
    const st = p.stage || "bars", d = D(level, p);
    if (st === "picto") {
      const ti = r.int(0, PICTO.length - 1), labels = r.sample(PICTO[ti], L(d, [3, 3, 3, 4, 4, 4, 4])), key = d >= 5 ? 2 : 1;
      let values;
      for (let t = 0; t < 50; t++) { values = labels.map(() => key * r.int(1, L(d, [4, 5, 6, 6, 5, 6, 7]))); if (uniqueExt(values, true) && uniqueExt(values, false) && new Set(values).size === values.length) break; }
      const visual = { type: "pictograph", labels, values, key, icon: "star" };
      const ask = L(d, ["most", "count", "least", "more", "count", "more", "more"]);
      const keyTxt = key === 1 ? "Each ⭐ stands for 1." : "Each ⭐ stands for 2.";
      if (ask === "most" || ask === "least") {
        const m = ask === "most" ? Math.max(...values) : Math.min(...values), ans = labels[values.indexOf(m)];
        return mc(r, { q: `${PICTO_Q[ti]} ${keyTxt}\n\nWhich has the **${ask === "most" ? "most" : "fewest"}**?`, correct: ans, wrongs: labels, n: Math.min(labels.length, 3), label: (x) => x, visual,
          hints: [`Look for the row with the ${ask === "most" ? "most" : "fewest"} stars.`, "Count the stars in each row."],
          steps: [`${ans} has ${m / key} stars, the ${ask === "most" ? "most" : "fewest"}.`, `Answer: **${ans}**`], data: { ask, labels, values } });
      }
      const i = r.int(0, labels.length - 1);
      if (ask === "count") {
        return { q: `${PICTO_Q[ti]} ${keyTxt}\n\nHow many for **${labels[i]}**?`, a: num(values[i]), visual,
          hints: [`Count the stars next to ${labels[i]}.`, key === 1 ? "Each star is 1." : "Count by twos: 2, 4, 6, ..."],
          steps: [`${values[i] / key} stars${key === 2 ? ` × 2 = ${values[i]}` : ""}.`, `Answer: **${values[i]}**`], data: { ask, labels, values, i } };
      }
      const j = values.indexOf(Math.min(...values)), i2 = values.indexOf(Math.max(...values));
      return { q: `${PICTO_Q[ti]} ${keyTxt}\n\nHow many **more** for ${labels[i2]} than for ${labels[j]}?`, a: num(values[i2] - values[j]), visual,
        hints: ["Find both amounts first.", "Subtract the smaller amount from the bigger one."],
        steps: [`${labels[i2]}: ${values[i2]}; ${labels[j]}: ${values[j]}.`, `${values[i2]} − ${values[j]} = **${values[i2] - values[j]}**`], data: { ask, labels, values, i: i2, j } };
    }
    if (st === "bars") {
      const n = L(d, [3, 4, 5, 5, 5, 5, 5]), labels = DAYS5.slice(0, n), step = d <= 2 ? 1 : 5, top = d <= 2 ? 10 : L(d, [10, 10, 40, 50, 60, 60, 60]) / 5;
      let values;
      for (let t = 0; t < 60; t++) { values = labels.map(() => step * r.int(1, top)); if (uniqueExt(values, true) && uniqueExt(values, false)) break; }
      const who = r.pick(["Ava", "Kai", "Noor", "Leo", "Mina", "Sol"]), unit = step === 1 ? "pages" : "minutes";
      const visual = { type: "bars", labels, values, title: `${who}'s reading`, yLabel: unit };
      const ask = L(d, ["most", "value", "diff", "total", r.pick(["diff", "total", "above"]), "above", "above"]);
      const head = `The bar graph shows how many ${unit} ${who} read each school day.`;
      if (ask === "most") {
        const most = r.chance(), m = most ? Math.max(...values) : Math.min(...values), ans = labels[values.indexOf(m)];
        return mc(r, { q: `${head}\n\nOn which day did ${who} read the **${most ? "most" : "least"}**?`, correct: ans, wrongs: labels, n: Math.min(n, 4), label: (x) => x, visual,
          hints: [`Find the ${most ? "tallest" : "shortest"} bar.`, "Read the day under it."], steps: [`${ans}: ${m} ${unit}.`, `Answer: **${ans}**`], data: { ask, labels, values, most } });
      }
      const i = r.int(0, n - 1);
      if (ask === "value") return { q: `${head}\n\nHow many ${unit} did ${who} read on **${labels[i]}**?`, a: num(values[i]), visual, hints: [`Find the ${labels[i]} bar.`, "Look across from its top to the scale."], steps: [`The ${labels[i]} bar reaches ${values[i]}.`, `Answer: **${values[i]}**`], data: { ask, labels, values, i } };
      if (ask === "diff") {
        let j = r.int(0, n - 2); if (j >= i) j++;
        const hi = values[i] >= values[j] ? i : j, lo = hi === i ? j : i;
        if (values[hi] === values[lo]) return { q: `${head}\n\nHow many ${unit} did ${who} read on **${labels[i]}**?`, a: num(values[i]), visual, hints: [`Find the ${labels[i]} bar.`, "Look across to the scale."], steps: [`Answer: **${values[i]}**`], data: { ask: "value", labels, values, i } };
        return { q: `${head}\n\nHow many more ${unit} did ${who} read on **${labels[hi]}** than on **${labels[lo]}**?`, a: num(values[hi] - values[lo]), visual,
          hints: ["Read both bars.", "Subtract the smaller amount from the larger."], steps: [`${values[hi]} − ${values[lo]} = **${values[hi] - values[lo]}**`], data: { ask, labels, values, i: hi, j: lo } };
      }
      if (ask === "total") return { q: `${head}\n\nHow many ${unit} did ${who} read **altogether**?`, a: num(sum(values)), visual, hints: ["Read every bar.", "Add all the amounts."], steps: [`${values.join(" + ")} = **${sum(values)}**`], data: { ask, labels, values } };
      let V; for (let t = 0; t < 30; t++) { V = step * r.int(1, top) + (step === 5 ? 2 : 0); if (!values.includes(V)) break; }
      if (step === 1) V = r.int(1, top) + 0.5;
      const cnt = values.filter((v) => v > V).length;
      return { q: `${head}\n\nOn how many days did ${who} read **more than ${V}** ${unit}?`, a: num(cnt), visual,
        hints: [`Imagine a line across the graph at ${V}.`, "Count the bars that reach above it."], steps: [`Days above ${V}: ${labels.filter((_, k) => values[k] > V).join(", ") || "none"}.`, `Answer: **${cnt}**`], data: { ask, labels, values, V } };
    }
    if (st === "venn") {
      const [A, B] = r.pick(VENN_SETS), top = L(d, [9, 12, 15, 20, 25, 30, 30]);
      const a = r.int(1, top), b = r.int(1, top), ab = r.int(1, top), out = r.int(1, top);
      const showOut = d >= 3;
      const visual = { type: "venn", sets: [A, B], regions: showOut ? { a: String(a), b: String(b), ab: String(ab), out: String(out) } : { a: String(a), b: String(b), ab: String(ab) } };
      const asks = showOut ? ["both", "onlyA", "totalA", "either", "neither", "total"] : ["both", "onlyA", "totalA", "either"];
      const ask = d <= 1 ? r.pick(["both", "onlyA"]) : d <= 2 ? r.pick(asks.slice(0, 3)) : r.pick(asks.slice(2));
      const ans = { both: ab, onlyA: a, totalA: a + ab, either: a + b + ab, neither: out, total: a + b + ab + out }[ask];
      const txt = { both: `How many students **${A}** and also **${B}**?`, onlyA: `How many students **${A}** but do **not** ${B}?`, totalA: `How many students **${A}** in total?`,
        either: `How many students **${A}**, **${B}**, or both?`, neither: `How many students do neither?`, total: "How many students were asked altogether?" }[ask];
      const how = { both: "the overlap", onlyA: "the left circle outside the overlap", totalA: `${a} + ${ab}`, either: `${a} + ${ab} + ${b}`, neither: "the number outside both circles", total: `${a} + ${ab} + ${b} + ${out}` }[ask];
      return { q: `A class survey is shown in the Venn diagram (left circle: ${A}; right circle: ${B}).\n\n${txt}`, a: num(ans), visual,
        hints: ["The overlap counts students in both groups.", `Use ${how}.`], steps: [`Use ${how}.`, `Answer: **${ans}**`], data: { ask, a, b, ab, out } };
    }
    if (st === "pie") {
      const k = L(d, [3, 3, 4, 4, 4, 5, 5]), cats = r.sample(PIE_CATS, k);
      let pcts;
      for (let t = 0; t < 100; t++) { pcts = cats.map(() => 5 * r.int(1, 12)); const s = sum(pcts.slice(0, -1)); if (s < 100) { pcts[k - 1] = 100 - s; if (new Set(pcts).size === k) break; } }
      if (sum(pcts) !== 100 || new Set(pcts).size !== k) pcts = { 3: [50, 30, 20], 4: [40, 30, 20, 10], 5: [35, 25, 20, 15, 5] }[k];
      const N = 20 * r.int(L(d, [1, 2, 2, 3, 4, 5, 6]), L(d, [3, 4, 6, 8, 10, 12, 15]));
      const visual = { type: "pie", labels: cats.map((c, i) => `${c} ${pcts[i]}%`), values: pcts };
      const ask = L(d, ["count", "count", "more", "not", r.pick(["count", "more", "not"]), r.pick(["more", "not"]), "more"]);
      const i = r.int(0, k - 1); let j = r.int(0, k - 2); if (j >= i) j++;
      const cnt = (x) => (pcts[x] * N) / 100;
      const head = `${N} students said how they get to school. The circle graph shows the results.`;
      if (ask === "count") return { q: `${head}\n\nHow many students chose **${cats[i]}**?`, a: num(cnt(i)), visual, hints: [`${cats[i]} is ${pcts[i]}% of the students.`, `Find ${pcts[i]}% of ${N}.`], steps: [`${N} × ${pcts[i]} ÷ 100 = **${cnt(i)}**`], data: { ask, cats, pcts, N, i } };
      if (ask === "not") return { q: `${head}\n\nHow many students did **not** choose ${cats[i]}?`, a: num(N - cnt(i)), visual, hints: [`${100 - pcts[i]}% of students chose something else.`, `Find ${100 - pcts[i]}% of ${N}.`], steps: [`${N} × ${100 - pcts[i]} ÷ 100 = **${N - cnt(i)}**`], data: { ask, cats, pcts, N, i } };
      const hi = pcts[i] > pcts[j] ? i : j, lo = hi === i ? j : i;
      return { q: `${head}\n\nHow many more students chose **${cats[hi]}** than **${cats[lo]}**?`, a: num(cnt(hi) - cnt(lo)), visual, hints: ["Find the number for each slice.", `The difference in percent is ${pcts[hi] - pcts[lo]}%; find that percent of ${N}.`], steps: [`${N} × ${pcts[hi] - pcts[lo]} ÷ 100 = **${cnt(hi) - cnt(lo)}**`], data: { ask, cats, pcts, N, i: hi, j: lo } };
    }
    // line
    const n = L(d, [4, 5, 5, 6, 6, 6, 6]), labels = Array.from({ length: n }, (_, i) => `Wk ${i + 1}`);
    const ask = L(d, ["rise", "rise", "avg", "pct", r.pick(["rise", "avg", "pct"]), r.pick(["avg", "pct"]), "pct"]);
    let values;
    for (let t = 0; t < 100; t++) {
      values = labels.map(() => r.int(40, 98));
      const diffs = values.slice(1).map((v, i) => v - values[i]), m = Math.max(...diffs);
      if (ask === "rise" && !(m > 0 && diffs.filter((x) => x === m).length === 1)) continue;
      if (ask === "avg") { const s = sum(values.slice(0, -1)), want = n * r.int(55, 90) - s; if (want < 30 || want > 100) continue; values[n - 1] = want; }
      break;
    }
    if (ask === "avg" && sum(values) % n) values[n - 1] -= sum(values) % n;
    let pa = 0, pb = 0;
    if (ask === "pct") {
      pa = r.int(0, n - 2); pb = r.int(pa + 1, n - 1);
      const v1 = r.pick([40, 50, 60, 80]), ch = r.pick([-25, -20, -10, 10, 20, 25, 50].filter((c) => v1 * (100 + c) / 100 <= 100));
      values[pa] = v1; values[pb] = (v1 * (100 + ch)) / 100;
    }
    const visual = { type: "linegraph", labels, values, title: "Quiz scores (%)" };
    const head = "The line graph shows Rosa's weekly quiz scores.";
    if (ask === "rise") {
      const diffs = values.slice(1).map((v, i) => v - values[i]), m = Math.max(...diffs), k = diffs.indexOf(m);
      const lab = (x) => `${labels[x]} to ${labels[x + 1]}`;
      return mc(r, { q: `${head}\n\nBetween which two weeks did her score **rise the most**?`, correct: k, wrongs: diffs.map((_, x) => x), n: Math.min(4, n - 1), label: lab, visual,
        hints: ["Look for the steepest upward part of the line.", "Subtract each score from the next one."], steps: [`${labels[k]} to ${labels[k + 1]}: ${values[k]} → ${values[k + 1]}, a rise of ${m}.`, `Answer: **${lab(k)}**`], data: { ask, values } });
    }
    if (ask === "avg") return { q: `${head}\n\nWhat is her **mean (average)** score over the ${n} weeks?`, a: num(sum(values) / n), visual, hints: ["Add all the scores.", `Divide the total by ${n}.`], steps: [`${values.join(" + ")} = ${sum(values)}`, `${sum(values)} ÷ ${n} = **${sum(values) / n}**`], data: { ask, values } };
    const pc = ((values[pb] - values[pa]) / values[pa]) * 100;
    return { q: `${head}\n\nWhat is the **percent change** in her score from ${labels[pa]} to ${labels[pb]}? (Use a minus sign for a decrease.)`, a: num(pc, { unit: "%" }), unit: "%", visual,
      hints: ["Change = new score − old score.", "Percent change = change ÷ old score × 100."], steps: [`${values[pb]} − ${values[pa]} = ${values[pb] - values[pa]}`, `${values[pb] - values[pa]} ÷ ${values[pa]} × 100 = **${pc}%**`], data: { ask, values, pa, pb } };
  },
};

/* =============================================== sorting and filtering */
const SHAPES = ["circle", "square", "triangle", "star", "heart"], COLS = ["red", "blue", "green", "yellow"];
const NAMES = ["Ada", "Ben", "Caro", "Dev", "Esi", "Finn", "Gia", "Hugo", "Iris", "Jon", "Kemi", "Luis", "Maya", "Nico", "Omar", "Pia", "Quinn", "Ravi", "Sara", "Tomas"];
const TITLES = ["The Lost Map", "Comet Summer", "Rainy Day Riddles", "The Clockwork Fox", "River of Stars", "A Pocket of Seeds", "The Quiet Lighthouse", "Robots on Ice",
  "Paper Kites", "The Hidden Garden", "Ocean Notes", "The Brave Little Boat", "Thunder Hill", "Moon Market", "The Puzzle Box", "Ten Tall Trees"];
const DATASETS = [
  { title: "Library books", nameCol: "Title", names: TITLES, catCol: "Genre", cats: ["Mystery", "Science", "Poetry", "History"], numCol: "Pages", lo: 40, hi: 320, unit: "pages", catPhrase: (c) => `are ${c} books`, numPhrase: "pages" },
  { title: "Club members", nameCol: "Name", names: NAMES, catCol: "Club", cats: ["Chess", "Drama", "Robotics", "Choir"], numCol: "Points", lo: 10, hi: 99, unit: "points", catPhrase: (c) => `are in the ${c} club`, numPhrase: "points" },
  { title: "Science fair projects", nameCol: "Student", names: NAMES, catCol: "Topic", cats: ["Plants", "Magnets", "Weather", "Sound"], numCol: "Score", lo: 50, hi: 100, unit: "points", catPhrase: (c) => `chose ${c}`, numPhrase: "points" },
];
G["sk.sortFilter"] = {
  lesson: (p = {}) => p.stage === "young"
    ? "**Sorting** means putting things into groups that are the same in some way, like all the red things or all the circles.\n\nTo count a group, touch or point to each matching thing once and say the numbers as you go.\n\nSometimes a group needs **two** rules at once, like *red* **and** *circle*. Then a thing must match both rules to count.\n\nSorting toys into boxes at clean-up time is the same skill!"
    : "Tables hold lots of information. Two powerful tools help you use them: **filtering** and **sorting**.\n\n**Filtering** means keeping only the rows that match a rule, like \"genre is Mystery\" or \"more than 100 pages\". With two rules joined by *and*, a row must pass both.\n\n**Sorting** means putting rows in order by one column, from greatest to least or least to greatest. Then the 1st, 2nd and 3rd rows are easy to read off.\n\nExample: in a list of club members, filter to the Chess club, then sort by points to find the top Chess player. Spreadsheets do exactly this with their filter and sort buttons.",
  gen(r, level, p = {}) {
    const d = D(level, p);
    if (p.stage === "young") {
      const n = L(d, [4, 5, 6, 7, 8, 8, 8]);
      const items = Array.from({ length: n }, () => ({ name: r.pick(SHAPES.slice(0, d <= 2 ? 3 : 5)), color: r.pick(COLS.slice(0, d <= 2 ? 2 : 4)) }));
      const ask = d <= 2 ? "shape" : d === 3 ? "color" : r.pick(["color", "both"]);
      const t = r.pick(items);
      const match = (it) => (ask === "shape" ? it.name === t.name : ask === "color" ? it.color === t.color : it.name === t.name && it.color === t.color);
      const cnt = items.filter(match).length;
      const what = ask === "shape" ? `${t.name}s` : ask === "color" ? `${t.color} shapes` : `${t.color} ${t.name}s`;
      return { q: `How many **${what}** are there?`, a: num(cnt), visual: { type: "shapes", items },
        hints: [ask === "both" ? `A shape must be ${t.color} **and** a ${t.name} to count.` : `Point to each ${ask === "shape" ? t.name : t.color + " shape"} once.`, "Count slowly and say each number."],
        steps: [`There ${cnt === 1 ? "is" : "are"} **${cnt}** ${what}.`], data: { items, ask, name: t.name, color: t.color } };
    }
    const ds = r.pick(DATASETS), n = L(d, [4, 5, 5, 6, 7, 8, 8]);
    const names = r.sample(ds.names, n), cats = ds.cats.slice(0, d <= 2 ? 3 : 4);
    const numsPool = r.sample(Array.from({ length: ds.hi - ds.lo + 1 }, (_, i) => ds.lo + i), n);
    const rows = names.map((nm, i) => ({ name: nm, cat: r.pick(cats), val: numsPool[i] }));
    const visual = { type: "table", head: [ds.nameCol, ds.catCol, ds.numCol], rows: rows.map((x) => [x.name, x.cat, String(x.val)]) };
    const ask = L(d, ["cat", "num", "max", "both", "rank", r.pick(["both", "rank", "sum"]), r.pick(["rank", "sum", "between"])]);
    const head = `The table lists ${ds.title.toLowerCase()}.`;
    const c = r.pick(rows).cat;
    let V; for (let t = 0; t < 40; t++) { V = r.int(ds.lo + 5, ds.hi - 5); if (!rows.some((x) => x.val === V)) break; }
    if (ask === "cat") { const k = rows.filter((x) => x.cat === c).length; return { q: `${head}\n\nHow many rows have **${ds.catCol} = ${c}**?`, a: num(k), visual, hints: [`Look down the ${ds.catCol} column.`, `Count every ${c}.`], steps: [`Matching: ${rows.filter((x) => x.cat === c).map((x) => x.name).join(", ")}.`, `Answer: **${k}**`], data: { ask, rows, c } }; }
    if (ask === "num") { const k = rows.filter((x) => x.val > V).length; return { q: `${head}\n\nHow many rows have **more than ${V}** ${ds.numPhrase}?`, a: num(k), visual, hints: [`Look down the ${ds.numCol} column.`, `Count the numbers bigger than ${V}.`], steps: [`Greater than ${V}: ${rows.filter((x) => x.val > V).map((x) => x.val).join(", ") || "none"}.`, `Answer: **${k}**`], data: { ask, rows, V } }; }
    if (ask === "max") {
      const most = r.chance(), m = most ? Math.max(...rows.map((x) => x.val)) : Math.min(...rows.map((x) => x.val)), ans = rows.find((x) => x.val === m).name;
      return mc(r, { q: `${head}\n\nWhich row has the **${most ? "most" : "fewest"}** ${ds.numPhrase}?`, correct: ans, wrongs: rows.map((x) => x.name), n: 4, label: (x) => x, visual,
        hints: [`Scan the ${ds.numCol} column for the ${most ? "largest" : "smallest"} number.`, "Then read across to the name."], steps: [`${ans} has ${m}.`, `Answer: **${ans}**`], data: { ask, rows, most } });
    }
    if (ask === "both") { const k = rows.filter((x) => x.cat === c && x.val > V).length; return { q: `${head}\n\nHow many rows have **${ds.catCol} = ${c}** *and* **more than ${V}** ${ds.numPhrase}?`, a: num(k), visual, hints: [`First keep only the ${c} rows.`, `Then count those with more than ${V}.`], steps: [`${c} rows: ${rows.filter((x) => x.cat === c).map((x) => `${x.name} (${x.val})`).join(", ")}.`, `Of these, more than ${V}: **${k}**.`], data: { ask, rows, c, V } }; }
    if (ask === "rank") {
      const k = r.int(2, Math.min(4, n)), desc = r.chance(), sorted = rows.slice().sort((a, b) => (desc ? b.val - a.val : a.val - b.val)), ans = sorted[k - 1].name;
      return mc(r, { q: `${head}\n\nIf you sort the table by ${ds.numCol} from **${desc ? "greatest to least" : "least to greatest"}**, which row is **${th(k)}**?`, correct: ans, wrongs: rows.map((x) => x.name), n: 4, label: (x) => x, visual,
        hints: [`List the ${ds.numCol} values in order, ${desc ? "biggest" : "smallest"} first.`, `Count to position ${k}.`], steps: [`Sorted: ${sorted.map((x) => `${x.name} (${x.val})`).join(", ")}.`, `Position ${k}: **${ans}**`], data: { ask, rows, k, desc } });
    }
    if (ask === "sum") { const s = sum(rows.filter((x) => x.cat === c).map((x) => x.val)); return { q: `${head}\n\nWhat is the **total** ${ds.numCol.toLowerCase()} for all rows with **${ds.catCol} = ${c}**?`, a: num(s), visual, hints: [`Filter to the ${c} rows.`, `Add their ${ds.numCol} values.`], steps: [`${rows.filter((x) => x.cat === c).map((x) => x.val).join(" + ")} = **${s}**`], data: { ask, rows, c } }; }
    let lo = V, hi; for (let t = 0; t < 40; t++) { hi = r.int(lo + 10, ds.hi + 5); if (!rows.some((x) => x.val === hi)) break; }
    const k = rows.filter((x) => x.val > lo && x.val < hi).length;
    return { q: `${head}\n\nHow many rows have ${ds.numPhrase} **between ${lo} and ${hi}**?`, a: num(k), visual, hints: [`A value counts if it is bigger than ${lo} and smaller than ${hi}.`, "Check each row against both limits."], steps: [`In range: ${rows.filter((x) => x.val > lo && x.val < hi).map((x) => x.val).join(", ") || "none"}.`, `Answer: **${k}**`], data: { ask, rows, lo, hi } };
  },
};

/* ======================================================== countdowns */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const dowOf = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
const EVENTS = ["spelling quiz", "class trip", "science fair", "book report", "music show", "maths test", "art project"];
const dateLab = (y, m, d) => `${MONTHS[m - 1]} ${d}`;
G["sk.countdown"] = {
  lesson: (p = {}) => p.stage === "weekdays"
    ? "When planning school work, it helps to count only **school days** (Monday to Friday), because weekends and holidays may not be work days.\n\nTo count school days between today and a due date, look at each day in between on a calendar and skip Saturdays, Sundays and any day marked as a holiday.\n\nExample: if today is Wednesday the 4th and the project is due on Tuesday the 10th, the days in between are Thursday, Friday, (Saturday, Sunday skipped), Monday: that is **3** school days to work.\n\nKnowing your real number of work days helps you plan how much to do each day."
    : p.stage === "addDays"
      ? "To find the date that is a number of days **after** another date, count forward on a calendar.\n\nWhen you pass the last day of a month, carry on from the 1st of the next month. Remember the month lengths: 30 days in April, June, September and November; 28 in February (29 in a leap year); 31 in the rest.\n\nExample: 10 days after March 25 is April 4, because March 26 to 31 is 6 days, then April 1 to 4 is 4 more days.\n\nThis is how you work out when library books are due or when a two-week reminder should go off."
      : "A **countdown** tells you how many days are left until something happens.\n\nTo count the days from today until an event, count the jumps on the calendar: tomorrow is 1 day away, the day after is 2, and so on until you land on the event day. A quick shortcut in the same month is **event date − today's date**.\n\nExample: if today is the 6th and the class trip is on the 13th, there are 13 − 6 = 7 days to go, exactly one week.\n\nCountdowns help you get ready on time instead of rushing at the end.",
  gen(r, level, p = {}) {
    const st = p.stage || "same", d = D(level, p);
    const y = r.int(2025, 2031), m = r.int(1, 12), N = daysIn(y, m), ev = r.pick(EVENTS);
    if (st === "same") {
      const gap = r.int(L(d, [1, 2, 4, 6, 8, 10, 12]), L(d, [5, 7, 10, 14, 20, 25, 27]));
      const d1 = r.int(1, N - gap), d2 = d1 + gap;
      return { q: `Today is ${MONTHS[m - 1]} ${d1}. The **${ev}** is on ${MONTHS[m - 1]} ${d2}. How many days from today until the ${ev}?`, a: num(gap, { unit: "days" }), unit: "days",
        visual: { type: "study-calendar", year: y, month: m, highlight: [d1, d2], marks: { [d1]: "Today", [d2]: "Event" } },
        hints: ["Start on today and count each jump to the next day.", `Or subtract: ${d2} − ${d1}.`], steps: [`${d2} − ${d1} = ${gap}`, `There are **${gap}** days to go.`], data: { st, y, m, d1, d2 } };
    }
    if (st === "addDays") {
      const nDays = r.int(L(d, [3, 5, 8, 12, 20, 30, 40]), L(d, [9, 14, 21, 30, 45, 60, 75]));
      const md = clamp(m, 1, 12), dd = d <= 1 ? r.int(1, N - nDays > 0 ? Math.max(1, N - nDays) : 1) : r.int(Math.max(1, N - 12), N);
      const t0 = Date.UTC(y, md - 1, dd), t = new Date(t0 + nDays * 864e5);
      const ty = t.getUTCFullYear(), tm = t.getUTCMonth() + 1, td = t.getUTCDate();
      const lab = ([yy, mm, ddd]) => (yy !== y ? `${dateLab(yy, mm, ddd)}, ${yy}` : dateLab(yy, mm, ddd));
      const shift = (k) => { const x = new Date(t0 + (nDays + k) * 864e5); return [x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()]; };
      const wrongs = [shift(-1), shift(1), shift(7), shift(-7), shift(2)];
      return mc(r, { q: `What date is **${nDays} days after** ${dateLab(y, md, dd)}, ${y}?`, correct: [ty, tm, td], wrongs, n: 4, label: lab,
        hints: [`${MONTHS[md - 1]} ${y} has ${daysIn(y, md)} days.`, `Count how many days are left in ${MONTHS[md - 1]} after the ${th(dd)}, then keep counting into the next month.`],
        steps: [`Days left in ${MONTHS[md - 1]} after the ${th(dd)}: ${daysIn(y, md) - dd}.`, `Counting on ${nDays} days lands on **${lab([ty, tm, td])}**.`], data: { st, y, m: md, d: dd, nDays } });
    }
    // weekdays: strictly after today, strictly before due
    const span = r.int(L(d, [3, 4, 6, 8, 10, 12, 14]), L(d, [6, 9, 12, 15, 18, 22, 26]));
    const d1 = r.int(1, N - span), d2 = d1 + span;
    const wk = (x) => { const w = dowOf(y, m, x); return w !== 0 && w !== 6; };
    const between = []; for (let x = d1 + 1; x < d2; x++) if (wk(x)) between.push(x);
    let hol = 0;
    if (d >= 5 && between.length >= 2) hol = r.pick(between);
    const cnt = between.filter((x) => x !== hol).length;
    const marks = { [d1]: "Today", [d2]: "Due" }; if (hol) marks[hol] = "Holiday";
    return { q: `Today is ${MONTHS[m - 1]} ${d1} and your ${ev} is due on ${MONTHS[m - 1]} ${d2}. How many **school days** (Monday to Friday${hol ? ", not counting the holiday" : ""}) are there **after today and before the due date**?`,
      a: num(cnt, { unit: "days" }), unit: "school days", visual: { type: "study-calendar", year: y, month: m, highlight: [d1, d2], marks },
      hints: ["Do not count today or the due date.", `Skip Saturdays and Sundays${hol ? " and the holiday" : ""}.`], steps: [`School days: ${between.filter((x) => x !== hol).join(", ") || "none"}.`, `That is **${cnt}** school days.`], data: { st, y, m, d1, d2, hol } };
  },
};

/* ================================================== free-time planning */
const ACTS = ["read a chapter", "practise spelling", "tidy your desk", "walk the dog", "practise piano", "do maths homework", "water the plants", "pack your bag",
  "write in your journal", "review flashcards", "help cook dinner", "stretch and exercise", "call your grandmother", "draw a comic"];
const hm = (m) => (m < 60 ? `${m} minutes` : `${Math.floor(m / 60)} hour${m >= 120 ? "s" : ""}${m % 60 ? ` ${m % 60} minutes` : ""}`);
G["sk.freeTime"] = {
  lesson: (p = {}) => p.stage === "max"
    ? "When you have more jobs than time, planning means choosing **which** jobs fit.\n\nTo fit the **greatest number** of jobs, start with the shortest ones: each short job uses up less time, leaving room for more.\n\nTo fill your time as **fully** as possible without going over, try different combinations and add them up; pick the biggest total that stays within your time.\n\nExample: with 60 minutes and jobs of 15, 25, 30 and 40 minutes, the most jobs you can finish is 2 (15 + 25 = 40, or 15 + 30 = 45), and the fullest plan fills 55 minutes (25 + 30, or 15 + 40).\n\nReal planning also thinks about deadlines and importance, but the arithmetic is the same."
    : "**Free time** is the time you have before your next fixed event, like dinner or bedtime.\n\nTo see how much time is **left**, subtract every planned task from your free time. Example: with 45 minutes free, reading 20 minutes and tidying 10 minutes leaves 45 − 20 − 10 = 15 minutes.\n\nTo check whether one more task **fits**, compare its length with the time left. A 15-minute task fits into 15 minutes left; a 20-minute task does not.\n\nWriting tasks with their times on a list makes this quick to work out.",
  gen(r, level, p = {}) {
    const st = p.stage || "left", d = D(level, p);
    if (st === "left") {
      const k = d <= 2 ? 2 : 3, step = d <= 1 ? 5 : 5;
      const tasks = r.sample(ACTS, k), durs = tasks.map(() => step * r.int(1, L(d, [3, 4, 5, 6, 8, 9, 12])));
      const F = sum(durs) + 5 * r.int(1, L(d, [3, 4, 5, 6, 8, 10, 12]));
      return { q: `You have **${hm(F)}** of free time. You plan to ${tasks.map((t, i) => `${t} (${durs[i]} min)`).join(" and ")}. How many minutes of free time will be **left**?`, a: num(F - sum(durs), { unit: "minutes" }), unit: "minutes",
        hints: [F >= 60 ? `First change ${hm(F)} into minutes: ${F} minutes.` : "Add up the planned tasks.", "Subtract the tasks from the free time."], steps: [`Tasks: ${durs.join(" + ")} = ${sum(durs)} minutes.`, `${F} − ${sum(durs)} = **${F - sum(durs)}** minutes left.`], data: { st, F, durs } };
    }
    if (st === "fit") {
      const k = d <= 3 ? 1 : 2, planned = r.sample(ACTS, k + 4), durs = planned.slice(0, k).map(() => 5 * r.int(2, 8));
      const R = 5 * r.int(2, L(d, [4, 5, 6, 7, 8, 9, 10])), F = sum(durs) + R;
      const fits = 5 * r.int(Math.max(1, d >= 4 ? R / 5 - 2 : 1), R / 5);
      const too = [R + 5, R + 10, R + 15, R + 20, R + 30].map((x) => x);
      const opts = planned.slice(k);
      const correct = `${opts[0]} (${fits} min)`;
      const wrongs = r.sample(too, 3).map((x, i) => `${opts[i + 1]} (${x} min)`);
      return mc(r, { q: `You have **${hm(F)}** free. You will ${planned.slice(0, k).map((t, i) => `${t} (${durs[i]} min)`).join(" and ")}. Which **one** extra task still fits in the time left?`, correct, wrongs, n: 4, label: (x) => x,
        hints: ["Work out the time left first.", `Time left = ${F} − ${sum(durs)}.`], steps: [`Time left: ${F} − ${sum(durs)} = ${R} minutes.`, `Only **${correct}** is ${R} minutes or less.`], data: { st, F, durs, R } });
    }
    // max
    const n = L(d, [4, 4, 5, 5, 6, 6, 7]), tasks = r.sample(ACTS, n), durs = tasks.map(() => 5 * r.int(2, 12));
    const T = 5 * r.int(Math.ceil(Math.min(...durs) / 5) + 1, Math.floor((sum(durs) - 5) / 5));
    const fill = level >= 4;
    const list = tasks.map((t, i) => `${t} (${durs[i]} min)`).join("; ");
    if (!fill) {
      const s = durs.slice().sort((a, b) => a - b); let c = 0, acc = 0; for (const x of s) { if (acc + x <= T) { acc += x; c++; } else break; }
      return { q: `You have **${T} minutes**. Your jobs: ${list}. What is the **greatest number** of these jobs you can completely finish?`, a: num(c),
        hints: ["Do the shortest jobs first.", "Keep adding the next shortest job until the next one would go over."], steps: [`Shortest first: ${s.join(", ")}.`, `${s.slice(0, c).join(" + ") || "0"} = ${acc} ≤ ${T}; adding ${s[c]} would go over.`, `Answer: **${c}** jobs`], data: { st, T, durs, fill } };
    }
    let best = 0, bestSet = [];
    for (let m = 0; m < 1 << n; m++) { let s = 0; const set = []; for (let i = 0; i < n; i++) if (m >> i & 1) { s += durs[i]; set.push(durs[i]); } if (s <= T && s > best) { best = s; bestSet = set; } }
    return { q: `You have **${T} minutes**. Your jobs: ${list}. Choosing whole jobs only, what is the **most minutes** of work you can plan without going over ${T} minutes?`, a: num(best, { unit: "minutes" }), unit: "minutes",
      hints: ["Try combinations of jobs and add their times.", `Look for a total as close to ${T} as possible without going over.`], steps: [`One best plan: ${bestSet.join(" + ")} = ${best}.`, `Answer: **${best}** minutes`], data: { st, T, durs, fill } };
  },
};

/* ========================================================== estimation */
const nice = (x) => (x < 20 ? Math.round(x) : x < 100 ? 5 * Math.round(x / 5) : x < 1000 ? 10 * Math.round(x / 10) : 100 * Math.round(x / 100));
const ESTS = [
  { make: (r, d) => { const P = r.int(L(d, [80, 120, 150, 200, 250, 300, 400]), L(d, [150, 250, 350, 450, 600, 750, 900])), R = r.int(L(d, [8, 9, 11, 12, 13, 14, 17]), L(d, [12, 18, 24, 29, 33, 38, 43])); return { a: P, b: R, E: P / R, q: `A book has **${P} pages**. You read about **${R} pages a day**. About how many **days** will it take to finish?`, how: `${P} ÷ ${R}` }; } },
  { make: (r, d) => { const N = r.int(3, L(d, [5, 6, 8, 10, 12, 14, 16])), W = r.int(L(d, [180, 210, 240, 250, 260, 270, 280]), L(d, [260, 290, 320, 350, 380, 410, 440])); return { a: N, b: W, E: N * W, q: `An essay is **${N} pages** long with about **${W} words** on each page. About how many **words** is it?`, how: `${N} × ${W}` }; } },
  { make: (r, d) => { const M = r.int(L(d, [15, 18, 20, 22, 25, 25, 30]), L(d, [30, 40, 45, 50, 55, 60, 75])), Dd = r.int(L(d, [10, 12, 14, 18, 20, 25, 30]), L(d, [20, 30, 40, 50, 60, 70, 90])); return { a: M, b: Dd, E: (M * Dd) / 60, q: `You study for about **${M} minutes a day** for **${Dd} days**. About how many **hours** is that in total?`, how: `${M} × ${Dd} ÷ 60` }; } },
  { make: (r, d) => { const C = r.int(L(d, [12, 15, 18, 20, 22, 25, 28]), L(d, [25, 35, 45, 55, 60, 70, 80])), Wk = r.int(2, L(d, [4, 5, 6, 8, 10, 12, 14])); return { a: C, b: Wk, E: C * Wk * 7, q: `You review about **${C} flashcards every day** for **${Wk} weeks**. About how many **card reviews** is that?`, how: `${C} × 7 × ${Wk}` }; } },
];
G["sk.estimate"] = {
  lesson: "An **estimate** is a sensible, nearly-right answer you can find quickly. Estimating helps you plan and spot answers that are way off.\n\nThe trick is to **round** the numbers to friendly ones first, then calculate. Example: a 312-page book at 19 pages a day is about 300 ÷ 20 = 15 days, so \"about 16\" is sensible but \"about 160\" is not.\n\nWhen choosing between estimates, look for the one in the right **ballpark**. Choices that are about ten times too big or too small usually come from a slip with place value.\n\nPlanners use estimates all the time: how long a project will take, how many pages to read each night, or how much study time a week adds up to.",
  gen(r, level, p = {}) {
    const d = D(level, p);
    const ctx = r.int(0, L(d, [1, 1, 2, 3, 3, 3, 3]));
    const e = ESTS[ctx].make(r, d);
    const c = nice(e.E);
    const wrongs = [e.E * 10, e.E / 4, e.E * 4, e.E / 10, e.E * 3.5, e.E / 3.5, e.E * 20].map(nice).filter((x) => x > 0 && x !== c && Math.abs(Math.log(x / e.E)) > 1);
    return mc(r, { q: `${e.q} Choose the best estimate.`, correct: c, wrongs, n: 4, label: (x) => `about ${x}`,
      hints: ["Round each number to a friendly number first.", `The calculation is ${e.how}.`], steps: [`${e.how} ≈ ${Math.round(e.E * 10) / 10}.`, `The best estimate is **about ${c}**.`], data: { ctx, a: e.a, b: e.b, E: e.E } });
  },
};

/* ======================================================== typing rates */
G["sk.typingRate"] = {
  lesson: "**Words per minute (wpm)** measures typing speed. It connects three things: **words**, **minutes** and **speed**.\n\n- words = speed × minutes\n- minutes = words ÷ speed\n- speed = words ÷ minutes\n\nExample: a 600-word essay typed at 40 wpm takes 600 ÷ 40 = 15 minutes. If you sped up to 50 wpm it would take 12 minutes, saving 3 minutes.\n\nThese calculations help you plan how long typing up homework will take and show how practice pays off.",
  gen(r, level, p = {}) {
    const d = D(level, p);
    let mode = L(d, ["time", "words", "needed", "saved", r.pick(["needed", "saved"]), "saved", "saved"]);
    if (mode === "saved") {
      for (let t = 0; t < 200; t++) {
        const W1 = 5 * r.int(4, 10), m1 = r.int(6, 30), N = W1 * m1;
        const cands = []; for (let W2 = W1 + 5; W2 <= W1 + 40; W2 += 5) if (N % W2 === 0) cands.push(W2);
        if (!cands.length) continue;
        const W2 = r.pick(cands), sv = N / W1 - N / W2;
        return { q: `Jade types ${/^8/.test(String(N)) ? "an" : "a"} **${N}-word** report. At **${W1} wpm** it takes her ${N / W1} minutes. After practice she types **${W2} wpm**. How many minutes does she **save** on the same report?`, a: num(sv, { unit: "minutes" }), unit: "minutes",
          hints: [`New time = ${N} ÷ ${W2}.`, "Saved time = old time − new time."], steps: [`${N} ÷ ${W2} = ${N / W2} minutes.`, `${N / W1} − ${N / W2} = **${sv}** minutes saved.`], data: { mode, N, W1, W2 } };
      }
      mode = "needed";
    }
    const W = 5 * r.int(L(d, [2, 3, 4, 4, 5, 6, 6]), L(d, [6, 8, 10, 12, 14, 16, 18])), m = r.int(L(d, [2, 3, 4, 5, 6, 8, 10]), L(d, [5, 8, 12, 15, 20, 25, 30]));
    const N = W * m;
    if (mode === "time") return { q: `You type at **${W} words per minute**. How many minutes will it take to type **${N} words**?`, a: num(m, { unit: "minutes" }), unit: "minutes", hints: ["minutes = words ÷ speed", `${N} ÷ ${W} = ?`], steps: [`${N} ÷ ${W} = **${m}** minutes`], data: { mode, W, N } };
    if (mode === "words") return { q: `You type at **${W} words per minute** for **${m} minutes**. How many words do you type?`, a: num(N, { unit: "words" }), unit: "words", hints: ["words = speed × minutes", `${W} × ${m} = ?`], steps: [`${W} × ${m} = **${N}** words`], data: { mode, W, m } };
    return { q: `You need to type **${N} words** in **${m} minutes**. What typing speed (in wpm) do you need?`, a: num(W, { unit: "wpm" }), unit: "wpm", hints: ["speed = words ÷ minutes", `${N} ÷ ${m} = ?`], steps: [`${N} ÷ ${m} = **${W}** wpm`], data: { mode, N, m } };
  },
};

/* ========================================================= test scores */
const CATS_W = ["Homework", "Quizzes", "Tests", "Project", "Labs", "Participation"];
G["sk.testScore"] = {
  lesson: (p = {}) => ({
    percent: "A **percent score** tells you how many marks out of 100 you would get at the same rate.\n\nPercent = (marks earned ÷ total marks) × 100. Example: 18 out of 20 is 18 ÷ 20 × 100 = 90%.\n\nIf you know what you **lost**, subtract first: losing 6 points on a 40-point test leaves 34, and 34 ÷ 40 × 100 = 85%.\n\nPercents make it easy to compare tests with different numbers of questions.",
    need: "Two handy calculations help you set targets.\n\n**Questions needed:** to reach a target percent on a test, multiply: 80% of 25 questions is 0.8 × 25 = 20 questions. If the result is not a whole number, round **up**, because you cannot answer part of a question.\n\n**Average (mean):** add the scores and divide by how many there are. To find the score you need next time to reach a target average, multiply the target by the number of tests (including the next one) and subtract the scores you already have. Example: to average 85 over 4 tests after 80, 90 and 82, you need 4 × 85 − 252 = 88.",
    weighted: "Many courses use a **weighted grade**: each category counts for a percent of the final grade.\n\nMultiply each category score by its weight, add them up, and divide by 100. Example: homework 90 (weight 20%), quizzes 80 (30%), tests 70 (50%) gives (90×20 + 80×30 + 70×50) ÷ 100 = 77.\n\nA heavily weighted category, like tests, changes your grade the most, so it deserves the most study time.",
    final: "Before a final exam it helps to know the **minimum score** you need for the grade you want.\n\nWrite the final grade as: (sum of weight × score for finished categories + final weight × x) ÷ 100 = target. Then solve for x.\n\nExample: if finished work counts 70% with an average of 80 and the final counts 30%, then to reach 83 you need 56 + 0.3x ≥ 83, so x ≥ 90.\n\nIf the answer is not a whole number, round **up** to the next whole number to be sure of reaching the target.",
    drop: "Some syllabuses **drop the lowest quiz** score: you remove the lowest one before averaging the rest.\n\nThen each category average is multiplied by its weight, and the weighted parts are added and divided by 100.\n\nExample: quizzes 70, 85, 90, 95 with the lowest dropped average (85 + 90 + 95) ÷ 3 = 90.\n\nAlways read the grading section of a syllabus carefully; small rules like this change what each assignment is worth.",
  })[p.stage || "percent"],
  gen(r, level, p = {}) {
    const st = p.stage || "percent", d = D(level, p);
    if (st === "percent") {
      if (d >= 4 && r.chance(0.6)) {
        for (let t = 0; t < 200; t++) {
          const T = r.pick([20, 25, 40, 50, 80]), lost = r.int(1, Math.floor(T / 3));
          const pc = ((T - lost) * 100) / T; if (!Number.isInteger(pc)) continue;
          return { q: `A test is worth **${T} points**. You lose **${lost} points**. What is your percent score?`, a: num(pc, { unit: "%" }), unit: "%", hints: [`Points earned = ${T} − ${lost}.`, "Percent = earned ÷ total × 100."], steps: [`${T} − ${lost} = ${T - lost}`, `${T - lost} ÷ ${T} × 100 = **${pc}%**`], data: { st, T, lost } };
        }
      }
      const T = L(d, [10, 10, 20, 25, 50, 20, 25]), c = r.int(Math.ceil(T / 2), T);
      return { q: `You got **${c} out of ${T}** questions right. What is your percent score?`, a: num((c * 100) / T, { unit: "%" }), unit: "%", hints: ["Percent = right ÷ total × 100.", `Each question is worth ${100 / T}%.`], steps: [`${c} × ${100 / T} = **${(c * 100) / T}%**`], data: { st, c, T } };
    }
    if (st === "need") {
      const mode = L(d, ["min", "avg", "min", "next", r.pick(["min", "next"]), "next", "next"]);
      if (mode === "min") { const pc = r.pick([60, 70, 75, 80, 85, 90]), T = r.int(12, 40), need = Math.ceil((pc * T) / 100 - 1e-9); return { q: `To pass, you need at least **${pc}%** on a ${T}-question quiz. What is the **fewest** questions you must get right?`, a: num(need), hints: [`Find ${pc}% of ${T}.`, "If it is not a whole number, round **up**."], steps: [`${pc}% of ${T} = ${(pc * T) / 100}`, `Round up: **${need}** questions`], data: { st, mode, pc, T } }; }
      const k = r.int(3, 5);
      if (mode === "avg") {
        const sc = Array.from({ length: k }, () => r.int(60, 100));
        while (sum(sc) % k) sc[k - 1]--;
        return { q: `Your test scores are ${sc.join(", ")}. What is your **mean (average)** score?`, a: num(sum(sc) / k), hints: ["Add all the scores.", `Divide by ${k}.`], steps: [`${sc.join(" + ")} = ${sum(sc)}`, `${sum(sc)} ÷ ${k} = **${sum(sc) / k}**`], data: { st, mode, sc } };
      }
      for (let t = 0; t < 200; t++) {
        const sc = Array.from({ length: k - 1 }, () => r.int(65, 98)), target = r.int(75, 92), need = k * target - sum(sc);
        if (need < 50 || need > 100) continue;
        return { q: `Your first ${k - 1} test scores are ${sc.join(", ")}. What score do you need on test ${k} to have an average of exactly **${target}**?`, a: num(need), hints: [`An average of ${target} over ${k} tests needs a total of ${k} × ${target}.`, "Subtract the scores you already have."], steps: [`${k} × ${target} = ${k * target}`, `${k * target} − ${sum(sc)} = **${need}**`], data: { st, mode, sc, target, k } };
      }
      return { q: "You got 9 out of 10 right. What is your percent score?", a: num(90, { unit: "%" }), unit: "%", hints: ["Percent = right ÷ total × 100.", "Each question is 10%."], steps: ["9 × 10 = **90%**"], data: { st, mode: "pct", c: 9, T: 10 } };
    }
    const k = L(d, [3, 3, 3, 4, 4, 4, 5]);
    const cats = r.sample(st === "drop" ? CATS_W.filter((c) => c !== "Quizzes") : CATS_W, st === "drop" ? k - 1 : k);
    if (st === "drop") cats.unshift("Quizzes (drop lowest)");
    let w;
    for (let t = 0; t < 100; t++) { w = cats.map(() => 5 * r.int(2, 8)); const s = sum(w.slice(0, -1)); if (s < 95 && 100 - s >= 10 && 100 - s <= 60) { w[k - 1] = 100 - s; break; } }
    if (sum(w) !== 100) w = k === 3 ? [20, 30, 50] : k === 4 ? [10, 20, 30, 40] : [10, 15, 20, 25, 30];
    if (st === "final") {
      for (let t = 0; t < 300; t++) {
        const sc = cats.slice(0, -1).map(() => r.int(62, 98)), target = r.int(70, 93);
        const done = sum(sc.map((s, i) => s * w[i])), x = Math.ceil((target * 100 - done) / w[k - 1] - 1e-9);
        if (x < 40 || x > 100) continue;
        const rows = cats.map((c, i) => [i === k - 1 ? "Final exam" : c, `${w[i]}%`, i === k - 1 ? "?" : String(sc[i])]);
        return { q: `Your course grade is weighted as shown. What is the **minimum whole-number score** you need on the final exam to finish with at least **${target}%**?`, a: num(x), visual: { type: "table", head: ["Category", "Weight", "Score"], rows },
          hints: [`Weighted points so far: ${sc.map((s, i) => `${s}×${w[i]}`).join(" + ")} = ${done}.`, `Solve (${done} + ${w[k - 1]}x) ÷ 100 ≥ ${target}, then round up.`],
          steps: [`${target} × 100 = ${target * 100}; ${target * 100} − ${done} = ${target * 100 - done}.`, `${target * 100 - done} ÷ ${w[k - 1]} = ${r2((target * 100 - done) / w[k - 1])}, round up to **${x}**.`], data: { st, w, sc, target } };
      }
    }
    let sc = cats.map(() => r.int(60, 100)), quiz = null;
    if (st === "drop") { quiz = Array.from({ length: L(d, [4, 4, 5, 5, 5, 6, 6]) }, () => r.int(55, 100)); const s = quiz.slice().sort((a, b) => a - b).slice(1); sc[0] = sum(s) / s.length; }
    const g = sum(sc.map((s, i) => s * w[i])) / 100;
    const rows = cats.map((c, i) => [c, `${w[i]}%`, i === 0 && quiz ? quiz.join(", ") : String(sc[i])]);
    return { q: `Use the weights to find the **final course grade** (as a percent; round to the nearest tenth if needed).`, a: num(g, { tol: 0.051, unit: "%" }), unit: "%", visual: { type: "table", head: ["Category", "Weight", quiz ? "Score(s)" : "Score"], rows },
      hints: [quiz ? `First drop the lowest quiz (${Math.min(...quiz)}) and average the rest.` : "Multiply each score by its weight.", "Add the weighted parts and divide by 100."],
      steps: [...(quiz ? [`Quiz average without ${Math.min(...quiz)}: ${r2(sc[0])}.`] : []), `${sc.map((s, i) => `${r2(s)}×${w[i]}`).join(" + ")} = ${r2(g * 100)}`, `${r2(g * 100)} ÷ 100 = **${r2(g)}%**`], data: { st: st === "final" ? "weighted" : st, w, ...(quiz ? { quiz, others: sc.slice(1) } : { sc }) } };
  },
};

/* ================================================================= GPA */
const GP = { A: 4, B: 3, C: 2, D: 1, F: 0 };
const COURSES = ["English", "Algebra", "Biology", "History", "Spanish", "Art", "Chemistry", "Physics", "Economics", "Music", "Geography", "Computer Science"];
const SCALE = "(A = 4, B = 3, C = 2, D = 1, F = 0)";
G["sk.gpa"] = {
  lesson: (p = {}) => ({
    simple: "A **grade point average (GPA)** turns letter grades into one number. On a common 4-point scale, A = 4, B = 3, C = 2, D = 1 and F = 0.\n\nIf every class counts the same, the GPA is just the **mean** of the grade points. Example: A, B, B, C gives (4 + 3 + 3 + 2) ÷ 4 = 3.00.\n\nSchools use different scales, so always check your school's rules. GPAs are usually rounded to two decimal places.",
    credits: "When classes carry different **credit hours**, the GPA is **weighted** by credits: bigger classes count more.\n\nGPA = sum of (grade points × credits) ÷ total credits.\n\nExample: an A (4) in a 4-credit class and a C (2) in a 2-credit class gives (16 + 4) ÷ 6 ≈ 3.33, higher than the simple average of 3.00 because the A carries more credits.",
    need: "To plan for a **target GPA**, think in **quality points** (GPA × credits).\n\nNeeded term GPA = (target × total credits after the term − current GPA × current credits) ÷ new credits.\n\nExample: with a 3.0 over 30 credits, reaching 3.2 after 15 more credits needs (3.2 × 45 − 3.0 × 30) ÷ 15 = 3.6.\n\nThe more credits you already have, the harder it is to move your GPA, which is why strong habits early on matter.",
    honors: "Some high schools (especially in the US) use a **weighted GPA** that adds a bonus for harder courses, for example +0.5 for Honors and +1.0 for Advanced Placement (AP). Rules differ by school, so always check yours.\n\nAdd the bonus to each course's grade points, then average as usual. Example with equal credits: A in AP (4 + 1 = 5), B in Honors (3 + 0.5 = 3.5) and B in a regular class (3) gives (5 + 3.5 + 3) ÷ 3 ≈ 3.83.\n\nA weighted GPA can be above 4.0, while the unweighted GPA cannot.",
    cumulative: "Your **cumulative GPA** combines all your terms. You cannot simply average the term GPAs if the terms had different numbers of credits.\n\nInstead, turn each term into **quality points** (term GPA × term credits), add them, and divide by the total credits.\n\nExample: 3.5 over 12 credits and 3.0 over 18 credits gives (42 + 54) ÷ 30 = 3.20, not 3.25.",
  })[p.stage || "simple"],
  gen(r, level, p = {}) {
    const st = p.stage || "simple", d = D(level, p);
    const n = L(d, [3, 4, 4, 5, 5, 6, 6]);
    const tol = { tol: 0.0051 };
    const letters = () => Array.from({ length: n }, () => r.pick(d <= 2 ? ["A", "B", "C"] : ["A", "A", "B", "B", "C", "D", "F"]));
    if (st === "simple") {
      const gs = letters(), courses = r.sample(COURSES, n), v = sum(gs.map((g) => GP[g])) / n;
      return { q: `Every class counts equally. Find the GPA ${SCALE}, rounded to two decimal places.`, a: num(v, tol), visual: { type: "table", head: ["Class", "Grade"], rows: courses.map((c, i) => [c, gs[i]]) },
        hints: ["Change each letter to points.", `Add the points and divide by ${n}.`], steps: [`${gs.map((g) => GP[g]).join(" + ")} = ${sum(gs.map((g) => GP[g]))}`, `${sum(gs.map((g) => GP[g]))} ÷ ${n} = **${fmt2(v)}**`], data: { st, gs } };
    }
    if (st === "credits" || st === "honors") {
      const gs = letters(), courses = r.sample(COURSES, n);
      const cr = st === "credits" ? courses.map(() => r.int(1, 5)) : courses.map(() => 1);
      const lv = st === "honors" ? courses.map(() => r.pick(["Regular", "Honors", "AP"])) : null;
      const bonus = (i) => (lv ? { Regular: 0, Honors: 0.5, AP: 1 }[lv[i]] : 0);
      const pts = gs.map((g, i) => GP[g] + bonus(i));
      const v = sum(pts.map((x, i) => x * cr[i])) / sum(cr);
      const rows = courses.map((c, i) => (lv ? [c, lv[i], gs[i]] : [c, String(cr[i]), gs[i]]));
      return { q: st === "credits" ? `Find the GPA weighted by credit hours ${SCALE}, rounded to two decimal places.` : `This school adds **0.5** for Honors and **1.0** for AP classes. All classes have equal credit. Find the **weighted GPA** ${SCALE}, rounded to two decimal places.`,
        a: num(v, tol), visual: { type: "table", head: lv ? ["Class", "Level", "Grade"] : ["Class", "Credits", "Grade"], rows },
        hints: [st === "credits" ? "Multiply each class's points by its credits." : "Add the bonus to each class's grade points.", st === "credits" ? `Divide the total by ${sum(cr)} credits.` : `Average the ${n} values.`],
        steps: [st === "credits" ? `${pts.map((x, i) => `${x}×${cr[i]}`).join(" + ")} = ${sum(pts.map((x, i) => x * cr[i]))}` : `${pts.join(" + ")} = ${sum(pts)}`, `${st === "credits" ? sum(pts.map((x, i) => x * cr[i])) : sum(pts)} ÷ ${sum(cr)} = **${fmt2(v)}**`], data: { st, gs, cr, lv: lv || [] } };
    }
    if (st === "need") {
      for (let t = 0; t < 300; t++) {
        const C = 3 * r.int(4, 20), g = r.int(200, 370) / 100, C2 = 3 * r.int(4, 6), T = r2(g + r.int(-15, 30) / 100);
        if (T <= 0 || T > 4) continue;
        const x = (T * (C + C2) - g * C) / C2;
        if (x < 0.5 || x > 4) continue;
        return { q: `Your GPA is **${g.toFixed(2)}** over **${C} credits**. Next term you take **${C2} credits**. What term GPA do you need for your overall GPA to be exactly **${T.toFixed(2)}**? (Round to two decimal places.)`, a: num(x, tol),
          hints: ["Quality points = GPA × credits.", `Needed = (${T.toFixed(2)} × ${C + C2} − ${g.toFixed(2)} × ${C}) ÷ ${C2}.`], steps: [`${T.toFixed(2)} × ${C + C2} = ${r2(T * (C + C2))}; ${g.toFixed(2)} × ${C} = ${r2(g * C)}.`, `(${r2(T * (C + C2))} − ${r2(g * C)}) ÷ ${C2} = **${fmt2(x)}**`], data: { st, C, g, C2, T } };
      }
    }
    // cumulative
    const k = L(d, [2, 2, 3, 3, 3, 4, 4]);
    const terms = Array.from({ length: k }, () => ({ g: r.int(220, 400) / 100, c: r.int(9, 18) }));
    const v = sum(terms.map((x) => x.g * x.c)) / sum(terms.map((x) => x.c));
    return { q: "Find the **cumulative GPA** across these terms, rounded to two decimal places.", a: num(v, tol), visual: { type: "table", head: ["Term", "Term GPA", "Credits"], rows: terms.map((x, i) => [`Term ${i + 1}`, x.g.toFixed(2), String(x.c)]) },
      hints: ["Multiply each term GPA by its credits (quality points).", "Divide the total quality points by the total credits."], steps: [`${terms.map((x) => `${x.g.toFixed(2)}×${x.c}`).join(" + ")} = ${r2(sum(terms.map((x) => x.g * x.c)))}`, `÷ ${sum(terms.map((x) => x.c))} = **${fmt2(v)}**`], data: { st, terms } };
  },
};

/* =========================================================== mnemonics */
const WB = { A: ["Ants", "Always", "Amazing"], B: ["Bears", "Bake", "Big"], C: ["Cats", "Cook", "Crunchy"], D: ["Dogs", "Dance", "Daily"], E: ["Eagles", "Eat", "Every"],
  F: ["Frogs", "Find", "Fresh"], G: ["Goats", "Grow", "Giant"], H: ["Hens", "Hum", "Happy"], I: ["Iguanas", "Invent", "Icy"], J: ["Jaguars", "Juggle", "Jolly"],
  K: ["Koalas", "Kick", "Kind"], L: ["Lions", "Like", "Lazy"], M: ["Mice", "Munch", "Muddy"], N: ["Newts", "Nap", "Noisy"], O: ["Owls", "Order", "Odd"],
  P: ["Pandas", "Paint", "Purple"], R: ["Rabbits", "Race", "Round"], S: ["Snakes", "Sing", "Silly"], T: ["Tigers", "Tickle", "Tiny"], U: ["Unicorns", "Unpack", "Useful"],
  V: ["Voles", "Visit", "Very"], W: ["Wolves", "Wiggle", "Wet"], Y: ["Yaks", "Yell", "Yellow"] };
const MLISTS = [
  ["the planets from the Sun", ["Mercury", "Venus", "Earth", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"]],
  ["the colours of the rainbow", ["Red", "Orange", "Yellow", "Green", "Blue", "Indigo", "Violet"]],
  ["the steps of the writing process", ["Plan", "Draft", "Revise", "Edit", "Publish"]],
  ["the compass points clockwise from north", ["North", "East", "South", "West"]],
  ["a packing list", ["Passport", "Umbrella", "Charger", "Snacks", "Hat"]],
  ["the stages of a butterfly's life", ["Egg", "Larva", "Pupa", "Adult"]],
  ["the art supplies needed", ["Glue", "Scissors", "Paper", "Ruler", "Tape", "Crayons"]],
  ["the jobs for the class garden", ["Dig", "Plant", "Water", "Weed", "Harvest"]],
  ["the order of the morning routine", ["Wake", "Wash", "Dress", "Eat", "Brush", "Leave"]],
  ["a speech's parts", ["Hook", "Overview", "Main points", "Example", "Summary"]],
];
const initials = (ws) => ws.map((w) => w[0].toUpperCase()).join("");
G["sk.mnemonic"] = {
  lesson: (p = {}) => p.stage === "acronym"
    ? "An **acronym** is a word or set of letters made from the **first letters** of a list. It is a memory shortcut: remember the short code, then rebuild the list.\n\nExample: to remember the study steps *Read, Underline, Note, Summarise*, you could use the code **RUNS**.\n\nAcronyms keep the **order** of the list, so the letters must be in the same order as the items.\n\nTo go backwards, check each letter of the code against the first letter of each item, in order."
    : "A **mnemonic** is a memory trick. One popular kind is an **acrostic sentence**: a silly sentence whose words start with the same letters as the list you want to remember, **in the same order**.\n\nExample: to remember *North, East, South, West* clockwise, you could say \"**N**ever **E**at **S**oggy **W**affles\".\n\nThe sillier and more vivid the sentence, the easier it sticks. But it only works if every first letter matches the list in order, so always check letter by letter.",
  gen(r, level, p = {}) {
    const st = p.stage || "acrostic";
    let pool = MLISTS.filter(([, it]) => it.every((w) => WB[w[0].toUpperCase()]));
    if (level <= 2) pool = pool.filter(([, it]) => it.length <= 5);
    const [title, items] = r.pick(pool);
    const code = initials(items);
    if (st === "acronym") {
      const reverse = level >= 4;
      if (reverse) {
        const others = MLISTS.filter(([t, it]) => t !== title && initials(it) !== code);
        const lab = ([t, it]) => `${it.join(", ")}`;
        const wrongItems = r.shuffle(others.slice()).slice(0, 3).map((x) => x);
        const shuffled = r.shuffle(items.slice()); if (initials(shuffled) !== code) wrongItems.push([title + " (mixed)", shuffled]);
        return mc(r, { q: `The acronym **${code}** helps someone remember a list in order. Which list does it fit?`, correct: [title, items], wrongs: wrongItems, n: 4, label: lab,
          hints: ["Check the first letter of each item.", "The letters must match in the same order."], steps: [`${items.map((w) => `**${w[0]}**${w.slice(1)}`).join(", ")} → ${code}.`], data: { st, mode: "reverse", code, items } });
      }
      const wrongs = [];
      for (let t = 0; t < 30 && wrongs.length < 5; t++) { const s = initials(r.shuffle(items.slice())); if (s !== code) wrongs.push(s); }
      const swap = code.split(""); const j = r.int(0, swap.length - 1); swap[j] = r.pick("BDGKLMRTW".split("").filter((c) => c !== code[j])); wrongs.push(swap.join(""));
      return mc(r, { q: `Which acronym helps you remember **${title}** in order: ${items.join(", ")}?`, correct: code, wrongs, n: 4, label: (x) => `**${x}**`,
        hints: ["Take the first letter of each item.", "Keep them in the same order as the list."], steps: [`${items.map((w) => w[0]).join(" + ")} = **${code}**`], data: { st, mode: "make", items } });
    }
    const word = (c, i) => WB[c][i % WB[c].length];
    const pickSentence = (letters) => letters.split("").map((c, i) => word(c, (i + r.int(0, 2)) % 3)).join(" ") + ".";
    const correct = pickSentence(code);
    const wrongs = [];
    for (let t = 0; t < 40 && wrongs.length < 4; t++) {
      let s;
      if (t % 2 === 0) { const sh = r.shuffle(code.split("")).join(""); if (sh === code) continue; s = pickSentence(sh); }
      else { const a = code.split(""); const j = r.int(0, a.length - 1); a[j] = r.pick(Object.keys(WB).filter((c) => c !== code[j])); s = pickSentence(a.join("")); }
      wrongs.push(s);
    }
    return mc(r, { q: `Which sentence could help you remember **${title}** in order?\n\n${items.join(", ")}`, correct, wrongs, n: L(level, [3, 3, 4, 4, 4]), label: (x) => x,
      hints: [`The first letters should spell ${level <= 2 ? `**${code}**` : "the first letters of the list, in order"}.`, "Check each word's first letter against each item."], steps: [`First letters of the list: **${code}**.`, `"${correct}" matches letter by letter.`], data: { st, items } });
  },
};

/* ================================================== syllogisms & logic */
const NONSENSE = [["bloop", "bloops"], ["snarf", "snarfs"], ["glim", "glims"], ["trozzle", "trozzles"], ["wibbet", "wibbets"], ["fendle", "fendles"], ["quorb", "quorbs"],
  ["zatch", "zatches"], ["plink", "plinks"], ["mudge", "mudges"], ["vorn", "vorns"], ["dribble", "dribbles"], ["sproink", "sproinks"], ["yoffle", "yoffles"]];
const INDIV = ["Zib", "Torv", "Pell", "Quen", "Mabo", "Rix", "Dallo", "Sefa"];
const article = (w) => (/^[aeiou]/.test(w) ? "an" : "a");
// regions: bit0 = in term 0 (A), bit1 = in B, bit2 = in C. model = 8-bit mask of nonempty regions.
const stTrue = (s, model) => {
  const ex = (f) => { for (let reg = 0; reg < 8; reg++) if ((model >> reg & 1) && f(reg)) return true; return false; };
  const inT = (reg, t) => (reg >> t) & 1;
  if (s.t === "all") return !ex((g) => inT(g, s.x) && !inT(g, s.y));
  if (s.t === "no") return !ex((g) => inT(g, s.x) && inT(g, s.y));
  if (s.t === "some") return ex((g) => inT(g, s.x) && inT(g, s.y));
  return ex((g) => inT(g, s.x) && !inT(g, s.y));
};
function validity(prem, concl) {
  const res = [];
  for (const imp of [false, true]) {
    let any = false, ok = true;
    for (let m = 0; m < 256; m++) {
      if (imp && ![0, 1, 2].every((t) => { for (let g = 0; g < 8; g++) if ((m >> g & 1) && (g >> t & 1)) return true; return false; })) continue;
      if (!prem.every((s) => stTrue(s, m))) continue;
      any = true; if (!stTrue(concl, m)) ok = false;
    }
    res.push(any ? ok : null);
  }
  return res[0] === res[1] && res[0] !== null ? res[0] : null; // null = ambiguous or unsatisfiable
}
const stText = (s, T) => ({ all: `All ${T[s.x]} are ${T[s.y]}.`, no: `No ${T[s.x]} are ${T[s.y]}.`, some: `Some ${T[s.x]} are ${T[s.y]}.`, someNot: `Some ${T[s.x]} are not ${T[s.y]}.` })[s.t];
const YN = ["Yes, it must be true", "No, it must be false", "Not enough information to tell"];
const THEMES = [
  [["it snows", "it does not snow", "It snows."], ["school is closed", "school is not closed", "School is closed."], ["Mia builds a snowman", "Mia does not build a snowman", "Mia builds a snowman."]],
  [["the alarm rings", "the alarm does not ring", "The alarm rings."], ["Sam wakes up", "Sam does not wake up", "Sam wakes up."], ["Sam catches the bus", "Sam does not catch the bus", "Sam catches the bus."]],
  [["the shop is open", "the shop is not open", "The shop is open."], ["Dad buys bread", "Dad does not buy bread", "Dad buys bread."], ["we have sandwiches", "we do not have sandwiches", "We have sandwiches."]],
  [["the team wins", "the team does not win", "The team wins."], ["the team gets a trophy", "the team does not get a trophy", "The team gets a trophy."], ["the coach smiles", "the coach does not smile", "The coach smiles."]],
  [["it rains", "it does not rain", "It rains."], ["the match is cancelled", "the match is not cancelled", "The match is cancelled."], ["the players go home early", "the players do not go home early", "The players go home early."]],
  [["the battery is charged", "the battery is not charged", "The battery is charged."], ["the robot moves", "the robot does not move", "The robot moves."], ["the robot reaches the door", "the robot does not reach the door", "The robot reaches the door."]],
  [["the plant gets water", "the plant does not get water", "The plant gets water."], ["the plant grows", "the plant does not grow", "The plant grows."], ["the plant flowers", "the plant does not flower", "The plant flowers."]],
  [["the bell rings", "the bell does not ring", "The bell rings."], ["the class lines up", "the class does not line up", "The class lines up."], ["the class goes outside", "the class does not go outside", "The class goes outside."]],
];
const sent = (c, pos) => cap(pos ? c[0] : c[1]) + ".";

G["sk.syllogism"] = {
  lesson: (p = {}) => p.stage === "cond"
    ? "A **conditional** statement has the form \"**If** P, **then** Q.\" It promises that whenever P happens, Q happens too. It says nothing about what happens when P does not happen.\n\nTwo patterns are **valid**:\n- P is true, so Q must be true.\n- Q is false, so P must be false (if P had happened, Q would have).\n\nTwo patterns are common **traps**:\n- Q is true: P might or might not be true (something else could cause Q).\n- P is false: Q might or might not be true.\n\nExample: \"If it rains, the match is cancelled.\" If the match was **not** cancelled, it did not rain. But if the match **was** cancelled, maybe it rained, or maybe the pitch flooded for another reason.\n\nConditionals can be chained: if P then Q, and if Q then R, so if P then R. \"P **only if** Q\" means the same as \"if P then Q\"."
    : "A **syllogism** is an argument with two statements (**premises**) and a **conclusion**. It is **valid** if the conclusion *must* be true whenever the premises are true, even if the premises themselves are odd or made up.\n\nThat is why made-up words help: \"All bloops are snarfs. All snarfs are glims. So all bloops are glims.\" is valid, whatever bloops are. You are judging the **shape** of the reasoning, not the facts.\n\nA useful check is to draw circles (like a Venn diagram) for each group and try to build a picture where the premises are true but the conclusion is false. If you can, the argument is **not valid**.\n\nExample of an invalid shape: \"All bloops are glims. All snarfs are glims. So all bloops are snarfs.\" Bloops and snarfs could be two separate groups inside the glim circle.",
  gen(r, level, p = {}) {
    const st = p.stage || "cat", d = D(level, p);
    if (st === "cond") {
      const th3 = r.pick(THEMES);
      const chain = d >= 3;
      const nv = chain ? 3 : 2, vars = chain ? th3 : (r.chance() ? th3.slice(0, 2) : th3.slice(1, 3));
      const only = d >= 6 && r.chance(0.5);
      const premTxt = [];
      for (let i = 0; i < nv - 1; i++) premTxt.push(only && i === 0 ? `${cap(vars[i][0])} only if ${vars[i + 1][0]}.` : `If ${vars[i][0]}, then ${vars[i + 1][0]}.`);
      const fi = r.pick([0, nv - 1]), fpos = r.chance();
      const ai = fi === 0 ? nv - 1 : 0;
      const sat = [];
      for (let m = 0; m < 1 << nv; m++) { const v = (i) => !!(m >> i & 1); let ok = true; for (let i = 0; i < nv - 1; i++) if (v(i) && !v(i + 1)) ok = false; if (v(fi) !== fpos) ok = false; if (ok) sat.push(v(ai)); }
      const ans = sat.every((x) => x) ? YN[0] : sat.every((x) => !x) ? YN[1] : YN[2];
      const why = ans === YN[2] ? "The premises allow both possibilities, so we cannot be sure." : fi === 0 ? "Following the chain forward from a true \"if\" part, each \"then\" part must happen." : "If the first event had happened, the chain would force the last one; it did not, so the first did not happen.";
      return fixed(`Read the statements and assume they are true.\n\n> ${premTxt.join("\n> ")}\n> ${sent(vars[fi], fpos)}\n\nMust this be true? **${vars[ai][2]}**`, YN, ans,
        ["\"If P, then Q\" only promises Q when P happens.", fi === 0 ? (fpos ? "Follow the chain forward from the fact." : "When the \"if\" part is false, the statement makes no promise.") : (fpos ? "Q being true does not prove P: something else could cause it." : "If the result did not happen, could the cause have happened?")],
        [why, `Answer: **${ans}**`], { mode: "cond", nv, fi, fpos, ai, only });
    }
    if (st === "ind") {
      const [A, B, C] = r.sample(NONSENSE, 3), x = r.pick(INDIV);
      const T = [A, B, C];
      for (let t = 0; t < 200; t++) {
        const nT = d <= 2 ? 2 : 3;
        const types = d <= 1 ? ["all"] : ["all", "no"];
        const prem = [{ t: r.pick(types), x: 0, y: 1 }]; if (nT === 3) prem.push({ t: r.pick(types), x: 1, y: 2 });
        if (d >= 3 && r.chance(0.3)) prem[prem.length - 1] = { ...prem[prem.length - 1], x: prem[prem.length - 1].y, y: prem[prem.length - 1].x };
        const ft = r.int(0, nT - 1), fpos = d <= 2 ? r.chance(0.75) : r.chance(), qt = r.pick([...Array(nT).keys()].filter((k) => k !== ft));
        const res = [];
        for (let g = 0; g < (1 << nT); g++) {
          const inT = (k) => (g >> k & 1) === 1;
          if (inT(ft) !== fpos) continue;
          if (!prem.every((s) => (s.t === "all" ? !(inT(s.x) && !inT(s.y)) : !(inT(s.x) && inT(s.y))))) continue;
          res.push(inT(qt));
        }
        if (!res.length) continue;
        const ans = res.every((v) => v) ? YN[0] : res.every((v) => !v) ? YN[1] : YN[2];
        if (d <= 1 && ans === YN[2] && r.chance(0.6)) continue;
        const Tp = T.map((w) => w[1]);
        const ptxt = prem.map((s) => stText(s, Tp));
        const fact = `${x} is ${fpos ? "" : "not "}${article(T[ft][0])} ${T[ft][0]}.`;
        return fixed(`Assume these statements are true.\n\n> ${ptxt.join("\n> ")}\n> ${fact}\n\nMust this be true? **${x} is ${article(T[qt][0])} ${T[qt][0]}.**`, YN, ans,
          ["Draw a circle for each group and decide where " + x + " could be.", "If " + x + " could be in two different places, you cannot tell."],
          [ans === YN[0] ? `Every place ${x} could be is inside the ${T[qt][1]} circle.` : ans === YN[1] ? `Every place ${x} could be is outside the ${T[qt][1]} circle.` : `${x} could be inside or outside the ${T[qt][1]} circle.`, `Answer: **${ans}**`],
          { mode: "ind", nT, prem, ft, fpos, qt });
      }
    }
    // categorical syllogism
    const T = r.sample(NONSENSE, 3).map((w) => w[1]);
    const types = L(d, [["all"], ["all"], ["all", "no"], ["all", "no", "some"], ["all", "no", "some", "someNot"], ["all", "no", "some", "someNot"], ["all", "no", "some", "someNot"]]);
    const which = st === "which" || (st === "cat" && d >= 6 && r.chance(0.5));
    for (let t = 0; t < 400; t++) {
      const p1 = r.chance() ? { t: r.pick(types), x: 0, y: 1 } : { t: r.pick(types), x: 1, y: 0 };
      const p2 = r.chance() ? { t: r.pick(types), x: 1, y: 2 } : { t: r.pick(types), x: 2, y: 1 };
      if ((p1.t === "some" || p1.t === "someNot") && (p2.t === "some" || p2.t === "someNot") && d < 6) continue;
      const cands = [];
      for (const ty of types) for (const [a, b] of [[0, 2], [2, 0]]) { const c = { t: ty, x: a, y: b }; const v = validity([p1, p2], c); if (v !== null) cands.push({ c, v }); }
      if (which) {
        const good = cands.filter((x) => x.v), bad = cands.filter((x) => !x.v);
        if (!good.length || bad.length < 2) continue;
        const g = r.pick(good);
        return mc(r, { q: `Assume both premises are true.\n\n> ${stText(p1, T)}\n> ${stText(p2, T)}\n\nWhich conclusion **must** follow?`, correct: stText(g.c, T), wrongs: bad.map((x) => stText(x.c, T)), n: Math.min(4, 1 + bad.length), label: (x) => x,
          hints: ["Sketch the three groups as circles that obey both premises.", "A conclusion follows only if no possible sketch makes it false."], steps: [`Every arrangement that fits the premises makes "${stText(g.c, T)}" true.`, "Each other option fails in at least one arrangement."],
          data: { mode: "which", prem: [p1, p2], stmts: Object.fromEntries(cands.map((x) => [stText(x.c, T), x.c])) } });
      }
      const pick = r.chance(0.5) ? cands.filter((x) => x.v) : cands.filter((x) => !x.v);
      if (!pick.length) continue;
      const { c, v } = r.pick(pick);
      const VAL = ["Valid: the conclusion must follow", "Not valid: the conclusion might be false"];
      return fixed(`Is this argument **valid**?\n\n> ${stText(p1, T)}\n> ${stText(p2, T)}\n> So, ${stText(c, T).charAt(0).toLowerCase() + stText(c, T).slice(1)}`, VAL, v ? VAL[0] : VAL[1],
        ["Ignore what the words mean; focus on the shape of the argument.", "Try to draw circles where both premises are true but the conclusion is false."],
        [v ? "No arrangement of the groups makes the premises true and the conclusion false." : "There is an arrangement where both premises are true but the conclusion is false.", `Answer: **${v ? "Valid" : "Not valid"}**`],
        { mode: "valid", prem: [p1, p2], concl: c });
    }
    return fixed("Is this argument **valid**?\n\n> All bloops are snarfs.\n> All snarfs are glims.\n> So, all bloops are glims.", ["Valid: the conclusion must follow", "Not valid: the conclusion might be false"], "Valid: the conclusion must follow",
      ["Picture the bloop circle inside the snarf circle.", "The snarf circle is inside the glim circle."], ["The bloop circle sits inside the glim circle.", "Answer: **Valid**"], { mode: "valid", prem: [{ t: "all", x: 0, y: 1 }, { t: "all", x: 1, y: 2 }], concl: { t: "all", x: 0, y: 2 } });
  },
};

/* ========================================================= who did it? */
const WD_NAMES = ["Asha", "Ben", "Chloe", "Diego", "Elsa", "Femi", "Grace", "Hiro"];
const WD_DEEDS = ["ate the last muffin", "left the gate open", "hid the TV remote", "spilled the paint", "took the last pencil", "let the cat into the kitchen", "moved the chess pieces"];
const wdTruth = (s, c, me, all) => {
  if (s.t === "was") return c === s.x;
  if (s.t === "wasnt") return c !== s.x;
  if (s.t === "notMe") return c !== me;
  if (s.t === "me") return c === me;
  return !wdTruth(all[s.y], c, s.y, all); // "Y is lying"
};
const wdText = (s, names) => ({ was: `"It was ${names[s.x]}."`, wasnt: `"It wasn't ${names[s.x]}."`, notMe: `"It wasn't me."`, me: `"It was me."`, liar: `"${names[s.y]} is lying."` })[s.t];
G["sk.whoDidIt"] = {
  lesson: "In a **truth-teller puzzle**, some people tell the truth and some lie, and you use logic to find out what really happened.\n\nThe trick is to **test each possibility**. Suppose it was the first person: go through every statement and mark it true or false. Does that match the rule (for example, \"exactly one person is lying\")? If not, cross that possibility out and test the next one.\n\nExample: Ana says \"It was Ben.\" Ben says \"It wasn't me.\" Cy says \"It wasn't me.\" Exactly one is lying. If it was Ben, Ana tells the truth and Ben lies, and Cy tells the truth: one liar, so it fits. Testing Ana or Cy gives two liars, so the answer is Ben.\n\nGood puzzles have exactly **one** possibility that survives. This careful, case-by-case checking is the same reasoning programmers and detectives use.",
  gen(r, level, p = {}) {
    const d = D(level, p);
    const n = clamp((p.n || 3) + (level >= 4 ? 1 : 0), 3, 5), names = r.sample(WD_NAMES, n), deed = r.pick(WD_DEEDS);
    const mode = p.truth || (d >= 6 && r.chance(0.5)) ? "oneTruth" : "oneLiar";
    for (let t = 0; t < 2000; t++) {
      const stmts = names.map((_, i) => {
        const kinds = ["was", "wasnt", "notMe"].concat(level >= 3 ? ["me"] : []);
        const k = r.pick(kinds);
        if (k === "was" || k === "wasnt") { let x = r.int(0, n - 2); if (x >= i) x++; return { t: k, x }; }
        return { t: k };
      });
      if (level >= 5) { const i = r.int(0, n - 1); let y = r.int(0, n - 2); if (y >= i) y++; stmts[i] = { t: "liar", y }; }
      const sols = [];
      for (let c = 0; c < n; c++) {
        const truths = stmts.map((s, i) => wdTruth(s, c, i, stmts));
        const liars = truths.filter((x) => !x).length;
        if (mode === "oneLiar" ? liars === 1 : n - liars === 1) sols.push(c);
      }
      if (sols.length !== 1) continue;
      const c = sols[0];
      const lines = stmts.map((s, i) => `> **${names[i]}:** ${wdText(s, names)}`).join("\n");
      const rule = mode === "oneLiar" ? "Exactly **one** of them is lying; the others tell the truth." : "Exactly **one** of them is telling the truth; the others are lying.";
      return mc(r, { q: `Someone ${deed}. Each friend says one thing.\n\n${lines}\n\n${rule} Who ${deed}?`, correct: names[c], wrongs: names, n, label: (x) => x,
        hints: ["Test one person at a time: suppose they did it.", mode === "oneLiar" ? "For each guess, count the false statements. You need exactly one." : "For each guess, count the true statements. You need exactly one."],
        steps: [`If it was ${names[c]}: ${stmts.map((s, i) => `${names[i]} ${wdTruth(s, c, i, stmts) ? "tells the truth" : "lies"}`).join(", ")}.`, `That fits the rule, and every other guess does not. Answer: **${names[c]}**`],
        data: { names, stmts, mode } });
    }
    throw new Error("whoDidIt: no unique puzzle");
  },
};

/* ============================================================ banks */
G["sk.mbank"] = {
  lesson: (p = {}) => (MBANKS[p.bank] ? MBANKS[p.bank].lesson : "Choose the best answer."),
  gen(r, level, p = {}) {
    const B = MBANKS[p.bank];
    const [q, a, w, why] = pickWindow(r, level, B.items);
    const n = Math.min(1 + w.length, p.young ? L(level, [3, 3, 3, 4, 4]) : L(level, [3, 3, 4, 4, 4]));
    const res = mc(r, { q, correct: a, wrongs: w, n, label: (v) => v, hints: [B.tip, "x"], steps: [why, `Answer: **${a}**`], data: { bank: p.bank } });
    res.hints[1] = `You can rule out: "${res.choices.find((c) => c !== a)}".`;
    return res;
  },
};

/* ========================================================= vocabulary */
G["sk.vocab"] = vocabGen(GLOSSARY, { label: "term" });

export const GENERATORS = G;

/* ============================================================== SKILLS */
const S = (id, name, grade, category, topic, gen, params = {}) => ({ id, name, grade, category, topic, gen, params });
const B = (id, name, grade, topic, bank) => S(id, name, grade, MBANKS[bank].cat, topic, "sk.mbank", grade === "prek" || grade === "k" ? { bank, young: true } : { bank });
const GN = { prek: "Pre-K", k: "K", college: "College" }, gn = (g) => GN[g] || g;
const V = (id, grade, from, to) => S(id, `Study skills vocabulary (${from === to ? gn(from) : `${gn(from)}–${gn(to)}`})`, grade, "skills", "Vocabulary", "sk.vocab", { from, to });

export const SKILLS = [
  /* Pre-K */
  S("sk-pk-abc-next", "What letter comes next?", "prek", "skills", "The alphabet", "sk.abcOrder", { stage: "next" }),
  S("sk-pk-key-match", "Find the key for a letter", "prek", "typing", "Exploring the keyboard", "sk.keyRow", { stage: "match" }),
  S("sk-pk-pic-schedule", "Read a picture schedule", "prek", "skills", "Routines", "sk.picSchedule", {}),
  S("sk-pk-picto", "Picture graphs: which has more?", "prek", "thinking", "Reading charts", "sk.chartRead", { stage: "picto" }),
  S("sk-pk-sort-count", "Sort and count shapes", "prek", "thinking", "Sorting", "sk.sortFilter", { stage: "young" }),
  B("sk-pk-feelings", "Feelings and calming down", "prek", "Feelings", "pkFeel"),
  B("sk-pk-tidy", "Tidy-up time", "prek", "Routines", "pkTidy"),
  B("sk-pk-screens", "Using tablets kindly and safely", "prek", "Digital safety", "pkTech"),
  /* K */
  S("sk-k-abc-first", "Which word comes first in ABC order?", "k", "skills", "Alphabetical order", "sk.abcOrder", { stage: "first" }),
  S("sk-k-which-hand", "Which hand types the key?", "k", "typing", "Keyboard basics", "sk.keyRow", { stage: "hand" }),
  S("sk-k-pic-schedule", "Before and after on a schedule", "k", "skills", "Routines", "sk.picSchedule", { tier: 1 }),
  S("sk-k-picto", "Read a picture graph", "k", "thinking", "Reading charts", "sk.chartRead", { stage: "picto", tier: 1 }),
  S("sk-k-sort-count", "Sort by colour and shape", "k", "thinking", "Sorting", "sk.sortFilter", { stage: "young", tier: 1 }),
  B("sk-k-directions", "Listening and following directions", "k", "Listening", "kListen"),
  B("sk-k-computer", "Parts of a computer", "k", "Computer basics", "kComputer"),
  V("sk-k-vocab", "k", "prek", "k"),
  /* Grade 1 */
  S("sk-1-abc-order", "Put words in ABC order", "1", "skills", "Alphabetical order", "sk.abcOrder", { stage: "order" }),
  S("sk-1-key-rows", "Keyboard rows", "1", "typing", "Keyboard basics", "sk.keyRow", { stage: "row" }),
  B("sk-1-book-parts", "Parts of a book", "1", "Books", "bookParts"),
  B("sk-1-ask-help", "Asking for help", "1", "Learning behaviours", "askHelp"),
  S("sk-1-bar-graph", "Read a bar graph", "1", "thinking", "Reading charts", "sk.chartRead", { stage: "bars" }),
  S("sk-1-countdown", "Days until an event", "1", "skills", "Calendars", "sk.countdown", { stage: "same" }),
  S("sk-1-table-count", "Count rows in a table", "1", "thinking", "Sorting information", "sk.sortFilter", {}),
  S("sk-1-time-left", "How much time is left?", "1", "skills", "Time management", "sk.freeTime", { stage: "left" }),
  /* Grade 2 */
  S("sk-2-guide-words", "Dictionary guide words", "2", "skills", "Dictionary skills", "sk.guideWords", {}),
  S("sk-2-abc-second", "ABC order to the second letter", "2", "skills", "Alphabetical order", "sk.abcOrder", { stage: "second" }),
  S("sk-2-contents", "Use a table of contents", "2", "media", "Text features", "sk.toc", { stage: "toc" }),
  S("sk-2-timetable", "Read a bus timetable", "2", "skills", "Timetables", "sk.timetable", {}),
  B("sk-2-read-strategies", "Before, during and after reading", "2", "Reading strategies", "readStrat"),
  B("sk-2-online-safety", "Staying safe online", "2", "Digital citizenship", "netSafety"),
  S("sk-2-bar-graph", "Bar graphs: more, less and total", "2", "thinking", "Reading charts", "sk.chartRead", { stage: "bars", tier: 1 }),
  V("sk-2-vocab", "2", "1", "2"),
  /* Grade 3 */
  S("sk-3-guide-words", "Guide words: close calls", "3", "skills", "Dictionary skills", "sk.guideWords", { tier: 2 }),
  S("sk-3-index", "Use an index", "3", "media", "Text features", "sk.toc", { stage: "index" }),
  S("sk-3-one-hand", "One-hand words", "3", "typing", "Keyboard basics", "sk.keyRow", { stage: "oneHand" }),
  S("sk-3-who-did-it", "Who did it? Truth-teller puzzles", "3", "thinking", "Logic puzzles", "sk.whoDidIt", { n: 3 }),
  B("sk-3-teamwork", "Working as a team", "3", "Collaboration", "teamwork"),
  B("sk-3-memory", "Memory tricks", "3", "Memory", "memoryKids"),
  S("sk-3-estimate", "Estimate reading time", "3", "thinking", "Estimation", "sk.estimate", {}),
  S("sk-3-will-it-fit", "Will it fit in my free time?", "3", "skills", "Time management", "sk.freeTime", { stage: "fit" }),
  /* Grade 4 */
  S("sk-4-typing-time", "Typing time and speed", "4", "typing", "Typing speed", "sk.typingRate", {}),
  S("sk-4-test-percent", "Percent scores on tests", "4", "tests", "Test scores", "sk.testScore", { stage: "percent" }),
  S("sk-4-timetable", "Timetables: journeys and deadlines", "4", "skills", "Timetables", "sk.timetable", { tier: 1 }),
  B("sk-4-paraphrase", "Putting ideas in your own words", "4", "Paraphrasing", "paraphrase"),
  B("sk-4-test-prep", "Getting ready for a test", "4", "Test preparation", "testPrep"),
  S("sk-4-acrostic", "Acrostic memory sentences", "4", "skills", "Memory", "sk.mnemonic", { stage: "acrostic" }),
  S("sk-4-venn", "Read a Venn diagram", "4", "thinking", "Graphic organisers", "sk.chartRead", { stage: "venn" }),
  V("sk-4-vocab", "4", "3", "4"),
  /* Grade 5 */
  B("sk-5-skim-scan", "Skimming and scanning", "5", "Reading strategies", "skimScan"),
  B("sk-5-ads", "Spotting ads and sponsored content", "5", "Digital literacy", "adsOnline"),
  S("sk-5-must-be-true", "Must it be true? (all and no)", "5", "thinking", "Deductive reasoning", "sk.syllogism", { stage: "ind" }),
  S("sk-5-who-did-it", "Who did it? More suspects", "5", "thinking", "Logic puzzles", "sk.whoDidIt", { n: 4 }),
  S("sk-5-filter", "Filter and sort a table", "5", "media", "Sorting information", "sk.sortFilter", { tier: 2 }),
  S("sk-5-add-days", "Dates after a number of days", "5", "skills", "Calendars", "sk.countdown", { stage: "addDays" }),
  S("sk-5-estimate", "Estimate study time", "5", "thinking", "Estimation", "sk.estimate", { tier: 1 }),
  S("sk-5-text-features", "Contents pages and indexes", "5", "media", "Text features", "sk.toc", { stage: "mix", tier: 1 }),
  /* Grade 6 */
  B("sk-6-cornell", "Cornell-style notes", "6", "Note-taking", "cornell"),
  B("sk-6-keywords", "Research questions and keywords", "6", "Research skills", "keywords"),
  S("sk-6-score-targets", "Score targets and averages", "6", "tests", "Test scores", "sk.testScore", { stage: "need" }),
  S("sk-6-guide-pages", "Which dictionary page?", "6", "skills", "Dictionary skills", "sk.guideWords", { pages: true, tier: 2 }),
  S("sk-6-timetable", "Timetables: waits and connections", "6", "skills", "Timetables", "sk.timetable", { tier: 2 }),
  S("sk-6-acronyms", "Acronyms as memory aids", "6", "skills", "Memory", "sk.mnemonic", { stage: "acronym" }),
  S("sk-6-most-tasks", "Fit the most tasks", "6", "skills", "Time management", "sk.freeTime", { stage: "max" }),
  V("sk-6-vocab", "6", "5", "6"),
  /* Grade 7 */
  B("sk-7-preview-method", "The preview-question-read-recall-review method", "7", "Reading strategies", "previewRead"),
  B("sk-7-primary", "Primary and secondary sources", "7", "Research skills", "primarySec"),
  S("sk-7-syllogisms", "Valid or not? Syllogisms", "7", "thinking", "Deductive reasoning", "sk.syllogism", { stage: "cat" }),
  S("sk-7-typing-plans", "Typing speed plans", "7", "typing", "Typing speed", "sk.typingRate", { tier: 2 }),
  S("sk-7-circle-graph", "Read a circle graph", "7", "thinking", "Reading charts", "sk.chartRead", { stage: "pie" }),
  S("sk-7-one-truth", "Truth-teller puzzles: one honest friend", "7", "thinking", "Logic puzzles", "sk.whoDidIt", { n: 4, truth: "oneTruth" }),
  S("sk-7-filter", "Filtering data with two rules", "7", "media", "Sorting information", "sk.sortFilter", { tier: 3 }),
  S("sk-7-estimate", "Estimate workloads", "7", "thinking", "Estimation", "sk.estimate", { tier: 2 }),
  /* Grade 8 */
  B("sk-8-memory", "How memory works best", "8", "Memory", "memoryAdv"),
  B("sk-8-group-roles", "Roles in group projects", "8", "Collaboration", "groupWork"),
  S("sk-8-weighted", "Weighted grades", "8", "tests", "Grades", "sk.testScore", { stage: "weighted" }),
  S("sk-8-if-then", "If-then reasoning", "8", "thinking", "Deductive reasoning", "sk.syllogism", { stage: "cond" }),
  S("sk-8-school-days", "Count school days to a deadline", "8", "skills", "Planning", "sk.countdown", { stage: "weekdays" }),
  S("sk-8-timetable", "Complex timetables", "8", "skills", "Timetables", "sk.timetable", { tier: 3 }),
  S("sk-8-fill-time", "Fill your time wisely", "8", "skills", "Time management", "sk.freeTime", { stage: "max", tier: 2 }),
  V("sk-8-vocab", "8", "7", "8"),
  /* Grade 9 */
  B("sk-9-plagiarism", "Plagiarism and paraphrasing", "9", "Academic honesty", "plagiarism"),
  B("sk-9-exam-prep", "Exam preparation and test anxiety", "9", "Exam preparation", "examPrep"),
  S("sk-9-gpa", "Grade point average", "9", "tests", "Grades", "sk.gpa", { stage: "simple" }),
  S("sk-9-syllogisms", "Syllogisms with no and some", "9", "thinking", "Deductive reasoning", "sk.syllogism", { stage: "cat", tier: 2 }),
  S("sk-9-weighted", "Weighted course grades", "9", "tests", "Grades", "sk.testScore", { stage: "weighted", tier: 2 }),
  S("sk-9-filter", "Sort, filter and summarise data", "9", "media", "Sorting information", "sk.sortFilter", { tier: 4 }),
  S("sk-9-typing-saved", "Time saved by faster typing", "9", "typing", "Typing speed", "sk.typingRate", { tier: 3 }),
  S("sk-9-who-did-it", "Truth-teller puzzles: up to five suspects", "9", "thinking", "Logic puzzles", "sk.whoDidIt", { n: 4, tier: 2 }),
  /* Grade 10 */
  B("sk-10-citing", "Why and how we cite", "10", "Citations", "citeConcepts"),
  B("sk-10-procrastination", "Beating procrastination", "10", "Self-regulation", "procrast"),
  S("sk-10-gpa-credits", "GPA with credit hours", "10", "tests", "Grades", "sk.gpa", { stage: "credits" }),
  S("sk-10-chains", "Chains of if-then statements", "10", "thinking", "Deductive reasoning", "sk.syllogism", { stage: "cond", tier: 2 }),
  S("sk-10-line-graph", "Trends on a line graph", "10", "thinking", "Reading charts", "sk.chartRead", { stage: "line" }),
  S("sk-10-estimate", "Estimation for planning", "10", "thinking", "Estimation", "sk.estimate", { tier: 3 }),
  S("sk-10-school-days", "School days with holidays", "10", "skills", "Planning", "sk.countdown", { stage: "weekdays", tier: 2 }),
  V("sk-10-vocab", "10", "9", "10"),
  /* Grade 11 */
  B("sk-11-exam-planning", "Planning revision for exams", "11", "Exam strategy", "examPlan"),
  B("sk-11-correlation", "Correlation and causation", "11", "Statistics literacy", "correlation"),
  S("sk-11-gpa-target", "Planning for a target GPA", "11", "tests", "Grades", "sk.gpa", { stage: "need" }),
  S("sk-11-which-conclusion", "Which conclusion follows?", "11", "thinking", "Deductive reasoning", "sk.syllogism", { stage: "which", tier: 2 }),
  S("sk-11-final-exam", "Score needed on the final", "11", "tests", "Grades", "sk.testScore", { stage: "final" }),
  S("sk-11-typing-plans", "Typing workload maths", "11", "typing", "Typing speed", "sk.typingRate", { tier: 4 }),
  S("sk-11-filter", "Data queries in tables", "11", "media", "Sorting information", "sk.sortFilter", { tier: 5 }),
  S("sk-11-timetable", "Travel planning with timetables", "11", "skills", "Timetables", "sk.timetable", { tier: 4 }),
  /* Grade 12 */
  B("sk-12-integrity", "Academic integrity", "12", "Academic honesty", "integrity"),
  B("sk-12-research-articles", "Reading research articles", "12", "Academic research", "research"),
  B("sk-12-digital", "Algorithms, privacy and synthetic media", "12", "Digital literacy", "digital12"),
  S("sk-12-weighted-gpa", "Weighted (Honors/AP) GPA", "12", "tests", "Grades", "sk.gpa", { stage: "honors" }),
  S("sk-12-conditionals", "Conditionals and 'only if'", "12", "thinking", "Deductive reasoning", "sk.syllogism", { stage: "cond", tier: 4 }),
  S("sk-12-estimate", "Quick estimates for big tasks", "12", "thinking", "Estimation", "sk.estimate", { tier: 4 }),
  S("sk-12-percent-change", "Percent change on a graph", "12", "thinking", "Reading charts", "sk.chartRead", { stage: "line", tier: 2 }),
  V("sk-12-vocab", "12", "11", "12"),
  /* College */
  B("sk-col-integrity", "Integrity in university work", "college", "Academic honesty", "colIntegrity"),
  B("sk-col-stats", "Statistics literacy", "college", "Statistics literacy", "statsLit"),
  B("sk-col-arguments", "Evaluating arguments", "college", "Reasoning", "argEval"),
  B("sk-col-papers", "Reading a research paper", "college", "Academic research", "papers"),
  S("sk-col-cum-gpa", "Cumulative GPA", "college", "tests", "Grades", "sk.gpa", { stage: "cumulative" }),
  S("sk-col-syllogisms", "Advanced syllogisms", "college", "thinking", "Deductive reasoning", "sk.syllogism", { stage: "cat", tier: 3 }),
  S("sk-col-syllabus", "Syllabus grading rules", "college", "tests", "Grades", "sk.testScore", { stage: "drop" }),
  V("sk-col-vocab", "college", "college", "college"),
];
