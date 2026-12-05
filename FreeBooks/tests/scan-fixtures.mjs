// In-browser fixtures for tests/scan-browser.mjs: textbook pages of known text
// drawn on a canvas, "photographed" (turned, tilted, unevenly lit, noisy, blurred,
// dim, on a dark desk), then run through the app's own scan pipeline
// (scan.js preparePage → readPage → core/ocr.js) to measure character accuracy.
// Runs in the page (needs a canvas); not a node test.
import { homography, applyH, boxBlur } from "../scan-image.js";
import { charAccuracy, analyzePages, assemble } from "../scan-text.js";

const BODY = [
  "All living things are made of cells. A cell is the smallest unit of life that can carry out every process of living, such as growth, response to the surroundings and reproduction.",
  "Some organisms, like bacteria, are a single cell. Others, like trees and people, are made of billions of cells that work together. Cells of the same kind form tissues, and tissues form organs.",
  "Every cell is surrounded by a thin cell membrane. The membrane controls which substances enter and leave the cell, keeping the inside of the cell stable while conditions outside change.",
];
const SECTION = "3.1 The cell membrane";
const BODY2 = [
  "The membrane is made of a double layer of fat molecules with proteins floating in it. Small molecules such as oxygen and water pass through easily, while larger ones need help from the proteins.",
];

function wrap(ctx, text, width) {
  const words = text.split(" "), lines = [];
  let cur = "";
  for (const w of words) { const t = cur ? cur + " " + w : w; if (ctx.measureText(t).width > width && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  return lines;
}

// A textbook page: running head, chapter title, paragraphs, a numbered section, page number.
// Returns { canvas, text (all drawn lines, reading order), body (without head/page number) }.
export function renderPage({ width = 1240, height = 1754, columns = 1, font = 30, pageNo = 42, head = "BIOLOGY TODAY", chapter = "Chapter 3 The Cell", paragraphs = BODY, section = SECTION, more = BODY2 } = {}) {
  const c = document.createElement("canvas");
  c.width = width; c.height = height;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fbfaf6"; ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#151515"; ctx.textBaseline = "top";
  const m = Math.round(width * 0.09);
  const out = [], body = [];
  const line = (t, x, y, f, weight = "") => { ctx.font = `${weight} ${f}px Georgia, "Times New Roman", serif`; ctx.fillText(t, x, y); };
  line(head, m, m * 0.6, font * 0.6); out.push(head);
  let y = m * 1.3;
  if (chapter) { line(chapter, m, y, font * 1.7, "bold"); out.push(chapter); body.push(chapter); y += font * 3.2; }
  const colGap = font * 1.6;
  const colW = columns === 2 ? (width - 2 * m - colGap) / 2 : width - 2 * m;
  const lh = font * 1.45;
  let x = m, colTop = y;
  const flow = (paras) => {
    for (const p of paras) {
      ctx.font = `${font}px Georgia, "Times New Roman", serif`;
      for (const l of wrap(ctx, p, colW)) {
        if (columns === 2 && y > height - m * 1.6 && x === m) { x = m + colW + colGap; y = colTop; }
        line(l, x, y, font); out.push(l); body.push(l); y += lh;
      }
      y += lh * 0.6;
    }
  };
  flow(paragraphs);
  if (section) { y += lh * 0.3; ctx.font = `bold ${font * 1.25}px Georgia, serif`; line(section, x, y, font * 1.25, "bold"); out.push(section); body.push(section); y += lh * 1.5; }
  flow(more);
  ctx.font = `${font * 0.7}px Georgia, serif`;
  const pn = String(pageNo);
  line(pn, (width - ctx.measureText(pn).width) / 2, height - m * 0.7, font * 0.7); out.push(pn);
  return { canvas: c, text: out.join("\n"), body: body.join("\n") };
}

function grayOfCanvas(c) {
  const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  const g = new Uint8Array(c.width * c.height);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  return g;
}
function canvasOfGray(g, w, h) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d"); const id = ctx.createImageData(w, h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) { id.data[j] = id.data[j + 1] = id.data[j + 2] = g[i]; id.data[j + 3] = 255; }
  ctx.putImageData(id, 0, 0); return c;
}
let seed = 7;
const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

// "Photographs" a page: places it on a desk at the given corners (a perspective
// map), adds light falloff, a shadow, noise, blur and dimming. Returns grey pixels.
export function photograph(page, { W = 2000, H = 2600, corners, bg = 45, light = 0, shadow = 0, noise = 0, blur = 0, dim = 1, turns = 0 } = {}) {
  const pw = page.width, ph = page.height;
  const src = grayOfCanvas(page);
  const quad = corners || [[W * 0.1, H * 0.06], [W * 0.9, H * 0.06], [W * 0.9, H * 0.94], [W * 0.1, H * 0.94]];
  const Hm = homography(quad, [[0, 0], [pw, 0], [pw, ph], [0, ph]]);
  let g = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [u, v] = applyH(Hm, x + 0.5, y + 0.5);
    let val;
    if (u >= 0 && v >= 0 && u < pw - 1 && v < ph - 1) {
      const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0, i = y0 * pw + x0;
      const t = src[i] + (src[i + 1] - src[i]) * fx, b = src[i + pw] + (src[i + pw + 1] - src[i + pw]) * fx;
      val = t + (b - t) * fy;
    } else val = bg + 12 * Math.sin(x / 37) * Math.cos(y / 53); // wood-ish desk
    if (light) val *= 1 - light * (x / W) * 0.9 - light * (y / H) * 0.4;
    if (shadow && x < W * 0.45 && y > H * 0.5) val *= 1 - shadow;
    g[y * W + x] = Math.max(0, Math.min(255, val * dim));
  }
  if (blur) g = boxBlur(g, W, H, blur);
  if (noise) for (let i = 0; i < g.length; i++) g[i] = Math.max(0, Math.min(255, g[i] + (rand() - 0.5) * 2 * noise));
  if (turns) {
    // A page photographed upside down.
    const out = new Uint8Array(W * H);
    for (let i = 0; i < g.length; i++) out[g.length - 1 - i] = g[i];
    g = out;
  }
  return { gray: g, width: W, height: H };
}

