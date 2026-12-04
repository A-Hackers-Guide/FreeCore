// FreeArithmetic Languages: German (de-DE).
import { parseBank, acceptList, say } from "./common.js";

const TAG = "de-DE";
const BANK = parseBank(`
red=rot
blue=blau
green=grün
yellow=gelb
black=schwarz
white=weiß
orange=orange
purple=lila|violett
brown=braun
pink=rosa
gray=grau
dog=Hund/m/Hunde
cat=Katze/f/Katzen
bird=Vogel/m/Vögel
fish=Fisch/m/Fische
horse=Pferd/n/Pferde
cow=Kuh/f/Kühe
pig=Schwein/n/Schweine
duck=Ente/f/Enten
rabbit=Kaninchen|Hase/n/Kaninchen
mouse=Maus/f/Mäuse
lion=Löwe/m/Löwen
elephant=Elefant/m/Elefanten
bear=Bär/m/Bären
frog=Frosch/m/Frösche
monkey=Affe/m/Affen
snake=Schlange/f/Schlangen
sheep=Schaf/n/Schafe
chicken=Huhn/n/Hühner
tiger=Tiger/m/Tiger
turtle=Schildkröte/f/Schildkröten
mother=Mutter/f/Mütter
father=Vater/m/Väter
brother=Bruder/m/Brüder
sister=Schwester/f/Schwestern
grandmother=Großmutter|Oma/f/Großmütter
grandfather=Großvater|Opa/m/Großväter
baby=Baby/n/Babys
family=Familie/f/Familien
son=Sohn/m/Söhne
daughter=Tochter/f/Töchter
uncle=Onkel/m/Onkel
aunt=Tante/f/Tanten
eye=Auge/n/Augen
ear=Ohr/n/Ohren
nose=Nase/f/Nasen
mouth=Mund/m/Münder
hand=Hand/f/Hände
foot=Fuß/m/Füße
arm=Arm/m/Arme
leg=Bein/n/Beine
tooth=Zahn/m/Zähne
head=Kopf/m/Köpfe
hair=Haar/n/Haare
face=Gesicht/n/Gesichter
hello=hallo
goodbye=auf Wiedersehen|tschüss
goodmorning=guten Morgen
goodafternoon=guten Tag
goodnight=gute Nacht
please=bitte
thanks=danke
welcome=gern geschehen
yes=ja
no=nein
excuse=Entschuldigung
seeyou=bis später
howareyou=Wie geht's?|Wie geht es dir?
myname=ich heiße
nicetomeet=freut mich
book=Buch/n/Bücher
pencil=Bleistift/m/Bleistifte
pen=Kuli|Kugelschreiber/m/Kulis
notebook=Heft/n/Hefte
chair=Stuhl/m/Stühle
door=Tür/f/Türen
paper=Papier/n/Papiere
backpack=Rucksack/m/Rucksäcke
ruler=Lineal/n/Lineale
computer=Computer/m/Computer
school=Schule/f/Schulen
table=Tisch/m/Tische
window=Fenster/n/Fenster
apple=Apfel/m/Äpfel
banana=Banane/f/Bananen
bread=Brot/n/Brote
milk=Milch/f/-
water=Wasser/n/-
egg=Ei/n/Eier
cheese=Käse/m/-
orange_f=Orange/f/Orangen
strawberry=Erdbeere/f/Erdbeeren
grape=Traube/f/Trauben
tomato=Tomate/f/Tomaten
carrot=Karotte/f/Karotten
potato=Kartoffel/f/Kartoffeln
meat=Fleisch/n/-
rice=Reis/m/-
soup=Suppe/f/Suppen
cake=Kuchen/m/Kuchen
icecream=Eis/n/-
juice=Saft/m/Säfte
coffee=Kaffee/m/-
monday=Montag/m/-
tuesday=Dienstag/m/-
wednesday=Mittwoch/m/-
thursday=Donnerstag/m/-
friday=Freitag/m/-
saturday=Samstag/m/-
sunday=Sonntag/m/-
january=Januar
february=Februar
march=März
april=April
may=Mai
june=Juni
july=Juli
august=August
september=September
october=Oktober
november=November
december=Dezember
hot=es ist heiß
cold=es ist kalt
sunny=es ist sonnig|die Sonne scheint
raining=es regnet
snowing=es schneit
windy=es ist windig
cloudy=es ist bewölkt|es ist wolkig
shirt=Hemd/n/Hemden
pants=Hose/f/Hosen
dress=Kleid/n/Kleider
shoe=Schuh/m/Schuhe
sock=Socke/f/Socken
hat=Hut/m/Hüte
coat=Mantel/m/Mäntel
scarf=Schal/m/Schals
glove=Handschuh/m/Handschuhe
skirt=Rock/m/Röcke
house=Haus/n/Häuser
bed=Bett/n/Betten
kitchen=Küche/f/Küchen
bedroom=Schlafzimmer/n/Schlafzimmer
bathroom=Badezimmer|Bad/n/Badezimmer
garden=Garten/m/Gärten
livingroom=Wohnzimmer/n/Wohnzimmer
room=Zimmer/n/Zimmer
city=Stadt/f/Städte
beach=Strand/m/Strände
hospital=Krankenhaus/n/Krankenhäuser
park=Park/m/Parks
store=Geschäft|Laden/n/Geschäfte
restaurant=Restaurant/n/Restaurants
library=Bibliothek/f/Bibliotheken
street=Straße/f/Straßen
airport=Flughafen/m/Flughäfen
sun=Sonne/f/Sonnen
moon=Mond/m/Monde
star=Stern/m/Sterne
tree=Baum/m/Bäume
flower=Blume/f/Blumen
sea=Meer/n/Meere
mountain=Berg/m/Berge
river=Fluss/m/Flüsse
sky=Himmel/m/Himmel
car=Auto/n/Autos
bus=Bus/m/Busse
train=Zug/m/Züge
plane=Flugzeug/n/Flugzeuge
bicycle=Fahrrad/n/Fahrräder
boat=Boot/n/Boote
boy=Junge/m/Jungen
girl=Mädchen/n/Mädchen
man=Mann/m/Männer
woman=Frau/f/Frauen
eat=essen
drink=trinken
speak=sprechen
sleep=schlafen
run=laufen|rennen
read=lesen
write=schreiben
play=spielen
sing=singen
dance=tanzen
live=wohnen|leben
swim=schwimmen
today=heute
tomorrow=morgen
yesterday=gestern
now=jetzt
always=immer
never=nie
week=Woche/f/Wochen
year=Jahr/n/Jahre
what=was?
who=wer?
where=wo?
when=wann?
why=warum?
how=wie?
howmany=wie viele?
`, "eu");

