// Tests for the Korean, Arabic, Hindi and Russian courses and the extra Japanese, Chinese and Latin skills.
// Run from the app folder:   node --test "tests/languages-more.test.mjs"
// Every new skill x levels 1..5 x 120 seeds. Answers are re-derived INDEPENDENTLY from problem.data:
// vocabulary is looked up in the bank and spot-checked against a hand-written dictionary below; number
// words are rebuilt by separate rule code; chart items are re-checked by Unicode arithmetic (Hangul
// syllable composition, digit code points, Devanagari vowel signs, Roman numeral values...) or by
// hand-written tables; grammar fill-ins are re-solved with independent rules (Korean batchim and vowel
// contraction, Arabic gender, Hindi agreement, Russian gender and verb endings, Latin endings).
import test from "node:test";
import assert from "node:assert/strict";
import { GENERATORS, SKILLS, LANGS } from "../subjects/languages/index.js";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const SEEDS = 120;
const LEVELS = [1, 2, 3, 4, 5];
const NEW_CATS = new Set(["korean", "arabic", "hindi", "russian"]);
const EXTRA_IDS = new Set([
  "lang-ja-g3-counters", "lang-ja-g4-yoon", "lang-ja-g5-kanji-numbers", "lang-ja-g8-kanji", "lang-ja-g9-weather-transport", "lang-ja-g11-actions",
  "lang-zh-g2-family-detail", "lang-zh-g3-radicals", "lang-zh-g6-numbers-big", "lang-zh-g8-zodiac", "lang-zh-g9-weather-travel", "lang-zh-g11-people-places",
  "lang-la-g6-roman", "lang-la-g7-animals-nature", "lang-la-g8-numbers", "lang-la-g8-family-body", "lang-la-g9-match", "lang-la-g11-decl3", "lang-la-c-conj34",
]);
const NEW = SKILLS.filter((s) => NEW_CATS.has(s.category) || EXTRA_IDS.has(s.id));
const TAG = { ko: "ko-KR", ar: "ar-SA", hi: "hi-IN", ru: "ru-RU", ja: "ja-JP", zh: "zh-CN", la: "it-IT" };
const CAT = { ko: "korean", ar: "arabic", hi: "hindi", ru: "russian" };
const SCRIPT_LANGS = new Set(["ko", "ar", "hi", "ru"]);

/* ------------------------------------------------------------- helpers */
const FSI = "⁨", PDI = "⁩";
const iso = (lang, s) => (lang === "ar" ? FSI + s + PDI : s);
const unIso = (s) => String(s).replace(/[⁦-⁩]/g, "");
const deacc = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").normalize("NFC");
const BANKMAP = Object.fromEntries(Object.entries(LANGS).map(([k, L]) => [k, Object.fromEntries(L.bank.map((e) => [e.id, e]))]));
const bank = (lang, id) => { const e = BANKMAP[lang][id]; assert.ok(e, `bank ${lang}:${id}`); return e; };
function label(lang, e, level) {
  if (SCRIPT_LANGS.has(lang)) return level <= 3 ? `${iso(lang, e.w)} (${e.rom})` : iso(lang, e.w);
  if (lang === "ja") return level <= 3 ? `${e.w} (${e.rom})` : level >= 5 && e.kanji ? `${e.kanji} (${e.w})` : e.w;
  if (lang === "zh") return level <= 3 ? `${e.w} (${e.rom})` : e.w;
  return e.w;
}
const sayW = (lang, e) => (lang === "la" ? deacc(e.w) : e.w);
const answerText = (p) => (p.a.kind === "choice" ? p.choices[p.a.index] : null);
function expectChoice(p, exp, where) {
  assert.equal(p.a.kind, "choice", where);
  assert.equal(p.choices[p.a.index], exp, `${where}: expected «${exp}», got «${p.choices[p.a.index]}»`);
  assert.equal(p.choices.filter((c) => c === exp).length, 1, `${where}: answer appears twice`);
}
const AR_LETTER = /[ؠ-يٱ-ۓ]/; // Arabic letters (digits are not right-to-left)
const SAY_RE = /\[\[say:([^|\]]*)\|([^\]]*)\]\]/g;

/* --------------------------------------------- script blocks per language */
const BLOCK = {
  ko: (cp) => (cp >= 0xac00 && cp <= 0xd7a3) || (cp >= 0x1100 && cp <= 0x11ff) || (cp >= 0x3130 && cp <= 0x318f),
  ar: (cp) => cp >= 0x0600 && cp <= 0x06ff,
  hi: (cp) => cp >= 0x0900 && cp <= 0x097f,
  ru: (cp) => cp >= 0x0400 && cp <= 0x04ff,
};
const isLatinish = (cp) => cp <= 0x024f || (cp >= 0x1e00 && cp <= 0x1eff) || (cp >= 0x02b0 && cp <= 0x02ff);
function checkScript(lang, text, where) {
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (!/[\p{L}\p{M}]/u.test(ch) || isLatinish(cp) || (cp >= 0x0300 && cp <= 0x036f) || (cp >= 0xfe00 && cp <= 0xfe0f) || cp === 0x200d) continue;
    assert.ok(BLOCK[lang](cp), `${where}: character «${ch}» U+${cp.toString(16)} is outside the ${lang} script block in «${text.slice(0, 80)}»`);
  }
}
const pureScript = (lang, s) => [...unIso(s)].every((ch) => BLOCK[lang](ch.codePointAt(0)) || /[\s?.!،؟।,-]/.test(ch));

