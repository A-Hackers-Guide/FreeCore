// Word Hunt — find themed words hidden in a letter grid.
import { THEMES } from "../logic/words.js";
import { generate, DIRS_BY_LEVEL, lineCells, matchSelection } from "../logic/wordsearch.js";
import { rr, text, focusRing, gridCursor, particles, alpha } from "../lib/draw.js";

const HUES = [8, 32, 145, 200, 265, 320, 55, 175, 290, 100, 230, 350];

export default {
  size: (aspect) => (aspect > 1.05 ? [980, 660] : [660, Math.round(Math.min(1150, Math.max(920, 660 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    // Colour-blind palettes: found words cycle pal.series, a wrong drag flashes pal.bad.
    const std = ctx.pal.id === "standard";
    const wordCol = (hue, a) => std ? `hsla(${hue},85%,62%,${a})` : alpha(ctx.pal.series[HUES.indexOf(hue) % 8], a);
    const land = ctx.W > ctx.H;
    const lvl = ctx.diff;
    const size = [10, 12, 14][lvl], count = [8, 10, 12][lvl];
    const theme = THEMES[ctx.rng.int(THEMES.length)];
    const { grid, placed } = generate(ctx.rng, size, theme.words, DIRS_BY_LEVEL[lvl], count);
    const GX = 20, GY = 20, GS = 620, C = GS / size;
    const found = new Map(); // word -> hue
    let sel = null, start = null, cur = gridCursor(size, size), flash = null, hintCell = null, done = false;
    const fx = particles(ctx.lowFx ? 60 : 300);
    if (saved) for (const w of saved.found) found.set(w, HUES[found.size % HUES.length]);
    const listX = land ? 680 : 20, listY = land ? 20 : 660;
    const hud = () => ctx.hud({ Theme: theme.name, Found: `${found.size}/${placed.length}` });
    hud();

    const cellAt = (x, y) => { const cx = Math.floor((x - GX) / C), cy = Math.floor((y - GY) / C); return cx >= 0 && cy >= 0 && cx < size && cy < size ? [cx, cy] : null; };
    function snap(s, e) {
      const dx = e[0] - s[0], dy = e[1] - s[1];
      if (!dx && !dy) return [s];
      const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
      const ux = Math.round(Math.cos(a * Math.PI / 4)), uy = Math.round(Math.sin(a * Math.PI / 4));
      let n = Math.max(Math.abs(dx), Math.abs(dy));
      while (n > 0 && (s[0] + ux * n < 0 || s[0] + ux * n >= size || s[1] + uy * n < 0 || s[1] + uy * n >= size)) n--;
      return lineCells(s[0], s[1], s[0] + ux * n, s[1] + uy * n);
    }
    function submit(cells) {
      const p = matchSelection(placed, cells, new Set(found.keys()));
      if (p) {
        const hue = HUES[found.size % HUES.length];
        found.set(p.word, hue);
        ctx.sfx("match", { pitch: 0.9 + found.size * 0.04 }); ctx.haptic("success");
        const [a, b] = [cells[0], cells[cells.length - 1]];
        fx.burst(GX + ((a[0] + b[0]) / 2 + 0.5) * C, GY + ((a[1] + b[1]) / 2 + 0.5) * C, { n: ctx.lowFx ? 8 : 24, color: [`hsl(${hue},80%,60%)`, "#fff"], speed: 180, life: 0.7 });
        hud(); ctx.save();
        if (found.size === placed.length && !done) { done = true; ctx.later(() => ctx.end({ won: true, detail: `${theme.name}: all ${placed.length} words found` }), 900); }
      } else if (cells && cells.length > 1) { ctx.sfx("error"); flash = { cells, t: 0.35 }; }
    }
    function hint() {
      const left = placed.filter((p) => !found.has(p.word));
      if (!left.length) return;
      const p = left[ctx.rng.int(left.length)];
      hintCell = { x: p.x, y: p.y, t: 2.5 };
      ctx.time += 20;
      ctx.toast("Hint: a word starts here (+20 s)");
      ctx.sfx("power");
    }
    const capsule = (g, cells, color, w = C * 0.78) => {
      const [a, b] = [cells[0], cells[cells.length - 1]];
      g.strokeStyle = color; g.lineWidth = w; g.lineCap = "round";
      g.beginPath(); g.moveTo(GX + (a[0] + 0.5) * C, GY + (a[1] + 0.5) * C); g.lineTo(GX + (b[0] + 0.5) * C + 0.01, GY + (b[1] + 0.5) * C); g.stroke();
    };
    const wordCells = (p) => Array.from({ length: p.word.length }, (_, i) => [p.x + p.dx * i, p.y + p.dy * i]);

    return {
      get animating() { return fx.list.length > 0 || !!flash || !!hintCell; },
      update(dt) {
        fx.update(dt);
        if (flash) { flash.t -= dt; if (flash.t <= 0) flash = null; }
        if (hintCell) { hintCell.t -= dt; if (hintCell.t <= 0) hintCell = null; }
      },
      button(b, p, repeat) {
        if (["up", "down", "left", "right"].includes(b)) { cur.move(b); ctx.sfx("tick"); if (start) sel = snap(start, [cur.x, cur.y]); }
        else if (b === "a" && !repeat) {
          cur.visible = true;
          if (!start) { start = [cur.x, cur.y]; sel = [start]; ctx.sfx("select"); }
          else { submit(snap(start, [cur.x, cur.y])); start = null; sel = null; }
        } else if (b === "b" && !repeat) { start = null; sel = null; }
        else if (b === "c" && !repeat) hint();
      },
      key(e) { if (e.key === "h" || e.key === "H") { hint(); return true; } return false; },
      pointer(type, x, y) {
        const c = cellAt(x, y);
        if (type === "down" && c) { start = c; sel = [c]; cur.x = c[0]; cur.y = c[1]; cur.visible = false; ctx.sfx("select"); }
        else if (type === "move" && start && c && sel) { sel = snap(start, c); }
        else if (type === "up" && start && sel) {
          if (sel.length > 1) { submit(sel); start = null; sel = null; }
          // a single tap keeps the start so tap-tap selection works
        }
      },
      serialize: () => ({ found: [...found.keys()] }),
      draw(g) {
        const W = ctx.W, H = ctx.H, t = performance.now() / 1000;
        g.fillStyle = "#fff6e8"; g.fillRect(0, 0, W, H);
        g.fillStyle = "#fffdf8"; rr(g, GX - 8, GY - 8, GS + 16, GS + 16, 18).fill();
        g.strokeStyle = "#f0d9b5"; g.lineWidth = 2; rr(g, GX - 8, GY - 8, GS + 16, GS + 16, 18).stroke();
        for (const p of placed) if (found.has(p.word)) capsule(g, wordCells(p), wordCol(found.get(p.word), 0.45));
        if (flash) capsule(g, flash.cells, std ? `rgba(220,60,60,${flash.t * 1.2})` : alpha(ctx.pal.bad, Math.min(1, flash.t * 1.2)));
        if (sel) capsule(g, sel, "rgba(230,126,34,.55)");
        if (hintCell) { g.fillStyle = `rgba(255,200,0,${0.3 + 0.3 * Math.sin(t * 10)})`; g.beginPath(); g.arc(GX + (hintCell.x + 0.5) * C, GY + (hintCell.y + 0.5) * C, C * 0.48, 0, 7); g.fill(); }
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) text(g, grid[y][x], GX + (x + 0.5) * C, GY + (y + 0.5) * C + 1, { size: C * 0.52, color: "#4a3214", weight: 700 });
        if (cur.visible) focusRing(g, GX + cur.x * C + 2, GY + cur.y * C + 2, C - 4, C - 4, "#e67e22", t, C / 2);
        // word list
        text(g, theme.name, listX + 6, listY + 22, { size: 26, color: "#7a4a12", align: "left", weight: 800 });
        const cols = land ? 1 : 3, colW = land ? 280 : 210, rowH = land ? 44 : 36;
        placed.slice().sort((a, b) => a.word.localeCompare(b.word)).forEach((p, i) => {
          const x = listX + 6 + (i % cols) * colW, y = listY + 66 + Math.floor(i / cols) * rowH;
          const f = found.has(p.word);
          if (f) { g.fillStyle = wordCol(found.get(p.word), 0.35); rr(g, x - 6, y - rowH / 2 + 4, Math.min(colW - 16, p.word.length * (land ? 17 : 14) + 16), rowH - 8, 12).fill(); }
          text(g, p.word, x + 2, y, { size: land ? 22 : 19, color: f ? "#9a8a70" : "#4a3214", align: "left", weight: f ? 500 : 700 });
          if (f) { g.strokeStyle = "#9a8a70"; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + p.word.length * (land ? 15 : 12.5) + 4, y); g.stroke(); }
        });
        const dirsTxt = ["Across, down & diagonal", "Words can also run upward", "All 8 directions, even backwards"][lvl];
        text(g, dirsTxt, listX + 6, land ? H - 30 : H - 18, { size: 15, color: "#a07a4a", align: "left", weight: 600 });
        fx.draw(g);
      },
    };
  },
};
