// FreeArithmetic Languages: English as a new language (en-US). Simple instructions, lots of pictures and listening.
import { CONCEPTS, acceptList, say, choose, L } from "./common.js";

const TAG = "en-US";
// The ESL bank is the shared concept list itself (the English words), without notes in brackets.
const BANK = CONCEPTS.map((c) => {
  const w = c.en.replace(/\s*\(.*\)\s*/, "").trim();
  return { id: c.id, en: c.en, emoji: c.emoji, topic: c.topic, idx: c.idx, w, alts: [] };
});

/* numbers */
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = { 2: "twenty", 3: "thirty", 4: "forty", 5: "fifty", 6: "sixty", 7: "seventy", 8: "eighty", 9: "ninety" };
export function numWord(n) {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : "");
  if (n === 100) return "one hundred";
  return String(n);
}

/* time */
function timePhrase(h, m) {
  if (m === 0) return `It's ${numWord(h)} o'clock.`;
  if (m === 5) return `It's ${numWord(h)} oh five.`;
  return `It's ${numWord(h)} ${numWord(m)}.`;
}

/* ---------------------------------------------------------- grammar data */
// be: subject, verb, kind (being / thing)
const BE_SUBJ = [["I", "am", "being"], ["You", "are", "being"], ["He", "is", "being"], ["She", "is", "being"], ["We", "are", "being"], ["They", "are", "being"],
  ["My mother", "is", "being"], ["Tom and Ana", "are", "being"], ["The dogs", "are", "being"], ["My friends", "are", "being"], ["The cat", "is", "being"], ["Our teacher", "is", "being"],
  ["The children", "are", "being"], ["It", "is", "thing"], ["The book", "is", "thing"], ["The apples", "are", "thing"], ["My shoes", "are", "thing"], ["The car", "is", "thing"]];
const BE_COMP = { being: ["happy", "tired", "hungry", "at home", "at school", "in the garden", "very kind", "ten years old"], thing: ["on the table", "new", "red", "very big", "in my bag", "old"] };
const PAST_BE = { am: "was", is: "was", are: "were" };

// a / an: word -> article. Exceptions follow the sound, not the letter.
const AN_WORDS = ["apple", "egg", "elephant", "orange", "umbrella", "ant", "owl", "eye", "ear", "arm", "ice cream", "airport", "uncle", "aunt", "octopus", "onion", "island", "igloo", "actor", "envelope"];
const A_WORDS = ["dog", "cat", "book", "banana", "pencil", "house", "car", "bus", "tree", "chair", "door", "ball", "girl", "boy", "horse", "pen", "shirt", "bird", "fish", "lion"];
const TRICKY = [["hour", "an", "The **h** is silent: we say *our*."], ["honest man", "an", "The **h** in *honest* is silent."], ["university", "a", "*University* starts with a **y** sound (you-niversity)."],
  ["uniform", "a", "*Uniform* starts with a **y** sound (you-niform)."], ["unicorn", "a", "*Unicorn* starts with a **y** sound."], ["European city", "a", "*European* starts with a **y** sound."],
  ["one-way street", "a", "*One* starts with a **w** sound."], ["used car", "a", "*Used* starts with a **y** sound."], ["hotel", "a", "The **h** in *hotel* is pronounced."], ["honor", "an", "The **h** in *honor* is silent."]];
const ADJ_A = ["big", "small", "red", "new", "happy", "little"], ADJ_AN = ["old", "orange", "ugly", "angry", "empty", "amazing"];