/* ------------------------------------------ hand-written spot dictionary */
// A few core words per language written out again here, independently of the course files.
const SPOT = {
  ko: { dog: "개", cat: "고양이", water: "물", mother: "어머니", father: "아버지", red: "빨간색", hello: "안녕하세요", thanks: "감사합니다", book: "책", school: "학교", apple: "사과", milk: "우유", monday: "월요일", sunday: "일요일", june: "유월", october: "시월", tree: "나무", flower: "꽃", yes: "네", no: "아니요" },
  ar: { dog: "كلب", cat: "قطة", water: "ماء", mother: "أم", father: "أب", red: "أحمر", hello: "مرحبا", thanks: "شكرا", book: "كتاب", school: "مدرسة", apple: "تفاحة", milk: "حليب", friday: "الجمعة", sun: "شمس", moon: "قمر", house: "بيت", yes: "نعم", no: "لا", where: "أين", car: "سيارة" },
  hi: { dog: "कुत्ता", cat: "बिल्ली", water: "पानी", mother: "माँ", father: "पिता", red: "लाल", hello: "नमस्ते", thanks: "धन्यवाद", book: "किताब", milk: "दूध", monday: "सोमवार", sunday: "रविवार", house: "घर", yes: "हाँ", no: "नहीं", eye: "आँख", hand: "हाथ", flower: "फूल", what: "क्या", where: "कहाँ" },
  ru: { dog: "собака", cat: "кошка", water: "вода", mother: "мама", father: "папа", red: "красный", hello: "здравствуйте", thanks: "спасибо", book: "книга", school: "школа", apple: "яблоко", milk: "молоко", monday: "понедельник", sunday: "воскресенье", house: "дом", yes: "да", no: "нет", sun: "солнце", where: "где", year: "год" },
};

/* -------------------------------------------------- independent numbers */
// Korean (Sino-Korean)
const KO_D = ["", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
function koNum(n) { if (n === 100) return "백"; const t = Math.floor(n / 10), u = n % 10; return (t > 1 ? KO_D[t] : "") + (t ? "십" : "") + (u ? KO_D[u] : ""); }
// Revised Romanization of a single syllable (word-final), from its jamo.
const RR_L = ["g", "kk", "n", "d", "tt", "r", "m", "b", "pp", "s", "ss", "", "j", "jj", "ch", "k", "t", "p", "h"];
const RR_V = ["a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o", "wa", "wae", "oe", "yo", "u", "wo", "we", "wi", "yu", "eu", "ui", "i"];
const RR_T = { 0: "", 1: "k", 4: "n", 8: "l", 16: "m", 17: "p", 21: "ng" };
function jamo(ch) { const c = ch.codePointAt(0) - 0xac00; assert.ok(c >= 0 && c < 11172, `not a Hangul syllable: ${ch}`); return { L: Math.floor(c / 588), V: Math.floor((c % 588) / 28), T: c % 28 }; }
const syl = (L, V, T = 0) => String.fromCharCode(0xac00 + L * 588 + V * 28 + T);
function rrSyl(ch) { const { L, V, T } = jamo(ch); assert.ok(T in RR_T, `final ${T}`); return (L === 5 && T === 0 ? "r" : RR_L[L]) + RR_V[V] + RR_T[T]; }
// Arabic (counting forms)
const AR1 = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة"];
const AR10 = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];
function arNum(n) {
  if (n === 100) return "مئة"; if (n === 10) return "عشرة"; if (n === 11) return "أحد عشر"; if (n === 12) return "اثنا عشر";
  if (n < 10) return AR1[n]; if (n < 20) return AR1[n - 10] + " عشر";
  return n % 10 ? AR1[n % 10] + " و" + AR10[Math.floor(n / 10)] : AR10[n / 10];
}
// Hindi 1-20
const HI = "एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस".normalize("NFC").split(" ");
const hiNum = (n) => HI[n - 1];
// Russian
const RU1 = "ноль один два три четыре пять шесть семь восемь девять десять одиннадцать двенадцать тринадцать четырнадцать пятнадцать шестнадцать семнадцать восемнадцать девятнадцать".split(" ");
const RU10 = ["", "", "двадцать", "тридцать", "сорок", "пятьдесят", "шестьдесят", "семьдесят", "восемьдесят", "девяносто"];
const ruNum = (n) => (n === 100 ? "сто" : n < 20 ? RU1[n] : RU10[Math.floor(n / 10)] + (n % 10 ? " " + RU1[n % 10] : ""));
// Russian transliteration (written again independently)
const RU_TR = "а a|б b|в v|г g|д d|е e|ё yo|ж zh|з z|и i|й y|к k|л l|м m|н n|о o|п p|р r|с s|т t|у u|ф f|х kh|ц ts|ч ch|ш sh|щ shch|ъ |ы y|ь '|э e|ю yu|я ya";
const RU_MAP = Object.fromEntries(RU_TR.split("|").map((x) => [x[0], x.slice(2)]));
const ruTr = (s) => [...s].map((c) => (c in RU_MAP ? RU_MAP[c] : c)).join("");
const numScript = { ko: koNum, ar: arNum, hi: hiNum, ru: ruNum };

