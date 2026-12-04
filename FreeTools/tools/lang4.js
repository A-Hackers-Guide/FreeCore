// FreeTools round 4 (lang4): word tools: cipher workbench with frequency
// analysis & cracking, anagrams, rhymes, palindromes, language games
// (Pig Latin…), Soundex/Metaphone, word finder & crossword helper, haiku checker.
// Logic lives in lib/lang4.js; the built-in word list in lib/wordlist4.js.
import { h, toast, debounce, confirmDialog } from "../../core/core.js";
import * as W from "../lib/lang4.js";
import { WORDS } from "../lib/wordlist4.js";
import { btn, field, input, num, textarea, seg, toggle, kv, kvList, fmtN, copyBtn, shareRow, card, emptyNote, errorBox, select, range, table } from "../ui.js";

const fromInput = (ctx, key, def = "") => (ctx.input && ctx.input.text != null ? ctx.input.text : ctx.pref(key, def));
const keep = (ctx, key, v) => ctx.setPref(key, v.length < 50000 ? v : "");

// The built-in list plus the user's own words (kept on this device).
async function wordList(ctx) {
  const own = await ctx.saved.get("ownwords", []);
  return { list: [...new Set([...WORDS, ...own])].sort(), own };
}
function ownWordsCard(ctx, own, onChange) {
  const ta = textarea({ rows: 4, value: own.join("\n"), placeholder: "Add your own words, one per line or separated by spaces", "aria-label": "Your words" });
  return h("details.card.tcard", h("summary", `Your own words (${own.length}) · built-in list has ${fmtN(WORDS.length)}`),
    ta, h("div.row.wrap", btn("check", "Save my words", async () => {
      const list = [...new Set(ta.value.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 1))].sort();
      await ctx.saved.set("ownwords", list); toast(`${list.length} words saved on this device`); onChange && onChange();
    }, "ghost sm")), h("p.small.muted", "Used by the anagram, rhyme and word finder tools. The built-in list has common everyday words, not every word in the dictionary."));
}
const wordChips = (list, max = 300) => (list.length ? h("div.r4-words", list.slice(0, max).map((w) => h("span.chip", w)), list.length > max ? h("span.muted.small", `+${list.length - max} more`) : null) : emptyNote("None found."));

