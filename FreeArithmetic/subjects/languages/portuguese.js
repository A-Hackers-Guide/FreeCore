// FreeArithmetic Languages: Brazilian Portuguese (pt-BR).
import { parseBank, acceptList, say } from "./common.js";

const TAG = "pt-BR";
// word|alternatives / gender / plural (only when the rule below does not give it; "-" = no plural taught)
const BANK = parseBank(`
red=vermelho
blue=azul
green=verde
yellow=amarelo
black=preto
white=branco
orange=laranja
purple=roxo
brown=marrom
pink=rosa
gray=cinza
dog=cachorro|cão/m
cat=gato/m
bird=pássaro/m
fish=peixe/m
horse=cavalo/m
cow=vaca/f
pig=porco/m
duck=pato/m
rabbit=coelho/m
mouse=rato/m
lion=leão/m/leões
elephant=elefante/m
bear=urso/m
frog=sapo/m
monkey=macaco/m
snake=cobra/f
sheep=ovelha/f
chicken=galinha/f
tiger=tigre/m
turtle=tartaruga/f
mother=mãe/f
father=pai/m
brother=irmão/m/irmãos
sister=irmã/f
grandmother=avó/f
grandfather=avô/m
baby=bebê/m
family=família/f
son=filho/m
daughter=filha/f
uncle=tio/m
aunt=tia/f
eye=olho/m
ear=orelha/f
nose=nariz/m
mouth=boca/f
hand=mão/f/mãos
foot=pé/m
arm=braço/m
leg=perna/f
tooth=dente/m
head=cabeça/f
hair=cabelo/m
face=rosto/m
hello=oi|olá
goodbye=tchau|adeus
goodmorning=bom dia
goodafternoon=boa tarde
goodnight=boa noite
please=por favor
thanks=obrigado|obrigada
welcome=de nada
yes=sim
no=não
excuse=com licença|desculpe
seeyou=até logo|até mais
howareyou=Tudo bem?|Como vai?
myname=meu nome é|eu me chamo
nicetomeet=muito prazer|prazer
book=livro/m
pencil=lápis/m/lápis
pen=caneta/f
notebook=caderno/m
chair=cadeira/f
door=porta/f
paper=papel/m
backpack=mochila/f
ruler=régua/f
computer=computador/m
school=escola/f
table=mesa/f
window=janela/f
apple=maçã/f
banana=banana/f
bread=pão/m/pães
milk=leite/m/-
water=água/f
egg=ovo/m
cheese=queijo/m
orange_f=laranja/f
strawberry=morango/m
grape=uva/f
tomato=tomate/m
carrot=cenoura/f
potato=batata/f
meat=carne/f
rice=arroz/m/-
soup=sopa/f
cake=bolo/m
icecream=sorvete/m
juice=suco/m
coffee=café/m
monday=segunda-feira|segunda
tuesday=terça-feira|terça
wednesday=quarta-feira|quarta
thursday=quinta-feira|quinta
friday=sexta-feira|sexta
saturday=sábado
sunday=domingo
january=janeiro
february=fevereiro
march=março
april=abril
may=maio
june=junho
july=julho
august=agosto
september=setembro
october=outubro
november=novembro
december=dezembro
hot=está quente|faz calor
cold=está frio|faz frio
sunny=está ensolarado|faz sol
raining=está chovendo
snowing=está nevando
windy=está ventando
cloudy=está nublado
shirt=camisa/f
pants=calça/f
dress=vestido/m
shoe=sapato/m
sock=meia/f
hat=chapéu/m
coat=casaco/m
scarf=cachecol/m/cachecóis
glove=luva/f
skirt=saia/f
house=casa/f
bed=cama/f
kitchen=cozinha/f
bedroom=quarto/m
bathroom=banheiro/m
garden=jardim/m
livingroom=sala de estar|sala/f/salas de estar
room=cômodo/m
city=cidade/f
beach=praia/f
hospital=hospital/m
park=parque/m
store=loja/f
restaurant=restaurante/m
library=biblioteca/f
street=rua/f
airport=aeroporto/m
sun=sol/m
moon=lua/f
star=estrela/f
tree=árvore/f
flower=flor/f
sea=mar/m
mountain=montanha/f
river=rio/m
sky=céu/m
car=carro/m
bus=ônibus/m/ônibus
train=trem/m
plane=avião/m/aviões
bicycle=bicicleta/f
boat=barco/m
boy=menino/m
girl=menina/f
man=homem/m
woman=mulher/f
eat=comer
drink=beber
speak=falar
sleep=dormir
run=correr
read=ler
write=escrever
play=brincar|jogar
sing=cantar
dance=dançar
live=morar|viver
swim=nadar
today=hoje
tomorrow=amanhã
yesterday=ontem
now=agora
always=sempre
never=nunca
week=semana/f
year=ano/m
what=o quê?|que?
who=quem?
where=onde?
when=quando?
why=por quê?
how=como?
howmany=quantos?
`, "eu");

const isNoun = (e) => e.g === "m" || e.g === "f";
const gOf = (e) => e.g;

/* plurals */
export function pluralWord(w) {
  if (/ão$/.test(w)) return w.slice(0, -2) + "ões";
  if (/[aeiouáéíóúâêôã]$/.test(w)) return w + "s";
  if (/m$/.test(w)) return w.slice(0, -1) + "ns";
  if (/al$/.test(w)) return w.slice(0, -2) + "ais";
  if (/el$/.test(w)) return w.slice(0, -2) + "éis";
  if (/ol$/.test(w)) return w.slice(0, -2) + "óis";
  if (/ul$/.test(w)) return w.slice(0, -2) + "uis";
  if (/[rz]$/.test(w)) return w + "es";
  return w;
}
const pluralOf = (e) => (e.pl === "-" ? "" : e.pl || pluralWord(e.w));
function pluralWhy(e) {
  const w = e.w, pl = pluralOf(e);
  if (e.pl && e.pl !== pluralWord(w)) {
    if (/ão$/.test(w)) return `Words in **-ão** have three possible plurals (-ões, -ães, -ãos); **${w}** takes **${pl}**, so learn it by heart.`;
    if (pl === w) return `**${w}** ends in an unstressed -s, so it does not change in the plural.`;
    return `**${w}** has a special plural: **${pl}**.`;
  }
  if (/ão$/.test(w)) return "Most words in **-ão** change to **-ões**.";
  if (/[aeiouáéíóúâêôã]$/.test(w)) return "The word ends in a vowel, so just add **-s**.";
  if (/m$/.test(w)) return "Words ending in **-m** change it to **-ns**.";
  if (/[aeou]l$/.test(w)) return "Words ending in **-l** drop it and add **-is** (al → ais, el → éis, ol → óis, ul → uis).";
  return "Words ending in **-r** or **-z** add **-es**.";
}
function pluralWrong(e) {
  const w = e.w, out = [w + "s", w + "es"];
  if (/ão$/.test(w)) out.push(w.slice(0, -2) + "ões", w.slice(0, -2) + "ães", w.slice(0, -2) + "ãos");
  if (/m$/.test(w)) out.push(w.slice(0, -1) + "ns", w + "ns");
  if (/l$/.test(w)) out.push(w.slice(0, -1) + "is", w.slice(0, -1) + "es");
  if (/[rz]$/.test(w)) out.push(w + "s", w + "is");
  out.push(w);
  return [...new Set(out)];
}

