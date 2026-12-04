// Tile Temple — match pairs of free tiles until the temple is cleared.
import { LAYOUTS, layoutPos, newDeal, deal, isFree, freeList, findPair } from "../logic/temple.js";
import { rr, text, circle, TAU, particles, shade } from "../lib/draw.js";

const UX = 23, UY = 30, DX = 5, DY = 6, M = 28;
const TW = UX * 2 - 2, TH = UY * 2 - 2;
const STD_SUITS = [{ name: "moon", color: "#2f5fd0" }, { name: "leaf", color: "#2e9a4a" }, { name: "wave", color: "#0f8a96" }];
let SUITS = STD_SUITS; // set per game from ctx.pal (each suit already has its own pip shape)
const GLYPHS = ["sun", "star", "mountain", "flame", "lantern", "bell", "fan", "kite"];
const PIPS = { 1: [[0.5, 0.5]], 2: [[0.5, 0.28], [0.5, 0.72]], 3: [[0.5, 0.2], [0.5, 0.5], [0.5, 0.8]], 4: [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]], 5: [[0.3, 0.25], [0.7, 0.25], [0.5, 0.5], [0.3, 0.75], [0.7, 0.75]], 6: [[0.3, 0.22], [0.7, 0.22], [0.3, 0.5], [0.7, 0.5], [0.3, 0.78], [0.7, 0.78]], 7: [[0.3, 0.18], [0.7, 0.18], [0.5, 0.38], [0.3, 0.58], [0.7, 0.58], [0.3, 0.82], [0.7, 0.82]], 8: [[0.3, 0.17], [0.7, 0.17], [0.3, 0.39], [0.7, 0.39], [0.3, 0.61], [0.7, 0.61], [0.3, 0.83], [0.7, 0.83]], 9: [[0.22, 0.2], [0.5, 0.2], [0.78, 0.2], [0.22, 0.5], [0.5, 0.5], [0.78, 0.5], [0.22, 0.8], [0.5, 0.8], [0.78, 0.8]] };

function bounds(pos) {
  let maxX = 0, maxY = 0, minX = 0, minY = 0, maxZ = 0;
  for (const p of pos) { maxX = Math.max(maxX, p.x); minX = Math.min(minX, p.x); maxY = Math.max(maxY, p.y); minY = Math.min(minY, p.y); maxZ = Math.max(maxZ, p.z); }
  return { minX, maxX, minY, maxY, maxZ };
}

