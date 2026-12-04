// FreeArithmetic simulation: Word part builder (ELA vocabulary). Snap a prefix, a base word or
// Latin/Greek root, and a suffix together; the lab applies the spelling rules (drop the e, double
// the consonant, y to i), explains them, builds the meaning from the parts and checks the result
// against an embedded list of real words with original definitions. Pure at import time.

/* ---------- shared sim helpers (inlined so each sim stays a single file) ---------- */
const SVGNS = "http://www.w3.org/2000/svg";
function h(tag, attrs, ...kids) {
  const svg = tag.startsWith("svg:");
  const e = svg ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else if (k === "text") e.textContent = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
}
function injectCss(id, css) { if (!document.querySelector(`style[data-sim="${id}"]`)) document.head.append(h("style", { "data-sim": id }, css)); }
function mc(r, q, correct, wrongs, hints, steps, data, extra = {}) {
  const seen = new Set([String(correct)]);
  const opts = [String(correct)];
  for (const w of wrongs) { const s = String(w); if (!seen.has(s) && opts.length < 4) { seen.add(s); opts.push(s); } }
  r.shuffle(opts);
  return { q, a: { kind: "choice", index: opts.indexOf(String(correct)) }, choices: opts, hints, steps, data, keypad: "choice", ...extra };
}

/* ---------- model (pure) ---------- */
// [id, meaning, level] level 1 = grades 2-3 starter set, 2 = grades 4-8.
const PREFIXES = [
  ["un", "not, the opposite of", 1], ["re", "again, or back", 1], ["pre", "before", 1], ["dis", "not, the opposite of", 1], ["mis", "wrongly, badly", 1],
  ["non", "not, without", 2], ["in", "not, or into", 2], ["im", "not, or into", 2], ["inter", "between", 2], ["trans", "across", 2], ["ex", "out of", 2],
  ["e", "out", 2], ["sub", "under, below", 2], ["de", "down, remove, undo", 2], ["pro", "forward", 2], ["con", "together, with", 2],
  ["tele", "far away (Greek)", 2], ["auto", "self (Greek)", 2], ["photo", "light (Greek)", 2], ["micro", "very small (Greek)", 2], ["bio", "life (Greek)", 2], ["geo", "earth (Greek)", 2],
];
const SUFFIXES = [
  ["ful", "full of", 1], ["less", "without", 1], ["ness", "the state or quality of being", 1], ["er", "a person or thing that does; or more", 1], ["est", "the most", 1],
  ["ing", "doing it now", 1], ["ed", "it happened in the past", 1], ["ly", "in a way that is", 1], ["y", "full of, having", 1],
  ["able", "can be done; able to be", 2], ["ible", "can be done; able to be", 2], ["ion", "the act or result of (-ion / -tion)", 2], ["ment", "the act or result of", 2], ["logy", "the study of (Greek)", 2],
];
// Latin and Greek roots: they do not double a final consonant and most cannot stand alone.
const ROOTS = { port: "carry", rupt: "break", scribe: "write", script: "written", spect: "look", dict: "say", struct: "build", vis: "see", aud: "hear", ject: "throw", graph: "write or draw", phone: "sound", scope: "look at, see" };
const ALONE_OK = new Set(["port", "script", "scribe", "graph", "phone", "scope"]);
const GLOSS = `happy:glad|kind:caring and gentle|fair:equal for everyone|lock:fasten shut|tie:knot together|do:carry out|pack:put into a bag or box|safe:out of danger|easy:not hard|believe:think it is true|break:snap or crack|comfort:a cosy, relaxed feeling|help:give a hand|aware:knowing|like:enjoy; similar to|usual:normal|write:put words down|read:understand written words|view:look at|heat:warm up|play:have fun; perform|pay:give money|paint:colour with a brush|fill:make full|use:put to work|place:a spot; to put|appear:come into sight|build:make by putting parts together|act:do something|test:a check of what you know|school:a place for learning|agree:think the same|honest:truthful|connect:join|obey:follow a rule|trust:believe in someone|cover:put something over|spell:write the letters of a word|behave:act in a certain way|lead:guide|count:find how many|print:put words on paper|match:go together|judge:decide about|stop:end|sense:meaning|fiction:made-up stories|live:be alive|correct:right|polite:having good manners|possible:able to happen|patient:able to wait calmly|way:a path|title:a name of a work|marine:of the sea|frost:thin ice|code:secret writing|form:shape|plant:a living green thing|run:move fast on foot|big:large|hot:very warm|sad:unhappy|dark:without light|quick:fast|slow:not fast|soft:gentle to touch|loud:noisy|teach:help someone learn|sing:make music with your voice|bake:cook in an oven|dance:move to music|ride:sit on and travel|make:create|smile:a happy face|try:make an effort|cry:shed tears|carry:hold while moving|silly:foolish, playful|lazy:not wanting to work|empty:holding nothing|beauty:loveliness|pity:sorrow for others|plenty:more than enough|mercy:kindness and forgiveness|invent:make up something new|protect:keep safe|create:make|celebrate:mark a happy event|educate:teach|direct:point or guide|collect:gather|see:use your eyes|skate:glide on skates|hike:a long walk outdoors|win:come first|shop:buy things|sit:rest on a seat|swim:move through water|jump:push off the ground|plan:decide ahead|hop:jump on one foot|hope:wish for|care:attention; worry|fear:fright|home:where you live|wash:clean with water|enjoy:like doing|rely:depend on|move:change place|excite:stir up strong feelings|amaze:surprise greatly|treat:handle or care for|equip:supply with tools|sun:the star we orbit|fun:enjoyment|luck:chance|rain:water falling from clouds|cloud:a mass of tiny drops in the sky|shine:give off light|noise:sound, often loud|mud:wet dirt|bump:a small lump|brave:not afraid|wise:sensible|nice:pleasant|wide:broad|thin:not thick|fast:quick|farm:land for crops or animals|joy:great happiness`;
const BASE_GLOSS = Object.fromEntries(GLOSS.split("|").map((x) => x.split(":")));
for (const [k, v] of Object.entries(ROOTS)) BASE_GLOSS[k] = v;

