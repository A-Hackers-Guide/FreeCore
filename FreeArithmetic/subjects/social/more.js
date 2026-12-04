// Social studies expansion: new fact/sorting banks, procedural generators (more-gen.js) and a
// glossary-driven vocabulary skill for every grade. Merged into subjects/social/index.js.
import { L, mcq, multiQ, elimHint, cap } from "./util.js";
import { vocabGen } from "../../engine/vocab.js";
import { GENERATORS as PROC } from "./more-gen.js";
import { GLOSSARY } from "./glossary.js";
import { MORE_FACTS_A, MORE_SORT_A } from "./more-facts-a.js";
import { MORE_FACTS_B, MORE_SORT_B } from "./more-facts-b.js";
import { MORE_FACTS_C, MORE_SORT_C } from "./more-facts-c.js";

export const MORE_FACTS = { ...MORE_FACTS_A, ...MORE_FACTS_B, ...MORE_FACTS_C };
export const MORE_SORT = { ...MORE_SORT_A, ...MORE_SORT_B, ...MORE_SORT_C };
export { GLOSSARY };

// How much of a bank (from the start) each level may draw from, and how many choices to show.
export const poolSize = (n, level) => Math.min(n, Math.max(3, Math.ceil(n * L(level, [0.5, 0.65, 0.8, 1, 1]))));
export const nChoices = (level, max = 5) => Math.min(max, L(level, [3, 3, 4, 4, 5]));

const G = { ...PROC };

G["soc.mfact"] = {
  lesson: (p = {}) => (MORE_FACTS[p.bank] ? MORE_FACTS[p.bank].lesson : "Read each question carefully and choose the best answer."),
  gen(r, level, p = {}) {
    const bank = MORE_FACTS[p.bank];
    const idx = r.int(0, poolSize(bank.items.length, level) - 1);
    const it = bank.items[idx];
    const { choices, a } = mcq(r, it.a, it.w, nChoices(level, p.maxChoices || 5));
    return {
      q: it.q, a, choices, keypad: "choice",
      hints: [bank.hint, elimHint(choices, a.index, r, Math.max(1, choices.length - 2))],
      steps: [`The answer is **${it.a}**.`, it.why || `${cap(it.a)} is the best match for the question.`],
      data: { bank: p.bank, idx, n: choices.length },
    };
  },
};

G["soc.msort"] = {
  lesson: (p = {}) => (MORE_SORT[p.bank] ? MORE_SORT[p.bank].lesson : "Sort each item into the right group."),
  gen(r, level, p = {}) {
    const bank = MORE_SORT[p.bank];
    const items = bank.items;
    const cats = bank.cats;
    const list = cats.map((c) => `**${c}**`);
    const catList = list.length > 1 ? list.slice(0, -1).join(", ") + " or " + list[list.length - 1] : list[0];
    if (level <= 3) {
      const per = {};
      items.forEach((it, i) => { (per[it.c] = per[it.c] || []).push(i); });
      const frac = L(level, [0.6, 0.8, 1]);
      const pool = [];
      for (const c of cats) pool.push(...per[c].slice(0, Math.max(2, Math.ceil(per[c].length * frac))));
      const idx = r.pick(pool);
      const it = items[idx];
      const choices = cats.slice();
      return {
        q: `Which group does this belong in: ${catList}?\n\n**${cap(it.t)}**`,
        a: { kind: "choice", index: choices.indexOf(it.c) }, choices, keypad: "choice",
        hints: [bank.hint, `Read the lesson's description of each group and see which one fits "${it.t}".`],
        steps: [`**${cap(it.t)}** belongs in the **${it.c}** group.`, it.why || `It matches the description of ${it.c}.`],
        data: { bank: p.bank, mode: "one", idx },
      };
    }
    const target = r.pick(cats);
    const k = p.small ? 4 : level === 4 ? 4 : 5;
    const yes = items.map((_, i) => i).filter((i) => items[i].c === target);
    const no = items.map((_, i) => i).filter((i) => items[i].c !== target);
    const nYes = r.int(1, Math.min(yes.length, k - 1));
    const pick = [...r.sample(yes, nYes), ...r.sample(no, k - nYes)];
    const { choices, a } = multiQ(r, pick.map((i) => ({ label: cap(items[i].t), ok: items[i].c === target })));
    const order = choices.map((lab) => pick.find((i) => cap(items[i].t) === lab));
    return {
      q: bank.ask(target), a, choices, keypad: "choice",
      hints: [bank.hint, `There ${nYes === 1 ? "may be only one" : "may be more than one"} correct choice. Check every item against the meaning of "${target}".`],
      steps: [...order.map((i) => `**${cap(items[i].t)}**: ${items[i].c}${items[i].why ? ". " + items[i].why : "."}`),
        `So the ${target} items are: ${order.filter((i) => items[i].c === target).map((i) => items[i].t).join("; ")}.`],
      data: { bank: p.bank, mode: "multi", target, items: order },
    };
  },
};

