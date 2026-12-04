// FreeArithmetic simulation: Sound blender (ELA phonics). Slide or tap letter tiles into
// beginning / vowel / ending slots, hear each sound, blend the word slowly then quickly, and see
// whether it is a real word or a silly nonsense word. Word families, digraphs, blends, magic e and
// vowel teams. Pure at import time (no DOM) so node tests can import `model`.

/* ---------- shared sim helpers (inlined so each sim stays a single file) ---------- */
const SVGNS = "http://www.w3.org/2000/svg";
function h(tag, attrs, ...kids) {
  const svg = tag.startsWith("svg:");
  const e = svg ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else if (k === "text") e.textContent = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
}
function injectCss(id, css) { if (!document.querySelector(`style[data-sim="${id}"]`)) document.head.append(h("style", { "data-sim": id }, css)); }
function mc(r, q, correct, wrongs, hints, steps, data, extra = {}) {
  const seen = new Set([String(correct)]);
  const opts = [String(correct)];
  for (const w of wrongs) { const s = String(w); if (!seen.has(s) && opts.length < 4) { seen.add(s); opts.push(s); } }
  r.shuffle(opts);
  return { q, a: { kind: "choice", index: opts.indexOf(String(correct)) }, choices: opts, hints, steps, data, keypad: "choice", ...extra };
}

/* ---------- model (pure) ---------- */
const LEVELS = [
  { id: 1, name: "Pre-K & K: short vowel words (CVC)" },
  { id: 2, name: "Grade 1: digraphs, blends & magic e" },
  { id: 3, name: "Grade 2: vowel teams" },
];
// Tiles per slot, with the level at which each first appears.
const ONSETS = [
  ...["", "b", "c", "d", "f", "g", "h", "j", "k", "l", "m", "n", "p", "r", "s", "t", "v", "w", "y", "z"].map((g) => [g, 1]),
  ...["sh", "ch", "th", "wh", "qu", "bl", "cl", "fl", "gl", "pl", "sl", "br", "cr", "dr", "fr", "gr", "pr", "tr", "sc", "sk", "sm", "sn", "sp", "st", "sw", "tw", "str", "scr", "spr", "thr"].map((g) => [g, 2]),
];
const SHORT = ["a", "e", "i", "o", "u"];
const TEAMS = ["ee", "ea", "ai", "ay", "oa", "oo", "ow", "ou", "oi", "oy", "ar", "or", "igh"];
const VOWELS = [...SHORT.map((g) => [g, 1]), ...TEAMS.map((g) => [g, 3])];
const CODAS = [
  ...["", "b", "d", "g", "m", "n", "p", "s", "t", "x"].map((g) => [g, 1]),
  ...["k", "l", "f", "v", "z", "ck", "ff", "ll", "ss", "zz", "sh", "ch", "tch", "th", "ng", "nk", "nd", "nt", "mp", "st", "sk", "sp", "ft", "lt", "lk", "nch"].map((g) => [g, 2]),
];
const E_CODAS = ["b", "d", "f", "g", "k", "l", "m", "n", "p", "s", "t", "v", "z"]; // magic e works after one consonant
const UNITS = ["tch", "sh", "ch", "th", "wh", "ck", "ng", "qu", "ff", "ll", "ss", "zz"];
const DIGRAPHS = ["sh", "ch", "th", "wh", "ck", "ng", "tch"];
// What the sound buttons say (approximate sounds a speech voice can produce).
const SOUND = { b: "buh", c: "kuh", d: "duh", f: "fff", g: "guh", h: "huh", j: "juh", k: "kuh", l: "lll", m: "mmm", n: "nnn", p: "puh", r: "rrr", s: "sss", t: "tuh", v: "vvv", w: "wuh", x: "ks", y: "yuh", z: "zzz",
  qu: "kwuh", sh: "shhh", ch: "chuh", th: "thh", wh: "wuh", tch: "chuh", ck: "kuh", ff: "fff", ll: "lll", ss: "sss", zz: "zzz", ng: "ng", a: "aah", e: "eh", i: "ih", o: "aw", u: "uh",
  ee: "ee", ea: "ee", ai: "ay", ay: "ay", oa: "oh", ow: "oh", oo: "oo", ou: "ow", oi: "oy", oy: "oy", ar: "ar", or: "or", igh: "eye" };
const LONG = { a: "ay", e: "ee", i: "eye", o: "oh", u: "you" };
const KEYWORD = { a: "apple", e: "egg", i: "itch", o: "octopus", u: "up" };

