// Piecework — original procedural pictures, painted onto a supplied 2D context from a
// seeded rng. No DOM access: the caller owns the canvas.
//   paint(g, w, h, rng, style?) → style id used
export const STYLES = ["peaks", "mosaic", "meadow", "skyline", "waves", "aurora", "balloons", "mandala"];
export const STYLE_NAMES = { peaks: "Mountain lake", mosaic: "Mosaic", meadow: "Flower meadow", skyline: "City at dusk", waves: "Wave rhythm", aurora: "Northern lights", balloons: "Balloon festival", mandala: "Kaleidoscope" };

const TAU = Math.PI * 2;
const hsl = (h, s, l, a = 1) => `hsla(${((h % 360) + 360) % 360},${s}%,${l}%,${a})`;

export function paint(g, w, h, rng, style) {
  style = style || STYLES[rng.int(STYLES.length)];
  g.save();
  ({ peaks, mosaic, meadow, skyline, waves, aurora, balloons, mandala })[style](g, w, h, rng);
  // gentle vignette + grain so every region has texture
  const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.28)");
  g.fillStyle = v; g.fillRect(0, 0, w, h);
  const n = Math.round(w * h / 900);
  for (let i = 0; i < n; i++) { g.fillStyle = rng() < 0.5 ? "rgba(255,255,255,.035)" : "rgba(0,0,0,.04)"; g.fillRect(rng() * w, rng() * h, 2, 2); }
  g.restore();
  return style;
}

function ridge(rng, w, base, amp, rough = 0.55, n = 128) {
  // midpoint displacement → n+1 heights
  const pts = new Array(n + 1).fill(0);
  pts[0] = (rng() - 0.5) * amp; pts[n] = (rng() - 0.5) * amp;
  let step = n, a = amp;
  while (step > 1) {
    const half = step / 2;
    for (let i = half; i < n; i += step) pts[i] = (pts[i - half] + pts[i + half]) / 2 + (rng() - 0.5) * a;
    step = half; a *= rough;
  }
  return pts.map((y, i) => [i / n * w, base + y]);
}
function fillRidge(g, pts, h, fill) {
  g.beginPath(); g.moveTo(pts[0][0], h);
  for (const [x, y] of pts) g.lineTo(x, y);
  g.lineTo(pts[pts.length - 1][0], h); g.closePath();
  g.fillStyle = fill; g.fill();
}
function pine(g, x, y, s, col) {
  g.fillStyle = col;
  g.beginPath(); g.moveTo(x, y - s);
  for (let k = 0; k < 4; k++) { const yy = y - s + (k + 1) * s * 0.24, ww = s * (0.14 + k * 0.08); g.lineTo(x + ww, yy); g.lineTo(x + ww * 0.45, yy); }
  g.lineTo(x + s * 0.05, y); g.lineTo(x - s * 0.05, y);
  for (let k = 3; k >= 0; k--) { const yy = y - s + (k + 1) * s * 0.24, ww = s * (0.14 + k * 0.08); g.lineTo(x - ww * 0.45, yy); g.lineTo(x - ww, yy); }
  g.closePath(); g.fill();
}
function sky(g, w, h, stops) {
  const gr = g.createLinearGradient(0, 0, 0, h);
  stops.forEach(([t, c]) => gr.addColorStop(t, c));
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}
function glow(g, x, y, r, col, a = 0.6) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, col.replace("A", a)); gr.addColorStop(1, col.replace("A", 0));
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
}
function cloud(g, x, y, s, col) {
  g.fillStyle = col;
  for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(x + (k - 2.5) * s * 0.32, y - Math.sin(k / 5 * Math.PI) * s * 0.28, s * (0.24 + Math.sin(k / 5 * Math.PI) * 0.14), 0, TAU); g.fill(); }
}

