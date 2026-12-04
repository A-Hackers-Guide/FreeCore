// Chess — full rules, five AI strengths (search runs in a worker), or hot-seat for two.
import { parseFEN, START, legalMoves, make, unmake, status, san, positionKey, inCheck, kingSquare, sameMove, search, LEVELS, VALUE, sqName } from "../logic/chess.js";
import { text, rr, fillRR, circle, gridCursor, focusRing, TAU } from "../lib/draw.js";

/* ------------------------------------------------------------ piece art */
// Original vector glyphs in a 100×100 box (base near y = 90).
const GLYPH = {
  P: "M50 17a13 13 0 1 1 0 26a13 13 0 1 1 0-26ZM41 44h18c-1 9 2 18 9 27l2 7H30l2-7c7-9 10-18 9-27Z",
  R: "M28 16h10v8h7v-8h10v8h7v-8h10v20l-6 6v26l5 10H29l5-10V42l-6-6Z",
  N: "M33 78c1-10 6-17 13-22c-6 1-12 4-16 9l-6-5c3-9 8-17 14-23l4-15l8 7c13 1 24 10 27 26c2 9 1 17-1 23Z",
  B: "M50 10a6 6 0 1 1 0 12a6 6 0 1 1 0-12ZM50 22c11 8 18 18 17 29c-1 8-6 13-11 15h-12c-5-2-10-7-11-15c-1-11 6-21 17-29ZM40 66h20l6 12H34Z",
  Q: "M22 26l10 30l8-26l10 24l10-24l8 26l10-30l-4 40l4 12H22l4-12Z",
  K: "M46 6h8v8h8v8h-8v8h-8v-8h-8v-8h8ZM50 30c16 0 26 8 24 22l-6 14l4 12H28l4-12l-6-14c-2-14 8-22 24-22Z",
};
const DECO = { // inner detail lines
  P: "", R: "M34 42h32M35 68h30", N: "M58 34a3 3 0 1 0 0.1 0M48 30c-4 6-6 10-6 16", B: "M44 36l14 14M40 66h20", Q: "M30 66h40", K: "M32 66h36M50 34v28",
};
const BALLS = { Q: [[22, 24], [40, 28], [50, 22], [60, 28], [78, 24]] };
const paths = {};
const P2 = (d) => paths[d] || (paths[d] = new Path2D(d));
export function drawPiece(g, p, x, y, size, alpha = 1) {
  const white = p < "a", t = p.toUpperCase();
  g.save();
  g.globalAlpha = alpha;
  g.translate(x - size / 2, y - size / 2);
  g.scale(size / 100, size / 100);
  const fill = white ? "#f8f2e4" : "#2d2622", edge = white ? "#3a2c1f" : "#0b0806", line = white ? "#8a7560" : "#8c7d70";
  g.lineJoin = "round"; g.lineCap = "round";
  // soft shadow
  g.fillStyle = "rgba(0,0,0,.22)"; g.beginPath(); g.ellipse(50, 90, 30, 5, 0, 0, TAU); g.fill();
  // base slab shared by all pieces
  g.fillStyle = fill; g.strokeStyle = edge; g.lineWidth = 4;
  rr(g, 24, 78, 52, 11, 5); g.fill(); g.stroke();
  const body = P2(GLYPH[t]);
  const grd = g.createLinearGradient(20, 0, 80, 0);
  grd.addColorStop(0, white ? "#ffffff" : "#4a403a"); grd.addColorStop(1, fill);
  g.fillStyle = grd; g.fill(body); g.stroke(body);
  for (const [bx, by] of BALLS[t] || []) { g.beginPath(); g.arc(bx, by, 5, 0, TAU); g.fillStyle = fill; g.fill(); g.stroke(); }
  if (DECO[t]) { g.strokeStyle = line; g.lineWidth = 3; g.stroke(P2(DECO[t])); }
  g.restore();
}

