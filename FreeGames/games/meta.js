// Meta Tac Toe — ultimate tic-tac-toe vs the computer (Monte Carlo search) or hot-seat.
import { newGame, clone, play, legalMoves, isLegal, bestMove, LINES } from "../logic/ttt.js";
import { text, rr, focusRing, TAU } from "../lib/draw.js";

const BASE = { 1: "#ff5d61", 2: "#5b9bff" };
const SZ = 640, PAD = 22, BIG = (SZ - PAD * 2) / 3, INNER = 12, CELL = (BIG - INNER * 2) / 3;

export default {
  size: [SZ, SZ + 50],
  touch: "none", // tap the board directly; keys / controller / remote drive a cursor
  labels: { a: "Play", b: "Undo" },
  create(ctx, saved) {
    const pal = ctx.pal || { id: "standard" }; // colour-blind palettes (X and O also differ by shape)
    const COL = pal.id === "safe" ? { 1: pal.players[0], 2: pal.players[1] } : pal.id === "contrast" ? { 1: pal.players[1], 2: pal.players[2] } : BASE;
    const ai = ctx.mode === "ai";
    let s = saved?.s ? { ...newGame(), ...saved.s } : newGame();
    const undoStack = saved?.undo || [];
    let cx = 4, cy = 4, cursorOn = false, hover = -1, thinking = false, ended = false, placedAt = 0;
    const name = (p) => (ai ? (p === 1 ? "You" : "Computer") : p === 1 ? "X" : "O");
    const human = () => !ai || s.turn === 1;
    const idxOf = (x, y) => (Math.floor(y / 3) * 3 + Math.floor(x / 3)) * 9 + (y % 3) * 3 + (x % 3);
    const cellXY = (i) => { const b = Math.floor(i / 9), c = i % 9; return [(b % 3) * 3 + (c % 3), Math.floor(b / 3) * 3 + Math.floor(c / 3)]; };
    const cellRect = (i) => { const b = Math.floor(i / 9), c = i % 9; return [PAD + (b % 3) * BIG + INNER + (c % 3) * CELL, PAD + Math.floor(b / 3) * BIG + INNER + Math.floor(c / 3) * CELL]; };
    function hud() {
      const won = (p) => s.small.filter((x) => x === p).length;
      ctx.hud({ [name(1)]: won(1), [name(2)]: won(2), Turn: ended ? "—" : thinking ? "Thinking…" : name(s.turn) });
    }
    function focusForced() {
      if (s.next >= 0 && !s.small[s.next]) { const [x, y] = cellXY(s.next * 9 + 4); cx = x; cy = y; }
    }
    function doPlay(i) {
      if (ended || !isLegal(s, i)) { ctx.sfx("error"); ctx.haptic("warn"); return; }
      if (human()) { undoStack.push(clone(s)); if (undoStack.length > 120) undoStack.shift(); }
      const b = Math.floor(i / 9), before = s.small[b];
      play(s, i);
      placedAt = performance.now();
      if (s.small[b] && !before) { ctx.sfx(s.small[b] === 3 ? "thud" : "combo"); ctx.haptic("success"); } else ctx.sfx("place", { pitch: s.turn === 2 ? 1.1 : 0.9 });
      focusForced(); hud(); ctx.save(); ctx.dirty();
      { const mover = s.turn === 1 ? 2 : 1; ctx.announce(`${name(mover)} played board ${b + 1}, square ${(i % 9) + 1}${s.small[b] && !before ? (s.small[b] === 3 ? ", small board drawn" : `, won board ${b + 1}`) : ""}${s.next >= 0 && !s.winner ? `. Next: board ${s.next + 1}` : ""}`); }
      if (s.winner) return finish();
      if (ai && s.turn === 2) think();
    }
    function think() {
      thinking = true; hud(); ctx.dirty();
      ctx.later(() => {
        const moves = legalMoves(s);
        let m;
        if (ctx.diff === 0 && ctx.rng() < 0.35) m = moves[Math.floor(ctx.rng() * moves.length)];
        else m = bestMove(s, { ms: [70, 450, 1300][ctx.diff] ?? 450, rng: ctx.rng });
        thinking = false;
        doPlay(m);
      }, 80);
    }
    function finish() {
      ended = true; hud();
      const w = s.winner;
      ctx.later(() => {
        if (w === 3) ctx.end({ title: "It's a draw" });
        else if (ai) ctx.end({ won: w === 1, title: w === 1 ? "You win!" : "The computer wins" });
        else ctx.end({ title: `${name(w)} wins!` });
      }, 1400);
    }
    function undo() {
      if (thinking || ended || !undoStack.length) return;
      s = undoStack.pop();
      focusForced(); ctx.sfx("flip"); hud(); ctx.save(); ctx.dirty();
    }
    function cellAt(x, y) {
      const gx = x - PAD, gy = y - PAD;
      if (gx < 0 || gy < 0 || gx >= BIG * 3 || gy >= BIG * 3) return -1;
      const bx = Math.floor(gx / BIG), by = Math.floor(gy / BIG);
      const lx = gx - bx * BIG - INNER, ly = gy - by * BIG - INNER;
      if (lx < 0 || ly < 0 || lx >= CELL * 3 || ly >= CELL * 3) return -1;
      return (by * 3 + bx) * 9 + Math.floor(ly / CELL) * 3 + Math.floor(lx / CELL);
    }
    const UNDO = { x: SZ - 120, y: SZ + 6, w: 100, h: 36 };

    function drawMark(g, p, x, y, size, t = 1, width = 6) {
      g.lineCap = "round"; g.lineWidth = width; g.strokeStyle = COL[p];
      const m = size * 0.24;
      if (p === 1) {
        const k1 = Math.min(1, t * 2), k2 = Math.max(0, t * 2 - 1);
        g.beginPath(); g.moveTo(x + m, y + m); g.lineTo(x + m + (size - 2 * m) * k1, y + m + (size - 2 * m) * k1); g.stroke();
        if (k2 > 0) { g.beginPath(); g.moveTo(x + size - m, y + m); g.lineTo(x + size - m - (size - 2 * m) * k2, y + m + (size - 2 * m) * k2); g.stroke(); }
      } else {
        g.beginPath(); g.arc(x + size / 2, y + size / 2, size / 2 - m, -Math.PI / 2, -Math.PI / 2 + TAU * t); g.stroke();
      }
    }

    focusForced(); hud();
    if (ai && s.turn === 2 && !s.winner) think();
    return {
      get animating() { return performance.now() - placedAt < 400 || ended; },
      button(b, p, repeat) {
        const d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[b];
        if (d) { cx = (cx + d[0] + 9) % 9; cy = (cy + d[1] + 9) % 9; cursorOn = true; ctx.sfx("move"); return; }
        if (repeat) return;
        if (b === "a") { if (!cursorOn) { cursorOn = true; return; } if (human() && !thinking) doPlay(idxOf(cx, cy)); }
        else if (b === "b") undo();
      },
      key(e) { if (e.key === "u" || e.key === "U") { undo(); return true; } return false; },
      pointer(type, x, y) {
        if (type === "move") { hover = cellAt(x, y); cursorOn = false; ctx.dirty(); }
        if (type === "up") {
          if (x >= UNDO.x && x <= UNDO.x + UNDO.w && y >= UNDO.y && y <= UNDO.y + UNDO.h) return undo();
          const i = cellAt(x, y);
          if (i >= 0 && human() && !thinking) { [cx, cy] = cellXY(i); doPlay(i); }
        }
      },
      serialize: () => ({ s: { cells: s.cells, small: s.small, next: s.next, turn: s.turn, winner: s.winner, last: s.last }, undo: undoStack.slice(-20) }),
      draw(g) {
        const now = performance.now(), t = now / 1000;
        g.fillStyle = "#171b26"; g.fillRect(0, 0, ctx.W, ctx.H);
        const allowed = new Set(ended ? [] : legalMoves(s).map((m) => Math.floor(m / 9)));
        for (let b = 0; b < 9; b++) {
          const x = PAD + (b % 3) * BIG, y = PAD + Math.floor(b / 3) * BIG;
          const on = allowed.has(b) && !thinking;
          g.fillStyle = on ? COL[s.turn] + "22" : "#1f2433";
          rr(g, x + 5, y + 5, BIG - 10, BIG - 10, 16).fill();
          if (on) { g.strokeStyle = COL[s.turn]; g.globalAlpha = 0.55 + Math.sin(t * 4) * 0.2; g.lineWidth = 3; rr(g, x + 5, y + 5, BIG - 10, BIG - 10, 16).stroke(); g.globalAlpha = 1; }
          // small grid
          g.strokeStyle = "rgba(255,255,255,.18)"; g.lineWidth = 2;
          for (let k = 1; k < 3; k++) {
            g.beginPath(); g.moveTo(x + INNER + k * CELL, y + INNER + 4); g.lineTo(x + INNER + k * CELL, y + BIG - INNER - 4); g.stroke();
            g.beginPath(); g.moveTo(x + INNER + 4, y + INNER + k * CELL); g.lineTo(x + BIG - INNER - 4, y + INNER + k * CELL); g.stroke();
          }
          for (let c = 0; c < 9; c++) {
            const i = b * 9 + c, v = s.cells[i];
            if (!v) continue;
            const [px, py] = cellRect(i);
            if (i === s.last) { g.fillStyle = "rgba(255,255,255,.08)"; rr(g, px + 3, py + 3, CELL - 6, CELL - 6, 8).fill(); }
            drawMark(g, v, px, py, CELL, i === s.last ? Math.min(1, (now - placedAt) / 260) : 1, 5);
          }
          const w = s.small[b];
          if (w) {
            g.fillStyle = "rgba(23,27,38,.62)"; rr(g, x + 5, y + 5, BIG - 10, BIG - 10, 16).fill();
            if (w === 3) text(g, "draw", x + BIG / 2, y + BIG / 2, { size: 22, color: "rgba(255,255,255,.5)" });
            else drawMark(g, w, x + 12, y + 12, BIG - 24, 1, 13);
          }
        }
        // big grid lines
        g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 4; g.lineCap = "round";
        for (let k = 1; k < 3; k++) {
          g.beginPath(); g.moveTo(PAD + k * BIG, PAD + 6); g.lineTo(PAD + k * BIG, PAD + BIG * 3 - 6); g.stroke();
          g.beginPath(); g.moveTo(PAD + 6, PAD + k * BIG); g.lineTo(PAD + BIG * 3 - 6, PAD + k * BIG); g.stroke();
        }
        if (s.winner === 1 || s.winner === 2) {
          const L = LINES.find((l) => l.every((b) => s.small[b] === s.winner));
          if (L) {
            const c = (b) => [PAD + (b % 3) * BIG + BIG / 2, PAD + Math.floor(b / 3) * BIG + BIG / 2];
            const [a1, a2] = c(L[0]), [b1, b2] = c(L[2]);
            g.strokeStyle = "#fff"; g.lineWidth = 10 + Math.sin(t * 8) * 3;
            g.beginPath(); g.moveTo(a1, a2); g.lineTo(b1, b2); g.stroke();
          }
        }
        // hover / cursor
        const hi = cursorOn ? idxOf(cx, cy) : hover;
        if (hi >= 0 && !ended && human() && !thinking) {
          const [px, py] = cellRect(hi);
          if (isLegal(s, hi)) { g.globalAlpha = 0.35; drawMark(g, s.turn, px, py, CELL, 1, 5); g.globalAlpha = 1; }
          if (cursorOn) focusRing(g, px + 2, py + 2, CELL - 4, CELL - 4, isLegal(s, hi) ? "#fff" : "rgba(255,255,255,.35)", t, 8);
        }
        const status = ended ? "" : thinking ? "Computer is thinking…" : `${name(s.turn)} to play` + (s.next >= 0 && !s.small[s.next] ? " in the glowing board" : " anywhere");
        text(g, status, PAD, SZ + 24, { size: 17, color: COL[s.turn], align: "left" });
        g.fillStyle = undoStack.length && !thinking ? "rgba(255,255,255,.14)" : "rgba(255,255,255,.05)"; rr(g, UNDO.x, UNDO.y, UNDO.w, UNDO.h, 18).fill();
        text(g, "↶ Undo", UNDO.x + UNDO.w / 2, UNDO.y + UNDO.h / 2 + 1, { size: 15, color: "#fff" });
      },
    };
  },
};
