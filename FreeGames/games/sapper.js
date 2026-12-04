// Sapper — clear the meadow without stepping on a mine.
import { makeField, makeSafe, reveal, chord, isWon, neighbours } from "../logic/mines.js";
import { rr, text, focusRing, particles, shaker, circle, TAU, shade } from "../lib/draw.js";
import { fmtTime } from "../lib/runner.js";

import { V } from "../lib/safe.js";
const NUM = ["", "#2f6fed", "#2e9e4f", "#e5484d", "#6c3fc4", "#b35a00", "#00898a", "#333", "#888"];
// [cols, rows, mines]; Large flips to portrait on tall screens.
const LEVELS = [[9, 9, 10], [16, 16, 40], [24, 16, 80]];

export default {
  size: (aspect) => (aspect > 1.15 ? [920, 640] : aspect < 0.8 ? [600, Math.round(Math.min(1100, Math.max(760, 600 / aspect)))] : [700, 720]),
  touch: "none",
  // A restored save is checked before create() (lib/safe.js): sizes drive every loop here.
  validate: (s) => V.int(s.w, 5, 40) && V.int(s.h, 5, 40) && V.int(s.n, 1, s.w * s.h - 1) && V.ints(s.mine, s.w * s.h, 0, 1) && V.ints(s.near, s.w * s.h, 0, 8) && V.ints(s.state, s.w * s.h, 0, 255) && (s.start == null || V.int(s.start, 0, s.w * s.h - 1)),
  create(ctx, saved) {
    // Colour-blind palettes: number colours from the safe series (darkened to read on the sand),
    // plain black digits in high contrast; flags / the mine hit use pal.bad.
    const pal = ctx.pal, std = pal.id === "standard";
    const NUMS = std ? NUM : pal.id === "contrast" ? NUM.map((c, i) => (i ? "#111" : "")) : ["", ...[4, 2, 5, 6, 0, 1].map((k) => shade(pal.series[k], -0.25)), "#333", "#666"];
    const RED = std ? "#e5484d" : pal.bad;
    let [w, h, n] = LEVELS[ctx.diff] ?? LEVELS[1];
    if (ctx.W < ctx.H && w > h) [w, h] = [h, w];
    let f, state, started, flagMode = false;
    if (saved) {
      ({ w, h, n } = saved);
      f = { w, h, n, mine: Uint8Array.from(saved.mine), near: Uint8Array.from(saved.near), start: saved.start };
      state = Uint8Array.from(saved.state); started = saved.started;
    } else {
      f = makeField(w, h, n, ctx.rng);
      state = new Uint8Array(w * h); started = false;
    }
    const TOP = 64, M = 14;
    const S = Math.floor(Math.min((ctx.W - 2 * M) / w, (ctx.H - TOP - 2 * M) / h));
    const GX = Math.round((ctx.W - S * w) / 2), GY = Math.round(TOP + (ctx.H - TOP - S * h) / 2);
    const flagBtn = { x: ctx.W / 2 - 110, y: 10, w: 220, h: 44 };
    const fx = particles(ctx.lowFx ? 60 : 300), shake = shaker();
    let cx = f.start % w, cy = Math.floor(f.start / w), cursorOn = false, over = null, boomAt = -1, lastSec = -1, press = null;

    const flags = () => state.reduce((a, v) => a + (v === 2), 0);
    const hud = () => ctx.hud({ Mines: n - flags(), Time: fmtTime(ctx.time) });

    function act(i, flag) {
      if (over) return;
      if (flag) {
        if (state[i] === 1) return;
        state[i] = state[i] === 2 ? 0 : 2;
        ctx.sfx(state[i] === 2 ? "place" : "flip"); ctx.haptic("select");
      } else {
        let r;
        if (state[i] === 2) return;
        if (state[i] === 1) r = chord(f, state, i);
        else {
          if (!started) { makeSafe(f, i); started = true; }
          r = reveal(f, state, i);
        }
        if (!r.opened.length) return;
        if (r.boom >= 0) return lose(r.boom);
        ctx.sfx(r.opened.length > 5 ? "whoosh" : "click", { pitch: 1 + Math.min(0.5, r.opened.length / 40) });
        if (r.opened.length > 5 && !ctx.lowFx) for (const j of r.opened.slice(0, 40)) fx.burst(GX + (j % w + 0.5) * S, GY + (((j / w) | 0) + 0.5) * S, { n: 2, color: ["#9ccc65", "#c5e1a5"], speed: 60, life: 0.4 });
        if (isWon(f, state)) return win();
      }
      ctx.save(); hud(); ctx.dirty();
    }
    function lose(i) {
      over = "lost"; boomAt = i;
      for (let j = 0; j < w * h; j++) if (f.mine[j]) state[j] = state[j] === 2 ? 2 : 1;
      shake.add(16); ctx.sfx("explode"); ctx.haptic("error");
      fx.burst(GX + (i % w + 0.5) * S, GY + (((i / w) | 0) + 0.5) * S, { n: ctx.lowFx ? 20 : 70, color: ["#ffb347", "#ff5a4f", "#ffd23f", "#555"], speed: 260, life: 0.9 });
      ctx.later(() => ctx.end({ won: false, title: "Boom!", detail: `${countOpen()} of ${w * h - n} safe squares cleared` }), 1500);
    }
    function win() {
      over = "won";
      for (let j = 0; j < w * h; j++) if (f.mine[j]) state[j] = 2;
      hud(); ctx.sfx("combo");
      ctx.later(() => ctx.end({ won: true, title: "Meadow cleared!", detail: `${w}×${h} · ${n} mines` }), 1100);
    }
    const countOpen = () => { let c = 0; for (let j = 0; j < w * h; j++) if (state[j] === 1 && !f.mine[j]) c++; return c; };
    const cellAt = (x, y) => { const gx = Math.floor((x - GX) / S), gy = Math.floor((y - GY) / S); return gx >= 0 && gy >= 0 && gx < w && gy < h ? gy * w + gx : -1; };

    hud();
    return {
      get animating() { return fx.list.length > 0 || !!over; },
      update(dt) {
        fx.update(dt); shake.update(dt);
        const s = Math.floor(ctx.time);
        if (s !== lastSec && started && !over) { lastSec = s; hud(); }
      },
      button(b, p, repeat) {
        const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[b];
        if (d) { cursorOn = true; cx = (cx + d[0] + w) % w; cy = (cy + d[1] + h) % h; ctx.sfx("move"); }
        else if (b === "a" && !repeat) { cursorOn = true; act(cy * w + cx, flagMode); }
        else if (b === "b" && !repeat) { cursorOn = true; act(cy * w + cx, !flagMode); }
        else if (b === "c" && !repeat) { flagMode = !flagMode; ctx.sfx("select"); }
        ctx.dirty();
      },
      key(e) {
        if ((e.key === "f" || e.key === "F") && !e.ctrlKey) { cursorOn = true; act(cy * w + cx, true); return true; }
        return false;
      },
      pointer(type, x, y, e) {
        if (type === "down") {
          if (x >= flagBtn.x && x <= flagBtn.x + flagBtn.w && y >= flagBtn.y && y <= flagBtn.y + flagBtn.h) { flagMode = !flagMode; ctx.sfx("select"); return; }
          const i = cellAt(x, y);
          if (i < 0) return;
          cursorOn = false; cx = i % w; cy = (i / w) | 0;
          if (e && (e.button === 2 || e.ctrlKey)) { act(i, true); return; }
          press = { i, long: false, t: setTimeout(() => { if (press && press.i === i) { press.long = true; act(i, !flagMode); ctx.haptic("warn"); } }, 420) };
        } else if (type === "move" && press) {
          if (cellAt(x, y) !== press.i) { clearTimeout(press.t); press = null; }
        } else if (type === "up" && press) {
          clearTimeout(press.t);
          if (!press.long) act(press.i, flagMode);
          press = null;
        }
      },
      serialize: () => ({ w, h, n, mine: [...f.mine], near: [...f.near], start: f.start, state: [...state], started }),
      draw(g) {
        const t = performance.now() / 1000;
        g.fillStyle = "#2c3a22"; g.fillRect(0, 0, ctx.W, ctx.H);
        // flag-mode toggle
        g.fillStyle = flagMode ? RED : "rgba(255,255,255,.12)"; rr(g, flagBtn.x, flagBtn.y, flagBtn.w, flagBtn.h, 22).fill();
        drawFlag(g, flagBtn.x + 30, flagBtn.y + 22, 14, RED);
        text(g, flagMode ? "Flag mode: ON" : "Flag mode: off", flagBtn.x + flagBtn.w / 2 + 14, flagBtn.y + 23, { size: 17, color: "#fff" });
        g.save(); shake.apply(g);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = y * w + x, px = GX + x * S, py = GY + y * S, s = state[i];
          if (s === 1) {
            g.fillStyle = (x + y) % 2 ? "#e9dcc0" : "#e2d3b3"; g.fillRect(px, py, S, S);
            if (f.mine[i]) {
              if (i === boomAt) { g.fillStyle = RED; g.fillRect(px, py, S, S); }
              drawMine(g, px + S / 2, py + S / 2, S * 0.3);
            } else if (f.near[i]) text(g, String(f.near[i]), px + S / 2, py + S / 2 + 1, { size: S * 0.58, weight: 800, color: NUMS[f.near[i]] });
          } else {
            g.fillStyle = (x + y) % 2 ? "#a5d36f" : "#9ccc65"; g.fillRect(px, py, S, S);
            g.fillStyle = "rgba(255,255,255,.14)"; g.fillRect(px, py, S, S * 0.12);
            if (s === 2) { drawFlag(g, px + S / 2, py + S / 2, S * 0.32, RED); if (over === "lost" && !f.mine[i]) { g.strokeStyle = "#000"; g.lineWidth = 2; g.beginPath(); g.moveTo(px + 4, py + 4); g.lineTo(px + S - 4, py + S - 4); g.stroke(); } }
            if (!started && i === f.start && !ctx.lowFx) { g.strokeStyle = `rgba(255,255,255,${0.4 + Math.sin(t * 4) * 0.3})`; g.lineWidth = 3; g.strokeRect(px + 3, py + 3, S - 6, S - 6); }
          }
        }
        if (cursorOn && !over) focusRing(g, GX + cx * S, GY + cy * S, S, S, "#fff", t, 4);
        fx.draw(g);
        g.restore();
        if (!started) text(g, "Start on the glowing square, or anywhere: your first step is always safe", ctx.W / 2, ctx.H - 10, { size: 13, color: "rgba(255,255,255,.7)", weight: 600, base: "bottom" });
      },
    };
  },
};
function drawMine(g, x, y, r) {
  g.strokeStyle = "#222"; g.lineWidth = r * 0.28;
  for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 4; g.beginPath(); g.moveTo(x - Math.cos(a) * r * 1.35, y - Math.sin(a) * r * 1.35); g.lineTo(x + Math.cos(a) * r * 1.35, y + Math.sin(a) * r * 1.35); g.stroke(); }
  circle(g, x, y, r, "#222");
  circle(g, x - r * 0.3, y - r * 0.3, r * 0.25, "#aaa");
}
function drawFlag(g, x, y, r, col = "#e5484d") {
  g.strokeStyle = "#3a2a1a"; g.lineWidth = Math.max(1.5, r * 0.18);
  g.beginPath(); g.moveTo(x - r * 0.4, y + r); g.lineTo(x - r * 0.4, y - r); g.stroke();
  g.fillStyle = col; g.beginPath(); g.moveTo(x - r * 0.4, y - r); g.lineTo(x + r * 0.9, y - r * 0.45); g.lineTo(x - r * 0.4, y + r * 0.1); g.closePath(); g.fill();
}
