// FreeArithmetic Languages: Spanish (es-MX voice; Latin American vocabulary, Spain variants accepted).
import { parseBank, acceptList, say, strip, cap, L, choose } from "./common.js";

const TAG = "es-MX";
const BANK = parseBank(`
red=rojo
blue=azul
green=verde
yellow=amarillo
black=negro
white=blanco
orange=anaranjado|naranja
purple=morado
brown=marrón|café
pink=rosado|rosa
gray=gris
dog=perro/m
cat=gato/m
bird=pájaro/m
fish=pez/m
horse=caballo/m
cow=vaca/f
pig=cerdo/m
duck=pato/m
rabbit=conejo/m
mouse=ratón/m
lion=león/m
elephant=elefante/m
bear=oso/m
frog=rana/f
monkey=mono/m
snake=serpiente/f
sheep=oveja/f
chicken=gallina/f
tiger=tigre/m
turtle=tortuga/f
mother=madre/f
father=padre/m
brother=hermano/m
sister=hermana/f
grandmother=abuela/f
grandfather=abuelo/m
baby=bebé/m
family=familia/f
son=hijo/m
daughter=hija/f
uncle=tío/m
aunt=tía/f
eye=ojo/m
ear=oreja/f
nose=nariz/f
mouth=boca/f
hand=mano/f
foot=pie/m
arm=brazo/m
leg=pierna/f
tooth=diente/m
head=cabeza/f
hair=pelo|cabello/m
face=cara/f
hello=hola
goodbye=adiós
goodmorning=buenos días
goodafternoon=buenas tardes
goodnight=buenas noches
please=por favor
thanks=gracias
welcome=de nada
yes=sí
no=no
excuse=perdón|con permiso
seeyou=hasta luego
howareyou=¿Cómo estás?
myname=me llamo
nicetomeet=mucho gusto|encantado|encantada
book=libro/m
pencil=lápiz/m
pen=bolígrafo|pluma/m
notebook=cuaderno/m
chair=silla/f
door=puerta/f
paper=papel/m
backpack=mochila/f
ruler=regla/f
computer=computadora|ordenador/f
school=escuela/f
table=mesa/f
window=ventana/f
apple=manzana/f
banana=plátano|banana/m
bread=pan/m
milk=leche/f
water=agua
egg=huevo/m
cheese=queso/m
orange_f=naranja/f
strawberry=fresa/f
grape=uva/f
tomato=tomate/m
carrot=zanahoria/f
potato=papa|patata/f
meat=carne/f
rice=arroz/m
soup=sopa/f
cake=pastel/m
icecream=helado/m
juice=jugo|zumo/m
coffee=café/m
monday=lunes
tuesday=martes
wednesday=miércoles
thursday=jueves
friday=viernes
saturday=sábado
sunday=domingo
january=enero
february=febrero
march=marzo
april=abril
may=mayo
june=junio
july=julio
august=agosto
september=septiembre|setiembre
october=octubre
november=noviembre
december=diciembre
hot=hace calor
cold=hace frío
sunny=hace sol
raining=llueve|está lloviendo
snowing=nieva|está nevando
windy=hace viento
cloudy=está nublado
shirt=camisa/f
pants=pantalones/mp
dress=vestido/m
shoe=zapato/m
sock=calcetín/m
hat=sombrero/m
coat=abrigo/m
scarf=bufanda/f
glove=guante/m
skirt=falda/f
house=casa/f
bed=cama/f
kitchen=cocina/f
bedroom=dormitorio|recámara|habitación/m
bathroom=baño/m
garden=jardín/m
livingroom=sala/f
room=cuarto/m
city=ciudad/f
beach=playa/f
hospital=hospital/m
park=parque/m
store=tienda/f
restaurant=restaurante/m
library=biblioteca/f
street=calle/f
airport=aeropuerto/m
sun=sol/m
moon=luna/f
star=estrella/f
tree=árbol/m
flower=flor/f
sea=mar/m
mountain=montaña/f
river=río/m
sky=cielo/m
car=carro|coche|auto/m
bus=autobús/m
train=tren/m
plane=avión/m
bicycle=bicicleta/f
boat=barco/m
boy=niño/m
girl=niña/f
man=hombre/m
woman=mujer/f
eat=comer
drink=beber|tomar
speak=hablar
sleep=dormir
run=correr
read=leer
write=escribir
play=jugar
sing=cantar
dance=bailar
live=vivir
swim=nadar
today=hoy
tomorrow=mañana
yesterday=ayer
now=ahora
always=siempre
never=nunca
week=semana/f
year=año/m
what=¿qué?
who=¿quién?
where=¿dónde?
when=¿cuándo?
why=¿por qué?
how=¿cómo?
howmany=¿cuántos?
`, "eu");

/* ------------------------------------------------------------ nouns */
const isNoun = (e) => /^(m|f|mp|fp)$/.test(e.g);
const isPluralOnly = (e) => e.g === "mp" || e.g === "fp";
const gOf = (e) => e.g.charAt(0);
const ACC = { "á": "a", "é": "e", "í": "i", "ó": "o", "ú": "u" };
function pluralWord(w) {
  if (/[aeiouáéó]$/.test(w)) return w + "s";
  if (/z$/.test(w)) return w.slice(0, -1) + "ces";
  if (/[áéíóú][ns]$/.test(w)) return w.slice(0, -2) + ACC[w.slice(-2, -1)] + w.slice(-1) + "es";
  if (/s$/.test(w)) return w;
  return w + "es";
}
const pluralOf = (e) => (isPluralOnly(e) ? e.w : e.pl || pluralWord(e.w));
function art(e, mode) {
  const g = gOf(e), pl = isPluralOnly(e) || mode === "defpl";
  if (mode === "indef") return pl ? (g === "m" ? "unos" : "unas") : (g === "m" ? "un" : "una");
  return pl ? (g === "m" ? "los" : "las") : (g === "m" ? "el" : "la");
}
const np = (e, mode) => `${art(e, mode)} ${mode === "defpl" ? pluralOf(e) : e.w}`;
function artSet(e, mode, level) {
  if (mode === "indef") return isPluralOnly(e) || level >= 4 ? ["un", "una", "unos", "unas"] : ["un", "una"];
  if (mode === "defpl") return ["los", "las", "el", "la"];
  return isPluralOnly(e) || level >= 2 ? ["el", "la", "los", "las"] : ["el", "la"];
}
function gTip(e) {
  const w = e.w, g = gOf(e);
  if (w === "mano") return "Watch out: *mano* ends in -o but is feminine: **la mano**.";
  if (["family", "people", "animals"].includes(e.topic) && ["mother", "father", "brother", "sister", "grandmother", "grandfather", "son", "daughter", "uncle", "aunt", "boy", "girl", "man", "woman"].includes(e.id))
    return "For people, the grammatical gender usually matches the person.";
  if (/o$/.test(w) && g === "m") return "Most nouns ending in **-o** are masculine.";
  if (/a$/.test(w) && g === "f") return "Most nouns ending in **-a** are feminine.";
  if (/(dad|ción|sión|tad)$/.test(w)) return "Nouns ending in **-dad**, **-tad** and **-ción** are feminine.";
  if (/es$/.test(w) && isPluralOnly(e)) return "This noun is normally used in the plural.";
  return "Nouns ending in **-e** or a consonant can be either gender, so learn each one together with its article.";
}
function pluralWhy(e) {
  const w = e.w;
  if (/[aeiouáéó]$/.test(w)) return `**${w}** ends in a vowel, so add **-s**.`;
  if (/z$/.test(w)) return `**${w}** ends in -z: change the z to c and add **-es**.`;
  if (/[áéíóú][ns]$/.test(w)) return `**${w}** ends in a consonant, so add **-es**; the written accent is no longer needed because the stress now falls naturally.`;
  if (/s$/.test(w)) return `**${w}** ends in an unstressed -s, so it does not change.`;
  return `**${w}** ends in a consonant, so add **-es**.`;
}
const pluralWrong = (e) => [e.w + "s", e.w + "es", e.w.replace(/z$/, "zes"), strip(e.w) + "es", e.w.replace(/[aeo]$/, "es"), e.w + "ses"];

/* ---------------------------------------------------------- numbers */
const N1 = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince",
  "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco",
  "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const T10 = { 3: "treinta", 4: "cuarenta", 5: "cincuenta", 6: "sesenta", 7: "setenta", 8: "ochenta", 9: "noventa" };
const H100 = { 1: "ciento", 2: "doscientos", 3: "trescientos", 4: "cuatrocientos", 5: "quinientos", 6: "seiscientos", 7: "setecientos", 8: "ochocientos", 9: "novecientos" };
function numWord(n) {
  if (n < 30) return N1[n];
  if (n < 100) return T10[Math.floor(n / 10)] + (n % 10 ? " y " + N1[n % 10] : "");
  if (n === 100) return "cien";
  if (n < 1000) return H100[Math.floor(n / 100)] + (n % 100 ? " " + numWord(n % 100) : "");
  if (n === 1000) return "mil";
  return String(n);
}

/* ------------------------------------------------------------ verbs */
const PRON = ["yo", "tú", "él / ella / usted", "nosotros", "vosotros", "ellos / ellas / ustedes"];
const REFL = ["me", "te", "se", "nos", "os", "se"];
const END = {
  present: { ar: ["o", "as", "a", "amos", "áis", "an"], er: ["o", "es", "e", "emos", "éis", "en"], ir: ["o", "es", "e", "imos", "ís", "en"] },
  preterite: { ar: ["é", "aste", "ó", "amos", "asteis", "aron"], er: ["í", "iste", "ió", "imos", "isteis", "ieron"], ir: ["í", "iste", "ió", "imos", "isteis", "ieron"] },
  imperfect: { ar: ["aba", "abas", "aba", "ábamos", "abais", "aban"], er: ["ía", "ías", "ía", "íamos", "íais", "ían"], ir: ["ía", "ías", "ía", "íamos", "íais", "ían"] },
  subjunctive: { ar: ["e", "es", "e", "emos", "éis", "en"], er: ["a", "as", "a", "amos", "áis", "an"], ir: ["a", "as", "a", "amos", "áis", "an"] },
};
const FUT = ["é", "ás", "á", "emos", "éis", "án"], COND = ["ía", "ías", "ía", "íamos", "íais", "ían"], IMPS = ["ra", "ras", "ra", "ramos", "rais", "ran"];
const STRONG = ["e", "iste", "o", "imos", "isteis", "ieron"];
const TENSES = { present: "present", preterite: "preterite", imperfect: "imperfect", future: "future", conditional: "conditional",
  subjunctive: "present subjunctive", impsubj: "imperfect subjunctive" };

