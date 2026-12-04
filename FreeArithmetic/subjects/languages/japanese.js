// FreeArithmetic Languages: Japanese (ja-JP). Kana-first, with romaji support and kanji as a bonus.
import { parseBank, acceptList, say, choose, L, strip } from "./common.js";

const TAG = "ja-JP";
// kana / romaji / kanji (optional)
const BANK = parseBank(`
red=あか/aka/赤
blue=あお/ao/青
green=みどり/midori/緑
yellow=きいろ/kiiro/黄色
black=くろ/kuro/黒
white=しろ/shiro/白
orange=オレンジ/orenji
purple=むらさき/murasaki/紫
brown=ちゃいろ/chairo/茶色
pink=ピンク/pinku
gray=はいいろ/haiiro/灰色
dog=いぬ/inu/犬
cat=ねこ/neko/猫
bird=とり/tori/鳥
fish=さかな/sakana/魚
horse=うま/uma/馬
cow=うし/ushi/牛
pig=ぶた/buta/豚
duck=あひる/ahiru
rabbit=うさぎ/usagi
mouse=ねずみ/nezumi
lion=ライオン/raion
elephant=ぞう/zou/象
bear=くま/kuma/熊
frog=かえる/kaeru
monkey=さる/saru/猿
snake=へび/hebi/蛇
sheep=ひつじ/hitsuji/羊
chicken=にわとり/niwatori/鶏
tiger=とら/tora/虎
turtle=かめ/kame/亀
mother=おかあさん/okaasan/お母さん
father=おとうさん/otousan/お父さん
brother=おにいさん/oniisan/お兄さん @older brother
sister=おねえさん/oneesan/お姉さん @older sister
grandmother=おばあさん/obaasan
grandfather=おじいさん/ojiisan
baby=あかちゃん/akachan/赤ちゃん
family=かぞく/kazoku/家族
son=むすこ/musuko/息子
daughter=むすめ/musume/娘
uncle=おじさん/ojisan
aunt=おばさん/obasan
eye=め/me/目
ear=みみ/mimi/耳
nose=はな/hana/鼻
mouth=くち/kuchi/口
hand=て/te/手
foot=あし/ashi/足 @foot / leg
arm=うで/ude/腕
tooth=は/ha/歯
head=あたま/atama/頭
face=かお/kao/顔
hello=こんにちは/konnichiwa
goodbye=さようなら/sayounara
goodmorning=おはよう/ohayou
goodnight=おやすみ/oyasumi
please=おねがいします/onegaishimasu
thanks=ありがとう/arigatou
welcome=どういたしまして/douitashimashite
yes=はい/hai
no=いいえ/iie
excuse=すみません/sumimasen
seeyou=またね/matane
howareyou=おげんきですか/ogenki desu ka
nicetomeet=はじめまして/hajimemashite
book=ほん/hon/本
pencil=えんぴつ/enpitsu/鉛筆
pen=ペン/pen
notebook=ノート/nooto
chair=いす/isu/椅子
door=ドア/doa
paper=かみ/kami/紙
backpack=ランドセル/randoseru @school backpack
ruler=じょうぎ/jougi/定規
computer=パソコン/pasokon
school=がっこう/gakkou/学校
table=つくえ/tsukue/机 @desk
window=まど/mado/窓
apple=りんご/ringo
banana=バナナ/banana
bread=パン/pan
milk=ぎゅうにゅう/gyuunyuu/牛乳
water=みず/mizu/水
egg=たまご/tamago/卵
cheese=チーズ/chiizu
orange_f=みかん/mikan @mandarin orange
strawberry=いちご/ichigo
grape=ぶどう/budou
tomato=トマト/tomato
carrot=にんじん/ninjin
potato=じゃがいも/jagaimo
meat=にく/niku/肉
rice=ごはん/gohan/ご飯 @cooked rice / meal
soup=みそしる/misoshiru/味噌汁 @miso soup
cake=ケーキ/keeki
icecream=アイスクリーム/aisukuriimu
juice=ジュース/juusu
coffee=コーヒー/koohii
monday=げつようび/getsuyoubi/月曜日
tuesday=かようび/kayoubi/火曜日
wednesday=すいようび/suiyoubi/水曜日
thursday=もくようび/mokuyoubi/木曜日
friday=きんようび/kinyoubi/金曜日
saturday=どようび/doyoubi/土曜日
sunday=にちようび/nichiyoubi/日曜日
january=いちがつ/ichigatsu/一月
february=にがつ/nigatsu/二月
march=さんがつ/sangatsu/三月
april=しがつ/shigatsu/四月
may=ごがつ/gogatsu/五月
june=ろくがつ/rokugatsu/六月
july=しちがつ/shichigatsu/七月
august=はちがつ/hachigatsu/八月
september=くがつ/kugatsu/九月
october=じゅうがつ/juugatsu/十月
november=じゅういちがつ/juuichigatsu/十一月
december=じゅうにがつ/juunigatsu/十二月
hot=あつい/atsui/暑い
cold=さむい/samui/寒い
sunny=はれ/hare/晴れ @sunny weather
raining=あめ/ame/雨 @rain
snowing=ゆき/yuki/雪 @snow
windy=かぜ/kaze/風 @wind
cloudy=くもり/kumori/曇り @cloudy weather
shirt=シャツ/shatsu
pants=ズボン/zubon
dress=ワンピース/wanpiisu
shoe=くつ/kutsu/靴
sock=くつした/kutsushita/靴下
hat=ぼうし/boushi/帽子
coat=コート/kooto
scarf=マフラー/mafuraa
glove=てぶくろ/tebukuro/手袋
skirt=スカート/sukaato
house=いえ/ie/家
bed=ベッド/beddo
kitchen=だいどころ/daidokoro/台所
bedroom=しんしつ/shinshitsu/寝室
bathroom=おふろ/ofuro/お風呂 @bath
garden=にわ/niwa/庭
room=へや/heya/部屋
city=まち/machi/町 @town
hospital=びょういん/byouin/病院
park=こうえん/kouen/公園
store=みせ/mise/店
restaurant=レストラン/resutoran
library=としょかん/toshokan/図書館
street=みち/michi/道 @road
airport=くうこう/kuukou/空港
sun=たいよう/taiyou/太陽
moon=つき/tsuki/月
star=ほし/hoshi/星
tree=き/ki/木
flower=はな/hana/花
sea=うみ/umi/海
mountain=やま/yama/山
river=かわ/kawa/川
sky=そら/sora/空
car=くるま/kuruma/車
bus=バス/basu
train=でんしゃ/densha/電車
plane=ひこうき/hikouki/飛行機
bicycle=じてんしゃ/jitensha/自転車
boat=ふね/fune/船
boy=おとこのこ/otokonoko/男の子
girl=おんなのこ/onnanoko/女の子
man=おとこのひと/otoko no hito/男の人
woman=おんなのひと/onna no hito/女の人
eat=たべる/taberu/食べる
drink=のむ/nomu/飲む
speak=はなす/hanasu/話す
sleep=ねる/neru/寝る
run=はしる/hashiru/走る
read=よむ/yomu/読む
write=かく/kaku/書く
play=あそぶ/asobu/遊ぶ
sing=うたう/utau/歌う
dance=おどる/odoru/踊る
live=すむ/sumu/住む
swim=およぐ/oyogu/泳ぐ
today=きょう/kyou/今日
tomorrow=あした/ashita/明日
yesterday=きのう/kinou/昨日
now=いま/ima/今
always=いつも/itsumo
week=しゅう/shuu/週
year=とし/toshi/年
what=なに/nani/何
who=だれ/dare/誰
where=どこ/doko
when=いつ/itsu
why=どうして/doushite
how=どう/dou
howmany=いくつ/ikutsu
`, "ja");

