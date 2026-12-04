// FreeArithmetic simulation: Typing trainer (live WPM and accuracy, on-screen keyboard with fingers).
// Pure at import time (no DOM) so node tests can import `model`. See engine/contract.js section 8.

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
// Multiple choice helper: correct appears exactly once (wrongs de-duplicated against it).
function mc(r, q, correct, wrongs, hints, steps, data, extra = {}) {
  const seen = new Set([String(correct)]);
  const opts = [String(correct)];
  for (const w of wrongs) { const s = String(w); if (!seen.has(s) && opts.length < 4) { seen.add(s); opts.push(s); } }
  r.shuffle(opts);
  return { q, a: { kind: "choice", index: opts.indexOf(String(correct)) }, choices: opts, hints, steps, data, keypad: "choice", ...extra };
}

/* ---------- model (pure) ---------- */
const FINGERS = ["Left pinky", "Left ring", "Left middle", "Left index", "Right index", "Right middle", "Right ring", "Right pinky", "Thumb"];
const FINGER_COL = ["#ec4899", "#8b5cf6", "#3b82f6", "#10b981", "#22c55e", "#f59e0b", "#f97316", "#ef4444", "#64748b"];
const ROWS = ["1234567890-", "qwertyuiop", "asdfghjkl;'", "zxcvbnm,./"];
// finger index for each key (standard touch-typing zones)
const FMAP = {};
const zone = (keys, f) => { for (const k of keys) FMAP[k] = f; };
zone("1qaz`", 0); zone("2wsx", 1); zone("3edc", 2); zone("4rfv5tgb", 3); zone("6yhn7ujm", 4); zone("8ik,", 5); zone("9ol.", 6); zone("0p;/-'[]=", 7); zone(" ", 8);
const SHIFTED = { "!": "1", "?": "/", ":": ";", '"': "'", "(": "9", ")": "0", "@": "2", "#": "3", "%": "5", "&": "7", "*": "8", "_": "-", "+": "=", "<": ",", ">": "." };

// Progressive levels with original drills. pass = what a finished run needs to unlock the next level.
// timed = seconds allowed (the run ends when time is up; speed is counted from the correct characters typed).
const LEVELS = [
  { id: "home", name: "Home row", keys: "a s d f g h j k l ;", pass: { acc: 95, wpm: 10 },
    phrases: ["a sad lad asks dad", "all fall sad", "a lass has a flask", "dads add salads", "ask a lad; ask a lass", "glad flags fall", "half a glass", "a gala hall"] },
  { id: "top", name: "Top row", keys: "q w e r t y u i o p", pass: { acc: 95, wpm: 12 },
    phrases: ["we tried our pottery", "your quiet tower", "a pretty kite flew", "write it out", "the poet typed upward", "quiet otters swirl", "type a few true words", "trees sway at the port"] },
  { id: "bottom", name: "Bottom row", keys: "z x c v b n m , . /", pass: { acc: 95, wpm: 12 },
    phrases: ["zany cabin vans", "move the box back", "a calm bison naps", "mix a dozen buns", "zebras can vex mice", "visit by cab", "seven brave women", "a cozy cabin, a warm oven."] },
  { id: "numbers", name: "Numbers", keys: "1 2 3 4 5 6 7 8 9 0", pass: { acc: 95, wpm: 12 },
    phrases: ["add 12 and 34", "room 56 has 78 desks", "plant 30 trees in 4 rows", "page 215 of 480", "run 7 laps then 6 more", "bus 19 or bus 20", "1 2 3 4 5 6 7 8 9 10", "we packed 64 jars in 8 boxes"] },
  { id: "caps", name: "Capitals (Shift)", keys: "Shift + letters", pass: { acc: 95, wpm: 14 },
    phrases: ["Ada and Ben fly to Oslo", "Kim met Lee in June", "Nora visits Utah in May", "Our dog Max likes Tom", "Zane Fox rides a Vespa", "I read Kai a story", "The Nile and the Amazon", "Quinn and Yara won"] },
  { id: "punct", name: "Punctuation", keys: ". , ; : ' \" ? ! ( ) -", pass: { acc: 95, wpm: 14 },
    phrases: ["Wait, is it ready?", "Yes! We did it.", "Bring pens, tape and glue.", "It's Sam's turn; go now.", "\"Hello,\" said Jo.", "(Quiet, please.)", "A well-made plan works.", "Note: lunch is at noon!"] },
  { id: "common", name: "Common words", keys: "everyday words", pass: { acc: 95, wpm: 18 },
    phrases: ["the and you that was for are with", "have from one word but what some can", "were all there when use your how said", "which their time will way about many", "would like these her long make thing", "look more day could people go come"] },
  { id: "words", name: "Sentences", keys: "full sentences", pass: { acc: 95, wpm: 20 },
    phrases: ["The cat naps in a warm sunny spot.", "Pack a snack and a map for the hike.", "My robot can sort blue and red blocks.", "We planted beans along the fence.", "A small owl hooted from the old barn.", "Rain tapped softly on the tin roof."] },
  { id: "para", name: "Timed paragraphs", keys: "60-second test", timed: 60, pass: { acc: 95, wpm: 25 },
    phrases: [
      "Our class built a tiny weather station on the school roof. Every morning two students read the thermometer, check the rain gauge and write the numbers in a shared notebook. After a month we drew graphs and found that the windiest days were also the coldest.",
      "The library opens at nine, but the line starts earlier on Saturdays. People come for books, for the warm reading room and for the chess table by the window. The librarian says the most borrowed book this year was a guide to growing vegetables in small pots.",
      "Mira wanted to learn the guitar, so she practised for ten minutes each evening. At first her fingers hurt and the chords buzzed. After three weeks she could switch between four chords without looking, and by the end of the term she played a song for her family.",
      "A good bicycle check takes only a minute. Squeeze both brakes, spin each wheel to see that it runs straight, and press the tyres to feel if they need air. Look at the chain too: a dry, rusty chain makes pedalling harder and wears out the gears faster.",
    ] },
];
const STORAGE_KEY = "freearithmetic.typing-trainer.v1";
const levelIndex = (lv) => (typeof lv === "number" ? lv : LEVELS.findIndex((L) => L.id === lv));

