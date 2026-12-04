// Bloom — slide the garden; equal plants merge and grow. Stones crack beside merges.
import { N, STONE_EVERY, slide, canMove, spawn, spawnStone, maxStage, isTile, isStone } from "../logic/bloom.js";
import { rr, text, circle, TAU, particles, ease, shade } from "../lib/draw.js";
import { mem } from "../lib/data.js";

const PAD = 16, GAP = 12, CELL = 98, TOP = 16;
const BOARD = N * CELL + (N + 1) * GAP;
const NAMES = ["", "Seed", "Sprout", "Seedling", "Bud", "Daisy", "Cupflower", "Sunburst", "Berry bush", "Blossom tree", "Giant bloom", "Moon lotus", "Star lily", "Rainbow rose"];
const TILE = ["#000", "#efe3c8", "#dcefc4", "#c6e6a8", "#a9da8c", "#ffd9e4", "#ffc3a8", "#ffe18a", "#b9e3b0", "#ffc6dc", "#e8c6ff", "#c9d8ff", "#fff2a8", "#ffffff"];
const tileColor = (v) => TILE[Math.min(v, TILE.length - 1)];

export default {
  size: [BOARD + PAD * 2, BOARD + TOP + 78],
  touch: "none",
  swipe: true,
  create(ctx, saved) {
    let uid = 1;
    const nextId = () => uid++;
    const rng = ctx.rng;
    let grid, score, moves, undos, history, anim = null, pops = new Map(), cracks = new Map(), over = false, cursorFlash = 0;
    const fx = particles(ctx.lowFx ? 60 : 300);
    const best = () => mem.stats.bloom?.best ?? 0;
    if (saved) {
      grid = saved.grid; score = saved.score; moves = saved.moves; undos = saved.undos; history = [];
      uid = saved.uid || 1000;
    } else {
      grid = Array(N * N).fill(null); score = 0; moves = 0; undos = 3; history = [];
      spawn(grid, rng, nextId()); spawn(grid, rng, nextId());
    }
    const cellXY = (p) => [PAD + GAP + (p % N) * (CELL + GAP), TOP + GAP + ((p / N) | 0) * (CELL + GAP)];
    const hud = () => ctx.hud({ Score: score, Best: Math.max(best(), score), Stage: maxStage(grid) });
    hud();

    function move(dir) {
      if (anim || over) return;
      const r = slide(grid, dir, nextId);
      if (!r.moved) { ctx.sfx("tick"); return; }
      history.push({ grid: grid.map((c) => c && { ...c }), score, moves });
      if (history.length > 3) history.shift();
      const old = grid;
      grid = r.grid; score += r.gained; moves++;
      anim = { t: 0, dur: 0.11, moves: r.moves, old };
      for (const m of r.merges) pops.set(m.id, 0);
      for (const p of r.cracked) cracks.set(p, 0);
      for (const p of r.removed) { const [x, y] = cellXY(p); fx.burst(x + CELL / 2, y + CELL / 2, { n: ctx.lowFx ? 6 : 18, color: ["#8b8f86", "#c4c7bd"], speed: 160, life: 0.6, size: 6, gravity: 300 }); }
      const top = r.merges.reduce((a, m) => Math.max(a, m.v), 0);
      if (top) { ctx.sfx(r.merges.length > 1 ? "combo" : "match", { pitch: 0.8 + top * 0.06 }); ctx.haptic("tap"); }
      else ctx.sfx("move");
      if (r.removed.length) ctx.sfx("break");
      if (top >= 9) ctx.badge("tree");
      anim.after = () => {
        for (const m of r.merges) { const [x, y] = cellXY(m.pos); fx.burst(x + CELL / 2, y + CELL / 2, { n: ctx.lowFx ? 4 : 10 + m.v, color: ["#ffffff", "#ffd1e3", "#c8f2a8"], speed: 120, life: 0.5 }); }
        const sp = spawn(grid, rng, nextId());
        if (sp >= 0) pops.set(grid[sp].id, -0.05);
        if (moves % STONE_EVERY === 0) { const s = spawnStone(grid, rng); if (s >= 0) { cracks.set(s, -1); ctx.sfx("thud"); } }
        hud(); ctx.save();
        if (!canMove(grid)) { over = true; ctx.later(() => ctx.end({ score, detail: `Grew a ${NAMES[Math.min(maxStage(grid), NAMES.length - 1)]} (stage ${maxStage(grid)}) in ${moves} moves` }), 900); }
      };
      hud();
    }
    function undo() {
      if (anim || over || !history.length || undos <= 0) { ctx.sfx("error"); return; }
      const h = history.pop();
      grid = h.grid; score = h.score; moves = h.moves; undos--;
      ctx.sfx("flip"); hud(); ctx.save(); ctx.toast(`Undo (${undos} left)`);
    }
    const undoBox = () => [PAD, TOP + BOARD + 18, 128, 44];

    return {
      get animating() { return !!anim || pops.size > 0 || cracks.size > 0 || fx.list.length > 0; },
      update(dt) {
        fx.update(dt);
        cursorFlash += dt;
        if (anim) { anim.t += dt; if (anim.t >= anim.dur) { const a = anim; anim = null; a.after(); } }
        for (const [k, v] of pops) { const n = v + dt * 4.5; if (n >= 1) pops.delete(k); else pops.set(k, n); }
        for (const [k, v] of cracks) { const n = v + dt * 3; if (n >= 1) cracks.delete(k); else cracks.set(k, n); }
      },
      button(b, p, repeat) {
        if (repeat) return;
        if (["up", "down", "left", "right"].includes(b)) move(b);
        else if (b === "b" || b === "c") undo();
      },
      key(e) {
        if (e.key === "u" || e.key === "U" || (e.key === "z" && (e.ctrlKey || e.metaKey))) { undo(); return true; }
        return false;
      },
      pointer(type, x, y) {
        const [bx, by, bw, bh] = undoBox();
        if (type === "up" && x >= bx && x <= bx + bw && y >= by && y <= by + bh) undo();
      },
      serialize: () => ({ grid, score, moves, undos, uid }),
      draw(g) {
        const W = ctx.W, H = ctx.H, t = performance.now() / 1000;
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, "#eef7e6"); bg.addColorStop(1, "#cfe8bf");
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        g.fillStyle = "#7a5a3a"; rr(g, PAD, TOP, BOARD, BOARD, 22).fill();
        g.fillStyle = "#6a4c30"; rr(g, PAD + 4, TOP + 6, BOARD - 8, BOARD - 8, 20).fill();
        for (let p = 0; p < N * N; p++) { const [x, y] = cellXY(p); g.fillStyle = "rgba(255,255,255,.08)"; rr(g, x, y, CELL, CELL, 16).fill(); g.fillStyle = "rgba(0,0,0,.12)"; rr(g, x + 3, y + CELL - 10, CELL - 6, 8, 4).fill(); }
        // stones
        for (let p = 0; p < N * N; p++) if (isStone(grid[p])) drawStone(g, ...cellXY(p), grid[p].stone, cracks.get(p));
        // tiles
        if (anim) {
          const k = ease.out(Math.min(1, anim.t / anim.dur));
          for (const m of anim.moves) {
            const c = anim.old[m.from];
            const [x0, y0] = cellXY(m.from), [x1, y1] = cellXY(m.to);
            drawTile(g, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, c.v, 1, t);
          }
        } else {
          for (let p = 0; p < N * N; p++) {
            const c = grid[p];
            if (!isTile(c)) continue;
            const pp = pops.get(c.id);
            const s = pp == null ? 1 : pp < 0 ? 0 : pp < 0.5 ? 0.6 + pp * 1.1 : 1.15 - (pp - 0.5) * 0.3;
            const [x, y] = cellXY(p);
            drawTile(g, x, y, c.v, s, t);
          }
        }
        fx.draw(g);
        // footer
        const [bx, by, bw, bh] = undoBox();
        g.fillStyle = undos > 0 && history.length ? "#5aa845" : "#a9b8a0"; rr(g, bx, by, bw, bh, 22).fill();
        text(g, `↶ Undo ×${undos}`, bx + bw / 2, by + bh / 2 + 1, { size: 17, color: "#fff" });
        const left = STONE_EVERY - (moves % STONE_EVERY);
        drawStone(g, W - PAD - 170, by + 4, 0, null, 36);
        text(g, `Stone in ${left} move${left === 1 ? "" : "s"}`, W - PAD - 126, by + bh / 2, { size: 16, color: "#4c5a44", align: "left", weight: 600 });
      },
    };

    function drawStone(g, x, y, cracksN, k, size = CELL) {
      const s = size / CELL;
      const appear = k != null && k < 0 ? 0 : k != null && k < 0.4 && cracksN === 0 ? Math.min(1, (k + 1)) : 1;
      g.save(); g.translate(x + size / 2, y + size / 2); g.scale(s * appear, s * appear);
      const wob = k != null && k >= 0 ? Math.sin(k * 30) * 3 * (1 - k) : 0;
      g.translate(wob, 0);
      g.fillStyle = "#5f655c"; g.beginPath(); g.ellipse(0, 8, 40, 32, 0, 0, TAU); g.fill();
      g.fillStyle = "#858b80"; g.beginPath(); g.ellipse(-3, 2, 38, 30, 0, 0, TAU); g.fill();
      g.fillStyle = "rgba(255,255,255,.25)"; g.beginPath(); g.ellipse(-14, -10, 14, 7, -0.4, 0, TAU); g.fill();
      if (cracksN >= 1) { g.strokeStyle = "#2f332d"; g.lineWidth = 3; g.beginPath(); g.moveTo(-6, -24); g.lineTo(2, -6); g.lineTo(-8, 6); g.lineTo(4, 22); g.moveTo(2, -6); g.lineTo(18, 0); g.stroke(); }
      g.restore();
    }
    function drawTile(g, x, y, v, s, t) {
      if (s <= 0) return;
      g.save();
      g.translate(x + CELL / 2, y + CELL / 2); g.scale(s, s);
      const col = tileColor(v);
      g.fillStyle = shade(col, -0.18); rr(g, -CELL / 2, -CELL / 2 + 4, CELL, CELL, 16).fill();
      const gr = g.createLinearGradient(0, -CELL / 2, 0, CELL / 2);
      gr.addColorStop(0, shade(col, 0.25)); gr.addColorStop(1, col);
      g.fillStyle = gr; rr(g, -CELL / 2, -CELL / 2, CELL, CELL - 4, 16).fill();
      if (v >= 10) { g.strokeStyle = `hsla(${(t * 60) % 360},80%,60%,.8)`; g.lineWidth = 3; rr(g, -CELL / 2 + 2, -CELL / 2 + 2, CELL - 4, CELL - 8, 14).stroke(); }
      plant(g, v, t);
      text(g, String(v), -CELL / 2 + 13, -CELL / 2 + 14, { size: 13, color: "rgba(60,50,30,.6)", weight: 800 });
      g.restore();
    }
  },
};

