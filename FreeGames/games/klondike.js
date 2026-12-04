// Klondike solitaire — drag & drop, tap to auto-move, keyboard/controller cursor,
// undo, hints, auto-finish, seeded deals (daily), draw 1 or 3.
import { drawCard, drawSlot, drawFelt, makeFlyer, makeCelebration, cardName } from "../logic/cards.js";
import * as K from "../logic/klondike.js";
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
    let s = saved?.s || K.deal(ctx.rng, ctx.diff === 1 ? 3 : 1);
    const undoStack = saved?.undo || [];
    const flyer = makeFlyer(0.18), party = makeCelebration();
    const BAR = 52;
    const gap = portrait ? 8 : 14;
    const cw = Math.min((W - gap * 8) / 7, portrait ? 999 : (H - BAR - gap * 4) / 4.4, 132), ch = cw * 1.4;
    const x0 = (W - (cw * 7 + gap * 6)) / 2;
    const colX = (i) => x0 + i * (cw + gap);
    const topY = gap + 4, tabY = topY + ch + gap * 1.6;
    let drag = null, held = null, hint = null, hintT = 0, won = false, autoT = 0, finishing = false, lastTap = 0;
    let cur = { row: 1, col: 0, depth: -1 }, cursorOn = false, secs = Math.floor(ctx.time);
    const scale = () => ctx.canvas.width / W;

    /* ------------------------------------------------------- layout */
    function fan(p) {
      const avail = H - BAR - tabY - ch - 6;
      let fd = ch * (portrait ? 0.15 : 0.11), fu = ch * (portrait ? 0.44 : 0.26);
      const need = p.reduce((a, c, i) => a + (i < p.length - 1 ? (c.up ? fu : fd) : 0), 0);
      if (need > avail && need > 0) { const k = avail / need; fd *= k; fu *= k; }
      return [fd, fu];
    }
    function layout() {
      const out = [];
      s.stock.forEach((c, i) => out.push({ c, ref: { t: "stock" }, idx: i, x: colX(0) - Math.min(i, 3) * 0.6, y: topY - Math.min(i, 3) * 0.6 }));
      const wn = s.waste.length, show = s.draw === 3 ? 3 : 1;
      s.waste.forEach((c, i) => { const k = Math.max(0, i - (wn - show)); out.push({ c, ref: { t: "waste" }, idx: i, x: colX(1) + (i >= wn - show ? k * cw * 0.26 : 0), y: topY }); });
      s.found.forEach((p, f) => p.forEach((c, i) => out.push({ c, ref: { t: "found", i: f }, idx: i, x: colX(3 + f), y: topY })));
      s.tab.forEach((p, t) => { const [fd, fu] = fan(p); let y = tabY; p.forEach((c, i) => { out.push({ c, ref: { t: "tab", i: t }, idx: i, x: colX(t), y }); y += c.up ? fu : fd; }); });
      return out;
    }
    const pileRect = (ref) => {
      if (ref.t === "stock") return [colX(0), topY, cw, ch];
      if (ref.t === "waste") return [colX(1), topY, cw * (s.draw === 3 ? 1.6 : 1), ch];
      if (ref.t === "found") return [colX(3 + ref.i), topY, cw, ch];
      const p = s.tab[ref.i], [fd, fu] = fan(p);
      const hgt = p.reduce((a, c, i) => a + (i < p.length - 1 ? (c.up ? fu : fd) : 0), 0) + ch;
      return [colX(ref.i), tabY, cw, Math.max(ch, hgt)];
    };
    const sameRef = (a, b) => a && b && a.t === b.t && (a.i ?? -1) === (b.i ?? -1);

    /* -------------------------------------------------------- moves */
    function commit(fn, sound = "card") {
      const before = K.cloneState(s);
      flyer.snap(layout());
      if (!fn()) { s = before; return false; }
      undoStack.push(before); if (undoStack.length > 300) undoStack.shift();
      flyer.start(layout());
      ctx.sfx(sound); hint = null; held = null;
      after();
      return true;
    }
    function after() {
      hud(); ctx.save(); ctx.dirty();
      if (K.isWon(s)) celebrate();
      else if (K.canAutoFinish(s) && !finishing) { finishing = true; ctx.toast("Finishing for you…", { ms: 1400 }); }
    }
    function tryMove(from, idx, to) { return commit(() => K.move(s, from, idx, to), to.t === "found" ? "flip" : "card"); }
    function autoMove(from, idx) {
      const to = K.autoTarget(s, from, idx);
      if (!to) { ctx.sfx("error"); ctx.haptic("warn"); return false; }
      return tryMove(from, idx, to);
    }
    function draw() {
      if (!s.stock.length && !s.waste.length) return;
      commit(() => K.drawStock(s), s.stock.length ? "card" : "deal");
    }
    function undo() {
      if (!undoStack.length || won) return;
      flyer.snap(layout());
      s = undoStack.pop();
      flyer.start(layout());
      finishing = false; held = null; drag = null;
      ctx.sfx("flip"); hud(); ctx.save(); ctx.dirty();
    }
    function findHint() {
      // waste/tableau → foundation, then useful tableau moves, then the stock.
      const srcs = [];
      if (s.waste.length) srcs.push({ from: { t: "waste" }, idx: s.waste.length - 1 });
      s.tab.forEach((p, i) => { const k = p.findIndex((c) => c.up); if (k >= 0) { srcs.push({ from: { t: "tab", i }, idx: p.length - 1 }); if (k < p.length - 1) srcs.push({ from: { t: "tab", i }, idx: k }); } });
      for (const o of srcs) for (let f = 0; f < 4; f++) if (K.canPick(s, o.from, o.idx) && K.pile(s, o.from).length - o.idx === 1 && K.canDrop(s, [K.pile(s, o.from)[o.idx]], { t: "found", i: f })) return { ...o, to: { t: "found", i: f } };
      for (const o of srcs) {
        if (!K.canPick(s, o.from, o.idx)) continue;
        const p = K.pile(s, o.from);
        if (o.from.t === "tab" && o.idx > 0 && p[o.idx - 1].up) continue; // pointless shuffle
        for (let t = 0; t < 7; t++) {
          if (o.from.t === "tab" && o.from.i === t) continue;
          if (!s.tab[t].length && o.from.t === "tab" && o.idx === 0) continue;
          if (K.canDrop(s, p.slice(o.idx), { t: "tab", i: t })) return { ...o, to: { t: "tab", i: t } };
        }
      }
      if (s.stock.length || s.waste.length) return { from: { t: "stock" }, idx: 0, to: null };
      return null;
    }
    function showHint() {
      hint = findHint(); hintT = 2;
      if (!hint) ctx.toast("No moves left. Try undo, or start a new deal.");
      ctx.sfx(hint ? "select" : "error"); ctx.dirty();
    }
    function celebrate() {
      won = true;
      ctx.sfx("win");
      party.start(layout(), W, H);
      ctx.later(() => ctx.end({ won: true, detail: `${s.moves} moves` }), 2600);
    }
    function hud() { ctx.hud({ Time: fmt(ctx.time), Moves: s.moves }); }
    const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

    /* -------------------------------------------------------- toolbar */
    const btns = () => {
      const list = [{ id: "undo", label: "↶ Undo", on: undoStack.length > 0 }, { id: "hint", label: "Hint", on: true }];
      if (K.canAutoFinish(s)) list.push({ id: "auto", label: "Finish ✓", on: true });
      const bw = portrait ? 120 : 130, total = list.length * bw + (list.length - 1) * 10;
      return list.map((b, i) => ({ ...b, x: W / 2 - total / 2 + i * (bw + 10), y: H - BAR + 8, w: bw, h: BAR - 16 }));
    };
    const btnAt = (x, y) => btns().find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    function pressBtn(b) { if (b.id === "undo") undo(); else if (b.id === "hint") showHint(); else if (b.id === "auto") { finishing = true; } }

    /* --------------------------------------------------- keyboard cursor */
    const curRef = () => (cur.row === 0 ? (cur.col === 0 ? { t: "stock" } : cur.col === 1 ? { t: "waste" } : { t: "found", i: cur.col - 3 }) : { t: "tab", i: cur.col });
    function curIdx() {
      const ref = curRef(), p = ref.t === "stock" ? s.stock : K.pile(s, ref);
      if (ref.t !== "tab") return p.length - 1;
      if (cur.depth < 0 || cur.depth >= p.length || !p[cur.depth].up) return p.length - 1;
      return cur.depth;
    }
    function moveCur(dir) {
      cursorOn = true;
      if (dir === "left" || dir === "right") {
        const d = dir === "left" ? -1 : 1;
        cur.col = (cur.col + d + 7) % 7;
        if (cur.row === 0 && cur.col === 2) cur.col = (cur.col + d + 7) % 7;
        cur.depth = -1;
      } else if (cur.row === 0) { if (dir === "down") { cur.row = 1; cur.depth = -1; } }
      else {
        const p = s.tab[cur.col], first = p.findIndex((c) => c.up), idx = curIdx();
        if (dir === "up") { if (first >= 0 && idx > first) cur.depth = idx - 1; else { cur.row = 0; if (cur.col === 2) cur.col = 1; } }
        else if (idx < p.length - 1) cur.depth = idx + 1;
      }
      ctx.sfx("move");
    }
    function actCur() {
      cursorOn = true;
      const ref = curRef(), idx = curIdx();
      if (held) {
        if (sameRef(held.from, ref)) { autoMove(held.from, held.idx); held = null; return; }
        if (!tryMove(held.from, held.idx, ref)) { ctx.sfx("error"); }
        held = null; return;
      }
      if (ref.t === "stock") { draw(); return; }
      if (K.canPick(s, ref, idx)) { held = { from: ref, idx }; ctx.sfx("select"); } else ctx.sfx("error");
    }

    /* -------------------------------------------------------- pointer */
    function hitCard(x, y) {
      const list = layout();
      for (let k = list.length - 1; k >= 0; k--) { const p = list[k]; if (x >= p.x && x <= p.x + cw && y >= p.y && y <= p.y + ch) return p; }
      return null;
    }
    function dropTarget(dx, dy) {
      const refs = [...[0, 1, 2, 3].map((i) => ({ t: "found", i })), ...[0, 1, 2, 3, 4, 5, 6].map((i) => ({ t: "tab", i }))];
      let best = null, area = 0;
      for (const r of refs) {
        const [rx, ry, rw, rh] = pileRect(r);
        const ox = Math.min(dx + cw, rx + rw) - Math.max(dx, rx), oy = Math.min(dy + ch, ry + rh) - Math.max(dy, ry);
        if (ox > 0 && oy > 0 && ox * oy > area) { area = ox * oy; best = r; }
      }
      return best;
    }

    hud();
    if (K.canAutoFinish(s)) finishing = true;
    return {
      get animating() { return !!drag || flyer.active || party.active || hintT > 0 || finishing || cursorOn; },
      update(dt) {
        flyer.update(dt);
        if (party.active) party.update(dt, H);
        if (hintT > 0) { hintT -= dt; if (hintT <= 0) hint = null; }
        if (Math.floor(ctx.time) !== secs && !won) { secs = Math.floor(ctx.time); hud(); }
        if (finishing && !won) {
          autoT -= dt;
          if (autoT <= 0) {
            autoT = 0.09;
            flyer.snap(layout());
            const before = K.cloneState(s);
            const st = K.autoStep(s);
            if (st) { undoStack.push(before); flyer.start(layout()); ctx.sfx("flip", { pitch: 0.8 + st.c.r * 0.04 }); hud(); if (K.isWon(s)) { finishing = false; ctx.save(); celebrate(); } }
            else finishing = false;
          }
        }
      },
      button(b, p, repeat) {
        if (won) return;
        if (["up", "down", "left", "right"].includes(b)) return moveCur(b);
        if (repeat) return;
        if (b === "a") actCur();
        else if (b === "b") { const ref = curRef(); if (ref.t === "stock") draw(); else autoMove(ref, curIdx()); }
        else if (b === "c") undo();
      },
      key(e) {
        const k = e.key.toLowerCase();
        if (k === "u" || (k === "z" && (e.ctrlKey || e.metaKey))) { undo(); return true; }
        if (k === "n") { draw(); return true; }
        if (k === "h") { showHint(); return true; }
        if (k === "f") { if (K.canAutoFinish(s)) finishing = true; return true; }
        return false;
      },
      pointer(type, x, y) {
        if (won) return;
        if (type === "down") {
          cursorOn = false; held = null;
          const b = btnAt(x, y);
          if (b) { drag = { btn: b }; return; }
          const hit = hitCard(x, y);
          const [sx, sy] = [colX(0), topY];
          if ((hit && hit.ref.t === "stock") || (!hit && x >= sx && x <= sx + cw && y >= sy && y <= sy + ch)) { drag = { stock: true }; return; }
          if (hit && K.canPick(s, hit.ref, hit.idx)) drag = { from: hit.ref, idx: hit.idx, ox: x - hit.x, oy: y - hit.y, x0: x, y0: y, x, y, moved: false, sx: hit.x, sy: hit.y };
          else if (hit && hit.ref.t === "tab" && !hit.c.up) ctx.sfx("error");
        } else if (type === "move" && drag && drag.from) {
          drag.x = x; drag.y = y;
          if (Math.hypot(x - drag.x0, y - drag.y0) > 6) drag.moved = true;
        } else if (type === "up" && drag) {
          const d = drag; drag = null;
          if (d.btn) { if (btnAt(x, y) === d.btn) pressBtn(d.btn); ctx.dirty(); return; }
          if (d.stock) { draw(); return; }
          if (!d.moved) { const now = performance.now(); if (now - lastTap > 40) autoMove(d.from, d.idx); lastTap = now; return; }
          const dx = x - d.ox, dy = y - d.oy;
          const to = dropTarget(dx, dy);
          const [, dfu] = fan(s.tab[d.from.i] || []);
          flyer.snap(K.pile(s, d.from).slice(d.idx).map((c, i) => ({ c, x: dx, y: dy + i * (dfu || ch * 0.26) })));
          if (to && !sameRef(to, d.from) && K.canDrop(s, K.pile(s, d.from).slice(d.idx), to)) {
            const before = K.cloneState(s);
            K.move(s, d.from, d.idx, to);
            undoStack.push(before); hint = null;
            flyer.start(layout());
            ctx.sfx(to.t === "found" ? "flip" : "card");
            after();
          } else { flyer.start(layout()); ctx.sfx("error"); }
          ctx.dirty();
        }
      },
      serialize: () => ({ s, undo: undoStack.slice(-60) }),
      draw(g) {
        drawFelt(g, W, H);
        const sc = scale(), t = performance.now() / 1000;
        // slots
        drawSlot(g, colX(0), topY, cw, ch, s.waste.length && !s.stock.length ? "↻" : "");
        for (let f = 0; f < 4; f++) drawSlot(g, colX(3 + f), topY, cw, ch, "", [1, 0, 2, 3][f]);
        for (let i = 0; i < 7; i++) drawSlot(g, colX(i), tabY, cw, ch, "K");
        if (party.active) { party.draw(g, cw, ch, sc); return; }
        const list = layout();
        const dragging = drag && drag.from && drag.moved ? K.pile(s, drag.from).slice(drag.idx).map(cardName) : [];
        const lifted = held ? K.pile(s, held.from).slice(held.idx).map(cardName) : [];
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
          const cards = K.pile(s, drag.from).slice(drag.idx);
          const [, fu] = fan(s.tab[drag.from.i] || []);
          g.save(); g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 18; g.shadowOffsetY = 8;
          cards.forEach((c, i) => card(g, c, drag.x - drag.ox, drag.y - drag.oy + i * (fu || ch * 0.26), cw, ch, { scale: sc }));
          g.restore();
        }
        // hint
        if (hint) {
          const a = 0.5 + Math.sin(t * 8) * 0.4;
          g.strokeStyle = `rgba(255,210,63,${a})`; g.lineWidth = 4;
          if (hint.from.t === "stock") rr(g, colX(0) - 3, topY - 3, cw + 6, ch + 6, 10).stroke();
          else {
            const p = list.find((q) => sameRef(q.ref, hint.from) && q.idx === hint.idx);
            if (p) rr(g, p.x - 3, p.y - 3, cw + 6, ch + 6, 10).stroke();
            const [rx, ry, rw, rh] = pileRect(hint.to);
            g.setLineDash([8, 6]); rr(g, rx - 3, ry - 3 + (hint.to.t === "tab" ? Math.max(0, rh - ch) : 0), rw + 6, ch + 6, 10).stroke(); g.setLineDash([]);
          }
        }
        // keyboard cursor
        if (cursorOn) {
          const ref = curRef(), idx = curIdx();
          let x, y;
          if (ref.t === "tab") { const p = list.find((q) => sameRef(q.ref, ref) && q.idx === idx); x = colX(ref.i); y = p ? p.y : tabY; }
          else { const [rx, ry] = pileRect(ref); x = ref.t === "waste" && s.waste.length ? (list.filter((q) => q.ref.t === "waste").pop()?.x ?? rx) : rx; y = ry; }
          focusRing(g, x - 5, y - 5, cw + 10, ch + 10, held ? "#ffd23f" : "#fff", t, 10);
        }
        // toolbar
        for (const b of btns()) {
          g.fillStyle = b.on ? (b.id === "auto" ? "#ffd23f" : "rgba(0,0,0,.4)") : "rgba(0,0,0,.18)";
          rr(g, b.x, b.y, b.w, b.h, b.h / 2).fill();
          text(g, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: 16, color: b.id === "auto" ? "#3a2a00" : b.on ? "#fff" : "rgba(255,255,255,.4)" });
        }
        if (s.stock.length) { g.fillStyle = "rgba(0,0,0,.6)"; rr(g, colX(0) + cw - 34, topY + ch - 24, 30, 20, 10).fill(); text(g, String(s.stock.length), colX(0) + cw - 19, topY + ch - 13, { size: 12, color: "#fff" }); }
      },
    };
  },
};
