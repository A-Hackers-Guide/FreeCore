// Tests for subjects/languages (Spanish, French, German, Italian, Portuguese, Japanese, Chinese, Latin, ESL).
// Run from the app folder:   node --test "tests/languages.test.mjs"
// Every skill x levels 1..5 x 100 seeds. Answers are re-derived INDEPENDENTLY from problem.data:
// vocabulary is looked up in the bank, number words / articles / plurals / agreement / time phrases /
// kana / tones / declensions / English rules are rebuilt with separate rule code written here, regular
// verbs are re-conjugated by a separate rule implementation, irregular forms are spot-checked against
// a hand-written table, and sentence-order answers must rebuild the original sentence.
import test from "node:test";
import assert from "node:assert/strict";
import { SUBJECT, GENERATORS, SKILLS, LANGS } from "../subjects/languages/index.js";
import { CONCEPTS } from "../subjects/languages/common.js";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const SEEDS = 100;
const LEVELS = [1, 2, 3, 4, 5];
const KINDS = new Set(["choice", "text", "num", "multi", "order"]);
const KNOWN_TAGS = new Set(["es-ES", "es-MX", "fr-FR", "de-DE", "it-IT", "pt-BR", "ja-JP", "zh-CN", "en-US", "ko-KR", "ar-SA", "hi-IN", "ru-RU"]);
const TAG = { es: "es-MX", fr: "fr-FR", de: "de-DE", it: "it-IT", pt: "pt-BR", ja: "ja-JP", zh: "zh-CN", la: "it-IT", en: "en-US", ko: "ko-KR", ar: "ar-SA", hi: "hi-IN", ru: "ru-RU" };
// Korean, Arabic, Hindi, Russian, the lang.table charts and the newer Latin sets are re-derived in tests/languages-more.test.mjs.
const NEW_CATS = new Set(["korean", "arabic", "hindi", "russian"]);
const isNewSkill = (s) => NEW_CATS.has(s.category) || s.gen === "lang.table" || ["third", "34"].includes(s.params.set);

/* ------------------------------------------------------------------ helpers */
const deacc = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").normalize("NFC");
const BANKMAP = Object.fromEntries(Object.entries(LANGS).map(([k, L]) => [k, Object.fromEntries(L.bank.map((e) => [e.id, e]))]));
const bank = (lang, id) => { const e = BANKMAP[lang][id]; assert.ok(e, `bank ${lang}:${id}`); return e; };
const LBL = (lang, e, level = 1) => {
  if (lang === "ja") return level <= 3 ? `${e.w} (${e.rom})` : level >= 5 && e.kanji ? `${e.kanji} (${e.w})` : e.w;
  if (lang === "zh") return level <= 3 ? `${e.w} (${e.rom})` : e.w;
  return e.w;
};
const SAYW = (lang, e) => (lang === "la" ? deacc(e.w) : e.w);
const sayTag = (lang, text) => `[[say:${TAG[lang]}|${text}]]`;
const answerOf = (p) => (p.a.kind === "choice" ? p.choices[p.a.index] : p.a.kind === "text" ? p.a.display : p.a.kind === "num" ? p.a.value : null);
const accepts = (p, s) => p.a.accept.includes(String(s).toLowerCase().replace(/\s+/g, " ").trim());
const CAP = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------------------------------------------------------- number words */
const ES_N = "cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte".split(" ");
const ES_T = { 3: "treinta", 4: "cuarenta", 5: "cincuenta", 6: "sesenta", 7: "setenta", 8: "ochenta", 9: "noventa" };
const ES_H = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];
const esNum = (n) => (n <= 20 ? ES_N[n] : n < 30 ? ({ 2: "veintidós", 3: "veintitrés", 6: "veintiséis" }[n - 20] || "veinti" + ES_N[n - 20]) : n < 100 ? ES_T[Math.floor(n / 10)] + (n % 10 ? " y " + ES_N[n % 10] : "")
  : n === 100 ? "cien" : n < 1000 ? ES_H[Math.floor(n / 100)] + (n % 100 ? " " + esNum(n % 100) : "") : n === 1000 ? "mil" : null);
const FR_N = "zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize".split(" ");
const FR_T = { 2: "vingt", 3: "trente", 4: "quarante", 5: "cinquante", 6: "soixante" };
function frNum(n) {
  if (n <= 16) return FR_N[n];
  if (n < 20) return "dix-" + FR_N[n - 10];
  if (n < 70) { const t = FR_T[Math.floor(n / 10)], u = n % 10; return u === 0 ? t : u === 1 ? t + " et un" : t + "-" + FR_N[u]; }
  if (n < 80) return n === 71 ? "soixante et onze" : "soixante-" + frNum(n - 60);
  if (n === 80) return "quatre-vingts";
  if (n < 100) return "quatre-vingt-" + frNum(n - 80);
  return n === 100 ? "cent" : null;
}
const DE_N = "null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn".split(" ");
const DE_T = { 2: "zwanzig", 3: "dreißig", 4: "vierzig", 5: "fünfzig", 6: "sechzig", 7: "siebzig", 8: "achtzig", 9: "neunzig" };
const deNum = (n) => (n < 20 ? DE_N[n] : n < 100 ? (n % 10 ? (n % 10 === 1 ? "ein" : DE_N[n % 10]) + "und" : "") + DE_T[Math.floor(n / 10)] : n === 100 ? "hundert" : null);
const IT_N = "zero uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici diciassette diciotto diciannove".split(" ");
const IT_T = { 2: "venti", 3: "trenta", 4: "quaranta", 5: "cinquanta", 6: "sessanta", 7: "settanta", 8: "ottanta", 9: "novanta" };
function itNum(n) {
  if (n < 20) return IT_N[n];
  if (n === 100) return "cento";
  const t = IT_T[Math.floor(n / 10)], u = n % 10;
  if (!u) return t;
  return (u === 1 || u === 8 ? t.slice(0, -1) : t) + (u === 3 ? "tré" : IT_N[u]);
}
const PT_N = "zero um dois três quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove".split(" ");
const PT_T = { 2: "vinte", 3: "trinta", 4: "quarenta", 5: "cinquenta", 6: "sessenta", 7: "setenta", 8: "oitenta", 9: "noventa" };
const ptNum = (n) => (n < 20 ? PT_N[n] : n === 100 ? "cem" : PT_T[Math.floor(n / 10)] + (n % 10 ? " e " + PT_N[n % 10] : ""));
const JA_K = ["", "いち", "に", "さん", "よん", "ご", "ろく", "なな", "はち", "きゅう"], JA_R = ["", "ichi", "ni", "san", "yon", "go", "roku", "nana", "hachi", "kyuu"];
const jaNum = (n) => (n === 100 ? ["ひゃく", "hyaku"] : [0, 1].map((i) => { const T = [JA_K, JA_R][i], t = Math.floor(n / 10), u = n % 10; return (t > 1 ? T[t] : "") + (t ? ["じゅう", "juu"][i] : "") + T[u]; }));
const ZH_H = "零一二三四五六七八九", ZH_P = ["líng", "yī", "èr", "sān", "sì", "wǔ", "liù", "qī", "bā", "jiǔ"];
const zhNum = (n) => (n === 100 ? ["一百", "yìbǎi"] : n < 10 ? [ZH_H[n], ZH_P[n]] : [0, 1].map((i) => { const t = Math.floor(n / 10), u = n % 10; return (t > 1 ? [ZH_H[t], ZH_P[t]][i] : "") + ["十", "shí"][i] + (u ? [ZH_H[u], ZH_P[u]][i] : ""); }));
const EN_N = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const EN_T = { 2: "twenty", 3: "thirty", 4: "forty", 5: "fifty", 6: "sixty", 7: "seventy", 8: "eighty", 9: "ninety" };
const enNum = (n) => (n < 20 ? EN_N[n] : n === 100 ? "one hundred" : EN_T[Math.floor(n / 10)] + (n % 10 ? "-" + EN_N[n % 10] : ""));
function numLabel(lang, n) {
  if (lang === "ja") { const [k, r] = jaNum(n); return `${k} (${r})`; }
  if (lang === "zh") { const [h, p] = zhNum(n); return `${h} (${p})`; }
  return { es: esNum, fr: frNum, de: deNum, it: itNum, pt: ptNum, en: enNum }[lang](n);
}
const numSay = (lang, n) => (lang === "ja" ? jaNum(n)[0] : lang === "zh" ? zhNum(n)[0] : numLabel(lang, n));

