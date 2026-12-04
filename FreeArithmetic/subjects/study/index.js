// FreeArithmetic: "Study skills & typing" subject. Generator prefix "sk.", skill ids "sk-".
// Pure ES module, no DOM. See engine/contract.js (sections 2-5 and 7).
// All questions, phrases, puzzles and explanations are original.

import * as more from "./more.js";

export const SUBJECT = {
  id: "study", name: "Study skills & typing", categories: [
    { id: "typing", name: "Keyboarding & typing" },
    { id: "skills", name: "Study habits & organisation" },
    { id: "tests", name: "Test-taking" },
    { id: "thinking", name: "Critical thinking & puzzles" },
    { id: "media", name: "Research & information literacy" },
    { id: "sel", name: "Goals, focus & growth mindset" },
  ],
};

/* =============================================================== helpers */
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const L = (level, arr) => arr[clamp(level | 0, 1, arr.length) - 1];
const sum = (a) => a.reduce((s, x) => s + x, 0);
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const num = (value) => ({ kind: "num", value });
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ORD = ["first", "second", "third", "fourth", "fifth", "sixth"];
const th = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");

function choice(r, correct, wrongs, n) {
  const key = (v) => JSON.stringify(v);
  const seen = new Set([key(correct)]), pool = [];
  for (const w of wrongs) { const k = key(w); if (!seen.has(k)) { seen.add(k); pool.push(w); } }
  const opts = [correct, ...r.shuffle(pool).slice(0, Math.max(1, n - 1))];
  r.shuffle(opts);
  return { opts, index: opts.findIndex((o) => key(o) === key(correct)) };
}
function mc(r, { q, correct, wrongs, n = 4, label = (v) => String(v), hints, steps, data, ...extra }) {
  const { opts, index } = choice(r, correct, wrongs, n);
  return { q, a: { kind: "choice", index }, choices: opts.map(label), hints, steps, data: { ...data, correct, opts }, keypad: "choice", ...extra };
}
// Pick from a list ordered easy -> hard: the window slides from the start (level 1) to the end (level 5).
function pickWindow(r, level, arr) {
  const n = arr.length, w = Math.min(n, Math.max(3, Math.ceil(n * 0.6)));
  const start = Math.round((n - w) * (clamp(level, 1, 5) - 1) / 4);
  return arr[start + r.int(0, w - 1)];
}

/* ============================================================== keyboard */
export const KB_ROWS = ["`1234567890-=", "qwertyuiop[]", "asdfghjkl;'", "zxcvbnm,./"];
const FINGER_KEYS = ["`1qaz", "2wsx", "3edc", "45rtfgvb", "67yuhjnm", "8ik,", "9ol.", "0-=p[];'/"];
export const FINGERS = ["left pinky", "left ring finger", "left middle finger", "left index finger",
  "right index finger", "right middle finger", "right ring finger", "right pinky"];
const FCOL = ["#f472b6", "#fb923c", "#facc15", "#4ade80", "#22d3ee", "#60a5fa", "#a78bfa", "#f87171"];
const HOME_KEYS = ["a", "s", "d", "f", "j", "k", "l", ";"];
const HOME_ROW = "asdfghjkl;'";
const fingerOf = (k) => FINGER_KEYS.findIndex((s) => s.includes(k));
const KEY_NAMES = { ";": "semicolon (;)", "'": "apostrophe (')", ",": "comma (,)", ".": "full stop (.)", "/": "slash (/)",
  "[": "left bracket", "]": "right bracket", "-": "minus (-)", "=": "equals (=)" };
const keyName = (k) => KEY_NAMES[k] || k.toUpperCase();
const rowName = (k) => ["number row", "top row", "home row", "bottom row"][KB_ROWS.findIndex((r) => r.includes(k))];

function keyboardSvg(v = {}) {
  const hl = new Set((v.highlight || []).map((s) => String(s).toLowerCase()));
  const U = 34, G = 4, off = [0, 17, 26, 43], W = 13 * (U + G) + 16, H = 5 * (U + G) + 12;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Keyboard" style="max-width:100%;height:auto">`;
  KB_ROWS.forEach((row, ri) => {
    [...row].forEach((k, ci) => {
      const x = 6 + off[ri] + ci * (U + G), y = 6 + ri * (U + G), on = hl.has(k), f = fingerOf(k);
      const fill = on ? "var(--accent)" : v.zones ? FCOL[f] : "var(--panel)";
      s += `<rect x="${x}" y="${y}" width="${U}" height="${U}" rx="6" fill="${fill}" fill-opacity="${on ? 1 : v.zones ? 0.5 : 1}" stroke="${on ? "var(--text)" : "var(--line)"}" stroke-width="${on ? 3 : 1}"/>`;
      if (v.labels !== false) s += `<text x="${x + U / 2}" y="${y + U / 2 + 6}" text-anchor="middle" font-size="16" font-family="system-ui,sans-serif" font-weight="${on ? 700 : 400}" fill="var(--text)">${esc(k.toUpperCase())}</text>`;
      if (k === "f" || k === "j") s += `<line x1="${x + U / 2 - 5}" y1="${y + U - 6}" x2="${x + U / 2 + 5}" y2="${y + U - 6}" stroke="var(--text)" stroke-width="2"/>`;
    });
  });
  const sx = 6 + off[3] + 2 * (U + G), sy = 6 + 4 * (U + G), on = hl.has(" ");
  s += `<rect x="${sx}" y="${sy}" width="${6 * (U + G) - G}" height="${U}" rx="6" fill="${on ? "var(--accent)" : v.zones ? "#94a3b8" : "var(--panel)"}" fill-opacity="${v.zones && !on ? 0.5 : 1}" stroke="var(--line)"/>`;
  s += `<text x="${sx + 3 * (U + G)}" y="${sy + U / 2 + 5}" text-anchor="middle" font-size="12" font-family="system-ui,sans-serif" fill="var(--muted)">space</text>`;
  return s + "</svg>";
}

/* ============================================================== calendar */
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const dowOf = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

function calendarSvg(v = {}) {
  const { year, month } = v, first = dowOf(year, month, 1), n = daysIn(year, month);
  const hl = new Set(v.highlight || []), marks = v.marks || {};
  const C = 44, rows = Math.ceil((first + n) / 7), W = 7 * C + 12, H = 62 + rows * C + 6;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(MONTHS[month - 1] + " " + year)} calendar" style="max-width:100%;height:auto">`;
  s += `<text x="${W / 2}" y="22" text-anchor="middle" font-size="17" font-weight="700" font-family="system-ui,sans-serif" fill="var(--text)">${esc(MONTHS[month - 1])} ${year}</text>`;
  DAYS.forEach((d, i) => { s += `<text x="${6 + i * C + C / 2}" y="48" text-anchor="middle" font-size="12" font-family="system-ui,sans-serif" fill="var(--muted)">${d.slice(0, 3)}</text>`; });
  for (let d = 1; d <= n; d++) {
    const cell = first + d - 1, x = 6 + (cell % 7) * C, y = 56 + Math.floor(cell / 7) * C, on = hl.has(d);
    s += `<rect x="${x + 1}" y="${y + 1}" width="${C - 2}" height="${C - 2}" rx="5" fill="${on ? "var(--accent)" : "var(--panel)"}" fill-opacity="${on ? 0.35 : 1}" stroke="${on ? "var(--accent)" : "var(--line)"}" stroke-width="${on ? 2.5 : 1}"/>`;
    s += `<text x="${x + 7}" y="${y + 17}" font-size="13" font-family="system-ui,sans-serif" fill="var(--text)" font-weight="${on ? 700 : 400}">${d}</text>`;
    if (marks[d]) s += `<text x="${x + C / 2}" y="${y + C - 7}" text-anchor="middle" font-size="10" font-weight="700" font-family="system-ui,sans-serif" fill="var(--text)">${esc(marks[d])}</text>`;
  }
  return s + "</svg>";
}

export const VISUALS = { "study-keyboard": keyboardSvg, "study-calendar": calendarSvg };

const G = {};

/* ====================================================== TYPING: key finding */
const LOOKALIKE = [["b", "d", "p", "q"], ["m", "n", "w"], ["u", "v", "y"], ["i", "l", "j", "t"], ["c", "o", "e"], ["f", "t", "k", "h"]];
G["sk.keyFind"] = {
  lesson: "A computer keyboard has a key for every letter, but the letters are **not** in ABC order. Most keyboards use the **QWERTY** layout, named after the first six letters on the top row. It comes from old typewriters, and people kept it because everyone had already learned it.\n\nThe letters on the keys are capital letters. A key with **A** on it still types a small *a* unless you hold Shift.\n\nTo find a letter, look along one row at a time from left to right. Soon your fingers will remember where each letter lives!",
  gen(r, level, p = {}) {
    const n = p.young ? 3 : 4;
    let letter, wrongs;
    if (level <= 2) {
      const pool = level === 1 ? "asdfjkl".split("") : "abcdefghijklmnopqrstuvwxyz".split("");
      letter = r.pick(pool);
      wrongs = r.shuffle("abcdefghijklmnopqrstuvwxyz".split("").filter((c) => c !== letter));
    } else {
      const grp = r.pick(level === 3 ? LOOKALIKE.slice(3) : LOOKALIKE);
      letter = r.pick(grp);
      wrongs = [...r.shuffle(grp.filter((c) => c !== letter)), ...r.shuffle("aeiorstn".split("").filter((c) => !grp.includes(c)))];
    }
    const lab = (c) => `**${c.toUpperCase()}**`;
    return mc(r, {
      q: "Look at the keyboard. One key is lit up. Which letter is on the lit-up key?",
      correct: letter, wrongs, n, label: lab,
      visual: { type: "study-keyboard", highlight: [letter] },
      hints: ["Find the key with the bright colour and a thick border.", `It is on the ${rowName(letter)} of letters.`],
      steps: [`The lit-up key is on the ${rowName(letter)}.`, `The letter on it is **${letter.toUpperCase()}**.`],
      data: { letter },
    });
  },
};

/* ======================================================= TYPING: home row */
G["sk.homeRow"] = {
  lesson: "The **home row** is the middle row of letters: A S D F G H J K L ; and '.\n\nYour fingers rest on the **home keys**: left hand on **A S D F**, right hand on **J K L ;**. Both thumbs rest on the space bar.\n\nThe **F** and **J** keys have small bumps. You can feel them without looking, so your index fingers always find home.\n\nAfter you reach for any other key, your finger comes back to its home key.",
  gen(r, level) {
    const mode = L(level, ["bump", "fingerOn", "isHome", "homeOf", "multi"]);
    const lab = (k) => `**${keyName(k)}**`;
    if (mode === "bump") {
      const right = r.chance();
      const k = right ? "j" : "f";
      return mc(r, {
        q: `Your **${right ? "right" : "left"} index finger** rests on a home key with a small bump. Which key is it?`,
        correct: k, wrongs: ["f", "j", "g", "h", "d", "k", "r", "u"], n: 3, label: lab,
        visual: { type: "study-keyboard" },
        hints: ["Look for the two keys with a small line (bump) near the bottom.", `Index fingers rest on the keys closest to the middle of the home row, one for each hand. This is the ${right ? "right" : "left"} hand.`],
        steps: ["The bumps are on **F** (left index finger) and **J** (right index finger).", `So the answer is **${k.toUpperCase()}**.`],
        data: { mode, key: k },
      });
    }
    if (mode === "fingerOn" || mode === "homeOf") {
      const f = r.int(0, 7), k = HOME_KEYS[f];
      if (mode === "fingerOn") {
        return mc(r, {
          q: `Which finger rests on the **${keyName(k)}** home key?`,
          correct: FINGERS[f], wrongs: FINGERS.filter((_, i) => i !== f).sort((a, b) => Math.abs(FINGERS.indexOf(a) - f) - Math.abs(FINGERS.indexOf(b) - f)).slice(0, 4),
          n: 4, label: cap, visual: { type: "study-keyboard", highlight: [k] },
          hints: ["Left hand: A S D F. Right hand: J K L ;.", "Count from the outside in: pinky, ring finger, middle finger, index finger."],
          steps: [`${keyName(k)} is home key number ${f < 4 ? f + 1 : 8 - f} counting from the ${f < 4 ? "left" : "right"} edge, on the ${f < 4 ? "left" : "right"} hand.`, `So it belongs to the **${FINGERS[f]}**.`],
          data: { mode, key: k, finger: f },
        });
      }
      return mc(r, {
        q: `Which home key does your **${FINGERS[f]}** rest on?`,
        correct: k, wrongs: HOME_KEYS.filter((x) => x !== k).concat(["g", "h"]), n: 4, label: lab,
        visual: { type: "study-keyboard" },
        hints: ["Left hand: A S D F. Right hand: J K L ;.", `It is on the ${f < 4 ? "left" : "right"} hand.`],
        steps: [`The ${f < 4 ? "left" : "right"} hand's home keys are ${f < 4 ? "A S D F" : "J K L ;"} (pinky to index ${f < 4 ? "from the left" : "from the right"}).`, `The ${FINGERS[f]} rests on **${keyName(k)}**.`],
        data: { mode, key: k, finger: f },
      });
    }
    if (mode === "isHome") {
      const k = r.pick(HOME_ROW.split(""));
      const others = "qwertyuiopzxcvbnm,.".split("");
      return mc(r, {
        q: "Which of these keys is on the **home row**?", correct: k, wrongs: others, n: 4, label: lab,
        hints: ["The home row is the middle row of letters.", "It starts with A and ends with the apostrophe."],
        steps: ["Home row: A S D F G H J K L ; '.", `Only **${keyName(k)}** is in that row.`],
        data: { mode, key: k },
      });
    }
    const homes = r.sample(HOME_ROW.split(""), r.int(2, 3));
    const rest = r.sample("qwertyuiopzxcvbnm".split(""), 5 - homes.length);
    const opts = r.shuffle([...homes, ...rest]);
    const indices = opts.map((k, i) => (HOME_ROW.includes(k) ? i : -1)).filter((i) => i >= 0);
    return {
      q: "Select **all** the keys that are on the home row.", choices: opts.map(lab), a: { kind: "multi", indices },
      hints: ["The home row is the middle row of letters.", "It is A S D F G H J K L ; ' from left to right."],
      steps: ["Home row: A S D F G H J K L ; '.", `On the home row: ${indices.map((i) => keyName(opts[i])).join(", ")}.`],
      data: { mode, opts },
    };
  },
};

/* ===================================================== TYPING: which finger */
const FINGER_SETS = ["asdfghjkl;", "qwertyuiop", "zxcvbnm", ",./;'[]", "1234567890-="];
G["sk.finger"] = {
  lesson: "In touch typing, every finger looks after its own **zone** of keys. The zones are slanted columns that go up and to the left from each home key.\n\nFor example, the left middle finger rests on **D**, reaches up to **E** and **3**, and down to **C**. The index fingers work hardest: each one covers two columns (F G R T V B 4 5 on the left, J H U Y M N 7 6 on the right).\n\nThe pinkies cover the edges, including keys like P, ; and /. Thumbs press the space bar.\n\nUsing the right finger every time is what lets you type without looking.",
  gen(r, level, p = {}) {
    const top = Math.min(level, p.max || 5);
    const pool = FINGER_SETS.slice(0, top).join("").split("");
    const fresh = FINGER_SETS[top - 1].split("");
    const k = r.chance(0.6) ? r.pick(fresh) : r.pick(pool);
    const f = fingerOf(k), home = HOME_KEYS[f];
    const near = FINGERS.map((_, i) => i).filter((i) => i !== f).sort((a, b) => Math.abs(a - f) - Math.abs(b - f) || a - b);
    return mc(r, {
      q: `Which finger should press the **${keyName(k)}** key?`,
      correct: FINGERS[f], wrongs: near.slice(0, 4).map((i) => FINGERS[i]), n: 4, label: cap,
      visual: { type: "study-keyboard", highlight: [k] },
      hints: ["Each finger's zone is a column slanting up and to the left from its home key (A S D F J K L ;).",
        `Which home key is in the same slanted column as ${keyName(k)}? ${f < 4 ? "It is a left-hand key." : "It is a right-hand key."}`],
      steps: [`${keyName(k)} is on the ${rowName(k)}.`, k === home ? `${keyName(k)} is itself a home key.` : `It is in the zone of the **${keyName(home)}** home key.`, `So it is pressed by the **${FINGERS[f]}**.`],
      data: { key: k, finger: f },
    });
  },
};