// plurals
export const IRREG_PL = { child: "children", man: "men", woman: "women", foot: "feet", tooth: "teeth", mouse: "mice", person: "people", goose: "geese", sheep: "sheep", fish: "fish", deer: "deer" };
const PL_WORDS = {
  s: ["dog", "cat", "book", "car", "pencil", "apple", "tree", "house", "bird", "chair", "door", "girl", "flower", "shoe", "hat"],
  es: ["bus", "box", "watch", "dish", "glass", "fox", "brush", "class", "dress", "lunch", "beach", "sandwich"],
  y: ["baby", "city", "family", "strawberry", "library", "lady", "puppy", "boy", "day", "toy", "key", "monkey"],
  fo: ["knife", "leaf", "wolf", "shelf", "wife", "tomato", "potato", "hero", "photo", "piano", "roof", "zoo"],
  irr: Object.keys(IRREG_PL),
};
const O_ES = ["tomato", "potato", "hero"], F_S = ["roof"];
function pluralOf(w) {
  if (IRREG_PL[w]) return IRREG_PL[w];
  if (F_S.includes(w)) return w + "s";
  if (/fe$/.test(w)) return w.slice(0, -2) + "ves";
  if (/f$/.test(w)) return w.slice(0, -1) + "ves";
  if (O_ES.includes(w)) return w + "es";
  if (/(s|x|z|ch|sh)$/.test(w)) return w + "es";
  if (/[^aeiou]y$/.test(w)) return w.slice(0, -1) + "ies";
  return w + "s";
}
function pluralWhy(w) {
  if (IRREG_PL[w]) return IRREG_PL[w] === w ? `**${w}** does not change: one ${w}, two ${w}.` : `**${w}** is irregular: one ${w}, two **${IRREG_PL[w]}**.`;
  if (F_S.includes(w)) return `**${w}** just adds -s (it is an exception to the f → ves rule).`;
  if (/fe?$/.test(w)) return "Words ending in **-f** or **-fe** change to **-ves**.";
  if (O_ES.includes(w)) return `**${w}** ends in -o and adds **-es**.`;
  if (/o$/.test(w)) return `**${w}** ends in -o but just adds **-s**.`;
  if (/(s|x|z|ch|sh)$/.test(w)) return "Words ending in **s, x, z, ch, sh** add **-es**.";
  if (/[^aeiou]y$/.test(w)) return "Consonant + **y**: change y to **i** and add **-es**.";
  if (/[aeiou]y$/.test(w)) return "Vowel + **y**: just add **-s**.";
  return "Most words just add **-s**.";
}

// 3rd person -s
const THIRD_VERBS = [["play", "football after school"], ["like", "ice cream"], ["eat", "breakfast at seven"], ["read", "a book every night"], ["swim", "in the pool"], ["walk", "to school"],
  ["watch", "TV in the evening"], ["go", "to the park on Sundays"], ["do", "homework after dinner"], ["wash", "the dishes"], ["teach", "math"], ["fix", "bikes"],
  ["study", "English"], ["cry", "at sad movies"], ["fly", "to New York every year"], ["have", "a big dog"], ["catch", "the bus at eight"], ["kiss", "the baby goodnight"]];
const THIRD_SUBJ = ["He", "She", "My brother", "The teacher", "Maria", "My dad"], BASE_SUBJ = ["I", "You", "We", "They", "My parents"];
export function thirdForm(v) {
  if (v === "have") return "has";
  if (v === "go" || v === "do") return v + "es";
  if (/(s|x|z|ch|sh)$/.test(v)) return v + "es";
  if (/[^aeiou]y$/.test(v)) return v.slice(0, -1) + "ies";
  return v + "s";
}

// past tense
export const IRREG_PAST = { go: "went", eat: "ate", see: "saw", have: "had", do: "did", make: "made", take: "took", come: "came", get: "got", give: "gave", write: "wrote", read: "read",
  run: "ran", swim: "swam", sing: "sang", drink: "drank", buy: "bought", think: "thought", sleep: "slept", sit: "sat", find: "found", say: "said", tell: "told", know: "knew",
  fly: "flew", begin: "began", break: "broke", speak: "spoke", wear: "wore", teach: "taught", catch: "caught", bring: "brought" };
const REG_EASY = ["play", "walk", "jump", "cook", "clean", "watch", "open", "listen", "help", "visit", "talk", "paint"];
const REG_SPELL = ["like", "dance", "smile", "live", "stop", "plan", "hop", "shop", "study", "cry", "try", "carry"];
const DOUBLE = ["stop", "plan", "hop", "shop"];
export function pastOf(v) {
  if (IRREG_PAST[v]) return IRREG_PAST[v];
  if (/e$/.test(v)) return v + "d";
  if (/[^aeiou]y$/.test(v)) return v.slice(0, -1) + "ied";
  if (DOUBLE.includes(v)) return v + v.slice(-1) + "ed";
  return v + "ed";
}
const PAST_OBJ = { play: "soccer", walk: "to school", jump: "into the pool", cook: "dinner", clean: "my room", watch: "a movie", open: "the window", listen: "to music", help: "my mom", visit: "my grandma",
  talk: "to my friend", paint: "a picture", like: "the book", dance: "at the party", smile: "at the baby", live: "in Texas", stop: "the car", plan: "a trip", hop: "on one foot", shop: "at the market",
  study: "for the test", cry: "at the end", try: "sushi", carry: "the box", go: "to the beach", eat: "pizza", see: "a rainbow", have: "a great day", do: "my homework", make: "a cake",
  take: "a photo", come: "home late", get: "a letter", give: "her a gift", write: "a story", read: "a comic", run: "in the park", swim: "in the lake", sing: "a song", drink: "some juice",
  buy: "new shoes", think: "about you", sleep: "for ten hours", sit: "next to Ana", find: "a coin", say: "hello", tell: "a joke", know: "the answer", fly: "to Miami", begin: "a new book",
  break: "a glass", speak: "to the teacher", wear: "a hat", teach: "my sister to swim", catch: "the ball", bring: "my lunch" };

