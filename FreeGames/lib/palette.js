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
