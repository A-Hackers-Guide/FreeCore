// FreeArithmetic Languages: Hindi (hi-IN). Devanagari with a simple Hunterian-style romanisation in
// brackets: long vowels doubled (aa, ii, uu), h after a consonant marks a breathy (aspirated) sound,
// ड़ / ढ़ written r / rh, and a nasal vowel (ँ / ं) written n. The silent final 'a' is left out, as it
// is in speech (कमरा kamraa, not kamaraa). All text is NFC-normalised (nukta letters).
import { parseBank } from "./common.js";
import { makeLang, deepNorm } from "./scriptkit.js";

const TAG = "hi-IN";
const BANK = parseBank(`
red=लाल/laal
blue=नीला/niilaa
green=हरा/haraa
yellow=पीला/piilaa
black=काला/kaalaa
white=सफ़ेद/safed
orange=नारंगी/naarangii
purple=बैंगनी/bainganii
brown=भूरा/bhuuraa
pink=गुलाबी/gulaabii
dog=कुत्ता/kuttaa
cat=बिल्ली/billii
bird=चिड़िया/chiriyaa
fish=मछली/machhlii
horse=घोड़ा/ghoraa
cow=गाय/gaay
duck=बत्तख/battakh
rabbit=खरगोश/khargosh
mouse=चूहा/chuuhaa
lion=शेर/sher
elephant=हाथी/haathii
bear=भालू/bhaaluu
frog=मेंढक/mendhak
monkey=बंदर/bandar
snake=साँप/saanp
sheep=भेड़/bher
chicken=मुर्गी/murgii
turtle=कछुआ/kachhuaa
mother=माँ/maan
father=पिता/pitaa
brother=भाई/bhaaii
sister=बहन/bahan
grandmother=दादी/daadii @grandmother (father's mother)
grandfather=दादा/daadaa @grandfather (father's father)
family=परिवार/parivaar
son=बेटा/betaa
daughter=बेटी/betii
eye=आँख/aankh
ear=कान/kaan
nose=नाक/naak
mouth=मुँह/munh
hand=हाथ/haath
foot=पैर/pair @foot / leg
tooth=दाँत/daant
head=सिर/sir
hair=बाल/baal
face=चेहरा/chehraa
hello=नमस्ते/namaste
goodbye=अलविदा/alvidaa
goodmorning=सुप्रभात/suprabhaat
goodnight=शुभ रात्रि/shubh raatri
please=कृपया/kripayaa
thanks=धन्यवाद|शुक्रिया/dhanyavaad
yes=हाँ/haan
no=नहीं/nahiin
excuse=माफ़ कीजिए/maaf kiijie
seeyou=फिर मिलेंगे/phir milenge
howareyou=आप कैसे हैं?/aap kaise hain?
myname=मेरा नाम/meraa naam @my name (is) ...
book=किताब/kitaab
pencil=पेंसिल/pensil
pen=कलम/kalam
chair=कुर्सी/kursii
door=दरवाज़ा/darvaazaa
paper=कागज़/kaagaz
computer=कंप्यूटर/kampyuutar
school=स्कूल/skuul
table=मेज़/mez
window=खिड़की/khirkii
apple=सेब/seb
banana=केला/kelaa
milk=दूध/duudh
water=पानी/paanii
egg=अंडा/andaa
orange_f=संतरा/santaraa
grape=अंगूर/anguur
tomato=टमाटर/tamaatar
carrot=गाजर/gaajar
potato=आलू/aaluu
rice=चावल/chaaval
coffee=कॉफ़ी/kofii
monday=सोमवार/somvaar
tuesday=मंगलवार/mangalvaar
wednesday=बुधवार/budhvaar
thursday=गुरुवार/guruvaar
friday=शुक्रवार/shukravaar
saturday=शनिवार/shanivaar
sunday=रविवार/ravivaar
house=घर/ghar
bed=बिस्तर/bistar
kitchen=रसोई/rasoii
garden=बगीचा/bagiichaa
room=कमरा/kamraa
city=शहर/shahar
hospital=अस्पताल/aspataal
store=दुकान/dukaan
library=पुस्तकालय/pustakaalay
street=सड़क/sarak @road
airport=हवाई अड्डा/havaaii addaa
sun=सूरज/suuraj
moon=चाँद/chaand
star=तारा/taaraa
tree=पेड़/per
flower=फूल/phuul
sea=समुद्र/samudra
mountain=पहाड़/pahaar
river=नदी/nadii
sky=आसमान/aasmaan
car=कार/kaar
bus=बस/bas
train=रेलगाड़ी/relgaarii
plane=हवाई जहाज़/havaaii jahaaz
bicycle=साइकिल/saaikil
boat=नाव/naav
boy=लड़का/larkaa
girl=लड़की/larkii
man=आदमी/aadmii
woman=औरत/aurat
eat=खाना/khaanaa
drink=पीना/piinaa
speak=बोलना/bolnaa
sleep=सोना/sonaa
run=दौड़ना/daurnaa
read=पढ़ना/parhnaa
write=लिखना/likhnaa
play=खेलना/khelnaa
sing=गाना/gaanaa
dance=नाचना/naachnaa
live=रहना/rahnaa @to live / to stay
swim=तैरना/tairnaa
today=आज/aaj
now=अभी/abhii
always=हमेशा/hameshaa
week=हफ़्ता/haftaa
year=साल/saal
what=क्या/kyaa
who=कौन/kaun
where=कहाँ/kahaan
when=कब/kab
why=क्यों/kyon
how=कैसे/kaise
howmany=कितने/kitne
`.normalize("NFC"), "zh");

