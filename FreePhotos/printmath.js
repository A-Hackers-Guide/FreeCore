// Print layout maths (pure, no DOM, tested in node): paper and ID-photo sizes,
// packing identical prints onto a sheet, contact-sheet pages and cover crops.
// All lengths in millimetres; pixels only at the end (mmToPx).

export const MM_PER_IN = 25.4;
export const mmToPx = (mm, dpi = 300) => Math.round((mm / MM_PER_IN) * dpi);

export const PAPERS = [
  { id: "4x6", label: "4×6 in (photo)", w: 101.6, h: 152.4 },
  { id: "10x15", label: "10×15 cm", w: 100, h: 150 },
  { id: "5x7", label: "5×7 in", w: 127, h: 177.8 },
  { id: "A6", label: "A6", w: 105, h: 148 },
  { id: "A5", label: "A5", w: 148, h: 210 },
  { id: "A4", label: "A4", w: 210, h: 297 },
  { id: "letter", label: "Letter", w: 215.9, h: 279.4 },
];
export const paperById = (id) => PAPERS.find((p) => p.id === id) || PAPERS[0];

// Official ID photo sizes (width × height mm) and the head height (chin to crown) as a
// fraction of the photo height, for the guide lines. Always check your authority's latest rules.
export const ID_SIZES = [
  { id: "us", label: "US passport / visa (2×2 in)", w: 50.8, h: 50.8, head: [0.5, 0.69] },
  { id: "eu", label: "EU / UK / Schengen (35×45 mm)", w: 35, h: 45, head: [0.71, 0.8] },
  { id: "ca", label: "Canada (50×70 mm)", w: 50, h: 70, head: [0.44, 0.51] },
  { id: "au", label: "Australia (35×45 mm)", w: 35, h: 45, head: [0.71, 0.8] },
  { id: "in", label: "India (2×2 in)", w: 50.8, h: 50.8, head: [0.5, 0.69] },
  { id: "cn", label: "China (33×48 mm)", w: 33, h: 48, head: [0.58, 0.69] },
  { id: "jp", label: "Japan (35×45 mm)", w: 35, h: 45, head: [0.71, 0.8] },
  { id: "br", label: "Brazil (50×70 mm)", w: 50, h: 70, head: [0.44, 0.51] },
  { id: "id25", label: "ID card (25×35 mm)", w: 25, h: 35, head: [0.6, 0.75] },
];
export const PRINT_SIZES = [
  { id: "wallet", label: "Wallet 2.5×3.5 in", w: 63.5, h: 88.9 },
  { id: "3.5x5", label: "3.5×5 in", w: 88.9, h: 127 },
  { id: "4x6", label: "4×6 in", w: 101.6, h: 152.4 },
  { id: "5x7", label: "5×7 in", w: 127, h: 177.8 },
  { id: "sq", label: "Square 3×3 in", w: 76.2, h: 76.2 },
];

// Packs as many w×h cells as fit on the paper (cells may be turned 90° if more fit).
// Returns { cols, rows, count, rotated, cw, ch, cells: [{ x, y, w, h }] } centred on the page.
export function fitGrid(paperW, paperH, w, h, { margin = 4, gap = 2, max = Infinity } = {}) {
  const try1 = (cw, ch) => {
    const aw = paperW - 2 * margin, ah = paperH - 2 * margin;
    const cols = Math.max(0, Math.floor((aw + gap) / (cw + gap) + 1e-9)), rows = Math.max(0, Math.floor((ah + gap) / (ch + gap) + 1e-9));
    return { cols, rows, count: cols * rows, cw, ch };
  };
  const a = try1(w, h), b = try1(h, w);
  const best = b.count > a.count ? { ...b, rotated: true } : { ...a, rotated: false };
  const cells = [];
  if (best.count) {
    const gw = best.cols * best.cw + (best.cols - 1) * gap, gh = best.rows * best.ch + (best.rows - 1) * gap;
    const x0 = (paperW - gw) / 2, y0 = (paperH - gh) / 2;
    for (let r = 0; r < best.rows; r++) for (let c = 0; c < best.cols; c++) {
      if (cells.length >= max) break;
      cells.push({ x: x0 + c * (best.cw + gap), y: y0 + r * (best.ch + gap), w: best.cw, h: best.ch });
    }
  }
  return { ...best, count: cells.length, cells };
}

// Contact sheet: n photos in `cols` columns of square-ish cells with room for a caption,
// paginated. Returns pages: [{ cells: [{ i, x, y, w, h, capY }] }] plus the cell size.
export function contactPages(n, paperW, paperH, { cols = 5, margin = 10, gap = 3, header = 12, caption = 5 } = {}) {
  cols = Math.max(1, Math.min(12, Math.round(cols)));
  const aw = paperW - 2 * margin, ah = paperH - 2 * margin - header;
  const cw = (aw - (cols - 1) * gap) / cols;
  const imgH = cw * 0.75; // 4:3 cells; photos are fitted inside
  const rowH = imgH + caption;
  const rows = Math.max(1, Math.floor((ah + gap) / (rowH + gap) + 1e-9));
  const per = rows * cols;
  const pages = [];
  for (let start = 0; start < n; start += per) {
    const cells = [];
    for (let k = 0; k < per && start + k < n; k++) {
      const r = Math.floor(k / cols), c = k % cols;
      const x = margin + c * (cw + gap), y = margin + header + r * (rowH + gap);
      cells.push({ i: start + k, x, y, w: cw, h: imgH, capY: y + imgH + caption * 0.75 });
    }
    pages.push({ cells });
  }
  return { pages, per, rows, cols, cw, imgH };
}

// Source rectangle (in source pixels) that covers a dw×dh box: zoom ≥ 1, (ox, oy) 0..1 = which part is shown.
export function coverCrop(sw, sh, dw, dh, zoom = 1, ox = 0.5, oy = 0.5) {
  const z = Math.max(1, zoom);
  const k = Math.max(dw / sw, dh / sh) * z;
  const w = dw / k, h = dh / k;
  return { x: (sw - w) * clamp01(ox), y: (sh - h) * clamp01(oy), w, h };
}
// Same, inside (whole photo visible, letterboxed): the destination rect within the box.
export function containRect(sw, sh, dw, dh) {
  const k = Math.min(dw / sw, dh / sh);
  const w = sw * k, h = sh * k;
  return { x: (dw - w) / 2, y: (dh - h) / 2, w, h };
}
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// Where a watermark of tw×th goes on a W×H image. pos: tl, tc, tr, ml, c, mr, bl, bc, br. margin as a fraction of the short side.
export function watermarkRect(W, H, tw, th, pos = "br", margin = 0.03) {
  const m = Math.round(Math.min(W, H) * margin);
  const col = pos === "c" || pos[1] === "c" ? "c" : pos[1] === "l" || pos === "ml" ? "l" : pos[1] === "r" || pos === "mr" ? "r" : "c";
  const row = pos === "c" ? "m" : pos[0];
  const x = col === "l" ? m : col === "r" ? W - m - tw : (W - tw) / 2;
  const y = row === "t" ? m : row === "b" ? H - m - th : (H - th) / 2;
  return { x: Math.round(x), y: Math.round(y), w: tw, h: th };
}
