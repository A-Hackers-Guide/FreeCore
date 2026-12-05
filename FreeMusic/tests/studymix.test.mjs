// Study Mix: the pure logic (auto-duck, sleep fade, gentle review, ambience buffers, position memory).
//   node --test FreeMusic/tests/studymix.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { makeDucker, duckGain, rms, fadeMs, sleepGain, pickKeySentence, pickRecap, paragraphStarts, RECAP_INTRO, nextReviewAt, fillBrown, fillRain, savePosition, getPosition, loadPositions, loadPrefs, savePref, DUCK_LEVELS, SLEEP_OPTIONS, BED_KINDS } from "../studymix-logic.js";

function rng(seed = 1) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const memStore = () => { const m = new Map(); return { get: (k, d) => (m.has(k) ? JSON.parse(m.get(k)) : d), set: (k, v) => m.set(k, JSON.stringify(v)) }; };

test("ducker: ducks while the voice is loud, holds through short gaps, releases after the hold", () => {
  const d = makeDucker({ threshold: 0.01, hold: 700 });
  assert.equal(d.update(0, 0), false);
  assert.equal(d.update(0.2, 100), true);
  assert.equal(d.update(0, 300), true, "a 200 ms gap between words does not release");
  assert.equal(d.update(0, 790), true);
  assert.equal(d.update(0.2, 800), true, "voice again: hold restarts");
  assert.equal(d.update(0, 1400), true);
  assert.equal(d.update(0, 1500), false, "700 ms after the last loud block");
  d.update(0.5, 2000); d.reset();
  assert.equal(d.ducked, false);
});
test("duck levels: off keeps full volume, stronger levels are quieter", () => {
  assert.equal(duckGain("off"), 1);
  assert.ok(duckGain("light") > duckGain("medium") && duckGain("medium") > duckGain("strong") && duckGain("strong") > 0);
  assert.equal(duckGain("nonsense"), duckGain("medium"));
  assert.deepEqual(DUCK_LEVELS.map((x) => x[0]), ["off", "light", "medium", "strong"]);
});
test("rms", () => { assert.equal(rms(new Float32Array(0)), 0); assert.ok(Math.abs(rms(new Float32Array(100).fill(0.5)) - 0.5) < 1e-6); });

test("sleep fade: full volume, then a smooth monotonic fade to exactly 0 at the deadline", () => {
  const fade = 30000;
  assert.equal(sleepGain(null, fade), 1);
  assert.equal(sleepGain(10 * 60000, fade), 1);
  assert.equal(sleepGain(fade, fade), 1);
  assert.equal(sleepGain(0, fade), 0);
  assert.equal(sleepGain(-5, fade), 0);
  assert.ok(Math.abs(sleepGain(fade / 2, fade) - 0.5) < 1e-9);
  let prev = 1;
  for (let ms = fade; ms >= 0; ms -= 250) { const g = sleepGain(ms, fade); assert.ok(g <= prev + 1e-12 && g >= 0 && g <= 1); prev = g; }
  // no step bigger than ~1% per 250 ms at 30 s: smooth, no click
  for (let ms = fade; ms > 250; ms -= 250) assert.ok(sleepGain(ms, fade) - sleepGain(ms - 250, fade) < 0.03);
});
test("sleep fade length scales with the timer, within 20 s .. 90 s", () => {
  assert.equal(fadeMs(10), 50000 > 90000 ? 90000 : 50000);
  assert.ok(fadeMs(10) >= 20000 && fadeMs(120) <= 90000);
  assert.equal(fadeMs(120), 90000);
  assert.ok(fadeMs(1) <= 30000);
  assert.ok(SLEEP_OPTIONS.some((o) => o[0] === 0) && SLEEP_OPTIONS.every((o) => o[0] === 0 || o[0] >= 10));
});

