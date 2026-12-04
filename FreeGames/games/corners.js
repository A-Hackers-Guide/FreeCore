// Corner Camps — race your ten pieces across the board into the opposite camp, stepping or
// hopping over pieces in chains. vs the computer or two players on one device.
import { N, MAX_PLIES, HOME, TARGET, inCamp, newBoard, destinations, moves as allMoves, apply, winner, bestMove, validBoard, dist } from "../logic/corners.js";
import { text, fillRR, rr, circle, focusRing, alpha, TAU } from "../lib/draw.js";
import { playerName } from "../lib/palette.js";

const COLS = "ABCDEFGH";
const sq = (i) => `${COLS[i % N]}${((i / N) | 0) + 1}`;

export default {
  size: (aspect) => (aspect >= 1.2 ? [1000, 660] : [640, Math.round(Math.min(1200, Math.max(900, 640 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    const ai = ctx.mode !== "pvp";
    let board, turn = 0, plies = 0, hist = [], last = [null, null], bestChain = 0, human = 0;
    if (saved) {
      if (!validBoard(saved.board)) throw new Error("corners: bad save");
      board = saved.board.slice(); turn = saved.turn === 1 ? 1 : 0; plies = saved.plies | 0;
      hist = Array.isArray(saved.hist) ? saved.hist.filter((h) => h && validBoard(h.board)).slice(-80) : [];
      last = Array.isArray(saved.last) ? saved.last : [null, null];
      bestChain = saved.bestChain | 0; human = saved.human === 1 ? 1 : 0;
    } else {
      board = newBoard();
      human = ai && String(ctx.opt("first") || "me") === "cpu" ? 1 : 0;
    }
    const cpu = 1 - human;
    const COL = [ctx.pal.players[0], ctx.pal.players[1]];
    const CN = [playerName(ctx.pal, 0), playerName(ctx.pal, 1)];
    const who = (p) => (ai ? (p === human ? "You" : "Computer") : CN[p]);

    /* ---------------------------------------------------------- layout */
    const area = wide ? { x: 24, y: 24, s: H - 48 } : { x: 20, y: 120, s: Math.min(W - 40, H - 120 - 150) };
    const S = Math.floor(area.s / N), BS = S * N;
    const BX = wide ? area.x : Math.round((W - BS) / 2), BY = area.y;
    const center = (i) => [BX + (i % N + 0.5) * S, BY + (((i / N) | 0) + 0.5) * S];
    const cellAt = (x, y) => { const c = Math.floor((x - BX) / S), r = Math.floor((y - BY) / S); return c < 0 || r < 0 || c >= N || r >= N ? -1 : r * N + c; };
    const btns = () => {
      const on = hist.length > 0 && !thinking && !over;
      if (wide) { const x = BX + BS + 36, w = W - x - 28; return [{ id: "undo", x, y: H - 90, w, h: 60, label: "Undo (U)", on }]; }
      return [{ id: "undo", x: 20, y: H - 96, w: W - 40, h: 72, label: "Undo", on }];
    };
    const btnAt = (x, y) => btns().find((b) => b.on && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);

    /* ------------------------------------------------------------ state */
    let sel = -1, dests = new Map(), cur = human === 0 ? 0 : N * N - 1, cursorOn = !!ctx.tv, thinking = false, gone = false, over = false;
    let anim = null; // { piece, path, t }
    const humanTurn = () => !over && !thinking && (!ai || turn === human);
    const inTargetCount = (p) => TARGET[p].filter((i) => board[i] === p).length;
    function hud() { const a = ai ? human : 0, b = 1 - a; ctx.hud({ Turn: over ? "—" : thinking ? "…" : who(turn), [ai ? "You" : CN[a]]: `${inTargetCount(a)}/10`, [ai ? "CPU" : CN[b]]: `${inTargetCount(b)}/10` }); }
    function describeSquare(i) {
      const v = board[i];
      const camp = inCamp(0, i) ? ` (${ai ? (human === 0 ? "your" : "computer's") : CN[0]} start camp)` : inCamp(1, i) ? ` (${ai ? (human === 1 ? "your" : "computer's") : CN[1]} start camp)` : "";
      return `${sq(i)}${camp}: ${v < 0 ? (dests.has(i) ? "you can move here" : "empty") : who(v) === "You" ? "your piece" : ai ? "computer piece" : CN[v] + " piece"}`;
    }
    function situation() {
      if (over) return "Game over.";
      const a = ai ? human : 0, b = 1 - a;
      return `${who(turn)} to move. ${who(a)} ${ai ? "have" : "has"} ${inTargetCount(a)} of 10 pieces home, ${who(b)} has ${inTargetCount(b)}. ${sel >= 0 ? `Selected ${sq(sel)}, ${dests.size} places to go.` : ""} Cursor on ${describeSquare(cur)}.`;
    }
    function select(i) {
      if (board[i] !== turn) return false;
      const d = destinations(board, i);
      if (!d.size) { ctx.sfx("error"); ctx.announce(`${sq(i)} can't move right now`); return false; }
      sel = i; dests = d;
      ctx.sfx("select");
      ctx.announce(`Picked up ${sq(i)}. ${d.size} place${d.size === 1 ? "" : "s"} to go: ${[...d.keys()].slice(0, 8).map(sq).join(", ")}${d.size > 8 ? " and more" : ""}`);
      ctx.dirty();
      return true;
    }
    function cancel() { if (sel < 0) return false; sel = -1; dests = new Map(); ctx.sfx("flip"); ctx.announce("Put down"); ctx.dirty(); return true; }
    function doMove(m) {
      const p = board[m.from];
      hist.push({ board: board.slice(), turn, plies, last: last.slice() });
      if (hist.length > 80) hist.shift();
      board = apply(board, m); last[p] = { from: m.from, to: m.to };
      const jumps = m.path.length - 1, isJump = Math.max(Math.abs((m.to % N) - (m.from % N)), Math.abs(((m.to / N) | 0) - ((m.from / N) | 0))) > 1 || jumps > 1;
      if (isJump && jumps > bestChain && (!ai || p === human)) bestChain = jumps;
      anim = ctx.reducedMotion ? null : { piece: p, path: m.path, t: 0 };
      sel = -1; dests = new Map(); plies++;
      ctx.sfx(isJump ? "hop" : "move"); ctx.haptic("tap");
      const w = winner(board);
      ctx.announce(`${who(p)} moved ${sq(m.from)} to ${sq(m.to)}${isJump ? `, ${jumps} jump${jumps === 1 ? "" : "s"}` : ""}.${w >= 0 ? "" : ` ${who(1 - p)} to move.`}`);
      turn = 1 - p;
      ctx.dirty(); ctx.save();
      if (w >= 0) return finish(w);
      if (plies >= MAX_PLIES) return finish(-1);
      if (!allMoves(board, turn).length) { ctx.announce(`${who(turn)} can't move and passes.`); turn = 1 - turn; }
      hud();
      if (ai && turn === cpu) think();
    }
    function finish(w) {
      over = true; hud();
      ctx.sfx(w < 0 ? "lose" : ai && w !== human ? "lose" : "win");
      if (w >= 0 && (!ai || w === human)) {
        if (ai) { ctx.badge("win"); if (ctx.diff === 2) ctx.badge("hard"); if (Math.ceil(plies / 2) <= 26) ctx.badge("fast"); }
      }
      if (bestChain >= 4) ctx.badge("chain");
      const detail = w < 0 ? `${MAX_PLIES} moves without a winner` : `${Math.ceil(plies / 2)} moves · longest jump chain ${bestChain}`;
      ctx.announce(w < 0 ? "Draw." : `${who(w)} ${ai && w === human ? "win" : "wins"}!`, { assertive: true });
      ctx.later(() => {
        if (w < 0) ctx.end({ title: "Draw", detail });
        else if (ai) ctx.end({ won: w === human, title: w === human ? "You win!" : "The computer wins", detail });
        else ctx.end({ title: `${CN[w]} wins!`, detail });
      }, ctx.reducedMotion ? 700 : 1400);
    }
    function think() {
      thinking = true; hud();
      const at = plies;
      ctx.later(() => {
        if (gone || plies !== at || over) { thinking = false; return; }
        const m = bestMove(board, cpu, ctx.diff, ctx.rng, last[cpu]);
        thinking = false;
        if (!m) { turn = human; hud(); return; }
        doMove(m);
      }, ctx.diff === 0 ? 500 : 350);
    }
    function undo() {
      if (thinking || !hist.length || over) return;
      let h = hist.pop();
      if (ai) while (h.turn !== human && hist.length) h = hist.pop();
      if (ai && h.turn !== human) { hist.push(h); return; }
      board = h.board.slice(); turn = h.turn; plies = h.plies; last = h.last || [null, null];
      sel = -1; dests = new Map(); anim = null;
      ctx.sfx("flip"); ctx.announce(`Undone. ${who(turn)} to move.`);
      hud(); ctx.save(); ctx.dirty();
    }
    function choose(i) {
      if (!humanTurn() || i < 0) return;
      if (anim) anim = null;
      if (sel >= 0 && dests.has(i)) { doMove({ from: sel, to: i, path: dests.get(i) }); return; }
      if (board[i] === turn) { if (i === sel) cancel(); else select(i); return; }
      if (sel >= 0) cancel(); else { ctx.sfx("error"); ctx.announce(describeSquare(i)); }
    }

    hud();
    if (!saved) ctx.announce(ai ? `Corner Camps. Your pieces start in the ${human === 0 ? "top-left" : "bottom-right"} corner. Race them all into the opposite corner.` : `Corner Camps. ${CN[0]} starts top-left, ${CN[1]} bottom-right.`);
    if (ai && turn === cpu && !over) think();

    return {
      get animating() { return !!anim || thinking || cursorOn || sel >= 0; },
      update(dt) { if (anim) { anim.t += dt / 0.14; if (anim.t >= anim.path.length - 1) anim = null; } },
      button(b, p, repeat) {
        const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[b];
        if (d) {
          if (!cursorOn) { cursorOn = true; ctx.announce(describeSquare(cur)); return; }
          const c = Math.max(0, Math.min(N - 1, (cur % N) + d[0])), r = Math.max(0, Math.min(N - 1, ((cur / N) | 0) + d[1]));
          cur = r * N + c; ctx.sfx("move"); ctx.announce(describeSquare(cur));
        } else if (b === "a" && !repeat) { if (!cursorOn) { cursorOn = true; return; } choose(cur); }
        else if (b === "b" && !repeat) { if (!cancel()) undo(); }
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
        if (bt) { undo(); return; }
        const i = cellAt(x, y);
        if (i < 0) return;
        cursorOn = false; cur = i;
        choose(i);
      },
      serialize: () => (over ? null : { board: board.slice(), turn, plies, hist: hist.slice(-40), last, bestChain, human }),
      destroy() { gone = true; },
      get debug() { return { board: board.slice(), turn, plies, sel, dests: [...dests.keys()], thinking, over, human, cur, cursorOn, S, BX, BY, anim: !!anim }; },
      draw(g) { drawAll(g); },
    };

    /* ------------------------------------------------------------ draw */
    function piece(g, x, y, p, r) {
      g.save();
      g.fillStyle = COL[p]; g.strokeStyle = "rgba(0,0,0,.55)"; g.lineWidth = Math.max(2, r * 0.12);
      g.beginPath();
      if (p === 0) g.arc(x, y, r, 0, TAU);
      else { g.moveTo(x, y - r * 1.12); g.lineTo(x + r * 1.12, y); g.lineTo(x, y + r * 1.12); g.lineTo(x - r * 1.12, y); g.closePath(); } // diamonds vs discs: tell the sides apart without colour
      g.fill(); g.stroke();
      circle(g, x - r * 0.3, y - r * 0.32, r * 0.22, "rgba(255,255,255,.45)");
      g.restore();
    }
    function drawAll(g) {
      const t = performance.now() / 1000;
      g.fillStyle = "#e9dcc3"; g.fillRect(0, 0, W, H);
      fillRR(g, BX - 10, BY - 10, BS + 20, BS + 20, 14, "#6d4c2f");
      for (let i = 0; i < N * N; i++) {
        const x = BX + (i % N) * S, y = BY + ((i / N) | 0) * S;
        g.fillStyle = ((i % N) + ((i / N) | 0)) % 2 ? "#d8c29d" : "#f1e4c8";
        g.fillRect(x, y, S, S);
        if (inCamp(0, i)) { g.fillStyle = alpha(COL[0], 0.22); g.fillRect(x, y, S, S); }
        if (inCamp(1, i)) { g.fillStyle = alpha(COL[1], 0.22); g.fillRect(x, y, S, S); }
      }
      // camp outlines
      for (const p of [0, 1]) {
        g.strokeStyle = alpha(COL[p], 0.9); g.lineWidth = 3; if (ctx.pal.shapes && p === 1) g.setLineDash([8, 5]);
        for (const i of HOME[p]) {
          const x = BX + (i % N) * S, y = BY + ((i / N) | 0) * S, r = (i / N) | 0, c = i % N;
          const inside = (rr2, cc) => rr2 >= 0 && rr2 < N && cc >= 0 && cc < N && inCamp(p, rr2 * N + cc);
          g.beginPath();
          if (!inside(r - 1, c)) { g.moveTo(x, y); g.lineTo(x + S, y); }
          if (!inside(r + 1, c)) { g.moveTo(x, y + S); g.lineTo(x + S, y + S); }
          if (!inside(r, c - 1)) { g.moveTo(x, y); g.lineTo(x, y + S); }
          if (!inside(r, c + 1)) { g.moveTo(x + S, y); g.lineTo(x + S, y + S); }
          g.stroke();
        }
        g.setLineDash([]);
      }
      // last move trail
      const lm = last[1 - turn];
      if (lm && !over) for (const i of [lm.from, lm.to]) { const x = BX + (i % N) * S, y = BY + ((i / N) | 0) * S; g.strokeStyle = "rgba(60,40,20,.45)"; g.lineWidth = 3; rr(g, x + 4, y + 4, S - 8, S - 8, 6).stroke(); }
      // destinations
      for (const [i, path] of dests) {
        const [x, y] = center(i);
        circle(g, x, y, S * 0.16, alpha(ctx.pal.info, 0.8));
        if (path.length > 2 || Math.abs((i % N) - (sel % N)) > 1 || Math.abs(((i / N) | 0) - ((sel / N) | 0)) > 1) text(g, String(path.length - 1), x, y - S * 0.28, { size: S * 0.22, color: "#2a1d10", weight: 800 });
      }
      const animTo = anim ? anim.path[anim.path.length - 1] : -1;
      for (let i = 0; i < N * N; i++) {
        if (board[i] < 0 || i === animTo) continue;
        const [x, y] = center(i);
        piece(g, x, y, board[i], S * 0.32);
        if (i === sel) { g.strokeStyle = "#1d1d1d"; g.lineWidth = 4; g.beginPath(); g.arc(x, y, S * 0.44, 0, TAU); g.stroke(); }
      }
      if (anim) {
        const k = Math.min(anim.path.length - 1, anim.t), a = Math.floor(k), f = k - a;
        const [x0, y0] = center(anim.path[a]), [x1, y1] = center(anim.path[Math.min(a + 1, anim.path.length - 1)]);
        piece(g, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f - Math.sin(f * Math.PI) * S * 0.25, anim.piece, S * 0.32);
      }
      if (cursorOn && !over) focusRing(g, BX + (cur % N) * S + 3, BY + ((cur / N) | 0) * S + 3, S - 6, S - 6, "#1d4fbf", t, 8);
      // side panel / header
      const lines = [over ? "Game over" : thinking ? "Computer is thinking…" : `${who(turn)} to move`];
      const a = ai ? human : 0, b = 1 - a;
      if (wide) {
        const x = BX + BS + 36, w = W - x - 28;
        text(g, lines[0], x + w / 2, 50, { size: 24, color: "#3a2815", weight: 800 });
        for (const [k, p] of [[0, a], [1, b]]) {
          const y = 110 + k * 70;
          fillRR(g, x, y - 26, w, 56, 12, "rgba(255,255,255,.5)");
          piece(g, x + 30, y + 2, p, 14);
          text(g, `${who(p)}: ${inTargetCount(p)} / 10 home`, x + 56, y + 2, { size: 18, color: "#3a2815", align: "left" });
        }
        text(g, "Step to any neighbour, or jump", x + w / 2, 290, { size: 15, color: "#5a4630" });
        text(g, "over pieces again and again.", x + w / 2, 312, { size: 15, color: "#5a4630" });
      } else {
        text(g, lines[0], W / 2, 36, { size: 24, color: "#3a2815", weight: 800 });
        text(g, `${who(a)} ${inTargetCount(a)}/10 home · ${who(b)} ${inTargetCount(b)}/10`, W / 2, 76, { size: 18, color: "#3a2815" });
      }
      for (const bt of btns()) { fillRR(g, bt.x, bt.y, bt.w, bt.h, 16, bt.on ? "rgba(58,40,21,.85)" : "rgba(58,40,21,.3)"); text(g, bt.label, bt.x + bt.w / 2, bt.y + bt.h / 2, { size: 20, color: "#f7efe0" }); }
    }
  },
};