/* ------------------------------------------------------- chart checkers */
const ROMAN = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
function romanValue(s) { let t = 0; for (let i = 0; i < s.length; i++) { const v = ROMAN[s[i]], nx = ROMAN[s[i + 1]] || 0; t += v < nx ? -v : v; } return t; }
const AR_LETTERS = "ا ā|ب b|ت t|ث th|ج j|ح ḥ|خ kh|د d|ذ dh|ر r|ز z|س s|ش sh|ص ṣ|ض ḍ|ط ṭ|ظ ẓ|ع ʿ|غ gh|ف f|ق q|ك k|ل l|م m|ن n|ه h|و w|ي y";
const AR_SOUND = Object.fromEntries(AR_LETTERS.split("|").map((x) => x.split(" ")));
const HI_V = Object.fromEntries("अ a|आ aa|इ i|ई ii|उ u|ऊ uu|ए e|ऐ ai|ओ o|औ au".split("|").map((x) => x.split(" ")));
const HI_SIGN = { "": "a", "ा": "aa", "ि": "i", "ी": "ii", "ु": "u", "ू": "uu", "े": "e", "ै": "ai", "ो": "o", "ौ": "au" };
const HI_C = Object.fromEntries("क k|ख kh|ग g|घ gh|च ch|छ chh|ज j|झ jh|ट ṭ|ठ ṭh|ड ḍ|ढ ḍh|ण ṇ|त t|थ th|द d|ध dh|न n|प p|फ ph|ब b|भ bh|म m|य y|र r|ल l|व v|श sh|ष ṣh|स s|ह h".split("|").map((x) => x.split(" ")));
const RU_ABC = "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ";
const RU_SOUND = { Е: "ye", Й: "short i (y)", Ъ: "hard sign (silent)", Ы: "y (a deep i)", Ь: "soft sign (silent)" };
const KO_NATIVE = { 1: "하나", 2: "둘", 3: "셋", 4: "넷", 5: "다섯", 6: "여섯", 7: "일곱", 8: "여덟", 9: "아홉", 10: "열", 20: "스물", 30: "서른", 40: "마흔", 50: "쉰", 60: "예순", 70: "일흔", 80: "여든", 90: "아흔" };
const HI_TENS = { 20: "बीस", 30: "तीस", 40: "चालीस", 50: "पचास", 60: "साठ", 70: "सत्तर", 80: "अस्सी", 90: "नब्बे", 100: "सौ" };
const JA_YOON = { き: "k", し: "sh", ち: "ch", に: "n", ひ: "h", み: "m", り: "r", ぎ: "g", じ: "j", び: "b", ぴ: "p" };
const JA_KNUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 百: 100, 千: 1000, 万: 10000 };
const JA_TSU = ["ひとつ", "ふたつ", "みっつ", "よっつ", "いつつ", "むっつ", "ななつ", "やっつ", "ここのつ", "とお"];
const ZH_NUM = { 零: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 百: 100, 千: 1000, 万: 10000 };
const ZH_ZODIAC = ["鼠 rat", "牛 ox", "虎 tiger", "兔 rabbit", "龙 dragon", "蛇 snake", "马 horse", "羊 goat", "猴 monkey", "鸡 rooster", "狗 dog", "猪 pig"];
const LA_NUM = { ūnus: 1, duo: 2, trēs: 3, quattuor: 4, quīnque: 5, sex: 6, septem: 7, octō: 8, novem: 9, decem: 10, centum: 100, mīlle: 1000 };
const JA_KANJI = { 日: "sun", 月: "moon", 火: "fire", 水: "water", 木: "tree", 金: "gold", 土: "soil", 山: "mountain", 川: "river", 人: "person", 口: "mouth", 目: "eye", 手: "hand", 大: "big", 小: "small", 上: "up", 下: "down", 中: "middle", 田: "rice field", 男: "man", 女: "woman", 子: "child" };
const ZH_RAD = { 人: "person", 口: "mouth", 木: "tree", 水: "water", 火: "fire", 女: "woman", 心: "heart", 手: "hand", 日: "sun", 月: "moon", 山: "mountain", 土: "earth", 田: "field", 马: "horse", 雨: "rain", 大: "big", 小: "small", 子: "child", 门: "door", 车: "vehicle" };

// Each checker validates one chart item [script, rom, meaning] independently.
const CHART = {
  "ko:vowels": ([s, r]) => { const { L, T, V } = jamo(s); assert.equal(L, 11); assert.equal(T, 0); assert.equal(RR_V[V], r); },
  "ko:consonants": ([s, r]) => { const { L, V, T } = jamo(s); assert.equal(V, 0); assert.equal(T, 0); assert.equal(rrSyl(s), r); assert.notEqual(L, 11); },
  "ko:native": ([s, r, m]) => { assert.equal(KO_NATIVE[m], s); },
  "ko:words": ([s, r, m]) => { const e = LANGS.ko.bank.find((x) => x.w === s); assert.ok(e && e.rom === r && e.en === m); },
  "ar:letters1": ([s, r]) => assert.equal(AR_SOUND[s], r),
  "ar:letters2": ([s, r]) => assert.equal(AR_SOUND[s], r),
  "ar:digits": ([s, r]) => assert.equal([...s].map((c) => c.codePointAt(0) - 0x660).join(""), r),
  "ar:pronouns": ([s, r, m]) => assert.equal({ أنا: "I", هو: "he", هي: "she", نحن: "we", هم: "they", هذا: "this (masculine)", هذه: "this (feminine)", هؤلاء: "these (people)" }[s], m),
  "hi:vowels": ([s, r]) => assert.equal(HI_V[s], r),
  "hi:consonants": ([s, r]) => assert.equal(HI_C[s] + "a", r),
  "hi:matras": ([s, r]) => { const c = s[0], sign = s.slice(1); assert.ok(HI_C[c] && sign in HI_SIGN, s); assert.equal(HI_C[c] + HI_SIGN[sign], r); },
  "hi:digits": ([s, r]) => assert.equal([...s].map((c) => c.codePointAt(0) - 0x966).join(""), r),
  "hi:tens": ([s, r, m]) => assert.equal(HI_TENS[m].normalize("NFC"), s),
  "ru:lookalikes": ([s, r]) => { assert.equal(s[0].toLowerCase(), s[2]); assert.equal(RU_SOUND[s[0]] || ruTr(s[2]), r); },
  "ru:alphabet": ([s, r]) => { assert.equal(s[0].toLowerCase(), s[2]); assert.equal(RU_SOUND[s[0]] || ruTr(s[2]), r); },
  "ru:words": ([s, r, m]) => { assert.equal(ruTr(s), r); const e = LANGS.ru.bank.find((x) => x.w === s); assert.ok(e && e.en === m); },
  "ja:yoon": ([s, r]) => { assert.equal([...s].length, 2); const base = JA_YOON[s[0]]; assert.ok(base !== undefined, s); const v = { ゃ: "a", ゅ: "u", ょ: "o" }[s[1]]; assert.equal(r, (/^(sh|ch|j)$/.test(base) ? base : base + "y") + v); },
  "ja:kanjinum": ([s, r, m]) => assert.equal(JA_KNUM[s], Number(m)),
  "ja:counters": ([s, r, m]) => assert.equal(JA_TSU.indexOf(s) + 1, parseInt(m, 10)),
  "ja:kanji": ([s, r, m]) => assert.ok(m.startsWith(JA_KANJI[s]), `${s} = ${m}`),
  "zh:bignum": ([s, r, m]) => assert.equal(ZH_NUM[s], Number(m)),
  "zh:zodiac": ([s, r, m], i) => assert.equal(ZH_ZODIAC[i], `${s} ${m}`),
  "zh:radicals": ([s, r, m]) => assert.ok(m.startsWith(ZH_RAD[s]), `${s} = ${m}`),
  "zh:family": ([s, r, m]) => assert.equal({ 爸爸: "dad", 妈妈: "mum", 哥哥: "older brother", 姐姐: "older sister", 弟弟: "younger brother", 妹妹: "younger sister", 爷爷: "grandfather (father's father)", 奶奶: "grandmother (father's mother)", 外公: "grandfather (mother's father)", 外婆: "grandmother (mother's mother)", 儿子: "son", 女儿: "daughter" }[s], m),
  "la:numbers": ([s, r, m]) => assert.equal(LA_NUM[s], Number(m)),
  "la:roman": ([s, r, m]) => assert.equal(romanValue(s), Number(m)),
};

