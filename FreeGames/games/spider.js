// Silk Spider — spider solitaire with two decks and ten columns. Drag runs or tap
// to auto-move, keyboard / remote pile cursor, hints, undo, seeded deals (daily).
import { drawCard, drawSlot, drawFelt, makeCelebration, suitPath } from "../logic/cards.js";
import * as S from "../logic/spider.js";
import { text, rr, focusRing } from "../lib/draw.js";

const SUITS_BY_DIFF = [1, 2, 4];

// Card flights keyed by the card's unique id (two decks share names).
function makeFlyer(dur = 0.2) {
  let before = new Map();
  const live = new Map();
  return {
    snap(list) { before = new Map(list.map((p) => [p.c.id, [p.x, p.y]])); },
    start(list, delayed = false) {
      let k = 0;
      for (const p of list) {
        const b = before.get(p.c.id);
        if (b && (Math.abs(b[0] - p.x) > 1 || Math.abs(b[1] - p.y) > 1)) live.set(p.c.id, { x0: b[0], y0: b[1], t: delayed ? -0.04 * k++ : 0 });
      }
      before = new Map();
    },
    update(dt) { for (const [n, f] of live) { f.t += dt / dur; if (f.t >= 1) live.delete(n); } },
    at(c, x, y) {
      const f = live.get(c.id);
      if (!f) return [x, y, false];
      const k = 1 - Math.pow(1 - Math.max(0, f.t), 3);
      return [f.x0 + (x - f.x0) * k, f.y0 + (y - f.y0) * k, true];
    },
    get active() { return live.size > 0; },
  };
}

