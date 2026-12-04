// FreeArithmetic Languages: Arabic (Modern Standard Arabic, ar-SA voice). Arabic script without
// vowel marks (as in everyday print), with a romanisation in brackets: long vowels ā ī ū, ʿ for
// ʿayn, ʾ for hamza, a dot under emphatic letters (ḥ ṣ ḍ ṭ ẓ), th / dh / kh / gh / sh for single letters.
// All Arabic text is wrapped in Unicode isolates (ISO) so it reads right-to-left inside English lines.
import { parseBank } from "./common.js";
import { makeLang, ISO } from "./scriptkit.js";

const TAG = "ar-SA";
const BANK = parseBank(`
red=أحمر/aḥmar
blue=أزرق/azraq
green=أخضر/akhḍar
yellow=أصفر/aṣfar
black=أسود/aswad
white=أبيض/abyaḍ
orange=برتقالي/burtuqālī
purple=بنفسجي/banafsajī
brown=بني/bunnī
pink=وردي/wardī
gray=رمادي/ramādī
dog=كلب/kalb
cat=قطة/qiṭṭa
bird=طائر/ṭāʾir
fish=سمكة/samaka
horse=حصان/ḥiṣān
cow=بقرة/baqara
duck=بطة/baṭṭa
rabbit=أرنب/arnab
mouse=فأر/faʾr
lion=أسد/asad
elephant=فيل/fīl
bear=دب/dubb
frog=ضفدع/ḍifdaʿ
monkey=قرد/qird
snake=ثعبان/thuʿbān
sheep=خروف/kharūf
chicken=دجاجة/dajāja
tiger=نمر/namir
mother=أم/umm
father=أب/ab
brother=أخ/akh
sister=أخت/ukht
grandmother=جدة/jadda
grandfather=جد/jadd
family=عائلة/ʿāʾila
son=ابن/ibn
daughter=ابنة/ibna
eye=عين/ʿayn
ear=أذن/udhun
nose=أنف/anf
mouth=فم/fam
hand=يد/yad
foot=قدم/qadam
head=رأس/raʾs
face=وجه/wajh
hello=مرحبا/marḥaban
goodbye=مع السلامة/maʿa as-salāma
goodmorning=صباح الخير/ṣabāḥ al-khayr
goodafternoon=مساء الخير/masāʾ al-khayr @good evening
goodnight=تصبح على خير/tuṣbiḥ ʿalā khayr
please=من فضلك/min faḍlak
thanks=شكرا/shukran
welcome=عفوا/ʿafwan
yes=نعم/naʿam
no=لا/lā
howareyou=كيف حالك/kayfa ḥāluk @how are you?
myname=اسمي/ismī @my name (is) ...
nicetomeet=تشرفنا/tasharrafnā
book=كتاب/kitāb
pencil=قلم رصاص/qalam raṣāṣ
pen=قلم/qalam
notebook=دفتر/daftar
chair=كرسي/kursī
door=باب/bāb
paper=ورقة/waraqa @paper (a sheet of paper)
backpack=حقيبة/ḥaqība @bag
ruler=مسطرة/misṭara
computer=حاسوب/ḥāsūb
school=مدرسة/madrasa
table=طاولة/ṭāwila
window=نافذة/nāfidha
apple=تفاحة/tuffāḥa
banana=موزة/mawza
bread=خبز/khubz
milk=حليب/ḥalīb
water=ماء/māʾ
egg=بيضة/bayḍa
cheese=جبن/jubn
orange_f=برتقالة/burtuqāla
strawberry=فراولة/farāwla
grape=عنب/ʿinab @grapes
tomato=طماطم/ṭamāṭim
carrot=جزر/jazar @carrots
meat=لحم/laḥm
rice=أرز/aruzz
soup=حساء/ḥasāʾ
cake=كعكة/kaʿka
juice=عصير/ʿaṣīr
coffee=قهوة/qahwa
monday=الاثنين/al-ithnayn
tuesday=الثلاثاء/ath-thulāthāʾ
wednesday=الأربعاء/al-arbiʿāʾ
thursday=الخميس/al-khamīs
friday=الجمعة/al-jumʿa
saturday=السبت/as-sabt
sunday=الأحد/al-aḥad
hot=الجو حار/al-jaww ḥārr
cold=الجو بارد/al-jaww bārid
shirt=قميص/qamīṣ
dress=فستان/fustān
shoe=حذاء/ḥidhāʾ
sock=جورب/jawrab
hat=قبعة/qubbaʿa
coat=معطف/miʿṭaf
house=بيت/bayt
bed=سرير/sarīr
kitchen=مطبخ/maṭbakh
bathroom=حمام/ḥammām
garden=حديقة/ḥadīqa
room=غرفة/ghurfa
city=مدينة/madīna
beach=شاطئ/shāṭiʾ
hospital=مستشفى/mustashfā
restaurant=مطعم/maṭʿam
library=مكتبة/maktaba
street=شارع/shāriʿ
airport=مطار/maṭār
sun=شمس/shams
moon=قمر/qamar
star=نجمة/najma
tree=شجرة/shajara
flower=زهرة/zahra
sea=بحر/baḥr
mountain=جبل/jabal
river=نهر/nahr
sky=سماء/samāʾ
car=سيارة/sayyāra
bus=حافلة/ḥāfila
train=قطار/qiṭār
plane=طائرة/ṭāʾira
bicycle=دراجة/darrāja
boat=قارب/qārib
boy=ولد/walad
girl=بنت/bint
man=رجل/rajul
woman=امرأة/imraʾa
today=اليوم/al-yawm
tomorrow=غدا/ghadan
yesterday=أمس/ams
now=الآن/al-ān
always=دائما/dāʾiman
what=ماذا/mādhā
who=من/man
where=أين/ayna
when=متى/matā
why=لماذا/limādhā
how=كيف/kayfa
howmany=كم/kam
`, "zh");