/* ====================================================== TYPING: shortcuts */
export const SHORTCUTS = [
  ["copy the selected text", "Ctrl + C"], ["paste what you copied", "Ctrl + V"], ["cut the selected text", "Ctrl + X"],
  ["undo the last change", "Ctrl + Z"], ["select everything", "Ctrl + A"], ["save your work", "Ctrl + S"],
  ["redo a change you undid", "Ctrl + Y"], ["find a word on the page", "Ctrl + F"], ["print", "Ctrl + P"],
  ["open a new browser tab", "Ctrl + T"], ["close the current tab", "Ctrl + W"], ["make text bold", "Ctrl + B"],
  ["make text italic", "Ctrl + I"], ["reopen a tab you just closed", "Ctrl + Shift + T"], ["switch between open apps", "Alt + Tab"],
];
G["sk.shortcut"] = {
  lesson: "A **keyboard shortcut** is a key combination that does a job without the mouse. Hold the first key (like **Ctrl**), tap the letter, then let go.\n\nThe classic set sits together at the bottom left: **Ctrl + Z** undo, **Ctrl + X** cut, **Ctrl + C** copy, **Ctrl + V** paste. Many letters are memory clues: S for save, F for find, P for print, B for bold.\n\nOn a Mac, use the **Cmd** key instead of Ctrl for most of these.",
  gen(r, level, p = {}) {
    const basic = SHORTCUTS.slice(0, 6), adv = SHORTCUTS.slice(6);
    const pool = p.set === "adv" ? SHORTCUTS : basic;
    const target = p.set === "adv" && level >= 2 ? r.pick(adv) : r.pick(basic);
    const mode = level <= 2 ? "keys" : level === 3 ? "action" : r.pick(["keys", "action"]);
    const n = L(level, [3, 4, 4, 4, 5]);
    const others = pool.filter((s) => s !== target);
    const tip = { "Ctrl + C": "C for copy", "Ctrl + V": "V sits next to C and looks like an arrow pointing down: drop it in", "Ctrl + X": "X looks like scissors", "Ctrl + Z": "Z is the first key of the bottom row: go back", "Ctrl + A": "A for all", "Ctrl + S": "S for save", "Ctrl + Y": "Y comes right after undo in many apps", "Ctrl + F": "F for find", "Ctrl + P": "P for print", "Ctrl + T": "T for tab", "Ctrl + W": "W for window", "Ctrl + B": "B for bold", "Ctrl + I": "I for italic", "Ctrl + Shift + T": "Shift adds 'reverse' to new tab", "Alt + Tab": "Tab moves between things" }[target[1]];
    if (mode === "keys") {
      return mc(r, {
        q: `Which shortcut will **${target[0]}**?`, correct: target[1], wrongs: others.map((s) => s[1]), n, label: (v) => `**${v}**`,
        hints: ["Most shortcuts start with Ctrl (Cmd on a Mac).", `Memory clue: ${tip}.`],
        steps: [`To ${target[0]}, press **${target[1]}**.`],
        data: { mode, action: target[0], keys: target[1] },
      });
    }
    return mc(r, {
      q: `What does **${target[1]}** do?`, correct: target[0], wrongs: others.map((s) => s[0]), n, label: cap,
      hints: ["Think of the letter as a memory clue.", `Clue: ${tip}.`],
      steps: [`**${target[1]}** will ${target[0]}.`],
      data: { mode, action: target[0], keys: target[1] },
    });
  },
};

/* ==================================================== TYPING: type a phrase */
const HOME_WORDS = ["a", "as", "ad", "add", "all", "ask", "dad", "had", "has", "lad", "gas", "sad", "fall", "hall", "lass", "asks", "flag", "glad", "half", "dash", "lash", "jags", "alas", "falls", "flash", "flask", "salad", "shall"];
const HT_WORDS = ["the", "red", "pie", "dog", "kite", "door", "gold", "path", "lake", "keep", "play", "tree", "girl", "tiger", "horse", "quiet", "tired", "water", "first", "flute", "great", "story", "photo", "light", "eight", "sheep", "hello", "world", "tooth", "jelly", "puppy", "yellow", "purple", "stairs", "forest", "pillow", "street", "spider", "turtle"];
const SHORT2 = ["go", "up", "me", "at", "in", "on", "we", "is", "it", "so", "no", "my"];
const SHORT3 = ["cat", "dog", "sun", "hat", "pig", "bus", "map", "cup", "red", "box", "fox", "jam", "bed", "owl"];
const SHORT4 = ["frog", "fish", "cake", "moon", "star", "tree", "duck", "milk", "kite", "ball"];
const SENTENCES = ["I can hop.", "We like to sing.", "The cat naps in the sun.", "Dad made soup for lunch.", "A frog sat on a green log.",
  "The bus stops at the park.", "I read a book about owls.", "Rain fell on the tin roof.", "Our class has a pet fish.", "She drew a map of our town.",
  "The baker sells warm bread.", "Ten ducks swim in the pond.", "My kite flew high over the hill.", "We plant bean seeds in the garden."]
  .sort((a, b) => a.length - b.length);
const PUNCT = ["Wow! That was loud.", "Can we go to the park?", "Wait, did you lock the door?", "It's cold, so bring a scarf.",
  "Yes, I packed snacks, water and a map.", "Can we finish the puzzle before dinner?", "Don't forget: the quiz is on Friday!",
  "The museum opens at 9:30, not 9:00.", "We need eggs, flour, sugar and milk.", "Maya's bike has a bell, a basket and a light.",
  "\"Hold on,\" said Theo, \"I'm almost done.\"", "The 3 kittens slept; the old dog kept watch."].sort((a, b) => a.length - b.length);
const PASSAGES = ["Good notes are short, organised and in your own words.", "If the train leaves at 6:40, we should reach the coast by noon.",
  "On Tuesday, the robotics club met at 3:15 and tested 4 new designs.", "Our survey of 120 students found that 45% walk or bike to school.",
  "Before you hand in an essay, read it aloud; you'll catch errors your eyes skip.", "The library's quiet room (on the 2nd floor) closes at 8 p.m. sharp.",
  "The recipe calls for 2 cups of oats, 1 cup of raisins and a pinch of salt.", "Spaced practice beats cramming: review today, again in 2 days, then in a week.",
  "Wear-tested boots, a dry jacket and a full water bottle: that's the hiking checklist."].sort((a, b) => a.length - b.length);
const words = (r, list, k) => { const out = []; for (let i = 0; i < k; i++) out.push(r.pick(list)); return out.join(" "); };

G["sk.typePhrase"] = {
  lesson: (p = {}) => ({
    letters: "Typing starts with finding one key at a time. Look at the letter, find it on the keyboard, and press it once with one finger.\n\nRest your fingers gently on the middle row: that row is called the **home row**. Little bumps on **F** and **J** help you find it.\n\nPress the **space bar** with your thumb to make a gap between letters.",
    short: "Short words are a great way to practise. Say each letter quietly as you type it.\n\nPress the space bar with a thumb between words. If you make a mistake, press **Backspace** to rub it out and try again.\n\nSlow and correct beats fast and wrong: speed comes later on its own.",
    home: "Every word in these drills uses only the **home row**: A S D F G H J K L.\n\nKeep your fingers resting on A S D F and J K L ;. Stretch an index finger sideways to reach **G** or **H**, then bring it back.\n\nTry not to look down at your hands. Look at the words on the screen instead.",
    homeTop: "Now the **top row** joins in: Q W E R T Y U I O P.\n\nEach finger reaches **up and slightly left** from its home key, then returns home. For example, D's finger reaches up to E, and K's finger reaches up to I.\n\nKeep your wrists relaxed and off the desk edge.",
    sentence: "A sentence starts with a **capital letter** and ends with a full stop.\n\nTo type a capital, hold **Shift** with the little finger of the *other* hand, then press the letter. (Capital T? Hold the right Shift, press T with your left hand.)\n\nThe full stop is pressed by the right ring finger, just below L.",
    punct: "Punctuation keys are mostly on the right side, looked after by the right ring finger and pinky: comma, full stop, ; : ' and ?.\n\nThe **question mark**, **colon** and **exclamation mark** need Shift. Quotation marks are Shift plus the apostrophe key.\n\nCheck each mark carefully: a typing test counts a missing comma as an error.",
    passage: "Longer passages train **stamina** and accuracy together. Read a few words ahead, keep a steady rhythm, and avoid stopping to look at your hands.\n\nNumbers live on the top row; reach up with the same finger that covers that column. Symbols like % and ( need Shift.\n\nIn a real typing test, accuracy matters as much as speed, so check capitals, numbers and punctuation.",
  }[p.stage] || "Type the text exactly as shown."),
  gen(r, level, p = {}) {
    const stage = p.stage || "home";
    let phrase;
    if (stage === "letters") {
      if (level === 1) phrase = r.pick("asdfjkl".split(""));
      else if (level === 2) phrase = r.pick("abcdefghijklmnopqrstuvwxyz".split(""));
      else if (level === 3) phrase = r.sample("asdfjkl".split(""), 2).join(" ");
      else if (level === 4) phrase = r.pick(SHORT2);
      else phrase = r.pick(SHORT3);
    } else if (stage === "short") {
      phrase = L(level, [() => r.pick(SHORT2), () => r.pick(SHORT3), () => words(r, SHORT2, 2), () => r.pick(SHORT4), () => `${r.pick(SHORT2)} ${r.pick(SHORT3)} ${r.pick(SHORT4)}`])();
    } else if (stage === "home") {
      const shortH = HOME_WORDS.filter((w) => w.length <= 3), longH = HOME_WORDS.filter((w) => w.length >= 4);
      phrase = L(level, [() => r.pick(shortH), () => r.pick(longH), () => words(r, HOME_WORDS, 2), () => words(r, HOME_WORDS, 3), () => words(r, longH, 4)])();
    } else if (stage === "homeTop") {
      const s = HT_WORDS.filter((w) => w.length <= 4), l = HT_WORDS.filter((w) => w.length >= 5);
      phrase = L(level, [() => r.pick(s), () => r.pick(l), () => words(r, HT_WORDS, 2), () => words(r, HT_WORDS, 3), () => words(r, l, 4)])();
    } else {
      phrase = pickWindow(r, level, { sentence: SENTENCES, punct: PUNCT, passage: PASSAGES }[stage]);
    }
    const tip = {
      letters: "Find the letter on the keyboard first, then press it once.",
      short: "Say each letter as you type it. Use a thumb on the space bar between words.",
      home: "Rest your fingers on A S D F and J K L ;. Every letter here is on that row.",
      homeTop: "Reach up from the home row for the top-row letters, then come back home.",
      sentence: "Start with Shift for the capital letter and finish with the full stop.",
      punct: "Check every capital, comma, apostrophe and end mark.",
      passage: "Type in chunks of three or four words and check the numbers and symbols.",
    }[stage];
    return {
      q: `Type this exactly${/[A-Z.,!?]/.test(phrase) ? ", with the same capitals and punctuation" : ""}:\n\n> ${phrase}`,
      a: { kind: "text", accept: [phrase], spell: true },
      keypad: "text",
      hints: [tip, `It has ${phrase.length} characters, counting spaces${/[^a-zA-Z ]/.test(phrase) ? " and punctuation" : ""}.`],
      steps: [`Type it character by character: **${phrase}**`],
      data: { stage, phrase },
    };
  },
};

/* =============================================== TYPING: words per minute */
G["sk.wpm"] = {
  lesson: (p = {}) => "Typing speed is measured in **words per minute (WPM)**. Because real words have different lengths, a standard \"word\" is counted as **5 characters**, including spaces and punctuation.\n\n**Gross WPM** = (characters ÷ 5) ÷ minutes. Typing 300 characters in 2 minutes is 60 words in 2 minutes, so 30 WPM.\n\n" +
    (p.mode === "gross" ? "If the time is given in seconds, change it to minutes first: 30 seconds = 0.5 minutes, 90 seconds = 1.5 minutes." :
      "**Net WPM** takes mistakes into account: net WPM = (characters ÷ 5 − uncorrected errors) ÷ minutes. Each error cancels one word.\n\nIf the time is in seconds, change it to minutes first: 30 seconds = 0.5 minutes."),
  gen(r, level, p = {}) {
    const mode = p.mode || "gross", big = !!p.big;
    let secs, wpm, errors = 0, chars;
    if (mode === "gross") {
      secs = L(level, [[60], [60, 120], [120, 180, 240, 300], [30, 90, 120], [45, 75, 90, 150]]);
      secs = r.pick(secs);
      const [lo, hi] = L(level, [[5, 15], [8, 20], [10, 30], [15, 40], [20, 60]]);
      wpm = r.int(lo, hi);
      for (let i = 0; i < 60 && (wpm * secs) % 12 !== 0; i++) wpm = r.int(lo, hi);
      if ((wpm * secs) % 12 !== 0) wpm = 12 * Math.max(1, Math.round(lo / 12));
      chars = wpm * secs / 12;
    } else {
      secs = r.pick(L(level, [[60], [60, 120], [120, 180], [180, 240, 300], [30, 90, 150]]));
      const [lo, hi] = big ? L(level, [[30, 50], [35, 60], [40, 70], [45, 80], [50, 90]]) : L(level, [[8, 20], [10, 25], [12, 30], [15, 40], [20, 50]]);
      wpm = r.int(lo, hi);
      if (secs % 60 !== 0 && wpm % 2) wpm += 1;
      const ePerMin = r.int(1, L(level, [3, 4, 5, 5, 6]));
      errors = Math.max(1, Math.round(ePerMin * secs / 60));
      // words typed (gross) = net * t + errors, must be a whole number
      const grossWords = wpm * secs / 60 + errors;
      chars = grossWords * 5;
    }
    const mins = secs / 60;
    const tTxt = secs % 60 === 0 ? `${mins} minute${mins === 1 ? "" : "s"}` : `${secs} seconds`;
    const minTxt = String(mins);
    const wordsTyped = chars / 5;
    const steps = [];
    if (secs % 60) steps.push(`Time in minutes: ${secs} ÷ 60 = ${minTxt} minutes.`);
    steps.push(`Standard words: ${chars} ÷ 5 = ${wordsTyped} words.`);
    if (mode !== "gross") steps.push(`Take away errors: ${wordsTyped} − ${errors} = ${wordsTyped - errors} words.`);
    steps.push(`Divide by the time: ${wordsTyped - errors} ÷ ${minTxt} = **${wpm} WPM**.`);
    const who = r.pick(["Ana", "Leo", "Priya", "Sam", "Jun", "Rosa", "Kofi", "Mei"]);
    return {
      q: mode === "gross"
        ? `${who} typed **${chars} characters** (including spaces) in **${tTxt}**. Using 5 characters = 1 word, what is ${who}'s typing speed in words per minute?`
        : `In a typing test, ${who} typed **${chars} characters** in **${tTxt}** and left **${errors} uncorrected error${errors === 1 ? "" : "s"}**. What is ${who}'s **net** speed in words per minute? (5 characters = 1 word; each error takes off one word.)`,
      a: num(wpm), unit: "WPM", prompt: "WPM =",
      hints: [`First change characters to words: divide by 5.${secs % 60 ? " Change seconds to minutes too." : ""}`,
        mode === "gross" ? `${chars} ÷ 5 = ${wordsTyped} words. Now divide by the number of minutes.` : `${chars} ÷ 5 = ${wordsTyped} words. Subtract the errors, then divide by the minutes.`],
      steps, data: { mode, chars, secs, errors },
    };
  },
};

/* ===================================================== TYPING: accuracy % */
G["sk.accuracy"] = {
  lesson: "**Accuracy** tells you what fraction of your keystrokes were correct, written as a percentage.\n\nAccuracy = correct keystrokes ÷ total keystrokes × 100. If you typed 200 characters with 6 mistakes, 194 were right, and 194 ÷ 200 × 100 = 97%.\n\nWorking backwards also helps: at 95% accuracy, 5% of keystrokes are errors, so 400 keystrokes would contain 20 errors.\n\nMost typing coaches suggest aiming for 95% or better before trying to type faster.",
  gen(r, level) {
    const who = r.pick(["Ana", "Leo", "Priya", "Sam", "Jun", "Rosa", "Kofi", "Mei"]);
    const pickAcc = (T, lo) => { const ok = []; for (let a = lo; a <= 99; a++) if ((T * (100 - a)) % 100 === 0) ok.push(a); return r.pick(ok); };
    if (level <= 4) {
      const T = r.pick(L(level, [[10, 20], [20, 25, 50], [100, 200, 250, 400, 500], [200, 300, 400, 500, 600]]));
      const acc = pickAcc(T, L(level, [50, 70, 80, 85]));
      const E = T * (100 - acc) / 100;
      if (level <= 3) {
        return {
          q: `${who} typed **${T}** keystrokes and made **${E}** mistake${E === 1 ? "" : "s"}. What was ${who}'s accuracy?`,
          a: num(acc), unit: "%", prompt: "Accuracy =",
          hints: ["Find the number of correct keystrokes first.", `${T} − ${E} = ${T - E} correct. Now find what percent ${T - E} is of ${T}.`],
          steps: [`Correct keystrokes: ${T} − ${E} = ${T - E}.`, `Accuracy = ${T - E} ÷ ${T} × 100 = **${acc}%**.`],
          data: { mode: "acc", T, E },
        };
      }
      return {
        q: `${who} typed **${T}** keystrokes with **${acc}%** accuracy. How many mistakes did ${who} make?`,
        a: num(E), unit: "mistakes",
        hints: [`If ${acc}% were correct, then ${100 - acc}% were mistakes.`, `Find ${100 - acc}% of ${T}.`],
        steps: [`Mistakes: 100% − ${acc}% = ${100 - acc}% of the keystrokes.`, `${100 - acc}% of ${T} = ${T} × ${100 - acc} ÷ 100 = **${E}**.`],
        data: { mode: "err", T, acc },
      };
    }
    const T = r.pick([200, 300, 400, 500]);
    const acc = pickAcc(T, 85), E = T * (100 - acc) / 100;
    let t1 = 10 * r.int(4, T / 10 - 4), e1 = r.int(Math.max(0, E - (T - t1)), Math.min(E, t1));
    const t2 = T - t1, e2 = E - e1;
    return {
      q: `${who} did two typing drills. Drill 1: **${t1}** keystrokes, **${e1}** mistakes. Drill 2: **${t2}** keystrokes, **${e2}** mistakes. What was ${who}'s accuracy over **both drills together**?`,
      a: num(acc), unit: "%", prompt: "Accuracy =",
      hints: ["Don't average the two percentages: add up all the keystrokes and all the mistakes first.", `Total: ${T} keystrokes and ${E} mistakes.`],
      steps: [`Total keystrokes: ${t1} + ${t2} = ${T}. Total mistakes: ${e1} + ${e2} = ${E}.`, `Correct: ${T} − ${E} = ${T - E}.`, `Accuracy = ${T - E} ÷ ${T} × 100 = **${acc}%**.`],
      data: { mode: "combo", t1, e1, t2, e2 },
    };
  },
};

