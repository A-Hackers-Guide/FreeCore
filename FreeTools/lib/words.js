// Numbers to words: English (US/UK), Spanish, French, German, Italian, Portuguese (Brazil).
// numberToWords("1234.5", { lang: "en", uk: false }) → "one thousand two hundred thirty-four point five"

export const LANGS = { en: "English (US)", "en-gb": "English (UK)", es: "Español", fr: "Français", de: "Deutsch", it: "Italiano", pt: "Português (Brasil)" };

/* ---------------------------------------------------------------- English */
const EN1 = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const EN10 = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const ENS = ["", "thousand", "million", "billion", "trillion", "quadrillion", "quintillion", "sextillion", "septillion", "octillion", "nonillion", "decillion"];
const en99 = (n) => (n < 20 ? EN1[n] : EN10[Math.floor(n / 10)] + (n % 10 ? "-" + EN1[n % 10] : ""));
function en999(n, uk) {
  const h = Math.floor(n / 100), r = n % 100;
  return [h ? EN1[h] + " hundred" : "", h && r ? (uk ? "and " : "") + en99(r) : r ? en99(r) : ""].filter(Boolean).join(" ");
}
function enInt(n, uk) {
  if (n === 0n) return "zero";
  const groups = [];
  for (let x = n; x > 0n; x /= 1000n) groups.push(Number(x % 1000n));
  if (groups.length > ENS.length) throw new Error("That number is too big to write out.");
  const parts = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (!g) continue;
    let w = en999(g, uk);
    if (uk && i === 0 && g < 100 && groups.length > 1) w = "and " + w;
    parts.push(w + (ENS[i] ? " " + ENS[i] : ""));
  }
  return parts.join(" ");
}
export function enOrdinal(words) {
  const irregular = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };
  return words.replace(/([a-z]+)$/, (w) => irregular[w] || (w.endsWith("y") ? w.slice(0, -1) + "ieth" : w + "th"));
}
export const ordinalSuffix = (n) => { const a = Math.abs(n) % 100, b = a % 10; return a >= 11 && a <= 13 ? "th" : b === 1 ? "st" : b === 2 ? "nd" : b === 3 ? "rd" : "th"; };

/* ---------------------------------------------------------------- Spanish */
const ES1 = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve",
  "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const ES10 = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const ES100 = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];
const es99 = (n) => (n < 30 ? ES1[n] : ES10[Math.floor(n / 10)] + (n % 10 ? " y " + ES1[n % 10] : ""));
const es999 = (n) => { if (n === 100) return "cien"; const h = Math.floor(n / 100), r = n % 100; return [h ? ES100[h] : "", r ? es99(r) : ""].filter(Boolean).join(" "); };
const esApoc = (w) => w.replace(/veintiuno$/, "veintiún").replace(/uno$/, "un");
function es6(n) { // 0..999999
  const th = Math.floor(n / 1000), r = n % 1000;
  return [th ? (th === 1 ? "mil" : esApoc(es999(th)) + " mil") : "", r ? es999(r) : ""].filter(Boolean).join(" ");
}
function esInt(n) {
  if (n === 0n) return "cero";
  const names = [["", ""], ["millón", "millones"], ["billón", "billones"], ["trillón", "trillones"]];
  const groups = [];
  for (let x = n; x > 0n; x /= 1000000n) groups.push(Number(x % 1000000n));
  if (groups.length > names.length) throw new Error("That number is too big to write out.");
  const parts = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (!g) continue;
    if (i === 0) parts.push(es6(g));
    else parts.push(g === 1 ? "un " + names[i][0] : esApoc(es6(g)) + " " + names[i][1]);
  }
  return parts.join(" ");
}

/* ----------------------------------------------------------------- French */
const FR1 = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize"];
const FR10 = ["", "dix", "vingt", "trente", "quarante", "cinquante", "soixante"];
function fr99(n) {
  if (n <= 16) return FR1[n];
  if (n < 20) return "dix-" + FR1[n - 10];
  const t = Math.floor(n / 10), u = n % 10;
  if (t === 7 || t === 9) { const base = t === 7 ? "soixante" : "quatre-vingt"; const rest = n - (t === 7 ? 60 : 80); return base + (rest === 11 && t === 7 ? " et onze" : "-" + fr99(rest)); }
  if (t === 8) return u ? "quatre-vingt-" + FR1[u] : "quatre-vingts";
  return FR10[t] + (u === 1 ? " et un" : u ? "-" + FR1[u] : "");
}
// final: whether this group ends the number or precedes a noun (million...), where "vingts/cents" keep their s.
function fr999(n, plural) {
  const h = Math.floor(n / 100), r = n % 100;
  let w = h ? (h === 1 ? "cent" : FR1[h] + " cent" + (r === 0 && plural ? "s" : "")) : "";
  if (r) w = (w ? w + " " : "") + fr99(r);
  if (!plural) w = w.replace(/quatre-vingts$/, "quatre-vingt");
  return w;
}
function frInt(n) {
  if (n === 0n) return "zéro";
  const names = ["", "mille", "million", "milliard", "billion", "billiard", "trillion"];
  const groups = [];
  for (let x = n; x > 0n; x /= 1000n) groups.push(Number(x % 1000n));
  if (groups.length > names.length) throw new Error("That number is too big to write out.");
  const parts = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (!g) continue;
    if (i === 0) parts.push(fr999(g, true));
    else if (i === 1) parts.push(g === 1 ? "mille" : fr999(g, false) + " mille");
    else parts.push(fr999(g, true) + " " + names[i] + (g > 1 ? "s" : ""));
  }
  return parts.join(" ");
}