test("gentle review picks a self-contained definition-like sentence from the recent reading", () => {
  const segs = ["Chapter 3", "The cell is the basic unit of life.", "Look at Figure 3.1.", "Osmosis is defined as the movement of water across a semi-permeable membrane.", "It is quick.", "We turn now to the next topic in some detail, with several examples.", "1. A list item that starts with a number and keeps on going for a while."];
  const pick = pickKeySentence(segs, 0, 6);
  assert.equal(pick.index, 3);
  assert.match(pick.text, /Osmosis is defined as/);
  assert.equal(pickKeySentence(segs, 0, 0), null, "a heading is not a key sentence");
  assert.equal(pickKeySentence(["Hi.", "Ok then."], 0, 1), null);
  assert.equal(pickKeySentence([], 0, 5), null);
  const only = pickKeySentence(segs, 5, 5);
  assert.equal(only.index, 5);
  assert.equal(pickKeySentence(segs, 4, 2), null);
  assert.equal(nextReviewAt(1000, 5), 1000 + 300000);
  assert.equal(nextReviewAt(1000, 0), null);
});

test("generated ambience: bounded, no NaN, loops without a click, brown is darker than rain", () => {
  const sr = 24000, n = sr * 2;
  const brown = fillBrown(new Float32Array(n), rng(1)), rain = fillRain(new Float32Array(n), sr, rng(2));
  for (const b of [brown, rain]) {
    let max = 0, nan = false;
    for (const x of b) { if (!Number.isFinite(x)) nan = true; max = Math.max(max, Math.abs(x)); }
    assert.ok(!nan && max > 0.02 && max <= 1.0001, "max " + max);
    assert.ok(Math.abs(b[0]) < 0.01 && Math.abs(b[b.length - 1]) < 0.01, "ends fade to zero (seamless loop)");
  }
  const zc = (b) => { let c = 0; for (let i = 1; i < b.length; i++) if ((b[i - 1] < 0) !== (b[i] < 0)) c++; return c; };
  assert.ok(zc(brown) < zc(rain) * 0.5, `brown ${zc(brown)} vs rain ${zc(rain)} zero crossings`);
});

test("positions: remembered per book, newest kept, bad data ignored", () => {
  const st = memStore();
  assert.equal(getPosition(st, "b1"), null);
  savePosition(st, "b1", 2, 40, 1000);
  savePosition(st, "b2", 0, 5, 2000);
  assert.deepEqual(getPosition(st, "b1"), { ch: 2, seg: 40, at: 1000 });
  savePosition(st, "b1", 3, 7, 3000);
  assert.deepEqual(getPosition(st, "b1"), { ch: 3, seg: 7, at: 3000 });
  assert.equal(getPosition(st, "b2").seg, 5);
  for (let i = 0; i < 80; i++) savePosition(st, "x" + i, 0, i, 10000 + i);
  const all = loadPositions(st);
  assert.ok(Object.keys(all).length <= 60);
  assert.ok(all.x79 && !all.b2 && !all.x0, "oldest are dropped");
  const bad = { get: () => ({ pos: { z: { ch: "a", seg: null } } }), set() {} };
  assert.equal(getPosition(bad, "z"), null);
  assert.deepEqual(loadPositions({ get: () => 5, set() {} }), {});
});
test("prefs live next to the positions without clobbering them", () => {
  const st = memStore();
  savePosition(st, "b", 1, 2, 5);
  savePref(st, "bed", "brown");
  savePref(st, "speed", 1.1);
  assert.deepEqual(loadPrefs(st), { bed: "brown", speed: 1.1 });
  assert.equal(getPosition(st, "b").seg, 2);
  savePosition(st, "b", 1, 9, 6);
  assert.equal(loadPrefs(st).bed, "brown");
  assert.ok(BED_KINDS.map((b) => b[0]).includes("rain") && BED_KINDS.map((b) => b[0]).includes("pad"));
});