/* ------------------------------------------------------------- articles */
const H_MUET = new Set(["hôpital", "homme", "hiver", "heure", "herbe", "hôtel", "histoire"]);
function article(lang, e, mode) {
  const w = e.w, g = e.g.charAt(0), plOnly = e.g.length === 2;
  if (lang === "es") {
    const pl = plOnly || mode === "defpl";
    return mode === "indef" ? (pl ? (g === "m" ? "unos" : "unas") : g === "m" ? "un" : "una") : pl ? (g === "m" ? "los" : "las") : g === "m" ? "el" : "la";
  }
  if (lang === "fr") {
    if (mode === "indef") return plOnly ? "des" : g === "m" ? "un" : "une";
    if (plOnly || mode === "defpl") return "les";
    if (/^h/i.test(w)) { assert.ok(H_MUET.has(w), `unknown French h-word ${w}`); return "l'"; }
    return /^[aeiouyàâéèêëîïôœû]/i.test(w) ? "l'" : g === "m" ? "le" : "la";
  }
  if (lang === "de") return mode === "indef" ? (g === "f" ? "eine" : "ein") : mode === "defpl" ? "die" : { m: "der", f: "die", n: "das" }[g];
  if (lang === "it") {
    const vow = /^[aeiouàèéìòùh]/i.test(w), sc = /^(s[bcdfgklmnpqrstvz]|z|gn|ps|pn|x|y)/i.test(w);
    if (mode === "indef") return g === "m" ? (sc ? "uno" : "un") : vow ? "un'" : "una";
    return g === "m" ? (vow ? "l'" : sc ? "lo" : "il") : vow ? "l'" : "la";
  }
  if (lang === "pt") return mode === "indef" ? (g === "f" ? "uma" : "um") : mode === "defpl" ? (g === "f" ? "as" : "os") : g === "f" ? "a" : "o";
  throw new Error(lang);
}

/* -------------------------------------------------------------- plurals */
function plural(lang, e) {
  const w = e.w;
  if (lang === "de") return e.pl && e.pl !== "-" ? e.pl : "";
  if (e.g && e.g.length === 2) return w;
  if (e.pl) return e.pl === "-" ? "" : e.pl;
  if (lang === "es") {
    if (/[aeiouáéó]$/.test(w)) return w + "s";
    if (/z$/.test(w)) return w.slice(0, -1) + "ces";
    if (/[áéíóú][ns]$/.test(w)) return deacc(w) + "es";
    if (/s$/.test(w)) return w;
    return w + "es";
  }
  if (lang === "fr") {
    if (/[sxz]$/.test(w)) return w;
    if (/(eau|au|eu)$/.test(w) && w !== "bleu" && w !== "pneu") return w + "x";
    if (/al$/.test(w) && !["bal", "festival", "carnaval", "chacal"].includes(w)) return w.slice(0, -2) + "aux";
    return w + "s";
  }
  if (lang === "pt") {
    if (/ão$/.test(w)) return w.slice(0, -2) + "ões";
    if (/[aeiouáéíóúâêôã]$/.test(w)) return w + "s";
    if (/m$/.test(w)) return w.slice(0, -1) + "ns";
    const L = { al: "ais", el: "éis", ol: "óis", ul: "uis" }[w.slice(-2)];
    if (L) return w.slice(0, -2) + L;
    if (/[rz]$/.test(w)) return w + "es";
    return w;
  }
  throw new Error(lang);
}

/* ------------------------------------------------------- adjective forms */
function agree(lang, adj, g, pl) {
  if (adj.forms) return adj.forms[(g === "f" ? 1 : 0) + (pl ? 2 : 0)];
  const b = adj.base;
  if (lang === "es") {
    if (b.endsWith("o")) return b.slice(0, -1) + (g === "f" ? "a" : "o") + (pl ? "s" : "");
    if (b.endsWith("e")) return b + (pl ? "s" : "");
    if (b.endsWith("z")) return pl ? b.slice(0, -1) + "ces" : b;
    if (/(dor|ol)$/.test(b)) return g === "f" ? b + "a" + (pl ? "s" : "") : b + (pl ? "es" : "");
    return pl ? b + "es" : b;
  }
  if (lang === "fr") {
    let f = b + "e";
    if (b.endsWith("e")) f = b; else if (b.endsWith("eux")) f = b.slice(0, -1) + "se"; else if (b.endsWith("f")) f = b.slice(0, -1) + "ve";
    else if (/(en|on|el)$/.test(b)) f = b + b.slice(-1) + "e"; else if (b.endsWith("er")) f = b.slice(0, -2) + "ère";
    return g === "f" ? f + (pl ? "s" : "") : pl ? (/[sx]$/.test(b) ? b : b + "s") : b;
  }
  if (lang === "it") {
    if (b.endsWith("o")) return b.slice(0, -1) + (g === "f" ? (pl ? "e" : "a") : pl ? "i" : "o");
    return pl ? b.slice(0, -1) + "i" : b;
  }
  if (lang === "pt") {
    if (b.endsWith("o")) return b.slice(0, -1) + (g === "f" ? "a" : "o") + (pl ? "s" : "");
    return b + (pl ? "s" : "");
  }
  throw new Error(lang);
}

/* ---------------------------------------------------------- time phrases */
function timePhrase(lang, h, m) {
  const nx = (h % 12) + 1, H = m > 30 ? nx : h;
  if (lang === "es") {
    let s = H === 1 ? "Es la una" : `Son las ${esNum(H)}`;
    s += m === 0 ? "" : m === 15 ? " y cuarto" : m === 30 ? " y media" : m === 45 ? " menos cuarto" : m < 30 ? ` y ${esNum(m)}` : ` menos ${esNum(60 - m)}`;
    return s + ".";
  }
  if (lang === "fr") {
    let s = H === 12 ? "midi" : H === 1 ? "une heure" : `${frNum(H)} heures`;
    s += m === 0 ? "" : m === 15 ? " et quart" : m === 30 ? (H === 12 ? " et demi" : " et demie") : m === 45 ? " moins le quart" : m < 30 ? ` ${frNum(m)}` : ` moins ${frNum(60 - m)}`;
    return `Il est ${s}.`;
  }
  if (lang === "de") {
    const hw = (x) => (x === 1 ? "eins" : DE_N[x]);
    if (m === 0) return `Es ist ${h === 1 ? "ein" : DE_N[h]} Uhr.`;
    if (m === 15) return `Es ist Viertel nach ${hw(h)}.`;
    if (m === 30) return `Es ist halb ${hw(nx)}.`;
    if (m === 45) return `Es ist Viertel vor ${hw(nx)}.`;
    if (m === 25) return `Es ist fünf vor halb ${hw(nx)}.`;
    if (m === 35) return `Es ist fünf nach halb ${hw(nx)}.`;
    return m < 30 ? `Es ist ${deNum(m)} nach ${hw(h)}.` : `Es ist ${deNum(60 - m)} vor ${hw(nx)}.`;
  }
  if (lang === "it") {
    let s = H === 1 ? "È l'una" : `Sono le ${itNum(H)}`;
    s += m === 0 ? "" : m === 15 ? " e un quarto" : m === 30 ? " e mezza" : m === 45 ? " meno un quarto" : m < 30 ? ` e ${itNum(m)}` : ` meno ${itNum(60 - m)}`;
    return s + ".";
  }
  if (lang === "pt") {
    const HR = (x) => (x === 1 ? "uma" : x === 2 ? "duas" : ptNum(x));
    if (m === 0) return h === 1 ? "É uma hora." : `São ${HR(h)} horas.`;
    if (m <= 30) return `${h === 1 ? "É" : "São"} ${HR(h)} e ${m === 30 ? "meia" : ptNum(m)}.`;
    return `${CAP(ptNum(60 - m))} para ${nx === 1 ? "a uma" : "as " + HR(nx)}.`;
  }
  if (lang === "ja") {
    const HJ = { 4: "よ", 7: "しち", 9: "く" };
    const hour = (h > 10 ? "じゅう" + (h === 11 ? "いち" : "に") : h === 10 ? "じゅう" : HJ[h] || JA_K[h]) + "じ";
    const mt = Math.floor(m / 10), mu = m % 10;
    const min = m === 30 ? "はん" : (mt > 1 ? JA_K[mt] : "") + (mt ? (mu ? "じゅう" : "じゅっぷん") : "") + (mu ? "ごふん" : "");
    return `${hour}${m ? " " + min : ""} です。`;
  }
  if (lang === "zh") {
    const hz = h === 2 ? "两" : zhNum(h)[0], hp = h === 2 ? "liǎng" : zhNum(h)[1];
    const mh = m === 0 ? "" : m === 30 ? "半" : m === 5 ? "零五分" : zhNum(m)[0] + "分";
    const mp = m === 0 ? "" : m === 30 ? " bàn" : m === 5 ? " líng wǔ fēn" : ` ${zhNum(m)[1]} fēn`;
    return `现在${hz}点${mh}。 (Xiànzài ${hp} diǎn${mp}.)`;
  }
  if (lang === "en") return m === 0 ? `It's ${enNum(h)} o'clock.` : m === 5 ? `It's ${enNum(h)} oh five.` : `It's ${enNum(h)} ${enNum(m)}.`;
  throw new Error(lang);
}