// ~350 common decodable words (original list), grouped loosely by pattern.
const WORDS_TEXT = `
bat cat fat hat mat pat rat sat vat chat flat that brat spat can fan man pan ran tan van plan than scan
cap gap lap map nap tap clap flap snap trap strap chap bag rag tag wag flag drag snag bad dad had mad pad sad glad
ham jam ram yam clam swam slam cab dab jab lab crab grab back pack rack sack tack black snack track stack quack
cash dash mash rash crash flash smash trash band hand land sand stand grand camp damp lamp ramp stamp clamp ant pant plant
mask task fast last past vast bath math path bang hang sang bank tank thank sank wax tax gas at an am
catch match patch
hen men pen ten then when bet get jet let met net pet set vet wet bed fed red led sled shed beg leg peg yes
bell fell sell tell well yell shell smell spell best nest pest rest test vest west chest bend lend mend send spend
bent dent rent sent tent went spent deck neck check belt felt melt fetch sketch bench
big dig fig pig wig twig bin fin pin tin win chin thin grin spin skin twin bit fit hit kit pit sit quit spit
dip hip lip rip sip tip zip chip ship drip flip skip slip trip hid kid lid rid slid grid bill fill hill mill pill will chill drill grill spill still
kick lick pick sick tick brick chick click stick trick thick quick dish fish wish swish dim him rim swim slim trim
pink sink wink think drink king ring sing wing thing swing sting gift lift sift milk silk fix mix six bib rib crib it in
itch pitch ditch stitch pinch inch
hop mop pop top chop shop drop stop flop cot dot got hot lot not pot rot spot shot trot dog fog hog jog log frog
cob job mob rob sob blob dock lock rock sock block clock flock shock pond bond box fox cost lost frost on ox
bug dug hug jug mug rug tug slug plug snug bun fun gun run sun spun but cut hut nut shut cub rub tub club scrub mud bud bus
gum hum drum plum cup pup duck luck truck stuck brush crush rush hush bump jump lump pump stump bunk junk skunk trunk
dust must rust trust crust lunch bunch punch munch up us
bake cake lake make rake take snake shake flake game name same tame cave gave wave save date gate late plate skate
cape tape grape made fade shade blade cane lane mane safe
bike hike like kite bite white time dime lime pine fine line mine nine shine spine ride hide side wide slide five dive hive drive
pipe ripe wipe smile mile tile size
bone cone stone home dome rope hope slope nose rose hose joke poke smoke woke note vote globe robe hole pole mole drove stove
cube tube mule cute flute rude dune tune these
bee see tree free feet meet seed weed need sheep sleep deep keep jeep green queen teeth week cheek peel wheel feel three
sea tea pea eat beat seat heat meat read bead leaf team dream cream clean bean meal seal beach peach teach reach each
rain pain train brain chain mail nail pail tail snail paint wait day hay may pay ray say way play stay tray clay gray spray
boat coat goat road toad soap loaf coach roast foam moon soon spoon zoo too food boot root pool tool cool room broom
snow grow show slow crow glow row blow out shout cloud loud mouth south count found round sound ground
coin oil boil soil join point boy toy joy car star jar far farm barn park dark shark cart card yard
corn fork horn storm sport short born high night light right sight tight bright fight might`;
const WORDS = [...new Set(WORDS_TEXT.trim().split(/\s+/))];
const WORDSET = new Set(WORDS);
// Original nonsense words for "real or not" practice (checked: none is an English word).
const NONSENSE = ["zop", "mib", "vab", "jeb", "fim", "lup", "dut", "nid", "zug", "bem", "vog", "kib", "teb", "nep", "fep", "gox", "lom", "zat", "keb", "mup", "wib", "jav", "rif", "yeb"];
const EMOJI = { cat: "🐱", bat: "🦇", hat: "🎩", rat: "🐀", map: "🗺️", cap: "🧢", van: "🚐", pan: "🍳", man: "👨", bag: "👜", flag: "🚩", crab: "🦀", ham: "🍖", jam: "🍯", yam: "🍠",
  lamp: "💡", hand: "✋", sand: "🏖️", bath: "🛁", ant: "🐜", bank: "🏦", hen: "🐔", pen: "🖊️", ten: "🔟", jet: "✈️", net: "🥅", bed: "🛏️", sled: "🛷", leg: "🦵", bell: "🔔",
  shell: "🐚", nest: "🪺", tent: "⛺", vest: "🦺", pig: "🐷", pin: "📌", ship: "🚢", lip: "👄", kid: "🧒", hill: "⛰️", fish: "🐟", dish: "🍽️", king: "🤴", ring: "💍", wing: "🪽",
  gift: "🎁", milk: "🥛", six: "6️⃣", sock: "🧦", clock: "🕰️", rock: "🪨", frog: "🐸", dog: "🐶", log: "🪵", fox: "🦊", box: "📦", pot: "🍲", mop: "🧹", bug: "🐛", mug: "☕",
  sun: "☀️", drum: "🥁", cup: "🥤", pup: "🐕", duck: "🦆", truck: "🚚", brush: "🪥", skunk: "🦨", bus: "🚌", cake: "🎂", snake: "🐍", grape: "🍇", kite: "🪁", bike: "🚲",
  five: "5️⃣", nine: "9️⃣", lime: "🍋", smile: "😊", bone: "🦴", cone: "🍦", rose: "🌹", nose: "👃", globe: "🌍", home: "🏠", cube: "🧊", flute: "🪈", bee: "🐝", tree: "🌳",
  sheep: "🐑", feet: "🦶", queen: "👸", tea: "🍵", leaf: "🍃", peach: "🍑", rain: "🌧️", train: "🚆", snail: "🐌", boat: "⛵", goat: "🐐", soap: "🧼", moon: "🌙", spoon: "🥄",
  boot: "🥾", snow: "❄️", cloud: "☁️", coin: "🪙", boy: "👦", toy: "🧸", car: "🚗", star: "⭐", corn: "🌽", fork: "🍴", storm: "⛈️", night: "🌃", shark: "🦈", chick: "🐤",
  wheel: "🛞", chain: "⛓️", stone: "🪨", hive: "🐝", ox: "🐂", zip: "🤐", plum: "🫐", mouth: "👄", stove: "🍳", plate: "🍽️", hose: "🚿" };
