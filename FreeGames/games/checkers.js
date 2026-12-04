// Checkers — compulsory captures, multi-jumps, kings. vs computer or hot-seat.
import { newGame, play, status, bestMove, sameMove, owner, isKing } from "../logic/checkers.js";
import { text, fillRR, circle, gridCursor, focusRing, TAU } from "../lib/draw.js";
import { colourName } from "../lib/palette.js";

const BASE = { 1: ["#e2483d", "#9e1f17", "#ff8a7f"], 2: ["#3a3a40", "#141418", "#77777f"] };

// Piece colours per palette: the light side becomes orange (colour-blind safe) or white (high contrast).
export const sideColours = (pid) => (pid === "safe" ? { 1: ["#e69f00", "#8f5f00", "#ffcf6a"], 2: BASE[2] } : pid === "contrast" ? { 1: ["#f4f4f4", "#9a9a9a", "#ffffff"], 2: BASE[2] } : BASE);
// { 1: "Red" | "Orange" | "White", 2: "Black" }: named from the main colour of each side as drawn.
export const sideNames = (col) => ({ 1: colourName(col[1][0]), 2: colourName(col[2][0]) });

export default {
  size: (aspect) => (aspect >= 1.2 ? [940, 640] : [640, Math.round(Math.min(1000, Math.max(780, 640 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const COL = sideColours((ctx.pal && ctx.pal.id) || "standard");
    // Side names follow the colours actually drawn ("Orange" / "White" with the colour-blind palettes, never "Red").
    const NAMES = sideNames(COL);
    const W = ctx.W, H = ctx.H, wide = W > H;
    const Q = 72, BX = wide ? 32 : 32, BY = wide ? 32 : Math.round((H - Q * 8) / 2) + 10;
    const ai = ctx.mode === "ai";
    const depth = [2, 5, 9][ctx.diff] ?? 5;
    let g = newGame(), hist = [], moves = [], st = status(g), sel = -1, prefix = [], thinking = false, anim = null, last = null, lost = { 1: 0, 2: 0 };
    const cur = gridCursor(8, 8, { x: 2, y: 5 });
    let restoring = false;
    const human = () => !st.over && (!ai || g.turn === 1);
    const cand = () => st.moves.filter((m) => prefix.length && prefix.every((x, i) => m.path[i] === x));
    const nextTargets = () => [...new Set(cand().map((m) => m.path[prefix.length]).filter((x) => x != null))];
    const movable = () => new Set(st.moves.map((m) => m.path[0]));
    const scr = (sq) => [BX + (sq & 7) * Q, BY + (sq >> 3) * Q];
    const hit = (x, y) => { const c = Math.floor((x - BX) / Q), r = Math.floor((y - BY) / Q); return c < 0 || c > 7 || r < 0 || r > 7 ? -1 : r * 8 + c; };

    function hud() { ctx.hud({ Turn: st.over ? "—" : thinking ? "Thinking…" : ai ? (g.turn === 1 ? "You" : "Computer") : NAMES[g.turn], [NAMES[1]]: 12 - lost[1], [NAMES[2]]: 12 - lost[2] }); }
    function recount() { lost = { 1: 12 - g.board.filter((v) => owner(v) === 1).length, 2: 12 - g.board.filter((v) => owner(v) === 2).length }; }
    function doMove(m, animate = true) {
      hist.push(g); moves.push(m);
      const piece = g.board[m.path[0]];
      const before = g.board;
      g = play(g, m);
      last = m; sel = -1; prefix = [];
      if (animate) anim = { m, piece, t: 0, board: before };
      st = status(g); recount();
      if (m.caps.length) { ctx.sfx("hit"); if (m.caps.length > 1) ctx.sfx("combo"); } else ctx.sfx("place");
      if (!isKing(piece) && isKing(g.board[m.path[m.path.length - 1]])) ctx.sfx("power");
      ctx.haptic("tap"); hud(); ctx.save();
      { const sqName = (i) => "abcdefgh"[i % 8] + (8 - (i >> 3)); const mover = owner(piece) === 1 ? (ai ? "You" : NAMES[1]) : ai ? "Computer" : NAMES[2];
        ctx.announce(`${mover}: ${m.path.map(sqName).join(m.caps.length ? " takes " : " to ")}${m.caps.length > 1 ? `, ${m.caps.length} captured` : ""}${!isKing(piece) && isKing(g.board[m.path[m.path.length - 1]]) ? ", crowned king" : ""}`); }
      if (st.over) return finish();
      if (ai && g.turn === 2 && !restoring) think();
    }
    function finish() {
      const w = st.winner, detail = `${st.reason[0].toUpperCase() + st.reason.slice(1)} · ${Math.ceil(hist.length / 2)} moves`;
      ctx.later(() => {
        if (!w) ctx.end({ title: "Draw", detail });
        else if (ai) ctx.end({ won: w === 1, title: w === 1 ? "You win!" : "The computer wins", detail });
        else ctx.end({ title: `${NAMES[w]} wins!`, detail });
      }, 1100 + (anim ? 400 : 0));
    }
    function think() {
      thinking = true; hud();
      const h0 = hist.length;
      ctx.later(() => {
        if (hist.length !== h0 || st.over) { thinking = false; return; }
        const m = bestMove(g.board, 2, depth, ctx.rng, ctx.diff === 0 ? 120 : 0);
        thinking = false;
        if (m) doMove(m);
      }, 450);
    }
    function undo() {
      if (!hist.length || anim) return;
      thinking = false;
      if (ai) { do { g = hist.pop(); moves.pop(); } while (hist.length && g.turn !== 1); }
      else { g = hist.pop(); moves.pop(); }
      st = status(g); sel = -1; prefix = []; last = null; recount();
      ctx.sfx("flip"); hud(); ctx.save();
    }
    function choose(sq) { // click / A on a square
      if (!human() || thinking || anim) return;
      if (prefix.length && nextTargets().includes(sq)) {
        prefix.push(sq);
        const c = cand();
        const done = c.find((m) => m.path.length === prefix.length);
        if (done) doMove(done); else ctx.sfx("select");
        return;
      }
      if (movable().has(sq)) { sel = sq; prefix = [sq]; ctx.sfx("select"); return; }
      if (owner(g.board[sq]) === g.turn) { ctx.sfx("error"); ctx.toast(st.moves[0].caps.length ? "You must capture!" : "That piece can't move."); return; }
      sel = -1; prefix = [];
    }

    if (saved) { restoring = true; for (const m of saved.moves || []) { const mm = st.moves.find((x) => sameMove(x, m)); if (!mm) break; doMove(mm, false); } restoring = false; if (ai && g.turn === 2 && !st.over && !thinking) think(); }
    hud();

    return {
      get animating() { return !!anim || cur.visible || thinking; },
      update(dt) { if (anim) { anim.t += dt / 0.17; if (anim.t >= anim.m.path.length - 1) { anim = null; ctx.dirty(); } } },
      button(b, p, repeat) {
        if (["up", "down", "left", "right"].includes(b)) { if (!cur.visible) cur.visible = true; else cur.move(b); ctx.sfx("move"); }
        else if (b === "a" && !repeat) { cur.visible = true; choose(cur.y * 8 + cur.x); }
        else if (b === "b" && !repeat) { if (prefix.length) { sel = -1; prefix = []; } else undo(); }
      },
      key(e) { if (e.key === "u" || e.key === "U") { undo(); return true; } return false; },
      pointer(type, x, y) {
        if (type !== "down") return;
        cur.visible = false;
        const sq = hit(x, y);
        if (sq >= 0) choose(sq);
        else if (btnHit(x, y)) undo();
      },
      serialize: () => ({ moves: moves.slice() }),
      draw(gc) { drawAll(gc); },
    };

    function btnRect() { return wide ? { x: BX + Q * 8 + 30, y: BY + Q * 8 - 50, w: W - (BX + Q * 8 + 30) - 30, h: 50 } : { x: W - 170, y: BY - 64, w: 140, h: 44 }; }
    function btnHit(x, y) { const r = btnRect(); return hist.length && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }

    function piece(gc, v, x, y, a = 1) {
      const [c1, c2, c3] = COL[owner(v)];
      gc.globalAlpha = a;
      gc.fillStyle = "rgba(0,0,0,.3)"; gc.beginPath(); gc.ellipse(x + 2, y + 6, Q * 0.38, Q * 0.34, 0, 0, TAU); gc.fill();
      circle(gc, x, y + 4, Q * 0.38, c2);
      circle(gc, x, y, Q * 0.38, c1);
      gc.strokeStyle = c3; gc.lineWidth = 2.5;
      gc.beginPath(); gc.arc(x, y, Q * 0.27, 0, TAU); gc.stroke();
      gc.beginPath(); gc.arc(x, y, Q * 0.18, 0, TAU); gc.stroke();
      if (isKing(v)) {
        gc.fillStyle = "#ffd23f"; gc.strokeStyle = "#8a6400"; gc.lineWidth = 1.5;
        gc.beginPath(); const s = Q * 0.2;
        gc.moveTo(x - s, y + s * 0.6); gc.lineTo(x - s, y - s * 0.4); gc.lineTo(x - s * 0.5, y); gc.lineTo(x, y - s * 0.8); gc.lineTo(x + s * 0.5, y); gc.lineTo(x + s, y - s * 0.4); gc.lineTo(x + s, y + s * 0.6); gc.closePath();
        gc.fill(); gc.stroke();
      }
      gc.globalAlpha = 1;
    }
    function drawAll(gc) {
      const t = performance.now() / 1000;
      const bg = gc.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#2b1d14"); bg.addColorStop(1, "#160e09");
      gc.fillStyle = bg; gc.fillRect(0, 0, W, H);
      fillRR(gc, BX - 14, BY - 14, Q * 8 + 28, Q * 8 + 28, 14, "#6b4426");
      const board = anim ? anim.board : g.board;
      const mov = human() && !thinking && !anim ? movable() : new Set();
      const targets = prefix.length ? nextTargets() : [];
      for (let sq = 0; sq < 64; sq++) {
        const [x, y] = scr(sq), dark = ((sq >> 3) + (sq & 7)) % 2 === 1;
        gc.fillStyle = dark ? "#7d5233" : "#efd9b4"; gc.fillRect(x, y, Q, Q);
        if (last && !anim && last.path.includes(sq)) { gc.fillStyle = "rgba(255,214,64,.25)"; gc.fillRect(x, y, Q, Q); }
        if (prefix.includes(sq)) { gc.fillStyle = "rgba(90,200,120,.45)"; gc.fillRect(x, y, Q, Q); }
        if (mov.has(sq) && !prefix.length) { gc.strokeStyle = "rgba(255,230,140,.6)"; gc.lineWidth = 3; gc.strokeRect(x + 3, y + 3, Q - 6, Q - 6); }
      }
      // pieces (during an animation draw the old board minus the mover, captured pieces fading)
      for (let sq = 0; sq < 64; sq++) {
        const v = anim ? board[sq] : g.board[sq];
        if (!v) continue;
        if (anim && sq === anim.m.path[0]) continue;
        let a = 1;
        if (anim) { const i = anim.m.caps.indexOf(sq); if (i >= 0) a = Math.max(0, Math.min(1, i + 1 - anim.t + 0.6)); }
        const [x, y] = scr(sq);
        piece(gc, v, x + Q / 2, y + Q / 2, a);
      }
      if (anim) {
        const seg = Math.min(anim.m.path.length - 2, Math.floor(anim.t)), k = anim.t - seg;
        const [x0, y0] = scr(anim.m.path[seg]), [x1, y1] = scr(anim.m.path[seg + 1]);
        const hop = anim.m.caps.length ? Math.sin(Math.PI * Math.min(1, k)) * 14 : 0;
        piece(gc, anim.piece, x0 + (x1 - x0) * Math.min(1, k) + Q / 2, y0 + (y1 - y0) * Math.min(1, k) + Q / 2 - hop);
      }
      for (const sq of targets) { const [x, y] = scr(sq); circle(gc, x + Q / 2, y + Q / 2, Q * 0.14, "rgba(120,255,160,.75)"); }
      if (cur.visible) { const [x, y] = scr(cur.y * 8 + cur.x); focusRing(gc, x + 3, y + 3, Q - 6, Q - 6, "#5ec8ff", t, 6); }
      // side info
      const info = st.over ? "Game over" : thinking ? "Computer is thinking…" : st.moves[0]?.caps.length && human() ? "Capture is compulsory" : ai ? (g.turn === 1 ? `Your move (${NAMES[1]})` : "") : `${NAMES[g.turn]} to move`;
      const r = btnRect();
      if (wide) {
        const px = BX + Q * 8 + 30, pw = W - px - 30;
        text(gc, ai ? "Computer · " + ctx.diffName : NAMES[2], px, BY + 16, { size: 18, color: "#f3e5d3", align: "left" });
        for (let i = 0; i < lost[1]; i++) piece(gc, 1, px + 20 + (i % 6) * 34, BY + 60 + Math.floor(i / 6) * 34, 1);
        text(gc, ai ? "You" : NAMES[1], px, BY + Q * 8 - 150, { size: 18, color: "#f3e5d3", align: "left" });
        for (let i = 0; i < lost[2]; i++) piece(gc, 2, px + 20 + (i % 6) * 34, BY + Q * 8 - 110 + Math.floor(i / 6) * 34, 1);
        text(gc, info, px + pw / 2, BY + Q * 4, { size: 18, color: "#ffd66b" });
      } else {
        text(gc, info, BX, BY - 42, { size: 18, color: "#ffd66b", align: "left" });
        text(gc, `${NAMES[1]} ${12 - lost[1]}  ·  ${NAMES[2]} ${12 - lost[2]}`, W / 2, BY + Q * 8 + 44, { size: 18, color: "#f3e5d3" });
      }
      fillRR(gc, r.x, r.y, r.w, r.h, 10, hist.length ? "rgba(255,255,255,.14)" : "rgba(255,255,255,.05)");
      text(gc, "Undo (U)", r.x + r.w / 2, r.y + r.h / 2, { size: 16, color: hist.length ? "#f3e5d3" : "#7a6a5a" });
    }
  },
};
