// FreeArithmetic: English language arts, grades 6-12 and college.
// Generator prefix "eu.", skill ids "eu-". Pure ES module, no DOM.
// Every passage, sentence, poem line and explanation in this file is original writing.
// See engine/contract.js (sections 2-5 and 7) for the Problem object and answer kinds.

/* =============================================================== helpers */

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const L = (level, arr) => arr[clamp((level | 0) || 1, 1, arr.length) - 1];
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const norm = (s) => String(s).toLowerCase().replace(/\s+/g, " ").trim();
const nCh = (level) => L(level, [3, 4, 4, 5, 5]);
const q2 = (s) => `"${s}"`;
const NAMES = ["Maya", "Leo", "Priya", "Jonah", "Ines", "Tariq", "Rosa", "Felix", "Amara", "Hugo", "Lena", "Dev", "Noor", "Caleb",
  "Yuki", "Mateo", "Zara", "Owen", "Ada", "Kofi", "Elena", "Ravi", "Sadie", "Omar"];

// Sort a bank by tier (t) and return a window that slides upward with the level.
function levelPool(items, level, key = "t") {
  const s = items.map((it, i) => [it, i]).sort((a, b) => (a[0][key] || 0) - (b[0][key] || 0) || a[1] - b[1]).map((x) => x[0]);
  const n = s.length;
  if (n <= 4) return s;
  const size = Math.max(4, Math.ceil(n / 3));
  const start = Math.round((clamp(level | 0, 1, 5) - 1) * (n - size) / 4);
  return s.slice(start, start + size);
}

// Multiple choice from strings. The correct label appears exactly once; duplicate labels are dropped.
// exact: compare labels case-sensitively (for capitalisation questions).
function mcq(r, { q, correct, wrongs, n = 4, hints, steps, data = {}, exact = false, ...extra }) {
  const kf = exact ? (x) => String(x).trim() : norm;
  const seen = new Set([kf(correct)]);
  const pool = [];
  for (const w of wrongs) { const k = kf(w); if (w && !seen.has(k)) { seen.add(k); pool.push(w); } }
  const opts = [correct, ...r.shuffle(pool.slice()).slice(0, Math.max(1, n - 1))];
  r.shuffle(opts);
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, hints, steps, data, keypad: "choice", ...extra };
}

// Select-all question. items: [{ label, ok, key }]; data.keys follows the shuffled choice order.
function multiQ(r, { q, items, hints, steps, data = {}, ...extra }) {
  const opts = r.shuffle(items.slice());
  return {
    q, a: { kind: "multi", indices: opts.map((o, i) => (o.ok ? i : -1)).filter((i) => i >= 0) },
    choices: opts.map((o) => o.label), hints, steps, data: { ...data, keys: opts.map((o) => o.key) }, keypad: "choice", ...extra,
  };
}

// Ordering question: seq is the correct sequence; choices are shown shuffled (never already in order).
function orderQ(r, { q, seq, hints, steps, data = {}, ...extra }) {
  const idx = seq.map((_, i) => i);
  for (let k = 0; k < 12; k++) { r.shuffle(idx); if (idx.some((v, i) => v !== i)) break; }
  if (idx.every((v, i) => v === i)) idx.reverse();
  return { q, a: { kind: "order", order: seq.map((_, k) => idx.indexOf(k)) }, choices: idx.map((i) => seq[i]), hints, steps, data, ...extra };
}

const textAns = (word, spell = true) => ({ kind: "text", accept: [word], spell });
const quote = (lines) => lines.map((l) => (l === "" ? ">" : "> " + l)).join("\n");

const G = {};

/* ============================================ WORD PARTS: roots, prefixes, suffixes */
// ROOTS: [root, forms[], meaning, sense group, origin L/G, example words, tier]
const ROOTS = [
  ["aud", ["aud"], "hear", "hear", "L", ["audience", "audible", "auditorium"], 1],
  ["port", ["port"], "carry", "carry", "L", ["transport", "portable", "export"], 1],
  ["dict", ["dict"], "say or speak", "speak", "L", ["predict", "dictate", "contradict"], 1],
  ["rupt", ["rupt"], "break or burst", "break", "L", ["erupt", "interrupt", "rupture"], 1],
  ["spect", ["spect"], "look at or watch", "see", "L", ["inspect", "spectator", "perspective"], 1],
  ["vid / vis", ["vid", "vis"], "see", "see", "L", ["video", "visible", "vision"], 1],
  ["struct", ["struct"], "build", "build", "L", ["construct", "structure", "instruct"], 2],
  ["tract", ["tract"], "pull or drag", "pull", "L", ["tractor", "attract", "subtract"], 2],
  ["scrib / script", ["scrib", "script"], "write", "write", "L", ["scribble", "manuscript", "describe"], 2],
  ["ject", ["ject"], "throw", "throw", "L", ["eject", "projectile", "reject"], 2],
  ["vert / vers", ["vert", "vers"], "turn", "turn", "L", ["invert", "reverse", "convert"], 2],
  ["terr", ["terr"], "earth or land", "earth", "L", ["territory", "terrain", "terrestrial"], 2],
  ["mit / miss", ["mit", "miss"], "send", "send", "L", ["transmit", "mission", "emit"], 3],
  ["duc / duct", ["duc"], "lead", "lead", "L", ["conduct", "induce", "educate"], 3],
  ["cred", ["cred"], "believe", "believe", "L", ["credible", "incredible", "credentials"], 3],
  ["mal", ["mal"], "bad or badly", "bad", "L", ["malfunction", "malice", "malnourished"], 3],
  ["mort", ["mort"], "death", "death", "L", ["mortal", "immortal", "mortality"], 3],
  ["magn", ["magn"], "great or large", "great", "L", ["magnify", "magnitude", "magnificent"], 3],
  ["fract / frag", ["fract", "frag"], "break into pieces", "break", "L", ["fraction", "fragment", "fragile"], 3],
  ["bene", ["bene"], "good or well", "good", "L", ["benefit", "benevolent", "beneficial"], 4],
  ["voc / vok", ["voc", "vok"], "call or voice", "speak", "L", ["vocal", "invoke", "advocate"], 4],
  ["fid", ["fid"], "trust or faith", "believe", "L", ["confide", "fidelity", "confident"], 4],
  ["equ", ["equ"], "equal or even", "equal", "L", ["equation", "equity", "equilibrium"], 4],
  ["vac", ["vac"], "empty", "empty", "L", ["vacant", "evacuate", "vacuum"], 4],
  ["cogn", ["cogn"], "know or learn", "know", "L", ["recognize", "cognitive", "incognito"], 5],
  ["jur / jus", ["jur", "jus"], "law or right", "law", "L", ["jury", "justice", "jurisdiction"], 5],
  ["ambul", ["ambul"], "walk or move about", "move", "L", ["ambulance", "ambulatory", "somnambulist"], 5],
  ["pend", ["pend"], "hang or weigh", "hang", "L", ["pendulum", "suspend", "pending"], 5],
  ["sequ / secu", ["sequ", "secu"], "follow", "follow", "L", ["sequel", "sequence", "consecutive"], 5],
  ["loqu / locu", ["loqu", "locu"], "speak or talk", "speak", "L", ["eloquent", "loquacious", "circumlocution"], 6],
  ["tempor", ["tempor"], "time", "time", "L", ["temporary", "contemporary", "temporal"], 6],
  ["anim", ["anim"], "life, mind or spirit", "life", "L", ["animate", "unanimous", "animosity"], 7],
  ["greg", ["greg"], "flock or group", "group", "L", ["congregate", "gregarious", "segregate"], 7],
  ["culp", ["culp"], "blame or guilt", "blame", "L", ["culprit", "culpable", "exculpate"], 7],
  ["bell", ["bell"], "war", "war", "L", ["rebellion", "belligerent", "bellicose"], 8],
  ["plac", ["plac"], "please or calm", "please", "L", ["placid", "placate", "complacent"], 8],
  ["graph", ["graph"], "write or draw", "write", "G", ["autograph", "paragraph", "graphic"], 1],
  ["photo", ["photo"], "light", "light", "G", ["photograph", "photosynthesis", "photon"], 1],
  ["tele", ["tele"], "far or distant", "far", "G", ["telephone", "telescope", "television"], 1],
  ["bio", ["bio"], "life", "life", "G", ["biology", "biography", "antibiotic"], 1],
  ["geo", ["geo"], "earth", "earth", "G", ["geography", "geology", "geode"], 1],
  ["phon", ["phon"], "sound", "sound", "G", ["telephone", "symphony", "phonics"], 2],
  ["therm", ["therm"], "heat", "heat", "G", ["thermometer", "thermal", "thermostat"], 2],
  ["hydr", ["hydr"], "water", "water", "G", ["hydrate", "hydrant", "dehydrated"], 2],
  ["chron", ["chron"], "time", "time", "G", ["chronological", "synchronize", "chronic"], 3],
  ["astr / aster", ["astr", "aster"], "star", "star", "G", ["astronomy", "asterisk", "astronaut"], 3],
  ["scop", ["scop"], "look at or examine", "see", "G", ["microscope", "periscope", "stethoscope"], 3],
  ["log / logy", ["log"], "word, reason or study", "word", "G", ["dialogue", "logic", "zoology"], 3],
  ["path", ["path"], "feeling or suffering", "feeling", "G", ["sympathy", "empathy", "pathetic"], 4],
  ["phob", ["phob"], "fear", "fear", "G", ["phobia", "claustrophobia", "arachnophobia"], 4],
  ["pod", ["pod"], "foot", "foot", "G", ["tripod", "podiatrist", "podium"], 4],
  ["morph", ["morph"], "form or shape", "shape", "G", ["metamorphosis", "amorphous", "morphology"], 5],
  ["dem / demo", ["dem"], "people", "people", "G", ["democracy", "epidemic", "demographic"], 5],
  ["phil", ["phil"], "love", "love", "G", ["philosophy", "philanthropy", "bibliophile"], 5],
  ["crat / cracy", ["crat", "crac"], "rule or power", "rule", "G", ["autocrat", "bureaucracy", "aristocracy"], 6],
  ["nym / onym", ["nym"], "name", "name", "G", ["synonym", "pseudonym", "anonymous"], 6],
  ["crypt", ["crypt"], "hidden or secret", "hidden", "G", ["cryptic", "encrypt", "cryptography"], 6],
  ["arch", ["arch"], "chief or ruler", "rule", "G", ["monarch", "hierarchy", "anarchy"], 6],
  ["gen", ["gen"], "birth, origin or kind", "birth", "G", ["genetic", "generate", "genesis"], 6],
  ["soph", ["soph"], "wisdom", "wisdom", "G", ["philosophy", "sophisticated", "sophomore"], 7],
  ["anthrop", ["anthrop"], "human being", "human", "G", ["anthropology", "philanthropy", "misanthrope"], 7],
  ["kine / cine", ["kine", "cine"], "movement", "move", "G", ["kinetic", "cinema", "kinesthetic"], 7],
  ["theo", ["theo", "theis"], "god", "god", "G", ["theology", "theocracy", "monotheism"], 8],
  ["dox", ["dox"], "opinion or belief", "believe", "G", ["paradox", "orthodox", "unorthodox"], 8],
].map(([root, forms, meaning, g, o, ex, t]) => ({ key: root, root, forms, meaning, g, o, ex, t, pos: "start" }));

const PREFIXES = [
  ["un", "not", "not", ["unfair", "unknown", "unusual"], 1],
  ["re", "again or back", "again", ["rewrite", "replay", "rebuild"], 1],
  ["pre", "before", "before", ["preview", "prehistoric", "preheat"], 1],
  ["dis", "not or the opposite of", "not", ["disagree", "dishonest", "disappear"], 1],
  ["mis", "wrongly or badly", "wrong", ["misspell", "misplace", "misunderstand"], 1],
  ["over", "too much", "over", ["overcook", "overflow", "overestimate"], 1],
  ["sub", "under or below", "under", ["submarine", "subway", "subtitle"], 2],
  ["inter", "between or among", "between", ["international", "interact", "intersection"], 2],
  ["trans", "across or beyond", "across", ["transport", "transatlantic", "translate"], 2],
  ["anti", "against", "against", ["antibiotic", "antifreeze", "antisocial"], 2],
  ["auto", "self", "self", ["autograph", "automatic", "autobiography"], 2],
  ["tri", "three", "three", ["triangle", "tricycle", "trilogy"], 2],
  ["uni", "one", "one", ["unicycle", "uniform", "unify"], 2],
  ["bi", "two", "two", ["bicycle", "bilingual", "biannual"], 2],
  ["co", "together or with", "together", ["cooperate", "coworker", "coexist"], 3],
  ["ex", "out of or former", "out", ["exhale", "export", "exclude"], 3],
  ["non", "not", "not", ["nonfiction", "nonstop", "nonsense"], 3],
  ["post", "after", "after", ["postpone", "postscript", "postwar"], 3],
  ["semi", "half or partly", "half", ["semicircle", "semifinal", "semicolon"], 3],
  ["micro", "very small", "small", ["microscope", "microwave", "microchip"], 3],
  ["super", "above or beyond", "over", ["superhuman", "supervise", "superstar"], 3],
  ["mono", "one or single", "one", ["monotone", "monologue", "monorail"], 4],
  ["poly", "many", "many", ["polygon", "polyglot", "polysyllabic"], 4],
  ["circum", "around", "around", ["circumference", "circumnavigate", "circumstance"], 5],
  ["contra", "against or opposite", "against", ["contradict", "contrast", "contraband"], 5],
  ["hyper", "over or excessive", "over", ["hyperactive", "hypersensitive", "hyperventilate"], 5],
  ["hypo", "under or below normal", "under", ["hypothermia", "hypodermic", "hypoallergenic"], 6],
  ["omni", "all", "all", ["omnivore", "omnipresent", "omniscient"], 6],
  ["pseudo", "false", "false", ["pseudonym", "pseudoscience", "pseudopod"], 6],
  ["ante", "before", "before", ["antecedent", "anteroom", "antebellum"], 7],
  ["intra", "within", "within", ["intravenous", "intramural", "intrastate"], 7],
  ["retro", "backward", "back", ["retrospect", "retroactive", "retrofit"], 7],
].map(([p, meaning, g, ex, t]) => ({ key: p, root: p + "-", forms: [p], meaning, g, ex, t, pos: "start" }));

const SUFFIXES = [
  ["-able / -ible", ["able", "ible"], "can be, or able to be", "able", "adjective", ["readable", "flexible", "washable"], 1],
  ["-less", ["less"], "without", "without", "adjective", ["fearless", "careless", "endless"], 1],
  ["-ful", ["ful"], "full of", "full", "adjective", ["joyful", "helpful", "colorful"], 1],
  ["-ness", ["ness"], "the state or quality of", "state", "noun", ["kindness", "darkness", "happiness"], 1],
  ["-er / -or", ["er", "or"], "a person or thing that does something", "person", "noun", ["teacher", "sailor", "inventor"], 1],
  ["-ly", ["ly"], "in a certain way", "way", "adverb", ["quickly", "gently", "honestly"], 1],
  ["-ment", ["ment"], "an action, process or result", "state", "noun", ["movement", "payment", "agreement"], 2],
  ["-tion / -sion", ["tion", "sion"], "an act, process or condition", "state", "noun", ["celebration", "decision", "invention"], 2],
  ["-ist", ["ist"], "a person who practises or believes", "person", "noun", ["artist", "scientist", "pianist"], 2],
  ["-ous", ["ous"], "full of or having", "full", "adjective", ["dangerous", "famous", "courageous"], 2],
  ["-ify / -fy", ["fy"], "to make or cause to become", "make", "verb", ["simplify", "purify", "magnify"], 3],
  ["-ize", ["ize"], "to make or become", "make", "verb", ["modernize", "memorize", "finalize"], 3],
  ["-en", ["en"], "to make or become (more)", "make", "verb", ["brighten", "soften", "widen"], 3],
  ["-ology", ["ology"], "the study of", "study", "noun", ["biology", "geology", "zoology"], 3],
  ["-ism", ["ism"], "a belief, practice or condition", "belief", "noun", ["heroism", "optimism", "criticism"], 4],
  ["-ity", ["ity"], "a state or quality", "state", "noun", ["ability", "curiosity", "equality"], 4],
  ["-ish", ["ish"], "somewhat, or like", "somewhat", "adjective", ["childish", "greenish", "foolish"], 4],
  ["-hood", ["hood"], "a state, condition or group", "state", "noun", ["childhood", "adulthood", "brotherhood"], 4],
  ["-ate", ["ate"], "to cause, make or act on", "make", "verb", ["activate", "motivate", "captivate"], 5],
  ["-ance / -ence", ["ance", "ence"], "a state, quality or action", "state", "noun", ["performance", "patience", "resistance"], 5],
  ["-cide", ["cide"], "killing, or a killer of", "killing", "noun", ["pesticide", "insecticide", "herbicide"], 6],
  ["-esque", ["esque"], "in the style of", "style", "adjective", ["picturesque", "statuesque", "Romanesque"], 7],
].map(([s, forms, meaning, g, pos2, ex, t]) => ({ key: s, root: s, forms, meaning, g, ex, t, pos: "end", wpos: pos2 }));

const WP_SETS = {
  latin: ROOTS.filter((x) => x.o === "L"), greek: ROOTS.filter((x) => x.o === "G"), roots: ROOTS,
  prefix: PREFIXES, suffix: SUFFIXES,
};
const hasPart = (item, w) => item.forms.some((f) => (item.pos === "end" ? w.toLowerCase().endsWith(f) : item.pos === "start" && item.root.endsWith("-") ? w.toLowerCase().startsWith(f) : w.toLowerCase().includes(f)));

G["eu.wordParts"] = {
  lesson: (p = {}) => ({
    prefix: "A **prefix** is a word part added to the *front* of a base word or root. It changes the meaning: *happy* becomes *unhappy* (not happy), *view* becomes *preview* (see before).\n\nWhen you meet a long unfamiliar word, cover the prefix and look at what is left. Then put the meanings back together: *trans-* (across) + *atlantic* = across the Atlantic.\n\nSome prefixes share a meaning (*un-*, *dis-*, *non-* all can mean \"not\"), and some look alike but differ (*anti-* means against, *ante-* means before), so read carefully.",
    suffix: "A **suffix** is a word part added to the *end* of a word. It can change the meaning a little and very often changes the **part of speech**.\n\n*Kind* (adjective) + *-ness* = *kindness* (noun). *Soft* (adjective) + *-en* = *soften* (verb). *Quick* + *-ly* = *quickly* (adverb).\n\nSo a suffix is a clue to how a word is used in a sentence. Words ending in *-tion*, *-ment* and *-ity* are usually nouns; *-ful*, *-less* and *-ous* usually make adjectives; *-ize* and *-ify* make verbs.",
  }[p.set] || "Many English words are built from **roots** borrowed from Latin and Greek. A root carries the core meaning; prefixes and suffixes attach to it.\n\nFor example, the Latin root *spect* means \"look\". It appears in *inspect* (look into), *spectator* (one who watches) and *perspective* (a way of looking).\n\nKnowing one root can unlock a whole family of words. When you see an unfamiliar word, look for a root you know, then use the sentence to confirm your guess.\n\nSome roots look alike: the Greek *phon* (sound) and *photo* (light) are easy to mix up, so check every letter."),
  gen(r, level, p = {}) {
    const set = p.set || "roots";
    const bank = WP_SETS[set];
    const pool = levelPool(bank, level);
    const it = r.pick(pool);
    const kind = set === "prefix" ? "prefix" : set === "suffix" ? "suffix" : "root";
    const modes = L(level, [["meaning"], ["meaning", "word"], ["word", "meaning"].concat(set === "suffix" ? ["pos"] : []), ["multi", "word"].concat(set === "suffix" ? ["pos"] : []), ["multi"]]);
    const mode = r.pick(modes);
    const sameGroup = bank.filter((x) => x.g === it.g);
    const foreignWords = bank.filter((x) => x.g !== it.g).flatMap((x) => x.ex).filter((w) => !sameGroup.some((s) => hasPart(s, w)));
    const label = `*${it.root}*`;
    const data = { set, key: it.key, mode };
    if (mode === "meaning") {
      const wrongs = r.shuffle(bank.filter((x) => x.g !== it.g).map((x) => x.meaning));
      return mcq(r, {
        q: `The ${kind} ${label} appears in the words *${it.ex.join("*, *")}*. What does ${label} mean?`,
        correct: it.meaning, wrongs, n: nCh(level), data,
        hints: [`Think about what the three example words have in common.`, `In *${it.ex[0]}*, which part of the meaning comes from ${label}?`],
        steps: [`*${it.ex.join("*, *")}* all share ${label}.`, `In each word, ${label} adds the idea of "${it.meaning}".`, `So ${label} means **${it.meaning}**.`],
      });
    }
    if (mode === "pos") {
      const all = ["noun", "verb", "adjective", "adverb"];
      return mcq(r, {
        q: `Adding the suffix ${label} to a word usually makes it which part of speech? (Examples: *${it.ex.join("*, *")}*.)`,
        correct: it.wpos, wrongs: all.filter((x) => x !== it.wpos), n: Math.min(4, nCh(level)), data,
        hints: ["Put one example word into a sentence and see what job it does.", `Does *${it.ex[0]}* name a thing, show an action, describe a noun, or describe how something is done?`],
        steps: [`${label} means "${it.meaning}".`, `Words like *${it.ex[0]}* and *${it.ex[1]}* work as **${it.wpos}s**.`, `So ${label} usually forms a **${it.wpos}**.`],
      });
    }
    if (mode === "word") {
      const correct = r.pick(it.ex);
      return mcq(r, {
        q: `Which word contains a ${kind} meaning "${it.meaning}"?`,
        correct, wrongs: r.shuffle(foreignWords.slice()), n: nCh(level), data: { ...data, word: correct },
        hints: [`Look for the ${kind} ${label}.`, kind === "suffix" ? "Check the END of each word." : kind === "prefix" ? "Check the BEGINNING of each word." : "The root can sit anywhere in the word."],
        steps: [`"${it.meaning}" is the meaning of ${label}.`, `*${correct}* contains ${label}.`, `The other words are built from different parts, so the answer is **${correct}**.`],
      });
    }
    const k = level >= 5 ? 3 : 2;
    const goods = r.sample(it.ex, k), bads = r.sample(foreignWords, L(level, [2, 2, 2, 3, 3]));
    return multiQ(r, {
      q: `Select **all** the words that contain a ${kind} meaning "${it.meaning}".`,
      items: [...goods.map((w) => ({ label: w, ok: true, key: w })), ...bads.map((w) => ({ label: w, ok: false, key: w }))],
      data: { ...data, words: goods },
      hints: [`The ${kind} that means "${it.meaning}" is ${label}.`, `Check each word for ${it.forms.map((f) => `*${f}*`).join(" or ")}.`],
      steps: [`"${it.meaning}" is the meaning of ${label}.`, `Words containing it: **${goods.join(", ")}**.`, `The others (${bads.join(", ")}) use different word parts.`],
    });
  },
};

// Build a word from parts. [word, [[part, meaning], ...], definition, tier]
const WORDBUILD = [
  ["biography", [["bio", "life"], ["graph", "write"], ["-y", "noun ending"]], "the written story of a person's life", 1],
  ["telescope", [["tele", "far"], ["scope", "look at"]], "an instrument for seeing faraway objects", 1],
  ["microscope", [["micro", "small"], ["scope", "look at"]], "an instrument for looking at very small things", 1],
  ["thermometer", [["thermo", "heat"], ["meter", "measure"]], "a tool that measures how hot or cold something is", 1],
  ["predict", [["pre", "before"], ["dict", "say"]], "to say what will happen before it happens", 1],
  ["transport", [["trans", "across"], ["port", "carry"]], "to carry from one place across to another", 1],
  ["portable", [["port", "carry"], ["-able", "able to be"]], "able to be carried", 1],
  ["autograph", [["auto", "self"], ["graph", "write"]], "a person's own handwritten signature", 2],
  ["inaudible", [["in", "not"], ["aud", "hear"], ["-ible", "able to be"]], "not able to be heard", 2],
  ["interrupt", [["inter", "between"], ["rupt", "break"]], "to break in between, or stop something for a moment", 2],
  ["contradict", [["contra", "against"], ["dict", "say"]], "to say the opposite of", 2],
  ["geology", [["geo", "earth"], ["-logy", "study of"]], "the study of the earth and its rocks", 2],
  ["incredible", [["in", "not"], ["cred", "believe"], ["-ible", "able to be"]], "too surprising to be believed", 3],
  ["eject", [["e", "out"], ["ject", "throw"]], "to throw or push out", 3],
  ["chronology", [["chrono", "time"], ["-logy", "study, order"]], "the arrangement of events in time order", 3],
  ["monologue", [["mono", "one"], ["logue", "speech"]], "a long speech given by one person", 3],
  ["polygon", [["poly", "many"], ["gon", "angle"]], "a flat closed shape with many angles", 3],
  ["malfunction", [["mal", "badly"], ["function", "work"]], "to work badly or fail", 3],
  ["spectator", [["spect", "watch"], ["-ator", "one who"]], "a person who watches an event", 4],
  ["sympathy", [["sym", "together"], ["path", "feeling"], ["-y", "noun ending"]], "a feeling of sorrow shared with someone else", 4],
  ["apathy", [["a", "without"], ["path", "feeling"], ["-y", "noun ending"]], "a lack of feeling or interest", 4],
  ["benefactor", [["bene", "good"], ["fact", "do"], ["-or", "one who"]], "a person who does good by giving help or money", 4],
  ["dehydrate", [["de", "remove"], ["hydr", "water"], ["-ate", "make"]], "to remove water from", 4],
  ["synchronize", [["syn", "same"], ["chron", "time"], ["-ize", "make"]], "to make things happen at the same time", 5],
  ["pseudonym", [["pseudo", "false"], ["nym", "name"]], "a false name used by a writer", 5],
  ["democracy", [["demo", "people"], ["cracy", "rule"]], "government by the people", 5],
  ["omnivore", [["omni", "all"], ["vore", "eat"]], "an animal that eats all kinds of food", 5],
  ["circumnavigate", [["circum", "around"], ["navigate", "sail"]], "to sail all the way around", 6],
  ["retrospect", [["retro", "back"], ["spect", "look"]], "a looking back at past events", 6],
  ["autocrat", [["auto", "self"], ["crat", "ruler"]], "a ruler who holds total power alone", 6],
  ["anonymous", [["an", "without"], ["onym", "name"], ["-ous", "having"]], "without a known name", 6],
  ["benevolent", [["bene", "good"], ["vol", "wish"], ["-ent", "having"]], "wishing good to others; kind", 7],
  ["philanthropy", [["phil", "love"], ["anthrop", "human"], ["-y", "noun ending"]], "love of humankind shown by generous giving", 7],
  ["misanthrope", [["mis", "hate"], ["anthrope", "human"]], "a person who dislikes humankind", 7],
  ["loquacious", [["loqu", "talk"], ["-acious", "inclined to"]], "very talkative", 8],
  ["exculpate", [["ex", "out of"], ["culp", "blame"], ["-ate", "make"]], "to free from blame", 8],
  ["gregarious", [["greg", "flock"], ["-arious", "inclined to"]], "fond of company; sociable", 8],
].map(([w, parts, def, t]) => ({ key: w, w, parts, def, t }));

const partsStr = (parts) => parts.map(([p, m]) => `*${p}* (${m})`).join(" + ");
G["eu.buildWord"] = {
  lesson: "Word parts snap together like building blocks. A **prefix** comes first, a **root** carries the main meaning, and a **suffix** finishes the word and often sets its part of speech.\n\n*bio* (life) + *graph* (write) + *-y* = **biography**, the written story of a life. Add *auto* (self) to the front and you get **autobiography**, a life story written by its own subject.\n\nWhen parts join, the spelling sometimes changes slightly (a letter is dropped or a vowel joins them), so check your finished word against a word you already know.",
  gen(r, level) {
    const it = r.pick(levelPool(WORDBUILD, level));
    const data = { key: it.key };
    const hints = [`Put the meanings together: ${it.parts.map((x) => x[1]).join(" + ")}.`, `The word starts with *${it.w.slice(0, 2)}* and has ${it.w.length} letters.`];
    const steps = [`${partsStr(it.parts)}`, `Joined, the parts make **${it.w}**, which means "${it.def}".`];
    if (level <= 2) {
      const wrongs = WORDBUILD.filter((x) => x.key !== it.key).map((x) => x.w);
      return mcq(r, { q: `Which word is built from ${partsStr(it.parts)} and means "${it.def}"?`, correct: it.w, wrongs: r.shuffle(wrongs), n: nCh(level), data, hints, steps });
    }
    return { q: `Build the word: ${partsStr(it.parts)}.\n\nIt means "${it.def}". Type the word.`, a: textAns(it.w), hints, steps, data, keypad: "text" };
  },
};

/* ===================================================== ACADEMIC VOCABULARY */
// [word, part of speech, definition, original sentence using the word, tier]
const VOCAB = [
  ["analyze", "verb", "to examine something closely to understand it", "Before writing her report, Dana had to analyze the survey results one question at a time.", 1],
  ["summarize", "verb", "to state the main points briefly", "In two sentences, summarize the plot of the story without giving away the ending.", 1],
  ["predict", "verb", "to say what will probably happen", "From the dark clouds rolling in, the hikers could predict a storm before noon.", 1],
  ["evidence", "noun", "facts or details that show something is true", "The muddy paw prints by the door were evidence that the dog had been outside.", 1],
  ["estimate", "verb", "to make a rough guess about an amount", "From the size of the jar, Leo tried to estimate how many marbles were inside.", 1],
  ["approximate", "adjective", "close to the exact amount but not exact", "The approximate length of the trail is five miles, give or take a few hundred steps.", 1],
  ["obvious", "adjective", "easy to see or understand", "With paint all over his sleeves, it was obvious who had painted the fence.", 1],
  ["reluctant", "adjective", "unwilling or hesitant", "Omar was reluctant to jump into the cold lake, so he dipped one toe in first.", 1],
  ["significant", "adjective", "important or large enough to notice", "The new bridge made a significant difference, cutting the drive to school in half.", 1],
  ["fragile", "adjective", "easily broken or damaged", "Wrap the fragile glass ornaments in two layers of paper before packing them.", 1],
  ["illustrate", "verb", "to explain or make clear with examples or pictures", "The teacher used a cut orange to illustrate how the Earth's layers are arranged.", 2],
  ["contrast", "verb", "to show how two things are different", "In your essay, contrast life in the city with life on a farm.", 2],
  ["infer", "verb", "to figure out something from clues rather than direct statements", "From Sam's dripping umbrella, we could infer that it was raining outside.", 2],
  ["perspective", "noun", "a particular way of viewing things", "Told from the cat's perspective, the story made the family look very strange.", 2],
  ["sequence", "noun", "the order in which things happen", "Follow the sequence of steps exactly, or the volcano model will not erupt.", 2],
  ["abundant", "adjective", "existing in large amounts; plentiful", "Blackberries were so abundant that summer that we filled six buckets in an hour.", 2],
  ["cautious", "adjective", "careful to avoid danger or risk", "The cautious driver slowed down long before the icy curve.", 2],
  ["diminish", "verb", "to make or become smaller or less", "As the sun climbed higher, the morning fog began to diminish.", 2],
  ["hypothesis", "noun", "a possible explanation that can be tested", "Lena's hypothesis was that plants given music would grow taller than plants kept in silence.", 2],
  ["inevitable", "adjective", "certain to happen; unavoidable", "With the ice cream sitting in the hot car, melting was inevitable.", 2],
  ["advocate", "verb", "to publicly support or argue for", "The students formed a club to advocate for more bike racks at school.", 3],
  ["bias", "noun", "an unfair preference for or against something", "Because the survey only asked soccer players, it had a bias toward soccer.", 3],
  ["coherent", "adjective", "clear, logical and well connected", "After an hour of revising, his scattered notes became a coherent argument.", 3],
  ["allocate", "verb", "to give out or set aside for a particular purpose", "The club voted to allocate half its budget to new books.", 3],
  ["elaborate", "verb", "to add more detail or explanation", "Your answer is a good start; please elaborate on why the character changes her mind.", 3],
  ["meticulous", "adjective", "extremely careful and precise", "The meticulous mapmaker checked every street name three times.", 3],
  ["objective", "adjective", "based on facts rather than personal feelings", "A referee must stay objective, even when her own town's team is playing.", 3],
  ["resilient", "adjective", "able to recover quickly from difficulty", "The resilient young tree bent in the storm but stood straight again the next day.", 3],
  ["scarce", "adjective", "in short supply; hard to find", "Fresh water was scarce on the island, so the sailors collected rain in barrels.", 3],
  ["modify", "verb", "to change something slightly", "We had to modify the recipe because we had no eggs.", 3],
  ["ambiguous", "adjective", "having more than one possible meaning", "The sign \"Fine for parking here\" was ambiguous: was parking allowed, or would we pay a fine?", 4],
  ["arbitrary", "adjective", "based on random choice rather than reason", "The order of the speakers was arbitrary; names were simply pulled from a hat.", 4],
  ["comprehensive", "adjective", "including everything or nearly everything", "The comprehensive guide covered every trail, campsite and water source in the park.", 4],
  ["concise", "adjective", "giving information clearly in few words", "Her concise summary fit the whole chapter onto a single index card.", 4],
  ["discrepancy", "noun", "a difference between things that should match", "The cashier noticed a discrepancy between the receipt and the money in the drawer.", 4],
  ["explicit", "adjective", "stated clearly and directly, leaving no doubt", "The instructions were explicit: no phones during the test.", 4],
  ["fluctuate", "verb", "to rise and fall irregularly", "Prices at the farm stand fluctuate with the weather.", 4],
  ["plausible", "adjective", "seeming reasonable or likely to be true", "His excuse was plausible, since the buses really had been late all week.", 4],
  ["scrutinize", "verb", "to examine very closely", "The editor would scrutinize every sentence for errors before the article was printed.", 4],
  ["tenacious", "adjective", "holding firmly to a goal; persistent", "The tenacious reporter called the mayor's office every day for a month until she got an interview.", 4],
  ["alleviate", "verb", "to make pain or a problem easier to bear", "A cool cloth helped alleviate the sting of the sunburn.", 5],
  ["candid", "adjective", "honest and direct", "In a candid interview, the coach admitted the team had not trained hard enough.", 5],
  ["corroborate", "verb", "to support a claim with more evidence", "Two other witnesses were able to corroborate her account of the accident.", 5],
  ["didactic", "adjective", "meant to teach, especially a moral lesson", "The fable is didactic, ending with a clear lesson about patience.", 5],
  ["ephemeral", "adjective", "lasting a very short time", "The chalk drawings were ephemeral; the first rain washed them away.", 5],
  ["frivolous", "adjective", "not serious; silly or unimportant", "The committee had no time for frivolous complaints about the color of the napkins.", 5],
  ["juxtapose", "verb", "to place side by side for comparison", "The photographer chose to juxtapose a gleaming tower with a crumbling cottage.", 5],
  ["pragmatic", "adjective", "dealing with things in a practical way", "Rather than wait for a perfect plan, the pragmatic mayor fixed the worst potholes first.", 5],
  ["deter", "verb", "to discourage someone from doing something", "Bright lights around the shed deter raccoons from raiding the trash.", 5],
  ["tangible", "adjective", "real and able to be touched or measured", "The fundraiser produced tangible results: forty new books for the library.", 5],
  ["acquiesce", "verb", "to accept something reluctantly without protest", "After a long debate, the council chose to acquiesce to the residents' demands.", 6],
  ["benign", "adjective", "gentle and harmless", "The doctor assured him that the small bump on his arm was benign.", 6],
  ["capricious", "adjective", "changing mood or behaviour suddenly", "The capricious spring weather swung from snow to sunshine in one afternoon.", 6],
  ["frugal", "adjective", "careful not to waste money or resources", "My frugal grandfather reuses every glass jar.", 6],
  ["exacerbate", "verb", "to make a problem worse", "Shouting at the frightened horse would only exacerbate its panic.", 6],
  ["lethargic", "adjective", "sluggish and lacking energy", "After the huge holiday meal, everyone felt too lethargic to clear the table.", 6],
  ["nuance", "noun", "a subtle difference in meaning or feeling", "A good translator catches every nuance of the original poem.", 6],
  ["paradigm", "noun", "a typical model or pattern of thinking", "The invention of the printing press created a new paradigm for sharing ideas.", 6],
  ["obsolete", "adjective", "no longer used because something newer exists", "Once the school bought tablets, the old overhead projectors became obsolete.", 6],
  ["undermine", "verb", "to weaken gradually", "Constant interruptions can undermine a speaker's confidence.", 6],
  ["austere", "adjective", "severe, plain and without comfort", "The monk's austere room held only a bed, a chair and a single candle.", 7],
  ["cogent", "adjective", "clear, logical and convincing", "Her cogent argument persuaded even the members who had planned to vote no.", 7],
  ["disparate", "adjective", "fundamentally different", "The anthology gathers disparate voices, from a fisherman to a city architect.", 7],
  ["galvanize", "verb", "to shock or excite someone into taking action", "The flooded basement helped galvanize the town into building a stronger levee.", 7],
  ["intransigent", "adjective", "refusing to change one's views", "The intransigent negotiators would not move a single point, so talks collapsed.", 7],
  ["obfuscate", "verb", "to make something unclear on purpose", "The contract's tiny print and jargon seemed designed to obfuscate the fees.", 7],
  ["perfunctory", "adjective", "done quickly with little care or interest", "He gave the essay a perfunctory glance and handed it back without comment.", 7],
  ["reticent", "adjective", "not revealing one's thoughts readily", "Usually reticent in class, Noor surprised everyone with a passionate speech.", 7],
  ["ubiquitous", "adjective", "found everywhere", "In the city, delivery bicycles had become ubiquitous, weaving through every street.", 7],
  ["vindicate", "verb", "to clear of blame or prove right", "The new evidence would vindicate the scientist whose theory had been mocked.", 7],
  ["anachronism", "noun", "something placed in the wrong historical period", "A wristwatch on a Roman soldier in the film was an obvious anachronism.", 8],
  ["dichotomy", "noun", "a division into two sharply contrasting parts", "The essay challenges the simple dichotomy between heroes and villains.", 8],
  ["epistemology", "noun", "the branch of philosophy that studies knowledge", "The seminar on epistemology asked how we can know anything for certain.", 8],
  ["hegemony", "noun", "dominance of one group over others", "The novel depicts a trading company's hegemony over an entire coastline.", 8],
  ["heuristic", "noun", "a rule of thumb that helps solve problems quickly", "\"Check the units first\" is a useful heuristic for physics problems.", 8],
  ["juxtaposition", "noun", "placing contrasting things side by side", "The juxtaposition of a lullaby with scenes of battle unsettles the audience.", 8],
  ["paradoxical", "adjective", "seemingly contradictory but possibly true", "It is paradoxical that the busiest people often seem to have the most free time.", 8],
  ["polemic", "noun", "a strong written or spoken attack on an idea", "Her pamphlet was a fierce polemic against the new tax.", 8],
  ["salient", "adjective", "most noticeable or important", "The report lists the salient findings in a box on the first page.", 8],
  ["tacit", "adjective", "understood without being stated", "There was a tacit agreement that nobody would mention the broken vase.", 8],
].map(([w, pos, def, s, t]) => ({ key: w, w, pos, def, s, t }));

const markWord = (s, w) => s.replace(new RegExp(`\\b${w}\\b`, "i"), (m0) => `**${m0}**`);
const blankWord = (s, w) => s.replace(new RegExp(`\\b${w}\\b`, "i"), "[[blank]]");
G["eu.vocabContext"] = {
  lesson: "**Context clues** are the words and sentences around an unfamiliar word that help you work out its meaning.\n\nLook for: a **definition** or restatement (\"*scarce*, or hard to find\"), an **example** (\"plentiful fruits, such as...\"), a **contrast** (\"unlike his *reticent* brother, Leo talked all day\"), or the **cause and effect** in the sentence.\n\nExample: *The cautious driver slowed down long before the icy curve.* Slowing down early to avoid danger tells you *cautious* means \"careful to avoid danger\".\n\nAlways test your guess: put your meaning in place of the word and see if the sentence still makes sense.",
  gen(r, level, p = {}) {
    const [lo, hi] = p.t || [1, 8];
    const band = VOCAB.filter((x) => x.t >= lo && x.t <= hi);
    const it = r.pick(levelPool(band, level));
    const fill = level >= 4 && r.chance(0.5);
    const same = VOCAB.filter((x) => x.pos === it.pos && x.key !== it.key);
    const near = same.filter((x) => Math.abs(x.t - it.t) <= 2);
    const data = { key: it.key, mode: fill ? "fill" : "meaning" };
    if (fill) {
      return mcq(r, {
        q: `Which word best completes the sentence?\n\n> ${blankWord(it.s, it.w)}`,
        correct: it.w, wrongs: r.shuffle((near.length >= 4 ? near : same).map((x) => x.w)), n: nCh(level), data,
        hints: ["Read the whole sentence and ask what kind of word the blank needs.", "Look for a clue word that explains or contrasts with the missing word."],
        steps: [`The sentence needs a ${it.pos} meaning "${it.def}".`, `**${it.w}** fits: ${it.s}`, `The other choices have different meanings that do not match the clues.`],
      });
    }
    return mcq(r, {
      q: `Read the sentence.\n\n> ${markWord(it.s, it.w)}\n\nWhat does **${it.w}** most likely mean?`,
      correct: it.def, wrongs: r.shuffle((near.length >= 4 ? near : same).map((x) => x.def)), n: nCh(level), data,
      hints: ["Find the words around it that hint at its meaning.", "Try each answer in place of the word. Which keeps the sentence sensible?"],
      steps: [`Context: ${it.s}`, `Replacing **${it.w}** with "${it.def}" keeps the meaning of the sentence.`, `So **${it.w}** means **${it.def}**.`],
    });
  },
};

/* ===================================================== CONNOTATION */
// [positive, neutral, negative, tier]
const CONNO = [
  ["slender", "thin", "scrawny", 1], ["aroma", "smell", "stench", 1], ["youthful", "young", "childish", 1],
  ["cozy", "small", "cramped", 1], ["chuckle", "laugh", "cackle", 1], ["home", "house", "shack", 1],
  ["inquisitive", "questioning", "nosy", 2], ["determined", "firm", "stubborn", 2], ["famous", "well-known", "notorious", 2],
  ["vintage", "old", "outdated", 2], ["relaxed", "unhurried", "lazy", 2], ["economical", "inexpensive", "cheap", 2],
  ["thrifty", "sparing", "stingy", 3], ["bold", "risk-taking", "reckless", 3], ["frank", "direct", "blunt", 3],
  ["unique", "unusual", "weird", 3], ["supporter", "follower", "fanatic", 3], ["discuss", "argue", "bicker", 3],
  ["dedicated", "focused", "obsessed", 4], ["assertive", "forceful", "pushy", 4], ["prudent", "cautious", "timid", 4],
  ["saved", "stored", "hoarded", 4], ["innovative", "new", "untested", 5], ["spirited", "energetic", "rowdy", 5],
  ["reserved", "quiet", "standoffish", 5], ["confident", "self-assured", "arrogant", 5],
].map(([pos, neu, neg, t]) => ({ key: pos, pos, neu, neg, t }));
// Entries whose meanings overlap: never mix their words into a "wrong" pair, or that pair would also be correct.
const CONNO_GROUP = { economical: "money", thrifty: "money", saved: "money", determined: "drive", dedicated: "drive", supporter: "drive",
  assertive: "assert", confident: "assert", bold: "assert", frank: "assert", reserved: "quiet", prudent: "quiet" };

G["eu.connotation"] = {
  lesson: "A word's **denotation** is its dictionary meaning. Its **connotation** is the feeling or attitude the word carries.\n\n*Slender*, *thin* and *scrawny* all denote \"not heavy\". But *slender* sounds graceful (positive), *thin* is plain (neutral), and *scrawny* sounds weak or unhealthy (negative).\n\nWriters choose words for their connotations to make readers feel a certain way. A restaurant review that mentions an *aroma* praises the food; one that mentions a *stench* does not.",
  gen(r, level) {
    const it = r.pick(levelPool(CONNO, level));
    if (level >= 4) {
      const others = CONNO.filter((x) => x.key !== it.key && !(CONNO_GROUP[it.key] && CONNO_GROUP[x.key] === CONNO_GROUP[it.key]));
      const wrongs = r.shuffle(others.slice()).slice(0, 6).map((o, i) => (i % 2 ? `${it.pos} / ${o.neg}` : `${o.pos} / ${it.neg}`));
      return mcq(r, {
        q: "Which pair of words has nearly the **same denotation** but **opposite connotations** (one positive, one negative)?",
        correct: `${it.pos} / ${it.neg}`, wrongs, n: nCh(level), data: { key: it.key, ask: "pair" },
        hints: ["First check the dictionary meanings: the two words must describe the same basic thing.", "Then check the feelings: one should sound like praise, the other like criticism."],
        steps: [`*${it.pos}* and *${it.neg}* both mean roughly "${it.neu}".`, `*${it.pos}* sounds approving, while *${it.neg}* sounds critical.`, "In the other pairs, the two words do not share a meaning."],
      });
    }
    const ask = r.pick(["positive", "negative"]);
    const correct = ask === "positive" ? it.pos : it.neg;
    return mcq(r, {
      q: `These words have similar dictionary meanings. Which has the most **${ask}** connotation?`,
      correct, wrongs: [it.pos, it.neu, it.neg].filter((w) => w !== correct), n: 3, data: { key: it.key, ask },
      hints: ["Imagine someone using each word to describe you. Which would you like best? Least?", `Put each word into a sentence: "The room was ___."`],
      steps: [`*${it.pos}* is positive, *${it.neu}* is neutral and *${it.neg}* is negative.`, `So the most ${ask} word is **${correct}**.`],
    });
  },
};

/* ===================================================== ANALOGIES */
// [a, b, c, answer, relationship, wrongs, tier]
const ANALOGIES = [
  ["puppy", "dog", "kitten", "cat", "a young animal and the adult it grows into", ["mouse", "milk", "paw"], 1],
  ["hot", "cold", "tall", "short", "opposites", ["high", "giant", "long"], 1],
  ["pen", "write", "knife", "cut", "a tool and what it is used to do", ["fork", "sharp", "kitchen"], 1],
  ["page", "book", "petal", "flower", "a part and the whole it belongs to", ["stem", "garden", "pollen"], 1],
  ["glove", "hand", "sock", "foot", "a piece of clothing and the body part it covers", ["shoe", "toe", "wool"], 1],
  ["fin", "fish", "wing", "bird", "a body part used for moving and the animal that has it", ["feather", "sky", "nest"], 1],
  ["bee", "hive", "bird", "nest", "an animal and its home", ["feather", "wing", "egg"], 2],
  ["author", "novel", "composer", "symphony", "a creator and what they create", ["conductor", "piano", "audience"], 2],
  ["thermometer", "temperature", "scale", "weight", "an instrument and what it measures", ["kitchen", "heavy", "metal"], 2],
  ["seed", "tree", "egg", "bird", "an early stage and the grown form", ["nest", "feather", "shell"], 2],
  ["sprint", "jog", "shout", "speak", "a stronger action and its ordinary version", ["yell", "loud", "sing"], 2],
  ["drought", "rain", "famine", "food", "a shortage and the thing that is lacking", ["hunger", "farm", "disease"], 3],
  ["timid", "bold", "generous", "stingy", "opposites", ["kind", "giving", "wealthy"], 3],
  ["chapter", "novel", "scene", "play", "a part and the whole it belongs to", ["actor", "stage", "curtain"], 3],
  ["flock", "sheep", "swarm", "bees", "a group and its members", ["sting", "honey", "hive"], 3],
  ["oasis", "desert", "island", "ocean", "a place and what surrounds it", ["beach", "sand", "boat"], 3],
  ["brick", "wall", "thread", "fabric", "a material and what is made from it", ["needle", "sew", "color"], 3],
  ["nervous", "terrified", "warm", "scorching", "a mild degree and an extreme degree", ["cool", "sunny", "heat"], 4],
  ["hammer", "carpenter", "scalpel", "surgeon", "a tool and the worker who uses it", ["hospital", "sharp", "patient"], 4],
  ["parched", "thirsty", "famished", "hungry", "an extreme state and the ordinary state", ["full", "food", "thin"], 4],
  ["novice", "expert", "apprentice", "master", "a beginner and a highly skilled person", ["student", "tool", "worker"], 4],
  ["benevolent", "malevolent", "credible", "incredible", "opposites formed with word parts", ["believable", "credit", "trusted"], 4],
  ["cartographer", "maps", "lexicographer", "dictionaries", "a specialist and what they produce", ["libraries", "novels", "newspapers"], 5],
  ["mitigate", "worsen", "conceal", "reveal", "opposites", ["hide", "disguise", "protect"], 5],
  ["candid", "honest", "frugal", "thrifty", "synonyms", ["wasteful", "wealthy", "greedy"], 5],
  ["verdict", "jury", "diagnosis", "doctor", "a decision and who makes it", ["illness", "hospital", "medicine"], 5],
  ["ephemeral", "permanent", "lethargic", "energetic", "opposites", ["sleepy", "slow", "tired"], 6],
  ["archipelago", "islands", "constellation", "stars", "a collection and the things it is made of", ["sky", "telescope", "night"], 6],
  ["symptom", "disease", "clue", "mystery", "a sign and what it points to", ["detective", "magnifying glass", "notebook"], 6],
  ["sculptor", "marble", "weaver", "yarn", "an artist and the material they work with", ["loom", "tapestry", "pattern"], 6],
  ["prologue", "epilogue", "overture", "finale", "the opening part and the closing part", ["opera", "curtain", "intermission"], 7],
  ["malleable", "shaped", "soluble", "dissolved", "a property and what can be done to such a thing", ["liquid", "water", "melted"], 7],
  ["census", "population", "inventory", "stock", "a count and what is being counted", ["store", "warehouse", "price"], 7],
  ["anarchy", "government", "anonymity", "name", "a condition and the thing that is absent", ["fame", "author", "signature"], 8],
  ["loquacious", "taciturn", "magnanimous", "petty", "opposites", ["generous", "noble", "wealthy"], 8],
  ["sycophant", "flattery", "philanthropist", "donations", "a type of person and what they typically give", ["wealth", "charity work", "bankers"], 8],
].map(([a, b, c, d, rel, wrongs, t]) => ({ key: `${a}:${c}`, a, b, c, d, rel, wrongs, t }));

G["eu.analogy"] = {
  lesson: "An **analogy** compares two pairs of words that are related in the same way. It is written *A : B :: C : D* and read \"A is to B as C is to D\".\n\nStep 1: make a sentence that links the first pair, such as *A puppy grows up to be a dog.*\nStep 2: use the very same sentence on the second pair: *A kitten grows up to be a ___.* The answer is **cat**.\n\nCommon relationships: synonyms, opposites, part to whole, tool to use, worker to tool, cause to effect, degree (warm to scorching), and type to category. If two answers seem to fit, make your linking sentence more specific.",
  gen(r, level) {
    const it = r.pick(levelPool(ANALOGIES, level));
    return mcq(r, {
      q: `Complete the analogy.\n\n**${it.a}** : **${it.b}** :: **${it.c}** : [[blank]]`,
      correct: it.d, wrongs: it.wrongs, n: Math.min(4, nCh(level)), data: { key: it.key },
      hints: [`Make a sentence that connects *${it.a}* and *${it.b}*.`, `The relationship is: ${it.rel}.`],
      steps: [`*${it.a}* and *${it.b}* are related as ${it.rel}.`, `*${it.c}* and *${it.d}* have the same relationship.`, `The other choices are connected to *${it.c}* in a different way. Answer: **${it.d}**.`],
    });
  },
};

/* ===================================================== COMMONLY CONFUSED WORDS */
// { words, tip, items: [[sentence with [[blank]], answer]], t }
const CONFUSED = [
  { words: ["their", "there", "they're"], t: 1, tip: "*their* = belonging to them; *there* = a place (or \"there is\"); *they're* = they are.",
    items: [["The twins left [[blank]] backpacks on the bus.", "their"], ["Put the boxes over [[blank]], next to the door.", "there"], ["[[blank]] planning a surprise party for the coach.", "They're"], ["Is [[blank]] any juice left in the fridge?", "there"], ["The neighbours said [[blank]] moving to a farm next spring.", "they're"]] },
  { words: ["its", "it's"], t: 1, tip: "*it's* = it is or it has; *its* = belonging to it (no apostrophe, like *his*).",
    items: [["The bird fluffed [[blank]] feathers against the cold.", "its"], ["[[blank]] going to snow tonight.", "It's"], ["The company changed [[blank]] logo last year.", "its"], ["[[blank]] been three weeks since we heard from Grandpa.", "It's"]] },
  { words: ["your", "you're"], t: 1, tip: "*you're* = you are; *your* = belonging to you.",
    items: [["Don't forget [[blank]] lunch on the counter.", "your"], ["[[blank]] the first person to finish the puzzle.", "You're"], ["Is this [[blank]] scarf on the bench?", "your"], ["Let me know when [[blank]] ready to leave.", "you're"]] },
  { words: ["to", "too", "two"], t: 1, tip: "*two* = the number 2; *too* = also or excessively; *to* = toward, or part of a verb (to run).",
    items: [["We walked [[blank]] the library after school.", "to"], ["The soup is [[blank]] hot to eat right now.", "too"], ["She adopted [[blank]] kittens from the shelter.", "two"], ["Can I come [[blank]]?", "too"], ["He wants [[blank]] learn the guitar.", "to"]] },
  { words: ["then", "than"], t: 1, tip: "*than* compares (taller than); *then* tells time or order (first this, then that).",
    items: [["My brother is taller [[blank]] my father now.", "than"], ["We ate dinner and [[blank]] went for a walk.", "then"], ["I would rather read [[blank]] watch television.", "than"], ["Finish your homework; [[blank]] you can play outside.", "then"]] },
  { words: ["weather", "whether"], t: 1, tip: "*weather* = rain, sun, wind; *whether* = if (introduces a choice).",
    items: [["The [[blank]] turned stormy by the afternoon.", "weather"], ["I can't decide [[blank]] to join the band or the choir.", "whether"], ["Ask Ravi [[blank]] he needs a ride.", "whether"], ["Foggy [[blank]] delayed every flight.", "weather"]] },
  { words: ["affect", "effect"], t: 2, tip: "Usually *affect* is a verb (to influence) and *effect* is a noun (a result). Memory trick: **A**ffect = **A**ction, **E**ffect = **E**nd result.",
    items: [["Lack of sleep can [[blank]] your memory.", "affect"], ["The new rule had a surprising [[blank]] on attendance.", "effect"], ["Did the long drive [[blank]] your mood?", "affect"], ["The medicine's main [[blank]] was drowsiness.", "effect"], ["Loud music does not seem to [[blank]] his concentration.", "affect"]] },
  { words: ["accept", "except"], t: 2, tip: "*accept* = to receive or agree to; *except* = leaving out.",
    items: [["Please [[blank]] this small gift as a thank-you.", "accept"], ["Everyone [[blank]] Jonah remembered a pencil.", "except"], ["The shop does not [[blank]] cheques.", "accept"], ["The museum is open every day [[blank]] Monday.", "except"]] },
  { words: ["lose", "loose"], t: 2, tip: "*lose* (one o) = misplace or fail to win; *loose* (two o's) = not tight.",
    items: [["Hold the ticket tightly so you don't [[blank]] it.", "lose"], ["One of the screws on the swing is [[blank]].", "loose"], ["If we [[blank]] this game, we are out of the tournament.", "lose"], ["She wore a [[blank]] shirt on the hot day.", "loose"]] },
  { words: ["whose", "who's"], t: 2, tip: "*who's* = who is or who has; *whose* = belonging to whom.",
    items: [["[[blank]] umbrella is dripping on the floor?", "Whose"], ["[[blank]] bringing the snacks on Friday?", "Who's"], ["I met the author [[blank]] book we read last term.", "whose"], ["[[blank]] seen my blue notebook?", "Who's"]] },
  { words: ["desert", "dessert"], t: 2, tip: "*dessert* (two s's) is the sweet course, and you always want seconds; a *desert* is a dry land (or, as a verb, to abandon).",
    items: [["For [[blank]], we had peach pie with cream.", "dessert"], ["Camels can travel for days across the [[blank]].", "desert"], ["A loyal friend would never [[blank]] you in a crisis.", "desert"], ["Is there any [[blank]] left after the party?", "dessert"]] },
  { words: ["principal", "principle"], t: 3, tip: "*principal* = main, or the head of a school (the princi**pal** is your **pal**); *principle* = a rule or belief.",
    items: [["The [[blank]] announced a snow day over the loudspeaker.", "principal"], ["Honesty is a [[blank]] she lives by.", "principle"], ["The [[blank]] reason for the delay was a broken engine.", "principal"], ["The experiment shows the [[blank]] that heat rises.", "principle"]] },
  { words: ["complement", "compliment"], t: 4, tip: "*complement* = something that completes or goes well with; *compliment* = praise (I like to get compl**i**ments).",
    items: [["The mint sauce is a perfect [[blank]] to the lamb.", "complement"], ["He blushed when she paid him a [[blank]] on his drawing.", "compliment"], ["The blue scarf will [[blank]] your grey coat.", "complement"], ["Thank you for the kind [[blank]] about my speech.", "compliment"]] },
  { words: ["fewer", "less"], t: 4, tip: "Use *fewer* with things you can count one by one (fewer apples); use *less* with amounts you measure (less water).",
    items: [["This checkout lane is for customers with ten items or [[blank]].", "fewer"], ["Try to use [[blank]] salt in the soup.", "less"], ["There were [[blank]] students absent today than yesterday.", "fewer"], ["I have [[blank]] patience when I am hungry.", "less"], ["The new model uses [[blank]] batteries than the old one.", "fewer"]] },
  { words: ["stationary", "stationery"], t: 5, tip: "*stationary* = standing still; *stationery* = writing paper and envelopes (**e** for **e**nvelope).",
    items: [["The cyclist pedalled on a [[blank]] bike at the gym.", "stationary"], ["She wrote the invitation on her best [[blank]].", "stationery"], ["Keep the camera [[blank]] while the photo is taken.", "stationary"], ["The [[blank]] shop sells pens, ink and envelopes.", "stationery"]] },
  { words: ["cite", "site", "sight"], t: 5, tip: "*cite* = to quote or name a source; *site* = a location; *sight* = vision or something seen.",
    items: [["Be sure to [[blank]] every source you use in the report.", "cite"], ["The building [[blank]] was fenced off for safety.", "site"], ["The sunrise over the canyon was an unforgettable [[blank]].", "sight"], ["Can you [[blank]] an example from the text?", "cite"]] },
  { words: ["capital", "capitol"], t: 5, tip: "In the United States, a *capitol* (with an o) is the building where a state or national legislature meets (think of its dome); *capital* is the city, money, or an upper-case letter.",
    items: [["Start every sentence with a [[blank]] letter.", "capital"], ["(US) Lawmakers gathered under the dome of the state [[blank]].", "capitol"], ["The bakery needed more [[blank]] to buy a new oven.", "capital"], ["Ottawa is the [[blank]] of Canada.", "capital"]] },
  { words: ["imply", "infer"], t: 5, tip: "A speaker or writer *implies* (suggests); a listener or reader *infers* (concludes). The speaker puts the meaning in; the listener takes it out.",
    items: [["Are you trying to [[blank]] that I forgot my homework?", "imply"], ["From her smile, I [[blank]] that she had passed the test.", "infer"], ["The author does not state the theme but seems to [[blank]] it through the ending.", "imply"], ["What can we [[blank]] about the narrator from this paragraph?", "infer"]] },
  { words: ["allusion", "illusion"], t: 6, tip: "An *allusion* is an indirect reference; an *illusion* is a false impression or trick of the eye.",
    items: [["The poem's title is an [[blank]] to an ancient myth.", "allusion"], ["The mirrors created the [[blank]] of an endless hallway.", "illusion"], ["Calling the lazy cat a sleeping giant is an [[blank]] to a fairy tale.", "allusion"], ["The heat on the road produced the [[blank]] of a puddle.", "illusion"]] },
  { words: ["lie", "lay"], t: 6, tip: "In the present tense, *lay* needs an object (you lay *something* down); *lie* does not (you lie down).",
    items: [["I need to [[blank]] down for a few minutes.", "lie"], ["Please [[blank]] the map flat on the table.", "lay"], ["The dog likes to [[blank]] in the sunny spot by the window.", "lie"], ["[[blank]] your coats on the bed, please.", "Lay"]] },
  { words: ["personal", "personnel"], t: 6, tip: "*personal* = private or relating to one person; *personnel* = the staff of an organisation.",
    items: [["Keep your [[blank]] opinions out of the news report.", "personal"], ["Only authorized [[blank]] may enter the lab.", "personnel"], ["The diary was full of [[blank]] memories.", "personal"], ["The hospital hired more medical [[blank]] for the winter.", "personnel"]] },
  { words: ["precede", "proceed"], t: 6, tip: "*precede* = to come before; *proceed* = to go forward or continue.",
    items: [["A short film will [[blank]] the main feature.", "precede"], ["After the alarm stopped, the class was told to [[blank]] with the test.", "proceed"], ["Thunder cannot [[blank]] the lightning that causes it.", "precede"], ["Please [[blank]] to gate 12 for boarding.", "proceed"]] },
  { words: ["elicit", "illicit"], t: 7, tip: "*elicit* (a verb) = to draw out a response; *illicit* (an adjective) = illegal or forbidden.",
    items: [["The comedian's joke failed to [[blank]] a single laugh.", "elicit"], ["Customs officers seized the [[blank]] goods at the border.", "illicit"], ["Good questions [[blank]] thoughtful answers.", "elicit"], ["The report uncovered an [[blank]] trade in rare birds.", "illicit"]] },
  { words: ["discreet", "discrete"], t: 7, tip: "*discreet* = careful not to attract attention; *discrete* = separate and distinct.",
    items: [["Please be [[blank]] and do not mention the surprise party.", "discreet"], ["The process is divided into four [[blank]] stages.", "discrete"], ["The guard gave a [[blank]] nod and opened the door.", "discreet"], ["Each [[blank]] data point is plotted as its own dot.", "discrete"]] },
  { words: ["eminent", "imminent"], t: 7, tip: "*eminent* = famous and respected; *imminent* = about to happen.",
    items: [["An [[blank]] scientist gave the opening lecture.", "eminent"], ["Dark clouds warned that rain was [[blank]].", "imminent"], ["With the deadline [[blank]], the team worked late.", "imminent"], ["She became an [[blank]] judge after decades of service.", "eminent"]] },
  { words: ["adverse", "averse"], t: 8, tip: "*adverse* = harmful or unfavourable (adverse weather); *averse* = having a strong dislike (averse to risk).",
    items: [["The drug had no [[blank]] side effects in the trial.", "adverse"], ["He is not [[blank]] to trying new foods.", "averse"], ["[[blank]] conditions forced the climbers to turn back.", "Adverse"], ["Investors who are [[blank]] to risk prefer savings bonds.", "averse"]] },
  { words: ["censor", "censure"], t: 8, tip: "To *censor* is to remove or suppress material; to *censure* is to criticise formally.",
    items: [["The government tried to [[blank]] the newspaper's report.", "censor"], ["The senate voted to [[blank]] the member for misconduct.", "censure"], ["Some schools [[blank]] books that parents object to.", "censor"], ["The board issued a formal [[blank]] of the director's behaviour.", "censure"]] },
].map((g, i) => ({ ...g, key: g.words.join("/") }));

G["eu.confused"] = {
  lesson: (p = {}) => "Some English words sound alike or look alike but have different meanings and spellings. Spell-checkers often miss them, because each one is a real word.\n\nThe fix is a quick test. For contractions, expand them: *they're* means \"they are\", so \"*They are* backpacks\" makes no sense, and the right word is *their*. For pairs like *affect*/*effect*, decide what job the word does: an action (verb) or a thing (noun).\n\nLearn one memory trick for each pair, then always reread the whole sentence after choosing.",
  gen(r, level, p = {}) {
    const [lo, hi] = p.t || [1, 8];
    const band = CONFUSED.filter((g) => g.t >= lo && g.t <= hi);
    const g = r.pick(levelPool(band, level));
    const i = r.int(0, g.items.length - 1);
    const [s, ans] = g.items[i];
    const startCap = s.startsWith("[[blank]]");
    const opts = g.words.map((w) => (startCap ? cap(w) : w));
    return mcq(r, {
      q: `Choose the word that correctly completes the sentence.\n\n> ${s}`,
      correct: ans, wrongs: opts.filter((w) => w !== ans), n: opts.length, data: { key: g.key, i },
      hints: [g.tip.split(";")[0] + ".", "Read the sentence aloud with each choice. If a contraction is a choice, expand it and test it."],
      steps: [g.tip, `The sentence needs **${ans}**: ${s.replace("[[blank]]", ans)}`],
    });
  },
};

/* ===================================================== SPELLING */
// [correct, [misspellings], tier]
const SPELL = [
  ["receive", ["recieve", "receeve"], 1], ["believe", ["beleive", "belive"], 1], ["separate", ["seperate", "separete"], 1],
  ["tomorrow", ["tommorow", "tomorow"], 1], ["until", ["untill", "untell"], 1], ["library", ["libary", "liberry"], 1],
  ["February", ["Febuary", "Februery"], 1], ["Wednesday", ["Wensday", "Wednsday"], 1], ["surprise", ["suprise", "surprize"], 1],
  ["beginning", ["begining", "beggining"], 1], ["address", ["adress", "addres"], 1], ["grammar", ["grammer", "gramar"], 2],
  ["business", ["buisness", "busness"], 2], ["weird", ["wierd", "weerd"], 2], ["argument", ["arguement", "arguemint"], 2],
  ["calendar", ["calandar", "calendur"], 2], ["definitely", ["definately", "definitly"], 2], ["disappoint", ["dissapoint", "disapoint"], 2],
  ["necessary", ["neccessary", "necessery"], 3], ["government", ["goverment", "governmint"], 3], ["environment", ["enviroment", "envirnment"], 3],
  ["immediately", ["immediatly", "imediately"], 3], ["independent", ["independant", "indepandent"], 3], ["knowledge", ["knowlege", "knowladge"], 3],
  ["rhythm", ["rhythem", "rythm"], 3], ["foreign", ["foriegn", "forein"], 3], ["guarantee", ["garantee", "guarentee"], 4],
  ["occasion", ["ocassion", "occassion"], 4], ["recommend", ["reccomend", "recomend"], 4], ["restaurant", ["restaraunt", "resturant"], 4],
  ["schedule", ["schedual", "scedule"], 4], ["possession", ["posession", "possesion"], 4], ["noticeable", ["noticable", "notecable"], 4],
  ["embarrass", ["embarass", "embarras"], 5], ["accommodate", ["accomodate", "acommodate"], 5], ["occurrence", ["occurence", "ocurrence"], 5],
  ["conscience", ["concience", "consciense"], 5], ["conscious", ["concious", "consious"], 5], ["privilege", ["privelege", "priviledge"], 5],
  ["parallel", ["paralell", "parrallel"], 5], ["cemetery", ["cemetary", "cematery"], 5], ["mischievous", ["mischievious", "mischevous"], 6],
  ["maintenance", ["maintainance", "maintenence"], 6], ["millennium", ["millenium", "milennium"], 6], ["perseverance", ["perseverence", "perserverance"], 6],
  ["questionnaire", ["questionaire", "questionnair"], 6], ["threshold", ["threshhold", "threshould"], 6], ["colleague", ["collegue", "colleage"], 6],
  ["hierarchy", ["heirarchy", "hierarchey"], 6], ["pronunciation", ["pronounciation", "pronunsiation"], 7], ["conscientious", ["consientious", "conscientous"], 7],
  ["entrepreneur", ["entrepeneur", "entreprenuer"], 7], ["liaison", ["liason", "laison"], 7], ["medieval", ["mideval", "medeival"], 7],
  ["playwright", ["playwrite", "playright"], 7], ["fluorescent", ["flourescent", "florescent"], 7], ["bureaucracy", ["bureacracy", "beaurocracy"], 8],
  ["connoisseur", ["connoiseur", "conoisseur"], 8], ["idiosyncrasy", ["idiosyncracy", "idiosincrasy"], 8], ["indispensable", ["indispensible", "indespensable"], 8],
  ["sacrilegious", ["sacreligious", "sacriligious"], 8], ["exhilarate", ["exhilerate", "exilarate"], 8], ["vengeance", ["vengence", "vengance"], 8],
].map(([w, bad, t]) => ({ key: w, w, bad, t }));

const SPELL_TIPS = {
  receive: "i before e, except after c: c-e-i.", believe: "i before e: bel-i-e-ve.", separate: "There is *a rat* in sep-a-rate.",
  necessary: "One collar (c) and two sleeves (ss): ne-c-e-ss-ary.", accommodate: "It is big enough to accommodate two c's and two m's.",
  embarrass: "Two r's and two s's: em-ba-rr-a-ss.", definitely: "It contains the word *finite*: de-finite-ly.", rhythm: "Rhythm Helps Your Two Hips Move.",
  government: "Govern + ment: keep the n.", environment: "Environ + ment: keep the n.", conscience: "con + science.",
  millennium: "Two l's and two n's: mi-ll-e-nn-ium.", playwright: "A wright is a maker (like a wheelwright), not a writer.",
  restaurant: "rest-au-rant: the *au* comes after *rest*.", grammar: "It ends in -ar, not -er.", argument: "argue drops its e: arg-u-ment.",
};
G["eu.spelling"] = {
  lesson: "Some words are misspelled so often that even adults look them up. Most trouble comes from a few patterns:\n\n- **Silent or swallowed letters**: Feb**r**uary, We**d**nesday, gover**n**ment.\n- **Double letters**: a**cc**o**mm**odate, e**mb**a**rr**a**ss**, to**m**o**rr**ow.\n- **ie / ei**: bel**ie**ve but rec**ei**ve (after c).\n- **Dropped or kept e**: arg**u**ment (argue drops the e), notic**e**able (keeps it to keep the c soft).\n\nSay the word slowly in syllables, notice the tricky part, and use a memory trick: there is *a rat* in sep**a**r**a**te.",
  gen(r, level, p = {}) {
    const [lo, hi] = p.t || [1, 8];
    const it = r.pick(levelPool(SPELL.filter((x) => x.t >= lo && x.t <= hi), level));
    const tip = SPELL_TIPS[it.w] || `Break it into syllables and look closely at the tricky letters in *${it.w}*.`;
    if (level >= 4) {
      const bad = r.pick(it.bad);
      return {
        q: `This word is misspelled: **${bad}**\n\nType the correct spelling.`, a: textAns(it.w), keypad: "text", data: { key: it.key, mode: "fix", bad },
        hints: ["Say the word slowly, one syllable at a time.", `Tip: ${tip}`],
        steps: [`*${bad}* is a common misspelling.`, tip, `Correct spelling: **${it.w}**.`],
      };
    }
    const fakes = it.bad.slice();
    if (level >= 2 && fakes.length < 3) {
      const extra = it.w.length > 5 ? it.w.slice(0, 2) + it.w.slice(3) : it.w + it.w.slice(-1);
      if (!fakes.includes(extra) && extra !== it.w) fakes.push(extra);
    }
    return mcq(r, {
      q: "Which word is spelled correctly?", correct: it.w, wrongs: fakes, n: level >= 2 ? 4 : 3, data: { key: it.key, mode: "pick" },
      hints: ["Look at double letters and at ie/ei.", `Tip: ${tip}`],
      steps: [tip, `The correct spelling is **${it.w}**; the others are common misspellings.`],
    });
  },
};

/* ===================================================== PARTS OF SPEECH */
const POSW = {
  adjective: ["curious", "tiny", "silver", "noisy", "patient", "ancient", "clever", "muddy", "brave", "gentle", "restless", "shiny"],
  noun: ["fox", "sailor", "robot", "gardener", "pony", "inventor", "kitten", "drummer", "pilot", "beetle", "bridge", "meadow", "fence",
    "tunnel", "river", "garden", "stage", "hallway"],
  verb: ["raced", "wandered", "tumbled", "climbed", "hurried", "stumbled", "drifted", "marched", "crept", "dashed", "waited", "rested"],
  adverb: ["quickly", "quietly", "carefully", "eagerly", "slowly", "proudly", "nervously", "happily", "patiently", "silently"],
  preposition: ["across", "under", "beside", "through", "toward", "behind", "over", "along"],
  pronoun: ["she", "he", "they", "we"],
  conjunction: ["and", "but", "so", "yet"],
  interjection: ["Wow", "Oh", "Hey", "Yikes", "Hooray"],
};
const POS_CREATURE = POSW.noun.slice(0, 10), POS_PLACE = POSW.noun.slice(10);
const POS_DEF = {
  noun: "names a person, place, thing or idea", verb: "shows an action or state of being", adjective: "describes a noun or pronoun",
  adverb: "describes a verb, adjective or other adverb (how, when, where, how much)", pronoun: "takes the place of a noun",
  preposition: "links a noun to the rest of the sentence, showing position, direction or time", conjunction: "joins words, phrases or clauses",
  interjection: "expresses sudden feeling and stands apart from the sentence",
};
// Words that change part of speech with their job. [sentence with **word**, word, tag]
const POS_TRICKY = [
  ["The scouts will **light** the lanterns at dusk.", "light", "verb"], ["She packed a **light** jacket for the trip.", "light", "adjective"],
  ["Please switch off the **light** when you leave.", "light", "noun"], ["We waited **outside** for the bus.", "outside", "adverb"],
  ["A bench stands **outside** the library.", "outside", "preposition"], ["Brush your teeth **before** you go to bed.", "before", "conjunction"],
  ["We arrived **before** noon.", "before", "preposition"], ["I have seen that film **before**.", "before", "adverb"],
  ["**Well**, I suppose we could try again.", "Well", "interjection"], ["The cello was played **well**.", "well", "adverb"],
  ["The villagers drew water from the **well**.", "well", "noun"], ["The runners will **round** the final corner soon.", "round", "verb"],
  ["He set the **round** table for six.", "round", "adjective"], ["Our sculpture won the first **round** of judging.", "round", "noun"],
  ["The **fast** train skips the small stations.", "fast", "adjective"], ["The river runs **fast** after a storm.", "fast", "adverb"],
  ["**That** is the house where I grew up.", "That", "pronoun"], ["I'll help you, **but** I need to finish lunch first.", "but", "conjunction"],
  ["Everyone **but** Kofi stayed for the encore.", "but", "preposition"], ["Plant the seeds **after** the frost ends.", "after", "conjunction"],
].map(([s, w, tag], i) => ({ key: i, s, w, tag }));

G["eu.partsOfSpeech"] = {
  lesson: "Every word in a sentence has a job. The eight traditional **parts of speech** are:\n\n**noun** (person, place, thing, idea), **pronoun** (stands in for a noun), **verb** (action or state), **adjective** (describes a noun), **adverb** (describes a verb, adjective or adverb; often ends in *-ly*), **preposition** (shows position, direction or time: *under*, *across*, *before*), **conjunction** (joins: *and*, *but*, *because*), **interjection** (a burst of feeling: *Wow!*).\n\nThe same word can do different jobs. In *Turn on the light* the word *light* is a noun, but in *a light jacket* it is an adjective. Always ask what the word is doing **in this sentence**.",
  gen(r, level) {
    if (level >= 5 && r.chance(0.6)) {
      const it = r.pick(POS_TRICKY);
      const all = Object.keys(POS_DEF);
      return mcq(r, {
        q: `What part of speech is the bold word?\n\n> ${it.s}`, correct: it.tag, wrongs: r.shuffle(all.filter((x) => x !== it.tag)), n: 5,
        data: { tricky: it.key },
        hints: ["Ask what job the word does in THIS sentence, not what it usually is.", "Does it name, act, describe a noun, describe an action, link a noun, or join clauses?"],
        steps: [`Here *${it.w}* ${POS_DEF[it.tag]}.`, `So it is a **${it.tag}**.`],
      });
    }
    const p = (k) => r.pick(POSW[k]);
    let tokens;
    if (level <= 3 || r.chance(0.3)) {
      tokens = [["The", null], [p("adjective"), "adjective"], [r.pick(POS_CREATURE), "noun"], [p("verb"), "verb"], [p("adverb"), "adverb"], [p("preposition"), "preposition"], ["the", null], [r.pick(POS_PLACE), "noun"]];
    } else {
      const [v1, v2] = r.sample(POSW.verb, 2), [p1, p2] = r.sample(POSW.pronoun, 2);
      tokens = [[p("interjection"), "interjection"], [",", null], [p1, "pronoun"], [v1, "verb"], [p("preposition"), "preposition"], ["the", null], [r.pick(POS_PLACE), "noun"], [",", null], [p("conjunction"), "conjunction"], [p2, "pronoun"], [v2, "verb"], [p("adverb"), "adverb"]];
    }
    const allowed = L(level, [["noun", "verb", "adjective"], ["noun", "verb", "adjective", "adverb"], ["noun", "verb", "adjective", "adverb", "preposition"], Object.keys(POS_DEF), ["pronoun", "conjunction", "interjection", "preposition", "adverb"]]);
    let cand = tokens.map((t, i) => i).filter((i) => tokens[i][1] && allowed.includes(tokens[i][1]));
    if (!cand.length) cand = tokens.map((t, i) => i).filter((i) => tokens[i][1]);
    const ti = r.pick(cand);
    const tag = tokens[ti][1];
    const text = tokens.map((t, i) => (i === ti ? `**${t[0]}**` : t[0])).join(" ").replace(/ ,/g, ",") + ".";
    const labels = level <= 1 ? ["noun", "verb", "adjective"] : Object.keys(POS_DEF);
    return mcq(r, {
      q: `What part of speech is the bold word?\n\n> ${text}`, correct: tag, wrongs: r.shuffle(labels.filter((x) => x !== tag)), n: nCh(level),
      data: { tokens, ti },
      hints: ["Find the job the word does in the sentence.", "Ask: does it name something, show action, describe a noun, describe how/where/when, show position, join, or exclaim?"],
      steps: [`*${tokens[ti][0]}* ${POS_DEF[tag]}.`, `So it is a **${tag}**.`],
    });
  },
};

/* ===================================================== VERBALS */
const GERUNDS = ["swimming", "sketching", "baking", "juggling", "gardening", "skateboarding", "knitting", "hiking", "drumming", "sailing", "birdwatching", "painting"];
const PARTICIPLES = [["barking", "dog"], ["crumbling", "wall"], ["flickering", "candle"], ["rushing", "river"], ["sleeping", "baby"], ["whistling", "kettle"],
  ["broken", "vase"], ["frozen", "pond"], ["polished", "trophy"], ["stolen", "bicycle"], ["fallen", "oak"], ["painted", "fence"]];
const INFINS = ["travel", "paint", "sing", "explore", "volunteer", "compete", "write", "build", "sail", "cook"];
const VB_LABEL = { gerund: "gerund", participle: "participle", infinitive: "infinitive", verb: "not a verbal: it is part of the main verb", prep: "not a verbal: it begins a prepositional phrase" };
const VB_WHY = {
  gerund: "A **gerund** is an *-ing* verb form used as a noun (it can be a subject or object).",
  participle: "A **participle** is a verb form (often *-ing* or *-ed*/*-en*) used as an adjective to describe a noun.",
  infinitive: "An **infinitive** is *to* + the base form of a verb (to sing, to build).",
  verb: "With a helping verb (*is*, *was*, *has been*), the *-ing* word is part of the main verb phrase, so it is not a verbal.",
  prep: "*To* followed by a noun (not a verb) is a preposition, so this is a prepositional phrase, not an infinitive.",
};
G["eu.verbals"] = {
  lesson: "A **verbal** is a word formed from a verb that does a different job in the sentence.\n\n- **Gerund**: *-ing* form used as a noun. *Swimming is my favourite sport.*\n- **Participle**: verb form used as an adjective. *The barking dog woke us. The broken vase sat in pieces.*\n- **Infinitive**: *to* + verb, used as a noun, adjective or adverb. *I hope to travel.*\n\nCareful: *She is swimming* is not a verbal, because *is swimming* is the main verb. And *to the park* is a prepositional phrase, because *park* is not a verb.",
  gen(r, level) {
    const forms = L(level, [["gerund", "infinitive"], ["gerund", "participle", "infinitive"], ["gerund", "participle", "infinitive"], ["gerund", "participle", "infinitive", "verb"], ["gerund", "participle", "infinitive", "verb", "prep"]]);
    const form = r.pick(forms);
    const N = r.pick(NAMES), tpl = r.int(0, 2);
    let s, word, key;
    if (form === "gerund") {
      word = r.pick(GERUNDS); key = word;
      s = [`**${cap(word)}** is ${N}'s favourite way to spend a Saturday.`, `${N} enjoys **${word}** after school.`, `${N} has always been good at **${word}**.`][tpl];
    } else if (form === "participle") {
      const [pa, nn] = r.pick(PARTICIPLES); word = pa; key = pa;
      s = [`Everyone stopped to look at the **${pa}** ${nn}.`, `The **${pa}** ${nn} caught ${N}'s attention.`, `${N} took a photo of the **${pa}** ${nn}.`][tpl];
    } else if (form === "infinitive") {
      const v = r.pick(INFINS); word = "to " + v; key = v;
      s = [`${N} hopes **to ${v}** next summer.`, `**To ${v}** well takes years of practice.`, `${N}'s plan is **to ${v}** before graduation.`][tpl];
    } else if (form === "verb") {
      word = r.pick(GERUNDS); key = word;
      s = [`${N} is **${word}** right now.`, `${N} was **${word}** when the phone rang.`, `${N} has been **${word}** all morning.`][tpl];
    } else {
      const place = r.pick(["library", "harbour", "museum", "bakery", "station", "market"]); word = "to the " + place; key = place;
      s = [`${N} walked **to the ${place}** after lunch.`, `The bus goes **to the ${place}** every hour.`, `${N} gave directions **to the ${place}**.`][tpl];
    }
    const labelSet = level >= 4 ? forms : ["gerund", "participle", "infinitive"];
    return mcq(r, {
      q: `What is the bold word or phrase?\n\n> ${s}`, correct: VB_LABEL[form], wrongs: labelSet.filter((f) => f !== form).map((f) => VB_LABEL[f]), n: labelSet.length,
      data: { form, key, tpl, name: N },
      hints: ["Is the bold part acting as a noun, an adjective, or something else?", "Check for a helping verb (is, was) right before an -ing word, and check whether *to* is followed by a verb or a noun."],
      steps: [VB_WHY[form], `So *${word}* here is: **${VB_LABEL[form]}**.`],
    });
  },
};

/* ===================================================== CLAUSES & SENTENCE TYPES */
// Related clause triples: a, b, c, coordinating conjunction for a+b, subordinator for a->b, conjunctive adverb
const TRIPLES = [
  ["the storm knocked out the power", "we ate dinner by candlelight", "Dad told ghost stories", "so", "because", "as a result"],
  ["the bus broke down", "we were late for school", "the principal excused us", "so", "because", "consequently"],
  ["Leo studied every night", "he still found the test difficult", "he passed with a B", "but", "although", "however"],
  ["the river flooded the road", "drivers took a long detour", "many arrived after dark", "so", "because", "therefore"],
  ["Priya practised the violin daily", "her teacher noticed the improvement", "she earned a solo in the concert", "so", "because", "as a result"],
  ["the bakery did not open until six", "a line had already formed by five", "the croissants sold out in minutes", "but", "although", "nevertheless"],
  ["the snow kept falling", "the school closed early", "students raced home with their sleds", "so", "because", "as a result"],
  ["Felix lost the first game", "he won the next three", "he took home the trophy", "but", "although", "however"],
  ["the printer jammed again", "Ines copied the notes by hand", "her hand ached by the end", "so", "because", "therefore"],
  ["the museum opened a new wing", "visitors crowded the halls", "the guards added extra tours", "so", "because", "consequently"],
  ["the puppy chewed the slipper", "Grandpa laughed about it", "he bought a chew toy the next day", "but", "although", "nevertheless"],
  ["the fog lifted", "the hikers could see the summit", "they started the final climb", "so", "after", "as a result"],
  ["the recipe called for three eggs", "we had only two", "Omar borrowed one from a neighbour", "but", "although", "however"],
  ["the wind was fierce", "the sailboats stayed in the harbour", "the sailors repaired their nets", "so", "because", "therefore"],
  ["the library extended its hours", "more students studied there at night", "the café next door stayed open later", "so", "because", "consequently"],
  ["Amara trained for months", "she finished the marathon", "her family cheered at the finish line", "and", "because", "as a result"],
  ["the tickets were expensive", "the concert sold out", "fans waited outside for hours", "but", "although", "however"],
  ["the paint was still wet", "we hung a warning sign", "nobody touched the door", "so", "because", "therefore"],
].map(([a, b, c, conj, sub, adv], i) => ({ key: i, a, b, c, conj, sub, adv }));
const CORES = TRIPLES.flatMap((t) => [t.a, t.b]);
const SUBORD = ["because", "although", "when", "if", "since", "unless", "while", "after", "before", "until", "whenever", "even though", "as soon as"];
const RELCL = ["who lives next door", "which was built in 1890", "that we saw yesterday", "whose dog barks all night", "who won the spelling bee", "which smelled of cinnamon", "that nobody could open"];
const PHRASES = ["after the long storm", "before breakfast", "during the concert", "with a heavy sigh", "running down the hall", "to win the trophy", "under the old bridge", "since last winter", "until midnight"];
const capFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);

G["eu.clauses"] = {
  lesson: "A **clause** is a group of words with a subject and a verb.\n\n- An **independent clause** can stand alone as a sentence: *the fog lifted*.\n- A **dependent (subordinate) clause** has a subject and verb but cannot stand alone. It begins with a word like *because, although, when, if, since, unless, while, after, before, until* or a relative pronoun (*who, which, that, whose*): *after the fog lifted*.\n\nA **phrase** has no subject-verb pair at all: *after the long storm*, *running down the hall*. Watch out: *after* starts a clause in *after the fog lifted* but a phrase in *after the storm*.",
  gen(r, level) {
    const mk = (type) => {
      if (type === "ind") { const c = r.pick(CORES); return { label: c, key: `ind|${c}`, ok: false }; }
      if (type === "dep") { const c = r.pick(CORES), s = r.pick(SUBORD); return { label: `${s} ${c}`, key: `dep|${s}|${c}`, ok: true }; }
      if (type === "rel") { const c = r.pick(RELCL); return { label: c, key: `rel|${c}`, ok: true }; }
      const c = r.pick(PHRASES); return { label: c, key: `phr|${c}`, ok: false };
    };
    if (level <= 2) {
      const types = level === 1 ? ["ind", "dep"] : ["ind", "dep", "phr"];
      const t = r.pick(types), it = mk(t);
      const lab = { ind: "independent clause", dep: "dependent clause", phr: "phrase (not a clause)" };
      return mcq(r, {
        q: `What is this group of words?\n\n> ${it.label}`, correct: lab[t], wrongs: types.filter((x) => x !== t).map((x) => lab[x]), n: types.length,
        data: { key: it.key },
        hints: ["Find a subject and a verb. If there are none, it is a phrase.", "If it has a subject and verb, does it start with a word like *because*, *when* or *although*?"],
        steps: [t === "ind" ? "It has a subject and verb and expresses a complete thought." : t === "dep" ? `It has a subject and verb, but the opening word makes it depend on another clause.` : "It has no subject-verb pair.", `So it is a **${lab[t]}**.`],
      });
    }
    const types = L(level, [[], [], ["ind", "dep", "dep", "ind"], ["ind", "dep", "rel", "ind", "dep"], ["ind", "dep", "rel", "phr", "phr", "dep"]]);
    const items = [];
    const seen = new Set();
    for (const t of types) { for (let k = 0; k < 20; k++) { const it = mk(t); if (!seen.has(it.label)) { seen.add(it.label); items.push(it); break; } } }
    return multiQ(r, {
      q: "Select **all** the dependent clauses.", items,
      hints: ["A dependent clause has a subject and a verb but begins with a subordinating word or a relative pronoun.", "Groups with no subject and verb are phrases, not clauses. Groups that make sense alone are independent clauses."],
      steps: [`Dependent clauses: ${items.filter((x) => x.ok).map((x) => `*${x.label}*`).join(", ")}.`, "The others are independent clauses or phrases."],
    });
  },
};

const ST_LABEL = { simple: "simple", compound: "compound", complex: "complex", cc: "compound-complex" };
function buildSentence(tr, kind, form) {
  const A = capFirst(tr.a);
  if (kind === "simple") return form ? `During the long afternoon, ${tr.a}.` : `${A}.`;
  if (kind === "compound") return form ? `${A}; ${tr.b}.` : `${A}, ${tr.conj} ${tr.b}.`;
  if (kind === "complex") return form ? `${capFirst(tr.b)} ${tr.sub} ${tr.a}.` : `${capFirst(tr.sub)} ${tr.a}, ${tr.b}.`;
  return `${capFirst(tr.sub)} ${tr.a}, ${tr.b}, and ${tr.c}.`;
}
G["eu.sentenceTypes"] = {
  lesson: "Sentences are classified by their clauses.\n\n- **Simple**: one independent clause. *The fog lifted.*\n- **Compound**: two or more independent clauses joined by a comma + *for, and, nor, but, or, yet, so* (FANBOYS) or by a semicolon. *The fog lifted, so we started climbing.*\n- **Complex**: one independent clause + at least one dependent clause. *After the fog lifted, we could see the summit.*\n- **Compound-complex**: two or more independent clauses + at least one dependent clause. *After the fog lifted, we saw the summit, and we started climbing.*\n\nCount the clauses: how many could stand alone, and how many begin with a subordinating word?",
  gen(r, level) {
    const kinds = L(level, [["simple", "compound"], ["simple", "compound", "complex"], ["simple", "compound", "complex", "cc"], ["simple", "compound", "complex", "cc"], ["compound", "complex", "cc", "simple"]]);
    const kind = r.pick(kinds);
    const tr = r.pick(TRIPLES);
    const form = level >= 4 && kind !== "cc" ? r.int(0, 1) : 0;
    const s = buildSentence(tr, kind, form);
    const nInd = { simple: 1, compound: 2, complex: 1, cc: 2 }[kind], nDep = { simple: 0, compound: 0, complex: 1, cc: 1 }[kind];
    const pool = level <= 1 ? ["simple", "compound"] : level === 2 ? ["simple", "compound", "complex"] : Object.keys(ST_LABEL);
    return mcq(r, {
      q: `What type of sentence is this?\n\n> ${s}`, correct: ST_LABEL[kind], wrongs: pool.filter((x) => x !== kind).map((x) => ST_LABEL[x]), n: pool.length,
      data: { tr: tr.key, kind, form },
      hints: ["Count the independent clauses (they could stand alone).", "Now look for a dependent clause starting with a word like *because*, *although* or *after*."],
      steps: [`Independent clauses: ${nInd}. Dependent clauses: ${nDep}.`, kind === "simple" && form ? "*During the long afternoon* is a phrase, not a clause." : `This pattern makes a **${ST_LABEL[kind]}** sentence.`, `Answer: **${ST_LABEL[kind]}**.`],
    });
  },
};

/* ===================================================== RUN-ONS, SPLICES, FRAGMENTS */
const RO_LABEL = { fused: "run-on (fused) sentence", splice: "comma splice", frag: "fragment", ok: "complete, correctly punctuated sentence" };
function roBuild(tr, form) {
  const A = capFirst(tr.a);
  return {
    fused: `${A} ${tr.b}.`, splice: `${A}, ${tr.b}.`, frag: `${capFirst(tr.sub)} ${tr.a}.`, advSplice: `${A}, ${tr.adv}, ${tr.b}.`,
    semi: `${A}; ${tr.b}.`, conj: `${A}, ${tr.conj} ${tr.b}.`, sub: `${capFirst(tr.sub)} ${tr.a}, ${tr.b}.`, period: `${A}. ${capFirst(tr.b)}.`, advSemi: `${A}; ${tr.adv}, ${tr.b}.`,
  }[form];
}
const RO_OK = ["semi", "conj", "sub", "period", "advSemi"];
G["eu.runOns"] = {
  lesson: "Three common sentence errors:\n\n- **Fragment**: a piece of a sentence punctuated as if complete. *Because the bus broke down.* (Because what?)\n- **Run-on (fused sentence)**: two independent clauses jammed together with no punctuation. *The bus broke down we were late.*\n- **Comma splice**: two independent clauses joined by only a comma. *The bus broke down, we were late.*\n\nFixes for run-ons and splices: use a period, a semicolon, a comma + FANBOYS (*and, but, so*...), or make one clause dependent (*Because the bus broke down, we were late.*). Note that *however* and *therefore* are not conjunctions: *The bus broke down; therefore, we were late.*",
  gen(r, level) {
    const tr = r.pick(TRIPLES);
    if (level >= 4) {
      const bad = r.pick(["fused", "splice"]);
      const good = r.pick(level >= 5 ? RO_OK : ["semi", "conj", "sub", "period"]);
      const wrongForms = ["fused", "splice", "advSplice", "frag"].filter((f) => f !== bad);
      return mcq(r, {
        q: `This sentence is a ${RO_LABEL[bad]}:\n\n> ${roBuild(tr, bad)}\n\nWhich revision fixes it correctly?`,
        correct: roBuild(tr, good), wrongs: wrongForms.map((f) => roBuild(tr, f)), n: nCh(level), data: { tr: tr.key, mode: "fix", bad, good, wrongForms },
        hints: ["Each fix must keep two complete thoughts properly separated or properly joined.", "A comma alone cannot join two sentences, even with *however* or *therefore* after it."],
        steps: [`The correct revision is: ${roBuild(tr, good)}`, "Joining two independent clauses needs a period, a semicolon, a comma plus a coordinating conjunction, or a subordinating word.", "The other options are still run-ons, comma splices or fragments."],
      });
    }
    const forms = level === 1 ? ["fused", "frag", "ok"] : ["fused", "splice", "frag", "ok"];
    const f = r.pick(forms);
    const okForm = r.pick(["semi", "conj", "sub"]);
    const s = roBuild(tr, f === "ok" ? okForm : f);
    return mcq(r, {
      q: `Which best describes this?\n\n> ${s}`, correct: RO_LABEL[f], wrongs: forms.filter((x) => x !== f).map((x) => RO_LABEL[x]), n: forms.length,
      data: { tr: tr.key, mode: "id", form: f, okForm: f === "ok" ? okForm : null },
      hints: ["Count the complete thoughts (independent clauses).", "If there are two, check what joins them: nothing, a comma alone, or proper punctuation?"],
      steps: [{ fused: "Two independent clauses run together with no punctuation.", splice: "Two independent clauses are joined by only a comma.", frag: `It begins with *${tr.sub}*, so it is only a dependent clause and cannot stand alone.`, ok: "The clauses are joined correctly." }[f], `So it is a **${RO_LABEL[f]}**.`],
    });
  },
};

/* ===================================================== ACTIVE & PASSIVE VOICE */
const VOICE_VERBS = [
  ["slice", "sliced", "sliced", ["the chef", "Grandpa"], ["the bread", "the melon"]],
  ["repair", "repaired", "repaired", ["the mechanic", "my aunt"], ["the bicycle", "the roof"]],
  ["write", "wrote", "written", ["the author", "the student council"], ["the letter", "the report"]],
  ["paint", "painted", "painted", ["the artist", "the volunteers"], ["the mural", "the fence"]],
  ["choose", "chose", "chosen", ["the judges", "the committee"], ["the winner", "the theme"]],
  ["build", "built", "built", ["the carpenters", "the scouts"], ["the stage", "the shed"]],
  ["deliver", "delivered", "delivered", ["the courier", "the mail carrier"], ["the package", "the parcel"]],
  ["plant", "planted", "planted", ["the gardener", "the class"], ["the oak tree", "the rosebush"]],
  ["cancel", "cancelled", "cancelled", ["the coach", "the principal"], ["the practice", "the field trip"]],
  ["discover", "discovered", "discovered", ["the scientist", "the divers"], ["the shipwreck", "the fossil"]],
  ["bake", "baked", "baked", ["Rosa", "the baker"], ["the pie", "the cake"]],
  ["compose", "composed", "composed", ["the musician", "the band"], ["the song", "the anthem"]],
  ["steal", "stole", "stolen", ["a raccoon", "the thief"], ["the sandwich", "the necklace"]],
  ["find", "found", "found", ["the dog", "a hiker"], ["the lost key", "the wallet"]],
].map(([b, p, pp, ag, ob], i) => ({ key: i, b, p, pp, ag, ob }));
function voiceS(v, ag, ob, voice, tense, agentless) {
  if (voice === "active") return tense === "future" ? `${capFirst(ag)} will ${v.b} ${ob}.` : `${capFirst(ag)} ${v.p} ${ob}.`;
  const by = agentless ? "" : ` by ${ag}`;
  return tense === "future" ? `${capFirst(ob)} will be ${v.pp}${by}.` : `${capFirst(ob)} was ${v.pp}${by}.`;
}
G["eu.voice"] = {
  lesson: "In the **active voice**, the subject does the action: *The chef sliced the bread.*\n\nIn the **passive voice**, the subject receives the action. Passive verbs use a form of *be* + past participle, and the doer (if named) appears after *by*: *The bread was sliced by the chef.* Sometimes the doer is left out entirely: *The bread was sliced.*\n\nActive voice is usually clearer and more direct. Passive voice is useful when the doer is unknown or unimportant (*The window was broken overnight*).\n\nTest: can you add \"by zombies\" after the verb? *The bread was sliced (by zombies).* If yes, it is passive.",
  gen(r, level) {
    const v = r.pick(VOICE_VERBS), ag = r.pick(v.ag), ob = r.pick(v.ob);
    const tense = level >= 2 && r.chance(0.4) ? "future" : "past";
    const base = { v: v.key, ag, ob, tense };
    const modes = L(level, [["id"], ["id"], ["toActive", "id"], ["toActive", "toPassive"], ["toPassive", "which", "toActive"]]);
    const mode = r.pick(modes);
    if (mode === "id") {
      const voice = r.pick(["active", "passive"]), agentless = voice === "passive" && level >= 2 && r.chance(0.4);
      return mcq(r, {
        q: `Is this sentence in the active or passive voice?\n\n> ${voiceS(v, ag, ob, voice, tense, agentless)}`,
        correct: `${voice} voice`, wrongs: [`${voice === "active" ? "passive" : "active"} voice`], n: 2, data: { ...base, mode, voice, agentless },
        hints: ["Who or what is the subject? Is the subject doing the action or receiving it?", "Look for a form of *be* + a past participle (was sliced, will be built)."],
        steps: [voice === "active" ? `The subject (*${ag}*) performs the action.` : `The subject (*${ob}*) receives the action, and the verb uses *be* + past participle (*${v.pp}*).`, `So the sentence is in the **${voice} voice**.`],
      });
    }
    if (mode === "which") {
      const others = r.sample(VOICE_VERBS.filter((x) => x.key !== v.key), 3);
      const pass = voiceS(v, ag, ob, "passive", "past", false);
      const wrongs = [voiceS(others[0], others[0].ag[0], others[0].ob[0], "active", "past"), voiceS(others[1], others[1].ag[1], others[1].ob[1], "active", "future"), `${capFirst(others[2].ob[0])} was there all along.`];
      return mcq(r, {
        q: "Which sentence is in the **passive** voice?", correct: pass, wrongs, n: 4, data: { ...base, tense: "past", mode, others: others.map((o) => o.key) },
        hints: ["Passive verbs combine a form of *be* with a past participle.", "*Was* followed only by a place or description is a linking verb, not passive."],
        steps: [`In "${pass}" the subject receives the action of *${v.pp}*.`, "The other sentences have subjects that act, or use *was* as a linking verb.", `Answer: **${pass}**`],
      });
    }
    const toActive = mode === "toActive";
    const shown = voiceS(v, ag, ob, toActive ? "passive" : "active", tense, false);
    const correct = voiceS(v, ag, ob, toActive ? "active" : "passive", tense, false);
    const other = tense === "future" ? "past" : "future";
    const wrongs = toActive
      ? [voiceS(v, ob, ag, "active", tense), voiceS(v, ag, ob, "active", other), voiceS(v, ob, ag, "passive", tense, false)]
      : [voiceS(v, ob, ag, "passive", tense, false), voiceS(v, ag, ob, "passive", other, false), voiceS(v, ob, ag, "active", tense)];
    return mcq(r, {
      q: `Rewrite the sentence in the **${toActive ? "active" : "passive"}** voice without changing its meaning or tense.\n\n> ${shown}`,
      correct, wrongs, n: nCh(level), data: { ...base, mode },
      hints: [`Find who does the action: *${ag}*.`, toActive ? "Make the doer the subject, and keep the same tense." : "Make the receiver the subject and use a form of *be* + past participle, keeping the same tense."],
      steps: [`The doer is *${ag}* and the receiver is *${ob}*.`, `${toActive ? "Active" : "Passive"} version, same tense: **${correct}**`, "Other options swap the doer and receiver or change the tense."],
    });
  },
};

/* ===================================================== VERB MOODS */
const MOODS = [
  ["indicative", "The library closes at eight on weekdays.", 1], ["indicative", "Our cat sleeps on the windowsill every afternoon.", 1],
  ["indicative", "The comet will be visible next Tuesday.", 2], ["indicative", "Hugo forgot his lines during the first rehearsal.", 2],
  ["imperative", "Hand me the blue folder, please.", 1], ["imperative", "Turn left at the old mill.", 1], ["imperative", "Never leave a campfire unattended.", 2],
  ["imperative", "Please close the gate behind you.", 2], ["interrogative", "Did you remember to feed the fish?", 1],
  ["interrogative", "Where did the hikers set up camp?", 1], ["interrogative", "How long will the paint take to dry?", 2],
  ["interrogative", "Has anyone seen my reading glasses?", 2], ["conditional", "I would help you, but my hands are full.", 3],
  ["conditional", "With a faster computer, she could finish the edit tonight.", 3], ["conditional", "Given more time, the team would build a taller tower.", 4],
  ["conditional", "A bigger tent might keep everyone dry.", 4], ["subjunctive", "I wish I were taller.", 3],
  ["subjunctive", "The coach insists that every player arrive on time.", 3], ["subjunctive", "It is essential that she submit the form today.", 4],
  ["subjunctive", "The doctor recommended that he rest for a week.", 4], ["subjunctive", "She acts as if she were the owner of the shop.", 5],
  ["subjunctive", "The rules require that each team be registered by Friday.", 5], ["conditional", "In a quieter room, the students would concentrate better.", 5],
  ["imperative", "Let the dough rise for an hour before baking.", 5],
].map(([a, ex, t], i) => ({ key: i, a, ex, t }));
const MOOD_DEF = {
  indicative: "states a fact or opinion: it simply tells", imperative: "gives a command or request (the subject *you* is understood)",
  interrogative: "asks a question", conditional: "expresses what would, could or might happen under certain conditions (*would*, *could*, *might*)",
  subjunctive: "expresses a wish, a demand, or something contrary to fact (*I wish I were*, *insist that he be*)",
};

/* ===================================================== PRONOUNS */
// [sentence, answer, wrongs, why, kind, tier]
const PRONOUNS = [
  ["The dogs wagged [[blank]] tails at the mail carrier.", "their", ["its", "his"], "The antecedent *dogs* is plural, so use the plural *their*.", "agree", 1],
  ["Maria and Ana finished [[blank]] project early.", "their", ["her", "its"], "Two people joined by *and* form a plural antecedent.", "agree", 1],
  ["The old tree lost all of [[blank]] leaves in one windy night.", "its", ["their", "it's"], "*Tree* is singular and not a person, so use *its* (no apostrophe).", "agree", 1],
  ["The students handed in [[blank]] essays on time.", "their", ["his", "its"], "*Students* is plural.", "agree", 1],
  ["The geese flew south before [[blank]] pond froze.", "their", ["its", "his"], "*Geese* is the plural of *goose*.", "agree", 2],
  ["Neither the coach nor the players forgot [[blank]] water bottles.", "their", ["his", "its"], "With *neither... nor*, the pronoun agrees with the nearer antecedent, *players* (plural).", "agree", 3],
  ["Either the twins or their father will drive [[blank]] truck to the fair.", "his", ["their", "its"], "With *either... or*, agree with the nearer antecedent, *father* (singular).", "agree", 3],
  ["One of the girls left [[blank]] violin on the bus.", "her", ["their", "its"], "The subject is *one* (singular), not *girls*.", "agree", 4],
  ["The kittens and their mother curled up in [[blank]] basket.", "their", ["its", "her"], "A compound antecedent joined by *and* is plural.", "agree", 4],
  ["Between you and [[blank]], the test was easy.", "me", ["I", "myself"], "*Between* is a preposition, so it takes the object pronoun *me*.", "case", 2],
  ["[[blank]] and Jonah built the robot together.", "She", ["Her", "Herself"], "The pronoun is part of the subject. Test it alone: *She built the robot.*", "case", 2],
  ["The coach gave Rosa and [[blank]] new jerseys.", "me", ["I", "myself"], "Remove *Rosa and*: *The coach gave me new jerseys.* An object needs *me*.", "case", 2],
  ["Ravi and [[blank]] are going to the museum.", "I", ["me", "myself"], "Remove *Ravi and*: *I am going.* A subject needs *I*.", "case", 2],
  ["Please send the photos to Ines or [[blank]].", "me", ["I", "myself"], "*To* is a preposition; its object is *me*.", "case", 3],
  ["My sister is taller than [[blank]] am.", "I", ["me", "myself"], "Finish the comparison: *than I am*. *I* is the subject of *am*.", "case", 3],
  ["The prize was shared by [[blank]] and her cousin.", "her", ["she", "herself"], "*By* is a preposition, so use the object pronoun *her*.", "case", 3],
  ["[[blank]] students organized the food drive.", "We", ["Us", "Ourselves"], "Drop *students*: *We organized the food drive.*", "case", 4],
  ["The principal thanked [[blank]] volunteers for staying late.", "us", ["we", "ourselves"], "Drop *volunteers*: *The principal thanked us.*", "case", 4],
  ["I made [[blank]] a cup of tea.", "myself", ["me", "I"], "When the object is the same person as the subject, use the reflexive *myself*.", "case", 4],
  ["Nobody but [[blank]] knew the password.", "her", ["she", "herself"], "Here *but* means \"except\", a preposition, so it takes the object pronoun.", "case", 5],
  ["(Formal English) [[blank]] left this note on my desk?", "Who", ["Whom", "Whose"], "Answer with a pronoun: *He left it.* *He* is a subject, so use *who*.", "who", 5],
  ["(Formal English) To [[blank]] should I address the letter?", "whom", ["who", "whose"], "The pronoun is the object of *to*: *address it to him* → *whom*.", "who", 5],
  ["(Formal English) The singer [[blank]] won the contest is my cousin.", "who", ["whom", "which"], "The pronoun is the subject of *won*: *she won* → *who*.", "who", 5],
  ["(Formal English) The friend [[blank]] I invited could not come.", "whom", ["who", "which"], "*I invited him* → the pronoun is an object → *whom*.", "who", 6],
  ["(Formal English) [[blank]] did you see at the concert?", "Whom", ["Who", "Whose"], "*You saw him* → object → *whom*.", "who", 6],
  ["(Formal English) She is the scientist [[blank]] the committee believes will win.", "who", ["whom", "which"], "Ignore *the committee believes*: *who will win*. The pronoun is the subject of *will win*.", "who", 7],
  ["(Formal English) Give the award to [[blank]] finishes first.", "whoever", ["whomever", "whom"], "The pronoun is the subject of *finishes*, even though it follows *to*.", "who", 7],
  ["(Formal English) Invite [[blank]] you like.", "whomever", ["whoever", "who"], "*You like him* → the pronoun is the object of *like* → *whomever*.", "who", 7],
].map(([s, a, wrongs, why, kind, t], i) => ({ key: i, s, a, wrongs, why, kind, t }));
const VAGUE = [
  { q: "Which sentence has a clear pronoun reference?", a: "Leo was nervous when he talked to Omar about the broken window.", wrongs: ["When Leo talked to Omar, he was nervous.", "Leo told Omar that he had broken the window."] },
  { q: "Which sentence has a clear pronoun reference?", a: "The coach told Hugo, \"You need to rest your ankle.\"", wrongs: ["The coach told Hugo that he needed to rest.", "Hugo talked to the coach, and he said rest was needed."] },
  { q: "Which sentence avoids a vague *this* or *it*?", a: "The city raised bus fares, and this increase angered commuters.", wrongs: ["The city raised bus fares and cut routes, and this angered commuters.", "They raised bus fares, and it angered commuters."] },
  { q: "Which sentence has a clear pronoun reference?", a: "When the vase hit the shelf, the vase broke.", wrongs: ["When the vase hit the shelf, it broke.", "The vase hit the shelf, and it was broken."] },
].map((x, i) => ({ ...x, key: i }));

G["eu.pronouns"] = {
  lesson: (p = {}) => ({
    agree: "A pronoun must **agree** with its **antecedent** (the word it replaces) in number: singular with singular, plural with plural.\n\n*The dogs wagged their tails.* (dogs → their)\n*The tree lost its leaves.* (tree → its)\n\nWith *either... or* and *neither... nor*, the pronoun agrees with the **nearer** antecedent: *Neither the coach nor the players forgot their bottles.*\n\nWatch the true subject: in *One of the girls left her violin*, the antecedent is *one*, not *girls*. And every pronoun needs one clear antecedent: in *When Leo talked to Omar, he was nervous*, we cannot tell who *he* is.",
    who: "*Who* and *whoever* are **subject** pronouns (like *he*). *Whom* and *whomever* are **object** pronouns (like *him*).\n\nTest: answer the question or rewrite the clause with *he* or *him*. *Who/whom left this note?* → *He left it* → **who**. *To who/whom should I write?* → *write to him* → **whom**.\n\nIn a clause like *give it to whoever finishes first*, the pronoun is the subject of *finishes*, so it is *whoever*, even after a preposition. In casual speech many people say *who* everywhere, but formal writing keeps the difference.",
  }[p.kind] || "Pronouns change form by **case**: subject pronouns (*I, he, she, we, they, who*) do the action; object pronouns (*me, him, her, us, them, whom*) receive it or follow prepositions.\n\nWith two people, cover the other person: *Ravi and (I/me) went* → *I went*. *The coach gave Rosa and (I/me) jerseys* → *gave me*.\n\nAfter *than* or *as*, finish the sentence in your head: *taller than I (am)*.\n\nUse *-self* pronouns only when the subject acts on itself (*I made myself tea*) or for emphasis, never as a fancy *me*."),
  gen(r, level, p = {}) {
    const kind = p.kind || "all";
    if (kind === "agree" && level >= 4 && r.chance(0.4)) {
      const it = r.pick(VAGUE);
      return mcq(r, {
        q: it.q, correct: it.a, wrongs: it.wrongs, n: 3, data: { vague: it.key },
        hints: ["For each sentence, ask: could the pronoun point to more than one noun?", "A clear sentence leaves only one possible antecedent."],
        steps: [`In "${it.a}" there is only one possible meaning.`, "In the others, the pronoun could refer to two different nouns, or to a whole idea with no clear noun."],
      });
    }
    const band = PRONOUNS.filter((x) => kind === "all" || x.kind === kind);
    const it = r.pick(levelPool(band, level));
    return mcq(r, {
      q: `Choose the correct pronoun.\n\n> ${it.s}`, correct: it.a, wrongs: it.wrongs, n: 3, data: { key: it.key },
      hints: [it.kind === "agree" ? "Find the antecedent: which noun does the pronoun replace? Is it singular or plural?" : it.kind === "who" ? "Rewrite the clause using *he* or *him*." : "Cover any other person in the sentence and try each pronoun alone.", it.why.split(".")[0] + "."],
      steps: [it.why, `Correct: ${it.s.replace("[[blank]]", it.a).replace("(Formal English) ", "")}`],
    });
  },
};

/* ===================================================== SUBJECT-VERB AGREEMENT */
const SVA = {
  heads: [["box", "boxes"], ["basket", "baskets"], ["stack", "stacks"], ["jar", "jars"], ["bag", "bags"], ["crate", "crates"]],
  mods: [["old letter", "old letters"], ["seashell", "seashells"], ["coin", "coins"], ["paintbrush", "paintbrushes"], ["map", "maps"], ["marble", "marbles"]],
  thingPred: [[["is", "are"], "sitting by the door"], [["was", "were"], "found in the attic"], [["has", "have"], "been moved to the garage"], [["needs", "need"], "a new label"], [["seems", "seem"], "surprisingly heavy"]],
  people: [["the coach", "the players"], ["the principal", "the teachers"], ["my brother", "my cousins"], ["the pilot", "the passengers"], ["the manager", "the cashiers"], ["the captain", "the sailors"]],
  peoplePl: ["students", "musicians", "players", "volunteers", "campers", "dancers"],
  peoplePred: [[["is", "are"], "ready for the trip"], [["was", "were"], "aware of the change"], [["has", "have"], "seen the new schedule"], [["wants", "want"], "to leave early"]],
  indefS: ["Each", "Every one", "Either", "Neither", "One"], indefP: ["Both", "Several", "Many", "Few"],
  everyone: ["Everyone", "Somebody", "Nobody", "Each person"],
  there: [["backpack", "backpacks"], ["puddle", "puddles"], ["ladder", "ladders"], ["painting", "paintings"], ["umbrella", "umbrellas"]],
  nums: ["two", "three", "several", "four"],
  singPl: ["The news", "Mathematics", "Physics", "Measles", "A pair of scissors", "These scissors"],
  amounts: ["Ten dollars", "Five miles", "Two hours", "Three weeks"],
};
const SVA_HINT = {
  prep: "The subject is the noun before *of*.", and: "Two subjects joined by *and* make a plural subject.", nor: "With *or* or *nor*, the verb agrees with the subject closer to it.",
  indef: "Some indefinite pronouns are always singular, others always plural.", everyone: "*Everyone*, *somebody* and *nobody* are singular.",
  there: "After *there*, the real subject comes after the verb.", number: "*The number* is singular; *a number of* means \"many\" and is plural.",
  singpl: "Some nouns end in -s but name one thing. A *pair* is one pair.", amount: "An amount of money, time or distance treated as one total is singular.",
};
G["eu.sva"] = {
  lesson: "A verb must **agree** with its subject: singular subject → singular verb (*the box is*), plural subject → plural verb (*the boxes are*).\n\nTricky cases:\n- Ignore phrases between subject and verb: *The box **of old letters** is heavy.* (box is)\n- *Either/or*, *neither/nor*: agree with the **nearer** subject.\n- *Each, every one, either, neither, one, everyone, somebody, nobody* are singular; *both, several, many, few* are plural.\n- In *there is/are* sentences, the subject comes **after** the verb.\n- *The number of* is singular; *a number of* is plural.\n- Some nouns ending in *-s* are singular (*news, mathematics, measles*), and amounts treated as one sum are singular (*Ten dollars is too much*).",
  gen(r, level) {
    const pats = L(level, [["prep", "and"], ["prep", "there", "and"], ["nor", "indef", "there", "prep"], ["nor", "indef", "number", "everyone"], ["number", "singpl", "amount", "nor", "indef"]]);
    const pat = r.pick(pats);
    let s, pair, plural, data = { p: pat };
    if (pat === "prep") {
      const hPl = r.chance(0.5), h = r.pick(SVA.heads), m = r.pick(SVA.mods), pr = r.pick(SVA.thingPred);
      s = `The ${h[hPl ? 1 : 0]} of ${m[hPl ? 0 : 1]} [[blank]] ${pr[1]}.`; pair = pr[0]; plural = hPl; data = { ...data, head: h[hPl ? 1 : 0] };
    } else if (pat === "and") {
      const [a, b] = r.sample(SVA.people.map((x) => x[0]), 2), pr = r.pick(SVA.peoplePred);
      s = `${capFirst(a)} and ${b} [[blank]] ${pr[1]}.`; pair = pr[0]; plural = true;
    } else if (pat === "nor") {
      const pp = r.pick(SVA.people), nearPl = r.chance(0.5), pr = r.pick(SVA.peoplePred), w = r.pick(["Neither|nor", "Either|or"]).split("|");
      const first = nearPl ? pp[0] : pp[1], second = nearPl ? pp[1] : pp[0];
      s = `${w[0]} ${first} ${w[1]} ${second} [[blank]] ${pr[1]}.`; pair = pr[0]; plural = nearPl; data = { ...data, near: second };
    } else if (pat === "indef") {
      const pl = r.chance(0.5), pron = r.pick(pl ? SVA.indefP : SVA.indefS), pr = r.pick(SVA.peoplePred);
      s = `${pron} of the ${r.pick(SVA.peoplePl)} [[blank]] ${pr[1]}.`; pair = pr[0]; plural = pl; data = { ...data, pron };
    } else if (pat === "everyone") {
      const pron = r.pick(SVA.everyone), pr = r.pick(SVA.peoplePred);
      s = `${pron} in the ${r.pick(["bands", "clubs", "choirs", "teams"])} [[blank]] ${pr[1]}.`; pair = pr[0]; plural = false; data = { ...data, pron };
    } else if (pat === "there") {
      const n = r.pick(SVA.there), pl = r.chance(0.5), num = r.pick(SVA.nums), past = r.chance(0.5), place = r.pick(["in the hallway", "near the door", "on the stairs"]);
      s = pl ? `There [[blank]] ${num} ${n[1]} ${place}.` : `There [[blank]] a ${n[0]} ${place}.`; pair = past ? ["was", "were"] : ["is", "are"]; plural = pl; data = { ...data, count: pl ? num : "a" };
    } else if (pat === "number") {
      const a = r.chance(0.5), pr = r.pick([[["is", "are"], "growing every year"], [["was", "were"], "higher than expected"], [["has", "have"], "doubled since spring"]]);
      s = `${a ? "A" : "The"} number of ${r.pick(SVA.peoplePl)} [[blank]] ${pr[1]}.`; pair = pr[0]; plural = a; data = { ...data, art: a ? "A" : "The" };
    } else if (pat === "singpl") {
      const subj = r.pick(SVA.singPl);
      const pr = r.pick([[["is", "are"], "not what I expected"], [["was", "were"], "a surprise to everyone"], [["has", "have"], "been a problem all week"]]);
      s = `${subj} [[blank]] ${pr[1]}.`; pair = pr[0]; plural = subj === "These scissors"; data = { ...data, subj };
    } else {
      const subj = r.pick(SVA.amounts), pr = r.pick([[["is", "are"], "more than we expected"], [["seems", "seem"], "like a lot"], [["was", "were"], "all we needed"]]);
      s = `${subj} [[blank]] ${pr[1]}.`; pair = pr[0]; plural = false; data = { ...data, subj };
    }
    const correct = pair[plural ? 1 : 0];
    return mcq(r, {
      q: `Choose the verb that agrees with the subject.\n\n> ${s}`, correct, wrongs: [pair[plural ? 0 : 1]], n: 2, data: { ...data, pair },
      hints: ["Find the true subject of the verb. Cross out any phrase that starts with *of*, *in* or *with*.", SVA_HINT[pat]],
      steps: [SVA_HINT[pat], `The verb must be ${plural ? "plural" : "singular"} here.`, `Correct: ${s.replace("[[blank]]", correct)}`],
    });
  },
};

/* ===================================================== MODIFIERS */
const MODIFIERS = [
  { bad: "Covered in mud, Mom scrubbed the dog in the tub.", good: "Mom scrubbed the dog, which was covered in mud, in the tub.", wrongs: ["Covered in mud, the tub was where Mom scrubbed the dog.", "Mom, covered in mud, scrubbed the dog in the tub."], type: "misplaced", t: 1 },
  { bad: "We saw a deer driving down the mountain road.", good: "Driving down the mountain road, we saw a deer.", wrongs: ["We saw a deer, driving, down the mountain road.", "A deer driving down the mountain road was seen by us."], type: "misplaced", t: 1 },
  { bad: "She found a gold ring walking along the beach.", good: "Walking along the beach, she found a gold ring.", wrongs: ["She found a gold ring that was walking along the beach.", "A gold ring walking along the beach was found by her."], type: "misplaced", t: 1 },
  { bad: "The waiter served a cake to the guests that was decorated with roses.", good: "The waiter served the guests a cake that was decorated with roses.", wrongs: ["The waiter, decorated with roses, served a cake to the guests.", "That was decorated with roses, the waiter served a cake to the guests."], type: "misplaced", t: 2 },
  { bad: "The museum displayed a skeleton for visitors that was seventy feet long.", good: "For visitors, the museum displayed a skeleton that was seventy feet long.", wrongs: ["The museum displayed, for visitors that were seventy feet long, a skeleton.", "Seventy feet long, the visitors saw the museum's skeleton."], type: "misplaced", t: 2 },
  { bad: "Walking to school, the rain began to pour.", good: "As I was walking to school, the rain began to pour.", wrongs: ["Walking to school, the rain poured down hard.", "The rain began to pour, walking to school."], type: "dangling", t: 2 },
  { bad: "Exhausted from the hike, the couch looked inviting.", good: "Exhausted from the hike, Tariq thought the couch looked inviting.", wrongs: ["Exhausted from the hike, the couch looked very inviting.", "The couch, exhausted from the hike, looked inviting."], type: "dangling", t: 3 },
  { bad: "While cooking dinner, the smoke alarm went off.", good: "While Ada was cooking dinner, the smoke alarm went off.", wrongs: ["While cooking dinner, the alarm for smoke went off.", "The smoke alarm went off while cooking dinner."], type: "dangling", t: 3 },
  { bad: "After finishing the test, the classroom felt quiet.", good: "After we finished the test, the classroom felt quiet.", wrongs: ["After finishing the test, the quiet classroom felt calm.", "The classroom, after finishing the test, felt quiet."], type: "dangling", t: 3 },
  { bad: "Leo almost ate the whole pizza by himself.", intent: "Leo ate nearly all of the pizza.", good: "Leo ate almost the whole pizza by himself.", wrongs: ["Almost Leo ate the whole pizza by himself.", "Leo ate the whole pizza by almost himself."], type: "misplaced", t: 4 },
  { bad: "At the age of six, my family moved to Denver.", good: "When I was six, my family moved to Denver.", wrongs: ["At the age of six, Denver was where my family moved.", "My family, at the age of six, moved to Denver."], type: "dangling", t: 4 },
  { bad: "To win the election, many speeches must be given.", good: "To win the election, the candidate must give many speeches.", wrongs: ["To win the election, many speeches must be given often.", "Many speeches, to win the election, must be given."], type: "dangling", t: 4 },
  { bad: "Upon arriving at the station, the train had already left.", good: "When we arrived at the station, the train had already left.", wrongs: ["Upon arriving at the station, the train was already gone.", "The train had already left upon arriving at the station."], type: "dangling", t: 5 },
  { bad: "Rosa only eats vegetables on weekends.", intent: "Weekends are the only time Rosa eats vegetables.", good: "Rosa eats vegetables only on weekends.", wrongs: ["Only Rosa eats vegetables on weekends.", "Rosa eats only vegetables on weekends."], type: "misplaced", t: 5 },
  { bad: "The professor discussed the themes with her students, which were complex.", intent: "The themes were complex.", good: "The professor discussed the complex themes with her students.", wrongs: ["The professor discussed the themes with her complex students.", "Which were complex, the professor discussed the themes with her students."], type: "misplaced", t: 5 },
  { bad: "Having read the report, the decision seemed obvious.", good: "Having read the report, the board found the decision obvious.", wrongs: ["Having read the report, the decision seemed very obvious.", "The decision, having read the report, seemed obvious."], type: "dangling", t: 5 },
  { bad: "Born in a small fishing village, the ocean filled her earliest memories.", good: "Born in a small fishing village, she remembered the ocean from her earliest years.", wrongs: ["Born in a small fishing village, the ocean was in her earliest memories.", "The ocean, born in a small fishing village, filled her earliest memories."], type: "dangling", t: 6 },
  { bad: "Hoping to impress the judges, the cake was decorated with gold leaf.", good: "Hoping to impress the judges, the baker decorated the cake with gold leaf.", wrongs: ["Hoping to impress the judges, the cake had gold leaf on it.", "The cake, hoping to impress the judges, was decorated with gold leaf."], type: "dangling", t: 6 },
].map((x, i) => ({ ...x, key: i }));
G["eu.modifiers"] = {
  lesson: "A **modifier** is a word or phrase that describes something. It should sit right next to the word it describes.\n\n- A **misplaced modifier** is in the wrong spot, so it seems to describe the wrong thing. *We saw a deer driving down the road.* (The deer was driving?) Fix: move it. *Driving down the road, we saw a deer.*\n- A **dangling modifier** has nothing in the sentence to describe. *Walking to school, the rain began.* (Who was walking?) Fix: add the doer. *As I was walking to school, the rain began.*\n\nLimiting words such as *only*, *almost* and *just* also count: put them directly before the word they limit.",
  gen(r, level) {
    const it = r.pick(levelPool(MODIFIERS, level));
    if (level <= 2) {
      const showGood = r.chance(0.25);
      const lab = { misplaced: "misplaced modifier", dangling: "dangling modifier", none: "no modifier error" };
      const ans = showGood ? "none" : it.type;
      return mcq(r, {
        q: `What kind of error, if any, does this sentence have?\n\n> ${showGood ? it.good : it.bad}`, correct: lab[ans], wrongs: Object.values(lab).filter((x) => x !== lab[ans]), n: 3,
        data: { key: it.key, mode: "id", showGood },
        hints: ["Find the describing phrase. What word is it next to?", "Is the thing it should describe in the sentence at all? If not, it dangles."],
        steps: [ans === "none" ? "Each modifier sits beside the word it describes." : ans === "misplaced" ? "The word being described is in the sentence, but the modifier is in the wrong place." : "The person or thing doing the action is missing from the sentence.", `Answer: **${lab[ans]}**.`],
      });
    }
    return mcq(r, {
      q: `This sentence has a ${it.type} modifier:\n\n> ${it.bad}${it.intent ? `\n\nThe writer means: *${it.intent}*` : ""}\n\nWhich revision fixes it?`,
      correct: it.good, wrongs: it.wrongs, n: 3, data: { key: it.key, mode: "fix" },
      hints: ["Ask who or what the describing phrase is really about.", it.type === "dangling" ? "The fix must name the doer right after the opening phrase, or rewrite the phrase as a clause." : "Move the modifier so it sits next to the word it describes."],
      steps: [`Corrected: ${it.good}`, "The other revisions still attach the modifier to the wrong word or leave the doer out."],
    });
  },
};

/* ===================================================== PARALLEL STRUCTURE */
const ACTS = [
  ["repairing old radios", "repair old radios", "repairs old radios"], ["baking sourdough bread", "bake sourdough bread", "bakes sourdough bread"],
  ["hiking mountain trails", "hike mountain trails", "hikes mountain trails"], ["sketching city buildings", "sketch city buildings", "sketches city buildings"],
  ["volunteering at the shelter", "volunteer at the shelter", "volunteers at the shelter"], ["learning new songs", "learn new songs", "learns new songs"],
  ["writing short stories", "write short stories", "writes short stories"], ["playing chess online", "play chess online", "plays chess online"],
  ["growing herbs", "grow herbs", "grows herbs"], ["coding simple games", "code simple games", "codes simple games"],
  ["swimming laps", "swim laps", "swims laps"], ["reading mysteries", "read mysteries", "reads mysteries"],
].map(([g, i, c], k) => ({ key: k, g, i, c }));
// item forms: "g" gerund, "i" base verb, "to" to+base, "for" for+gerund, "bc" because-clause, "c" clause with name
function parSentence(frame, N, acts, forms) {
  const f = (a, form) => (form === "g" ? a.g : form === "i" ? a.i : form === "to" ? "to " + a.i : form === "for" ? "for " + a.g : form === "bc" ? `because ${N} ${a.c}` : `${N} ${a.c}`);
  const x = acts.map((a, k) => f(a, forms[k]));
  if (frame === "sat") return `${N} spends Saturdays ${x[0]}, ${x[1]}, and ${x[2]}.`;
  if (frame === "plan") return `This year, ${N} plans to ${x[0]}, ${x[1]}, and ${x[2]}.`;
  if (frame === "known") return `${N} is known not only ${x[0]} but also ${x[1]}.`;
  return `${N} would rather ${x[0]} than ${x[1]}.`;
}
const PAR_OK = { sat: ["g", "g", "g"], plan: ["i", "i", "i"], known: ["for", "for"], rather: ["i", "i"] };
const PAR_BAD = { sat: ["to", "c"], plan: ["g", "c"], known: ["bc", "to"], rather: ["g", "c"] };
G["eu.parallel"] = {
  lesson: "**Parallel structure** means using the same grammatical form for items that do the same job in a sentence, such as items in a list or the two halves of a comparison.\n\nNot parallel: *Maya spends Saturdays hiking, baking, and **she reads** mysteries.*\nParallel: *Maya spends Saturdays hiking, baking, and reading mysteries.*\n\nCheck lists, pairs joined by *and/or*, comparisons (*rather... than*) and paired words (*not only... but also*, *either... or*). Each item should be the same type: all *-ing* words, all verbs after *to*, all clauses, and so on.",
  gen(r, level) {
    const frames = L(level, [["sat"], ["sat", "plan"], ["sat", "plan"], ["plan", "known", "sat"], ["known", "rather", "plan"]]);
    const frame = r.pick(frames), N = r.pick(NAMES);
    const n = frame === "sat" || frame === "plan" ? 3 : 2;
    const acts = r.sample(ACTS, n);
    const ok = PAR_OK[frame];
    const correct = parSentence(frame, N, acts, ok);
    const wrongs = [];
    for (let pos = 0; pos < n; pos++) for (const b of PAR_BAD[frame]) { const fs = ok.slice(); fs[pos] = b; wrongs.push(parSentence(frame, N, acts, fs)); }
    return mcq(r, {
      q: "Which sentence uses **parallel structure** correctly?", correct, wrongs: r.shuffle(wrongs), n: nCh(level),
      data: { frame, N, acts: acts.map((a) => a.key) },
      hints: ["Find the list or pair in each sentence.", "Every item in the list must have the same grammatical form."],
      steps: [`In "${correct}" every item has the same form.`, "Each other choice switches one item to a different form (an infinitive, a gerund, or a whole clause)."],
    });
  },
};

/* ===================================================== COMMAS */
const CM = {
  intros: ["after the game ended", "when the bell rang", "although it was raining", "as soon as we arrived", "if the store is open", "while the soup cooled", "because the trail was icy", "before the guests came"],
  mains: ["the students lined up by the door", "we packed the car", "the band kept playing", "Hugo grabbed his coat", "the lights dimmed", "the crowd grew quiet"],
  people: ["Ms. Okafor", "Dr. Lin", "Mr. Alvarez", "Coach Reyes", "Grandma Ruth", "Professor Haddad"],
  rels: ["who coaches the debate team", "who grew up in Alaska", "who speaks four languages", "who rarely misses a game"],
  preds: ["won an award last spring", "will speak at graduation", "visited our class on Monday", "planted a garden behind the school"],
  coord: [[["long", "tiring"], "hike"], [["warm", "friendly"], "smile"], [["cold", "rainy"], "morning"], [["bright", "cheerful"], "kitchen"], [["noisy", "crowded"], "bus"], [["clever", "funny"], "story"]],
  cumul: [[["bright", "red"], "kite"], [["three", "small"], "puppies"], [["old", "stone"], "bridge"], [["tall", "oak"], "trees"], [["little", "wooden"], "boat"], [["fresh", "Italian"], "bread"]],
  series: [["a flashlight", "a map", "two sandwiches"], ["glue", "scissors", "coloured paper"], ["eggs", "flour", "a pinch of salt"], ["a tent", "a stove", "sleeping bags"], ["sketchbooks", "pencils", "an eraser"]],
};
function commaBuild(kind, d) {
  if (kind === "intro") return { ok: `${capFirst(d.intro)}, ${d.main}.`, bad: [`${capFirst(d.intro)} ${d.main}.`, `${capFirst(d.intro.split(" ")[0])}, ${d.intro.split(" ").slice(1).join(" ")} ${d.main}.`, `${capFirst(d.intro)} ${d.main.split(" ")[0]}, ${d.main.split(" ").slice(1).join(" ")}.`] };
  if (kind === "nonres") return { ok: `${d.p}, ${d.rel}, ${d.pred}.`, bad: [`${d.p} ${d.rel} ${d.pred}.`, `${d.p}, ${d.rel} ${d.pred}.`, `${d.p} ${d.rel}, ${d.pred}.`] };
  if (kind === "coord") return { ok: `${d.N} described the ${d.a[0]}, ${d.a[1]} ${d.noun}.`, bad: [`${d.N} described the ${d.a[0]} ${d.a[1]} ${d.noun}.`, `${d.N} described the ${d.a[0]}, ${d.a[1]}, ${d.noun}.`, `${d.N} described, the ${d.a[0]} ${d.a[1]} ${d.noun}.`] };
  if (kind === "cumul") return { ok: `${d.N} described the ${d.a[0]} ${d.a[1]} ${d.noun}.`, bad: [`${d.N} described the ${d.a[0]}, ${d.a[1]} ${d.noun}.`, `${d.N} described the ${d.a[0]} ${d.a[1]}, ${d.noun}.`, `${d.N} described the ${d.a[0]}, ${d.a[1]}, ${d.noun}.`] };
  if (kind === "series") { const [a, b, c] = d.items; return { ok: `${d.N} packed ${a}, ${b}, and ${c}.`, bad: [`${d.N} packed ${a} ${b}, and ${c}.`, `${d.N} packed ${a}, ${b}, and, ${c}.`, `${d.N} packed, ${a}, ${b}, and ${c}.`] }; }
  const tr = TRIPLES[d.tr], A = capFirst(tr.a);
  return { ok: `${A}, ${tr.conj} ${tr.b}.`, bad: [`${A} ${tr.conj}, ${tr.b}.`, `${A}, ${tr.conj}, ${tr.b}.`, `${A}, ${tr.b}.`] };
}
const COMMA_WHY = {
  intro: "Put a comma after an introductory dependent clause, before the main clause begins.",
  nonres: "A clause that adds extra (nonessential) information about a named person is set off with a comma on **both** sides.",
  coord: "**Coordinate adjectives** each describe the noun equally (you could say *long and tiring* or *tiring, long*), so they are separated by a comma.",
  cumul: "**Cumulative adjectives** build on each other in a fixed order (you cannot say *red and bright kite*), so they take no comma.",
  series: "Separate three or more items in a series with commas (this app uses the serial comma before *and*). No comma goes after *and* or after the verb.",
  compound: "In a compound sentence, put the comma **before** the coordinating conjunction that joins the two independent clauses.",
};
G["eu.commas"] = {
  lesson: "Comma rules you will use most:\n\n1. **Introductory element**: *When the bell rang, the students lined up.*\n2. **Nonessential (nonrestrictive) information** gets a comma on both sides: *Dr. Lin, who grew up in Alaska, will speak at graduation.* (Her name already tells us who she is, so the clause is extra.)\n3. **Coordinate adjectives**: *a long, tiring hike* (test: you can swap them or put *and* between them). Cumulative adjectives take no comma: *a bright red kite*.\n4. **Series**: *a tent, a stove, and sleeping bags*.\n5. **Compound sentence**: comma before the FANBOYS conjunction: *The fog lifted, so we climbed.*\n\nNever put a single comma between a subject and its verb.",
  gen(r, level, p = {}) {
    const kinds = p.kinds || L(level, [["series", "intro"], ["series", "intro", "compound"], ["intro", "compound", "nonres"], ["nonres", "coord", "cumul", "compound"], ["coord", "cumul", "nonres", "intro", "series"]]);
    const kind = r.pick(kinds), N = r.pick(NAMES);
    let d;
    if (kind === "intro") d = { intro: r.pick(CM.intros), main: r.pick(CM.mains) };
    else if (kind === "nonres") d = { p: r.pick(CM.people), rel: r.pick(CM.rels), pred: r.pick(CM.preds) };
    else if (kind === "coord" || kind === "cumul") { const [a, noun] = r.pick(CM[kind]); d = { N, a, noun }; }
    else if (kind === "series") d = { N, items: r.pick(CM.series) };
    else d = { tr: r.pick(TRIPLES).key };
    const { ok, bad } = commaBuild(kind, d);
    return mcq(r, {
      q: "Which sentence uses commas correctly?", correct: ok, wrongs: bad, n: Math.min(4, nCh(level)), data: { kind, ...d },
      hints: ["Find the part of the sentence where a comma rule applies (an opening clause, extra information, a list, adjectives, or two joined clauses).", COMMA_WHY[kind].split(".")[0] + "."],
      steps: [COMMA_WHY[kind], `Correct: ${ok}`],
    });
  },
};

/* ===================================================== SEMICOLONS, COLONS, DASHES, HYPHENS */
const MARK_LABEL = { ";": "semicolon ( ; )", ":": "colon ( : )", "—": "dash ( — )", ",": "comma ( , )", "-": "hyphen ( - )" };
const MARKS = [
  { s: "The project has three stages[[blank]] research, drafting, and revision.", a: ":", wrongs: [";", ","], why: "A colon introduces a list after a complete sentence.", t: 1 },
  { s: "The train leaves at 6[[blank]]45 tomorrow morning.", a: ":", wrongs: [";", ","], why: "A colon separates hours from minutes.", t: 1 },
  { s: "The rain finally stopped[[blank]] the game resumed after an hour.", a: ";", wrongs: [",", "-"], why: "Two closely related independent clauses with no conjunction are joined by a semicolon. A comma alone would make a comma splice.", t: 1 },
  { s: "Mount Rainier is tall[[blank]] Denali is taller.", a: ";", wrongs: [",", "-"], why: "A semicolon joins two related independent clauses; a comma alone would be a splice.", t: 2 },
  { s: "We ordered a twenty[[blank]]pound turkey for the holiday.", a: "-", wrongs: [":", ";", "—"], why: "A compound adjective before a noun (*twenty-pound turkey*) is joined with a hyphen.", t: 2 },
  { s: "Our neighbour is a well[[blank]]known author.", a: "-", wrongs: [";", "—", ":"], why: "*Well-known* before a noun is a compound adjective and takes a hyphen.", t: 2 },
  { s: "The recipe calls for one secret ingredient[[blank]] cardamom.", a: ":", wrongs: [";", "-"], why: "A colon can introduce a single item that completes or explains the sentence.", t: 2 },
  { s: "I wanted to finish the race[[blank]] however, my legs had other plans.", a: ";", wrongs: [",", "-"], why: "Use a semicolon before a conjunctive adverb such as *however* when it joins two independent clauses.", t: 3 },
  { s: "My grandmother's advice was simple[[blank]] \"Measure twice, cut once.\"", a: ":", wrongs: [";", "-"], why: "A colon can introduce a quotation that follows a complete sentence.", t: 3 },
  { s: "The forecast called for sun[[blank]] instead, we got hail.", a: ";", wrongs: [",", "-"], why: "*Instead* begins a second independent clause, so a semicolon is needed before it.", t: 3 },
  { s: "Our team needs a self[[blank]]motivated captain.", a: "-", wrongs: [";", "—", ":"], why: "Compounds formed with *self-* always take a hyphen.", t: 3 },
  { s: "The museum has visitors from Lima, Peru[[blank]] Accra, Ghana; and Oslo, Norway.", a: ";", wrongs: [",", ":"], why: "When list items already contain commas, separate the items with semicolons.", t: 4 },
  { s: "The ex[[blank]]mayor cut the ribbon at the new library.", a: "-", wrongs: [";", ":", "—"], why: "The prefix *ex-* meaning \"former\" is joined with a hyphen.", t: 4 },
  { q: "Which sentence uses a semicolon correctly?", a: "The lake froze early this year; skaters arrived by December.", wrongs: ["The lake froze early this year; and skaters arrived by December.", "Because the lake froze early; skaters arrived by December."], why: "A semicolon joins two independent clauses without a conjunction. It cannot follow a dependent clause, and it does not combine with *and*.", t: 3 },
  { q: "Which sentence uses a colon correctly?", a: "The coach repeated one rule: never skip the warm-up.", wrongs: ["The coach repeated: one rule never skip the warm-up.", "The coach: repeated one rule, never skip the warm-up."], why: "A colon comes after a complete clause and introduces what explains it.", t: 3 },
  { q: "Which sentence uses a colon correctly?", a: "We need the following supplies: tape, string, and cardboard.", wrongs: ["We need: tape, string, and cardboard.", "We need the following: supplies tape, string, and cardboard."], why: "A colon must follow a complete independent clause; it should not split a verb from its object.", t: 4 },
  { q: "Which sentence uses hyphens correctly?", a: "My four-year-old cousin can already read.", wrongs: ["My four year-old cousin can already read.", "My four-year old cousin can already read."], why: "All the words of a multi-word adjective before a noun are hyphenated together.", t: 4 },
  { q: "Which sentence uses dashes correctly?", a: "The old map — torn, faded and smelling of salt — led us to the cove.", wrongs: ["The old map — torn, faded and smelling of salt, led us to the cove.", "The old map torn — faded and smelling of salt — led us to the cove."], why: "Dashes that set off an interruption come in a matching pair around the whole interrupting phrase.", t: 4 },
  { q: "Which sentence uses a dash correctly?", a: "After six hours of searching, we found the keys — in my own pocket.", wrongs: ["After six hours of searching, we found — the keys in my own pocket.", "After six hours of — searching, we found the keys in my own pocket."], why: "A single dash can set off a surprising ending, placed right before the part being emphasised.", t: 5 },
  { q: "Which sentence is punctuated correctly?", a: "The beautifully painted mural covers the whole wall.", wrongs: ["The beautifully-painted mural covers the whole wall.", "The beautifully painted-mural covers the whole wall."], why: "Do not hyphenate an *-ly* adverb to the word that follows it.", t: 5 },
  { q: "Which sentence uses a semicolon correctly?", a: "The report was late; nevertheless, the board approved it.", wrongs: ["The report was late, nevertheless; the board approved it.", "The report was late; nevertheless the board, approved it."], why: "The semicolon goes before the conjunctive adverb, and a comma follows it.", t: 5 },
].map((x, i) => ({ ...x, key: i }));
G["eu.marks"] = {
  lesson: "- **Semicolon (;)** joins two closely related independent clauses without a conjunction: *Rainier is tall; Denali is taller.* It also separates list items that already contain commas.\n- **Colon (:)** follows a complete sentence and introduces a list, an explanation or a quotation: *Bring three things: water, a hat and sunscreen.* Never put a colon between a verb and its object.\n- **Dash (—)** marks a sudden break or emphasis, alone at the end or in a pair around an interruption.\n- **Hyphen (-)** joins the words of a compound adjective before a noun (*a twenty-pound turkey*) and some prefixes (*self-*, *ex-*). Do not hyphenate *-ly* adverbs: *a beautifully painted wall*.",
  gen(r, level) {
    const it = r.pick(levelPool(MARKS, level));
    const isFill = !!it.s;
    return mcq(r, {
      q: isFill ? `Which punctuation mark belongs in the blank?\n\n> ${it.s}` : it.q,
      correct: isFill ? MARK_LABEL[it.a] : it.a, wrongs: isFill ? it.wrongs.map((w) => MARK_LABEL[w]) : it.wrongs, n: isFill ? it.wrongs.length + 1 : 3,
      data: { key: it.key },
      hints: ["Decide what comes on each side of the mark: complete sentences, a list, an explanation, or words that form one description.", it.why.split(".")[0] + "."],
      steps: [it.why, isFill ? `Correct: ${it.s.replace("[[blank]]", it.a === "—" ? " — " : it.a)}` : `Correct: ${it.a}`],
    });
  },
};

/* ===================================================== APOSTROPHES */
const AP_REG = [["dog", "dogs", "bowl"], ["teacher", "teachers", "desk"], ["box", "boxes", "lid"], ["bus", "buses", "driver"], ["class", "classes", "project"],
  ["author", "authors", "signature"], ["team", "teams", "uniform"], ["city", "cities", "park"], ["puppy", "puppies", "toy"], ["girl", "girls", "bicycle"]];
const AP_IRR = [["child", "children", "toy"], ["woman", "women", "coat"], ["man", "men", "hat"], ["mouse", "mice", "tail"], ["person", "people", "choice"], ["goose", "geese", "feather"]];
const apNoun = (key) => AP_REG.concat(AP_IRR).find((x) => x[0] === key);
const apPoss = (s, pl, num) => (num === "one" ? `${s}'s` : pl.endsWith("s") ? `${pl}'` : `${pl}'s`);
G["eu.apostrophes"] = {
  lesson: "Apostrophes show **possession** (ownership) or mark **contractions**. They never make a word plural.\n\n- One owner: add **'s** → *the dog's bowl*, *the class's project*.\n- More than one owner, plural ends in *s*: add just **'** → *the dogs' bowls*.\n- Plural that does not end in *s*: add **'s** → *the children's toys*, *the people's choice*.\n- Plain plurals (no ownership) take no apostrophe: *The teachers were late.*\n\nTwo owners sharing one thing: only the last name gets 's (*Maya and Leo's bakery*). Two owners with separate things: both get 's (*Maya's and Leo's bikes*).",
  gen(r, level) {
    const mode = r.pick(L(level, [["one"], ["one", "many"], ["many", "irr"], ["plain", "irr", "many"], ["joint", "irr", "many", "plain"]]));
    if (mode === "joint") {
      const [a, b] = r.sample(NAMES, 2), joint = r.chance(0.5);
      const thing = joint ? r.pick(["bakery", "podcast", "garden"]) : r.pick(["bikes", "phones", "lockers"]);
      const forms = [`${a} and ${b}'s`, `${a}'s and ${b}'s`, `${a}'s and ${b}`, `${a}s and ${b}s`];
      const correct = joint ? forms[0] : forms[1];
      return mcq(r, {
        q: `Complete the phrase: [[blank]] ${thing}\n\n(${joint ? `one ${thing} that ${a} and ${b} own together` : `${a} and ${b} each have their own`})`,
        correct, wrongs: forms.filter((f) => f !== correct), n: 4, data: { mode, a, b, joint },
        hints: ["Do they share one thing, or does each own a separate thing?", joint ? "For shared ownership, only the last name takes 's." : "For separate ownership, both names take 's."],
        steps: [joint ? "One shared item: only the final owner gets 's." : "Separate items: each owner gets 's.", `Answer: **${correct} ${thing}**.`],
      });
    }
    const n = mode === "irr" ? r.pick(AP_IRR) : r.pick(AP_REG);
    const [s, pl, thing] = n;
    if (mode === "plain") {
      const correct = pl;
      return mcq(r, {
        q: `Choose the correct word.\n\n> The ${r.chance(0.5) ? "new" : "two"} [[blank]] arrived early this morning.`, correct, wrongs: [`${s}'s`, apPoss(s, pl, "many"), `${pl}'s`].filter((x) => x !== correct), n: 3,
        data: { mode, noun: s },
        hints: ["Is anything owned in this sentence?", "A plain plural never takes an apostrophe."],
        steps: ["Nothing is owned here; the word is just a plural.", `So write **${pl}** with no apostrophe.`],
      });
    }
    const num = mode === "one" ? "one" : "many";
    const correct = apPoss(s, pl, num);
    const wrongs = [`${s}'s`, `${pl}'`, `${pl}'s`, pl, `${s}s'`].filter((x) => x !== correct);
    return mcq(r, {
      q: `Complete the phrase: the [[blank]] ${num === "one" ? thing : thing + "s"}\n\n(belonging to ${num === "one" ? `one ${s}` : `more than one ${s}: the ${pl}`})`,
      correct, wrongs, n: nCh(level), data: { mode, noun: s, num },
      hints: [`How many owners? ${num === "one" ? "One." : "More than one."}`, num === "one" ? "For one owner, add 's." : pl.endsWith("s") ? `The plural *${pl}* already ends in s, so add only an apostrophe.` : `The plural *${pl}* does not end in s, so add 's.`],
      steps: [num === "one" ? `One ${s} → *${s}* + 's.` : `Plural first: *${pl}*. Then make it possessive.`, `Answer: **the ${correct} ${num === "one" ? thing : thing + "s"}**.`],
    });
  },
};

/* ===================================================== TITLE CAPITALISATION */
const TT = {
  adj: ["silent", "forgotten", "midnight", "hidden", "last", "copper", "wandering", "electric", "quiet", "broken", "golden", "secret"],
  noun: ["lighthouse", "garden", "orchestra", "river", "map", "kingdom", "clock", "harbor", "summer", "robot", "island", "lantern"],
  prep: ["of", "in", "on", "at", "by", "for", "to"], conj: ["and", "or", "but"], verb: ["sings", "waits", "remembers", "glows", "listens", "sleeps"],
};
const MINOR_TAGS = new Set(["art", "prep", "conj"]);
function titleCase(words) {
  return words.map(([w, tag], i) => (i === 0 || i === words.length - 1 || !MINOR_TAGS.has(tag) ? capFirst(w) : w)).join(" ");
}
G["eu.titleCaps"] = {
  lesson: "In **headline-style** titles (used for books, films, songs, articles and essays):\n\n- Always capitalise the **first** and **last** words.\n- Capitalise all **nouns, pronouns, verbs** (even short ones like *Is* and *Be*), **adjectives** and **adverbs**.\n- Lowercase **articles** (*a, an, the*), **coordinating conjunctions** (*and, but, or, nor, for, so, yet*) and **short prepositions** (*of, in, on, at, by, for, to*) unless they come first or last.\n\nExample: *The Secret of the Golden Lantern*; *What the Robot Is Waiting For*. (Style guides differ on longer prepositions; this app uses the rules above.)",
  gen(r, level) {
    const A = () => r.pick(TT.adj), Nn = () => r.pick(TT.noun), P = () => r.pick(TT.prep);
    const tpls = L(level, [[1, 3], [2, 4, 1], [5, 7, 2], [6, 2, 4, 7], [6, 5, 7, 2]]);
    const t = r.pick(tpls);
    let words;
    const [n1, n2] = r.sample(TT.noun, 2);
    if (t === 1) words = [["the", "art"], [A(), "adj"], [n1, "noun"]];
    else if (t === 2) words = [["the", "art"], [n1, "noun"], [P(), "prep"], ["the", "art"], [A(), "adj"], [n2, "noun"]];
    else if (t === 3) words = [["a", "art"], [n1, "noun"], [P(), "prep"], ["the", "art"], [n2, "noun"]];
    else if (t === 4) words = [["the", "art"], [n1, "noun"], [r.pick(TT.conj), "conj"], ["the", "art"], [n2, "noun"]];
    else if (t === 5) words = [["why", "adv"], ["the", "art"], [n1, "noun"], [r.pick(TT.verb), "verb"]];
    else if (t === 6) words = [["what", "pron"], ["the", "art"], [n1, "noun"], ["is", "verb"], ["waiting", "verb"], ["for", "prep"]];
    else words = [["songs", "noun"], [P(), "prep"], ["a", "art"], [A(), "adj"], [n1, "noun"]];
    const correct = titleCase(words);
    const allCaps = words.map(([w]) => capFirst(w)).join(" ");
    const sentence = capFirst(words.map(([w]) => w).join(" "));
    const shortLower = words.map(([w, tag], i) => (i === 0 || (w.length > 3 && i !== words.length - 1) ? capFirst(w) : !MINOR_TAGS.has(tag) && w.length > 3 ? capFirst(w) : w)).join(" ");
    const lastLower = words.map(([w, tag], i) => (i === 0 || (!MINOR_TAGS.has(tag) && i !== words.length - 1) ? capFirst(w) : w)).join(" ");
    const minorUp = words.map(([w, tag], i) => (tag === "noun" && i !== 0 ? w : capFirst(w))).join(" ");
    return mcq(r, {
      q: "Which title is capitalised correctly (headline style)?", correct, wrongs: [allCaps, sentence, shortLower, lastLower, minorUp], n: nCh(level), exact: true,
      data: { words },
      hints: ["Capitalise the first and last words no matter what they are.", "Lowercase only articles, coordinating conjunctions and short prepositions in the middle. Short verbs like *Is* are still capitalised."],
      steps: [words.map(([w, tag]) => `*${w}* (${{ art: "article", prep: "preposition", conj: "conjunction", adj: "adjective", noun: "noun", verb: "verb", adv: "adverb", pron: "pronoun" }[tag]})`).join(", "), `Correct: **${correct}**`],
    });
  },
};

/* ===================================================== READING PASSAGES (all original) */
// { id, title, genre, t, text: [paragraphs or poem lines ("" = stanza break)], qs: [[type, question, answer, wrongs, why]] }
const P = (id, title, genre, t, text, qs) => ({ id, title, genre, t, text, qs });
const PASSAGES = [
  P("p01", "The Lighthouse Cat", "narrative", 1, [
    "Every evening, Marisol climbed the ninety-two steps of the lighthouse with her grandfather. Every evening, a grey cat named Fog followed them, pausing on each landing as if to count the steps.",
    "One night a storm knocked out the power. Grandfather fumbled for the emergency lantern, but his hands shook. Marisol could not see anything at all.",
    "Then she heard a soft bell. Fog wore a tiny bell on her collar, and she was trotting upward, step after step, never missing one. Marisol held the rail and followed the sound. At the top, she found the lantern by touch and lit it. Far out on the water, a fishing boat turned toward the light.",
  ], [
    ["main", "What is the central idea of the story?", "A small, familiar habit helps Marisol keep the light burning during a crisis.", ["Lighthouses need electricity to work properly.", "Marisol is afraid of storms and wants to leave.", "Cats are better climbers than people."], "Fog's habit of climbing every evening is what guides Marisol to the lantern in the dark."],
    ["infer", "Why did Fog's bell help Marisol?", "She could follow the sound up the stairs in the dark.", ["The bell turned on the power.", "The bell warned the fishing boat.", "The bell woke her grandfather."], "Marisol could not see, so she used the sound of the bell to know where the steps were."],
    ["evidence", "Which sentence best shows that Fog knew the stairs well?", "Fog wore a tiny bell on her collar, and she was trotting upward, step after step, never missing one.", ["Grandfather fumbled for the emergency lantern, but his hands shook.", "Far out on the water, a fishing boat turned toward the light.", "One night a storm knocked out the power."], "Trotting up in the dark without missing a step shows Fog knew the stairs."],
    ["word", "In the story, the word *fumbled* most nearly means", "handled clumsily", ["threw angrily", "found quickly", "counted carefully"], "His hands shook, so he handled the lantern clumsily."],
  ]),
  P("p02", "How Bees Share Directions", "informational", 1, [
    "When a honeybee finds a patch of flowers rich in nectar, she flies back to the hive with news. But bees cannot speak, so how does she tell the others where to go?",
    "She dances. On the honeycomb, the bee runs in a straight line while wiggling her body, then circles back and repeats. Scientists call this the waggle dance. The direction of the straight run shows the direction of the flowers compared with the sun. The longer she waggles, the farther away the flowers are.",
    "Other bees crowd around, feeling the dance with their antennae. Then they fly off and find the flowers themselves. In this way, one bee's discovery can feed the whole colony.",
  ], [
    ["main", "What is the main idea of the passage?", "Honeybees use a special dance to tell other bees where to find food.", ["Honeybees can only find flowers near the hive.", "Scientists taught bees how to dance.", "Bees use sounds to warn each other of danger."], "Every paragraph explains the waggle dance as a way to share the location of food."],
    ["evidence", "Which sentence explains how a bee shows distance?", "The longer she waggles, the farther away the flowers are.", ["She dances.", "Other bees crowd around, feeling the dance with their antennae.", "But bees cannot speak, so how does she tell the others where to go?"], "This sentence links the length of the waggle to distance."],
    ["structure", "How does the author begin the passage?", "By asking a question that the rest of the passage answers", ["By telling a personal story about a bee sting", "By comparing bees to ants", "By listing facts in time order"], "The first paragraph ends with a question: how does she tell the others where to go?"],
    ["purpose", "What is the author's main purpose?", "To inform readers about how bees communicate", ["To persuade readers to keep bees", "To entertain readers with a made-up bee adventure", "To warn readers about bee stings"], "The passage explains facts about bee behaviour."],
  ]),
  P("p03", "Why Our Town Needs a Skate Park", "argument", 1, [
    "Right now, skateboarders in Millbrook have nowhere to go. They ride in parking lots, where cars back out without looking, and on the library steps, where they scratch the stone and bother visitors.",
    "A skate park would solve both problems. It would give riders a safe place away from traffic, and it would protect public property. Nearby Granger built a park three years ago, and its library reports far fewer scratches and complaints since then.",
    "Some people worry about the cost. However, the old tennis court behind the community center is already paved and unused. Turning it into a skate park would cost much less than building from scratch. Millbrook should give its skaters a place of their own.",
  ], [
    ["main", "What is the author's main claim?", "Millbrook should build a skate park for its skateboarders.", ["Skateboarding should be banned in Millbrook.", "The library steps should be repaired.", "Granger has a better library than Millbrook."], "The last sentence states the claim directly."],
    ["evidence", "Which sentence gives evidence from another town?", "Nearby Granger built a park three years ago, and its library reports far fewer scratches and complaints since then.", ["Right now, skateboarders in Millbrook have nowhere to go.", "Some people worry about the cost.", "Millbrook should give its skaters a place of their own."], "The Granger example is evidence that a skate park works."],
    ["structure", "How does the author respond to people who worry about cost?", "By suggesting an unused paved court that would be cheaper to convert", ["By saying cost does not matter", "By asking skaters to pay for the park", "By ignoring the concern"], "The author answers the counterargument with the tennis court idea."],
  ]),
  P("p04", "Morning Market", "poem", 1, [
    "The baker stacks his loaves like stones,",
    "still warm enough to steam;",
    "the flower seller hums alone",
    "and trims each yellow stem.",
    "",
    "A boy with coins clenched in his fist",
    "decides on plums, then pears;",
    "the whole street wakes up, sweet with mist,",
    "and climbs the morning stairs.",
  ], [
    ["mood", "What mood does the poem create?", "calm and cheerful", ["tense and frightening", "angry and bitter", "lonely and hopeless"], "Warm bread, humming, sweet mist and waking streets create a calm, pleasant mood."],
    ["word", "The phrase *like stones* compares the loaves to stones because they are", "piled up in solid, rounded shapes", ["too hard to eat", "very cold", "thrown at customers"], "The baker stacks the loaves; the comparison is about shape and stacking, not taste."],
    ["infer", "What can you infer about the boy?", "He is having trouble choosing what to buy.", ["He has no money.", "He works for the baker.", "He is lost in the market."], "He *decides on plums, then pears*, changing his mind."],
  ]),
  P("p05", "The Borrowed Bicycle", "narrative", 1, [
    "Theo borrowed his sister's red bicycle without asking. He told himself he would be back before she noticed.",
    "At the bottom of Pine Hill, the chain slipped off. Theo pushed the bike home, his face hot, rehearsing excuses. Maybe he would say a neighbour had moved it. Maybe he would say it was already broken.",
    "When he reached the garage, his sister was waiting with her arms folded. Theo opened his mouth to tell a lie, then closed it. \"I took it,\" he said. \"The chain came off. I'm sorry.\" She studied him for a long moment. Then she grabbed a rag. \"Come on,\" she said. \"I'll show you how to fix it.\"",
  ], [
    ["theme", "Which statement best expresses a theme of the story?", "Telling the truth can repair trust even after a mistake.", ["Bicycles are dangerous on hills.", "Older sisters are always strict.", "It is easy to make up excuses."], "Theo's honesty leads his sister to help rather than punish him."],
    ["character", "How does Theo change during the story?", "He goes from planning excuses to admitting the truth.", ["He goes from honest to dishonest.", "He learns to ride a bicycle for the first time.", "He becomes angry with his sister."], "He rehearses lies but then confesses."],
    ["evidence", "Which detail shows that Theo felt guilty while walking home?", "Theo pushed the bike home, his face hot, rehearsing excuses.", ["Theo borrowed his sister's red bicycle without asking.", "Then she grabbed a rag.", "At the bottom of Pine Hill, the chain slipped off."], "A hot face and rehearsed excuses show guilt."],
    ["pov", "From what point of view is the story told?", "third-person limited, mostly following Theo's thoughts", ["first person, narrated by Theo", "first person, narrated by his sister", "second person, addressing the reader as you"], "The narrator uses *he* and shares Theo's thoughts."],
  ]),
  P("p06", "Tide Pools", "informational", 1, [
    "Twice a day, the ocean pulls back from rocky shores at low tide. It leaves behind small pools of seawater trapped in the rocks. These tide pools are home to some of the toughest creatures on Earth.",
    "Life in a tide pool is hard. When the tide is out, the sun can heat the water, and rain can make it less salty. When the tide comes in, waves pound the rocks. Animals such as sea stars, snails and anemones survive by clinging tightly to stone or hiding in cracks.",
    "If you visit a tide pool, look but do not take anything home. Step only on bare rock, and gently put back any stone you lift. A pool that took years to fill with life can be damaged in a single afternoon.",
  ], [
    ["main", "What is the main idea of the second paragraph?", "Tide pool animals must survive harsh, changing conditions.", ["Tide pools are good places to swim.", "Sea stars are the largest tide pool animals.", "Rain never falls near the ocean."], "The paragraph lists heat, changing saltiness and pounding waves."],
    ["purpose", "Why does the author include the last paragraph?", "To explain how visitors can protect tide pools", ["To describe how tides are formed", "To list every animal in a tide pool", "To argue that tide pools should be closed"], "It gives rules for respectful visiting."],
    ["word", "In the passage, *clinging* most nearly means", "holding on tightly", ["swimming quickly", "eating slowly", "changing colour"], "Animals survive by clinging tightly to stone."],
  ]),
  P("p07", "Lost and Found Day", "memoir", 1, [
    "In sixth grade, our school held Lost and Found Day every June. The janitor dumped a whole year of forgotten things onto the gym floor: a mountain of jackets, single mittens, water bottles and one trumpet that nobody ever claimed.",
    "I went looking for my blue scarf. Instead, I found the library book I had sworn I returned in October. My face burned. I had argued with the librarian for five minutes about that book.",
    "The next morning, I carried it to the library with a note that said, simply, \"You were right.\" Mrs. Abara read it, smiled, and stamped the card. She never mentioned the argument again, and I never forgot how good it felt to admit I was wrong.",
  ], [
    ["pov", "Who is narrating this memoir?", "the author, looking back on something that happened in sixth grade", ["the janitor of the school", "Mrs. Abara, the librarian", "an outside narrator who knows everyone's thoughts"], "The narrator uses *I* and tells about his or her own past."],
    ["infer", "Why did the narrator's face burn after finding the book?", "The narrator felt embarrassed about the earlier argument.", ["The gym was very hot.", "The book was damaged.", "The narrator was angry at the janitor."], "The narrator had insisted the book was returned and now knew it was not."],
    ["theme", "What lesson does the narrator take from the experience?", "Admitting a mistake can feel better than defending it.", ["Always label your scarf.", "Librarians never forgive late books.", "Lost and Found Day should be cancelled."], "The final sentence states how good it felt to admit being wrong."],
  ]),
  P("p08", "The Map in the Attic", "narrative", 2, [
    "The map was folded inside a cookbook, between a recipe for plum cake and a grocery list from 1974. Ines spread it on the attic floor. Someone had drawn their farm in faded ink: the barn, the creek, the crooked oak. Beside the oak was a small black X.",
    "\"Treasure,\" whispered her cousin Dev.",
    "They dug beneath the oak all afternoon. Their shovels struck roots, rocks and, finally, a rusted tin. Inside lay a stack of letters tied with string and a photograph of a young woman laughing in the creek. On the back, in the same faded ink, someone had written, \"So you'll remember who planted the tree.\"",
    "Dev looked disappointed. Ines did not. She held the photograph up beside the oak, now taller than the house, and thought it was the best treasure she could imagine.",
  ], [
    ["theme", "Which statement best expresses the theme?", "Family history can be more valuable than money.", ["Digging holes is hard work.", "Maps are always accurate.", "Old cookbooks contain hidden recipes."], "Ines treasures the letters and photograph more than gold."],
    ["character", "How do Ines and Dev react differently to the tin's contents?", "Dev is disappointed, but Ines values the letters and photograph.", ["Both are disappointed.", "Ines is angry, but Dev is excited.", "Both decide to bury the tin again."], "The final paragraph contrasts their reactions."],
    ["infer", "What can the reader infer about the young woman in the photograph?", "She planted the oak tree many years ago.", ["She drew the map yesterday.", "She is Dev's sister.", "She hid money in the tin."], "The note says the tin will help them remember who planted the tree."],
    ["structure", "Why does the author mention that the oak is now taller than the house?", "To show how much time has passed since the tree was planted", ["To explain why the map was wrong", "To suggest the house is in danger", "To describe the weather on the farm"], "A tree grows that tall only over many decades."],
  ]),
  P("p09", "Volcanoes Under the Sea", "informational", 2, [
    "When people imagine volcanoes, they usually picture a smoking mountain on land. Yet most of Earth's volcanic activity happens where no one can see it: deep under the ocean.",
    "Along the middle of the ocean floor run long chains of underwater mountains called mid-ocean ridges. Here, the plates that make up Earth's crust slowly pull apart. Melted rock rises to fill the gap, cools in the cold seawater and forms new ocean floor.",
    "Some underwater volcanoes grow tall enough to break the surface. Over many thousands of years, eruptions can build entire islands. Scientists study these hidden volcanoes with robot submarines, because the crushing pressure and darkness make the deep sea dangerous for human divers.",
  ], [
    ["main", "What is the central idea of the passage?", "Much of Earth's volcanic activity takes place on the ocean floor.", ["Volcanoes on land are more dangerous than those at sea.", "Robot submarines were invented to find treasure.", "Islands are formed only by earthquakes."], "The passage focuses on undersea volcanoes and their effects."],
    ["evidence", "Which sentence explains how new ocean floor forms?", "Melted rock rises to fill the gap, cools in the cold seawater and forms new ocean floor.", ["Yet most of Earth's volcanic activity happens where no one can see it: deep under the ocean.", "Some underwater volcanoes grow tall enough to break the surface.", "When people imagine volcanoes, they usually picture a smoking mountain on land."], "This sentence describes the process directly."],
    ["structure", "How does the first paragraph introduce the topic?", "It contrasts a common idea about volcanoes with a surprising fact.", ["It tells a story about a famous eruption.", "It defines the word volcano using a dictionary.", "It lists steps in a science experiment."], "*Yet* signals the shift from what people imagine to what is true."],
  ]),
  P("p10", "Weekends Should Be Homework-Free", "argument", 2, [
    "Students spend about thirty hours a week in class. When Friday arrives, many still face a stack of worksheets. Our school should adopt a simple rule: no homework assigned over the weekend.",
    "Rest is not laziness. Students who have time to sleep, play sports and see family return on Monday with more energy and focus. A weekend free of assignments also lets students pursue interests that school cannot offer, from building model rockets to learning to cook.",
    "Critics argue that students will forget what they learned. But two days is a short break, and teachers can review on Monday morning. Other schools that tried homework-free weekends report that grades stayed the same while stress went down. If grades hold steady and students are happier, the choice is clear.",
  ], [
    ["main", "What is the author's claim?", "The school should not assign homework over weekends.", ["Students should go to school on Saturdays.", "Homework should be longer on weekdays.", "Teachers should stop giving tests."], "The first paragraph states the rule the author wants."],
    ["compare", "Which sentence presents an opposing view?", "Critics argue that students will forget what they learned.", ["Rest is not laziness.", "Students spend about thirty hours a week in class.", "If grades hold steady and students are happier, the choice is clear."], "The author names the critics' concern before rebutting it."],
    ["evidence", "Which sentence best supports the claim that the policy does not hurt learning?", "Other schools that tried homework-free weekends report that grades stayed the same while stress went down.", ["Rest is not laziness.", "When Friday arrives, many still face a stack of worksheets.", "Students spend about thirty hours a week in class."], "Steady grades are evidence that learning was not harmed."],
    ["tone", "Which word best describes the author's tone?", "confident", ["sarcastic", "uncertain", "mournful"], "The author states the claim firmly and ends with *the choice is clear*."],
  ]),
  P("p11", "First Snow", "poem", 2, [
    "Overnight the world forgot its edges.",
    "The fence became a soft white line,",
    "the car a sleeping animal,",
    "the bird bath full of nothing but sky.",
    "",
    "My brother presses his face to the window",
    "and breathes a cloud on the glass.",
    "He draws a door in it",
    "and asks me where it goes.",
  ], [
    ["word", "What does the line *Overnight the world forgot its edges* suggest?", "Snow covered everything, softening the shapes of objects.", ["The world was destroyed in the night.", "Everyone in town lost their memory.", "The fence was removed by a neighbour."], "The following lines show sharp objects turned soft and rounded."],
    ["mood", "What mood does the poem create?", "quiet wonder", ["fear and panic", "boredom", "anger"], "The soft images and the brother's question create a hushed, wondering feeling."],
    ["infer", "What does the brother's question in the last line suggest about him?", "He is imaginative and curious.", ["He is frightened of the snow.", "He wants to leave home.", "He is angry at the speaker."], "Drawing a door and asking where it goes shows imagination."],
  ]),
  P("p12", "The Clockmaker's Apprentice", "narrative", 2, [
    "For three months, Jonah swept the floor of Mr. Sato's clock shop and was not allowed to touch a single gear. \"Watch,\" Mr. Sato said, whenever Jonah reached for a screwdriver. \"Just watch.\"",
    "So Jonah watched. He learned the clicks of a healthy escapement and the faint grinding of a dry spring. He learned which customers wanted a repair and which just wanted to talk about their late husbands' pocket watches.",
    "One rainy afternoon, an old woman brought in a silent mantel clock. Mr. Sato was out. Jonah listened to it for a long time, then opened the back, found the bent tooth on one gear, and straightened it. When Mr. Sato returned, the clock was ticking. He listened, nodded once, and handed Jonah a screwdriver of his own.",
  ], [
    ["theme", "Which theme does the story develop?", "Patient observation can be a powerful way to learn.", ["Clocks are too complicated to fix.", "Apprentices should ignore their teachers.", "Rainy days are bad for business."], "Jonah's months of watching let him fix the clock alone."],
    ["character", "What does Mr. Sato's final action show?", "He now trusts Jonah to work on clocks.", ["He is angry that Jonah touched the clock.", "He wants Jonah to stop working.", "He plans to sell the shop."], "Giving Jonah his own screwdriver is a sign of trust."],
    ["evidence", "Which sentence shows that Jonah learned from watching?", "He learned the clicks of a healthy escapement and the faint grinding of a dry spring.", ["For three months, Jonah swept the floor of Mr. Sato's clock shop and was not allowed to touch a single gear.", "Mr. Sato was out.", "One rainy afternoon, an old woman brought in a silent mantel clock."], "It lists specific knowledge Jonah gained by listening."],
  ]),
  P("p13", "The Hidden Network Beneath the Forest", "informational", 2, [
    "Walk through a forest and you will see trees, ferns and maybe a few mushrooms. What you will not see is the vast web of fungus threads spreading through the soil under your feet.",
    "These threads, called mycelium, wrap around the roots of many trees. The partnership helps both sides. The fungus gathers water and minerals from the soil and passes some to the tree. In return, the tree shares sugars it makes from sunlight.",
    "Researchers have found that these networks can link several trees together. Some studies suggest that nutrients can move from one tree to another through the fungus, although scientists still debate how important this sharing is. What is clear is that a healthy forest depends on far more than what grows above the ground.",
  ], [
    ["main", "What is the central idea of the passage?", "Underground fungus networks play an important role in forest health.", ["Mushrooms are poisonous and should be avoided.", "Trees can survive without soil.", "Forests are mostly made of ferns."], "The passage explains how mycelium supports trees."],
    ["word", "In paragraph 2, *partnership* refers to", "an arrangement in which the fungus and tree both benefit", ["a business owned by two scientists", "a fight between two kinds of trees", "a type of mushroom"], "The next sentence says the partnership helps both sides."],
    ["evidence", "Which sentence shows that scientists do not fully agree about the networks?", "Some studies suggest that nutrients can move from one tree to another through the fungus, although scientists still debate how important this sharing is.", ["These threads, called mycelium, wrap around the roots of many trees.", "The partnership helps both sides.", "What is clear is that a healthy forest depends on far more than what grows above the ground."], "*Still debate* shows disagreement."],
    ["purpose", "Why does the author mention that scientists still debate the sharing?", "To be accurate about what is known and what is uncertain", ["To prove that fungus networks do not exist", "To make the reader distrust all science", "To change the topic to mushrooms"], "The author separates established facts from open questions."],
  ]),
  P("p14", "Two Views: School Uniforms", "compare", 2, [
    "Writer A: Uniforms remove a daily source of pressure. When everyone wears the same navy shirt, no one is judged for owning last year's sneakers. Families also save money, since a few uniform sets cost less than a closet of trendy clothes. School is for learning, and uniforms keep the focus there.",
    "Writer B: Clothing is one of the few ways students can express who they are. Taking that away does not erase differences; students will simply compete over shoes, bags and haircuts instead. Uniforms can also be expensive for families who must buy special items from one supplier. Schools should teach respect for differences, not hide them.",
  ], [
    ["compare", "On which point do the writers directly disagree?", "whether uniforms reduce competition among students", ["whether school is important", "whether students should attend school", "whether navy is a nice colour"], "Writer A says uniforms remove pressure; Writer B says competition moves to other items."],
    ["compare", "How do the writers use the issue of cost?", "Writer A says uniforms save money, while Writer B says they can be expensive.", ["Both writers say uniforms are free.", "Neither writer mentions cost.", "Both say uniforms save money."], "Each writer uses cost to support the opposite side."],
    ["main", "What is Writer B's main claim?", "Schools should allow students to express themselves through clothing.", ["Uniforms should be cheaper.", "Students should wear sneakers.", "Haircuts should be regulated."], "Writer B argues that clothing is self-expression and schools should respect differences."],
  ]),
  P("p15", "The Last Ferry", "narrative", 3, [
    "The last ferry of the season left the island at four o'clock, and Hana was not on it. She watched it shrink into a white speck from the top of the cliff path, her suitcase still packed in her grandmother's hallway.",
    "All summer she had counted the days until she could go back to the city, to her friends and her phone signal and streets that did not smell of seaweed. But that morning her grandmother had stumbled on the porch steps, and the doctor said she should not be alone for a few weeks.",
    "Hana had expected to feel trapped. Instead, as the wind pulled at her jacket and the gulls wheeled overhead, she felt something she could not name. She turned and walked back toward the house, where a light was already burning in the kitchen window.",
  ], [
    ["infer", "Why did Hana stay on the island?", "She stayed to look after her injured grandmother.", ["She missed the ferry by accident.", "She was afraid of boats.", "She wanted to watch the gulls."], "The grandmother fell and should not be alone."],
    ["character", "How do Hana's feelings change by the end?", "She expected to feel trapped but feels an unexpected calm or belonging.", ["She becomes furious and runs away.", "She decides she hates the island.", "She feels exactly as she did at the start of the summer."], "The last paragraph contrasts what she expected with what she felt."],
    ["mood", "What mood does the final paragraph create?", "reflective and hopeful", ["terrifying and violent", "silly and playful", "bitter and resentful"], "The wind, gulls and warm kitchen light create a quiet, hopeful feeling."],
    ["structure", "What is the effect of beginning the story with the ferry leaving?", "It creates curiosity about why Hana is not on board.", ["It explains how ferries work.", "It reveals the ending of the story.", "It describes the grandmother's injury."], "Readers want to know why she stayed."],
  ]),
  P("p16", "How Every Map Distorts", "informational", 3, [
    "The Earth is round, but most maps are flat. Turning a curved surface into a flat one is like trying to flatten an orange peel without tearing it: something has to stretch.",
    "One famous world map, the Mercator projection, was designed in 1569 to help sailors. It keeps directions accurate, which made it valuable for navigation. The price is size. Lands far from the equator appear much larger than they really are. On a Mercator map, Greenland looks about as large as Africa, yet Africa is roughly fourteen times bigger.",
    "Other projections keep areas accurate but bend shapes, or balance several kinds of distortion. No flat map is perfect. The best map depends on the question you want to answer.",
  ], [
    ["main", "What is the central idea of the passage?", "All flat maps distort the Earth in some way, so mapmakers must choose trade-offs.", ["The Mercator map is the only accurate map.", "Greenland is larger than Africa.", "Sailors no longer need maps."], "The passage ends: no flat map is perfect."],
    ["evidence", "Which sentence gives a specific example of distortion?", "On a Mercator map, Greenland looks about as large as Africa, yet Africa is roughly fourteen times bigger.", ["The Earth is round, but most maps are flat.", "No flat map is perfect.", "It keeps directions accurate, which made it valuable for navigation."], "It compares how the map shows two places with their true sizes."],
    ["structure", "Why does the author compare a map to an orange peel?", "To help readers picture why flattening a sphere causes stretching", ["To suggest that maps are made of fruit", "To show that oranges are round", "To explain how sailors ate on long voyages"], "The analogy makes an abstract problem concrete."],
    ["word", "In paragraph 2, *the price is size* means", "the map gains accurate directions but loses accurate sizes", ["the map costs a lot of money", "larger maps are more expensive", "sailors paid for maps by size"], "*Price* here means what is given up."],
  ]),
  P("p17", "Save the Carnegie Street Library", "speech", 3, [
    "Members of the council, thank you for hearing me. I am fourteen years old, and I have had a library card at Carnegie Street since I was four.",
    "You have been told that the branch is old, that the roof leaks, that a new building downtown would be more efficient. All of that may be true. But efficiency is not the only thing a library offers. For the kids on my block, Carnegie Street is the only place within walking distance where we can do homework with free internet, where it is quiet, where an adult knows our names.",
    "A downtown building is two bus rides away. For many families, that might as well be another city. Fix the roof. Keep the doors open. Do not make us choose between a library that is efficient and a library that we can actually reach.",
  ], [
    ["purpose", "What is the speaker's main purpose?", "To persuade the council to keep the neighbourhood library open", ["To inform listeners about the history of libraries", "To entertain the council with a funny story", "To complain about bus schedules"], "The speech ends with direct requests: fix the roof, keep the doors open."],
    ["structure", "How does the speaker handle the council's reasons for closing the branch?", "She admits they may be true, then argues they miss something more important.", ["She says the council is lying.", "She ignores them completely.", "She agrees the library should close."], "*All of that may be true. But...* concedes and then rebuts."],
    ["tone", "Which best describes the speaker's tone?", "respectful but urgent", ["mocking and rude", "cheerful and carefree", "bored and distant"], "She thanks the council but presses her demands strongly."],
    ["evidence", "Which sentence best supports her point that the new library would be hard to reach?", "A downtown building is two bus rides away.", ["Members of the council, thank you for hearing me.", "Fix the roof.", "All of that may be true."], "Two bus rides shows distance."],
  ]),
  P("p18", "Grandfather's Hands", "poem", 3, [
    "His hands were maps of every job he'd done:",
    "a white scar from the cannery knife,",
    "a thumbnail split by a hammer in the sun,",
    "knuckles thick from forty years of life",
    "",
    "on boats that did not care if he was tired.",
    "Now they rest on the blanket, still and pale,",
    "and I hold one, remembering how they fired",
    "a paper boat for me to sail.",
  ], [
    ["word", "What does the metaphor *His hands were maps* suggest?", "His hands show the history of his working life.", ["He was a mapmaker.", "His hands were covered in ink.", "He often got lost."], "The scars and marks record the jobs he did."],
    ["mood", "What is the mood of the second stanza?", "tender and sad", ["joyful and excited", "angry and violent", "humorous"], "The still, pale hands and the memory create tenderness and sorrow."],
    ["infer", "What can the reader infer about the grandfather now?", "He is old and possibly ill or near death.", ["He is about to go fishing.", "He is a young man.", "He is building a boat."], "His hands rest *still and pale* on a blanket."],
    ["structure", "How does the poem's focus shift between the stanzas?", "From the grandfather's working past to his present stillness and a shared memory", ["From summer to winter", "From the city to the countryside", "From the speaker's childhood to the speaker's job"], "Stanza 1 lists past jobs; stanza 2 shows him resting now."],
  ]),
  P("p19", "The Robotics Tryout", "narrative", 3, [
    "Kofi's robot was supposed to stack three blocks in under a minute. In practice it had done it in forty seconds. In the tryout, in front of the whole team, it picked up the first block, spun in a slow circle, and dropped it on the judge's shoe.",
    "Laughter rippled through the gym. Kofi wanted to vanish. Instead, he crouched beside the robot, unplugged the cable, and found a loose wire in the arm. \"Can I have thirty seconds?\" he asked.",
    "The captain, a tall eighth grader named Elena, checked the clock. \"Twenty,\" she said. Kofi pressed the wire back into place and restarted. This time the robot stacked all three blocks in fifty-two seconds. Nobody laughed. Elena wrote something on her clipboard and said, \"We need people who fix things under pressure.\"",
  ], [
    ["theme", "Which theme is best supported by the story?", "How you respond to failure can matter more than the failure itself.", ["Robots always break during tests.", "Older students are unkind to younger ones.", "Winning is the only thing that matters."], "Elena values Kofi's calm repair, not the first failed attempt."],
    ["infer", "What does Elena's final comment suggest?", "Kofi is likely to make the team.", ["Kofi is being asked to leave.", "Elena plans to fix the robot herself.", "The tryout has been cancelled."], "She praises the exact skill Kofi showed."],
    ["evidence", "Which sentence shows that Kofi did not give up?", "Instead, he crouched beside the robot, unplugged the cable, and found a loose wire in the arm.", ["Kofi wanted to vanish.", "Laughter rippled through the gym.", "In practice it had done it in forty seconds."], "He takes action to find the problem."],
  ]),
  P("p20", "Why Teenagers Stay Up Late", "informational", 3, [
    "Parents often blame phones when teenagers cannot fall asleep before midnight. Screens can make the problem worse, but biology plays a large role too.",
    "During adolescence, the body's internal clock shifts later. The hormone melatonin, which signals that it is time to sleep, is released later at night than it was in childhood. As a result, many teens simply do not feel sleepy at nine or ten o'clock.",
    "Health experts recommend that teenagers get about eight to ten hours of sleep each night. When school starts early, that becomes nearly impossible for a body that will not settle until late. This is one reason some school districts have experimented with later start times.",
  ], [
    ["main", "What is the central idea of the passage?", "Biological changes help explain why teenagers tend to fall asleep late.", ["Phones are the only reason teens stay up late.", "Teenagers need less sleep than children.", "Schools should start at noon."], "The passage focuses on the shift in the internal clock."],
    ["evidence", "Which sentence explains a biological cause?", "The hormone melatonin, which signals that it is time to sleep, is released later at night than it was in childhood.", ["Parents often blame phones when teenagers cannot fall asleep before midnight.", "This is one reason some school districts have experimented with later start times.", "Screens can make the problem worse, but biology plays a large role too."], "It names a hormone and its timing."],
    ["structure", "How is the passage mainly organized?", "cause and effect", ["chronological order of a story", "a list of unrelated facts", "a comparison of two cities"], "It explains causes (clock shift) and effects (late sleep, early school problems)."],
  ]),
  P("p21", "Two Views: Video Games in the Classroom", "compare", 3, [
    "Writer A: Well-designed educational games give instant feedback. A student who solves a fraction puzzle wrong sees the bridge collapse and tries again, without waiting days for a graded worksheet. Games also reward persistence; players accept failing a level ten times in a way they rarely accept failing a quiz. Teachers should use games as one tool among many.",
    "Writer B: Games can be fun, but fun is not the same as learning. Many classroom games reward speed and clicking rather than careful thinking, and students quickly learn to game the system. Reading a challenging book or working through a proof builds patience that flashy rewards can undermine. Schools should be cautious before handing over class time to screens.",
  ], [
    ["compare", "What do both writers agree on?", "Games can be engaging for students.", ["Games should replace all books.", "Games always improve test scores.", "Teachers should never use screens."], "Writer A praises games' appeal; Writer B admits they *can be fun*."],
    ["compare", "How does Writer B respond to the idea that games teach persistence?", "Writer B argues that games may reward speed instead, while harder tasks build real patience.", ["Writer B agrees completely.", "Writer B says persistence is not important.", "Writer B does not discuss patience at all."], "Writer B contrasts flashy rewards with patience built by challenging work."],
    ["evidence", "Which sentence from Writer A supports the claim about feedback?", "A student who solves a fraction puzzle wrong sees the bridge collapse and tries again, without waiting days for a graded worksheet.", ["Games can be fun, but fun is not the same as learning.", "Teachers should use games as one tool among many.", "Schools should be cautious before handing over class time to screens."], "The collapsing bridge is an example of instant feedback."],
  ]),
  P("p22", "The Orchard in Winter", "narrative", 4, [
    "After her father's death, Lucia's mother wanted to sell the orchard. \"Apples do not pay the electric bill,\" she said, and she was right. For three winters the trees had produced more debt than fruit.",
    "Lucia walked the rows in January, when the branches were bare and black against the snow. Her father had pruned them every winter, cutting away what looked healthy to Lucia's young eyes. She had asked him once why he hurt the trees. \"I'm not hurting them,\" he had said. \"I'm deciding where the fruit will go.\"",
    "She found his pruning shears in the shed, rust on the hinge. She did not know yet whether she could save the orchard. But she knew where to begin. She oiled the shears, chose the first tree, and cut.",
  ], [
    ["theme", "Which statement best expresses a theme of the story?", "Growth sometimes requires painful choices about what to cut away.", ["Orchards are always profitable.", "Winter is the best season for apples.", "Children should not use sharp tools."], "Pruning, and the father's explanation, suggest that cutting enables growth."],
    ["infer", "What does Lucia's final action suggest?", "She has decided to try to continue her father's work.", ["She plans to sell the orchard immediately.", "She is angry at the trees.", "She wants to become a doctor."], "She picks up his shears and begins pruning."],
    ["word", "In the father's words, *I'm deciding where the fruit will go* suggests that pruning", "directs the tree's energy toward producing fruit in chosen places", ["destroys the tree", "picks the apples", "moves the tree to a new field"], "Cutting some branches shapes where the tree grows fruit."],
    ["structure", "Why does the author include the memory of Lucia's conversation with her father?", "It explains the meaning of pruning and connects it to Lucia's choice.", ["It shows that her father was cruel to trees.", "It describes the price of electricity.", "It introduces a new character who will buy the orchard."], "The flashback gives the symbolic meaning of the final action."],
  ]),
  P("p23", "Does Old Glass Flow?", "informational", 4, [
    "A popular story claims that glass is a slow-moving liquid. As proof, people point to the windows of very old buildings, which are often thicker at the bottom than at the top. Over centuries, the story goes, the glass has slowly sagged downward.",
    "The story is appealing, but it does not hold up. Before modern methods, window glass was made by spinning molten glass into a large disk, which came out uneven in thickness. Glaziers often installed the panes with the heavier edge at the bottom for stability, though some panes were placed thick edge up.",
    "Calculations also show that glass at room temperature flows so slowly that noticeable sagging would take far longer than the age of the universe. Glass is better described as an amorphous solid: rigid like a solid, but without the orderly crystal structure of materials like ice or salt.",
  ], [
    ["main", "What is the central idea of the passage?", "Old windows are uneven because of how they were made, not because glass flows.", ["Glass is a liquid that slowly drips.", "Old buildings should replace their windows.", "Ice and salt are types of glass."], "The passage rejects the myth and gives the real cause."],
    ["evidence", "Which detail best undermines the idea that gravity caused the thick bottoms?", "Glaziers often installed the panes with the heavier edge at the bottom for stability, though some panes were placed thick edge up.", ["A popular story claims that glass is a slow-moving liquid.", "The story is appealing, but it does not hold up.", "Glass is better described as an amorphous solid: rigid like a solid, but without the orderly crystal structure of materials like ice or salt."], "Panes installed thick edge up could not be explained by sagging."],
    ["structure", "How does the author organize the passage?", "by presenting a common belief and then refuting it with evidence", ["by telling the history of one building from start to finish", "by comparing two famous scientists", "by giving step-by-step instructions for making glass"], "Paragraph 1 states the myth; paragraphs 2 and 3 disprove it."],
    ["word", "As used in the passage, *amorphous* most nearly means", "without a regular structure or shape", ["extremely hot", "transparent", "easily broken"], "It is explained as lacking an orderly crystal structure."],
  ]),
  P("p24", "In Defense of Boredom", "argument", 4, [
    "We treat boredom as a problem to be solved, usually with a screen. A line at the grocery store, a long car ride, a quiet afternoon: each becomes a gap to fill with videos and messages. I want to argue that we are filling something valuable.",
    "Boredom is uncomfortable precisely because it pushes us to look for something to do. Without an instant distraction, the mind starts to wander, to make plans, to notice. Many of my best ideas, including the topic of this essay, arrived while I was staring out a bus window with a dead phone battery.",
    "I am not suggesting we throw our phones into the sea. But we might leave a few gaps unfilled. The next time you feel bored, try waiting five minutes before reaching for entertainment. You may be surprised by what your own mind offers.",
  ], [
    ["main", "What is the author's central claim?", "Boredom has value, so we should not always rush to escape it.", ["Phones should be banned everywhere.", "Grocery stores should play music.", "Bus rides are a waste of time."], "The author argues we are filling *something valuable*."],
    ["tone", "Which word best describes the author's tone in the final paragraph?", "gently persuasive", ["furious", "despairing", "sarcastic"], "The author makes a modest suggestion and adds a light joke about phones."],
    ["evidence", "Which sentence uses personal experience as support?", "Many of my best ideas, including the topic of this essay, arrived while I was staring out a bus window with a dead phone battery.", ["We treat boredom as a problem to be solved, usually with a screen.", "I am not suggesting we throw our phones into the sea.", "You may be surprised by what your own mind offers."], "The author describes something that happened to him or her."],
    ["purpose", "Why does the author say *I am not suggesting we throw our phones into the sea*?", "To show the argument is reasonable and avoid seeming extreme", ["To describe an actual event", "To persuade readers to recycle phones", "To change the topic to ocean pollution"], "It acknowledges limits and anticipates an objection."],
  ]),
  P("p25", "Harbor at Dusk", "poem", 4, [
    "The fishing boats come home like tired dogs,",
    "nosing the dock, their engines muttering low.",
    "Gulls argue over scraps along the logs;",
    "the tide pulls back, reluctant, slow.",
    "",
    "A man coils rope the way his father did,",
    "the same three loops, the same knot at the end.",
    "The lighthouse wakes. Its single eye is hid,",
    "then open, then hid, like a blinking friend.",
  ], [
    ["word", "What effect does the simile *like tired dogs* have?", "It makes the boats seem weary and familiar, returning home after work.", ["It suggests the boats are dangerous.", "It shows that dogs live on the boats.", "It describes the colour of the water."], "Tired dogs nosing home suggests weariness and comfort."],
    ["infer", "What does the line about the man coiling rope suggest?", "Traditions and skills are passed down through generations.", ["He is learning to tie knots for the first time.", "He is about to leave the harbour forever.", "He dislikes his father."], "He does it *the way his father did*."],
    ["mood", "What is the overall mood of the poem?", "peaceful and nostalgic", ["frantic and chaotic", "menacing", "bitterly angry"], "Slow tides, familiar routines and a friendly lighthouse create calm."],
  ]),
  P("p26", "The Interview", "narrative", 4, [
    "\"Tell me about a time you failed,\" said the woman behind the desk.",
    "Ravi had prepared for this. He had a story about missing a deadline, then working all weekend to fix it, a story that ended with him looking responsible and slightly heroic. He opened his mouth to tell it.",
    "Instead he heard himself say, \"Last spring I quit the swim team in the middle of the season. I told everyone it was because of my grades. It wasn't. I was afraid of losing.\"",
    "The woman put down her pen. For the first time since he had walked in, she looked genuinely interested. \"And what did you do about it?\"",
    "Ravi took a breath. \"I'm back on the team,\" he said. \"I lose a lot. I'm getting used to it.\"",
  ], [
    ["character", "What do Ravi's words reveal about him?", "He is willing to be honest about his weaknesses.", ["He enjoys lying in interviews.", "He has never failed at anything.", "He is angry at the interviewer."], "He abandons his rehearsed story for a true, unflattering one."],
    ["infer", "Why does the interviewer put down her pen?", "Ravi's honest answer surprises and interests her.", ["She is bored and wants to leave.", "She has finished writing his application.", "She disapproves of swimming."], "She looks genuinely interested for the first time."],
    ["structure", "How does the author create tension in the second paragraph?", "By showing Ravi's prepared answer just before he says something different", ["By describing a storm outside the window", "By revealing the interview's result", "By switching to the interviewer's point of view"], "We expect the rehearsed story, and then he surprises us."],
    ["theme", "Which theme does the passage suggest?", "Honest vulnerability can be more impressive than a polished image.", ["Swimming is harder than interviewing.", "It is best never to quit anything.", "Grades matter more than sports."], "His true story earns more interest than the heroic one would have."],
  ]),
  P("p27", "The Printing Press and the Spread of Ideas", "informational", 4, [
    "Before the middle of the fifteenth century, most books in Europe were copied by hand. A single Bible could take a skilled scribe more than a year to produce, so books were rare and expensive.",
    "Around 1440, Johannes Gutenberg developed a press that used movable metal type. Individual letters could be arranged into pages, inked and pressed onto paper again and again. A print shop could now produce hundreds of copies of a text in the time a scribe made one.",
    "The effects reached far beyond the print shop. Pamphlets carried arguments about religion and politics to wide audiences. Scientists could share findings accurately, since every copy matched. Over the following centuries, as books became cheaper, more people learned to read. Historians often describe the press as one of the inventions that shaped the modern world.",
  ], [
    ["main", "What is the central idea of the passage?", "The printing press made texts far easier to produce, which transformed how ideas spread.", ["Scribes were better than printers.", "Gutenberg wrote the first Bible.", "Pamphlets were only about science."], "The passage traces the press from invention to wide effects."],
    ["structure", "How is the passage mainly organized?", "by comparing life before and after an invention and explaining its effects", ["by describing a problem and rejecting all solutions", "by listing definitions in alphabetical order", "by telling a story from one scribe's point of view"], "It moves from before (hand copying) to the invention to its effects."],
    ["evidence", "Which sentence best explains why the press helped science?", "Scientists could share findings accurately, since every copy matched.", ["A single Bible could take a skilled scribe more than a year to produce, so books were rare and expensive.", "Pamphlets carried arguments about religion and politics to wide audiences.", "Around 1440, Johannes Gutenberg developed a press that used movable metal type."], "Matching copies meant accurate sharing."],
  ]),
  P("p28", "To the Graduating Class", "speech", 4, [
    "Graduates, families, teachers: thank you. I was asked to give you advice, which is a strange request to make of someone only four years older than you.",
    "So instead of advice, here is a confession. When I sat where you are sitting, I thought I needed a plan for my whole life. I chose a college major in the spring of senior year the way you might choose a locker combination: quickly, and hoping I would never have to think about it again. I changed it twice.",
    "Here is what I learned. You do not need to know who you will be. You need to know what you are curious about this week, and you need to follow it far enough to find the next question. A life is not a map you draw in advance. It is a trail you discover by walking it. Congratulations. Go walk.",
  ], [
    ["purpose", "What is the speaker's main purpose?", "To encourage graduates not to fear uncertainty about their futures", ["To explain how to choose a locker combination", "To persuade graduates to attend a particular college", "To criticize the teachers"], "The speaker urges following curiosity rather than having a fixed plan."],
    ["word", "What does the metaphor *a trail you discover by walking it* suggest about life?", "Your direction becomes clear as you go, rather than all at once.", ["Hiking is the best career.", "Life is always difficult and steep.", "You should never leave your hometown."], "The contrast with *a map you draw in advance* shows the meaning."],
    ["tone", "Which word best describes the speaker's tone?", "warm and humble", ["harsh and critical", "anxious and fearful", "formal and cold"], "The speaker jokes about being young and offers a confession rather than lecturing."],
    ["structure", "Why does the speaker offer a confession instead of advice?", "To connect with the audience as a peer and make the message more believable", ["To avoid speaking about the topic", "To show that advice is always wrong", "To make the speech shorter"], "The speaker notes being only four years older and shares a personal mistake."],
  ]),
  P("p29", "The Weight of Salt", "narrative", 5, [
    "My mother cooks without measuring. A handful of rice, a pinch of salt, a splash of vinegar until the smell is right. When I asked her to write down the recipe for her fish stew, she laughed as if I had asked her to write down the colour blue.",
    "So I watched her instead, notebook open, trying to catch her hands in words. \"How much salt?\" I asked. She shrugged and sprinkled. \"Enough that it tastes like home.\"",
    "I wrote that down, because I did not know what else to write. Years later, in an apartment two thousand miles away, I tried to make the stew. It was wrong, then less wrong, then, on a cold night in my third winter, almost right. I stood over the pot with the notebook open to that useless, perfect line and understood that she had given me the only measurement that mattered.",
  ], [
    ["theme", "Which theme is developed in the passage?", "Some knowledge passed between generations cannot be fully captured in exact instructions.", ["Cooking without measuring is always a mistake.", "Notebooks are better than memory.", "Moving away from home is easy."], "The narrator learns the recipe through experience, not measurements."],
    ["word", "What does the narrator mean by calling the line *useless, perfect*?", "It gave no exact amount, yet it captured the true goal of the recipe.", ["It was full of spelling errors.", "It was the only line the mother ever wrote.", "It ruined the stew."], "The paradox reflects the line's practical uselessness and emotional truth."],
    ["pov", "How does the first-person point of view shape the passage?", "It lets readers share the narrator's growing understanding and feelings about the mother.", ["It lets readers know the mother's private thoughts.", "It makes the story more objective and distant.", "It allows the narrator to describe events she did not witness."], "We see events through the narrator's reflections."],
    ["structure", "Why does the author move forward *years later* in the last paragraph?", "To show how the narrator finally understands the mother's words through her own experience", ["To introduce a new character", "To explain the history of fish stew", "To reveal that the mother has moved"], "The time jump lets the meaning of the line become clear."],
  ]),
  P("p30", "Urban Heat Islands", "informational", 5, [
    "On a summer afternoon, the center of a large city can be several degrees hotter than the countryside a few miles away. Scientists call this an urban heat island.",
    "The causes are built into the city itself. Asphalt and dark rooftops absorb sunlight and release it as heat, even after sunset. Tall buildings trap warm air and block breezes. Cars, air conditioners and factories add heat of their own. Meanwhile, cities have fewer trees and fields, which cool the air by providing shade and releasing water vapour.",
    "Heat islands are more than an inconvenience. During heat waves, they raise the risk of illness, especially for older adults and people without air conditioning. Cities are responding with cool roofs painted in reflective colours, new parks, and street trees planted in the hottest neighbourhoods first.",
  ], [
    ["main", "What is the central idea of the passage?", "Cities trap and produce extra heat, which creates health risks that cities are working to reduce.", ["Countryside areas are always cooler in winter.", "Air conditioners should be banned.", "Trees cause heat waves."], "The passage defines heat islands, explains causes, and describes responses."],
    ["structure", "What is the main structure of the second paragraph?", "It lists several causes of urban heat islands.", ["It tells a story about one hot day.", "It compares two cities' governments.", "It argues against building parks."], "Asphalt, buildings, machines and lack of trees are listed as causes."],
    ["infer", "Why might cities plant trees in the hottest neighbourhoods first?", "Those areas face the greatest health risks during heat waves.", ["Trees grow faster in heat.", "Those neighbourhoods have the most parks already.", "It is cheaper to plant trees in hot places."], "The passage links heat islands to illness risk."],
    ["evidence", "Which sentence explains why heat islands are a health concern?", "During heat waves, they raise the risk of illness, especially for older adults and people without air conditioning.", ["Scientists call this an urban heat island.", "Tall buildings trap warm air and block breezes.", "Asphalt and dark rooftops absorb sunlight and release it as heat, even after sunset."], "It directly names illness risk."],
  ]),
  P("p31", "The Trouble with Five Stars", "argument", 5, [
    "Online ratings promise to tell us what is good. Before choosing a restaurant, a plumber or even a library book, many of us check the stars. Yet the star system has quietly stopped meaning very much.",
    "Consider how we rate. Many people give five stars to anything that was simply acceptable, because anything less feels like an insult. Others leave reviews only when they are furious. The result is a scale where most businesses cluster near the top and a few angry outliers drag scores down for reasons that may have nothing to do with quality: a late delivery, a rainy day, a misunderstanding.",
    "Defenders of ratings argue that averages smooth out these quirks. Sometimes they do. But an average of exaggerations is still an exaggeration. Instead of trusting the number, read three middle reviews, the ones with three stars. They are usually written by people who noticed both what went right and what went wrong.",
  ], [
    ["main", "What is the author's central claim?", "Star ratings are unreliable, so readers should look closely at moderate reviews instead.", ["Restaurants should not allow reviews.", "Five-star businesses are always the best.", "Angry customers should be ignored."], "The author criticizes ratings and recommends reading three-star reviews."],
    ["compare", "How does the author respond to the defenders' claim that averages smooth out quirks?", "The author partly agrees but argues that averaging exaggerations still produces an exaggeration.", ["The author agrees completely and changes position.", "The author ignores the claim.", "The author says averages are illegal."], "*Sometimes they do. But...* concedes and rebuts."],
    ["tone", "Which word best describes the author's tone?", "skeptical", ["admiring", "terrified", "nostalgic"], "The author questions the value of star ratings throughout."],
    ["evidence", "Which sentence explains why scores may cluster near the top?", "Many people give five stars to anything that was simply acceptable, because anything less feels like an insult.", ["Online ratings promise to tell us what is good.", "Defenders of ratings argue that averages smooth out these quirks.", "They are usually written by people who noticed both what went right and what went wrong."], "It gives the reason for inflated scores."],
  ]),
  P("p32", "Elegy for a Closed Bookshop", "poem", 5, [
    "They've papered over the window where you stood,",
    "where paperbacks leaned like friends against the glass.",
    "The bell above your door, which never could",
    "stay quiet when the slightest wind would pass,",
    "",
    "is silent now, or sold, or in a box.",
    "I used to hide among your poetry shelves",
    "and read whole books for free. The owner's clocks",
    "all ran ten minutes slow. We were ourselves",
    "",
    "in there: the lonely, broke, and overdue.",
    "A phone shop opens Monday. I'll walk past",
    "and wonder where the stories went, and who",
    "will keep the slow clocks running now. Not fast.",
  ], [
    ["mood", "What is the dominant mood of the poem?", "mournful and nostalgic", ["triumphant", "suspenseful", "comic"], "An elegy laments a loss; the speaker remembers the shop fondly."],
    ["word", "Why does the speaker mention that the clocks *ran ten minutes slow*?", "It suggests the shop was a place apart from the hurry of the outside world.", ["It proves the owner was careless with money.", "It explains why the shop closed.", "It shows the speaker was always late."], "Slow clocks fit a refuge where people could linger."],
    ["infer", "Who does *we* refer to in *We were ourselves / in there*?", "the regular visitors who found comfort in the shop", ["the owners of the phone shop", "the speaker's family only", "the authors whose books were sold"], "The next line describes them: the lonely, broke, and overdue."],
    ["theme", "Which statement best expresses a theme of the poem?", "Small community spaces offer belonging that is easily lost to change.", ["Phone shops are more useful than bookshops.", "Reading for free is wrong.", "Clocks should always be accurate."], "The poem mourns the shop as a place where people could be themselves."],
  ]),
  P("p33", "The Understudy", "narrative", 5, [
    "For six weeks Amara learned every line of the lead role, knowing she would probably never say any of them on stage. Understudies are insurance, the director had told her. You hope you never need insurance.",
    "On opening night, twenty minutes before curtain, the lead actor lost her voice. Amara stood in the wings in a costume pinned to fit, her heart drumming so loudly she was sure the front row could hear it. The stage manager squeezed her shoulder. \"You know this,\" he said.",
    "She did know it. Not because she was talented, she would later tell people, but because she had rehearsed alone in her bedroom for six weeks as if tonight were guaranteed. When the lights came up, the first line arrived on its own, as familiar as her name.",
  ], [
    ["theme", "Which theme does the story best support?", "Preparing fully, even without a guaranteed chance, makes success possible when opportunity arrives.", ["Talent matters more than practice.", "Lead actors should never get sick.", "Directors should not use understudies."], "Amara credits her preparation, not talent."],
    ["evidence", "Which sentence best supports the idea that preparation, not talent, carried Amara?", "Not because she was talented, she would later tell people, but because she had rehearsed alone in her bedroom for six weeks as if tonight were guaranteed.", ["The stage manager squeezed her shoulder.", "On opening night, twenty minutes before curtain, the lead actor lost her voice.", "Understudies are insurance, the director had told her."], "It directly explains why she succeeded."],
    ["word", "What does the director mean by calling understudies *insurance*?", "They are a backup in case something goes wrong.", ["They are paid more than other actors.", "They protect the theatre from fire.", "They sell tickets."], "Insurance is protection you hope not to need."],
  ]),
  P("p34", "Two Views: The Four-Day School Week", "compare", 5, [
    "Writer A: Several rural districts have moved to four longer school days with Fridays off. They report savings on buses, heating and substitute teachers, and they say teacher recruitment has improved because the schedule is attractive. Students can use Fridays for jobs, appointments or extra help. When budgets are tight, a four-day week is a practical way to keep schools running.",
    "Writer B: The savings from a four-day week are usually small, often only a few percent of a budget. Meanwhile, the costs fall on families. Parents who work five days must find childcare for younger children, and students who rely on school meals lose a day of food. Some studies have found slight drops in achievement, especially in math. A schedule that helps the budget but hurts the most vulnerable students is not a bargain.",
  ], [
    ["compare", "On what main issue do the writers disagree?", "whether the benefits of a four-day week outweigh its costs", ["whether schools should exist in rural areas", "whether teachers should be paid", "whether math is important"], "A emphasizes savings and recruitment; B emphasizes costs to families and learning."],
    ["compare", "How does Writer B challenge Writer A's argument about savings?", "By arguing that the savings are small compared with the costs to families", ["By claiming four-day weeks cost more in heating", "By agreeing that savings are large", "By ignoring the issue of money"], "Writer B says savings are only a few percent of a budget."],
    ["evidence", "Which detail from Writer B shows a concern about student welfare beyond academics?", "Parents who work five days must find childcare for younger children, and students who rely on school meals lose a day of food.", ["Several rural districts have moved to four longer school days with Fridays off.", "Students can use Fridays for jobs, appointments or extra help.", "Some studies have found slight drops in achievement, especially in math."], "Lost meals and childcare are welfare concerns."],
  ]),
  P("p35", "A Letter to My Twelve-Year-Old Self", "letter", 5, [
    "Dear Me,",
    "You are going to spend most of next year worrying that everyone is watching you. They are not. They are worrying that everyone is watching them. This should be comforting, and someday it will be.",
    "You will quit piano in the spring because you are embarrassed to practise where your friends can hear. You will regret this more than almost anything else on this list. Please, practise anyway. Play badly and loudly. No one remembers the wrong notes except you.",
    "Also: the boy who makes fun of your laugh will apologize in eleventh grade. Accept the apology, but do not change your laugh.",
    "With love and hindsight, You (at twenty-five)",
  ], [
    ["purpose", "What is the writer's main purpose?", "To offer advice and reassurance to her younger self based on experience", ["To complain about piano teachers", "To describe the history of her school", "To persuade readers to take music lessons"], "The letter shares lessons learned with hindsight."],
    ["tone", "Which word best describes the tone of the letter?", "affectionate", ["hostile", "indifferent", "panicked"], "The writer is kind, humorous and caring toward her younger self."],
    ["infer", "What does the writer suggest by saying *do not change your laugh*?", "She should not alter who she is to avoid criticism.", ["She should laugh less in class.", "Her laugh caused her to quit piano.", "She should never accept apologies."], "The laugh stands for her true self."],
  ]),
  P("p36", "The Cartographer's Daughter", "narrative", 6, [
    "My father mapped coastlines for the government, which meant he spent most of my childhood measuring places I would never see. He came home with sunburned ears and rolls of paper that smelled of salt and pencil shavings, and he would spread them across the kitchen table and trace the shorelines with one finger, naming every cove as if introducing old friends.",
    "I resented those maps the way other children resent a parent's second family. They had his attention for months; I had it for the week between expeditions, and even then he was often somewhere else, his eyes unfocused, measuring.",
    "It was only after he died, when I unrolled the last map in his study, that I found the small inlet near the bottom edge. It had no official name. In his precise, slanting hand, he had labelled it with mine.",
  ], [
    ["character", "How does the narrator feel about her father's maps for most of her childhood?", "She resents them because they take his attention away from her.", ["She loves them and wants to become a cartographer.", "She is afraid of them.", "She does not notice them."], "She compares them to a parent's second family."],
    ["word", "What does the comparison to *a parent's second family* suggest?", "The maps felt like rivals for her father's love.", ["Her father had another family.", "The maps were made by her relatives.", "She had many siblings."], "It expresses jealousy toward the maps."],
    ["structure", "What is the effect of the final sentence?", "It reveals that her father was thinking of her all along, reversing her resentment.", ["It introduces a new conflict about money.", "It explains how maps are made.", "It shows her father was careless with names."], "The surprise ending reframes the story."],
    ["theme", "Which theme is best supported?", "Love is sometimes expressed in quiet ways that are recognized only later.", ["Maps are more important than people.", "Children should follow their parents' careers.", "Government jobs are boring."], "Naming the inlet was a hidden expression of love."],
  ]),
  P("p37", "The Problem with Averages", "informational", 6, [
    "Suppose a small company has nine employees who each earn forty thousand dollars a year, and an owner who earns one million. The average salary is over one hundred thousand dollars. Technically correct, the number describes no one who actually works there.",
    "The trouble is that the mean, the familiar average found by adding values and dividing, is pulled strongly by extreme values. The median, the middle value when the data are lined up in order, resists this pull. In the company above, the median salary is forty thousand dollars, a far better picture of a typical worker.",
    "This is why reports on household income or home prices often use the median. Neither measure is always right. The mean is useful when values are spread evenly; the median is better when a few outliers stretch the data. A careful reader asks which one is being reported, and why.",
  ], [
    ["main", "What is the central idea of the passage?", "The mean can mislead when data include extreme values, so readers should notice whether the mean or median is used.", ["The median is always the correct measure.", "Company owners should earn less.", "Averages are impossible to calculate."], "The passage explains when each measure works and urges careful reading."],
    ["evidence", "Which sentence best shows why the median can be more representative?", "In the company above, the median salary is forty thousand dollars, a far better picture of a typical worker.", ["Suppose a small company has nine employees who each earn forty thousand dollars a year, and an owner who earns one million.", "Neither measure is always right.", "This is why reports on household income or home prices often use the median."], "It contrasts the median with the misleading mean."],
    ["purpose", "Why does the author begin with the example of the company?", "To make an abstract statistical idea concrete and memorable", ["To criticize a real business", "To give advice about salaries", "To explain how to start a company"], "The example shows the problem before the terms are defined."],
    ["word", "In the passage, *outliers* are", "values far from most of the others", ["employees who work outdoors", "the owners of companies", "errors in addition"], "Outliers stretch the data, like the owner's salary."],
  ]),
  P("p38", "The Library as Public Square", "argument", 6, [
    "In an age of streaming and search engines, some argue that public libraries are relics, charming but unnecessary. This view mistakes what libraries are for.",
    "A library is one of the last indoor spaces where a person can stay for hours without being expected to buy anything. Teenagers do homework there; job seekers print résumés; older adults learn to video-call their grandchildren; people without homes find warmth and a clean restroom. No admission is charged, and no one asks what you believe.",
    "Critics note that libraries cost tax money while circulation of print books has declined in many places. Both points can be true. But measuring a library by its book loans is like measuring a park by its benches. What we fund is not a warehouse for books but a commons, open to everyone on equal terms, and a democracy needs such places more, not less, as so much of life moves behind paywalls.",
  ], [
    ["main", "What is the author's central claim?", "Public libraries remain essential as free, open community spaces.", ["Libraries should only lend print books.", "Streaming services should fund libraries.", "Parks are more important than libraries."], "The author argues libraries are commons that a democracy needs."],
    ["word", "What point does the author make with the comparison to measuring *a park by its benches*?", "Judging a library only by book loans misses its larger purpose.", ["Parks should have more benches.", "Libraries should be built in parks.", "Book loans are the best measure of success."], "Benches are a small part of a park's value, as loans are of a library's."],
    ["compare", "How does the author treat the critics' points?", "The author concedes they may be true but argues they measure the wrong thing.", ["The author proves the critics' facts are false.", "The author agrees libraries should close.", "The author does not mention critics."], "*Both points can be true. But...*"],
    ["evidence", "Which sentence lists specific ways people use libraries beyond borrowing books?", "Teenagers do homework there; job seekers print résumés; older adults learn to video-call their grandchildren; people without homes find warmth and a clean restroom.", ["In an age of streaming and search engines, some argue that public libraries are relics, charming but unnecessary.", "Both points can be true.", "This view mistakes what libraries are for."], "It gives concrete uses."],
  ]),
  P("p39", "Sonnet for a Stopped Clock", "poem", 6, [
    "The hall clock stopped at ten past four in May,",
    "the hour my grandmother set down her pen.",
    "We could have wound it any other day;",
    "we didn't. No one touched the key again.",
    "Its pendulum hangs straight, a plumb line dropped",
    "into a well of quiet in the hall.",
    "The rest of us kept moving. It just stopped,",
    "the way she did, without a fuss at all.",
    "My mother dusts its face but leaves the hands.",
    "My brother says it's broken. He's not wrong.",
    "But I think broken things can make demands:",
    "to keep one hour, to hold one moment long.",
    "Time takes the rest. Let this one hour stay",
    "at ten past four, the way it was in May.",
  ], [
    ["infer", "What can the reader infer happened at ten past four in May?", "The grandmother died.", ["The clock was bought.", "The family moved house.", "The brother broke the clock."], "She *set down her pen* and stopped *the way she did*."],
    ["theme", "Which statement best expresses a theme of the poem?", "People sometimes preserve objects to hold on to the memory of someone they lost.", ["Old clocks should be repaired quickly.", "Brothers are usually right.", "Time moves more slowly in May."], "The family chooses not to wind the clock in her memory."],
    ["structure", "How does the final couplet function?", "It resolves the poem by stating the speaker's wish to keep that moment fixed.", ["It introduces a new character.", "It contradicts everything before it.", "It describes how to fix the clock."], "The closing rhymed couplet sums up the speaker's resolution, as is typical of the form."],
    ["word", "What does the phrase *broken things can make demands* suggest?", "Damaged objects can ask us to remember rather than repair.", ["Broken clocks are expensive.", "Machines can talk.", "The brother demands a new clock."], "The next line names the demand: to keep one hour."],
  ]),
  P("p40", "Farewell Remarks of Senator Ellison Marsh (a fictional speech)", "speech", 6, [
    "I have served in this chamber for twenty-four years, long enough to have been wrong about almost everything at least once.",
    "When I arrived, I believed that winning an argument meant defeating the person across the aisle. I made speeches designed to embarrass my opponents, and I was good at it. The applause was loud. The laws were few.",
    "The bills I am proudest of were written in small rooms with people I had once insulted on television. We did not become friends, exactly. We became colleagues who could disagree about nearly everything and still agree to fix one bridge, fund one clinic, protect one river.",
    "So my parting advice is unglamorous. Learn the names of your opponents' children. Return their phone calls. Assume, until proven otherwise, that they love this country as much as you do. It will not make you famous. It might make you useful.",
  ], [
    ["purpose", "What is the senator's main purpose?", "To urge lawmakers to value cooperation with opponents over public victories", ["To announce a run for president", "To criticize a specific political party", "To describe the history of the chamber's architecture"], "The speech contrasts embarrassing opponents with working together."],
    ["structure", "How does the senator develop his argument?", "By contrasting his early approach with what he later learned, then giving advice", ["By listing statistics about legislation", "By telling a fictional story about a river", "By answering questions from reporters"], "He moves from past belief to lesson to advice."],
    ["tone", "Which word best describes the tone of the final paragraph?", "earnest", ["mocking", "hysterical", "detached"], "He offers sincere, practical advice."],
    ["evidence", "Which sentence best shows the senator's early approach was ineffective?", "The applause was loud. The laws were few.", ["I have served in this chamber for twenty-four years, long enough to have been wrong about almost everything at least once.", "Return their phone calls.", "We did not become friends, exactly."], "Loud applause but few laws shows style without results."],
  ]),
  P("p41", "The Rearview", "narrative", 6, [
    "I want to be clear that the accident was not my fault. The other driver came out of nowhere, as people say, though of course nobody comes out of nowhere; he came out of the gas station on the corner of Fifth and Elm, where I always speed up to catch the light.",
    "I had checked my mirrors. I am almost certain I had checked my mirrors. My phone was in the cupholder, face down, where it always is, and if it buzzed at that moment I certainly did not look at it for more than a second.",
    "The officer asked how fast I was going. I told him the truth, which is that I honestly do not remember, and that it could not have been much over the limit, because I am a careful driver. Everyone who knows me says so.",
  ], [
    ["pov", "What kind of narrator tells this story?", "an unreliable first-person narrator whose account contradicts itself", ["an objective third-person narrator", "an omniscient narrator who knows every character's thoughts", "a second-person narrator"], "He insists he is careful while revealing speeding and possibly looking at his phone."],
    ["evidence", "Which detail most undermines the narrator's claim of innocence?", "he came out of the gas station on the corner of Fifth and Elm, where I always speed up to catch the light.", ["I want to be clear that the accident was not my fault.", "Everyone who knows me says so.", "The officer asked how fast I was going."], "He admits he always speeds up at that corner."],
    ["tone", "How would you describe the narrator's tone?", "defensive", ["joyful", "indifferent", "remorseful and accepting"], "He repeatedly justifies himself and denies blame."],
    ["infer", "What can the reader infer about the accident?", "The narrator likely contributed to it through speeding or distraction.", ["The other driver was entirely to blame.", "The narrator was not driving.", "The accident did not really happen."], "His own words reveal speeding and a buzzing phone."],
  ]),
  P("p42", "An Invasion in Ballast Water", "informational", 6, [
    "In the late 1980s, scientists in the Great Lakes noticed a small striped mussel that did not belong there. The zebra mussel, native to the region around the Black and Caspian Seas, had most likely arrived in ballast water, the water that large ships take on for stability and release at their destination.",
    "With no natural predators to keep them in check, zebra mussels multiplied rapidly. They clogged the intake pipes of power plants and water treatment facilities, costing millions of dollars in removal. They also filtered enormous amounts of plankton from the water, clearing it dramatically. Clearer water may sound like an improvement, but it reflected a profound shift: the mussels were consuming food that native fish and other species depended on.",
    "The case changed shipping rules. Many ships entering the Great Lakes are now required to exchange or treat ballast water before discharge. Prevention, ecologists argue, is far cheaper than removal once an invasive species takes hold.",
  ], [
    ["main", "What is the central idea of the passage?", "An accidentally introduced species caused wide economic and ecological harm, leading to new prevention rules.", ["Zebra mussels are beneficial because they clean water.", "Ships should no longer carry ballast water.", "The Great Lakes have no native fish."], "The passage traces arrival, harm and policy response."],
    ["word", "Why does the author say clearer water reflected *a profound shift*?", "Because it signaled that the mussels were removing food native species needed", ["Because clear water is always dangerous to swimmers", "Because the lakes became saltier", "Because power plants changed the water colour"], "The next clause explains the shift."],
    ["structure", "How is the passage organized?", "cause, effects, and response", ["a list of unrelated facts about mussels", "a debate between two scientists", "a personal narrative of a fisherman"], "Arrival (cause), harms (effects), rules (response)."],
    ["purpose", "Why does the author include the final sentence?", "To emphasize the lesson that preventing invasions is more effective than fixing them", ["To argue that ecologists are wasteful", "To introduce a new invasive species", "To describe how ballast water tastes"], "It states the broader conclusion."],
  ]),
  P("p43", "Inheritance", "narrative", 7, [
    "When my aunt's will was read, my cousins received her house, her car and a small fortune in savings bonds. I received a shoebox. Inside were thirty years of receipts from a diner on Route 9, each one for a single slice of pie and a coffee, each dated a Thursday.",
    "My cousins were sympathetic in the way people are when they have won. I drove home with the box on the passenger seat and the radio off, trying to decide whether I had been insulted.",
    "It took me a week to go to the diner. The waitress, who had worked there since before I was born, looked at my face for a long moment and set down a slice of cherry pie and a coffee without asking. \"She always said you'd come eventually,\" she said. \"She paid ahead.\" Under the plate was a note in my aunt's handwriting. It said only: Every Thursday. I'm told the pie is still good.",
  ], [
    ["theme", "Which theme does the story suggest?", "The most meaningful inheritance can be a ritual or connection rather than money.", ["Families always divide wealth unfairly.", "Diners are the best places to read wills.", "Saving receipts is a waste of space."], "The aunt leaves the narrator a tradition and a standing invitation."],
    ["word", "What does the narrator mean by *sympathetic in the way people are when they have won*?", "The cousins' sympathy was easy and somewhat superficial because they had gained more.", ["The cousins were genuinely heartbroken.", "The cousins had won a contest.", "The cousins offered to share the house."], "The phrase hints at shallow, comfortable pity."],
    ["structure", "How does the author build toward the story's resolution?", "By delaying the meaning of the receipts until the diner scene reveals it", ["By explaining the receipts in the first sentence", "By switching to the waitress's point of view", "By telling events in reverse order"], "The mystery of the shoebox is explained only at the end."],
    ["infer", "What can be inferred about the aunt's relationship with the narrator?", "She cared deeply about the narrator and hoped to share something personal.", ["She disliked the narrator.", "She had never met the narrator.", "She wanted the narrator to sell the diner."], "She paid ahead and left a personal note."],
  ]),
  P("p44", "The Price of a Free App", "argument", 7, [
    "Most of the apps on your phone cost nothing to download. This is not generosity. If you are not paying for a product, the saying goes, you are the product. More precisely, your attention is.",
    "Free apps earn money by selling advertising, and advertisers pay for time spent looking at their messages. Every design choice that keeps you scrolling — the endless feed, the red notification badge, the video that starts playing before you decide to watch it — serves this business model. These features are not accidents. They are engineered, tested and refined on millions of users.",
    "None of this means that individual users are helpless or that every app is harmful. But it does mean that the struggle to put the phone down is not simply a matter of willpower. It is a contest between one distracted person and teams of designers paid to win. Recognizing that contest is the first step toward changing its terms, whether through personal limits, better design standards or regulation.",
  ], [
    ["main", "What is the author's central claim?", "Free apps profit by capturing attention, so overuse reflects deliberate design and not just weak willpower.", ["All apps should be banned.", "Advertising is illegal.", "People who use phones lack self-control."], "The author argues design, not just willpower, drives overuse."],
    ["evidence", "Which sentence best supports the idea that attention-grabbing features are deliberate?", "They are engineered, tested and refined on millions of users.", ["Most of the apps on your phone cost nothing to download.", "None of this means that individual users are helpless or that every app is harmful.", "This is not generosity."], "*Engineered, tested and refined* shows intention."],
    ["structure", "What is the function of the third paragraph?", "It qualifies the argument and suggests possible responses.", ["It introduces a story about a single user.", "It lists apps by price.", "It abandons the argument entirely."], "It concedes limits (not every app is harmful) and proposes steps."],
    ["word", "In the passage, describing overuse as *a contest between one distracted person and teams of designers* emphasizes", "the unequal power between users and app makers", ["that users usually win against designers", "a sports competition held by tech companies", "that designers are distracted"], "One person versus paid teams suggests imbalance."],
  ]),
  P("p45", "What Translation Keeps", "essay", 7, [
    "Every translator learns early that a word is not a coin to be exchanged at a fixed rate. The Portuguese *saudade* is usually rendered as \"longing\", but longing is too thin; saudade carries the ache of missing something that may never return, mixed with a strange affection for the ache itself.",
    "Faced with such words, the translator must choose. She can keep the original and add a note, preserving accuracy at the cost of flow. She can substitute a near-equivalent, preserving flow at the cost of nuance. Or she can rebuild the feeling with a whole phrase, risking that her sentence will say more, or other, than the author's.",
    "There is no correct choice, only defensible ones. This is why two faithful translations of the same poem can read like cousins rather than twins. The best translators are not invisible, as is sometimes claimed. They are present in every decision, and the reader who compares versions can watch a second artist at work behind the first.",
  ], [
    ["main", "What is the central idea of the essay?", "Translation requires judgment calls that inevitably shape the text, so translators are active artists.", ["Translators should always keep original words.", "Portuguese is impossible to translate.", "All translations of a poem are identical."], "The essay argues there are only defensible choices and translators are present in them."],
    ["word", "What does the author mean by saying a word is *not a coin to be exchanged at a fixed rate*?", "Words do not have exact equivalents in other languages.", ["Translators are paid by the word.", "Some words are very old.", "Coins have different values in different countries."], "The metaphor rejects one-to-one exchange."],
    ["structure", "How does the second paragraph develop the essay's idea?", "It outlines several strategies and the trade-off each involves.", ["It tells the history of Portuguese.", "It gives the author's personal biography.", "It argues that one strategy is always best."], "Each option preserves one thing at the cost of another."],
    ["word", "What does the comparison of translations to *cousins rather than twins* suggest?", "They are related and recognizable but not identical.", ["They were written by family members.", "One translation is always older.", "They are completely unrelated."], "Cousins share resemblance without being copies."],
  ]),
  P("p46", "Night Shift", "poem", 7, [
    "At 3 a.m. the hospital hums",
    "like a refrigerator full of other people's sleep.",
    "A nurse walks the hall with a paper cup,",
    "counting breaths through half-closed doors,",
    "",
    "and somewhere a vending machine",
    "drops a candy bar into the dark",
    "with the sound of a small decision.",
    "Nobody here is the hero of anything.",
    "",
    "They change the sheets. They check the lines.",
    "They hold a stranger's hand until the hand",
    "stops needing to be held,",
    "and then they go back out into the hum.",
  ], [
    ["word", "What effect does the simile comparing the hospital to *a refrigerator full of other people's sleep* create?", "It makes the hospital seem quietly mechanical while full of fragile human rest.", ["It suggests the hospital is freezing cold.", "It shows that food is stored in patient rooms.", "It makes the hospital seem noisy and chaotic."], "The low hum and stored sleep blend machine and humanity."],
    ["theme", "Which theme does the poem develop?", "Ordinary, unnoticed acts of care carry great meaning.", ["Hospitals should hire more heroes.", "Vending machines are unhealthy.", "Night is the most dangerous time."], "The workers are not heroes, yet their small acts matter deeply."],
    ["infer", "What do the lines *until the hand / stops needing to be held* most likely suggest?", "The patient has died or fallen peacefully asleep.", ["The nurse is tired of holding hands.", "The patient has left the hospital.", "The nurse's hand is injured."], "The quiet phrasing implies a peaceful ending or rest."],
    ["tone", "What is the tone of the line *Nobody here is the hero of anything*?", "understated and matter-of-fact", ["bitter and sarcastic", "joyfully celebratory", "panicked"], "It plainly downplays heroism while the poem reveals quiet dignity."],
  ]),
  P("p47", "Two Views: Returning Museum Artifacts", "compare", 7, [
    "Writer A: Many objects in major museums were taken during periods of colonial rule, often by force or under unequal agreements. Their presence in foreign capitals is a lasting reminder of that power. Returning them to the communities they came from is not charity but justice. These communities have their own museums, scholars and ceremonies; they are fully capable of caring for their heritage.",
    "Writer B: The history of how objects were acquired matters, and clearly stolen items should be returned. But blanket repatriation raises difficult questions. Some objects belonged to peoples or states that no longer exist, and several modern nations may claim the same piece. Large museums also allow millions of visitors to see cultures side by side. Each case should be judged on its own evidence rather than by a single rule.",
  ], [
    ["compare", "What do both writers agree on?", "Objects that were clearly stolen should be returned.", ["All artifacts should stay in major museums.", "Colonial history is irrelevant.", "Modern nations never disagree about heritage."], "Writer B concedes that clearly stolen items should be returned, which Writer A also supports."],
    ["compare", "What is the central difference between the writers' positions?", "Writer A supports broad repatriation as justice; Writer B prefers case-by-case decisions.", ["Writer A wants artifacts destroyed; Writer B wants them sold.", "Writer A opposes museums; Writer B opposes visitors.", "There is no difference between them."], "A argues for return as a principle; B argues against a single rule."],
    ["evidence", "Which sentence from Writer B raises a practical complication?", "Some objects belonged to peoples or states that no longer exist, and several modern nations may claim the same piece.", ["The history of how objects were acquired matters, and clearly stolen items should be returned.", "Returning them to the communities they came from is not charity but justice.", "These communities have their own museums, scholars and ceremonies; they are fully capable of caring for their heritage."], "Competing claims and vanished states complicate return."],
  ]),
  P("p48", "The Archivist", "narrative", 7, [
    "For thirty-one years, Mrs. Ondine Varga catalogued the letters of a poet nobody read anymore. She worked in a basement room of the university library, under a window at ankle height through which she watched the seasons as a procession of shoes.",
    "Students occasionally wandered in, lost, looking for the restroom. She gave directions and, if they lingered, a single letter to read: one where the poet described burning toast, or arguing with a pigeon, or missing his brother. Most left quickly. A few came back.",
    "When the library announced that the collection would be digitized and the basement closed, colleagues expected her to protest. She did not. On her last day she typed a final note into the catalogue, under a field normally reserved for physical condition: Handled with love. Mostly by one person. Please find others.",
  ], [
    ["character", "What does Mrs. Varga's habit of sharing a single letter reveal about her?", "She hopes to pass on her love of the poet's work to new readers.", ["She wants students to leave quickly.", "She is careless with fragile documents.", "She dislikes the poet."], "She shares personal, human letters in hopes some will return."],
    ["word", "What does the image of seasons as *a procession of shoes* emphasize?", "Her isolated basement view of the world above", ["Her interest in fashion", "The poet's love of walking", "The library's shoe collection"], "From a basement window she sees only feet passing."],
    ["infer", "What does her final catalogue note suggest?", "She accepts the change but hopes future readers will care for the poet's work.", ["She is furious about the digitization.", "The letters were badly damaged.", "She plans to take the letters home."], "*Please find others* expresses hope for new readers."],
    ["theme", "Which theme is best supported?", "Preserving something means more than storing it; it needs people who care.", ["Technology always destroys culture.", "Basements are poor places to work.", "Poets should write about toast."], "Her note stresses love and the need for others."],
  ]),
  P("p49", "Remarks at the Dedication of the Harbor Seawall (a fictional speech)", "speech", 7, [
    "Friends and neighbours, ten years ago this week, the water came up Front Street to the second step of the courthouse. Many of you remember carrying furniture upstairs by flashlight. Some of you lost far more than furniture.",
    "This wall did not come easily. It took four years of public meetings, two failed votes and one study so long that I confess I have still not finished it. People disagreed about cost, about appearance, about whether a wall was the right answer at all. Those arguments made the project better. The walkway on top exists because a group of teenagers showed up to every meeting with drawings.",
    "Let me be honest about what this wall cannot do. It will not stop the sea from rising. It buys us time, perhaps forty years. What we do with that time — how we plan, where we build, how we care for the neighbourhoods most at risk — will decide whether our grandchildren stand here in gratitude or in anger.",
  ], [
    ["purpose", "What is the speaker's main purpose?", "To celebrate the seawall while urging the community to plan for the future", ["To argue that the seawall was a mistake", "To describe the courthouse's architecture", "To thank a single engineer"], "The speech honours the work and warns that the wall only buys time."],
    ["structure", "Why does the speaker begin by recalling the flood?", "To remind listeners of the shared experience that made the wall necessary", ["To explain how to carry furniture", "To criticize people who left town", "To introduce the teenagers' drawings"], "Opening with a common memory builds connection and urgency."],
    ["tone", "Which word best describes the tone of the final paragraph?", "candid", ["boastful", "frivolous", "hopeless"], "The speaker is honest about limits: *Let me be honest about what this wall cannot do*."],
    ["evidence", "Which sentence shows the speaker values public disagreement?", "Those arguments made the project better.", ["This wall did not come easily.", "It will not stop the sea from rising.", "Many of you remember carrying furniture upstairs by flashlight."], "The speaker credits the arguments with improving the project."],
  ]),
  P("p50", "The Ethics of Forgetting", "essay", 8, [
    "We tend to praise memory and pity forgetting. Archives are built, anniversaries observed and data stored indefinitely, on the assumption that retaining information is a moral good. Yet individuals and societies alike depend on forgetting in ways we rarely acknowledge.",
    "Consider a person who did something foolish at nineteen. In earlier eras, that act would fade from collective memory as witnesses moved away or forgot the details; the person could grow into someone else. A permanent, searchable record forecloses that possibility. The past no longer recedes; it waits, perfectly preserved, beside every new introduction.",
    "This is not an argument for erasing history or excusing harm. Some things must be remembered precisely because forgetting them would enable repetition. The challenge is to distinguish the memory a community needs for justice from the memory that merely freezes individuals at their worst moments. Laws granting a limited right to have outdated personal information delisted from search results are one attempt to draw that line. Whether they draw it well is an open question; that it must be drawn is not.",
  ], [
    ["main", "What is the central claim of the essay?", "Forgetting serves important moral functions, so societies must decide which memories to preserve and which to let fade.", ["All historical records should be destroyed.", "Search engines should be banned.", "Memory is always morally superior to forgetting."], "The essay argues for drawing a line between necessary and harmful memory."],
    ["word", "In paragraph 2, *forecloses* most nearly means", "rules out", ["opens up", "records", "celebrates"], "A permanent record prevents the person from growing into someone else."],
    ["structure", "What is the function of the sentence *This is not an argument for erasing history or excusing harm*?", "It anticipates a misreading and limits the scope of the argument.", ["It reverses the author's position.", "It introduces a historical example.", "It summarizes the opposing view as correct."], "It clarifies what the author is not claiming."],
    ["tone", "Which best describes the author's tone in the final sentence?", "measured but firm", ["dismissive", "uncertain about everything", "outraged"], "The author admits uncertainty about the laws while insisting a line must be drawn."],
  ]),
  P("p51", "Survivorship Bias: A Methodological Note", "informational", 8, [
    "During the Second World War, analysts examined bombers returning from missions and mapped where they had been hit. The damage clustered on the wings and fuselage, and an obvious recommendation followed: add armour where the holes were. The statistician Abraham Wald is often credited with pointing out the flaw. The analysts were studying only the planes that came back.",
    "Planes hit in the engines, Wald reasoned, were missing from the sample because they had not survived. The undamaged areas on returning planes were precisely where hits were most deadly. Armour belonged where the holes were not.",
    "The error, now called survivorship bias, appears whenever a sample is filtered by success. Advice drawn from successful companies ignores the many failed companies that followed the same strategies. Studies of long-lived buildings may conclude that old construction was superior, forgetting that poorly built structures fell down long ago. A researcher's first question about any dataset should therefore be not only what it contains but what process determined what it could contain.",
  ], [
    ["main", "What is the central idea of the passage?", "Drawing conclusions only from successful cases can produce misleading results, so researchers must consider what was filtered out.", ["Bombers should always have more armour on the wings.", "Old buildings are better built than new ones.", "Successful companies give the best advice."], "The bomber case illustrates a general methodological warning."],
    ["evidence", "Which sentence identifies the core flaw in the original analysis?", "The analysts were studying only the planes that came back.", ["During the Second World War, analysts examined bombers returning from missions and mapped where they had been hit.", "Armour belonged where the holes were not.", "Advice drawn from successful companies ignores the many failed companies that followed the same strategies."], "The sample excluded planes that were shot down."],
    ["structure", "How does the passage move from its first example to its final claim?", "It generalizes from a historical case to other fields and then to a rule for researchers.", ["It narrates Wald's entire biography.", "It compares two wars in detail.", "It argues against the use of statistics."], "Bombers, then companies and buildings, then a general question for researchers."],
    ["infer", "Why does the author say *is often credited with* rather than simply stating that Wald made the point?", "To signal appropriate caution about the historical attribution", ["To suggest Wald never existed", "To criticize Wald's mathematics", "To show the story is fictional"], "The hedge reflects scholarly care about who said what."],
  ]),
  P("p52", "The Translator's Silence", "narrative", 8, [
    "During the negotiations, Mira's job was to be no one. She sat slightly behind and between the two delegations, rendering each side's words into the other's language with such smoothness that, after the first hour, both forgot she was there. This was the highest compliment an interpreter could receive.",
    "On the third day, the senior minister across the table said something that, translated literally, was a pleasantry about the weather. Mira knew, as the other delegation could not, that in his region the phrase was also a polite way of saying the offer on the table was an insult.",
    "She had a fraction of a second. To translate the words was to be faithful and to let the talks drift toward collapse. To translate the meaning was to step out from behind the glass and become, for one sentence, a participant. She heard herself say, evenly, \"The minister remarks on the weather, and suggests, I believe, that the current terms leave something of a chill.\" Across the table, the minister glanced at her for the first time. He did not correct her.",
  ], [
    ["character", "What dilemma does Mira face?", "Whether to translate the literal words or the intended meaning, which would make her an active participant", ["Whether to quit her job immediately", "Whether to side with her own country against the other", "Whether to stop the negotiations by leaving"], "The third paragraph lays out the two choices."],
    ["infer", "What does the minister's decision not to correct Mira suggest?", "He accepts her interpretation as accurate to his meaning.", ["He did not hear her.", "He disagrees but is too polite to say so.", "He does not speak either language."], "He looks at her and lets the interpretation stand."],
    ["word", "What does the phrase *step out from behind the glass* convey?", "Leaving her role as an invisible conduit to influence the outcome", ["Breaking a window in the room", "Physically moving to the other table", "Taking a break from the talks"], "*Glass* represents the invisible barrier of neutral interpreting."],
    ["theme", "Which theme is best supported by the passage?", "Faithfulness to meaning sometimes requires departing from literal words.", ["Interpreters should always translate word for word.", "Weather is a common topic in diplomacy.", "Negotiations always fail."], "Mira's choice preserves the meaning rather than the surface words."],
  ]),
  P("p53", "Against Nostalgia", "essay", 8, [
    "Every generation believes that the world was better when it was young. Music had melody then, children played outdoors, people talked to one another instead of to machines. The persistence of this belief across centuries should make us suspicious of it.",
    "Nostalgia edits. It keeps the summer evenings and drops the polio wards, keeps the corner shop and drops the signs saying who was not welcome inside. It is not memory so much as a curated exhibit, assembled by a mind that was, at the time, young, healthy and mostly unaware of how the world worked.",
    "None of this means the past held nothing worth preserving. Some losses are real: a craft forgotten, a landscape paved, a habit of patience. But the useful question is not \"Was it better then?\" It is \"What, specifically, did we lose, and is it worth the effort to recover?\" That question can be answered. The first one only flatters us.",
  ], [
    ["main", "What is the author's central claim?", "Nostalgia gives a distorted view of the past, so we should ask specific questions about what was lost instead.", ["The past was better in every way.", "Nothing from the past is worth preserving.", "Young people today are less healthy."], "The essay critiques nostalgia and proposes a more useful question."],
    ["word", "What does the author mean by calling nostalgia *a curated exhibit*?", "It is a selective arrangement that shows only certain parts of the past.", ["It is a museum open to the public.", "It is an accurate historical record.", "It is a collection of photographs."], "Curating means selecting what to display."],
    ["structure", "How does the third paragraph relate to the second?", "It concedes that some losses are real while redirecting the inquiry.", ["It repeats the same examples.", "It abandons the critique of nostalgia.", "It introduces an unrelated topic."], "*None of this means...* qualifies the argument."],
    ["evidence", "Which sentence best illustrates how nostalgia selectively remembers?", "It keeps the summer evenings and drops the polio wards, keeps the corner shop and drops the signs saying who was not welcome inside.", ["Every generation believes that the world was better when it was young.", "That question can be answered.", "Some losses are real: a craft forgotten, a landscape paved, a habit of patience."], "It pairs remembered pleasures with forgotten harms."],
  ]),
  P("p54", "Field Notes from a Retreating Glacier", "memoir", 8, [
    "The first time I visited the glacier, in my early twenties, the trail from the parking area to the ice took twenty minutes. Last summer it took nearly an hour. Along the way, the park service has installed small signs marking where the ice edge stood in particular years. Walking past them feels less like hiking than like reading a timeline backwards.",
    "Scientists I spoke with were careful to separate what they know from what they suspect. Measurements of the glacier's retreat are precise; projections of its future depend on emissions scenarios that are, by definition, uncertain. One researcher told me that her greatest frustration was not public denial but public fatalism. \"People hear 'retreating' and think 'gone,'\" she said. \"The difference between a smaller glacier and no glacier is still up to us.\"",
    "I stood at the current edge, where meltwater ran in a dozen braided streams, and tried to imagine the next sign. I could not tell whether I felt grief or responsibility. Perhaps, at a certain scale, they are the same feeling.",
  ], [
    ["main", "What is the central idea of the passage?", "The glacier's measurable retreat calls for responsibility rather than resignation.", ["The glacier has already disappeared completely.", "Hiking trails should be shortened.", "Scientists know exactly what will happen to the glacier."], "The researcher argues the outcome is still up to us, and the author reflects on responsibility."],
    ["structure", "What is the effect of the signs marking past ice edges?", "They make the glacier's retreat visible as a physical timeline.", ["They show visitors where to park.", "They list the names of scientists.", "They warn about dangerous animals."], "The author describes walking past them as reading a timeline backwards."],
    ["evidence", "Which sentence shows the scientists' careful distinction between knowledge and uncertainty?", "Measurements of the glacier's retreat are precise; projections of its future depend on emissions scenarios that are, by definition, uncertain.", ["Last summer it took nearly an hour.", "I could not tell whether I felt grief or responsibility.", "Perhaps, at a certain scale, they are the same feeling."], "It contrasts precise measurements with uncertain projections."],
    ["tone", "Which best describes the tone of the final paragraph?", "reflective and ambivalent", ["cheerful and triumphant", "angry and accusatory", "detached and clinical"], "The author is unsure whether the feeling is grief or responsibility."],
  ]),
  P("p55", "Ars Poetica for a Machine", "poem", 8, [
    "You have read every poem, they say,",
    "the way a net has read the sea.",
    "Then tell me what the herring knows",
    "about the weight of being free,",
    "",
    "or why my grandmother would hum",
    "one hymn while kneading Sunday bread,",
    "off-key, and only the third verse,",
    "for forty years, till she was dead.",
    "",
    "A poem is not the words, but why",
    "this voice chose these, and not the rest.",
    "You have the words. I wish you luck",
    "with all the reasons in the chest.",
  ], [
    ["word", "What does the simile *the way a net has read the sea* suggest about the machine?", "It has gathered vast amounts of material without truly understanding it.", ["It is very good at fishing.", "It has never encountered any poems.", "It understands poems more deeply than people do."], "A net catches fish but does not know the sea."],
    ["theme", "Which statement best expresses the poem's central idea?", "Poetry depends on human reasons and experiences, not just on words.", ["Machines should never read poetry.", "Hymns are the best form of poetry.", "Herring are wiser than people."], "*A poem is not the words, but why / this voice chose these.*"],
    ["tone", "What is the tone of the final two lines?", "wry and slightly skeptical", ["enthusiastically supportive", "fearful", "mournful and despairing"], "*I wish you luck* is polite but doubtful."],
    ["infer", "Why does the speaker describe the grandmother humming only the third verse, off-key?", "To give an example of a personal, unexplainable detail that carries meaning", ["To criticize the grandmother's singing", "To list the speaker's favourite hymns", "To explain how to bake bread"], "The quirky detail stands for reasons words alone cannot capture."],
  ]),
];

const READING_TYPES = {
  main: "central idea", summary: "summary", infer: "inference", evidence: "text evidence", tone: "tone", mood: "mood", pov: "point of view",
  purpose: "author's purpose", structure: "structure", word: "word meaning and figurative language", compare: "comparing claims", theme: "theme", character: "characterization",
};
const READING_HINTS = {
  main: ["Ask: what point does every paragraph support?", "The right answer is broad enough to cover the whole text, but not so broad that it goes beyond it."],
  summary: ["A good summary covers the key ideas in order and leaves out minor details and opinions.", "Check that the answer does not add ideas the text never states."],
  infer: ["An inference is a logical conclusion based on clues in the text.", "Find the sentences that point to the answer, then choose the conclusion they best support."],
  evidence: ["Decide what the claim is, then test each sentence: does it directly prove that claim?", "Evidence should be specific, not a general statement or a different idea."],
  tone: ["Tone is the author's attitude. Look at word choice: is it warm, critical, serious, playful?", "Rule out choices that are too extreme for the language used."],
  mood: ["Mood is the feeling the text creates in the reader.", "Notice images, sounds and setting details. What feeling do they add up to?"],
  pov: ["Look at the pronouns: *I/we* (first person), *you* (second person), *he/she/they* (third person).", "Ask whose thoughts the reader can see, and whether the narrator can be trusted."],
  purpose: ["Authors write to inform, persuade, entertain, or express ideas and feelings.", "Ask why the author included this text or this part of it."],
  structure: ["Structure is how a text is put together: order, comparisons, problem and solution, cause and effect, turning points.", "Ask what this part does for the whole text."],
  word: ["Reread the sentence around the phrase and the sentences on either side.", "For figurative language, ask what two things are being compared and what they share."],
  compare: ["Identify each writer's claim first.", "Then find where they agree, where they disagree, and how each uses evidence."],
  theme: ["A theme is a message about life, stated as a complete sentence, not a single word.", "Look at how the main character changes and what the ending suggests."],
  character: ["Characters are revealed through actions, words, thoughts and others' reactions.", "Compare how the character acts at the start and at the end."],
};
const passageMarkup = (p) => `# ${p.title}\n${quote(p.text)}`;
const passageText = (p) => p.text.join(" ");
G["eu.reading"] = {
  lesson: (p = {}) => "Strong readers move through a text in three passes.\n\n**1. Read for the gist.** What is this about? Who is speaking? What kind of text is it (story, poem, article, argument, speech)?\n\n**2. Read the question, then go back.** Every answer must be supported by the text. Find the exact sentences that prove your choice.\n\n**3. Eliminate.** Wrong answers are often *true but too narrow*, *too broad*, *not in the text*, or *the opposite* of what the text says.\n\nFor tone, mood and figurative language, look closely at word choice. For central idea and theme, ask what every part of the text has in common.",
  gen(r, level, p = {}) {
    const [lo, hi] = p.t || [1, 8];
    const genres = p.genres || null, types = p.types || null;
    const pairs = [];
    for (const ps of PASSAGES) {
      if (ps.t < lo || ps.t > hi || (genres && !genres.includes(ps.genre))) continue;
      ps.qs.forEach((qq, qi) => { if (!types || types.includes(qq[0])) pairs.push({ ps, qi, t: ps.t }); });
    }
    const { ps, qi } = r.pick(levelPool(pairs, level));
    const [type, question, answer, wrongs, why] = ps.qs[qi];
    const wrongPool = level <= 1 ? wrongs.slice(0, 2) : wrongs;
    return mcq(r, {
      q: `${passageMarkup(ps)}\n\n**${question}**`, correct: answer, wrongs: wrongPool, n: wrongPool.length + 1,
      data: { pid: ps.id, qi, type },
      hints: READING_HINTS[type] || READING_HINTS.main,
      steps: [`This is a **${READING_TYPES[type] || type}** question.`, why, `Answer: **${answer}**`],
    });
  },
};

/* ===================================================== ORDER A PARAGRAPH */
const PARAGRAPHS = [
  { title: "Making a Paper Lantern", t: 1, s: ["Making a paper lantern takes only a few simple steps.", "First, fold a sheet of coloured paper in half the long way.", "Next, cut slits along the fold, stopping about an inch from the open edge.", "Then unfold the paper and roll it into a tube, taping the short edges together.", "Finally, add a paper strip across the top as a handle."] },
  { title: "Morning Routine", t: 1, s: ["Every school day, Kai follows the same morning routine.", "He wakes up at six-thirty and stretches for five minutes.", "After that, he eats a bowl of oatmeal while reading the news.", "Before leaving, he checks his backpack for homework.", "By seven-thirty, he is walking out the door."] },
  { title: "The Water Cycle", t: 2, s: ["Water on Earth moves in a never-ending cycle.", "First, the sun heats water in oceans and lakes, turning some of it into vapour.", "As the vapour rises, it cools and condenses into tiny droplets that form clouds.", "When the droplets grow heavy, they fall as rain or snow.", "The water then flows back into rivers, lakes and oceans, and the cycle begins again."] },
  { title: "Why Cities Plant Trees", t: 2, s: ["Many cities are planting thousands of new trees.", "One reason is that trees provide shade, which cools hot streets in summer.", "In addition, their leaves trap dust and pollution, making the air cleaner.", "Finally, trees soak up rainwater, reducing flooding after storms.", "For these reasons, a tree on a city street does far more than look pretty."] },
  { title: "A Surprise Visitor", t: 3, s: ["On Saturday morning, a strange sound came from our chimney.", "At first, we thought it was the wind.", "However, the scratching grew louder and was followed by a small, angry chirp.", "When Dad opened the fireplace screen, a sooty bird hopped out onto the rug.", "After a few frantic laps around the living room, it finally flew out the open window."] },
  { title: "Learning an Instrument", t: 3, s: ["Learning a musical instrument benefits the brain in several ways.", "To begin with, reading music while moving your hands trains coordination.", "Practice also builds memory, because musicians must remember long passages.", "Finally, mastering a difficult piece teaches patience and persistence.", "In short, music lessons exercise far more than the fingers."] },
  { title: "The Lost Hiker", t: 4, s: ["The hiker realized she was lost when the trail markers disappeared.", "Rather than panic, she stopped and sat on a fallen log to think.", "She remembered that the trail had followed a stream on the way up.", "Listening carefully, she heard running water to her left and walked toward it.", "Within an hour, the stream led her back to a familiar bridge and the parking lot beyond."] },
  { title: "Should Schools Grow Gardens?", t: 4, s: ["Every school should have a vegetable garden.", "Gardens turn science lessons about plants and soil into hands-on experiments.", "They also encourage students to try fresh vegetables they might otherwise refuse.", "Critics worry about the cost of supplies and summer care.", "However, many schools solve these problems with donated seeds and volunteer families.", "The benefits clearly outweigh the challenges."] },
  { title: "How a Bill Becomes Law", t: 5, s: ["In the United States, a federal bill must pass several stages to become law.", "It begins when a member of Congress introduces the bill.", "Next, a committee studies the bill, holds hearings and may revise it.", "If the committee approves it, the full chamber debates and votes on it.", "After both the House and the Senate pass the same version, the bill goes to the president.", "Once the president signs it, the bill becomes law."] },
  { title: "The Decline of Letter Writing", t: 5, s: ["Handwritten letters have become rare in many homes.", "Until recent decades, letters were the main way to communicate across long distances.", "The spread of telephones made quick conversations possible.", "Later, email and text messages made written contact nearly instant and free.", "As a result, a handwritten letter now often signals special care rather than everyday news."] },
  { title: "A Scientist's Method", t: 6, s: ["Dr. Reyes approached the mystery of the dying fish like any scientific problem.", "She began by observing the pond and recording which species were affected.", "From these observations, she formed a hypothesis: runoff from a nearby farm was lowering oxygen levels.", "To test this idea, she measured oxygen at several points over two weeks.", "The data showed the lowest levels near the drainage pipe, supporting her hypothesis.", "She then shared her findings with the farm, which agreed to plant a buffer strip of grasses."] },
  { title: "Counterargument and Rebuttal", t: 6, s: ["Public transportation deserves more funding than new highways.", "Buses and trains move far more people per lane than cars do.", "Some argue that drivers would never give up the convenience of their own vehicles.", "Yet cities that improved service frequency have seen ridership rise steadily.", "Investing in transit, therefore, meets real demand rather than imagined resistance."] },
  { title: "The Origin of a Word", t: 7, s: ["The word *quarantine* has a surprisingly specific history.", "In the fourteenth century, some Mediterranean ports required arriving ships to wait offshore before landing.", "The waiting period was eventually set at forty days.", "In Venetian Italian, this span was called *quaranta giorni*, meaning forty days.", "Over time, the word came to mean any period of isolation meant to prevent the spread of disease, regardless of length."] },
  { title: "Evaluating a Source", t: 7, s: ["Before citing a website in a research paper, a careful writer evaluates it.", "The first step is to identify the author and his or her qualifications.", "Next, the writer checks when the page was published or last updated.", "Then the writer compares its claims with those of other reliable sources.", "Finally, the writer considers whether the site has a reason to present only one side.", "Only a source that passes these tests belongs in the paper."] },
  { title: "Peer Review", t: 8, s: ["Most scholarly journals rely on peer review to judge submitted research.", "When a manuscript arrives, an editor first checks whether it fits the journal's scope.", "If it does, the editor sends it to several experts in the field.", "These reviewers evaluate the methods, evidence and conclusions, often anonymously.", "Based on their reports, the editor accepts the paper, rejects it, or requests revisions.", "Although imperfect, the process filters out many errors before publication."] },
].map((x, i) => ({ ...x, key: i }));
G["eu.orderParagraph"] = {
  lesson: "A coherent paragraph has a clear order. To rebuild one:\n\n1. Find the **topic sentence**: it introduces the main idea and usually comes first. It makes sense without anything before it.\n2. Follow the **transitions**: *first, next, then, finally* show sequence; *in addition, moreover* add points; *however, yet* signal a turn; *as a result, therefore* show effects.\n3. Watch **pronouns and repeated words**: a sentence that says *it* or *this* must come after the sentence that names the thing.\n4. Find the **concluding sentence**: *in short, for these reasons, as a result* often signal the end.",
  gen(r, level) {
    const len = L(level, [5, 5, 5, 6, 6]);
    const pool = PARAGRAPHS.filter((x) => (level <= 3 ? x.s.length === 5 : x.s.length >= 5));
    const it = r.pick(levelPool(pool, level));
    const seq = it.s.slice(0, Math.min(len, it.s.length));
    return orderQ(r, {
      q: `Put the sentences in order to make a coherent paragraph${it.title ? ` (\"${it.title}\")` : ""}. Tap them from first to last.`, seq,
      data: { key: it.key, n: seq.length },
      hints: ["Which sentence introduces the topic and makes sense on its own? That one comes first.", "Use transition words such as *first, next, however, finally* and pronouns that point back to earlier sentences."],
      steps: seq.map((s, i) => `${i + 1}. ${s}`),
    });
  },
};

/* ===================================================== LABELLED EXAMPLE BANKS */
// Each bank: { defs: {label: definition}, items: [[label, original example, tier]] }
const LB = {};
const mkBank = (name, defs, items) => { LB[name] = { defs, items: items.map(([a, ex, t], i) => ({ key: i, a, ex, t })) }; };

mkBank("fig", {
  simile: "compares two unlike things using *like* or *as*", metaphor: "says one thing *is* another, without *like* or *as*",
  personification: "gives human qualities or actions to something non-human", hyperbole: "exaggerates hugely for effect",
  idiom: "a common expression whose meaning is not the literal meaning of its words", onomatopoeia: "a word that imitates a sound",
  alliteration: "repeats the same beginning consonant sound in nearby words", oxymoron: "puts two contradictory words side by side",
  understatement: "deliberately presents something as much less important than it is", paradox: "a statement that seems to contradict itself but holds a truth",
  apostrophe: "directly addresses an absent person, an object or an idea", metonymy: "refers to something by naming a thing closely associated with it",
  synecdoche: "uses a part to stand for the whole (or the whole for a part)", pun: "plays on two meanings of a word or similar-sounding words",
}, [
  ["simile", "The lake was as smooth as a sheet of glass.", 1], ["simile", "Her laugh rang out like a bicycle bell.", 1], ["simile", "He darted through the hallway like a startled deer.", 2],
  ["metaphor", "My little brother is a tornado in the kitchen.", 1], ["metaphor", "After the bell, the classroom was a beehive.", 1], ["metaphor", "Grandpa's vegetable garden is his kingdom.", 2],
  ["personification", "The old floorboards groaned under our feet.", 1], ["personification", "The thunder grumbled over the hills.", 1], ["personification", "The sunflowers turned their faces to follow the sun.", 2],
  ["hyperbole", "I've asked you a million times to close the door.", 1], ["hyperbole", "This backpack weighs a ton.", 1], ["hyperbole", "I'm so hungry I could eat the whole refrigerator.", 2],
  ["idiom", "Learning to skate was a piece of cake for Mia.", 2], ["idiom", "Don't spill the beans about the surprise party.", 2], ["idiom", "We're all in the same boat with this project.", 3],
  ["onomatopoeia", "The bacon sizzled and popped in the pan.", 2], ["onomatopoeia", "Buzz! The alarm went off at six.", 2], ["onomatopoeia", "Rain went plink, plink on the tin roof.", 2],
  ["alliteration", "Seven slippery snails slid slowly south.", 2], ["alliteration", "Big brown bears bumbled by the brook.", 2], ["alliteration", "Tina tasted ten tiny tomatoes.", 3],
  ["oxymoron", "We shared a bittersweet goodbye at the station.", 5], ["oxymoron", "It was an open secret that the coach was retiring.", 5], ["oxymoron", "The jumbo shrimp were surprisingly small.", 5],
  ["understatement", "After the hurricane flattened the town, the mayor said things were a bit untidy.", 5], ["understatement", "Running the marathon left me slightly tired.", 5], ["understatement", "Winning the national prize was a nice little moment for the team.", 6],
  ["paradox", "The more I learn, the more I realize how little I know.", 6], ["paradox", "Sometimes you have to lose a game to become a winner.", 6], ["paradox", "The quickest way to make a friend is to stop trying so hard to make one.", 7],
  ["apostrophe", "O stubborn moon, why do you hide behind the clouds tonight?", 6], ["apostrophe", "Old bicycle, you carried me through every summer of my childhood.", 6], ["apostrophe", "Coffee, my faithful friend, do not fail me this morning.", 7],
  ["metonymy", "The White House announced a new policy today.", 7], ["metonymy", "The crown passed laws that angered the colonists.", 7], ["metonymy", "Wall Street reacted nervously to the news.", 8],
  ["synecdoche", "All hands on deck!", 7], ["synecdoche", "She finally bought her own set of wheels.", 7], ["synecdoche", "The farmer hired three more hands for the harvest.", 8],
  ["pun", "The baker quit because he couldn't make enough dough.", 6], ["pun", "I used to be a tailor, but the job wasn't the right fit.", 6], ["pun", "The math teacher's plants grew square roots.", 7],
]);

mkBank("devices", {
  foreshadowing: "gives hints or clues about what will happen later", flashback: "interrupts the story to show an event from the past",
  imagery: "uses vivid sensory details (sight, sound, smell, taste, touch)", symbolism: "uses an object, person or place to stand for a larger idea",
  allusion: "makes a brief reference to a well-known person, story, place or event", "situational irony": "an outcome is the opposite of what was expected",
  "dramatic irony": "the audience knows something that a character does not", "verbal irony": "a speaker says the opposite of what he or she means",
  "in medias res": "begins the story in the middle of the action", "frame story": "places one story inside another story",
}, [
  ["foreshadowing", "As they set off across the frozen lake, Mia noticed a thin crack running along the ice near the shore.", 2],
  ["foreshadowing", "Before the trip, Grandpa warned, \"Whatever you do, don't open the red door in the cellar.\"", 2],
  ["foreshadowing", "The fortune cookie said, \"An unexpected guest will change everything.\" Lena laughed and threw it away.", 3],
  ["flashback", "Standing at the finish line, Omar suddenly remembered the first race he ever ran, at age seven, when he fell and cried in front of everyone.", 2],
  ["flashback", "The smell of cinnamon carried Rosa back to her grandmother's kitchen forty years earlier, where she had learned to roll dough.", 2],
  ["imagery", "The orange sun sank into the bay, and the air smelled of salt, smoke and frying onions.", 2],
  ["imagery", "Cold, sticky mud oozed between her toes as frogs croaked in the reeds.", 2],
  ["symbolism", "Throughout the novel, a caged bird appears on the windowsill whenever the heroine feels trapped in her life.", 3],
  ["symbolism", "The family's old oak tree, which survives every storm, comes to stand for their endurance through hard times.", 3],
  ["symbolism", "Each time the brothers argue, the narrator notices the cracked mirror in the hallway, and the crack grows longer as the story goes on.", 4],
  ["allusion", "When Felix finally finished the forty-page essay, he felt like Hercules after his twelve labours.", 4],
  ["allusion", "Opening that box of old family secrets felt like opening Pandora's box.", 4],
  ["allusion", "The expensive new stadium became the town's Achilles' heel, draining the budget dry.", 5],
  ["situational irony", "The fire station burned down because its smoke alarms had been removed for repair.", 3],
  ["situational irony", "The marriage counsellor's own wedding was called off on the morning of the ceremony.", 4],
  ["situational irony", "A pickpocket had his own wallet stolen while attending a police safety lecture.", 4],
  ["dramatic irony", "The audience knows the thief is hiding behind the curtain, but the detective sits down beside it to rest.", 4],
  ["dramatic irony", "Readers know the letter was lost in the mail, but the heroine believes her friend has ignored her.", 4],
  ["dramatic irony", "We watch the villain poison the cup; the king smiles and raises it to toast his loyal friend.", 5],
  ["verbal irony", "Stepping into the freezing rain, Noor said, \"What lovely weather for a picnic.\"", 3],
  ["verbal irony", "After Leo tripped over his own feet, his friend said, \"Smooth move, Mr. Graceful.\"", 3],
  ["verbal irony", "\"Oh, wonderful,\" the coach muttered when the bus broke down for the third time.", 4],
  ["in medias res", "The novel opens with the heroine already dangling from a cliff edge and only later explains how she got there.", 7],
  ["in medias res", "The first line of the story drops readers into the middle of a sword fight on a sinking ship.", 7],
  ["frame story", "An old sailor in a tavern begins telling travellers about his strangest voyage, and that voyage becomes the main tale.", 7],
  ["frame story", "A grandmother opens her diary and reads aloud to her grandson; most of the book is the story inside the diary.", 8],
]);

mkBank("conflict", {
  "character vs. character": "a struggle between two characters", "character vs. self": "an inner struggle with one's own fears, choices or feelings",
  "character vs. nature": "a struggle against weather, animals, illness or the environment", "character vs. society": "a struggle against laws, customs or a group's beliefs",
  "character vs. technology": "a struggle against machines or technology", "character vs. supernatural": "a struggle against ghosts, magic or other forces beyond nature",
}, [
  ["character vs. character", "Maya and her rival Josie both want the lead role, and Josie spreads rumours to sabotage Maya's audition.", 1],
  ["character vs. character", "Two brothers fight over who should inherit their father's fishing boat.", 1],
  ["character vs. self", "Leo knows he should confess to breaking the vase, but he is terrified of disappointing his mother.", 1],
  ["character vs. self", "After the crash, the pilot struggles to overcome her fear of flying again.", 2],
  ["character vs. nature", "Lost in a blizzard, the hikers must find shelter before nightfall.", 1],
  ["character vs. nature", "A small fishing boat battles twenty-foot waves during a hurricane.", 1],
  ["character vs. society", "In a town where novels are outlawed, a girl secretly runs a library in her basement.", 2],
  ["character vs. society", "A new student challenges her school's rule that only boys may join the robotics team.", 2],
  ["character vs. technology", "The ship's computer refuses to open the airlock, insisting it knows better than the crew.", 3],
  ["character vs. technology", "A factory worker battles a malfunctioning robotic arm that has locked the doors and is wrecking the assembly line.", 3],
  ["character vs. supernatural", "A family discovers that the ghost in their attic wants them out of the house by midnight.", 3],
  ["character vs. supernatural", "A young knight must outwit an enchanted dragon that can read his thoughts.", 3],
]);

mkBank("pov", {
  "first person": "the narrator is a character who uses *I* or *we*", "second person": "the narrator speaks to the reader as *you*",
  "third-person limited": "an outside narrator (*he/she/they*) shares the thoughts of only one character",
  "third-person omniscient": "an outside narrator knows and shares the thoughts of several or all characters",
}, [
  ["first person", "I never meant to keep the stray dog, but by the third night I had given him a name.", 1],
  ["first person", "We crept down the stairs, and I could hear my sister breathing behind me.", 1],
  ["second person", "You open the door slowly. The hallway smells of dust, and you know you are not alone.", 2],
  ["second person", "You wake to the sound of rain and realize, with a sinking feeling, that you have overslept again.", 2],
  ["third-person limited", "Tomas stared at the test. He was sure he had studied this, but the words swam before his eyes, and he wondered whether everyone could tell he was panicking.", 2],
  ["third-person limited", "Ana watched her father pack the car, wishing she had the courage to ask why they were leaving so early.", 2],
  ["third-person omniscient", "Tomas stared at the test, certain he had forgotten everything, while Ms. Fields worried that she had made the questions too hard and the boy beside Tomas secretly hoped for a fire drill.", 3],
  ["third-person omniscient", "The villagers each believed the stranger was a thief; the stranger, for her part, thought only of the daughter she had left behind.", 3],
  ["third-person omniscient", "In the kitchen, Mom wondered whether the cake would rise, while upstairs Dev, unaware of the party, practised the trumpet and hoped nobody could hear.", 4],
]);

mkBank("char", {
  "direct characterization": "the narrator tells the reader directly what a character is like", "indirect: actions": "the character's actions reveal personality",
  "indirect: speech": "the character's words reveal personality", "indirect: appearance": "the character's looks or clothing reveal personality",
  "indirect: effect on others": "other characters' reactions reveal what the character is like", "indirect: thoughts": "the character's private thoughts reveal personality",
}, [
  ["direct characterization", "Mr. Hale was a stingy man who never gave anything away.", 1], ["direct characterization", "Priya was the bravest person in her family.", 1],
  ["indirect: actions", "Mr. Hale counted the change twice and then asked for the extra penny back.", 1], ["indirect: actions", "Owen gave his only umbrella to the old man at the bus stop and walked home in the rain.", 2],
  ["indirect: speech", "\"If you can't keep up, don't bother coming,\" Coach Diaz snapped at the new runner.", 2], ["indirect: speech", "\"Don't worry about paying me back,\" Lina told her friend. \"That's what friends are for.\"", 2],
  ["indirect: appearance", "His boots were polished to a mirror shine, and not one hair was out of place.", 3], ["indirect: appearance", "Her jacket was patched at both elbows, and dried paint flecked her fingernails.", 3],
  ["indirect: effect on others", "Whenever Grandma entered the room, the cousins stopped arguing and sat up straight.", 3], ["indirect: effect on others", "The younger kids followed Marco everywhere and copied the way he tied his shoes.", 4],
  ["indirect: thoughts", "Jun smiled and congratulated the winner, but inside he was already planning how to beat her next year.", 3], ["indirect: thoughts", "As she handed over the trophy, Ella thought, *I deserved this more than anyone.*", 4],
]);

mkBank("moods", Object.fromEntries(Object.entries(MOOD_DEF)), MOODS.map((m0) => [m0.a, m0.ex, m0.t]));

mkBank("appeals", {
  ethos: "appeals to the speaker's credibility, character or expertise", pathos: "appeals to the audience's emotions", logos: "appeals to logic, facts, numbers or reasoning",
}, [
  ["ethos", "As a nurse with twenty years in emergency rooms, I can tell you that bike helmets save lives.", 1],
  ["ethos", "Our company has built bridges in forty countries; you can trust us with yours.", 1],
  ["ethos", "Speaking as a former mayor of this town, I have seen what happens when the library budget is cut.", 2],
  ["ethos", "These guidelines were reviewed and approved by a panel of independent engineers.", 3],
  ["pathos", "Imagine a puppy shivering alone in the snow, waiting for someone to care.", 1],
  ["pathos", "Think of the joy on your grandmother's face when she opens a handwritten letter.", 1],
  ["pathos", "Every night without enough shelter beds means another child sleeping in a cold car.", 2],
  ["pathos", "Do you want to be the generation that let this forest disappear?", 3],
  ["logos", "Our school survey found that 70 percent of students skip breakfast, so a free breakfast program would reach most of them.", 1],
  ["logos", "The new bus route costs less than the old one and serves twice as many stops.", 2],
  ["logos", "If each of our town's 5,000 families recycled two pounds a week, we would keep over 250 tons out of the landfill each year.", 3],
  ["logos", "Because the bridge was designed for lighter trucks, heavier traffic will wear it out faster; therefore, weight limits are necessary.", 3],
]);

mkBank("fallacies", {
  "ad hominem": "attacks the person instead of the argument", "straw man": "distorts an opponent's argument into a weaker version that is easier to attack",
  "false dilemma": "presents only two options when more exist", "slippery slope": "claims one small step will lead to a chain of extreme results",
  bandwagon: "argues something is right because many people believe or do it", "hasty generalization": "draws a broad conclusion from too little evidence",
  "circular reasoning": "uses the conclusion as its own proof", "red herring": "distracts with an irrelevant topic",
  "false authority": "relies on someone who is not an expert on the topic", "post hoc": "assumes that because B followed A, A caused B",
  "appeal to tradition": "argues something is right because it has always been done", "tu quoque": "dismisses a claim by pointing out the speaker's hypocrisy",
  equivocation: "shifts between two meanings of the same word",
}, [
  ["ad hominem", "Why should we listen to Mr. Lee's plan for the park? He can't even keep his own lawn mowed.", 2],
  ["ad hominem", "Her argument about the budget is worthless; she failed math in high school.", 3],
  ["straw man", "My opponent wants to reduce the military budget. Clearly she wants to leave our country completely defenceless.", 3],
  ["straw man", "You think we should have fewer standardized tests? So you don't care whether students learn anything at all.", 3],
  ["false dilemma", "Either we ban phones in school completely, or students will never learn anything.", 2],
  ["false dilemma", "You're either with our plan or you're against the whole school.", 3],
  ["slippery slope", "If we let students choose one book for class, soon they'll want to choose all their classes, and then they'll stop coming to school.", 2],
  ["slippery slope", "If the town allows one food truck downtown, restaurants will close, trucks will fill the streets, and the town centre will be ruined.", 3],
  ["bandwagon", "Everyone at school is buying these sneakers, so they must be the best.", 2],
  ["bandwagon", "Millions of people downloaded this app last week; you should too.", 2],
  ["hasty generalization", "I met two rude people from that city, so everyone there must be rude.", 2],
  ["hasty generalization", "My first two cooking attempts failed, so I'm clearly terrible at everything in the kitchen.", 3],
  ["circular reasoning", "This is the best smartphone because no other phone is as good.", 4],
  ["circular reasoning", "Ms. Ortiz is a trustworthy teacher because she is honest.", 4],
  ["red herring", "I know I missed the deadline, but have you noticed how hard it is to find parking around here lately?", 4],
  ["red herring", "Asked whether she would raise taxes, the senator spoke for five minutes about her grandfather's farm.", 5],
  ["false authority", "A famous actor says this vitamin cures colds, so it must work.", 3],
  ["false authority", "My favourite pop star doubts that vaccines work, so I'm not sure anymore.", 4],
  ["post hoc", "I wore my lucky socks, and we won the game. The socks must have helped.", 4],
  ["post hoc", "Ever since the new principal arrived, it has rained every Monday. She's bringing bad weather.", 5],
  ["appeal to tradition", "We've always held the dance in the gym, so we shouldn't consider any other place.", 5],
  ["appeal to tradition", "Our family has used this remedy for generations, so it must be effective.", 6],
  ["tu quoque", "Why should I listen to you about eating vegetables? You eat fries every day.", 7],
  ["tu quoque", "The senator criticizes wasteful spending, but she flew first class last year, so her point is meaningless.", 7],
  ["equivocation", "A feather is light. Whatever is light cannot be dark. Therefore, a feather cannot be dark.", 8],
  ["equivocation", "The law says all people are equal, but people are obviously unequal in height, so the law is false.", 8],
]);

mkBank("propaganda", {
  bandwagon: "urges you to join the crowd", "glittering generalities": "uses vague, attractive words with little real meaning",
  testimonial: "uses a famous or admired person's endorsement", "plain folks": "presents the speaker or product as ordinary and down-to-earth",
  "name-calling": "attaches negative labels to an opponent or idea", "card stacking": "presents only the facts that favour one side and hides the rest",
  transfer: "links a product or person to a respected symbol so its prestige rubs off", "fear appeal": "tries to frighten the audience into agreeing",
  "snob appeal": "suggests that buying or believing makes you elite or superior",
}, [
  ["bandwagon", "Join the thousands of families who've already switched to Brightwave Internet!", 3], ["bandwagon", "Don't be the last one in your class without a Zippo Scooter.", 3],
  ["glittering generalities", "Vote Ramirez: freedom, family, and a brighter tomorrow.", 3], ["glittering generalities", "Sunrise Cereal: the taste of pure goodness.", 3],
  ["testimonial", "Olympic swimmer Dana Cole says, \"I start every race day with AquaFuel.\"", 3], ["testimonial", "\"This mattress changed my life,\" says TV chef Marco Bell.", 4],
  ["plain folks", "I'm just a farmer's kid from Millbrook, like you. I know what hard work means.", 4], ["plain folks", "Grandma's Kitchen soup: made by regular folks, for regular folks.", 4],
  ["name-calling", "My opponent's reckless, out-of-touch scheme will ruin this town.", 4], ["name-calling", "Don't fall for the so-called experts and their junk science.", 5],
  ["card stacking", "The ad praises the phone's long battery life and bright screen but never mentions that it costs twice as much as its rivals.", 5],
  ["card stacking", "The brochure shows the resort's pools and spa but leaves out the construction site next door.", 5],
  ["transfer", "The candidate gave her speech in front of a huge national flag and a row of uniformed veterans.", 5], ["transfer", "A soft-drink ad shows its can beside smiling astronauts and a rocket launch.", 6],
  ["fear appeal", "Without a SafeHome alarm, your family could be the next victim.", 4], ["fear appeal", "If Measure 4 fails, our schools will collapse.", 5],
  ["snob appeal", "Velour Watches: worn by the few who can tell the difference.", 5], ["snob appeal", "The members-only club where the city's most successful people unwind.", 6],
]);

mkBank("rhet", {
  anaphora: "repeats the same word or phrase at the beginning of successive clauses or sentences", epistrophe: "repeats the same word or phrase at the end of successive clauses",
  antithesis: "sets contrasting ideas side by side in parallel form", chiasmus: "reverses the order of words or ideas in two parallel phrases (A-B, B-A)",
  "rhetorical question": "asks a question for effect, not to get an answer", asyndeton: "leaves out conjunctions between a series of words or clauses",
  polysyndeton: "uses many conjunctions in a row", litotes: "makes an understatement by denying the opposite (*not bad* = good)",
  zeugma: "uses one word to govern two others in different senses",
}, [
  ["anaphora", "We will rebuild the bridge. We will reopen the school. We will restore this town.", 5],
  ["anaphora", "Every child deserves a meal; every child deserves a book; every child deserves a chance.", 5],
  ["epistrophe", "A house built on lies will fall; a friendship built on lies will fall; a nation built on lies will fall.", 6],
  ["epistrophe", "The square was silent at dawn; the harbour was still at dawn; even the gulls rested at dawn.", 6],
  ["antithesis", "Many speak; few listen.", 5], ["antithesis", "Criticizing is easy; creating is hard.", 5],
  ["chiasmus", "We do not live to work; we work to live.", 7], ["chiasmus", "Don't let your fears choose your path; choose a path that conquers your fears.", 7],
  ["rhetorical question", "If we do not protect the river, who will?", 4], ["rhetorical question", "How many more potholes must we drive around before the council acts?", 4],
  ["asyndeton", "They cooked, cleaned, laughed, argued, forgave.", 6], ["asyndeton", "We need courage, patience, honesty, grit.", 6],
  ["polysyndeton", "We packed the tents and the stoves and the maps and the food and the hope that the rain would stop.", 6],
  ["polysyndeton", "The storm took the roof and the fence and the barn and the old oak tree.", 6],
  ["litotes", "The view from the summit was not unpleasant.", 7], ["litotes", "Winning the championship is no small achievement.", 7],
  ["zeugma", "She lost her keys and her temper on the same afternoon.", 8], ["zeugma", "He caught the early train and a terrible cold.", 8],
]);

mkBank("lenses", {
  formalist: "examines the text itself: structure, imagery, word choice and form", feminist: "examines gender roles and the treatment of women",
  Marxist: "examines social class, money and power", psychoanalytic: "examines hidden desires, fears and the unconscious mind",
  "reader-response": "examines how readers' experiences shape the meaning they make", historicist: "examines the historical and cultural context of the text",
  postcolonial: "examines colonialism, empire and whose voices are heard or silenced", ecocritical: "examines the relationship between people and the natural world",
}, [
  ["formalist", "How do the poem's images of light and shadow work together to create its meaning, regardless of who wrote it?", 8],
  ["formalist", "How does the novel's repeated motif of locked doors build tension from chapter to chapter?", 8],
  ["feminist", "How are the women's choices limited by the expectations placed on them in the novel?", 8],
  ["feminist", "Why do the female characters speak far less than the male characters, and what does that reveal?", 8],
  ["Marxist", "How does the factory owner's wealth shape his power over the workers in the story?", 8],
  ["Marxist", "What does the novel suggest about social class and who has access to education?", 8],
  ["psychoanalytic", "What hidden fears or desires might explain the hero's recurring nightmares?", 8],
  ["psychoanalytic", "How does the narrator's troubled relationship with his father shape his choices?", 8],
  ["reader-response", "How does my own experience of changing schools affect the way I understand the main character?", 8],
  ["reader-response", "Why might different readers feel sympathy for the villain at different points in the story?", 8],
  ["historicist", "How did the political events of the 1930s shape the way this play was written and received?", 8],
  ["historicist", "What do newspapers and letters from the author's time reveal about the novel's references?", 8],
  ["postcolonial", "How does the novel represent the colonized people, and whose voices are left out?", 8],
  ["postcolonial", "How does the story show the effects of empire on local language and identity?", 8],
  ["ecocritical", "How does the poem portray the relationship between humans and the natural world?", 8],
  ["ecocritical", "What does the novel suggest about responsibility for the land and its creatures?", 8],
]);

const LABEL_ASK = {
  fig: "Which kind of figurative language is used?", devices: "Which literary device does this example show?", conflict: "What type of conflict is described?",
  pov: "From which point of view is this passage told?", char: "Which method of characterization does the author use?", moods: "What is the mood of the verb in this sentence?",
  appeals: "Which rhetorical appeal does this statement mainly use?", fallacies: "Which logical fallacy does this statement contain?",
  propaganda: "Which propaganda technique does this message use?", rhet: "Which rhetorical device is used?", lenses: "A critic asks this question. Which critical lens is the critic using?",
};
const LABEL_LESSON = {
  fig: "**Figurative language** means words used beyond their literal meaning to create pictures or feelings.\n\n- **Simile**: compares with *like* or *as* (*as smooth as glass*). **Metaphor**: says one thing *is* another (*my brother is a tornado*).\n- **Personification**: human qualities for non-human things (*the floor groaned*). **Hyperbole**: huge exaggeration (*a million times*).\n- **Idiom**: an expression whose meaning is not literal (*a piece of cake*). **Onomatopoeia**: sound words (*sizzle*). **Alliteration**: repeated first consonant sounds.\n- Advanced: **oxymoron** (*bittersweet*), **paradox** (a true-seeming contradiction), **understatement**, **apostrophe** (addressing something absent), **metonymy** (*the crown* for the monarchy), **synecdoche** (*hands* for workers), **pun** (a play on meanings).",
  devices: "Authors use **literary devices** to shape how readers experience a story.\n\n- **Foreshadowing** hints at future events. **Flashback** jumps back in time.\n- **Imagery** appeals to the senses. **Symbolism** lets an object stand for an idea (a caged bird for feeling trapped). **Allusion** refers to a famous story, person or event.\n- **Irony**: *situational* (the outcome is the opposite of what we expect), *dramatic* (the audience knows what a character does not), *verbal* (saying the opposite of what you mean).\n- Structure: **in medias res** starts in the middle of the action; a **frame story** wraps one story inside another.",
  conflict: "**Conflict** is the struggle that drives a plot.\n\n- **External** conflicts: character vs. **character**, vs. **nature** (storms, animals, illness), vs. **society** (laws, customs), vs. **technology**, vs. the **supernatural**.\n- **Internal** conflict: character vs. **self** (fear, guilt, a hard decision).\n\nAsk: what or whom is the character struggling against? If the struggle happens inside the character's mind, it is internal.",
  pov: "**Point of view** is the position from which a story is told.\n\n- **First person**: the narrator is a character (*I*, *we*).\n- **Second person**: the reader is *you*.\n- **Third-person limited**: an outside narrator (*he, she, they*) shows the thoughts of just one character.\n- **Third-person omniscient**: an all-knowing outside narrator reveals the thoughts of many characters.\n\nCheck the pronouns, then ask: whose thoughts can I see?",
  char: "**Characterization** is how an author reveals what a character is like.\n\n**Direct** characterization simply tells us: *Mr. Hale was stingy.*\n\n**Indirect** characterization shows us, and we infer. A handy memory aid is STEAL: **S**peech, **T**houghts, **E**ffect on others, **A**ctions, **L**ooks. *Mr. Hale counted the change twice* shows stinginess through action.",
  moods: "A verb's **mood** shows the speaker's attitude toward the action.\n\n- **Indicative**: states facts or opinions. *The library closes at eight.*\n- **Imperative**: gives commands. *Close the gate.*\n- **Interrogative**: asks questions. *Did you feed the fish?*\n- **Conditional**: what would, could or might happen. *I would help, but my hands are full.*\n- **Subjunctive**: wishes, demands, or things contrary to fact. *I wish I were taller. The coach insists that every player arrive on time.* Notice the unusual verb forms *were* and *arrive*.",
  appeals: "Persuasive writers use three classic **appeals**:\n\n- **Ethos** (credibility): *As a nurse for twenty years...* Trust me because of who I am or what I know.\n- **Pathos** (emotion): *Imagine a puppy shivering in the snow...* Feel something.\n- **Logos** (logic): *Our survey found 70 percent...* Follow the facts and reasoning.\n\nStrong arguments usually blend all three. Ask what the sentence mainly relies on: the speaker's authority, the audience's feelings, or evidence and reasoning.",
  fallacies: "A **logical fallacy** is a flaw in reasoning that can make a weak argument sound convincing.\n\nCommon ones: **ad hominem** (attacking the person), **straw man** (twisting the other side's view), **false dilemma** (only two options), **slippery slope** (one step leads to disaster), **bandwagon** (everyone does it), **hasty generalization** (too little evidence), **circular reasoning** (the conclusion proves itself), **red herring** (changing the subject), **false authority**, **post hoc** (after it, so because of it).\n\nTo identify a fallacy, ask exactly where the reasoning goes wrong.",
  propaganda: "**Propaganda techniques** try to persuade by working on feelings instead of offering solid reasons.\n\n- **Bandwagon**: everyone is doing it. **Snob appeal**: only the best people do it.\n- **Testimonial**: a celebrity endorses it. **Plain folks**: I am just like you.\n- **Glittering generalities**: vague, shiny words (*freedom*, *goodness*). **Name-calling**: negative labels.\n- **Card stacking**: only the good facts. **Transfer**: borrowing the glow of a symbol (a flag, astronauts). **Fear appeal**: something terrible will happen.\n\nSpotting the technique helps you ask: where is the actual evidence?",
  rhet: "**Rhetorical devices** shape the sound and force of language.\n\n- **Anaphora**: repetition at the start (*We will rebuild... We will reopen...*). **Epistrophe**: repetition at the end.\n- **Antithesis**: contrast in parallel form (*Many speak; few listen*). **Chiasmus**: reversed order (*live to work... work to live*).\n- **Rhetorical question**: asked for effect. **Asyndeton**: no conjunctions (*cooked, cleaned, laughed*). **Polysyndeton**: many conjunctions (*and... and... and*).\n- **Litotes**: understatement by negation (*not unpleasant*). **Zeugma**: one word used in two senses (*lost her keys and her temper*).",
  lenses: "**Literary theory** offers different lenses for reading the same text.\n\n- **Formalist** (New Criticism): the text alone, its form, imagery and structure.\n- **Feminist**: gender and power. **Marxist**: class and money. **Psychoanalytic**: the unconscious, desire and fear.\n- **Reader-response**: how readers create meaning. **Historicist**: the historical context. **Postcolonial**: empire and silenced voices. **Ecocritical**: humans and nature.\n\nEach lens asks a characteristic kind of question. No lens is the one correct reading; each reveals something different.",
};
// Labels that a single example can fit at the same time; never offered as a wrong answer for each other.
const LABEL_CONFLICT = {
  fig: { idiom: ["metaphor", "hyperbole", "synecdoche"], metaphor: ["idiom", "hyperbole"], hyperbole: ["idiom", "metaphor"], apostrophe: ["personification"],
    personification: ["apostrophe", "metonymy"], metonymy: ["synecdoche", "personification"], synecdoche: ["metonymy", "idiom"], oxymoron: ["paradox"], paradox: ["oxymoron"] },
  devices: { symbolism: ["foreshadowing"], foreshadowing: ["symbolism"] },
  fallacies: { "tu quoque": ["ad hominem"], "ad hominem": ["tu quoque"] },
  rhet: { chiasmus: ["antithesis"], antithesis: ["chiasmus"] },
};
function labelGen(name) {
  return {
    lesson: LABEL_LESSON[name],
    gen(r, level, p = {}) {
      const bank = LB[name];
      const labels = p.labels || Object.keys(bank.defs);
      let band = bank.items.filter((x) => labels.includes(x.a) && (!p.t || (x.t >= p.t[0] && x.t <= p.t[1])));
      if (band.length < 4) band = bank.items.filter((x) => labels.includes(x.a));
      const it = r.pick(levelPool(band, level));
      const others = r.shuffle(labels.filter((l) => l !== it.a && !((LABEL_CONFLICT[name] || {})[it.a] || []).includes(l)));
      const n = Math.min(nCh(level), others.length + 1);
      const res = mcq(r, {
        q: `${LABEL_ASK[name]}\n\n> ${it.ex}`, correct: it.a, wrongs: others, n, data: { bank: name, key: it.key },
        hints: ["Reread the example and notice what is special about the way it is written.", `Match it to a definition: which choice ${bank.defs[it.a].split(" ").slice(0, 4).join(" ")}...?`],
        steps: [],
      });
      const wrongShown = res.choices.filter((c) => c !== it.a).slice(0, 2);
      res.steps = [`**${it.a}**: ${bank.defs[it.a]}.`, `In this example, that is exactly what happens.`, ...wrongShown.map((w) => `It is not **${w}**, which ${bank.defs[w]}.`)];
      return res;
    },
  };
}
for (const k of Object.keys(LB)) G[`eu.label.${k}`] = labelGen(k);

/* ===================================================== THEME VS TOPIC */
const THEMES = [
  ["True friendship means being honest even when the truth is hard to hear.", ["friendship", "Two friends argue and then make up.", "Friends are people we spend time with."], 1],
  ["Courage is acting in spite of fear, not the absence of fear.", ["courage", "A girl rescues her brother from a frozen pond.", "being afraid"], 1],
  ["Greed can destroy the very things a person values most.", ["greed and money", "A king's touch turns his food into gold.", "rich people"], 2],
  ["People often discover their strength only when they are tested.", ["strength", "A boy survives alone in the woods for a week.", "survival in nature"], 2],
  ["Clinging to the past can keep a person from living in the present.", ["memories", "An old woman keeps her house exactly as it was in 1960.", "the past"], 3],
  ["Prejudice is often rooted in fear of the unfamiliar.", ["prejudice", "A town distrusts a new family that moves in.", "different cultures"], 4],
  ["Ambition without conscience leads to ruin.", ["ambition", "A soldier murders his king to take the throne.", "power and kings"], 5],
  ["Belonging is something we build, not something we are simply given.", ["belonging", "A girl moves to a new country and starts a garden club.", "moving to a new place"], 5],
  ["Technology can connect people while also isolating them.", ["technology", "A family texts each other from different rooms of the same house.", "phones and computers"], 6],
  ["The pursuit of perfection can prevent us from appreciating what is good.", ["perfectionism", "A painter destroys every canvas she finishes.", "art"], 6],
  ["A humane society must balance justice with mercy.", ["justice", "A judge must sentence a starving boy who stole bread.", "courts and laws"], 7],
  ["Identity is shaped as much by the stories we tell about ourselves as by facts.", ["identity", "A man invents a heroic past and begins to believe it.", "telling stories"], 8],
].map(([a, wrongs, t], i) => ({ key: i, a, wrongs, t }));
G["eu.theme"] = {
  lesson: "A **topic** is what a story is about, usually a word or phrase: *friendship*, *courage*.\n\nA **theme** is the message the story conveys about that topic, written as a complete sentence that could apply to life beyond the story: *True friendship means being honest even when the truth is hard to hear.*\n\nA theme is not a plot summary (*Two friends argue and then make up*) and not a trivial statement everyone already agrees with. To find a theme, ask: what does the main character learn or fail to learn, and what does the ending suggest about people in general?",
  gen(r, level) {
    const it = r.pick(levelPool(THEMES, level));
    return mcq(r, {
      q: "Which of these is a **theme statement** (a message about life), rather than a topic or a plot summary?", correct: it.a, wrongs: it.wrongs, n: level <= 1 ? 3 : 4,
      data: { key: it.key },
      hints: ["A theme is a complete sentence, not just a word or phrase.", "A theme makes a point about life in general, not about what happens to specific characters."],
      steps: [`"${it.a}" is a general message about life.`, `*${it.wrongs[0]}* is only a topic; "${it.wrongs[1]}" summarizes events.`],
    });
  },
};

/* ===================================================== FAMOUS WORKS */
const WORKS = [
  ["Romeo and Juliet", "William Shakespeare"], ["Hamlet", "William Shakespeare"], ["Pride and Prejudice", "Jane Austen"], ["Frankenstein", "Mary Shelley"],
  ["The Odyssey", "Homer"], ["Things Fall Apart", "Chinua Achebe"], ["The Great Gatsby", "F. Scott Fitzgerald"], ["To Kill a Mockingbird", "Harper Lee"],
  ["Nineteen Eighty-Four", "George Orwell"], ["Beloved", "Toni Morrison"], ["The Crucible", "Arthur Miller"], ["Of Mice and Men", "John Steinbeck"],
  ["Jane Eyre", "Charlotte Brontë"], ["Wuthering Heights", "Emily Brontë"], ["The Scarlet Letter", "Nathaniel Hawthorne"], ["Moby-Dick", "Herman Melville"],
  ["Their Eyes Were Watching God", "Zora Neale Hurston"], ["One Hundred Years of Solitude", "Gabriel García Márquez"], ["Don Quixote", "Miguel de Cervantes"],
  ["Fahrenheit 451", "Ray Bradbury"], ["Lord of the Flies", "William Golding"], ["A Raisin in the Sun", "Lorraine Hansberry"],
  ["Adventures of Huckleberry Finn", "Mark Twain"], ["Great Expectations", "Charles Dickens"],
].map(([w, a], i) => ({ key: i, w, a, t: i < 8 ? 1 : i < 16 ? 3 : 5 }));
G["eu.authors"] = {
  lesson: "Some books are read and referred to so often that knowing their authors is part of being a well-read person. Writers allude to them, critics compare new books to them, and exams expect you to recognise them.\n\nA few anchors: **William Shakespeare** wrote plays such as *Romeo and Juliet* and *Hamlet*. **Jane Austen** wrote *Pride and Prejudice*. **Mary Shelley** wrote *Frankenstein*. **Homer** is credited with *The Odyssey*. **Chinua Achebe** wrote *Things Fall Apart*.\n\nTitles of full-length works are written in *italics*.",
  gen(r, level) {
    const it = r.pick(levelPool(WORKS, level));
    const wrongs = r.shuffle([...new Set(WORKS.filter((x) => x.a !== it.a).map((x) => x.a))]);
    return mcq(r, {
      q: `Who wrote *${it.w}*?`, correct: it.a, wrongs, n: nCh(level), data: { key: it.key },
      hints: ["Think about when and where the work was written.", `The author's surname begins with ${it.a.split(" ").pop()[0]}.`],
      steps: [`*${it.w}* was written by **${it.a}**.`],
    });
  },
};

/* ===================================================== METER */
const FEET = { iamb: ["da", "DUM"], trochee: ["DUM", "da"], anapest: ["da", "da", "DUM"], dactyl: ["DUM", "da", "da"], spondee: ["DUM", "DUM"] };
const FOOT_ADJ = { iamb: "iambic", trochee: "trochaic", anapest: "anapestic", dactyl: "dactylic", spondee: "spondaic" };
const COUNT_NAME = { 1: "monometer", 2: "dimeter", 3: "trimeter", 4: "tetrameter", 5: "pentameter", 6: "hexameter" };
const SCANNED = [
  "the RAIN came DOWN a-CROSS the HILL", "the CAN-dle BURNED be-SIDE the EMP-ty BED", "the RIV-er WAN-ders SLOW-ly TO the SEA", "the SNOW is FALL-ing SOFT",
  "PIP-ers PLAY-ing IN the MEAD-ow", "TELL me WHERE the SWAL-lows WAN-der", "DOWN the VAL-ley RUNS the RIV-er", "SIL-ver MOON-light FALL-ing",
  "in the DARK of the NIGHT when the WIND starts to BLOW", "and the BOATS in the BAY are all ROCK-ing a-SLEEP", "at the EDGE of the WOOD by the GATE",
  "HUR-ry-ing DOWN to the HAR-bor-side", "MER-ri-ly DANC-ing a-ROUND in the MEAD-ow-land",
];
function scan(line) {
  const syl = line.split(/[\s-]+/).filter(Boolean);
  const st = syl.map((s) => s === s.toUpperCase());
  for (const [foot, pat] of Object.entries(FEET)) {
    if (foot === "spondee" || st.length % pat.length) continue;
    if (st.every((x, i) => x === (pat[i % pat.length] === "DUM"))) return { foot, n: st.length / pat.length };
  }
  return null;
}
const meterName = (foot, n) => `${FOOT_ADJ[foot]} ${COUNT_NAME[n]}`;
G["eu.meter"] = {
  lesson: "**Meter** is the regular pattern of stressed (DUM) and unstressed (da) syllables in a line of poetry. One unit of the pattern is a **foot**.\n\n- **Iamb**: da-DUM (*to-DAY*). **Trochee**: DUM-da (*GAR-den*). **Anapest**: da-da-DUM (*in-ter-RUPT*). **Dactyl**: DUM-da-da (*BEAU-ti-ful*). **Spondee**: DUM-DUM.\n\nCount the feet in a line and name it: 3 feet = **trimeter**, 4 = **tetrameter**, 5 = **pentameter**, 6 = **hexameter**.\n\nPut them together: *the CAN-dle BURNED be-SIDE the EMP-ty BED* has five iambs, so it is **iambic pentameter**, the meter of Shakespeare's sonnets.",
  gen(r, level) {
    const feetBasic = ["iamb", "trochee", "anapest", "dactyl"];
    const mode = L(level, ["foot", "foot", "count", "full", "line"]);
    if (mode === "line") {
      const i = r.int(0, SCANNED.length - 1), sc = scan(SCANNED[i]);
      const correct = meterName(sc.foot, sc.n);
      const wrongs = [];
      for (const f of feetBasic) for (const n of [sc.n - 1, sc.n, sc.n + 1]) if (n >= 2 && n <= 6) wrongs.push(meterName(f, n));
      return mcq(r, {
        q: `Stressed syllables are in CAPITALS. What is the meter of this line?\n\n> ${SCANNED[i]}`, correct, wrongs: r.shuffle(wrongs), n: 5, data: { mode, i },
        hints: ["Mark each syllable as da (lowercase) or DUM (capitals) and find the repeating unit.", "Then count how many times the unit repeats."],
        steps: [`The repeating foot is the **${sc.foot}** (${FEET[sc.foot].join("-")}).`, `It repeats ${sc.n} times: ${COUNT_NAME[sc.n]}.`, `Meter: **${correct}**.`],
      });
    }
    const foot = r.pick(level <= 1 ? ["iamb", "trochee"] : level === 2 ? feetBasic : feetBasic.concat(level >= 4 ? ["spondee"] : []));
    const n = mode === "foot" ? (level === 1 ? 1 : r.int(2, 4)) : r.int(2, 6);
    const pattern = Array(n).fill(FEET[foot].join("-")).join("  ");
    if (mode === "foot") {
      return mcq(r, {
        q: `Which foot is repeated in this stress pattern?\n\n> ${pattern}`, correct: foot, wrongs: Object.keys(FEET).filter((f) => f !== foot), n: level === 1 ? 3 : 4,
        data: { mode, foot, n },
        hints: ["DUM is a stressed syllable; da is unstressed.", "Does each unit start with a stress or end with one? How many syllables does it have?"],
        steps: [`Each unit is ${FEET[foot].join("-")}.`, `That foot is the **${foot}**.`],
      });
    }
    if (mode === "count") {
      return mcq(r, {
        q: `A line with **${n}** ${foot}s (${FEET[foot].join("-")} repeated ${n} times) is called ${foot === "iamb" ? "an" : "a"} ${foot === "iamb" ? "iambic" : FOOT_ADJ[foot]} ___. Which word completes the name?`,
        correct: COUNT_NAME[n], wrongs: Object.values(COUNT_NAME).filter((x) => x !== COUNT_NAME[n]), n: 4, data: { mode, foot, n },
        hints: ["The names come from Greek numbers: di = 2, tri = 3, tetra = 4, penta = 5, hexa = 6.", "Add *-meter* to the number prefix."],
        steps: [`${n} feet → **${COUNT_NAME[n]}**.`],
      });
    }
    const correct = meterName(foot, n);
    const wrongs = [];
    for (const f of Object.keys(FEET)) for (const k of [n - 1, n, n + 1]) if (k >= 2 && k <= 6) wrongs.push(meterName(f, k));
    return mcq(r, {
      q: `What is the meter of a line with this stress pattern?\n\n> ${pattern}`, correct, wrongs: r.shuffle(wrongs), n: 4, data: { mode, foot, n },
      hints: ["First name the foot, then count the feet.", `Count the groups: there are ${n}.`],
      steps: [`Foot: ${foot} (${FEET[foot].join("-")}). Number of feet: ${n}.`, `Meter: **${correct}**.`],
    });
  },
};

/* ===================================================== RHYME SCHEME */
const RHYMES = {
  ight: ["The harbor lamps begin to light", "A heron lifts in silent flight", "The sails go pale, then ghostly white", "And stars come out to guard the night", "The gulls have vanished out of sight"],
  ay: ["The fishing boats come home today", "The cliffs are wrapped in evening gray", "The children run along the bay", "The tide pulls all the sand away", "The old men sit and wish to stay"],
  ore: ["The waves roll gently to the shore", "A lantern glows above the door", "The wind is louder than before", "The surf begins its sleepy roar", "Wet footprints cross the wooden floor"],
  ee: ["The moon climbs slowly from the sea", "A sparrow settles in the tree", "The boats are rocking, loose and free", "A cold breeze whispers close to me", "The lighthouse turns its silver key"],
  own: ["The fog comes rolling through the town", "The sun has finally settled down", "The marsh grass turns from green to brown", "The church bell wears a copper crown", "The puppet show has one tired clown"],
  ain: ["The clouds are heavy now with rain", "A cart goes rattling down the lane", "A whistle echoes from the train", "The gardens sparkle, wet and plain", "The barn is full of golden grain"],
  old: ["The evening air is growing cold", "The fishermen are weathered, old", "The sunset spills its liquid gold", "Their stories wait, still left untold", "The nets are mended, wrapped, and rolled"],
  all: ["We hear the distant owl's call", "The ivy climbs the garden wall", "The leaves begin their slow, soft fall", "The lanterns light the empty hall", "The cat curls up, a sleeping ball"],
  eep: ["The valley settles into sleep", "The quiet water, dark and deep", "The shepherd gathers in his sheep", "The path is narrow, rough, and steep", "The secrets that the hills still keep"],
  one: ["The path is paved with ancient stone", "The heron waits there all alone", "The wind has made its presence known", "The garden roses, fully grown", "The farmer's dog has found a bone"],
  ong: ["The crickets start their evening song", "The shadows stretch out thin and long", "The current, swift and cold and strong", "The ducks go paddling along", "The old bell sounds its gentle gong"],
  ire: ["The cottage windows glow with fire", "The swallows gather on the wire", "The clouds climb up the chapel spire", "The sky turns red, a burning pyre", "The weary horses start to tire"],
};
const RHYME_KEYS = Object.keys(RHYMES);
const canonScheme = (s) => { const m0 = {}; let next = 65; return s.split("").map((c) => (m0[c] || (m0[c] = String.fromCharCode(next++)))).join(""); };
G["eu.rhymeScheme"] = {
  lesson: "A **rhyme scheme** is the pattern of end rhymes in a poem, labelled with letters.\n\nGive the first line's ending sound the letter **A**. Every later line that rhymes with it is also A. The first new ending sound is **B**, the next new one is **C**, and so on.\n\n*...light* (A) / *...today* (B) / *...flight* (A) / *...bay* (B) → **ABAB**.\n\nCommon schemes: couplets **AABB**, alternate rhyme **ABAB**, enclosed rhyme **ABBA**, ballad stanza **ABCB**, limerick **AABBA**, Shakespearean sonnet **ABAB CDCD EFEF GG**. Rhyme depends on sound, not spelling: *rain* and *lane* rhyme.",
  gen(r, level) {
    const schemes = L(level, [["AABB", "ABAB"], ["AABB", "ABAB", "ABCB", "ABBA"], ["AABBA", "ABABCC", "ABCB", "AAAA", "ABBA"], ["ABABCDCD", "AABBCC", "ABCBDEFE", "ABABCC"], ["ABABCDCDEFEFGG", "ABBAABBA", "AABBA", "ABABCDCD"]]);
    const scheme = r.pick(schemes);
    const letters = [...new Set(scheme.split(""))];
    const fams = r.sample(RHYME_KEYS, letters.length);
    const famOf = Object.fromEntries(letters.map((l, i) => [l, fams[i]]));
    const used = {}, lines = [];
    for (const l of scheme) {
      const f = famOf[l];
      if (!used[f]) used[f] = r.shuffle(RHYMES[f].map((_, i) => i));
      lines.push(RHYMES[f][used[f].shift()]);
    }
    const poem = lines.map((x, i) => x + (i === lines.length - 1 ? "." : ",")).join("\n");
    const data = { lines, scheme };
    const hints = ["Look only at the last word of each line.", "Label the first ending A. Each new ending sound gets the next letter; rhyming lines share a letter."];
    const steps = [lines.map((x, i) => `${x.split(" ").pop()} → ${scheme[i]}`).join(", "), `Rhyme scheme: **${scheme}**.`];
    if (level >= 4) return { q: `What is the rhyme scheme of this stanza? Type the letters (for example ABAB).\n\n${quote(poem.split("\n"))}`, a: textAns(scheme), keypad: "text", data, hints, steps };
    const wrongs = new Set();
    const pool = ["AABB", "ABAB", "ABBA", "ABCB", "AAAA", "ABCA", "AABA", "ABAA", "AABBA", "ABABA", "ABBAA", "AABAB", "ABABCC", "AABBCC", "ABCABC", "ABBACC"];
    for (const s of pool) if (s.length === scheme.length && s !== scheme) wrongs.add(s);
    for (let i = 0; i < scheme.length && wrongs.size < 8; i++) for (const c of "ABCD") { const m0 = canonScheme(scheme.slice(0, i) + c + scheme.slice(i + 1)); if (m0 !== scheme) wrongs.add(m0); }
    return mcq(r, { q: `What is the rhyme scheme of this stanza?\n\n${quote(poem.split("\n"))}`, correct: scheme, wrongs: r.shuffle([...wrongs]), n: nCh(level), data, hints, steps });
  },
};

/* ===================================================== STANZAS & FORMS */
const STANZA = { 2: "couplet", 3: "tercet", 4: "quatrain", 5: "cinquain", 6: "sestet", 8: "octave" };
const FORMS = [
  ["haiku", "a three-line poem, often about nature, with lines of 5, 7 and 5 syllables", 2],
  ["limerick", "a humorous five-line poem with the rhyme scheme AABBA", 2],
  ["free verse", "poetry with no regular meter or rhyme scheme", 2],
  ["sonnet", "a fourteen-line poem, usually in iambic pentameter, with a set rhyme scheme", 3],
  ["ballad", "a poem that tells a story in short stanzas, often quatrains rhyming ABCB, originally meant to be sung", 3],
  ["ode", "a formal lyric poem that praises or celebrates a person, object or idea", 4],
  ["elegy", "a reflective poem that mourns someone who has died or something that has been lost", 4],
  ["blank verse", "unrhymed lines of iambic pentameter", 5],
  ["villanelle", "a nineteen-line poem with two repeating refrains and only two rhyme sounds", 5],
  ["epic", "a long narrative poem about the deeds of a hero, often involving gods or a whole people", 5],
  ["dramatic monologue", "a poem in which one speaker addresses a silent listener and reveals his or her character", 6],
].map(([a, d, t], i) => ({ key: i, a, d, t }));
G["eu.poetryForms"] = {
  lesson: "A **stanza** is a group of lines in a poem, like a paragraph in prose. Stanzas are named by their number of lines: 2 = **couplet**, 3 = **tercet**, 4 = **quatrain**, 5 = **cinquain**, 6 = **sestet**, 8 = **octave**.\n\nWhole poems also come in **forms** with rules: a **haiku** has three lines of 5-7-5 syllables; a **limerick** is a funny five-liner rhyming AABBA; a **sonnet** has fourteen lines; a **villanelle** has nineteen lines and two refrains; **free verse** has no regular meter or rhyme; **blank verse** is unrhymed iambic pentameter. An **ode** praises, an **elegy** mourns, and an **epic** tells a hero's long story.",
  gen(r, level) {
    if (level <= 2) {
      const n = r.pick(level === 1 ? [2, 3, 4] : [2, 3, 4, 5, 6, 8]);
      const reverse = level === 2 && r.chance(0.5);
      if (reverse) return mcq(r, { q: `How many lines are in a **${STANZA[n]}**?`, correct: String(n), wrongs: Object.keys(STANZA).filter((k) => +k !== n), n: 4, data: { mode: "count", n }, hints: ["Think of the number prefix: *tri* (3), *quat* (4), *cinq* (5), *sest* (6), *oct* (8).", "A couplet is a pair."], steps: [`A ${STANZA[n]} has **${n}** lines.`] });
      return mcq(r, { q: `A stanza with **${n}** lines is called a...`, correct: STANZA[n], wrongs: Object.values(STANZA).filter((x) => x !== STANZA[n]), n: level === 1 ? 3 : 4, data: { mode: "name", n }, hints: ["Stanza names come from number words.", "Couple = 2, tri = 3, quat = 4, cinq = 5, sest = 6, oct = 8."], steps: [`${n} lines → **${STANZA[n]}**.`] });
    }
    const it = r.pick(levelPool(FORMS, level));
    return mcq(r, {
      q: `Which poetic form is described?\n\n> ${capFirst(it.d)}.`, correct: it.a, wrongs: r.shuffle(FORMS.filter((x) => x.key !== it.key).map((x) => x.a)), n: nCh(level),
      data: { mode: "form", key: it.key },
      hints: ["Look for numbers in the description: line counts, syllables, rhyme patterns.", "Then look at purpose: to tell a story, praise, mourn or amuse."],
      steps: [`This describes a **${it.a}**: ${it.d}.`],
    });
  },
};

/* ===================================================== CLAIM, EVIDENCE, REASONING */
const CER = [
  ["Our school should install water-bottle refill stations.", "Last year, the cafeteria sold over 12,000 plastic bottles of water.", "Refill stations would let students drink water without creating that much plastic waste.", "Some people argue that the stations are too expensive to install."],
  ["Students should be allowed to listen to music during independent work.", "In Ms. Park's class survey, 80 percent of students said music helps them focus.", "If students focus better, they are likely to finish more of their work during class.", "Critics say that music can distract students while they read."],
  ["The town should build a dog park.", "The animal shelter reports that dog adoptions in town have doubled in five years.", "With more dogs, owners need safe places for them to exercise off the leash.", "Others worry that a dog park would be noisy for nearby homes."],
  ["Recess should come before lunch.", "At Fairview Elementary, food waste dropped by a third after recess was moved earlier.", "Students who have already played are hungrier and less rushed, so they eat more of their meal.", "Some teachers fear students will be too excited to eat calmly."],
  ["Our library should stay open until 9 p.m.", "A count last spring found that about 60 students waited outside each evening when it closed at 6.", "Longer hours would give these students a quiet place to study after practices and jobs.", "Opponents point out that longer hours require paying more staff."],
  ["Every student should learn basic first aid.", "In a district survey, fewer than one in five students knew how to help someone who was choking.", "Because emergencies can happen anywhere, more trained people means faster help.", "Some parents feel first aid should be taught at home, not at school."],
  ["Our city should replace some parking spaces with bike lanes.", "In the city's pilot program, bicycle trips on Main Street tripled after a lane was added.", "Safer routes encourage more people to bike, which reduces traffic and pollution.", "Store owners argue that losing parking will drive customers away."],
  ["High schools should start at 8:30 a.m. or later.", "Sleep researchers have found that teenagers' internal clocks shift later during adolescence.", "A later start would match students' schedules to their biology, which should improve alertness.", "Some families say a later start would make it harder for parents to get to work on time."],
].map(([claim, evidence, reasoning, counter], i) => ({ key: i, claim, evidence, reasoning, counter, t: i + 1 }));
const CER_DEF = {
  claim: "the **claim** is the writer's main position, the statement the rest of the argument tries to prove",
  evidence: "the **evidence** is a specific fact, statistic, example or quotation that supports the claim",
  reasoning: "the **reasoning** explains *how* or *why* the evidence supports the claim",
  counter: "the **counterclaim** is an opposing view that the writer acknowledges",
};
G["eu.cer"] = {
  lesson: "A well-built argument has clear parts:\n\n- **Claim**: the position you are arguing. *Our school should install refill stations.*\n- **Evidence**: specific facts, numbers, examples or quotations. *The cafeteria sold 12,000 bottles last year.*\n- **Reasoning**: the bridge that explains why the evidence proves the claim. *Refill stations would cut that plastic waste.*\n- **Counterclaim**: an opposing view, which a strong writer acknowledges and then answers (the **rebuttal**).\n\nEvidence without reasoning leaves readers to connect the dots themselves; reasoning without evidence is just opinion.",
  gen(r, level, p = {}) {
    const it = r.pick(levelPool(CER, level));
    const asks = p.asks || L(level, [["claim", "evidence"], ["claim", "evidence"], ["claim", "evidence", "reasoning"], ["evidence", "reasoning", "counter"], ["reasoning", "counter", "claim", "evidence"]]);
    const ask = r.pick(asks);
    const all = ["claim", "evidence", "reasoning", "counter"];
    const shown = level <= 1 ? ["claim", "evidence", "reasoning"] : all;
    const para = r.shuffle(shown.slice()).map((k) => it[k]).join(" ");
    return mcq(r, {
      q: `Read the argument.\n\n> ${para}\n\nWhich sentence is the **${ask === "counter" ? "counterclaim" : ask}**?`,
      correct: it[ask], wrongs: shown.filter((k) => k !== ask).map((k) => it[k]), n: shown.length, data: { key: it.key, ask, shown },
      hints: [`Remember: ${CER_DEF[ask]}.`, ask === "evidence" ? "Look for a specific number, study, survey or example." : ask === "counter" ? "Look for words like *some argue*, *critics say* or *others worry*." : ask === "reasoning" ? "Look for a sentence that explains why, often with *because*, *would* or *so*." : "Look for the sentence that states what the writer wants."],
      steps: [`In this argument, ${CER_DEF[ask]}.`, `That sentence is: "${it[ask]}"`],
    });
  },
};

/* ===================================================== THESIS STATEMENTS */
const THESIS = [
  { topic: "school start times", claim: "high schools should start no earlier than 8:30 a.m.", r1: "teenagers need more sleep", r2: "later starts can improve attendance", fact: "Most high schools in our district start before 8:00 a.m.", q: "Should high schools start later?" },
  { topic: "cafeteria food", claim: "our school should offer a daily vegetarian lunch option", r1: "it supports students with different diets", r2: "it encourages healthier eating", fact: "The cafeteria currently serves about 600 lunches a day.", q: "Should the cafeteria serve vegetarian meals?" },
  { topic: "public transportation", claim: "our city should make buses free for students", r1: "it would reduce traffic near schools", r2: "it would help families save money", fact: "The city bus system has twelve routes.", q: "Should buses be free for students?" },
  { topic: "homework", claim: "middle schools should limit homework to one hour a night", r1: "students need time for rest and activities", r2: "too much homework increases stress", fact: "Middle school students in our state receive homework in most subjects.", q: "How much homework is too much?" },
  { topic: "the novel's ending", claim: "the novel's ambiguous ending strengthens its central theme of uncertainty", r1: "it forces readers to share the narrator's doubt", r2: "it mirrors the unresolved conflicts earlier in the book", fact: "The novel ends with the narrator standing at a crossroads.", q: "What does the ending of the novel mean?" },
  { topic: "social media age limits", claim: "social media platforms should verify that users are at least thirteen", r1: "young children are especially vulnerable to online harms", r2: "self-reported ages are easy to fake", fact: "Many social media platforms set a minimum age of thirteen.", q: "Should social media have age limits?" },
  { topic: "school gardens", claim: "every school should maintain a vegetable garden", r1: "gardens make science lessons hands-on", r2: "they encourage students to eat fresh food", fact: "Some schools in our area already have gardens.", q: "Should schools have gardens?" },
  { topic: "year-round school", claim: "our district should not adopt a year-round calendar", r1: "many families depend on summer jobs and programs", r2: "research on its academic benefits is mixed", fact: "A year-round calendar spreads breaks across the year.", q: "Is year-round school a good idea?" },
  { topic: "museum admission", claim: "city museums should offer free admission one day each week", r1: "cost keeps many families from visiting", r2: "wider access builds public support for museums", fact: "The city art museum charges eighteen dollars for adult admission.", q: "Should museums be free?" },
  { topic: "the poem's winter imagery", claim: "the poet's winter imagery reveals the speaker's grief more powerfully than any direct statement", r1: "the frozen landscape mirrors the speaker's numbness", r2: "the first thaw in the final stanza suggests healing", fact: "The poem has four stanzas set in winter.", q: "Why does the poet describe winter?" },
  { topic: "rental scooters", claim: "the city should create designated parking zones for rental scooters", r1: "scooters left on sidewalks block wheelchair users", r2: "zones would make scooters easier to find", fact: "Rental scooters arrived in the city two years ago.", q: "What should the city do about scooters?" },
  { topic: "standardized testing", claim: "colleges should make test scores optional", r1: "scores often reflect access to expensive tutoring", r2: "four years of grades show more about a student's effort", fact: "Many colleges have changed their testing policies in recent years.", q: "Should colleges require test scores?" },
  { topic: "the play's narrator", claim: "the play's narrator is deliberately unreliable, which forces the audience to question every scene", r1: "his account contradicts what other characters reveal", r2: "the final act exposes the lies he told", fact: "The play is narrated by the main character's older brother.", q: "Can the narrator be trusted?" },
].map((x, i) => ({ ...x, key: i }));
const thesisForms = (it) => ({
  strong: `${capFirst(it.claim)} because ${it.r1} and ${it.r2}.`, announce: `This essay will discuss ${it.topic}.`, fact: it.fact, question: it.q,
  broad: `There are many different opinions about ${it.topic}.`, bare: `${capFirst(it.claim)}.`,
});
const THESIS_WHY = {
  announce: "announces the topic but makes no claim", fact: "states a fact that no one would argue with", question: "asks a question instead of answering it",
  broad: "is too vague to argue", bare: "makes a claim but gives no reasons to preview the essay",
};
G["eu.thesis"] = {
  lesson: "A **thesis statement** is the one-sentence answer your essay argues. A strong thesis is:\n\n- **Arguable**: a reasonable person could disagree (not a plain fact).\n- **Specific**: it names a clear position, not just a topic.\n- **Focused**: it previews the main reasons the essay will develop.\n\nWeak: *This essay will discuss school start times.* (announcement) / *Most schools start before 8:00.* (fact) / *Should schools start later?* (question)\n\nStrong: *High schools should start no earlier than 8:30 a.m. because teenagers need more sleep and later starts can improve attendance.*",
  gen(r, level) {
    const it = r.pick(THESIS);
    const f = thesisForms(it);
    const kinds = L(level, [["announce", "fact"], ["announce", "fact", "question"], ["announce", "fact", "question", "broad"], ["bare", "fact", "question", "broad"], ["bare", "announce", "fact", "question", "broad"]]);
    return mcq(r, {
      q: `Which is the **strongest** thesis statement for an argumentative essay about ${it.topic}?`, correct: f.strong, wrongs: kinds.map((k) => f[k]), n: kinds.length + 1,
      data: { key: it.key, kinds },
      hints: ["A thesis must take a position someone could disagree with.", "The strongest thesis also previews the reasons the essay will use."],
      steps: [`"${f.strong}" is arguable, specific and previews two reasons.`, ...kinds.slice(0, 3).map((k) => `"${f[k]}" ${THESIS_WHY[k]}.`)],
    });
  },
};

/* ===================================================== TRANSITIONS */
const TRANS_WORDS = {
  contrast: ["However", "Nevertheless", "On the other hand", "Even so"], addition: ["Furthermore", "In addition", "Moreover", "Also"],
  result: ["As a result", "Therefore", "Consequently", "Thus"], example: ["For example", "For instance"], sequence: ["Next", "Then", "Afterward", "After that"],
};
const TRANS = [
  ["The weather forecast promised sunshine.", "it rained all afternoon.", "contrast", 1], ["Leo practised every day.", "he still felt nervous before the recital.", "contrast", 1],
  ["The book's first half is slow.", "the second half is impossible to put down.", "contrast", 2], ["Electric cars produce no tailpipe emissions.", "their batteries require mining for rare metals.", "contrast", 4],
  ["The plan seemed simple on paper.", "it proved difficult to carry out.", "contrast", 3],
  ["Biking to school saves money.", "it gives students daily exercise.", "addition", 1], ["The museum has a famous dinosaur hall.", "it offers free science workshops on weekends.", "addition", 2],
  ["Reading widely builds vocabulary.", "it exposes readers to new ideas.", "addition", 2], ["The new phone has a longer battery life.", "its camera takes sharper photos.", "addition", 3],
  ["The bridge was closed for repairs.", "traffic backed up for miles.", "result", 1], ["Amara forgot to water the seedlings for a week.", "most of them wilted.", "result", 1],
  ["The store ran out of flour.", "the bakery could not make bread that day.", "result", 2], ["Prices rose sharply last spring.", "many families cut back on travel.", "result", 4],
  ["Many animals change their behaviour in winter.", "some bears sleep for months in dens.", "example", 2], ["Our town has several historic buildings.", "the courthouse dates back to 1858.", "example", 3],
  ["Some English words have surprising origins.", "*salary* is related to the Latin word for salt.", "example", 5], ["Simple habits can improve sleep.", "turning off screens an hour before bed helps many people fall asleep faster.", "example", 4],
  ["Preheat the oven to 350 degrees.", "mix the flour and sugar in a large bowl.", "sequence", 1], ["The hikers reached the ridge at noon.", "they began the steep descent into the valley.", "sequence", 2],
  ["Rosa finished her rough draft on Monday.", "she spent two days revising it.", "sequence", 3],
].map(([s1, s2, rel, t], i) => ({ key: i, s1, s2, rel, t }));
// "Then" and "Next" can also introduce a result, so sequence and result words are never wrong answers for each other.
const TRANS_CLASH = { result: ["sequence"], sequence: ["result"] };
const TRANS_DEF = { contrast: "shows a contrast or unexpected turn", addition: "adds another point of the same kind", result: "shows a result or effect", example: "introduces an example", sequence: "shows the next step in time" };
G["eu.transitions"] = {
  lesson: "**Transitions** are signposts that show how one idea connects to the next.\n\n- **Contrast**: *however, nevertheless, on the other hand, even so*\n- **Addition**: *furthermore, in addition, moreover, also*\n- **Result**: *as a result, therefore, consequently, thus*\n- **Example**: *for example, for instance*\n- **Sequence/time**: *next, then, afterward, after that*\n\nTo choose, ask how the second sentence relates to the first: does it oppose it, add to it, follow from it, illustrate it, or come after it?",
  gen(r, level) {
    const it = r.pick(levelPool(TRANS, level));
    const correct = r.pick(TRANS_WORDS[it.rel]);
    const wrongs = r.shuffle(Object.keys(TRANS_WORDS).filter((k) => k !== it.rel && !(TRANS_CLASH[it.rel] || []).includes(k))).map((k) => r.pick(TRANS_WORDS[k]));
    return mcq(r, {
      q: `Choose the transition that best connects the ideas.\n\n> ${it.s1} [[blank]], ${it.s2}`, correct, wrongs, n: nCh(level), data: { key: it.key },
      hints: ["How does the second idea relate to the first?", `Here the second sentence ${TRANS_DEF[it.rel]}.`],
      steps: [`The second sentence ${TRANS_DEF[it.rel]}, so a **${it.rel}** transition fits.`, `${it.s1} **${correct}**, ${it.s2}`],
    });
  },
};

/* ===================================================== CONCISE & FORMAL STYLE */
const WORDY = [
  ["due to the fact that", "because", "for the reason that", "although", "The game was postponed {} the field was flooded."],
  ["at this point in time", "now", "at this present moment in time", "forever", "The library is closed for repairs {}."],
  ["in order to", "to", "so as to be able to", "without trying to", "Maya saved her allowance {} buy a telescope."],
  ["in the event that", "if", "in the case that it happens that", "unless", "{} it rains, the picnic will move indoors."],
  ["has the ability to", "can", "is able to have the capacity to", "cannot", "This robot {} climb stairs."],
  ["a large number of", "many", "a great big number of", "few", "{} students signed the petition."],
  ["in spite of the fact that", "although", "despite the fact that it is true that", "because", "{} he was tired, Dev finished the race."],
  ["is in need of", "needs", "is in a state of needing", "has finished", "The old bridge {} repairs."],
  ["with regard to", "about", "in regard to the matter of", "instead of", "I have a question {} the assignment."],
  ["in close proximity to", "near", "in the close nearby vicinity of", "far from", "The school is {} the river."],
  ["prior to", "before", "at a time prior to", "after", "Please arrive ten minutes {} the start of the test."],
  ["make a decision about", "decide on", "come to a final decision about", "ignore", "The council will {} the budget tomorrow."],
].map(([wordy, con, wordy2, diff, tpl], i) => ({ key: i, wordy, con, wordy2, diff, tpl }));
const fillTpl = (tpl, x) => (tpl.startsWith("{}") ? capFirst(x) + tpl.slice(2) : tpl.replace("{}", x));
const STYLE_ITEMS = [
  { mode: "formal", q: "Which sentence is most appropriate for a formal research paper?", a: "Many participants reported significant improvements in sleep quality.", wrongs: ["A lot of people said they slept way better.", "Tons of folks were like, \"I sleep great now!\"", "Loads of participants got really good sleep."], t: 1 },
  { mode: "formal", q: "Which sentence is most appropriate for a formal research paper?", a: "The results were inconclusive, so further research is needed.", wrongs: ["The results were kind of a mess, so we gotta do more stuff.", "Honestly, the results were a total bust.", "The results were super unclear, lol."], t: 1 },
  { mode: "formal", q: "Which sentence is most appropriate for a formal report?", a: "Children in the study consumed approximately 30 percent more vegetables.", wrongs: ["Kids in the study ate a bunch more veggies.", "The kids basically pigged out on veggies.", "Kids ate like way more vegetables, which is awesome."], t: 2 },
  { mode: "formal", q: "Which sentence is most appropriate for a literary analysis essay?", a: "The author's argument is persuasive but overlooks economic factors.", wrongs: ["The author's argument is pretty cool but kind of forgets about money.", "I totally buy the author's argument, except the money part is sketchy.", "The author nails it, mostly."], t: 3 },
  { mode: "formal", q: "Which sentence is most appropriate for a lab report?", a: "Researchers determined the cause of the malfunction.", wrongs: ["Researchers figured out what messed up the machine.", "The researchers got to the bottom of the thingy that broke.", "Researchers found out what was up with the machine."], t: 3 },
  { mode: "formal", q: "Which sentence is most appropriate in a formal letter to a city council?", a: "We respectfully request that the council reconsider the proposed closure.", wrongs: ["We want you guys to totally rethink closing it.", "Please don't close it, that would be so lame.", "Come on, council, give us a break here."], t: 4 },
  { mode: "redundant", q: "Which revision removes the redundancy in this sentence?\n\n> We were completely finished with the mural by noon.", a: "We were finished with the mural by noon.", wrongs: ["We were completely and totally finished with the mural by noon.", "We were completely finished, done, with the mural by noon."], t: 1 },
  { mode: "redundant", q: "Which revision removes the redundancy in this sentence?\n\n> Each and every student must sign the form.", a: "Every student must sign the form.", wrongs: ["Each and every single student must sign the form.", "Each, every student must sign the form."], t: 1 },
  { mode: "redundant", q: "Which revision removes the redundancy in this sentence?\n\n> The museum gave away a free gift to the first fifty visitors.", a: "The museum gave a gift to the first fifty visitors.", wrongs: ["The museum gave away a free complimentary gift to the first fifty visitors.", "The museum gave away a free gift for free to the first fifty visitors."], t: 2 },
  { mode: "redundant", q: "Which revision removes the redundancy in this sentence?\n\n> Please repeat that again so everyone can hear.", a: "Please repeat that so everyone can hear.", wrongs: ["Please repeat that again once more so everyone can hear.", "Please say that again and repeat it so everyone can hear."], t: 2 },
  { mode: "redundant", q: "Which revision removes the redundancy in this sentence?\n\n> Her unexpected surprise party was a success.", a: "Her surprise party was a success.", wrongs: ["Her unexpected, surprising surprise party was a success.", "Her unexpected surprise party was a successful success."], t: 3 },
  { mode: "redundant", q: "Which revision removes the redundancy in this sentence?\n\n> The two clubs decided to join together for the fundraiser.", a: "The two clubs decided to join forces for the fundraiser.", wrongs: ["The two clubs decided to join together jointly for the fundraiser.", "The two clubs together decided to join together for the fundraiser."], t: 3 },
  { mode: "redundant", q: "Which revision removes the redundancy in this sentence?\n\n> The final outcome of the vote surprised everyone.", a: "The outcome of the vote surprised everyone.", wrongs: ["The final end outcome of the vote surprised everyone.", "The final outcome result of the vote surprised everyone."], t: 4 },
  { mode: "redundant", q: "Which revision removes the redundancy in this sentence?\n\n> In my opinion, I think the true facts show the plan will work.", a: "The facts show the plan will work.", wrongs: ["In my opinion, I think the facts show the plan will work.", "I think, in my opinion, the true facts show the plan will work."], t: 4 },
].map((x, i) => ({ ...x, key: i }));
G["eu.style"] = {
  lesson: "Good academic writing is **concise** and **formal**.\n\n**Concise** means no wasted words. Replace padded phrases: *due to the fact that* → *because*; *at this point in time* → *now*; *in order to* → *to*. Cut **redundancies**, where words repeat an idea: *completely finished*, *free gift*, *repeat again*, *final outcome*.\n\n**Formal** means avoiding slang (*kinda, gonna, awesome*), vague words (*stuff, things, a lot of*), and chatty asides (*honestly, like*). Choose precise verbs: *determine* rather than *figure out*.\n\nBut never change the meaning to save words: the shorter version must say the same thing.",
  gen(r, level, p = {}) {
    let mode = p.mode || "mixed";
    if (mode === "mixed") mode = r.pick(["concise", "formal", "redundant"]);
    if (mode === "concise") {
      const it = r.pick(WORDY);
      const correct = fillTpl(it.tpl, it.con);
      return mcq(r, {
        q: `Which revision is the most **concise** without changing the meaning?\n\n> ${fillTpl(it.tpl, it.wordy)}`, correct,
        wrongs: [fillTpl(it.tpl, it.wordy), fillTpl(it.tpl, it.wordy2), fillTpl(it.tpl, it.diff)], n: level <= 1 ? 3 : 4, data: { mode, key: it.key },
        hints: ["Find the phrase that uses several words where one or two would do.", "Check that the shorter version keeps the same meaning."],
        steps: [`*${it.wordy}* can be replaced by *${it.con}*.`, `*${it.diff}* is short but changes the meaning.`, `Answer: ${correct}`],
      });
    }
    const band = STYLE_ITEMS.filter((x) => x.mode === mode);
    const it = r.pick(levelPool(band, level));
    return mcq(r, {
      q: it.q, correct: it.a, wrongs: it.wrongs, n: it.wrongs.length + 1, data: { mode, key: it.key },
      hints: mode === "formal" ? ["Look for slang, vague words and chatty phrases.", "Formal writing uses precise words and a serious, objective tone."] : ["Find words that repeat an idea already expressed.", "Remove the extra words but keep the meaning."],
      steps: [`Best choice: ${it.a}`, mode === "formal" ? "It uses precise vocabulary and avoids slang and casual phrasing." : "It removes the words that repeat an idea without changing the meaning."],
    });
  },
};

/* ===================================================== CITATIONS (MLA 9 / APA 7) */
const CIT = {
  authors: [["Amara", "Okafor"], ["Daniel", "Reyes"], ["Mei", "Tanaka"], ["Lucas", "Brandt"], ["Fatima", "Haddad"], ["Owen", "Whitlock"], ["Sofia", "Marchetti"], ["Kwame", "Asante"], ["Ingrid", "Larsen"], ["Rahul", "Mehta"]],
  books: [["The Quiet Coast", "The quiet coast"], ["Rivers of Salt", "Rivers of salt"], ["A History of Small Bridges", "A history of small bridges"], ["Learning in the Open Air", "Learning in the open air"],
    ["The Lantern Keepers", "The lantern keepers"], ["Cities After Rain", "Cities after rain"], ["Notes on Patience", "Notes on patience"], ["The Forgotten Orchard", "The forgotten orchard"]],
  articles: [["Shade as Infrastructure", "Shade as infrastructure"], ["Reading Habits of Rural Teens", "Reading habits of rural teens"], ["Why Tides Matter to Towns", "Why tides matter to towns"],
    ["Measuring Noise in Classrooms", "Measuring noise in classrooms"], ["The Economics of Bike Lanes", "The economics of bike lanes"], ["Memory and the Written Page", "Memory and the written page"]],
  journals: ["Journal of Coastal Studies", "Review of Urban Education", "Quarterly of Applied Ecology", "Studies in Modern Fiction"],
  pubs: ["Harborlight Press", "Northfield University Press", "Bluestem Books", "Meridian House", "Crane & Willow"],
};
function citeForms(style, type, d) {
  const [first, last] = CIT.authors[d.ai], F = first[0] + ".";
  if (type === "intext") {
    return style === "mla"
      ? { ok: `(${last} ${d.pg})`, bad: [`(${last}, ${d.pg})`, `(${last} p. ${d.pg})`, `(${last}, ${d.year}, p. ${d.pg})`, `(${first} ${last} ${d.pg})`] }
      : { ok: `(${last}, ${d.year}, p. ${d.pg})`, bad: [`(${last} ${d.pg})`, `(${last} ${d.year} ${d.pg})`, `(${first} ${last}, ${d.year}, p. ${d.pg})`, `(${last}, p. ${d.pg}, ${d.year})`] };
  }
  if (type === "book") {
    const [T, t] = CIT.books[d.ti], pub = CIT.pubs[d.pi];
    return style === "mla"
      ? { ok: `${last}, ${first}. *${T}*. ${pub}, ${d.year}.`, bad: [`${first} ${last}. *${T}*. ${pub}, ${d.year}.`, `${last}, ${F} (${d.year}). *${T}*. ${pub}.`, `${last}, ${first}. ${T}. ${pub}, ${d.year}.`, `${last}, ${first}. "${T}." ${pub}, ${d.year}.`] }
      : { ok: `${last}, ${F} (${d.year}). *${t}*. ${pub}.`, bad: [`${last}, ${first}. (${d.year}). *${t}*. ${pub}.`, `${last}, ${F} (${d.year}). *${T}*. ${pub}.`, `${last}, ${F} *${t}*. ${pub}, ${d.year}.`, `${last}, ${F} ${d.year}. *${t}*. ${pub}.`] };
  }
  const [AT, at] = CIT.articles[d.ti], J = CIT.journals[d.ji], p2 = d.p1 + d.len;
  return style === "mla"
    ? { ok: `${last}, ${first}. "${AT}." *${J}*, vol. ${d.v}, no. ${d.n}, ${d.year}, pp. ${d.p1}-${p2}.`, bad: [`${last}, ${first}. ${AT}. *${J}*, vol. ${d.v}, no. ${d.n}, ${d.year}, pp. ${d.p1}-${p2}.`, `${last}, ${first}. "${AT}." ${J}, vol. ${d.v}, no. ${d.n}, ${d.year}, pp. ${d.p1}-${p2}.`, `${first} ${last}. "${AT}." *${J}*, vol. ${d.v}, no. ${d.n}, ${d.year}, pp. ${d.p1}-${p2}.`, `${last}, ${F} (${d.year}). ${at}. *${J}*, *${d.v}*(${d.n}), ${d.p1}–${p2}.`] }
    : { ok: `${last}, ${F} (${d.year}). ${at}. *${J}*, *${d.v}*(${d.n}), ${d.p1}–${p2}.`, bad: [`${last}, ${F} (${d.year}). "${at}." *${J}*, *${d.v}*(${d.n}), ${d.p1}–${p2}.`, `${last}, ${first}. (${d.year}). ${at}. *${J}*, *${d.v}*(${d.n}), ${d.p1}–${p2}.`, `${last}, ${F} (${d.year}). ${at}. *${J}*, vol. ${d.v}, no. ${d.n}, pp. ${d.p1}–${p2}.`, `${last}, ${F} (${d.year}). ${AT}. *${J}*, *${d.v}*(${d.n}), ${d.p1}–${p2}.`] };
}
const STYLE_NAME = { mla: "MLA (9th edition)", apa: "APA (7th edition)" };
G["eu.citation"] = {
  lesson: (p = {}) => "Citations let readers find your sources. Two common styles:\n\n**MLA (9th ed.)**, used in English and the humanities:\n- Book: *Okafor, Amara. \\*The Quiet Coast\\*. Harborlight Press, 2019.*\n- Article: *Okafor, Amara. \"Shade as Infrastructure.\" \\*Journal of Coastal Studies\\*, vol. 4, no. 2, 2021, pp. 15-30.*\n- In-text: (Okafor 42), with no comma and no *p.*\n\n**APA (7th ed.)**, used in the sciences and social sciences:\n- Book: *Okafor, A. (2019). \\*The quiet coast\\*. Harborlight Press.* (initials, year in parentheses, title in sentence case)\n- Article: *Okafor, A. (2021). Shade as infrastructure. \\*Journal of Coastal Studies\\*, \\*4\\*(2), 15–30.* (volume italic, issue in parentheses)\n- In-text quotation: (Okafor, 2021, p. 42)\n\n(All sources in these exercises are invented for practice.)".replace(/\\\*/g, "*"),
  gen(r, level, p = {}) {
    const styles = p.style === "both" || !p.style ? ["mla", "apa"] : [p.style];
    const style = r.pick(styles);
    const types = p.types || L(level, [["intext"], ["intext", "book"], ["book"], ["article", "book"], ["article", "intext", "book"]]);
    const type = r.pick(types);
    const d = { ai: r.int(0, CIT.authors.length - 1), year: r.int(1996, 2024), pg: r.int(3, 250) };
    if (type === "book") { d.ti = r.int(0, CIT.books.length - 1); d.pi = r.int(0, CIT.pubs.length - 1); }
    if (type === "article") { d.ti = r.int(0, CIT.articles.length - 1); d.ji = r.int(0, CIT.journals.length - 1); d.v = r.int(2, 40); d.n = r.int(1, 4); d.p1 = r.int(10, 200); d.len = r.int(8, 25); }
    const { ok, bad } = citeForms(style, type, d);
    const [first, last] = CIT.authors[d.ai];
    let info;
    if (type === "intext") info = `You are quoting a sentence from page ${d.pg} of a ${d.year} book by ${first} ${last}.`;
    else if (type === "book") info = `Book. Author: ${first} ${last}. Title: ${CIT.books[d.ti][0]}. Publisher: ${CIT.pubs[d.pi]}. Year: ${d.year}.`;
    else info = `Journal article. Author: ${first} ${last}. Title: ${CIT.articles[d.ti][0]}. Journal: ${CIT.journals[d.ji]}. Volume ${d.v}, issue ${d.n}, ${d.year}, pages ${d.p1}-${d.p1 + d.len}.`;
    return mcq(r, {
      q: `${info}\n\nWhich ${type === "intext" ? "in-text citation" : type === "book" ? "works-cited / reference entry" : "works-cited / reference entry"} is correct in **${STYLE_NAME[style]}** style?`,
      correct: ok, wrongs: bad, n: nCh(level), data: { style, type, ...d },
      hints: [style === "mla" ? "MLA uses the author's full name (last name first), and the date near the end." : "APA uses the author's initials and puts the year in parentheses right after the name.", type === "intext" ? (style === "mla" ? "MLA in-text: author's last name and page number, no comma." : "APA in-text: last name, year, p. page.") : style === "apa" ? "APA titles use sentence case: only the first word and proper nouns are capitalised." : "MLA italicises book and journal titles and puts article titles in quotation marks."],
      steps: [`Correct ${STYLE_NAME[style]} format: ${ok}`, "The other options mix up name order, punctuation, italics or the order of elements."],
    });
  },
};

/* ===================================================== RESEARCH & MEDIA ITEM BANKS */
const ITEMS = {
  research: [
    { q: "Which source is most credible for a report on the safety of a new vaccine?", a: "a peer-reviewed study in a medical journal", wrongs: ["a celebrity's social media post", "an anonymous comment on a forum", "an advertisement from the company selling it"], t: 1 },
    { q: "Which website is most likely to give reliable information about local election rules?", a: "the official website of the county election office", wrongs: ["a blog run by one candidate's campaign", "a satirical news site", "a video by an unnamed user"], t: 1 },
    { q: "What is the main purpose of a works-cited or reference list?", a: "to let readers find and check every source you used", wrongs: ["to make the paper longer", "to show the writer owns many books", "to list sources the writer did not use"], t: 1 },
    { q: "A website about climate has no author listed, was last updated twelve years ago, and sells solar panels on every page. What is the biggest concern?", a: "It may be outdated and biased toward selling a product.", wrongs: ["It is too short.", "It uses too many pictures.", "It is written in English."], t: 2 },
    { q: "Which question best helps you evaluate a source's purpose?", a: "Is the author trying to inform, persuade, or sell something?", wrongs: ["How many pages long is it?", "Does it have a colourful design?", "Is the title interesting?"], t: 2 },
    { q: "Which of these needs a citation in a research paper?", a: "a statistic from a 2021 survey about teen sleep habits", wrongs: ["the fact that the Earth orbits the Sun", "your own opinion, clearly stated as your opinion", "the date of a widely known national holiday"], t: 3 },
    { q: "Which is an example of plagiarism?", a: "copying a paragraph from a website and changing a few words without citing it", wrongs: ["quoting a sentence with quotation marks and a citation", "summarizing an article in your own words and citing it", "stating common knowledge without a citation"], t: 3 },
    { q: "When is a direct quotation better than a paraphrase?", a: "when the exact wording is memorable or important to your point", wrongs: ["whenever a source is long", "when you do not understand the source", "never; quotations are not allowed in essays"], t: 4 },
    { q: "Which research question is focused enough for a five-page paper?", a: "How did a 2010 change in school lunch rules affect what students in one district ate?", wrongs: ["What is the history of food?", "Why is food important?", "What do people eat?"], t: 4 },
    { q: "A source says, \"Studies show students learn better with music,\" but names no studies. What should a careful researcher do?", a: "look for the original studies before using the claim", wrongs: ["use it because it sounds reasonable", "cite the claim as a proven fact", "reword it so it seems original"], t: 4 },
    { q: "Original: \"Urban gardens can lower neighbourhood temperatures, reduce stormwater runoff, and give residents access to fresh food.\" (Okoro, page 12). Which is an acceptable paraphrase?", a: "City gardens may cool the area, cut down on rainwater flooding, and provide fresh produce for people who live nearby (Okoro 12).", wrongs: ["Urban gardens can lower neighbourhood temperatures, reduce stormwater runoff, and give residents access to fresh food.", "Urban gardens can reduce neighbourhood temperatures, lower stormwater runoff, and give residents access to fresh food (Okoro 12).", "Gardens are the best way to fix every problem in a city."], t: 5 },
    { q: "A student checks a surprising statistic by finding the original government report and two independent news sources that cite it. What is the student doing?", a: "corroborating the claim by reading laterally", wrongs: ["plagiarizing the statistic", "paraphrasing the report", "annotating the report"], t: 5 },
    { q: "What is self-plagiarism?", a: "submitting your own earlier work as if it were new, without permission", wrongs: ["quoting yourself in a diary", "citing the same source twice", "writing an essay about yourself"], t: 6 },
    { q: "You read a quotation from Dr. Patel inside a book by another author but never saw Dr. Patel's original work. How should you cite it?", a: "acknowledge that it was quoted in the book where you found it", wrongs: ["cite Dr. Patel's original as if you had read it", "leave it uncited", "invent a page number for the original"], t: 7 },
  ],
  media: [
    { q: "What is the main difference between a news report and an opinion column?", a: "A news report aims to present facts; an opinion column argues the writer's view.", wrongs: ["A news report is always longer.", "An opinion column never mentions facts.", "There is no difference."], t: 2 },
    { q: "Which headline is the most neutral?", a: "City Council Votes 5-4 to Raise Bus Fares by 25 Cents", wrongs: ["Greedy Council Gouges Commuters Again", "Heroic Council Saves Transit System", "Bus Riders Betrayed in Shocking Vote"], t: 3 },
    { q: "Which headline is the most neutral?", a: "Study Finds Mixed Results for New Reading Program", wrongs: ["Miracle Program Transforms Struggling Readers", "Disastrous Reading Program Fails Children", "Experts Slam Useless Reading Fad"], t: 3 },
    { q: "Which headline is the most neutral?", a: "Storm Damages Roofs Across Three Counties", wrongs: ["Monster Storm Devastates Helpless Region", "Officials Ignore Warnings as Residents Suffer", "Nature's Fury Strikes Again"], t: 3 },
    { q: "In the headline \"Protesters Swarm City Hall Over Park Plan,\" which word is loaded language?", a: "swarm", wrongs: ["protesters", "city", "plan"], t: 4 },
    { q: "Which action best helps you check whether a viral photo is real?", a: "searching for the image's original source and date", wrongs: ["counting how many times it was shared", "trusting it if the caption is dramatic", "checking whether your friends liked it"], t: 4 },
    { q: "A news article about a factory closing quotes four workers who lost jobs but no one from the company or any economist. What does this suggest?", a: "possible bias through the selection of sources", wrongs: ["a perfectly balanced report", "a primary source", "a testimonial advertisement"], t: 5 },
    { q: "A chart's vertical axis starts at 95 instead of 0, making a small change look huge. This is an example of", a: "a misleading graph", wrongs: ["a neutral presentation", "an ad hominem attack", "a primary source"], t: 5 },
    { q: "What is sponsored content?", a: "material paid for by an advertiser but designed to look like a regular article", wrongs: ["an article written by a volunteer", "a government press release", "a peer-reviewed study"], t: 5 },
    { q: "What is confirmation bias?", a: "the tendency to favour information that supports what we already believe", wrongs: ["the tendency to confirm every fact twice", "a type of newspaper correction", "an advertising technique using celebrities"], t: 6 },
    { q: "What is a deepfake?", a: "a video or audio clip altered with AI to make someone appear to say or do something they did not", wrongs: ["a very old photograph", "a fake account with no posts", "an exaggerated headline"], t: 6 },
    { q: "Which practice best reduces the influence of a social media \"filter bubble\"?", a: "deliberately reading reliable sources with different perspectives", wrongs: ["following only accounts you agree with", "sharing posts without reading them", "relying on a single news app"], t: 7 },
  ],
  academic: [
    { q: "Which sentence is most appropriate for an academic essay?", a: "The data indicate a significant increase in participation.", wrongs: ["The data show participation went way up.", "You can see participation really jumped.", "Participation got a lot bigger, which is awesome."], t: 6 },
    { q: "Which sentence correctly punctuates *however* between two independent clauses?", a: "The sample was small; however, the trend was clear.", wrongs: ["The sample was small, however, the trend was clear.", "The sample was small however the trend was clear.", "The sample was small; however the trend, was clear."], t: 6 },
    { q: "Which is the best topic sentence for a body paragraph in an academic essay?", a: "The second cause of the decline was a sharp rise in shipping costs.", wrongs: ["Shipping is interesting.", "In this paragraph I will talk about shipping.", "Many things happened."], t: 6 },
    { q: "Which sentence has correct subject-verb agreement?", a: "The list of recommendations is attached.", wrongs: ["The list of recommendations are attached.", "The list of recommendations were attached.", "The lists of recommendations is attached."], t: 6 },
    { q: "The grant was cut and staff left. Which next sentence replaces a vague *this* with a clear noun phrase?", a: "This loss of funding and staff forced the lab to close.", wrongs: ["This forced the lab to close.", "It forced the lab to close.", "That forced the lab to close."], t: 7 },
    { q: "Which sentence follows the common American convention for *that* and *which*?", a: "The study that appeared in March has been retracted.", wrongs: ["The study, that appeared in March, has been retracted.", "The study which appeared in March, has been retracted."], t: 7 },
    { q: "Which sentence uses the literary present tense consistently?", a: "In the novel, the narrator returns home and discovers that his father has sold the farm.", wrongs: ["In the novel, the narrator returned home and discovers that his father sells the farm.", "In the novel, the narrator will return home and discovered his father had sold the farm."], t: 7 },
    { q: "Which sentence integrates a quotation smoothly and correctly (MLA)?", a: "As Lin argues, cities must \"treat shade as infrastructure\" (44).", wrongs: ["\"Treat shade as infrastructure.\" Cities must do this (44).", "As Lin argues (44), \"cities must\" treat \"shade\" as infrastructure.", "Lin argues cities must \"treat shade as infrastructure (44).\""], t: 7 },
    { q: "Which sentence uses hedging appropriately for a claim based on one small study?", a: "These results suggest that the program may improve attendance.", wrongs: ["These results prove that the program always improves attendance.", "The program obviously fixes attendance.", "Everyone knows the program improves attendance."], t: 8 },
    { q: "Which sentence avoids an unnecessary nominalization?", a: "The committee decided to expand the program.", wrongs: ["The committee made a decision regarding the expansion of the program.", "The committee came to the decision of program expansion.", "A decision was made by the committee in regard to expanding the program."], t: 8 },
    { q: "Which sentence is the most concise while keeping an objective tone?", a: "Researchers surveyed 200 students.", wrongs: ["It was the case that a survey of 200 students was carried out by the researchers.", "We totally surveyed, like, 200 students.", "A number of students, totalling 200, were the subjects of a survey conducted by researchers."], t: 8 },
  ],
  rhetsit: [
    { q: "In SOAPSTone analysis, what does the first *S*, Speaker, refer to?", a: "the voice telling the text, including background that shapes it", wrongs: ["the subject of the text", "the sound of the words", "the length of the speech"], t: 6 },
    { q: "In a rhetorical analysis, the *purpose* of a text is", a: "what the author wants the audience to think, feel or do", wrongs: ["the number of paragraphs", "the author's biography", "the date of publication"], t: 6 },
    { q: "A commencement speaker opens with a joke about failing her own exams. She is most likely trying to", a: "build rapport and credibility with the audience", wrongs: ["prove she is an expert on exams", "criticize the school", "end the speech quickly"], t: 6 },
    { q: "A scientist writes about her new water-testing method for a city newspaper instead of a journal. She will most likely", a: "define technical terms and focus on what the findings mean for residents", wrongs: ["add more statistical tables", "assume readers know laboratory procedures", "remove every example"], t: 7 },
    { q: "A writer must address a hostile audience. Which strategy is usually most effective?", a: "acknowledging shared values before presenting the argument", wrongs: ["insulting the audience's intelligence", "ignoring all opposing views", "using only emotional language"], t: 7 },
    { q: "A rhetorical analysis essay should mainly", a: "explain how a text's choices work to achieve its purpose with its audience", wrongs: ["state whether you agree with the author", "summarize the text in order", "list devices without explaining their effect"], t: 7 },
    { q: "When analysing tone, which is the strongest claim?", a: "The author's clipped sentences and blunt verbs create an impatient, urgent tone.", wrongs: ["The tone is good.", "The author uses tone in the passage.", "The passage has a tone that is interesting."], t: 7 },
    { q: "Neighbours receive a flyer: \"After last month's flood, the county proposes buying out homes on Willow Lane. The vote is March 3. Come to the fire hall Tuesday to share your views.\" What is the exigence?", a: "the county's buyout proposal after the flood and the upcoming vote", wrongs: ["the location of the fire hall", "the month of March", "the writer's enjoyment of meetings"], t: 8 },
    { q: "What does *kairos* mean in rhetoric?", a: "the timeliness, or opportune moment, for an argument", wrongs: ["an appeal to emotion", "the speaker's credibility", "a logical fallacy"], t: 8 },
    { q: "A speech delivered the day after a local disaster calls for a new warning system. Which element of the rhetorical situation is the speaker using most?", a: "kairos, the timeliness of the moment", wrongs: ["logos alone, through statistics", "a counterclaim", "a straw man"], t: 8 },
  ],
};
for (const k of Object.keys(ITEMS)) ITEMS[k] = ITEMS[k].map((x, i) => ({ ...x, key: i }));
const ITEM_LESSON = {
  research: "Good research depends on good sources and honest use of them.\n\n**Credibility**: check the **author** (expert? named?), the **date** (current?), the **purpose** (inform, persuade, sell?), and **corroboration** (do other reliable sources agree?). Peer-reviewed journals and official agencies are usually more reliable than anonymous posts or ads.\n\n**Plagiarism** is presenting someone else's words or ideas as your own, including swapping in synonyms while keeping the original structure (\"patchwriting\"). Avoid it by **quoting** exact words in quotation marks, **paraphrasing** fully in your own words and structure, and **citing** every source either way. Common knowledge does not need a citation.",
  media: "**Media literacy** means reading news and messages critically.\n\n- Separate **news** (facts, multiple sources) from **opinion** (an argument) and **sponsored content** (paid advertising dressed as news).\n- Watch for **loaded language** (*swarm*, *slam*, *betrayed*) and one-sided **source selection**.\n- Check visuals: graphs with truncated axes can exaggerate changes, and photos or videos can be edited or AI-generated (*deepfakes*).\n- Notice your own **confirmation bias**: we all prefer information that agrees with us.\n\nBefore sharing, trace a claim back to its original source.",
  academic: "**Academic writing** has its own conventions.\n\n- Use precise, formal vocabulary and an objective tone.\n- **Hedge** claims to match the evidence (*suggests*, *may*), but do not hedge everything.\n- Prefer strong verbs to **nominalizations** (*decided* rather than *made a decision regarding*).\n- Give *this* a noun (*this decline*) so the reference is clear.\n- Write about literature in the **literary present** (*the narrator returns*).\n- Blend quotations into your own sentences and cite them.\n- Use a semicolon before *however* when it joins two independent clauses.",
  rhetsit: "Every text is shaped by its **rhetorical situation**:\n\n- **Exigence**: the problem or occasion that calls for the text.\n- **Speaker** (or writer) and the background that shapes their view.\n- **Audience**: who is meant to receive it, and what they already believe.\n- **Purpose**: what the writer wants the audience to think, feel or do.\n- **Context and kairos**: the time, place and opportune moment.\n\nA **rhetorical analysis** explains *how* the writer's choices (structure, diction, appeals, evidence) serve the purpose for that audience. It does not just summarize or say whether you agree.",
};
function itemGen(name) {
  return {
    lesson: ITEM_LESSON[name],
    gen(r, level, p = {}) {
      let band = ITEMS[name].filter((x) => !p.t || (x.t >= p.t[0] && x.t <= p.t[1]));
      if (band.length < 4) band = ITEMS[name];
      const it = r.pick(levelPool(band, level));
      return mcq(r, {
        q: it.q, correct: it.a, wrongs: it.wrongs, n: Math.min(it.wrongs.length + 1, level <= 1 ? 3 : 4), data: { bank: name, key: it.key },
        hints: ["Eliminate any answer that is clearly off topic or extreme.", { research: "Ask: which choice is honest, specific and checkable?", media: "Ask: which choice is factual, balanced and traceable to a source?", academic: "Ask: which choice is precise, formal and grammatically correct?", rhetsit: "Ask: who is speaking, to whom, why, and why now?" }[name]],
        steps: [`Best answer: **${it.a}**`, "The other choices are vague, inaccurate, or ignore how sources and audiences actually work."],
      });
    },
  };
}
for (const k of Object.keys(ITEMS)) G[`eu.items.${k}`] = itemGen(k);

const SOURCES = [
  ["a diary written by a soldier during the war", "primary", 1], ["a photograph taken at the march", "primary", 1], ["an interview transcript with a flood survivor", "primary", 1],
  ["the original text of a law", "primary", 2], ["a scientist's lab notebook from her experiment", "primary", 2], ["census records from 1900", "primary", 2],
  ["a letter written by a nineteenth-century factory worker", "primary", 3], ["an audio recording of a speech", "primary", 3], ["an autobiography", "primary", 4],
  ["raw data from a survey you conducted yourself", "primary", 4],
  ["a textbook chapter about the war", "secondary", 1], ["an encyclopedia article about volcanoes", "secondary", 1], ["a biography written a century after its subject died", "secondary", 2],
  ["a documentary in which historians explain the event", "secondary", 2], ["a magazine article reviewing several studies", "secondary", 3], ["a literary critic's essay about a novel", "secondary", 3],
  ["a history website summarizing the causes of a revolution", "secondary", 4], ["a newspaper editorial written fifty years after the strike", "secondary", 4],
].map(([s, a, t], i) => ({ key: i, s, a, t }));
G["eu.primarySecondary"] = {
  lesson: "A **primary source** is a first-hand record created at the time of an event or by someone who experienced it: diaries, letters, photographs, interviews, speeches, laws, original data, autobiographies.\n\nA **secondary source** interprets, analyses or summarizes primary sources, usually after the fact: textbooks, encyclopedias, biographies, documentaries, review articles, critical essays.\n\nAsk: was this created by someone who was *there* (or who produced the original data), or by someone *studying* it later?",
  gen(r, level) {
    if (level <= 2) {
      const it = r.pick(levelPool(SOURCES, level));
      return mcq(r, {
        q: `Is this a primary or a secondary source?\n\n> ${capFirst(it.s)}`, correct: `${it.a} source`, wrongs: [`${it.a === "primary" ? "secondary" : "primary"} source`], n: 2, data: { mode: "one", key: it.key },
        hints: ["Was it created by someone who experienced the event first-hand?", "Secondary sources explain or analyse events afterwards."],
        steps: [it.a === "primary" ? "It is a first-hand record from the time or from a direct participant." : "It interprets or summarizes events or works created by others.", `So it is a **${it.a} source**.`],
      });
    }
    const k = L(level, [0, 0, 4, 5, 6]);
    const prim = r.sample(SOURCES.filter((x) => x.a === "primary"), r.int(2, 3));
    const sec = r.sample(SOURCES.filter((x) => x.a === "secondary"), k - prim.length);
    return multiQ(r, {
      q: "Select **all** the primary sources.", items: [...prim, ...sec].map((x) => ({ label: x.s, ok: x.a === "primary", key: x.key })), data: { mode: "multi" },
      hints: ["Primary sources come from people who were there, or are original records.", "Textbooks, encyclopedias and reviews are secondary."],
      steps: [`Primary: ${prim.map((x) => x.s).join("; ")}.`, `Secondary: ${sec.map((x) => x.s).join("; ")}.`],
    });
  },
};

/* ===================================================== EXPORTS */
export const GENERATORS = G;
export const VISUALS = {};
export const BANKS = {
  ROOTS, PREFIXES, SUFFIXES, WORDBUILD, VOCAB, CONNO, ANALOGIES, CONFUSED, SPELL, POSW, POS_TRICKY, GERUNDS, PARTICIPLES, INFINS, TRIPLES, CORES, SUBORD, RELCL, PHRASES,
  VOICE_VERBS, PRONOUNS, VAGUE, SVA, MODIFIERS, ACTS, CM, MARKS, AP_REG, AP_IRR, TT, PASSAGES, PARAGRAPHS, LB, THEMES, WORKS, SCANNED, RHYMES, FORMS, STANZA, CER,
  THESIS, TRANS, TRANS_WORDS, WORDY, STYLE_ITEMS, CIT, ITEMS, SOURCES,
};

/* ================================================================ SKILLS */
const S = (id, name, grade, category, topic, gen, params = {}, std = "", extra = {}) => ({ id, name, grade, category, topic, gen, params, ...(std ? { std } : {}), ...extra });
const LIT = ["narrative", "poem", "memoir", "letter"], INFO = ["informational", "argument", "speech", "compare", "essay"];
const FIG1 = ["simile", "metaphor", "personification", "hyperbole"];
export const SKILLS = [
  /* ---------- Grade 6 ---------- */
  S("eu-6-latin-roots", "Latin roots: aud, dict, spect and more", "6", "vocab", "Greek & Latin roots", "eu.wordParts", { set: "latin", t: [1, 3] }, "L.6.4b"),
  S("eu-6-greek-roots", "Greek roots: graph, tele, bio and more", "6", "vocab", "Greek & Latin roots", "eu.wordParts", { set: "greek", t: [1, 3] }, "L.6.4b"),
  S("eu-6-prefixes", "Prefixes: un-, re-, sub-, inter- and more", "6", "vocab", "Prefixes & suffixes", "eu.wordParts", { set: "prefix", t: [1, 3] }, "L.6.4b"),
  S("eu-6-vocab-context", "Academic vocabulary in context", "6", "vocab", "Context clues", "eu.vocabContext", { t: [1, 2] }, "L.6.4a"),
  S("eu-6-confused", "Their, there, they're and other confused words", "6", "spelling", "Commonly confused words", "eu.confused", { t: [1, 1] }, "L.6.2"),
  S("eu-6-spelling", "Spell tricky words", "6", "spelling", "Commonly misspelled words", "eu.spelling", { t: [1, 2] }, "L.6.2b"),
  S("eu-6-pos", "Identify parts of speech", "6", "grammar", "Parts of speech", "eu.partsOfSpeech", {}, "L.6.1"),
  S("eu-6-pronoun-case", "Pronoun case: I or me, she or her", "6", "grammar", "Pronouns", "eu.pronouns", { kind: "case" }, "L.6.1a"),
  S("eu-6-commas", "Commas in series, after introductions and more", "6", "punctuation", "Commas", "eu.commas", {}, "L.6.2a"),
  S("eu-6-figurative", "Simile, metaphor, personification, hyperbole", "6", "figurative", "Figurative language", "eu.label.fig", { labels: FIG1, t: [1, 2] }, "L.6.5a"),
  S("eu-6-reading-lit", "Read and understand stories and poems", "6", "reading", "Literary texts", "eu.reading", { t: [1, 1], genres: LIT }, "RL.6.1"),
  S("eu-6-reading-info", "Read and understand informational texts", "6", "reading", "Informational texts", "eu.reading", { t: [1, 1], genres: INFO }, "RI.6.1"),
  S("eu-6-central-idea", "Central idea and theme", "6", "reading", "Central idea", "eu.reading", { t: [1, 2], types: ["main", "summary", "theme"] }, "RI.6.2"),
  S("eu-6-conflict", "Types of conflict", "6", "literature", "Plot & conflict", "eu.label.conflict", {}, "RL.6.3"),
  S("eu-6-pov", "Narrator's point of view", "6", "literature", "Point of view", "eu.label.pov", {}, "RL.6.6"),
  S("eu-6-credible", "Choose credible sources", "6", "research", "Evaluating sources", "eu.items.research", { t: [1, 3] }, "W.6.8"),
  S("eu-6-order", "Order sentences into a paragraph", "6", "writing", "Paragraph organization", "eu.orderParagraph", { t: [1, 3] }, "W.6.2a"),
  /* ---------- Grade 7 ---------- */
  S("eu-7-suffixes", "Suffixes and the words they make", "7", "vocab", "Prefixes & suffixes", "eu.wordParts", { set: "suffix", t: [1, 4] }, "L.7.4b"),
  S("eu-7-roots", "Greek and Latin roots II", "7", "vocab", "Greek & Latin roots", "eu.wordParts", { set: "roots", t: [2, 4] }, "L.7.4b"),
  S("eu-7-analogies", "Word analogies", "7", "vocab", "Word relationships", "eu.analogy", { t: [1, 3] }, "L.7.5b"),
  S("eu-7-connotation", "Connotation and denotation", "7", "vocab", "Word relationships", "eu.connotation", { t: [1, 3] }, "L.7.5c"),
  S("eu-7-vocab-context", "Academic vocabulary in context II", "7", "vocab", "Context clues", "eu.vocabContext", { t: [2, 3] }, "L.7.4a"),
  S("eu-7-clauses", "Independent and dependent clauses", "7", "grammar", "Phrases & clauses", "eu.clauses", {}, "L.7.1a"),
  S("eu-7-sentence-types", "Simple, compound, complex and compound-complex sentences", "7", "grammar", "Sentence structure", "eu.sentenceTypes", {}, "L.7.1b"),
  S("eu-7-modifiers", "Misplaced and dangling modifiers", "7", "grammar", "Modifiers", "eu.modifiers", { t: [1, 4] }, "L.7.1c"),
  S("eu-7-coord-adj", "Commas with coordinate adjectives", "7", "punctuation", "Commas", "eu.commas", { kinds: ["coord", "cumul"] }, "L.7.2a"),
  S("eu-7-spelling", "Spell tricky words II", "7", "spelling", "Commonly misspelled words", "eu.spelling", { t: [2, 4] }, "L.7.2b"),
  S("eu-7-reading-lit", "Read and analyse stories and poems", "7", "reading", "Literary texts", "eu.reading", { t: [2, 2], genres: LIT }, "RL.7.1"),
  S("eu-7-reading-info", "Read and analyse informational texts", "7", "reading", "Informational texts", "eu.reading", { t: [2, 2], genres: INFO }, "RI.7.1"),
  S("eu-7-inference", "Inference and text evidence", "7", "reading", "Inference & evidence", "eu.reading", { t: [1, 3], types: ["infer", "evidence"] }, "RL.7.1"),
  S("eu-7-figurative", "Idioms, onomatopoeia and alliteration", "7", "figurative", "Figurative language", "eu.label.fig", { labels: ["idiom", "onomatopoeia", "alliteration", "personification", "hyperbole"], t: [1, 3] }, "L.7.5a"),
  S("eu-7-devices", "Foreshadowing, flashback, imagery and symbolism", "7", "literature", "Literary devices", "eu.label.devices", { labels: ["foreshadowing", "flashback", "imagery", "symbolism"] }, "RL.7.3"),
  S("eu-7-rhyme", "Rhyme scheme", "7", "literature", "Poetry", "eu.rhymeScheme", {}, "RL.7.4"),
  S("eu-7-cer", "Claim, evidence and reasoning", "7", "writing", "Argument", "eu.cer", {}, "W.7.1"),
  S("eu-7-transitions", "Transitions", "7", "writing", "Cohesion", "eu.transitions", {}, "W.7.2c"),
  S("eu-7-primary", "Primary and secondary sources", "7", "research", "Types of sources", "eu.primarySecondary", {}, "W.7.8"),
  /* ---------- Grade 8 ---------- */
  S("eu-8-verbals", "Gerunds, participles and infinitives", "8", "grammar", "Verbals", "eu.verbals", {}, "L.8.1a"),
  S("eu-8-voice", "Active and passive voice", "8", "grammar", "Verbs", "eu.voice", {}, "L.8.1b"),
  S("eu-8-moods", "Verb moods", "8", "grammar", "Verbs", "eu.label.moods", {}, "L.8.1c"),
  S("eu-8-build-word", "Build words from Greek and Latin parts", "8", "vocab", "Greek & Latin roots", "eu.buildWord", { t: [1, 5] }, "L.8.4b"),
  S("eu-8-confused", "Affect, effect and other confused words", "8", "spelling", "Commonly confused words", "eu.confused", { t: [2, 3] }, "L.8.1"),
  S("eu-8-vocab-context", "Academic vocabulary in context III", "8", "vocab", "Context clues", "eu.vocabContext", { t: [3, 4] }, "L.8.4a"),
  S("eu-8-marks", "Semicolons, colons, dashes and hyphens", "8", "punctuation", "Punctuation marks", "eu.marks", { t: [1, 3] }, "L.8.2a"),
  S("eu-8-reading-lit", "Read and analyse literature", "8", "reading", "Literary texts", "eu.reading", { t: [3, 3], genres: LIT }, "RL.8.1"),
  S("eu-8-reading-info", "Read and analyse informational texts", "8", "reading", "Informational texts", "eu.reading", { t: [3, 3], genres: INFO }, "RI.8.1"),
  S("eu-8-tone-mood", "Tone, mood and word choice", "8", "reading", "Craft & language", "eu.reading", { t: [2, 4], types: ["tone", "mood", "word"] }, "RL.8.4"),
  S("eu-8-compare", "Compare claims and viewpoints", "8", "reading", "Comparing texts", "eu.reading", { t: [2, 4], types: ["compare"] }, "RI.8.9"),
  S("eu-8-irony", "Situational, dramatic and verbal irony", "8", "literature", "Literary devices", "eu.label.devices", { labels: ["situational irony", "dramatic irony", "verbal irony"] }, "RL.8.6"),
  S("eu-8-forms", "Stanzas and poetic forms", "8", "literature", "Poetry", "eu.poetryForms", {}, "RL.8.5"),
  S("eu-8-meter", "Meter: iambs, trochees and more", "8", "literature", "Poetry", "eu.meter", {}, "RL.8.4"),
  S("eu-8-concise", "Write concisely", "8", "writing", "Style", "eu.style", { mode: "concise" }, "L.8.3"),
  S("eu-8-plagiarism", "Plagiarism, paraphrase and quotation", "8", "research", "Using sources", "eu.items.research", { t: [3, 5] }, "W.8.8"),
  S("eu-8-analogies", "Word analogies II", "8", "vocab", "Word relationships", "eu.analogy", { t: [3, 5] }, "L.8.5b"),
  /* ---------- Grade 9 ---------- */
  S("eu-9-roots", "Greek and Latin roots III", "9", "vocab", "Greek & Latin roots", "eu.wordParts", { set: "roots", t: [4, 6] }, "L.9-10.4b"),
  S("eu-9-vocab", "Academic vocabulary: grade 9", "9", "vocab", "Context clues", "eu.vocabContext", { t: [4, 5] }, "L.9-10.4a"),
  S("eu-9-parallel", "Parallel structure", "9", "grammar", "Sentence structure", "eu.parallel", {}, "L.9-10.1a"),
  S("eu-9-sva", "Subject-verb agreement: tricky cases", "9", "grammar", "Agreement", "eu.sva", {}, "L.9-10.1"),
  S("eu-9-pronoun-agree", "Pronoun-antecedent agreement and clear reference", "9", "grammar", "Pronouns", "eu.pronouns", { kind: "agree" }, "L.9-10.1"),
  S("eu-9-marks", "Semicolons and colons", "9", "punctuation", "Punctuation marks", "eu.marks", { t: [2, 5] }, "L.9-10.2a"),
  S("eu-9-reading-lit", "Analyse literature: grade 9", "9", "reading", "Literary texts", "eu.reading", { t: [4, 4], genres: LIT }, "RL.9-10.1"),
  S("eu-9-reading-info", "Analyse informational texts: grade 9", "9", "reading", "Informational texts", "eu.reading", { t: [4, 4], genres: INFO }, "RI.9-10.1"),
  S("eu-9-central", "Central idea, theme and summary", "9", "reading", "Central idea", "eu.reading", { t: [3, 5], types: ["main", "summary", "theme"] }, "RL.9-10.2"),
  S("eu-9-symbol", "Symbolism and allusion", "9", "literature", "Literary devices", "eu.label.devices", { labels: ["symbolism", "allusion", "foreshadowing", "imagery"] }, "RL.9-10.9"),
  S("eu-9-theme", "Theme or topic?", "9", "literature", "Theme", "eu.theme", {}, "RL.9-10.2"),
  S("eu-9-characterization", "Direct and indirect characterization", "9", "literature", "Character", "eu.label.char", {}, "RL.9-10.3"),
  S("eu-9-appeals", "Ethos, pathos and logos", "9", "writing", "Rhetoric", "eu.label.appeals", {}, "RI.9-10.6"),
  S("eu-9-thesis", "Strong thesis statements", "9", "writing", "Argument", "eu.thesis", {}, "W.9-10.1a"),
  S("eu-9-authors", "Famous works and their authors", "9", "literature", "Literary heritage", "eu.authors", {}, "RL.9-10.9"),
  S("eu-9-mla-intext", "MLA in-text citations", "9", "research", "Citation", "eu.citation", { style: "mla", types: ["intext"] }, "W.9-10.8"),
  S("eu-9-order", "Order sentences into a coherent paragraph", "9", "writing", "Paragraph organization", "eu.orderParagraph", { t: [3, 6] }, "W.9-10.2c"),
  /* ---------- Grade 10 ---------- */
  S("eu-10-vocab", "Academic vocabulary: grade 10", "10", "vocab", "Context clues", "eu.vocabContext", { t: [5, 6] }, "L.9-10.4a"),
  S("eu-10-connotation", "Connotation and shades of meaning", "10", "vocab", "Word relationships", "eu.connotation", { t: [3, 5] }, "L.9-10.5b"),
  S("eu-10-runons", "Run-ons, comma splices and fragments", "10", "grammar", "Sentence structure", "eu.runOns", {}, "L.9-10.2"),
  S("eu-10-commas", "Comma rules review", "10", "punctuation", "Commas", "eu.commas", {}, "L.9-10.2"),
  S("eu-10-marks", "Dashes and hyphens", "10", "punctuation", "Punctuation marks", "eu.marks", { t: [3, 5] }, "L.9-10.2"),
  S("eu-10-apostrophes", "Apostrophes and possessives", "10", "punctuation", "Apostrophes", "eu.apostrophes", {}, "L.9-10.2"),
  S("eu-10-title-caps", "Capitalising titles", "10", "punctuation", "Capitalisation", "eu.titleCaps", {}, "L.9-10.2"),
  S("eu-10-reading-lit", "Analyse literature: grade 10", "10", "reading", "Literary texts", "eu.reading", { t: [5, 5], genres: LIT }, "RL.9-10.1"),
  S("eu-10-reading-info", "Analyse informational texts: grade 10", "10", "reading", "Informational texts", "eu.reading", { t: [5, 5], genres: INFO }, "RI.9-10.1"),
  S("eu-10-purpose", "Author's purpose and text structure", "10", "reading", "Craft & structure", "eu.reading", { t: [4, 6], types: ["purpose", "structure"] }, "RI.9-10.5"),
  S("eu-10-meter", "Iambic pentameter and other meters", "10", "literature", "Poetry", "eu.meter", {}, "RL.9-10.4"),
  S("eu-10-fallacies", "Logical fallacies", "10", "writing", "Rhetoric", "eu.label.fallacies", { t: [2, 5] }, "RI.9-10.8"),
  S("eu-10-mla", "MLA works-cited entries", "10", "research", "Citation", "eu.citation", { style: "mla" }, "W.9-10.8"),
  S("eu-10-propaganda", "Propaganda techniques", "10", "research", "Media literacy", "eu.label.propaganda", {}, "SL.9-10.3"),
  S("eu-10-spelling", "Spell challenging words", "10", "spelling", "Commonly misspelled words", "eu.spelling", { t: [4, 6] }, "L.9-10.2c"),
  /* ---------- Grade 11 ---------- */
  S("eu-11-vocab", "Academic vocabulary: grade 11", "11", "vocab", "Context clues", "eu.vocabContext", { t: [6, 7] }, "L.11-12.4a"),
  S("eu-11-confused", "Imply, infer and other advanced confusables", "11", "spelling", "Commonly confused words", "eu.confused", { t: [5, 7] }, "L.11-12.1"),
  S("eu-11-modifiers", "Modifiers in complex sentences", "11", "grammar", "Modifiers", "eu.modifiers", { t: [3, 6] }, "L.11-12.1"),
  S("eu-11-moods", "Conditional and subjunctive moods", "11", "grammar", "Verbs", "eu.label.moods", { labels: ["indicative", "imperative", "conditional", "subjunctive"], t: [2, 5] }, "L.11-12.1"),
  S("eu-11-who-whom", "Who, whom, whoever and whomever", "11", "grammar", "Pronouns", "eu.pronouns", { kind: "who" }, "L.11-12.1"),
  S("eu-11-reading-lit", "Analyse literature: grade 11", "11", "reading", "Literary texts", "eu.reading", { t: [6, 6], genres: LIT }, "RL.11-12.1"),
  S("eu-11-reading-info", "Analyse informational texts: grade 11", "11", "reading", "Informational texts", "eu.reading", { t: [6, 6], genres: INFO }, "RI.11-12.1"),
  S("eu-11-pov", "Point of view, character and unreliable narrators", "11", "reading", "Point of view", "eu.reading", { t: [1, 8], types: ["pov", "character"] }, "RL.11-12.6"),
  S("eu-11-rhet-devices", "Anaphora, antithesis and other rhetorical devices", "11", "writing", "Rhetoric", "eu.label.rhet", { t: [4, 6] }, "RI.11-12.6"),
  S("eu-11-counter", "Counterclaims and reasoning", "11", "writing", "Argument", "eu.cer", { asks: ["counter", "reasoning", "evidence"] }, "W.11-12.1b"),
  S("eu-11-apa", "APA citations", "11", "research", "Citation", "eu.citation", { style: "apa" }, "W.11-12.8"),
  S("eu-11-media", "Bias and media literacy", "11", "research", "Media literacy", "eu.items.media", { t: [2, 6] }, "SL.11-12.2"),
  S("eu-11-formal", "Formal style and tone", "11", "writing", "Style", "eu.style", { mode: "formal" }, "W.11-12.1d"),
  S("eu-11-figurative", "Oxymoron, paradox, metonymy and synecdoche", "11", "figurative", "Figurative language", "eu.label.fig", { labels: ["oxymoron", "paradox", "metonymy", "synecdoche", "understatement"] }, "L.11-12.5a"),
  S("eu-11-forms", "Sonnets, villanelles and other forms", "11", "literature", "Poetry", "eu.poetryForms", {}, "RL.11-12.5"),
  /* ---------- Grade 12 ---------- */
  S("eu-12-vocab", "Academic vocabulary: grade 12", "12", "vocab", "Context clues", "eu.vocabContext", { t: [7, 8] }, "L.11-12.4a"),
  S("eu-12-roots", "Greek and Latin roots IV", "12", "vocab", "Greek & Latin roots", "eu.wordParts", { set: "roots", t: [6, 8] }, "L.11-12.4b"),
  S("eu-12-prefixes", "Advanced prefixes", "12", "vocab", "Prefixes & suffixes", "eu.wordParts", { set: "prefix", t: [4, 7] }, "L.11-12.4b"),
  S("eu-12-analogies", "Advanced analogies", "12", "vocab", "Word relationships", "eu.analogy", { t: [5, 8] }, "L.11-12.5b"),
  S("eu-12-reading-lit", "Analyse literature: grade 12", "12", "reading", "Literary texts", "eu.reading", { t: [7, 7], genres: LIT }, "RL.11-12.1"),
  S("eu-12-reading-info", "Analyse informational texts: grade 12", "12", "reading", "Informational texts", "eu.reading", { t: [7, 7], genres: INFO }, "RI.11-12.1"),
  S("eu-12-compare", "Compare arguments and perspectives", "12", "reading", "Comparing texts", "eu.reading", { t: [5, 8], types: ["compare"] }, "RI.11-12.9"),
  S("eu-12-tone", "Tone, diction and figurative meaning", "12", "reading", "Craft & language", "eu.reading", { t: [6, 8], types: ["tone", "mood", "word"] }, "RL.11-12.4"),
  S("eu-12-devices", "Irony, frame stories and in medias res", "12", "literature", "Literary devices", "eu.label.devices", { t: [3, 8] }, "RL.11-12.5"),
  S("eu-12-fallacies", "Logical fallacies II", "12", "writing", "Rhetoric", "eu.label.fallacies", { t: [4, 8] }, "RI.11-12.8"),
  S("eu-12-citations", "MLA and APA citations", "12", "research", "Citation", "eu.citation", { style: "both" }, "W.11-12.8"),
  S("eu-12-media", "Evaluate headlines and media", "12", "research", "Media literacy", "eu.items.media", { t: [4, 7] }, "SL.11-12.3"),
  S("eu-12-redundancy", "Cut wordiness and redundancy", "12", "writing", "Style", "eu.style", { mode: "redundant" }, "L.11-12.3"),
  S("eu-12-spelling", "Spell advanced words", "12", "spelling", "Commonly misspelled words", "eu.spelling", { t: [6, 8] }, "L.11-12.2b"),
  S("eu-12-thesis", "Thesis statements and claims", "12", "writing", "Argument", "eu.thesis", {}, "W.11-12.1a"),
  S("eu-12-sva", "Agreement in complex sentences", "12", "grammar", "Agreement", "eu.sva", {}, "L.11-12.1"),
  /* ---------- College ---------- */
  S("eu-c-vocab", "College academic vocabulary", "college", "vocab", "Academic vocabulary", "eu.vocabContext", { t: [8, 8] }),
  S("eu-c-roots", "Roots of academic English", "college", "vocab", "Greek & Latin roots", "eu.wordParts", { set: "roots", t: [7, 8] }),
  S("eu-c-reading-lit", "Close reading: literature", "college", "reading", "Literary texts", "eu.reading", { t: [8, 8], genres: LIT.concat(["essay"]) }),
  S("eu-c-reading-info", "Close reading: essays and arguments", "college", "reading", "Informational texts", "eu.reading", { t: [8, 8], genres: INFO }),
  S("eu-c-rhet-situation", "Rhetorical situation and analysis", "college", "writing", "Rhetorical analysis", "eu.items.rhetsit", {}),
  S("eu-c-rhet-devices", "Rhetorical devices for analysis", "college", "writing", "Rhetorical analysis", "eu.label.rhet", { t: [5, 8] }),
  S("eu-c-lenses", "Literary theory lenses", "college", "literature", "Literary theory", "eu.label.lenses", {}),
  S("eu-c-academic-grammar", "Grammar for academic writing", "college", "grammar", "Academic writing", "eu.items.academic", {}),
  S("eu-c-fallacies", "Fallacies in academic argument", "college", "writing", "Argument", "eu.label.fallacies", { t: [5, 8] }),
  S("eu-c-apa", "APA journal articles and in-text citations", "college", "research", "Citation", "eu.citation", { style: "apa", types: ["article", "intext"] }),
  S("eu-c-mla", "MLA journal articles and books", "college", "research", "Citation", "eu.citation", { style: "mla", types: ["article", "book"] }),
  S("eu-c-research", "Research ethics and source use", "college", "research", "Using sources", "eu.items.research", { t: [5, 7] }),
  S("eu-c-thesis", "Arguable thesis statements", "college", "writing", "Argument", "eu.thesis", {}),
  S("eu-c-style", "Concise, formal academic style", "college", "writing", "Style", "eu.style", { mode: "mixed" }),
  S("eu-c-marks", "Advanced punctuation", "college", "punctuation", "Punctuation marks", "eu.marks", { t: [4, 5] }),
  S("eu-c-order", "Organize academic paragraphs", "college", "writing", "Paragraph organization", "eu.orderParagraph", { t: [6, 8] }),
];