/* ------------------------------------------------- grammar re-solvers */
function koParticle(s) {
  // the word before ___ ; batchim decides the form
  const before = s.slice(0, s.indexOf("___")).trim().split(" ").pop();
  const last = [...before].pop();
  const hasFinal = jamo(last).T !== 0;
  return hasFinal ? ["은", "이", "을"] : ["는", "가", "를"];
}
const KO_VERB_INF = ["가다", "먹다", "마시다", "하다", "보다", "오다", "읽다", "자다", "공부하다", "살다", "좋아하다", "앉다"];
function koPolite(inf) {
  const stem = inf.slice(0, -1);
  if (stem.endsWith("하")) return stem.slice(0, -1) + "해요";
  const last = stem.slice(-1), { L, V, T } = jamo(last), head = stem.slice(0, -1);
  const bright = V === 0 || V === 8; // ㅏ or ㅗ
  if (T) return stem + (bright ? "아요" : "어요");
  if (V === 0) return stem + "요"; // ㅏ + 아 -> ㅏ
  if (V === 8) return head + syl(L, 9) + "요"; // ㅗ + ㅏ -> ㅘ
  if (V === 20) return head + syl(L, 6) + "요"; // ㅣ + ㅓ -> ㅕ
  return stem + (bright ? "아요" : "어요");
}
const AR_FEM_BY_MEANING = new Set(["بنت"]);
const arThis = (noun) => (noun.endsWith("ة") || AR_FEM_BY_MEANING.has(noun) ? "هذه" : "هذا");
const hiBe = (s) => { const subj = s.split(" ")[0]; return subj === "मैं" ? "हूँ" : subj === "तुम" ? "हो" : ["हम", "आप", "वे"].includes(subj) ? "हैं" : "है"; };
const HI_G = { नाम: "m", बहन: "f", किताब: "f", घर: "m", माँ: "f", दोस्त: "mp", भाई: "m", बिल्ली: "f", जूते: "mp" };
const RU_PL = new Set(["книги", "друзья"]), RU_MASC_A = new Set(["папа"]);
const ruMy = (noun) => (RU_PL.has(noun) ? "мои" : RU_MASC_A.has(noun) ? "мой" : /[ая]$/.test(noun) ? "моя" : /[оеё]$/.test(noun) ? "моё" : "мой");
const RU_VERB = [["Я", "читать"], ["Ты", "говорить"], ["Он", "читать"], ["Мы", "играть"], ["Вы", "говорить"], ["Они", "жить"], ["Я", "говорить"], ["Она", "слушать"], ["Мы", "изучать"], ["Они", "смотреть"]];
const RU_P = { Я: 0, Ты: 1, Он: 2, Она: 2, Мы: 3, Вы: 4, Они: 5 };
function ruConj(inf, p) {
  if (inf === "жить") return ["живу", "живёшь", "живёт", "живём", "живёте", "живут"][p];
  if (inf.endsWith("ать")) return inf.slice(0, -2) + ["ю", "ешь", "ет", "ем", "ете", "ют"][p];
  const st = inf.slice(0, -3); // говорить -> говор, смотреть -> смотр
  return st + ["ю", "ишь", "ит", "им", "ите", "ят"][p];
}
const LA3 = { rēx: "rēg", lēx: "lēg", vōx: "vōc", dux: "duc", mīles: "mīlit", pater: "patr", māter: "mātr", frāter: "frātr", soror: "sorōr", homō: "homin", labor: "labōr" };
const LA3_END = { sg: ["", "is", "ī", "em", "e"], pl: ["ēs", "um", "ibus", "ēs", "ibus"] };
const la3 = (nom, ci, num) => (num === "sg" && ci === 0 ? nom : LA3[nom] + LA3_END[num][ci]);
const LA34 = { regere: [3, "reg"], dūcere: [3, "dūc"], mittere: [3, "mitt"], scrībere: [3, "scrīb"], legere: [3, "leg"], currere: [3, "curr"], capere: ["io", "cap"], facere: ["io", "fac"], audīre: [4, "aud"], venīre: [4, "ven"], dormīre: [4, "dorm"], sentīre: [4, "sent"] };
const LA34_END = { 3: "ō is it imus itis unt", io: "iō is it imus itis iunt", 4: "iō īs it īmus ītis iunt" };
const la34 = (inf, p) => { const [c, st] = LA34[inf]; return st + LA34_END[c].split(" ")[p]; };

/* ------------------------------------------------------------- solvers */
const SOLVE = {
  "lang.picture"(p, d, s, level, where) {
    const e = bank(d.lang, d.id);
    assert.ok(e.emoji, where);
    const lab = (x) => (d.mode === "listenPic" ? x.emoji : label(d.lang, x, 1));
    expectChoice(p, lab(e), where);
    assert.deepEqual(p.choices, d.opts.map((id) => lab(bank(d.lang, id))), where);
    for (const id of d.opts) if (id !== d.id) { const o = bank(d.lang, id); assert.notEqual(o.en, e.en, where); assert.notEqual(o.w, e.w, where); assert.ok(s.params.topics.includes(o.topic), where); }
    if (d.mode === "pic") assert.ok(p.q.includes(`[[img:${e.emoji}]]`), where);
    else assert.ok(p.q.startsWith(`[[say:${TAG[d.lang]}|${sayW(d.lang, e)}]]`), where);
  },
  "lang.vocab"(p, d, s, level, where) {
    const e = bank(d.lang, d.id);
    if (s.params.topics) assert.ok(s.params.topics.includes(e.topic), where);
    if (SCRIPT_LANGS.has(d.lang)) assert.notEqual(d.mode, "type", `${where}: typing is never asked in a script language`);
    if (d.mode === "type") { assert.ok(p.a.accept.includes(deacc(e.w).toLowerCase()) || p.a.accept.includes(e.w.toLowerCase()), where); return; }
    const lab = (x) => (d.mode === "w2m" ? x.en : label(d.lang, x, level));
    expectChoice(p, lab(e), where);
    assert.deepEqual(p.choices, d.opts.map((id) => lab(bank(d.lang, id))), where);
    for (const id of d.opts) if (id !== d.id) { const o = bank(d.lang, id); assert.notEqual(o.en, e.en, `${where}: two choices mean «${e.en}»`); assert.notEqual(o.w, e.w, where); }
    if (d.mode === "w2m") assert.ok(p.q.includes(`**${label(d.lang, e, level)}**`) && p.q.includes(`[[say:${TAG[d.lang]}|${sayW(d.lang, e)}]]`), where);
    if (d.mode === "m2w") assert.ok(p.q.includes(`**${e.en}**`), where);
    if (d.mode === "listen") assert.ok(p.q.startsWith(`[[say:${TAG[d.lang]}|${sayW(d.lang, e)}]]`), where);
  },
  "lang.match"(p, d, s, level, where) {
    const exp = [];
    d.pairs.forEach(([w, g], i) => {
      const W = bank(d.lang, w), Gl = bank(d.lang, g);
      assert.equal(p.choices[i], `${label(d.lang, W, level)} = ${Gl.en}`, where);
      if (w === g) exp.push(i); else assert.notEqual(W.en, Gl.en, where);
    });
    assert.deepEqual(p.a.indices, exp, where);
  },
  "lang.numbers"(p, d, s, level, where) {
    const L = d.lang, S = numScript[L];
    assert.ok(d.n >= (s.params.min ?? 1) && d.n <= s.params.max, where);
    const lab = (n) => { const sc = S(n); const e = LANGS[L].num(n); assert.equal(unIso(e.say), sc, `${where}: number word ${n}`); return e.w; };
    if (L === "ko") { const parts = LANGS.ko.num(d.n).w.match(/\((.*)\)$/)[1].split("-"); assert.deepEqual(parts, [...koNum(d.n)].map(rrSyl), `${where}: RR of ${koNum(d.n)}`); }
    if (L === "ru") assert.ok(LANGS.ru.num(d.n).w.endsWith(`(${ruTr(ruNum(d.n))})`), where);
    assert.ok(pureScript(L, S(d.n)), where);
    if (d.mode === "count" || d.mode === "n2w") {
      expectChoice(p, lab(d.n), where);
      assert.deepEqual(p.choices, d.opts.map(lab), where);
      if (d.mode === "count") assert.equal(p.visual.groups[0].n, d.n, where);
    } else if (d.mode === "listen" && s.params.pic) {
      expectChoice(p, String(d.n), where);
      assert.ok(p.q.startsWith(`[[say:${TAG[L]}|${S(d.n)}]]`), where);
    } else {
      assert.ok(["w2n", "listen"].includes(d.mode), `${where}: mode ${d.mode}`);
      assert.equal(p.a.kind, "num", where); assert.equal(p.a.value, d.n, where);
      assert.ok(p.q.includes(`|${S(d.n)}]]`), where);
    }
  },
  "lang.table"(p, d, s, level, where) {
    const T = LANGS[d.lang].tables[d.table];
    assert.ok(T, where);
    const it = T.items[d.i];
    const W = (x) => iso(d.lang, x);
    const scriptLab = (x) => (d.mode === "m2s" && level <= 2 && x[1] ? `${W(x[0])} (${x[1]})` : W(x[0]));
    const lab = { s2r: (x) => x[1], listen2r: (x) => x[1], r2s: scriptLab, m2s: scriptLab, s2m: (x) => x[2], listen: (x) => x[2] }[d.mode];
    assert.ok(lab, `${where}: mode ${d.mode}`);
    assert.ok(lab(it), `${where}: empty label for ${d.mode}`);
    expectChoice(p, lab(it), where);
    assert.deepEqual(p.choices, d.opts.map((k) => lab(T.items[k])), where);
    assert.ok(d.opts.includes(d.i), where);
    // every distractor is a different item whose relevant field differs
    for (const k of d.opts) if (k !== d.i) assert.notEqual(lab(T.items[k]), lab(it), where);
    if (level <= 2) d.opts.forEach((k) => assert.ok(k < Math.max(4, Math.ceil(T.items.length * 0.6)), `${where}: beyond the level pool`));
    if (d.mode === "listen" || d.mode === "listen2r") { assert.ok(T.say, where); assert.ok(p.q.startsWith(`[[say:${TAG[d.lang]}|${it[3] || it[0]}]]`), where); }
    if (d.mode === "s2r" || d.mode === "s2m") assert.ok(unIso(p.q).includes(it[0]), where);
    if (d.mode === "r2s") assert.ok(p.q.includes(`**${it[1]}**`), where);
    if (d.mode === "m2s") assert.ok(p.q.includes(`**${it[2]}**`), where);
  },
  "lang.cloze"(p, d, s, level, where) {
    const B = LANGS[d.lang].cloze[d.bank];
    const [sent, a, w] = B.items[d.i];
    expectChoice(p, a, where);
    p.choices.forEach((c) => assert.ok(c === a || w.includes(c), where));
    const S0 = unIso(sent), A = unIso(a);
    const key = `${d.lang}:${d.bank}`;
    if (key === "ko:particles") {
      const forms = koParticle(S0), fn = forms.indexOf(A);
      assert.ok(fn >= 0, `${where}: ${A} after ${S0}`);
      const other = { 은: "는", 는: "은", 이: "가", 가: "이", 을: "를", 를: "을" };
      assert.ok(w.includes(other[A]), `${where}: the same particle after the wrong kind of syllable should be a distractor`);
      for (const x of w) assert.ok(!forms.includes(x) || forms.indexOf(x) !== fn, where);
    }
    else if (key === "ko:verbs") assert.equal(A, koPolite(KO_VERB_INF[d.i]), where);
    else if (key === "ar:demonstratives") { const noun = S0.replace("___", "").replace(".", "").trim(); assert.equal(A, arThis(noun), where); }
    else if (key === "hi:hai") assert.equal(A, hiBe(S0), where);
    else if (key === "hi:mera") { const noun = S0.split(" ")[1]; assert.equal(A, { m: "मेरा", f: "मेरी", mp: "मेरे" }[HI_G[noun]], where); }
    else if (key === "ru:moy") { const noun = S0.split(" ")[2].replace(/[.?]/g, ""); assert.equal(A, ruMy(noun), where); }
    else if (key === "ru:verbs") { const [subj, inf] = RU_VERB[d.i]; assert.ok(S0.startsWith(subj + " "), where); assert.equal(A, ruConj(inf, RU_P[subj]), where); }
    else assert.fail(`${where}: no independent rule for ${key}`);
    // no option other than the answer may also fit the rule
    for (const x of w) assert.notEqual(unIso(x), A, where);
  },
  "lang.facts"(p, d, s, level, where) {
    const [q, a, w] = LANGS[d.lang].facts[d.bank].items[d.i];
    assert.equal(p.q, q, where);
    expectChoice(p, a, where);
    p.choices.forEach((c) => assert.ok(c === a || w.includes(c), where));
  },
  "lang.reading"(p, d, s, level, where) {
    const P = LANGS[d.lang].readings[d.set][d.pi];
    const [qq, a, w] = P.qs[d.qi];
    assert.ok(p.q.includes(qq), where);
    P.text.forEach((ln) => assert.ok(p.q.includes(`> ${ln}`), where));
    expectChoice(p, a, where);
    p.choices.forEach((c) => assert.ok(c === a || w.includes(c), where));
  },
  "lang.translate"(p, d, s, level, where) {
    const T = LANGS[d.lang].trans;
    const [t, en, wt, we] = T[d.i];
    const correct = d.dir === "t2e" ? en : t;
    expectChoice(p, correct, where);
    const allowed = new Set(d.dir === "t2e" ? [...we, ...T.map((x) => x[1])] : [...wt, ...T.map((x) => x[0])]);
    p.choices.forEach((c) => { assert.ok(c === correct || allowed.has(c), where); });
    if (d.dir === "t2e") assert.ok(p.q.includes(`**${t}**`), where); else assert.ok(p.q.includes(en), where);
  },
  "lang.order"(p, d, s, level, where) {
    const [t] = LANGS[d.lang].sentences[d.set][d.i];
    const rebuilt = p.a.order.map((k) => p.choices[k]).join(" ");
    assert.equal(rebuilt, unIso(t), where);
  },
  "lang.la.decl"(p, d, s, level, where) {
    assert.ok(LA3[d.noun], `${where}: ${d.noun} is not a 3rd-declension noun`);
    const f = la3(d.noun, d.ci, d.num);
    assert.equal(d.form, f, where);
    if (d.mode === "identify") {
      expectChoice(p, `${["nominative", "genitive", "dative", "accusative", "ablative"][d.ci]} ${d.num === "sg" ? "singular" : "plural"}`, where);
      let same = 0;
      for (const num of ["sg", "pl"]) for (let ci = 0; ci < 5; ci++) if (deacc(la3(d.noun, ci, num)) === deacc(f)) same++;
      assert.equal(same, 1, `${where}: ambiguous form ${f}`);
      assert.ok(!(d.num === "sg" && d.ci === 0), where);
      return;
    }
    if (p.a.kind === "text") { assert.equal(p.a.display, f, where); assert.ok(p.a.accept.includes(deacc(f).toLowerCase()), where); }
    else expectChoice(p, f, where);
  },
  "lang.conj"(p, d, s, level, where) {
    assert.ok(LA34[d.inf], `${where}: ${d.inf}`);
    const f = la34(d.inf, d.p);
    if (p.a.kind === "text") { assert.equal(p.a.display, f, where); assert.ok(p.a.accept.includes(deacc(f).toLowerCase()), where); }
    else { expectChoice(p, f, where); p.choices.forEach((c) => { if (c !== f) assert.notEqual(deacc(c), deacc(f), where); }); }
    if (level === 1) assert.equal(LA34[d.inf][0], 3, where);
  },
};

