// Round-3 registry: words games (merged into games/index.js).
const svg = (c1, c2, body) => `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/>${body}</svg>`;
const W = "#fff";
const PASS = (min = 2) => [2, 3, 4, 5, 6].filter((n) => n >= min).map((n) => ({ id: "p" + n, label: n + " players", players: n }));

export default [
  /* ------------------------------------------------------------- rungs */
  {
    id: "rungs", name: "Rungs", cat: "puzzle", genre: "Word ladder", color: "#3a8f6a",
    desc: "Climb from the start word to the goal word one rung at a time. Each rung changes exactly one letter, and every rung must be a real word. Can you match par, the shortest possible climb?",
    help: ["Change exactly one letter of the current word to make a new real word.", "Reach the goal word at the top of the ladder in as few steps as you can. Par is the shortest possible ladder.", "Stuck? Hint climbs the next rung of a shortest ladder for you and adds 1 extra step. Undo takes back your last rung.", "Easy uses 4-letter words, Normal 5-letter words, Hard longer climbs."],
    keys: [["A–Z", "Type a word"], ["Enter", "Climb (submit word)"], ["Backspace", "Delete"], ["Arrows", "Move over the keyboard and the Undo / Hint / Climb buttons"]],
    touchHelp: "Touch: tap letters on the keyboard, then Climb. Undo, Hint and Climb sit under the keyboard.",
    padHelp: "Controller / remote: arrows move over the keyboard and buttons, A presses, X deletes, Y climbs.",
    diffs: ["Easy", "Normal", "Hard"], score: "low", unit: "steps", winnable: true, daily: true, tv: true, words: true,
    badges: [{ id: "par", label: "On par", desc: "Finish a ladder in par steps" }, { id: "nohint", label: "Bare hands", desc: "Finish a Hard ladder without hints" }, { id: "daily", label: "Daily climber", desc: "Finish the daily ladder" }],
    art: svg("#5fd39b", "#1d5a42", `<g stroke="#f4e3c1" stroke-width="3.5" stroke-linecap="round"><path d="M20 6v54M44 6v54"/><path d="M20 16h24M20 30h24M20 44h24" stroke-width="3"/></g><g font-family="sans-serif" font-weight="800" font-size="8" fill="#123" text-anchor="middle"><rect x="17" y="9" width="30" height="11" rx="3" fill="${W}"/><text x="32" y="17.5">GOAL</text><rect x="17" y="38" width="30" height="11" rx="3" fill="#ffd43b"/><text x="32" y="46.5">COLD</text></g>`),
  },
  /* -------------------------------------------------------- letterdash */
  {
    id: "letterdash", name: "Letter Dash", cat: "puzzle", genre: "Anagram race", color: "#e8590c",
    desc: "Seven letters, ninety seconds. Spell as many words as you can from the rack. Find a word that uses all seven letters for a big bonus. Play solo or pass the device around and see who dashes best on the same rack.",
    help: ["Make words of 3 or more letters using the rack. Each rack letter can be used once per word.", "Longer words score more: 3 letters = 1, 4 = 2, 5 = 4, 6 = 6, 7 letters = 10 + 10 bonus for using the whole rack.", "You have 90 seconds. Shuffle the rack if you get stuck.", "Pass and play: every player gets the same rack in turn, then the scores are ranked."],
    keys: [["A–Z", "Type"], ["Enter", "Submit word"], ["Backspace", "Delete"], ["Space", "Shuffle"], ["Arrows", "Move over tiles / buttons"]],
    touchHelp: "Touch: tap rack tiles to spell, tap Enter to submit. Tap a spelled letter to return it; Shuffle mixes the rack.",
    padHelp: "Controller / remote: arrows move over tiles and buttons, A presses, X deletes, Y submits.",
    modes: [{ id: "solo", label: "Solo", players: 1 }, ...PASS(2)],
    score: "high", daily: true, tv: true, pass: true, words: true,
    badges: [{ id: "seven", label: "Full rack", desc: "Find a word that uses all seven letters" }, { id: "twenty", label: "Dasher", desc: "Find 20 words in one round" }, { id: "fifty", label: "Half century", desc: "Score 50 points in one round" }],
    art: svg("#ffa94d", "#b0360a", `<g font-family="sans-serif" font-weight="800" font-size="11" text-anchor="middle" fill="#5a1d00">${["D", "A", "S", "H"].map((c, i) => `<rect x="${6 + i * 13.5}" y="34" width="12" height="14" rx="2.5" fill="#fff4e0"/><text x="${12 + i * 13.5}" y="45">${c}</text>`).join("")}</g><circle cx="44" cy="18" r="10" fill="none" stroke="${W}" stroke-width="3"/><path d="M44 18V12M44 18l4 3" stroke="${W}" stroke-width="2.5" stroke-linecap="round"/><path d="M8 16h18M12 22h12" stroke="${W}" stroke-opacity=".7" stroke-width="2.5" stroke-linecap="round"/>`),
  },
  /* --------------------------------------------------------------- owl */
  {
    id: "owl", name: "Know-It-Owl", cat: "puzzle", genre: "Trivia quiz", color: "#7048e8",
    desc: "A friendly quiz owl with hundreds of original questions across eight categories. Race the clock solo, or spin the category wheel with friends and be the first to collect a feather from every category.",
    help: ["Pick the right answer out of four. Answer quickly: faster answers score more points.", "Solo: 10 questions, 15 seconds each.", "Pass and play: spin the category wheel on your turn. A right answer earns that category's feather and another spin (up to 3 in a row); a wrong answer passes the device.", "The wheel always lands on a category you still need. First to collect all 8 feathers wins; after 12 rounds the most feathers wins (ties go to points)."],
    keys: [["1–4", "Pick an answer"], ["Arrows", "Move between answers"], ["Enter / Space", "Choose / continue"]],
    touchHelp: "Touch: tap an answer; tap the big button to continue or spin.",
    padHelp: "Controller / remote: arrows move between answers, A chooses or continues.",
    modes: [{ id: "solo", label: "Solo quiz", players: 1 }, ...PASS(2)],
    score: "high", daily: true, tv: true, pass: true, words: true,
    badges: [{ id: "perfect", label: "Wise owl", desc: "Answer all 10 solo questions correctly" }, { id: "quick", label: "Quick wit", desc: "Answer a question correctly in under 2 seconds" }, { id: "feathers", label: "Full plumage", desc: "Win a pass-and-play game" }],
    art: svg("#9775fa", "#3b1f8f", `<ellipse cx="32" cy="38" rx="17" ry="20" fill="#c9a26b"/><ellipse cx="32" cy="43" rx="10" ry="12" fill="#f3e2c4"/><circle cx="25" cy="29" r="7" fill="${W}"/><circle cx="39" cy="29" r="7" fill="${W}"/><circle cx="25" cy="29" r="3.2" fill="#222"/><circle cx="39" cy="29" r="3.2" fill="#222"/><path d="M29.5 34l2.5 4 2.5-4z" fill="#f59f00"/><path d="M16 22l5-8 4 7M48 22l-5-8-4 7" fill="#c9a26b"/><text x="52" y="56" font-family="sans-serif" font-weight="900" font-size="14" fill="#ffd43b">?</text>`),
  },
  /* ------------------------------------------------------------ doodle */
  {
    id: "doodle", name: "Doodle Pass", cat: "puzzle", genre: "Draw and guess", color: "#d6336c",
    desc: "A draw-and-guess party game for one device. The drawer secretly sees a word and has 60 seconds to sketch it while everyone else shouts guesses. Whoever guesses first scores, and so does the artist.",
    help: ["On your turn, peek at the secret word (nobody else looks!), then draw it. No letters or numbers.", "Everyone else shouts out guesses. When someone gets it, the artist taps Done! and then their name: the guesser gets 2 points and the artist 1 (2 if it was guessed with 40+ seconds left).", "Rounds continue until everyone has drawn twice. Most points wins."],
    keys: [["Mouse", "Draw"], ["Arrows", "Move the pen cursor (push against an edge to reach the toolbar)"], ["Space / Enter", "Pen down / up, press buttons"], ["X", "Undo stroke (skip word on the word card)"], ["C", "Done drawing"]],
    touchHelp: "Touch: draw with your finger. Tap colours, sizes, eraser, undo, clear and Done! on the toolbar; tap a name when someone guesses.",
    padHelp: "Controller / remote: arrows move the pen, A toggles pen down, X undoes, Y finishes the drawing. Press a direction again at the paper's edge to reach the toolbar; from the toolbar, arrows past the last button return to the pen.",
    tour: "One artist at a time peeks at a secret word and has 60 seconds to draw it while everyone else shouts guesses. When someone gets it, the artist taps Done! and then the guesser's name: the guesser gets 2 points, the artist 1 (2 if guessed with 40+ seconds left). Everyone draws twice; most points wins.",
    modes: PASS(3), score: "none", tv: true, pass: true, words: true,
    badges: [{ id: "quickdraw", label: "Quick draw", desc: "Have your drawing guessed with 40+ seconds left" }, { id: "artist", label: "Gallery night", desc: "Win a game of Doodle Pass" }],
    art: svg("#ff8cc6", "#8f1d4c", `<rect x="9" y="10" width="46" height="36" rx="4" fill="${W}"/><path d="M16 38c6-14 12-14 16-6s10 6 15-10" stroke="#2f6fed" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="22" cy="20" r="4" fill="#ffd43b"/><path d="M40 58l14-20 4 3-14 20-6 2z" fill="#ffd43b" stroke="#5a1d00" stroke-width="1.2"/>`),
  },
  /* -------------------------------------------------------------- echo */
  {
    id: "echo", name: "Echo Pads", cat: "puzzle", genre: "Memory sequence", color: "#1c7ed6",
    desc: "Four glowing pads, each with its own tone and shape. Watch the pattern, then echo it back. The pattern grows by one every round. How long can you keep up?",
    help: ["Watch and listen as the pads light up, then repeat the pattern in the same order.", "Each round adds one more step. One mistake ends the game.", "Speed mode plays the pattern faster and faster.", "Pass and play: repeat the shared pattern, then add one pad of your own and pass. Miss and you're out; last player standing wins."],
    keys: [["↑ ← → ↓", "Press the matching pad"], ["1–4", "Pads 1–4"], ["Enter / Space", "Continue"]],
    touchHelp: "Touch: tap the pads.",
    padHelp: "Controller / remote: the D-pad directions are the four pads (up, left, right, down). A continues.",
    modes: [{ id: "solo", label: "Solo", players: 1 }, { id: "speed", label: "Speed", players: 1 }, ...PASS(2)],
    score: "high", daily: true, tv: true, pass: true,
    badges: [{ id: "ten", label: "Echo chamber", desc: "Repeat a 10-step pattern" }, { id: "twenty", label: "Perfect pitch", desc: "Repeat a 20-step pattern" }, { id: "last", label: "Last echo", desc: "Win a pass-and-play game" }],
    art: svg("#4dabf7", "#0b3a6e", `<path d="M32 8l12 12-12 12-12-12z" fill="#ffd43b"/><path d="M8 32l12-12 12 12-12 12z" fill="#e5484d"/><path d="M56 32L44 20 32 32l12 12z" fill="#2bb673"/><path d="M32 56L20 44l12-12 12 12z" fill="#9b5cf0"/><circle cx="32" cy="32" r="5" fill="${W}"/>`),
  },
  /* ---------------------------------------------------------- twinflip */
  {
    id: "twinflip", name: "Twin Flip", cat: "puzzle", genre: "Memory pairs", color: "#0ca678",
    desc: "A table of face-down cards hides pairs of hand-drawn icons: kites, teapots, anchors and more. Flip two at a time and remember where everything is. Solo for the fewest moves, or take turns with friends and collect the most pairs.",
    help: ["Flip two cards. If they show the same icon you keep the pair; otherwise they flip back.", "Solo: clear the table in as few moves as possible (a move is two flips).", "Pass and play: find a pair and you go again; miss and it's the next player's turn. Most pairs wins."],
    keys: [["Arrows", "Move the cursor"], ["Space / Enter", "Flip a card"]],
    touchHelp: "Touch: tap a card to flip it.",
    padHelp: "Controller / remote: D-pad moves the cursor, A flips.",
    modes: [{ id: "solo", label: "Solo", players: 1 }, ...PASS(2)],
    diffs: ["Small (4×3)", "Medium (4×4)", "Large (6×5)"], score: "low", unit: "moves", winnable: true, tv: true, pass: true,
    badges: [{ id: "perfect", label: "Photographic", desc: "Clear a Medium or Large table with no more than 4 misses" }, { id: "streak", label: "Hot streak", desc: "Find 4 pairs in a row without a miss" }, { id: "large", label: "Big table", desc: "Clear a Large table" }],
    art: svg("#38d9a9", "#0b5e45", `<rect x="8" y="12" width="20" height="28" rx="3" fill="${W}" transform="rotate(-8 18 26)"/><rect x="36" y="12" width="20" height="28" rx="3" fill="${W}" transform="rotate(8 46 26)"/><path d="M13 27l5-8 5 8-5 8z" fill="#e5484d" transform="rotate(-8 18 26)"/><path d="M41 27l5-8 5 8-5 8z" fill="#e5484d" transform="rotate(8 46 26)"/><rect x="22" y="40" width="20" height="18" rx="3" fill="#087f5b" stroke="${W}" stroke-width="1.5"/><circle cx="32" cy="49" r="4" fill="none" stroke="${W}" stroke-width="1.5"/>`),
  },
];