/* articles */
const art = (e, mode) => (mode === "indef" ? (e.g === "f" ? "uma" : "um") : mode === "defpl" ? (e.g === "f" ? "as" : "os") : e.g === "f" ? "a" : "o");
const np = (e, mode) => `${art(e, mode)} ${mode === "defpl" ? pluralOf(e) : e.w}`;
const artSet = (e, mode) => (mode === "indef" ? ["um", "uma"] : mode === "defpl" ? ["os", "as"] : ["o", "a"]);
function gTip(e) {
  const w = e.w;
  if (w === "mão") return "Watch out: *mão* is feminine: **a mão**.";
  if (w === "dia" || w === "mapa") return `*${w}* ends in -a but is masculine.`;
  if (/o$/.test(w) && e.g === "m") return "Nouns ending in **-o** are almost always masculine.";
  if (/a$/.test(w) && e.g === "f") return "Most nouns ending in **-a** are feminine.";
  if (/(ção|dade|gem)$/.test(w)) return "Nouns ending in -ção, -dade and -gem are feminine.";
  return "This ending does not show the gender clearly, so learn the noun together with its article.";
}

/* numbers */
const U = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const TN = { 2: "vinte", 3: "trinta", 4: "quarenta", 5: "cinquenta", 6: "sessenta", 7: "setenta", 8: "oitenta", 9: "noventa" };
function numWord(n) {
  if (n < 20) return U[n];
  if (n < 100) { const t = TN[Math.floor(n / 10)], u = n % 10; return u ? `${t} e ${U[u]}` : t; }
  if (n === 100) return "cem";
  return String(n);
}
const numVariants = (n) => {
  const w = numWord(n), out = [w];
  if (n === 14) out.push("catorze");
  const pt = { 16: "dezasseis", 17: "dezassete", 19: "dezanove" };
  if (pt[n]) out.push(pt[n]);
  return out;
};
const HOUR = (h) => (h === 1 ? "uma" : h === 2 ? "duas" : numWord(h));

/* verbs: Brazilian persons eu (0), ele/ela/você (2), nós (3), eles/elas/vocês (5) */
const PIDX = { 0: 0, 2: 1, 3: 2, 5: 3 };
const PRON = { 0: "eu", 2: "ele / ela / você", 3: "nós", 5: "eles / elas / vocês" };
const END = {
  present: { ar: ["o", "a", "amos", "am"], er: ["o", "e", "emos", "em"], ir: ["o", "e", "imos", "em"] },
  preterite: { ar: ["ei", "ou", "amos", "aram"], er: ["i", "eu", "emos", "eram"], ir: ["i", "iu", "imos", "iram"] },
};
const F = (s) => s.split(" ");
const V = (inf, en, x = {}) => ({ inf, en, ...x });
const VERBS = [
  ...[["falar", "to speak"], ["morar", "to live"], ["trabalhar", "to work"], ["estudar", "to study"], ["cantar", "to sing"], ["dançar", "to dance"],
    ["andar", "to walk"], ["comprar", "to buy"], ["gostar", "to like"], ["nadar", "to swim"], ["jogar", "to play (a game)"], ["tocar", "to play (music) / to touch"],
    ["chegar", "to arrive"], ["começar", "to begin"], ["ficar", "to stay"], ["olhar", "to look"], ["escutar", "to listen"], ["viajar", "to travel"], ["ajudar", "to help"], ["lavar", "to wash"]].map(([i, e]) => V(i, e)),
  ...[["comer", "to eat"], ["beber", "to drink"], ["correr", "to run"], ["vender", "to sell"], ["aprender", "to learn"], ["escrever", "to write"], ["entender", "to understand"], ["viver", "to live"], ["receber", "to receive"]].map(([i, e]) => V(i, e)),
  ...[["abrir", "to open"], ["partir", "to leave"], ["assistir", "to watch"], ["decidir", "to decide"], ["discutir", "to discuss"], ["dividir", "to share / to divide"], ["insistir", "to insist"]].map(([i, e]) => V(i, e)),
  V("ser", "to be (permanent)", { irr: 1, present: F("sou é somos são"), preterite: F("fui foi fomos foram") }),
  V("estar", "to be (temporary)", { irr: 1, present: F("estou está estamos estão"), preterite: F("estive esteve estivemos estiveram") }),
  V("ter", "to have", { irr: 1, present: F("tenho tem temos têm"), preterite: F("tive teve tivemos tiveram") }),
  V("ir", "to go", { irr: 1, present: F("vou vai vamos vão"), preterite: F("fui foi fomos foram") }),
  V("fazer", "to do / to make", { irr: 1, present: F("faço faz fazemos fazem"), preterite: F("fiz fez fizemos fizeram") }),
  V("poder", "to be able to", { irr: 1, present: F("posso pode podemos podem"), preterite: F("pude pôde pudemos puderam") }),
  V("querer", "to want", { irr: 1, present: F("quero quer queremos querem"), preterite: F("quis quis quisemos quiseram") }),
  V("dizer", "to say", { irr: 1, present: F("digo diz dizemos dizem"), preterite: F("disse disse dissemos disseram") }),
  V("ver", "to see", { irr: 1, present: F("vejo vê vemos veem"), preterite: F("vi viu vimos viram") }),
  V("vir", "to come", { irr: 1, present: F("venho vem vimos vêm"), preterite: F("vim veio viemos vieram") }),
  V("dar", "to give", { irr: 1, present: F("dou dá damos dão"), preterite: F("dei deu demos deram") }),
  V("saber", "to know", { irr: 1, present: F("sei sabe sabemos sabem"), preterite: F("soube soube soubemos souberam") }),
  V("trazer", "to bring", { irr: 1, present: F("trago traz trazemos trazem"), preterite: F("trouxe trouxe trouxemos trouxeram") }),
];
const VERB = Object.fromEntries(VERBS.map((v) => [v.inf, v]));
const clsOf = (v) => v.inf.slice(-2);
const stemOf = (v) => v.inf.slice(0, -2);
function conj(v, tense, p) {
  const k = PIDX[p];
  if (v[tense]) return v[tense][k];
  let st = stemOf(v);
  const e = END[tense][clsOf(v)][k];
  if (tense === "preterite" && k === 0 && clsOf(v) === "ar") {
    if (/c$/.test(st)) st = st.slice(0, -1) + "qu";
    else if (/g$/.test(st)) st += "u";
    else if (/ç$/.test(st)) st = st.slice(0, -1) + "c";
  }
  return st + e;
}

