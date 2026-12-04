// FreeArithmetic Languages: Latin (high school and college). Read aloud with the it-IT voice
// (ecclesiastical-style pronunciation); macrons are shown but never required in answers.
import { parseBank, acceptList, say, choose, L, strip } from "./common.js";

const TAG = "it-IT";
const BANK = parseBank(`
red=ruber
blue=caeruleus
green=viridis
yellow=flāvus
black=niger
white=albus
dog=canis/m
cat=fēlēs/f
bird=avis/f
fish=piscis/m
horse=equus/m
cow=vacca/f
pig=porcus/m
duck=anas/f
rabbit=cunīculus/m
mouse=mūs/m
lion=leō/m
elephant=elephantus/m
bear=ursus/m
frog=rāna/f
monkey=sīmia/f
snake=serpēns/f
sheep=ovis/f
chicken=gallīna/f
turtle=testūdō/f
mother=māter/f
father=pater/m
brother=frāter/m
sister=soror/f
grandmother=avia/f
grandfather=avus/m
baby=īnfāns/m
family=familia/f
son=fīlius/m
daughter=fīlia/f
uncle=avunculus/m @uncle (mother's brother)
eye=oculus/m
ear=auris/f
nose=nāsus/m
mouth=ōs/n
hand=manus/f
foot=pēs/m
arm=bracchium/n
leg=crūs/n
tooth=dēns/m
head=caput/n
hair=capillus/m
face=faciēs/f
hello=salvē
goodbye=valē
thanks=grātiās tibi agō @thank you
yes=ita
no=minimē
book=liber/m
pen=stilus/m @pen (stylus)
door=iānua/f
paper=charta/f
school=schola/f
table=mēnsa/f
window=fenestra/f
apple=mālum/n
bread=pānis/m
milk=lac/n
water=aqua/f
egg=ōvum/n
cheese=cāseus/m
grape=ūva/f
meat=carō/f
house=domus/f
garden=hortus/m
bed=lectus/m
city=urbs/f
street=via/f @road / street
sun=sōl/m
moon=lūna/f
star=stella/f
tree=arbor/f
flower=flōs/m
sea=mare/n
mountain=mōns/m
river=flūmen/n
sky=caelum/n
boat=nāvis/f @ship
boy=puer/m
girl=puella/f
man=vir/m
woman=fēmina/f
eat=edere
drink=bibere
sleep=dormīre
run=currere
read=legere
write=scrībere
play=lūdere
sing=cantāre
live=vīvere
swim=natāre
today=hodiē
tomorrow=crās
yesterday=heri
now=nunc
always=semper
never=numquam
year=annus/m
what=quid?
who=quis?
where=ubi?
when=quandō?
why=cūr?
how=quōmodo?
howmany=quot?
`, "eu");
const sayClean = (s) => strip(s);

/* ------------------------------------------------------- declensions */
export const CASES = ["nominative", "genitive", "dative", "accusative", "ablative"];
const ENDINGS = {
  1: { sg: ["a", "ae", "ae", "am", "ā"], pl: ["ae", "ārum", "īs", "ās", "īs"] },
  "2m": { sg: ["us", "ī", "ō", "um", "ō"], pl: ["ī", "ōrum", "īs", "ōs", "īs"] },
  "2n": { sg: ["um", "ī", "ō", "um", "ō"], pl: ["a", "ōrum", "īs", "a", "īs"] },
  3: { sg: ["", "is", "ī", "em", "e"], pl: ["ēs", "um", "ibus", "ēs", "ibus"] },
};
const N = (nom, stem, decl, g, en) => ({ nom, stem, decl, g, en });
export const NOUNS = [
  N("puella", "puell", 1, "f", "girl"), N("aqua", "aqu", 1, "f", "water"), N("terra", "terr", 1, "f", "land"), N("via", "vi", 1, "f", "road"),
  N("rosa", "ros", 1, "f", "rose"), N("stella", "stell", 1, "f", "star"), N("silva", "silv", 1, "f", "forest"), N("īnsula", "īnsul", 1, "f", "island"),
  N("fēmina", "fēmin", 1, "f", "woman"), N("fābula", "fābul", 1, "f", "story"), N("nauta", "naut", 1, "m", "sailor"), N("agricola", "agricol", 1, "m", "farmer"),
  N("servus", "serv", "2m", "m", "servant"), N("amīcus", "amīc", "2m", "m", "friend"), N("dominus", "domin", "2m", "m", "master"), N("equus", "equ", "2m", "m", "horse"),
  N("lupus", "lup", "2m", "m", "wolf"), N("hortus", "hort", "2m", "m", "garden"), N("annus", "ann", "2m", "m", "year"), N("puer", "puer", "2m", "m", "boy"), N("ager", "agr", "2m", "m", "field"),
  N("bellum", "bell", "2n", "n", "war"), N("dōnum", "dōn", "2n", "n", "gift"), N("templum", "templ", "2n", "n", "temple"), N("verbum", "verb", "2n", "n", "word"),
  N("oppidum", "oppid", "2n", "n", "town"), N("caelum", "cael", "2n", "n", "sky"),
  // 3rd declension (masculine / feminine consonant stems): nominative is learned, other forms = stem + ending.
  N("rēx", "rēg", 3, "m", "king"), N("lēx", "lēg", 3, "f", "law"), N("vōx", "vōc", 3, "f", "voice"), N("dux", "duc", 3, "m", "leader"),
  N("mīles", "mīlit", 3, "m", "soldier"), N("pater", "patr", 3, "m", "father"), N("māter", "mātr", 3, "f", "mother"), N("frāter", "frātr", 3, "m", "brother"),
  N("soror", "sorōr", 3, "f", "sister"), N("homō", "homin", 3, "m", "person"), N("labor", "labōr", 3, "m", "work"),
];
export function decline(nn, ci, num) {
  if (num === "sg" && ci === 0) return nn.nom;
  if (nn.decl === "2m" && num === "sg" && ci === 0) return nn.nom;
  return nn.stem + ENDINGS[nn.decl][num][ci];
}
const declName = (nn) => (nn.decl === 1 ? "1st declension" : nn.decl === "2m" ? "2nd declension (masculine)" : nn.decl === 3 ? "3rd declension" : "2nd declension (neuter)");
const CASE_USE = { nominative: "the subject", genitive: "'of' / possession", dative: "'to / for' (indirect object)", accusative: "the direct object", ablative: "'by / with / from / in'" };