/* ================================================================ ciphers */
export function ciphers(ctx) {
  let algo = ctx.pref("algo", "caesar"), dir = ctx.pref("dir", "enc");
  // Messages and keys may be secret: neither is kept in localStorage (older versions did, so wipe them).
  ctx.forgetPref?.("text"); ctx.forgetPref?.("key");
  const ta = textarea({ rows: 6, value: ctx.input?.text ?? "Meet me by the old oak tree at noon.", "aria-label": "Text" });
  const shift = num({ value: ctx.pref("shift", "3"), "aria-label": "Shift", inputmode: "numeric" });
  const key = input({ value: "LEMON", "aria-label": "Key" });
  const aIn = select(W.AFFINE_A.map((x) => [x, String(x)]), ctx.pref("a", 5), () => run(), { "aria-label": "a" }), bIn = num({ value: ctx.pref("b", "8"), "aria-label": "b" });
  const rails = num({ value: ctx.pref("rails", "3"), "aria-label": "Rails" });
  const opts = h("div.row.wrap"), err = errorBox();
  const out = h("pre.r4-out", { "aria-live": "polite" });
  const freq = h("div");
  const crack = h("div.stack");
  const renderOpts = () => opts.replaceChildren(...({ caesar: [field("Shift", shift)], vigenere: [field("Key", key)], affine: [field("a", aIn), field("b", bIn)], rail: [field("Rails", rails)], atbash: [h("span.small.muted", "Atbash has no key: A↔Z, B↔Y…")] })[algo]);
  const transform = () => {
    const t = ta.value, d = dir === "dec";
    switch (algo) {
      case "caesar": return W.caesar(t, (d ? -1 : 1) * (parseInt(shift.value, 10) || 0));
      case "vigenere": return W.vigenere(t, key.value, d);
      case "affine": return W.affine(t, Number(aIn.value), parseInt(bIn.value, 10) || 0, d);
      case "rail": return W.railFence(t, parseInt(rails.value, 10) || 2, d);
      case "atbash": return W.atbash(t);
    }
  };
  const run = () => {
    for (const [k, el] of [["shift", shift], ["a", aIn], ["b", bIn], ["rails", rails]]) ctx.setPref(k, el.value);
    try { out.textContent = transform(); err.show(""); } catch (e) { err.show(e.message); out.textContent = ""; }
    const c = W.letterCounts(ta.value), n = c.reduce((x, y) => x + y, 0);
    freq.replaceChildren(n ? h("div.r4-freq", c.map((x, i) => h("div.r4-fcol", { title: `${String.fromCharCode(65 + i)}: ${x} (${fmtN((x / n) * 100, { max: 1 })}%; English ${W.EN_FREQ[i]}%)` },
      h("div.r4-fbars", h("span.r4-fen", { style: { height: W.EN_FREQ[i] * 6 + "%" } }), h("span.r4-fme", { style: { height: (x / n) * 600 + "%" } })), h("small", String.fromCharCode(65 + i))))) : emptyNote("No letters yet."),
      n ? h("p.small.muted", `${n} letters · index of coincidence ${fmtN(W.indexOfCoincidence(ta.value), { max: 4 })} (English ≈ 0.066, random ≈ 0.038). Bars: this text vs English (faint).`) : null);
  };
  const doCrack = () => {
    const t = ta.value.slice(0, 20000); // plenty for statistics, and keeps 312 affine trials quick
    try {
      if (algo === "vigenere") {
        const r = W.crackVigenere(t);
        crack.replaceChildren(...r.slice(0, 3).map((x, i) => card(h("div.row.wrap", h("strong", `Key: ${x.key.toUpperCase()}`), h("span.muted.small", `length ${x.len}`), i === 0 ? h("span.badge", "Best guess") : null, btn("check", "Use this key", () => { key.value = x.key.toUpperCase(); dir = "dec"; dirSeg.value = "dec"; run(); }, "ghost sm")), h("div.r4-out.small", x.text.slice(0, 400)))));
      } else if (algo === "affine") {
        const r = W.crackAffine(t).slice(0, 3);
        crack.replaceChildren(...r.map((x, i) => card(h("div.row.wrap", h("strong", `a = ${x.a}, b = ${x.b}`), i === 0 ? h("span.badge", "Best guess") : null, btn("check", "Use", () => { aIn.value = String(x.a); bIn.value = String(x.b); dir = "dec"; dirSeg.value = "dec"; run(); }, "ghost sm")), h("div.r4-out.small", x.text.slice(0, 300)))));
      } else {
        const r = W.crackCaesar(t);
        crack.replaceChildren(table([["Shift", "Result", ""], ...r.slice(0, 8).map((x, i) => [String(x.shift), h("span" + (i === 0 ? ".r4-best" : ""), x.text.slice(0, 80)), btn("check", "Use", () => { algo = "caesar"; algoSeg.value = "caesar"; renderOpts(); shift.value = String(x.shift); dir = "dec"; dirSeg.value = "dec"; run(); }, "ghost sm")])]));
      }
    } catch (e) { crack.replaceChildren(h("div.err", e.message)); }
  };
  const algoSeg = seg([["caesar", "Caesar / ROT"], ["vigenere", "Vigenère"], ["atbash", "Atbash"], ["affine", "Affine"], ["rail", "Rail fence"]], algo, (v) => { algo = v; ctx.setPref("algo", v); renderOpts(); run(); crack.replaceChildren(); }, "Cipher");
  const dirSeg = seg([["enc", "Encrypt"], ["dec", "Decrypt"]], dir, (v) => { dir = v; ctx.setPref("dir", v); run(); }, "Direction");
  renderOpts();
  for (const el of [ta, shift, key, bIn, rails]) el.addEventListener("input", debounce(run, 100));
  run();
  return h("div.stack", algoSeg, ta, h("div.row.wrap", dirSeg, opts), err, out, h("div.row.wrap", copyBtn(() => out.textContent, "Copy result", "primary"), btn("sort", "Swap: result → text", () => { ta.value = out.textContent; run(); }, "ghost sm")),
    card(h("h3", "Letter frequencies"), freq),
    card(h("h3", "Crack it"), h("p.small.muted", algo === "vigenere" ? "Guesses the key length from letter statistics, then each key letter. Needs a few sentences of English." : algo === "affine" ? "Tries all 312 keys and ranks the most English-looking." : "Tries every shift and ranks the most English-looking (chi-squared test)."),
      algo === "rail" || algo === "atbash" ? h("p.small.muted", "Atbash has no key, and rail fence is easiest to try by hand with a few rail counts.") : btn("search", "Crack the text above", doCrack, "primary"), crack),
    h("p.small.muted", "These are historical ciphers for puzzles and teaching. They are not secure: use real encryption for secrets."));
}