/* ------------------------------------------------------------ kana tables */
export const KANA_ROWS = [
  ["a", "あいうえお", "アイウエオ", "a i u e o"], ["k", "かきくけこ", "カキクケコ", "ka ki ku ke ko"], ["s", "さしすせそ", "サシスセソ", "sa shi su se so"],
  ["t", "たちつてと", "タチツテト", "ta chi tsu te to"], ["n", "なにぬねの", "ナニヌネノ", "na ni nu ne no"], ["h", "はひふへほ", "ハヒフヘホ", "ha hi fu he ho"],
  ["m", "まみむめも", "マミムメモ", "ma mi mu me mo"], ["y", "やゆよ", "ヤユヨ", "ya yu yo"], ["r", "らりるれろ", "ラリルレロ", "ra ri ru re ro"],
  ["w", "わをん", "ワヲン", "wa wo n"], ["g", "がぎぐげご", "ガギグゲゴ", "ga gi gu ge go"], ["z", "ざじずぜぞ", "ザジズゼゾ", "za ji zu ze zo"],
  ["d", "だでど", "ダデド", "da de do"], ["b", "ばびぶべぼ", "バビブベボ", "ba bi bu be bo"], ["p", "ぱぴぷぺぽ", "パピプペポ", "pa pi pu pe po"],
];
const KANA = []; // {h, k, rom, row}
for (const [row, h, k, r] of KANA_ROWS) { const rs = r.split(" "); [...h].forEach((c, i) => KANA.push({ h: c, k: k[i], rom: rs[i], row })); }
const H2R = Object.fromEntries(KANA.map((x) => [x.h, x.rom]));
Object.assign(H2R, { "ぢ": "ji", "づ": "zu" });
const SMALL = { "ゃ": "ya", "ゅ": "yu", "ょ": "yo" };
const toHira = (s) => [...s].map((c) => { const cp = c.codePointAt(0); return cp >= 0x30a1 && cp <= 0x30f6 ? String.fromCodePoint(cp - 0x60) : c; }).join("");
// Hepburn-style romaji (long vowels written double: ou, uu, ー repeats the vowel).
export function romaji(s) {
  const h = toHira(s);
  let out = "", gem = false;
  const chars = [...h];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i], nx = chars[i + 1];
    if (c === "っ") { gem = true; continue; }
    if (c === "ー") { out += out.slice(-1); continue; }
    if (c === " " || c === "　") { out += " "; continue; }
    let syl = H2R[c];
    if (syl === undefined) { out += c; continue; }
    if (nx && SMALL[nx]) {
      const base = syl.slice(0, -1);
      syl = /^(sh|ch|j)$/.test(base) ? base + SMALL[nx].slice(1) : base + SMALL[nx];
      i++;
    }
    if (gem) { out += syl.startsWith("ch") ? "t" : syl.charAt(0); gem = false; }
    out += syl;
  }
  return out;
}
const romVariants = (r) => {
  const b = r.replace(/\s+/g, " ").trim();
  const nb = b.replace(/ /g, "");
  const mac = (x) => x.replace(/ou/g, "ō").replace(/oo/g, "ō").replace(/uu/g, "ū").replace(/aa/g, "ā").replace(/ii/g, "ī").replace(/ee/g, "ē");
  return [b, nb, mac(b), mac(nb)];
};

/* --------------------------------------------------------------- numbers */
const ONES = ["", "いち", "に", "さん", "よん", "ご", "ろく", "なな", "はち", "きゅう"];
const ONES_ALT = { 4: "し", 7: "しち", 9: "く" };
const KJ = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
function numKana(n, alt = false) {
  if (n === 0) return "ゼロ";
  if (n === 100) return "ひゃく";
  const t = Math.floor(n / 10), u = n % 10;
  const uw = alt && ONES_ALT[u] ? ONES_ALT[u] : ONES[u];
  return (t ? (t === 1 ? "" : ONES[t]) + "じゅう" : "") + uw;
}
function numKanji(n) {
  if (n === 0) return "零";
  if (n === 100) return "百";
  const t = Math.floor(n / 10), u = n % 10;
  return (t ? (t === 1 ? "" : KJ[t]) + "十" : "") + KJ[u];
}

/* ----------------------------------------------------------------- verbs */
const VERBS = [
  ["たべる", "食べる", "to eat", "ru"], ["みる", "見る", "to see / to watch", "ru"], ["ねる", "寝る", "to sleep", "ru"], ["おきる", "起きる", "to get up", "ru"],
  ["あける", "開ける", "to open", "ru"], ["おしえる", "教える", "to teach", "ru"], ["かりる", "借りる", "to borrow", "ru"], ["でかける", "出かける", "to go out", "ru"],
  ["のむ", "飲む", "to drink", "u"], ["よむ", "読む", "to read", "u"], ["かく", "書く", "to write", "u"], ["はなす", "話す", "to speak", "u"],
  ["きく", "聞く", "to listen", "u"], ["いく", "行く", "to go", "u"], ["かう", "買う", "to buy", "u"], ["まつ", "待つ", "to wait", "u"],
  ["あそぶ", "遊ぶ", "to play", "u"], ["およぐ", "泳ぐ", "to swim", "u"], ["かえる", "帰る", "to go home", "u"], ["はしる", "走る", "to run", "u"],
  ["うたう", "歌う", "to sing", "u"], ["つくる", "作る", "to make", "u"], ["すむ", "住む", "to live", "u"], ["とる", "撮る", "to take (a photo)", "u"],
  ["する", "", "to do", "irr"], ["くる", "来る", "to come", "irr"], ["べんきょうする", "勉強する", "to study", "irr"],
].map(([inf, kanji, en, cls]) => ({ inf, kanji, en, cls, rom: romaji(inf) }));
const I_ROW = { "う": "い", "く": "き", "ぐ": "ぎ", "す": "し", "つ": "ち", "ぬ": "に", "ぶ": "び", "む": "み", "る": "り" };
const TE_U = { "う": "って", "つ": "って", "る": "って", "む": "んで", "ぶ": "んで", "ぬ": "んで", "く": "いて", "ぐ": "いで", "す": "して" };
function masuStem(v) {
  if (v.cls === "ru") return v.inf.slice(0, -1);
  if (v.cls === "irr") return v.inf.endsWith("くる") ? v.inf.slice(0, -2) + "き" : v.inf.slice(0, -2) + "し";
  return v.inf.slice(0, -1) + I_ROW[v.inf.slice(-1)];
}
const FORM_END = { masu: "ます", masen: "ません", mashita: "ました", masendeshita: "ませんでした" };
function conjKana(v, form) {
  if (form === "te") {
    if (v.cls === "ru") return v.inf.slice(0, -1) + "て";
    if (v.cls === "irr") return masuStem(v) + "て";
    if (v.inf === "いく") return "いって";
    return v.inf.slice(0, -1) + TE_U[v.inf.slice(-1)];
  }
  return masuStem(v) + FORM_END[form];
}
function kanjiForm(v, kanaForm) {
  if (!v.kanji) return "";
  let s = 0;
  while (s < v.inf.length && s < v.kanji.length && v.inf[v.inf.length - 1 - s] === v.kanji[v.kanji.length - 1 - s]) s++;
  const prefix = v.inf.length - s;
  return v.kanji.slice(0, v.kanji.length - s) + kanaForm.slice(prefix);
}
const FORM_NAME = { masu: "polite present (-masu)", masen: "polite negative (-masen)", mashita: "polite past (-mashita)", masendeshita: "polite past negative (-masen deshita)", te: "te-form" };
const FORM_EN = { masu: "do / will do", masen: "don't / won't", mashita: "did", masendeshita: "didn't", te: "connecting form" };