/* --------------------------------------------------------- conjugation */
// Hand-written irregular forms, spot-checked whenever a problem lands on them. Key: lang|inf|tense|person.
const IRR = {};
const addIrr = (lang, inf, tense, forms, persons = [0, 1, 2, 3, 4, 5]) => forms.split(" ").forEach((f, i) => { IRR[`${lang}|${inf}|${tense}|${persons[i]}`] = f; });
addIrr("es", "ser", "present", "soy eres es somos sois son"); addIrr("es", "ir", "present", "voy vas va vamos vais van");
addIrr("es", "tener", "present", "tengo tienes tiene tenemos tenéis tienen"); addIrr("es", "hacer", "preterite", "hice hiciste hizo hicimos hicisteis hicieron");
addIrr("es", "ser", "preterite", "fui fuiste fue fuimos fuisteis fueron"); addIrr("es", "estar", "preterite", "estuve estuviste estuvo estuvimos estuvisteis estuvieron");
addIrr("es", "decir", "preterite", "dije dijiste dijo dijimos dijisteis dijeron"); addIrr("es", "poder", "present", "puedo puedes puede podemos podéis pueden");
addIrr("es", "pedir", "present", "pido pides pide pedimos pedís piden"); addIrr("es", "jugar", "present", "juego juegas juega jugamos jugáis juegan");
addIrr("es", "dormir", "preterite", "dormí dormiste durmió dormimos dormisteis durmieron"); addIrr("es", "ir", "imperfect", "iba ibas iba íbamos ibais iban");
addIrr("es", "tener", "future", "tendré tendrás tendrá tendremos tendréis tendrán"); addIrr("es", "hacer", "conditional", "haría harías haría haríamos haríais harían");
addIrr("es", "ser", "subjunctive", "sea seas sea seamos seáis sean"); addIrr("es", "tener", "subjunctive", "tenga tengas tenga tengamos tengáis tengan");
addIrr("es", "pensar", "subjunctive", "piense pienses piense pensemos penséis piensen"); addIrr("es", "dormir", "subjunctive", "duerma duermas duerma durmamos durmáis duerman");
addIrr("es", "tener", "impsubj", "tuviera tuvieras tuviera tuviéramos tuvierais tuvieran"); addIrr("es", "ir", "impsubj", "fuera fueras fuera fuéramos fuerais fueran");
addIrr("es", "despertarse", "present", "me despierto|te despiertas|se despierta|nos despertamos|os despertáis|se despiertan".replace(/ /g, "_").replace(/\|/g, " "));
addIrr("fr", "être", "present", "suis es est sommes êtes sont"); addIrr("fr", "avoir", "present", "ai as a avons avez ont"); addIrr("fr", "aller", "present", "vais vas va allons allez vont");
addIrr("fr", "faire", "present", "fais fais fait faisons faites font"); addIrr("fr", "prendre", "present", "prends prends prend prenons prenez prennent");
addIrr("fr", "être", "imparfait", "étais étais était étions étiez étaient"); addIrr("fr", "aller", "futur", "irai iras ira irons irez iront");
addIrr("fr", "faire", "subjonctif", "fasse fasses fasse fassions fassiez fassent"); addIrr("fr", "aller", "subjonctif", "aille ailles aille allions alliez aillent");
addIrr("fr", "venir", "conditionnel", "viendrais viendrais viendrait viendrions viendriez viendraient"); addIrr("fr", "faire", "pc", "ai_fait as_fait a_fait avons_fait avez_fait ont_fait");
addIrr("de", "sein", "present", "bin bist ist sind seid sind"); addIrr("de", "haben", "present", "habe hast hat haben habt haben");
addIrr("de", "fahren", "present", "fahre fährst fährt fahren fahrt fahren"); addIrr("de", "essen", "present", "esse isst isst essen esst essen");
addIrr("de", "lesen", "present", "lese liest liest lesen lest lesen"); addIrr("de", "können", "present", "kann kannst kann können könnt können");
addIrr("de", "gehen", "perfekt", "bin_gegangen bist_gegangen ist_gegangen sind_gegangen seid_gegangen sind_gegangen");
addIrr("de", "trinken", "perfekt", "habe_getrunken hast_getrunken hat_getrunken haben_getrunken habt_getrunken haben_getrunken");
addIrr("it", "essere", "present", "sono sei è siamo siete sono"); addIrr("it", "avere", "present", "ho hai ha abbiamo avete hanno"); addIrr("it", "fare", "present", "faccio fai fa facciamo fate fanno");
addIrr("it", "andare", "futuro", "andrò andrai andrà andremo andrete andranno"); addIrr("it", "fare", "pp", "ho_fatto hai_fatto ha_fatto abbiamo_fatto avete_fatto hanno_fatto");
addIrr("it", "essere", "futuro", "sarò sarai sarà saremo sarete saranno");
addIrr("pt", "ser", "present", "sou é somos são", [0, 2, 3, 5]); addIrr("pt", "ter", "present", "tenho tem temos têm", [0, 2, 3, 5]);
addIrr("pt", "ir", "preterite", "fui foi fomos foram", [0, 2, 3, 5]); addIrr("pt", "fazer", "preterite", "fiz fez fizemos fizeram", [0, 2, 3, 5]);
addIrr("pt", "estar", "present", "estou está estamos estão", [0, 2, 3, 5]); addIrr("pt", "poder", "preterite", "pude pôde pudemos puderam", [0, 2, 3, 5]);
addIrr("la", "esse", "present", "sum es est sumus estis sunt"); addIrr("la", "esse", "imperfect", "eram erās erat erāmus erātis erant"); addIrr("la", "esse", "future", "erō eris erit erimus eritis erunt");
const irrForm = (lang, inf, tense, p) => { const f = IRR[`${lang}|${inf}|${tense}|${p}`]; return f && f.replace(/_/g, " "); };

