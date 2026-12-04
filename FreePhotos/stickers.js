// FreePhotos' own vector sticker set (drawn for FreePhotos, free to use).
// Each sticker is one or more SVG paths in a 100×100 box, filled with the
// sticker's colour (`fill: "c"`) or a fixed colour. Used by the editor and
// the Design tool through render.js (overlay { type: "sticker", svg: id, color }).

export const STICKERS = [
  { id: "heart", name: "Heart", paths: [{ d: "M50 88 C20 66 6 50 6 32 C6 18 17 8 30 8 C39 8 46 13 50 21 C54 13 61 8 70 8 C83 8 94 18 94 32 C94 50 80 66 50 88Z" }] },
  { id: "star", name: "Star", paths: [{ d: "M50 5 L62 37 L96 38 L69 59 L79 92 L50 73 L21 92 L31 59 L4 38 L38 37Z" }] },
  { id: "burst", name: "Burst", paths: [{ d: "M50 2 L58 22 L76 9 L74 31 L96 30 L80 46 L98 60 L76 64 L84 86 L63 77 L56 98 L46 79 L28 94 L29 71 L6 72 L21 55 L2 42 L24 36 L15 15 L37 22Z" }] },
  { id: "bubble", name: "Speech bubble", paths: [{ d: "M14 10 H86 Q96 10 96 20 V62 Q96 72 86 72 H44 L24 92 L28 72 H14 Q4 72 4 62 V20 Q4 10 14 10Z" }] },
  { id: "thought", name: "Thought", paths: [{ d: "M30 20 Q34 6 50 8 Q62 2 72 12 Q90 10 92 28 Q100 40 90 52 Q92 68 74 68 Q64 78 50 72 Q36 80 26 70 Q8 70 8 54 Q0 40 12 32 Q12 18 30 20Z" }, { d: "M20 80 a7 7 0 1 0 0.1 0Z M8 92 a4 4 0 1 0 0.1 0Z" }] },
  { id: "arrow", name: "Arrow", paths: [{ d: "M4 40 H60 V20 L96 50 L60 80 V60 H4Z" }] },
  { id: "curvy", name: "Curvy arrow", paths: [{ d: "M10 80 Q14 30 62 28 V12 L94 38 L62 64 V46 Q30 46 22 82Z" }] },
  { id: "crown", name: "Crown", paths: [{ d: "M8 76 L4 26 L28 48 L50 14 L72 48 L96 26 L92 76Z M8 82 H92 V92 H8Z" }] },
  { id: "sparkle", name: "Sparkle", paths: [{ d: "M50 2 Q54 42 98 50 Q54 58 50 98 Q46 58 2 50 Q46 42 50 2Z" }] },
  { id: "sparkles", name: "Sparkles", paths: [{ d: "M40 10 Q43 38 70 42 Q43 46 40 74 Q37 46 10 42 Q37 38 40 10Z M76 58 Q78 74 94 76 Q78 78 76 94 Q74 78 58 76 Q74 74 76 58Z M78 6 Q79 16 90 18 Q79 20 78 30 Q77 20 66 18 Q77 16 78 6Z" }] },
  { id: "sun", name: "Sun", paths: [{ d: "M50 28 a22 22 0 1 0 0.1 0Z" }, { d: "M47 2 H53 V18 H47Z M47 82 H53 V98 H47Z M2 47 H18 V53 H2Z M82 47 H98 V53 H82Z M14 18 L18 14 L30 26 L26 30Z M70 74 L74 70 L86 82 L82 86Z M14 82 L26 70 L30 74 L18 86Z M70 26 L82 14 L86 18 L74 30Z" }] },
  { id: "cloud", name: "Cloud", paths: [{ d: "M24 78 Q4 78 4 60 Q4 44 22 42 Q24 22 44 20 Q60 18 68 32 Q74 28 82 30 Q96 36 94 52 Q100 60 96 70 Q92 78 80 78Z" }] },
  { id: "bolt", name: "Lightning", paths: [{ d: "M58 2 L16 56 H44 L36 98 L84 38 H54Z" }] },
  { id: "badge", name: "Badge", paths: [{ d: "M50 4 L60 12 L73 10 L78 22 L90 28 L88 41 L96 51 L88 61 L90 74 L78 80 L73 92 L60 90 L50 98 L40 90 L27 92 L22 80 L10 74 L12 61 L4 51 L12 41 L10 28 L22 22 L27 10 L40 12Z" }] },
  { id: "flower", name: "Flower", paths: [{ d: "M50 6 a17 17 0 1 0 0.1 0Z M74.7 25 a17 17 0 1 0 0.1 0Z M65.3 54 a17 17 0 1 0 0.1 0Z M34.7 54 a17 17 0 1 0 0.1 0Z M25.3 25 a17 17 0 1 0 0.1 0Z" }, { d: "M50 38 a12 12 0 1 0 0.1 0Z", fill: "#ffd84d" }] },
  { id: "note", name: "Music", paths: [{ d: "M36 14 L88 4 V68 a14 11 0 1 1 -10 -10 V24 L46 30 V78 a14 11 0 1 1 -10 -10Z" }] },
  { id: "check", name: "Tick", paths: [{ d: "M8 54 L22 40 L40 58 L80 14 L94 28 L40 86Z" }] },
  { id: "cross", name: "Cross", paths: [{ d: "M20 6 L50 36 L80 6 L94 20 L64 50 L94 80 L80 94 L50 64 L20 94 L6 80 L36 50 L6 20Z" }] },
  { id: "pin", name: "Pin", paths: [{ d: "M50 4 Q82 4 82 36 Q82 58 50 96 Q18 58 18 36 Q18 4 50 4Z M50 22 a14 14 0 1 0 0.1 0Z", rule: "evenodd" }] },
  { id: "ribbon", name: "Ribbon", paths: [{ d: "M2 30 H98 L88 50 L98 70 H2 L12 50Z" }] },
  { id: "circle", name: "Circle", paths: [{ d: "M50 4 a46 46 0 1 0 0.1 0Z" }] },
  { id: "ring", name: "Ring", paths: [{ d: "M50 4 a46 46 0 1 0 0.1 0Z M50 16 a34 34 0 1 1 -0.1 0Z", rule: "evenodd" }] },
  { id: "smile", name: "Smile", paths: [{ d: "M50 4 a46 46 0 1 0 0.1 0Z" }, { d: "M34 30 a6 8 0 1 0 0.1 0Z M66 30 a6 8 0 1 0 0.1 0Z M24 56 Q50 86 76 56 Q50 72 24 56Z", fill: "#222" }] },
  { id: "paw", name: "Paw", paths: [{ d: "M50 50 Q74 50 78 76 Q78 92 62 88 Q50 84 38 88 Q22 92 22 76 Q26 50 50 50Z M22 26 a9 12 0 1 0 0.1 0Z M42 10 a9 12 0 1 0 0.1 0Z M62 10 a9 12 0 1 0 0.1 0Z M82 26 a9 12 0 1 0 0.1 0Z" }] },
];
export const STICKER_MAP = Object.fromEntries(STICKERS.map((s) => [s.id, s]));

// Path2D cache (browser only).
const cache = new Map();
export function stickerPaths(id) {
  if (cache.has(id)) return cache.get(id);
  const s = STICKER_MAP[id];
  if (!s || typeof Path2D === "undefined") return null;
  const out = s.paths.map((p) => ({ path: new Path2D(p.d), fill: p.fill || null, rule: p.rule || "nonzero" }));
  cache.set(id, out);
  return out;
}

// Tiny inline SVG for buttons.
export function stickerSVG(id, color = "currentColor") {
  const s = STICKER_MAP[id];
  if (!s) return "";
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${s.paths.map((p) => `<path d="${p.d}" fill="${p.fill || color}" fill-rule="${p.rule || "nonzero"}"/>`).join("")}</svg>`;
}
