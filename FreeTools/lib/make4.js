// FreeTools round 4 (make4): pure helpers for the creative tools: pixel-art
// grids (flood fill, SVG export, resize), emoji colour table for mosaics,
// system font pairings, seamless SVG patterns, initials avatars, symmetry
// drawing transforms and writing prompts. No DOM: tested in tests/make4.test.mjs.

/* ============================================================= pixel art */
// grid: flat array of colour strings ("" = transparent), w × h.
export function floodFill(grid, w, h, x, y, color) {
  const out = grid.slice(), target = out[y * w + x];
  if (target === color) return out;
  const stack = [[x, y]];
  while (stack.length) {
    const [cx, cy] = stack.pop();
    if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue;
    const i = cy * w + cx;
    if (out[i] !== target) continue;
    out[i] = color;
    stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
  }
  return out;
}
// One <rect> per horizontal run of the same colour.
export function gridToSVG(grid, w, h, scale = 1) {
  const rects = [];
  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      const c = grid[y * w + x];
      let run = 1;
      while (x + run < w && grid[y * w + x + run] === c) run++;
      if (c) rects.push(`<rect x="${x}" y="${y}" width="${run}" height="1" fill="${c}"/>`);
      x += run;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * scale}" height="${h * scale}" shape-rendering="crispEdges">${rects.join("")}</svg>`;
}
export function resizeGrid(grid, w, h, nw, nh) {
  const out = Array(nw * nh).fill("");
  for (let y = 0; y < Math.min(h, nh); y++) for (let x = 0; x < Math.min(w, nw); x++) out[y * nw + x] = grid[y * w + x];
  return out;
}
export const mirrorGridH = (grid, w, h) => Array.from({ length: w * h }, (_, i) => grid[Math.floor(i / w) * w + (w - 1 - (i % w))]);
export const PIXEL_PALETTES = {
  "PICO-8": ["#000000", "#1d2b53", "#7e2553", "#008751", "#ab5236", "#5f574f", "#c2c3c7", "#fff1e8", "#ff004d", "#ffa300", "#ffec27", "#00e436", "#29adff", "#83769c", "#ff77a8", "#ffccaa"],
  "Game Boy": ["#0f380f", "#306230", "#8bac0f", "#9bbc0f"],
  Basic: ["#000000", "#ffffff", "#7f7f7f", "#c3c3c3", "#e53935", "#fb8c00", "#fdd835", "#43a047", "#1e88e5", "#3949ab", "#8e24aa", "#6d4c41", "#f48fb1", "#80deea", "#a5d6a7", "#fff59d"],
  Skin: ["#3b2219", "#5c3a2e", "#8d5524", "#c68642", "#e0ac69", "#f1c27d", "#ffdbac", "#fff0e1"],
};