/* ========================================================== SKILLS: calendar */
G["sk.calendar"] = {
  lesson: (p = {}) => ({
    dayAfter: "There are **7 days** in a week, and they always go in the same order: Sunday, Monday, Tuesday, Wednesday, Thursday, Friday, Saturday. Then the week starts again with Sunday.\n\nTo find the day **after**, move one step forward in the list. To find the day **before**, move one step back.\n\nFor several days later, count forward one day at a time. Every 7 days you land on the same day again.",
    weekday: "A calendar shows one month. Each **column** is a day of the week, and each **row** is one week.\n\nTo find the day of the week for a date, find the date's box and look straight up to the top of its column.\n\nDates in the same column are 7 apart: if the 3rd is a Monday, so are the 10th, 17th and 24th. That trick also helps you find dates in the next month.",
    span: "To count the days **from** one date **to** another, count how many days you move forward (do not count the starting day).\n\nIn the same month, subtract: from the 5th to the 23rd is 23 − 5 = 18 days.\n\nAcross months, count the days left in the first month, add the full months in between, then add the date in the last month. Remember: April, June, September and November have 30 days; February has 28 (29 in a leap year); the rest have 31.",
  }[p.mode] || "Calendars help you plan."),
  gen(r, level, p = {}) {
    const mode = p.mode || "weekday";
    if (mode === "dayAfter") {
      const s = r.int(0, 6);
      const delta = L(level, [1, -1, r.pick([2, 3]), r.pick([-2, -3, 4, 5]), r.pick([8, 9, 10, 12, 15])]);
      const ans = ((s + delta) % 7 + 7) % 7;
      const qtxt = delta === 1 ? `What day comes **after ${DAYS[s]}**?` : delta === -1 ? `What day comes **before ${DAYS[s]}**?`
        : delta > 0 ? `Today is **${DAYS[s]}**. What day will it be in **${delta} days**?` : `Today is **${DAYS[s]}**. What day was it **${-delta} days ago**?`;
      const wr = [-1, 1, 2, -2, 3].map((d) => DAYS[((ans + d) % 7 + 7) % 7]);
      return mc(r, {
        q: qtxt, correct: DAYS[ans], wrongs: wr, n: level <= 2 ? 3 : 4,
        hints: ["Say the days of the week in order: Sunday, Monday, Tuesday, Wednesday, Thursday, Friday, Saturday.",
          Math.abs(delta) >= 7 ? `${Math.abs(delta)} days is 7 days (same day again) plus ${Math.abs(delta) % 7} more.` : `Count ${Math.abs(delta)} step${Math.abs(delta) === 1 ? "" : "s"} ${delta > 0 ? "forward" : "back"} from ${DAYS[s]}.`],
        steps: [Math.abs(delta) >= 7 ? `${Math.abs(delta)} = 7 + ${Math.abs(delta) - 7}; after 7 days it is ${DAYS[s]} again.` : `Start at ${DAYS[s]}.`,
          `Count ${delta > 0 ? "forward" : "back"}: the answer is **${DAYS[ans]}**.`],
        data: { mode, s, delta },
      });
    }
    const year = r.int(2025, 2028), month = r.int(1, 12), n = daysIn(year, month);
    if (mode === "weekday") {
      const vis = { type: "study-calendar", year, month };
      if (level <= 3) {
        const d = level === 1 ? r.int(1, 7) : level === 2 ? r.int(8, 14) : r.int(15, n);
        const w = dowOf(year, month, d);
        return mc(r, {
          q: `Look at the calendar. What day of the week is **${MONTHS[month - 1]} ${d}**?`, correct: DAYS[w],
          wrongs: [1, -1, 2, -2, 3].map((k) => DAYS[(w + k + 7) % 7]), n: 4, visual: vis,
          hints: [`Find the box with ${d} in it.`, "Look straight up that column to the day name at the top."],
          steps: [`The ${th(d)} is in the ${DAYS[w]} column.`, `So ${MONTHS[month - 1]} ${d} is a **${DAYS[w]}**.`],
          data: { mode, year, month, d, ask: "dow" },
        });
      }
      if (level === 4) {
        const w = r.int(0, 6), k = r.int(2, 4);
        const first = 1 + ((w - dowOf(year, month, 1) + 7) % 7), d = first + 7 * (k - 1);
        return {
          q: `Look at the calendar. What is the date of the **${ORD[k - 1]} ${DAYS[w]}** in ${MONTHS[month - 1]}?`,
          a: num(d), visual: vis, prompt: "Date:",
          hints: [`Find the ${DAYS[w]} column.`, `The first ${DAYS[w]} is the ${th(first)}. Each next one is 7 days later.`],
          steps: [`First ${DAYS[w]}: the ${th(first)}.`, ...Array.from({ length: k - 1 }, (_, i) => `${cap(ORD[i + 1])}: ${first + 7 * i} + 7 = ${first + 7 * (i + 1)}.`), `Answer: **${d}**.`],
          data: { mode, year, month, w, k, ask: "nth" },
        };
      }
      const nm = month === 12 ? 1 : month + 1, ny = month === 12 ? year + 1 : year;
      const w = dowOf(ny, nm, 1), lastW = dowOf(year, month, n);
      return mc(r, {
        q: `The calendar shows ${MONTHS[month - 1]} ${year}. What day of the week will **${MONTHS[nm - 1]} 1** be?`, correct: DAYS[w],
        wrongs: [1, -1, 2, -2, 3].map((k) => DAYS[(w + k + 7) % 7]), n: 4, visual: vis,
        hints: [`Find the last day of ${MONTHS[month - 1]} on the calendar (the ${th(n)}).`, "The 1st of the next month is the very next day."],
        steps: [`${MONTHS[month - 1]} ${n} is a ${DAYS[lastW]}.`, `The next day, ${MONTHS[nm - 1]} 1, is a **${DAYS[w]}**.`],
        data: { mode, year, month, ask: "next1" },
      });
    }
    // span
    const m1 = level <= 2 ? month : r.int(1, level === 5 ? 9 : 11);
    const gap = level <= 2 ? 0 : level <= 4 ? 1 : r.int(2, 3);
    const m2 = Math.min(12, m1 + gap);
    let d1, d2;
    if (m1 === m2) { d1 = r.int(1, level === 1 ? 12 : 18); d2 = r.int(d1 + 3, daysIn(year, m1)); }
    else { d1 = r.int(5, daysIn(year, m1)); d2 = r.int(1, 25); }
    const y = level === 5 && r.chance(0.5) ? 2028 : year;
    const days = Math.round((Date.UTC(y, m2 - 1, d2) - Date.UTC(y, m1 - 1, d1)) / 86400000);
    const steps = [];
    if (m1 === m2) steps.push(`Same month: ${d2} − ${d1} = **${days}** days.`);
    else {
      const left = daysIn(y, m1) - d1;
      steps.push(`Days left in ${MONTHS[m1 - 1]}: ${daysIn(y, m1)} − ${d1} = ${left}.`);
      const mid = [];
      for (let m = m1 + 1; m < m2; m++) mid.push(daysIn(y, m));
      mid.forEach((dd, i) => steps.push(`All of ${MONTHS[m1 + i]}: ${dd} days.`));
      steps.push(`Days into ${MONTHS[m2 - 1]}: ${d2}.`);
      steps.push(`Total: ${[left, ...mid, d2].join(" + ")} = **${days}** days.`);
    }
    return {
      q: `How many days is it from **${MONTHS[m1 - 1]} ${d1}** to **${MONTHS[m2 - 1]} ${d2}**, ${y}? (Count the days you move forward; don't count the starting day.)`,
      a: num(days), unit: "days",
      hints: [m1 === m2 ? "Both dates are in the same month, so subtract." : `Count the days left in ${MONTHS[m1 - 1]} first (it has ${daysIn(y, m1)} days).`,
        m1 === m2 ? `${d2} − ${d1}` : "Then add any whole months in between and the date in the last month."],
      steps, data: { mode, y, m1, d1, m2, d2 },
    };
  },
};

/* ===================================================== SKILLS: schedule blocks */
const ACTIVITIES = ["reading", "maths practice", "a snack break", "spelling practice", "piano practice", "a science project", "a walk outside", "tidying the desk", "flashcard review", "writing a story"];
const fmtTime = (t) => { const h = Math.floor(t / 60) % 12 || 12, m = t % 60; return `${h}:${String(m).padStart(2, "0")}`; };
G["sk.schedule"] = {
  lesson: "A **schedule** breaks time into blocks, one block for each activity. When the blocks follow one another with no gaps, the finish time is the start time plus all the block lengths.\n\nAdd the minutes one block at a time. When the minutes reach 60, that is one more hour: 3:45 plus 30 minutes is 4:15.\n\nAnother way: add up all the minutes first (for example 20 + 35 + 10 = 65 minutes = 1 hour 5 minutes), then add that to the start time.",
  gen(r, level, p = {}) {
    const blocks = Math.min(p.maxBlocks || 4, L(level, [1, 2, 2, 3, 4]));
    const step = Math.max(p.minStep || 5, L(level, [30, 15, 15, 5, 5]));
    const start = 60 * r.int(1, 8) + step * r.int(0, 60 / step - 1);
    const acts = r.sample(ACTIVITIES, blocks);
    const durs = acts.map(() => step * r.int(Math.max(1, Math.ceil(10 / step)), Math.max(1, Math.floor(60 / step))));
    const end = start + sum(durs);
    const steps = [`Start at ${fmtTime(start)}.`];
    let t = start;
    acts.forEach((a, i) => { steps.push(`${cap(a)}: ${fmtTime(t)} + ${durs[i]} min = ${fmtTime(t + durs[i])}.`); t += durs[i]; });
    steps.push(`You finish at **${fmtTime(end)}**.`);
    return {
      q: `You start at **${fmtTime(start)}** and do ${blocks === 1 ? "this activity" : "these activities in order, with no gaps"}. What time do you finish?`,
      a: { kind: "time", h: Math.floor(end / 60) % 12 || 12, m: end % 60 }, keypad: "time",
      visual: { type: "table", head: ["Activity", "Time"], rows: acts.map((a, i) => [cap(a), `${durs[i]} min`]) },
      hints: [`Add up the minutes: ${durs.join(" + ")} = ${sum(durs)} minutes.`, `${sum(durs) >= 60 ? `${sum(durs)} minutes = ${Math.floor(sum(durs) / 60)} h ${sum(durs) % 60} min. ` : ""}Add that to ${fmtTime(start)}.`],
      steps, data: { start, durs },
    };
  },
};

/* ================================================== SKILLS: backward planning */
const TASKS = ["research the topic", "check the sources", "make notes", "write a draft", "build the model", "make the poster", "edit and proofread", "practise the talk"];
G["sk.backPlan"] = {
  lesson: "**Backward planning** starts from the deadline and works back to today. It answers the question: *when must I start?*\n\nList the tasks in order and how many days each needs. Then begin at the last working day before the due date and count back through the tasks, last task first.\n\nIf you only work on school days, skip Saturdays and Sundays as you count. The day you land on is your start date. Starting earlier than that gives you a safety buffer for surprises.",
  gen(r, level, p = {}) {
    const weekdays = !!p.weekdays;
    const nT = Math.min(p.maxTasks || 3, L(level, [1, 2, 2, 3, p.maxTasks >= 4 ? 4 : 3]));
    const [lo, hi] = L(level, [[1, 3], [1, 3], [2, 4], [2, 4], [2, 4]]);
    let year, month, due, names, days, work;
    for (let tries = 0; tries < 40; tries++) {
      year = r.int(2025, 2028); month = r.int(1, 12);
      names = r.sample(TASKS, nT).sort((a, b) => TASKS.indexOf(a) - TASKS.indexOf(b)); days = names.map(() => r.int(lo, hi));
      const n = daysIn(year, month), total = sum(days);
      due = r.int(Math.min(n, total + (weekdays ? Math.ceil(total * 0.5) + 4 : 3)), n);
      work = [];
      for (let d = due - 1; d >= 1 && work.length < total; d--) { const w = dowOf(year, month, d); if (!weekdays || (w !== 0 && w !== 6)) work.unshift(d); }
      if (work.length === total) break;
      work = null;
    }
    if (!work) { // safe fallback: one short task late in a month
      year = 2026; month = 3; names = ["make notes"]; days = [2]; due = 27; work = [];
      for (let d = 26; d >= 1 && work.length < 2; d--) { const w = dowOf(year, month, d); if (!weekdays || (w !== 0 && w !== 6)) work.unshift(d); }
    }
    const start = work[0];
    const steps = [`Last ${weekdays ? "school " : ""}day before the due date: ${MONTHS[month - 1]} ${work[work.length - 1]}.`];
    let idx = work.length;
    for (let i = nT - 1; i >= 0; i--) {
      const seg = work.slice(idx - days[i], idx); idx -= days[i];
      steps.push(`${cap(names[i])} (${days[i]} day${days[i] > 1 ? "s" : ""}): ${seg.map(th).join(", ")}.`);
    }
    steps.push(`So you must start on **${MONTHS[month - 1]} ${start}**.`);
    return {
      q: `A project is due on **${DAYS[dowOf(year, month, due)]}, ${MONTHS[month - 1]} ${due}**. You will work ${weekdays ? "only on **school days** (Monday to Friday)" : "**every day**, weekends included"}, one task at a time, and finish the day **before** it is due.\n\n${names.map((t, i) => `${i + 1}. ${cap(t)}: ${days[i]} day${days[i] > 1 ? "s" : ""}`).join("\n")}\n\nOn what date in ${MONTHS[month - 1]} must you start?`,
      a: num(start), prompt: "Date:", visual: { type: "study-calendar", year, month, highlight: [due], marks: { [due]: "Due" } },
      hints: [`Total work: ${days.join(" + ")} = ${sum(days)} ${weekdays ? "school " : ""}days.`, `Start at the last ${weekdays ? "school day" : "day"} before the ${th(due)} and count back ${sum(days)} ${weekdays ? "school days, skipping weekends" : "days"} (that first day counts as day 1).`],
      steps, data: { year, month, due, days, weekdays },
    };
  },
};

/* ===================================================== SKILLS: spaced repetition */
G["sk.spaced"] = {
  lesson: "Memories fade quickly at first and then more slowly. **Spaced repetition** uses this: you review something just as you are starting to forget it, and each review makes the memory last longer.\n\nSo the gaps between reviews **grow**. A common plan doubles the gap each time: review 1 day after learning, then 2 days later, then 4, then 8.\n\nTo find the day of a review, add the gaps one at a time to the day you learned it. Spreading practice out like this beats cramming the same total time into one night.",
  gen(r, level, p = {}) {
    const f = level === 5 ? r.pick([2, 3]) : 2;
    const g0 = L(level, [1, 1, r.int(1, 2), r.int(1, 3), r.int(1, 2)]);
    const start = level === 1 ? r.int(1, 3) : r.int(1, 6);
    const reviews = [];
    let d = start, gap = g0;
    for (let i = 0; i < 12; i++) { d += gap; reviews.push({ day: d, gap }); gap *= f; }
    const intro = `You learn a new set of facts on **day ${start}**. Your first review is **${g0} day${g0 > 1 ? "s" : ""}** later, and after that each gap is **${f === 2 ? "double" : "three times"}** the one before.`;
    if (p.mode === "count") {
      const k = L(level, [3, 4, 4, 5, 5]) + (f === 3 ? -1 : 0);
      const D = reviews[k - 1].day + r.int(0, reviews[k].day - reviews[k - 1].day - 1);
      const cnt = reviews.filter((x) => x.day <= D).length;
      return {
        q: `${intro} How many reviews will you have done by the end of **day ${D}**?`, a: num(cnt), unit: "reviews",
        hints: ["List the review days by adding each gap.", `Gaps: ${reviews.slice(0, k + 1).map((x) => x.gap).join(", ")}, …`],
        steps: [...reviews.slice(0, k + 1).map((x, i) => `Review ${i + 1}: day ${x.day - x.gap} + ${x.gap} = day ${x.day}${x.day > D ? ` (after day ${D})` : ""}.`), `Reviews on or before day ${D}: **${cnt}**.`],
        data: { mode: "count", start, g0, f, D },
      };
    }
    const k = L(level, [r.int(2, 3), r.int(3, 4), 4, r.int(4, 5), f === 3 ? r.int(3, 4) : r.int(5, 6)]);
    return {
      q: `${intro} On what day is **review number ${k}**?`, a: num(reviews[k - 1].day), prompt: "Day",
      hints: [`The gaps are ${reviews.slice(0, k).map((x) => x.gap).join(", ")}.`, `Add the gaps to day ${start} one at a time.`],
      steps: [...reviews.slice(0, k).map((x, i) => `Review ${i + 1}: day ${x.day - x.gap} + ${x.gap} = day ${x.day}.`), `Review ${k} is on **day ${reviews[k - 1].day}**.`],
      data: { mode: "day", start, g0, f, k },
    };
  },
};