/* ================================================================ anagrams */
export async function anagram(ctx) {
  let { list, own } = await wordList(ctx);
  const w = input({ value: fromInput(ctx, "w", "listen"), "aria-label": "Word or phrase" });
  const out = h("div.stack");
  let copyList = "";
  const run = () => {
    ctx.setPref("w", w.value);
    const s = W.signature(w.value);
    if (!s) { out.replaceChildren(emptyNote("Type a word.")); return; }
    const exact = W.anagrams(w.value, list), sub = W.wordsFrom(s, list, { min: 3 }).filter((x) => x.length < s.length).sort((a, b) => b.length - a.length || (a < b ? -1 : 1));
    // two-word anagrams for phrases
    const pairs = [];
    if (s.length >= 6 && s.length <= 14) {
      const cand = W.wordsFrom(s, list, { min: 2 });
      const set = new Map(cand.map((x) => [W.signature(x), x]));
      for (const a of cand) { const rest = [...s]; let ok = true; for (const c of a) { const k = rest.indexOf(c); if (k < 0) { ok = false; break; } rest.splice(k, 1); } if (!ok || !rest.length) continue; const b = set.get(rest.join("")); if (b && a <= b) pairs.push(`${a} ${b}`); if (pairs.length > 60) break; }
    }
    copyList = [...exact, ...pairs, ...sub].join("\n");
    out.replaceChildren(card(h("h3", `Anagrams (${exact.length})`), wordChips(exact)), pairs.length ? card(h("h3", "Two-word anagrams"), wordChips(pairs)) : null,
      card(h("h3", `Shorter words from these letters (${sub.length})`), wordChips(sub, 200)),
      h("div.row.wrap", btn("history", "Shuffle letters", () => { const a = [...w.value.replace(/\s/g, "")]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } toast(a.join("").toUpperCase(), { ms: 3000 }); }, "ghost sm")));
  };
  w.addEventListener("input", debounce(run, 150));
  run();
  return h("div.stack", field("Word or phrase", w), out, h("div.row.wrap", copyBtn(() => copyList, "Copy all words")), ownWordsCard(ctx, own, async () => { ({ list, own } = await wordList(ctx)); run(); }));
}