/* adjectives */
const A = (base, en, kind, forms) => ({ base, en, kind, forms });
const ADJS = [
  A("alto", "tall", "being"), A("baixo", "short", "being"), A("bonito", "pretty", "any"), A("novo", "new", "thing"), A("velho", "old", "any"),
  A("pequeno", "small", "any"), A("vermelho", "red", "thing"), A("branco", "white", "thing"), A("cansado", "tired", "being"), A("simpático", "nice", "being"),
  A("grande", "big", "any"), A("inteligente", "intelligent", "being"), A("alegre", "cheerful", "being"), A("verde", "green", "thing"), A("triste", "sad", "being"),
  A("azul", "blue", "thing", ["azul", "azul", "azuis", "azuis"]), A("fácil", "easy", "thing", ["fácil", "fácil", "fáceis", "fáceis"]),
  A("difícil", "difficult", "thing", ["difícil", "difícil", "difíceis", "difíceis"]), A("legal", "cool", "any", ["legal", "legal", "legais", "legais"]),
  A("feliz", "happy", "being", ["feliz", "feliz", "felizes", "felizes"]), A("trabalhador", "hard-working", "being", ["trabalhador", "trabalhadora", "trabalhadores", "trabalhadoras"]),
  A("barato", "cheap", "thing"), A("caro", "expensive", "thing"), A("rápido", "fast", "any"),
];
function agree(adj, g, pl) {
  if (adj.forms) return adj.forms[(g === "f" ? 1 : 0) + (pl ? 2 : 0)];
  const b = adj.base;
  if (/o$/.test(b)) return b.slice(0, -1) + (g === "f" ? "a" : "o") + (pl ? "s" : "");
  return b + (pl ? "s" : "");
}
const adjForms = (adj) => [...new Set([agree(adj, "m", false), agree(adj, "f", false), agree(adj, "m", true), agree(adj, "f", true)])];
const AN = (w, pl, g, en, kind) => ({ w, pl, g, en, kind });
const ADJ_NOUNS = [
  AN("livro", "livros", "m", "book", "thing"), AN("casa", "casas", "f", "house", "thing"), AN("carro", "carros", "m", "car", "thing"),
  AN("camisa", "camisas", "f", "shirt", "thing"), AN("bicicleta", "bicicletas", "f", "bicycle", "thing"), AN("computador", "computadores", "m", "computer", "thing"),
  AN("mesa", "mesas", "f", "table", "thing"), AN("sapato", "sapatos", "m", "shoe", "thing"), AN("prova", "provas", "f", "test", "thing"), AN("exercício", "exercícios", "m", "exercise", "thing"),
  AN("menino", "meninos", "m", "boy", "being"), AN("menina", "meninas", "f", "girl", "being"), AN("professor", "professores", "m", "teacher (male)", "being"),
  AN("professora", "professoras", "f", "teacher (female)", "being"), AN("irmão", "irmãos", "m", "brother", "being"), AN("irmã", "irmãs", "f", "sister", "being"),
  AN("homem", "homens", "m", "man", "being"), AN("mulher", "mulheres", "f", "woman", "being"), AN("cachorro", "cachorros", "m", "dog", "both"), AN("gata", "gatas", "f", "cat (female)", "both"),
];
function adjSentence(noun, adj, pl, form) {
  const a = pl ? (noun.g === "f" ? "As" : "Os") : noun.g === "f" ? "A" : "O";
  const pre = `${a} ${pl ? noun.pl : noun.w} ${pl ? "são" : "é"}`;
  return { pre, full: `${pre} ${form}.` };
}
function agreeWhy(adj, g, pl) {
  const f = agree(adj, g, pl), need = `${g === "f" ? "feminine" : "masculine"} ${pl ? "plural" : "singular"}`;
  if (adj.forms) return `**${adj.base}** has the forms ${adjForms(adj).join(", ")}. We need the ${need}: **${f}**.`;
  if (/o$/.test(adj.base)) return `Adjectives in **-o** have four forms: -o, -a, -os, -as. We need the ${need}: **${f}**.`;
  return `Adjectives in **-e** don't change for gender; add **-s** for the plural. We need the ${need}: **${f}**.`;
}

/* time (Brazilian style: "quinze para as três") */
function timePhrase(h, m) {
  if (m === 0) return h === 1 ? "É uma hora." : `São ${HOUR(h)} horas.`;
  if (m <= 30) return `${h === 1 ? "É" : "São"} ${HOUR(h)} e ${m === 30 ? "meia" : numWord(m)}.`;
  const nh = (h % 12) + 1;
  return `${numWord(60 - m).charAt(0).toUpperCase() + numWord(60 - m).slice(1)} para ${nh === 1 ? "a uma" : `as ${HOUR(nh)}`}.`;
}
function timeSteps(h, m) {
  const out = [];
  if (m <= 30) {
    out.push(h === 1 ? "With one o'clock use the singular: **É uma**." : `With other hours use the plural: **São ${HOUR(h)}**.`);
    out.push(m === 0 ? "On the hour, add **hora / horas**." : m === 30 ? "Half past: **e meia**." : `Add the minutes with **e**: e ${numWord(m)}.`);
  } else {
    out.push(`After half past, Brazilians often count the minutes **to** the next hour: ${60 - m} **para** ${(h % 12) + 1}.`);
  }
  out.push("Hours are feminine (*a hora*), so 1 and 2 are **uma** and **duas**.");
  return out;
}