/* ===================================================== SKILLS: time maths */
G["sk.timeMath"] = {
  lesson: (p = {}) => ({
    pomodoro: "The **focus-block** method (often called Pomodoro) alternates work and rest: for example 25 minutes of focused work, then a 5-minute break, then repeat.\n\nIf you do n work blocks, there are only n − 1 breaks *between* them. So 3 blocks of 25 minutes with 5-minute breaks take 3 × 25 + 2 × 5 = 85 minutes.\n\nTo see how many blocks fit in a time, add one work block and one break as a pair and see how many pairs fit, remembering the last block needs no break after it.",
    week: "A weekly study plan adds up the time for each day. If you study the same amount every weekday, multiply by 5; for the two weekend days, multiply by 2.\n\nTotal = 5 × (weekday minutes) + 2 × (weekend minutes).\n\nTo change minutes to hours, divide by 60. To find how long each weekday must be for a weekly target, take away the weekend time and share the rest by 5.",
    exam: "In a timed exam, a good plan shares the time out by **marks**. First set aside time for reading the paper and checking at the end.\n\nMinutes per mark = (exam minutes − reading − checking) ÷ total marks.\n\nThen a question worth k marks should get about k × (minutes per mark). If you go far over, move on and come back later.",
    credit: "College courses are measured in **credit hours**: roughly one hour in class per week for each credit.\n\nA common planning rule says you need 2 to 3 hours of study outside class per credit hour each week. With a 3-credit course and a rule of 2 hours per credit, that is 3 hours in class plus 6 hours of study = 9 hours a week.\n\nAdding up all your courses this way shows whether your timetable is realistic alongside work and rest.",
  }[p.mode] || "Plan your time with maths."),
  gen(r, level, p = {}) {
    const mode = p.mode || "pomodoro";
    if (mode === "pomodoro") {
      const W = r.pick(L(level, [[20, 25, 30], [25, 30], [25, 30], [25, 30, 45, 50], [25, 30, 45, 50]])), B = r.pick(level <= 2 ? [5] : [5, 10]);
      if (level <= 2) {
        const n = r.int(level + 1, level + 2), tot = n * W + (n - 1) * B;
        return {
          q: `You plan **${n}** focus blocks of **${W} minutes**, with a **${B}-minute** break between blocks (no break after the last one). How many minutes does the whole session take?`,
          a: num(tot), unit: "minutes",
          hints: [`${n} blocks have ${n - 1} breaks between them.`, `${n} × ${W} + ${n - 1} × ${B}`],
          steps: [`Work: ${n} × ${W} = ${n * W} min.`, `Breaks: ${n - 1} × ${B} = ${(n - 1) * B} min.`, `Total: ${n * W} + ${(n - 1) * B} = **${tot}** minutes.`],
          data: { mode, kind: "total", n, W, B },
        };
      }
      const T = 5 * r.int(L(level, [0, 0, 18, 24, 36]), L(level, [0, 0, 36, 48, 72]));
      const s = Math.floor((T + B) / (W + B));
      return {
        q: `You have **${T} minutes** to study. You work in **${W}-minute** focus blocks with a **${B}-minute** break between blocks. How many **full** focus blocks can you fit?`,
        a: num(s), unit: "blocks",
        hints: [`A block plus a break takes ${W + B} minutes, but the last block needs no break.`, `Try counting: ${W}, ${W + B + W}, ${2 * (W + B) + W}, … minutes for 1, 2, 3 blocks.`],
        steps: [`${s} block${s > 1 ? "s" : ""} take ${s} × ${W} + ${s - 1} × ${B} = ${s * W + (s - 1) * B} minutes, which fits in ${T}.`, `${s + 1} blocks would take ${(s + 1) * W + s * B} minutes, which is too long.`, `Answer: **${s}** blocks.`],
        data: { mode, kind: "fit", T, W, B },
      };
    }
    if (mode === "week") {
      if (level <= 2) {
        const a = 5 * r.int(2, 8), b = level === 1 ? 0 : 5 * r.int(2, 12), tot = 5 * a + 2 * b;
        return {
          q: `You study **${a} minutes** each weekday (Monday to Friday)${b ? ` and **${b} minutes** on each weekend day` : " and rest at the weekend"}. How many minutes do you study in a week?`,
          a: num(tot), unit: "minutes",
          hints: ["There are 5 weekdays and 2 weekend days.", b ? `5 × ${a} + 2 × ${b}` : `5 × ${a}`],
          steps: [`Weekdays: 5 × ${a} = ${5 * a}.`, ...(b ? [`Weekend: 2 × ${b} = ${2 * b}.`] : []), `Total: **${tot}** minutes.`],
          data: { mode, kind: "minutes", a, b },
        };
      }
      let a, b, tot;
      for (let i = 0; i < 100; i++) { a = 5 * r.int(level === 3 ? 4 : 6, level === 3 ? 12 : 18); b = 5 * r.int(0, 18); tot = 5 * a + 2 * b; if (tot % 60 === 0) break; }
      if (tot % 60 !== 0) { a = 60; b = 30; tot = 360; }
      const H = tot / 60;
      if (level <= 4) {
        return {
          q: `You study **${a} minutes** each weekday and **${b} minutes** on each weekend day. How many **hours** is that per week?`,
          a: num(H), unit: "hours",
          hints: ["Find the total minutes first: 5 weekdays and 2 weekend days.", `Then divide by 60.`],
          steps: [`5 × ${a} + 2 × ${b} = ${5 * a} + ${2 * b} = ${tot} minutes.`, `${tot} ÷ 60 = **${H}** hours.`],
          data: { mode, kind: "hours", a, b },
        };
      }
      return {
        q: `Your goal is **${H} hours** of study per week. You will study **${b} minutes** on each weekend day. How many minutes must you study on **each weekday** (the same every day)?`,
        a: num(a), unit: "minutes",
        hints: [`Change ${H} hours to minutes and take away the weekend time.`, `${H * 60} − 2 × ${b} = ${tot - 2 * b}; share that by 5 weekdays.`],
        steps: [`${H} hours = ${H * 60} minutes.`, `Weekend: 2 × ${b} = ${2 * b} minutes, leaving ${tot - 2 * b}.`, `${tot - 2 * b} ÷ 5 = **${a}** minutes per weekday.`],
        data: { mode, kind: "solve", H, b },
      };
    }
    if (mode === "exam") {
      const pm = r.int(1, L(level, [1, 2, 2, 3, 3])), T = 10 * r.int(L(level, [2, 3, 3, 4, 4]), L(level, [4, 5, 6, 8, 10]));
      const R2 = 5 * r.int(1, 3), R1 = level === 5 ? 5 * r.int(1, 2) : 0, M = R1 + pm * T + R2;
      const setAside = R1 ? `**${R1} minutes** reading the paper and **${R2} minutes** checking at the end` : `**${R2} minutes** for checking at the end`;
      if (level <= 2) {
        return {
          q: `An exam lasts **${M} minutes** and has **${T} marks**. You keep ${setAside}. How many minutes should you spend per mark?`,
          a: num(pm), unit: "min per mark",
          hints: [`Take away the checking time: ${M} − ${R2}.`, `Share the rest by ${T} marks.`],
          steps: [`Time for questions: ${M} − ${R2} = ${M - R2} minutes.`, `${M - R2} ÷ ${T} = **${pm}** minute${pm > 1 ? "s" : ""} per mark.`],
          data: { mode, kind: "perMark", M, T, R1, R2 },
        };
      }
      const k = r.int(3, 12), ans = k * pm;
      return {
        q: `An exam lasts **${M} minutes** and has **${T} marks**. You keep ${setAside}. Sharing the rest of the time fairly by marks, how many minutes should a **${k}-mark** question get?`,
        a: num(ans), unit: "minutes",
        hints: [`Time for questions: ${M} − ${R1 ? `${R1} − ` : ""}${R2} = ${pm * T} minutes.`, `Minutes per mark: ${pm * T} ÷ ${T} = ${pm}. Multiply by ${k}.`],
        steps: [`Question time: ${pm * T} minutes.`, `Per mark: ${pm * T} ÷ ${T} = ${pm}.`, `${k} marks × ${pm} = **${ans}** minutes.`],
        data: { mode, kind: "question", M, T, R1, R2, k },
      };
    }
    // credit
    const H = r.pick([2, 3]), nC = L(level, [1, 2, 3, 4, 5]);
    const credits = Array.from({ length: nC }, () => r.pick([1, 2, 3, 3, 4]));
    const withClass = level >= 3, C = sum(credits), tot = C * H + (withClass ? C : 0);
    return {
      q: `Planning rule: **${H} hours** of study outside class per week for every credit hour${withClass ? ", plus 1 hour in class per credit" : ""}. You take ${nC === 1 ? `one course worth **${credits[0]} credits**` : `courses worth **${credits.join(", ")}** credits`}. How many hours per week ${withClass ? "in total (class + study)" : "of study outside class"} is that?`,
      a: num(tot), unit: "hours",
      hints: [`Total credits: ${credits.join(" + ")} = ${C}.`, withClass ? `Each credit needs ${H} + 1 = ${H + 1} hours.` : `Each credit needs ${H} hours.`],
      steps: [`Credits: ${C}.`, withClass ? `${C} × (${H} + 1) = **${tot}** hours per week.` : `${C} × ${H} = **${tot}** hours per week.`],
      data: { mode, kind: "credit", H, credits, withClass },
    };
  },
};

/* ============================================ TESTS: process of elimination */
G["sk.elimination"] = {
  lesson: "On a multiple-choice question you can often **eliminate** wrong answers without doing the whole calculation.\n\n**Last-digit check:** the last digit of a product depends only on the last digits of the numbers. For 47 × 6, 7 × 6 = 42, so the answer must end in **2**.\n\n**Estimate check:** round to find a range. 47 is between 40 and 50, so 47 × 6 is between 240 and 300.\n\nCross out every choice that fails a check. If only one choice survives, it must be right; if two survive, you have at least doubled your chance and can work out the rest.",
  gen(r, level, p = {}) {
    const multi = p.mode === "multi";
    const R = multi ? L(level, [[[12, 99], [3, 9]], [[101, 499], [3, 9]], [[12, 49], [12, 49]], [[21, 99], [21, 99]], [[101, 299], [12, 49]]])
      : L(level, [[[11, 19], [2, 5]], [[12, 49], [2, 9]], [[21, 99], [3, 9]], [[101, 299], [2, 6]], [[12, 39], [11, 19]]]);
    const pickN = ([lo, hi]) => { let v; for (let i = 0; i < 50; i++) { v = r.int(lo, hi); if (v % 10) break; } return v % 10 ? v : v + 1; };
    const a = pickN(R[0]), b = pickN(R[1]), c = a * b;
    const f10 = (x) => Math.floor(x / 10) * 10, c10 = (x) => Math.ceil(x / 10) * 10;
    const lo = b < 10 ? f10(a) * b : f10(a) * f10(b), hi = b < 10 ? c10(a) * b : c10(a) * c10(b), d = c % 10;
    const X = [], Y = [], Z = [];
    for (let k = 1; k <= 9; k++) for (const s of [1, -1]) { const v = c + s * k; if (v % 10 !== d && v > 0) X.push(v); }
    for (let j = 0; j < 4; j++) { Y.push(hi + d + 10 * j + (d === 0 ? 10 : 0)); const v = lo - (10 - d) % 10 - 10 * (j + (d === 0 ? 1 : 0)); if (v > 0 && v < lo) Y.push(v); }
    for (let j = 1; j * 10 < hi - lo; j++) for (const s of [1, -1]) { const v = c + s * 10 * j; if (v > lo && v < hi) Z.push(v); }
    const wantX = multi ? r.int(1, 2) : r.int(1, 2), wantY = (multi ? 4 : 3) - wantX - (multi && level >= 3 && Z.length ? 1 : 0);
    const opts = [c, ...r.sample(X, wantX), ...r.sample([...new Set(Y)], wantY), ...(multi && level >= 3 && Z.length ? [r.pick(Z)] : [])];
    r.shuffle(opts);
    const elim = opts.map((v, i) => (v % 10 !== d || v < lo || v > hi ? i : -1)).filter((i) => i >= 0);
    const checks = [`Last digit: ${a % 10} × ${b % 10} = ${(a % 10) * (b % 10)}, so the answer ends in **${d}**.`,
      `Estimate: ${b < 10 ? `${f10(a)} × ${b} = ${lo} and ${c10(a)} × ${b} = ${hi}` : `${f10(a)} × ${f10(b)} = ${lo} and ${c10(a)} × ${c10(b)} = ${hi}`}, so it is between **${lo}** and **${hi}**.`];
    const why = opts.map((v) => `${v}: ${v % 10 !== d ? `ends in ${v % 10}, not ${d} ✗` : v < lo || v > hi ? `outside ${lo}–${hi} ✗` : "passes both checks ✓"}`);
    const hints = ["Check the last digit: multiply just the last digits of the two numbers.", "Then estimate by rounding to tens to get a low and a high limit."];
    if (!multi) {
      const index = opts.indexOf(c);
      return {
        q: `Without working out the whole answer, use a **last-digit check** and an **estimate** to find the only choice that can be right.\n\n$${a} \\times ${b} = ?$`,
        choices: opts.map(String), a: { kind: "choice", index }, keypad: "choice", hints,
        steps: [...checks, ...why, `Only **${c}** survives.`], data: { a, b, opts, mode: "choice" },
      };
    }
    return {
      q: `Don't work out the exact answer. Using a **last-digit check** and an **estimate** (rounding to tens), select **all** the choices you can **eliminate**.\n\n$${a} \\times ${b} = ?$`,
      choices: opts.map(String), a: { kind: "multi", indices: elim }, hints,
      steps: [...checks, ...why, `Eliminate: ${elim.map((i) => opts[i]).join(", ")}.`], data: { a, b, opts, mode: "multi" },
    };
  },
};

/* ========================================================= THINKING: sequences */
function seqTerms(kind, P, n) {
  const t = [];
  if (kind === "arith") for (let i = 0; i < n; i++) t.push(P.a + i * P.d);
  else if (kind === "geom") for (let i = 0; i < n; i++) t.push(P.a * P.k ** i);
  else if (kind === "halve") for (let i = 0; i < n; i++) t.push(P.a / 2 ** i);
  else if (kind === "alt") { let v = P.a; for (let i = 0; i < n; i++) { t.push(v); v += i % 2 === 0 ? P.d1 : P.d2; } }
  else if (kind === "fib") { t.push(P.a, P.b); while (t.length < n) t.push(t[t.length - 1] + t[t.length - 2]); }
  else if (kind === "square") for (let i = 0; i < n; i++) t.push((P.s + i) ** 2 + P.c);
  else if (kind === "quad") for (let i = 1; i <= n; i++) t.push(P.A * i * i + P.B * i + P.C);
  else if (kind === "affine") { let v = P.a; for (let i = 0; i < n; i++) { t.push(v); v = P.k * v + P.c; } }
  else if (kind === "inter") for (let i = 0; i < n; i++) t.push(i % 2 === 0 ? P.a + (i / 2) * P.d : P.b + ((i - 1) / 2) * P.e);
  return t.slice(0, n);
}
const SEQ_RULE = {
  arith: (P) => `add ${P.d}`, geom: (P) => `multiply by ${P.k}`, halve: () => "halve each term",
  alt: (P) => `alternately ${P.d1 >= 0 ? "add " + P.d1 : "subtract " + -P.d1} and ${P.d2 >= 0 ? "add " + P.d2 : "subtract " + -P.d2}`,
  fib: () => "add the two terms before", square: (P) => `consecutive square numbers${P.c ? (P.c > 0 ? " plus " + P.c : " minus " + -P.c) : ""}`,
  quad: () => "the differences go up by the same amount each time", affine: (P) => `multiply by ${P.k}, then ${P.c >= 0 ? "add " + P.c : "subtract " + -P.c}`,
  inter: () => "two sequences take turns (odd places and even places)",
};
G["sk.sequence"] = {
  lesson: "A **sequence** is a list of numbers that follows a rule. To find the rule, look at how each term changes into the next.\n\nStart by finding the **differences** between neighbouring terms. If they are all the same, the rule is \"add\" (or subtract). If the differences themselves go up steadily, look at the differences of the differences.\n\nIf the numbers grow faster and faster, try dividing: a constant **ratio** means \"multiply\". Other patterns: square numbers (1, 4, 9, 16), adding the two previous terms, or two sequences taking turns.\n\nAlways check that your rule works for **every** term before using it.",
  gen(r, level, p = {}) {
    const set = p.set || "patterns";
    let kind, P, n = 5;
    if (set === "count") {
      if (level <= 4) { const d = L(level, [1, 2, 5, 10]); kind = "arith"; P = { a: d === 5 ? 5 * r.int(0, 6) : d === 10 ? r.int(1, 9) + 10 * r.int(0, 3) : r.int(level === 1 ? 1 : 2, 12), d }; }
      else { kind = "arith"; P = { a: r.int(20, 50), d: -r.pick([1, 2]) }; }
    } else if (set === "patterns") {
      if (level === 1) { kind = "arith"; P = { a: r.int(1, 20), d: r.int(2, 9) }; }
      else if (level === 2) { kind = "arith"; const d = r.int(2, 9); P = { a: d * 6 + r.int(5, 40), d: -d }; }
      else if (level === 3) { kind = "geom"; P = { a: r.int(1, 5), k: r.pick([2, 3]) }; }
      else if (level === 4) { kind = r.pick(["alt", "square"]); P = kind === "alt" ? { a: r.int(1, 15), d1: r.int(3, 9), d2: -r.int(1, 2) } : { s: r.int(1, 4), c: 0 }; n = 6; }
      else { kind = "fib"; P = { a: r.int(1, 4), b: r.int(2, 6) }; n = 6; }
    } else {
      if (level === 1) { if (r.chance()) { kind = "geom"; P = { a: r.int(1, 4), k: r.int(3, 5) }; } else { kind = "halve"; P = { a: r.int(1, 9) * 32 }; } }
      else if (level === 2) { kind = "square"; P = { s: r.int(2, 6), c: r.int(-5, 5) }; }
      else if (level === 3) { kind = "quad"; P = { A: r.int(1, 3), B: r.int(-3, 4), C: r.int(-5, 5) }; }
      else if (level === 4) { kind = "affine"; P = { a: r.int(1, 5), k: r.pick([2, 3]), c: r.pick([-1, 1, 2, 3]) }; if (P.k * P.a + P.c <= P.a) P.c = 2; }
      else { kind = "inter"; P = { a: r.int(1, 9), d: r.int(2, 6), b: r.int(20, 60), e: -r.int(2, 5) }; n = 7; }
    }
    const all = seqTerms(kind, P, n + 1), shown = all.slice(0, n), next = all[n];
    const diffs = shown.slice(1).map((x, i) => x - shown[i]);
    return {
      q: `What number comes next?\n\n$${shown.join(",\\ ")},\\ ?$`, a: num(next),
      hints: [`Find the differences: ${diffs.join(", ")}.`, `Rule: ${SEQ_RULE[kind](P)}.`],
      steps: [`Differences between terms: ${diffs.join(", ")}.`, `The rule is: ${SEQ_RULE[kind](P)}.`, `Next term: **${next}**.`],
      data: { kind, P, shown },
    };
  },
};

