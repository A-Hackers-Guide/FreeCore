// FreeArithmetic Languages: Italian (it-IT).
import { parseBank, acceptList, say } from "./common.js";

const TAG = "it-IT";
const BANK = parseBank(`
red=rosso
blue=blu|azzurro
green=verde
yellow=giallo
black=nero
white=bianco
orange=arancione
purple=viola
brown=marrone
pink=rosa
gray=grigio
dog=cane/m
cat=gatto/m
bird=uccello/m
fish=pesce/m
horse=cavallo/m
cow=mucca/f
pig=maiale/m
duck=anatra/f
rabbit=coniglio/m
mouse=topo/m
lion=leone/m
elephant=elefante/m
bear=orso/m
frog=rana/f
monkey=scimmia/f
snake=serpente/m
sheep=pecora/f
chicken=gallina/f
tiger=tigre/f
turtle=tartaruga/f
mother=madre|mamma/f
father=padre|papà/m
brother=fratello/m
sister=sorella/f
grandmother=nonna/f
grandfather=nonno/m
baby=bebè|neonato/m
family=famiglia/f
son=figlio/m
daughter=figlia/f
uncle=zio/m
aunt=zia/f
eye=occhio/m
ear=orecchio/m
nose=naso/m
mouth=bocca/f
hand=mano/f
foot=piede/m
arm=braccio/m
leg=gamba/f
tooth=dente/m
head=testa/f
hair=capelli/mp
face=faccia|viso/f
hello=ciao
goodbye=arrivederci
goodmorning=buongiorno
goodafternoon=buon pomeriggio
goodnight=buonanotte
please=per favore
thanks=grazie
welcome=prego
yes=sì
no=no
excuse=scusa|scusi
seeyou=a dopo|a più tardi
howareyou=Come stai?
myname=mi chiamo
nicetomeet=piacere
book=libro/m
pencil=matita/f
pen=penna/f
notebook=quaderno/m
chair=sedia/f
door=porta/f
paper=carta/f
backpack=zaino/m
ruler=righello/m
computer=computer/m
school=scuola/f
table=tavolo/m
window=finestra/f
apple=mela/f
banana=banana/f
bread=pane/m
milk=latte/m
water=acqua/f
egg=uovo/m
cheese=formaggio/m
orange_f=arancia/f
strawberry=fragola/f
grape=uva/f
tomato=pomodoro/m
carrot=carota/f
potato=patata/f
meat=carne/f
rice=riso/m
soup=zuppa|minestra/f
cake=torta/f
icecream=gelato/m
juice=succo/m
coffee=caffè/m
monday=lunedì
tuesday=martedì
wednesday=mercoledì
thursday=giovedì
friday=venerdì
saturday=sabato
sunday=domenica
january=gennaio
february=febbraio
march=marzo
april=aprile
may=maggio
june=giugno
july=luglio
august=agosto
september=settembre
october=ottobre
november=novembre
december=dicembre
hot=fa caldo
cold=fa freddo
sunny=c'è il sole
raining=piove
snowing=nevica
windy=c'è vento|tira vento
cloudy=è nuvoloso
shirt=camicia/f
pants=pantaloni/mp
dress=vestito/m
shoe=scarpa/f
sock=calzino/m
hat=cappello/m
coat=cappotto/m
scarf=sciarpa/f
glove=guanto/m
skirt=gonna/f
house=casa/f
bed=letto/m
kitchen=cucina/f
bedroom=camera da letto/f
bathroom=bagno/m
garden=giardino/m
livingroom=soggiorno/m
room=stanza/f
city=città/f
beach=spiaggia/f
hospital=ospedale/m
park=parco/m
store=negozio/m
restaurant=ristorante/m
library=biblioteca/f
street=strada/f
airport=aeroporto/m
sun=sole/m
moon=luna/f
star=stella/f
tree=albero/m
flower=fiore/m
sea=mare/m
mountain=montagna/f
river=fiume/m
sky=cielo/m
car=macchina|auto/f
bus=autobus/m
train=treno/m
plane=aereo/m
bicycle=bicicletta/f
boat=barca/f
boy=ragazzo/m
girl=ragazza/f
man=uomo/m
woman=donna/f
eat=mangiare
drink=bere
speak=parlare
sleep=dormire
run=correre
read=leggere
write=scrivere
play=giocare
sing=cantare
dance=ballare
live=vivere|abitare
swim=nuotare
today=oggi
tomorrow=domani
yesterday=ieri
now=adesso|ora
always=sempre
never=mai
week=settimana/f
year=anno/m
what=che cosa?|cosa?
who=chi?
where=dove?
when=quando?
why=perché?
how=come?
howmany=quanti?
`, "eu");

const isNoun = (e) => e.g === "m" || e.g === "f";
const gOf = (e) => e.g;
const LO = /^(s[^aeiouàèéìòù]|z|gn|ps|pn|x|y)/i, VOW = /^[aeiouàèéìòùh]/i;
function art(e, mode, w = e.w) {
  if (mode === "indef") return e.g === "m" ? (LO.test(w) ? "uno" : "un") : VOW.test(w) ? "un'" : "una";
  return e.g === "m" ? (VOW.test(w) ? "l'" : LO.test(w) ? "lo" : "il") : VOW.test(w) ? "l'" : "la";
}
const join = (a, w) => (a.endsWith("'") ? a + w : `${a} ${w}`);
const np = (e, mode) => join(art(e, mode), e.w);
const artSet = (e, mode) => (mode === "indef" ? ["un", "uno", "una", "un'"] : ["il", "lo", "la", "l'"]);
function gTip(e) {
  const w = e.w;
  if (e.g === "m" && VOW.test(w)) return "Before a vowel, *il / lo* become **l'** (indefinite: **un**).";
  if (e.g === "f" && VOW.test(w)) return "Before a vowel, *la* becomes **l'** (indefinite: **un'**).";
  if (e.g === "m" && LO.test(w)) return "Masculine nouns starting with **s + consonant**, **z**, **gn** or **ps** take **lo / uno**.";
  if (w === "mano") return "Watch out: *mano* ends in -o but is feminine: **la mano**.";
  if (w === "tigre") return "*Tigre* is feminine in Italian: **la tigre**.";
  if (/o$/.test(w) && e.g === "m") return "Most nouns ending in **-o** are masculine and take **il** (or lo / l').";
  if (/a$/.test(w) && e.g === "f") return "Most nouns ending in **-a** are feminine and take **la** (or l').";
  if (/[àèéìòù]$/.test(w) || /[^aeiou]$/.test(w)) return "Nouns ending in an accented vowel or a consonant (often borrowed words) keep their gender: learn them with the article.";
  return "Nouns ending in **-e** can be masculine or feminine, so learn them with their article.";
}