/* ---------------------------------------------------------- text banks */
const CLOZE = {
  prepositions: {
    prompt: "Choose the right word.",
    hint: "Time: **at** + clock time, **on** + day / date, **in** + month / year / season / part of the day.",
    lesson: `# Little words: in, on, at\n\nThese words tell **when** and **where**.\n\n**at** + a clock time: *at 7 o'clock, at noon, at night*\n**on** + a day or date: *on Monday, on May 5th, on my birthday*\n**in** + a month, year or season: *in July, in 2010, in winter*; also *in the morning, in the afternoon, in the evening*\n\nSome verbs and words always go with the same little word: *listen **to** music, wait **for** the bus, good **at** math, afraid **of** spiders, go **by** bus*.`,
    items: [
      ["School starts ___ 8 o'clock.", "at", ["on", "in", "to"], "", "Clock time: **at**."],
      ["My birthday is ___ June.", "in", ["on", "at", "for"], "", "Month: **in**."],
      ["We have art ___ Monday.", "on", ["in", "at", "of"], "", "Day: **on**."],
      ["I read a book ___ the evening.", "in", ["on", "at", "to"], "", "Part of the day: **in** the evening."],
      ["It is cold ___ winter.", "in", ["on", "at", "to"], "", "Season: **in**."],
      ["The party is ___ Saturday.", "on", ["in", "at", "of"], "", "Day: **on**."],
      ["I go to bed ___ night.", "at", ["in", "on", "of"], "", "We say **at night**."],
      ["I like to listen ___ music.", "to", ["at", "on", "for"], "", "listen **to** something."],
      ["We are waiting ___ the bus.", "for", ["to", "at", "of"], "", "wait **for** something."],
      ["She is very good ___ math.", "at", ["of", "on", "for"], "", "good **at** a subject."],
      ["My brother is afraid ___ dogs.", "of", ["at", "in", "on"], "", "afraid **of** something."],
      ["I go to school ___ bus.", "by", ["on", "in", "at"], "", "go **by** bus / car / train."],
    ],
  },
};
const SENTENCES = {
  basic: [
    ["I have a red ball.", "🙋 🔴 ⚽"], ["She is my sister.", "👧 👨‍👩‍👧"], ["The dog is under the table.", "🐶 ⬇️ 🪑"],
    ["We go to school every day.", "👫 🏫 📅", ["Every day we go to school."]], ["My name is Sam.", "👋 🙂"], ["Can I have some water?", "🙏 💧"],
    ["They like to play soccer.", "👦👧 ❤️ ⚽"], ["Where is the bathroom?", "❓ 🚻"], ["He does not like milk.", "👦 🚫 🥛"],
    ["The cat is sleeping now.", "🐱 😴", ["Now the cat is sleeping."]], ["I am ten years old.", "🙋 🔟 🎂"], ["What time is it?", "❓ 🕒"],
  ],
};
const READINGS = {
  passage: [
    { title: "My Day", text: ["My name is Lina. I am nine years old.", "I get up at seven o'clock.", "I eat bread and drink milk for breakfast.", "I walk to school with my brother.", "After school, I play with my cat."],
      qs: [["How old is Lina?", "Nine", ["Seven", "Ten", "Eight"], "\"I am nine years old.\""], ["What does Lina drink for breakfast?", "Milk", ["Juice", "Water", "Tea"], "\"I eat bread and drink milk.\""],
        ["How does Lina go to school?", "She walks", ["By bus", "By car", "By bike"], "\"I walk to school with my brother.\""], ["What does she do after school?", "She plays with her cat", ["She sleeps", "She reads", "She cooks"], "\"After school, I play with my cat.\""]] },
    { title: "At the Park", text: ["It is Saturday. The sun is hot.", "Omar and his dad go to the park.", "Omar plays on the swings. His dad reads a book.", "Then they eat ice cream under a big tree.", "Omar is very happy."],
      qs: [["What day is it?", "Saturday", ["Sunday", "Monday", "Friday"], "\"It is Saturday.\""], ["Who goes to the park with Omar?", "His dad", ["His mom", "His sister", "His friend"], "\"Omar and his dad go to the park.\""],
        ["Where do they eat ice cream?", "Under a big tree", ["At home", "On the swings", "In a store"], "\"under a big tree\""], ["How does Omar feel?", "Very happy", ["Sad", "Tired", "Angry"], "\"Omar is very happy.\""]] },
    { title: "The New Student", text: ["Today there is a new student in my class.", "Her name is Mei. She is from China.", "She speaks Chinese and a little English.", "At lunch, I sit with Mei. We eat rice and talk.", "Now Mei is my friend."],
      qs: [["Where is Mei from?", "China", ["Japan", "Mexico", "Canada"], "\"She is from China.\""], ["What languages does Mei speak?", "Chinese and a little English", ["Only English", "Spanish", "Japanese"], "\"She speaks Chinese and a little English.\""],
        ["What do they eat at lunch?", "Rice", ["Pizza", "Soup", "Apples"], "\"We eat rice and talk.\""]] },
  ],
};
const FACTS = {
  instructions: { hint: "Read the words slowly. Picture the action.",
    lesson: `# Classroom instructions\n\nTeachers say these every day. Learn them first!\n\n**Stand up.** 🧍 **Sit down.** 🪑 **Open your book.** 📖 **Close your book.** 📕\n**Listen.** 👂 **Look at the board.** 👀 **Raise your hand.** ✋ **Write your name.** ✏️\n**Be quiet, please.** 🤫 **Work with a partner.** 👫\n\nIf you don't understand, you can say: **"Can you repeat that, please?"** or **"How do you say ... in English?"**`,
    items: [
      ["Your teacher says: **Stand up, please.** What do you do?", "🧍 I stand up.", ["🪑 I sit down.", "📖 I open my book.", "✋ I raise my hand."], "Stand up = get up on your feet."],
      ["Your teacher says: **Sit down, please.** What do you do?", "🪑 I sit down.", ["🧍 I stand up.", "🚪 I open the door.", "✏️ I write my name."], "Sit down = sit on your chair."],
      ["Your teacher says: **Open your book.** What do you do?", "📖 I open my book.", ["📕 I close my book.", "👂 I listen.", "🧍 I stand up."], "Open = make it not closed."],
      ["Your teacher says: **Raise your hand.** What do you do?", "✋ I put my hand up.", ["🤫 I am quiet.", "📕 I close my book.", "🪑 I sit down."], "Raise your hand = put your hand up high."],
      ["Your teacher says: **Be quiet, please.** What do you do?", "🤫 I stop talking.", ["🗣️ I talk to a friend.", "🎵 I sing.", "🏃 I run."], "Quiet = no talking, no noise."],
      ["Your teacher says: **Write your name.** What do you do?", "✏️ I write my name.", ["👀 I look at the board.", "📖 I read a book.", "✋ I raise my hand."], "Write = use your pencil."],
      ["Your teacher says: **Look at the board.** What do you do?", "👀 I look at the board.", ["👂 I listen to music.", "✏️ I write my name.", "🚪 I close the door."], "Look = use your eyes."],
      ["Your teacher says: **Work with a partner.** What do you do?", "👫 I work with a friend.", ["🙋 I work alone.", "🏠 I go home.", "😴 I sleep."], "A partner is one other student."],
      ["You don't understand. What can you say?", "Can you repeat that, please?", ["Goodbye!", "I am ten.", "It is Monday."], "Asking to hear it again is polite and smart."],
      ["You want to go to the bathroom. What can you say?", "May I go to the bathroom, please?", ["I like the bathroom.", "Where is my book?", "Good morning!"], "Ask politely with *May I...?*"],
    ] },
};