/* ---------------------------------------------------------------- styles */
function peaks(g, w, h, rng) {
  const hue = rng.range(-25, 45), warm = rng.range(15, 45);
  const horizon = h * rng.range(0.56, 0.64);
  sky(g, w, horizon, [[0, hsl(hue + 210, 55, 30)], [0.55, hsl(warm + 330, 60, 62)], [1, hsl(warm, 90, 72)]]);
  const sx = w * rng.range(0.2, 0.8), sy = horizon * rng.range(0.35, 0.6), sr = Math.min(w, h) * 0.07;
  glow(g, sx, sy, sr * 5, "rgba(255,220,150,A)", 0.55);
  g.fillStyle = "#fff4d6"; g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill();
  for (let k = 0; k < 5; k++) cloud(g, rng() * w, rng() * horizon * 0.5, w * rng.range(0.06, 0.12), hsl(warm + 340, 70, 85, 0.35));
  const layers = 4;
  for (let L = 0; L < layers; L++) {
    const t = L / (layers - 1);
    const pts = ridge(rng, w, horizon - h * (0.26 - t * 0.2), h * (0.32 - t * 0.18), 0.55);
    fillRidge(g, pts, horizon + 1, hsl(hue + 200 + t * 30, 25 + t * 15, 62 - t * 38));
    if (L === 0) { // snow caps
      g.save(); g.beginPath(); g.moveTo(pts[0][0], horizon); for (const [x, y] of pts) g.lineTo(x, y); g.lineTo(w, horizon); g.closePath(); g.clip();
      const top = Math.min(...pts.map((p) => p[1]));
      const sn = ridge(rng, w, top + h * 0.06, h * 0.03, 0.6);
      g.beginPath(); g.moveTo(0, 0); for (const [x, y] of sn) g.lineTo(x, y); g.lineTo(w, 0); g.closePath(); g.fillStyle = "rgba(255,255,255,.85)"; g.fill();
      g.restore();
    }
  }
  // shoreline trees
  for (let x = -10; x < w + 10; x += w * rng.range(0.012, 0.025)) pine(g, x, horizon + 2, h * rng.range(0.04, 0.09), hsl(hue + 160, 30, 14));
  // lake with reflection
  g.save();
  g.translate(0, horizon * 2); g.scale(1, -1);
  g.globalAlpha = 0.5;
  g.drawImage(g.canvas, 0, 0, g.canvas.width, horizon * g.canvas.height / h, 0, 0, w, horizon);
  g.restore();
  const lake = g.createLinearGradient(0, horizon, 0, h);
  lake.addColorStop(0, hsl(hue + 210, 50, 40, 0.45)); lake.addColorStop(1, hsl(hue + 220, 55, 14, 0.9));
  g.fillStyle = lake; g.fillRect(0, horizon, w, h - horizon);
  for (let k = 0; k < 140; k++) {
    const y = horizon + Math.pow(rng(), 1.6) * (h - horizon), x = rng() * w, l = w * rng.range(0.01, 0.06) * (1 + (y - horizon) / h * 3);
    g.strokeStyle = rng() < 0.3 ? "rgba(255,230,180,.35)" : "rgba(255,255,255,.12)"; g.lineWidth = 1 + (y - horizon) / h * 3;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y); g.stroke();
  }
  // sun glitter
  for (let k = 0; k < 60; k++) { const y = horizon + rng() * (h - horizon) * 0.8; g.fillStyle = "rgba(255,236,190,.45)"; g.fillRect(sx + (rng() - 0.5) * sr * 3 * (1 + (y - horizon) / h * 4), y, rng.range(6, 22), 2); }
  // birds
  g.strokeStyle = "rgba(30,20,40,.6)"; g.lineWidth = 2;
  for (let k = 0; k < 6; k++) { const x = rng() * w, y = rng() * horizon * 0.5, s = rng.range(6, 14); g.beginPath(); g.moveTo(x - s, y); g.quadraticCurveTo(x - s / 2, y - s / 2, x, y); g.quadraticCurveTo(x + s / 2, y - s / 2, x + s, y); g.stroke(); }
}