/* ------------------------------------------------------------------ time */
const HOURS = ["", "いちじ", "にじ", "さんじ", "よじ", "ごじ", "ろくじ", "しちじ", "はちじ", "くじ", "じゅうじ", "じゅういちじ", "じゅうにじ"];
const FUN = { 5: "ごふん", 10: "じゅっぷん", 15: "じゅうごふん", 20: "にじゅっぷん", 25: "にじゅうごふん", 35: "さんじゅうごふん", 40: "よんじゅっぷん", 45: "よんじゅうごふん", 50: "ごじゅっぷん", 55: "ごじゅうごふん" };
const timePhrase = (h, m) => `${HOURS[h]}${m === 0 ? "" : " " + (m === 30 ? "はん" : FUN[m])} です。`;

/* --------------------------------------------------------- banks of text */
const CLOZE = {
  particles: {
    prompt: "Choose the particle that completes the sentence.", showEn: true,
    hint: "は topic · を object · に time / destination / place where something is · で place of action / means · と with · の of / 's · も also · か question",
    lesson: `# Particles\n\nJapanese uses small words called **particles** after a word to show its job in the sentence. Word order is flexible, but the verb comes last.\n\n**は** (wa) marks the topic: *わたしは がくせいです* = As for me, I am a student.\n**を** (o) marks the object: *パンを たべます* = I eat bread.\n**に** marks a time, a destination, or where something exists: *しちじに おきます*, *がっこうに いきます*.\n**で** marks where an action happens or the means: *としょかんで よみます*, *バスで いきます*.\n**と** = with / and, **の** = of / 's, **も** = also, **か** at the end makes a question.\n\nThe particle は is written with the kana *ha* but pronounced *wa*; を is pronounced *o*.`,
    items: [
      ["わたし ___ がくせいです。", "は", ["を", "で", "へ"], "I am a student.", "**は** (wa) marks the topic: as for me..."],
      ["まいあさ パン ___ たべます。", "を", ["に", "へ", "の"], "I eat bread every morning.", "**を** (o) marks the thing you eat: the object."],
      ["がっこう ___ いきます。", "に", ["を", "で", "の"], "I go to school.", "**に** marks the destination (へ is also possible).", ["へ"]],
      ["としょかん ___ ほんを よみます。", "で", ["を", "へ", "が"], "I read books at the library.", "**で** marks the place where an action happens."],
      ["ともだち ___ えいがを みます。", "と", ["を", "で", "へ"], "I watch a film with a friend.", "**と** means *with* a person."],
      ["これは わたし ___ ほんです。", "の", ["を", "に", "で"], "This is my book.", "**の** links nouns: わたしの = my."],
      ["ねこ ___ すきです。", "が", ["に", "で", "へ"], "I like cats.", "すき (liked) takes **が** for the thing you like."],
      ["つくえの うえ ___ ねこが います。", "に", ["を", "で", "へ"], "There is a cat on the desk.", "Where something exists: **に** + います / あります."],
      ["たなかさんは がくせいです。わたし ___ がくせいです。", "も", ["を", "に", "で"], "Mr Tanaka is a student. I am a student too.", "**も** means *also* and replaces は."],
      ["これは なんです ___ 。", "か", ["を", "に", "が"], "What is this?", "**か** at the end turns a sentence into a question."],
      ["しちじ ___ おきます。", "に", ["を", "で", "が"], "I get up at seven.", "Clock times take **に**."],
      ["バス ___ がっこうに いきます。", "で", ["を", "に", "へ"], "I go to school by bus.", "The means of doing something takes **で**."],
    ],
  },
};
const SENTENCES = {
  basic: [
    ["わたしは がくせい です。", "I am a student."], ["ねこが すき です。", "I like cats."], ["これは わたしの ほん です。", "This is my book."],
    ["わたしの いぬは ちいさい です。", "My dog is small."], ["でんしゃで がっこうに いきます。", "I go to school by train.", ["がっこうに でんしゃで いきます。"]], ["きのう すしを たべました。", "Yesterday I ate sushi.", ["すしを きのう たべました。"]],
    ["としょかんで ほんを よみます。", "I read books at the library.", ["ほんを としょかんで よみます。"]], ["まいにち にほんごを べんきょうします。", "I study Japanese every day.", ["にほんごを まいにち べんきょうします。"]],
    ["しちじに あさごはんを たべます。", "I eat breakfast at seven.", ["あさごはんを しちじに たべます。"]], ["あした ともだちと こうえんに いきます。", "Tomorrow I will go to the park with a friend.", ["あした こうえんに ともだちと いきます。", "ともだちと あした こうえんに いきます。"]],
    ["にほんの なつは とても あつい です。", "Summer in Japan is very hot."], ["あなたの なまえは なん ですか。", "What is your name?"],
  ],
};
const READINGS = {
  passage: [
    { title: "わたしの かぞく", text: ["わたしは ゆいです。じゅっさいです。", "かぞくは よにんです。ちちと ははと おとうとが います。", "ちちは いしゃです。ははは せんせいです。", "おとうとは ろくさいです。いぬが すきです。"],
      qs: [["How old is Yui?", "Ten", ["Six", "Four", "Twelve"], "じゅっさい = ten years old."],
        ["How many people are in her family?", "Four", ["Three", "Five", "Six"], "かぞくは よにん = four people."],
        ["What is her mother's job?", "Teacher", ["Doctor", "Student", "Cook"], "ははは せんせいです = my mother is a teacher."]] },
    { title: "にちようび", text: ["にちようびに ともだちと こうえんに いきました。", "こうえんで サッカーを しました。", "それから レストランで ラーメンを たべました。", "とても たのしかったです。"],
      qs: [["When did this happen?", "On Sunday", ["On Monday", "On Saturday", "Yesterday evening"], "にちようび = Sunday."],
        ["What did they play in the park?", "Football (soccer)", ["Tennis", "Baseball", "Basketball"], "サッカー = soccer."],
        ["What did they eat?", "Ramen", ["Sushi", "Curry", "Bread"], "ラーメンを たべました = ate ramen."]] },
    { title: "がっこうの いちにち", text: ["わたしは まいあさ しちじに おきます。", "はちじに でんしゃで がっこうに いきます。", "ひるごはんは きょうしつで たべます。", "よじに うちに かえります。"],
      qs: [["What time does the writer get up?", "At seven", ["At eight", "At four", "At six"], "しちじに おきます = get up at seven."],
        ["How does the writer go to school?", "By train", ["By bus", "On foot", "By bicycle"], "でんしゃで = by train."],
        ["Where does the writer eat lunch?", "In the classroom", ["At home", "In a restaurant", "In the park"], "きょうしつで = in the classroom."]] },
  ],
};
const TRANS = [
  ["わたしは にほんごを はなします。", "I speak Japanese.", ["わたしは にほんごを はなしました。", "わたしは にほんごを はなしません。"], ["I spoke Japanese.", "Japanese speaks me."], "はなします is the polite present: I speak / will speak."],
  ["きのう えいがを みませんでした。", "I didn't watch a film yesterday.", ["きのう えいがを みました。", "あした えいがを みません。"], ["I watched a film yesterday.", "I will watch a film tomorrow."], "-ませんでした is the polite past negative."],
  ["ねこが すきです。", "I like cats.", ["ねこは きらいです。", "ねこが います。"], ["The cat likes me.", "There is a cat."], "すき = liked; the thing liked takes が."],
  ["としょかんは どこですか。", "Where is the library?", ["としょかんは なんですか。", "としょかんに いきます。"], ["What is the library?", "When is the library open?"], "どこ = where; か makes a question."],
  ["いっしょに たべましょう。", "Let's eat together.", ["いっしょに たべました。", "ひとりで たべます。"], ["We ate together.", "Please eat alone."], "-ましょう means *let's*."],
  ["みずを ください。", "Water, please.", ["みずが あります。", "みずを のみました。"], ["I drank water.", "Is there any water?"], "〜を ください = please give me..."],
  ["にほんに いきたいです。", "I want to go to Japan.", ["にほんに いきました。", "にほんから きました。"], ["I went to Japan.", "I came from Japan."], "-たい = want to (do)."],
  ["でんしゃは なんじに きますか。", "What time does the train come?", ["でんしゃは どこに ありますか。", "でんしゃで きました。"], ["Where is the train?", "I came by train."], "なんじ = what time."],
];
const FACTS = {
  culture: { hint: "Think about everyday life in Japan.",
    lesson: `# Japanese language and culture\n\nJapanese is written with three scripts at once: **hiragana** for grammar and native words, **katakana** for foreign words and emphasis, and **kanji** (characters from Chinese) for the main meaning of many words.\n\nPoliteness matters: the *-masu* forms are polite, and people add **-san** after other people's names (never their own). Bowing is a common greeting.\n\nAt home and in some schools and temples, people take off their shoes at the entrance (the *genkan*).`,
    items: [
      ["Which script is used mainly for foreign words like コーヒー?", "Katakana", ["Hiragana", "Kanji", "Romaji"], "Katakana writes loanwords such as コーヒー (coffee)."],
      ["What do you add after someone else's name to be polite?", "-san", ["-chan for everyone", "-desu", "-masu"], "たなかさん = Mr / Ms Tanaka. Never use -san for yourself."],
      ["What do people usually do at the entrance of a Japanese home?", "Take off their shoes", ["Ring a bell", "Bow three times", "Wash their hands"], "Shoes are left in the genkan."],
      ["What is the capital of Japan?", "Tokyo", ["Kyoto", "Osaka", "Hiroshima"], "Tokyo (とうきょう) has been the capital since 1868."],
      ["What does «いただきます» express?", "Thanks before a meal", ["Goodbye", "Sorry for being late", "Good night"], "People say いただきます before eating and ごちそうさま after."],
      ["What does the Japanese name for Japan, にほん, mean?", "Origin of the sun", ["Land of mountains", "Island country", "Cherry blossom land"], "日本 = sun + origin: often translated 'land of the rising sun'."],
      ["What is «hanami»?", "Viewing cherry blossoms", ["A New Year soup", "A martial art", "A paper craft"], "In spring, families picnic under the sakura (はなみ)."],
      ["Where does the verb go in a Japanese sentence?", "At the end", ["At the beginning", "After the subject", "Anywhere"], "Japanese is verb-final: わたしは パンを たべます."],
    ] },
  keigo: { hint: "Polite Japanese changes the verb and the words used for people.",
    lesson: `# Keigo: polite Japanese\n\nJapanese has levels of politeness. Plain forms (たべる) are used with friends and family; **-masu** forms (たべます) with teachers, strangers and in shops.\n\n**Honorific** language (sonkeigo) raises the other person: いらっしゃる for *come / go / be*, めしあがる for *eat*.\n**Humble** language (kenjōgo) lowers yourself: まいる for *go / come*, いただく for *eat / receive*.\n\nShops and stations use very polite phrases such as いらっしゃいませ (welcome) and しょうしょう おまちください (please wait a moment).`,
    items: [
      ["Which form is polite enough for a teacher?", "たべます", ["たべる", "たべて", "たべろ"], "-ます forms are the standard polite style."],
      ["What do shop staff say when you enter?", "いらっしゃいませ", ["ただいま", "おやすみなさい", "いただきます"], "いらっしゃいませ = welcome (to our shop)."],
      ["What does «しょうしょう おまちください» mean?", "Please wait a moment", ["Please come in", "Thank you very much", "Excuse me for leaving"], "A very polite request heard in shops and on the phone."],
      ["Which word is the honorific (respectful) way to say 'eat'?", "めしあがる", ["いただく", "たべる", "のむ"], "めしあがる raises the person who eats; いただく is humble."],
      ["Which word is the humble way to say 'eat / receive'?", "いただく", ["めしあがる", "いらっしゃる", "くださる"], "いただく lowers yourself, so you use it for your own actions."],
      ["When do you say «ただいま»?", "When you come home", ["When you leave home", "Before eating", "When you meet someone new"], "ただいま = I'm home; the family answers おかえり."],
      ["What does «おつかれさまです» express?", "Thanks for your hard work", ["Good luck", "Happy birthday", "I'm sorry"], "Colleagues say it to each other at work and at the end of the day."],
      ["How do you say 'excuse me' to get someone's attention?", "すみません", ["さようなら", "おめでとう", "いってきます"], "すみません means excuse me, sorry and even thank you."],
    ] },
};