/* --------------------------------------------------------------- numbers */
// Counting forms (as used when counting 1, 2, 3 ... with no noun).
export const AR_ONES = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة"];
export const AR_ONES_R = ["", "wāḥid", "ithnān", "thalātha", "arbaʿa", "khamsa", "sitta", "sabʿa", "thamāniya", "tisʿa"];
export const AR_TENS = { 2: ["عشرون", "ʿishrūn"], 3: ["ثلاثون", "thalāthūn"], 4: ["أربعون", "arbaʿūn"], 5: ["خمسون", "khamsūn"], 6: ["ستون", "sittūn"], 7: ["سبعون", "sabʿūn"], 8: ["ثمانون", "thamānūn"], 9: ["تسعون", "tisʿūn"] };
export function arWord(n) {
  if (n === 100) return ["مئة", "miʾa"];
  if (n === 10) return ["عشرة", "ʿashara"];
  if (n === 11) return ["أحد عشر", "aḥada ʿashar"];
  if (n === 12) return ["اثنا عشر", "ithnā ʿashar"];
  if (n < 10) return [AR_ONES[n], AR_ONES_R[n]];
  if (n < 20) return [`${AR_ONES[n - 10]} عشر`, `${AR_ONES_R[n - 10]}ta ʿashar`];
  const [t, tr] = AR_TENS[Math.floor(n / 10)], u = n % 10;
  return u ? [`${AR_ONES[u]} و${t}`, `${AR_ONES_R[u]} wa-${tr}`] : [t, tr];
}
const EAST = (n) => String(n).replace(/[0-9]/g, (d) => String.fromCharCode(0x660 + +d));

