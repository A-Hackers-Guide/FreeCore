// Bridgewise — link every island with plank bridges. Numbers say how many bridges touch each island.
import { generate, edgesOf, crossingsOf, neighbourIn, degrees, check, cycle } from "../logic/bridgewise.js";
import { text, rr, focusRing, particles, circle, TAU, ease, alpha, shade } from "../lib/draw.js";

import { V } from "../lib/safe.js";
const SIZES = [7, 9, 12];
const fmt = (s) => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

export default {
  size: (aspect) => (aspect > 1.15 ? [Math.round(Math.min(1500, Math.max(1000, 720 * aspect))), 720] : [600, Math.round(Math.min(1100, Math.max(760, 600 / aspect)))]),
  touch: "none",
  // A restored save is checked before create() (lib/safe.js): the grid size and island positions drive every loop.
  validate(s) {
    const p = s.puz;
    if (!V.obj(p) || !V.int(p.n, 5, 15) || !V.arr(p.islands, 2, p.n * p.n)) return false;
    if (!p.islands.every((i) => V.obj(i) && V.int(i.x, 0, p.n - 1) && V.int(i.y, 0, p.n - 1) && V.int(i.need, 1, 8))) return false;
    return V.ints(p.sol, null, 0, 2) && p.sol.length <= 2 * p.n * p.n && V.ints(s.counts, p.sol.length, 0, 2) && V.arr(s.hist ?? [], 0, 10000) && (s.hints == null || V.int(s.hints, 0, 1e6));
  },
  create(ctx, saved) {
    const n = saved?.puz?.n || SIZES[ctx.diff] || 9;
    const st = saved && saved.puz ? saved : (() => { const puz = generate(ctx.rng, n); return { puz, counts: puz.sol.map(() => 0), hist: [], hints: 0 }; })();
    const { puz } = st;
    const edges = edgesOf(puz), cross = crossingsOf(edges);
    const I = puz.islands.length;
    const W = ctx.W, H = ctx.H, wide = W > H, big = ctx.bigUI ? 1.12 : 1;
    let BS, BX, BY, btns;
    if (wide) {
      BS = Math.min(H - 60, W - 380); BX = Math.max(24, (W - 330 - BS) / 2); BY = (H - BS) / 2;
      const bx = W - 300, bw = 260, bh = 66;
      btns = [["undo", "Undo"], ["hint", "Hint"], ["reset", "Restart"]].map(([k, l], i) => ({ k, l, x: bx, y: 250 + i * (bh + 16), w: bw, h: bh }));
    } else {
      BS = Math.min(W - 28, H - 70 - 130); BX = (W - BS) / 2; BY = 66;
      const bw = (W - 28 - 24) / 3, bh = 72;
      btns = [["undo", "Undo"], ["hint", "Hint"], ["reset", "Restart"]].map(([k, l], i) => ({ k, l, x: 14 + i * (bw + 12), y: BY + BS + 22, w: bw, h: bh }));
    }
    const T = BS / n, R = Math.min(T * 0.4, 42);
    const cxOf = (i) => BX + (puz.islands[i].x + 0.5) * T, cyOf = (i) => BY + (puz.islands[i].y + 0.5) * T;
    const grow = edges.map(() => 1), flash = edges.map(() => 0), pop = puz.islands.map(() => 0), hintGlow = edges.map(() => 0);
    const fx = particles(ctx.lowFx ? 60 : 260);
    let cur = 0, cursorOn = false, sel = null, drag = null, done = false, winT = 0, lastSec = -1;
    {
      // start the cursor near the middle
      let best = 1e9;
      puz.islands.forEach((s, i) => { const d = Math.abs(s.x - n / 2) + Math.abs(s.y - n / 2); if (d < best) { best = d; cur = i; } });
    }

    const deg = () => degrees(puz, edges, st.counts);
    function hud() {
      const d = deg();
      ctx.hud({ Time: fmt(ctx.time), Linked: d.filter((v, i) => v === puz.islands[i].need).length + "/" + I, Hints: st.hints || null });
    }
    function setEdge(k, v, record = true) {
      if (done) return false;
      const was = st.counts[k];
      if (v === was) return false;
      if (v > 0 && was === 0) {
        const blk = cross[k].filter((j) => st.counts[j] > 0);
        if (blk.length) { for (const j of blk) flash[j] = 1; ctx.sfx("error"); ctx.haptic("error"); ctx.toast("Bridges can't cross"); return false; }
      }
      const before = deg();
      if (record) { st.hist.push([k, was]); if (st.hist.length > 400) st.hist.shift(); }
      st.counts[k] = v;
      grow[k] = v > was ? 0 : 1;
      const e = edges[k], mx = (cxOf(e.a) + cxOf(e.b)) / 2, my = (cyOf(e.a) + cyOf(e.b)) / 2;
      if (v === 0) { ctx.sfx("whoosh"); fx.burst(mx, my, { n: ctx.lowFx ? 5 : 14, color: ["#bfe9ff", "#ffffff", "#7cc6ef"], speed: 90, life: 0.6, size: 4, gravity: 160 }); }
      else ctx.sfx(v === 2 ? "thud" : "place", { pitch: v === 2 ? 0.9 : 1.1 });
      ctx.haptic("tap");
      const after = deg();
      for (const i of [e.a, e.b]) if (after[i] === puz.islands[i].need && before[i] !== after[i]) {
        pop[i] = 1;
        if (!ctx.lowFx) fx.burst(cxOf(i), cyOf(i), { n: 10, color: [ctx.pal.good, "#fff3c4"], speed: 110, life: 0.55, size: 4 });
      }
      hud(); ctx.save(); ctx.dirty();
      winCheck();
      return true;
    }
    function winCheck() {
      if (done || !check(puz, st.counts, edges).ok) return;
      done = true; winT = 0; sel = null; drag = null;
      ctx.sfx("combo");
      ctx.badge("first");
      if (n >= 9 && !st.hints) ctx.badge("nohint");
      if (n >= 12) ctx.badge("big");
      if (ctx.daily) ctx.badge("daily");
      const t = ctx.time;
      ctx.later(() => ctx.end({ won: true, title: "Every island linked!", detail: `${n}×${n} · ${I} islands · ${fmt(t)}${st.hints ? ` · ${st.hints} hint${st.hints > 1 ? "s" : ""}` : " · no hints"}` }), 1100);
    }
    function undo() {
      if (done || !st.hist.length) { if (!st.hist.length) ctx.sfx("error"); return; }
      const [k, v] = st.hist.pop();
      st.counts[k] = v; grow[k] = 1;
      ctx.sfx("flip"); hud(); ctx.save();
    }
    function reset() {
      if (done) return;
      if (!st.counts.some((c) => c)) return;
      st.counts = st.counts.map(() => 0); st.hist = []; sel = null;
      ctx.sfx("whoosh"); ctx.toast("All bridges cleared"); hud(); ctx.save();
    }
    function hint() {
      if (done) return;
      const focus = sel != null ? sel : cursorOn ? cur : -1;
      const near = (k) => (edges[k].a === focus || edges[k].b === focus ? 0 : 1);
      const wrong = edges.map((e, k) => k).filter((k) => st.counts[k] > puz.sol[k]).sort((a, b) => near(a) - near(b));
      const missing = edges.map((e, k) => k).filter((k) => st.counts[k] < puz.sol[k]).sort((a, b) => near(a) - near(b));
      const k = wrong.length ? wrong[0] : missing[0];
      if (k == null) return;
      st.hints++;
      hintGlow[k] = 1.6;
      ctx.toast(wrong.length ? "Hint: that bridge doesn't belong there" : `Hint: ${puz.sol[k] === 2 ? "a double" : "a single"} bridge goes here`);
      setEdge(k, puz.sol[k]);
      hud();
    }
    function moveCursor(dir) {
      const s = puz.islands[cur];
      let best = -1, bs = 1e9;
      puz.islands.forEach((o, i) => {
        if (i === cur) return;
        const dx = o.x - s.x, dy = o.y - s.y;
        const along = dir === "right" ? dx : dir === "left" ? -dx : dir === "down" ? dy : -dy;
        const perp = dir === "right" || dir === "left" ? Math.abs(dy) : Math.abs(dx);
        if (along <= 0) return;
        const sc = along + perp * 2.2;
        if (sc < bs) { bs = sc; best = i; }
      });
      if (best >= 0) { cur = best; ctx.sfx("move"); } else ctx.sfx("tick");
    }
    function bridgeDir(i, dir) {
      const nb = neighbourIn(edges, i, dir);
      if (!nb) { ctx.sfx("error"); return; }
      setEdge(nb.edge, cycle(st.counts[nb.edge]));
    }
    const edgeBetween = (a, b) => edges.findIndex((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
    function tapIsland(i) {
      if (sel == null) { sel = i; ctx.sfx("select"); return; }
      if (sel === i) { sel = null; ctx.sfx("click"); return; }
      const k = edgeBetween(sel, i);
      if (k >= 0) setEdge(k, cycle(st.counts[k]));
      else { sel = i; ctx.sfx("select"); }
    }
    function islandAt(x, y) {
      let best = -1, bd = T * 0.95;
      for (let i = 0; i < I; i++) { const d = Math.hypot(x - cxOf(i), y - cyOf(i)); if (d < bd) { bd = d; best = i; } }
      return best;
    }
    function bridgeAt(x, y) {
      const gx = Math.floor((x - BX) / T), gy = Math.floor((y - BY) / T);
      return edges.findIndex((e, k) => st.counts[k] > 0 && e.cells.some(([u, v]) => u === gx && v === gy));
    }
    const btnAt = (x, y) => btns.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);

    hud();
    const inst = {
      get animating() { return true; },
      update(dt) {
        for (let k = 0; k < edges.length; k++) {
          if (grow[k] < 1) grow[k] = Math.min(1, grow[k] + dt * 5);
          if (flash[k] > 0) flash[k] = Math.max(0, flash[k] - dt * 1.5);
          if (hintGlow[k] > 0) hintGlow[k] = Math.max(0, hintGlow[k] - dt * 0.8);
        }
        for (let i = 0; i < I; i++) if (pop[i] > 0) pop[i] = Math.max(0, pop[i] - dt * 3);
        fx.update(dt);
        if (done) {
          winT += dt;
          if (!ctx.lowFx && Math.random() < 0.35) { const i = (Math.random() * I) | 0; fx.burst(cxOf(i), cyOf(i), { n: 5, color: ["#ffe08a", "#ffffff", ctx.pal.good], speed: 90, life: 0.7, size: 4 }); }
        }
        const s = Math.floor(ctx.time);
        if (s !== lastSec && !done) { lastSec = s; hud(); }
      },
      button(b, p, repeat) {
        if (done) return;
        if (b === "up" || b === "down" || b === "left" || b === "right") {
          if (!cursorOn) { cursorOn = true; return; }
          if (sel != null) { if (!repeat) bridgeDir(sel, b); }
          else moveCursor(b);
        } else if (repeat) return;
        else if (b === "a") { cursorOn = true; if (sel === cur) { sel = null; ctx.sfx("click"); } else { sel = cur; ctx.sfx("select"); } }
        else if (b === "b") { if (sel != null) { sel = null; ctx.sfx("click"); } else undo(); }
        else if (b === "c") hint();
      },
      key(e) {
        const k = e.key.toLowerCase();
        if (k === "h") { hint(); return true; }
        if (k === "u" || (k === "z" && (e.ctrlKey || e.metaKey))) { undo(); return true; }
        if (k === "r" && !e.ctrlKey && !e.metaKey) { reset(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (done) return;
        if (type === "down") {
          const b = btnAt(x, y);
          if (b) { ({ undo, hint, reset })[b.k](); return; }
          const i = islandAt(x, y);
          if (i >= 0) { cursorOn = false; cur = i; drag = { i, x0: x, y0: y, x, y }; return; }
          const k = bridgeAt(x, y);
          if (k >= 0) { setEdge(k, cycle(st.counts[k])); return; }
          if (sel != null) { sel = null; ctx.sfx("click"); }
        } else if (type === "move" && drag) { drag.x = x; drag.y = y; }
        else if (type === "up" && drag) {
          const d = drag; drag = null;
          const dx = x - d.x0, dy = y - d.y0;
          if (Math.hypot(dx, dy) > T * 0.55) {
            const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up");
            sel = null;
            bridgeDir(d.i, dir);
          } else tapIsland(d.i);
        }
      },
      serialize: () => st,
      _solve() { st.counts = puz.sol.slice(); st.hist = []; hud(); winCheck(); return done; },
      draw(g) {
        const t = performance.now() / 1000;
        // sea
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, "#0f5f8c"); bg.addColorStop(1, "#06304f");
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        g.fillStyle = "rgba(120,210,240,.10)"; rr(g, BX - 10, BY - 10, BS + 20, BS + 20, 22).fill();
        g.strokeStyle = "rgba(190,240,255,.18)"; g.lineWidth = 2; rr(g, BX - 10, BY - 10, BS + 20, BS + 20, 22).stroke();
        // waves
        g.strokeStyle = "rgba(220,245,255,.13)"; g.lineWidth = 2;
        const rows = ctx.lowFx ? 8 : 16;
        for (let r = 0; r < rows; r++) {
          const y = (r + 0.5) * H / rows, off = (t * 18 + r * 37) % 80;
          g.beginPath();
          for (let x = -80 + off; x < W; x += 80) { g.moveTo(x, y); g.quadraticCurveTo(x + 10, y - 5, x + 20, y); g.quadraticCurveTo(x + 30, y + 5, x + 40, y); }
          g.stroke();
        }
        // faint grid points
        g.fillStyle = "rgba(200,240,255,.16)";
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.beginPath(); g.arc(BX + (x + 0.5) * T, BY + (y + 0.5) * T, Math.max(1.5, T * 0.04), 0, TAU); g.fill(); }
        // bridges
        const pw = Math.max(5, T * 0.2);
        for (let k = 0; k < edges.length; k++) {
          const c = st.counts[k], e = edges[k];
          if (flash[k] > 0) { g.strokeStyle = alpha(ctx.pal.bad, flash[k]); g.lineWidth = pw * 2.6; g.beginPath(); g.moveTo(cxOf(e.a), cyOf(e.a)); g.lineTo(cxOf(e.b), cyOf(e.b)); g.stroke(); }
          if (hintGlow[k] > 0) { g.strokeStyle = `rgba(140,230,255,${Math.min(1, hintGlow[k]) * (0.6 + 0.4 * Math.sin(t * 10))})`; g.lineWidth = pw * 3; g.beginPath(); g.moveTo(cxOf(e.a), cyOf(e.a)); g.lineTo(cxOf(e.b), cyOf(e.b)); g.stroke(); }
          if (!c) continue;
          const ax = cxOf(e.a), ay = cyOf(e.a), bx = cxOf(e.b), by = cyOf(e.b);
          const f = ease.out(grow[k]);
          const offs = c === 2 ? [-pw * 0.72, pw * 0.72] : [0];
          for (const o of offs) plank(g, ax, ay, ax + (bx - ax) * f, ay + (by - ay) * f, e.h, o, c === 2 ? pw * 0.82 : pw, done ? 0.5 + 0.5 * Math.sin(winT * 6 - (ax + ay) / 90) : 0);
        }
        // drag line
        if (drag) {
          g.setLineDash([8, 8]); g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 3;
          g.beginPath(); g.moveTo(cxOf(drag.i), cyOf(drag.i)); g.lineTo(drag.x, drag.y); g.stroke(); g.setLineDash([]);
        }
        // islands
        const d = deg();
        for (let i = 0; i < I; i++) {
          const x = cxOf(i), y = cyOf(i), need = puz.islands[i].need, have = d[i];
          const ok = have === need, over = have > need;
          const r = R * (1 + pop[i] * 0.18);
          if (done && !ctx.lowFx) {
            const gl = g.createRadialGradient(x, y, r * 0.5, x, y, r * 2);
            gl.addColorStop(0, `rgba(255,224,138,${0.35 + 0.25 * Math.sin(winT * 5 + i)})`); gl.addColorStop(1, "rgba(255,224,138,0)");
            g.fillStyle = gl; g.fillRect(x - r * 2, y - r * 2, r * 4, r * 4);
          }
          circle(g, x + 2, y + r * 0.16, r * 1.04, "rgba(0,20,40,.35)");
          circle(g, x, y, r * 1.08, "rgba(170,230,240,.55)"); // shallows
          const sand = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
          sand.addColorStop(0, "#fbecc0"); sand.addColorStop(1, "#d6ad62");
          g.fillStyle = sand; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
          g.lineWidth = Math.max(3, r * 0.14);
          g.strokeStyle = over ? ctx.pal.bad : ok ? ctx.pal.good : "rgba(110,72,30,.55)";
          g.beginPath(); g.arc(x, y, r - g.lineWidth / 2, 0, TAU); g.stroke();
          text(g, String(need), x, y + r * 0.06, { size: Math.round(r * 1.05), color: ok ? shade("#4a2c10", -0.2) : "#4a2c10", weight: 800 });
          if (ctx.pal.shapes && (ok || over)) {
            const bx = x + r * 0.72, by = y - r * 0.72, br = Math.max(7, r * 0.34);
            circle(g, bx, by, br, over ? ctx.pal.bad : ctx.pal.good);
            g.strokeStyle = "#102030"; g.lineWidth = Math.max(2, br * 0.28); g.lineCap = "round"; g.beginPath();
            if (ok) { g.moveTo(bx - br * 0.45, by); g.lineTo(bx - br * 0.1, by + br * 0.4); g.lineTo(bx + br * 0.5, by - br * 0.4); }
            else { g.moveTo(bx, by - br * 0.5); g.lineTo(bx, by + br * 0.1); g.moveTo(bx, by + br * 0.45); g.lineTo(bx, by + br * 0.5); }
            g.stroke(); g.lineCap = "butt";
          }
          if (i === sel) {
            g.strokeStyle = `rgba(255,255,255,${0.75 + 0.25 * Math.sin(t * 7)})`; g.lineWidth = 4;
            g.beginPath(); g.arc(x, y, r + 7, 0, TAU); g.stroke();
            for (const dir of ["up", "down", "left", "right"]) {
              const nb = neighbourIn(edges, i, dir);
              if (!nb) continue;
              const ux = dir === "right" ? 1 : dir === "left" ? -1 : 0, uy = dir === "down" ? 1 : dir === "up" ? -1 : 0;
              const ax = x + ux * (r + 16), ay = y + uy * (r + 16), s = 9;
              g.fillStyle = "rgba(255,255,255,.9)"; g.beginPath();
              g.moveTo(ax + ux * s, ay + uy * s); g.lineTo(ax - uy * s - ux * s * 0.3, ay + ux * s - uy * s * 0.3); g.lineTo(ax + uy * s - ux * s * 0.3, ay - ux * s - uy * s * 0.3); g.fill();
            }
          }
        }
        if (cursorOn && !done) focusRing(g, cxOf(cur) - R - 9, cyOf(cur) - R - 9, R * 2 + 18, R * 2 + 18, "#ffe27a", t, R);
        fx.draw(g);
        // panel / buttons
        for (const b of btns) {
          const grd = g.createLinearGradient(0, b.y, 0, b.y + b.h);
          grd.addColorStop(0, "#9a6a3a"); grd.addColorStop(1, "#6b4522");
          g.fillStyle = grd; rr(g, b.x, b.y, b.w, b.h, 16).fill();
          g.strokeStyle = "rgba(255,230,190,.35)"; g.lineWidth = 2; rr(g, b.x + 1, b.y + 1, b.w - 2, b.h - 2, 15).stroke();
          text(g, b.l, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: Math.round(24 * big), color: "#fff1d6", shadow: "rgba(0,0,0,.35)" });
        }
        const linked = d.filter((v, i) => v === puz.islands[i].need).length;
        if (wide) {
          const px = W - 300;
          text(g, "Bridgewise", px + 130, 70, { size: 34, color: "#fff4dc", shadow: "rgba(0,0,0,.4)" });
          text(g, `${n}×${n} · ${I} islands${ctx.daily ? " · daily" : ""}`, px + 130, 110, { size: 20, color: "rgba(230,245,255,.8)", weight: 600 });
          text(g, `Linked ${linked} / ${I}`, px + 130, 160, { size: 26, color: linked === I ? "#ffe08a" : "#e8f6ff" });
          text(g, fmt(ctx.time), px + 130, 200, { size: 22, color: "rgba(230,245,255,.75)", weight: 600 });
          const tips = ["Drag from an island to a", "neighbour: 0 → 1 → 2 bridges.", "No crossings; link them all."];
          tips.forEach((s, j) => text(g, s, px + 130, 520 + j * 28, { size: 18, color: "rgba(230,245,255,.65)", weight: 500 }));
        } else {
          text(g, `Linked ${linked} / ${I}`, 24, 34, { size: 24, color: linked === I ? "#ffe08a" : "#e8f6ff", align: "left" });
          text(g, `${n}×${n}${ctx.daily ? " daily" : ""} · ${fmt(ctx.time)}`, W - 24, 34, { size: 22, color: "rgba(230,245,255,.8)", align: "right", weight: 600 });
          const ty = BY + BS + 22 + 72 + 34;
          if (ty < H - 12) text(g, "Drag island → neighbour: 0 → 1 → 2 bridges", W / 2, ty, { size: 20, color: "rgba(230,245,255,.65)", weight: 500 });
        }
      },
    };
    return inst;

    // A wooden plank strip from (x1,y1) to (x2,y2), offset o across its axis.
    function plank(g, x1, y1, x2, y2, h, o, w, glow) {
      if (h) { y1 += o; y2 += o; } else { x1 += o; x2 += o; }
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 1) return;
      g.save();
      g.translate(x1, y1);
      g.rotate(h ? (x2 < x1 ? Math.PI : 0) : (y2 < y1 ? -Math.PI / 2 : Math.PI / 2));
      g.fillStyle = "rgba(0,20,40,.3)"; g.fillRect(0, -w / 2 + 3, len, w);
      g.fillStyle = glow ? mixHex("#b07a42", "#ffd98a", glow) : "#b07a42"; g.fillRect(0, -w / 2, len, w);
      g.strokeStyle = "#5e3b17"; g.lineWidth = Math.max(1, w * 0.1);
      const step = Math.max(6, w * 0.8);
      g.beginPath();
      for (let s = step; s < len; s += step) { g.moveTo(s, -w / 2); g.lineTo(s, w / 2); }
      g.stroke();
      g.strokeStyle = "#3d2a14"; g.lineWidth = Math.max(1.2, w * 0.14);
      g.beginPath(); g.moveTo(0, -w / 2); g.lineTo(len, -w / 2); g.moveTo(0, w / 2); g.lineTo(len, w / 2); g.stroke();
      g.restore();
    }
  },
};
function mixHex(a, b, k) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
