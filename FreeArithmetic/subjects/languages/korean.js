// FreeArithmetic Languages: Korean (ko-KR). Hangul with Revised Romanization (RR) in brackets.
// Words are romanised as they are pronounced (RR rules); number words built by the generator are
// romanised syllable by syllable with hyphens (sam-sip-sa) so each part stays visible.
import { parseBank } from "./common.js";
import { makeLang } from "./scriptkit.js";

const TAG = "ko-KR";
// hangul (|alternatives) / Revised Romanization
const BANK = parseBank(`
red=빨간색/ppalgansaek
blue=파란색/paransaek
green=초록색/choroksaek
yellow=노란색/noransaek
black=검은색/geomeunsaek
white=흰색/huinsaek
orange=주황색/juhwangsaek
purple=보라색/borasaek
brown=갈색/galsaek
pink=분홍색/bunhongsaek
gray=회색/hoesaek
dog=개/gae
cat=고양이/goyangi
bird=새/sae
fish=물고기/mulgogi
horse=말/mal
cow=소/so
pig=돼지/dwaeji
duck=오리/ori
rabbit=토끼/tokki
mouse=쥐/jwi
lion=사자/saja
elephant=코끼리/kokkiri
bear=곰/gom
frog=개구리/gaeguri
monkey=원숭이/wonsungi
snake=뱀/baem
sheep=양/yang
chicken=닭/dak
tiger=호랑이/horangi
turtle=거북이/geobugi
mother=어머니|엄마/eomeoni
father=아버지|아빠/abeoji
grandmother=할머니/halmeoni
grandfather=할아버지/harabeoji
baby=아기/agi
family=가족/gajok
son=아들/adeul
daughter=딸/ttal
uncle=삼촌/samchon
eye=눈/nun
ear=귀/gwi
nose=코/ko
mouth=입/ip
hand=손/son
foot=발/bal
arm=팔/pal
leg=다리/dari
head=머리/meori
face=얼굴/eolgul
hello=안녕하세요/annyeonghaseyo
goodbye=안녕히 가세요/annyeonghi gaseyo @goodbye (to someone who is leaving)
goodnight=안녕히 주무세요/annyeonghi jumuseyo @good night (polite)
thanks=감사합니다|고맙습니다/gamsahamnida
welcome=천만에요/cheonmaneyo
yes=네|예/ne
no=아니요/aniyo
excuse=실례합니다/sillyehamnida
seeyou=또 만나요/tto mannayo @see you again
nicetomeet=만나서 반갑습니다/mannaseo bangapseumnida
myname=제 이름은/je ireumeun @my name is ...
book=책/chaek
pencil=연필/yeonpil
pen=펜/pen
notebook=공책/gongchaek
chair=의자/uija
door=문/mun
paper=종이/jongi
backpack=가방/gabang @bag
computer=컴퓨터/keompyuteo
school=학교/hakgyo
table=책상/chaeksang @desk
window=창문/changmun
apple=사과/sagwa
banana=바나나/banana
bread=빵/ppang
milk=우유/uyu
water=물/mul
egg=달걀|계란/dalgyal
cheese=치즈/chijeu
orange_f=오렌지/orenji
strawberry=딸기/ttalgi
grape=포도/podo
tomato=토마토/tomato
carrot=당근/danggeun
potato=감자/gamja
meat=고기/gogi
rice=밥/bap @cooked rice / meal
soup=국/guk
cake=케이크/keikeu
icecream=아이스크림/aiseukeurim
juice=주스/juseu
coffee=커피/keopi
monday=월요일/woryoil
tuesday=화요일/hwayoil
wednesday=수요일/suyoil
thursday=목요일/mogyoil
friday=금요일/geumyoil
saturday=토요일/toyoil
sunday=일요일/iryoil
january=일월/irwol
february=이월/iwol
march=삼월/samwol
april=사월/sawol
may=오월/owol
june=유월/yuwol
july=칠월/chirwol
august=팔월/parwol
september=구월/guwol
october=시월/siwol
november=십일월/sibirwol
december=십이월/sibiwol
shirt=셔츠/syeocheu
pants=바지/baji
dress=원피스/wonpiseu
shoe=신발/sinbal @shoes
sock=양말/yangmal
hat=모자/moja
coat=코트/koteu
glove=장갑/janggap
skirt=치마/chima
house=집/jip
bed=침대/chimdae
kitchen=부엌/bueok
bathroom=화장실/hwajangsil @bathroom (toilet)
room=방/bang
city=도시/dosi
beach=해변/haebyeon
hospital=병원/byeongwon
park=공원/gongwon
store=가게/gage
restaurant=식당/sikdang
library=도서관/doseogwan
airport=공항/gonghang
sun=해|태양/hae
moon=달/dal
star=별/byeol
tree=나무/namu
flower=꽃/kkot
sea=바다/bada
mountain=산/san
river=강/gang
sky=하늘/haneul
car=자동차|차/jadongcha
bus=버스/beoseu
train=기차/gicha
plane=비행기/bihaenggi
bicycle=자전거/jajeongeo
boat=배/bae
man=남자/namja
woman=여자/yeoja
eat=먹다/meokda
drink=마시다/masida
speak=말하다/malhada
sleep=자다/jada
run=달리다/dallida
read=읽다/ikda
write=쓰다/sseuda
play=놀다/nolda
sing=노래하다/noraehada
dance=춤추다/chumchuda
live=살다/salda
swim=수영하다/suyeonghada
today=오늘/oneul
tomorrow=내일/naeil
yesterday=어제/eoje
now=지금/jigeum
always=항상/hangsang
what=무엇|뭐/mueot
who=누구/nugu
where=어디/eodi
when=언제/eonje
why=왜/wae
how=어떻게/eotteoke
howmany=몇/myeot
`, "zh");

