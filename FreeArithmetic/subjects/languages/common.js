// FreeArithmetic Languages: shared concepts, bank parsing and helpers. Pure ES module, no DOM.
// Every language file builds its vocabulary bank from the CONCEPTS list below (one English
// concept -> one word per language), so all languages share topic names, glosses and emoji.

/* ------------------------------------------------------------------ concepts */
// id|English gloss|emoji (optional)|topic.  Order inside a topic = most common first.
const CONCEPT_SRC = `
red|red|🔴|colors
blue|blue|🔵|colors
green|green|🟢|colors
yellow|yellow|🟡|colors
black|black|⚫|colors
white|white|⚪|colors
orange|orange|🟠|colors
purple|purple|🟣|colors
brown|brown|🟤|colors
pink|pink||colors
gray|gray||colors
dog|dog|🐶|animals
cat|cat|🐱|animals
bird|bird|🐦|animals
fish|fish|🐟|animals
horse|horse|🐴|animals
cow|cow|🐮|animals
pig|pig|🐷|animals
duck|duck|🦆|animals
rabbit|rabbit|🐰|animals
mouse|mouse|🐭|animals
lion|lion|🦁|animals
elephant|elephant|🐘|animals
bear|bear|🐻|animals
frog|frog|🐸|animals
monkey|monkey|🐵|animals
snake|snake|🐍|animals
sheep|sheep|🐑|animals
chicken|hen|🐔|animals
tiger|tiger|🐯|animals
turtle|turtle|🐢|animals
mother|mother|👩|family
father|father|👨|family
brother|brother|👦|family
sister|sister|👧|family
grandmother|grandmother|👵|family
grandfather|grandfather|👴|family
baby|baby|👶|family
family|family|👪|family
son|son||family
daughter|daughter||family
uncle|uncle||family
aunt|aunt||family
eye|eye|👁️|body
ear|ear|👂|body
nose|nose|👃|body
mouth|mouth|👄|body
hand|hand|✋|body
foot|foot|🦶|body
arm|arm|💪|body
leg|leg|🦵|body
tooth|tooth|🦷|body
head|head||body
hair|hair||body
face|face||body
hello|hello|👋|greetings
goodbye|goodbye||greetings
goodmorning|good morning||greetings
goodafternoon|good afternoon||greetings
goodnight|good night||greetings
please|please||greetings
thanks|thank you||greetings
welcome|you're welcome||greetings
yes|yes||greetings
no|no||greetings
excuse|excuse me||greetings
seeyou|see you later||greetings
howareyou|how are you?||greetings
myname|my name is||greetings
nicetomeet|nice to meet you||greetings
book|book|📖|classroom
pencil|pencil|✏️|classroom
pen|pen|🖊️|classroom
notebook|notebook|📓|classroom
chair|chair|🪑|classroom
door|door|🚪|classroom
paper|paper|📄|classroom
backpack|backpack|🎒|classroom
ruler|ruler|📏|classroom
computer|computer|💻|classroom
school|school|🏫|classroom
table|table||classroom
window|window||classroom
apple|apple|🍎|food
banana|banana|🍌|food
bread|bread|🍞|food
milk|milk|🥛|food
water|water|💧|food
egg|egg|🥚|food
cheese|cheese|🧀|food
orange_f|orange (fruit)|🍊|food
strawberry|strawberry|🍓|food
grape|grape|🍇|food
tomato|tomato|🍅|food
carrot|carrot|🥕|food
potato|potato|🥔|food
meat|meat|🥩|food
rice|rice|🍚|food
soup|soup|🍲|food
cake|cake|🍰|food
icecream|ice cream|🍦|food
juice|juice|🧃|food
coffee|coffee|☕|food
monday|Monday||days
tuesday|Tuesday||days
wednesday|Wednesday||days
thursday|Thursday||days
friday|Friday||days
saturday|Saturday||days
sunday|Sunday||days
january|January||months
february|February||months
march|March||months
april|April||months
may|May||months
june|June||months
july|July||months
august|August||months
september|September||months
october|October||months
november|November||months
december|December||months
hot|it's hot|🥵|weather
cold|it's cold|🥶|weather
sunny|it's sunny|☀️|weather
raining|it's raining|🌧️|weather
snowing|it's snowing|❄️|weather
windy|it's windy|💨|weather
cloudy|it's cloudy|☁️|weather
shirt|shirt|👕|clothes
pants|pants|👖|clothes
dress|dress|👗|clothes
shoe|shoe|👞|clothes
sock|sock|🧦|clothes
hat|hat|🎩|clothes
coat|coat|🧥|clothes
scarf|scarf|🧣|clothes
glove|glove|🧤|clothes
skirt|skirt||clothes
house|house|🏠|house
bed|bed|🛏️|house
kitchen|kitchen||house
bedroom|bedroom||house
bathroom|bathroom||house
garden|garden||house
livingroom|living room||house
room|room||house
city|city|🏙️|places
beach|beach|🏖️|places
hospital|hospital|🏥|places
park|park||places
store|store||places
restaurant|restaurant||places
library|library||places
street|street||places
airport|airport||places
sun|sun|🌞|nature
moon|moon|🌙|nature
star|star|⭐|nature
tree|tree|🌳|nature
flower|flower|🌸|nature
sea|sea|🌊|nature
mountain|mountain|⛰️|nature
river|river||nature
sky|sky||nature
car|car|🚗|transport
bus|bus|🚌|transport
train|train|🚆|transport
plane|plane|✈️|transport
bicycle|bicycle|🚲|transport
boat|boat|⛵|transport
boy|boy||people
girl|girl||people
man|man||people
woman|woman||people
eat|to eat||actions
drink|to drink||actions
speak|to speak||actions
sleep|to sleep||actions
run|to run||actions
read|to read||actions
write|to write||actions
play|to play||actions
sing|to sing||actions
dance|to dance||actions
live|to live||actions
swim|to swim||actions
today|today||time
tomorrow|tomorrow||time
yesterday|yesterday||time
now|now||time
always|always||time
never|never||time
week|week||time
year|year||time
what|what?||questions
who|who?||questions
where|where?||questions
when|when?||questions
why|why?||questions
how|how?||questions
howmany|how many?||questions
`;

