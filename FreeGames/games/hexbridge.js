// Hexbridge — connection game on a rhombus of hexagons, vs the computer or hot-seat.
import { neighbors, winner, bestMove, replay, canSwap, wantSwap, SWAP } from "../logic/hexbridge.js";
import { compute } from "../lib/worker.js";
import { text, fillRR, rr, circle, particles, shade, alpha, clamp, TAU } from "../lib/draw.js";

const COLOR_NAMES = { standard: ["Red", "Blue"], safe: ["Orange", "Blue"], contrast: ["White", "Yellow"] };
const SQ3 = Math.sqrt(3);

export default {
  size: (aspect) => (aspect >= 1.2 ? [1000, 640] : [640, Math.round(Math.min(1200, Math.max(900, 640 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    const n = clamp(Number(saved?.n ?? ctx.opt("size") ?? 9) || 9, 5, 13);
    const swapRule = saved ? !!saved.swap : String(ctx.opt("swap") ?? "off") === "on";
    const ai = ctx.mode !== "pvp";
    const pcol = [null, ctx.pal.players[0], ctx.pal.players[1]];
    const cn = COLOR_NAMES[ctx.pal.id] || COLOR_NAMES.standard;
    const NAMES = [null, cn[0], cn[1]];
    const nb = neighbors(n);
    const fx = particles(ctx.lowFx ? 80 : 320);

    let gone = false;
    let moves = [], board, turn, result = null, thinking = false, hover = -1, pop = new Map(), winT = 0, msg = "", cursorOn = !!ctx.tv;
    let cur = { r: (n / 2) | 0, c: (n / 2) | 0 };
    function rebuild() { const s = replay(n, moves); board = s.board; turn = s.turn; result = winner(board, n); }
    moves = Array.isArray(saved?.moves) ? saved.moves.slice() : [];
    rebuild();
    const human = () => !result && (!ai || turn === 1);

    /* ------------------------------------------------------- geometry */
    // Wide screens: pointy-top hexes, rows run left→right. Tall screens: flat-top hexes, the
    // rhombus stands upright. Player 1's edges are always the top and bottom ones.
    const A = wide ? [SQ3, 0] : [1.5, SQ3 / 2], Bv = wide ? [SQ3 / 2, 1.5] : [0, SQ3];
    const rot = wide ? Math.PI / 6 : 0;
    const area = wide ? { x: 24, y: 24, w: W - 300, h: H - 48 } : { x: 20, y: 132, w: W - 40, h: H - 132 - 120 };
    let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    for (const [r, c] of [[0, 0], [0, n - 1], [n - 1, 0], [n - 1, n - 1]]) { const x = c * A[0] + r * Bv[0], y = c * A[1] + r * Bv[1]; minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); }
    const pad = 1.9;
    const S = Math.min(area.w / (maxx - minx + pad * 2), area.h / (maxy - miny + pad * 2));
    const ox = area.x + (area.w - (maxx - minx) * S) / 2 - minx * S, oy = area.y + (area.h - (maxy - miny) * S) / 2 - miny * S;
    const pos = (r, c) => [ox + (c * A[0] + r * Bv[0]) * S, oy + (c * A[1] + r * Bv[1]) * S];
    const centers = [];
    for (let i = 0; i < n * n; i++) centers.push(pos((i / n) | 0, i % n));
    function hexPath(g, x, y, R) {
      g.beginPath();
      for (let k = 0; k < 6; k++) { const a = rot + (k * Math.PI) / 3; const px = x + Math.cos(a) * R, py = y + Math.sin(a) * R; k ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.closePath();
    }
    function hit(x, y) {
      let best = -1, bd = S * S * 0.95;
      for (let i = 0; i < centers.length; i++) { const dx = centers[i][0] - x, dy = centers[i][1] - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } }
      return best;
    }

    /* ---------------------------------------------------------- buttons */
    function buttons() {
      const list = [];
      const showSwap = canSwap(moves, swapRule) && !ai && !result;
      if (wide) {
        const x = W - 262, w = 238;
        list.push({ id: "undo", x, y: H - 84, w, h: 60, label: "Undo  (X)", on: moves.length > 0 && !thinking });
        if (showSwap) list.push({ id: "swap", x, y: H - 160, w, h: 60, label: "Swap  (C)", on: true, hot: true });
      } else {
        const y = H - 96, w = showSwap ? (W - 60) / 2 : W - 40;
        list.push({ id: "undo", x: 20, y, w, h: 72, label: "Undo", on: moves.length > 0 && !thinking });
        if (showSwap) list.push({ id: "swap", x: 40 + w, y, w, h: 72, label: "Swap", on: true, hot: true });
      }
      return list;
    }
    const btnAt = (x, y) => buttons().find((b) => b.on && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);

    /* ------------------------------------------------------------- flow */
    function hud() {
      const who = result ? "—" : thinking ? "Thinking…" : ai ? (turn === 1 ? "You" : "Computer") : NAMES[turn];
      ctx.hud({ Turn: who, Stones: moves.filter((m) => m !== SWAP).length, Board: `${n}×${n}` });
    }
    function play(i) {
      if (result || i < 0 || board[i]) { ctx.sfx("error"); return false; }
      moves.push(i);
      board[i] = turn;
      pop.set(i, 0);
      ctx.announce(`${ai ? (turn === 1 ? "You" : "Computer") : NAMES[turn]} played row ${((i / n) | 0) + 1}, column ${(i % n) + 1}`);
      ctx.sfx("place", { pitch: turn === 1 ? 1 : 1.15 }); ctx.haptic("tap");
      turn = 3 - turn;
      msg = "";
      after();
      return true;
    }
    function doSwap() {
      if (!canSwap(moves, swapRule)) return;
      moves.push(SWAP);
      rebuild();
      const i = board.findIndex((v) => v === 2);
      pop.set(i, 0);
      msg = ai ? "The computer swapped your opening stone" : `${NAMES[2]} swapped`;
      ctx.toast(msg);
      ctx.sfx("flip");
      after();
    }
    function after() {
      result = winner(board, n);
      hud(); ctx.save(); ctx.dirty();
      if (result) return finish();
      if (ai && turn === 2) think();
    }
    function finish() {
      winT = 0;
      ctx.sfx(ai && result.player !== 1 ? "lose" : "win");
      if (!ctx.lowFx) for (const i of result.chain) { const [x, y] = centers[i]; fx.burst(x, y, { n: 6, color: [pcol[result.player], "#fff"], speed: 140, life: 0.9, size: 4 }); }
      const stones = moves.filter((m) => m !== SWAP).length;
      if (ai && result.player === 1) {
        if (ctx.diff === 2) ctx.badge("hard");
        if (stones <= 2 * n + 1) ctx.badge("quick");
      }
      if (result.chain.length >= 2 * n) ctx.badge("winding");
      const detail = `${result.chain.length}-cell bridge · ${stones} stones · ${n}×${n}`;
      ctx.later(() => {
        if (ai) ctx.end({ won: result.player === 1, title: result.player === 1 ? "You win!" : "The computer wins", detail });
        else ctx.end({ title: `${NAMES[result.player]} wins!`, detail });
      }, 1700);
    }
    function think() {
      thinking = true; hud();
      const len = moves.length;
      ctx.later(async () => {
        if (moves.length !== len || result || turn !== 2) { thinking = false; hud(); return; }
        if (canSwap(moves, swapRule) && wantSwap(board, n)) { thinking = false; doSwap(); return; }
        const last = moves.length ? moves[moves.length - 1] : -1;
        // searched in the worker (lib/worker.js); Hard thinks ~1.4 s with bridge-aware playouts
        let m = await compute("hexbridge", "bestMove", [Array.from(board), n, 2, ctx.diff, (ctx.rng() * 4294967296) >>> 0, { last: last >= 0 ? last : undefined }]);
        if (gone) return;
        thinking = false;
        if (moves.length !== len || result || turn !== 2) { hud(); return; }
        if (m === undefined || m < 0 || board[m]) m = bestMove(board, n, 2, 1, ctx.rng, { last: last >= 0 ? last : undefined, ms: 200 });
        play(m);
      }, 200);
    }
    function undo() {
      if (thinking || !moves.length) return;
      if (ai) { do moves.pop(); while (moves.length && replay(n, moves).turn !== 1); }
      else moves.pop();
      rebuild(); pop.clear(); msg = ""; fx.clear();
      ctx.sfx("flip"); hud(); ctx.save(); ctx.dirty();
    }
    function press(id) { if (id === "undo") undo(); else if (id === "swap") doSwap(); }

    hud();
    if (ai && turn === 2 && !result) think();

    return {
      get animating() { return pop.size > 0 || fx.list.length > 0 || !!result || thinking || cursorOn; },
      update(dt) {
        for (const [k, v] of pop) { if (v + dt * 4.5 >= 1) pop.delete(k); else pop.set(k, v + dt * 4.5); }
        fx.update(dt);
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
        } else if (b === "a" && !repeat) {
          if (!cursorOn) { cursorOn = true; return; }
          if (human() && !thinking) play(cur.r * n + cur.c);
        } else if (b === "b" && !repeat) undo();
        else if (b === "c" && !repeat) { if (!ai && canSwap(moves, swapRule)) doSwap(); }
      },
      key(e) {
        if (e.key === "u" || e.key === "U") { undo(); return true; }
        return false;
      },
      pointer(type, x, y) {
        const i = hit(x, y);
        if (type === "move") { if (i !== hover) { hover = i; ctx.dirty(); } return; }
        if (type !== "down") return;
        const bt = btnAt(x, y);
        if (bt) { press(bt.id); return; }
        cursorOn = false;
        if (i >= 0) { cur = { r: (i / n) | 0, c: i % n }; if (human() && !thinking) play(i); }
      },
      serialize: () => ({ n, swap: swapRule, moves: moves.slice() }),
      destroy() { gone = true; },
      get debug() { return { n, centers, board: Array.from(board), turn, thinking, result }; },
      draw(g) { drawAll(g); },
    };

    /* ------------------------------------------------------------- draw */
    function stone(g, x, y, p, k = 1, ghost = false) {
      const R = S * 0.98 * k, c = pcol[p];
      g.save();
      if (ghost) g.globalAlpha = 0.45;
      hexPath(g, x, y + S * 0.08, R); g.fillStyle = "rgba(0,0,0,.35)"; g.fill();
      const gr = g.createLinearGradient(x, y - R, x, y + R);
      gr.addColorStop(0, shade(c, 0.32)); gr.addColorStop(1, shade(c, -0.25));
      hexPath(g, x, y, R); g.fillStyle = gr; g.fill();
      hexPath(g, x, y, R * 0.7); g.fillStyle = alpha(shade(c, 0.15), 0.9); g.fill();
      g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = Math.max(1, S * 0.06); hexPath(g, x, y - S * 0.04, R * 0.7); g.stroke();
      if (ctx.pal.shapes) {
        g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = Math.max(2, S * 0.14); g.lineCap = "round"; g.beginPath();
        // direction glyph: along this player's goal axis
        const [ax, ay] = p === 1 ? [Bv[0] - A[0] / 2, Bv[1] - A[1] / 2] : [A[0], A[1]];
        const l = Math.hypot(ax, ay), d = R * 0.38;
        g.moveTo(x - (ax / l) * d, y - (ay / l) * d); g.lineTo(x + (ax / l) * d, y + (ay / l) * d); g.stroke();
      }
      g.restore();
    }
    function drawAll(g) {
      const t = performance.now() / 1000;
      const bg = g.createRadialGradient(W / 2, H * 0.45, 40, W / 2, H / 2, Math.max(W, H) * 0.75);
      bg.addColorStop(0, "#2a2238"); bg.addColorStop(1, "#110d18");
      g.fillStyle = bg; g.fillRect(0, 0, W, H);

      // edge bands: each hex side facing off the board is painted in the colour of that side
      g.lineCap = "round";
      for (let i = 0; i < n * n; i++) {
        const r = (i / n) | 0, c = i % n, [x, y] = centers[i];
        for (const [dr, dc] of [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0]]) {
          const rr2 = r + dr, cc = c + dc;
          if (rr2 >= 0 && rr2 < n && cc >= 0 && cc < n) continue;
          const offR = rr2 < 0 || rr2 >= n, offC = cc < 0 || cc >= n;
          const [qx, qy] = pos(rr2, cc);
          const mx = (x + qx) / 2, my = (y + qy) / 2, dx = qx - x, dy = qy - y, l = Math.hypot(dx, dy);
          const px = (-dy / l) * S * 0.5, py = (dx / l) * S * 0.5;
          const p = offR ? 1 : 2;
          const push = 0.22;
          g.strokeStyle = pcol[p]; g.lineWidth = S * 0.42;
          g.beginPath(); g.moveTo(mx - px + (dx / l) * S * push, my - py + (dy / l) * S * push); g.lineTo(mx + px + (dx / l) * S * push, my + py + (dy / l) * S * push); g.stroke();
        }
      }
      // cells
      for (let i = 0; i < n * n; i++) {
        const [x, y] = centers[i];
        hexPath(g, x, y, S * 0.97);
        const gr = g.createLinearGradient(x, y - S, x, y + S);
        gr.addColorStop(0, "#f3e6cf"); gr.addColorStop(1, "#d8c3a0");
        g.fillStyle = gr; g.fill();
        g.strokeStyle = "#8f7656"; g.lineWidth = Math.max(1, S * 0.07); g.stroke();
      }
      // stones
      for (let i = 0; i < n * n; i++) {
        if (!board[i]) continue;
        const k = pop.has(i) ? 0.55 + 0.45 * Math.sin((pop.get(i) * Math.PI) / 2) : 1;
        stone(g, centers[i][0], centers[i][1], board[i], k * 0.9);
      }
      // last move dot
      const lastM = [...moves].reverse().find((m) => m !== SWAP);
      if (lastM != null && board[lastM] && !result) circle(g, centers[lastM][0], centers[lastM][1], S * 0.16, "rgba(255,255,255,.85)");
      // winning chain
      if (result) {
        const c = result.chain, k = Math.min(1, winT * 1.6), m = Math.max(1, Math.round(c.length * k));
        g.strokeStyle = alpha("#ffffff", 0.85); g.lineWidth = S * (0.22 + 0.06 * Math.sin(t * 7)); g.lineJoin = "round";
        g.beginPath();
        for (let j = 0; j < m; j++) { const [x, y] = centers[c[j]]; j ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
        for (let j = 0; j < m; j++) { const [x, y] = centers[c[j]]; hexPath(g, x, y, S * 0.98); g.strokeStyle = alpha("#fff7c2", 0.6 + 0.4 * Math.sin(t * 6 + j * 0.5)); g.lineWidth = S * 0.12; g.stroke(); }
      }
      // hover / cursor previews
      if (human() && !thinking) {
        const ci = cur.r * n + cur.c;
        if (hover >= 0 && !board[hover] && !cursorOn) stone(g, centers[hover][0], centers[hover][1], turn, 0.86, true);
        if (cursorOn && !board[ci]) stone(g, centers[ci][0], centers[ci][1], turn, 0.86, true);
      }
      if (cursorOn) {
        const [x, y] = centers[cur.r * n + cur.c];
        hexPath(g, x, y, S * 1.02);
        g.strokeStyle = "#ffd23f"; g.lineWidth = Math.max(3, S * 0.13) + Math.sin(t * 6); g.globalAlpha = 0.8 + 0.2 * Math.sin(t * 6); g.stroke(); g.globalAlpha = 1;
      }
      fx.draw(g);

      // side / top panel
      const info = result ? (ai ? (result.player === 1 ? "You linked your edges!" : "The computer linked its edges") : `${NAMES[result.player]} wins!`)
        : thinking ? "Computer is thinking…" : msg || (ai ? (turn === 1 ? "Your move" : "") : `${NAMES[turn]} to move`);
      const tip = moves.length < 3 && !result ? (ai ? `Link your ${NAMES[1].toLowerCase()} edges (top and bottom) with a chain of hexes.` : `${NAMES[1]} links top–bottom, ${NAMES[2]} links left–right.`) : "";
      const swapTip = canSwap(moves, swapRule) && !ai && !result ? `${NAMES[2]}: play a stone, or swap to take the opening one.` : "";
      const row = (x, y, w, p, label, sub) => {
        fillRR(g, x, y, w, 70, 14, turn === p && !result ? "rgba(255,255,255,.13)" : "rgba(255,255,255,.05)");
        stone(g, x + 38, y + 35, p, 22 / S);
        text(g, label, x + 74, y + 26, { size: 19, color: "#f4ecff", align: "left" });
        text(g, sub, x + 74, y + 50, { size: 14, color: "#b6a9c9", align: "left", weight: 500 });
      };
      if (wide) {
        const px = W - 262, pw = 238;
        row(px, 28, pw, 1, ai ? "You" : NAMES[1], "top ↕ bottom");
        row(px, 110, pw, 2, ai ? "Computer" + (ctx.diffName ? " · " + ctx.diffName : "") : NAMES[2], "left ↔ right");
        text(g, info, px + pw / 2, 220, { size: 19, color: "#ffd66b" });
        wrap(g, swapTip || tip, px + pw / 2, 256, pw, 16, "#cbbfe0");
      } else {
        const pw = (W - 60) / 2;
        row(20, 18, pw, 1, ai ? "You" : NAMES[1], "top ↕ bottom");
        row(40 + pw, 18, pw, 2, ai ? "Computer" : NAMES[2], "left ↔ right");
        text(g, info, W / 2, 108, { size: 20, color: "#ffd66b" });
        if (swapTip || tip) wrap(g, swapTip || tip, W / 2, H - 132, W - 60, 16, "#cbbfe0");
      }
      for (const b of buttons()) {
        fillRR(g, b.x, b.y, b.w, b.h, 14, b.hot ? alpha(pcol[2], 0.85) : b.on ? "rgba(255,255,255,.15)" : "rgba(255,255,255,.05)");
        text(g, b.label, b.x + b.w / 2, b.y + b.h / 2, { size: 20, color: b.on ? "#fff" : "#6f6580" });
      }
    }
    function wrap(g, s, x, y, w, size, color) {
      if (!s) return;
      g.font = `500 ${size}px system-ui, sans-serif`;
      const words = s.split(" "), lines = [];
      let line = "";
      for (const wd of words) { const tst = line ? line + " " + wd : wd; if (g.measureText(tst).width > w - 10 && line) { lines.push(line); line = wd; } else line = tst; }
      if (line) lines.push(line);
      lines.forEach((l, k) => text(g, l, x, y + k * (size + 6), { size, color, weight: 500 }));
    }
  },
};