/* ------------------------------------------------------------- charts */
const YOON = "きゃ kya|きゅ kyu|きょ kyo|しゃ sha|しゅ shu|しょ sho|ちゃ cha|ちゅ chu|ちょ cho|にゃ nya|にゅ nyu|にょ nyo|ひゃ hya|ひゅ hyu|ひょ hyo|みゃ mya|みゅ myu|みょ myo|りゃ rya|りゅ ryu|りょ ryo|ぎゃ gya|ぎゅ gyu|ぎょ gyo|じゃ ja|じゅ ju|じょ jo|びゃ bya|びゅ byu|びょ byo|ぴゃ pya|ぴゅ pyu|ぴょ pyo";
const JA_TABLES = {
  kanjinum: {
    unit: "kanji", say: true,
    hint: "一 二 三 are one, two and three strokes; 十 is a cross; 百 hundred, 千 thousand, 万 ten thousand.",
    lesson: `# Number kanji\n\nJapanese numbers can be written with digits or with **kanji**: 一 (いち, 1), 二 (に, 2), 三 (さん, 3), 四 (よん, 4), 五 (ご, 5), 六 (ろく, 6), 七 (なな, 7), 八 (はち, 8), 九 (きゅう, 9), 十 (じゅう, 10).\n\nBigger units: 百 (ひゃく) = 100, 千 (せん) = 1,000, 万 (まん) = 10,000. Japanese counts large numbers in groups of four digits, so 10,000 has its own kanji.\n\nThe first three are easy to remember: one, two and three horizontal strokes. Kanji numbers are common on menus, price tags, calendars and in vertical writing.`,
    items: [["一", "ichi", "1", "いち"], ["二", "ni", "2", "に"], ["三", "san", "3", "さん"], ["四", "yon", "4", "よん"], ["五", "go", "5", "ご"], ["六", "roku", "6", "ろく"],
      ["七", "nana", "7", "なな"], ["八", "hachi", "8", "はち"], ["九", "kyuu", "9", "きゅう"], ["十", "juu", "10", "じゅう"], ["百", "hyaku", "100", "ひゃく"], ["千", "sen", "1000", "せん"], ["万", "man", "10000", "まん"]],
    modes: ["s2m", "s2m", "m2s", ["s2m", "m2s", "s2r"], ["listen", "r2s", "m2s"]],
    q: { s2m: (it) => `Which number does this kanji stand for?\n\n**${it[0]}**`, m2s: (it) => `Which kanji means **${it[2]}**?`, r2s: (it) => `Which kanji is read **${it[1]}**?` },
  },
  kanji: {
    unit: "kanji", say: false,
    hint: "Many simple kanji began as pictures: 山 shows three peaks, 川 flowing water, 木 a tree with branches and roots.",
    lesson: `# First kanji\n\n**Kanji** are characters that carry meaning. Many of the first ones began as simple pictures: **山** (mountain) shows three peaks, **川** (river) flowing water, **木** (tree) a trunk with branches, **日** (sun) and **月** (moon) the sun and the moon.\n\nThe days of the week use seven kanji: 月 moon, 火 fire, 水 water, 木 tree, 金 gold / money, 土 soil / earth and 日 sun.\n\nMost kanji have more than one reading depending on the word, so here you only practise their **meanings**. Others to learn: 人 person, 口 mouth, 目 eye, 手 hand, 大 big, 小 small, 上 up, 下 down, 中 middle.`,
    items: [["日", "", "sun / day"], ["月", "", "moon / month"], ["火", "", "fire"], ["水", "", "water"], ["木", "", "tree"], ["金", "", "gold / money"], ["土", "", "soil / earth"],
      ["山", "", "mountain"], ["川", "", "river"], ["人", "", "person"], ["口", "", "mouth"], ["目", "", "eye"], ["手", "", "hand"], ["大", "", "big"], ["小", "", "small"],
      ["上", "", "up / above"], ["下", "", "down / below"], ["中", "", "middle / inside"], ["田", "", "rice field"], ["男", "", "man"], ["女", "", "woman"], ["子", "", "child"]],
    modes: ["s2m", "s2m", "m2s", ["s2m", "m2s"], "m2s"],
  },
  counters: {
    unit: "word", say: true,
    hint: "ひとつ, ふたつ, みっつ, よっつ, いつつ, むっつ, ななつ, やっつ, ここのつ, とお.",
    lesson: `# Counting things: ひとつ, ふたつ, みっつ\n\nBesides いち, に, さん, Japanese has an older set of numbers for counting **things** in general, such as apples, ideas or boxes: ひとつ (1), ふたつ (2), みっつ (3), よっつ (4), いつつ (5), むっつ (6), ななつ (7), やっつ (8), ここのつ (9), とお (10).\n\nAll of them except とお end in **つ**. They are very handy when shopping: *りんごを みっつ ください* = three apples, please.\n\nAfter ten, Japanese switches back to the normal numbers with a counter word.`,
    items: [["ひとつ", "hitotsu", "1 thing"], ["ふたつ", "futatsu", "2 things"], ["みっつ", "mittsu", "3 things"], ["よっつ", "yottsu", "4 things"], ["いつつ", "itsutsu", "5 things"],
      ["むっつ", "muttsu", "6 things"], ["ななつ", "nanatsu", "7 things"], ["やっつ", "yattsu", "8 things"], ["ここのつ", "kokonotsu", "9 things"], ["とお", "too", "10 things"]],
    modes: ["s2m", "s2m", "m2s", ["s2m", "m2s", "s2r"], ["listen", "m2s"]],
  },
  yoon: {
    unit: "kana pair", say: true,
    hint: "A small ゃ, ゅ or ょ joins the kana before it into one syllable: き + ゃ = きゃ (kya).",
    lesson: `# Combined sounds (yōon)\n\nA kana from the *i* column (き, し, ち, に, ひ, み, り, ぎ, じ, び, ぴ) followed by a **small** ゃ, ゅ or ょ makes one syllable: き + ゃ = **きゃ** (kya), し + ゅ = **しゅ** (shu), ち + ょ = **ちょ** (cho).\n\nCompare the sizes: きや (ki-ya, two syllables) and きゃ (kya, one syllable). The small kana is about half the size.\n\nWatch the s, t and z rows: しゃ = sha, ちゃ = cha, じゃ = ja (not *sya*, *tya*, *zya*). You will meet these in words like **きょう** (today), **しゃしん** (photo) and **おちゃ** (tea).`,
    items: YOON.split("|").map((x) => x.split(" ")),
    modes: ["s2r", "s2r", "r2s", ["s2r", "r2s"], ["r2s", "listen2r"]],
  },
};