export default {
  size: (aspect, ctx) => {
    const b = bounds(layoutPos(ctx.diff, aspect < 0.85));
    return [(b.maxX - b.minX + 2) * UX + b.maxZ * DX + M * 2, (b.maxY - b.minY + 2) * UY + b.maxZ * DY + M * 2 + 40];
  },
  touch: "none",
  create(ctx, saved) {
    // Colour-blind palettes: suit colours from pal.series (darkened in high contrast so they read on the ivory tiles).
    const pal = ctx.pal;
    SUITS = pal.id === "standard" ? STD_SUITS : STD_SUITS.map((s, i) => ({ name: s.name, color: pal.id === "contrast" ? shade(pal.series[[2, 3, 1][i]], -0.5) : pal.series[[4, 2, 5][i]] }));
    const portrait = ctx.H > ctx.W;
    const L = LAYOUTS[ctx.diff], pos = layoutPos(ctx.diff, portrait), B = bounds(pos);
    let tiles; // Map posIndex -> kind
    if (saved) {
      tiles = new Map(saved.tiles);
      if (!!saved.portrait !== portrait) { const ids = [...tiles.keys()]; const r = deal(pos, ids, ids.map((i) => tiles.get(i)), ctx.rng); if (r) tiles = r.kindAt; } // turned the device: re-deal so it stays solvable
    } else tiles = newDeal(ctx.diff, ctx.rng, pos).kindAt;
    const total = pos.length;
    let sel = -1, hint = null, cursor = -1, fading = [], done = false, shuffles = saved?.shuffles || 0, msg = null;
    const fx = particles(ctx.lowFx ? 60 : 300);
    const ox = M - B.minX * UX, oy = M + B.maxZ * DY + 34 - B.minY * UY;
    const face = (i) => { const p = pos[i]; return [ox + p.x * UX + p.z * DX, oy + p.y * UY - p.z * DY]; };
    const present = () => [...tiles.keys()];
    const free = (i) => isFree(pos, i, present());
    const order = () => present().sort((a, b) => pos[a].z - pos[b].z || pos[a].y - pos[b].y || pos[b].x - pos[a].x);
    const hud = () => ctx.hud({ Tiles: `${tiles.size}/${total}`, Pairs: countPairs() });
    function countPairs() {
      const byKind = {};
      for (const i of freeList(pos, present())) byKind[tiles.get(i)] = (byKind[tiles.get(i)] || 0) + 1;
      return Object.values(byKind).reduce((a, n) => a + Math.floor(n / 2), 0);
    }
    hud();

    function pick(i) {
      if (done || i < 0 || !tiles.has(i)) return;
      if (!free(i)) { ctx.sfx("error"); return; }
      hint = null;
      if (sel === i) { sel = -1; ctx.sfx("click"); return; }
      if (sel >= 0 && tiles.get(sel) === tiles.get(i)) {
        const a = sel, b = i, k = tiles.get(i);
        for (const j of [a, b]) { const [x, y] = face(j); fading.push({ i: j, k, x, y, t: 0 }); fx.burst(x + TW / 2, y + TH / 2, { n: ctx.lowFx ? 5 : 14, color: ["#ffd84a", "#ffffff", "#7be0b0"], speed: 160, life: 0.6 }); tiles.delete(j); }
        sel = -1; ctx.sfx("match"); ctx.haptic("tap");
        if (cursor === a || cursor === b) cursor = nearestFree(cursor);
        hud(); ctx.save();
        if (!tiles.size) { done = true; ctx.later(() => ctx.end({ won: true, detail: `${L.name} cleared${shuffles ? ` with ${shuffles} shuffle${shuffles > 1 ? "s" : ""}` : " without shuffling"}` }), 900); return; }
        if (!findPair(pos, tiles)) { msg = { s: "No more pairs: shuffling (+15 s)", t: 2 }; ctx.later(() => reshuffle(15), 900); }
      } else { sel = i; ctx.sfx("select"); }
    }
    function reshuffle(penalty = 30) {
      if (done || !tiles.size) return;
      const ids = present();
      const r = deal(pos, ids, ids.map((i) => tiles.get(i)), ctx.rng);
      if (!r) return;
      tiles = r.kindAt; sel = -1; hint = null; shuffles++;
      ctx.time += penalty; ctx.sfx("deal");
      if (penalty === 30) msg = { s: "Shuffled (+30 s)", t: 1.5 };
      hud(); ctx.save();
    }
    function showHint() {
      const p = findPair(pos, tiles);
      if (p) { if (!hint) { ctx.time += 10; msg = { s: "Hint (+10 s)", t: 1.2 }; ctx.sfx("power"); } hint = { p, t: 3 }; }
    }
    function nearestFree(from) {
      const f = freeList(pos, present());
      if (!f.length) return -1;
      if (from < 0 || !pos[from]) return f[0];
      const [fx0, fy0] = face(from);
      return f.sort((a, b) => { const [ax, ay] = face(a), [bx, by] = face(b); return Math.hypot(ax - fx0, ay - fy0) - Math.hypot(bx - fx0, by - fy0); })[0];
    }
    function moveCursor(dir) {
      const f = freeList(pos, present());
      if (!f.length) return;
      if (cursor < 0 || !tiles.has(cursor)) { cursor = f[0]; return; }
      const [cx, cy] = face(cursor);
      let best = -1, bs = Infinity;
      for (const i of f) {
        if (i === cursor) continue;
        const [x, y] = face(i), dx = x - cx, dy = y - cy;
        const main = dir === "left" ? -dx : dir === "right" ? dx : dir === "up" ? -dy : dy;
        const cross = dir === "left" || dir === "right" ? Math.abs(dy) : Math.abs(dx);
        if (main <= 4) continue;
        const s = main + cross * 2;
        if (s < bs) { bs = s; best = i; }
      }
      if (best >= 0) { cursor = best; ctx.sfx("tick"); }
    }
    function tileAt(x, y) {
      const o = order();
      for (let k = o.length - 1; k >= 0; k--) { const [fx0, fy0] = face(o[k]); if (x >= fx0 && x <= fx0 + TW && y >= fy0 && y <= fy0 + TH) return o[k]; }
      return -1;
    }

    return {
      get animating() { return fading.length > 0 || !!hint || !!msg || fx.list.length > 0 || cursor >= 0 || sel >= 0; },
      update(dt) {
        fx.update(dt);
        fading.forEach((f) => { f.t += dt; }); fading = fading.filter((f) => f.t < 0.35);
        if (hint) { hint.t -= dt; if (hint.t <= 0) hint = null; }
        if (msg) { msg.t -= dt; if (msg.t <= 0) msg = null; }
      },
      button(b, p, repeat) {
        if (["up", "down", "left", "right"].includes(b)) moveCursor(b);
        else if (b === "a" && !repeat) { if (cursor < 0 || !tiles.has(cursor)) cursor = nearestFree(-1); else pick(cursor); }
        else if (b === "b" && !repeat) sel = -1;
        else if (b === "c" && !repeat) showHint();
      },
      key(e) {
        if (e.key === "h" || e.key === "H") { showHint(); return true; }
        if (e.key === "s" || e.key === "S") { reshuffle(30); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "up") return;
        const W = ctx.W;
        if (y >= 14 && y <= 48 && x >= W - M - 200 && x <= W - M - 108) return showHint();
        if (y >= 14 && y <= 48 && x >= W - M - 100 && x <= W - M) return reshuffle(30);
        const i = tileAt(x, y); cursor = -1; if (i >= 0) pick(i); else sel = -1;
      },
      serialize: () => ({ tiles: [...tiles.entries()], shuffles, portrait }),
      draw(g) {
        const W = ctx.W, H = ctx.H, t = performance.now() / 1000;
        const bg = g.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, Math.max(W, H) * 0.7);
        bg.addColorStop(0, "#1f5a45"); bg.addColorStop(1, "#0a2219");
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        g.strokeStyle = "rgba(255,255,255,.04)"; g.lineWidth = 1;
        for (let i = -H; i < W; i += 28) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + H, H); g.stroke(); }
        const pres = present();
        for (const i of order()) {
          const [x, y] = face(i), k = tiles.get(i);
          const isF = isFree(pos, i, pres);
          drawTile(g, x, y, k, { free: isF, sel: i === sel, hint: hint && hint.p.includes(i), cursor: i === cursor, t });
        }
        for (const f of fading) { g.globalAlpha = 1 - f.t / 0.35; drawTile(g, f.x, f.y - f.t * 40, f.k, { free: true, t }); g.globalAlpha = 1; }
        fx.draw(g);
        // buttons
        btn(g, W - M - 200, 14, 92, 34, "Hint (H)");
        btn(g, W - M - 100, 14, 100, 34, "Shuffle (S)");
        if (msg) text(g, msg.s, M, 31, { size: 17, color: "#ffe9a8", align: "left" });
      },
    };

    function btn(g, x, y, w, h, s) {
      g.fillStyle = "rgba(255,255,255,.12)"; rr(g, x, y, w, h, 17).fill();
      text(g, s, x + w / 2, y + h / 2 + 1, { size: 14, color: "#e6fff4", weight: 700 });
    }
    function drawTile(g, x, y, k, o) {
      g.fillStyle = "#7d6f4e"; rr(g, x - DX, y + DY, TW, TH, 6).fill();
      g.fillStyle = "#cbbd96"; rr(g, x - DX * 0.5, y + DY * 0.5, TW, TH, 6).fill();
      const gr = g.createLinearGradient(x, y, x + TW, y + TH);
      gr.addColorStop(0, o.sel ? "#fff3b0" : "#fffaf0"); gr.addColorStop(1, o.sel ? "#f5d76e" : "#efe5cc");
      g.fillStyle = gr; rr(g, x, y, TW, TH, 6).fill();
      g.strokeStyle = "rgba(120,100,60,.45)"; g.lineWidth = 1; rr(g, x + 0.5, y + 0.5, TW - 1, TH - 1, 6).stroke();
      symbol(g, x, y, k);
      if (!o.free) { g.fillStyle = "rgba(20,40,30,.32)"; rr(g, x, y, TW, TH, 6).fill(); }
      if (o.hint) { g.fillStyle = `rgba(80,230,150,${0.25 + Math.sin(o.t * 8) * 0.15})`; rr(g, x, y, TW, TH, 6).fill(); g.strokeStyle = `rgba(80,230,150,${0.6 + Math.sin(o.t * 8) * 0.4})`; g.lineWidth = 3; rr(g, x - 1, y - 1, TW + 2, TH + 2, 7).stroke(); }
      if (o.cursor) { g.strokeStyle = "#ff5a4f"; g.lineWidth = 3 + Math.sin(o.t * 6); rr(g, x - 2, y - 2, TW + 4, TH + 4, 8).stroke(); }
    }
  },
};

