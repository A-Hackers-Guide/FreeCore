// Peg Leap — peg solitaire on a dozen wooden boards. Jump, remove, finish with one.
import { BOARDS, parse, movesFrom, findMove, apply, isOver, pegCount, hint as findHint } from "../logic/pegleap.js";
import { text, rr, circle, particles, clamp, ease, TAU, alpha } from "../lib/draw.js";

const DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export default {
  size: (aspect) => (aspect < 0.9 ? [600, clamp(Math.round(600 / aspect), 860, 1300)] : [clamp(Math.round(720 * aspect), 1000, 1500), 720]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H, big = ctx.bigUI ? 1.1 : 1;
    let scr = saved?.scr || "select";
    let id = saved?.id || BOARDS[0].id;
    let B = parse(id), pegs = saved?.pegs || B.start.slice(), hist = saved?.hist || [], hints = saved?.hints || 0;
    let sel = -1, hintM = null, cur = 0, cursorOn = false, hover = -1, done = false, anim = null, pops = [], drag = null;
    let selIdx = Math.max(0, BOARDS.findIndex((b) => b.id === id));
    let best = {}; // board id → best pegs left (negative = one peg in the centre)
    const fx = particles(ctx.lowFx ? 40 : 220);
    ctx.ghost.load("best").then((v) => { if (v && typeof v === "object") { best = v.best || {}; if (!saved && v.last != null) selIdx = clamp(v.last, 0, BOARDS.length - 1); ctx.dirty(); } }).catch(() => {});

    /* ----------------------------------------------------------- layout */
    let L = null;
    function layout() {
      const pad = 24;
      const area = wide ? { x: pad, y: 92, w: W - 300 - pad * 2, h: H - 92 - pad } : { x: pad, y: 96, w: W - pad * 2, h: H - 96 - 190 };
      const S = Math.min(area.w / B.w, area.h / B.h, 96 * big);
      const ox = area.x + (area.w - S * (B.w - 1)) / 2, oy = area.y + (area.h - S * (B.h - 1)) / 2;
      const pts = B.holes.map((hl) => ({ x: ox + hl.x * S, y: oy + hl.y * S }));
      const names = [["undo", "↶ Undo"], ["hint", "💡 Hint"], ["reset", "⟲ Restart"], ["boards", "▦ Boards"]];
      const btns = names.map(([k, l], i) => {
        if (wide) return { k, l, x: W - 280, y: 150 + i * 92, w: 250, h: 76 };
        const bw = (W - 48 - 3 * 12) / 4;
        return { k, l, x: 24 + i * (bw + 12), y: H - 110, w: bw, h: 82 };
      });
      L = { S, pts, btns, area };
    }
    // Level-select cards.
    function cards() {
      const cols = wide ? 4 : 2, rows = Math.ceil(BOARDS.length / cols);
      const top = wide ? 84 : 104, gap = 16;
      const cw = (W - 48 - gap * (cols - 1)) / cols, ch = (H - top - 24 - gap * (rows - 1)) / rows;
      return BOARDS.map((b, i) => ({ i, x: 24 + (i % cols) * (cw + gap), y: top + Math.floor(i / cols) * (ch + gap), w: cw, h: ch }));
    }
    const targets = () => (scr === "select" ? cards().map((c) => ({ x: c.x + c.w / 2, y: c.y + c.h / 2 })) : [...L.pts, ...L.btns.map((b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 }))]);

    function hud() {
      if (scr === "select") return ctx.hud({ Boards: `${Object.keys(best).filter((k) => Math.abs(best[k]) === 1).length}/${BOARDS.length} solved` });
      ctx.hud({ Pegs: pegCount(pegs), Moves: hist.length });
    }
    function persist() { try { Promise.resolve(ctx.ghost.save("best", { best, last: selIdx })).catch(() => {}); } catch {} }

    /* ------------------------------------------------------------ flow */
    function startBoard(i) {
      selIdx = i; id = BOARDS[i].id; B = parse(id);
      pegs = B.start.slice(); hist = []; hints = 0; sel = -1; hintM = null; done = false; anim = null; pops = [];
      scr = "play"; layout(); cur = B.gaps[0] ?? 0; cursorOn = false;
      ctx.sfx("deal"); persist(); hud(); ctx.save(); ctx.dirty();
    }
    function toSelect() {
      if (anim) return;
      scr = "select"; cursorOn = false; hover = -1; ctx.sfx("whoosh"); hud(); ctx.save(); ctx.dirty();
    }
    function jump(m) {
      if (done || anim) return;
      hist.push(m); pegs = apply(pegs, m); sel = -1;
      if (hintM && hintM[0] === m[0] && hintM[2] === m[2]) hintM = null; else hintM = null;
      anim = { m, t: 0 };
      ctx.sfx("hop", { pitch: 0.9 + Math.random() * 0.2 }); ctx.haptic("tap");
      hud(); ctx.save(); ctx.dirty();
    }
    function landed(m) {
      const p = L.pts[m[1]];
      pops.push({ x: p.x, y: p.y, t: 0 });
      fx.burst(p.x, p.y, { n: ctx.lowFx ? 6 : 16, color: ["#ffcf7a", "#f5a742", "#fff1d0"], speed: 200, life: 0.5, size: 5 });
      ctx.sfx("thud", { pitch: 1.1 });
      if (isOver(B, pegs)) finish();
    }
    function finish() {
      done = true;
      const n = pegCount(pegs), centre = n === 1 && B.gaps.length === 1 && pegs[B.gaps[0]] === 1;
      const prev = best[id];
      const val = centre ? -1 : n;
      if (prev == null || Math.abs(val) < Math.abs(prev) || (val === -1 && prev !== -1)) best[id] = val;
      persist();
      if (n === 1) {
        ctx.badge("one"); if (centre) ctx.badge("centre"); if (id === "cross") ctx.badge("cross");
        if (Object.values(best).filter((v) => Math.abs(v) === 1).length >= 5) ctx.badge("five");
        ctx.sfx("combo");
      } else ctx.sfx("tick");
      const detail = `${B.def.name} · ${hist.length} jumps${hints ? ` · ${hints} hint${hints > 1 ? "s" : ""}` : ""}`;
      ctx.later(() => ctx.end({ won: n === 1, score: n, title: centre ? "Bullseye! One peg, dead centre" : n === 1 ? "One peg left!" : n <= 3 ? `${n} pegs left — so close` : `${n} pegs left`, detail }), 1000);
    }
    function undo() {
      if (done || anim || !hist.length) return;
      const m = hist.pop();
      pegs = pegs.slice(); pegs[m[0]] = 1; pegs[m[1]] = 1; pegs[m[2]] = 0;
      sel = -1; hintM = null; ctx.sfx("flip"); hud(); ctx.save(); ctx.dirty();
    }
    function reset() {
      if (done || anim || !hist.length) return;
      pegs = B.start.slice(); hist = []; sel = -1; hintM = null; ctx.sfx("whoosh"); hud(); ctx.save(); ctx.dirty();
    }
    function hint() {
      if (done || anim) return;
      const m = findHint(B, pegs);
      if (!m) { ctx.toast("No sure one-peg finish found from here. Try another jump or Undo."); ctx.sfx("error"); return; }
      hintM = m; hints++; sel = m[0]; cur = m[2]; ctx.sfx("select"); ctx.save(); ctx.dirty(); // A now jumps
    }
    function press(k) {
      if (k === "undo") undo(); else if (k === "hint") hint(); else if (k === "reset") reset(); else if (k === "boards") toSelect();
    }
    // Tap / A on hole i.
    function act(i) {
      if (done || anim) return;
      if (sel >= 0 && !pegs[i]) {
        const m = findMove(B, pegs, sel, i);
        if (m) return jump(m);
        ctx.sfx("error"); return;
      }
      if (pegs[i]) {
        if (sel === i) { sel = -1; ctx.sfx("click"); return; }
        if (!movesFrom(B, pegs, i).length) { ctx.sfx("error"); ctx.haptic("warn"); sel = -1; return; }
        const ms = movesFrom(B, pegs, i);
        sel = i; ctx.sfx("select");
        return ms;
      }
    }
    const holeAt = (x, y) => { let b = -1, bd = L.S * 0.55; L.pts.forEach((p, i) => { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; b = i; } }); return b; };
    const btnAt = (x, y) => L.btns.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    const cardAt = (x, y) => cards().find((c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
    function moveCursor(dir) {
      const T = targets(), [dx, dy] = DIRV[dir], a = T[cur] || T[0];
      let bi = -1, bs = Infinity;
      T.forEach((p, i) => {
        if (i === cur) return;
        const ex = p.x - a.x, ey = p.y - a.y, main = ex * dx + ey * dy;
        if (main < 4) return;
        const s = main + Math.abs(ex * dy + ey * dx) * 2.2;
        if (s < bs) { bs = s; bi = i; }
      });
      if (bi >= 0) { cur = bi; ctx.sfx("move"); }
      cursorOn = true;
    }

    layout();
    if (scr === "select") cur = selIdx;
    hud();

    /* ---------------------------------------------------------- drawing */
    let grain = null;
    function wood(w, h) {
      if (grain && grain.width === Math.round(w) && grain.height === Math.round(h)) return grain;
      grain = document.createElement("canvas"); grain.width = Math.round(w); grain.height = Math.round(h);
      const b = grain.getContext("2d");
      const gr = b.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "#c98d4e"); gr.addColorStop(0.5, "#b47638"); gr.addColorStop(1, "#9a5f2a");
      b.fillStyle = gr; b.fillRect(0, 0, w, h);
      let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 70; i++) {
        const y0 = rnd() * h, amp = 4 + rnd() * 14, f = 0.004 + rnd() * 0.01;
        b.strokeStyle = rnd() < 0.5 ? "rgba(90,45,15,.18)" : "rgba(255,220,170,.10)"; b.lineWidth = 1 + rnd() * 2.5;
        b.beginPath(); for (let x = 0; x <= w; x += 8) b.lineTo(x, y0 + Math.sin(x * f + i) * amp); b.stroke();
      }
      return grain;
    }
    function boardPath(g, grow = 0) {
      const S = L.S, r = S * 0.56 + grow;
      g.beginPath();
      for (const p of L.pts) {
        if (B.def.hex) { g.moveTo(p.x + r, p.y); g.arc(p.x, p.y, r, 0, TAU); }
        else if (g.roundRect) g.roundRect(p.x - r, p.y - r, r * 2, r * 2, S * 0.22); else g.rect(p.x - r, p.y - r, r * 2, r * 2);
      }
    }
    function peg(g, x, y, r, { lift = 0, glow = null, a = 1 } = {}) {
      g.globalAlpha = a * 0.35; circle(g, x + r * 0.18, y + r * 0.3 + lift * 0.5, r * 0.95, "#2a1406"); g.globalAlpha = a;
      const yy = y - lift;
      const gr = g.createRadialGradient(x - r * 0.35, yy - r * 0.4, r * 0.1, x, yy, r);
      gr.addColorStop(0, "#fff6e0"); gr.addColorStop(0.35, "#f2c46f"); gr.addColorStop(1, "#8a4f12");
      g.fillStyle = gr; g.beginPath(); g.arc(x, yy, r, 0, TAU); g.fill();
      if (glow) { g.strokeStyle = glow; g.lineWidth = Math.max(3, r * 0.16); g.beginPath(); g.arc(x, yy, r + 3, 0, TAU); g.stroke(); }
      circle(g, x - r * 0.33, yy - r * 0.38, r * 0.2, "rgba(255,255,255,.7)");
      g.globalAlpha = 1;
    }
    function hole(g, x, y, r) {
      const gr = g.createRadialGradient(x, y - r * 0.3, r * 0.1, x, y, r);
      gr.addColorStop(0, "#1e0e04"); gr.addColorStop(0.8, "#3b210c"); gr.addColorStop(1, "#7a4a1f");
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      g.strokeStyle = "rgba(255,225,180,.28)"; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, r, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    }
    function button(g, b, on, focus) {
      g.fillStyle = on ? "#f4e2c4" : "rgba(244,226,196,.35)"; rr(g, b.x, b.y, b.w, b.h, 16).fill();
      g.strokeStyle = "#5a3416"; g.lineWidth = 2; rr(g, b.x, b.y, b.w, b.h, 16).stroke();
      text(g, b.l, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: Math.min(26, b.w / 5.2) * big, color: "#3b210c" });
      if (focus) { g.strokeStyle = "#fff"; g.lineWidth = 4; rr(g, b.x - 5, b.y - 5, b.w + 10, b.h + 10, 20).stroke(); }
    }
    function table(g) {
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#2b3a2f"); gr.addColorStop(1, "#16201a");
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    function drawSelect(g, now) {
      text(g, "Choose a board", W / 2, wide ? 40 : 52, { size: 34 * big, color: "#f4e2c4", font: "Georgia, serif" });
      cards().forEach((c) => {
        const b = BOARDS[c.i], P = parse(b), focus = cursorOn ? cur === c.i : hover === c.i;
        g.fillStyle = focus ? "#d39a5a" : "#b47638"; rr(g, c.x, c.y, c.w, c.h, 18).fill();
        g.strokeStyle = focus ? "#fff" : "rgba(60,30,10,.6)"; g.lineWidth = focus ? 4 : 2; rr(g, c.x, c.y, c.w, c.h, 18).stroke();
        const th = c.h - 44, tw = c.w * 0.5;
        const s = Math.min(tw / P.w, th / P.h, 18);
        const ox = c.x + 14 + (tw - s * (P.w - 1)) / 2, oy = c.y + 10 + (th - s * (P.h - 1)) / 2;
        P.holes.forEach((hl, i) => circle(g, ox + hl.x * s, oy + hl.y * s, s * 0.34, P.start[i] ? "#ffe2a8" : "#3b210c"));
        const tx = c.x + c.w * 0.56;
        let fs = Math.min(26, c.w / 9) * big;
        g.font = `700 ${fs}px Georgia, serif`;
        const room = c.x + c.w - tx - 10, tw0 = g.measureText(b.name).width;
        if (tw0 > room) fs *= room / tw0;
        text(g, b.name, tx, c.y + c.h * 0.36, { size: fs, color: "#2a1406", align: "left", font: "Georgia, serif" });
        text(g, `${P.holes.length} holes`, tx, c.y + c.h * 0.36 + 28, { size: 17 * big, color: "#4a2a10", align: "left", weight: 500 });
        const v = best[b.id];
        const badge = v == null ? "" : v === -1 ? "★ Centre" : v === 1 ? "✓ One peg" : `Best: ${v}`;
        if (badge) text(g, badge, tx, c.y + c.h - 24, { size: 18 * big, color: v === -1 ? "#7a1f00" : "#1f4d1f", align: "left" });
        text(g, String(c.i + 1), c.x + c.w - 22, c.y + 24, { size: 16, color: "rgba(42,20,6,.6)" });
      });
    }
    function drawPlay(g, now) {
      const S = L.S, pr = S * 0.36, hr = S * 0.2;
      // title
      text(g, B.def.name, wide ? (W - 300) / 2 : W / 2, wide ? 36 : 40, { size: 32 * big, color: "#f4e2c4", font: "Georgia, serif" });
      text(g, `${pegCount(pegs)} pegs left`, wide ? (W - 300) / 2 : W / 2, wide ? 64 : 76, { size: 18 * big, color: "rgba(244,226,196,.7)", weight: 500 });
      // board
      g.save(); g.translate(4, 8); g.fillStyle = "rgba(0,0,0,.4)"; boardPath(g, 6); g.fill(); g.restore();
      g.save(); boardPath(g, 6); g.clip();
      g.drawImage(wood(W, H), 0, 0, W, H);
      g.restore();
      const targetsOf = sel >= 0 ? movesFrom(B, pegs, sel) : [];
      L.pts.forEach((p, i) => hole(g, p.x, p.y, hr));
      if (B.gaps.length === 1) { const p = L.pts[B.gaps[0]]; g.strokeStyle = "rgba(255,230,160,.35)"; g.lineWidth = 2; g.setLineDash([4, 4]); g.beginPath(); g.arc(p.x, p.y, hr + 6, 0, TAU); g.stroke(); g.setLineDash([]); }
      for (const m of targetsOf) {
        const p = L.pts[m[2]], k = 0.5 + 0.5 * Math.sin(now / 160);
        g.strokeStyle = ctx.pal.good; g.lineWidth = 4; g.globalAlpha = 0.6 + 0.4 * k; g.beginPath(); g.arc(p.x, p.y, hr + 5 + k * 3, 0, TAU); g.stroke(); g.globalAlpha = 1;
        if (ctx.pal.shapes) { g.fillStyle = ctx.pal.good; g.beginPath(); g.arc(p.x, p.y, 5, 0, TAU); g.fill(); }
      }
      if (hintM) { const a = L.pts[hintM[0]], t = L.pts[hintM[2]]; g.strokeStyle = alpha("#ffffff", 0.7); g.lineWidth = 5; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo((a.x + t.x) / 2, (a.y + t.y) / 2 - S * 0.6, t.x, t.y); g.stroke(); g.setLineDash([]); }
      const am = anim ? anim.m : null;
      L.pts.forEach((p, i) => {
        if (!pegs[i] || (am && i === am[2])) return;
        if (drag && drag.moved && i === drag.i) return;
        peg(g, p.x, p.y, pr, { lift: i === sel ? 6 : 0, glow: i === sel ? ctx.pal.info : null });
      });
      for (const q of pops) { const k = q.t / 0.35; peg(g, q.x, q.y - k * 10, pr * (1 + k * 0.5), { a: 1 - k }); }
      if (am) {
        const a = L.pts[am[0]], t = L.pts[am[2]], k = ease.inOut(Math.min(1, anim.t / 0.3));
        const x = a.x + (t.x - a.x) * k, y = a.y + (t.y - a.y) * k;
        peg(g, x, y, pr * (1 + 0.15 * Math.sin(k * Math.PI)), { lift: Math.sin(k * Math.PI) * S * 0.7 });
      }
      if (drag && drag.moved) peg(g, drag.x, drag.y, pr * 1.1, { lift: 10, glow: ctx.pal.info });
      fx.draw(g);
      // cursor
      if (cursorOn && cur < L.pts.length) { const p = L.pts[cur]; g.strokeStyle = "#fff"; g.lineWidth = 3 + Math.sin(now / 120); g.beginPath(); g.arc(p.x, p.y, pr + 9, 0, TAU); g.stroke(); }
      else if (!cursorOn && hover >= 0 && hover < L.pts.length && !drag) { const p = L.pts[hover]; g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, pr + 7, 0, TAU); g.stroke(); }
      const enabled = { undo: hist.length > 0, hint: !done, reset: hist.length > 0, boards: true };
      L.btns.forEach((b, i) => button(g, b, enabled[b.k], cursorOn && cur === L.pts.length + i));
      if (wide) ["Jump a peg over a neighbour", "into an empty hole beyond it."].forEach((l, i) => text(g, l, W - 155, H - 96 + i * 22, { size: 16, color: "rgba(244,226,196,.6)", weight: 500 }));
    }

    return {
      get animating() { return !!anim || pops.length > 0 || fx.list.length > 0 || sel >= 0 || cursorOn || !!hintM; },
      update(dt) {
        if (anim) { anim.t += dt; if (anim.t >= 0.3) { const m = anim.m; anim = null; landed(m); } }
        for (let i = pops.length - 1; i >= 0; i--) { pops[i].t += dt; if (pops[i].t > 0.35) pops.splice(i, 1); }
        fx.update(dt);
      },
      button(b, p, repeat) {
        if (DIRV[b]) { moveCursor(b); return; }
        if (repeat) return;
        if (scr === "select") {
          if (b === "a") { if (!cursorOn) { cursorOn = true; cur = selIdx; return; } startBoard(cur); }
          return;
        }
        if (b === "a") {
          if (!cursorOn) { cursorOn = true; return; }
          if (cur >= L.pts.length) press(L.btns[cur - L.pts.length].k); else act(cur);
        } else if (b === "b") { if (sel >= 0) { sel = -1; hintM = null; ctx.sfx("click"); } else undo(); }
        else if (b === "c") hint();
      },
      key(e) {
        if (scr !== "play") return false;
        const k = e.key.toLowerCase();
        if (k === "u") { undo(); return true; }
        if (k === "h") { hint(); return true; }
        if (k === "n") { toSelect(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (scr === "select") {
          const c = cardAt(x, y);
          if (type === "move" || type === "down") { hover = c ? c.i : -1; cursorOn = false; ctx.dirty(); }
          if (type === "up" && c) startBoard(c.i);
          return;
        }
        const i = holeAt(x, y);
        if (type === "move") { hover = i; if (drag) { drag.x = x; drag.y = y; if (Math.hypot(x - drag.x0, y - drag.y0) > L.S * 0.3) drag.moved = true; } ctx.dirty(); return; }
        if (type === "down") {
          cursorOn = false;
          if (i >= 0 && pegs[i] && !done && !anim && movesFrom(B, pegs, i).length) { drag = { i, x, y, x0: x, y0: y, moved: false }; }
          return;
        }
        if (type === "up") {
          const d = drag; drag = null;
          if (d && d.moved) {
            const m = i >= 0 ? findMove(B, pegs, d.i, i) : null;
            if (m) jump(m); else ctx.sfx("error");
            return;
          }
          const bt = btnAt(x, y);
          if (bt) return press(bt.k);
          if (i >= 0) { cur = i; act(i); }
          else if (sel >= 0) { sel = -1; ctx.dirty(); }
        }
      },
      serialize: () => ({ scr, id, pegs, hist, hints }),
      draw(g) {
        const now = performance.now();
        table(g);
        if (scr === "select") drawSelect(g, now); else drawPlay(g, now);
      },
    };
  },
};
