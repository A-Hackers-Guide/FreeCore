// FreeArithmetic: Science part 1: life science, human body, Earth science, space science, ecology & environment.
// Generator prefix "sl.", skill ids "sl-". Categories: life, body, earth, space, environment.
// Pure ES module, no DOM. See engine/contract.js (sections 2-5 and 7) for the formats used here.
// All facts and wording are original. Exports: GENERATORS, SKILLS, VISUALS (+ BANKS, SPECS, QA, SEQ, CHAINS for tests).
import { fmt, roundTo, commas, gcd } from "../../engine/num.js";

/* =============================================================== helpers */

const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const L = (level, arr) => arr[Math.max(0, Math.min(arr.length - 1, (level | 0) - 1))];
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const an = (w) => (/^[aeiou]/i.test(String(w)) ? "an" : "a");
const aw = (w) => `${an(w)} ${w}`;
const list = (arr, last = "and") => (arr.length <= 1 ? arr.join("") : arr.slice(0, -1).join(", ") + ` ${last} ` + arr[arr.length - 1]);
const uniq = (arr) => [...new Set(arr)];
const arr = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
const has = (row, prop, v) => arr(row[prop]).includes(v);
const num = (value, extra = {}) => ({ kind: "num", value, ...extra });
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const img = (e) => (e ? `[[img:${e}]]\n\n` : "");
const big = (n) => commas(n);

// Number of options for a multiple-choice question at a level (easy = Pre-K..1).
const nOpts = (level, easy) => (easy ? L(level, [2, 3, 3, 4, 4]) : L(level, [3, 3, 4, 4, 5]));

// Build a multiple-choice problem from string labels. Labels must be unique (duplicates are dropped).
function mc(r, correct, wrongs, n) {
  const seen = new Set([correct]);
  const pool = [];
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = [correct, ...r.shuffle(pool).slice(0, Math.max(1, n - 1))];
  r.shuffle(opts);
  return { choices: opts, index: opts.indexOf(correct) };
}
function choiceProblem(r, { q, correct, wrongs, n = 4, hints = [], steps = [], data = {}, visual, eliminate = true }) {
  const { choices, index } = mc(r, correct, wrongs, n);
  const h = hints.slice();
  if (eliminate && choices.length > 2) h.push(`It is **not** ${choices.find((c) => c !== correct)}.`);
  const p = { q, a: { kind: "choice", index }, choices, hints: h, steps, data: { ...data, choices }, keypad: "choice" };
  if (visual) p.visual = visual;
  return p;
}

/* =============================================================== fact tables (ORIGINAL) */

const GROUP_INFO = {
  mammal: ["mammals", "have hair or fur, breathe air with lungs and feed their babies milk"],
  bird: ["birds", "have feathers, a beak and wings, and lay hard-shelled eggs"],
  reptile: ["reptiles", "have dry, scaly skin, breathe with lungs and mostly lay leathery eggs on land"],
  amphibian: ["amphibians", "have smooth, moist skin and usually begin life in water before living on land"],
  fish: ["fish", "live in water, breathe with gills and swim with fins"],
  insect: ["insects", "have six legs, three body parts and a hard outer skeleton"],
  arachnid: ["arachnids", "have eight legs and two main body parts"],
  mollusk: ["mollusks", "have soft bodies, often protected by a shell"],
  crustacean: ["crustaceans", "have a hard outer shell, jointed legs and two pairs of feelers"],
  worm: ["segmented worms", "have long, soft bodies made of ring-like segments and no legs"],
  cnidarian: ["cnidarians", "have soft, jelly-like bodies and stinging tentacles"],
};
const VERTS = new Set(["mammal", "bird", "reptile", "amphibian", "fish"]);
const COVER = { mammal: "fur", bird: "feathers", reptile: "scales", fish: "scales", amphibian: "moist skin" };
const HAB = {
  ocean: ["the ocean", "salty water that covers most of Earth"],
  desert: ["the desert", "a very dry place that gets little rain"],
  polar: ["icy polar lands", "the freezing Arctic or Antarctic, with lots of snow and ice"],
  rainforest: ["the rainforest", "a warm, very wet forest with tall trees"],
  grassland: ["grasslands", "wide, open land covered with grass and only a few trees"],
  forest: ["forests", "land covered with many trees, often with cold winters"],
  freshwater: ["fresh water", "rivers, lakes and ponds that are not salty"],
};
const DIET = { herbivore: "only plants", carnivore: "other animals", omnivore: "both plants and animals" };

// name, emoji, group, diet, habitat (array or null), food, level of difficulty (1 easy .. 3 tricky), cover override
const O = (name, e, group, diet, hab, food, lv = 1, cover) => ({ name, e, group, diet, hab: hab ? arr(hab) : null, food, lv, cover });
const ORGANISMS = [
  O("cat", "🐈", "mammal", "carnivore", null, "mice, birds and meat"),
  O("dog", "🐕", "mammal", null, null, null),
  O("cow", "🐄", "mammal", "herbivore", null, "grass and hay"),
  O("horse", "🐎", "mammal", "herbivore", null, "grass, hay and oats"),
  O("sheep", "🐑", "mammal", "herbivore", null, "grass"),
  O("goat", "🐐", "mammal", "herbivore", null, "grass, leaves and shrubs"),
  O("pig", "🐖", "mammal", "omnivore", null, "grain, vegetables, insects and scraps", 1, null),
  O("rabbit", "🐇", "mammal", "herbivore", null, "grass, clover and vegetables"),
  O("lion", "🦁", "mammal", "carnivore", "grassland", "zebras, antelope and other animals"),
  O("zebra", "🦓", "mammal", "herbivore", "grassland", "grass"),
  O("giraffe", "🦒", "mammal", "herbivore", "grassland", "leaves from tall trees"),
  O("elephant", "🐘", "mammal", "herbivore", ["grassland", "forest"], "grass, leaves, bark and fruit", 1, null),
  O("cheetah", "🐆", "mammal", "carnivore", "grassland", "gazelles and other fast animals", 2),
  O("bison", "🦬", "mammal", "herbivore", "grassland", "grass", 2),
  O("kangaroo", "🦘", "mammal", "herbivore", ["grassland", "desert"], "grass and shrubs", 2),
  O("polar bear", "🐻‍❄️", "mammal", "carnivore", "polar", "seals"),
  O("arctic fox", "🦊", "mammal", "omnivore", "polar", "lemmings, birds, eggs and berries", 2),
  O("fennec fox", "🦊", "mammal", null, "desert", null, 3),
  O("red fox", "🦊", "mammal", "omnivore", ["forest", "grassland"], "mice, rabbits, insects and berries", 2),
  O("brown bear", "🐻", "mammal", "omnivore", "forest", "berries, roots, fish and small animals"),
  O("raccoon", "🦝", "mammal", "omnivore", "forest", "fruit, nuts, insects, frogs and eggs", 2),
  O("deer", "🦌", "mammal", "herbivore", ["forest", "grassland"], "leaves, twigs and acorns"),
  O("squirrel", "🐿️", "mammal", null, "forest", null),
  O("koala", "🐨", "mammal", "herbivore", "forest", "eucalyptus leaves", 2),
  O("camel", "🐫", "mammal", "herbivore", "desert", "dry grasses, thorny plants and leaves"),
  O("monkey", "🐒", "mammal", null, "rainforest", null),
  O("gorilla", "🦍", "mammal", null, "rainforest", null, 2),
  O("orangutan", "🦧", "mammal", null, "rainforest", null, 2),
  O("sloth", "🦥", "mammal", null, "rainforest", null, 2),
  O("jaguar", "🐆", "mammal", "carnivore", "rainforest", "deer, fish, turtles and capybaras", 3),
  O("beaver", "🦫", "mammal", "herbivore", "freshwater", "bark, twigs and water plants", 2),
  O("hippo", "🦛", "mammal", null, "freshwater", null, 2, null),
  O("river otter", "🦦", "mammal", "carnivore", "freshwater", "fish, crayfish and frogs", 3),
  O("whale", "🐋", "mammal", null, "ocean", null, 3, null),
  O("dolphin", "🐬", "mammal", "carnivore", "ocean", "fish and squid", 3, null),
  O("seal", "🦭", "mammal", "carnivore", ["ocean", "polar"], "fish, squid and shellfish", 2),
  O("walrus", null, "mammal", "carnivore", ["polar", "ocean"], "clams and other shellfish", 3, null),
  O("bat", "🦇", "mammal", null, null, null, 3),
  O("eagle", "🦅", "bird", "carnivore", null, "fish, rabbits and other small animals"),
  O("owl", "🦉", "bird", "carnivore", "forest", "mice, voles and insects"),
  O("snowy owl", "🦉", "bird", "carnivore", "polar", "lemmings and other small animals", 2),
  O("penguin", "🐧", "bird", "carnivore", ["polar", "ocean"], "fish, krill and squid", 3),
  O("parrot", "🦜", "bird", null, "rainforest", null),
  O("toucan", null, "bird", null, "rainforest", null, 2),
  O("duck", "🦆", "bird", "omnivore", "freshwater", "water plants, seeds, insects and snails"),
  O("chicken", "🐔", "bird", "omnivore", null, "seeds, grain, worms and insects"),
  O("turkey", "🦃", "bird", "omnivore", null, "seeds, nuts, berries and insects", 2),
  O("robin", "🐦", "bird", "omnivore", null, "worms, insects and berries", 2),
  O("peacock", "🦚", "bird", "omnivore", null, "seeds, insects and small reptiles", 2),
  O("snake", "🐍", "reptile", "carnivore", null, "mice, eggs and frogs"),
  O("rattlesnake", "🐍", "reptile", "carnivore", ["desert", "grassland"], "mice, rats and lizards", 2),
  O("alligator", "🐊", "reptile", "carnivore", "freshwater", "fish, turtles and birds"),
  O("turtle", "🐢", "reptile", null, null, null, 1, ["shell", "scales"]),
  O("sea turtle", "🐢", "reptile", null, "ocean", null, 2, ["shell", "scales"]),
  O("desert tortoise", "🐢", "reptile", "herbivore", "desert", "grasses, flowers and cactus", 2, ["shell", "scales"]),
  O("iguana", "🦎", "reptile", "herbivore", "rainforest", "leaves, flowers and fruit", 2),
  O("Gila monster", "🦎", "reptile", "carnivore", "desert", "eggs and small animals", 3),
  O("frog", "🐸", "amphibian", "carnivore", ["freshwater", "rainforest"], "insects and worms"),
  O("toad", "🐸", "amphibian", "carnivore", null, "insects, slugs and worms", 2, null),
  O("salamander", null, "amphibian", "carnivore", null, "insects, worms and slugs", 3),
  O("axolotl", null, "amphibian", "carnivore", "freshwater", "worms, insect larvae and small fish", 3),
  O("shark", "🦈", "fish", "carnivore", "ocean", "fish, seals and squid", 2),
  O("goldfish", "🐟", "fish", "omnivore", "freshwater", "water plants, insects and fish flakes"),
  O("clownfish", "🐠", "fish", "omnivore", "ocean", "algae and tiny floating animals", 2),
  O("salmon", "🐟", "fish", "carnivore", ["ocean", "freshwater"], "insects, shrimp and smaller fish", 2),
  O("tuna", "🐟", "fish", "carnivore", "ocean", "smaller fish and squid", 2),
  O("trout", "🐟", "fish", "carnivore", "freshwater", "insects and small fish", 2),
  O("pufferfish", "🐡", "fish", null, "ocean", null, 2, null),
  O("seahorse", null, "fish", "carnivore", "ocean", "tiny shrimp", 3, null),
  O("bee", "🐝", "insect", "herbivore", null, "nectar and pollen from flowers"),
  O("ant", "🐜", "insect", null, null, null),
  O("butterfly", "🦋", "insect", "herbivore", null, "nectar from flowers"),
  O("ladybug", "🐞", "insect", "carnivore", null, "aphids and other tiny insects", 2),
  O("grasshopper", "🦗", "insect", "herbivore", null, "grass and leaves"),
  O("mosquito", "🦟", "insect", null, null, null, 2),
  O("beetle", "🪲", "insect", null, null, null, 2),
  O("fly", "🪰", "insect", null, null, null, 2),
  O("spider", "🕷️", "arachnid", "carnivore", null, "insects caught in its web", 2),
  O("scorpion", "🦂", "arachnid", "carnivore", null, "insects and spiders", 2),
  O("tick", null, "arachnid", null, null, null, 3),
  O("snail", "🐌", "mollusk", "herbivore", null, "leaves and other plants", 2),
  O("octopus", "🐙", "mollusk", "carnivore", "ocean", "crabs, clams and fish", 2),
  O("squid", "🦑", "mollusk", "carnivore", "ocean", "fish and shrimp", 3),
  O("clam", null, "mollusk", null, "ocean", null, 3),
  O("crab", "🦀", "crustacean", "omnivore", "ocean", "algae, worms and dead animals", 2),
  O("lobster", "🦞", "crustacean", null, "ocean", null, 2),
  O("shrimp", "🦐", "crustacean", null, null, null, 3),
  O("earthworm", "🪱", "worm", null, null, null, 2),
  O("jellyfish", "🪼", "cnidarian", "carnivore", "ocean", "tiny fish and floating animals", 3),
  O("coral", null, "cnidarian", null, "ocean", null, 3),
];
for (const o of ORGANISMS) {
  o.backbone = VERTS.has(o.group) ? "vertebrate" : "invertebrate";
  if (o.cover === undefined) o.cover = COVER[o.group] || null;
}

const LIVING = [
  ["tree", "🌳", 1], ["flower", "🌸", 1], ["dog", "🐕", 1], ["fish", "🐟", 1], ["bird", "🐦", 1], ["baby", "👶", 1],
  ["frog", "🐸", 1], ["butterfly", "🦋", 1], ["cactus", "🌵", 2], ["mushroom", "🍄", 2], ["sunflower", "🌻", 1], ["ladybug", "🐞", 1],
  ["seedling", "🌱", 2], ["horse", "🐎", 1], ["snail", "🐌", 2], ["bee", "🐝", 1],
  ["seed", "🫘", 3, "A seed is living: it is a tiny baby plant resting inside a coat until it gets water and warmth, then it sprouts and grows."],
  ["rock", "🪨", 1], ["car", "🚗", 1], ["ball", "⚽", 1], ["chair", "🪑", 1], ["teddy bear", "🧸", 1], ["book", "📖", 1],
  ["shoe", "👟", 1], ["pencil", "✏️", 1], ["kite", "🪁", 1], ["house", "🏠", 1], ["spoon", "🥄", 1], ["water", "💧", 2],
  ["robot", "🤖", 2, "A robot can move and even talk, but it is non-living: it does not grow, eat, breathe or have babies."],
  ["cloud", "☁️", 3, "A cloud can grow and move, but it is non-living: it is just tiny drops of water gathering together, not a body that eats, grows or reproduces."],
  ["fire", "🔥", 3, "Fire can spread and uses up air, but it is non-living: it is not made of cells, does not grow from food and cannot make babies."],
  ["sun", "☀️", 2, "The Sun gives off light and heat, but it is non-living: it is a huge ball of hot gas, not something that eats, grows or reproduces."],
].map(([name, e, lv, why], i) => ({ name, e, lv, why, alive: i < 17 ? "living" : "non-living" }));

const BABIES = [
  ["dog", "puppy", "🐶"], ["cat", "kitten", "🐱"], ["cow", "calf", "🐮"], ["horse", "foal", "🐴"], ["sheep", "lamb", "🐑"],
  ["hen", "chick", "🐔"], ["duck", "duckling", "🦆"], ["frog", "tadpole", "🐸"], ["butterfly", "caterpillar", "🦋"],
  ["kangaroo", "joey", "🦘"], ["bear", "cub", "🐻"], ["lion", "cub", "🦁"], ["goat", "kid", "🐐"], ["pig", "piglet", "🐷"],
  ["deer", "fawn", "🦌"], ["swan", "cygnet", "🦢"], ["owl", "owlet", "🦉"], ["goose", "gosling", null], ["eagle", "eaglet", "🦅"],
].map(([adult, baby, e], i) => ({ adult, baby, e, lv: i < 9 ? 1 : 2 }));

const SENSES = [
  ["check the color of a traffic light", "sight", "eyes", "🚦"], ["read a sign", "sight", "eyes", "🪧"],
  ["tell that a banana is ripe by its yellow peel", "sight", "eyes", "🍌"], ["spot a rainbow in the sky", "sight", "eyes", "🌈"],
  ["know that the doorbell rang", "hearing", "ears", "🔔"], ["follow the beat of a song", "hearing", "ears", "🎵"],
  ["know a drum is playing in another room", "hearing", "ears", "🥁"], ["notice a dog barking outside", "hearing", "ears", "🐕"],
  ["tell that toast is burning when you are in another room", "smell", "nose", "🍞"], ["notice the scent of roses", "smell", "nose", "🌹"],
  ["know the trash needs taking out because of its stink", "smell", "nose", "🗑️"],
  ["notice that a lemon is sour", "taste", "tongue", "🍋"], ["tell that soup is too salty", "taste", "tongue", "🍲"],
  ["know that candy is sweet", "taste", "tongue", "🍬"],
  ["find out that a kitten's fur is soft", "touch", "skin", "🐱"], ["find out that ice is cold", "touch", "skin", "🧊"],
  ["find a rough rock in a bag without looking", "touch", "skin", "🪨"], ["check if bath water is too hot", "touch", "skin", "🛁"],
].map(([act, sense, organ, e]) => ({ act, sense, organ, e }));

const PLANT_PARTS = [
  { part: "roots", job: "take in water and nutrients from the soil and hold the plant in place", e: "🌱" },
  { part: "stem", job: "holds the plant up and carries water and food between roots and leaves", e: "🌿" },
  { part: "leaves", job: "use sunlight, air and water to make food for the plant", e: "🍃" },
  { part: "flower", job: "is where seeds are made", e: "🌸" },
  { part: "seeds", job: "can grow into new plants", e: "🌰" },
  { part: "fruit", job: "surrounds and protects the seeds", e: "🍎", lv: 2 },
  { part: "petals", job: "attract bees and other pollinators with bright colors", e: "🌺", lv: 3 },
].map((x) => ({ lv: 1, ...x }));

const SYS_INFO = {
  circulatory: "The circulatory system moves blood, carrying oxygen and nutrients to every cell.",
  respiratory: "The respiratory system brings oxygen into the body and removes carbon dioxide.",
  digestive: "The digestive system breaks food into nutrients the body can absorb.",
  nervous: "The nervous system senses the world and sends fast electrical messages that control the body.",
  skeletal: "The skeletal system supports the body, protects organs and makes blood cells inside bones.",
  muscular: "The muscular system makes movement possible by contracting (shortening) muscles.",
  integumentary: "The integumentary system (skin, hair, nails) is the body's protective outer covering.",
  urinary: "The urinary (excretory) system filters wastes out of the blood and removes them as urine.",
  endocrine: "The endocrine system uses glands that release hormones, chemical messengers carried by the blood.",
  immune: "The immune (lymphatic) system finds and destroys germs that cause disease.",
};
const ORGANS = [
  ["heart", "circulatory", "pumps blood around the body", "❤️", 1], ["lungs", "respiratory", "take in oxygen and get rid of carbon dioxide", "🫁", 1],
  ["brain", "nervous", "controls the body and lets you think and remember", "🧠", 1], ["stomach", "digestive", "churns food and mixes it with acid", null, 1],
  ["bones", "skeletal", "hold the body up and protect soft organs", "🦴", 1], ["muscles", "muscular", "pull on bones so you can move", "💪", 1],
  ["skin", "integumentary", "covers the body and keeps germs out", "✋", 1],
  ["small intestine", "digestive", "absorbs nutrients from digested food into the blood", null, 2],
  ["large intestine", "digestive", "absorbs water from leftover food", null, 2], ["esophagus", "digestive", "carries swallowed food to the stomach", null, 2],
  ["liver", "digestive", "makes bile, which helps digest fats", null, 2], ["kidneys", "urinary", "filter wastes out of the blood to make urine", null, 2],
  ["bladder", "urinary", "stores urine until it leaves the body", null, 2], ["trachea", "respiratory", "carries air from the throat toward the lungs", null, 2],
  ["spinal cord", "nervous", "carries messages between the brain and the rest of the body", null, 2],
  ["nerves", "nervous", "carry signals to and from the brain and spinal cord", null, 2], ["arteries", "circulatory", "carry blood away from the heart", null, 2],
  ["veins", "circulatory", "carry blood back to the heart", null, 2], ["thyroid gland", "endocrine", "releases hormones that set how fast the body uses energy", null, 3],
  ["pituitary gland", "endocrine", "releases hormones that control growth and other glands", null, 3],
  ["spleen", "immune", "filters the blood and helps fight infections", null, 3], ["lymph nodes", "immune", "trap germs and hold white blood cells", null, 3],
  ["nails", "integumentary", "protect the tips of fingers and toes", "💅", 2],
].map(([organ, system, job, e, lv]) => ({ organ, system, job, e, lv }));

// part, job, in plant cells, in animal cells, in prokaryotes (null = not asked), difficulty
const CELL_PARTS = [
  ["cell membrane", "controls what enters and leaves the cell", true, true, true, 1],
  ["nucleus", "holds the DNA and directs the cell's activities", true, true, false, 1],
  ["cytoplasm", "is the jelly-like fluid that fills the cell and holds the organelles", true, true, true, 1],
  ["mitochondria", "release energy from food through cellular respiration", true, true, false, 1],
  ["chloroplasts", "capture light energy to make sugar by photosynthesis", true, false, false, 1],
  ["cell wall", "is a stiff outer layer that supports and protects the cell", true, false, true, 1],
  ["large central vacuole", "stores water and keeps a plant cell firm", true, false, false, 2],
  ["ribosomes", "build proteins", true, true, true, 2],
  ["rough endoplasmic reticulum", "is a folded membrane studded with ribosomes that makes and moves proteins", true, true, false, 3],
  ["smooth endoplasmic reticulum", "makes lipids and helps break down toxins", true, true, false, 4],
  ["Golgi apparatus", "sorts, packages and ships proteins", true, true, false, 3],
  ["lysosomes", "digest worn-out parts and wastes with enzymes", null, true, false, 3],
  ["nucleolus", "makes the parts of ribosomes inside the nucleus", true, true, false, 4],
  ["centrioles", "help organize the spindle when an animal cell divides", false, true, false, 4],
  ["peroxisomes", "break down fatty acids and toxic hydrogen peroxide", true, true, false, 5],
  ["nucleoid", "is the region where a prokaryote's circular DNA sits, with no membrane around it", false, false, true, 4],
].map(([part, job, plant, animal, prok, lv]) => ({
  part, job, lv,
  where: plant == null ? null : plant && animal ? "both plant and animal cells" : plant ? "plant cells only" : animal ? "animal cells only" : null,
  pk: prok == null ? null : prok && (plant || animal) ? "both prokaryotes and eukaryotes" : prok ? "prokaryotes only" : "eukaryotes only",
}));

const PROCESS = [
  { thing: "carbon dioxide", photo: "input", resp: "output" }, { thing: "water", photo: "input", resp: "output" },
  { thing: "oxygen", photo: "output", resp: "input" }, { thing: "glucose (sugar)", photo: "output", resp: "input" },
  { thing: "light energy", photo: "input", resp: null }, { thing: "ATP (usable energy)", photo: null, resp: "output" },
];

const SYMBIOSIS = [
  ["A bee drinks nectar from a flower and carries its pollen to the next flower.", "mutualism", "the bee gets food and the flower gets pollinated"],
  ["A clownfish hides among a sea anemone's stinging tentacles and chases away fish that eat anemones.", "mutualism", "the clownfish gets shelter and the anemone gets protection"],
  ["Bacteria living in your intestines help digest food and make vitamins, while getting food and a home.", "mutualism", "you and the bacteria both gain"],
  ["Fungi wrap around plant roots, passing water and minerals to the plant in return for sugar.", "mutualism", "both the fungus and the plant gain"],
  ["A small cleaner fish eats parasites off a large fish's skin.", "mutualism", "the cleaner gets a meal and the big fish gets cleaned"],
  ["Bacteria in bumps on bean-plant roots turn nitrogen gas into fertilizer, and the plant feeds them sugar.", "mutualism", "the bacteria and the bean plant both gain"],
  ["A tick sucks blood from a dog.", "parasitism", "the tick gains and the dog is harmed"],
  ["A tapeworm lives in a person's intestine and absorbs their food.", "parasitism", "the tapeworm gains and the person is harmed"],
  ["Fleas live in a cat's fur and feed on its blood.", "parasitism", "the fleas gain and the cat is harmed"],
  ["Mistletoe grows on a tree branch and pulls water and nutrients out of the tree.", "parasitism", "the mistletoe gains and the tree is harmed"],
  ["Barnacles attach to a whale's skin and catch food as the whale swims.", "commensalism", "the barnacles gain and the whale is basically unaffected"],
  ["An orchid grows high on a rainforest tree's branch to reach sunlight, without taking anything from the tree.", "commensalism", "the orchid gains and the tree is unaffected"],
  ["A remora fish rides along under a shark and eats scraps from its meals.", "commensalism", "the remora gains and the shark is unaffected"],
  ["Cattle egrets follow grazing cows and eat the insects the cows stir up.", "commensalism", "the egrets gain and the cows are unaffected"],
  ["A hermit crab moves into an empty snail shell.", "commensalism", "the crab gains a home and the long-gone snail is unaffected"],
  ["A lion chases down and eats a zebra.", "predation", "one animal hunts, kills and eats the other"],
  ["An owl catches a mouse at night.", "predation", "the owl hunts and eats the mouse"],
  ["Two trees grow side by side and both reach for the same sunlight.", "competition", "both need the same limited resource, so each gets less"],
  ["Lions and hyenas both try to eat the same zebra.", "competition", "both want the same limited food"],
  ["Two kinds of birds nest in the same few tree holes.", "competition", "both need the same limited nesting space"],
].map(([s, rel, why], i) => ({ id: i, s, rel, why, lv: i % 5 === 4 ? 2 : 1 }));
const REL_INFO = {
  mutualism: "In **mutualism**, both living things benefit.",
  commensalism: "In **commensalism**, one benefits and the other is neither helped nor harmed.",
  parasitism: "In **parasitism**, one (the parasite) benefits by living on or in the other (the host), which is harmed.",
  predation: "In **predation**, a predator kills and eats its prey.",
  competition: "In **competition**, two living things need the same limited resource.",
};

const ROCKS = [
  ["granite", "igneous", "forms when magma cools slowly deep underground, growing large crystals", null, 1],
  ["basalt", "igneous", "forms when lava cools quickly at the surface, giving tiny crystals", null, 1],
  ["obsidian", "igneous", "is volcanic glass that forms when lava cools so fast no crystals grow", null, 1],
  ["pumice", "igneous", "is frothy lava that cooled full of gas bubbles, so light it can float", null, 2],
  ["sandstone", "sedimentary", "forms when grains of sand are pressed and cemented together", null, 1],
  ["limestone", "sedimentary", "forms from shells and calcite that settle on sea floors and harden", null, 1],
  ["shale", "sedimentary", "forms when layers of mud and clay are squeezed into thin layers", null, 1],
  ["conglomerate", "sedimentary", "forms when rounded pebbles are cemented together with sand", null, 2],
  ["coal", "sedimentary", "forms from buried plant remains pressed over millions of years", null, 2],
  ["rock salt", "sedimentary", "forms when salty water evaporates and leaves salt crystals behind", null, 3],
  ["marble", "metamorphic", "forms when limestone is changed by heat and pressure", "limestone", 1],
  ["slate", "metamorphic", "forms when shale is changed by heat and pressure", "shale", 1],
  ["quartzite", "metamorphic", "forms when sandstone is changed by heat and pressure", "sandstone", 2],
  ["gneiss", "metamorphic", "forms when granite or similar rock is changed by great heat and pressure, giving bands", "granite", 2],
  ["schist", "metamorphic", "forms when rocks such as shale are changed under heat and pressure until shiny, flaky mica grows", null, 3],
].map(([rock, type, how, from, lv]) => ({ rock, type, how, from, lv }));
const ROCK_INFO = {
  igneous: "**Igneous** rock forms when melted rock (magma or lava) cools and hardens.",
  sedimentary: "**Sedimentary** rock forms when bits of rock, sand, mud or shells settle in layers and are pressed and cemented together.",
  metamorphic: "**Metamorphic** rock forms when existing rock is changed by heat and pressure without melting.",
};

const MINERALS = [
  ["talc", 1], ["gypsum", 2], ["calcite", 3], ["fluorite", 4], ["apatite", 5], ["orthoclase feldspar", 6], ["quartz", 7], ["topaz", 8], ["corundum", 9], ["diamond", 10],
].map(([name, h]) => ({ name, h }));
const TOOLS_H = [["your fingernail", 2.5], ["a copper coin", 3.5], ["a steel nail", 5.5], ["a glass plate", 5.5]];

const PLANETS = [
  { name: "Mercury", e: "🪨", type: "rocky", au: 0.39, g: 0.38, period: 0.24, size: 4 },
  { name: "Venus", e: "🟡", type: "rocky", au: 0.72, g: 0.91, period: 0.62, size: 7 },
  { name: "Earth", e: "🌍", type: "rocky", au: 1.0, g: 1.0, period: 1.0, size: 7.3 },
  { name: "Mars", e: "🔴", type: "rocky", au: 1.52, g: 0.38, period: 1.88, size: 5 },
  { name: "Jupiter", e: "🟠", type: "gas giant", au: 5.2, g: 2.53, period: 11.86, size: 22 },
  { name: "Saturn", e: "🪐", type: "gas giant", au: 9.54, g: 1.07, period: 29.46, size: 19 },
  { name: "Uranus", e: "🔵", type: "ice giant", au: 19.2, g: 0.9, period: 84.0, size: 12 },
  { name: "Neptune", e: "🔵", type: "ice giant", au: 30.1, g: 1.14, period: 164.8, size: 11.6 },
];
const PLANET_FACTS = [
  ["is the largest planet", "Jupiter", 1], ["is the smallest planet", "Mercury", 1], ["is closest to the Sun", "Mercury", 1],
  ["is farthest from the Sun", "Neptune", 1], ["is called the Red Planet because of its rusty dust", "Mars", 1],
  ["is the only planet known to have life", "Earth", 1], ["has the brightest, best-known rings", "Saturn", 1],
  ["is the hottest planet, because its thick carbon dioxide air traps heat", "Venus", 2], ["has a giant storm called the Great Red Spot", "Jupiter", 2],
  ["spins tipped over on its side", "Uranus", 2], ["has Olympus Mons, the tallest known volcano in the solar system", "Mars", 2],
  ["has the fastest winds measured on any planet", "Neptune", 3], ["has almost no air, so its days are scorching and its nights freezing", "Mercury", 3],
  ["spins so slowly that one turn takes longer than its whole year", "Venus", 3], ["is the least dense planet: less dense than water", "Saturn", 3],
  ["is the third planet from the Sun", "Earth", 1], ["is the only planet with liquid water oceans on its surface", "Earth", 2],
].map(([fact, planet, lv]) => ({ fact, planet, lv }));
const PLANET_TYPE = {
  rocky: "The four inner planets (Mercury, Venus, Earth, Mars) are small **rocky** planets.",
  "gas giant": "Jupiter and Saturn are **gas giants**, made mostly of hydrogen and helium.",
  "ice giant": "Uranus and Neptune are **ice giants**, with thick layers of water, ammonia and methane ices.",
};

const INSTRUMENTS = [
  ["thermometer", "temperature", "🌡️"], ["rain gauge", "rainfall", "🌧️"], ["anemometer", "wind speed", "💨"],
  ["wind vane", "wind direction", "🧭"], ["barometer", "air pressure", "⏲️"], ["hygrometer", "humidity (water vapor in the air)", "💧"],
].map(([tool, measures, e], i) => ({ tool, measures, e, lv: i < 4 ? 1 : 2 }));

const WX_CLIMATE = [
  ["It is raining in our town right now.", "weather"], ["Tomorrow will be windy with a high of 15 °C.", "weather"],
  ["A thunderstorm rolled through this afternoon.", "weather"], ["It snowed 10 cm last night.", "weather"],
  ["This morning is foggy, but the fog should clear by noon.", "weather"], ["Today's high was 31 °C.", "weather"],
  ["The Sahara gets less than 10 cm of rain in a typical year.", "climate"], ["Summers here are usually hot and dry, and winters mild and wet.", "climate"],
  ["The Amazon rainforest is warm and wet all year round.", "climate"], ["Antarctica is the coldest continent on average.", "climate"],
  ["Over the last 30 years, July has averaged 24 °C in this city.", "climate"], ["This region normally gets a rainy season from June to September.", "climate"],
].map(([s, kind], i) => ({ id: i, s, kind }));

const WEATHERING = [
  ["Water freezes in a crack and splits a rock apart.", "weathering"], ["Tree roots grow into a crack and break a rock.", "weathering"],
  ["Acid rain slowly dissolves a marble statue.", "weathering"], ["Iron in a rock reacts with oxygen and rusts, crumbling the rock.", "weathering"],
  ["A river carries sand and mud downstream.", "erosion"], ["Wind blows loose soil off a dry field.", "erosion"],
  ["A glacier drags boulders across a valley.", "erosion"], ["Ocean waves carry sand away from a beach.", "erosion"],
  ["A landslide moves soil and rocks down a hillside.", "erosion"],
  ["Sand piles up into a dune where the wind slows down.", "deposition"], ["Mud builds up into a delta where a river enters the sea.", "deposition"],
  ["Waves drop sand to build up a new sandbar.", "deposition"], ["A melting glacier leaves behind a pile of rocks.", "deposition"],
].map(([s, kind], i) => ({ id: i, s, kind }));
const WEATHER_INFO = {
  weathering: "**Weathering** breaks rock into smaller pieces right where it is.",
  erosion: "**Erosion** carries broken rock and soil away (by water, wind, ice or gravity).",
  deposition: "**Deposition** drops the carried material in a new place when the water, wind or ice slows down.",
};

const RESOURCES = [
  ["sunlight", "renewable", "☀️"], ["wind", "renewable", "🌬️"], ["flowing water in rivers", "renewable", "🌊"],
  ["heat from inside Earth (geothermal)", "renewable", "♨️"], ["ocean tides", "renewable", "🌊"], ["trees that are replanted", "renewable", "🌳"],
  ["coal", "nonrenewable", "⚫"], ["oil (petroleum)", "nonrenewable", "🛢️"], ["natural gas", "nonrenewable", "🔥"],
  ["uranium for nuclear power", "nonrenewable", "☢️"], ["copper ore", "nonrenewable", "🟤"],
].map(([res, kind, e]) => ({ res, kind, e }));

const MICROBES = [
  ["E. coli, which lives in the gut", "bacteria"], ["the germ that causes strep throat", "bacteria"],
  ["Lactobacillus, which turns milk into yogurt", "bacteria"], ["the germ that causes tuberculosis", "bacteria"],
  ["the influenza (flu) germ", "virus"], ["the germ that causes measles", "virus"], ["the germ that causes chickenpox", "virus"], ["HIV", "virus"],
  ["baker's yeast", "fungus"], ["bread mold", "fungus"], ["the fungus that causes athlete's foot", "fungus"], ["Penicillium mold", "fungus"],
  ["an amoeba", "protist"], ["a paramecium", "protist"], ["a euglena", "protist"], ["the germ that causes malaria", "protist"], ["diatoms", "protist"],
].map(([name, type], i) => ({ id: i, name, type }));
const MICROBE_INFO = {
  bacteria: "**Bacteria** are single-celled prokaryotes: tiny cells with no nucleus. Many are helpful, and some cause disease; antibiotics can kill them.",
  virus: "A **virus** is not a cell at all: it is genetic material in a protein coat that can only copy itself inside a living cell. Antibiotics do not work on viruses.",
  fungus: "**Fungi** (yeasts and molds) have eukaryotic cells with cell walls and absorb food from what they grow on.",
  protist: "**Protists** are mostly single-celled eukaryotes (they have a nucleus) such as amoebas, algae and paramecia.",
};

const NUTRIENTS = [
  ["carbohydrates", "are the body's main source of quick energy"], ["proteins", "build and repair muscles and other tissues"],
  ["fats", "store energy and help the body absorb some vitamins"], ["water", "carries nutrients and helps control body temperature"],
  ["fiber", "keeps food moving through the digestive system"], ["calcium", "builds strong bones and teeth"],
  ["iron", "helps red blood cells carry oxygen"], ["vitamin D", "helps the body absorb calcium"], ["vitamin C", "helps heal wounds and keeps gums healthy"],
].map(([nut, job], i) => ({ nut, job, lv: i < 5 ? 1 : 2 }));

const BIOMOL = [
  { mol: "carbohydrates", monomer: "monosaccharides (simple sugars such as glucose)", job: "provide quick energy and build structures such as plant cell walls", bond: "glycosidic bond" },
  { mol: "lipids", monomer: "glycerol and fatty acids (not a true repeating monomer)", job: "store long-term energy and form cell membranes", bond: "ester bond" },
  { mol: "proteins", monomer: "amino acids", job: "speed up reactions as enzymes, build structures and carry signals", bond: "peptide bond" },
  { mol: "nucleic acids", monomer: "nucleotides", job: "store and pass on genetic information", bond: "phosphodiester bond" },
];
const BIOMOL_EX = [
  ["starch", "carbohydrates"], ["cellulose", "carbohydrates"], ["glucose", "carbohydrates"], ["glycogen", "carbohydrates"],
  ["olive oil (a triglyceride)", "lipids"], ["phospholipids", "lipids"], ["cholesterol", "lipids"], ["beeswax", "lipids"],
  ["amylase (an enzyme)", "proteins"], ["hemoglobin", "proteins"], ["keratin in hair", "proteins"], ["collagen", "proteins"], ["insulin", "proteins"],
  ["DNA", "nucleic acids"], ["RNA", "nucleic acids"],
].map(([thing, mol], i) => ({ id: i, thing, mol }));

const BIOMES = [
  ["Very cold and treeless, with frozen ground called permafrost under the surface.", "tundra"],
  ["Long, snowy winters and forests of cone-bearing evergreen trees such as spruce.", "taiga (boreal forest)"],
  ["Four clear seasons, with trees such as oak and maple that drop their leaves each autumn.", "temperate deciduous forest"],
  ["Hot and rainy all year, with layers of tall trees and more species than any other land biome.", "tropical rainforest"],
  ["Very little rain; plants such as cacti store water and many animals are active at night.", "desert"],
  ["Warm grassland with scattered trees, a wet season and a dry season, and herds of grazing animals.", "savanna"],
  ["Deep, fertile soil and tall grasses with few trees, hot summers and cold winters.", "temperate grassland (prairie)"],
  ["Hot, dry summers and mild, wet winters, with tough-leaved shrubs adapted to wildfire.", "chaparral"],
  ["Ground frozen most of the year; caribou and musk oxen graze on mosses and lichens.", "tundra"],
  ["Moose, lynx and wolves live among dense spruce and fir forests below the Arctic.", "taiga (boreal forest)"],
  ["Zebras, giraffes and lions share open grassland dotted with acacia trees.", "savanna"],
  ["Monkeys, parrots and tree frogs live high in a warm, dripping-wet canopy.", "tropical rainforest"],
].map(([clue, biome], i) => ({ id: i, clue, biome }));

const HORMONES = [
  ["insulin", "pancreas", "lowers blood sugar by helping cells take in glucose"],
  ["glucagon", "pancreas", "raises blood sugar by making the liver release glucose"],
  ["adrenaline (epinephrine)", "adrenal glands", "triggers the fight-or-flight response: faster heart rate and breathing"],
  ["cortisol", "adrenal glands", "helps the body handle long-term stress"],
  ["thyroxine", "thyroid gland", "sets the body's metabolic rate"],
  ["growth hormone", "pituitary gland", "stimulates growth of bones and muscles"],
  ["antidiuretic hormone (ADH)", "pituitary gland", "makes the kidneys save water"],
  ["melatonin", "pineal gland", "helps control the sleep-wake cycle"],
  ["estrogen", "ovaries", "controls female sexual development and the menstrual cycle"],
  ["testosterone", "testes", "controls male sexual development and sperm production"],
].map(([hormone, gland, effect]) => ({ hormone, gland, effect }));

const BOUNDARIES = [
  ["Two plates pull apart and new crust forms in the gap.", "divergent"], ["The Mid-Atlantic Ridge, an underwater mountain chain along a spreading crack.", "divergent"],
  ["The East African Rift, a valley where Africa is slowly splitting.", "divergent"], ["Iceland, an island sitting on a spreading ocean ridge.", "divergent"],
  ["Two plates push together and one may sink beneath the other.", "convergent"], ["The Himalayas, rising as India pushes into Asia.", "convergent"],
  ["The Andes, a volcanic mountain chain where an ocean plate sinks under South America.", "convergent"], ["The Mariana Trench, the deepest place in the ocean, where one plate dives under another.", "convergent"],
  ["Two plates grind past each other sideways.", "transform"], ["The San Andreas Fault in California.", "transform"],
].map(([s, kind], i) => ({ id: i, s, kind }));
const BOUNDARY_INFO = {
  divergent: "At a **divergent** boundary plates move apart; magma rises and makes new crust (ridges and rift valleys).",
  convergent: "At a **convergent** boundary plates collide; this builds mountains, and where one plate sinks (subduction) it makes trenches and volcanoes.",
  transform: "At a **transform** boundary plates slide past each other sideways, causing earthquakes but no new or destroyed crust.",
};

const TRAITS = [
  ["natural eye color", "inherited"], ["natural hair color", "inherited"], ["blood type", "inherited"], ["the shape of a bird's beak", "inherited"],
  ["the color of a dog's fur", "inherited"], ["the number of petals on a lily", "inherited"], ["having dimples", "inherited"],
  ["riding a bicycle", "learned or acquired"], ["speaking French", "learned or acquired"], ["a dog that sits on command", "learned or acquired"],
  ["a scar from a scraped knee", "learned or acquired"], ["short hair after a haircut", "learned or acquired"], ["knowing how to swim", "learned or acquired"],
  ["a suntan", "learned or acquired"],
].map(([trait, kind], i) => ({ id: i, trait, kind }));

const ADAPT = [
  ["a camel's hump", "stores fat that can be used for energy when food is scarce", "🐫"], ["a polar bear's thick fur and fat", "keep it warm in freezing cold", "🐻‍❄️"],
  ["a duck's webbed feet", "help it paddle through water", "🦆"], ["a cactus's sharp spines", "protect it from thirsty animals", "🌵"],
  ["a giraffe's long neck", "lets it reach leaves high in trees", "🦒"], ["an owl's huge eyes", "help it see in dim light at night", "🦉"],
  ["a fish's gills", "take oxygen out of the water", "🐟"], ["an eagle's sharp talons", "grab and hold prey", "🦅"],
  ["a porcupine's quills", "jab predators that try to bite it", null], ["a snowshoe hare's white winter fur", "hide it against the snow", "🐇"],
  ["a bat's echolocation", "find insects in the dark using echoes", "🦇"], ["a cactus's thick, waxy skin", "keeps water from escaping in the dry heat", "🌵"],
  ["a beaver's flat tail", "steers when swimming and slaps the water as a warning", "🦫"], ["a woodpecker's strong, pointed beak", "drills into bark to find insects", null],
].map(([feature, purpose, e], i) => ({ id: i, feature, purpose, e }));

const SPHERES = [
  ["a mountain", "geosphere", "⛰️"], ["sand on a beach", "geosphere", "🏖️"], ["cooled lava rock", "geosphere", "🪨"],
  ["an ocean", "hydrosphere", "🌊"], ["a glacier", "hydrosphere", "🧊"], ["groundwater in an aquifer", "hydrosphere", "💧"], ["a lake", "hydrosphere", "🏞️"],
  ["the wind", "atmosphere", "🌬️"], ["oxygen gas in the air", "atmosphere", "💨"], ["the ozone layer", "atmosphere", "🛡️"],
  ["a tree", "biosphere", "🌳"], ["a whale", "biosphere", "🐋"], ["bacteria in the soil", "biosphere", "🦠"], ["a person", "biosphere", "🧍"],
].map(([thing, sphere, e]) => ({ thing, sphere, e }));
const SPHERE_INFO = {
  geosphere: "The **geosphere** is Earth's solid rock, soil, sand and inner layers.",
  hydrosphere: "The **hydrosphere** is all of Earth's water: oceans, rivers, lakes, ice and groundwater.",
  atmosphere: "The **atmosphere** is the layer of gases (air) around Earth.",
  biosphere: "The **biosphere** is every living thing on Earth.",
};

const MECHANISMS = [
  ["In a field of beetles, birds spot and eat the green ones more easily than the brown ones, so brown beetles become more common.", "natural selection"],
  ["Bacteria exposed to an antibiotic mostly die, but a few resistant ones survive and multiply.", "natural selection"],
  ["During a long drought, finches with larger, stronger beaks crack the remaining tough seeds and leave more offspring.", "natural selection"],
  ["A flood randomly kills most of a small population of snails, and the survivors happen to be mostly striped.", "genetic drift"],
  ["A few birds blown to a remote island start a new population that, by chance, lacks a gene variant common on the mainland.", "genetic drift"],
  ["Pollen from one wildflower population is carried by wind to another population and brings in new alleles.", "gene flow"],
  ["Wolves from one pack join another pack and breed there, mixing the two gene pools.", "gene flow"],
  ["A copying error in DNA produces a brand-new allele that no ancestor had.", "mutation"],
  ["Farmers keep seeds only from the sweetest corn plants each year, and the crop becomes sweeter.", "artificial selection"],
  ["Dog breeders choose which dogs mate to produce smaller and smaller pups.", "artificial selection"],
].map(([s, mech], i) => ({ id: i, s, mech }));
const MECH_INFO = {
  "natural selection": "**Natural selection**: individuals with traits better suited to the environment survive and reproduce more, so those traits become more common.",
  "genetic drift": "**Genetic drift**: allele frequencies change by random chance, which matters most in small populations.",
  "gene flow": "**Gene flow**: alleles move between populations when individuals or their gametes (like pollen) migrate.",
  mutation: "**Mutation**: a change in DNA creates a new allele, the original source of all genetic variation.",
  "artificial selection": "**Artificial selection**: people choose which organisms breed, based on traits they want.",
};

const KINGDOMS = [
  ["a sponge", "Animalia"], ["a jellyfish", "Animalia"], ["coral", "Animalia"], ["a sea star", "Animalia"], ["a mushroom", "Fungi"],
  ["baker's yeast", "Fungi"], ["bread mold", "Fungi"], ["moss", "Plantae"], ["a fern", "Plantae"], ["an oak tree", "Plantae"],
  ["an amoeba", "Protista"], ["a paramecium", "Protista"], ["giant kelp (a brown alga)", "Protista"], ["E. coli", "Eubacteria"],
  ["Streptococcus", "Eubacteria"], ["a microbe living in a boiling hot spring that has unusual membrane lipids", "Archaebacteria"],
  ["a methane-producing microbe in a cow's gut that is not a bacterium", "Archaebacteria"],
].map(([org, kingdom], i) => ({ id: i, org, kingdom, domain: kingdom === "Eubacteria" ? "Bacteria" : kingdom === "Archaebacteria" ? "Archaea" : "Eukarya" }));

const FEEDBACKS = [
  ["Warming melts bright sea ice, exposing dark ocean that absorbs more sunlight, causing more warming.", "positive"],
  ["Warmer air holds more water vapor, a greenhouse gas, which traps more heat.", "positive"],
  ["Thawing permafrost releases methane, which warms the planet further.", "positive"],
  ["Hotter, drier forests burn more often, releasing carbon dioxide that adds to warming.", "positive"],
  ["A warmer Earth gives off more heat to space, which slows the warming.", "negative"],
  ["More carbon dioxide helps some plants grow faster, and they pull more carbon dioxide out of the air.", "negative"],
  ["Over very long times, warmer, wetter weather speeds up rock weathering, which removes carbon dioxide from the air.", "negative"],
].map(([s, kind], i) => ({ id: i, s, kind }));

const CHANGES = [
  ["an earthquake shaking the ground", "fast", "💥"], ["a volcano erupting", "fast", "🌋"], ["a landslide", "fast", "⛰️"], ["a flash flood", "fast", "🌊"],
  ["a tsunami wave hitting a coast", "fast", "🌊"], ["a river carving a deep canyon", "slow", "🏞️"], ["a glacier carving a valley", "slow", "🧊"],
  ["wind slowly shaping a rock arch", "slow", "🪨"], ["mountains being pushed up", "slow", "🏔️"], ["a statue wearing away in the rain", "slow", "🗿"],
].map(([event, speed, e]) => ({ event, speed, e }));

const NEURON = [
  ["dendrites", "receive signals from other neurons"], ["cell body", "contains the nucleus and keeps the neuron alive"],
  ["axon", "carries the electrical signal away from the cell body"], ["myelin sheath", "insulates the axon so signals travel faster"],
  ["axon terminals", "release neurotransmitters onto the next cell"], ["synapse", "is the tiny gap where a signal passes from one neuron to the next"],
].map(([part, job]) => ({ part, job }));

const STAGES = [
  ["glycolysis", "cytoplasm", "cellular respiration"], ["pyruvate oxidation", "mitochondrial matrix", "cellular respiration"],
  ["Krebs (citric acid) cycle", "mitochondrial matrix", "cellular respiration"], ["electron transport chain", "inner mitochondrial membrane", "cellular respiration"],
  ["light-dependent reactions", "thylakoid membranes of the chloroplast", "photosynthesis"], ["Calvin cycle", "stroma of the chloroplast", "photosynthesis"],
].map(([stage, where, proc]) => ({ stage, where, proc }));

const CLOUDS = [
  ["cumulus", "puffy, white heaps like cotton balls, usually in fair weather"], ["stratus", "flat, gray sheets that cover the sky, often bringing drizzle"],
  ["cirrus", "thin, wispy streaks very high up, made of ice crystals"], ["cumulonimbus", "towering clouds that bring thunderstorms, lightning and heavy rain"],
].map(([cloud, look]) => ({ cloud, look }));

const IMPACTS = [
  ["planting trees along a riverbank", "helps"], ["protecting a wetland from being drained", "helps"], ["using reusable shopping bags", "helps"],
  ["building bridges so animals can cross busy highways", "helps"], ["picking up litter at a beach", "helps"], ["recycling aluminum cans", "helps"],
  ["dumping motor oil down a storm drain", "harms"], ["cutting down a whole forest without replanting", "harms"], ["catching fish faster than they can reproduce", "harms"],
  ["releasing a pet snake into the wild", "harms"], ["leaving plastic bags on the beach", "harms"], ["spraying pesticides that kill bees", "harms"],
].map(([act, eff], i) => ({ id: i, act, eff }));

export const BANKS = {
  organisms: ORGANISMS, living: LIVING, babies: BABIES, senses: SENSES, plantParts: PLANT_PARTS, organs: ORGANS, cellParts: CELL_PARTS,
  process: PROCESS, symbiosis: SYMBIOSIS, rocks: ROCKS, minerals: MINERALS, planets: PLANETS, planetFacts: PLANET_FACTS,
  instruments: INSTRUMENTS, wxClimate: WX_CLIMATE, weathering: WEATHERING, resources: RESOURCES, microbes: MICROBES, nutrients: NUTRIENTS,
  biomol: BIOMOL, biomolEx: BIOMOL_EX, biomes: BIOMES, hormones: HORMONES, boundaries: BOUNDARIES, traits: TRAITS, adapt: ADAPT,
  spheres: SPHERES, mechanisms: MECHANISMS, kingdoms: KINGDOMS, feedbacks: FEEDBACKS, changes: CHANGES, neuron: NEURON, stages: STAGES,
  clouds: CLOUDS, impacts: IMPACTS,
};

/* =============================================================== table specs (one generic generator, many fact tables) */
// Each spec: table, key, prop, q: {which(row), pick(v), multi(v), tf(row, v), type(row)}, vl(v) value label, rl(row) row label,
// why(row) full explanation, vinfo(v) what the category means, hint, lesson, optional filter, visual, typeable/accept.

const grpPl = (g) => GROUP_INFO[g][0];
const orgLabel = (o) => `${o.e ? o.e + " " : ""}${o.name}`;
const habList = (o) => list(o.hab.map((h) => HAB[h][0]), "or");
const BIOMOL_LESSON = "# Biomolecules\n\nLiving things are built from four classes of large carbon-based molecules.\n\n- **Carbohydrates**: built from simple sugars (monosaccharides) joined by glycosidic bonds. Glucose fuels cells; starch and glycogen store energy; cellulose builds plant cell walls.\n- **Lipids**: fats, oils, phospholipids, waxes and steroids. Triglycerides (glycerol + three fatty acids, joined by ester bonds) store energy; phospholipids form membranes. Lipids are hydrophobic.\n- **Proteins**: chains of amino acids linked by peptide bonds and folded into precise shapes. They act as enzymes, structures (collagen, keratin), transporters (hemoglobin) and signals (insulin).\n- **Nucleic acids**: DNA and RNA, chains of nucleotides joined by phosphodiester bonds, storing and expressing genetic information.\n\nPolymers are built by **dehydration synthesis** (releasing water) and broken down by **hydrolysis** (adding water).";
const HORMONE_LESSON = "# Hormones and glands\n\nThe **endocrine system** uses glands to release **hormones**, chemical messengers that travel in the blood to target cells.\n\n- **Pancreas**: insulin lowers blood glucose; glucagon raises it.\n- **Adrenal glands**: adrenaline for fight-or-flight; cortisol for long-term stress.\n- **Thyroid**: thyroxine sets the metabolic rate.\n- **Pituitary** (the 'master gland'): growth hormone, ADH (water balance) and hormones that control other glands.\n- **Pineal gland**: melatonin for sleep cycles.\n- **Ovaries** and **testes**: estrogen and testosterone.\n\nMost hormone levels are controlled by **negative feedback**, which keeps the body's internal conditions steady (homeostasis).";
const KINGDOM_INFO = {
  Animalia: "Animals are multicellular eukaryotes with no cell walls that eat other organisms.",
  Plantae: "Plants are multicellular eukaryotes with cellulose cell walls that make food by photosynthesis.",
  Fungi: "Fungi are eukaryotes with chitin cell walls that absorb nutrients from their surroundings.",
  Protista: "Protists are eukaryotes that are not plants, animals or fungi: mostly single-celled, plus algae.",
  Eubacteria: "Eubacteria are prokaryotes with cell walls containing peptidoglycan.",
  Archaebacteria: "Archaebacteria are prokaryotes with unusual membrane lipids, often living in extreme environments.",
};
const IMPACT_WHY = [": roots hold the soil and shade the water", ": wetlands filter water and shelter wildlife", ": less plastic ends up as litter",
  ": animals can move between habitats without being hit by cars", ": less plastic reaches the ocean", ": recycling saves ore and energy",
  ": the oil flows to streams and poisons wildlife", ": animals lose their homes and soil washes away", ": fish populations crash",
  ": it may spread as an invasive species", ": animals can swallow or get tangled in plastic", ": bees pollinate many plants and crops"];
const CELL_DRAWN = new Set(["cell membrane", "nucleus", "cytoplasm", "mitochondria", "chloroplasts", "cell wall", "large central vacuole", "ribosomes",
  "rough endoplasmic reticulum", "Golgi apparatus", "lysosomes", "nucleolus", "centrioles"]);
const cellVis = (o) => (CELL_DRAWN.has(o.part) ? { type: "sci-cell", kind: o.where === "animal cells only" || o.part === "lysosomes" ? "animal" : "plant", hi: o.part } : null);
// verb helpers: "store fat" etc. for "helps it ___" phrasing
const base = (v) => v.replace(/^lets it /, "").replace(/^stores /, "store ").replace(/^keeps /, "keep ").replace(/^steers /, "steer ").replace(/^drills /, "drill ");

export const SPECS = {
  living: {
    table: "living", key: "name", prop: "alive",
    q: {
      which: (o) => `Is ${aw(o.name)} living or non-living?`,
      pick: (v) => `Which one is **${v}**?`,
      multi: (v) => `Tap **all** the things that are **${v}**.`,
      tf: (o, v) => `True or false: ${aw(o.name)} is ${v}.`,
    },
    rl: (o) => `${o.e} ${o.name}`,
    why: (o) => o.why || (o.alive === "living"
      ? `${cap(aw(o.name))} is **living**: it grows, needs food (or sunlight), water and air, and can make more of its own kind.`
      : `${cap(aw(o.name))} is **non-living**: it does not grow by itself, eat, breathe or have babies.`),
    vinfo: (v) => (v === "living" ? "Living things grow, need food, water and air, and make more of their own kind." : "Non-living things do not grow, eat, breathe or have babies."),
    hint: "Ask: does it grow? Does it need food and water? Can it make babies or seeds?",
    lesson: "# Living or not living?\n\n**Living things** grow and change. They need food (plants make their own from sunlight), water and air, and they can make more living things like themselves: puppies, chicks or seeds.\n\n**Non-living things** do not do these things. A rock does not eat, a ball does not grow, and a toy car never has baby cars!\n\nCareful with tricky ones: a robot can move and fire can spread, but neither one eats, grows from food or has babies, so they are non-living.",
  },
  babies: {
    table: "babies", key: "adult", prop: "baby", forms: ["which", "pick", "tf"],
    q: {
      which: (o) => `What is a baby **${o.adult}** called?`,
      pick: (v) => `Which animal has a baby called ${aw(v)}?`,
      tf: (o, v) => `True or false: a baby ${o.adult} is called ${aw(v)}.`,
    },
    rl: (o) => `${o.e ? o.e + " " : ""}${o.adult}`,
    why: (o) => `A baby ${o.adult} is called ${aw(o.baby)}${o.adult === "frog" || o.adult === "butterfly" ? ", and it looks very different from its parent until it grows up" : ", and it grows up to look like its parents"}.`,
    hint: "Think about a farm, a zoo or a nature show. What do people call the little ones?",
    lesson: "# Animal babies\n\nMany baby animals have special names. A baby dog is a **puppy**, a baby cat is a **kitten** and a baby cow is a **calf**.\n\nMost babies look like small copies of their parents. Some are different: a baby frog is a **tadpole** that swims with a tail, and a baby butterfly is a crawling **caterpillar**. They change shape as they grow!",
  },
  covers: {
    table: "organisms", key: "name", prop: "cover", filter: (o) => VERTS.has(o.group),
    q: {
      which: (o) => `What covers the body of ${aw(o.name)}?`,
      pick: (v) => `Which animal's body is covered with **${v}**?`,
      multi: (v) => `Tap **all** the animals covered with **${v}**.`,
      tf: (o, v) => `True or false: ${aw(o.name)} is covered with ${v}.`,
    },
    rl: orgLabel,
    why: (o) => `${cap(aw(o.name))} is covered with **${list(arr(o.cover))}**. It is ${aw(o.group)}, and ${grpPl(o.group)} ${GROUP_INFO[o.group][1]}.`,
    vinfo: (v) => ({ fur: "Fur keeps mammals warm.", feathers: "Only birds have feathers.", scales: "Fish and reptiles have scales.", "moist skin": "Frogs and other amphibians have smooth, damp skin.", shell: "Turtles and tortoises carry a hard shell." }[v]),
    hint: "Picture touching the animal (gently!). Would it feel furry, feathery, scaly, slimy-smooth or hard?",
    lesson: "# Animal coverings\n\nAnimals have different outsides that protect them.\n\n- **Fur** or hair: dogs, bears, rabbits (mammals)\n- **Feathers**: every bird, from ducks to eagles\n- **Scales**: fish and reptiles such as snakes\n- **Moist skin**: frogs and other amphibians\n- **Shell**: turtles and tortoises carry one\n\nThe covering helps the animal stay warm, stay dry, swim, fly or stay safe.",
  },
  habitat: {
    table: "organisms", key: "name", prop: "hab",
    q: {
      which: (o) => `Where does ${aw(o.name)} live in the wild?`,
      pick: (v) => `Which animal lives in **${HAB[v][0]}**?`,
      multi: (v) => `Select **all** the animals that live in **${HAB[v][0]}**.`,
      tf: (o, v) => `True or false: ${aw(o.name)} lives in ${HAB[v][0]}.`,
    },
    vl: (v) => HAB[v][0], rl: orgLabel,
    why: (o) => `${cap(aw(o.name))} lives in ${habList(o)}${o.hab.length === 1 ? `: ${HAB[o.hab[0]][1]}` : ""}.`,
    vinfo: (v) => `${cap(HAB[v][0])} means ${HAB[v][1]}.`,
    hint: "A habitat gives an animal food, water, shelter and the right temperature. Which place suits this animal's body?",
    lesson: "# Habitats\n\nA **habitat** is the natural home of a living thing. It gives the animal food, water, shelter and space.\n\nEarth has many habitats: the salty **ocean**, dry **deserts**, icy **polar** lands, warm and wet **rainforests**, open **grasslands**, leafy **forests**, and **fresh water** such as rivers, lakes and ponds.\n\nAnimals have bodies that fit their habitat. A polar bear's thick fur suits the ice; a camel can go days without water in the desert.",
  },
  diet: {
    table: "organisms", key: "name", prop: "diet", typeable: true, accept: (v) => [v + "s"],
    q: {
      which: (o) => `${cap(aw(o.name))} eats ${o.food}. What kind of eater is it?`,
      pick: (v) => `Which animal is ${aw(v)}?`,
      multi: (v) => `Select **all** the ${v}s.`,
      tf: (o, v) => `True or false: ${aw(o.name)} is ${aw(v)}.`,
      type: (o) => `${cap(aw(o.name))} eats ${o.food}. Is it a herbivore, carnivore or omnivore? Type the word.`,
    },
    rl: orgLabel,
    why: (o) => `${cap(aw(o.name))} eats ${o.food}, so it is ${aw(o.diet)}: ${o.diet}s eat ${DIET[o.diet]}.`,
    vinfo: (v) => `${cap(v)}s eat ${DIET[v]}.`,
    hint: "Herbivores eat only plants, carnivores eat animals, and omnivores eat both.",
    lesson: "# Plant eaters and meat eaters\n\nAnimals are sorted by what they eat.\n\n- A **herbivore** eats only plants: grass, leaves, seeds or fruit. Cows and zebras are herbivores.\n- A **carnivore** eats other animals. Lions and sharks are carnivores.\n- An **omnivore** eats both plants and animals. Bears eat berries *and* fish.\n\nTeeth give clues: flat teeth grind plants, while sharp, pointed teeth tear meat.",
  },
  group: {
    table: "organisms", key: "name", prop: "group", typeable: true, accept: (v) => [grpPl(v), v + "s"],
    q: {
      which: (o) => `Which animal group does the **${o.name}** belong to?`,
      pick: (v) => `Which of these animals is ${aw(v)}?`,
      multi: (v) => `Select **all** the ${grpPl(v)}.`,
      tf: (o, v) => `True or false: the ${o.name} is ${aw(v)}.`,
      type: (o) => `The ${o.name} belongs to which animal group? Type the group name.`,
    },
    rl: orgLabel,
    why: (o) => `The ${o.name} is ${aw(o.group)}. ${cap(grpPl(o.group))} ${GROUP_INFO[o.group][1]}.`,
    vinfo: (v) => `${cap(grpPl(v))} ${GROUP_INFO[v][1]}.`,
    hint: "Think about its body covering, how it breathes and how its babies start life.",
    lesson: "# Animal groups\n\nScientists sort animals into groups by shared features.\n\n- **Mammals**: hair or fur, breathe with lungs, babies drink milk (dogs, whales, bats).\n- **Birds**: feathers, beaks, hard-shelled eggs (penguins too!).\n- **Reptiles**: dry scales, lungs, mostly leathery eggs on land (snakes, turtles).\n- **Amphibians**: moist skin, usually start in water then move to land (frogs, salamanders).\n- **Fish**: gills, fins, live in water (sharks are fish).\n\nAnimals **without** a backbone have their own groups: **insects** (6 legs), **arachnids** (8 legs, like spiders), **mollusks** (soft bodies, like snails and octopuses), **crustaceans** (crabs, lobsters), **segmented worms** and **cnidarians** (jellyfish, coral).\n\nLooks can fool you: a whale lives in water but is a mammal, because it breathes air and feeds its calf milk.",
  },
  backbone: {
    table: "organisms", key: "name", prop: "backbone", typeable: true, accept: (v) => [v + "s"],
    q: {
      which: (o) => `Is the **${o.name}** a vertebrate or an invertebrate?`,
      pick: (v) => `Which of these animals is ${aw(v)}?`,
      multi: (v) => `Select **all** the ${v}s.`,
      tf: (o, v) => `True or false: the ${o.name} is ${aw(v)}.`,
      type: (o) => `Does the ${o.name} have a backbone? Type **vertebrate** or **invertebrate**.`,
    },
    rl: orgLabel,
    why: (o) => `The ${o.name} is ${aw(o.group)}, so it is ${aw(o.backbone)}. ${o.backbone === "vertebrate" ? "Mammals, birds, reptiles, amphibians and fish all have a backbone." : `${cap(grpPl(o.group))} have no backbone.`}`,
    vinfo: (v) => (v === "vertebrate" ? "Vertebrates have a backbone: mammals, birds, reptiles, amphibians and fish." : "Invertebrates have no backbone: insects, spiders, snails, worms, crabs, jellyfish and more."),
    hint: "Vertebrates have a backbone (spine). Mammals, birds, reptiles, amphibians and fish are vertebrates.",
    lesson: "# Vertebrates and invertebrates\n\nA **vertebrate** has a backbone, a chain of small bones called vertebrae that protects the spinal cord. Mammals, birds, reptiles, amphibians and fish are vertebrates.\n\nAn **invertebrate** has no backbone. Some have a hard outer skeleton (insects, spiders, crabs), some have shells (snails, clams), and some are soft all over (worms, jellyfish).\n\nAbout 97 out of every 100 kinds of animals are invertebrates!",
  },
  senseOrgan: {
    table: "senses", key: "act", prop: "organ", forms: ["which", "pick", "tf"],
    q: {
      which: (o) => `Which body part helps you **${o.act}**?`,
      pick: (v) => `Which of these do you do with your **${v}**?`,
      tf: (o, v) => `True or false: you use your ${v} to ${o.act}.`,
    },
    vl: (v) => ({ eyes: "👀 eyes", ears: "👂 ears", nose: "👃 nose", tongue: "👅 tongue", skin: "✋ skin" }[v]),
    rl: (o) => o.act,
    why: (o) => `To ${o.act}, you use your **${o.organ}** (your sense of ${o.sense}).`,
    hint: "Eyes see, ears hear, the nose smells, the tongue tastes and skin feels.",
    lesson: "# Our five senses\n\nYour body has five senses that tell you about the world.\n\n- 👀 **Eyes** let you see colors and shapes.\n- 👂 **Ears** let you hear sounds.\n- 👃 Your **nose** lets you smell.\n- 👅 Your **tongue** lets you taste sweet, salty and sour.\n- ✋ Your **skin** lets you feel hot, cold, soft and rough.",
  },
  senseName: {
    table: "senses", key: "act", prop: "sense", typeable: true,
    q: {
      which: (o) => `Which sense do you use to **${o.act}**?`,
      pick: (v) => `Which of these uses your sense of **${v}**?`,
      multi: (v) => `Select **all** the things you do with your sense of **${v}**.`,
      tf: (o, v) => `True or false: you use your sense of ${v} to ${o.act}.`,
      type: (o) => `Which sense do you use to ${o.act}? Type the sense.`,
    },
    rl: (o) => o.act,
    why: (o) => `To ${o.act}, you use your **${o.organ}**, so it is your sense of **${o.sense}**.`,
    vinfo: (v) => ({ sight: "Sight uses your eyes.", hearing: "Hearing uses your ears.", smell: "Smell uses your nose.", taste: "Taste uses your tongue.", touch: "Touch uses your skin." }[v]),
    hint: "Ask: is the information light, sound, a smell, a flavor or something you feel?",
    lesson: "# The five senses\n\nThe five senses are **sight**, **hearing**, **smell**, **taste** and **touch**. Each one has a sense organ: eyes, ears, nose, tongue and skin.\n\nSense organs collect information and send messages along nerves to your **brain**, which works out what it means. That is how you know a lemon is sour or the doorbell rang.\n\nSenses keep you safe: smelling smoke or feeling a hot pan warns you of danger.",
  },
  plantParts: {
    table: "plantParts", key: "part", prop: "job", forms: ["which", "pick", "tf"],
    q: {
      which: (o) => `What ${/s$/.test(o.part) ? "do" : "does"} a plant's **${o.part}** do?`,
      pick: (v) => `Which part of a plant ${v.replace(/^take in/, "takes in").replace(/^use sunlight/, "uses sunlight").replace(/^can grow/, "can grow").replace(/^attract/, "attracts")}?`,
      tf: (o, v) => `True or false: a plant's ${o.part} ${/s$/.test(o.part) ? v.replace(/^holds/, "hold").replace(/^is where/, "are where").replace(/^surrounds/, "surround") : v.replace(/^take in/, "takes in").replace(/^use sunlight/, "uses sunlight").replace(/^can grow into new plants/, "can grow into a new plant").replace(/^attract/, "attracts")}.`,
    },
    vl: (v) => cap(v), rl: (o) => `${o.e} ${o.part}`,
    why: (o) => `The **${o.part}** ${o.job}.`,
    visual: (o) => ({ type: "sci-plant", hi: o.part }),
    hint: "Start at the bottom of the plant and work up: roots, stem, leaves, flower, then fruit and seeds.",
    lesson: "# Parts of a plant\n\nEach part of a plant has a job.\n\n- **Roots** grow underground. They soak up water and nutrients and hold the plant steady.\n- The **stem** holds the plant up, like a straw carrying water up and food down.\n- **Leaves** catch sunlight and use it, with air and water, to make the plant's food.\n- **Flowers** are where seeds are made. Bright **petals** invite bees to visit.\n- **Fruits** wrap around the seeds and protect them.\n- **Seeds** grow into new plants.",
  },
  organJob: {
    table: "organs", key: "organ", prop: "job", forms: ["which", "pick", "tf"],
    q: {
      which: (o) => `What is the job of your **${o.organ}**?`,
      pick: (v) => `Which body part has this job?

**${cap(v)}**`,
      tf: (o, v) => `True or false: this is the job of your ${o.organ}:

**${cap(v)}**`,
    },
    vl: (v) => cap(v), rl: (o) => `${o.e ? o.e + " " : ""}${o.organ}`,
    why: (o) => `Your **${o.organ}** ${o.job}.`,
    hint: "Think about where the body part is and what you would feel if it stopped working.",
    lesson: "# Body parts and their jobs\n\nYour body is made of parts that each do a job.\n\n- Your **heart** is a strong muscle that pumps blood all day and night.\n- Your **lungs** fill with air when you breathe in, taking in oxygen.\n- Your **brain** controls everything and lets you think.\n- Your **stomach** churns food into mush.\n- Your **bones** hold you up, and **muscles** pull on them so you can move.\n- Your **skin** covers you and keeps germs out.",
  },
  organSystem: {
    table: "organs", key: "organ", prop: "system", typeable: true,
    q: {
      which: (o) => `Which body system is the **${o.organ}** part of?`,
      pick: (v) => `Which organ is part of the **${v} system**?`,
      multi: (v) => `Select **all** the organs in the **${v} system**.`,
      tf: (o, v) => `True or false: the ${o.organ} ${/s$/.test(o.organ) ? "are" : "is"} part of the ${v} system.`,
      type: (o) => `The ${o.organ} belong${/s$/.test(o.organ) ? "" : "s"} to the ___ system. Type the name of the system.`,
    },
    vl: (v) => `${v} system`, accept: (v) => [`${v} system`],
    rl: (o) => o.organ,
    why: (o) => `The ${o.organ}: ${o.job}. That makes ${/s$/.test(o.organ) ? "them" : "it"} part of the **${o.system} system**. ${SYS_INFO[o.system]}`,
    vinfo: (v) => SYS_INFO[v],
    hint: "Ask what job the organ does, then which system has that job.",
    lesson: "# Body systems\n\nYour body is organized in levels: cells form **tissues**, tissues form **organs**, and organs that work together form an **organ system**.\n\n- **Circulatory**: heart, arteries, veins (moves blood).\n- **Respiratory**: trachea, lungs, diaphragm (gas exchange).\n- **Digestive**: esophagus, stomach, intestines, liver (breaks down food).\n- **Nervous**: brain, spinal cord, nerves (control and messages).\n- **Skeletal** and **muscular**: bones and muscles (support and movement).\n- **Urinary**: kidneys, bladder (removes wastes).\n- **Endocrine**: glands such as the thyroid (hormones).\n- **Immune/lymphatic**: spleen, lymph nodes (fights germs).\n- **Integumentary**: skin, hair, nails (protection).\n\nSystems cooperate: the respiratory system brings in oxygen, and the circulatory system delivers it.",
  },
  cellJob: {
    table: "cellParts", key: "part", prop: "job", forms: ["which", "pick", "tf"],
    q: {
      which: (o) => `What is the job of the **${o.part}** in a cell?`,
      pick: (v) => `Which cell part has this job?

It **${v}**.`,
      tf: (o, v) => `True or false: this is the job of the ${o.part}:

It **${v}**.`,
    },
    vl: (v) => cap(v), rl: (o) => o.part,
    why: (o) => `The **${o.part}**: it ${o.job}.`,
    visual: cellVis,
    hint: "Think of a cell as a tiny factory: a control center, power plants, solar panels, a security gate, a protein workshop...",
    lesson: "# Parts of a cell\n\nCells are the building blocks of all living things, and organelles are their tiny working parts.\n\n- **Cell membrane**: the gatekeeper that controls what enters and leaves.\n- **Nucleus**: the control center holding the DNA.\n- **Cytoplasm**: the jelly that fills the cell.\n- **Mitochondria**: the power plants, releasing energy from food.\n- **Chloroplasts** (plants): solar panels that make sugar by photosynthesis.\n- **Cell wall** (plants): a stiff box for support.\n- **Ribosomes**: build proteins. The **ER** and **Golgi apparatus** make, package and ship them.\n- **Lysosomes**: clean-up crews that digest waste.",
  },
  cellWhere: {
    table: "cellParts", key: "part", prop: "where", filter: (o) => o.where != null,
    q: {
      which: (o) => `Where is the **${o.part}** found?`,
      pick: (v) => `Which cell part is found in **${v}**?`,
      multi: (v) => `Select **all** the parts found in **${v}**.`,
      tf: (o, v) => `True or false: the ${o.part} is found in ${v}.`,
    },
    rl: (o) => o.part,
    why: (o) => `The ${o.part}: it ${o.job}. It is found in **${o.where}**.`,
    vinfo: (v) => ({ "both plant and animal cells": "Both kinds of cell have a membrane, nucleus, cytoplasm, mitochondria and ribosomes.", "plant cells only": "Only plant cells have a cell wall, chloroplasts and a large central vacuole.", "animal cells only": "Centrioles are found in animal cells but not in the cells of flowering plants." }[v]),
    visual: cellVis,
    hint: "Plants make their own food and stand upright without bones. Which parts would they need that animals do not?",
    lesson: "# Plant cells and animal cells\n\nPlant and animal cells share many parts: a **cell membrane**, **nucleus**, **cytoplasm**, **mitochondria** and **ribosomes**.\n\nPlant cells have three extras:\n- a stiff **cell wall** that keeps their boxy shape,\n- **chloroplasts** that capture sunlight to make food,\n- a **large central vacuole** full of water that keeps the plant firm.\n\nAnimal cells are usually rounder, have no cell wall or chloroplasts, and contain **centrioles** that help them divide.",
  },
  prokEuk: {
    table: "cellParts", key: "part", prop: "pk", filter: (o) => o.pk != null,
    q: {
      which: (o) => `Which kinds of cells have the **${o.part}**?`,
      pick: (v) => `Which structure is found in **${v}**?`,
      multi: (v) => `Select **all** the structures found in **${v}**.`,
      tf: (o, v) => `True or false: the ${o.part} is found in ${v}.`,
    },
    rl: (o) => o.part,
    why: (o) => `The ${o.part}: it ${o.job}. It is found in **${o.pk}**${o.pk === "eukaryotes only" ? ", because prokaryotes have no nucleus or membrane-bound organelles" : ""}.`,
    vinfo: (v) => ({ "both prokaryotes and eukaryotes": "All cells have a membrane, cytoplasm, ribosomes and DNA, and most prokaryotes have a cell wall.", "eukaryotes only": "Only eukaryotic cells have a nucleus and membrane-bound organelles.", "prokaryotes only": "Prokaryotes keep their DNA in a nucleoid region with no membrane around it." }[v]),
    hint: "Prokaryotes (bacteria and archaea) have no nucleus and no membrane-bound organelles.",
    lesson: "# Prokaryotes and eukaryotes\n\n**Prokaryotic** cells (bacteria and archaea) are small and simple. Their DNA sits in a region called the **nucleoid**, with no membrane around it, and they have no membrane-bound organelles.\n\n**Eukaryotic** cells (plants, animals, fungi, protists) are usually much larger. They keep DNA inside a **nucleus** and have membrane-bound organelles such as mitochondria, the endoplasmic reticulum and the Golgi apparatus.\n\nEvery cell has a **cell membrane**, **cytoplasm**, **ribosomes** and **DNA**. Most prokaryotes also have a **cell wall**, as plant cells do.",
  },
  photo: {
    table: "process", key: "thing", prop: "photo", forms: ["which", "pick", "tf", "multi"], filter: (o) => o.photo != null,
    q: {
      which: (o) => `In photosynthesis, is **${o.thing}** an input (used up) or an output (made)?`,
      pick: (v) => `Which of these is ${v === "input" ? "an **input** of" : "an **output** of"} photosynthesis?`,
      multi: (v) => `Select **all** the ${v}s of photosynthesis.`,
      tf: (o, v) => `True or false: ${o.thing} is ${aw(v)} of photosynthesis.`,
    },
    rl: (o) => o.thing,
    why: (o) => `Photosynthesis: carbon dioxide + water + light energy → glucose + oxygen. So ${o.thing} is ${aw(o.photo)}.`,
    vinfo: () => "Photosynthesis: carbon dioxide + water + light energy → glucose + oxygen.",
    hint: "Plants take in carbon dioxide and water and use light energy to make sugar, giving off oxygen.",
    lesson: "# Photosynthesis and respiration\n\n**Photosynthesis** happens in chloroplasts:\n\ncarbon dioxide + water + light energy → glucose + oxygen\n\n**Cellular respiration** happens in mitochondria (in plants *and* animals):\n\nglucose + oxygen → carbon dioxide + water + energy (ATP)\n\nThe two processes are mirror images: the outputs of one are the inputs of the other. Together they cycle carbon and oxygen through living things.",
  },
  resp: {
    table: "process", key: "thing", prop: "resp", forms: ["which", "pick", "tf", "multi"], filter: (o) => o.resp != null,
    q: {
      which: (o) => `In cellular respiration, is **${o.thing}** an input (used up) or an output (made)?`,
      pick: (v) => `Which of these is ${v === "input" ? "an **input** of" : "an **output** of"} cellular respiration?`,
      multi: (v) => `Select **all** the ${v}s of cellular respiration.`,
      tf: (o, v) => `True or false: ${o.thing} is ${aw(v)} of cellular respiration.`,
    },
    rl: (o) => o.thing,
    why: (o) => `Cellular respiration: glucose + oxygen → carbon dioxide + water + ATP. So ${o.thing} is ${aw(o.resp)}.`,
    vinfo: () => "Cellular respiration: glucose + oxygen → carbon dioxide + water + ATP energy.",
    hint: "Cells 'burn' sugar with oxygen to release energy, giving off carbon dioxide and water.",
    lesson: "# Photosynthesis and respiration\n\n**Cellular respiration** happens in the mitochondria of plant and animal cells:\n\nglucose + oxygen → carbon dioxide + water + energy (ATP)\n\n**Photosynthesis** happens in chloroplasts:\n\ncarbon dioxide + water + light energy → glucose + oxygen\n\nThe outputs of each process are the inputs of the other.",
  },
  symbiosis: {
    table: "symbiosis", key: "id", prop: "rel", typeable: true, noImg: true,
    q: {
      which: (o) => `${o.s}\n\nWhich kind of relationship is this?`,
      pick: (v) => `Which of these is an example of **${v}**?`,
      multi: (v) => `Select **all** the examples of **${v}**.`,
      tf: (o, v) => `${o.s}\n\nTrue or false: this is an example of ${v}.`,
      type: (o) => `${o.s}\n\nName the relationship (mutualism, commensalism, parasitism, predation or competition).`,
    },
    rl: (o) => o.s,
    why: (o) => `${REL_INFO[o.rel]} Here ${o.why}, so it is **${o.rel}**.`,
    vinfo: (v) => REL_INFO[v],
    hint: "Ask who gains, who is harmed and who is unaffected.",
    lesson: "# Relationships between species\n\nLiving things in an ecosystem interact all the time.\n\n- **Mutualism**: both partners benefit (+/+). Bees and flowers.\n- **Commensalism**: one benefits, the other is unaffected (+/0). An orchid on a tree branch.\n- **Parasitism**: the parasite benefits and the host is harmed (+/−). A tick on a dog.\n- **Predation**: a predator kills and eats prey (+/−).\n- **Competition**: both need the same limited resource, so both lose a little (−/−).\n\nThe long-term close relationships (the first three) are called **symbiosis**.",
  },
  rockType: {
    table: "rocks", key: "rock", prop: "type", typeable: true,
    q: {
      which: (o) => `What type of rock is **${o.rock}**?`,
      pick: (v) => `Which of these is ${aw(v)} rock?`,
      multi: (v) => `Select **all** the ${v} rocks.`,
      tf: (o, v) => `True or false: ${o.rock} is ${aw(v)} rock.`,
      type: (o) => `${cap(o.rock)} ${o.how}. What type of rock is it? Type igneous, sedimentary or metamorphic.`,
    },
    rl: (o) => o.rock,
    why: (o) => `${cap(o.rock)} ${o.how}, so it is **${o.type}**.`,
    vinfo: (v) => ROCK_INFO[v],
    hint: "Igneous = cooled melted rock; sedimentary = layers pressed and cemented; metamorphic = changed by heat and pressure.",
    lesson: "# Three types of rock\n\n- **Igneous** rock forms when magma or lava cools. Slow cooling underground makes big crystals (granite); fast cooling at the surface makes tiny crystals or glass (basalt, obsidian).\n- **Sedimentary** rock forms from sediments (sand, mud, pebbles, shells) laid down in layers, then compacted and cemented (sandstone, limestone, shale). Fossils are usually found in these rocks.\n- **Metamorphic** rock forms when heat and pressure change an existing rock without melting it: limestone becomes marble and shale becomes slate.\n\nAny rock can become any other type over time: that is the **rock cycle**.",
  },
  rockParent: {
    table: "rocks", key: "rock", prop: "from", forms: ["which", "pick", "tf"], filter: (o) => !!o.from,
    q: {
      which: (o) => `The metamorphic rock **${o.rock}** usually forms from which rock?`,
      pick: (v) => `Which metamorphic rock forms when **${v}** is heated and squeezed?`,
      tf: (o, v) => `True or false: ${o.rock} forms when ${v} is changed by heat and pressure.`,
    },
    rl: (o) => o.rock,
    why: (o) => `${cap(o.rock)} ${o.how}.`,
    hint: "Each metamorphic rock keeps clues of its parent: marble fizzes in acid like limestone; slate splits in sheets like shale.",
    lesson: "# Metamorphic rocks and their parents\n\nHeat and pressure deep in the crust change a **parent rock** into a metamorphic rock:\n\n- limestone → **marble**\n- shale → **slate**\n- sandstone → **quartzite**\n- granite → **gneiss** (with light and dark bands)\n\nThe minerals recrystallize and often line up in bands or layers, but the rock never melts. If it melted, it would become igneous rock instead.",
  },
  planetFacts: {
    table: "planetFacts", key: "fact", prop: "planet",
    q: {
      which: (o) => `Which planet ${o.fact}?`,
      pick: (v) => `Which statement is true of **${v}**? It...`,
      multi: (v) => `Select **all** the statements that are true of **${v}**. It...`,
      tf: (o, v) => `True or false: ${v} ${o.fact}.`,
    },
    rl: (o) => o.fact,
    why: (o) => `**${o.planet}** ${o.fact}.`,
    visual: (o) => ({ type: "sci-planets", hi: PLANETS.findIndex((p) => p.name === o.planet) }),
    noVisualFor: ["which"],
    hint: "Order from the Sun: Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune.",
    lesson: "# The planets\n\nOur solar system has **eight planets**. In order from the Sun: Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune. (Pluto is a **dwarf planet**.)\n\n- **Mercury**: smallest and closest to the Sun, almost no air.\n- **Venus**: hottest, wrapped in thick carbon dioxide clouds.\n- **Earth**: liquid water oceans and life.\n- **Mars**: the red, dusty planet with giant volcanoes.\n- **Jupiter**: the largest, with the Great Red Spot storm.\n- **Saturn**: famous bright rings, less dense than water.\n- **Uranus**: spins on its side.\n- **Neptune**: farthest, with the fastest winds.",
  },
  planetType: {
    table: "planets", key: "name", prop: "type",
    q: {
      which: (o) => `What kind of planet is **${o.name}**?`,
      pick: (v) => `Which planet is ${v === "rocky" ? "a rocky planet" : aw(v)}?`,
      multi: (v) => `Select **all** the ${v === "rocky" ? "rocky planets" : v + "s"}.`,
      tf: (o, v) => `True or false: ${o.name} is ${v === "rocky" ? "a rocky planet" : aw(v)}.`,
    },
    vl: (v) => (v === "rocky" ? "rocky planet" : v), rl: (o) => o.name,
    why: (o) => `${o.name} is ${o.type === "rocky" ? "a **rocky** planet" : `${an(o.type)} **${o.type}**`}. ${PLANET_TYPE[o.type]}`,
    vinfo: (v) => PLANET_TYPE[v],
    visual: (o) => ({ type: "sci-planets", hi: PLANETS.indexOf(o) }),
    hint: "The four inner planets are rocky; the four outer planets are giants.",
    lesson: "# Inner and outer planets\n\nThe **inner planets**, Mercury, Venus, Earth and Mars, are small, dense and **rocky**, with solid surfaces.\n\nThe **outer planets** are giants with no solid surface to stand on. **Jupiter** and **Saturn** are **gas giants**, mostly hydrogen and helium. **Uranus** and **Neptune** are **ice giants**, with deep layers of water, ammonia and methane ices that give them a blue color.\n\nBetween Mars and Jupiter lies the **asteroid belt**.",
  },
  instruments: {
    table: "instruments", key: "tool", prop: "measures", forms: ["which", "pick", "tf"],
    q: {
      which: (o) => `What does ${aw(o.tool)} measure?`,
      pick: (v) => `Which tool measures **${v}**?`,
      tf: (o, v) => `True or false: ${aw(o.tool)} measures ${v}.`,
    },
    rl: (o) => `${o.e} ${o.tool}`,
    why: (o) => `${cap(aw(o.tool))} measures **${o.measures}**.`,
    hint: "Thermo = heat, baro = pressure, anemo = wind, hygro = moisture.",
    lesson: "# Weather tools\n\nMeteorologists measure the weather with instruments.\n\n- **Thermometer**: temperature.\n- **Rain gauge**: how much rain fell.\n- **Anemometer**: wind speed (spinning cups).\n- **Wind vane**: wind direction (it points into the wind).\n- **Barometer**: air pressure (falling pressure often means stormy weather is coming).\n- **Hygrometer**: humidity, the amount of water vapor in the air.",
  },
  wxClimate: {
    table: "wxClimate", key: "id", prop: "kind", forms: ["which", "pick", "multi", "type"], noImg: true, typeable: true,
    q: {
      which: (o) => `"${o.s}"\n\nIs this statement about **weather** or **climate**?`,
      pick: (v) => `Which statement describes **${v}**?`,
      multi: (v) => `Select **all** the statements about **${v}**.`,
      type: (o) => `"${o.s}"\n\nType **weather** or **climate**.`,
    },
    rl: (o) => o.s,
    why: (o) => (o.kind === "weather" ? `"${o.s}" describes conditions at one place over a short time (hours or days), so it is **weather**.` : `"${o.s}" describes the usual pattern over many years, so it is **climate**.`),
    vinfo: (v) => (v === "weather" ? "Weather is the condition of the air at a certain time and place." : "Climate is the average weather pattern of a region over many years (usually 30 or more)."),
    hint: "Weather = what is happening now or soon. Climate = what is usual over many years.",
    lesson: "# Weather and climate\n\n**Weather** is the condition of the atmosphere at one time and place: temperature, rain, wind, clouds. It can change in minutes.\n\n**Climate** is the long-term average of weather in a region, usually measured over 30 years or more. A desert has a dry climate even if it rains one afternoon.\n\nA handy saying: climate is what you expect, weather is what you get.",
  },
  weathering: {
    table: "weathering", key: "id", prop: "kind", noImg: true, typeable: true,
    q: {
      which: (o) => `${o.s}\n\nIs this weathering, erosion or deposition?`,
      pick: (v) => `Which of these is an example of **${v}**?`,
      multi: (v) => `Select **all** the examples of **${v}**.`,
      tf: (o, v) => `${o.s}\n\nTrue or false: this is an example of ${v}.`,
      type: (o) => `${o.s}\n\nType weathering, erosion or deposition.`,
    },
    rl: (o) => o.s,
    why: (o) => `${WEATHER_INFO[o.kind]} So this is **${o.kind}**.`,
    vinfo: (v) => WEATHER_INFO[v],
    hint: "Breaking down = weathering. Carrying away = erosion. Dropping off = deposition.",
    lesson: "# Weathering, erosion and deposition\n\nEarth's surface is always being reshaped.\n\n- **Weathering** breaks rock into smaller pieces where it sits. Ice wedging and plant roots break rock physically; acid rain and rusting change it chemically.\n- **Erosion** moves the pieces away: rivers, waves, wind, glaciers and gravity (landslides) all erode.\n- **Deposition** happens when the moving water, wind or ice slows down and drops what it carries, building beaches, deltas and dunes.\n\nTogether they carve canyons and build new land.",
  },
  resources: {
    table: "resources", key: "res", prop: "kind", typeable: true,
    q: {
      which: (o) => `Is **${o.res}** a renewable or nonrenewable resource?`,
      pick: (v) => `Which of these is a **${v}** resource?`,
      multi: (v) => `Select **all** the **${v}** resources.`,
      tf: (o, v) => `True or false: ${o.res} is a ${v} resource.`,
      type: (o) => `Is ${o.res} renewable or nonrenewable? Type your answer.`,
    },
    rl: (o) => `${o.e} ${o.res}`,
    why: (o) => (o.kind === "renewable" ? `${cap(o.res)}: **renewable**, because nature replaces it about as fast as we use it.` : `${cap(o.res)}: **nonrenewable**, because Earth has a limited amount and it takes millions of years to form, if it forms again at all.`),
    vinfo: (v) => (v === "renewable" ? "Renewable resources are replaced naturally in a human lifetime." : "Nonrenewable resources exist in limited amounts and cannot be replaced quickly."),
    hint: "Will nature make more of it in your lifetime? Fossil fuels took millions of years to form.",
    lesson: "# Natural resources\n\nA **natural resource** is something from nature that people use.\n\n**Renewable** resources are replaced naturally and quickly: sunlight, wind, flowing water, tides, geothermal heat and trees (if we replant them).\n\n**Nonrenewable** resources exist in limited amounts. **Fossil fuels** (coal, oil, natural gas) formed from ancient living things over millions of years, and burning them releases carbon dioxide. Uranium and metal ores also run out.\n\nUsing renewable energy and recycling metals helps our resources last.",
  },
  microbes: {
    table: "microbes", key: "id", prop: "type", typeable: true, noImg: true,
    q: {
      which: (o) => `What kind of microorganism is **${o.name}**?`,
      pick: (v) => `Which of these is ${v === "bacteria" ? "a kind of **bacteria**" : `${an(v)} **${v}**`}?`,
      multi: (v) => `Select **all** the ${{ bacteria: "bacteria", virus: "viruses", fungus: "fungi", protist: "protists" }[v]}.`,
      tf: (o, v) => `True or false: ${o.name} is ${v === "bacteria" ? "a bacterium" : aw(v)}.`,
      type: (o) => `Is ${o.name} a bacterium, a virus, a fungus or a protist? Type the group.`,
    },
    accept: (v) => (v === "bacteria" ? ["bacterium"] : v === "fungus" ? ["fungi"] : [v + (v === "virus" ? "es" : "s")]),
    rl: (o) => o.name,
    why: (o) => `${cap(o.name)}: ${o.type === "bacteria" ? "a bacterium" : aw(o.type)}. ${MICROBE_INFO[o.type]}`,
    vinfo: (v) => MICROBE_INFO[v],
    hint: "Bacteria: tiny cells, no nucleus. Viruses: not cells at all. Fungi: yeasts and molds. Protists: single cells with a nucleus.",
    lesson: "# Microorganisms\n\nMicroorganisms are living things too small to see without a microscope.\n\n- **Bacteria** are single prokaryotic cells. Many help us (digesting food, making yogurt), and some cause illnesses such as strep throat. Antibiotics can treat bacterial infections.\n- **Viruses** are not cells: they are DNA or RNA in a protein coat and can only reproduce inside a host cell. Flu, measles and chickenpox are viral. Vaccines help prevent them; antibiotics do not work on them.\n- **Fungi** include single-celled yeasts and molds that break down dead matter.\n- **Protists** are mostly single-celled eukaryotes: amoebas, paramecia, algae, and the parasite that causes malaria.",
  },
  nutrients: {
    table: "nutrients", key: "nut", prop: "job", forms: ["which", "pick", "tf"],
    q: {
      which: (o) => `What job ${/s$/.test(o.nut) ? "do" : "does"} **${o.nut}** do in your body?`,
      pick: (v) => `Which nutrient has this job?

**${cap(v)}**`,
      tf: (o, v) => `True or false: this is the job of ${o.nut}:

**${cap(v)}**`,
    },
    vl: (v) => cap(v), rl: (o) => o.nut,
    why: (o) => `**${cap(o.nut)}**: ${o.job}.`,
    hint: "Energy, building, protecting, moving things along... which nutrient has which job?",
    lesson: "# Nutrients\n\nFood contains **nutrients**, the substances your body needs.\n\n- **Carbohydrates** (bread, rice, fruit): main quick energy.\n- **Proteins** (beans, eggs, fish, meat): build and repair muscles and tissues.\n- **Fats** (oils, nuts): stored energy; help absorb vitamins A, D, E and K.\n- **Vitamins** and **minerals** are needed in small amounts: **calcium** for bones, **iron** for blood, **vitamin D** to absorb calcium, **vitamin C** for healing.\n- **Water** carries nutrients and cools you; **fiber** keeps digestion moving.",
  },
  biomolJob: {
    table: "biomol", key: "mol", prop: "job", forms: ["which", "pick", "tf"],
    q: {
      which: (o) => `What is the main role of **${o.mol}** in living things?`,
      pick: (v) => `Which class of biomolecule has this main role?

**${cap(v)}**`,
      tf: (o, v) => `True or false: this is the main role of ${o.mol}:

**${cap(v)}**`,
    },
    vl: (v) => cap(v), rl: (o) => o.mol,
    why: (o) => `**${cap(o.mol)}** ${o.job}; their building blocks are ${o.monomer}.`,
    hint: "Sugars and starches for quick energy, fats for storage and membranes, proteins for work, nucleic acids for information.",
    lesson: BIOMOL_LESSON,
  },
  biomolMonomer: {
    table: "biomol", key: "mol", prop: "monomer", forms: ["which", "pick", "tf"],
    q: {
      which: (o) => `What are the building blocks (monomers) of **${o.mol}**?`,
      pick: (v) => `Which biomolecules are built from **${v}**?`,
      tf: (o, v) => `True or false: ${o.mol} are built from ${v}.`,
    },
    vl: (v) => cap(v), rl: (o) => o.mol,
    why: (o) => `**${cap(o.mol)}** are built from ${o.monomer}.`,
    hint: "Polysaccharide, polypeptide, polynucleotide: the name often tells you the monomer.",
    lesson: BIOMOL_LESSON,
  },
  biomolBond: {
    table: "biomol", key: "mol", prop: "bond", forms: ["which", "pick", "tf"],
    q: {
      which: (o) => `Which covalent bond links the subunits of **${o.mol}**?`,
      pick: (v) => `Which class of biomolecule has subunits joined by **${v}s**?`,
      tf: (o, v) => `True or false: the subunits of ${o.mol} are joined by ${v}s.`,
    },
    rl: (o) => o.mol,
    why: (o) => `In ${o.mol}, subunits are joined by **${o.bond}s**, each formed by a dehydration (condensation) reaction that releases a water molecule.`,
    hint: "Amino acids: peptide. Sugars: glycosidic. Glycerol + fatty acid: ester. Nucleotides: phosphodiester.",
    lesson: BIOMOL_LESSON,
  },
  biomolEx: {
    table: "biomolEx", key: "id", prop: "mol", typeable: true, noImg: true,
    q: {
      which: (o) => `Which class of biomolecule is **${o.thing}**?`,
      pick: (v) => `Which of these is one of the **${v}**?`,
      multi: (v) => `Select **all** the **${v}**.`,
      tf: (o, v) => `True or false: ${o.thing} is one of the ${v}.`,
      type: (o) => `${cap(o.thing)} belongs to which class: carbohydrates, lipids, proteins or nucleic acids?`,
    },
    accept: (v) => [v.replace(/s$/, "")],
    rl: (o) => o.thing,
    why: (o) => `${cap(o.thing)} is one of the **${o.mol}**, which ${BIOMOL.find((b) => b.mol === o.mol).job}.`,
    vinfo: (v) => `${cap(v)} ${BIOMOL.find((b) => b.mol === v).job}.`,
    hint: "Sugars and starches are carbohydrates; fats, oils, waxes and steroids are lipids; enzymes and structural fibers are proteins; DNA and RNA are nucleic acids.",
    lesson: BIOMOL_LESSON,
  },
  biomes: {
    table: "biomes", key: "id", prop: "biome", noImg: true, forms: ["which", "pick", "tf"],
    q: {
      which: (o) => `${o.clue}\n\nWhich biome is described?`,
      pick: (v) => `Which description fits the **${v}**?`,
      tf: (o, v) => `${o.clue}\n\nTrue or false: this describes the ${v}.`,
    },
    rl: (o) => o.clue,
    why: (o) => `"${o.clue}" describes the **${o.biome}**.`,
    hint: "Think about temperature, rainfall and the main plants: trees, grasses, shrubs or almost nothing.",
    lesson: "# Biomes\n\nA **biome** is a large region with a similar climate, plants and animals.\n\n- **Tundra**: very cold, treeless, permafrost.\n- **Taiga (boreal forest)**: long snowy winters, evergreen conifers.\n- **Temperate deciduous forest**: four seasons, trees drop leaves in autumn.\n- **Tropical rainforest**: hot and wet all year, the greatest biodiversity on land.\n- **Desert**: very little rain; plants store water.\n- **Savanna**: tropical grassland with scattered trees and wet/dry seasons.\n- **Temperate grassland (prairie)**: tall grasses, rich soil, cold winters.\n- **Chaparral**: hot dry summers, mild wet winters, shrubs adapted to fire.\n\nTemperature and rainfall decide which biome forms.",
  },
  hormoneGland: {
    table: "hormones", key: "hormone", prop: "gland",
    q: {
      which: (o) => `Which gland releases **${o.hormone}**?`,
      pick: (v) => `Which hormone is released by the **${v}**?`,
      multi: (v) => `Select **all** the hormones released by the **${v}**.`,
      tf: (o, v) => `True or false: ${o.hormone} is released by the ${v}.`,
    },
    rl: (o) => o.hormone,
    why: (o) => `**${cap(o.hormone)}** comes from the **${o.gland}** and ${o.effect}.`,
    hint: "Blood-sugar hormones come from the pancreas; stress hormones from the adrenals; the 'master gland' is the pituitary.",
    lesson: HORMONE_LESSON,
  },
  hormoneEffect: {
    table: "hormones", key: "hormone", prop: "effect", forms: ["which", "pick", "tf"],
    q: {
      which: (o) => `What does **${o.hormone}** do?`,
      pick: (v) => `Which hormone ${v}?`,
      tf: (o, v) => `True or false: ${o.hormone} ${v}.`,
    },
    vl: (v) => cap(v), rl: (o) => o.hormone,
    why: (o) => `**${cap(o.hormone)}** (from the ${o.gland}) ${o.effect}.`,
    hint: "Hormones often come in opposing pairs, like insulin and glucagon, to keep conditions steady.",
    lesson: HORMONE_LESSON,
  },
  boundaries: {
    table: "boundaries", key: "id", prop: "kind", noImg: true, typeable: true,
    q: {
      which: (o) => `${o.s}\n\nWhich kind of plate boundary is this?`,
      pick: (v) => `Which of these is found at a **${v}** boundary?`,
      multi: (v) => `Select **all** the examples of a **${v}** boundary.`,
      tf: (o, v) => `${o.s}\n\nTrue or false: this is a ${v} boundary.`,
      type: (o) => `${o.s}\n\nType divergent, convergent or transform.`,
    },
    rl: (o) => o.s,
    why: (o) => `${BOUNDARY_INFO[o.kind]} So this is a **${o.kind}** boundary.`,
    vinfo: (v) => BOUNDARY_INFO[v],
    hint: "Apart = divergent, together = convergent, sliding past = transform.",
    lesson: "# Plate boundaries\n\nEarth's crust is broken into **tectonic plates** that move a few centimeters a year on the hot, slowly flowing mantle.\n\n- **Divergent**: plates move apart. Magma rises to form new crust: mid-ocean ridges and rift valleys.\n- **Convergent**: plates collide. Two continents crumple into mountains (the Himalayas). An ocean plate sinks under another plate (**subduction**), forming deep trenches and volcano chains (the Andes, Japan).\n- **Transform**: plates slide past each other, storing strain that is released as earthquakes (the San Andreas Fault).",
  },
  traits: {
    table: "traits", key: "id", prop: "kind", forms: ["which", "pick", "tf", "multi"], noImg: true,
    q: {
      which: (o) => `Is **${o.trait}** an inherited trait, or is it learned or acquired?`,
      pick: (v) => `Which of these is ${v === "inherited" ? "an **inherited** trait" : "**learned or acquired**, not inherited"}?`,
      multi: (v) => `Select **all** the traits that are ${v === "inherited" ? "**inherited**" : "**learned or acquired**"}.`,
      tf: (o, v) => `True or false: ${o.trait} is ${v === "inherited" ? "an inherited trait" : "learned or acquired"}.`,
    },
    rl: (o) => o.trait,
    why: (o) => (o.kind === "inherited" ? `${cap(o.trait)}: **inherited**, passed from parents to offspring through genes.` : `${cap(o.trait)}: **learned or acquired**, coming from experience or the environment rather than genes, so it cannot be passed on to offspring.`),
    vinfo: (v) => (v === "inherited" ? "Inherited traits are passed from parents through genes." : "Learned or acquired traits come from practice, experience or the environment."),
    hint: "Could you be born with it, or did it need practice or something to happen to you?",
    lesson: "# Inherited and learned traits\n\nA **trait** is a feature of a living thing.\n\n**Inherited traits** are passed from parents to their young through genes: eye color, blood type, the shape of a bird's beak, the number of petals on a flower.\n\n**Learned** traits come from practice or teaching (riding a bike, a dog's tricks), and **acquired** traits come from the environment (a scar, a suntan). They are not stored in genes, so they are not passed on to offspring.",
  },
  adapt: {
    table: "adapt", key: "id", prop: "purpose", forms: ["which", "pick", "tf"],
    q: {
      which: (o) => `How does **${o.feature}** help it survive?`,
      pick: (v) => `Which adaptation helps an organism ${base(v)}?`,
      tf: (o, v) => `True or false: ${o.feature} helps it ${base(v)}.`,
    },
    vl: (v) => cap(base(v)), rl: (o) => `${o.e ? o.e + " " : ""}${o.feature}`,
    why: (o) => `${cap(o.feature)} helps it ${base(o.purpose)}. This adaptation helps it survive in its habitat.`,
    hint: "Think about where the organism lives and what problem it has to solve: cold, heat, finding food or staying safe.",
    lesson: "# Adaptations\n\nAn **adaptation** is a feature or behavior that helps a living thing survive and reproduce in its environment.\n\n- Body parts: webbed feet for swimming, sharp talons for gripping prey, long necks for reaching leaves.\n- Coverings: thick fur for cold, white fur for camouflage in snow, waxy skin to save water.\n- Senses and behaviors: big eyes to see at night, echolocation to hunt in the dark.\n\nAdaptations come about over many generations, as individuals with helpful traits survive and pass those traits on.",
  },
  spheres: {
    table: "spheres", key: "thing", prop: "sphere", typeable: true,
    q: {
      which: (o) => `Which of Earth's spheres does **${o.thing}** belong to?`,
      pick: (v) => `Which of these is part of the **${v}**?`,
      multi: (v) => `Select **all** the things that are part of the **${v}**.`,
      tf: (o, v) => `True or false: ${o.thing} is part of the ${v}.`,
      type: (o) => `${cap(o.thing)} is part of which sphere? Type geosphere, hydrosphere, atmosphere or biosphere.`,
    },
    rl: (o) => `${o.e} ${o.thing}`,
    why: (o) => `${SPHERE_INFO[o.sphere]} So ${o.thing} belongs to the **${o.sphere}**.`,
    vinfo: (v) => SPHERE_INFO[v],
    hint: "Geo = rock, hydro = water, atmo = air, bio = life.",
    lesson: "# Earth's four spheres\n\nScientists divide the Earth system into four connected parts.\n\n- **Geosphere**: rock, soil, sand and Earth's interior.\n- **Hydrosphere**: all water: oceans, lakes, rivers, ice and groundwater.\n- **Atmosphere**: the blanket of air.\n- **Biosphere**: all living things.\n\nThe spheres constantly interact. Rain (hydrosphere) weathers rock (geosphere); plants (biosphere) release oxygen into the air (atmosphere).",
  },
  mechanisms: {
    table: "mechanisms", key: "id", prop: "mech", noImg: true, forms: ["which", "pick", "tf"],
    q: {
      which: (o) => `${o.s}\n\nWhich mechanism of evolution is at work?`,
      pick: (v) => `Which scenario is an example of **${v}**?`,
      tf: (o, v) => `${o.s}\n\nTrue or false: this is an example of ${v}.`,
    },
    rl: (o) => o.s,
    why: (o) => `${MECH_INFO[o.mech]} This scenario fits **${o.mech}**.`,
    vinfo: (v) => MECH_INFO[v],
    hint: "Is the change caused by fitness differences, random chance, migration, new DNA, or human choice?",
    lesson: "# Mechanisms of evolution\n\nEvolution is a change in the allele frequencies of a population over generations. Several mechanisms cause it:\n\n- **Natural selection**: heritable traits that improve survival and reproduction become more common. It is the only mechanism that consistently produces adaptation.\n- **Genetic drift**: random changes in allele frequency, strongest in small populations (bottlenecks and founder effects).\n- **Gene flow**: migration moves alleles between populations, making them more alike.\n- **Mutation**: new alleles arise from changes in DNA; it is the raw material of variation.\n- **Artificial selection**: humans choose which individuals breed.",
  },
  kingdoms: {
    table: "kingdoms", key: "id", prop: "kingdom", noImg: true, typeable: true,
    q: {
      which: (o) => `In the six-kingdom system, which kingdom does **${o.org}** belong to?`,
      pick: (v) => `Which organism belongs to kingdom **${v}**?`,
      multi: (v) => `Select **all** the organisms in kingdom **${v}**.`,
      tf: (o, v) => `True or false: ${o.org} belongs to kingdom ${v}.`,
      type: (o) => `Name the kingdom of ${o.org} (six-kingdom system).`,
    },
    rl: (o) => o.org,
    why: (o) => `${cap(o.org)} belongs to kingdom **${o.kingdom}** (domain ${o.domain}). ${KINGDOM_INFO[o.kingdom]}`,
    vinfo: (v) => KINGDOM_INFO[v],
    hint: "Ask: prokaryote or eukaryote? Many cells or one? Does it make its own food, absorb it, or eat it?",
    lesson: "# Kingdoms and domains\n\nLiving things are grouped into three **domains**: **Bacteria**, **Archaea** (both prokaryotes) and **Eukarya** (eukaryotes).\n\nThe six-kingdom system splits them further:\n- **Eubacteria**: common bacteria.\n- **Archaebacteria**: prokaryotes with unusual membranes, often in extreme places.\n- **Protista**: mostly single-celled eukaryotes, plus algae such as kelp.\n- **Fungi**: eukaryotes with cell walls of chitin that absorb food (mushrooms, yeast, mold).\n- **Plantae**: multicellular producers with cellulose walls (mosses, ferns, trees).\n- **Animalia**: multicellular consumers with no cell walls (sponges to sea stars to us).",
  },
  domains: {
    table: "kingdoms", key: "id", prop: "domain", noImg: true,
    q: {
      which: (o) => `Which domain does **${o.org}** belong to?`,
      pick: (v) => `Which organism belongs to domain **${v}**?`,
      multi: (v) => `Select **all** the organisms in domain **${v}**.`,
      tf: (o, v) => `True or false: ${o.org} belongs to domain ${v}.`,
    },
    rl: (o) => o.org,
    why: (o) => `${cap(o.org)} is in kingdom ${o.kingdom}, so it belongs to domain **${o.domain}**.`,
    vinfo: (v) => ({ Bacteria: "Domain Bacteria holds the common prokaryotes.", Archaea: "Domain Archaea holds prokaryotes with unusual membrane lipids, often from extreme environments.", Eukarya: "Domain Eukarya holds every organism with a nucleus: protists, fungi, plants and animals." }[v]),
    hint: "Has a nucleus → Eukarya. No nucleus → Bacteria or Archaea.",
    lesson: "# The three domains\n\nThe highest level of classification is the **domain**.\n\n- **Bacteria**: prokaryotes with cell walls containing peptidoglycan.\n- **Archaea**: prokaryotes with distinct membrane lipids and no peptidoglycan; many live in extreme heat, salt or acid.\n- **Eukarya**: organisms whose cells have a nucleus: protists, fungi, plants and animals.\n\nGenetic studies show archaea are, in some ways, more closely related to eukaryotes than to bacteria.",
  },
  feedbacks: {
    table: "feedbacks", key: "id", prop: "kind", forms: ["which", "pick", "tf", "multi"], noImg: true,
    q: {
      which: (o) => `${o.s}\n\nIs this a positive (amplifying) or negative (stabilizing) feedback on warming?`,
      pick: (v) => `Which of these is a **${v}** feedback on warming?`,
      multi: (v) => `Select **all** the **${v}** feedbacks on warming.`,
      tf: (o, v) => `${o.s}\n\nTrue or false: this is a ${v} feedback.`,
    },
    vl: (v) => (v === "positive" ? "positive (amplifying)" : "negative (stabilizing)"),
    rl: (o) => o.s,
    why: (o) => (o.kind === "positive" ? "The result causes even more warming, so the loop amplifies the change: a **positive** feedback." : "The result works against the warming, so the loop dampens the change: a **negative** feedback."),
    vinfo: (v) => (v === "positive" ? "A positive feedback amplifies the original change." : "A negative feedback counteracts the original change."),
    hint: "Follow the loop: does the effect push the temperature further in the same direction, or back?",
    lesson: "# Climate feedbacks\n\nA **feedback** happens when the result of a change loops back and affects the change itself.\n\n- **Positive feedbacks** amplify change. Melting ice exposes dark ocean that absorbs more sunlight; warmer air holds more water vapor (a greenhouse gas); thawing permafrost releases methane.\n- **Negative feedbacks** dampen change. A warmer planet radiates more energy to space; over very long times, faster rock weathering pulls carbon dioxide out of the air.\n\n'Positive' does not mean good: here it means 'reinforcing'.",
  },
  changes: {
    table: "changes", key: "event", prop: "speed", forms: ["which", "pick", "tf", "multi"],
    q: {
      which: (o) => `Does **${o.event}** change Earth's surface quickly or slowly?`,
      pick: (v) => `Which change to the land happens **${v === "fast" ? "quickly" : "slowly"}**?`,
      multi: (v) => `Select **all** the changes that happen **${v === "fast" ? "quickly" : "slowly"}**.`,
      tf: (o, v) => `True or false: ${o.event} changes the land ${v === "fast" ? "quickly" : "slowly"}.`,
    },
    vl: (v) => (v === "fast" ? "quickly (minutes to days)" : "slowly (many years)"),
    rl: (o) => `${o.e} ${o.event}`,
    why: (o) => (o.speed === "fast" ? `${cap(o.event)} changes the land in minutes, hours or days, so it is a **fast** change.` : `${cap(o.event)} takes hundreds to millions of years, so it is a **slow** change.`),
    vinfo: (v) => (v === "fast" ? "Fast changes happen in minutes to days." : "Slow changes take many years, even millions."),
    hint: "Could you watch it happen in one day?",
    lesson: "# Fast and slow changes\n\nEarth's surface changes all the time.\n\n**Fast changes** happen in minutes or days: earthquakes, volcanic eruptions, landslides and floods.\n\n**Slow changes** take hundreds to millions of years: rivers carving canyons, glaciers grinding valleys, wind and rain wearing rock away, and mountains slowly rising.\n\nThe Grand Canyon took millions of years to carve, one grain of sand at a time.",
  },
  neuron: {
    table: "neuron", key: "part", prop: "job", forms: ["which", "pick", "tf"],
    q: {
      which: (o) => `What is the role of the **${o.part}** in a neuron?`,
      pick: (v) => `Which part of a neuron has this role?

**${cap(v)}**`,
      tf: (o, v) => `True or false: this is the role of the ${o.part}:

**${cap(v)}**`,
    },
    vl: (v) => cap(v), rl: (o) => o.part,
    why: (o) => `The **${o.part}**: ${o.job}.`,
    hint: "A signal travels dendrites → cell body → axon → axon terminals → synapse.",
    lesson: "# Neurons\n\nA **neuron** is a nerve cell built to carry electrical signals.\n\nSignals arrive at the branching **dendrites**, pass through the **cell body** (which holds the nucleus), and race down the long **axon** as an action potential. A fatty **myelin sheath** insulates many axons so signals jump quickly between gaps. At the **axon terminals**, the signal triggers the release of **neurotransmitters** into the **synapse**, the tiny gap to the next cell.\n\nAn action potential is all-or-nothing: a stronger stimulus makes neurons fire more often, not harder.",
  },
  stages: {
    table: "stages", key: "stage", prop: "where",
    q: {
      which: (o) => `Where in the cell does ${o.stage === "glycolysis" ? "" : "the "}**${o.stage}** take place?`,
      pick: (v) => `Which stage takes place in the **${v}**?`,
      multi: (v) => `Select **all** the stages that take place in the **${v}**.`,
      tf: (o, v) => `True or false: ${o.stage === "glycolysis" ? "" : "the "}${o.stage} takes place in the ${v}.`,
    },
    rl: (o) => o.stage,
    why: (o) => `${o.stage === "glycolysis" ? "Glycolysis" : `The ${o.stage}`} (part of ${o.proc}) takes place in the **${o.where}**.`,
    hint: "Glycolysis is outside the mitochondria; the rest of respiration is inside. Photosynthesis happens in chloroplasts.",
    lesson: "# Where the stages happen\n\n**Cellular respiration**\n1. **Glycolysis** in the cytoplasm splits glucose into two pyruvates (net 2 ATP, 2 NADH).\n2. **Pyruvate oxidation** in the mitochondrial matrix makes acetyl-CoA, CO₂ and NADH.\n3. The **Krebs cycle**, also in the matrix, releases CO₂ and loads NADH and FADH₂.\n4. The **electron transport chain** on the inner mitochondrial membrane uses those carriers to pump protons and make most of the ATP, with oxygen as the final electron acceptor.\n\n**Photosynthesis**\n- **Light-dependent reactions** on the thylakoid membranes split water, release O₂ and make ATP and NADPH.\n- The **Calvin cycle** in the stroma uses them to fix CO₂ into sugar.",
  },
  clouds: {
    table: "clouds", key: "cloud", prop: "look", forms: ["which", "pick", "tf"],
    q: {
      which: (o) => `What do **${o.cloud}** clouds look like?`,
      pick: (v) => `Which clouds look like this: ${v}?`,
      tf: (o, v) => `True or false: ${o.cloud} clouds look like this: ${v}.`,
    },
    vl: (v) => cap(v), rl: (o) => o.cloud,
    why: (o) => `**${cap(o.cloud)}** clouds: ${o.look}.`,
    hint: "Cumulus = heap, stratus = layer, cirrus = curl of hair, nimbus = rain.",
    lesson: "# Clouds\n\nClouds form when water vapor cools and condenses into tiny droplets or ice crystals.\n\n- **Cumulus**: puffy white heaps, usually fair weather.\n- **Stratus**: flat gray layers that can bring drizzle.\n- **Cirrus**: thin, wispy, high clouds made of ice.\n- **Cumulonimbus**: huge towering storm clouds with lightning and heavy rain.\n\nThe Latin names are clues: *cumulus* = heap, *stratus* = layer, *cirrus* = curl, *nimbus* = rain cloud.",
  },
  impacts: {
    table: "impacts", key: "id", prop: "eff", forms: ["which", "pick", "tf", "multi"], noImg: true,
    q: {
      which: (o) => `Does **${o.act}** help or harm the environment?`,
      pick: (v) => `Which action **${v}** the environment?`,
      multi: (v) => `Select **all** the actions that **${v === "helps" ? "help" : "harm"}** the environment.`,
      tf: (o, v) => `True or false: ${o.act} ${v} the environment.`,
    },
    vl: (v) => (v === "helps" ? "it helps" : "it harms"), rl: (o) => o.act,
    why: (o) => `${cap(o.act)} **${o.eff}** the environment${IMPACT_WHY[o.id] || ""}.`,
    vinfo: (v) => (v === "helps" ? "Helpful actions protect habitats, save resources or reduce pollution." : "Harmful actions destroy habitats, pollute, or overuse resources."),
    hint: "Does it protect habitats and resources, or does it pollute, waste or destroy them?",
    lesson: "# People and the environment\n\nHumans change the environment in many ways.\n\n**Harmful** actions include destroying habitats (clearing forests, draining wetlands), polluting air, water and land, overusing resources such as fish, and spreading **invasive species** that crowd out native ones.\n\n**Helpful** actions include protecting and restoring habitats, recycling and reusing, cutting pollution, and building wildlife corridors so animals can move safely.\n\nSmall choices add up when millions of people make them.",
  },
};

/* =============================================================== question banks (ORIGINAL; easiest items first) */
// item: [question, answer, [wrong answers], why, emoji?]

const QB = (lesson, hint, items) => ({ lesson, hint, items: items.map(([q, a, w, why, e]) => ({ q, a, w, why, e })) });

export const QA = {
  "pk-weather": QB("# Weather\n\nWeather is what the sky and air are like outside today.\n\n☀️ **Sunny**: the Sun shines and it feels warm.\n🌧️ **Rainy**: water drops fall from clouds.\n❄️ **Snowy**: it is cold and snowflakes fall.\n💨 **Windy**: moving air pushes leaves and kites.\n☁️ **Cloudy**: clouds cover the Sun.\n\nWe look outside to see what the weather is, and we dress for it!", "Look at the picture. What is happening in the sky?", [
    ["What is this weather?\n\n[[img:☀️]]", "sunny", ["rainy", "snowy", "windy"], "The bright Sun is shining, so it is **sunny**."],
    ["What is this weather?\n\n[[img:🌧️]]", "rainy", ["sunny", "snowy", "windy"], "Drops of water are falling from a cloud, so it is **rainy**."],
    ["What is this weather?\n\n[[img:❄️]]", "snowy", ["sunny", "rainy", "windy"], "Snowflakes are falling, so it is **snowy**."],
    ["What is this weather?\n\n[[img:🌬️]]", "windy", ["sunny", "snowy", "rainy"], "Air is blowing hard, so it is **windy**."],
    ["What falls from clouds on a rainy day?", "water drops", ["leaves", "sand", "toys"], "Rain is **water** falling from clouds."],
    ["What do you need on a rainy day?\n\n[[img:🌧️]]", "an umbrella ☂️", ["sunglasses 🕶️", "a swimsuit 🩱", "a fan 🪭"], "An **umbrella** keeps the rain off you."],
    ["What can you build on a snowy day?\n\n[[img:❄️]]", "a snowman ⛄", ["a sandcastle 🏖️", "a lemonade stand 🍋", "a leaf pile 🍂"], "Snow is cold and sticky enough to build a **snowman**."],
    ["On a windy day, what is fun to fly?\n\n[[img:🌬️]]", "a kite 🪁", ["a sled 🛷", "a boat 🚤", "a shovel"], "Wind lifts a **kite** high into the sky."],
    ["Is it hot or cold when it snows?", "cold", ["hot"], "Snow falls when the air is **cold**: around freezing or colder."],
    ["What is in the sky on a cloudy day?\n\n[[img:☁️]]", "lots of clouds", ["a rainbow only", "no clouds at all", "the Moon only"], "On a cloudy day, **lots of clouds** cover the sky."],
  ]),
  "pk-daynight": QB("# Day and night\n\nIn the **day**, the Sun is in the sky. It is bright and we play, eat lunch and go to school.\n\nAt **night**, the sky is dark. We may see the Moon and twinkling stars, and it is time to sleep.\n\nThe Sun is still there at night: it is shining on the other side of Earth!", "Is the sky bright or dark? Can you see the Sun?", [
    ["When can you see the Sun in the sky?", "in the day ☀️", ["at night 🌙"], "The Sun lights up the sky in the **day**."],
    ["When is the sky dark?", "at night 🌙", ["in the day ☀️"], "At **night** the sky is dark."],
    ["When do we usually sleep?", "at night 🌙", ["in the day ☀️"], "Most people sleep at **night**, when it is dark."],
    ["What might you see in the sky at night?\n\n[[img:🌙]]", "the Moon and stars", ["a rainbow", "the Sun", "a kite"], "At night we can often see the **Moon and stars**."],
    ["When do you eat breakfast?", "in the morning", ["at midnight", "in the middle of the night"], "Breakfast is the first meal of the **morning**, when the day begins."],
    ["What gives us light in the day?\n\n[[img:☀️]]", "the Sun", ["the Moon", "a lamp", "the stars"], "The **Sun** lights up the day."],
    ["Which animal is awake at night?\n\n[[img:🦉]]", "an owl 🦉", ["a butterfly 🦋", "a bee 🐝", "a chicken 🐔"], "An **owl** hunts at night and sleeps in the day."],
    ["At night, why do we turn on lamps?", "because it is dark", ["because it is sunny", "because it is hot", "to make it rain"], "It is **dark** at night, so lamps help us see."],
  ]),
  "pk-homes": QB("# Animal homes\n\nAnimals live in places that fit their bodies.\n\n🐟 Fish live in **water**: they swim with fins.\n🐦 Birds build **nests** in trees.\n🐄 Cows, pigs and chickens live on a **farm**.\n🐻 Bears can sleep in a **den** or cave.\n🐝 Bees live in a **hive**.\n\nWhere an animal lives is called its home or habitat.", "Think about where you have seen this animal.", [
    ["Where does a fish live?\n\n[[img:🐟]]", "in water", ["in a tree", "in a nest", "in the sand"], "A fish needs **water** to swim and breathe."],
    ["Where does a bird lay its eggs?\n\n[[img:🐦]]", "in a nest", ["in a pond", "in a hive", "in a burrow"], "Birds build a **nest** for their eggs."],
    ["Where does a bee live?\n\n[[img:🐝]]", "in a hive", ["in a nest", "in a pond", "in a barn"], "Bees live together in a **hive**."],
    ["Which animal lives on a farm?", "a cow 🐄", ["a shark 🦈", "a penguin 🐧", "a camel 🐫"], "A **cow** lives on a farm."],
    ["Which animal lives in the ocean?", "a whale 🐋", ["a horse 🐎", "a squirrel 🐿️", "a chicken 🐔"], "A **whale** lives in the ocean."],
    ["Where does a bear sleep through the winter?\n\n[[img:🐻]]", "in a den", ["in a nest", "in a hive", "in a pond"], "Many bears sleep all winter in a cozy **den**."],
    ["Which animal lives where it is icy and cold?", "a penguin 🐧", ["a lion 🦁", "a camel 🐫", "a parrot 🦜"], "A **penguin** lives where it is icy and cold."],
    ["Where does a spider catch its food?\n\n[[img:🕷️]]", "in its web 🕸️", ["in a nest", "in a hive", "in a barn"], "A spider spins a sticky **web** to catch bugs."],
    ["Which animal lives in a pond?", "a frog 🐸", ["a giraffe 🦒", "a cat 🐈", "a bee 🐝"], "A **frog** swims in ponds and sits on lily pads."],
  ]),
  "k-needs": QB("# What living things need\n\nAll living things need some things to stay alive.\n\n- **Animals** need food, water, air and shelter (a safe place to live).\n- **Plants** need sunlight, water, air and soil with nutrients. Plants make their own food using sunlight!\n\nPeople are living things too. We need food, water, air and a home.", "Think about what you need every day to stay alive.", [
    ["What does a puppy need to live?\n\n[[img:🐶]]", "food and water", ["toys and a ball", "a TV", "shoes"], "Every animal needs **food and water** to live. Toys are fun, but not needed."],
    ["What does a plant need to grow?\n\n[[img:🌱]]", "sunlight and water", ["candy and milk", "a blanket", "music"], "Plants need **sunlight and water** (plus air and soil)."],
    ["What do people, dogs and birds breathe?", "air", ["juice", "sand", "light"], "We breathe **air** to get the oxygen in it."],
    ["Why does a bird build a nest?", "for shelter, a safe home", ["to eat it", "to make it rain", "for fun only"], "A nest is **shelter**: a safe place for the bird and its eggs."],
    ["Which one is NOT something a living thing needs?", "a toy", ["water", "air", "food"], "Living things need food, water and air. A **toy** is not needed to live."],
    ["How does a plant get its food?", "it makes food using sunlight", ["it eats bugs", "it drinks milk", "people feed it bread"], "Plants **make their own food** using sunlight, air and water."],
    ["Where do most plants get water?", "from the soil through their roots", ["from their flowers", "from the Sun", "from the wind"], "Roots soak up water **from the soil**."],
    ["What happens to a plant kept in a dark closet for weeks?", "it turns pale and weak", ["it grows faster", "it turns into a rock", "nothing changes"], "Without sunlight a plant cannot make food, so it **turns pale and weak**."],
    ["A fish needs water. What else does a pet fish need from you?", "food", ["a blanket", "a hat", "shoes"], "Like all animals, a fish needs **food**."],
  ]),
  "k-dress": QB("# Dress for the weather\n\nWe wear different clothes for different weather.\n\n☀️ Hot and sunny: shorts, a sun hat and sunscreen.\n🌧️ Rainy: a raincoat, rain boots and an umbrella.\n❄️ Snowy and cold: a warm coat, hat, mittens and boots.\n\nChecking the weather each morning helps you choose the right clothes.", "Is it hot, cold, wet or windy?", [
    ["It is snowing. What should you wear?\n\n[[img:❄️]]", "a warm coat and mittens", ["shorts and sandals", "a swimsuit", "a sun hat"], "Snow means cold, so wear a **warm coat and mittens**."],
    ["It is very hot and sunny. What should you wear?\n\n[[img:☀️]]", "shorts and a sun hat", ["a winter coat", "mittens", "snow boots"], "On a hot day, **shorts and a sun hat** keep you cool."],
    ["It is raining. What will keep you dry?\n\n[[img:🌧️]]", "a raincoat and boots", ["sandals", "a T-shirt only", "sunglasses"], "A **raincoat and boots** keep the rain out."],
    ["What protects your skin on a sunny beach day?", "sunscreen", ["mittens", "a scarf", "an umbrella in the snow"], "**Sunscreen** protects skin from sunburn."],
    ["Your ears feel cold in winter. What helps?", "a warm hat", ["sunglasses", "flip-flops", "a fan"], "A **warm hat** covers your ears and head."],
    ["Which clothes go with a rainy day?\n\n[[img:☔]]", "rain boots", ["snow pants", "a sun hat", "sandals"], "**Rain boots** keep your feet dry in puddles."],
    ["It is cool and windy. What should you put on?", "a jacket", ["a swimsuit", "shorts", "nothing extra"], "A **jacket** blocks the chilly wind."],
    ["What do we look at in the morning to decide what to wear?", "the weather", ["the clock only", "a cookbook", "the TV remote"], "Checking the **weather** tells us if we need warm, cool or rainy-day clothes."],
  ]),
  "k-seasons": QB("# The four seasons\n\nA year has four seasons: **spring**, **summer**, **fall** (autumn) and **winter**. Then the cycle starts again.\n\n🌷 **Spring**: warmer days, flowers bloom, baby animals are born.\n☀️ **Summer**: the hottest season with the longest days.\n🍂 **Fall**: cooler days; many trees drop their colorful leaves.\n❄️ **Winter**: the coldest season with short days; snow in many places.", "Think about the weather and what trees look like in each season.", [
    ["Which season comes after winter?", "spring 🌷", ["summer ☀️", "fall 🍂"], "The order is winter, then **spring**, then summer, then fall."],
    ["In which season do many trees drop their leaves?", "fall 🍂", ["spring 🌷", "summer ☀️"], "In **fall**, leaves change color and drop."],
    ["Which is usually the hottest season?", "summer ☀️", ["winter ❄️", "fall 🍂", "spring 🌷"], "**Summer** is the hottest season."],
    ["Which is usually the coldest season?", "winter ❄️", ["summer ☀️", "spring 🌷", "fall 🍂"], "**Winter** is the coldest season."],
    ["In which season do flowers start to bloom?", "spring 🌷", ["winter ❄️", "fall 🍂"], "Flowers bloom in **spring** as days get warmer."],
    ["Which season comes after summer?", "fall 🍂", ["spring 🌷", "winter ❄️"], "After summer comes **fall**."],
    ["How many seasons are in a year?", "4", ["2", "3", "12"], "Spring, summer, fall and winter make **4** seasons."],
    ["In which season are the days longest?", "summer ☀️", ["winter ❄️", "fall 🍂"], "**Summer** has the longest days and shortest nights."],
    ["Which season comes after fall?", "winter ❄️", ["spring 🌷", "summer ☀️"], "After fall comes **winter**."],
  ]),
  "k-sky": QB("# The Sun, Moon and stars\n\nThe **Sun** is a star, a giant ball of hot gas. It gives Earth light and warmth. Never look straight at it!\n\nThe **Moon** goes around Earth. It does not make its own light: it shines because sunlight bounces off it.\n\n**Stars** are suns very far away, so they look like tiny dots. We see them best at night.", "Remember: only the Sun and stars make their own light.", [
    ["What warms Earth during the day?", "the Sun", ["the Moon", "the clouds", "the stars"], "The **Sun** gives Earth light and heat."],
    ["Is the Sun a star?", "yes", ["no"], "**Yes!** The Sun is a star, the closest one to Earth."],
    ["What goes around Earth and shines at night by reflecting sunlight?", "the Moon", ["the Sun", "a cloud", "a rainbow"], "The **Moon** reflects sunlight."],
    ["Why do stars look so tiny?", "they are very, very far away", ["they are very small", "they are made of glitter", "they are behind clouds"], "Stars are huge suns, but they are **very far away**."],
    ["Should you ever look straight at the Sun?", "no, it can hurt your eyes", ["yes, it is safe", "yes, if you squint"], "**No!** Sunlight is strong enough to hurt your eyes."],
    ["Where does the Moon get its light?", "from the Sun", ["from itself", "from lamps on Earth", "from the stars"], "Moonlight is really **sunlight** bouncing off the Moon."],
    ["When can we usually see stars?", "at night", ["at noon", "on sunny afternoons"], "Stars are out all the time, but we see them **at night** when the sky is dark."],
    ["What is the Sun made of?", "very hot gas", ["rock and ice", "water", "fire wood"], "The Sun is a huge ball of **very hot gas**."],
  ]),
  "k-rrr": QB("# Reduce, reuse, recycle\n\nWe can help take care of Earth.\n\n- **Reduce**: use less. Turn off lights and water when you are done.\n- **Reuse**: use things again. Refill a water bottle or turn a jar into a pencil cup.\n- **Recycle**: put paper, cans, glass and some plastics in the recycling bin so they can be made into new things.\n\nThrowing trash in the bin, not on the ground, keeps animals safe.", "Which choice makes less trash or saves energy and water?", [
    ["Where should an empty soda can go?", "the recycling bin ♻️", ["the ground", "a river", "under a bush"], "Cans can be melted and made into new cans, so they go in the **recycling bin**."],
    ["Which choice saves water?", "turning off the tap while brushing teeth", ["leaving the hose running", "taking a very long bath", "letting the tap drip"], "**Turning off the tap** saves lots of water."],
    ["Which is an example of reusing?", "refilling a water bottle", ["throwing a bottle away", "buying a new bottle each day", "littering"], "Using the same bottle again is **reusing**."],
    ["What should you do when you leave a room?", "turn off the lights", ["leave lights on", "open the fridge", "turn on the TV"], "**Turning off the lights** saves energy."],
    ["Why should we not drop trash on the ground?", "it can hurt animals and plants", ["it helps flowers grow", "animals like eating it", "it makes it rain"], "Litter **can hurt animals and plants**."],
    ["Which item can go in the recycling bin?", "a newspaper 📰", ["a banana peel", "a used tissue", "a broken toy with batteries"], "Paper such as a **newspaper** can be recycled into new paper."],
    ["What could you do with an old glass jar?", "reuse it to hold pencils", ["throw it in a lake", "break it on the sidewalk", "bury it in the sand"], "**Reusing** the jar keeps it out of the trash."],
    ["Which helps reduce trash at lunch?", "a reusable lunch box", ["a new plastic bag every day", "paper plates you throw away", "extra wrappers"], "A **reusable lunch box** is used again and again."],
  ]),
  "k-plant-needs": QB("# How plants grow\n\nPlants grow from **seeds**. A seed needs water and warmth to sprout.\n\nA growing plant needs:\n- ☀️ **sunlight** to make food,\n- 💧 **water**, soaked up by its roots,\n- 💨 **air**,\n- 🪴 **soil** with nutrients and room to grow.\n\nPlants bend toward light, and their roots grow down into the soil.", "Remember the four things a plant needs: sunlight, water, air and soil.", [
    ["What does a seed need to start growing?\n\n[[img:🌰]]", "water and warmth", ["darkness and ice", "sand and salt", "milk and cookies"], "Seeds sprout when they get **water and warmth**."],
    ["Which way do roots grow?", "down into the soil", ["up into the air", "sideways out of the pot", "they do not grow"], "Roots grow **down into the soil** to find water."],
    ["A plant on a windowsill bends. Which way does it bend?", "toward the light", ["away from the light", "toward the floor", "it never bends"], "Plants grow **toward the light** they need for food."],
    ["What happens to a plant that gets no water?", "it wilts and can die", ["it grows taller", "it grows fruit", "it changes into a tree"], "Without water a plant **wilts and can die**."],
    ["What does a plant use sunlight for?", "to make its food", ["to stay cold", "to make noise", "to sleep"], "Plants use sunlight **to make their food**."],
    ["What part of the plant takes in water?\n\n[[img:🌱]]", "the roots", ["the flower", "the leaves only", "the fruit"], "**Roots** soak up water from the soil."],
    ["Where do new plants come from?", "seeds", ["rocks", "clouds", "shoes"], "Most plants grow from **seeds**."],
    ["What does soil give a plant?", "nutrients and a place for roots", ["sunlight", "wind", "sugar from the store"], "Soil gives **nutrients and a place for roots** to hold on."],
  ]),
  "g1-animal-parts": QB("# Animal body parts\n\nAnimals have body parts that help them survive.\n\n- **Wings** help birds, bats and insects fly.\n- **Fins** and tails help fish swim.\n- **Beaks** help birds pick up food: a hooked beak tears meat, a thin beak sips nectar.\n- **Claws** and **teeth** help animals catch and eat food.\n- **Shells** protect turtles and snails.\n- **Gills** let fish breathe underwater.", "What does the animal need to do with that body part: move, eat, breathe or stay safe?", [
    ["What do birds use to fly?\n\n[[img:🐦]]", "wings", ["fins", "gills", "shells"], "Birds flap their **wings** to fly."],
    ["What does a fish use to swim?\n\n[[img:🐟]]", "fins and a tail", ["wings", "legs", "a beak"], "**Fins and a tail** push a fish through water."],
    ["What protects a turtle?\n\n[[img:🐢]]", "its hard shell", ["its feathers", "its fins", "its fur"], "A turtle can pull into its **hard shell** to stay safe."],
    ["How does a fish breathe underwater?", "with gills", ["with lungs", "with its tail", "with its fins"], "**Gills** take oxygen out of the water."],
    ["What does an eagle use to grab fish?\n\n[[img:🦅]]", "sharp talons (claws)", ["soft fur", "fins", "antennae"], "Eagles snatch fish with **sharp talons**."],
    ["What does an elephant use its trunk for?\n\n[[img:🐘]]", "picking up food and water", ["flying", "swimming like a fin", "laying eggs"], "An elephant's trunk works like a hand and a straw for **picking up food and water**."],
    ["What helps a duck paddle in water?\n\n[[img:🦆]]", "webbed feet", ["sharp claws", "a long neck", "a shell"], "**Webbed feet** push against water like paddles."],
    ["What do a snail's two long feelers help it do?", "sense its surroundings", ["fly", "swim fast", "dig holes"], "Snails use their feelers to **sense their surroundings**."],
    ["What does a porcupine use to stay safe?", "sharp quills", ["bright feathers", "fins", "a long tail"], "**Sharp quills** jab any animal that bites a porcupine."],
  ]),
  "g1-sky": QB("# Patterns in the sky\n\nEarth spins once every day. As it spins, the Sun seems to move across the sky.\n\n- The Sun **rises in the east** in the morning.\n- It is **highest in the sky around noon**.\n- It **sets in the west** in the evening.\n\nShadows change too: they are **long** in the morning and evening and **shortest at noon**. A shadow always points away from the Sun.", "Think about where the Sun is in the morning, at noon and in the evening.", [
    ["Where does the Sun rise?", "in the east", ["in the west", "in the north", "in the south"], "The Sun rises in the **east**."],
    ["Where does the Sun set?", "in the west", ["in the east", "in the north", "in the south"], "The Sun sets in the **west**."],
    ["When is the Sun highest in the sky?", "around noon", ["at sunrise", "at sunset", "at midnight"], "The Sun is highest **around noon**."],
    ["When are shadows shortest?", "around noon", ["early morning", "late evening"], "With the Sun high overhead, shadows are shortest **around noon**."],
    ["Which way does a shadow point?", "away from the Sun", ["toward the Sun", "always north", "straight up"], "Your body blocks the light, so the shadow falls **away from the Sun**."],
    ["Why does the Sun seem to move across the sky?", "because Earth spins", ["because the Sun walks", "because clouds push it", "because the Moon pulls it"], "The Sun stays put; **Earth spins**, carrying us around."],
    ["How long does Earth take to spin around once?", "one day", ["one hour", "one week", "one year"], "One full spin takes **one day** (about 24 hours)."],
    ["In the evening, are shadows long or short?", "long", ["short", "there are no shadows"], "When the Sun is low, shadows are **long**."],
  ]),
  "g2-seeds": QB("# Seeds on the move\n\nPlants cannot walk, so they have clever ways to spread their seeds (**seed dispersal**).\n\n- **Wind**: dandelion seeds float on fluffy parachutes; maple seeds spin like helicopters.\n- **Animals**: birds eat berries and drop the seeds; burrs stick to fur.\n- **Water**: coconuts float to new beaches.\n\nMany plants also need **pollinators**, such as bees, butterflies and hummingbirds, to carry pollen from flower to flower so seeds can form.", "Look at the shape of the seed: wings, fluff, hooks, juicy fruit or a floating shell?", [
    ["How do dandelion seeds travel?", "they float on the wind", ["they swim", "they walk", "they roll uphill"], "Fluffy dandelion seeds **float on the wind**."],
    ["Burrs have tiny hooks. How do they travel?", "by sticking to animal fur", ["by floating on water", "by spinning in the wind", "by exploding"], "Hooks **stick to animal fur** and hitch a ride."],
    ["How can a coconut reach a new island?", "by floating on the ocean", ["by flying", "by sticking to fur", "by digging"], "Coconuts are light and waterproof, so they **float on the ocean**."],
    ["A bird eats a berry. What happens to the seeds inside?", "they are dropped somewhere new", ["they turn into feathers", "they disappear forever", "they become eggs"], "Seeds pass through the bird and are **dropped somewhere new**."],
    ["What do bees carry from flower to flower?", "pollen", ["seeds", "water", "soil"], "Bees carry **pollen**, which helps flowers make seeds."],
    ["Why do maple seeds have wing shapes?", "to spin and glide away on the wind", ["to swim", "to stick to fur", "to scare animals"], "The wings let maple seeds **spin and glide on the wind** away from the parent tree."],
    ["Why is it good for seeds to travel away from the parent plant?", "so new plants have space, light and water", ["so they can sleep", "so the parent can eat them", "it is not good"], "Far from the parent, young plants get **more space, light and water**."],
    ["Which animal is a pollinator?", "a hummingbird", ["a shark", "a snail", "an earthworm"], "**Hummingbirds** sip nectar and carry pollen between flowers."],
    ["A squirrel buries acorns and forgets some. What can happen?", "the acorns grow into oak trees", ["the acorns turn to stone", "the squirrel turns into a tree", "nothing ever"], "Forgotten acorns can **sprout into new oak trees**."],
  ]),
  "g2-landwater": QB("# Land and water\n\nEarth's surface has many **landforms** and **bodies of water**.\n\nLandforms: **mountains** (very high land), **hills** (lower, rounded), **valleys** (low land between hills), **plains** (wide flat land), **islands** (land with water all around) and **canyons** (deep, steep valleys carved by rivers).\n\nWater: **oceans** (huge and salty), **lakes** (water surrounded by land), **rivers** (flowing water) and **ponds** (small lakes). Most of Earth's water is salty ocean water; only a little is fresh.", "Picture the shape: high, low, flat, flowing, or surrounded?", [
    ["What is land with water all around it?", "an island", ["a mountain", "a valley", "a plain"], "An **island** is surrounded by water."],
    ["What is the highest kind of landform?", "a mountain", ["a hill", "a plain", "a valley"], "**Mountains** are the highest landforms."],
    ["What do we call a wide, flat area of land?", "a plain", ["a canyon", "a mountain", "an island"], "A **plain** is wide and flat."],
    ["Which body of water is huge and salty?", "an ocean", ["a pond", "a river", "a lake"], "**Oceans** are huge and salty."],
    ["What is flowing water that moves across land to a lake or ocean?", "a river", ["a pond", "an island", "a glacier"], "A **river** flows downhill toward a lake or the ocean."],
    ["What is a deep, steep valley carved by a river?", "a canyon", ["a plain", "an island", "a hill"], "A **canyon** is carved by flowing water over a very long time."],
    ["Where is most of Earth's water?", "in the oceans", ["in rivers", "in ponds", "in clouds"], "About 97 out of every 100 liters of Earth's water is in the **oceans**."],
    ["What is low land between hills or mountains?", "a valley", ["a peak", "an island", "a plateau"], "A **valley** is low land between higher land."],
    ["Which is the best map symbol for water?", "blue color", ["green triangles", "brown lines", "red dots"], "Maps usually color water **blue**."],
  ]),
  "g2-healthy": QB("# A healthy body\n\nYour body needs care to stay healthy.\n\n- Eat a mix of foods: fruits, vegetables, grains, proteins and dairy.\n- Drink plenty of water.\n- Move and play every day to keep your heart and muscles strong.\n- Sleep about 10 hours a night so your body can grow and rest.\n- Wash your hands with soap to wash germs away, and brush your teeth twice a day.", "Which choice helps your body grow strong and stay well?", [
    ["What is the best drink when you are thirsty?", "water", ["soda", "syrup", "nothing"], "**Water** keeps your body working well."],
    ["How often should you brush your teeth?", "twice a day", ["once a month", "never", "once a year"], "Brushing **twice a day** keeps teeth and gums healthy."],
    ["When should you wash your hands?", "before eating and after using the toilet", ["only on birthdays", "never", "only when they look dirty"], "Washing **before eating and after the toilet** removes germs."],
    ["Which snack is the healthiest choice?", "an apple 🍎", ["candy 🍬", "chips", "a cupcake 🧁"], "An **apple** gives vitamins and fiber."],
    ["Why is exercise good for you?", "it makes your heart and muscles stronger", ["it makes you sleepy forever", "it stops you growing", "it is not good"], "Exercise **makes your heart and muscles stronger**."],
    ["Why do you need sleep?", "your body rests and grows", ["to get hungry", "to make teeth fall out", "you do not need it"], "While you sleep your **body rests and grows**."],
    ["What should you do when you sneeze?", "cover it with your elbow", ["sneeze on a friend", "sneeze into your hand then touch food", "nothing"], "Sneezing **into your elbow** stops germs from spreading."],
    ["What do vegetables give your body?", "vitamins and minerals", ["only sugar", "nothing useful", "germs"], "Vegetables are full of **vitamins and minerals**."],
  ]),
  "g2-sun": QB("# The Sun, our star\n\nThe Sun is a **star**: a giant ball of glowing hot gas. It is the closest star to Earth, about 150 million km away.\n\nThe Sun gives Earth **light** and **heat**. Plants need its light to make food, and almost all life depends on it.\n\nThe Sun is so big that about a million Earths could fit inside it! Other stars look tiny only because they are much farther away.", "Remember: the Sun is a star, just a very close one.", [
    ["What kind of object is the Sun?", "a star", ["a planet", "a moon", "a comet"], "The Sun is a **star**."],
    ["What two things does the Sun give Earth?", "light and heat", ["rain and snow", "rocks and soil", "air and water"], "The Sun gives us **light and heat**."],
    ["Why does the Sun look bigger and brighter than other stars?", "it is much closer to us", ["it is the only star", "it is made of fire wood", "it is a planet"], "The Sun is **much closer** than any other star."],
    ["Which living things use sunlight to make food?", "plants", ["rocks", "cars", "fish only"], "**Plants** use sunlight to make their food."],
    ["Is the Sun bigger or smaller than Earth?", "much bigger", ["much smaller", "the same size"], "The Sun is **much bigger**: about a million Earths could fit inside."],
    ["What is the Sun made of?", "very hot gas", ["rock", "ice", "metal"], "The Sun is a ball of **very hot gas**."],
    ["Which object does Earth travel around?", "the Sun", ["the Moon", "Mars", "a comet"], "Earth orbits **the Sun** once a year."],
    ["What would happen to Earth without the Sun?", "it would be dark and frozen", ["it would be hotter", "nothing would change", "it would rain candy"], "Without sunlight Earth would be **dark and frozen**."],
  ]),
  "g3-metamorph": QB("# Life cycles and metamorphosis\n\nEvery animal has a **life cycle**: it is born, grows, becomes an adult and reproduces.\n\nSome insects go through **complete metamorphosis**, four very different stages: egg → larva → pupa → adult. Butterflies, beetles, ladybugs and mosquitoes do this.\n\nOthers go through **incomplete metamorphosis**, three stages: egg → nymph → adult. A nymph looks like a small adult without wings. Grasshoppers, dragonflies and crickets do this.\n\nFrogs change too: egg → tadpole → froglet → adult frog.", "Count the stages. Is there a resting pupa stage?", [
    ["What is a caterpillar?", "the larva stage of a butterfly", ["an adult butterfly", "a butterfly egg", "a kind of worm"], "A caterpillar is the **larva** of a butterfly or moth."],
    ["What is the resting stage inside a chrysalis called?", "pupa", ["larva", "nymph", "egg"], "Inside the chrysalis is the **pupa**, changing into an adult."],
    ["How many stages are in complete metamorphosis?", "4", ["2", "3", "5"], "Complete metamorphosis has **4** stages: egg, larva, pupa, adult."],
    ["How many stages are in incomplete metamorphosis?", "3", ["2", "4", "5"], "Incomplete metamorphosis has **3** stages: egg, nymph, adult."],
    ["Which insect goes through incomplete metamorphosis?", "grasshopper", ["butterfly", "ladybug", "beetle"], "A **grasshopper** hatches as a nymph that looks like a small adult."],
    ["Which insect goes through complete metamorphosis?", "ladybug", ["grasshopper", "dragonfly", "cricket"], "A **ladybug** has egg, larva, pupa and adult stages."],
    ["What is a young grasshopper called?", "a nymph", ["a larva", "a tadpole", "a pupa"], "Young grasshoppers are **nymphs**."],
    ["What breathes with gills in a frog's life cycle?", "the tadpole", ["the adult frog", "the egg", "none of them"], "A **tadpole** lives in water and breathes with gills; adult frogs use lungs and skin."],
    ["Which stage comes right before the adult in complete metamorphosis?", "pupa", ["larva", "egg", "nymph"], "The **pupa** changes into the adult."],
  ]),
  "g3-fossils": QB("# Fossils\n\nA **fossil** is the preserved remains or traces of a living thing from long ago: bones, shells, leaf prints, footprints or even dung!\n\nMost fossils form in **sedimentary rock**. A living thing dies, is quickly buried by mud or sand, and over millions of years the sediment hardens into rock and minerals replace its hard parts.\n\nFossils tell us what lived long ago and what environments were like. A fish fossil on a mountain tells us that place was once under water.", "Fossils are clues. What does each clue tell us about the past?", [
    ["What is a fossil?", "remains or traces of a living thing from long ago", ["a rock shaped like a star", "a new kind of mineral", "a living animal"], "A fossil is **remains or traces of ancient life**."],
    ["In which type of rock are most fossils found?", "sedimentary", ["igneous", "metamorphic"], "Fossils form when living things are buried in **sedimentary** layers."],
    ["A fossil of a fish is found on top of a mountain. What does this tell us?", "the area was once covered by water", ["fish can climb mountains", "fish once flew", "the mountain is made of fish"], "Fish live in water, so **the area was once under water**."],
    ["Which of these could become a fossil?", "a dinosaur footprint in mud", ["a cloud", "a sound", "a rainbow"], "A **footprint pressed into mud** can harden into a trace fossil."],
    ["Which parts of animals most often become fossils?", "hard parts like bones, teeth and shells", ["eyes", "skin", "fur"], "**Hard parts** last long enough to fossilize."],
    ["What do fossils of palm trees in a cold place tell us?", "the climate there was once warm", ["palm trees grow in snow", "it was always cold", "nothing"], "Palms need warmth, so **the climate was once warm**."],
    ["What must happen quickly for a fossil to form?", "the organism is buried by sediment", ["it is eaten", "it floats away", "it is left in the sun"], "Quick burial by **sediment** protects remains from decay."],
    ["What can scientists learn from fossils?", "what lived long ago and how life changed", ["tomorrow's weather", "how to build cars", "nothing at all"], "Fossils show **what lived long ago and how life has changed**."],
  ]),
  "g4-structures": QB("# Structures and functions\n\nPlants and animals have **internal** (inside) and **external** (outside) structures that help them grow, survive, behave and reproduce.\n\n- Animals: the heart pumps blood, lungs or gills take in oxygen, the brain processes signals, skin and shells protect.\n- Plants: thorns defend, roots absorb, stems support and transport, flowers attract pollinators and make seeds.\n\nEach structure's shape fits its function, like a woodpecker's chisel-shaped beak.", "Match the shape of the structure to its job.", [
    ["What is the main function of a rose's thorns?", "protection from animals", ["making food", "taking in water", "attracting bees"], "Thorns **protect** the rose from being eaten."],
    ["Which internal structure pumps blood in animals?", "heart", ["lungs", "stomach", "brain"], "The **heart** pumps blood."],
    ["What is the function of a flower's bright petals?", "attracting pollinators", ["absorbing water", "holding the plant up", "storing food underground"], "Bright petals **attract pollinators** such as bees."],
    ["Which structure lets a fish take in oxygen?", "gills", ["fins", "scales", "swim bladder"], "**Gills** absorb oxygen from water."],
    ["What is the function of a plant's xylem tubes in the stem?", "carrying water up from the roots", ["making seeds", "attracting insects", "protecting from frost"], "Xylem tubes **carry water up** from the roots."],
    ["Why does a hawk have very sharp eyesight?", "to spot prey from high in the air", ["to see underwater", "to smell food", "to keep warm"], "Sharp vision helps hawks **spot prey from far above**."],
    ["What external structure protects a crab's soft body?", "its hard exoskeleton", ["its gills", "its antennae", "its eyes"], "A crab's **hard exoskeleton** shields its body."],
    ["What does the brain do with signals from the senses?", "processes them and decides how to respond", ["stores them as fat", "pumps them around", "nothing"], "The brain **processes signals and decides how to respond**."],
    ["Why do many desert plants have small or no leaves?", "to lose less water", ["to catch more rain", "to attract camels", "to grow faster in shade"], "Small leaves **lose less water** in the dry heat."],
  ]),
  "g4-quake": QB("# Earthquakes and volcanoes\n\nEarth's outer shell is cracked into huge **tectonic plates** that move slowly. Most earthquakes and volcanoes happen along the edges of these plates.\n\nAn **earthquake** is sudden shaking when rocks along a **fault** slip. A **seismometer** records the shaking.\n\nA **volcano** is an opening where melted rock, called **magma** underground and **lava** above ground, erupts with ash and gas.\n\nThe **Ring of Fire** around the Pacific Ocean has many volcanoes and earthquakes.", "Think about moving plates and melted rock.", [
    ["What is melted rock called when it flows out onto Earth's surface?", "lava", ["magma", "ash", "sediment"], "Above ground, melted rock is **lava**."],
    ["What is melted rock called underground?", "magma", ["lava", "granite", "soil"], "Underground, melted rock is **magma**."],
    ["What instrument records earthquake shaking?", "seismometer", ["thermometer", "barometer", "telescope"], "A **seismometer** records ground motion."],
    ["Where do most earthquakes happen?", "along the edges of tectonic plates", ["in the middle of oceans only", "only at the poles", "randomly anywhere equally"], "Most quakes happen **along plate edges**."],
    ["What is a crack in Earth's crust where rocks slip called?", "a fault", ["a crater", "a canyon", "a delta"], "Rocks slip along a **fault**."],
    ["What is the Ring of Fire?", "a zone of volcanoes and earthquakes around the Pacific Ocean", ["a ring around Saturn", "a desert in Africa", "a type of lava"], "The Ring of Fire **circles the Pacific Ocean**."],
    ["What can an undersea earthquake cause?", "a tsunami", ["a tornado", "a blizzard", "a drought"], "Undersea quakes can push water into a **tsunami**."],
    ["What makes tectonic plates move?", "slow movement of the hot mantle beneath them", ["the wind", "ocean waves", "the Moon's light"], "Plates ride on the **slowly moving hot mantle**."],
    ["What is the best thing to do indoors during an earthquake?", "drop, cover and hold on under a sturdy table", ["run outside past windows", "stand in a doorway on the top floor", "use the elevator"], "**Drop, cover and hold on** protects you from falling objects."],
  ]),
  "g4-skeleton": QB("# Bones and muscles\n\nAn adult human skeleton has **206 bones**. They hold you up, protect organs (the skull protects the brain, the ribs protect the heart and lungs) and make blood cells inside the marrow.\n\n**Joints** are where bones meet: hinge joints (knee, elbow) bend one way; ball-and-socket joints (shoulder, hip) swing in many directions.\n\n**Muscles** move bones by **contracting** (getting shorter). Muscles can only pull, so they work in pairs: when your biceps pulls your arm up, your triceps pulls it back down. **Tendons** attach muscles to bones.", "Bones support and protect; muscles pull; joints let bones move.", [
    ["How many bones does an adult human have?", "206", ["106", "300", "52"], "Adults have **206** bones (babies have more, which fuse together)."],
    ["Which bones protect the brain?", "the skull", ["the ribs", "the pelvis", "the spine"], "The **skull** is a bony helmet for the brain."],
    ["Which bones protect the heart and lungs?", "the ribs", ["the skull", "the femur", "the kneecap"], "The **ribs** form a cage around the heart and lungs."],
    ["What do muscles do to move a bone?", "contract (pull)", ["push", "stretch on their own", "glow"], "Muscles can only **contract and pull**."],
    ["What kind of joint is your elbow?", "a hinge joint", ["a ball-and-socket joint", "a fixed joint", "a gliding joint"], "The elbow bends one way, like a door **hinge**."],
    ["What kind of joint is your shoulder?", "a ball-and-socket joint", ["a hinge joint", "a fixed joint", "a sliding joint"], "The shoulder swings around because it is a **ball-and-socket joint**."],
    ["What attaches muscles to bones?", "tendons", ["ligaments", "nerves", "veins"], "**Tendons** connect muscles to bones."],
    ["Where are blood cells made?", "in the bone marrow", ["in the skin", "in the stomach", "in the hair"], "Red and white blood cells are made in **bone marrow**."],
    ["What is the longest bone in the body?", "the femur (thighbone)", ["the skull", "a rib", "a finger bone"], "The **femur** in your thigh is the longest bone."],
  ]),
  "g4-hazards": QB("# Natural hazards\n\nA **natural hazard** is a natural event that can harm people: earthquakes, volcanoes, floods, hurricanes, tornadoes, wildfires and tsunamis.\n\nWe cannot stop them, but we can reduce the harm:\n- **Monitor**: seismometers, weather radar and satellites give warnings.\n- **Design**: earthquake-resistant buildings, levees and sea walls, firebreaks.\n- **Prepare**: emergency kits, evacuation routes and drills.", "Which choice best reduces harm from the hazard?", [
    ["Which tool helps forecasters warn people about hurricanes?", "weather satellites and radar", ["a seismometer", "a microscope", "a compass"], "**Satellites and radar** track storms."],
    ["What should you do when a tornado warning is issued?", "go to a basement or windowless inside room", ["watch it from a window", "drive toward it", "stand on the roof"], "Go to a **basement or inside room** away from windows."],
    ["What do levees help prevent?", "flooding", ["earthquakes", "volcanoes", "droughts"], "Levees are walls that hold back river water and prevent **flooding**."],
    ["How can buildings be made safer in earthquake zones?", "flexible frames that sway without breaking", ["more glass walls", "taller brick chimneys", "heavier roofs"], "**Flexible frames** absorb shaking."],
    ["What should you do if a tsunami warning sounds at the beach?", "move quickly to high ground", ["go look at the water", "swim out to sea", "stay on the sand"], "Head to **high ground** right away."],
    ["What is a firebreak?", "a strip cleared of plants to stop a wildfire spreading", ["a fire truck", "a type of lava", "a smoke detector"], "A **cleared strip** leaves a wildfire with no fuel."],
    ["Which item belongs in an emergency kit?", "water, a flashlight and first-aid supplies", ["a video game", "fresh ice cream", "a fancy outfit"], "**Water, a flashlight and first aid** help in an emergency."],
    ["Which hazard is measured with the Richter or moment magnitude scale?", "earthquakes", ["hurricanes", "floods", "wildfires"], "Magnitude scales measure **earthquakes**."],
  ]),
  "g5-decomposers": QB("# Decomposers and the cycle of matter\n\nWhen plants and animals die, **decomposers** break them down. Bacteria, fungi (mushrooms and molds) and helpers such as earthworms do this job.\n\nDecomposers return **nutrients** to the soil, where plants take them up again. Matter is never used up: it cycles between living things and the environment.\n\nWithout decomposers, dead leaves and animals would pile up and soil would run out of nutrients.", "Decomposers break down dead things and return nutrients to the soil.", [
    ["Which of these is a decomposer?", "a mushroom", ["a rabbit", "a hawk", "a sunflower"], "A **mushroom** (fungus) breaks down dead material."],
    ["What do decomposers return to the soil?", "nutrients", ["sunlight", "plastic", "oxygen gas only"], "They return **nutrients** that plants reuse."],
    ["What would happen without decomposers?", "dead material would pile up and soil would lose nutrients", ["plants would grow faster", "there would be more oxygen", "nothing would change"], "Dead stuff would **pile up and soil would run low on nutrients**."],
    ["Which tiny living things are important decomposers?", "bacteria", ["viruses", "snowflakes", "crystals"], "**Bacteria** are among the most important decomposers."],
    ["What does an earthworm do for soil?", "breaks down dead matter and mixes the soil", ["makes the soil salty", "eats all the roots", "turns soil into rock"], "Earthworms **break down dead matter and mix and air the soil**."],
    ["Where do plants get the matter they need to grow?", "mostly from air (carbon dioxide) and water", ["mostly from the soil itself", "from sunlight particles", "from animals"], "Plants build their bodies **mostly from carbon dioxide and water**; soil gives small amounts of minerals."],
    ["A log on the forest floor slowly turns soft and crumbly. Why?", "decomposers are breaking it down", ["it is turning into sand by magic", "the Sun melts it", "it is growing"], "**Decomposers** such as fungi digest the wood."],
    ["What is compost?", "decomposed food and yard waste used as fertilizer", ["a kind of rock", "a cleaning spray", "a plastic"], "Compost is **broken-down food and plant scraps** that enrich soil."],
  ]),
  "g5-stars": QB("# Stars and brightness\n\nThe Sun looks much bigger and brighter than other stars only because it is much **closer** to us. Other stars are suns too, many even bigger and brighter, but they are trillions of kilometers away.\n\nHow bright a star appears depends on its real brightness **and** its distance.\n\nAs Earth orbits the Sun, we see different stars and **constellations** at night in different seasons.", "Distance changes how bright and big a star looks.", [
    ["Why does the Sun look brighter than other stars?", "it is much closer to Earth", ["it is the biggest star in the universe", "other stars are not real stars", "it is the youngest star"], "The Sun is simply **much closer**."],
    ["Two identical streetlights are near and far. Which looks brighter?", "the near one", ["the far one", "they look the same"], "Like stars, the **near** light looks brighter."],
    ["Are some stars bigger than the Sun?", "yes, many are", ["no, the Sun is the biggest", "no stars are bigger than planets"], "**Yes**: many stars are far larger than the Sun."],
    ["What is a constellation?", "a group of stars that forms a pattern seen from Earth", ["a planet with rings", "a cloud of dust", "a moon"], "A constellation is **a star pattern seen from Earth**."],
    ["Why do we see different constellations in winter and summer?", "Earth moves around the Sun during the year", ["stars turn off", "the Moon blocks them", "stars move every night"], "Our view changes as **Earth orbits the Sun**."],
    ["Which star is closest to Earth?", "the Sun", ["Polaris", "Sirius", "Proxima Centauri"], "The **Sun** is our closest star."],
    ["Why can't we see stars during the day?", "the Sun's light makes the sky too bright", ["stars go away in the day", "stars are asleep", "clouds always cover them"], "Bright sunlight scattered in the sky **hides the fainter stars**."],
    ["What color are the hottest stars?", "blue-white", ["red", "orange", "brown"], "The hottest stars glow **blue-white**; cooler stars are red."],
  ]),
  "g5-earthmotion": QB("# Earth's motions\n\nEarth **rotates** (spins) on its **axis** once every **24 hours**. Rotation causes **day and night** and makes the Sun, Moon and stars appear to move across the sky.\n\nEarth **revolves** (orbits) around the Sun once every **365¼ days**: one year.\n\nThe Moon orbits Earth about once a month.\n\nAs Earth turns, the length and direction of shadows change through the day.", "Rotate = spin (a day). Revolve = orbit (a year).", [
    ["What causes day and night?", "Earth rotating on its axis", ["Earth orbiting the Sun", "the Moon blocking the Sun", "the Sun turning off"], "Day and night come from **Earth's rotation**."],
    ["How long does Earth take to rotate once?", "about 24 hours", ["about 1 hour", "about 1 month", "about 365 days"], "One rotation takes **about 24 hours**."],
    ["How long does Earth take to orbit the Sun once?", "about 365 days", ["24 hours", "30 days", "10 years"], "One orbit takes **about 365 days**, a year."],
    ["What is Earth's spinning on its axis called?", "rotation", ["revolution", "reflection", "erosion"], "Spinning is **rotation**."],
    ["What is Earth's trip around the Sun called?", "revolution", ["rotation", "eclipse", "condensation"], "Orbiting is **revolution**."],
    ["About how long does the Moon take to orbit Earth?", "about a month", ["a day", "a year", "an hour"], "The Moon orbits Earth in **about a month**."],
    ["Why does the Sun appear to rise and set?", "Earth rotates", ["the Sun orbits Earth each day", "the Moon pushes it", "clouds move it"], "The Sun only appears to move because **Earth rotates**."],
    ["Your shadow points west in the morning. Where is the Sun?", "in the east", ["in the west", "straight overhead", "in the north"], "Shadows point away from the Sun, so the Sun is **in the east**."],
  ]),
  "g5-gravity": QB("# Gravity\n\n**Gravity** is a pull between any two objects that have mass. Earth's gravity pulls everything toward its **center**, which we call 'down'.\n\nThat is why a ball falls down whether you are in Canada or Australia: down always points toward Earth's center.\n\nGravity keeps us on the ground, holds the Moon in orbit around Earth and keeps Earth in orbit around the Sun. Bigger masses pull harder.", "Gravity pulls objects toward Earth's center.", [
    ["Which way does Earth's gravity pull objects?", "toward Earth's center", ["toward the North Pole", "toward the Sun", "upward"], "Gravity pulls **toward Earth's center**."],
    ["A child in Australia drops a ball. Which way does it fall?", "down, toward Earth's center", ["up into the sky", "sideways", "it floats"], "Everywhere on Earth, 'down' points **toward the center**."],
    ["What keeps the Moon in orbit around Earth?", "Earth's gravity", ["wind", "magnetism", "sunlight"], "**Earth's gravity** holds the Moon in orbit."],
    ["What keeps Earth in orbit around the Sun?", "the Sun's gravity", ["Earth's magnetism", "the Moon", "air pressure"], "**The Sun's gravity** holds Earth in orbit."],
    ["Which has stronger gravity at its own surface, the Sun or Earth?", "the Sun", ["Earth", "they are exactly the same"], "The **Sun** has far more mass: the pull at its surface is about 28 times Earth's."],
    ["Why do astronauts float inside the space station?", "they are falling around Earth together with the station", ["there is no gravity in space at all", "they wear special shoes", "the station is magnetic"], "They are in free fall, **falling around Earth with the station**; gravity is still there."],
    ["What would happen to a thrown ball with no gravity?", "it would keep going in a straight line", ["it would fall faster", "it would come right back", "it would stop in midair at once"], "Without gravity a moving ball would **keep going in a straight line**."],
    ["Does gravity act on objects without touching them?", "yes, it pulls from a distance", ["no, it only works by touching", "only on Tuesdays"], "**Yes**: gravity pulls without contact."],
  ]),
  "g5-protect": QB("# Protecting Earth's resources\n\nPeople use land, water, air and living things to meet their needs, and that can harm the environment.\n\nCommunities protect resources by:\n- **Conserving** water and energy,\n- **Reducing pollution** with cleaner cars and factories,\n- **Protecting habitats** in parks and reserves,\n- **Recycling** materials and composting food waste,\n- **Planting trees** to hold soil and clean the air.", "Which choice protects air, water, land or living things?", [
    ["Which action reduces air pollution?", "walking or biking instead of driving", ["burning trash", "idling a car engine", "using more coal"], "**Walking or biking** produces no exhaust."],
    ["How do national parks help the environment?", "they protect habitats from development", ["they cut down forests", "they pollute rivers", "they build factories"], "Parks **protect habitats**."],
    ["Why do farmers plant rows of trees beside fields?", "to block wind and hold soil in place", ["to make the soil salty", "to scare away rain", "to speed erosion"], "Trees **block wind and hold soil**, reducing erosion."],
    ["Which choice conserves water?", "fixing a leaky faucet", ["washing a car every day", "watering a lawn at noon", "long showers"], "**Fixing leaks** saves a lot of water."],
    ["What is composting?", "turning food scraps into rich soil", ["burning leaves", "burying plastic", "throwing food in rivers"], "Composting **turns scraps into rich soil** instead of landfill trash."],
    ["Why are wetlands worth protecting?", "they filter water and shelter wildlife", ["they cause floods", "they are useless", "they make air dirty"], "Wetlands **filter water, soak up floods and shelter wildlife**."],
    ["Which energy source causes the least air pollution?", "wind turbines", ["coal power", "oil heaters", "diesel generators"], "**Wind turbines** make electricity without burning fuel."],
    ["What does recycling paper save?", "trees, water and energy", ["nothing", "only plastic", "rocks"], "Recycled paper **saves trees, water and energy**."],
  ]),
  "g6-seasons": QB("# What causes the seasons?\n\nEarth's axis is **tilted about 23.5°**. As Earth orbits the Sun, the tilt stays pointed the same way in space.\n\n- When your hemisphere is **tilted toward** the Sun, sunlight hits more directly and days are longer: **summer**.\n- When it is **tilted away**, sunlight is spread out and days are shorter: **winter**.\n\nSeasons are **not** caused by Earth's distance from the Sun. In fact, Earth is closest to the Sun in early January, during the Northern Hemisphere's winter! The hemispheres have opposite seasons.", "Tilt changes how direct the sunlight is and how long the days are.", [
    ["What causes Earth's seasons?", "the tilt of Earth's axis", ["Earth's changing distance from the Sun", "the Moon's phases", "the Sun getting hotter and cooler"], "Seasons come from **the tilt of Earth's axis**."],
    ["When the Northern Hemisphere is tilted toward the Sun, what season does it have?", "summer", ["winter", "fall", "spring"], "Tilted toward the Sun means **summer**."],
    ["It is summer in the United States. What season is it in Australia?", "winter", ["summer", "spring", "fall"], "The hemispheres have opposite seasons, so Australia has **winter**."],
    ["About how many degrees is Earth's axis tilted?", "23.5°", ["0°", "45°", "90°"], "Earth's axis is tilted about **23.5°**."],
    ["Why is summer warmer?", "sunlight strikes more directly and days are longer", ["Earth is much closer to the Sun", "the Sun is bigger in summer", "the Moon reflects more heat"], "**More direct sunlight and longer days** heat the ground more."],
    ["Is Earth closest to the Sun in July?", "no, it is closest in early January", ["yes, that is why July is hot", "Earth's distance never changes"], "Earth is closest in **early January**, so distance is not the cause."],
    ["What is the longest day of the year called?", "the summer solstice", ["the winter solstice", "the spring equinox", "the autumn equinox"], "The **summer solstice** has the most daylight."],
    ["On an equinox, how do day and night compare?", "they are about equal everywhere", ["day is twice as long", "night is twice as long", "there is no night"], "On an equinox day and night are **about 12 hours each**."],
  ]),
  "g6-fronts": QB("# Air masses and fronts\n\nAn **air mass** is a huge body of air with similar temperature and humidity throughout. Air masses form over oceans (moist) or land (dry), and near the poles (cold) or tropics (warm).\n\nA **front** is the boundary where two air masses meet.\n- **Cold front**: cold air pushes under warm air and forces it up fast. Brings thunderstorms, then cooler, clearer weather.\n- **Warm front**: warm air slides up over cold air. Brings long, steady rain or drizzle, then warmer weather.\n- **Stationary front**: neither moves; days of clouds and rain.\n\n**High pressure** usually brings clear skies; **low pressure** usually brings clouds and storms.", "Cold fronts are fast and stormy; warm fronts are slow and drizzly; high pressure is fair.", [
    ["What is the boundary between two air masses called?", "a front", ["a jet stream", "an isobar", "a trench"], "Where air masses meet is a **front**."],
    ["What weather does a cold front usually bring?", "thunderstorms, then cooler weather", ["weeks of drizzle", "a heat wave", "no change"], "Cold fronts bring **storms, then cooler air**."],
    ["What weather does a warm front usually bring?", "steady rain, then warmer weather", ["sudden hail then snow", "a tornado every time", "colder weather"], "Warm fronts bring **long, steady rain, then warmth**."],
    ["What weather does high pressure usually bring?", "clear, calm skies", ["storms", "heavy snow", "hurricanes"], "Sinking air in high pressure gives **clear skies**."],
    ["An air mass forms over a warm ocean. What is it like?", "warm and moist", ["cold and dry", "cold and moist", "warm and dry"], "Over warm water the air becomes **warm and moist**."],
    ["An air mass forms over northern Canada in winter. What is it like?", "cold and dry", ["warm and moist", "hot and humid", "warm and dry"], "Over cold land the air becomes **cold and dry**."],
    ["Which instrument shows that pressure is falling before a storm?", "a barometer", ["a rain gauge", "a wind vane", "a hygrometer"], "A **barometer** measures air pressure."],
    ["What do we call a front that does not move for days?", "a stationary front", ["an occluded front", "a cold front", "a dry line"], "A **stationary front** stalls in place."],
  ]),
  "g7-cells": QB("# Cell theory\n\nThe **cell theory** says:\n1. All living things are made of one or more cells.\n2. The cell is the basic unit of structure and function in living things.\n3. All cells come from pre-existing cells.\n\n**Unicellular** organisms (bacteria, amoebas, yeast) are one cell that does everything. **Multicellular** organisms (plants, animals) have many specialized cells organized into tissues, organs and systems.\n\nMost cells are too small to see without a **microscope**; Robert Hooke first named 'cells' in 1665 after looking at cork.", "Remember the three parts of the cell theory.", [
    ["What is the basic unit of life?", "the cell", ["the atom", "the organ", "the tissue"], "The **cell** is the basic unit of structure and function in living things."],
    ["Where do new cells come from?", "from existing cells dividing", ["from nonliving matter", "from air", "from sunlight"], "All cells come **from pre-existing cells**."],
    ["Which organism is unicellular?", "an amoeba", ["a tree", "a dog", "a mushroom"], "An **amoeba** is a single cell."],
    ["Which tool did scientists need to discover cells?", "the microscope", ["the telescope", "the thermometer", "the compass"], "Cells were discovered with the **microscope**."],
    ["Who first used the word 'cell' after looking at cork?", "Robert Hooke", ["Isaac Newton", "Charles Darwin", "Marie Curie"], "**Robert Hooke** named cells in 1665."],
    ["What is a group of similar cells working together called?", "a tissue", ["an organ system", "an organism", "an organelle"], "Similar cells form a **tissue**."],
    ["Which is true of every living thing?", "it is made of at least one cell", ["it has a nucleus", "it can make its own food", "it has many cells"], "Every living thing is **made of at least one cell**."],
    ["Why can multicellular organisms grow so large?", "their cells specialize and work together", ["their cells are huge", "they have no cells", "they eat more cells"], "Many **specialized cells work together** in tissues and organs."],
  ]),
  "g7-rockcycle": QB("# The rock cycle\n\nRocks change from one type to another in the **rock cycle**, driven by Earth's internal heat and by the Sun (weather and water).\n\n- **Weathering and erosion** break rocks into sediment and carry it away.\n- **Deposition, compaction and cementation** turn sediment into **sedimentary** rock.\n- **Heat and pressure** turn any rock into **metamorphic** rock.\n- **Melting** makes magma; **cooling and crystallization** turn it into **igneous** rock.\n\nThere is no single path: any rock can become any other type.", "Name the process that changes one type into the next.", [
    ["Which process turns magma into igneous rock?", "cooling and crystallization", ["compaction and cementation", "weathering", "evaporation"], "Magma becomes igneous rock by **cooling and crystallizing**."],
    ["Which processes turn sediment into sedimentary rock?", "compaction and cementation", ["melting and cooling", "heat and pressure", "evaporation and condensation"], "Sediment is pressed (**compaction**) and glued (**cementation**)."],
    ["What turns sedimentary rock into metamorphic rock?", "heat and pressure", ["cooling", "erosion", "deposition"], "**Heat and pressure** change rock without melting it."],
    ["What happens to rock that melts completely?", "it becomes magma", ["it becomes sediment", "it becomes a fossil", "it disappears"], "Melted rock is **magma**."],
    ["Which process breaks rocks into sediment?", "weathering", ["cementation", "crystallization", "compaction"], "**Weathering** breaks rock apart."],
    ["Can igneous rock become sedimentary rock?", "yes, after weathering, erosion and deposition", ["no, never", "only if it melts first", "only on the Moon"], "**Yes**: weathered pieces of igneous rock can form sedimentary rock."],
    ["What powers the melting and metamorphism in the rock cycle?", "Earth's internal heat", ["moonlight", "wind", "ocean tides"], "**Earth's internal heat** drives melting and metamorphism."],
    ["What powers weathering and erosion at the surface?", "energy from the Sun driving weather and water", ["Earth's magnetic field", "radioactive rocks only", "the Moon's gravity only"], "**Sun-driven weather and water** weather and erode rock."],
  ]),
  "g8-genes": QB("# Genes and traits\n\nTraits are controlled by **genes**, sections of DNA on chromosomes. You get one copy (**allele**) of each gene from each parent.\n\n- A **dominant** allele (capital letter, B) shows its trait even if only one copy is present.\n- A **recessive** allele (lowercase, b) shows only when there are two copies (bb).\n- **Genotype**: the alleles (BB, Bb, bb). **Phenotype**: the trait you see (brown or blue).\n- **Homozygous**: two identical alleles (BB or bb). **Heterozygous**: two different alleles (Bb).", "Capital = dominant. Two lowercase letters are needed to show a recessive trait.", [
    ["What is an allele?", "one version of a gene", ["a type of cell", "a whole chromosome", "a protein"], "An **allele** is one version of a gene."],
    ["What is the genotype of a heterozygous individual?", "Bb", ["BB", "bb", "B"], "Heterozygous means two different alleles: **Bb**."],
    ["Which genotype shows the recessive trait?", "bb", ["BB", "Bb"], "A recessive trait needs two recessive alleles: **bb**."],
    ["What do we call the trait you can observe?", "phenotype", ["genotype", "allele", "chromosome"], "The visible trait is the **phenotype**."],
    ["How many alleles for each gene do you get from each parent?", "one", ["two", "none", "four"], "You get **one** allele from each parent."],
    ["Bb and BB plants both have purple flowers. Why?", "B is dominant, so one copy shows purple", ["b is dominant", "flowers ignore genes", "both are bb"], "**B is dominant**, so one copy is enough."],
    ["Where are genes found?", "on chromosomes in the nucleus", ["in the cell wall", "in the blood plasma only", "in the cytoplasm only"], "Genes are on **chromosomes in the nucleus**."],
    ["What does homozygous mean?", "two identical alleles", ["two different alleles", "no alleles", "three alleles"], "Homozygous means **two identical alleles** (BB or bb)."],
    ["Which scientist's pea plant experiments founded genetics?", "Gregor Mendel", ["Charles Darwin", "Louis Pasteur", "Galileo"], "**Gregor Mendel** studied pea plants in the 1860s."],
  ]),
  "g8-selection": QB("# Natural selection\n\nCharles Darwin explained how species change over time by **natural selection**:\n\n1. **Variation**: individuals in a population differ in their traits.\n2. **Inheritance**: many traits are passed from parents to offspring.\n3. **Overproduction**: more offspring are born than can survive.\n4. **Selection**: individuals with helpful traits survive and reproduce more.\n\nOver many generations, helpful traits become more common. Individuals do not evolve; **populations** do.", "Who survives and reproduces more, and why?", [
    ["Which individuals are most likely to survive and reproduce?", "those with traits best suited to their environment", ["the largest individuals always", "the oldest individuals", "random ones only"], "Natural selection favors **traits suited to the environment**."],
    ["What must exist in a population for natural selection to work?", "variation in inherited traits", ["identical individuals", "no predators", "unlimited food"], "Selection needs **heritable variation**."],
    ["Who proposed the theory of evolution by natural selection?", "Charles Darwin", ["Gregor Mendel", "Isaac Newton", "Albert Einstein"], "**Charles Darwin** (with Alfred Russel Wallace)."],
    ["What evolves over time: an individual or a population?", "a population", ["an individual", "neither"], "**Populations** evolve; individuals cannot change their genes."],
    ["Moths on soot-darkened trees: which color survives better?", "dark moths", ["light moths", "both equally"], "Birds spot light moths on dark bark, so **dark moths** survive more."],
    ["Why do bacteria become resistant to antibiotics?", "resistant bacteria survive and multiply", ["antibiotics teach bacteria", "bacteria choose to change", "antibiotics make bacteria stronger directly"], "**Resistant bacteria survive and multiply** while others die."],
    ["Why do most species produce many more offspring than survive?", "resources are limited, so offspring compete", ["parents want a big family", "predators need food", "it has no effect"], "**Limited resources** mean not all offspring survive."],
    ["Can a giraffe pass on a longer neck it stretched during its life?", "no, acquired changes are not inherited", ["yes, always", "only to sons"], "Stretching does not change genes, so **it is not inherited**."],
  ]),
  "g8-evidence": QB("# Evidence for evolution\n\nSeveral independent lines of evidence show that species are related and have changed over time.\n\n- **Fossils**: deeper rock layers hold older and often simpler life forms; transitional fossils show changes.\n- **Homologous structures**: the same bone pattern in a human arm, a whale flipper and a bat wing shows common ancestry.\n- **Vestigial structures**: reduced parts with little use, such as whale hip bones.\n- **Embryology**: early embryos of related animals look alike.\n- **DNA**: closely related species have more similar DNA.", "Similarity in structure, development or DNA points to common ancestry.", [
    ["A human arm, a whale flipper and a bat wing share the same bones. What are these?", "homologous structures", ["analogous structures", "vestigial structures", "fossils"], "Same bones, different uses: **homologous structures**."],
    ["Small hip bones in whales are an example of what?", "vestigial structures", ["homologous structures", "transitional fossils", "mutations"], "Reduced, nearly unused parts are **vestigial structures**."],
    ["Which evidence compares the order of bases in genes?", "DNA comparisons", ["fossil dating", "embryology", "anatomy"], "**DNA comparisons** compare gene sequences."],
    ["Older fossils are usually found where?", "in deeper rock layers", ["in higher rock layers", "only in igneous rock", "on the surface"], "Lower layers are older: **deeper layers**."],
    ["Wings of a bird and a butterfly have the same job but different structures. What are they?", "analogous structures", ["homologous structures", "vestigial structures", "identical genes"], "Same function, different origin: **analogous structures**."],
    ["What does Tiktaalik, a fish with leg-like fins, show?", "a transition from water to land animals", ["that fish can fly", "that dinosaurs swam", "nothing"], "It is a **transitional fossil** between fish and four-legged animals."],
    ["Humans share more DNA with chimpanzees than with mice. What does this suggest?", "humans and chimps share a more recent common ancestor", ["mice are older than humans", "chimps evolved from humans", "DNA is random"], "More DNA similarity means **a more recent common ancestor**."],
    ["Why do embryos of fish, chickens and humans look similar early on?", "they share a common ancestor", ["they are the same species", "by coincidence", "they eat the same food"], "Similar development reflects **common ancestry**."],
  ]),
  "g8-tides": QB("# Tides and eclipses\n\n**Tides** are mainly caused by the **Moon's gravity** pulling on Earth's oceans, making two bulges of water. Most coasts get two high tides and two low tides about every 24 hours 50 minutes.\n\n**Spring tides** (biggest range) happen at new and full moon, when the Sun and Moon line up. **Neap tides** (smallest range) happen at the quarter moons.\n\nA **solar eclipse** happens when the Moon passes between the Sun and Earth (only at new moon). A **lunar eclipse** happens when Earth's shadow falls on the Moon (only at full moon).", "Line up the Sun, Earth and Moon in your head.", [
    ["What mainly causes ocean tides?", "the Moon's gravity", ["wind", "Earth's magnetism", "ocean currents"], "Tides are mainly caused by **the Moon's gravity**."],
    ["How many high tides do most coasts get each day?", "2", ["1", "4", "0"], "Most coasts get **2** high tides about every 25 hours."],
    ["What is lined up during a solar eclipse?", "Sun, Moon, Earth (Moon in the middle)", ["Sun, Earth, Moon (Earth in the middle)", "Earth, Sun, Moon", "nothing is lined up"], "In a solar eclipse **the Moon is between the Sun and Earth**."],
    ["What is lined up during a lunar eclipse?", "Sun, Earth, Moon (Earth in the middle)", ["Sun, Moon, Earth (Moon in the middle)", "Moon, Sun, Earth", "nothing is lined up"], "In a lunar eclipse **Earth is in the middle**, shadowing the Moon."],
    ["During which moon phase can a solar eclipse happen?", "new moon", ["full moon", "first quarter", "waning gibbous"], "The Moon is between Sun and Earth only at **new moon**."],
    ["During which moon phase can a lunar eclipse happen?", "full moon", ["new moon", "third quarter", "waxing crescent"], "Earth is between Sun and Moon only at **full moon**."],
    ["When do spring tides (the largest tidal range) occur?", "at new and full moon", ["only in spring", "at the quarter moons", "only during eclipses"], "Spring tides happen when Sun and Moon line up: **new and full moon**."],
    ["When do neap tides (the smallest tidal range) occur?", "at first and third quarter moon", ["at full moon", "at new moon", "only in winter"], "At the **quarter moons** the Sun and Moon pull at right angles."],
    ["Why doesn't a solar eclipse happen every month?", "the Moon's orbit is tilted compared with Earth's", ["the Moon stops moving", "the Sun is too small", "clouds block it"], "The Moon's **tilted orbit** usually passes above or below the Sun-Earth line."],
  ]),
  "g9-transport": QB("# Moving things across membranes\n\nThe cell membrane is **selectively permeable**: some substances cross easily, others need help.\n\n**Passive transport** needs no energy; substances move from high to low concentration (down their gradient):\n- **Diffusion**: small molecules such as O₂ and CO₂ slip through.\n- **Osmosis**: diffusion of **water** across a membrane.\n- **Facilitated diffusion**: channel or carrier proteins help ions and glucose across.\n\n**Active transport** uses energy (ATP) to move substances from low to high concentration, as the sodium-potassium pump does. Large particles enter by **endocytosis** and leave by **exocytosis**.\n\nIn a **hypotonic** solution water rushes into a cell; in a **hypertonic** solution water leaves it; in an **isotonic** solution there is no net movement.", "High to low = passive. Low to high = active (needs ATP).", [
    ["What is the diffusion of water across a membrane called?", "osmosis", ["active transport", "endocytosis", "phagocytosis"], "Water diffusion is **osmosis**."],
    ["Which kind of transport requires ATP?", "active transport", ["diffusion", "osmosis", "facilitated diffusion"], "Moving against the gradient needs energy: **active transport**."],
    ["In passive transport, substances move from...", "high to low concentration", ["low to high concentration", "only into the nucleus", "nowhere"], "Passive transport goes **from high to low concentration**."],
    ["A red blood cell is placed in pure water. What happens?", "water enters and the cell may burst", ["water leaves and the cell shrinks", "nothing happens", "the cell turns green"], "Pure water is hypotonic, so **water enters and the cell may burst**."],
    ["A plant cell is placed in very salty water. What happens?", "water leaves and the cell shrinks from its wall", ["water enters and it bursts", "nothing happens", "it grows larger"], "Salty water is hypertonic, so **water leaves the cell**."],
    ["What do channel proteins provide for facilitated diffusion?", "a passage for specific molecules down their gradient", ["energy from ATP", "a way to move against the gradient", "food for the cell"], "Channels give **a passage for specific molecules**, still moving downhill."],
    ["How does a white blood cell engulf a bacterium?", "endocytosis (phagocytosis)", ["exocytosis", "osmosis", "diffusion"], "Engulfing particles is **endocytosis**."],
    ["What does the sodium-potassium pump do?", "uses ATP to pump Na⁺ out and K⁺ in", ["lets water in freely", "makes glucose", "moves oxygen by diffusion"], "It **uses ATP to move 3 Na⁺ out and 2 K⁺ in**, against their gradients."],
    ["What does 'selectively permeable' mean?", "some substances can cross and others cannot", ["nothing can cross", "everything can cross", "only water can cross"], "**Some substances cross, others cannot.**"],
  ]),
  "g9-cycles": QB("# Matter cycles\n\n**Carbon cycle**: plants take in CO₂ by photosynthesis; living things release it by respiration; decomposition and burning (combustion) return carbon to the air; oceans absorb CO₂; fossil fuels store ancient carbon. Burning fossil fuels moves stored carbon into the atmosphere faster than it is removed.\n\n**Nitrogen cycle**: air is about 78% nitrogen gas (N₂), but most organisms cannot use it. **Nitrogen-fixing bacteria** (in soil and in legume root nodules) and lightning turn N₂ into ammonia and nitrates. Plants absorb nitrates; animals eat plants; decomposers return ammonia; **denitrifying bacteria** return N₂ to the air.\n\n**Water cycle**: evaporation, transpiration, condensation, precipitation, runoff and infiltration.", "Follow the atom: which process moves it from one place to the next?", [
    ["Which process removes carbon dioxide from the air?", "photosynthesis", ["respiration", "combustion", "decomposition"], "**Photosynthesis** pulls CO₂ out of the air."],
    ["Which process releases carbon stored in fossil fuels?", "combustion (burning)", ["photosynthesis", "nitrogen fixation", "transpiration"], "**Burning** fossil fuels releases ancient carbon as CO₂."],
    ["What do nitrogen-fixing bacteria do?", "convert nitrogen gas into forms plants can use", ["release nitrogen gas into the air", "make oxygen", "eat nitrogen"], "They **turn N₂ into ammonia/nitrates** plants can absorb."],
    ["About what percent of air is nitrogen gas?", "78%", ["21%", "1%", "50%"], "Air is about **78%** nitrogen."],
    ["What do denitrifying bacteria do?", "return nitrogen gas to the atmosphere", ["fix nitrogen in roots", "make proteins", "produce carbon dioxide only"], "Denitrifiers **return N₂ to the air**."],
    ["How do animals get nitrogen?", "by eating plants or other animals", ["by breathing it in", "by drinking water", "from sunlight"], "Animals get nitrogen **by eating** proteins from plants or animals."],
    ["Water vapor released from plant leaves is called...", "transpiration", ["condensation", "infiltration", "precipitation"], "Plants release water vapor by **transpiration**."],
    ["Which large reservoir absorbs much of the extra carbon dioxide people release?", "the oceans", ["the Moon", "glaciers", "volcanoes"], "**Oceans** absorb a large share of extra CO₂, which makes seawater more acidic."],
    ["Which plants host nitrogen-fixing bacteria in root nodules?", "legumes such as beans and peas", ["pine trees", "mosses", "cacti"], "**Legumes** host nitrogen-fixing bacteria in nodules."],
  ]),
  "g9-homeostasis": QB("# Homeostasis\n\n**Homeostasis** is keeping the body's internal conditions stable: temperature near 37 °C, blood glucose, water balance, blood pH and oxygen levels.\n\nMost control uses **negative feedback**: a change triggers a response that reverses it.\n- Too hot → sweating and widening skin blood vessels → cooler.\n- Too cold → shivering and narrowing blood vessels → warmer.\n- Blood sugar high → pancreas releases **insulin** → cells take up glucose. Blood sugar low → **glucagon** → liver releases glucose.\n\n**Positive feedback** amplifies a change and is rarer: contractions during childbirth, blood clotting.", "Negative feedback reverses a change back toward the set point.", [
    ["What is homeostasis?", "keeping internal conditions stable", ["growing larger", "making new cells", "digesting food"], "Homeostasis is **keeping internal conditions stable**."],
    ["What does the body do when it is too hot?", "sweats", ["shivers", "releases glucagon", "stops breathing"], "**Sweating** cools the body as sweat evaporates."],
    ["What does the body do when it is too cold?", "shivers", ["sweats", "widens skin blood vessels", "drinks water"], "**Shivering** muscles produce heat."],
    ["Which hormone lowers blood sugar?", "insulin", ["glucagon", "adrenaline", "thyroxine"], "**Insulin** lowers blood glucose."],
    ["Which hormone raises blood sugar?", "glucagon", ["insulin", "melatonin", "ADH"], "**Glucagon** raises blood glucose."],
    ["What kind of feedback reverses a change?", "negative feedback", ["positive feedback", "no feedback"], "**Negative feedback** reverses a change."],
    ["Which is an example of positive feedback?", "contractions increasing during childbirth", ["sweating when hot", "insulin after a meal", "shivering when cold"], "Childbirth contractions **amplify** themselves: positive feedback."],
    ["What is normal human body temperature?", "about 37 °C", ["about 25 °C", "about 42 °C", "about 30 °C"], "Normal body temperature is **about 37 °C** (98.6 °F)."],
    ["Which organ releases insulin and glucagon?", "the pancreas", ["the liver", "the heart", "the stomach"], "The **pancreas** releases both."],
  ]),
  "g10-immune": QB("# The immune system\n\nThe body defends itself in layers.\n\n1. **Barriers**: skin, mucus, stomach acid, tears.\n2. **Innate (nonspecific) defenses**: inflammation, fever, and white blood cells such as phagocytes that engulf invaders.\n3. **Adaptive (specific) defenses**: **B cells** make **antibodies** that bind specific **antigens**; **T cells** kill infected cells and coordinate the response. **Memory cells** remember the invader, so a second infection is fought off faster.\n\n**Vaccines** expose the immune system to a harmless form or piece of a pathogen so memory cells form without illness. **Antibiotics** kill bacteria but not viruses.", "Barriers first, then general defenders, then specific B and T cells with memory.", [
    ["What is the body's first line of defense?", "skin and mucous membranes", ["antibodies", "T cells", "fever"], "**Skin and mucus** keep most germs out."],
    ["Which cells make antibodies?", "B cells", ["red blood cells", "platelets", "neurons"], "**B cells** (plasma cells) make antibodies."],
    ["What is an antigen?", "a molecule the immune system recognizes as foreign", ["a kind of antibody", "a white blood cell", "a vitamin"], "An **antigen** is a marker the immune system recognizes."],
    ["How do vaccines protect you?", "they cause memory cells to form without illness", ["they kill all bacteria", "they are antibiotics", "they replace white blood cells"], "Vaccines **train the immune system** to make memory cells."],
    ["Why don't antibiotics cure the flu?", "the flu is caused by a virus", ["the flu is a bacterium", "antibiotics only work on fungi", "the flu is not an infection"], "Antibiotics target bacteria, and the flu is **a virus**."],
    ["What do phagocytes do?", "engulf and digest invaders", ["make antibodies", "carry oxygen", "clot blood"], "Phagocytes **engulf and digest invaders**."],
    ["Why is a second infection by the same germ usually milder?", "memory cells respond faster", ["the germ gets weaker", "skin gets thicker", "antibiotics remain"], "**Memory cells** launch a quick response."],
    ["Which cells destroy body cells infected by viruses?", "cytotoxic (killer) T cells", ["B cells", "red blood cells", "platelets"], "**Killer T cells** destroy infected cells."],
    ["What is a fever's main benefit?", "it slows germ growth and speeds immune responses", ["it kills all viruses instantly", "it has no benefit", "it makes antibodies"], "A fever **slows many pathogens and speeds the immune response**."],
  ]),
  "g11-tectonics": QB("# Evidence for plate tectonics\n\nAlfred Wegener proposed **continental drift** in 1912. The modern theory of **plate tectonics** is backed by several lines of evidence:\n\n- **Fitting coastlines**: South America and Africa fit like puzzle pieces.\n- **Matching fossils** (such as the freshwater reptile *Mesosaurus* and the land reptile *Lystrosaurus*) and **rock layers** on continents now separated by oceans.\n- **Ancient climates**: glacier scratches in now-tropical places; coal in Antarctica.\n- **Sea-floor spreading**: rock is youngest at mid-ocean ridges and gets older with distance, and its **magnetic stripes** are symmetric on both sides.\n- **Earthquake and volcano patterns** outline plate boundaries.\n\nPlates are moved by **mantle convection**, ridge push and slab pull.", "Which observation can only be explained if continents moved?", [
    ["Who first proposed continental drift?", "Alfred Wegener", ["Charles Darwin", "James Hutton", "Isaac Newton"], "**Alfred Wegener** proposed it in 1912."],
    ["Where is the youngest ocean-floor rock found?", "at mid-ocean ridges", ["near continents", "in trenches", "at the poles"], "New crust forms at **mid-ocean ridges**."],
    ["What do symmetric magnetic stripes on either side of a ridge show?", "sea-floor spreading", ["continental collision", "meteorite impacts", "ocean currents"], "Mirror-image stripes show **new crust spreading** from the ridge."],
    ["Fossils of the same land reptile are found in Africa and South America. Why is this evidence?", "the continents were once joined", ["the reptile swam the Atlantic", "it is a coincidence", "the fossils were moved by people"], "A small land reptile could not cross an ocean: **the continents were joined**."],
    ["What was the supercontinent of about 300-200 million years ago called?", "Pangaea", ["Atlantis", "Gondwana only", "Laurasia only"], "The supercontinent was **Pangaea**."],
    ["What mainly drives plate motion?", "mantle convection, ridge push and slab pull", ["the Moon's gravity", "wind", "ocean waves"], "**Mantle convection, ridge push and slab pull** move plates."],
    ["Coal deposits in Antarctica suggest what?", "Antarctica was once warmer and covered in plants", ["coal forms in ice", "penguins made coal", "Antarctica has always been icy"], "Coal forms from plants, so Antarctica was **once warm and forested**."],
    ["Why did many scientists first reject Wegener's idea?", "he could not explain what force moved continents", ["he had no fossils", "the coasts did not fit", "he was not a scientist"], "He lacked a **mechanism** for the movement."],
  ]),
  "g11-greenhouse": QB("# The greenhouse effect and climate change\n\nSunlight warms Earth's surface, which gives off **infrared** radiation (heat). **Greenhouse gases**, such as water vapor, carbon dioxide (CO₂), methane (CH₄) and nitrous oxide (N₂O), absorb and re-emit some of that infrared, keeping the planet about 33 °C warmer than it would otherwise be.\n\nSince the Industrial Revolution, burning fossil fuels and clearing forests have raised atmospheric CO₂ from about 280 ppm to over 420 ppm, enhancing the greenhouse effect. Effects include rising average temperatures, melting glaciers and ice sheets, sea-level rise, more intense heat waves and ocean acidification.\n\n**Mitigation** cuts emissions (renewable energy, efficiency); **adaptation** prepares for changes (sea walls, drought-tolerant crops).", "Greenhouse gases absorb outgoing infrared heat.", [
    ["What kind of radiation do greenhouse gases absorb?", "infrared (heat) given off by Earth", ["visible light from the Sun only", "X-rays", "radio waves"], "They absorb **infrared** radiation emitted by Earth's surface."],
    ["Which human activity adds the most CO₂ to the atmosphere?", "burning fossil fuels", ["breathing", "recycling", "planting trees"], "**Burning fossil fuels** is the largest source."],
    ["Without any greenhouse effect, Earth would be...", "much colder", ["much hotter", "exactly the same", "without gravity"], "The natural greenhouse effect keeps Earth **about 33 °C warmer**."],
    ["About how high is atmospheric CO₂ today?", "over 420 ppm", ["about 280 ppm", "about 10 ppm", "about 5,000 ppm"], "CO₂ is now **over 420 ppm**, up from about 280 ppm before industry."],
    ["What happens to the ocean as it absorbs more CO₂?", "it becomes more acidic", ["it becomes more basic", "it freezes", "it becomes fresh water"], "Dissolved CO₂ forms carbonic acid: **ocean acidification**."],
    ["Which is a mitigation strategy?", "switching to renewable energy", ["building a sea wall", "planting drought-tolerant crops", "moving uphill"], "Mitigation **reduces emissions**, as renewable energy does."],
    ["Which is an adaptation strategy?", "building sea walls against higher tides", ["using solar panels", "driving electric cars", "cutting methane leaks"], "Adaptation **prepares for impacts**, like sea walls."],
    ["Which gas is about 25-30 times stronger than CO₂ as a greenhouse gas over 100 years?", "methane", ["oxygen", "nitrogen", "argon"], "**Methane** traps far more heat per molecule."],
    ["What causes sea level to rise as the climate warms?", "melting land ice and warming water expanding", ["melting floating sea ice only", "more rain on land", "the Moon moving closer"], "**Melting land ice and thermal expansion** raise sea level."],
  ]),
  "g11-exploration": QB("# Exploring space\n\nKey moments in space exploration:\n- 1957: the Soviet Union launches **Sputnik 1**, the first artificial satellite.\n- 1961: **Yuri Gagarin** becomes the first human in space; 1963: **Valentina Tereshkova** is the first woman in space.\n- 1969: **Apollo 11** lands on the Moon; Neil Armstrong is first to walk there.\n- 1990: the **Hubble Space Telescope** launches. 2021: the **James Webb Space Telescope** launches to study the universe in infrared.\n- Since 2000, the **International Space Station** has had people aboard continuously.\n- **Voyager 1** (launched 1977) became the first spacecraft to reach interstellar space in 2012.\n- 2021: the **Perseverance** rover lands on Mars, and its helicopter **Ingenuity** makes the first powered flight on another planet.", "Match the mission or person to the 'first'.", [
    ["What was the first artificial satellite?", "Sputnik 1", ["Apollo 11", "Hubble", "Voyager 1"], "**Sputnik 1** launched in 1957."],
    ["Who was the first human in space?", "Yuri Gagarin", ["Neil Armstrong", "Buzz Aldrin", "John Glenn"], "**Yuri Gagarin** orbited Earth in 1961."],
    ["Which mission first landed people on the Moon?", "Apollo 11", ["Apollo 13", "Gemini 4", "Sputnik 2"], "**Apollo 11** landed in 1969."],
    ["Who was the first woman in space?", "Valentina Tereshkova", ["Sally Ride", "Mae Jemison", "Svetlana Savitskaya"], "**Valentina Tereshkova** flew in 1963."],
    ["Which telescope launched in 2021 to observe mainly in infrared?", "the James Webb Space Telescope", ["the Hubble Space Telescope", "Kepler", "Sputnik"], "**JWST** launched in December 2021."],
    ["Which spacecraft was the first to reach interstellar space?", "Voyager 1", ["New Horizons", "Pioneer 10", "Perseverance"], "**Voyager 1** crossed into interstellar space in 2012."],
    ["What did the Ingenuity helicopter achieve on Mars?", "the first powered flight on another planet", ["the first Mars landing", "the first Moon walk", "the first satellite"], "Ingenuity made **the first powered, controlled flight on another planet** (2021)."],
    ["Why are telescopes like Hubble placed in space?", "to avoid blurring and absorption by Earth's atmosphere", ["to be closer to stars", "because it is warmer", "to save money"], "Space telescopes **avoid atmospheric blurring and absorption**."],
    ["How long has the ISS been continuously crewed?", "since 2000", ["since 1969", "since 1957", "since 2020"], "People have lived aboard **since November 2000**."],
  ]),
  "g12-cosmology": QB("# Galaxies and the universe\n\nThe **Milky Way** is a barred spiral galaxy of a few hundred billion stars; the Sun is about 26,000 light-years from its center. Galaxies come in spiral, elliptical and irregular shapes, and there are hundreds of billions of them.\n\nThe **Big Bang** theory says the universe began about **13.8 billion years ago** in a hot, dense state and has been expanding ever since. Evidence:\n- **Redshift**: light from distant galaxies is stretched to longer wavelengths; farther galaxies recede faster (Hubble's law).\n- The **cosmic microwave background**: faint radiation left over from the early universe, found everywhere in the sky.\n- The observed abundance of hydrogen and helium matches predictions.\n\nMost of the universe's mass-energy seems to be **dark matter** and **dark energy**, which we cannot see directly.", "Expansion, leftover radiation and light elements all point to a hot, dense beginning.", [
    ["About how old is the universe?", "13.8 billion years", ["4.6 billion years", "6,000 years", "100 billion years"], "The universe is about **13.8 billion years** old."],
    ["What kind of galaxy is the Milky Way?", "a barred spiral galaxy", ["an elliptical galaxy", "an irregular galaxy", "a ring of planets"], "The Milky Way is a **barred spiral**."],
    ["What does the redshift of distant galaxies show?", "they are moving away and the universe is expanding", ["they are moving toward us", "they are cooling", "they are made of iron"], "Redshift shows **galaxies receding as space expands**."],
    ["What is the cosmic microwave background?", "leftover radiation from the early universe", ["microwaves from cell phones", "light from the Sun", "radio signals from aliens"], "The CMB is **leftover radiation from the hot early universe**."],
    ["About how old is the solar system?", "4.6 billion years", ["13.8 billion years", "1 million years", "400 billion years"], "The solar system formed about **4.6 billion years** ago."],
    ["What is the nearest large galaxy to the Milky Way?", "the Andromeda Galaxy", ["the Sun", "Proxima Centauri", "the Crab Nebula"], "**Andromeda**, about 2.5 million light-years away."],
    ["What makes up most of the universe's matter?", "dark matter", ["stars", "planets", "black holes"], "**Dark matter** outweighs ordinary matter about 5 to 1."],
    ["What does Hubble's law say?", "farther galaxies recede faster", ["closer galaxies recede faster", "all galaxies are still", "galaxies orbit Earth"], "Recession speed grows with distance: **farther galaxies recede faster**."],
    ["Which two elements formed in the first minutes after the Big Bang?", "hydrogen and helium", ["carbon and oxygen", "iron and gold", "silicon and nitrogen"], "**Hydrogen and helium** (and a little lithium) formed first."],
  ]),
  "g12-sustain": QB("# Sustainability\n\n**Sustainability** means meeting today's needs without compromising future generations' ability to meet theirs.\n\nKey ideas:\n- **Carrying capacity**: the largest population an environment can support long term.\n- **Ecological footprint**: the land and water area needed to supply a person's resources and absorb their waste.\n- **Tragedy of the commons**: shared resources (fisheries, groundwater, air) get overused when each user gains individually.\n- **Biodiversity** gives ecosystem services: pollination, clean water, soil formation, climate regulation.\n- Tools: protected areas, sustainable harvest limits, renewable energy, circular economies (reuse and recycle), and restoring habitats.", "Does the choice keep the resource available for the future?", [
    ["What does sustainability mean?", "meeting present needs without harming future generations' ability to meet theirs", ["using resources as fast as possible", "never using resources", "only recycling plastic"], "Sustainability **balances present and future needs**."],
    ["What is carrying capacity?", "the largest population an environment can support long term", ["the weight a truck can carry", "the number of species on Earth", "the birth rate"], "Carrying capacity is **the maximum sustainable population**."],
    ["What is an ecological footprint?", "the area needed to supply a person's resources and absorb their waste", ["a fossil footprint", "the size of a shoe", "a wildlife trail"], "It measures **land and water needed** per person."],
    ["Overfishing a shared ocean is an example of what?", "the tragedy of the commons", ["carrying capacity", "succession", "symbiosis"], "Shared resources overused by individuals: **tragedy of the commons**."],
    ["Which is an ecosystem service?", "bees pollinating crops", ["building a highway", "mining coal", "landfill trash"], "**Pollination** is a free service from nature."],
    ["What is a sustainable yield in fishing?", "catching no more than the population can replace", ["catching every fish", "fishing only on weekends", "fishing with bigger nets"], "A sustainable yield **does not exceed replacement**."],
    ["Why is biodiversity important for ecosystems?", "it makes them more stable and resilient", ["it makes them weaker", "it has no effect", "it reduces oxygen"], "Diverse ecosystems are **more stable and resilient**."],
    ["What is a circular economy?", "an economy that keeps materials in use through reuse and recycling", ["an economy based on circles", "a system that burns all waste", "a single-use product system"], "It **keeps materials in use** instead of throwing them away."],
  ]),
};

/* =============================================================== ordered sequences */
// items in true order; cycle: true if the sequence loops; vis: "lifecycle" | "layers" | "planets" (visual with one hidden item)
const SQ = (title, items, ask, why, lesson, extra = {}) => ({ title, items: items.map((x) => (Array.isArray(x) ? { n: x[0], e: x[1] } : { n: x })), ask, why, lesson, ...extra });
const LC_LESSON = "# Life cycles\n\nA **life cycle** is the set of stages a living thing goes through: it begins life, grows, becomes an adult, and makes new young. Then the cycle starts again.\n\n- **Frog**: egg → tadpole (swims, breathes with gills) → froglet (grows legs, tail shrinks) → adult frog.\n- **Butterfly**: egg → caterpillar (larva) → chrysalis (pupa) → adult butterfly.\n- **Chicken**: egg → chick → young chicken → adult chicken.\n- **Bean plant**: seed → sprout → young plant → adult plant with flowers, which make new seeds.\n\nBabies of some animals look like small adults; others change shape completely (metamorphosis).";
export const SEQ = {
  frog: SQ("a frog's life cycle", [["egg", "🥚"], ["tadpole", "🐟"], ["froglet", "🦎"], ["adult frog", "🐸"]], "Put the stages of a frog's life cycle in order.", "A frog starts as an egg, hatches into a tadpole, grows legs as a froglet, and becomes an adult frog.", LC_LESSON, { cycle: true, vis: "lifecycle" }),
  butterfly: SQ("a butterfly's life cycle", [["egg", "🥚"], ["caterpillar", "🐛"], ["chrysalis", "🫘"], ["butterfly", "🦋"]], "Put the stages of a butterfly's life cycle in order.", "A butterfly goes egg → caterpillar (larva) → chrysalis (pupa) → adult butterfly.", LC_LESSON, { cycle: true, vis: "lifecycle" }),
  chicken: SQ("a chicken's life cycle", [["egg", "🥚"], ["chick", "🐣"], ["young chicken", "🐥"], ["adult chicken", "🐔"]], "Put the stages of a chicken's life cycle in order.", "A chicken hatches from an egg as a chick, grows into a young chicken, then an adult that lays eggs.", LC_LESSON, { cycle: true, vis: "lifecycle" }),
  bean: SQ("a bean plant's life cycle", [["seed", "🫘"], ["sprout", "🌱"], ["young plant", "🌿"], ["flowering plant", "🌼"]], "Put the stages of a bean plant's life cycle in order.", "A seed sprouts, grows into a young plant, then a flowering adult plant that makes new seeds.", LC_LESSON, { cycle: true, vis: "lifecycle" }),
  ladybug: SQ("a ladybug's life cycle", [["egg", "🥚"], ["larva", "🐛"], ["pupa", "🫘"], ["adult ladybug", "🐞"]], "Put the stages of a ladybug's life cycle in order.", "Ladybugs go through complete metamorphosis: egg → larva → pupa → adult.", LC_LESSON, { cycle: true, vis: "lifecycle" }),
  grasshopper: SQ("a grasshopper's life cycle", [["egg", "🥚"], ["nymph", "🦗"], ["adult grasshopper", "🦗"]], "Put the stages of a grasshopper's life cycle in order.", "Grasshoppers go through incomplete metamorphosis: egg → nymph → adult.", LC_LESSON, { cycle: true, vis: "lifecycle" }),
  human: SQ("a human's life cycle", [["baby", "👶"], ["child", "🧒"], ["teenager", "🧑"], ["adult", "🧑‍🦱"], ["older adult", "🧓"]], "Put the stages of a human life in order, youngest first.", "People grow from baby to child to teenager to adult to older adult.", LC_LESSON, { vis: "lifecycle" }),
  seaturtle: SQ("a sea turtle's life cycle", [["egg", "🥚"], ["hatchling", "🐢"], ["juvenile", "🐢"], ["adult sea turtle", "🐢"]], "Put the stages of a sea turtle's life cycle in order.", "Sea turtles hatch from eggs on beaches, grow from hatchlings to juveniles at sea, and return as adults to lay eggs.", LC_LESSON, { cycle: true, vis: "lifecycle" }),
  seasons: SQ("the seasons", [["spring", "🌷"], ["summer", "☀️"], ["fall", "🍂"], ["winter", "❄️"]], "Put the seasons in order, starting with spring.", "The seasons repeat: spring, summer, fall, winter, then spring again.", "# The seasons\n\nThe four seasons come in the same order every year: **spring** 🌷, **summer** ☀️, **fall** 🍂 and **winter** ❄️. After winter, spring comes back again: it is a cycle.\n\nIn spring plants sprout, summer is the warmest, in fall leaves drop, and winter is the coldest.", { cycle: true, vis: "lifecycle" }),
  planets: SQ("the planets", PLANETS.map((p) => [p.name, p.e]), "Put these planets in order from the Sun, closest first.", "From the Sun outward: Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune.", "# Planets in order\n\nThe eight planets, in order from the Sun: **Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune**.\n\nA sentence to remember them: **M**y **V**ery **E**ager **M**other **J**ust **S**erved **U**s **N**achos.\n\nThe first four are small rocky planets. After the asteroid belt come the four giants. Pluto, beyond Neptune, is a dwarf planet.", { vis: "planets" }),
  planetSize: SQ("planet sizes", ["Jupiter", "Saturn", "Uranus", "Neptune", "Earth", "Venus", "Mars", "Mercury"], "Put these planets in order of size, largest first.", "By diameter: Jupiter > Saturn > Uranus > Neptune > Earth > Venus > Mars > Mercury.", "# Planet sizes\n\nFrom largest to smallest diameter: **Jupiter, Saturn, Uranus, Neptune, Earth, Venus, Mars, Mercury**.\n\nJupiter is about 11 times as wide as Earth. Uranus is just a little wider than Neptune, and Venus is just a little smaller than Earth. Mercury is only a bit bigger than our Moon."),
  water: SQ("the water cycle", [["evaporation", "☀️"], ["condensation", "☁️"], ["precipitation", "🌧️"], ["collection", "🌊"]], "Put the steps of the water cycle in order, starting with evaporation.", "The Sun evaporates water; the vapor cools and condenses into clouds; water falls as precipitation; it collects in oceans, lakes and the ground, then evaporates again.", "# The water cycle\n\nEarth's water moves in a never-ending cycle powered by the Sun.\n\n1. **Evaporation**: the Sun heats water, which rises as invisible water vapor. Plants also give off water vapor (transpiration).\n2. **Condensation**: the vapor cools high up and turns into tiny droplets that form clouds.\n3. **Precipitation**: droplets join until they are heavy enough to fall as rain, snow, sleet or hail.\n4. **Collection**: water gathers in oceans, lakes, rivers and underground, then evaporates again.", { cycle: true, vis: "lifecycle" }),
  digestion: SQ("the digestive path", ["mouth", "esophagus", "stomach", "small intestine", "large intestine"], "Put the organs in the order food passes through them.", "Food goes mouth → esophagus → stomach → small intestine → large intestine.", "# The path of food\n\n1. **Mouth**: teeth chew and saliva starts digesting starch.\n2. **Esophagus**: muscles squeeze food down to the stomach.\n3. **Stomach**: churns food with acid and enzymes.\n4. **Small intestine**: finishes digestion and absorbs nutrients into the blood (with help from the liver and pancreas).\n5. **Large intestine**: absorbs water; what is left leaves the body as waste."),
  levels: SQ("levels of organization", ["cell", "tissue", "organ", "organ system", "organism"], "Put the levels of organization in order, smallest first.", "Cells form tissues, tissues form organs, organs form organ systems, and systems make up an organism.", "# Levels of organization\n\nMulticellular living things are organized in levels:\n\n**cell** → **tissue** → **organ** → **organ system** → **organism**\n\nFor example, muscle cells form muscle tissue; muscle, nerve and other tissues form the heart (an organ); the heart and blood vessels form the circulatory system; and all the systems together make a person."),
  ecolevels: SQ("levels of ecology", ["organism", "population", "community", "ecosystem", "biome", "biosphere"], "Put these levels of ecology in order, smallest first.", "Organism → population (one species) → community (all species) → ecosystem (plus nonliving parts) → biome → biosphere.", "# Levels of ecology\n\n- **Organism**: one individual.\n- **Population**: all members of one species in an area.\n- **Community**: all the populations of different species in an area.\n- **Ecosystem**: a community plus its nonliving surroundings (water, soil, air).\n- **Biome**: a large region of similar ecosystems (e.g. tundra).\n- **Biosphere**: every part of Earth where life exists."),
  taxonomy: SQ("taxonomic ranks", ["domain", "kingdom", "phylum", "class", "order", "family", "genus", "species"], "Put the taxonomic ranks in order, broadest first.", "Domain, kingdom, phylum, class, order, family, genus, species (memory aid: Dear King Philip Came Over For Good Soup).", "# Classification ranks\n\nScientists classify life in nested ranks from broadest to most specific:\n\n**domain → kingdom → phylum → class → order → family → genus → species**\n\nMemory aid: **D**ear **K**ing **P**hilip **C**ame **O**ver **F**or **G**ood **S**oup.\n\nEach organism has a two-part scientific name (**binomial nomenclature**): genus + species, such as *Homo sapiens*. The genus is capitalized, the species is not, and both are written in italics."),
  mitosis: SQ("the phases of mitosis", ["prophase", "metaphase", "anaphase", "telophase"], "Put the phases of mitosis in order.", "Prophase (chromosomes condense), metaphase (line up in the middle), anaphase (sister chromatids pull apart), telophase (two new nuclei form).", "# Mitosis\n\nBefore dividing, a cell copies its DNA during **interphase**. Then mitosis divides the nucleus:\n\n1. **Prophase**: chromosomes condense and become visible; the spindle forms; the nuclear envelope breaks down.\n2. **Metaphase**: chromosomes line up across the middle of the cell.\n3. **Anaphase**: sister chromatids are pulled apart to opposite ends.\n4. **Telophase**: nuclear envelopes form around the two sets of chromosomes.\n\n**Cytokinesis** then splits the cytoplasm, giving two genetically identical daughter cells. Memory aid: **PMAT**."),
  atmosphere: SQ("the layers of the atmosphere", ["troposphere", "stratosphere", "mesosphere", "thermosphere", "exosphere"], "Put the layers of the atmosphere in order, starting at the ground.", "From the ground up: troposphere, stratosphere, mesosphere, thermosphere, exosphere.", "# Layers of the atmosphere\n\nFrom Earth's surface upward:\n\n1. **Troposphere** (0 to about 12 km): all weather happens here; it gets colder with height.\n2. **Stratosphere** (to about 50 km): contains the **ozone layer**, which absorbs harmful ultraviolet light; jets cruise near its base.\n3. **Mesosphere** (to about 85 km): the coldest layer, where most meteors burn up.\n4. **Thermosphere** (to about 600 km): very thin but very hot air; auroras glow here and the International Space Station orbits here.\n5. **Exosphere**: the outermost layer, fading into space.", { vis: "layers", bottomUp: true }),
  earthlayers: SQ("Earth's layers", ["crust", "mantle", "outer core", "inner core"], "Put Earth's layers in order from the surface to the center.", "Crust, mantle, liquid outer core, solid inner core.", "# Inside Earth\n\n1. **Crust**: the thin, rocky outer layer we live on (5-70 km thick).\n2. **Mantle**: the thickest layer, hot rock that flows very slowly (about 2,900 km thick).\n3. **Outer core**: **liquid** iron and nickel; its flowing metal makes Earth's magnetic field.\n4. **Inner core**: **solid** iron and nickel, as hot as the Sun's surface but kept solid by enormous pressure.\n\nScientists learned about these layers by studying how earthquake waves travel through Earth.", { vis: "layers" }),
  eras: SQ("geologic time", ["Precambrian", "Paleozoic Era", "Mesozoic Era", "Cenozoic Era"], "Put these spans of geologic time in order, oldest first.", "Precambrian (most of Earth's history), then the Paleozoic, Mesozoic and Cenozoic Eras.", "# Geologic time\n\nEarth is about **4.6 billion years** old. Geologists divide its history using rock layers and fossils.\n\n- **Precambrian** (4.6 billion to 539 million years ago): almost 90% of Earth's history; mostly single-celled life.\n- **Paleozoic Era** (539 to 252 million years ago): 'old life'; the Cambrian explosion, first fish, land plants, amphibians and reptiles. It ended with the largest mass extinction.\n- **Mesozoic Era** (252 to 66 million years ago): 'middle life', the age of dinosaurs; first mammals, birds and flowering plants. It ended with an asteroid impact.\n- **Cenozoic Era** (66 million years ago to now): 'new life', the age of mammals; humans appear very recently."),
  periods: SQ("geologic periods", ["Cambrian", "Ordovician", "Silurian", "Devonian", "Carboniferous", "Permian", "Triassic", "Jurassic", "Cretaceous", "Paleogene", "Neogene", "Quaternary"], "Put these geologic periods in order, oldest first.", "Cambrian, Ordovician, Silurian, Devonian, Carboniferous, Permian (Paleozoic); Triassic, Jurassic, Cretaceous (Mesozoic); Paleogene, Neogene, Quaternary (Cenozoic).", "# Geologic periods\n\nThe eras are split into periods, oldest first:\n\n- **Paleozoic**: Cambrian, Ordovician, Silurian, Devonian (age of fishes), Carboniferous (coal swamps), Permian.\n- **Mesozoic**: Triassic, Jurassic, Cretaceous.\n- **Cenozoic**: Paleogene, Neogene, Quaternary (ice ages and modern humans).\n\nPeriod boundaries often mark mass extinctions or big changes in the fossil record."),
  moon: SQ("the phases of the Moon", ["new moon", "waxing crescent", "first quarter", "waxing gibbous", "full moon", "waning gibbous", "third quarter", "waning crescent"], "Put the phases of the Moon in order, starting with the new moon.", "New → waxing crescent → first quarter → waxing gibbous → full → waning gibbous → third quarter → waning crescent → new again.", "# Moon phases\n\nThe Moon does not make light; we see the half lit by the Sun. As the Moon orbits Earth (about 29.5 days from new moon to new moon), we see different amounts of that lit half.\n\n**new moon → waxing crescent → first quarter → waxing gibbous → full moon → waning gibbous → third quarter → waning crescent**\n\n*Waxing* means growing; *waning* means shrinking. *Crescent* is less than half lit; *gibbous* is more than half.", { cycle: true }),
  starSun: SQ("the life of a Sun-like star", ["nebula", "protostar", "main-sequence star", "red giant", "planetary nebula", "white dwarf"], "Put the stages in the life of a Sun-like star in order.", "Nebula → protostar → main-sequence star → red giant → planetary nebula → white dwarf.", "# Life cycle of stars\n\nStars are born in **nebulae**, clouds of gas and dust. Gravity pulls clumps together into a **protostar**; when its core gets hot enough to fuse hydrogen into helium, it becomes a **main-sequence star**, where it spends most of its life.\n\n**Sun-like stars** later swell into **red giants**, puff off their outer layers as a **planetary nebula**, and leave a hot, dense **white dwarf**.\n\n**Massive stars** become **red supergiants** and explode as **supernovae**, leaving a **neutron star** or, for the most massive, a **black hole**."),
  starBig: SQ("the life of a massive star", ["nebula", "protostar", "main-sequence star", "red supergiant", "supernova"], "Put the stages in the life of a massive star in order.", "Nebula → protostar → main-sequence star → red supergiant → supernova (leaving a neutron star or black hole).", "# Life cycle of massive stars\n\nA star more than about eight times the Sun's mass burns through its fuel quickly. After its main-sequence life it becomes a **red supergiant**, fusing heavier and heavier elements up to iron. When the core can no longer support itself, it collapses and the star explodes as a **supernova**, scattering heavy elements into space. The leftover core becomes a **neutron star** or a **black hole**."),
  spectral: SQ("star types by temperature", ["O (blue)", "B (blue-white)", "A (white)", "F (yellow-white)", "G (yellow, like the Sun)", "K (orange)", "M (red)"], "Put these star types in order from hottest to coolest.", "Spectral classes from hottest to coolest: O, B, A, F, G, K, M.", "# Star colors and temperatures\n\nA star's color tells its surface temperature. Hot stars glow blue; cool stars glow red. Astronomers sort stars into **spectral classes** from hottest to coolest:\n\n**O** (blue, over 30,000 K) → **B** → **A** (white) → **F** → **G** (yellow; the Sun is about 5,800 K) → **K** (orange) → **M** (red, under 3,500 K).\n\nOn the Hertzsprung-Russell diagram, temperature runs along the bottom and brightness up the side; most stars, including the Sun, lie on the **main sequence**."),
  bloodflow: SQ("the path of blood", ["right atrium", "right ventricle", "lungs", "left atrium", "left ventricle", "aorta"], "Put these in the order blood flows, starting from blood returning from the body.", "Body → right atrium → right ventricle → lungs (pick up oxygen) → left atrium → left ventricle → aorta → body.", "# Blood flow through the heart\n\nThe heart has four chambers and pumps blood on two loops.\n\n1. Oxygen-poor blood from the body enters the **right atrium**.\n2. It passes to the **right ventricle**, which pumps it to the **lungs** to drop off CO₂ and pick up O₂.\n3. Oxygen-rich blood returns to the **left atrium**.\n4. The **left ventricle**, the strongest chamber, pumps it out through the **aorta** to the body.\n\nValves keep blood flowing one way."),
  airway: SQ("the path of air", ["nose", "pharynx", "larynx", "trachea", "bronchi", "bronchioles", "alveoli"], "Put the structures in the order air passes through them when you breathe in.", "Nose → pharynx → larynx → trachea → bronchi → bronchioles → alveoli.", "# The path of air\n\nWhen you inhale, air passes through the **nose** (warmed, moistened, filtered), the **pharynx** (throat), the **larynx** (voice box), the **trachea** (windpipe), two **bronchi**, branching **bronchioles**, and finally millions of tiny air sacs called **alveoli**. There, oxygen diffuses into the capillaries and carbon dioxide diffuses out."),
  succession: SQ("primary succession", ["bare rock", "lichens", "mosses", "grasses and small plants", "shrubs", "trees"], "Put the stages of primary succession in order.", "Bare rock → lichens (pioneer species) → mosses → grasses → shrubs → trees (a climax community).", "# Ecological succession\n\n**Succession** is the gradual change in the species of a community over time.\n\n**Primary succession** starts on bare rock with no soil (after a lava flow or a glacier retreats). **Pioneer species** such as lichens break rock down and begin forming soil; then come mosses, grasses, shrubs and finally trees.\n\n**Secondary succession** happens where soil remains (after a fire or an abandoned farm) and is much faster."),
  respstages: SQ("cellular respiration", ["glycolysis", "pyruvate oxidation", "Krebs cycle", "electron transport chain"], "Put the stages of aerobic cellular respiration in order.", "Glycolysis → pyruvate oxidation → Krebs (citric acid) cycle → electron transport chain.", "# Stages of cellular respiration\n\n1. **Glycolysis** (cytoplasm): glucose → 2 pyruvate, net 2 ATP and 2 NADH.\n2. **Pyruvate oxidation** (mitochondrial matrix): each pyruvate → acetyl-CoA + CO₂ + NADH.\n3. **Krebs cycle** (matrix): acetyl groups are oxidized to CO₂, making ATP, NADH and FADH₂.\n4. **Electron transport chain** (inner membrane): electrons from NADH and FADH₂ power proton pumping; ATP synthase makes most of the ATP; O₂ accepts electrons and forms water."),
  sedrock: SQ("forming sedimentary rock", ["weathering", "erosion", "deposition", "compaction", "cementation"], "Put the steps that form sedimentary rock in order.", "Rock is weathered, sediment is eroded and deposited, then compacted and cemented into rock.", "# How sedimentary rock forms\n\n1. **Weathering** breaks rock into sediment.\n2. **Erosion** carries the sediment away.\n3. **Deposition** drops it in layers, often in water.\n4. **Compaction**: the weight of new layers squeezes out water and presses grains together.\n5. **Cementation**: dissolved minerals glue the grains into solid rock."),
  protein: SQ("protein synthesis", ["DNA in the nucleus", "transcription makes mRNA", "mRNA moves to a ribosome", "translation reads codons", "a protein folds"], "Put the steps of making a protein in order.", "DNA is transcribed into mRNA, which travels to a ribosome, where translation builds the chain that folds into a protein.", "# From gene to protein\n\n1. A gene's **DNA** sits in the nucleus.\n2. **Transcription**: RNA polymerase copies the gene into **mRNA**.\n3. The mRNA leaves the nucleus and attaches to a **ribosome**.\n4. **Translation**: tRNAs bring amino acids that match each three-base **codon**; the ribosome links them into a chain.\n5. The chain **folds** into a working protein."),
  mohs: SQ("Mohs hardness", MINERALS.map((x) => x.name), "Put these minerals in order from softest to hardest.", "Mohs scale, softest to hardest: talc, gypsum, calcite, fluorite, apatite, orthoclase feldspar, quartz, topaz, corundum, diamond.", "# The Mohs hardness scale\n\n**Hardness** is how well a mineral resists being scratched. The Mohs scale ranks ten minerals from 1 (softest) to 10 (hardest):\n\n1 talc, 2 gypsum, 3 calcite, 4 fluorite, 5 apatite, 6 orthoclase feldspar, 7 quartz, 8 topaz, 9 corundum, 10 diamond.\n\nA mineral scratches anything softer than itself. Handy tools: a fingernail is about 2.5, a copper coin about 3.5, and a steel nail or glass about 5.5."),
};

/* =============================================================== food chains */
const F = (n, e) => ({ n, e });
export const CHAINS = [
  [F("grass", "🌱"), F("grasshopper", "🦗"), F("frog", "🐸"), F("snake", "🐍"), F("hawk", "🦅")],
  [F("grass", "🌱"), F("rabbit", "🐇"), F("fox", "🦊")],
  [F("grass", "🌱"), F("zebra", "🦓"), F("lion", "🦁")],
  [F("seeds", "🌾"), F("mouse", "🐁"), F("snake", "🐍"), F("owl", "🦉")],
  [F("phytoplankton", "🟢"), F("krill", "🦐"), F("penguin", "🐧"), F("leopard seal", "🦭")],
  [F("algae", "🟢"), F("tadpole", "🐸"), F("small fish", "🐟"), F("heron", "🐦")],
  [F("oak leaves", "🍂"), F("caterpillar", "🐛"), F("songbird", "🐦"), F("hawk", "🦅")],
  [F("kelp", "🌿"), F("sea urchin", "🟣"), F("sea otter", "🦦")],
  [F("phytoplankton", "🟢"), F("zooplankton", "🦐"), F("small fish", "🐟"), F("tuna", "🐟"), F("shark", "🦈")],
  [F("cactus", "🌵"), F("beetle", "🪲"), F("lizard", "🦎"), F("hawk", "🦅")],
  [F("clover", "☘️"), F("deer", "🦌"), F("wolf", "🐺")],
  [F("berries", "🫐"), F("chipmunk", "🐿️"), F("weasel", "🐾"), F("owl", "🦉")],
];
const ROLE = ["producer", "primary consumer", "secondary consumer", "tertiary consumer", "quaternary consumer"];

/* =============================================================== generic generators */

const G = {};

G["sl.table"] = {
  lesson: (p = {}) => (SPECS[p.spec] ? SPECS[p.spec].lesson : ""),
  gen(r, level, p = {}) {
    const S = SPECS[p.spec];
    const T = BANKS[S.table];
    const vl = S.vl || ((v) => String(v));
    const rl = S.rl || ((o) => String(o[S.key]));
    const valsOf = (o) => arr(o[S.prop]).filter((v) => !p.vals || p.vals.includes(v));
    const all = T.filter((o) => (!S.filter || S.filter(o)) && valsOf(o).length && (!p.rows || p.rows(o)));
    const maxLv = level + (p.lvShift || 0);
    let rows = all.filter((o) => (o.lv || 1) <= maxLv);
    if (rows.length < 4) rows = all;
    const universe = uniq(all.flatMap(valsOf));
    const lacks = (o, v) => !has(o, S.prop, v);
    const n = Math.min(nOpts(level, p.easy), universe.length);
    let forms = (p.forms || S.forms || ["which", "pick", "tf", "multi", "type"]).filter((f) => S.q[f]);
    let avail = forms.filter((f) => f === "which" || f === "pick" || (f === "tf" && level >= 2) || (f === "multi" && level >= 4) || (f === "type" && level >= 4 && S.typeable && !p.easy));
    if (!avail.length) avail = forms.slice(0, 1);
    const form = r.pick(avail);
    const pic = (o) => (!S.noImg && o.e ? img(o.e) : "");
    const vis = (o) => (S.visual && !(S.noVisualFor || []).includes(form) ? S.visual(o) : null);
    const data = { spec: p.spec, table: S.table, key: S.key, prop: S.prop, form };
    const defs = (vs) => (S.vinfo ? vs.map((v) => S.vinfo(v)).filter(Boolean).join(" ") : "");

    if (form === "which" || form === "tf" || form === "type") {
      const pool = form === "type" ? rows.filter((o) => arr(o[S.prop]).length === 1) : rows;
      const o = r.pick(pool.length ? pool : rows);
      const v = r.pick(valsOf(o));
      const wrongVals = universe.filter((u) => lacks(o, u));
      const visual = vis(o);
      if (form === "which") {
        const P = choiceProblem(r, {
          q: pic(o) + S.q.which(o), correct: vl(v), wrongs: wrongVals.map(vl), n,
          hints: [S.hint], steps: [S.why(o), `So the answer is **${vl(v)}**.`], data: { ...data, row: o[S.key], val: v }, visual,
        });
        const d = defs(wrongVals.slice(0, 3).concat([v]).filter((x) => P.choices.includes(vl(x))));
        if (d && level >= 2) P.hints.splice(1, 0, d);
        return P;
      }
      if (form === "tf") {
        const truth = wrongVals.length ? r.chance() : true;
        const shown = truth ? v : r.pick(wrongVals);
        const p2 = {
          q: pic(o) + S.q.tf(o, shown), a: { kind: "choice", index: truth ? 0 : 1 }, choices: ["True", "False"], keypad: "choice",
          hints: [S.hint, ...(S.vinfo && S.vinfo(shown) ? [S.vinfo(shown)] : [])],
          steps: [S.why(o), `So the statement is **${truth ? "true" : "false"}**.`],
          data: { ...data, row: o[S.key], val: shown, truth, choices: ["True", "False"] },
        };
        if (visual) p2.visual = visual;
        return p2;
      }
      const accept = uniq([v, ...(S.accept ? S.accept(v) : [])].map(String));
      const p3 = {
        q: pic(o) + S.q.type(o), a: { kind: "text", accept, display: vl(v) }, keypad: "text",
        hints: [S.hint, `Choose from: ${universe.map(vl).join(", ")}.`],
        steps: [S.why(o), `So the answer is **${vl(v)}**.`], data: { ...data, row: o[S.key], val: v },
      };
      if (visual) p3.visual = visual;
      return p3;
    }
    // pick / multi: choose a value, then rows with and without it
    const cands = universe.filter((v) => rows.some((o) => has(o, S.prop, v)) && all.some((o) => lacks(o, v)));
    const v = r.pick(cands);
    const withV = rows.filter((o) => has(o, S.prop, v));
    let without = rows.filter((o) => lacks(o, v));
    if (without.length < n) without = all.filter((o) => lacks(o, v));
    // dedupe labels
    const seenL = new Set();
    const uniqRows = (list0) => list0.filter((o) => { const k = rl(o); if (seenL.has(k)) return false; seenL.add(k); return true; });
    if (form === "pick") {
      const c = r.pick(withV);
      seenL.add(rl(c));
      const wr = uniqRows(r.shuffle(without.slice())).slice(0, n - 1);
      const P = choiceProblem(r, {
        q: S.q.pick(v), correct: rl(c), wrongs: wr.map(rl), n,
        hints: [S.hint, ...(S.vinfo && S.vinfo(v) ? [S.vinfo(v)] : [])],
        steps: [S.why(c), ...wr.slice(0, 2).map(S.why), `So the answer is **${rl(c)}**.`],
        data: { ...data, val: v, row: c[S.key] },
      });
      P.data.rowKeys = P.choices.map((lab) => [c, ...wr].find((o) => rl(o) === lab)[S.key]);
      return P;
    }
    // multi
    const total = Math.min(n + 1, 6);
    const k = Math.max(1, Math.min(withV.length, r.int(1, Math.min(3, total - 1))));
    const good = uniqRows(r.shuffle(withV.slice())).slice(0, k);
    const bad = uniqRows(r.shuffle(without.slice())).slice(0, Math.max(1, total - good.length));
    const opts = r.shuffle([...good, ...bad]);
    const indices = opts.map((o, i) => (has(o, S.prop, v) ? i : -1)).filter((i) => i >= 0);
    return {
      q: S.q.multi(v), a: { kind: "multi", indices }, choices: opts.map(rl), keypad: "choice",
      hints: [S.hint, ...(S.vinfo && S.vinfo(v) ? [S.vinfo(v)] : []), `There ${indices.length === 1 ? "is **1** correct answer" : `are **${indices.length}** correct answers`}.`],
      steps: [...opts.map((o) => S.why(o)), `So the answers are: ${indices.map((i) => `**${rl(opts[i])}**`).join(", ")}.`],
      data: { ...data, val: v, rowKeys: opts.map((o) => o[S.key]), choices: opts.map(rl) },
    };
  },
};

G["sl.qa"] = {
  lesson: (p = {}) => (QA[p.bank] ? QA[p.bank].lesson : ""),
  gen(r, level, p = {}) {
    const B = QA[p.bank];
    const lim = level <= 2 ? Math.max(4, Math.ceil(B.items.length * 0.6)) : B.items.length;
    const idx = r.int(0, lim - 1);
    const it = B.items[idx];
    const n = Math.min(nOpts(level, p.easy), it.w.length + 1);
    return choiceProblem(r, {
      q: it.q, correct: it.a, wrongs: it.w, n, hints: [B.hint],
      steps: [it.why, `So the answer is **${it.a}**.`], data: { bank: p.bank, idx },
    });
  },
};

const seqLabel = (x) => (x.e ? `${x.e} ${x.n}` : x.n);
G["sl.order"] = {
  lesson: (p = {}) => (SEQ[p.seq] ? SEQ[p.seq].lesson : ""),
  gen(r, level, p = {}) {
    const S = SEQ[p.seq];
    const items = S.items, N = items.length;
    let forms = level <= 1 ? ["next"] : level === 2 ? ["next", "order"] : ["order", "order", "next", "before"];
    if (S.vis && level <= 3) forms = forms.concat(["missing", "missing"]);
    if (p.forms) forms = forms.filter((f) => p.forms.includes(f)).concat(p.forms.filter((f) => !forms.includes(f)).slice(0, 0));
    if (!forms.length) forms = p.forms || ["order"];
    const form = r.pick(forms);
    const data = { seq: p.seq, form };
    const why = S.why;
    if (form === "order") {
      const k = Math.min(N, L(level, [3, 3, 4, 5, 6]) + (p.extra || 0));
      const idxs = r.sample(items.map((_, i) => i), k).sort((a, b) => a - b);
      const shuffled = r.shuffle(idxs.slice());
      const choices = shuffled.map((i) => seqLabel(items[i]));
      const order = idxs.map((i) => shuffled.indexOf(i));
      let q = S.ask;
      if (S.cycle) q = q.replace(/,? starting with [^.]*\./, ".") + ` Start with **${items[idxs[0]].n}**.`;
      return {
        q, a: { kind: "order", order }, choices, keypad: "choice",
        hints: [`Which one comes first? ${S.cycle ? `It is ${items[idxs[0]].n}.` : "Then ask what comes right after it."}`, `The first two are **${items[idxs[0]].n}** and **${items[idxs[1]].n}**.`],
        steps: [why, `In order: ${idxs.map((i) => `**${items[i].n}**`).join(" → ")}.`],
        data: { ...data, idxs, shuffled },
      };
    }
    const n = Math.min(nOpts(level, p.easy), N - 1);
    if (form === "missing") {
      const i = r.int(0, N - 1);
      const visual = S.vis === "lifecycle" ? { type: "sci-lifecycle", stages: items.map((x) => ({ n: x.n, e: x.e || "" })), missing: i, cycle: !!S.cycle }
        : S.vis === "planets" ? { type: "sci-planets", hide: i }
        : { type: "sci-layers", layers: items.map((x) => x.n), hide: i, kind: p.seq };
      return choiceProblem(r, {
        q: `Look at the picture of ${S.title}. Which one belongs where the **?** is?`, correct: items[i].n,
        wrongs: items.filter((_, j) => j !== i).map((x) => x.n), n,
        hints: [`Look at what comes just before and just after the **?**.`], steps: [why, `So the missing one is **${items[i].n}**.`],
        data: { ...data, i }, visual,
      });
    }
    const last = S.cycle ? N : N - 1;
    if (form === "next") {
      const i = r.int(0, last - 1);
      const j = (i + 1) % N;
      return choiceProblem(r, {
        q: `In ${S.title}, what comes right **after** ${items[i].e ? items[i].e + " " : ""}**${items[i].n}**?`, correct: items[j].n,
        wrongs: items.filter((_, t) => t !== i && t !== j).map((x) => x.n), n,
        hints: [`Say the whole sequence from the start: ${items[0].n}, ${items[1].n}, ...`], steps: [why, `So **${items[j].n}** comes right after ${items[i].n}.`],
        data: { ...data, i, j },
      });
    }
    // before
    const i = r.int(S.cycle ? 0 : 1, N - 1);
    const j = (i - 1 + N) % N;
    return choiceProblem(r, {
      q: `In ${S.title}, what comes right **before** **${items[i].n}**?`, correct: items[j].n,
      wrongs: items.filter((_, t) => t !== i && t !== j).map((x) => x.n), n,
      hints: [`Say the sequence in order and stop just before ${items[i].n}.`], steps: [why, `So **${items[j].n}** comes right before ${items[i].n}.`],
      data: { ...data, i, j },
    });
  },
};

G["sl.foodChain"] = {
  lesson: "# Food chains\n\nA **food chain** shows who eats whom, and so how **energy** moves through an ecosystem. The arrows point **from the food to the eater**: grass → rabbit means the rabbit eats the grass and gets its energy.\n\n- **Producers** (plants, algae) make their own food from sunlight. Every food chain starts with a producer.\n- **Primary consumers** eat producers (herbivores).\n- **Secondary consumers** eat primary consumers; **tertiary consumers** eat secondary consumers.\n- The animal at the end, which nothing in the chain eats, is the **top predator**.\n- **Decomposers** break down dead things from every level.\n\nIf one link disappears, the animals that eat it lose food, and the living things it eats may increase.",
  gen(r, level, p = {}) {
    const pool = CHAINS.filter((c) => (level <= 2 ? c.length <= 4 : true));
    const ci = CHAINS.indexOf(r.pick(pool));
    const c = CHAINS[ci], N = c.length;
    const forms = L(level, [["producer", "top"], ["producer", "top", "eats", "eatenBy"], ["eats", "eatenBy", "role", "lose"], ["role", "lose", "order"], ["role", "order", "lose"]]);
    const form = r.pick(forms);
    const names = c.map((x) => x.n);
    const lab = (x) => `${x.e} ${x.n}`;
    const others = CHAINS.flat().map((x) => x.n).filter((x) => !names.includes(x));
    const n = Math.min(nOpts(level), N);
    const visual = { type: "sci-foodweb", nodes: c.map((x) => ({ n: x.n, e: x.e })), edges: c.slice(1).map((_, i) => [i, i + 1]) };
    const data = { chain: ci, form };
    const chainTxt = names.join(" → ");
    const why0 = `In this food chain (${chainTxt}), each arrow points from the food to the eater.`;
    const mk = (q, k, extraWrong = [], hints = []) => choiceProblem(r, {
      q, correct: names[k], wrongs: names.filter((_, t) => t !== k).concat(extraWrong), n,
      hints: hints.length ? hints : ["Arrows point from the food to the animal that eats it."],
      steps: [why0, `So the answer is **${names[k]}**.`], data: { ...data, k }, visual,
    });
    if (form === "producer") return mk("Which living thing in this food chain is the **producer**?", 0, [], ["A producer makes its own food from sunlight. It is always at the start of the chain."]);
    if (form === "top") return mk("Which animal in this food chain is the **top predator** (nothing in the chain eats it)?", N - 1, [], ["Find the animal with no arrow leaving it."]);
    if (form === "eats") {
      const k = r.int(1, N - 1);
      return mk(`In this food chain, what does the **${names[k]}** eat?`, k - 1, [], [`Find the arrow pointing **into** the ${names[k]}.`]);
    }
    if (form === "eatenBy") {
      const k = r.int(0, N - 2);
      return mk(`In this food chain, which animal eats the **${names[k]}**?`, k + 1, [], [`Find the arrow pointing **out of** the ${names[k]}.`]);
    }
    if (form === "lose") {
      const k = r.int(0, N - 2);
      return mk(`If all the **${names[k]}** in this food chain disappeared, which animal would lose its food first?`, k + 1, [], [`Who eats the ${names[k]}?`]);
    }
    if (form === "role") {
      const k = r.int(0, N - 1);
      const P = choiceProblem(r, {
        q: `What is the role of the **${names[k]}** in this food chain?`, correct: ROLE[k], wrongs: ROLE.slice(0, Math.max(N, 4)).filter((x) => x !== ROLE[k]).concat(["decomposer"]), n: Math.min(nOpts(level), 4),
        hints: ["Count from the start: the producer, then the primary consumer that eats it, then the secondary consumer..."],
        steps: [why0, `The ${names[k]} is link number ${k + 1}, so it is the **${ROLE[k]}**.`], data: { ...data, k, role: true }, visual,
      });
      return P;
    }
    // order (no visual: it would give the answer away)
    const sh = r.shuffle(c.map((_, i) => i));
    return {
      q: "Put this food chain in order, starting with the producer.", a: { kind: "order", order: c.map((_, i) => sh.indexOf(i)) },
      choices: sh.map((i) => lab(c[i])), keypad: "choice",
      hints: ["Start with the living thing that makes its own food.", `It starts with **${names[0]}**, eaten by the **${names[1]}**.`],
      steps: [`Energy flows from food to eater: ${chainTxt}.`], data: { ...data, sh },
    };
  },
};

/* =============================================================== numeric & procedural generators */

const tol = (x, t) => ({ kind: "num", value: x, tol: t });
const pct = (x) => `${fmt(x)}%`;

G["sl.magnify"] = {
  lesson: "# Microscope magnification\n\nA compound light microscope has two lenses: the **eyepiece (ocular)** lens, usually 10×, and an **objective** lens, often 4×, 10×, 40× or 100×.\n\n**Total magnification = eyepiece × objective.** A 10× eyepiece with a 40× objective magnifies 400 times.\n\nAn object's **apparent size** is its real size times the magnification. A cell 0.02 mm across seen at 400× looks 8 mm wide.\n\nTo find a missing lens, divide: objective = total ÷ eyepiece.",
  gen(r, level) {
    const ocs = level <= 2 ? [10] : [5, 10, 15, 20];
    const obs = [4, 10, 40, 100];
    const oc = r.pick(ocs), ob = r.pick(obs), tot = oc * ob;
    const mode = L(level, [["total"], ["total"], ["total", "objective"], ["objective", "ocular", "size"], ["size", "real"]]);
    const m = r.pick(mode);
    const data = { mode: m, oc, ob };
    if (m === "total") return { q: `A microscope has a **${oc}×** eyepiece and a **${ob}×** objective lens. What is the total magnification?`, a: num(tot), unit: "×", hints: ["Total magnification = eyepiece × objective."], steps: [`$${oc} \\times ${ob} = ${tot}$`, `The total magnification is **${tot}×**.`], data };
    if (m === "objective") return { q: `A microscope gives a total magnification of **${tot}×** with a **${oc}×** eyepiece. What is the power of the objective lens?`, a: num(ob), unit: "×", hints: ["Total = eyepiece × objective, so objective = total ÷ eyepiece."], steps: [`$${tot} \\div ${oc} = ${ob}$`, `The objective lens is **${ob}×**.`], data };
    if (m === "ocular") return { q: `A **${ob}×** objective gives a total magnification of **${tot}×**. What is the power of the eyepiece?`, a: num(oc), unit: "×", hints: ["Eyepiece = total ÷ objective."], steps: [`$${tot} \\div ${ob} = ${oc}$`, `The eyepiece is **${oc}×**.`], data };
    const real = r.pick([0.002, 0.005, 0.01, 0.02, 0.025, 0.05]);
    const app = roundTo(real * tot, 6);
    data.real = real; data.app = app;
    if (m === "size") return { q: `A cell is **${fmt(real)} mm** wide. How wide does it appear through a **${oc}×** eyepiece and **${ob}×** objective?`, a: num(app, { unit: "mm" }), unit: "mm", hints: ["First find the total magnification.", `Total = ${oc} × ${ob} = ${tot}. Then multiply the real size by it.`], steps: [`Total magnification $= ${oc} \\times ${ob} = ${tot}$.`, `Apparent size $= ${fmt(real)} \\times ${tot} = ${fmt(app)}$ mm.`], data };
    return { q: `Through a **${oc}×** eyepiece and **${ob}×** objective, a cell appears **${fmt(app)} mm** wide. What is its real width?`, a: num(real, { unit: "mm" }), unit: "mm", hints: ["Real size = apparent size ÷ total magnification.", `Total magnification is ${tot}.`], steps: [`Total $= ${oc} \\times ${ob} = ${tot}$.`, `Real size $= ${fmt(app)} \\div ${tot} = ${fmt(real)}$ mm.`], data };
  },
};

G["sl.pyramid"] = {
  lesson: "# Energy pyramids and the 10% rule\n\nEnergy enters an ecosystem when producers capture sunlight. When an animal eats, most of the food's energy is used for living (moving, keeping warm) or lost as heat; only about **10%** is stored in its body and passed to the next level.\n\nSo each **trophic level** has about one-tenth of the energy of the level below:\n\nproducers 10,000 kJ → primary consumers 1,000 kJ → secondary consumers 100 kJ → tertiary consumers 10 kJ.\n\nThis is why food chains rarely have more than four or five links, and why there are far fewer lions than zebras.",
  gen(r, level) {
    const E0 = r.pick(level <= 2 ? [1000, 10000, 100000] : [2000, 5000, 20000, 50000, 100000, 1000000, 300000]);
    const mode = r.pick(L(level, [["down"], ["down"], ["down", "up"], ["up", "percent", "down"], ["percent", "up", "down"]]));
    const maxK = L(level, [2, 3, 4, 4, 5]);
    const k = r.int(2, maxK);
    const Ek = roundTo(E0 * Math.pow(0.1, k - 1), 6);
    const lvName = ["producers", "primary consumers", "secondary consumers", "tertiary consumers", "quaternary consumers"];
    const levels = Array.from({ length: Math.max(k, 3) }, (_, i) => ({ n: lvName[i], val: roundTo(E0 * Math.pow(0.1, i), 6) }));
    const data = { mode, E0, k };
    const stepsDown = levels.slice(1, k).map((lv, i) => `${cap(lv.n)}: $${fmt(levels[i].val)} \\times 0.1 = ${fmt(lv.val)}$ kJ`);
    if (mode === "down") {
      const visual = { type: "sci-pyramid", levels: levels.map((lv, i) => ({ n: lv.n, val: i === 0 ? `${big(lv.val)} kJ` : i === k - 1 ? "?" : "" })) };
      return { q: `Producers in an ecosystem store **${big(E0)} kJ** of energy. Using the 10% rule, how much energy reaches the **${lvName[k - 1]}**?`, a: num(Ek, { unit: "kJ" }), unit: "kJ", visual, hints: ["Each level up keeps about 10% (one-tenth) of the energy.", `Multiply by 0.1 a total of ${k - 1} time${k > 2 ? "s" : ""}.`], steps: [...stepsDown, `So about **${fmt(Ek)} kJ** reaches the ${lvName[k - 1]}.`], data };
    }
    if (mode === "up") {
      const visual = { type: "sci-pyramid", levels: levels.map((lv, i) => ({ n: lv.n, val: i === 0 ? "?" : i === k - 1 ? `${big(Ek)} kJ` : "" })) };
      return { q: `The **${lvName[k - 1]}** in a food chain receive **${big(Ek)} kJ** of energy. Using the 10% rule, how much energy did the producers store?`, a: num(E0, { unit: "kJ" }), unit: "kJ", visual, hints: ["Going down a level, the energy is 10 times larger.", `Multiply by 10 a total of ${k - 1} time${k > 2 ? "s" : ""}.`], steps: [`Each level down has 10 times more energy: $${fmt(Ek)} \\times 10^{${k - 1}} = ${fmt(E0)}$.`, `The producers stored **${big(E0)} kJ**.`], data };
    }
    const P = roundTo(100 * Math.pow(0.1, k - 1), 6);
    return { q: `Using the 10% rule, what **percent** of the producers' energy reaches the **${lvName[k - 1]}**?`, a: num(P, { unit: "%" }), unit: "%", hints: ["Start at 100% and take 10% of it at each step up.", `There are ${k - 1} step${k > 2 ? "s" : ""} up.`], steps: [`$100\\% \\times 0.1^{${k - 1}} = ${fmt(P)}\\%$`, `So **${fmt(P)}%** reaches the ${lvName[k - 1]}.`], data };
  },
};

G["sl.calories"] = {
  lesson: "# Energy in food\n\nFood energy is measured in **Calories** (kilocalories, kcal). The three energy nutrients give different amounts per gram:\n\n- **carbohydrate**: 4 kcal per gram\n- **protein**: 4 kcal per gram\n- **fat**: 9 kcal per gram\n\nTo find the Calories in a food, multiply each nutrient's grams by its value and add them up. Fat holds more than twice the energy of the same mass of carbohydrate or protein.\n\nPercent of Calories from fat = (fat Calories ÷ total Calories) × 100.",
  gen(r, level) {
    const c = r.int(5, 60), pr = r.int(2, 30), f = r.int(1, 25);
    const use = L(level, [["c"], ["c", "pr"], ["c", "pr", "f"], ["c", "pr", "f"], ["c", "pr", "f"]]);
    const g = { c: use.includes("c") ? c : 0, pr: use.includes("pr") ? pr : 0, f: use.includes("f") ? f : 0 };
    if (level === 1) { const which = r.pick(["c", "pr", "f"]); g.c = which === "c" ? c : 0; g.pr = which === "pr" ? pr : 0; g.f = which === "f" ? f : 0; }
    const tot = 4 * g.c + 4 * g.pr + 9 * g.f;
    const parts = [g.c ? `**${g.c} g** of carbohydrate` : null, g.pr ? `**${g.pr} g** of protein` : null, g.f ? `**${g.f} g** of fat` : null].filter(Boolean);
    const lines = [g.c ? `Carbohydrate: $${g.c} \\times 4 = ${4 * g.c}$ kcal` : null, g.pr ? `Protein: $${g.pr} \\times 4 = ${4 * g.pr}$ kcal` : null, g.f ? `Fat: $${g.f} \\times 9 = ${9 * g.f}$ kcal` : null].filter(Boolean);
    const mode = level === 4 ? "pctFat" : level === 5 ? r.pick(["fatGrams", "pctFat"]) : "total";
    const data = { mode, ...g, tot };
    const hint0 = "Carbohydrate and protein give 4 kcal per gram; fat gives 9 kcal per gram.";
    if (mode === "total") return { q: `A snack contains ${list(parts)}. How many Calories (kcal) does it provide?`, a: num(tot, { unit: "kcal" }), unit: "kcal", hints: [hint0], steps: [...lines, `Total: **${tot} kcal**.`], data };
    if (mode === "pctFat") {
      const P = roundTo((100 * 9 * g.f) / tot, 0);
      data.P = P;
      return { q: `A food has ${list(parts)}. What percent of its Calories come from fat? Round to the nearest whole percent.`, a: { kind: "num", value: P, tol: 0.5001, unit: "%" }, unit: "%", hints: [hint0, "Find the total Calories, then divide the fat Calories by the total."], steps: [...lines, `Total $= ${tot}$ kcal.`, `Fat share $= \\dfrac{${9 * g.f}}{${tot}} \\times 100 \\approx ${P}\\%$.`], data };
    }
    return { q: `A food bar has **${tot} kcal** in total. It contains **${g.c} g** of carbohydrate and **${g.pr} g** of protein, and the rest of its energy comes from fat. How many grams of fat does it contain?`, a: num(g.f, { unit: "g" }), unit: "g", hints: [hint0, "Subtract the carbohydrate and protein Calories from the total, then divide by 9."], steps: [`Carbohydrate + protein: $4 \\times ${g.c} + 4 \\times ${g.pr} = ${4 * (g.c + g.pr)}$ kcal.`, `Fat Calories: $${tot} - ${4 * (g.c + g.pr)} = ${9 * g.f}$ kcal.`, `Fat: $${9 * g.f} \\div 9 = ${g.f}$ g.`], data };
  },
};

G["sl.plateMove"] = {
  lesson: "# How fast plates move\n\nTectonic plates move about as fast as your fingernails grow: roughly **2 to 10 centimeters per year**.\n\nThat sounds slow, but over geologic time it adds up. Use **distance = rate × time**, then convert units:\n\n- 100 cm = 1 m\n- 100,000 cm = 1 km\n\nExample: at 5 cm/yr for 1 million years, a plate moves 5,000,000 cm = 50 km. Over 100 million years that is 5,000 km, about the width of the Atlantic Ocean in places.",
  gen(r, level) {
    const rate = r.int(2, 10);
    const mode = L(level, ["m", "m", "km", "km", "time"]);
    const data = { mode, rate };
    if (mode === "m") {
      const yrs = r.pick([10, 50, 100, 200, 500, 1000]);
      const cm = rate * yrs, m = cm / 100;
      Object.assign(data, { yrs });
      return { q: `A plate moves **${rate} cm per year**. How many **meters** does it move in **${big(yrs)} years**?`, a: num(m, { unit: "m" }), unit: "m", hints: ["Distance = rate × time.", "Then change centimeters to meters: divide by 100."], steps: [`$${rate} \\times ${yrs} = ${cm}$ cm`, `$${cm} \\div 100 = ${fmt(m)}$ m`], data };
    }
    if (mode === "km") {
      const yrs = r.pick([100000, 1000000, 2000000, 5000000, 10000000]);
      const km = (rate * yrs) / 100000;
      Object.assign(data, { yrs });
      return { q: `A plate moves **${rate} cm per year**. How many **kilometers** does it move in **${big(yrs)} years**?`, a: num(km, { unit: "km" }), unit: "km", hints: ["Distance = rate × time, in centimeters.", "There are 100,000 cm in 1 km."], steps: [`$${rate} \\times ${big(yrs)} = ${big(rate * yrs)}$ cm`, `$${big(rate * yrs)} \\div 100{,}000 = ${fmt(km)}$ km`], data };
    }
    const km = r.pick([50, 100, 200, 500, 1000]);
    const yrs = (km * 100000) / rate;
    Object.assign(data, { km });
    return { q: `Two places on opposite sides of a ridge move apart at **${rate} cm per year**. How many **years** until they are **${big(km)} km** farther apart?`, a: num(yrs, { unit: "years" }), unit: "years", hints: ["Time = distance ÷ rate.", "Convert km to cm first: 1 km = 100,000 cm."], steps: [`$${big(km)}$ km $= ${big(km * 100000)}$ cm`, `$${big(km * 100000)} \\div ${rate} = ${big(yrs)}$ years`], data };
  },
};

/* ---------- genetics */
const GENES = [
  { trait: "pea flower color", dom: "purple", rec: "white", L: "P" }, { trait: "pea seed shape", dom: "round", rec: "wrinkled", L: "R" },
  { trait: "pea plant height", dom: "tall", rec: "short", L: "T" }, { trait: "pea pod color", dom: "green", rec: "yellow", L: "G" },
  { trait: "guinea pig fur color", dom: "black", rec: "white", L: "B" }, { trait: "fruit fly wings", dom: "normal", rec: "vestigial (tiny)", L: "V" },
  { trait: "rabbit fur length", dom: "short", rec: "long", L: "S" },
];
const geno = (L0, k) => [L0 + L0, L0 + L0.toLowerCase(), L0.toLowerCase() + L0.toLowerCase()][k]; // 0 hom dom, 1 het, 2 hom rec
const cross4 = (a, b) => { const out = []; for (const x of a) for (const y of b) out.push([x, y].sort((u, v) => (u < v ? -1 : u > v ? 1 : 0)).join("")); return out; };
const isDomPh = (g) => /[A-Z]/.test(g);

G["sl.punnett"] = {
  lesson: "# Punnett squares\n\nA **Punnett square** predicts the possible offspring of two parents for one gene.\n\n1. Write one parent's two alleles across the top and the other parent's down the side.\n2. Fill each box with one allele from its column and one from its row.\n3. Each of the 4 boxes is equally likely: **25%** each.\n\nExample, Tt × Tt (T = tall, dominant; t = short): boxes TT, Tt, Tt, tt. Tall (TT or Tt) = 3 boxes = **75%**; short (tt) = 1 box = **25%**; heterozygous (Tt) = **50%**.\n\n**Expected number** = probability × number of offspring. For **two** independent offspring both being short, multiply: 25% × 25% = 6.25%.",
  gen(r, level) {
    const gn = r.pick(GENES), Lt = gn.L;
    const pairs = L(level, [[[0, 2], [0, 0], [2, 2], [0, 1]], [[1, 2], [0, 1], [1, 2]], [[1, 1], [1, 1], [1, 2]], [[1, 1], [1, 2], [0, 1]], [[1, 1], [1, 2]]]);
    const [k1, k2] = r.pick(pairs);
    const p1 = geno(Lt, k1), p2 = geno(Lt, k2);
    const boxes = cross4(p1.split(""), p2.split(""));
    const asks = ["dom", "rec", "het", "homdom", "homrec"];
    const count = (ask) => boxes.filter((g) => (ask === "dom" ? isDomPh(g) : ask === "rec" ? !isDomPh(g) : ask === "het" ? g[0] !== g[1] : ask === "homdom" ? g === Lt + Lt : g === (Lt + Lt).toLowerCase())).length;
    let ask = r.pick(level <= 2 ? ["dom", "rec"] : asks);
    const label = { dom: `${gn.dom} (dominant phenotype)`, rec: `${gn.rec} (recessive phenotype)`, het: `heterozygous (${Lt}${Lt.toLowerCase()})`, homdom: `homozygous dominant (${Lt}${Lt})`, homrec: `homozygous recessive (${Lt.toLowerCase()}${Lt.toLowerCase()})` };
    const cnt = count(ask);
    const pr = cnt * 25;
    const mode = level === 4 ? "number" : level === 5 ? r.pick(["number", "two"]) : "percent";
    const showCells = level <= 2;
    const visual = { type: "sci-punnett", top: p1.split(""), left: p2.split(""), cells: showCells ? [[cross4([p1[0]], [p2[0]])[0], cross4([p1[1]], [p2[0]])[0]], [cross4([p1[0]], [p2[1]])[0], cross4([p1[1]], [p2[1]])[0]]] : null };
    const intro = `In ${gn.trait}, **${gn.dom}** (${Lt}) is dominant over **${gn.rec}** (${Lt.toLowerCase()}). Parents **${p1}** × **${p2}** are crossed.`;
    const data = { p1, p2, ask, mode, L: Lt };
    const st = [`The four boxes are ${boxes.join(", ")}.`, `${cnt} of 4 boxes are ${label[ask].replace(/ \(.*\)$/, "")}: $\\frac{${cnt}}{4} = ${pr}\\%$.`];
    if (mode === "percent") return { q: `${intro} What percent of the offspring are expected to be **${label[ask]}**?`, a: num(pr, { unit: "%" }), unit: "%", visual, hints: ["Fill in the Punnett square: each box gets one allele from the top and one from the side.", "Each box is 25%. Count the boxes that match."], steps: [...st, `Answer: **${pr}%**.`], data };
    if (mode === "number") {
      const N = r.pick([8, 12, 20, 40, 100, 200, 400]);
      const ex = (N * cnt) / 4;
      data.N = N;
      return { q: `${intro} If they have **${N}** offspring, how many are expected to be **${label[ask]}**?`, a: num(ex), visual, hints: ["Find the probability from the Punnett square first.", "Expected number = probability × total offspring."], steps: [...st, `$${N} \\times \\frac{${cnt}}{4} = ${fmt(ex)}$`], data };
    }
    // two independent offspring
    const P2 = roundTo(pr * pr / 100, 4);
    data.two = true;
    return { q: `${intro} What is the probability, as a percent, that **two** of their offspring are **both** ${label[ask]}?`, a: { kind: "num", value: P2, tol: 0.01, unit: "%" }, unit: "%", visual, hints: ["Find the probability for one offspring first.", "Each birth is independent, so multiply the probabilities."], steps: [...st, `Both: $${pr / 100} \\times ${pr / 100} = ${fmt(P2 / 100)}$, which is **${fmt(P2)}%**.`], data };
  },
};

G["sl.punnettRatio"] = {
  lesson: "# Genotype and phenotype ratios\n\nA Punnett square's four boxes give ratios out of 4.\n\n- **Genotype ratio**: how many boxes of each genotype, written dominant-homozygous : heterozygous : recessive-homozygous. Aa × Aa gives **1 : 2 : 1**.\n- **Phenotype ratio** (complete dominance): dominant : recessive. Aa × Aa gives **3 : 1**.\n\n**Incomplete dominance**: the heterozygote is a blend. Red (RR) × white (WW) snapdragons give all pink (RW); pink × pink gives red : pink : white = **1 : 2 : 1**.\n\n**Codominance**: both alleles show fully, as in roan cattle with red and white hairs, or AB blood type.\n\nGive ratios as counts out of the 4 boxes, including zeros (for example 0 : 4 : 0).",
  gen(r, level) {
    const incomplete = level >= 4 && r.chance(0.5);
    if (incomplete) {
      const ks = r.pick([[0, 2], [1, 1], [1, 0], [1, 2], [0, 1]]);
      const G2 = ["RR", "RW", "WW"];
      const p1 = G2[ks[0]], p2 = G2[ks[1]];
      const bx = cross4(p1.split(""), p2.split("")).map((g) => (g === "WR" ? "RW" : g));
      const cnt = [bx.filter((g) => g === "RR").length, bx.filter((g) => g === "RW").length, bx.filter((g) => g === "WW").length];
      return { q: `In snapdragons, red (RR) and white (WW) show **incomplete dominance**: RW plants are pink. Cross **${p1}** × **${p2}**. Give the phenotype ratio **red : pink : white** as counts out of 4.`, a: { kind: "list", items: cnt.map((x) => num(x)), display: cnt.join(" : ") }, prompt: "red, pink, white =", visual: { type: "sci-punnett", top: p1.split(""), left: p2.split(""), cells: null }, hints: ["Fill in the four boxes.", "RR is red, RW is pink, WW is white. Count each."], steps: [`Boxes: ${bx.join(", ")}.`, `red : pink : white = **${cnt.join(" : ")}**`], data: { inc: true, p1, p2 } };
    }
    const gn = r.pick(GENES), Lt = gn.L;
    const [k1, k2] = r.pick([[1, 1], [1, 2], [0, 1], [0, 2], [1, 0]]);
    const p1 = geno(Lt, k1), p2 = geno(Lt, k2);
    const bx = cross4(p1.split(""), p2.split(""));
    const lo = Lt.toLowerCase();
    const gc = [bx.filter((g) => g === Lt + Lt).length, bx.filter((g) => g === Lt + lo).length, bx.filter((g) => g === lo + lo).length];
    const pc = [gc[0] + gc[1], gc[2]];
    const kind = level <= 1 ? "pheno" : level === 2 ? "geno" : r.pick(["geno", "pheno"]);
    const visual = { type: "sci-punnett", top: p1.split(""), left: p2.split(""), cells: level <= 2 ? [[cross4([p1[0]], [p2[0]])[0], cross4([p1[1]], [p2[0]])[0]], [cross4([p1[0]], [p2[1]])[0], cross4([p1[1]], [p2[1]])[0]]] : null };
    const intro = `${cap(gn.dom)} (${Lt}) is dominant over ${gn.rec} (${lo}) for ${gn.trait}. Cross **${p1}** × **${p2}**.`;
    if (kind === "geno") return { q: `${intro} Give the **genotype** ratio ${Lt}${Lt} : ${Lt}${lo} : ${lo}${lo} as counts out of 4.`, a: { kind: "list", items: gc.map((x) => num(x)), display: gc.join(" : ") }, prompt: `${Lt}${Lt}, ${Lt}${lo}, ${lo}${lo} =`, visual, hints: ["Fill in the Punnett square.", "Count how many boxes hold each genotype; the counts add to 4."], steps: [`Boxes: ${bx.join(", ")}.`, `${Lt}${Lt} : ${Lt}${lo} : ${lo}${lo} = **${gc.join(" : ")}**`], data: { p1, p2, kind, L: Lt } };
    return { q: `${intro} Give the **phenotype** ratio ${gn.dom} : ${gn.rec} as counts out of 4.`, a: { kind: "list", items: pc.map((x) => num(x)), display: pc.join(" : ") }, prompt: `${gn.dom}, ${gn.rec} =`, visual, hints: ["Any box with at least one capital letter shows the dominant trait.", "Count dominant boxes and recessive boxes."], steps: [`Boxes: ${bx.join(", ")}.`, `${gn.dom} : ${gn.rec} = **${pc.join(" : ")}**`], data: { p1, p2, kind, L: Lt } };
  },
};

G["sl.dihybrid"] = {
  lesson: "# Two-gene crosses\n\nWhen two genes are on different chromosomes, they sort **independently** (Mendel's law of independent assortment). The fastest way to solve a two-gene cross is the **product rule**: find the probability for each gene separately, then multiply.\n\nExample: AaBb × AaBb. P(dominant A phenotype) = 3/4 and P(dominant B phenotype) = 3/4, so P(both dominant) = 9/16. The classic phenotype ratio is **9 : 3 : 3 : 1**.\n\nA **test cross** AaBb × aabb gives four phenotypes in a **1 : 1 : 1 : 1** ratio, each 1/4.\n\nFor a genotype: P(AaBb from AaBb × AaBb) = P(Aa) × P(Bb) = 1/2 × 1/2 = 1/4.",
  gen(r, level) {
    const g1 = { L: "Y", dom: "yellow seeds", rec: "green seeds" }, g2 = { L: "R", dom: "round seeds", rec: "wrinkled seeds" };
    const parents = L(level, [[["11", "22"]], [["11", "22"]], [["11", "11"]], [["11", "11"], ["11", "12"], ["01", "11"], ["11", "21"]], [["11", "11"], ["11", "12"], ["01", "12"]]]);
    let pp = r.pick(parents);
    const mk = (k, Lt) => geno(Lt, Number(k));
    const P1 = mk(pp[0][0], "Y") + mk(pp[0][1], "R"), P2 = mk(pp[1][0], "Y") + mk(pp[1][1], "R");
    const genoMode = level === 5 && r.chance(0.5);
    // probability per gene by enumeration of 4 boxes
    const one = (a, b, want) => cross4(a.split(""), b.split("")).filter(want).length; // out of 4
    let n, ask, desc;
    for (let tries = 0; tries < 20; tries++) {
      if (genoMode) {
        const ga = r.pick(["YY", "Yy", "yy"]), gb = r.pick(["RR", "Rr", "rr"]);
        n = one(P1.slice(0, 2), P2.slice(0, 2), (g) => g === ga) * one(P1.slice(2), P2.slice(2), (g) => g === gb);
        ask = { geno: ga + gb }; desc = `genotype **${ga}${gb}**`;
      } else {
        const da = r.chance(), db = r.chance();
        n = one(P1.slice(0, 2), P2.slice(0, 2), (g) => isDomPh(g) === da) * one(P1.slice(2), P2.slice(2), (g) => isDomPh(g) === db);
        ask = { da, db }; desc = `**${da ? g1.dom : g1.rec}** and **${db ? g2.dom : g2.rec}**`;
      }
      if (n > 0 && n < 16) break;
    }
    const g = gcd(n, 16);
    return {
      q: `In peas, yellow (Y) is dominant over green (y), and round (R) is dominant over wrinkled (r); the genes assort independently. Cross **${P1}** × **${P2}**. What is the probability of an offspring with ${desc}? Give a fraction.`,
      a: { kind: "frac", n: n / g, d: 16 / g },
      hints: ["Treat each gene separately with a small Punnett square.", "Multiply the two probabilities (product rule)."],
      steps: [`Seed color: ${P1.slice(0, 2)} × ${P2.slice(0, 2)}; seed shape: ${P1.slice(2)} × ${P2.slice(2)}.`, `Multiplying the two single-gene probabilities gives $\\frac{${n}}{16}$.`, `In simplest form: $\\frac{${n / g}}{${16 / g}}$.`],
      data: { P1, P2, ...ask, genoMode },
    };
  },
};

G["sl.sexLinked"] = {
  lesson: "# Sex-linked traits\n\nGenes on the **X chromosome** are **X-linked**. Females are XX and males are XY, so a male has only one copy of each X-linked gene.\n\nRed-green color blindness is X-linked recessive: Xᴮ (normal) is dominant over Xᵇ (color-blind).\n- A female needs two copies (XᵇXᵇ) to be color-blind; XᴮXᵇ females are **carriers**.\n- A male with one Xᵇ (XᵇY) is color-blind.\n\nSons get their X from their mother and their Y from their father, so a carrier mother passes the allele to about half her sons. Questions about 'a son' mean: out of the sons only.",
  gen(r, level) {
    const mom = r.pick(level <= 2 ? ["Bb"] : ["Bb", "BB", "bb"]);
    const dad = r.pick(["B", "b"]);
    const asks = level <= 2 ? ["son", "daughter"] : level === 3 ? ["son", "daughter"] : ["son", "daughter", "carrierDaughter", "anyChild"];
    let ask = r.pick(asks);
    const mA = mom.split("");
    const sons = mA.map((a) => a); // son gets mom's allele + Y
    const daughters = mA.map((a) => [a, dad].sort().join(""));
    const sonAff = sons.filter((a) => a === "b").length / 2;
    const dauAff = daughters.filter((g) => g === "bb").length / 2;
    const dauCar = daughters.filter((g) => g === "Bb").length / 2;
    const val = ask === "son" ? sonAff : ask === "daughter" ? dauAff : ask === "carrierDaughter" ? dauCar : (sonAff + dauAff) / 2;
    const P = roundTo(val * 100, 4);
    const momTxt = { Bb: "a carrier (XᴮXᵇ)", BB: "not a carrier (XᴮXᴮ)", bb: "color-blind (XᵇXᵇ)" }[mom];
    const dadTxt = dad === "B" ? "has normal vision (XᴮY)" : "is color-blind (XᵇY)";
    const askTxt = { son: "a **son** will be color-blind", daughter: "a **daughter** will be color-blind", carrierDaughter: "a **daughter** will be a carrier", anyChild: "a child (son or daughter, equally likely) will be color-blind" }[ask];
    return {
      q: `Red-green color blindness is X-linked recessive. A mother who is ${momTxt} and a father who ${dadTxt} have children. What is the probability, as a percent, that ${askTxt}?`,
      a: num(P, { unit: "%" }), unit: "%",
      hints: ["Sons get an X from the mother and the Y from the father.", "Daughters get one X from each parent."],
      steps: [`Sons: X${mA[0] === "B" ? "ᴮ" : "ᵇ"}Y or X${mA[1] === "B" ? "ᴮ" : "ᵇ"}Y; affected sons: ${fmt(sonAff * 100)}%.`, `Daughters: ${daughters.map((g) => "X" + (g[0] === "B" ? "ᴮ" : "ᵇ") + "X" + (g[1] === "B" ? "ᴮ" : "ᵇ")).join(" or ")}.`, `Answer: **${fmt(P)}%**.`],
      data: { mom, dad, ask },
    };
  },
};

G["sl.hw"] = {
  lesson: "# Hardy-Weinberg equilibrium\n\nFor a gene with two alleles, let **p** = frequency of the dominant allele and **q** = frequency of the recessive allele. Then\n\n$p + q = 1$ and $p^2 + 2pq + q^2 = 1$\n\nwhere $p^2$ = homozygous dominant, $2pq$ = heterozygous (carriers) and $q^2$ = homozygous recessive frequencies.\n\nThe key move: the recessive phenotype frequency equals $q^2$, so $q = \\sqrt{q^2}$. Then $p = 1 - q$.\n\nThe equation holds only if a population is not evolving: no mutation, no selection, no migration, random mating and a very large population. Comparing real data with Hardy-Weinberg predictions shows whether evolution is happening.",
  gen(r, level, p = {}) {
    const qs = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.15, 0.25, 0.35, 0.45, 0.05];
    const q = level <= 3 ? r.pick(qs.slice(0, 9)) : r.pick(qs);
    const P = roundTo(1 - q, 4), q2 = roundTo(q * q, 6), het = roundTo(2 * P * q, 6), p2 = roundTo(P * P, 6);
    const mode = r.pick(L(level, [["p"], ["q", "p"], ["q", "pFromQ2"], ["het", "p2", "q"], ["count", "het", "p2"]]));
    const data = { mode, q2 };
    const sq = `$q = \\sqrt{${fmt(q2)}} = ${fmt(q)}$`;
    const intro = `In a population in Hardy-Weinberg equilibrium, **${fmt(q2 * 100)}%** of individuals show the recessive phenotype.`;
    if (mode === "p") return { q: `In a population, the frequency of the recessive allele is $q = ${fmt(q)}$. What is the frequency of the dominant allele, $p$?`, a: tol(P, 0.001), hints: ["The two allele frequencies add to 1."], steps: [`$p = 1 - q = 1 - ${fmt(q)} = ${fmt(P)}$`], data: { ...data, q } };
    if (mode === "q") return { q: `${intro} What is $q$, the frequency of the recessive allele?`, a: tol(q, 0.001), hints: ["The recessive phenotype frequency equals $q^2$.", "Take the square root."], steps: [`$q^2 = ${fmt(q2)}$`, sq], data };
    if (mode === "pFromQ2") return { q: `${intro} What is $p$, the frequency of the dominant allele?`, a: tol(P, 0.001), hints: ["Recessive phenotype frequency = $q^2$; find q first.", "Then p = 1 − q."], steps: [`$q^2 = ${fmt(q2)}$`, sq, `$p = 1 - ${fmt(q)} = ${fmt(P)}$`], data };
    if (mode === "het") return { q: `${intro} What percent of the population are heterozygous carriers? Round to one decimal place.`, a: { kind: "num", value: roundTo(het * 100, 1), tol: 0.051, unit: "%" }, unit: "%", hints: ["Find q from $q^2$, then p = 1 − q.", "Carriers are $2pq$."], steps: [sq, `$p = ${fmt(P)}$`, `$2pq = 2 \\times ${fmt(P)} \\times ${fmt(q)} = ${fmt(het)}$, about **${fmt(roundTo(het * 100, 1))}%**.`], data };
    if (mode === "p2") return { q: `${intro} What percent of the population is homozygous dominant? Round to one decimal place.`, a: { kind: "num", value: roundTo(p2 * 100, 1), tol: 0.051, unit: "%" }, unit: "%", hints: ["Find q, then p = 1 − q.", "Homozygous dominant = $p^2$."], steps: [sq, `$p = ${fmt(P)}$`, `$p^2 = ${fmt(p2)}$, about **${fmt(roundTo(p2 * 100, 1))}%**.`], data };
    const N = r.pick([1000, 2000, 5000, 10000, 500]);
    const cnt = Math.round(het * N);
    data.N = N;
    return { q: `${intro} In a population of **${big(N)}**, how many individuals are expected to be heterozygous carriers? Round to the nearest whole number.`, a: { kind: "num", value: cnt, tol: 0.5001 }, hints: ["Find q from $q^2$, then p.", "Carriers = $2pq \\times N$."], steps: [sq, `$p = ${fmt(P)}$`, `$2pq = ${fmt(het)}$`, `$${fmt(het)} \\times ${big(N)} \\approx ${cnt}$`], data };
  },
};

/* ---------- molecular genetics */
const CODON_GROUPS = [
  ["Phe", "UUU UUC"], ["Leu", "UUA UUG CUU CUC CUA CUG"], ["Ile", "AUU AUC AUA"], ["Met", "AUG"], ["Val", "GUU GUC GUA GUG"],
  ["Ser", "UCU UCC UCA UCG AGU AGC"], ["Pro", "CCU CCC CCA CCG"], ["Thr", "ACU ACC ACA ACG"], ["Ala", "GCU GCC GCA GCG"],
  ["Tyr", "UAU UAC"], ["Stop", "UAA UAG UGA"], ["His", "CAU CAC"], ["Gln", "CAA CAG"], ["Asn", "AAU AAC"], ["Lys", "AAA AAG"],
  ["Asp", "GAU GAC"], ["Glu", "GAA GAG"], ["Cys", "UGU UGC"], ["Trp", "UGG"], ["Arg", "CGU CGC CGA CGG AGA AGG"], ["Gly", "GGU GGC GGA GGG"],
];
const CODON = {};
for (const [aa, cs] of CODON_GROUPS) for (const c of cs.split(" ")) CODON[c] = aa;
const SENSE = Object.keys(CODON).filter((c) => CODON[c] !== "Stop");
const DNA_PAIR = { A: "T", T: "A", G: "C", C: "G" };
const RNA_PAIR = { A: "U", T: "A", G: "C", C: "G" };
const randBases = (r, n) => Array.from({ length: n }, () => r.pick(["A", "T", "G", "C"])).join("");
const spaced = (s, k = 3) => s.match(new RegExp(`.{1,${k}}`, "g")).join(" ");
const codonTable = (codons) => ({ type: "table", head: ["codon", "amino acid"], rows: uniq(codons).map((c) => [c, CODON[c]]) });

G["sl.dna"] = {
  lesson: "# DNA, RNA and the genetic code\n\nDNA is a double helix of two strands held together by **base pairs**: **A pairs with T** and **G pairs with C**. Knowing one strand tells you the other, its **complementary** strand.\n\n**Transcription** copies a gene into **messenger RNA (mRNA)**. RNA uses **U (uracil) instead of T**, so a DNA template base A is copied as U, T as A, G as C and C as G.\n\n**Translation** happens at a ribosome. The mRNA is read in groups of three bases called **codons**; each codon stands for one amino acid (or 'stop'). **AUG** codes for methionine and is the usual **start codon**; UAA, UAG and UGA are **stop codons**.\n\nUse the codon table given with each question.",
  gen(r, level, p = {}) {
    const mode = p.mode || "complement";
    if (mode === "complement" || mode === "transcribe") {
      const len = L(level, [4, 6, 8, 10, 12]);
      const s = randBases(r, len);
      const map = mode === "complement" ? DNA_PAIR : RNA_PAIR;
      const ans = s.split("").map((b) => map[b]).join("");
      const what = mode === "complement" ? "the complementary DNA strand" : "the mRNA transcribed from it";
      return {
        q: `${mode === "complement" ? "Here is one strand of DNA" : "Here is a DNA **template** strand"}:\n\n**${spaced(s)}**\n\nWrite ${what}, base by base in the same order.`,
        a: { kind: "text", accept: [ans, spaced(ans)], spell: true, display: spaced(ans) }, keypad: "text",
        visual: { type: "sci-dna", top: s, bottom: null, rna: mode === "transcribe" },
        hints: [mode === "complement" ? "A pairs with T, and G pairs with C." : "In RNA, A on the DNA template pairs with **U**; T pairs with A; G with C; C with G.", `The first base ${s[0]} pairs with ${ans[0]}.`],
        steps: [s.split("").map((b, i) => `${b}→${ans[i]}`).join(", "), `Answer: **${spaced(ans)}**`],
        data: { mode, s },
      };
    }
    // translate
    const nc = L(level, [2, 3, 3, 4, 5]);
    const start = level >= 3;
    const cods = [];
    if (start) cods.push("AUG");
    while (cods.length < nc) cods.push(r.pick(SENSE));
    if (level >= 5) cods.push(r.pick(["UAA", "UAG", "UGA"]));
    const aas = cods.map((c) => CODON[c]).filter((x) => x !== "Stop");
    const ans = aas.join("-");
    const mrna = cods.join(" ");
    const visual = codonTable(cods.concat(r.sample(SENSE, 3)));
    const hints = ["Split the mRNA into codons of three bases.", "Look up each codon in the table; a stop codon ends the chain."];
    const steps = [...cods.map((c) => `${c} → ${CODON[c]}`), `Protein: **${ans}**`];
    if (level <= 3) {
      const wrongs = [];
      for (let t = 0; t < 12 && wrongs.length < 4; t++) {
        const alt = aas.slice(); const i = r.int(0, alt.length - 1);
        alt[i] = CODON[r.pick(SENSE)];
        const w = alt.join("-");
        if (w !== ans && !wrongs.includes(w)) wrongs.push(w);
      }
      wrongs.push(aas.slice().reverse().join("-"));
      return choiceProblem(r, { q: `Translate this mRNA into amino acids:\n\n**${mrna}**`, correct: ans, wrongs, n: nOpts(level), hints, steps, data: { mode, cods }, visual, eliminate: false });
    }
    const variants = [ans, aas.join(" "), aas.join(""), aas.join(", "), aas.join(",")];
    return {
      q: `Translate this mRNA into amino acids. Type the three-letter names separated by hyphens (for example Met-Gly).\n\n**${mrna}**`,
      a: { kind: "text", accept: uniq(variants), spell: true, display: ans }, keypad: "text", visual, hints, steps, data: { mode, cods },
    };
  },
};

G["sl.mutation"] = {
  lesson: "# Mutations\n\nA **mutation** is a change in the DNA sequence.\n\n**Point mutations** change one base:\n- **Substitution**: one base is swapped for another.\n\n**Insertions** add bases and **deletions** remove them. Adding or removing one or two bases shifts the reading frame of every codon after it: a **frameshift** mutation, usually very harmful.\n\nThe effect of a substitution depends on the new codon:\n- **Silent**: the codon still codes for the same amino acid.\n- **Missense**: it now codes for a different amino acid.\n- **Nonsense**: it becomes a stop codon, cutting the protein short.",
  gen(r, level) {
    const n = L(level, [4, 4, 5, 5, 6]);
    const cods = ["AUG"]; while (cods.length < n) cods.push(r.pick(SENSE));
    const orig = cods.join("").replace(/U/g, "T");
    const kind = r.pick(["substitution", "substitution", "insertion", "deletion"]);
    const pos = r.int(3, orig.length - 2);
    let mut;
    if (kind === "substitution") { const b = r.pick(["A", "T", "G", "C"].filter((x) => x !== orig[pos])); mut = orig.slice(0, pos) + b + orig.slice(pos + 1); }
    else if (kind === "insertion") mut = orig.slice(0, pos) + r.pick(["A", "T", "G", "C"]) + orig.slice(pos);
    else mut = orig.slice(0, pos) + orig.slice(pos + 1);
    const effectMode = level >= 4;
    const q0 = `Original DNA (coding strand): **${spaced(orig)}**\nMutated DNA: **${spaced(mut)}**`;
    if (!effectMode) {
      return choiceProblem(r, {
        q: `${q0}\n\nWhat kind of mutation happened?`, correct: kind, wrongs: ["substitution", "insertion", "deletion"].filter((x) => x !== kind), n: 3,
        hints: ["Compare the lengths first: same length means a base was swapped.", "Longer means a base was added; shorter means one was removed."],
        steps: [`Original length ${orig.length}, mutated length ${mut.length}.`, `So it is ${/^[aeiou]/i.test(kind) ? "an" : "a"} **${kind}**.`], data: { orig, mut, effect: false }, eliminate: false,
      });
    }
    let effect;
    const oc = orig.slice(Math.floor(pos / 3) * 3, Math.floor(pos / 3) * 3 + 3).replace(/T/g, "U");
    const mc0 = mut.slice(Math.floor(pos / 3) * 3, Math.floor(pos / 3) * 3 + 3).replace(/T/g, "U");
    if (kind !== "substitution") effect = "frameshift";
    else effect = CODON[mc0] === CODON[oc] ? "silent" : CODON[mc0] === "Stop" ? "nonsense" : "missense";
    const visual = kind === "substitution" ? codonTable([oc, mc0]) : undefined;
    return choiceProblem(r, {
      q: `${q0}\n\nIn the mRNA, T is replaced by U. What is the effect of this mutation on the protein?`, correct: effect,
      wrongs: ["silent", "missense", "nonsense", "frameshift"].filter((x) => x !== effect), n: 4,
      hints: ["Is the sequence the same length? If not, the reading frame shifts.", "If a base was swapped, compare the old and new codons in the table."],
      steps: kind === "substitution" ? [`Codon ${oc} (${CODON[oc]}) became ${mc0} (${CODON[mc0]}).`, `So the mutation is **${effect}**.`] : [`A base was ${kind === "insertion" ? "added" : "removed"}, so every codon after it is read in a new frame: a **frameshift**.`],
      data: { orig, mut, effect: true }, visual, eliminate: false,
    });
  },
};

const SPECIES2N = [["humans", 46], ["dogs", 78], ["cats", 38], ["fruit flies", 8], ["corn", 20], ["rice", 24], ["horses", 64], ["chimpanzees", 48], ["garden peas", 14]];
G["sl.chromo"] = {
  lesson: "# Chromosome numbers in mitosis and meiosis\n\nBody cells are **diploid (2n)**: they have two sets of chromosomes, one from each parent. Human body cells have 2n = 46.\n\n- **Mitosis** makes 2 identical diploid cells: each keeps 2n chromosomes. Repeated k times, one cell becomes $2^k$ cells.\n- **Meiosis** makes 4 **haploid (n)** gametes (sperm or eggs), each with half the chromosomes: humans have n = 23.\n- **Fertilization** joins two gametes: n + n = 2n.\n- After DNA copying, each chromosome has two **sister chromatids**, so a cell at metaphase of mitosis holds 2 × 2n chromatids.\n- In meiosis I, homologous pairs line up as **tetrads (bivalents)**: n of them.\n- Independent assortment alone can make $2^n$ different gametes.",
  gen(r, level) {
    const [sp, d] = r.pick(SPECIES2N);
    const hn = d / 2;
    const asks = L(level, [["gamete", "mitosis"], ["gamete", "mitosis", "zygote"], ["gamete", "zygote", "meiosisCells", "rounds"], ["chromatids", "tetrads", "rounds", "gamete"], ["combos", "chromatids", "tetrads"]]);
    let ask = r.pick(asks);
    if (ask === "combos" && hn > 12) ask = "chromatids";
    const k = r.int(2, 6);
    const ans = { gamete: hn, mitosis: d, zygote: d, meiosisCells: 4, rounds: 2 ** k, chromatids: 2 * d, tetrads: hn, combos: 2 ** hn }[ask];
    const q = {
      gamete: `Body cells of ${sp} have **${d}** chromosomes (2n = ${d}). How many chromosomes are in one of their gametes?`,
      mitosis: `A body cell of ${sp} has **${d}** chromosomes. It divides by mitosis. How many chromosomes does each daughter cell have?`,
      zygote: `A gamete of ${sp} has **${hn}** chromosomes. Two gametes join at fertilization. How many chromosomes does the zygote have?`,
      meiosisCells: `One cell of ${sp} (2n = ${d}) completes meiosis. How many cells are produced?`,
      rounds: `One cell divides by mitosis, and every new cell divides again, for **${k}** rounds in total. How many cells are there at the end?`,
      chromatids: `A body cell of ${sp} has 2n = ${d}. How many **chromatids** does it contain at metaphase of mitosis?`,
      tetrads: `A cell of ${sp} (2n = ${d}) enters meiosis I. How many **tetrads** (pairs of homologous chromosomes) form?`,
      combos: `For ${sp} (2n = ${d}), how many different gametes can independent assortment of chromosomes alone produce?`,
    }[ask];
    const why = {
      gamete: `Gametes are haploid: $${d} \\div 2 = ${hn}$.`, mitosis: "Mitosis keeps the chromosome number the same.", zygote: `$${hn} + ${hn} = ${d}$.`,
      meiosisCells: "Meiosis has two divisions, giving 4 cells.", rounds: `Each round doubles the cells: $2^{${k}} = ${2 ** k}$.`,
      chromatids: `Each of the ${d} chromosomes has two sister chromatids: $2 \\times ${d} = ${2 * d}$.`, tetrads: `One tetrad per homologous pair: $${d} \\div 2 = ${hn}$.`,
      combos: `There are n = ${hn} pairs, each sorting 2 ways: $2^{${hn}} = ${big(2 ** hn)}$.`,
    }[ask];
    return { q, a: num(ans), hints: ["Diploid (2n) = two sets; haploid (n) = one set.", ask === "rounds" ? "Each round doubles the number of cells." : "Mitosis keeps 2n; meiosis halves it to n; fertilization restores 2n."], steps: [why, `Answer: **${big(ans)}**.`], data: { sp, d, ask, k } };
  },
};

const ATP_T = {
  glyATP: [2, "net ATP made by glycolysis"], glyNADH: [2, "NADH made by glycolysis"], pyruvate: [2, "pyruvate molecules made by glycolysis"],
  pyrNADH: [2, "NADH made by pyruvate oxidation"], pyrCO2: [2, "CO₂ released by pyruvate oxidation"], krebsATP: [2, "ATP (or GTP) made directly by the Krebs cycle"],
  krebsNADH: [6, "NADH made by the Krebs cycle"], krebsFADH2: [2, "FADH₂ made by the Krebs cycle"], krebsCO2: [4, "CO₂ released by the Krebs cycle"],
  turns: [2, "turns of the Krebs cycle"], totalCO2: [6, "CO₂ released in total"], totalNADH: [10, "NADH made in total"], O2: [6, "O₂ molecules used"],
};
G["sl.atp"] = {
  lesson: "# Counting in cellular respiration\n\nPer molecule of **glucose** (C₆H₁₂O₆):\n\n\n- **Glycolysis**: 2 pyruvate, **net 2 ATP**, 2 NADH.\n- **Pyruvate oxidation** (×2): 2 acetyl-CoA, 2 CO₂, 2 NADH.\n- **Krebs cycle** (2 turns): 4 CO₂, 2 ATP (as GTP in some cells), 6 NADH, 2 FADH₂.\n- **Totals**: 6 CO₂ released, 10 NADH, 2 FADH₂; 6 O₂ consumed at the electron transport chain.\n- Oxidative phosphorylation brings the total to roughly **30-32 ATP** per glucose (older books say 36-38).\n\nFor several glucose molecules, multiply each count by the number of glucose molecules.",
  gen(r, level) {
    const keys = L(level, [["glyATP", "pyruvate", "totalCO2", "O2"], ["glyATP", "glyNADH", "pyruvate", "turns", "O2"], ["pyrNADH", "krebsNADH", "krebsCO2", "krebsATP", "turns"], ["krebsFADH2", "totalNADH", "totalCO2", "pyrCO2"], ["totalNADH", "krebsNADH", "krebsCO2", "totalCO2", "krebsFADH2"]]);
    const key = r.pick(keys);
    const nG = level <= 1 ? 1 : r.int(level <= 2 ? 1 : 2, L(level, [1, 3, 5, 8, 12]));
    const [per, what] = ATP_T[key];
    const ans = per * nG;
    return { q: `During aerobic respiration of **${nG}** glucose molecule${nG > 1 ? "s" : ""}, how many ${what}?`, a: num(ans), hints: ["Recall the count for one glucose molecule.", "Remember each glucose makes 2 pyruvates, so later stages run twice per glucose."], steps: [`Per glucose: ${per} ${what.replace(/^net /, "")}.`, `$${per} \\times ${nG} = ${ans}$`], data: { key, nG } };
  },
};

G["sl.mm"] = {
  lesson: "# Enzyme kinetics (Michaelis-Menten)\n\nFor many enzymes, the reaction rate $v$ depends on substrate concentration $[S]$:\n\n$v = \\dfrac{V_{max}[S]}{K_m + [S]}$\n\n- $V_{max}$ is the maximum rate, when the enzyme is saturated.\n- $K_m$ is the substrate concentration at which $v = \\frac{1}{2}V_{max}$. A low $K_m$ means high affinity.\n\nRearranged: $K_m = [S]\\left(\\dfrac{V_{max}}{v} - 1\\right)$, and the substrate needed for a fraction $f$ of $V_{max}$ is $[S] = K_m \\dfrac{f}{1-f}$.\n\nA **competitive inhibitor** raises the apparent $K_m$; a **noncompetitive inhibitor** lowers $V_{max}$.",
  gen(r, level) {
    const Km = r.pick([1, 2, 4, 5, 10]);
    const m = level <= 1 ? 1 : r.pick([1, 2, 3, 4, 9]);
    const S = Km * m;
    const Vmax = (1 + m) * r.pick([10, 20, 25, 30]);
    const v = (Vmax * m) / (1 + m);
    const mode = L(level, ["v", "v", "v", "Km", "S"]);
    const data = { mode, Km, S, Vmax };
    if (mode === "v") return { q: `An enzyme has $V_{max} = ${Vmax}$ µmol/min and $K_m = ${Km}$ mM. What is the reaction rate when $[S] = ${S}$ mM?`, a: num(v, { unit: "µmol/min" }), unit: "µmol/min", hints: ["Use $v = V_{max}[S]/(K_m + [S])$."], steps: [`$v = \\dfrac{${Vmax} \\times ${S}}{${Km} + ${S}} = \\dfrac{${Vmax * S}}{${Km + S}} = ${fmt(v)}$ µmol/min`], data };
    if (mode === "Km") return { q: `An enzyme has $V_{max} = ${Vmax}$ µmol/min. At $[S] = ${S}$ mM the rate is $${fmt(v)}$ µmol/min. What is $K_m$ (in mM)?`, a: num(Km, { unit: "mM" }), unit: "mM", hints: ["Rearrange: $K_m = [S](V_{max}/v - 1)$."], steps: [`$K_m = ${S}\\left(\\dfrac{${Vmax}}{${fmt(v)}} - 1\\right) = ${Km}$ mM`], data: { ...data, v } };
    const f = m / (1 + m);
    return { q: `An enzyme has $K_m = ${Km}$ mM. What substrate concentration (mM) gives a rate of $${fmt(roundTo(f * 100, 4))}\\%$ of $V_{max}$?`, a: num(S, { unit: "mM" }), unit: "mM", hints: ["Set $v/V_{max} = f$ and solve for [S].", "$[S] = K_m f/(1-f)$."], steps: [`$f = ${fmt(f, 4)}$`, `$[S] = ${Km} \\times \\dfrac{${fmt(f, 4)}}{${fmt(1 - f, 4)}} = ${S}$ mM`], data: { ...data, f } };
  },
};

G["sl.chi"] = {
  lesson: "# Chi-square test\n\nThe chi-square ($\\chi^2$) test checks whether observed counts fit the counts expected from a hypothesis, such as a 3 : 1 Mendelian ratio.\n\n$\\chi^2 = \\sum \\dfrac{(O - E)^2}{E}$\n\n1. Find each expected count E from the ratio and the total.\n2. Add up $(O-E)^2/E$ for every category.\n3. Degrees of freedom = number of categories − 1.\n4. Compare with the critical value at p = 0.05 (df 1: 3.84; df 2: 5.99; df 3: 7.81). If $\\chi^2$ is **larger**, reject the hypothesis; otherwise the difference could be due to chance.",
  gen(r, level) {
    const R = L(level, [[[1, 1]], [[1, 1], [3, 1]], [[3, 1], [1, 2, 1]], [[9, 3, 3, 1], [1, 2, 1], [3, 1]], [[9, 3, 3, 1], [3, 1], [1, 2, 1]]]);
    const ratio = r.pick(R);
    const sum = ratio.reduce((s, x) => s + x, 0);
    const N = sum * r.int(Math.ceil(40 / sum), Math.ceil(400 / sum));
    const E = ratio.map((x) => (x * N) / sum);
    const O = E.slice();
    for (let t = 0; t < ratio.length - 1; t++) { const d = r.int(-Math.floor(E[t] * 0.15), Math.floor(E[t] * 0.15)); O[t] += d; O[ratio.length - 1] -= d; }
    if (O[O.length - 1] < 1) O[O.length - 1] = E[O.length - 1];
    const Ntrue = O.reduce((s, x) => s + x, 0);
    const Ex = ratio.map((x) => (x * Ntrue) / sum);
    const chi = Ex.reduce((s, e, i) => s + (O[i] - e) ** 2 / e, 0);
    const chiR = roundTo(chi, 2);
    const df = ratio.length - 1;
    const crit = { 1: 3.84, 2: 5.99, 3: 7.81 }[df];
    const tbl = { type: "table", head: ["category", "observed"], rows: O.map((o, i) => [`class ${i + 1} (ratio ${ratio[i]})`, String(o)]) };
    const lines = O.map((o, i) => `$(${o} - ${fmt(Ex[i])})^2 / ${fmt(Ex[i])} = ${fmt(roundTo((o - Ex[i]) ** 2 / Ex[i], 3))}$`);
    const intro = `A cross is expected to give a **${ratio.join(" : ")}** ratio. The ${Ntrue} offspring were counted in the table.`;
    const data = { ratio, O };
    if (level === 5 && r.chance(0.5)) {
      const reject = chi > crit;
      return choiceProblem(r, {
        q: `${intro} Using p = 0.05 (critical value ${crit} for df = ${df}), what do you conclude?`, correct: reject ? "Reject the hypothesis: the deviation is too large to be chance" : "Do not reject the hypothesis: the deviation could be due to chance",
        wrongs: [reject ? "Do not reject the hypothesis: the deviation could be due to chance" : "Reject the hypothesis: the deviation is too large to be chance"], n: 2,
        hints: ["Compute χ² first.", `Compare it with ${crit}.`], steps: [...lines, `$\\chi^2 \\approx ${fmt(chiR)}$, which is ${reject ? "greater" : "less"} than ${crit}.`], data: { ...data, decide: true }, visual: tbl, eliminate: false,
      });
    }
    return { q: `${intro} Calculate $\\chi^2$ to two decimal places.`, a: { kind: "num", value: chiR, tol: 0.011 }, prompt: "χ² =", visual: tbl, hints: ["Expected count = (ratio part ÷ ratio total) × total offspring.", "Add $(O-E)^2/E$ for each class."], steps: [`Expected: ${Ex.map((e) => fmt(e)).join(", ")}.`, ...lines, `$\\chi^2 \\approx ${fmt(chiR)}$`], data };
  },
};

G["sl.recomb"] = {
  lesson: "# Linkage and gene mapping\n\nGenes on the same chromosome are **linked** and tend to be inherited together. **Crossing over** in meiosis can separate them, producing **recombinant** offspring.\n\n**Recombination frequency** = recombinant offspring ÷ total offspring × 100%. One percent recombination = **1 map unit** (1 centimorgan).\n\nThe farther apart two genes are, the more often they recombine. With three genes, the one in the **middle** is the one whose two distances add up to the largest distance.\n\nExpected recombinants = total offspring × (map distance ÷ 100).",
  gen(r, level) {
    const mode = L(level, ["rf", "rf", "rf", "middle", "expected"]);
    if (mode === "rf") {
      const N = r.pick([100, 200, 400, 500, 1000]);
      const pctR = r.int(2, 40);
      const R = (N * pctR) / 100;
      return { q: `A test cross produces **${N}** offspring, of which **${R}** are recombinants. What is the map distance between the two genes, in map units?`, a: num(pctR, { unit: "map units" }), unit: "map units", hints: ["Recombination frequency = recombinants ÷ total × 100."], steps: [`$\\dfrac{${R}}{${N}} \\times 100 = ${pctR}$`, `The genes are **${pctR} map units** apart.`], data: { mode, N, R } };
    }
    if (mode === "middle") {
      const genes = r.sample(["A", "B", "C", "D", "E"], 3);
      const d1 = r.int(3, 20), d2 = r.int(3, 20);
      const [x, m0, y] = genes; // m0 is the middle gene
      const pairs = [[x, m0, d1], [m0, y, d2], [x, y, d1 + d2]];
      const txt = r.shuffle(pairs.slice()).map(([a, b, d]) => `${a}-${b}: ${d} map units`).join("; ");
      return choiceProblem(r, { q: `Three linked genes have these distances: ${txt}. Which gene is in the middle?`, correct: m0, wrongs: [x, y], n: 3, hints: ["The two short distances add up to the long one.", "The middle gene appears in both short distances."], steps: [`${d1} + ${d2} = ${d1 + d2}, the ${x}-${y} distance.`, `So **${m0}** lies between ${x} and ${y}.`], data: { mode, pairs, middle: m0 }, eliminate: false });
    }
    const d = r.int(2, 30), N = r.pick([200, 500, 1000, 400]);
    const ex = (N * d) / 100;
    return { q: `Two genes are **${d} map units** apart. In a test cross with **${N}** offspring, how many recombinant offspring are expected?`, a: num(ex), hints: ["Map units = percent recombination.", "Expected = total × distance ÷ 100."], steps: [`$${N} \\times \\dfrac{${d}}{100} = ${fmt(ex)}$`], data: { mode, d, N } };
  },
};

/* ---------- body, Earth and space numbers */
G["sl.weight"] = {
  lesson: "# Weight on other worlds\n\nYour **mass** (how much matter you have) is the same everywhere. Your **weight** is the pull of gravity on that mass, so it changes from world to world.\n\nTo find your weight somewhere else, multiply your Earth weight by that world's gravity compared with Earth's:\n\n- Moon: about 0.17 (one-sixth)\n- Mars and Mercury: 0.38\n- Jupiter: 2.53\n\nIn science units, weight in newtons = mass in kg × g, where g is 9.8 m/s² on Earth, 1.6 on the Moon, 3.7 on Mars and 24.8 on Jupiter.",
  gen(r, level) {
    const worlds = [["the Moon", 0.17, 1.6], ["Mars", 0.38, 3.7], ["Mercury", 0.38, 3.7], ["Venus", 0.91, 8.9], ["Jupiter", 2.53, 24.8], ["Saturn", 1.07, 10.4], ["Neptune", 1.14, 11.2], ["Uranus", 0.9, 8.9]];
    const [w, f, gm] = r.pick(level <= 2 ? worlds.slice(0, 2).concat([worlds[4]]) : worlds);
    const mode = L(level, ["lb", "lb", "lb", "newton", "reverse"]);
    if (mode === "lb") {
      const E = r.pick(level === 1 ? [10, 50, 100, 200] : [40, 60, 75, 80, 90, 120, 150, 180]);
      const ans = roundTo(E * f, 2);
      return { q: `A backpack weighs **${E} pounds** on Earth. Gravity on ${w} is **${f}** times Earth's. How much would the backpack weigh on ${w}?`, a: { kind: "num", value: ans, tol: 0.011, unit: "pounds" }, unit: "pounds", hints: ["Weight there = Earth weight × the gravity factor."], steps: [`$${E} \\times ${f} = ${fmt(ans)}$`, `It would weigh **${fmt(ans)} pounds**.`], data: { mode, E, f, w } };
    }
    if (mode === "newton") {
      const m = r.pick([2, 5, 10, 20, 50, 60, 70]);
      const ans = roundTo(m * gm, 2);
      return { q: `An astronaut's suit has a mass of **${m} kg**. On ${w}, $g = ${gm}$ m/s². What is its weight on ${w}, in newtons?`, a: { kind: "num", value: ans, tol: 0.011, unit: "N" }, unit: "N", hints: ["Weight (N) = mass (kg) × g (m/s²).", "Mass does not change; only g changes."], steps: [`$W = m g = ${m} \\times ${gm} = ${fmt(ans)}$ N`], data: { mode, m, gm, w } };
    }
    const E = r.pick([50, 100, 150, 200, 300]);
    const there = roundTo(E * f, 2);
    return { q: `A rover weighs **${fmt(there)} pounds** on ${w}, where gravity is **${f}** times Earth's. What does it weigh on Earth?`, a: { kind: "num", value: E, tol: 0.011, unit: "pounds" }, unit: "pounds", hints: ["Weight there = Earth weight × factor, so Earth weight = weight there ÷ factor."], steps: [`$${fmt(there)} \\div ${f} = ${E}$`, `It weighs **${E} pounds** on Earth.`], data: { mode, there, f, w } };
  },
};

G["sl.quake"] = {
  lesson: "# Earthquake magnitude\n\nEarthquake magnitude scales are **logarithmic**. Each whole-number step up means:\n\n- **10 times** more ground shaking (wave **amplitude**) on a seismogram, and\n- about **32 times** more **energy** released (exactly $10^{1.5} \\approx 31.6$).\n\nSo a magnitude 6 shakes the ground 10 × 10 = **100 times** more than a magnitude 4, and releases about $10^{1.5 \\times 2} = 1{,}000$ times more energy.\n\nAmplitude ratio $= 10^{\\Delta M}$. Energy ratio $= 10^{1.5\\,\\Delta M}$.",
  gen(r, level, p = {}) {
    const mode = p.mode || "amp";
    if (mode === "amp") {
      const sub = level >= 3 ? r.pick(["ratio", "mag"]) : "ratio";
      const d = r.int(1, L(level, [1, 2, 3, 3, 4]));
      const M1 = r.int(2, 6), M2 = M1 + d;
      if (sub === "ratio") return { q: `How many times greater is the ground-shaking amplitude of a magnitude **${M2}.0** earthquake than a magnitude **${M1}.0** earthquake?`, a: num(10 ** d), unit: "times", hints: ["Each step of magnitude means 10 times the amplitude.", `The difference is ${d}.`], steps: [`$\\Delta M = ${M2} - ${M1} = ${d}$`, `$10^{${d}} = ${big(10 ** d)}$`], data: { mode, sub, M1, M2 } };
      return { q: `An earthquake's amplitude is **${big(10 ** d)} times** that of a magnitude **${M1}.0** earthquake. What is its magnitude?`, a: num(M2), hints: ["Each factor of 10 adds 1 to the magnitude.", `How many 10s multiply to ${big(10 ** d)}?`], steps: [`$${big(10 ** d)} = 10^{${d}}$`, `$${M1} + ${d} = ${M2}$`], data: { mode, sub, M1, M2 } };
    }
    const d = r.pick(L(level, [[2], [1, 2], [1, 2, 3], [0.5, 1.5, 2.5], [0.4, 0.8, 1.2, 2.5, 3]]));
    const M1 = r.pick([4, 4.5, 5, 5.5, 6]), M2 = roundTo(M1 + d, 1);
    const E = 10 ** (1.5 * d);
    const big1 = E >= 1000;
    const ans = big1 ? Math.round(E) : roundTo(E, 1);
    return { q: `About how many times more energy does a magnitude **${fmt(M2)}** earthquake release than a magnitude **${fmt(M1)}** one? Use energy ratio $= 10^{1.5 \\Delta M}$ and round ${big1 ? "to the nearest whole number" : "to one decimal place"}.`, a: { kind: "num", value: ans, tol: big1 ? 0.5001 : 0.0501 }, unit: "times", hints: ["Find the magnitude difference.", "Raise 10 to the power 1.5 × difference."], steps: [`$\\Delta M = ${fmt(d)}$`, `$10^{1.5 \\times ${fmt(d)}} = 10^{${fmt(1.5 * d)}} \\approx ${big(ans)}$`], data: { mode, M1, M2 } };
  },
};

G["sl.epicenter"] = {
  lesson: "# Locating an earthquake\n\nAn earthquake sends out fast **P waves** and slower **S waves**. The farther away a seismograph station is, the bigger the gap (the **S-P lag time**) between their arrivals.\n\nIf P waves travel at $v_P$ and S waves at $v_S$, a station at distance $d$ sees\n\nlag $= \\dfrac{d}{v_S} - \\dfrac{d}{v_P}$, so $d = \\dfrac{\\text{lag}}{\\frac{1}{v_S} - \\frac{1}{v_P}}$.\n\nDistances from **three** stations, drawn as circles on a map, cross at the **epicenter** (triangulation).",
  gen(r, level) {
    const pair = r.pick(level <= 2 ? [[8, 4], [6, 3]] : [[8, 4], [6, 3], [6, 4], [7.5, 5]]);
    const [vp, vs] = pair;
    const k = 1 / (1 / vs - 1 / vp);
    const mode = L(level, ["d", "d", "d", "lag", "arrive"]);
    const lag = r.int(5, 60);
    const d = roundTo(k * lag, 6);
    const base = `P waves travel at **${vp} km/s** and S waves at **${vs} km/s**.`;
    if (mode === "d") return { q: `${base} At a station, the S waves arrive **${lag} s** after the P waves. How far away is the earthquake?`, a: num(d, { unit: "km" }), unit: "km", hints: ["Each kilometer adds $1/v_S - 1/v_P$ seconds of lag.", `$1/${vs} - 1/${vp} = 1/${fmt(k)}$ s per km.`], steps: [`$\\dfrac{1}{${vs}} - \\dfrac{1}{${vp}} = \\dfrac{1}{${fmt(k)}}$ s/km`, `$d = ${lag} \\times ${fmt(k)} = ${fmt(d)}$ km`], data: { mode, vp, vs, lag } };
    if (mode === "lag") return { q: `${base} A station is **${fmt(d)} km** from an earthquake. What S-P lag time does it record, in seconds?`, a: num(lag, { unit: "s" }), unit: "s", hints: ["Lag = d/v_S − d/v_P."], steps: [`$\\dfrac{${fmt(d)}}{${vs}} - \\dfrac{${fmt(d)}}{${vp}} = ${fmt(d / vs)} - ${fmt(d / vp)} = ${lag}$ s`], data: { mode, vp, vs, d } };
    const t = roundTo(d / vp, 2);
    return { q: `${base} A station is **${fmt(d)} km** from an earthquake. How many seconds after the quake do the P waves arrive? Round to two decimal places.`, a: { kind: "num", value: t, tol: 0.0051, unit: "s" }, unit: "s", hints: ["Time = distance ÷ speed."], steps: [`$${fmt(d)} \\div ${vp} \\approx ${fmt(t)}$ s`], data: { mode, vp, vs, d } };
  },
};

G["sl.lapse"] = {
  lesson: "# Temperature and altitude\n\nIn the troposphere, air gets colder as you go up. On average the temperature falls about **6.5 °C for every kilometer** of height (the environmental lapse rate).\n\nT at height = T at ground − 6.5 × height (km)\n\nRising **dry** air parcels cool faster, about **10 °C per km** (the dry adiabatic rate), because they expand as pressure drops. That cooling is why mountaintops are cold and why rising air forms clouds.\n\nRemember to convert meters to kilometers: 1,500 m = 1.5 km.",
  gen(r, level) {
    const mode = L(level, ["km", "m", "m", "zero", "dry"]);
    const T0 = r.int(level >= 3 ? 5 : 15, level >= 3 ? 30 : 35);
    if (mode === "zero") {
      const h = r.pick([1, 1.5, 2, 2.5, 3, 4]);
      const Tg = roundTo(6.5 * h, 2);
      return { q: `The temperature at sea level is **${fmt(Tg)} °C**. Using a lapse rate of 6.5 °C per km, at what height (km) does the temperature reach 0 °C?`, a: num(h, { unit: "km" }), unit: "km", hints: ["The air must cool by the whole sea-level temperature.", "Height = temperature drop ÷ 6.5."], steps: [`$${fmt(Tg)} \\div 6.5 = ${fmt(h)}$ km`], data: { mode, Tg } };
    }
    const rate = mode === "dry" ? 10 : 6.5;
    const hkm = mode === "km" ? r.int(1, 4) : roundTo(r.pick([500, 1000, 1500, 2000, 2500, 3000, 3500, 4000]) / 1000, 3);
    const T = roundTo(T0 - rate * hkm, 2);
    const hTxt = mode === "km" ? `${hkm} km` : `${big(hkm * 1000)} m`;
    const who = mode === "dry" ? `A parcel of dry air at **${T0} °C** rises **${hTxt}**. It cools at 10 °C per km. What is its temperature now?` : `It is **${T0} °C** at the base of a mountain. Using a lapse rate of 6.5 °C per km, what is the temperature **${hTxt}** higher up?`;
    return { q: who, a: { kind: "num", value: T, tol: 0.011, unit: "°C" }, unit: "°C", hints: ["Temperature drop = rate × height in km.", mode === "km" ? "Subtract the drop from the starting temperature." : "Change meters to kilometers first."], steps: [`Height $= ${fmt(hkm)}$ km; drop $= ${rate} \\times ${fmt(hkm)} = ${fmt(rate * hkm)}$ °C`, `$${T0} - ${fmt(rate * hkm)} = ${fmt(T)}$ °C`], data: { mode, T0, hkm, rate } };
  },
};

const ISOTOPES = [["carbon-14", 5730, "years"], ["potassium-40", 1.25, "billion years"], ["uranium-235", 704, "million years"], ["isotope X", 20, "years"], ["isotope Y", 3, "days"]];
G["sl.halfLife"] = {
  lesson: "# Half-life and radiometric dating\n\nA radioactive isotope decays at a steady rate. Its **half-life** is the time for half of any sample to decay.\n\nAfter 1 half-life, 1/2 remains; after 2, 1/4; after 3, 1/8; after n, $\\left(\\frac{1}{2}\\right)^n$.\n\nTo date a rock or fossil, measure the fraction of the parent isotope left, find the number of half-lives, and multiply by the half-life. Carbon-14 (half-life 5,730 years) dates once-living things up to about 50,000 years old; potassium-40 and uranium isotopes date rocks millions to billions of years old.\n\nFor fractions that are not powers of 1/2: $t = t_{1/2} \\times \\log_2\\!\\left(\\dfrac{N_0}{N}\\right) = t_{1/2} \\times \\dfrac{\\ln(N_0/N)}{\\ln 2}$.",
  gen(r, level) {
    let n = r.int(1, L(level, [3, 4, 4, 5, 5]));
    const [iso, th, unit] = r.pick(ISOTOPES);
    // Earth is ~4.5 billion years old: potassium-40 ages must stay below that (3 half-lives = 3.75 billion years).
    if (iso === "potassium-40") n = Math.min(n, 3);
    const mode = L(level, ["pct", "grams", "age", "age2", "log"]);
    if (mode === "pct") {
      const P = roundTo(100 / 2 ** n, 4);
      return { q: `What percent of a radioactive sample remains after **${n}** half-li${n === 1 ? "fe" : "ves"}?`, a: num(P, { unit: "%" }), unit: "%", hints: ["Each half-life cuts the amount in half.", "Start at 100% and halve it."], steps: [Array.from({ length: n + 1 }, (_, i) => `${fmt(100 / 2 ** i)}%`).join(" → "), `**${fmt(P)}%** remains.`], data: { mode, n } };
    }
    if (mode === "grams") {
      const g0 = 2 ** n * r.pick([1, 2, 3, 5, 10]);
      const ans = g0 / 2 ** n;
      return { q: `A sample has **${g0} g** of ${iso} (half-life ${fmt(th)} ${unit}). How many grams remain after **${fmt(n * th)} ${unit}**?`, a: num(ans, { unit: "g" }), unit: "g", hints: ["How many half-lives is that?", `${fmt(n * th)} ÷ ${fmt(th)} = ${n} half-lives.`], steps: [`$${fmt(n * th)} \\div ${fmt(th)} = ${n}$ half-lives`, `$${g0} \\times (1/2)^{${n}} = ${fmt(ans)}$ g`], data: { mode, n, g0, th } };
    }
    if (mode === "age") {
      const ans = roundTo(n * th, 4);
      return { q: `A sample has **1/${2 ** n}** of its original ${iso} left. The half-life is ${fmt(th)} ${unit}. How old is the sample, in ${unit}?`, a: num(ans, { unit }), unit, hints: ["How many times do you halve 1 to reach this fraction?", `1/${2 ** n} = (1/2)^${n}.`], steps: [`$1/${2 ** n} = (1/2)^{${n}}$, so ${n} half-li${n === 1 ? "fe has" : "ves have"} passed.`, `$${n} \\times ${fmt(th)} = ${fmt(ans)}$ ${unit}`], data: { mode, n, th } };
    }
    if (mode === "age2") {
      const g0 = 2 ** n * r.pick([3, 5, 10, 25]);
      const g = g0 / 2 ** n;
      const ans = roundTo(n * th, 4);
      const thing = iso === "carbon-14" ? ["A bone from an ancient animal had", "when the animal died", "bone"] : /^isotope/.test(iso) ? ["A lab sample started with", "", "sample"] : ["A rock formed with", "", "rock"];
      return { q: `${thing[0]} **${g0} mg** of ${iso}${thing[1] ? " " + thing[1] : ""}; now **${fmt(g)} mg** remain. The half-life is ${fmt(th)} ${unit}. How old is the ${thing[2]}, in ${unit}?`, a: num(ans, { unit }), unit, hints: ["Find the fraction left, then the number of half-lives."], steps: [`$${fmt(g)} / ${g0} = 1/${2 ** n} = (1/2)^{${n}}$`, `$${n} \\times ${fmt(th)} = ${fmt(ans)}$ ${unit}`], data: { mode, n, th, g0 } };
    }
    const left = r.pick(iso === "potassium-40" ? [90, 80, 70, 60, 40, 30, 20] : [90, 80, 70, 60, 40, 30, 20, 10, 5]);
    const t = th * Math.log(100 / left) / Math.log(2);
    const ans = roundTo(t, th >= 100 ? 0 : 2);
    return { q: `A sample retains **${left}%** of its original ${iso} (half-life ${fmt(th)} ${unit}). How old is it, in ${unit}? Round ${th >= 100 ? "to the nearest whole number" : "to two decimal places"}.`, a: { kind: "num", value: ans, tol: Math.max(Math.abs(ans) * 0.002, th >= 100 ? 0.5001 : 0.0101), unit }, unit, hints: ["Use $t = t_{1/2} \\log_2(N_0/N)$.", `$N_0/N = 100/${left}$.`], steps: [`$t = ${fmt(th)} \\times \\dfrac{\\ln(100/${left})}{\\ln 2}$`, `$t \\approx ${fmt(ans)}$ ${unit}`], data: { mode, left, th } };
  },
};

const C_KMS = 300000;
G["sl.lightTime"] = {
  lesson: "# Light travel time\n\nLight is the fastest thing in the universe: about **300,000 km per second**. Even so, space is so big that light takes time to cross it.\n\ntime = distance ÷ speed of light\n\n- Moon (384,000 km): about 1.3 seconds.\n- Sun (150 million km): about 500 seconds, roughly 8⅓ minutes. The sunlight you see left the Sun 8 minutes ago!\n\nRadio signals also travel at light speed, which is why a message to Mars takes several minutes each way.",
  gen(r, level) {
    const mode = L(level, ["moon", "sun", "planet", "reverse", "round"]);
    if (mode === "moon") {
      const d = r.pick([384000, 360000, 405000, 390000]);
      const t = roundTo(d / C_KMS, 2);
      return { q: `The Moon is about **${big(d)} km** from Earth. Light travels **300,000 km/s**. How many seconds does moonlight take to reach us? Round to two decimal places.`, a: { kind: "num", value: t, tol: 0.0051, unit: "s" }, unit: "s", hints: ["time = distance ÷ speed"], steps: [`$${big(d)} \\div 300{,}000 = ${fmt(t)}$ s`], data: { mode, d } };
    }
    if (mode === "sun") {
      const d = r.pick([150, 147, 152, 108, 228]);
      const body = { 150: "the Sun (average)", 147: "the Sun (in January)", 152: "the Sun (in July)", 108: "the Sun, as seen from Venus", 228: "the Sun, as seen from Mars" }[d];
      const t = roundTo((d * 1e6) / C_KMS, 1);
      return { q: `The distance to ${body} is about **${d} million km**. Light travels **300,000 km/s**. How many seconds does sunlight take to travel that far?`, a: { kind: "num", value: t, tol: 0.051, unit: "s" }, unit: "s", hints: ["Write the distance in km: multiply millions by 1,000,000.", "Divide by 300,000."], steps: [`$${big(d * 1e6)} \\div 300{,}000 = ${fmt(t)}$ s`], data: { mode, d } };
    }
    if (mode === "planet") {
      const pl = r.pick(PLANETS.filter((x) => x.au > 1));
      const dm = roundTo(pl.au * 150, 1);
      const tm = roundTo((dm * 1e6) / C_KMS / 60, 1);
      return { q: `${pl.name} is about **${fmt(dm)} million km** from the Sun. How many **minutes** does sunlight take to reach it? Light travels 300,000 km/s. Round to one decimal place.`, a: { kind: "num", value: tm, tol: 0.051, unit: "min" }, unit: "min", hints: ["Find the time in seconds first.", "Divide seconds by 60 to get minutes."], steps: [`$${fmt(dm)} \\times 10^6 \\div 300{,}000 = ${fmt((dm * 1e6) / C_KMS)}$ s`, `$\\div 60 \\approx ${fmt(tm)}$ min`], data: { mode, dm } };
    }
    if (mode === "reverse") {
      const tmin = r.pick([2, 3, 4, 5, 10, 12, 20, 40]);
      const dm = (tmin * 60 * C_KMS) / 1e6;
      return { q: `A radio signal from a spacecraft takes **${tmin} minutes** to reach Earth. Radio waves travel at the speed of light, 300,000 km/s. How far away is the spacecraft, in **millions of km**?`, a: num(dm, { unit: "million km" }), unit: "million km", hints: ["Change minutes to seconds.", "distance = speed × time"], steps: [`$${tmin} \\times 60 = ${tmin * 60}$ s`, `$${tmin * 60} \\times 300{,}000 = ${big(dm * 1e6)}$ km $= ${fmt(dm)}$ million km`], data: { mode, tmin } };
    }
    const dm = r.pick([56, 78, 100, 140, 225, 300, 400]);
    const tmin = roundTo((2 * dm * 1e6) / C_KMS / 60, 1);
    return { q: `Mars is currently **${dm} million km** from Earth. A controller sends a command to a rover and waits for its reply. How many **minutes** is the round trip? (Light speed 300,000 km/s; ignore processing time; round to one decimal place.)`, a: { kind: "num", value: tmin, tol: 0.051, unit: "min" }, unit: "min", hints: ["A round trip is twice the distance.", "Find seconds, then divide by 60."], steps: [`$2 \\times ${dm} \\times 10^6 \\div 300{,}000 = ${fmt((2 * dm * 1e6) / C_KMS)}$ s`, `$\\div 60 \\approx ${fmt(tmin)}$ min`], data: { mode, dm } };
  },
};

G["sl.lightYear"] = {
  lesson: "# Light-years and parsecs\n\nA **light-year** is a distance, not a time: how far light travels in one year, about **9.46 trillion km**.\n\n- The nearest star beyond the Sun, Proxima Centauri, is about 4.2 light-years away, so we see it as it was 4.2 years ago.\n- Distance in km = light-years × 9.46 trillion.\n\nAstronomers also use the **parsec**: 1 parsec ≈ **3.26 light-years**.\n\nA spacecraft moving at a fraction $f$ of light speed takes $d / f$ years to cross $d$ light-years.",
  gen(r, level) {
    const mode = L(level, ["ago", "km", "ly", "pc", "travel"]);
    const d = r.pick([4, 8, 11, 25, 40, 65, 100, 300, 640]);
    if (mode === "ago") return { q: `A star is **${d} light-years** away. How many years ago did the light we see tonight leave the star?`, a: num(d, { unit: "years" }), unit: "years", hints: ["A light-year is the distance light travels in one year."], steps: [`Light needs ${d} years to travel ${d} light-years, so it left **${d} years** ago.`], data: { mode, d } };
    if (mode === "km") { const ans = roundTo(d * 9.46, 2); return { q: `A star is **${d} light-years** away. How far is that in **trillions of km**? (1 light-year ≈ 9.46 trillion km)`, a: { kind: "num", value: ans, tol: 0.011, unit: "trillion km" }, unit: "trillion km", hints: ["Multiply by 9.46."], steps: [`$${d} \\times 9.46 = ${fmt(ans)}$ trillion km`], data: { mode, d } }; }
    if (mode === "ly") { const km = roundTo(d * 9.46, 2); return { q: `A nebula is **${fmt(km)} trillion km** away. How many light-years is that? (1 light-year ≈ 9.46 trillion km)`, a: { kind: "num", value: d, tol: 0.011, unit: "light-years" }, unit: "light-years", hints: ["Divide by 9.46."], steps: [`$${fmt(km)} \\div 9.46 = ${d}$ light-years`], data: { mode, km } }; }
    if (mode === "pc") { const pc = r.pick([1.3, 2, 5, 10, 20, 50, 100]); const ans = roundTo(pc * 3.26, 2); return { q: `A star is **${fmt(pc)} parsecs** away. How many light-years is that? (1 pc ≈ 3.26 ly)`, a: { kind: "num", value: ans, tol: 0.011, unit: "ly" }, unit: "ly", hints: ["Multiply parsecs by 3.26."], steps: [`$${fmt(pc)} \\times 3.26 = ${fmt(ans)}$ ly`], data: { mode, pc } }; }
    const f = r.pick([0.1, 0.2, 0.25, 0.5]);
    const ans = roundTo(d / f, 4);
    return { q: `A future probe travels at **${fmt(f)}** times the speed of light. How many years would it take to reach a star **${d} light-years** away?`, a: num(ans, { unit: "years" }), unit: "years", hints: ["Light would take d years.", "Going at a fraction f of light speed takes d ÷ f years."], steps: [`$${d} \\div ${fmt(f)} = ${fmt(ans)}$ years`], data: { mode, d, f } };
  },
};

const AU1 = { Mercury: 0.4, Venus: 0.7, Earth: 1, Mars: 1.5, Jupiter: 5.2, Saturn: 9.5, Uranus: 19.2, Neptune: 30.1 };
G["sl.scale"] = {
  lesson: "# Scale models of the solar system\n\nThe solar system is mostly empty space. A **scale model** shrinks every distance by the same factor.\n\nAstronomers measure solar-system distances in **astronomical units (AU)**: 1 AU is the average Earth-Sun distance, about 150 million km.\n\nIf 1 AU is shown as $s$ cm, a planet at $a$ AU sits $a \\times s$ cm from the model Sun. Approximate distances: Mercury 0.4 AU, Venus 0.7, Earth 1, Mars 1.5, Jupiter 5.2, Saturn 9.5, Uranus 19.2, Neptune 30.1.\n\nEven with Earth just 10 cm from the Sun, Neptune would be 3 m away!",
  gen(r, level) {
    const names = Object.keys(AU1).filter((n) => n !== "Earth");
    const pl = r.pick(names), a = AU1[pl];
    const mode = L(level, ["cm", "cm", "m", "m", "reverse"]);
    if (mode === "cm") { const s = r.pick([2, 4, 5, 10]); const ans = roundTo(a * s, 4); return { q: `In a model, Earth is **${s} cm** from the Sun (1 AU = ${s} cm). ${pl} is **${a} AU** from the Sun. How far from the model Sun should ${pl} be placed, in cm?`, a: num(ans, { unit: "cm" }), unit: "cm", hints: ["Multiply the distance in AU by the cm per AU."], steps: [`$${a} \\times ${s} = ${fmt(ans)}$ cm`], data: { mode, pl, s } }; }
    if (mode === "m") { const s = r.pick([10, 20, 25, 50]); const ans = roundTo((a * s) / 100, 4); return { q: `In a schoolyard model, 1 AU = **${s} cm**. ${pl} is **${a} AU** from the Sun. How many **meters** from the model Sun is ${pl}?`, a: num(ans, { unit: "m" }), unit: "m", hints: ["Find the distance in cm first.", "Divide by 100 to change cm to m."], steps: [`$${a} \\times ${s} = ${fmt(a * s)}$ cm`, `$${fmt(a * s)} \\div 100 = ${fmt(ans)}$ m`], data: { mode, pl, s } }; }
    const s = r.pick([5, 10, 20, 50]);
    const placed = roundTo(a * s, 4);
    return { q: `In a model, ${pl} (${a} AU from the Sun) is placed **${fmt(placed)} cm** from the model Sun. How far from the model Sun should Earth (1 AU) be placed, in cm?`, a: num(s, { unit: "cm" }), unit: "cm", hints: ["Find how many cm stand for 1 AU.", "Divide the model distance by the AU distance."], steps: [`$${fmt(placed)} \\div ${a} = ${s}$ cm per AU`, `Earth goes **${s} cm** from the Sun.`], data: { mode, pl, placed } };
  },
};

G["sl.kepler"] = {
  lesson: "# Kepler's third law\n\nFor objects orbiting the Sun, the square of the orbital period $P$ (in years) equals the cube of the average distance $a$ (in AU):\n\n$P^2 = a^3$\n\nSo $P = a^{3/2} = \\sqrt{a^3}$ and $a = P^{2/3} = \\sqrt[3]{P^2}$.\n\nExample: an asteroid at $a = 4$ AU has $P = \\sqrt{64} = 8$ years. Farther planets not only travel a longer path; they also move more slowly.",
  gen(r, level) {
    const mode = L(level, ["P", "P", "a", "Preal", "areal"]);
    if (mode === "P") { const k = r.int(2, 5); return { q: `An asteroid orbits the Sun at an average distance of **${k * k} AU**. Using $P^2 = a^3$, what is its orbital period in years?`, a: num(k ** 3, { unit: "years" }), unit: "years", hints: ["Cube the distance, then take the square root."], steps: [`$a^3 = ${k * k}^3 = ${k ** 6}$`, `$P = \\sqrt{${k ** 6}} = ${k ** 3}$ years`], data: { mode, a: k * k } }; }
    if (mode === "a") { const k = r.int(2, 5); return { q: `A comet takes **${k ** 3} years** to orbit the Sun. Using $P^2 = a^3$, what is its average distance from the Sun in AU?`, a: num(k * k, { unit: "AU" }), unit: "AU", hints: ["Square the period, then take the cube root."], steps: [`$P^2 = ${k ** 3}^2 = ${k ** 6}$`, `$a = \\sqrt[3]{${k ** 6}} = ${k * k}$ AU`], data: { mode, P: k ** 3 } }; }
    if (mode === "Preal") { const a = r.pick([1.5, 2.5, 2.8, 3.2, 5.2, 9.5, 19.2, 30.1, 0.7, 0.4]); const ans = roundTo(a ** 1.5, 2); return { q: `An object orbits the Sun at **${a} AU**. Using $P^2 = a^3$, find its period in years, to two decimal places.`, a: { kind: "num", value: ans, tol: 0.011, unit: "years" }, unit: "years", hints: ["$P = a^{3/2} = \\sqrt{a^3}$"], steps: [`$P = \\sqrt{${a}^3} = \\sqrt{${fmt(a ** 3, 4)}} \\approx ${fmt(ans)}$ years`], data: { mode, a } }; }
    const P = r.pick([0.24, 0.62, 1.88, 4.6, 11.86, 29.46, 84, 164.8, 76]); const ans = roundTo(P ** (2 / 3), 2);
    return { q: `An object takes **${P} years** to orbit the Sun. Using $P^2 = a^3$, find its average distance in AU, to two decimal places.`, a: { kind: "num", value: ans, tol: 0.011, unit: "AU" }, unit: "AU", hints: ["$a = P^{2/3} = \\sqrt[3]{P^2}$"], steps: [`$a = \\sqrt[3]{${P}^2} = \\sqrt[3]{${fmt(P * P, 4)}} \\approx ${fmt(ans)}$ AU`], data: { mode, P } };
  },
};

G["sl.parallax"] = {
  lesson: "# Stellar parallax\n\nAs Earth orbits the Sun, nearby stars seem to shift slightly against distant background stars. Half of that yearly shift is the **parallax angle** $p$, measured in **arcseconds** (1/3600 of a degree).\n\n$d\\ (\\text{parsecs}) = \\dfrac{1}{p\\ (\\text{arcseconds})}$\n\nA star with $p = 0.5''$ is 2 parsecs away. Smaller parallax means a more distant star. 1 parsec ≈ 3.26 light-years. Modern satellites measure parallaxes in **milliarcseconds** (mas): $d = 1000 / p_{mas}$ parsecs.",
  gen(r, level) {
    const mode = L(level, ["d", "d", "ly", "p", "mas"]);
    if (mode === "d") { const p = r.pick([0.1, 0.2, 0.25, 0.5, 0.05, 0.04, 0.125]); const d = roundTo(1 / p, 4); return { q: `A star has a parallax of **${fmt(p)} arcseconds**. How far away is it, in parsecs?`, a: num(d, { unit: "pc" }), unit: "pc", hints: ["d = 1 ÷ p"], steps: [`$d = 1 \\div ${fmt(p)} = ${fmt(d)}$ pc`], data: { mode, p } }; }
    if (mode === "ly") { const p = r.pick([0.1, 0.2, 0.25, 0.5, 0.05]); const d = 1 / p; const ly = roundTo(d * 3.26, 2); return { q: `A star has a parallax of **${fmt(p)}″**. How far away is it in light-years? (1 pc = 3.26 ly)`, a: { kind: "num", value: ly, tol: 0.011, unit: "ly" }, unit: "ly", hints: ["Find the distance in parsecs first.", "Multiply by 3.26."], steps: [`$d = 1/${fmt(p)} = ${fmt(d)}$ pc`, `$${fmt(d)} \\times 3.26 = ${fmt(ly)}$ ly`], data: { mode, p } }; }
    if (mode === "p") { const d = r.pick([2, 4, 5, 8, 10, 20, 25]); const p = roundTo(1 / d, 4); return { q: `A star is **${d} parsecs** away. What is its parallax angle in arcseconds?`, a: { kind: "num", value: p, tol: 0.0001 }, unit: "″", hints: ["p = 1 ÷ d"], steps: [`$p = 1 \\div ${d} = ${fmt(p)}''$`], data: { mode, d } }; }
    const mas = r.pick([2, 4, 5, 8, 10, 20, 50, 100]); const d = 1000 / mas; const ly = roundTo(d * 3.26, 1);
    return { q: `A space telescope measures a star's parallax as **${mas} milliarcseconds**. How far away is the star, in light-years? (1 pc = 3.26 ly; round to one decimal place)`, a: { kind: "num", value: ly, tol: 0.051, unit: "ly" }, unit: "ly", hints: ["d (pc) = 1000 ÷ parallax in mas.", "Then multiply by 3.26."], steps: [`$d = 1000/${mas} = ${fmt(d)}$ pc`, `$${fmt(d)} \\times 3.26 \\approx ${fmt(ly)}$ ly`], data: { mode, mas } };
  },
};

G["sl.lincoln"] = {
  lesson: "# Estimating population size\n\nEcologists cannot count every animal, so they use **mark and recapture**:\n\n1. Catch and mark M animals, then release them.\n2. Later, catch C animals. Count how many of them, R, are marked.\n3. Assume the marked fraction in the sample equals the marked fraction in the whole population:\n\n$\\dfrac{R}{C} = \\dfrac{M}{N}$, so $N = \\dfrac{M \\times C}{R}$.\n\n**Population density** = number of individuals ÷ area.",
  gen(r, level) {
    const R = r.int(2, 12), M = R * r.int(3, 10), C = r.pick([20, 30, 40, 50, 60, 80, 100]);
    const N = (M * C) / R;
    const mode = L(level, ["N", "N", "N", "density", "M"]);
    if (mode === "density") { const area = r.pick([2, 4, 5, 10, 20]); const ans = roundTo(N / area, 2); return { q: `Biologists mark **${M}** frogs in a ${area}-hectare marsh. Later they catch **${C}** frogs, and **${R}** are marked. Estimate the population density in frogs per hectare (to two decimal places if needed).`, a: { kind: "num", value: ans, tol: 0.011, unit: "frogs/ha" }, unit: "frogs per hectare", hints: ["First estimate N = M × C ÷ R.", "Then divide by the area."], steps: [`$N = ${M} \\times ${C} \\div ${R} = ${N}$`, `$${N} \\div ${area} = ${fmt(ans)}$ frogs per hectare`], data: { mode, M, C, R, area } }; }
    if (mode === "M") return { q: `A lake is estimated to hold **${N}** fish. Biologists caught **${C}** fish, and **${R}** of them were marked. How many fish had been marked and released?`, a: num(M), hints: ["Use N = M × C ÷ R and solve for M.", "M = N × R ÷ C"], steps: [`$M = ${N} \\times ${R} \\div ${C} = ${M}$`], data: { mode, N, C, R } };
    return { q: `Scientists mark and release **${M}** turtles. A month later they catch **${C}** turtles, and **${R}** of them are marked. Estimate the total turtle population.`, a: num(N), hints: ["The fraction marked in the sample should match the fraction marked in the population.", "N = M × C ÷ R"], steps: [`$N = \\dfrac{${M} \\times ${C}}{${R}} = \\dfrac{${M * C}}{${R}} = ${N}$`], data: { mode, M, C, R } };
  },
};

G["sl.popGrowth"] = {
  lesson: "# Population growth\n\nA population changes through births, deaths, immigration and emigration:\n\nchange = (births + immigrants) − (deaths + emigrants)\n\n**Growth rate** (percent per year) = (births − deaths) ÷ population × 100.\n\nWith unlimited resources, populations grow **exponentially**: they double again and again. After n doubling periods, $N = N_0 \\times 2^n$.\n\nThe **rule of 70** estimates doubling time: doubling time ≈ 70 ÷ growth rate (%). A population growing 2% per year doubles in about 35 years.",
  gen(r, level) {
    const mode = L(level, ["change", "rate", "double", "doublings", "rule70"]);
    if (mode === "change") { const N = r.int(10, 90) * 10, B = r.int(5, 60), D = r.int(5, 60); const ans = N + B - D; return { q: `A deer herd has **${N}** deer. This year **${B}** fawns are born and **${D}** deer die. How many deer are there at the end of the year?`, a: num(ans), hints: ["Add the births and subtract the deaths."], steps: [`$${N} + ${B} - ${D} = ${ans}$`], data: { mode, N, B, D } }; }
    if (mode === "rate") { const N = r.pick([1000, 2000, 5000, 10000]); const ratePct = r.pick([1, 2, 3, 4, 5, 0.5, 1.5]); const D = r.int(10, 50) * N / 1000; const B = D + (ratePct * N) / 100; return { q: `A town of **${big(N)}** people has **${fmt(B)}** births and **${fmt(D)}** deaths in a year (no one moves in or out). What is its growth rate, in percent per year?`, a: num(ratePct, { unit: "%" }), unit: "%", hints: ["Growth = births − deaths.", "Divide by the population and multiply by 100."], steps: [`$${fmt(B)} - ${fmt(D)} = ${fmt(B - D)}$`, `$${fmt(B - D)} \\div ${big(N)} \\times 100 = ${fmt(ratePct)}\\%$`], data: { mode, N, B, D } }; }
    if (mode === "double") { const N0 = r.pick([10, 25, 50, 100, 200]), td = r.pick([20, 30, 1, 2]), n = r.int(2, 6); const unit = td <= 2 ? "hours" : "minutes"; const ans = N0 * 2 ** n; return { q: `A bacteria culture starts with **${N0}** cells and doubles every **${td} ${unit}**. How many cells are there after **${n * td} ${unit}**?`, a: num(ans), hints: ["How many doubling periods fit in that time?", `${n * td} ÷ ${td} = ${n} doublings.`], steps: [`$${n * td} \\div ${td} = ${n}$ doublings`, `$${N0} \\times 2^{${n}} = ${big(ans)}$`], data: { mode, N0, n } }; }
    if (mode === "doublings") { const N0 = r.pick([100, 250, 500, 1000]), n = r.int(2, 7), td = r.pick([3, 5, 10, 20]); const ans = n * td; return { q: `A population of **${N0}** doubles every **${td} years**. How many years until it reaches **${big(N0 * 2 ** n)}**?`, a: num(ans, { unit: "years" }), unit: "years", hints: ["Divide the target by the start to find the growth factor.", "Count how many doublings make that factor."], steps: [`$${big(N0 * 2 ** n)} \\div ${N0} = ${2 ** n} = 2^{${n}}$`, `$${n} \\times ${td} = ${ans}$ years`], data: { mode, N0, n, td } }; }
    const rate = r.pick([1, 2, 3.5, 5, 7, 10, 1.4, 0.7]); const ans = roundTo(70 / rate, 2);
    return { q: `A population grows at **${fmt(rate)}%** per year. Using the rule of 70, about how many years will it take to double?`, a: { kind: "num", value: ans, tol: 0.011, unit: "years" }, unit: "years", hints: ["Doubling time ≈ 70 ÷ growth rate (in %)."], steps: [`$70 \\div ${fmt(rate)} = ${fmt(ans)}$ years`], data: { mode, rate } };
  },
};

G["sl.logistic"] = {
  lesson: "# Population growth models\n\n**Exponential growth** (unlimited resources): $\\dfrac{dN}{dt} = rN$, giving $N(t) = N_0 e^{rt}$. The curve is J-shaped.\n\n**Logistic growth** (limited resources): $\\dfrac{dN}{dt} = rN\\left(1 - \\dfrac{N}{K}\\right)$, where $K$ is the **carrying capacity**. Growth is fastest when $N = K/2$ and slows to zero as N approaches K, giving an S-shaped curve.\n\nHere $r$ is the per-capita growth rate (per unit time).",
  gen(r, level) {
    const mode = L(level, ["exp", "log", "log", "half", "cont"]);
    const rr = r.pick([0.1, 0.2, 0.25, 0.4, 0.5]);
    if (mode === "exp") { const N = r.pick([100, 200, 400, 500, 1000]); const ans = roundTo(rr * N, 4); return { q: `A population of **${N}** grows exponentially with $r = ${rr}$ per year. What is its growth rate $dN/dt$ (individuals per year)?`, a: num(ans), hints: ["$dN/dt = rN$"], steps: [`$dN/dt = ${rr} \\times ${N} = ${fmt(ans)}$`], data: { mode, rr, N } }; }
    if (mode === "log") { const K = r.pick([1000, 2000, 500, 800]); const N = K * r.pick([0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9]); const ans = roundTo(rr * N * (1 - N / K), 2); return { q: `A population grows logistically with $r = ${rr}$ per year and carrying capacity $K = ${big(K)}$. What is $dN/dt$ when $N = ${big(N)}$?`, a: { kind: "num", value: ans, tol: 0.011 }, hints: ["$dN/dt = rN(1 - N/K)$", `$1 - ${N}/${K} = ${fmt(1 - N / K)}$`], steps: [`$dN/dt = ${rr} \\times ${N} \\times \\left(1 - \\dfrac{${N}}{${K}}\\right) = ${fmt(ans)}$`], data: { mode, rr, N, K } }; }
    if (mode === "half") { const K = r.pick([600, 1000, 1200, 5000, 800]); return { q: `In logistic growth with carrying capacity $K = ${big(K)}$, at what population size is the growth rate $dN/dt$ greatest?`, a: num(K / 2), hints: ["$rN(1 - N/K)$ is a downward parabola in N.", "Its peak is halfway between 0 and K."], steps: [`Maximum at $N = K/2 = ${big(K / 2)}$`], data: { mode, K } }; }
    const N0 = r.pick([50, 100, 200, 500]), t = r.pick([2, 3, 5, 8, 10]);
    const ans = Math.round(N0 * Math.exp(rr * t));
    return { q: `A population of **${N0}** grows continuously with $r = ${rr}$ per year. Using $N = N_0 e^{rt}$, what is the population after **${t} years**? Round to the nearest whole number.`, a: { kind: "num", value: ans, tol: Math.max(1.0001, ans * 0.002) }, hints: ["Compute $rt$ first.", "Then $N_0 e^{rt}$."], steps: [`$rt = ${rr} \\times ${t} = ${fmt(rr * t)}$`, `$${N0} e^{${fmt(rr * t)}} \\approx ${big(ans)}$`], data: { mode, rr, N0, t } };
  },
};

G["sl.cardiac"] = {
  lesson: "# Cardiac output\n\n**Cardiac output** is the volume of blood the heart pumps each minute:\n\ncardiac output = heart rate × stroke volume\n\n- **Heart rate**: beats per minute (resting adults: about 60-100).\n- **Stroke volume**: blood pumped per beat (about 70 mL at rest).\n\nAt rest, 70 beats/min × 70 mL = 4,900 mL ≈ 4.9 L per minute, roughly your whole blood volume every minute! During exercise both heart rate and stroke volume rise.\n\nRemember 1 L = 1,000 mL.",
  gen(r, level) {
    const HR = r.int(55, 100), SV = r.int(55, 95);
    const CO = roundTo((HR * SV) / 1000, 3);
    const mode = L(level, ["co", "co", "sv", "hr", "day"]);
    if (mode === "co") return { q: `A person's heart beats **${HR} times per minute** and pumps **${SV} mL** per beat. What is the cardiac output in **liters per minute**?`, a: { kind: "num", value: CO, tol: 0.0011, unit: "L/min" }, unit: "L/min", hints: ["Multiply heart rate by stroke volume.", "Divide mL by 1,000 to get liters."], steps: [`$${HR} \\times ${SV} = ${HR * SV}$ mL/min`, `$= ${fmt(CO)}$ L/min`], data: { mode, HR, SV } };
    if (mode === "sv") return { q: `A heart pumps **${big(HR * SV)} mL** of blood per minute at **${HR} beats per minute**. What is the stroke volume in mL?`, a: num(SV, { unit: "mL" }), unit: "mL", hints: ["Stroke volume = cardiac output ÷ heart rate."], steps: [`$${HR * SV} \\div ${HR} = ${SV}$ mL`], data: { mode, HR, SV } };
    if (mode === "hr") return { q: `During a jog, the heart pumps **${big(HR * SV * 2)} mL/min** with a stroke volume of **${SV * 2} mL**. What is the heart rate in beats per minute?`, a: num(HR), unit: "beats/min", hints: ["Heart rate = cardiac output ÷ stroke volume."], steps: [`$${HR * SV * 2} \\div ${SV * 2} = ${HR}$ beats/min`], data: { mode, HR, SV } };
    const day = roundTo(((HR * SV) / 1000) * 60 * 24, 1);
    return { q: `A resting heart beats **${HR} times per minute**, pumping **${SV} mL** each beat. How many **liters** does it pump in one day? Round to one decimal place.`, a: { kind: "num", value: day, tol: 0.051, unit: "L" }, unit: "L", hints: ["Find liters per minute first.", "A day has 60 × 24 = 1,440 minutes."], steps: [`$${HR} \\times ${SV} = ${HR * SV}$ mL/min $= ${fmt((HR * SV) / 1000)}$ L/min`, `$${fmt((HR * SV) / 1000)} \\times 1440 \\approx ${fmt(day)}$ L`], data: { mode, HR, SV } };
  },
};

const ENV_SETS = [
  ["Tons of material recycled by a town", "tons", 200, 600], ["Frogs counted at a pond each spring", "frogs", 20, 90], ["Bird species seen in a city park", "species", 15, 60],
  ["Hectares of forest in a reserve", "hectares", 800, 1500], ["Average summer river temperature", "°C", 14, 26], ["Bags of litter collected at a beach cleanup", "bags", 30, 120],
];
G["sl.envData"] = {
  lesson: "# Reading environmental data\n\nScientists track the environment with measurements over time: animal counts, temperatures, recycling totals, forest area.\n\n- **Read** a value from the graph by finding the bar for that year.\n- **Change** = later value − earlier value (negative means a decrease).\n- **Mean** = sum of values ÷ number of values.\n- **Percent change** = (new − old) ÷ old × 100.\n- **Average yearly change** = (last − first) ÷ number of years between them.\n\nTrends help scientists judge whether conservation efforts are working.",
  gen(r, level) {
    const [title, unit, lo, hi] = r.pick(ENV_SETS);
    const n = L(level, [4, 4, 5, 5, 6]);
    const y0 = r.int(2015, 2019);
    const labels = Array.from({ length: n }, (_, i) => String(y0 + i));
    const values = labels.map(() => r.int(lo, hi));
    const visual = { type: "bars", labels, values, title, yLabel: unit };
    const mode = L(level, ["read", "diff", "mean", "pct", "avgChange"]);
    const data = { mode, values, labels };
    if (mode === "read") { const i = r.int(0, n - 1); return { q: `The graph shows: ${title.toLowerCase()}. What was the value in **${labels[i]}**?`, a: num(values[i], { unit }), unit, visual, hints: ["Find the bar for that year and read across to the scale."], steps: [`The ${labels[i]} bar reaches **${values[i]}** ${unit}.`], data: { ...data, i } }; }
    if (mode === "diff") { const i = r.int(0, n - 2), j = r.int(i + 1, n - 1); const ans = values[j] - values[i]; return { q: `The graph shows: ${title.toLowerCase()}. By how much did the value change from **${labels[i]}** to **${labels[j]}**? (Use a negative number for a decrease.)`, a: num(ans, { unit }), unit, visual, hints: ["Change = later value − earlier value."], steps: [`$${values[j]} - ${values[i]} = ${ans}$`], data: { ...data, i, j } }; }
    if (mode === "mean") { const m = roundTo(values.reduce((s, x) => s + x, 0) / n, 1); return { q: `The graph shows: ${title.toLowerCase()}. What is the mean of the values? Round to one decimal place.`, a: { kind: "num", value: m, tol: 0.051, unit }, unit, visual, hints: ["Add all the values.", `Divide by ${n}.`], steps: [`Sum $= ${values.join(" + ")} = ${values.reduce((s, x) => s + x, 0)}$`, `Mean $= ${values.reduce((s, x) => s + x, 0)} \\div ${n} \\approx ${fmt(m)}$`], data }; }
    if (mode === "pct") { const pc = roundTo(((values[n - 1] - values[0]) / values[0]) * 100, 1); return { q: `The graph shows: ${title.toLowerCase()}. What was the percent change from **${labels[0]}** to **${labels[n - 1]}**? Round to one decimal place (negative for a decrease).`, a: { kind: "num", value: pc, tol: 0.051, unit: "%" }, unit: "%", visual, hints: ["Percent change = (new − old) ÷ old × 100."], steps: [`$\\dfrac{${values[n - 1]} - ${values[0]}}{${values[0]}} \\times 100 \\approx ${fmt(pc)}\\%$`], data }; }
    const avg = roundTo((values[n - 1] - values[0]) / (n - 1), 2);
    return { q: `The graph shows: ${title.toLowerCase()}. What was the average change per year from **${labels[0]}** to **${labels[n - 1]}**? Round to two decimal places.`, a: { kind: "num", value: avg, tol: 0.011, unit: `${unit} per year` }, unit: `${unit}/year`, visual, hints: ["Total change = last − first.", `There are ${n - 1} years between them.`], steps: [`$(${values[n - 1]} - ${values[0]}) \\div ${n - 1} \\approx ${fmt(avg)}$`], data };
  },
};

const SP_NAMES = ["oak", "maple", "pine", "birch", "beech", "ash", "willow", "cedar"];
G["sl.simpson"] = {
  lesson: "# Measuring biodiversity\n\n**Species richness** is the number of different species in an area. **Total abundance** is the number of individuals.\n\nRichness ignores how evenly individuals are spread. **Simpson's index of diversity** accounts for both:\n\n$D = 1 - \\dfrac{\\sum n(n-1)}{N(N-1)}$\n\nwhere $n$ is the number of individuals of each species and $N$ is the total. D runs from 0 (no diversity) toward 1 (very diverse): it is the probability that two individuals picked at random belong to different species.",
  gen(r, level) {
    const k = L(level, [3, 4, 3, 4, 5]);
    const names = r.sample(SP_NAMES, k);
    const counts = names.map(() => r.int(2, 20));
    const N = counts.reduce((s, x) => s + x, 0);
    const visual = { type: "table", head: ["tree species", "number counted"], rows: names.map((nm, i) => [nm, String(counts[i])]) };
    const mode = L(level, ["rich", "total", "D", "D", "D"]);
    if (mode === "rich") return { q: "A survey of a forest plot found the trees in the table. What is the species richness?", a: num(k), visual, hints: ["Richness counts species, not individuals."], steps: [`There are **${k}** different species.`], data: { mode, counts } };
    if (mode === "total") return { q: "A survey of a forest plot found the trees in the table. How many individual trees were counted?", a: num(N), visual, hints: ["Add all the counts."], steps: [`$${counts.join(" + ")} = ${N}$`], data: { mode, counts } };
    const sum = counts.reduce((s, n) => s + n * (n - 1), 0);
    const D = roundTo(1 - sum / (N * (N - 1)), 2);
    return { q: "A survey of a forest plot found the trees in the table. Calculate Simpson's index of diversity $D = 1 - \\dfrac{\\sum n(n-1)}{N(N-1)}$ to two decimal places.", a: { kind: "num", value: D, tol: 0.0051 }, prompt: "D =", visual, hints: [`N = ${N}.`, "Compute n(n − 1) for each species and add them."], steps: [`$\\sum n(n-1) = ${counts.map((n) => `${n}(${n - 1})`).join(" + ")} = ${sum}$`, `$N(N-1) = ${N} \\times ${N - 1} = ${N * (N - 1)}$`, `$D = 1 - ${sum}/${N * (N - 1)} \\approx ${fmt(D)}$`], data: { mode, counts } };
  },
};

G["sl.stefan"] = {
  lesson: "# Star luminosity\n\nA star's **luminosity** (total power output) depends on its size and surface temperature (the Stefan-Boltzmann law):\n\n$\\dfrac{L}{L_{\\text{Sun}}} = \\left(\\dfrac{R}{R_{\\text{Sun}}}\\right)^2 \\left(\\dfrac{T}{T_{\\text{Sun}}}\\right)^4$\n\nwhere the subscript Sun means the Sun's value. Doubling the radius gives 4 times the luminosity, but doubling the temperature gives $2^4 = 16$ times!\n\nRearranged for radius: $\\dfrac{R}{R_{\\text{Sun}}} = \\sqrt{\\dfrac{L/L_{\\text{Sun}}}{(T/T_{\\text{Sun}})^4}}$.",
  gen(r, level) {
    const mode = L(level, ["R", "R", "T", "both", "findR"]);
    const R = r.pick([2, 3, 4, 5, 10, 0.5]);
    const T = r.pick([2, 0.5, 3, 1.5]);
    if (mode === "R") { const ans = roundTo(R * R, 4); return { q: `A star has the same surface temperature as the Sun but **${fmt(R)} times** its radius. How many times the Sun's luminosity does it have?`, a: num(ans), unit: "× the Sun", hints: ["With equal temperature, L grows as the radius squared."], steps: [`$L/L_{\\text{Sun}} = ${fmt(R)}^2 = ${fmt(ans)}$`], data: { mode, R, T: 1 } }; }
    if (mode === "T") { const ans = roundTo(T ** 4, 4); return { q: `A star is the same size as the Sun but its surface is **${fmt(T)} times** as hot. How many times the Sun's luminosity does it have?`, a: { kind: "num", value: ans, tol: 0.001 }, unit: "× the Sun", hints: ["With equal radius, L grows as temperature to the 4th power."], steps: [`$L/L_{\\text{Sun}} = ${fmt(T)}^4 = ${fmt(ans)}$`], data: { mode, R: 1, T } }; }
    if (mode === "both") { const ans = roundTo(R * R * T ** 4, 4); return { q: `A star has **${fmt(R)} times** the Sun's radius and **${fmt(T)} times** its surface temperature. How many times the Sun's luminosity does it have?`, a: { kind: "num", value: ans, tol: 0.001 }, unit: "× the Sun", hints: ["$L/L_{\\text{Sun}} = (R/R_{\\text{Sun}})^2 (T/T_{\\text{Sun}})^4$"], steps: [`$${fmt(R)}^2 \\times ${fmt(T)}^4 = ${fmt(R * R)} \\times ${fmt(T ** 4)} = ${fmt(ans)}$`], data: { mode, R, T } }; }
    const Lv = roundTo(R * R * T ** 4, 6);
    return { q: `A star has **${fmt(Lv)} times** the Sun's luminosity and **${fmt(T)} times** its surface temperature. How many times the Sun's radius does it have?`, a: { kind: "num", value: R, tol: 0.001 }, unit: "× the Sun", hints: ["Divide L by $(T/T_{\\text{Sun}})^4$.", "Take the square root."], steps: [`$${fmt(Lv)} \\div ${fmt(T ** 4)} = ${fmt(R * R)}$`, `$\\sqrt{${fmt(R * R)}} = ${fmt(R)}$`], data: { mode, Lv, T } };
  },
};

const BLOOD = ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"];
const antigens = (t) => { const s = new Set(); if (t.includes("A")) s.add("A"); if (t.replace("AB", "AB").includes("B")) s.add("B"); if (t.endsWith("+")) s.add("Rh"); return s; };
const canGive = (d, rcp) => [...antigens(d)].every((x) => antigens(rcp).has(x));
G["sl.blood"] = {
  lesson: "# Blood types and transfusions\n\nRed blood cells carry markers called **antigens**. Type A cells carry antigen A, type B carry B, type AB carry both and type O carry neither. A **+** (Rh-positive) type also carries the Rh antigen; a **−** type does not.\n\nThe immune system attacks red cells with antigens it does not have. So for a red-cell transfusion:\n\n**A donor's antigens must all be found in the recipient's own blood.**\n\n- **O−** has no A, B or Rh antigens: the **universal donor**.\n- **AB+** has all three: the **universal recipient**.\n- An Rh-negative person should receive only Rh-negative blood.",
  gen(r, level) {
    const pool = level <= 2 ? ["O+", "A+", "B+", "AB+"] : BLOOD;
    const show = (t) => (level <= 2 ? t.replace("+", "") : t);
    const mode = L(level, ["yn", "yn", "yn", "donors", "recips"]);
    if (mode === "yn") {
      const d = r.pick(pool), rc = r.pick(pool);
      const ok = canGive(d, rc);
      return choiceProblem(r, { q: `Can a person with type **${show(d)}** blood donate red blood cells to a person with type **${show(rc)}**?`, correct: ok ? "Yes" : "No", wrongs: [ok ? "No" : "Yes"], n: 2, hints: ["List the donor's antigens (A, B" + (level <= 2 ? ")" : ", Rh)") + ".", "Every donor antigen must also be in the recipient's blood."], steps: [`Donor antigens: ${[...antigens(d)].filter((x) => level > 2 || x !== "Rh").join(", ") || "none"}. Recipient antigens: ${[...antigens(rc)].filter((x) => level > 2 || x !== "Rh").join(", ") || "none"}.`, `So the answer is **${ok ? "Yes" : "No"}**.`], data: { mode, d, rc }, eliminate: false });
    }
    const target = r.pick(BLOOD);
    const opts = r.sample(BLOOD, 5);
    const good = (t) => (mode === "donors" ? canGive(t, target) : canGive(target, t));
    if (!opts.some(good)) opts[0] = mode === "donors" ? "O-" : "AB+";
    if (opts.every(good)) { const bad = BLOOD.find((t) => !good(t) && !opts.includes(t)); if (bad) opts[4] = bad; }
    const uo = uniq(opts);
    const indices = uo.map((t, i) => (good(t) ? i : -1)).filter((i) => i >= 0);
    return {
      q: mode === "donors" ? `A patient has type **${target}** blood. Select **all** the blood types that patient can safely receive red cells from.` : `Select **all** the blood types that can safely receive red cells from a type **${target}** donor.`,
      a: { kind: "multi", indices }, choices: uo, keypad: "choice",
      hints: ["A donor's antigens (A, B, Rh) must all be present in the recipient.", `Type ${target} has antigens: ${[...antigens(target)].join(", ") || "none"}.`],
      steps: [...uo.map((t) => `${t}: ${good(t) ? "compatible" : "not compatible"}`), `Answer: ${indices.map((i) => uo[i]).join(", ")}.`],
      data: { mode, target, choices: uo },
    };
  },
};

G["sl.mohs"] = {
  lesson: SEQ.mohs.lesson,
  gen(r, level) {
    const mode = L(level, ["harder", "scratch", "tool", "between", "toolRange"]);
    if (mode === "harder" || mode === "scratch") {
      const [a, b] = r.sample(MINERALS, 2);
      if (mode === "harder") return choiceProblem(r, { q: `On the Mohs scale, ${a.name} is **${a.h}** and ${b.name} is **${b.h}**. Which mineral is harder?`, correct: a.h > b.h ? a.name : b.name, wrongs: [a.h > b.h ? b.name : a.name], n: 2, hints: ["A higher Mohs number means a harder mineral."], steps: [`${Math.max(a.h, b.h)} > ${Math.min(a.h, b.h)}, so **${a.h > b.h ? a.name : b.name}** is harder.`], data: { mode, a: a.name, b: b.name }, eliminate: false });
      const ok = a.h > b.h;
      return choiceProblem(r, { q: `Can **${a.name}** (hardness ${a.h}) scratch **${b.name}** (hardness ${b.h})?`, correct: ok ? "Yes" : "No", wrongs: [ok ? "No" : "Yes"], n: 2, hints: ["A mineral can scratch only minerals softer than itself."], steps: [`${a.h} ${ok ? ">" : "<"} ${b.h}, so the answer is **${ok ? "Yes" : "No"}**.`], data: { mode, a: a.name, b: b.name }, eliminate: false });
    }
    if (mode === "tool") {
      const [tool, th] = r.pick(TOOLS_H), m = r.pick(MINERALS);
      const ok = th > m.h;
      return choiceProblem(r, { q: `${cap(tool)} has a hardness of about **${th}**. Can it scratch **${m.name}** (hardness ${m.h})?`, correct: ok ? "Yes" : "No", wrongs: [ok ? "No" : "Yes"], n: 2, hints: ["The scratcher must be harder than the mineral."], steps: [`${th} ${ok ? ">" : "<"} ${m.h}, so the answer is **${ok ? "Yes" : "No"}**.`], data: { mode, th, m: m.name }, eliminate: false });
    }
    let lo, hi, desc;
    if (mode === "between") {
      const i = r.int(1, 8);
      lo = MINERALS[i - 1].h; hi = MINERALS[i + 1].h;
      desc = `It scratches **${MINERALS[i - 1].name}** but is scratched by **${MINERALS[i + 1].name}**.`;
    } else {
      const [t1, t2] = r.pick([[TOOLS_H[0], TOOLS_H[1]], [TOOLS_H[1], TOOLS_H[2]], [TOOLS_H[0], TOOLS_H[2]]]);
      lo = t1[1]; hi = t2[1];
      desc = `It is scratched by ${t2[0]} (${hi}) but it scratches ${t1[0]} (${lo}).`;
    }
    const inR = MINERALS.filter((m) => m.h > lo && m.h < hi);
    const c = r.pick(inR);
    const out = MINERALS.filter((m) => m.h < lo || m.h > hi).map((m) => m.name);
    return choiceProblem(r, { q: `An unknown mineral is tested. ${desc} Which mineral could it be?`, correct: c.name, wrongs: out, n: nOpts(level), hints: ["Its hardness must be above the softer one and below the harder one.", `Look for hardness between ${lo} and ${hi}.`], steps: [`Hardness must be between ${lo} and ${hi}.`, `${cap(c.name)} has hardness ${c.h}, so it fits.`], data: { mode, lo, hi, m: c.name } });
  },
};

const MOON = SEQ.moon.items.map((x) => x.n);
G["sl.moon"] = {
  lesson: SEQ.moon.lesson + "\n\nThe phases repeat every **29.5 days**, so the Moon moves about one phase-step every 3.7 days: first quarter about 7 days after new moon, full moon about 15 days after.",
  gen(r, level) {
    const mode = L(level, ["name4", "name", "name", "days", "later"]);
    let k = mode === "name4" ? r.pick([0, 2, 4, 6]) : mode === "days" ? r.int(1, 7) : r.int(0, 7);
    const visual = { type: "sci-moon", phase: k };
    if (mode === "name4" || mode === "name") {
      const wr = mode === "name4" ? [0, 2, 4, 6].filter((x) => x !== k).map((x) => MOON[x]) : MOON.filter((_, i) => i !== k);
      return choiceProblem(r, { q: "What phase of the Moon is shown? (as seen from the Northern Hemisphere)", correct: MOON[k], wrongs: wr, n: nOpts(level, level <= 1), hints: ["Waxing = the lit part is growing, lit on the right. Waning = shrinking, lit on the left.", "Crescent = less than half lit; gibbous = more than half."], steps: [`The picture shows the **${MOON[k]}**.`], data: { mode, k }, visual });
    }
    if (mode === "days") {
      const d = Math.round((k * 29.5) / 8);
      return choiceProblem(r, { q: `The Moon's phases repeat every 29.5 days. About **${d} days** after a new moon, which phase would you see?`, correct: MOON[k], wrongs: MOON.filter((_, i) => i !== k), n: nOpts(level), hints: ["Each of the 8 phases lasts about 3.7 days.", `${d} ÷ 3.7 ≈ ${fmt(d / 3.6875, 1)} steps after new moon.`], steps: [`$${d} \\div 3.69 \\approx ${Math.round(d / 3.6875)}$ steps after new moon gives the **${MOON[k]}**.`], data: { mode, k, d } });
    }
    const k2 = (k + 2) % 8;
    return choiceProblem(r, { q: "The picture shows tonight's Moon. Which phase will you see about **one week** later?", correct: MOON[k2], wrongs: MOON.filter((_, i) => i !== k2), n: nOpts(level), hints: ["First name tonight's phase.", "One week is about two steps in the 8-phase cycle."], steps: [`Tonight: ${MOON[k]}. Two steps later: **${MOON[k2]}**.`], data: { mode, k, k2 }, visual });
  },
};

const FOSSIL_E = ["🐚", "🦴", "🌿", "🐟", "🦕", "🦐", "🍂", "🐌"];
G["sl.strata"] = {
  lesson: "# Reading rock layers\n\nGeologists use simple rules to work out the **relative age** of rock layers (which is older or younger, not the exact age).\n\n- **Superposition**: in undisturbed layers, the **oldest** is at the **bottom** and the **youngest** is at the top.\n- **Original horizontality**: sediments are laid down in flat layers.\n- **Cross-cutting relationships**: anything that cuts through layers, such as an igneous **intrusion** or a **fault**, is **younger** than the layers it cuts.\n- **Index fossils** (widespread species that lived for a short time) help match layers in different places.",
  gen(r, level) {
    const n = L(level, [3, 4, 5, 5, 5]);
    const letters = r.sample(["A", "B", "C", "D", "E", "F", "G", "H"], n); // bottom -> top
    const fossils = letters.map(() => r.pick(FOSSIL_E));
    const cut = level >= 4 ? r.int(1, n - 2) : -1; // intrusion cuts layers 0..cut (from bottom)
    const visual = { type: "sci-layers", kind: "strata", layers: letters.slice().reverse(), fossils: fossils.slice().reverse(), cut: cut >= 0 ? n - 1 - cut : -1 };
    const data = { letters, cut };
    if (level <= 2) {
      const ask = level === 1 ? "oldest" : r.pick(["oldest", "youngest"]);
      const correct = ask === "oldest" ? letters[0] : letters[n - 1];
      return choiceProblem(r, { q: `The rock layers in the picture have not been disturbed. Which layer is the **${ask}**?`, correct: `layer ${correct}`, wrongs: letters.filter((x) => x !== correct).map((x) => `layer ${x}`), n: nOpts(level), hints: ["Layers are laid down one on top of another.", "The bottom layer was deposited first."], steps: [`By superposition the ${ask} layer is at the ${ask === "oldest" ? "bottom" : "top"}: **layer ${correct}**.`], data: { ...data, ask }, visual });
    }
    if (level === 3) {
      const sh = r.shuffle(letters.map((_, i) => i));
      return { q: "Put the undisturbed rock layers in order from **oldest to youngest**.", a: { kind: "order", order: letters.map((_, i) => sh.indexOf(i)) }, choices: sh.map((i) => `layer ${letters[i]}`), keypad: "choice", visual, hints: ["Oldest is at the bottom.", `The bottom layer is ${letters[0]}.`], steps: [`From bottom to top: ${letters.join(", ")}.`], data: { ...data, sh } };
    }
    if (level === 4) {
      const i = r.int(0, n - 1);
      const intrYounger = i <= cut;
      return choiceProblem(r, { q: `A dark igneous intrusion (shown in red) cuts up through some of the layers. Which is **younger**: the intrusion or **layer ${letters[i]}**?`, correct: intrYounger ? "the intrusion" : `layer ${letters[i]}`, wrongs: [intrYounger ? `layer ${letters[i]}` : "the intrusion"], n: 2, hints: ["Something that cuts through a layer is younger than that layer.", "Layers deposited on top of the intrusion are younger than it."], steps: [intrYounger ? `The intrusion cuts layer ${letters[i]}, so **the intrusion** is younger.` : `Layer ${letters[i]} lies above the top of the intrusion, so it was deposited later: **layer ${letters[i]}** is younger.`], data: { ...data, i }, visual, eliminate: false });
    }
    const seq = letters.slice(0, cut + 1).concat(["intrusion"], letters.slice(cut + 1));
    const sh = r.shuffle(seq.map((_, i) => i));
    return { q: "Put the events in order from **oldest to youngest**: the rock layers and the igneous intrusion (red).", a: { kind: "order", order: seq.map((_, i) => sh.indexOf(i)) }, choices: sh.map((i) => (seq[i] === "intrusion" ? "the intrusion" : `layer ${seq[i]}`)), keypad: "choice", visual, hints: ["Layers the intrusion cuts are older than it.", "Layers lying on top of it are younger."], steps: [`Order: ${seq.map((x) => (x === "intrusion" ? "intrusion" : x)).join(" → ")}.`], data: { ...data, seq, sh } };
  },
};

G["sl.sav"] = {
  lesson: "# Why cells are small\n\nA cell takes in food and oxygen and gets rid of wastes through its **surface** (membrane), but it needs those materials for its whole **volume**.\n\nFor a cube-shaped cell with side $s$:\n- surface area $= 6s^2$\n- volume $= s^3$\n- surface-area-to-volume ratio $= \\dfrac{6s^2}{s^3} = \\dfrac{6}{s}$\n\nAs a cell grows, its volume grows faster than its surface, so the ratio **falls**. Small cells have a large ratio and exchange materials efficiently; that is why big organisms are made of many small cells rather than a few giant ones.",
  gen(r, level) {
    const s = r.pick([1, 2, 3, 4, 5, 6, 10]);
    const mode = L(level, ["SA", "V", "ratio", "compare", "times"]);
    if (mode === "SA") return { q: `A cube-shaped cell has sides of **${s} µm**. What is its surface area in µm²?`, a: num(6 * s * s, { unit: "µm²" }), unit: "µm²", hints: ["A cube has 6 square faces.", "Surface area = 6 × side × side."], steps: [`$6 \\times ${s}^2 = ${6 * s * s}$ µm²`], data: { mode, s } };
    if (mode === "V") return { q: `A cube-shaped cell has sides of **${s} µm**. What is its volume in µm³?`, a: num(s ** 3, { unit: "µm³" }), unit: "µm³", hints: ["Volume = side × side × side."], steps: [`$${s}^3 = ${s ** 3}$ µm³`], data: { mode, s } };
    if (mode === "ratio") { const ans = roundTo(6 / s, 2); return { q: `A cube-shaped cell has sides of **${s} µm**. What is its surface-area-to-volume ratio (per µm)? Round to two decimal places.`, a: { kind: "num", value: ans, tol: 0.0051 }, hints: ["Find 6s² and s³, then divide.", "It simplifies to 6 ÷ s."], steps: [`$\\dfrac{6 \\times ${s}^2}{${s}^3} = \\dfrac{${6 * s * s}}{${s ** 3}} = ${fmt(ans)}$`], data: { mode, s } }; }
    if (mode === "compare") { const [a, b] = r.sample([1, 2, 3, 4, 5, 6, 10], 2); const better = a < b ? a : b; return choiceProblem(r, { q: `Which cube-shaped cell can exchange materials with its surroundings more efficiently: one with **${a} µm** sides or one with **${b} µm** sides?`, correct: `the ${better} µm cell`, wrongs: [`the ${a === better ? b : a} µm cell`], n: 2, hints: ["Compare surface-area-to-volume ratios: 6 ÷ s.", "A larger ratio means more surface for each bit of volume."], steps: [`Ratios: ${a} µm → ${fmt(6 / a, 2)}; ${b} µm → ${fmt(6 / b, 2)}.`, `The **${better} µm** cell has the larger ratio.`], data: { mode, a, b }, eliminate: false }); }
    const [a, b] = r.sample([1, 2, 3, 4, 5, 10], 2).sort((x, y) => x - y);
    const ans = roundTo(b / a, 4);
    return { q: `How many times greater is the surface-area-to-volume ratio of a **${a} µm** cube cell than a **${b} µm** cube cell?`, a: { kind: "num", value: ans, tol: 0.011 }, unit: "times", hints: ["Each ratio is 6 ÷ s.", "Divide the two ratios."], steps: [`$\\dfrac{6/${a}}{6/${b}} = \\dfrac{${b}}{${a}} = ${fmt(ans)}$`], data: { mode, a, b } };
  },
};

export const GENERATORS = G;

/* =============================================================== custom visuals (pure SVG strings) */

const svg = (w, h, body, label) => `<svg viewBox="0 0 ${w} ${h}" width="100%" style="max-width:${w}px;display:block;margin:auto" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(label)}" font-family="system-ui, sans-serif">${body}</svg>`;
const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 13}" text-anchor="${o.anchor || "middle"}" fill="${o.fill || "var(--text)"}"${o.bold ? ' font-weight="700"' : ""}>${esc(s)}</text>`;
const arrowDefs = (id, color = "var(--muted)") => `<defs><marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${color}"/></marker></defs>`;
const callout = (ax, ay, lx, ly, label, anchor) => `<circle cx="${ax}" cy="${ay}" r="13" fill="none" stroke="var(--accent)" stroke-width="3" stroke-dasharray="4 3"/><line x1="${ax}" y1="${ay}" x2="${lx}" y2="${ly}" stroke="var(--accent)" stroke-width="2"/>${txt(lx + (anchor === "start" ? 4 : -4), ly + 4, label, { anchor, bold: true, fill: "var(--accent)" })}`;

// sci-cell: { kind: "plant"|"animal", hi: part name, mark?: true (label "?") }
function sciCell(v = {}) {
  const plant = v.kind !== "animal";
  const W = 420, H = 240;
  let b = "";
  if (plant) {
    b += `<rect x="70" y="20" width="280" height="200" rx="14" fill="rgba(67,160,71,0.18)" stroke="#2e7d32" stroke-width="7"/>`;
    b += `<rect x="80" y="30" width="260" height="180" rx="10" fill="rgba(129,199,132,0.16)" stroke="#66bb6a" stroke-width="2"/>`;
    b += `<rect x="200" y="50" width="110" height="105" rx="30" fill="rgba(100,181,246,0.45)" stroke="#1e88e5" stroke-width="1.5"/>`;
    for (const [x, y] of [[110, 180], [175, 192], [320, 185], [325, 45]]) b += `<ellipse cx="${x}" cy="${y}" rx="16" ry="8" fill="#43a047" stroke="#1b5e20"/><path d="M${x - 10} ${y} h20" stroke="#a5d6a7" stroke-width="1.5"/>`;
  } else {
    b += `<ellipse cx="210" cy="120" rx="150" ry="100" fill="rgba(255,183,77,0.16)" stroke="#ef6c00" stroke-width="3"/>`;
    b += `<circle cx="280" cy="80" r="9" fill="#e53935"/><circle cx="250" cy="175" r="7" fill="#e53935"/>`;
    b += `<rect x="300" y="125" width="14" height="5" fill="#6d4c41" transform="rotate(30 307 127)"/><rect x="304" y="132" width="5" height="14" fill="#6d4c41"/>`;
  }
  // nucleus with nucleolus
  b += `<circle cx="140" cy="85" r="32" fill="rgba(171,71,188,0.45)" stroke="#8e24aa" stroke-width="2"/><circle cx="146" cy="90" r="9" fill="#6a1b9a"/>`;
  // rough ER
  b += `<path d="M178 70 q8 8 0 16 q-8 8 0 16 q8 8 0 16" fill="none" stroke="#5c6bc0" stroke-width="3"/>`;
  for (const [x, y] of [[184, 74], [172, 90], [184, 106], [172, 120]]) b += `<circle cx="${x}" cy="${y}" r="2" fill="var(--text)"/>`;
  // mitochondria
  for (const [x, y] of [[130, 150], [plant ? 260 : 300, plant ? 185 : 95]]) b += `<ellipse cx="${x}" cy="${y}" rx="17" ry="9" fill="#fb8c00" stroke="#e65100"/><path d="M${x - 11} ${y} q3 -6 6 0 q3 6 6 0 q3 -6 6 0" fill="none" stroke="#ffe0b2" stroke-width="1.5"/>`;
  // Golgi
  for (let i = 0; i < 4; i++) b += `<path d="M${200 + i * 0} ${165 + i * 6} q22 -10 44 0" fill="none" stroke="#d81b60" stroke-width="3"/>`;
  // ribosomes
  for (const [x, y] of [[110, 130], [120, 125], [170, 150], [240, 200], [100, 60], [190, 40]]) b += `<circle cx="${x}" cy="${y}" r="2.2" fill="var(--text)"/>`;
  const A = {
    "cell wall": [72, 120], "cell membrane": plant ? [81, 160] : [62, 120], cytoplasm: [110, 105], nucleus: [130, 70], nucleolus: [146, 90],
    mitochondria: [130, 150], chloroplasts: [110, 180], "large central vacuole": [255, 100], ribosomes: [115, 128],
    "rough endoplasmic reticulum": [178, 95], "Golgi apparatus": [222, 172], lysosomes: [280, 80], centrioles: [307, 135],
  };
  const a = A[v.hi];
  if (a) {
    const left = a[0] < 210;
    b += callout(a[0], a[1], left ? 52 : 368, a[1] < 120 ? 18 + (a[1] / 6) : 228 - ((240 - a[1]) / 6), v.mark ? "?" : v.hi, left ? "end" : "start");
  }
  b += txt(210, 238, plant ? "plant cell" : "animal cell", { size: 11, fill: "var(--muted)" });
  return svg(W, H + 6, b, `${plant ? "Plant" : "Animal"} cell diagram${v.hi ? ", highlighting the " + v.hi : ""}`);
}

// sci-plant: { hi: "roots"|"stem"|"leaves"|"flower"|"seeds"|"fruit"|"petals", mark?: true }
function sciPlant(v = {}) {
  const W = 300, H = 270;
  let b = `<rect x="0" y="200" width="${W}" height="70" fill="rgba(121,85,72,0.35)"/><line x1="0" y1="200" x2="${W}" y2="200" stroke="#6d4c41" stroke-width="2"/>`;
  b += `<path d="M150 200 q-20 25 -45 40 M150 200 q5 30 0 60 M150 200 q25 20 50 35 M130 215 q-10 10 -25 10 M170 215 q12 8 25 6" fill="none" stroke="#8d6e63" stroke-width="3"/>`;
  b += `<rect x="146" y="70" width="8" height="130" fill="#43a047"/>`;
  b += `<ellipse cx="118" cy="140" rx="30" ry="12" fill="#66bb6a" stroke="#2e7d32" transform="rotate(-25 118 140)"/><ellipse cx="182" cy="115" rx="30" ry="12" fill="#66bb6a" stroke="#2e7d32" transform="rotate(25 182 115)"/>`;
  b += `<path d="M154 160 q30 0 45 15" fill="none" stroke="#43a047" stroke-width="4"/><circle cx="208" cy="182" r="13" fill="#e53935" stroke="#b71c1c"/>`;
  b += `<ellipse cx="203" cy="182" rx="2.5" ry="4" fill="#fff3e0"/><ellipse cx="212" cy="180" rx="2.5" ry="4" fill="#fff3e0"/>`;
  for (let i = 0; i < 6; i++) { const ang = (i * Math.PI) / 3; b += `<ellipse cx="${fmt(150 + 16 * Math.cos(ang), 2)}" cy="${fmt(55 + 16 * Math.sin(ang), 2)}" rx="11" ry="7" fill="#f06292" stroke="#ad1457" transform="rotate(${fmt((ang * 180) / Math.PI, 1)} ${fmt(150 + 16 * Math.cos(ang), 2)} ${fmt(55 + 16 * Math.sin(ang), 2)})"/>`; }
  b += `<circle cx="150" cy="55" r="9" fill="#fdd835" stroke="#f9a825"/>`;
  const A = { roots: [125, 228], stem: [150, 175], leaves: [118, 140], flower: [150, 55], petals: [166, 55], fruit: [208, 182], seeds: [207, 182] };
  const a = A[v.hi];
  if (a) { const left = a[0] < 150 || v.hi === "stem"; b += callout(a[0], a[1], left ? 70 : 250, a[1] - 18, v.mark ? "?" : v.hi, left ? "end" : "start"); }
  return svg(W, H, b, `Plant diagram${v.hi ? ", highlighting the " + v.hi : ""}`);
}

// sci-foodweb: { nodes: [{n, e}], edges: [[from, to], ...] } (arrows point from food to eater)
function sciFoodweb(v = {}) {
  const nodes = v.nodes || [];
  const N = nodes.length, gap = 96, W = Math.max(200, 30 + gap * N), H = 120;
  const id = "slfw" + N + (nodes[0] ? nodes[0].n.length : 0);
  let b = arrowDefs(id, "var(--accent)");
  const cx = (i) => 30 + gap / 2 + i * gap - gap / 2 + 18;
  for (const [i, j] of v.edges || []) b += `<line x1="${cx(i) + 26}" y1="45" x2="${cx(j) - 28}" y2="45" stroke="var(--accent)" stroke-width="2.5" marker-end="url(#${id})"/>`;
  nodes.forEach((x, i) => { b += `<circle cx="${cx(i)}" cy="45" r="25" fill="var(--panel)" stroke="var(--line)" stroke-width="2"/>${txt(cx(i), 54, x.e || "", { size: 24 })}${txt(cx(i), 92, x.n, { size: 12 })}`; });
  b += txt(W / 2, 114, "arrows show the direction energy flows (food → eater)", { size: 10, fill: "var(--muted)" });
  return svg(W, H, b, `Food chain: ${nodes.map((x) => x.n).join(" to ")}`);
}

// sci-punnett: { top: ["B","b"], left: ["B","b"], cells?: [[..],[..]] }
function sciPunnett(v = {}) {
  const c = 62, x0 = 60, y0 = 40, W = x0 + 2 * c + 20, H = y0 + 2 * c + 20;
  let b = "";
  (v.top || []).forEach((a, i) => { b += txt(x0 + c * i + c / 2, y0 - 12, a, { size: 22, bold: true, fill: "var(--accent)" }); });
  (v.left || []).forEach((a, i) => { b += txt(x0 - 22, y0 + c * i + c / 2 + 8, a, { size: 22, bold: true, fill: "var(--accent)" }); });
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    b += `<rect x="${x0 + c * j}" y="${y0 + c * i}" width="${c}" height="${c}" fill="var(--panel)" stroke="var(--line)" stroke-width="2"/>`;
    const val = v.cells ? v.cells[i][j] : "?";
    b += txt(x0 + c * j + c / 2, y0 + c * i + c / 2 + 8, val, { size: 20, fill: v.cells ? "var(--text)" : "var(--muted)" });
  }
  return svg(W, H, b, `Punnett square ${(v.top || []).join("")} by ${(v.left || []).join("")}`);
}

// sci-layers: { layers: [names top -> bottom unless bottomUp], hide?, hi?, kind: "strata"|"atmosphere"|"earthlayers"|..., fossils?, cut? }
const LAYER_COLORS = ["#90caf9", "#a5d6a7", "#ffe082", "#ffab91", "#ce93d8", "#80cbc4", "#bcaaa4", "#f48fb1"];
function sciLayers(v = {}) {
  let layers = (v.layers || []).slice();
  if (v.kind === "earthlayers") {
    const R = [110, 100, 62, 30], cols = ["#8d6e63", "#ef6c00", "#fbc02d", "#fff59d"];
    const W = 380, H = 240;
    let b = "";
    layers.forEach((nm, i) => { b += `<circle cx="125" cy="120" r="${R[i]}" fill="${cols[i]}" stroke="#4e342e" stroke-width="1.5"/>`; });
    layers.forEach((nm, i) => { const y = 30 + i * 50, x = 125 + (i === 0 ? 105 : i === 1 ? 80 : i === 2 ? 45 : 0); b += `<line x1="${x}" y1="${120 - (i === 3 ? 0 : 0)}" x2="250" y2="${y}" stroke="var(--muted)" stroke-width="1.2"/>${txt(256, y + 4, v.hide === i ? "?" : nm, { anchor: "start", bold: v.hide === i, fill: v.hide === i ? "var(--accent)" : "var(--text)" })}`; });
    return svg(W, H, b, "Cross-section of Earth's layers");
  }
  if (v.bottomUp || v.kind === "atmosphere") layers = layers.slice().reverse();
  const n = layers.length, bh = v.kind === "strata" ? 38 : 40, W = 360, x0 = 20, w = 230, H = n * bh + 30;
  let b = "";
  layers.forEach((nm, i) => {
    const idx = v.bottomUp || v.kind === "atmosphere" ? n - 1 - i : i;
    const y = 10 + i * bh;
    b += `<rect x="${x0}" y="${y}" width="${w}" height="${bh}" fill="${LAYER_COLORS[(idx + (v.kind === "strata" ? 2 : 0)) % LAYER_COLORS.length]}" stroke="#5d4037" stroke-width="1"/>`;
    if (v.kind === "strata" && v.fossils) b += txt(x0 + 40 + ((i * 53) % 140), y + bh / 2 + 7, v.fossils[i], { size: 18 });
    const hidden = v.hide === idx;
    b += txt(x0 + w + 12, y + bh / 2 + 5, hidden ? "?" : v.kind === "strata" ? `layer ${nm}` : nm, { anchor: "start", bold: hidden || v.hi === idx, fill: hidden || v.hi === idx ? "var(--accent)" : "var(--text)" });
  });
  if (v.kind === "strata" && v.cut >= 0) {
    const yTop = 10 + v.cut * bh;
    b += `<path d="M${x0 + 150} ${10 + n * bh} L${x0 + 160} ${yTop + 6} q8 -8 16 0 L${x0 + 186} ${10 + n * bh} z" fill="#e53935" stroke="#b71c1c"/>`;
  }
  if (v.kind === "atmosphere") b += txt(x0 + w / 2, H - 4, "ground ↓", { size: 11, fill: "var(--muted)" });
  if (v.kind === "strata") b += txt(x0 + w / 2, H - 4, "surface at top", { size: 11, fill: "var(--muted)" });
  return svg(W, H, b, "Stacked layers diagram");
}

// sci-moon: { phase: 0..7 } (0 new, 2 first quarter, 4 full, 6 third quarter), Northern Hemisphere view
function sciMoon(v = {}) {
  const k = ((v.phase | 0) % 8 + 8) % 8, R = 60, cx = 80, cy = 80;
  let b = `<rect x="0" y="0" width="160" height="160" rx="12" fill="#0d1b2a"/><circle cx="${cx}" cy="${cy}" r="${R}" fill="#37474f" stroke="#78909c" stroke-width="1.5"/>`;
  if (k === 4) b += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="#fdd835"/>`;
  else if (k !== 0) {
    const waxing = k < 4;
    const rx = fmt(Math.abs(Math.cos((k * Math.PI) / 4)) * R, 2);
    const crescent = k === 1 || k === 7;
    const outer = waxing ? 1 : 0;
    const inner = waxing ? (crescent ? 0 : 1) : (crescent ? 1 : 0);
    b += `<path d="M${cx} ${cy - R} A${R} ${R} 0 0 ${outer} ${cx} ${cy + R} A${rx} ${R} 0 0 ${inner} ${cx} ${cy - R} z" fill="#fdd835"/>`;
  }
  return svg(160, 160, b, "Moon phase picture");
}

// sci-planets: { hi?: index, hide?: index }
function sciPlanets(v = {}) {
  const W = 560, H = 120;
  let b = `<circle cx="-20" cy="55" r="62" fill="#ffb300"/>`;
  let x = 62;
  PLANETS.forEach((p, i) => {
    const r0 = p.size;
    x += r0 + 6;
    const cols = ["#9e9e9e", "#ffcc80", "#42a5f5", "#e57373", "#ffb74d", "#ffe082", "#80deea", "#5c6bc0"];
    if (v.hide === i) b += `<circle cx="${x}" cy="55" r="${r0}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-dasharray="4 3"/>${txt(x, 60, "?", { bold: true, fill: "var(--accent)" })}`;
    else {
      b += `<circle cx="${x}" cy="55" r="${r0}" fill="${cols[i]}"/>`;
      if (p.name === "Saturn") b += `<ellipse cx="${x}" cy="55" rx="${r0 + 10}" ry="5" fill="none" stroke="#bcaaa4" stroke-width="3"/>`;
    }
    if (v.hi === i) b += `<circle cx="${x}" cy="55" r="${r0 + 6}" fill="none" stroke="var(--accent)" stroke-width="3"/>`;
    b += txt(x, 100 + (i % 2) * 14, v.hide === i ? "?" : p.name, { size: 11, bold: v.hi === i, fill: v.hi === i ? "var(--accent)" : "var(--text)" });
    x += r0 + 14;
  });
  return svg(W, H + 10, b, "The eight planets in order from the Sun");
}

// sci-lifecycle: { stages: [{n, e}], missing?: index, cycle?: bool }
function sciLifecycle(v = {}) {
  const st = v.stages || [], N = st.length, W = 340, H = 300, cx = 170, cy = 145, R = 100;
  const id = "sllc" + N;
  let b = arrowDefs(id, "var(--accent)");
  const pos = (i) => { const ang = -Math.PI / 2 + (2 * Math.PI * i) / N; return [cx + R * Math.cos(ang), cy + R * Math.sin(ang)]; };
  const links = v.cycle === false ? N - 1 : N;
  for (let i = 0; i < links; i++) {
    const [x1, y1] = pos(i), [x2, y2] = pos((i + 1) % N);
    const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy) || 1;
    b += `<line x1="${fmt(x1 + (dx / d) * 34, 1)}" y1="${fmt(y1 + (dy / d) * 34, 1)}" x2="${fmt(x2 - (dx / d) * 36, 1)}" y2="${fmt(y2 - (dy / d) * 36, 1)}" stroke="var(--accent)" stroke-width="2.5" marker-end="url(#${id})"/>`;
  }
  st.forEach((s, i) => {
    const [x, y] = pos(i);
    const miss = v.missing === i;
    b += `<circle cx="${fmt(x, 1)}" cy="${fmt(y, 1)}" r="30" fill="var(--panel)" stroke="${miss ? "var(--accent)" : "var(--line)"}" stroke-width="2"${miss ? ' stroke-dasharray="5 4"' : ""}/>`;
    b += txt(fmt(x, 1), fmt(y + 8, 1), miss ? "?" : s.e || "•", { size: miss ? 24 : 24, bold: miss, fill: miss ? "var(--accent)" : "var(--text)" });
    if (!miss) b += txt(fmt(x, 1), fmt(y + 46, 1), s.n, { size: 12 });
  });
  return svg(W, H, b, `Cycle diagram with ${N} stages`);
}

// sci-pyramid: { levels: [{n, val}] bottom -> top }
function sciPyramid(v = {}) {
  const lv = v.levels || [], N = lv.length, W = 380, h = 44, H = N * h + 20, base = 300;
  let b = "";
  lv.forEach((L0, i) => {
    const y = H - 10 - (i + 1) * h, wb = base * (1 - i / N), wt = base * (1 - (i + 1) / N), x = 20 + (base - wb) / 2;
    b += `<path d="M${fmt(x, 1)} ${y + h} h${fmt(wb, 1)} l${fmt(-(wb - wt) / 2, 1)} ${-h} h${fmt(-wt, 1)} z" fill="${LAYER_COLORS[i % LAYER_COLORS.length]}" stroke="#5d4037"/>`;
    b += txt(170, y + h / 2 + 4, L0.val ? `${L0.n}: ${L0.val}` : L0.n, { size: 11, fill: "#1b1b1b" });
  });
  return svg(W, H, b, "Energy pyramid");
}

// sci-dna: { top: "ATGC", bottom?: string|null, rna?: bool }
const BASE_COL = { A: "#e53935", T: "#1e88e5", U: "#8e24aa", G: "#43a047", C: "#fdd835" };
function sciDna(v = {}) {
  const t = String(v.top || ""), n = t.length, c = 30, W = Math.max(160, 70 + n * c), H = 110;
  let b = txt(28, 34, "DNA", { size: 11, fill: "var(--muted)" }) + txt(28, 92, v.rna ? "mRNA" : "DNA", { size: 11, fill: "var(--muted)" });
  for (let i = 0; i < n; i++) {
    const x = 55 + i * c;
    b += `<rect x="${x}" y="15" width="${c - 4}" height="28" rx="4" fill="${BASE_COL[t[i]] || "#999"}"/>${txt(x + (c - 4) / 2, 34, t[i], { size: 14, bold: true, fill: t[i] === "C" ? "#1b1b1b" : "#ffffff" })}`;
    b += `<line x1="${x + (c - 4) / 2}" y1="43" x2="${x + (c - 4) / 2}" y2="73" stroke="var(--line)" stroke-width="2" stroke-dasharray="3 3"/>`;
    const bb = v.bottom ? v.bottom[i] : "?";
    b += `<rect x="${x}" y="73" width="${c - 4}" height="28" rx="4" fill="${v.bottom ? BASE_COL[bb] : "var(--panel)"}" stroke="var(--line)"/>${txt(x + (c - 4) / 2, 92, bb, { size: 14, bold: true, fill: v.bottom ? "#ffffff" : "var(--muted)" })}`;
  }
  return svg(W, H, b, `DNA strand ${t}`);
}

export const VISUALS = {
  "sci-cell": sciCell, "sci-plant": sciPlant, "sci-foodweb": sciFoodweb, "sci-punnett": sciPunnett, "sci-layers": sciLayers,
  "sci-moon": sciMoon, "sci-planets": sciPlanets, "sci-lifecycle": sciLifecycle, "sci-pyramid": sciPyramid, "sci-dna": sciDna,
};

/* =============================================================== skills */

const K = (id, name, grade, category, topic, std, gen, params = {}, extra = {}) => ({ id, name, grade, category, topic, std, gen, params, ...extra });
const T = (spec, extra = {}) => ({ spec, ...extra });
const VERT = ["mammal", "bird", "reptile", "amphibian", "fish"];
const INVERT = ["insect", "arachnid", "mollusk", "crustacean", "worm", "cnidarian"];

export const SKILLS = [
  /* ---------- Pre-K ---------- */
  K("sl-pk-living", "Living or not living?", "prek", "life", "Living things", "K-LS1-1", "sl.table", T("living", { easy: true })),
  K("sl-pk-babies", "Animal babies", "prek", "life", "Animals", "K-LS1-1", "sl.table", T("babies", { easy: true, forms: ["which", "pick"] })),
  K("sl-pk-senses", "My five senses", "prek", "body", "Senses", "K-LS1-1", "sl.table", T("senseOrgan", { easy: true })),
  K("sl-pk-weather", "Sunny, rainy, snowy, windy", "prek", "earth", "Weather", "K-ESS2-1", "sl.qa", { bank: "pk-weather", easy: true }),
  K("sl-pk-daynight", "Day and night", "prek", "space", "Sky", "1-ESS1-1", "sl.qa", { bank: "pk-daynight", easy: true }),
  K("sl-pk-homes", "Where animals live", "prek", "environment", "Animal homes", "K-ESS3-1", "sl.qa", { bank: "pk-homes", easy: true }),

  /* ---------- Kindergarten ---------- */
  K("sl-k-needs", "What living things need", "k", "life", "Needs of living things", "K-LS1-1", "sl.qa", { bank: "k-needs", easy: true }),
  K("sl-k-plant-needs", "What plants need to grow", "k", "life", "Plants", "K-LS1-1", "sl.qa", { bank: "k-plant-needs", easy: true }),
  K("sl-k-covers", "Fur, feathers, scales or skin?", "k", "life", "Animals", "K-LS1-1", "sl.table", T("covers", { easy: true })),
  K("sl-k-sense-name", "Which sense am I using?", "k", "body", "Senses", "K-LS1-1", "sl.table", T("senseName", { easy: true })),
  K("sl-k-dress", "Dress for the weather", "k", "earth", "Weather", "K-ESS2-1", "sl.qa", { bank: "k-dress", easy: true }),
  K("sl-k-seasons", "The four seasons", "k", "earth", "Seasons", "K-ESS2-1", "sl.qa", { bank: "k-seasons", easy: true }),
  K("sl-k-season-order", "Seasons in order", "k", "earth", "Seasons", "K-ESS2-1", "sl.order", { seq: "seasons", easy: true }),
  K("sl-k-sky", "Sun, Moon and stars", "k", "space", "Sky", "1-ESS1-1", "sl.qa", { bank: "k-sky", easy: true }),
  K("sl-k-rrr", "Reduce, reuse, recycle", "k", "environment", "Caring for Earth", "K-ESS3-3", "sl.qa", { bank: "k-rrr", easy: true }),

  /* ---------- Grade 1 ---------- */
  K("sl-1-plant-parts", "Parts of a plant", "1", "life", "Plants", "1-LS1-1", "sl.table", T("plantParts", { easy: true })),
  K("sl-1-animal-parts", "Animal body parts and their jobs", "1", "life", "Animals", "1-LS1-1", "sl.qa", { bank: "g1-animal-parts", easy: true }),
  K("sl-1-babies", "Young animals and their parents", "1", "life", "Inheritance", "1-LS3-1", "sl.table", T("babies", { easy: true })),
  K("sl-1-habitat", "Animal habitats", "1", "environment", "Habitats", "K-ESS3-1", "sl.table", T("habitat", { easy: true })),
  K("sl-1-organ-job", "Body parts and what they do", "1", "body", "Human body", "1-LS1-1", "sl.table", T("organJob", { easy: true, lvShift: -2 })),
  K("sl-1-moon-phases", "Shapes of the Moon", "1", "space", "Moon", "1-ESS1-1", "sl.moon", {}),
  K("sl-1-sky", "Patterns in the sky", "1", "space", "Sky", "1-ESS1-2", "sl.qa", { bank: "g1-sky", easy: true }),

  /* ---------- Grade 2 ---------- */
  K("sl-2-frog-cycle", "Life cycle of a frog", "2", "life", "Life cycles", "3-LS1-1", "sl.order", { seq: "frog" }),
  K("sl-2-butterfly-cycle", "Life cycle of a butterfly", "2", "life", "Life cycles", "3-LS1-1", "sl.order", { seq: "butterfly" }),
  K("sl-2-bean-cycle", "Life cycle of a bean plant", "2", "life", "Life cycles", "3-LS1-1", "sl.order", { seq: "bean" }),
  K("sl-2-seeds", "How seeds travel and plants grow", "2", "life", "Plants", "2-LS2-2", "sl.qa", { bank: "g2-seeds" }),
  K("sl-2-diet", "Herbivore, carnivore or omnivore?", "2", "life", "Animals", "2-LS4-1", "sl.table", T("diet")),
  K("sl-2-landwater", "Land and water on Earth", "2", "earth", "Landforms", "2-ESS2-2", "sl.qa", { bank: "g2-landwater" }),
  K("sl-2-changes", "Fast and slow changes to land", "2", "earth", "Earth changes", "2-ESS1-1", "sl.table", T("changes")),
  K("sl-2-healthy", "Healthy habits", "2", "body", "Health", "2-LS1-1", "sl.qa", { bank: "g2-healthy" }),
  K("sl-2-sun", "The Sun warms Earth", "2", "space", "Sun", "K-PS3-1", "sl.qa", { bank: "g2-sun" }),

  /* ---------- Grade 3 ---------- */
  K("sl-3-vertebrates", "Groups of vertebrates", "3", "life", "Classifying animals", "3-LS4-2", "sl.table", T("group", { vals: VERT })),
  K("sl-3-backbone", "Vertebrate or invertebrate?", "3", "life", "Classifying animals", "3-LS4-2", "sl.table", T("backbone")),
  K("sl-3-metamorph", "Metamorphosis", "3", "life", "Life cycles", "3-LS1-1", "sl.qa", { bank: "g3-metamorph" }),
  K("sl-3-cycles-more", "More life cycles", "3", "life", "Life cycles", "3-LS1-1", "sl.order", { seq: "chicken" }),
  K("sl-3-ladybug", "Life cycle of a ladybug", "3", "life", "Life cycles", "3-LS1-1", "sl.order", { seq: "ladybug" }),
  K("sl-3-grasshopper", "Incomplete metamorphosis: grasshopper", "3", "life", "Life cycles", "3-LS1-1", "sl.order", { seq: "grasshopper" }),
  K("sl-3-traits", "Inherited traits or learned?", "3", "life", "Traits", "3-LS3-1", "sl.table", T("traits")),
  K("sl-3-adapt", "Adaptations", "3", "environment", "Adaptations", "3-LS4-3", "sl.table", T("adapt")),
  K("sl-3-fossils", "What fossils tell us", "3", "earth", "Fossils", "3-LS4-1", "sl.qa", { bank: "g3-fossils" }),
  K("sl-3-wx-climate", "Weather or climate?", "3", "earth", "Weather", "3-ESS2-2", "sl.table", T("wxClimate")),
  K("sl-3-instruments", "Weather instruments", "3", "earth", "Weather", "3-ESS2-1", "sl.table", T("instruments")),
  K("sl-3-human-cycle", "Human life stages", "3", "body", "Growth", "3-LS1-1", "sl.order", { seq: "human" }),
  K("sl-3-planets", "Planets in order", "3", "space", "Solar system", "5-ESS1-1", "sl.order", { seq: "planets" }),

  /* ---------- Grade 4 ---------- */
  K("sl-4-invertebrates", "Groups of invertebrates", "4", "life", "Classifying animals", "4-LS1-1", "sl.table", T("group", { vals: INVERT })),
  K("sl-4-seaturtle", "Sea turtle life cycle", "4", "life", "Life cycles", "3-LS1-1", "sl.order", { seq: "seaturtle" }),
  K("sl-4-structures", "Structures for survival", "4", "life", "Structure and function", "4-LS1-1", "sl.qa", { bank: "g4-structures" }),
  K("sl-4-skeleton", "Bones and muscles", "4", "body", "Human body", "4-LS1-1", "sl.qa", { bank: "g4-skeleton" }),
  K("sl-4-senses-brain", "Senses send messages to the brain", "4", "body", "Senses", "4-LS1-2", "sl.table", T("senseOrgan")),
  K("sl-4-rock-type", "Igneous, sedimentary or metamorphic?", "4", "earth", "Rocks", "4-ESS1-1", "sl.table", T("rockType")),
  K("sl-4-weathering", "Weathering, erosion and deposition", "4", "earth", "Earth changes", "4-ESS2-1", "sl.table", T("weathering")),
  K("sl-4-quake", "Earthquakes and volcanoes", "4", "earth", "Earth changes", "4-ESS2-2", "sl.qa", { bank: "g4-quake" }),
  K("sl-4-clouds", "Types of clouds", "4", "earth", "Weather", "3-ESS2-1", "sl.table", T("clouds")),
  K("sl-4-resources", "Renewable or nonrenewable?", "4", "environment", "Natural resources", "4-ESS3-1", "sl.table", T("resources")),
  K("sl-4-hazards", "Natural hazards and safety", "4", "environment", "Hazards", "4-ESS3-2", "sl.qa", { bank: "g4-hazards" }),

  /* ---------- Grade 5 ---------- */
  K("sl-5-food-chain", "Food chains", "5", "environment", "Ecosystems", "5-LS2-1", "sl.foodChain", {}),
  K("sl-5-decomposers", "Decomposers and the cycle of matter", "5", "life", "Ecosystems", "5-LS2-1", "sl.qa", { bank: "g5-decomposers" }),
  K("sl-5-digestion", "Path of food through the body", "5", "body", "Human body", "5-LS1-1", "sl.order", { seq: "digestion" }),
  K("sl-5-water-cycle", "The water cycle", "5", "earth", "Water cycle", "5-ESS2-1", "sl.order", { seq: "water" }),
  K("sl-5-spheres", "Earth's four spheres", "5", "earth", "Earth systems", "5-ESS2-1", "sl.table", T("spheres")),
  K("sl-5-stars", "The Sun and other stars", "5", "space", "Stars", "5-ESS1-1", "sl.qa", { bank: "g5-stars" }),
  K("sl-5-earth-motion", "Rotation, revolution and shadows", "5", "space", "Earth and Sun", "5-ESS1-2", "sl.qa", { bank: "g5-earthmotion" }),
  K("sl-5-gravity", "Gravity pulls down", "5", "space", "Gravity", "5-PS2-1", "sl.qa", { bank: "g5-gravity" }),
  K("sl-5-planet-size", "Planets from smallest to largest", "5", "space", "Solar system", "5-ESS1-1", "sl.order", { seq: "planetSize" }),
  K("sl-5-protect", "Protecting Earth's resources", "5", "environment", "Human impact", "5-ESS3-1", "sl.qa", { bank: "g5-protect" }),
  K("sl-5-impacts", "Human actions and their effects", "5", "environment", "Human impact", "5-ESS3-1", "sl.table", T("impacts")),

  /* ---------- Grade 6 ---------- */
  K("sl-6-cell-parts", "Cell parts and their jobs", "6", "life", "Cells", "MS-LS1-2", "sl.table", T("cellJob")),
  K("sl-6-plant-animal-cells", "Plant cells vs. animal cells", "6", "life", "Cells", "MS-LS1-2", "sl.table", T("cellWhere")),
  K("sl-6-magnify", "Microscope magnification", "6", "life", "Cells", "MS-LS1-1", "sl.magnify", {}),
  K("sl-6-levels", "Levels of organization", "6", "body", "Body systems", "MS-LS1-3", "sl.order", { seq: "levels" }),
  K("sl-6-organ-system", "Organs and body systems", "6", "body", "Body systems", "MS-LS1-3", "sl.table", T("organSystem")),
  K("sl-6-atmosphere", "Layers of the atmosphere", "6", "earth", "Atmosphere", "MS-ESS2-6", "sl.order", { seq: "atmosphere" }),
  K("sl-6-earth-layers", "Earth's layers", "6", "earth", "Earth's interior", "MS-ESS2-1", "sl.order", { seq: "earthlayers" }),
  K("sl-6-fronts", "Air masses and fronts", "6", "earth", "Weather", "MS-ESS2-5", "sl.qa", { bank: "g6-fronts" }),
  K("sl-6-moon-phases", "Moon phases", "6", "space", "Moon", "MS-ESS1-1", "sl.moon", {}),
  K("sl-6-moon-cycle", "The cycle of Moon phases", "6", "space", "Moon", "MS-ESS1-1", "sl.order", { seq: "moon" }),
  K("sl-6-seasons", "Why we have seasons", "6", "space", "Earth and Sun", "MS-ESS1-1", "sl.qa", { bank: "g6-seasons" }),

  /* ---------- Grade 7 ---------- */
  K("sl-7-photo-resp", "Photosynthesis inputs and outputs", "7", "life", "Energy in cells", "MS-LS1-6", "sl.table", T("photo")),
  K("sl-7-resp", "Cellular respiration inputs and outputs", "7", "life", "Energy in cells", "MS-LS1-7", "sl.table", T("resp")),
  K("sl-7-cells", "Cell theory and specialized cells", "7", "life", "Cells", "MS-LS1-1", "sl.qa", { bank: "g7-cells" }),
  K("sl-7-microbes", "Bacteria, viruses, fungi and protists", "7", "life", "Microorganisms", "MS-LS1-1", "sl.table", T("microbes")),
  K("sl-7-symbiosis", "Symbiosis, predation and competition", "7", "environment", "Ecosystems", "MS-LS2-2", "sl.table", T("symbiosis")),
  K("sl-7-pyramid", "Energy pyramids and the 10% rule", "7", "environment", "Ecosystems", "MS-LS2-3", "sl.pyramid", {}),
  K("sl-7-nutrients", "Nutrients and their jobs", "7", "body", "Nutrition", "MS-LS1-7", "sl.table", T("nutrients")),
  K("sl-7-calories", "Reading food energy", "7", "body", "Nutrition", "MS-LS1-7", "sl.calories", {}),
  K("sl-7-rock-cycle", "The rock cycle", "7", "earth", "Rocks", "MS-ESS2-1", "sl.qa", { bank: "g7-rockcycle" }),
  K("sl-7-rock-parent", "How each rock forms", "7", "earth", "Rocks", "MS-ESS2-1", "sl.table", T("rockParent")),
  K("sl-7-boundaries", "Plate boundaries", "7", "earth", "Plate tectonics", "MS-ESS2-3", "sl.table", T("boundaries")),
  K("sl-7-plate-move", "How fast plates move", "7", "earth", "Plate tectonics", "MS-ESS2-3", "sl.plateMove", {}),
  K("sl-7-mohs", "Mineral hardness (Mohs scale)", "7", "earth", "Minerals", "MS-ESS2-1", "sl.mohs", {}),
  K("sl-7-mohs-order", "Mohs scale in order", "7", "earth", "Minerals", "MS-ESS2-1", "sl.order", { seq: "mohs" }),

  /* ---------- Grade 8 ---------- */
  K("sl-8-genes", "Genes, alleles and traits", "8", "life", "Heredity", "MS-LS3-2", "sl.qa", { bank: "g8-genes" }),
  K("sl-8-punnett", "Punnett squares", "8", "life", "Heredity", "MS-LS3-2", "sl.punnett", {}),
  K("sl-8-selection", "Natural selection", "8", "life", "Evolution", "MS-LS4-4", "sl.qa", { bank: "g8-selection" }),
  K("sl-8-evidence", "Evidence for evolution", "8", "life", "Evolution", "MS-LS4-2", "sl.qa", { bank: "g8-evidence" }),
  K("sl-8-strata", "Reading rock layers", "8", "earth", "Geologic time", "MS-ESS1-4", "sl.strata", {}),
  K("sl-8-eras", "Geologic eras in order", "8", "earth", "Geologic time", "MS-ESS1-4", "sl.order", { seq: "eras" }),
  K("sl-8-sed-rock", "How sedimentary rock forms", "8", "earth", "Rocks", "MS-ESS2-1", "sl.order", { seq: "sedrock" }),
  K("sl-8-quake-amp", "Earthquake magnitude", "8", "earth", "Earthquakes", "MS-ESS3-2", "sl.quake", { mode: "amp" }),
  K("sl-8-planet-facts", "Which planet is it?", "8", "space", "Solar system", "MS-ESS1-3", "sl.table", T("planetFacts")),
  K("sl-8-weight", "Your weight on other planets", "8", "space", "Gravity", "MS-ESS1-2", "sl.weight", {}),
  K("sl-8-tides", "Tides and eclipses", "8", "space", "Earth, Moon and Sun", "MS-ESS1-1", "sl.qa", { bank: "g8-tides" }),

  /* ---------- Grade 9 ---------- */
  K("sl-9-biomol-ex", "Classify biomolecules", "9", "life", "Biochemistry", "HS-LS1-6", "sl.table", T("biomolEx")),
  K("sl-9-biomol-job", "Jobs of biomolecules", "9", "life", "Biochemistry", "HS-LS1-6", "sl.table", T("biomolJob")),
  K("sl-9-prok-euk", "Prokaryotes vs. eukaryotes", "9", "life", "Cells", "HS-LS1-2", "sl.table", T("prokEuk")),
  K("sl-9-transport", "Diffusion, osmosis and transport", "9", "life", "Cells", "HS-LS1-2", "sl.qa", { bank: "g9-transport" }),
  K("sl-9-sav", "Surface area to volume ratio", "9", "life", "Cells", "HS-LS1-2", "sl.sav", {}),
  K("sl-9-mitosis", "Phases of mitosis", "9", "life", "Cell division", "HS-LS1-4", "sl.order", { seq: "mitosis" }),
  K("sl-9-dna-comp", "Complementary DNA strands", "9", "life", "DNA", "HS-LS1-1", "sl.dna", { mode: "complement" }),
  K("sl-9-punnett-ratio", "Genotype and phenotype ratios", "9", "life", "Heredity", "HS-LS3-3", "sl.punnettRatio", {}),
  K("sl-9-taxonomy", "Levels of classification", "9", "life", "Classification", "HS-LS4-1", "sl.order", { seq: "taxonomy" }),
  K("sl-9-homeostasis", "Homeostasis", "9", "body", "Body systems", "HS-LS1-3", "sl.qa", { bank: "g9-homeostasis" }),
  K("sl-9-airway", "Path of air into the lungs", "9", "body", "Respiratory system", "HS-LS1-2", "sl.order", { seq: "airway" }),
  K("sl-9-biomes", "Biomes of the world", "9", "environment", "Ecosystems", "HS-LS2-1", "sl.table", T("biomes")),
  K("sl-9-cycles", "Carbon and nitrogen cycles", "9", "environment", "Matter cycles", "HS-LS2-5", "sl.qa", { bank: "g9-cycles" }),
  K("sl-9-lincoln", "Estimating population size", "9", "environment", "Populations", "HS-LS2-1", "sl.lincoln", {}),
  K("sl-9-eco-levels", "Ecological levels of organization", "9", "environment", "Ecosystems", "HS-LS2-1", "sl.order", { seq: "ecolevels" }),

  /* ---------- Grade 10 ---------- */
  K("sl-10-chromo", "Chromosome numbers in mitosis and meiosis", "10", "life", "Cell division", "HS-LS3-2", "sl.chromo", {}),
  K("sl-10-transcribe", "Transcription: DNA to mRNA", "10", "life", "Protein synthesis", "HS-LS1-1", "sl.dna", { mode: "transcribe" }),
  K("sl-10-translate", "Translation: reading codons", "10", "life", "Protein synthesis", "HS-LS1-1", "sl.dna", { mode: "translate" }),
  K("sl-10-protein", "Steps of protein synthesis", "10", "life", "Protein synthesis", "HS-LS1-1", "sl.order", { seq: "protein" }),
  K("sl-10-stages", "Stages of photosynthesis and respiration", "10", "life", "Energy in cells", "HS-LS1-5", "sl.table", T("stages")),
  K("sl-10-mutation", "Mutations and their effects", "10", "life", "Genetics", "HS-LS3-2", "sl.mutation", {}),
  K("sl-10-mechanisms", "Mechanisms of evolution", "10", "life", "Evolution", "HS-LS4-2", "sl.table", T("mechanisms")),
  K("sl-10-kingdoms", "Kingdoms of life", "10", "life", "Classification", "HS-LS4-1", "sl.table", T("kingdoms")),
  K("sl-10-domains", "The three domains", "10", "life", "Classification", "HS-LS4-1", "sl.table", T("domains")),
  K("sl-10-immune", "The immune system", "10", "body", "Body systems", "HS-LS1-2", "sl.qa", { bank: "g10-immune" }),
  K("sl-10-bloodflow", "Path of blood through the heart", "10", "body", "Circulatory system", "HS-LS1-2", "sl.order", { seq: "bloodflow" }),
  K("sl-10-pop-growth", "Population growth", "10", "environment", "Populations", "HS-LS2-1", "sl.popGrowth", {}),
  K("sl-10-succession", "Ecological succession", "10", "environment", "Ecosystems", "HS-LS2-6", "sl.order", { seq: "succession" }),

  /* ---------- Grade 11 ---------- */
  K("sl-11-half-life", "Radioactive dating and half-life", "11", "earth", "Geologic time", "HS-ESS1-6", "sl.halfLife", {}),
  K("sl-11-periods", "Geologic periods in order", "11", "earth", "Geologic time", "HS-ESS1-6", "sl.order", { seq: "periods" }),
  K("sl-11-tectonics", "Evidence for plate tectonics", "11", "earth", "Plate tectonics", "HS-ESS2-1", "sl.qa", { bank: "g11-tectonics" }),
  K("sl-11-quake-energy", "Earthquake energy", "11", "earth", "Earthquakes", "HS-ESS3-1", "sl.quake", { mode: "energy" }),
  K("sl-11-epicenter", "Locating an epicenter", "11", "earth", "Earthquakes", "HS-ESS2-3", "sl.epicenter", {}),
  K("sl-11-lapse", "Temperature and altitude", "11", "earth", "Atmosphere", "HS-ESS2-4", "sl.lapse", {}),
  K("sl-11-light-time", "Light travel time in space", "11", "space", "Distances", "HS-ESS1-1", "sl.lightTime", {}),
  K("sl-11-light-year", "Light-years and parsecs", "11", "space", "Distances", "HS-ESS1-1", "sl.lightYear", {}),
  K("sl-11-scale", "Scale model of the solar system", "11", "space", "Solar system", "HS-ESS1-4", "sl.scale", {}),
  K("sl-11-star-sun", "Life cycle of a Sun-like star", "11", "space", "Stars", "HS-ESS1-1", "sl.order", { seq: "starSun" }),
  K("sl-11-star-big", "Life cycle of a massive star", "11", "space", "Stars", "HS-ESS1-3", "sl.order", { seq: "starBig" }),
  K("sl-11-spectral", "Star classes by temperature", "11", "space", "Stars", "HS-ESS1-3", "sl.order", { seq: "spectral" }),
  K("sl-11-planet-type", "Rocky planets and giants", "11", "space", "Solar system", "HS-ESS1-4", "sl.table", T("planetType")),
  K("sl-11-exploration", "Space exploration milestones", "11", "space", "Exploration", "HS-ESS1-4", "sl.qa", { bank: "g11-exploration" }),
  K("sl-11-env-data", "Reading environmental data", "11", "environment", "Data analysis", "HS-ESS3-5", "sl.envData", {}),
  K("sl-11-greenhouse", "The greenhouse effect", "11", "environment", "Climate", "HS-ESS2-4", "sl.qa", { bank: "g11-greenhouse" }),

  /* ---------- Grade 12 ---------- */
  K("sl-12-kepler", "Kepler's third law", "12", "space", "Orbits", "HS-ESS1-4", "sl.kepler", {}),
  K("sl-12-parallax", "Stellar parallax", "12", "space", "Distances", "HS-ESS1-1", "sl.parallax", {}),
  K("sl-12-cosmology", "The Big Bang and the universe", "12", "space", "Cosmology", "HS-ESS1-2", "sl.qa", { bank: "g12-cosmology" }),
  K("sl-12-hw", "Hardy-Weinberg equilibrium", "12", "life", "Population genetics", "HS-LS4-3", "sl.hw", {}),
  K("sl-12-dihybrid", "Dihybrid crosses", "12", "life", "Heredity", "HS-LS3-3", "sl.dihybrid", {}),
  K("sl-12-sex-linked", "Sex-linked traits", "12", "life", "Heredity", "HS-LS3-3", "sl.sexLinked", {}),
  K("sl-12-cardiac", "Cardiac output", "12", "body", "Circulatory system", "HS-LS1-2", "sl.cardiac", {}),
  K("sl-12-blood", "Blood types and transfusions", "12", "body", "Circulatory system", "HS-LS3-1", "sl.blood", {}),
  K("sl-12-neuron", "Parts of a neuron", "12", "body", "Nervous system", "HS-LS1-2", "sl.table", T("neuron")),
  K("sl-12-hormone-gland", "Hormones and glands", "12", "body", "Endocrine system", "HS-LS1-3", "sl.table", T("hormoneGland")),
  K("sl-12-logistic", "Carrying capacity and logistic growth", "12", "environment", "Populations", "HS-LS2-1", "sl.logistic", {}),
  K("sl-12-feedbacks", "Positive and negative feedback", "12", "environment", "Earth systems", "HS-ESS2-2", "sl.table", T("feedbacks")),
  K("sl-12-sustain", "Sustainability solutions", "12", "environment", "Human impact", "HS-ESS3-4", "sl.qa", { bank: "g12-sustain" }),

  /* ---------- College ---------- */
  K("sl-c-mm", "Enzyme kinetics (Michaelis-Menten)", "college", "life", "Biochemistry", "BIO-ENZ", "sl.mm", {}),
  K("sl-c-atp", "ATP yield of respiration", "college", "life", "Metabolism", "BIO-MET", "sl.atp", {}),
  K("sl-c-resp-stages", "Stages of cellular respiration", "college", "life", "Metabolism", "BIO-MET", "sl.order", { seq: "respstages" }),
  K("sl-c-chi", "Chi-square test for genetic crosses", "college", "life", "Genetics", "BIO-GEN", "sl.chi", {}),
  K("sl-c-recomb", "Recombination and gene mapping", "college", "life", "Genetics", "BIO-GEN", "sl.recomb", {}),
  K("sl-c-hw-counts", "Hardy-Weinberg with real counts", "college", "life", "Population genetics", "BIO-EVO", "sl.hw", {}),
  K("sl-c-organelles", "Organelles in depth", "college", "life", "Cells", "BIO-CELL", "sl.table", T("cellJob", { lvShift: 3 })),
  K("sl-c-biomol-bond", "Bonds that build biomolecules", "college", "life", "Biochemistry", "BIO-CHEM", "sl.table", T("biomolBond")),
  K("sl-c-biomol-monomer", "Monomers and polymers", "college", "life", "Biochemistry", "BIO-CHEM", "sl.table", T("biomolMonomer")),
  K("sl-c-hormone-effect", "Hormone actions", "college", "body", "Physiology", "BIO-PHYS", "sl.table", T("hormoneEffect")),
  K("sl-c-simpson", "Simpson's diversity index", "college", "environment", "Ecology", "BIO-ECO", "sl.simpson", {}),
  K("sl-c-stefan", "Star luminosity and temperature", "college", "space", "Astrophysics", "AST-STAR", "sl.stefan", {}),
  K("sl-c-half-life-log", "Radiometric age with logarithms", "college", "earth", "Geochronology", "GEO-TIME", "sl.halfLife", {}),
];