// Original plant art for each stage, drawn around (0, 0) in a ~90 px box.
function plant(g, v, t) {
  const stem = (h, c = "#4e9a33") => { g.strokeStyle = c; g.lineWidth = 4; g.lineCap = "round"; g.beginPath(); g.moveTo(0, 30); g.quadraticCurveTo(3, 30 - h / 2, 0, 30 - h); g.stroke(); };
  const leaf = (x, y, a, l = 14, c = "#6cc04a") => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.ellipse(l / 2, 0, l / 2, l / 4.5, 0, 0, TAU); g.fill(); g.restore(); };
  const soil = () => { g.fillStyle = "#8a5d3b"; g.beginPath(); g.ellipse(0, 32, 26, 7, 0, 0, TAU); g.fill(); };
  const petals = (n, r, pr, c, y = 0, rot = 0) => { g.fillStyle = c; for (let i = 0; i < n; i++) { const a = rot + (i / n) * TAU; g.beginPath(); g.ellipse(Math.cos(a) * r, y + Math.sin(a) * r, pr, pr * 0.55, a, 0, TAU); g.fill(); } };
  const sway = Math.sin(t * 1.6 + v) * 0.04;
  g.rotate(sway);
  switch (Math.min(v, 13)) {
    case 1: soil(); g.fillStyle = "#7b4f2a"; g.beginPath(); g.ellipse(0, 18, 11, 8, 0.3, 0, TAU); g.fill(); g.fillStyle = "#a8774a"; g.beginPath(); g.ellipse(-3, 15, 4, 2.5, 0.3, 0, TAU); g.fill(); break;
    case 2: soil(); stem(16); leaf(0, 14, -2.6, 16); leaf(0, 14, -0.5, 16); break;
    case 3: soil(); stem(32); leaf(0, 16, -2.7, 18); leaf(0, 12, -0.4, 18); leaf(0, 2, -2.3, 14, "#7ed35a"); leaf(0, 0, -0.8, 14, "#7ed35a"); break;
    case 4: soil(); stem(40); leaf(0, 18, -2.7, 18); leaf(0, 14, -0.4, 18); g.fillStyle = "#e66a96"; g.beginPath(); g.ellipse(0, -14, 8, 12, 0, 0, TAU); g.fill(); leaf(0, -6, -2.0, 10, "#4e9a33"); leaf(0, -6, -1.1, 10, "#4e9a33"); break;
    case 5: soil(); stem(40); leaf(0, 16, -2.7, 18); leaf(0, 12, -0.4, 18); petals(7, 10, 9, "#ffffff", -14); circle(g, 0, -14, 6, "#ffcf33"); break;
    case 6: soil(); stem(38); leaf(0, 14, -2.6, 20); g.fillStyle = "#ff7a59"; g.beginPath(); g.moveTo(-16, -22); g.quadraticCurveTo(-18, 2, 0, 2); g.quadraticCurveTo(18, 2, 16, -22); g.lineTo(8, -12); g.lineTo(0, -26); g.lineTo(-8, -12); g.closePath(); g.fill(); break;
    case 7: stem(44, "#3f8a2a"); leaf(0, 18, -2.7, 20); leaf(0, 12, -0.4, 20); petals(14, 15, 9, "#ffc21a", -12); petals(14, 10, 6, "#ffdb5c", -12, 0.2); circle(g, 0, -12, 9, "#7a4a1d"); break;
    case 8: g.fillStyle = "#3f8a2a"; [[-14, 8, 16], [14, 8, 16], [0, -4, 20], [-6, 14, 14], [8, 16, 14]].forEach(([x, y, r]) => circle(g, x, y, r, "#4e9a33")); [[-14, 4], [10, 0], [2, -12], [-4, 12], [16, 12], [-18, -4]].forEach(([x, y]) => circle(g, x, y, 4, "#d6336c")); break;
    case 9: g.fillStyle = "#6b4426"; g.fillRect(-4, 0, 8, 32); [[-16, -6, 16], [16, -6, 16], [0, -18, 20], [-6, 4, 14], [8, 4, 14]].forEach(([x, y, r]) => circle(g, x, y, r, "#ffb3cf")); [[-10, -14], [12, -16], [0, -4], [-18, 0], [18, 2]].forEach(([x, y]) => circle(g, x, y, 3, "#fff")); break;
    case 10: petals(10, 20, 14, "#c86bfa", 0, t * 0.2); petals(10, 12, 10, "#e6a8ff", 0, 0.3 - t * 0.2); circle(g, 0, 0, 9, "#ffe066"); break;
    case 11: petals(8, 18, 16, "#8fb3ff", 6); petals(8, 10, 11, "#c9d8ff", 2, 0.4); g.fillStyle = "#fff8d6"; g.beginPath(); g.arc(0, -18, 9, 0.5, TAU - 0.5); g.fill(); break;
    case 12: petals(6, 18, 15, "#ffe066", 0, t * 0.3); petals(6, 18, 9, "#fff6c2", 0, 0.52 + t * 0.3); circle(g, 0, 0, 7, "#ff9f1a"); break;
    default: for (let i = 0; i < 12; i++) { g.fillStyle = `hsl(${(i * 30 + t * 40) % 360},85%,62%)`; const a = (i / 12) * TAU; g.beginPath(); g.ellipse(Math.cos(a) * 18, Math.sin(a) * 18, 14, 8, a, 0, TAU); g.fill(); } circle(g, 0, 0, 10, "#fff"); text(g, "★", 0, 1, { size: 14, color: "#f2b705" });
  }
}
