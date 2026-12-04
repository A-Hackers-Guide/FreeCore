// Tile Shuffle — sliding puzzle over a painted landscape. Always solvable (shuffled by legal moves).
import { rr, text, TAU } from "../lib/draw.js";

const SIZES = [3, 4, 5];

export default {
  size: (aspect) => (aspect > 1.2 ? [820, 640] : [600, Math.round(Math.min(900, Math.max(700, 600 / aspect)))]),
  touch: "none", // tap or swipe tiles; the canvas has its own Peek button
  swipe: true,
  create(ctx, saved) {
    const n = SIZES[ctx.diff] ?? 4;
    const wide = ctx.W > ctx.H;
    const BS = wide ? 560 : 560, BX = wide ? 40 : (ctx.W - BS) / 2, BY = wide ? (ctx.H - BS) / 2 : Math.max(70, (ctx.H - BS) / 2 + 20);
    const T = BS / n;
    let tiles, moves = 0, gap;
    const rng = ctx.rng;
    const scene = paintScene(BS, saved ? saved.sceneSeed : Math.floor(rng() * 1e9));
    const sceneSeed = scene.seed;
    if (saved) { tiles = saved.tiles; moves = saved.moves; }
    else {
      tiles = [...Array(n * n).keys()].map((k) => (k + 1) % (n * n)); // 1..n*n-1, 0 = gap last
      let g = n * n - 1, prev = -1;
      for (let k = 0; k < 60 * n * n || solved(); k++) {
        const opts = nb(g).filter((x) => x !== prev);
        const m = opts[Math.floor(rng() * opts.length)];
        tiles[g] = tiles[m]; tiles[m] = 0; prev = g; g = m;
      }
    }
    gap = tiles.indexOf(0);
    const disp = new Map(); tiles.forEach((v, i) => { if (v) disp.set(v, { x: i % n, y: Math.floor(i / n) }); });
    let peek = false, done = false, winT = 0, down = null;
    const peekBtn = { x: wide ? BX + BS + 30 : ctx.W - 160, y: wide ? BY + BS - 56 : BY - 62, w: 130, h: 48 };

    function nb(i) { const x = i % n, y = Math.floor(i / n), o = []; if (x > 0) o.push(i - 1); if (x < n - 1) o.push(i + 1); if (y > 0) o.push(i - n); if (y < n - 1) o.push(i + n); return o; }
    function solved() { for (let i = 0; i < n * n - 1; i++) if (tiles[i] !== i + 1) return false; return true; }
    const hud = () => ctx.hud({ Board: `${n}×${n}`, Moves: moves });
    // Slide the tile(s) between index `i` and the gap (same row or column).
    function slideFrom(i) {
      if (done || i === gap) return false;
      const gx = gap % n, gy = Math.floor(gap / n), x = i % n, y = Math.floor(i / n);
      if (gx !== x && gy !== y) { ctx.sfx("error"); return false; }
      const step = gx === x ? (y > gy ? n : -n) : (x > gx ? 1 : -1);
      let c = 0;
      while (gap !== i) { const nx = gap + step; tiles[gap] = tiles[nx]; tiles[nx] = 0; gap = nx; c++; }
      moves += c;
      ctx.sfx("place", { pitch: 0.9 + Math.random() * 0.2 }); ctx.haptic("tap");
      hud(); ctx.save();
      if (solved()) { done = true; ctx.sfx("combo"); ctx.later(() => ctx.end({ won: true, score: moves, title: "Picture restored!", detail: `${n}×${n} in ${moves} moves` }), 1300); }
      return true;
    }
    // Arrow: move the tile on the opposite side of the gap into it.
    function arrow(dir) {
      const gx = gap % n, gy = Math.floor(gap / n);
      const src = dir === "left" ? (gx < n - 1 ? gap + 1 : -1) : dir === "right" ? (gx > 0 ? gap - 1 : -1) : dir === "up" ? (gy < n - 1 ? gap + n : -1) : (gy > 0 ? gap - n : -1);
      if (src < 0) { ctx.sfx("error"); return; }
      slideFrom(src);
    }

    hud();
    return {
      get animating() { return true; },
      update(dt) {
        const k = Math.min(1, dt * 18);
        tiles.forEach((v, i) => { if (!v) return; const d = disp.get(v); d.x += (i % n - d.x) * k; d.y += (Math.floor(i / n) - d.y) * k; });
        if (done) winT += dt;
      },
      button(b, p, repeat, info) {
        if (["up", "down", "left", "right"].includes(b)) { if (repeat && !info) return; arrow(b); }
        else if (b === "b") peek = true;
      },
      release(b) { if (b === "b") peek = false; },
      key(e) { if ((e.key === "v" || e.key === "V") && !e.repeat) { peek = !peek; return true; } return false; },
      pointer(type, x, y) {
        const onPeek = x >= peekBtn.x && x <= peekBtn.x + peekBtn.w && y >= peekBtn.y && y <= peekBtn.y + peekBtn.h;
        if (type === "down") { if (onPeek) peek = true; else down = [x, y]; return; }
        if (type !== "up") return;
        if (peek) { peek = false; return; }
        // A tap (not a swipe: the runner turns swipes into arrows) slides the tapped tile.
        if (!down || Math.hypot(x - down[0], y - down[1]) > 24) { down = null; return; }
        down = null;
        const cx = Math.floor((x - BX) / T), cy = Math.floor((y - BY) / T);
        if (cx >= 0 && cy >= 0 && cx < n && cy < n) slideFrom(cy * n + cx);
      },
      serialize: () => ({ tiles: tiles.slice(), moves, sceneSeed }),
      draw(g) {
        g.fillStyle = "#2b1d12"; g.fillRect(0, 0, ctx.W, ctx.H);
        const wood = g.createLinearGradient(0, BY - 16, 0, BY + BS + 16);
        wood.addColorStop(0, "#8a5a32"); wood.addColorStop(1, "#5c391c");
        g.fillStyle = wood; rr(g, BX - 14, BY - 14, BS + 28, BS + 28, 18).fill();
        g.fillStyle = "#1c120a"; g.fillRect(BX, BY, BS, BS);
        if (peek || (done && winT > 0.3)) { g.globalAlpha = done ? Math.min(1, (winT - 0.3) * 3) : 1; g.drawImage(scene.canvas, BX, BY); g.globalAlpha = 1; }
        if (!peek) {
          const gapPad = done ? 0 : 3;
          for (const [v, d] of disp) {
            if (done && winT > 0.6) continue;
            const sx = ((v - 1) % n) * T, sy = Math.floor((v - 1) / n) * T;
            const px = BX + d.x * T, py = BY + d.y * T;
            g.save(); rr(g, px + gapPad, py + gapPad, T - gapPad * 2, T - gapPad * 2, 8); g.clip();
            g.drawImage(scene.canvas, sx, sy, T, T, px, py, T, T);
            g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(px, py, T, 4);
            g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(px, py + T - 5, T, 5);
            g.restore();
            const r = Math.max(13, T * 0.16);
            g.fillStyle = (v - 1) === tiles.indexOf(v) ? "rgba(40,120,60,.85)" : "rgba(30,20,10,.75)";
            g.beginPath(); g.arc(px + r + 6, py + r + 6, r, 0, TAU); g.fill();
            text(g, String(v), px + r + 6, py + r + 7, { size: r * 1.1, weight: 800, color: "#fff" });
          }
        }
        g.fillStyle = peek ? "#e5484d" : "rgba(255,255,255,.14)"; rr(g, peekBtn.x, peekBtn.y, peekBtn.w, peekBtn.h, 24).fill();
        text(g, "Hold to peek", peekBtn.x + peekBtn.w / 2, peekBtn.y + peekBtn.h / 2 + 1, { size: 15, color: "#fff" });
      },
    };
  },
};