const ES_END = {
  present: { ar: "o as a amos áis an", er: "o es e emos éis en", ir: "o es e imos ís en" },
  preterite: { ar: "é aste ó amos asteis aron", er: "í iste ió imos isteis ieron", ir: "í iste ió imos isteis ieron" },
  imperfect: { ar: "aba abas aba ábamos abais aban", er: "ía ías ía íamos íais ían", ir: "ía ías ía íamos íais ían" },
  subjunctive: { ar: "e es e emos éis en", er: "a as a amos áis an", ir: "a as a amos áis an" },
};
const esSpell = (stem) => stem.replace(/c$/, "qu").replace(/g$/, "gu").replace(/z$/, "c");
function esRegular(inf, tense, p) {
  const refl = inf.endsWith("se"), base = refl ? inf.slice(0, -2) : inf, cls = base.slice(-2), st = base.slice(0, -2);
  let f;
  if (tense === "future") f = base + "é ás á emos éis án".split(" ")[p];
  else if (tense === "conditional") f = base + "ía ías ía íamos íais ían".split(" ")[p];
  else if (tense === "impsubj") { const b = esRegular(base, "preterite", 5).slice(0, -3); f = (p === 3 ? b.slice(0, -1) + { a: "á", e: "é" }[b.slice(-1)] : b) + "ra ras ra ramos rais ran".split(" ")[p]; }
  else {
    const end = ES_END[tense][cls].split(" ")[p];
    const spell = cls === "ar" && (tense === "subjunctive" || (tense === "preterite" && p === 0));
    f = (spell ? esSpell(st) : st) + end;
  }
  return refl ? ["me", "te", "se", "nos", "os", "se"][p] + " " + f : f;
}
const FR_AUX = { avoir: "ai as a avons avez ont".split(" "), etre: "suis es est sommes êtes sont".split(" ") };
const FR_AGR = { je: "", tu: "", il: "", elle: "e", on: "", nous: "s", vous: "s", ils: "s", elles: "es" };
function frRegular(v, tense, p, pron) {
  const refl = /^(se |s')/.test(v.inf), base = v.inf.replace(/^se /, "").replace(/^s'/, ""), cls = base.slice(-2), st = base.slice(0, -2);
  const pres = (q) => {
    if (cls === "er") { if (q === 3 && st.endsWith("g")) return st + "eons"; if (q === 3 && st.endsWith("c")) return st.slice(0, -1) + "çons"; return st + "e es e ons ez ent".split(" ")[q]; }
    if (cls === "ir") return st + "is is it issons issez issent".split(" ")[q];
    return st + "s s  ons ez ent".split(" ")[q];
  };
  const IMPF = "ais ais ait ions iez aient".split(" ");
  const impf = (q) => { let s = pres(3).slice(0, -3); if (cls === "er" && st.endsWith("g")) s = q === 3 || q === 4 ? st : st + "e"; if (cls === "er" && st.endsWith("c")) s = q === 3 || q === 4 ? st : st.slice(0, -1) + "ç"; return s + IMPF[q]; };
  const fut = cls === "re" ? base.slice(0, -1) : base;
  let f;
  if (tense === "present") f = pres(p);
  else if (tense === "imparfait") f = impf(p);
  else if (tense === "futur") f = fut + "ai as a ons ez ont".split(" ")[p];
  else if (tense === "conditionnel") f = fut + IMPF[p];
  else if (tense === "subjonctif") f = p === 3 || p === 4 ? impf(p) : pres(5).slice(0, -3) + "e es e ions iez ent".split(" ")[p];
  else if (tense === "pc") {
    const pp = st + { er: "é", ir: "i", re: "u" }[cls];
    f = v.etre ? `${FR_AUX.etre[p]} ${pp}${FR_AGR[pron]}` : `${FR_AUX.avoir[p]} ${pp}`;
  }
  if (refl) { const rp = ["me", "te", "se", "nous", "vous", "se"][p]; f = (p !== 3 && p !== 4 && /^[aeiouyéèêh]/.test(f) ? rp[0] + "'" : rp + " ") + f; }
  return f;
}
function deRegular(v, tense, p) {
  const st = v.inf.slice(0, -2);
  if (tense === "perfekt") {
    const aux = (v.aux === "sein" ? "bin bist ist sind seid sind" : "habe hast hat haben habt haben").split(" ")[p];
    const noGe = /^(be|ver|er|ent|ge|zer|emp)/.test(v.inf) || v.inf.endsWith("ieren");
    return `${aux} ${noGe ? "" : "ge"}${st}${/[td]$/.test(st) ? "et" : "t"}`;
  }
  let e = "e st t en t en".split(" ")[p];
  if (/[td]$/.test(st) && (p === 1 || p === 2 || p === 4)) e = "e" + e;
  else if (/(s|ß|z|x)$/.test(st) && p === 1) e = "t";
  return st + e;
}
const IT_ISC = new Set(["finire", "capire", "preferire", "pulire", "spedire"]);
const IT_ESS = new Set(["andare", "venire", "arrivare", "partire", "uscire", "entrare", "tornare", "restare", "essere", "stare"]);
function itRegular(v, tense, p, pron) {
  const cls = v.inf.slice(-3), st = v.inf.slice(0, -3);
  if (tense === "present") {
    const end = (IT_ISC.has(v.inf) ? "isco isci isce iamo ite iscono" : { are: "o i a iamo ate ano", ere: "o i e iamo ete ono", ire: "o i e iamo ite ono" }[cls]).split(" ")[p];
    let s = st;
    if (cls === "are" && end.startsWith("i")) { if (/[cg]$/.test(s)) s += "h"; else if (s.endsWith("i")) s = s.slice(0, -1); }
    return s + end;
  }
  if (tense === "futuro") {
    let fs = st + (cls === "ire" ? "ir" : "er");
    if (cls === "are" && /[cg]$/.test(st)) fs = st + "her";
    if (cls === "are" && /[cg]i$/.test(st)) fs = st.slice(0, -1) + "er";
    return fs + "ò ai à emo ete anno".split(" ")[p];
  }
  const pp = st + { are: "at", ere: "ut", ire: "it" }[cls];
  if (IT_ESS.has(v.inf)) return `${"sono sei è siamo siete sono".split(" ")[p]} ${pp}${{ io: "o", tu: "o", lui: "o", lei: "a", noi: "i", voi: "i", loro: "i" }[pron]}`;
  return `${"ho hai ha abbiamo avete hanno".split(" ")[p]} ${pp}o`;
}
function ptRegular(v, tense, p) {
  const cls = v.inf.slice(-2), k = { 0: 0, 2: 1, 3: 2, 5: 3 }[p];
  let st = v.inf.slice(0, -2);
  const E = { present: { ar: "o a amos am", er: "o e emos em", ir: "o e imos em" }, preterite: { ar: "ei ou amos aram", er: "i eu emos eram", ir: "i iu imos iram" } };
  if (tense === "preterite" && k === 0 && cls === "ar") st = st.replace(/c$/, "qu").replace(/g$/, "gu").replace(/ç$/, "c");
  return st + E[tense][cls].split(" ")[k];
}
const JA_I = { う: "い", く: "き", ぐ: "ぎ", す: "し", つ: "ち", ぬ: "に", ぶ: "び", む: "み", る: "り" };
function jaForm(v, form) {
  const last = v.inf.slice(-1);
  if (form === "te") {
    if (v.inf.endsWith("する")) return v.inf.slice(0, -2) + "して";
    if (v.inf === "くる") return "きて";
    if (v.cls === "ru") return v.inf.slice(0, -1) + "て";
    if (v.inf === "いく") return "いって";
    return v.inf.slice(0, -1) + ({ う: "って", つ: "って", る: "って", む: "んで", ぶ: "んで", ぬ: "んで", く: "いて", ぐ: "いで", す: "して" })[last];
  }
  const stem = v.inf.endsWith("する") ? v.inf.slice(0, -2) + "し" : v.inf === "くる" ? "き" : v.cls === "ru" ? v.inf.slice(0, -1) : v.inf.slice(0, -1) + JA_I[last];
  return stem + { masu: "ます", masen: "ません", mashita: "ました", masendeshita: "ませんでした" }[form];
}
function laForm(v, tense, p) {
  const c = v.inf.endsWith("āre") ? 1 : 2, stem = v.inf.slice(0, -3) + (c === 1 ? "ā" : "ē"), short = stem.slice(0, -1) + (c === 1 ? "a" : "e");
  if (tense === "present") return p === 0 ? (c === 1 ? stem.slice(0, -1) : short) + "ō" : (p === 2 || p === 5 ? short : stem) + ["ō", "s", "t", "mus", "tis", "nt"][p];
  return stem + (tense === "imperfect" ? "bam bās bat bāmus bātis bant" : "bō bis bit bimus bitis bunt").split(" ")[p];
}
// Lexical lists the tests know independently of the language files.
const ES_STEMCHANGE = new Set(["tener", "poder", "querer", "decir", "venir", "pensar", "volver", "dormir", "pedir", "jugar", "empezar", "entender", "preferir", "servir", "contar", "encontrar", "cerrar", "repetir", "almorzar", "despertarse", "acostarse", "vestirse", "sentarse", "divertirse"]);

/* ---------------------------------------------------------------- kana */
const KANA_SRC = "あa いi うu えe おo かka きki くku けke こko さsa しshi すsu せse そso たta ちchi つtsu てte とto なna にni ぬnu ねne のno はha ひhi ふfu へhe ほho まma みmi むmu めme もmo やya ゆyu よyo らra りri るru れre ろro わwa をwo んn がga ぎgi ぐgu げge ごgo ざza じji ずzu ぜze ぞzo だda でde どdo ばba びbi ぶbu べbe ぼbo ぱpa ぴpi ぷpu ぺpe ぽpo";
const KANA_ROM = {};
for (const tok of KANA_SRC.split(" ")) { const k = [...tok][0]; KANA_ROM[k] = tok.slice(k.length); KANA_ROM[String.fromCodePoint(k.codePointAt(0) + 0x60)] = tok.slice(k.length); }
function jaRomaji(s) {
  const c = [...s];
  let out = "", dbl = false;
  for (let i = 0; i < c.length; i++) {
    const ch = c[i];
    if (ch === "っ" || ch === "ッ") { dbl = true; continue; }
    if (ch === "ー") { out += out.slice(-1); continue; }
    let r = KANA_ROM[ch];
    assert.ok(r !== undefined, "kana " + ch);
    const nx = c[i + 1], small = { ゃ: "ya", ゅ: "yu", ょ: "yo", ャ: "ya", ュ: "yu", ョ: "yo" }[nx];
    if (small) { r = /^(shi|chi|ji)$/.test(r) ? r.slice(0, -1) + small.slice(1) : r.slice(0, -1) + small; i++; }
    if (dbl) { out += r.startsWith("ch") ? "t" : r[0]; dbl = false; }
    out += r;
  }
  return out;
}
const toneOf = (syl) => { const d = syl.normalize("NFD"); return d.includes("̄") ? 1 : d.includes("́") ? 2 : d.includes("̌") ? 3 : d.includes("̀") ? 4 : 0; };

/* --------------------------------------------------------- Latin nouns */
const LA_END = { 1: ["a ae ae am ā", "ae ārum īs ās īs"], m: ["us ī ō um ō", "ī ōrum īs ōs īs"], n: ["um ī ō um ō", "a ōrum īs a īs"] };
const LA_NOUNS = { puella: 1, aqua: 1, terra: 1, via: 1, rosa: 1, stella: 1, silva: 1, īnsula: 1, fēmina: 1, fābula: 1, nauta: 1, agricola: 1,
  servus: "m", amīcus: "m", dominus: "m", equus: "m", lupus: "m", hortus: "m", annus: "m", puer: "m", ager: "m", bellum: "n", dōnum: "n", templum: "n", verbum: "n", oppidum: "n", caelum: "n" };
function laDecl(nom, ci, num) {
  if (ci === 0 && num === "sg") return nom;
  const d = LA_NOUNS[nom];
  const stem = nom === "puer" ? "puer" : nom === "ager" ? "agr" : nom.slice(0, d === 1 ? -1 : -2);
  return stem + LA_END[d][num === "sg" ? 0 : 1].split(" ")[ci];
}
const LA_CASES = ["nominative", "genitive", "dative", "accusative", "ablative"];