/* ----------------------------------------------------------------- German */
const DE1 = ["null", "ein", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf", "dreizehn", "vierzehn", "fünfzehn", "sechzehn", "siebzehn", "achtzehn", "neunzehn"];
const DE10 = ["", "", "zwanzig", "dreißig", "vierzig", "fünfzig", "sechzig", "siebzig", "achtzig", "neunzig"];
const de99 = (n) => (n < 20 ? DE1[n] : (n % 10 ? DE1[n % 10] + "und" : "") + DE10[Math.floor(n / 10)]);
const de999 = (n) => { const h = Math.floor(n / 100), r = n % 100; return (h ? DE1[h] + "hundert" : "") + (r ? de99(r) : ""); };
function de6(n, final) { // 1..999999 as one word; final "ein" → "eins"
  const th = Math.floor(n / 1000), r = n % 1000;
  let w = (th ? de999(th) + "tausend" : "") + (r ? de999(r) : "");
  if (final && r % 100 === 1) w += "s";
  return w;
}
function deInt(n) {
  if (n === 0n) return "null";
  const names = [["", ""], ["Million", "Millionen"], ["Milliarde", "Milliarden"], ["Billion", "Billionen"], ["Billiarde", "Billiarden"], ["Trillion", "Trillionen"]];
  const groups = [];
  for (let x = n; x > 0n; x /= 1000n) groups.push(Number(x % 1000n));
  // Merge thousands into the units group (written as one word below a million).
  const parts = [];
  const low = groups[0] + (groups[1] || 0) * 1000;
  if (groups.length > names.length + 1) throw new Error("That number is too big to write out.");
  for (let i = groups.length - 1; i >= 2; i--) {
    const g = groups[i];
    if (!g) continue;
    const nm = names[i - 1];
    parts.push(g === 1 ? "eine " + nm[0] : de999(g) + " " + nm[1]);
  }
  if (low) parts.push(de6(low, true));
  return parts.join(" ");
}

/* ---------------------------------------------------------------- Italian */
const IT1 = ["zero", "uno", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci", "undici", "dodici", "tredici", "quattordici", "quindici", "sedici", "diciassette", "diciotto", "diciannove"];
const IT10 = ["", "", "venti", "trenta", "quaranta", "cinquanta", "sessanta", "settanta", "ottanta", "novanta"];
function it99(n) {
  if (n < 20) return IT1[n];
  const t = IT10[Math.floor(n / 10)], u = n % 10;
  if (!u) return t;
  if (u === 1 || u === 8) return t.slice(0, -1) + IT1[u];
  return t + (u === 3 ? "tré" : IT1[u]);
}
const it999 = (n) => { const h = Math.floor(n / 100), r = n % 100; return (h ? (h === 1 ? "cento" : IT1[h] + "cento") : "") + (r ? it99(r) : ""); };
function it6(n) { const th = Math.floor(n / 1000), r = n % 1000; return (th ? (th === 1 ? "mille" : it999(th) + "mila") : "") + (r ? it999(r) : ""); }
function itInt(n) {
  if (n === 0n) return "zero";
  const names = [["", ""], ["milione", "milioni"], ["miliardo", "miliardi"], ["bilione", "bilioni"], ["biliardo", "biliardi"], ["trilione", "trilioni"]];
  const groups = [];
  for (let x = n; x > 0n; x /= 1000n) groups.push(Number(x % 1000n));
  if (groups.length > names.length + 1) throw new Error("That number is too big to write out.");
  const parts = [];
  for (let i = groups.length - 1; i >= 2; i--) {
    const g = groups[i];
    if (!g) continue;
    parts.push(g === 1 ? "un " + names[i - 1][0] : it999(g) + " " + names[i - 1][1]);
  }
  const low = groups[0] + (groups[1] || 0) * 1000;
  if (low) parts.push(it6(low));
  return parts.join(" ");
}

/* ------------------------------------------------------ Portuguese (BR) */
const PT1 = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "catorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const PT10 = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const PT100 = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
const pt99 = (n) => (n < 20 ? PT1[n] : PT10[Math.floor(n / 10)] + (n % 10 ? " e " + PT1[n % 10] : ""));
const pt999 = (n) => { if (n === 100) return "cem"; const h = Math.floor(n / 100), r = n % 100; return [h ? PT100[h] : "", r ? pt99(r) : ""].filter(Boolean).join(" e "); };
function ptInt(n) {
  if (n === 0n) return "zero";
  const names = [["", ""], ["mil", "mil"], ["milhão", "milhões"], ["bilhão", "bilhões"], ["trilhão", "trilhões"], ["quatrilhão", "quatrilhões"], ["quintilhão", "quintilhões"]];
  const groups = [];
  for (let x = n; x > 0n; x /= 1000n) groups.push(Number(x % 1000n));
  if (groups.length > names.length) throw new Error("That number is too big to write out.");
  const parts = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (!g) continue;
    if (i === 0) parts.push(pt999(g));
    else if (i === 1) parts.push(g === 1 ? "mil" : pt999(g) + " mil");
    else parts.push(pt999(g) + " " + names[i][g === 1 ? 0 : 1]);
  }
  // "e" before the last group when it's under 100 or a whole number of hundreds.
  const last = groups.findIndex((g) => g);
  if (parts.length > 1) {
    const g = groups[last];
    if (g < 100 || g % 100 === 0) parts[parts.length - 1] = "e " + parts[parts.length - 1];
  }
  return parts.join(" ");
}

const INT = { en: (n) => enInt(n, false), "en-gb": (n) => enInt(n, true), es: esInt, fr: frInt, de: deInt, it: itInt, pt: ptInt };
const DIG = { en: EN1, "en-gb": EN1, es: ES1, fr: FR1, de: ["null", "eins", ...DE1.slice(2)], it: IT1, pt: PT1 };
const POINT = { en: "point", "en-gb": "point", es: "coma", fr: "virgule", de: "Komma", it: "virgola", pt: "vírgula" };
const MINUS = { en: "minus", "en-gb": "minus", es: "menos", fr: "moins", de: "minus", it: "meno", pt: "menos" };

export function parseNumberString(s) {
  const t = String(s).trim().replace(/[\s_',]/g, "").replace(/^\+/, "");
  const m = /^(-?)(\d*)(?:\.(\d*))?$/.exec(t);
  if (!m || (!m[2] && !m[3])) throw new Error("Type a number like 1234 or 56.78.");
  return { neg: !!m[1], int: BigInt(m[2] || "0"), frac: (m[3] || "").replace(/0+$/, "") };
}
export function intToWords(n, lang = "en") {
  n = BigInt(n);
  const neg = n < 0n;
  const w = INT[lang](neg ? -n : n);
  return (neg ? MINUS[lang] + " " : "") + w;
}
// German standalone 1 is "eins"; intToWords already handles compounds.
export function numberToWords(s, { lang = "en", ordinal = false } = {}) {
  const { neg, int, frac } = parseNumberString(s);
  let w = INT[lang](int);
  if (lang === "de" && int === 1n) w = "eins";
  if (ordinal) {
    if (lang !== "en" && lang !== "en-gb") throw new Error("Ordinals are available in English.");
    if (frac) throw new Error("Ordinals are for whole numbers.");
    w = enOrdinal(w);
  }
  if (frac) w += " " + POINT[lang] + " " + [...frac].map((d) => DIG[lang][+d]).join(" ");
  return (neg && (int || frac) ? MINUS[lang] + " " : "") + w;
}

export const CURRENCIES = {
  USD: ["dollar", "dollars", "cent", "cents"], EUR: ["euro", "euros", "cent", "cents"], GBP: ["pound", "pounds", "penny", "pence"],
  CAD: ["Canadian dollar", "Canadian dollars", "cent", "cents"], AUD: ["Australian dollar", "Australian dollars", "cent", "cents"],
  INR: ["rupee", "rupees", "paisa", "paise"], JPY: ["yen", "yen", null, null], CHF: ["franc", "francs", "centime", "centimes"],
  MXN: ["peso", "pesos", "centavo", "centavos"], ZAR: ["rand", "rand", "cent", "cents"], NZD: ["New Zealand dollar", "New Zealand dollars", "cent", "cents"],
};
// English cheque / money words. style "cheque": "One thousand ... and 56/100 dollars"; "words": "... dollars and fifty-six cents".
export function moneyToWords(s, { currency = "USD", style = "cheque", uk = false } = {}) {
  const { neg, int, frac } = parseNumberString(s);
  const c = CURRENCIES[currency] || CURRENCIES.USD;
  const cents = c[2] ? Math.round(Number("0." + (frac || "0")) * 100) : 0;
  let whole = int + (cents === 100 ? 1n : 0n);
  const sub = cents === 100 ? 0 : cents;
  const main = enInt(whole, uk);
  const unit = whole === 1n ? c[0] : c[1];
  let out;
  if (style === "cheque") out = `${main}${c[2] ? ` and ${String(sub).padStart(2, "0")}/100` : ""} ${c[1]}`;
  else out = `${main} ${unit}${c[2] && sub ? ` and ${enInt(BigInt(sub), uk)} ${sub === 1 ? c[2] : c[3]}` : ""}`;
  return (neg ? "minus " : "") + out;
}
export function capitalize(s, mode = "lower") {
  if (mode === "upper") return s.toLocaleUpperCase();
  if (mode === "sentence") return s.charAt(0).toLocaleUpperCase() + s.slice(1);
  if (mode === "title") return s.replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase()).replace(/\b(And|Y|Et|E|Und)\b/g, (w) => w.toLowerCase());
  return s;
}