/* ------------------------------------------------------- conjugation */
const PRON = ["I", "you (sg.)", "he / she / it", "we", "you (pl.)", "they"];
const PNAME = ["1st person singular", "2nd person singular", "3rd person singular", "1st person plural", "2nd person plural", "3rd person plural"];
const V = (inf, en, c) => ({ inf, en, c, stem: inf.slice(0, -3) + (c === 1 ? "ā" : "ē") });
const VERBS = [
  ...[["amāre", "to love"], ["laudāre", "to praise"], ["portāre", "to carry"], ["vocāre", "to call"], ["labōrāre", "to work"], ["ambulāre", "to walk"],
    ["nāvigāre", "to sail"], ["spectāre", "to watch"], ["cantāre", "to sing"], ["pugnāre", "to fight"], ["parāre", "to prepare"], ["habitāre", "to live"]].map(([i, e]) => V(i, e, 1)),
  ...[["monēre", "to warn"], ["habēre", "to have"], ["vidēre", "to see"], ["timēre", "to fear"], ["docēre", "to teach"], ["tenēre", "to hold"],
    ["sedēre", "to sit"], ["respondēre", "to answer"], ["terrēre", "to frighten"], ["movēre", "to move"]].map(([i, e]) => V(i, e, 2)),
  { inf: "esse", en: "to be", c: 0, irr: { present: "sum es est sumus estis sunt".split(" "), imperfect: "eram erās erat erāmus erātis erant".split(" "), future: "erō eris erit erimus eritis erunt".split(" ") } },
];
// 3rd, 3rd -iō and 4th conjugation verbs (present tense only; used by the "34" skill).
const V34 = (inf, en, c, stem) => ({ inf, en, c, stem });
const VERBS34 = [V34("regere", "to rule", 3, "reg"), V34("dūcere", "to lead", 3, "dūc"), V34("mittere", "to send", 3, "mitt"), V34("scrībere", "to write", 3, "scrīb"),
  V34("legere", "to read", 3, "leg"), V34("currere", "to run", 3, "curr"), V34("capere", "to take", "3io", "cap"), V34("facere", "to make / do", "3io", "fac"),
  V34("audīre", "to hear", 4, "aud"), V34("venīre", "to come", 4, "ven"), V34("dormīre", "to sleep", 4, "dorm"), V34("sentīre", "to feel", 4, "sent")];