/* --------------------------------------------------------- LANG object */
export const LANG = {
  code: "en", tag: TAG, name: "English", bank: BANK, isEnglish: true,
  tips: ["**Tip:** press the speaker button and say the word out loud. Then say it again!", "**Tip:** say each new word in a short sentence: *I see a dog.*"],
  topicTip: () => "**Tip:** point to things around you and say their names in English.",
  label: (e) => e.w, sayText: (e) => e.w,
  accept: (e) => acceptList([e.w, e.en]),
  firstHint: (e) => `It starts with the letter **${e.w.charAt(0)}**.`,
  typeNote: "",
  num: (n) => ({ w: numWord(n), say: numWord(n) }),
  numAccept: (n) => acceptList([numWord(n), numWord(n).replace(/-/g, " "), numWord(n).replace(/-/g, "")]),
  numHint: (n) => (n < 20 ? "Count: one, two, three, four, five..." : "Say the tens, then the ones: twenty + one = twenty-one."),
  numExplain: (n) => (n > 20 && n < 100 && n % 10 ? "Write a dash (-) between the tens and the ones." : ""),
  numLesson: (max) => `# Numbers in English${max ? ` (to ${max})` : ""}\n\n1 one, 2 two, 3 three, 4 four, 5 five, 6 six, 7 seven, 8 eight, 9 nine, 10 ten\n\n${max > 10 ? "11 eleven, 12 twelve, 13 thirteen, 14 fourteen, 15 fifteen, 16 sixteen, 17 seventeen, 18 eighteen, 19 nineteen\n\n20 twenty, 30 thirty, 40 forty, 50 fifty, 60 sixty, 70 seventy, 80 eighty, 90 ninety, 100 one hundred\n\nPut a dash between the tens and the ones: twenty-one, forty-five.\n\nListen carefully: thir**teen** (13) and **thir**ty (30) sound alike!\n\n" : ""}Count things around you: one chair, two chairs, three chairs...`,
  timePhrase, timeSteps: (h, m) => [m === 0 ? "On the hour we say **o'clock**." : m === 5 ? "For :05 we say **oh five**." : `Say the hour, then the minutes: ${numWord(h)} ${numWord(m)}.`],
  timeHint: "Say the hour, then the minutes: 3:15 = three fifteen. 3:00 = three o'clock.",
  timeLesson: `# Telling time\n\nAsk: **What time is it?**\n\nOn the hour: **It's three o'clock.** (3:00)\nOther times: say the hour, then the minutes: **It's three fifteen.** (3:15) **It's three forty.** (3:40)\nFor 3:05 we say **three oh five**.\n\nYou will also hear: *half past three* (3:30), *a quarter past three* (3:15) and *a quarter to four* (3:45).`,
  cloze: CLOZE, sentences: SENTENCES, readings: READINGS, facts: FACTS,
  tokens: (t) => t.split(" "),
  orderTip: "English order: who + action + what / where. Example: *I have a red ball.*",
  orderLesson: `# Making sentences\n\nEnglish sentences usually go: **who** + **action** + **what / where**.\n\n*I* + *have* + *a red ball.*\n*The dog* + *is* + *under the table.*\n\nQuestions start with a question word or a helper: *Where is the bathroom? Can I have some water?*\n\nThe first word has a capital letter. The sentence ends with **.** or **?**`,
  readingLesson: `# Reading in English\n\n1. Read the question first.\n2. Read the story slowly. Point to each word.\n3. Find the sentence with the answer.\n\nWho? = a person. Where? = a place. When? = a time or day. What? = a thing or an action.`,
};