/* ===================================================== THINKING: letter / shape pattern */
const PAT_UNITS = [["AB"], ["AAB", "ABB"], ["ABC"], ["AABB", "ABBC"], ["ABCD", "ABAC", "AABC"]];
const PAT_COLORS = ["red", "blue", "green", "yellow", "purple", "orange"], PAT_SHAPES = ["circle", "square", "triangle", "star", "heart"];
G["sk.letterPattern"] = {
  lesson: "A **pattern** is something that repeats over and over, like red, blue, red, blue.\n\nThe part that repeats is called the **core**. Find it by saying the pattern out loud and listening for where it starts again.\n\nWhen you know the core, you can always say what comes next: just keep repeating it!",
  gen(r, level) {
    const unit = r.pick(L(level, PAT_UNITS)).split("");
    const letters = [...new Set(unit)];
    const toks = r.sample(PAT_COLORS, letters.length).map((c, i) => `${c}-${r.pick(PAT_SHAPES)}`);
    const map = Object.fromEntries(letters.map((l, i) => [l, toks[i]]));
    const len = unit.length * 2 + r.int(0, unit.length - 1);
    const shown = Array.from({ length: len }, (_, i) => map[unit[i % unit.length]]);
    const next = map[unit[len % unit.length]];
    const extra = PAT_COLORS.filter((c) => !toks.some((t) => t.startsWith(c + "-"))).map((c) => `${c}-${r.pick(PAT_SHAPES)}`);
    const lab = (t) => t.replace("-", " ");
    return mc(r, {
      q: "What comes next in the pattern?", correct: next, wrongs: [...toks, ...extra], n: 3, label: lab,
      visual: { type: "pattern", items: [...shown, "?"] },
      hints: ["Say the pattern out loud. Where does it start again?", `The part that repeats has ${unit.length} things.`],
      steps: [`The repeating core is: ${unit.map((l) => lab(map[l])).join(", ")}.`, `After the last one comes **${lab(next)}**.`],
      data: { unit: unit.join(""), map, len },
    });
  },
};

/* ====================================================== THINKING: analogies */
const ANALOGIES = [
  ["hot", "cold", "day", "night", ["morning", "sun", "warm"]], ["up", "down", "in", "out", ["on", "under", "inside"]],
  ["puppy", "dog", "kitten", "cat", ["mouse", "milk", "fur"]], ["shoe", "foot", "glove", "hand", ["sock", "winter", "scarf"]],
  ["fish", "swim", "bird", "fly", ["feather", "nest", "sing"]], ["bird", "nest", "bee", "hive", ["honey", "flower", "sting"]],
  ["pen", "write", "knife", "cut", ["fork", "sharp", "kitchen"]], ["hungry", "eat", "tired", "sleep", ["bed", "yawn", "night"]],
  ["page", "book", "brick", "wall", ["paint", "clay", "builder"]], ["teacher", "school", "doctor", "hospital", ["medicine", "nurse", "sick"]],
  ["author", "book", "composer", "music", ["piano", "singer", "concert"]], ["9", "3", "12", "4", ["5", "2", "8"]],
  ["caterpillar", "butterfly", "tadpole", "frog", ["pond", "fish", "egg"]], ["chapter", "novel", "verse", "poem", ["rhyme", "poet", "line"]],
  ["drought", "water", "famine", "food", ["hunger", "farm", "rain"]], ["thermometer", "temperature", "odometer", "distance", ["speed", "car", "wheel"]],
  ["generous", "stingy", "brave", "cowardly", ["bold", "strong", "kind"]], ["prologue", "epilogue", "dawn", "dusk", ["noon", "sunrise", "light"]],
];
G["sk.analogy"] = {
  lesson: "An **analogy** compares two pairs of words that are linked in the same way. Read \"hot is to cold as day is to night\" as: hot and cold are opposites, and day and night are opposites too.\n\nTo solve one, first say the link between the first pair in a sentence: \"A puppy grows up to be a dog.\" Then use the very same sentence on the second pair: \"A kitten grows up to be a ___.\"\n\nCommon links: opposites, part and whole, young and adult, tool and what it does, worker and workplace, cause and effect.",
  gen(r, level, p = {}) {
    const pool = p.tier === "hard" ? ANALOGIES.slice(6) : ANALOGIES.slice(0, 12);
    const [a, b, c, d, w] = pickWindow(r, level, pool);
    const others = ANALOGIES.map((x) => x[3]).filter((x) => x !== d && x !== c);
    const wr = [...w, ...r.shuffle(others)];
    return mc(r, {
      q: `**${a}** is to **${b}** as **${c}** is to ___ ?`, correct: d, wrongs: wr.filter((x) => x !== d), n: L(level, [3, 3, 4, 4, 5]),
      hints: [`Make a sentence that links ${a} and ${b}.`, `Use exactly the same sentence with ${c}.`],
      steps: [`Find the link between **${a}** and **${b}**, then apply it to **${c}**.`, `${a} : ${b} = ${c} : **${d}**.`],
      data: { a, b, c, d },
    });
  },
};

/* ===================================================== THINKING: odd one out */
const CATS = {
  fruits: ["🍎 apple", "🍌 banana", "🍒 cherry", "🍇 grapes", "🍐 pear", "🍑 peach", "🍋 lemon", "🍉 watermelon"],
  animals: ["🐶 dog", "🐱 cat", "🐴 horse", "🐰 rabbit", "🐯 tiger", "🐷 pig", "🐮 cow", "🐸 frog"],
  vehicles: ["🚗 car", "🚌 bus", "🚆 train", "🚲 bicycle", "🚚 truck", "⛵ boat", "✈️ plane"],
  instruments: ["🥁 drum", "🎸 guitar", "🎺 trumpet", "🎻 violin", "🎹 piano"],
  colours: ["🔴 red", "🔵 blue", "🟢 green", "🟡 yellow", "🟣 purple"],
  mammals: ["whale", "bat", "dolphin", "mouse", "bear", "kangaroo"], birds: ["penguin", "ostrich", "eagle", "owl", "parrot", "flamingo"],
  planets: ["Mars", "Venus", "Jupiter", "Saturn", "Mercury", "Neptune"], notPlanets: ["the Sun", "the Moon", "a comet"],
  vegetables: ["carrot", "potato", "onion", "spinach", "celery", "cabbage"],
};
const CAT_NAME = { fruits: "fruits", animals: "animals", vehicles: "vehicles", instruments: "musical instruments", colours: "colours", mammals: "mammals", birds: "birds", planets: "planets", notPlanets: "not planets", vegetables: "vegetables" };
const PROPS = {
  even: { test: (x) => x % 2 === 0, name: "even" }, mult3: { test: (x) => x % 3 === 0, name: "multiples of 3" },
  mult4: { test: (x) => x % 4 === 0, name: "multiples of 4" }, mult5: { test: (x) => x % 5 === 0, name: "multiples of 5" },
  square: { test: (x) => Number.isInteger(Math.sqrt(x)), name: "square numbers" },
  prime: { test: (x) => { if (x < 2) return false; for (let i = 2; i * i <= x; i++) if (x % i === 0) return false; return true; }, name: "prime numbers" },
};
G["sk.oddOne"] = {
  lesson: "In an **odd one out** puzzle, all the items but one belong to the same group. Your job is to find the group, then the item that does not fit.\n\nAsk: what do most of these have in common? Are they all foods, animals, things that fly, even numbers?\n\nSometimes the obvious answer is a trap: a whale lives in the sea like a fish, but it is a mammal. Check your group rule against **every** item before you decide.",
  gen(r, level, p = {}) {
    const young = p.mode !== "mixed";
    const tier = young ? L(level, [1, 1, 1, 2, 3]) : L(level, [1, 3, 3, 4, 5]);
    let items, oddIdx, steps, hints, data;
    if (tier <= 3) {
      const easy = ["fruits", "animals", "vehicles", "instruments", "colours"];
      let g, o;
      if (tier === 3) [g, o] = r.pick([["mammals", "birds"], ["birds", "mammals"], ["planets", "notPlanets"], ["vegetables", "fruits"]]);
      else [g, o] = r.sample(easy, 2);
      const k = young ? L(level, [3, 4, 4, 4, 5]) : tier === 3 ? 5 : 4;
      const strip = tier === 3 && o === "fruits" ? (s) => s.replace(/^\S+ /, "") : (s) => s;
      const group = r.sample(CATS[g], k - 1), odd = strip(r.pick(CATS[o]));
      items = r.shuffle([...group, odd]); oddIdx = items.indexOf(odd);
      hints = ["What group do most of the items belong to?", `Most of them are ${CAT_NAME[g]}.`];
      steps = [`${group.join(", ")}: all ${CAT_NAME[g]}.`, `**${odd}** is ${o === "notPlanets" ? "not a planet" : `one of the ${CAT_NAME[o]}`}, so it is the odd one out.`];
      data = { group: g, oddCat: o, items };
    } else {
      const prop = tier === 4 ? r.pick(["mult3", "mult4", "mult5", "even"]) : r.pick(["square", "prime"]);
      const k = tier === 4 ? 4 : 5, T = PROPS[prop].test;
      const yes = [], no = [];
      for (let x = 2; x <= (prop === "square" ? 150 : 60); x++) (T(x) ? yes : no).push(x);
      const noPool = prop === "prime" ? no.filter((x) => x % 2 && x % 5) : no;
      const group = r.sample(yes.filter((x) => x >= 4), k - 1), odd = r.pick(noPool.filter((x) => x > 6));
      items = r.shuffle([...group, odd]); oddIdx = items.indexOf(odd);
      hints = ["Test each number: even? multiple of 3, 4 or 5? square? prime?", `All but one are ${PROPS[prop].name}.`];
      steps = [`${group.join(", ")} are all ${PROPS[prop].name}.`, `**${odd}** is not, so it is the odd one out.`];
      data = { prop, items };
    }
    return {
      q: "Which one does **not** belong?", choices: items.map(String), a: { kind: "choice", index: oddIdx }, keypad: "choice",
      hints, steps, data: { ...data, odd: items[oddIdx] },
    };
  },
};

/* ====================================================== THINKING: logic grid */
const THEMES = [
  { items: ["cat", "dog", "parrot", "hamster", "goldfish"], the: (x) => `the ${x}` },
  { items: ["drum", "flute", "violin", "guitar", "harp"], the: (x) => `the ${x}` },
  { items: ["red", "blue", "green", "yellow", "white"], the: (x) => `the ${x} bike` },
  { items: ["tent", "kayak", "telescope", "kite", "chess set"], the: (x) => `the ${x}` },
];
const PEOPLE = ["Ana", "Ben", "Cleo", "Dev", "Eli", "Fay", "Gus", "Hana"];
function perms(n) { const out = []; const rec = (a, used) => { if (a.length === n) { out.push(a.slice()); return; } for (let i = 0; i < n; i++) if (!used[i]) { used[i] = true; a.push(i); rec(a, used); a.pop(); used[i] = false; } }; rec([], []); return out; }
const clueOk = (c, s) => c.t === "pos" ? s[c.p] === c.x : c.t === "neg" ? s[c.p] !== c.x : (s[c.p] === c.x) || (s[c.q] === c.x);
const countSol = (clues, P) => { let n = 0; for (const s of P) if (clues.every((c) => clueOk(c, s))) n++; return n; };
G["sk.deduction"] = {
  lesson: "In a **logic grid puzzle**, each person matches exactly one item, and no two people share an item. The clues give just enough information for one answer.\n\nDraw a grid: people down the side, items across the top. For every \"does not have\" clue, put an ✗ in that box. For a \"has\" clue, put a ✓ and ✗ the rest of that row and column.\n\nThe key move: when a row or column has only **one** empty box left, that box must be a ✓. Each new ✓ creates more ✗s, so keep going round the clues until the grid is full.\n\nAn \"either A or B has it\" clue means nobody else has it.",
  gen(r, level, p = {}) {
    const n = level >= 4 ? (p.big || 4) : (p.small || 3);
    const types = L(level, [["pos", "neg"], ["neg", "neg", "pos"], ["neg"], ["neg"], ["neg", "or"]]);
    const theme = r.pick(THEMES), names = r.sample(PEOPLE, n), things = r.sample(theme.items, n), P = perms(n);
    const sol = r.shuffle([...Array(n).keys()]);
    let cand = [];
    for (let i = 0; i < n; i++) for (let x = 0; x < n; x++) {
      if (sol[i] === x && types.includes("pos")) cand.push({ t: "pos", p: i, x });
      if (sol[i] !== x) cand.push({ t: "neg", p: i, x });
      if (types.includes("or")) for (let j = i + 1; j < n; j++) if (sol[i] === x || sol[j] === x) cand.push({ t: "or", p: i, q: j, x });
    }
    cand = cand.filter((c) => types.includes(c.t));
    r.shuffle(cand);
    let clues = [];
    for (const c of cand) { clues.push(c); if (countSol(clues, P) === 1) break; }
    if (countSol(clues, P) !== 1) { clues = []; for (let i = 0; i < n; i++) for (let x = 0; x < n; x++) if (sol[i] !== x) clues.push({ t: "neg", p: i, x }); }
    for (let i = clues.length - 1; i >= 0; i--) { const t = clues.filter((_, j) => j !== i); if (countSol(t, P) === 1) clues = t; }
    const posX = new Set(clues.filter((c) => c.t === "pos").map((c) => c.x));
    const askable = [...Array(n).keys()].filter((x) => !posX.has(x));
    const ax = askable.length ? r.pick(askable) : r.int(0, n - 1);
    const who = sol.indexOf(ax);
    const txt = (c) => c.t === "pos" ? `${names[c.p]} has ${theme.the(things[c.x])}.` : c.t === "neg" ? `${names[c.p]} does not have ${theme.the(things[c.x])}.`
      : `Either ${names[c.p]} or ${names[c.q]} has ${theme.the(things[c.x])}.`;
    const list = names.join(", ").replace(/, ([^,]*)$/, " and $1");
    const ch = mc(r, {
      q: `${list} each have a different one of these: ${things.map((x) => theme.the(x)).join(", ")}.\n\n${clues.map((c, i) => `${i + 1}. ${txt(c)}`).join("\n")}\n\nWho has **${theme.the(things[ax])}**?`,
      correct: names[who], wrongs: names.filter((_, i) => i !== who), n, label: (v) => v,
      visual: { type: "table", head: ["", ...things.map(cap)], rows: names.map((nm) => [nm, ...things.map(() => " ")]) },
      hints: ["Use the grid: put ✗ for every \"does not have\" clue.", `Look at the ${cap(things[ax])} column, or at any row or column with only one empty box left.`],
      steps: ["Fill the grid from the clues. Only one arrangement fits them all:", ...names.map((nm, i) => `${nm}: ${theme.the(things[sol[i]])}.`), `So **${names[who]}** has ${theme.the(things[ax])}.`],
      data: { names, things, clues, sol, ask: ax },
    });
    return ch;
  },
};

