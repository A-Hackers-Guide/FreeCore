// Lesson extras, glossaries, lab links, quests and the adventure path.
// Pure ES module (no DOM) so node tests can import it.
import { GRADES } from "./contract.js";
import { hashStr, makeRng, addDays, dayNumber } from "./rng.js";

const GI = Object.fromEntries(GRADES.map((g, i) => [g.id, i]));
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* ------------------------------------------------------------ glossaries */
const GLOSSARY_LOADERS = {
  math: () => import("../subjects/math/glossary.js"),
  science: () => import("../subjects/science/glossary.js"),
  ela: () => import("../subjects/ela/glossary.js"),
  social: () => import("../subjects/social/glossary.js"),
  cs: () => import("../subjects/cs/glossary.js"),
  arts: () => import("../subjects/arts/glossary.js"),
  health: () => import("../subjects/health/glossary.js"),
  finlit: () => import("../subjects/finlit/glossary.js"),
  study: () => import("../subjects/study/glossary.js"),
};
export const hasGlossary = (area) => !!GLOSSARY_LOADERS[area];
export const glossaryAreas = () => Object.keys(GLOSSARY_LOADERS);
const gcache = {};
export function loadGlossary(area) {
  if (!GLOSSARY_LOADERS[area]) return Promise.resolve([]);
  return (gcache[area] ||= GLOSSARY_LOADERS[area]().then((m) => (m.GLOSSARY || []).slice().sort((a, b) => a.term.localeCompare(b.term))).catch(() => []));
}
// Glossary terms that appear in a piece of text (whole words), nearest grades first.
export function termsInText(glossary, text, grade, max = 8) {
  const t = " " + norm(String(text).replace(/[*_#>$\\]/g, " ")) + " ";
  const g = GI[grade] ?? 6;
  const hits = [];
  for (const e of glossary) {
    if (e.term.length < 3) continue;
    const re = new RegExp("(^|[^a-z0-9])" + escRe(norm(e.term)) + "($|[^a-z0-9])");
    if (re.test(t)) hits.push(e);
  }
  hits.sort((a, b) => Math.abs((GI[a.grade] ?? 6) - g) - Math.abs((GI[b.grade] ?? 6) - g) || b.term.length - a.term.length);
  return hits.slice(0, max);
}
export function filterGlossary(glossary, { q = "", from, to, letter } = {}) {
  const lo = GI[from] ?? 0, hi = GI[to] ?? GRADES.length - 1;
  const w = norm(q).trim();
  return glossary.filter((e) => {
    const gi = GI[e.grade] ?? 0;
    if (gi < lo || gi > hi) return false;
    if (letter && norm(e.term).charAt(0) !== letter) return false;
    return !w || norm(e.term).includes(w) || norm(e.def).includes(w);
  });
}

/* ------------------------------------------------------------- lab links */
// Topic keywords for the first-generation labs (newer labs declare `topics` themselves).
const OLD_TOPICS = {
  angles: ["angle", "angles", "protractor", "acute angle", "obtuse angle", "complementary angles", "supplementary angles"],
  "area-volume": ["area", "perimeter", "volume", "surface area", "unit cubes"],
  atom: ["atom", "atoms", "protons", "neutrons", "electrons", "isotope", "ion", "atomic number", "mass number"],
  "base-ten": ["place value", "base ten", "hundreds", "tens and ones", "regrouping", "expanded form"],
  body: ["body systems", "organ", "organs", "digestive system", "respiratory system", "skeletal system", "nervous system", "human body"],
  "budget-sim": ["budget", "budgeting", "paycheck", "saving", "emergency fund", "needs and wants"],
  cell: ["cell", "cells", "organelle", "nucleus", "mitochondria", "chloroplast", "cell membrane", "cell wall"],
  circuits: ["circuit", "electric circuit", "series circuit", "parallel circuit", "current", "resistor", "ohm's law", "voltage", "battery", "bulb"],
  "clock-lab": ["clock", "telling time", "elapsed time", "analogue clock", "analog clock"],
  "coding-sandbox": ["sequence", "loops", "loop", "algorithm", "debugging", "robot", "commands"],
  "color-mixer": ["colour wheel", "color wheel", "primary colours", "primary colors", "secondary colours", "secondary colors", "complementary colours", "complementary colors", "colour mixing", "color mixing"],
  density: ["density", "buoyancy", "sink or float", "floats", "sinks"],
  energy: ["kinetic energy", "potential energy", "conservation of energy", "mechanical energy", "energy transfer"],
  foodweb: ["food web", "food chain", "producers", "consumers", "decomposers", "energy pyramid", "predator"],
  forces: ["force", "forces", "friction", "net force", "push and pull", "pushes and pulls", "newton's laws", "motion"],
  fossils: ["fossil", "fossils", "rock layers", "relative dating", "law of superposition"],
  "fraction-lab": ["fraction", "fractions", "equivalent fractions", "numerator", "denominator", "comparing fractions"],
  gases: ["gas laws", "states of matter", "boyle's law", "charles's law", "pressure", "melting", "boiling", "solid liquid gas"],
  "geo-board": ["polygon", "polygons", "perimeter", "lines of symmetry", "quadrilateral", "area of a triangle"],
  "graph-explorer": ["slope", "linear function", "parabola", "quadratic function", "exponential function", "graphing lines", "sine graph", "transformations of functions"],
  gravity: ["orbit", "orbits", "gravity", "kepler's laws", "satellite", "gravitational force"],
  greenhouse: ["greenhouse effect", "climate change", "global warming", "carbon dioxide", "greenhouse gas"],
  layers: ["layers of the earth", "crust", "mantle", "outer core", "inner core", "atmosphere layers"],
  light: ["lens", "lenses", "mirror", "mirrors", "refraction", "reflection", "snell's law", "focal length", "optics"],
  magnets: ["magnet", "magnets", "magnetic field", "electromagnet", "magnetism", "compass", "poles"],
  "map-explorer": ["latitude", "longitude", "map scale", "compass rose", "map skills", "coordinates on a map"],
  "market-sim": ["supply and demand", "equilibrium price", "shortage", "surplus", "market"],
  molecules: ["molecule", "molecules", "chemical bond", "covalent bond", "compound", "chemical formula"],
  "moon-phases": ["moon phases", "phases of the moon", "lunar", "eclipse", "tides", "crescent", "gibbous"],
  "music-keyboard": ["piano", "keyboard", "scale", "scales", "chord", "chords", "interval", "intervals", "octave", "pitch"],
  "natural-selection": ["natural selection", "adaptation", "adaptations", "evolution", "allele", "survival of the fittest"],
  "number-line": ["number line", "integers", "negative numbers", "absolute value", "opposites"],
  pendulum: ["pendulum", "period", "oscillation", "swing"],
  ph: ["ph", "acid", "acids", "base", "bases", "indicator", "neutral", "alkaline"],
  photosynthesis: ["photosynthesis", "chlorophyll", "plants make food", "oxygen production"],
  "probability-lab": ["probability", "experimental probability", "theoretical probability", "coin flip", "dice", "spinner", "outcomes"],
  projectile: ["projectile", "projectile motion", "trajectory", "launch angle", "free fall"],
  ptable: ["periodic table", "element", "elements", "groups and periods", "metals", "nonmetals", "noble gases"],
  punnett: ["punnett square", "genotype", "phenotype", "dominant", "recessive", "heredity", "inheritance"],
  reactions: ["balancing equations", "chemical equation", "chemical reaction", "conservation of mass", "reactants", "products"],
  "rock-cycle": ["rock cycle", "igneous", "sedimentary", "metamorphic", "weathering", "erosion"],
  seasons: ["seasons", "axis tilt", "solstice", "equinox", "daylight hours"],
  "sentence-builder": ["sentence", "sentences", "subject and predicate", "complete sentence", "capital letter", "end mark"],
  "solar-system": ["solar system", "planet", "planets", "sun", "orbit"],
  solutions: ["solution", "solutions", "molarity", "concentration", "solute", "solvent", "dilution", "saturated"],
  springs: ["spring", "springs", "hooke's law", "elastic", "spring constant"],
  stars: ["star", "stars", "life cycle of a star", "hr diagram", "red giant", "white dwarf", "supernova"],
  tectonics: ["plate tectonics", "plate boundaries", "earthquake", "earthquakes", "volcano", "volcanoes", "continental drift"],
  timeline: ["timeline", "timelines", "chronological order", "bce", "century", "centuries"],
  "typing-trainer": ["typing", "keyboarding", "home row", "touch typing", "words per minute"],
  "water-cycle": ["water cycle", "evaporation", "condensation", "precipitation", "runoff", "transpiration"],
  waves: ["wave", "waves", "wavelength", "frequency", "amplitude", "sound waves"],
  weather: ["weather", "front", "fronts", "air pressure", "forecast", "weather map", "cold front", "warm front"],
};
function simTopics(s) {
  if (s.topics && s.topics.length) return s.topics.map(norm);
  return (OLD_TOPICS[s.id] || []).map(norm);
}
// Labs related to a skill: explicit mention of the lab's title in the lesson wins, then topic
// keywords found in the skill's name/topic/keywords/lesson, then same area+category+grade.
export function simsForSkill(SIMS, sk, lesson = "", max = 3) {
  const head = " " + norm([sk.name, sk.topic, (sk.keywords || []).join(" ")].join(" ")) + " ";
  const les = " " + norm(lesson) + " ";
  const g = GI[sk.grade] ?? 6;
  const out = [];
  for (const s of SIMS) {
    let sc = 0;
    if (les.includes(norm(s.title))) sc += 12;
    let headHit = 0;
    for (const t of simTopics(s)) {
      const re = new RegExp("(^|[^a-z0-9])" + escRe(t) + "(s|es)?($|[^a-z0-9])");
      if (re.test(head)) { const v = t.includes(" ") ? 5 : 3; sc += v; headHit = Math.max(headHit, v); }
      // Lesson mentions count by frequency (capped), so the lesson's main topic wins ties.
      const n = (les.match(new RegExp("(^|[^a-z0-9])" + escRe(t) + "(s|es)?(?=$|[^a-z0-9])", "g")) || []).length;
      sc += Math.min(3, n) * (t.includes(" ") ? 1.2 : 0.7);
    }
    // Another subject's lab only when the skill itself names the topic clearly (or names the lab).
    if (s.area !== sk.area && headHit < 5 && !les.includes(norm(s.title))) continue;
    const sameCat = s.area === sk.area && s.category === sk.category;
    const gis = s.grades.map((x) => GI[x] ?? 0);
    const dist = Math.min(...gis.map((x) => Math.abs(x - g)));
    if (sc < 3 && !(sameCat && dist === 0)) continue;
    if (sameCat) sc += 1;
    if (s.area === sk.area) sc += 1;
    sc -= dist * 1.5;
    if (sc >= 3) out.push([sc, s]);
  }
  out.sort((a, b) => b[0] - a[0]);
  return out.slice(0, max).map((x) => x[1]);
}

/* --------------------------------------------------------- real world */
// Original "where you'll meet this" notes, by area and category (fallback: area "*").
export const REAL_WORLD = {
  math: {
    counting: ["Counting the plates before dinner so everyone gets one.", "Checking that all 10 crayons made it back into the box."],
    number: ["Reading the price of a bike: \\$249 means 2 hundreds, 4 tens and 9 ones.", "Finding seat 128 in a theatre by its row and number."],
    operations: ["Working out how many cupcakes to bake so 24 friends get 2 each.", "Splitting a 60-minute practice evenly between 4 drills."],
    fractions: ["Using half a cup of flour when you halve a recipe.", "Reading 0.75 L on a water bottle as three quarters of a litre."],
    measurement: ["Timing how long the bus ride takes from 8:05 to 8:40.", "Measuring a window so the new curtains fit."],
    geometry: ["Choosing a rug that covers the floor area of a room.", "Designers use angles and symmetry to make logos that look balanced."],
    data: ["Weather apps show a 30% chance of rain: that's probability at work.", "A coach averages a runner's times to see if training is helping."],
    algebra: ["A phone plan costing \\$15 plus \\$2 per gigabyte is a linear equation.", "Video games use formulas to move characters smoothly across the screen."],
    ratios: ["A 20% discount on a \\$40 jacket saves \\$8.", "Mixing paint 2 parts blue to 1 part yellow to repeat the same green."],
    integers: ["Temperatures below zero in winter are negative numbers.", "A diver at −12 m is 12 metres below sea level."],
    trig: ["Surveyors use angles and trigonometry to find the height of a building without climbing it.", "Sound and light waves are modelled with sine curves."],
    calculus: ["Engineers use rates of change to design roller coasters that feel smooth.", "Doctors model how fast a medicine leaves the bloodstream."],
    discrete: ["Delivery apps search graphs of streets for the shortest route.", "Passwords get stronger as the number of combinations grows."],
    linalg: ["3-D games rotate every object on screen with matrices.", "Search engines and recommendation lists rely on huge matrices."],
    numtheory: ["Secure websites use prime numbers to keep messages private.", "Barcodes include a check digit that catches typing mistakes."],
    finance: ["Comparing a savings account's interest rate before opening it.", "Working out the monthly payment on a car loan."],
    mental: ["Adding up a shopping basket in your head before you reach the till.", "Estimating whether you have time to finish a game before dinner."],
  },
  science: {
    method: ["Testing which paper towel soaks up the most water, changing one thing at a time.", "Engineers build and test prototypes before the final product."],
    physical: ["Ice melting in a drink is a change of state.", "Magnets hold notes on a fridge door."],
    life: ["Gardeners water and feed plants so they can grow.", "Doctors look at cells under a microscope to understand illnesses."],
    body: ["Your heart beats faster when you run so your muscles get more oxygen.", "Washing your hands removes germs before they can make you sick."],
    earth: ["Weather forecasters read air pressure to predict storms.", "Geologists study rock layers to learn how a landscape formed."],
    space: ["The Moon's pull causes ocean tides twice a day.", "Satellites in orbit send the signals your map app uses."],
    environment: ["Composting turns food scraps into soil for new plants.", "Removing one species from a food web can affect many others."],
    chemistry: ["Baking soda and vinegar fizz because a new gas is made.", "Rust forms when iron reacts with oxygen and water."],
    physics: ["Seat belts use the idea of inertia to keep passengers safe.", "Power stations spin magnets inside coils to make electricity."],
  },
  ela: {
    phonics: ["Sounding out a new word on a street sign.", "Reading a menu by blending the sounds of each word."],
    sightwords: ["Recognising common words instantly makes reading a comic quick and fun."],
    spelling: ["Spelling a friend's name correctly on a birthday card.", "Writing a clear message to a teacher or coach."],
    vocab: ["Knowing the word 'fragile' helps you handle a parcel carefully.", "Context clues help you understand new words in a game's instructions."],
    grammar: ["Clear sentences make an email or text easy to understand.", "Job applications are read more carefully when the grammar is right."],
    punctuation: ["A question mark changes 'You're coming' into a question.", "Commas in a list stop a shopping list from becoming confusing."],
    reading: ["Following the steps in a recipe or a game's rules.", "Finding the main idea of a news article."],
    literature: ["Films and series use the same story elements as novels: character, setting, conflict.", "Poems and song-writing both play with rhythm and imagery."],
    writing: ["Writing a persuasive note to ask for a later bedtime.", "Planning a speech for a class presentation."],
    figurative: ["Adverts use metaphors and alliteration to be memorable.", "'It's raining cats and dogs' is an idiom, not a weather report."],
    research: ["Checking two trustworthy sources before believing a surprising headline."],
  },
  social: {
    "*": ["Reading a map to plan a trip.", "Voting in a class election works like voting in a town election."],
    geography: ["Using a compass and map on a hike.", "Time zones explain why a call to family abroad might wake them up."],
    economics: ["Choosing between two snacks with the same money is an opportunity cost.", "Prices rise when lots of people want something that is scarce."],
    civics: ["Local councils decide where new parks and bike lanes go.", "Juries are made up of ordinary citizens."],
  },
  languages: { "*": ["Greeting visitors in their own language makes them feel welcome.", "Many jobs, from nursing to tourism, value people who speak more than one language."] },
  cs: { "*": ["Every app on a phone is a set of instructions someone wrote.", "Strong, unique passwords protect your accounts."], data: ["Photos are stored as millions of numbers, one for each pixel."], algorithms: ["Map apps run algorithms to find the fastest route."] },
  arts: { "*": ["Designers choose colour schemes for brands, games and rooms.", "Film soundtracks use tempo and dynamics to build excitement."], theory: ["Musicians read chord symbols to play along with a band."], color: ["Painters mix complementary colours to make shadows look natural."] },
  health: { "*": ["Packing a lunch with foods from several groups keeps your energy up.", "Wearing a helmet when cycling protects your brain."], fitness: ["Warming up before sport lowers the chance of injury."], safety: ["Knowing your home's escape route matters in a fire."] },
  finlit: { "*": ["Saving a little each week adds up to a big goal.", "Comparing unit prices finds the better deal at the supermarket."], credit: ["Paying a credit card in full each month avoids interest charges."], investing: ["Spreading savings across many investments lowers risk."] },
  study: { "*": ["Breaking homework into short focused sessions helps you remember more.", "A planner shows which assignments are due first."], typing: ["Touch typing lets you write essays and messages faster."] },
};
export function realWorldFor(sk, n = 1) {
  const a = REAL_WORLD[sk.area] || {};
  const list = a[sk.category] || a["*"] || [];
  if (!list.length) return [];
  const r = makeRng(hashStr(sk.id));
  return r.sample(list, Math.min(n, list.length));
}

/* --------------------------------------------------------------- quests */
// Daily quests: 3 per day chosen from a pool by the date (same for everyone that day).
// Progress is read from a day log { q, c, areas: [...], sims, games, lessons, tests, mastered, streak }.
export const QUEST_POOL = [
  { id: "q10", icon: "✅", text: "Answer 10 questions", need: 10, key: "q", xp: 20 },
  { id: "q25", icon: "💪", text: "Answer 25 questions", need: 25, key: "q", xp: 35 },
  { id: "c15", icon: "🎯", text: "Get 15 questions right", need: 15, key: "c", xp: 30 },
  { id: "a2", icon: "🧭", text: "Practise in 2 different subjects", need: 2, key: "areas", xp: 25 },
  { id: "a3", icon: "🗺️", text: "Practise in 3 different subjects", need: 3, key: "areas", xp: 40 },
  { id: "sim1", icon: "🔬", text: "Complete a lab challenge", need: 1, key: "sims", xp: 30 },
  { id: "game1", icon: "🎮", text: "Play a learning game", need: 1, key: "games", xp: 20 },
  { id: "lesson1", icon: "📖", text: "Open a lesson", need: 1, key: "lessons", xp: 15 },
  { id: "lesson2", icon: "📚", text: "Open 2 lessons", need: 2, key: "lessons", xp: 25 },
  { id: "test1", icon: "📝", text: "Finish a quiz, test or review", need: 1, key: "tests", xp: 30 },
  { id: "words5", icon: "🔤", text: "Look up 5 words in a glossary", need: 5, key: "words", xp: 20 },
  { id: "streak5", icon: "🔥", text: "Get 5 right in a row", need: 5, key: "streak", xp: 25 },
];
export function dailyQuests(day) {
  const r = makeRng(hashStr("quests:" + day));
  const picks = [];
  const pool = r.shuffle(QUEST_POOL.slice());
  for (const qd of pool) {
    if (picks.length >= 3) break;
    if (picks.some((p) => p.key === qd.key)) continue; // three different kinds
    picks.push(qd);
  }
  return picks;
}
export function questProgress(quest, log = {}) {
  const v = quest.key === "areas" ? (log.areas || []).length : log[quest.key] || 0;
  return { have: Math.min(v, quest.need), need: quest.need, done: v >= quest.need };
}
// Seasonal quest: a theme per month with a monthly goal of questions and mastered skills.
export const SEASONS = [
  { m: 0, name: "Frosty Fresh Start", icon: "❄️", color: "#0ea5e9", q: 300, mastered: 3 },
  { m: 1, name: "Heart of Learning", icon: "💖", color: "#e11d48", q: 300, mastered: 3 },
  { m: 2, name: "Spring Sprouts", icon: "🌱", color: "#16a34a", q: 350, mastered: 4 },
  { m: 3, name: "Rainy-Day Riddles", icon: "🌦️", color: "#6366f1", q: 350, mastered: 4 },
  { m: 4, name: "Blossom Builders", icon: "🌸", color: "#db2777", q: 350, mastered: 4 },
  { m: 5, name: "Summer Science", icon: "🔭", color: "#f59e0b", q: 250, mastered: 3, sims: 5 },
  { m: 6, name: "Sunny Explorers", icon: "🏖️", color: "#f97316", q: 250, mastered: 3 },
  { m: 7, name: "Star Gazers", icon: "🌠", color: "#7c3aed", q: 250, mastered: 3, sims: 5 },
  { m: 8, name: "Back-to-School Boost", icon: "🎒", color: "#ca8a04", q: 350, mastered: 4 },
  { m: 9, name: "Harvest of Knowledge", icon: "🎃", color: "#ea580c", q: 350, mastered: 4 },
  { m: 10, name: "Cosy Reading Month", icon: "🍂", color: "#b45309", q: 350, mastered: 4 },
  { m: 11, name: "Winter Wonder Quest", icon: "⛄", color: "#0284c7", q: 300, mastered: 3, sims: 3 },
];
export const seasonFor = (date = new Date()) => SEASONS[date.getMonth()];
// Days of a calendar month as YYYY-MM-DD keys up to and including `day`.
export function monthDays(day) {
  const [y, m] = day.split("-");
  const out = [];
  for (let k = `${y}-${m}-01`; dayNumber(k) <= dayNumber(day); k = addDays(k, 1)) out.push(k);
  return out;
}

/* ---------------------------------------------------------- adventure path */
// Turns the categories of one grade into a winding path of stops: a stop per skill and a
// unit-review checkpoint at the end of each unit. Positions are in a 0..100 x-space.
export function buildPath(cats, scoreOf = () => 0) {
  const stops = [];
  let i = 0;
  for (const c of cats) {
    for (const s of c.skills) {
      const sc = scoreOf(s.id);
      stops.push({ kind: "skill", skill: s, cat: c, score: sc, stars: sc >= 100 ? 3 : sc >= 80 ? 2 : sc > 0 ? 1 : 0, x: wave(i++) });
    }
    const done = c.skills.filter((s) => scoreOf(s.id) >= 80).length;
    stops.push({ kind: "review", cat: c, done, total: c.skills.length, x: wave(i++) });
  }
  // The first stop that is not yet at 80+ is "you are here".
  const here = stops.findIndex((s) => s.kind === "skill" && s.score < 80);
  return { stops, here: here < 0 ? stops.length - 1 : here };
}
const wave = (i) => Math.round(50 + 34 * Math.sin(i * 0.9));

export { GI as GRADE_INDEX };