/* ---------------------------------------------------------- generators */
const G = {};
const pickN = (r, arr, n) => r.shuffle(arr.slice()).slice(0, n);
const mc = (q, correct, wrongs, n, r, extra) => {
  const { opts, index, labels } = choose(r, correct, wrongs, n, (x) => x);
  return { q, a: { kind: "choice", index }, choices: labels, keypad: "choice", ...extra, data: { ...extra.data, opts } };
};
const textA = (accept, display) => ({ kind: "text", accept, spell: true, display });

G["lang.en.be"] = {
  lesson: () => `# am, is, are\n\nThe verb **be** has three forms now:\n\n**I am** — I am happy.\n**He / She / It is** — She is my friend. The book is red.\n**You / We / They are** — We are at school. The dogs are hungry.\n\nOne person or thing (not I, not you) → **is**. More than one, or *you* → **are**.\n\nShort forms: I'm, he's, she's, it's, we're, you're, they're.\n\nIn the past: **was** (I / he / she / it) and **were** (you / we / they).`,
  gen(r, level) {
    const pool = level === 1 ? BE_SUBJ.filter((s) => ["I", "You", "He", "She", "It", "They"].includes(s[0])) : BE_SUBJ;
    const [subj, verb, kind] = r.pick(pool);
    const comp = r.pick(BE_COMP[kind]);
    const mode = L(level, ["plain", "plain", "neg", "question", "past"]);
    const why = subj === "I" ? "With **I** we use **am**." : verb === "is" ? `**${subj}** is one person or thing, so we use **is**.` : `**${subj}** ${subj === "You" ? "always takes" : "is more than one, so we use"} **are**.`;
    const data = { lang: "en", gen: "be", subj, verb, mode, comp };
    const low = subj === "I" || /^Tom/.test(subj) ? subj : subj.charAt(0).toLowerCase() + subj.slice(1);
    if (mode === "past") {
      const ans = PAST_BE[verb];
      const sent = `Yesterday, ${low} ${ans} ${comp}.`;
      return mc(`Choose the right word.

Yesterday, ${low} [[blank]] ${comp}.`, ans, ["was", "were", verb].filter((x) => x !== ans), 3, r, {
        hints: ["*Yesterday* = past. Past forms: **was** and **were**.", "I / he / she / it → was. You / we / they → were."],
        steps: [why, `In the past, **${verb}** becomes **${ans}**.`, `${sent} ${say(TAG, sent)}`, `Answer: ${ans}`], data: { ...data, ans } });
    }
    if (mode === "question") {
      const ans = verb.charAt(0).toUpperCase() + verb.slice(1);
      const sent = `${ans} ${low} ${comp}?`;
      return mc(`Choose the right word to start the question.

[[blank]] ${low} ${comp}?`, ans, ["Am", "Is", "Are"].filter((x) => x !== ans), 3, r, {
        hints: ["Questions start with **Am / Is / Are**.", why.replace(/\*\*/g, "")],
        steps: [why, `${sent} ${say(TAG, sent)}`, `Answer: ${ans}`], data: { ...data, ans } });
    }
    const neg = mode === "neg";
    const sent = `${subj} ${verb}${neg ? " not" : ""} ${comp}.`;
    return mc(`Choose the right word.\n\n${subj} [[blank]]${neg ? " not" : ""} ${comp}.`, verb, ["am", "is", "are"].filter((x) => x !== verb), level === 1 ? 2 : 3, r, {
      hints: ["I → am. He / she / it → is. You / we / they → are.", why.replace(/\*\*/g, "")],
      steps: [why, `${sent} ${say(TAG, sent)}`, `Answer: ${verb}`], data: { ...data, ans: verb } });
  },
};

