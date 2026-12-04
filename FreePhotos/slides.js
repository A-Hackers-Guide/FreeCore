// Slideshow helpers (pure, no DOM): the transition list, "Random" picking,
// reduced-motion fallbacks and the local-music playlist order.

export const SLIDE_TRANSITIONS = [
  ["kenburns", "Ken Burns"], ["fade", "Fade"], ["dip", "Dip to black"], ["slide", "Slide"], ["push", "Push up"],
  ["zoom", "Zoom"], ["wipe", "Wipe"], ["iris", "Circle reveal"], ["blur", "Blur"], ["none", "None"],
];
// What the user can choose: the list above plus Random.
export const TRANSITION_CHOICES = [...SLIDE_TRANSITIONS.slice(0, -1), ["random", "Random mix"], SLIDE_TRANSITIONS[SLIDE_TRANSITIONS.length - 1]];
const KEYS = new Set(SLIDE_TRANSITIONS.map(([k]) => k));
const CALM = new Set(["fade", "dip", "none", "blur"]);   // no movement: fine with reduced motion
const MIXABLE = SLIDE_TRANSITIONS.map(([k]) => k).filter((k) => k !== "none");

// choice: one of TRANSITION_CHOICES; i: slide index; prev: the transition used last.
export function pickTransition(choice, i = 0, { prev = "", rnd = Math.random, reduceMotion = false, lowEnd = false } = {}) {
  let t = choice;
  if (t === "random") {
    const pool = MIXABLE.filter((k) => k !== prev && (!reduceMotion || CALM.has(k)) && (!lowEnd || k !== "kenburns" && k !== "blur"));
    t = pool[Math.floor(rnd() * pool.length) % pool.length] || "fade";
  } else if (!KEYS.has(t)) t = "fade";
  if (reduceMotion && !CALM.has(t)) t = "fade";
  if (lowEnd && (t === "kenburns" || t === "blur")) t = "fade";
  void i;
  return t;
}

// Index of the next track in a playlist of n (-1 when empty).
export function nextTrack(cur, n, { shuffle = false, rnd = Math.random } = {}) {
  if (!(n > 0)) return -1;
  if (n === 1) return 0;
  if (cur < 0) return shuffle ? Math.floor(rnd() * n) % n : 0;
  if (!shuffle) return (cur + 1) % n;
  const k = Math.floor(rnd() * (n - 1)) % (n - 1);
  return k >= cur ? k + 1 : k;
}