/* =========================================================== emoji mosaic */
// Emoji with roughly their average rendered colour (common emoji fonts).
export const EMOJI_COLORS = [
  ["⬛", 30, 30, 30], ["⬜", 240, 240, 240], ["🟥", 221, 46, 68], ["🟧", 244, 144, 12], ["🟨", 253, 203, 88], ["🟩", 120, 177, 89], ["🟦", 85, 172, 238], ["🟪", 170, 142, 214], ["🟫", 193, 105, 79],
  ["🌑", 70, 70, 80], ["☁️", 225, 232, 237], ["🌊", 70, 140, 210], ["🌳", 90, 150, 60], ["🌿", 100, 170, 70], ["🍃", 110, 185, 85], ["🌵", 100, 160, 90], ["🌻", 240, 190, 50], ["🌸", 245, 180, 200],
  ["🌹", 200, 40, 60], ["🍎", 210, 50, 50], ["🍊", 245, 145, 40], ["🍋", 250, 215, 70], ["🍌", 245, 210, 90], ["🍇", 130, 80, 150], ["🍆", 110, 60, 120], ["🥑", 120, 150, 60], ["🍫", 110, 70, 50],
  ["🍪", 200, 145, 90], ["🥥", 150, 100, 70], ["🧀", 250, 200, 90], ["🍞", 215, 160, 100], ["🔥", 245, 120, 40], ["💧", 90, 170, 235], ["❄️", 170, 215, 240], ["⭐", 252, 200, 60], ["🌙", 250, 210, 90],
  ["💜", 170, 110, 200], ["💙", 80, 150, 230], ["💚", 110, 190, 90], ["💛", 252, 205, 70], ["🧡", 245, 145, 50], ["❤️", 220, 45, 60], ["🤍", 235, 235, 235], ["🖤", 45, 45, 50], ["🤎", 150, 95, 65],
  ["🐸", 120, 180, 80], ["🐷", 245, 170, 180], ["🐻", 160, 110, 80], ["🐼", 150, 150, 150], ["🦊", 230, 130, 60], ["🐧", 80, 85, 95], ["🐳", 100, 160, 220], ["🌫️", 200, 205, 210], ["🪨", 140, 135, 130],
  ["🌰", 150, 90, 55], ["🍑", 250, 170, 120], ["🥦", 100, 160, 70], ["🍄", 210, 90, 80], ["🌼", 250, 225, 120], ["🪻", 140, 110, 200], ["🧊", 190, 225, 245], ["🌌", 60, 50, 110], ["🏜️", 220, 180, 120],
];
export function nearestEmoji(r, g, b, list = EMOJI_COLORS) {
  let best = list[0], bd = Infinity;
  for (const e of list) {
    const rm = (r + e[1]) / 2, dr = r - e[1], dg = g - e[2], db = b - e[3];
    const d = (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db; // "redmean" distance
    if (d < bd) { bd = d; best = e; }
  }
  return best[0];
}

/* ============================================================ font pairing */
// System font stacks only: nothing is downloaded.
export const FONT_STACKS = {
  "System UI": "system-ui, -apple-system, 'Segoe UI', Roboto, Ubuntu, Cantarell, sans-serif",
  "Humanist sans": "Seravek, 'Gill Sans Nova', Ubuntu, Calibri, 'DejaVu Sans', source-sans-pro, sans-serif",
  "Neo-grotesque": "Inter, Roboto, 'Helvetica Neue', 'Arial Nova', 'Nimbus Sans', Arial, sans-serif",
  "Geometric sans": "Avenir, Montserrat, Corbel, 'URW Gothic', source-sans-pro, sans-serif",
  "Rounded sans": "ui-rounded, 'Hiragino Maru Gothic ProN', Quicksand, Comfortaa, Manjari, 'Arial Rounded MT', Calibri, source-sans-pro, sans-serif",
  "Classical serif": "'Iowan Old Style', 'Palatino Linotype', 'URW Palladio L', P052, serif",
  "Transitional serif": "Charter, 'Bitstream Charter', 'Sitka Text', Cambria, serif",
  "Old-style serif": "'Iowan Old Style', 'Palatino Linotype', 'URW Palladio L', P052, Georgia, serif",
  "Didone": "Didot, 'Bodoni MT', 'Noto Serif Display', 'URW Palladio L', P052, Sylfaen, serif",
  "Slab serif": "Rockwell, 'Rockwell Nova', 'Roboto Slab', 'DejaVu Serif', 'Sitka Small', serif",
  "Antique": "Superclarendon, 'Bookman Old Style', 'URW Bookman', 'URW Bookman L', 'Georgia Pro', Georgia, serif",
  "Industrial": "Bahnschrift, 'DIN Alternate', 'Franklin Gothic Medium', 'Nimbus Sans Narrow', sans-serif-condensed, sans-serif",
  "Monospace": "ui-monospace, 'Cascadia Code', 'Source Code Pro', Menlo, Consolas, 'DejaVu Sans Mono', monospace",
  "Handwritten": "'Segoe Print', 'Bradley Hand', Chilanka, TSCu_Comic, casual, cursive",
};
export const FONT_PAIRS = [
  ["Classical serif", "Humanist sans", "Bookish and warm: long articles, blogs"],
  ["Didone", "Neo-grotesque", "Fashion and editorial: high contrast headings"],
  ["Slab serif", "System UI", "Sturdy and friendly: product pages"],
  ["Geometric sans", "Transitional serif", "Modern headings with very readable body text"],
  ["Industrial", "Neo-grotesque", "Dashboards, signage, tech"],
  ["Rounded sans", "Humanist sans", "Soft and approachable: apps for kids, wellbeing"],
  ["Antique", "Old-style serif", "Vintage and literary"],
  ["Neo-grotesque", "Monospace", "Developer docs and code"],
  ["Handwritten", "Transitional serif", "Invitations, personal notes"],
  ["System UI", "System UI", "Native feel: fast and familiar on every device"],
];
export const cssForPair = (head, body) => `h1, h2, h3 {\n  font-family: ${FONT_STACKS[head]};\n}\nbody {\n  font-family: ${FONT_STACKS[body]};\n}`;

/* ============================================================== patterns */
const esc = (c) => String(c).replace(/[^#\w(),.% -]/g, "");
export const PATTERNS = ["stripes", "diagonal", "dots", "grid", "checks", "zigzag", "waves", "triangles", "cross", "diamonds", "circles", "bricks"];
export function patternSVG(kind, { fg = "#5b6b7f", bg = "#ffffff", size = 24, stroke = 2 } = {}) {
  const s = Math.max(4, Math.round(size)), w = Math.max(0.5, stroke), F = esc(fg), B = esc(bg);
  let body = "";
  const h = s / 2;
  switch (kind) {
    case "stripes": body = `<rect width="${s}" height="${w}" fill="${F}"/>`; break;
    case "diagonal": body = `<path d="M0 ${s}L${s} 0M${-h} ${h}L${h} ${-h}M${h} ${s + h}L${s + h} ${h}" stroke="${F}" stroke-width="${w}"/>`; break;
    case "dots": body = `<circle cx="${h}" cy="${h}" r="${w}" fill="${F}"/>`; break;
    case "grid": body = `<path d="M${s} 0V${s}H0" fill="none" stroke="${F}" stroke-width="${w}"/>`; break;
    case "checks": body = `<rect width="${h}" height="${h}" fill="${F}"/><rect x="${h}" y="${h}" width="${h}" height="${h}" fill="${F}"/>`; break;
    case "zigzag": body = `<path d="M0 ${h * 1.4}L${h} ${h * 0.6}L${s} ${h * 1.4}" fill="none" stroke="${F}" stroke-width="${w}"/>`; break;
    case "waves": body = `<path d="M0 ${h}Q${s / 4} ${h - s / 4} ${h} ${h}T${s} ${h}" fill="none" stroke="${F}" stroke-width="${w}"/>`; break;
    case "triangles": body = `<path d="M0 ${s}L${h} 0L${s} ${s}Z" fill="${F}"/>`; break;
    case "cross": body = `<path d="M${h} ${h - s / 6}V${h + s / 6}M${h - s / 6} ${h}H${h + s / 6}" stroke="${F}" stroke-width="${w}"/>`; break;
    case "diamonds": body = `<path d="M${h} 0L${s} ${h}L${h} ${s}L0 ${h}Z" fill="${F}"/>`; break;
    case "circles": body = `<circle cx="${h}" cy="${h}" r="${h - w}" fill="none" stroke="${F}" stroke-width="${w}"/>`; break;
    case "bricks": body = `<path d="M0 ${w / 2}H${s}M0 ${h}H${s}M${h} 0V${h}M0 ${h}V${s}M${s} ${h}V${s}" stroke="${F}" stroke-width="${w}"/>`; break;
    default: throw new Error("Unknown pattern");
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}"><rect width="${s}" height="${s}" fill="${B}"/>${body}</svg>`;
}
export const svgDataUrl = (svg) => "data:image/svg+xml," + encodeURIComponent(svg).replace(/%20/g, " ").replace(/%3D/g, "=").replace(/%3A/g, ":").replace(/%2F/g, "/").replace(/%22/g, "'");
export const patternCSS = (svg) => `background-color: transparent;\nbackground-image: url("${svgDataUrl(svg.replace(/"/g, "'"))}");`;

/* ================================================================ avatars */
export function initials(name, max = 2) {
  const words = String(name).trim().split(/[\s._-]+/).filter(Boolean).map((w) => [...w.replace(/^[^\p{L}\p{N}]+/u, "")][0]).filter(Boolean);
  if (!words.length) return "?";
  const pick = words.length > max ? [words[0], words[words.length - 1]] : words.slice(0, max);
  return pick.join("").toUpperCase();
}
export function hueFor(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) >>> 0; return h % 360; }
export function avatarSVG(name, { size = 256, shape = "circle", bg = null, fg = "#ffffff", font = "system-ui, sans-serif" } = {}) {
  const t = initials(name), color = bg || `hsl(${hueFor(name)} 55% 45%)`;
  const r = shape === "circle" ? size / 2 : shape === "rounded" ? size * 0.2 : 0;
  const fs = t.length > 1 ? size * 0.4 : size * 0.5;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" rx="${r}" fill="${esc(color)}"/><text x="50%" y="50%" dy=".35em" text-anchor="middle" font-family="${esc(font)}" font-size="${fs}" font-weight="600" fill="${esc(fg)}">${t.replace(/[<&>]/g, "")}</text></svg>`;
}

/* ============================================================= symmetry */
// All copies of point (x, y) around centre (cx, cy): n rotations, optionally mirrored.
export function symmetryPoints(x, y, cx, cy, n = 6, mirror = true) {
  const pts = [], dx = x - cx, dy = y - cy;
  for (let k = 0; k < n; k++) {
    const a = (2 * Math.PI * k) / n, cos = Math.cos(a), sin = Math.sin(a);
    pts.push([cx + dx * cos - dy * sin, cy + dx * sin + dy * cos]);
    if (mirror) pts.push([cx - (dx * cos - dy * sin), cy + dx * sin + dy * cos]);
  }
  return pts;
}

/* ============================================================== prompts */
export const PROMPTS = {
  character: ["a lighthouse keeper who has never seen the sea in daylight", "a retired astronaut who runs a bakery", "twins who swap lives for a week", "a detective who can't remember faces", "a dragon afraid of heights", "a librarian who collects lost letters", "a child who can talk to machines", "a chef who has lost their sense of taste", "the last person in town with a landline", "a ghost who is bad at haunting", "a musician who only plays at funerals", "a cartographer mapping a city that keeps changing"],
  setting: ["a night train crossing a frozen country", "a floating market at dawn", "an abandoned theme park", "a village where it always rains on Tuesdays", "a space station orbiting a dying star", "a bookshop that only opens at midnight", "an island with one tree", "a city built inside a mountain", "a hospital waiting room", "the attic of a house being sold", "a ferry that never reaches the other side", "a garden on the roof of a skyscraper"],
  conflict: ["a secret is about to come out", "someone must choose between two people they love", "a promise made years ago comes due", "a storm cuts them off from everyone", "they find a letter addressed to them, dated tomorrow", "a stranger knows their real name", "the map they trusted is wrong", "they win something they never entered", "the clocks stop at the same minute", "an old friend asks for an impossible favour", "they wake up speaking a different language", "the only witness is a parrot"],
  object: ["a key with no lock", "a music box that plays a song no one knows", "a photograph with one face scratched out", "a jar of buttons", "a compass that points to home", "a recipe in a dead relative's handwriting", "a ticket stub from 1962", "a broken pocket watch", "a red umbrella", "a library book 40 years overdue", "a seashell found in the desert", "a phone with one saved number"],
  first: ["Nobody believed her when she said the river had moved.", "The parcel arrived three days before he ordered it.", "It was the kind of silence that comes before applause.", "We had exactly one hour to make the house look lived in.", "The robot asked me what dreams were for.", "Every year on my birthday, the same stranger sends flowers.", "I knew the map was wrong the moment the road ended.", "The last bus never came, but something else did.", "Grandma kept a door in the garden that led nowhere.", "My reflection blinked first."],
};
export function makePrompt(rand = Math.random) {
  const p = (k) => PROMPTS[k][Math.floor(rand() * PROMPTS[k].length)];
  return { character: p("character"), setting: p("setting"), conflict: p("conflict"), object: p("object"), first: p("first") };
}
