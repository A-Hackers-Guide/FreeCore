// Loopline — draw one closed chalk loop on the slate so every number counts its sides on the loop.
import { generate, topo, edgeRC, hEdge, vEdge, checkLoop, SIZES } from "../logic/loopline.js";
import { text, rr, focusRing, particles, alpha, TAU, clamp } from "../lib/draw.js";

const CHALK = "#f3efe2";
const SIDES = ["top", "right", "bottom", "left"];

export default {
  size: (aspect) => (aspect > 1.15 ? [Math.round(Math.min(1500, Math.max(1000, 720 * aspect))), 720] : [600, Math.round(Math.min(1100, Math.max(760, 600 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const n0 = SIZES[ctx.diff] ?? 7;
    const st = saved && saved.edges ? saved : (() => { const g = generate(ctx.rng, n0); return { n: g.n, clues: g.clues, sol: g.sol, edges: new Array(topo(g.n).E).fill(0), hints: 0, hist: [] }; })();
    if (!st.hist) st.hist = [];
    const n = st.n, T0 = topo(n);
    const W = ctx.W, H = ctx.H, wide = W > H;
    // layout
    let BS, BX, BY;
    // board + chalk margin + wooden frame must fit inside `avail`
    const padOf = (bs) => Math.max(18, (bs / n) * 0.42);
    const fit = (avail) => { let bs = avail - 28 - 36; for (let i = 0; i < 4; i++) bs = avail - 28 - 2 * padOf(bs); return bs; };
    const btnDefs = [["undo", "Undo"], ["hint", "Hint"], ["reset", "Restart"]];
    let btns;
    if (wide) {
      BS = fit(Math.min(H - 36, W - 380)); BX = Math.max(40, (W - 330 - BS) / 2); BY = (H - BS) / 2;
      const bx = BX + BS + 70, bw = Math.min(260, W - bx - 40), bh = 72;
      btns = btnDefs.map(([k, l], i) => ({ k, l, x: bx, y: H / 2 - 40 + i * (bh + 16), w: bw, h: bh }));
    } else {
      BS = fit(Math.min(W - 16, H - 290)); BX = (W - BS) / 2;
      const fr = padOf(BS) + 14, total = BS + 2 * fr + 44 + 74 + 70;
      BY = Math.max(fr + 8, (H - total) / 2 + fr);
      const gap = 14, bw = (W - 48 - gap * 2) / 3, bh = 74;
      btns = btnDefs.map(([k, l], i) => ({ k, l, x: 24 + i * (bw + gap), y: BY + BS + 44, w: bw, h: bh }));
    }
    const T = BS / n;
    const fx = particles(ctx.lowFx ? 60 : 260);
    const anim = new Map(); // edge → draw progress 0..1
    let flash = null;        // {e, t} hint flash
    let done = false, winT = 0, bump = 0;
    let cur = { r: Math.floor(n / 2), c: Math.floor(n / 2), side: 0 }, cursorOn = !!ctx.tv, btnFocus = -1;
    let drag = null;
    const smudge = Array.from({ length: 34 }, () => ({ x: Math.random() * W, y: Math.random() * H, rx: 40 + Math.random() * 160, ry: 14 + Math.random() * 50, a: Math.random() * TAU, o: 0.015 + Math.random() * 0.03 }));
    const jit = (e, k) => { const s = Math.sin(e * 12.9898 + k * 78.233) * 43758.5453; return (s - Math.floor(s) - 0.5) * T * 0.05; };

    const linesCount = () => st.edges.reduce((a, v) => a + (v === 1 ? 1 : 0), 0);
    let lastSec = -1;
    const hud = () => ctx.hud({ Time: fmt(ctx.time), Lines: linesCount(), Hints: st.hints || null });
    const cellLines = (i) => T0.cellEdges[i].reduce((a, e) => a + (st.edges[e] === 1 ? 1 : 0), 0);

    function setEdge(e, v, act) {
      const old = st.edges[e];
      if (old === v) return false;
      st.edges[e] = v;
      if (act) act.push([e, old, v]);
      if (v === 1) anim.set(e, 0); else anim.delete(e);
      return true;
    }
    function commit(act, sound = true) {
      if (!act.length) return;
      st.hist.push(act);
      if (st.hist.length > 300) st.hist.shift();
      if (sound) { const v = act[act.length - 1][2]; ctx.sfx(v === 1 ? "line" : v === 2 ? "tick" : "click", { pitch: 0.9 + Math.random() * 0.2 }); ctx.haptic("tap"); }
      afterChange();
    }
    function afterChange() {
      hud(); ctx.save(); ctx.dirty();
      if (!done && checkLoop(n, st.clues, st.edges.map((v) => (v === 1 ? 1 : 0))).ok) win();
    }
    function win() {
      done = true; winT = 0;
      ctx.sfx("combo");
      ctx.badge("first");
      if (n >= 10) ctx.badge("big");
      if (n >= 7 && !st.hints) ctx.badge("pure");
      if (ctx.daily) ctx.badge("daily");
      const e0 = T0.E;
      for (let e = 0; e < e0 && !ctx.lowFx; e++) if (st.edges[e] === 1 && Math.random() < 0.5) { const p = mid(e); fx.burst(p[0], p[1], { n: 4, color: [CHALK, "#ffe9a8"], speed: 90, life: 0.9 }); }
      ctx.later(() => ctx.end({ won: true, title: "Loop closed!", detail: `${n}×${n} loop · ${linesCount()} segments${st.hints ? ` · ${st.hints} hint${st.hints > 1 ? "s" : ""}` : " · no hints"}` }), 1100);
    }
    const cycle = (v) => (v + 1) % 3;
    function act(e, v) { if (done) return; const a = []; setEdge(e, v, a); commit(a); }
    function undo() {
      if (done || !st.hist.length) return;
      const a = st.hist.pop();
      for (let i = a.length - 1; i >= 0; i--) setEdge(a[i][0], a[i][1], null);
      ctx.sfx("whoosh"); afterChange();
    }
    function reset() {
      if (done) return;
      const a = [];
      for (let e = 0; e < T0.E; e++) setEdge(e, 0, a);
      if (a.length) { st.hist.push(a); ctx.sfx("whoosh"); afterChange(); }
    }
    function hint() {
      if (done) return;
      // 1) a wrong mark (line where the loop isn't, or a cross on the loop) gets fixed first
      let wrong = -1;
      for (let e = 0; e < T0.E; e++) if ((st.edges[e] === 1 && !st.sol[e]) || (st.edges[e] === 2 && st.sol[e])) { wrong = e; break; }
      let e = wrong, v;
      if (wrong >= 0) v = st.sol[wrong] ? 1 : 2;
      else {
        // 2) extend the drawn loop at an open end, else start next to a clue
        const deg = new Array(T0.V).fill(0);
        for (let k = 0; k < T0.E; k++) if (st.edges[k] === 1) { deg[T0.ea[k]]++; deg[T0.eb[k]]++; }
        const cand = [];
        for (let k = 0; k < T0.E; k++) if (st.sol[k] && st.edges[k] !== 1) cand.push(k);
        if (!cand.length) return;
        e = cand.find((k) => deg[T0.ea[k]] === 1 || deg[T0.eb[k]] === 1) ?? cand.find((k) => T0.edgeCells[k].some((c) => st.clues[c] === 3)) ?? cand[0];
        v = 1;
      }
      st.hints = (st.hints || 0) + 1;
      flash = { e, t: 0 };
      ctx.sfx("select");
      ctx.toast(wrong >= 0 ? (v === 1 ? "Hint: that cross sits on the loop" : "Hint: that line isn't part of the loop") : "Hint: the loop runs here");
      const a = []; setEdge(e, v, a); commit(a, false);
    }
    const press = (k) => ({ undo, hint, reset })[k]();

    // geometry
    const vxy = (v) => [BX + (v % (n + 1)) * T, BY + Math.floor(v / (n + 1)) * T];
    function mid(e) { const a = vxy(T0.ea[e]), b = vxy(T0.eb[e]); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
    function edgeAt(x, y, tol = 0.42) {
      const fxx = (x - BX) / T, fyy = (y - BY) / T;
      if (fxx < -0.45 || fyy < -0.45 || fxx > n + 0.45 || fyy > n + 0.45) return -1;
      let best = -1, bd = tol;
      const hr = Math.round(fyy), hc = Math.floor(fxx);
      if (hr >= 0 && hr <= n && hc >= 0 && hc < n) { const d = Math.abs(fyy - hr); if (d < bd) { bd = d; best = hEdge(n, hr, hc); } }
      const vc = Math.round(fxx), vr = Math.floor(fyy);
      if (vr >= 0 && vr < n && vc >= 0 && vc <= n) { const d = Math.abs(fxx - vc); if (d < bd) { bd = d; best = vEdge(n, vr, vc); } }
      return best;
    }
    const curEdge = () => { const { r, c, side } = cur; return side === 0 ? hEdge(n, r, c) : side === 2 ? hEdge(n, r + 1, c) : side === 3 ? vEdge(n, r, c) : vEdge(n, r, c + 1); };
    const btnAt = (x, y) => btns.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);

    function moveCursor(d) {
      const si = SIDES.indexOf(d);
      if (btnFocus >= 0) {
        const back = wide ? d === "left" : d === "up";
        if (back) { btnFocus = -1; return; }
        const step = wide ? (d === "down" ? 1 : d === "up" ? -1 : 0) : (d === "right" ? 1 : d === "left" ? -1 : 0);
        btnFocus = clamp(btnFocus + step, 0, btns.length - 1);
        return;
      }
      if (!cursorOn) { cursorOn = true; return; }
      if (cur.side !== si) { cur.side = si; return; }
      const dr = d === "up" ? -1 : d === "down" ? 1 : 0, dc = d === "left" ? -1 : d === "right" ? 1 : 0;
      const r = cur.r + dr, c = cur.c + dc;
      if (r < 0 || c < 0 || r >= n || c >= n) {
        if ((wide && d === "right") || (!wide && d === "down")) { btnFocus = 0; bump = 0; }
        else bump = 0.25;
        return;
      }
      cur.r = r; cur.c = c;
    }

    hud();
    return {
      get animating() { return true; },
      _solve() { if (done) return false; const a = []; for (let e = 0; e < T0.E; e++) setEdge(e, st.sol[e] ? 1 : 0, a); commit(a); return done; },
      update(dt) {
        const sec = Math.floor(ctx.time);
        if (sec !== lastSec) { lastSec = sec; hud(); }
        for (const [e, t] of anim) { if (t >= 1) anim.delete(e); else anim.set(e, Math.min(1, t + dt * 7)); }
        if (flash) { flash.t += dt; if (flash.t > 1.6) flash = null; }
        if (bump > 0) bump = Math.max(0, bump - dt);
        if (done) winT += dt;
        fx.update(dt);
      },
      button(b, p, repeat) {
        if (done) return;
        if (b === "up" || b === "down" || b === "left" || b === "right") { moveCursor(b); ctx.sfx("move"); return; }
        if (repeat) return;
        if (btnFocus >= 0) { if (b === "a") press(btns[btnFocus].k); else if (b === "b" || b === "c") undo(); return; }
        if (!cursorOn) { cursorOn = true; return; }
        const e = curEdge();
        if (b === "a") act(e, st.edges[e] === 1 ? 0 : 1);
        else if (b === "b") act(e, st.edges[e] === 2 ? 0 : 2);
        else if (b === "c") undo();
      },
      key(e) {
        const k = (e.key || "").toLowerCase();
        if (e.ctrlKey || e.metaKey) { if (k === "z") { undo(); return true; } return false; }
        if (k === "u") { undo(); return true; }
        if (k === "h") { hint(); return true; }
        if (k === "r") { reset(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (done) return;
        if (type === "down") {
          const b = btnAt(x, y);
          if (b) { btnFocus = -1; press(b.k); return; }
          const e = edgeAt(x, y);
          if (e < 0) return;
          cursorOn = false; btnFocus = -1;
          const target = cycle(st.edges[e]);
          drag = { target, seen: new Set([e]), act: [] };
          setEdge(e, target, drag.act);
          ctx.sfx(target === 1 ? "line" : target === 2 ? "tick" : "click");
          ctx.dirty();
        } else if (type === "move" && drag) {
          const e = edgeAt(x, y, 0.28);
          if (e >= 0 && !drag.seen.has(e)) { drag.seen.add(e); if (setEdge(e, drag.target, drag.act)) ctx.sfx(drag.target === 1 ? "line" : "tick", { pitch: 1.1 }); ctx.dirty(); }
        } else if (type === "up" && drag) {
          const a = drag.act; drag = null;
          commit(a, false);
        }
      },
      serialize: () => st,
      draw(g) {
        const t = performance.now() / 1000;
        // slate background + wooden frame
        const bg = g.createLinearGradient(0, 0, W, H);
        bg.addColorStop(0, "#26302e"); bg.addColorStop(1, "#161d1c");
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        for (const s of smudge) { g.fillStyle = `rgba(230,235,225,${s.o})`; g.beginPath(); g.ellipse(s.x, s.y, s.rx, s.ry, s.a, 0, TAU); g.fill(); }
        const pad = padOf(BS);
        g.fillStyle = "#6b4a2e"; rr(g, BX - pad - 14, BY - pad - 14, BS + 2 * pad + 28, BS + 2 * pad + 28, 16).fill();
        g.fillStyle = "#8a6240"; rr(g, BX - pad - 9, BY - pad - 9, BS + 2 * pad + 18, BS + 2 * pad + 18, 12).fill();
        const sl = g.createLinearGradient(BX, BY - pad, BX + BS, BY + BS + pad);
        sl.addColorStop(0, "#2f3b38"); sl.addColorStop(1, "#1e2725");
        g.fillStyle = sl; rr(g, BX - pad, BY - pad, BS + 2 * pad, BS + 2 * pad, 8).fill();
        // faint cell guides
        g.strokeStyle = "rgba(240,240,230,.05)"; g.lineWidth = 1;
        g.beginPath();
        for (let i = 1; i < n; i++) { g.moveTo(BX + i * T, BY); g.lineTo(BX + i * T, BY + BS); g.moveTo(BX, BY + i * T); g.lineTo(BX + BS, BY + i * T); }
        g.stroke();
        // clues
        const cs = Math.round(T * 0.52);
        for (let i = 0; i < n * n; i++) {
          const k = st.clues[i];
          if (k < 0) continue;
          const x = BX + (i % n + 0.5) * T, y = BY + (Math.floor(i / n) + 0.5) * T;
          const have = cellLines(i);
          let col = CHALK, a = 0.92;
          if (have > k) col = ctx.pal.bad;
          else if (have === k) { col = ctx.pal.good; a = 0.75; }
          if (done) { col = "#ffe9a8"; a = 0.9; }
          g.globalAlpha = a;
          text(g, String(k), x, y + 1, { size: cs, color: col, weight: 700, font: "'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive" });
          if (ctx.pal.shapes && have > k && !done) { g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); g.arc(x, y, T * 0.36, 0, TAU); g.stroke(); }
          g.globalAlpha = 1;
        }
        // crosses
        g.lineCap = "round";
        for (let e = 0; e < T0.E; e++) {
          if (st.edges[e] !== 2) continue;
          const [x, y] = mid(e), s = T * 0.09;
          g.strokeStyle = "rgba(240,180,160,.7)"; g.lineWidth = Math.max(2, T * 0.04);
          g.beginPath(); g.moveTo(x - s, y - s); g.lineTo(x + s, y + s); g.moveTo(x + s, y - s); g.lineTo(x - s, y + s); g.stroke();
        }
        // chalk lines
        const glow = done ? 0.5 + 0.5 * Math.sin(winT * 6) : 0;
        for (let e = 0; e < T0.E; e++) {
          if (st.edges[e] !== 1) continue;
          const p = anim.has(e) ? anim.get(e) : 1;
          const a = vxy(T0.ea[e]), b = vxy(T0.eb[e]);
          const ax = a[0] + jit(e, 1), ay = a[1] + jit(e, 2), bx = a[0] + (b[0] - a[0]) * p + jit(e, 3) * p, by = a[1] + (b[1] - a[1]) * p + jit(e, 4) * p;
          if (done && !ctx.lowFx) { g.strokeStyle = `rgba(255,226,140,${0.25 + 0.35 * glow})`; g.lineWidth = T * 0.3; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); }
          g.strokeStyle = "rgba(243,239,226,.18)"; g.lineWidth = T * 0.2;
          g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
          g.strokeStyle = done ? "#fff6d6" : CHALK; g.lineWidth = Math.max(4, T * 0.1);
          g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
        }
        // dots
        const dr = Math.max(3, T * 0.055);
        for (let v = 0; v < T0.V; v++) { const [x, y] = vxy(v); g.fillStyle = "rgba(243,239,226,.85)"; g.beginPath(); g.arc(x, y, dr, 0, TAU); g.fill(); }
        // hint flash
        if (flash) {
          const [x, y] = mid(flash.e), k = 1 - flash.t / 1.6;
          g.strokeStyle = alpha(ctx.pal.info.length === 7 ? ctx.pal.info : "#4dabf7", k); g.lineWidth = 4;
          g.beginPath(); g.arc(x, y, T * (0.25 + 0.2 * Math.sin(flash.t * 10)), 0, TAU); g.stroke();
        }
        // keyboard cursor
        if (cursorOn && btnFocus < 0 && !done) {
          const e = curEdge(), rc = edgeRC(n, e), [x, y] = mid(e), sh = bump ? Math.sin(bump * 60) * 4 : 0;
          const len = T * 0.9, th = T * 0.34;
          if (rc.h) focusRing(g, x - len / 2 + sh, y - th / 2, len, th, "#9fe8ff", t, th / 2);
          else focusRing(g, x - th / 2 + sh, y - len / 2, th, len, "#9fe8ff", t, th / 2);
          g.fillStyle = "rgba(159,232,255,.08)"; g.fillRect(BX + cur.c * T, BY + cur.r * T, T, T);
        }
        fx.draw(g);
        // buttons
        const fs = wide ? 24 : 24;
        btns.forEach((b, i) => {
          g.fillStyle = "rgba(243,239,226,.08)"; rr(g, b.x, b.y, b.w, b.h, 14).fill();
          g.strokeStyle = "rgba(243,239,226,.35)"; g.lineWidth = 2; g.setLineDash([7, 5]); rr(g, b.x, b.y, b.w, b.h, 14).stroke(); g.setLineDash([]);
          text(g, b.l, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: fs, color: CHALK });
          if (btnFocus === i) focusRing(g, b.x - 4, b.y - 4, b.w + 8, b.h + 8, "#9fe8ff", t, 16);
        });
        // caption
        const cap1 = "Draw one closed loop.", cap2 = "Each number = sides on the loop.";
        if (wide) {
          const x = btns[0].x + btns[0].w / 2;
          text(g, "Loopline", x, btns[0].y - 150, { size: 40, color: CHALK, font: "'Segoe Print', 'Comic Sans MS', cursive" });
          text(g, cap1, x, btns[0].y - 92, { size: 20, color: "rgba(243,239,226,.7)", weight: 600 });
          text(g, cap2, x, btns[0].y - 64, { size: 20, color: "rgba(243,239,226,.7)", weight: 600 });
          text(g, "Tap: line · again: ✕ · again: clear", x, btns[2].y + btns[2].h + 40, { size: 17, color: "rgba(243,239,226,.5)", weight: 600 });
        } else {
          const y = btns[0].y + btns[0].h + 40;
          text(g, cap1 + " " + cap2, W / 2, y, { size: 22, color: "rgba(243,239,226,.72)", weight: 600 });
          text(g, "Tap an edge: line → ✕ → clear. Drag to draw.", W / 2, y + 34, { size: 20, color: "rgba(243,239,226,.5)", weight: 600 });
        }
      },
    };
  },
};
function fmt(s) { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }
