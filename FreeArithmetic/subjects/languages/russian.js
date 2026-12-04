// FreeArithmetic Languages: Russian (ru-RU). Cyrillic with a letter-by-letter transliteration in
// brackets (е e, ё yo, ж zh, й y, х kh, ц ts, ч ch, ш sh, щ shch, ы y, ь ', ю yu, я ya). The
// transliteration follows the spelling, not every detail of pronunciation. Stress is not marked.
import { parseBank } from "./common.js";
import { makeLang } from "./scriptkit.js";

const TAG = "ru-RU";
const TR = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t",
  у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "y", ь: "'", э: "e", ю: "yu", я: "ya" };
export function translit(s) {
  return [...String(s)].map((c) => { const l = c.toLowerCase(); if (!(l in TR)) return c; const t = TR[l]; return c !== l && t ? t[0].toUpperCase() + t.slice(1) : t; }).join("");
}
// cyrillic (|alternatives); the transliteration is generated.
const SRC = `
red=красный
blue=синий
green=зелёный
yellow=жёлтый
black=чёрный
white=белый
orange=оранжевый
purple=фиолетовый
brown=коричневый
pink=розовый
gray=серый
dog=собака
cat=кошка
bird=птица
fish=рыба
horse=лошадь
cow=корова
pig=свинья
duck=утка
rabbit=кролик
mouse=мышь
lion=лев
elephant=слон
bear=медведь
frog=лягушка
monkey=обезьяна
snake=змея
sheep=овца
chicken=курица
tiger=тигр
turtle=черепаха
mother=мама
father=папа
brother=брат
sister=сестра
grandmother=бабушка
grandfather=дедушка
family=семья
son=сын
daughter=дочь
uncle=дядя
aunt=тётя
eye=глаз
ear=ухо
nose=нос
mouth=рот
hand=рука @hand / arm
leg=нога @leg / foot
tooth=зуб
head=голова
hair=волосы
face=лицо
hello=здравствуйте|привет
goodbye=до свидания
goodmorning=доброе утро
goodafternoon=добрый день
goodnight=спокойной ночи
please=пожалуйста
thanks=спасибо
yes=да
no=нет
excuse=извините
howareyou=как дела?
myname=меня зовут @my name is ...
nicetomeet=очень приятно
book=книга
pencil=карандаш
pen=ручка
notebook=тетрадь
chair=стул
door=дверь
paper=бумага
backpack=рюкзак
ruler=линейка
computer=компьютер
school=школа
table=стол
window=окно
apple=яблоко
banana=банан
bread=хлеб
milk=молоко
water=вода
egg=яйцо
cheese=сыр
orange_f=апельсин
strawberry=клубника
grape=виноград @grapes
tomato=помидор
carrot=морковь
potato=картофель|картошка
meat=мясо
rice=рис
soup=суп
cake=торт
icecream=мороженое
juice=сок
coffee=кофе
monday=понедельник
tuesday=вторник
wednesday=среда
thursday=четверг
friday=пятница
saturday=суббота
sunday=воскресенье
january=январь
february=февраль
march=март
april=апрель
may=май
june=июнь
july=июль
august=август
september=сентябрь
october=октябрь
november=ноябрь
december=декабрь
hot=жарко
cold=холодно
sunny=солнечно
raining=идёт дождь
snowing=идёт снег
windy=ветрено
cloudy=облачно
shirt=рубашка
pants=брюки
dress=платье
sock=носок
hat=шляпа
coat=пальто
scarf=шарф
glove=перчатка
skirt=юбка
house=дом
bed=кровать
kitchen=кухня
bedroom=спальня
bathroom=ванная
garden=сад
room=комната
city=город
beach=пляж
hospital=больница
park=парк
store=магазин
restaurant=ресторан
library=библиотека
street=улица
airport=аэропорт
sun=солнце
moon=луна
star=звезда
tree=дерево
flower=цветок
sea=море
mountain=гора
river=река
sky=небо
car=машина
bus=автобус
train=поезд
plane=самолёт
bicycle=велосипед
boat=лодка
boy=мальчик
girl=девочка
man=мужчина
woman=женщина
eat=есть
drink=пить
speak=говорить
sleep=спать
run=бегать
read=читать
write=писать
play=играть
sing=петь
dance=танцевать
live=жить
swim=плавать
today=сегодня
tomorrow=завтра
yesterday=вчера
now=сейчас
always=всегда
never=никогда
week=неделя
year=год
what=что
who=кто
where=где
when=когда
why=почему
how=как
howmany=сколько
`;
// Insert the generated transliteration as the second field: "id=word|alt @gloss" -> "id=word|alt/translit @gloss".
const BANK = parseBank(SRC.trim().split("\n").map((ln) => {
  const eq = ln.indexOf("="), at = ln.indexOf("@");
  const body = (at >= 0 ? ln.slice(eq + 1, at) : ln.slice(eq + 1)).trim();
  return `${ln.slice(0, eq)}=${body}/${translit(body.split("|")[0])}${at >= 0 ? " " + ln.slice(at) : ""}`;
}).join("\n"), "zh");