/* --------------------------------------------------------------- numbers */
// Hindi numbers up to 100 each have their own word; this course uses 1-20 and the tens.
export const HI_NUM = deepNorm([null, ["एक", "ek"], ["दो", "do"], ["तीन", "tiin"], ["चार", "chaar"], ["पाँच", "paanch"], ["छह", "chhah"], ["सात", "saat"], ["आठ", "aath"],
  ["नौ", "nau"], ["दस", "das"], ["ग्यारह", "gyaarah"], ["बारह", "baarah"], ["तेरह", "terah"], ["चौदह", "chaudah"], ["पंद्रह", "pandrah"], ["सोलह", "solah"],
  ["सत्रह", "satrah"], ["अठारह", "athaarah"], ["उन्नीस", "unniis"], ["बीस", "biis"]]);
const hiWord = (n) => HI_NUM[n];
const DEVA_DIGIT = (n) => String(n).replace(/[0-9]/g, (d) => String.fromCharCode(0x966 + +d));

/* ------------------------------------------------------------- tables */
const TABLES = deepNorm({
  vowels: {
    unit: "letter", say: true,
    hint: "अ a · आ aa · इ i · ई ii · उ u · ऊ uu · ए e · ऐ ai · ओ o · औ au",
    lesson: `# Hindi vowels (स्वर)\n\nHindi is written in **Devanagari**, from left to right, with a line along the top of each word. Vowels at the start of a word have their own letters.\n\nThey come in short and long pairs: अ (a) and आ (aa), इ (i) and ई (ii), उ (u) and ऊ (uu). Then ए (e), ऐ (ai), ओ (o), औ (au).\n\nIn this course long vowels are written double in the romanisation: आ = **aa**, ई = **ii**, ऊ = **uu**. A long vowel is held longer, and it can change the meaning of a word.`,
    items: [["अ", "a"], ["आ", "aa"], ["इ", "i"], ["ई", "ii"], ["उ", "u"], ["ऊ", "uu"], ["ए", "e"], ["ऐ", "ai"], ["ओ", "o"], ["औ", "au"]],
    modes: ["s2r", "s2r", "r2s", ["s2r", "r2s"], ["r2s", "listen2r"]],
  },
  consonants: {
    unit: "letter", say: false,
    hint: "Every consonant letter is read with a built-in a: क = ka. An h after a consonant means a puff of breath.",
    lesson: `# Hindi consonants (व्यंजन)\n\nEach consonant letter includes the vowel **a**: क is read **ka**, म is **ma**. The letters are arranged by where the sound is made in the mouth, from the throat to the lips.\n\nMany consonants come in pairs without and with a puff of breath: क ka / ख kha, ग ga / घ gha, च cha / छ chha, ज ja / झ jha, त ta / थ tha, द da / ध dha, प pa / फ pha, ब ba / भ bha.\n\nHindi also has **retroflex** sounds, made with the tip of the tongue curled back. In this chart they have a dot underneath: ट ṭa, ठ ṭha, ड ḍa, ढ ḍha, ण ṇa. The two sh-letters are श sha and ष ṣha.`,
    items: [["क", "ka"], ["ख", "kha"], ["ग", "ga"], ["घ", "gha"], ["च", "cha"], ["छ", "chha"], ["ज", "ja"], ["झ", "jha"], ["त", "ta"], ["थ", "tha"],
      ["द", "da"], ["ध", "dha"], ["न", "na"], ["प", "pa"], ["फ", "pha"], ["ब", "ba"], ["भ", "bha"], ["म", "ma"], ["य", "ya"], ["र", "ra"],
      ["ल", "la"], ["व", "va"], ["स", "sa"], ["ह", "ha"], ["श", "sha"], ["ट", "ṭa"], ["ठ", "ṭha"], ["ड", "ḍa"], ["ढ", "ḍha"], ["ण", "ṇa"], ["ष", "ṣha"]],
    modes: ["s2r", "s2r", "r2s", ["s2r", "r2s"], ["r2s", "s2r"]],
  },
  matras: {
    unit: "syllable", say: true,
    hint: "ा aa · ि i · ी ii · ु u · ू uu · े e · ै ai · ो o · ौ au",
    lesson: `# Vowel signs (मात्रा)\n\nAfter a consonant, a vowel is written as a small **sign** (मात्रा, maatraa) attached to the letter instead of a full vowel letter: क + ा = का (kaa).\n\nThe signs with क: क ka, का kaa, कि ki, की kii, कु ku, कू kuu, के ke, कै kai, को ko, कौ kau.\n\nWatch out: the sign for short **i** (ि) is written **before** the consonant even though it is pronounced after it: कि = ki. The long **ii** sign (ी) comes after: की = kii.`,
    items: [["क", "ka"], ["का", "kaa"], ["कि", "ki"], ["की", "kii"], ["कु", "ku"], ["कू", "kuu"], ["के", "ke"], ["कै", "kai"], ["को", "ko"], ["कौ", "kau"],
      ["मा", "maa"], ["मी", "mii"], ["मे", "me"], ["नो", "no"], ["नू", "nuu"], ["सि", "si"], ["सौ", "sau"], ["रा", "raa"], ["रे", "re"], ["लु", "lu"]],
    modes: ["s2r", "s2r", "r2s", ["s2r", "r2s"], ["r2s", "listen2r"]],
  },
  digits: {
    unit: "number", say: false,
    hint: "० १ २ ३ ४ ५ ६ ७ ८ ९ are 0 1 2 3 4 5 6 7 8 9.",
    lesson: `# Devanagari digits\n\nHindi can be written with the familiar digits 0-9 or with **Devanagari digits**: ० १ २ ३ ४ ५ ६ ७ ८ ९. You will see them on old buildings, in books and on some signs and stamps.\n\nThey work exactly like 0-9, with the same place value: २५ = 25 and १०० = 100. In fact, the digits we use today grew out of number shapes first used in India.\n\nTips: ० is a small circle like 0, and २ and ३ look like a 2 and a 3 with an extra curl.`,
    items: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 38, 47, 50, 66, 73, 89, 100].map((n) => [DEVA_DIGIT(n), String(n)]),
    modes: ["s2r", "s2r", "r2s", ["s2r", "r2s"], "r2s"],
    q: { s2r: (it) => `Which number is this?\n\n**${it[0]}**`, r2s: (it) => `How is **${it[1]}** written in Devanagari digits?` },
    stepOf: (it) => `**${it[0]}** = ${it[1]}.`,
  },
  tens: {
    unit: "number word", say: true,
    hint: "बीस 20 · तीस 30 · चालीस 40 · पचास 50 · साठ 60 · सत्तर 70 · अस्सी 80 · नब्बे 90 · सौ 100",
    lesson: `# Tens in Hindi\n\nIn Hindi, every number from 1 to 100 has its own word, so they have to be learned one by one. The tens are a good place to start: बीस (biis) 20, तीस (tiis) 30, चालीस (chaaliis) 40, पचास (pachaas) 50, साठ (saath) 60, सत्तर (sattar) 70, अस्सी (assii) 80, नब्बे (nabbe) 90, सौ (sau) 100.\n\nMany of them echo the small numbers: तीन (3) and तीस (30), चार (4) and चालीस (40), सात (7) and सत्तर (70).\n\nThe numbers in between blend the two parts, like इक्कीस (21) and पच्चीस (25); you will meet them later.`,
    items: [["बीस", "biis", "20"], ["तीस", "tiis", "30"], ["चालीस", "chaaliis", "40"], ["पचास", "pachaas", "50"], ["साठ", "saath", "60"],
      ["सत्तर", "sattar", "70"], ["अस्सी", "assii", "80"], ["नब्बे", "nabbe", "90"], ["सौ", "sau", "100"]],
    modes: ["m2s", "m2s", "s2m", ["s2m", "m2s"], "listen"],
    q: { m2s: (it) => `Which Hindi word means **${it[2]}**?`, s2m: (it, level) => `Which number is **${it[0]}**${level <= 3 ? ` (${it[1]})` : ""}?` },
  },
});

