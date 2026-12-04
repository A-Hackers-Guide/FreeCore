// Dots & Boxes — vs computer or hot-seat, on a notebook page.
import { newGame, clone, play, over, score, aiMove, boxesOf, sidesOf } from "../logic/dots.js";
import { text, circle, rr, focusRing } from "../lib/draw.js";
import { colourName } from "../lib/palette.js";

const BASE = { 1: "#e5484d", 2: "#2f6fed" };
const SIZE = 640, M = 64;

export default {
  size: [SIZE, SIZE + 40],
  touch: "none", // tap the board directly; keys / controller / remote drive a cursor
  labels: { a: "Draw", b: "Undo" },
  create(ctx, saved) {
    const pid = (ctx.pal && ctx.pal.id) || "standard"; // colour-blind palettes (light paper, so dark inks)
    const COL = pid === "safe" ? { 1: "#d55e00", 2: "#0072b2" } : pid === "contrast" ? { 1: "#c00070", 2: "#0038ff" } : BASE;
    const ai = ctx.mode === "ai";
    const n = [3, 4, 6][ctx.diff] ?? 4;
    let s = saved ? Object.assign(newGame(n), saved.s) : newGame(n);
    const undoStack = saved?.undo || [];
    const S = (SIZE - 2 * M) / n;
    const born = new Map(); // line/box → time drawn (for animation)
    let hover = -1, cursor = 0, cursorOn = false, thinking = false, ended = false, last = -1;
    // colour words follow the inks actually drawn ("Magenta" in high contrast, never a wrong "Red")
    const INK = { 1: colourName(COL[1]), 2: colourName(COL[2]) };
    const name = (p) => (ai ? (p === 1 ? "You" : "Computer") : INK[p]);
    const human = () => !ai || s.turn === 1;

    // Geometry of line l: endpoints + half-grid coords for cursor navigation.
    function geo(l) {
      if (l < s.HN) { const r = Math.floor(l / s.C), c = l % s.C; return { x1: M + c * S, y1: M + r * S, x2: M + (c + 1) * S, y2: M + r * S, hx: 2 * c + 1, hy: 2 * r }; }
      const k = l - s.HN, r = Math.floor(k / (s.C + 1)), c = k % (s.C + 1);
      return { x1: M + c * S, y1: M + r * S, x2: M + c * S, y2: M + (r + 1) * S, hx: 2 * c, hy: 2 * r + 1 };
    }
    const G = Array.from({ length: s.lines.length }, (_, l) => geo(l));
    cursor = G.findIndex((g, l) => !s.lines[l]); if (cursor < 0) cursor = 0;
    function hud() {
      const [, a, b] = score(s);
      ctx.hud({ [name(1)]: a, [name(2)]: b, Turn: ended ? "—" : thinking ? "Thinking…" : name(s.turn) });
    }
    function draw(l) {
      if (ended || s.lines[l]) { ctx.sfx("error"); return; }
      const mover = s.turn;
      if (human()) { undoStack.push(clone(s)); if (undoStack.length > 200) undoStack.shift(); }
      const done = play(s, l);
      last = l;
      const now = performance.now();
      born.set("l" + l, now);
      for (const b of done) born.set("b" + b, now);
      if (done.length) { ctx.sfx("coin", { pitch: 1 + done.length * 0.1 }); ctx.haptic("success"); } else ctx.sfx("place", { pitch: mover === 1 ? 1.1 : 0.9 });
      hud(); ctx.save(); ctx.dirty();
      ctx.announce(`${name(mover)} drew a line${done.length ? ` and took ${done.length === 1 ? "a box" : done.length + " boxes"}, goes again` : ""}`);
      if (over(s)) return finish();
      if (ai && s.turn === 2) think();
    }
    function think() {
      thinking = true; hud();
      ctx.later(() => { thinking = false; draw(aiMove(s, ctx.diff, ctx.rng)); }, 420);
    }
    function finish() {
      ended = true; hud();
      const [, a, b] = score(s);
      ctx.later(() => {
        if (a === b) ctx.end({ title: "It's a tie", detail: `${a} – ${b}` });
        else if (ai) ctx.end({ won: a > b, title: a > b ? "You win!" : "The computer wins", detail: `${a} – ${b}` });
        else ctx.end({ title: `${a > b ? INK[1] : INK[2]} wins!`, detail: `${a} – ${b}` });
      }, 1100);
    }
    function undo() {
      if (thinking || ended || !undoStack.length) return;
      s = undoStack.pop();
      born.clear(); last = -1;
      ctx.sfx("flip"); hud(); ctx.save(); ctx.dirty();
    }
    function nearest(x, y) {
      let best = -1, bd = S * 0.32;
      G.forEach((g, l) => {
        if (s.lines[l]) return;
        const t = Math.max(0, Math.min(1, ((x - g.x1) * (g.x2 - g.x1) + (y - g.y1) * (g.y2 - g.y1)) / (S * S)));
        const d = Math.hypot(x - (g.x1 + (g.x2 - g.x1) * t), y - (g.y1 + (g.y2 - g.y1) * t));
        if (d < bd) { bd = d; best = l; }
      });
      return best;
    }
    function moveCursor(dir) {
      const a = G[cursor];
      const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
      let best = -1, bs = Infinity;
      G.forEach((g, l) => {
        if (l === cursor) return;
        const ex = g.hx - a.hx, ey = g.hy - a.hy;
        const main = ex * dx + ey * dy;
        if (main <= 0) return;
        const cross = Math.abs(ex * dy) + Math.abs(ey * dx);
        const sc = main + cross * 0.6 + (s.lines[l] ? 0.3 : 0);
        if (sc < bs) { bs = sc; best = l; }
      });
      if (best >= 0) { cursor = best; ctx.sfx("move"); }
      cursorOn = true;
    }
    const UNDO = { x: SIZE - 118, y: SIZE - 6, w: 100, h: 36 };
    const inUndo = (x, y) => x >= UNDO.x && x <= UNDO.x + UNDO.w && y >= UNDO.y && y <= UNDO.y + UNDO.h;

    hud();
    if (ai && s.turn === 2 && !over(s)) think();
    return {
      get animating() { const now = performance.now(); for (const t of born.values()) if (now - t < 450) return true; return false; },
      button(b, p, repeat) {
        if (["up", "down", "left", "right"].includes(b)) { moveCursor(b); return; }
        if (repeat) return;
        if (b === "a") { if (!cursorOn) { cursorOn = true; return; } if (human() && !thinking) draw(cursor); }
        else if (b === "b") undo();
      },
      key(e) { if (e.key === "u" || e.key === "U") { undo(); return true; } return false; },
      pointer(type, x, y) {
        if (type === "move" || type === "down") { hover = nearest(x, y); cursorOn = false; ctx.dirty(); }
        if (type === "up") {
          if (inUndo(x, y)) return undo();
          const l = nearest(x, y);
          if (l >= 0 && human() && !thinking) { cursor = l; draw(l); }
          hover = -1;
        }
      },
      serialize: () => ({ s: { lines: s.lines, boxes: s.boxes, turn: s.turn }, undo: undoStack.slice(-30) }),
      draw(g) {
        const now = performance.now();
        g.fillStyle = "#fbf7ec"; g.fillRect(0, 0, ctx.W, ctx.H);
        g.strokeStyle = "rgba(80,140,210,.16)"; g.lineWidth = 1;
        for (let y = 20; y < ctx.H; y += 26) { g.beginPath(); g.moveTo(0, y); g.lineTo(ctx.W, y); g.stroke(); }
        g.strokeStyle = "rgba(229,72,77,.25)"; g.beginPath(); g.moveTo(34, 0); g.lineTo(34, ctx.H); g.stroke();
        // boxes
        s.boxes.forEach((o, b) => {
          if (!o) return;
          const r = Math.floor(b / s.C), c = b % s.C;
          const t = Math.min(1, (now - (born.get("b" + b) ?? 0)) / 350);
          const pad = S * 0.12 * (1 - t);
          g.fillStyle = o === 1 ? "rgba(229,72,77,.22)" : "rgba(47,111,237,.22)";
          g.fillRect(M + c * S + 4 + pad, M + r * S + 4 + pad, S - 8 - pad * 2, S - 8 - pad * 2);
          text(g, o === 1 ? (ai ? "Y" : "R") : ai ? "C" : "B", M + c * S + S / 2, M + r * S + S / 2 + 2, { size: S * 0.42 * (0.6 + 0.4 * t), color: COL[o], font: "Georgia, serif", weight: 800 });
        });
        // lines
        g.lineCap = "round";
        G.forEach((L, l) => {
          const v = s.lines[l];
          if (!v) {
            g.strokeStyle = "rgba(60,70,90,.12)"; g.lineWidth = 3; g.setLineDash([3, 7]);
            g.beginPath(); g.moveTo(L.x1, L.y1); g.lineTo(L.x2, L.y2); g.stroke(); g.setLineDash([]);
            return;
          }
          const t = Math.min(1, (now - (born.get("l" + l) ?? 0)) / 160);
          const cx = (L.x1 + L.x2) / 2, cy = (L.y1 + L.y2) / 2;
          g.strokeStyle = COL[v]; g.lineWidth = l === last ? 7 : 6;
          g.beginPath(); g.moveTo(cx + (L.x1 - cx) * t, cy + (L.y1 - cy) * t); g.lineTo(cx + (L.x2 - cx) * t, cy + (L.y2 - cy) * t); g.stroke();
        });
        const show = (l, alpha) => { if (l < 0 || s.lines[l]) return; const L = G[l]; g.strokeStyle = COL[s.turn]; g.globalAlpha = alpha; g.lineWidth = 6; g.beginPath(); g.moveTo(L.x1, L.y1); g.lineTo(L.x2, L.y2); g.stroke(); g.globalAlpha = 1; };
        if (human() && !ended && !thinking) show(hover, 0.4);
        if (cursorOn && !ended) {
          const L = G[cursor];
          show(cursor, 0.45);
          focusRing(g, Math.min(L.x1, L.x2) - 10, Math.min(L.y1, L.y2) - 10, Math.abs(L.x2 - L.x1) + 20, Math.abs(L.y2 - L.y1) + 20, COL[s.turn], now / 1000, 10);
        }
        for (let r = 0; r <= s.R; r++) for (let c = 0; c <= s.C; c++) { circle(g, M + c * S, M + r * S, 7, "#2b3443"); circle(g, M + c * S - 2, M + r * S - 2, 2, "rgba(255,255,255,.5)"); }
        // footer: turn + undo
        text(g, ended ? "" : thinking ? "Computer is thinking…" : `${name(s.turn)} to move`, M, SIZE + 12, { size: 18, color: COL[s.turn], align: "left", weight: 700 });
        g.fillStyle = undoStack.length && !thinking ? "#2b3443" : "rgba(43,52,67,.3)"; rr(g, UNDO.x, UNDO.y, UNDO.w, UNDO.h, 18).fill();
        text(g, "↶ Undo", UNDO.x + UNDO.w / 2, UNDO.y + UNDO.h / 2 + 1, { size: 15, color: "#fff" });
      },
    };
  },
};
