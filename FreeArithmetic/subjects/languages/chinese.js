// FreeArithmetic Languages: Mandarin Chinese (zh-CN). Simplified characters with Hanyu Pinyin.
import { parseBank, acceptList, say, choose, L, strip } from "./common.js";

const TAG = "zh-CN";
// hanzi / pinyin (with tone marks)
const BANK = parseBank(`
red=红色/hóngsè
blue=蓝色/lánsè
green=绿色/lǜsè
yellow=黄色/huángsè
black=黑色/hēisè
white=白色/báisè
orange=橙色/chéngsè
purple=紫色/zǐsè
brown=棕色/zōngsè
pink=粉红色/fěnhóngsè
gray=灰色/huīsè
dog=狗/gǒu
cat=猫/māo
bird=鸟/niǎo
fish=鱼/yú
horse=马/mǎ
cow=牛/niú
pig=猪/zhū
duck=鸭子/yāzi
rabbit=兔子/tùzi
mouse=老鼠/lǎoshǔ
lion=狮子/shīzi
elephant=大象/dàxiàng
bear=熊/xióng
frog=青蛙/qīngwā
monkey=猴子/hóuzi
snake=蛇/shé
sheep=羊/yáng
chicken=鸡/jī
tiger=老虎/lǎohǔ
turtle=乌龟/wūguī
mother=妈妈/māma
father=爸爸/bàba
brother=哥哥/gēge @older brother
sister=姐姐/jiějie @older sister
grandmother=奶奶/nǎinai @grandmother (father's mother)
grandfather=爷爷/yéye @grandfather (father's father)
baby=宝宝/bǎobao
family=家人/jiārén
son=儿子/érzi
daughter=女儿/nǚ'ér
uncle=叔叔/shūshu
aunt=阿姨/āyí
eye=眼睛/yǎnjing
ear=耳朵/ěrduo
nose=鼻子/bízi
mouth=嘴/zuǐ
hand=手/shǒu
foot=脚/jiǎo
arm=胳膊/gēbo
leg=腿/tuǐ
tooth=牙/yá
head=头/tóu
hair=头发/tóufa
face=脸/liǎn
hello=你好/nǐ hǎo
goodbye=再见/zàijiàn
goodmorning=早上好/zǎoshang hǎo
goodafternoon=下午好/xiàwǔ hǎo
goodnight=晚安/wǎn'ān
please=请/qǐng
thanks=谢谢/xièxie
welcome=不客气/bú kèqi
yes=是/shì
no=不/bù
excuse=请问/qǐngwèn @excuse me (may I ask)
seeyou=回头见/huítóu jiàn
howareyou=你好吗/nǐ hǎo ma
myname=我叫/wǒ jiào
nicetomeet=认识你很高兴/rènshi nǐ hěn gāoxìng
book=书/shū
pencil=铅笔/qiānbǐ
pen=笔/bǐ
notebook=本子/běnzi
chair=椅子/yǐzi
door=门/mén
paper=纸/zhǐ
backpack=书包/shūbāo @schoolbag
ruler=尺子/chǐzi
computer=电脑/diànnǎo
school=学校/xuéxiào
table=桌子/zhuōzi
window=窗户/chuānghu
apple=苹果/píngguǒ
banana=香蕉/xiāngjiāo
bread=面包/miànbāo
milk=牛奶/niúnǎi
water=水/shuǐ
egg=鸡蛋/jīdàn
cheese=奶酪/nǎilào
orange_f=橙子/chéngzi
strawberry=草莓/cǎoméi
grape=葡萄/pútao
tomato=西红柿/xīhóngshì
carrot=胡萝卜/húluóbo
potato=土豆/tǔdòu
meat=肉/ròu
rice=米饭/mǐfàn @cooked rice
soup=汤/tāng
cake=蛋糕/dàngāo
icecream=冰淇淋/bīngqílín
juice=果汁/guǒzhī
coffee=咖啡/kāfēi
monday=星期一/xīngqīyī
tuesday=星期二/xīngqī'èr
wednesday=星期三/xīngqīsān
thursday=星期四/xīngqīsì
friday=星期五/xīngqīwǔ
saturday=星期六/xīngqīliù
sunday=星期天|星期日/xīngqītiān
january=一月/yīyuè
february=二月/èryuè
march=三月/sānyuè
april=四月/sìyuè
may=五月/wǔyuè
june=六月/liùyuè
july=七月/qīyuè
august=八月/bāyuè
september=九月/jiǔyuè
october=十月/shíyuè
november=十一月/shíyīyuè
december=十二月/shí'èryuè
hot=热/rè
cold=冷/lěng
sunny=晴天/qíngtiān @sunny day
raining=下雨/xià yǔ
snowing=下雪/xià xuě
windy=刮风/guā fēng
cloudy=阴天/yīntiān @cloudy day
shirt=衬衫/chènshān
pants=裤子/kùzi
dress=连衣裙/liányīqún
shoe=鞋/xié
sock=袜子/wàzi
hat=帽子/màozi
coat=大衣/dàyī
scarf=围巾/wéijīn
glove=手套/shǒutào
skirt=裙子/qúnzi
house=房子/fángzi
bed=床/chuáng
kitchen=厨房/chúfáng
bedroom=卧室/wòshì
bathroom=卫生间/wèishēngjiān
garden=花园/huāyuán
livingroom=客厅/kètīng
room=房间/fángjiān
city=城市/chéngshì
beach=海滩/hǎitān
hospital=医院/yīyuàn
park=公园/gōngyuán
store=商店/shāngdiàn
restaurant=饭馆/fànguǎn
library=图书馆/túshūguǎn
street=街/jiē
airport=机场/jīchǎng
sun=太阳/tàiyáng
moon=月亮/yuèliang
star=星星/xīngxing
tree=树/shù
flower=花/huā
sea=海/hǎi
mountain=山/shān
river=河/hé
sky=天空/tiānkōng
car=汽车/qìchē
bus=公共汽车/gōnggòng qìchē
train=火车/huǒchē
plane=飞机/fēijī
bicycle=自行车/zìxíngchē
boat=船/chuán
boy=男孩/nánhái
girl=女孩/nǚhái
man=男人/nánrén
woman=女人/nǚrén
eat=吃/chī
drink=喝/hē
speak=说/shuō
sleep=睡觉/shuìjiào
run=跑/pǎo
read=看书/kàn shū @to read (books)
write=写/xiě
play=玩/wán
sing=唱歌/chàng gē @to sing (songs)
dance=跳舞/tiàowǔ
live=住/zhù
swim=游泳/yóuyǒng
today=今天/jīntiān
tomorrow=明天/míngtiān
yesterday=昨天/zuótiān
now=现在/xiànzài
always=总是/zǒngshì
week=星期/xīngqī
year=年/nián
what=什么/shénme
who=谁/shéi
where=哪里/nǎlǐ
when=什么时候/shénme shíhou
why=为什么/wèishénme
how=怎么/zěnme
howmany=多少/duōshao
`, "zh");