export default {
  size: (aspect) => {
    if (aspect < 0.9) return [540, Math.round(Math.min(1200, Math.max(800, 540 / aspect)))];
    return [Math.round(Math.min(1500, Math.max(980, 720 * aspect))), 720];
  },
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, portrait = W < H;
    const suits = SUITS_BY_DIFF[ctx.diff] || 1;
    let s = saved?.s || S.deal(ctx.rng, suits);
    if (!s.runs) s.runs = [];
    const undoStack = saved?.undo || [];
    const flyer = makeFlyer(0.2), party = makeCelebration();
    const BAR = 56;
    const gap = portrait ? 4 : 12;
    const cw = Math.min((W - gap * 11) / 10, portrait ? 999 : (H - BAR - gap * 4) / 5.2, 96), ch = cw * 1.4;
    const x0 = (W - (cw * 10 + gap * 9)) / 2;
    const colX = (i) => x0 + i * (cw + gap);
    const topY = gap + 6, tabY = topY + ch + gap * 2 + 4;
    const stockX = colX(9);
    let drag = null, held = null, hint = null, hintT = 0, won = false, lastTap = 0, lastMove = null, tip = !saved && ctx.diff === 0 ? 8 : 0;
    let cur = { row: 1, col: 0, depth: -1 }, cursorOn = !!ctx.tv, secs = Math.floor(ctx.time);
    const scale = () => ctx.canvas.width / W;
    const doneX = (k) => colX(k);

    /* ------------------------------------------------------- layout */
    function fan(p) {
      const avail = H - BAR - tabY - ch - 8;
      let fd = ch * (portrait ? 0.16 : 0.1), fu = ch * (portrait ? 0.44 : 0.27);
      const need = p.reduce((a, c, i) => a + (i < p.length - 1 ? (c.up ? fu : fd) : 0), 0);
      if (need > avail && need > 0) { const k = avail / need; fd *= k; fu *= k; }
      return [fd, fu];
    }
    function layout() {
      const out = [];
      const st = s.stock.length;
      s.stock.forEach((c, i) => { const g = Math.floor((st - 1 - i) / 10); out.push({ c, ref: { t: "stock" }, idx: i, x: stockX - Math.min(4, Math.floor(i / 10)) * (portrait ? 3 : 5), y: topY, g }); });
      s.runs.forEach((run, k) => run.forEach((c, i) => out.push({ c: { ...c, up: true }, ref: { t: "done", i: k }, idx: i, x: doneX(k), y: topY })));
      s.tab.forEach((p, t) => { const [fd, fu] = fan(p); let y = tabY; p.forEach((c, i) => { out.push({ c, ref: { t: "tab", i: t }, idx: i, x: colX(t), y }); y += c.up ? fu : fd; }); });
      return out;
    }
    const colRect = (t) => {
      const p = s.tab[t], [fd, fu] = fan(p);
      const hgt = p.reduce((a, c, i) => a + (i < p.length - 1 ? (c.up ? fu : fd) : 0), 0) + ch;
      return [colX(t), tabY, cw, Math.max(ch, hgt)];
    };

    /* -------------------------------------------------------- moves */
    function snapshot() { const b = S.cloneState(s); undoStack.push(b); if (undoStack.length > 200) undoStack.shift(); }
    function doMove(from, idx, to, dragFrom) {
      if (!S.canPick(s, from, idx) || !S.canDrop(s, s.tab[from][idx], to) || from === to) return false;
      snapshot();
      if (dragFrom) flyer.snap(dragFrom); else flyer.snap(layout());
      const before = s.done.length;
      const res = S.move(s, from, idx, to);
      flyer.start(layout(), res.collected >= 0);
      lastMove = { from, to }; hint = null; held = null;
      ctx.sfx("card"); ctx.haptic("light");
      if (s.done.length > before) runDone();
      after();
      return true;
    }
    function runDone() {
      ctx.sfx("combo"); ctx.haptic("success");
      if (s.done.length === 1 && !saved) ctx.toast("A full run is lifted off the table!", { ms: 1600 });
    }
    function deal() {
      if (won) return;
      if (!s.stock.length) { ctx.toast("The stock is empty."); ctx.sfx("error"); return; }
      if (!S.canDeal(s)) { ctx.toast("Fill every empty column before dealing."); ctx.sfx("error"); ctx.haptic("warn"); return; }
      snapshot();
      flyer.snap(layout());
      const before = s.done.length;
      const res = S.dealRow(s);
      flyer.start(layout(), true);
      lastMove = null; hint = null; held = null;
      ctx.sfx("deal");
      if (s.done.length > before) runDone();
      after();
    }
    // Auto-finish: once the stock is out and every card is face up, offer to play the rest.
    let autoPlan = null, autoRun = false, announced = false;
    function checkAuto() {
      autoPlan = null;
      if (won || autoRun || !S.canAutoFinish(s)) return;
      autoPlan = S.autoFinish(s);
      if (autoPlan && !announced && (announced = true)) ctx.toast("Everything is face up. Press Auto-finish (F) to play it out.", { ms: 2400 });
    }
    function runAuto() {
      if (!autoPlan || won) return;
      const plan = autoPlan; autoPlan = null; autoRun = true; held = null; hint = null;
      const step = (k) => {
        if (won || k >= plan.length) { autoRun = false; return; }
        const m = plan[k];
        if (!doMove(m.from, m.idx, m.to)) { autoRun = false; checkAuto(); return; }
        ctx.later(() => step(k + 1), 170);
      };
      step(0);
    }
    function after() {
      hud(); ctx.save(); ctx.dirty();
      if (!autoRun) checkAuto();
      if (S.isWon(s)) celebrate();
      else if (!S.legalMoves(s).length && !S.canDeal(s) && !s.stock.length && !S.hint(s)) ctx.toast("No useful moves left. Undo, or start a new deal.", { ms: 2600 });
    }
    function autoMove(from, idx) {
      const to = S.autoTarget(s, from, idx);
      if (to < 0) { ctx.sfx("error"); ctx.haptic("warn"); return false; }
      return doMove(from, idx, to);
    }
    function undo() {
      if (!undoStack.length || won || autoRun) return;
      flyer.snap(layout());
      s = undoStack.pop();
      if (!s.runs) s.runs = [];
      flyer.start(layout());
      held = null; drag = null; hint = null; lastMove = null;
      ctx.sfx("flip"); hud(); ctx.save(); ctx.dirty();
      checkAuto();
    }
    function showHint() {
      const seen = new Set(undoStack.map(S.stateKey));
      hint = S.hint(s, { last: lastMove, seen }); hintT = 2.2;
      if (!hint) ctx.toast("No useful moves left. Try undo, or start a new deal.");
      ctx.sfx(hint ? "select" : "error"); ctx.dirty();
    }
    function celebrate() {
      won = true;
      ctx.sfx("win");
      if (suits === 4) ctx.badge("win4");
      if (ctx.time < 600) ctx.badge("fast");
      party.start(layout().filter((p) => p.ref.t === "done"), W, H);
      ctx.later(() => ctx.end({ won: true, detail: `${s.moves} moves · ${suits} suit${suits > 1 ? "s" : ""}` }), 2800);
    }
    function hud() { ctx.hud({ Time: fmt(ctx.time), Moves: s.moves, Runs: `${s.done.length}/8` }); }
    const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

    /* -------------------------------------------------------- toolbar */
    const btns = () => {
      const list = [{ id: "undo", label: "↶ Undo", on: undoStack.length > 0 && !autoRun }, { id: "hint", label: "Hint", on: true }, autoPlan ? { id: "auto", label: "Auto-finish", on: true } : { id: "deal", label: `Deal (${S.dealsLeft(s)})`, on: S.canDeal(s) }];
      const bw = portrait ? 132 : 140, total = list.length * bw + (list.length - 1) * 10;
      return list.map((b, i) => ({ ...b, x: W / 2 - total / 2 + i * (bw + 10), y: H - BAR + 8, w: bw, h: BAR - 14 }));
    };
    const btnAt = (x, y) => btns().find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    function pressBtn(b) { if (autoRun) return; if (b.id === "undo") undo(); else if (b.id === "hint") showHint(); else if (b.id === "deal") deal(); else if (b.id === "auto") runAuto(); }

    /* --------------------------------------------------- keyboard cursor */
    function curIdx() {
      const p = s.tab[cur.col], start = S.runStart(s, cur.col);
      if (start < 0) return 0;
      if (cur.depth < start || cur.depth >= p.length) return p.length - 1;
      return cur.depth;
    }
    function moveCur(dir) {
      cursorOn = true; tip = 0;
      if (cur.row === 0) { if (dir === "down" || dir === "left") { cur.row = 1; cur.col = 9; cur.depth = -1; } ctx.sfx("move"); return; }
      if (dir === "left" || dir === "right") { cur.col = (cur.col + (dir === "left" ? -1 : 1) + 10) % 10; cur.depth = -1; }
      else {
        const p = s.tab[cur.col], start = S.runStart(s, cur.col), idx = curIdx();
        if (dir === "up") { if (start >= 0 && idx > start) cur.depth = idx - 1; else cur.row = 0; }
        else if (idx < p.length - 1) cur.depth = idx + 1;
      }
      ctx.sfx("move");
    }
    function actCur() {
      cursorOn = true; tip = 0;
      if (cur.row === 0) { held = null; deal(); return; }
      const idx = curIdx();
      if (held) {
        if (held.from === cur.col) { autoMove(held.from, held.idx); held = null; return; }
        if (!doMove(held.from, held.idx, cur.col)) ctx.sfx("error");
        held = null; return;
      }
      if (s.tab[cur.col].length && S.canPick(s, cur.col, idx)) { held = { from: cur.col, idx }; ctx.sfx("select"); } else ctx.sfx("error");
    }

    /* -------------------------------------------------------- pointer */
    function hitCard(x, y) {
      const list = layout().filter((p) => p.ref.t === "tab");
      for (let k = list.length - 1; k >= 0; k--) { const p = list[k]; if (x >= p.x && x <= p.x + cw && y >= p.y && y <= p.y + ch) return p; }
      return null;
    }
    function dropTarget(dx, dy) {
      let best = -1, area = 0;
      for (let t = 0; t < 10; t++) {
        const [rx, ry, rw, rh] = colRect(t);
        const ox = Math.min(dx + cw, rx + rw) - Math.max(dx, rx), oy = Math.min(dy + ch, ry + rh) - Math.max(dy, ry);
        if (ox > 0 && oy > 0 && ox * oy > area) { area = ox * oy; best = t; }
      }
      return best;
    }

    hud();
    if (saved) checkAuto();
    return {
      get animating() { return !!drag || flyer.active || party.active || hintT > 0 || cursorOn || tip > 0; },
      get dbg() { return { s, layout, colRect, cw, ch, stockX, topY }; }, // for automated tests
      update(dt) {
        flyer.update(dt);
        if (party.active) party.update(dt, H);
        if (hintT > 0) { hintT -= dt; if (hintT <= 0) hint = null; }
        if (tip > 0) tip -= dt;
        if (Math.floor(ctx.time) !== secs && !won) { secs = Math.floor(ctx.time); hud(); }
      },
      button(b, p, repeat) {
        if (won || autoRun) return;
        if (["up", "down", "left", "right"].includes(b)) return moveCur(b);
        if (repeat) return;
        if (b === "a") actCur();
        else if (b === "b") { if (cur.row === 0) deal(); else if (s.tab[cur.col].length) autoMove(cur.col, curIdx()); cursorOn = true; }
        else if (b === "c") undo();
      },
      key(e) {
        const k = e.key.toLowerCase();
        if (k === "u" || (k === "z" && (e.ctrlKey || e.metaKey))) { undo(); return true; }
        if (k === "n" || k === "d") { deal(); return true; }
        if (k === "h") { showHint(); return true; }
        if (k === "f" && autoPlan) { runAuto(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (won || autoRun) return;
        if (type === "down") {
          cursorOn = false; held = null; tip = 0;
          const b = btnAt(x, y);
          if (b) { drag = { btn: b }; return; }
          if (x >= stockX - 24 && x <= stockX + cw && y >= topY && y <= topY + ch) { drag = { stock: true }; return; }
          const hit = hitCard(x, y);
          if (hit && S.canPick(s, hit.ref.i, hit.idx)) drag = { from: hit.ref.i, idx: hit.idx, ox: x - hit.x, oy: y - hit.y, x0: x, y0: y, x, y, moved: false };
          else if (hit) { ctx.sfx("error"); ctx.haptic("warn"); }
        } else if (type === "move" && drag && drag.from != null) {
          drag.x = x; drag.y = y;
          if (Math.hypot(x - drag.x0, y - drag.y0) > 6) drag.moved = true;
        } else if (type === "up" && drag) {
          const d = drag; drag = null;
          if (d.btn) { if (btnAt(x, y) === d.btn) pressBtn(d.btn); ctx.dirty(); return; }
          if (d.stock) { deal(); return; }
          if (!d.moved) { const now = performance.now(); if (now - lastTap > 40) autoMove(d.from, d.idx); lastTap = now; return; }
          const dx = x - d.ox, dy = y - d.oy;
          const to = dropTarget(dx, dy);
          const [, fu] = fan(s.tab[d.from]);
          const fromList = s.tab[d.from].slice(d.idx).map((c, i) => ({ c, x: dx, y: dy + i * fu }));
          if (to >= 0 && to !== d.from && S.canDrop(s, s.tab[d.from][d.idx], to)) doMove(d.from, d.idx, to, fromList);
          else { flyer.snap(fromList); flyer.start(layout()); ctx.sfx("error"); }
          ctx.dirty();
        }
      },
      serialize: () => ({ s, undo: undoStack.slice(-40) }),
      draw(g) {
        drawFelt(g, W, H, "#1f5f4a");
        const sc = scale(), t = performance.now() / 1000;
        // completed-run slots + stock slot
        for (let k = 0; k < 8; k++) if (k >= s.runs.length) drawSlot(g, doneX(k), topY, cw, ch, "", -1);
        if (!s.stock.length) drawSlot(g, stockX, topY, cw, ch, "");
        for (let i = 0; i < 10; i++) if (!s.tab[i].length) drawSlot(g, colX(i), tabY, cw, ch, "");
        if (party.active) { party.draw(g, cw, ch, sc); return; }
        const list = layout();
        const dragging = drag && drag.from != null && drag.moved ? new Set(s.tab[drag.from].slice(drag.idx).map((c) => c.id)) : null;
        const lifted = held ? new Set(s.tab[held.from].slice(held.idx).map((c) => c.id)) : null;
        const flying = [];
        for (const p of list) {
          if (dragging && dragging.has(p.c.id)) continue;
          const [fx, fy, fl] = flyer.at(p.c, p.x, p.y);
          if (fl) { flying.push([p, fx, fy]); continue; }
          const up = lifted && lifted.has(p.c.id) ? -8 : 0;
          drawCard(g, p.c, fx, fy + up, cw, ch, { scale: sc, back: "#2a6fb0" });
          if (up) { g.strokeStyle = "#ffd23f"; g.lineWidth = 3; rr(g, fx, fy + up, cw, ch, cw * 0.09).stroke(); }
        }
        for (const [p, fx, fy] of flying) drawCard(g, p.c, fx, fy, cw, ch, { scale: sc, back: "#2a6fb0" });
        if (dragging) {
          const cards = s.tab[drag.from].slice(drag.idx), [, fu] = fan(s.tab[drag.from]);
          g.save(); g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 18; g.shadowOffsetY = 8;
          cards.forEach((c, i) => drawCard(g, c, drag.x - drag.ox, drag.y - drag.oy + i * fu, cw, ch, { scale: sc }));
          g.restore();
        }
        // stock badge: deals left
        if (s.stock.length) {
          const n = S.dealsLeft(s);
          g.fillStyle = S.canDeal(s) ? "rgba(0,0,0,.65)" : "rgba(120,20,20,.8)"; rr(g, stockX + cw - 30, topY + ch - 24, 28, 20, 10).fill();
          text(g, String(n), stockX + cw - 16, topY + ch - 13, { size: 12, color: "#fff" });
        }
        // a web in the empty completed area (decoration)
        if (!s.runs.length && !portrait) web(g, colX(8) + cw / 2, topY + ch / 2, cw * 0.42, t);
        // hint
        if (hint) {
          const a = 0.5 + Math.sin(t * 8) * 0.4;
          g.strokeStyle = `rgba(255,210,63,${a})`; g.lineWidth = 4;
          if (hint.kind === "deal") rr(g, stockX - 3, topY - 3, cw + 6, ch + 6, 10).stroke();
          else {
            const p = list.find((q) => q.ref.t === "tab" && q.ref.i === hint.from && q.idx === hint.idx);
            if (p) { const [, rhy, , rh] = colRect(hint.from); rr(g, p.x - 3, p.y - 3, cw + 6, rhy + rh - p.y + 6, 10).stroke(); }
            const [rx, ry, rw, rh] = colRect(hint.to);
            g.setLineDash([8, 6]); rr(g, rx - 3, ry - 3 + Math.max(0, rh - ch), rw + 6, ch + 6, 10).stroke(); g.setLineDash([]);
          }
        }
        // keyboard cursor
        if (cursorOn) {
          let x, y, h2 = ch;
          if (cur.row === 0) { x = stockX; y = topY; }
          else {
            const idx = curIdx(), p = list.find((q) => q.ref.t === "tab" && q.ref.i === cur.col && q.idx === idx);
            x = colX(cur.col); y = p ? p.y : tabY;
            if (p) { const [, ry, , rh] = colRect(cur.col); h2 = ry + rh - y; }
          }
          focusRing(g, x - 5, y - 5, cw + 10, h2 + 10, held ? "#ffd23f" : "#fff", t, 10);
        }
        // toolbar
        for (const b of btns()) {
          g.fillStyle = b.on ? "rgba(0,0,0,.42)" : "rgba(0,0,0,.18)";
          rr(g, b.x, b.y, b.w, b.h, b.h / 2).fill();
          text(g, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: 16, color: b.on ? "#fff" : "rgba(255,255,255,.4)" });
        }
        if (tip > 0) {
          g.globalAlpha = Math.min(1, tip);
          const msg = portrait ? "Build down. Same-suit runs move together." : "Build down in any suit; runs of one suit move together. Complete K → A to lift it off.";
          g.font = "600 15px system-ui, sans-serif"; const tw = g.measureText(msg).width + 28;
          g.fillStyle = "rgba(0,0,0,.7)"; rr(g, W / 2 - tw / 2, H - BAR - 44, tw, 34, 17).fill();
          text(g, msg, W / 2, H - BAR - 27, { size: 15, weight: 600, color: "#fff" });
          g.globalAlpha = 1;
        }
      },
    };
  },
};

// A small silk web drawn on the table (original decoration).
function web(g, cx, cy, R, t) {
  g.save();
  g.strokeStyle = "rgba(255,255,255,.16)"; g.lineWidth = 1.2;
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.stroke(); }
  for (let ring = 1; ring <= 4; ring++) {
    const r = (R * ring) / 4;
    g.beginPath();
    for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI * 2, rr2 = r * (k % 2 ? 0.92 : 1); const px = cx + Math.cos(a) * rr2, py = cy + Math.sin(a) * rr2; k ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.stroke();
  }
  const sy = cy + Math.sin(t * 1.3) * R * 0.25;
  g.strokeStyle = "rgba(255,255,255,.22)"; g.beginPath(); g.moveTo(cx, cy - R); g.lineTo(cx, sy); g.stroke();
  g.fillStyle = "rgba(20,20,20,.75)"; g.beginPath(); g.arc(cx, sy, R * 0.13, 0, Math.PI * 2); g.fill();
  g.fillStyle = "rgba(255,255,255,.25)"; suitPath(g, 0, cx, sy + R * 0.02, R * 0.12); g.fill();
  g.restore();
}