/* ================================================================== rhymes */
export async function rhyme(ctx) {
  let { list, own } = await wordList(ctx);
  const w = input({ value: ctx.pref("w", "night"), "aria-label": "Word" });
  const out = h("div.stack");
  let copyList = "";
  const run = () => {
    ctx.setPref("w", w.value);
    const word = w.value.trim().toLowerCase();
    if (!/[a-z]/.test(word)) { out.replaceChildren(emptyNote("Type a word.")); return; }
    const r = W.rhymes(word, list), by = new Map();
    copyList = [...r.perfect, ...r.near].join("\n");
    for (const x of r.perfect) { const n = x.match(/[aeiouy]+/g)?.length || 1; if (!by.has(n)) by.set(n, []); by.get(n).push(x); }
    out.replaceChildren(card(h("h3", `Rhymes (${r.perfect.length})`), r.perfect.length ? h("div.stack", [...by].sort((a, b) => a[0] - b[0]).map(([n, l]) => h("div", h("div.small.muted", n === 1 ? "Short" : `Longer (${n} vowel groups)`), wordChips(l)))) : emptyNote("No exact rhymes in the word list.")),
      card(h("h3", `Near rhymes (${r.near.length})`), wordChips(r.near, 120)),
      h("p.small.muted", `Matched on the ending sound “${W.rhymeKey(word)}”, guessed from the spelling. English spelling is irregular, so some matches will be off (e.g. “though” and “tough”).`));
  };
  w.addEventListener("input", debounce(run, 150));
  run();
  return h("div.stack", field("Word", w), out, h("div.row.wrap", copyBtn(() => copyList, "Copy rhymes")), ownWordsCard(ctx, own, async () => { ({ list, own } = await wordList(ctx)); run(); }));
}

/* ============================================================== palindromes */
export function palindrome(ctx) {
  const t = input({ value: fromInput(ctx, "t", "A man, a plan, a canal: Panama!"), "aria-label": "Text" });
  const n = num({ value: ctx.pref("n", "89"), "aria-label": "Starting number", inputmode: "numeric" });
  const out = h("div.stack"), out2 = h("div.stack");
  const run = () => {
    ctx.setPref("t", t.value);
    const yes = W.isPalindrome(t.value), longest = W.longestPalindrome(t.value);
    out.replaceChildren(h("div.r4-verdict" + (yes ? ".ok" : ".no"), yes ? "Yes, it's a palindrome" : "Not a palindrome"),
      kvList([kv("Reversed", [...t.value].reverse().join("")), kv("Longest palindrome inside", longest.trim() || "—"), kv("Checked as", t.value.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]/gu, ""))]),
      h("p.small.muted", "Spaces, punctuation, accents and capitals are ignored."));
  };
  const run2 = () => {
    ctx.setPref("n", n.value);
    if (!/^\d{1,30}$/.test(n.value.trim())) { out2.replaceChildren(emptyNote("Type a whole number.")); return; }
    const r = W.reverseAdd(n.value.trim(), 300);
    out2.replaceChildren(kv(r.done ? `Palindrome after ${r.steps.length} step${r.steps.length === 1 ? "" : "s"}` : `No palindrome in ${r.steps.length} steps`, r.result.toString(), { big: true, mono: true }),
      h("ol.r4-steps.mono.small", r.steps.slice(0, 40).map(([a, b, c]) => h("li", `${a} + ${b} = ${c}`))),
      !r.done && n.value.trim() === "196" ? h("p.small.muted", "196 is the famous candidate “Lychrel number”: nobody has ever found a palindrome for it.") : null);
  };
  t.addEventListener("input", debounce(run, 100)); n.addEventListener("input", debounce(run2, 200));
  run(); run2();
  return h("div.stack", field("Word, phrase or number", t), out, card(h("h3", "Reverse and add"), h("p.small.muted", "Add a number to its reverse until you get a palindrome: 57 + 75 = 132, 132 + 231 = 363."), field("Start from", n), out2));
}

