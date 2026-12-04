// Pitch Camp — tents & trees logic puzzle on a generated meadow with exactly one answer.
import { generate, hint, violations, isSolved, validPuzzle, EMPTY, TENT, GRASS, SIZES } from "../logic/pitchcamp.js";
import { text, rr, fillRR, circle, focusRing, particles, alpha, TAU } from "../lib/draw.js";

const STATE_WORD = ["empty", "tent", "grass"];

export default {
  size: (aspect) => (aspect >= 1.15 ? [1000, 680] : [640, Math.round(Math.min(1160, Math.max(880, 640 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    let p, cells, hints = 0, history = [];
    if (saved) {
      if (!validPuzzle(saved.p) || !Array.isArray(saved.cells) || saved.cells.length !== saved.p.n * saved.p.n) throw new Error("pitchcamp: bad save");
      p = saved.p;
      cells = saved.cells.map((v) => (v === TENT || v === GRASS ? v : EMPTY));
      for (const t of p.trees) cells[t] = EMPTY;
      hints = Number(saved.hints) || 0;
      history = Array.isArray(saved.history) ? saved.history.filter((g) => Array.isArray(g)).slice(-200) : [];
    } else {
      const n = SIZES[ctx.diff] ?? 8;
      p = generate(ctx.rng, n);
      cells = new Array(n * n).fill(EMPTY);
    }
    const n = p.n, N = n * n, tree = new Set(p.trees);
    const fx = particles(ctx.lowFx ? 60 : 240);

    /* ---------------------------------------------------------- layout */
    const area = wide ? { x: 30, y: 30, s: Math.min(H - 60, W - 360) } : { x: 20, y: 96, s: Math.min(W - 40, H - 96 - 150) };
    const T = Math.floor(area.s / (n + 0.9)), band = Math.round(T * 0.9);
    const GX = area.x + band + Math.floor((area.s - band - T * n) / 2), GY = area.y + band;
    const btns = (() => {
      const defs = [["hint", "Hint (H)"], ["undo", "Undo (U)"], ["fill", "Fill grass (F)"]];
      if (wide) { const x = GX + T * n + 40, w = W - x - 30; return defs.map(([k, l], i) => ({ k, l, x, y: GY + 120 + i * 78, w, h: 64 })); }
      const y = GY + T * n + 30, w = (W - 40 - 24) / 3;
      return defs.map(([k, l], i) => ({ k, l: l.replace(/ \(.\)$/, ""), x: 20 + i * (w + 12), y, w, h: 72 }));
    })();
    const btnAt = (x, y) => btns.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    const cellAt = (x, y) => { const c = Math.floor((x - GX) / T), r = Math.floor((y - GY) / T); return c < 0 || r < 0 || c >= n || r >= n ? -1 : r * n + c; };
    const clueAt = (x, y) => {
      if (y >= GY && y < GY + T * n && x >= GX - band && x < GX) return { row: Math.floor((y - GY) / T) };
      if (x >= GX && x < GX + T * n && y >= GY - band && y < GY) return { col: Math.floor((x - GX) / T) };
      return null;
    };

    /* ------------------------------------------------------------ state */
    let cx = 0, cy = 0, cursorOn = !!ctx.tv, done = false, hintCell = -1, hintT = 0, msg = "", drag = null, winT = 0;
    const R = (i) => ((i / n) | 0) + 1, C = (i) => (i % n) + 1;
    let V = violations(p, cells);
    const lineInfo = (i) => `row ${V.rows[R(i) - 1]} of ${p.rows[R(i) - 1]} tents, column ${V.cols[C(i) - 1]} of ${p.cols[C(i) - 1]}`;
    const describe = (i) => `Row ${R(i)}, column ${C(i)}, ${tree.has(i) ? "tree" : STATE_WORD[cells[i]]}. ${lineInfo(i)}`;
    const tentsPlaced = () => cells.reduce((a, v) => a + (v === TENT ? 1 : 0), 0);
    function hud() { ctx.hud({ Tents: `${tentsPlaced()}/${p.sol.length}`, Hints: hints, Size: `${n}×${n}` }); }

    function setCells(changes, { sound = true, say = true } = {}) {
      const group = [];
      for (const [i, v] of changes) { if (tree.has(i) || cells[i] === v) continue; group.push([i, cells[i]]); cells[i] = v; }
      if (!group.length) return false;
      history.push(group); if (history.length > 200) history.shift();
      if (group.some(([i]) => i === hintCell)) hintCell = -1;
      after(group, sound, say);
      return true;
    }
    function after(group, sound, say) {
      V = violations(p, cells);
      if (sound) { const v = cells[group[group.length - 1][0]]; ctx.sfx(v === TENT ? "place" : v === GRASS ? "click" : "flip"); ctx.haptic("tap"); }
      if (say && group.length === 1) { const i = group[0][0]; ctx.announce(`${cells[i] === EMPTY ? "Cleared" : STATE_WORD[cells[i]][0].toUpperCase() + STATE_WORD[cells[i]].slice(1)} at row ${R(i)}, column ${C(i)}. ${lineInfo(i)}${V.touch.has(i) ? ". Touches another tent" : ""}`); }
      else if (say) ctx.announce(`${group.length} squares changed`);
      msg = "";
      hud(); ctx.save(); ctx.dirty();
      if (isSolved(p, cells)) win();
    }
    function cycle(i) {
      if (done || i < 0) return;
      if (tree.has(i)) { ctx.sfx("error"); ctx.announce(describe(i)); return; }
      setCells([[i, (cells[i] + 1) % 3]]);
    }
    function set(i, v) { if (done || i < 0) return; if (tree.has(i)) { ctx.sfx("error"); return; } setCells([[i, v]]); }
    function fillLine(line) {
      if (done) return;
      const list = line.row != null ? Array.from({ length: n }, (_, c) => line.row * n + c) : Array.from({ length: n }, (_, r) => r * n + line.col);
      const have = list.filter((i) => cells[i] === TENT).length, need = line.row != null ? p.rows[line.row] : p.cols[line.col];
      const name = line.row != null ? `Row ${line.row + 1}` : `Column ${line.col + 1}`;
      if (have !== need) { ctx.sfx("error"); ctx.toast(`${name} needs ${need} tent${need === 1 ? "" : "s"} first (has ${have}).`); return; }
      if (!setCells(list.filter((i) => !tree.has(i) && cells[i] === EMPTY).map((i) => [i, GRASS]), { say: false })) { ctx.toast(`${name} is already filled.`); return; }
      ctx.announce(`${name} filled with grass`);
    }
    function fillAtCursor() {
      const i = cy * n + cx;
      const rowOk = V.rows[cy] === p.rows[cy], colOk = V.cols[cx] === p.cols[cx];
      if (!rowOk && !colOk) { fillLine({ row: cy }); return; }
      if (rowOk) fillLine({ row: cy });
      if (colOk) fillLine({ col: cx });
    }
    function undo() {
      if (done || !history.length) return;
      const group = history.pop();
      for (const [i, v] of group.slice().reverse()) cells[i] = v;
      V = violations(p, cells);
      ctx.sfx("flip"); ctx.announce("Undone"); hud(); ctx.save(); ctx.dirty();
    }
    function giveHint() {
      if (done) return;
      const hnt = hint(p, cells);
      if (!hnt) return;
      hints++; hintCell = hnt.i; hintT = 0; msg = hnt.reason;
      cx = hnt.i % n; cy = (hnt.i / n) | 0;
      ctx.sfx("select"); ctx.announce("Hint: " + hnt.reason, { assertive: true });
      hud(); ctx.save();
    }
    function win() {
      done = true; winT = 0; hintCell = -1;
      ctx.sfx("combo");
      if (!ctx.lowFx) for (const t of p.sol) fx.burst(GX + (t % n + 0.5) * T, GY + (((t / n) | 0) + 0.5) * T, { n: 6, color: ["#ffd23f", "#ffffff", "#7dd35a"], speed: 90, life: 0.8, size: 4 });
      if (n >= 8 && !hints) ctx.badge("nohint");
      if (n === 10) ctx.badge("big");
      if (n === 6 && ctx.time < 60) ctx.badge("fast");
      ctx.later(() => ctx.end({ won: true, title: "Camp is pitched!", detail: `${n}×${n} meadow · ${p.sol.length} tents${hints ? ` · ${hints} hint${hints > 1 ? "s" : ""}` : ""}` }), ctx.reducedMotion ? 500 : 1300);
    }

    hud();
    return {
      get animating() { return true; },
      update(dt) { fx.update(dt); hintT += dt; if (done) winT += dt; },
      button(b, pl, repeat) {
        const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[b];
        if (d) {
          if (!cursorOn) { cursorOn = true; ctx.announce(describe(cy * n + cx)); return; }
          cx = Math.max(0, Math.min(n - 1, cx + d[0])); cy = Math.max(0, Math.min(n - 1, cy + d[1]));
          ctx.sfx("move"); ctx.announce(describe(cy * n + cx));
        } else if (b === "a" && !repeat) { cursorOn = true; cycle(cy * n + cx); }
        else if (b === "b" && !repeat) undo();
        else if (b === "c" && !repeat) giveHint();
      },
      key(e) {
        const k = e.key.toLowerCase(), i = cy * n + cx;
        if (e.ctrlKey || e.metaKey) { if (k === "z") { undo(); return true; } return false; }
        if (k === "t") { cursorOn = true; set(i, TENT); return true; }
        if (k === "g") { cursorOn = true; set(i, GRASS); return true; }
        if (k === "0" || k === "backspace" || k === "delete") { cursorOn = true; set(i, EMPTY); return true; }
        if (k === "f") { fillAtCursor(); return true; }
        if (k === "h") { giveHint(); return true; }
        if (k === "u") { undo(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type === "down") {
          const b = btnAt(x, y);
          if (b) { if (b.k === "hint") giveHint(); else if (b.k === "undo") undo(); else fillAtCursor(); return; }
          const cl = clueAt(x, y);
          if (cl) { fillLine(cl); return; }
          const i = cellAt(x, y);
          if (i < 0) return;
          cursorOn = false; cx = i % n; cy = (i / n) | 0;
          drag = { start: i, last: i, painting: false, h0: history.length };
        } else if (type === "move" && drag) {
          const i = cellAt(x, y);
          if (i < 0 || i === drag.last) return;
          drag.last = i;
          if (!drag.painting) { drag.painting = true; if (cells[drag.start] === EMPTY && !tree.has(drag.start)) setCells([[drag.start, GRASS]], { say: false }); }
          if (cells[i] === EMPTY && !tree.has(i)) setCells([[i, GRASS]], { say: false });
          cx = i % n; cy = (i / n) | 0;
        } else if (type === "up" && drag) {
          if (!drag.painting) cycle(drag.start);
          else {
            // one stroke = one undo step
            const parts = history.splice(drag.h0);
            if (parts.length) history.push(parts.flat());
            ctx.announce(parts.length ? `Grass painted on ${parts.flat().length} squares` : "Grass painted");
          }
          drag = null;
        }
      },
      serialize: () => ({ p, cells: cells.slice(), hints, history: history.slice(-100) }),
      get debug() { return { p, cells, V, done, history: history.length, GX, GY, T, band, btns }; },
      draw(g) { drawAll(g); },
    };

    /* ------------------------------------------------------------ draw */
    function drawTree(g, x, y) {
      g.fillStyle = "#6b4426"; g.fillRect(x - T * 0.06, y + T * 0.06, T * 0.12, T * 0.3);
      circle(g, x, y - T * 0.04, T * 0.3, "#2f6b2a");
      circle(g, x - T * 0.1, y - T * 0.12, T * 0.14, "#4ea843");
    }
    function drawTent(g, x, y, bad) {
      const s = T * 0.34;
      g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 1.1, y + s * 0.8); g.lineTo(x - s * 1.1, y + s * 0.8); g.closePath();
      g.fillStyle = bad ? ctx.pal.bad : "#f2b705"; g.fill();
      g.strokeStyle = "#5a3a00"; g.lineWidth = Math.max(2, T * 0.05); g.stroke();
      g.beginPath(); g.moveTo(x, y - s); g.lineTo(x, y + s * 0.8); g.moveTo(x, y + s * 0.8); g.lineTo(x - s * 0.3, y + s * 0.2); g.stroke();
      if (bad && ctx.pal.shapes) { g.strokeStyle = "#000"; g.lineWidth = Math.max(2, T * 0.06); g.beginPath(); g.moveTo(x - s * 0.5, y + s * 0.1); g.lineTo(x + s * 0.5, y + s * 0.7); g.moveTo(x + s * 0.5, y + s * 0.1); g.lineTo(x - s * 0.5, y + s * 0.7); g.stroke(); }
    }
    function drawGrass(g, x, y) {
      g.strokeStyle = "#2f7a2a"; g.lineWidth = Math.max(2, T * 0.05); g.lineCap = "round";
      g.beginPath();
      for (const dx of [-0.16, 0, 0.16]) { g.moveTo(x + dx * T, y + T * 0.14); g.lineTo(x + dx * T * 1.4, y - T * 0.12); }
      g.stroke();
    }
    function drawAll(g) {
      const t = performance.now() / 1000;
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#cde8a8"); bg.addColorStop(1, "#86b85a");
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      fillRR(g, GX - 8, GY - 8, T * n + 16, T * n + 16, 12, "#5f8f3a");
      for (let i = 0; i < N; i++) {
        const x = GX + (i % n) * T, y = GY + ((i / n) | 0) * T;
        g.fillStyle = cells[i] === GRASS ? "#a9d77e" : ((i % n) + ((i / n) | 0)) % 2 ? "#e7f2c8" : "#dcebb8";
        g.fillRect(x + 1, y + 1, T - 2, T - 2);
      }
      for (let i = 0; i < N; i++) {
        const x = GX + (i % n + 0.5) * T, y = GY + (((i / n) | 0) + 0.5) * T;
        if (tree.has(i)) {
          drawTree(g, x, y);
          if (V.lonely.includes(i)) { g.strokeStyle = ctx.pal.bad; g.lineWidth = 4; if (ctx.pal.shapes) g.setLineDash([6, 4]); g.beginPath(); g.arc(x, y, T * 0.44, 0, TAU); g.stroke(); g.setLineDash([]); }
        } else if (cells[i] === TENT) drawTent(g, x, y, V.touch.has(i));
        else if (cells[i] === GRASS) drawGrass(g, x, y);
      }
      // edge numbers: dimmed with a tick when the line has exactly its tents, warning colour when over
      const fs = Math.max(14, Math.min(30, T * 0.5));
      for (let k = 0; k < n; k++) {
        for (const [have, need, over, x, y] of [[V.rows[k], p.rows[k], V.overRows.includes(k), GX - band / 2, GY + (k + 0.5) * T], [V.cols[k], p.cols[k], V.overCols.includes(k), GX + (k + 0.5) * T, GY - band / 2]]) {
          const ok = have === need;
          if (over) fillRR(g, x - fs * 0.7, y - fs * 0.7, fs * 1.4, fs * 1.4, 8, alpha(ctx.pal.bad, 0.85));
          text(g, String(need), x, y, { size: fs, color: over ? "#fff" : ok ? "rgba(30,60,20,.4)" : "#1f3a10", weight: 800 });
          if (ok) text(g, "✓", x + fs * 0.55, y - fs * 0.45, { size: fs * 0.55, color: "#2f7a2a" });
          if (over && ctx.pal.shapes) text(g, "!", x + fs * 0.6, y - fs * 0.5, { size: fs * 0.6, color: "#000" });
        }
      }
      if (hintCell >= 0) {
        const x = GX + (hintCell % n) * T, y = GY + ((hintCell / n) | 0) * T;
        g.strokeStyle = ctx.pal.info; g.lineWidth = 5; g.globalAlpha = ctx.reducedMotion ? 1 : 0.6 + 0.4 * Math.sin(hintT * 7);
        rr(g, x + 3, y + 3, T - 6, T - 6, 8).stroke(); g.globalAlpha = 1;
      }
      if (cursorOn && !done) focusRing(g, GX + cx * T + 3, GY + cy * T + 3, T - 6, T - 6, "#1d4fbf", t, 8);
      fx.draw(g);
      // info + buttons
      const info = done ? "Camp is pitched!" : msg || (V.any ? "Something breaks a rule (marked)." : `Place ${p.sol.length} tents: one beside each tree, none touching.`);
      if (wide) {
        const x = GX + T * n + 40, w = W - x - 30;
        text(g, `Tents ${tentsPlaced()} / ${p.sol.length}`, x + w / 2, GY + 30, { size: 24, color: "#1f3a10", weight: 800 });
        wrap(g, info, x + w / 2, GY + 70, w, 17, "#22401a");
        wrap(g, "Tap a number to fill its finished line with grass. Drag to paint grass.", x + w / 2, btns[2].y + 110, w, 15, "rgba(34,64,26,.75)");
      } else {
        wrap(g, info, W / 2, 30, W - 40, 18, "#22401a");
      }
      for (const b of btns) { fillRR(g, b.x, b.y, b.w, b.h, 16, "rgba(31,58,16,.82)"); text(g, b.l, b.x + b.w / 2, b.y + b.h / 2, { size: wide ? 19 : 20, color: "#f4f9e8" }); }
    }
    function wrap(g, s, x, y, w, size, color) {
      g.font = `600 ${size}px system-ui, sans-serif`;
      const words = s.split(" "), lines = [];
      let line = "";
      for (const wd of words) { const tst = line ? line + " " + wd : wd; if (g.measureText(tst).width > w - 10 && line) { lines.push(line); line = wd; } else line = tst; }
      if (line) lines.push(line);
      lines.slice(0, 4).forEach((l, k) => text(g, l, x, y + k * (size + 7), { size, color, weight: 600 }));
    }
  },
};
