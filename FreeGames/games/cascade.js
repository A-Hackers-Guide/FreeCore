// Crate Cascade — falling-block puzzle with an original set of 3- and 5-box crates.
import { particles, shaker, text, rr, shade } from "../lib/draw.js";
import { mem } from "../lib/data.js";

const COLS = 11, ROWS = 20, S = 30, BX = 20, BY = 20, PX = BX + COLS * S + 22;
// Original crate set: two triples and six fives (no four-box pieces at all).
const PIECES = [
  { n: "bar", c: "#e9a04e", cells: [[0, 1], [1, 1], [2, 1]] },
  { n: "corner", c: "#d9734a", cells: [[0, 0], [0, 1], [1, 1]] },
  { n: "cross", c: "#b5893c", cells: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]] },
  { n: "cup", c: "#7fa35a", cells: [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]] },
  { n: "tee", c: "#5f8fbf", cells: [[0, 0], [1, 0], [2, 0], [1, 1], [1, 2]] },
  { n: "post", c: "#a874c4", cells: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]] },
  { n: "hook", c: "#c95f7d", cells: [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3]] },
  { n: "step", c: "#4fb3a8", cells: [[0, 0], [1, 0], [1, 1], [1, 2], [2, 2]] },
];
const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [0, 1]];
const LINE_PTS = [0, 100, 300, 600, 1000, 1500];

function rotate(cells) {
  const max = Math.max(...cells.flatMap(([x, y]) => [x, y]));
  return cells.map(([x, y]) => [max - y, x]);
}
function norm(cells) {
  const mx = Math.min(...cells.map((c) => c[0])), my = Math.min(...cells.map((c) => c[1]));
  return cells.map(([x, y]) => [x - mx, y - my]);
}