export const model = {
  FINGERS, ROWS, LEVELS, STORAGE_KEY,
  // words per minute: one "word" = 5 characters (spaces count)
  wpm(chars, ms) { return ms > 0 ? (chars / 5) / (ms / 60000) : 0; },
  // net WPM subtracts uncorrected errors per minute
  netWpm(chars, errors, ms) { return ms > 0 ? Math.max(0, ((chars / 5) - errors) / (ms / 60000)) : 0; },
  // accuracy %: share of keystrokes that were right
  accuracy(correctKeys, totalKeys) { return totalKeys > 0 ? (100 * correctKeys) / totalKeys : 100; },
  fingerIndex(ch) {
    if (ch == null) return -1;
    const c = String(ch);
    const k = SHIFTED[c] || c.toLowerCase();
    return k in FMAP ? FMAP[k] : -1;
  },
  fingerFor(ch) { const i = model.fingerIndex(ch); return i < 0 ? "" : FINGERS[i]; },
  needsShift: (ch) => /[A-Z]/.test(ch) || ch in SHIFTED,
  // The physical key for a character (capitals and shifted symbols map to their base key).
  baseKey: (ch) => (ch == null ? "" : SHIFTED[ch] || String(ch).toLowerCase()),
  // Compare typed text with target: how far the learner has got and how many positions are wrong now.
  compare(target, typed) {
    let correct = 0, wrong = 0;
    for (let i = 0; i < typed.length && i < target.length; i++) (typed[i] === target[i] ? correct++ : wrong++);
    return { correct, wrong, next: Math.min(typed.length, target.length), done: typed === target };
  },
  // ---- levels and unlocking ----
  levelIndex,
  // Does a finished run pass the level? Needs BOTH the accuracy and the speed target.
  passes(level, wpm, acc) { const L = LEVELS[levelIndex(level)]; return !!L && acc >= L.pass.acc && wpm >= L.pass.wpm; },
  // Indices of levels that are open: the first one, plus every level whose previous level was passed.
  unlocked(passedIds) { const set = new Set(passedIds || []); return LEVELS.map((L, i) => i).filter((i) => i === 0 || set.has(LEVELS[i - 1].id)); },
  // ---- per-key error heat-map ----
  // stats = { tries: { key: n }, errs: { key: n } }, keyed by the base key the learner should have pressed.
  recordKey(stats, expected, typed) {
    const k = model.baseKey(expected), n = { tries: { ...stats.tries }, errs: { ...stats.errs } };
    n.tries[k] = (n.tries[k] || 0) + 1;
    if (typed !== expected) n.errs[k] = (n.errs[k] || 0) + 1;
    return n;
  },
  errorRate(stats, key) { const t = stats.tries[key] || 0; return t ? (stats.errs[key] || 0) / t : 0; },
  // Keys with the highest error rate (ties: more errors first), ignoring keys tried fewer than minTries times.
  weakestKeys(stats, n = 3, minTries = 3) {
    return Object.keys(stats.tries).filter((k) => stats.tries[k] >= minTries && (stats.errs[k] || 0) > 0)
      .sort((a, b) => model.errorRate(stats, b) - model.errorRate(stats, a) || (stats.errs[b] || 0) - (stats.errs[a] || 0) || (a < b ? -1 : 1)).slice(0, n);
  },
  // ---- saved progress (any object with getItem/setItem, e.g. localStorage; failures are ignored) ----
  loadProgress(storage) {
    try {
      const raw = storage && storage.getItem(STORAGE_KEY);
      const d = raw ? JSON.parse(raw) : null;
      const ids = new Set(LEVELS.map((L) => L.id));
      return { passed: d && Array.isArray(d.passed) ? d.passed.filter((x) => ids.has(x)) : [],
        heat: d && d.heat && typeof d.heat === "object" ? { tries: { ...(d.heat.tries || {}) }, errs: { ...(d.heat.errs || {}) } } : { tries: {}, errs: {} } };
    } catch (e) { return { passed: [], heat: { tries: {}, errs: {} } }; }
  },
  saveProgress(storage, progress) {
    try { if (storage) storage.setItem(STORAGE_KEY, JSON.stringify({ passed: progress.passed || [], heat: progress.heat || { tries: {}, errs: {} } })); return true; } catch (e) { return false; }
  },
  initial: () => ({ level: 0, phrase: 0, typed: "", keys: 0, mistakes: 0, ms: 0, completed: 0, lastWpm: 0, lastAcc: 0, bestWpm: 0, levelsDone: [],
    passed: [], lastPass: null, heat: { tries: {}, errs: {} }, timeUp: false }),
  describe(s) {
    const L = LEVELS[s.level], target = L.phrases[s.phrase];
    const c = model.compare(target, s.typed);
    const nextCh = c.next < target.length && !s.timeUp ? target[c.next] : "";
    const passed = (s.passed || []).slice();
    return {
      level: L.id, target, typed: s.typed, progress: c.next, done: c.done || !!s.timeUp, completed: s.completed,
      wpm: Math.round(model.wpm(c.correct, s.ms)), accuracy: Math.round(model.accuracy(s.keys - s.mistakes, s.keys)),
      keys: s.keys, mistakes: s.mistakes, lastWpm: s.lastWpm, lastAcc: s.lastAcc, bestWpm: s.bestWpm, levelsDone: s.levelsDone.slice(),
      nextKey: nextCh, finger: model.fingerFor(nextCh),
      passed, lastPass: s.lastPass == null ? null : !!s.lastPass, unlocked: model.unlocked(passed).length,
      timed: L.timed || 0, timeLeft: L.timed ? Math.max(0, Math.ceil(L.timed - s.ms / 1000)) : null,
      weakest: model.weakestKeys(s.heat || { tries: {}, errs: {} }),
    };
  },
  initialState: () => model.describe(model.initial()),
};