/* ---------------------------------------------------- the LANG interface */
const isKata = (s) => /^[ァ-ヶー]+$/.test(s);
const isHira = (s) => /^[ぁ-ゖ]+$/.test(s);
export const LANG = {
  code: "ja", tag: TAG, name: "Japanese", bank: BANK,
  tips: [
    "**Pronunciation:** Japanese has five pure vowels, a i u e o, always said the same way. Long vowels (おかあさん, コーヒー) are held twice as long, and the meaning can change: おばさん (aunt) vs おばあさん (grandmother).",
    "**Writing:** hiragana for native words and grammar, katakana for words from other languages, kanji for meaning. This course shows kana first with romaji to help you read.",
    "**Pitch:** Japanese uses pitch (high / low) rather than strong stress. Listen to the speaker and copy the melody.",
  ],
  topicTip: (t) => ({
    family: "**Culture:** おかあさん, おとうさん etc. are polite words for *someone's* family or for addressing your own. When talking about your own family to others, Japanese uses humbler words: はは (my mother), ちち (my father).",
    greetings: "**Culture:** こんにちは is written with は but pronounced *wa*. People often bow while greeting.",
    days: "**Kanji tip:** each day is named after a natural element: 月 moon, 火 fire, 水 water, 木 wood, 金 gold, 土 earth, 日 sun.",
    months: "**Easy:** months are just number + がつ: いちがつ (1), にがつ (2)... Watch out for しがつ (April), しちがつ (July) and くがつ (September).",
    colors: "**Grammar:** some colours are adjectives (あかい, あおい, しろい, くろい) and others are nouns used with の (みどりの, ちゃいろの).",
    food: "**Culture:** before eating, say いただきます; after the meal, ごちそうさまでした.",
  }[t] || ""),
  label: (e, level = 1) => (level <= 3 ? `${e.w} (${e.rom})` : level >= 5 && e.kanji ? `${e.kanji} (${e.w})` : e.w),
  sayText: (e) => e.w,
  accept: (e) => acceptList([e.w, ...e.alts, ...(e.kanji ? [e.kanji] : []), ...romVariants(e.rom)]),
  firstHint: (e) => `It starts with **${[...e.w][0]}** (${romaji([...e.w][0])}).`,
  lenHint: (e) => `It is written with ${[...e.w].length} kana.`,
  wordNote: (e) => `In romaji: *${e.rom}*${e.kanji ? `; in kanji: **${e.kanji}**` : ""}.`,
  typeNote: "You can type kana or romaji.",
  num: (n) => ({ w: `${numKana(n)} (${romaji(numKana(n))})`, say: numKana(n), kana: numKana(n) }),
  numAccept: (n) => acceptList([numKana(n), numKana(n, true), numKanji(n), ...romVariants(romaji(numKana(n))), ...romVariants(romaji(numKana(n, true))), `${numKana(n)} (${romaji(numKana(n))})`]),
  numHint: (n) => (n <= 10 ? "いち, に, さん, よん, ご, ろく, なな, はち, きゅう, じゅう." : "Build numbers like a sum: (tens digit) じゅう (ones digit). 34 = さん じゅう よん."),
  numExplain: (n) => (n > 10 && n < 100 ? `${n} = ${Math.floor(n / 10) > 1 ? ONES[Math.floor(n / 10)] + " × " : ""}じゅう${n % 10 ? " + " + ONES[n % 10] : ""}. In kanji: **${numKanji(n)}**.` : `In kanji: **${numKanji(n)}**.`),
  numLesson: (max) => `# Numbers in Japanese${max ? ` (to ${max})` : ""}\n\n1 いち (ichi), 2 に (ni), 3 さん (san), 4 よん / し (yon / shi), 5 ご (go), 6 ろく (roku), 7 なな / しち (nana / shichi), 8 はち (hachi), 9 きゅう / く (kyuu / ku), 10 じゅう (juu)\n\n${max > 10 ? "Bigger numbers are built like a sum: 11 = じゅういち (10 + 1), 20 = にじゅう (2 × 10), 34 = さんじゅうよん (3 × 10 + 4). 100 = ひゃく.\n\nIn kanji the same logic is very visible: 三十四 = three-ten-four.\n\n" : ""}Japanese often uses よん and なな because し sounds like the word for death and しち can be confused with いち.`,
  verbs: VERBS, conj: (v, tense, p, form) => conjKana(v, form), conjKana, kanjiForm, masuStem,
  isRegular: (v) => v.cls !== "irr", TENSES: { nonpast: "polite present", past: "polite past", te: "te-form" },
  verbPool(set, tense, level) {
    let vs = VERBS.filter((v) => (set === "ru" ? v.cls === "ru" : set === "u" ? v.cls === "u" : true));
    if (level <= 2) vs = vs.filter((v) => v.cls !== "irr" || level === 2);
    return vs;
  },
  personPool: () => [0],
  pronoun: (r, p, v, tense) => (tense === "te" ? "te" : tense === "past" ? r.pick(["mashita", "masendeshita"]) : r.pick(["masu", "masen"])),
  conjPrompt: (v, tense, form) => `Change **${v.inf}** (${v.rom}${v.kanji ? `, ${v.kanji}` : ""}: *${v.en}*) into the **${FORM_NAME[form]}**.`,
  conjAccept: (v, tense, p, form) => { const k = conjKana(v, form); return acceptList([k, kanjiForm(v, k), ...romVariants(romaji(k))]); },
  conjTypeNote: "You can type kana or romaji.",
  conjSteps(v, tense, p, form) {
    const k = conjKana(v, form), out = [];
    const cls = { ru: "a **ru-verb** (ichidan)", u: "a **u-verb** (godan)", irr: "**irregular**" }[v.cls];
    out.push(`**${v.inf}** is ${cls}.`);
    if (form === "te") {
      if (v.cls === "ru") out.push("Ru-verbs: drop **る** and add **て**.");
      else if (v.cls === "irr") out.push("する → して, くる → きて.");
      else if (v.inf === "いく") out.push("いく is the one exception: **いって**.");
      else out.push(`U-verbs change the last kana: **${v.inf.slice(-1)} → ${TE_U[v.inf.slice(-1)]}**.`);
    } else {
      out.push(v.cls === "ru" ? `Drop **る** to get the stem **${masuStem(v)}**.` : v.cls === "u" ? `Change the last kana to the *i* sound: **${v.inf.slice(-1)} → ${I_ROW[v.inf.slice(-1)]}**, stem **${masuStem(v)}**.` : `The stem is **${masuStem(v)}**.`);
      out.push(`Add **${FORM_END[form]}** (${FORM_EN[form]}).`);
    }
    out.push(`→ **${k}** (${romaji(k)})${kanjiForm(v, k) ? ` = ${kanjiForm(v, k)}` : ""} ${say(TAG, k)}`);
    return out;
  },
  conjHint: (v, tense) => (tense === "te" ? "う・つ・る → って; む・ぶ・ぬ → んで; く → いて; ぐ → いで; す → して; ru-verbs → て." : "Stem + ます (present), ません (negative), ました (past), ませんでした (past negative)."),
  conjHint2: (v) => (v.cls === "ru" ? "This is a ru-verb: just drop る." : v.cls === "u" ? (/[いえ]る$/.test(v.inf) ? "Careful: this verb ends in -eru / -iru but is a u-verb." : "This is a u-verb: change the last kana.") : "This verb is irregular."),
  conjDistract(v, tense, p, form) {
    const forms = tense === "te" ? [] : ["masu", "masen", "mashita", "masendeshita"].filter((f) => f !== form).map((f) => conjKana(v, f));
    const wrongCls = v.cls === "ru" ? { ...v, cls: "u" } : v.cls === "u" && /る$/.test(v.inf) ? { ...v, cls: "ru" } : null;
    if (wrongCls) forms.push(conjKana(wrongCls, form));
    if (tense === "te") forms.push(v.inf.slice(0, -1) + "て", masuStem(v) + "て", v.inf + "て", v.inf.slice(0, -1) + "って", v.inf.slice(0, -1) + "んで");
    else forms.push(v.inf + FORM_END[form]);
    return forms;
  },
  conjLesson: (p) => (p.tense === "te"
    ? `# The te-form\n\nThe te-form links actions (*たべて、ねます* = I eat and then sleep), makes requests (*みて ください* = please look) and builds the -ing form (*よんで います* = I am reading).\n\n**Ru-verbs:** drop る, add て: たべる → たべて.\n**U-verbs:** the ending decides:\n- う, つ, る → って (かう → かって, まつ → まって, つくる → つくって)\n- む, ぶ, ぬ → んで (よむ → よんで, あそぶ → あそんで)\n- く → いて (かく → かいて), ぐ → いで (およぐ → およいで)\n- す → して (はなす → はなして)\n\n**Exceptions:** いく → いって; する → して; くる → きて.`
    : `# Polite verb forms: -masu\n\nJapanese verbs don't change for *I, you, he* or *they*: the same form works for everyone. They change for **politeness**, **tense** and **negation**.\n\nMake the stem, then add an ending:\n\n**Ru-verbs** (most verbs ending in -eru / -iru): drop る: たべる → たべ\n**U-verbs:** change the last kana to the *i* sound: のむ → のみ, かく → かき, はなす → はなし\n**Irregular:** する → し, くる → き\n\nEndings: **ます** (do / will do), **ません** (don't), **ました** (did), **ませんでした** (didn't).\n\nSome u-verbs look like ru-verbs: かえる (go home), はしる (run). Learn them as exceptions.`),
  timePhrase, timeSteps: (h, m) => [`The hour is **${HOURS[h]}** (${h} + じ)${[4, 7, 9].includes(h) ? `: note the special reading for ${h}` : ""}.`, m === 0 ? "No minutes: just the hour." : m === 30 ? "Half past is **はん**." : `The minutes are **${FUN[m]}** (${m} + ふん / ぷん).`],
  timeHint: "Hour + じ, minutes + ふん / ぷん; :30 = はん. 4 o'clock = よじ, 7 = しちじ, 9 = くじ.",
  timeLesson: `# Telling time in Japanese\n\nAsk *いま なんじ ですか* (What time is it now?).\n\nHours: number + **じ**: いちじ, にじ, さんじ... with three special readings: **よじ** (4:00), **しちじ** (7:00), **くじ** (9:00).\n\nMinutes: number + **ふん** or **ぷん**: ごふん (5), じゅっぷん (10), じゅうごふん (15), にじゅっぷん (20). Half past is **はん**: さんじ はん = 3:30.\n\nAdd です at the end to be polite: *くじ じゅっぷん です* = It is 9:10.`,
  cloze: CLOZE, sentences: SENTENCES, readings: READINGS, trans: TRANS, facts: FACTS, tables: JA_TABLES,
  tokens: (t) => t.split(" "),
  orderTip: "Japanese order: topic (は) … object (を) … verb at the very end. Particles stick to the word before them.",
  orderLesson: `# Japanese word order\n\nThe verb (or です) always comes **last**: *わたしは パンを たべます* = I bread eat.\n\nParticles come **after** the word they mark: わたし**は**, パン**を**. Time words usually come early: *あした ともだちと こうえんに いきます*.\n\nTo ask a question, add **か** at the end: *なん ですか*. There is no need to change the word order.\n\nIn this course, words are separated by spaces to help you read; real Japanese text has no spaces.`,
  readingLesson: `# Reading Japanese\n\nThese texts use hiragana and katakana with spaces between words. Read slowly, saying each kana in your head.\n\nLook for particles: は shows the topic, を the object, に and で places and times. Verbs at the end tell you what happened: -ます (does), -ました (did).\n\nKatakana words are often English: サッカー, レストラン, ラーメン.`,
  translateLesson: `# Translating Japanese\n\nJapanese often leaves out the subject when it's clear: *にほんごを はなします* can mean I / we / they speak Japanese.\n\nVerb endings carry tense and politeness: -ます, -ません, -ました, -ませんでした, -ましょう (let's), -たい (want to).\n\nTranslate the meaning: *ねこが すきです* = I like cats (literally "cats are liked").`,
};