// v: { inf, en, refl, stem: ie|ue|i|jug, yo, pret (strong stem), pretJ, fut, subj (stem), full: { tense: [6] } }
const V = (inf, en, x = {}) => ({ inf, en, ...x });
const VERBS = [
  // regular -ar
  ...[["hablar", "to speak"], ["trabajar", "to work"], ["estudiar", "to study"], ["escuchar", "to listen"], ["cantar", "to sing"], ["bailar", "to dance"],
    ["caminar", "to walk"], ["mirar", "to look at / to watch"], ["comprar", "to buy"], ["cocinar", "to cook"], ["nadar", "to swim"], ["tomar", "to take / to drink"],
    ["llamar", "to call"], ["necesitar", "to need"], ["preparar", "to prepare"], ["viajar", "to travel"], ["ayudar", "to help"], ["limpiar", "to clean"],
    ["enseñar", "to teach"], ["esperar", "to wait / to hope"], ["visitar", "to visit"], ["descansar", "to rest"], ["dibujar", "to draw"], ["ganar", "to win / to earn"],
    ["buscar", "to look for"], ["llegar", "to arrive"], ["tocar", "to touch / to play (an instrument)"], ["pagar", "to pay"], ["practicar", "to practise"]].map(([i, e]) => V(i, e)),
  // regular -er / -ir
  ...[["comer", "to eat"], ["beber", "to drink"], ["aprender", "to learn"], ["correr", "to run"], ["vender", "to sell"], ["comprender", "to understand"],
    ["deber", "to have to / to owe"], ["responder", "to answer"], ["prometer", "to promise"], ["barrer", "to sweep"], ["temer", "to fear"], ["romper", "to break"],
    ["vivir", "to live"], ["escribir", "to write"], ["abrir", "to open"], ["recibir", "to receive"], ["decidir", "to decide"], ["subir", "to go up"],
    ["compartir", "to share"], ["asistir", "to attend"], ["permitir", "to allow"], ["describir", "to describe"], ["discutir", "to discuss / to argue"], ["sufrir", "to suffer"]].map(([i, e]) => V(i, e)),
  // irregular and stem-changing
  V("ser", "to be (identity, origin)", { irr: 1, full: { present: ["soy", "eres", "es", "somos", "sois", "son"], preterite: ["fui", "fuiste", "fue", "fuimos", "fuisteis", "fueron"],
    imperfect: ["era", "eras", "era", "éramos", "erais", "eran"], subjunctive: ["sea", "seas", "sea", "seamos", "seáis", "sean"] } }),
  V("estar", "to be (location, state)", { irr: 1, pret: "estuv", full: { present: ["estoy", "estás", "está", "estamos", "estáis", "están"],
    subjunctive: ["esté", "estés", "esté", "estemos", "estéis", "estén"] } }),
  V("ir", "to go", { irr: 1, full: { present: ["voy", "vas", "va", "vamos", "vais", "van"], preterite: ["fui", "fuiste", "fue", "fuimos", "fuisteis", "fueron"],
    imperfect: ["iba", "ibas", "iba", "íbamos", "ibais", "iban"], subjunctive: ["vaya", "vayas", "vaya", "vayamos", "vayáis", "vayan"] } }),
  V("tener", "to have", { irr: 1, stem: "ie", yo: "tengo", pret: "tuv", fut: "tendr" }),
  V("hacer", "to do / to make", { irr: 1, yo: "hago", pret: "hic", fut: "har" }),
  V("poder", "to be able to", { irr: 1, stem: "ue", pret: "pud", fut: "podr" }),
  V("querer", "to want", { irr: 1, stem: "ie", pret: "quis", fut: "querr" }),
  V("decir", "to say / to tell", { irr: 1, stem: "i", yo: "digo", pret: "dij", pretJ: 1, fut: "dir" }),
  V("venir", "to come", { irr: 1, stem: "ie", yo: "vengo", pret: "vin", fut: "vendr" }),
  V("poner", "to put", { irr: 1, yo: "pongo", pret: "pus", fut: "pondr" }),
  V("salir", "to go out / to leave", { irr: 1, yo: "salgo", fut: "saldr" }),
  V("saber", "to know (facts)", { irr: 1, yo: "sé", pret: "sup", fut: "sabr", subj: "sep" }),
  V("dar", "to give", { irr: 1, full: { present: ["doy", "das", "da", "damos", "dais", "dan"], preterite: ["di", "diste", "dio", "dimos", "disteis", "dieron"],
    subjunctive: ["dé", "des", "dé", "demos", "deis", "den"] } }),
  V("ver", "to see", { irr: 1, yo: "veo", full: { present: ["veo", "ves", "ve", "vemos", "veis", "ven"], preterite: ["vi", "viste", "vio", "vimos", "visteis", "vieron"],
    imperfect: ["veía", "veías", "veía", "veíamos", "veíais", "veían"] } }),
  V("conocer", "to know (people, places)", { irr: 1, yo: "conozco" }),
  V("traer", "to bring", { irr: 1, yo: "traigo", pret: "traj", pretJ: 1 }),
  V("pensar", "to think", { irr: 1, stem: "ie" }),
  V("volver", "to return", { irr: 1, stem: "ue" }),
  V("dormir", "to sleep", { irr: 1, stem: "ue" }),
  V("pedir", "to ask for / to order", { irr: 1, stem: "i" }),
  V("jugar", "to play (a game or sport)", { irr: 1, stem: "jug" }),
  V("empezar", "to begin", { irr: 1, stem: "ie" }),
  V("entender", "to understand", { irr: 1, stem: "ie" }),
  V("preferir", "to prefer", { irr: 1, stem: "ie" }),
  V("servir", "to serve", { irr: 1, stem: "i" }),
  V("contar", "to count / to tell", { irr: 1, stem: "ue" }),
  V("encontrar", "to find", { irr: 1, stem: "ue" }),
  V("cerrar", "to close", { irr: 1, stem: "ie" }),
  V("repetir", "to repeat", { irr: 1, stem: "i" }),
  V("almorzar", "to have lunch", { irr: 1, stem: "ue" }),
  // reflexive
  V("levantarse", "to get up", { refl: 1 }), V("ducharse", "to shower", { refl: 1 }), V("lavarse", "to wash (oneself)", { refl: 1 }),
  V("bañarse", "to bathe", { refl: 1 }), V("peinarse", "to comb one's hair", { refl: 1 }), V("cepillarse", "to brush (one's teeth/hair)", { refl: 1 }),
  V("llamarse", "to be called", { refl: 1 }), V("quedarse", "to stay", { refl: 1 }),
  V("despertarse", "to wake up", { refl: 1, irr: 1, stem: "ie" }), V("acostarse", "to go to bed", { refl: 1, irr: 1, stem: "ue" }),
  V("vestirse", "to get dressed", { refl: 1, irr: 1, stem: "i" }), V("sentarse", "to sit down", { refl: 1, irr: 1, stem: "ie" }),
  V("divertirse", "to have fun", { refl: 1, irr: 1, stem: "ie" }),
];
const VERB = Object.fromEntries(VERBS.map((v) => [v.inf, v]));
const baseOf = (v) => (v.refl ? v.inf.slice(0, -2) : v.inf);
const clsOf = (v) => baseOf(v).slice(-2);
const stemOf = (v) => baseOf(v).slice(0, -2);
function lastRepl(s, from, to) { const i = s.lastIndexOf(from); return i < 0 ? s : s.slice(0, i) + to + s.slice(i + from.length); }
function bootStem(stem, type) {
  if (type === "ie") return lastRepl(stem, "e", "ie");
  if (type === "ue") return lastRepl(stem, "o", "ue");
  if (type === "i") return lastRepl(stem, "e", "i");
  if (type === "jug") return lastRepl(stem, "u", "ue");
  return stem;
}
// -ir stem changers in the preterite (3rd person) and the nosotros/vosotros subjunctive: e -> i, o -> u.
const narrowStem = (stem, type) => (type === "ue" ? lastRepl(stem, "o", "u") : type === "ie" || type === "i" ? lastRepl(stem, "e", "i") : stem);
// c -> qu, g -> gu, z -> c before e (spelling change in -ar verbs).
const softE = (stem) => stem.replace(/c$/, "qu").replace(/g$/, "gu").replace(/z$/, "c");
const BOOT = [0, 1, 2, 5];
function bare(v, tense, p) {
  if (v.full && v.full[tense]) return v.full[tense][p];
  const cls = clsOf(v), stem = stemOf(v), base = baseOf(v);
  switch (tense) {
    case "present":
      if (p === 0 && v.yo) return v.yo;
      return (BOOT.includes(p) && v.stem ? bootStem(stem, v.stem) : stem) + END.present[cls][p];
    case "preterite":
      if (v.pret) {
        if (v.inf === "hacer" && p === 2) return "hizo";
        return v.pret + (p === 5 && v.pretJ ? "eron" : STRONG[p]);
      }
      if (cls === "ar" && p === 0) return softE(stem) + "é";
      if (cls === "ir" && v.stem && (p === 2 || p === 5)) return narrowStem(stem, v.stem) + END.preterite.ir[p];
      return stem + END.preterite[cls][p];
    case "imperfect": return stem + END.imperfect[cls][p];
    case "future": return (v.fut || base) + FUT[p];
    case "conditional": return (v.fut || base) + COND[p];
    case "subjunctive": {
      let s;
      if (v.subj) s = v.subj;
      else if (v.yo) s = v.yo.slice(0, -1);
      else if (v.stem) s = BOOT.includes(p) ? bootStem(stem, v.stem) : cls === "ir" ? narrowStem(stem, v.stem) : stem;
      else s = stem;
      if (cls === "ar") s = softE(s);
      return s + END.subjunctive[cls][p];
    }
    case "impsubj": {
      const b = bare(v, "preterite", 5).slice(0, -3);
      const bb = p === 3 ? b.replace(/([aeiou])([^aeiou]*)$/, (m0, vw, rest) => ({ a: "á", e: "é", i: "í", o: "ó", u: "ú" }[vw] + rest)) : b;
      return bb + IMPS[p];
    }
  }
  throw new Error("tense " + tense);
}
const conj = (v, tense, p) => (v.refl ? REFL[p] + " " : "") + bare(v, tense, p);
const isRegular = (v) => !v.irr;

/* ------------------------------------------------------- adjectives */
const A = (base, en, kind, cop = "ser", forms) => ({ base, en, kind, cop, forms });
const ADJS = [
  A("grande", "big", "thing"), A("pequeño", "small", "any"), A("nuevo", "new", "thing"), A("rojo", "red", "thing"), A("blanco", "white", "thing"),
  A("negro", "black", "thing"), A("alto", "tall", "being"), A("bajo", "short", "being"), A("simpático", "nice", "being"), A("cansado", "tired", "being", "estar"),
  A("contento", "happy", "being", "estar"), A("azul", "blue", "thing"), A("bonito", "pretty", "any"), A("viejo", "old", "any"), A("triste", "sad", "being", "estar"),
  A("inteligente", "intelligent", "being"), A("divertido", "fun", "being"), A("verde", "green", "thing"), A("amarillo", "yellow", "thing"),
  A("trabajador", "hard-working", "being"), A("español", "Spanish", "being"), A("feliz", "happy", "being", "estar"), A("caro", "expensive", "thing"),
  A("barato", "cheap", "thing"), A("fácil", "easy", "thing"), A("difícil", "difficult", "thing"), A("interesante", "interesting", "thing"), A("gris", "gray", "thing"),
];
function agree(adj, g, pl) {
  if (adj.forms) return adj.forms[(g === "f" ? 1 : 0) + (pl ? 2 : 0)];
  const b = adj.base;
  if (/o$/.test(b)) return b.slice(0, -1) + (g === "f" ? "a" : "o") + (pl ? "s" : "");
  if (/e$/.test(b)) return pl ? b + "s" : b;
  if (/z$/.test(b)) return pl ? b.slice(0, -1) + "ces" : b;
  if (/(dor|ol)$/.test(b)) return g === "f" ? b + (pl ? "as" : "a") : b + (pl ? "es" : "");
  return pl ? b.replace(/í(.)$/, "i$1").replace(/ú(.)$/, "u$1") + "es" : b;
}
const adjForms = (adj) => [...new Set([agree(adj, "m", false), agree(adj, "f", false), agree(adj, "m", true), agree(adj, "f", true)])];
const AN = (w, pl, g, en, kind) => ({ w, pl, g, en, kind });
const ADJ_NOUNS = [
  AN("libro", "libros", "m", "book", "thing"), AN("casa", "casas", "f", "house", "thing"), AN("carro", "carros", "m", "car", "thing"),
  AN("mesa", "mesas", "f", "table", "thing"), AN("camisa", "camisas", "f", "shirt", "thing"), AN("vestido", "vestidos", "m", "dress", "thing"),
  AN("lápiz", "lápices", "m", "pencil", "thing"), AN("flor", "flores", "f", "flower", "thing"), AN("ciudad", "ciudades", "f", "city", "thing"),
  AN("mochila", "mochilas", "f", "backpack", "thing"), AN("niño", "niños", "m", "boy", "being"), AN("niña", "niñas", "f", "girl", "being"),
  AN("hombre", "hombres", "m", "man", "being"), AN("mujer", "mujeres", "f", "woman", "being"), AN("profesor", "profesores", "m", "teacher (male)", "being"),
  AN("profesora", "profesoras", "f", "teacher (female)", "being"), AN("abuela", "abuelas", "f", "grandmother", "being"), AN("hermano", "hermanos", "m", "brother", "being"),
  AN("perro", "perros", "m", "dog", "both"), AN("gata", "gatas", "f", "cat (female)", "both"),
];
function adjSentence(noun, adj, pl, form) {
  const a = pl ? (noun.g === "f" ? "Las" : "Los") : (noun.g === "f" ? "La" : "El");
  const cop = adj.cop === "estar" ? (pl ? "están" : "está") : (pl ? "son" : "es");
  const pre = `${a} ${pl ? noun.pl : noun.w} ${cop}`;
  return { pre, full: `${pre} ${form}.` };
}
function agreeWhy(adj, g, pl) {
  const b = adj.base, f = agree(adj, g, pl);
  const need = `${g === "f" ? "feminine" : "masculine"} ${pl ? "plural" : "singular"}`;
  if (/o$/.test(b)) return `Adjectives ending in **-o** have four forms (-o, -a, -os, -as). We need the ${need}: **${f}**.`;
  if (/e$/.test(b)) return `Adjectives ending in **-e** do not change for gender; add **-s** for plural. We need the ${need}: **${f}**.`;
  if (/(dor|ol)$/.test(b)) return `Adjectives ending in **-dor** and nationalities like *español* add **-a** for feminine and **-es / -as** for plural. We need the ${need}: **${f}**.`;
  if (/z$/.test(b)) return `Adjectives ending in **-z** do not change for gender; in the plural z becomes c + **-es**. We need the ${need}: **${f}**.`;
  return `Adjectives ending in a consonant do not change for gender; add **-es** for plural. We need the ${need}: **${f}**.`;
}

/* ---------------------------------------------------------------- time */
function timePhrase(h, m) {
  const H = m > 30 ? (h % 12) + 1 : h;
  let s = H === 1 ? "Es la una" : `Son las ${numWord(H)}`;
  if (m === 15) s += " y cuarto";
  else if (m === 30) s += " y media";
  else if (m === 45) s += " menos cuarto";
  else if (m > 0 && m < 30) s += " y " + numWord(m);
  else if (m > 30) s += " menos " + numWord(60 - m);
  return s + ".";
}
function timeSteps(h, m) {
  const out = [];
  const H = m > 30 ? (h % 12) + 1 : h;
  out.push(H === 1 ? "For one o'clock, use the singular: **Es la una**." : `For every hour except one, use the plural: **Son las ${numWord(H)}**.`);
  if (m > 30) out.push(`After half past, Spanish names the *next* hour and subtracts with **menos**: ${60 - m} minutes to ${H}.`);
  else if (m > 0) out.push(m === 15 ? "Quarter past is **y cuarto**." : m === 30 ? "Half past is **y media**." : `Add the minutes with **y**: y ${numWord(m)}.`);
  return out;
}

