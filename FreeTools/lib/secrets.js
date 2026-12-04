// Passwords, passphrases, strength estimates and UUIDs, using the platform's
// cryptographically secure random numbers (crypto.getRandomValues).

const C = globalThis.crypto;
// Unbiased random integer in [0, n).
export function randInt(n) {
  if (n <= 0) return 0;
  n = Math.floor(n);
  if (!(n >= 1 && n <= 0x100000000)) throw new RangeError("randInt needs a whole number from 1 to 2^32."); // NaN or huge: would loop forever
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  for (;;) { C.getRandomValues(buf); if (buf[0] < limit) return buf[0] % n; }
}
export const randFloat = () => { const b = new Uint32Array(2); C.getRandomValues(b); return (b[0] * 2 ** 21 + (b[1] >>> 11)) / 2 ** 53; };
export function shuffle(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

export const SETS = { lower: "abcdefghijklmnopqrstuvwxyz", upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ", digits: "0123456789", symbols: "!@#$%^&*()-_=+[]{};:,.?/~" };
const AMBIGUOUS = /[Il1O0o|`'"]/g;
export function password({ length = 16, lower = true, upper = true, digits = true, symbols = true, avoidAmbiguous = false, custom = "" } = {}) {
  const sets = [lower && SETS.lower, upper && SETS.upper, digits && SETS.digits, symbols && SETS.symbols, custom].filter(Boolean)
    .map((s) => (avoidAmbiguous ? s.replace(AMBIGUOUS, "") : s)).filter(Boolean);
  if (!sets.length) throw new Error("Pick at least one kind of character");
  const all = [...new Set(sets.join(""))].join("");
  // One from each chosen set, the rest from all, then shuffle.
  const chars = sets.slice(0, length).map((s) => s[randInt(s.length)]);
  while (chars.length < length) chars.push(all[randInt(all.length)]);
  return { value: shuffle(chars).join(""), entropy: length * Math.log2(all.length) };
}
export function passphrase({ words = 5, sep = "-", capitalize = true, number = true } = {}) {
  const w = Array.from({ length: words }, () => WORDS[randInt(WORDS.length)]).map((x) => (capitalize ? x[0].toUpperCase() + x.slice(1) : x));
  if (number) w[randInt(w.length)] += randInt(10);
  return { value: w.join(sep), entropy: words * Math.log2(WORDS.length) + (number ? Math.log2(10 * words) : 0) };
}
export function pin(length = 6) { return { value: Array.from({ length }, () => randInt(10)).join(""), entropy: length * Math.log2(10) }; }

// Rough strength estimate of a password someone typed (pool size × length,
// with penalties for common patterns). Returns bits, a 0-4 score and a crack-time guess.
const COMMON = ["password", "123456", "qwerty", "letmein", "welcome", "admin", "iloveyou", "monkey", "dragon", "football", "baseball", "abc123", "111111", "sunshine", "princess", "master", "login", "passw0rd", "shadow", "superman", "trustno1", "qwertyuiop", "starwars", "whatever", "hello"];
export function strength(pw) {
  if (!pw) return { bits: 0, score: 0, label: "Empty", crack: "instantly", tips: [] };
  let pool = 0;
  if (/[a-z]/.test(pw)) pool += 26;
  if (/[A-Z]/.test(pw)) pool += 26;
  if (/\d/.test(pw)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(pw)) pool += 33;
  if (/[^\x00-\x7f]/.test(pw)) pool += 100;
  let len = [...pw].length;
  const tips = [];
  // Repeats and sequences count less.
  const reduced = pw.replace(/(.)\1{2,}/g, "$1$1").replace(/(?:0123|1234|2345|3456|4567|5678|6789|abcd|bcde|cdef|qwer|wert|asdf|sdfg|zxcv)/gi, "ab");
  if (reduced.length < pw.length) { len -= (pw.length - reduced.length) * 0.75; tips.push("Avoid repeated characters and keyboard runs."); }
  let bits = len * Math.log2(Math.max(pool, 1));
  const low = pw.toLowerCase().replace(/[@4]/g, "a").replace(/3/g, "e").replace(/[1!]/g, "i").replace(/0/g, "o").replace(/\$|5/g, "s");
  if (COMMON.some((c) => low.includes(c))) { bits = Math.min(bits, 12); tips.push("It contains a very common password."); }
  if (/^\d+$/.test(pw)) tips.push("Numbers only are easy to guess.");
  if (pw.length < 12) tips.push("Use at least 12 characters, or a passphrase of 4+ random words.");
  if (pool < 60 && pw.length >= 8) tips.push("Mix in capitals, digits or symbols, or make it longer.");
  bits = Math.max(0, bits);
  const score = bits < 28 ? 0 : bits < 36 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4;
  return { bits, score, label: ["Very weak", "Weak", "Fair", "Strong", "Very strong"][score], crack: crackTime(bits), tips };
}
// Offline attack at 10 billion guesses per second, average case (half the space).
export function crackTime(bits) {
  const s = Math.pow(2, bits) / 2 / 1e10;
  if (s < 1) return "instantly";
  const units = [[60, "seconds"], [60, "minutes"], [24, "hours"], [365.25, "days"], [100, "years"], [10, "centuries"]];
  let v = s;
  for (const [n, name] of units) { if (v < n) return `${Math.round(v)} ${name}`; v /= n; }
  return v > 1e6 ? "longer than the age of the universe" : `${Math.round(v)} millennia`;
}

export function uuid4() {
  const b = new Uint8Array(16);
  C.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  return fmtUUID(b);
}
// Time-ordered UUID v7 (sorts by creation time; good for database keys).
export function uuid7(now = Date.now()) {
  const b = new Uint8Array(16);
  C.getRandomValues(b);
  let t = now;
  for (let i = 5; i >= 0; i--) { b[i] = t % 256; t = Math.floor(t / 256); }
  b[6] = (b[6] & 0x0f) | 0x70; b[8] = (b[8] & 0x3f) | 0x80;
  return fmtUUID(b);
}
const fmtUUID = (b) => { const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join(""); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
export function nanoid(size = 21) { const a = "useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict"; return Array.from({ length: size }, () => a[randInt(64)]).join(""); }

// Short, common, easy-to-type English words for passphrases.
export const WORDS = [...new Set(`able acid acre aged also anchor angle ankle apple april apron arch arena army arrow atlas atom aunt autumn avid awake axis
baby bacon badge bagel baker balm bamboo banana band bank barn basil basin beach beam bean bear beef bell belt bench berry bike bird bison blade blank blaze blend
blimp blue blush board boat body bolt bone bonus book boot bowl brain brave bread brick bride brook broom brush bubble bucket buddy bulb bunny burst bush
cabin cable cactus cake calm camel camp canal candy canoe canyon cape card cargo carpet carrot cart castle cedar cello chalk charm cheek chef cherry chess chief
chili chip chord cider cinema circle city civic clam clap clay cliff climb clock cloud clover coach coast cobra cocoa coin comet coral corn couch cousin cover
cow crab crane crate crisp crow crown cube cupid curve cycle daisy dance dawn deer delta denim desk dial diary dice diner dingo disco dish diver dock dolphin
dome donut door dove dragon drama dream drum duck dune dust eagle earth easel echo eclipse edge eel elbow elder elk ember empty energy engine equal error
essay ethic event exit fable fairy falcon fame fancy farm feast fern ferry fever fiber field fig film finch fire fjord flag flame flute foam focus fog folk
forest fork fossil fox frame frog frost fruit fudge fuel gala galaxy game garden garlic gecko gem ghost giant ginger glade glass globe glove goat gold golf
goose grape grass gravy green grid grill guava guest guide guitar gull habit hammer harbor harp hat hawk hazel heart hedge helmet herb hero heron hill hippo
honey hook horse hotel house humble hut icicle igloo index ink iris iron island ivory jacket jade jaguar jam jazz jelly jewel jockey juice jumbo jungle kayak
kettle key kite kiwi knee knot koala lab ladder lake lamb lamp lantern laser lava lawn leaf lemon lens level lilac lily lime linen lion llama lobby lobster
lodge logic lotus lucky lunar lunch lyric magic magnet mango maple marble market mask meadow medal melon mint mirror mist mocha model molar monk moose moss
motel motor mouse movie mud muffin mural music nacho napkin nature navy nectar nest night noble noodle north notch novel nurse nutmeg oak oasis ocean olive
omega onion opal opera orbit orchid otter oven owl oyster paddle panda paper parade park parrot pasta peach peanut pearl pebble pecan pedal penguin pepper
piano pickle pigeon pilot pine pixel pizza planet plum poem polar pond pony poppy porch potato prism pulse pumpkin puppy quail quartz queen quest quiet quilt
rabbit radar radio raft rain ranch raven razor reef relay rhino ribbon rice ridge river roast robin robot rocket rose ruby rugby ruler saddle safari sage
salad salmon salt sand satin sauce scarf school scout seal seed shark sheep shell shield ship shore silk silver siren skate sketch ski sky sled slope smile
snail snake snow soap sofa solar sonic soup spark spice spider spoon spring spruce squid stage star steam stone storm straw stream studio sugar summer sun
swan sweater swing syrup table taco tango tea teapot tent thunder tiger timber toast token tomato topaz torch tower toy track train tree trout truck tulip
tuna tunnel turtle tuxedo twig umbrella unicorn urban valley vapor velvet venue violet violin visor vivid voice volcano voyage waffle wagon walnut walrus
water wave whale wheat whisk willow window wizard wolf wombat wood world yacht yarn yeti yoga yogurt zebra zero zinc zone`.split(/\s+/))];
