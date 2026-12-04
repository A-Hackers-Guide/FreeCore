// Common Thread — logic: categories, puzzle generator and guess checking. Pure (no DOM).
import { CATEGORIES } from "./thread-cats.js";
import { WORDS as INK_WORDS } from "./inkwell.js";

export { CATEGORIES };
export const LIVES = 4;

// Known words (for "backwards" / "add S" style checks).
export const KNOWN = new Set([...INK_WORDS, ...CATEGORIES.flatMap((c) => c.words), "WARTS", "REWARD", "DEVIL", "REPAID", "DESSERTS", "LAGER", "SWEEP", "STAR", "SHOP", "STOOL", "SNOW", "SLICE"]);

const has = (w, parts) => parts.some((p) => w.includes(p));
const starts = (w, parts) => parts.some((p) => w.startsWith(p));
const sorted = (w) => w.split("").sort().join("");
const rev = (w) => w.split("").reverse().join("");
const BODY = ["ARM", "LEG", "HAND", "FOOT", "KNEE", "NOSE", "EAR", "CHIN", "SHIN", "EYE", "CALF", "HIP", "TOE", "LIP", "LASH", "BROW", "HEAD", "BACK", "CHEST", "HAIR", "NECK", "HEEL", "PALM", "THUMB", "SKIN", "JAW", "RIB", "LID", "GUM"];

// Wordplay links get a rule so words from the other three groups can be screened
// against them, not just against the written member list.
export const RULES = {
  "Hidden animals": (w) => has(w, ["CAT", "BEAR", "COW", "PIG", "RAT", "BAT", "RAM", "APE", "CARP", "EEL", "ANT", "HEN", "DOG", "OWL", "EMU", "ELK", "YAK", "GNU", "HOG", "FOX", "EWE", "DOE", "BEE", "LION", "MOLE", "MOTH", "WASP", "TOAD", "HARE", "SEAL", "CRAB", "CLAM", "DEER", "GOAT", "LAMB", "MULE", "COD", "ASP", "BOAR", "STAG", "MARE", "SOW", "CUB", "KID", "PUP"]),
  "Start with a body part": (w) => starts(w, BODY),
  "Hidden colours": (w) => has(w, ["RED", "TAN", "GREY", "BLUE", "PINK", "GOLD", "TEAL", "NAVY", "LIME", "ROSE", "JADE", "AMBER", "CYAN", "PLUM"]),
  "Hidden numbers": (w) => has(w, ["ONE", "TWO", "SIX", "TEN", "NINE", "EIGHT", "FOUR", "FIVE", "SEVEN"]),
  "Anagrams of STOP": (w) => sorted(w) === sorted("STOP"),
  "Anagrams of LISTEN": (w) => sorted(w) === sorted("LISTEN"),
  "Anagrams of SPARE": (w) => sorted(w) === sorted("SPARE"),
  "Anagrams of STALE": (w) => sorted(w) === sorted("STALE"),
  "Palindromes": (w) => w.length > 2 && w === rev(w),
  "Backwards, another word": (w) => w !== rev(w) && KNOWN.has(rev(w)),
  "Start with a vehicle": (w) => starts(w, ["CAR", "BUS", "VAN", "TRAM", "CAB", "TAXI", "TRAIN", "BIKE", "TRUCK", "SHIP", "BOAT", "JET", "SUB"]),
  "Add S in front": (w) => KNOWN.has("S" + w),
  "Silent K": (w) => w.startsWith("KN"),
  "Three letters in alphabet order": (w) => { for (let i = 0; i + 2 < w.length; i++) if (w.charCodeAt(i + 1) === w.charCodeAt(i) + 1 && w.charCodeAt(i + 2) === w.charCodeAt(i) + 2) return true; return false; },
  "Typed on the top letter row": (w) => /^[QWERTYUIOP]+$/.test(w),
};

// Does word w belong to category c (written member or rule)?
export function fits(w, c) {
  if (c.words.includes(w)) return true;
  const r = RULES[c.name];
  return !!(r && r(w));
}

// Validate a puzzle: 16 unique words, each fitting only its own group among the four.
export function validate(groups) {
  const all = groups.flatMap((g) => g.words);
  if (all.length !== 16 || new Set(all).size !== 16) return false;
  for (const g of groups) for (const w of g.words) {
    const cat = CATEGORIES[g.id];
    if (!fits(w, cat)) return false;
    for (const o of groups) if (o !== g && fits(w, CATEGORIES[o.id])) return false;
  }
  return true;
}

// Build a puzzle: one link per tier 1..4, four words each.
export function generate(rng) {
  const byTier = [1, 2, 3, 4].map((t) => CATEGORIES.filter((c) => c.tier === t));
  for (let attempt = 0; attempt < 500; attempt++) {
    const cats = byTier.map((list) => rng.pick(list));
    const used = new Set();
    const groups = [];
    let ok = true;
    for (const c of cats) {
      const pool = c.words.filter((w) => !used.has(w) && cats.every((o) => o === c || !fits(w, o)));
      if (pool.length < 4) { ok = false; break; }
      const words = rng.shuffle(pool.slice()).slice(0, 4);
      words.forEach((w) => used.add(w));
      groups.push({ id: c.id, name: c.name, tier: c.tier, words });
    }
    if (!ok || !validate(groups)) continue;
    const tiles = rng.shuffle(groups.flatMap((g) => g.words));
    return { groups, tiles };
  }
  throw new Error("thread: no puzzle");
}

// Evaluate a guess of four words. → { kind: "correct", group } | { kind: "one" } | { kind: "wrong" } | { kind: "repeat" }
export function evaluate(groups, guess, history = []) {
  const key = guess.slice().sort().join(",");
  if (history.includes(key)) return { kind: "repeat", key };
  let best = 0, group = null;
  for (const g of groups) {
    const n = guess.filter((w) => g.words.includes(w)).length;
    if (n > best) { best = n; group = g; }
  }
  if (best === 4) return { kind: "correct", group, key };
  return { kind: best === 3 ? "one" : "wrong", key };
}

// Text squares for sharing: one row per guess, digits = tier of each word.
export function shareRows(groups, guesses) {
  const tierOf = (w) => groups.find((g) => g.words.includes(w))?.tier ?? 0;
  return guesses.map((gs) => gs.map(tierOf).join("")).join(" ");
}
