// FreeGames registry: metadata + original tile art for every game. Game code is
// loaded lazily (meta.load()) so the hub stays light.
//
// Fields: id, name, cat (arcade|puzzle|board|cards), genre, desc, help[], keys[[key, action]],
// modes[{id, label, players, split}], diffs[] (difficulty names; default index 1),
// score: "high" | "low" | "time" | "none", winnable (high-score games that can be won),
// daily (seeded daily challenge), tv (fully playable with a remote), versus (2 players),
// orient ("landscape"|"portrait" lock in full screen), badges[{id,label,desc}], color, art (SVG).

const svg = (c1, c2, body) => `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/>${body}</svg>`;
const W = "#fff";

export const CATS = [
  { id: "arcade", label: "Arcade" },
  { id: "puzzle", label: "Puzzle" },
  { id: "board", label: "Board" },
  { id: "cards", label: "Cards" },
];

const AI_MODES = [{ id: "ai", label: "vs Computer", players: 1 }, { id: "pvp", label: "2 players, one device", players: 2 }];
const VS = (solo = "Solo") => [{ id: "solo", label: solo, players: 1 }, { id: "versus", label: "2 players versus", players: 2, split: true }];

export const GAMES = [
  /* ------------------------------------------------------------- arcade */
  {
    id: "cascade", name: "Crate Cascade", cat: "arcade", genre: "Falling blocks", color: "#c97b2a",
    desc: "Stack falling crates of three to five boxes, fill rows to clear them, and keep the warehouse from overflowing.",
    help: ["Crates fall one at a time; complete a full row to clear it.", "Clear several rows at once for big bonuses.", "Speed rises every 10 rows. Hold a crate to swap it later."],
    keys: [["← →", "Move"], ["↑ / X", "Rotate"], ["↓", "Soft drop"], ["Space", "Hard drop"], ["C", "Hold"]], touchHelp: "Touch: D-pad moves and soft-drops, Turn rotates, Drop hard-drops; tap the board to turn and the HOLD panel to hold.",
    diffs: ["Relaxed", "Normal", "Fast"], score: "high", daily: true, tv: true,
    badges: [{ id: "quad", label: "Big clear", desc: "Clear 4 rows at once" }, { id: "r50", label: "Warehouse boss", desc: "Clear 50 rows in one game" }],
    art: svg("#f0a64b", "#8a4b12", `<g stroke="#5a2e08" stroke-width="2"><rect x="10" y="38" width="14" height="14" fill="#f6c27a"/><rect x="24" y="38" width="14" height="14" fill="#f6c27a"/><rect x="38" y="38" width="14" height="14" fill="#e9a04e"/><rect x="38" y="24" width="14" height="14" fill="#e9a04e"/><rect x="24" y="8" width="14" height="14" fill="#fff3d9"/><rect x="24" y="22" width="14" height="0.1" fill="none"/></g><path d="M10 38l14 14M24 38l14 14M38 38l14 14M38 24l14 14M24 8l14 14" stroke="#5a2e08" stroke-width="1.5"/>`),
  },
  {
    id: "shatter", name: "Shatterpoint", cat: "arcade", genre: "Brick breaker", color: "#2f8fd8",
    desc: "Bounce the energy orb, smash every crystal brick and grab power-ups: wide paddle, multi-orb, laser and slow time.",
    help: ["Keep the orb in play with your paddle.", "Where the orb hits the paddle decides its angle.", "Catch falling capsules for power-ups. Clear all bricks to advance."],
    keys: [["← →", "Move paddle"], ["Space", "Launch / fire laser"]], diffs: ["Easy", "Normal", "Hard"], score: "high", tv: true,
    badges: [{ id: "lvl5", label: "Crystal crusher", desc: "Reach level 5" }],
    art: svg("#1d3b6e", "#0b1630", `<g>${[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => `<rect x="${6 + c * 13.5}" y="${8 + r * 7}" width="12" height="5.5" rx="1.5" fill="${["#ff6b8b", "#ffb347", "#6be0ff", "#9d7bff"][r]}"/>`).join("")).join("")}</g><circle cx="36" cy="44" r="3.5" fill="${W}"/><rect x="20" y="54" width="22" height="4" rx="2" fill="#6be0ff"/>`),
  },
  {
    id: "glowworm", name: "Glowworm", cat: "arcade", genre: "Snake", color: "#2bb673",
    desc: "Guide a hungry glowworm through the night garden, eat fireflies to grow, and don't bite yourself. Play a friend in versus mode.",
    help: ["Eat fireflies to grow and score.", "Golden fireflies are worth more but fly away soon.", "Hitting a wall or a worm ends the run (walls wrap on Easy).", "Versus: last worm glowing wins the round."],
    keys: [["Arrows / WASD", "Turn"], ["Space", "Boost (hold)"]], modes: VS(), diffs: ["Easy", "Normal", "Hard"], score: "high", tv: true, versus: true, daily: true,
    badges: [{ id: "long", label: "Long glow", desc: "Grow to 40 segments" }],
    art: svg("#0f3d2c", "#06150f", `<path d="M10 46c8-16 16 4 24-10s14-6 18-18" fill="none" stroke="#6cf2a8" stroke-width="7" stroke-linecap="round"/><circle cx="52" cy="18" r="6" fill="#b8ffd9"/><circle cx="18" cy="16" r="2.5" fill="#fff47a"/><circle cx="18" cy="16" r="6" fill="#fff47a" opacity=".25"/>`),
  },
  {
    id: "rooftop", name: "Rooftop Run", cat: "arcade", genre: "Endless runner", color: "#7a5cff",
    desc: "Sprint across a neon city's rooftops, leap the gaps, slide under signs and collect sparks. How far can you go?",
    help: ["You run automatically and keep speeding up.", "Jump gaps and crates; hold jump to jump higher.", "Slide under hanging signs."],
    keys: [["Space / ↑", "Jump (hold = higher)"], ["↓", "Slide"]], touchHelp: "Touch: Jump and Slide buttons, or tap the right side to jump and the left side to slide.", diffs: ["Easy", "Normal", "Hard"], score: "high", tv: true,
    badges: [{ id: "k1", label: "Kilometre club", desc: "Run 1000 m in one go" }],
    art: svg("#2a1b5e", "#ff7ab6", `<path d="M0 48h20v-14h10v14h6v-20h12v20h16v16H0z" fill="#140c33"/><circle cx="25" cy="22" r="4" fill="${W}"/><path d="M25 26l-2 8 6 4M23 34l-5 4M25 28l6 2" stroke="${W}" stroke-width="2.5" fill="none" stroke-linecap="round"/><circle cx="48" cy="14" r="2" fill="#fff47a"/>`),
  },
  {
    id: "starlance", name: "Starlance", cat: "arcade", genre: "Space shooter", color: "#ff6a3d",
    desc: "Pilot the Starlance through waves of drones, dodge their fire, power up your cannons and face the hive cores.",
    help: ["Hold A / Space to fire. On touch screens, drag to steer and the cannons fire automatically.", "Collect orange cores to upgrade your guns, blue for shields.", "Every fifth wave ends with a hive core."],
    keys: [["Arrows / WASD", "Fly"], ["Space", "Fire"], ["X / C", "Nova bomb"]], touchHelp: "Touch: drag anywhere to steer (auto-fire), Nova button for a bomb.", diffs: ["Easy", "Normal", "Hard"], score: "high", tv: true, orient: "portrait",
    badges: [{ id: "hive", label: "Hive breaker", desc: "Destroy a hive core" }],
    art: svg("#140a2e", "#3a1052", `<circle cx="12" cy="12" r="1" fill="${W}"/><circle cx="50" cy="20" r="1.2" fill="${W}"/><circle cx="30" cy="8" r=".8" fill="${W}"/><path d="M32 18l10 28-10-5-10 5z" fill="#ff8a5c"/><path d="M32 22l4 16h-8z" fill="#ffe0a3"/><path d="M28 47l4 9 4-9z" fill="#ffd23f"/><rect x="31" y="6" width="2" height="8" rx="1" fill="#7cf"/>`),
  },
  {
    id: "drift", name: "Rock Drift", cat: "arcade", genre: "Asteroid drifter", color: "#8a9bb0",
    desc: "Drift a tiny ship through a field of tumbling space rocks. Thrust, turn, shoot, and break big rocks into smaller ones.",
    help: ["Momentum is everything: you keep drifting until you thrust the other way.", "Big rocks split in two when hit.", "The screen edges wrap around. Hyperspace (C) is risky."],
    keys: [["← →", "Turn"], ["↑", "Thrust"], ["Space", "Shoot"], ["C / X", "Hyperspace"]], diffs: ["Easy", "Normal", "Hard"], score: "high", tv: true,
    art: svg("#0d1220", "#28344d", `<path d="M12 14l8-4 7 3 1 7-6 5-9-2z" fill="none" stroke="#c8d3e6" stroke-width="2"/><path d="M40 38l10-3 6 6-2 9-9 2-6-6z" fill="none" stroke="#c8d3e6" stroke-width="2"/><path d="M28 40l6-14 6 14-6-4z" fill="none" stroke="${W}" stroke-width="2"/><circle cx="34" cy="20" r="1.5" fill="${W}"/>`),
  },
  {
    id: "puffin", name: "Puffin Hop", cat: "arcade", genre: "One-button flyer", color: "#1fb5c9",
    desc: "One button, one brave puffin. Flap through gaps between sea stacks and see how far you can fly.",
    help: ["Tap, click or press any action button to flap.", "Each gap passed is a point. Touching a rock ends the flight."],
    keys: [["Space / ↑ / click", "Flap"]], diffs: ["Easy", "Normal", "Hard"], score: "high", tv: true, touchHelp: "Touch: tap anywhere to flap.",
    badges: [{ id: "p25", label: "Sea legs", desc: "Score 25 in one flight" }],
    art: svg("#7fdcf0", "#1a7fa8", `<rect x="44" y="0" width="12" height="20" fill="#5b6470"/><rect x="44" y="40" width="12" height="24" fill="#5b6470"/><circle cx="24" cy="32" r="11" fill="#1d2430"/><ellipse cx="26" cy="35" rx="7" ry="7" fill="${W}"/><circle cx="27" cy="28" r="2" fill="${W}"/><circle cx="27.5" cy="28" r="1" fill="#000"/><path d="M33 30l8 3-8 3z" fill="#ff7a2f"/>`),
  },
  {
    id: "bumper", name: "Bumper Garden", cat: "arcade", genre: "Pinball", color: "#e04a8a",
    desc: "A little pinball table in a glowing garden. Work the flippers, light every flower, and keep the ball alive.",
    help: ["Left and right flippers keep the ball in play.", "Hit all five flowers to raise the multiplier.", "Pull the plunger (hold A / Space) and release to launch."],
    keys: [["← / Z", "Left flipper"], ["→ / /", "Right flipper"], ["Space / ↓", "Plunger (hold)"]], touchHelp: "Touch: hold the left or right half of the table for that flipper; touch and release while the ball is on the plunger to launch.", padHelp: "Controller: D-pad left/right or LT/RT flip, A pulls the plunger, B pauses.", diffs: ["Easy", "Normal", "Hard"], score: "high", tv: true, orient: "portrait",
    art: svg("#3a0f3b", "#140616", `<circle cx="22" cy="20" r="7" fill="#ff7ab6"/><circle cx="42" cy="18" r="6" fill="#ffd23f"/><circle cx="32" cy="32" r="6" fill="#7cf"/><path d="M12 50l14 6M52 50l-14 6" stroke="${W}" stroke-width="4" stroke-linecap="round"/><circle cx="34" cy="46" r="3" fill="#ddd"/>`),
  },
  {
    id: "paddle", name: "Paddle Duel", cat: "arcade", genre: "Paddle versus", color: "#00a3a3",
    desc: "Classic two-paddle tennis with spin and speed-ups. Beat the computer or a friend on the same screen.",
    help: ["Return the ball past your opponent's paddle.", "Moving your paddle as you hit adds spin.", "First to 7 points wins."],
    keys: [["↑ ↓", "Move (solo)"], ["W S / ↑ ↓", "Player 1 / Player 2 (versus)"]], touchHelp: "Touch: drag on your half of the screen or use the up/down pad.", modes: VS("vs Computer"), diffs: ["Easy", "Normal", "Hard"], score: "none", tv: true, versus: true, orient: "landscape",
    art: svg("#003c3c", "#001818", `<rect x="8" y="16" width="5" height="18" rx="2" fill="${W}"/><rect x="51" y="30" width="5" height="18" rx="2" fill="${W}"/><circle cx="34" cy="26" r="3.5" fill="#7ff"/><path d="M32 4v56" stroke="${W}" stroke-width="2" stroke-dasharray="4 4" opacity=".4"/>`),
  },

  /* ------------------------------------------------------------- puzzle */
  {
    id: "sudoku", name: "Sudoku", cat: "puzzle", genre: "Number logic", color: "#3d7be0",
    desc: "Fill the 9×9 grid so every row, column and box has the digits 1 to 9. Fresh puzzles every time, all with exactly one solution.",
    help: ["Pick a cell, then a number. Toggle Notes to pencil in candidates.", "Hints fill one correct cell (adds 20 s). Mistakes are shown in red.", "Your game is saved automatically."],
    keys: [["Arrows", "Move"], ["1–9", "Enter digit"], ["Shift + 1–9", "Note"], ["0 / Del", "Erase"], ["N", "Notes on/off"], ["H", "Hint"], ["U", "Undo"]],
    diffs: ["Easy", "Medium", "Hard", "Expert"], score: "time", winnable: true, daily: true, tv: true,
    badges: [{ id: "nohint", label: "Pure logic", desc: "Solve a Hard puzzle without hints" }],
    art: svg("#e8eefb", "#b9cbf0", `<path d="M22 6v52M42 6v52M6 22h52M6 42h52" stroke="#3d5a99" stroke-width="2.5"/><g font-family="sans-serif" font-weight="700" font-size="12" fill="#1f3366" text-anchor="middle"><text x="14" y="18">5</text><text x="32" y="36">3</text><text x="50" y="54">9</text><text x="50" y="18" fill="#3d7be0">7</text></g>`),
  },
  {
    id: "pixel", name: "Pixel Logic", cat: "puzzle", genre: "Nonograms", color: "#d0457a",
    desc: "Use the number clues on each row and column to reveal a hidden picture. Every puzzle can be solved by logic alone.",
    help: ["Numbers show the runs of filled squares in that line, in order.", "Fill squares with A / click; mark empty ones with X / right-click / long-press. Drag to paint a line.", "Bigger grids on harder levels."],
    keys: [["Arrows", "Move"], ["Space", "Fill"], ["X", "Mark empty"], ["Y", "Fill / mark tool"], ["H", "Hint"], ["U", "Undo"]], diffs: ["5×5", "10×10", "15×15"], score: "time", winnable: true, daily: true, tv: true,
    art: svg("#fff0f5", "#f5c6d8", `${[[1, 0], [2, 0], [4, 0], [5, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [2, 4], [3, 4], [4, 4], [3, 5]].map(([x, y]) => `<rect x="${11 + x * 6.2}" y="${14 + y * 6.2}" width="5.6" height="5.6" fill="#d0457a"/>`).join("")}`),
  },
  {
    id: "sapper", name: "Sapper", cat: "puzzle", genre: "Mine sweeping", color: "#5c8a3a",
    desc: "Clear the meadow without stepping on a hidden mine. Numbers tell you how many mines touch each square.",
    help: ["Reveal a square with A / click. Flag a suspected mine with X / right-click / long-press.", "Your first reveal is always safe.", "Reveal a number with all its flags placed to open its neighbours (chord)."],
    keys: [["Arrows", "Move"], ["Space", "Reveal"], ["X / F", "Flag"], ["Y", "Flag mode"]], diffs: ["Small", "Medium", "Large"], score: "time", winnable: true, daily: true, tv: true,
    art: svg("#9ccc65", "#4f7a28", `${[0, 1, 2].map((r) => [0, 1, 2].map((c) => `<rect x="${8 + c * 16.5}" y="${8 + r * 16.5}" width="15" height="15" rx="2" fill="${(r + c) % 2 ? "#b8e08a" : "#a5d36f"}"/>`).join("")).join("")}<rect x="24.5" y="24.5" width="15" height="15" rx="2" fill="#e9dcc0"/><text x="32" y="36.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="12" fill="#2f6fed">2</text><path d="M46 12v14" stroke="#333" stroke-width="2"/><path d="M46 12l9 4-9 4z" fill="#e5484d"/>`),
  },
  {
    id: "slider", name: "Tile Shuffle", cat: "puzzle", genre: "Sliding puzzle", color: "#a76b3a",
    desc: "Slide the wooden tiles back into order, or reassemble a picture. Fewer moves is better.",
    help: ["Tap a tile next to the gap (or a whole row/column) to slide it.", "Arrows slide the tile into the gap from that side.", "Bigger boards on harder levels."],
    keys: [["Arrows", "Slide a tile"], ["V", "Peek at the picture"]], touchHelp: "Touch: tap a tile in the gap's row or column, or swipe. Hold to peek.", diffs: ["3×3", "4×4", "5×5"], score: "low", winnable: true, daily: true, tv: true, swipe: true,
    art: svg("#f3dcc0", "#c9935e", `${[1, 2, 3, 4, 5, 6, 7, 8].map((n, i) => `<rect x="${7 + (i % 3) * 17}" y="${7 + Math.floor(i / 3) * 17}" width="15" height="15" rx="2.5" fill="#8a552a"/><text x="${14.5 + (i % 3) * 17}" y="${19 + Math.floor(i / 3) * 17}" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="10" fill="#fbe7cf">${n}</text>`).join("")}`),
  },
  {
    id: "bloom", name: "Bloom", cat: "puzzle", genre: "Merge puzzle", color: "#4caf50",
    desc: "Slide the garden; matching plants merge and grow from seed to sprout to giant blossom. Stones appear over time; merge next to them to crack them.",
    help: ["Swipe or use arrows: every plant slides that way.", "Two equal plants merge into the next stage.", "A stone drops in every 12 moves; any merge beside a stone cracks it (two cracks remove it).", "The game ends when nothing can move."],
    keys: [["Arrows / WASD", "Slide"], ["U", "Undo (3 per game)"]], score: "high", daily: true, tv: true,
    badges: [{ id: "tree", label: "Green thumb", desc: "Grow a stage 9 plant" }],
    art: svg("#e8f5e1", "#a8d99a", `<rect x="8" y="8" width="22" height="22" rx="4" fill="#c5e6b6"/><rect x="34" y="8" width="22" height="22" rx="4" fill="#9ccf86"/><rect x="8" y="34" width="22" height="22" rx="4" fill="#9ccf86"/><rect x="34" y="34" width="22" height="22" rx="4" fill="#5aa845"/><circle cx="45" cy="43" r="4" fill="#ff8fb1"/><circle cx="41" cy="47" r="3" fill="#ff8fb1"/><circle cx="49" cy="47" r="3" fill="#ff8fb1"/><circle cx="45" cy="46.5" r="2" fill="#ffe066"/><path d="M19 26v-8m0 0c-4 0-5-3-5-5 3 0 5 2 5 5zm0 0c4 0 5-3 5-5-3 0-5 2-5 5z" stroke="#3e8e2a" stroke-width="2" fill="#6cc04a"/>`),
  },
  {
    id: "wordhunt", name: "Word Hunt", cat: "puzzle", genre: "Word search", color: "#e67e22",
    desc: "Find every hidden word in the letter grid: across, down, diagonal and even backwards. Dozens of themed lists.",
    help: ["Drag across a word (or move to its first letter, press A, move to its last letter, press A).", "Words can run in any of eight directions on harder levels."],
    keys: [["Arrows", "Move"], ["Space", "Start / end a word"]], diffs: ["Easy", "Normal", "Hard"], score: "time", winnable: true, daily: true, tv: true,
    art: svg("#fff4e3", "#f7cf98", `<g font-family="sans-serif" font-weight="800" font-size="10" fill="#7a4a12" text-anchor="middle">${"FREEGAMEWORDPLAYSUNXQ".slice(0, 16).split("").map((ch, i) => `<text x="${14 + (i % 4) * 12}" y="${18 + Math.floor(i / 4) * 12}">${ch}</text>`).join("")}</g><rect x="7" y="9" width="50" height="12" rx="6" fill="none" stroke="#e67e22" stroke-width="2.5"/>`),
  },
  {
    id: "letterlock", name: "Letterlock", cat: "puzzle", genre: "Daily word guess", color: "#6c5ce7",
    desc: "Crack the five-letter lock in seven tries. Each guess shows ● right letter in the right place, ○ right letter elsewhere. One shared lock per day, plus unlimited practice.",
    help: ["Type a five-letter word and press Enter.", "● = in the lock at that spot · ○ = in the lock somewhere else · blank = not in the lock.", "The daily lock is the same for everyone today."],
    keys: [["A–Z", "Type"], ["Enter", "Guess"], ["Backspace", "Delete"]], padHelp: "Controller / remote: arrows move over the on-screen keyboard, A types the key, C / Y submits, B pauses.", modes: [{ id: "daily", label: "Today's lock", players: 1 }, { id: "practice", label: "Practice", players: 1 }], score: "low", winnable: true, tv: true, textInput: true,
    badges: [{ id: "three", label: "Safecracker", desc: "Open the lock in 3 guesses or fewer" }],
    art: svg("#2d2066", "#140c3a", `<rect x="16" y="28" width="32" height="26" rx="5" fill="#8f83ff"/><path d="M22 28v-7a10 10 0 0 1 20 0v7" fill="none" stroke="#c9c2ff" stroke-width="4"/><circle cx="25" cy="41" r="3" fill="${W}"/><circle cx="35" cy="41" r="3" fill="none" stroke="${W}" stroke-width="1.8"/><circle cx="43" cy="41" r="1.2" fill="${W}" opacity=".6"/>`),
  },
  {
    id: "glimmer", name: "Glimmer", cat: "puzzle", genre: "Match three", color: "#c026d3",
    desc: "Swap glowing charms to line up three or more of a kind. Chain cascades, make star charms, and beat the move limit.",
    help: ["Swap two neighbouring charms to make a line of 3+.", "Line of 4 makes a Spark (clears a line); 5 makes a Star (clears a colour).", "Reach the target score before you run out of moves."],
    keys: [["Arrows", "Move"], ["Space", "Pick / swap"]], diffs: ["Easy", "Normal", "Hard"], score: "high", daily: true, tv: true,
    art: svg("#3b0d40", "#170419", `<circle cx="18" cy="18" r="8" fill="#ff5c8a"/><path d="M46 10l8 8-8 8-8-8z" fill="#5ce1ff"/><path d="M18 38l8 14H10z" fill="#ffd23f"/><rect x="38" y="38" width="16" height="16" rx="3" fill="#7cff8a"/><path d="M32 26l2 4 4 .5-3 3 1 4-4-2-4 2 1-4-3-3 4-.5z" fill="${W}"/>`),
  },
  {
    id: "lumen", name: "Lumen", cat: "puzzle", genre: "Lights puzzle", color: "#f2b705",
    desc: "Every lamp you press toggles itself and its neighbours. Switch the whole grid off in as few presses as possible.",
    help: ["Pressing a lamp flips it and the lamps above, below, left and right.", "Every level is solvable; par shows the fewest presses.", "Ask for a hint if you're stuck."],
    keys: [["Arrows", "Move"], ["Space", "Press lamp"], ["H", "Hint"], ["U", "Undo"], ["R", "Restart level"]], diffs: ["4×4", "5×5", "6×6"], score: "low", winnable: true, daily: true, tv: true,
    art: svg("#1c1a10", "#3d3510", `${[0, 1, 2].map((r) => [0, 1, 2].map((c) => `<circle cx="${16 + c * 16}" cy="${16 + r * 16}" r="6" fill="${(r * 3 + c) % 3 === 0 || r === 1 ? "#ffd84a" : "#4a4325"}"/>`).join("")).join("")}`),
  },
  {
    id: "temple", name: "Tile Temple", cat: "puzzle", genre: "Tile matching solitaire", color: "#1f9d6b",
    desc: "Clear the stacked temple by matching pairs of free tiles. A tile is free when nothing is on top of it and one long side is open.",
    help: ["Pick two matching free tiles to remove them.", "Blocked tiles are dimmed.", "Shuffle if you get stuck (costs points). Every deal can be solved."],
    keys: [["Arrows", "Move between free tiles"], ["Space", "Pick"], ["H", "Hint"], ["S", "Shuffle"]], padHelp: "Controller / remote: D-pad jumps between free tiles, A picks, Y hints, B pauses.", diffs: ["Small", "Classic", "Tall"], score: "time", winnable: true, daily: true, tv: true,
    art: svg("#1d4a3a", "#0a1f18", `<rect x="10" y="22" width="14" height="20" rx="2" fill="#f6efdc" stroke="#a89a73"/><rect x="25" y="22" width="14" height="20" rx="2" fill="#f6efdc" stroke="#a89a73"/><rect x="40" y="22" width="14" height="20" rx="2" fill="#f6efdc" stroke="#a89a73"/><rect x="18" y="14" width="14" height="20" rx="2" fill="#fffaf0" stroke="#a89a73"/><rect x="33" y="14" width="14" height="20" rx="2" fill="#fffaf0" stroke="#a89a73"/><circle cx="25" cy="24" r="4" fill="#e5484d"/><path d="M40 20l3 4-3 4-3-4z" fill="#1f9d6b"/>`),
  },

  /* -------------------------------------------------------------- board */
  {
    id: "chess", name: "Chess", cat: "board", genre: "Chess", color: "#6b4f3a",
    desc: "Full chess with every rule: castling, en passant, promotion, check, mate and draws. Play the computer at five strengths or a friend.",
    help: ["Pick a piece, then its destination. Legal moves are highlighted.", "The computer searches deeper at higher levels.", "Undo takes back your last move. Games are saved automatically."],
    keys: [["Arrows", "Move cursor"], ["Space", "Pick / move"], ["X", "Cancel selection / undo"], ["U", "Undo"], ["F / C", "Flip board"]], modes: AI_MODES, diffs: ["Beginner", "Casual", "Club", "Strong", "Master"], score: "none", tv: true,
    badges: [{ id: "mate", label: "Checkmate!", desc: "Beat the computer on Club or higher" }],
    art: svg("#e9d8bd", "#b88a5e", `${[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => (r + c) % 2 ? `<rect x="${c * 16}" y="${r * 16}" width="16" height="16" fill="#8a6a4a" opacity=".45"/>` : "").join("")).join("")}<path d="M24 52h18l-2-6H26zM27 46l1-12h10l1 12zM26 34h14l-2-4h-10zM33 30c-6 0-7-6-5-9l3-5h4l3 5c2 3 1 9-5 9z" fill="#2a1d12"/>`),
  },
  {
    id: "checkers", name: "Checkers", cat: "board", genre: "Draughts", color: "#b33939",
    desc: "Jump and crown your way across the board. Captures are compulsory and multi-jumps keep going. Play the computer or a friend.",
    help: ["Men move diagonally forward; kings move both ways.", "If you can capture, you must. Keep jumping while you can.", "Reach the far row to crown a king."],
    keys: [["Arrows", "Move cursor"], ["Space", "Pick / move"], ["U / X", "Undo"]], modes: AI_MODES, diffs: ["Easy", "Normal", "Hard"], score: "none", tv: true,
    art: svg("#f0d9b5", "#b58863", `<ellipse cx="32" cy="40" rx="18" ry="7" fill="#7a1010"/><rect x="14" y="30" width="36" height="10" fill="#b33939"/><ellipse cx="32" cy="30" rx="18" ry="7" fill="#d65454"/><ellipse cx="32" cy="24" rx="18" ry="7" fill="#7a1010"/><rect x="14" y="16" width="36" height="8" fill="#b33939"/><ellipse cx="32" cy="16" rx="18" ry="7" fill="#e06666"/><path d="M26 17l2-5 4 3 4-3 2 5z" fill="#ffd23f"/>`),
  },
  {
    id: "flipside", name: "Flipside", cat: "board", genre: "Disc flipping", color: "#2e7d32",
    desc: "Place discs to sandwich your opponent's lines and flip them to your colour. Most discs when the board fills wins.",
    help: ["You must place a disc that flips at least one opposing disc.", "Corners can never be flipped back: grab them!", "If you have no move you pass."],
    keys: [["Arrows", "Move cursor"], ["Space", "Place"], ["U / X", "Undo"]], modes: AI_MODES, diffs: ["Easy", "Normal", "Hard"], score: "none", tv: true,
    art: svg("#2e7d32", "#1b4d1f", `<path d="M21 0v64M43 0v64M0 21h64M0 43h64" stroke="#174018" stroke-width="2"/><circle cx="21" cy="21" r="8" fill="#111"/><circle cx="43" cy="21" r="8" fill="#f5f5f5"/><circle cx="21" cy="43" r="8" fill="#f5f5f5"/><circle cx="43" cy="43" r="8" fill="#111"/>`),
  },
  {
    id: "fourup", name: "Four Up", cat: "board", genre: "Four in a row", color: "#f39c12",
    desc: "Drop tokens into the frame and be first to line up four in a row: across, up or diagonally.",
    help: ["Choose a column; your token falls to the lowest free slot.", "Four in a row in any direction wins.", "The computer looks further ahead on harder levels."],
    keys: [["← →", "Choose column"], ["Space / ↓", "Drop"], ["1–7", "Drop in column"], ["U / X", "Undo"]], modes: AI_MODES, diffs: ["Easy", "Normal", "Hard"], score: "none", tv: true,
    art: svg("#f39c12", "#b86e00", `${[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => `<circle cx="${11 + c * 14}" cy="${11 + r * 14}" r="5.5" fill="${[[3, 0], [2, 1], [3, 1], [1, 2], [2, 2], [3, 2], [0, 3]].some(([x, y]) => x === c && y === r) ? (r + c) % 2 ? "#1fb5a8" : "#7b3fd1" : "#7a4300"}"/>`).join("")).join("")}`),
  },
  {
    id: "dots", name: "Dots & Boxes", cat: "board", genre: "Pencil and paper", color: "#0b8fd6",
    desc: "Take turns drawing lines between dots. Close a box to claim it and draw again. Most boxes wins.",
    help: ["Draw one line per turn. Completing a box earns it and another turn.", "Avoid drawing the third side of a box!"],
    keys: [["Arrows", "Move between lines"], ["Space", "Draw line"], ["U / X", "Undo"]], modes: AI_MODES, diffs: ["Small", "Medium", "Large"], score: "none", tv: true,
    art: svg("#f7fbff", "#cfe6f7", `${[0, 1, 2].map((r) => [0, 1, 2].map((c) => `<circle cx="${14 + c * 18}" cy="${14 + r * 18}" r="3" fill="#24425c"/>`).join("")).join("")}<rect x="14" y="14" width="18" height="18" fill="#0b8fd6" opacity=".3"/><path d="M14 14h18v18H14zM32 14h18M32 32v18" stroke="#0b8fd6" stroke-width="3" fill="none"/>`),
  },
  {
    id: "mancala", name: "Mancala", cat: "board", genre: "Sowing game", color: "#8d5524",
    desc: "The ancient seed-sowing game. Scoop a pit, sow the seeds around the board, capture across, and fill your store.",
    help: ["Pick one of your six pits; its seeds are sown one per pit anticlockwise, including your store.", "Last seed in your store: go again. Last seed in an empty pit of yours: capture the seeds opposite.", "When one side is empty the game ends; most seeds wins."],
    keys: [["← →", "Choose pit"], ["Space", "Sow"], ["1–6", "Sow that pit"], ["U / X", "Undo"]], modes: AI_MODES, diffs: ["Easy", "Normal", "Hard"], score: "none", tv: true,
    art: svg("#c68642", "#7a4a1d", `<rect x="4" y="18" width="56" height="28" rx="14" fill="#5a3415"/>${[0, 1, 2].map((c) => `<circle cx="${22 + c * 10}" cy="26" r="3.6" fill="#3a200b"/><circle cx="${22 + c * 10}" cy="38" r="3.6" fill="#3a200b"/>`).join("")}<ellipse cx="11" cy="32" rx="4" ry="9" fill="#3a200b"/><ellipse cx="53" cy="32" rx="4" ry="9" fill="#3a200b"/><circle cx="21" cy="25" r="1.4" fill="#9fe"/><circle cx="23" cy="27" r="1.4" fill="#f9c"/><circle cx="53" cy="30" r="1.4" fill="#ff9"/>`),
  },
  {
    id: "meta", name: "Meta Tac Toe", cat: "board", genre: "Ultimate tic-tac-toe", color: "#e5484d",
    desc: "Nine tic-tac-toe boards in one. Where you play decides which board your opponent must play in next. Win three boards in a row.",
    help: ["Your move's position inside a small board sends your opponent to the matching big board.", "If that board is finished, they may play anywhere.", "Win a small board to claim it; three claimed boards in a row wins."],
    keys: [["Arrows", "Move"], ["Space", "Play"], ["U / X", "Undo"]], modes: AI_MODES, diffs: ["Easy", "Normal", "Hard"], score: "none", tv: true,
    art: svg("#ffe9e9", "#f5b5b7", `<path d="M22 6v52M42 6v52M6 22h52M6 42h52" stroke="#9b1c20" stroke-width="3"/><path d="M10 10l8 8M18 10l-8 8" stroke="#e5484d" stroke-width="2.5"/><circle cx="32" cy="32" r="5" stroke="#2f6fed" stroke-width="2.5" fill="none"/><path d="M46 46l8 8M54 46l-8 8" stroke="#e5484d" stroke-width="2.5"/>`),
  },

  /* -------------------------------------------------------------- cards */
  {
    id: "klondike", name: "Klondike", cat: "cards", genre: "Solitaire", color: "#16794a",
    desc: "The classic patience game. Build the four foundations from Ace to King, moving cards down the tableau in alternating colours.",
    help: ["Drag or tap cards. Tap a card to auto-move it to its best spot.", "Build tableau piles down in alternating colours; only Kings fill empty piles.", "Draw one or three cards (pick on the start screen with the difficulty)."],
    keys: [["Arrows", "Move between piles"], ["Space", "Pick / drop / draw"], ["X", "Send card to best spot"], ["N", "Draw"], ["H", "Hint"], ["U", "Undo"], ["F", "Auto-finish"]], diffs: ["Draw 1", "Draw 3"], score: "time", winnable: true, daily: true, tv: true,
    art: svg("#1d8a57", "#0d4a2d", `<g transform="rotate(-14 32 40)"><rect x="14" y="14" width="24" height="34" rx="3" fill="#fff" stroke="#ccc"/></g><g transform="rotate(10 32 40)"><rect x="26" y="14" width="24" height="34" rx="3" fill="#fff" stroke="#ccc"/><text x="31" y="25" font-family="serif" font-weight="700" font-size="9" fill="#c62828">A</text><path d="M38 32c-3-4-8-1-4 4l4 4 4-4c4-5-1-8-4-4z" fill="#c62828"/></g>`),
  },
  {
    id: "opencell", name: "Open Cell", cat: "cards", genre: "Solitaire (FreeCell rules)", color: "#3a6ea5",
    desc: "Every card is dealt face up. Use four open cells to shuffle cards around and build all four foundations. Almost every deal is winnable.",
    help: ["Move single cards to open cells, tableau piles (alternating colours, descending) or foundations.", "You can move a run of cards if you have enough free cells and columns.", "Tap a card to send it to the best place."],
    keys: [["Arrows", "Move between piles"], ["Space", "Pick / drop"], ["X", "Send card to best spot"], ["H", "Hint"], ["U", "Undo"]], score: "time", winnable: true, daily: true, tv: true,
    art: svg("#2c5a8a", "#122842", `<rect x="6" y="6" width="11" height="15" rx="2" fill="none" stroke="#9cc0e6" stroke-width="1.5"/><rect x="19" y="6" width="11" height="15" rx="2" fill="none" stroke="#9cc0e6" stroke-width="1.5"/><rect x="34" y="6" width="11" height="15" rx="2" fill="#fff"/><rect x="47" y="6" width="11" height="15" rx="2" fill="#fff"/>${[0, 1, 2, 3].map((c) => [0, 1, 2].map((r) => `<rect x="${7 + c * 13}" y="${26 + r * 8}" width="11" height="15" rx="2" fill="#fff" stroke="#b8c8d8" stroke-width=".8"/>`).join("")).join("")}`),
  },
];

for (const g of GAMES) {
  g.load = () => import(`./${g.id}.js`);
  g.art = g.art.replace('id="g"', `id="gr-${g.id}"`).replace("url(#g)", `url(#gr-${g.id})`); // unique gradient ids per page
}
export const byId = Object.fromEntries(GAMES.map((g) => [g.id, g]));
export const DAILY_GAMES = GAMES.filter((g) => g.daily).map((g) => g.id);