/* ------------------------------------------------------------- tables */
const LETTER_LESSON = (part) => `# The Arabic alphabet${part ? ` (${part})` : ""}\n\nArabic has **28 letters** and is written from **right to left**. Most letters join to the letter after them, so each letter has slightly different shapes at the start, in the middle and at the end of a word. Here you see each letter on its own.\n\nMany letters share a basic shape and differ only in their **dots**: ب (b) has one dot below, ت (t) two dots above, ث (th) three dots above. ج ح خ (j, ḥ, kh) and د ذ (d, dh) work the same way.\n\nIn the romanisation, a dot under a letter (ḥ ṣ ḍ ṭ ẓ) marks a heavier sound made further back in the throat or with the tongue spread. **ʿ** is the letter ʿayn, a sound squeezed in the throat that English doesn't have.\n\nThe letters و (w) and ي (y) also write the long vowels ū and ī, and ا (alif) writes the long vowel ā. Short vowels are usually not written at all.`;
const TABLES = {
  letters1: {
    unit: "letter", say: false,
    hint: "Look closely at the dots: how many, and are they above or below?",
    lesson: LETTER_LESSON("ا to ص"),
    items: [["ا", "ā", "alif"], ["ب", "b", "bāʾ"], ["ت", "t", "tāʾ"], ["ث", "th", "thāʾ"], ["ج", "j", "jīm"], ["ح", "ḥ", "ḥāʾ"], ["خ", "kh", "khāʾ"],
      ["د", "d", "dāl"], ["ذ", "dh", "dhāl"], ["ر", "r", "rāʾ"], ["ز", "z", "zāy"], ["س", "s", "sīn"], ["ش", "sh", "shīn"], ["ص", "ṣ", "ṣād"]],
    modes: ["s2r", "s2r", ["s2m", "r2s"], ["r2s", "m2s"], ["m2s", "r2s", "s2m"]],
    q: {
      s2r: (it) => `Which sound does this letter stand for?\n\n**${ISO(it[0])}**`,
      r2s: (it) => `Which letter stands for the sound **${it[1]}**?`,
      s2m: (it) => `What is the name of this letter?\n\n**${ISO(it[0])}**`,
      m2s: (it) => `Which letter is called **${it[2]}**?`,
    },
    stepOf: (it) => `**${ISO(it[0])}** is called **${it[2]}** and stands for the sound **${it[1]}**.`,
  },
  letters2: {
    unit: "letter", say: false,
    hint: "Look closely at the dots: how many, and are they above or below?",
    lesson: LETTER_LESSON("ض to ي"),
    items: [["ض", "ḍ", "ḍād"], ["ط", "ṭ", "ṭāʾ"], ["ظ", "ẓ", "ẓāʾ"], ["ع", "ʿ", "ʿayn"], ["غ", "gh", "ghayn"], ["ف", "f", "fāʾ"], ["ق", "q", "qāf"],
      ["ك", "k", "kāf"], ["ل", "l", "lām"], ["م", "m", "mīm"], ["ن", "n", "nūn"], ["ه", "h", "hāʾ"], ["و", "w", "wāw"], ["ي", "y", "yāʾ"]],
    modes: ["s2r", "s2r", ["s2m", "r2s"], ["r2s", "m2s"], ["m2s", "r2s", "s2m"]],
  },
  digits: {
    unit: "number", say: false,
    hint: "٠ ١ ٢ ٣ ٤ ٥ ٦ ٧ ٨ ٩ are 0 1 2 3 4 5 6 7 8 9. Numbers are read left to right, just like 0-9.",
    lesson: `# Eastern Arabic numerals\n\nThe digits 0-9 that English uses are called *Arabic numerals*, because Europe learned them from Arabic books (which took them from India). Many Arab countries today also use another set, the **Eastern Arabic numerals**: ٠ ١ ٢ ٣ ٤ ٥ ٦ ٧ ٨ ٩ (0 to 9).\n\nA surprise: although Arabic words are written right to left, **numbers are written with the biggest place value on the left**, exactly like 0-9. So ٢٥ = 25 and ١٠٠ = 100.\n\nTips: ٠ (0) is a small dot, ٥ (5) looks like a little circle, and ٧ (7) and ٨ (8) look like a V and an upside-down V.`,
    items: [...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 25, 37, 48, 50, 63, 74, 89, 96, 100].map((n) => [EAST(n), String(n)])],
    modes: ["s2r", "s2r", "r2s", ["s2r", "r2s"], "r2s"],
    q: {
      s2r: (it) => `Which number is this?\n\n**${it[0]}**`,
      r2s: (it) => `How is **${it[1]}** written in Eastern Arabic numerals?`,
    },
    stepOf: (it) => `**${it[0]}** = ${it[1]}: read the digits from left to right.`,
  },
  pronouns: {
    unit: "word", say: true,
    hint: "أنا I · هو he · هي she · نحن we · هم they · هذا this (masc.) · هذه this (fem.) · هؤلاء these",
    lesson: `# Pronouns and 'this'\n\nArabic sentences in the present often have **no verb 'to be'**: *أنا طالب* (anā ṭālib) = I (am a) student.\n\nThe basic pronouns: **أنا** (anā) I, **هو** (huwa) he, **هي** (hiya) she, **نحن** (naḥnu) we, **هم** (hum) they.\n\n*This* depends on gender: **هذا** (hādhā) for masculine nouns, **هذه** (hādhihi) for feminine nouns; **هؤلاء** (hāʾulāʾ) means *these* for people. Nouns ending in **ة** are usually feminine: هذه سيارة (this is a car), but هذا كتاب (this is a book).`,
    items: [["أنا", "anā", "I"], ["هو", "huwa", "he"], ["هي", "hiya", "she"], ["نحن", "naḥnu", "we"], ["هم", "hum", "they"],
      ["هذا", "hādhā", "this (masculine)"], ["هذه", "hādhihi", "this (feminine)"], ["هؤلاء", "hāʾulāʾ", "these (people)"]],
    modes: ["s2m", "s2m", "m2s", ["s2m", "m2s"], ["listen", "m2s"]],
  },
};

TABLES.letters2.q = TABLES.letters1.q;
TABLES.letters2.stepOf = TABLES.letters1.stepOf;