export const CONCEPTS = CONCEPT_SRC.trim().split("\n").map((line, idx) => {
  const [id, en, emoji, topic] = line.split("|");
  return { id, en, emoji: emoji || "", topic, idx };
});
export const CONCEPT = Object.fromEntries(CONCEPTS.map((c) => [c.id, c]));

export const TOPICS = {
  colors: "Colours", animals: "Animals", family: "Family", body: "Body parts", greetings: "Greetings & polite words",
  classroom: "Classroom objects", food: "Food & drink", days: "Days of the week", months: "Months", weather: "Weather",
  clothes: "Clothes", house: "Home", places: "Places in town", nature: "Nature", transport: "Transport", people: "People",
  actions: "Action verbs", time: "Time words", questions: "Question words",
};
const TOPIC_INTRO = {
  colors: "Colour words are some of the first words children learn, and you will use them to describe almost everything.",
  animals: "Animal names are fun to learn and easy to picture. Try saying each one while you imagine the animal.",
  family: "Family words let you talk about the people closest to you: parents, brothers and sisters, grandparents.",
  body: "Body-part words are useful at the doctor's, in sports and in songs that point to your head, shoulders and feet.",
  greetings: "Greetings and polite words open every conversation. Even with only these, you can be friendly and respectful.",
  classroom: "These are the things you see in a classroom every day. Point at each object and name it.",
  food: "Food words are some of the most useful when you travel: in shops, cafés and at the table with friends.",
  days: "The days of the week help you make plans and talk about your timetable.",
  months: "Months help you talk about birthdays, holidays and seasons.",
  weather: "Weather sentences are a classic small-talk topic. Many languages describe weather with a fixed little phrase.",
  clothes: "Clothes words help you shop, pack a bag and describe what people are wearing.",
  house: "Home words let you describe where you live: the rooms and the furniture inside them.",
  places: "Places in town help you ask for directions and talk about where you are going.",
  nature: "Nature words name the world around us: the sky above and the land and water below.",
  transport: "Transport words help you talk about how you travel from place to place.",
  people: "These general words for people are handy for describing who is doing something.",
  actions: "Action verbs (in their basic, dictionary form) let you say what people do.",
  time: "Time words tell when something happens. They often go at the start or end of a sentence.",
  questions: "Question words start most questions. Learn them well and you can ask about anything.",
};
export const topicIntro = (t) => TOPIC_INTRO[t] || "";

/* ------------------------------------------------------------------ helpers */
export const L = (level, arr) => arr[Math.max(0, Math.min(arr.length - 1, (level | 0) - 1))];
export const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
export const uniq = (arr) => [...new Set(arr)];

