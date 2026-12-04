// Open Cell — open-cell solitaire rules: 4 open cells, 4 foundations, 8 columns, supermoves,
// safe auto-moves, undo, hints, seeded deals (daily).
import { drawCard, drawSlot, drawFelt, makeFlyer, makeCelebration, cardName } from "../logic/cards.js";
import * as F from "../logic/freecell.js";
import { text, rr, focusRing } from "../lib/draw.js";
import { PALETTES } from "../lib/palette.js";

// Four-colour deck for colour-blind palettes (ctx.pal.shapes): recolours the suit ink of hearts (pal.bad),
// diamonds (blue) and clubs (green) on a cached copy of the shared card bitmap; suit symbols stay.
const INK = [[30, 36, 48], [200, 50, 60]], fourCache = new Map(); // logic/cards.js BLACK / RED
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function deckDrawer(pal) {
  if (!pal || !pal.shapes) return drawCard;
  const to = [null, rgb(pal.bad), rgb(PALETTES.safe.series[4]), rgb(PALETTES.safe.series[2])];
  return (g, c, x, y, w, h, o = {}) => {
    if (!c || !c.up || c.s === 0 || typeof document === "undefined") return drawCard(g, c, x, y, w, h, o);
    const sc = o.scale || 1, pw = Math.max(8, Math.round(w * sc)), ph = Math.max(8, Math.round(h * sc));
    const key = pal.id + cardName(c) + ":" + pw + "x" + ph;
    let bmp = fourCache.get(key);
    if (!bmp) {
      if (fourCache.size > 160) fourCache.clear();
      bmp = document.createElement("canvas"); bmp.width = pw; bmp.height = ph;
      const b = bmp.getContext("2d");
      b.scale(pw / w, ph / h); drawCard(b, c, 0, 0, w, h, o);
      const ink = INK[c.s === 3 ? 0 : 1], t2 = to[c.s], d = b.getImageData(0, 0, pw, ph), a = d.data, m = Math.ceil(pw * 0.02) + 1;
      for (let py = m; py < ph - m; py++) for (let px = m; px < pw - m; px++) {
        const i = (py * pw + px) * 4, t = Math.min(1, (253 - a[i + 1]) / (253 - ink[1]));
        if (t <= 0.02 || Math.abs(255 + (ink[0] - 255) * t - a[i]) > 40 || Math.abs(248 + (ink[2] - 248) * t - a[i + 2]) > 40) continue;
        for (let k = 0; k < 3; k++) a[i + k] = Math.max(0, Math.min(255, Math.round(a[i + k] + (t2[k] - ink[k]) * t)));
      }
      b.putImageData(d, 0, 0); fourCache.set(key, bmp);
    }
    g.drawImage(bmp, x, y, w, h);
  };
}

