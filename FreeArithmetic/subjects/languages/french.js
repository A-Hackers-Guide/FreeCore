// FreeArithmetic Languages: French (fr-FR).
import { parseBank, acceptList, say, cap } from "./common.js";

const TAG = "fr-FR";
const BANK = parseBank(`
red=rouge
blue=bleu
green=vert
yellow=jaune
black=noir
white=blanc
orange=orange
purple=violet
brown=marron
pink=rose
gray=gris
dog=chien/m
cat=chat/m
bird=oiseau/m
fish=poisson/m
horse=cheval/m
cow=vache/f
pig=cochon/m
duck=canard/m
rabbit=lapin/m
mouse=souris/f
lion=lion/m
elephant=éléphant/m
bear=ours/m
frog=grenouille/f
monkey=singe/m
snake=serpent/m
sheep=mouton/m
chicken=poule/f
tiger=tigre/m
turtle=tortue/f
mother=mère/f
father=père/m
brother=frère/m
sister=sœur/f
grandmother=grand-mère/f/grands-mères
grandfather=grand-père/m/grands-pères
baby=bébé/m
family=famille/f
son=fils/m
daughter=fille/f
uncle=oncle/m
aunt=tante/f
eye=œil/m/yeux
ear=oreille/f
nose=nez/m
mouth=bouche/f
hand=main/f
foot=pied/m
arm=bras/m
leg=jambe/f
tooth=dent/f
head=tête/f
hair=cheveux/mp
face=visage/m
hello=salut
goodbye=au revoir
goodmorning=bonjour
goodafternoon=bon après-midi
goodnight=bonne nuit
please=s'il vous plaît|s'il te plaît
thanks=merci
welcome=de rien
yes=oui
no=non
excuse=excusez-moi|pardon
seeyou=à plus tard|à tout à l'heure
howareyou=Comment ça va ?|Ça va ?
myname=je m'appelle
nicetomeet=enchanté|enchantée
book=livre/m
pencil=crayon/m
pen=stylo/m
notebook=cahier/m
chair=chaise/f
door=porte/f
paper=papier/m
backpack=sac à dos/m/sacs à dos
ruler=règle/f
computer=ordinateur/m
school=école/f
table=table/f
window=fenêtre/f
apple=pomme/f
banana=banane/f
bread=pain/m
milk=lait/m
water=eau/f/eaux
egg=œuf/m
cheese=fromage/m
orange_f=orange/f
strawberry=fraise/f
grape=raisin/m
tomato=tomate/f
carrot=carotte/f
potato=pomme de terre/f/pommes de terre
meat=viande/f
rice=riz/m
soup=soupe/f
cake=gâteau/m
icecream=glace/f
juice=jus/m
coffee=café/m
monday=lundi
tuesday=mardi
wednesday=mercredi
thursday=jeudi
friday=vendredi
saturday=samedi
sunday=dimanche
january=janvier
february=février
march=mars
april=avril
may=mai
june=juin
july=juillet
august=août
september=septembre
october=octobre
november=novembre
december=décembre
hot=il fait chaud
cold=il fait froid
sunny=il fait beau|il y a du soleil
raining=il pleut
snowing=il neige
windy=il y a du vent|il fait du vent
cloudy=il y a des nuages|le ciel est nuageux
shirt=chemise/f
pants=pantalon/m
dress=robe/f
shoe=chaussure/f
sock=chaussette/f
hat=chapeau/m
coat=manteau/m
scarf=écharpe/f
glove=gant/m
skirt=jupe/f
house=maison/f
bed=lit/m
kitchen=cuisine/f
bedroom=chambre/f
bathroom=salle de bains/f/salles de bains
garden=jardin/m
livingroom=salon/m
room=pièce/f
city=ville/f
beach=plage/f
hospital=hôpital/m
park=parc/m
store=magasin/m
restaurant=restaurant/m
library=bibliothèque/f
street=rue/f
airport=aéroport/m
sun=soleil/m
moon=lune/f
star=étoile/f
tree=arbre/m
flower=fleur/f
sea=mer/f
mountain=montagne/f
river=rivière/f
sky=ciel/m/cieux
car=voiture/f
bus=bus/m
train=train/m
plane=avion/m
bicycle=vélo/m
boat=bateau/m
boy=garçon/m
girl=fille/f
man=homme/m
woman=femme/f
eat=manger
drink=boire
speak=parler
sleep=dormir
run=courir
read=lire
write=écrire
play=jouer
sing=chanter
dance=danser
live=habiter|vivre
swim=nager
today=aujourd'hui
tomorrow=demain
yesterday=hier
now=maintenant
always=toujours
never=jamais
week=semaine/f
year=année|an/f
what=quoi
who=qui
where=où
when=quand
why=pourquoi
how=comment
howmany=combien
`, "eu");

/* ------------------------------------------------------------ nouns */
const isNoun = (e) => /^(m|f|mp|fp)$/.test(e.g);
const isPluralOnly = (e) => e.g === "mp" || e.g === "fp";
const gOf = (e) => e.g.charAt(0);
const vowelStart = (w) => /^[aeiouyàâéèêëîïôœûh]/i.test(w);
function pluralWord(w) {
  if (/[sxz]$/.test(w)) return w;
  if (/(au|eau|eu)$/.test(w) && !/^(bleu|pneu)$/.test(w)) return w + "x";
  if (/al$/.test(w) && !/^(bal|festival|carnaval|chacal)$/.test(w)) return w.slice(0, -2) + "aux";
  return w + "s";
}
const pluralOf = (e) => (isPluralOnly(e) ? e.w : e.pl || pluralWord(e.w));
function art(e, mode) {
  const g = gOf(e), pl = isPluralOnly(e) || mode === "defpl";
  if (mode === "indef") return pl ? "des" : g === "m" ? "un" : "une";
  if (pl) return "les";
  return vowelStart(e.w) ? "l'" : g === "m" ? "le" : "la";
}
const np = (e, mode) => { const a = art(e, mode), w = mode === "defpl" ? pluralOf(e) : e.w; return a === "l'" ? "l'" + w : `${a} ${w}`; };
function artSet(e, mode, level) {
  if (mode === "indef") return isPluralOnly(e) || level >= 4 ? ["un", "une", "des"] : ["un", "une"];
  if (mode === "defpl") return ["les", "le", "la", "l'"];
  return isPluralOnly(e) || level >= 2 ? ["le", "la", "l'", "les"] : ["le", "la", "l'"];
}
const PEOPLE = new Set(["mother", "father", "brother", "sister", "grandmother", "grandfather", "son", "daughter", "uncle", "aunt", "boy", "girl", "man", "woman"]);
function gTip(e) {
  const w = e.w, g = gOf(e);
  if (vowelStart(w) && !isPluralOnly(e)) return `**${w}** starts with a vowel sound, so *le / la* shorten to **l'**. You cannot hear the gender, so learn it with *un / une*: **${g === "m" ? "un" : "une"} ${w}**.`;
  if (PEOPLE.has(e.id)) return "For people, the grammatical gender usually matches the person.";
  if (/(tion|sion|té|ette|ence|ance)$/.test(w)) return "Nouns ending in **-tion, -té, -ette, -ence** are usually feminine.";
  if (/(age|ment|eau|isme|al)$/.test(w)) return "Nouns ending in **-age, -ment, -eau** are usually masculine.";
  if (/e$/.test(w) && g === "f") return "Many (but not all) nouns ending in **-e** are feminine.";
  if (/e$/.test(w) && g === "m") return "This one ends in -e but is masculine: a good example of why genders must be learned word by word.";
  if (!/e$/.test(w) && g === "m") return "Nouns ending in a consonant are often masculine.";
  return "French genders often have to be memorised: always learn a noun together with *le* or *la*.";
}
function pluralWhy(e) {
  const w = e.w, pl = pluralOf(e);
  if (e.pl) return `**${w}** has a special plural: **${pl}**.`;
  if (/[sxz]$/.test(w)) return `**${w}** already ends in -s, -x or -z, so it does not change.`;
  if (/(au|eau|eu)$/.test(w)) return `Nouns ending in **-au, -eau, -eu** add **-x**.`;
  if (/al$/.test(w)) return `Nouns ending in **-al** change to **-aux**.`;
  return `Most nouns simply add a silent **-s**.`;
}
const pluralWrong = (e) => [e.w + "s", e.w + "x", e.w, e.w.replace(/l$/, "ux"), e.w + "es", e.w.replace(/al$/, "als")];

/* ---------------------------------------------------------- numbers */
const U = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
const TN = { 2: "vingt", 3: "trente", 4: "quarante", 5: "cinquante", 6: "soixante" };
function numWord(n) {
  if (n < 20) return U[n];
  if (n < 70) { const t = Math.floor(n / 10), u = n % 10; return u === 0 ? TN[t] : u === 1 ? TN[t] + " et un" : TN[t] + "-" + U[u]; }
  if (n < 80) return n === 71 ? "soixante et onze" : "soixante-" + U[n - 60];
  if (n === 80) return "quatre-vingts";
  if (n < 100) return "quatre-vingt-" + U[n - 80];
  if (n === 100) return "cent";
  if (n < 200) return "cent " + numWord(n - 100);
  if (n < 1000) { const h = Math.floor(n / 100), r = n % 100; return r ? U[h] + " cent " + numWord(r) : U[h] + " cents"; }
  if (n === 1000) return "mille";
  return String(n);
}
const numReform = (n) => numWord(n).replace(/ /g, "-");