const TENSE_LESSON = {
  ar: `# Present tense: -ar verbs\n\nIn Brazil, you mostly need four forms: **eu**, **ele / ela / você**, **nós** and **eles / elas / vocês**. (Você uses the same verb form as ele.)\n\nfalar → **eu falo, ele fala, nós falamos, eles falam**\n\nTake off -ar and add **-o, -a, -amos, -am**.\n\n*Você fala português?* = Do you speak Portuguese? *Nós moramos em Recife.* = We live in Recife.`,
  erir: `# Present tense: -er and -ir verbs\n\n-er (comer): com**o**, com**e**, com**emos**, com**em**\n-ir (abrir): abr**o**, abr**e**, abr**imos**, abr**em**\n\nOnly the nós form differs: **-emos** vs **-imos**.\n\nRemember that in Brazil *você* and *vocês* take the third-person forms: *você come, vocês comem*.`,
  irr: `# Irregular verbs in the present\n\nser: sou, é, somos, são\nestar: estou, está, estamos, estão\nter: tenho, tem, temos, têm (the plural has a circumflex)\nir: vou, vai, vamos, vão\nfazer: faço, faz, fazemos, fazem\n\nOthers: poder (posso), querer (quero), dizer (digo), ver (vejo), vir (venho), dar (dou), saber (sei), trazer (trago).\n\nNotice how many of them have an unusual **eu** form; the other forms are often close to regular.`,
  preterite: `# The preterite (pretérito perfeito)\n\nThe preterite describes finished actions: *Ontem eu comi pizza.*\n\n-ar: falei, falou, falamos, falaram\n-er: comi, comeu, comemos, comeram\n-ir: abri, abriu, abrimos, abriram\n\nThe nós form of -ar and -ir verbs looks the same as the present; context tells you the time.\n\nSpelling in the eu form: -car → **-quei** (toquei), -gar → **-guei** (cheguei), -çar → **-cei** (comecei).\n\nIrregulars: ser / ir → fui, foi, fomos, foram; ter → tive; estar → estive; fazer → fiz; poder → pude; querer → quis; dizer → disse; vir → vim; dar → dei; saber → soube; trazer → trouxe.`,
};

const CLOZE = {
  serEstar: {
    prompt: "Choose **ser** or **estar** to complete the sentence.",
    hint: "ser: identity, origin, profession, characteristics, time. estar: location, temporary states and feelings, -ndo actions.",
    lesson: `# Ser or estar?\n\nBoth mean "to be".\n\n**ser** (sou, é, somos, são) is for what something *is*: identity, nationality, profession, permanent characteristics, time and dates. *Ela é médica. Nós somos do Brasil. São três horas.*\n\n**estar** (estou, está, estamos, estão) is for how or where something *is*: temporary states, feelings, location of people and things, and the -ndo form. *Estou cansado. O livro está na mesa. Eles estão estudando.*\n\nThe meaning can change: *Ele é chato* (he is boring) vs *Ele está chato* (he is being annoying today).`,
    items: [
      ["Eu ___ brasileiro.", "sou", ["estou", "é", "está"], "I am Brazilian.", "Nationality is identity: **ser**."],
      ["Ela ___ muito cansada hoje.", "está", ["é", "estou", "são"], "She is very tired today.", "Tiredness is a temporary state: **estar**."],
      ["O livro ___ na mesa.", "está", ["é", "são", "estão"], "The book is on the table.", "Location of a thing: **estar**."],
      ["Nós ___ estudantes.", "somos", ["estamos", "são", "sou"], "We are students.", "What you are (role): **ser**."],
      ["___ duas horas.", "São", ["Estão", "É", "Está"], "It is two o'clock.", "Time uses **ser**, plural with plural hours."],
      ["Vocês ___ em casa?", "estão", ["são", "está", "somos"], "Are you at home?", "Location of people: **estar**."],
      ["Meu pai ___ professor.", "é", ["está", "sou", "estão"], "My father is a teacher.", "Profession: **ser**."],
      ["Eles ___ jogando futebol.", "estão", ["são", "é", "estamos"], "They are playing football.", "With the -ndo form use **estar**."],
      ["A festa ___ no sábado.", "é", ["está", "são", "estou"], "The party is on Saturday.", "Events (when / where they take place) use **ser**."],
      ["Eu ___ feliz porque passei na prova.", "estou", ["sou", "está", "é"], "I am happy because I passed the test.", "A feeling caused by something today: **estar**."],
      ["Minha casa ___ grande e amarela.", "é", ["está", "são", "estão"], "My house is big and yellow.", "Characteristics: **ser**."],
      ["O café ___ frio! Que pena.", "está", ["é", "são", "estou"], "The coffee is cold! What a shame.", "A change in condition: **estar**."],
    ],
  },
  contractions: {
    prompt: "Choose the correct contraction.",
    hint: "de + o = do, de + a = da, em + o = no, em + a = na; add -s for plurals.",
    lesson: `# Contractions: do, da, no, na\n\nPortuguese joins the prepositions **de** (of, from) and **em** (in, on, at) with the definite article:\n\nde + o = **do**, de + a = **da**, de + os = **dos**, de + as = **das**\nem + o = **no**, em + a = **na**, em + os = **nos**, em + as = **nas**\n\n*O livro do professor* (the teacher's book). *Moro na cidade* (I live in the city).\n\nThe article depends on the gender and number of the noun that follows. City names usually take no article: *Moro em São Paulo*.`,
    items: [
      ["O livro está ___ mesa.", "na", ["no", "nas", "da"], "The book is on the table.", "em + a (mesa is feminine) = **na**."],
      ["Eu moro ___ Brasil.", "no", ["na", "do", "em"], "I live in Brazil.", "em + o (o Brasil) = **no**."],
      ["Este é o carro ___ meu pai.", "do", ["da", "no", "dos"], "This is my father's car.", "de + o (o pai) = **do**."],
      ["Ela é ___ cidade de Salvador.", "da", ["do", "na", "das"], "She is from the city of Salvador.", "de + a (a cidade) = **da**."],
      ["As crianças brincam ___ parques.", "nos", ["nas", "no", "dos"], "The children play in the parks.", "em + os (os parques) = **nos**."],
      ["Gosto ___ praias do Nordeste.", "das", ["dos", "da", "nas"], "I like the beaches of the Northeast.", "gostar de + as (as praias) = **das**."],
      ["O gato está ___ quarto.", "no", ["na", "do", "nos"], "The cat is in the bedroom.", "em + o (o quarto) = **no**."],
      ["Ele chegou ___ escola às oito.", "na", ["no", "dos", "nas"], "He arrived at school at eight.", "In Brazil, *chegar em*: em + a = **na**."],
      ["Os sapatos ___ meninos estão aqui.", "dos", ["das", "do", "nos"], "The boys' shoes are here.", "de + os (os meninos) = **dos**."],
      ["Vamos nadar ___ mar.", "no", ["na", "do", "nos"], "Let's swim in the sea.", "em + o (o mar) = **no**."],
    ],
  },
};