/* ---------- view ---------- */
const ID = "typing-trainer";
const CSS = `
.sim-${ID}-wrap{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;color:var(--text)}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-row button[aria-pressed="true"]{background:var(--accent);color:var(--accent-text,#fff)}
.sim-${ID}-target{box-sizing:border-box;font:600 clamp(18px,4.5vw,30px)/1.5 ui-monospace,Consolas,monospace;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px;word-break:break-word}
.sim-${ID}-target span{border-radius:4px}
.sim-${ID}-ok{color:#16a34a}
.sim-${ID}-bad{background:#ef4444;color:#fff}
.sim-${ID}-cur{outline:3px solid var(--accent);outline-offset:1px}
.sim-${ID}-todo{color:var(--muted)}
.sim-${ID}-input{width:100%;box-sizing:border-box;font:500 20px ui-monospace,Consolas,monospace;padding:10px;border-radius:10px;border:2px solid var(--line);background:var(--panel);color:var(--text)}
.sim-${ID}-input:focus{border-color:var(--accent);outline:none}
.sim-${ID}-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(90px,1fr));gap:8px}
.sim-${ID}-stat{background:var(--panel-2);border-radius:12px;padding:8px;text-align:center}
.sim-${ID}-stat b{display:block;font-size:1.6em}
.sim-${ID}-kb{display:grid;gap:4px;user-select:none}
.sim-${ID}-kr{display:flex;gap:3px;justify-content:center;min-width:0}
.sim-${ID}-k{flex:0 1 44px;min-width:0;aspect-ratio:1/1;max-height:48px;border-radius:8px;border:2px solid transparent;background:var(--panel-2);color:var(--text);font:600 clamp(11px,3vw,18px) system-ui,sans-serif;padding:0;display:flex;align-items:center;justify-content:center;border-bottom:4px solid var(--fc)}
.sim-${ID}-k.next{background:var(--fc);color:#fff;transform:translateY(-2px)}
.sim-${ID}-space{flex:0 1 260px;aspect-ratio:auto;height:40px}
.sim-${ID}-finger{font-weight:700}
.sim-${ID}-msg{min-height:1.5em;font-weight:600}
.sim-${ID}-row button:disabled{opacity:.55}
.sim-${ID}-k.heat{box-shadow:inset 0 0 0 40px rgba(239,68,68,var(--heat))}
.sim-${ID}-req{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;font-size:.95em}
.sim-${ID}-req b{font-variant-numeric:tabular-nums}
.sim-${ID}-pass{color:#16a34a;font-weight:700}
.sim-${ID}-fail{color:#ef4444;font-weight:700}
.sim-${ID}-tog{display:inline-flex;align-items:center;gap:6px;min-height:36px;cursor:pointer}
.sim-${ID}-tog input{width:20px;height:20px;accent-color:var(--accent)}
.sim-${ID}-target.para{font-size:clamp(16px,3.4vw,22px);line-height:1.6}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let store = null;
  try { store = typeof localStorage !== "undefined" ? localStorage : null; } catch (e) { store = null; }
  const saved = model.loadProgress(store);
  let s = model.initial();
  s.passed = saved.passed; s.heat = saved.heat;
  let free = false, showHeat = false;
  let startT = 0, timer = 0;
  const running = () => startT > 0;
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };
  const persist = () => model.saveProgress(store, { passed: s.passed, heat: s.heat });

  const isOpen = (i) => free || model.unlocked(s.passed).includes(i);
  const levelBtns = LEVELS.map((L, i) => h("button", { class: "btn sm", type: "button", onclick: () => { if (!isOpen(i)) return; s.level = i; s.phrase = 0; s.lastPass = null; clearRun(); changed(); input.focus(); } }, L.name));
  const freeTog = h("input", { type: "checkbox" });
  freeTog.addEventListener("change", () => { free = freeTog.checked; changed(); });
  const heatTog = h("input", { type: "checkbox" });
  heatTog.addEventListener("change", () => { showHeat = heatTog.checked; changed(); });
  const req = h("div", { class: `sim-${ID}-req`, "aria-live": "polite" });
  const target = h("div", { class: `sim-${ID}-target`, "aria-label": "Text to type" });
  const input = h("input", { class: `sim-${ID}-input`, type: "text", autocomplete: "off", autocapitalize: "off", spellcheck: "false", "aria-label": "Type the text here" });
  const stat = (label) => { const b = h("b", {}, "0"); return { b, el: h("div", { class: `sim-${ID}-stat` }, b, h("span", { class: "small muted" }, label)) }; };
  const sW = stat("words / min"), sA = stat("accuracy %"), sT = stat("seconds"), sC = stat("phrases done");
  const fingerLine = h("div", { "aria-live": "polite" });
  const heatLine = h("div", { class: "small" });
  const msg = h("div", { class: `sim-${ID}-msg`, "aria-live": "polite" });
  const keyEls = {};
  const kb = h("div", { class: `sim-${ID}-kb`, "aria-label": "On-screen keyboard: tap a key to type it" });
  for (const row of ROWS) {
    const r = h("div", { class: `sim-${ID}-kr` });
    for (const k of row) {
      const b = h("button", { class: `sim-${ID}-k`, type: "button", tabindex: "-1", style: `--fc:${FINGER_COL[model.fingerIndex(k)]}`, onclick: () => typeChar(k) }, k);
      keyEls[k] = b; r.append(b);
    }
    kb.append(r);
  }
  const space = h("button", { class: `sim-${ID}-k sim-${ID}-space`, type: "button", tabindex: "-1", style: `--fc:${FINGER_COL[8]}`, "aria-label": "space", onclick: () => typeChar(" ") }, "space");
  keyEls[" "] = space;
  kb.append(h("div", { class: `sim-${ID}-kr` }, space));
  const nextBtn = h("button", { class: "btn sm", type: "button", onclick: () => nextPhrase() }, "Next phrase");
  const restartBtn = h("button", { class: "btn sm", type: "button", onclick: () => { clearRun(); changed(); input.focus(); } }, "Restart phrase");
  const resetBtn = h("button", { class: "btn sm", type: "button", onclick: () => { stopTimer(); const keep = { passed: s.passed, heat: s.heat }; s = model.initial(); s.passed = keep.passed; s.heat = keep.heat; startT = 0; input.value = ""; msg.textContent = ""; changed(); } }, "Reset session");
  const heatReset = h("button", { class: "btn sm", type: "button", onclick: () => { s.heat = { tries: {}, errs: {} }; persist(); changed(); } }, "Clear heat-map");

  root.append(h("div", { class: `sim-${ID}-wrap` },
    h("div", { class: `sim-${ID}-row`, role: "group", "aria-label": "Level" }, ...levelBtns),
    h("div", { class: `sim-${ID}-row` }, h("label", { class: `sim-${ID}-tog` }, freeTog, h("span", {}, "Free practice (try any level)")), h("label", { class: `sim-${ID}-tog` }, heatTog, h("span", {}, "Show my error heat-map"))),
    req, target, input,
    h("div", { class: `sim-${ID}-stats` }, sW.el, sA.el, sT.el, sC.el),
    fingerLine, kb, heatLine, msg,
    h("div", { class: `sim-${ID}-row` }, nextBtn, restartBtn, resetBtn, heatReset)));

  const L = () => LEVELS[s.level];
  function tick() {
    if (!running() || document.hidden) return;
    s.ms = performance.now() - startT;
    if (L().timed && s.ms >= L().timed * 1000) { s.ms = L().timed * 1000; finishRun(true); changed(); return; }
    drawStats();
  }
  function startTimer() { if (!timer) timer = setInterval(tick, 250); }
  function stopTimer() { clearInterval(timer); timer = 0; }
  function clearRun() { stopTimer(); startT = 0; s.typed = ""; s.keys = 0; s.mistakes = 0; s.ms = 0; s.timeUp = false; input.value = ""; input.disabled = false; msg.textContent = ""; }
  function nextPhrase() { s.phrase = (s.phrase + 1) % L().phrases.length; clearRun(); changed(); input.focus(); }
  let hiddenAt = 0;
  const onVis = () => {
    if (!running()) return;
    if (document.hidden) hiddenAt = performance.now();
    else if (hiddenAt) { startT += performance.now() - hiddenAt; hiddenAt = 0; }   // paused time does not count
  };
  document.addEventListener("visibilitychange", onVis);

  function finishRun(timeUp) {
    stopTimer();
    const tgt = L().phrases[s.phrase], c = model.compare(tgt, s.typed);
    s.timeUp = !!timeUp;
    startT = 0;
    s.completed++;
    // finished phrases count every character; a timed run that runs out counts the correct characters typed
    s.lastWpm = Math.round(model.wpm(timeUp ? c.correct : tgt.length, s.ms));
    s.lastAcc = Math.round(model.accuracy(s.keys - s.mistakes, s.keys));
    s.bestWpm = Math.max(s.bestWpm, s.lastWpm);
    if (!s.levelsDone.includes(L().id)) s.levelsDone.push(L().id);
    const ok = model.passes(s.level, s.lastWpm, s.lastAcc);
    s.lastPass = ok;
    let extra = "";
    if (ok && !s.passed.includes(L().id)) {
      s.passed = [...s.passed, L().id];
      extra = s.level + 1 < LEVELS.length ? ` Level passed: "${LEVELS[s.level + 1].name}" is now unlocked!` : " You passed the final level!";
    } else if (ok) extra = " Level passed again.";
    else extra = ` To pass you need ${L().pass.acc}% accuracy and ${L().pass.wpm} WPM.`;
    persist();
    input.disabled = !!timeUp;
    msg.textContent = `${timeUp ? "Time! " : "Done! "}${s.lastWpm} words per minute with ${s.lastAcc}% accuracy.${extra} Press Enter or "Next phrase".`;
    ctx.say && ctx.say(ok ? "Level passed" : "Phrase complete");
  }

  function handle(newText) {
    const tgt = L().phrases[s.phrase];
    if (s.timeUp || model.compare(tgt, s.typed).done) { input.value = s.typed; return; }
    newText = newText.slice(0, tgt.length);
    if (newText.length > s.typed.length) {
      if (!running()) { startT = performance.now() - s.ms; startTimer(); }
      for (let i = s.typed.length; i < newText.length; i++) {
        s.keys++;
        if (newText[i] !== tgt[i]) s.mistakes++;
        s.heat = model.recordKey(s.heat, tgt[i], newText[i]);
      }
    }
    s.typed = newText;
    if (input.value !== newText) input.value = newText;
    if (running()) s.ms = performance.now() - startT;
    if (model.compare(tgt, s.typed).done) finishRun(false);
    changed();
  }
  input.addEventListener("input", () => handle(input.value));
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); if (s.timeUp || model.compare(L().phrases[s.phrase], s.typed).done) nextPhrase(); } });
  function typeChar(k) {
    const tgt = L().phrases[s.phrase];
    // the on-screen keyboard has no shift key: match the case of the expected letter
    const want = tgt[s.typed.length];
    let ch = k;
    if (want && want.toLowerCase() === k && want !== k) ch = want;
    else if (want && SHIFTED[want] === k) ch = want;
    handle(s.typed + ch);
  }

  function drawStats() {
    const d = model.describe(s);
    sW.b.textContent = d.wpm; sA.b.textContent = d.accuracy;
    sT.b.textContent = d.timed ? String(d.timeLeft) : (s.ms / 1000).toFixed(1);
    sC.b.textContent = d.completed;
  }
  function draw() {
    const d = model.describe(s), open = model.unlocked(s.passed);
    sT.el.lastChild.textContent = d.timed ? "seconds left" : "seconds";
    levelBtns.forEach((b, i) => {
      const lk = !free && !open.includes(i);
      b.setAttribute("aria-pressed", String(i === s.level));
      b.disabled = lk;
      b.textContent = (s.passed.includes(LEVELS[i].id) ? "✓ " : lk ? "🔒 " : "") + LEVELS[i].name;
    });
    req.replaceChildren(h("span", {}, `Level ${s.level + 1} of ${LEVELS.length}: `, h("b", {}, L().name), ` (${L().keys})`),
      h("span", {}, "To pass: ", h("b", {}, `${L().pass.acc}% accuracy`), " and ", h("b", {}, `${L().pass.wpm} WPM`), L().timed ? ` in ${L().timed} seconds` : ""),
      d.lastPass == null ? "" : h("span", { class: d.lastPass ? `sim-${ID}-pass` : `sim-${ID}-fail` }, d.lastPass ? "Last run: passed" : "Last run: not yet"));
    target.classList.toggle("para", !!L().timed);
    target.replaceChildren(...[...d.target].map((ch, i) => h("span", {
      class: i < d.typed.length ? (d.typed[i] === ch ? `sim-${ID}-ok` : `sim-${ID}-bad`) : i === d.progress && !s.timeUp ? `sim-${ID}-cur` : `sim-${ID}-todo`,
    }, ch === " " && i < d.typed.length && d.typed[i] !== ch ? "␣" : ch)));
    for (const k in keyEls) {
      keyEls[k].classList.remove("next");
      const rate = model.errorRate(s.heat, k);
      keyEls[k].classList.toggle("heat", showHeat && rate > 0);
      keyEls[k].style.setProperty("--heat", showHeat ? String(Math.min(0.85, 0.15 + rate)) : "0");
      keyEls[k].title = showHeat && s.heat.tries[k] ? `${k === " " ? "space" : k}: ${s.heat.errs[k] || 0} wrong of ${s.heat.tries[k]}` : "";
    }
    const nk = d.nextKey ? model.baseKey(d.nextKey) : "";
    if (nk && keyEls[nk]) keyEls[nk].classList.add("next");
    fingerLine.replaceChildren(d.nextKey
      ? h("span", {}, "Next key: ", h("b", {}, d.nextKey === " " ? "space" : d.nextKey), " with your ",
        h("span", { class: `sim-${ID}-finger`, style: `color:${FINGER_COL[model.fingerIndex(d.nextKey)]}` }, d.finger.toLowerCase()),
        model.needsShift(d.nextKey) ? " (hold Shift with the other hand)" : "")
      : h("span", {}, s.timeUp ? "Time is up." : "Phrase finished."));
    heatLine.textContent = showHeat
      ? (d.weakest.length ? `Red keys are the ones you miss most. Weakest so far: ${d.weakest.map((k) => `${k === " " ? "space" : k.toUpperCase()} (${Math.round(100 * model.errorRate(s.heat, k))}% wrong)`).join(", ")}.` : "No weak keys yet: keep typing and the heat-map fills in.")
      : "";
    drawStats();
  }
  draw();
  return {
    destroy() { stopTimer(); document.removeEventListener("visibilitychange", onVis); root.replaceChildren(); },
    state: () => model.describe(JSON.parse(JSON.stringify(s))),
  };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  {
    const min = r.pick([0.5, 1, 2, 3]), words = r.int(4, 16) * (min === 0.5 ? 1 : min) * 2, chars = words * 5, sec = min * 60;
    const w = model.wpm(chars, sec * 1000);
    out.push({ q: `Jo typed **${chars} characters** (spaces count) in **${sec} seconds**. Using 5 characters = 1 word, what is Jo's speed in words per minute?`,
      a: { kind: "num", value: w }, unit: "WPM",
      hints: ["First turn characters into words: divide by 5.", `${chars} ÷ 5 = ${words} words. Now how many minutes is ${sec} seconds?`],
      steps: [`$${chars} \\div 5 = ${words}$ words`, `$${sec}$ seconds $= ${min}$ minute${min === 1 ? "" : "s"}`, `$${words} \\div ${min} = ${w}$ WPM`], data: { chars, sec } });
  }
  {
    const total = r.pick([20, 25, 40, 50, 80, 100, 200]), unit = 100 / total;
    let m = r.int(1, Math.min(10, total / 5));
    const acc = model.accuracy(total - m, total);
    out.push({ q: `Sam pressed **${total} keys** and **${m}** of them were mistakes. What was Sam's accuracy?`, a: { kind: "num", value: Math.round(acc * 100) / 100 }, unit: "%",
      hints: ["Accuracy is the share of keys that were right.", `Right keys: ${total} − ${m} = ${total - m}. Divide by ${total}, then multiply by 100.`],
      steps: [`$${total} - ${m} = ${total - m}$ correct keys`, `$\\frac{${total - m}}{${total}} \\times 100 = ${Math.round(acc * 100) / 100}\\%$`], data: { total, m, unit } });
  }
  {
    const keys = "qwertyuiopasdfghjklzxcvbnm";
    const k = keys[r.int(0, keys.length - 1)], f = model.fingerFor(k);
    const side = f.split(" ")[0];
    out.push(mc(r, `In touch typing, which finger presses the **${k.toUpperCase()}** key?`, f, r.shuffle(FINGERS.slice(0, 8).filter((x) => x !== f)),
      [`${k.toUpperCase()} is on the ${side.toLowerCase()} half of the keyboard.`, "Each finger owns a slanted column of keys above and below its home key (A S D F for the left hand, J K L ; for the right)."],
      [`${k.toUpperCase()} is in the column of the ${f.toLowerCase()}.`, `Answer: ${f}.`], { key: k }));
  }
  {
    const hand = r.pick(["left", "right"]);
    const right = hand === "left" ? "A S D F" : "J K L ;";
    out.push(mc(r, `Where do the fingers of your **${hand} hand** rest on the home row?`, right, ["A S D F", "J K L ;", "Q W E R", "U I O P", "Z X C V", "G H"],
      ["The home row is the middle row of letters.", "Feel for the little bumps on F and J: your index fingers rest there."],
      [`The ${hand} index finger sits on ${hand === "left" ? "F" : "J"}, with the other fingers beside it.`, `Answer: ${right}.`], { hand }));
  }
  return out;
}