/* --------------------------------------------------------------- numbers */
// Sino-Korean numbers (from Chinese): used for dates, money, minutes, phone numbers, floors.
export const SINO = ["", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
export const SINO_R = ["", "il", "i", "sam", "sa", "o", "yuk", "chil", "pal", "gu"];
export function sinoWord(n) {
  if (n === 100) return ["백", "baek"];
  const t = Math.floor(n / 10), u = n % 10, h = [], r = [];
  if (t > 1) { h.push(SINO[t]); r.push(SINO_R[t]); }
  if (t >= 1) { h.push("십"); r.push("sip"); }
  if (u) { h.push(SINO[u]); r.push(SINO_R[u]); }
  return [h.join(""), r.join("-")];
}
// Native Korean numbers: used for counting things and people, hours and age.
const NATIVE = [["하나", "hana", "1"], ["둘", "dul", "2"], ["셋", "set", "3"], ["넷", "net", "4"], ["다섯", "daseot", "5"], ["여섯", "yeoseot", "6"],
  ["일곱", "ilgop", "7"], ["여덟", "yeodeol", "8"], ["아홉", "ahop", "9"], ["열", "yeol", "10"], ["스물", "seumul", "20"], ["서른", "seoreun", "30"],
  ["마흔", "maheun", "40"], ["쉰", "swin", "50"], ["예순", "yesun", "60"], ["일흔", "ilheun", "70"], ["여든", "yeodeun", "80"], ["아흔", "aheun", "90"]];

/* ------------------------------------------------------------- tables */
const TABLES = {
  vowels: {
    unit: "syllable", say: true,
    hint: "Each block here starts with the silent circle ㅇ, so you only hear the vowel.",
    lesson: `# Hangul vowels\n\nKorean is written in **Hangul**, an alphabet whose letters are stacked into square syllable blocks. A block that starts with the circle **ㅇ** has no consonant sound at the start, so 아 is read just **a**.\n\nThe ten basic vowels, each written with ㅇ: 아 (a), 야 (ya), 어 (eo), 여 (yeo), 오 (o), 요 (yo), 우 (u), 유 (yu), 으 (eu), 이 (i).\n\nLook at the short strokes: one extra stroke adds a **y** sound (아 a → 야 ya, 오 o → 요 yo). Vowels with a long vertical line (ㅏ ㅓ ㅣ) sit to the right of the consonant; vowels with a long horizontal line (ㅗ ㅜ ㅡ) sit underneath it.\n\nThe romanisation **eo** is a sound like the *o* in *song* said with relaxed lips, and **eu** is like the *u* in *put* said with spread lips.`,
    items: [["아", "a"], ["야", "ya"], ["어", "eo"], ["여", "yeo"], ["오", "o"], ["요", "yo"], ["우", "u"], ["유", "yu"], ["으", "eu"], ["이", "i"]],
    modes: ["s2r", "s2r", "r2s", ["s2r", "r2s"], ["r2s", "listen2r"]],
  },
  consonants: {
    unit: "syllable", say: true,
    hint: "Each block is a consonant followed by the vowel ㅏ (a).",
    lesson: `# Hangul consonants\n\nEach syllable block below is a consonant plus the vowel **ㅏ** (a): 가 = ㄱ + ㅏ = **ga**.\n\nBasic consonants: ㄱ g/k, ㄴ n, ㄷ d/t, ㄹ r/l, ㅁ m, ㅂ b/p, ㅅ s, ㅈ j, ㅎ h. Adding a stroke makes an aspirated (breathy) sound: ㄱ → ㅋ (k), ㄷ → ㅌ (t), ㅂ → ㅍ (p), ㅈ → ㅊ (ch).\n\nDoubling a letter makes a tense sound with no puff of air: ㄲ (kk), ㄸ (tt), ㅃ (pp), ㅆ (ss), ㅉ (jj).\n\nThe shapes are not random: ㄱ and ㄴ were designed after the shape of the tongue, and ㅁ after the closed mouth.`,
    items: [["가", "ga"], ["나", "na"], ["다", "da"], ["라", "ra"], ["마", "ma"], ["바", "ba"], ["사", "sa"], ["자", "ja"], ["하", "ha"],
      ["카", "ka"], ["타", "ta"], ["파", "pa"], ["차", "cha"], ["까", "kka"], ["따", "tta"], ["빠", "ppa"], ["싸", "ssa"], ["짜", "jja"]],
    modes: ["s2r", "s2r", "r2s", ["s2r", "r2s"], ["r2s", "listen2r"]],
  },
  native: {
    unit: "number word", say: true,
    hint: "Native Korean numbers: 하나, 둘, 셋, 넷, 다섯, 여섯, 일곱, 여덟, 아홉, 열.",
    lesson: `# Native Korean numbers\n\nKorean has **two** sets of numbers. The **native Korean** numbers are used for counting things and people, for hours on the clock and for age: 하나 (hana) 1, 둘 (dul) 2, 셋 (set) 3, 넷 (net) 4, 다섯 (daseot) 5, 여섯 (yeoseot) 6, 일곱 (ilgop) 7, 여덟 (yeodeol) 8, 아홉 (ahop) 9, 열 (yeol) 10.\n\nThe tens have their own words: 스물 20, 서른 30, 마흔 40, 쉰 50, 예순 60, 일흔 70, 여든 80, 아흔 90. Build 11-99 by putting the ones after the tens: 열하나 = 11, 스물셋 = 23.\n\nIn front of a counting word, 하나 둘 셋 넷 and 스물 get shorter: 한 개 (one thing), 두 시 (two o'clock), 세 명 (three people), 네 살 (four years old).\n\nThe other set, the **Sino-Korean** numbers (일, 이, 삼...), comes from Chinese and is used for dates, money, minutes and phone numbers.`,
    items: NATIVE,
    modes: ["m2s", "m2s", "s2m", ["s2m", "m2s"], "listen"],
    q: {
      m2s: (it, level) => `Which **native Korean** number word means **${it[2]}**?`,
      s2m: (it, level) => `Which number is the native Korean word **${it[0]}**${level <= 3 ? ` (${it[1]})` : ""}?`,
    },
  },
};
// Reading practice: whole words from the bank (romanised as pronounced).
TABLES.words = {
  unit: "word", say: true,
  hint: "Read the word one syllable block at a time, top-left to bottom-right inside each block.",
  lesson: `# Reading Hangul words\n\nRead each block from top-left to bottom-right: first consonant, then vowel, then any final consonant (called **batchim**) at the bottom. 물 = ㅁ + ㅜ + ㄹ = **mul** (water).\n\nA final ㅇ is read **ng** (강 gang, river), and final ㄱ, ㄷ, ㅂ are said without releasing the air (책 chaek, book).\n\nThe romanisation in this course follows the official Revised Romanization, which writes words as they are **pronounced**. When a final consonant is followed by ㅇ, it moves over: 월요일 is said *wo-ryo-il*, so it is written **woryoil**.`,
  items: BANK.filter((e) => ["animals", "food", "nature", "transport", "colors", "family"].includes(e.topic) && !/\s/.test(e.w)).map((e) => [e.w, e.rom, e.en]),
  modes: ["s2r", "s2r", "s2r", ["s2r", "r2s"], ["r2s", "s2r"]],
};

/* --------------------------------------------------------- text banks */
const CLOZE = {
  particles: {
    prompt: "Choose the particle that completes the sentence.",
    hint: "After a vowel: 는 (topic), 가 (subject), 를 (object). After a consonant: 은, 이, 을.",
    hint2: "Look at the last letter of the word before the blank: does its block end in a consonant at the bottom?",
    type: false,
    lesson: `# Korean particles\n\nKorean marks the job of each word with a small **particle** after it, and the verb comes at the end of the sentence.\n\n**Topic** (as for...): **는** after a vowel, **은** after a consonant: 저는 (as for me), 선생님은 (as for the teacher).\n**Subject**: **가** after a vowel, **이** after a consonant: 친구가 (a friend), 이름이 (the name).\n**Object**: **를** after a vowel, **을** after a consonant: 사과를 먹어요 (I eat an apple), 빵을 먹어요 (I eat bread).\n\nTo choose, look at the last syllable block: if it has a final consonant at the bottom (빵, 책, 이름), use the form that starts with a vowel sound (은, 이, 을).`,
    items: [
      ["저___ 학생이에요.", "는", ["은", "를"], "I am a student.", "저 ends in a vowel, so the topic particle is **는**."],
      ["이름___ 뭐예요?", "이", ["가", "을"], "What is your name?", "이름 ends in the consonant ㅁ, so the subject particle is **이**."],
      ["저는 사과___ 먹어요.", "를", ["을", "가"], "I eat an apple.", "사과 ends in a vowel, so the object particle is **를**."],
      ["저는 빵___ 먹어요.", "을", ["를", "이"], "I eat bread.", "빵 ends in the consonant ㅇ, so the object particle is **을**."],
      ["친구___ 와요.", "가", ["이", "를"], "A friend is coming.", "친구 ends in a vowel, so the subject particle is **가**."],
      ["저는 책___ 읽어요.", "을", ["를", "가"], "I read a book.", "책 ends in the consonant ㄱ, so the object particle is **을**."],
      ["저는 커피___ 마셔요.", "를", ["을", "이"], "I drink coffee.", "커피 ends in a vowel, so the object particle is **를**."],
      ["선생님___ 친절해요.", "은", ["는", "을"], "The teacher is kind.", "선생님 ends in the consonant ㅁ, so the topic particle is **은**."],
      ["고양이___ 있어요.", "가", ["이", "을"], "There is a cat.", "고양이 ends in a vowel, so the subject particle is **가**."],
      ["가방___ 없어요.", "이", ["가", "를"], "I don't have a bag.", "가방 ends in the consonant ㅇ, so the subject particle is **이**."],
      ["동생___ 학생이에요.", "은", ["는", "을"], "My younger sibling is a student.", "동생 ends in the consonant ㅇ, so the topic particle is **은**."],
      ["저는 물___ 마셔요.", "을", ["를", "가"], "I drink water.", "물 ends in the consonant ㄹ, so the object particle is **을**."],
    ],
  },
  verbs: {
    prompt: "Choose the polite present form (-아요 / -어요) of the verb.",
    hint: "Stem vowel ㅏ or ㅗ → add 아요; any other vowel → add 어요; 하다 → 해요.",
    hint2: "Some vowels merge: 가 + 아요 = 가요, 보 + 아요 = 봐요, 마시 + 어요 = 마셔요.",
    type: false,
    lesson: `# Polite verbs: -아요 / -어요\n\nKorean verbs are listed with **-다** (가다 to go, 먹다 to eat). Drop 다 to get the **stem**, then add a polite ending. The same form works for I, you, he, she, we and they.\n\nIf the last vowel of the stem is **ㅏ** or **ㅗ**, add **아요**: 살다 → 살아요, 앉다 → 앉아요. Otherwise add **어요**: 먹다 → 먹어요, 읽다 → 읽어요.\n\nVowels often merge: 가 + 아요 → **가요**, 자 + 아요 → **자요**, 보 + 아요 → **봐요**, 오 + 아요 → **와요**, 마시 + 어요 → **마셔요**.\n\nEvery 하다 verb becomes **해요**: 공부하다 → 공부해요 (study), 좋아하다 → 좋아해요 (like).`,
    items: [
      ["저는 학교에 ___.", "가요", ["가어요", "가아요", "가해요"], "I go to school.", "가다: the stem 가 ends in ㅏ, so add 아요, and the two ㅏ sounds merge: **가요**."],
      ["저는 밥을 ___.", "먹어요", ["먹아요", "먹요", "먹해요"], "I eat rice.", "먹다: the stem vowel is ㅓ (not ㅏ or ㅗ), so add 어요: **먹어요**."],
      ["저는 우유를 ___.", "마셔요", ["마시아요", "마시요", "마시해요"], "I drink milk.", "마시다: 마시 + 어요, and ㅣ + ㅓ merge into ㅕ: **마셔요**."],
      ["저는 숙제를 ___.", "해요", ["하아요", "하어요", "하요"], "I do my homework.", "하다 always becomes **해요**."],
      ["저는 영화를 ___.", "봐요", ["보어요", "보해요", "봐어요"], "I watch a movie.", "보다: 보 + 아요, and ㅗ + ㅏ merge into ㅘ: **봐요**."],
      ["친구가 집에 ___.", "와요", ["오어요", "오해요", "와어요"], "A friend comes to my house.", "오다: 오 + 아요 merge into **와요**."],
      ["저는 책을 ___.", "읽어요", ["읽아요", "읽요", "읽해요"], "I read a book.", "읽다: the stem vowel is ㅣ, so add 어요: **읽어요**."],
      ["아기가 ___.", "자요", ["자어요", "자해요", "자아요"], "The baby is sleeping.", "자다: 자 + 아요 merge into **자요**."],
      ["저는 한국어를 ___.", "공부해요", ["공부하요", "공부하어요", "공부해어요"], "I study Korean.", "공부하다 is a 하다 verb: **공부해요**."],
      ["저는 서울에 ___.", "살아요", ["살어요", "살요", "살하요"], "I live in Seoul.", "살다: the stem vowel is ㅏ, so add 아요: **살아요**."],
      ["저는 고양이를 ___.", "좋아해요", ["좋아하요", "좋아하어요", "좋아헤요"], "I like cats.", "좋아하다 is a 하다 verb: **좋아해요**."],
      ["저는 의자에 ___.", "앉아요", ["앉어요", "앉요", "앉해요"], "I sit on the chair.", "앉다: the stem vowel is ㅏ, so add 아요: **앉아요**."],
    ],
  },
};
const SENTENCES = {
  basic: [
    ["저는 한국어를 공부해요.", "I study Korean."], ["저는 사과를 좋아해요.", "I like apples."], ["친구가 집에 와요.", "A friend is coming to my house."],
    ["오늘 날씨가 좋아요.", "The weather is nice today."], ["제 이름은 민수예요.", "My name is Minsu."], ["저는 버스로 학교에 가요.", "I go to school by bus.", ["저는 학교에 버스로 가요."]],
    ["도서관에서 책을 읽어요.", "I read books at the library.", ["책을 도서관에서 읽어요."]], ["우리 가족은 네 명이에요.", "There are four people in my family."],
    ["고양이가 의자 위에 있어요.", "The cat is on the chair."], ["저는 매일 물을 마셔요.", "I drink water every day.", ["저는 물을 매일 마셔요.", "매일 저는 물을 마셔요."]],
    ["어제 친구하고 영화를 봤어요.", "Yesterday I watched a movie with a friend.", ["친구하고 어제 영화를 봤어요."]],
    ["저는 주말에 친구하고 공원에서 자전거를 타요.", "On weekends I ride a bicycle in the park with a friend.", ["주말에 저는 친구하고 공원에서 자전거를 타요.", "저는 주말에 공원에서 친구하고 자전거를 타요."]],
    ["우리 어머니는 매일 아침 커피를 마셔요.", "My mother drinks coffee every morning."],
    ["저는 내일 오후에 도서관에서 한국어를 공부해요.", "Tomorrow afternoon I will study Korean at the library.", ["내일 오후에 저는 도서관에서 한국어를 공부해요."]],
  ],
};
const READINGS = {
  passage: [
    { title: "제 가족", text: ["안녕하세요. 제 이름은 지수예요.", "저는 열 살이에요.", "우리 가족은 네 명이에요.", "아버지, 어머니, 남동생, 그리고 저예요.", "우리 집에 고양이도 있어요."],
      qs: [["How old is Jisu?", "Ten", ["Four", "Eight", "Twelve"], "열 살 = ten years old (native number 열 + 살, years of age)."],
        ["How many people are in Jisu's family?", "Four", ["Three", "Five", "Six"], "네 명 = four people."],
        ["Which pet does the family have?", "A cat", ["A dog", "A rabbit", "A bird"], "고양이도 있어요 = there is also a cat."]] },
    { title: "토요일", text: ["토요일에 친구하고 공원에 갔어요.", "공원에서 자전거를 탔어요.", "그다음에 식당에서 비빔밥을 먹었어요.", "정말 재미있었어요."],
      qs: [["When did this happen?", "On Saturday", ["On Sunday", "On Monday", "On Friday"], "토요일 = Saturday."],
        ["What did they do in the park?", "They rode bicycles", ["They played football", "They read books", "They went swimming"], "자전거를 탔어요 = rode bicycles."],
        ["What did they eat?", "Bibimbap", ["Ramen", "Bread", "Pizza"], "비빔밥을 먹었어요 = ate bibimbap (rice with mixed vegetables)."]] },
    { title: "학교의 하루", text: ["저는 아침 일곱 시에 일어나요.", "여덟 시에 버스로 학교에 가요.", "점심은 학교 식당에서 먹어요.", "네 시에 집에 와요."],
      qs: [["What time does the writer get up?", "At seven", ["At eight", "At four", "At six"], "일곱 시 = seven o'clock (hours use native numbers)."],
        ["How does the writer get to school?", "By bus", ["By train", "On foot", "By bicycle"], "버스로 = by bus."],
        ["Where does the writer eat lunch?", "In the school cafeteria", ["At home", "In a park", "At a friend's house"], "학교 식당에서 = in the school cafeteria."]] },
  ],
};
const TRANS = [
  ["저는 한국어를 공부해요.", "I study Korean.", ["저는 한국어를 공부했어요.", "저는 영어를 공부해요."], ["I studied Korean.", "Korean studies me."], "공부해요 is the polite present of 공부하다; 한국어 = the Korean language."],
  ["어제 영화를 봤어요.", "I watched a movie yesterday.", ["내일 영화를 봐요.", "어제 책을 읽었어요."], ["I will watch a movie tomorrow.", "I read a book yesterday."], "어제 = yesterday; 봤어요 is the past of 보다 (to see / watch)."],
  ["고양이를 좋아해요.", "I like cats.", ["고양이가 있어요.", "개를 좋아해요."], ["I have a cat.", "The cat likes me."], "좋아하다 = to like; 를 marks what is liked."],
  ["화장실이 어디예요?", "Where is the bathroom?", ["화장실이 뭐예요?", "식당이 어디예요?"], ["What is the bathroom?", "Where is the restaurant?"], "어디 = where; 예요 = is."],
  ["물 주세요.", "Water, please.", ["물 있어요.", "물 마셨어요."], ["I drank water.", "There is water."], "주세요 = please give (me)."],
  ["한국에 가고 싶어요.", "I want to go to Korea.", ["한국에 갔어요.", "한국에서 왔어요."], ["I went to Korea.", "I came from Korea."], "-고 싶어요 = I want to (do)."],
  ["지금 몇 시예요?", "What time is it now?", ["지금 어디예요?", "지금 뭐 해요?"], ["Where are you now?", "What are you doing now?"], "몇 시 = what time (how many o'clock)."],
  ["저는 서울에 살아요.", "I live in Seoul.", ["저는 서울에 가요.", "저는 서울에서 왔어요."], ["I am going to Seoul.", "I came from Seoul."], "살다 = to live; 에 marks the place where you live."],
];
const FACTS = {
  culture: { hint: "Think about everyday life in Korea.",
    lesson: `# Korean language and culture\n\nKorean is spoken by about 80 million people in South and North Korea and in communities around the world. South Koreans call their country **한국** (Hanguk) and the language **한국어** (Hangugeo).\n\nIn Korean names the **family name comes first**: in 김민수, Kim is the family name. Kim, Lee and Park are by far the most common family names.\n\nAge and politeness matter: people bow to greet elders and teachers and use polite verb endings with them. Big holidays include **Seollal** (Lunar New Year) and **Chuseok** (the autumn harvest festival), when families gather and share food.`,
    items: [
      ["What is the capital of South Korea?", "Seoul", ["Busan", "Incheon", "Daegu"], "Seoul (서울) is the capital and largest city of South Korea."],
      ["What is kimchi?", "Fermented vegetables, often spicy cabbage", ["A rice-cake soup", "A sweet dessert", "A type of tea"], "Kimchi (김치) is served with almost every Korean meal."],
      ["What is Chuseok?", "An autumn harvest festival", ["A summer beach day", "A winter sport", "A school exam"], "Families gather for Chuseok (추석), share food and remember their ancestors."],
      ["What is Seollal?", "Lunar New Year", ["Children's Day", "Christmas", "Independence Day"], "Seollal (설날) is the Lunar New Year holiday."],
      ["In the Korean name 김민수, which part is the family name?", "김 (Kim), the first syllable", ["민수, the last two syllables", "The last syllable only", "The middle syllable"], "Korean names put the family name first."],
      ["Which three family names are the most common in Korea?", "Kim, Lee and Park", ["Kim, Tanaka and Wang", "Smith, Lee and Chen", "Park, Nguyen and Singh"], "Kim (김), Lee (이) and Park (박) are shared by roughly half of all Koreans."],
      ["How do people usually greet elders and teachers in Korea?", "With a bow", ["With a high five", "With a hug", "By waving both arms"], "A bow, often with 안녕하세요, is the respectful greeting."],
      ["When is Hangul Day in South Korea?", "October 9", ["March 1", "December 25", "January 1"], "Hangul Day (한글날) celebrates the Korean alphabet."],
      ["What do South Koreans call their country in Korean?", "한국 (Hanguk)", ["일본 (Ilbon)", "중국 (Jungguk)", "미국 (Miguk)"], "일본 is Japan, 중국 is China and 미국 is the USA."],
    ] },
  politeness: { hint: "Polite Korean uses special endings and honorific words.",
    lesson: `# Polite and casual Korean\n\nKorean changes its verb endings depending on who you are talking to. **존댓말** (jondaenmal) is polite, respectful speech; **반말** (banmal) is casual speech for close friends and younger people.\n\nThe everyday polite style ends in **-요**: 먹어요, 가요, 감사해요. The more formal style ends in **-ㅂ니다 / -습니다**, as in 감사합니다 (thank you) and 반갑습니다 (pleased to meet you).\n\nThe suffix **-님** adds respect to a title: 선생님 (teacher), 사장님 (company boss). Goodbyes depend on who stays and who leaves: say **안녕히 가세요** (go in peace) to someone leaving and **안녕히 계세요** (stay in peace) to someone staying.`,
    items: [
      ["Which is the polite way to say hello to a teacher?", "안녕하세요", ["안녕", "잘 가", "야"], "안녕하세요 is the standard polite greeting; 안녕 is casual."],
      ["What is 반말?", "Casual speech used with close friends and younger people", ["Very formal speech for the news", "A regional dialect", "Old written Korean"], "반말 drops the polite endings."],
      ["What is 존댓말?", "Polite, respectful speech", ["Casual speech", "Children's slang", "Written Chinese characters"], "존댓말 is used with elders, teachers and strangers."],
      ["Which ending makes a sentence polite in everyday Korean?", "-요 (as in 먹어요)", ["-아 / -어 (as in 먹어)", "-자 (as in 먹자)", "-니 (as in 먹니?)"], "Adding 요 makes a verb polite."],
      ["Which of these is the formal 'thank you'?", "감사합니다", ["고마워", "잘 자", "안녕"], "감사합니다 uses the formal -ㅂ니다 ending; 고마워 is casual."],
      ["What does 안녕 mean when you say it to a friend?", "Hi or bye (casual)", ["Thank you", "Sorry", "Enjoy your meal"], "안녕 works for both hello and goodbye among friends."],
      ["What does the suffix -님 in 선생님 show?", "Respect for the person", ["That the person is young", "That the person is a close friend", "That the person is absent"], "-님 is an honorific suffix."],
      ["You are staying home and a guest is leaving. What do you say?", "안녕히 가세요", ["안녕히 계세요", "잘 먹겠습니다", "실례합니다"], "안녕히 가세요 (go in peace) is said to the person who leaves."],
      ["What do people say before starting a meal?", "잘 먹겠습니다", ["안녕히 주무세요", "실례합니다", "천만에요"], "잘 먹겠습니다 = I will eat well (thank you for the food)."],
    ] },
  hangul: { hint: "Think about how and why Hangul was invented.",
    lesson: `# The story of Hangul\n\nBefore the 15th century, Koreans wrote with Chinese characters (**Hanja**), which took years to learn. **King Sejong the Great** and his scholars created a new alphabet, announced in **1446** under the name *Hunminjeongeum*, "the correct sounds for teaching the people".\n\nModern Hangul has **24 basic letters**: 14 consonants and 10 vowels. The consonant shapes picture the mouth and tongue (ㄱ the tongue touching the back of the mouth, ㅁ the closed lips). The vowels are built from three ideas: a dot for heaven, a flat line for earth and a standing line for a person.\n\nLetters are grouped into **syllable blocks**: 한 = ㅎ + ㅏ + ㄴ. South Korea celebrates Hangul Day on 9 October.`,
    items: [
      ["Who created Hangul?", "King Sejong the Great", ["King Gwanggaeto", "Admiral Yi Sun-sin", "Emperor Gojong"], "King Sejong and his scholars created the alphabet."],
      ["In which year was Hangul announced?", "1446", ["1066", "1776", "1910"], "Hunminjeongeum was published in 1446."],
      ["How many basic letters does modern Hangul have?", "24 (14 consonants and 10 vowels)", ["26", "46", "50"], "There are 24 basic letters, plus doubled and combined ones."],
      ["How are Hangul letters arranged when writing?", "In square syllable blocks", ["In one long line like English", "Only from top to bottom, one letter per line", "As pictures of objects"], "한국 = two blocks: 한 + 국."],
      ["What do the shapes of consonants like ㄱ and ㅁ represent?", "The mouth and tongue when saying them", ["Animals", "Chinese number characters", "Stars"], "ㄱ shows the tongue at the back of the mouth; ㅁ the closed mouth."],
      ["What three ideas are the vowel strokes based on?", "Heaven, earth and a person", ["Fire, water and wood", "Sun, moon and stars", "Mountain, river and sea"], "A dot (heaven), a flat line (earth) and a standing line (a person)."],
      ["How did Koreans mostly write before Hangul?", "With Chinese characters (Hanja)", ["With Latin letters", "With Japanese kana", "With Mongolian script"], "Hanja are still seen in some names and newspapers."],
      ["How many letters make up the block 한?", "3 (ㅎ, ㅏ, ㄴ)", ["1", "2", "4"], "한 = ㅎ (h) + ㅏ (a) + ㄴ (n)."],
      ["Which of these is a vowel letter?", "ㅏ", ["ㄱ", "ㄴ", "ㅁ"], "ㅏ is the vowel a; the others are consonants."],
    ] },
};

export const LANG = makeLang({
  code: "ko", tag: TAG, name: "Korean", bank: BANK, romName: "Revised Romanization",
  tips: [
    "**Writing:** Hangul letters are grouped into square syllable blocks: 한 = ㅎ + ㅏ + ㄴ. The romanisation in brackets uses the official Revised Romanization.",
    "**Pronunciation:** Korean has no strong word stress. Say each syllable evenly, and copy the speaker's melody.",
    "**Two number systems:** native Korean numbers (하나, 둘, 셋) for counting things, hours and age; Sino-Korean numbers (일, 이, 삼) for dates, money and minutes.",
  ],
  topicTip: (t) => ({
    family: "**Culture:** Korean has different words for older and younger brothers and sisters, and they even depend on whether the speaker is a boy or a girl. Here we practise the words that don't change.",
    greetings: "**Culture:** 안녕하세요 is polite enough for almost anyone. With close friends, just say 안녕.",
    days: "**Pattern:** every day ends in 요일 (day of the week). 월 moon, 화 fire, 수 water, 목 wood, 금 metal, 토 earth, 일 sun.",
    months: "**Easy:** months are Sino-Korean number + 월: 일월 (1), 이월 (2)... Two change slightly: 유월 (June) and 시월 (October).",
    colors: "**Grammar:** 색 means colour, so 빨간색 is literally 'red colour'.",
    food: "**Culture:** before eating, Koreans say 잘 먹겠습니다 (I will eat well) and afterwards 잘 먹었습니다.",
  }[t] || ""),
  numWord: sinoWord,
  numHint: (n) => (n <= 10 ? "일, 이, 삼, 사, 오, 육, 칠, 팔, 구, 십." : "Build it like a sum: (tens digit) 십 (ones digit). 34 = 삼 십 사."),
  numExplain: (n) => (n > 10 && n < 100 ? `${n} = ${Math.floor(n / 10) > 1 ? SINO[Math.floor(n / 10)] + " × " : ""}십${n % 10 ? " + " + SINO[n % 10] : ""}.` : ""),
  numLesson: (max) => `# Sino-Korean numbers${max ? ` (to ${max})` : ""}\n\nThese numbers come from Chinese. They are used for dates, money, minutes, phone numbers and floors: 1 일 (il), 2 이 (i), 3 삼 (sam), 4 사 (sa), 5 오 (o), 6 육 (yuk), 7 칠 (chil), 8 팔 (pal), 9 구 (gu), 10 십 (sip).\n\n${max > 10 ? "Bigger numbers are built like a sum: 11 = 십일 (10 + 1), 20 = 이십 (2 × 10), 34 = 삼십사 (3 × 10 + 4). 100 = 백 (baek).\n\n" : ""}In this course the romanisation of a whole number is written syllable by syllable (sam-sip-sa). In real speech some sounds link together: 십일 sounds like *si-bil*.\n\nFor counting objects and people, Koreans use the other set, the native Korean numbers (하나, 둘, 셋...).`,
  cloze: CLOZE, sentences: SENTENCES, readings: READINGS, trans: TRANS, facts: FACTS, tables: TABLES,
  orderTip: "Korean order: topic or subject first, time and place next, object, and the verb at the very end. Particles stick to the word before them.",
  orderLesson: `# Korean word order\n\nThe verb always comes **last**: *저는 사과를 먹어요* = I apple eat.\n\nParticles come **after** the word they mark (저**는**, 사과**를**), so they tell you each word's job. The usual order is topic, then time, then place, then object, then verb: *저는 내일 도서관에서 책을 읽어요*.\n\nTo ask a yes/no question you don't change the order: raise your voice at the end, and write a question mark.\n\nKorean puts spaces between words (not between every syllable), and the particle is written attached to its word.`,
  readingLesson: `# Reading Korean\n\nRead slowly, one syllable block at a time. Find the verb at the end of each sentence first: -요 endings are present tense, and **-았어요 / -었어요** are past tense (갔어요 went, 먹었어요 ate).\n\nParticles help you find who does what: 는 / 은 topic, 가 / 이 subject, 를 / 을 object, 에 to / at, 에서 at (where something happens).\n\nNative numbers are used for age and hours: 열 살 (10 years old), 일곱 시 (7 o'clock).`,
  translateLesson: `# Translating Korean\n\nKorean often leaves out *I* or *you* when it's clear from context: *한국어를 공부해요* can mean I study / you study Korean.\n\nVerb endings carry the tense: -아요 / -어요 (present), -았어요 / -었어요 (past). **-고 싶어요** means *want to*, and **주세요** means *please give me*.\n\nTranslate the meaning, not word by word: *고양이를 좋아해요* = I like cats.`,
});

/* -------------------------------------------------------------- skills */
const S = (id, name, grade, topic, gen, params, extra = {}) => ({ id: "lang-ko-" + id, name, grade, category: "korean", topic, gen, params: { lang: "ko", ...params }, ...extra });
export const SKILLS = [
  S("pk-colors", "Colours in Korean", "prek", "First words", "lang.picture", { topics: ["colors"] }, { keywords: ["색", "hangul"] }),
  S("pk-animals", "Animals in Korean", "prek", "First words", "lang.picture", { topics: ["animals"] }, { keywords: ["동물"] }),
  S("k-family", "Family words in Korean", "k", "First words", "lang.picture", { topics: ["family"] }),
  S("k-food", "Food in Korean", "k", "First words", "lang.picture", { topics: ["food"] }),
  S("g1-greetings", "Greetings in Korean", "1", "Greetings", "lang.vocab", { topics: ["greetings"] }, { keywords: ["annyeonghaseyo", "gamsahamnida"] }),
  S("g1-sino10", "Sino-Korean numbers 1-10", "1", "Numbers", "lang.numbers", { max: 10 }, { keywords: ["il i sam"] }),
  S("g2-native", "Native Korean numbers", "2", "Numbers", "lang.table", { table: "native" }, { keywords: ["hana dul set"] }),
  S("g2-vowels", "Hangul vowels", "2", "Writing system", "lang.table", { table: "vowels" }, { keywords: ["hangul"] }),
  S("g3-consonants", "Hangul consonants", "3", "Writing system", "lang.table", { table: "consonants" }, { keywords: ["hangul"] }),
  S("g3-body-clothes", "Body and clothes in Korean", "3", "Vocabulary", "lang.vocab", { topics: ["body", "clothes"] }),
  S("g4-sino100", "Sino-Korean numbers to 100", "4", "Numbers", "lang.numbers", { max: 100 }),
  S("g4-calendar", "Days and months in Korean", "4", "Calendar", "lang.vocab", { topics: ["days", "months"] }),
  S("g5-read-words", "Read Hangul words", "5", "Writing system", "lang.table", { table: "words" }, { keywords: ["romanization"] }),
  S("g5-match", "Match Korean words to meanings", "5", "Vocabulary review", "lang.match", { topics: ["animals", "food", "nature", "transport", "colors"] }),
  S("g6-school-town", "School, home and town in Korean", "6", "Vocabulary", "lang.vocab", { topics: ["classroom", "house", "places"] }),
  S("g6-particles", "Korean particles 은/는, 이/가, 을/를", "6", "Grammar", "lang.cloze", { bank: "particles" }),
  S("g7-verbs", "Polite verbs: -아요 / -어요", "7", "Verbs", "lang.cloze", { bank: "verbs" }),
  S("g7-actions", "Verbs, time and question words in Korean", "7", "Vocabulary", "lang.vocab", { topics: ["actions", "time", "questions"] }),
  S("g8-sentences", "Build Korean sentences", "8", "Sentences", "lang.order", { set: "basic" }),
  S("g9-reading", "Read short Korean texts", "9", "Reading", "lang.reading", { set: "passage" }),
  S("g10-translate", "Translate Korean sentences", "10", "Translation", "lang.translate", {}),
  S("g11-culture", "Korean language and culture", "11", "Culture", "lang.facts", { bank: "culture" }),
  S("g12-politeness", "Polite and casual Korean", "12", "Culture", "lang.facts", { bank: "politeness" }),
  S("c-hangul", "The story of Hangul", "college", "Writing system", "lang.facts", { bank: "hangul" }),
];