const SENTENCES = {
  basic: [
    ["Eu tenho um cachorro.", "I have a dog."], ["A casa é grande.", "The house is big."], ["Ela come uma maçã.", "She is eating an apple."],
    ["Nós moramos no Brasil.", "We live in Brazil."], ["O gato é preto.", "The cat is black."], ["Eu gosto de sorvete.", "I like ice cream."],
    ["Minha irmã tem dez anos.", "My sister is ten years old."], ["Hoje está muito quente.", "Today it is very hot.", ["Está muito quente hoje."]], ["As crianças brincam no parque.", "The children play in the park."],
    ["Meu pai trabalha no hospital.", "My father works at the hospital."], ["O livro está na mesa.", "The book is on the table."], ["Qual é o seu nome?", "What is your name?"],
    ["Eu não como carne.", "I don't eat meat."], ["Onde mora a sua família?", "Where does your family live?"], ["Vou para a escola de ônibus.", "I go to school by bus.", ["Vou de ônibus para a escola."]],
  ],
};
const READINGS = {
  dialogue: [
    { title: "Na padaria", text: ["Atendente: Bom dia! O que você deseja?", "Lucas: Bom dia! Quero quatro pães e um café com leite, por favor.", "Atendente: Mais alguma coisa?", "Lucas: Não, obrigado. Quanto é?", "Atendente: São nove reais.", "Lucas: Aqui está. Tchau!"],
      qs: [["How many bread rolls does Lucas want?", "Four", ["Two", "Nine", "One"], "«Quero quatro pães»."],
        ["What drink does he order?", "Coffee with milk", ["Orange juice", "Tea", "Water"], "«um café com leite»."],
        ["How much does he pay?", "Nine reais", ["Four reais", "Ten reais", "Nineteen reais"], "«São nove reais»."]] },
    { title: "Um colega novo", text: ["Ana: Oi! Você é novo aqui?", "Pedro: Sou, sim. Meu nome é Pedro. Sou de Fortaleza.", "Ana: Muito prazer! Eu sou a Ana. Quantos anos você tem?", "Pedro: Tenho doze anos. E você?", "Ana: Também! Você gosta de futebol?", "Pedro: Adoro! Jogo todo domingo com meu irmão."],
      qs: [["Where is Pedro from?", "Fortaleza", ["Recife", "São Paulo", "Rio de Janeiro"], "«Sou de Fortaleza»."],
        ["How old is Ana?", "Twelve", ["Eleven", "Ten", "Thirteen"], "Pedro is twelve and Ana says «Também!» (me too)."],
        ["When does Pedro play football?", "Every Sunday", ["Every Saturday", "Every day", "Never"], "«Jogo todo domingo»."]] },
    { title: "Na rodoviária", text: ["Passageira: Com licença, a que horas sai o ônibus para Curitiba?", "Funcionário: Sai às dez e meia, da plataforma seis.", "Passageira: E quanto tempo dura a viagem?", "Funcionário: Mais ou menos seis horas.", "Passageira: Obrigada!"],
      qs: [["Where is the passenger going?", "Curitiba", ["Campinas", "Brasília", "Belém"], "«o ônibus para Curitiba»."],
        ["When does the bus leave?", "At 10:30", ["At 6:00", "At 10:00", "At 6:30"], "«Sai às dez e meia»."],
        ["How long is the trip?", "About six hours", ["Half an hour", "Ten hours", "Sixteen hours"], "«Mais ou menos seis horas»."]] },
  ],
};
const TRANS = [
  ["Eu estou com fome.", "I'm hungry.", ["Eu sou fome.", "Eu tenho com fome."], ["I am with my friend.", "I was hungry."], "Brazilians say *estar com fome* (to be with hunger)."],
  ["Eu gosto de livros.", "I like books.", ["Eu gosto livros.", "Livros gostam de mim."], ["Books like me.", "I liked the book."], "*Gostar* always needs **de**."],
  ["Nós fomos à praia ontem.", "We went to the beach yesterday.", ["Nós vamos à praia amanhã.", "Nós somos à praia ontem."], ["We are going to the beach tomorrow.", "We are at the beach."], "*Fomos* is the preterite of ir (and of ser)."],
  ["Não tem ninguém em casa.", "There's nobody at home.", ["Tem alguém em casa.", "Não tem nada em casa."], ["Somebody is at home.", "There is nothing at home."], "In Brazil, *tem* often means *there is*; *ninguém* = nobody."],
  ["Que horas são?", "What time is it?", ["Quantas horas são?", "Que hora é o ônibus?"], ["How many hours are there?", "What hour is the bus?"], "*Que horas são?* is how you ask the time."],
  ["Posso te ajudar?", "Can I help you?", ["Você pode me ajudar?", "Posso ajudar todos?"], ["Can you help me?", "I can help everyone."], "*te* = you (informal), before the infinitive in Brazil."],
  ["Faz dois anos que estudo português.", "I have been studying Portuguese for two years.", ["Estudei português há dois anos.", "Vou estudar português por dois anos."], ["I studied Portuguese two years ago.", "I will study Portuguese for two years."], "*Faz + time + que + present* = have been doing for."],
  ["Está chovendo muito.", "It's raining a lot.", ["Choveu muito.", "Vai chover muito."], ["It rained a lot.", "It will rain a lot."], "*Estar + -ndo* = an action happening now."],
  ["Eu queria um copo de água.", "I would like a glass of water.", ["Eu quero um copo de vinho.", "Eu tenho um copo de água."], ["I want a glass of wine.", "I have a glass of water."], "*Queria* (literally 'I wanted') is a polite way to ask."],
  ["Tudo bem com você?", "Is everything OK with you?", ["Tudo bom para você.", "Você está bem tudo?"], ["Everything is good for you.", "You are all good."], "*Tudo bem?* is the everyday Brazilian 'How are you?'."],
];
const FACTS = {
  culture: { hint: "Think about Brazil, Portugal and the other Portuguese-speaking countries.",
    lesson: `# The Portuguese-speaking world\n\nPortuguese is spoken by more than 250 million people. Brazil has by far the most speakers; Portugal, Angola, Mozambique, Cape Verde, Guinea-Bissau, São Tomé and Príncipe and East Timor also use it officially.\n\nBrazilian and European Portuguese sound quite different, a bit like American and British English. In Brazil *você* is the normal word for "you"; in Portugal *tu* is common with friends.\n\nBrazil is famous for samba, bossa nova, Carnival, football and the Amazon rainforest.`,
    items: [
      ["Which country has the most Portuguese speakers?", "Brazil", ["Portugal", "Angola", "Mozambique"], "Brazil has over 200 million speakers."],
      ["What is the capital of Brazil?", "Brasília", ["Rio de Janeiro", "São Paulo", "Salvador"], "Brasília became the capital in 1960."],
      ["Which African country has Portuguese as an official language?", "Angola", ["Kenya", "Morocco", "Nigeria"], "Angola, Mozambique, Cape Verde, Guinea-Bissau and São Tomé use Portuguese."],
      ["Which music style was born in Brazil?", "Bossa nova", ["Flamenco", "Tango", "Reggae"], "Bossa nova grew out of samba and jazz in Rio in the 1950s."],
      ["What is the usual word for 'you' in Brazil?", "você", ["vós", "usted", "vous"], "Brazilians use *você* in most situations."],
      ["Which huge rainforest is mostly in Brazil?", "The Amazon", ["The Congo", "The Daintree", "The Black Forest"], "About 60% of the Amazon rainforest is in Brazil."],
      ["What is the famous festival before Lent in Brazil?", "Carnival", ["Oktoberfest", "Diwali", "Hanami"], "Carnaval fills the streets with music and parades."],
      ["What is the capital of Portugal?", "Lisbon", ["Porto", "Madrid", "Coimbra"], "Lisbon (Lisboa) is the capital of Portugal."],
    ] },
  idioms: { hint: "Picture the literal meaning, then think about what it could mean.",
    lesson: `# Portuguese idioms\n\nBrazilian Portuguese is full of colourful expressions. *Pagar o pato* (to pay for the duck) means to take the blame for something you didn't do.\n\nLearn idioms as whole phrases and notice when Brazilians use them: in songs, soap operas and everyday chat.`,
    items: [
      ["What does «pagar o pato» mean?", "To take the blame", ["To buy dinner", "To feed the ducks", "To be rich"], "Literally 'to pay for the duck'."],
      ["What does «encher linguiça» mean?", "To waffle / pad something out", ["To cook sausages", "To eat too much", "To work hard"], "Literally 'to stuff sausage': to add filler."],
      ["What does «cair a ficha» mean?", "To finally understand", ["To drop a coin", "To fall asleep", "To lose a game"], "Literally 'the token drops', like in old payphones."],
      ["What does «estar com a pulga atrás da orelha» mean?", "To be suspicious", ["To have an itch", "To be very happy", "To hear badly"], "Literally 'to have a flea behind your ear'."],
      ["What does «chutar o balde» mean?", "To give up / lose your temper", ["To score a goal", "To clean the house", "To go fishing"], "Literally 'to kick the bucket', but it does NOT mean to die in Portuguese."],
      ["What does «quebrar o galho» mean?", "To help out in a pinch", ["To break a tree", "To be clumsy", "To ruin a plan"], "Literally 'to break the branch': to find a quick fix."],
      ["What does «ficar de olho» mean?", "To keep an eye on", ["To fall asleep", "To be jealous", "To wink"], "Literally 'to stay of eye'."],
      ["What does «matar a saudade» mean?", "To catch up with someone you missed", ["To forget the past", "To be angry", "To say goodbye"], "*Saudade* is a famous word for longing; to 'kill' it is to finally see the person again."],
    ] },
};