// prefix|base|suffix|word|definition (all original wording)
const ENTRY_TEXT = `
|hope|ful|hopeful|feeling sure that good things will happen
|help|ful|helpful|ready to give a hand
|care|ful|careful|paying close attention to avoid mistakes
|use|ful|useful|able to do a job well
|fear|ful|fearful|full of worry or fright
|joy|ful|joyful|full of happiness
|play|ful|playful|full of fun and games
|beauty|ful|beautiful|very pleasing to look at or hear
|pity|ful|pitiful|so sad that people feel sorry for it
|plenty|ful|plentiful|more than enough
|mercy|ful|merciful|kind and willing to forgive
|hope|less|hopeless|with no chance of things getting better
|help|less|helpless|unable to look after yourself
|care|less|careless|not paying enough attention
|use|less|useless|not able to do any job
|fear|less|fearless|without fright; very brave
|home|less|homeless|without a place to live
|kind|ness|kindness|the quality of being caring and gentle
|happy|ness|happiness|the feeling of being glad
|sad|ness|sadness|the feeling of being unhappy
|dark|ness|darkness|the state of having no light
|fair|ness|fairness|treating everyone in an equal way
|lazy|ness|laziness|not wanting to work or move
|silly|ness|silliness|playful, foolish behaviour
|empty|ness|emptiness|the state of holding nothing
|aware|ness|awareness|knowing about something
|break|able|breakable|able to be broken
|wash|able|washable|safe to clean with water
|read|able|readable|easy or possible to read
|enjoy|able|enjoyable|giving pleasure; fun
|agree|able|agreeable|pleasant and easy to get along with
|comfort|able|comfortable|giving a relaxed, cosy feeling
|pay|able|payable|needing to be paid
|rely|able|reliable|able to be trusted every time
|believe|able|believable|easy to accept as true
|port|able|portable|light enough to carry around
|use|able|usable|in good enough shape to use
|vis|ible|visible|able to be seen
|aud|ible|audible|loud enough to be heard
|act|ion|action|something that is done
|invent|ion|invention|a new thing someone has made up
|protect|ion|protection|keeping something safe from harm
|create|ion|creation|something that has been made
|celebrate|ion|celebration|a happy event to mark something special
|educate|ion|education|the process of learning and teaching
|direct|ion|direction|the way something is going or pointing
|collect|ion|collection|a group of things gathered together
|connect|ion|connection|a link between things
|vis|ion|vision|the ability to see
|teach|er|teacher|a person who helps others learn
|paint|er|painter|a person who paints
|sing|er|singer|a person who sings
|bake|er|baker|a person who bakes bread and cakes
|dance|er|dancer|a person who dances
|ride|er|rider|a person who rides
|run|er|runner|a person who runs
|swim|er|swimmer|a person who swims
|play|er|player|a person who plays a game or an instrument
|read|er|reader|a person who reads
|write|er|writer|a person who writes
|heat|er|heater|a machine that warms a room
|lead|er|leader|a person who guides a group
|view|er|viewer|a person who watches
|farm|er|farmer|a person who grows crops or raises animals
|help|er|helper|a person who helps
|shop|er|shopper|a person who shops
|win|er|winner|a person who wins
|carry|er|carrier|a person or thing that carries something
|big|er|bigger|larger than another
|hot|er|hotter|warmer than another
|sad|er|sadder|more unhappy
|dark|er|darker|having less light
|quick|er|quicker|faster
|slow|er|slower|less fast
|soft|er|softer|more gentle to touch
|easy|er|easier|less hard
|happy|er|happier|more glad
|nice|er|nicer|more pleasant
|wide|er|wider|broader
|brave|er|braver|less afraid
|thin|er|thinner|less thick
|big|est|biggest|the largest of all
|hot|est|hottest|the warmest of all
|sad|est|saddest|the most unhappy
|dark|est|darkest|having the least light
|quick|est|quickest|the fastest of all
|slow|est|slowest|the least fast
|soft|est|softest|the most gentle to touch
|easy|est|easiest|the least hard
|happy|est|happiest|the most glad
|nice|est|nicest|the most pleasant
|wide|est|widest|the broadest
|loud|est|loudest|the noisiest
|kind|est|kindest|the most caring
|fast|est|fastest|the quickest of all
|thin|est|thinnest|the least thick
|hope|ing|hoping|wishing something will happen
|run|ing|running|moving fast on foot right now
|swim|ing|swimming|moving through water right now
|stop|ing|stopping|coming to an end right now
|bake|ing|baking|cooking in an oven right now
|dance|ing|dancing|moving to music right now
|ride|ing|riding|travelling on a bike, horse or vehicle
|make|ing|making|building or creating right now
|smile|ing|smiling|showing a happy face right now
|cry|ing|crying|shedding tears right now
|try|ing|trying|making an effort right now
|play|ing|playing|having fun with a game right now
|read|ing|reading|looking at words and understanding them
|jump|ing|jumping|pushing off the ground right now
|sit|ing|sitting|resting on a seat right now
|shop|ing|shopping|buying things right now
|write|ing|writing|putting words on paper or a screen
|see|ing|seeing|using your eyes right now
|skate|ing|skating|gliding on skates right now
|hike|ing|hiking|taking a long walk outdoors
|win|ing|winning|coming first right now
|hope|ed|hoped|wished something would happen
|stop|ed|stopped|came to an end
|try|ed|tried|made an effort
|cry|ed|cried|shed tears
|carry|ed|carried|held something while moving
|play|ed|played|had fun with a game
|jump|ed|jumped|pushed off the ground
|bake|ed|baked|cooked in an oven
|smile|ed|smiled|showed a happy face
|plan|ed|planned|decided ahead what to do
|hop|ed|hopped|jumped on one foot
|help|ed|helped|gave a hand
|paint|ed|painted|covered with paint
|dance|ed|danced|moved to music
|sad|ly|sadly|in an unhappy way
|happy|ly|happily|in a glad way
|quick|ly|quickly|in a fast way
|slow|ly|slowly|in a slow way
|soft|ly|softly|in a gentle, quiet way
|loud|ly|loudly|in a noisy way
|easy|ly|easily|without much effort
|kind|ly|kindly|in a caring way
|brave|ly|bravely|in a fearless way
|wise|ly|wisely|in a sensible way
|safe|ly|safely|without danger
|agree|ment|agreement|a decision that people share
|pay|ment|payment|money given for something
|enjoy|ment|enjoyment|the feeling of having fun
|move|ment|movement|a change of place or position
|place|ment|placement|where something is put
|excite|ment|excitement|a strong, eager feeling
|amaze|ment|amazement|great surprise
|treat|ment|treatment|the way someone or something is cared for
|equip|ment|equipment|the tools needed for a job
|sun|y|sunny|full of sunshine
|fun|y|funny|making people laugh
|luck|y|lucky|having good things happen by chance
|rain|y|rainy|with lots of rain
|cloud|y|cloudy|covered with clouds
|shine|y|shiny|bright and gleaming
|noise|y|noisy|full of loud sounds
|mud|y|muddy|covered with wet dirt
|bump|y|bumpy|full of bumps; not smooth
|port||port|a town by the water where ships load and unload
|script||script|the written words of a play or film
|scribe||scribe|a person who copied writing by hand long ago
|graph||graph|a drawing that shows data
|phone||phone|a device for talking to someone far away
|scope||scope|the range of what something covers
un|happy||unhappy|not glad
un|kind||unkind|not caring
un|fair||unfair|not fair to everyone
un|lock||unlock|to open a lock
un|tie||untie|to undo a knot
un|do||undo|to reverse something that was done
un|pack||unpack|to take things out of a bag or box
un|safe||unsafe|not safe; risky
un|easy||uneasy|worried; not relaxed
un|aware||unaware|not knowing about something
un|usual||unusual|not common; strange
un|like||unlike|different from
un|luck|y|unlucky|having bad things happen by chance
un|believe|able|unbelievable|too surprising to seem true
un|break|able|unbreakable|impossible to break
un|comfort|able|uncomfortable|not cosy or relaxed
un|happy|ness|unhappiness|the feeling of not being glad
un|kind|ness|unkindness|behaviour that is not caring
un|fair|ly|unfairly|in a way that is not fair
un|kind|ly|unkindly|in a way that is not caring
un|help|ful|unhelpful|not giving useful help
re|do||redo|to do again
re|write||rewrite|to write again
re|read||reread|to read again
re|view||review|to look over again
re|heat||reheat|to warm up again
re|play||replay|to play again
re|pay||repay|to pay back
re|paint||repaint|to paint again
re|fill||refill|to fill again
re|use||reuse|to use again
re|place||replace|to put something new where the old thing was
re|appear||reappear|to come into view again
re|build||rebuild|to build again
re|port||report|to carry news back; an account of events
re|ject||reject|to throw back; to refuse
re|act||react|to act in return; to respond
re|act|ion|reaction|a response to something
re|run||rerun|to run or show again
re|view|er|reviewer|a person who looks something over and judges it
re|pay|ment|repayment|money paid back
re|use|able|reusable|able to be used again
re|fill|able|refillable|able to be filled again
re|place|ment|replacement|a thing that takes the place of another
pre|view||preview|a look ahead of time
pre|heat||preheat|to heat before using
pre|school||preschool|school before kindergarten
pre|pay||prepay|to pay ahead of time
pre|test||pretest|a test taken before learning
pre|dict||predict|to say what will happen before it does
pre|dict|ion|prediction|a guess about what will happen
pre|scribe||prescribe|to write an order for a medicine or plan
pre|script|ion|prescription|a written order for medicine
dis|agree||disagree|to have a different opinion
dis|like||dislike|to not enjoy
dis|appear||disappear|to go out of sight
dis|connect||disconnect|to unhook or separate
dis|honest||dishonest|not truthful
dis|obey||disobey|to not follow a rule
dis|trust||distrust|to doubt someone
dis|cover||discover|to find something for the first time
dis|rupt||disrupt|to break apart or interrupt
dis|rupt|ion|disruption|a break in the normal way of things
dis|agree|ment|disagreement|a difference of opinion
dis|agree|able|disagreeable|unpleasant
dis|honest|y|dishonesty|not telling the truth
dis|connect|ion|disconnection|a broken link
mis|spell||misspell|to spell wrongly
mis|behave||misbehave|to behave badly
mis|lead||mislead|to guide in the wrong direction
mis|place||misplace|to put somewhere and lose
mis|read||misread|to read wrongly
mis|use||misuse|to use in the wrong way
mis|count||miscount|to count wrongly
mis|print||misprint|a mistake in printing
mis|match||mismatch|things that do not go together
mis|trust||mistrust|to have doubts about
mis|judge||misjudge|to form a wrong opinion
non|stop||nonstop|without stopping
non|fiction||nonfiction|writing about real facts and events
non|sense||nonsense|words or ideas that make no sense
non|live|ing|nonliving|not alive
in|spect||inspect|to look into closely
in|spect|ion|inspection|a careful look
in|ject||inject|to force into
in|ject|ion|injection|a shot of medicine
in|vis|ible|invisible|not able to be seen
in|aud|ible|inaudible|too quiet to be heard
in|scribe||inscribe|to write or carve into something
in|struct||instruct|to teach or give directions
in|struct|ion|instruction|a direction that explains what to do
in|correct||incorrect|not right
im|polite||impolite|not polite
im|possible||impossible|not able to happen
im|patient||impatient|not willing to wait calmly
im|port||import|to carry goods into a country
im|port|er|importer|a person or company that brings goods in
ex|port||export|to carry goods out of a country
ex|port|er|exporter|a person or company that sends goods out
e|rupt||erupt|to burst out
e|rupt|ion|eruption|a bursting out, as from a volcano
e|ject||eject|to throw out
trans|port||transport|to carry from one place to another
trans|form||transform|to change completely
trans|plant||transplant|to move a plant to a new place
trans|port|able|transportable|able to be moved from place to place
inter|rupt||interrupt|to break in between
inter|rupt|ion|interruption|a break in the middle of something
inter|act||interact|to act with each other
inter|act|ion|interaction|acting or talking together
sub|marine||submarine|a ship that travels under the sea
sub|way||subway|a train that runs under the ground
sub|title||subtitle|words shown under a film, or a second title
sub|script|ion|subscription|signing up to receive something regularly
de|scribe||describe|to tell or write what something is like
de|script|ion|description|words that tell what something is like
de|frost||defrost|to remove ice
de|code||decode|to turn a code into plain words
de|code|er|decoder|a tool that turns a code into plain words
pro|ject||project|to throw forward, such as a picture onto a screen
pro|ject|ion|projection|an image thrown onto a screen
con|struct||construct|to build
con|struct|ion|construction|the work of building
tele|phone||telephone|a device for talking across distances
tele|scope||telescope|a tool for seeing far-away things
tele|graph||telegraph|an old machine for sending messages far away
tele|vis|ion|television|a device that shows pictures sent from far away
micro|scope||microscope|a tool for seeing very small things
micro|phone||microphone|a device that picks up sound
auto|graph||autograph|a person's own handwritten name
photo|graph||photograph|a picture made with light
photo|graph|y|photography|the art of taking photographs
bio|graph|y|biography|the written story of a person's life
bio||logy|biology|the study of living things
geo||logy|geology|the study of rocks and the earth`;
const ENTRIES = ENTRY_TEXT.trim().split("\n").map((l) => { const [prefix, base, suffix, word, def] = l.split("|"); return { prefix, base, suffix, word, def }; });
const BASES = [...new Set(ENTRIES.map((e) => e.base).filter(Boolean))].sort();
const BASE_LEVEL = (b) => (ROOTS[b] ? 2 : 1);