// Photo → JPEG → back, like a real camera file.
async function viaJpeg(ph, q = 0.85) {
  const blob = await new Promise((r) => canvasOfGray(ph.gray, ph.width, ph.height).toBlob(r, "image/jpeg", q));
  const { toGray } = await import("../../core/ocr.js");
  return toGray(blob, 2600);
}

export async function ocrAccuracyRuns() {
  const scan = await import("../scan.js");
  const { QUALITY } = scan;
  const results = [];
  const page = renderPage();
  const two = renderPage({ columns: 2, font: 26, paragraphs: [...BODY, BODY[0]], more: [...BODY2, BODY[1]] });
  const small = renderPage({ font: 22, paragraphs: [...BODY, BODY[1]], more: [...BODY2, BODY[2]] });
  const W = 2000, H = 2600;
  const cases = [
    { name: "flat scan (no distortion)", flat: true, min: 0.97 },
    { name: "on a dark desk, turned 4°", corners: rot([[W * 0.12, H * 0.07], [W * 0.88, H * 0.07], [W * 0.88, H * 0.93], [W * 0.12, H * 0.93]], 4, W, H), min: 0.95 },
    { name: "phone tilted (strong perspective)", corners: [[W * 0.2, H * 0.1], [W * 0.82, H * 0.13], [W * 0.95, H * 0.95], [W * 0.05, H * 0.9]], min: 0.93 },
    { name: "uneven light + hand shadow", light: 0.45, shadow: 0.35, min: 0.93 },
    { name: "sensor noise + JPEG", noise: 28, min: 0.93 },
    { name: "slightly out of focus", blur: 2, min: 0.9 },
    { name: "dim room (45% light)", dim: 0.45, noise: 8, min: 0.9 },
    { name: "upside down (auto-rotated)", turns: 2, min: 0.93 },
    { name: "two-column page", page: two, min: 0.9, twoCol: true },
    { name: "small print, phone held further away", page: small, corners: [[W * 0.24, H * 0.2], [W * 0.76, H * 0.21], [W * 0.77, H * 0.8], [W * 0.23, H * 0.79]], noise: 10, min: 0.85 },
    { name: "everything at once (tilt, shadow, noise, soft focus, dim)", corners: [[W * 0.16, H * 0.09], [W * 0.86, H * 0.12], [W * 0.93, H * 0.93], [W * 0.08, H * 0.9]], light: 0.35, shadow: 0.25, noise: 18, blur: 1, dim: 0.7, min: 0.88 },
  ];
  const accs = [];
  for (const c of cases) {
    const pg = c.page || page;
    const t0 = performance.now();
    try {
      let g;
      if (c.flat) g = { gray: grayOfCanvas(pg.canvas), width: pg.canvas.width, height: pg.canvas.height };
      else g = await viaJpeg(photograph(pg.canvas, { W, H, ...c }));
      const prep = scan.preparePage(g, { detect: !c.flat });
      const { r, turns } = await scan.readPage({ gray: prep.gray, width: prep.width, height: prep.height }, { lang: "eng" });
      const acc = charAccuracy(pg.text, r.text);
      accs.push(acc);
      let detail = `accuracy ${(acc * 100).toFixed(1)}% · conf ${Math.round(r.conf)} · ${Math.round(performance.now() - t0)} ms (OCR ${r.ms} ms) · page found: ${prep.found} · blur ${Math.round(prep.blur)} · light ${Math.round(prep.dark)}${turns ? " · turned " + turns * 90 + "°" : ""}`;
      let ok = acc >= c.min;
      if (c.twoCol) {
        // Reading order: the cleaned text must read the left column before the right one.
        const text = analyzePages([{ lines: r.lines, width: r.width, height: r.height }])[0].text;
        const a = text.indexOf("smallest unit"), b = text.indexOf("double layer");
        const order = a >= 0 && b > a;
        ok = ok && order;
        detail += ` · reading order ${order ? "left column first" : "WRONG"}`;
      }
      results.push({ name: "OCR " + c.name, ok, detail });
    } catch (e) { results.push({ name: "OCR " + c.name, ok: false, detail: String(e && e.message || e) }); }
  }
  results.push({ name: "OCR mean character accuracy", ok: accs.length === cases.length && accs.reduce((a, b) => a + b, 0) / accs.length >= 0.94, detail: `${(accs.reduce((a, b) => a + b, 0) / Math.max(1, accs.length) * 100).toFixed(1)}% over ${accs.length} photos` });

  // Quality warnings: a sharp photo passes, a blurred one and a dark one are flagged.
  const sharp = scan.preparePage(await viaJpeg(photograph(page.canvas, { W, H })));
  const blurry = scan.preparePage(await viaJpeg(photograph(page.canvas, { W, H, blur: 5 })));
  const dark = scan.preparePage(await viaJpeg(photograph(page.canvas, { W, H, dim: 0.3 })));
  results.push({ name: "blur warning: sharp passes, blurred is flagged", ok: sharp.blur >= QUALITY.BLURRY && blurry.blur < QUALITY.BLURRY, detail: `sharp ${Math.round(sharp.blur)}, blurred ${Math.round(blurry.blur)}, threshold ${QUALITY.BLURRY}` });
  results.push({ name: "dark warning: dim photo is flagged", ok: dark.dark < QUALITY.DARK && sharp.dark >= QUALITY.DARK, detail: `normal ${Math.round(sharp.dark)}, dim ${Math.round(dark.dark)}, threshold ${QUALITY.DARK}` });

  // Two pages of the same book: running head and page numbers go, chapters are found.
  const p1 = renderPage({ pageNo: 42 }), p2 = renderPage({ pageNo: 43, chapter: "Chapter 4 Tissues", paragraphs: [BODY[1], BODY[2]], section: "4.1 Kinds of tissue", more: [BODY2[0]] });
  const reads = [];
  for (const pg of [p1, p2]) { const g = { gray: grayOfCanvas(pg.canvas), width: pg.canvas.width, height: pg.canvas.height }; const prep = scan.preparePage(g, { detect: false }); reads.push((await scan.readPage(prep, { lang: "eng" })).r); }
  const texts = analyzePages(reads.map((r) => ({ lines: r.lines, width: r.width, height: r.height }))).map((x) => x.text);
  const chapters = assemble(texts, { title: "Biology" });
  const joined = texts.join("\n");
  results.push({ name: "clean-up on real OCR: running head + page numbers removed", ok: !/BIOLOGY TODAY/.test(joined) && !/^\s*4[23]\s*$/m.test(joined), detail: JSON.stringify(joined.slice(0, 120)) });
  results.push({ name: "clean-up on real OCR: chapters from headings", ok: chapters.length === 2 && /Chapter 3/.test(chapters[0].title) && /Chapter 4/.test(chapters[1].title) && /<h3>4\.1/.test(chapters[1].html), detail: chapters.map((c) => c.title).join(" | ") });
  return results;
}
function rot(q, deg, W, H) {
  const a = (deg * Math.PI) / 180, cx = W / 2, cy = H / 2;
  return q.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]);
}

