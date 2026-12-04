// Type Sprint — passages, typing maths and AI typists. Pure (no DOM).
// All passages are original: little facts, mini-stories and home-made proverbs.
// Character set is kept to letters, spaces and . , ' ! ? - so the on-screen
// keyboard can type every passage.
import { mulberry32 } from "../lib/rng.js";

export const PASSAGES = [
  "Octopuses have three hearts and blue blood. Two hearts move blood through the gills, while the third keeps it flowing to the rest of the body.",
  "A lighthouse keeper once counted the waves for a whole night. By sunrise he had lost track, but he had also stopped worrying about tomorrow.",
  "Honey found in old sealed jars can still be eaten, because bees remove most of the water and add enzymes that keep tiny invaders away.",
  "The kettle sang before anyone was awake. The cat heard it first, stretched twice, and walked to the kitchen as if she had ordered breakfast.",
  "A slow river still reaches the sea. Keep moving, even when the current is gentle and the banks look the same for a long while.",
  "Snow looks white because each flake scatters light in every direction. Pile enough of them together and the whole field seems to glow.",
  "Mira planted one seed in a paper cup and forgot about it. Two weeks later a green curl pushed up through the soil and waved at the window.",
  "Bamboo is one of the fastest growing plants on the planet. Some kinds can stretch upward by almost a metre in a single warm day.",
  "Check the recipe before you crack the eggs. A minute spent reading at the start saves a sticky hour of cleaning later.",
  "The old bus rattled up the hill with seven passengers, two dogs and a box of peaches. Nobody minded the bumps once the peaches were shared.",
  "Hummingbirds can fly backwards and even hover upside down for a moment. Their wings beat so fast that they make a soft humming sound.",
  "A good map does not show every pebble. It leaves out what you do not need so that you can find what you do.",
  "Rain tapped on the tent all night. Inside, two friends played cards by torchlight and agreed that this was the best trip they had ever had.",
  "Sound travels about four times faster through water than through air, which is why whales can hear each other across huge stretches of ocean.",
  "Even a tall ladder is climbed one rung at a time. Look up to choose the wall, then look down to place your feet.",
  "The robot vacuum bumped into the same chair every morning. One day it went around instead, and the whole family cheered as if it had graduated.",
  "Some frogs can freeze almost solid in winter and thaw out in spring. Their hearts stop for weeks and then start beating again.",
  "A borrowed umbrella always seems to find its way home on a sunny day, long after the storm that sent you looking for it.",
  "Every evening the baker left one loaf on the windowsill. Nobody knew who took it, but each morning there was a smooth river stone in its place.",
  "The moon is slowly drifting away from the earth, by about the width of a fingernail every year. It will still be there for a very long time.",
  "Quiet water shows the bottom clearly. When your thoughts are stirred up, wait a moment and let the mud settle before deciding.",
  "Penguins often give their partners a smooth pebble. A good stone helps build a nest that keeps the eggs above cold puddles.",
  "Leo tried to teach his parrot a new song. After a month the parrot still could not sing it, but it had learned to laugh exactly like Leo.",
  "Your nose can tell apart a huge number of different smells. Scent is also tied closely to memory, which is why a smell can bring back a summer.",
  "Do not judge the harvest by the first cold week of spring. Roots grow in the dark long before the leaves appear.",
  "The night train hummed across the plains. In the dining car a stranger taught Ana a card trick, and she practised it until the stars faded.",
  "A single bolt of lightning is hotter than the surface of the sun, but it lasts for only a tiny fraction of a second.",
  "A heavy canoe is light with a friend at the other end. Some loads are only hard when you try to carry them alone.",
  "Grandpa kept a jar of buttons from every coat he ever owned. When we asked about one, he would tell the story of the winter it came from.",
  "Coral reefs cover a very small part of the ocean floor, yet they are home to roughly a quarter of all known sea creatures.",
  "Teaching a trick does not make you forget it. Share what you know, and both of you walk away knowing a little more.",
  "The kite would not fly until Sam stopped pulling so hard. He let the string go slack for a moment, and the wind lifted it straight up.",
  "Bees perform a waggle dance to tell the hive where flowers are. The angle of the dance points the way and its length hints at the distance.",
  "Clouds look light and fluffy, but an ordinary puffy cloud can hold as much water as a few hundred bathtubs, spread out as tiny droplets.",
  "Paint the fence for the neighbour who moves in next year. Good work outlasts the hands that did it, and that is the point.",
  "The library cat slept on the poetry shelf every afternoon. Readers learned to borrow books from the edges so they would not wake her.",
  "Sea otters sometimes hold hands while they sleep so they do not drift apart. They also wrap themselves in kelp like a floating blanket.",
  "Practice is a quiet friend. It never applauds, but one day you notice that the hard part has become the easy part.",
  "Jun built a bird feeder from an old milk carton. The first visitor was a squirrel, who ate everything and then took a nap on the roof.",
  "Deserts are not always hot. Some of the largest deserts on earth are cold places, covered in ice, where very little rain or snow ever falls.",
  "A compass does not walk for you, but it keeps you from walking in circles. Small habits work the same way.",
  "The paper boat sailed down the gutter, past the bakery and under the bridge. A little girl caught it at the corner and sent it on again.",
  "Tomatoes were once grown mainly as decorations in some gardens, admired for their bright colour long before they became a favourite food.",
  "The best time to fix the roof is on a dry day. Prepare while things are calm, and storms become stories instead of disasters.",
  "At the top of the hill the wind was so strong that Pia's hat flew off. It landed on a sheep, who wore it proudly for the rest of the afternoon.",
  "Butterflies taste with their feet. When one lands on a leaf, it can tell straight away whether the plant is good for its caterpillars.",
  "A crooked path that you walk is better than a straight road you only dream about. Start where you are and adjust as you go.",
  "The clock tower had been stuck at ten past four for years. The town grew so used to it that people called every afternoon tea time.",
];

