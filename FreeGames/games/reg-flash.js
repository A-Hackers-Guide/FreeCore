// Flashcard games: three DOM-based games played with the decks made in FreeBooks (read-only),
// plus a built-in sample deck. Merged into games/index.js. `dom: true` = no canvas / runner loop;
// app.js opens them with the screen from games/flashcards.js (lib/flashui.js).
const svg = (c1, c2, body) => `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/>${body}</svg>`;
const CARD = (x, y, r, fill = "#fffdf8") => `<rect x="${x}" y="${y}" width="22" height="30" rx="3" fill="${fill}" stroke="#2b3a67" stroke-width="1.2" transform="rotate(${r} ${x + 11} ${y + 15})"/>`;
const COMMON = { cat: "study", dom: true, tv: false, kids: false, words: true, daily: false,
  note: "Plays with your FreeBooks flashcard decks. Nothing here changes your FreeBooks review schedule." };

export default [
  {
    ...COMMON, id: "flash-match", name: "Flashcard Match", genre: "Memory match", color: "#3b6fd8",
    desc: "Match each term with its definition on a board of 6 to 8 pairs, against the clock. Uses your FreeBooks decks, or a sample deck.",
    help: ["Tap a term, then the definition that goes with it. Matched pairs disappear.", "The clock runs until every pair is found; each wrong pair adds 2 seconds.", "Your best time is kept for each deck."],
    keys: [["Tab / Enter", "Move and choose a tile"]], touchHelp: "Touch: tap a term, then its definition.",
    score: "time",
    badges: [{ id: "fast", label: "Quick match", desc: "Clear a board with no misses" }],
    art: svg("#6f9bf0", "#2b4ea8", CARD(10, 16, -12) + CARD(32, 18, 10, "#ffe9a8") + `<path d="M24 34l8-2" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>`),
  },
  {
    ...COMMON, id: "flash-quickfire", name: "Flashcard Quick Fire", genre: "Quick quiz", color: "#e0662a",
    desc: "60 seconds of multiple choice. Each definition has four terms to pick from, and a streak multiplier rewards runs of right answers.",
    help: ["A definition appears with four terms. Pick the right one.", "Three right answers in a row raise the multiplier (x2, x3 ... up to x5). A wrong answer resets it.", "Press 1 to 4 on a keyboard, or tap."],
    keys: [["1 2 3 4", "Choose an answer"]], touchHelp: "Touch: tap an answer.",
    score: "high",
    badges: [{ id: "streak10", label: "On fire", desc: "Get 10 right in a row" }],
    art: svg("#f6a15a", "#b8420f", `<path d="M36 8L18 36h12l-4 20 20-30H34z" fill="#fff4cf" stroke="#7a2a05" stroke-width="1.5" stroke-linejoin="round"/>`),
  },
  {
    ...COMMON, id: "flash-falling", name: "Falling Words", genre: "Typing quiz", color: "#2f9e6b",
    desc: "A definition drops down the screen. Type or tap the matching term before it lands. It gets faster as you go, and you have three lives.",
    help: ["A definition falls toward the ground.", "Type the matching term (case and accents don't matter) or tap one of the four choices before it lands.", "Missing one costs a life. Every 5 right answers it speeds up."],
    keys: [["Letters", "Type the term"], ["Enter", "Check"], ["Tab", "Move to the choices"]], touchHelp: "Touch: tap one of the four terms.",
    score: "high",
    badges: [{ id: "lvl5", label: "Word storm", desc: "Reach level 5" }],
    art: svg("#53c795", "#14683f", `<g fill="#fff" font-family="sans-serif" font-weight="800" font-size="11"><text x="8" y="22">abc</text><text x="30" y="38">xyz</text></g><path d="M0 54h64v10H0z" fill="#0c3d26" opacity=".6"/>`),
  },
];
