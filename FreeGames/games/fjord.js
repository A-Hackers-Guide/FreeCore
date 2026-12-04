// Fjord Siege — tafl-family king's escape on a 9×9 or 7×7 board, vs the computer or hot-seat.
import { newGame, legalMoves, play, status, replay, bestMove, sqName, owner, isCorner, throneOf, kingSquare, ATT, DEF, KING } from "../logic/fjord.js";
import { compute } from "../lib/worker.js";
import { text, fillRR, rr, circle, gridCursor, focusRing, alpha, shade, TAU } from "../lib/draw.js";
import { playerName } from "../lib/palette.js";

const ROLE = { 1: "Attackers", 2: "Defenders" };
const ONE = { 1: "Attacker", 2: "Defender", 3: "King" };

export default {
  size: (aspect) => (aspect >= 1.2 ? [1000, 660] : [640, Math.round(Math.min(1200, Math.max(900, 640 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    // --- settings and saved data (validated: a corrupt save throws so the runner starts fresh)
    let n = Number(saved ? saved.n : ctx.opt("size")) || 9;
    if (n !== 7 && n !== 9) { if (saved) throw new Error("bad board size"); n = 9; }
    const ai = ctx.mode !== "pvp";
    const humanSide = saved ? (saved.side === ATT ? ATT : DEF) : String(ctx.opt("side") || "def") === "att" ? ATT : DEF;
    if (saved && !Array.isArray(saved.moves)) throw new Error("bad save");
    let moves = saved ? saved.moves.map((m) => { if (!Array.isArray(m) || m.length !== 2 || !m.every(Number.isInteger)) throw new Error("bad move"); return [m[0], m[1]]; }) : [];
    let s, st, capsLog;
    function rebuild() { const r = replay(n, moves); s = r.state; capsLog = r.caps; st = status(s); }
    rebuild(); // throws on illegal moves in the save

    // colours: defenders = player colour 1, attackers = player colour 2
    const COL = { [DEF]: ctx.pal.players[0], [ATT]: ctx.pal.players[1] };
    const CN = { [DEF]: playerName(ctx.pal, 0), [ATT]: playerName(ctx.pal, 1) };
    const who = (side) => (ai ? (side === humanSide ? "You" : "Computer") : ROLE[side]);

    // --- geometry
    const boardPx = wide ? Math.min(H - 48, W - 340) : Math.min(W - 40, H - 330);
    const Q = Math.floor(boardPx / n), BS = Q * n;
    const BX = wide ? 28 : Math.round((W - BS) / 2), BY = wide ? Math.round((H - BS) / 2) : 150;
    const scr = (i) => [BX + (i % n) * Q, BY + ((i / n) | 0) * Q];
    const hit = (x, y) => { const c = Math.floor((x - BX) / Q), r = Math.floor((y - BY) / Q); return c < 0 || c >= n || r < 0 || r >= n ? -1 : r * n + c; };
    const th = throneOf(n);

    let sel = -1, thinking = false, anim = null, last = null, gone = false, endT = 0, msg = "";
    const cur = gridCursor(n, n, { x: (n - 1) / 2, y: n - 1 });
    cur.visible = !!ctx.tv;
    const human = () => !st.over && (!ai || s.turn === humanSide);
    const myMoves = () => (human() && !thinking ? legalMoves(s) : []);
    const targetsOf = (f) => myMoves().filter((m) => m[0] === f).map((m) => m[1]);
    if (moves.length) { const m = moves[moves.length - 1]; last = m; }

    function hud() {
      const count = (v) => s.board.filter((x) => x === v).length;
      ctx.hud({ Turn: st.over ? "—" : thinking ? "Thinking…" : who(s.turn), Attackers: count(ATT), Defenders: count(DEF) + count(KING) }); // the king counts, as on the side panel
    }
    function situation() {
      if (st.over) return resultText();
      const k = kingSquare(s.board);
      return `${who(s.turn)} to move (${ROLE[s.turn].toLowerCase()}). King on ${sqName(n, k)}. ${s.board.filter((x) => x === ATT).length} attackers, ${s.board.filter((x) => x === DEF).length} defenders. ${s.quiet} moves since the last capture.`;
    }
    function resultText() {
      if (!st.winner) return "Draw: " + st.reason;
      if (ai) return st.winner === humanSide ? "You win: " + st.reason : "The computer wins: " + st.reason;
      return ROLE[st.winner] + " win: " + st.reason;
    }

    function doMove(m, animate = true) {
      const piece = s.board[m[0]];
      const before = s.board.slice();
      const r = play(s, m);
      moves.push([m[0], m[1]]);
      s = r.state; capsLog.push(r.caps); st = status(s);
      last = m; sel = -1;
      anim = animate && !ctx.reducedMotion ? { m, piece, t: 0, board: before, caps: r.caps } : null;
      ctx.sfx(r.caps.length ? "hit" : "place", { pitch: piece === ATT ? 0.9 : 1.1 }); ctx.haptic("tap");
      ctx.announce(`${ai ? who(owner(piece)) + ", " : ""}${ONE[piece]} ${sqName(n, m[0])} to ${sqName(n, m[1])}${r.caps.length ? ", captured " + r.caps.map((c) => sqName(n, c)).join(" and ") : ""}${st.over ? ". " + resultText() : ". " + who(s.turn) + " to move"}`);
      hud(); ctx.save(); ctx.dirty();
      if (st.over) return finish();
      if (ai && s.turn !== humanSide) think();
    }
    function finish() {
      endT = 0;
      const plies = moves.length, mine = Math.ceil(plies / 2);
      const detail = `${st.reason[0].toUpperCase() + st.reason.slice(1)} · ${mine} moves · ${n}×${n}`;
      if (ai && st.winner === humanSide) {
        ctx.badge(humanSide === DEF ? "escape" : "siege");
        if (ctx.diff === 2) ctx.badge("hard");
        if (humanSide === DEF && Math.floor(plies / 2) <= 25) ctx.badge("quick");
      } else if (!ai && st.winner === DEF && Math.floor(plies / 2) <= 25) ctx.badge("quick");
      ctx.later(() => {
        if (!st.winner) ctx.end({ title: "Draw", detail });
        else if (ai) ctx.end({ won: st.winner === humanSide, title: st.winner === humanSide ? "You win!" : "The computer wins", detail });
        else ctx.end({ title: `${ROLE[st.winner]} win!`, detail });
      }, ctx.reducedMotion ? 900 : 1500);
    }
    function think() {
      thinking = true; hud();
      const len = moves.length;
      ctx.later(async () => {
        if (moves.length !== len || st.over) { thinking = false; hud(); return; }
        let m = await compute("fjord", "bestMove", [s.board.slice(), n, s.turn, s.quiet, ctx.diff, (ctx.rng() * 4294967296) >>> 0]);
        if (gone) return;
        thinking = false;
        if (moves.length !== len || st.over) { hud(); return; }
        const legal = legalMoves(s);
        if (!Array.isArray(m) || !legal.some((x) => x[0] === m[0] && x[1] === m[1])) m = bestMove(s.board, n, s.turn, 0, ctx.rng, { quiet: s.quiet, ms: 150 }) || legal[0];
        if (m) doMove(m);
      }, 250);
    }
    function undo() {
      if (thinking || !moves.length) return;
      anim = null;
      if (ai) { do moves.pop(); while (moves.length && replay(n, moves).state.turn !== humanSide); }
      else moves.pop();
      rebuild(); sel = -1; last = moves.length ? moves[moves.length - 1] : null; msg = "";
      ctx.sfx("flip"); hud(); ctx.save(); ctx.dirty();
      ctx.announce("Move undone. " + situation());
      if (ai && s.turn !== humanSide && !st.over) think();
    }
    function choose(i) {
      if (!human() || thinking || i < 0) return;
      if (anim) { anim = null; ctx.dirty(); } // a tap during the slide finishes it instead of being dropped
      if (sel >= 0 && targetsOf(sel).includes(i)) { doMove([sel, i]); return; }
      const v = s.board[i];
      if (v && owner(v) === s.turn) {
        if (!targetsOf(i).length) { ctx.sfx("error"); ctx.toast("That piece is boxed in."); sel = -1; return; }
        sel = i; ctx.sfx("select");
        ctx.announce(`${ONE[v]} on ${sqName(n, i)} picked up, ${targetsOf(i).length} squares to go`);
        return;
      }
      if (v) { ctx.sfx("error"); ctx.announce(`That is ${owner(v) === ATT ? "an attacker" : "a defender"}. You play the ${ROLE[s.turn].toLowerCase()}.`); }
      else if (sel >= 0) { ctx.sfx("error"); if (i === th || isCorner(n, i)) ctx.toast("Only the king may stop there."); }
      sel = -1;
    }

    // --- buttons
    function buttons() {
      if (wide) { const x = BX + BS + 30, w = W - x - 28; return [{ id: "undo", x, y: H - 90, w, h: 60, label: "Undo (U)", on: moves.length > 0 && !thinking }]; }
      return [{ id: "undo", x: 20, y: H - 96, w: W - 40, h: 72, label: "Undo", on: moves.length > 0 && !thinking }];
    }
    const btnAt = (x, y) => buttons().find((b) => b.on && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);

    hud();
    if (!saved || !moves.length) ctx.later(() => ctx.announce(ai ? `You play the ${ROLE[humanSide].toLowerCase()}. ${humanSide === DEF ? "Get the king to a corner tower." : "Capture the king: trap it between two attackers, or box it in on four sides on and beside the throne."}` : "Attackers move first. Defenders win by getting the king to a corner."), 900);
    if (ai && s.turn !== humanSide && !st.over) think();

    return {
      get animating() { return !!anim || cur.visible || thinking || st.over; },
      update(dt) {
        if (anim) { anim.t += dt / 0.22; if (anim.t >= 1) { anim = null; ctx.dirty(); } }
        if (st.over) endT += dt;
      },
      button(b, p, repeat) {
        if (b === "up" || b === "down" || b === "left" || b === "right") { if (!cur.visible) cur.visible = true; else cur.move(b); ctx.sfx("move"); }
        else if (b === "a" && !repeat) { if (!cur.visible) { cur.visible = true; return; } choose(cur.y * n + cur.x); }
        else if (b === "b" && !repeat) { if (sel >= 0) { sel = -1; ctx.announce("Selection cancelled"); } else undo(); }
        else if (b === "c" && !repeat) ctx.announce(situation());
      },
      key(e) {
        const k = e.key.toLowerCase();
        if (k === "u") { undo(); return true; }
        if (k === "i") { ctx.announce(situation(), { assertive: true }); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "down") return;
        const bt = btnAt(x, y);
        if (bt) { if (bt.id === "undo") undo(); return; }
        const i = hit(x, y);
        if (i >= 0) { cur.visible = false; cur.x = i % n; cur.y = (i / n) | 0; choose(i); }
      },
      serialize: () => ({ n, side: humanSide, moves: moves.map((m) => m.slice()) }),
      destroy() { gone = true; },
      get debug() { return { n, board: s.board.slice(), turn: s.turn, st, thinking, humanSide, sel, anim: !!anim, quiet: s.quiet }; },
      draw(g) { drawAll(g); },
    };

    /* ---------------------------------------------------------------- draw */
    function piece(g, v, x, y, a = 1) {
      const side = owner(v), c = COL[side], R = Q * 0.36;
      g.globalAlpha = a;
      g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(x + 2, y + 5, R, R * 0.9, 0, 0, TAU); g.fill();
      const gr = g.createRadialGradient(x - R * 0.35, y - R * 0.4, R * 0.1, x, y, R);
      gr.addColorStop(0, shade(c, 0.35)); gr.addColorStop(1, shade(c, -0.3));
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill();
      g.strokeStyle = shade(c, -0.55); g.lineWidth = 2; g.stroke();
      if (ctx.pal.shapes && v !== KING) {
        g.fillStyle = "rgba(0,0,0,.55)";
        if (side === ATT) { g.beginPath(); g.moveTo(x, y - R * 0.45); g.lineTo(x + R * 0.45, y); g.lineTo(x, y + R * 0.45); g.lineTo(x - R * 0.45, y); g.closePath(); g.fill(); }
        else { g.lineWidth = Math.max(2, R * 0.16); g.strokeStyle = "rgba(0,0,0,.55)"; g.beginPath(); g.arc(x, y, R * 0.42, 0, TAU); g.stroke(); }
      }
      if (v === KING) {
        const k = R * 0.62;
        g.fillStyle = "#ffd23f"; g.strokeStyle = "#7a5800"; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(x - k, y + k * 0.5); g.lineTo(x - k, y - k * 0.35); g.lineTo(x - k * 0.5, y + k * 0.05); g.lineTo(x, y - k * 0.75); g.lineTo(x + k * 0.5, y + k * 0.05); g.lineTo(x + k, y - k * 0.35); g.lineTo(x + k, y + k * 0.5); g.closePath(); g.fill(); g.stroke();
      }
      g.globalAlpha = 1;
    }
    function tower(g, x, y) {
      g.fillStyle = "#5a4526"; g.fillRect(x + 2, y + 2, Q - 4, Q - 4);
      g.fillStyle = "#7a6038";
      const m = Q * 0.18;
      for (let k = 0; k < 3; k++) g.fillRect(x + m + k * ((Q - 2 * m) / 3) + 2, y + m, (Q - 2 * m) / 3 - 4, Q * 0.16);
      g.fillRect(x + m, y + m + Q * 0.16, Q - 2 * m, Q - 2 * m - Q * 0.16);
      g.fillStyle = "#2f2414"; rr(g, x + Q / 2 - Q * 0.1, y + Q - m - Q * 0.26, Q * 0.2, Q * 0.26, Q * 0.1).fill();
    }
    function drawAll(g) {
      const t = performance.now() / 1000;
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#1d3344"); bg.addColorStop(1, "#0b141c");
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      // fjord waves behind the board
      g.strokeStyle = "rgba(160,200,230,.07)"; g.lineWidth = 2;
      for (let k = 0; k < 10; k++) { g.beginPath(); const y = 30 + k * (H / 10); for (let x = 0; x <= W; x += 20) g.lineTo(x, y + Math.sin(x / 50 + k) * 5); g.stroke(); }
      fillRR(g, BX - 14, BY - 14, BS + 28, BS + 28, 12, "#6b5530");
      const board = anim ? anim.board : s.board;
      const sels = sel >= 0 ? targetsOf(sel) : [];
      for (let i = 0; i < n * n; i++) {
        const [x, y] = scr(i), alt = (((i / n) | 0) + (i % n)) % 2;
        g.fillStyle = alt ? "#d4bd8e" : "#ddc89c"; g.fillRect(x, y, Q, Q);
        g.strokeStyle = "rgba(107,85,48,.45)"; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, Q - 1, Q - 1);
        if (isCorner(n, i)) tower(g, x, y);
        if (i === th) { g.fillStyle = "#b39b68"; g.fillRect(x + 3, y + 3, Q - 6, Q - 6); g.strokeStyle = "#7a6038"; g.lineWidth = 2; g.strokeRect(x + Q * 0.2, y + Q * 0.2, Q * 0.6, Q * 0.6); }
        if (last && !anim && (last[0] === i || last[1] === i)) { g.fillStyle = "rgba(255,214,64,.28)"; g.fillRect(x, y, Q, Q); }
        if (i === sel) { g.fillStyle = alpha(ctx.pal.good, 0.45); g.fillRect(x, y, Q, Q); }
      }
      for (let i = 0; i < n * n; i++) {
        const v = board[i];
        if (!v || (anim && i === anim.m[0])) continue;
        let a = 1;
        if (anim && anim.caps.includes(i)) a = Math.max(0, 1 - anim.t * 1.2);
        const [x, y] = scr(i);
        piece(g, v, x + Q / 2, y + Q / 2, a);
      }
      if (anim) {
        const [x0, y0] = scr(anim.m[0]), [x1, y1] = scr(anim.m[1]), k = Math.min(1, anim.t), e = 1 - (1 - k) * (1 - k);
        piece(g, anim.piece, x0 + (x1 - x0) * e + Q / 2, y0 + (y1 - y0) * e + Q / 2);
      }
      for (const i of sels) { const [x, y] = scr(i); circle(g, x + Q / 2, y + Q / 2, Q * 0.13, alpha(ctx.pal.good, 0.9)); }
      if (st.over && st.winner) {
        const k = kingSquare(s.board);
        if (k >= 0) { const [x, y] = scr(k); g.strokeStyle = alpha("#fff3a8", 0.6 + 0.4 * Math.sin(t * 6)); g.lineWidth = 5; g.strokeRect(x + 3, y + 3, Q - 6, Q - 6); }
      }
      if (cur.visible) { const i = cur.y * n + cur.x, [x, y] = scr(i); focusRing(g, x + 3, y + 3, Q - 6, Q - 6, "#5ec8ff", t, 6); }

      // files / ranks
      for (let k = 0; k < n; k++) {
        text(g, "abcdefghi"[k], BX + k * Q + Q / 2, BY + BS + 8, { size: 11, color: "#3a2a12", base: "middle" });
        text(g, String(n - k), BX - 7, BY + k * Q + Q / 2, { size: 11, color: "#3a2a12" });
      }

      // panel
      const info = st.over ? resultText() : thinking ? "Computer is thinking…" : msg || (ai ? (s.turn === humanSide ? "Your move" : "") : `${ROLE[s.turn]} to move`);
      const goal = (side) => (side === DEF ? "King to a corner" : "Trap the king");
      const row = (x, y, w, side) => {
        fillRR(g, x, y, w, 66, 12, s.turn === side && !st.over ? "rgba(255,255,255,.14)" : "rgba(255,255,255,.05)");
        piece(g, side === DEF ? KING : ATT, x + 34, y + 33, 1);
        text(g, `${ROLE[side]}${ai ? (side === humanSide ? " · You" : " · Computer") : ""}`, x + 66, y + 24, { size: 17, color: "#eef4fa", align: "left" });
        text(g, `${CN[side]} · ${goal(side)} · ${s.board.filter((v) => owner(v) === side).length} left`, x + 66, y + 47, { size: 13, color: "#a9bccb", align: "left", weight: 500 });
      };
      if (wide) {
        const px = BX + BS + 30, pw = W - px - 28;
        row(px, BY, pw, ATT);
        row(px, BY + 80, pw, DEF);
        text(g, info, px + pw / 2, BY + 196, { size: 18, color: "#ffd66b" });
        if (ai && ctx.diffName) text(g, "Computer: " + ctx.diffName, px + pw / 2, BY + 226, { size: 14, color: "#a9bccb", weight: 500 });
        text(g, `${s.quiet}/150 moves since a capture`, px + pw / 2, BY + 252, { size: 13, color: "#7f93a3", weight: 500 });
        text(g, "I: read out the board", px + pw / 2, BY + 278, { size: 13, color: "#7f93a3", weight: 500 });
      } else {
        const pw = (W - 52) / 2;
        const r2 = (x, side) => {
          fillRR(g, x, 18, pw, 60, 12, s.turn === side && !st.over ? "rgba(255,255,255,.14)" : "rgba(255,255,255,.05)");
          piece(g, side === DEF ? KING : ATT, x + 30, 48, 1);
          text(g, ai ? (side === humanSide ? "You" : "Computer") : ROLE[side], x + 58, 38, { size: 16, color: "#eef4fa", align: "left" });
          text(g, `${CN[side]} · ${s.board.filter((v) => owner(v) === side).length}`, x + 58, 60, { size: 13, color: "#a9bccb", align: "left", weight: 500 });
        };
        r2(20, ATT); r2(32 + pw, DEF);
        text(g, info, W / 2, 112, { size: 19, color: "#ffd66b" });
        text(g, ai ? `You: ${goal(humanSide).toLowerCase()}` : "Attackers trap the king · Defenders reach a corner", W / 2, BY + BS + 46, { size: 15, color: "#a9bccb", weight: 500 });
      }
      for (const b of buttons()) {
        fillRR(g, b.x, b.y, b.w, b.h, 14, b.on ? "rgba(255,255,255,.15)" : "rgba(255,255,255,.05)");
        text(g, b.label, b.x + b.w / 2, b.y + b.h / 2, { size: 19, color: b.on ? "#fff" : "#5f6f7c" });
      }
    }
  },
};