/* ------------------------------------------------------------- lessons */
const PERSON_TABLE = (v, tense) => PRON.map((pr, p) => `${pr.split(" / ")[0]} **${conj(v, tense, p)}**`).join(", ");
const TENSE_LESSON = {
  present: `# The present tense (regular verbs)\n\nSpanish verbs are listed in the infinitive, which ends in **-ar**, **-er** or **-ir**. Remove that ending to find the **stem**, then add an ending that tells you *who* does the action.\n\n-ar (hablar): hablo, hablas, habla, hablamos, habláis, hablan\n-er (comer): como, comes, come, comemos, coméis, comen\n-ir (vivir): vivo, vives, vive, vivimos, vivís, viven\n\nBecause the ending already shows the subject, Spanish often leaves the pronoun out: *Hablo español* means "I speak Spanish."\n\n-er and -ir endings are identical except for **nosotros** (-emos / -imos) and **vosotros** (-éis / -ís). Vosotros (you all, informal) is used in Spain; Latin America uses **ustedes** for every plural "you".`,
  irr: `# Common irregular verbs in the present\n\nThe most useful verbs are also the most irregular, so it pays to learn them as whole tables.\n\nser: soy, eres, es, somos, sois, son\nestar: estoy, estás, está, estamos, estáis, están\nir: voy, vas, va, vamos, vais, van\ntener: tengo, tienes, tiene, tenemos, tenéis, tienen\n\nMany verbs are irregular only in the **yo** form: hago (hacer), pongo (poner), salgo (salir), traigo (traer), conozco (conocer), sé (saber), veo (ver), doy (dar). Verbs like tener, venir and decir add a stem change on top: tengo / tienes, vengo / vienes, digo / dices.`,
  stem: `# Stem-changing ("boot") verbs\n\nIn some verbs the stressed vowel of the stem changes in the present: **e → ie** (pensar: pienso), **o → ue** (poder: puedo), **e → i** (pedir: pido). Jugar is unique: **u → ue** (juego).\n\nThe change happens in yo, tú, él and ellos, but **not** in nosotros and vosotros. If you write the forms in a 2 × 3 grid, the changed forms make the shape of a boot:\n\npienso | pensamos\npiensas | pensáis\npiensa | piensan\n\nThe endings stay completely regular; only the stem vowel moves.`,
  refl: `# Reflexive verbs\n\nA reflexive verb describes an action you do to yourself: *levantarse* (to get up, literally "to raise oneself"), *lavarse* (to wash oneself). The infinitive ends in **-se**.\n\nConjugate the verb normally and put the matching **reflexive pronoun** in front:\n\nme levanto, te levantas, se levanta, nos levantamos, os levantáis, se levantan\n\nMany daily-routine verbs are reflexive: despertarse (ie), ducharse, vestirse (i), acostarse (ue). Stem changes work exactly as in non-reflexive verbs: *me despierto, nos despertamos*.`,
  preterite: `# The preterite (simple past)\n\nThe preterite tells about actions that are **completed** at a definite moment: *Ayer comí paella* (Yesterday I ate paella).\n\n-ar (hablar): hablé, hablaste, habló, hablamos, hablasteis, hablaron\n-er / -ir (comer, vivir): comí, comiste, comió, comimos, comisteis, comieron\n\nWatch the accents: *hablo* (I speak) and *habló* (he spoke) differ only in stress. Verbs ending in -car, -gar and -zar change spelling in the yo form to keep their sound: busqué, llegué, empecé.`,
  pretirr: `# Irregular preterites\n\nMany common verbs have a special preterite stem and unstressed endings (no accents): -e, -iste, -o, -imos, -isteis, -ieron.\n\ntener → tuv-: tuve, tuviste, tuvo...  estar → estuv-  poder → pud-  poner → pus-  saber → sup-  querer → quis-  venir → vin-  hacer → hic- (él **hizo**)\n\nStems ending in **j** drop the i in the ellos form: dijeron, trajeron. **Ser** and **ir** share the same preterite (fui, fuiste, fue...), and dar / ver use small regular-looking forms without accents: di, dio; vi, vio. -ir stem-changers change e → i and o → u in él and ellos: pidió, durmieron.`,
  imperfect: `# The imperfect\n\nThe imperfect describes the past as a background: what *was happening*, what *used to happen*, and how things *were*.\n\n-ar (hablar): hablaba, hablabas, hablaba, hablábamos, hablabais, hablaban\n-er / -ir (comer): comía, comías, comía, comíamos, comíais, comían\n\nOnly three verbs are irregular: **ser** (era...), **ir** (iba...) and **ver** (veía...). Stem-changing verbs are completely regular here: *pensaba, podía, dormía*.`,
  future: `# The simple future\n\nThe future is the easiest tense to build: add the endings to the **whole infinitive**. All three verb groups share the same endings.\n\n-é, -ás, -á, -emos, -éis, -án → hablaré, comerás, vivirá\n\nA few verbs use a shortened stem, but the endings never change: tendr- (tener), vendr- (venir), pondr- (poner), saldr- (salir), podr- (poder), sabr- (saber), querr- (querer), har- (hacer), dir- (decir).\n\nIn everyday speech Spanish also uses *ir a* + infinitive (voy a comer) for plans.`,
  conditional: `# The conditional\n\nThe conditional means "would": *Me gustaría viajar* (I would like to travel). Like the future, it uses the **whole infinitive** (or the same irregular stem) plus one set of endings:\n\n-ía, -ías, -ía, -íamos, -íais, -ían → hablaría, comerías, viviría\n\nIrregular stems are exactly the future ones: tendría, haría, podría, diría, saldría.\n\nUse it for polite requests (¿Podría ayudarme?), hypothetical results (Si tuviera tiempo, leería más) and the future seen from the past (Dijo que vendría).`,
  subjunctive: `# The present subjunctive\n\nThe subjunctive expresses wishes, doubts, emotions and things that are not (yet) real: *Quiero que vengas*.\n\nTo form it, take the **yo** form of the present, drop the -o, and add the "opposite" vowel endings:\n\n-ar verbs → -e: hable, hables, hable, hablemos, habléis, hablen\n-er / -ir verbs → -a: coma, comas...; viva, vivas...\n\nBecause it starts from yo, irregular yo forms carry over: tengo → tenga, hago → haga, conozco → conozca. Spelling changes keep the sound: busque, llegue, empiece. Only a few verbs are fully irregular: sea, esté, vaya, dé, sepa.`,
  impsubj: `# The imperfect subjunctive\n\nUse it where the subjunctive is needed in the past or in hypotheses: *Quería que vinieras*, *Si tuviera dinero...*\n\nTake the **ellos** form of the preterite, remove -ron, and add: -ra, -ras, -ra, -ramos, -rais, -ran.\n\nhablaron → hablara; comieron → comiera; tuvieron → tuviera; fueron → fuera\n\nThe nosotros form always takes a written accent on the vowel before the ending: habláramos, tuviéramos, fuéramos. Any irregularity in the preterite carries over automatically, which is why this tense is easier than it looks.`,
};
const TENSE_HINT = {
  present: "Present endings: -ar: -o, -as, -a, -amos, -áis, -an; -er: -o, -es, -e, -emos, -éis, -en; -ir: -o, -es, -e, -imos, -ís, -en.",
  preterite: "Preterite endings: -ar: -é, -aste, -ó, -amos, -asteis, -aron; -er/-ir: -í, -iste, -ió, -imos, -isteis, -ieron.",
  imperfect: "Imperfect endings: -ar: -aba, -abas, -aba, -ábamos, -abais, -aban; -er/-ir: -ía, -ías, -ía, -íamos, -íais, -ían.",
  future: "Future: whole infinitive (or irregular stem) + -é, -ás, -á, -emos, -éis, -án.",
  conditional: "Conditional: whole infinitive (or irregular stem) + -ía, -ías, -ía, -íamos, -íais, -ían.",
  subjunctive: "Subjunctive: yo form minus -o, then -ar verbs take -e endings and -er/-ir verbs take -a endings.",
  impsubj: "Imperfect subjunctive: ellos preterite minus -ron, then -ra, -ras, -ra, -ramos, -rais, -ran.",
};
function conjSteps(v, tense, p, pron) {
  const form = conj(v, tense, p), pr = PRON[p].split(" / ")[0], who = pron || pr;
  const out = [];
  if (v.refl) out.push(`**${v.inf}** is reflexive: the pronoun **${REFL[p]}** goes before the verb for ${pr}.`);
  if (!v.irr) {
    const cls = clsOf(v), stem = stemOf(v);
    if (tense === "future" || tense === "conditional") out.push(`Keep the whole infinitive **${baseOf(v)}** and add the ending **-${(tense === "future" ? FUT : COND)[p]}**.`);
    else if (tense === "impsubj") out.push(`Ellos preterite: **${bare(v, "preterite", 5)}** → remove -ron → add **-${IMPS[p]}**${p === 3 ? " (with an accent on the vowel before it)" : ""}.`);
    else {
      const ending = bare(v, tense, p).slice(stem.length);
      out.push(`**${baseOf(v)}** is a regular -${cls} verb. Stem: **${stem}-**.`);
      if (/[cgz]$/.test(stem) && cls === "ar" && (tense === "subjunctive" || (tense === "preterite" && p === 0)))
        out.push(`Before **e**, ${stem.slice(-1)} changes to ${softE(stem.slice(-1))} to keep the sound: ${bare(v, tense, p)}.`);
      else out.push(`The ending for **${pr}** is **-${ending}**: ${stem} + ${ending} = ${bare(v, tense, p)}.`);
    }
  } else {
    if (v.stem && (tense === "present" || tense === "subjunctive")) out.push(`**${baseOf(v)}** is a stem-changing verb (${{ ie: "e → ie", ue: "o → ue", i: "e → i", jug: "u → ue" }[v.stem]}).`);
    out.push(`**${baseOf(v)}** is irregular in the ${TENSES[tense]}. Learn the whole table: ${PERSON_TABLE(v, tense)}.`);
  }
  out.push(`${who} → **${form}** ${say(TAG, `${tense === "subjunctive" || tense === "impsubj" ? "que " : ""}${who} ${form}`)}`);
  return out;
}