// Join a base and a suffix with the spelling rules. Returns { word, rule }.
function addSuffix(base, suf, isRoot = !!ROOTS[base]) {
  if (!suf) return { word: base, rule: null };
  if (!base) return { word: suf, rule: null };
  const vowelSuf = /^[aeiouy]/.test(suf);
  if (/[^aeiou]y$/.test(base)) {
    if (suf.startsWith("i")) return { word: base + suf, rule: "keep-y" };
    return { word: base.slice(0, -1) + "i" + suf, rule: "y-to-i" };
  }
  if (/[aeiou]y$/.test(base)) return { word: base + suf, rule: "vowel-y" };
  if (/e$/.test(base) && !/(ee|ye|oe)$/.test(base)) return vowelSuf ? { word: base.slice(0, -1) + suf, rule: "drop-e" } : { word: base + suf, rule: "keep-e" };
  if (!isRoot && vowelSuf && /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(base)) return { word: base + base.slice(-1) + suf, rule: "double" };
  return { word: base + suf, rule: null };
}
function combine(p) {
  const { word, rule } = addSuffix(p.base || "", p.suffix || "");
  return { word: (p.prefix || "") + word, rule };
}
const RULE_TEXT = {
  "drop-e": (b, s) => `**Drop the e:** ${b} ends in a silent e, and -${s} starts with a vowel, so the e is dropped.`,
  "keep-e": (b, s) => `**Keep the e:** -${s} starts with a consonant, so ${b} keeps its e.`,
  double: (b, s) => `**Double the consonant:** ${b} has one short vowel and ends in one consonant, so the ${b.slice(-1)} doubles before -${s} (this keeps the vowel short).`,
  "y-to-i": (b, s) => `**Change y to i:** ${b} ends in a consonant + y, so the y becomes i before -${s}.`,
  "keep-y": (b, s) => `**Keep the y:** -${s} starts with i, so ${b} keeps its y (two i's in a row would look odd).`,
  "vowel-y": (b, s) => `**Keep the y:** a vowel comes before the y in ${b}, so nothing changes before -${s}.`,
};
const BY_WORD = new Map(ENTRIES.map((e) => [e.word, e]));
const meaningOf = (kind, id) => kind === "prefix" ? (PREFIXES.find((x) => x[0] === id) || [])[1] : kind === "suffix" ? (SUFFIXES.find((x) => x[0] === id) || [])[1] : BASE_GLOSS[id];
function lookup(p) {
  const { word, rule } = combine(p);
  const parts = [p.prefix && { kind: "prefix", id: p.prefix }, p.base && { kind: "base", id: p.base }, p.suffix && { kind: "suffix", id: p.suffix }].filter(Boolean)
    .map((x) => ({ ...x, meaning: meaningOf(x.kind, x.id) }));
  let entry = BY_WORD.get(word) || null;
  let valid = !!entry;
  let def = entry ? entry.def : null;
  if (!entry && p.base && !p.prefix && !p.suffix && !ROOTS[p.base]) { valid = true; def = BASE_GLOSS[p.base]; }
  if (entry && ROOTS[p.base] && !p.prefix && !p.suffix && !ALONE_OK.has(p.base)) valid = false;
  let why = null;
  if (!valid) {
    if (!parts.length) why = "Choose some word parts to start.";
    else if (p.base && ROOTS[p.base] && !p.prefix && !p.suffix) why = `"${p.base}" is a root meaning "${ROOTS[p.base]}". It needs a prefix or suffix to make a word.`;
    else why = `"${word}" is not in this lab's word list. Some parts only fit certain words; try a different prefix or suffix.`;
  }
  return { word, rule, ruleText: rule && p.base && p.suffix ? RULE_TEXT[rule](p.base, p.suffix) : null, valid, def, parts, why, root: !!(p.base && ROOTS[p.base]) || ["tele", "auto", "photo", "micro", "bio", "geo"].includes(p.prefix) };
}