/* --------------------------------------------------------- text banks */
const CLOZE = deepNorm({
  hai: {
    prompt: "Choose the form of *to be* (हूँ, है, हैं or हो) that fits.",
    hint: "मैं → हूँ · यह / वह / one thing → है · हम / आप / वे → हैं · तुम → हो",
    hint2: "Find the subject at the start of the sentence: who or what is it about?",
    type: false,
    lesson: `# हूँ, है, हैं, हो: the verb *to be*\n\nThe Hindi verb *to be* comes at the **end** of the sentence and changes with the subject.\n\n**मैं ... हूँ** (main ... huun): I am. **यह / वह ... है** (yah / vah ... hai): this / he / she / it is.\n**हम / आप / वे ... हैं** (ham / aap / ve ... hain): we are, you (polite) are, they are.\n**तुम ... हो** (tum ... ho): you (familiar) are.\n\nExamples: मैं ठीक हूँ (I am fine), यह मेरा घर है (this is my house), आप कैसे हैं? (how are you?).`,
    items: [
      ["मैं ठीक ___।", "हूँ", ["है", "हैं"], "I am fine.", "With मैं (I) the verb is **हूँ**."],
      ["यह मेरा घर ___।", "है", ["हूँ", "हैं"], "This is my house.", "With यह (this) and one thing, use **है**."],
      ["हम भारत से ___।", "हैं", ["हूँ", "है"], "We are from India.", "With हम (we) use **हैं**."],
      ["वे मेरे दोस्त ___।", "हैं", ["है", "हूँ"], "They are my friends.", "With वे (they) use **हैं**."],
      ["आप कैसे ___?", "हैं", ["हूँ", "है"], "How are you?", "With आप (polite *you*) use **हैं**."],
      ["मेरा नाम राज ___।", "है", ["हूँ", "हैं"], "My name is Raj.", "The subject is नाम (name), one thing: **है**."],
      ["तुम कहाँ ___?", "हो", ["हूँ", "है"], "Where are you?", "With तुम (familiar *you*) use **हो**."],
      ["बिल्ली छोटी ___।", "है", ["हूँ", "हो"], "The cat is small.", "One cat: **है**."],
      ["मैं छात्र ___।", "हूँ", ["है", "हो"], "I am a student.", "With मैं (I) the verb is **हूँ**."],
      ["वह मेरी बहन ___।", "है", ["हूँ", "हो"], "She is my sister.", "वह (he / she) takes **है**."],
    ],
  },
  mera: {
    prompt: "Choose the right form of *my*: मेरा, मेरी or मेरे.",
    hint: "मेरा + masculine singular · मेरी + feminine · मेरे + masculine plural (or a respected person)",
    hint2: "Is the noun after the blank masculine or feminine? Singular or plural?",
    type: false,
    lesson: `# मेरा, मेरी, मेरे: *my*\n\nEvery Hindi noun is **masculine** or **feminine**, and words like *my* change to match the noun that follows (not the owner).\n\n**मेरा** (meraa) with a masculine singular noun: मेरा घर (my house), मेरा भाई (my brother).\n**मेरी** (merii) with a feminine noun: मेरी बहन (my sister), मेरी किताब (my book).\n**मेरे** (mere) with a masculine plural noun: मेरे जूते (my shoes), and also to show respect: मेरे पिता जी (my father).\n\nMany masculine nouns end in -aa (कमरा, लड़का) and many feminine nouns end in -ii (लड़की, बिल्ली), but some, like किताब and घर, simply have to be learned.`,
    items: [
      ["___ नाम सीता है।", "मेरा", ["मेरी", "मेरे"], "My name is Sita.", "नाम (name) is masculine singular: **मेरा**."],
      ["___ बहन डॉक्टर है।", "मेरी", ["मेरा", "मेरे"], "My sister is a doctor.", "बहन (sister) is feminine: **मेरी**."],
      ["___ किताब कहाँ है?", "मेरी", ["मेरा", "मेरे"], "Where is my book?", "किताब (book) is feminine: **मेरी**."],
      ["___ घर बड़ा है।", "मेरा", ["मेरी", "मेरे"], "My house is big.", "घर (house) is masculine singular: **मेरा**."],
      ["___ माँ शिक्षिका हैं।", "मेरी", ["मेरा", "मेरे"], "My mother is a teacher.", "माँ is feminine: **मेरी**. (हैं shows respect.)"],
      ["___ दोस्त आ रहे हैं।", "मेरे", ["मेरा", "मेरी"], "My friends are coming.", "दोस्त is masculine plural here (see रहे हैं): **मेरे**."],
      ["___ भाई स्कूल जाता है।", "मेरा", ["मेरी", "मेरे"], "My brother goes to school.", "भाई (brother) is masculine singular (जाता है): **मेरा**."],
      ["___ बिल्ली सफ़ेद है।", "मेरी", ["मेरा", "मेरे"], "My cat is white.", "बिल्ली (cat) is feminine: **मेरी**."],
      ["___ जूते नए हैं।", "मेरे", ["मेरा", "मेरी"], "My shoes are new.", "जूते (shoes) is masculine plural: **मेरे**."],
    ],
  },
});
const SENTENCES = deepNorm({
  basic: [
    ["मेरा नाम राज है।", "My name is Raj."], ["यह मेरी किताब है।", "This is my book."], ["मैं भारत से हूँ।", "I am from India."],
    ["मैं पानी पीता हूँ।", "I drink water. (a boy speaking)"], ["वह स्कूल जाती है।", "She goes to school."], ["हम हिंदी सीखते हैं।", "We are learning Hindi."],
    ["आज मौसम अच्छा है।", "The weather is nice today.", ["मौसम आज अच्छा है।"]], ["मेरे पास एक बिल्ली है।", "I have a cat."], ["बच्चे पार्क में खेलते हैं।", "The children play in the park."],
    ["मुझे आम पसंद है।", "I like mango."],
    ["मैं हर सुबह स्कूल बस से जाता हूँ।", "Every morning I go to school by bus. (a boy speaking)", ["हर सुबह मैं स्कूल बस से जाता हूँ।", "मैं हर सुबह बस से स्कूल जाता हूँ।"]],
    ["मेरी माँ रसोई में खाना बनाती हैं।", "My mother cooks food in the kitchen."],
    ["हम रविवार को पार्क में खेलते हैं।", "On Sunday we play in the park.", ["रविवार को हम पार्क में खेलते हैं।"]],
  ],
});
const READINGS = deepNorm({
  passage: [
    { title: "मेरा परिवार", text: ["मेरा नाम प्रिया है।", "मैं दस साल की हूँ।", "मेरे परिवार में चार लोग हैं।", "मेरे पापा डॉक्टर हैं और मेरी माँ शिक्षिका हैं।", "मेरे पास एक कुत्ता भी है।"],
      qs: [["How old is Priya?", "Ten", ["Four", "Eight", "Twelve"], "दस साल की हूँ = I am ten years old."],
        ["How many people are in Priya's family?", "Four", ["Three", "Five", "Ten"], "चार लोग = four people."],
        ["What is Priya's father's job?", "Doctor", ["Teacher", "Driver", "Shopkeeper"], "मेरे पापा डॉक्टर हैं = my dad is a doctor."],
        ["Which pet does Priya have?", "A dog", ["A cat", "A parrot", "A rabbit"], "एक कुत्ता = a dog."]] },
    { title: "बाज़ार", text: ["रविवार को राहुल बाज़ार गया।", "उसने सेब और केले खरीदे।", "उसने दूध भी खरीदा।", "फिर वह घर वापस आया।"],
      qs: [["When did Rahul go to the market?", "On Sunday", ["On Monday", "On Saturday", "On Friday"], "रविवार = Sunday."],
        ["Which fruit did he buy?", "Apples and bananas", ["Mangoes and grapes", "Oranges", "Tomatoes and potatoes"], "सेब और केले = apples and bananas."],
        ["What else did he buy?", "Milk", ["Bread", "Tea", "Rice"], "दूध भी खरीदा = also bought milk."]] },
    { title: "मेरा स्कूल", text: ["मेरा स्कूल बड़ा है।", "स्कूल में एक बड़ा पुस्तकालय है।", "मुझे हिंदी पसंद है।", "मेरी दोस्त का नाम अनु है।"],
      qs: [["What is the writer's school like?", "Big", ["Small", "Old", "Far away"], "मेरा स्कूल बड़ा है = my school is big."],
        ["What does the school have?", "A big library", ["A swimming pool", "A zoo", "A cinema"], "एक बड़ा पुस्तकालय = a big library."],
        ["Which subject does the writer like?", "Hindi", ["Maths", "Science", "Art"], "मुझे हिंदी पसंद है = I like Hindi."],
        ["What is the writer's friend called?", "Anu", ["Priya", "Sita", "Raj"], "मेरी दोस्त का नाम अनु है = my friend's name is Anu."]] },
  ],
});
const TRANS = deepNorm([
  ["मैं हिंदी बोलता हूँ।", "I speak Hindi. (a man or boy speaking)", ["मैं हिंदी नहीं बोलता।", "वह हिंदी बोलता है।"], ["I don't speak Hindi.", "He speaks Hindi."], "बोलता हूँ = I speak (masculine form)."],
  ["यह मेरी किताब है।", "This is my book.", ["यह तुम्हारी किताब है।", "वह मेरी किताब है।"], ["This is your book.", "That is my book."], "यह = this; मेरी = my (किताब is feminine)."],
  ["मुझे चाय पसंद है।", "I like tea.", ["मुझे चाय पसंद नहीं है।", "मुझे पानी पसंद है।"], ["I don't like tea.", "Tea likes me."], "मुझे ... पसंद है = I like ... (literally: to me ... is pleasing)."],
  ["स्टेशन कहाँ है?", "Where is the station?", ["स्टेशन क्या है?", "स्टेशन कब है?"], ["What is the station?", "When is the station?"], "कहाँ = where."],
  ["पानी दीजिए।", "Please give me water.", ["पानी पीजिए।", "पानी नहीं है।"], ["Please drink water.", "There is no water."], "दीजिए = please give (polite)."],
  ["मैं भारत जाना चाहता हूँ।", "I want to go to India. (a man or boy speaking)", ["मैं भारत गया।", "मैं भारत से आया।"], ["I went to India.", "I came from India."], "चाहता हूँ = I want."],
  ["अभी कितने बजे हैं?", "What time is it now?", ["अभी आप कहाँ हैं?", "आप कैसे हैं?"], ["Where are you now?", "How are you?"], "कितने बजे = what time (literally: how many o'clock)."],
  ["मेरे पास एक साइकिल है।", "I have a bicycle.", ["मेरे पास एक कार है।", "उसके पास एक साइकिल है।"], ["I have a car.", "I want a bicycle."], "मेरे पास ... है = I have ... (for things)."],
]);
const FACTS = deepNorm({
  culture: { hint: "Think about everyday life in India.",
    lesson: `# Hindi language and culture\n\nHindi is one of the most widely spoken languages in the world. It is an official language of India's central government (together with English), and it is spoken alongside many other Indian languages.\n\nEveryday Hindi is very close to **Urdu**: speakers understand each other easily, although Urdu is written in a script based on Arabic letters.\n\nPeople greet each other with **नमस्ते**, often with the palms pressed together. Adding **-जी** after a name or title shows respect: गांधी जी, माता जी. Famous festivals include **Diwali**, the festival of lights, and **Holi**, the festival of colours.`,
    items: [
      ["How do people often greet each other in India?", "Namaste, with palms pressed together", ["A deep bow from the waist", "A kiss on both cheeks", "A high five"], "नमस्ते is said with the palms together near the chest."],
      ["What is Diwali?", "The festival of lights", ["The festival of colours", "A summer sports festival", "A day of silence"], "Homes are lit with lamps and candles for Diwali."],
      ["What is Holi known as?", "The festival of colours", ["The festival of lights", "A fasting month", "A harvest of tea"], "People throw coloured powder and water at Holi."],
      ["What is the capital of India?", "New Delhi", ["Mumbai", "Kolkata", "Chennai"], "New Delhi (नई दिल्ली) is the capital."],
      ["Which language is very close to Hindi in everyday speech?", "Urdu", ["Japanese", "Russian", "Arabic"], "Hindi and Urdu speakers understand each other in daily conversation."],
      ["What can the Hindi word कल (kal) mean?", "Both yesterday and tomorrow", ["Only today", "Only now", "Never"], "The verb's tense tells you which one is meant."],
      ["Which word is the polite way to say *you*?", "आप (aap)", ["तुम (tum)", "तू (tuu)", "वह (vah)"], "आप is used with elders, teachers and strangers."],
      ["What does adding -जी after a name show?", "Respect", ["That the person is a child", "That the person is absent", "A question"], "गांधी जी = respected Gandhi."],
      ["Which of these is an Indian flatbread?", "रोटी (rotii)", ["चावल (chaaval)", "दूध (duudh)", "सेब (seb)"], "रोटी is a round flatbread; चावल is rice, दूध milk, सेब apple."],
    ] },
  script: { hint: "Think about how Devanagari letters and vowel signs work.",
    lesson: `# How Devanagari works\n\nDevanagari is written from **left to right**. Most letters hang from a line along the top, the **शिरोरेखा** (shirorekhaa), which joins the letters of a word together.\n\nEach consonant letter carries a built-in **a** (क = ka). Other vowels after a consonant are written as **vowel signs** (मात्रा): का kaa, कि ki, की kii, कु ku. A dot on top (ं) or a moon with a dot (ँ) shows a nasal sound.\n\nA sentence ends with a vertical line **।**, called पूर्ण विराम (full stop). Devanagari is also used for Sanskrit, Marathi and Nepali.`,
    items: [
      ["In which direction is Devanagari written?", "Left to right", ["Right to left", "Top to bottom", "Bottom to top"], "Like English, Devanagari runs from left to right."],
      ["What is the line along the top of Devanagari words called?", "शिरोरेखा (the headline)", ["पूर्ण विराम (full stop)", "मात्रा (vowel sign)", "अनुस्वार (nasal dot)"], "The headline joins the letters of a word."],
      ["How does a sentence end in written Hindi?", "With a vertical line ।", ["With a dot .", "With a star *", "With a hyphen -"], "। is called पूर्ण विराम."],
      ["Which other languages are written in Devanagari?", "Sanskrit, Marathi and Nepali", ["Arabic and Persian", "Russian and Serbian", "Korean and Japanese"], "Devanagari is shared by several languages of South Asia."],
      ["What does a vowel sign (मात्रा) do?", "Adds a vowel to a consonant (क + ा = का)", ["Doubles the consonant", "Makes a capital letter", "Ends a sentence"], "Vowel signs attach to consonants."],
      ["What does the dot ं usually show?", "A nasal sound (like n or m)", ["A long vowel", "A question", "A doubled consonant"], "हिंदी = hindii, with a nasal n."],
      ["Which vowel is built into a consonant letter like क?", "a (क = ka)", ["i", "u", "No vowel at all"], "Every consonant letter includes a short a unless another sign is added."],
      ["In कि (ki), where is the vowel sign for short i written?", "Before the consonant", ["After the consonant", "Under the consonant", "It is not written"], "ि is written first but pronounced after the consonant."],
    ] },
  grammar: { hint: "Think about word order, gender and agreement in Hindi.",
    lesson: `# Hindi grammar in brief\n\nHindi puts the **verb at the end**: मैं पानी पीता हूँ = I water drink (I drink water).\n\nNouns are **masculine or feminine**, and adjectives, *my / your* and many verbs agree with them. Verbs also show the speaker's gender: a boy says मैं जाता हूँ (I go), a girl says मैं जाती हूँ.\n\nWords like *in*, *on* and *from* come **after** the noun (postpositions): घर में (in the house), मेज़ पर (on the table), भारत से (from India). To say *I like*, Hindi says *to me ... is pleasing*: मुझे चाय पसंद है.`,
    items: [
      ["Where does the verb usually go in a Hindi sentence?", "At the end", ["At the start", "After the subject", "Anywhere at all"], "मैं पानी पीता हूँ: the verb पीता हूँ comes last."],
      ["How many grammatical genders do Hindi nouns have?", "Two (masculine and feminine)", ["Three", "None", "Four"], "Every noun is masculine or feminine."],
      ["Why do people say मैं जाता हूँ or मैं जाती हूँ?", "The verb shows the speaker's gender", ["One is past and one is future", "One is a question", "One is polite and one is rude"], "जाता is masculine, जाती feminine."],
      ["Where does में (in) go in घर में (in the house)?", "After the noun", ["Before the noun", "At the start of the sentence", "It is left out"], "Hindi uses postpositions."],
      ["What does मुझे हिंदी पसंद है literally mean?", "To me, Hindi is pleasing", ["I am Hindi", "I speak Hindi well", "Hindi likes me"], "This is how Hindi says *I like Hindi*."],
      ["What is the feminine form of बड़ा (big)?", "बड़ी", ["बड़े", "बड़ो", "बड़ाई"], "Adjectives ending in -aa change to -ii for feminine nouns."],
      ["Which word means *not*?", "नहीं (nahiin)", ["हाँ (haan)", "भी (bhii)", "और (aur)"], "मैं नहीं जाता = I don't go."],
      ["Which postposition means *from*?", "से (se)", ["में (men)", "पर (par)", "को (ko)"], "भारत से = from India."],
    ] },
});

