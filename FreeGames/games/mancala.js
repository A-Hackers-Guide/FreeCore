// Mancala (Kalah rules) — animated seed sowing, vs computer or hot-seat.
// Landscape board on wide screens, upright board on portrait phones.
import { newBoard, sow, legal, pitsOf, STORE, winner, bestMove } from "../logic/mancala.js";
import { text, circle, rr, focusRing, TAU } from "../lib/draw.js";

import { V } from "../lib/safe.js";
const PEBBLES = ["#7fe0d4", "#ff9ec4", "#ffd36b", "#a7c7ff", "#c7f08a", "#ffb08a", "#e0b3ff", "#f4f1e8"];
const LW = 960, LH = 440;

export default {
  size: (aspect) => (aspect < 0.85 ? [LH + 20, LW] : [LW, LH + 20]),
  touch: "none", // tap the board directly; keys / controller / remote drive a cursor
  labels: { a: "Sow", b: "Undo" },
  // A restored save is checked before create() (lib/safe.js): seed counts drive the sowing loops.
  validate(s) {
    const pos = (b) => V.ints(b, 14, 0, 200) && b.reduce((a, x) => a + x, 0) <= 200;
    return pos(s.board) && V.int(s.turn ?? 0, 0, 1) && V.int(s.cursor ?? 2, 0, 5) && V.arr(s.undo ?? [], 0, 40) && (s.undo ?? []).every((u) => V.obj(u) && pos(u.board) && V.int(u.turn ?? 0, 0, 1));
  },
  create(ctx, saved) {
    const ai = ctx.mode === "ai";
    const vertical = ctx.W < ctx.H;
    const depth = [1, 4, 8][ctx.diff] ?? 4;
    let board = saved?.board || newBoard(), turn = saved?.turn ?? 0, cursor = saved?.cursor ?? 2;
    const undoStack = saved?.undo || [];
    let display = board.slice(), anim = null, thinking = false, ended = false, hover = -1, cursorOn = false, msg = "", msgT = 0, lastPit = -1;
    const name = (p) => (ai ? (p === 0 ? "You" : "Computer") : p === 0 ? "South" : "North");
    const human = () => !ai || turn === 0;

    // Positions in landscape coordinates, rotated for the upright layout.
    function posL(i) {
      const pw = (LW - 260) / 6;
      if (i === 6) return { x: LW - 70, y: LH / 2 + 10, store: true };
      if (i === 13) return { x: 70, y: LH / 2 + 10, store: true };
      if (i < 6) return { x: 130 + pw * (i + 0.5), y: LH / 2 + 10 + 96 };
      return { x: 130 + pw * (12 - i + 0.5), y: LH / 2 + 10 - 96 };
    }
    function pos(i) {
      const p = posL(i);
      return vertical ? { ...p, x: p.y, y: LW - p.x } : p;
    }
    const PR = 52;
    // Seed spots: deterministic jittered spiral inside a pit.
    function seedSpot(i, k, cx, cy, store) {
      const a = k * 2.399 + i, r = Math.min((store ? 9 : 7) * Math.sqrt(k + 0.6), store ? 46 : 38);
      const sx = store && !vertical ? 0.55 : 1, sy = store && vertical ? 0.55 : 1;
      return [cx + Math.cos(a) * r * sx, cy + Math.sin(a) * r * (store && !vertical ? 1.9 : 1) * sy];
    }
    const colorOf = (i, k) => PEBBLES[(i * 7 + k * 3) % PEBBLES.length];

    function hud() { ctx.hud({ [name(0)]: display[6], [name(1)]: display[13], Turn: ended ? "—" : thinking ? "Thinking…" : name(turn) }); }
    function say(m) { msg = m; msgT = 1.8; }

    function doMove(pit) {
      if (anim || ended || !legal(board, turn).includes(pit)) { ctx.sfx("error"); return; }
      if (human()) { undoStack.push({ board: board.slice(), turn }); if (undoStack.length > 100) undoStack.shift(); }
      const r = sow(board, turn, pit);
      display = board.slice(); display[pit] = 0;
      anim = { r, from: pit, k: 0, t: 0, hand: board[pit], player: turn, phase: "sow" };
      lastPit = pit;
      ctx.sfx("select");
    }
    function finishMove() {
      const { r, player } = anim;
      anim = null;
      board = r.board; display = board.slice(); turn = r.next;
      ctx.announce(`${name(player)} sowed pit ${(lastPit % 7) + 1}${r.capture ? `, captured ${r.capture.count}` : ""}${r.next === player && !r.over ? ", goes again" : ""}`);
      if (r.capture) { say(`${name(player)} captured ${r.capture.count}!`); }
      else if (r.next === player && !r.over) say(`${name(player)} go again`);
      ctx.save(); hud(); ctx.dirty();
      if (r.over) return finish();
      if (ai && turn === 1) think();
    }
    function think() {
      thinking = true; hud();
      ctx.later(() => { thinking = false; doMove(bestMove(board, 1, depth, ctx.rng)); hud(); }, 520);
    }
    function finish() {
      ended = true; hud();
      const w = winner(board), d = `${board[6]} – ${board[13]}`;
      ctx.later(() => {
        if (w < 0) ctx.end({ title: "It's a tie", detail: d });
        else if (ai) ctx.end({ won: w === 0, title: w === 0 ? "You win!" : "The computer wins", detail: d });
        else ctx.end({ title: `${name(w)} wins!`, detail: d });
      }, 1200);
    }
    function undo() {
      if (anim || thinking || ended || !undoStack.length) return;
      const u = undoStack.pop();
      board = u.board; turn = u.turn; display = board.slice();
      ctx.sfx("flip"); hud(); ctx.save();
    }
    // Visual order of the mover's pits (left→right on screen for landscape, bottom→top upright).
    const visualPits = () => {
      const pits = pitsOf(turn);
      return vertical ? (turn === 0 ? pits.slice() : pits.slice().reverse()) : turn === 0 ? pits.slice() : pits.slice().reverse();
    };
    function stepCursor(d) {
      const vp = visualPits();
      let k = vp.indexOf(cursor); if (k < 0) k = 0;
      cursor = vp[(k + d + 6) % 6]; cursorOn = true; ctx.sfx("move");
    }
    function pitAt(x, y) {
      for (let i = 0; i < 14; i++) { if (i === 6 || i === 13) continue; const p = pos(i); if (Math.hypot(x - p.x, y - p.y) < PR + 8) return i; }
      return -1;
    }
    const UNDO = vertical ? { x: ctx.W / 2 - 48, y: ctx.H - 47, w: 96, h: 34 } : { x: ctx.W - 108, y: 8, w: 96, h: 34 };

    if (!pitsOf(turn).includes(cursor)) cursor = pitsOf(turn)[2];
    hud();
    if (ai && turn === 1) think();
    return {
      get animating() { return !!anim || msgT > 0; },
      update(dt) {
        if (msgT > 0) msgT -= dt;
        if (!anim) return;
        anim.t += dt;
        const stepT = anim.r.path.length > 12 ? 0.11 : 0.17;
        if (anim.phase === "sow") {
          while (anim.t >= stepT && anim.k < anim.r.path.length) {
            anim.t -= stepT;
            const to = anim.r.path[anim.k];
            display[to]++; anim.hand--; anim.k++;
            ctx.sfx("tick", { pitch: 0.8 + anim.k * 0.04 });
            if (to === STORE[anim.player]) ctx.sfx("coin", { pitch: 0.9 });
          }
          if (anim.k >= anim.r.path.length) { anim.phase = anim.r.capture ? "capture" : anim.r.sweep ? "sweep" : "done"; anim.t = 0; if (anim.r.capture) { ctx.sfx("combo"); ctx.haptic("success"); } }
        } else if (anim.phase === "capture" && anim.t > 0.5) {
          const c = anim.r.capture;
          display[STORE[anim.player]] += display[c.pit] + display[c.from]; display[c.pit] = 0; display[c.from] = 0;
          anim.phase = anim.r.sweep ? "sweep" : "done"; anim.t = 0;
        } else if (anim.phase === "sweep" && anim.t > 0.5) {
          display = anim.r.board.slice(); ctx.sfx("whoosh"); anim.phase = "done"; anim.t = 0;
        } else if (anim.phase === "done" && anim.t > 0.15) finishMove();
        hud();
      },
      button(b, p, repeat) {
        if (b === "left" || b === "down") stepCursor(-1);
        else if (b === "right" || b === "up") stepCursor(1);
        else if (b === "a" && !repeat) { if (!cursorOn) { cursorOn = true; return; } if (human() && !thinking) doMove(cursor); }
        else if (b === "b" && !repeat) undo();
      },
      key(e) {
        if (e.key === "u" || e.key === "U") { undo(); return true; }
        if (/^[1-6]$/.test(e.key) && human() && !thinking) { const vp = visualPits(); cursor = vp[Number(e.key) - 1]; doMove(cursor); return true; }
        return false;
      },
      pointer(type, x, y) {
        const i = pitAt(x, y);
        if (type === "move") { hover = i; cursorOn = false; ctx.dirty(); }
        if (type === "up") {
          if (x >= UNDO.x && x <= UNDO.x + UNDO.w && y >= UNDO.y && y <= UNDO.y + UNDO.h) return undo();
          if (i >= 0 && human() && !thinking && pitsOf(turn).includes(i)) { cursor = i; doMove(i); }
        }
      },
      serialize: () => ({ board, turn, cursor, undo: undoStack.slice(-20) }),
      draw(g) {
        const W = ctx.W, H = ctx.H, now = performance.now() / 1000;
        g.fillStyle = "#1e130b"; g.fillRect(0, 0, W, H);
        // wooden board
        const bx = vertical ? 30 : 12, by = vertical ? 12 : 30, bw = W - bx * 2, bh = H - by * 2 - (vertical ? 40 : 0);
        const wood = g.createLinearGradient(bx, by, bx + bw, by + bh);
        wood.addColorStop(0, "#b9783d"); wood.addColorStop(0.5, "#9a5f2c"); wood.addColorStop(1, "#7d4a1f");
        g.fillStyle = wood; rr(g, bx, by, bw, bh, 70).fill();
        g.strokeStyle = "rgba(60,30,8,.25)"; g.lineWidth = 2;
        for (let k = 0; k < 14; k++) { g.beginPath(); if (vertical) { const x = bx + 20 + k * (bw - 40) / 13; g.moveTo(x, by + 30); g.bezierCurveTo(x + 8, by + bh * 0.3, x - 8, by + bh * 0.6, x + 4, by + bh - 30); } else { const y = by + 20 + k * (bh - 40) / 13; g.moveTo(bx + 30, y); g.bezierCurveTo(bx + bw * 0.3, y + 6, bx + bw * 0.6, y - 6, bx + bw - 30, y + 3); } g.stroke(); }
        const legalNow = !ended && !anim && !thinking && human() ? legal(board, turn) : [];
        for (let i = 0; i < 14; i++) {
          const p = pos(i);
          const store = i === 6 || i === 13;
          g.fillStyle = "rgba(40,20,5,.55)";
          if (store) { g.beginPath(); vertical ? g.ellipse(p.x, p.y, 120, 50, 0, 0, TAU) : g.ellipse(p.x, p.y, 50, 140, 0, 0, TAU); g.fill(); }
          else { circle(g, p.x, p.y, PR, "rgba(40,20,5,.55)"); }
          g.fillStyle = "rgba(0,0,0,.25)";
          if (store) { g.beginPath(); vertical ? g.ellipse(p.x, p.y + 4, 112, 42, 0, 0, TAU) : g.ellipse(p.x + 3, p.y + 4, 42, 130, 0, 0, TAU); g.fill(); }
          else circle(g, p.x + 2, p.y + 3, PR - 6, "rgba(0,0,0,.28)");
          const n = display[i];
          const shown = Math.min(n, store ? 48 : 22);
          for (let k = 0; k < shown; k++) {
            let [sx, sy] = seedSpot(i, k, p.x, p.y, store);
            if (store && vertical) [sx, sy] = [p.x + (sx - p.x) * 1.9, p.y + (sy - p.y) * 0.75];
            circle(g, sx + 1, sy + 2, 7, "rgba(0,0,0,.35)");
            circle(g, sx, sy, 7, colorOf(i, k));
            circle(g, sx - 2, sy - 2.5, 2.4, "rgba(255,255,255,.7)");
          }
          if (store) text(g, String(n), p.x, vertical ? p.y + (i === 6 ? 68 : -68) : by + bh - 16, { size: 22, color: "#ffe9c7", weight: 800 });
          else if (vertical) text(g, String(n), p.x + (i < 6 ? PR + 22 : -PR - 22), p.y, { size: 18, color: "#ffe9c7", weight: 800 });
          else text(g, String(n), p.x, p.y + (i < 6 ? PR + 18 : -PR - 18), { size: 18, color: "#ffe9c7", weight: 800 });
          if (legalNow.includes(i) && (hover === i || (cursorOn && cursor === i))) focusRing(g, p.x - PR - 6, p.y - PR - 6, PR * 2 + 12, PR * 2 + 12, "#fff3c4", now, PR + 6);
          else if (legalNow.includes(i)) { g.strokeStyle = "rgba(255,243,196,.28)"; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, PR + 2, 0, TAU); g.stroke(); }
          if (i === lastPit && !anim) { g.strokeStyle = "rgba(255,255,255,.25)"; g.setLineDash([4, 5]); g.beginPath(); g.arc(p.x, p.y, PR - 2, 0, TAU); g.stroke(); g.setLineDash([]); }
        }
        // flying seed in hand
        if (anim && anim.phase === "sow" && anim.k < anim.r.path.length) {
          const from = anim.k === 0 ? pos(anim.from) : pos(anim.r.path[anim.k - 1]), to = pos(anim.r.path[anim.k]);
          const t = Math.min(1, anim.t / (anim.r.path.length > 12 ? 0.11 : 0.17));
          const x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 30;
          circle(g, x, y, 9, colorOf(anim.from, anim.k)); circle(g, x - 2, y - 3, 3, "rgba(255,255,255,.8)");
          if (anim.hand > 1) text(g, "×" + anim.hand, x + 18, y - 14, { size: 14, color: "#fff" });
        }
        // side labels
        if (!vertical) {
          text(g, name(1), LW / 2, 16, { size: 15, color: turn === 1 && !ended ? "#ffe08a" : "rgba(255,233,199,.6)" });
          text(g, name(0), LW / 2, H - 12, { size: 15, color: turn === 0 && !ended ? "#ffe08a" : "rgba(255,233,199,.6)" });
        } else {
          text(g, name(1), pos(9).x, H - 30, { size: 15, color: turn === 1 && !ended ? "#ffe08a" : "rgba(255,233,199,.6)" });
          text(g, name(0), pos(2).x, H - 30, { size: 15, color: turn === 0 && !ended ? "#ffe08a" : "rgba(255,233,199,.6)" });
        }
        if (msgT > 0) {
          g.globalAlpha = Math.min(1, msgT * 2);
          g.fillStyle = "rgba(0,0,0,.6)"; rr(g, W / 2 - 150, H / 2 - 24, 300, 48, 24).fill();
          text(g, msg, W / 2, H / 2 + 1, { size: 20, color: "#fff" });
          g.globalAlpha = 1;
        }
        if (thinking) text(g, "Computer is thinking…", W / 2, vertical ? 40 : H / 2 + 10, { size: 16, color: "#ffe9c7" });
        g.fillStyle = undoStack.length && !thinking ? "rgba(0,0,0,.55)" : "rgba(0,0,0,.25)"; rr(g, UNDO.x, UNDO.y, UNDO.w, UNDO.h, 17).fill();
        text(g, "↶ Undo", UNDO.x + UNDO.w / 2, UNDO.y + UNDO.h / 2 + 1, { size: 14, color: "#fff" });
      },
    };
  },
};
