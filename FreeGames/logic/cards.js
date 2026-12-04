// Playing-card helpers shared by Klondike and Open Cell: deck, shuffling and
// an original card design drawn on canvas (faces, indices, suit shapes, back).
// Pure logic at the top (node tests import it); drawing only runs in the browser.
export const SUITS = ["spade", "heart", "diamond", "club"];
export const RANKS = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
export const isRed = (c) => c.s === 1 || c.s === 2;
export const card = (s, r, up = false) => ({ s, r, up });
export function newDeck() { const d = []; for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) d.push(card(s, r)); return d; }
// Fisher–Yates with a seeded rng (from lib/rng.js mulberry32) → same deal for the same seed.
export function shuffled(rng) {
  const d = newDeck();
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}
export const cardName = (c) => RANKS[c.r] + "SHDC"[c.s];
// Tableau stacking: one lower, opposite colour.
export const stacks = (lower, upper) => upper.r === lower.r - 1 && isRed(upper) !== isRed(lower);
export const toFoundation = (pile, c) => (pile.length ? pile[pile.length - 1].s === c.s && pile[pile.length - 1].r === c.r - 1 : c.r === 1);
export const cloneState = (s) => JSON.parse(JSON.stringify(s));

/* ------------------------------------------------------------- drawing */
const RED = "#c8323c", BLACK = "#1e2430";
// Suit shapes in a unit box centred on (0,0), radius ~0.5.
export function suitPath(g, s, x, y, size) {
  const k = size;
  g.beginPath();
  if (s === 1) { // heart
    g.moveTo(x, y + 0.42 * k);
    g.bezierCurveTo(x - 0.62 * k, y - 0.02 * k, x - 0.42 * k, y - 0.56 * k, x, y - 0.24 * k);
    g.bezierCurveTo(x + 0.42 * k, y - 0.56 * k, x + 0.62 * k, y - 0.02 * k, x, y + 0.42 * k);
  } else if (s === 2) { // diamond (slightly curved sides)
    g.moveTo(x, y - 0.5 * k);
    g.quadraticCurveTo(x + 0.14 * k, y - 0.14 * k, x + 0.38 * k, y);
    g.quadraticCurveTo(x + 0.14 * k, y + 0.14 * k, x, y + 0.5 * k);
    g.quadraticCurveTo(x - 0.14 * k, y + 0.14 * k, x - 0.38 * k, y);
    g.quadraticCurveTo(x - 0.14 * k, y - 0.14 * k, x, y - 0.5 * k);
  } else if (s === 0) { // spade
    g.moveTo(x, y - 0.48 * k);
    g.bezierCurveTo(x + 0.66 * k, y + 0.02 * k, x + 0.4 * k, y + 0.46 * k, x + 0.04 * k, y + 0.18 * k);
    g.lineTo(x + 0.16 * k, y + 0.48 * k); g.lineTo(x - 0.16 * k, y + 0.48 * k); g.lineTo(x - 0.04 * k, y + 0.18 * k);
    g.bezierCurveTo(x - 0.4 * k, y + 0.46 * k, x - 0.66 * k, y + 0.02 * k, x, y - 0.48 * k);
  } else { // club
    g.arc(x, y - 0.22 * k, 0.21 * k, 0, Math.PI * 2);
    g.moveTo(x - 0.2 * k, y + 0.06 * k); g.arc(x - 0.23 * k, y + 0.06 * k, 0.21 * k, 0, Math.PI * 2);
    g.moveTo(x + 0.44 * k, y + 0.06 * k); g.arc(x + 0.23 * k, y + 0.06 * k, 0.21 * k, 0, Math.PI * 2);
    g.moveTo(x - 0.06 * k, y); g.lineTo(x + 0.06 * k, y); g.lineTo(x + 0.16 * k, y + 0.5 * k); g.lineTo(x - 0.16 * k, y + 0.5 * k); g.closePath();
  }
  g.closePath();
}
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
// Pip layouts for 2–10 in a 0..1 × 0..1 box (column x, row y).
const PIPS = {
  2: [[0.5, 0], [0.5, 1]], 3: [[0.5, 0], [0.5, 0.5], [0.5, 1]], 4: [[0, 0], [1, 0], [0, 1], [1, 1]],
  5: [[0, 0], [1, 0], [0.5, 0.5], [0, 1], [1, 1]], 6: [[0, 0], [1, 0], [0, 0.5], [1, 0.5], [0, 1], [1, 1]],
  7: [[0, 0], [1, 0], [0.5, 0.25], [0, 0.5], [1, 0.5], [0, 1], [1, 1]],
  8: [[0, 0], [1, 0], [0.5, 0.25], [0, 0.5], [1, 0.5], [0.5, 0.75], [0, 1], [1, 1]],
  9: [[0, 0], [1, 0], [0, 1 / 3], [1, 1 / 3], [0.5, 0.5], [0, 2 / 3], [1, 2 / 3], [0, 1], [1, 1]],
  10: [[0, 0], [1, 0], [0.5, 1 / 6], [0, 1 / 3], [1, 1 / 3], [0, 2 / 3], [1, 2 / 3], [0.5, 5 / 6], [0, 1], [1, 1]],
};
function paintFace(g, c, w, h) {
  const col = isRed(c) ? RED : BLACK, r = w * 0.09;
  g.fillStyle = "#fffdf8"; rrect(g, 0.5, 0.5, w - 1, h - 1, r); g.fill();
  g.strokeStyle = "rgba(0,0,0,.28)"; g.lineWidth = Math.max(1, w * 0.012); g.stroke();
  const big = w < 80; // small cards: large index + one big suit, readable on phones
  const fs = w * (big ? 0.34 : 0.22);
  g.fillStyle = col; g.textAlign = "center"; g.textBaseline = "alphabetic";
  g.font = `800 ${fs}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
  const ix = w * (big ? 0.24 : 0.15);
  const label = RANKS[c.r];
  if (label === "10") { g.save(); g.translate(ix, fs * 0.98); g.scale(0.78, 1); g.fillText(label, 0, 0); g.restore(); } else g.fillText(label, ix, fs * 0.98);
  g.fillStyle = col; suitPath(g, c.s, ix, fs * 1.38, fs * 0.62); g.fill();
  if (big) {
    suitPath(g, c.s, w * 0.62, h * 0.66, w * 0.62); g.fill();
    if (c.r > 10) { g.font = `800 ${w * 0.22}px system-ui, sans-serif`; g.fillStyle = "#fffdf8"; g.fillText(label, w * 0.62, h * 0.72); }
    return;
  }
  // bottom-right index, rotated
  g.save(); g.translate(w, h); g.rotate(Math.PI);
  if (label === "10") { g.save(); g.translate(ix, fs * 0.98); g.scale(0.78, 1); g.fillText(label, 0, 0); g.restore(); } else g.fillText(label, ix, fs * 0.98);
  suitPath(g, c.s, ix, fs * 1.38, fs * 0.62); g.fill();
  g.restore();
  const bx = w * 0.3, by = h * 0.17, bw = w * 0.4, bh = h * 0.66;
  if (c.r === 1) { suitPath(g, c.s, w / 2, h / 2, w * 0.52); g.fill(); g.strokeStyle = col; g.lineWidth = w * 0.015; g.beginPath(); g.arc(w / 2, h / 2, w * 0.36, 0, Math.PI * 2); g.stroke(); return; }
  if (c.r <= 10) {
    for (const [px, py] of PIPS[c.r]) {
      const x = bx + px * bw, y = by + py * bh;
      g.save(); g.translate(x, y); if (py > 0.5) g.rotate(Math.PI);
      suitPath(g, c.s, 0, 0, w * 0.2); g.fill(); g.restore();
    }
    return;
  }
  // Court cards: an original geometric emblem in a framed panel.
  const fx = w * 0.24, fy = h * 0.16, fw = w * 0.52, fh = h * 0.68;
  g.fillStyle = isRed(c) ? "#fbe3e1" : "#e3e7f0"; rrect(g, fx, fy, fw, fh, w * 0.05); g.fill();
  g.strokeStyle = col; g.lineWidth = w * 0.018; g.stroke();
  const cx = w / 2, cy = h / 2;
  g.fillStyle = "#e9b949"; g.strokeStyle = col; g.lineWidth = w * 0.014;
  g.beginPath();
  if (c.r === 13) { // crown with five points
    const y0 = cy - h * 0.02, y1 = cy - h * 0.15;
    g.moveTo(cx - fw * 0.36, y0 + h * 0.06); g.lineTo(cx - fw * 0.36, y1 + h * 0.03);
    for (let i = 0; i < 5; i++) { const x = cx - fw * 0.36 + (i + 0.5) * fw * 0.144; g.lineTo(x, i % 2 ? y1 + h * 0.05 : y1 - h * 0.02); }
    g.lineTo(cx + fw * 0.36, y1 + h * 0.03); g.lineTo(cx + fw * 0.36, y0 + h * 0.06); g.closePath();
  } else if (c.r === 12) { // circlet with a gem
    g.ellipse(cx, cy - h * 0.06, fw * 0.32, h * 0.07, 0, 0, Math.PI * 2);
  } else { // jack: a pointed shield
    g.moveTo(cx - fw * 0.28, cy - h * 0.18); g.lineTo(cx + fw * 0.28, cy - h * 0.18); g.lineTo(cx + fw * 0.28, cy - h * 0.04); g.quadraticCurveTo(cx, cy + h * 0.1, cx - fw * 0.28, cy - h * 0.04); g.closePath();
  }
  g.fill(); g.stroke();
  g.fillStyle = col; suitPath(g, c.s, cx, cy - h * 0.07, w * 0.16); g.fill();
  g.font = `800 ${w * 0.24}px Georgia, serif`; g.textAlign = "center";
  g.fillText(label, cx, cy + h * 0.24);
}
function paintBack(g, w, h, color = "#e5484d") {
  const r = w * 0.09;
  g.fillStyle = "#fff"; rrect(g, 0.5, 0.5, w - 1, h - 1, r); g.fill();
  g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 1; g.stroke();
  const m = w * 0.07;
  g.save(); rrect(g, m, m, w - 2 * m, h - 2 * m, r * 0.6); g.clip();
  g.fillStyle = color; g.fillRect(0, 0, w, h);
  g.strokeStyle = "rgba(255,255,255,.22)"; g.lineWidth = w * 0.03;
  const step = w * 0.16;
  for (let k = -h; k < w + h; k += step) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h, h); g.stroke(); g.beginPath(); g.moveTo(k + h, 0); g.lineTo(k, h); g.stroke(); }
  g.fillStyle = "rgba(255,255,255,.9)"; g.beginPath();
  const cx = w / 2, cy = h / 2, R = w * 0.17;
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? R * 0.45 : R; g.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); }
  g.closePath(); g.fill();
  g.restore();
}
// Cached bitmap per card at the current pixel scale.
const cache = new Map();
export function drawCard(g, c, x, y, w, h, { scale = 1, back = "#e5484d" } = {}) {
  const pw = Math.max(8, Math.round(w * scale)), ph = Math.max(8, Math.round(h * scale));
  const key = (c && c.up ? cardName(c) : "back" + back) + ":" + pw;
  let bmp = cache.get(key);
  if (!bmp) {
    if (cache.size > 160) cache.clear();
    bmp = document.createElement("canvas");
    bmp.width = pw; bmp.height = ph;
    const b = bmp.getContext("2d");
    b.scale(pw / w, ph / h);
    if (c && c.up) paintFace(b, c, w, h); else paintBack(b, w, h, back);
    cache.set(key, bmp);
  }
  g.drawImage(bmp, x, y, w, h);
}
export function drawSlot(g, x, y, w, h, label = "", suit = -1) {
  g.strokeStyle = "rgba(255,255,255,.28)"; g.lineWidth = 2; g.setLineDash([6, 5]);
  rrect(g, x + 1, y + 1, w - 2, h - 2, w * 0.09); g.stroke(); g.setLineDash([]);
  g.fillStyle = "rgba(255,255,255,.07)"; g.fill();
  if (suit >= 0) { g.fillStyle = "rgba(255,255,255,.22)"; suitPath(g, suit, x + w / 2, y + h / 2, w * 0.42); g.fill(); }
  if (label) { g.fillStyle = "rgba(255,255,255,.35)"; g.font = `700 ${w * 0.22}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(label, x + w / 2, y + h / 2); }
}

