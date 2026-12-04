// Lumen — switch every lamp off. Each press flips a lamp and its four neighbours.
import { generate, press, solve, isDark } from "../logic/lumen.js";
import { text, rr, focusRing, particles, circle, TAU } from "../lib/draw.js";

const SIZES = [4, 5, 6];

export default {
  size: (aspect) => (aspect > 1.2 ? [820, 620] : [600, Math.round(Math.min(900, Math.max(700, 600 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const n = SIZES[ctx.diff] ?? 5;
    let st = saved || (() => { const g = generate(ctx.rng, n); return { board: g.board, start: g.board.slice(), par: g.par, presses: 0, hints: 0 }; })();
    const wide = ctx.W > ctx.H;
    const BS = Math.min(ctx.W - 60, ctx.H - 170, 560), BX = (ctx.W - BS) / 2, BY = wide ? 30 : (ctx.H - BS) / 2 - 20;
    const T = BS / n;
    const glow = st.board.map((v) => v); // animated brightness 0..1
    const ripple = [];
    const fx = particles(ctx.lowFx ? 40 : 200);
    let cx = Math.floor(n / 2), cy = Math.floor(n / 2), cursorOn = false, hintCell = -1, done = false, history = [];
    const btns = [["undo", "Undo"], ["hint", "Hint"], ["reset", "Restart level"]].map(([k, l], i, a) => {
      const w = 150, x = ctx.W / 2 - (a.length * (w + 12) - 12) / 2 + i * (w + 12);
      return { k, l, x, y: BY + BS + 28, w, h: 50 };
    });
    const hud = () => ctx.hud({ Presses: st.presses, Par: st.par, Lit: st.board.reduce((a, b) => a + b, 0) });

    function doPress(i, record = true) {
      if (done) return;
      press(st.board, n, i);
      if (record) { st.presses++; history.push(i); }
      ripple.push({ x: BX + (i % n + 0.5) * T, y: BY + (((i / n) | 0) + 0.5) * T, t: 0 });
      ctx.sfx(st.board[i] ? "flip" : "click", { pitch: 0.8 + (i % n) * 0.06 + ((i / n) | 0) * 0.03 });
      ctx.haptic("tap");
      if (i === hintCell) hintCell = -1;
      hud(); ctx.save();
      if (isDark(st.board)) {
        done = true;
        ctx.sfx("combo");
        const under = st.presses <= st.par;
        ctx.later(() => ctx.end({ won: true, score: st.presses, title: under ? "Perfect! Lights out" : "Lights out!", detail: `${st.presses} presses · par ${st.par}${st.hints ? ` · ${st.hints} hint${st.hints > 1 ? "s" : ""}` : ""}` }), 1200);
      }
    }
    function undo() { if (done || !history.length) return; const i = history.pop(); press(st.board, n, i); st.presses++; ctx.sfx("flip"); hud(); ctx.save(); }
    function hint() {
      if (done) return;
      const sol = solve(st.board, n);
      if (!sol) return;
      const cells = sol.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
      hintCell = cells.includes(cy * n + cx) ? cy * n + cx : cells[0];
      st.hints++; ctx.sfx("select");
      ctx.toast(`Hint: ${cells.length} press${cells.length === 1 ? "" : "es"} left at best`);
    }
    function reset() { if (done) return; st.board = st.start.slice(); history = []; st.presses = 0; ctx.sfx("whoosh"); hud(); ctx.save(); }
    const btnAt = (x, y) => btns.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);

    hud();
    return {
      get animating() { return true; },
      update(dt) {
        for (let i = 0; i < glow.length; i++) glow[i] += ((st.board[i] ? 1 : 0) - glow[i]) * Math.min(1, dt * 12);
        for (let k = ripple.length - 1; k >= 0; k--) { ripple[k].t += dt; if (ripple[k].t > 0.5) ripple.splice(k, 1); }
        fx.update(dt);
        if (done && Math.random() < 0.3 && !ctx.lowFx) fx.burst(BX + Math.random() * BS, BY + Math.random() * BS, { n: 6, color: ["#ffd84a", "#fff3b0"], speed: 80, life: 0.8 });
      },
      button(b, p, repeat) {
        const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[b];
        if (d) { cursorOn = true; cx = (cx + d[0] + n) % n; cy = (cy + d[1] + n) % n; ctx.sfx("move"); }
        else if (b === "a" && !repeat) { cursorOn = true; doPress(cy * n + cx); }
        else if (b === "b" && !repeat) undo();
        else if (b === "c" && !repeat) hint();
      },
      key(e) {
        const k = e.key.toLowerCase();
        if (k === "h") { hint(); return true; }
        if (k === "u" || (k === "z" && (e.ctrlKey || e.metaKey))) { undo(); return true; }
        if (k === "r" && !e.ctrlKey) { reset(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "down") return;
        const b = btnAt(x, y);
        if (b) { ({ undo, hint, reset })[b.k](); return; }
        const gx = Math.floor((x - BX) / T), gy = Math.floor((y - BY) / T);
        if (gx >= 0 && gy >= 0 && gx < n && gy < n) { cursorOn = false; cx = gx; cy = gy; doPress(gy * n + gx); }
      },
      serialize: () => st,
      draw(g) {
        const t = performance.now() / 1000;
        const bg = g.createRadialGradient(ctx.W / 2, ctx.H / 2, 50, ctx.W / 2, ctx.H / 2, ctx.W);
        bg.addColorStop(0, "#26220f"); bg.addColorStop(1, "#0c0b05");
        g.fillStyle = bg; g.fillRect(0, 0, ctx.W, ctx.H);
        g.fillStyle = "#18160b"; rr(g, BX - 12, BY - 12, BS + 24, BS + 24, 20).fill();
        for (let i = 0; i < n * n; i++) {
          const x = BX + (i % n + 0.5) * T, y = BY + (((i / n) | 0) + 0.5) * T, k = glow[i], r = T * 0.36;
          if (k > 0.02 && !ctx.lowFx) {
            const gr = g.createRadialGradient(x, y, r * 0.3, x, y, T * 0.75);
            gr.addColorStop(0, `rgba(255,214,74,${0.45 * k})`); gr.addColorStop(1, "rgba(255,214,74,0)");
            g.fillStyle = gr; g.fillRect(x - T, y - T, T * 2, T * 2);
          }
          circle(g, x, y + 3, r, "#0a0904");
          const body = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
          body.addColorStop(0, mix("#4a4428", "#fff6c8", k)); body.addColorStop(1, mix("#2b2716", "#f2b705", k));
          g.fillStyle = body; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
          g.fillStyle = `rgba(255,255,255,${0.12 + 0.25 * k})`; g.beginPath(); g.ellipse(x - r * 0.3, y - r * 0.4, r * 0.32, r * 0.18, -0.5, 0, TAU); g.fill();
          if (i === hintCell) { g.strokeStyle = `rgba(120,220,255,${0.6 + Math.sin(t * 8) * 0.4})`; g.lineWidth = 4; g.beginPath(); g.arc(x, y, r + 8, 0, TAU); g.stroke(); }
        }
        for (const rp of ripple) { g.strokeStyle = `rgba(255,240,180,${1 - rp.t * 2})`; g.lineWidth = 3; g.beginPath(); g.arc(rp.x, rp.y, T * (0.3 + rp.t * 1.6), 0, TAU); g.stroke(); }
        if (cursorOn && !done) focusRing(g, BX + cx * T + 4, BY + cy * T + 4, T - 8, T - 8, "#fff", t, T * 0.2);
        fx.draw(g);
        for (const b of btns) { g.fillStyle = "rgba(255,255,255,.1)"; rr(g, b.x, b.y, b.w, b.h, 25).fill(); text(g, b.l, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: 16, color: "#f6eccb" }); }
        text(g, `Turn every lamp off · par ${st.par}`, ctx.W / 2, BY + BS + 96, { size: 15, color: "rgba(246,236,203,.6)", weight: 600 });
      },
    };
  },
};
function mix(a, b, k) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