/* =========================================================== language games */
export function langgames(ctx) {
  let game = ctx.pref("game", "pig"), dir = "to";
  const ta = textarea({ rows: 5, value: fromInput(ctx, "text", "Hello, can you understand this secret message?"), "aria-label": "Text" });
  const out = h("pre.r4-out");
  const run = () => {
    keep(ctx, "text", ta.value);
    const t = ta.value;
    out.textContent = game === "pig" ? (dir === "to" ? W.pigLatin(t) : W.fromPigLatin(t)) : game === "pigyay" ? W.pigLatin(t, "yay") : game === "ubbi" ? W.ubbiDubbi(t) : game === "op" ? W.opish(t) : W.reverseWords(t);
  };
  const dirSeg = seg([["to", "Translate"], ["from", "Decode Pig Latin"]], dir, (v) => { dir = v; run(); }, "Direction");
  ta.addEventListener("input", debounce(run, 80));
  run();
  return h("div.stack", seg([["pig", "Pig Latin"], ["pigyay", "Pig Latin (-yay)"], ["ubbi", "Ubbi Dubbi"], ["op", "Op"], ["rev", "Backwards words"]], game, (v) => { game = v; ctx.setPref("game", v); dirSeg.hidden = v !== "pig"; run(); }, "Game"),
    dirSeg, ta, out, shareRow(() => out.textContent),
    card(h("h3", "How they work"), h("ul.small", h("li", h("strong", "Pig Latin: "), "move the first consonant sound to the end and add “ay” (string → ingstray); words starting with a vowel add “way”."),
      h("li", h("strong", "Ubbi Dubbi: "), "say “ub” before every vowel sound (hello → hubellubo)."), h("li", h("strong", "Op: "), "add “op” after every consonant (cat → copatop)."),
      h("li", h("strong", "Decoding Pig Latin "), "has to guess where the word started, so a few words may come back wrong."))));
}

/* ================================================================ phonetic */
export function phonetic(ctx) {
  const ta = textarea({ rows: 6, value: fromInput(ctx, "names", "Robert\nRupert\nSmith\nSmyth\nSchmidt\nCatherine\nKathryn\nPhilip\nFilip"), "aria-label": "Names, one per line" });
  const q = input({ value: ctx.pref("q", "Smith"), "aria-label": "Find names that sound like" });
  const out = h("div.stack");
  const run = () => {
    keep(ctx, "names", ta.value); ctx.setPref("q", q.value);
    const names = ta.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const qs = W.soundex(q.value), qm = W.metaphone(q.value);
    const rows = names.slice(0, 2000).map((n) => { const s = W.soundex(n), m = W.metaphone(n); return [n, h("span.mono" + (q.value && s === qs ? ".r4-best" : ""), s), h("span.mono" + (q.value && m === qm ? ".r4-best" : ""), m)]; });
    const groups = new Map();
    for (const n of names) { const k = W.metaphone(n); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(n); }
    out.replaceChildren(q.value ? kvList([kv(`Soundex of “${q.value}”`, qs, { mono: true }), kv("Metaphone", qm, { mono: true }), kv("Sounds alike (either code)", names.filter((n) => W.soundex(n) === qs || W.metaphone(n) === qm).join(", ") || "none")]) : null,
      table([["Name", "Soundex", "Metaphone"], ...rows]),
      card(h("h3", "Groups by Metaphone"), h("ul.small", [...groups].filter(([, l]) => l.length > 1).map(([k, l]) => h("li", h("span.mono", k), ": ", l.join(", "))))));
  };
  for (const el of [ta, q]) el.addEventListener("input", debounce(run, 150));
  run();
  const codes = () => ta.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).map((n) => `${n}\t${W.soundex(n)}\t${W.metaphone(n)}`).join("\n");
  return h("div.stack", field("Find names that sound like", q), field("Names (one per line)", ta), out, h("div.row.wrap", copyBtn(() => "Name\tSoundex\tMetaphone\n" + codes(), "Copy codes")), h("p.small.muted", "Soundex (1918) keeps the first letter and codes the consonants; Metaphone (1990) knows more English spelling rules. Both are built for English names."));
}