export const LANG = {
  code: "pt", tag: TAG, name: "Portuguese", bank: BANK,
  tips: [
    "**Pronunciation:** the tilde (~) makes a nasal vowel: *mãe, pão, irmã*. Say it with air through your nose.",
    "**Pronunciation (Brazil):** **t** and **d** before an *i* sound become *ch* and *j*: *leite* sounds like 'lay-chee', *dia* like 'jee-a'. A final **l** sounds like *u*: *Brasil* = 'bra-zee-u'.",
    "**Accents:** á, é, í, ó, ú mark stress; â, ê, ô are closed vowels; à shows a + a. *avó* (grandmother) vs *avô* (grandfather) differ only in the accent!",
  ],
  topicTip: (t) => ({
    animals: "**Grammar:** nouns in -o are usually masculine (*o gato*), in -a feminine (*a vaca*).",
    family: "**Watch out:** *avó* (grandmother, open ó) and *avô* (grandfather, closed ô) differ only in the accent.",
    colors: "**Grammar:** colours agree with the noun: *um carro preto, uma casa preta*. Some never change: *laranja, rosa, cinza*.",
    greetings: "**Culture:** *obrigado* is said by men and *obrigada* by women. *Tudo bem?* is the everyday 'How are you?'.",
    days: "**Culture:** most weekdays are numbered: *segunda-feira* (2nd), *terça-feira* (3rd)... Only Saturday and Sunday have names.",
    weather: "**Grammar:** weather often uses *estar* + adjective or -ndo: *está frio, está chovendo*.",
  }[t] || ""),
  label: (e) => e.w, sayText: (e) => e.w,
  accept: (e) => acceptList([e.w, ...e.alts, ...(isNoun(e) ? [np(e, "def")] : [])]),
  wordNote: (e) => (isNoun(e) ? `It is ${e.g === "m" ? "masculine" : "feminine"}: **${np(e, "def")}**.` : ""),
  typeNote: "Accents are welcome but not required.",
  isNoun, gOf, art, np, artSet, gTip, pluralOf, genders: ["m", "f"], gName: { m: "masculine", f: "feminine" },
  genderModes: ["def", "def", "indef", "defpl", "which"],
  genderHint: "Masculine: o / um / os. Feminine: a / uma / as.",
  genderLesson: `# Portuguese articles and gender\n\nEvery noun is masculine or feminine.\n\nMasculine: **o** livro (the book), **um** livro (a book), **os** livros (the books)\nFeminine: **a** casa (the house), **uma** casa (a house), **as** casas (the houses)\n\nMost nouns in **-o** are masculine and most in **-a** are feminine. Nouns in -e or a consonant can be either: *o leite, a carne, o mar, a flor*. A famous exception: **a mão** (the hand).\n\nAlways learn new nouns with **o** or **a** in front.`,
  pluralWhy, pluralWrong, pluralHint: "Vowel → +s; -m → -ns; -r / -z → +es; -l → -is; -ão → usually -ões.",
  pluralLesson: `# Plural nouns\n\nMost nouns end in a vowel: add **-s** (*livro → livros, mãe → mães, café → cafés*).\n\n-m → **-ns**: *homem → homens, trem → trens*\n-r, -z → **+es**: *flor → flores, mulher → mulheres, nariz → narizes*\n-l → **-is**: *animal → animais, papel → papéis, sol → sóis*\n-ão → usually **-ões** (*avião → aviões*), but some take -ães (*pão → pães*) or -ãos (*mão → mãos, irmão → irmãos*).\n\nWords with an unstressed final -s don't change: *o lápis → os lápis, o ônibus → os ônibus*.`,
  num: (n) => ({ w: numWord(n), say: numWord(n) }), numAccept: (n) => acceptList(numVariants(n)),
  numHint: (n) => (n < 20 ? "0 to 19 each have their own word." : "Tens + **e** + ones: vinte e um, trinta e cinco."),
  numExplain: (n) => (n > 20 && n < 100 && n % 10 ? `Join the tens and the ones with **e** (and): ${numWord(n)}.` : n === 14 ? "In Portugal it is also spelled *catorze*." : ""),
  numLesson: (max) => `# Numbers in Portuguese${max ? ` (to ${max})` : ""}\n\n0 zero, 1 um, 2 dois, 3 três, 4 quatro, 5 cinco, 6 seis, 7 sete, 8 oito, 9 nove, 10 dez\n11 onze, 12 doze, 13 treze, 14 quatorze, 15 quinze, 16 dezesseis, 17 dezessete, 18 dezoito, 19 dezenove\n\n${max > 20 ? "Tens: 20 vinte, 30 trinta, 40 quarenta, 50 cinquenta, 60 sessenta, 70 setenta, 80 oitenta, 90 noventa, 100 cem.\n\nJoin the tens and ones with **e**: *vinte e dois, quarenta e sete*.\n\n" : ""}With feminine nouns, 1 and 2 change: *um menino, uma menina; dois livros, duas casas*. Portugal spells some teens differently (catorze, dezasseis, dezassete, dezanove).`,
  verbs: VERBS, VERB, PRON, PIDX, conj, isRegular: (v) => !v.irr,
  TENSES: { present: "present", preterite: "preterite" },
  verbPool(set, tense, level) {
    let vs = VERBS.filter((v) => (set === "ar" ? !v.irr && clsOf(v) === "ar" : set === "erir" ? !v.irr && clsOf(v) !== "ar" : set === "irr" ? v.irr : level >= 3 || !v.irr));
    if (level <= 2) vs = vs.slice(0, level === 1 ? 8 : 14);
    return vs;
  },
  personPool: () => [0, 2, 3, 5],
  pronoun: (r, p) => (p === 2 ? r.pick(["ele", "ela", "você"]) : p === 5 ? r.pick(["eles", "elas", "vocês"]) : PRON[p]),
  conjPrompt: (v, tense, pron) => `Conjugate **${v.inf}** (*${v.en}*) in the **${tense}**:\n\n**${pron}** [[blank]]`,
  conjAccept: (v, tense, p, pron) => { const f = conj(v, tense, p); return acceptList([f, `${pron} ${f}`]); },
  conjTypeNote: "Accents are welcome but not required.",
  conjSteps(v, tense, p, pron) {
    const f = conj(v, tense, p), out = [];
    if (p === 2 || p === 5) out.push(`**${pron}** uses the ${p === 2 ? "ele / ela" : "eles / elas"} form of the verb.`);
    if (v[tense]) out.push(`**${v.inf}** is irregular in the ${tense}: ${[0, 2, 3, 5].map((q) => `${PRON[q].split(" ")[0]} ${v[tense][PIDX[q]]}`).join(", ")}.`);
    else {
      const e = END[tense][clsOf(v)][PIDX[p]];
      out.push(`**${v.inf}** is a regular -${clsOf(v)} verb: stem **${stemOf(v)}-** + **-${e}**${f !== stemOf(v) + e ? ` (spelling change to keep the sound: **${f}**)` : ""}.`);
    }
    out.push(`${pron} → **${f}** ${say(TAG, `${pron} ${f}`)}`);
    return out;
  },
  conjHint: (v, tense) => (tense === "present" ? "Present endings: -ar: o, a, amos, am; -er: o, e, emos, em; -ir: o, e, imos, em." : "Preterite endings: -ar: ei, ou, amos, aram; -er: i, eu, emos, eram; -ir: i, iu, imos, iram."),
  conjHint2: (v, tense, p) => (v.irr ? "This verb is irregular." : p === 2 || p === 5 ? "Você / vocês take the same form as ele / eles." : `Stem: **${stemOf(v)}-**.`),
  conjDistract(v, tense, p) {
    const out = [0, 2, 3, 5].filter((q) => q !== p).map((q) => conj(v, tense, q));
    out.push(conj(v, tense === "present" ? "preterite" : "present", p));
    return out;
  },
  conjLesson: (p) => TENSE_LESSON[p.tense === "preterite" ? "preterite" : p.set === "irr" ? "irr" : p.set === "erir" ? "erir" : "ar"],
  adjs: ADJS, adjNouns: ADJ_NOUNS, agree, adjForms, adjSentence, agreeWhy,
  adjHint: "-o adjectives: -o, -a, -os, -as. -e adjectives: -e, -es. -l → -is in the plural.",
  adjLesson: `# Adjective agreement\n\nAdjectives agree in gender and number and usually follow the noun.\n\n**-o** adjectives have four forms: *alto, alta, altos, altas*.\n**-e** adjectives have two: *grande, grandes*.\nAdjectives in **-l** change to **-is** in the plural: *azul → azuis, fácil → fáceis*.\nAdjectives in **-z** add **-es**: *feliz → felizes*.\n\n*O menino é alto. A menina é alta. Os meninos são altos. As meninas são altas.*`,
  timePhrase, timeSteps, timeHint: "É uma hora; São duas horas. e meia = :30. After half past: «quinze para as três» = 2:45.",
  timeLesson: `# Telling time (Brazil)\n\nAsk *Que horas são?* Answer with **É uma** (1:00) or **São** + number (*São três horas*). Hours are feminine: *uma, duas*.\n\nAdd minutes with **e**: *São duas e dez* (2:10), *São duas e meia* (2:30).\n\nAfter half past, Brazilians often say how many minutes are left **to** the next hour: *Vinte para as três* (2:40), *Quinze para a uma* (12:45).\n\nTimetables use 24 hours: *às quinze horas* (3 p.m.).`,
  cloze: CLOZE, sentences: SENTENCES, readings: READINGS, trans: TRANS, facts: FACTS,
  tokens: (t) => t.split(" "),
  orderTip: "Portuguese order is usually subject + verb + object. Adjectives usually follow the noun; não goes before the verb.",
  orderLesson: `# Building Portuguese sentences\n\nThe basic order is **subject + verb + object**: *Eu tenho um cachorro.*\n\nAdjectives usually come after the noun: *uma casa grande*. Put **não** right before the verb to make it negative: *Eu não como carne.*\n\nQuestions can keep statement order with rising intonation (*Você fala inglês?*), or start with a question word: *Onde mora a sua família?*`,
  readingLesson: `# Reading in Portuguese\n\nRead the questions first. Look for numbers, times and names: they are often the answers.\n\nMany words look like English: *família, hospital, ônibus, futebol*. Verb endings show who is talking: *-o* is usually "I" in the present, *-amos / -emos / -imos* is "we".`,
  translateLesson: `# Translating sentences\n\nPortuguese structures that differ from English:\n\n*Estou com fome / sede / frio* = I'm hungry / thirsty / cold.\n*Gosto de livros* = I like books (gostar always takes de).\n*Faz dois anos que moro aqui* = I have lived here for two years.\n*Tem* often means "there is" in Brazil: *Tem um banco aqui perto.*\n\nTranslate the meaning, then check tense and who is doing the action.`,
};

