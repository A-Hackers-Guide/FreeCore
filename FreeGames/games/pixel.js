// Pixel Logic — nonograms. Every puzzle is solvable by line logic alone.
import { generate, runs } from "../logic/nonogram.js";
import { rr, text, focusRing } from "../lib/draw.js";

const SIZES = [5, 10, 15];
const HUES = [340, 200, 150, 28, 265, 5, 185, 48];

export default {
  size: (aspect) => (aspect > 1.1 ? [900, 640] : [640, Math.round(Math.min(1100, Math.max(800, 640 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const C = ctx.colors;
    const n = SIZES[ctx.diff] ?? 10;
    let st;
    if (saved) st = saved;
    else {
      const p = generate(ctx.rng, n);
      st = { sol: p.grid, rows: p.rows, cols: p.cols, cells: p.grid.map((r) => r.map(() => 0)), hints: 0, hue: HUES[Math.floor(ctx.rng() * HUES.length)] };
    }
    const fillColor = `hsl(${st.hue} 62% 50%)`, fillLight = `hsl(${st.hue} 70% 62%)`;
    const rc = Math.max(...st.rows.map((r) => r.length)), cc = Math.max(...st.cols.map((c) => c.length));
    const M = 18, TB = 70;
    const S = Math.floor(Math.min((ctx.W - 2 * M) / (n + rc * 0.62), (ctx.H - 2 * M - TB) / (n + cc * 0.62)));
    const CW = S * 0.62;
    const GW = S * n, totalW = GW + rc * CW, totalH = GW + cc * CW;
    const GX = Math.round((ctx.W - totalW) / 2 + rc * CW), GY = Math.round((ctx.H - TB - totalH) / 2 + cc * CW);
    const tools = [["fill", "Fill"], ["mark", "Mark ✕"], ["undo", "Undo"], ["hint", "Hint"]].map(([k, l], i, a) => {
      const w = Math.min(150, (ctx.W - 2 * M - 30) / a.length), x = ctx.W / 2 - (a.length * (w + 10) - 10) / 2 + i * (w + 10);
      return { k, l, x, y: ctx.H - TB + 6, w, h: 52 };
    });
    const hl = "rgba(127,127,127,.14)";
    let tool = "fill", cx = 0, cy = 0, cursorOn = false, stroke = null, undo = [], done = false, winT = 0;

    const filledCount = () => st.cells.flat().filter((v) => v === 1).length;
    const target = st.sol.flat().reduce((a, b) => a + b, 0);
    const hud = () => ctx.hud({ Size: `${n}×${n}`, Filled: `${filledCount()}/${target}`, Tool: tool === "fill" ? "Fill" : "Mark" });
    const lineDone = (line, clue) => { const r = runs(line.map((v) => (v === 1 ? 1 : 0))); return r.length === clue.length && r.every((v, i) => v === clue[i]); };

    function setCell(x, y, v, rec) {
      if (st.cells[y][x] === v) return;
      rec.push([x, y, st.cells[y][x]]);
      st.cells[y][x] = v;
      ctx.sfx(v === 1 ? "place" : v === 2 ? "click" : "flip", { pitch: 1 + (x + y) * 0.01 });
    }
    function begin(x, y, action) {
      const cur = st.cells[y][x];
      const v = action === "fill" ? (cur === 1 ? 0 : 1) : (cur === 2 ? 0 : 2);
      stroke = { v, rec: [], ox: x, oy: y, axis: null };
      setCell(x, y, v, stroke.rec);
    }
    function extend(x, y) {
      if (!stroke) return;
      if (!stroke.axis && (x !== stroke.ox || y !== stroke.oy)) stroke.axis = x !== stroke.ox ? "x" : "y";
      if (stroke.axis === "x") y = stroke.oy; else if (stroke.axis === "y") x = stroke.ox;
      const x0 = Math.min(x, stroke.ox), x1 = Math.max(x, stroke.ox), y0 = Math.min(y, stroke.oy), y1 = Math.max(y, stroke.oy);
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
        const c = st.cells[yy][xx];
        // Painting only overwrites unknown cells (or cells in the same state when clearing).
        if (stroke.v === 0 ? c !== 0 : c === 0) setCell(xx, yy, stroke.v, stroke.rec);
      }
    }
    function end() {
      if (!stroke) return;
      if (stroke.rec.length) undo.push(stroke.rec);
      stroke = null;
      ctx.save(); hud(); check();
    }
    function check() {
      if (done) return;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if ((st.cells[y][x] === 1) !== (st.sol[y][x] === 1)) return;
      done = true; winT = 0;
      ctx.sfx("combo");
      ctx.later(() => ctx.end({ won: true, title: "Picture complete!", detail: `${n}×${n}${st.hints ? ` · ${st.hints} hint${st.hints > 1 ? "s" : ""}` : ""}` }), 1600);
    }
    function doUndo() {
      const rec = undo.pop();
      if (!rec || done) return;
      for (let i = rec.length - 1; i >= 0; i--) { const [x, y, v] = rec[i]; st.cells[y][x] = v; }
      ctx.sfx("flip"); ctx.save(); hud(); ctx.dirty();
    }
    function hint() {
      if (done) return;
      const mistakes = [], unknown = [];
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const want = st.sol[y][x] ? 1 : 2, c = st.cells[y][x];
        if ((c === 1 && !st.sol[y][x]) || (c === 2 && st.sol[y][x])) mistakes.push([x, y, want]);
        else if (c === 0) unknown.push([x, y, want]);
      }
      if (!mistakes.length && !unknown.length) return;
      // Fix a mistake first; otherwise reveal a random unknown cell.
      const [x, y, v] = mistakes.length ? mistakes[0] : unknown[Math.floor(ctx.rng() * unknown.length)];
      const rec = [];
      setCell(x, y, v, rec);
      undo.push(rec);
      st.hints++; ctx.time += 15;
      cx = x; cy = y; cursorOn = true;
      ctx.toast("Hint: +15 s");
      ctx.save(); hud(); check();
    }
    const cellAt = (x, y) => {
      const gx = Math.floor((x - GX) / S), gy = Math.floor((y - GY) / S);
      return gx >= 0 && gy >= 0 && gx < n && gy < n ? [gx, gy] : null;
    };
    const toolAt = (x, y) => tools.find((t) => x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h);

    hud();
    return {
      get animating() { return done || !!stroke; },
      update(dt) { if (done) winT += dt; },
      button(b, p, repeat) {
        if (done) return;
        const dirs = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
        if (dirs[b]) {
          cursorOn = true;
          cx = (cx + dirs[b][0] + n) % n; cy = (cy + dirs[b][1] + n) % n;
          ctx.sfx("move");
          // Hold A / X while moving to paint a line.
          if (stroke) extend(cx, cy);
        } else if ((b === "a" || b === "b") && !repeat) {
          cursorOn = true;
          begin(cx, cy, b === "a" ? "fill" : "mark");
        } else if (b === "c" && !repeat) { tool = tool === "fill" ? "mark" : "fill"; hud(); }
        ctx.dirty();
      },
      release(b) { if (b === "a" || b === "b") end(); },
      key(e) {
        const k = e.key;
        if (k === "u" || k === "U" || ((k === "z" || k === "Z") && (e.ctrlKey || e.metaKey))) { doUndo(); return true; }
        if (k === "h" || k === "H") { hint(); return true; }
        if (k === "m" || k === "M") return false;
        return false;
      },
      pointer(type, x, y, e) {
        if (done) return;
        if (type === "down") {
          const t = toolAt(x, y);
          if (t) {
            if (t.k === "fill" || t.k === "mark") { tool = t.k; ctx.sfx("select"); hud(); }
            else if (t.k === "undo") doUndo();
            else hint();
            return;
          }
          const c = cellAt(x, y);
          if (!c) return;
          cursorOn = false; cx = c[0]; cy = c[1];
          const action = e && (e.button === 2 || e.ctrlKey) ? "mark" : tool;
          begin(c[0], c[1], action);
          // Long press (touch) switches the stroke to marking.
          if (e && e.pointerType === "touch") stroke.longT = setTimeout(() => {
            if (stroke && stroke.rec.length === 1 && stroke.v !== 2) { const [xx, yy, old] = stroke.rec[0]; st.cells[yy][xx] = old; stroke.rec = []; stroke.v = st.cells[yy][xx] === 2 ? 0 : 2; setCell(xx, yy, stroke.v, stroke.rec); ctx.haptic("select"); ctx.dirty(); }
          }, 450);
        } else if (type === "move" && stroke) {
          const c = cellAt(x, y);
          if (c && (c[0] !== stroke.ox || c[1] !== stroke.oy)) { clearTimeout(stroke.longT); extend(c[0], c[1]); }
        } else if (type === "up") { if (stroke) clearTimeout(stroke.longT); end(); }
      },
      serialize: () => st,
      draw(g) {
        const t = performance.now() / 1000;
        g.fillStyle = C.bg; g.fillRect(0, 0, ctx.W, ctx.H);
        // clue backgrounds
        g.fillStyle = C.panel; rr(g, GX - rc * CW - 6, GY - 4, rc * CW + GW + 10, GW + 8, 10).fill();
        rr(g, GX - 4, GY - cc * CW - 6, GW + 8, cc * CW + GW + 10, 10).fill();
        const fs = Math.max(10, Math.min(22, CW * 0.72));
        for (let y = 0; y < n; y++) {
          const ok = lineDone(st.cells[y], st.rows[y]);
          if (cursorOn && y === cy) { g.fillStyle = hl; g.fillRect(GX - rc * CW - 2, GY + y * S, rc * CW, S); }
          st.rows[y].forEach((v, i, a) => text(g, String(v), GX - (a.length - i - 0.5) * CW - 4, GY + y * S + S / 2 + 1, { size: fs, weight: 700, color: ok ? C.muted : C.text }));
        }
        for (let x = 0; x < n; x++) {
          const col = st.cells.map((r) => r[x]);
          const ok = lineDone(col, st.cols[x]);
          if (cursorOn && x === cx) { g.fillStyle = hl; g.fillRect(GX + x * S, GY - cc * CW - 2, S, cc * CW); }
          st.cols[x].forEach((v, i, a) => text(g, String(v), GX + x * S + S / 2, GY - (a.length - i - 0.5) * CW - 3, { size: fs, weight: 700, color: ok ? C.muted : C.text }));
        }
        // cells
        g.fillStyle = C.panel2; g.fillRect(GX, GY, GW, GW);
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
          const v = st.cells[y][x], px = GX + x * S, py = GY + y * S;
          if (done) {
            const k = Math.min(1, Math.max(0, winT * 2.5 - (x + y) / (2 * n)));
            if (st.sol[y][x]) { g.fillStyle = k > 0.5 ? fillLight : fillColor; g.fillRect(px, py, S, S); }
            else { g.fillStyle = C.panel; g.globalAlpha = k; g.fillRect(px, py, S, S); g.globalAlpha = 1; }
            continue;
          }
          if (v === 1) { g.fillStyle = fillColor; rr(g, px + 1.5, py + 1.5, S - 3, S - 3, S * 0.12).fill(); }
          else if (v === 2) { g.strokeStyle = C.muted; g.lineWidth = Math.max(1.5, S * 0.07); const m = S * 0.3; g.beginPath(); g.moveTo(px + m, py + m); g.lineTo(px + S - m, py + S - m); g.moveTo(px + S - m, py + m); g.lineTo(px + m, py + S - m); g.stroke(); }
        }
        if (!done) {
          g.strokeStyle = C.line; g.lineWidth = 1;
          for (let k = 0; k <= n; k++) { const thick = k % 5 === 0; g.strokeStyle = thick ? C.muted : C.line; g.lineWidth = thick ? 2 : 1; ln(g, GX + k * S, GY, GX + k * S, GY + GW); ln(g, GX, GY + k * S, GX + GW, GY + k * S); }
          if (cursorOn) focusRing(g, GX + cx * S - 1, GY + cy * S - 1, S + 2, S + 2, C.accent, t, 4);
        }
        for (const tb of tools) {
          const on = tb.k === tool;
          g.fillStyle = on ? C.accent : C.panel; rr(g, tb.x, tb.y, tb.w, tb.h, 12).fill();
          if (tb.k === "fill") { g.fillStyle = on ? "#fff" : fillColor; g.fillRect(tb.x + 16, tb.y + tb.h / 2 - 8, 16, 16); }
          text(g, tb.l, tb.x + tb.w / 2 + (tb.k === "fill" ? 10 : 0), tb.y + tb.h / 2 + 1, { size: 16, weight: 700, color: on ? "#fff" : C.text });
        }
      },
    };
  },
};
function ln(g, a, b, c, d) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
