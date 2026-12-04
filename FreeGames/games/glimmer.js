// Glimmer — swap glowing charms, line up 3+, build Sparks and Stars, beat the target.
import { N, newBoard, findRuns, findMove, adjacent, swap, expandClears, shuffle, piece, COLORS } from "../logic/match3.js";
import { rr, text, circle, TAU, particles, shaker, focusRing, shade } from "../lib/draw.js";

const C = 72, BX = 20, BY = 76;
const STD_COLS = ["#ff5c8a", "#3fd0ff", "#ffc83d", "#4fe08a", "#a57bff", "#ff8c42"];
let COLS = STD_COLS; // set per game from ctx.pal (charms already have six distinct shapes)
const TARGET = [1200, 2000, 3000], MOVES = [30, 25, 22];

export default {
  size: [BX * 2 + N * C, BY + N * C + 20],
  touch: "none",
  create(ctx, saved) {
    const rng = ctx.rng;
    COLS = ctx.pal.id === "standard" ? STD_COLS : [0, 1, 2, 3, 4, 6].map((i) => ctx.pal.series[i]);
    const target = TARGET[ctx.diff], fx = particles(ctx.lowFx ? 120 : 600), shake = shaker();
    let board, score, moves, phase = "idle", sel = -1, swapPair = null, cascade = 0, idle = 0, hint = null, done = false, popups = [], banner = null;
    const pos = new Map(); // piece id -> {x, y, vy, scale, dying}
    const cur = { x: 3, y: 3, visible: false };
    if (saved) { board = saved.board.map((p) => piece(p.c, p.s)); score = saved.score; moves = saved.moves; }
    else { board = newBoard(rng); score = 0; moves = MOVES[ctx.diff]; }
    board.forEach((p, i) => pos.set(p.id, { x: i % N, y: (i / N | 0) - N - 1 - (N - (i % N)) * 0.15, vy: 0, scale: 1 }));
    phase = "settle";
    const hud = () => ctx.hud({ Score: score, Target: target, Moves: moves });
    hud();

    function trySwap(a, b) {
      if (phase !== "idle" || done || !adjacent(a, b)) return;
      swap(board, a, b);
      swapPair = [a, b]; phase = "swapping"; sel = -1; hint = null; idle = 0;
      ctx.sfx("whoosh");
    }
    function afterSwap() {
      const [a, b] = swapPair;
      const pa = board[a], pb = board[b];
      if (pa.s === "star" || pb.s === "star") {
        moves--; cascade = 0;
        let start;
        if (pa.s === "star" && pb.s === "star") start = board.map((_, i) => i);
        else { const star = pa.s === "star" ? pa : pb, other = star === pa ? pb : pa; star.target = other.c; start = [star === pa ? a : b]; }
        ctx.sfx("power"); shake.add(10);
        return clearCells(new Set(start), []);
      }
      const runs = findRuns(board);
      if (!runs.length) { swap(board, a, b); phase = "unswap"; ctx.sfx("error"); ctx.haptic("warn"); return; }
      moves--; cascade = 0;
      resolve();
    }
    function resolve() {
      const runs = findRuns(board);
      if (!runs.length) {
        swapPair = null; phase = "idle"; hud(); ctx.save();
        if (moves <= 0) return finish();
        if (!findMove(board)) { shuffle(board, rng); banner = { t: 1.4, s: "No moves: reshuffled" }; ctx.sfx("deal"); phase = "settle"; }
        return;
      }
      const clear = new Set(), spawns = [];
      for (const r of runs) {
        r.cells.forEach((i) => clear.add(i));
        if (r.cells.length >= 4) {
          const at = swapPair && r.cells.includes(swapPair[1]) ? swapPair[1] : swapPair && r.cells.includes(swapPair[0]) ? swapPair[0] : r.cells[Math.floor(r.cells.length / 2)];
          spawns.push({ at, c: r.c, s: r.cells.length >= 5 ? "star" : r.dir });
        }
      }
      clearCells(clear, spawns);
    }
    function clearCells(start, spawns) {
      const clear = expandClears(board, [...start]);
      const keep = new Set(spawns.map((s) => s.at));
      let n = 0;
      for (const i of clear) {
        const p = board[i]; if (!p) continue;
        n++;
        const ps = pos.get(p.id); ps.dying = 0;
        if (p.s === "h" || p.s === "v") ctx.sfx("laser");
        fx.burst(BX + (i % N + 0.5) * C, BY + ((i / N | 0) + 0.5) * C, { n: ctx.lowFx ? 3 : 9, color: [p.s === "star" ? "#ffffff" : COLS[p.c], "#ffffff"], speed: 220, life: 0.55, size: 5 });
      }
      const gain = n * 10 * (cascade + 1) + spawns.length * 50;
      score += gain; cascade++;
      if (n) popups.push({ x: BX + N * C / 2, y: BY + N * C / 2, s: `+${gain}${cascade > 1 ? `  ×${cascade}` : ""}`, t: 1 });
      ctx.sfx(cascade > 1 ? "combo" : "match", { pitch: 1 + cascade * 0.12 }); ctx.haptic("tap");
      if (cascade >= 4) banner = { t: 1.2, s: ["", "", "", "", "Dazzling!", "Radiant!", "Incandescent!"][Math.min(cascade, 6)] };
      const spawned = spawns.map((s) => { const np = piece(s.c, s.s); pos.set(np.id, { x: s.at % N, y: s.at / N | 0, vy: 0, scale: 0.2 }); return [s.at, np]; });
      dying = { t: 0, clear, spawned, keep };
      phase = "clearing";
      hud();
    }
    let dying = null;
    function collapse() {
      for (const i of dying.clear) { if (board[i]) pos.delete(board[i].id); board[i] = null; }
      for (const [at, np] of dying.spawned) board[at] = np;
      for (let x = 0; x < N; x++) {
        const col = [];
        for (let y = N - 1; y >= 0; y--) if (board[y * N + x]) col.push(board[y * N + x]);
        for (let y = N - 1, k = 0; y >= 0; y--, k++) {
          if (k < col.length) board[y * N + x] = col[k];
          else { const np = piece(Math.floor(rng() * COLORS)); board[y * N + x] = np; pos.set(np.id, { x, y: -(k - col.length) - 1.2, vy: 0, scale: 1 }) }
        }
      }
      dying = null; phase = "settle"; swapPair = null;
    }
    function finish() {
      if (done) return;
      done = true;
      const won = score >= target;
      ctx.later(() => ctx.end({ won, score, title: won ? "Target reached!" : "Out of moves", detail: `${score.toLocaleString()} of ${target.toLocaleString()} points` }), 700);
    }
    const cellAt = (x, y) => { const cx = Math.floor((x - BX) / C), cy = Math.floor((y - BY) / C); return cx >= 0 && cy >= 0 && cx < N && cy < N ? cy * N + cx : -1; };
    let down = null;

    return {
      animating: true,
      update(dt) {
        fx.update(dt); shake.update(dt);
        popups.forEach((p) => { p.t -= dt; p.y -= 40 * dt; }); popups = popups.filter((p) => p.t > 0);
        if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
        let moving = false;
        board.forEach((p, i) => {
          if (!p) return;
          const s = pos.get(p.id); if (!s) return;
          const tx = i % N, ty = i / N | 0;
          if (s.scale < 1 && s.dying == null) s.scale = Math.min(1, s.scale + dt * 5);
          if (phase === "swapping" || phase === "unswap") {
            const sp = dt * 9;
            s.x += Math.sign(tx - s.x) * Math.min(Math.abs(tx - s.x), sp); s.y += Math.sign(ty - s.y) * Math.min(Math.abs(ty - s.y), sp);
          } else {
            s.x = tx;
            if (s.y < ty) { s.vy += 40 * dt; s.y = Math.min(ty, s.y + s.vy * dt); if (s.y === ty) { s.vy = 0; } }
            else { s.y = ty; s.vy = 0; }
          }
          if (Math.abs(s.x - tx) > 0.001 || Math.abs(s.y - ty) > 0.001) moving = true;
        });
        if (phase === "clearing") {
          dying.t += dt;
          for (const i of dying.clear) { const p = board[i]; if (p) { const s = pos.get(p.id); if (s) s.dying = dying.t; } }
          if (dying.t > 0.22) collapse();
          return;
        }
        if (!moving) {
          if (phase === "swapping") afterSwap();
          else if (phase === "unswap") { phase = "idle"; swapPair = null; }
          else if (phase === "settle") { ctx.sfx("thud", { pitch: 1.6 }); resolve(); }
        }
        if (phase === "idle" && !done) { idle += dt; if (idle > 7 && !hint) hint = findMove(board); }
      },
      button(b, p, repeat) {
        if (phase !== "idle") return;
        const dirs = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
        if (dirs[b]) {
          const [dx, dy] = dirs[b];
          if (sel >= 0 && !repeat) {
            const x = sel % N + dx, y = (sel / N | 0) + dy;
            if (x >= 0 && y >= 0 && x < N && y < N) { cur.x = x; cur.y = y; trySwap(sel, y * N + x); }
            return;
          }
          cur.x = Math.max(0, Math.min(N - 1, cur.x + dx)); cur.y = Math.max(0, Math.min(N - 1, cur.y + dy)); cur.visible = true; ctx.sfx("tick");
        } else if (b === "a" && !repeat) {
          cur.visible = true;
          const i = cur.y * N + cur.x;
          sel = sel === i ? -1 : i; ctx.sfx("select");
        } else if (b === "b") sel = -1;
      },
      pointer(type, x, y) {
        const i = cellAt(x, y);
        if (type === "down") {
          if (i < 0) return;
          cur.visible = false;
          if (sel >= 0 && adjacent(sel, i)) { trySwap(sel, i); down = null; return; }
          sel = i; down = { i, x, y }; ctx.sfx("select");
        } else if (type === "move" && down) {
          const dx = x - down.x, dy = y - down.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) > C * 0.45) {
            const ox = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 0, oy = ox ? 0 : Math.sign(dy);
            const cx = down.i % N + ox, cy = (down.i / N | 0) + oy;
            if (cx >= 0 && cy >= 0 && cx < N && cy < N) trySwap(down.i, cy * N + cx);
            down = null;
          }
        } else if (type === "up") down = null;
      },
      serialize: () => ({ board: board.map((p) => (p ? { c: p.c, s: p.s } : { c: 0, s: null })), score, moves }),
      draw(g) {
        const W = ctx.W, H = ctx.H, t = performance.now() / 1000;
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, "#2a0b30"); bg.addColorStop(1, "#0d0412");
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        // progress bar
        const pr = Math.min(1, score / target);
        g.fillStyle = "rgba(255,255,255,.08)"; rr(g, BX, 22, N * C, 30, 15).fill();
        const pg = g.createLinearGradient(BX, 0, BX + N * C, 0); pg.addColorStop(0, "#c026d3"); pg.addColorStop(1, "#ffc83d");
        g.fillStyle = pg; rr(g, BX, 22, Math.max(30, N * C * pr), 30, 15).fill();
        text(g, `${score.toLocaleString()} / ${target.toLocaleString()}`, BX + N * C / 2, 38, { size: 16, color: "#fff", shadow: "rgba(0,0,0,.4)" });
        g.save(); shake.apply(g);
        g.fillStyle = "rgba(255,255,255,.04)"; rr(g, BX - 6, BY - 6, N * C + 12, N * C + 12, 16).fill();
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if ((x + y) % 2) { g.fillStyle = "rgba(255,255,255,.035)"; g.fillRect(BX + x * C, BY + y * C, C, C); }
        if (sel >= 0) { g.fillStyle = "rgba(255,255,255,.16)"; rr(g, BX + (sel % N) * C + 2, BY + (sel / N | 0) * C + 2, C - 4, C - 4, 14).fill(); }
        g.save(); g.beginPath(); g.rect(BX - 6, BY - 6, N * C + 12, N * C + 12); g.clip();
        board.forEach((p, i) => {
          if (!p) return;
          const s = pos.get(p.id); if (!s) return;
          let sc = s.scale;
          if (s.dying != null) sc = Math.max(0, 1 - s.dying / 0.22) * 1.2;
          if (hint && (hint[0] === i || hint[1] === i)) sc *= 1 + Math.sin(t * 8) * 0.08;
          charm(g, BX + (s.x + 0.5) * C, BY + (s.y + 0.5) * C, C * 0.4 * sc, p, t);
        });
        g.restore();
        if (cur.visible) focusRing(g, BX + cur.x * C + 3, BY + cur.y * C + 3, C - 6, C - 6, "#fff", t, 14);
        fx.draw(g);
        g.restore();
        popups.forEach((p) => { g.globalAlpha = Math.min(1, p.t * 2); text(g, p.s, p.x, p.y, { size: 30, color: "#fff", shadow: "rgba(120,0,140,.8)" }); });
        g.globalAlpha = 1;
        if (banner) { g.globalAlpha = Math.min(1, banner.t * 2); text(g, banner.s, W / 2, BY + N * C * 0.35, { size: 44, color: "#ffe066", shadow: "rgba(0,0,0,.6)", weight: 900 }); g.globalAlpha = 1; }
      },
    };
  },
};