const FAMILIES = [
  ["at", "a", "t"], ["an", "a", "n"], ["ap", "a", "p"], ["ag", "a", "g"], ["ack", "a", "ck"], ["ash", "a", "sh"], ["en", "e", "n"], ["et", "e", "t"], ["ell", "e", "ll"], ["est", "e", "st"],
  ["ig", "i", "g"], ["in", "i", "n"], ["ip", "i", "p"], ["ill", "i", "ll"], ["ick", "i", "ck"], ["ing", "i", "ng"], ["op", "o", "p"], ["ot", "o", "t"], ["og", "o", "g"], ["ock", "o", "ck"],
  ["ug", "u", "g"], ["un", "u", "n"], ["ump", "u", "mp"], ["ake", "a", "k", true], ["ine", "i", "n", true], ["ide", "i", "d", true], ["ope", "o", "p", true], ["ay", "ay", ""], ["eat", "ea", "t"], ["ight", "igh", "t"],
].map(([id, vowel, coda, e]) => ({ id, vowel, coda, e: !!e, level: TEAMS.includes(vowel) ? 3 : e || coda.length > 1 ? 2 : 1 }));

const levelOf = (list, g) => { const f = list.find((x) => x[0] === g); return f ? f[1] : 99; };
const optionsFor = (list, level) => list.filter((x) => x[1] <= level).map((x) => x[0]);
function segments(g) { // split a tile into sound units: "str" -> s,t,r ; "nch" -> n,ch
  const out = []; let i = 0;
  while (i < g.length) { const u = UNITS.find((x) => g.startsWith(x, i)); if (u) { out.push(u); i += u.length; } else { out.push(g[i]); i++; } }
  return out;
}
function build(p) { return p.onset + p.vowel + p.coda + (p.e ? "e" : ""); }
function eAllowed(p) { return SHORT.includes(p.vowel) && E_CODAS.includes(p.coda); }
const DEC = new Map();
function decompose(word) {
  if (DEC.has(word)) { const d = DEC.get(word); return d && { ...d }; }
  const d = decompose0(word); DEC.set(word, d); return d && { ...d };
}
function decompose0(word) {
  const ons = ONSETS.map((x) => x[0]).sort((a, b) => b.length - a.length);
  const vows = VOWELS.map((x) => x[0]).sort((a, b) => b.length - a.length);
  const cods = new Set(CODAS.map((x) => x[0]));
  for (const o of ons) {
    if (!word.startsWith(o)) continue;
    for (const v of vows) {
      if (!word.startsWith(v, o.length)) continue;
      const rest = word.slice(o.length + v.length);
      if (cods.has(rest)) return { onset: o, vowel: v, coda: rest, e: false };
      if (rest.endsWith("e") && SHORT.includes(v) && E_CODAS.includes(rest.slice(0, -1))) return { onset: o, vowel: v, coda: rest.slice(0, -1), e: true };
    }
  }
  return null;
}
function levelNeeded(p) { return Math.max(levelOf(ONSETS, p.onset), levelOf(VOWELS, p.vowel), levelOf(CODAS, p.coda), p.e ? 2 : 1); }
function kind(p) {
  if (TEAMS.includes(p.vowel)) return ["ar", "or"].includes(p.vowel) ? "r-controlled vowel" : "vowel team";
  if (p.e) return "magic e (CVCe)";
  const on = segments(p.onset).length, co = segments(p.coda).length + (p.coda === "x" ? 1 : 0);
  return (on === 0 ? "" : "C".repeat(on)) + "V" + "C".repeat(co);
}
function sounds(p) { // spoken sound units in order
  const v = p.e ? LONG[p.vowel] : SOUND[p.vowel];
  return [...segments(p.onset).map((s) => SOUND[s]), v, ...segments(p.coda).map((s) => SOUND[s])];
}
function blendText(p) { return sounds(p).join("... ") + "... " + build(p) + "!"; }
const hasDigraph = (p) => [...segments(p.onset), ...segments(p.coda)].some((s) => DIGRAPHS.includes(s));
const familyOf = (p) => FAMILIES.find((f) => f.vowel === p.vowel && f.coda === p.coda && f.e === !!p.e) || null;