/* ===================================================== THINKING: knights & knaves */
const ISL = ["Ari", "Bea", "Cal"];
function stmtTrue(st, A, n) {
  switch (st.t) {
    case "knight": return A[st.x];
    case "knave": return !A[st.x];
    case "same": return A[st.x] === A[st.y];
    case "diff": return A[st.x] !== A[st.y];
    case "both": return !A[st.x] && !A[st.y];
    case "one": return !A[st.x] || !A[st.y];
    case "count": return A.filter(Boolean).length === st.k;
    default: return false;
  }
}
function stmtText(st, n) {
  const N = (i) => (i === st.s ? "I" : ISL[i]);
  const pair = () => { const [x, y] = st.x === st.s ? [st.y, st.x] : [st.x, st.y]; return y === st.s ? `${ISL[x]} and I` : `${ISL[x]} and ${ISL[y]}`; };
  switch (st.t) {
    case "knight": return `${N(st.x)} is a knight.`;
    case "knave": return `${N(st.x)} is a knave.`;
    case "same": return `${pair()} are the same kind.`;
    case "diff": return `${pair()} are different kinds.`;
    case "both": return `${pair()} are both knaves.`;
    case "one": return `At least one of ${pair().replace(" and I", " and me")} is a knave.`;
    case "count": return st.k === 0 ? "None of us is a knight." : st.k === n ? "All of us are knights." : `Exactly ${st.k} of us ${st.k === 1 ? "is a knight" : "are knights"}.`;
  }
  return "";
}
const combos = (n) => Array.from({ length: 2 ** n }, (_, m) => Array.from({ length: n }, (_, i) => !((m >> (n - 1 - i)) & 1)));
G["sk.knights"] = {
  lesson: "On the island of knights and knaves, **knights always tell the truth** and **knaves always lie**. You must work out who is who from what they say.\n\nThe method: **suppose** someone is a knight. Then their statement must be true; follow what that tells you. If you reach a contradiction, the supposition was wrong, so they are a knave (and their statement is false).\n\nWith two islanders there are only 4 possibilities, and with three there are 8, so you can also test every case: a case works only if every knight's statement is true and every knave's statement is false.\n\nUseful fact: nobody on the island can say \"I am a knave\": a knight would be lying and a knave would be telling the truth.",
  gen(r, level, p = {}) {
    const n = p.three && level >= 4 ? 3 : 2;
    const types = L(level, [["knight", "knave"], ["knight", "knave", "same", "diff"], ["knave", "same", "diff", "both", "one"], ["knave", "same", "diff", "both", "one"], ["knave", "diff", "both", "one", ...(p.count ? ["count", "count"] : ["same"])]]);
    const make = (s) => {
      const t = r.pick(types);
      const others = [...Array(n).keys()].filter((i) => i !== s);
      if (t === "knight" || t === "knave") return { s, t, x: r.pick(others) };
      if (t === "count") return { s, t, k: r.int(0, n) };
      if (n === 2 || r.chance(0.6)) return { s, t, x: s, y: r.pick(others) };
      const [x, y] = others; return { s, t, x, y };
    };
    let stmts = null, sol = null;
    for (let tries = 0; tries < 300 && !stmts; tries++) {
      const st = [...Array(n).keys()].map(make);
      const good = combos(n).filter((A) => st.every((x) => stmtTrue(x, A, n) === A[x.s]));
      if (good.length === 1 && (n === 2 || good[0].some(Boolean))) { stmts = st; sol = good[0]; }
    }
    if (!stmts) {
      stmts = [{ s: 0, t: "knave", x: 1 }, { s: 1, t: "both", x: 1, y: 0 }];
      if (n === 3) stmts.push({ s: 2, t: "knight", x: 0 });
      sol = n === 3 ? [true, false, true] : [true, false];
    }
    const kind = (b) => (b ? "knight" : "knave");
    const steps = [];
    steps.push(`Test the case ${ISL.slice(0, n).map((nm, i) => `${nm} = ${kind(sol[i])}`).join(", ")}:`);
    stmts.forEach((st) => steps.push(`${ISL[st.s]} is a ${kind(sol[st.s])}, and the statement is ${stmtTrue(st, sol, n) ? "true" : "false"}: consistent ✓`));
    for (const A of combos(n)) {
      if (A.every((v, i) => v === sol[i])) continue;
      const bad = stmts.find((st) => stmtTrue(st, A, n) !== A[st.s]);
      steps.push(`If ${ISL.slice(0, n).map((nm, i) => `${nm} = ${kind(A[i])}`).join(", ")}: ${ISL[bad.s]}'s statement would be ${stmtTrue(bad, A, n) ? "true" : "false"}, but a ${kind(A[bad.s])} ${A[bad.s] ? "tells the truth" : "lies"} ✗`);
    }
    const intro = `On an island, knights always tell the truth and knaves always lie. You meet ${n === 2 ? "Ari and Bea" : "Ari, Bea and Cal"}.\n\n${stmts.map((st) => `**${ISL[st.s]}** says: "${stmtText(st, n)}"`).join("\n")}`;
    const hints = [`Suppose ${ISL[0]} is a knight. What must then be true? Does it lead to a contradiction?`, `There are only ${2 ** n} possible cases: test each one against every statement.`];
    if (n === 2) {
      const opts = combos(2);
      const lab = (A) => `Ari is a ${kind(A[0])}, Bea is a ${kind(A[1])}`;
      const index = opts.findIndex((A) => A[0] === sol[0] && A[1] === sol[1]);
      const sh = r.shuffle(opts.map((A, i) => i));
      return {
        q: `${intro}\n\nWhat are they?`, choices: sh.map((i) => lab(opts[i])), a: { kind: "choice", index: sh.indexOf(index) }, keypad: "choice",
        hints, steps: [...steps, `Answer: **${lab(sol)}**.`], data: { n, stmts, opts: sh.map((i) => opts[i]) },
      };
    }
    const indices = sol.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
    return {
      q: `${intro}\n\nSelect **all** the knights.`, choices: ISL.slice(0, 3), a: { kind: "multi", indices },
      hints, steps: [...steps, `Knights: **${indices.map((i) => ISL[i]).join(", ")}**.`], data: { n, stmts },
    };
  },
};

/* ====================================================== MEDIA: fact or opinion */
const FACTS = ["A week has seven days.", "Spiders have eight legs.", "Bees make honey.", "The Moon orbits the Earth.",
  "There are 26 letters in the English alphabet.", "Water boils at 100 °C at sea level.", "Our school library opens at 8 a.m.",
  "This book has 212 pages.", "The Pacific is the largest ocean on Earth.", "The Nile flows into the Mediterranean Sea.",
  "In last week's vote, 18 of our 30 classmates chose a longer lunch.", "The bridge in our town was built in 1932."];
const OPINIONS = ["Pizza is the best food.", "Cats are more fun than dogs.", "Blue is the prettiest colour.", "That movie was boring.",
  "Summer is the nicest season.", "Rainy days are gloomy.", "Maths is the most interesting subject.", "The new playground looks amazing.",
  "Homework should be banned.", "Everyone should learn to play the drums.", "The museum's new wing is a waste of money.", "Electric scooters are the coolest way to travel."];
G["sk.factOpinion"] = {
  lesson: "A **fact** is a statement that can be **checked** and proved true or false: by measuring, counting, or looking it up in a reliable source. \"Spiders have eight legs\" is a fact.\n\nAn **opinion** tells what someone **thinks, feels or believes**. People can disagree, and there is no way to prove it. \"Spiders are creepy\" is an opinion.\n\nClue words for opinions include best, worst, beautiful, boring, should, amazing and nicest. But be careful: a fact can be about a number or date that you have not checked yet; it is still a fact if it *could* be checked.",
  gen(r, level) {
    if (level <= 3) {
      const isFact = r.chance();
      const s = pickWindow(r, level, isFact ? FACTS : OPINIONS);
      const ans = isFact ? "Fact" : "Opinion";
      return {
        q: `Is this statement a fact or an opinion?\n\n> ${s}`, choices: ["Fact", "Opinion"], a: { kind: "choice", index: isFact ? 0 : 1 }, keypad: "choice",
        hints: ["Could you check it by measuring, counting or looking it up?", isFact ? "Nothing in it is a feeling or a judgement." : "Look for a judging word such as best, fun, boring, should or amazing."],
        steps: [isFact ? "It can be checked and proved true or false." : "It tells what someone thinks or feels; people could disagree.", `So it is **${ans.toLowerCase() === "fact" ? "a fact" : "an opinion"}**.`],
        data: { statements: [s], labels: [ans], correct: ans, opts: ["Fact", "Opinion"] },
      };
    }
    const k = level === 4 ? 3 : 4, nOp = r.int(1, k - 1);
    const st = r.shuffle([...r.sample(OPINIONS, nOp).map((s) => [s, "Opinion"]), ...r.sample(FACTS, k - nOp).map((s) => [s, "Fact"])]);
    const indices = st.map((x, i) => (x[1] === "Opinion" ? i : -1)).filter((i) => i >= 0);
    return {
      q: "Select **all** the statements that are **opinions**.", choices: st.map((x) => x[0]), a: { kind: "multi", indices },
      hints: ["For each one ask: could it be checked and proved?", "Opinions often use judging words: best, fun, boring, should, amazing, coolest."],
      steps: [...st.map((x) => `"${x[0]}" — ${x[1].toLowerCase()}.`), `Opinions: ${indices.map((i) => `"${st[i][0]}"`).join(", ")}.`],
      data: { statements: st.map((x) => x[0]), labels: st.map((x) => x[1]) },
    };
  },
};

/* ====================================================== ordering procedures */
const PROCS = {
  handwash: ["Turn on the water", "Wet your hands", "Rub your hands with soap", "Rinse the soap off", "Dry your hands"],
  plant: ["Dig a small hole", "Drop in a seed", "Cover it with soil", "Water it", "Watch it sprout"],
  sandwich: ["Get two slices of bread", "Spread the butter", "Add the filling", "Put the top slice on", "Cut it in half", "Eat it!"],
  project: ["Read the task and the due date", "Break the project into tasks", "Estimate how long each task takes", "Put the tasks on a calendar", "Work through the tasks", "Review everything before handing it in"],
  research: ["Choose a question to investigate", "Find and judge sources", "Take notes and record citations", "Organise the notes into an outline", "Write a first draft", "Revise, edit and add a works cited list"],
};
G["sk.sortSteps"] = {
  lesson: (p = {}) => (p.young
    ? "Many jobs have steps that happen in **order**: first, next, then, last.\n\nThink about doing the job yourself. What do you do at the very start? What has to be finished before the next step can happen?\n\nSaying \"first ... then ... last\" out loud helps you check the order."
    : "Big tasks are easier when they are broken into **steps in a sensible order**. Some steps depend on others: you can't edit a draft that doesn't exist yet.\n\nTo order steps, find the one that needs nothing before it, then ask which step it makes possible next. Keep going until the last step, which usually checks or finishes the whole job.\n\nPlanning the order before you start saves time and stops you missing anything."),
  gen(r, level, p = {}) {
    const key = r.pick(p.sets || ["project"]), proc = PROCS[key];
    const k = Math.min(proc.length, p.maxSteps || 6, L(level, [3, 3, 4, 5, 6]));
    const idx = r.sample([...proc.keys()], k).sort((a, b) => a - b);
    const steps = idx.map((i) => proc[i]);
    const opts = r.shuffle(steps.slice());
    const order = steps.map((s) => opts.indexOf(s));
    return {
      q: "Put these steps in order, from **first** to **last**.", choices: opts, a: { kind: "order", order },
      hints: ["Which step has to happen before all the others?", `The first step is: "${steps[0]}".`],
      steps: steps.map((s, i) => `${i + 1}. ${s}`), data: { set: key, idx, opts },
    };
  },
};