G["soc.vocab"] = vocabGen(GLOSSARY);
// Young learners: at most 4 choices, so level 5 mixes the level 3 and 4 question styles.
G["soc.vocabEarly"] = { lesson: G["soc.vocab"].lesson, gen: (r, level, p = {}) => G["soc.vocab"].gen(r, level === 5 ? (r.chance(0.5) ? 3 : 4) : level, p) };

export const GENERATORS = G;

/* ------------------------------------------------------------------ skills */
const S = (id, name, grade, category, topic, gen, params = {}) => ({ id: "soc-" + id, name, grade, category, topic, gen, params });
const F = (id, name, grade, category, topic, bank, extra = {}) => S(id, name, grade, category, topic, "soc.mfact", { bank, ...extra });
const K = (id, name, grade, category, topic, bank, extra = {}) => S(id, name, grade, category, topic, "soc.msort", { bank, ...extra });
const V = (grade, from, name) => S(`${grade === "college" ? "c" : grade === "prek" ? "pk" : grade === "k" ? "k" : "g" + grade}-vocab`, name, grade, grade === "college" ? "psychology" : "community", "Vocabulary", grade === "prek" || grade === "k" ? "soc.vocabEarly" : "soc.vocab", { from, to: grade });

export const SKILLS = [
  // Pre-K
  V("prek", "prek", "Social studies words: me and my world"),
  S("pk-classvote", "Our class vote", "prek", "civics", "Voting", "soc.classVote", { max: 5 }),
  S("pk-days", "Days of the week", "prek", "community", "Calendar", "soc.calendar", { mode: "days" }),
  F("pk-feelings", "Feelings and kindness", "prek", "community", "Getting along", "feelings", { maxChoices: 3 }),
  F("pk-safety", "Staying safe", "prek", "community", "Safety", "safety", { maxChoices: 3 }),
  F("pk-seasons", "Weather and seasons", "prek", "geography", "Weather", "seasons", { maxChoices: 3 }),
  K("pk-earth", "Caring for the Earth", "prek", "geography", "Our Earth", "earthCare", { small: true }),
  // Kindergarten
  V("k", "prek", "Social studies words: home and school"),
  S("k-classvote", "Counting class votes", "k", "civics", "Voting", "soc.classVote", { max: 10 }),
  S("k-week", "Yesterday, today and tomorrow", "k", "community", "Calendar", "soc.calendar", { mode: "week" }),
  F("k-jobs", "Work and jobs", "k", "economics", "Jobs", "jobs", { maxChoices: 4 }),
  F("k-homes", "Homes around the world", "k", "cultures", "Homes", "homes", { maxChoices: 4 }),
  F("k-location", "Location words", "k", "geography", "Where is it?", "location", { maxChoices: 4 }),
  K("k-safe", "Safe or not safe?", "k", "community", "Safety", "safeUnsafe", { small: true }),
  // Grade 1
  V("1", "k", "Social studies words: communities"),
  S("g1-months", "Months of the year", "1", "community", "Calendar", "soc.calendar", { mode: "months" }),
  S("g1-pictograph", "Reading pictographs", "1", "community", "Data", "soc.dataRead", { kind: "picto" }),
  S("g1-gridsteps", "Counting squares on a map", "1", "geography", "Maps", "soc.gridSteps"),
  F("g1-places", "Places in a community", "1", "community", "Communities", "communityPlaces"),
  F("g1-landmarks", "American landmarks", "1", "ushistory", "Landmarks", "landmarksUS"),
  F("g1-cultures", "Families and cultures", "1", "cultures", "Cultures", "cultures1"),
  // Grade 2
  V("2", "1", "Social studies words: maps, money and leaders"),
  S("g2-bargraph", "Reading bar graphs", "2", "community", "Data", "soc.dataRead", { kind: "bars" }),
  S("g2-saving", "Saving for a goal", "2", "economics", "Saving", "soc.saveGoal"),
  F("g2-barter", "Trade, barter and money", "2", "economics", "Trade", "barter"),
  F("g2-leaders", "Mayor, governor and President", "2", "civics", "Government", "leadersLevels"),
  F("g2-mapparts", "Parts of a map", "2", "geography", "Maps", "mapParts"),
  K("g2-naturalhuman", "Natural or human-made features", "2", "geography", "Features", "naturalHuman"),
  // Grade 3
  V("3", "2", "Social studies words: communities and colonies"),
  S("g3-datatable", "Reading data tables", "3", "geography", "Data", "soc.dataRead", { kind: "table" }),
  S("g3-decades", "Decades", "3", "ushistory", "Timelines", "soc.decade", { mode: "decade" }),
  F("g3-localgov", "Local government and services", "3", "civics", "Government", "localGov"),
  F("g3-settlements", "Early colonies and settlements", "3", "ushistory", "Colonies", "settlements"),
  F("g3-citizenship", "Citizens and voting", "3", "civics", "Citizenship", "citizenship"),
  F("g3-worldlandmarks", "Famous landmarks of the world", "3", "geography", "World", "landmarksWorld"),
  // Grade 4
  V("4", "3", "Social studies words: regions and resources"),
  S("g4-centuries", "Centuries in history", "4", "ushistory", "Timelines", "soc.decade", { mode: "century" }),
  S("g4-linegraph", "Reading climate line graphs", "4", "geography", "Data", "soc.dataRead", { kind: "line" }),
  F("g4-usgeo", "U.S. rivers, mountains and lakes", "4", "geography", "U.S. geography", "usGeo"),
  F("g4-biomes", "Climate regions and biomes", "4", "geography", "Climate", "biomes"),
  K("g4-renewable", "Renewable or nonrenewable?", "4", "economics", "Resources", "renewable"),
  F("g4-laws", "Laws, courts and rights", "4", "civics", "Laws", "lawsCourts"),
  // Grade 5
  V("5", "4", "Social studies words: founding a nation"),
  S("g5-coords", "Comparing coordinates", "5", "geography", "Coordinates", "soc.coordCompare"),
  S("g5-doubletable", "Comparing colonial towns (data)", "5", "ushistory", "Data", "soc.dataRead", { kind: "double" }),
  F("g5-colregions", "Colonial regions and economies", "5", "ushistory", "Colonies", "colonialRegions"),
  F("g5-founding", "Founding documents", "5", "civics", "Founding", "founding"),
  F("g5-newnation", "The early republic", "5", "ushistory", "New nation", "newNation"),
  K("g5-patriot", "Patriot or Loyalist?", "5", "ushistory", "Revolution", "patriotLoyalist"),
  // Grade 6
  V("6", "5", "Social studies words: ancient worlds"),
  S("g6-election", "Plurality and majority", "6", "civics", "Elections", "soc.election"),
  S("g6-budget", "Reading a town budget", "6", "economics", "Government budgets", "soc.budget"),
  F("g6-worldgeo", "Rivers, deserts and mountains of the world", "6", "geography", "World geography", "worldGeo"),
  F("g6-earlyhumans", "Early humans and the first farmers", "6", "worldhistory", "Prehistory", "earlyHumans"),
  F("g6-govtypes", "Types of government", "6", "civics", "Government", "govTypes"),
  K("g6-econsystems", "Traditional, command or market?", "6", "economics", "Economic systems", "econSystems3"),
  // Grade 7
  V("7", "6", "Social studies words: medieval and early modern"),
  S("g7-mapratio", "Map scale ratios", "7", "geography", "Maps", "soc.mapRatio"),
  S("g7-pctchange", "Population percent change", "7", "geography", "Population", "soc.pctChange"),
  F("g7-africa", "Kingdoms of West Africa and beyond", "7", "worldhistory", "Medieval world", "africaKingdoms"),
  F("g7-asia", "China and Japan in the Middle Ages", "7", "worldhistory", "Medieval world", "medievalAsia"),
  F("g7-byzantine", "The Byzantine Empire and the Islamic world", "7", "worldhistory", "Medieval world", "byzantineIslam"),
  K("g7-feudal", "Feudal Europe or feudal Japan?", "7", "worldhistory", "Feudalism", "feudalEJ"),
  // Grade 8
  V("8", "7", "Social studies words: a growing nation"),
  S("g8-thresholds", "Majorities and supermajorities", "8", "civics", "Lawmaking", "soc.voteThreshold"),
  S("g8-exchange", "Exchange rates", "8", "economics", "Trade", "soc.exchange"),
  F("g8-jackson", "The age of Jackson and reform", "8", "ushistory", "1800s", "jacksonReform"),
  F("g8-principles", "Principles of the Constitution", "8", "civics", "Constitution", "principles"),
  F("g8-economy", "The growing American economy", "8", "ushistory", "1800s", "earlyEconomy"),
  K("g8-unionconfed", "Union or Confederacy?", "8", "ushistory", "Civil War", "unionConfed"),
  // Grade 9
  V("9", "8", "Social studies words: the modern world"),
  S("g9-utc", "UTC offsets and the date", "9", "geography", "Time zones", "soc.utc"),
  S("g9-demography", "Birth rates and dependency ratios", "9", "geography", "Population", "soc.demog"),
  F("g9-themes", "The five themes of geography", "9", "geography", "Geography skills", "geoThemes"),
  F("g9-indrev", "The Industrial Revolution", "9", "worldhistory", "Modern world", "industrialRev"),
  F("g9-enlightenment", "The Enlightenment", "9", "worldhistory", "Modern world", "enlightenment"),
  K("g9-pushpull", "Push and pull factors", "9", "geography", "Migration", "pushPull"),
  // Grade 10
  V("10", "9", "Social studies words: the 20th-century world"),
  S("g10-rcv", "Ranked-choice voting rounds", "10", "civics", "Elections", "soc.rcvRounds"),
  S("g10-growth", "Economic growth rates", "10", "economics", "Development", "soc.growth"),
  F("g10-intlorgs", "Human rights and international organisations", "10", "worldhistory", "Modern world", "intlOrgs"),
  F("g10-ideologies", "Economic and political systems", "10", "civics", "Political systems", "ideologies"),
  F("g10-histthinking", "Thinking like a historian", "10", "worldhistory", "Historical thinking", "histThinking"),
  K("g10-sectors", "Economic sectors", "10", "economics", "Economic systems", "sectors"),
  // Grade 11
  V("11", "10", "Social studies words: modern U.S. history"),
  S("g11-taxbrackets", "Progressive tax brackets", "11", "economics", "Taxes", "soc.taxBrackets"),
  S("g11-realnominal", "Real and nominal prices", "11", "economics", "Prices", "soc.realNominal"),
  S("g11-trends", "Historical trends and percent change", "11", "ushistory", "Data", "soc.dataRead", { kind: "pctline" }),
  F("g11-progressive", "The Gilded Age and Progressive Era", "11", "ushistory", "1900s", "progressive"),
  F("g11-rights", "Movements for equal rights", "11", "ushistory", "1900s", "rightsMovements"),
  F("g11-migration", "Population movement in modern U.S. history", "11", "ushistory", "1900s", "migrationUS"),
  // Grade 12
  V("12", "11", "Social studies words: government and economics"),
  S("g12-apportion", "Apportionment (Hamilton's method)", "12", "civics", "Representation", "soc.apportion"),
  S("g12-pricecontrols", "Price ceilings and floors", "12", "economics", "Markets", "soc.priceControls"),
  F("g12-liberties", "Civil liberties and civil rights", "12", "civics", "Constitution", "civilLiberties"),
  F("g12-fed", "Money, banking and the Federal Reserve", "12", "economics", "Macroeconomics", "fedBanking"),
  F("g12-media", "Public opinion, polls and the media", "12", "civics", "Public opinion", "mediaPolls"),
  K("g12-taxstructure", "Progressive, regressive or proportional?", "12", "economics", "Taxes", "taxStructure"),
  // College
  V("college", "12", "Social science vocabulary"),
  S("c-cpi", "Building a CPI from a market basket", "college", "economics", "Macroeconomics", "soc.cpiBasket"),
  S("c-marginal", "Marginal cost and profit maximisation", "college", "economics", "Microeconomics", "soc.marginal"),
  S("c-surplus", "Consumer surplus, producer surplus and deadweight loss", "college", "economics", "Microeconomics", "soc.surplus"),
  S("c-elasticity2", "Income and cross-price elasticity", "college", "economics", "Microeconomics", "soc.elasticity2"),
  S("c-ppf", "Production possibilities and opportunity cost", "college", "economics", "Microeconomics", "soc.ppf"),
  S("c-moneymacro", "Real interest and the quantity equation", "college", "economics", "Macroeconomics", "soc.moneyMacro"),
  K("c-unemptypes", "Types of unemployment", "college", "economics", "Macroeconomics", "unempTypes"),
  S("c-correlation", "Correlation and descriptive statistics", "college", "psychology", "Research methods", "soc.correlation"),
  F("c-psymethods", "Psychology: research methods", "college", "psychology", "Research methods", "psyMethods"),
  F("c-psybrain", "Psychology: the brain and nervous system", "college", "psychology", "Biological psychology", "psyBrain"),
  F("c-psylearning", "Psychology: learning and conditioning", "college", "psychology", "Learning", "psyLearning"),
  K("c-reinforcement", "Reinforcement or punishment?", "college", "psychology", "Learning", "reinforcement"),
  F("c-psymemory", "Psychology: memory", "college", "psychology", "Cognition", "psyMemory"),
  F("c-psydevelopment", "Psychology: human development", "college", "psychology", "Development", "psyDevelopment"),
  F("c-psysocial", "Psychology: social psychology", "college", "psychology", "Social psychology", "psySocial"),
  F("c-sociology", "Sociology: key concepts and thinkers", "college", "psychology", "Sociology", "sociology"),
  S("c-crosstab", "Reading survey cross-tabulations", "college", "psychology", "Sociology", "soc.crosstab"),
];