/* ------------------------------------------------------------ chapter recap */
import { splitIntoSegments } from "../../core/voice-text.js";
const CHAPTER = [
  "Photosynthesis is the process by which plants turn light into chemical energy. It happens inside the chloroplasts of leaf cells. Many students find the topic hard at first. Chlorophyll absorbs mostly red and blue light.",
  "Green light is reflected, which is why leaves look green. About 70 percent of the oxygen we breathe comes from the oceans. Ask your teacher if you are unsure.",
  "The Calvin cycle is defined as the set of reactions that build sugar from carbon dioxide. It takes place in the stroma. Each turn of the cycle fixes 1 carbon atom. Isn't that neat? Yes.",
  "Respiration is the opposite process. Fig. 4 shows the pathway. Cells release energy from glucose, and the reaction needs oxygen. A single glucose molecule can yield about 30 molecules of ATP.",
].join("\n\n");
test("pickRecap: 3 to 5 key sentences, in reading order, definitions and numbers preferred", () => {
  const segs = splitIntoSegments(CHAPTER), starts = paragraphStarts(CHAPTER, segs);
  assert.ok(starts && starts.length === 4 && starts[0] === 0, "four paragraphs found");
  const r = pickRecap(segs, { starts });
  assert.ok(r.length >= 3 && r.length <= 5, "3-5 sentences, got " + r.length);
  assert.deepEqual(r.map((x) => x.index), r.map((x) => x.index).slice().sort((a, b) => a - b), "reading order");
  const t = r.map((x) => x.text);
  assert.ok(t.some((x) => /^Photosynthesis is the process/.test(x)), "a definition is picked (X is ...)");
  assert.ok(t.some((x) => /^The Calvin cycle is defined as/.test(x)), "a 'defined as' sentence is picked");
  assert.ok(t.some((x) => /70 percent|30 molecules/.test(x)), "a sentence with numbers is picked");
  assert.ok(!t.some((x) => /^Fig\./.test(x) || /^Yes\.$/.test(x) || /Isn't that neat/.test(x) || /Ask your teacher/.test(x)), "figure captions, fragments and filler are skipped");
  assert.equal(new Set(t).size, t.length, "no repeats");
  assert.ok(r.every((x) => segs[x.index].trim() === x.text), "index points at the sentence");
});
test("pickRecap: first sentences of paragraphs get a boost", () => {
  const segs = ["Some plain words open this paragraph for you here.", "Another plain sentence that says nothing in particular at all.", "A further plain sentence of about the same length as the rest.", "Yet more plain filler of similar size to the others around it."];
  const without = pickRecap(segs, { max: 1, min: 1 });
  const withStarts = pickRecap(segs, { starts: [2], max: 1, min: 1 });
  assert.equal(withStarts[0].index, 2, "paragraph-first sentence wins when all else is equal");
  assert.equal(without.length, 1);
});
test("pickRecap: small and empty inputs, ranges, limits", () => {
  assert.deepEqual(pickRecap([]), []);
  assert.deepEqual(pickRecap(["Hi.", "Chapter 3", "12. Exercises on this page and others."]), [], "nothing usable");
  const two = ["Osmosis is the movement of water across a membrane.", "Diffusion is the spread of particles from high to low concentration."];
  assert.equal(pickRecap(two).length, 2, "fewer than 3 usable sentences: all of them");
  const many = Array.from({ length: 80 }, (_, i) => `The enzyme number ${i} is a catalyst for reaction type ${i} in the body.`);
  assert.equal(pickRecap(many).length, 5, "capped at 5");
  assert.equal(pickRecap(many, { max: 3 }).length, 3);
  const part = pickRecap(many, { from: 10, to: 20 });
  assert.ok(part.length >= 3 && part.every((x) => x.index >= 10 && x.index <= 20), "from/to range respected");
  assert.equal(pickRecap(many, { to: 2 }).length, 3);
  assert.deepEqual(pickRecap(["Photosynthesis is the process of making food from light."], { from: 5 }), []);
});
test("paragraphStarts: matches the segments, null when counts disagree; intro text", () => {
  const t = "One two three four. Five six seven eight.\n\nNine ten eleven twelve.";
  assert.deepEqual(paragraphStarts(t, splitIntoSegments(t)), [0, 2]);
  assert.equal(paragraphStarts("A b c d.", ["x", "y"]), null);
  assert.equal(RECAP_INTRO, "Chapter recap.");
});