export const CHARSET = /^[A-Za-z .,'!?-]+$/;

// Words per minute: standard 5 characters per word.
export const wpm = (chars, seconds) => (seconds > 0 ? (chars / 5) / (seconds / 60) : 0);
// Accuracy as a percentage of keystrokes that were right when typed.
export const accuracy = (correct, total) => (total > 0 ? (100 * correct) / total : 100);

// Compare what was typed against the target.
//   correct: length of the matching prefix, errors: indices typed wrongly.
export function compare(typed, target) {
  let correct = 0;
  while (correct < typed.length && typed[correct] === target[correct]) correct++;
  const errors = [];
  for (let i = correct; i < typed.length; i++) if (typed[i] !== target[i]) errors.push(i);
  return { correct, errors, done: typed === target };
}

// Max characters you may type past your first mistake before fixing it.
export const ERROR_SLACK = 8;
export function canType(typed, target) {
  if (typed.length >= target.length) return false;
  const { correct } = compare(typed, target);
  return typed.length - correct < ERROR_SLACK;
}

// AI typist plan: cumulative time (s) at which each character is typed.
// Deterministic for a seed. Speed wobbles a little and has rare hesitations.
export function aiPlan(seed, targetWpm, len) {
  const r = mulberry32(seed >>> 0);
  const base = 12 / targetWpm; // seconds per char at the target speed
  const times = [];
  let t = 0, mood = 1;
  for (let i = 0; i < len; i++) {
    if (i % 12 === 0) mood = 0.85 + r() * 0.3;
    let dt = base * mood * (0.6 + r() * 0.8);
    if (r() < 0.02) dt += base * (3 + r() * 4); // a hesitation / fixed typo
    t += dt;
    times.push(t);
  }
  // rescale so the whole run matches the target WPM exactly
  const want = len * base, k = want / t;
  return times.map((x) => x * k);
}
export function progressAt(plan, t) {
  let lo = 0, hi = plan.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (plan[m] <= t) lo = m + 1; else hi = m; }
  return lo;
}

// AI typist speeds by difficulty (Easy, Normal, Hard).
export const AI_WPM = [[16, 22, 28], [30, 38, 46], [50, 62, 75]];
export const AI_NAMES = ["Pip", "Juno", "Rook", "Wren", "Moss", "Tide"];