/* --------------------------------------------------------- text banks */
const C = (s, a, w, en, why) => [ISO(s), ISO(a), w.map(ISO), en, why];
const CLOZE = {
  demonstratives: {
    prompt: "Choose the word for *this* that fits the noun.",
    hint: "هذا for masculine nouns, هذه for feminine nouns (most end in ة).",
    hint2: "Does the noun end in ة, or does it name a girl or woman? Then it is feminine.",
    type: false,
    lesson: `# This: هذا or هذه?\n\nEvery Arabic noun is **masculine** or **feminine**. Most feminine nouns end in **ة** (tāʾ marbūṭa): سيارة (car), مدرسة (school), طاولة (table). Words for girls and women are feminine too, even without ة: بنت (girl), أم (mother).\n\nUse **هذا** (hādhā) with masculine nouns and **هذه** (hādhihi) with feminine nouns: هذا كتاب (this is a book), هذه سيارة (this is a car).\n\nThere is no word for *is* and no word for *a*: هذا قلم = this (is a) pen.`,
    items: [
      C("___ كتاب.", "هذا", ["هذه", "هؤلاء"], "This is a book.", "كتاب (book) is masculine, so we use **هذا** (hādhā)."),
      C("___ سيارة.", "هذه", ["هذا", "هؤلاء"], "This is a car.", "سيارة ends in ة, so it is feminine: **هذه** (hādhihi)."),
      C("___ قلم.", "هذا", ["هذه", "هؤلاء"], "This is a pen.", "قلم (pen) is masculine: **هذا**."),
      C("___ مدرسة.", "هذه", ["هذا", "هؤلاء"], "This is a school.", "مدرسة ends in ة: feminine, **هذه**."),
      C("___ بيت.", "هذا", ["هذه", "هؤلاء"], "This is a house.", "بيت (house) is masculine: **هذا**."),
      C("___ طاولة.", "هذه", ["هذا", "هؤلاء"], "This is a table.", "طاولة ends in ة: feminine, **هذه**."),
      C("___ ولد.", "هذا", ["هذه", "هؤلاء"], "This is a boy.", "ولد (boy) is masculine: **هذا**."),
      C("___ بنت.", "هذه", ["هذا", "هؤلاء"], "This is a girl.", "بنت (girl) is feminine by meaning, even without ة: **هذه**."),
      C("___ قطة.", "هذه", ["هذا", "هؤلاء"], "This is a cat.", "قطة ends in ة: feminine, **هذه**."),
      C("___ كلب.", "هذا", ["هذه", "هؤلاء"], "This is a dog.", "كلب (dog) is masculine: **هذا**."),
      C("___ شجرة.", "هذه", ["هذا", "هؤلاء"], "This is a tree.", "شجرة ends in ة: feminine, **هذه**."),
      C("___ باب.", "هذا", ["هذه", "هؤلاء"], "This is a door.", "باب (door) is masculine: **هذا**."),
    ],
  },
};
const R = (title, lines, qs) => ({ title: ISO(title), text: lines.map(ISO), qs });
const READINGS = {
  passage: [
    R("عائلتي", ["اسمي أحمد.", "أنا من مصر.", "عندي أخت واحدة وأخ واحد.", "أبي طبيب وأمي معلمة."],
      [["Where is Ahmad from?", "Egypt", ["Morocco", "Jordan", "Lebanon"], "أنا من مصر = I am from Egypt."],
        ["How many brothers and sisters does Ahmad have?", "Two: one sister and one brother", ["One sister only", "Three brothers", "None"], "عندي أخت واحدة وأخ واحد = I have one sister and one brother."],
        ["What is Ahmad's father's job?", "Doctor", ["Teacher", "Driver", "Farmer"], "أبي طبيب = my father is a doctor."],
        ["What is Ahmad's mother's job?", "Teacher", ["Doctor", "Engineer", "Cook"], "أمي معلمة = my mother is a teacher."]]),
    R("في السوق", ["ذهبت سارة إلى السوق.", "اشترت خبزا وتفاحا وحليبا.", "ثم رجعت إلى البيت."],
      [["Where did Sara go?", "To the market", ["To school", "To the beach", "To the hospital"], "إلى السوق = to the market."],
        ["What did Sara buy?", "Bread, apples and milk", ["Rice, fish and tea", "Cheese and eggs", "Coffee and cake"], "خبزا وتفاحا وحليبا = bread, apples and milk."],
        ["Where did she go afterwards?", "Home", ["To the library", "To a restaurant", "To the airport"], "رجعت إلى البيت = she went back home."]]),
    R("مدرستي", ["مدرستي كبيرة.", "في مدرستي مكتبة وحديقة.", "أحب درس الرياضيات.", "صديقي اسمه علي."],
      [["What is the writer's school like?", "Big", ["Small", "Very old", "Closed"], "مدرستي كبيرة = my school is big."],
        ["What does the school have?", "A library and a garden", ["A swimming pool and a gym", "A cinema", "A zoo"], "مكتبة وحديقة = a library and a garden."],
        ["Which lesson does the writer like?", "Maths", ["Science", "Art", "History"], "أحب درس الرياضيات = I like the maths lesson."],
        ["What is the writer's friend called?", "Ali", ["Ahmad", "Omar", "Sami"], "صديقي اسمه علي = my friend, his name is Ali."]]),
  ],
};
const T = (t, en, wt, we, why) => [ISO(t), en, wt.map(ISO), we, why];
const TRANS = [
  T("أنا طالب.", "I am a student.", ["أنا معلم.", "هو طالب."], ["I am a teacher.", "He is a student."], "أنا = I; طالب = student. Arabic needs no word for *am* in the present."),
  T("اسمي سارة.", "My name is Sara.", ["اسمها سارة.", "اسمك سارة."], ["Her name is Sara.", "Your name is Sara."], "اسم (name) + ي (my) = اسمي, my name."),
  T("هذا كتاب.", "This is a book.", ["هذه سيارة.", "هذا قلم."], ["This is a pen.", "These are books."], "هذا = this (masculine); كتاب = book."),
  T("البيت كبير.", "The house is big.", ["البيت صغير.", "بيت كبير."], ["The house is small.", "A big house."], "The noun has ال (the) but the adjective doesn't, so it is a sentence: the house (is) big."),
  T("أين المدرسة؟", "Where is the school?", ["متى المدرسة؟", "ما المدرسة؟"], ["When is school?", "What is the school?"], "أين = where; ؟ is the Arabic question mark."),
  T("أنا من مصر.", "I am from Egypt.", ["هو من مصر.", "أنا في مصر."], ["He is from Egypt.", "I am in Egypt."], "من here means *from*; في means *in*."),
  T("عندي أخ.", "I have a brother.", ["عندي أخت.", "عندك أخ."], ["I have a sister.", "You have a brother."], "عند + ي = I have (literally *at me*)."),
  T("القطة صغيرة.", "The cat is small.", ["القطة كبيرة.", "قطة صغيرة."], ["The cat is big.", "A small cat."], "صغيرة ends in ة because قطة (cat) is feminine."),
];
const F = (q, a, w, expl) => [q, a, w, expl];
const FACTS = {
  culture: { hint: "Think about everyday life in the Arab world.",
    lesson: `# Arabic language and culture\n\nArabic is an official language in **more than 20 countries**, from Morocco to Iraq, and is spoken by hundreds of millions of people.\n\n**Modern Standard Arabic** (MSA) is used in books, newspapers, the news and formal speeches, and is the same everywhere. At home and in the street, people speak local **dialects** such as Egyptian, Levantine or Gulf Arabic, which differ quite a lot from each other.\n\nEveryday phrases often mention God: *in shāʾ allāh* (if God wills) when talking about the future, and *al-ḥamdu lillāh* (praise be to God) when saying you are well. A common greeting is *as-salāmu ʿalaykum* (peace be upon you).`,
    items: [
      F(`How do you reply to ${ISO("السلام عليكم")} (as-salāmu ʿalaykum)?`, ISO("وعليكم السلام"), [ISO("صباح الخير"), ISO("شكرا"), ISO("مع السلامة")], "The reply is wa-ʿalaykum as-salām: and upon you be peace."),
      F("What is Modern Standard Arabic mostly used for?", "Books, the news and formal speeches", ["Only songs", "Only in one village", "Only for numbers"], "MSA is the shared formal language of the Arab world."),
      F("Besides MSA, what do Arabic speakers use in daily conversation?", "Local dialects (e.g. Egyptian, Levantine, Gulf)", ["Latin", "Only sign language", "Only English"], "Dialects are used at home and with friends."),
      F("About how many countries have Arabic as an official language?", "More than 20", ["Exactly 3", "About 7", "Over 100"], "The Arab League alone has 22 members."),
      F("What is the capital of Egypt?", "Cairo", ["Alexandria", "Luxor", "Giza"], "Cairo (القاهرة, al-qāhira) is the largest city in the Arab world."),
      F("In many Arab countries, which day is part of the weekend?", "Friday", ["Monday", "Wednesday", "Tuesday"], "Friday (الجمعة) is the day of the main weekly prayer."),
      F("What does «in shāʾ allāh» mean?", "If God wills", ["Thank God", "Good morning", "Excuse me"], "People say it when talking about plans for the future."),
      F("What does «al-ḥamdu lillāh» mean?", "Praise be to God", ["If God wills", "Welcome", "Goodbye"], "It is a common answer to *how are you?*"),
      F("What is Ramadan?", "The month of fasting in the Islamic calendar", ["A spring flower festival", "A national sports day", "A type of bread"], "During Ramadan, many Muslims fast from dawn to sunset."),
    ] },
  script: { hint: "Think about direction, joining letters and vowels.",
    lesson: `# How Arabic writing works\n\nArabic is written and read from **right to left**. Its alphabet has **28 letters**, all consonants or long vowels.\n\nArabic is always joined up: most letters connect to the next letter, and each letter changes shape a little depending on whether it is at the start, in the middle or at the end of a word. Six letters (ا د ذ ر ز و) never join to the letter after them.\n\nShort vowels are normally **not written**. They appear as small marks above or below the letters only in the Quran, in poetry and in books for children and learners. A small mark called **shadda** doubles a consonant.`,
    items: [
      F("In which direction is Arabic written?", "From right to left", ["From left to right", "Only from top to bottom", "From bottom to top"], "Books open from what English readers think of as the back."),
      F("How many letters are in the Arabic alphabet?", "28", ["22", "26", "33"], "There are 28 letters."),
      F("What usually happens to Arabic letters inside a word?", "They join to the letters next to them", ["They are always written separately", "They are written as capitals", "They are written vertically"], "Arabic is a joined (cursive) script, even in print."),
      F("Why can one Arabic letter look different in different words?", "Its shape changes with its position in the word", ["Because of capital letters", "Because of the font size only", "Because vowels are always written inside it"], "Letters have start, middle, end and stand-alone forms."),
      F("Which of these letters never joins to the letter after it?", ISO("و"), [ISO("ب"), ISO("س"), ISO("م")], "و is one of the six letters (ا د ذ ر ز و) that don't join forwards."),
      F("Are short vowels usually written in everyday Arabic texts?", "No, readers supply them from context", ["Yes, always", "Only in names", "Only at the end of a sentence"], "Vowel marks appear in the Quran, poetry and learners' books."),
      F(`What is the ending ${ISO("ة")} called?`, "tāʾ marbūṭa (it often marks feminine nouns)", ["alif", "hamza", "shadda"], "سيارة, مدرسة and طاولة all end in tāʾ marbūṭa."),
      F("Besides 0-9, which digits do many Arab countries use?", `Eastern Arabic numerals (${ISO("٠١٢٣")})`, ["Roman numerals", "Chinese numerals", "Devanagari numerals"], "٠ ١ ٢ ٣ ٤ ٥ ٦ ٧ ٨ ٩ are the Eastern Arabic digits."),
      F("What does the small mark called shadda do?", "It doubles a consonant", ["It marks a question", "It shows a capital letter", "It ends a sentence"], "With shadda, قطة is read qiṭṭa, with a double t."),
    ] },
  sunmoon: { hint: "After ال, a sun letter is doubled and the l is silent; a moon letter keeps the l.",
    lesson: `# Sun letters and moon letters\n\nThe word for *the* in Arabic is **ال** (al-), written joined to the front of the noun: كتاب (kitāb, book) → الكتاب (al-kitāb, the book).\n\nBefore 14 letters, called **sun letters**, the l is not pronounced and the next letter is doubled instead: الشمس is said **ash-shams** (the sun). The sun letters are ت ث د ذ ر ز س ش ص ض ط ظ ل ن, all made with the tongue near the front teeth.\n\nBefore the other 14, the **moon letters**, the l is pronounced: القمر is said **al-qamar** (the moon). The two words *sun* and *moon* gave the groups their names.`,
    items: [
      F(`How is ${ISO("الشمس")} (the sun) pronounced?`, "ash-shams", ["al-hams", "an-shams", "aq-shams"], "ش is a sun letter: the l disappears and the sh is doubled."),
      F(`How is ${ISO("القمر")} (the moon) pronounced?`, "al-qamar", ["aq-qamar", "am-qamar", "ash-qamar"], "ق is a moon letter: the l is pronounced."),
      F(`How is ${ISO("السيارة")} (the car) pronounced?`, "as-sayyāra", ["al-sayyāra", "ash-sayyāra", "an-sayyāra"], "س is a sun letter."),
      F(`How is ${ISO("الكتاب")} (the book) pronounced?`, "al-kitāb", ["ak-kitāb", "as-kitāb", "at-kitāb"], "ك is a moon letter."),
      F(`How is ${ISO("النهر")} (the river) pronounced?`, "an-nahr", ["al-nahr", "am-nahr", "ar-nahr"], "ن is a sun letter."),
      F(`How is ${ISO("الباب")} (the door) pronounced?`, "al-bāb", ["ab-bāb", "an-bāb", "as-bāb"], "ب is a moon letter."),
      F(`How is ${ISO("الرجل")} (the man) pronounced?`, "ar-rajul", ["al-rajul", "an-rajul", "ad-rajul"], "ر is a sun letter."),
      F(`How is ${ISO("البيت")} (the house) pronounced?`, "al-bayt", ["ab-bayt", "at-bayt", "ar-bayt"], "ب is a moon letter."),
      F(`How is ${ISO("التفاحة")} (the apple) pronounced?`, "at-tuffāḥa", ["al-tuffāḥa", "an-tuffāḥa", "as-tuffāḥa"], "ت is a sun letter."),
      F("Which of these is a sun letter?", ISO("ش"), [ISO("ب"), ISO("ق"), ISO("ك")], "ش is in the sun group; ب, ق and ك are moon letters."),
      F("Which of these is a moon letter?", ISO("ق"), [ISO("ت"), ISO("ن"), ISO("ر")], "ق is a moon letter; ت, ن and ر are sun letters."),
    ] },
  loanwords: { hint: "Say the Arabic word aloud and listen for an English word inside it.",
    lesson: `# English words from Arabic\n\nDuring the Middle Ages, scholars in Baghdad, Cairo and Córdoba wrote books on mathematics, astronomy, medicine and chemistry in Arabic. Many were later translated into Latin, and their words travelled into European languages.\n\n*al-jabr* (restoring) gave **algebra**, and the name of the mathematician **al-Khwārizmī** gave **algorithm**. *ṣifr* (empty) gave both **zero** and **cipher**.\n\nTrade brought more words: *qahwa* → **coffee**, *sukkar* → **sugar**, *quṭn* → **cotton**, *laymūn* → **lemon**, *makhāzin* (storehouses) → **magazine**.`,
    items: [
      F("Which English word comes from Arabic «al-jabr»?", "algebra", ["alphabet", "allergy", "jaguar"], "al-jabr appears in the title of al-Khwārizmī's book on equations."),
      F("Which English word comes from Arabic «qahwa»?", "coffee", ["cocoa", "cough", "coffin"], "qahwa travelled through Turkish and Italian to become coffee."),
      F("Which English word comes from Arabic «sukkar»?", "sugar", ["soccer", "saucer", "circle"], "sukkar → Medieval Latin succarum → sugar."),
      F("Which English word comes from Arabic «ṣifr» (empty)?", "zero", ["zebra", "siphon", "safari"], "ṣifr gave both zero and cipher."),
      F("Which English word comes from Arabic «laymūn»?", "lemon", ["lemur", "melon", "salmon"], "laymūn → lemon."),
      F("Which English word comes from Arabic «makhāzin» (storehouses)?", "magazine", ["machine", "magnet", "maximum"], "A magazine was first a storehouse, then a 'storehouse' of articles."),
      F("Which English word comes from Arabic «amīr» (commander)?", "admiral", ["admire", "amuse", "army"], "amīr al-baḥr = commander of the sea."),
      F("The word «algorithm» comes from the name of which Baghdad scholar?", "al-Khwārizmī", ["Ibn Battuta", "Saladin", "Harun al-Rashid"], "His Latinised name, Algoritmi, became algorithm."),
      F("Which English word comes from Arabic «quṭn»?", "cotton", ["coat", "cottage", "button"], "quṭn → cotton."),
      F("The Swahili word «safari» comes from Arabic «safar». What does safar mean?", "journey", ["lion", "desert", "hunting rifle"], "A safari is a journey."),
    ] },
};