const END34 = { 3: ["ō", "is", "it", "imus", "itis", "unt"], "3io": ["iō", "is", "it", "imus", "itis", "iunt"], 4: ["iō", "īs", "it", "īmus", "ītis", "iunt"] };
const CNAME34 = { 3: "3rd conjugation", "3io": "3rd conjugation (-iō type)", 4: "4th conjugation" };
const PRES = ["ō", "s", "t", "mus", "tis", "nt"], IMPF = ["bam", "bās", "bat", "bāmus", "bātis", "bant"], FUTE = ["bō", "bis", "bit", "bimus", "bitis", "bunt"];
const short = (st) => st.slice(0, -1) + strip(st.slice(-1)); // ā → a, ē → e
export function conjLa(v, tense, p) {
  if (v.irr) return v.irr[tense][p];
  if (END34[v.c]) return v.stem + END34[v.c][p];
  if (tense === "present") {
    if (p === 0) return v.c === 1 ? v.stem.slice(0, -1) + "ō" : short(v.stem) + "ō";
    if (p === 2 || p === 5) return short(v.stem) + PRES[p];
    return v.stem + PRES[p];
  }
  return v.stem + (tense === "imperfect" ? IMPF : FUTE)[p];
}

/* --------------------------------------------------------- text banks */
const TRANS = [
  ["Puella rosam portat.", "The girl carries a rose.", ["Puellam rosa portat.", "Puellae rosās portant."], ["The rose carries the girl.", "The girls carry roses."], "*Puella* (nominative) is the subject; *rosam* (accusative) is the object."],
  ["Agricola equum videt.", "The farmer sees the horse.", ["Agricolam equus videt.", "Agricolae equōs vident."], ["The horse sees the farmer.", "The farmers see the horses."], "-a nominative subject, -um accusative object."],
  ["Nautae in īnsulā habitant.", "The sailors live on the island.", ["Nauta in īnsulā habitat.", "Nautae ad īnsulam nāvigant."], ["The sailor lives on the island.", "The sailors sail to the island."], "*Nautae* + *habitant* (plural); *in* + ablative = location."],
  ["Servī dominum timent.", "The servants fear the master.", ["Servum dominus timet.", "Servī dominō respondent."], ["The master fears the servant.", "The servants answer the master."], "*Servī* nominative plural; *dominum* accusative singular."],
  ["Magister puerīs fābulam narrat.", "The teacher tells the boys a story.", ["Magister puerōs fābulā narrat.", "Puerī magistrō fābulam narrant."], ["The boys tell the teacher a story.", "The teacher tells a story about a boy."], "*Puerīs* is dative: to / for the boys."],
  ["Amīcus meus in hortō erat.", "My friend was in the garden.", ["Amīcus meus in hortō est.", "Amīcus meus in hortō erit."], ["My friend is in the garden.", "My friend will be in the garden."], "*Erat* is the imperfect of *esse*: was."],
  ["Crās ad oppidum ambulābimus.", "Tomorrow we will walk to the town.", ["Heri ad oppidum ambulābāmus.", "Crās ad oppidum ambulant."], ["Yesterday we were walking to the town.", "Tomorrow they walk to the town."], "-bimus = future, we."],
  ["Lupī in silvīs habitant.", "Wolves live in the forests.", ["Lupus in silvā habitat.", "Lupōs in silvīs habent."], ["A wolf lives in the forest.", "They have wolves in the forests."], "*Silvīs* is ablative plural after *in*."],
];
const READINGS = {
  passage: [
    { title: "Fābula dē agricolā", text: ["Agricola in agrō labōrat.", "Fīlia agricolae aquam portat.", "Subitō lupus ex silvā venit!", "Puella clāmat; agricola lupum videt et fugat.", "Posteā agricola et fīlia in casā cēnant."],
      qs: [["Where is the farmer working?", "In the field", ["In the forest", "In the house", "On a ship"], "*in agrō* = in the field."],
        ["What does the farmer's daughter carry?", "Water", ["Roses", "Bread", "Wood"], "*aquam portat* = carries water."],
        ["What comes out of the forest?", "A wolf", ["A bear", "A horse", "A sailor"], "*lupus ex silvā venit*."],
        ["What happens at the end?", "They have dinner in the cottage", ["The wolf eats the girl", "They sail away", "The farmer sells the field"], "*in casā cēnant* = they dine in the cottage."]] },
    { title: "Nautae et īnsula", text: ["Nautae ad īnsulam parvam nāvigant.", "In īnsulā est templum antīquum.", "Nautae templum spectant et deam laudant.", "Deinde dōna in templō pōnunt et ad patriam nāvigant."],
      qs: [["Where are the sailors sailing?", "To a small island", ["To a big city", "Home", "To a forest"], "*ad īnsulam parvam*."],
        ["What is on the island?", "An ancient temple", ["A farm", "A castle", "A school"], "*templum antīquum*."],
        ["What do the sailors leave in the temple?", "Gifts", ["Their ship", "Weapons", "Food"], "*dōna in templō pōnunt*."]] },
  ],
};
const FACTS = {
  derivatives: { hint: "Find the English word that shares the Latin root and meaning.",
    lesson: `# English derivatives\n\nAbout half of English vocabulary comes from Latin, directly or through French. Knowing a Latin root helps you guess hundreds of English words.\n\n*aqua* (water) → aquarium, aquatic, aqueduct\n*terra* (land) → terrain, territory, terrestrial\n*portāre* (to carry) → portable, transport, export\n*vidēre / vīsum* (to see) → video, vision, visible\n\nWhen you meet a long English word, look for a Latin root inside it.`,
    items: [
      ["Which English word comes from Latin *aqua* (water)?", "aquarium", ["equal", "acquire", "quarry"], "*aqua* → aquarium, aquatic."],
      ["Which English word comes from *portāre* (to carry)?", "portable", ["important", "porch", "pore"], "Something portable can be carried."],
      ["Which English word comes from *terra* (land)?", "territory", ["terrible", "terrific", "error"], "*terra* → territory, terrain."],
      ["Which English word comes from *māter* (mother)?", "maternal", ["mature", "mathematics", "mattress"], "Maternal = motherly."],
      ["Which English word comes from *amīcus* (friend)?", "amicable", ["amazing", "ammunition", "amusement"], "Amicable = friendly."],
      ["Which English word comes from *scrībere* (to write)?", "describe", ["scrub", "scream", "screen"], "*scrībere* → describe, script, scribe."],
      ["Which English word comes from *stella* (star)?", "stellar", ["steal", "stall", "style"], "Stellar = of the stars."],
      ["Which English word comes from *timēre* (to fear)?", "timid", ["timer", "timber", "tiny"], "Timid = fearful, shy."],
      ["Which English word comes from *docēre* (to teach)?", "doctor", ["dock", "dog", "dot"], "A doctor was originally a teacher."],
      ["Which English word comes from *pēs, pedis* (foot)?", "pedal", ["pear", "pet", "pencil"], "Pedals are pushed with the feet."],
    ] },
  mottos: { hint: "Translate word by word, then think of what the phrase means as a whole.",
    lesson: `# Latin phrases still in use\n\nLatin lives on in mottos, law, science and everyday English. *Etc.* is *et cetera* (and the rest); *e.g.* is *exemplī grātiā* (for the sake of example); *a.m.* is *ante merīdiem* (before midday).\n\nCountries, schools and armies use Latin mottos because Latin is short, solemn and doesn't change.`,
    items: [
      ["What does *carpe diem* mean?", "Seize the day", ["Carry the day", "Every day", "Day of fish"], "*carpe* = pluck / seize, *diem* = day."],
      ["What does *E plūribus ūnum* mean?", "Out of many, one", ["One for all", "Many are better", "Unity is strength"], "The traditional motto on the seal of the United States."],
      ["What does *Vēnī, vīdī, vīcī* mean?", "I came, I saw, I conquered", ["I saw, I came, I won", "I live, I see, I win", "We came and saw"], "Attributed to Julius Caesar after a quick victory."],
      ["What does *tempus fugit* mean?", "Time flies", ["Temple of escape", "Time stops", "The weather changes"], "*tempus* = time, *fugit* = flees."],
      ["What does *per aspera ad astra* mean?", "Through hardships to the stars", ["Fly to the stars", "Astronomy is hard", "Stars are far"], "A motto of many schools and air forces."],
      ["What does *a.m.* (*ante merīdiem*) mean?", "Before midday", ["After midnight", "In the morning sun", "At midday"], "*ante* = before, *merīdiem* = midday."],
      ["What does *semper fidēlis* mean?", "Always faithful", ["Always first", "Faith is simple", "Forever free"], "Motto of the U.S. Marine Corps."],
      ["What does *mēns sāna in corpore sānō* mean?", "A healthy mind in a healthy body", ["The mind is the body", "Sleep heals the body", "Think before acting"], "A line from the poet Juvenal."],
      ["What does *e.g.* (*exemplī grātiā*) mean?", "For example", ["That is", "And so on", "Note well"], "*i.e.* (*id est*) means 'that is'."],
      ["What does *status quo* mean?", "The existing state of affairs", ["A high status", "A quick change", "A legal case"], "*status* = state, *quō* = in which."],
    ] },
};