/* --------------------------------------------------------------- numbers */
export const RU_N = ["", "один", "два", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять", "десять", "одиннадцать", "двенадцать", "тринадцать",
  "четырнадцать", "пятнадцать", "шестнадцать", "семнадцать", "восемнадцать", "девятнадцать"];
export const RU_T = { 2: "двадцать", 3: "тридцать", 4: "сорок", 5: "пятьдесят", 6: "шестьдесят", 7: "семьдесят", 8: "восемьдесят", 9: "девяносто" };
export function ruNum(n) {
  if (n === 100) return "сто";
  if (n < 20) return RU_N[n];
  return RU_T[Math.floor(n / 10)] + (n % 10 ? " " + RU_N[n % 10] : "");
}
const ruWord = (n) => [ruNum(n), translit(ruNum(n))];

/* ------------------------------------------------------------- tables */
const ALPHA = [["А а", "a"], ["Б б", "b"], ["В в", "v"], ["Г г", "g"], ["Д д", "d"], ["Е е", "ye"], ["Ё ё", "yo"], ["Ж ж", "zh"], ["З з", "z"], ["И и", "i"],
  ["Й й", "short i (y)"], ["К к", "k"], ["Л л", "l"], ["М м", "m"], ["Н н", "n"], ["О о", "o"], ["П п", "p"], ["Р р", "r"], ["С с", "s"], ["Т т", "t"], ["У у", "u"],
  ["Ф ф", "f"], ["Х х", "kh"], ["Ц ц", "ts"], ["Ч ч", "ch"], ["Ш ш", "sh"], ["Щ щ", "shch"], ["Ъ ъ", "hard sign (silent)"], ["Ы ы", "y (a deep i)"],
  ["Ь ь", "soft sign (silent)"], ["Э э", "e"], ["Ю ю", "yu"], ["Я я", "ya"]];
const TABLES = {
  lookalikes: {
    unit: "letter", say: false,
    hint: "Careful: В is v, Н is n, Р is r, С is s, У is u and Х is kh, even though they look like English letters.",
    lesson: `# Cyrillic letters that look familiar\n\nSome Russian letters look and sound like English ones: **А** (a), **К** (k), **М** (m), **О** (o), **Т** (t), and **Е** (ye, like *ye* in *yes*).\n\nOthers are **false friends**: they look like English letters but stand for different sounds. **В** = v, **Н** = n, **Р** = r (rolled), **С** = s, **У** = u, **Х** = kh (like *ch* in Scottish *loch*).\n\nSo **РЕСТОРАН** is *restoran* (restaurant) and **МЕТРО** is *metro*. Reading signs like these is a great first step.`,
    items: [["А а", "a"], ["К к", "k"], ["М м", "m"], ["О о", "o"], ["Т т", "t"], ["Е е", "ye"], ["В в", "v"], ["Н н", "n"], ["Р р", "r"], ["С с", "s"], ["У у", "u"], ["Х х", "kh"]],
    modes: ["s2r", "s2r", "r2s", ["s2r", "r2s"], "r2s"],
    q: { s2r: (it) => `Which sound does this Russian letter stand for?\n\n**${it[0]}**`, r2s: (it) => `Which Russian letter stands for **${it[1]}**?` },
  },
  alphabet: {
    unit: "letter", say: false,
    hint: "Remember the special letters: Ж zh, Ц ts, Ч ch, Ш sh, Щ shch, Ы y, Ь and Ъ are silent signs.",
    lesson: `# The Russian alphabet\n\nRussian uses the **Cyrillic** alphabet, with **33 letters**. Some look like Latin letters, some like Greek letters, and some are new.\n\nNew shapes to learn: Б (b), Г (g), Д (d), Ж (zh, as in *measure*), З (z), И (i), Й (a short i, like *y* in *boy*), Л (l), П (p), Ф (f), Ц (ts), Ч (ch), Ш (sh), Щ (shch, a long soft sh), Э (e), Ю (yu), Я (ya).\n\n**Ы** is a deep *i* sound made further back in the mouth. **Ь** (soft sign) and **Ъ** (hard sign) have no sound of their own: the soft sign softens the consonant before it.\n\nVowels come in pairs: А/Я (a/ya), Э/Е (e/ye), О/Ё (o/yo), У/Ю (u/yu), Ы/И (y/i).`,
    items: ALPHA,
    modes: ["s2r", "s2r", "r2s", ["s2r", "r2s"], ["r2s", "s2r"]],
    q: { s2r: (it) => `Which sound does this Russian letter stand for?\n\n**${it[0]}**`, r2s: (it) => `Which Russian letter stands for **${it[1]}**?` },
  },
  words: {
    unit: "word", say: true,
    hint: "Read letter by letter; watch out for В (v), Н (n), Р (r), С (s), У (u) and Х (kh).",
    lesson: `# Reading Russian words\n\nOnce you know the letters, Russian is mostly read the way it is written. Go letter by letter: **кот** = k-o-t = *kot* (tomcat), **мама** = *mama*.\n\nThe transliteration in this course follows the spelling (ж zh, х kh, ц ts, ч ch, ш sh, щ shch, ы y, ь '). Real speech has a few changes: an unstressed **о** sounds like *a* (молоко sounds like *malako*), and in **что** (what) the чт is said *sht*.\n\nRussian has a strong stress on one syllable of each word, but it is not shown in normal writing. Listen to the speaker to hear it.`,
    items: BANK.filter((e) => ["animals", "food", "nature", "transport", "colors", "family"].includes(e.topic) && !/\s/.test(e.w)).map((e) => [e.w, e.rom, e.en]),
    modes: ["s2r", "s2r", "s2r", ["s2r", "r2s"], ["r2s", "s2r"]],
  },
};

