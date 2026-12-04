// Round-3 registry: board games (merged into games/index.js).
const svg = (c1, c2, body) => `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/>${body}</svg>`;

export default [
  // @mill
  {
    id: "mill", name: "Mill Stones", cat: "board", genre: "Morris / mill game", color: "#9a6a3a",
    desc: "The old merels game on a carved wooden board. Place nine stones each, then slide them along the lines. Line up three in a row to form a mill and take an enemy stone.",
    help: [
      "Placing: take turns putting your nine stones on empty points.",
      "Moving: once all stones are placed, slide one of your stones along a line to a neighbouring empty point.",
      "Three of your stones in a straight line (a mill) lets you remove one enemy stone. Stones inside a mill are safe unless every enemy stone is in one.",
      "Down to three stones? You may fly: jump a stone to any empty point.",
      "You lose with only two stones left or when you can't move. 50 moves in a row without a mill is a draw.",
    ],
    keys: [["Arrows", "Move the cursor between points"], ["Space / Enter", "Place / pick up / drop / remove"], ["X", "Cancel selection"], ["U", "Undo"]],
    touchHelp: "Touch: tap a point to place a stone; tap one of your stones, then a highlighted point to move it; tap a glowing enemy stone to remove it. Undo button under the board.",
    padHelp: "Controller / TV remote: D-pad jumps to the nearest point in that direction, A places / picks / drops / removes, X cancels, Y undoes. B (Back) pauses.",
    modes: [{ id: "ai", label: "vs Computer", players: 1 }, { id: "pvp", label: "2 players, one device", players: 2 }],
    diffs: ["Easy", "Normal", "Hard"], score: "none", tv: true,
    badges: [{ id: "win", label: "Miller", desc: "Beat the computer" }, { id: "hard", label: "Master miller", desc: "Beat the computer on Hard" }, { id: "double", label: "Double mill", desc: "Form two mills with one move" }, { id: "flawless", label: "Untouched", desc: "Beat the computer without losing a stone" }],
    art: svg("#d9a868", "#7a4a22", `<g fill="none" stroke="#3b2210" stroke-width="2.2"><rect x="8" y="8" width="48" height="48"/><rect x="18" y="18" width="28" height="28"/><rect x="27" y="27" width="10" height="10"/><path d="M32 8v19M32 37v19M8 32h19M37 32h19"/></g><circle cx="8" cy="8" r="5" fill="#f4ede0" stroke="#3b2210"/><circle cx="32" cy="8" r="5" fill="#f4ede0" stroke="#3b2210"/><circle cx="56" cy="8" r="5" fill="#f4ede0" stroke="#3b2210"/><circle cx="18" cy="46" r="5" fill="#2a2a30" stroke="#000"/><circle cx="46" cy="18" r="5" fill="#2a2a30" stroke="#000"/><circle cx="37" cy="37" r="5" fill="#2a2a30" stroke="#000"/>`),
  },
  // @rollcall
  {
    id: "rollcall", name: "Roll Call", cat: "board", genre: "Dice scoring", color: "#c2412d",
    desc: "Five dice, three rolls, thirteen boxes to fill. Hold the dice you like, chase runs and sets, and pick the best box for every turn. Solo, daily dice, vs the computer or pass the dice around.",
    help: [
      "Each turn: roll all five dice, then up to two more rolls. Tap dice to hold them between rolls.",
      "After your last roll (or earlier) pick an empty box to score. Every box is used exactly once; you can score 0 in any box.",
      "Top boxes (Ones to Sixes) score the sum of that face. 63 or more in the top section earns a 35-point bonus.",
      "Three Alike / Four Alike: total of all dice. Full House (three + two): 25. Small Run (four in a row): 30. Big Run (five in a row): 40. Five Alike: 50. Any Dice: total of all dice.",
      "Each extra Five Alike after the first scores a 100-point bonus. Thirteen turns; highest total wins.",
    ],
    keys: [["Space / Enter", "Roll (on the Roll button) / hold die / score box"], ["Arrows", "Move between dice, Roll and the score boxes"], ["1–5", "Hold / release a die"], ["R", "Roll"], ["X", "Back to the dice"]],
    touchHelp: "Touch: tap Roll, tap dice to hold them, then tap a box on the score card to score it (tap again to confirm). On a phone, tap a player's name at the top to see their card.",
    padHelp: "Controller / TV remote: D-pad moves between dice, Roll and the score boxes, A holds a die / rolls / scores, Y rolls, X jumps back to the dice. B (Back) pauses.",
    modes: [{ id: "solo", label: "Solo", players: 1 }, { id: "ai", label: "vs Computer", players: 1 }, { id: "p2", label: "2 players", players: 2 }, { id: "p3", label: "3 players", players: 3 }, { id: "p4", label: "4 players", players: 4 }, { id: "p5", label: "5 players", players: 5 }, { id: "p6", label: "6 players", players: 6 }],
    score: "high", daily: true, pass: true, tv: true,
    tour: "Roll five dice up to three times per turn, holding the ones you want to keep, then score them in one of thirteen boxes. Fill all thirteen boxes; a top-section total of 63 adds a 35-point bonus.",
    badges: [{ id: "five", label: "All alike", desc: "Roll Five Alike" }, { id: "bonus", label: "Top marks", desc: "Earn the upper-section bonus" }, { id: "s250", label: "Big roller", desc: "Score 250 or more in one game" }, { id: "beat", label: "Out-rolled", desc: "Beat the computer" }],
    art: svg("#e8694f", "#7d1f12", `<g transform="rotate(-12 22 26)"><rect x="8" y="12" width="28" height="28" rx="6" fill="#fffaf2" stroke="#7d1f12" stroke-width="1.5"/><circle cx="15" cy="19" r="2.6" fill="#2a1a16"/><circle cx="22" cy="26" r="2.6" fill="#2a1a16"/><circle cx="29" cy="33" r="2.6" fill="#2a1a16"/></g><g transform="rotate(14 42 42)"><rect x="28" y="28" width="28" height="28" rx="6" fill="#fffaf2" stroke="#7d1f12" stroke-width="1.5"/><circle cx="35" cy="35" r="2.6" fill="#c2412d"/><circle cx="49" cy="35" r="2.6" fill="#c2412d"/><circle cx="42" cy="42" r="2.6" fill="#c2412d"/><circle cx="35" cy="49" r="2.6" fill="#c2412d"/><circle cx="49" cy="49" r="2.6" fill="#c2412d"/></g>`),
  },
  // @eights
  {
    id: "eights", name: "Switch Eights", cat: "cards", genre: "Shedding card game", color: "#1f7a4d",
    desc: "Shed your hand first! Match the top card by suit or rank, play an eight to switch the suit, and watch out for draw-twos, skips and reverses. Against up to three computer players or pass the device.",
    help: [
      "Play a card that matches the top of the discard pile by suit or by rank.",
      "Eights are wild: play one any time and choose the next suit.",
      "Can't play (or don't want to)? Draw a card. If the drawn card fits you may play it, otherwise your turn ends.",
      "House rules (settings): a 2 makes the next player draw two (they can pass it on with another 2), a Queen skips the next player, an Ace reverses direction (with two players it skips). If nobody can play and the deck is empty, the lowest hand wins.",
      "First to empty their hand wins the hand. Play a single hand or rounds to 100 points (setting): cards left in the other hands score for the winner (eights 50, faces 10, others face value).",
    ],
    keys: [["← →", "Choose a card (or the deck / Pass button)"], ["↑ ↓", "Move between your hand and the deck"], ["Space / Enter", "Play the card / draw / pass / confirm"], ["C", "Draw a card (or pass after drawing)"], ["X", "Cancel the suit choice"]],
    touchHelp: "Touch: tap a bright card to play it, tap the deck to draw, tap Pass after drawing. Pick a suit from the four big buttons after an eight. In pass-and-play, tap the button on the cover screen to show your hand.",
    padHelp: "Controller / TV remote: ◀ ▶ choose a card, A plays it, Y draws (or passes after drawing), ▲ moves to the deck and Pass button, ▼ back to your hand. After an eight, ◀ ▶ pick a suit, A confirms, X cancels. B (Back) pauses.",
    modes: [{ id: "ai", label: "vs Computer", players: 1 }, { id: "p2", label: "2 players (pass)", players: 2 }, { id: "p3", label: "3 players (pass)", players: 3 }, { id: "p4", label: "4 players (pass)", players: 4 }],
    diffs: ["Easy", "Normal", "Hard"], score: "none", pass: true, tv: true,
    settings: [
      { id: "opps", label: "Computer players", options: [[1, "1"], [2, "2"], [3, "3"]], def: 2 },
      { id: "length", label: "Game length", options: [["hand", "Single hand"], ["100", "Rounds to 100 points"]], def: "hand" },
      { id: "twos", label: "2 = next player draws two", options: [["on", "On"], ["off", "Off"]], def: "on" },
      { id: "queens", label: "Queen skips", options: [["on", "On"], ["off", "Off"]], def: "on" },
      { id: "aces", label: "Ace reverses", options: [["on", "On"], ["off", "Off"]], def: "off" },
    ],
    badges: [{ id: "win", label: "Shed it", desc: "Win a hand against the computer" }, { id: "full", label: "Full table", desc: "Win against three computer players" }, { id: "eightout", label: "Wild finish", desc: "Go out with an eight" }, { id: "stack", label: "Pass it on", desc: "Answer a draw-two with your own 2" }],
    art: svg("#2a9a62", "#0b3a24", `<g transform="rotate(-16 26 36)"><rect x="12" y="16" width="26" height="36" rx="3.5" fill="#fffdf8" stroke="#b8c2b8"/><text x="16" y="26" font-family="system-ui,sans-serif" font-weight="800" font-size="9" fill="#1e2430">8</text><path d="M25 32c-5 0-5 7 0 7s5-7 0-7z" fill="#1e2430"/></g><g transform="rotate(12 40 34)"><rect x="27" y="14" width="26" height="36" rx="3.5" fill="#fffdf8" stroke="#b8c2b8"/><text x="31" y="24" font-family="system-ui,sans-serif" font-weight="800" font-size="9" fill="#c8323c">8</text><path d="M40 40c-6-5-6-10 0-6 6-4 6 1 0 6z" fill="#c8323c"/></g><path d="M44 54a10 10 0 1 0-20 0" fill="none" stroke="#ffd43b" stroke-width="3"/><path d="M44 54l-4-3M44 54l3-4" stroke="#ffd43b" stroke-width="3" stroke-linecap="round"/>`),
  },
  // @pegleap
  {
    id: "pegleap", name: "Peg Leap", cat: "puzzle", genre: "Peg solitaire", color: "#8a5a2b",
    desc: "Jump pegs over each other to clear the board until only one is left. Twelve boards from the classic cross to brand-new shapes, with undo and hints.",
    help: [
      "Pick a peg, then jump it over a neighbouring peg into an empty hole straight beyond. The jumped peg is removed.",
      "Jumps go along the board's lines: up, down, left and right (and along the slants on the triangle and lozenge boards).",
      "The game ends when no jump is left. Fewer pegs is better; one peg is a win, and one peg on the target hole (the dashed ring, usually the starting hole) is a bullseye.",
      "Undo as much as you like. Hint shows a jump that still leads to a one-peg finish, when it can find one quickly.",
    ],
    keys: [["Arrows", "Move the cursor"], ["Space / Enter", "Pick a peg / jump"], ["X", "Cancel (undo when nothing is picked)"], ["U", "Undo"], ["H / C", "Hint"], ["N", "Board list"]],
    touchHelp: "Touch: tap a peg, then tap a glowing hole to jump (or drag the peg there). Undo, Hint, Restart and Boards buttons sit under the board. Tap a board in the list to play it.",
    padHelp: "Controller / TV remote: D-pad moves, A picks a peg / jumps, X cancels (or undoes), Y shows a hint and puts the cursor on its landing hole, so A plays it. Undo / Hint / Restart / Boards sit below the board. B (Back) pauses.",
    score: "low", unit: "pegs", winnable: true, tv: true,
    badges: [{ id: "one", label: "Last peg standing", desc: "Finish any board with one peg" }, { id: "centre", label: "Bullseye", desc: "Finish with one peg on the board's target hole (the dashed ring)" }, { id: "cross", label: "Classic cleared", desc: "Solve the 33-hole cross" }, { id: "five", label: "Peg collector", desc: "Solve five different boards" }],
    art: svg("#c78a4c", "#5a3416", `${[[2, 0], [3, 0], [4, 0], [2, 1], [3, 1], [4, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [0, 3], [1, 3], [2, 3], [4, 3], [5, 3], [6, 3], [0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [2, 5], [3, 5], [4, 5], [2, 6], [3, 6], [4, 6]].map(([x, y]) => `<circle cx="${8 + x * 8}" cy="${8 + y * 8}" r="3" fill="#ffd9a0" stroke="#4a2a10" stroke-width=".8"/>`).join("")}<circle cx="32" cy="32" r="3" fill="#3a200c"/>`),
  },
  // @foxhens
  {
    id: "foxhens", name: "Fox & Hens", cat: "board", genre: "Hunt game", color: "#d9661f",
    desc: "One sly fox against thirteen hens on a cross-shaped farmyard. The hens march forward to corner the fox; the fox jumps and gobbles any hen left unguarded.",
    help: [
      "The board's lines run across, up and down, plus diagonals through every other point (the centre and the points in line with it). Pieces only move along lines.",
      "Hens move one step forward (up the board, straight or along a diagonal) or sideways, never backwards. They can't jump.",
      "The fox moves one step in any direction along a line, or jumps over an adjacent hen into the empty point beyond to capture it. It may keep jumping in one turn.",
      "Hens win by trapping the fox so it cannot move (or by filling the nine points of the coop at the top).",
      "The fox wins by eating five hens (fewer than nine left can't trap it), if the hens can't move, or if it survives 80 hen moves.",
      "Hens move first. Undo takes back your last turn (and the computer's reply).",
    ],
    keys: [["Arrows", "Move the cursor between points"], ["Space / Enter", "Pick a piece / move there"], ["X", "Cancel / stop a jump chain"], ["U / C", "Undo"]],
    touchHelp: "Touch: tap your piece, then a highlighted point. During a fox jump chain tap the next landing point, or tap the fox to stop. Undo button under the board.",
    padHelp: "Controller / TV remote: D-pad jumps to the nearest point in that direction, A picks / moves, X cancels or ends a jump chain, Y undoes. B (Back) pauses.",
    modes: [{ id: "hens", label: "Play the hens", players: 1 }, { id: "fox", label: "Play the fox", players: 1 }, { id: "pvp", label: "2 players, one device", players: 2 }],
    diffs: ["Easy", "Normal", "Hard"], score: "none", tv: true,
    badges: [{ id: "hens", label: "Cooped up", desc: "Beat the computer fox as the hens" }, { id: "fox", label: "Sly fox", desc: "Win as the fox against the computer hens" }, { id: "triple", label: "Feast", desc: "Capture three hens in one jump chain" }, { id: "safe", label: "Not a feather lost", desc: "Win as the hens without losing a hen" }],
    art: svg("#8fcf6a", "#3d7a2a", `<path d="M24 6h16v18h18v16H40v18H24V40H6V24h18z" fill="#c7a16a" stroke="#6b4a22" stroke-width="2"/><path d="M42 18l6-8 2 9 6 3-5 4-9 2-6-4z" fill="#e8742a" stroke="#7a3410" stroke-width="1.2"/><circle cx="48" cy="20" r="1.1" fill="#1a0d06"/>${[[16, 44], [26, 44], [36, 44], [26, 54], [36, 54], [16, 34]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="#fffaf0" stroke="#8a7a5a"/><path d="M${x - 1} ${y - 4}l1-2 1 2" fill="#e5484d"/>`).join("")}`),
  },
];