/* ------------------------------------------------------------- charts */
const LA_TABLES = {
  numbers: {
    unit: "word", say: true,
    hint: "ūnus, duo, trēs, quattuor, quīnque, sex, septem, octō, novem, decem; centum 100, mīlle 1000.",
    lesson: `# Latin numbers\n\nThe Latin numbers from one to ten are **ūnus** (1), **duo** (2), **trēs** (3), **quattuor** (4), **quīnque** (5), **sex** (6), **septem** (7), **octō** (8), **novem** (9) and **decem** (10). Then **centum** = 100 and **mīlle** = 1000.\n\nYou already know many of them from English: a *duo* is two performers, a *quintet* five, an *octopus* has eight arms, *December* was once the tenth month, a *century* is 100 years and a *millennium* 1000.\n\nRoman numerals are the written symbols: I (1), V (5), X (10), L (50), C (100), D (500), M (1000).`,
    items: [["ūnus", "", "1", "unus"], ["duo", "", "2"], ["trēs", "", "3", "tres"], ["quattuor", "", "4"], ["quīnque", "", "5", "quinque"], ["sex", "", "6"], ["septem", "", "7"],
      ["octō", "", "8", "octo"], ["novem", "", "9"], ["decem", "", "10"], ["centum", "", "100"], ["mīlle", "", "1000", "mille"]],
    modes: ["s2m", "s2m", "m2s", ["s2m", "m2s"], ["listen", "m2s"]],
    q: { s2m: (it) => `Which number is **${it[0]}**?`, m2s: (it) => `How do you say **${it[2]}** in Latin?` },
  },
  roman: {
    unit: "numeral", say: false,
    hint: "I 1, V 5, X 10, L 50, C 100, D 500, M 1000. A smaller numeral before a bigger one is subtracted: IV = 4.",
    lesson: `# Roman numerals\n\nThe Romans wrote numbers with letters: **I** = 1, **V** = 5, **X** = 10, **L** = 50, **C** = 100, **D** = 500, **M** = 1000.\n\nAdd the values from left to right when they get smaller or stay the same: XVI = 10 + 5 + 1 = 16, CCL = 250. When a smaller numeral comes **before** a bigger one, subtract it: IV = 4, IX = 9, XL = 40, XC = 90, CD = 400, CM = 900.\n\nYou still see Roman numerals on clocks, in book chapters, for kings and queens (Henry VIII) and for years at the end of films.`,
    items: [["I", "", "1"], ["V", "", "5"], ["X", "", "10"], ["L", "", "50"], ["C", "", "100"], ["D", "", "500"], ["M", "", "1000"], ["IV", "", "4"], ["IX", "", "9"],
      ["XIV", "", "14"], ["XIX", "", "19"], ["XL", "", "40"], ["XC", "", "90"], ["XXVII", "", "27"], ["LXV", "", "65"], ["CD", "", "400"], ["CM", "", "900"], ["MMXX", "", "2020"]],
    modes: ["s2m", "s2m", "m2s", ["s2m", "m2s"], ["m2s", "s2m"]],
    q: { s2m: (it) => `What number is the Roman numeral **${it[0]}**?`, m2s: (it) => `Which Roman numeral means **${it[2]}**?` },
  },
};

export const LANG = {
  code: "la", tag: TAG, name: "Latin", bank: BANK,
  tips: [
    "**Pronunciation:** this course reads Latin with an Italian voice, the way it is sung in churches. In classical Latin, *c* and *g* were always hard (*Cicero* = 'Kikero') and *v* sounded like English *w*.",
    "**Macrons:** a line over a vowel (ā, ē, ī, ō, ū) marks a long vowel. It can change the meaning (*puella* nominative, *puellā* ablative). You never have to type macrons here.",
    "**Endings matter more than word order:** *puella rosam portat* and *rosam puella portat* both mean 'the girl carries a rose'.",
  ],
  topicTip: () => "**Grammar:** Latin nouns change their endings to show their job in the sentence (subject, object, 'of', 'to'...). Dictionaries list the nominative, then the genitive: *puella, puellae*.",
  label: (e) => e.w, sayText: (e) => sayClean(e.w), sayClean,
  accept: (e) => acceptList([e.w, ...e.alts]),
  wordNote: (e) => (e.g ? `Gender: ${{ m: "masculine", f: "feminine", n: "neuter" }[e.g]}.` : ""),
  typeNote: "Macrons (ā, ē...) are optional.",
  verbs: VERBS, conj: (v, tense, p) => conjLa(v, tense, p), isRegular: (v) => !v.irr,
  TENSES: { present: "present", imperfect: "imperfect", future: "future" },
  verbPool: (set, tense, level) => (set === "34" ? VERBS34.filter((v) => (level <= 1 ? v.c === 3 : true)) : VERBS.filter((v) => (level <= 1 ? v.c === 1 : level === 2 ? !v.irr : true))),
  personPool: (level) => (level <= 1 ? [0, 1, 2] : [0, 1, 2, 3, 4, 5]),
  pronoun: (r, p) => PRON[p],
  conjPrompt: (v, tense, pron) => `Give the **${tense}** of **${v.inf}** (*${v.en}*) for **${pron}** (${PNAME[PRON.indexOf(pron)]}).`,
  conjAccept: (v, tense, p) => acceptList([conjLa(v, tense, p)]),
  conjTypeNote: "Macrons are optional.",
  conjSteps(v, tense, p, pron) {
    const f = conjLa(v, tense, p), out = [];
    if (v.irr) out.push(`**esse** is irregular. ${tense}: ${v.irr[tense].join(", ")}.`);
    else if (END34[v.c]) {
      out.push(`**${v.inf}** is ${CNAME34[v.c]}: stem **${v.stem}-**.`);
      out.push(`Present endings: ${END34[v.c].map((e) => "-" + e).join(", ")}.`);
    } else {
      out.push(`**${v.inf}** is a ${v.c === 1 ? "1st" : "2nd"} conjugation verb: stem **${v.stem}-**.`);
      if (tense === "present") out.push(`Present endings: -ō, -s, -t, -mus, -tis, -nt.${p === 0 && v.c === 1 ? " In the 1st conjugation the ā disappears before -ō: amō." : p === 0 ? " The 2nd conjugation keeps its e: moneō." : ""}`);
      else out.push(`${tense === "imperfect" ? "Imperfect" : "Future"}: stem + **${(tense === "imperfect" ? IMPF : FUTE).join(", ")}**.`);
    }
    out.push(`${pron} → **${f}** ${say(TAG, sayClean(f))}`);
    return out;
  },
  conjHint: (v, tense) => (END34[v.c] ? `${CNAME34[v.c]}: ${END34[v.c].map((e) => "-" + e).join(", ")}.` : tense === "present" ? "Present: -ō, -s, -t, -mus, -tis, -nt." : tense === "imperfect" ? "Imperfect (was ...ing): -bam, -bās, -bat, -bāmus, -bātis, -bant." : "Future (1st & 2nd conj.): -bō, -bis, -bit, -bimus, -bitis, -bunt."),
  conjHint2: (v, tense, p) => (v.irr ? "esse is irregular: sum, es, est..." : `The person is ${PNAME[p]}.`),
  conjDistract(v, tense, p) {
    const out = [0, 1, 2, 3, 4, 5].filter((q) => q !== p).map((q) => conjLa(v, tense, q));
    if (END34[v.c]) {
      for (const c of [3, "3io", 4]) if (c !== v.c) out.push(v.stem + END34[c][p]);
      out.push(v.stem + ["ō", "ās", "at", "āmus", "ātis", "ant"][p], v.stem + ["eō", "ēs", "et", "ēmus", "ētis", "ent"][p]);
      // never offer a form that differs from the answer only by a macron
      const right = strip(conjLa(v, tense, p));
      return out.filter((x) => strip(x) !== right);
    }
    for (const t of ["present", "imperfect", "future"]) if (t !== tense) out.push(conjLa(v, t, p));
    return out;
  },
  conjLesson: (p) => (p.set === "34" ? `# Present tense: 3rd and 4th conjugations\n\nThe **3rd conjugation** has a short e in the infinitive (regere, *to rule*); the **4th** has a long ī (audīre, *to hear*). Take off -ere / -īre to get the stem.\n\n**3rd** (reg-): regō, regis, regit, regimus, regitis, regunt\n**3rd -iō** (cap-): capiō, capis, capit, capimus, capitis, capiunt\n**4th** (aud-): audiō, audīs, audit, audīmus, audītis, audiunt\n\nThe person endings are the same as always (-ō, -s, -t, -mus, -tis, -nt); what changes is the vowel in front of them: mostly **i** in the 3rd conjugation (and **u** in -unt), and **ī** in the 4th.\n\nVerbs like capere and facere look like the 3rd conjugation but keep an i in the I and they forms: capiō, capiunt.` : {
    present: `# Latin verbs: the present tense\n\nLatin verbs show the person with an ending, so a subject pronoun isn't needed: *amō* = I love.\n\n**1st conjugation** (-āre), stem amā-: amō, amās, amat, amāmus, amātis, amant\n**2nd conjugation** (-ēre), stem monē-: moneō, monēs, monet, monēmus, monētis, monent\n\nThe endings **-ō, -s, -t, -mus, -tis, -nt** stand for I, you, he/she/it, we, you (pl.), they.\n\nThe irregular verb *esse* (to be): sum, es, est, sumus, estis, sunt.`,
    imperfect: `# The imperfect tense\n\nThe imperfect describes ongoing or repeated actions in the past: *amābam* = I was loving / I used to love.\n\nAdd **-ba-** plus personal endings to the stem: amā**bam**, amā**bās**, amā**bat**, amā**bāmus**, amā**bātis**, amā**bant**; monē**bam**, monē**bās**...\n\n*esse*: eram, erās, erat, erāmus, erātis, erant.`,
    future: `# The future tense (1st and 2nd conjugations)\n\nFor the 1st and 2nd conjugations the future uses **-bi-**: amā**bō**, amā**bis**, amā**bit**, amā**bimus**, amā**bitis**, amā**bunt**.\n\nRemember: **bō, bis, bit, bimus, bitis, bunt** (the 3rd and 4th conjugations work differently; you'll meet them later).\n\n*esse*: erō, eris, erit, erimus, eritis, erunt.`,
  }[p.tense]),
  trans: TRANS, readings: READINGS, facts: FACTS, tables: LA_TABLES,
  readingLesson: `# Reading Latin\n\nFind the verb first (usually at the end of the clause), then look for the nominative (subject) and the accusative (object).\n\nPrepositions help: *in* + ablative = in / on, *ad* + accusative = to / towards, *ex* + ablative = out of.\n\nRead each sentence twice: once to get the general meaning, once to check every ending.`,
  translateLesson: `# Translating Latin sentences\n\nWord order is free, so the **endings** tell you who does what:\n\n*Puella rosam portat* = the girl carries the rose.\n*Puellam rosa portat* = the rose carries the girl!\n\nCheck: is the verb singular or plural? Which noun is nominative? Which is accusative? Is there a dative (to / for)? What tense is the verb (-bat imperfect, -bit future)?`,
};