/* ---------------------------------------------------- kana generator */
const CONFUSE = { "シ": "ツ", "ツ": "シ", "ソ": "ン", "ン": "ソ", "さ": "き", "き": "さ", "ぬ": "め", "め": "ぬ", "わ": "れ", "れ": "わ", "る": "ろ", "ろ": "る", "は": "ほ", "ほ": "は", "ク": "ケ", "ケ": "ク", "ノ": "メ", "メ": "ノ", "い": "り", "り": "い" };
const KANA_LEVEL_ROWS = [["a", "k", "s"], ["a", "k", "s", "t", "n", "h"], ["a", "k", "s", "t", "n", "h", "m", "y", "r", "w"], KANA_ROWS.map((r) => r[0]), KANA_ROWS.map((r) => r[0])];
const kanaLesson = (script) => script === "kata"
  ? `# Katakana\n\nKatakana has the same sounds as hiragana but sharper, straighter shapes. It is used for words borrowed from other languages (コーヒー coffee, テレビ TV), foreign names, and sound effects.\n\nア イ ウ エ オ = a i u e o; カ キ ク ケ コ = ka ki ku ke ko; サ シ ス セ ソ = sa shi su se so.\n\nA long dash **ー** makes the vowel long: コーヒー = ko-o-hi-i. A small **ッ** doubles the next consonant: ベッド = beddo.\n\nWatch out for look-alikes: **シ** (shi) and **ツ** (tsu), **ソ** (so) and **ン** (n). The strokes of シ and ン rise from the bottom; ツ and ソ fall from the top.`
  : `# Hiragana\n\nHiragana is the first Japanese script children learn. Each symbol is a whole syllable: か = ka, き = ki.\n\nThe chart is organised in rows: あ い う え お (a i u e o), か き く け こ (ka ki ku ke ko), さ し す せ そ (sa shi su se so)... A few break the pattern: し = shi, ち = chi, つ = tsu, ふ = fu, ん = n.\n\nTwo small marks (ﾞ) make a voiced sound: か → が (ga), さ → ざ (za), は → ば (ba); a small circle (ﾟ) makes は → ぱ (pa).\n\nPractise by reading a row out loud, then covering the romaji and testing yourself.`;
