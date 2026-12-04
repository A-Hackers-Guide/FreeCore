// Mill Stones — nine men's morris on a carved wooden board, vs computer or two players on one device.
import { GRID, ADJ, EDGES, newGame, clone, legalMoves, apply, winner, total, count, phaseOf, millsAt, aiMove } from "../logic/mill.js";
import { text, rr, circle, shade, alpha, particles, focusRing, clamp, lerp, ease, TAU } from "../lib/draw.js";

import { V } from "../lib/safe.js";
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export default {
  size: (aspect) => (aspect < 0.9 ? [600, clamp(Math.round(600 / aspect), 880, 1200)] : [clamp(Math.round(700 * aspect), 1100, 1500), 700]),
  touch: "none",
  // A restored save is checked before create() (lib/safe.js): men in hand drive the move generation.
  validate(s) {
    const ok = (p) => V.obj(p) && V.ints(p.board, 24, 0, 2) && V.int(p.turn, 1, 2) && V.ints(p.hand, 3, 0, 9) && V.int(p.quiet ?? 0, 0, 1e5) && V.int(p.ply ?? 0, 0, 1e6);
    return ok(s.s) && V.arr(s.undo ?? [], 0, 60) && (s.undo ?? []).every(ok);
  },
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, portrait = W < H, ai = ctx.mode === "ai";
    const col = (p) => ctx.pal.players[p - 1];
    const names = ai ? ["", "You", "Computer"] : ["", ctx.names[0], ctx.names[1]];
    let s = saved?.s ? Object.assign(newGame(), saved.s) : newGame();
    const undoStack = saved?.undo || [];
    let sel = -1, pend = null, thinking = false, ended = false, hover = -1, downAt = -1, selBefore = -1;
    let cursor = 9, cursorOn = false, lastMove = null, msgFlash = null;
    const anims = [];
    const parts = particles(ctx.lowFx ? 60 : 260);
    const human = () => !ai || s.turn === 1;

    /* ------------------------------------------------------------ layout */
    let B, bx, by, P = {}, UNDO, STATUS;
    if (portrait) {
      B = Math.min(W - 36, H - 300);
      const y0 = Math.max(10, (H - (B + 290)) / 2);
      bx = (W - B) / 2; by = y0 + 104;
      P[2] = { x: 16, y: y0, w: W - 32, h: 88 };
      P[1] = { x: 16, y: by + B + 16, w: W - 32, h: 88 };
      STATUS = { x: 16, y: P[1].y + P[1].h + 12, w: W - 32 - 150, h: 64 };
      UNDO = { x: W - 16 - 140, y: STATUS.y, w: 140, h: 64 };
    } else {
      B = H - 40; bx = (W - B) / 2; by = 20;
      const sw = bx - 40;
      P[1] = { x: 20, y: 20, w: sw, h: 262 };
      P[2] = { x: W - 20 - sw, y: 20, w: sw, h: 262 };
      STATUS = { x: 20, y: 300, w: sw, h: H - 300 - 110 };
      UNDO = { x: 20, y: H - 20 - 72, w: sw, h: 72 };
    }
    const pad = B * 0.085, step = (B - 2 * pad) / 6, R = step * 0.36;
    const pt = (i) => [bx + pad + GRID[i][0] * step, by + pad + GRID[i][1] * step];
    const inRect = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    const handXY = (p, k) => {
      const r = P[p], sz = Math.min(26, r.w / 11), per = portrait ? 9 : Math.max(3, Math.floor((r.w - 20) / (sz * 2.2)));
      const row = Math.floor(k / per), c = k % per;
      return [r.x + 18 + sz + c * sz * 2.2, r.y + (portrait ? 58 : 112) + row * sz * 2.3, sz];
    };

    // Wooden board texture, painted once.
    const wood = document.createElement("canvas");
    {
      const sc = Math.min(2, (ctx.canvas.width / W) || 1);
      wood.width = Math.ceil(B * sc); wood.height = Math.ceil(B * sc);
      const w = wood.getContext("2d"); w.scale(sc, sc);
      const grd = w.createLinearGradient(0, 0, B, B); grd.addColorStop(0, "#d8a868"); grd.addColorStop(1, "#a8743e");
      w.fillStyle = grd; rr(w, 0, 0, B, B, B * 0.04).fill(); w.save(); rr(w, 0, 0, B, B, B * 0.04).clip();
      let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 90; i++) {
        const y0 = rnd() * B, amp = 3 + rnd() * 10, f = 0.004 + rnd() * 0.01, ph = rnd() * 6;
        w.strokeStyle = rnd() < 0.5 ? `rgba(90,50,20,${0.05 + rnd() * 0.08})` : `rgba(255,230,180,${0.04 + rnd() * 0.06})`;
        w.lineWidth = 0.6 + rnd() * 2.2; w.beginPath();
        for (let x = 0; x <= B; x += 8) w.lineTo(x, y0 + Math.sin(x * f + ph) * amp + Math.sin(x * f * 3.1) * amp * 0.3);
        w.stroke();
      }
      // knot
      const kx = B * 0.82, ky = B * 0.2; for (let r = 4; r < 26; r += 4) { w.strokeStyle = "rgba(90,50,20,.12)"; w.lineWidth = 1.4; w.beginPath(); w.ellipse(kx, ky, r * 1.6, r, 0.2, 0, TAU); w.stroke(); }
      w.restore();
      w.strokeStyle = "rgba(60,30,10,.55)"; w.lineWidth = B * 0.012; rr(w, B * 0.006, B * 0.006, B * 0.988, B * 0.988, B * 0.04).stroke();
      const groove = (x1, y1, x2, y2) => {
        w.lineCap = "round";
        w.strokeStyle = "rgba(255,235,200,.45)"; w.lineWidth = B * 0.012; w.beginPath(); w.moveTo(x1 + 1.5, y1 + 1.5); w.lineTo(x2 + 1.5, y2 + 1.5); w.stroke();
        w.strokeStyle = "#4a2a12"; w.lineWidth = B * 0.011; w.beginPath(); w.moveTo(x1, y1); w.lineTo(x2, y2); w.stroke();
      };
      const lp = (i) => [pad + GRID[i][0] * step, pad + GRID[i][1] * step];
      for (const [a, b] of EDGES) { const [x1, y1] = lp(a), [x2, y2] = lp(b); groove(x1, y1, x2, y2); }
      for (let i = 0; i < 24; i++) { const [x, y] = lp(i); circle(w, x + 1.5, y + 1.5, R * 0.42, "rgba(255,235,200,.4)"); circle(w, x, y, R * 0.42, "#3a200c"); circle(w, x - 1, y - 1, R * 0.3, "#2a1608"); }
    }

    /* ------------------------------------------------------------ state helpers */
    const legal = () => (ended ? [] : legalMoves(s));
    const viewBoard = () => { if (!pend) return s.board; const b = s.board.slice(); if (pend.from >= 0) b[pend.from] = 0; b[pend.to] = s.turn; return b; };
    function hud() { ctx.hud({ [names[1]]: total(s, 1), [names[2]]: total(s, 2) }); }
    function status() {
      if (ended) return "";
      if (thinking) return "Computer is thinking…";
      const who = ai ? "" : names[s.turn] + ": ";
      if (pend) return who + "Mill! Remove a stone";
      const ph = phaseOf(s);
      if (ph === "place") return who + `Place a stone (${s.hand[s.turn]} left)`;
      if (ph === "fly") return who + (sel >= 0 ? "Fly to any empty point" : "Three left: pick a stone to fly");
      return who + (sel >= 0 ? "Pick where to slide it" : "Pick a stone to move");
    }
    const now = () => performance.now() / 1000;
    function slide(to, from, p) {
      const [x1, y1] = pt(to);
      const [x0, y0] = from >= 0 ? pt(from) : handXY(p, Math.max(0, s.hand[p] - 1));
      anims.push({ kind: "slide", to, x0, y0, x1, y1, t0: now(), dur: from >= 0 ? 0.24 : 0.3 });
    }
    function pop(i, p, delay = 0) { const [x, y] = pt(i); anims.push({ kind: "pop", x, y, p, t0: now() + delay, dur: 0.35 }); ctx.later(() => { parts.burst(x, y, { n: ctx.lowFx ? 8 : 22, color: [col(p), "#fff", shade(col(p), -0.3)], speed: 220, life: 0.7, size: 5, gravity: 300 }); ctx.sfx("break"); ctx.haptic("hit"); }, delay * 1000); }

    function commit(m, animated = false) {
      const p = s.turn;
      if (!animated) slide(m.to, m.from, p);
      const before = s;
      s = apply(s, m);
      pend = null; sel = -1; lastMove = m;
      if (m.remove >= 0) {
        pop(m.remove, 3 - p, animated ? 0.05 : 0.25);
        if (!ai || p === 1) { if (millsAt(s.board, m.to) >= 2) ctx.badge("double"); }
      } else ctx.later(() => ctx.sfx(m.from < 0 ? "place" : "thud", { pitch: p === 1 ? 1.1 : 0.9 }), 200);
      void before;
      ctx.announce(`${names[p]} ${m.from < 0 ? "placed on point " + (m.to + 1) : "moved " + (m.from + 1) + " to " + (m.to + 1)}${m.remove >= 0 ? ", made a mill and removed point " + (m.remove + 1) : ""}`);
      hud(); ctx.save(); ctx.dirty();
      const w = winner(s);
      if (w) return finish(w);
      if (ai && s.turn === 2) think();
    }
    function think() {
      thinking = true; ctx.dirty();
      ctx.later(() => {
        const m = aiMove(s, ctx.diff, ctx.rng);
        thinking = false;
        if (m) commit(m);
      }, 520);
    }
    function finish(w) {
      ended = true; ctx.dirty();
      const loser = 3 - w, why = w === 3 ? "50 moves without a mill" : total(s, loser) < 3 ? `${ai ? (loser === 1 ? "You are" : "The computer is") : names[loser] + " is"} down to two stones` : `${ai ? (loser === 1 ? "You have" : "The computer has") : names[loser] + " has"} no move left`;
      if (ai && w === 1) { ctx.badge("win"); if (ctx.diff === 2) ctx.badge("hard"); if (total(s, 1) === 9) ctx.badge("flawless"); }
      ctx.later(() => {
        if (w === 3) ctx.end({ title: "Draw", detail: why });
        else if (ai) ctx.end({ won: w === 1, title: w === 1 ? "You win!" : "The computer wins", detail: why });
        else ctx.end({ title: `${names[w]} wins!`, detail: why });
      }, 1200);
    }
    function tryStep(from, to) {
      const c = legal().filter((m) => m.from === from && m.to === to);
      if (!c.length) { ctx.sfx("error"); ctx.haptic("warn"); return false; }
      undoStack.push(clone(s)); if (undoStack.length > 120) undoStack.shift();
      if (c[0].remove < 0) { commit(c[0]); return true; }
      pend = { from, to, removes: c.map((m) => m.remove) };
      sel = -1;
      slide(to, from, s.turn);
      ctx.sfx("match"); ctx.haptic("success");
      msgFlash = { t0: now() };
      ctx.dirty();
      return true;
    }
    function tap(i) {
      if (ended || thinking || !human() || i < 0) return;
      if (pend) {
        if (pend.removes.includes(i)) commit({ from: pend.from, to: pend.to, remove: i }, true);
        else { ctx.sfx("error"); ctx.toast(viewBoard()[i] === 3 - s.turn ? "That stone is protected by a mill" : "Pick a glowing stone to remove"); }
        return;
      }
      const ph = phaseOf(s);
      if (ph === "place") { if (s.board[i]) { ctx.sfx("error"); return; } tryStep(-1, i); return; }
      if (s.board[i] === s.turn) {
        if (sel === i) sel = -1;
        else if (legal().some((m) => m.from === i)) { sel = i; ctx.sfx("select"); }
        else { sel = -1; ctx.sfx("error"); ctx.toast("That stone is stuck"); }
        ctx.dirty(); return;
      }
      if (sel >= 0 && !s.board[i]) tryStep(sel, i);
      else ctx.sfx("error");
    }
    function undo() {
      if (thinking || ended) return;
      if (pend) { pend = null; anims.length = 0; undoStack.pop(); ctx.sfx("flip"); ctx.dirty(); return; }
      if (!undoStack.length) { ctx.sfx("error"); return; }
      s = undoStack.pop(); sel = -1; lastMove = null; anims.length = 0;
      ctx.sfx("flip"); hud(); ctx.save(); ctx.dirty();
    }
    function nearest(x, y) {
      let best = -1, bd = step * 0.48;
      for (let i = 0; i < 24; i++) { const [px, py] = pt(i), d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = i; } }
      return best;
    }
    function moveCursor(dir) {
      const [dx, dy] = DIRS[dir], [ax, ay] = GRID[cursor];
      let best = -1, bs = Infinity;
      for (let j = 0; j < 24; j++) {
        if (j === cursor) continue;
        const ex = GRID[j][0] - ax, ey = GRID[j][1] - ay, main = ex * dx + ey * dy;
        if (main <= 0) continue;
        const sc = main + (Math.abs(ex * dy) + Math.abs(ey * dx)) * 2.2;
        if (sc < bs) { bs = sc; best = j; }
      }
      if (best >= 0) { cursor = best; ctx.sfx("move"); }
      cursorOn = true;
    }

    /* ------------------------------------------------------------ drawing */
    function stone(g, x, y, p, r = R, a = 1) {
      const c = col(p);
      g.globalAlpha = a;
      circle(g, x + r * 0.12, y + r * 0.2, r * 1.02, "rgba(0,0,0,.35)");
      const grd = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
      grd.addColorStop(0, shade(c, 0.5)); grd.addColorStop(0.55, c); grd.addColorStop(1, shade(c, -0.45));
      g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      g.strokeStyle = shade(c, -0.55); g.lineWidth = Math.max(1, r * 0.06); g.stroke();
      g.strokeStyle = alpha(shade(c, -0.4), 0.5); g.lineWidth = r * 0.08; g.beginPath(); g.arc(x, y, r * 0.62, 0, TAU); g.stroke();
      g.fillStyle = "rgba(255,255,255,.45)"; g.beginPath(); g.ellipse(x - r * 0.32, y - r * 0.42, r * 0.32, r * 0.16, -0.5, 0, TAU); g.fill();
      if (ctx.pal.shapes) {
        g.fillStyle = "rgba(0,0,0,.55)";
        if (p === 1) { g.beginPath(); g.arc(x, y, r * 0.24, 0, TAU); g.fill(); }
        else { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-r * 0.2, -r * 0.2, r * 0.4, r * 0.4); g.restore(); }
      }
      g.globalAlpha = 1;
    }
    function panel(g, p) {
      const r = P[p], turn = !ended && s.turn === p;
      g.fillStyle = turn ? alpha(col(p), 0.22) : "rgba(255,255,255,.06)"; rr(g, r.x, r.y, r.w, r.h, 16).fill();
      if (turn) { g.strokeStyle = col(p); g.lineWidth = 3; rr(g, r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3, 15).stroke(); }
      const fs = portrait ? 24 : Math.min(26, r.w / 9);
      stone(g, r.x + 26, r.y + (portrait ? 26 : 32), p, 12);
      text(g, names[p], r.x + 48, r.y + (portrait ? 26 : 32), { size: fs, align: "left", color: "#fff" });
      text(g, `${count(s, p)} on board`, portrait ? r.x + r.w - 14 : r.x + 18, r.y + (portrait ? 26 : 68), { size: fs * 0.7, align: portrait ? "right" : "left", color: "rgba(255,255,255,.7)", weight: 600 });
      for (let k = 0, n = s.hand[p] - (pend && pend.from < 0 && p === s.turn ? 1 : 0); k < n; k++) { const [x, y, sz] = handXY(p, k); stone(g, x, y, p, sz * 0.8); }
      if (!s.hand[p]) text(g, phaseOf(s, p) === "fly" ? "Flying!" : "All stones placed", r.x + 18, r.y + (portrait ? 62 : 112), { size: fs * 0.7, align: "left", color: "rgba(255,255,255,.6)", weight: 600 });
    }
    function wrapText(g, str, r, size) {
      g.font = `700 ${size}px system-ui, sans-serif`;
      const words = str.split(" "), lines = []; let line = "";
      for (const w of words) { const t = line ? line + " " + w : w; if (g.measureText(t).width > r.w - 20 && line) { lines.push(line); line = w; } else line = t; }
      if (line) lines.push(line);
      return lines;
    }

    hud();
    if (ai && s.turn === 2 && !winner(s)) think();
    const w0 = winner(s); if (w0) finish(w0);

    return {
      get animating() { return anims.length > 0 || parts.list.length > 0 || !!pend || cursorOn || thinking || sel >= 0; },
      update(dt) { parts.update(dt); const t = now(); for (let i = anims.length - 1; i >= 0; i--) if (t - anims[i].t0 > anims[i].dur) anims.splice(i, 1); },
      button(b, p, repeat) {
        if (DIRS[b]) { moveCursor(b); ctx.dirty(); return; }
        if (repeat) return;
        if (b === "a") { if (!cursorOn) { cursorOn = true; ctx.dirty(); return; } tap(cursor); }
        else if (b === "b") { if (pend) undo(); else { sel = -1; ctx.dirty(); } }
        else if (b === "c") undo();
      },
      key(e) { if (e.key === "u" || e.key === "U") { undo(); return true; } return false; },
      pointer(type, x, y) {
        if (type === "move") { const h = nearest(x, y); if (h !== hover) { hover = h; ctx.dirty(); } return; }
        if (type === "down") {
          cursorOn = false; downAt = nearest(x, y); selBefore = sel;
          if (downAt >= 0 && !pend && human() && !thinking && !ended && phaseOf(s) !== "place" && s.board[downAt] === s.turn && sel !== downAt && legal().some((m) => m.from === downAt)) { sel = downAt; ctx.sfx("select"); }
          ctx.dirty(); return;
        }
        if (type === "up") {
          if (inRect(UNDO, x, y)) { undo(); return; }
          const i = nearest(x, y);
          if (i < 0) { downAt = -1; return; }
          if (i === downAt && sel === i && selBefore !== i) { downAt = -1; return; } // just picked it up on down
          downAt = -1;
          cursor = i;
          tap(i);
        }
      },
      serialize: () => ({ s: { board: s.board, turn: s.turn, hand: s.hand, quiet: s.quiet, ply: s.ply }, undo: undoStack.slice(-40) }),
      // test hook: let the computer play the current side
      _auto() { if (ended || thinking) return false; if (pend) { tap(pend.removes[0]); return true; } const m = aiMove(s, 1, ctx.rng, { budget: 3000 }); if (!m) return false; undoStack.push(clone(s)); commit(m); return true; },
      draw(g) {
        const t = now();
        const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#2b1d14"); bg.addColorStop(1, "#140d08");
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        g.fillStyle = "rgba(0,0,0,.45)"; rr(g, bx + 6, by + 10, B, B, B * 0.04).fill();
        g.drawImage(wood, bx, by, B, B);
        panel(g, 1); panel(g, 2);
        const board = viewBoard();
        const L = !ended && human() && !thinking ? legal() : [];
        // last move marker
        if (lastMove && !pend) { const [x, y] = pt(lastMove.to); g.strokeStyle = "rgba(255,240,200,.5)"; g.lineWidth = 3; g.beginPath(); g.arc(x, y, R * 1.25, 0, TAU); g.stroke(); if (lastMove.from >= 0) { const [fx, fy] = pt(lastMove.from); g.setLineDash([4, 6]); g.beginPath(); g.arc(fx, fy, R * 0.7, 0, TAU); g.stroke(); g.setLineDash([]); } }
        // targets
        if (!pend && L.length) {
          const ph = phaseOf(s);
          const targets = ph === "place" ? (hover >= 0 && !s.board[hover] ? [hover] : cursorOn && !s.board[cursor] ? [cursor] : []) : sel >= 0 ? [...new Set(L.filter((m) => m.from === sel).map((m) => m.to))] : [];
          for (const i of targets) { const [x, y] = pt(i); if (ph === "place") stone(g, x, y, s.turn, R, 0.4); else { circle(g, x, y, R * 0.45, alpha(col(s.turn), 0.55)); g.strokeStyle = col(s.turn); g.lineWidth = 2; g.beginPath(); g.arc(x, y, R * 0.7, 0, TAU); g.stroke(); } }
        }
        // stones
        for (let i = 0; i < 24; i++) {
          if (!board[i]) continue;
          let [x, y] = pt(i);
          const a = anims.find((q) => q.kind === "slide" && q.to === i);
          let lift = 0;
          if (a) { const k = clamp((t - a.t0) / a.dur, 0, 1), e = ease.inOut(k); x = lerp(a.x0, a.x1, e); y = lerp(a.y0, a.y1, e); lift = Math.sin(k * Math.PI) * R * 0.5; }
          if (i === sel) lift = R * 0.25 + Math.sin(t * 6) * R * 0.06;
          if (lift) circle(g, x + lift * 0.3, y + lift * 0.6, R, "rgba(0,0,0,.25)");
          stone(g, x, y - lift, board[i], R * (1 + lift / R * 0.12));
          if (pend && pend.removes.includes(i)) { g.strokeStyle = ctx.pal.bad; g.lineWidth = 4 + Math.sin(t * 8) * 1.5; g.beginPath(); g.arc(x, y, R * 1.22, 0, TAU); g.stroke(); }
        }
        // mills formed: glow lines through pending mill
        if (pend) {
          const [x, y] = pt(pend.to); g.strokeStyle = alpha("#ffe9a8", 0.5 + 0.3 * Math.sin(t * 6)); g.lineWidth = 5; g.beginPath(); g.arc(x, y, R * 1.3, 0, TAU); g.stroke();
        }
        for (const a of anims) if (a.kind === "pop") {
          const k = (t - a.t0) / a.dur;
          if (k < 0) stone(g, a.x, a.y, a.p);
          else if (k < 1) stone(g, a.x, a.y - k * R * 0.8, a.p, R * (1 - ease.out(k) * 0.9), 1 - k);
        }
        parts.draw(g);
        if (cursorOn && !ended) { const [x, y] = pt(cursor); focusRing(g, x - R * 1.35, y - R * 1.35, R * 2.7, R * 2.7, "#fff", t, R * 1.35); }
        else if (hover >= 0 && human() && !ended && !thinking) { const [x, y] = pt(hover); g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 2; g.beginPath(); g.arc(x, y, R * 1.15, 0, TAU); g.stroke(); }
        // status + undo
        const st = status();
        const sCol = ended ? "#fff" : col(s.turn);
        const size = portrait ? 24 : Math.min(28, STATUS.w / 9);
        const lines = wrapText(g, st, STATUS, size);
        lines.forEach((l, k) => text(g, l, STATUS.x + (portrait ? 4 : STATUS.w / 2), STATUS.y + (portrait ? STATUS.h / 2 - (lines.length - 1) * size * 0.6 : 30) + k * size * 1.2, { size, color: sCol, align: portrait ? "left" : "center" }));
        if (!portrait && !ended) {
          const ph = phaseOf(s); const tip = ph === "place" ? "Three in a row = mill: take a stone" : ph === "fly" ? "Flying: jump anywhere" : "Slide along the lines";
          text(g, tip, STATUS.x + STATUS.w / 2, STATUS.y + 40 + lines.length * size * 1.2, { size: Math.min(18, STATUS.w / 14), color: "rgba(255,255,255,.55)", weight: 500 });
        }
        if (msgFlash && t - msgFlash.t0 < 1) { const k = t - msgFlash.t0; text(g, "Mill!", bx + B / 2, by + B / 2 - k * 30, { size: B * 0.12 * (1 + k * 0.2), color: alpha("#ffe9a8", 1 - k), shadow: alpha("#000000", 0.5 * (1 - k)) }); }
        const canUndo = (undoStack.length || pend) && !thinking && !ended;
        g.fillStyle = canUndo ? "#6b4424" : "rgba(107,68,36,.35)"; rr(g, UNDO.x, UNDO.y, UNDO.w, UNDO.h, 16).fill();
        g.strokeStyle = canUndo ? "#c8935a" : "rgba(200,147,90,.3)"; g.lineWidth = 2; rr(g, UNDO.x + 1, UNDO.y + 1, UNDO.w - 2, UNDO.h - 2, 15).stroke();
        text(g, "↶ Undo", UNDO.x + UNDO.w / 2, UNDO.y + UNDO.h / 2 + 1, { size: 24, color: canUndo ? "#fff" : "rgba(255,255,255,.4)" });
      },
    };
  },
};
