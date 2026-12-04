import test from "node:test";
import assert from "node:assert/strict";
import {
  caesar, atbash, vigenere, affine, railFence, letterCounts, chiSquared, indexOfCoincidence, crackCaesar, crackAffine, crackVigenere,
  soundex, metaphone, pigLatin, pigLatinWord, fromPigLatin, ubbiDubbi, opish, reverseWords, isPalindrome, longestPalindrome, reverseAdd,
  signature, anagrams, wordsFrom, patternMatch, scrabbleScore, sound, rhymeKey, rhymes, lineSyllables, haikuCheck,
} from "../lib/lang4.js";
import { WORDS } from "../lib/wordlist4.js";

const PLAIN = "The old lighthouse keeper climbed the winding stairs every evening to light the great lamp. Ships far out at sea watched for its steady beam and knew that the rocks were near. One stormy night the wind howled so loudly that he could not hear the waves, but he kept the flame burning until morning came and the fishing boats returned safely to the harbour.";

test("classic ciphers round-trip", () => {
  assert.equal(caesar("Hello, World!", 3), "Khoor, Zruog!");
  assert.equal(caesar("Khoor", -3), "Hello");
  assert.equal(caesar("abc", 29), "def");
  assert.equal(atbash("Hello"), "Svool");
  assert.equal(atbash(atbash("Round Trip")), "Round Trip");
  assert.equal(vigenere("ATTACKATDAWN", "LEMON"), "LXFOPVEFRNHR");
  assert.equal(vigenere("LXFOPVEFRNHR", "lemon", true), "ATTACKATDAWN");
  assert.equal(vigenere("Attack at dawn!", "LEMON"), "Lxfopv ef rnhr!");
  assert.equal(affine("AFFINE CIPHER", 5, 8), "IHHWVC SWFRCP");
  assert.equal(affine("IHHWVC SWFRCP", 5, 8, true), "AFFINE CIPHER");
  assert.throws(() => affine("x", 2, 1));
  assert.equal(railFence("WEAREDISCOVEREDFLEEATONCE", 3), "WECRLTEERDSOEEFEAOCAIVDEN");
  assert.equal(railFence("WECRLTEERDSOEEFEAOCAIVDEN", 3, true), "WEAREDISCOVEREDFLEEATONCE");
});

test("frequency analysis and cracking", () => {
  assert.equal(letterCounts("Aab!")[0], 2);
  assert.ok(chiSquared(letterCounts(PLAIN)) < chiSquared(letterCounts(caesar(PLAIN, 7))));
  assert.ok(indexOfCoincidence(PLAIN) > 0.058);
  assert.equal(crackCaesar(caesar(PLAIN, 11))[0].shift, 11);
  assert.equal(crackCaesar(caesar(PLAIN, 11))[0].text, PLAIN);
  const af = crackAffine(affine(PLAIN, 7, 3));
  assert.deepEqual([af[0].a, af[0].b], [7, 3]);
  const v = crackVigenere(vigenere(PLAIN, "LEMON"));
  assert.equal(v[0].key, "lemon");
  assert.equal(v[0].text, PLAIN);
  assert.equal(crackVigenere(vigenere(PLAIN, "harbor"))[0].key, "harbor");
  assert.throws(() => crackVigenere("short"));
});

test("Soundex", () => {
  for (const [n, c] of [["Robert", "R163"], ["Rupert", "R163"], ["Rubin", "R150"], ["Ashcraft", "A261"], ["Ashcroft", "A261"], ["Tymczak", "T522"], ["Pfister", "P236"], ["Honeyman", "H555"], ["Lee", "L000"]]) assert.equal(soundex(n), c, n);
  assert.equal(soundex(""), "");
});

test("Metaphone", () => {
  for (const [w, c] of [["Smith", "SM0"], ["Phone", "FN"], ["Knife", "NF"], ["Wright", "RT"], ["Thumb", "0M"], ["Xavier", "SFR"], ["Church", "XRX"], ["Science", "SNS"], ["Judge", "JJ"], ["Nation", "NXN"], ["White", "WT"], ["Gnome", "NM"]]) assert.equal(metaphone(w), c, w);
});