/* --------------------------------------------------------- text banks */
const CLOZE = {
  moy: {
    prompt: "Choose the right form of *my*: мой, моя, моё or мои.",
    hint: "мой + masculine · моя + feminine · моё + neuter · мои + plural",
    hint2: "Look at the end of the noun: consonant → masculine, -а / -я → feminine, -о / -е → neuter, -ы / -и → plural.",
    type: false,
    lesson: `# Gender in Russian: мой, моя, моё\n\nEvery Russian noun is **masculine**, **feminine** or **neuter**, and you can usually tell from its ending:\n- ends in a consonant → masculine: брат, дом, стол\n- ends in **-а** or **-я** → feminine: сестра, мама, неделя\n- ends in **-о** or **-е** → neuter: окно, яблоко, море\n\nWords like *my* agree with the noun: **мой** брат, **моя** сестра, **моё** окно, and **мои** for plurals (мои книги).\n\nWatch out for men's words ending in -а: папа, дедушка and дядя are masculine because they name men: **мой** папа.`,
    items: [
      ["Это ___ брат.", "мой", ["моя", "моё"], "This is my brother.", "брат (brother) ends in a consonant: masculine, **мой**."],
      ["Это ___ сестра.", "моя", ["мой", "моё"], "This is my sister.", "сестра ends in -а: feminine, **моя**."],
      ["Это ___ окно.", "моё", ["мой", "моя"], "This is my window.", "окно ends in -о: neuter, **моё**."],
      ["Это ___ книги.", "мои", ["мой", "моя"], "These are my books.", "книги is plural: **мои**."],
      ["Это ___ дом.", "мой", ["моя", "моё"], "This is my house.", "дом ends in a consonant: masculine, **мой**."],
      ["Это ___ мама.", "моя", ["мой", "моё"], "This is my mum.", "мама ends in -а: feminine, **моя**."],
      ["Это ___ папа.", "мой", ["моя", "моё"], "This is my dad.", "папа ends in -а but names a man, so it is masculine: **мой**."],
      ["Где ___ телефон?", "мой", ["моя", "моё"], "Where is my phone?", "телефон ends in a consonant: masculine, **мой**."],
      ["Это ___ школа.", "моя", ["мой", "моё"], "This is my school.", "школа ends in -а: feminine, **моя**."],
      ["Это ___ яблоко.", "моё", ["мой", "моя"], "This is my apple.", "яблоко ends in -о: neuter, **моё**."],
      ["Где ___ ручка?", "моя", ["мой", "мои"], "Where is my pen?", "ручка ends in -а: feminine, **моя**."],
      ["Это ___ друзья.", "мои", ["мой", "моё"], "These are my friends.", "друзья is plural: **мои**."],
    ],
  },
  verbs: {
    prompt: "Choose the present-tense form that matches the subject.",
    hint: "я -ю / -у · ты -ешь / -ишь · он, она -ет / -ит · мы -ем / -им · вы -ете / -ите · они -ют / -ят",
    hint2: "Look at the pronoun at the start: я, ты, он / она, мы, вы or они?",
    type: false,
    lesson: `# Russian verbs in the present tense\n\nRussian verbs change their ending for each person. Most verbs ending in **-ать** follow the pattern of читать (to read): я чита**ю**, ты чита**ешь**, он / она чита**ет**, мы чита**ем**, вы чита**ете**, они чита**ют**.\n\nMany verbs ending in **-ить** follow говорить (to speak): я говор**ю**, ты говор**ишь**, он говор**ит**, мы говор**им**, вы говор**ите**, они говор**ят**.\n\nSome common verbs have their own stems, like жить (to live): я живу, ты живёшь, он живёт, мы живём, вы живёте, они живут.\n\nRussian has only one present tense, so я читаю means both *I read* and *I am reading*.`,
    items: [
      ["Я ___ книгу.", "читаю", ["читает", "читаем", "читают"], "I am reading a book.", "With я, читать ends in -ю: **читаю**."],
      ["Ты ___ по-русски?", "говоришь", ["говорит", "говорю", "говорят"], "Do you speak Russian?", "With ты, говорить ends in -ишь: **говоришь**."],
      ["Он ___ газету.", "читает", ["читаю", "читаем", "читают"], "He is reading the newspaper.", "With он, читать ends in -ет: **читает**."],
      ["Мы ___ в футбол.", "играем", ["играет", "играю", "играют"], "We play football.", "With мы, играть ends in -ем: **играем**."],
      ["Вы ___ по-английски?", "говорите", ["говорит", "говорю", "говоришь"], "Do you speak English?", "With вы, говорить ends in -ите: **говорите**."],
      ["Они ___ в Москве.", "живут", ["живёт", "живу", "живём"], "They live in Moscow.", "жить has the stem жив-; with они: **живут**."],
      ["Я ___ по-русски.", "говорю", ["говорит", "говоришь", "говорят"], "I speak Russian.", "With я, говорить ends in -ю: **говорю**."],
      ["Она ___ музыку.", "слушает", ["слушаю", "слушаем", "слушают"], "She is listening to music.", "With она, слушать ends in -ет: **слушает**."],
      ["Мы ___ русский язык.", "изучаем", ["изучает", "изучаю", "изучают"], "We are studying Russian.", "With мы, изучать ends in -ем: **изучаем**."],
      ["Они ___ телевизор.", "смотрят", ["смотрит", "смотрю", "смотришь"], "They are watching TV.", "смотреть follows the -ить pattern; with они: **смотрят**."],
    ],
  },
};
const SENTENCES = {
  basic: [
    ["Меня зовут Анна.", "My name is Anna."], ["Я живу в Москве.", "I live in Moscow."], ["Это мой брат.", "This is my brother."],
    ["Мы говорим по-русски.", "We speak Russian."], ["У меня есть собака.", "I have a dog."], ["Сегодня очень холодно.", "It is very cold today."],
    ["Она читает интересную книгу.", "She is reading an interesting book."], ["Мой папа работает в больнице.", "My dad works at a hospital."],
    ["Где находится библиотека?", "Where is the library?"], ["Дети играют в парке.", "The children are playing in the park.", ["В парке играют дети."]],
    ["В субботу мы идём в парк с друзьями.", "On Saturday we are going to the park with friends.", ["В субботу мы с друзьями идём в парк.", "Мы в субботу идём в парк с друзьями."]],
    ["Моя сестра каждый день читает новые книги.", "My sister reads new books every day.", ["Моя сестра читает новые книги каждый день.", "Каждый день моя сестра читает новые книги."]],
    ["Летом мы часто ездим на море.", "In summer we often go to the seaside.", ["Мы летом часто ездим на море."]],
  ],
};
const READINGS = {
  passage: [
    { title: "Моя семья", text: ["Меня зовут Иван.", "Мне двенадцать лет.", "У меня есть сестра и брат.", "Мой папа врач, а моя мама учительница.", "У нас есть кошка."],
      qs: [["How old is Ivan?", "Twelve", ["Ten", "Two", "Twenty"], "Мне двенадцать лет = I am twelve years old."],
        ["Who are Ivan's brothers and sisters?", "A sister and a brother", ["Two sisters", "Two brothers", "He has none"], "У меня есть сестра и брат = I have a sister and a brother."],
        ["What is Ivan's father's job?", "Doctor", ["Teacher", "Driver", "Cook"], "Мой папа врач = my dad is a doctor."],
        ["Which pet does the family have?", "A cat", ["A dog", "A fish", "A bird"], "У нас есть кошка = we have a cat."]] },
    { title: "В магазине", text: ["В субботу Анна пошла в магазин.", "Она купила хлеб, молоко и яблоки.", "Потом она пошла домой."],
      qs: [["When did Anna go to the shop?", "On Saturday", ["On Sunday", "On Monday", "On Friday"], "В субботу = on Saturday."],
        ["What did Anna buy?", "Bread, milk and apples", ["Cheese and eggs", "Fish and rice", "Coffee and cake"], "хлеб, молоко и яблоки = bread, milk and apples."],
        ["Where did she go afterwards?", "Home", ["To school", "To the park", "To a restaurant"], "Потом она пошла домой = then she went home."]] },
    { title: "Моя школа", text: ["Моя школа большая.", "В школе есть библиотека и спортзал.", "Я люблю математику.", "Мою подругу зовут Маша."],
      qs: [["What is the writer's school like?", "Big", ["Small", "Old", "New"], "Моя школа большая = my school is big."],
        ["What does the school have?", "A library and a gym", ["A pool and a garden", "A cinema", "A zoo"], "библиотека и спортзал = a library and a gym."],
        ["Which subject does the writer love?", "Maths", ["Russian", "Music", "History"], "Я люблю математику = I love maths."],
        ["What is the writer's friend called?", "Masha", ["Anna", "Ivan", "Olga"], "Мою подругу зовут Маша = my friend is called Masha."]] },
  ],
};
const TRANS = [
  ["Я говорю по-русски.", "I speak Russian.", ["Я не говорю по-русски.", "Он говорит по-русски."], ["I don't speak Russian.", "He speaks Russian."], "говорю = I speak; по-русски = in Russian."],
  ["Это моя книга.", "This is my book.", ["Это твоя книга.", "Это моя ручка."], ["This is your book.", "These are my books."], "моя (my) is feminine because книга is feminine."],
  ["Я люблю чай.", "I love tea.", ["Я не люблю чай.", "Я люблю кофе."], ["I don't love tea.", "Tea loves me."], "люблю = I love / I really like."],
  ["Где библиотека?", "Where is the library?", ["Где больница?", "Это библиотека."], ["Where is the hospital?", "What is the library?"], "где = where. Russian needs no word for *is* here."],
  ["У меня есть собака.", "I have a dog.", ["У тебя есть собака.", "У меня нет собаки."], ["You have a dog.", "I don't have a dog."], "У меня есть ... = I have ... (literally: by me there is)."],
  ["Мы живём в Москве.", "We live in Moscow.", ["Мы были в Москве.", "Они живут в Москве."], ["We were in Moscow.", "They live in Moscow."], "живём is the мы form of жить (to live)."],
  ["Который час?", "What time is it?", ["Сколько лет?", "Какой день?"], ["How old are you?", "Where is the clock?"], "Который час? is the usual way to ask the time."],
  ["Сегодня холодно.", "It is cold today.", ["Сегодня жарко.", "Вчера было холодно."], ["It is hot today.", "It was cold yesterday."], "холодно = it is cold; Russian needs no word for *it is*."],
];
const FACTS = {
  culture: { hint: "Think about Russia and the Russian language.",
    lesson: `# Russian language and culture\n\nRussian is the most widely spoken **Slavic** language, and it is used across Russia and many neighbouring countries. Russia is so large that it covers 11 time zones.\n\nThe **Cyrillic** alphabet is named after Saint Cyril, a 9th-century missionary; it is also used, with small differences, for Ukrainian, Bulgarian and Serbian.\n\nRussians have a first name, a **patronymic** made from the father's first name, and a family name: Иван Петрович = Ivan, son of Pyotr. Polite speech uses **вы** (you, formal) and the first name with the patronymic; friends use **ты** and short forms of names (Маша for Мария).`,
    items: [
      ["What is the capital of Russia?", "Moscow", ["Saint Petersburg", "Kazan", "Novosibirsk"], "Moscow (Москва) is the capital and largest city."],
      ["The Cyrillic alphabet is named after...", "Saint Cyril", ["Tsar Peter the Great", "The city of Kyiv", "The poet Pushkin"], "Cyril and his brother Methodius were 9th-century missionaries."],
      ["Which group of languages does Russian belong to?", "Slavic", ["Romance", "Germanic", "Turkic"], "Russian is the most widely spoken Slavic language."],
      ["What is a Russian patronymic?", "A middle name made from the father's first name", ["A nickname from school", "The mother's family name", "A title for the eldest son"], "Иван Петрович = Ivan, son of Pyotr."],
      ["Which word for *you* is formal and polite?", "вы", ["ты", "он", "мы"], "ты is for friends, family and children."],
      ["What is a matryoshka?", "A set of wooden dolls that fit inside each other", ["A fur hat", "A type of pancake", "A folk dance"], "Matryoshka dolls are a famous Russian souvenir."],
      ["What is борщ (borshch)?", "A beetroot soup", ["A sweet bread", "A fish salad", "A hot drink"], "Beetroot gives borshch its deep red colour."],
      ["Which other languages are written in Cyrillic?", "Ukrainian, Bulgarian and Serbian", ["Polish, Czech and Croatian", "Greek and Armenian", "Turkish and Hungarian"], "Polish, Czech and Croatian use the Latin alphabet."],
      ["How many time zones does Russia cover?", "11", ["2", "5", "24"], "Russia stretches from Europe to the Pacific Ocean."],
    ] },
  alphabet: { hint: "Think about the shapes and sounds of Cyrillic letters.",
    lesson: `# Cyrillic: tricky letters\n\nThe Russian alphabet has **33 letters**. The trickiest are the ones that look like English letters but sound different: **В** = v, **Н** = n, **Р** = r, **С** = s, **У** = u, **Х** = kh.\n\n**Ё** (yo) is often printed without its two dots, as **Е**, so readers need to know the word. **Ь** (soft sign) and **Ъ** (hard sign) have no sound of their own.\n\nSome words are not read exactly as spelt: an unstressed **о** sounds like *a*, and the чт in **что** (what) is pronounced *sht*.`,
    items: [
      ["How many letters are in the Russian alphabet?", "33", ["26", "28", "36"], "Russian Cyrillic has 33 letters."],
      ["Which Russian letter looks like H but sounds like n?", "Н", ["Х", "П", "И"], "Н = n; Х = kh."],
      ["Which Russian letter looks like B but sounds like v?", "В", ["Б", "Ь", "Р"], "В = v; Б = b."],
      ["Which Russian letter looks like P but sounds like r?", "Р", ["П", "Ф", "Я"], "Р = r; П = p."],
      ["Which Russian letter looks like C and sounds like s?", "С", ["Ц", "Ч", "Щ"], "С = s; Ц = ts."],
      ["Which letter is the soft sign?", "Ь", ["Ъ", "Ы", "Б"], "Ь softens the consonant before it; Ъ is the hard sign."],
      ["What sound does Ё make?", "yo", ["e", "ya", "u"], "Ё = yo, as in ёлка (yolka, fir tree)."],
      ["How is the чт in что (what) usually pronounced?", "sht", ["cht", "kt", "st"], "что sounds like *shto*."],
      ["Which Russian letter stands for the sound ts?", "Ц", ["Ч", "С", "Щ"], "Ц = ts, as in цирк (tsirk, circus)."],
    ] },
  grammar: { hint: "Think about articles, genders and cases in Russian.",
    lesson: `# Russian grammar in brief\n\nRussian has **no articles**: книга can mean *a book* or *the book*. In the present tense the verb *to be* is usually left out: Я студент = I (am a) student.\n\nNouns have **three genders** (masculine, feminine, neuter), and adjectives and words like *my* agree with them. Nouns also change their endings for **six cases**, which show their job in the sentence: the subject, the object, *of*, *to*, *with*, and *about / in*.\n\nBecause the endings carry so much information, Russian word order is quite flexible, although subject, verb, object is the most common pattern.`,
    items: [
      ["How do you say *a book* or *the book* in Russian?", "книга (Russian has no articles)", ["эта книга (this book)", "одна книга (one book)", "книги (books)"], "Russian has no words for *a* or *the*."],
      ["How many grammatical genders does Russian have?", "Three", ["Two", "One", "Four"], "Masculine, feminine and neuter."],
      ["How many cases does Russian have?", "Six", ["Two", "Four", "Twelve"], "Nominative, genitive, dative, accusative, instrumental and prepositional."],
      ["What does Я студент mean?", "I am a student", ["I was a student", "I have a student", "I want to be a student"], "The verb *to be* is left out in the present."],
      ["A Russian noun ending in -а is usually...", "Feminine", ["Masculine", "Neuter", "Plural"], "сестра, школа, мама are feminine."],
      ["A Russian noun ending in -о is usually...", "Neuter", ["Masculine", "Feminine", "Plural"], "окно, молоко, яблоко are neuter."],
      ["What is the plural of книга (book)?", "книги", ["книгы", "книгов", "книгу"], "After г, к, х Russian writes -и, not -ы."],
      ["Which form of читать goes with мы (we)?", "читаем", ["читаю", "читают", "читаешь"], "мы читаем = we read."],
      ["What does по-русски mean?", "In Russian", ["To Russia", "Russian food", "From Russia"], "Я говорю по-русски = I speak Russian."],
    ] },
};