/* ---------------------------------------------------------- ESL rules */
const EN_ARE = new Set(["You", "We", "They", "Tom and Ana", "The dogs", "My friends", "The children", "The apples", "My shoes"]);
const EN_AN_EXC = { hour: "an", "honest man": "an", honor: "an", university: "a", uniform: "a", unicorn: "a", "European city": "a", "one-way street": "a", "used car": "a", hotel: "a" };
const EN_PL_IRR = { child: "children", man: "men", woman: "women", foot: "feet", tooth: "teeth", mouse: "mice", person: "people", goose: "geese", sheep: "sheep", fish: "fish", deer: "deer" };
function enPlural(w) {
  if (EN_PL_IRR[w]) return EN_PL_IRR[w];
  if (w === "roof") return "roofs";
  if (w.endsWith("fe")) return w.slice(0, -2) + "ves";
  if (w.endsWith("f")) return w.slice(0, -1) + "ves";
  if (["tomato", "potato", "hero"].includes(w)) return w + "es";
  if (/(s|x|z|ch|sh)$/.test(w)) return w + "es";
  if (/[^aeiou]y$/.test(w)) return w.slice(0, -1) + "ies";
  return w + "s";
}
const EN_THIRD_SUBJ = new Set(["He", "She", "My brother", "The teacher", "Maria", "My dad"]);
const enThird = (v) => (v === "have" ? "has" : /(s|x|z|ch|sh|o)$/.test(v) ? v + "es" : /[^aeiou]y$/.test(v) ? v.slice(0, -1) + "ies" : v + "s");
const EN_PAST_IRR = { go: "went", eat: "ate", see: "saw", have: "had", do: "did", make: "made", take: "took", come: "came", get: "got", give: "gave", write: "wrote", read: "read",
  run: "ran", swim: "swam", sing: "sang", drink: "drank", buy: "bought", think: "thought", sleep: "slept", sit: "sat", find: "found", say: "said", tell: "told", know: "knew",
  fly: "flew", begin: "began", break: "broke", speak: "spoke", wear: "wore", teach: "taught", catch: "caught", bring: "brought" };
const enPast = (v) => EN_PAST_IRR[v] || (v.endsWith("e") ? v + "d" : /[^aeiou]y$/.test(v) ? v.slice(0, -1) + "ied" : /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(v) && v.length <= 4 && !["open", "cook", "help", "talk", "jump", "walk", "play"].includes(v) ? v + v.slice(-1) + "ed" : v + "ed");

/* ================================================================ SOLVERS */
// Each solver asserts on its own; problem shape is checked separately.
function expectChoice(p, label, where) {
  assert.equal(p.a.kind, "choice", where);
  assert.equal(p.choices[p.a.index], label, `${where}: expected «${label}», got «${p.choices[p.a.index]}»`);
}
function expectText(p, display, where, alsoAccept = []) {
  assert.equal(p.a.kind, "text", where);
  assert.equal(p.a.display, display, where);
  for (const x of [display, ...alsoAccept]) assert.ok(accepts(p, x), `${where}: accept list misses «${x}»`);
}
const expectAns = (p, label, where) => (p.a.kind === "choice" ? expectChoice(p, label, where) : expectText(p, label, where));