function mosaic(g, w, h, rng) {
  const base = rng.range(0, 360), spread = rng.range(60, 160);
  const n = 10 + rng.int(5), cs = w / n, rows = Math.ceil(h / cs);
  g.fillStyle = "#1b1622"; g.fillRect(0, 0, w, h);
  const cx = w * rng.range(0.3, 0.7), cy = h * rng.range(0.3, 0.7);
  for (let r = 0; r < rows; r++) for (let c = 0; c < n; c++) {
    const x = c * cs, y = r * cs;
    const d = Math.hypot(x + cs / 2 - cx, y + cs / 2 - cy) / Math.hypot(w, h);
    const tris = rng() < 0.5 ? [[[x, y], [x + cs, y], [x, y + cs]], [[x + cs, y], [x + cs, y + cs], [x, y + cs]]] : [[[x, y], [x + cs, y], [x + cs, y + cs]], [[x, y], [x + cs, y + cs], [x, y + cs]]];
    tris.forEach((t, k) => {
      const hue = base + d * spread * 2 + (k ? 20 : 0) + rng.range(-12, 12);
      g.fillStyle = hsl(hue, rng.range(55, 80), rng.range(40, 68) - d * 18);
      g.beginPath(); g.moveTo(...t[0]); g.lineTo(...t[1]); g.lineTo(...t[2]); g.closePath(); g.fill();
    });
  }
  // overlaid rings and dots
  g.lineWidth = cs * 0.12;
  for (let k = 0; k < 4; k++) { g.strokeStyle = hsl(base + 180 + k * 25, 80, 80, 0.55); g.beginPath(); g.arc(cx, cy, cs * (1.2 + k * 1.6), 0, TAU); g.stroke(); }
  for (let k = 0; k < 9; k++) { const x = rng() * w, y = rng() * h, r = cs * rng.range(0.3, 0.9); g.fillStyle = hsl(base + rng.range(0, 360), 85, 85, 0.7); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = hsl(base, 60, 25, 0.8); g.beginPath(); g.arc(x, y, r * 0.4, 0, TAU); g.fill(); }
  g.strokeStyle = "rgba(20,15,25,.55)"; g.lineWidth = Math.max(2, cs * 0.04);
  for (let c = 0; c <= n; c++) { g.beginPath(); g.moveTo(c * cs, 0); g.lineTo(c * cs, h); g.stroke(); }
  for (let r = 0; r <= rows; r++) { g.beginPath(); g.moveTo(0, r * cs); g.lineTo(w, r * cs); g.stroke(); }
}

function meadow(g, w, h, rng) {
  const horizon = h * rng.range(0.32, 0.42);
  sky(g, w, h, [[0, "#5aa7e6"], [horizon / h, "#cfe9ff"], [1, "#cfe9ff"]]);
  for (let k = 0; k < 6; k++) cloud(g, rng() * w, rng() * horizon * 0.7 + 20, w * rng.range(0.05, 0.1), "rgba(255,255,255,.85)");
  // hills
  for (let L = 0; L < 3; L++) {
    const pts = ridge(rng, w, horizon + L * h * 0.06, h * 0.08, 0.5);
    fillRidge(g, pts, h, hsl(95 + L * 8, 45 + L * 5, 52 - L * 9));
  }
  // a tree on the hill
  const tx = w * rng.range(0.15, 0.85), ty = horizon + h * 0.08;
  g.fillStyle = "#5b3a24"; g.fillRect(tx - 6, ty - h * 0.1, 12, h * 0.1);
  for (let k = 0; k < 7; k++) { g.fillStyle = hsl(110 + rng.range(-10, 10), 45, 30 + rng.range(0, 12)); g.beginPath(); g.arc(tx + rng.range(-1, 1) * h * 0.06, ty - h * 0.12 + rng.range(-1, 1) * h * 0.04, h * rng.range(0.035, 0.06), 0, TAU); g.fill(); }
  // flowers: rows by depth
  const hues = [rng.range(0, 360), rng.range(0, 360), rng.range(0, 360), 50, 0];
  const N = Math.round(w * h / 1400);
  const fl = [];
  for (let i = 0; i < N; i++) { const t = Math.pow(rng(), 0.8); fl.push({ x: rng() * w, y: horizon + h * 0.08 + t * (h - horizon - h * 0.04), t }); }
  fl.sort((a, b) => a.y - b.y);
  for (const f of fl) {
    const s = 2 + f.t * f.t * 18, hue = hues[(rng() * hues.length) | 0];
    if (f.t > 0.35) { g.strokeStyle = hsl(110, 45, 28); g.lineWidth = Math.max(1, s * 0.15); g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(f.x + rng.range(-2, 2), f.y + s * 2); g.stroke(); }
    const petals = 5 + (rng() < 0.4 ? 1 : 0);
    g.fillStyle = hsl(hue, 85, 62 + rng.range(-8, 12));
    for (let p = 0; p < petals; p++) { const a = p / petals * TAU; g.beginPath(); g.ellipse(f.x + Math.cos(a) * s * 0.55, f.y + Math.sin(a) * s * 0.55, s * 0.5, s * 0.32, a, 0, TAU); g.fill(); }
    g.fillStyle = hsl(45, 95, 55); g.beginPath(); g.arc(f.x, f.y, s * 0.3, 0, TAU); g.fill();
  }
  // grass blades in front
  for (let i = 0; i < w / 4; i++) { const x = rng() * w, y = h, l = rng.range(h * 0.03, h * 0.09); g.strokeStyle = hsl(100 + rng.range(-15, 15), 50, 25 + rng.range(0, 15)); g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + rng.range(-8, 8), y - l / 2, x + rng.range(-14, 14), y - l); g.stroke(); }
  // butterflies
  for (let k = 0; k < 4; k++) { const x = rng() * w, y = horizon + rng() * h * 0.4, s = rng.range(8, 14), hue = rng.range(0, 360); g.fillStyle = hsl(hue, 90, 60); g.beginPath(); g.ellipse(x - s * 0.6, y, s * 0.6, s * 0.9, -0.5, 0, TAU); g.ellipse(x + s * 0.6, y, s * 0.6, s * 0.9, 0.5, 0, TAU); g.fill(); g.fillStyle = "#222"; g.fillRect(x - 1.5, y - s * 0.8, 3, s * 1.6); }
}