/* ----------------------------------------------------- hand-written banks */
const CLOZE = {
  serEstar: { prompt: "Choose the correct form of **ser** or **estar**.", hint: "Ser: identity, origin, profession, time, what something is made of. Estar: location, feelings, temporary states, -ando/-iendo.",
    lesson: `# Ser or estar?\n\nSpanish has two verbs for "to be". **Ser** answers *what / who is it?*: identity, origin, profession, personality, time and dates, material. **Estar** answers *where / how is it right now?*: location, feelings, health and temporary conditions, and the progressive (estoy comiendo).\n\nser: soy, eres, es, somos, sois, son\nestar: estoy, estás, está, estamos, estáis, están\n\nA useful memory trick: *How you feel and where you are, that is when you use estar.*\n\nSome adjectives change meaning: *Es aburrido* (he is boring) vs *Está aburrido* (he is bored). Events are located with ser: *La fiesta es en mi casa.*`,
    items: [
      ["Mi madre ___ profesora.", "es", ["está", "son", "estás"], "My mother is a teacher.", "Professions use **ser**."],
      ["Hoy yo ___ muy cansado.", "estoy", ["soy", "está", "es"], "Today I am very tired.", "Feelings and temporary states use **estar**."],
      ["Nosotros ___ de Colombia.", "somos", ["estamos", "son", "están"], "We are from Colombia.", "Origin uses **ser**."],
      ["La biblioteca ___ cerca del parque.", "está", ["es", "están", "son"], "The library is near the park.", "The location of a place or thing uses **estar**."],
      ["¿Qué hora ___?", "es", ["está", "son", "estás"], "What time is it?", "Telling the time uses **ser**."],
      ["Mis hermanos ___ altos y simpáticos.", "son", ["están", "es", "somos"], "My brothers are tall and nice.", "Lasting characteristics use **ser**."],
      ["Tú ___ en la cocina, ¿verdad?", "estás", ["eres", "está", "es"], "You are in the kitchen, right?", "Where someone is uses **estar**."],
      ["Yo ___ estudiante de español.", "soy", ["estoy", "es", "está"], "I am a student of Spanish.", "Identity and occupation use **ser**."],
      ["La sopa ___ fría; voy a calentarla.", "está", ["es", "son", "están"], "The soup is cold; I'm going to heat it up.", "The condition of something right now uses **estar**."],
      ["Ana ___ enferma hoy y no va a la escuela.", "está", ["es", "son", "estoy"], "Ana is sick today and isn't going to school.", "Health and temporary conditions use **estar**."],
      ["Ustedes ___ hablando muy rápido.", "están", ["son", "es", "está"], "You are speaking very fast.", "The progressive (-ando / -iendo) always uses **estar**."],
      ["El examen ___ el lunes.", "es", ["está", "son", "están"], "The exam is on Monday.", "Dates and when an event happens use **ser**."],
      ["Este reloj ___ de oro.", "es", ["está", "son", "estás"], "This watch is made of gold.", "Material (what something is made of) uses **ser**."],
      ["El café ___ para mi abuelo.", "es", ["está", "son", "están"], "The coffee is for my grandfather.", "Who something is for uses **ser**."],
      ["La fiesta ___ en mi casa el sábado.", "es", ["está", "son", "estoy"], "The party is at my house on Saturday.", "Where an *event* takes place uses **ser** (objects and people use estar)."],
      ["¡Qué elegante ___ tú hoy con ese traje!", "estás", ["eres", "es", "son"], "How elegant you look today in that suit!", "**Estar** + adjective can mean how someone looks or seems right now."],
    ] },
  porPara: { prompt: "Choose **por** or **para**.", hint: "Para: destination, purpose, recipient, deadline, opinion. Por: through, cause, exchange, duration, means, parts of the day.",
    lesson: `# Por or para?\n\nBoth often translate as "for", but they look at a situation from different sides.\n\n**Para** points forward to a goal: destination (*para México*), purpose (*para aprender*), recipient (*para ti*), deadline (*para el viernes*), opinion (*para mí*).\n\n**Por** looks at the cause or the path: movement through (*por el parque*), reason (*por la lluvia*), exchange or price (*por diez dólares*), duration (*por dos horas*), means (*por teléfono*), parts of the day (*por la mañana*), and the agent of a passive (*escrito por...*).\n\nA quick test: if you can say "in order to" or "headed for", use para. If you can say "because of", "through" or "in exchange for", use por.`,
    items: [
      ["Este regalo es ___ ti.", "para", ["por"], "This gift is for you.", "The recipient of something takes **para**."],
      ["Caminamos ___ el parque.", "por", ["para"], "We walk through the park.", "Movement through or along a place takes **por**."],
      ["Estudio ___ ser médica.", "para", ["por"], "I study (in order) to become a doctor.", "Purpose (in order to) takes **para**."],
      ["Gracias ___ tu ayuda.", "por", ["para"], "Thanks for your help.", "Gratitude and the reason for it take **por**."],
      ["Salimos ___ Lima mañana.", "para", ["por"], "We leave for Lima tomorrow.", "Destination takes **para**."],
      ["Pagué diez dólares ___ el libro.", "por", ["para"], "I paid ten dollars for the book.", "Exchange and price take **por**."],
      ["La tarea es ___ el viernes.", "para", ["por"], "The homework is due Friday.", "A deadline takes **para**."],
      ["Hablo con mi abuela ___ teléfono.", "por", ["para"], "I talk with my grandmother on the phone.", "Means of communication takes **por**."],
      ["Corro ___ la mañana.", "por", ["para"], "I run in the morning.", "Parts of the day (por la mañana / tarde / noche) take **por**."],
      ["___ mí, el español es fácil.", "Para", ["Por"], "For me, Spanish is easy.", "Giving an opinion (para mí) takes **para**."],
      ["Estuve en Madrid ___ tres semanas.", "por", ["para"], "I was in Madrid for three weeks.", "Duration takes **por**."],
      ["No fui a la fiesta ___ la lluvia.", "por", ["para"], "I didn't go to the party because of the rain.", "Cause or reason takes **por**."],
      ["Necesito una mesa ___ la cocina.", "para", ["por"], "I need a table for the kitchen.", "The intended use of something takes **para**."],
      ["La novela fue escrita ___ una autora chilena.", "por", ["para"], "The novel was written by a Chilean author.", "The agent in a passive sentence takes **por**."],
    ] },
  pretImp: { prompt: "Preterite or imperfect? Choose the verb form.", showEn: true, hint: "Completed events at a definite time → preterite. Background, habits, descriptions, age and time → imperfect.",
    lesson: `# Preterite or imperfect?\n\nThink of a film. The **imperfect** is the scenery and the background music: what was going on, what used to happen, descriptions, age, time and weather. The **preterite** is the action on screen: events that happened and finished.\n\nClue words for the preterite: *ayer, anoche, el año pasado, de repente, una vez*.\nClue words for the imperfect: *siempre, todos los días, mientras, de niño, cuando era joven*.\n\nOften both appear in one sentence: an action in progress (imperfect) is interrupted by an event (preterite). *Yo leía cuando sonó el teléfono.*`,
    items: [
      ["Cuando era niña, ___ en el campo.", "vivía", ["viví", "vivió", "vivíamos"], "When I was a girl, I lived in the countryside.", "A background situation in childhood takes the **imperfect**."],
      ["Ayer ___ una carta a mi tía.", "escribí", ["escribía", "escribió", "escribíamos"], "Yesterday I wrote a letter to my aunt.", "A completed action at a definite time (*ayer*) takes the **preterite**."],
      ["Todos los veranos, mi familia ___ a la playa.", "iba", ["fue", "fueron", "íbamos"], "Every summer, my family used to go to the beach.", "A repeated habit (*todos los veranos*) takes the **imperfect**."],
      ["Anoche ___ una película muy buena.", "vimos", ["veíamos", "vieron", "vio"], "Last night we saw a very good film.", "A single completed event (*anoche*) takes the **preterite**."],
      ["___ las ocho cuando llegó el tren.", "Eran", ["Fueron", "Fue", "Era"], "It was eight o'clock when the train arrived.", "Time in the past is always **imperfect** (and *las ocho* is plural)."],
      ["Yo leía cuando el teléfono ___.", "sonó", ["sonaba", "sonaron", "sonábamos"], "I was reading when the phone rang.", "The event that interrupts takes the **preterite**."],
      ["La casa ___ grande y tenía un jardín precioso.", "era", ["fue", "eran", "estuvo"], "The house was big and had a lovely garden.", "Descriptions in the past take the **imperfect**."],
      ["El año pasado ___ a Perú por primera vez.", "viajé", ["viajaba", "viajó", "viajábamos"], "Last year I travelled to Peru for the first time.", "A single completed trip (*el año pasado, por primera vez*) takes the **preterite**."],
      ["En 2010, mis abuelos ___ una tienda nueva.", "abrieron", ["abrían", "abrió", "abría"], "In 2010 my grandparents opened a new store.", "A completed event at a specific date takes the **preterite**."],
      ["De repente, ___ a llover.", "empezó", ["empezaba", "empezaron", "empezábamos"], "Suddenly it started to rain.", "*De repente* signals a sudden, completed event: **preterite**."],
      ["Mi abuela ___ setenta años cuando aprendió a nadar.", "tenía", ["tuvo", "tenían", "tuve"], "My grandmother was seventy when she learned to swim.", "Age in the past takes the **imperfect**."],
      ["Siempre ___ cereal en el desayuno cuando era pequeño.", "comía", ["comí", "comió", "comieron"], "I always used to eat cereal for breakfast when I was little.", "*Siempre* + habit takes the **imperfect**."],
      ["Mientras mi padre cocinaba, nosotros ___ la tele.", "mirábamos", ["miramos", "miraron", "miraba"], "While my father was cooking, we were watching TV.", "Two actions in progress at the same time (*mientras*) take the **imperfect**."],
      ["El sábado pasado ___ al fútbol tres horas.", "jugamos", ["jugábamos", "jugaron", "jugaba"], "Last Saturday we played football for three hours.", "A completed action with a clear time limit takes the **preterite**."],
    ] },
  subjTrig: { prompt: "Subjunctive or indicative? Choose the verb form.", showEn: true, hint: "Wishes, emotions, doubt, purpose (para que) and future time after cuando take the subjunctive. Certainty and belief take the indicative.",
    lesson: `# When to use the subjunctive\n\nThe subjunctive usually appears in a second clause introduced by **que**, when the first clause expresses something that colours reality rather than stating it.\n\n**W**ishes: quiero que, espero que, ojalá\n**E**motions: me alegro de que, siento que\n**D**oubt and denial: dudo que, no creo que\n**I**mpersonal opinions: es importante que, es necesario que\n**R**ecommendations: recomiendo que, te pido que\n\nCertainty takes the normal indicative: *Sé que*, *Creo que*, *Es verdad que*. After *cuando* the subjunctive is used for future events (*cuando llegue*), and *para que* always takes it.\n\nIf both clauses have the same subject, use an infinitive instead: *Quiero ir* (not *quiero que yo vaya*).`,
    items: [
      ["Quiero que tú ___ conmigo.", "vengas", ["vienes", "venir", "vendrás"], "I want you to come with me.", "A wish about someone else (*quiero que*) takes the **subjunctive**."],
      ["Es importante que nosotros ___ temprano.", "lleguemos", ["llegamos", "llegar", "llegaremos"], "It's important that we arrive early.", "An impersonal opinion (*es importante que*) takes the **subjunctive**."],
      ["Creo que ella ___ razón.", "tiene", ["tenga", "tener", "tengamos"], "I think she is right.", "A positive belief (*creo que*) takes the **indicative**."],
      ["No creo que ellos ___ hoy.", "vengan", ["vienen", "venir", "vinieron"], "I don't think they're coming today.", "Doubt or denial (*no creo que*) takes the **subjunctive**."],
      ["Ojalá que ___ sol mañana.", "haga", ["hace", "hacer", "hizo"], "I hope it's sunny tomorrow.", "*Ojalá* always takes the **subjunctive**."],
      ["Sé que tú ___ la verdad.", "dices", ["digas", "decir", "diga"], "I know you are telling the truth.", "*Sé que* states a fact: **indicative**."],
      ["Te llamaré cuando ___ a casa.", "llegue", ["llego", "llegar", "llegué"], "I'll call you when I get home.", "*Cuando* + a future event takes the **subjunctive**."],
      ["Busco un apartamento que ___ cerca del trabajo.", "esté", ["está", "estar", "estuvo"], "I'm looking for an apartment that is close to work.", "Something not yet known to exist takes the **subjunctive**."],
      ["Es verdad que el museo ___ los lunes.", "cierra", ["cierre", "cerrar", "cierren"], "It's true that the museum closes on Mondays.", "*Es verdad que* expresses certainty: **indicative**."],
      ["Me alegro de que ustedes ___ aquí.", "estén", ["están", "estar", "estuvieron"], "I'm glad you are here.", "An emotion (*me alegro de que*) takes the **subjunctive**."],
      ["Habla despacio para que todos te ___.", "entiendan", ["entienden", "entender", "entendieron"], "Speak slowly so that everyone understands you.", "*Para que* always takes the **subjunctive**."],
      ["El médico recomienda que tú ___ más agua.", "bebas", ["bebes", "beber", "bebiste"], "The doctor recommends that you drink more water.", "A recommendation about someone else takes the **subjunctive**."],
      ["Dudo que el tren ___ a tiempo.", "llegue", ["llega", "llegar", "llegó"], "I doubt the train will arrive on time.", "Doubt (*dudo que*) takes the **subjunctive**."],
      ["Mis padres quieren que yo ___ buenas notas.", "saque", ["saco", "sacar", "saqué"], "My parents want me to get good grades.", "A wish about someone else takes the **subjunctive** (sacar → saque)."],
    ] },
  objPron: { prompt: "Choose the correct object pronoun.", hint: "Direct object (what? whom?): lo, la, los, las. Indirect object (to whom?): le, les. Before lo/la/los/las, le and les become se.",
    lesson: `# Object pronouns\n\nObject pronouns replace nouns so you don't repeat them. They normally go **before** a conjugated verb, or attach to the end of an infinitive or a command.\n\nDirect (what? whom?): me, te, **lo / la**, nos, os, **los / las**\nIndirect (to / for whom?): me, te, **le**, nos, os, **les**\n\n*¿Tienes el libro? Sí, lo tengo.* (lo = el libro)\n*Le doy un regalo a mi madre.* (le = a mi madre)\n\nWhen both appear, the indirect one comes first, and **le / les** turn into **se** before lo, la, los, las: *Se lo di* (I gave it to him), never "le lo".`,
    items: [
      ["¿Tienes el libro? Sí, ___ tengo.", "lo", ["la", "le", "los"], "Do you have the book? Yes, I have it.", "*El libro* is masculine singular and a direct object: **lo**."],
      ["¿Compraste las manzanas? Sí, ___ compré.", "las", ["los", "les", "la"], "Did you buy the apples? Yes, I bought them.", "*Las manzanas* is feminine plural: **las**."],
      ["___ doy un regalo a mi madre.", "Le", ["La", "Lo", "Les"], "I give my mother a present.", "*A mi madre* answers *to whom?*: indirect object **le**."],
      ["¿Ves a tus primos? Sí, ___ veo.", "los", ["les", "las", "lo"], "Do you see your cousins? Yes, I see them.", "*Tus primos* is a masculine plural direct object: **los**."],
      ["Mi abuela ___ cuenta historias a nosotros.", "nos", ["os", "les", "se"], "My grandmother tells us stories.", "*To us* is **nos**."],
      ["¿El regalo? Se ___ di a Ana.", "lo", ["le", "la", "les"], "The present? I gave it to Ana.", "*Se* stands for *le* (to Ana); *el regalo* is **lo**."],
      ["¿Conoces a María? Sí, ___ conozco bien.", "la", ["le", "lo", "las"], "Do you know María? Yes, I know her well.", "María is the direct object, feminine singular: **la**."],
      ["Voy a llamar___ esta noche.", "te", ["ti", "tú", "tu"], "I'm going to call you tonight.", "Pronouns can attach to the end of an infinitive: *llamarte*."],
      ["¿Las llaves? No ___ encuentro.", "las", ["los", "les", "la"], "The keys? I can't find them.", "*Las llaves* is feminine plural: **las**."],
      ["Pedro ___ escribe cartas a sus amigos.", "les", ["los", "le", "las"], "Pedro writes letters to his friends.", "*To his friends* is a plural indirect object: **les**."],
      ["¿Quién te ayudó? Mi hermano ___ ayudó.", "me", ["te", "le", "mi"], "Who helped you? My brother helped me.", "*Me* is the object pronoun for *me*."],
      ["¿Me prestas tu lápiz? Sí, te ___ presto.", "lo", ["la", "le", "me"], "Will you lend me your pencil? Yes, I'll lend it to you.", "*Te* = to you; *el lápiz* = **lo**."],
    ] },
  questions: { prompt: "Choose the question word.", hint: "qué = what, quién = who, dónde = where, cuándo = when, por qué = why, cómo = how, cuánto(s) = how much / how many, cuál = which.",
    lesson: `# Question words\n\nSpanish question words always carry a written accent, and questions are framed by **¿ ... ?**\n\n¿Qué? what  ¿Quién? who  ¿Dónde? where  ¿Cuándo? when\n¿Por qué? why  ¿Cómo? how  ¿Cuánto/a? how much  ¿Cuántos/as? how many  ¿Cuál? which (one)\n\nThe answer to *¿Por qué?* is *porque* (one word, no accent) = because.\n\nNotice two set phrases that differ from English: *¿Cómo te llamas?* (What's your name? literally "How do you call yourself?") and *¿De dónde eres?* (Where are you from?).`,
    items: [
      ["¿___ te llamas?", "Cómo", ["Qué", "Dónde", "Cuál"], "What's your name?", "Spanish asks someone's name with *¿Cómo te llamas?* (How do you call yourself?)."],
      ["¿___ vives?", "Dónde", ["Cuándo", "Quién", "Cuántos"], "Where do you live?", "*Where* is **dónde**."],
      ["¿___ es tu cumpleaños?", "Cuándo", ["Cuántos", "Qué", "Quién"], "When is your birthday?", "*When* is **cuándo**."],
      ["¿___ hermanos tienes?", "Cuántos", ["Cuándo", "Qué", "Cómo"], "How many brothers and sisters do you have?", "*How many* before a masculine plural noun is **cuántos**."],
      ["¿___ es esa chica?", "Quién", ["Qué", "Dónde", "Cuántos"], "Who is that girl?", "*Who* is **quién**."],
      ["¿___ estudias español? Porque me gusta viajar.", "Por qué", ["Porque", "Qué", "Cuándo"], "Why do you study Spanish? Because I like to travel.", "*Why* is **por qué** (two words, accent); the answer *porque* means because."],
      ["¿___ hora es?", "Qué", ["Cuál", "Cuánta", "Cómo"], "What time is it?", "Spanish asks the time with *¿Qué hora es?*"],
      ["¿___ cuesta la camisa?", "Cuánto", ["Cuántos", "Qué", "Cómo"], "How much does the shirt cost?", "*How much* (price) is **cuánto**."],
      ["¿___ es tu color favorito?", "Cuál", ["Qué", "Quién", "Cómo"], "What is your favourite colour?", "Before *es* + a choice from a group, Spanish uses **cuál**."],
      ["¿De ___ eres?", "dónde", ["qué", "cuándo", "quién"], "Where are you from?", "*¿De dónde eres?* asks where someone is from."],
      ["¿___ vas al cine? El sábado.", "Cuándo", ["Dónde", "Cómo", "Por qué"], "When are you going to the cinema? On Saturday.", "The answer is a day, so the question is **cuándo**."],
    ] },
  siClauses: { prompt: "Choose the verb form that completes the conditional sentence.", showEn: true, hint: "Si + present → present/future/command. Si + imperfect subjunctive → conditional. Si + pluperfect subjunctive → conditional perfect.",
    lesson: `# Si clauses (conditional sentences)\n\nSpanish matches the tense after **si** with the tense of the result.\n\n1. Real or likely: **si + present → present, future or command**. *Si llueve, me quedo en casa.*\n2. Hypothetical now: **si + imperfect subjunctive → conditional**. *Si tuviera tiempo, leería más.*\n3. Impossible past: **si + pluperfect subjunctive → conditional perfect**. *Si hubiera sabido, habría venido.*\n\nNever put the present subjunctive or the conditional directly after *si*. The si-clause can come first or second: *Leería más si tuviera tiempo.*`,
    items: [
      ["Si tengo tiempo, te ___ mañana.", "llamo", ["llamaría", "llamara", "llamé"], "If I have time, I'll call you tomorrow.", "Si + present (a real possibility) → present or future.", ["llamaré"]],
      ["Si tuviera dinero, ___ por el mundo.", "viajaría", ["viajo", "viajaré", "viajara"], "If I had money, I would travel around the world.", "Si + imperfect subjunctive → **conditional**."],
      ["Si ___ más, sacarías mejores notas.", "estudiaras", ["estudias", "estudiarías", "estudies"], "If you studied more, you'd get better grades.", "The result is conditional, so the si-clause needs the **imperfect subjunctive**."],
      ["Si hubiera sabido la verdad, no ___ nada.", "habría dicho", ["diría", "dije", "digo"], "If I had known the truth, I wouldn't have said anything.", "Si + pluperfect subjunctive → **conditional perfect**."],
      ["Si llueve, nosotros ___ en casa.", "nos quedamos", ["nos quedaríamos", "nos quedáramos", "nos quedemos"], "If it rains, we stay at home.", "Si + present → present."],
      ["Si yo ___ tú, aceptaría el trabajo.", "fuera", ["soy", "sería", "sea"], "If I were you, I would accept the job.", "Hypothetical *if I were* → imperfect subjunctive **fuera**."],
      ["Si mis amigos vinieran, ___ una fiesta.", "haríamos", ["hacemos", "hiciéramos", "haremos"], "If my friends came, we would throw a party.", "Si + imperfect subjunctive → **conditional**."],
      ["Si ___ hambre, come una fruta.", "tienes", ["tuvieras", "tendrías", "tengas"], "If you're hungry, eat a piece of fruit.", "A real condition with a command uses si + **present**."],
      ["Si hubieras llegado antes, ___ el tren.", "habrías tomado", ["tomarías", "tomaste", "tomas"], "If you had arrived earlier, you would have caught the train.", "Si + pluperfect subjunctive → **conditional perfect**."],
      ["Si el museo estuviera abierto, lo ___.", "visitaríamos", ["visitamos", "visitáramos", "visitaremos"], "If the museum were open, we would visit it.", "Si + imperfect subjunctive → **conditional**."],
    ] },
};