export const LANG = makeLang({
  code: "ar", tag: TAG, name: "Arabic", bank: BANK, romName: "simple scholarly romanisation", wrap: ISO,
  tips: [
    "**Direction:** Arabic is written from right to left, and the letters join up. Here each word also has a romanisation in brackets: ā ī ū are long vowels, ʿ is the throat sound ʿayn and ʾ is a glottal stop.",
    "**Vowels:** short vowels are usually not written, so the same letters can be read in more than one way. Learn each word together with its sound.",
    "**Standard Arabic:** this course teaches Modern Standard Arabic, the form used in books and the news. Everyday dialects may use other words.",
  ],
  topicTip: (t) => ({
    family: "**Grammar:** add ي (-ī) for *my*: أم (umm) mother → أمي (ummī) my mother; أب (ab) father → أبي (abī) my father.",
    greetings: "**Culture:** a very common greeting is السلام عليكم (as-salāmu ʿalaykum, peace be upon you); the reply is وعليكم السلام.",
    days: "**Pattern:** most days are numbers: الأحد (Sunday) comes from *one*, الاثنين (Monday) from *two*, الثلاثاء from *three*... The week traditionally starts on Sunday.",
    colors: "**Grammar:** colours change for feminine nouns: أحمر (aḥmar) → حمراء (ḥamrāʾ). Here we practise the masculine forms.",
    food: "**Grammar:** many fruit words ending in ة mean *one* piece: تفاحة (one apple); without ة, تفاح means apples in general.",
  }[t] || ""),
  numWord: arWord,
  numHint: (n) => (n <= 10 ? "واحد، اثنان، ثلاثة، أربعة، خمسة، ستة، سبعة، ثمانية، تسعة، عشرة." : n < 20 ? "11 to 19: ones + عشر (ʿashar), e.g. ثلاثة عشر = 13." : "Say the ones first, then و (and), then the tens: 21 = واحد وعشرون (one and twenty)."),
  numExplain: (n) => (n > 20 && n < 100 && n % 10 ? `Arabic says the ones before the tens: ${n} = ${n % 10} and ${n - (n % 10)}.` : ""),
  numLesson: (max) => `# Numbers in Arabic${max ? ` (to ${max})` : ""}\n\nCounting from 1 to 10: واحد (wāḥid) 1, اثنان (ithnān) 2, ثلاثة (thalātha) 3, أربعة (arbaʿa) 4, خمسة (khamsa) 5, ستة (sitta) 6, سبعة (sabʿa) 7, ثمانية (thamāniya) 8, تسعة (tisʿa) 9, عشرة (ʿashara) 10.\n\n${max > 10 ? "11 and 12 are أحد عشر and اثنا عشر; 13 to 19 add عشر: ثلاثة عشر (13). The tens end in -ūn: عشرون (20), ثلاثون (30), أربعون (40), خمسون (50), ستون (60), سبعون (70), ثمانون (80), تسعون (90), and 100 is مئة (miʾa).\n\nFor 21 to 99, Arabic says the **ones first**, then و (wa, and), then the tens: خمسة وثلاثون = five and thirty = 35.\n\n" : ""}These are the forms used when counting. With nouns, Arabic numbers change their endings in ways you will meet later.`,
  cloze: CLOZE, readings: READINGS, trans: TRANS, facts: FACTS, tables: TABLES,
  readingLesson: `# Reading Arabic\n\nThese short texts have no vowel marks, as in real books. Read right to left and use the words you know to guess the rest.\n\nLook for small words that are joined to others: **و** (and) is written attached to the next word (وأمي = and my mother), and **ي** at the end of a noun means *my* (أبي = my father, مدرستي = my school).\n\nVerbs in the past often end in **-t** for *she*: ذهبت (she went), اشترت (she bought).`,
  translateLesson: `# Translating Arabic\n\nIn the present, Arabic has **no verb 'to be'**: أنا طالب = I (am a) student; البيت كبير = the house (is) big.\n\nThere is no word for *a*; **ال** means *the*. Compare البيت كبير (the house is big, a sentence) with بيت كبير (a big house, just a phrase).\n\nEndings show who owns something: اسمي (my name), اسمك (your name), اسمها (her name). عندي means *I have*.`,
});