function skyline(g, w, h, rng) {
  const hue = rng.range(0, 40);
  const water = h * rng.range(0.7, 0.78);
  sky(g, w, water, [[0, hsl(hue + 230, 55, 14)], [0.45, hsl(hue + 280, 45, 35)], [0.8, hsl(hue + 340, 70, 58)], [1, hsl(hue + 25, 95, 65)]]);
  for (let k = 0; k < 120; k++) { g.fillStyle = `rgba(255,255,255,${rng.range(0.3, 0.9)})`; g.fillRect(rng() * w, rng() * water * 0.45, 2, 2); }
  const mx = w * rng.range(0.1, 0.9), my = water * rng.range(0.12, 0.3), mr = Math.min(w, h) * 0.045;
  glow(g, mx, my, mr * 4, "rgba(255,240,220,A)", 0.35);
  g.fillStyle = "#fff6e6"; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
  g.fillStyle = hsl(hue + 250, 40, 22, 0.9); g.beginPath(); g.arc(mx + mr * 0.35, my - mr * 0.15, mr * 0.85, 0, TAU); g.fill();
  const layer = (yb, minH, maxH, col, winP, bw) => {
    let x = -10;
    while (x < w + 10) {
      const bwid = rng.range(bw * 0.6, bw * 1.4), bh = rng.range(minH, maxH);
      g.fillStyle = col; g.fillRect(x, yb - bh, bwid, bh + 2);
      if (rng() < 0.3) { g.fillRect(x + bwid * 0.3, yb - bh - bh * 0.12, bwid * 0.4, bh * 0.12); if (rng() < 0.5) g.fillRect(x + bwid * 0.48, yb - bh - bh * 0.25, bwid * 0.04, bh * 0.14); }
      if (winP) {
        const ws = Math.max(3, bwid / 9);
        for (let wy = yb - bh + ws * 1.5; wy < yb - ws; wy += ws * 2) for (let wx = x + ws; wx < x + bwid - ws; wx += ws * 1.8) {
          if (rng() < winP) { g.fillStyle = rng() < 0.85 ? hsl(45 + rng.range(-10, 10), 95, 70) : hsl(190, 80, 75); g.fillRect(wx, wy, ws * 0.9, ws); }
        }
        g.fillStyle = col;
      }
      x += bwid + rng.range(0, bw * 0.15);
    }
  };
  layer(water, h * 0.15, h * 0.4, hsl(hue + 260, 30, 26), 0.12, w * 0.07);
  layer(water, h * 0.08, h * 0.3, hsl(hue + 250, 30, 12), 0.35, w * 0.09);
  // reflection
  g.save(); g.translate(0, water * 2); g.scale(1, -1); g.globalAlpha = 0.45;
  g.drawImage(g.canvas, 0, 0, g.canvas.width, water * g.canvas.height / h, 0, 0, w, water);
  g.restore();
  const wg = g.createLinearGradient(0, water, 0, h);
  wg.addColorStop(0, hsl(hue + 250, 40, 20, 0.35)); wg.addColorStop(1, hsl(hue + 240, 50, 8, 0.95));
  g.fillStyle = wg; g.fillRect(0, water, w, h - water);
  for (let k = 0; k < 160; k++) { const y = water + rng() * (h - water), x = rng() * w; g.fillStyle = rng() < 0.4 ? "rgba(255,210,120,.3)" : "rgba(255,255,255,.08)"; g.fillRect(x, y, rng.range(8, 40), 2); }
}