const G = {};
G["lang.ja.kana"] = {
  lesson: (p) => kanaLesson(p.script),
  gen(r, level, p) {
    const script = p.script === "kata" ? "k" : "h";
    if (level === 5) {
      const words = BANK.filter((e) => (script === "k" ? isKata(e.w) : isHira(e.w)) && !/\s/.test(e.rom) && romaji(e.w) === e.rom);
      const e = r.pick(words);
      return { q: `Read this word and type it in romaji:\n\n**${e.w}** ${say(TAG, e.w)}`, a: { kind: "text", accept: acceptList(romVariants(e.rom)), spell: true, display: e.rom }, keypad: "text",
        hints: [script === "k" ? "Read each katakana; ー makes the vowel before it long, a small ッ doubles the next consonant." : "Read each hiragana; a small ゃ ゅ ょ joins the kana before it.", `It starts with **${romaji([...e.w][0])}**.`],
        steps: [`${[...e.w].join(" · ")} → **${e.rom}**`, `It means *${e.en}*.`, `Answer: ${e.rom}`],
        data: { lang: "ja", gen: "kana", mode: "word", script: p.script || "hira", id: e.id, word: e.w, rom: e.rom } };
    }
    const rows = KANA_LEVEL_ROWS[level - 1];
    const pool = KANA.filter((x) => rows.includes(x.row));
    const t = r.pick(pool);
    const ch = (x) => x[script];
    const mode = L(level, ["k2r", "k2r", "r2k", r.pick(["k2r", "r2k"]), "k2r"]);
    const n = L(level, [3, 4, 4, 4, 4]);
    const others = pool.filter((x) => x !== t);
    const conf = CONFUSE[ch(t)] ? pool.filter((x) => ch(x) === CONFUSE[ch(t)]) : [];
    const sameRow = others.filter((x) => x.row === t.row || x.rom.slice(-1) === t.rom.slice(-1));
    const wrongPool = [...conf, ...r.shuffle(sameRow).slice(0, 2), ...r.shuffle(others.slice())];
    const labelOf = mode === "k2r" ? (x) => x.rom : (x) => ch(x);
    // keep the order: confusables first, then same row, then anything (choose() shuffles its pool, so pass a pre-filtered list)
    const wrongs = [];
    for (const x of wrongPool) { if (labelOf(x) !== labelOf(t) && !wrongs.some((y) => labelOf(y) === labelOf(x))) wrongs.push(x); if (wrongs.length >= n - 1) break; }
    const { opts, index, labels } = choose(r, t, wrongs, n, labelOf);
    const name = script === "k" ? "katakana" : "hiragana";
    const q = mode === "k2r" ? `How do you read this ${name}?\n\n**${ch(t)}** ${say(TAG, t.h)}` : `Which ${name} is **${t.rom}**?`;
    return { q, a: { kind: "choice", index }, choices: labels, keypad: "choice",
      hints: [`It is in the **${KANA_ROWS.find((rw) => rw[0] === t.row)[script === "k" ? 2 : 1].charAt(0)}** row of the chart.`, conf.length ? `Don't mix it up with **${ch(conf[0])}** (${conf[0].rom}).` : `Its vowel sound is **${t.rom.slice(-1)}**.`],
      steps: [`**${ch(t)}** is read **${t.rom}** ${say(TAG, t.h)}.`, script === "k" ? `In hiragana it is ${t.h}.` : `In katakana it is ${t.k}.`, `Answer: ${labels[index]}`],
      data: { lang: "ja", gen: "kana", mode, script: p.script || "hira", kana: ch(t), rom: t.rom, opts: opts.map(ch) } };
  },
};
export const GENERATORS = G;