/* ------------------------------------------------------- table helpers */
// Felt background, cached per size.
let felt = null;
export function drawFelt(g, W, H, tint = "#1d6b45") {
  if (!felt || felt.width !== Math.round(W) || felt.height !== Math.round(H) || felt.tint !== tint) {
    felt = document.createElement("canvas"); felt.width = Math.round(W); felt.height = Math.round(H); felt.tint = tint;
    const b = felt.getContext("2d");
    const grd = b.createRadialGradient(W / 2, H * 0.35, 40, W / 2, H / 2, Math.max(W, H) * 0.75);
    grd.addColorStop(0, tint); grd.addColorStop(1, "#0b2e1d");
    b.fillStyle = grd; b.fillRect(0, 0, W, H);
    for (let i = 0; i < W * H / 90; i++) { b.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,.025)" : "rgba(0,0,0,.035)"; b.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5); }
  }
  g.drawImage(felt, 0, 0, W, H);
}
// Smoothly move cards from where they were to where they now are.
// Before a state change: flyer.snap(layoutList); after: flyer.start(layoutList).
export function makeFlyer(dur = 0.2) {
  let before = new Map();
  const live = new Map(); // name → { x0, y0, t }
  return {
    snap(list) { before = new Map(list.map((p) => [cardName(p.c), [p.x, p.y]])); },
    start(list) {
      for (const p of list) {
        const n = cardName(p.c), b = before.get(n);
        if (b && (Math.abs(b[0] - p.x) > 1 || Math.abs(b[1] - p.y) > 1)) live.set(n, { x0: b[0], y0: b[1], t: 0 });
      }
      before = new Map();
    },
    update(dt) { for (const [n, f] of live) { f.t += dt / dur; if (f.t >= 1) live.delete(n); } },
    // → [x, y, flying]
    at(c, x, y) {
      const f = live.get(cardName(c));
      if (!f) return [x, y, false];
      const k = 1 - Math.pow(1 - f.t, 3);
      return [f.x0 + (x - f.x0) * k, f.y0 + (y - f.y0) * k, true];
    },
    get active() { return live.size > 0; },
    clear() { live.clear(); },
  };
}
// Win celebration: every card leaps out and tumbles off the table.
export function makeCelebration() {
  let parts = [], t = 0;
  return {
    start(list, W, H) {
      t = 0;
      parts = list.map((p, i) => ({ c: { ...p.c, up: true }, x: p.x, y: p.y, vx: (Math.random() - 0.5) * W * 0.9, vy: -H * (0.6 + Math.random() * 0.7), rot: 0, vr: (Math.random() - 0.5) * 8, delay: i * 0.025 }));
    },
    update(dt, H) {
      t += dt;
      for (const p of parts) { if (t < p.delay) continue; p.vy += H * 1.6 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; }
    },
    draw(g, w, h, scale) {
      for (const p of parts) {
        g.save(); g.translate(p.x + w / 2, p.y + h / 2); g.rotate(p.rot);
        drawCard(g, p.c, -w / 2, -h / 2, w, h, { scale });
        g.restore();
      }
    },
    get time() { return t; },
    get active() { return parts.length > 0; },
  };
}
