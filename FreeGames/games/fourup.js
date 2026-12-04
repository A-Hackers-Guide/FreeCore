// Four Up — connect-four-style game vs the computer or hot-seat.
import { COLS, ROWS, newBoard, canDrop, drop, undrop, winner, bestMove } from "../logic/connect4.js";
import { text, circle, rr, TAU, shade } from "../lib/draw.js";
import { colourName } from "../lib/palette.js";

const S = 72, TOP = 84, LEFT = 28;
const COLORS = { 1: ["#9b5cf0", "#6a2fc4"], 2: ["#2fd3c4", "#14968a"] };
const BASE_NAMES = { 1: "Violet", 2: "Teal" };

export default {
  size: [LEFT * 2 + COLS * S, TOP + ROWS * S + 30],
  touch: "lr+a",
  labels: { a: "Drop" },
  create(ctx, saved) {
    // Colour-blind / high-contrast palettes swap the token colours and add a shape to each side.
    const pal = ctx.pal || { id: "standard" };
    const COL = pal.id === "standard" ? COLORS : { 1: [pal.players[1], shade(pal.players[1], -0.3)], 2: [pal.players[2], shade(pal.players[2], -0.3)] } // players[0] is orange in the safe set, too close to the frame;
    // Side names follow the colours drawn (e.g. "Blue" / "Pink" with the colour-blind set), never a stale "Violet".
    const NAMES = pal.id === "standard" ? BASE_NAMES : { 1: colourName(COL[1][0]), 2: colourName(COL[2][0]) };
    const ai = ctx.mode === "ai";
    const depth = [2, 5, 7][ctx.diff];
    let board = newBoard(), moves = [], turn = 1, cursor = 3, hover = -1, result = null, thinking = false, anim = null;
    if (saved) { for (const c of saved.moves) { drop(board, c, turn); moves.push(c); turn = 3 - turn; } cursor = saved.cursor ?? 3; result = winner(board); }
    const human = (p) => !ai || p === 1;
    const hud = () => ctx.hud({ Turn: result ? "—" : thinking ? "Thinking…" : ai ? (turn === 1 ? "You" : "Computer") : NAMES[turn], Moves: moves.length });

    function play(c) {
      if (result || anim || !canDrop(board, c)) { if (!canDrop(board, c)) ctx.sfx("error"); return false; }
      const r = drop(board, c, turn);
      moves.push(c);
      anim = { c, r, p: turn, y: TOP - S * 0.8, vy: 0, target: TOP + (ROWS - 1 - r) * S + S / 2, bounced: 0 };
      board[c][r] = 0; // drawn by the animation until it lands
      turn = 3 - turn;
      ctx.sfx("select");
      hud();
      return true;
    }
    function landed() {
      const { c, r, p } = anim;
      board[c][r] = p; anim = null;
      ctx.sfx("place"); ctx.haptic("tap");
      ctx.announce(`${ai ? (p === 1 ? "You" : "Computer") : NAMES[p]} dropped in column ${c + 1}`);
      result = winner(board);
      ctx.save();
      if (result) return finish();
      hud();
      if (ai && turn === 2) think();
    }
    function think() {
      thinking = true; hud();
      ctx.later(() => {
        const c = bestMove(board, 2, depth, ctx.rng);
        thinking = false;
        play(c);
      }, 380);
    }
    function finish() {
      hud();
      ctx.dirty();
      const w = result;
      ctx.later(() => {
        if (w.draw) ctx.end({ title: "It's a draw", detail: `${moves.length} moves` });
        else if (ai) ctx.end({ won: w.player === 1, title: w.player === 1 ? "You win!" : "The computer wins", detail: `${moves.length} moves` });
        else ctx.end({ title: `${NAMES[w.player]} wins!`, detail: `${moves.length} moves` });
      }, 1300);
    }
    function undo() {
      if (anim || thinking || result || !moves.length) return;
      const n = ai ? (turn === 1 ? 2 : 1) : 1;
      for (let i = 0; i < n && moves.length; i++) { undrop(board, moves.pop()); turn = 3 - turn; }
      ctx.sfx("flip"); hud(); ctx.save();
    }
    const colAt = (x) => Math.floor((x - LEFT) / S);

    hud();
    if (ai && turn === 2 && !result) think();
    return {
      get animating() { return !!anim || !!result; },
      update(dt) {
        if (!anim) return;
        anim.vy += 2600 * dt; anim.y += anim.vy * dt;
        if (anim.y >= anim.target) {
          anim.y = anim.target;
          if (anim.bounced < 1 && anim.vy > 500) { anim.vy *= -0.28; anim.bounced++; ctx.sfx("thud", { pitch: 1.4 }); }
          else landed();
        }
      },
      button(b, p, repeat) {
        if (b === "left") { cursor = (cursor + COLS - 1) % COLS; hover = -1; ctx.sfx("move"); }
        else if (b === "right") { cursor = (cursor + 1) % COLS; hover = -1; ctx.sfx("move"); }
        else if ((b === "a" || b === "down") && !repeat) { if (human(turn) && !thinking) play(cursor); }
        else if (b === "b" && !repeat) undo();
      },
      key(e) {
        if (/^[1-7]$/.test(e.key)) { cursor = Number(e.key) - 1; if (human(turn) && !thinking) play(cursor); return true; }
        if (e.key === "u" || e.key === "U" || (e.key === "z" && (e.ctrlKey || e.metaKey))) { undo(); return true; }
        return false;
      },
      pointer(type, x, y) {
        const c = colAt(x);
        if (type === "move") { hover = c >= 0 && c < COLS ? c : -1; if (hover >= 0) cursor = hover; ctx.dirty(); }
        if (type === "up" && c >= 0 && c < COLS && human(turn) && !thinking) { cursor = c; play(c); }
      },
      serialize: () => ({ moves: moves.slice(), cursor }),
      draw(g) {
        const W = ctx.W, H = ctx.H, t = performance.now() / 1000;
        const bgr = g.createLinearGradient(0, 0, 0, H);
        bgr.addColorStop(0, "#14204a"); bgr.addColorStop(1, "#0a1130");
        g.fillStyle = bgr; g.fillRect(0, 0, W, H);
        // hovering token
        if (!result && !anim && human(turn) && !thinking) {
          const x = LEFT + cursor * S + S / 2;
          token(g, x, TOP - S * 0.55 + Math.sin(t * 4) * 3, turn, 0.9);
        }
        if (thinking) text(g, "Computer is thinking…", W / 2, TOP / 2 - 8, { size: 18, color: "#c9d6ff", weight: 600 });
        // tokens behind the frame
        for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if (board[c][r]) token(g, LEFT + c * S + S / 2, TOP + (ROWS - 1 - r) * S + S / 2, board[c][r]);
        if (anim) token(g, LEFT + anim.c * S + S / 2, anim.y, anim.p);
        // frame with holes (even-odd fill)
        g.beginPath();
        rr(g, LEFT - 12, TOP - 8, COLS * S + 24, ROWS * S + 16, 18);
        for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) { const x = LEFT + c * S + S / 2, y = TOP + r * S + S / 2; g.moveTo(x + S * 0.38, y); g.arc(x, y, S * 0.38, 0, TAU); }
        const fr = g.createLinearGradient(0, TOP, 0, TOP + ROWS * S);
        fr.addColorStop(0, "#f5a524"); fr.addColorStop(1, "#c77a06");
        g.fillStyle = fr; g.fill("evenodd");
        g.strokeStyle = "rgba(255,255,255,.18)"; g.lineWidth = 2;
        for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) { g.beginPath(); g.arc(LEFT + c * S + S / 2, TOP + r * S + S / 2, S * 0.38, Math.PI * 0.9, Math.PI * 1.6); g.stroke(); }
        // column highlight
        if (!result && human(turn)) { g.fillStyle = "rgba(255,255,255,.06)"; g.fillRect(LEFT + cursor * S, TOP - 8, S, ROWS * S + 16); }
        g.fillStyle = "#8a5200"; g.fillRect(LEFT - 20, TOP + ROWS * S + 8, COLS * S + 40, 12);
        if (result && result.cells) {
          g.strokeStyle = "#fff"; g.lineWidth = 5 + Math.sin(t * 8) * 2; g.lineCap = "round";
          const [a, , , d] = result.cells;
          g.beginPath(); g.moveTo(LEFT + a[0] * S + S / 2, TOP + (ROWS - 1 - a[1]) * S + S / 2); g.lineTo(LEFT + d[0] * S + S / 2, TOP + (ROWS - 1 - d[1]) * S + S / 2); g.stroke();
        }
        for (let c = 0; c < COLS; c++) text(g, String(c + 1), LEFT + c * S + S / 2, TOP + ROWS * S + 14, { size: 11, color: "rgba(255,255,255,.55)" });
      },
    };
    function token(g, x, y, p, a = 1) {
      g.globalAlpha = a;
      const [c1, c2] = COL[p];
      circle(g, x, y, S * 0.4, c2);
      circle(g, x, y - 2, S * 0.36, c1);
      g.strokeStyle = "rgba(0,0,0,.18)"; g.lineWidth = 3; g.beginPath(); g.arc(x, y - 2, S * 0.24, 0, TAU); g.stroke();
      g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.ellipse(x - S * 0.12, y - S * 0.17, S * 0.12, S * 0.07, -0.5, 0, TAU); g.fill();
      if (pal.shapes) { // circle for side 1, cross for side 2
        g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = 4; g.beginPath();
        if (p === 1) g.arc(x, y - 2, S * 0.12, 0, TAU);
        else { const k = S * 0.12; g.moveTo(x - k, y - 2 - k); g.lineTo(x + k, y - 2 + k); g.moveTo(x + k, y - 2 - k); g.lineTo(x - k, y - 2 + k); }
        g.stroke();
      }
      g.globalAlpha = 1;
    }
  },
};