test("language games", () => {
  for (const [w, p] of [["pig", "igpay"], ["latin", "atinlay"], ["banana", "ananabay"], ["smile", "ilesmay"], ["eat", "eatway"], ["quiet", "ietquay"], ["rhythm", "ythmrhay"], ["string", "ingstray"]]) assert.equal(pigLatinWord(w), p, w);
  assert.equal(pigLatin("Hello, world!"), "Ellohay, orldway!");
  assert.equal(pigLatin("eat", "yay"), "eatyay");
  assert.equal(fromPigLatin("Ellohay, iendsfray!"), "Hello, friends!");
  assert.equal(fromPigLatin("ietquay ingstray ythmrhay"), "quiet string rhythm");
  assert.equal(ubbiDubbi("hello"), "hubellubo");
  assert.equal(ubbiDubbi("speak"), "spubeak");
  assert.equal(opish("cat"), "copatop");
  assert.equal(reverseWords("Hello world"), "Olleh dlrow");
});

test("palindromes", () => {
  assert.equal(isPalindrome("A man, a plan, a canal: Panama!"), true);
  assert.equal(isPalindrome("Ésope reste ici et se repose"), true);
  assert.equal(isPalindrome("hello"), false);
  assert.equal(isPalindrome("!!"), false);
  assert.equal(longestPalindrome("I saw a racecar today"), " racecar ");
  assert.equal(longestPalindrome("abacdfgdcaba"), "aba");
  const r = reverseAdd(89);
  assert.equal(r.steps.length, 24);
  assert.equal(r.result, 8813200023188n);
  assert.equal(reverseAdd(57).result, 363n);
  assert.equal(reverseAdd(196, 50).done, false);
});

test("anagrams, word finder and Scrabble", () => {
  assert.equal(signature("Listen!"), "eilnst");
  assert.deepEqual(anagrams("listen", WORDS).sort(), ["enlist", "inlets", "silent", "tinsel"]);
  assert.deepEqual(anagrams("stop", WORDS).sort(), ["opts", "post", "pots", "spot", "tops"]);
  const made = wordsFrom("tca", WORDS);
  assert.ok(made.includes("cat") && made.includes("act") && made.includes("at"));
  assert.ok(!made.includes("cart"));
  assert.ok(wordsFrom("ca?", WORDS, { min: 3 }).includes("car"));
  assert.deepEqual(patternMatch("c?t", ["cat", "cot", "cut", "coat", "act"]), ["cat", "cot", "cut"]);
  assert.deepEqual(patternMatch("s*ing", ["sing", "string", "spring", "swim"]), ["sing", "string", "spring"]);
  assert.equal(scrabbleScore("quiz"), 22);
  assert.equal(scrabbleScore("Hello"), 8);
  assert.ok(WORDS.length > 1800);
  assert.equal(new Set(WORDS).size, WORDS.length);
});

test("rhymes", () => {
  assert.equal(rhymeKey("cat"), "at");
  assert.equal(rhymeKey("light"), rhymeKey("bite"));
  assert.equal(rhymeKey("day"), rhymeKey("weigh"));
  assert.equal(rhymeKey("moon"), rhymeKey("tune"));
  assert.equal(rhymeKey("tree"), rhymeKey("sea"));
  assert.equal(rhymeKey("sky"), rhymeKey("pie"));
  assert.equal(sound("happy").slice(-1), "E");
  const r = rhymes("cat", WORDS);
  for (const w of ["hat", "bat", "mat", "rat", "flat"]) assert.ok(r.perfect.includes(w), w);
  assert.ok(!r.perfect.includes("cat"));
  const n = rhymes("night", WORDS).perfect;
  for (const w of ["light", "bright", "kite", "white"]) assert.ok(n.includes(w), w);
  assert.ok(rhymes("make", WORDS).near.includes("back"));
});

test("haiku syllables", () => {
  assert.equal(lineSyllables("An old silent pond"), 5);
  const h = haikuCheck("An old silent pond\nA frog jumps into the pond\nSplash! Silence again");
  assert.deepEqual(h.counts, [5, 7, 5]);
  assert.equal(h.ok, true);
  assert.equal(haikuCheck("one line").ok, false);
});