export const model = {
  LEVELS, ONSETS, VOWELS, CODAS, TEAMS, FAMILIES, WORDS, NONSENSE, EMOJI, SOUND,
  optionsFor, segments, build, decompose, kind, sounds, blendText, hasDigraph, familyOf, eAllowed, levelNeeded,
  isReal: (w) => WORDSET.has(String(w).toLowerCase()),
  emojiFor: (w) => EMOJI[w] || null,
  tileSound: (slot, g, e) => (slot === "vowel" ? (e && LONG[g] ? `${LONG[g]}, the long ${g}` : SHORT.includes(g) ? `${SOUND[g]}, as in ${KEYWORD[g]}` : `${SOUND[g]}, spelled ${g.split("").join(" ")}`) : g ? segments(g).map((s) => SOUND[s]).join(" ") : ""),
  familyWords: (fam) => WORDS.filter((w) => { const d = decompose(w); return d && d.vowel === fam.vowel && d.coda === fam.coda && d.e === fam.e; }),
  initialState: () => ({ level: 1, onset: "c", vowel: "a", coda: "t", e: false, family: null, found: [], blends: 0 }),
  setPart(S, slot, g) { const T = { ...S, [slot]: g }; if (!eAllowed(T)) T.e = false; return T; },
  toggleE(S) { return eAllowed(S) && S.level >= 2 ? { ...S, e: !S.e } : S; },
  setLevel(S, level) {
    const T = { ...S, level };
    if (levelOf(ONSETS, T.onset) > level) T.onset = "c";
    if (levelOf(VOWELS, T.vowel) > level) T.vowel = "a";
    if (levelOf(CODAS, T.coda) > level) T.coda = "t";
    if (level < 2) T.e = false;
    if (T.family && FAMILIES.find((f) => f.id === T.family).level > level) T.family = null;
    return T;
  },
  setFamily(S, id) {
    if (!id) return { ...S, family: null };
    const f = FAMILIES.find((x) => x.id === id);
    return { ...S, family: id, vowel: f.vowel, coda: f.coda, e: f.e, level: Math.max(S.level, f.level) };
  },
  // Press "Blend": count it and remember the word if it is real.
  blend(S) { const w = build(S); const found = WORDSET.has(w) && !S.found.includes(w) ? [...S.found, w] : S.found.slice(); return { ...S, found, blends: S.blends + 1 }; },
  snapshot(S) {
    const w = build(S);
    const fam = {};
    for (const x of S.found) { const f = familyOf(decompose(x)); if (f) fam[f.id] = (fam[f.id] || 0) + 1; }
    const kinds = S.found.map((x) => kind(decompose(x)));
    return { level: S.level, word: w, parts: { onset: S.onset, vowel: S.vowel, coda: S.coda, e: !!S.e }, real: WORDSET.has(w), kind: kind(S), sounds: sounds(S).length,
      emoji: EMOJI[w] || null, family: S.family, found: S.found.slice(), foundCount: S.found.length, blends: S.blends,
      foundCVC: kinds.filter((k) => k === "CVC").length, familyBest: Math.max(0, ...Object.values(fam)),
      foundDigraph: S.found.filter((x) => hasDigraph(decompose(x))).length,
      magicPair: S.found.some((x) => x.endsWith("e") && S.found.includes(x.slice(0, -1)) && decompose(x).e),
      foundTeam: kinds.filter((k) => k === "vowel team" || k === "r-controlled vowel").length };
  },
};