// A seeded landscape painting (sky, sun, mountains, hills, trees, lake) used as the puzzle picture.
function paintScene(S, seed) {
  let s = seed >>> 0 || 7;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const c = document.createElement("canvas"); c.width = S; c.height = S;
  const g = c.getContext("2d");
  const hue = Math.floor(r() * 360), dusk = r() < 0.5;
  const sky = g.createLinearGradient(0, 0, 0, S * 0.65);
  sky.addColorStop(0, dusk ? `hsl(${hue} 55% 30%)` : `hsl(${(hue + 200) % 360} 70% 60%)`);
  sky.addColorStop(1, dusk ? `hsl(${(hue + 30) % 360} 85% 68%)` : `hsl(${(hue + 180) % 360} 70% 88%)`);
  g.fillStyle = sky; g.fillRect(0, 0, S, S);
  const sx = S * (0.2 + r() * 0.6), sy = S * (0.18 + r() * 0.2);
  const sun = g.createRadialGradient(sx, sy, 0, sx, sy, S * 0.22);
  sun.addColorStop(0, "rgba(255,250,220,1)"); sun.addColorStop(0.25, "rgba(255,230,160,.9)"); sun.addColorStop(1, "rgba(255,220,150,0)");
  g.fillStyle = sun; g.fillRect(0, 0, S, S);
  for (let k = 0; k < 4; k++) { g.fillStyle = "rgba(255,255,255,.55)"; const cx = r() * S, cy = S * (0.08 + r() * 0.3); for (let b = 0; b < 4; b++) { g.beginPath(); g.ellipse(cx + b * S * 0.04, cy + Math.sin(b) * 5, S * 0.05, S * 0.025, 0, 0, TAU); g.fill(); } }
  const layers = 4;
  for (let L = 0; L < layers; L++) {
    const base = S * (0.42 + L * 0.12), amp = S * (0.16 - L * 0.03), light = dusk ? 18 + L * 9 : 30 + L * 8;
    g.fillStyle = L === 0 ? `hsl(${(hue + 230) % 360} 25% ${light + 25}%)` : `hsl(${(hue + 90 + L * 12) % 360} ${35 + L * 8}% ${light}%)`;
    g.beginPath(); g.moveTo(0, S);
    const f1 = 1 + r() * 3, f2 = 4 + r() * 5, p1 = r() * 6, p2 = r() * 6;
    for (let x = 0; x <= S; x += 4) g.lineTo(x, base - amp * (0.6 * Math.sin((x / S) * f1 * Math.PI + p1) + 0.3 * Math.sin((x / S) * f2 * Math.PI + p2)) * (L === 0 ? 1.4 : 1));
    g.lineTo(S, S); g.closePath(); g.fill();
    if (L === 0) { g.fillStyle = "rgba(255,255,255,.7)"; }
    if (L >= 2) for (let t = 0; t < 7 + L * 3; t++) {
      const tx = r() * S, ty = base + S * 0.02 + r() * S * 0.08, th = S * (0.03 + L * 0.012);
      g.fillStyle = `hsl(${(hue + 120) % 360} 35% ${12 + L * 4}%)`;
      g.beginPath(); g.moveTo(tx, ty - th * 2); g.lineTo(tx + th * 0.7, ty); g.lineTo(tx - th * 0.7, ty); g.closePath(); g.fill();
    }
  }
  const lake = g.createLinearGradient(0, S * 0.84, 0, S);
  lake.addColorStop(0, `hsla(${(hue + 200) % 360},60%,${dusk ? 45 : 65}%,.85)`); lake.addColorStop(1, `hsla(${(hue + 210) % 360},60%,${dusk ? 25 : 40}%,.9)`);
  g.fillStyle = lake; g.beginPath(); g.ellipse(S * (0.3 + r() * 0.4), S * 0.95, S * 0.45, S * 0.1, 0, 0, TAU); g.fill();
  g.fillStyle = "rgba(255,255,255,.35)"; for (let k = 0; k < 6; k++) g.fillRect(S * (0.2 + r() * 0.6), S * (0.88 + r() * 0.1), S * 0.06, 2);
  return { canvas: c, seed };
}