/* ---------------------------------------------------- declension generator */
const G = {};
G["lang.la.decl"] = {
  lesson: (p) => p.set === "third" ? `# The 3rd declension\n\nThe **3rd declension** is the biggest group of Latin nouns. Its nominative singular comes in many shapes (rēx, mīles, pater, homō), so dictionaries also give the **genitive**, which shows the stem: rēx, **rēg**is (king); mīles, **mīlit**is (soldier); homō, **homin**is (person).\n\nFind the stem by removing **-is** from the genitive, then add the endings (masculine and feminine nouns):\n**Singular:** nominative (dictionary form), genitive -is, dative -ī, accusative -em, ablative -e\n**Plural:** nominative -ēs, genitive -um, dative -ibus, accusative -ēs, ablative -ibus\n\nSo rēx → rēgis, rēgī, rēgem, rēge | rēgēs, rēgum, rēgibus, rēgēs, rēgibus. Notice that -ēs is both nominative and accusative plural, and -ibus both dative and ablative plural.` : `# Latin noun endings (declensions)\n\nLatin nouns change their endings for **case** (their job in the sentence) and **number**.\n\n**Nominative**: the subject. **Genitive**: 'of'. **Dative**: 'to / for'. **Accusative**: the direct object. **Ablative**: 'by, with, from, in'.\n\n**1st declension** (puella, mostly feminine): puella, puellae, puellae, puellam, puellā | puellae, puellārum, puellīs, puellās, puellīs\n**2nd declension masculine** (servus): servus, servī, servō, servum, servō | servī, servōrum, servīs, servōs, servīs\n**2nd declension neuter** (bellum): bellum, bellī, bellō, bellum, bellō | bella, bellōrum, bellīs, bella, bellīs\n\nNotice that some forms repeat (puellae can be genitive or dative singular, or nominative plural), so context matters.${p.set === "first" ? "" : "\n\nWords like *puer* and *ager* keep -er in the nominative singular; *ager* drops the e in other forms: agrī, agrō..."}`,
  gen(r, level, p) {
    const nouns = NOUNS.filter((nn) => (p.set === "first" ? nn.decl === 1 : p.set === "second" ? nn.decl === "2m" || nn.decl === "2n" : p.set === "third" ? nn.decl === 3 : true));
    const nn = r.pick(nouns);
    const forms = [];
    for (const num of ["sg", "pl"]) for (let ci = 0; ci < 5; ci++) forms.push({ ci, num, f: decline(nn, ci, num) });
    if (level === 4) {
      const uniqueForms = forms.filter((x) => forms.filter((y) => strip(y.f) === strip(x.f)).length === 1 && !(nn.decl === 3 && x.num === "sg" && x.ci === 0));
      const t = r.pick(uniqueForms);
      const lab = (x) => `${CASES[x.ci]} ${x.num === "sg" ? "singular" : "plural"}`;
      const { opts, index, labels } = choose(r, t, forms.filter((x) => lab(x) !== lab(t)), 4, lab);
      return { q: `**${t.f}** ${say(TAG, sayClean(t.f))} is a form of **${nn.nom}** (${nn.en}). Which case and number is it?`, a: { kind: "choice", index }, choices: labels, keypad: "choice",
        hints: [`${nn.nom} is ${declName(nn)}.`, `Look at the ending **-${t.f.slice(nn.stem.length)}**.`],
        steps: [`${nn.nom} (${declName(nn)}): the ending **-${t.f.slice(nn.stem.length)}** marks the ${lab(t)}, used for ${CASE_USE[CASES[t.ci]]}.`, `Answer: ${labels[index]}`],
        data: { lang: "la", gen: "decl", mode: "identify", noun: nn.nom, ci: t.ci, num: t.num, form: t.f, opts: opts.map((x) => [x.ci, x.num]) } };
    }
    const pickFrom = L(level, [forms.filter((x) => x.num === "sg" && (x.ci === 0 || x.ci === 3)), forms.filter((x) => x.num === "sg"), forms, forms, forms]);
    const t = r.pick(pickFrom);
    const what = `${CASES[t.ci]} ${t.num === "sg" ? "singular" : "plural"}`;
    const q = `What is the **${what}** of **${nn.nom}** (${nn.en})?`;
    const steps = [`**${nn.nom}** is ${declName(nn)}; stem **${nn.stem}-**.`, `The ${what} (${CASE_USE[CASES[t.ci]]}) ${t.num === "sg" && t.ci === 0 ? "is the dictionary form" : `ends in **-${ENDINGS[nn.decl][t.num][t.ci]}**`}: **${t.f}** ${say(TAG, sayClean(t.f))}.`, `Answer: ${t.f}`];
    const data = { lang: "la", gen: "decl", mode: level === 5 ? "type" : "form", noun: nn.nom, ci: t.ci, num: t.num, form: t.f };
    const hints = [`The ${CASES[t.ci]} is used for ${CASE_USE[CASES[t.ci]]}.`, `${declName(nn)} ${t.num === "sg" ? "singular" : "plural"} endings: ${ENDINGS[nn.decl][t.num].join(", ")}.`];
    if (level === 5) return { q: q + " Macrons are optional.", a: { kind: "text", accept: acceptList([t.f]), spell: true, display: t.f }, keypad: "text", hints, steps, data };
    const { opts, index, labels } = choose(r, t.f, forms.map((x) => x.f).filter((f) => f !== t.f), L(level, [3, 3, 4, 4, 4]), (x) => x);
    data.opts = opts;
    return { q, a: { kind: "choice", index }, choices: labels, keypad: "choice", hints, steps, data };
  },
};
export const GENERATORS = G;