const isNoun = (e) => /^(m|f|n)$/.test(e.g);
const gOf = (e) => e.g;
const DEF = { m: "der", f: "die", n: "das" }, INDEF = { m: "ein", f: "eine", n: "ein" };
const pluralOf = (e) => (e.pl && e.pl !== "-" ? e.pl : "");
const art = (e, mode) => (mode === "indef" ? INDEF[e.g] : mode === "defpl" ? "die" : DEF[e.g]);
const np = (e, mode) => `${art(e, mode)} ${mode === "defpl" ? pluralOf(e) : e.w}`;
const artSet = (e, mode) => (mode === "indef" ? ["ein", "eine"] : ["der", "die", "das"]);
function gTip(e) {
  const w = e.w;
  if (/chen$|lein$/.test(w)) return "Nouns ending in **-chen** or **-lein** are always neuter: *das Mädchen*.";
  if (/(ung|heit|keit|schaft|ion|ität|ei)$/.test(w)) return "Nouns ending in **-ung, -heit, -keit, -schaft, -ion** are feminine.";
  if (/e$/.test(w) && e.g === "f") return "Many nouns ending in **-e** are feminine.";
  if (["mother", "father", "brother", "sister", "son", "daughter", "uncle", "aunt", "man", "woman", "boy", "grandmother", "grandfather"].includes(e.id)) return "For people, the gender usually matches the person (but *das Mädchen* is neuter because of -chen).";
  if (e.topic === "days") return "Days, months and seasons are masculine.";
  if (/zimmer$/.test(w)) return "In a compound noun, the **last** part decides the gender: *das Zimmer* → *das Schlafzimmer*.";
  return "German genders are often unpredictable, so always learn a noun with **der, die or das**.";
}
const umlaut = (w) => w.replace(/au/, "äu").replace(/^([^aou]*)a/, "$1ä").replace(/^([^aou]*)o/, "$1ö").replace(/^([^aou]*)u/, "$1ü");
const pluralWrong = (e) => [e.w + "e", e.w + "en", e.w + "n", e.w + "er", e.w + "s", umlaut(e.w) + "e", e.w, umlaut(e.w) + "er"];
function pluralWhy(e) {
  const w = e.w, pl = pluralOf(e);
  let pat;
  if (pl === w) pat = "no ending (common for nouns in -el, -en, -er and -chen)";
  else if (pl === w + "s") pat = "**-s** (mostly words borrowed from other languages)";
  else if (pl === w + "n" || pl === w + "en") pat = "**-(e)n** (the usual plural of feminine nouns and of masculine nouns in -e)";
  else if (pl.endsWith("er")) pat = pl.slice(0, w.length) === w ? "**-er**" : "an **umlaut + -er** (typical of neuter nouns)";
  else if (pl === w + "e") pat = "**-e**";
  else if (pl.endsWith("e")) pat = "an **umlaut + -e**";
  else pat = "an **umlaut** only";
  return `German plurals must be learned with each noun. **${w}** takes ${pat}: **die ${pl}**.`;
}