export default {
  size: (aspect) => {
    if (aspect < 0.9) return [560, Math.round(Math.min(1200, Math.max(760, 560 / aspect)))];
    return [Math.round(Math.min(1500, Math.max(980, 720 * aspect))), 720];
  },
  touch: "none",
  create(ctx, saved) {
    const card = deckDrawer(ctx.pal); // four-colour deck when the palette asks for shapes
    const W = ctx.W, H = ctx.H, portrait = W < H;
    let s = saved?.s || F.deal(ctx.rng);
    const undoStack = saved?.undo || [];
    const flyer = makeFlyer(0.17), party = makeCelebration();
    const BAR = 52, gap = portrait ? 6 : 14;
    const cw = Math.min((W - gap * 9) / 8, portrait ? 999 : (H - BAR - gap * 4) / 4.6, 124), ch = cw * 1.4;
    const x0 = (W - (cw * 8 + gap * 7)) / 2;
    const colX = (i) => x0 + i * (cw + gap);
    const topY = gap + 4, tabY = topY + ch + gap * 1.8;
    let drag = null, held = null, hint = null, hintT = 0, won = false, autoT = 0.25, autoOn = true, secs = Math.floor(ctx.time);
    let cur = { row: 1, col: 0, depth: -1 }, cursorOn = false;
    const scale = () => ctx.canvas.width / W;

    function fanOf(p) {
      const avail = H - BAR - tabY - ch - 6;
      let fu = ch * (portrait ? 0.46 : 0.25);
      if ((p.length - 1) * fu > avail && p.length > 1) fu = avail / (p.length - 1);
      return fu;
    }
    function layout() {
      const out = [];
      s.cells.forEach((c, i) => c && out.push({ c, ref: { t: "cell", i }, idx: 0, x: colX(i), y: topY }));
      s.found.forEach((p, f) => p.forEach((c, i) => out.push({ c, ref: { t: "found", i: f }, idx: i, x: colX(4 + f), y: topY })));
      s.tab.forEach((p, t) => { const fu = fanOf(p); p.forEach((c, i) => out.push({ c, ref: { t: "tab", i: t }, idx: i, x: colX(t), y: tabY + i * fu })); });
      return out;
    }
    const pileRect = (ref) => {
      if (ref.t === "cell") return [colX(ref.i), topY, cw, ch];
      if (ref.t === "found") return [colX(4 + ref.i), topY, cw, ch];
      const p = s.tab[ref.i];
      return [colX(ref.i), tabY, cw, Math.max(ch, (p.length - 1) * fanOf(p) + ch)];
    };
    const sameRef = (a, b) => a && b && a.t === b.t && a.i === b.i;
    const topIdx = (ref) => (ref.t === "tab" ? s.tab[ref.i].length - 1 : ref.t === "found" ? s.found[ref.i].length - 1 : 0);

    function hud() { ctx.hud({ Time: fmt(ctx.time), Moves: s.moves, Cells: F.freeCells(s) }); }
    const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
    function after() {
      hud(); ctx.save(); ctx.dirty(); autoT = 0.22;
      if (F.isWon(s)) celebrate();
    }
    function tryMove(from, idx, to, quiet) {
      const cards = F.cardsAt(s, from, idx);
      if (to.t === "tab" && cards.length > 1 && F.canPick(s, from, idx)) {
        const lim = F.maxMove(s, !s.tab[to.i].length);
        if (cards.length > lim) { if (!quiet) ctx.toast(`You can move ${lim} card${lim === 1 ? "" : "s"} at once now. Free a cell or column.`); ctx.sfx("error"); return false; }
      }
      const before = F.cloneState(s);
      flyer.snap(layout());
      if (!F.move(s, from, idx, to)) { s = before; if (!quiet) { ctx.sfx("error"); ctx.haptic("warn"); } return false; }
      undoStack.push(before); if (undoStack.length > 400) undoStack.shift();
      flyer.start(layout());
      ctx.sfx(to.t === "found" ? "flip" : "card"); hint = null; held = null;
      after();
      return true;
    }
    function autoMove(from, idx) {
      const to = F.autoTarget(s, from, idx);
      if (!to) { ctx.sfx("error"); ctx.haptic("warn"); return false; }
      return tryMove(from, idx, to);
    }
    function undo() {
      if (!undoStack.length || won) return;
      flyer.snap(layout());
      s = undoStack.pop();
      flyer.start(layout());
      held = null; drag = null; autoOn = false; // don't immediately redo auto-moves the player undid
      ctx.sfx("flip"); hud(); ctx.save(); ctx.dirty();
    }
    function findHint() {
      const srcs = [...s.cells.map((c, i) => c && { from: { t: "cell", i }, idx: 0 }).filter(Boolean)];
      s.tab.forEach((p, i) => { for (let k = p.length - 1; k >= 0; k--) { if (!F.canPick(s, { t: "tab", i }, k)) break; srcs.push({ from: { t: "tab", i }, idx: k }); } });
      for (const o of srcs) { const cards = F.cardsAt(s, o.from, o.idx); if (cards.length === 1) for (let f = 0; f < 4; f++) if (F.canDrop(s, cards, { t: "found", i: f })) return { ...o, to: { t: "found", i: f } }; }
      for (const o of srcs) {
        const cards = F.cardsAt(s, o.from, o.idx);
        for (let t = 0; t < 8; t++) if (!(o.from.t === "tab" && o.from.i === t) && s.tab[t].length && F.canDrop(s, cards, { t: "tab", i: t })) return { ...o, to: { t: "tab", i: t } };
      }
      for (const o of srcs) if (o.from.t === "tab") { const e = s.tab.findIndex((p) => !p.length); if (e >= 0 && o.idx > 0 && F.canDrop(s, F.cardsAt(s, o.from, o.idx), { t: "tab", i: e })) return { ...o, to: { t: "tab", i: e } }; }
      const free = s.cells.findIndex((c) => !c);
      if (free >= 0) { const i = s.tab.findIndex((p) => p.length); if (i >= 0) return { from: { t: "tab", i }, idx: s.tab[i].length - 1, to: { t: "cell", i: free } }; }
      return null;
    }
    function showHint() { hint = findHint(); hintT = 2; if (!hint) ctx.toast("No moves left. Undo a few moves and try another way."); ctx.sfx(hint ? "select" : "error"); ctx.dirty(); }
    function celebrate() { won = true; ctx.sfx("win"); party.start(layout(), W, H); ctx.later(() => ctx.end({ won: true, detail: `${s.moves} moves` }), 2600); }

    const btns = () => {
      const list = [{ id: "undo", label: "↶ Undo", on: undoStack.length > 0 }, { id: "hint", label: "Hint", on: true }];
      const bw = portrait ? 120 : 130, total = list.length * bw + 10;
      return list.map((b, i) => ({ ...b, x: W / 2 - total / 2 + i * (bw + 10), y: H - BAR + 8, w: bw, h: BAR - 16 }));
    };
    const btnAt = (x, y) => btns().find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);

    const curRef = () => (cur.row === 0 ? (cur.col < 4 ? { t: "cell", i: cur.col } : { t: "found", i: cur.col - 4 }) : { t: "tab", i: cur.col });
    function curIdx() {
      const ref = curRef();
      if (ref.t !== "tab") return topIdx(ref);
      const p = s.tab[ref.i];
      return cur.depth >= 0 && cur.depth < p.length ? cur.depth : p.length - 1;
    }
    function moveCur(dir) {
      cursorOn = true;
      if (dir === "left" || dir === "right") { cur.col = (cur.col + (dir === "left" ? 7 : 1)) % 8; cur.depth = -1; }
      else if (cur.row === 0) { if (dir === "down") { cur.row = 1; cur.depth = -1; } }
      else {
        const p = s.tab[cur.col], idx = curIdx();
        if (dir === "up") { if (idx > 0 && F.canPick(s, { t: "tab", i: cur.col }, idx - 1)) cur.depth = idx - 1; else cur.row = 0; }
        else if (idx < p.length - 1) cur.depth = idx + 1;
      }
      ctx.sfx("move");
    }
    function actCur() {
      cursorOn = true;
      const ref = curRef(), idx = curIdx();
      if (held) {
        if (sameRef(held.from, ref)) autoMove(held.from, held.idx); else tryMove(held.from, held.idx, ref);
        held = null; cur.depth = -1; return;
      }
      if (F.canPick(s, ref, idx)) { held = { from: ref, idx }; ctx.sfx("select"); } else ctx.sfx("error");
    }
    function hitCard(x, y) {
      const list = layout();
      for (let k = list.length - 1; k >= 0; k--) { const p = list[k]; if (x >= p.x && x <= p.x + cw && y >= p.y && y <= p.y + ch) return p; }
      return null;
    }
    function dropTarget(dx, dy) {
      const refs = [...[0, 1, 2, 3].map((i) => ({ t: "cell", i })), ...[0, 1, 2, 3].map((i) => ({ t: "found", i })), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ t: "tab", i }))];
      let best = null, area = 0;
      for (const r of refs) {
        const [rx, ry, rw, rh] = pileRect(r);
        const ox = Math.min(dx + cw, rx + rw) - Math.max(dx, rx), oy = Math.min(dy + ch, ry + rh) - Math.max(dy, ry);
        if (ox > 0 && oy > 0 && ox * oy > area) { area = ox * oy; best = r; }
      }
      return best;
    }

    hud();
    return {
      get animating() { return !!drag || flyer.active || party.active || hintT > 0 || cursorOn || autoT > 0; },
      update(dt) {
        flyer.update(dt);
        if (party.active) party.update(dt, H);
        if (hintT > 0) { hintT -= dt; if (hintT <= 0) hint = null; }
        if (Math.floor(ctx.time) !== secs && !won) { secs = Math.floor(ctx.time); hud(); }
        if (autoT > 0 && !won && !drag) {
          autoT -= dt;
          if (autoT <= 0) {
            if (!autoOn) { autoOn = true; return; }
            const before = F.cloneState(s);
            flyer.snap(layout());
            const st = F.autoStep(s);
            if (st) { undoStack.push(before); flyer.start(layout()); ctx.sfx("flip", { pitch: 0.8 + st.c.r * 0.04 }); after(); autoT = 0.12; }
          }
        }
      },
      button(b, p, repeat) {
        if (won) return;
        if (["up", "down", "left", "right"].includes(b)) return moveCur(b);
        if (repeat) return;
        if (b === "a") actCur();
        else if (b === "b") autoMove(curRef(), curIdx());
        else if (b === "c") undo();
      },
      key(e) {
        const k = e.key.toLowerCase();
        if (k === "u" || (k === "z" && (e.ctrlKey || e.metaKey))) { undo(); return true; }
        if (k === "h") { showHint(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (won) return;
        if (type === "down") {
          cursorOn = false; held = null;
          const b = btnAt(x, y);
          if (b) { drag = { btn: b }; return; }
          const hit = hitCard(x, y);
          if (hit && F.canPick(s, hit.ref, hit.idx)) drag = { from: hit.ref, idx: hit.idx, ox: x - hit.x, oy: y - hit.y, x0: x, y0: y, x, y, moved: false };
          else if (hit) ctx.sfx("error");
        } else if (type === "move" && drag && drag.from) {
          drag.x = x; drag.y = y;
          if (Math.hypot(x - drag.x0, y - drag.y0) > 6) drag.moved = true;
        } else if (type === "up" && drag) {
          const d = drag; drag = null;
          if (d.btn) { if (btnAt(x, y) === d.btn) { if (d.btn.id === "undo") undo(); else showHint(); } ctx.dirty(); return; }
          if (!d.moved) { autoMove(d.from, d.idx); return; }
          const dx = x - d.ox, dy = y - d.oy;
          const fu = d.from.t === "tab" ? fanOf(s.tab[d.from.i]) : 0;
          const to = dropTarget(dx, dy);
          const cards = F.cardsAt(s, d.from, d.idx);
          if (to && !sameRef(to, d.from)) {
            const before = F.cloneState(s);
            flyer.snap(cards.map((c, i) => ({ c, x: dx, y: dy + i * fu })));
            if (tryMoveDrop(d.from, d.idx, to, before)) { ctx.dirty(); return; }
          }
          flyer.snap(cards.map((c, i) => ({ c, x: dx, y: dy + i * fu })));
          flyer.start(layout()); ctx.sfx("error"); ctx.dirty();
        }
      },
      serialize: () => ({ s, undo: undoStack.slice(-60) }),
      draw(g) {
        drawFelt(g, W, H, "#1d4f6b");
        const sc = scale(), t = performance.now() / 1000;
        for (let i = 0; i < 4; i++) drawSlot(g, colX(i), topY, cw, ch, "");
        for (let f = 0; f < 4; f++) drawSlot(g, colX(4 + f), topY, cw, ch, "A");
        for (let i = 0; i < 8; i++) drawSlot(g, colX(i), tabY, cw, ch, "");
        if (party.active) { party.draw(g, cw, ch, sc); return; }
        const list = layout();
        const dragging = drag && drag.from && drag.moved ? F.cardsAt(s, drag.from, drag.idx).map(cardName) : [];
        const lifted = held ? F.cardsAt(s, held.from, held.idx).map(cardName) : [];
        const flying = [];
        for (const p of list) {
          const n = cardName(p.c);
          if (dragging.includes(n)) continue;
          const [fx, fy, fl] = flyer.at(p.c, p.x, p.y);
          if (fl) { flying.push([p, fx, fy]); continue; }
          const up = lifted.includes(n) ? -8 : 0;
          card(g, p.c, fx, fy + up, cw, ch, { scale: sc });
          if (up) { g.strokeStyle = "#ffd23f"; g.lineWidth = 3; rr(g, fx, fy + up, cw, ch, cw * 0.09).stroke(); }
        }
        for (const [p, fx, fy] of flying) card(g, p.c, fx, fy, cw, ch, { scale: sc });
        if (dragging.length) {
          const cards = F.cardsAt(s, drag.from, drag.idx), fu = drag.from.t === "tab" ? fanOf(s.tab[drag.from.i]) : 0;
          g.save(); g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 18; g.shadowOffsetY = 8;
          cards.forEach((c, i) => card(g, c, drag.x - drag.ox, drag.y - drag.oy + i * fu, cw, ch, { scale: sc }));
          g.restore();
        }
        if (hint) {
          g.strokeStyle = `rgba(255,210,63,${0.5 + Math.sin(t * 8) * 0.4})`; g.lineWidth = 4;
          const p = list.find((q) => sameRef(q.ref, hint.from) && q.idx === hint.idx);
          if (p) rr(g, p.x - 3, p.y - 3, cw + 6, ch + 6, 10).stroke();
          const [rx, ry, , rh] = pileRect(hint.to);
          g.setLineDash([8, 6]); rr(g, rx - 3, ry - 3 + (hint.to.t === "tab" ? Math.max(0, rh - ch) : 0), cw + 6, ch + 6, 10).stroke(); g.setLineDash([]);
        }
        if (cursorOn) {
          const ref = curRef(), idx = curIdx();
          const p = list.find((q) => sameRef(q.ref, ref) && q.idx === idx);
          const [rx, ry] = pileRect(ref);
          focusRing(g, (p ? p.x : rx) - 5, (p ? p.y : ry) - 5, cw + 10, ch + 10, held ? "#ffd23f" : "#fff", t, 10);
        }
        for (const b of btns()) {
          g.fillStyle = b.on ? "rgba(0,0,0,.4)" : "rgba(0,0,0,.18)"; rr(g, b.x, b.y, b.w, b.h, b.h / 2).fill();
          text(g, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: 16, color: b.on ? "#fff" : "rgba(255,255,255,.4)" });
        }
        const lim = F.maxMove(s);
        text(g, `Move up to ${lim} card${lim === 1 ? "" : "s"}`, portrait ? 12 : x0, H - BAR / 2, { size: 13, color: "rgba(255,255,255,.55)", align: "left", weight: 600 });
      },
    };
    function tryMoveDrop(from, idx, to, before) {
      const cards = F.cardsAt(s, from, idx);
      if (to.t === "tab" && cards.length > 1) {
        const lim = F.maxMove(s, !s.tab[to.i].length);
        if (cards.length > lim) { ctx.toast(`You can move ${lim} card${lim === 1 ? "" : "s"} at once now.`); return false; }
      }
      if (!F.move(s, from, idx, to)) return false;
      undoStack.push(before); if (undoStack.length > 400) undoStack.shift();
      flyer.start(layout());
      ctx.sfx(to.t === "found" ? "flip" : "card"); hint = null;
      after();
      return true;
    }
  },
};
