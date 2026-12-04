// Flipside — reversi-style disc flipping vs the computer or hot-seat.
import { newBoard, legalMoves, applyMove, flips, count, nextTurn, bestMove } from "../logic/reversi.js";
import { text, fillRR, circle, gridCursor, focusRing, TAU } from "../lib/draw.js";

const NAMES = { 1: "Dark", 2: "Light" };
const DISC = { 1: ["#22252b", "#050608", "#4a4f58"], 2: ["#f4f1ea", "#b9b3a6", "#ffffff"] };

export default {
  size: (aspect) => (aspect >= 1.2 ? [940, 640] : [640, Math.round(Math.min(1000, Math.max(780, 640 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    const Q = 72, BX = 32, BY = wide ? 32 : Math.round((H - Q * 8) / 2) + 10;
    const ai = ctx.mode === "ai";
    const depth = [1, 3, 5][ctx.diff] ?? 3;
    let b = newBoard(), turn = 1, moves = [], hist = [], legal = legalMoves(b, 1), over = null, thinking = false, last = -1;
    let flipAnim = new Map(), hover = -1, msg = "";
    const cur = gridCursor(8, 8, { x: 3, y: 2 });
    let restoring = false;
    const human = () => !over && (!ai || turn === 1);
    const scr = (sq) => [BX + (sq & 7) * Q, BY + (sq >> 3) * Q];
    const hit = (x, y) => { const c = Math.floor((x - BX) / Q), r = Math.floor((y - BY) / Q); return c < 0 || c > 7 || r < 0 || r > 7 ? -1 : r * 8 + c; };

    function hud() { const [d, l] = count(b); ctx.hud({ Turn: over ? "—" : thinking ? "Thinking…" : ai ? (turn === 1 ? "You" : "Computer") : NAMES[turn], Dark: d, Light: l }); }
    function place(sq, animate = true) {
      if (over || !legal.includes(sq)) { ctx.sfx("error"); return; }
      const f = flips(b, turn, sq);
      hist.push({ b, turn });
      moves.push(sq);
      b = applyMove(b, turn, sq);
      last = sq;
      if (animate) { const r0 = sq >> 3, c0 = sq & 7; for (const i of f) flipAnim.set(i, { t: -Math.max(Math.abs((i >> 3) - r0), Math.abs((i & 7) - c0)) * 0.07, from: 3 - turn }); }
      ctx.sfx("place"); if (f.length >= 5) ctx.sfx("combo"); else ctx.sfx("flip", { pitch: 0.8 + f.length * 0.06 });
      ctx.haptic("tap");
      { const [d, l] = count(b); ctx.announce(`${ai ? (turn === 1 ? "You" : "Computer") : NAMES[turn]} played ${"abcdefgh"[sq & 7]}${(sq >> 3) + 1}, flipped ${f.length}. Dark ${d}, Light ${l}`); }
      const n = nextTurn(b, turn);
      msg = "";
      if (n.over) { over = n; legal = []; hud(); ctx.save(); return finish(); }
      if (n.passed) { msg = `${ai ? (turn === 1 ? "Computer" : "You") : NAMES[3 - turn]} must pass`; ctx.toast(msg); }
      turn = n.turn; legal = legalMoves(b, turn);
      hud(); ctx.save();
      if (ai && turn === 2 && !restoring) think();
    }
    function finish() {
      const [d, l] = over.counts, detail = `Dark ${d} · Light ${l}`;
      ctx.later(() => {
        if (!over.winner) ctx.end({ title: "Draw", detail });
        else if (ai) ctx.end({ won: over.winner === 1, title: over.winner === 1 ? "You win!" : "The computer wins", detail });
        else ctx.end({ title: `${NAMES[over.winner]} wins!`, detail });
      }, 1400);
    }
    function think() {
      thinking = true; hud();
      const h0 = hist.length;
      ctx.later(() => {
        if (hist.length !== h0 || over) { thinking = false; return; }
        const m = bestMove(b, 2, depth, ctx.rng, ctx.diff === 0 ? 60 : 0);
        thinking = false;
        if (m >= 0) place(m);
      }, 500);
    }
    function undo() {
      if (!hist.length) return;
      thinking = false;
      const pop = () => { const h = hist.pop(); moves.pop(); b = h.b; turn = h.turn; };
      if (ai) { do pop(); while (hist.length && turn !== 1); }
      else pop();
      over = null; legal = legalMoves(b, turn); last = moves.length ? moves[moves.length - 1] : -1; flipAnim.clear(); msg = "";
      ctx.sfx("flip"); hud(); ctx.save();
    }

    if (saved) {
      restoring = true;
      for (const sq of saved.moves || []) { if (!legal.includes(sq)) break; place(sq, false); }
      restoring = false;
      if (ai && turn === 2 && !over && !thinking) think();
    }
    hud();

    return {
      get animating() { return flipAnim.size > 0 || cur.visible || thinking; },
      update(dt) { if (!flipAnim.size) return; for (const [k, a] of flipAnim) { a.t += dt / 0.32; if (a.t >= 1) flipAnim.delete(k); } if (!flipAnim.size) ctx.dirty(); },
      button(bt, p, repeat) {
        if (["up", "down", "left", "right"].includes(bt)) { if (!cur.visible) cur.visible = true; else cur.move(bt); ctx.sfx("move"); }
        else if (bt === "a" && !repeat) { cur.visible = true; if (human() && !thinking) place(cur.y * 8 + cur.x); }
        else if (bt === "b" && !repeat) undo();
      },
      key(e) { if (e.key === "u" || e.key === "U") { undo(); return true; } return false; },
      pointer(type, x, y) {
        const sq = hit(x, y);
        if (type === "move") { hover = sq; ctx.dirty(); return; }
        if (type !== "down") return;
        cur.visible = false;
        if (sq >= 0) { if (human() && !thinking) place(sq); }
        else if (btnHit(x, y)) undo();
      },
      serialize: () => ({ moves: moves.slice() }),
      draw(g) { drawAll(g); },
    };

    function btnRect() { return wide ? { x: BX + Q * 8 + 30, y: BY + Q * 8 - 50, w: W - (BX + Q * 8 + 30) - 30, h: 50 } : { x: W - 170, y: BY - 64, w: 140, h: 44 }; }
    function btnHit(x, y) { const r = btnRect(); return hist.length && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }
    function disc(g, x, y, p, sx = 1, a = 1) {
      const [c1, c2, c3] = DISC[p], R = Q * 0.4;
      g.save(); g.globalAlpha = a; g.translate(x, y); g.scale(Math.max(0.04, sx), 1);
      g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.arc(2, 5, R, 0, TAU); g.fill();
      circle(g, 0, 3, R, c2);
      const gr = g.createRadialGradient(-R * 0.35, -R * 0.4, 2, 0, 0, R);
      gr.addColorStop(0, c3); gr.addColorStop(1, c1);
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
      g.restore();
    }
    function drawAll(g) {
      const t = performance.now() / 1000;
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#0f2a17"); bg.addColorStop(1, "#06130a");
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      fillRR(g, BX - 14, BY - 14, Q * 8 + 28, Q * 8 + 28, 14, "#3b2a1a");
      const felt = g.createRadialGradient(BX + Q * 4, BY + Q * 4, 20, BX + Q * 4, BY + Q * 4, Q * 6);
      felt.addColorStop(0, "#2f8a45"); felt.addColorStop(1, "#1d5e2d");
      g.fillStyle = felt; g.fillRect(BX, BY, Q * 8, Q * 8);
      g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 2;
      for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(BX + i * Q, BY); g.lineTo(BX + i * Q, BY + Q * 8); g.moveTo(BX, BY + i * Q); g.lineTo(BX + Q * 8, BY + i * Q); g.stroke(); }
      for (const [r, c] of [[2, 2], [2, 6], [6, 2], [6, 6]]) circle(g, BX + c * Q, BY + r * Q, 4, "rgba(0,0,0,.45)");
      for (let sq = 0; sq < 64; sq++) {
        const v = b[sq];
        const [x, y] = scr(sq);
        if (!v) continue;
        const fa = flipAnim.get(sq);
        if (fa && fa.t < 1) {
          const k = Math.max(0, fa.t);
          const showOld = k < 0.5;
          disc(g, x + Q / 2, y + Q / 2 - Math.sin(Math.PI * k) * 8, showOld ? fa.from : v, Math.abs(Math.cos(Math.PI * k)));
        } else disc(g, x + Q / 2, y + Q / 2, v);
        if (sq === last) circle(g, x + Q / 2, y + Q / 2, 5, "#e5484d");
      }
      if (human() && !thinking) for (const sq of legal) {
        const [x, y] = scr(sq);
        if (sq === hover || (cur.visible && sq === cur.y * 8 + cur.x)) disc(g, x + Q / 2, y + Q / 2, turn, 1, 0.45);
        else circle(g, x + Q / 2, y + Q / 2, 7, turn === 1 ? "rgba(0,0,0,.4)" : "rgba(255,255,255,.45)");
      }
      if (cur.visible) { const [x, y] = scr(cur.y * 8 + cur.x); focusRing(g, x + 3, y + 3, Q - 6, Q - 6, "#ffd23f", t, 6); }
      const [d, l] = count(b);
      const info = over ? "Game over" : thinking ? "Computer is thinking…" : msg || (ai ? (turn === 1 ? "Your move (Dark)" : "") : `${NAMES[turn]} to move`);
      const r = btnRect();
      if (wide) {
        const px = BX + Q * 8 + 30, pw = W - px - 30;
        const row = (y, p, label) => {
          fillRR(g, px, y, pw, 80, 14, turn === p && !over ? "rgba(255,255,255,.12)" : "rgba(255,255,255,.05)");
          disc(g, px + 40, y + 40, p);
          text(g, label, px + 80, y + 28, { size: 17, color: "#e9f5ec", align: "left" });
          text(g, String(p === 1 ? d : l), px + pw - 20, y + 42, { size: 34, color: "#fff", align: "right", weight: 800 });
        };
        row(BY, 2, ai ? "Computer · " + ctx.diffName : "Light");
        row(BY + 96, 1, ai ? "You" : "Dark");
        text(g, info, px + pw / 2, BY + 240, { size: 18, color: "#ffd66b" });
      } else {
        text(g, info, BX, BY - 42, { size: 18, color: "#ffd66b", align: "left" });
        disc(g, W / 2 - 110, BY + Q * 8 + 50, 1); text(g, String(d), W / 2 - 66, BY + Q * 8 + 50, { size: 28, color: "#fff", align: "left", weight: 800 });
        disc(g, W / 2 + 50, BY + Q * 8 + 50, 2); text(g, String(l), W / 2 + 94, BY + Q * 8 + 50, { size: 28, color: "#fff", align: "left", weight: 800 });
      }
      fillRR(g, r.x, r.y, r.w, r.h, 10, hist.length ? "rgba(255,255,255,.14)" : "rgba(255,255,255,.05)");
      text(g, "Undo (U)", r.x + r.w / 2, r.y + r.h / 2, { size: 16, color: hist.length ? "#e9f5ec" : "#6a7d6e" });
    }
  },
};