/* ---------- view ---------- */
const ID = "phonics-blender";
const SLOTS = [["onset", "Beginning"], ["vowel", "Vowel"], ["coda", "Ending"]];
const SLOT_COL = { onset: "#2563eb", vowel: "#dc2626", coda: "#16a34a" };
const CSS = `
.sim-${ID}-wrap{display:grid;gap:14px;color:var(--text)}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.sim-${ID}-row label{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.sim-${ID}-sel{min-height:48px;max-width:100%;background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:10px;padding:0 10px;font:inherit}
.sim-${ID}-btn{appearance:none;border:1px solid var(--line);background:var(--panel-2);color:var(--text);border-radius:999px;padding:10px 18px;font:inherit;font-size:1.05em;min-height:52px;cursor:pointer}
.sim-${ID}-btn.primary{background:var(--accent);color:var(--accent-text,#fff);border-color:var(--accent);font-weight:700}
.sim-${ID}-btn[aria-pressed=true]{background:var(--accent);color:var(--accent-text,#fff)}
.sim-${ID}-btn:disabled{opacity:.45;cursor:default}
.sim-${ID}-wrap :focus-visible{outline:4px solid var(--accent);outline-offset:3px}
.sim-${ID}-slots{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.sim-${ID}-slot{display:grid;gap:6px;justify-items:center;background:var(--panel-2);border:2px solid var(--line);border-radius:16px;padding:10px;border-top:8px solid var(--c)}
.sim-${ID}-slot.active{border-color:var(--c)}
.sim-${ID}-slot h4{margin:0;font-size:.95em;color:var(--muted)}
.sim-${ID}-big{appearance:none;min-width:110px;min-height:96px;font:800 3em system-ui,sans-serif;border-radius:14px;border:2px solid var(--line);background:var(--panel);color:var(--text);cursor:pointer;touch-action:pan-y;padding:0 12px}
.sim-${ID}-big.on{transform:scale(1.08);border-color:var(--c);box-shadow:0 0 0 4px var(--c)}
.sim-${ID}-nav{display:flex;gap:6px}
.sim-${ID}-nav button{min-width:52px}
.sim-${ID}-pal{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:8px;background:var(--panel-2);border-radius:14px;padding:10px}
.sim-${ID}-pal button{appearance:none;min-height:60px;font:700 1.5em system-ui,sans-serif;border-radius:12px;border:2px solid var(--line);background:var(--panel);color:var(--text);cursor:pointer}
.sim-${ID}-pal button[aria-pressed=true]{border-color:var(--c);box-shadow:inset 0 -6px 0 var(--c)}
.sim-${ID}-word{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:center;background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:12px;text-align:center}
.sim-${ID}-word .w{font:800 3.2em system-ui,sans-serif;letter-spacing:.06em}
.sim-${ID}-word .pic{font-size:3.4em;line-height:1}
.sim-${ID}-badge{font-weight:700;padding:6px 12px;border-radius:999px;border:2px solid currentColor}
.sim-${ID}-badge.real{color:#16a34a}.sim-${ID}-badge.fake{color:#d97706}
.sim-${ID}-found{display:flex;flex-wrap:wrap;gap:6px}
.sim-${ID}-found span{background:var(--panel-2);border:1px solid var(--line);border-radius:999px;padding:4px 10px}
.sim-${ID}-note{font-size:.9em;color:var(--muted);margin:0}
.sim-${ID}-vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (prefers-reduced-motion: no-preference){.sim-${ID}-big{transition:transform .15s,box-shadow .15s}}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let S = model.initialState();
  let active = "onset";
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
  const say = (t) => { try { if (t && ctx.say) ctx.say(t, "en-US"); } catch (e) { /* speech is optional */ } };
  const live = h("div", { class: `sim-${ID}-vh`, "aria-live": "polite", role: "status" });
  const announce = (t) => { live.textContent = ""; live.textContent = t; };
  const changed = (msg) => { render(); if (msg) announce(msg); try { ctx.onChange && ctx.onChange(); } catch (e) { /* host */ } };
  const listFor = (slot) => optionsFor(slot === "onset" ? ONSETS : slot === "vowel" ? VOWELS : CODAS, S.level);
  const locked = (slot) => !!S.family && slot !== "onset";
  const show = (g) => (g === "" ? "–" : g);

  const levelSel = h("select", { class: `sim-${ID}-sel`, id: `sim-${ID}-lv`, onchange: (e) => { S = model.setLevel(S, +e.target.value); changed("Level: " + LEVELS[S.level - 1].name); } },
    ...LEVELS.map((l) => h("option", { value: l.id }, l.name)));
  const famSel = h("select", { class: `sim-${ID}-sel`, id: `sim-${ID}-fam`, onchange: (e) => { S = model.setFamily(S, e.target.value || null); levelSel.value = S.level; active = "onset"; changed(S.family ? `Word family -${S.family}. Change the beginning sound.` : "Free build."); } });
  const top = h("div", { class: `sim-${ID}-row` }, h("label", { for: `sim-${ID}-lv` }, "Level"), levelSel, h("label", { for: `sim-${ID}-fam` }, "Word family"), famSel);

  const step = (slot, d) => {
    if (locked(slot)) return;
    const L = listFor(slot), i = Math.max(0, L.indexOf(S[slot]));
    S = model.setPart(S, slot, L[(i + d + L.length) % L.length]);
    changed(`${SLOTS.find((x) => x[0] === slot)[1]}: ${show(S[slot])}. Word: ${model.build(S)}`);
  };
  const slotEls = {};
  const slotBox = h("div", { class: `sim-${ID}-slots` });
  for (const [slot, name] of SLOTS) {
    const big = h("button", { type: "button", class: `sim-${ID}-big`, style: `--c:${SLOT_COL[slot]}`, onclick: () => { active = slot; render(); } });
    let px = null;
    big.addEventListener("pointerdown", (e) => { px = e.clientX; });
    big.addEventListener("pointerup", (e) => { if (px != null && Math.abs(e.clientX - px) > 40) step(slot, e.clientX < px ? 1 : -1); px = null; });
    big.addEventListener("keydown", (e) => { if (["ArrowRight", "ArrowUp", "ArrowLeft", "ArrowDown"].includes(e.key)) { e.preventDefault(); step(slot, e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1); } });
    const prev = h("button", { type: "button", class: `sim-${ID}-btn`, "aria-label": `Previous ${name.toLowerCase()} tile`, onclick: () => step(slot, -1) }, "◀");
    const next = h("button", { type: "button", class: `sim-${ID}-btn`, "aria-label": `Next ${name.toLowerCase()} tile`, onclick: () => step(slot, 1) }, "▶");
    const snd = h("button", { type: "button", class: `sim-${ID}-btn`, onclick: () => say(model.tileSound(slot, S[slot], S.e)) }, "🔊");
    const el = h("div", { class: `sim-${ID}-slot`, style: `--c:${SLOT_COL[slot]}` }, h("h4", {}, name), big, h("div", { class: `sim-${ID}-nav` }, prev, snd, next));
    slotEls[slot] = { el, big, prev, next, snd };
    slotBox.append(el);
  }
  const eBtn = h("button", { type: "button", class: `sim-${ID}-btn`, onclick: () => { S = model.toggleE(S); changed(S.e ? `Magic e added: ${model.build(S)}. The vowel now says its name.` : `Magic e removed: ${model.build(S)}.`); } }, "✨ magic e");
  const pal = h("div", { class: `sim-${ID}-pal`, role: "group" });
  const wordBox = h("div", { class: `sim-${ID}-word`, "aria-live": "off" });
  const blendB = h("button", { type: "button", class: `sim-${ID}-btn primary`, onclick: blendNow }, "🔊 Blend it");
  const rndB = h("button", { type: "button", class: `sim-${ID}-btn`, onclick: () => {
    const pool = WORDS.filter((w) => { const d = model.decompose(w); return d && model.levelNeeded(d) <= S.level && (!S.family || model.familyOf(d)?.id === S.family); });
    const w = pool[Math.floor(Math.random() * pool.length)], d = model.decompose(w);
    S = { ...S, ...d }; changed(`Surprise word: ${w}. Press Blend it to hear it.`);
  } }, "🎲 Surprise word");
  const found = h("div", { class: `sim-${ID}-found`, "aria-label": "Real words you blended" });
  const famInfo = h("p", { class: `sim-${ID}-note` });

  root.append(h("div", { class: `sim-${ID}-wrap` }, top, slotBox, h("div", { class: `sim-${ID}-row` }, eBtn, blendB, rndB), wordBox,
    h("p", { class: `sim-${ID}-note` }, "Tap a big tile to choose it, then tap a letter tile below, or slide the big tile left or right. Keyboard: arrow keys on a big tile change it."),
    pal, famInfo, h("h4", {}, "Real words you blended"), found, live));

  function blendNow() {
    const w = model.build(S), real = model.isReal(w);
    S = model.blend(S);
    say(model.blendText(S));
    if (!ctx.reducedMotion) {
      const order = SLOTS.map((x) => x[0]).filter((sl) => S[sl] !== "");
      order.forEach((sl, k) => { later(() => slotEls[sl].big.classList.add("on"), k * 650); later(() => slotEls[sl].big.classList.remove("on"), k * 650 + 600); });
      later(() => order.forEach((sl) => slotEls[sl].big.classList.add("on")), order.length * 650);
      later(() => order.forEach((sl) => slotEls[sl].big.classList.remove("on")), order.length * 650 + 700);
    }
    changed(`${model.sounds(S).join(", ")}: ${w}. ${real ? "That is a real word!" : "That is a nonsense word: fun to read, but not a real word."}`);
  }

  function render() {
    levelSel.value = S.level;
    famSel.replaceChildren(h("option", { value: "" }, "Free build"), ...FAMILIES.filter((f) => f.level <= S.level).map((f) => h("option", { value: f.id }, "-" + f.id)));
    famSel.value = S.family || "";
    for (const [slot, name] of SLOTS) {
      const E = slotEls[slot], g = S[slot];
      E.big.textContent = show(g);
      E.big.setAttribute("aria-label", `${name} tile: ${g === "" ? "empty" : g}${locked(slot) ? ", fixed by the word family" : ""}. Use arrow keys to change.`);
      E.el.classList.toggle("active", slot === active);
      E.prev.disabled = locked(slot); E.next.disabled = locked(slot);
      E.snd.disabled = g === "";
      E.snd.setAttribute("aria-label", `Hear the ${name.toLowerCase()} sound`);
    }
    eBtn.disabled = S.level < 2 || !model.eAllowed(S) || !!S.family;
    eBtn.setAttribute("aria-pressed", String(!!S.e));
    const L = listFor(active);
    pal.setAttribute("aria-label", `${SLOTS.find((x) => x[0] === active)[1]} tiles`);
    pal.style.setProperty("--c", SLOT_COL[active]);
    pal.replaceChildren(...(locked(active) ? [h("p", { class: `sim-${ID}-note` }, "This part is set by the word family. Choose a beginning sound instead.")] :
      L.map((g) => h("button", { type: "button", "aria-pressed": String(S[active] === g), "aria-label": g === "" ? "no letter" : g,
        onclick: () => { S = model.setPart(S, active, g); changed(`${show(g)}. Word: ${model.build(S)}`); } }, show(g)))));
    const st = model.snapshot(S);
    wordBox.replaceChildren(st.emoji ? h("span", { class: "pic", "aria-hidden": "true" }, st.emoji) : "", h("span", { class: "w" }, st.word),
      h("span", { class: `sim-${ID}-badge ${st.real ? "real" : "fake"}` }, st.real ? "✓ real word" : "★ nonsense word"),
      h("span", { class: `sim-${ID}-note` }, `${st.kind} · ${st.sounds} sounds`));
    wordBox.setAttribute("aria-label", `${st.word}, ${st.real ? "a real word" : "a nonsense word"}, ${st.kind}`);
    found.replaceChildren(...(st.found.length ? st.found.map((w) => h("span", {}, (EMOJI[w] ? EMOJI[w] + " " : "") + w)) : [h("span", {}, "none yet: build a word and press Blend it")]));
    if (S.family) {
      const fam = FAMILIES.find((f) => f.id === S.family), all = model.familyWords(fam), got = all.filter((w) => st.found.includes(w));
      famInfo.textContent = `The -${fam.id} family has ${all.length} words in this lab. You have blended ${got.length}${got.length ? ": " + got.join(", ") : ""}.`;
    } else famInfo.textContent = "";
  }
  render();
  return {
    destroy() { timers.forEach(clearTimeout); timers.clear(); try { if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* none */ } root.replaceChildren(); },
    state: () => model.snapshot(S),
  };
}

/* ---------- quiz ---------- */
const NEIGH = new Map(); // word -> real words that differ from it in exactly one slot (cached)
function quiz(r) {
  const out = [];
  const D = (w) => model.decompose(w);
  const neighbours = (w) => {
    if (!NEIGH.has(w)) {
      const d = D(w);
      NEIGH.set(w, WORDS.filter((x) => x !== w).filter((x) => { const e = D(x); return ["onset", "vowel", "coda"].filter((k) => e[k] !== d[k]).length === 1 && e.e === d.e; }));
    }
    return NEIGH.get(w).slice();
  };
  // 1. picture word
  {
    const pics = WORDS.filter((w) => EMOJI[w] && neighbours(w).length >= 3);
    const w = r.pick(pics);
    out.push(mc(r, `[[img:${EMOJI[w]}]]\n\nWhich word names this picture?`, w, r.shuffle(neighbours(w)),
      ["Say the name of the picture slowly and listen to the first sound.", `It starts with the sound of "${D(w).onset || D(w).vowel}".`],
      [`${model.sounds(D(w)).join(" – ")} makes **${w}**.`], { word: w }));
  }
  // 2. blend the sounds
  {
    const w = r.pick(WORDS.filter((x) => { const d = D(x); return !TEAMS.includes(d.vowel) && neighbours(x).length >= 3; }));
    const segs = [...model.segments(D(w).onset), D(w).vowel, ...model.segments(D(w).coda)];
    out.push(mc(r, `Blend these sounds together: **${segs.join(" – ")}**${D(w).e ? " (with a magic e at the end)" : ""}. Which word do they make?`, w, r.shuffle(neighbours(w)),
      ["Say each sound, then say them faster and faster until they join.", "Check every part: beginning, vowel and ending."],
      [`${segs.join(" + ")}${D(w).e ? " + e" : ""} = **${w}**.`], { word: w }));
  }
  // 3. magic e
  {
    const pairs = WORDS.filter((w) => !w.endsWith("e") && WORDS.includes(w + "e") && D(w + "e").e);
    const w = r.pick(pairs), d = D(w);
    const wrong = [w, w + "s", w + "ee"];
    out.push(mc(r, `Add a magic **e** to the end of **${w}**. What new word do you get?`, w + "e", wrong,
      ["The magic e is silent, but it makes the vowel say its name.", `The ${d.vowel} in ${w} becomes a long ${d.vowel}.`],
      [`${w} + e = **${w}e**; the vowel changes from the short sound to the long sound "${LONG[d.vowel]}".`], { word: w }));
  }
  // 4. real or nonsense
  {
    const real = r.pick(WORDS.filter((w) => !TEAMS.includes(D(w).vowel)));
    const fakes = r.sample(NONSENSE, 3);
    out.push(mc(r, "Which one is a **real word**? (The others are nonsense words.)", real, fakes,
      ["Blend each word, then ask yourself: does it mean something?", "Nonsense words can be read, but they do not name a thing or an action."],
      [`**${real}** is a real word.`], { real, fakes }));
  }
  // 5. word family
  {
    const fams = FAMILIES.filter((f) => model.familyWords(f).length >= 3);
    const fam = r.pick(fams), w = r.pick(model.familyWords(fam));
    const wrong = r.shuffle(fams.filter((f) => f.id !== fam.id && f.id.slice(-1) !== fam.id.slice(-1)).map((f) => r.pick(model.familyWords(f))));
    out.push(mc(r, `Which word belongs to the **-${fam.id}** word family?`, w, wrong,
      ["Words in a family share the same ending part and rhyme.", `Look for a word that ends in -${fam.id}${fam.e ? " (with the magic e)" : ""}.`],
      [`**${w}** ends in -${fam.id}, so it rhymes with the other -${fam.id} words.`], { family: fam.id, word: w }));
  }
  return out;
}

export default {
  id: ID, title: "Sound blender", area: "ela", category: "phonics",
  grades: ["prek", "k", "1", "2"], icon: "🔤",
  desc: "Slide letter tiles into a word, hear every sound, blend it slow then fast, and find out if it is a real word or a silly one.",
  topics: ["phonics", "blending sounds", "letter sounds", "cvc words", "short vowels", "long vowels", "magic e", "silent e", "digraphs", "consonant blends", "vowel teams", "word families", "rhyming words", "nonsense words", "decoding"],
  lesson: `# Letters make sounds