G["lang.en.article"] = {
  lesson: () => `# a or an?\n\nUse **a** or **an** before one thing.\n\n**a** before a consonant **sound**: *a dog, a book, a big apple*\n**an** before a vowel **sound** (a, e, i, o, u): *an apple, an egg, an old car*\n\nListen to the sound, not the letter!\n*an hour* (the h is silent), *a university* (it starts with a "you" sound), *a one-way street* ("won").`,
  gen(r, level) {
    let phrase, ans, why;
    const mode = level <= 2 ? "noun" : level === 3 ? "adj" : r.chance(0.6) ? "tricky" : r.pick(["noun", "adj"]);
    if (mode === "tricky") { [phrase, ans, why] = r.pick(TRICKY); }
    else if (mode === "adj") {
      const useAn = r.chance(0.5);
      const adj = r.pick(useAn ? ADJ_AN : ADJ_A);
      phrase = `${adj} ${r.pick([...A_WORDS, ...AN_WORDS].filter((w) => !/ /.test(w)))}`;
      ans = useAn ? "an" : "a";
      why = `Look at the **first** word: *${adj}* starts with a ${useAn ? "vowel" : "consonant"} sound.`;
    } else {
      const useAn = r.chance(0.5);
      phrase = r.pick(level === 1 ? (useAn ? AN_WORDS.slice(0, 10) : A_WORDS.slice(0, 10)) : useAn ? AN_WORDS : A_WORDS);
      ans = useAn ? "an" : "a";
      why = `*${phrase}* starts with a ${useAn ? "vowel" : "consonant"} sound (**${phrase.charAt(0)}**).`;
    }
    const full = `${ans} ${phrase}`;
    return mc(`Choose **a** or **an**.\n\n[[blank]] ${phrase} ${say(TAG, phrase)}`, ans, [ans === "a" ? "an" : "a"], 2, r, {
      hints: ["a + consonant sound. an + vowel sound (a, e, i, o, u).", mode === "tricky" ? "Say the word out loud. Listen to the first sound." : `The first sound is **${phrase.charAt(0)}**.`],
      steps: [why, `**${full}** ${say(TAG, full)}`, `Answer: ${ans}`], data: { lang: "en", gen: "article", phrase, ans, mode } });
  },
};