export const LANG = makeLang({
  code: "ru", tag: TAG, name: "Russian", bank: BANK, romName: "simple transliteration",
  tips: [
    "**Writing:** Russian uses the Cyrillic alphabet. The transliteration in brackets is letter by letter: ж zh, х kh, ц ts, ч ch, ш sh, щ shch, ы y, ' for the soft sign ь.",
    "**Stress:** every Russian word has one strongly stressed syllable, and unstressed о sounds like a. Stress isn't written, so listen to the speaker.",
    "**Gender:** nouns are masculine (usually ending in a consonant), feminine (-а / -я) or neuter (-о / -е).",
  ],
  topicTip: (t) => ({
    family: "**Grammar:** папа, дедушка and дядя end in -а but are masculine, because they name men.",
    greetings: "**Culture:** здравствуйте is the polite hello; привет is for friends. The first в in здравствуйте is silent.",
    days: "**Spelling:** days and months are written with a small letter in Russian: понедельник, январь.",
    colors: "**Culture:** Russian treats light blue (голубой) and dark blue (синий) as two different basic colours.",
    food: "**Culture:** a classic Russian meal might start with soup such as борщ (beetroot soup) and include a lot of bread.",
  }[t] || ""),
  numWord: ruWord,
  numHint: (n) => (n <= 10 ? "один, два, три, четыре, пять, шесть, семь, восемь, девять, десять." : n < 20 ? "11-19 end in -надцать: одиннадцать, двенадцать, тринадцать..." : "Say the tens, then the ones: 34 = тридцать четыре."),
  numExplain: (n) => (n > 20 && n < 100 && n % 10 ? `${n} = ${RU_T[Math.floor(n / 10)]} (${Math.floor(n / 10) * 10}) + ${RU_N[n % 10]} (${n % 10}).` : ""),
  numLesson: (max) => `# Numbers in Russian${max ? ` (to ${max})` : ""}\n\n1 один (odin), 2 два (dva), 3 три (tri), 4 четыре (chetyre), 5 пять (pyat'), 6 шесть (shest'), 7 семь (sem'), 8 восемь (vosem'), 9 девять (devyat'), 10 десять (desyat').\n\n${max > 10 ? "11 to 19 end in **-надцать**: одиннадцать (11), двенадцать (12), тринадцать (13) ... девятнадцать (19).\n\nThe tens: двадцать (20), тридцать (30), сорок (40), пятьдесят (50), шестьдесят (60), семьдесят (70), восемьдесят (80), девяносто (90), сто (100). Then add the ones: 21 = двадцать один, 58 = пятьдесят восемь.\n\n" : ""}The apostrophe in the transliteration stands for the soft sign ь, which makes the consonant before it soft.`,
  cloze: CLOZE, sentences: SENTENCES, readings: READINGS, trans: TRANS, facts: FACTS, tables: TABLES,
  orderTip: "Russian usually goes subject, verb, object, like English. Time words such as сегодня often come first.",
  orderLesson: `# Russian word order\n\nThe most common order is the same as in English: **subject, verb, object**: *Она читает книгу* = She reads a book.\n\nBecause noun endings show who does what, Russian can move words around for emphasis, but the basic order is the safest choice. Time and place words (сегодня, в Москве) often start the sentence.\n\nThere are no words for *a* or *the*, and *is / am / are* are usually left out: *Это мой брат* = This (is) my brother.\n\nA question can keep the statement order; the voice rises on the key word, and you write a question mark.`,
  readingLesson: `# Reading Russian\n\nRead letter by letter and look for words you know. Verbs ending in **-л, -ла, -ли** are in the past tense: пошла (she went), купила (she bought).\n\n**У меня есть** means *I have*, and **Меня зовут** means *my name is* (literally: they call me).\n\nAge uses a special pattern: Мне двенадцать лет = to me (are) twelve years.`,
  translateLesson: `# Translating Russian\n\nRussian has no articles and usually no *is / are* in the present: Где библиотека? = Where (is) the library?\n\nThe verb ending shows the person: говорю (I speak), говоришь (you speak), говорит (he / she speaks).\n\nTo have is said with **у меня есть** (by me there is), and *not to have* with **у меня нет** + genitive: у меня нет собаки.`,
});