const SENTENCES = {
  basic: [
    ["Yo tengo un perro.", "I have a dog."], ["Mi casa es grande.", "My house is big."], ["Ella come una manzana.", "She eats an apple."],
    ["Nosotros vivimos en México.", "We live in Mexico."], ["El gato es negro.", "The cat is black."], ["Me gusta el chocolate.", "I like chocolate."],
    ["Mi hermana tiene diez años.", "My sister is ten years old."], ["Hoy hace mucho calor.", "It is very hot today.", ["Hace mucho calor hoy."]], ["Los niños juegan en el parque.", "The children play in the park.", ["En el parque juegan los niños."]],
    ["La camisa roja es nueva.", "The red shirt is new."], ["Mi padre trabaja en un hospital.", "My father works in a hospital."], ["Tengo dos lápices azules.", "I have two blue pencils."],
    ["El libro está en la mesa.", "The book is on the table.", ["En la mesa está el libro."]], ["Mi abuela cocina una sopa deliciosa.", "My grandmother cooks a delicious soup.", ["Mi abuela cocina una deliciosa sopa."]],
    ["Nosotros estudiamos español.", "We study Spanish."], ["Mi amigo habla tres idiomas.", "My friend speaks three languages."], ["Ellos van a la playa.", "They are going to the beach."],
    ["El perro de Ana es pequeño.", "Ana's dog is small."], ["Mis padres beben café.", "My parents drink coffee."], ["La escuela abre a las ocho.", "The school opens at eight.", ["A las ocho abre la escuela."]],
  ],
  questions: [
    ["¿Cómo te llamas?", "What is your name?"], ["¿Dónde vive tu familia?", "Where does your family live?"], ["¿Te gusta la música?", "Do you like music?"],
    ["No tengo hermanos.", "I don't have any siblings."], ["Mi hermano no come carne.", "My brother doesn't eat meat."], ["¿Cuántos años tienes?", "How old are you?"],
    ["¿A qué hora es la clase?", "What time is the class?"], ["No me gustan los tomates.", "I don't like tomatoes."], ["¿Por qué estás triste?", "Why are you sad?"],
    ["Ella nunca bebe café.", "She never drinks coffee."], ["¿Quieres ir al cine conmigo?", "Do you want to go to the cinema with me?", ["¿Quieres ir conmigo al cine?"]], ["Mis padres no hablan inglés.", "My parents don't speak English."],
    ["¿Cuál es tu comida favorita?", "What is your favourite food?"], ["¿De dónde son ustedes?", "Where are you all from?"],
  ],
  advanced: [
    ["Ayer fuimos al museo de arte.", "Yesterday we went to the art museum.", ["Fuimos al museo de arte ayer."]], ["Cuando era niño, vivía en Lima.", "When I was a boy, I lived in Lima."],
    ["Se lo di a mi hermana.", "I gave it to my sister."], ["Espero que tengas un buen día.", "I hope you have a good day."],
    ["Si tuviera tiempo, leería más.", "If I had time, I would read more."], ["Mañana vamos a visitar el museo.", "Tomorrow we are going to visit the museum.", ["Vamos a visitar el museo mañana."]],
    ["Me levanto a las siete.", "I get up at seven.", ["A las siete me levanto."]], ["Estaba lloviendo cuando salimos.", "It was raining when we went out.", ["Cuando salimos estaba lloviendo."]],
    ["Nunca he visto una película tan aburrida.", "I have never seen such a boring film."], ["Quiero que me llames esta noche.", "I want you to call me tonight."],
    ["Llevo dos años aprendiendo a tocar la guitarra.", "I have been learning to play the guitar for two years."],
  ],
};

const READINGS = {
  dialogue: [
    { title: "En la cafetería", text: ["Camarero: Buenos días. ¿Qué desea?", "Lucía: Hola. Quiero un café con leche, por favor.", "Camarero: ¿Algo para comer?", "Lucía: Sí, un pan con queso. ¿Cuánto es?", "Camarero: Son cuarenta pesos.", "Lucía: Aquí tiene. ¡Gracias!"],
      qs: [["What does Lucía order to drink?", "A coffee with milk", ["A glass of milk", "An orange juice", "A cup of tea"], "Lucía says «Quiero un café con leche»: I want a coffee with milk."],
        ["What does she order to eat?", "Bread with cheese", ["Cheese soup", "An apple", "Nothing"], "She asks for «un pan con queso»: bread with cheese."],
        ["How much does she pay?", "Forty pesos", ["Fourteen pesos", "Four pesos", "Fifty pesos"], "The waiter says «Son cuarenta pesos». Cuarenta = forty."]] },
    { title: "Un nuevo compañero", text: ["Marta: Hola, ¿eres nuevo en la escuela?", "Diego: Sí, me llamo Diego. Soy de Guatemala.", "Marta: ¡Bienvenido! Yo soy Marta. ¿Cuántos años tienes?", "Diego: Tengo doce años. ¿Y tú?", "Marta: Yo también. ¿Te gusta el fútbol?", "Diego: ¡Sí! Juego todos los sábados con mi hermano."],
      qs: [["Where is Diego from?", "Guatemala", ["Spain", "Mexico", "Colombia"], "Diego says «Soy de Guatemala»."],
        ["How old is Marta?", "Twelve", ["Eleven", "Thirteen", "Two"], "Diego is twelve and Marta answers «Yo también» (me too)."],
        ["When does Diego play football?", "Every Saturday", ["Every Sunday", "Every day after school", "Never"], "He says «Juego todos los sábados»: I play every Saturday."],
        ["Who does Diego play football with?", "His brother", ["Marta", "His father", "His sister"], "«con mi hermano» means with my brother."]] },
    { title: "¿Qué hacemos el sábado?", text: ["Pablo: ¿Qué quieres hacer el sábado?", "Elena: Quiero ir a la playa, pero dicen que va a llover.", "Pablo: Entonces, ¿por qué no vamos al cine?", "Elena: Buena idea. Hay una película de aventuras a las seis.", "Pablo: Perfecto. Te espero en la puerta del cine a las cinco y media."],
      qs: [["Why doesn't Elena go to the beach?", "Because it is going to rain", ["Because she is sick", "Because the beach is closed", "Because she has homework"], "Elena says «dicen que va a llover»: they say it's going to rain."],
        ["What does Pablo suggest instead?", "Going to the cinema", ["Staying at home", "Going to a museum", "Going to the beach anyway"], "Pablo asks «¿por qué no vamos al cine?»"],
        ["What time does the film start?", "At six", ["At half past five", "At seven", "At half past six"], "«a las seis» = at six. They meet earlier, at 5:30."],
        ["Where will they meet?", "At the cinema door", ["At Elena's house", "At the beach", "At the bus stop"], "«en la puerta del cine» = at the door of the cinema."]] },
    { title: "En el consultorio", text: ["Doctora: Buenas tardes. ¿Qué te pasa?", "Andrés: Me duele mucho la garganta y tengo fiebre desde ayer.", "Doctora: A ver... Sí, tienes la garganta muy roja. ¿Has tomado algún medicamento?", "Andrés: Solo un té con miel anoche.", "Doctora: Bueno, toma estas pastillas tres veces al día y descansa. No vayas a la escuela hasta el jueves."],
      qs: [["What hurts?", "His throat", ["His head", "His stomach", "His ear"], "«Me duele mucho la garganta»: my throat hurts a lot."],
        ["Since when has Andrés had a fever?", "Since yesterday", ["Since last week", "Since this morning", "For a month"], "«tengo fiebre desde ayer» = I've had a fever since yesterday."],
        ["What did he take last night?", "Tea with honey", ["Some pills", "Hot soup", "Nothing at all"], "«Solo un té con miel anoche»."],
        ["How often should he take the pills?", "Three times a day", ["Twice a day", "Once a day", "Every two days"], "«tres veces al día» = three times a day."]] },
  ],
  passage: [
    { title: "La abuela de Sofía", text: ["La abuela de Sofía nació en un pueblo pequeño de los Andes. Cuando era joven, no había escuela en el pueblo, así que caminaba dos horas cada día para estudiar en la ciudad.", "Años después, se hizo maestra y volvió al pueblo para abrir la primera escuela. Hoy tiene ochenta años y todavía enseña a leer a los adultos que no pudieron estudiar.", "Sofía dice que su abuela es la persona más valiente que conoce."],
      qs: [["Why did the grandmother walk two hours a day?", "There was no school in her village", ["She liked walking in the mountains", "She worked in the city", "Her family lived near the market"], "«no había escuela en el pueblo, así que caminaba...»: there was no school, so she walked."],
        ["What did she do after she became a teacher?", "She opened the first school in her village", ["She moved to a big city", "She stopped teaching", "She built a new house"], "«volvió al pueblo para abrir la primera escuela»."],
        ["What does she do today?", "She teaches adults to read", ["She writes books for children", "She has stopped working completely", "She works in a hospital"], "«todavía enseña a leer a los adultos»: she still teaches adults to read."],
        ["How does Sofía describe her grandmother?", "As the bravest person she knows", ["As very strict", "As a famous writer", "As quiet and shy"], "«la persona más valiente que conoce»."]] },
    { title: "El mercado del domingo", text: ["Todos los domingos, el centro de la ciudad se llena de colores. Los agricultores llegan muy temprano con frutas, verduras y flores, y montan sus puestos antes de que salga el sol.", "A mí me encanta ir con mi padre. Él siempre compra tomates y aguacates, y yo elijo las fresas. Después desayunamos churros con chocolate en un puesto pequeño que lleva allí más de cuarenta años.", "El mercado no es solo un lugar para comprar: es un lugar para saludar a los vecinos y conversar sin prisa."],
      qs: [["When do the farmers set up their stalls?", "Before sunrise", ["At noon", "In the evening", "On Saturday night"], "«antes de que salga el sol» = before the sun comes up."],
        ["What does the narrator choose?", "The strawberries", ["The tomatoes", "The flowers", "The avocados"], "«yo elijo las fresas» = I choose the strawberries."],
        ["What is special about the churro stall?", "It has been there for more than forty years", ["It is the biggest stall", "It only opens at night", "It belongs to the narrator's father"], "«lleva allí más de cuarenta años»."],
        ["According to the last paragraph, the market is also...", "a place to greet neighbours and chat", ["a place to sell old clothes", "a very expensive place", "a place only for tourists"], "«un lugar para saludar a los vecinos y conversar sin prisa»."]] },
    { title: "Un correo de Valentina", text: ["Querido Tomás:", "¡Por fin estoy en Valparaíso! El viaje en autobús fue largo, pero el paisaje era increíble. La ciudad está construida sobre cerros y las casas están pintadas de todos los colores.", "Mañana voy a subir en uno de los ascensores antiguos que conectan el puerto con la parte alta. Si tengo tiempo, también visitaré la casa de un poeta famoso.", "Ojalá pudieras estar aquí conmigo. Un abrazo, Valentina"],
      qs: [["How did Valentina travel?", "By bus", ["By plane", "By train", "By car"], "«El viaje en autobús fue largo»."],
        ["What is the city built on?", "Hills", ["An island", "A flat desert", "A lake"], "«construida sobre cerros» = built on hills."],
        ["What will she do tomorrow?", "Ride one of the old lifts", ["Visit an art museum", "Go swimming", "Fly home"], "«Mañana voy a subir en uno de los ascensores antiguos»."],
        ["What does «Ojalá pudieras estar aquí» express?", "She wishes Tomás could be there", ["She is angry with Tomás", "She will visit Tomás soon", "Tomás is already with her"], "Ojalá + imperfect subjunctive expresses a wish: I wish you could be here."]] },
    { title: "La tecnología y el sueño", text: ["Muchos jóvenes usan el teléfono justo antes de dormir. Según varios estudios, la luz de las pantallas puede hacer que el cerebro crea que todavía es de día, y por eso cuesta más quedarse dormido.", "Los especialistas recomiendan dejar el teléfono fuera del dormitorio y leer un libro en papel durante veinte minutos. También aconsejan acostarse y levantarse a la misma hora, incluso los fines de semana.", "Dormir bien no es un lujo: mejora la memoria, el humor y el rendimiento en clase."],
      qs: [["Why can screens make it hard to fall asleep?", "Their light makes the brain think it is still daytime", ["They are too loud", "They make people hungry", "They are too heavy"], "«la luz de las pantallas puede hacer que el cerebro crea que todavía es de día»."],
        ["What do specialists recommend?", "Leaving the phone outside the bedroom", ["Using the phone in bed with low light", "Sleeping only at weekends", "Drinking coffee before bed"], "«dejar el teléfono fuera del dormitorio»."],
        ["What should you do at weekends?", "Keep the same sleep schedule", ["Sleep as late as possible", "Stay up all night", "Never read"], "«acostarse y levantarse a la misma hora, incluso los fines de semana»."],
        ["According to the text, good sleep improves...", "memory, mood and school performance", ["height and weight", "only memory", "eyesight"], "«mejora la memoria, el humor y el rendimiento en clase»."]] },
  ],
};