const S = (id, name, grade, topic, gen, params, extra = {}) => ({ id: "lang-ja-" + id, name, grade, category: "japanese", topic, gen, params: { lang: "ja", ...params }, ...extra });
export const SKILLS = [
  S("pk-colors", "Colours in Japanese", "prek", "First words", "lang.picture", { topics: ["colors"] }, { keywords: ["いろ"] }),
  S("pk-animals", "Animals in Japanese", "prek", "First words", "lang.picture", { topics: ["animals"] }, { keywords: ["どうぶつ"] }),
  S("k-numbers", "Count to 10 in Japanese", "k", "Numbers", "lang.numbers", { max: 10, pic: true }),
  S("k-family", "Family words in Japanese", "k", "First words", "lang.picture", { topics: ["family"] }),
  S("g1-food", "Food in Japanese", "1", "Food", "lang.picture", { topics: ["food"] }),
  S("g1-greetings", "Greetings in Japanese", "1", "Greetings", "lang.vocab", { topics: ["greetings"] }, { keywords: ["konnichiwa", "arigatou"] }),
  S("g2-hiragana", "Read hiragana", "2", "Writing system", "lang.ja.kana", { script: "hira" }, { keywords: ["kana"] }),
  S("g3-katakana", "Read katakana", "3", "Writing system", "lang.ja.kana", { script: "kata" }, { keywords: ["kana"] }),
  S("g3-numbers100", "Numbers to 100 in Japanese", "3", "Numbers", "lang.numbers", { max: 100 }),
  S("g4-body-clothes", "Body and clothes in Japanese", "4", "Vocabulary", "lang.vocab", { topics: ["body", "clothes"] }),
  S("g4-days-months", "Days and months in Japanese", "4", "Calendar", "lang.vocab", { topics: ["days", "months"] }),
  S("g5-match", "Match Japanese words to meanings", "5", "Vocabulary review", "lang.match", { topics: ["animals", "food", "nature", "transport", "colors"] }),
  S("g5-places", "Home, town and nature in Japanese", "5", "Vocabulary", "lang.vocab", { topics: ["house", "places", "nature"] }),
  S("g6-masu", "Polite verbs: -masu and -masen", "6", "Verbs", "lang.conj", { tense: "nonpast", set: "all" }),
  S("g6-particles", "Particles は, を, に, で...", "6", "Grammar", "lang.cloze", { bank: "particles" }),
  S("g7-mashita", "Polite past: -mashita", "7", "Verbs", "lang.conj", { tense: "past", set: "all" }),
  S("g7-time", "Telling time in Japanese", "7", "Time", "lang.time", {}),
  S("g8-sentences", "Build Japanese sentences", "8", "Sentences", "lang.order", { set: "basic" }),
  S("g9-te-form", "The te-form", "9", "Verbs", "lang.conj", { tense: "te", set: "all" }),
  S("g10-reading", "Read short Japanese texts", "10", "Reading", "lang.reading", { set: "passage" }),
  S("g11-culture", "Japanese language and culture", "11", "Culture", "lang.facts", { bank: "culture" }),
  S("g12-translate", "Translate Japanese sentences", "12", "Translation", "lang.translate", {}),
  S("c-keigo", "Keigo: polite Japanese", "college", "Culture", "lang.facts", { bank: "keigo" }),
  S("g3-counters", "Counting things: ひとつ, ふたつ, みっつ", "3", "Numbers", "lang.table", { table: "counters" }),
  S("g4-yoon", "Combined kana: きゃ, しゅ, ちょ", "4", "Writing system", "lang.table", { table: "yoon" }, { keywords: ["kana", "youon"] }),
  S("g5-kanji-numbers", "Number kanji", "5", "Writing system", "lang.table", { table: "kanjinum" }, { keywords: ["kanji"] }),
  S("g8-kanji", "First kanji", "8", "Writing system", "lang.table", { table: "kanji" }, { keywords: ["kanji"] }),
  S("g9-weather-transport", "Weather, transport and people in Japanese", "9", "Vocabulary", "lang.vocab", { topics: ["weather", "transport", "people"] }),
  S("g11-actions", "Action verbs and question words in Japanese", "11", "Vocabulary", "lang.vocab", { topics: ["actions", "time", "questions"] }),
];
