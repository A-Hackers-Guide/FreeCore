// Round-6 registry: five new original games in genres the earlier rounds didn't cover
// (merged into games/index.js). kids: true = good for young children.
const svg = (c1, c2, body) => `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/>${body}</svg>`;

export default [
  // @hedgehop
  {
    id: "hedgehop", name: "Hedgehop", cat: "arcade", genre: "Lane crossing", color: "#7a9a3a", kids: true,
    desc: "A little hedgehog needs to get home. Hop over busy farm lanes full of carts and tractors, ride the logs across the brook, and tuck every hedgehog into its burrow in the hedge.",
    help: [
      "Each press is one hop: up, down, left or right.",
      "Carts and tractors bump you back to the start. In the brook, stay on the logs: they carry you along, and the water is deep.",
      "Grass verges are safe places to rest. Watch the clock: each hedgehog has 40 seconds.",
      "Fill all four burrows in the hedge to clear the level. Every level is a little faster. Easy gives you five lives.",
    ],
    tour: "Hop up across the lanes and the brook to an empty burrow in the hedge. Dodge the carts, ride the logs, don't fall in the water.",
    keys: [["Arrows / WASD", "Hop"], ["I / C", "Read out what's ahead"]],
    touchHelp: "Touch: swipe or use the D-pad to hop, or tap beside the hedgehog in the direction you want to go.",
    padHelp: "Controller / TV remote: the D-pad hops. Y reads out what's ahead. B (Back) pauses.",
    diffs: ["Easy", "Normal", "Hard"], score: "high", daily: true, tv: true,
    badges: [{ id: "clean", label: "Not a scratch", desc: "Clear a level without losing a life" }, { id: "level3", label: "Country mile", desc: "Clear level 3" }, { id: "dash", label: "Quick paws", desc: "Get a hedgehog home in under 8 seconds" }],
    art: svg("#9cc95a", "#3d6b22", `<rect y="0" width="64" height="12" fill="#24561f"/>${[10, 26, 38, 54].map((x) => `<ellipse cx="${x}" cy="8" rx="5" ry="4" fill="#3a2716"/>`).join("")}<rect y="14" width="64" height="12" fill="#2d6fa8"/><rect x="6" y="16" width="20" height="8" rx="4" fill="#8a5a2b"/><rect x="38" y="16" width="16" height="8" rx="4" fill="#8a5a2b"/><rect y="28" width="64" height="12" fill="#6b6258"/><rect x="40" y="30" width="16" height="8" rx="2" fill="#e5484d"/><circle cx="44" cy="39" r="2.4" fill="#1d1d1d"/><circle cx="53" cy="39" r="2.4" fill="#1d1d1d"/><rect y="42" width="64" height="22" fill="#5aa547"/><g transform="translate(30 52)"><path d="M-9 4l-1-5 3 1-1-5 3 2 1-5 2 4 3-4 1 5 3-2-1 5 3-1-1 5z" fill="#5b3a1e"/><ellipse cx="0" cy="-2" rx="4" ry="5" fill="#e8c08a"/><circle cx="0" cy="-7" r="1.2" fill="#1d1d1d"/><circle cx="-1.6" cy="-2.6" r=".9" fill="#1d1d1d"/><circle cx="1.6" cy="-2.6" r=".9" fill="#1d1d1d"/></g>`),
  },
  // @beacon
  {
    id: "beacon", name: "Beacon Hall", cat: "puzzle", genre: "Lamp placement logic", color: "#c9a227",
    desc: "A dark old hall of pillars and passages. Hang lamps so every corner is lit, but no lamp may shine on another, and numbered pillars demand exactly that many lamps beside them. Every hall has one answer.",
    help: [
      "A lamp lights its own square and every floor square in a straight line up, down, left and right, until a wall stops the light.",
      "Light every floor square. No lamp may stand in another lamp's light.",
      "A numbered wall needs exactly that many lamps on the squares right beside it (up, down, left, right). Plain walls have no rule.",
      "Mark squares that can't hold a lamp with a dot to keep track. Hints point out a wrong lamp, or a square that must hold one.",
    ],
    tour: "Place lamps so every floor square is lit. Lamps shine along rows and columns until a wall, and must not shine on each other. Numbers count the lamps right beside a wall.",
    keys: [["Arrows", "Move the cursor"], ["Space / Enter", "Lamp on / off"], ["X / . / D", "Dot (no lamp here)"], ["0 / Backspace", "Clear"], ["H", "Hint"], ["U / Ctrl+Z", "Undo"], ["M", "Dot mode for taps"], ["I", "Read out the square"]],
    touchHelp: "Touch: tap a square to cycle lamp → dot → empty. Turn on Dot mode to tap dots only. Hint and Undo buttons beside the hall.",
    padHelp: "Controller / TV remote: D-pad moves, A places or removes a lamp, X marks a dot, Y gives a hint. B (Back) pauses.",
    diffs: ["7×7", "9×9", "11×11"], score: "time", winnable: true, daily: true, tv: true,
    badges: [{ id: "nohint", label: "Night watch", desc: "Light a 9×9 or bigger hall without hints" }, { id: "big", label: "Great hall", desc: "Light an 11×11 hall" }, { id: "fast", label: "Quick spark", desc: "Light a 7×7 hall in under 90 seconds" }],
    art: svg("#2b2e44", "#0d0e16", `<g>${[0, 1, 2, 3, 4, 5].map((r) => [0, 1, 2, 3, 4, 5].map((c) => `<rect x="${5 + c * 9}" y="${5 + r * 9}" width="8" height="8" fill="${(r === 1 && c === 3) || (r === 4 && c === 1) || (r === 3 && c === 4) ? "#0d0e16" : r === 2 || c === 2 || (r === 5 && c > 0) ? "#f7e7a6" : "#5b6078"}"/>`).join("")).join("")}</g><text x="36.5" y="20" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="7" fill="#fff">2</text><text x="18.5" y="47" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="7" fill="#fff">1</text><circle cx="27.5" cy="27.5" r="3.4" fill="#ffd23f" stroke="#5a4300"/><circle cx="54.5" cy="54.5" r="3.4" fill="#ffd23f" stroke="#5a4300"/>`),
  },
  // @calltrick
  {
    id: "calltrick", name: "Call & Trick", cat: "cards", genre: "Trick-taking with calls", color: "#1d5f6b",
    desc: "Look at your cards, call how many tricks you'll take, then take exactly that many: no more, no fewer. You against three crafty computer players over a match of growing and shrinking hands.",
    help: [
      "Each round everyone gets the same number of cards, and the next card is turned up: its suit is trumps for the round.",
      "Everyone calls how many tricks they will take. The dealer calls last and may not make the calls add up to the number of tricks, so somebody always misses.",
      "Follow the suit that was led if you can. The highest trump wins the trick; with no trumps, the highest card of the suit led. Aces are high.",
      "Take exactly your call to score 10 plus your call. Any other number scores nothing. The highest total after the last round wins.",
    ],
    tour: "Call how many tricks you'll take, then take exactly that many. Follow suit if you can; trumps beat everything. Exact calls score 10 plus the call.",
    keys: [["← →", "Choose a card / a call"], ["Space / Enter", "Play the card / make the call"], ["0–9", "Call that many tricks"], ["I / C", "Read out your hand and the table"]],
    touchHelp: "Touch: tap a number to call. Tap a card to raise it, tap it again to play it. Cards you can't play are dimmed.",
    padHelp: "Controller / TV remote: left / right chooses a card or a call, A plays or calls, Y reads out your hand. B (Back) pauses.",
    diffs: ["Easy", "Normal", "Sharp"], score: "high", winnable: true, tv: true,
    settings: [{ id: "length", label: "Match length", options: [["short", "Short (9 rounds, up to 5 cards)"], ["long", "Long (15 rounds, up to 8 cards)"]], def: "short" }],
    badges: [{ id: "win", label: "Called it", desc: "Win a match" }, { id: "sharp", label: "Sharper still", desc: "Win a match against Sharp players" }, { id: "streak", label: "Spot on", desc: "Make your call four rounds in a row" }, { id: "bold", label: "Bold call", desc: "Make a call of 4 or more exactly" }],
    art: svg("#2a7f8e", "#0e3036", `<g transform="rotate(-14 22 34)"><rect x="10" y="16" width="22" height="31" rx="3" fill="#fffdf8" stroke="#9aa" /><text x="15" y="27" font-family="sans-serif" font-weight="800" font-size="8" fill="#c8323c">Q</text><path d="M21 34c-4-3-5-6-2-7 1 0 2 1 2 2 0-1 1-2 2-2 3 1 2 4-2 7z" fill="#c8323c"/></g><g transform="rotate(10 42 34)"><rect x="32" y="16" width="22" height="31" rx="3" fill="#fffdf8" stroke="#9aa"/><text x="37" y="27" font-family="sans-serif" font-weight="800" font-size="8" fill="#1e2430">A</text><path d="M43 29c4 4 4 7 1 7-1 0-1-1-1-1l1 3h-2l1-3s0 1-1 1c-3 0-3-3 1-7z" fill="#1e2430"/></g><circle cx="50" cy="52" r="9" fill="#ffd23f" stroke="#7a5a00" stroke-width="1.5"/><text x="50" y="56" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="11" fill="#3a2a00">2</text>`),
  },
  // @corners
  {
    id: "corners", name: "Corner Camps", cat: "board", genre: "Jumping race", color: "#a8643a",
    desc: "Ten pieces each, packed into opposite corners of the board. Step, or leap over any piece again and again in long hopping chains, and be the first to move your whole camp into the far corner.",
    help: [
      "On your turn move one piece: a single step to any of the eight squares around it, or a jump over a neighbouring piece (yours or theirs) onto the empty square behind it.",
      "After a jump you may keep jumping with the same piece, as far as the chain goes, and stop wherever you like. Jumping never captures anything.",
      "Pieces that reach the far camp can still move around inside it, but can't leave it again.",
      "Win by filling the far camp completely, with at least one of your pieces in it, so blocking it with a piece left at home doesn't help. 240 moves without a winner is a draw.",
    ],
    tour: "Race all ten pieces into the opposite corner. Step one square in any direction, or jump over pieces again and again in a chain. Jumps don't capture.",
    keys: [["Arrows", "Move the cursor"], ["Space / Enter", "Pick up / move here"], ["X", "Put down (or undo)"], ["U", "Undo"], ["I / C", "Read out the position"]],
    touchHelp: "Touch: tap one of your pieces, then tap a highlighted square. Numbers on the squares show how many jumps it takes. Undo button beside the board.",
    padHelp: "Controller / TV remote: D-pad moves the cursor, A picks up and moves, X puts down or undoes, Y reads out the position. B (Back) pauses.",
    modes: [{ id: "ai", label: "vs Computer", players: 1 }, { id: "pvp", label: "2 players, one device", players: 2 }],
    diffs: ["Easy", "Normal", "Hard"], score: "none", tv: true, pass: true,
    settings: [{ id: "first", label: "Against the computer", options: [["me", "You move first (top-left)"], ["cpu", "Computer moves first"]], def: "me" }],
    badges: [{ id: "win", label: "Home and dry", desc: "Beat the computer" }, { id: "hard", label: "Camp master", desc: "Beat the computer on Hard" }, { id: "chain", label: "Hopscotch", desc: "Make a chain of four jumps in one move" }, { id: "fast", label: "Forced march", desc: "Beat the computer in 26 moves or fewer" }],
    art: svg("#f1e4c8", "#c9ae80", `<g>${[0, 1, 2, 3, 4, 5, 6, 7].map((r) => [0, 1, 2, 3, 4, 5, 6, 7].map((c) => ((r + c) % 2 ? `<rect x="${c * 8}" y="${r * 8}" width="8" height="8" fill="#d8c29d"/>` : "")).join("")).join("")}</g>${[[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [0, 2]].map(([c, r]) => `<circle cx="${c * 8 + 4}" cy="${r * 8 + 4}" r="3.2" fill="#e5484d" stroke="#5a1a1a"/>`).join("")}${[[7, 7], [6, 7], [7, 6], [6, 6], [5, 7]].map(([c, r]) => `<path d="M${c * 8 + 4} ${r * 8 + 0.5}l3.5 3.5-3.5 3.5-3.5-3.5z" fill="#2f6fed" stroke="#10285a"/>`).join("")}<circle cx="36" cy="28" r="3.2" fill="#e5484d" stroke="#5a1a1a"/><path d="M20 12q8-8 16 0M36 12q4 6 0 12M36 24q-4 2 0 4" fill="none" stroke="#3a2815" stroke-width="1.4" stroke-dasharray="2 2"/>`),
  },
  // @market
  {
    id: "market", name: "Market Sails", cat: "sim", genre: "Trading voyage", color: "#3b5a7a",
    desc: "One small ship, five harbour towns and a single season. Buy grain, cloth, spice and iron where they're cheap, sail them to where they're wanted, and ride the harbour news to a fortune.",
    help: [
      "Each town makes some goods cheaply and pays well for others. Buy low, sail, sell high.",
      "Every unit you buy nudges the price up a little, every unit you sell nudges it down, and prices drift back to normal day by day.",
      "Sailing takes days. On the way you may meet fair winds, a calm, a squall, or a floating crate. Harbour news can make a market soar or slump.",
      "A bigger hold carries more but costs gold. When the season ends your cargo is sold where you are. Reach the gold goal to win.",
    ],
    tour: "Buy goods where they're cheap, sail to a town that wants them and sell for more. Prices move when you trade. Grow your gold before the season ends.",
    keys: [["↑ ↓", "Choose a good or an action"], ["→ / ←", "Buy one / sell one"], ["Space / Enter", "Buy as many as you can / do the action"], ["X", "Sell all of that good"], ["S", "Set sail (then ← → and Enter, or 1–5)"], ["W", "Wait a day"], ["H", "Trading tip"], ["I", "Read out the market"]],
    touchHelp: "Touch: use the Sell all, −1, +1 and Max buttons on each good. Tap a harbour on the chart, then Sail.",
    padHelp: "Controller / TV remote: up / down chooses a row, right buys one, left sells one, A buys the most you can or does the action, X sells all, Y gives a tip. B (Back) pauses or stays in port.",
    diffs: ["Calm seas (50 days)", "Normal (40 days)", "Stormy (32 days)"], score: "high", winnable: true, daily: true, tv: true,
    badges: [{ id: "goal", label: "Merchant", desc: "Reach the gold goal" }, { id: "rich", label: "Merchant prince", desc: "Finish with 4,000 gold or more" }, { id: "hold", label: "Deep hull", desc: "Fit the biggest hold" }, { id: "haul", label: "Big haul", desc: "Make 500 gold profit in a single sale" }],
    art: svg("#9fd0ea", "#3b7aa6", `<path d="M0 44q8-4 16 0t16 0 16 0 16 0v20H0z" fill="#2d6a96"/><path d="M0 50q8-4 16 0t16 0 16 0 16 0" fill="none" stroke="#bfe2f5" stroke-width="1.5"/><path d="M14 40h34l-5 8H19z" fill="#6b4426"/><rect x="30" y="12" width="2.5" height="28" fill="#3b2a14"/><path d="M33 14l13 20H33z" fill="#fffaf0"/><path d="M29 18l-11 16h11z" fill="#fffaf0"/><circle cx="52" cy="14" r="7" fill="#ffd23f" stroke="#a07800"/><text x="52" y="17.5" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="9" fill="#5a4300">g</text>`),
  },
];
