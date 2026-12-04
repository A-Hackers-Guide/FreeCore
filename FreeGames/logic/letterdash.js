// Letter Dash — anagram race logic. Pure (no DOM).
// A rack of 7 letters always contains at least one 7-letter word and plenty of shorter ones.
import { WORDS, WORD_SET, wordsOfLength } from "./dict.js";

// The shared dictionary starts at 4 letters, so Letter Dash adds its own everyday 3-letter words.
export const THREE = `
ACE ACT ADD AGE AGO AID AIM AIR ALE ALL AND ANT ANY APE APT ARC ARE ARK ARM ART ASH ASK ATE AWE AXE
BAD BAG BAN BAT BAY BED BEE BET BIB BID BIG BIN BIT BOA BOB BOG BOO BOW BOX BOY BUD BUG BUN BUS BUT BUY BYE
CAB CAN CAP CAR CAT COB COD COG COT COW COY CRY CUB CUE CUP CUT
DAB DAD DAM DAY DEN DEW DID DIE DIG DIM DIN DIP DOE DOG DOT DRY DUE DUG DYE
EAR EAT EBB EEL EGG ELF ELK ELM EMU END ERA EVE EWE EYE
FAN FAR FAT FED FEE FEW FIG FIN FIR FIT FIX FLU FLY FOE FOG FOR FOX FRY FUN FUR
GAP GAS GEM GET GOT GUM GUT GUY GYM
HAD HAM HAS HAT HAY HEN HER HEY HID HIM HIP HIS HIT HOG HOP HOT HOW HUB HUE HUG HUM HUT
ICE ICY ILL INK INN ION IRE ITS IVY
JAB JAM JAR JAW JAY JET JOB JOG JOT JOY JUG
KEG KEY KID KIN KIT
LAB LAD LAG LAP LAW LAY LED LEG LET LID LIE LIP LIT LOG LOT LOW
MAD MAN MAP MAT MAY MEN MET MID MIX MOB MOM MOP MOW MUD MUG
NAB NAP NET NEW NIB NOD NOR NOT NOW NUT
OAK OAR OAT ODD OFF OFT OIL OLD ONE OPT ORB ORE OUR OUT OWE OWL OWN
PAD PAL PAN PAT PAW PAY PEA PEG PEN PET PIE PIG PIN PIT PLY POD POP POT PRO PUP PUT
RAG RAM RAN RAP RAT RAW RAY RED RIB RID RIG RIM RIP ROB ROD ROE ROT ROW RUB RUG RUN RUT RYE
SAD SAG SAP SAT SAW SAY SEA SEE SET SEW SHE SHY SIP SIR SIT SIX SKI SKY SLY SOB SOD SON SOW SOY SPA SPY STY SUB SUM SUN
TAB TAG TAN TAP TAR TEA TEN THE TIE TIN TIP TOE TON TOO TOP TOW TOY TRY TUB TUG TWO
URN USE VAN VAT VET VIA VOW
WAD WAG WAR WAS WAX WAY WEB WED WET WHO WHY WIG WIN WIT WOE WOK WON WOO WOW
YAK YAM YAP YES YET YEW YOU ZAP ZEN ZIP ZOO`.trim().split(/\s+/);
const THREE_SET = new Set(THREE);

export const isDashWord = (w) => { w = String(w).toUpperCase(); return w.length === 3 ? THREE_SET.has(w) : w.length >= 4 && w.length <= 7 && WORD_SET.has(w); };
const ALL = [...THREE, ...WORDS.filter((w) => w.length <= 7)];

export const ROUND_TIME = 90;
export const MIN_WORDS = 15;

// Can `word` be spelled from the rack letters (each letter used at most once)?
export function canMake(word, rack) {
  const left = {};
  for (const c of rack) left[c] = (left[c] || 0) + 1;
  for (const c of String(word).toUpperCase()) { if (!left[c]) return false; left[c]--; }
  return true;
}
// Every playable word for a rack, longest first then alphabetical.
export function wordsFor(rack) {
  return ALL.filter((w) => canMake(w, rack)).sort((a, b) => b.length - a.length || (a < b ? -1 : 1));
}
// Points for a word: 3→1, 4→2, 5→4, 6→6, 7→20 (10 + 10 bonus for using every letter).
export function scoreWord(w) {
  return [0, 0, 0, 1, 2, 4, 6, 20][String(w).length] || 0;
}
export const totalScore = (list) => list.reduce((s, w) => s + scoreWord(w), 0);

// Make a rack: pick a 7-letter word (the "key"), shuffle its letters, insist on MIN_WORDS answers.
const SEVENS = wordsOfLength(7).filter((w) => !/S$/.test(w));
export function makeRack(rng) {
  for (let i = 0; i < 300; i++) {
    const key = SEVENS[rng.int(SEVENS.length)];
    const answers = wordsFor(key);
    if (answers.length < MIN_WORDS) continue;
    let letters = rng.shuffle([...key]);
    if (letters.join("") === key) letters = rng.shuffle(letters);
    return { letters, key, answers, sevens: answers.filter((w) => w.length === 7) };
  }
  const key = "PLANETS";
  return { letters: rng.shuffle([...key]), key, answers: wordsFor(key), sevens: wordsFor(key).filter((w) => w.length === 7) };
}
export function rackFrom(letters) {
  const answers = wordsFor(letters);
  return { letters: letters.slice(), key: answers.find((w) => w.length === 7) || "", answers, sevens: answers.filter((w) => w.length === 7) };
}

// Check a submitted word against the rack and the words already found. → { ok, reason, points }
export function check(word, rack, found) {
  word = String(word || "").toUpperCase();
  if (word.length < 3) return { ok: false, reason: "At least 3 letters" };
  if (!canMake(word, rack)) return { ok: false, reason: "Use rack letters only" };
  if (found.includes(word)) return { ok: false, reason: "Already found" };
  if (!isDashWord(word)) return { ok: false, reason: "Not in the word list" };
  return { ok: true, reason: "", points: scoreWord(word) };
}

// Rank players by score (ties share a place). → [{ i, score, place }]
export function ranking(scores) {
  const order = scores.map((s, i) => ({ i, score: s })).sort((a, b) => b.score - a.score || a.i - b.i);
  let place = 0, last = null;
  order.forEach((o, k) => { if (o.score !== last) { place = k + 1; last = o.score; } o.place = place; });
  return order;
}