// One frame for the fake camera: a page on a dark desk, slightly turned, as grey pixels.
export async function cameraFrame(W = 1920, H = 1080) {
  const pg = renderPage({ width: 900, height: 1200, font: 40, paragraphs: [BODY[0], BODY[2]], more: [] , section: "3.1 The cell membrane" });
  const ph = photograph(pg.canvas, { W, H, corners: rot([[W * 0.3, H * 0.03], [W * 0.7, H * 0.03], [W * 0.7, H * 0.97], [W * 0.3, H * 0.97]], 2, W, H), bg: 40 });
  return { gray: Array.from(ph.gray), width: W, height: H };
}

// Debug aid (DUMP=file with tests/scan-browser.mjs ocr): the camera page's OCR lines and cleaned text.
export async function debugCameraLines() {
  const scan = await import("../scan.js");
  const f = await cameraFrame(1280, 960);
  const g = { gray: Uint8Array.from(f.gray), width: f.width, height: f.height };
  const prep = scan.preparePage(g);
  const { r } = await scan.readPage(prep, { lang: "eng" });
  return { lines: r.lines.map((l) => ({ text: l.text, bbox: l.bbox, block: l.block, para: l.para, height: l.height })), width: r.width, height: r.height,
    text: analyzePages([{ lines: r.lines, width: r.width, height: r.height }])[0].text };
}
