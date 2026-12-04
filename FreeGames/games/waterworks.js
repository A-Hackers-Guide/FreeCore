// Waterworks — rotate copper pipe tiles until water from the tank reaches every
// tile with no leaking ends. Puzzles are random spanning trees, so all are solvable.
import { newPuzzle, flow, isSolved, rot, hintCell, turnsTo, bits, DIRS } from "../logic/waterworks.js";
import { text, rr, focusRing, particles, circle, clamp, alpha, TAU } from "../lib/draw.js";

import { V } from "../lib/safe.js";
const SIZES = [5, 7, 9, 11];
const fmt = (s) => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

export default {
  size: (aspect) => (aspect > 1.15 ? [Math.round(Math.min(1500, Math.max(1000, 720 * aspect))), 720] : [600, Math.round(Math.min(1100, Math.max(760, 600 / aspect)))]),
  touch: "none",
  // A restored save is checked before create() (lib/safe.js): the grid size drives every loop.
  validate(s) {
    if (!V.int(s.n, 3, 12)) return false;
    const N = s.n * s.n;
    return V.int(s.src, 0, N - 1) && V.ints(s.sol, N, 0, 15) && V.ints(s.cur, N, 0, 15) && (s.start == null || V.ints(s.start, N, 0, 15))
      && V.arr(s.hist ?? [], 0, 1e5) && V.int(s.moves ?? 0, 0, 1e7) && V.int(s.hints ?? 0, 0, 1e6);
  },
  create(ctx, saved) {
    const st = saved && saved.cur ? saved : (() => {
      const n = SIZES[ctx.diff] ?? 7, wrap = ctx.opt("wrap") === "on";
      const p = newPuzzle(ctx.rng, n, wrap);
      return { ...p, start: p.cur.slice(), moves: 0, hints: 0, hist: [] };
    })();
    const n = st.n, wrap = !!st.wrap, NN = n * n;
    const W = ctx.W, H = ctx.H, wide = W > H;
    const water = ctx.pal.info, leakC = ctx.pal.bad;

    /* ---------------------------------------------------------- layout */
    let BS, BX, BY, btns;
    const defs = [["undo", "Undo"], ["hint", "Hint"], ["reset", "Reset"]];
    if (wide) {
      const PW = 290;
      BS = Math.min(H - 70, W - PW - 120);
      BX = Math.round((W - (BS + 50 + PW)) / 2); BY = Math.round((H - BS) / 2);
      const px = BX + BS + 50, bh = 72, gap = 16, top = H / 2 - (defs.length * (bh + gap) - gap) / 2 + 20;
      btns = defs.map(([k, l], i) => ({ k, l, x: px, y: top + i * (bh + gap), w: PW, h: bh }));
    } else {
      BS = Math.min(W - 36, H - 290);
      BX = Math.round((W - BS) / 2); BY = Math.max(76, Math.round((H - BS - 200) / 2) + 40);
      const gap = 14, bw = (W - 36 - gap * 2) / 3;
      btns = defs.map(([k, l], i) => ({ k, l, x: 18 + i * (bw + gap), y: BY + BS + 28, w: bw, h: 76 }));
    }
    const T = BS / n;

    /* ----------------------------------------------------------- state */
    let f = flow(st.cur, n, st.src, wrap);
    const wetv = f.wet.map((w, i) => (w && i === st.src ? 1 : 0));
    const ra = new Array(NN).fill(0); // rotation animation (radians still to turn)
    const fx = particles(ctx.lowFx ? 40 : 220);
    let cx = st.src % n, cy = (st.src / n) | 0, bi = -1, cursorOn = false;
    let done = false, ended = false, hintI = -1, hintT = 0, glow = 0, lastSec = -1, down = null;

    const hud = () => ctx.hud({ Time: fmt(ctx.time), Turns: st.moves, Flow: Math.round((f.count / NN) * 100) + "%" });
    function refresh() {
      const before = f.count;
      f = flow(st.cur, n, st.src, wrap);
      if (f.count > before && !done) ctx.sfx("place", { pitch: 0.8 + Math.min(1, f.count / NN) * 0.6 });
      hud();
      if (!done && isSolved(st.cur, n, st.src, wrap)) win();
    }
    function turn(i, k, record = true) {
      if (done || i < 0) return;
      st.cur[i] = rot(st.cur[i], k);
      ra[i] -= (k > 2 ? k - 4 : k) * (Math.PI / 2);
      if (record) { st.hist.push([i, rot(st.cur[i], -k)]); if (st.hist.length > 300) st.hist.shift(); st.moves++; }
      if (i === hintI) hintI = -1;
      ctx.sfx("click", { pitch: 0.75 + ((i * 7) % 11) * 0.04 });
      ctx.haptic("tap");
      refresh(); ctx.save();
    }
    function undo() {
      if (done || !st.hist.length) return;
      const [i, m] = st.hist.pop();
      const k = turnsTo(st.cur[i], m);
      st.cur[i] = m; ra[i] -= (k > 2 ? k - 4 : k) * (Math.PI / 2);
      st.moves = Math.max(0, st.moves - 1);
      ctx.sfx("whoosh"); refresh(); ctx.save();
    }
    function hint() {
      if (done) return;
      const i = hintCell(st.cur, st.sol, bi < 0 ? cy * n + cx : -1);
      if (i < 0) return;
      st.hints++;
      ctx.resetClock(ctx.time + 15);
      hintI = i; hintT = 1.6;
      cx = i % n; cy = (i / n) | 0;
      ctx.toast("Hint: tile turned for you (+15 s)");
      ctx.sfx("select");
      turn(i, turnsTo(st.cur[i], st.sol[i]));
    }
    function reset() {
      if (done) return;
      st.cur.forEach((m, i) => { if (m !== st.start[i]) ra[i] -= Math.PI / 2; });
      st.cur = st.start.slice(); st.hist = []; st.moves = 0;
      ctx.sfx("whoosh"); refresh(); ctx.save();
    }
    function win() {
      done = true;
      ctx.sfx("combo");
      ctx.badge("plumber");
      if (n >= 11) ctx.badge("expert");
      if (n >= 9 && !st.hints) ctx.badge("nohint");
      if (wrap) ctx.badge("wrap");
    }
    function finish() {
      if (ended) return; ended = true;
      const detail = `${n}×${n}${wrap ? " wrap-around" : ""} · ${st.moves} turn${st.moves === 1 ? "" : "s"}${st.hints ? ` · ${st.hints} hint${st.hints > 1 ? "s" : ""}` : " · no hints"}`;
      ctx.later(() => ctx.end({ won: true, title: st.hints ? "Water flows!" : "Master plumber!", detail }), 900);
    }
    const act = { undo, hint, reset };
    const btnAt = (x, y) => btns.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    const cellAt = (x, y) => { const gx = Math.floor((x - BX) / T), gy = Math.floor((y - BY) / T); return gx >= 0 && gy >= 0 && gx < n && gy < n ? gy * n + gx : -1; };

    /* ----------------------------------------------------------- drawing */
    function pipePath(g, m, r) { g.beginPath(); for (let d = 0; d < 4; d++) if (m & DIRS[d][2]) { g.moveTo(0, 0); g.lineTo(DIRS[d][0] * r, DIRS[d][1] * r); } }
    function drawTile(g, i, t) {
      const m = st.cur[i], x = BX + (i % n) * T, y = BY + ((i / n) | 0) * T, k = wetv[i], h = T / 2;
      g.save();
      g.translate(x + h, y + h);
      // tile base
      g.fillStyle = k > 0.05 ? `rgb(${30 - 6 * k | 0},${38 + 10 * k | 0},${46 + 22 * k | 0})` : "#262c33";
      rr(g, -h + 2, -h + 2, T - 4, T - 4, T * 0.12).fill();
      g.fillStyle = "rgba(255,255,255,.05)"; rr(g, -h + 2, -h + 2, T - 4, T * 0.18, T * 0.12).fill();
      g.beginPath(); g.rect(-h, -h, T, T); g.clip();
      if (ra[i]) g.rotate(ra[i]);
      g.lineCap = "butt"; g.lineJoin = "round";
      pipePath(g, m, h);
      g.strokeStyle = "rgba(10,5,2,.55)"; g.lineWidth = T * 0.36; g.save(); g.translate(T * 0.03, T * 0.04); g.stroke(); g.restore();
      g.strokeStyle = done ? mixC("#b8622f", "#ffcf7a", glow) : "#b8622f"; g.lineWidth = T * 0.3; g.stroke();
      g.strokeStyle = "rgba(255,196,140,.55)"; g.lineWidth = T * 0.06; g.save(); g.translate(-T * 0.055, -T * 0.055); g.stroke(); g.restore();
      // flanges
      g.fillStyle = "#7c3d1c";
      for (let d = 0; d < 4; d++) if (m & DIRS[d][2]) {
        const dx = DIRS[d][0], dy = DIRS[d][1], fw = T * 0.4, ft = T * 0.07, fp = h - T * 0.1;
        if (dx) g.fillRect(dx * fp - ft / 2, -fw / 2, ft, fw); else g.fillRect(-fw / 2, dy * fp - ft / 2, fw, ft);
      }
      // water
      if (k > 0.01) {
        pipePath(g, m, h);
        g.strokeStyle = alpha(water, 0.95 * k); g.lineWidth = T * 0.15; g.stroke();
        if (!ctx.lowFx) { g.setLineDash([T * 0.12, T * 0.16]); g.lineDashOffset = -t * T * 0.9; g.strokeStyle = `rgba(230,245,255,${0.45 * k})`; g.lineWidth = T * 0.05; g.stroke(); g.setLineDash([]); }
      }
      // joint
      circle(g, 0, 0, T * 0.19, done ? mixC("#a85a2b", "#ffcf7a", glow) : "#a85a2b");
      circle(g, -T * 0.04, -T * 0.05, T * 0.08, "rgba(255,210,170,.35)");
      if (bits(m) === 1 && i !== st.src) {
        // a basin at the end of the line that fills with water
        circle(g, 0, 0, T * 0.27, "#8e4a22");
        circle(g, 0, 0, T * 0.2, "#151a1f");
        if (k > 0.01) {
          if (!ctx.lowFx) { const gr = g.createRadialGradient(0, 0, 1, 0, 0, T * 0.45); gr.addColorStop(0, alpha(water, 0.5 * k)); gr.addColorStop(1, alpha(water, 0)); g.fillStyle = gr; g.fillRect(-h, -h, T, T); }
          circle(g, 0, 0, T * 0.18 * k, alpha(water, 0.95));
          circle(g, -T * 0.05, -T * 0.05, T * 0.05 * k, "rgba(255,255,255,.7)");
        }
      } else if (k > 0.01) circle(g, 0, 0, T * 0.1, alpha(water, k));
      g.restore();
    }
    function drawSource(g, t) {
      const x = BX + (st.src % n + 0.5) * T, y = BY + (((st.src / n) | 0) + 0.5) * T, r = T * 0.36;
      circle(g, x + 2, y + 3, r + 3, "rgba(0,0,0,.4)");
      const gr = g.createRadialGradient(x - r * 0.4, y - r * 0.4, 2, x, y, r + 4);
      gr.addColorStop(0, "#ffe08a"); gr.addColorStop(1, "#9c7420");
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r + 3, 0, TAU); g.fill();
      circle(g, x, y, r * 0.78, "#14324f");
      g.save(); g.beginPath(); g.arc(x, y, r * 0.78, 0, TAU); g.clip();
      g.fillStyle = water; g.beginPath(); g.moveTo(x - r, y + r);
      for (let s = 0; s <= 12; s++) { const px = x - r + (s / 12) * 2 * r; g.lineTo(px, y - r * 0.15 + Math.sin(t * 3 + s * 0.9) * r * 0.08); }
      g.lineTo(x + r, y + r); g.closePath(); g.fill(); g.restore();
      // drop icon
      g.fillStyle = "#fff"; g.beginPath(); g.moveTo(x, y - r * 0.5); g.quadraticCurveTo(x + r * 0.32, y - r * 0.05, x, y + r * 0.22); g.quadraticCurveTo(x - r * 0.32, y - r * 0.05, x, y - r * 0.5); g.fill();
      for (let a = 0; a < 4; a++) circle(g, x + Math.cos(a * TAU / 4 + 0.78) * (r + 0.5), y + Math.sin(a * TAU / 4 + 0.78) * (r + 0.5), T * 0.03, "#5e440f");
    }
    function drawBackground(g) {
      g.fillStyle = "#2a1712"; g.fillRect(0, 0, W, H);
      const bh = 34, bw = 78;
      g.fillStyle = "#4a2419";
      for (let r = 0; r * bh < H; r++) for (let c = -1; c * bw < W; c++) {
        const x = c * bw + (r % 2 ? bw / 2 : 0), shade = ((r * 7 + c * 13) % 5) * 4;
        g.fillStyle = `rgb(${70 + shade},${34 + shade / 2},${24 + shade / 3})`;
        g.fillRect(x + 2, r * bh + 2, bw - 4, bh - 4);
      }
      const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
      vg.addColorStop(0, "rgba(10,6,4,.35)"); vg.addColorStop(1, "rgba(8,4,2,.85)");
      g.fillStyle = vg; g.fillRect(0, 0, W, H);
    }
    let bgCache = null;
    function background(g) {
      if (!bgCache && typeof document !== "undefined") {
        bgCache = document.createElement("canvas");
        const s = Math.min(2, (ctx.canvas.width / W) || 1);
        bgCache.width = Math.round(W * s); bgCache.height = Math.round(H * s);
        const bg = bgCache.getContext("2d"); bg.scale(s, s); drawBackground(bg);
      }
      if (bgCache) g.drawImage(bgCache, 0, 0, W, H); else drawBackground(g);
    }

    hud();
    return {
      get animating() { return true; },
      update(dt) {
        const sec = Math.floor(ctx.time);
        if (sec !== lastSec) { lastSec = sec; if (!done) hud(); }
        for (let i = 0; i < NN; i++) {
          const feed = f.wet[i] && (i === st.src || wetv[f.parent[i]] > 0.65);
          wetv[i] = feed ? Math.min(1, wetv[i] + dt * 10) : Math.max(0, wetv[i] - dt * 5);
          if (ra[i]) { const s = Math.sign(ra[i]), v = Math.min(Math.abs(ra[i]), dt * 16); ra[i] -= s * v; if (Math.abs(ra[i]) < 1e-3) ra[i] = 0; }
        }
        if (hintT > 0) hintT -= dt;
        if (!ctx.lowFx && !done) for (const [i, d] of f.leaks) if (wetv[i] > 0.6 && Math.random() < dt * 3) {
          const ex = BX + (i % n + 0.5 + DIRS[d][0] * 0.46) * T, ey = BY + (((i / n) | 0) + 0.5 + DIRS[d][1] * 0.46) * T;
          fx.burst(ex, ey, { n: 2, color: [water, "#cfe8ff"], speed: 40, life: 0.7, size: 4, gravity: 260, angle: Math.atan2(DIRS[d][1], DIRS[d][0]), spread: 1.2 });
        }
        if (done) {
          glow = Math.min(1, glow + dt * 1.5);
          if (!ctx.lowFx && Math.random() < 0.35) fx.burst(BX + Math.random() * BS, BY + Math.random() * BS, { n: 3, color: [water, "#ffffff", "#ffd27a"], speed: 70, life: 0.8, size: 4 });
          if (!ended && wetv.every((v) => v > 0.97)) finish();
        }
        fx.update(dt);
      },
      button(b, p, repeat) {
        const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[b];
        cursorOn = true;
        if (d) {
          if (bi >= 0) {
            if (wide) { if (d[0] < 0) bi = -1; else bi = clamp(bi + d[1], 0, btns.length - 1); }
            else { if (d[1] < 0) bi = -1; else bi = clamp(bi + d[0], 0, btns.length - 1); }
          } else if (wide && d[0] > 0 && cx === n - 1) bi = clamp(Math.round((cy / Math.max(1, n - 1)) * (btns.length - 1)), 0, btns.length - 1);
          else if (!wide && d[1] > 0 && cy === n - 1) bi = clamp(Math.round((cx / Math.max(1, n - 1)) * (btns.length - 1)), 0, btns.length - 1);
          else if (wrap) { cx = (cx + d[0] + n) % n; cy = (cy + d[1] + n) % n; }
          else { cx = clamp(cx + d[0], 0, n - 1); cy = clamp(cy + d[1], 0, n - 1); }
          ctx.sfx("move");
          return;
        }
        if (repeat) return;
        if (b === "a") { if (bi >= 0) act[btns[bi].k](); else turn(cy * n + cx, 1); }
        else if (b === "b") { if (bi >= 0) bi = -1; else turn(cy * n + cx, 3); }
        else if (b === "c") hint();
      },
      key(e) {
        const k = e.key.toLowerCase();
        if (k === "h") { hint(); return true; }
        if (k === "u" || (k === "z" && (e.ctrlKey || e.metaKey))) { undo(); return true; }
        if (k === "r" && !e.ctrlKey && !e.metaKey) { reset(); return true; }
        if (k === "q") { cursorOn = true; if (bi < 0) turn(cy * n + cx, 3); return true; }
        return false;
      },
      pointer(type, x, y, e) {
        if (type === "down") {
          const b = btnAt(x, y);
          if (b) { cursorOn = false; bi = -1; act[b.k](); down = null; return; }
          const i = cellAt(x, y);
          if (i < 0) { down = null; return; }
          cursorOn = false; bi = -1; cx = i % n; cy = (i / n) | 0;
          if (e && e.button === 2) { turn(i, 3); down = null; return; }
          down = { i, t: performance.now() };
        } else if (type === "up" && down) {
          const i = cellAt(x, y);
          if (i === down.i) turn(i, performance.now() - down.t > 450 ? 3 : 1);
          down = null;
        }
      },
      serialize: () => st,
      _solve() { for (let i = 0; i < NN; i++) if (st.cur[i] !== st.sol[i]) turn(i, turnsTo(st.cur[i], st.sol[i]), true); return isSolved(st.cur, n, st.src, wrap); },
      draw(g) {
        const t = performance.now() / 1000;
        background(g);
        // iron board plate
        g.fillStyle = "rgba(0,0,0,.45)"; rr(g, BX - 14, BY - 10, BS + 28, BS + 30, 18).fill();
        const pl = g.createLinearGradient(0, BY - 16, 0, BY + BS + 16);
        pl.addColorStop(0, "#3d4650"); pl.addColorStop(1, "#1d2329");
        g.fillStyle = pl; rr(g, BX - 16, BY - 16, BS + 32, BS + 32, 18).fill();
        for (const [px, py] of [[BX - 7, BY - 7], [BX + BS + 7, BY - 7], [BX - 7, BY + BS + 7], [BX + BS + 7, BY + BS + 7]]) { circle(g, px, py, 4.5, "#11161a"); circle(g, px - 1, py - 1, 3, "#8994a0"); }
        if (wrap) {
          g.save(); g.setLineDash([10, 8]); g.strokeStyle = "rgba(120,200,255,.55)"; g.lineWidth = 3;
          rr(g, BX - 9, BY - 9, BS + 18, BS + 18, 12).stroke(); g.restore();
        }
        for (let i = 0; i < NN; i++) drawTile(g, i, t);
        drawSource(g, t);
        // leaks (only where water actually spills)
        if (!done) for (const [i, d] of f.leaks) if (wetv[i] > 0.5) {
          const ex = BX + (i % n + 0.5 + DIRS[d][0] * 0.4) * T, ey = BY + (((i / n) | 0) + 0.5 + DIRS[d][1] * 0.4) * T, r = T * 0.11;
          g.fillStyle = leakC; g.beginPath(); g.moveTo(ex, ey - r * 1.6); g.quadraticCurveTo(ex + r * 1.1, ey, ex, ey + r); g.quadraticCurveTo(ex - r * 1.1, ey, ex, ey - r * 1.6); g.fill();
          if (ctx.pal.shapes) { g.strokeStyle = "#000"; g.lineWidth = 2; g.stroke(); }
        }
        if (hintT > 0 && hintI >= 0) { g.strokeStyle = `rgba(255,230,120,${Math.min(1, hintT)})`; g.lineWidth = 5; rr(g, BX + (hintI % n) * T + 3, BY + ((hintI / n) | 0) * T + 3, T - 6, T - 6, T * 0.15).stroke(); }
        if (done && glow > 0) { g.save(); g.globalAlpha = glow * (0.5 + 0.3 * Math.sin(t * 4)); g.strokeStyle = "#ffd27a"; g.lineWidth = 6; g.shadowColor = "#ffd27a"; g.shadowBlur = ctx.lowFx ? 0 : 24; rr(g, BX - 16, BY - 16, BS + 32, BS + 32, 18).stroke(); g.restore(); }
        if (cursorOn && !done && bi < 0) focusRing(g, BX + cx * T + 3, BY + cy * T + 3, T - 6, T - 6, "#fff", t, T * 0.14);
        fx.draw(g);
        // buttons
        for (let k = 0; k < btns.length; k++) {
          const b = btns[k], dis = (b.k === "undo" && !st.hist.length) || done;
          g.fillStyle = "rgba(0,0,0,.35)"; rr(g, b.x + 2, b.y + 4, b.w, b.h, 16).fill();
          const bg = g.createLinearGradient(0, b.y, 0, b.y + b.h); bg.addColorStop(0, dis ? "#4a3b33" : "#c27a45"); bg.addColorStop(1, dis ? "#2e241f" : "#7e4423");
          g.fillStyle = bg; rr(g, b.x, b.y, b.w, b.h, 16).fill();
          text(g, b.l, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: 26, color: dis ? "#9a8a80" : "#fff4e6", shadow: "rgba(0,0,0,.4)" });
          if (cursorOn && bi === k) focusRing(g, b.x - 4, b.y - 4, b.w + 8, b.h + 8, "#fff", t, 18);
        }
        // titles / status
        const status = done ? "All tiles flowing!" : `${f.count} / ${NN} tiles flowing`;
        if (wide) {
          const px = btns[0].x + btns[0].w / 2;
          text(g, "Waterworks", px, btns[0].y - 92, { size: 34, color: "#ffd9b0", shadow: "rgba(0,0,0,.5)" });
          text(g, `${n}×${n}${wrap ? " · wrap-around" : ""}`, px, btns[0].y - 52, { size: 22, color: "rgba(255,230,210,.75)", weight: 600 });
          text(g, status, px, btns[btns.length - 1].y + btns[0].h + 44, { size: 22, color: done ? "#ffe39a" : "rgba(255,230,210,.8)", weight: 600 });
          text(g, "Tap: turn · long-press / right-click: back", px, btns[btns.length - 1].y + btns[0].h + 80, { size: 17, color: "rgba(255,230,210,.5)", weight: 500 });
        } else {
          text(g, `Waterworks · ${n}×${n}${wrap ? " wrap" : ""}`, W / 2, BY - 40, { size: 26, color: "#ffd9b0", shadow: "rgba(0,0,0,.5)" });
          text(g, status, W / 2, btns[0].y + btns[0].h + 40, { size: 23, color: done ? "#ffe39a" : "rgba(255,230,210,.8)", weight: 600 });
          text(g, "Tap turns a tile · long-press turns it back", W / 2, btns[0].y + btns[0].h + 76, { size: 19, color: "rgba(255,230,210,.5)", weight: 500 });
        }
      },
    };
  },
};
function mixC(a, b, k) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