const S = (id, name, grade, topic, gen, params, extra = {}) => ({ id: "lang-la-" + id, name, grade, category: "latin", topic, gen, params: { lang: "la", ...params }, ...extra });
export const SKILLS = [
  S("g9-vocab", "Latin vocabulary", "9", "Vocabulary", "lang.vocab", {}),
  S("g9-decl1", "First declension nouns", "9", "Nouns", "lang.la.decl", { set: "first" }),
  S("g10-present", "Present tense verbs", "10", "Verbs", "lang.conj", { tense: "present" }),
  S("g10-decl2", "Second declension nouns", "10", "Nouns", "lang.la.decl", { set: "second" }),
  S("g11-imperfect", "The imperfect tense", "11", "Verbs", "lang.conj", { tense: "imperfect" }),
  S("g11-derivatives", "English words from Latin", "11", "Derivatives", "lang.facts", { bank: "derivatives" }),
  S("g12-future", "The future tense", "12", "Verbs", "lang.conj", { tense: "future" }),
  S("g12-translate", "Translate Latin sentences", "12", "Translation", "lang.translate", {}),
  S("c-mottos", "Latin mottos and phrases", "college", "Culture", "lang.facts", { bank: "mottos" }),
  S("c-reading", "Read Latin stories", "college", "Reading", "lang.reading", { set: "passage" }),
  S("g6-roman", "Roman numerals", "6", "Numbers", "lang.table", { table: "roman" }),
  S("g7-animals-nature", "Latin animals and nature words", "7", "Vocabulary", "lang.vocab", { topics: ["animals", "nature"] }),
  S("g8-numbers", "Latin numbers", "8", "Numbers", "lang.table", { table: "numbers" }),
  S("g8-family-body", "Latin family and body words", "8", "Vocabulary", "lang.vocab", { topics: ["family", "body"] }),
  S("g9-match", "Match Latin words to meanings", "9", "Vocabulary review", "lang.match", { topics: ["animals", "nature", "family", "body"] }),
  S("g11-decl3", "Third declension nouns", "11", "Nouns", "lang.la.decl", { set: "third" }),
  S("c-conj34", "Present tense: 3rd and 4th conjugations", "college", "Verbs", "lang.conj", { tense: "present", set: "34" }),
];