export const LANG = makeLang({
  code: "hi", tag: TAG, name: "Hindi", bank: BANK, romName: "simple Hunterian-style romanisation",
  tips: deepNorm([
    "**Writing:** Devanagari is written left to right, with a line along the top of each word. The romanisation in brackets doubles long vowels (aa, ii, uu) and adds h for breathy sounds (kh, gh, bh).",
    "**Pronunciation:** Hindi has breathy and non-breathy pairs (क ka / ख kha) and retroflex sounds made with the tongue curled back (ट, ड). Listen to the speaker and copy.",
    "**Gender:** every noun is masculine or feminine, and adjectives and verbs agree with it.",
  ]),
  topicTip: (t) => ({
    family: "**Culture:** Hindi has separate words for grandparents on the father's side (दादा, दादी) and the mother's side (नाना, नानी).",
    greetings: "**Culture:** नमस्ते works for hello and goodbye at any time of day, and is often said with the palms pressed together.",
    days: "**Pattern:** every day ends in वार (day). Many are named after the sun, moon and planets: रविवार (sun), सोमवार (moon).",
    colors: "**Grammar:** colours ending in -aa change for feminine nouns: नीला (blue) → नीली.",
    food: "**Culture:** a typical meal might include rice, dal (lentils), vegetables and roti, a round flatbread.",
  }[t] || ""),
  numWord: hiWord,
  numHint: (n) => (n <= 10 ? "एक, दो, तीन, चार, पाँच, छह, सात, आठ, नौ, दस." : "11 to 20: ग्यारह, बारह, तेरह, चौदह, पंद्रह, सोलह, सत्रह, अठारह, उन्नीस, बीस."),
  numExplain: (n) => (n > 10 && n < 20 ? `${n} has its own word in Hindi; many of the teens end in -ह (-h): ग्यारह 11, बारह 12, तेरह 13.` : ""),
  numLesson: (max) => `# Numbers in Hindi${max ? ` (to ${max})` : ""}\n\n1 एक (ek), 2 दो (do), 3 तीन (tiin), 4 चार (chaar), 5 पाँच (paanch), 6 छह (chhah), 7 सात (saat), 8 आठ (aath), 9 नौ (nau), 10 दस (das).\n\n${max > 10 ? "11 to 20: ग्यारह (gyaarah) 11, बारह (baarah) 12, तेरह (terah) 13, चौदह (chaudah) 14, पंद्रह (pandrah) 15, सोलह (solah) 16, सत्रह (satrah) 17, अठारह (athaarah) 18, उन्नीस (unniis) 19, बीस (biis) 20.\n\n" : ""}Unlike English, every Hindi number up to 100 has its own word, so it pays to learn them in small groups and say them aloud.`,
  cloze: CLOZE, sentences: SENTENCES, readings: READINGS, trans: TRANS, facts: FACTS, tables: TABLES,
  orderTip: "Hindi order: subject first, then the object or place, and the verb (with हूँ / है / हैं) at the very end.",
  orderLesson: deepNorm(`# Hindi word order\n\nHindi puts the **verb last**: *मैं पानी पीता हूँ* = I water drink.\n\nThe usual order is subject, then time, then place, then object, then verb: *हम आज पार्क में खेलते हैं* (we play in the park today).\n\nWords for *in*, *on*, *from* come **after** the noun: पार्क में (in the park), भारत से (from India).\n\nA question with क्या at the start or a rising voice at the end keeps the same order. Sentences end with the full-stop line ।.`),
  readingLesson: deepNorm(`# Reading Hindi\n\nRead each word left to right, letter by letter, using the vowel signs. Find the verb at the end of each sentence: है / हैं (is / are), and past forms like गया (went) or खरीदा (bought).\n\nWatch the small words after nouns: में (in), से (from), को (to / on), का / की / के (of, 's).\n\nAge is said with साल: मैं दस साल की हूँ = I am ten years old (a girl speaking).`),
  translateLesson: deepNorm(`# Translating Hindi\n\nThe verb comes last and agrees with the speaker or subject: बोलता हूँ (I speak, said by a boy or man), बोलती हूँ (said by a girl or woman).\n\nSome English verbs work differently in Hindi: *I like X* is मुझे X पसंद है (to me X is pleasing), and *I have (a thing)* is मेरे पास ... है (near me is ...).\n\nPolite requests end in -इए: दीजिए (please give), पीजिए (please drink), बैठिए (please sit).`),
});