// Original charm art: six geometric gems + Spark (line) and Star (colour) specials.
function charm(g, x, y, r, p, t) {
  if (r <= 0.5) return;
  if (p.s === "star") {
    g.save(); g.translate(x, y); g.rotate(t * 1.5);
    const gr = g.createConicGradient ? g.createConicGradient(0, 0, 0) : null;
    if (gr) { COLS.forEach((c, i) => gr.addColorStop(i / COLS.length, c)); gr.addColorStop(1, COLS[0]); }
    g.fillStyle = gr || "#fff"; starPath(g, 0, 0, r * 1.05, r * 0.5, 5); g.fill();
    g.fillStyle = "#fff"; starPath(g, 0, 0, r * 0.45, r * 0.22, 5); g.fill();
    g.restore(); return;
  }
  const col = COLS[p.c];
  const gr = g.createLinearGradient(x, y - r, x, y + r);
  gr.addColorStop(0, shade(col, 0.35)); gr.addColorStop(1, shade(col, -0.25));
  g.fillStyle = gr;
  g.beginPath();
  switch (p.c) {
    case 0: g.arc(x, y, r * 0.92, 0, TAU); break;
    case 1: g.moveTo(x, y - r); g.lineTo(x + r * 0.85, y); g.lineTo(x, y + r); g.lineTo(x - r * 0.85, y); g.closePath(); break;
    case 2: g.moveTo(x, y - r * 0.95); g.lineTo(x + r * 0.95, y + r * 0.75); g.lineTo(x - r * 0.95, y + r * 0.75); g.closePath(); break;
    case 3: rr(g, x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6, r * 0.35); break;
    case 4: for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + Math.PI / 6; g[k ? "lineTo" : "moveTo"](x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92); } g.closePath(); break;
    case 5: g.moveTo(x, y - r); g.bezierCurveTo(x + r * 0.9, y - r * 0.1, x + r * 0.8, y + r * 0.9, x, y + r * 0.9); g.bezierCurveTo(x - r * 0.8, y + r * 0.9, x - r * 0.9, y - r * 0.1, x, y - r); break;
  }
  g.fill();
  g.fillStyle = "rgba(255,255,255,.45)"; g.beginPath(); g.ellipse(x - r * 0.25, y - r * 0.35, r * 0.3, r * 0.14, -0.6, 0, TAU); g.fill();
  if (p.s === "h" || p.s === "v") {
    g.save(); g.strokeStyle = "#fff"; g.lineWidth = 3; g.globalAlpha = 0.7 + Math.sin(t * 10) * 0.3;
    g.beginPath();
    if (p.s === "h") { g.moveTo(x - r * 1.1, y); g.lineTo(x + r * 1.1, y); g.moveTo(x - r * 0.9, y - r * 0.3); g.lineTo(x - r * 1.2, y); g.lineTo(x - r * 0.9, y + r * 0.3); g.moveTo(x + r * 0.9, y - r * 0.3); g.lineTo(x + r * 1.2, y); g.lineTo(x + r * 0.9, y + r * 0.3); }
    else { g.moveTo(x, y - r * 1.1); g.lineTo(x, y + r * 1.1); g.moveTo(x - r * 0.3, y - r * 0.9); g.lineTo(x, y - r * 1.2); g.lineTo(x + r * 0.3, y - r * 0.9); g.moveTo(x - r * 0.3, y + r * 0.9); g.lineTo(x, y + r * 1.2); g.lineTo(x + r * 0.3, y + r * 0.9); }
    g.stroke(); g.restore();
  }
}
function starPath(g, x, y, R, r, n) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU - Math.PI / 2, rad = i % 2 ? r : R; g[i ? "lineTo" : "moveTo"](x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
  g.closePath();
}