/* numbers */
const U = ["zero", "uno", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci", "undici", "dodici", "tredici", "quattordici", "quindici", "sedici", "diciassette", "diciotto", "diciannove"];
const TN = { 2: "venti", 3: "trenta", 4: "quaranta", 5: "cinquanta", 6: "sessanta", 7: "settanta", 8: "ottanta", 9: "novanta" };
function numWord(n) {
  if (n < 20) return U[n];
  if (n < 100) { const t = TN[Math.floor(n / 10)], u = n % 10; if (!u) return t; if (u === 1 || u === 8) return t.slice(0, -1) + U[u]; return t + (u === 3 ? "tré" : U[u]); }
  if (n === 100) return "cento";
  return String(n);
}

/* verbs */
const PRON = ["io", "tu", "lui / lei", "noi", "voi", "loro"];
const END = { are: ["o", "i", "a", "iamo", "ate", "ano"], ere: ["o", "i", "e", "iamo", "ete", "ono"], ire: ["o", "i", "e", "iamo", "ite", "ono"], isc: ["isco", "isci", "isce", "iamo", "ite", "iscono"] };
const FUT = ["ò", "ai", "à", "emo", "ete", "anno"];
const V = (inf, en, x = {}) => ({ inf, en, ...x });
const F = (s) => s.split(" ");
const VERBS = [
  ...[["parlare", "to speak"], ["abitare", "to live"], ["lavorare", "to work"], ["ascoltare", "to listen"], ["cantare", "to sing"], ["ballare", "to dance"],
    ["guardare", "to watch"], ["comprare", "to buy"], ["studiare", "to study"], ["mangiare", "to eat"], ["cercare", "to look for"], ["pagare", "to pay"],
    ["giocare", "to play"], ["nuotare", "to swim"], ["aspettare", "to wait"], ["imparare", "to learn"], ["insegnare", "to teach"], ["lavare", "to wash"],
    ["cominciare", "to begin"]].map(([i, e]) => V(i, e)),
  ...[["arrivare", "to arrive"], ["entrare", "to enter"], ["tornare", "to return"], ["restare", "to stay"]].map(([i, e]) => V(i, e, { ess: 1 })),
  ...[["credere", "to believe"], ["vendere", "to sell"], ["ricevere", "to receive"], ["ripetere", "to repeat"], ["temere", "to fear"]].map(([i, e]) => V(i, e)),
  V("prendere", "to take", { pp: "preso" }), V("scrivere", "to write", { pp: "scritto" }), V("leggere", "to read", { pp: "letto" }),
  V("vedere", "to see", { pp: "visto", fut: "vedr" }), V("chiudere", "to close", { pp: "chiuso" }), V("correre", "to run", { pp: "corso" }),
  V("mettere", "to put", { pp: "messo" }), V("rispondere", "to answer", { pp: "risposto" }), V("perdere", "to lose", { pp: "perso" }), V("vivere", "to live", { pp: "vissuto", fut: "vivr" }),
  ...[["dormire", "to sleep"], ["sentire", "to hear / to feel"], ["seguire", "to follow"]].map(([i, e]) => V(i, e)),
  V("partire", "to leave", { ess: 1 }), V("aprire", "to open", { pp: "aperto" }), V("offrire", "to offer", { pp: "offerto" }),
  ...[["finire", "to finish"], ["capire", "to understand"], ["preferire", "to prefer"], ["pulire", "to clean"], ["spedire", "to send"]].map(([i, e]) => V(i, e, { isc: 1 })),
  V("essere", "to be", { irr: 1, full: F("sono sei è siamo siete sono"), pp: "stato", ess: 1, fut: "sar" }),
  V("avere", "to have", { irr: 1, full: F("ho hai ha abbiamo avete hanno"), pp: "avuto", fut: "avr" }),
  V("andare", "to go", { irr: 1, full: F("vado vai va andiamo andate vanno"), pp: "andato", ess: 1, fut: "andr" }),
  V("fare", "to do / to make", { irr: 1, full: F("faccio fai fa facciamo fate fanno"), pp: "fatto", fut: "far" }),
  V("venire", "to come", { irr: 1, full: F("vengo vieni viene veniamo venite vengono"), pp: "venuto", ess: 1, fut: "verr" }),
  V("volere", "to want", { irr: 1, full: F("voglio vuoi vuole vogliamo volete vogliono"), pp: "voluto", fut: "vorr" }),
  V("potere", "to be able to", { irr: 1, full: F("posso puoi può possiamo potete possono"), pp: "potuto", fut: "potr" }),
  V("dovere", "to have to", { irr: 1, full: F("devo devi deve dobbiamo dovete devono"), pp: "dovuto", fut: "dovr" }),
  V("dire", "to say", { irr: 1, full: F("dico dici dice diciamo dite dicono"), pp: "detto", fut: "dir" }),
  V("uscire", "to go out", { irr: 1, full: F("esco esci esce usciamo uscite escono"), pp: "uscito", ess: 1 }),
  V("stare", "to stay / to be", { irr: 1, full: F("sto stai sta stiamo state stanno"), pp: "stato", ess: 1, fut: "star" }),
  V("dare", "to give", { irr: 1, full: F("do dai dà diamo date danno"), pp: "dato", fut: "dar" }),
  V("bere", "to drink", { irr: 1, full: F("bevo bevi beve beviamo bevete bevono"), pp: "bevuto", fut: "berr" }),
  V("sapere", "to know", { irr: 1, full: F("so sai sa sappiamo sapete sanno"), pp: "saputo", fut: "sapr" }),
];
const VERB = Object.fromEntries(VERBS.map((v) => [v.inf, v]));
const clsOf = (v) => v.inf.slice(-3);
const stemOf = (v) => v.inf.slice(0, -3);
function present(v, p) {
  if (v.full) return v.full[p];
  let st = stemOf(v);
  const e = END[v.isc ? "isc" : clsOf(v)][p];
  if (clsOf(v) === "are" && e.startsWith("i")) {
    if (/[cg]$/.test(st)) st += "h";
    else if (/i$/.test(st)) st = st.slice(0, -1);
  }
  return st + e;
}
function futStem(v) {
  if (v.fut) return v.fut;
  const st = stemOf(v), c = clsOf(v);
  if (c === "are") { if (/[cg]$/.test(st)) return st + "her"; if (/[cg]i$/.test(st)) return st.slice(0, -1) + "er"; return st + "er"; }
  return st + (c === "ere" ? "er" : "ir");
}
const participle = (v) => v.pp || stemOf(v) + { are: "ato", ere: "uto", ire: "ito" }[clsOf(v)];
const AVERE = F("ho hai ha abbiamo avete hanno"), ESSERE = F("sono sei è siamo siete sono");
const AGR = { io: "o", tu: "o", lui: "o", lei: "a", noi: "i", voi: "i", loro: "i" };
const AGR_OK = { io: ["o", "a"], tu: ["o", "a"], lui: ["o"], lei: ["a"], noi: ["i", "e"], voi: ["i", "e"], loro: ["i", "e"] };
function conj(v, tense, p, pron) {
  if (tense === "present") return present(v, p);
  if (tense === "futuro") return futStem(v) + FUT[p];
  const pp = participle(v);
  return v.ess ? `${ESSERE[p]} ${pp.slice(0, -1)}${AGR[pron || PRON[p].split(" ")[0]]}` : `${AVERE[p]} ${pp}`;
}
const conjForms = (v, tense, p, pron) => (tense === "pp" && v.ess ? AGR_OK[pron].map((s) => `${ESSERE[p]} ${participle(v).slice(0, -1)}${s}`) : [conj(v, tense, p, pron)]);

/* adjectives */
const A = (base, en, kind, forms, cop) => ({ base, en, kind, forms, cop });
const ADJS = [
  A("grande", "big", "thing"), A("piccolo", "small", "any"), A("nuovo", "new", "thing"), A("rosso", "red", "thing"), A("nero", "black", "thing"),
  A("alto", "tall", "being"), A("basso", "short", "being"), A("felice", "happy", "being"), A("triste", "sad", "being"), A("verde", "green", "thing"),
  A("giallo", "yellow", "thing"), A("bello", "beautiful", "any"), A("bianco", "white", "thing", ["bianco", "bianca", "bianchi", "bianche"]),
  A("vecchio", "old", "any", ["vecchio", "vecchia", "vecchi", "vecchie"]), A("stanco", "tired", "being", ["stanco", "stanca", "stanchi", "stanche"]),
  A("simpatico", "nice", "being", ["simpatico", "simpatica", "simpatici", "simpatiche"]), A("intelligente", "intelligent", "being"), A("divertente", "fun", "being"),
  A("gentile", "kind", "being"), A("lungo", "long", "thing", ["lungo", "lunga", "lunghi", "lunghe"]), A("blu", "blue", "thing", ["blu", "blu", "blu", "blu"]),
  A("interessante", "interesting", "thing"), A("facile", "easy", "thing"), A("difficile", "difficult", "thing"), A("caro", "expensive", "thing"),
];
function agree(adj, g, pl) {
  if (adj.forms) return adj.forms[(g === "f" ? 1 : 0) + (pl ? 2 : 0)];
  const b = adj.base, st = b.slice(0, -1);
  if (/o$/.test(b)) return st + (g === "f" ? (pl ? "e" : "a") : pl ? "i" : "o");
  return pl ? st + "i" : b;
}
const adjForms = (adj) => [...new Set([agree(adj, "m", false), agree(adj, "f", false), agree(adj, "m", true), agree(adj, "f", true)])];
const AN = (w, pl, g, en, kind) => ({ w, pl, g, en, kind });
const ADJ_NOUNS = [
  AN("libro", "libri", "m", "book", "thing"), AN("casa", "case", "f", "house", "thing"), AN("macchina", "macchine", "f", "car", "thing"),
  AN("camicia", "camicie", "f", "shirt", "thing"), AN("vestito", "vestiti", "m", "dress", "thing"), AN("tavolo", "tavoli", "m", "table", "thing"),
  AN("giardino", "giardini", "m", "garden", "thing"), AN("borsa", "borse", "f", "bag", "thing"), AN("zaino", "zaini", "m", "backpack", "thing"),
  AN("ragazzo", "ragazzi", "m", "boy", "being"), AN("ragazza", "ragazze", "f", "girl", "being"), AN("uomo", "uomini", "m", "man", "being"),
  AN("donna", "donne", "f", "woman", "being"), AN("amico", "amici", "m", "friend (male)", "being"), AN("amica", "amiche", "f", "friend (female)", "being"),
  AN("fratello", "fratelli", "m", "brother", "being"), AN("sorella", "sorelle", "f", "sister", "being"), AN("cane", "cani", "m", "dog", "both"), AN("gatto", "gatti", "m", "cat", "both"),
];
function plArt(noun) { return noun.g === "f" ? "le" : VOW.test(noun.pl) || LO.test(noun.pl) ? "gli" : "i"; }
function adjSentence(noun, adj, pl, form) {
  const a = pl ? plArt(noun) : art(noun, "def");
  const np0 = join(a, pl ? noun.pl : noun.w);
  const pre = `${np0.charAt(0).toUpperCase() + np0.slice(1)} ${pl ? "sono" : "è"}`;
  return { pre, full: `${pre} ${form}.` };
}
function agreeWhy(adj, g, pl) {
  const f = agree(adj, g, pl), need = `${g === "f" ? "feminine" : "masculine"} ${pl ? "plural" : "singular"}`;
  if (adj.forms) return `**${adj.base}** has the forms ${adjForms(adj).join(", ")}${adj.base === "blu" ? " (it never changes)" : ""}. We need the ${need}: **${f}**.`;
  if (/o$/.test(adj.base)) return `Adjectives in **-o** have four forms: -o, -a, -i, -e. We need the ${need}: **${f}**.`;
  return `Adjectives in **-e** have two forms: -e (singular) and -i (plural). We need the ${need}: **${f}**.`;
}

/* time */
function timePhrase(h, m) {
  const H = m > 30 ? (h % 12) + 1 : h;
  let s = H === 1 ? "È l'una" : `Sono le ${numWord(H)}`;
  if (m === 15) s += " e un quarto"; else if (m === 30) s += " e mezza"; else if (m === 45) s += " meno un quarto";
  else if (m > 0 && m < 30) s += " e " + numWord(m); else if (m > 30) s += " meno " + numWord(60 - m);
  return s + ".";
}
function timeSteps(h, m) {
  const H = m > 30 ? (h % 12) + 1 : h;
  const out = [H === 1 ? "One o'clock is singular: **È l'una**." : `Other hours are plural: **Sono le ${numWord(H)}**.`];
  if (m > 30) out.push(`After half past, name the next hour and subtract with **meno**: ${60 - m} minutes to ${H}.`);
  else if (m) out.push(m === 15 ? "Quarter past: **e un quarto**." : m === 30 ? "Half past: **e mezza**." : `Add minutes with **e**: e ${numWord(m)}.`);
  return out;
}

const TENSE_LESSON = {
  present: `# Il presente: regular -are verbs\n\nRemove **-are** and add the endings:\n\nparlare: parl**o**, parl**i**, parl**a**, parl**iamo**, parl**ate**, parl**ano**\n\nItalian usually drops subject pronouns because the ending shows who acts: *Parlo italiano* = I speak Italian.\n\nSpelling: verbs in -care / -gare add **h** before i to keep the hard sound (*tu cerchi, noi paghiamo*); verbs in -iare don't double the i (*tu studi, noi mangiamo*).\n\nStress: the loro form is stressed on the stem: *PAR-la-no*, not *par-LA-no*.`,
  ereire: `# Il presente: -ere and -ire verbs\n\n-ere (prendere): prend**o**, prend**i**, prend**e**, prend**iamo**, prend**ete**, prend**ono**\n-ire (dormire): dorm**o**, dorm**i**, dorm**e**, dorm**iamo**, dorm**ite**, dorm**ono**\n\nMany -ire verbs add **-isc-** in the singular and loro forms: *capire → capisco, capisci, capisce, capiamo, capite, capiscono*. Others like finire, preferire, pulire do the same.\n\nThe tu form always ends in **-i** and the noi form in **-iamo**, in every group.`,
  irr: `# Irregular verbs in the present\n\nThe most common verbs are irregular:\n\nessere: sono, sei, è, siamo, siete, sono\navere: ho, hai, ha, abbiamo, avete, hanno (the h is silent)\nandare: vado, vai, va, andiamo, andate, vanno\nfare: faccio, fai, fa, facciamo, fate, fanno\n\nOthers to know: venire (vengo), volere (voglio), potere (posso), dovere (devo), dire (dico), uscire (esco), stare (sto), dare (do), bere (bevo), sapere (so).\n\nNotice the accents: *è* (is) vs *e* (and), *dà* (gives) vs *da* (from).`,
  pp: `# Il passato prossimo\n\nThe passato prossimo tells about completed past actions: *Ho mangiato una pizza.* It is the present of **avere** or **essere** + a past participle.\n\nRegular participles: -are → **-ato**, -ere → **-uto**, -ire → **-ito** (parlato, venduto, dormito).\nIrregular: fatto, detto, preso, scritto, letto, visto, messo, aperto, bevuto, venuto, stato.\n\nMost verbs use avere. Verbs of movement and change (andare, venire, arrivare, partire, uscire, entrare, tornare, restare, essere, stare) use **essere**, and then the participle agrees with the subject: *lui è andato, lei è andata, noi siamo andati, loro sono andate*.`,
  futuro: `# Il futuro semplice\n\nTake the infinitive, drop the final -e, change -ar- to **-er-**, and add: **-ò, -ai, -à, -emo, -ete, -anno**.\n\nparlare → parlerò; prendere → prenderò; dormire → dormirò\n\nSpelling keeps the sounds: cercare → cer**ch**erò, pagare → pa**gh**erò, mangiare → mangerò (no i).\n\nIrregular stems: essere → sarò, avere → avrò, andare → andrò, fare → farò, venire → verrò, volere → vorrò, potere → potrò, dovere → dovrò, sapere → saprò, vedere → vedrò, vivere → vivrò, bere → berrò, stare → starò, dare → darò.`,
};
const TENSE_HINT = { present: "Endings: -are: o, i, a, iamo, ate, ano; -ere: o, i, e, iamo, ete, ono; -ire: o, i, e, iamo, ite, ono (+isc for capire-type).", pp: "Passato prossimo = avere / essere + participle (-ato, -uto, -ito). With essere the participle agrees.", futuro: "Futuro = stem (-are → -er-) + ò, ai, à, emo, ete, anno." };

const SENTENCES = {
  basic: [
    ["Ho un cane.", "I have a dog."], ["La mia casa è grande.", "My house is big."], ["Lei mangia una mela.", "She is eating an apple."],
    ["Abitiamo a Roma.", "We live in Rome."], ["Il gatto è nero.", "The cat is black."], ["Mi piace il gelato.", "I like ice cream."],
    ["Mia sorella ha dieci anni.", "My sister is ten years old."], ["Oggi fa molto caldo.", "Today it is very hot.", ["Fa molto caldo oggi."]], ["I bambini giocano nel parco.", "The children are playing in the park."],
    ["Mio padre lavora in ospedale.", "My father works in a hospital."], ["Il libro è sul tavolo.", "The book is on the table."], ["Come ti chiami?", "What is your name?"],
    ["Non mangio la carne.", "I don't eat meat."], ["Dove abita la tua famiglia?", "Where does your family live?"], ["Vado a scuola in autobus.", "I go to school by bus.", ["Vado in autobus a scuola."]],
  ],
};
const READINGS = {
  dialogue: [
    { title: "Al bar", text: ["Barista: Buongiorno! Cosa prende?", "Giulia: Un cappuccino e un cornetto, per favore.", "Barista: Ecco a lei. Altro?", "Giulia: No, grazie. Quanto pago?", "Barista: Tre euro e cinquanta.", "Giulia: Ecco. Buona giornata!"],
      qs: [["What does Giulia order?", "A cappuccino and a croissant", ["An espresso and a sandwich", "A juice and a cake", "Two cappuccinos"], "«Un cappuccino e un cornetto»."],
        ["How much does she pay?", "3.50 euros", ["5.30 euros", "13.50 euros", "3 euros"], "«Tre euro e cinquanta»."],
        ["What does «Altro?» mean here?", "Anything else?", ["Is it for here?", "Are you sure?", "Hot or cold?"], "The barista asks if she wants anything else; she says «No, grazie»."]] },
    { title: "Un nuovo amico", text: ["Marco: Ciao! Sei nuovo?", "Sami: Sì, mi chiamo Sami. Vengo da Milano.", "Marco: Piacere! Io sono Marco. Quanti anni hai?", "Sami: Ho undici anni. E tu?", "Marco: Anch'io. Ti piace il calcio?", "Sami: Sì, tantissimo! Gioco ogni sabato con mio padre."],
      qs: [["Where does Sami come from?", "Milan", ["Rome", "Naples", "Turin"], "«Vengo da Milano»."],
        ["How old is Marco?", "Eleven", ["Twelve", "Ten", "One"], "Sami is eleven and Marco says «Anch'io» (me too)."],
        ["Who does Sami play football with?", "His father", ["Marco", "His brother", "His sister"], "«con mio padre»."]] },
    { title: "In stazione", text: ["Viaggiatore: Scusi, a che ora parte il treno per Firenze?", "Impiegata: Alle nove e venti, dal binario quattro.", "Viaggiatore: Quanto dura il viaggio?", "Impiegata: Circa un'ora e mezza.", "Viaggiatore: Grazie mille!"],
      qs: [["Where is the traveller going?", "Florence", ["Venice", "Milan", "Rome"], "«il treno per Firenze» (Firenze = Florence)."],
        ["When does the train leave?", "At 9:20", ["At 9:40", "At 4:20", "At 10:20"], "«Alle nove e venti»."],
        ["How long is the journey?", "About an hour and a half", ["Two hours", "Half an hour", "Four hours"], "«Circa un'ora e mezza»."]] },
  ],
};
const TRANS = [
  ["Studio l'italiano da due anni.", "I have been studying Italian for two years.", ["Ho studiato l'italiano due anni fa.", "Studierò l'italiano per due anni."], ["I studied Italian two years ago.", "I will study Italian for two years."], "Da + present tense means *have been doing for (time)*."],
  ["Mi piacciono i libri.", "I like books.", ["Mi piace i libri.", "Io piaccio i libri."], ["Books like me.", "I liked the book."], "With a plural subject, *piacere* becomes *piacciono*."],
  ["Ho fame.", "I'm hungry.", ["Sono fame.", "Avevo fame."], ["I was hungry.", "I am famous."], "Italian *has* hunger: *avere fame* = to be hungry."],
  ["Siamo andati al mare ieri.", "We went to the seaside yesterday.", ["Andiamo al mare domani.", "Siamo al mare ieri."], ["We are going to the seaside tomorrow.", "We are at the seaside."], "*Siamo andati* is the passato prossimo with essere."],
  ["Non c'è nessuno a casa.", "There's nobody at home.", ["C'è qualcuno a casa.", "Non c'è niente a casa."], ["Somebody is at home.", "There is nothing at home."], "*Non ... nessuno* = nobody."],
  ["Che ore sono?", "What time is it?", ["Che ora è il treno?", "Quante ore sono?"], ["How many hours are there?", "What hour is the train?"], "*Che ore sono?* is the usual way to ask the time."],
  ["Posso aiutarti?", "Can I help you?", ["Puoi aiutarmi?", "Posso aiutare?"], ["Can you help me?", "I can help everyone."], "*aiutarti* = aiutare + ti (you)."],
  ["Domani partirò presto.", "Tomorrow I will leave early.", ["Ieri sono partito presto.", "Domani parto tardi."], ["Yesterday I left early.", "Tomorrow I leave late."], "*partirò* is the future of partire."],
  ["In bocca al lupo!", "Good luck!", ["Il lupo è in bocca!", "Ho un lupo in bocca."], ["The wolf is hungry!", "Watch out for the wolf!"], "*In bocca al lupo* (into the wolf's mouth) is how Italians wish good luck; the reply is *Crepi!*"],
  ["Vorrei un bicchiere d'acqua.", "I would like a glass of water.", ["Voglio un bicchiere di vino.", "Ho un bicchiere d'acqua."], ["I want a glass of wine.", "I have a glass of water."], "*Vorrei* (I would like) is the polite way to ask for something."],
];
const FACTS = {
  culture: { hint: "Think about Italy, its regions, food and history.",
    lesson: `# Italian language and culture\n\nItalian comes directly from Latin and is spoken in Italy, San Marino, Vatican City and parts of Switzerland (Ticino). Many regions also keep their own dialects.\n\nItalian culture is famous for art (the Renaissance), music (opera, and the musical terms *piano, forte, allegro*), food (pasta, pizza, espresso) and design.\n\nGreetings: *ciao* with friends, *buongiorno / buonasera* in polite situations, and *Lei* (with a capital L) as the formal "you".`,
    items: [
      ["Which language did Italian develop from?", "Latin", ["Greek", "French", "German"], "Italian is a Romance language that grew out of spoken Latin."],
      ["What is the capital of Italy?", "Rome", ["Milan", "Florence", "Venice"], "Rome (Roma) is the capital."],
      ["Where is Italian an official language besides Italy?", "Switzerland, San Marino and Vatican City", ["Spain and Portugal", "Greece", "Austria and Germany"], "Italian is official in parts of Switzerland and in San Marino and Vatican City."],
      ["What does «allegro» mean in music?", "Fast and lively", ["Very slow", "Very loud", "Silent"], "Many musical terms are Italian: allegro = cheerful / quick."],
      ["Which city is famous for its canals and gondolas?", "Venice", ["Rome", "Naples", "Turin"], "Venice (Venezia) is built on a lagoon."],
      ["When do Italians usually drink a cappuccino?", "In the morning", ["After dinner", "At midnight", "Only on Sundays"], "Cappuccino is traditionally a breakfast drink."],
      ["What is the formal 'you' in Italian?", "Lei", ["Tu", "Voi", "Io"], "Lei (capital L) is used with people you don't know well."],
      ["Which Renaissance artist painted the Mona Lisa?", "Leonardo da Vinci", ["Michelangelo", "Raphael", "Botticelli"], "Leonardo da Vinci painted it in the early 1500s."],
    ] },
  idioms: { hint: "Picture the literal meaning, then think about what it could mean.",
    lesson: `# Italian idioms\n\nItalian idioms often involve food and animals. *Non vedo l'ora* (I don't see the hour) means "I can't wait"; *essere al verde* (to be at the green) means to be broke.\n\nLearn them as complete phrases, ideally with a situation in mind.`,
    items: [
      ["What does «in bocca al lupo» mean?", "Good luck", ["Be careful of wolves", "I'm hungry", "Speak quietly"], "Literally 'into the wolf's mouth'; the reply is «Crepi!»."],
      ["What does «non vedo l'ora» mean?", "I can't wait", ["I can't see the clock", "I'm late", "I have no time"], "Literally 'I don't see the hour'."],
      ["What does «essere al verde» mean?", "To be broke", ["To be in nature", "To be jealous", "To be ill"], "Literally 'to be at the green': to have no money left."],
      ["What does «avere le mani in pasta» mean?", "To be involved in something", ["To be cooking", "To have dirty hands", "To be lazy"], "Literally 'to have your hands in the dough'."],
      ["What does «costare un occhio della testa» mean?", "To be very expensive", ["To hurt a lot", "To be ugly", "To be cheap"], "Literally 'to cost an eye from your head'."],
      ["What does «acqua in bocca!» mean?", "Keep it a secret!", ["I'm thirsty!", "Swim!", "It's raining!"], "Literally 'water in the mouth!': don't say a word."],
      ["What does «avere la testa fra le nuvole» mean?", "To be daydreaming", ["To be very tall", "To be on a plane", "To have a headache"], "Literally 'to have your head among the clouds'."],
      ["What does «prendere un granchio» mean?", "To make a mistake", ["To eat seafood", "To go fishing", "To get angry"], "Literally 'to catch a crab': to blunder."],
    ] },
};

export const LANG = {
  code: "it", tag: TAG, name: "Italian", bank: BANK,
  tips: [
    "**Pronunciation:** Italian vowels are pure and every vowel is pronounced. **c** and **g** are soft before e / i (*ciao, gelato*) and hard before a, o, u or with an h (*che, ghiaccio*).",
    "**Pronunciation:** double consonants are held longer: *nonno* vs *nono*, *pala* vs *palla*. **gli** sounds like the *lli* in *million*; **gn** like the *ny* in *canyon*.",
    "**Stress:** most words are stressed on the second-to-last syllable. A written accent marks a final stress: *città, caffè, perché*.",
  ],
  topicTip: (t) => ({
    animals: "**Grammar:** nouns ending in -o are usually masculine (*il gatto*) and -a feminine (*la mucca*). *Tigre* is feminine: *la tigre*.",
    family: "**Grammar:** with singular family members, Italian drops the article after *mio / mia*: *mio padre, mia madre* (but *la mia famiglia*).",
    colors: "**Grammar:** colours agree with the noun: *un gatto nero, una macchina nera*. Some never change: *blu, rosa, viola*.",
    greetings: "**Culture:** *ciao* means both hello and goodbye among friends. In polite situations use *buongiorno* or *buonasera* and *arrivederci*.",
    days: "**Spelling:** days and months are lowercase. All days are masculine except *la domenica*.",
    weather: "**Grammar:** many weather expressions use *fare*: *fa caldo, fa freddo, fa bel tempo*.",
  }[t] || ""),
  label: (e) => e.w, sayText: (e) => e.w,
  accept: (e) => acceptList([e.w, ...e.alts, ...(isNoun(e) ? [np(e, "def")] : [])]),
  wordNote: (e) => (isNoun(e) ? `It is ${e.g === "m" ? "masculine" : "feminine"}: **${np(e, "def")}**.` : ""),
  typeNote: "Accents are welcome but not required.",
  isNoun, gOf, art, np, artSet, gTip, genders: ["m", "f"], gName: { m: "masculine", f: "feminine" },
  genderModes: ["def", "def", "indef", "indef", "which"],
  genderHint: "Masculine: il (lo before s + consonant or z; l' before a vowel). Feminine: la (l' before a vowel). Indefinite: un / uno / una / un'.",
  genderLesson: `# Italian articles\n\nItalian articles depend on gender **and** on the first sound of the next word.\n\nMasculine: **il** libro; **lo** zaino, **lo** studente (before z, s + consonant, gn, ps); **l'**albero (before a vowel)\nFeminine: **la** casa; **l'**amica (before a vowel)\n\nIndefinite: **un** libro, **un** albero; **uno** zaino; **una** casa; **un'**amica\n\nMost nouns in -o are masculine and in -a feminine; nouns in -e can be either (il pane, la carne). A few surprises: *la mano*, *la tigre*.`,
  num: (n) => ({ w: numWord(n), say: numWord(n) }), numAccept: (n) => acceptList([numWord(n)]),
  numHint: (n) => (n < 20 ? "0 to 19 each have their own word." : "Tens + ones in one word: venti + due = ventidue. Before uno and otto the tens lose their last vowel: ventuno, ventotto."),
  numExplain: (n) => (n > 20 && n < 100 && (n % 10 === 1 || n % 10 === 8) ? "The tens word drops its final vowel before uno / otto." : n > 20 && n < 100 && n % 10 === 3 ? "At the end of a compound, tre gets an accent: tré." : ""),
  numLesson: (max) => `# Numbers in Italian${max ? ` (to ${max})` : ""}\n\n0 zero, 1 uno, 2 due, 3 tre, 4 quattro, 5 cinque, 6 sei, 7 sette, 8 otto, 9 nove, 10 dieci\n11 undici, 12 dodici, 13 tredici, 14 quattordici, 15 quindici, 16 sedici, 17 diciassette, 18 diciotto, 19 diciannove\n\n${max > 20 ? "Tens: 20 venti, 30 trenta, 40 quaranta, 50 cinquanta, 60 sessanta, 70 settanta, 80 ottanta, 90 novanta, 100 cento.\n\nJoin tens and ones into one word: *ventidue, trentacinque*. Before **uno** and **otto** the tens drop their final vowel: *ventuno, trentotto*. A final **tre** takes an accent: *ventitré*.\n\n" : ""}Practise by counting objects around you out loud.`,
  verbs: VERBS, VERB, PRON, conj, participle, isRegular: (v, tense) => !v.irr && !(tense === "pp" && v.pp) && !(tense === "futuro" && v.fut),
  TENSES: { present: "present", pp: "passato prossimo", futuro: "future" },
  verbPool(set, tense, level) {
    let vs = VERBS.filter((v) => {
      if (set === "are") return !v.irr && clsOf(v) === "are";
      if (set === "ereire") return !v.irr && clsOf(v) !== "are";
      if (set === "irr") return v.irr;
      if (set === "mix") return level >= 4 || !v.irr;
      return true;
    });
    if (level <= 2) vs = vs.slice(0, level === 1 ? 8 : 16);
    return vs;
  },
  personPool: () => [0, 1, 2, 3, 4, 5],
  pronoun: (r, p) => (p === 2 ? r.pick(["lui", "lei"]) : PRON[p]),
  conjPrompt: (v, tense, pron) => `Conjugate **${v.inf}** (*${v.en}*) in the **${{ present: "present", pp: "passato prossimo", futuro: "future" }[tense]}**:\n\n**${pron}** [[blank]]`,
  conjAccept: (v, tense, p, pron) => acceptList(conjForms(v, tense, p, pron).flatMap((f) => [f, `${pron} ${f}`])),
  conjTypeNote: "Accents are welcome but not required.",
  conjSteps(v, tense, p, pron) {
    const f = conj(v, tense, p, pron), out = [];
    if (tense === "present") {
      if (v.full) out.push(`**${v.inf}** is irregular: ${v.full.map((x, q) => `${PRON[q].split(" ")[0]} ${x}`).join(", ")}.`);
      else out.push(`**${v.inf}** is a regular -${clsOf(v)} verb${v.isc ? " of the -isc- type" : ""}. Stem **${stemOf(v)}-** + ending **-${(v.isc ? END.isc : END[clsOf(v)])[p]}**${f !== stemOf(v) + (v.isc ? END.isc : END[clsOf(v)])[p] ? " (with a spelling adjustment)" : ""}.`);
    } else if (tense === "futuro") out.push(`Future stem **${futStem(v)}-**${v.fut ? " (irregular)" : ""} + **-${FUT[p]}**.`);
    else {
      out.push(`**${v.inf}** takes **${v.ess ? "essere" : "avere"}**: ${pron} ${v.ess ? ESSERE[p] : AVERE[p]}.`);
      out.push(`Participle: **${participle(v)}**${v.pp ? " (irregular)" : ""}${v.ess ? `, agreeing with **${pron}**` : ""}.`);
    }
    out.push(`${pron} → **${f}** ${say(TAG, `${pron} ${f}`)}`);
    return out;
  },
  conjHint: (v, tense) => TENSE_HINT[tense],
  conjHint2: (v, tense) => (tense === "pp" ? (v.ess ? "This verb uses **essere**, so the participle agrees with the subject." : "This verb uses **avere**.") : v.full ? "This verb is irregular." : `Stem: **${stemOf(v)}-**.`),
  conjDistract(v, tense, p, pron) {
    const out = [0, 1, 2, 3, 4, 5].filter((q) => q !== p).map((q) => conj(v, tense, q, PRON[q].split(" ")[0]));
    if (tense === "pp") out.push(`${v.ess ? AVERE[p] : ESSERE[p]} ${participle(v)}`);
    else out.push(conj(v, tense === "present" ? "futuro" : "present", p, pron));
    return out;
  },
  conjLesson: (p) => TENSE_LESSON[p.tense === "present" ? (p.set === "are" ? "present" : p.set === "irr" ? "irr" : "ereire") : p.tense],
  adjs: ADJS, adjNouns: ADJ_NOUNS, agree, adjForms, adjSentence, agreeWhy,
  adjHint: "-o adjectives: -o, -a, -i, -e. -e adjectives: -e (singular), -i (plural).",
  adjLesson: `# Adjective agreement\n\nItalian adjectives agree with the noun and usually come after it.\n\nAdjectives in **-o** have four forms: *alto, alta, alti, alte*.\nAdjectives in **-e** have two: *felice* (singular), *felici* (plural).\n\n*Il ragazzo è alto. La ragazza è alta. I ragazzi sono alti. Le ragazze sono alte.*\n\nSpelling: adjectives in -co / -go may add h in the plural (*bianco → bianchi, lungo → lunghi*), but some don't (*simpatico → simpatici*). A few never change: *blu, rosa, viola*.`,
  timePhrase, timeSteps, timeHint: "È l'una (1:00); Sono le + number. e un quarto = :15, e mezza = :30, meno un quarto = :45.",
  timeLesson: `# Telling time in Italian\n\nAsk *Che ore sono?* and answer: **È l'una** (1:00) or **Sono le** + number (*Sono le tre*).\n\nAdd minutes with **e**: *Sono le tre e dieci* (3:10). Quarter past: **e un quarto**; half past: **e mezza**.\nAfter half past, use the next hour and **meno**: *Sono le quattro meno venti* (3:40).\n\nNoon and midnight: *mezzogiorno, mezzanotte*. Timetables use the 24-hour clock: *alle quindici* (3 p.m.).`,
  sentences: SENTENCES, readings: READINGS, trans: TRANS, facts: FACTS,
  tokens: (t) => t.split(" "),
  orderTip: "Italian order is usually subject + verb + object; the subject pronoun is often left out. Adjectives normally follow the noun; non goes before the verb.",
  orderLesson: `# Building Italian sentences\n\nThe basic order is **subject + verb + object**, but the subject pronoun is usually dropped: *(Io) Ho un cane.*\n\nAdjectives normally follow the noun: *una casa grande*. To make a sentence negative, put **non** before the verb: *Non mangio la carne.*\n\nQuestions often keep the same order and just rise in intonation: *Parli italiano?* With a question word, the verb follows it: *Dove abita la tua famiglia?*`,
  readingLesson: `# Reading in Italian\n\nRead the questions first, then scan for the answer. Italian has many cognates with English: *stazione, treno, famiglia, importante*.\n\nVerb endings tell you who is speaking: *-o* is usually "I", *-iamo* "we". Times and prices are often key details: *alle nove e venti, tre euro e cinquanta*.`,
  translateLesson: `# Translating sentences\n\nItalian often uses structures that differ from English:\n\n*Ho fame / sete / freddo* = I'm hungry / thirsty / cold (I have hunger...).\n*Studio l'italiano da due anni* = I have been studying Italian for two years.\n*Mi piace / mi piacciono* = I like (literally: it pleases me / they please me).\n\nCheck the tense, the subject shown by the verb ending, and whether the sentence is literal or an idiom.`,
};

const S = (id, name, grade, topic, gen, params, extra = {}) => ({ id: "lang-it-" + id, name, grade, category: "italian", topic, gen, params: { lang: "it", ...params }, ...extra });
export const SKILLS = [
  S("pk-colors", "Colours in Italian", "prek", "First words", "lang.picture", { topics: ["colors"] }, { keywords: ["colori"] }),
  S("pk-animals", "Animals in Italian", "prek", "First words", "lang.picture", { topics: ["animals"] }, { keywords: ["animali"] }),
  S("k-numbers", "Count to 10 in Italian", "k", "Numbers", "lang.numbers", { max: 10, pic: true }),
  S("k-family", "Family words in Italian", "k", "First words", "lang.picture", { topics: ["family"] }),
  S("k-greetings", "Hello and goodbye in Italian", "k", "Greetings", "lang.vocab", { topics: ["greetings"] }, { keywords: ["ciao", "grazie"] }),
  S("g1-food", "Food in Italian", "1", "Food", "lang.picture", { topics: ["food"] }),
  S("g1-classroom", "Classroom objects in Italian", "1", "School", "lang.picture", { topics: ["classroom"] }),
  S("g2-body-clothes", "Body and clothes in Italian", "2", "Everyday words", "lang.picture", { topics: ["body", "clothes"] }),
  S("g2-days-months", "Days and months in Italian", "2", "Calendar", "lang.vocab", { topics: ["days", "months"] }),
  S("g3-articles", "il, lo, la, l'? Italian articles", "3", "Grammar basics", "lang.gender", { topics: ["animals", "classroom", "food", "family", "clothes", "house", "body"] }),
  S("g3-numbers100", "Numbers to 100 in Italian", "3", "Numbers", "lang.numbers", { max: 100 }),
  S("g4-home-town", "Home, town and transport in Italian", "4", "Vocabulary", "lang.vocab", { topics: ["house", "places", "transport"] }),
  S("g4-match", "Match Italian words to meanings", "4", "Vocabulary review", "lang.match", { topics: ["animals", "food", "colors", "nature", "weather"] }),
  S("g5-sentences", "Build Italian sentences", "5", "Sentences", "lang.order", { set: "basic" }),
  S("g6-present-are", "Present tense: -are verbs", "6", "Present tense", "lang.conj", { tense: "present", set: "are" }),
  S("g6-adjectives", "Adjective agreement", "6", "Adjectives", "lang.adj", {}),
  S("g7-present-ereire", "Present tense: -ere and -ire verbs", "7", "Present tense", "lang.conj", { tense: "present", set: "ereire" }),
  S("g7-present-irr", "Present tense: irregular verbs", "7", "Present tense", "lang.conj", { tense: "present", set: "irr" }),
  S("g8-time", "Telling time in Italian", "8", "Time", "lang.time", {}),
  S("g9-passato", "Passato prossimo", "9", "Past tense", "lang.conj", { tense: "pp", set: "mix" }),
  S("g10-futuro", "Futuro semplice", "10", "Future", "lang.conj", { tense: "futuro", set: "mix" }),
  S("g10-dialogues", "Read Italian dialogues", "10", "Reading", "lang.reading", { set: "dialogue" }),
  S("g11-culture", "Italian language and culture", "11", "Culture", "lang.facts", { bank: "culture" }),
  S("g12-translate", "Translate Italian sentences", "12", "Translation", "lang.translate", {}),
  S("c-idioms", "Italian idioms", "college", "Idioms", "lang.facts", { bank: "idioms" }),
];