/* ------------------------------------------------------------ verbs */
const PRON = ["je", "tu", "il / elle / on", "nous", "vous", "ils / elles"];
const RPRON = ["me", "te", "se", "nous", "vous", "se"];
const END = { er: ["e", "es", "e", "ons", "ez", "ent"], ir: ["is", "is", "it", "issons", "issez", "issent"], re: ["s", "s", "", "ons", "ez", "ent"] };
const IMP = ["ais", "ais", "ait", "ions", "iez", "aient"], FUTE = ["ai", "as", "a", "ons", "ez", "ont"], SUBJ = ["e", "es", "e", "ions", "iez", "ent"];
const TENSES = { present: "présent", pc: "passé composé", imparfait: "imparfait", futur: "futur simple", conditionnel: "conditionnel", subjonctif: "subjonctif présent" };
const V = (inf, en, x = {}) => ({ inf, en, ...x });
const P = (s) => s.split(" ");
const VERBS = [
  ...[["parler", "to speak"], ["aimer", "to like / to love"], ["habiter", "to live"], ["jouer", "to play"], ["regarder", "to watch"], ["écouter", "to listen to"],
    ["chanter", "to sing"], ["danser", "to dance"], ["travailler", "to work"], ["étudier", "to study"], ["donner", "to give"], ["trouver", "to find"],
    ["penser", "to think"], ["marcher", "to walk"], ["manger", "to eat"], ["nager", "to swim"], ["voyager", "to travel"], ["commencer", "to begin"],
    ["oublier", "to forget"], ["préparer", "to prepare"], ["visiter", "to visit (a place)"], ["fermer", "to close"], ["demander", "to ask"], ["chercher", "to look for"],
    ["porter", "to wear / to carry"], ["inviter", "to invite"]].map(([i, e]) => V(i, e)),
  ...[["arriver", "to arrive"], ["entrer", "to enter"], ["rester", "to stay"], ["tomber", "to fall"], ["monter", "to go up"], ["retourner", "to go back"]].map(([i, e]) => V(i, e, { etre: 1 })),
  ...[["finir", "to finish"], ["choisir", "to choose"], ["réussir", "to succeed"], ["grandir", "to grow up"], ["remplir", "to fill"], ["obéir", "to obey"],
    ["réfléchir", "to think / to reflect"], ["rougir", "to blush"], ["punir", "to punish"], ["bâtir", "to build"]].map(([i, e]) => V(i, e)),
  ...[["vendre", "to sell"], ["attendre", "to wait for"], ["répondre", "to answer"], ["entendre", "to hear"], ["perdre", "to lose"], ["rendre", "to give back"]].map(([i, e]) => V(i, e)),
  V("descendre", "to go down", { etre: 1 }),
  V("être", "to be", { irr: 1, pres: P("suis es est sommes êtes sont"), pp: "été", fut: "ser", subj: P("sois sois soit soyons soyez soient"), imp: "ét" }),
  V("avoir", "to have", { irr: 1, pres: P("ai as a avons avez ont"), pp: "eu", fut: "aur", subj: P("aie aies ait ayons ayez aient") }),
  V("aller", "to go", { irr: 1, etre: 1, pres: P("vais vas va allons allez vont"), pp: "allé", fut: "ir", sboot: "aill" }),
  V("faire", "to do / to make", { irr: 1, pres: P("fais fais fait faisons faites font"), pp: "fait", fut: "fer", sall: "fass" }),
  V("pouvoir", "to be able to", { irr: 1, pres: P("peux peux peut pouvons pouvez peuvent"), pp: "pu", fut: "pourr", sall: "puiss" }),
  V("vouloir", "to want", { irr: 1, pres: P("veux veux veut voulons voulez veulent"), pp: "voulu", fut: "voudr", sboot: "veuill" }),
  V("venir", "to come", { irr: 1, etre: 1, pres: P("viens viens vient venons venez viennent"), pp: "venu", fut: "viendr" }),
  V("prendre", "to take", { irr: 1, pres: P("prends prends prend prenons prenez prennent"), pp: "pris" }),
  V("savoir", "to know (facts)", { irr: 1, pres: P("sais sais sait savons savez savent"), pp: "su", fut: "saur", sall: "sach" }),
  V("devoir", "to have to", { irr: 1, pres: P("dois dois doit devons devez doivent"), pp: "dû", fut: "devr" }),
  V("dire", "to say", { irr: 1, pres: P("dis dis dit disons dites disent"), pp: "dit" }),
  V("voir", "to see", { irr: 1, pres: P("vois vois voit voyons voyez voient"), pp: "vu", fut: "verr" }),
  V("mettre", "to put", { irr: 1, pres: P("mets mets met mettons mettez mettent"), pp: "mis" }),
  V("lire", "to read", { irr: 1, pres: P("lis lis lit lisons lisez lisent"), pp: "lu" }),
  V("écrire", "to write", { irr: 1, pres: P("écris écris écrit écrivons écrivez écrivent"), pp: "écrit" }),
  V("boire", "to drink", { irr: 1, pres: P("bois bois boit buvons buvez boivent"), pp: "bu" }),
  V("partir", "to leave", { irr: 1, etre: 1, pres: P("pars pars part partons partez partent"), pp: "parti" }),
  V("sortir", "to go out", { irr: 1, etre: 1, pres: P("sors sors sort sortons sortez sortent"), pp: "sorti" }),
  V("dormir", "to sleep", { irr: 1, pres: P("dors dors dort dormons dormez dorment"), pp: "dormi" }),
  ...[["se laver", "to wash (oneself)"], ["se coucher", "to go to bed"], ["se réveiller", "to wake up"], ["se brosser", "to brush (one's teeth / hair)"],
    ["se dépêcher", "to hurry"], ["s'habiller", "to get dressed"], ["se reposer", "to rest"], ["s'amuser", "to have fun"], ["se coiffer", "to do one's hair"]].map(([i, e]) => V(i, e, { refl: 1 })),
];
const VERB = Object.fromEntries(VERBS.map((v) => [v.inf, v]));
const baseOf = (v) => (v.refl ? v.inf.replace(/^se /, "").replace(/^s'/, "") : v.inf);
const clsOf = (v) => baseOf(v).slice(-2);
const stemOf = (v) => baseOf(v).slice(0, -2);
function present(v, p) {
  if (v.pres) return v.pres[p];
  const b = baseOf(v), cls = clsOf(v), st = stemOf(v);
  if (p === 3 && /ger$/.test(b)) return st + "eons";
  if (p === 3 && /cer$/.test(b)) return st.slice(0, -1) + "çons";
  return st + END[cls][p];
}
function imparfait(v, p) {
  const b = baseOf(v);
  if (v.imp) return v.imp + IMP[p];
  if (!v.pres && /ger$/.test(b)) return stemOf(v) + (p === 3 || p === 4 ? "" : "e") + IMP[p];
  if (!v.pres && /cer$/.test(b)) return (p === 3 || p === 4 ? stemOf(v) : stemOf(v).slice(0, -1) + "ç") + IMP[p];
  return present(v, 3).slice(0, -3) + IMP[p];
}
const futStem = (v) => v.fut || (/re$/.test(baseOf(v)) ? baseOf(v).slice(0, -1) : baseOf(v));
function subjonctif(v, p) {
  if (v.subj) return v.subj[p];
  if (v.sall) return v.sall + SUBJ[p];
  if (p === 3 || p === 4) return imparfait(v, p);
  if (v.sboot) return v.sboot + SUBJ[p];
  return present(v, 5).slice(0, -3) + SUBJ[p];
}
const participle = (v) => v.pp || (clsOf(v) === "er" ? stemOf(v) + "é" : clsOf(v) === "ir" ? stemOf(v) + "i" : stemOf(v) + "u");
const AVOIR = P("ai as a avons avez ont"), ETRE = P("suis es est sommes êtes sont");
// agreement endings for être verbs, by the pronoun actually shown
const AGREE = { je: [""], tu: [""], il: [""], elle: ["e"], on: [""], nous: ["s"], vous: ["s"], ils: ["s"], elles: ["es"] };
const AGREE_OK = { je: ["", "e"], tu: ["", "e"], il: [""], elle: ["e"], on: ["", "s", "es", "e"], nous: ["s", "es"], vous: ["s", "es", "", "e"], ils: ["s"], elles: ["es"] };
function bare(v, tense, p, pron) {
  switch (tense) {
    case "present": return present(v, p);
    case "imparfait": return imparfait(v, p);
    case "futur": return futStem(v) + FUTE[p];
    case "conditionnel": return futStem(v) + IMP[p];
    case "subjonctif": return subjonctif(v, p);
    case "pc": return v.etre ? `${ETRE[p]} ${participle(v)}${AGREE[pron || PRON[p].split(" ")[0]][0]}` : `${AVOIR[p]} ${participle(v)}`;
  }
  throw new Error("tense " + tense);
}
const reflPron = (p, form) => (p === 3 || p === 4 ? RPRON[p] + " " : /^[aeiouyéèêh]/.test(form) ? RPRON[p].charAt(0) + "'" : RPRON[p] + " ");
const conj = (v, tense, p, pron) => { const f = bare(v, tense, p, pron); return v.refl ? reflPron(p, f) + f : f; };
const withPron = (pron, form) => (pron === "je" && /^[aeiouyéèêh]/.test(form) ? "j'" + form : `${pron} ${form}`);
const queForm = (pron, form) => (/^[aeiou]/.test(pron) ? `qu'${pron} ${form}` : `que ${withPron(pron, form)}`);
function conjForms(v, tense, p, pron) {
  if (tense === "pc" && v.etre) return AGREE_OK[pron].map((s) => `${ETRE[p]} ${participle(v)}${s}`);
  return [conj(v, tense, p, pron)];
}

/* ------------------------------------------------------- adjectives */
const A = (base, en, kind, forms) => ({ base, en, kind, forms });
const ADJS = [
  A("grand", "big / tall", "any"), A("petit", "small", "any"), A("noir", "black", "thing"), A("vert", "green", "thing"), A("bleu", "blue", "thing"),
  A("rouge", "red", "thing"), A("content", "happy", "being"), A("triste", "sad", "being"), A("fatigué", "tired", "being"), A("intelligent", "intelligent", "being"),
  A("amusant", "funny", "being"), A("joli", "pretty", "any"), A("blanc", "white", "thing", ["blanc", "blanche", "blancs", "blanches"]),
  A("nouveau", "new", "thing", ["nouveau", "nouvelle", "nouveaux", "nouvelles"]), A("vieux", "old", "any", ["vieux", "vieille", "vieux", "vieilles"]),
  A("beau", "beautiful", "any", ["beau", "belle", "beaux", "belles"]), A("heureux", "happy", "being"), A("sportif", "sporty", "being"), A("gentil", "kind", "being", ["gentil", "gentille", "gentils", "gentilles"]),
  A("sérieux", "serious", "being"), A("long", "long", "thing", ["long", "longue", "longs", "longues"]), A("gris", "gray", "thing"), A("cher", "expensive", "thing"),
  A("intéressant", "interesting", "thing"), A("facile", "easy", "thing"), A("italien", "Italian", "being"), A("canadien", "Canadian", "being"), A("actif", "active", "being"),
];
function agree(adj, g, pl) {
  if (adj.forms) return adj.forms[(g === "f" ? 1 : 0) + (pl ? 2 : 0)];
  const b = adj.base;
  let f;
  if (/e$/.test(b)) f = b;
  else if (/x$/.test(b)) f = b.slice(0, -1) + "se";
  else if (/f$/.test(b)) f = b.slice(0, -1) + "ve";
  else if (/(en|on|el)$/.test(b)) f = b + b.slice(-1) + "e";
  else if (/er$/.test(b)) f = b.slice(0, -2) + "ère";
  else f = b + "e";
  if (g === "f") return pl ? f + "s" : f;
  return pl ? (/[sx]$/.test(b) ? b : b + "s") : b;
}
const adjForms = (adj) => [...new Set([agree(adj, "m", false), agree(adj, "f", false), agree(adj, "m", true), agree(adj, "f", true)])];
const AN = (w, pl, g, en, kind) => ({ w, pl, g, en, kind });
const ADJ_NOUNS = [
  AN("livre", "livres", "m", "book", "thing"), AN("maison", "maisons", "f", "house", "thing"), AN("voiture", "voitures", "f", "car", "thing"),
  AN("chemise", "chemises", "f", "shirt", "thing"), AN("robe", "robes", "f", "dress", "thing"), AN("stylo", "stylos", "m", "pen", "thing"),
  AN("table", "tables", "f", "table", "thing"), AN("jardin", "jardins", "m", "garden", "thing"), AN("ville", "villes", "f", "town", "thing"),
  AN("gâteau", "gâteaux", "m", "cake", "thing"), AN("garçon", "garçons", "m", "boy", "being"), AN("fille", "filles", "f", "girl", "being"),
  AN("homme", "hommes", "m", "man", "being"), AN("femme", "femmes", "f", "woman", "being"), AN("ami", "amis", "m", "friend (male)", "being"),
  AN("amie", "amies", "f", "friend (female)", "being"), AN("sœur", "sœurs", "f", "sister", "being"), AN("frère", "frères", "m", "brother", "being"),
  AN("chien", "chiens", "m", "dog", "both"), AN("chatte", "chattes", "f", "cat (female)", "both"), AN("cheval", "chevaux", "m", "horse", "both"),
];
function adjSentence(noun, adj, pl, form) {
  const a = pl ? "Les" : vowelStart(noun.w) ? "L'" : noun.g === "f" ? "La" : "Le";
  const nounS = pl ? noun.pl : noun.w;
  const pre = `${a === "L'" ? "L'" + nounS : a + " " + nounS} ${pl ? "sont" : "est"}`;
  return { pre, full: `${pre} ${form}.` };
}
function agreeWhy(adj, g, pl) {
  const f = agree(adj, g, pl), need = `${g === "f" ? "feminine" : "masculine"} ${pl ? "plural" : "singular"}`;
  if (adj.forms) return `**${adj.base}** is irregular: ${adjForms(adj).join(", ")}. We need the ${need}: **${f}**.`;
  const b = adj.base;
  if (/e$/.test(b)) return `Adjectives already ending in **-e** stay the same in the feminine; add **-s** for plural. We need the ${need}: **${f}**.`;
  if (/x$/.test(b)) return `Adjectives in **-eux** become **-euse** in the feminine and don't change in the masculine plural. We need the ${need}: **${f}**.`;
  if (/f$/.test(b)) return `Adjectives in **-f** become **-ve** in the feminine. We need the ${need}: **${f}**.`;
  if (/(en|on|el)$/.test(b)) return `Adjectives in **-en / -on / -el** double the consonant before the feminine -e. We need the ${need}: **${f}**.`;
  if (/er$/.test(b)) return `Adjectives in **-er** become **-ère** in the feminine. We need the ${need}: **${f}**.`;
  if (/s$/.test(b)) return `Add **-e** for feminine; a masculine adjective already ending in -s doesn't change in the plural. We need the ${need}: **${f}**.`;
  return `Add **-e** for feminine and **-s** for plural (feminine plural: **-es**). We need the ${need}: **${f}**.`;
}

/* ---------------------------------------------------------------- time */
const hourStr = (H) => (H === 12 ? "midi" : H === 1 ? "une heure" : `${numWord(H)} heures`);
function timePhrase(h, m) {
  const H = m > 30 ? (h % 12) + 1 : h, hs = hourStr(H);
  let s = hs;
  if (m === 15) s += " et quart";
  else if (m === 30) s += H === 12 ? " et demi" : " et demie";
  else if (m === 45) s += " moins le quart";
  else if (m > 0 && m < 30) s += " " + numWord(m);
  else if (m > 30) s += " moins " + numWord(60 - m);
  return `Il est ${s}.`;
}
function timeSteps(h, m) {
  const H = m > 30 ? (h % 12) + 1 : h, out = [];
  out.push(H === 12 ? "12 o'clock (noon) is **midi**." : H === 1 ? "1 o'clock is **une heure** (singular)." : `For ${H} o'clock say **${numWord(H)} heures**.`);
  if (m > 30) out.push(`After half past, French names the next hour and subtracts with **moins**: ${60 - m} minutes to ${H}.`);
  else if (m === 15) out.push("Quarter past is **et quart**.");
  else if (m === 30) out.push(`Half past is **et ${H === 12 ? "demi" : "demie"}**.`);
  else if (m > 0) out.push(`Just add the minutes after *heures*: ${numWord(m)}.`);
  return out;
}

/* ------------------------------------------------------------- lessons */
const TENSE_LESSON = {
  presentEr: `# Le présent: regular -er verbs\n\nAbout nine French verbs in ten end in **-er**, and almost all follow one pattern. Remove -er and add:\n\nje parle, tu parles, il / elle parle, nous parlons, vous parlez, ils / elles parlent\n\nGood news for listening: *parle, parles, parlent* all sound exactly the same. Only *nous* (-ons) and *vous* (-ez) sound different.\n\nBefore a vowel, **je** becomes **j'**: *j'aime, j'habite, j'écoute*.\n\nSpelling: verbs in -ger keep an **e** before -ons (*nous mangeons*), and verbs in -cer use **ç** (*nous commençons*) so the sound stays soft.`,
  presentIrre: `# Le présent: regular -ir and -re verbs\n\nRegular **-ir** verbs (finir) add -iss- in the plural:\nje finis, tu finis, il finit, nous finissons, vous finissez, ils finissent\n\nRegular **-re** verbs (vendre) drop -re and add:\nje vends, tu vends, il vend, nous vendons, vous vendez, ils vendent\n\nNotice that *il vend* has no ending at all: the d is silent. The singular forms of both groups sound alike, so listen to the plural to tell them apart.`,
  irr: `# Le présent: the key irregular verbs\n\nThe most frequent verbs are irregular and must be learned as tables.\n\nêtre: suis, es, est, sommes, êtes, sont\navoir: ai, as, a, avons, avez, ont\naller: vais, vas, va, allons, allez, vont\nfaire: fais, fais, fait, faisons, faites, font\n\nMany others follow a "two-stem" pattern: one stem for je / tu / il / ils and another for nous / vous: *je veux / nous voulons*, *je peux / nous pouvons*, *je viens / nous venons / ils viennent*.\n\nOnly three verbs end in **-tes** with vous: *vous êtes, vous faites, vous dites*.`,
  refl: `# Pronominal (reflexive) verbs\n\nVerbs like *se laver* (to wash oneself) need a pronoun that matches the subject:\n\nje **me** lave, tu **te** laves, il **se** lave, nous **nous** lavons, vous **vous** lavez, ils **se** lavent\n\nBefore a vowel, me / te / se become **m' / t' / s'**: *je m'habille, il s'amuse*.\n\nDaily routine verbs are often pronominal: se réveiller, se lever, s'habiller, se brosser les dents, se coucher. In the negative the pronoun stays next to the verb: *Je ne me couche pas.*`,
  pcAvoir: `# Le passé composé with avoir\n\nThe passé composé tells about completed actions: *J'ai mangé une pomme* (I ate / have eaten an apple). It has two parts: the present of **avoir** + a **past participle**.\n\nParticiples: -er → **-é** (parlé), -ir → **-i** (fini), -re → **-u** (vendu).\n\nj'ai parlé, tu as parlé, il a parlé, nous avons parlé, vous avez parlé, ils ont parlé\n\nCommon irregular participles: être → été, avoir → eu, faire → fait, prendre → pris, mettre → mis, dire → dit, écrire → écrit, voir → vu, lire → lu, boire → bu, pouvoir → pu, vouloir → voulu, devoir → dû, savoir → su.`,
  pcEtre: `# Le passé composé with être\n\nAbout fifteen verbs of movement and change of state use **être** instead of avoir: aller, venir, arriver, partir, entrer, sortir, monter, descendre, rester, tomber, retourner, naître, mourir (and their compounds like devenir, rentrer).\n\nWith être, the participle **agrees** with the subject like an adjective:\n\nil est allé, elle est allée, ils sont allés, elles sont allées\n\nFor *je, tu, nous, vous*, the ending depends on who is speaking: a girl writes *je suis allée*. A mixed group uses the masculine: *nous sommes allés*.\n\nMemory trick: picture a house where someone arrives, goes up the stairs, comes down, goes out and falls: those are the être verbs.`,
  imparfait: `# L'imparfait\n\nThe imparfait describes the past as a background: what was happening, habits, descriptions, age, weather.\n\nTake the **nous** form of the present, remove -ons, and add: -ais, -ais, -ait, -ions, -iez, -aient.\n\nnous parlons → je parlais; nous finissons → je finissais; nous faisons → je faisais\n\nThe only irregular stem is **être** → ét-: j'étais, nous étions.\n\nSpelling: -ger verbs keep the e before a / o (je mangeais) but not before i (nous mangions); -cer verbs use ç before a (je commençais).`,
  futur: `# Le futur simple\n\nThe future adds the endings **-ai, -as, -a, -ons, -ez, -ont** to the infinitive (for -re verbs, drop the final e first).\n\nparler → je parlerai, finir → tu finiras, vendre → il vendra\n\nIrregular stems (the endings never change): être → **ser-**, avoir → **aur-**, aller → **ir-**, faire → **fer-**, pouvoir → **pourr-**, vouloir → **voudr-**, venir → **viendr-**, savoir → **saur-**, devoir → **devr-**, voir → **verr-**.\n\nEvery future stem ends in **r**, a handy check. For near plans, French also uses *aller* + infinitive: *Je vais manger.*`,
  conditionnel: `# Le conditionnel\n\nThe conditional means "would": *Je voudrais un café* (I would like a coffee). It combines the **future stem** with the **imparfait endings**:\n\n-ais, -ais, -ait, -ions, -iez, -aient → je parlerais, nous finirions, ils seraient\n\nSo irregular futures give irregular conditionals: j'aurais, je ferais, je pourrais, je viendrais.\n\nUse it for polite requests, wishes, advice (*Tu devrais dormir*) and the result of a hypothesis: *Si j'avais le temps, je lirais plus.*`,
  subjonctif: `# Le subjonctif présent\n\nThe subjunctive follows expressions of necessity, wish, emotion and doubt + **que**: *Il faut que tu viennes.*\n\nFor je, tu, il and ils: take the **ils** form of the present, remove -ent, add **-e, -es, -e, -ent**.\nFor nous and vous: use the same forms as the imparfait (-ions, -iez).\n\nils parlent → que je parle; ils finissent → que je finisse; ils prennent → que je prenne / que nous prenions\n\nFully irregular: être (sois, soyons), avoir (aie, ayons), aller (aille, allions), faire (fasse), pouvoir (puisse), savoir (sache), vouloir (veuille, voulions).`,
};
const TENSE_HINT = {
  present: "Present endings: -er: -e, -es, -e, -ons, -ez, -ent; -ir: -is, -is, -it, -issons, -issez, -issent; -re: -s, -s, -, -ons, -ez, -ent.",
  pc: "Passé composé = present of avoir (or être) + past participle (-é, -i, -u, or irregular).",
  imparfait: "Imparfait = nous-stem (nous form minus -ons) + -ais, -ais, -ait, -ions, -iez, -aient.",
  futur: "Futur = infinitive (drop -e of -re verbs) or irregular stem + -ai, -as, -a, -ons, -ez, -ont.",
  conditionnel: "Conditionnel = future stem + -ais, -ais, -ait, -ions, -iez, -aient.",
  subjonctif: "Subjonctif = ils-stem + -e, -es, -e, -ent; nous / vous look like the imparfait (-ions, -iez).",
};
function conjSteps(v, tense, p, pron) {
  const f = conj(v, tense, p, pron), out = [];
  if (v.refl) out.push(`**${v.inf}** is pronominal: add **${RPRON[p]}** (shortened to ${RPRON[p].charAt(0)}' before a vowel) before the verb.`);
  if (tense === "pc") {
    out.push(`**${baseOf(v)}** takes **${v.etre ? "être" : "avoir"}** in the passé composé: ${pron} → ${v.etre ? ETRE[p] : AVOIR[p]}.`);
    out.push(`Past participle: **${participle(v)}**${v.pp ? " (irregular)" : ""}.`);
    if (v.etre) out.push(`With être the participle agrees with the subject (**${pron}**): ${f.split(" ")[1]}.`);
  } else if (!v.irr) {
    const cls = clsOf(v), st = stemOf(v);
    if (tense === "present") out.push(`**${baseOf(v)}** is a regular -${cls} verb. Stem **${st}-** + ending for ${pron}.`);
    else if (tense === "imparfait") out.push(`nous **${present(v, 3)}** → stem **${present(v, 3).slice(0, -3)}-** + **-${IMP[p]}**.`);
    else if (tense === "futur" || tense === "conditionnel") out.push(`Stem **${futStem(v)}-** + **-${(tense === "futur" ? FUTE : IMP)[p]}**.`);
    else out.push(p === 3 || p === 4 ? `For nous / vous the subjunctive matches the imparfait: **${imparfait(v, p)}**.` : `ils **${present(v, 5)}** → stem **${present(v, 5).slice(0, -3)}-** + **-${SUBJ[p]}**.`);
  } else {
    out.push(`**${baseOf(v)}** is irregular in the ${TENSES[tense]}: ${PRON.map((pr, q) => `${pr.split(" ")[0]} ${conj(v, tense, q, pr.split(" ")[0])}`).join(", ")}.`);
  }
  out.push(`${pron} → **${f}** ${say(TAG, tense === "subjonctif" ? queForm(pron, f) : withPron(pron, f))}`);
  return out;
}

/* ----------------------------------------------------- hand-written banks */
const CLOZE = {
  partitive: { prompt: "Choose the right article.", hint: "Some (an unknown amount): du (m), de la (f), de l' (vowel), des (plural). After a negative: de / d'.",
    lesson: `# Partitive articles: du, de la, des\n\nFrench needs an article where English often has none. To talk about *some* of something (an amount you don't count), use:\n\n**du** + masculine: *du pain* (some bread)\n**de la** + feminine: *de la soupe*\n**de l'** + vowel: *de l'eau*\n**des** + plural: *des pommes*\n\nAfter a negative they all become **de / d'**: *Je ne mange pas de viande. Il n'y a pas d'eau.*\n\nBut after verbs of liking (aimer, adorer, détester) use le / la / les, because you mean the thing in general: *J'aime le chocolat.*`,
    items: [
      ["Je mange ___ pain le matin.", "du", ["de la", "des", "de"], "I eat (some) bread in the morning.", "*Pain* is masculine, an uncounted amount: **du**."],
      ["Tu veux ___ soupe ?", "de la", ["du", "des", "de l'"], "Do you want some soup?", "*Soupe* is feminine: **de la**."],
      ["Elle boit ___ eau.", "de l'", ["du", "de la", "des"], "She drinks (some) water.", "*Eau* starts with a vowel: **de l'**."],
      ["Nous achetons ___ pommes.", "des", ["du", "de la", "de"], "We are buying (some) apples.", "*Pommes* is plural: **des**."],
      ["Je ne mange pas ___ viande.", "de", ["de la", "du", "des"], "I don't eat meat.", "After a negative, the partitive becomes **de**."],
      ["Il y a ___ fromage dans le frigo.", "du", ["de la", "des", "le"], "There is some cheese in the fridge.", "*Fromage* is masculine: **du**."],
      ["J'aime beaucoup ___ chocolat.", "le", ["du", "de", "des"], "I really like chocolate.", "After *aimer* we talk about chocolate in general: **le**."],
      ["Il n'y a plus ___ lait.", "de", ["du", "le", "des"], "There's no more milk.", "*Ne ... plus* is negative, so **de**."],
      ["Mon frère prend ___ salade.", "de la", ["du", "des", "de l'"], "My brother is having some salad.", "*Salade* is feminine: **de la**."],
      ["Vous avez ___ enfants ?", "des", ["du", "de", "de la"], "Do you have (any) children?", "*Enfants* is plural: **des**."],
      ["Je déteste ___ tomates.", "les", ["des", "de", "du"], "I hate tomatoes.", "After *détester* use the general article: **les**."],
      ["On a besoin ___ farine pour le gâteau.", "de", ["à la", "du", "des"], "We need flour for the cake.", "*Avoir besoin de* is followed by **de** alone before an unspecified amount."],
    ] },
  contractions: { prompt: "Choose the correct form.", hint: "à + le = au, à + les = aux; de + le = du, de + les = des. à la, à l', de la, de l' don't change.",
    lesson: `# à and de with the article\n\nThe prepositions **à** (to, at) and **de** (from, of) merge with *le* and *les*:\n\nà + le = **au**: *Je vais au cinéma.*\nà + les = **aux**: *Il parle aux enfants.*\nde + le = **du**: *Je viens du parc.*\nde + les = **des**: *la voiture des voisins*\n\nWith *la* and *l'* nothing changes: *à la plage, à l'école, de la maison, de l'hôpital.*\n\nCountries: feminine countries take **en** (*en France*), masculine ones **au** (*au Canada*), plurals **aux** (*aux États-Unis*).`,
    items: [
      ["Je vais ___ cinéma ce soir.", "au", ["à la", "à le", "aux"], "I'm going to the cinema tonight.", "*Cinéma* is masculine: à + le = **au**."],
      ["Nous allons ___ plage.", "à la", ["au", "aux", "à l'"], "We are going to the beach.", "*Plage* is feminine: **à la** (no change)."],
      ["Elle est ___ école.", "à l'", ["au", "à la", "aux"], "She is at school.", "*École* starts with a vowel: **à l'**."],
      ["Il parle ___ enfants.", "aux", ["au", "à les", "à l'"], "He is talking to the children.", "à + les = **aux**."],
      ["Je reviens ___ marché.", "du", ["de le", "de la", "de l'"], "I'm coming back from the market.", "de + le = **du**."],
      ["C'est la voiture ___ voisins.", "des", ["de les", "du", "aux"], "It's the neighbours' car.", "de + les = **des**."],
      ["Mon père travaille ___ Canada.", "au", ["en", "à", "aux"], "My father works in Canada.", "*Le Canada* is masculine: **au**."],
      ["Ma tante habite ___ France.", "en", ["au", "à la", "aux"], "My aunt lives in France.", "Feminine countries take **en**."],
      ["Ils partent ___ États-Unis.", "aux", ["au", "en", "à"], "They are leaving for the United States.", "*Les États-Unis* is plural: **aux**."],
      ["Le chat sort ___ maison.", "de la", ["du", "des", "à la"], "The cat comes out of the house.", "*Maison* is feminine: **de la** (no contraction)."],
      ["On joue ___ football le samedi.", "au", ["du", "à la", "le"], "We play football on Saturdays.", "*Jouer à* + sport: à + le football = **au**."],
      ["Elle joue ___ piano.", "du", ["au", "de la", "le"], "She plays the piano.", "*Jouer de* + instrument: de + le piano = **du**."],
    ] },
  questions: { prompt: "Choose the question word.", hint: "qui = who, que / qu'est-ce que = what, où = where, quand = when, pourquoi = why, comment = how, combien = how many, quel(le) = which / what.",
    lesson: `# Asking questions\n\nQuestion words: **qui** (who), **que / qu'est-ce que** (what), **où** (where), **quand** (when), **pourquoi** (why), **comment** (how), **combien (de)** (how much / many), **quel / quelle / quels / quelles** (which, what + noun).\n\nThree ways to ask a yes / no question:\n1. Rising intonation: *Tu viens ?*\n2. **Est-ce que**: *Est-ce que tu viens ?*\n3. Inversion (more formal): *Viens-tu ?*\n\nThe answer to *pourquoi* starts with **parce que** (because).`,
    items: [
      ["___ t'appelles-tu ?", "Comment", ["Quel", "Où", "Qui"], "What's your name?", "French asks a name with *Comment t'appelles-tu ?* (How do you call yourself?)."],
      ["___ habites-tu ?", "Où", ["Quand", "Qui", "Comment"], "Where do you live?", "*Where* is **où**."],
      ["___ est ton anniversaire ?", "Quand", ["Pourquoi", "Qui", "Combien"], "When is your birthday?", "*When* is **quand**."],
      ["___ de frères as-tu ?", "Combien", ["Comment", "Quand", "Quel"], "How many brothers do you have?", "*How many* is **combien de**."],
      ["___ est ce garçon ?", "Qui", ["Que", "Combien", "Quel"], "Who is that boy?", "*Who* is **qui**."],
      ["___ es-tu triste ? Parce que mon chat est malade.", "Pourquoi", ["Parce que", "Comment", "Quand"], "Why are you sad? Because my cat is ill.", "*Why* is **pourquoi**; the answer begins with *parce que*."],
      ["___ heure est-il ?", "Quelle", ["Quel", "Quand", "Combien"], "What time is it?", "*Heure* is feminine, so **quelle**."],
      ["___ est ton sport préféré ?", "Quel", ["Quelle", "Qui", "Que"], "What is your favourite sport?", "*Sport* is masculine, so **quel**."],
      ["___ coûte ce livre ?", "Combien", ["Comment", "Quel", "Quand"], "How much does this book cost?", "Price: **combien**."],
      ["Qu'est-ce ___ tu fais ce week-end ?", "que", ["qui", "quoi", "quel"], "What are you doing this weekend?", "*What* as the object of the verb is **qu'est-ce que**."],
      ["___ vas-tu à l'école ? En bus.", "Comment", ["Pourquoi", "Où", "Quand"], "How do you get to school? By bus.", "The answer is a way of travelling, so **comment**."],
    ] },
  pcImp: { prompt: "Passé composé or imparfait? Choose the verb form.", hint: "Completed events → passé composé. Background, habits, descriptions, age, weather → imparfait.",
    lesson: `# Passé composé or imparfait?\n\nThe **passé composé** moves the story forward: actions that happened and finished. *Hier, j'ai visité le musée.*\n\nThe **imparfait** paints the background: descriptions, feelings, habits, what was going on. *Il faisait beau et les enfants jouaient.*\n\nSignal words: *hier, soudain, un jour, une fois* → passé composé. *Toujours, souvent, tous les jours, quand j'étais petit, pendant que* → imparfait.\n\nIn one sentence: an action in progress (imparfait) is interrupted by an event (passé composé). *Je dormais quand le téléphone a sonné.*`,
    items: [
      ["Quand j'étais petit, j'___ à la campagne.", "habitais", ["ai habité", "habite", "habiterai"], "When I was little, I lived in the countryside.", "A background situation in childhood: **imparfait**."],
      ["Hier, nous ___ un film génial.", "avons vu", ["voyions", "voyons", "verrons"], "Yesterday we saw a great film.", "A completed event at a definite time (*hier*): **passé composé**."],
      ["Tous les étés, ma famille ___ à la mer.", "allait", ["est allée", "va", "ira"], "Every summer my family used to go to the seaside.", "A repeated habit: **imparfait**."],
      ["Je dormais quand le téléphone ___.", "a sonné", ["sonnait", "sonne", "sonnera"], "I was sleeping when the phone rang.", "The interrupting event: **passé composé**."],
      ["Il ___ beau, alors nous sommes sortis.", "faisait", ["a fait", "fait", "fera"], "The weather was nice, so we went out.", "Weather as background: **imparfait**."],
      ["Soudain, elle ___ à pleurer.", "a commencé", ["commençait", "commence", "commencera"], "Suddenly she started to cry.", "*Soudain* signals a sudden event: **passé composé**."],
      ["Ma grand-mère ___ quatre-vingts ans quand elle a appris l'anglais.", "avait", ["a eu", "a", "aura"], "My grandmother was eighty when she learned English.", "Age in the past: **imparfait**."],
      ["L'année dernière, ils ___ au Japon.", "sont allés", ["allaient", "vont", "iront"], "Last year they went to Japan.", "A single completed trip: **passé composé**."],
      ["La maison ___ grande et il y avait un jardin.", "était", ["a été", "est", "sera"], "The house was big and there was a garden.", "Description in the past: **imparfait**."],
      ["Pendant que je cuisinais, mon frère ___ la télé.", "regardait", ["a regardé", "regarde", "regardera"], "While I was cooking, my brother was watching TV.", "Two actions in progress (*pendant que*): **imparfait**."],
      ["Samedi dernier, j'___ trois heures au tennis.", "ai joué", ["jouais", "joue", "jouerai"], "Last Saturday I played tennis for three hours.", "A finished action with a clear time limit: **passé composé**."],
      ["Avant, je ___ toujours du lait le matin.", "buvais", ["ai bu", "bois", "boirai"], "I always used to drink milk in the morning.", "*Avant ... toujours* describes a habit: **imparfait**."],
    ] },
  subjTrig: { prompt: "Subjonctif or indicatif? Choose the verb form.", hint: "Necessity, wish, emotion, doubt + que → subjonctif. Certainty, opinion (je pense que) → indicatif.",
    lesson: `# When to use the subjonctif\n\nThe subjunctive appears after **que** when the main clause expresses something other than a plain fact:\n\nNecessity: *il faut que, il est important que*\nWish / will: *je veux que, je souhaite que, j'aimerais que*\nEmotion: *je suis content que, j'ai peur que*\nDoubt: *je doute que, je ne pense pas que*\nCertain conjunctions: *pour que, avant que, bien que, à moins que*\n\nCertainty and positive opinions take the indicative: *Je sais que, je pense que, il est sûr que, après que*.\n\nWith the same subject in both parts, use an infinitive: *Je veux partir* (not "je veux que je parte").`,
    items: [
      ["Il faut que tu ___ tes devoirs.", "fasses", ["fais", "faire", "feras"], "You have to do your homework.", "*Il faut que* (necessity) takes the **subjonctif**."],
      ["Je veux que vous ___ avec nous.", "veniez", ["venez", "venir", "viendrez"], "I want you to come with us.", "A wish about someone else takes the **subjonctif**."],
      ["Je pense qu'il ___ raison.", "a", ["ait", "avoir", "aies"], "I think he is right.", "*Je pense que* (positive opinion) takes the **indicatif**."],
      ["Je ne pense pas qu'il ___ raison.", "ait", ["a", "avoir", "aura"], "I don't think he's right.", "A negative opinion expresses doubt: **subjonctif**."],
      ["Je suis content que tu ___ là.", "sois", ["es", "être", "seras"], "I'm glad you're here.", "Emotion + que takes the **subjonctif**."],
      ["Je sais que tu ___ la vérité.", "dis", ["dises", "dire", "disais"], "I know you're telling the truth.", "*Je sais que* states a fact: **indicatif**."],
      ["Parle lentement pour que nous ___.", "comprenions", ["comprenons", "comprendre", "comprendrons"], "Speak slowly so that we understand.", "*Pour que* always takes the **subjonctif**."],
      ["Il est important que nous ___ à l'heure.", "arrivions", ["arrivons", "arriver", "arriverons"], "It's important that we arrive on time.", "*Il est important que* takes the **subjonctif**."],
      ["Bien qu'il ___ froid, nous sortons.", "fasse", ["fait", "faire", "fera"], "Although it is cold, we are going out.", "*Bien que* always takes the **subjonctif**."],
      ["Je doute qu'elle ___ venir ce soir.", "puisse", ["peut", "pouvoir", "pourra"], "I doubt she can come tonight.", "Doubt (*je doute que*) takes the **subjonctif**."],
      ["Il est sûr que le train ___ en retard.", "est", ["soit", "être", "sois"], "It's certain that the train is late.", "Certainty (*il est sûr que*) takes the **indicatif**."],
      ["Mes parents veulent que je ___ médecin.", "devienne", ["deviens", "devenir", "deviendrai"], "My parents want me to become a doctor.", "A wish about someone else takes the **subjonctif**."],
    ] },
  objPron: { prompt: "Choose the correct pronoun.", hint: "Direct: le, la, l', les. Indirect (à quelqu'un): lui, leur. y replaces à + place; en replaces de + noun / quantities.",
    lesson: `# Object pronouns, y and en\n\nPronouns go **before** the conjugated verb (or before the infinitive).\n\nDirect object (what? whom?): **le, la, l', les** → *Je regarde le film → Je le regarde.*\nIndirect object (à + person): **lui** (him / her), **leur** (them) → *Je parle à Marie → Je lui parle.*\n**y** replaces à + a place or thing: *Tu vas à Paris ? Oui, j'y vais.*\n**en** replaces de + noun, and quantities: *Tu veux du pain ? Oui, j'en veux. J'en ai deux.*\n\nMe, te, nous, vous work as both direct and indirect pronouns.`,
    items: [
      ["Tu regardes le film ? Oui, je ___ regarde.", "le", ["la", "lui", "les"], "Are you watching the film? Yes, I'm watching it.", "*Le film* is masculine singular, direct: **le**."],
      ["Tu connais Julie ? Oui, je ___ connais.", "la", ["le", "lui", "leur"], "Do you know Julie? Yes, I know her.", "Julie is the direct object (feminine): **la**."],
      ["Tu parles à ton frère ? Oui, je ___ parle.", "lui", ["le", "leur", "la"], "Do you talk to your brother? Yes, I talk to him.", "*Parler à quelqu'un* is indirect: **lui**."],
      ["Tu as les clés ? Oui, je ___ ai.", "les", ["la", "leur", "en"], "Do you have the keys? Yes, I have them.", "*Les clés* is plural, direct: **les** (je les ai)."],
      ["Vous téléphonez à vos parents ? Oui, nous ___ téléphonons.", "leur", ["les", "lui", "y"], "Do you phone your parents? Yes, we phone them.", "*Téléphoner à* + plural people: **leur**."],
      ["Tu vas à la piscine ? Oui, j'___ vais.", "y", ["en", "la", "lui"], "Are you going to the pool? Yes, I'm going there.", "À + a place is replaced by **y**."],
      ["Tu veux du gâteau ? Oui, j'___ veux bien.", "en", ["y", "le", "lui"], "Do you want some cake? Yes, I'd like some.", "*Du gâteau* (some) is replaced by **en**."],
      ["Combien de sœurs as-tu ? J'___ ai deux.", "en", ["les", "y", "leur"], "How many sisters do you have? I have two.", "With a number, **en** replaces the noun."],
      ["Tu aimes cette chanson ? Oui, je l'aime. Je vais ___ écouter encore.", "l'", ["lui", "en", "y"], "Do you like this song? Yes. I'm going to listen to it again.", "Before a vowel, *la* becomes **l'**, placed before the infinitive."],
      ["Il ___ a donné un cadeau, à moi !", "m'", ["me", "lui", "le"], "He gave me a present!", "*Me* becomes **m'** before a vowel."],
      ["Tu écris à ta grand-mère ? Oui, je ___ écris souvent.", "lui", ["la", "leur", "l'"], "Do you write to your grandmother? Yes, I often write to her.", "*Écrire à quelqu'un* is indirect: **lui**."],
    ] },
  siClauses: { prompt: "Choose the verb form that completes the sentence.", hint: "Si + présent → présent / futur / impératif. Si + imparfait → conditionnel. Si + plus-que-parfait → conditionnel passé.",
    lesson: `# Si clauses\n\nFrench matches the tenses in conditional sentences:\n\n1. Real possibility: **si + présent → présent, futur or impératif**. *S'il pleut, je reste à la maison.*\n2. Hypothesis about now: **si + imparfait → conditionnel**. *Si j'avais le temps, je lirais plus.*\n3. Regret about the past: **si + plus-que-parfait → conditionnel passé**. *Si j'avais su, je serais venu.*\n\nNever use the future or the conditional right after *si* (meaning "if"). *Si* becomes **s'** before *il / ils*.`,
    items: [
      ["S'il pleut demain, nous ___ au cinéma.", "irons", ["irions", "allions", "serions allés"], "If it rains tomorrow, we'll go to the cinema.", "Si + présent → **futur**."],
      ["Si j'avais de l'argent, je ___ le monde.", "visiterais", ["visiterai", "visite", "visitais"], "If I had money, I would visit the world.", "Si + imparfait → **conditionnel**."],
      ["Si tu ___ plus, tu aurais de meilleures notes.", "travaillais", ["travailles", "travaillerais", "travailleras"], "If you worked more, you'd get better marks.", "The result is conditional, so si + **imparfait**."],
      ["Si j'avais su, je ___ venu plus tôt.", "serais", ["suis", "étais", "serai"], "If I had known, I would have come earlier.", "Si + plus-que-parfait → **conditionnel passé** (serais venu)."],
      ["Si tu as faim, ___ une pomme !", "mange", ["mangerais", "mangeais", "mangeras"], "If you're hungry, eat an apple!", "Si + présent can be followed by an **impératif**."],
      ["Si j'___ toi, j'accepterais.", "étais", ["suis", "serais", "sois"], "If I were you, I would accept.", "*If I were you* = **si j'étais toi**."],
      ["S'ils venaient, nous ___ une fête.", "ferions", ["faisons", "ferons", "faisions"], "If they came, we would have a party.", "Si + imparfait → **conditionnel**."],
      ["Si vous partez maintenant, vous ___ le train.", "prendrez", ["prendriez", "preniez", "prendre"], "If you leave now, you'll catch the train.", "Si + présent → **futur**."],
      ["Si nous avions gagné, nous ___ très contents.", "aurions été", ["serions", "étions", "serons"], "If we had won, we would have been very happy.", "Si + plus-que-parfait → **conditionnel passé**."],
      ["Si elle ___ le temps, elle apprendrait le piano.", "avait", ["a", "aurait", "aura"], "If she had time, she would learn the piano.", "The result is conditional, so si + **imparfait**."],
    ] },
};

const SENTENCES = {
  basic: [
    ["J'ai un chien.", "I have a dog."], ["Ma maison est grande.", "My house is big."], ["Elle mange une pomme.", "She is eating an apple."],
    ["Nous habitons à Paris.", "We live in Paris."], ["Le chat est noir.", "The cat is black."], ["J'aime le chocolat.", "I like chocolate."],
    ["Ma sœur a dix ans.", "My sister is ten years old."], ["Aujourd'hui il fait très chaud.", "Today it is very hot.", ["Il fait très chaud aujourd'hui."]], ["Les enfants jouent dans le parc.", "The children are playing in the park."],
    ["La chemise rouge est nouvelle.", "The red shirt is new."], ["Mon père travaille dans un hôpital.", "My father works in a hospital."], ["J'ai deux crayons bleus.", "I have two blue pencils."],
    ["Le livre est sur la table.", "The book is on the table."], ["Ma grand-mère fait une soupe délicieuse.", "My grandmother makes a delicious soup.", ["Ma grand-mère fait une délicieuse soupe."]],
    ["Nous apprenons le français.", "We are learning French."], ["Mon ami parle trois langues.", "My friend speaks three languages."], ["Ils vont à la plage.", "They are going to the beach."],
    ["Le chien de Paul est petit.", "Paul's dog is small."], ["Mes parents boivent du café.", "My parents drink coffee."], ["L'école commence à huit heures.", "School starts at eight o'clock."],
  ],
  questions: [
    ["Comment t'appelles-tu ?", "What is your name?"], ["Où habite ta famille ?", "Where does your family live?"], ["Est-ce que tu aimes la musique ?", "Do you like music?"],
    ["Je n'ai pas de frères.", "I don't have any brothers."], ["Mon frère ne mange pas de viande.", "My brother doesn't eat meat."], ["Quel âge as-tu ?", "How old are you?"],
    ["À quelle heure commence le cours ?", "What time does the class start?"], ["Je n'aime pas les tomates.", "I don't like tomatoes."], ["Pourquoi es-tu triste ?", "Why are you sad?"],
    ["Elle ne boit jamais de café.", "She never drinks coffee."], ["Tu veux aller au cinéma avec moi ?", "Do you want to go to the cinema with me?", ["Tu veux aller avec moi au cinéma ?"]], ["Mes parents ne parlent pas anglais.", "My parents don't speak English."],
    ["Quel est ton plat préféré ?", "What is your favourite dish?"], ["D'où venez-vous ?", "Where do you come from?"],
  ],
  advanced: [
    ["Hier nous sommes allés au musée.", "Yesterday we went to the museum.", ["Nous sommes allés au musée hier."]], ["Quand j'étais petit, j'habitais à Lyon.", "When I was little, I lived in Lyon."],
    ["Je le lui ai donné.", "I gave it to him."], ["J'espère que tu passes une bonne journée.", "I hope you are having a good day."],
    ["Si j'avais le temps, je lirais plus.", "If I had the time, I would read more."], ["Demain nous allons visiter le château.", "Tomorrow we are going to visit the castle.", ["Nous allons visiter le château demain."]],
    ["Je me lève à sept heures.", "I get up at seven o'clock.", ["À sept heures je me lève."]], ["Il pleuvait quand nous sommes sortis.", "It was raining when we went out."],
    ["Je n'ai jamais vu un film aussi ennuyeux.", "I have never seen such a boring film."], ["Il faut que tu m'appelles ce soir.", "You must call me tonight."],
    ["J'apprends à jouer de la guitare depuis deux ans.", "I have been learning to play the guitar for two years."],
  ],
};

const READINGS = {
  dialogue: [
    { title: "À la boulangerie", text: ["Boulanger : Bonjour madame ! Vous désirez ?", "Inès : Bonjour. Je voudrais une baguette et deux croissants, s'il vous plaît.", "Boulanger : Voilà. Et avec ceci ?", "Inès : C'est tout, merci. Ça fait combien ?", "Boulanger : Trois euros vingt.", "Inès : Voici. Bonne journée !"],
      qs: [["What does Inès buy?", "A baguette and two croissants", ["Two baguettes and a croissant", "A cake and a coffee", "Three croissants"], "Inès says «une baguette et deux croissants»."],
        ["How much does she pay?", "3 euros 20", ["2 euros 30", "13 euros 20", "3 euros"], "«Trois euros vingt» = 3.20 euros."],
        ["What does «Et avec ceci ?» mean here?", "Anything else?", ["Is that for here?", "Do you have change?", "Is it a gift?"], "The baker asks whether she wants anything else; she answers «C'est tout»."]] },
    { title: "Une nouvelle élève", text: ["Lucas : Salut ! Tu es nouvelle ?", "Amina : Oui, je m'appelle Amina. J'arrive de Montréal.", "Lucas : Bienvenue ! Moi, c'est Lucas. Tu as quel âge ?", "Amina : J'ai treize ans. Et toi ?", "Lucas : Moi aussi. Tu aimes le basket ?", "Amina : Oui, j'adore ! Je joue tous les mercredis avec ma cousine."],
      qs: [["Where has Amina come from?", "Montreal", ["Paris", "Lyon", "Brussels"], "«J'arrive de Montréal»."],
        ["How old is Lucas?", "Thirteen", ["Twelve", "Fourteen", "Three"], "Amina is thirteen and Lucas says «Moi aussi» (me too)."],
        ["When does Amina play basketball?", "Every Wednesday", ["Every weekend", "Every day", "Never"], "«tous les mercredis» = every Wednesday."],
        ["Who does she play with?", "Her cousin", ["Lucas", "Her brother", "Her mother"], "«avec ma cousine» = with my (female) cousin."]] },
    { title: "Que faire samedi ?", text: ["Hugo : Qu'est-ce que tu veux faire samedi ?", "Léa : J'aimerais aller à la plage, mais la météo annonce de l'orage.", "Hugo : Alors, pourquoi pas le musée des sciences ?", "Léa : Bonne idée ! Il y a une nouvelle exposition sur l'espace.", "Hugo : Super. Rendez-vous devant l'entrée à quatorze heures."],
      qs: [["Why doesn't Léa go to the beach?", "A storm is forecast", ["She is ill", "The beach is closed", "She has to work"], "«la météo annonce de l'orage» = the forecast says there will be a storm."],
        ["What does Hugo suggest?", "The science museum", ["The cinema", "A football match", "Staying at home"], "«pourquoi pas le musée des sciences ?»"],
        ["What is the new exhibition about?", "Space", ["Dinosaurs", "The sea", "Painting"], "«une nouvelle exposition sur l'espace»."],
        ["When will they meet?", "At 2 p.m.", ["At 4 p.m.", "At noon", "At 10 a.m."], "«à quatorze heures» = 14:00, 2 p.m."]] },
    { title: "Chez le médecin", text: ["Médecin : Bonjour. Qu'est-ce qui ne va pas ?", "Théo : J'ai mal à la tête et je tousse depuis trois jours.", "Médecin : Vous avez de la fièvre ?", "Théo : Un peu, hier soir.", "Médecin : Ce n'est pas grave, c'est un rhume. Buvez beaucoup d'eau, reposez-vous et prenez ce sirop deux fois par jour."],
      qs: [["What are Théo's symptoms?", "A headache and a cough", ["A stomach ache", "A broken arm", "Toothache"], "«J'ai mal à la tête et je tousse»."],
        ["For how long has he been coughing?", "Three days", ["Three weeks", "Since this morning", "One day"], "«depuis trois jours»."],
        ["What does the doctor say he has?", "A cold", ["The flu", "An allergy", "Nothing at all"], "«c'est un rhume» = it's a cold."],
        ["How often should he take the syrup?", "Twice a day", ["Three times a day", "Once a day", "Every hour"], "«deux fois par jour»."]] },
  ],
  passage: [
    { title: "Le grand-père de Chloé", text: ["Le grand-père de Chloé est né dans un petit village de Bretagne. Quand il était jeune, il partait en mer avec son père pour pêcher, même en hiver.", "À trente ans, il a quitté la mer et il a ouvert une petite librairie au centre du village. Aujourd'hui, il a quatre-vingt-deux ans, mais il passe encore ses après-midi parmi les livres.", "Chloé dit que chaque livre de la boutique cache une histoire que son grand-père connaît par cœur."],
      qs: [["What did the grandfather do when he was young?", "He went fishing at sea with his father", ["He worked in a bookshop", "He studied in Paris", "He built boats"], "«il partait en mer avec son père pour pêcher»."],
        ["What did he do at thirty?", "He opened a small bookshop", ["He became a teacher", "He moved to the city", "He bought a boat"], "«il a ouvert une petite librairie»."],
        ["How does he spend his afternoons today?", "Among the books in his shop", ["Fishing", "Sleeping", "Travelling"], "«il passe encore ses après-midi parmi les livres»."],
        ["What does Chloé say about the books?", "Her grandfather knows a story behind each one", ["They are all very old", "Nobody buys them", "They are about the sea"], "«chaque livre cache une histoire que son grand-père connaît par cœur»."]] },
    { title: "Le marché du samedi", text: ["Chaque samedi matin, la place du village se transforme. Les producteurs installent leurs stands avant le lever du soleil : fromages, légumes, miel et fleurs.", "J'y vais avec ma mère. Elle choisit toujours les légumes, et moi, je goûte les fromages. Ensuite, nous buvons un chocolat chaud au café d'en face, qui existe depuis plus de cinquante ans.", "Pour beaucoup d'habitants, le marché est surtout un moment pour discuter avec les voisins."],
      qs: [["When do the producers set up their stalls?", "Before sunrise", ["At noon", "In the evening", "On Friday night"], "«avant le lever du soleil»."],
        ["What does the narrator do at the market?", "Tastes the cheeses", ["Chooses the vegetables", "Sells honey", "Buys flowers"], "«moi, je goûte les fromages»."],
        ["What is special about the café?", "It has existed for more than fifty years", ["It is the biggest in town", "It only opens at night", "It belongs to the narrator"], "«qui existe depuis plus de cinquante ans»."],
        ["For many residents, the market is above all...", "a time to chat with neighbours", ["a place to sell old clothes", "very expensive", "only for tourists"], "«un moment pour discuter avec les voisins»."]] },
    { title: "Une carte postale de Marseille", text: ["Chère Manon,", "Je suis enfin à Marseille ! Le voyage en train a été long, mais le paysage était magnifique. Le vieux port est plein de bateaux et le soleil brille tous les jours.", "Demain, je vais prendre un bateau pour visiter les îles. Si j'ai le temps, j'irai aussi voir la basilique en haut de la colline.", "J'aimerais tant que tu sois ici ! Bises, Camille"],
      qs: [["How did Camille travel?", "By train", ["By plane", "By car", "By boat"], "«Le voyage en train a été long»."],
        ["What is the old port full of?", "Boats", ["Shops", "Tourists only", "Fish markets"], "«Le vieux port est plein de bateaux»."],
        ["What will she do tomorrow?", "Take a boat to visit the islands", ["Visit a museum", "Go home", "Climb a mountain"], "«je vais prendre un bateau pour visiter les îles»."],
        ["What does «J'aimerais tant que tu sois ici» express?", "She wishes Manon were there", ["She is angry with Manon", "Manon is with her", "She will visit Manon"], "J'aimerais que + subjonctif expresses a wish: I would love you to be here."]] },
    { title: "Les écrans et le sommeil", text: ["Beaucoup d'adolescents utilisent leur téléphone juste avant de dormir. Selon plusieurs études, la lumière des écrans fait croire au cerveau qu'il fait encore jour, ce qui retarde l'endormissement.", "Les spécialistes conseillent de laisser le téléphone hors de la chambre et de lire un livre papier pendant vingt minutes. Ils recommandent aussi de se coucher et de se lever à la même heure, même le week-end.", "Bien dormir n'est pas un luxe : cela améliore la mémoire, l'humeur et les résultats scolaires."],
      qs: [["Why do screens delay sleep?", "Their light makes the brain think it is still day", ["They are too noisy", "They make you hungry", "They are too heavy"], "«la lumière des écrans fait croire au cerveau qu'il fait encore jour»."],
        ["What do specialists advise?", "Leaving the phone outside the bedroom", ["Using the phone in the dark", "Sleeping only at weekends", "Drinking coffee at night"], "«laisser le téléphone hors de la chambre»."],
        ["What should you do at weekends?", "Keep the same bedtime and wake-up time", ["Sleep as late as possible", "Stay up all night", "Read on your phone"], "«se coucher et se lever à la même heure, même le week-end»."],
        ["According to the text, good sleep improves...", "memory, mood and school results", ["height and weight", "only memory", "eyesight"], "«cela améliore la mémoire, l'humeur et les résultats scolaires»."]] },
  ],
};

const TRANS = [
  ["J'aimerais que tu viennes dîner.", "I would like you to come to dinner.", ["J'aimerais venir dîner.", "J'aime que tu viens dîner."], ["I would like to come to dinner.", "I like that you came to dinner."], "J'aimerais que + subjonctif: I would like *someone else* to do something."],
  ["J'apprends le français depuis trois ans.", "I have been learning French for three years.", ["J'ai appris le français il y a trois ans.", "J'apprendrai le français pendant trois ans."], ["I learned French three years ago.", "I will learn French for three years."], "Depuis + present tense means *have been doing for (time)*."],
  ["Je viens de finir mes devoirs.", "I have just finished my homework.", ["Je vais finir mes devoirs.", "Je viens finir mes devoirs."], ["I am going to finish my homework.", "I come to finish my homework."], "Venir de + infinitive means *to have just done* something."],
  ["Il n'y a personne au bureau.", "There is nobody in the office.", ["Il y a quelqu'un au bureau.", "Il n'y a pas quelqu'un au bureau."], ["There is someone in the office.", "Nobody has an office."], "Ne ... personne means *nobody*."],
  ["Si seulement j'avais étudié davantage !", "If only I had studied more!", ["Si seulement j'étudie davantage !", "Seulement si j'étudiais davantage."], ["Only if I study more.", "I studied more than anyone."], "Si seulement + plus-que-parfait expresses a regret about the past."],
  ["Plus tu pratiques, mieux tu parles.", "The more you practise, the better you speak.", ["Tu pratiques plus que tu parles mieux.", "Quand tu pratiques, tu parles bien."], ["When you practise, you speak well.", "You practise more than you speak."], "Plus ..., mieux ... means *the more ..., the better ...*"],
  ["J'ai envie d'aller à la plage.", "I feel like going to the beach.", ["Je dois aller à la plage.", "J'envie d'aller à la plage."], ["I have to go to the beach.", "I envy the beach."], "Avoir envie de means *to feel like* (doing something)."],
  ["Je lui ai demandé de m'aider.", "I asked him to help me.", ["Il m'a demandé de l'aider.", "Je lui ai demandé s'il m'aidait."], ["He asked me to help him.", "I asked whether he was helping me."], "Demander à quelqu'un de + infinitive = to ask someone to do something."],
  ["On parle français dans beaucoup de pays.", "French is spoken in many countries.", ["Il parle français dans beaucoup de pays.", "Beaucoup de pays lui parlent français."], ["He speaks French in many countries.", "Many countries speak to him in French."], "*On* + verb often works like an English passive: *is spoken*."],
  ["Il vient de pleuvoir.", "It has just rained.", ["Il va pleuvoir.", "Il pleut depuis longtemps."], ["It is going to rain.", "It has been raining for a long time."], "Venir de + infinitive = *has just*; aller + infinitive = *is going to*."],
  ["J'ai arrêté de fumer il y a un an.", "I stopped smoking a year ago.", ["J'arrêterai de fumer dans un an.", "Je fume depuis un an."], ["I will stop smoking in a year.", "I have been smoking for a year."], "Il y a + time (with a past tense) means *ago*."],
  ["Ça ne me dit rien.", "That doesn't appeal to me.", ["Ça me dit tout.", "Il ne me dit rien."], ["He tells me everything.", "That speaks to me loudly."], "*Ça ne me dit rien* is an idiom: it doesn't appeal to me / it doesn't ring a bell."],
  ["Je me suis trompé de numéro.", "I dialled the wrong number.", ["J'ai trompé le numéro.", "Je me suis trompé de nom."], ["I deceived the number.", "I got the name wrong."], "Se tromper de + noun = to get the wrong (thing)."],
  ["Il a beau essayer, il n'y arrive pas.", "However hard he tries, he can't manage it.", ["Il essaie bien et il y arrive.", "Il a beaucoup essayé et il y est arrivé."], ["He tries well and manages it.", "He tried a lot and succeeded."], "Avoir beau + infinitive = *however much / no matter how* (without success)."],
];

const FACTS = {
  idioms: { hint: "Picture the literal meaning, then think about what it could mean figuratively.",
    lesson: `# French idioms\n\nFrench idioms (*expressions idiomatiques*) are colourful and very common in conversation. Their literal meaning is often funny: *avoir le cafard* is literally "to have the cockroach", but it means to feel down.\n\nLearn each idiom as a whole chunk with an example, and notice when it is informal. Some have English equivalents with different pictures: *il pleut des cordes* (it's raining ropes) = it's raining cats and dogs.`,
    items: [
      ["What does «avoir le cafard» mean?", "To feel down", ["To have a pet", "To be very hungry", "To be lucky"], "Literally 'to have the cockroach': to feel gloomy."],
      ["What does «coûter les yeux de la tête» mean?", "To be very expensive", ["To hurt the eyes", "To be ugly", "To be free"], "Literally 'to cost the eyes of the head': to cost a fortune."],
      ["What does «c'est du gâteau» mean?", "It's very easy", ["It's a birthday", "It's delicious", "It's too sweet"], "Literally 'it's cake': a piece of cake."],
      ["What does «poser un lapin» mean?", "To stand someone up", ["To buy a pet", "To ask a question", "To cook dinner"], "Literally 'to put down a rabbit': not to turn up to a meeting."],
      ["What does «il pleut des cordes» mean?", "It's raining very heavily", ["It's drizzling", "It's sunny", "It's windy"], "Literally 'it's raining ropes'."],
      ["What does «avoir un coup de foudre» mean?", "To fall in love at first sight", ["To be afraid of storms", "To have a headache", "To be angry"], "Literally 'to have a lightning strike'."],
      ["What does «tomber dans les pommes» mean?", "To faint", ["To pick apples", "To fall in love", "To make a mistake"], "Literally 'to fall into the apples'."],
      ["What does «mettre son grain de sel» mean?", "To give an opinion nobody asked for", ["To cook well", "To save money", "To exaggerate"], "Literally 'to put in one's grain of salt'."],
      ["What does «donner sa langue au chat» mean?", "To give up guessing", ["To talk too much", "To feed the cat", "To keep a secret"], "Literally 'to give one's tongue to the cat': I give up, tell me the answer."],
      ["What does «avoir la pêche» mean?", "To be full of energy", ["To like fruit", "To be lazy", "To go fishing"], "Literally 'to have the peach': to feel great."],
      ["What does «casser les pieds» mean?", "To annoy someone", ["To have an accident", "To dance badly", "To walk a lot"], "Literally 'to break someone's feet': to get on their nerves."],
      ["What does «ce n'est pas la mer à boire» mean?", "It's not that difficult", ["It's very salty", "It's far away", "It's impossible"], "Literally 'it's not the sea to drink': it's not such a big task."],
    ] },
  culture: { hint: "Think about France and the wider French-speaking world (la francophonie).",
    lesson: `# The French-speaking world\n\nFrench is spoken on five continents: in France, Belgium, Switzerland and Luxembourg, in Quebec and other parts of Canada, in many countries of West and Central Africa, in the Caribbean (Haiti, Martinique, Guadeloupe) and in the Pacific. Together these places are called **la francophonie**.\n\nDaily culture includes long meals, the morning *baguette* from the *boulangerie*, greetings with *la bise* (kisses on the cheek) and the polite *vous* with people you don't know.`,
    items: [
      ["What is «la francophonie»?", "The community of French-speaking countries and people", ["A French radio station", "A type of French music", "The French national anthem"], "La francophonie unites French speakers across many countries."],
      ["Which Canadian province is mainly French-speaking?", "Quebec", ["Ontario", "British Columbia", "Alberta"], "French is the official language of Quebec."],
      ["What is «la bise»?", "A greeting with light kisses on the cheeks", ["A kind of bread", "A French dessert", "A handshake"], "The number of kisses varies by region, usually two."],
      ["What is the 14th of July in France?", "The national holiday (Bastille Day)", ["New Year's Day", "Labour Day", "Christmas"], "It commemorates the storming of the Bastille in 1789."],
      ["Which city is the capital of Belgium?", "Brussels", ["Geneva", "Lyon", "Montreal"], "Brussels (Bruxelles) is officially bilingual French-Dutch."],
      ["When should you use «vous» instead of «tu»?", "With adults you don't know well or in formal situations", ["Only with children", "Only with animals", "Never"], "Vous is the polite (and plural) form of *you*."],
      ["What is a «boulangerie»?", "A bakery", ["A bookshop", "A butcher's", "A bank"], "French people often buy fresh bread there every day."],
      ["Which of these countries has French as an official language?", "Senegal", ["Brazil", "Egypt", "Kenya"], "Senegal, in West Africa, uses French as an official language."],
      ["Which famous museum in Paris houses the Mona Lisa?", "The Louvre", ["The Prado", "The Uffizi", "The British Museum"], "The Louvre is the world's most visited museum."],
      ["What is the Tour de France?", "A famous cycling race", ["A sailing race", "A cooking competition", "A marathon in Paris"], "The race takes about three weeks every July."],
      ["How many sides does the «Hexagone» have?", "Six (it's a nickname for mainland France)", ["Five", "Eight", "It's not a shape"], "Mainland France roughly looks like a hexagon."],
      ["What do the French usually eat at the end of a meal before dessert?", "Cheese", ["Soup", "Bread and jam", "Ice cream"], "A cheese course traditionally comes before dessert."],
    ] },
};

/* ------------------------------------------------------------- the language */
export const LANG = {
  code: "fr", tag: TAG, name: "French", bank: BANK,
  tips: [
    "**Pronunciation:** final consonants are usually silent: *petit* (puh-TEE), *grand* (grahn). Remember the word CaReFuL: final c, r, f and l are often pronounced.",
    "**Pronunciation:** the French **r** is made at the back of the throat; **u** is said with rounded lips as if whistling (*tu*); nasal vowels (*an, on, in*) let air out through the nose.",
    "**Liaison:** a silent final consonant can be pronounced before a word starting with a vowel: *les amis* (lay-zah-MEE), *vous avez*.",
  ],
  topicTip: (t) => ({
    colors: "**Grammar:** colours are adjectives that agree: *un chat noir, une voiture noire*. Colours named after things, like *orange* and *marron*, never change.",
    animals: "**Grammar:** every noun is masculine or feminine. Learn animals with their article: *le chien, la vache, l'oiseau (m)*.",
    family: "**Grammar:** *mon* (my) is used with masculine nouns and *ma* with feminine ones: *mon père, ma mère*. Before a vowel use *mon* even for feminine nouns: *mon amie*.",
    body: "**Grammar:** French uses *le / la* with body parts: *J'ai mal à la tête* = my head hurts. Irregular plural: *un œil → des yeux*.",
    greetings: "**Culture:** *Bonjour* is used all day until evening; then *bonsoir*. Use *tu* with friends and *vous* with adults you don't know. *Salut* is informal.",
    days: "**Spelling:** days and months are not capitalised in French. *Lundi* = on Monday; *le lundi* = on Mondays.",
    months: "**Spelling:** months are lowercase. Dates: *le 14 juillet*. The first of the month is *le premier*.",
    weather: "**Grammar:** many weather expressions use *il fait*: *il fait chaud, il fait froid, il fait beau*. Rain and snow have their own verbs: *il pleut, il neige*.",
  }[t] || ""),
  label: (e) => e.w, sayText: (e) => e.w,
  accept: (e) => acceptList([e.w, ...e.alts, ...(isNoun(e) ? [np(e, "def"), np({ ...e, w: e.w }, "indef")] : [])]),
  wordNote: (e) => (isNoun(e) ? `It is ${({ m: "masculine", f: "feminine" })[gOf(e)]}: **${np(e, "def")}**${art(e, "def") === "l'" ? ` (${art(e, "indef")} ${e.w})` : ""}.` : ""),
  typeNote: "Accents are welcome but not required.",
  isNoun, isPluralOnly, gOf, pluralOf, art, np, artSet, gTip, genders: ["m", "f"], gName: { m: "masculine", f: "feminine" },
  genderModes: ["def", "def", "indef", "which", "which"],
  genderHint: "le (m), la (f), l' (before a vowel), les (plural); un (m), une (f), des (plural).",
  genderLesson: `# Gender and articles\n\nEvery French noun is **masculine** or **feminine**.\n\nthe: **le** livre, **la** table, **l'**arbre, **les** livres\na / some: **un** livre, **une** table, **des** livres\n\nBefore a vowel or a silent h, *le* and *la* both become **l'**, so you can't hear the gender: learn those nouns with *un / une* (un arbre, une école).\n\nEndings give clues: -tion, -té, -ette and -ence are usually feminine; -age, -ment and -eau are usually masculine. But many nouns just have to be learned, so always memorise a noun *with* its article.`,
  pluralWhy, pluralWrong, pluralHint: "Most nouns add a silent -s. -au / -eau / -eu add -x; -al becomes -aux; -s, -x, -z don't change.",
  pluralLesson: `# Plural nouns\n\nMost French nouns add a silent **-s**: *un livre → des livres*. Because the s is silent, you often hear the plural only in the article: *le livre / les livres*.\n\nSpecial cases:\n-s, -x, -z don't change: *un bras → des bras*\n-au, -eau, -eu add **-x**: *un gâteau → des gâteaux*\n-al becomes **-aux**: *un cheval → des chevaux*\n\nA few are irregular: *un œil → des yeux*, and compound nouns pluralise their main words: *une grand-mère → des grands-mères*.`,
  num: (n) => ({ w: numWord(n), say: numWord(n) }), numAccept: (n) => acceptList([numWord(n), numReform(n), numWord(n).replace(/-/g, " ")]),
  numConfuse: (n) => (n >= 60 && n < 100 ? [n + 10, n - 10, n + 20, n - 20] : n >= 11 && n <= 16 ? [n + 1, n - 1] : []),
  numHint: (n) => (n < 17 ? "0 to 16 each have their own word." : n < 70 ? "Say the tens, then the ones: trente-deux. For 21, 31, 41... use **et un**." : n < 80 ? "70 to 79 are said as **soixante + 10 to 19**: soixante-douze = 60 + 12." : n < 100 ? "80 is **quatre-vingts** (4 × 20); 90 to 99 are quatre-vingt + 10 to 19." : "100 = cent; 200 = deux cents; 201 = deux cent un."),
  numExplain: (n) => (n >= 70 && n < 80 ? `${n} = 60 + ${n - 60}: soixante + ${U[n - 60]}.` : n >= 80 && n < 100 ? `${n} = 4 × 20 + ${n - 80}.` : ""),
  numLesson: (max) => `# Numbers in French${max ? ` (to ${max})` : ""}\n\n0 zéro, 1 un, 2 deux, 3 trois, 4 quatre, 5 cinq, 6 six, 7 sept, 8 huit, 9 neuf, 10 dix\n11 onze, 12 douze, 13 treize, 14 quatorze, 15 quinze, 16 seize, 17 dix-sept, 18 dix-huit, 19 dix-neuf\n\n${max > 20 ? "Tens: 20 vingt, 30 trente, 40 quarante, 50 cinquante, 60 soixante. Join with a hyphen (vingt-deux), but use **et** for 21, 31, 41, 51, 61: *vingt et un*.\n\n" : ""}${max > 69 ? "From 70, French counts in twenties: 70 = **soixante-dix** (60 + 10), 71 = soixante et onze, 80 = **quatre-vingts** (4 × 20), 90 = **quatre-vingt-dix** (4 × 20 + 10). (In Belgium and Switzerland you will also hear *septante* and *nonante*.)\n\n" : ""}${max > 100 ? "100 cent, 200 deux cents (the s disappears when another number follows: deux cent cinq), 1000 mille.\n\n" : ""}Since 1990, it is also correct to join every part with hyphens: *vingt-et-un, deux-cent-cinq*.`,
  verbs: VERBS, VERB, TENSES, PRON, conj, bare, participle, isRegular: (v) => !v.irr,
  verbPool(set, tense, level) {
    let vs = VERBS.filter((v) => {
      if (set === "refl") return v.refl;
      if (v.refl) return false;
      if (set === "er") return !v.irr && clsOf(v) === "er";
      if (set === "irre") return !v.irr && clsOf(v) !== "er";
      if (set === "irr") return v.irr;
      if (set === "avoir") return !v.etre && (level >= 3 || !v.irr || ["être", "avoir", "faire", "prendre"].includes(v.inf));
      if (set === "etre") return v.etre;
      if (set === "mix") return level >= 4 || !v.irr;
      return true;
    });
    if (level <= 2 && set !== "etre") vs = vs.slice(0, level === 1 ? 8 : 16);
    return vs;
  },
  personPool: () => [0, 1, 2, 3, 4, 5],
  pronoun: (r, p) => (p === 2 ? r.pick(["il", "elle", "on"]) : p === 5 ? r.pick(["ils", "elles"]) : ["je", "tu", "", "nous", "vous"][p]),
  conjPrompt: (v, tense, pron) => `Conjugate **${v.inf}** (*${v.en}*) in the **${TENSES[tense]}**${v.refl ? " (include the pronoun me / te / se...)" : ""}${tense === "pc" ? " (auxiliary + participle)" : ""}:\n\n**${tense === "subjonctif" ? (pron === "je" || /^[aeiou]/.test(pron) ? "qu" + (pron === "je" ? "e je" : "'" + pron) : "que " + pron) : pron}** [[blank]]`,
  conjAccept: (v, tense, p, pron) => {
    const forms = conjForms(v, tense, p, pron);
    return acceptList(forms.flatMap((f) => [f, withPron(pron, f), ...(tense === "subjonctif" ? [queForm(pron, f)] : [])]));
  },
  conjTypeNote: "Type the verb form (you may include the pronoun). Accents are welcome but not required.",
  conjSteps, conjHint: (v, tense) => TENSE_HINT[tense],
  conjHint2: (v, tense, p) => (tense === "pc" ? (v.etre ? `**${baseOf(v)}** is one of the verbs that use **être**, so the participle agrees with the subject.` : `**${baseOf(v)}** uses **avoir**.`) : v.irr ? `**${baseOf(v)}** is irregular: think of its whole table.` : `Stem: **${stemOf(v)}-**.`),
  conjDistract(v, tense, p, pron) {
    const out = [0, 1, 2, 3, 4, 5].filter((q) => q !== p).map((q) => conj(v, tense, q, PRON[q].split(" ")[0]));
    const other = { present: "imparfait", pc: "present", imparfait: "present", futur: "conditionnel", conditionnel: "futur", subjonctif: "present" }[tense];
    out.push(conj(v, other, p, pron));
    if (tense === "pc") out.push(`${v.etre ? AVOIR[p] : ETRE[p]} ${participle(v)}`);
    return out;
  },
  conjLesson: (p) => TENSE_LESSON[p.tense === "present" ? (p.set === "er" ? "presentEr" : p.set === "irre" ? "presentIrre" : p.set === "refl" ? "refl" : "irr") : p.tense === "pc" ? (p.set === "etre" ? "pcEtre" : "pcAvoir") : p.tense],
  adjs: ADJS, adjNouns: ADJ_NOUNS, agree, adjForms, adjSentence, agreeWhy,
  adjHint: "Feminine usually adds -e; plural adds -s (feminine plural -es). Watch for -eux → -euse, -f → -ve, -en → -enne.",
  adjLesson: `# Adjective agreement\n\nFrench adjectives agree with the noun in gender and number.\n\nRegular: add **-e** for feminine, **-s** for plural: *petit, petite, petits, petites*.\nAlready ending in -e: no change for feminine: *triste, tristes*.\nEnding in -s or -x: no change in the masculine plural: *gris, heureux*.\n\nCommon patterns: -eux → **-euse** (heureuse), -f → **-ve** (sportive), -en / -on → **-enne / -onne** (italienne), -er → **-ère** (chère).\nIrregular: *beau / belle, nouveau / nouvelle, vieux / vieille, blanc / blanche, gentil / gentille, long / longue*.\n\nMost adjectives go after the noun, but short common ones (beau, joli, grand, petit, bon, nouveau, vieux) usually go before it.`,
  timePhrase, timeSteps, timeHint: "Il est + number + heure(s). et quart = :15, et demie = :30, moins le quart = :45; midi = noon.",
  timeLesson: `# Telling time in French\n\nAsk *Quelle heure est-il ?* and answer **Il est...**\n\n1:00 Il est **une heure**. 3:00 Il est trois **heures**.\nMinutes simply follow: *Il est trois heures dix* (3:10).\n:15 **et quart**, :30 **et demie**, :45 **moins le quart** (of the next hour).\nAfter half past, subtract from the next hour: *Il est cinq heures moins vingt* (4:40).\nNoon is **midi** and midnight **minuit**: *Il est midi et demi.*\n\nTimetables, shops and trains use the 24-hour clock: *Le train part à quatorze heures trente* (2:30 p.m.).`,
  cloze: CLOZE, sentences: SENTENCES, readings: READINGS, trans: TRANS, facts: FACTS,
  tokens: (t) => t.split(" "),
  orderTip: "French order is usually subject + verb + object. Most adjectives follow the noun; ne ... pas surround the verb; object pronouns go before the verb.",
  orderLesson: `# Building French sentences\n\nThe basic order is **subject + verb + object**: *Ma sœur mange une pomme.*\n\nNegatives wrap around the verb: *Je **ne** mange **pas** de viande.* Object pronouns sit just before the verb: *Je **le** regarde.*\n\nMost adjectives come after the noun (*une voiture rouge*), but short common ones come before (*une petite maison*).\n\nQuestions can keep normal order with rising intonation, start with *Est-ce que*, or invert verb and pronoun with a hyphen: *Habites-tu ici ?*`,
  readingLesson: `# Reading in French\n\nYou can understand a text without knowing every word.\n\n1. Read the **title** and the **questions** first.\n2. Spot **cognates**: *musée, exposition, magnifique, résultat* look like English words.\n3. Beware of **false friends**: *librairie* = bookshop (not library), *journée* = day.\n4. Notice tenses: the passé composé tells events, the imparfait describes background.\n\nEvery answer is supported by a specific sentence, so go back and find the evidence.`,
  translateLesson: `# Translating sentences\n\nFrench and English often express the same idea with different structures:\n\n*J'habite ici depuis deux ans* = I have been living here for two years.\n*Je viens de manger* = I have just eaten.\n*J'ai envie de dormir* = I feel like sleeping.\n*On parle français ici* = French is spoken here.\n\nCompare the options carefully: check **who** does the action, **when** it happens, and whether it is a fact, a wish or a hypothesis (indicatif, subjonctif or conditionnel).`,
};

/* --------------------------------------------------------------- skills */
const S = (id, name, grade, topic, gen, params, extra = {}) => ({ id: "lang-fr-" + id, name, grade, category: "french", topic, gen, params: { lang: "fr", ...params }, ...extra });
export const SKILLS = [
  S("pk-colors", "Colours in French", "prek", "First words", "lang.picture", { topics: ["colors"] }, { keywords: ["couleurs", "rouge"] }),
  S("pk-animals", "Animals in French", "prek", "First words", "lang.picture", { topics: ["animals"] }, { keywords: ["animaux", "chien"] }),
  S("pk-numbers", "Count to 10 in French", "prek", "Numbers", "lang.numbers", { max: 10, pic: true }, { keywords: ["un deux trois"] }),
  S("k-family", "Family words in French", "k", "First words", "lang.picture", { topics: ["family"] }),
  S("k-body", "Body parts in French", "k", "First words", "lang.picture", { topics: ["body"] }),
  S("k-greetings", "Hello and goodbye in French", "k", "Greetings", "lang.vocab", { topics: ["greetings"] }, { keywords: ["bonjour", "merci"] }),
  S("k-listen", "Listen and choose (colours and animals)", "k", "Listening", "lang.vocab", { topics: ["colors", "animals"], mode: "listen" }),
  S("g1-classroom", "Classroom objects in French", "1", "School", "lang.picture", { topics: ["classroom"] }),
  S("g1-food", "Food in French", "1", "Food", "lang.picture", { topics: ["food"] }),
  S("g1-numbers20", "Numbers to 20 in French", "1", "Numbers", "lang.numbers", { max: 20 }),
  S("g2-days", "Days of the week in French", "2", "Calendar", "lang.vocab", { topics: ["days"] }),
  S("g2-months", "Months in French", "2", "Calendar", "lang.vocab", { topics: ["months"] }),
  S("g2-weather", "Weather in French", "2", "Weather", "lang.picture", { topics: ["weather"] }),
  S("g2-clothes", "Clothes in French", "2", "Clothes", "lang.picture", { topics: ["clothes"] }),
  S("g3-numbers69", "Numbers to 69 in French", "3", "Numbers", "lang.numbers", { max: 69 }),
  S("g3-articles", "le, la or l'? Noun gender", "3", "Grammar basics", "lang.gender", { topics: ["animals", "classroom", "food", "family", "clothes", "house", "body"] }),
  S("g3-house", "Home and rooms in French", "3", "Home", "lang.vocab", { topics: ["house"] }),
  S("g3-match", "Match French words to meanings", "3", "Vocabulary review", "lang.match", { topics: ["animals", "food", "colors", "family"] }),
  S("g4-numbers100", "Numbers 70 to 100 in French", "4", "Numbers", "lang.numbers", { max: 100, min: 60 }),
  S("g4-plurals", "Plural nouns in French", "4", "Grammar basics", "lang.plural", { topics: ["animals", "classroom", "food", "clothes", "nature", "transport", "places", "house", "body", "family"] }),
  S("g4-places", "Places and transport in French", "4", "Town", "lang.vocab", { topics: ["places", "transport"] }),
  S("g4-phrases", "Polite phrases and question words", "4", "Conversation", "lang.vocab", { topics: ["greetings", "questions"] }),
  S("g5-sentences", "Build simple French sentences", "5", "Sentences", "lang.order", { set: "basic" }),
  S("g5-verbs-time", "Action verbs and time words", "5", "Vocabulary", "lang.vocab", { topics: ["actions", "time"] }),
  S("g5-nature", "Nature words in French", "5", "Nature", "lang.vocab", { topics: ["nature", "weather"] }),
  S("g6-present-er", "Présent: regular -er verbs", "6", "Present tense", "lang.conj", { tense: "present", set: "er" }),
  S("g6-present-irre", "Présent: regular -ir and -re verbs", "6", "Present tense", "lang.conj", { tense: "present", set: "irre" }),
  S("g6-adjectives", "Adjective agreement", "6", "Adjectives", "lang.adj", {}),
  S("g7-present-irr", "Présent: être, avoir, aller, faire and more", "7", "Present tense", "lang.conj", { tense: "present", set: "irr" }),
  S("g7-time", "Telling time in French", "7", "Time", "lang.time", {}),
  S("g7-partitive", "du, de la, des (partitive articles)", "7", "Grammar", "lang.cloze", { bank: "partitive" }),
  S("g7-contractions", "au, aux, du, des", "7", "Grammar", "lang.cloze", { bank: "contractions" }),
  S("g8-questions", "Question words in context", "8", "Questions", "lang.cloze", { bank: "questions" }),
  S("g8-questions-neg", "Build questions and negative sentences", "8", "Sentences", "lang.order", { set: "questions" }),
  S("g8-listen", "Listening review (all topics)", "8", "Listening", "lang.vocab", { topics: [], mode: "listen" }),
  S("g9-pc-avoir", "Passé composé with avoir", "9", "Past tenses", "lang.conj", { tense: "pc", set: "avoir" }),
  S("g9-pc-etre", "Passé composé with être", "9", "Past tenses", "lang.conj", { tense: "pc", set: "etre" }),
  S("g9-dialogues", "Read French dialogues", "9", "Reading", "lang.reading", { set: "dialogue" }),
  S("g10-imparfait", "L'imparfait", "10", "Past tenses", "lang.conj", { tense: "imparfait", set: "mix" }),
  S("g10-pc-imp", "Passé composé or imparfait?", "10", "Past tenses", "lang.cloze", { bank: "pcImp" }),
  S("g10-futur", "Le futur simple", "10", "Future", "lang.conj", { tense: "futur", set: "mix" }),
  S("g10-reflexive", "Pronominal verbs (daily routine)", "10", "Present tense", "lang.conj", { tense: "present", set: "refl" }),
  S("g11-obj-pron", "Object pronouns, y and en", "11", "Grammar", "lang.cloze", { bank: "objPron" }),
  S("g11-subjonctif", "Subjonctif présent forms", "11", "Subjunctive", "lang.conj", { tense: "subjonctif", set: "mix" }),
  S("g11-subj-use", "When to use the subjonctif", "11", "Subjunctive", "lang.cloze", { bank: "subjTrig" }),
  S("g12-conditionnel", "Le conditionnel", "12", "Conditional", "lang.conj", { tense: "conditionnel", set: "mix" }),
  S("g12-reading", "Read French passages", "12", "Reading", "lang.reading", { set: "passage" }),
  S("g12-sentences-adv", "Build complex French sentences", "12", "Sentences", "lang.order", { set: "advanced" }),
  S("c-si", "Si clauses", "college", "Conditional", "lang.cloze", { bank: "siClauses" }),
  S("c-idioms", "French idioms", "college", "Idioms & culture", "lang.facts", { bank: "idioms" }),
  S("c-culture", "The French-speaking world", "college", "Idioms & culture", "lang.facts", { bank: "culture" }),
  S("c-translate", "Translate French sentences", "college", "Translation", "lang.translate", {}),
];