// Remove accents/diacritics (keeps Japanese/Chinese characters intact: their combining marks are outside U+0300-036F).
export const strip = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").normalize("NFC");
export const noPunct = (s) => String(s).replace(/[¿?¡!.,;:«»"“”]/g, "").replace(/\s+/g, " ").trim();
const umlaut = (s) => s.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue");

// Accent-forgiving accept list: the correct spelling first, then variants without accents/punctuation.
export function acceptList(words) {
  const out = [];
  for (const w0 of words) {
    if (!w0) continue;
    const w = String(w0).replace(/’/g, "'").trim();
    const base = [w, noPunct(w)];
    for (const b of base) {
      out.push(b, strip(b));
      if (/[äöüß]/i.test(b)) { out.push(umlaut(b).replace(/ß/g, "ss"), b.replace(/ß/g, "ss")); }
      if (/[œæ]/i.test(b)) { const o = b.replace(/œ/g, "oe").replace(/æ/g, "ae"); out.push(o, strip(o)); }
    }
  }
  return uniq(out.map((x) => x.toLowerCase().replace(/\s+/g, " ").trim()).filter(Boolean));
}

// [[say:tag|text]] pronunciation button. "|" and "]" are not allowed inside.
export const say = (tag, text) => `[[say:${tag}|${String(text).replace(/[|\]\[]/g, " ").trim()}]]`;

// Multiple choice from raw values; labelOf(v) gives the markup label. Labels are always distinct.
export function choose(r, correct, pool, n, labelOf = (x) => String(x)) {
  const seen = new Set([labelOf(correct)]);
  const wrong = [];
  for (const w of r.shuffle(pool.slice())) {
    const lab = labelOf(w);
    if (seen.has(lab)) continue;
    seen.add(lab); wrong.push(w);
    if (wrong.length >= n - 1) break;
  }
  const opts = r.shuffle([correct, ...wrong]);
  return { opts, index: opts.indexOf(correct), labels: opts.map(labelOf) };
}

/* -------------------------------------------------------------- bank parsing */
// Language bank source: one line per concept "id=field/field/field". Alternatives inside the
// first field are separated by "|" (first = canonical). An optional "@gloss" overrides the
// English gloss for that language (e.g. Japanese "older brother").
// kind "eu": word/gender/plural   kind "ja": kana/romaji/kanji   kind "zh": hanzi/pinyin
export function parseBank(src, kind) {
  const out = [];
  for (const raw of src.trim().split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    const id = line.slice(0, eq).trim();
    let rest = line.slice(eq + 1).trim();
    let gloss = null;
    const at = rest.indexOf("@");
    if (at >= 0) { gloss = rest.slice(at + 1).trim(); rest = rest.slice(0, at).trim(); }
    const c = CONCEPT[id];
    if (!c) throw new Error(`unknown concept ${id}`);
    const f = rest.split("/").map((s) => s.trim());
    const words = f[0].split("|").map((s) => s.trim());
    const e = { id, en: gloss || c.en, emoji: c.emoji, topic: c.topic, idx: c.idx, w: words[0], alts: words.slice(1) };
    if (kind === "eu") { e.g = f[1] || ""; e.pl = f[2] || ""; }
    else if (kind === "ja") { e.rom = f[1]; e.kanji = f[2] || ""; }
    else if (kind === "zh") { e.rom = f[1]; }
    out.push(e);
  }
  out.sort((a, b) => a.idx - b.idx);
  return out;
}

// Pool of bank entries in the given topics (all topics if none).
export function topicPool(Lg, topics) {
  if (!topics || !topics.length) return Lg.bank;
  return Lg.bank.filter((e) => topics.includes(e.topic));
}
// Two entries can share a multiple-choice question only if nothing about them collides.
export const compatible = (a, b) => a !== b && a.w !== b.w && strip(a.w).toLowerCase() !== strip(b.w).toLowerCase() &&
  a.en !== b.en && (!a.emoji || a.emoji !== b.emoji);
// The first ~60% of each topic (most common words).
export function commonPart(pool, frac = 0.6) {
  const byTopic = {};
  for (const e of pool) (byTopic[e.topic] ||= []).push(e);
  return Object.values(byTopic).flatMap((arr) => arr.slice(0, Math.max(3, Math.ceil(arr.length * frac))));
}

/* --------------------------------------------------------------- languages */
export const LANG_TAGS = ["es-MX", "fr-FR", "de-DE", "it-IT", "pt-BR", "ja-JP", "zh-CN", "en-US"];
