// Lantern Row — five in a row on a 15×15 festival grid, vs the computer or hot-seat.
import { N, replay, bestMove, lineAt, winningCells } from "../logic/lantern.js";
import { compute } from "../lib/worker.js";
import { text, fillRR, rr, circle, focusRing, alpha, shade, TAU } from "../lib/draw.js";
import { playerName } from "../lib/palette.js";

export default {
  size: (aspect) => (aspect >= 1.2 ? [1000, 660] : [640, Math.round(Math.min(1200, Math.max(900, 640 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H, n = N;
    const ai = ctx.mode !== "pvp";
    const exact = saved ? !!saved.exact : String(ctx.opt("exact") || "any") === "exact";
    if (saved && (!Array.isArray(saved.moves) || saved.n !== n)) throw new Error("bad save");
    let moves = saved ? saved.moves.slice() : [];
    let board, turn, result, full;
    function rebuild() { const r = replay(n, moves, exact); board = r.board; turn = r.turn; result = r.result; full = r.full; }
    rebuild(); // throws on corrupt moves

    const COL = [null, ctx.pal.players[0], ctx.pal.players[1]];
    const CN = [null, playerName(ctx.pal, 0), playerName(ctx.pal, 1)];
    const who = (p) => (ai ? (p === 1 ? "You" : "Computer") : CN[p]);

    // geometry: points on line intersections
    const area = wide ? { x: 24, y: 24, w: H - 48, h: H - 48 } : { x: 20, y: 132, w: W - 40, h: Math.min(W - 40, H - 132 - 130) };
    const S = Math.floor(Math.min(area.w, area.h) / n); // cell spacing
    const BS = S * n, BX = wide ? area.x + Math.round((area.w - BS) / 2) : Math.round((W - BS) / 2), BY = area.y;
    const pt = (i) => [BX + (i % n) * S + S / 2, BY + ((i / n) | 0) * S + S / 2];
    const hit = (x, y) => { const c = Math.floor((x - BX) / S), r = Math.floor((y - BY) / S); return c < 0 || c >= n || r < 0 || r >= n ? -1 : r * n + c; };
    const cssCell = () => { const r = ctx.canvas.getBoundingClientRect(); return r.width ? (S * r.width) / W : S; };
    const confirmMode = String(ctx.opt("confirm") || "auto");
    const needConfirm = (e) => confirmMode === "two" || (confirmMode === "auto" && (e?.pointerType === "touch" || e?.pointerType === "pen") && cssCell() < 34);

    let thinking = false, gone = false, aim = -1, hover = -1, pop = new Map(), winT = 0, doubleMade = false;
    let cur = { r: 7, c: 7 }, cursorOn = !!ctx.tv;
    const human = () => !result && !full && (!ai || turn === 1);
    const rc = (i) => `row ${((i / n) | 0) + 1}, column ${(i % n) + 1}`;

    function hud() { ctx.hud({ Turn: result || full ? "—" : thinking ? "Thinking…" : who(turn), Lanterns: moves.length, Line: exact ? "exactly 5" : "5+" }); }
    function situation() {
      if (result) return `${who(result.player)} ${ai && result.player === 1 ? "win" : "wins"} with a row from ${rc(result.line[0])} to ${rc(result.line[result.line.length - 1])}.`;
      if (full) return "The grid is full: a draw.";
      const mineT = winningCells(board, n, turn, exact).length, theirT = winningCells(board, n, 3 - turn, exact).length;
      return `${who(turn)} to move. ${moves.length} lanterns placed.${moves.length ? " Last lantern at " + rc(moves[moves.length - 1]) + "." : ""} Cursor at ${rc(cur.r * n + cur.c)}.${theirT ? ` Warning: ${who(3 - turn)} can finish a row next.` : ""}${mineT ? ` ${who(turn)} can finish a row now.` : ""}`;
    }
    function place(i) {
      if (result || full || i < 0 || board[i]) { ctx.sfx("error"); return false; }
      const p = turn;
      moves.push(i); board[i] = p; aim = -1;
      pop.set(i, ctx.reducedMotion ? 0.99 : 0);
      const line = lineAt(board, n, i, exact);
      if (line) result = { player: p, line };
      turn = 3 - turn;
      full = !result && moves.length >= n * n;
      ctx.sfx("place", { pitch: p === 1 ? 1 : 1.2 }); ctx.haptic("tap");
      let threat = "";
      if (!result) {
        const t = winningCells(board, n, p, exact).length;
        if (t >= 2) { threat = ". Double threat!"; if (!ai || p === 1) doubleMade = true; }
        else if (t === 1) threat = ". Four in a row: one more wins";
      }
      ctx.announce(`${who(p)} placed ${rc(i)}${threat}${result ? ". " + who(p) + (ai && p === 1 ? " win!" : " wins!") : full ? ". Draw" : ". " + who(turn) + " to move"}`);
      hud(); ctx.save(); ctx.dirty();
      if (result || full) return finish(), true;
      if (ai && turn === 2) think();
      return true;
    }
    function finish() {
      winT = 0;
      if (full && !result) { ctx.later(() => ctx.end({ title: "Draw", detail: "The grid is full" }), 1200); return; }
      const p = result.player, mine = Math.ceil(moves.length / 2);
      if (ai && p === 1) {
        ctx.badge("win");
        if (ctx.diff === 2) ctx.badge("hard");
        if (doubleMade) ctx.badge("double");
        if (mine <= 12) ctx.badge("fast");
      }
      if (!ai && doubleMade) ctx.badge("double");
      const detail = `${result.line.length} in a row · ${moves.length} lanterns${exact ? " · exactly five" : ""}`;
      ctx.later(() => {
        if (ai) ctx.end({ won: p === 1, title: p === 1 ? "You win!" : "The computer wins", detail });
        else ctx.end({ title: `${CN[p]} wins!`, detail });
      }, ctx.reducedMotion ? 900 : 1600);
    }
    function think() {
      thinking = true; hud();
      const len = moves.length;
      ctx.later(async () => {
        if (moves.length !== len || result) { thinking = false; hud(); return; }
        let m = await compute("lantern", "bestMove", [board.slice(), n, 2, ctx.diff, (ctx.rng() * 4294967296) >>> 0, { exact }]);
        if (gone) return;
        thinking = false;
        if (moves.length !== len || result) { hud(); return; }
        if (!Number.isInteger(m) || m < 0 || board[m]) m = bestMove(board, n, 2, 1, ctx.rng, { exact });
        place(m);
      }, ctx.diff === 0 ? 450 : 300);
    }
    function undo() {
      if (thinking || !moves.length) return;
      if (ai) { do moves.pop(); while (moves.length && moves.length % 2 === 1); }
      else moves.pop();
      rebuild(); pop.clear(); aim = -1; doubleMade = false;
      ctx.sfx("flip"); hud(); ctx.save(); ctx.dirty();
      ctx.announce("Undone. " + who(turn) + " to move");
    }

    function buttons() {
      if (wide) { const x = BX + BS + 36, w = W - x - 28; return [{ id: "undo", x, y: H - 90, w, h: 60, label: "Undo (U)", on: moves.length > 0 && !thinking }]; }
      return [{ id: "undo", x: 20, y: H - 96, w: W - 40, h: 72, label: "Undo", on: moves.length > 0 && !thinking }];
    }
    const btnAt = (x, y) => buttons().find((b) => b.on && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);

    hud();
    if (ai && turn === 2 && !result) think();

    return {
      get animating() { return pop.size > 0 || !!result || thinking || cursorOn || aim >= 0; },
      update(dt) {
        for (const [k, v] of pop) { if (v + dt * 4 >= 1) pop.delete(k); else pop.set(k, v + dt * 4); }
        if (result) winT += dt;
      },
      button(b, p, repeat) {
        if (b === "up" || b === "down" || b === "left" || b === "right") {
          if (!cursorOn) { cursorOn = true; ctx.sfx("move"); return; }
          if (b === "up") cur.r = Math.max(0, cur.r - 1);
          if (b === "down") cur.r = Math.min(n - 1, cur.r + 1);
          if (b === "left") cur.c = Math.max(0, cur.c - 1);
          if (b === "right") cur.c = Math.min(n - 1, cur.c + 1);
          ctx.sfx("move");
          if (!repeat && board[cur.r * n + cur.c]) ctx.announce(`${rc(cur.r * n + cur.c)}: ${who(board[cur.r * n + cur.c])}`);
        } else if (b === "a" && !repeat) {
          if (!cursorOn) { cursorOn = true; return; }
          if (human() && !thinking) place(cur.r * n + cur.c);
        } else if (b === "b" && !repeat) undo();
        else if (b === "c" && !repeat) ctx.announce(situation());
      },
      key(e) {
        const k = e.key.toLowerCase();
        if (k === "u") { undo(); return true; }
        if (k === "i") { ctx.announce(situation(), { assertive: true }); return true; }
        return false;
      },
      pointer(type, x, y, e) {
        const i = hit(x, y);
        if (type === "move") { if (i !== hover) { hover = i; ctx.dirty(); } return; }
        if (type !== "down") return;
        const bt = btnAt(x, y);
        if (bt) { if (bt.id === "undo") undo(); return; }
        if (i < 0 || !human() || thinking) return;
        cursorOn = false; cur = { r: (i / n) | 0, c: i % n };
        if (board[i]) { ctx.sfx("error"); aim = -1; return; }
        if (needConfirm(e) && aim !== i) { aim = i; ctx.sfx("select"); ctx.announce(`Aiming at ${rc(i)}. Tap again to place.`); return; }
        place(i);
      },
      serialize: () => ({ n, exact, moves: moves.slice() }),
      destroy() { gone = true; },
      get debug() { return { board: board.slice(), turn, result, thinking, S, BX, BY }; },
      draw(g) { drawAll(g); },
    };

    /* ---------------------------------------------------------------- draw */
    function lantern(g, x, y, p, k = 1, ghost = false) {
      const c = COL[p], w = S * 0.62 * k, h = S * 0.8 * k;
      g.save();
      if (ghost) g.globalAlpha = 0.45;
      if (!ctx.lowFx && !ghost) {
        const gl = g.createRadialGradient(x, y, w * 0.2, x, y, S * 0.9);
        gl.addColorStop(0, alpha(c, 0.35)); gl.addColorStop(1, alpha(c, 0));
        g.fillStyle = gl; g.fillRect(x - S, y - S, S * 2, S * 2);
      }
      g.fillStyle = shade(c, -0.5); g.fillRect(x - w * 0.22, y - h / 2 - S * 0.06, w * 0.44, S * 0.1);
      const gr = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
      gr.addColorStop(0, shade(c, -0.2)); gr.addColorStop(0.45, shade(c, 0.35)); gr.addColorStop(1, shade(c, -0.25));
      g.fillStyle = gr; rr(g, x - w / 2, y - h / 2, w, h, w * 0.45).fill();
      g.strokeStyle = alpha(shade(c, -0.5), 0.6); g.lineWidth = Math.max(1, S * 0.04);
      for (const f of [-0.22, 0.22]) { g.beginPath(); g.moveTo(x + w * f, y - h * 0.42); g.quadraticCurveTo(x + w * f * 1.6, y, x + w * f, y + h * 0.42); g.stroke(); }
      if (ctx.pal.shapes) {
        g.fillStyle = "rgba(0,0,0,.6)"; g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = Math.max(2, S * 0.08);
        if (p === 1) { g.beginPath(); g.arc(x, y, w * 0.2, 0, TAU); g.stroke(); }
        else { const d = w * 0.22; g.beginPath(); g.moveTo(x, y - d); g.lineTo(x + d, y); g.lineTo(x, y + d); g.lineTo(x - d, y); g.closePath(); g.fill(); }
      }
      g.restore();
    }
    function drawAll(g) {
      const t = performance.now() / 1000;
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#211433"); bg.addColorStop(1, "#0a0712");
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      fillRR(g, BX - 10, BY - 10, BS + 20, BS + 20, 14, "#2c1f40");
      g.strokeStyle = "#5a4870"; g.lineWidth = 1;
      for (let k = 0; k < n; k++) {
        g.beginPath(); g.moveTo(BX + S / 2, BY + k * S + S / 2); g.lineTo(BX + BS - S / 2, BY + k * S + S / 2); g.stroke();
        g.beginPath(); g.moveTo(BX + k * S + S / 2, BY + S / 2); g.lineTo(BX + k * S + S / 2, BY + BS - S / 2); g.stroke();
      }
      for (const [r, c] of [[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]]) circle(g, BX + c * S + S / 2, BY + r * S + S / 2, Math.max(2, S * 0.08), "#7d6a99");
      for (let i = 0; i < n * n; i++) {
        if (!board[i]) continue;
        const [x, y] = pt(i);
        const k = pop.has(i) ? 0.6 + 0.4 * Math.sin((pop.get(i) * Math.PI) / 2) : 1;
        lantern(g, x, y, board[i], k);
      }
      const lastM = moves[moves.length - 1];
      if (lastM != null && !result) { const [x, y] = pt(lastM); g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 2; g.strokeRect(x - S / 2 + 2, y - S / 2 + 2, S - 4, S - 4); }
      if (result) {
        const l = result.line, [x0, y0] = pt(l[0]), [x1, y1] = pt(l[l.length - 1]);
        const k = ctx.reducedMotion ? 1 : Math.min(1, winT * 1.8);
        g.strokeStyle = alpha("#fff3b0", 0.85); g.lineWidth = S * 0.18; g.lineCap = "round";
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k); g.stroke();
      }
      if (human() && !thinking) {
        if (aim >= 0 && !board[aim]) { const [x, y] = pt(aim); lantern(g, x, y, turn, 0.95, true); g.strokeStyle = "#ffd23f"; g.lineWidth = 3; g.strokeRect(x - S / 2, y - S / 2, S, S); }
        else if (hover >= 0 && !board[hover] && !cursorOn) { const [x, y] = pt(hover); lantern(g, x, y, turn, 0.9, true); }
        if (cursorOn) { const ci = cur.r * n + cur.c; if (!board[ci]) { const [x, y] = pt(ci); lantern(g, x, y, turn, 0.9, true); } }
      }
      if (cursorOn) { const [x, y] = pt(cur.r * n + cur.c); focusRing(g, x - S / 2 + 1, y - S / 2 + 1, S - 2, S - 2, "#ffd23f", t, 6); }

      const info = result ? (ai ? (result.player === 1 ? "Your row lights up!" : "The computer lit a row") : `${CN[result.player]} wins!`)
        : full ? "Draw" : thinking ? "Computer is thinking…" : aim >= 0 ? "Tap again to place" : ai ? (turn === 1 ? "Your move" : "") : `${CN[turn]} to move`;
      const row = (x, y, w, h, p, label, sub) => {
        fillRR(g, x, y, w, h, 12, turn === p && !result ? "rgba(255,255,255,.14)" : "rgba(255,255,255,.05)");
        lantern(g, x + 32, y + h / 2, p, Math.min(1.5, 34 / S));
        text(g, label, x + 62, y + h / 2 - 11, { size: 17, color: "#f4ecff", align: "left" });
        text(g, sub, x + 62, y + h / 2 + 12, { size: 13, color: "#b6a9c9", align: "left", weight: 500 });
      };
      if (wide) {
        const px = BX + BS + 36, pw = W - px - 28;
        row(px, 28, pw, 66, 1, ai ? "You" : CN[1], ai ? CN[1] + " · first" : "goes first");
        row(px, 106, pw, 66, 2, ai ? "Computer" : CN[2], ai ? CN[2] + (ctx.diffName ? " · " + ctx.diffName : "") : "goes second");
        text(g, info, px + pw / 2, 214, { size: 19, color: "#ffd66b" });
        text(g, exact ? "Exactly five in a row wins" : "Five in a row wins", px + pw / 2, 248, { size: 14, color: "#b6a9c9", weight: 500 });
        text(g, "I: read out the board", px + pw / 2, 274, { size: 13, color: "#8a7ca0", weight: 500 });
      } else {
        const pw = (W - 52) / 2;
        row(20, 18, pw, 60, 1, ai ? "You" : CN[1], CN[1]);
        row(32 + pw, 18, pw, 60, 2, ai ? "Computer" : CN[2], CN[2]);
        text(g, info, W / 2, 108, { size: 19, color: "#ffd66b" });
        text(g, exact ? "Exactly five in a row wins" : "Five in a row (across, down or slanted) wins", W / 2, BY + BS + 36, { size: 15, color: "#b6a9c9", weight: 500 });
      }
      for (const b of buttons()) {
        fillRR(g, b.x, b.y, b.w, b.h, 14, b.on ? "rgba(255,255,255,.15)" : "rgba(255,255,255,.05)");
        text(g, b.label, b.x + b.w / 2, b.y + b.h / 2, { size: 19, color: b.on ? "#fff" : "#6f6580" });
      }
    }
  },
};