export default {
  id: ID, title: "Typing trainer", area: "study", category: "typing",
  grades: ["2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "college"], icon: "⌨️",
  desc: "Climb nine typing levels from the home row to timed paragraphs, with live words-per-minute, accuracy, a finger guide and a heat map of the keys you miss.",
  topics: ["typing", "touch typing", "keyboarding", "home row", "words per minute", "typing accuracy", "typing speed", "finger placement", "keyboard shortcuts practice"],
  lesson: `# Fingers have homes
Rest your left fingers on **A S D F** and your right fingers on **J K L ;**. Your thumbs share the space bar. Most keyboards have small bumps on **F** and **J** so you can find home without looking.

Each finger owns a slanted column of keys. The coloured line under every key on the screen keyboard shows which finger should press it, and the next key you need lights up.

# How speed is measured
Typists count **5 characters as one word** (spaces count too). Words per minute is

$\\text{WPM} = \\dfrac{\\text{characters} \\div 5}{\\text{minutes}}$

**Accuracy** is the share of key presses that were right: $\\dfrac{\\text{correct keys}}{\\text{all keys}} \\times 100$.

# Levels
The course climbs step by step: **home row → top row → bottom row → numbers → capitals (Shift) → punctuation → common words → sentences → timed paragraphs**. Each level shows what it takes to pass, for example **95% accuracy and 12 WPM**. Pass a level and the next one unlocks; your progress is saved on this device. Turn on **Free practice** to try any level early.

# Find your weak keys
Turn on the **error heat-map**: keys you often miss glow red on the screen keyboard, and the weakest ones are listed. Slow down on those keys until they stop glowing.

# Practise well
Accuracy first, speed second: slow, steady and correct builds the habit, and speed follows. Keep your eyes on the text, not on your hands.`,
  mount,
  challenges: [
    { text: "Type any phrase all the way to the end.", check: (s) => s.completed >= 1, hint: "Click in the typing box and copy the phrase exactly, spaces included." },
    { text: "Finish a phrase with **at least 95% accuracy**.", check: (s) => s.completed >= 1 && s.lastAcc >= 95, hint: "Slow down. Every wrong key press counts, even if you fix it." },
    { text: "Finish a phrase from the **Sentences** level (capitals and full stops count!).", check: (s) => s.levelsDone.includes("words"), hint: "Choose 'Sentences' (turn on Free practice if it is still locked). Hold Shift with the other hand for capital letters." },
    { text: "Reach **20 words per minute** on a finished phrase.", check: (s) => s.bestWpm >= 20, hint: "Home row phrases are short: keep a steady rhythm and don't look down." },
    { text: "Finish **3 phrases** in one session.", check: (s) => s.completed >= 3, hint: "Press Enter or 'Next phrase' after each one." },
    { text: "**Pass a level** (meet its accuracy and speed target) to unlock the next one.", check: (s) => Array.isArray(s.passed) && s.passed.length >= 1, hint: "Start with Home row: finish a phrase with at least 95% accuracy and 10 words per minute." },
  ],
  quiz,
};