/* ------------------------------------------------------------- pinyin */
const MARK = { 1: "̄", 2: "́", 3: "̌", 4: "̀" };
// Put a tone mark on a toneless syllable (a / e first, then the o of "ou", else the last vowel).
export function markTone(base, tone) {
  if (!tone || !MARK[tone]) return base;
  let i = base.search(/[ae]/);
  if (i < 0) i = base.indexOf("ou");
  if (i < 0) { for (let k = base.length - 1; k >= 0; k--) if ("iouü".includes(base[k])) { i = k; break; } }
  if (i < 0) return base;
  return (base.slice(0, i + 1) + MARK[tone] + base.slice(i + 1)).normalize("NFC");
}
export function toneOf(syl) {
  const d = syl.normalize("NFD");
  for (const [t, m] of Object.entries(MARK)) if (d.includes(m)) return +t;
  return 0;
}
const toneless = (s) => s.normalize("NFD").replace(/[̄́̌̀]/g, "").normalize("NFC");
const pyVariants = (py) => {
  const a = py.replace(/'/g, "");
  const b = [py, a, py.replace(/\s+/g, ""), a.replace(/\s+/g, "")];
  const flat = b.map(strip);
  return [...b, ...flat, ...b.map((x) => toneless(x).replace(/ü/g, "v"))];
};
const SYLS = `猫 māo|狗 gǒu|鱼 yú|马 mǎ|牛 niú|鸟 niǎo|书 shū|水 shuǐ|茶 chá|饭 fàn|山 shān|河 hé|天 tiān|人 rén|大 dà|小 xiǎo|好 hǎo|我 wǒ|你 nǐ|他 tā|是 shì|吃 chī|喝 hē|看 kàn|买 mǎi|卖 mài|来 lái|去 qù|家 jiā|门 mén|车 chē|花 huā|树 shù|手 shǒu|口 kǒu|心 xīn|爱 ài|热 rè|冷 lěng|红 hóng|白 bái|黑 hēi|学 xué|中 zhōng|国 guó|月 yuè|火 huǒ|米 mǐ|肉 ròu|汤 tāng|糖 táng|妈 mā|麻 má|骂 mà|八 bā|爸 bà|女 nǚ|绿 lǜ`
  .split("|").map((x) => { const [h, p] = x.split(" "); return { h, p, base: toneless(p), tone: toneOf(p) }; });
const NEUTRAL = [{ h: "吗", p: "ma" }, { h: "呢", p: "ne" }, { h: "的", p: "de" }, { h: "了", p: "le" }, { h: "子", p: "zi" }].map((x) => ({ ...x, base: x.p, tone: 0 }));
const TONE_NAME = { 1: "1st tone (high and level: ā)", 2: "2nd tone (rising: á)", 3: "3rd tone (low, dipping: ǎ)", 4: "4th tone (falling: à)", 0: "neutral tone (short and light: a)" };

/* ------------------------------------------------------------ numbers */
const D = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
const DP = ["líng", "yī", "èr", "sān", "sì", "wǔ", "liù", "qī", "bā", "jiǔ"];
function numHanzi(n) {
  if (n < 10) return D[n];
  if (n === 100) return "一百";
  const t = Math.floor(n / 10), u = n % 10;
  return (t === 1 ? "" : D[t]) + "十" + (u ? D[u] : "");
}
function numPinyin(n) {
  if (n < 10) return DP[n];
  if (n === 100) return "yìbǎi";
  const t = Math.floor(n / 10), u = n % 10;
  return (t === 1 ? "" : DP[t]) + "shí" + (u ? DP[u] : "");
}
const HOUR_H = (h) => (h === 2 ? "两" : numHanzi(h)), HOUR_P = (h) => (h === 2 ? "liǎng" : numPinyin(h));
function timeParts(h, m) {
  let hz = `${HOUR_H(h)}点`, py = `${HOUR_P(h)} diǎn`;
  if (m === 30) { hz += "半"; py += " bàn"; }
  else if (m === 5) { hz += "零五分"; py += " líng wǔ fēn"; }
  else if (m) { hz += numHanzi(m) + "分"; py += ` ${numPinyin(m)} fēn`; }
  return { hz: `现在${hz}。`, py: `Xiànzài ${py}.` };
}

const CLOZE = {
  measure: {
    prompt: "Choose the measure word that completes the phrase.",
    hint: "个 general · 本 books · 只 animals · 张 flat things · 杯 cups of · 辆 vehicles · 条 long thin things · 件 clothes / matters",
    lesson: `# Measure words\n\nIn Chinese you can't put a number directly before a noun. You need a **measure word** (量词) in between: 三**本**书 = three books, 一**只**猫 = one cat.\n\n**个** (gè) is the general measure word: 一个人, 两个苹果.\n**本** (běn) for books and notebooks; **只** (zhī) for many animals; **张** (zhāng) for flat things like paper, tables, tickets and beds; **杯** (bēi) for cups and glasses of drinks; **辆** (liàng) for vehicles; **条** (tiáo) for long thin things such as rivers, fish, trousers and roads; **件** (jiàn) for clothes on the upper body and for matters.\n\nWith measure words, 2 is **两** (liǎng), not 二: 两本书.`,
    items: [
      ["三___书", "本", ["只", "张", "辆"], "three books", "Books take **本** (běn)."],
      ["一___猫", "只", ["本", "条", "杯"], "one cat", "Many animals take **只** (zhī)."],
      ["两___纸", "张", ["本", "个", "辆"], "two sheets of paper", "Flat things take **张** (zhāng)."],
      ["一___咖啡", "杯", ["张", "只", "件"], "a cup of coffee", "Cups of drinks take **杯** (bēi)."],
      ["五___汽车", "辆", ["条", "本", "张"], "five cars", "Vehicles take **辆** (liàng)."],
      ["一___河", "条", ["张", "杯", "本"], "a river", "Long, thin things take **条** (tiáo)."],
      ["四___人", "个", ["本", "张", "杯"], "four people", "**个** (gè) is the general measure word, used for people."],
      ["一___衬衫", "件", ["张", "辆", "杯"], "a shirt", "Clothes for the upper body take **件** (jiàn)."],
      ["两___桌子", "张", ["条", "本", "只"], "two tables", "Tables have a flat surface: **张**."],
      ["三___鱼", "条", ["本", "张", "杯"], "three fish", "Fish are long and thin: **条** (只 is also heard).", ["只"]],
      ["六___苹果", "个", ["张", "辆", "本"], "six apples", "Most round fruit takes **个**."],
      ["一___裤子", "条", ["件", "张", "本"], "a pair of trousers", "Trousers are long: **条**."],
    ],
  },
  questions: {
    prompt: "Choose the word that completes the sentence.", showEn: true,
    hint: "吗 turns a statement into a yes/no question · 呢 asks 'and you?' · 什么 what · 谁 who · 哪里 where",
    lesson: `# Asking questions\n\nThe easiest way to ask a yes / no question is to add **吗** (ma) to the end of a statement: 你是学生 → 你是学生**吗**? (Are you a student?)\n\n**呢** (ne) asks "what about...?": 我很好，你**呢**? (I'm fine, and you?)\n\nQuestion words stay in the same place as the answer would: 你叫**什么**名字? (What is your name?) — 我叫李明. 他是**谁**? (Who is he?) 你去**哪里**? (Where are you going?)\n\nDon't use 吗 together with a question word.`,
    items: [
      ["你是学生___？", "吗", ["呢", "什么", "谁"], "Are you a student?", "A yes / no question: add **吗**."],
      ["我很好，你___？", "呢", ["吗", "谁", "哪里"], "I'm fine, and you?", "**呢** asks 'and you?'."],
      ["你叫___名字？", "什么", ["吗", "谁", "哪里"], "What is your name?", "**什么** = what."],
      ["他是___？", "谁", ["吗", "什么", "哪里"], "Who is he?", "**谁** = who."],
      ["你去___？", "哪里", ["什么", "谁", "呢"], "Where are you going?", "**哪里** = where."],
      ["你喜欢猫___？", "吗", ["呢", "什么", "谁"], "Do you like cats?", "Yes / no question: **吗**."],
      ["我是美国人，你___？", "呢", ["吗", "什么", "谁"], "I'm American, what about you?", "'And you?' = **呢**."],
      ["这是___？", "什么", ["吗", "几", "呢"], "What is this?", "**什么** = what."],
      ["你有几个哥哥？我有一个。你___？", "呢", ["吗", "什么", "哪里"], "How many older brothers do you have? I have one. And you?", "Throwing the question back: **呢**."],
      ["今天冷___？", "吗", ["呢", "谁", "哪里"], "Is it cold today?", "Yes / no question: **吗**."],
    ],
  },
};
const SENTENCES = {
  basic: [
    ["我 是 学生。", "I am a student."], ["我 喜欢 猫。", "I like cats."], ["这 是 我的 书。", "This is my book."], ["他 不 喝 咖啡。", "He doesn't drink coffee."],
    ["你 叫 什么 名字？", "What is your name?"], ["我 有 两个 哥哥。", "I have two older brothers."], ["我们 明天 去 公园。", "We are going to the park tomorrow.", ["明天 我们 去 公园。"]],
    ["我 在 学校 学习 中文。", "I study Chinese at school."], ["今天 天气 很 好。", "The weather is very good today."], ["妈妈 在 厨房 做饭。", "Mum is cooking in the kitchen."],
    ["我 每天 坐 公共汽车 上学。", "I go to school by bus every day.", ["每天 我 坐 公共汽车 上学。"]], ["你 想 喝 什么？", "What would you like to drink?"],
  ],
};
const READINGS = {
  passage: [
    { title: "我的家", text: ["我叫王小明，今年十岁。(Wǒ jiào Wáng Xiǎomíng, jīnnián shí suì.)", "我家有四口人：爸爸、妈妈、姐姐和我。(Wǒ jiā yǒu sì kǒu rén: bàba, māma, jiějie hé wǒ.)", "爸爸是医生，妈妈是老师。(Bàba shì yīshēng, māma shì lǎoshī.)", "我们有一只小狗。(Wǒmen yǒu yì zhī xiǎo gǒu.)"],
      qs: [["How old is Xiaoming?", "Ten", ["Four", "Twelve", "Eight"], "十岁 = ten years old."],
        ["Who is NOT in his family?", "An older brother", ["An older sister", "A mother", "A father"], "His family is dad, mum, older sister (姐姐) and him."],
        ["What pet do they have?", "A little dog", ["A cat", "A bird", "A fish"], "一只小狗 = a little dog."]] },
    { title: "在饭馆", text: ["服务员：你好！你们想吃什么？(Fúwùyuán: Nǐ hǎo! Nǐmen xiǎng chī shénme?)", "李华：我们要两碗米饭和一个汤。(Lǐ Huá: Wǒmen yào liǎng wǎn mǐfàn hé yí gè tāng.)", "服务员：喝什么？(Hē shénme?)", "李华：两杯茶，谢谢。(Liǎng bēi chá, xièxie.)"],
      qs: [["How many bowls of rice do they order?", "Two", ["One", "Three", "Four"], "两碗米饭 = two bowls of rice."],
        ["What do they drink?", "Tea", ["Coffee", "Juice", "Milk"], "两杯茶 = two cups of tea."],
        ["Where does this conversation happen?", "In a restaurant", ["At school", "At home", "In a shop"], "饭馆 = restaurant; 服务员 = waiter."]] },
    { title: "周末", text: ["星期六我和朋友去公园。(Xīngqīliù wǒ hé péngyou qù gōngyuán.)", "我们在公园踢足球。(Wǒmen zài gōngyuán tī zúqiú.)", "星期天我在家看书。(Xīngqītiān wǒ zài jiā kàn shū.)", "我很喜欢周末！(Wǒ hěn xǐhuan zhōumò!)"],
      qs: [["What does the writer do on Saturday?", "Plays football in the park", ["Reads at home", "Goes swimming", "Visits a museum"], "星期六 ... 在公园踢足球."],
        ["What does the writer do on Sunday?", "Reads at home", ["Plays football", "Goes to school", "Cooks dinner"], "星期天我在家看书."],
        ["How does the writer feel about weekends?", "Likes them a lot", ["Finds them boring", "Doesn't like them", "Is tired of them"], "我很喜欢周末 = I really like weekends."]] },
  ],
};
const TRANS = [
  ["我不是老师。", "I am not a teacher.", ["我是老师。", "我没有老师。"], ["I am a teacher.", "I don't have a teacher."], "不 before 是 makes it negative."],
  ["你喜欢喝茶吗？", "Do you like drinking tea?", ["你喜欢喝茶。", "你喜欢喝什么？"], ["You like drinking tea.", "What do you like to drink?"], "吗 at the end makes a yes / no question."],
  ["我有两个姐姐。", "I have two older sisters.", ["我有两个妹妹。", "我是两个姐姐。"], ["I have two younger sisters.", "My sister has two."], "两个 = two (with a measure word); 姐姐 = older sister."],
  ["他在图书馆看书。", "He is reading in the library.", ["他去图书馆。", "他在图书馆买书。"], ["He is going to the library.", "He is buying books in the library."], "在 + place + verb = do something at a place."],
  ["我昨天没去学校。", "I didn't go to school yesterday.", ["我明天不去学校。", "我昨天去学校了。"], ["I won't go to school tomorrow.", "I went to school yesterday."], "没 negates past actions."],
  ["这个多少钱？", "How much is this?", ["这个是什么？", "这个在哪里？"], ["What is this?", "Where is this?"], "多少钱 = how much money."],
  ["我会说一点儿中文。", "I can speak a little Chinese.", ["我不会说中文。", "我会说很多中文。"], ["I can't speak Chinese.", "I speak Chinese very well."], "会 = can (a learned skill); 一点儿 = a little."],
  ["祝你生日快乐！", "Happy birthday!", ["新年快乐！", "祝你好运！"], ["Happy New Year!", "Good luck!"], "生日 = birthday, 快乐 = happy."],
];
const FACTS = {
  culture: { hint: "Think about Chinese language, writing and festivals.",
    lesson: `# Chinese language and culture\n\nMandarin (普通话, Pǔtōnghuà) is the official language of China and one of the official languages of Singapore; it is spoken by more people than any other language as a first language.\n\nChinese is written with **characters** (汉字, hànzì). Mainland China uses simplified characters; Taiwan and Hong Kong use traditional ones. **Pinyin** spells the sounds with the Latin alphabet and marks the four tones.\n\nThe biggest festival is the **Spring Festival** (Chinese New Year), when families gather, give red envelopes (红包) and eat dumplings.`,
    items: [
      ["How many main tones does Mandarin have (plus the neutral tone)?", "Four", ["Two", "Six", "Nine"], "Mandarin has four tones plus a light neutral tone."],
      ["What is pinyin?", "A way to write Chinese sounds with Latin letters", ["A type of character", "A Chinese dialect", "A calligraphy brush"], "Pinyin was introduced in the 1950s to help people learn to read."],
      ["What do people give in red envelopes at New Year?", "Money", ["Letters", "Seeds", "Tea leaves"], "红包 (hóngbāo) hold money as a wish for good luck."],
      ["What is the capital of China?", "Beijing", ["Shanghai", "Hong Kong", "Guangzhou"], "Beijing (北京) means 'northern capital'."],
      ["Which number is considered lucky in China?", "8", ["4", "13", "7"], "八 (bā) sounds like 发 (fā), to prosper. 4 sounds like 'death' and is avoided."],
      ["What is eaten at the Mid-Autumn Festival?", "Mooncakes", ["Pancakes", "Ice cream", "Sushi"], "月饼 (yuèbing) are shared while admiring the full moon."],
      ["What does 中国 (Zhōngguó) literally mean?", "Middle kingdom", ["Great wall", "Land of dragons", "Eastern country"], "中 = middle, 国 = country / kingdom."],
      ["Which type of characters does mainland China use?", "Simplified", ["Traditional", "Kana", "Hangul"], "Simplified characters were introduced in the 1950s–60s."],
    ] },
  chengyu: { hint: "Chengyu are four-character idioms; each usually comes from an old story.",
    lesson: `# Chengyu: four-character idioms\n\n**Chengyu** (成语) are short, fixed expressions, usually four characters long, often taken from ancient stories. Using one well makes your Chinese sound educated.\n\n*画蛇添足* (huà shé tiān zú): "draw a snake and add feet" means to spoil something by doing too much. It comes from a tale of a man who won a drawing race but then added feet to his snake.\n\nLearn the literal meaning, the story, and the modern meaning together.`,
    items: [
      ["What does 画蛇添足 (draw a snake, add feet) mean?", "To ruin something by overdoing it", ["To be very artistic", "To be fast", "To be afraid"], "Adding feet to a snake spoils the drawing."],
      ["What does 一石二鸟 (one stone, two birds) mean?", "To achieve two things with one action", ["To be cruel to animals", "To throw badly", "To be lucky once"], "Like 'kill two birds with one stone'."],
      ["What does 马马虎虎 (horse horse tiger tiger) mean?", "So-so / careless", ["Very strong", "Very fast", "Brave"], "Used as 'so-so': 你好吗? — 马马虎虎."],
      ["What does 对牛弹琴 (play the lute to a cow) mean?", "To talk to someone who can't understand", ["To play music well", "To work on a farm", "To be patient"], "The cow can't appreciate the music."],
      ["What does 守株待兔 (guard the tree stump, wait for a rabbit) mean?", "To wait for luck instead of working", ["To be a good hunter", "To protect nature", "To be very careful"], "A farmer saw a rabbit crash into a stump and then waited forever for another."],
      ["What does 入乡随俗 (enter a village, follow its customs) mean?", "When in Rome, do as the Romans do", ["Never travel", "Move to the countryside", "Make new rules"], "Adapt to local customs."],
      ["What does 一路平安 mean?", "Have a safe journey", ["Go straight ahead", "One road only", "Peace and quiet"], "一路 = the whole way, 平安 = safe and sound."],
      ["What does 半途而废 (give up halfway) mean?", "To quit before finishing", ["To share half", "To take a shortcut", "To rest for a while"], "Stopping halfway and wasting the effort."],
    ] },
};

/* ------------------------------------------------------------- charts */
const ZT = (src) => src.split("|").map((x) => x.split(" ").length > 3 ? [x.split(" ")[0], x.split(" ")[1], x.split(" ").slice(2).join(" ")] : x.split(" "));
const ZH_TABLES = {
  radicals: {
    unit: "character", say: true,
    hint: "Many simple characters started as pictures: 山 three peaks, 木 a tree, 口 an open mouth, 人 a walking person.",
    lesson: `# Basic characters and radicals

Thousands of Chinese characters are built from a few hundred smaller parts. The most important parts, called **radicals** (部首), are often simple characters themselves and give a clue to the meaning.

For example, characters with **氵** (a short form of 水, water) are often about liquids: 河 river, 海 sea, 汤 soup. Characters with **口** (mouth) often involve speaking or eating: 吃 eat, 喝 drink, 吗 (question particle).

Learn these basic characters first: 人 person, 口 mouth, 木 tree, 水 water, 火 fire, 女 woman, 心 heart, 手 hand, 日 sun, 月 moon, 山 mountain, 土 earth, 田 field, 马 horse, 雨 rain, 大 big, 小 small, 子 child, 门 door, 车 vehicle.`,
    items: ZT("人 rén person|口 kǒu mouth|木 mù tree / wood|水 shuǐ water|火 huǒ fire|女 nǚ woman|心 xīn heart|手 shǒu hand|日 rì sun / day|月 yuè moon / month|山 shān mountain|土 tǔ earth / soil|田 tián field|马 mǎ horse|雨 yǔ rain|大 dà big|小 xiǎo small|子 zǐ child|门 mén door|车 chē vehicle"),
    modes: ["s2m", "s2m", ["s2m", "m2s"], ["m2s", "s2r"], ["listen", "r2s", "m2s"]],
  },
  family: {
    unit: "word", say: true,
    hint: "哥哥 / 弟弟 are older / younger brothers; 姐姐 / 妹妹 older / younger sisters; 爷爷 奶奶 are the father's parents, 外公 外婆 the mother's.",
    lesson: `# Family words in detail

Chinese has separate words for **older** and **younger** brothers and sisters: 哥哥 (gēge) older brother, 弟弟 (dìdi) younger brother, 姐姐 (jiějie) older sister, 妹妹 (mèimei) younger sister.

Grandparents depend on the side of the family: **爷爷** (yéye) and **奶奶** (nǎinai) are your father's father and mother; **外公** (wàigōng) and **外婆** (wàipó) are your mother's father and mother. 外 means *outside*.

Many family words repeat a syllable, and the second one is said with a light, neutral tone: 妈妈 (māma), 爸爸 (bàba).`,
    items: ZT("爸爸 bàba dad|妈妈 māma mum|哥哥 gēge older brother|姐姐 jiějie older sister|弟弟 dìdi younger brother|妹妹 mèimei younger sister|爷爷 yéye grandfather (father's father)|奶奶 nǎinai grandmother (father's mother)|外公 wàigōng grandfather (mother's father)|外婆 wàipó grandmother (mother's mother)|儿子 érzi son|女儿 nǚ'ér daughter"),
    modes: ["s2m", "s2m", "m2s", ["s2m", "m2s"], ["listen", "m2s"]],
  },
  zodiac: {
    unit: "character", say: true,
    hint: "The order is: rat, ox, tiger, rabbit, dragon, snake, horse, goat, monkey, rooster, dog, pig.",
    lesson: `# The twelve zodiac animals

The Chinese zodiac (生肖, shēngxiào) gives each year one of twelve animals, in a fixed cycle: 鼠 rat, 牛 ox, 虎 tiger, 兔 rabbit, 龙 dragon, 蛇 snake, 马 horse, 羊 goat, 猴 monkey, 鸡 rooster, 狗 dog, 猪 pig.

People often ask *你属什么？* (nǐ shǔ shénme?), "which animal were you born under?". The new zodiac year starts at the Spring Festival (Chinese New Year), not on 1 January.

In everyday speech several of these animals use a two-syllable word, such as 老鼠 (lǎoshǔ, rat) or 老虎 (lǎohǔ, tiger), but the zodiac uses the single characters.`,
    items: ZT("鼠 shǔ rat|牛 niú ox|虎 hǔ tiger|兔 tù rabbit|龙 lóng dragon|蛇 shé snake|马 mǎ horse|羊 yáng goat|猴 hóu monkey|鸡 jī rooster|狗 gǒu dog|猪 zhū pig"),
    modes: ["s2m", "s2m", "m2s", ["s2m", "m2s", "s2r"], ["listen", "r2s"]],
  },
  bignum: {
    unit: "character", say: true,
    hint: "十 ten, 百 hundred, 千 thousand, 万 ten thousand; 零 zero.",
    lesson: `# Chinese number characters

The digits are 零 (líng) 0, 一 (yī) 1, 二 (èr) 2, 三 (sān) 3, 四 (sì) 4, 五 (wǔ) 5, 六 (liù) 6, 七 (qī) 7, 八 (bā) 8, 九 (jiǔ) 9 and 十 (shí) 10.

Bigger units: **百** (bǎi) 100, **千** (qiān) 1,000 and **万** (wàn) 10,000. Like Japanese, Chinese groups large numbers in fours: 100,000 is 十万 (ten ten-thousands).

**两** (liǎng) also means 2, but it is used in front of measure words: 两个人 (two people), 两本书 (two books). In counting and in numbers like 12, use 二: 十二.`,
    items: ZT("零 líng 0|一 yī 1|二 èr 2|三 sān 3|四 sì 4|五 wǔ 5|六 liù 6|七 qī 7|八 bā 8|九 jiǔ 9|十 shí 10|百 bǎi 100|千 qiān 1000|万 wàn 10000"),
    modes: ["s2m", "s2m", "m2s", ["s2m", "s2r"], ["r2s", "m2s", "listen"]],
    q: { s2m: (it) => `What does this number character mean?

**${it[0]}**`, m2s: (it) => `Which character means **${it[2]}**?` },
  },
};

export const LANG = {
  code: "zh", tag: TAG, name: "Chinese", bank: BANK,
  tips: [
    "**Tones:** Mandarin has four tones. The same syllable with a different tone is a different word: mā (mother), má (hemp), mǎ (horse), mà (to scold).",
    "**Pinyin:** some letters sound different from English: **x** ≈ 'sh' with a smile, **q** ≈ 'ch', **zh** ≈ 'j' with the tongue curled back, **c** ≈ 'ts'.",
    "**Characters:** every character is one syllable. Many words are two characters: 电脑 (electric + brain) = computer.",
  ],
  topicTip: (t) => ({
    family: "**Culture:** Chinese has different words for older and younger siblings (哥哥 / 弟弟, 姐姐 / 妹妹) and for grandparents on each side of the family.",
    colors: "**Grammar:** most colour words end in **色** (colour). Before a noun you can drop it: 红花 (red flower).",
    days: "**Easy:** weekdays are 星期 + number: 星期一 (Monday) to 星期六 (Saturday). Sunday is 星期天 or 星期日.",
    months: "**Easy:** months are number + 月: 一月 (January), 二月 (February) ... 十二月 (December).",
    animals: "**Culture:** twelve animals make up the Chinese zodiac, one for each year: rat, ox, tiger, rabbit, dragon, snake, horse, goat, monkey, rooster, dog and pig.",
    greetings: "**Culture:** 你好 literally means 'you good'. Friends often greet each other with 你吃了吗? (Have you eaten?).",
  }[t] || ""),
  label: (e, level = 1) => (level <= 3 ? `${e.w} (${e.rom})` : e.w),
  sayText: (e) => e.w,
  accept: (e) => acceptList([e.w, ...e.alts, ...pyVariants(e.rom)]),
  firstHint: (e) => `Its pinyin starts with **${e.rom.charAt(0)}**.`,
  lenHint: (e) => `It is written with ${[...e.w].length} character${[...e.w].length > 1 ? "s" : ""}.`,
  wordNote: (e) => `Pinyin: *${e.rom}*.`,
  typeNote: "You can type characters or pinyin (tone marks optional).",
  num: (n) => ({ w: `${numHanzi(n)} (${numPinyin(n)})`, say: numHanzi(n) }),
  numAccept: (n) => acceptList([numHanzi(n), ...pyVariants(numPinyin(n)), ...(n === 100 ? ["百", ...pyVariants("yībǎi"), "bai"] : []), `${numHanzi(n)} (${numPinyin(n)})`]),
  numHint: (n) => (n <= 10 ? "一 yī, 二 èr, 三 sān, 四 sì, 五 wǔ, 六 liù, 七 qī, 八 bā, 九 jiǔ, 十 shí." : "Build it like a sum: (tens) 十 (ones). 34 = 三十四 (3 × 10 + 4)."),
  numExplain: (n) => (n > 10 && n < 100 ? `${numHanzi(n)} = ${Math.floor(n / 10) > 1 ? D[Math.floor(n / 10)] + " × " : ""}十${n % 10 ? " + " + D[n % 10] : ""}.` : n === 2 ? "Before a measure word, 2 becomes 两 (liǎng)." : ""),
  numLesson: (max) => `# Numbers in Chinese${max ? ` (to ${max})` : ""}\n\n一 yī (1), 二 èr (2), 三 sān (3), 四 sì (4), 五 wǔ (5), 六 liù (6), 七 qī (7), 八 bā (8), 九 jiǔ (9), 十 shí (10)\n\n${max > 10 ? "Chinese numbers are perfectly logical: 11 = 十一 (ten-one), 20 = 二十 (two-ten), 34 = 三十四 (three-ten-four), 100 = 一百 (yìbǎi).\n\n" : ""}When you count things, 2 becomes **两** (liǎng) and you need a measure word: 两个苹果 (two apples). People also show numbers with one hand: 6 is the thumb and little finger.`,
  timePhrase: (h, m) => { const t = timeParts(h, m); return `${t.hz} (${t.py})`; },
  sayClean: (s) => s.replace(/\s*\(.*\)\s*$/, "").replace(/ /g, ""),
  timeSteps: (h, m) => [`The hour is **${HOUR_H(h)}点** (${HOUR_P(h)} diǎn)${h === 2 ? ": two o'clock uses 两, not 二" : ""}.`, m === 0 ? "On the hour, nothing else is needed." : m === 30 ? "Half past is **半** (bàn)." : `Minutes: **${m === 5 ? "零五" : numHanzi(m)}分** (fēn).`],
  timeHint: "Hour + 点 (diǎn), minutes + 分 (fēn); :30 = 半 (bàn). Two o'clock is 两点.",
  timeLesson: `# Telling time in Chinese\n\nAsk 现在几点? (Xiànzài jǐ diǎn? What time is it now?)\n\nHours: number + **点** (diǎn): 一点, 三点, 十二点. Two o'clock is **两点** (liǎng diǎn).\n\nMinutes: number + **分** (fēn): 三点十分 = 3:10. For 1–9 minutes add 零: 三点零五分 = 3:05.\n\nHalf past: **半** (bàn): 三点半 = 3:30. A quarter can be 一刻 (yí kè): 三点一刻 = 3:15.`,
  cloze: CLOZE, sentences: SENTENCES, readings: READINGS, trans: TRANS, facts: FACTS, tables: ZH_TABLES,
  tokens: (t) => t.split(" "),
  orderTip: "Chinese order: subject + time + place + verb + object. Time words come before the verb; 不 goes right before the verb.",
  orderLesson: `# Chinese word order\n\nThe core order is like English: **subject + verb + object**: 我喜欢猫 (I like cats).\n\nBut **time** and **place** come *before* the verb: 我们**明天**去公园 (we tomorrow go park). 我**在学校**学习中文 (I at school study Chinese).\n\nNegatives: **不** goes right before the verb or adjective: 他不喝咖啡. Questions: add 吗 at the end, or put a question word where the answer would be.\n\nChinese has no spaces; they're added here to show the words.`,
  readingLesson: `# Reading Chinese\n\nEach line gives the characters with pinyin in brackets. Read the pinyin aloud, then look at the characters and try to recognise ones you know.\n\nKey words: 是 (is), 有 (have), 在 (at), 去 (go), 喜欢 (like). Numbers and measure words often answer "how many" questions: 四口人 (four people), 两碗 (two bowls).`,
  translateLesson: `# Translating Chinese\n\nChinese verbs don't change form. Time is shown with words (昨天, 明天) and particles: 了 for completed actions, 没 for "didn't".\n\nWatch the negatives: **不** = not / won't, **没** = didn't / don't have.\n\nMeasure words disappear in English: 两个姐姐 = two older sisters.`,
};

/* ---------------------------------------------------- tone generator */
const G = {};
G["lang.zh.tones"] = {
  lesson: () => `# The four tones\n\nEvery Mandarin syllable has a tone, shown in pinyin by a mark over the vowel:\n\n**1st tone** ā: high and level, like holding a note: 妈 mā (mother)\n**2nd tone** á: rising, like asking "what?": 麻 má (hemp)\n**3rd tone** ǎ: low and dipping: 马 mǎ (horse)\n**4th tone** à: sharp and falling, like a command: 骂 mà (to scold)\n**Neutral tone**: short and light, no mark: 吗 ma (question particle)\n\nThe mark goes on **a** or **e** if there is one; in **ou** it goes on the o; otherwise on the last vowel: huā, xué, guǒ, shuǐ, niú.\n\nTry drawing the tone shape in the air with your hand as you say it.`,
  gen(r, level, p) {
    const t = level === 5 && r.chance(0.25) ? r.pick(NEUTRAL) : r.pick(SYLS);
    const mode = L(level, ["which", "which", "listen", "mark", "num"]);
    const data = { lang: "zh", gen: "tones", mode, char: t.h, base: t.base, tone: t.tone };
    const steps = [`**${t.h}** is read **${t.p}** ${say(TAG, t.h)}: the ${TONE_NAME[t.tone]}.`, t.tone ? `The mark goes on **${[...t.p.normalize("NFC")].find((c) => toneOf(c))}** because ${/[ae]/.test(t.base) ? "a and e always take the mark" : t.base.includes("ou") ? "in *ou* the o takes the mark" : (t.base.match(/[aeiouüv]/g) || []).length === 1 ? "it is the only vowel" : "it is the last vowel"}.` : "Neutral-tone syllables have no mark."];
    if (mode === "num") {
      steps.push(`Answer: ${t.tone}`);
      return { q: `**${t.h} ${t.p}** ${say(TAG, t.h)}\n\nWhich tone is this? Type **1**, **2**, **3** or **4**, or **0** for the neutral tone.`, a: { kind: "num", value: t.tone }, keypad: "num", data,
        hints: ["ā = 1, á = 2, ǎ = 3, à = 4, no mark = 0.", t.tone ? "Look at the shape of the mark: flat, rising, dipping or falling." : "Is there any mark at all?"], steps };
    }
    if (mode === "which") {
      const tones = level === 1 ? [1, 2, 3, 4].filter((x) => x !== t.tone).slice(0, 2) : [1, 2, 3, 4].filter((x) => x !== t.tone);
      const { opts, index, labels } = choose(r, t.tone, tones, level === 1 ? 3 : 4, (x) => TONE_NAME[x]);
      data.opts = opts; steps.push(`Answer: ${labels[index]}`);
      return { q: `**${t.h} ${t.p}** ${say(TAG, t.h)}\n\nWhich tone does this syllable have?`, a: { kind: "choice", index }, choices: labels, keypad: "choice", data,
        hints: ["Look at the mark over the vowel: ¯ flat, ´ rising, ˇ dipping, ` falling.", "Press the speaker and draw the pitch in the air."], steps };
    }
    const variants = [1, 2, 3, 4].map((x) => markTone(t.base, x));
    const { opts, index, labels } = choose(r, t.p, variants.filter((x) => x !== t.p), 4, (x) => x);
    data.opts = opts; steps.push(`Answer: ${t.p}`);
    const q = mode === "listen" ? `${say(TAG, t.h)}\n\nWhat did you hear? Choose the pinyin with the right tone.` : `How is **${t.h}** (${t.base}) pronounced? Choose the correct tone mark.`;
    return { q, a: { kind: "choice", index }, choices: labels, keypad: "choice", data,
      hints: [mode === "listen" ? "Listen to the pitch: level, rising, dipping or falling?" : "Press the speaker button and listen to the pitch.", `It is the ${TONE_NAME[t.tone].split(" (")[0]}.`], steps };
  },
};
export const GENERATORS = G;

const S = (id, name, grade, topic, gen, params, extra = {}) => ({ id: "lang-zh-" + id, name, grade, category: "chinese", topic, gen, params: { lang: "zh", ...params }, ...extra });
export const SKILLS = [
  S("pk-colors", "Colours in Chinese", "prek", "First words", "lang.picture", { topics: ["colors"] }, { keywords: ["颜色", "mandarin"] }),
  S("pk-animals", "Animals in Chinese", "prek", "First words", "lang.picture", { topics: ["animals"] }, { keywords: ["动物", "mandarin"] }),
  S("k-numbers", "Count to 10 in Chinese", "k", "Numbers", "lang.numbers", { max: 10, pic: true }),
  S("k-family", "Family words in Chinese", "k", "First words", "lang.picture", { topics: ["family"] }),
  S("g1-food", "Food in Chinese", "1", "Food", "lang.picture", { topics: ["food"] }),
  S("g1-greetings", "Greetings in Chinese", "1", "Greetings", "lang.vocab", { topics: ["greetings"] }, { keywords: ["ni hao", "xiexie"] }),
  S("g2-tones", "The four tones", "2", "Pronunciation", "lang.zh.tones", {}, { keywords: ["pinyin"] }),
  S("g3-numbers100", "Numbers to 100 in Chinese", "3", "Numbers", "lang.numbers", { max: 100 }),
  S("g3-body-clothes", "Body and clothes in Chinese", "3", "Vocabulary", "lang.vocab", { topics: ["body", "clothes"] }),
  S("g4-days-months", "Days and months in Chinese", "4", "Calendar", "lang.vocab", { topics: ["days", "months"] }),
  S("g4-school-home", "School and home in Chinese", "4", "Vocabulary", "lang.vocab", { topics: ["classroom", "house", "places"] }),
  S("g5-match", "Match Chinese words to meanings", "5", "Vocabulary review", "lang.match", { topics: ["animals", "food", "nature", "transport", "colors"] }),
  S("g5-actions", "Action verbs and time words in Chinese", "5", "Vocabulary", "lang.vocab", { topics: ["actions", "time", "questions"] }),
  S("g6-measure", "Measure words", "6", "Grammar", "lang.cloze", { bank: "measure" }),
  S("g7-questions", "Questions with 吗, 呢 and question words", "7", "Grammar", "lang.cloze", { bank: "questions" }),
  S("g7-time", "Telling time in Chinese", "7", "Time", "lang.time", {}),
  S("g8-sentences", "Build Chinese sentences", "8", "Sentences", "lang.order", { set: "basic" }),
  S("g10-reading", "Read short Chinese texts", "10", "Reading", "lang.reading", { set: "passage" }),
  S("g11-culture", "Chinese language and culture", "11", "Culture", "lang.facts", { bank: "culture" }),
  S("g12-translate", "Translate Chinese sentences", "12", "Translation", "lang.translate", {}),
  S("c-chengyu", "Chengyu: four-character idioms", "college", "Idioms", "lang.facts", { bank: "chengyu" }),
  S("g2-family-detail", "Older and younger: family words in detail", "2", "Vocabulary", "lang.table", { table: "family" }),
  S("g3-radicals", "Basic characters and radicals", "3", "Characters", "lang.table", { table: "radicals" }, { keywords: ["hanzi", "radicals"] }),
  S("g6-numbers-big", "Number characters: 百, 千, 万", "6", "Numbers", "lang.table", { table: "bignum" }),
  S("g8-zodiac", "The twelve zodiac animals", "8", "Culture", "lang.table", { table: "zodiac" }, { keywords: ["生肖"] }),
  S("g9-weather-travel", "Weather, transport and nature in Chinese", "9", "Vocabulary", "lang.vocab", { topics: ["weather", "transport", "nature"] }),
  S("g11-people-places", "People, places and clothes in Chinese", "11", "Vocabulary", "lang.vocab", { topics: ["people", "places", "clothes"] }),
];