const TRANS = [
  ["Me gustaría que vinieras a la cena.", "I would like you to come to dinner.", ["Me gustaría venir a la cena.", "Me gusta que vienes a la cena."], ["I would like to come to dinner.", "I like that you came to dinner."], "Me gustaría que + imperfect subjunctive: I would like *someone else* to do something."],
  ["Llevo tres años estudiando español.", "I have been studying Spanish for three years.", ["Estudié español hace tres años.", "Llevo español por tres años."], ["I studied Spanish three years ago.", "I will study Spanish for three years."], "Llevar + time + gerund means *have been doing something for (time)*."],
  ["Acabo de terminar la tarea.", "I have just finished my homework.", ["Termino de acabar la tarea.", "Acabé la tarea hace mucho."], ["I am about to finish my homework.", "I finished my homework a long time ago."], "Acabar de + infinitive means *to have just done* something."],
  ["Hace dos horas que te espero.", "I have been waiting for you for two hours.", ["Te esperé hace dos horas.", "Espero dos horas por ti mañana."], ["I waited for you two hours ago.", "I will wait for you for two hours."], "Hace + time + que + present means *have been doing for (time)*."],
  ["No hay nadie en la oficina.", "There is nobody in the office.", ["No hay alguien en la oficina.", "Hay nadie en la oficina."], ["There is someone in the office.", "Nobody has an office."], "Spanish uses a double negative: *no ... nadie*."],
  ["Ojalá hubiera estudiado más.", "I wish I had studied more.", ["Ojalá estudio más.", "Espero estudiar más."], ["I hope I study more.", "I studied more than anyone."], "Ojalá + pluperfect subjunctive expresses a regret about the past."],
  ["Cuanto más practicas, mejor hablas.", "The more you practise, the better you speak.", ["Practicas más que hablas mejor.", "Cuando practicas, hablas mejor."], ["When you practise, you speak better.", "You practise more than you speak."], "Cuanto más..., mejor... means *the more..., the better...*"],
  ["Tengo ganas de ir a la playa.", "I feel like going to the beach.", ["Tengo que ir a la playa.", "Gano ir a la playa."], ["I have to go to the beach.", "I won a trip to the beach."], "Tener ganas de means *to feel like* (doing something); tener que means *to have to*."],
  ["Le pedí que me ayudara.", "I asked him to help me.", ["Le pregunté si me ayudaba.", "Me pidió que le ayudara."], ["He asked me to help him.", "I asked whether he was helping me."], "Pedir que + subjunctive = to ask someone to do something (preguntar = to ask a question)."],
  ["Se habla español en muchos países.", "Spanish is spoken in many countries.", ["Habla español en muchos países.", "Se hablan español muchos países."], ["He speaks Spanish in many countries.", "Many countries speak to him in Spanish."], "The impersonal *se* (se habla) works like an English passive: *is spoken*."],
  ["Por más que lo intento, no lo entiendo.", "No matter how hard I try, I don't understand it.", ["Porque lo intento, lo entiendo.", "Para intentarlo más, no lo entiendo."], ["Because I try, I understand it.", "I try harder so that I understand it."], "Por más que means *no matter how much*."],
  ["Volví a leer el libro.", "I read the book again.", ["Regresé a leer el libro.", "Leí el libro de vuelta."], ["I returned the book to the library.", "I went back home to read."], "Volver a + infinitive means *to do something again*."],
  ["Dejé de fumar hace un año.", "I stopped smoking a year ago.", ["Dejé fumar hace un año.", "Dejo de fumar en un año."], ["I let him smoke a year ago.", "I will stop smoking in a year."], "Dejar de + infinitive means *to stop doing* something."],
  ["Se me olvidaron las llaves.", "I forgot my keys.", ["Me olvidaron las llaves.", "Se olvidaron de mí las llaves."], ["My keys forgot about me.", "They forgot their keys."], "The 'accidental se' (se me olvidaron) presents a mistake as something that happened to me."],
];

const FACTS = {
  idioms: { title: "Idioms", hint: "Picture the literal meaning, then think about what it could mean figuratively.",
    lesson: `# Spanish idioms\n\nAn idiom is a fixed expression whose meaning is not the sum of its words. Spanish is full of colourful ones, and using them makes you sound natural.\n\nOften the literal picture gives a clue: *estar en las nubes* (to be in the clouds) means to be daydreaming, just like the English "head in the clouds". Others are surprising: *ser pan comido* (to be eaten bread) means something is very easy.\n\nLearn idioms as whole chunks, with an example sentence, and notice which ones are regional: some are common in Spain, others in Mexico or Argentina.`,
    items: [
      ["What does «estar en las nubes» mean?", "To be daydreaming", ["To be very happy", "To be on a plane", "To be very tall"], "Literally 'to be in the clouds': your mind is far away."],
      ["What does «costar un ojo de la cara» mean?", "To be very expensive", ["To hurt a lot", "To be very ugly", "To be free"], "Literally 'to cost an eye from your face': it costs a fortune."],
      ["What does «ser pan comido» mean?", "To be very easy", ["To be hungry", "To be boring", "To be cheap"], "Literally 'to be eaten bread': like 'a piece of cake'."],
      ["What does «tomar el pelo» mean?", "To tease someone", ["To cut someone's hair", "To steal something", "To get angry"], "Literally 'to take the hair': to pull someone's leg."],
      ["What does «meter la pata» mean?", "To make an embarrassing mistake", ["To kick a ball", "To walk slowly", "To cook meat"], "Literally 'to put the paw in': to put your foot in it."],
      ["What does «no tener pelos en la lengua» mean?", "To speak very frankly", ["To be unable to speak", "To be very polite", "To eat quickly"], "Literally 'to have no hairs on the tongue': to say exactly what you think."],
      ["What does «estar como pez en el agua» mean?", "To feel completely at ease", ["To be soaking wet", "To be a strong swimmer", "To feel lost"], "Literally 'to be like a fish in water': totally comfortable."],
      ["What does «echar una mano» mean?", "To help someone", ["To throw something", "To wave goodbye", "To start a fight"], "Literally 'to throw a hand': to lend a hand."],
      ["What does «dar en el clavo» mean?", "To be exactly right", ["To build furniture", "To hurt your finger", "To arrive late"], "Literally 'to hit the nail': to hit the nail on the head."],
      ["What does «quedarse de piedra» mean?", "To be stunned", ["To fall asleep", "To become stubborn", "To stay at home"], "Literally 'to be left like stone': frozen with surprise."],
      ["What does «llover a cántaros» mean?", "To rain very heavily", ["To drizzle a little", "To be sunny", "To snow"], "Literally 'to rain by the jugful': it is pouring."],
      ["What does «tirar la toalla» mean?", "To give up", ["To dry yourself", "To go to the beach", "To clean the house"], "Literally 'to throw in the towel', as in boxing: to quit."],
    ] },
  culture: { title: "Culture", hint: "Think about the Spanish-speaking world: more than 20 countries on four continents.",
    lesson: `# The Spanish-speaking world\n\nSpanish is spoken by roughly half a billion native speakers and is an official language in about twenty countries, from Spain and Equatorial Guinea to Mexico, Central and South America and the Caribbean.\n\nEach region has its own accent, vocabulary and traditions. A *car* is *coche* in Spain and *carro* or *auto* in much of Latin America; *vosotros* is used in Spain while Latin America uses *ustedes*.\n\nCulture lives in daily habits too: long family meals followed by *sobremesa*, greetings with a kiss on the cheek, and celebrations such as the Día de los Muertos or a *quinceañera*.`,
    items: [
      ["In roughly how many countries is Spanish an official language?", "About 20", ["About 5", "About 50", "Only 1"], "Spanish is official in Spain, Equatorial Guinea, Mexico and most of Central and South America and the Caribbean: about twenty countries."],
      ["Which country has the most native Spanish speakers?", "Mexico", ["Spain", "Argentina", "Colombia"], "Mexico, with well over 120 million people, has more native speakers than any other country."],
      ["What is the Día de los Muertos?", "A Mexican celebration remembering loved ones who have died", ["A festival where bulls run through streets", "A Christmas tradition", "A football final"], "On 1-2 November, families build altars (ofrendas) with photos, marigolds and favourite foods."],
      ["What are tapas in Spain?", "Small dishes shared with friends", ["A traditional dance", "A type of hat", "Street musicians"], "Tapas are small portions of food, often shared with a drink."],
      ["What does «sobremesa» mean?", "Time spent chatting at the table after a meal", ["Dessert", "A tablecloth", "A second breakfast"], "Families and friends often stay at the table talking long after eating."],
      ["How do friends often greet each other in Spain?", "With a kiss on each cheek", ["With a bow", "By rubbing noses", "With no contact at all"], "Two light kisses, one on each cheek, are a common greeting."],
      ["What is the capital of Argentina?", "Buenos Aires", ["Santiago", "Lima", "Montevideo"], "Buenos Aires is the capital; Santiago is Chile's, Lima Peru's and Montevideo Uruguay's."],
      ["The Inca city of Machu Picchu is in which country?", "Peru", ["Mexico", "Chile", "Bolivia"], "Machu Picchu sits high in the Andes of Peru."],
      ["What is a quinceañera?", "A celebration of a girl's 15th birthday", ["A Christmas dinner", "A wedding dance", "A school graduation"], "Quince = fifteen; the party marks a coming of age in many Latin American families."],
      ["Which letter is in the Spanish alphabet but not the English one?", "ñ", ["w", "k", "q"], "The ñ (eñe) appears in words like niño and año."],
      ["Why does Spanish use ¿ and ¡ at the start of sentences?", "To show that a question or exclamation is beginning", ["To mark a new paragraph", "To show the speaker is angry", "Only for decoration"], "The upside-down marks warn the reader how to read the sentence from its first word."],
      ["In most of Latin America, «ustedes» is used for...", "plural 'you', formal and informal", ["'we'", "only very formal situations", "'they'"], "Vosotros is mainly used in Spain; Latin America uses ustedes for every plural 'you'."],
    ] },
};