/* ====================================================== concept banks */
// Each item: [question, correct, [wrong, ...], why]. Items are ordered roughly easy -> hard.
export const BANKS = {
  pkfocus: { cat: "sel", lesson: "Being a good learner is about more than knowing answers. It is listening, waiting your turn, trying again and staying calm.\n\nWhen something is hard, you can say: \"I can try again!\" When you feel wiggly, a few slow breaths help your body calm down.\n\nKind friends take turns and share, so everyone gets to play and learn.", tip: "Think: what would a kind, calm learner do?", items: [
    ["Your teacher is reading a story. Where should your eyes be?", "On the book or the teacher", ["Out of the window", "Closed, for a nap", "On a friend's shoes"], "Looking at the reader helps you listen and follow the story."],
    ["Your block tower falls down. What can you say?", "I can try again!", ["I quit forever.", "Blocks are bad.", "Nobody can build towers."], "Trying again is how we get better."],
    ["Two friends want the same swing. What is a kind idea?", "Take turns", ["Push your friend off", "Cry until you get it", "Never use the swing again"], "Taking turns means everyone gets a go."],
    ["It is clean-up time. Where do the crayons go?", "Back in their box", ["On the floor", "Inside your shoe", "In the sink"], "Putting things back means we can find them next time."],
    ["You feel very wiggly at circle time. What can help?", "Take three slow breaths", ["Shout loudly", "Run around the room", "Jump on the table"], "Slow breaths help your body feel calm."],
    ["You want to talk while a friend is talking. What should you do?", "Wait until they finish", ["Talk louder than them", "Cover their mouth", "Walk away"], "Waiting shows you are listening to them."],
  ] },
  kready: { cat: "skills", lesson: "Getting ready helps every school day go smoothly. Pack your bag the night before, hang up your things, and follow directions one step at a time.\n\nWrite your name on your work so everyone knows it is yours.\n\nWhen you finish early, check your work or read quietly so others can keep working.", tip: "Which choice helps your day go smoothly?", items: [
    ["What should go in your school bag the night before?", "Your folder and notes from school", ["Your bed pillow", "A whole pizza", "Your pet goldfish"], "Packing early means nothing is forgotten in the morning rush."],
    ["Where does your coat go at school?", "On your own hook or cubby", ["On the floor by the door", "On the teacher's chair", "In the sink"], "Your own hook keeps your coat safe and the room tidy."],
    ["Your teacher says: get your pencil, then sit down. What do you do first?", "Get your pencil", ["Sit down", "Go outside", "Sharpen every crayon"], "Directions are done in the order they are given."],
    ["Why do we write our name on our papers?", "So everyone knows whose work it is", ["To make the paper heavier", "Because names are colourful", "So the paper can fly"], "A name keeps your work from getting lost or mixed up."],
    ["You finish your work early. What is a good choice?", "Check your work or read quietly", ["Bother your neighbour", "Leave the classroom", "Hide under the desk"], "Checking or reading lets everyone keep working."],
    ["What helps you remember a special day, like a class trip?", "Marking it on the class calendar", ["Forgetting about it", "Drawing on the wall", "Asking a cat"], "A calendar shows what is coming up."],
  ] },
  organise1: { cat: "skills", lesson: "Being **organised** means you can find what you need when you need it.\n\nA homework folder keeps papers flat and safe. A tidy desk has only the things you need for the job. A checklist shows what is done and what is left.\n\nWhen two jobs are due, do the one that is due sooner first.", tip: "Which choice makes it easier to find things and finish on time?", items: [
    ["Where should finished homework go?", "In your homework folder", ["Crumpled in a coat pocket", "Under your bed", "In your lunch box"], "A folder keeps homework safe until you hand it in."],
    ["What makes a desk easy to work at?", "Only the things you need are on it", ["Toys covering every space", "Old snacks and wrappers", "A pile of everything you own"], "A clear desk means fewer distractions and lost things."],
    ["Reading is due tomorrow and a drawing is due next week. Which should you do first?", "The reading", ["The drawing", "Neither", "Both at the very same time"], "The job due sooner comes first."],
    ["Why use a checklist?", "To see what is done and what is left", ["To make work take longer", "To skip the hard parts", "Because lists are a game"], "Ticking things off shows your progress."],
    ["Your pencil breaks in class. How can you be ready next time?", "Keep a spare pencil in your pencil case", ["Never write again", "Use a crayon for everything", "Take one without asking"], "A spare means a small problem won't stop you."],
    ["How can you remember your library book on library day?", "Put it by the door the night before", ["Hope you remember in the morning", "Keep it under the toy box", "Give it to your dog"], "Putting it where you will see it is a clever reminder."],
  ] },
  goals3: { cat: "sel", lesson: "A **goal** is something you plan to achieve. Clear goals say exactly what you will do and how you will know you did it.\n\n\"I will read 20 minutes every night this week\" is clearer than \"I will read more\".\n\nBig goals are easier when you break them into small steps. When you reach a goal, celebrate, then set the next one!", tip: "A clear goal says what, how much and when.", items: [
    ["Which goal is the clearest?", "I will read 20 minutes every night this week.", ["I will be better at stuff.", "I want to read more someday.", "Reading is fine."], "It says what, how much and when."],
    ["Lena wants to learn her 7 times table. What is a good plan?", "Practise the 7s for 10 minutes each day", ["Wait until the test", "Learn every table in one night", "Only practise the 1s"], "Small, regular practice builds up."],
    ["What should you do when you reach a goal?", "Celebrate and set a new goal", ["Never set another goal", "Pretend it did not happen", "Tell others their goals are silly"], "Celebrating keeps you motivated for the next goal."],
    ["Why write a goal down?", "It helps you remember it and track progress", ["So you can forget it", "Because pencils need using", "It makes the goal disappear"], "Written goals are easy to check on."],
    ["Your goal is too big to finish in one day. What can you do?", "Break it into smaller steps", ["Give up", "Make it even bigger", "Do nothing"], "Small steps make big goals possible."],
    ["Which goal can you measure?", "Score 8 out of 10 on my spelling quiz", ["Like spelling more", "Be a good speller one day", "Think about spelling"], "You can check a score, so you know if you reached it."],
  ] },
  notes: { cat: "skills", lesson: "Good **notes** are short. Write key words and main ideas, not every word you hear or read.\n\nUse your **own words**: if you can explain an idea simply, you understand it. Headings show the topic, and arrows or mind maps show how ideas connect.\n\nNotes work best when you look back at them: the same day, and again a few days later.", tip: "Good notes are short, in your own words, and get reviewed.", items: [
    ["What is best to write in your notes?", "Key words and main ideas", ["Every single word the teacher says", "Only the date", "Doodles of your friends"], "Key ideas are what you need to remember."],
    ["Why write notes in your own words?", "You must understand an idea to explain it", ["It uses more paper", "Copying is always better", "Teachers like messy notes"], "Putting ideas in your own words makes you think about them."],
    ["Which is a good short note for \"Plants use sunlight, water and air to make their food\"?", "plants: sun + water + air → food", ["plants are green", "food is tasty", "sunlight is bright"], "It keeps every key idea in a few words."],
    ["What does a heading in your notes do?", "Shows what topic the notes are about", ["Makes the notes longer", "Hides the main idea", "Nothing at all"], "Headings help you find things later."],
    ["When is the best time to look over your notes?", "The same day, and again a few days later", ["Never", "Only the night before a test", "Only after the test"], "Early, repeated reviews help memory."],
    ["Which tool shows how ideas connect?", "A mind map", ["A blank wall", "An eraser", "A sticker"], "A mind map branches out from a main idea."],
  ] },
  credible: { cat: "media", lesson: "Not everything online is true. A **credible** source is one you can trust.\n\nAsk: Who wrote it, and are they an expert? When was it written or updated? Does it say where its facts come from? Is it trying to sell you something?\n\nWhen sources disagree, check another reliable source, such as a museum, university, encyclopaedia or trusted news organisation.", tip: "Ask: who made it, when, how do they know, and are they selling something?", items: [
    ["You want facts about volcanoes. Which source is most trustworthy?", "A science museum's website", ["A comment under a video", "A post by a stranger", "An ad selling volcano toys"], "Museums have experts and check their facts."],
    ["What is one sign a web page may be unreliable?", "It has no author and no date", ["It names a clear author", "It lists its sources", "It was updated recently"], "Without an author or date you can't judge it."],
    ["Two sources disagree. What should you do?", "Check a third reliable source", ["Pick the one with more pictures", "Pick the first one you found", "Give up researching"], "More reliable sources help you see which is right."],
    ["Why does the date of an article matter?", "Facts and discoveries can change over time", ["Old pages load faster", "Dates make pages pretty", "It never matters"], "Newer research can replace old information."],
    ["A page says a drink makes you \"super smart in one day\" and has a Buy Now button. What is it most likely?", "An advertisement", ["A science report", "A dictionary entry", "A fact check"], "Big promises and a Buy button mean it wants to sell."],
    ["Why is it good when a source lists where its facts came from?", "You can check the facts yourself", ["It means it copied everything", "It must be fiction", "It means it is a game"], "Listed sources let you verify claims."],
  ] },
  mindset: { cat: "sel", lesson: "A **growth mindset** is the belief that abilities grow with effort, good strategies and help from others. A **fixed mindset** believes you are simply \"good\" or \"bad\" at something.\n\nThe little word **yet** changes everything: \"I can't do fractions *yet*.\"\n\nMistakes are information: they show you what to practise next. Praise that notices effort and strategies helps people keep growing.", tip: "Growth mindset thoughts include effort, strategies, learning from mistakes and the word yet.", items: [
    ["Which is a growth mindset thought?", "I can't do this yet, but practice will help.", ["I'm just bad at maths.", "Smart people never make mistakes.", "If it's hard, I should stop."], "It expects improvement through practice."],
    ["You got a low quiz score. Which reaction shows a growth mindset?", "Look at what I missed and practise those parts", ["Hide the quiz", "Decide I'll never be good at it", "Blame the pencil"], "It uses the mistakes to improve."],
    ["What does adding \"yet\" to \"I can't swim\" show?", "You are still learning", ["You never will", "Nothing, it's just longer", "Swimming is boring"], "Yet means the skill is on its way."],
    ["Your friend draws really well. A growth mindset thought is...", "I wonder how they practise; I could learn from them.", ["They were born with it, so I can't.", "Drawing is useless.", "I should stop drawing."], "Others' success can teach you strategies."],
    ["Why are mistakes useful?", "They show what to work on next", ["They prove you aren't smart", "They are never useful", "They should be hidden"], "Mistakes point to what to practise."],
    ["Which praise best builds a growth mindset?", "You worked hard and tried new strategies!", ["You're naturally gifted.", "You never need to try.", "That was easy for you."], "Praising effort and strategy encourages more of both."],
  ] },
  testStrat: { cat: "tests", lesson: "Smart **test-taking** starts before the first question: read the directions and look over the whole test so you can plan your time.\n\nIf a question has you stuck, mark it, move on, and come back later. Watch for small words like NOT, ALWAYS and EXCEPT that change the question.\n\nOn multiple choice, cross out answers you know are wrong (**process of elimination**). If there is no penalty for guessing, never leave a question blank. Use spare time to check your work.", tip: "Read carefully, manage your time, and eliminate wrong answers.", items: [
    ["You are stuck on a question in a timed test. What is usually best?", "Mark it, move on, and come back later", ["Stay on it until time runs out", "Leave the test", "Erase your other answers"], "Moving on saves time for questions you can answer."],
    ["What should you do first when you get a test?", "Read the directions carefully", ["Start at the last question", "Write random answers", "Count the pages twice"], "Directions tell you exactly what to do."],
    ["What does process of elimination mean?", "Crossing out answers you know are wrong", ["Choosing the longest answer", "Always choosing C", "Skipping every question"], "Fewer choices left means a better chance."],
    ["A question asks \"Which is NOT true?\". What should you watch for?", "NOT means you are looking for the false statement", ["It means pick any true answer", "It means skip the question", "Nothing important"], "Small words can flip a question's meaning."],
    ["Five minutes left, two blank multiple-choice questions, no penalty for guessing. Best move?", "Make your best guess on both", ["Leave them blank", "Start the test again", "Ask a friend for answers"], "A guess can earn marks; a blank cannot."],
    ["Why check your answers if you finish early?", "You may catch careless mistakes", ["Checking turns right answers wrong", "It wastes time for nothing", "Tests can't have mistakes"], "Rereading catches slips like copying a number wrongly."],
  ] },
  url: { cat: "media", lesson: "A web address (URL) holds clues about who runs a site. The ending matters: in the United States, **.gov** is used by government agencies and **.edu** by colleges and universities (other countries often use endings like .gov.uk or .ac.uk), while **.com**, **.org** and **.net** can be used by almost anyone.\n\nThe real **domain** is the part just before the first single slash, read from the right: in news.example.org/space, the domain is example.org.\n\nScammers make addresses that *look* familiar, like yourbank.secure-check.com. A padlock (https) only means the connection is encrypted, not that the content is true.", tip: "Read the domain from the right, and remember https only means encrypted.", items: [
    ["Which address ending is used by US government agencies?", ".gov", [".com", ".biz", ".shop"], "In the US, .gov is reserved for government."],
    ["In the United States, which ending is used by colleges and universities?", ".edu", [".gov", ".net", ".xyz"], ".edu is for educational institutions."],
    ["A link reads freeprizes-claim-now.example.biz/winner. What should you think?", "It is probably a scam or advert", ["It is an official government page", "It is a peer-reviewed study", "It must be safe because it says free"], "Prize claims and odd addresses are warning signs."],
    ["You expect your bank's site. Which address is suspicious?", "yourbank.secure-login-check.com", ["yourbank.com", "www.yourbank.com", "yourbank.com/help"], "Its real domain is secure-login-check.com, not yourbank.com."],
    ["What does the padlock (https) in an address tell you?", "The connection is encrypted, not that the site is trustworthy", ["The site's facts are true", "The site is run by the government", "The site has no ads"], "Anyone, even a scammer, can use https."],
    ["In news.example.org/science/space, what is the main domain?", "example.org", ["news", "science", "space"], "The domain is the name and ending just before the first single slash."],
  ] },
  smart: { cat: "sel", lesson: "A **SMART** goal is: **S**pecific (clear about what), **M**easurable (you can tell when it's done), **A**chievable (realistic for you), **R**elevant (it matters to you) and **T**ime-bound (it has a deadline).\n\n\"Get better at piano\" is vague. \"Practise piano 15 minutes a day for the next 4 weeks\" is SMART.\n\nTo fix a weak goal, ask which letter is missing and add it.", tip: "Check each letter: Specific, Measurable, Achievable, Relevant, Time-bound.", items: [
    ["What does the T in SMART stand for?", "Time-bound", ["Tricky", "Talented", "Total"], "A SMART goal has a deadline."],
    ["Which goal is SMART?", "I will practise piano 15 minutes a day for the next 4 weeks.", ["I will get good at piano.", "I want to be famous someday.", "Piano practice might happen."], "It is specific, measurable and has a time limit."],
    ["\"I will run a marathon tomorrow\" (having never run) is weak mainly because it is not...", "Achievable", ["Specific", "Time-bound", "Measurable"], "It is unrealistic for a beginner."],
    ["Which version of \"Improve my grades\" is measurable?", "Raise my science grade from a C to a B", ["Try harder in general", "Feel better about school", "Think about grades"], "You can check whether the grade changed."],
    ["What does the R (relevant) ask?", "Does this goal matter for what I really want?", ["Is the goal red?", "Is the goal repeated?", "Is the goal random?"], "Relevant goals connect to your bigger aims."],
    ["Which goal is missing a deadline?", "I will read three novels.", ["I will read three novels by June 1.", "I will read 20 pages each night this week.", "I will finish this book by Friday."], "It never says when."],
  ] },
  noteMethods: { cat: "skills", lesson: "Different **note-taking methods** suit different material.\n\n**Cornell notes** split the page: a wide column for notes, a narrow left column for cue questions and key terms, and a summary at the bottom. **Outlines** use main topics with indented sub-points. **Mind maps** branch out from one central idea.\n\nWhatever the method, notes become a study tool when you **test yourself**: cover them and try to recall the ideas from the cues.", tip: "Match the method to the material, and use notes to test yourself.", items: [
    ["In Cornell notes, what goes in the narrow left column?", "Cue questions and key terms", ["The full lecture word for word", "Only drawings", "A shopping list"], "Cues let you quiz yourself later."],
    ["Which method suits ideas that branch out from one main topic?", "Mind mapping", ["One long paragraph", "Copying the textbook", "Highlighting every line"], "Mind maps show branches visually."],
    ["Why is highlighting everything a weak strategy?", "It doesn't separate key ideas from details", ["Highlighters are expensive", "It makes text easier to read", "It saves too much time"], "If everything stands out, nothing does."],
    ["What is the summary area at the bottom of a Cornell page for?", "Summing up the main points in a few sentences", ["Listing page numbers", "Doodling", "Writing the date"], "Summarising checks understanding."],
    ["Outline notes are organised by...", "Main topics with indented sub-points", ["Colour only", "Random order", "Alphabetical words"], "Indents show which ideas belong under which."],
    ["Which habit turns notes into a study tool?", "Covering them and trying to recall the ideas", ["Rereading them once quickly", "Keeping them closed", "Recopying them neatly only"], "Active recall strengthens memory much more than rereading."],
  ] },
  lateral: { cat: "media", lesson: "Fact-checkers don't just read a page from top to bottom. They read **laterally**: they open new tabs to see what *other* sources say about the site, the author and the claim.\n\nBefore sharing something surprising, find where it first came from. A reverse image search can show if a photo is old or from somewhere else.\n\nLikes and shares measure popularity, not truth. Strong emotional headlines are often designed to get clicks.", tip: "Leave the page: check what other reliable sources say.", items: [
    ["What is lateral reading?", "Opening new tabs to check what others say about a source", ["Reading a page from left to right", "Reading only the headline", "Reading the page sideways"], "It checks the source from the outside."],
    ["A viral post shows a shocking photo. What is a good first check?", "Search for where the image first appeared", ["Share it quickly", "Trust it because of the likes", "Comment angrily"], "Old or edited photos are often reused."],
    ["A site's About page is vague with no named people. This suggests...", "Look for outside information about who runs it", ["It is definitely reliable", "It is a government site", "It is peer-reviewed"], "Hidden ownership is a warning sign."],
    ["Why aren't many shares proof that a claim is true?", "False claims can spread fast too", ["Experts check all shares", "Popular means correct", "Only true posts get shared"], "Popularity is not evidence."],
    ["Which is a primary source about an event in the 1960s?", "A letter written by someone who was there", ["A 2020 textbook summary", "A movie review", "An encyclopaedia entry"], "Primary sources come from the time and the people involved."],
    ["A headline is in ALL CAPS with words like SHOCKING. What is its likely goal?", "To grab clicks with emotion", ["To report calmly", "To cite sources", "To correct an error"], "Emotional wording is used to provoke clicks."],
  ] },
  focus: { cat: "sel", lesson: "**Focus** is a skill you can train. Your brain cannot truly do two thinking tasks at once; \"multitasking\" is fast switching, and every switch costs time and accuracy.\n\nRemove distractions before you start: phone in another room, one task open. When your mind wanders, notice it and come back.\n\nShort planned breaks, enough sleep, and starting with just five minutes all make focused work easier.", tip: "Fewer distractions, one task at a time, and real rest.", items: [
    ["Which study setup helps focus most?", "Phone in another room, one task open", ["Phone face-up with alerts on", "TV on and three video tabs", "Chatting while reading"], "Fewer interruptions means deeper focus."],
    ["What is multitasking mostly doing in your brain?", "Switching between tasks, which costs time", ["Doing two hard tasks perfectly at once", "Making you twice as fast", "Nothing"], "Each switch has a cost."],
    ["You notice your mind wandering. A useful move is...", "Briefly note the thought and return to the task", ["Give up for the day", "Start a new task", "Scroll social media"], "Noticing and returning is how focus is trained."],
    ["Why plan short breaks in long study sessions?", "Breaks help you stay alert and remember more", ["Breaks always waste time", "Breaks are only for weak students", "They make you forget everything"], "Rest restores attention."],
    ["Which helps you start a task you keep putting off?", "Commit to just the first five minutes", ["Wait until you feel motivated", "Start it at midnight", "Make the task bigger"], "Starting small breaks the delay."],
    ["What is a healthy sleep habit for studying?", "Regular sleep so memories can settle", ["All-nighters before tests", "Sleeping with the phone on", "Skipping sleep to study longer"], "Sleep helps the brain store what you learned."],
  ] },
  bias: { cat: "media", lesson: "**Bias** is a slant that favours one side. It can hide in who is asked, what is left out, and which words are used.\n\nA **biased sample** asks only people likely to answer one way. **Loaded language** uses emotional words to push a view. A **conflict of interest** exists when the source gains from the result.\n\nWe all have **confirmation bias**: we notice evidence that agrees with us. And remember, **correlation is not causation**: two things happening together doesn't prove one causes the other.", tip: "Ask who was asked, what was left out, and who gains.", items: [
    ["A survey about favourite sports only asks fans at a football game. The problem is...", "The sample is biased", ["The sample is too random", "There is no problem", "Surveys can't be about sports"], "Those fans aren't typical of everyone."],
    ["An article only quotes people who agree with one side. This shows...", "Bias by leaving things out", ["Balanced reporting", "Peer review", "A primary source"], "Leaving out other views slants the story."],
    ["Which sentence uses loaded language?", "The reckless plan was rammed through.", ["The plan passed 6 votes to 3.", "The meeting began at noon.", "The plan has three parts."], "Reckless and rammed carry strong judgement."],
    ["Confirmation bias is the tendency to...", "Favour information that supports what you already believe", ["Always confirm facts with sources", "Change your mind easily", "Ignore your own opinions"], "We find agreeing evidence more convincing."],
    ["A study saying a snack is healthy was paid for by the snack company. What should you do?", "Note the conflict of interest and look for independent studies", ["Trust it completely", "Ignore all studies forever", "Call it fake without reading"], "Independent evidence is needed."],
    ["\"Correlation does not prove causation\" means...", "Two things happening together doesn't show one causes the other", ["Correlations are always wrong", "Causes never correlate", "Data is useless"], "A third factor or coincidence may explain the link."],
  ] },
  fallacies: { cat: "thinking", lesson: "A **logical fallacy** is a mistake in reasoning that can make a weak argument sound convincing.\n\n**Ad hominem** attacks the person instead of the idea. A **straw man** twists someone's view into a weaker one. A **false dilemma** pretends there are only two options. A **slippery slope** claims one step will lead to extreme results without evidence. **Bandwagon** says something is right because it is popular. A **hasty generalisation** draws a big conclusion from a few examples. **Circular reasoning** uses its conclusion as its proof.", tip: "Ask: is the argument about the idea, and does the evidence really support the conclusion?", items: [
    ["\"You can't trust her idea about recycling; she's not even good at sports.\" Which fallacy?", "Ad hominem", ["Straw man", "False dilemma", "Slippery slope"], "It attacks the person, not the idea."],
    ["\"Either we ban all phones or students will never learn.\" Which fallacy?", "False dilemma", ["Ad hominem", "Bandwagon", "Circular reasoning"], "It ignores the many options in between."],
    ["\"If we allow one extra minute of break, soon there will be no lessons at all.\" Which fallacy?", "Slippery slope", ["False dilemma", "Bandwagon", "Circular reasoning"], "It predicts an extreme chain with no evidence."],
    ["\"Everyone is buying these shoes, so they must be the best.\" Which fallacy?", "Bandwagon", ["Straw man", "Slippery slope", "Ad hominem"], "Popularity is not proof of quality."],
    ["\"He wants shorter homework, so he must think learning doesn't matter.\" Which fallacy?", "Straw man", ["Bandwagon", "Hasty generalisation", "False dilemma"], "It distorts his actual position."],
    ["\"I met two rude tourists, so all tourists are rude.\" Which fallacy?", "Hasty generalisation", ["Ad hominem", "False dilemma", "Circular reasoning"], "Two examples can't support a claim about everyone."],
    ["\"This book is true because the book says it is true.\" Which fallacy?", "Circular reasoning", ["Bandwagon", "Slippery slope", "Ad hominem"], "The conclusion is used as its own evidence."],
  ] },
  citations: { cat: "media", lesson: "**Citing** sources gives credit to the people whose ideas you use and lets readers check your evidence.\n\nYou must cite direct quotations (in quotation marks), paraphrases and summaries, statistics, and images. You don't need to cite **common knowledge**: widely known facts found in many general sources.\n\nA citation usually includes the author, the title, the publisher or website, and the date. The full list goes at the end of the paper (a works cited list or bibliography).", tip: "If the idea or words came from someone else, cite it.", items: [
    ["Why do writers cite sources?", "To credit others and let readers check the evidence", ["To make essays longer", "To hide plagiarism", "To avoid writing"], "Citations show where ideas came from."],
    ["Paraphrasing someone's idea in your own words...", "Still needs a citation", ["Never needs a citation", "Is always plagiarism", "Must go in quotation marks"], "The idea is still theirs."],
    ["Which detail is usually part of a citation?", "The author's name", ["Your favourite colour", "The reader's age", "The font size"], "Author, title, publisher and date are typical parts."],
    ["Which statement is common knowledge that needs no citation?", "Water freezes at 0 °C.", ["A survey's new statistic", "A direct quote from a scientist", "A researcher's original theory"], "It is widely known and found everywhere."],
    ["Copying a sentence word for word requires...", "Quotation marks and a citation", ["Nothing if it's short", "Changing one word", "Only a footnote in your head"], "Exact words must be marked and credited."],
    ["Where does a works cited list go?", "At the end of the paper", ["Before the title", "Inside the first sentence", "Nowhere"], "Readers find full source details at the end."],
  ] },
  resilience: { cat: "sel", lesson: "**Resilience** is the ability to recover from setbacks and keep going. A setback is a temporary obstacle, not a final verdict.\n\nResilient people use helpful self-talk, ask for feedback, change strategies, and look after their basics: sleep, food, movement and support from people they trust.\n\nReflecting after a challenge (what worked? what will I change?) turns a hard experience into a lesson.", tip: "Resilient responses learn, adjust, seek support and keep going.", items: [
    ["You weren't chosen for a club you wanted. A resilient response is...", "Ask for feedback and try again or find another path", ["Decide you're a failure", "Stop all activities", "Insult the club"], "Feedback and new options keep you moving forward."],
    ["What is a setback?", "A temporary obstacle on the way to a goal", ["Proof you can never succeed", "A reward", "A type of grade"], "Setbacks are part of every journey."],
    ["Which self-talk helps under exam stress?", "I've prepared; I'll take it one question at a time.", ["I'm going to fail everything.", "Nothing I do matters.", "Everyone is smarter than me."], "Calm, specific self-talk supports performance."],
    ["Why reflect after a big project?", "To repeat what worked and change what didn't", ["To feel bad", "To forget it faster", "Reflection never helps"], "Reflection turns experience into improvement."],
    ["Which is a healthy way to handle a stressful week?", "Plan tasks, sleep enough and talk to someone you trust", ["Ignore everything", "Stay up all night every night", "Keep it all to yourself"], "Planning and support reduce stress."],
    ["Asking for help is...", "A smart strategy strong learners use", ["A sign of weakness", "Cheating", "Only for young children"], "Getting help is efficient and wise."],
  ] },
  fallacyAdv: { cat: "thinking", lesson: "Some fallacies are subtle.\n\n**False cause (post hoc)**: assuming that because B followed A, A caused B. **Correlation vs causation**: a link in data isn't proof of cause. **Tu quoque**: dismissing a point because the speaker doesn't follow it. **Equivocation**: switching between two meanings of one word. **Appeal to nature**: assuming natural means good. **Composition**: assuming the whole has the properties of its parts. **No true Scotsman**: redefining a group to dodge a counterexample.", tip: "Look for a hidden jump: a word changing meaning, parts to whole, or sequence treated as cause.", items: [
    ["\"Since I lost my lucky pen, my grades dropped, so the pen caused good grades.\"", "False cause (post hoc)", ["Equivocation", "Composition", "Tu quoque"], "Coming before doesn't mean causing."],
    ["\"You say I should exercise, but you don't exercise either!\"", "Tu quoque", ["Straw man", "False cause", "Equivocation"], "The advice can be good even if the speaker ignores it."],
    ["\"It's natural, so it must be healthy.\"", "Appeal to nature", ["Equivocation", "No true Scotsman", "Composition"], "Many natural things are harmful."],
    ["\"Most successful people wake up early, so waking early causes success.\"", "Confusing correlation with causation", ["Ad hominem", "Tu quoque", "Equivocation"], "Other factors may explain both."],
    ["\"Every part of this machine is light, so the machine is light.\"", "Composition", ["Division", "Appeal to nature", "Tu quoque"], "Many light parts can make a heavy whole."],
    ["\"A feather is light; what is light cannot be dark; so a feather cannot be dark.\"", "Equivocation", ["Tu quoque", "Slippery slope", "Appeal to nature"], "Light means low weight first, then pale colour."],
    ["\"No real scientist doubts this; anyone who doubts it isn't a real scientist.\"", "No true Scotsman", ["Composition", "Appeal to nature", "False cause"], "The group is redefined to exclude counterexamples."],
  ] },
  peerReview: { cat: "media", lesson: "In academic research, **peer review** means other experts examine a study's methods and conclusions before a journal publishes it. It is not perfect, but it filters out many errors.\n\nA **preprint** is shared before review is finished. A **meta-analysis** combines results from many studies, which is usually stronger than any single study. A **retraction** withdraws a paper with serious problems.\n\nAlways check methods and sample size: small or biased samples give unreliable results.", tip: "Prefer reviewed studies with clear methods and enough data.", items: [
    ["What does peer review mean for a journal article?", "Other experts evaluated it before publication", ["Friends liked it online", "The author reread it twice", "Advertisers approved it"], "Experts check methods and conclusions."],
    ["Which is generally the strongest source for a research paper?", "A peer-reviewed study with clear methods", ["An anonymous forum post", "A company press release", "A viral video summary"], "Reviewed, transparent research is most reliable."],
    ["A preprint is...", "A paper shared before peer review is complete", ["A printed textbook", "A retracted article", "A newspaper editorial"], "Preprints are early and unreviewed."],
    ["Why check a study's sample size?", "Very small samples can give unreliable results", ["Bigger samples are always biased", "It never matters", "Samples are only for surveys"], "Small samples are easily swayed by chance."],
    ["A meta-analysis...", "Combines results from many studies", ["Is one person's opinion", "Is a single experiment", "Is a type of advert"], "Pooling studies gives a broader picture."],
    ["What does it mean when an article is retracted?", "It was withdrawn because of serious problems", ["It became more popular", "It won an award", "It was translated"], "Retracted work should not be relied on."],
  ] },
};
G["sk.bank"] = {
  lesson: (p = {}) => (BANKS[p.bank] ? BANKS[p.bank].lesson : "Choose the best answer."),
  gen(r, level, p = {}) {
    const B = BANKS[p.bank] || BANKS.notes;
    const [q, a, w, why] = pickWindow(r, level, B.items);
    const n = Math.min(1 + w.length, p.young ? L(level, [3, 3, 3, 4, 4]) : L(level, [3, 3, 4, 4, 4]));
    const res = mc(r, { q, correct: a, wrongs: w, n, label: (v) => v, hints: [B.tip, "x"], steps: [why, `Answer: **${a}**`], data: { bank: p.bank } });
    const wrongShown = res.choices.filter((c) => c !== a);
    res.hints[1] = `You can rule out: "${wrongShown[0]}".`;
    return res;
  },
};