/* ============================================================== word finder */
export async function wordfinder(ctx) {
  let { list, own } = await wordList(ctx);
  let mode = ctx.pref("mode", "letters");
  const letters = input({ value: ctx.pref("letters", "retains?"), "aria-label": "Your letters", class: "mono" });
  const pat = input({ value: ctx.pref("pat", "c?t*"), "aria-label": "Pattern", class: "mono" });
  const minL = num({ value: ctx.pref("min", "3"), "aria-label": "Minimum length", inputmode: "numeric" });
  const out = h("div.stack");
  let copyList = "";
  const run = () => {
    ctx.setPref("letters", letters.value); ctx.setPref("pat", pat.value); ctx.setPref("min", minL.value);
    let found;
    if (mode === "letters") found = W.wordsFrom(letters.value, list, { min: Math.max(2, parseInt(minL.value, 10) || 2) });
    else found = W.patternMatch(pat.value, list);
    found = found.map((w) => [w, W.tileScore(w)]).sort((a, b) => b[0].length - a[0].length || b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    copyList = found.map(([w]) => w).join("\n");
    const byLen = new Map();
    for (const [w, s] of found) { if (!byLen.has(w.length)) byLen.set(w.length, []); byLen.get(w.length).push(h("span.chip", w, h("sub.muted", String(s)))); }
    out.replaceChildren(h("div.small.muted", `${found.length} word${found.length === 1 ? "" : "s"} · small numbers are classic tile scores`),
      ...[...byLen].map(([n, chips]) => card(h("h3", `${n} letters`), h("div.r4-words", chips.slice(0, 300)))));
  };
  const area = h("div");
  const render = () => area.replaceChildren(mode === "letters" ? h("div.grid2", field("Your letters (? = blank tile)", letters), field("Shortest word", minL)) : field("Pattern: ? = one letter, * = any letters", pat));
  render();
  for (const el of [letters, pat, minL]) el.addEventListener("input", debounce(run, 150));
  run();
  return h("div.stack", seg([["letters", "Words from letters"], ["pattern", "Crossword pattern"]], mode, (v) => { mode = v; ctx.setPref("mode", v); render(); run(); }, "Mode"), area, out,
    h("div.row.wrap", copyBtn(() => copyList, "Copy words")),
    ownWordsCard(ctx, own, async () => { ({ list, own } = await wordList(ctx)); run(); }));
}

/* ==================================================================== haiku */
export function haiku(ctx) {
  let form = ctx.pref("form", "haiku");
  const FORMS = { haiku: [5, 7, 5], tanka: [5, 7, 5, 7, 7], cinquain: [2, 4, 6, 8, 2] };
  const ta = textarea({ rows: 6, value: fromInput(ctx, "text", "An old silent pond\nA frog jumps into the pond\nSplash! Silence again"), "aria-label": "Poem" });
  const out = h("div.stack");
  const run = () => {
    keep(ctx, "text", ta.value);
    const pat = FORMS[form], r = W.haikuCheck(ta.value, pat);
    out.replaceChildren(h("div.r4-verdict" + (r.ok ? ".ok" : ".no"), r.ok ? `That's a ${form}!` : `Aim for ${pat.join("-")}`),
      h("div.stack", r.lines.map((l, i) => h("div.r4-hline", h("span.r4-hcount" + (r.counts[i] === pat[i] ? ".ok" : ".no"), `${r.counts[i]}${pat[i] ? "/" + pat[i] : ""}`), h("span", l)))),
      r.lines.length !== pat.length ? h("p.small.muted", `${r.lines.length} line${r.lines.length === 1 ? "" : "s"}; a ${form} has ${pat.length}.`) : null,
      h("p.small.muted", "Syllables are counted by rules, so unusual words can be off by one. Trust your ear."));
  };
  ta.addEventListener("input", debounce(run, 100));
  run();
  return h("div.stack", seg([["haiku", "Haiku 5-7-5"], ["tanka", "Tanka 5-7-5-7-7"], ["cinquain", "Cinquain 2-4-6-8-2"]], form, (v) => { form = v; ctx.setPref("form", v); run(); }, "Form"), ta, out, shareRow(() => ta.value));
}