/* ------------------------------------------------------------- the language */
export const LANG = {
  code: "es", tag: TAG, name: "Spanish", bank: BANK,
  tips: [
    "**Pronunciation:** Spanish vowels are short and pure: a (as in *father*), e (as in *bed*), i (as in *machine*), o (as in *more*), u (as in *rule*). Each vowel keeps its sound in every word.",
    "**Pronunciation:** ñ sounds like the *ny* in *canyon*; ll and y usually sound like the *y* in *yes*; h is always silent (*hola* = OH-lah).",
    "**Stress:** words ending in a vowel, n or s are stressed on the second-to-last syllable; others on the last. A written accent marks any exception: *lápiz, café, árbol*.",
  ],
  topicTip: (t) => ({
    colors: "**Grammar:** colour words are adjectives, so they agree with the noun: *un gato negro, una casa negra*. Colours ending in -e or a consonant (verde, azul, gris) change only for plural.",
    animals: "**Grammar:** nouns have a gender. Most animal words ending in **-o** are masculine (*el perro*) and those ending in **-a** are feminine (*la vaca*).",
    family: "**Grammar:** many family words have a masculine -o and a feminine -a form: *hermano / hermana, abuelo / abuela, tío / tía*. The masculine plural can mean a mixed group: *mis hermanos* = my brothers and sisters.",
    body: "**Watch out:** *la mano* (hand) ends in -o but is feminine. With body parts Spanish uses *the*, not *my*: *Me duele la cabeza* = my head hurts.",
    greetings: "**Culture:** use *tú* with friends and children and *usted* with adults you don't know well. *Buenos días* is used until lunchtime, *buenas tardes* until dark and *buenas noches* after dark.",
    days: "**Spelling:** days and months are not capitalised in Spanish. Say *el lunes* for 'on Monday' and *los lunes* for 'on Mondays'.",
    months: "**Spelling:** months are written in lowercase: *enero, febrero...* Dates go day first: *el 5 de mayo*.",
    weather: "**Grammar:** many weather expressions use *hacer*: *hace calor, hace frío, hace sol, hace viento*. Rain and snow have their own verbs: *llueve, nieva*.",
    numbers: "",
  }[t] || ""),
  label: (e) => e.w, sayText: (e) => e.w,
  accept: (e) => acceptList([e.w, ...e.alts, ...(isNoun(e) ? [np(e, "def"), ...e.alts.map((a) => `${art(e, "def")} ${a}`)] : [])]),
  wordNote: (e) => (isNoun(e) ? `It is ${({ m: "masculine", f: "feminine" })[gOf(e)]}: **${np(e, "def")}**.` : ""),
  typeNote: "Accents are welcome but not required.",
  // nouns
  isNoun, isPluralOnly, gOf, pluralOf, art, np, artSet, gTip, genders: ["m", "f"], gName: { m: "masculine", f: "feminine" },
  genderModes: ["def", "def", "indef", "defpl", "which"],
  genderHint: "Spanish nouns are masculine (el, un) or feminine (la, una). Plural: los / las, unos / unas.",
  genderLesson: `# Gender and articles\n\nEvery Spanish noun is either **masculine** or **feminine**, and the little words in front of it must match.\n\nDefinite (the): **el** libro, **la** mesa, **los** libros, **las** mesas\nIndefinite (a / some): **un** libro, **una** mesa, **unos** libros, **unas** mesas\n\nMost nouns ending in **-o** are masculine and most ending in **-a** are feminine. Words ending in -dad, -ción and -tad are feminine. Words ending in -e or a consonant can go either way (el padre, la leche), so always learn a noun *with* its article.\n\nA few common exceptions: *la mano* (hand) and *el día* (day).`,
  pluralWhy, pluralWrong, pluralHint: "Ends in a vowel → add -s. Ends in a consonant → add -es. Ends in -z → change to -ces.",
  pluralLesson: `# Making nouns plural\n\nSpanish plurals follow three simple rules:\n\n1. Ends in a vowel → add **-s**: libro → libros, café → cafés\n2. Ends in a consonant → add **-es**: papel → papeles, flor → flores\n3. Ends in **-z** → change z to c and add -es: lápiz → lápices\n\nThe article changes too: el → **los**, la → **las**.\n\nWritten accents may appear or disappear so the stress stays on the same syllable: *ratón → ratones, jardín → jardines*. Words ending in an unstressed -s do not change: *el lunes → los lunes*.`,
  // numbers
  num: (n) => ({ w: numWord(n), say: numWord(n) }), numAccept: (n) => acceptList([numWord(n)]),
  numConfuse: (n) => [n === 60 ? 70 : n === 70 ? 60 : 0, n === 14 ? 40 : n === 40 ? 14 : 0, n === 15 ? 50 : n === 50 ? 15 : 0, n === 500 ? 50 : 0].filter(Boolean),
  numHint: (n) => (n <= 15 ? "Each number from 0 to 15 has its own word." : n < 30 ? "16 to 29 are written as one word: dieci- + ones, veinti- + ones." : n < 100 ? "From 31 to 99, say the tens, then **y**, then the ones: treinta y dos." : "100 is *cien*; 101 to 199 start with *ciento*; then doscientos, trescientos..."),
  numExplain: (n) => (n > 30 && n < 100 && n % 10 ? `${Math.floor(n / 10) * 10} = ${T10[Math.floor(n / 10)]}, then **y**, then ${n % 10} = ${N1[n % 10]}.` : n > 15 && n < 30 ? "Numbers from 16 to 29 are written as a single word." : ""),
  numLesson: (max) => `# Numbers in Spanish${max ? ` (to ${max})` : ""}\n\n0 cero, 1 uno, 2 dos, 3 tres, 4 cuatro, 5 cinco, 6 seis, 7 siete, 8 ocho, 9 nueve, 10 diez\n11 once, 12 doce, 13 trece, 14 catorce, 15 quince\n\n${max > 15 ? "From 16 to 29 the numbers join into one word: dieciséis, diecisiete... veinte, veintiuno, veintidós.\n\n" : ""}${max > 29 ? "From 30 on, say the tens, then **y** (and), then the ones: treinta y uno, cuarenta y cinco, noventa y nueve. Tens: 30 treinta, 40 cuarenta, 50 cincuenta, 60 sesenta, 70 setenta, 80 ochenta, 90 noventa.\n\n" : ""}${max > 99 ? "100 is **cien**, but 101-199 use **ciento**: ciento uno, ciento veinte. Hundreds: doscientos, trescientos, cuatrocientos, **quinientos**, seiscientos, **setecientos**, ochocientos, **novecientos**. 1000 is **mil**.\n\n" : ""}Listen for the endings: *seis* (6) vs *siete* (7), *sesenta* (60) vs *setenta* (70).`,
  // verbs
  verbs: VERBS, VERB, TENSES, PRON, conj, isRegular, bare,
  verbPool(set, tense, level) {
    let vs = VERBS.filter((v) => {
      if (set === "refl") return v.refl;
      if (v.refl) return false;
      if (set === "ar") return !v.irr && clsOf(v) === "ar";
      if (set === "erir") return !v.irr && clsOf(v) !== "ar";
      if (set === "reg") return !v.irr;
      if (set === "irr") return v.irr && !(v.stem && !v.yo && !v.full && !v.pret && !v.fut && tense === "present");
      if (set === "stem") return v.stem && !v.yo && !v.full;
      if (set === "pretirr") return v.pret || (v.full && v.full.preterite) || (v.stem && clsOf(v) === "ir");
      if (set === "mix") return level >= 4 ? true : !v.irr;
      return true;
    });
    if (set === "reg" || set === "mix") {
      const ar = vs.filter((v) => !v.irr && clsOf(v) === "ar"), er = vs.filter((v) => !v.irr && clsOf(v) !== "ar"), ir = vs.filter((v) => v.irr);
      const k = level <= 1 ? 6 : level === 2 ? 12 : 99;
      vs = [...ar.slice(0, k), ...er.slice(0, k), ...ir];
    } else if (level <= 2) vs = vs.slice(0, Math.max(6, level === 1 ? 8 : 14));
    return vs;
  },
  personPool: (level) => (level >= 4 ? [0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 5]),
  pronoun: (r, p) => (p === 2 ? r.pick(["él", "ella", "usted"]) : p === 5 ? r.pick(["ellos", "ellas", "ustedes"]) : ["yo", "tú", "", "nosotros", "vosotros"][p]),
  conjPrompt: (v, tense, pron) => `Conjugate **${v.inf}** (*${v.en}*) in the **${TENSES[tense]}**${v.refl ? " (include the reflexive pronoun)" : ""}:\n\n**${tense === "subjunctive" || tense === "impsubj" ? "que " : ""}${pron}** [[blank]]`,
  conjAccept: (v, tense, p, pron) => { const f = conj(v, tense, p); return acceptList([f, `${pron} ${f}`, `que ${pron} ${f}`, `que ${f}`]); },
  conjTypeNote: "Type the verb form. Accents are welcome but not required.",
  conjSteps: (v, tense, p, pron) => conjSteps(v, tense, p, pron),
  conjHint: (v, tense) => TENSE_HINT[tense],
  conjHint2: (v, tense, p) => (v.irr ? `**${baseOf(v)}** is irregular or stem-changing in some tenses. ${tense === "present" && v.stem ? "Remember the boot: nosotros and vosotros keep the original stem." : ""}`.trim() : `Stem: **${stemOf(v)}-**. Now add the ending for ${PRON[p].split(" / ")[0]}.`),
  conjDistract(v, tense, p) {
    const out = [0, 1, 2, 3, 5].filter((q) => q !== p).map((q) => conj(v, tense, q));
    const other = { present: "preterite", preterite: "present", imperfect: "preterite", future: "conditional", conditional: "future", subjunctive: "present", impsubj: "conditional" }[tense];
    out.push(conj(v, other, p));
    if (v.irr && !v.refl && stemOf(v).length >= 2) { const reg = { ...v, irr: 0, stem: 0, yo: 0, pret: 0, fut: 0, full: 0, subj: 0 }; out.push(conj(reg, tense, p)); }
    return out;
  },
  conjLesson: (p) => TENSE_LESSON[p.set === "irr" && p.tense === "present" ? "irr" : p.set === "stem" ? "stem" : p.set === "refl" ? "refl" : p.set === "pretirr" ? "pretirr" : p.tense],
  // adjectives
  adjs: ADJS, adjNouns: ADJ_NOUNS, agree, adjForms, adjSentence, agreeWhy,
  adjHint: "Adjectives agree with the noun in gender (masculine / feminine) and number (singular / plural).",
  adjLesson: `# Adjective agreement\n\nSpanish adjectives usually come **after** the noun and always **agree** with it.\n\nAdjectives ending in **-o** have four forms: *alto, alta, altos, altas*.\nAdjectives ending in **-e** or most consonants have two: *verde, verdes; azul, azules*.\nAdjectives ending in **-z** change to -ces in the plural: *feliz, felices*.\nAdjectives ending in -dor and nationalities add -a for feminine: *trabajadora, española*.\n\n*El gato es negro. La casa es negra. Los gatos son negros. Las casas son negras.*\n\nTip: find the noun first, decide masculine or feminine, singular or plural, then choose the ending.`,
  // time
  timePhrase, timeSteps, timeHint: "Es la una (1 o'clock); Son las + number for other hours. y cuarto = :15, y media = :30, menos cuarto = :45.",
  timeLesson: `# Telling time in Spanish\n\nAsk *¿Qué hora es?* and answer with **ser**:\n\n1:00 **Es la una.** (singular, because *una* is one hour)\n2:00 **Son las dos.** (plural for every other hour)\n\nAdd minutes with **y**: *Son las tres y diez* (3:10). Quarter past is **y cuarto**, half past is **y media**.\n\nAfter half past, name the *next* hour and subtract with **menos**: *Son las cinco menos veinte* (4:40), *Es la una menos cuarto* (12:45).\n\nTo say *at* a time, use **a la / a las**: *La clase es a las nueve.*`,
  // banks
  cloze: CLOZE, sentences: SENTENCES, readings: READINGS, trans: TRANS, facts: FACTS,
  tokens: (t) => t.split(" "),
  orderTip: "Spanish word order is usually subject + verb + object, and adjectives normally come after the noun (*la casa blanca*). Questions are framed by ¿...?",
  orderLesson: `# Building Spanish sentences\n\nThe basic order is the same as in English: **subject + verb + object**. *Mi hermana come una manzana.*\n\nTwo big differences: adjectives usually go **after** the noun (*un perro grande*), and **no** goes directly before the verb (*No tengo hermanos*). Object pronouns also go before the verb: *Lo veo.*\n\nQuestions start with ¿ and end with ?, and the subject often moves after the verb: *¿Dónde vive tu familia?*\n\nLook for the capitalised word (it starts the sentence) and the word with the final punctuation (it ends it).`,
  readingLesson: `# Reading in Spanish\n\nYou don't need to understand every word to understand a text. Good readers use strategies:\n\n1. Read the **title** and the **questions** first, so you know what to look for.\n2. Look for **cognates**, words that look like English: *restaurante, música, increíble*.\n3. Use the context: if you see *fiebre* in a conversation with a doctor, it is probably a symptom.\n4. Pay attention to verb endings: they tell you *who* is acting and *when* (present, past, future).\n\nThe answers are always supported by a specific sentence, so go back and find it.`,
  translateLesson: `# Translating sentences\n\nGood translation is about meaning, not word-for-word swapping. Many Spanish structures have no direct English twin:\n\n*Llevo dos años aquí* = I have been here for two years.\n*Acabo de comer* = I have just eaten.\n*Tengo ganas de dormir* = I feel like sleeping.\n*Se me olvidó* = I forgot (it slipped my mind).\n\nWhen you compare options, check three things: **who** does the action, **when** it happens (tense), and whether the sentence is a fact, a wish or a hypothesis (indicative, subjunctive or conditional).`,
};