const SOLVE = {
  "lang.picture"(p, d, s, level, where) {
    const t = bank(d.lang, d.id);
    assert.ok(t.emoji, where);
    const opts = d.opts.map((id) => bank(d.lang, id));
    opts.forEach((o) => { assert.ok(o.emoji, where); if (s.params.topics && s.params.topics.length) assert.ok(s.params.topics.includes(o.topic), where); });
    assert.equal(d.mode, level <= 3 ? "pic" : level === 4 ? "listenPic" : "listenWord", where);
    const lab = (e) => (d.mode === "listenPic" ? e.emoji : LBL(d.lang, e, 1));
    assert.deepEqual(p.choices, opts.map(lab), where);
    expectChoice(p, lab(t), where);
    if (d.mode === "pic") assert.ok(p.q.startsWith(`[[img:${t.emoji}]]`), where);
    else assert.ok(p.q.startsWith(sayTag(d.lang, SAYW(d.lang, t))), where);
    assert.equal(p.choices.length, Math.min([2, 3, 4, 4, 4][level - 1], p.choices.length), where);
  },
  "lang.vocab"(p, d, s, level, where) {
    const e = bank(d.lang, d.id);
    if (s.params.topics && s.params.topics.length) assert.ok(s.params.topics.includes(e.topic), where);
    if (s.params.mode === "listen") assert.equal(d.mode, "listen", where);
    else assert.equal(d.mode === "type", level === 5, where);
    if (d.mode === "type") {
      assert.ok(p.q.includes(`**${e.en}**`), where);
      expectText(p, e.w, where, d.lang === "ja" || d.lang === "zh" ? [e.rom.replace(/\s+/g, "")] : [deacc(e.w)]);
      return;
    }
    const opts = d.opts.map((id) => bank(d.lang, id));
    const lab = (x) => (d.mode === "w2m" ? x.en : LBL(d.lang, x, level));
    assert.deepEqual(p.choices, opts.map(lab), where);
    expectChoice(p, lab(e), where);
    if (d.mode === "listen") assert.ok(p.q.startsWith(sayTag(d.lang, SAYW(d.lang, e))), where);
    if (d.mode === "w2m") assert.ok(p.q.includes(`**${LBL(d.lang, e, level)}**`), where);
  },
  "lang.match"(p, d, s, level, where) {
    assert.equal(p.choices.length, [4, 4, 5, 5, 6][level - 1], where);
    const exp = [];
    d.pairs.forEach(([w, g], i) => {
      const we = bank(d.lang, w), ge = bank(d.lang, g);
      assert.equal(p.choices[i], `${LBL(d.lang, we, level)} = ${ge.en}`, where);
      if (w === g) exp.push(i);
    });
    assert.ok(exp.length >= 2 && exp.length <= p.choices.length - 2, where);
    assert.deepEqual(p.a.indices, exp, where);
  },
  "lang.numbers"(p, d, s, level, where) {
    const n = d.n, max = s.params.max || 10;
    assert.ok(n >= 1 && n <= max, where);
    if (["count", "n2w"].includes(d.mode)) {
      assert.deepEqual(p.choices, d.opts.map((x) => numLabel(d.lang, x)), where);
      expectChoice(p, numLabel(d.lang, n), where);
      if (d.mode === "count") { assert.equal(p.visual.type, "objects", where); assert.equal(p.visual.groups[0].n, n, where); }
    } else if (d.mode === "w2n") { assert.equal(p.a.value, n, where); assert.ok(p.q.includes(`**${numLabel(d.lang, n)}**`), where); }
    else if (d.mode === "listen") {
      assert.ok(p.q.startsWith(sayTag(d.lang, numSay(d.lang, n))), where);
      if (p.a.kind === "num") assert.equal(p.a.value, n, where); else expectChoice(p, String(n), where);
    } else {
      assert.equal(d.mode, "type", where);
      const lab = numLabel(d.lang, n);
      expectText(p, lab, where, d.lang === "ja" ? jaNum(n) : d.lang === "zh" ? [zhNum(n)[0], deacc(zhNum(n)[1])] : [deacc(lab)]);
    }
    if (!s.params.pic) assert.ok(n >= (s.params.min ?? 1), where);
    if (level === 1 && !s.params.pic) assert.ok(n <= Math.max((s.params.min ?? 1) + 6, Math.round(max * 0.25)), where);
  },
  "lang.gender"(p, d, s, level, where) {
    const L = LANGS[d.lang];
    assert.equal(d.mode, L.genderModes[level - 1], where);
    if (d.mode === "which") {
      const t = bank(d.lang, d.id);
      expectChoice(p, t.w, where);
      assert.equal(t.g.charAt(0), d.g, where);
      d.opts.forEach((id) => { const o = bank(d.lang, id); if (id !== d.id) assert.notEqual(o.g.charAt(0), d.g, `${where}: ${o.w} has the same gender`); });
      return;
    }
    const e = bank(d.lang, d.id);
    expectChoice(p, article(d.lang, e, d.mode), where);
    if (d.mode === "defpl") assert.ok(p.q.includes(`**${plural(d.lang, e)}**`), where);
  },
  "lang.plural"(p, d, s, level, where) {
    const e = bank(d.lang, d.id);
    const pl = plural(d.lang, e);
    assert.ok(pl && pl === d.pl, `${where}: plural ${pl} vs ${d.pl}`);
    if (d.lang === "en") return;
    expectAns(p, pl, where);
    if (level >= 4) assert.equal(p.a.kind, "text", where);
  },
  "lang.adj"(p, d, s, level, where) {
    const adj = LANGS[d.lang].adjs.find((a) => a.base === d.adj);
    assert.ok(adj, where);
    const form = agree(d.lang, adj, d.g, d.plural);
    expectAns(p, form, where);
    if (level === 1) assert.equal(d.plural, false, where);
    if (level >= 4) assert.equal(p.a.kind, "text", where);
  },
  "lang.conj"(p, d, s, level, where) {
    const L = LANGS[d.lang];
    const ans = answerOf(p);
    const hand = irrForm(d.lang, d.inf, d.tense, d.p);
    if (hand) assert.equal(ans, hand, `${where}: irregular table`);
    if (d.lang === "es") {
      if (!ES_STEMCHANGE.has(d.inf) && d.reg) assert.equal(ans, esRegular(d.inf, d.tense, d.p), where);
      if (d.reg) assert.ok(!ES_STEMCHANGE.has(d.inf), `${where}: stem-changer marked regular`);
    } else if (d.lang === "fr") {
      if (d.reg) assert.equal(ans, frRegular(L.VERB[d.inf], d.tense, d.p, d.pron), where);
    } else if (d.lang === "de") {
      if (d.reg) assert.equal(ans, deRegular(L.VERB[d.inf], d.tense, d.p), where);
    } else if (d.lang === "it") {
      if (d.reg) assert.equal(ans, itRegular(L.VERB[d.inf], d.tense, d.p, d.pron), where);
    } else if (d.lang === "pt") {
      if (d.reg) assert.equal(ans, ptRegular(L.VERB[d.inf], d.tense, d.p), where);
      assert.ok([0, 2, 3, 5].includes(d.p), where);
    } else if (d.lang === "ja") {
      const v = L.verbs.find((x) => x.inf === d.inf);
      assert.ok({ nonpast: ["masu", "masen"], past: ["mashita", "masendeshita"], te: ["te"] }[d.tense].includes(d.pron), where);
      assert.equal(ans, jaForm(v, d.pron), where);
      if (p.a.kind === "text") assert.ok(accepts(p, jaRomaji(ans)), `${where}: romaji ${jaRomaji(ans)} not accepted`);
    } else if (d.lang === "la") {
      if (d.reg) assert.equal(ans, laForm(L.verbs.find((x) => x.inf === d.inf), d.tense, d.p), where);
      if (p.a.kind === "text") assert.ok(accepts(p, deacc(ans)), `${where}: macron-free form not accepted`);
    }
    if (level >= 3) { assert.equal(p.a.kind, "text", where); if (d.lang !== "ja") assert.ok(accepts(p, deacc(ans)), `${where}: unaccented`); }
    else { assert.equal(p.choices.length, Math.min(level === 1 ? 3 : 4, p.choices.length), where); assert.ok(p.choices.length >= 2, where); }
  },
  "lang.cloze"(p, d, s, level, where) {
    const B = LANGS[d.lang].cloze[d.bank], it = B.items[d.i];
    assert.ok(it, where);
    if (level <= 2) assert.ok(d.i < Math.max(4, Math.ceil(B.items.length * 0.6)), where);
    expectAns(p, it[1], where);
    assert.ok(!it[2].includes(it[1]), `${where}: answer among wrongs`);
    assert.ok(p.q.includes(it[0].replace("___", "[[blank]]")), where);
    if (p.choices) p.choices.forEach((c) => assert.ok(c === it[1] || it[2].includes(c), where));
  },
  "lang.order"(p, d, s, level, where) {
    const [t] = LANGS[d.lang].sentences[d.set][d.i];
    const toks = LANGS[d.lang].tokens(t);
    assert.equal(new Set(toks).size, toks.length, `${where}: duplicate tokens in «${t}»`);
    assert.equal(p.a.order.length, p.choices.length, where);
    assert.equal(p.a.order.map((k) => p.choices[k]).join(" "), toks.join(" "), where);
    assert.ok(p.choices.some((c, k) => c !== toks[k]) || toks.length === 1, `${where}: tiles not shuffled`);
  },
  "lang.reading"(p, d, s, level, where) {
    const P = LANGS[d.lang].readings[d.set][d.pi], q = P.qs[d.qi];
    expectChoice(p, q[1], where);
    p.choices.forEach((c) => assert.ok(c === q[1] || q[2].includes(c), where));
    P.text.forEach((ln) => assert.ok(p.q.includes("> " + ln), where));
  },
  "lang.translate"(p, d, s, level, where) {
    const T = LANGS[d.lang].trans[d.i];
    assert.equal(d.dir, level <= 2 ? "t2e" : level >= 4 ? "e2t" : d.dir, where);
    expectChoice(p, d.dir === "t2e" ? T[1] : T[0], where);
    const own = d.dir === "t2e" ? T[3] : T[2];
    const all = LANGS[d.lang].trans.map((x) => (d.dir === "t2e" ? x[1] : x[0]));
    p.choices.forEach((c, i) => { if (i !== p.a.index) assert.ok(own.includes(c) || all.includes(c), where); });
  },
  "lang.facts"(p, d, s, level, where) {
    const it = LANGS[d.lang].facts[d.bank].items[d.i];
    expectChoice(p, it[1], where);
    assert.equal(p.q, it[0], where);
    p.choices.forEach((c) => assert.ok(c === it[1] || it[2].includes(c), where));
  },
  "lang.time"(p, d, s, level, where) {
    const mins = [[0], [0, 15, 30, 45], [0, 5, 10, 15, 20, 25, 30]][level - 1] || [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
    assert.ok(mins.includes(d.m) && d.h >= 1 && d.h <= 12, where);
    if (d.mode === "listen") {
      expectChoice(p, `${d.h}:${String(d.m).padStart(2, "0")}`, where);
      const phrase = timePhrase(d.lang, d.h, d.m);
      assert.ok(p.q.startsWith(sayTag(d.lang, d.lang === "zh" ? phrase.replace(/\s*\(.*\)$/, "") : phrase)), where);
      return;
    }
    assert.deepEqual(p.visual, { type: "clock", h: d.h, m: d.m }, where);
    expectChoice(p, timePhrase(d.lang, d.h, d.m), where);
    assert.deepEqual(p.choices, d.opts.map(([h, m]) => timePhrase(d.lang, h, m)), where);
  },
  "lang.es.gustar"(p, d, s, level, where) {
    const pron = ["me", "te", "le", "nos", "les"][d.pi];
    const verb = d.plural ? "gustan" : "gusta";
    if (d.key.startsWith("inf:")) assert.equal(d.plural, false, where);
    if (level === 1) { assert.equal(d.pi, 0, where); expectChoice(p, verb, where); return; }
    expectAns(p, `${pron} ${verb}`, where);
    assert.equal(p.q.includes("No [[blank]]"), d.neg, where);
    if (!d.key.startsWith("inf:")) {
      const e = bank("es", d.key);
      const thing = `${article("es", e, d.plural ? "defpl" : "def")} ${d.plural ? plural("es", e) : e.w}`;
      assert.ok(p.q.includes(`[[blank]] ${thing}.`), `${where}: «${thing}»`);
    }
  },
  "lang.ja.kana"(p, d, s, level, where) {
    if (d.mode === "word") {
      assert.equal(level, 5, where);
      const e = bank("ja", d.id);
      assert.equal(e.w, d.word, where);
      assert.equal(jaRomaji(d.word), d.rom, where);
      assert.ok(d.script === "kata" ? /^[ァ-ヶー]+$/.test(d.word) : /^[ぁ-ゖ]+$/.test(d.word), where);
      expectText(p, d.rom, where);
      return;
    }
    assert.equal(jaRomaji(d.kana), d.rom, where);
    assert.ok(d.script === "kata" ? /^[ァ-ヶ]$/.test(d.kana) : /^[ぁ-ゖ]$/.test(d.kana), where);
    if (d.mode === "k2r") { expectChoice(p, d.rom, where); assert.deepEqual(p.choices, d.opts.map(jaRomaji), where); }
    else { expectChoice(p, d.kana, where); p.choices.forEach((c, i) => { if (i !== p.a.index) assert.notEqual(jaRomaji(c), d.rom, where); }); }
    const rows = [["a", "k", "s"], ["a", "k", "s", "t", "n", "h"], ["a", "k", "s", "t", "n", "h", "m", "y", "r", "w"]][level - 1];
    if (rows) {
      const r = d.rom === "n" ? "w" : d.rom.length === 1 ? "a" : { shi: "s", chi: "t", tsu: "t", fu: "h", wo: "w" }[d.rom] || d.rom[0];
      assert.ok(rows.includes(r), `${where}: ${d.kana} beyond level rows`);
    }
  },
  "lang.zh.tones"(p, d, s, level, where) {
    const syl = d.tone ? null : d.base;
    if (d.mode === "num") { assert.equal(p.a.value, d.tone, where); assert.ok(new RegExp(`\\*\\*${d.char} ([^*]+)\\*\\*`).test(p.q), where); const shown = p.q.match(new RegExp(`\\*\\*${d.char} ([^*]+)\\*\\*`))[1]; assert.equal(toneOf(shown), d.tone, where); return; }
    if (d.mode === "which") {
      const shown = p.q.match(new RegExp(`\\*\\*${d.char} ([^*]+)\\*\\*`))[1];
      assert.equal(toneOf(shown), d.tone, where);
      assert.ok(p.choices[p.a.index].startsWith(["neutral", "1st", "2nd", "3rd", "4th"][d.tone]), where);
      assert.equal(new Set(p.choices.map((c) => c.slice(0, 3))).size, p.choices.length, where);
      return;
    }
    const ans = p.choices[p.a.index];
    assert.equal(toneOf(ans), d.tone, where);
    assert.equal(deacc(ans).replace(/ü/g, "u"), deacc(d.base).replace(/ü/g, "u"), where);
    assert.equal(new Set(p.choices.map(toneOf)).size, p.choices.length, `${where}: two choices with the same tone`);
    p.choices.forEach((c) => assert.equal(deacc(c), deacc(d.base), where));
    void syl;
  },
  "lang.la.decl"(p, d, s, level, where) {
    assert.ok(LA_NOUNS[d.noun] !== undefined, where);
    if (s.params.set === "first") assert.equal(LA_NOUNS[d.noun], 1, where);
    if (s.params.set === "second") assert.notEqual(LA_NOUNS[d.noun], 1, where);
    const f = laDecl(d.noun, d.ci, d.num);
    assert.equal(d.form, f, where);
    if (d.mode === "identify") {
      expectChoice(p, `${LA_CASES[d.ci]} ${d.num === "sg" ? "singular" : "plural"}`, where);
      let same = 0;
      for (const num of ["sg", "pl"]) for (let ci = 0; ci < 5; ci++) if (deacc(laDecl(d.noun, ci, num)) === deacc(f)) same++;
      assert.equal(same, 1, `${where}: ambiguous form ${f}`);
      return;
    }
    if (level === 1) assert.ok(d.num === "sg" && (d.ci === 0 || d.ci === 3), where);
    if (level === 2) assert.equal(d.num, "sg", where);
    expectAns(p, f, where);
    if (p.a.kind === "text") assert.ok(accepts(p, deacc(f)), where);
  },
  "lang.en.be"(p, d, s, level, where) {
    const v = d.subj === "I" ? "am" : EN_ARE.has(d.subj) ? "are" : "is";
    assert.equal(d.verb, v, where);
    const exp = d.mode === "past" ? (v === "are" ? "were" : "was") : d.mode === "question" ? CAP(v) : v;
    expectChoice(p, exp, where);
    assert.equal(d.mode, ["plain", "plain", "neg", "question", "past"][level - 1], where);
  },
  "lang.en.article"(p, d, s, level, where) {
    const first = d.phrase.split(" ")[0];
    const exp = EN_AN_EXC[d.phrase] || (/^[aeiou]/i.test(first) ? "an" : "a");
    expectChoice(p, exp, where);
    assert.equal(d.ans, exp, where);
  },
  "lang.en.plural"(p, d, s, level, where) {
    const exp = enPlural(d.word);
    assert.equal(d.pl, exp, where);
    expectAns(p, exp, where);
    if (level === 1) assert.ok(!EN_PL_IRR[d.word] && exp === d.word + "s", where);
  },
  "lang.en.third"(p, d, s, level, where) {
    const third = EN_THIRD_SUBJ.has(d.subj);
    assert.equal(d.third, third, where);
    expectAns(p, third ? enThird(d.verb) : d.verb, where);
  },
  "lang.en.past"(p, d, s, level, where) {
    const exp = enPast(d.verb);
    expectAns(p, exp, where);
    assert.equal(d.reg, !EN_PAST_IRR[d.verb], where);
    if (level === 1) assert.ok(d.reg, where);
    if (level === 3) assert.ok(!d.reg, where);
  },
};

/* ------------------------------------------------------------------ shape */
const SAY_RE = /\[\[say:([^|\]]*)\|([^\]]*)\]\]/g;
function textsOf(p) { return [p.q, ...(p.hints || []), ...(p.steps || []), ...(p.choices || []), ...(p.a.display !== undefined ? [String(p.a.display)] : [])]; }
function checkMarkup(t, where) {
  assert.equal(typeof t, "string", where);
  assert.ok(t.trim().length > 0, `${where}: empty text`);
  assert.ok(!/NaN|undefined|\[object/.test(t), `${where}: bad text «${t}»`);
  assert.ok(!t.includes("$"), `${where}: stray $ in «${t}»`);
  for (const m of t.matchAll(SAY_RE)) {
    assert.ok(KNOWN_TAGS.has(m[1]), `${where}: unknown say tag ${m[1]}`);
    assert.ok(m[2].trim().length > 0 && !/[\[\]|]/.test(m[2]), `${where}: bad say text`);
  }
  const opens = (t.match(/\[\[say:/g) || []).length;
  assert.equal(opens, [...t.matchAll(SAY_RE)].length, `${where}: malformed say tag in «${t}»`);
  const imgs = (t.match(/\[\[img:/g) || []).length;
  assert.equal(imgs, (t.match(/\[\[img:[^\]\s]+\]\]/g) || []).length, `${where}: malformed img tag`);
}
function checkShape(p, s, level) {
  const where = `${s.id} L${level}`;
  assert.ok(p && typeof p === "object", where);
  assert.ok(KINDS.has(p.a.kind), `${where}: answer kind ${p.a.kind}`);
  assert.ok(Array.isArray(p.hints) && p.hints.length >= 2 && p.hints.length <= 3, `${where}: ${p.hints && p.hints.length} hints`);
  assert.ok(Array.isArray(p.steps) && p.steps.length >= 1, where);
  assert.ok(p.data && typeof p.data === "object", where);
  textsOf(p).forEach((t) => checkMarkup(t, where));
  if (p.choices) {
    assert.ok(p.choices.length >= 2 && p.choices.length <= (p.a.kind === "order" ? 14 : 6), `${where}: ${p.choices.length} choices`);
    assert.equal(new Set(p.choices).size, p.choices.length, `${where}: duplicate choices ${JSON.stringify(p.choices)}`);
    p.choices.forEach((c) => assert.ok(!c.includes("[[say"), `${where}: say button in a choice`));
  }
  if (p.a.kind === "choice") { assert.ok(p.choices && Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, where); }
  if (p.a.kind === "multi") { assert.ok(p.choices && p.a.indices.length >= 1, where); assert.equal(new Set(p.a.indices).size, p.a.indices.length, where); p.a.indices.forEach((i) => assert.ok(i >= 0 && i < p.choices.length, where)); }
  if (p.a.kind === "order") { assert.deepEqual([...p.a.order].sort((a, b) => a - b), p.choices.map((c, i) => i), `${where}: order is not a permutation`); }
  if (p.a.kind === "text") {
    assert.equal(p.a.spell, true, where);
    assert.ok(Array.isArray(p.a.accept) && p.a.accept.length >= 1, where);
    p.a.accept.forEach((x) => assert.ok(typeof x === "string" && x === x.toLowerCase() && x.trim() === x && x.length > 0, `${where}: accept entry «${x}»`));
    assert.ok(accepts(p, p.a.display), `${where}: display not accepted`);
  }
  if (p.a.kind === "num") assert.ok(Number.isFinite(p.a.value), where);
  if (p.visual) assert.ok(["objects", "clock"].includes(p.visual.type), where);
  // Listening questions: only the speaker button and "What did you hear?" (no written giveaway).
  if (/What did you hear\?/.test(p.q)) {
    const m = p.q.match(/^\[\[say:[^|]+\|([^\]]+)\]\]\n\nWhat did you hear\?/);
    assert.ok(m, `${where}: listening question layout «${p.q}»`);
    const rest = p.q.slice(p.q.indexOf("]]") + 2);
    const esc = m[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const shown = /^[\x20-\x7e]+$/.test(m[1]) ? new RegExp(`\\b${esc}\\b`, "i").test(rest) : rest.includes(m[1]);
    assert.ok(!shown, `${where}: listening question shows the answer`);
  }
}

/* =================================================================== TESTS */
test("subject, skills and generators are well formed", () => {
  assert.equal(SUBJECT.id, "languages");
  const cats = SUBJECT.categories.map((c) => c.id);
  assert.deepEqual(cats, ["spanish", "french", "german", "italian", "portuguese", "japanese", "chinese", "latin", "esl", "korean", "arabic", "hindi", "russian"]);
  const ids = new Set(), gradeIds = GRADES.map((g) => g.id), perGrade = {}, perCat = {};
  for (const s of SKILLS) {
    assert.ok(/^lang-/.test(s.id), s.id);
    assert.ok(!ids.has(s.id), "duplicate id " + s.id); ids.add(s.id);
    assert.ok(gradeIds.includes(s.grade), s.id + " grade");
    assert.ok(cats.includes(s.category), s.id + " category");
    assert.ok(GENERATORS[s.gen], s.id + " generator " + s.gen);
    assert.ok(s.name && s.topic && s.params && LANGS[s.params.lang], s.id);
    assert.ok(!("subject" in s), s.id);
    perGrade[s.grade] = (perGrade[s.grade] || 0) + 1;
    perCat[s.category] = (perCat[s.category] || 0) + 1;
  }
  for (const g of gradeIds) assert.ok((perGrade[g] || 0) >= 6, `grade ${g} has ${perGrade[g] || 0} skills`);
  for (const c of cats) assert.ok(perCat[c] >= 8, `category ${c} has ${perCat[c]} skills`);
  for (const id of Object.keys(GENERATORS)) { assert.ok(/^lang\./.test(id), id); if (id !== "lang.table") assert.ok(SOLVE[id], "solver for " + id); }
  assert.ok(SKILLS.length >= 170);
});

test("lessons: original text, 2+ paragraphs, clean markup", () => {
  for (const s of SKILLS) {
    const g = GENERATORS[s.gen];
    const lesson = typeof g.lesson === "function" ? g.lesson(s.params) : g.lesson;
    assert.equal(typeof lesson, "string", s.id);
    checkMarkup(lesson, s.id + " lesson");
    const paras = lesson.split(/\n\s*\n/).filter((x) => x.trim() && !/^# /.test(x.trim()));
    assert.ok(paras.length >= 2, `${s.id}: lesson has ${paras.length} paragraphs`);
  }
});

test("vocabulary banks: sizes, integrity, pronunciation data", () => {
  for (const [k, L] of Object.entries(LANGS)) {
    const min = ["es", "fr"].includes(k) ? 150 : 60;
    assert.ok(L.bank.length >= min, `${k} bank has ${L.bank.length} words`);
    assert.ok(TAG[k] === L.tag, k + " tag");
    const ids = new Set();
    for (const e of L.bank) {
      assert.ok(!ids.has(e.id), `${k} duplicate ${e.id}`); ids.add(e.id);
      assert.ok(e.w && e.en && e.topic, `${k} ${e.id}`);
      assert.ok(!/[|\[\]]/.test(e.w), `${k} ${e.id} word`);
      if (k === "ja") {
        assert.ok(e.rom, e.id);
        if (e.id !== "hello") assert.equal(jaRomaji(e.w), e.rom.replace(/\s+/g, ""), `ja ${e.id}: romaji`);
      }
      if (k === "zh") { assert.ok(/^[一-鿿]+$/.test(e.w), `zh ${e.id}: hanzi`); assert.ok(e.rom && /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(e.rom), `zh ${e.id}: tone marks`); }
      if (["es", "fr", "it", "pt"].includes(k) && e.g) assert.ok(/^(m|f|mp|fp)$/.test(e.g), `${k} ${e.id} gender ${e.g}`);
      if (k === "de" && e.g) assert.ok(/^(m|f|n)$/.test(e.g), `de ${e.id} gender`);
    }
  }
  assert.equal(LANGS.en.bank.length, CONCEPTS.length);
  // Spot-check a few genders, plurals and words by hand.
  const spot = { es: { mano: "f", agua: "", día: "m" }, fr: { maison: "f", livre: "m" }, de: { Mädchen: "n", Hund: "m", Katze: "f" }, it: { mano: "f", cane: "m" }, pt: { mão: "f", livro: "m" } };
  for (const [k, m] of Object.entries(spot)) for (const [w, g] of Object.entries(m)) { const e = LANGS[k].bank.find((x) => x.w === w); if (e) assert.equal(e.g.charAt(0) || "", g, `${k} ${w}`); }
  assert.equal(plural("pt", LANGS.pt.bank.find((e) => e.w === "pão")), "pães");
  const oeil = LANGS.fr.bank.find((e) => e.w === "œil");
  if (oeil) assert.equal(plural("fr", oeil), "yeux");
});

test("every skill x level x seed: shape + independent re-derivation", () => {
  for (const s of SKILLS) {
    if (isNewSkill(s)) continue;
    const solver = SOLVE[s.gen];
    for (const level of LEVELS) {
      const seen = new Set();
      for (let seed = 1; seed <= SEEDS; seed++) {
        const p = GENERATORS[s.gen].gen(makeRng(`${s.id}:${level}:${seed}`), level, s.params);
        checkShape(p, s, level);
        seen.add(p.q + "|" + (p.choices || []).join("|") + "|" + JSON.stringify(p.data));
        solver(p, p.data, s, level, `${s.id} L${level} seed ${seed}: ${p.q.slice(0, 80).replace(/\n/g, " ")}`);
      }
      assert.ok(seen.size >= 3, `${s.id} L${level}: only ${seen.size} distinct problems`);
    }
  }
});

test("level changes the difficulty", () => {
  const sig = (s, level) => {
    const out = new Set();
    for (let i = 0; i < 40; i++) {
      const p = GENERATORS[s.gen].gen(makeRng("sig" + i), level, s.params);
      out.add(`${p.a.kind}${p.choices ? p.choices.length : ""}|${p.data.mode || ""}|${p.q.replace(/\*\*[^*]*\*\*|\[\[[^\]]*\]\]|\d+/g, "#").slice(0, 25)}`);
    }
    return [...out].sort().join("/");
  };
  for (const s of SKILLS) assert.notEqual(sig(s, 1), sig(s, 5), `${s.id}: level 1 and 5 look identical`);
  // Numbers grow with level.
  const avg = (id, level) => { const s = SKILLS.find((x) => x.id === id); let t = 0; for (let i = 0; i < 80; i++) t += GENERATORS[s.gen].gen(makeRng("n" + i), level, s.params).data.n; return t / 80; };
  for (const s of SKILLS.filter((x) => x.gen === "lang.numbers" && x.params.max >= 100)) assert.ok(avg(s.id, 5) > avg(s.id, 1) + (s.params.max - (s.params.min || 0)) * 0.2, s.id);
});

test("determinism", () => {
  for (const s of SKILLS) for (const level of [1, 3, 5]) {
    const a = GENERATORS[s.gen].gen(makeRng("det" + s.id), level, s.params);
    const b = GENERATORS[s.gen].gen(makeRng("det" + s.id), level, s.params);
    assert.deepEqual(a, b, s.id);
  }
});

test("independent rule code agrees with hand-checked examples", () => {
  assert.equal(esNum(21), "veintiuno"); assert.equal(esNum(46), "cuarenta y seis"); assert.equal(frNum(71), "soixante et onze"); assert.equal(frNum(99), "quatre-vingt-dix-neuf");
  assert.equal(deNum(21), "einundzwanzig"); assert.equal(deNum(37), "siebenunddreißig"); assert.equal(itNum(28), "ventotto"); assert.equal(itNum(33), "trentatré");
  assert.equal(ptNum(42), "quarenta e dois"); assert.deepEqual(jaNum(34), ["さんじゅうよん", "sanjuuyon"]); assert.deepEqual(zhNum(34), ["三十四", "sānshísì"]); assert.equal(enNum(45), "forty-five");
  assert.equal(esRegular("buscar", "preterite", 0), "busqué"); assert.equal(esRegular("hablar", "impsubj", 3), "habláramos"); assert.equal(esRegular("vivir", "subjunctive", 4), "viváis");
  assert.equal(frRegular({ inf: "manger" }, "imparfait", 0), "mangeais"); assert.equal(frRegular({ inf: "finir" }, "subjonctif", 0), "finisse"); assert.equal(frRegular({ inf: "vendre" }, "futur", 3), "vendrons");
  assert.equal(deRegular({ inf: "arbeiten" }, "present", 2), "arbeitet"); assert.equal(deRegular({ inf: "tanzen" }, "present", 1), "tanzt"); assert.equal(deRegular({ inf: "studieren" }, "perfekt", 0), "habe studiert");
  assert.equal(itRegular({ inf: "pagare" }, "present", 3), "paghiamo"); assert.equal(itRegular({ inf: "mangiare" }, "futuro", 0), "mangerò"); assert.equal(itRegular({ inf: "capire" }, "present", 5), "capiscono");
  assert.equal(ptRegular({ inf: "chegar" }, "preterite", 0), "cheguei"); assert.equal(jaForm({ inf: "のむ", cls: "u" }, "te"), "のんで"); assert.equal(jaForm({ inf: "たべる", cls: "ru" }, "masendeshita"), "たべませんでした");
  assert.equal(laForm({ inf: "monēre" }, "present", 0), "moneō"); assert.equal(laForm({ inf: "amāre" }, "future", 5), "amābunt"); assert.equal(laDecl("ager", 1, "pl"), "agrōrum");
  assert.equal(jaRomaji("きょう"), "kyou"); assert.equal(jaRomaji("コーヒー"), "koohii"); assert.equal(jaRomaji("がっこう"), "gakkou");
  assert.equal(toneOf("mǎ"), 3); assert.equal(toneOf("lǜ"), 4); assert.equal(toneOf("ma"), 0);
  assert.equal(enPast("stop"), "stopped"); assert.equal(enPast("study"), "studied"); assert.equal(enPast("visit"), "visited"); assert.equal(enPlural("knife"), "knives");
  assert.equal(timePhrase("es", 3, 45), "Son las cuatro menos cuarto."); assert.equal(timePhrase("de", 2, 30), "Es ist halb drei."); assert.equal(timePhrase("ja", 4, 10), "よじ じゅっぷん です。");
});

test("engine check() accepts canonical answers (if engine/check.js exists)", async () => {
  let mod;
  try { mod = await import("../engine/check.js"); } catch { return; }
  if (!mod || typeof mod.check !== "function" || typeof mod.answerToInput !== "function") return;
  for (const s of SKILLS) for (const level of [1, 3, 5]) {
    const p = GENERATORS[s.gen].gen(makeRng("chk" + s.id + level), level, s.params);
    const res = mod.check(mod.answerToInput(p.a), p.a);
    assert.ok(res && res.ok, `${s.id} L${level}: check(answerToInput(a)) failed for ${JSON.stringify(p.a)}`);
  }
});