function waves(g, w, h, rng) {
  const base = rng.range(0, 360), bands = 9 + rng.int(4);
  sky(g, w, h, [[0, hsl(base + 30, 70, 85)], [1, hsl(base, 60, 60)]]);
  const sx = w * rng.range(0.2, 0.8), sy = h * rng.range(0.12, 0.25), sr = Math.min(w, h) * 0.09;
  g.fillStyle = hsl(base + 10, 90, 62); g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill();
  g.strokeStyle = hsl(base + 10, 90, 72); g.lineWidth = 4; for (let k = 1; k < 4; k++) { g.beginPath(); g.arc(sx, sy, sr + k * 14, 0, TAU); g.stroke(); }
  for (let b = 0; b < bands; b++) {
    const t = b / (bands - 1);
    const y0 = h * (0.28 + t * 0.72);
    const amp = h * (0.02 + t * 0.03), f1 = rng.range(1.5, 3.5) * TAU / w, f2 = rng.range(4, 8) * TAU / w, ph = rng() * TAU;
    const col = hsl(base + 180 + t * 50 + rng.range(-10, 10), 55 + t * 10, 55 - t * 32);
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 6) g.lineTo(x, y0 + Math.sin(x * f1 + ph) * amp + Math.sin(x * f2 + ph * 2) * amp * 0.35);
    g.lineTo(w, h); g.closePath(); g.fillStyle = col; g.fill();
    // foam crest
    g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 3;
    g.beginPath();
    for (let x = 0; x <= w; x += 6) { const y = y0 + Math.sin(x * f1 + ph) * amp + Math.sin(x * f2 + ph * 2) * amp * 0.35; x ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
    for (let k = 0; k < 30; k++) { const x = rng() * w, y = y0 + Math.sin(x * f1 + ph) * amp + rng.range(4, 26); g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.arc(x, y, rng.range(1.5, 4), 0, TAU); g.fill(); }
  }
  // curling swirls
  for (let k = 0; k < 7; k++) {
    const x = rng() * w, y = h * rng.range(0.4, 0.95), r = rng.range(14, 40);
    g.strokeStyle = "rgba(255,255,255,.45)"; g.lineWidth = 3; g.beginPath();
    for (let a = 0; a < TAU * 1.6; a += 0.1) { const rr = r * (1 - a / (TAU * 1.8)); g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.stroke();
  }
}

function aurora(g, w, h, rng) {
  sky(g, w, h, [[0, "#050a1e"], [0.6, "#0b2340"], [1, "#12324d"]]);
  for (let k = 0; k < 260; k++) { const s = rng() < 0.08 ? 2.5 : 1.4; g.fillStyle = `rgba(255,255,255,${rng.range(0.3, 1)})`; g.fillRect(rng() * w, rng() * h * 0.7, s, s); }
  const hues = [rng.range(120, 170), rng.range(170, 200), rng.range(280, 330)];
  g.globalCompositeOperation = "lighter";
  for (let r = 0; r < 4; r++) {
    const y0 = h * rng.range(0.15, 0.45), amp = h * rng.range(0.05, 0.12), f = rng.range(1, 2.5) * TAU / w, ph = rng() * TAU, hue = hues[r % 3];
    for (let x = 0; x < w; x += 3) {
      const y = y0 + Math.sin(x * f + ph) * amp + Math.sin(x * f * 2.7 + ph) * amp * 0.3;
      const len = h * (0.12 + 0.1 * Math.sin(x * f * 1.3 + ph * 3) ** 2);
      const gr = g.createLinearGradient(0, y - len, 0, y);
      gr.addColorStop(0, hsl(hue + 40, 80, 60, 0)); gr.addColorStop(0.7, hsl(hue, 85, 55, 0.07)); gr.addColorStop(1, hsl(hue - 10, 90, 70, 0.16));
      g.fillStyle = gr; g.fillRect(x, y - len, 3, len);
    }
  }
  g.globalCompositeOperation = "source-over";
  // snowy hills
  for (let L = 0; L < 3; L++) { const pts = ridge(rng, w, h * (0.68 + L * 0.08), h * 0.06, 0.5); fillRidge(g, pts, h, hsl(210, 30, 70 - L * 12)); }
  for (let k = 0; k < 40; k++) { const x = rng() * w, y = h * rng.range(0.72, 1); pine(g, x, y, h * rng.range(0.06, 0.16) * (0.5 + (y / h - 0.7) * 2), hsl(200, 40, 8 + rng.range(0, 8))); }
  // cabin
  const cx = w * rng.range(0.2, 0.8), cy = h * 0.86, cs = h * 0.07;
  g.fillStyle = "#3b2418"; g.fillRect(cx - cs, cy - cs, cs * 2, cs);
  g.fillStyle = "#e9f1f7"; g.beginPath(); g.moveTo(cx - cs * 1.25, cy - cs); g.lineTo(cx, cy - cs * 1.9); g.lineTo(cx + cs * 1.25, cy - cs); g.closePath(); g.fill();
  glow(g, cx - cs * 0.4, cy - cs * 0.5, cs * 2, "rgba(255,190,90,A)", 0.4);
  g.fillStyle = "#ffcf73"; g.fillRect(cx - cs * 0.6, cy - cs * 0.7, cs * 0.4, cs * 0.35); g.fillRect(cx + cs * 0.2, cy - cs * 0.7, cs * 0.4, cs * 0.35);
}

function balloons(g, w, h, rng) {
  sky(g, w, h, [[0, "#7cc8f2"], [0.7, "#d8f0ff"], [1, "#fff1d9"]]);
  for (let k = 0; k < 8; k++) cloud(g, rng() * w, rng() * h * 0.6, w * rng.range(0.05, 0.11), "rgba(255,255,255,.8)");
  // patchwork fields
  const horizon = h * 0.72;
  for (let L = 0; L < 3; L++) { const pts = ridge(rng, w, horizon + L * h * 0.06, h * 0.05, 0.5); fillRidge(g, pts, h, hsl(90 + L * 15, 40, 55 - L * 8)); }
  for (let k = 0; k < 26; k++) {
    const x = rng() * w, y = horizon + h * 0.08 + rng() * (h - horizon), fw = rng.range(w * 0.06, w * 0.16), fh = fw * 0.22;
    g.fillStyle = hsl(rng.pick([45, 90, 110, 30, 300]), 50, rng.range(50, 68), 0.7);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + fw, y - fh * 0.3); g.lineTo(x + fw * 0.9, y + fh); g.lineTo(x - fw * 0.1, y + fh * 1.2); g.closePath(); g.fill();
  }
  const list = [];
  for (let k = 0; k < 9; k++) list.push({ x: rng() * w, y: rng.range(0.1, 0.7) * h, s: Math.min(w, h) * rng.range(0.04, 0.12) });
  list.sort((a, b) => a.s - b.s);
  for (const b of list) {
    const stripes = 6 + rng.int(4), c1 = rng.range(0, 360), c2 = c1 + rng.range(60, 180);
    g.save(); g.translate(b.x, b.y);
    g.beginPath(); g.moveTo(0, b.s * 1.25);
    g.bezierCurveTo(-b.s * 1.1, b.s * 0.5, -b.s * 1.05, -b.s, 0, -b.s); g.bezierCurveTo(b.s * 1.05, -b.s, b.s * 1.1, b.s * 0.5, 0, b.s * 1.25); g.closePath();
    g.save(); g.clip();
    for (let k = 0; k < stripes; k++) { g.fillStyle = hsl(k % 2 ? c1 : c2, 80, 58); g.fillRect(-b.s * 1.2 + k * b.s * 2.4 / stripes, -b.s * 1.2, b.s * 2.4 / stripes + 1, b.s * 2.6); }
    const sh = g.createLinearGradient(-b.s, 0, b.s, 0); sh.addColorStop(0, "rgba(255,255,255,.35)"); sh.addColorStop(0.5, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(0,0,0,.3)");
    g.fillStyle = sh; g.fillRect(-b.s * 1.2, -b.s * 1.2, b.s * 2.4, b.s * 2.6);
    g.restore();
    g.strokeStyle = "rgba(60,40,30,.7)"; g.lineWidth = Math.max(1, b.s * 0.03);
    g.beginPath(); g.moveTo(-b.s * 0.25, b.s * 1.15); g.lineTo(-b.s * 0.18, b.s * 1.5); g.moveTo(b.s * 0.25, b.s * 1.15); g.lineTo(b.s * 0.18, b.s * 1.5); g.stroke();
    g.fillStyle = "#7a4b2a"; g.fillRect(-b.s * 0.2, b.s * 1.5, b.s * 0.4, b.s * 0.3);
    g.restore();
  }
}

function mandala(g, w, h, rng) {
  const base = rng.range(0, 360);
  const bg = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7);
  bg.addColorStop(0, hsl(base + 200, 50, 22)); bg.addColorStop(1, hsl(base + 240, 55, 8));
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  // corner fans
  for (const [cx, cy] of [[0, 0], [w, 0], [0, h], [w, h]]) for (let k = 6; k > 0; k--) { g.fillStyle = hsl(base + k * 22, 70, 30 + k * 6, 0.9); g.beginPath(); g.arc(cx, cy, Math.min(w, h) * 0.05 * k, 0, TAU); g.fill(); }
  const R = Math.min(w, h) * 0.48, rings = 7;
  g.save(); g.translate(w / 2, h / 2);
  for (let i = rings; i >= 1; i--) {
    const r = R * i / rings, n = 6 + 2 * (rng.int(4) + (i > 3 ? 2 : 0)), hue = base + i * rng.range(18, 40);
    const shape = rng.int(3);
    for (let k = 0; k < n; k++) {
      g.save(); g.rotate(k / n * TAU + (i % 2 ? Math.PI / n : 0));
      g.fillStyle = hsl(hue, 75, 45 + (k % 2) * 12);
      g.beginPath();
      if (shape === 0) { g.moveTo(0, 0); g.quadraticCurveTo(r * 0.35, -r * 0.6, 0, -r); g.quadraticCurveTo(-r * 0.35, -r * 0.6, 0, 0); }
      else if (shape === 1) { g.ellipse(0, -r * 0.75, r * 0.14, r * 0.25, 0, 0, TAU); }
      else { g.moveTo(-r * 0.12, -r * 0.5); g.lineTo(0, -r); g.lineTo(r * 0.12, -r * 0.5); g.lineTo(0, -r * 0.35); g.closePath(); }
      g.fill();
      g.fillStyle = hsl(hue + 180, 85, 80, 0.85); g.beginPath(); g.arc(0, -r * 0.88, r * 0.035 + 2, 0, TAU); g.fill();
      g.restore();
    }
    g.strokeStyle = hsl(hue + 40, 70, 75, 0.5); g.lineWidth = 2; g.beginPath(); g.arc(0, 0, r * 0.5, 0, TAU); g.stroke();
  }
  g.fillStyle = hsl(base + 40, 90, 70); g.beginPath(); g.arc(0, 0, R * 0.07, 0, TAU); g.fill();
  g.restore();
}