G["lang.en.plural"] = {
  lesson: () => `# One and more than one\n\nOne **dog** → two **dogs**. Most words add **-s**.\n\nWords ending in **s, x, ch, sh** add **-es**: bus → buses, box → boxes, watch → watches.\nConsonant + **y** → **-ies**: baby → babies, city → cities. (Vowel + y just adds -s: boy → boys.)\n**-f / -fe** → **-ves**: knife → knives, leaf → leaves.\nSome words in **-o** add -es: tomato → tomatoes, potato → potatoes.\n\nSome words are special: child → **children**, man → **men**, woman → **women**, foot → **feet**, tooth → **teeth**, mouse → **mice**, person → **people**. Some don't change: sheep, fish, deer.`,
  gen(r, level) {
    const groups = L(level, [["s"], ["s", "es"], ["s", "es", "y"], ["es", "y", "fo"], ["y", "fo", "irr", "irr"]]);
    const w = r.pick(PL_WORDS[r.pick(groups)]);
    const pl = pluralOf(w);
    const data = { lang: "en", gen: "plural", word: w, pl };
    const steps = [pluralWhy(w), `one ${w} → two **${pl}** ${say(TAG, `one ${w}, two ${pl}`)}`, `Answer: ${pl}`];
    const hints = ["Most words add -s. s / x / ch / sh → -es. Consonant + y → -ies. f / fe → -ves.", `Look at the end of **${w}**.`];
    if (level >= 4) return { q: `Write the plural.\n\none ${w} → two [[blank]]`, a: textA(acceptList([pl]), pl), keypad: "text", hints, steps, data };
    const wrongs = [w + "s", w + "es", w.replace(/y$/, "ies"), w.replace(/fe?$/, "ves"), w].filter((x) => x !== pl);
    const res = mc(`What is the plural?\n\none ${w} ${say(TAG, w)} → two [[blank]]`, pl, [...new Set(wrongs)], L(level, [2, 3, 3]), r, { hints, steps, data });
    return res;
  },
};

G["lang.en.third"] = {
  lesson: () => `# He plays, she watches\n\nIn the present tense, add **-s** after **he, she, it** (or one person / thing):\n\nI play → she play**s**. I like → he like**s**.\n\n**s, x, ch, sh, o** → add **-es**: watch → watches, go → goes, do → does.\nConsonant + **y** → **-ies**: study → studies, fly → flies.\n**have** → **has**.\n\nWith **I, you, we, they** there is no -s: *They play football.*`,
  gen(r, level) {
    const [v, rest] = r.pick(level <= 2 ? THIRD_VERBS.filter(([x]) => thirdForm(x) === x + "s") : level === 3 ? THIRD_VERBS.filter(([x]) => thirdForm(x) !== x + "s") : THIRD_VERBS);
    const third = level === 1 || r.chance(0.7);
    const subj = r.pick(third ? THIRD_SUBJ : BASE_SUBJ);
    const ans = third ? thirdForm(v) : v;
    const sent = `${subj} ${ans} ${rest}.`;
    const why = third ? `**${subj}** is one person (he / she), so the verb needs **-s**: ${v} → ${ans}.` : `**${subj}** is not he / she / it, so no -s: **${v}**.`;
    const steps = [why, `${sent} ${say(TAG, sent)}`, `Answer: ${ans}`];
    const data = { lang: "en", gen: "third", subj, verb: v, ans, third };
    const q = `${subj} [[blank]] ${rest}. (*${v}*)`;
    const hints = ["He / she / it → add -s. I / you / we / they → no -s.", v === "have" ? "Careful: *have* is special." : /(s|x|z|ch|sh|o)$/.test(v) ? "This verb ends in s, x, ch, sh or o." : /[^aeiou]y$/.test(v) ? "Consonant + y → -ies." : "Just add -s."];
    if (level >= 4) return { q: `Write the verb in the right form.\n\n${q}`, a: textA(acceptList([ans]), ans), keypad: "text", hints, steps, data };
    const wrongs = [v, v + "s", v + "es", v.replace(/y$/, "ies"), v === "have" ? "haves" : v + "ing"].filter((x) => x !== ans);
    return mc(`Choose the right form.\n\n${q}`, ans, [...new Set(wrongs)], level === 1 ? 2 : 3, r, { hints, steps, data });
  },
};