/* ------------------------------------------------------------ gustar */
const GPRON = [["me"], ["te"], ["le"], ["nos"], ["les"]];
const GINF = [["bailar", "dancing"], ["nadar", "swimming"], ["cantar", "singing"], ["leer", "reading"], ["cocinar", "cooking"], ["dibujar", "drawing"]];
const GNOUNS = [["dog", "dogs"], ["cat", "cats"], ["apple", "apples"], ["banana", "bananas"], ["bread", null], ["cheese", null], ["milk", null],
  ["strawberry", "strawberries"], ["tomato", "tomatoes"], ["carrot", "carrots"], ["soup", null], ["icecream", null], ["coffee", null], ["juice", null],
  ["dress", "dresses"], ["hat", "hats"], ["beach", "beaches"], ["flower", "flowers"], ["rabbit", "rabbits"], ["horse", "horses"]];
const GWHO = ["I", "You", "He / She", "We", "They"];
export const GENERATORS = {
  "lang.es.gustar": {
    lesson: `# Likes and dislikes with gustar

Spanish says "I like chocolate" backwards: *Me gusta el chocolate*, literally "chocolate is pleasing to me". The thing you like is the subject, so the verb agrees with **it**, not with you.

One thing or an activity → **gusta**: *Me gusta el helado. Me gusta bailar.*
Several things → **gustan**: *Me gustan los perros.*

The pronoun shows *who* likes it: **me** (I), **te** (you), **le** (he / she / you formal), **nos** (we), **les** (they / you all).

To say you don't like something, put **no** first: *No me gustan los tomates.* Other verbs work the same way: *encantar* (to love), *interesar*, *doler* (to hurt).`,
    gen(r, level) {
      const pi = level === 1 ? 0 : r.int(0, 4);
      const pron = GPRON[pi][0], who = GWHO[pi];
      const neg = level >= 3 && r.chance(0.4);
      let thing, en, plural, key;
      if (r.chance(0.25)) {
        const [inf, ing] = r.pick(GINF);
        thing = inf; en = ing; plural = false; key = "inf:" + inf;
      } else {
        const [id, enPl] = r.pick(GNOUNS);
        const e = BANK.find((x) => x.id === id);
        plural = !!enPl && r.chance(0.5);
        thing = np(e, plural ? "defpl" : "def");
        en = plural ? enPl : e.en;
        key = id;
      }
      const third = pi === 2;
      const likeStr = neg ? (third ? "doesn't like" : "don't like") : (third ? "likes" : "like");
      const enLine = `*${who} ${likeStr} ${en}.*`;
      const steps = [`The thing liked is **${thing}**: ${plural ? "plural, so the verb is **gustan**" : "one thing or an activity, so the verb is **gusta**"}.`,
        `${who} → **${pron}**.`];
      const verb = plural ? "gustan" : "gusta";
      const ans = `${pron} ${verb}`;
      steps.push(`${neg ? "No " + ans : cap(ans)} ${thing}. ${say(TAG, `${neg ? "No " + ans : cap(ans)} ${thing}`)}`);
      const data = { lang: "es", gen: "gustar", pi, plural, neg, key };
      if (level === 1) {
        const choices = ["gusta", "gustan"];
        return { q: `Complete the sentence:\n\nMe [[blank]] ${thing}.\n\n${enLine}`, a: { kind: "choice", index: choices.indexOf(verb) }, choices, keypad: "choice",
          hints: ["Look at what is liked: one thing or several?", "Plural thing → gustan; one thing or an activity → gusta."], steps: [...steps, `Answer: ${verb}`], data: { ...data, opts: choices } };
      }
      const q = `Complete the sentence:\n\n${neg ? "No " : ""}[[blank]] ${thing}.\n\n${enLine}`;
      const hints = ["First choose the pronoun for the person who likes it: me, te, le, nos, les.", "Then look at the thing liked: plural → gustan; one thing or an activity → gusta."];
      if (level >= 4) return { q, a: { kind: "text", accept: acceptList([ans]), spell: true, display: ans }, keypad: "text", hints, steps: [...steps, `Answer: ${ans}`], data };
      const pool = [];
      for (const [pp] of GPRON) for (const vv of ["gusta", "gustan"]) pool.push(`${pp} ${vv}`);
      pool.push(`${pron === "me" ? "yo" : pron} ${verb === "gusta" ? "gusto" : "gustan"}`);
      const { opts, index, labels } = choose(r, ans, pool.filter((x) => x !== ans), L(level, [2, 4, 4, 4, 4]), (x) => x);
      return { q, a: { kind: "choice", index }, choices: labels, keypad: "choice", hints, steps: [...steps, `Answer: ${ans}`], data: { ...data, opts } };
    },
  },
};

/* --------------------------------------------------------------- skills */
const S = (id, name, grade, topic, gen, params, extra = {}) => ({ id: "lang-es-" + id, name, grade, category: "spanish", topic, gen, params: { lang: "es", ...params }, ...extra });
export const SKILLS = [
  S("pk-colors", "Colours in Spanish", "prek", "First words", "lang.picture", { topics: ["colors"] }, { keywords: ["colores", "rojo", "azul"] }),
  S("pk-animals", "Animals in Spanish", "prek", "First words", "lang.picture", { topics: ["animals"] }, { keywords: ["animales", "perro", "gato"] }),
  S("pk-numbers", "Count to 10 in Spanish", "prek", "Numbers", "lang.numbers", { max: 10, pic: true }, { keywords: ["uno dos tres"] }),
  S("k-family", "Family words in Spanish", "k", "First words", "lang.picture", { topics: ["family"] }, { keywords: ["familia", "mamá"] }),
  S("k-body", "Body parts in Spanish", "k", "First words", "lang.picture", { topics: ["body"] }, { keywords: ["cuerpo"] }),
  S("k-greetings", "Hello and goodbye in Spanish", "k", "Greetings", "lang.vocab", { topics: ["greetings"] }, { keywords: ["hola", "adiós", "gracias"] }),
  S("k-listen", "Listen and choose (colours and animals)", "k", "Listening", "lang.vocab", { topics: ["colors", "animals"], mode: "listen" }),
  S("g1-classroom", "Classroom objects in Spanish", "1", "School", "lang.picture", { topics: ["classroom"] }),
  S("g1-food", "Food in Spanish", "1", "Food", "lang.picture", { topics: ["food"] }, { keywords: ["comida"] }),
  S("g1-numbers20", "Numbers to 20 in Spanish", "1", "Numbers", "lang.numbers", { max: 20 }),
  S("g2-days", "Days of the week in Spanish", "2", "Calendar", "lang.vocab", { topics: ["days"] }, { keywords: ["lunes", "días"] }),
  S("g2-months", "Months in Spanish", "2", "Calendar", "lang.vocab", { topics: ["months"] }, { keywords: ["meses"] }),
  S("g2-weather", "Weather in Spanish", "2", "Weather", "lang.picture", { topics: ["weather"] }, { keywords: ["tiempo", "hace calor"] }),
  S("g2-clothes", "Clothes in Spanish", "2", "Clothes", "lang.picture", { topics: ["clothes"] }, { keywords: ["ropa"] }),
  S("g3-numbers100", "Numbers to 100 in Spanish", "3", "Numbers", "lang.numbers", { max: 100 }),
  S("g3-articles", "el or la? Noun gender", "3", "Grammar basics", "lang.gender", { topics: ["animals", "classroom", "food", "family", "clothes", "house", "body"] }, { keywords: ["artículos", "género"] }),
  S("g3-house", "Home and rooms in Spanish", "3", "Home", "lang.vocab", { topics: ["house"] }),
  S("g3-match", "Match Spanish words to meanings", "3", "Vocabulary review", "lang.match", { topics: ["animals", "food", "colors", "family"] }),
  S("g4-plurals", "Plural nouns in Spanish", "4", "Grammar basics", "lang.plural", { topics: ["animals", "classroom", "food", "clothes", "nature", "transport", "places", "house", "body"] }),
  S("g4-places", "Places and transport in Spanish", "4", "Town", "lang.vocab", { topics: ["places", "transport"] }),
  S("g4-phrases", "Polite phrases and question words", "4", "Conversation", "lang.vocab", { topics: ["greetings", "questions"] }),
  S("g4-nature", "Nature words in Spanish", "4", "Nature", "lang.vocab", { topics: ["nature", "weather"] }),
  S("g5-sentences", "Build simple Spanish sentences", "5", "Sentences", "lang.order", { set: "basic" }),
  S("g5-verbs-time", "Action verbs and time words", "5", "Vocabulary", "lang.vocab", { topics: ["actions", "time"] }),
  S("g5-listen", "Listening review (all topics)", "5", "Listening", "lang.vocab", { topics: [], mode: "listen" }),
  S("g6-present-ar", "Present tense: regular -ar verbs", "6", "Present tense", "lang.conj", { tense: "present", set: "ar" }, { keywords: ["hablar", "conjugation"] }),
  S("g6-present-erir", "Present tense: regular -er and -ir verbs", "6", "Present tense", "lang.conj", { tense: "present", set: "erir" }, { keywords: ["comer", "vivir"] }),
  S("g6-adjectives", "Adjective agreement", "6", "Adjectives", "lang.adj", {}, { keywords: ["concordancia"] }),
  S("g7-present-irr", "Present tense: common irregular verbs", "7", "Present tense", "lang.conj", { tense: "present", set: "irr" }, { keywords: ["ser", "ir", "tener"] }),
  S("g7-time", "Telling time in Spanish", "7", "Time", "lang.time", {}, { keywords: ["¿qué hora es?"] }),
  S("g7-gustar", "Likes and dislikes with gustar", "7", "Expressing opinions", "lang.es.gustar", {}, { keywords: ["me gusta"] }),
  S("g7-questions", "Question words in context", "7", "Questions", "lang.cloze", { bank: "questions" }),
  S("g8-stem", "Stem-changing verbs (e→ie, o→ue, e→i)", "8", "Present tense", "lang.conj", { tense: "present", set: "stem" }, { keywords: ["boot verbs"] }),
  S("g8-questions-neg", "Build questions and negative sentences", "8", "Sentences", "lang.order", { set: "questions" }),
  S("g8-numbers1000", "Numbers to 1000 in Spanish", "8", "Numbers", "lang.numbers", { max: 1000, min: 20 }),
  S("g9-preterite", "Preterite: regular verbs", "9", "Past tenses", "lang.conj", { tense: "preterite", set: "reg" }),
  S("g9-ser-estar", "Ser vs estar", "9", "Grammar", "lang.cloze", { bank: "serEstar" }),
  S("g9-reflexive", "Reflexive verbs (daily routine)", "9", "Present tense", "lang.conj", { tense: "present", set: "refl" }),
  S("g9-dialogues", "Read Spanish dialogues", "9", "Reading", "lang.reading", { set: "dialogue" }),
  S("g10-preterite-irr", "Preterite: irregular verbs", "10", "Past tenses", "lang.conj", { tense: "preterite", set: "pretirr" }),
  S("g10-imperfect", "The imperfect tense", "10", "Past tenses", "lang.conj", { tense: "imperfect", set: "mix" }),
  S("g10-pret-imp", "Preterite or imperfect?", "10", "Past tenses", "lang.cloze", { bank: "pretImp" }),
  S("g10-future", "The simple future", "10", "Future", "lang.conj", { tense: "future", set: "mix" }),
  S("g11-obj-pron", "Direct and indirect object pronouns", "11", "Grammar", "lang.cloze", { bank: "objPron" }),
  S("g11-subjunctive", "Present subjunctive forms", "11", "Subjunctive", "lang.conj", { tense: "subjunctive", set: "mix" }),
  S("g11-subj-use", "When to use the subjunctive", "11", "Subjunctive", "lang.cloze", { bank: "subjTrig" }),
  S("g12-conditional", "The conditional", "12", "Conditional", "lang.conj", { tense: "conditional", set: "mix" }),
  S("g12-por-para", "Por vs para", "12", "Grammar", "lang.cloze", { bank: "porPara" }),
  S("g12-reading", "Read Spanish passages", "12", "Reading", "lang.reading", { set: "passage" }),
  S("g12-sentences-adv", "Build complex Spanish sentences", "12", "Sentences", "lang.order", { set: "advanced" }),
  S("c-impsubj", "Imperfect subjunctive forms", "college", "Subjunctive", "lang.conj", { tense: "impsubj", set: "mix" }),
  S("c-si", "Si clauses (conditional sentences)", "college", "Subjunctive", "lang.cloze", { bank: "siClauses" }),
  S("c-idioms", "Spanish idioms", "college", "Idioms & culture", "lang.facts", { bank: "idioms" }),
  S("c-culture", "The Spanish-speaking world", "college", "Idioms & culture", "lang.facts", { bank: "culture" }),
  S("c-translate", "Translate Spanish sentences", "college", "Translation", "lang.translate", {}),
];