Every word is made of **sounds**. Letters (and some letter pairs) stand for those sounds. When we read, we say each sound and then push the sounds together: that is called **blending**. *c – a – t* blends to **cat**.

# Three parts
Most short words have a **beginning** sound, a **vowel** sound in the middle and an **ending** sound. The vowels are a, e, i, o and u. In short words like *cat*, *pen*, *pig*, *dog* and *bug* they make their short sounds.

**Digraphs** are two letters that make one new sound: *sh* in ship, *ch* in chin, *th* in thin, *ck* in duck, *ng* in ring. **Blends** are two or three letters where you can still hear each sound: *fl* in flag, *st* in stop, *nd* in hand.

A **magic e** at the end is silent, but it makes the vowel say its own name: *kit* becomes *kite*, *hop* becomes *hope*. **Vowel teams** are two vowels that work together: *ee* in tree, *ai* in rain, *oa* in boat.

# Word families and silly words
Words that share an ending, like *cat, hat, flat*, belong to a **word family** and rhyme. You can also blend **nonsense words** like *zop* or *mib*: reading them is great practice, even though they are not real words.

# What to try
Choose tiles for each part, press **Blend it** to hear the sounds slowly and then quickly, and watch the badge: real word or nonsense word? Pick a word family and change only the first sound.`,
  mount,
  challenges: [
    { text: "Build and blend a **real three-sound word** like *cat* or *dog*.", check: (s) => s.foundCVC >= 1, hint: "Pick a beginning, a short vowel and an ending, then press Blend it. The badge says ✓ real word." },
    { text: "Blend **3 real words from one word family**.", check: (s) => s.familyBest >= 3, hint: "Choose a word family such as -at, then change only the beginning tile: bat, cat, hat..." },
    { text: "Blend a real word with a **digraph** (sh, ch, th, wh, ck or ng).", check: (s) => s.foundDigraph >= 1, hint: "Switch to the Grade 1 level. Try sh + i + p, or d + u + ck." },
    { text: "Use the **magic e**: blend a word, then add e and blend the new word (like kit → kite).", check: (s) => s.magicPair, hint: "Grade 1 level: blend *hop*, press ✨ magic e, and blend *hope*." },
    { text: "Blend a real word with a **vowel team** (ee, ai, oa, ar...).", check: (s) => s.foundTeam >= 1, hint: "Grade 2 level: t + r + ee makes tree; r + ai + n makes rain." },
    { text: "Blend **10 different real words**.", check: (s) => s.foundCount >= 10, hint: "Try the Surprise word button for ideas, or work through a word family." },
  ],
  quiz,
};