export const model = {
  PREFIXES, SUFFIXES, ROOTS, BASES, ENTRIES, BASE_GLOSS, RULE_TEXT,
  addSuffix, combine, lookup, meaningOf,
  isWord: (w) => BY_WORD.has(w),
  entryFor: (w) => BY_WORD.get(w) || null,
  baseLevel: BASE_LEVEL,
  initialState: () => ({ level: 1, prefix: "", base: "happy", suffix: "", found: [], rules: [], target: null, targetsHit: 0 }),
  setPart(S, kind, id) { return { ...S, [kind]: id }; },
  setLevel(S, level) { return { ...S, level }; },
  setTarget(S, word) { return { ...S, target: word }; },
  // Press "Build": record a real word, the spelling rule used and a solved puzzle.
  build(S) {
    const L = lookup(S);
    if (!L.valid) return { ...S, lastValid: false };
    const found = S.found.includes(L.word) ? S.found.slice() : [...S.found, L.word];
    const rules = L.rule && L.rule !== "vowel-y" && !S.rules.includes(L.rule) ? [...S.rules, L.rule] : S.rules.slice();
    const hit = S.target && S.target === L.word;
    return { ...S, found, rules, lastValid: true, target: hit ? null : S.target, targetsHit: S.targetsHit + (hit ? 1 : 0) };
  },
  snapshot(S) {
    const L = lookup(S);
    const ents = S.found.map((w) => BY_WORD.get(w)).filter(Boolean);
    return { level: S.level, prefix: S.prefix, base: S.base, suffix: S.suffix, word: L.word, valid: L.valid, def: L.def, rule: L.rule,
      found: S.found.slice(), foundCount: S.found.length, rules: S.rules.slice(), target: S.target, targetsHit: S.targetsHit,
      foundBoth: ents.filter((e) => e.prefix && e.suffix).length,
      foundRoot: ents.filter((e) => ROOTS[e.base] || ["tele", "auto", "photo", "micro", "bio", "geo"].includes(e.prefix)).length };
  },
};