/* ------------------------------------------------------------------ shape */
function textsOf(p) { return [p.q, ...(p.hints || []), ...(p.steps || []), ...(p.choices || []), ...(p.a.display !== undefined ? [String(p.a.display)] : [])]; }
function checkShape(p, s, level) {
  const where = `${s.id} L${level}`;
  assert.ok(["choice", "multi", "order", "num", "text"].includes(p.a.kind), where);
  assert.ok(Array.isArray(p.hints) && p.hints.length >= 2 && p.hints.length <= 3, where);
  assert.ok(Array.isArray(p.steps) && p.steps.length >= 1, where);
  assert.ok(p.data && p.data.lang === s.params.lang, where);
  for (const t of textsOf(p)) {
    assert.equal(typeof t, "string", where);
    assert.ok(t.trim().length > 0, `${where}: empty text`);
    assert.ok(!/NaN|undefined|\[object|null/.test(t), `${where}: bad text «${t}»`);
    assert.ok(!t.includes("$"), `${where}: stray $`);
    for (const m of t.matchAll(SAY_RE)) { assert.equal(m[1], TAG[s.params.lang], `${where}: say tag ${m[1]}`); assert.ok(m[2].trim() && !/[⁦-⁩]/.test(m[2]), `${where}: say text`); }
    assert.equal((t.match(/\[\[say:/g) || []).length, [...t.matchAll(SAY_RE)].length, `${where}: malformed say tag`);
    if (SCRIPT_LANGS.has(s.params.lang)) checkScript(s.params.lang, t, where);
  }
  if (p.choices) {
    assert.ok(p.choices.length >= 2 && p.choices.length <= (p.a.kind === "order" ? 14 : 6), `${where}: ${p.choices.length} choices`);
    assert.equal(new Set(p.choices).size, p.choices.length, `${where}: duplicate choices ${JSON.stringify(p.choices)}`);
    assert.equal(new Set(p.choices.map(unIso)).size, p.choices.length, `${where}: duplicate choices after removing isolates`);
    p.choices.forEach((c) => assert.ok(!c.includes("[[say"), where));
  }
  if (p.a.kind === "choice") assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, where);
  if (p.a.kind === "order") assert.deepEqual([...p.a.order].sort((a, b) => a - b), p.choices.map((c, i) => i), where);
  if (p.a.kind === "num") assert.ok(Number.isInteger(p.a.value), where);
  // Arabic: every choice and question line that contains Arabic letters is isolated for right-to-left display
  if (s.params.lang === "ar") {
    for (const c of p.choices || []) if (AR_LETTER.test(c)) assert.ok(c.includes(FSI) && c.includes(PDI), `${where}: Arabic choice not isolated «${c}»`);
    for (const ln of p.q.split("\n")) {
      const bare = ln.replace(SAY_RE, "");
      if (AR_LETTER.test(bare)) assert.ok(bare.includes(FSI), `${where}: Arabic question line not isolated «${ln}»`);
    }
  }
  if (/What did you hear\?/.test(p.q)) {
    const m = p.q.match(/^\[\[say:[^|]+\|([^\]]+)\]\]\n\nWhat did you hear\?/);
    assert.ok(m, `${where}: listening layout`);
    assert.ok(!p.q.slice(p.q.indexOf("]]") + 2).includes(m[1]), `${where}: listening question shows the answer`);
  }
}

/* =================================================================== TESTS */
test("new categories, skill counts and grade coverage", () => {
  for (const c of Object.values(CAT)) {
    const n = SKILLS.filter((s) => s.category === c).length;
    assert.ok(n >= 18, `${c} has ${n} skills`);
    const grades = new Set(SKILLS.filter((s) => s.category === c).map((s) => s.grade));
    assert.ok(grades.size >= 14, `${c} covers only ${grades.size} grades`);
  }
  for (const [lang, min] of [["ja", 29], ["zh", 27], ["la", 17]]) assert.ok(SKILLS.filter((s) => s.params.lang === lang).length >= min, lang);
  for (const g of GRADES) {
    const n = SKILLS.filter((s) => s.grade === g.id).length;
    assert.ok(n >= 15, `grade ${g.id} has ${n} language skills`);
  }
  assert.equal(EXTRA_IDS.size, NEW.filter((s) => !NEW_CATS.has(s.category)).length, "every extra id exists");
  for (const s of NEW) assert.ok(GENERATORS[s.gen] && SOLVE[s.gen], `${s.id}: generator/solver ${s.gen}`);
});

test("banks: script blocks, romanisation and hand-checked words", () => {
  for (const [lang, block] of Object.entries(BLOCK)) {
    const L = LANGS[lang];
    assert.equal(L.tag, TAG[lang]);
    assert.ok(L.bank.length >= 100, `${lang} bank ${L.bank.length}`);
    const ws = new Set();
    for (const e of L.bank) {
      assert.ok(pureScript(lang, e.w), `${lang} ${e.id}: «${e.w}» is not pure ${lang} script`);
      e.alts.forEach((a) => assert.ok(pureScript(lang, a), `${lang} ${e.id} alt`));
      assert.ok(e.rom && /^[\x20-\x7eÀ-ɏḀ-ỿʰ-˿]+$/.test(e.rom), `${lang} ${e.id}: romanisation «${e.rom}»`);
      assert.ok(!ws.has(e.w), `${lang}: duplicate word ${e.w}`); ws.add(e.w);
      if (lang === "ru") assert.equal(e.rom, ruTr(e.w), `ru ${e.id}`);
      if (lang === "hi") assert.equal(e.w, e.w.normalize("NFC"), `hi ${e.id} NFC`);
      if (lang === "ko" && !/\s|\?/.test(e.w) && e.w.length === 1 && jamo(e.w).T in RR_T) assert.equal(e.rom, rrSyl(e.w), `ko ${e.id}: RR of a one-syllable word`);
    }
    for (const [id, w] of Object.entries(SPOT[lang])) assert.equal(bank(lang, id).w, w.normalize("NFC"), `${lang} ${id}`);
    void block;
  }
  // Glosses are unique inside each language (no two words share one meaning).
  for (const lang of Object.keys(BLOCK)) { const ens = LANGS[lang].bank.map((e) => e.en); assert.equal(new Set(ens).size, ens.length, `${lang}: duplicate gloss`); }
});

test("chart items are correct and unambiguous", () => {
  for (const [lang, L] of Object.entries(LANGS)) for (const [name, T] of Object.entries(L.tables || {})) {
    const chk = CHART[`${lang}:${name}`];
    assert.ok(chk, `no independent checker for chart ${lang}:${name}`);
    T.items.forEach((it, i) => { try { chk(it, i); } catch (e) { throw new Error(`${lang}:${name} item ${i} ${JSON.stringify(it)}: ${e.message}`); } });
    const modes = new Set((T.modes || []).flat());
    for (const [col, ms] of [[0, ["r2s", "m2s", "s2r", "s2m", "listen", "listen2r"]], [1, ["s2r", "r2s", "listen2r"]], [2, ["s2m", "m2s", "listen"]]]) {
      if (!ms.some((m) => modes.has(m))) continue;
      const vals = T.items.map((x) => x[col]);
      assert.ok(vals.every((v) => v), `${lang}:${name} column ${col} has empty values`);
      assert.equal(new Set(vals).size, vals.length, `${lang}:${name} column ${col} has duplicates`);
    }
    if (SCRIPT_LANGS.has(lang)) T.items.forEach((it) => assert.ok(pureScript(lang, it[0]) || /^[\d٠-٩०-९]+$/.test(it[0]) || /^[Ѐ-ӿ] [Ѐ-ӿ]$/.test(it[0]), `${lang}:${name} «${it[0]}»`));
    if ((modes.has("listen") || modes.has("listen2r"))) assert.ok(T.say, `${lang}:${name} listens without speech`);
  }
});

test("independent rule code agrees with hand-checked examples", () => {
  assert.equal(koNum(34), "삼십사"); assert.equal(koNum(16), "십육"); assert.equal(rrSyl("십"), "sip"); assert.equal(rrSyl("육"), "yuk"); assert.equal(rrSyl("라"), "ra");
  assert.equal(koPolite("마시다"), "마셔요"); assert.equal(koPolite("보다"), "봐요"); assert.equal(koPolite("먹다"), "먹어요"); assert.equal(koPolite("공부하다"), "공부해요");
  assert.deepEqual(koParticle("저___ 학생이에요."), ["는", "가", "를"]); assert.deepEqual(koParticle("저는 빵___ 먹어요."), ["은", "이", "을"]);
  assert.equal(arNum(21), "واحد وعشرون"); assert.equal(arNum(15), "خمسة عشر"); assert.equal(arThis("سيارة"), "هذه"); assert.equal(arThis("كتاب"), "هذا");
  assert.equal(ruNum(47), "сорок семь"); assert.equal(ruTr("щука"), "shchuka"); assert.equal(ruConj("говорить", 5), "говорят"); assert.equal(ruConj("читать", 1), "читаешь"); assert.equal(ruMy("окно"), "моё");
  assert.equal(hiBe("मैं ठीक ___।"), "हूँ"); assert.equal(romanValue("MCMXC"), 1990); assert.equal(la3("homō", 1, "pl"), "hominum"); assert.equal(la34("audīre", 5), "audiunt"); assert.equal(la34("capere", 0), "capiō");
});

test("every new skill x level x seed: shape + independent re-derivation", () => {
  for (const s of NEW) {
    const solver = SOLVE[s.gen];
    for (const level of LEVELS) {
      const seen = new Set();
      for (let seed = 1; seed <= SEEDS; seed++) {
        const p = GENERATORS[s.gen].gen(makeRng(`${s.id}:${level}:${seed}`), level, s.params);
        checkShape(p, s, level);
        seen.add(p.q + "|" + (p.choices || []).join("|"));
        solver(p, p.data, s, level, `${s.id} L${level} seed ${seed}: ${unIso(p.q).slice(0, 70).replace(/\n/g, " ")}`);
      }
      assert.ok(seen.size >= 3, `${s.id} L${level}: only ${seen.size} distinct problems`);
    }
  }
});

test("lessons: 2+ paragraphs, clean markup, right speech tags", () => {
  for (const s of NEW) {
    const g = GENERATORS[s.gen];
    const lesson = typeof g.lesson === "function" ? g.lesson(s.params) : g.lesson;
    assert.equal(typeof lesson, "string", s.id);
    assert.ok(!/NaN|undefined|\$/.test(lesson), s.id);
    for (const m of lesson.matchAll(SAY_RE)) assert.equal(m[1], TAG[s.params.lang], s.id);
    const paras = lesson.split(/\n\s*\n/).filter((x) => x.trim() && !/^# /.test(x.trim()));
    assert.ok(paras.length >= 2, `${s.id}: lesson has ${paras.length} paragraphs`);
    if (SCRIPT_LANGS.has(s.params.lang)) checkScript(s.params.lang, lesson, s.id + " lesson");
  }
});

test("level changes the difficulty; generators are deterministic", () => {
  const sig = (s, level) => {
    const out = new Set();
    for (let i = 0; i < 40; i++) {
      const p = GENERATORS[s.gen].gen(makeRng("sig" + i), level, s.params);
      out.add(`${p.a.kind}${p.choices ? p.choices.length : ""}|${p.data.mode || ""}|${p.q.replace(/\*\*[^*]*\*\*|\[\[[^\]]*\]\]|\d+/g, "#").slice(0, 25)}`);
    }
    return [...out].sort().join("/");
  };
  for (const s of NEW) {
    assert.notEqual(sig(s, 1), sig(s, 5), `${s.id}: level 1 and 5 look identical`);
    for (const level of [1, 3, 5]) assert.deepEqual(GENERATORS[s.gen].gen(makeRng("det" + s.id), level, s.params), GENERATORS[s.gen].gen(makeRng("det" + s.id), level, s.params), s.id);
  }
  const avg = (id, level) => { const s = SKILLS.find((x) => x.id === id); let t = 0; for (let i = 0; i < 80; i++) t += GENERATORS[s.gen].gen(makeRng("n" + i), level, s.params).data.n; return t / 80; };
  for (const id of ["lang-ko-g4-sino100", "lang-ar-g4-numbers100", "lang-ru-g4-numbers100"]) assert.ok(avg(id, 5) > avg(id, 1) + 20, id);
});

test("engine check() accepts canonical answers", async () => {
  let mod;
  try { mod = await import("../engine/check.js"); } catch { return; }
  if (!mod || typeof mod.check !== "function" || typeof mod.answerToInput !== "function") return;
  for (const s of NEW) for (const level of [1, 3, 5]) {
    const p = GENERATORS[s.gen].gen(makeRng("chk" + s.id + level), level, s.params);
    const res = mod.check(mod.answerToInput(p.a), p.a);
    assert.ok(res && res.ok, `${s.id} L${level}: check failed for ${JSON.stringify(p.a)}`);
  }
});
