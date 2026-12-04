// Hexfuse — slide every gem on a hexagonal board in one of six directions; equal gems
// fuse into the next rank. Prisms fuse with anything once; cracked gems are frozen
// until two fusions happen next to them.
import * as H from "../logic/hexfuse.js";
import { text, rr, particles, shaker, ease, lerp, TAU, shade, alpha } from "../lib/draw.js";

import { V } from "../lib/safe.js";
const RADII = [2, 2, 3];
const OPTS = [{ prisms: true, prismRate: 0.07, cracks: false }, { prisms: true, prismRate: 0.045, cracks: true }, { prisms: true, prismRate: 0.045, cracks: true }];
const RANK = ["#4dabf7", "#38d9a9", "#94d82d", "#fcc419", "#ff922b", "#ff6b6b", "#f06595", "#cc5de8", "#845ef7", "#5c7cfa", "#22b8cf", "#e9ecef"];
const rankColor = (v) => RANK[(Math.max(1, v) - 1) % RANK.length];
const SQ3 = Math.sqrt(3);
const UNDOS = 3;

export default {
  size: (aspect) => (aspect > 1.15 ? [Math.round(Math.min(1300, Math.max(1000, 760 * aspect))), 760] : [640, Math.round(Math.min(1300, Math.max(940, 640 / aspect)))]),
  touch: "none",
  // A restored save is checked before create() (lib/safe.js): the board radius must be this difficulty's.
  validate(s, ctx) {
    const r = RADII[ctx.diff] ?? 2, cells = 3 * r * (r + 1) + 1;
    const tile = (t) => t === null || (V.obj(t) && V.int(t.id, 0, 1e9) && typeof t.k === "string" && t.k.length < 8 && V.int(t.v, 0, 64));
    const ok = (st) => V.obj(st) && st.radius === r && V.arr(st.tiles, cells, cells) && st.tiles.every(tile) && V.int(st.nextId, 0, 1e9) && V.num(st.score, 0, 1e12);
    return ok(s.st) && V.arr(s.undo ?? [], 0, 50) && (s.undo ?? []).every(ok) && V.int(s.undosLeft ?? 0, 0, 99) && V.int(s.aim ?? 0, 0, 999);
  },
  create(ctx, saved) {
    const W = ctx.W, Hh = ctx.H, wide = W > Hh;
    const opts = OPTS[ctx.diff] || OPTS[1];
    const radius = RADII[ctx.diff] ?? 2;
    const board = H.makeBoard(radius);
    let st = saved?.st || H.newGame(radius, ctx.seed, opts);
    let undo = saved?.undo || [];
    let undosLeft = saved?.undosLeft ?? UNDOS;
    let aim = saved?.aim ?? 0; // index into H.RING (remote aim)
    let done = false, anim = null, hintT = saved ? 99 : 0, lastDir = null, pressFx = null;
    const fx = particles(ctx.lowFx ? 60 : 400), shake = shaker();
    const big = ctx.bigUI ? 1.12 : 1;

    /* ------------------------------------------------------------ layout */
    let bcx, bcy, S, ringX, ringY, ringR, panelX, panelY;
    const PR = SQ3 * radius + 1.3; // plate radius in cell units (pointy-top outline)
    {
      const fit = (aw, ah) => Math.min((aw - 70) / (SQ3 * PR), (ah - 70) / (2 * PR));
      if (wide) {
        const availW = W * 0.64, availH = Hh - 10;
        S = fit(availW, availH);
        bcx = W * 0.37; bcy = Hh / 2;
        ringX = W * 0.81; ringY = Hh * 0.64; ringR = Math.min(140, W * 0.11) * big;
        panelX = ringX; panelY = Hh * 0.2;
      } else {
        ringR = Math.min(150, Hh * 0.115) * big;
        const ringSpace = ringR * 2 + 60;
        const availW = W - 10, availH = Hh - ringSpace - 90;
        S = fit(availW, availH);
        bcx = W / 2; bcy = 80 + (2 * PR * S + 70) / 2;
        ringX = W / 2; ringY = Math.min(Hh - ringR - 40, bcy + PR * S + 40 + ringR + (Hh - (bcy + PR * S + 40 + ringR * 2 + 40)) * 0.4);
        panelX = W / 2; panelY = 42;
      }
    }
    const cellXY = (i) => { const c = board.cells[i]; return [bcx + S * 1.5 * c.q, bcy + S * SQ3 * (c.r + c.q / 2)]; };
    const ringIn = ringR * 0.38;

    /* ------------------------------------------------------------- state */
    const hud = () => ctx.hud({ Score: st.score.toLocaleString(), Rank: st.best, Undo: undosLeft });
    hud();
    const snapshot = () => JSON.parse(JSON.stringify(st));

    function move(dirId, from = "key") {
      if (done) return;
      if (anim) finishAnim();
      const before = snapshot();
      const p = H.play(st, dirId, opts);
      lastDir = dirId;
      pressFx = { dir: dirId, t: 0 };
      if (!p) { ctx.sfx("error", { vol: 0.4 }); ctx.haptic("warn"); shake.add(3); bump = { dir: dirId, t: 0 }; return; }
      undo.push(before); if (undo.length > UNDOS) undo.shift();
      const prevTiles = st.tiles;
      st = p.state;
      startAnim(prevTiles, p.result, p.spawned);
      hintT = Math.max(hintT, 0) + 1;
      if (p.result.fusions.length) {
        const top = Math.max(...p.result.fusions.map((f) => f.v));
        ctx.sfx(p.result.fusions.length > 1 ? "combo" : "match", { pitch: 0.8 + top * 0.06 });
        ctx.haptic("tap");
        if (top >= 8) shake.add(4);
      } else ctx.sfx("move", { pitch: 0.9 + H.DIR_INDEX[dirId] * 0.04 });
      if (p.result.freed.length || p.result.fusions.some((f) => f.crack)) ctx.sfx("break");
      if (st.best >= 8) ctx.badge("r8");
      if (st.best >= 10) ctx.badge("r10");
      if (st.cracksBroken >= 5) ctx.badge("thaw");
      hud();
      void from;
      if (!H.canMove(board, st.tiles)) {
        done = true;
        ctx.save();
        ctx.later(() => { ctx.sfx("lose"); }, 400);
        ctx.later(() => ctx.end({ score: st.score, title: "No moves left", detail: `Top rank ${st.best} · ${st.moves} slides${st.cracksBroken ? ` · ${st.cracksBroken} cracked gems freed` : ""}` }), 1300);
      } else ctx.save();
    }
    let bump = null;
    function doUndo() {
      if (done || !undo.length || undosLeft <= 0) { ctx.sfx("error", { vol: 0.4 }); return; }
      if (anim) finishAnim();
      st = undo.pop(); undosLeft--;
      ctx.sfx("whoosh"); hud(); ctx.save();
      ctx.toast(undosLeft ? `Undone · ${undosLeft} undo${undosLeft > 1 ? "s" : ""} left` : "Undone · that was your last undo");
    }

    /* --------------------------------------------------------- animation */
    function startAnim(prev, res, spawned) {
      const movers = new Map();
      for (const m of res.moves) movers.set(m.id, m);
      anim = { t: 0, slide: 0.12, pop: 0.2, prev, movers, fusedAt: new Set(res.fusions.map((f) => f.at)), freed: new Set(res.freed), spawn: spawned ? spawned.cell : -1, burst: false, res };
    }
    function finishAnim() { if (anim && !anim.burst) burstFx(anim); anim = null; }
    function burstFx(a) {
      a.burst = true;
      for (const f of a.res.fusions) {
        const [x, y] = cellXY(f.at);
        const col = rankColor(f.v);
        fx.burst(x, y, { n: ctx.lowFx ? 6 : 14 + f.v * 2, color: [col, "#fff", shade(col, 0.4)], speed: 120 + f.v * 12, life: 0.55, size: 4 });
        if (f.prism && !ctx.lowFx) fx.burst(x, y, { n: 18, color: ["#ff6b6b", "#fcc419", "#38d9a9", "#4dabf7", "#cc5de8"], speed: 220, life: 0.7, size: 3 });
      }
      for (const c of a.res.freed) { const [x, y] = cellXY(c); fx.burst(x, y, { n: ctx.lowFx ? 6 : 22, color: ["#dfe7ef", "#9fb3c8", "#fff"], speed: 180, life: 0.6, size: 4, gravity: 300 }); }
    }

    /* ------------------------------------------------------------- input */
    const wedgeAt = (x, y) => {
      const dx = x - ringX, dy = y - ringY, d = Math.hypot(dx, dy);
      if (d > ringR * 1.08) return null;
      if (d < ringIn) return "undo";
      return H.dirFromAngle(Math.atan2(dy, dx) * 180 / Math.PI);
    };
    let swipe = null;
    function pointer(type, x, y) {
      if (type === "down") {
        const w = wedgeAt(x, y);
        if (w === "undo") { doUndo(); return; }
        if (w) { aim = H.RING.indexOf(w); move(w, "ring"); return; }
        swipe = { x, y, t: performance.now() };
      } else if (type === "up" && swipe) {
        const dx = x - swipe.x, dy = y - swipe.y;
        if (Math.hypot(dx, dy) > Math.min(W, Hh) * 0.05 && performance.now() - swipe.t < 900) {
          const d = H.dirFromAngle(Math.atan2(dy, dx) * 180 / Math.PI);
          aim = H.RING.indexOf(d);
          move(d, "swipe");
        }
        swipe = null;
      }
    }
    function button(b, p, repeat) {
      if (done) return;
      if (b === "up" && !repeat) move("n");
      else if (b === "down" && !repeat) move("s");
      else if (b === "left") { aim = (aim + 5) % 6; ctx.sfx("tick"); }
      else if (b === "right") { aim = (aim + 1) % 6; ctx.sfx("tick"); }
      else if (b === "a" && !repeat) move(H.RING[aim]);
      else if (b === "b" && !repeat) doUndo();
      else if (b === "c" && !repeat) { aim = (aim + 3) % 6; ctx.sfx("tick"); }
    }
    function key(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) { if ((e.key === "z" || e.key === "Z") && !e.altKey) { doUndo(); return true; } return false; }
      const k = (e.key || "").toLowerCase();
      const d = H.DIRS.find((x) => x.key === k);
      if (d) { if (!e.repeat) { aim = H.RING.indexOf(d.id); move(d.id); } return true; }
      if (k === "u") { doUndo(); return true; }
      return false;
    }

    /* -------------------------------------------------------------- draw */
    function hexPath(g, x, y, s, rot = 0) {
      g.beginPath();
      for (let k = 0; k < 6; k++) { const a = rot + k * Math.PI / 3; const px = x + s * Math.cos(a), py = y + s * Math.sin(a); k ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.closePath();
    }
    function drawTile(g, t, x, y, scale, time) {
      const s = S * 0.86 * scale;
      if (s <= 1) return;
      if (t.k === "p") {
        // prism: a rotating rainbow crystal
        const grd = g.createConicGradient ? g.createConicGradient(time * 1.4, x, y) : null;
        if (grd) { ["#ff6b6b", "#fcc419", "#94d82d", "#22b8cf", "#845ef7", "#f06595", "#ff6b6b"].forEach((c, i, a) => grd.addColorStop(i / (a.length - 1), c)); }
        if (!ctx.lowFx) { g.save(); g.shadowColor = "rgba(255,255,255,.7)"; g.shadowBlur = 18; }
        g.fillStyle = grd || "#cc5de8"; hexPath(g, x, y, s); g.fill();
        if (!ctx.lowFx) g.restore();
        g.fillStyle = "rgba(255,255,255,.28)"; hexPath(g, x, y, s * 0.62, time * 0.6); g.fill();
        g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 2.5; hexPath(g, x, y, s * 0.62, time * 0.6); g.stroke();
        star(g, x, y, s * 0.34, "#fff");
        return;
      }
      const col = rankColor(t.v);
      const frozen = t.k === "c";
      if (!ctx.lowFx && !frozen) { g.save(); g.shadowColor = alpha(col, 0.75); g.shadowBlur = 10 + Math.min(t.v, 10) * 2; }
      const grd = g.createLinearGradient(x, y - s, x, y + s);
      grd.addColorStop(0, shade(col, frozen ? -0.25 : 0.35)); grd.addColorStop(0.55, frozen ? shade(col, -0.45) : col); grd.addColorStop(1, shade(col, frozen ? -0.65 : -0.35));
      g.fillStyle = grd; hexPath(g, x, y, s); g.fill();
      if (!ctx.lowFx && !frozen) g.restore();
      // facets
      g.fillStyle = "rgba(255,255,255,.22)";
      g.beginPath(); g.moveTo(x - s, y); g.lineTo(x - s / 2, y - s * SQ3 / 2); g.lineTo(x + s / 2, y - s * SQ3 / 2); g.lineTo(x + s * 0.55, y - s * 0.35); g.lineTo(x - s * 0.55, y - s * 0.35); g.closePath(); g.fill();
      g.fillStyle = "rgba(0,0,0,.18)";
      g.beginPath(); g.moveTo(x + s, y); g.lineTo(x + s / 2, y + s * SQ3 / 2); g.lineTo(x - s / 2, y + s * SQ3 / 2); g.lineTo(x - s * 0.55, y + s * 0.4); g.lineTo(x + s * 0.55, y + s * 0.4); g.closePath(); g.fill();
      g.strokeStyle = shade(col, 0.55); g.lineWidth = 2; hexPath(g, x, y, s * 0.97); g.stroke();
      // rank pips around the rim (up to 6, a second gold ring for ranks 7-12)
      const n = ((t.v - 1) % 6) + 1, gold = t.v > 6;
      for (let k = 0; k < n; k++) {
        const a = -Math.PI / 2 + k * TAU / 6;
        const px = x + Math.cos(a) * s * 0.66, py = y + Math.sin(a) * s * 0.66;
        g.fillStyle = gold ? "#fff3bf" : "rgba(255,255,255,.92)";
        g.beginPath(); g.arc(px, py, s * 0.085, 0, TAU); g.fill();
        if (gold) { g.strokeStyle = "#e8a600"; g.lineWidth = 1.5; g.stroke(); }
      }
      text(g, String(t.v), x, y + s * 0.05, { size: s * 0.62, color: frozen ? "rgba(255,255,255,.7)" : "#fff", weight: 800, shadow: "rgba(0,0,0,.35)" });
      if (frozen) {
        g.strokeStyle = "rgba(230,240,255,.85)"; g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x - s * 0.7, y - s * 0.2); g.lineTo(x - s * 0.25, y - s * 0.05); g.lineTo(x - s * 0.35, y + s * 0.35); g.lineTo(x + s * 0.1, y + s * 0.6);
        g.moveTo(x + s * 0.3, y - s * 0.75); g.lineTo(x + s * 0.15, y - s * 0.3); g.lineTo(x + s * 0.6, y - s * 0.05);
        if (t.h <= 1) { g.moveTo(x - s * 0.25, y - s * 0.05); g.lineTo(x + s * 0.15, y - s * 0.3); g.moveTo(x + s * 0.6, y - s * 0.05); g.lineTo(x + s * 0.8, y + s * 0.3); }
        g.stroke();
        g.fillStyle = "rgba(200,225,255,.18)"; hexPath(g, x, y, s); g.fill();
        // hits left
        for (let k = 0; k < t.h; k++) { g.fillStyle = "#dbe9ff"; rr(g, x - 13 + k * 15, y + s * 0.62, 11, 5, 2).fill(); }
      }
    }
    function star(g, x, y, r, col) {
      g.fillStyle = col; g.beginPath();
      for (let k = 0; k < 8; k++) { const a = -Math.PI / 2 + k * Math.PI / 4, rr2 = k % 2 ? r * 0.38 : r; k ? g.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2) : g.moveTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); }
      g.closePath(); g.fill();
    }
    function arrow(g, x, y, ang, len, col, w = 10) {
      g.save(); g.translate(x, y); g.rotate(ang);
      g.fillStyle = col;
      g.beginPath(); g.moveTo(len / 2, 0); g.lineTo(-len / 2, -w); g.lineTo(-len / 3, 0); g.lineTo(-len / 2, w); g.closePath(); g.fill();
      g.restore();
    }

    function draw(g) {
      const time = performance.now() / 1000;
      // background
      const bg = g.createRadialGradient(bcx, bcy, 40, bcx, bcy, Math.max(W, Hh));
      bg.addColorStop(0, "#1d1640"); bg.addColorStop(0.55, "#0f0c26"); bg.addColorStop(1, "#070614");
      g.fillStyle = bg; g.fillRect(0, 0, W, Hh);
      if (!ctx.lowFx) {
        g.fillStyle = "rgba(255,255,255,.05)";
        for (let k = 0; k < 40; k++) { const x = (k * 197.3) % W, y = (k * 311.7 + time * (6 + (k % 5) * 3)) % Hh; g.beginPath(); g.arc(x, Hh - y, 1 + (k % 3), 0, TAU); g.fill(); }
      }
      g.save();
      shake.apply(g);
      // board plate
      const plate = S * PR, PROT = Math.PI / 6;
      g.fillStyle = "rgba(0,0,0,.35)"; hexPath(g, bcx, bcy + 8, plate, PROT); g.fill();
      const pg = g.createLinearGradient(bcx, bcy - plate, bcx, bcy + plate);
      pg.addColorStop(0, "#2d2560"); pg.addColorStop(1, "#16123a");
      g.fillStyle = pg; hexPath(g, bcx, bcy, plate, PROT); g.fill();
      g.strokeStyle = "rgba(160,140,255,.35)"; g.lineWidth = 3; hexPath(g, bcx, bcy, plate, PROT); g.stroke();
      // sockets
      for (let i = 0; i < board.size; i++) {
        const [x, y] = cellXY(i);
        g.fillStyle = "rgba(8,6,24,.55)"; hexPath(g, x, y, S * 0.9); g.fill();
        g.strokeStyle = "rgba(140,120,255,.12)"; g.lineWidth = 1.5; g.stroke();
      }
      // aim / last move indicator on the board rim
      const aimDir = H.DIRS[H.DIR_INDEX[H.RING[aim]]];
      {
        const a = aimDir.ang * Math.PI / 180, rd = plate + 16;
        g.globalAlpha = 0.55 + Math.sin(time * 4) * 0.2;
        arrow(g, bcx + Math.cos(a) * rd, bcy + Math.sin(a) * rd, a, 26, "#b9a8ff", 9);
        g.globalAlpha = 1;
      }
      // tiles
      if (anim) {
        const k = Math.min(1, anim.t / anim.slide), e = ease.out(k);
        if (k < 1) {
          // phase 1: old tiles sliding
          anim.prev.forEach((t, i) => {
            if (!t) return;
            const m = anim.movers.get(t.id);
            let [x, y] = cellXY(i);
            if (m) { const [tx, ty] = cellXY(m.to); x = lerp(x, tx, e); y = lerp(y, ty, e); }
            drawTile(g, t, x, y, 1, time);
          });
        } else {
          if (!anim.burst) burstFx(anim);
          const pk = Math.min(1, (anim.t - anim.slide) / anim.pop);
          st.tiles.forEach((t, i) => {
            if (!t) return;
            const [x, y] = cellXY(i);
            let sc = 1;
            if (anim.fusedAt.has(i) || anim.freed.has(i)) sc = 1 + Math.sin(pk * Math.PI) * 0.22;
            if (i === anim.spawn) sc = ease.back(pk);
            drawTile(g, t, x, y, sc, time);
          });
        }
      } else st.tiles.forEach((t, i) => { if (t) { const [x, y] = cellXY(i); drawTile(g, t, x, y, 1, time); } });
      fx.draw(g);
      g.restore();

      // control ring
      drawRing(g, time);
      // score panel
      const pX = panelX, pY = panelY;
      if (wide) {
        text(g, "SCORE", pX, pY - 26, { size: 15, color: "rgba(200,190,255,.7)", weight: 700 });
        text(g, st.score.toLocaleString(), pX, pY + 10, { size: 46, color: "#fff", weight: 800 });
        text(g, `Top rank ${st.best}`, pX, pY + 52, { size: 18, color: rankColor(st.best), weight: 700 });
        if (ctx.beat != null) text(g, `Beat ${ctx.beat.toLocaleString()}`, pX, pY + 80, { size: 15, color: st.score > ctx.beat ? "#8ce99a" : "rgba(220,210,255,.7)" });
      } else {
        text(g, st.score.toLocaleString(), pX - 70, pY, { size: 34, color: "#fff", weight: 800, align: "right" });
        text(g, "score", pX - 62, pY + 4, { size: 14, color: "rgba(200,190,255,.7)", align: "left" });
        text(g, `rank ${st.best}`, pX + 80, pY, { size: 20, color: rankColor(st.best), weight: 800, align: "left" });
        if (ctx.beat != null) text(g, `beat ${ctx.beat.toLocaleString()}`, pX, pY + 30, { size: 13, color: st.score > ctx.beat ? "#8ce99a" : "rgba(220,210,255,.6)" });
      }
      // tutorial hint for the first moves
      if (hintT < 3 && !done) {
        const msg = ctx.tv ? "↑ ↓ slide · ← → aim · A slide aimed way · B undo" : wide ? "Swipe, tap the ring, or press Q W E / A S D to slide every gem" : "Swipe the board or tap the ring to slide every gem";
        const msg2 = "Equal gems fuse into the next rank · ✦ fuses with any gem";
        if (wide) {
          const lines = ctx.tv ? ["↑ ↓ slide up / down", "← → aim · A slide the aimed way", "B undo · C flip aim"] : ["Swipe the board, tap the ring,", "or press Q W E / A S D", "to slide every gem at once."];
          lines.push("Equal gems fuse · ✦ prisms fuse with anything");
          lines.forEach((l, i) => text(g, l, panelX, panelY + 112 + i * 24, { size: 16, color: i === lines.length - 1 ? "rgba(230,225,255,.6)" : "rgba(230,225,255,.85)", weight: 600 }));
        } else {
          text(g, msg, W / 2, Math.min(Hh - 14, ringY + ringR + 28), { size: 15, color: "rgba(230,225,255,.85)", weight: 600 });
          text(g, msg2, W / 2, bcy + PR * S + 26, { size: 14, color: "rgba(230,225,255,.6)", weight: 600 });
        }
      }
    }
    function drawRing(g, time) {
      const cx = ringX, cy = ringY;
      g.fillStyle = "rgba(0,0,0,.3)"; g.beginPath(); g.arc(cx, cy + 6, ringR + 6, 0, TAU); g.fill();
      for (let k = 0; k < 6; k++) {
        const d = H.DIRS.find((x) => x.id === H.RING[k]);
        const a = d.ang * Math.PI / 180, a0 = a - Math.PI / 6 + 0.04, a1 = a + Math.PI / 6 - 0.04;
        const hot = k === aim;
        const flash = pressFx && pressFx.dir === d.id ? Math.max(0, 1 - pressFx.t * 4) : 0;
        const grd = g.createRadialGradient(cx, cy, ringIn, cx, cy, ringR);
        grd.addColorStop(0, hot ? "#5a47c7" : "#2a2358"); grd.addColorStop(1, hot ? "#7b66ff" : "#3a3175");
        g.fillStyle = grd;
        g.beginPath(); g.arc(cx, cy, ringR, a0, a1); g.arc(cx, cy, ringIn + 4, a1, a0, true); g.closePath(); g.fill();
        if (flash) { g.fillStyle = `rgba(255,255,255,${flash * 0.45})`; g.fill(); }
        g.strokeStyle = hot ? "rgba(220,210,255,.9)" : "rgba(160,140,255,.35)"; g.lineWidth = hot ? 2.5 : 1.5; g.stroke();
        const mx = cx + Math.cos(a) * (ringR * 0.7), my = cy + Math.sin(a) * (ringR * 0.7);
        arrow(g, mx, my, a, ringR * 0.26, hot ? "#fff" : "rgba(230,225,255,.85)", ringR * 0.09);
        if (!ctx.tv) text(g, d.key.toUpperCase(), cx + Math.cos(a) * (ringR * 0.88), cy + Math.sin(a) * (ringR * 0.88), { size: 12, color: "rgba(230,225,255,.5)", weight: 700 });
      }
      // undo in the middle
      const can = undo.length && undosLeft > 0 && !done;
      g.fillStyle = can ? "#3b2f7a" : "#221c46"; g.beginPath(); g.arc(cx, cy, ringIn - 2, 0, TAU); g.fill();
      g.strokeStyle = "rgba(160,140,255,.5)"; g.lineWidth = 2; g.stroke();
      g.strokeStyle = can ? "#fff" : "rgba(255,255,255,.3)"; g.lineWidth = 3.5;
      g.beginPath(); g.arc(cx, cy - 4, ringIn * 0.36, Math.PI * 1.1, Math.PI * 2.3); g.stroke();
      arrow(g, cx - ringIn * 0.36 * 0.9, cy - 4 - ringIn * 0.36 * 0.4, Math.PI * 0.55, 12, can ? "#fff" : "rgba(255,255,255,.3)", 6);
      text(g, String(undosLeft), cx, cy + ringIn * 0.45, { size: 13, color: can ? "#d0c8ff" : "rgba(255,255,255,.3)", weight: 800 });
      void time;
    }

    return {
      get animating() { return true; },
      update(dt) {
        if (anim) { anim.t += dt; if (anim.t >= anim.slide + anim.pop) finishAnim(); }
        if (pressFx) { pressFx.t += dt; if (pressFx.t > 0.4) pressFx = null; }
        if (bump) { bump.t += dt; if (bump.t > 0.3) bump = null; }
        fx.update(dt); shake.update(dt);
        if (done && !ctx.lowFx && Math.random() < 0.15) { const i = Math.floor(Math.random() * board.size); const [x, y] = cellXY(i); fx.burst(x, y, { n: 4, color: ["#b9a8ff", "#fff"], speed: 60, life: 0.6 }); }
      },
      button, pointer, key, draw,
      serialize: () => ({ st, undo, undosLeft, aim }),
      // test hooks
      get state() { return st; },
      move: (d) => move(d),
      get done() { return done; },
    };
  },
};