/* ----------------------------------------------------------------- game */
const LIGHT = "#ecd9b8", DARK = "#a97c55";
export default {
  size: (aspect) => (aspect >= 1.2 ? [1010, 660] : [640, Math.round(Math.min(1180, Math.max(900, 640 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    const Q = 75, BX = wide ? 30 : 20, BY = wide ? 30 : 92;
    const PX = wide ? BX + Q * 8 + 26 : BX, PW = wide ? W - PX - 24 : Q * 8;
    const ai = ctx.mode === "ai";
    const level = LEVELS[ctx.diff] || LEVELS[2];
    let s = parseFEN(START), keys = [positionKey(s)], hist = [], st = status(s, keys);
    let flipped = false, sel = -1, targets = [], drag = null, anim = null, picker = null, thinking = false, reqId = 0, last = null, flash = 0;
    const cur = gridCursor(8, 8, { x: 4, y: 6 });
    let worker = null, workerOk = true, buttons = [], restoring = false;

    const humanTurn = () => !st.over && (!ai || s.turn === "w");
    const toScreen = (sq) => { let r = sq >> 3, c = sq & 7; if (flipped) { r = 7 - r; c = 7 - c; } return [BX + c * Q, BY + r * Q]; };
    const fromScreen = (x, y) => { let c = Math.floor((x - BX) / Q), r = Math.floor((y - BY) / Q); if (c < 0 || c > 7 || r < 0 || r > 7) return -1; if (flipped) { r = 7 - r; c = 7 - c; } return r * 8 + c; };
    const cursorSq = () => (flipped ? (7 - cur.y) * 8 + (7 - cur.x) : cur.y * 8 + cur.x);
    const setCursorTo = (sq) => { let r = sq >> 3, c = sq & 7; if (flipped) { r = 7 - r; c = 7 - c; } cur.x = c; cur.y = r; };
    const own = (sq) => s.board[sq] && (s.board[sq] < "a" ? "w" : "b") === s.turn;
    const sideName = (c) => (c === "w" ? "White" : "Black");

    function hud() {
      ctx.hud({ Turn: st.over ? "—" : thinking ? "Thinking…" : ai ? (s.turn === "w" ? "You" : "Computer") : sideName(s.turn), Move: s.full });
    }
    function select(sq) {
      sel = sq;
      targets = st.moves.filter((m) => m.from === sq);
      ctx.sfx("select");
    }
    function deselect() { sel = -1; targets = []; }
    function tryMove(from, to) {
      const ms = st.moves.filter((m) => m.from === from && m.to === to);
      if (!ms.length) return false;
      if (ms.length > 1) { picker = { moves: ms, i: 0, to }; deselect(); return true; }
      play(ms[0]);
      return true;
    }
    function play(m, animate = true) {
      const notation = san(s, m, st.moves);
      const u = make(s, m);
      keys.push(positionKey(s));
      hist.push({ m, u, san: notation });
      last = m;
      deselect(); picker = null;
      st = status(s, keys);
      if (animate) anim = { m, t: 0 };
      ctx.sfx(m.captured ? "hit" : m.flag === "K" || m.flag === "Q" ? "deal" : "place");
      if (st.check && !st.over) { ctx.sfx("flip", { pitch: 0.7 }); flash = 1; }
      ctx.haptic("tap");
      hud();
      ctx.save();
      if (st.over) return finish();
      if (ai && s.turn === "b" && !restoring) think();
    }
    function finish() {
      const r = st.result, reason = st.reason;
      const detail = `${reason[0].toUpperCase() + reason.slice(1)} after ${Math.ceil(hist.length / 2)} moves`;
      ctx.later(() => {
        if (r === "1/2-1/2") ctx.end({ title: "Draw", detail });
        else if (ai) {
          const won = r === "1-0";
          if (won && ctx.diff >= 2) ctx.badge("mate");
          ctx.end({ won, title: won ? "Checkmate! You win" : "Checkmate. The computer wins", detail });
        } else ctx.end({ title: `${r === "1-0" ? "White" : "Black"} wins by checkmate`, detail });
      }, 1100);
    }
    function think() {
      thinking = true; hud();
      const id = ++reqId;
      const fen = toFENsafe();
      const apply = (mv) => {
        if (id !== reqId || st.over) return;
        thinking = false;
        const m = mv && st.moves.find((x) => sameMove(x, mv));
        play(m || st.moves[0]);
      };
      const local = () => ctx.later(() => { if (id !== reqId) return; const r = search(s, { ...level, rng: ctx.rng }); apply(r && r.move); }, 60);
      if (workerOk) {
        try {
          if (!worker) {
            worker = new Worker(new URL("../logic/chess-worker.js", import.meta.url), { type: "module" });
            worker.onerror = () => { workerOk = false; if (thinking) local(); };
          }
          const minDelay = 350, t0 = performance.now();
          worker.onmessage = (e) => {
            if (e.data.id !== reqId) return;
            if (e.data.error) { workerOk = false; local(); return; }
            ctx.later(() => apply(e.data.move), Math.max(0, minDelay - (performance.now() - t0)));
          };
          worker.postMessage({ id, fen, opts: { ...level, seed: (ctx.seed + hist.length * 7919) >>> 0 } });
          return;
        } catch { workerOk = false; }
      }
      local();
    }
    function toFENsafe() {
      let out = "";
      for (let r = 0; r < 8; r++) { let e = 0; for (let c = 0; c < 8; c++) { const p = s.board[r * 8 + c]; if (!p) e++; else { if (e) out += e; e = 0; out += p; } } if (e) out += e; if (r < 7) out += "/"; }
      return `${out} ${s.turn} ${s.castle || "-"} ${s.ep >= 0 ? sqName(s.ep) : "-"} ${s.half} ${s.full}`;
    }
    function undoOne() {
      const h = hist.pop();
      if (!h) return;
      unmake(s, h.m, h.u);
      keys.pop();
    }
    function undo() {
      if (!hist.length || anim) return;
      reqId++; thinking = false;
      if (ai) { do undoOne(); while (hist.length && s.turn !== "w"); }
      else undoOne();
      last = hist.length ? hist[hist.length - 1].m : null;
      st = status(s, keys); deselect(); picker = null;
      ctx.sfx("flip"); hud(); ctx.save();
    }
    function act() { // keyboard / remote "A" on the cursor square
      if (picker) { play(picker.moves[picker.i]); return; }
      if (!humanTurn() || thinking) return;
      const sq = cursorSq();
      if (sel >= 0 && targets.some((m) => m.to === sq)) { tryMove(sel, sq); return; }
      if (own(sq)) { if (sel === sq) deselect(); else select(sq); }
      else if (sel >= 0) { deselect(); ctx.sfx("error"); }
    }

    if (saved) {
      flipped = !!saved.flipped;
      restoring = true;
      for (const mv of saved.moves || []) { const m = st.moves.find((x) => sameMove(x, mv)); if (!m) break; play(m, false); }
      restoring = false;
      if (ai && s.turn === "b" && !st.over && !thinking) think();
    }
    hud();

    /* captured pieces from history */
    function captured(color) { // pieces of `color` that were captured
      return hist.filter((h) => h.m.captured && (h.m.captured < "a" ? "w" : "b") === color).map((h) => h.m.captured).sort((a, b) => VALUE[b.toUpperCase()] - VALUE[a.toUpperCase()]);
    }

    return {
      get animating() { return !!anim || !!drag || cur.visible || thinking || !!picker || flash > 0; },
      update(dt) {
        if (anim) { anim.t += dt / 0.18; if (anim.t >= 1) { anim = null; ctx.dirty(); } }
        if (flash > 0) { flash = Math.max(0, flash - dt * 1.2); if (!flash) ctx.dirty(); }
      },
      button(b, p, repeat) {
        if (picker) {
          if (b === "left" || b === "up") picker.i = (picker.i + picker.moves.length - 1) % picker.moves.length;
          else if (b === "right" || b === "down") picker.i = (picker.i + 1) % picker.moves.length;
          else if (b === "a" && !repeat) play(picker.moves[picker.i]);
          else if (b === "b" && !repeat) picker = null;
          ctx.sfx("move");
          return;
        }
        if (["up", "down", "left", "right"].includes(b)) {
          if (!cur.visible) { cur.visible = true; if (sel >= 0) setCursorTo(sel); }
          else cur.move(b);
          ctx.sfx("move");
        } else if (b === "a" && !repeat) { cur.visible = true; act(); }
        else if (b === "b" && !repeat) { if (sel >= 0) deselect(); else undo(); }
        else if (b === "c" && !repeat) { flipped = !flipped; ctx.save(); }
      },
      key(e) {
        const k = e.key.toLowerCase();
        if (k === "f") { flipped = !flipped; ctx.save(); ctx.dirty(); return true; }
        if (k === "u" || (k === "z" && (e.ctrlKey || e.metaKey))) { undo(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (picker) {
          if (type === "down") picker.armed = true; // the tap that opened the picker doesn't close it
          if (type !== "up" || !picker.armed) return;
          const i = pickerHit(x, y);
          if (i >= 0) play(picker.moves[i]); else picker = null;
          return;
        }
        // panel buttons
        if (type === "up") { const btn = panelHit(x, y); if (btn) { btn(); return; } }
        const sq = fromScreen(x, y);
        if (type === "down") {
          cur.visible = false;
          if (!humanTurn() || thinking || sq < 0) return;
          if (sel >= 0 && targets.some((m) => m.to === sq)) { tryMove(sel, sq); return; }
          if (own(sq)) { if (sel !== sq) select(sq); drag = { from: sq, x, y }; }
          else deselect();
        } else if (type === "move" && drag) {
          drag.x = x; drag.y = y;
        } else if (type === "up" && drag) {
          const from = drag.from; drag = null;
          if (sq >= 0 && sq !== from && !tryMove(from, sq)) ctx.sfx("error");
        }
      },
      serialize: () => ({ moves: hist.map((h) => ({ from: h.m.from, to: h.m.to, promo: h.m.promo || null })), flipped }),
      destroy() { reqId++; if (worker) worker.terminate(); },
      draw(g) { drawAll(g); },
    };

    /* --------------------------------------------------------------- draw */
    function pickerRect() {
      const [x, y] = toScreen(picker.to);
      const n = picker.moves.length, w = Q * 1.05 * n + 16, h = Q * 1.25;
      let px = Math.min(Math.max(BX, x + Q / 2 - w / 2), BX + Q * 8 - w);
      const py = Math.min(Math.max(BY, y + (y < BY + Q * 4 ? Q : -h)), BY + Q * 8 - h);
      return { px, py, w, h };
    }
    function pickerHit(x, y) {
      const { px, py, h } = pickerRect();
      if (y < py || y > py + h) return -1;
      const i = Math.floor((x - px - 8) / (Q * 1.05));
      return i >= 0 && i < picker.moves.length ? i : -1;
    }
    function panelHit(x, y) { const b = buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h); return b && b.fn; }

    function drawAll(g) {
      const C = ctx.colors, t = performance.now() / 1000;
      g.fillStyle = "#1a1512"; g.fillRect(0, 0, W, H);
      const bgr = g.createRadialGradient(W / 2, H / 3, 50, W / 2, H / 2, Math.max(W, H));
      bgr.addColorStop(0, "#3b2c21"); bgr.addColorStop(1, "#140f0c");
      g.fillStyle = bgr; g.fillRect(0, 0, W, H);
      // frame
      fillRR(g, BX - 12, BY - 12, Q * 8 + 24, Q * 8 + 24, 12, "#5a3f2a");
      fillRR(g, BX - 4, BY - 4, Q * 8 + 8, Q * 8 + 8, 6, "#2e1f14");
      for (let sq = 0; sq < 64; sq++) {
        const [x, y] = toScreen(sq);
        const light = ((sq >> 3) + (sq & 7)) % 2 === 0;
        g.fillStyle = light ? LIGHT : DARK; g.fillRect(x, y, Q, Q);
        if (last && (sq === last.from || sq === last.to)) { g.fillStyle = "rgba(255,214,64,.38)"; g.fillRect(x, y, Q, Q); }
        if (sq === sel) { g.fillStyle = "rgba(90,200,120,.5)"; g.fillRect(x, y, Q, Q); }
      }
      // check glow
      if (st.check) {
        const [x, y] = toScreen(kingSquare(s.board, s.turn));
        const gr = g.createRadialGradient(x + Q / 2, y + Q / 2, 4, x + Q / 2, y + Q / 2, Q * 0.7);
        gr.addColorStop(0, `rgba(255,40,40,${0.75 + flash * 0.25})`); gr.addColorStop(1, "rgba(255,40,40,0)");
        g.fillStyle = gr; g.fillRect(x, y, Q, Q);
      }
      // pieces
      const hide = new Set();
      if (anim) hide.add(anim.m.to);
      if (drag) hide.add(drag.from);
      for (let sq = 0; sq < 64; sq++) {
        const p = s.board[sq];
        if (!p || hide.has(sq)) continue;
        const [x, y] = toScreen(sq);
        drawPiece(g, p, x + Q / 2, y + Q / 2, Q * 0.92, drag && drag.from === sq ? 0.4 : 1);
      }
      if (drag) { const [x, y] = toScreen(drag.from); drawPiece(g, s.board[drag.from], x + Q / 2, y + Q / 2, Q * 0.92, 0.35); }
      // legal move markers
      for (const m of targets) {
        const [x, y] = toScreen(m.to);
        if (s.board[m.to] || m.flag === "ep") { g.strokeStyle = "rgba(20,60,30,.55)"; g.lineWidth = 6; g.beginPath(); g.arc(x + Q / 2, y + Q / 2, Q * 0.42, 0, TAU); g.stroke(); }
        else circle(g, x + Q / 2, y + Q / 2, Q * 0.15, "rgba(20,60,30,.45)");
      }
      if (anim) {
        const [x0, y0] = toScreen(anim.m.from), [x1, y1] = toScreen(anim.m.to);
        const k = 1 - Math.pow(1 - Math.min(1, anim.t), 3);
        drawPiece(g, anim.m.promo || anim.m.piece, x0 + (x1 - x0) * k + Q / 2, y0 + (y1 - y0) * k + Q / 2, Q * 0.92);
      }
      if (drag) drawPiece(g, s.board[drag.from], drag.x, drag.y, Q * 1.05);
      // coordinates (on top so piece bases don't cover them)
      for (let i = 0; i < 8; i++) {
        const file = flipped ? 7 - i : i, rank = flipped ? i + 1 : 8 - i;
        text(g, "abcdefgh"[file], BX + i * Q + Q - 7, BY + Q * 8 - 8, { size: 12, color: i % 2 ? DARK : LIGHT, weight: 800 });
        text(g, String(rank), BX + 7, BY + i * Q + 10, { size: 12, color: i % 2 ? LIGHT : DARK, weight: 800 });
      }
      if (cur.visible && !picker) { const [x, y] = toScreen(cursorSq()); focusRing(g, x + 3, y + 3, Q - 6, Q - 6, "#2f6fed", t, 6); }
      if (picker) {
        const { px, py, w, h } = pickerRect();
        g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(BX, BY, Q * 8, Q * 8);
        fillRR(g, px, py, w, h, 14, "#fbf6ec");
        picker.moves.forEach((m, i) => {
          const x = px + 8 + i * Q * 1.05;
          if (i === picker.i) fillRR(g, x, py + 6, Q, h - 12, 10, "rgba(47,111,237,.25)");
          drawPiece(g, m.promo, x + Q / 2, py + h / 2, Q * 0.9);
        });
        text(g, "Promote to", px + w / 2, py - 14, { size: 16, color: "#fff" });
      }
      drawPanel(g, t);
    }

    function playerBox(g, x, y, w, color, label, isTurn) {
      fillRR(g, x, y, w, 64, 12, isTurn ? "rgba(255,255,255,.12)" : "rgba(255,255,255,.05)");
      circle(g, x + 22, y + 22, 9, color === "w" ? "#f8f2e4" : "#2d2622");
      g.strokeStyle = "#8a7560"; g.lineWidth = 2; g.beginPath(); g.arc(x + 22, y + 22, 9, 0, TAU); g.stroke();
      text(g, label, x + 40, y + 22, { size: 17, color: "#f3e9dc", align: "left" });
      if (isTurn && !st.over) text(g, thinking && ai && color === "b" ? "thinking…" : "to move", x + w - 12, y + 22, { size: 13, color: "#ffd66b", align: "right", weight: 600 });
      // captured enemy pieces
      const caps = captured(color === "w" ? "b" : "w");
      caps.forEach((p, i) => drawPiece(g, p, x + 18 + i * 17, y + 48, 26));
      const mat = (c) => captured(c).reduce((a, p) => a + VALUE[p.toUpperCase()], 0);
      const diff = Math.round((mat(color === "w" ? "b" : "w") - mat(color)) / 100);
      if (diff > 0) text(g, "+" + diff, x + 28 + caps.length * 17, y + 48, { size: 13, color: "#cfc3b4", align: "left" });
    }
    function drawPanel(g, t) {
      buttons = [];
      const topColor = flipped ? "w" : "b", botColor = flipped ? "b" : "w";
      const name = (c) => (ai ? (c === "w" ? "You" : `Computer · ${ctx.diffName}`) : c === "w" ? "White" : "Black");
      let listY, listH;
      if (wide) {
        playerBox(g, PX, BY - 12, PW, topColor, name(topColor), s.turn === topColor);
        playerBox(g, PX, BY + Q * 8 - 52, PW, botColor, name(botColor), s.turn === botColor);
        listY = BY + 66; listH = Q * 8 - 66 - 64 - 58;
      } else {
        playerBox(g, PX, 14, PW, topColor, name(topColor), s.turn === topColor);
        playerBox(g, PX, BY + Q * 8 + 18, PW, botColor, name(botColor), s.turn === botColor);
        listY = BY + Q * 8 + 92; listH = H - listY - 70;
      }
      // status line
      const msg = st.over ? (st.result === "1/2-1/2" ? "Draw · " + st.reason : "Checkmate") : st.check ? "Check!" : thinking ? "Computer is thinking…" : "";
      // move list
      fillRR(g, PX, listY, PW, listH, 12, "rgba(0,0,0,.25)");
      const rows = [];
      for (let i = 0; i < hist.length; i += 2) rows.push([Math.floor(i / 2) + 1, hist[i].san, hist[i + 1] ? hist[i + 1].san : ""]);
      const lineH = 24, maxRows = Math.max(1, Math.floor((listH - 16) / lineH));
      const shown = rows.slice(-maxRows);
      if (!rows.length) text(g, ai ? "You play White. Good luck!" : "White to start", PX + PW / 2, listY + listH / 2, { size: 15, color: "#a8998a", weight: 600 });
      shown.forEach((r, i) => {
        const y = listY + 18 + i * lineH;
        text(g, r[0] + ".", PX + 14, y, { size: 15, color: "#8f8172", align: "left", weight: 600 });
        text(g, r[1], PX + 56, y, { size: 16, color: "#f3e9dc", align: "left", weight: 700 });
        text(g, r[2], PX + 56 + Math.min(130, (PW - 70) / 2), y, { size: 16, color: "#f3e9dc", align: "left", weight: 700 });
      });
      // buttons row
      const by = wide ? BY + Q * 8 - 52 - 50 : H - 58, bw = (PW - 16) / 3;
      const btn = (i, label, fn, on = true) => {
        const x = PX + i * (bw + 8);
        fillRR(g, x, by, bw, 40, 10, on ? "rgba(255,255,255,.12)" : "rgba(255,255,255,.04)");
        text(g, label, x + bw / 2, by + 20, { size: 15, color: on ? "#f3e9dc" : "#6f6357" });
        if (on) buttons.push({ x, y: by, w: bw, h: 40, fn });
      };
      btn(0, "Undo (U)", undo, hist.length > 0 && !anim);
      btn(1, "Flip (F)", () => { flipped = !flipped; ctx.save(); });
      btn(2, msg ? msg.slice(0, 18) : "Hint", () => hint(), !msg);
    }
    function hint() {
      if (!humanTurn() || thinking) return;
      const r = search(s, { depth: 3, time: 500, rng: ctx.rng });
      if (r && r.move) { select(r.move.from); targets = targets.filter((m) => m.to === r.move.to); setCursorTo(r.move.to); ctx.toast(`Try ${san(s, r.move, st.moves)}`); }
    }
  },
};