export default {
  size: [PX + 150, BY * 2 + ROWS * S],
  realtime: true,
  touch: "dpad+ab",
  labels: { a: "Drop", b: "Turn" },
  create(ctx) {
    const rng = ctx.rng;
    // Crate colours follow the colour-blind palette (standard keeps the original wood tones).
    const pc = (i) => ctx.pal.id === "standard" ? PIECES[i].c : ctx.pal.series[i];
    const speedMul = [1.5, 1, 0.65][ctx.diff];
    const fx = particles(ctx.lowFx ? 120 : 600), shake = shaker();
    let grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    let bag = [], next = [], cur = null, hold = null, canHold = true;
    let score = 0, rows = 0, level = 1, fall = 0, lockT = 0, lockResets = 0, clearing = null, dead = false, combo = 0;
    let das = { dir: null, t: 0 };
    const best = () => mem.stats.cascade?.best ?? 0;

    const fromBag = () => { if (!bag.length) bag = rng.shuffle(PIECES.map((_, i) => i)); return bag.pop(); };
    for (let i = 0; i < 3; i++) next.push(fromBag());
    const interval = () => Math.max(0.05, 0.85 * Math.pow(0.84, level - 1)) * speedMul;

    function spawn(idx) {
      const p = PIECES[idx];
      const cells = p.cells.map((c) => c.slice());
      const w = Math.max(...cells.map((c) => c[0])) + 1;
      cur = { idx, cells, x: Math.floor((COLS - w) / 2), y: -1, color: pc(idx) };
      if (!fits(cur.cells, cur.x, cur.y + 1)) { if (!fits(cur.cells, cur.x, cur.y)) return gameOver(); }
      fall = 0; lockT = 0; lockResets = 0;
    }
    function newPiece() { next.push(fromBag()); spawn(next.shift()); canHold = true; }
    function fits(cells, x, y) {
      for (const [cx, cy] of cells) {
        const gx = x + cx, gy = y + cy;
        if (gx < 0 || gx >= COLS || gy >= ROWS) return false;
        if (gy >= 0 && grid[gy][gx]) return false;
      }
      return true;
    }
    function move(dx) {
      if (!cur || clearing) return false;
      if (fits(cur.cells, cur.x + dx, cur.y)) { cur.x += dx; resetLock(); ctx.sfx("move"); return true; }
      return false;
    }
    function resetLock() { if (lockT > 0 && lockResets < 14) { lockT = 0; lockResets++; } }
    function turn() {
      if (!cur || clearing) return;
      const r = norm(rotate(cur.cells));
      for (const [kx, ky] of KICKS) if (fits(r, cur.x + kx, cur.y + ky)) { cur.cells = r; cur.x += kx; cur.y += ky; resetLock(); ctx.sfx("flip"); return; }
      ctx.sfx("click");
    }
    const ghostY = () => { let y = cur.y; while (fits(cur.cells, cur.x, y + 1)) y++; return y; };
    function hardDrop() {
      if (!cur || clearing) return;
      const y = ghostY();
      score += (y - cur.y) * 2;
      if (!ctx.lowFx) for (const [cx, cy] of cur.cells) fx.burst(BX + (cur.x + cx) * S + S / 2, BY + (y + cy) * S + S, { n: 2, color: "#fbe3bd", speed: 60, angle: -Math.PI / 2, spread: 1.2, life: 0.35 });
      cur.y = y; shake.add(4); lock();
    }
    function doHold() {
      if (!cur || !canHold || clearing) return;
      const i = cur.idx;
      if (hold == null) { hold = i; newPiece(); } else { const h = hold; hold = i; spawn(h); }
      canHold = false; ctx.sfx("whoosh");
    }
    function lock() {
      for (const [cx, cy] of cur.cells) {
        const gy = cur.y + cy;
        if (gy < 0) { cur = null; return gameOver(); }
        grid[gy][cur.x + cx] = cur.color;
      }
      ctx.sfx("thud"); ctx.haptic("tap");
      cur = null;
      const full = [];
      for (let y = 0; y < ROWS; y++) if (grid[y].every(Boolean)) full.push(y);
      if (full.length) {
        clearing = { rows: full, t: 0.28 };
        const n = full.length;
        combo++;
        score += (LINE_PTS[Math.min(n, 5)] + (combo > 1 ? 50 * (combo - 1) : 0)) * level;
        rows += n;
        if (n >= 4) { ctx.badge("quad"); shake.add(12); }
        if (rows >= 50) ctx.badge("r50");
        ctx.sfx(n >= 3 ? "combo" : "line", { pitch: 1 + n * 0.08 });
        for (const y of full) for (let x = 0; x < COLS; x++) fx.burst(BX + x * S + S / 2, BY + y * S + S / 2, { n: ctx.lowFx ? 1 : 5, color: [grid[y][x], "#fff3d9", "#8a5a2b"], speed: 220, gravity: 500, life: 0.8, size: 5 });
        const nl = 1 + Math.floor(rows / 10);
        if (nl > level) { level = nl; ctx.sfx("power"); }
      } else { combo = 0; newPiece(); }
      hud();
    }
    function finishClear() {
      for (const y of clearing.rows) { grid.splice(y, 1); grid.unshift(Array(COLS).fill(null)); }
      clearing = null; newPiece();
    }
    function gameOver() {
      if (dead) return;
      dead = true; cur = null; shake.add(14); ctx.sfx("explode");
      ctx.later(() => ctx.end({ score, detail: `${rows} rows · level ${level}` }), 900);
    }
    const hud = () => ctx.hud({ Score: score, Best: Math.max(best(), score), Level: level });

    newPiece(); hud();

    function crate(g, x, y, s, color, a = 1) {
      g.globalAlpha = a;
      const grd = g.createLinearGradient(x, y, x, y + s);
      grd.addColorStop(0, shade(color, 0.22)); grd.addColorStop(1, shade(color, -0.2));
      g.fillStyle = grd; rr(g, x + 1, y + 1, s - 2, s - 2, 3).fill();
      g.strokeStyle = shade(color, -0.45); g.lineWidth = 1.6;
      rr(g, x + 3, y + 3, s - 6, s - 6, 2).stroke();
      g.beginPath(); g.moveTo(x + 4, y + 4); g.lineTo(x + s - 4, y + s - 4); g.stroke();
      g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(x + 4, y + 4, s - 8, 2);
      g.globalAlpha = 1;
    }
    function mini(g, idx, cx, cy, s = 16) {
      const p = PIECES[idx];
      const w = Math.max(...p.cells.map((c) => c[0])) + 1, h = Math.max(...p.cells.map((c) => c[1])) + 1;
      for (const [x, y] of p.cells) crate(g, cx - (w * s) / 2 + x * s, cy - (h * s) / 2 + y * s, s, pc(idx));
    }

    return {
      debug: () => ({ grid, cur, dead }),
      update(dt) {
        fx.update(dt); shake.update(dt);
        if (dead) return;
        if (clearing) { clearing.t -= dt; if (clearing.t <= 0) finishClear(); return; }
        if (!cur) return;
        // DAS for left/right
        const dir = ctx.held("left") ? -1 : ctx.held("right") ? 1 : 0;
        if (dir && das.dir === dir) { das.t -= dt; while (das.t <= 0) { move(dir); das.t += 0.05; } }
        else das = { dir: dir || null, t: 0.17 };
        const soft = ctx.held("down");
        fall += dt;
        const iv = soft ? Math.min(0.04, interval()) : interval();
        while (fall >= iv && cur) {
          fall -= iv;
          if (fits(cur.cells, cur.x, cur.y + 1)) { cur.y++; if (soft) score++; }
          else break;
        }
        if (cur && !fits(cur.cells, cur.x, cur.y + 1)) { lockT += dt; if (lockT >= 0.5) lock(); }
        if (soft) hud();
      },
      button(b, p, repeat) {
        if (dead) return;
        if (b === "left" || b === "right") { if (!repeat) { move(b === "left" ? -1 : 1); das = { dir: b === "left" ? -1 : 1, t: 0.17 }; } }
        else if (repeat) return;
        else if (b === "up" || b === "b") turn();
        else if (b === "a") hardDrop();
        else if (b === "c") doHold();
      },
      pointer(type, x, y) {
        if (type !== "up" || dead) return;
        if (x >= PX && y >= BY + 226 && y <= BY + 326) doHold();
        else if (x < PX) turn();
      },
      draw(g) {
        const W = ctx.W, H = ctx.H, t = performance.now() / 1000;
        const bgr = g.createLinearGradient(0, 0, 0, H);
        bgr.addColorStop(0, "#2a1d12"); bgr.addColorStop(1, "#120b06");
        g.fillStyle = bgr; g.fillRect(0, 0, W, H);
        g.save(); shake.apply(g);
        // warehouse floor + wall
        g.fillStyle = "#1a120b"; g.fillRect(BX - 6, BY - 6, COLS * S + 12, ROWS * S + 12);
        g.strokeStyle = "rgba(255,220,170,.05)"; g.lineWidth = 1;
        for (let x = 1; x < COLS; x++) { g.beginPath(); g.moveTo(BX + x * S, BY); g.lineTo(BX + x * S, BY + ROWS * S); g.stroke(); }
        for (let y = 1; y < ROWS; y++) { g.beginPath(); g.moveTo(BX, BY + y * S); g.lineTo(BX + COLS * S, BY + y * S); g.stroke(); }
        g.strokeStyle = "#6b4a2b"; g.lineWidth = 4; g.strokeRect(BX - 4, BY - 4, COLS * S + 8, ROWS * S + 8);
        for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (grid[y][x]) {
          const fl = clearing && clearing.rows.includes(y);
          if (fl) { g.fillStyle = `rgba(255,240,200,${0.5 + 0.5 * Math.sin(t * 40)})`; g.fillRect(BX + x * S, BY + y * S, S, S); }
          else crate(g, BX + x * S, BY + y * S, S, grid[y][x]);
        }
        if (cur) {
          const gy = ghostY();
          for (const [cx, cy] of cur.cells) if (gy + cy >= 0) { g.strokeStyle = "rgba(255,230,190,.35)"; g.lineWidth = 2; rr(g, BX + (cur.x + cx) * S + 3, BY + (gy + cy) * S + 3, S - 6, S - 6, 3).stroke(); }
          for (const [cx, cy] of cur.cells) if (cur.y + cy >= 0) crate(g, BX + (cur.x + cx) * S, BY + (cur.y + cy) * S, S, cur.color);
        }
        fx.draw(g);
        g.restore();
        // side panel
        const panel = (y, h, label) => { g.fillStyle = "rgba(255,230,190,.06)"; rr(g, PX, y, 130, h, 10).fill(); text(g, label, PX + 65, y + 14, { size: 12, color: "#c9a77a", weight: 800 }); };
        panel(BY, 210, "NEXT");
        next.slice(0, 3).forEach((i, k) => mini(g, i, PX + 65, BY + 62 + k * 58, k ? 13 : 17));
        panel(BY + 226, 100, "HOLD (C / tap)");
        if (hold != null) { g.globalAlpha = canHold ? 1 : 0.4; mini(g, hold, PX + 65, BY + 286, 15); g.globalAlpha = 1; }
        panel(BY + 342, 150, "CRATES");
        const lines = [["Score", score], ["Rows", rows], ["Level", level]];
        lines.forEach(([k, v], i) => { text(g, k, PX + 14, BY + 380 + i * 36, { size: 12, color: "#a88c68", align: "left", weight: 600 }); text(g, String(v), PX + 116, BY + 380 + i * 36, { size: 18, color: "#fff3d9", align: "right" }); });
        if (combo > 1 && clearing) text(g, `Combo ×${combo}`, BX + (COLS * S) / 2, BY + 60, { size: 26, color: "#ffd27a", shadow: "rgba(0,0,0,.6)" });
        if (dead) { g.fillStyle = "rgba(0,0,0,.5)"; g.fillRect(BX, BY + ROWS * S / 2 - 30, COLS * S, 60); text(g, "Warehouse full!", BX + COLS * S / 2, BY + ROWS * S / 2, { size: 26, color: "#fff" }); }
      },
    };
  },
};