const S = (id, name, grade, topic, gen, params, extra = {}) => ({ id: "lang-pt-" + id, name, grade, category: "portuguese", topic, gen, params: { lang: "pt", ...params }, ...extra });
export const SKILLS = [
  S("pk-colors", "Colours in Portuguese", "prek", "First words", "lang.picture", { topics: ["colors"] }, { keywords: ["cores"] }),
  S("pk-animals", "Animals in Portuguese", "prek", "First words", "lang.picture", { topics: ["animals"] }, { keywords: ["animais"] }),
  S("k-numbers", "Count to 10 in Portuguese", "k", "Numbers", "lang.numbers", { max: 10, pic: true }),
  S("k-family", "Family words in Portuguese", "k", "First words", "lang.picture", { topics: ["family"] }),
  S("k-greetings", "Hello and goodbye in Portuguese", "k", "Greetings", "lang.vocab", { topics: ["greetings"] }, { keywords: ["oi", "obrigado"] }),
  S("g1-food", "Food in Portuguese", "1", "Food", "lang.picture", { topics: ["food"] }),
  S("g1-classroom", "Classroom objects in Portuguese", "1", "School", "lang.picture", { topics: ["classroom"] }),
  S("g2-body-clothes", "Body and clothes in Portuguese", "2", "Everyday words", "lang.picture", { topics: ["body", "clothes"] }),
  S("g2-days-months", "Days and months in Portuguese", "2", "Calendar", "lang.vocab", { topics: ["days", "months"] }),
  S("g3-articles", "o, a, um, uma: Portuguese articles", "3", "Grammar basics", "lang.gender", { topics: ["animals", "classroom", "food", "family", "clothes", "house", "body"] }),
  S("g3-numbers100", "Numbers to 100 in Portuguese", "3", "Numbers", "lang.numbers", { max: 100 }),
  S("g4-plurals", "Plural nouns in Portuguese", "4", "Grammar basics", "lang.plural", {}),
  S("g4-home-town", "Home, town and transport in Portuguese", "4", "Vocabulary", "lang.vocab", { topics: ["house", "places", "transport"] }),
  S("g5-sentences", "Build Portuguese sentences", "5", "Sentences", "lang.order", { set: "basic" }),
  S("g5-match", "Match Portuguese words to meanings", "5", "Vocabulary review", "lang.match", { topics: ["animals", "food", "nature", "weather", "colors"] }),
  S("g6-present-ar", "Present tense: -ar verbs", "6", "Present tense", "lang.conj", { tense: "present", set: "ar" }),
  S("g6-adjectives", "Adjective agreement", "6", "Adjectives", "lang.adj", {}),
  S("g7-present-erir", "Present tense: -er and -ir verbs", "7", "Present tense", "lang.conj", { tense: "present", set: "erir" }),
  S("g7-present-irr", "Present tense: irregular verbs", "7", "Present tense", "lang.conj", { tense: "present", set: "irr" }),
  S("g8-time", "Telling time in Portuguese", "8", "Time", "lang.time", {}),
  S("g8-contractions", "Contractions: do, da, no, na", "8", "Grammar", "lang.cloze", { bank: "contractions" }),
  S("g9-preterite", "The preterite", "9", "Past tense", "lang.conj", { tense: "preterite", set: "mix" }),
  S("g9-ser-estar", "Ser or estar?", "9", "Grammar", "lang.cloze", { bank: "serEstar" }),
  S("g10-dialogues", "Read Portuguese dialogues", "10", "Reading", "lang.reading", { set: "dialogue" }),
  S("g11-culture", "The Portuguese-speaking world", "11", "Culture", "lang.facts", { bank: "culture" }),
  S("g12-translate", "Translate Portuguese sentences", "12", "Translation", "lang.translate", {}),
  S("c-idioms", "Portuguese idioms", "college", "Idioms", "lang.facts", { bank: "idioms" }),
];
