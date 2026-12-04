// Beacon Hall — place lamps so every floor square of the hall is lit, no lamp shines on another,
// and every numbered wall has exactly that many lamps beside it. Generated halls with one answer.
import { generate, check, hint, validPuzzle, FLOOR, WALL, SIZES } from "../logic/beacon.js";
import { text, rr, fillRR, circle, focusRing, particles, alpha, TAU } from "../lib/draw.js";

export default {
  size: (aspect) => (aspect >= 1.15 ? [1000, 680] : [640, Math.round(Math.min(1160, Math.max(880, 640 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    let p, lamps, dots, hints = 0, history = [];
    if (saved) {
      if (!validPuzzle(saved.p)) throw new Error("beacon: bad save");
      p = saved.p;
      const floor = (i) => Number.isInteger(i) && p.grid[i] === FLOOR;
      lamps = new Set((saved.lamps || []).filter(floor));
      dots = new Set((saved.dots || []).filter(floor));
      hints = Number(saved.hints) || 0;
      history = Array.isArray(saved.history) ? saved.history.filter((h) => Array.isArray(h) && h.length === 2).slice(-200) : [];
    } else {
      p = generate(ctx.rng, SIZES[ctx.diff] ?? 9);
      lamps = new Set(); dots = new Set();
    }
    const n = p.n, N = n * n;
    const fx = particles(ctx.lowFx ? 60 : 240);

    /* ---------------------------------------------------------- layout */
    const area = wide ? { x: 30, y: 30, s: Math.min(H - 60, W - 360) } : { x: 20, y: 96, s: Math.min(W - 40, H - 96 - 150) };
    const T = Math.floor(area.s / n);
    const GX = area.x + Math.floor((area.s - T * n) / 2), GY = area.y + Math.floor((area.s - T * n) / 2);
    const btns = (() => {
      const defs = [["hint", "Hint (H)"], ["undo", "Undo (U)"], ["mark", "Dot mode (M)"]];
      if (wide) { const x = GX + T * n + 40, w = W - x - 30; return defs.map(([k, l], i) => ({ k, l, x, y: GY + 150 + i * 78, w, h: 64 })); }
      const y = GY + T * n + 30, w = (W - 40 - 24) / 3;
      return defs.map(([k, l], i) => ({ k, l: l.replace(/ \(.\)$/, ""), x: 20 + i * (w + 12), y, w, h: 72 }));
    })();
    const btnAt = (x, y) => btns.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    const cellAt = (x, y) => { const c = Math.floor((x - GX) / T), r = Math.floor((y - GY) / T); return c < 0 || r < 0 || c >= n || r >= n ? -1 : r * n + c; };

    /* ------------------------------------------------------------ state */
    let cx = 0, cy = 0, cursorOn = !!ctx.tv, done = false, hintCell = -1, hintKind = "", hintT = 0, msg = "", dotMode = false, t = 0;
    let S = check(p, lamps);
    const R = (i) => ((i / n) | 0) + 1, C = (i) => (i % n) + 1;
    function describe(i) {
      const v = p.grid[i], where = `Row ${R(i)}, column ${C(i)}`;
      if (v !== FLOOR) {
        if (v === WALL) return `${where}, wall`;
        const w = S.walls.get(i);
        return `${where}, wall numbered ${v}, ${w.have} lamp${w.have === 1 ? "" : "s"} beside it`;
      }
      const what = lamps.has(i) ? (S.clash.has(i) ? "lamp, shining on another lamp" : "lamp") : dots.has(i) ? "marked no lamp" : S.lit[i] ? "lit" : "dark";
      return `${where}, ${what}`;
    }
    const remaining = () => { let d = 0; for (let i = 0; i < N; i++) if (p.grid[i] === FLOOR && !S.lit[i]) d++; return d; };
    function hud() { ctx.hud({ Lamps: lamps.size, Dark: remaining(), Hints: hints, Size: `${n}×${n}` }); }

    // state per square: 0 empty, 1 lamp, 2 dot
    const stateOf = (i) => (lamps.has(i) ? 1 : dots.has(i) ? 2 : 0);
    function setState(i, v, { record = true, say = true } = {}) {
      if (done || i < 0 || p.grid[i] !== FLOOR) { if (i >= 0 && !done) { ctx.sfx("error"); ctx.announce(describe(i)); } return false; }
      const old = stateOf(i);
      if (old === v) return false;
      lamps.delete(i); dots.delete(i);
      if (v === 1) lamps.add(i); else if (v === 2) dots.add(i);
      if (record) { history.push([i, old]); if (history.length > 200) history.shift(); }
      if (i === hintCell) hintCell = -1;
      S = check(p, lamps);
      ctx.sfx(v === 1 ? "place" : v === 2 ? "click" : "flip"); ctx.haptic("tap");
      if (say) {
        let extra = "";
        if (v === 1) extra = S.clash.has(i) ? ". It shines on another lamp" : `. ${remaining()} dark squares left`;
        ctx.announce(`${v === 1 ? "Lamp placed" : v === 2 ? "Marked no lamp" : "Cleared"} at row ${R(i)}, column ${C(i)}${extra}`);
      }
      msg = "";
      hud(); ctx.save(); ctx.dirty();
      if (S.solved) win();
      return true;
    }
    const cycle = (i) => setState(i, dotMode ? (stateOf(i) === 2 ? 0 : 2) : (stateOf(i) + 1) % 3);
    function undo() {
      if (done || !history.length) return;
      const [i, v] = history.pop();
      setState(i, v, { record: false, say: false });
      ctx.announce("Undone. " + describe(i));
    }
    function giveHint() {
      if (done) return;
      const h = hint(p, lamps);
      if (!h) return;
      hints++; hintCell = h.i; hintKind = h.kind; hintT = 0; msg = h.text;
      cx = h.i % n; cy = (h.i / n) | 0;
      ctx.sfx("select");
      ctx.announce(`Hint: row ${R(h.i)}, column ${C(h.i)}. ${h.text}`, { assertive: true });
      hud(); ctx.save(); ctx.dirty();
    }
    function win() {
      done = true; hintCell = -1;
      ctx.sfx("combo");
      if (!ctx.lowFx && !ctx.reducedMotion) for (const i of lamps) fx.burst(GX + (i % n + 0.5) * T, GY + (((i / n) | 0) + 0.5) * T, { n: 8, color: ["#ffe27a", "#ffffff", "#ffb347"], speed: 90, life: 0.8, size: 4 });
      if (n >= 9 && !hints) ctx.badge("nohint");
      if (n === 11) ctx.badge("big");
      if (n === 7 && ctx.time < 90) ctx.badge("fast");
      ctx.announce("Every square is lit. Hall solved!", { assertive: true });
      ctx.later(() => ctx.end({ won: true, title: "The hall is lit!", detail: `${n}×${n} hall · ${lamps.size} lamps${hints ? ` · ${hints} hint${hints > 1 ? "s" : ""}` : ""}` }), ctx.reducedMotion ? 500 : 1300);
    }
    function toggleDotMode() { dotMode = !dotMode; ctx.sfx("click"); ctx.announce(dotMode ? "Dot mode on: taps mark squares that can't hold a lamp" : "Dot mode off: taps place lamps"); ctx.dirty(); }

    hud();
    if (!saved) ctx.announce(`Beacon Hall, ${n} by ${n}. Light every floor square. Lamps shine along rows and columns until a wall.`);
    return {
      get animating() { return true; },
      update(dt) { fx.update(dt); hintT += dt; t += dt; },
      button(b, pl, repeat) {
        const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[b];
        if (d) {
          if (!cursorOn) { cursorOn = true; ctx.announce(describe(cy * n + cx)); return; }
          cx = Math.max(0, Math.min(n - 1, cx + d[0])); cy = Math.max(0, Math.min(n - 1, cy + d[1]));
          ctx.sfx("move"); ctx.announce(describe(cy * n + cx));
        } else if (b === "a" && !repeat) { cursorOn = true; const i = cy * n + cx; setState(i, lamps.has(i) ? 0 : 1); }
        else if (b === "b" && !repeat) { cursorOn = true; const i = cy * n + cx; setState(i, dots.has(i) ? 0 : 2); }
        else if (b === "c" && !repeat) giveHint();
      },
      key(e) {
        const k = e.key.toLowerCase(), i = cy * n + cx;
        if (e.ctrlKey || e.metaKey) { if (k === "z") { undo(); return true; } return false; }
        if (k === "." || k === "d") { cursorOn = true; setState(i, dots.has(i) ? 0 : 2); return true; }
        if (k === "0" || k === "backspace" || k === "delete") { cursorOn = true; setState(i, 0); return true; }
        if (k === "h") { giveHint(); return true; }
        if (k === "u") { undo(); return true; }
        if (k === "m") { toggleDotMode(); return true; }
        if (k === "i") { ctx.announce(`${lamps.size} lamps, ${remaining()} dark squares, ${S.clash.size} lamps shining on each other. ${describe(i)}`); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "down") return;
        const b = btnAt(x, y);
        if (b) { if (b.k === "hint") giveHint(); else if (b.k === "undo") undo(); else toggleDotMode(); return; }
        const i = cellAt(x, y);
        if (i < 0) return;
        cursorOn = false; cx = i % n; cy = (i / n) | 0;
        cycle(i);
      },
      serialize: () => ({ p, lamps: [...lamps], dots: [...dots], hints, history: history.slice(-100) }),
      get debug() { return { p, lamps: [...lamps], dots: [...dots], S: { solved: S.solved, dark: S.dark, clash: [...S.clash] }, done, cx, cy, cursorOn, history: history.length, hints, GX, GY, T, btns, dotMode }; },
      draw(g) { drawAll(g); },
    };

    /* ------------------------------------------------------------ draw */
    function drawLamp(g, x, y, bad) {
      const s = T * 0.3;
      if (!bad && !ctx.reducedMotion) { g.fillStyle = "rgba(255,226,122,.25)"; g.beginPath(); g.arc(x, y, s * (1.5 + 0.1 * Math.sin(t * 3)), 0, TAU); g.fill(); }
      circle(g, x, y - s * 0.15, s, bad ? ctx.pal.bad : "#ffd23f");
      g.strokeStyle = "#5a4300"; g.lineWidth = Math.max(2, T * 0.05);
      g.beginPath(); g.arc(x, y - s * 0.15, s, 0, TAU); g.stroke();
      g.fillStyle = "#5a4300"; g.fillRect(x - s * 0.45, y + s * 0.75, s * 0.9, s * 0.35);
      if (bad && ctx.pal.shapes) { // a cross so the clash shows without colour
        g.strokeStyle = "#000"; g.lineWidth = Math.max(2, T * 0.06);
        g.beginPath(); g.moveTo(x - s * 0.5, y - s * 0.65); g.lineTo(x + s * 0.5, y + s * 0.35); g.moveTo(x + s * 0.5, y - s * 0.65); g.lineTo(x - s * 0.5, y + s * 0.35); g.stroke();
      }
    }
    function drawAll(g) {
      const now = performance.now() / 1000;
      g.fillStyle = "#1b1d2b"; g.fillRect(0, 0, W, H);
      fillRR(g, GX - 8, GY - 8, T * n + 16, T * n + 16, 12, "#2b2e44");
      for (let i = 0; i < N; i++) {
        const x = GX + (i % n) * T, y = GY + ((i / n) | 0) * T, v = p.grid[i];
        if (v === FLOOR) {
          g.fillStyle = S.lit[i] ? "#f7e7a6" : "#5b6078";
          g.fillRect(x + 1, y + 1, T - 2, T - 2);
          if (S.lit[i] > 1 && !lamps.has(i)) { g.fillStyle = "rgba(255,210,63,.18)"; g.fillRect(x + 1, y + 1, T - 2, T - 2); }
        } else {
          g.fillStyle = "#0d0e16"; g.fillRect(x + 1, y + 1, T - 2, T - 2);
          if (v >= 0 && v <= 4) {
            const w = S.walls.get(i), ok = w.have === v, over = w.have > v;
            if (over) fillRR(g, x + 4, y + 4, T - 8, T - 8, 8, alpha(ctx.pal.bad, 0.85));
            text(g, String(v), x + T / 2, y + T / 2, { size: Math.max(14, T * 0.5), color: over ? "#fff" : ok ? "rgba(255,255,255,.35)" : "#ffffff", weight: 800 });
            if (ok) text(g, "✓", x + T * 0.8, y + T * 0.22, { size: T * 0.26, color: ctx.pal.good });
            if (over && ctx.pal.shapes) text(g, "!", x + T * 0.82, y + T * 0.22, { size: T * 0.3, color: "#000" });
          }
        }
      }
      for (let i = 0; i < N; i++) {
        const x = GX + (i % n + 0.5) * T, y = GY + (((i / n) | 0) + 0.5) * T;
        if (lamps.has(i)) drawLamp(g, x, y, S.clash.has(i));
        else if (dots.has(i)) circle(g, x, y, Math.max(3, T * 0.08), "#2b2e44");
      }
      if (hintCell >= 0) {
        const x = GX + (hintCell % n) * T, y = GY + ((hintCell / n) | 0) * T;
        g.strokeStyle = hintKind === "wrong" ? ctx.pal.bad : ctx.pal.info; g.lineWidth = 5;
        g.globalAlpha = ctx.reducedMotion ? 1 : 0.6 + 0.4 * Math.sin(hintT * 7);
        if (hintKind === "wrong" && ctx.pal.shapes) g.setLineDash([6, 4]);
        rr(g, x + 3, y + 3, T - 6, T - 6, 8).stroke(); g.globalAlpha = 1; g.setLineDash([]);
      }
      if (cursorOn && !done) focusRing(g, GX + cx * T + 3, GY + cy * T + 3, T - 6, T - 6, "#7ab8ff", now, 8);
      fx.draw(g);
      const info = done ? "The hall is lit!" : msg || (S.clash.size ? "Two lamps shine on each other (marked)." : `Light every square. ${remaining()} still dark.`);
      if (wide) {
        const x = GX + T * n + 40, w = W - x - 30;
        text(g, `Lamps ${lamps.size}`, x + w / 2, GY + 30, { size: 24, color: "#f7e7a6", weight: 800 });
        wrap(g, info, x + w / 2, GY + 70, w, 17, "#dfe3f5");
        wrap(g, "Tap a square: lamp, then dot (no lamp), then empty. Numbers count the lamps right beside a wall.", x + w / 2, btns[2].y + 110, w, 15, "rgba(223,227,245,.7)");
      } else wrap(g, info, W / 2, 30, W - 40, 18, "#dfe3f5");
      for (const b of btns) {
        const on = b.k === "mark" && dotMode;
        fillRR(g, b.x, b.y, b.w, b.h, 16, on ? "#f7e7a6" : "rgba(247,231,166,.14)");
        text(g, b.k === "mark" ? (wide ? `Dot mode: ${dotMode ? "on" : "off"} (M)` : `Dots ${dotMode ? "on" : "off"}`) : b.l, b.x + b.w / 2, b.y + b.h / 2, { size: wide ? 19 : 20, color: on ? "#1b1d2b" : "#f7e7a6" });
      }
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