// Original tile faces: Moons, Leaves and Waves numbered 1–9, plus eight glyph tiles.
function symbol(g, x, y, k) {
  if (k < 27) {
    const suit = SUITS[Math.floor(k / 9)], n = (k % 9) + 1;
    const s = n > 6 ? 5 : n > 3 ? 6 : 7.5;
    for (const [px, py] of PIPS[n]) pip(g, suit.name, x + 4 + px * (TW - 8), y + 8 + py * (TH - 14), s, suit.color);
    text(g, String(n), x + 5, y + 7, { size: 10, color: shade(suit.color, -0.2), align: "left", weight: 800 });
    return;
  }
  const name = GLYPHS[k - 27], cx = x + TW / 2, cy = y + TH / 2;
  g.save(); g.translate(cx, cy);
  switch (name) {
    case "sun": circle(g, 0, 0, 8, "#f08c00"); g.strokeStyle = "#f08c00"; g.lineWidth = 2.2; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.beginPath(); g.moveTo(Math.cos(a) * 11, Math.sin(a) * 11); g.lineTo(Math.cos(a) * 15, Math.sin(a) * 15); g.stroke(); } break;
    case "star": g.fillStyle = "#d9a400"; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, r = i % 2 ? 6 : 14; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); break;
    case "mountain": g.fillStyle = "#6b7a8a"; g.beginPath(); g.moveTo(-16, 12); g.lineTo(-4, -10); g.lineTo(4, 2); g.lineTo(9, -4); g.lineTo(17, 12); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(-8, -3); g.lineTo(-4, -10); g.lineTo(0, -3); g.fill(); break;
    case "flame": g.fillStyle = "#e5484d"; g.beginPath(); g.moveTo(0, -15); g.bezierCurveTo(12, -2, 12, 13, 0, 14); g.bezierCurveTo(-12, 13, -12, -2, 0, -15); g.fill(); g.fillStyle = "#ffc83d"; g.beginPath(); g.moveTo(0, -3); g.bezierCurveTo(6, 4, 6, 12, 0, 12); g.bezierCurveTo(-6, 12, -6, 4, 0, -3); g.fill(); break;
    case "lantern": g.fillStyle = "#c2271d"; g.beginPath(); g.ellipse(0, 1, 10, 12, 0, 0, TAU); g.fill(); g.fillStyle = "#3a2a10"; g.fillRect(-5, -14, 10, 3); g.fillRect(-5, 12, 10, 3); g.strokeStyle = "#ffc83d"; g.lineWidth = 1.2; for (const dx of [-5, 0, 5]) { g.beginPath(); g.moveTo(dx, -10); g.lineTo(dx, 12); g.stroke(); } break;
    case "bell": g.fillStyle = "#b8860b"; g.beginPath(); g.moveTo(-11, 9); g.quadraticCurveTo(-9, -13, 0, -13); g.quadraticCurveTo(9, -13, 11, 9); g.closePath(); g.fill(); circle(g, 0, 12, 3, "#7a5800"); break;
    case "fan": for (let i = 0; i < 7; i++) { const a = -Math.PI * 0.9 + i * (Math.PI * 0.8 / 6); g.fillStyle = i % 2 ? "#7b4fd6" : "#a68bff"; g.beginPath(); g.moveTo(0, 10); g.arc(0, 10, 20, a, a + Math.PI * 0.8 / 6); g.fill(); } break;
    case "kite": g.fillStyle = "#1f9d6b"; g.beginPath(); g.moveTo(0, -15); g.lineTo(10, -2); g.lineTo(0, 10); g.lineTo(-10, -2); g.closePath(); g.fill(); g.strokeStyle = "#e5484d"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 10); g.quadraticCurveTo(5, 13, 0, 16); g.stroke(); break;
  }
  g.restore();
}
function pip(g, suit, x, y, s, color) {
  g.fillStyle = color;
  if (suit === "moon") { g.beginPath(); g.arc(x, y, s, 0.6, TAU - 0.6 + 0.0001); g.arc(x + s * 0.55, y, s * 0.75, TAU - 0.9, 0.9, true); g.fill(); }
  else if (suit === "leaf") { g.beginPath(); g.ellipse(x, y, s * 0.55, s * 1.05, 0.5, 0, TAU); g.fill(); g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x - s * 0.45, y + s * 0.8); g.lineTo(x + s * 0.45, y - s * 0.8); g.stroke(); }
  else { g.strokeStyle = color; g.lineWidth = s * 0.38; g.lineCap = "round"; g.beginPath(); g.moveTo(x - s, y); g.quadraticCurveTo(x - s / 2, y - s * 0.8, x, y); g.quadraticCurveTo(x + s / 2, y + s * 0.8, x + s, y); g.stroke(); }
}