export const GENERATORS = { ...G, ...more.GENERATORS };

/* ================================================================ SKILLS */
const S = (id, name, grade, category, topic, gen, params = {}, extra = {}) => ({ id, name, grade, category, topic, gen, params, ...extra });
const B = (id, name, grade, topic, bank, extra = {}) => S(id, name, grade, BANKS[bank].cat, topic, "sk.bank", grade === "prek" || grade === "k" ? { bank, young: true } : { bank }, extra);

const BASE_SKILLS = [
  /* ---------- Pre-K ---------- */
  S("sk-pk-letter-keys", "Find letters on a keyboard", "prek", "typing", "Exploring the keyboard", "sk.keyFind", { young: true }),
  S("sk-pk-type-letter", "Type a letter", "prek", "typing", "First typing", "sk.typePhrase", { stage: "letters" }),
  S("sk-pk-routine", "First, next, last", "prek", "skills", "Routines", "sk.sortSteps", { sets: ["handwash", "plant", "sandwich"], maxSteps: 4 }),
  B("sk-pk-listen", "Listening and taking turns", "prek", "Learning behaviours", "pkfocus"),
  S("sk-pk-odd-one", "Which one does not belong?", "prek", "thinking", "Sorting", "sk.oddOne", { mode: "young" }),
  /* ---------- K ---------- */
  S("sk-k-find-keys", "Find tricky letters on the keyboard", "k", "typing", "Exploring the keyboard", "sk.keyFind", {}),
  S("sk-k-type-words", "Type short words", "k", "typing", "First typing", "sk.typePhrase", { stage: "short" }),
  B("sk-k-ready", "Getting ready for school", "k", "School routines", "kready"),
  S("sk-k-patterns", "What comes next? Patterns", "k", "thinking", "Patterns", "sk.letterPattern", {}),
  /* ---------- Grade 1 ---------- */
  S("sk-1-home-row", "The home row", "1", "typing", "Home row", "sk.homeRow", {}),
  S("sk-1-type-home", "Type home-row words", "1", "typing", "Typing practice", "sk.typePhrase", { stage: "home" }),
  S("sk-1-days", "Days of the week", "1", "skills", "Calendars", "sk.calendar", { mode: "dayAfter" }),
  B("sk-1-organise", "Staying organised", "1", "Organisation", "organise1"),
  S("sk-1-counting-patterns", "Number patterns", "1", "thinking", "Sequences", "sk.sequence", { set: "count" }),
  /* ---------- Grade 2 ---------- */
  S("sk-2-fingers", "Which finger? (letters)", "2", "typing", "Finger placement", "sk.finger", { max: 3 }),
  S("sk-2-type-words", "Type home and top row words", "2", "typing", "Typing practice", "sk.typePhrase", { stage: "homeTop" }),
  S("sk-2-calendar", "Read a calendar", "2", "skills", "Calendars", "sk.calendar", { mode: "weekday" }),
  S("sk-2-schedule", "When will I finish?", "2", "skills", "Time management", "sk.schedule", { maxBlocks: 2, minStep: 15 }),
  S("sk-2-analogies", "Word analogies", "2", "thinking", "Analogies", "sk.analogy", { tier: "easy" }),
  /* ---------- Grade 3 ---------- */
  S("sk-3-fingers", "Which finger? (all keys)", "3", "typing", "Finger placement", "sk.finger", {}),
  S("sk-3-shortcuts", "Keyboard shortcuts", "3", "typing", "Shortcuts", "sk.shortcut", { set: "basic" }),
  S("sk-3-type-sentences", "Type sentences", "3", "typing", "Typing practice", "sk.typePhrase", { stage: "sentence" }),
  S("sk-3-fact-opinion", "Fact or opinion?", "3", "media", "Fact and opinion", "sk.factOpinion", {}),
  S("sk-3-elimination", "Eliminate wrong answers", "3", "tests", "Process of elimination", "sk.elimination", { mode: "choice" }),
  B("sk-3-goals", "Setting clear goals", "3", "Goal setting", "goals3"),
  /* ---------- Grade 4 ---------- */
  S("sk-4-wpm", "Words per minute", "4", "typing", "Typing speed", "sk.wpm", { mode: "gross" }),
  B("sk-4-notes", "Taking good notes", "4", "Note-taking", "notes"),
  S("sk-4-time-blocks", "Plan time blocks", "4", "skills", "Time management", "sk.schedule", {}),
  S("sk-4-logic-grid", "Logic grid puzzles (3 × 3)", "4", "thinking", "Deduction", "sk.deduction", { small: 3, big: 3 }),
  S("sk-4-odd-one", "Odd one out: words and numbers", "4", "thinking", "Classifying", "sk.oddOne", { mode: "mixed" }),
  /* ---------- Grade 5 ---------- */
  S("sk-5-accuracy", "Typing accuracy", "5", "typing", "Typing accuracy", "sk.accuracy", {}),
  S("sk-5-backplan", "Plan backwards from a deadline", "5", "skills", "Planning", "sk.backPlan", { weekdays: false }),
  B("sk-5-sources", "Trustworthy sources", "5", "Evaluating sources", "credible"),
  B("sk-5-mindset", "Growth mindset", "5", "Growth mindset", "mindset"),
  S("sk-5-patterns", "Number sequences", "5", "thinking", "Sequences", "sk.sequence", { set: "patterns" }),
  /* ---------- Grade 6 ---------- */
  S("sk-6-type-punct", "Type with punctuation", "6", "typing", "Typing practice", "sk.typePhrase", { stage: "punct" }),
  S("sk-6-spaced", "Spaced repetition schedules", "6", "skills", "Memory", "sk.spaced", { mode: "day" }),
  B("sk-6-test-strategies", "Test-taking strategies", "6", "Test strategies", "testStrat"),
  S("sk-6-analogies", "Harder analogies", "6", "thinking", "Analogies", "sk.analogy", { tier: "hard" }),
  S("sk-6-date-span", "Days between dates", "6", "skills", "Calendars", "sk.calendar", { mode: "span" }),
  /* ---------- Grade 7 ---------- */
  S("sk-7-net-wpm", "Net typing speed", "7", "typing", "Typing speed", "sk.wpm", { mode: "net" }),
  B("sk-7-url", "Clues in web addresses", "7", "Evaluating websites", "url"),
  B("sk-7-smart", "SMART goals", "7", "Goal setting", "smart"),
  S("sk-7-elimination", "Elimination with estimates", "7", "tests", "Process of elimination", "sk.elimination", { mode: "multi" }),
  S("sk-7-pomodoro", "Focus blocks and breaks", "7", "skills", "Time management", "sk.timeMath", { mode: "pomodoro" }),
  S("sk-7-project-steps", "Order the steps of a project", "7", "skills", "Planning", "sk.sortSteps", { sets: ["project"] }),
  /* ---------- Grade 8 ---------- */
  S("sk-8-shortcuts", "More keyboard shortcuts", "8", "typing", "Shortcuts", "sk.shortcut", { set: "adv" }),
  S("sk-8-logic-grid", "Logic grid puzzles (4 × 4)", "8", "thinking", "Deduction", "sk.deduction", { small: 3, big: 4 }),
  B("sk-8-note-methods", "Note-taking methods", "8", "Note-taking", "noteMethods"),
  S("sk-8-study-week", "Weekly study plans", "8", "skills", "Time management", "sk.timeMath", { mode: "week" }),
  /* ---------- Grade 9 ---------- */
  S("sk-9-knights", "Knights and knaves (2 people)", "9", "thinking", "Logic puzzles", "sk.knights", {}),
  B("sk-9-lateral", "Lateral reading and fact-checking", "9", "Fact-checking", "lateral"),
  S("sk-9-backplan", "Plan backwards on school days", "9", "skills", "Planning", "sk.backPlan", { weekdays: true }),
  B("sk-9-focus", "Focus and distractions", "9", "Focus", "focus"),
  /* ---------- Grade 10 ---------- */
  S("sk-10-knights", "Knights and knaves (3 people)", "10", "thinking", "Logic puzzles", "sk.knights", { three: true }),
  B("sk-10-bias", "Spotting bias", "10", "Bias", "bias"),
  S("sk-10-sequences", "Advanced sequences", "10", "thinking", "Sequences", "sk.sequence", { set: "hard" }),
  S("sk-10-exam-timing", "Exam time planning", "10", "tests", "Exam strategy", "sk.timeMath", { mode: "exam" }),
  /* ---------- Grade 11 ---------- */
  B("sk-11-fallacies", "Logical fallacies", "11", "Reasoning", "fallacies"),
  S("sk-11-research-steps", "The research process", "11", "media", "Research process", "sk.sortSteps", { sets: ["research"] }),
  S("sk-11-type-passage", "Type a passage", "11", "typing", "Typing practice", "sk.typePhrase", { stage: "passage" }),
  S("sk-11-spaced-count", "Counting spaced reviews", "11", "skills", "Memory", "sk.spaced", { mode: "count" }),
  /* ---------- Grade 12 ---------- */
  B("sk-12-citations", "Citing sources", "12", "Citations", "citations"),
  S("sk-12-project-plan", "Long project planning", "12", "skills", "Planning", "sk.backPlan", { weekdays: true, maxTasks: 4 }),
  S("sk-12-knights", "Knights and knaves: counting statements", "12", "thinking", "Logic puzzles", "sk.knights", { three: true, count: true }),
  B("sk-12-resilience", "Resilience and setbacks", "12", "Resilience", "resilience"),
  /* ---------- College ---------- */
  S("sk-col-study-hours", "Credit hours and study time", "college", "skills", "Time management", "sk.timeMath", { mode: "credit" }),
  B("sk-col-fallacies", "Subtle fallacies", "college", "Reasoning", "fallacyAdv"),
  B("sk-col-peer-review", "Peer review and research quality", "college", "Academic research", "peerReview"),
  S("sk-col-logic-grid", "Logic grid puzzles (5 × 5)", "college", "thinking", "Deduction", "sk.deduction", { small: 4, big: 5 }),
  S("sk-col-typing-speed", "Typing speed tests", "college", "typing", "Typing speed", "sk.wpm", { mode: "net", big: true }),
];
export const SKILLS = [...BASE_SKILLS, ...more.SKILLS];
