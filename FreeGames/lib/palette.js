// Colour palettes for FreeGames. Games read ctx.pal (never hard-code player
// colours when a colour carries meaning) so colour-blind players can switch to
// a safe set in Settings → Games → Colours.
//   ctx.pal.players[0..3]  player / team colours (also used for "which side")
//   ctx.pal.good / bad / warn / info   meaning colours (right / wrong / close / neutral)
//   ctx.pal.series[0..7]   distinct colours for categories (groups, lanes, suits of tiles)
//   ctx.pal.shapes         true when games should add shapes / patterns as well as colour
// Pure module (no DOM) so node tests can import it.

export const PALETTES = {
  standard: {
    label: "Standard",
    players: ["#e5484d", "#2f6fed", "#2bb673", "#f2b705"],
    good: "#2bb673", bad: "#e5484d", warn: "#f2b705", info: "#2f6fed",
    series: ["#e5484d", "#2f6fed", "#2bb673", "#f2b705", "#9b5cf0", "#ff8a3d", "#1fb5c9", "#e04a8a"],
    shapes: false,
  },
  // Okabe–Ito: distinguishable with protanopia, deuteranopia and tritanopia.
  safe: {
    label: "Colour-blind safe",
    players: ["#e69f00", "#0072b2", "#cc79a7", "#f0e442"],
    good: "#0072b2", bad: "#d55e00", warn: "#f0e442", info: "#56b4e9",
    series: ["#e69f00", "#56b4e9", "#009e73", "#f0e442", "#0072b2", "#d55e00", "#cc79a7", "#999999"],
    shapes: true,
  },
  // Maximum contrast: bright on dark, plus shapes.
  contrast: {
    label: "High contrast",
    players: ["#ffffff", "#ffd400", "#00e5ff", "#ff4fd8"],
    good: "#00e5ff", bad: "#ff4fd8", warn: "#ffd400", info: "#ffffff",
    series: ["#ffffff", "#ffd400", "#00e5ff", "#ff4fd8", "#7dff4f", "#ff8c1a", "#b48cff", "#9e9e9e"],
    shapes: true,
  },
};
export const PALETTE_IDS = Object.keys(PALETTES);
export function palette(id = "standard") {
  const p = PALETTES[id] || PALETTES.standard;
  return { id: PALETTES[id] ? id : "standard", ...p, players: p.players.slice(), series: p.series.slice() };
}

// Plain-English names for the colours players see, so text and announcements match the screen
// ("Orange to move" when the colour-blind palette shows orange, never "Red").
//   colourName("#e69f00") → "Orange" · playerName(ctx.pal, 0) → "Red" / "Orange" / "White"
const NAMED = [
  ["Red", "#e0453a"], ["Orange", "#e69f00"], ["Yellow", "#f5c400"], ["Green", "#2bb673"], ["Teal", "#1fb5a9"],
  ["Cyan", "#00e5ff"], ["Blue", "#2f6fed"], ["Sky blue", "#56b4e9"], ["Purple", "#9b5cf0"], ["Pink", "#e070b0"], ["Magenta", "#c4007c"],
  ["Brown", "#8a5a2b"], ["White", "#f4f4f4"], ["Grey", "#8c8c8c"], ["Black", "#26262a"],
];
const rgbOf = (hex) => { const n = parseInt(String(hex).replace("#", "").slice(0, 6), 16) || 0; return [n >> 16, (n >> 8) & 255, n & 255]; };
export function colourName(hex) {
  const [r, g, b] = rgbOf(hex);
  let best = "Grey", bd = Infinity;
  for (const [name, h] of NAMED) {
    const [R, G, B] = rgbOf(h);
    // weighted RGB distance (closer to how eyes rank differences than plain RGB)
    const d = 2 * (r - R) ** 2 + 4 * (g - G) ** 2 + 3 * (b - B) ** 2;
    if (d < bd) { bd = d; best = name; }
  }
  return best;
}
export const playerName = (pal, i) => colourName(((pal && pal.players) || PALETTES.standard.players)[i] || "#888888");