/* numbers */
const U = ["null", "eins", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf", "dreizehn", "vierzehn", "fünfzehn", "sechzehn", "siebzehn", "achtzehn", "neunzehn"];
const TN = { 2: "zwanzig", 3: "dreißig", 4: "vierzig", 5: "fünfzig", 6: "sechzig", 7: "siebzig", 8: "achtzig", 9: "neunzig" };
function numWord(n) {
  if (n < 20) return U[n];
  if (n < 100) { const t = Math.floor(n / 10), u = n % 10; return u ? (u === 1 ? "ein" : U[u]) + "und" + TN[t] : TN[t]; }
  if (n < 1000) { const h = Math.floor(n / 100), r = n % 100; return (h === 1 ? "" : h === 1 ? "ein" : U[h]) + "hundert" + (r ? numWord(r) : ""); }
  if (n === 1000) return "tausend";
  return String(n);
}

/* verbs */
const PRON = ["ich", "du", "er / sie / es", "wir", "ihr", "sie / Sie"];
const END = ["e", "st", "t", "en", "t", "en"];
const V = (inf, en, x = {}) => ({ inf, en, ...x });
const F = (s) => s.split(" ");
const VERBS = [
  ...[["spielen", "to play"], ["machen", "to do / to make"], ["wohnen", "to live"], ["lernen", "to learn"], ["kaufen", "to buy"], ["kochen", "to cook"],
    ["hören", "to hear / to listen"], ["sagen", "to say"], ["fragen", "to ask"], ["brauchen", "to need"], ["lieben", "to love"], ["suchen", "to look for"],
    ["zeigen", "to show"], ["tanzen", "to dance"], ["arbeiten", "to work"], ["warten", "to wait"], ["malen", "to paint"], ["glauben", "to believe"],
    ["antworten", "to answer"], ["putzen", "to clean"], ["kosten", "to cost / to taste"], ["besuchen", "to visit", { pp: "besucht" }], ["studieren", "to study (at university)", { pp: "studiert" }],
    ["bezahlen", "to pay", { pp: "bezahlt" }], ["erzählen", "to tell", { pp: "erzählt" }], ["reisen", "to travel", { aux: "sein" }]].map(([i, e, x]) => V(i, e, x)),
  // present regular, strong participle
  V("trinken", "to drink", { pp: "getrunken" }), V("schreiben", "to write", { pp: "geschrieben" }), V("singen", "to sing", { pp: "gesungen" }),
  V("schwimmen", "to swim", { pp: "geschwommen", aux: "sein" }), V("gehen", "to go", { pp: "gegangen", aux: "sein" }), V("kommen", "to come", { pp: "gekommen", aux: "sein" }),
  V("bleiben", "to stay", { pp: "geblieben", aux: "sein" }), V("fliegen", "to fly", { pp: "geflogen", aux: "sein" }), V("finden", "to find", { pp: "gefunden" }),
  V("bringen", "to bring", { pp: "gebracht" }), V("denken", "to think", { pp: "gedacht" }),
  // stem-changing in the present (du / er)
  V("fahren", "to drive / to go (by vehicle)", { du: "fährst", er: "fährt", pp: "gefahren", aux: "sein" }), V("schlafen", "to sleep", { du: "schläfst", er: "schläft", pp: "geschlafen" }),
  V("tragen", "to carry / to wear", { du: "trägst", er: "trägt", pp: "getragen" }), V("waschen", "to wash", { du: "wäschst", er: "wäscht", pp: "gewaschen" }),
  V("laufen", "to run / to walk", { du: "läufst", er: "läuft", pp: "gelaufen", aux: "sein" }), V("sprechen", "to speak", { du: "sprichst", er: "spricht", pp: "gesprochen" }),
  V("essen", "to eat", { du: "isst", er: "isst", pp: "gegessen" }), V("geben", "to give", { du: "gibst", er: "gibt", pp: "gegeben" }),
  V("helfen", "to help", { du: "hilfst", er: "hilft", pp: "geholfen" }), V("nehmen", "to take", { du: "nimmst", er: "nimmt", pp: "genommen" }),
  V("treffen", "to meet", { du: "triffst", er: "trifft", pp: "getroffen" }), V("lesen", "to read", { du: "liest", er: "liest", pp: "gelesen" }),
  V("sehen", "to see", { du: "siehst", er: "sieht", pp: "gesehen" }), V("vergessen", "to forget", { du: "vergisst", er: "vergisst", pp: "vergessen" }),
  // fully irregular
  V("sein", "to be", { full: F("bin bist ist sind seid sind"), pp: "gewesen", aux: "sein" }),
  V("haben", "to have", { full: F("habe hast hat haben habt haben"), pp: "gehabt" }),
  V("werden", "to become", { full: F("werde wirst wird werden werdet werden"), pp: "geworden", aux: "sein" }),
  V("wissen", "to know (a fact)", { full: F("weiß weißt weiß wissen wisst wissen"), pp: "gewusst" }),
  V("können", "can / to be able to", { full: F("kann kannst kann können könnt können"), pp: "gekonnt", modal: 1 }),
  V("müssen", "must / to have to", { full: F("muss musst muss müssen müsst müssen"), pp: "gemusst", modal: 1 }),
  V("wollen", "to want to", { full: F("will willst will wollen wollt wollen"), pp: "gewollt", modal: 1 }),
  V("dürfen", "may / to be allowed to", { full: F("darf darfst darf dürfen dürft dürfen"), pp: "gedurft", modal: 1 }),
  V("sollen", "should / to be supposed to", { full: F("soll sollst soll sollen sollt sollen"), pp: "gesollt", modal: 1 }),
  V("mögen", "to like", { full: F("mag magst mag mögen mögt mögen"), pp: "gemocht", modal: 1 }),
];
const VERB = Object.fromEntries(VERBS.map((v) => [v.inf, v]));
const stemOf = (v) => v.inf.slice(0, -2);
function present(v, p) {
  if (v.full) return v.full[p];
  if (p === 1 && v.du) return v.du;
  if (p === 2 && v.er) return v.er;
  const st = stemOf(v);
  let e = END[p];
  if (/[td]$/.test(st) && (e === "st" || e === "t")) e = "e" + e;
  else if (/(s|ß|z|x)$/.test(st) && e === "st") e = "t";
  return st + e;
}
const weakPP = (v) => { const st = stemOf(v); return (/^(be|ver|er|ent|ge|zer|emp)/.test(v.inf) || /ieren$/.test(v.inf) ? "" : "ge") + st + (/[td]$/.test(st) ? "et" : "t"); };
const participle = (v) => v.pp || weakPP(v);
const HABEN = F("habe hast hat haben habt haben"), SEIN = F("bin bist ist sind seid sind");
const conj = (v, tense, p) => (tense === "perfekt" ? `${(v.aux === "sein" ? SEIN : HABEN)[p]} ${participle(v)}` : present(v, p));
const isRegular = (v, tense) => (tense === "perfekt" ? !v.pp || /^(besucht|studiert|bezahlt|erzählt)$/.test(v.pp) : !v.full && !v.du);

/* time */
const hourW = (H) => (H === 1 ? "eins" : U[H]);
function timePhrase(h, m) {
  const nx = (h % 12) + 1;
  if (m === 0) return `Es ist ${h === 1 ? "ein" : U[h]} Uhr.`;
  if (m === 15) return `Es ist Viertel nach ${hourW(h)}.`;
  if (m === 30) return `Es ist halb ${hourW(nx)}.`;
  if (m === 45) return `Es ist Viertel vor ${hourW(nx)}.`;
  if (m === 25) return `Es ist fünf vor halb ${hourW(nx)}.`;
  if (m === 35) return `Es ist fünf nach halb ${hourW(nx)}.`;
  if (m < 30) return `Es ist ${U[m] || numWord(m)} nach ${hourW(h)}.`;
  return `Es ist ${numWord(60 - m)} vor ${hourW(nx)}.`;
}
function timeSteps(h, m) {
  const nx = (h % 12) + 1;
  if (m === 0) return ["Full hours: **Es ist ... Uhr** (1:00 is *ein Uhr*)."];
  if (m === 30) return [`Careful: **halb** looks *forward* to the next hour. 'halb ${hourW(nx)}' means half-way to ${nx}, i.e. ${h}:30.`];
  if (m === 25 || m === 35) return [`Around half past, German counts from **halb ${hourW(nx)}** (${h}:30): five minutes ${m === 25 ? "before (vor)" : "after (nach)"} it.`];
  if (m < 30) return [`Up to twenty past, say the minutes + **nach** + the hour.`];
  return [`From twenty to the hour, say the minutes + **vor** + the next hour (${nx}).`];
}

/* lessons */
const TENSE_LESSON = {
  present: `# Präsens: regular verbs\n\nGerman infinitives end in **-en**. Remove it to find the stem and add the ending for each person:\n\nich spiel**e**, du spiel**st**, er / sie / es spiel**t**, wir spiel**en**, ihr spiel**t**, sie / Sie spiel**en**\n\nIf the stem ends in **-t** or **-d**, add an extra e to make it pronounceable: *du arbeit**est**, er wart**et***. If it ends in -s, -ß or -z, the du form only adds -t: *du tanzt, du heißt*.\n\n**Sie** with a capital S is the polite "you" and uses the same form as *sie* (they).`,
  stem: `# Stem-changing verbs\n\nMany common strong verbs change their vowel in the **du** and **er / sie / es** forms only:\n\na → ä: fahren → du **fährst**, er **fährt**\ne → i: sprechen → du **sprichst**, er **spricht**; essen → du **isst**\ne → ie: lesen → du **liest**; sehen → er **sieht**\nau → äu: laufen → du **läufst**\n\nAll the other persons keep the normal stem: *ich fahre, wir fahren, ihr fahrt*. The endings stay regular.`,
  irr: `# sein, haben, wissen and the modal verbs\n\nThe most important verbs are irregular:\n\nsein: bin, bist, ist, sind, seid, sind\nhaben: habe, hast, hat, haben, habt, haben\nwerden: werde, wirst, wird, werden, werdet, werden\n\n**Modal verbs** (können, müssen, wollen, dürfen, sollen, mögen) and *wissen* have a different vowel in the singular and **no ending** for ich and er: *ich kann, er kann, ich will, er muss*.\n\nA modal sends the main verb to the end of the sentence in the infinitive: *Ich **kann** gut **schwimmen**.*`,
  perfekt: `# Das Perfekt\n\nIn conversation, German talks about the past with the **Perfekt**: the present of **haben** or **sein** + a **past participle** at the end of the sentence. *Ich **habe** Fußball **gespielt**.*\n\nWeak (regular) participles: **ge- + stem + -t**: spielen → gespielt, arbeiten → gearbeitet.\nNo ge- for verbs ending in -ieren or starting with be-, ver-, er-: studiert, besucht, bezahlt.\nStrong participles end in **-en** and often change vowel: gesprochen, getrunken, geschrieben.\n\nVerbs of movement from A to B and change of state take **sein**: *Ich **bin** nach Berlin **gefahren***. So do *sein* (gewesen), *bleiben* and *werden*.`,
};
const TENSE_HINT = { present: "Endings: ich -e, du -st, er -t, wir -en, ihr -t, sie -en.", perfekt: "Perfekt = haben / sein (present) + past participle (ge...t or ge...en)." };

const CLOZE = {
  akkusativ: { prompt: "Choose the correct article.", showEn: true, hint: "The direct object is in the accusative. Only the masculine changes: der → den, ein → einen. die, das, eine stay the same.",
    lesson: `# The accusative case\n\nGerman marks the **direct object** (the thing or person the action is done to) with the accusative case. Luckily only the **masculine** articles change:\n\nder → **den**, ein → **einen**, kein → **keinen**\ndie, das, eine and the plural die stay the same.\n\n*Der Hund ist groß.* (subject) → *Ich sehe **den** Hund.* (object)\n\nVerbs like *haben, sehen, kaufen, brauchen, essen, trinken* and the phrase *es gibt* take the accusative. Ask "wen oder was?" (whom or what?) to find it.`,
    items: [
      ["Ich habe ___ Hund.", "einen", ["ein", "eine", "einem"], "I have a dog.", "*Hund* is masculine and the direct object: ein → **einen**."],
      ["Wir kaufen ___ Auto.", "ein", ["einen", "eine", "einem"], "We are buying a car.", "*Auto* is neuter: neuter does not change in the accusative: **ein**."],
      ["Sie trinkt ___ Milch.", "die", ["den", "der", "das"], "She is drinking the milk.", "*Milch* is feminine: feminine doesn't change: **die**."],
      ["Siehst du ___ Mann dort?", "den", ["der", "dem", "die"], "Do you see the man over there?", "*Mann* is masculine and the object: der → **den**."],
      ["Ich brauche ___ Bleistift.", "einen", ["ein", "eine", "einer"], "I need a pencil.", "*Bleistift* is masculine: **einen**."],
      ["Er isst ___ Apfel.", "einen", ["ein", "eine", "einem"], "He is eating an apple.", "*Apfel* is masculine: **einen**."],
      ["Es gibt ___ Problem.", "ein", ["einen", "eine", "einem"], "There is a problem.", "*Es gibt* takes the accusative; *Problem* is neuter: **ein**."],
      ["Ich lese ___ Buch.", "das", ["den", "der", "dem"], "I am reading the book.", "*Buch* is neuter: **das** stays the same."],
      ["Wir besuchen ___ Großmutter.", "die", ["den", "der", "dem"], "We are visiting the grandmother.", "*Großmutter* is feminine: **die**."],
      ["Kennst du ___ Lehrer?", "den", ["der", "dem", "das"], "Do you know the teacher?", "*Lehrer* is masculine and the object: **den**."],
      ["Ich habe ___ Bruder.", "keinen", ["kein", "keine", "keinem"], "I don't have a brother.", "*kein* works like *ein*: masculine accusative **keinen**."],
    ] },
  dativ: { prompt: "Choose the correct article.", showEn: true, hint: "After mit, nach, bei, seit, von, zu, aus (and to the indirect object): der → dem, die → der, das → dem, plural die → den (+n).",
    lesson: `# The dative case\n\nThe dative marks the **indirect object** (to / for whom?) and follows some prepositions: **aus, bei, mit, nach, seit, von, zu** (and *gegenüber*).\n\nder → **dem**, die → **der**, das → **dem**, plural die → **den** (and the noun adds -n)\nein → **einem**, eine → **einer**\n\n*Ich fahre **mit dem** Bus. Ich gebe **der** Frau das Buch.*\n\nShort forms are common: zu + dem = **zum**, zu + der = **zur**, bei + dem = **beim**, von + dem = **vom**.`,
    items: [
      ["Ich fahre mit ___ Bus.", "dem", ["den", "der", "das"], "I'm going by bus.", "*mit* takes the dative; *Bus* is masculine: **dem**."],
      ["Wir wohnen bei ___ Großmutter.", "der", ["die", "dem", "den"], "We live at our grandmother's.", "*bei* takes the dative; feminine die → **der**."],
      ["Sie kommt aus ___ Schweiz.", "der", ["die", "dem", "das"], "She comes from Switzerland.", "*aus* takes the dative; *die Schweiz* → **der**."],
      ["Ich gebe ___ Kind einen Apfel.", "dem", ["das", "den", "der"], "I give the child an apple.", "The indirect object (to whom?) is dative; *Kind* is neuter: **dem**."],
      ["Er spielt mit ___ Kindern.", "den", ["die", "dem", "der"], "He is playing with the children.", "Dative plural: **den**, and the noun adds -n (Kindern)."],
      ["Nach ___ Schule gehe ich nach Hause.", "der", ["die", "dem", "den"], "After school I go home.", "*nach* takes the dative; *Schule* is feminine: **der**."],
      ["Das Geschenk ist von ___ Onkel.", "meinem", ["meinen", "meiner", "mein"], "The present is from my uncle.", "*von* takes the dative; masculine *mein* → **meinem**."],
      ["Ich helfe ___ Frau.", "der", ["die", "den", "dem"], "I help the woman.", "*helfen* takes a dative object; feminine → **der**."],
      ["Seit ___ Jahr lerne ich Deutsch.", "einem", ["ein", "einen", "einer"], "I have been learning German for a year.", "*seit* takes the dative; neuter *ein Jahr* → **einem**."],
      ["Wir gehen zu ___ Arzt.", "dem", ["den", "der", "das"], "We are going to the doctor.", "*zu* takes the dative: zu + dem (also *zum*)."],
    ] },
};

const SENTENCES = {
  basic: [
    ["Ich habe einen Hund.", "I have a dog."], ["Mein Haus ist groß.", "My house is big."], ["Sie isst einen Apfel.", "She is eating an apple."],
    ["Wir wohnen in Berlin.", "We live in Berlin."], ["Die Katze ist schwarz.", "The cat is black."], ["Ich trinke gern Kakao.", "I like drinking hot chocolate.", ["Kakao trinke ich gern."]],
    ["Meine Schwester ist zehn Jahre alt.", "My sister is ten years old."], ["Die Kinder spielen im Park.", "The children are playing in the park.", ["Im Park spielen die Kinder."]],
    ["Mein Vater arbeitet im Krankenhaus.", "My father works in the hospital.", ["Im Krankenhaus arbeitet mein Vater."]], ["Das Buch liegt auf dem Tisch.", "The book is lying on the table.", ["Auf dem Tisch liegt das Buch."]],
    ["Heute spielen wir Fußball.", "Today we are playing football.", ["Wir spielen heute Fußball."]], ["Am Montag habe ich Mathe.", "On Monday I have maths.", ["Ich habe am Montag Mathe."]],
    ["Wo wohnst du?", "Where do you live?"], ["Hast du Geschwister?", "Do you have brothers and sisters?"], ["Ich spreche ein bisschen Deutsch.", "I speak a little German."],
  ],
  advanced: [
    ["Ich kann heute nicht kommen.", "I can't come today.", ["Heute kann ich nicht kommen."]], ["Wir haben gestern Pizza gegessen.", "We ate pizza yesterday.", ["Gestern haben wir Pizza gegessen."]],
    ["Ich bin nach Hamburg gefahren.", "I went to Hamburg."], ["Ich glaube, dass er krank ist.", "I think that he is ill."],
    ["Wenn es regnet, bleibe ich zu Hause.", "If it rains, I stay at home."], ["Er sagt, dass sie morgen kommt.", "He says that she is coming tomorrow."],
    ["Ich muss jetzt meine Hausaufgaben machen.", "I have to do my homework now.", ["Jetzt muss ich meine Hausaufgaben machen."]], ["Morgen will sie ins Kino gehen.", "Tomorrow she wants to go to the cinema.", ["Sie will morgen ins Kino gehen."]],
    ["Weil es regnet, bleiben wir zu Hause.", "Because it is raining, we are staying at home."], ["Hast du das Buch schon gelesen?", "Have you already read the book?", ["Hast du schon das Buch gelesen?"]],
  ],
};

const READINGS = {
  dialogue: [
    { title: "Im Café", text: ["Kellnerin: Guten Tag! Was möchten Sie?", "Jonas: Ich hätte gern einen Tee und ein Stück Apfelkuchen.", "Kellnerin: Mit Sahne?", "Jonas: Nein, danke. Was macht das?", "Kellnerin: Sechs Euro fünfzig, bitte.", "Jonas: Hier, stimmt so. Danke!"],
      qs: [["What does Jonas order?", "Tea and a piece of apple cake", ["Coffee and a sandwich", "Hot chocolate and cake", "Only a tea"], "«einen Tee und ein Stück Apfelkuchen»."],
        ["Does he want cream?", "No", ["Yes", "Only a little", "He doesn't answer"], "«Nein, danke»."],
        ["How much does it cost?", "6.50 euros", ["5.60 euros", "16.50 euros", "6 euros"], "«Sechs Euro fünfzig»."]] },
    { title: "Neu in der Klasse", text: ["Mia: Hallo! Bist du neu hier?", "Ali: Ja, ich heiße Ali. Ich komme aus Wien.", "Mia: Willkommen! Ich bin Mia. Wie alt bist du?", "Ali: Ich bin vierzehn. Und du?", "Mia: Ich auch. Spielst du gern Fußball?", "Ali: Nein, aber ich schwimme jeden Dienstag."],
      qs: [["Where does Ali come from?", "Vienna", ["Berlin", "Zurich", "Munich"], "«Ich komme aus Wien» (Wien = Vienna)."],
        ["How old is Mia?", "Fourteen", ["Thirteen", "Fifteen", "Four"], "Ali is fourteen and Mia says «Ich auch» (me too)."],
        ["What does Ali do every Tuesday?", "He swims", ["He plays football", "He goes to the cinema", "He visits Mia"], "«ich schwimme jeden Dienstag»."]] },
    { title: "Am Bahnhof", text: ["Reisende: Entschuldigung, wann fährt der nächste Zug nach München?", "Beamter: Um zehn Uhr fünfzehn, von Gleis drei.", "Reisende: Und wie lange dauert die Fahrt?", "Beamter: Ungefähr zwei Stunden.", "Reisende: Vielen Dank!"],
      qs: [["Where does the traveller want to go?", "Munich", ["Hamburg", "Berlin", "Cologne"], "«der nächste Zug nach München»."],
        ["When does the train leave?", "At 10:15", ["At 10:50", "At 3:10", "At 12:15"], "«Um zehn Uhr fünfzehn»."],
        ["How long is the journey?", "About two hours", ["Three hours", "Half an hour", "Ten hours"], "«Ungefähr zwei Stunden»."]] },
  ],
};

const TRANS = [
  ["Ich lerne seit zwei Jahren Deutsch.", "I have been learning German for two years.", ["Ich habe vor zwei Jahren Deutsch gelernt.", "Ich werde zwei Jahre Deutsch lernen."], ["I learned German two years ago.", "I will learn German for two years."], "Seit + present tense means *have been doing for (time)*."],
  ["Ich habe keine Zeit.", "I don't have any time.", ["Ich habe nicht die Zeit gesehen.", "Ich habe eine Zeit."], ["I have a lot of time.", "I didn't see the time."], "*kein* negates a noun: no / not any."],
  ["Wir sind gestern ins Kino gegangen.", "We went to the cinema yesterday.", ["Wir gehen morgen ins Kino.", "Wir haben gestern das Kino gesehen."], ["We are going to the cinema tomorrow.", "We saw the cinema yesterday."], "*sind ... gegangen* is the Perfekt of gehen (with sein)."],
  ["Ich glaube, dass sie recht hat.", "I think that she is right.", ["Ich glaube, dass sie hat recht.", "Ich glaube sie, dass recht hat."], ["I believe her because she is right.", "She thinks I am right."], "After *dass*, the verb goes to the end: *dass sie recht hat*."],
  ["Kannst du mir helfen?", "Can you help me?", ["Kann ich dir helfen?", "Kannst du mich helfen?"], ["Can I help you?", "Do you know how to help?"], "*helfen* takes the dative: *mir* (to me)."],
  ["Es tut mir leid.", "I'm sorry.", ["Es tut mir weh.", "Ich tue es leid."], ["It hurts me.", "I do it gladly."], "*Es tut mir leid* is a fixed phrase meaning *I'm sorry*."],
  ["Ich habe Hunger.", "I'm hungry.", ["Ich bin Hunger.", "Ich hatte Hunger."], ["I was hungry.", "I have a hungry dog."], "German *has* hunger: *Hunger haben* = to be hungry."],
  ["Wenn ich Zeit hätte, würde ich mehr lesen.", "If I had time, I would read more.", ["Wenn ich Zeit habe, lese ich mehr.", "Ich hatte Zeit und habe mehr gelesen."], ["When I have time, I read more.", "I had time and read more."], "*hätte ... würde* expresses a hypothesis (Konjunktiv II)."],
  ["Mir ist kalt.", "I am cold.", ["Ich bin kalt.", "Mir ist heiß."], ["I am a cold person.", "I am hot."], "*Mir ist kalt* (literally: to me it is cold) describes how you feel."],
  ["Er fährt mit dem Fahrrad zur Schule.", "He rides his bike to school.", ["Er fährt das Fahrrad aus der Schule.", "Er geht zu Fuß zur Schule."], ["He walks to school.", "He takes the bike out of school."], "*mit dem Fahrrad fahren* = to go by bike; *zur Schule* = to school."],
];

const FACTS = {
  culture: { hint: "Think about Germany, Austria and Switzerland, where German is spoken.",
    lesson: `# The German-speaking world\n\nGerman is the most widely spoken native language in the European Union. It is official in **Germany, Austria, Switzerland, Liechtenstein and Luxembourg**, and in parts of Belgium and Italy.\n\nAll **nouns are capitalised** in German, and words are often joined into long compounds: *Handschuh* (glove) is literally "hand shoe".\n\nCulture: *Kaffee und Kuchen* in the afternoon, Christmas markets in December, recycling taken very seriously, and *Sie* as the polite form of "you".`,
    items: [
      ["In which countries is German an official language?", "Germany, Austria, Switzerland, Liechtenstein, Luxembourg", ["Germany, the Netherlands and Denmark", "Only Germany", "Germany, Poland and Sweden"], "German is official in these five countries (and regionally in Belgium and Italy)."],
      ["Which words are always capitalised in German?", "All nouns", ["Only names", "Only verbs", "All adjectives"], "Every German noun starts with a capital letter: der Hund, die Schule."],
      ["What is the capital of Austria?", "Vienna", ["Berlin", "Zurich", "Munich"], "Vienna (Wien) is the capital of Austria."],
      ["What is «Kaffee und Kuchen»?", "An afternoon break with coffee and cake", ["A breakfast drink", "A Christmas song", "A type of bread"], "Many families enjoy coffee and cake in the afternoon, especially on Sundays."],
      ["What does «Handschuh» literally mean?", "Hand shoe (glove)", ["Hand wash", "Shoe shop", "Handshake"], "German builds compound words: Hand + Schuh."],
      ["What is the letter ß called?", "Eszett (sharp s)", ["Double b", "Umlaut", "Big beta"], "ß is pronounced like ss: Straße."],
      ["When should you say «Sie» instead of «du»?", "With adults you don't know well", ["Only with friends", "Only with children", "Only in writing"], "Sie (always capitalised) is the polite form of 'you'."],
      ["What happens on the 3rd of October in Germany?", "The Day of German Unity", ["Oktoberfest ends", "Christmas begins", "School starts"], "It marks the reunification of Germany in 1990."],
    ] },
  idioms: { hint: "Picture the literal meaning, then think about what it could mean.",
    lesson: `# German idioms\n\nGerman idioms are vivid and often involve food and animals. *Das ist mir Wurst* (that is sausage to me) means "I don't care".\n\nLearn idioms as chunks, with an example sentence, and enjoy their literal pictures: they make them easy to remember.`,
    items: [
      ["What does «Das ist mir Wurst» mean?", "I don't care", ["I'm hungry", "That's delicious", "It's my turn"], "Literally 'that is sausage to me'."],
      ["What does «Ich verstehe nur Bahnhof» mean?", "I don't understand anything", ["I'm at the station", "I love trains", "I'm late"], "Literally 'I only understand train station'."],
      ["What does «Tomaten auf den Augen haben» mean?", "To not notice something obvious", ["To be very tired", "To cry", "To love vegetables"], "Literally 'to have tomatoes on your eyes'."],
      ["What does «Daumen drücken» mean?", "To keep your fingers crossed", ["To hurt your thumb", "To push a button", "To hitchhike"], "Literally 'to press your thumbs': wishing someone luck."],
      ["What does «Schwein haben» mean?", "To be lucky", ["To own a farm", "To be dirty", "To eat a lot"], "Literally 'to have a pig': pigs are a symbol of good luck."],
      ["What does «die Nase voll haben» mean?", "To be fed up", ["To have a cold", "To smell something good", "To be curious"], "Literally 'to have a full nose'."],
      ["What does «ins Fettnäpfchen treten» mean?", "To say something embarrassing by mistake", ["To slip on the floor", "To cook with butter", "To be clumsy at dancing"], "Literally 'to step into the little pot of fat'."],
      ["What does «Kohldampf haben» mean?", "To be very hungry", ["To be bored", "To feel sick", "To be cold"], "A colloquial way of saying you are starving."],
    ] },
};

export const LANG = {
  code: "de", tag: TAG, name: "German", bank: BANK,
  tips: [
    "**Pronunciation:** German is spelled as it sounds. **w** sounds like English v (*Wasser*), **v** like f (*Vater*), **z** like ts (*Zug*), **j** like y (*ja*).",
    "**Pronunciation:** **ei** sounds like the *eye* in English (*nein*), **ie** like *ee* (*Bier*), **eu / äu** like *oy* (*heute*). Umlauts ä, ö, ü change the vowel sound.",
    "**Spelling:** all nouns are capitalised: *der Hund, die Katze, das Haus*.",
  ],
  topicTip: (t) => ({
    animals: "**Grammar:** every noun has a gender: *der* (masculine), *die* (feminine), *das* (neuter). Learn each animal with its article: *der Hund, die Katze, das Pferd*.",
    family: "**Grammar:** *mein* (my) for der / das words, *meine* for die words: *mein Vater, meine Mutter*.",
    colors: "**Grammar:** after the verb, colours don't change: *Der Ball ist rot.* Before a noun they take endings: *ein roter Ball*.",
    greetings: "**Culture:** use *du* with friends and family and *Sie* with adults you don't know. *Guten Tag* is a polite greeting during the day; *Hallo* is informal.",
    days: "**Grammar:** all days are masculine: *der Montag*. 'On Monday' is *am Montag*.",
    weather: "**Grammar:** weather sentences start with *es*: *es regnet, es schneit, es ist kalt*.",
  }[t] || ""),
  label: (e) => e.w, sayText: (e) => e.w,
  accept: (e) => acceptList([e.w, ...e.alts, ...(isNoun(e) ? [np(e, "def"), ...e.alts.map((a) => `${DEF[e.g]} ${a}`)] : [])]),
  wordNote: (e) => (isNoun(e) ? `It is ${({ m: "masculine", f: "feminine", n: "neuter" })[e.g]}: **${np(e, "def")}**${pluralOf(e) ? `; plural **die ${pluralOf(e)}**` : ""}.` : ""),
  typeNote: "Umlauts can be typed as ae, oe, ue and ß as ss.",
  isNoun, gOf, pluralOf, art, np, artSet, gTip, genders: ["m", "f", "n"], gName: { m: "masculine", f: "feminine", n: "neuter" },
  genderModes: ["def", "def", "indef", "which", "which"],
  genderHint: "der = masculine, die = feminine, das = neuter. ein for masculine and neuter, eine for feminine.",
  genderLesson: `# der, die, das\n\nGerman has **three** genders: masculine (**der**), feminine (**die**) and neuter (**das**). The indefinite article is **ein** for masculine and neuter and **eine** for feminine. In the plural every noun takes **die**.\n\nSome endings help: -ung, -heit, -keit, -schaft and most nouns in -e are feminine; -chen and -lein are always neuter (*das Mädchen*); days, months and seasons are masculine.\n\nIn compound nouns the **last** word decides: *die Hand + der Schuh = **der** Handschuh*.\n\nMost genders, though, must simply be learned: always memorise a noun with its article and plural.`,
  pluralWhy, pluralWrong, pluralHint: "Feminine nouns usually add -(e)n; many masculine nouns add -e (often with umlaut); many neuter nouns add -er with umlaut; loanwords add -s.",
  pluralLesson: `# German plurals\n\nGerman has several plural patterns, so the plural is learned with each noun (dictionaries show it: *der Hund, -e*).\n\n**-e**: der Hund → die Hunde (often with umlaut: der Stuhl → die Stühle)\n**-(e)n**: die Blume → die Blumen; die Frau → die Frauen (most feminine nouns)\n**-er** + umlaut: das Buch → die Bücher; das Haus → die Häuser\n**-s**: das Auto → die Autos (loanwords)\nno ending: der Lehrer → die Lehrer; das Mädchen → die Mädchen (sometimes with umlaut: der Vater → die Väter)\n\nThe plural article is always **die**.`,
  num: (n) => ({ w: numWord(n), say: numWord(n) }), numAccept: (n) => acceptList([numWord(n), n >= 100 && n < 200 ? "ein" + numWord(n) : ""]),
  numConfuse: (n) => (n > 20 && n < 100 && n % 10 ? [(n % 10) * 10 + Math.floor(n / 10)] : n === 16 ? [60] : n === 17 ? [70] : []),
  numHint: (n) => (n < 13 ? "0 to 12 each have their own word." : n < 20 ? "13 to 19: ones + zehn (but sech-zehn, sieb-zehn)." : n < 100 ? "German says the ones first: **vier-und-zwanzig** = four-and-twenty = 24." : "hundert + the rest, all in one word: hundertzwanzig."),
  numExplain: (n) => (n > 20 && n < 100 && n % 10 ? `German puts the ones first: ${n % 10 === 1 ? "ein" : U[n % 10]} + und + ${TN[Math.floor(n / 10)]}.` : ""),
  numLesson: (max) => `# Numbers in German${max ? ` (to ${max})` : ""}\n\n0 null, 1 eins, 2 zwei, 3 drei, 4 vier, 5 fünf, 6 sechs, 7 sieben, 8 acht, 9 neun, 10 zehn, 11 elf, 12 zwölf\n\n${max > 12 ? "13-19 add -zehn: dreizehn, vierzehn... but note **sechzehn** (no s) and **siebzehn** (no en).\n\n" : ""}${max > 20 ? "Tens: 20 zwanzig, 30 **dreißig**, 40 vierzig, 50 fünfzig, 60 **sechzig**, 70 **siebzig**, 80 achtzig, 90 neunzig.\n\nFrom 21, German says the **ones first**, joined by *und*, all in one word: *einundzwanzig* (one-and-twenty), *achtundneunzig*.\n\n" : ""}${max > 99 ? "100 is (ein)hundert; 1000 is (ein)tausend: *hundertfünf, zweihundertzwölf*.\n\n" : ""}Tip: when someone tells you a phone number or a price, write the ones digit first if it helps!`,
  verbs: VERBS, VERB, PRON, conj, isRegular, participle, present,
  TENSES: { present: "present (Präsens)", perfekt: "Perfekt" },
  verbPool(set, tense, level) {
    let vs = VERBS.filter((v) => {
      if (set === "reg") return !v.full && !v.du;
      if (set === "stem") return v.du;
      if (set === "irr") return v.full;
      if (set === "modal") return v.modal;
      if (set === "perfekt") return level >= 3 || !v.pp || v.aux === "sein";
      return true;
    });
    if (level <= 2 && set !== "modal") vs = vs.slice(0, level === 1 ? 8 : 16);
    return vs;
  },
  personPool: () => [0, 1, 2, 3, 4, 5],
  pronoun: (r, p) => (p === 2 ? r.pick(["er", "sie (she)", "es"]) : p === 5 ? r.pick(["sie (they)", "Sie"]) : ["ich", "du", "", "wir", "ihr"][p]),
  conjPrompt: (v, tense, pron) => `Conjugate **${v.inf}** (*${v.en}*) in the **${tense === "perfekt" ? "Perfekt (haben / sein + participle)" : "present"}**:\n\n**${pron}** [[blank]]`,
  conjAccept: (v, tense, p, pron) => { const f = conj(v, tense, p); const pr = pron.replace(/ \((they|she)\)/, ""); return acceptList([f, `${pr} ${f}`]); },
  conjTypeNote: "Umlauts can be typed as ae, oe, ue and ß as ss.",
  conjSteps(v, tense, p, pron) {
    const f = conj(v, tense, p), out = [];
    if (tense === "perfekt") {
      out.push(`**${v.inf}** forms the Perfekt with **${v.aux === "sein" ? "sein" : "haben"}**: ${pron.replace(/ \((they|she)\)/, "")} → ${(v.aux === "sein" ? SEIN : HABEN)[p]}.`);
      out.push(v.pp && !isRegular(v, tense) ? `Its participle is strong / irregular: **${participle(v)}**.` : `Regular participle: ${/^(be|ver|er)/.test(v.inf) || /ieren$/.test(v.inf) ? "no ge- (inseparable prefix or -ieren)" : "ge-"} + ${stemOf(v)} + ${/[td]$/.test(stemOf(v)) ? "-et" : "-t"} = **${participle(v)}**.`);
    } else if (v.full) out.push(`**${v.inf}** is irregular: ich ${v.full[0]}, du ${v.full[1]}, er ${v.full[2]}, wir ${v.full[3]}, ihr ${v.full[4]}, sie ${v.full[5]}.`);
    else if (v.du && (p === 1 || p === 2)) out.push(`**${v.inf}** changes its stem vowel in the du and er / sie / es forms: du ${v.du}, er ${v.er}.`);
    else out.push(`Stem **${stemOf(v)}-** + ending **-${present(v, p).slice(stemOf(v).length)}**${v.du ? " (no vowel change for this person)" : ""}.`);
    out.push(`${pron.replace(/ \((they|she)\)/, "")} → **${f}** ${say(TAG, `${pron.replace(/ \((they|she)\)/, "")} ${f}`)}`);
    return out;
  },
  conjHint: (v, tense) => TENSE_HINT[tense],
  conjHint2: (v, tense) => (tense === "perfekt" ? (v.aux === "sein" ? "This verb describes movement or change: it takes **sein**." : "This verb takes **haben**.") : v.du ? "This verb changes its vowel only for du and er / sie / es." : v.full ? "This verb is irregular." : `Stem: **${stemOf(v)}-**.`),
  conjDistract(v, tense, p) {
    const out = [0, 1, 2, 3, 4, 5].filter((q) => q !== p).map((q) => conj(v, tense, q));
    if (tense === "perfekt") { out.push(`${(v.aux === "sein" ? HABEN : SEIN)[p]} ${participle(v)}`, `${(v.aux === "sein" ? SEIN : HABEN)[p]} ${weakPP(v)}`); }
    else if (v.du) out.push(stemOf(v) + (p === 1 ? "st" : "t"));
    return out;
  },
  conjLesson: (p) => TENSE_LESSON[p.tense === "perfekt" ? "perfekt" : p.set === "stem" ? "stem" : p.set === "irr" || p.set === "modal" ? "irr" : "present"],
  timePhrase, timeSteps, timeHint: "Viertel nach = quarter past, halb = half TO the next hour, Viertel vor = quarter to.",
  timeLesson: `# Telling time in German\n\nAsk *Wie spät ist es?* or *Wie viel Uhr ist es?* and answer **Es ist...**\n\n3:00 Es ist drei Uhr. 3:10 Es ist zehn **nach** drei. 3:15 Es ist **Viertel nach** drei.\n3:30 Es ist **halb vier**. Careful: *halb* means half-way **to** the next hour!\n3:45 Es ist **Viertel vor** vier. 3:50 Es ist zehn **vor** vier.\n3:25 is often *fünf vor halb vier* and 3:35 *fünf nach halb vier*.\n\nTimetables use the 24-hour clock: *Der Zug fährt um 14:30 Uhr* (vierzehn Uhr dreißig).`,
  cloze: CLOZE, sentences: SENTENCES, readings: READINGS, trans: TRANS, facts: FACTS,
  tokens: (t) => t.split(" "),
  orderTip: "In a German statement the conjugated verb is always the **second** element. Infinitives and participles go to the end; after dass / weil / wenn the verb goes to the end.",
  orderLesson: `# German word order\n\nThe golden rule: in a statement, the **conjugated verb is in second position**. *Ich spiele heute Fußball.* If something else comes first, the subject moves after the verb: *Heute **spiele** ich Fußball.*\n\nIn questions with a question word, the verb is second too (*Wo wohnst du?*); in yes / no questions it comes first (*Hast du Zeit?*).\n\nWith a modal or the Perfekt, the second verb goes to the **end**: *Ich **kann** gut **schwimmen**. Ich **habe** Pizza **gegessen**.*\n\nAfter *dass, weil, wenn, ob*, the conjugated verb goes to the very end: *..., weil ich müde **bin**.*`,
  readingLesson: `# Reading in German\n\nRead the questions first, then look for key words in the text. Many German words resemble English: *Haus, Buch, Wasser, Hand, Musik*.\n\nLong compound nouns can be split into parts: *Apfel + Kuchen = apple cake*, *Bahn + Hof = train station*.\n\nRemember that the verb may be split: in *Wann fährt der Zug ab?* the prefix *ab* at the end belongs to the verb *abfahren* (to depart).`,
  translateLesson: `# Translating sentences\n\nGerman often says things differently from English:\n\n*Ich habe Hunger* = I'm hungry (I have hunger).\n*Mir ist kalt* = I'm cold.\n*Ich lerne seit zwei Jahren Deutsch* = I have been learning German for two years.\n\nWatch the word order: in subordinate clauses (after *dass, weil, wenn*) the verb comes last. Check who does what and whether the sentence is in the present, the past (Perfekt) or a hypothesis (würde / hätte).`,
};

const S = (id, name, grade, topic, gen, params, extra = {}) => ({ id: "lang-de-" + id, name, grade, category: "german", topic, gen, params: { lang: "de", ...params }, ...extra });
export const SKILLS = [
  S("pk-colors", "Colours in German", "prek", "First words", "lang.picture", { topics: ["colors"] }, { keywords: ["Farben"] }),
  S("pk-animals", "Animals in German", "prek", "First words", "lang.picture", { topics: ["animals"] }, { keywords: ["Tiere"] }),
  S("k-numbers", "Count to 10 in German", "k", "Numbers", "lang.numbers", { max: 10, pic: true }),
  S("k-family", "Family words in German", "k", "First words", "lang.picture", { topics: ["family"] }),
  S("k-greetings", "Hello and goodbye in German", "k", "Greetings", "lang.vocab", { topics: ["greetings"] }, { keywords: ["hallo", "danke"] }),
  S("g1-food", "Food in German", "1", "Food", "lang.picture", { topics: ["food"] }),
  S("g1-classroom", "Classroom objects in German", "1", "School", "lang.picture", { topics: ["classroom"] }),
  S("g2-body-clothes", "Body and clothes in German", "2", "Everyday words", "lang.picture", { topics: ["body", "clothes"] }),
  S("g2-days-months", "Days and months in German", "2", "Calendar", "lang.vocab", { topics: ["days", "months"] }),
  S("g3-articles", "der, die or das?", "3", "Grammar basics", "lang.gender", { topics: ["animals", "classroom", "food", "family", "clothes", "house", "body"] }),
  S("g3-numbers100", "Numbers to 100 in German", "3", "Numbers", "lang.numbers", { max: 100 }),
  S("g4-plurals", "German plurals", "4", "Grammar basics", "lang.plural", { topics: ["animals", "classroom", "food", "clothes", "nature", "transport", "places", "house", "body", "family"] }),
  S("g4-home-town", "Home, town and transport in German", "4", "Vocabulary", "lang.vocab", { topics: ["house", "places", "transport"] }),
  S("g5-sentences", "Build German sentences (verb second)", "5", "Sentences", "lang.order", { set: "basic" }),
  S("g5-match", "Match German words to meanings", "5", "Vocabulary review", "lang.match", { topics: ["animals", "food", "colors", "nature", "weather"] }),
  S("g6-present", "Present tense: regular verbs", "6", "Present tense", "lang.conj", { tense: "present", set: "reg" }),
  S("g6-sein-haben", "sein, haben, wissen and modal verbs", "6", "Present tense", "lang.conj", { tense: "present", set: "irr" }),
  S("g7-stem", "Stem-changing verbs (du fährst, er liest)", "7", "Present tense", "lang.conj", { tense: "present", set: "stem" }),
  S("g7-time", "Telling time in German", "7", "Time", "lang.time", {}),
  S("g8-akkusativ", "The accusative case", "8", "Cases", "lang.cloze", { bank: "akkusativ" }),
  S("g8-listen", "Listening review (all topics)", "8", "Listening", "lang.vocab", { topics: [], mode: "listen" }),
  S("g9-perfekt", "The Perfekt (past tense)", "9", "Past tense", "lang.conj", { tense: "perfekt", set: "perfekt" }),
  S("g9-dativ", "The dative case", "9", "Cases", "lang.cloze", { bank: "dativ" }),
  S("g10-dialogues", "Read German dialogues", "10", "Reading", "lang.reading", { set: "dialogue" }),
  S("g10-word-order", "Word order: modals, Perfekt, dass and weil", "10", "Sentences", "lang.order", { set: "advanced" }),
  S("g11-culture", "The German-speaking world", "11", "Culture", "lang.facts", { bank: "culture" }),
  S("g12-translate", "Translate German sentences", "12", "Translation", "lang.translate", {}),
  S("c-idioms", "German idioms", "college", "Idioms", "lang.facts", { bank: "idioms" }),
];