G["lang.en.past"] = {
  lesson: () => `# The past: yesterday\n\nTo talk about yesterday, add **-ed**: play → play**ed**, walk → walk**ed**.\n\nSpelling:\n- ends in **e** → add **-d**: like → liked, dance → danced\n- consonant + **y** → **-ied**: study → studied, cry → cried\n- short words like stop, plan, shop → double the last letter: stopped, planned, shopped\n\nMany common verbs are **irregular**: go → went, eat → ate, see → saw, have → had, do → did, make → made, buy → bought, write → wrote, run → ran, swim → swam. Learn them a few at a time!`,
  gen(r, level) {
    const verbs = L(level, [REG_EASY, REG_SPELL, Object.keys(IRREG_PAST).slice(0, 16), [...REG_SPELL, ...Object.keys(IRREG_PAST)], [...REG_EASY, ...REG_SPELL, ...Object.keys(IRREG_PAST)]]);
    const v = r.pick(verbs);
    const ans = pastOf(v), reg = !IRREG_PAST[v];
    const subj = r.pick(["I", "We", "She", "They", "My friend", "He"]);
    const sent = `Yesterday ${subj === "I" ? "I" : subj.charAt(0).toLowerCase() + subj.slice(1)} ${ans} ${PAST_OBJ[v]}.`.replace("Yesterday my", "Yesterday my");
    const why = !reg ? `**${v}** is irregular: ${v} → **${ans}**.` : /e$/.test(v) ? `**${v}** ends in e: add **-d**.` : /[^aeiou]y$/.test(v) ? `Consonant + y: y → **ied**.` : DOUBLE.includes(v) ? `Short word: double the last letter, then add **-ed**.` : "Add **-ed**.";
    const blank = `Yesterday ${subj === "I" ? "I" : subj.charAt(0).toLowerCase() + subj.slice(1)} [[blank]] ${PAST_OBJ[v]}. (*${v}*)`;
    const steps = [why, `${sent} ${say(TAG, sent)}`, `Answer: ${ans}`];
    const data = { lang: "en", gen: "past", verb: v, ans, reg };
    const hints = ["Yesterday = past. Regular verbs add -ed.", reg ? "This verb is regular. Check the spelling rule." : "This verb is irregular. It does not use -ed."];
    if (level >= 4) return { q: `Write the past form.\n\n${blank}`, a: textA(acceptList([ans]), ans), keypad: "text", hints, steps, data };
    const wrongs = [v + "ed", v + "d", ...(/[^aeiouy]$/.test(v) ? [v + v.slice(-1) + "ed"] : []), v.replace(/y$/, "ied"), v, v + "s"].filter((x) => x !== ans);
    return mc(`Choose the past form.\n\n${blank}`, ans, [...new Set(wrongs)], level === 1 ? 2 : 3, r, { hints, steps, data });
  },
};
export const GENERATORS = G;

const S = (id, name, grade, topic, gen, params, extra = {}) => ({ id: "lang-en-" + id, name, grade, category: "esl", topic, gen, params: { lang: "en", ...params }, ...extra });
export const SKILLS = [
  S("pk-colors", "Colors in English", "prek", "First words", "lang.picture", { topics: ["colors"] }, { keywords: ["esl", "ell"] }),
  S("pk-animals", "Animals in English", "prek", "First words", "lang.picture", { topics: ["animals"] }, { keywords: ["esl", "ell"] }),
  S("k-numbers", "Count to 10 in English", "k", "Numbers", "lang.numbers", { max: 10, pic: true }),
  S("k-family-body", "Family and body words", "k", "First words", "lang.picture", { topics: ["family", "body"] }),
  S("g1-food", "Food words", "1", "Words", "lang.picture", { topics: ["food"] }),
  S("g1-a-an", "a or an?", "1", "Grammar", "lang.en.article", {}),
  S("g2-am-is-are", "am, is, are", "2", "Grammar", "lang.en.be", {}),
  S("g2-listen", "Listen and choose: school and clothes", "2", "Listening", "lang.vocab", { topics: ["classroom", "clothes"], mode: "listen" }),
  S("g3-plurals", "One dog, two dogs: plurals", "3", "Grammar", "lang.en.plural", {}),
  S("g3-numbers100", "Numbers to 100 in English", "3", "Numbers", "lang.numbers", { max: 100 }),
  S("g4-he-plays", "He plays, she watches", "4", "Grammar", "lang.en.third", {}),
  S("g4-instructions", "Classroom instructions", "4", "Classroom", "lang.facts", { bank: "instructions" }),
  S("g5-past", "The past: -ed and irregular verbs", "5", "Grammar", "lang.en.past", {}),
  S("g5-in-on-at", "in, on, at and other little words", "5", "Grammar", "lang.cloze", { bank: "prepositions" }),
  S("g6-sentences", "Make English sentences", "6", "Sentences", "lang.order", { set: "basic" }),
  S("g6-time", "Telling time in English", "6", "Time", "lang.time", {}),
  S("g7-reading", "Read short stories", "7", "Reading", "lang.reading", { set: "passage" }),
  S("g8-listen-town", "Listen and choose: town, home and travel", "8", "Listening", "lang.vocab", { topics: ["places", "house", "transport", "actions"], mode: "listen" }),
];