/* -------------------------------------------------------------- skills */
const S = (id, name, grade, topic, gen, params, extra = {}) => ({ id: "lang-hi-" + id, name, grade, category: "hindi", topic, gen, params: { lang: "hi", ...params }, ...extra });
export const SKILLS = [
  S("pk-colors", "Colours in Hindi", "prek", "First words", "lang.picture", { topics: ["colors"] }, { keywords: ["रंग"] }),
  S("pk-animals", "Animals in Hindi", "prek", "First words", "lang.picture", { topics: ["animals"] }, { keywords: ["जानवर"] }),
  S("k-family", "Family words in Hindi", "k", "First words", "lang.picture", { topics: ["family"] }),
  S("k-food", "Food in Hindi", "k", "First words", "lang.picture", { topics: ["food"] }),
  S("g1-greetings", "Greetings in Hindi", "1", "Greetings", "lang.vocab", { topics: ["greetings"] }, { keywords: ["namaste", "dhanyavaad"] }),
  S("g1-numbers10", "Count to 10 in Hindi", "1", "Numbers", "lang.numbers", { max: 10, pic: true }),
  S("g2-vowels", "Hindi vowel letters", "2", "Writing system", "lang.table", { table: "vowels" }, { keywords: ["devanagari"] }),
  S("g3-consonants", "Hindi consonant letters", "3", "Writing system", "lang.table", { table: "consonants" }, { keywords: ["devanagari"] }),
  S("g3-matras", "Vowel signs (matras)", "3", "Writing system", "lang.table", { table: "matras" }, { keywords: ["devanagari"] }),
  S("g3-digits", "Devanagari digits", "3", "Numbers", "lang.table", { table: "digits" }),
  S("g4-numbers20", "Numbers to 20 in Hindi", "4", "Numbers", "lang.numbers", { max: 20 }),
  S("g4-tens", "Tens in Hindi", "4", "Numbers", "lang.table", { table: "tens" }),
  S("g4-days-time", "Days and time words in Hindi", "4", "Calendar", "lang.vocab", { topics: ["days", "time"] }),
  S("g5-body-home", "Body and home in Hindi", "5", "Vocabulary", "lang.vocab", { topics: ["body", "house"] }),
  S("g5-match", "Match Hindi words to meanings", "5", "Vocabulary review", "lang.match", { topics: ["animals", "food", "nature", "transport", "colors"] }),
  S("g6-school-town", "School, town and travel in Hindi", "6", "Vocabulary", "lang.vocab", { topics: ["classroom", "places", "transport"] }),
  S("g6-hai", "हूँ, है, हैं, हो: the verb to be", "6", "Grammar", "lang.cloze", { bank: "hai" }),
  S("g7-mera", "मेरा, मेरी, मेरे: my", "7", "Grammar", "lang.cloze", { bank: "mera" }),
  S("g7-actions", "Verbs and question words in Hindi", "7", "Vocabulary", "lang.vocab", { topics: ["actions", "questions", "people"] }),
  S("g8-sentences", "Build Hindi sentences", "8", "Sentences", "lang.order", { set: "basic" }),
  S("g9-reading", "Read short Hindi texts", "9", "Reading", "lang.reading", { set: "passage" }),
  S("g10-translate", "Translate Hindi sentences", "10", "Translation", "lang.translate", {}),
  S("g11-culture", "Hindi language and culture", "11", "Culture", "lang.facts", { bank: "culture" }),
  S("g12-script", "How Devanagari works", "12", "Writing system", "lang.facts", { bank: "script" }),
  S("c-grammar", "Hindi grammar in brief", "college", "Grammar", "lang.facts", { bank: "grammar" }),
];