/* -------------------------------------------------------------- skills */
const S = (id, name, grade, topic, gen, params, extra = {}) => ({ id: "lang-ru-" + id, name, grade, category: "russian", topic, gen, params: { lang: "ru", ...params }, ...extra });
export const SKILLS = [
  S("pk-colors", "Colours in Russian", "prek", "First words", "lang.picture", { topics: ["colors"] }, { keywords: ["цвета", "cyrillic"] }),
  S("pk-animals", "Animals in Russian", "prek", "First words", "lang.picture", { topics: ["animals"] }, { keywords: ["животные"] }),
  S("k-family", "Family words in Russian", "k", "First words", "lang.picture", { topics: ["family"] }),
  S("k-food", "Food in Russian", "k", "First words", "lang.picture", { topics: ["food"] }),
  S("g1-greetings", "Greetings in Russian", "1", "Greetings", "lang.vocab", { topics: ["greetings"] }, { keywords: ["privet", "spasibo"] }),
  S("g1-numbers10", "Count to 10 in Russian", "1", "Numbers", "lang.numbers", { max: 10, pic: true }),
  S("g2-lookalikes", "Cyrillic letters that look familiar", "2", "Writing system", "lang.table", { table: "lookalikes" }, { keywords: ["cyrillic", "alphabet"] }),
  S("g3-alphabet", "The Russian alphabet", "3", "Writing system", "lang.table", { table: "alphabet" }, { keywords: ["cyrillic"] }),
  S("g3-body-clothes", "Body and clothes in Russian", "3", "Vocabulary", "lang.vocab", { topics: ["body", "clothes"] }),
  S("g4-numbers100", "Numbers to 100 in Russian", "4", "Numbers", "lang.numbers", { max: 100 }),
  S("g4-calendar", "Days and months in Russian", "4", "Calendar", "lang.vocab", { topics: ["days", "months"] }),
  S("g5-read-words", "Read Russian words", "5", "Writing system", "lang.table", { table: "words" }, { keywords: ["transliteration"] }),
  S("g5-match", "Match Russian words to meanings", "5", "Vocabulary review", "lang.match", { topics: ["animals", "food", "nature", "transport", "colors"] }),
  S("g6-school-home", "School, home and town in Russian", "6", "Vocabulary", "lang.vocab", { topics: ["classroom", "house", "places"] }),
  S("g6-weather-nature", "Weather, nature and transport in Russian", "6", "Vocabulary", "lang.vocab", { topics: ["weather", "nature", "transport"] }),
  S("g7-moy", "Gender: мой, моя, моё, мои", "7", "Grammar", "lang.cloze", { bank: "moy" }),
  S("g7-verbs", "Present-tense verbs in Russian", "7", "Verbs", "lang.cloze", { bank: "verbs" }),
  S("g8-actions", "Verbs, time and question words in Russian", "8", "Vocabulary", "lang.vocab", { topics: ["actions", "time", "questions"] }),
  S("g8-sentences", "Build Russian sentences", "8", "Sentences", "lang.order", { set: "basic" }),
  S("g9-reading", "Read short Russian texts", "9", "Reading", "lang.reading", { set: "passage" }),
  S("g10-translate", "Translate Russian sentences", "10", "Translation", "lang.translate", {}),
  S("g11-culture", "Russian language and culture", "11", "Culture", "lang.facts", { bank: "culture" }),
  S("g12-alphabet-facts", "Cyrillic: tricky letters", "12", "Writing system", "lang.facts", { bank: "alphabet" }),
  S("c-grammar", "Russian grammar in brief", "college", "Grammar", "lang.facts", { bank: "grammar" }),
];