/* -------------------------------------------------------------- skills */
const S = (id, name, grade, topic, gen, params, extra = {}) => ({ id: "lang-ar-" + id, name, grade, category: "arabic", topic, gen, params: { lang: "ar", ...params }, ...extra });
export const SKILLS = [
  S("pk-colors", "Colours in Arabic", "prek", "First words", "lang.picture", { topics: ["colors"] }, { keywords: ["ألوان"] }),
  S("pk-animals", "Animals in Arabic", "prek", "First words", "lang.picture", { topics: ["animals"] }, { keywords: ["حيوانات"] }),
  S("k-family", "Family words in Arabic", "k", "First words", "lang.picture", { topics: ["family"] }),
  S("k-food", "Food in Arabic", "k", "First words", "lang.picture", { topics: ["food"] }),
  S("g1-greetings", "Greetings in Arabic", "1", "Greetings", "lang.vocab", { topics: ["greetings"] }, { keywords: ["marhaban", "shukran"] }),
  S("g1-numbers10", "Count to 10 in Arabic", "1", "Numbers", "lang.numbers", { max: 10, pic: true }),
  S("g2-letters1", "Arabic letters ا to ص", "2", "Writing system", "lang.table", { table: "letters1" }, { keywords: ["alphabet", "alif ba"] }),
  S("g3-letters2", "Arabic letters ض to ي", "3", "Writing system", "lang.table", { table: "letters2" }, { keywords: ["alphabet"] }),
  S("g3-digits", "Eastern Arabic numerals", "3", "Numbers", "lang.table", { table: "digits" }),
  S("g3-body-clothes", "Body and clothes in Arabic", "3", "Vocabulary", "lang.vocab", { topics: ["body", "clothes"] }),
  S("g4-numbers100", "Numbers to 100 in Arabic", "4", "Numbers", "lang.numbers", { max: 100 }),
  S("g4-days-time", "Days and time words in Arabic", "4", "Calendar", "lang.vocab", { topics: ["days", "time"] }),
  S("g5-school-home", "School, home and town in Arabic", "5", "Vocabulary", "lang.vocab", { topics: ["classroom", "house", "places"] }),
  S("g5-match", "Match Arabic words to meanings", "5", "Vocabulary review", "lang.match", { topics: ["animals", "food", "nature", "transport", "colors"] }),
  S("g6-nature-travel", "Nature and transport in Arabic", "6", "Vocabulary", "lang.vocab", { topics: ["nature", "transport", "weather"] }),
  S("g6-this", "This: هذا or هذه", "6", "Grammar", "lang.cloze", { bank: "demonstratives" }),
  S("g7-pronouns", "Arabic pronouns and 'this'", "7", "Grammar", "lang.table", { table: "pronouns" }),
  S("g7-people-questions", "People and question words in Arabic", "7", "Vocabulary", "lang.vocab", { topics: ["people", "questions"] }),
  S("g8-sun-moon", "Sun letters and moon letters", "8", "Pronunciation", "lang.facts", { bank: "sunmoon" }),
  S("g9-reading", "Read short Arabic texts", "9", "Reading", "lang.reading", { set: "passage" }),
  S("g10-translate", "Translate Arabic sentences", "10", "Translation", "lang.translate", {}),
  S("g11-culture", "Arabic language and culture", "11", "Culture", "lang.facts", { bank: "culture" }),
  S("g12-script", "How Arabic writing works", "12", "Writing system", "lang.facts", { bank: "script" }),
  S("c-loanwords", "English words from Arabic", "college", "Word origins", "lang.facts", { bank: "loanwords" }),
];