/* ---------- view ---------- */
const ID = "word-builder";
const KCOL = { prefix: "#2563eb", base: "#d97706", suffix: "#16a34a" };
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.sim-${ID}-row label{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.sim-${ID}-sel,.sim-${ID}-inp{min-height:42px;max-width:100%;background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:8px;padding:0 8px;font:inherit;box-sizing:border-box}
.sim-${ID}-btn{appearance:none;border:1px solid var(--line);background:var(--panel-2);color:var(--text);border-radius:999px;padding:8px 16px;font:inherit;min-height:44px;cursor:pointer}
.sim-${ID}-btn.primary{background:var(--accent);color:var(--accent-text,#fff);border-color:var(--accent);font-weight:700}
.sim-${ID}-wrap :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.sim-${ID}-eq{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;background:var(--panel-2);border:1px solid var(--line);border-radius:14px;padding:12px;font-size:1.25em}
.sim-${ID}-part{appearance:none;min-width:70px;min-height:52px;padding:4px 12px;border-radius:10px;border:2px solid var(--c);background:var(--panel);color:var(--text);font:700 1em system-ui,sans-serif;cursor:pointer}
.sim-${ID}-part.empty{border-style:dashed;color:var(--muted)}
.sim-${ID}-res{font-weight:800;font-size:1.25em}
.sim-${ID}-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:10px}
.sim-${ID}-col{background:var(--panel);border:1px solid var(--line);border-top:6px solid var(--c);border-radius:12px;padding:8px;display:grid;gap:6px;align-content:start}
.sim-${ID}-col h4{margin:0;font-size:.95em}
.sim-${ID}-tiles{display:flex;flex-wrap:wrap;gap:5px;max-height:230px;overflow:auto;padding:2px}
.sim-${ID}-tile{appearance:none;min-height:40px;padding:4px 10px;border-radius:8px;border:1px solid var(--line);background:var(--panel-2);color:var(--text);font:600 .95em system-ui,sans-serif;cursor:pointer}
.sim-${ID}-tile[aria-pressed=true]{border:2px solid var(--c);box-shadow:inset 0 -4px 0 var(--c)}
.sim-${ID}-tile.root{font-style:italic}
.sim-${ID}-box{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px;line-height:1.55}
.sim-${ID}-box strong{color:var(--accent)}
.sim-${ID}-ok{color:#16a34a;font-weight:700}.sim-${ID}-soft{color:#d97706;font-weight:700}
.sim-${ID}-found{display:flex;flex-wrap:wrap;gap:5px}
.sim-${ID}-found span{background:var(--panel-2);border:1px solid var(--line);border-radius:999px;padding:3px 10px;font-size:.92em}
.sim-${ID}-note{font-size:.88em;color:var(--muted);margin:0}
.sim-${ID}-vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
`;
const md = (s) => { // tiny **bold** renderer -> nodes
  const out = []; String(s).split(/(\*\*[^*]+\*\*)/).forEach((t) => { if (t.startsWith("**")) out.push(h("strong", {}, t.slice(2, -2))); else if (t) out.push(t); });
  return out;
};

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let S = model.initialState();
  let filter = "";
  const live = h("div", { class: `sim-${ID}-vh`, "aria-live": "polite", role: "status" });
  const announce = (t) => { live.textContent = ""; live.textContent = t; };
  const changed = (msg) => { render(); if (msg) announce(msg); try { ctx.onChange && ctx.onChange(); } catch (e) { /* host */ } };

  const lvSel = h("select", { class: `sim-${ID}-sel`, id: `sim-${ID}-lv`, onchange: (e) => { S = model.setLevel(S, +e.target.value); changed(); } },
    h("option", { value: 1 }, "Starter parts (grades 2–3)"), h("option", { value: 2 }, "All parts with Latin & Greek roots (grades 4–8)"));
  const puzzleB = h("button", { type: "button", class: `sim-${ID}-btn`, onclick: () => {
    const pool = ENTRIES.filter((e) => (e.prefix || e.suffix) && (S.level >= 2 || (BASE_LEVEL(e.base) === 1 && [e.prefix, e.suffix].every((x) => !x || [...PREFIXES, ...SUFFIXES].find((y) => y[0] === x)[2] === 1))));
    const e = pool[Math.floor(Math.random() * pool.length)];
    S = model.setTarget(S, e.word); changed(`Meaning puzzle: build a word that means: ${e.def}.`);
  } }, "🧩 Meaning puzzle");
  const top = h("div", { class: `sim-${ID}-row` }, h("label", { for: `sim-${ID}-lv` }, "Parts"), lvSel, puzzleB);

  const slot = (kind) => h("button", { type: "button", class: `sim-${ID}-part`, style: `--c:${KCOL[kind]}`, onclick: () => { S = model.setPart(S, kind, ""); changed(`${kind} removed`); } });
  const slots = { prefix: slot("prefix"), base: slot("base"), suffix: slot("suffix") };
  const resOut = h("span", { class: `sim-${ID}-res` });
  const eq = h("div", { class: `sim-${ID}-eq` }, slots.prefix, "+", slots.base, "+", slots.suffix, "=", resOut);
  const buildB = h("button", { type: "button", class: `sim-${ID}-btn primary`, onclick: () => {
    const before = S.targetsHit;
    S = model.build(S);
    const L = model.lookup(S);
    changed(L.valid ? `${L.word}: ${L.def}.${S.targetsHit > before ? " Puzzle solved!" : ""}` : L.why);
  } }, "✔ Build the word");
  const info = h("div", { class: `sim-${ID}-box`, "aria-live": "polite" });
  const puzzleOut = h("p", { class: `sim-${ID}-note` });

  const cols = {};
  const colBox = h("div", { class: `sim-${ID}-cols` });
  const filterIn = h("input", { class: `sim-${ID}-inp`, type: "search", id: `sim-${ID}-filter`, placeholder: "type to filter", oninput: (e) => { filter = e.target.value.trim().toLowerCase(); renderTiles(); } });
  for (const [kind, name] of [["prefix", "Prefixes (front)"], ["base", "Base words & roots (middle)"], ["suffix", "Suffixes (end)"]]) {
    const tiles = h("div", { class: `sim-${ID}-tiles`, role: "group", "aria-label": name });
    cols[kind] = tiles;
    colBox.append(h("div", { class: `sim-${ID}-col`, style: `--c:${KCOL[kind]}` }, h("h4", {}, name),
      kind === "base" ? h("label", { for: `sim-${ID}-filter`, class: `sim-${ID}-note` }, "Find a base or root ", filterIn) : "", tiles));
  }
  const found = h("div", { class: `sim-${ID}-found` });
  root.append(h("div", { class: `sim-${ID}-wrap` }, top, puzzleOut, eq, h("div", { class: `sim-${ID}-row` }, buildB,
    h("button", { type: "button", class: `sim-${ID}-btn`, onclick: () => { S = { ...S, prefix: "", base: "", suffix: "" }; changed("Cleared."); } }, "Clear")),
    info, h("p", { class: `sim-${ID}-note` }, "Tap a tile to put it in its slot; tap a slot to empty it. Italic tiles are Latin or Greek roots."), colBox,
    h("h4", {}, "Words you built"), found, live));

  function renderTiles() {
    const lists = {
      prefix: [["", "none"], ...PREFIXES.filter((x) => x[2] <= S.level).map((x) => [x[0], x[0] + "-", x[1]])],
      base: [["", "none"], ...BASES.filter((b) => BASE_LEVEL(b) <= S.level && (!filter || b.includes(filter))).map((b) => [b, b, BASE_GLOSS[b]])],
      suffix: [["", "none"], ...SUFFIXES.filter((x) => x[2] <= S.level).map((x) => [x[0], "-" + x[0], x[1]])],
    };
    for (const kind of ["prefix", "base", "suffix"]) {
      cols[kind].replaceChildren(...lists[kind].map(([id, label, mean]) => h("button", { type: "button", class: `sim-${ID}-tile${kind === "base" && ROOTS[id] ? " root" : ""}`, style: `--c:${KCOL[kind]}`,
        "aria-pressed": String(S[kind] === id), "aria-label": id ? `${label}: ${mean}` : `no ${kind}`, title: mean || null,
        onclick: () => { S = model.setPart(S, kind, id); changed(`${kind}: ${id || "none"}. ${model.lookup(S).word || ""}`); } }, label)));
    }
  }
  function render() {
    lvSel.value = S.level;
    for (const kind of ["prefix", "base", "suffix"]) {
      const v = S[kind];
      slots[kind].textContent = v ? (kind === "prefix" ? v + "-" : kind === "suffix" ? "-" + v : v) : kind;
      slots[kind].classList.toggle("empty", !v);
      slots[kind].setAttribute("aria-label", v ? `${kind} ${v}. Tap to remove.` : `empty ${kind} slot`);
    }
    const L = model.lookup(S);
    resOut.textContent = L.word || "?";
    const meaningLine = L.parts.length ? L.parts.map((p) => `${p.kind === "prefix" ? p.id + "-" : p.kind === "suffix" ? "-" + p.id : p.id} (${p.meaning})`).join(" + ") : "";
    info.replaceChildren(
      h("div", {}, L.valid ? h("span", { class: `sim-${ID}-ok` }, `✓ ${L.word} is a word`) : h("span", { class: `sim-${ID}-soft` }, L.parts.length ? "Hmm, not quite a word" : "Pick some parts")),
      meaningLine ? h("div", {}, "Parts: " + meaningLine) : "",
      L.valid && L.def ? h("div", {}, "Meaning: ", h("strong", {}, L.def)) : "",
      L.ruleText ? h("div", {}, ...md("Spelling: " + L.ruleText)) : "",
      !L.valid && L.why ? h("div", {}, L.why) : "",
      S.prefix && L.valid && (S.prefix.slice(-1) === (S.base || S.suffix || "").charAt(0)) ? h("div", {}, `A prefix never changes the spelling of the base, so both ${S.prefix.slice(-1)}'s stay.`) : "");
    const st = model.snapshot(S);
    puzzleOut.textContent = S.target ? `Puzzle: build the word that means "${model.entryFor(S.target).def}". Puzzles solved: ${st.targetsHit}.` : st.targetsHit ? `Puzzles solved: ${st.targetsHit}. Press Meaning puzzle for another.` : "";
    found.replaceChildren(...(st.found.length ? st.found.map((w) => h("span", {}, w)) : [h("span", {}, "none yet: build one and press Build the word")]));
    renderTiles();
  }
  render();
  return { destroy() { root.replaceChildren(); }, state: () => model.snapshot(S) };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  // 1. spelling with a suffix rule
  {
    const pool = ENTRIES.filter((e) => !e.prefix && e.suffix && ["drop-e", "double", "y-to-i"].includes(addSuffix(e.base, e.suffix).rule));
    const e = r.pick(pool), rule = addSuffix(e.base, e.suffix).rule;
    const plain = e.base + e.suffix;
    const wrong = [plain, e.base + e.base.slice(-1) + e.suffix, e.base.replace(/e$/, "") + e.suffix, e.base.replace(/y$/, "i") + e.suffix, e.base + "e" + e.suffix].filter((x) => x !== e.word);
    out.push(mc(r, `Add the suffix: **${e.base} + ${e.suffix}** = ?`, e.word, r.shuffle(wrong),
      ["Check the end of the base word: silent e? one vowel + one consonant? consonant + y?", "Does the suffix start with a vowel or a consonant?"],
      [RULE_TEXT[rule](e.base, e.suffix).replace(/\*\*/g, ""), `${e.base} + ${e.suffix} = ${e.word}.`], { base: e.base, suffix: e.suffix, word: e.word }));
  }
  // 2. prefix meaning
  {
    const e = r.pick(ENTRIES.filter((x) => x.prefix && !x.suffix && PREFIXES.find((p) => p[0] === x.prefix)[2] === 1));
    const right = meaningOf("prefix", e.prefix);
    const wrong = r.shuffle([...new Set(PREFIXES.map((p) => p[1]).filter((m) => m !== right && !(/\bnot\b/.test(m) && /\bnot\b/.test(right))))]);
    out.push(mc(r, `In the word **${e.word}**, what does the prefix **${e.prefix}-** mean?`, right, wrong,
      [`Cover up ${e.prefix}- and read what is left: ${e.base}.`, `${e.word} means "${e.def}".`],
      [`${e.prefix}- means "${right}", so ${e.word} means "${e.def}".`], { word: e.word, prefix: e.prefix }));
  }
  // 3. which word matches a definition
  {
    const e = r.pick(ENTRIES.filter((x) => x.prefix || x.suffix));
    const sameBase = ENTRIES.filter((x) => x.base === e.base && x.word !== e.word).map((x) => x.word);
    const others = r.shuffle(ENTRIES.filter((x) => x.word !== e.word && x.suffix === e.suffix && x.prefix === e.prefix).map((x) => x.word));
    out.push(mc(r, `Which word means "**${e.def}**"?`, e.word, [...r.shuffle(sameBase), ...others],
      ["Think about what each word part adds to the meaning.", `Look for the base ${e.base || e.prefix} with the right prefix or suffix.`],
      [`${e.word} = ${[e.prefix && e.prefix + "-", e.base, e.suffix && "-" + e.suffix].filter(Boolean).join(" + ")}: "${e.def}".`], { word: e.word }));
  }
  // 4. Latin / Greek root meaning
  {
    const roots = Object.keys(ROOTS);
    const root = r.pick(roots), ex = ENTRIES.filter((e) => e.base === root && (e.prefix || e.suffix));
    const e = r.pick(ex);
    const wrong = r.shuffle([...new Set(roots.filter((x) => ROOTS[x] !== ROOTS[root]).map((x) => ROOTS[x]))]);
    out.push(mc(r, `The root **${root}** appears in *${ex.slice(0, 3).map((x) => x.word).join("*, *")}*. What does **${root}** mean?`, ROOTS[root], wrong,
      [`${e.word} means "${e.def}".`, "Find the idea all the example words share."],
      [`${root} means "${ROOTS[root]}".`], { root }));
  }
  // 5. suffix that gives a meaning
  {
    const pairs = [["less", "without"], ["ful", "full of"], ["ness", "the state of being"], ["er", "a person who does it"], ["able", "able to be"]];
    const [suf, gloss] = r.pick(pairs);
    const e = r.pick(ENTRIES.filter((x) => x.suffix === suf && !x.prefix && BASE_GLOSS[x.base]));
    out.push(mc(r, `Which suffix turns **${e.base}** into a word meaning "${e.def}"?`, "-" + suf, r.shuffle(pairs.filter((p) => p[0] !== suf).map((p) => "-" + p[0])),
      [`-${suf} means "${gloss}".`, "Try each suffix on the base and read the new word."],
      [`${e.base} + -${suf} = ${e.word}.`], { base: e.base, suffix: suf }));
  }
  return out;
}

export default {
  id: ID, title: "Word part builder", area: "ela", category: "vocab",
  grades: ["2", "3", "4", "5", "6", "7", "8"], icon: "🧩",
  desc: "Snap prefixes, base words, Latin and Greek roots and suffixes together, watch the spelling rules work, and build the meaning from the parts.",
  topics: ["prefixes", "suffixes", "root words", "base words", "latin roots", "greek roots", "word parts", "morphology", "spelling rules", "drop the e", "doubling consonants", "y to i", "affixes", "vocabulary", "word meaning"],
  lesson: `# Words are built from parts
Many long words are short parts snapped together. The **base word** (or **root**) carries the main meaning. A **prefix** goes in front and changes the meaning: *un-* means not, so *unkind* means not kind; *re-* means again, so *reread* means read again. A **suffix** goes on the end: *-less* means without (*fearless*), *-ful* means full of (*hopeful*), *-ness* names a quality (*kindness*), *-er* can mean a person who (*teacher*) or more (*faster*).

# Roots from Latin and Greek
Lots of words share old roots. *port* means carry (portable, transport, import), *rupt* means break (erupt, interrupt), *spect* means look (inspect), *dict* means say (predict), *vis* means see (visible, television), *graph* means write or draw (autograph, biography). Knowing a root helps you guess a word you have never seen.

# Spelling rules when adding a suffix
**Drop the e:** a silent e at the end falls off before a suffix that starts with a vowel: hope + ing = hoping. Before a consonant suffix it stays: hopeful. **Double the consonant:** a short word with one vowel and one final consonant doubles that letter before a vowel suffix: run + er = runner, stop + ed = stopped. **Change y to i:** a consonant + y becomes i: happy + ness = happiness, try + ed = tried, but not before -ing (crying) or after a vowel (playful). A prefix never changes the base: mis + spell = misspell.

# What to try
Tap a prefix, a base and a suffix, then press **Build the word**. The lab shows the meaning of each part, the spelling rule it used and whether the word is real. Try a **Meaning puzzle** to build a word from its definition.`,
  mount,
  challenges: [
    { text: "Build a real word with a **prefix and a suffix**.", check: (s) => s.foundBoth >= 1, hint: "Try un + kind + ness, or re + use + able." },
    { text: "Build a word where the **silent e is dropped**.", check: (s) => s.rules.includes("drop-e"), hint: "hope + ing, bake + er or create + ion." },
    { text: "Build a word that **doubles the final consonant**.", check: (s) => s.rules.includes("double"), hint: "run + er, swim + ing, big + est or plan + ed." },
    { text: "Build a word where **y changes to i**.", check: (s) => s.rules.includes("y-to-i"), hint: "happy + ness, try + ed or beauty + ful." },
    { text: "Build a word from a **Latin or Greek root**.", check: (s) => s.foundRoot >= 1, hint: "Switch to All parts. Try inter + rupt, port + able or tele + scope." },
    { text: "Solve **3 meaning puzzles**.", check: (s) => s.targetsHit >= 3, hint: "Press Meaning puzzle, read the definition, then build the word that matches it." },
  ],
  quiz,
};
