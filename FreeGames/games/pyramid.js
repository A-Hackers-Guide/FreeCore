// Sun Pyramid — pyramid solitaire: pair uncovered cards that total 13 (Kings go
// alone), draw from the stock with a limited number of passes. Tap / drag / pile
// cursor, hints from a solver, undo, seeded solvable deals (daily).
import { drawCard, drawSlot, makeFlyer, makeCelebration, cardName } from "../logic/cards.js";
import * as P from "../logic/pyramid.js";
import { text, rr, focusRing, particles } from "../lib/draw.js";

export default {
  size: (aspect) => {
    if (aspect < 0.9) return [540, Math.round(Math.min(1200, Math.max(800, 540 / aspect)))];
    return [Math.round(Math.min(1500, Math.max(980, 720 * aspect))), 720];
  },
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, portrait = W < H;
    const passes = Math.max(1, Math.min(3, Number(ctx.opt("passes")) || 3));
    let s = saved?.s || null;
    const undoStack = saved?.undo || [];
    const flyer = makeFlyer(0.22), party = makeCelebration(), fx = particles(ctx.lowFx ? 60 : 240);
    const BAR = 56, gap = portrait ? 6 : 10;
    const cw = portrait ? Math.min(74, (W - 24 - gap * 6) / 7) : Math.min(112, (H - BAR - 44) / 4.12 / 1.4, (W - 160) / 9), ch = cw * 1.4;
    const step = ch * (portrait ? 0.62 : 0.52);
    const pyrH = step * 6 + ch;
    const pyrTop = portrait ? Math.max(14, (H - BAR - pyrH - ch - 70) / 2) : Math.max(14, (H - BAR - pyrH) / 2 - 4);
    const pos = (k) => { const [r, i] = P.posOf(k); const rw = (r + 1) * cw + r * gap; return [W / 2 - rw / 2 + i * (cw + gap), pyrTop + r * step]; };
    // stock / waste / discard piles
    const pileY = portrait ? pyrTop + pyrH + 34 : H - BAR - ch - 40;
    const stockP = portrait ? [W / 2 - cw * 1.9 - gap, pileY] : [28, pyrTop + ch * 0.6];
    const wasteP = portrait ? [W / 2 - cw * 0.5, pileY] : [28, pyrTop + ch * 2.1];
    const discP = portrait ? [W / 2 + cw * 0.9 + gap, pileY] : [W - 28 - cw, pyrTop + ch * 0.6];
    let sel = null, drag = null, hint = null, hintT = 0, won = false, ended = false, lastTap = 0, ready = !!s;
    let cursorOn = !!ctx.tv, cur = { t: "stock" }, secs = Math.floor(ctx.time), tip = !saved ? 7 : 0;
    const scale = () => ctx.canvas.width / W;
    const bg = makeBackdrop(W, H);

    /* ------------------------------------------------------- layout */
    function layout() {
      const out = [];
      (s.gone || []).forEach((c, i) => out.push({ c, ref: { t: "gone" }, x: discP[0] + Math.min(i, 6) * 0.4, y: discP[1] - Math.min(i, 6) * 0.4 }));
      s.stock.forEach((c, i) => out.push({ c, ref: { t: "stock" }, x: stockP[0] - Math.min(i, 5) * 0.5, y: stockP[1] - Math.min(i, 5) * 0.5 }));
      const wn = s.waste.length;
      s.waste.forEach((c, i) => { if (i >= wn - 2) out.push({ c, ref: { t: "waste" }, x: wasteP[0], y: wasteP[1] }); });
      for (let k = 0; k < P.N; k++) if (s.pyr[k]) { const [x, y] = pos(k); out.push({ c: s.pyr[k], ref: { t: "pyr", k }, x, y }); }
      return out;
    }
    const refPos = (ref) => (ref.t === "pyr" ? pos(ref.k) : ref.t === "waste" ? wasteP : ref.t === "stock" ? stockP : discP);
    const same = (a, b) => a && b && a.t === b.t && (a.k ?? -1) === (b.k ?? -1);

    /* -------------------------------------------------------- moves */
    function snapshot() { undoStack.push(P.cloneState(s)); if (undoStack.length > 200) undoStack.shift(); }
    function burstAt(ref, color) {
      const [x, y] = refPos(ref);
      fx.burst(x + cw / 2, y + ch / 2, { n: ctx.lowFx ? 6 : 16, color, speed: 160, life: 0.6, size: 4 });
    }
    function tryRemove(a, b = null) {
      const t = P.cloneState(s);
      if (!P.remove(t, a, b)) return false;
      snapshot();
      flyer.snap(layout());
      const res = P.remove(s, a, b);
      s.gone = s.gone || [];
      s.gone.push(...res.cards.map((c) => ({ ...c, up: true })));
      flyer.start(layout());
      burstAt(a, ["#ffd36b", "#ff9f43", "#fff3c4"]); if (b) burstAt(b, ["#ffd36b", "#ff9f43", "#fff3c4"]);
      ctx.sfx(b ? "match" : "coin", { pitch: 0.9 + Math.min(0.5, s.removed * 0.02) }); ctx.haptic("light");
      if (res.bonus) ctx.toast(`Pyramid cleared! +${res.bonus} bonus`, { ms: 2200 });
      sel = null; hint = null;
      after();
      return true;
    }
    function drawCardFromStock() {
      if (won || ended) return;
      if (!P.canDraw(s)) { ctx.sfx("error"); ctx.haptic("warn"); ctx.toast(s.pass >= s.passes - 1 ? "No passes left." : "The stock is empty."); return; }
      snapshot();
      flyer.snap(layout());
      const r = P.draw(s);
      flyer.start(layout());
      ctx.sfx(r === "recycle" ? "deal" : "card");
      if (r === "recycle") ctx.toast(`Pass ${s.pass + 1} of ${s.passes}`, { ms: 1200 });
      if (sel && sel.t === "waste") sel = null;
      hint = null;
      after();
    }
    function after() {
      hud(); ctx.save(); ctx.dirty();
      if (P.isWon(s)) celebrate();
      else if (P.stuck(s) && !ended) {
        ended = true;
        ctx.toast("No more moves.", { ms: 1600 });
        ctx.later(() => { if (P.stuck(s)) ctx.end({ won: false, score: s.score, title: "Out of moves", detail: `${s.removed} of 28 pyramid cards cleared` }); else ended = false; }, 1700);
      }
    }
    // Tap a card: Kings go at once; a card with exactly one possible partner pairs with it;
    // otherwise it's selected and the next tap picks its partner.
    function tapRef(ref) {
      if (won) return;
      if (ref.t === "stock") { sel = null; drawCardFromStock(); return; }
      if (!P.selectable(s, ref)) { ctx.sfx("error"); ctx.haptic("warn"); return; }
      const c = P.cardAt(s, ref);
      if (c.r === 13) { tryRemove(ref); return; }
      if (sel) {
        if (same(sel, ref)) { sel = null; ctx.sfx("click"); return; }
        if (P.pairs(P.cardAt(s, sel), c)) { tryRemove(sel, ref); return; }
      }
      const partners = partnersOf(ref);
      if (partners.length === 1) { tryRemove(ref, partners[0]); return; }
      sel = ref; ctx.sfx("select");
      if (!partners.length) { ctx.haptic("warn"); }
    }
    function partnersOf(ref) {
      const c = P.cardAt(s, ref), out = [];
      for (let k = 0; k < P.N; k++) if (P.exposed(s, k) && !(ref.t === "pyr" && ref.k === k) && P.pairs(c, s.pyr[k])) out.push({ t: "pyr", k });
      if (ref.t !== "waste" && s.waste.length && P.pairs(c, P.cardAt(s, { t: "waste" }))) out.push({ t: "waste" });
      return out;
    }
    function undo() {
      if (!undoStack.length || won) return;
      flyer.snap(layout());
      s = undoStack.pop();
      flyer.start(layout());
      sel = null; hint = null; ended = false;
      ctx.sfx("flip"); hud(); ctx.save(); ctx.dirty();
    }
    function showHint() {
      if (won) return;
      const r = P.solve(s, { maxNodes: 25000 });
      let mv = r.solved ? r.moves[0] : null;
      if (!mv) { const list = P.removals(s); if (list.length) mv = { kind: "remove", refs: list[0] }; else if (P.canDraw(s)) mv = { kind: "draw" }; }
      hint = mv; hintT = 2.4;
      if (!mv) ctx.toast("No moves left. Try undo.");
      else if (!r.solved && r.exhausted) ctx.toast("This position can't be cleared any more. Undo might help.", { ms: 2200 });
      ctx.sfx(mv ? "select" : "error"); ctx.dirty();
    }
    function celebrate() {
      won = true;
      if (passes === 1) ctx.badge("clear1");
      if (s.stock.length + s.waste.length >= 10) ctx.badge("sweep");
      ctx.sfx("win");
      ctx.later(() => party.start(layout(), W, H), 500);
      ctx.later(() => ctx.end({ won: true, score: s.score, title: "Pyramid cleared!", detail: `${s.moves} moves · pass ${s.pass + 1} of ${s.passes}` }), 3200);
    }
    function hud() {
      if (!s) return;
      ctx.hud({ Score: s.score, Time: fmt(ctx.time), Stock: s.stock.length, Passes: `${s.pass + 1}/${s.passes}` });
    }
    const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

    /* -------------------------------------------------------- toolbar */
    const btns = () => {
      const list = [{ id: "undo", label: "↶ Undo", on: undoStack.length > 0 }, { id: "hint", label: "Hint", on: true }, { id: "draw", label: s && !s.stock.length && P.canDraw(s) ? "↻ Recycle" : "Draw", on: !!s && P.canDraw(s) }];
      const bw = portrait ? 132 : 140, total = list.length * bw + (list.length - 1) * 10;
      return list.map((b, i) => ({ ...b, x: W / 2 - total / 2 + i * (bw + 10), y: H - BAR + 8, w: bw, h: BAR - 14 }));
    };
    const btnAt = (x, y) => btns().find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    function pressBtn(b) { if (b.id === "undo") undo(); else if (b.id === "hint") showHint(); else if (b.id === "draw") drawCardFromStock(); }

    /* --------------------------------------------------- cursor (remote) */
    function targets() {
      const list = [{ t: "stock" }];
      if (s.waste.length) list.push({ t: "waste" });
      for (let k = 0; k < P.N; k++) if (P.exposed(s, k)) list.push({ t: "pyr", k });
      return list;
    }
    function fixCur() { if (!targets().some((r) => same(r, cur))) { const l = targets().filter((r) => r.t === "pyr"); cur = l.length ? l[0] : { t: "stock" }; } }
    function moveCur(dir) {
      cursorOn = true; tip = 0; fixCur();
      // stock and waste sit side by side (portrait) or stacked (landscape)
      const toW = portrait ? "right" : "down", toS = portrait ? "left" : "up";
      if (cur.t === "stock" && dir === toW && s.waste.length) { cur = { t: "waste" }; ctx.sfx("move"); return; }
      if (cur.t === "waste" && dir === toS) { cur = { t: "stock" }; ctx.sfx("move"); return; }
      const [ax, ay] = refPos(cur);
      let best = null, bs = Infinity;
      for (const r of targets()) {
        if (same(r, cur)) continue;
        const [bx, by] = refPos(r), dx = bx - ax, dy = by - ay;
        const ok = dir === "left" ? dx < -4 : dir === "right" ? dx > 4 : dir === "up" ? dy < -4 : dy > 4;
        if (!ok) continue;
        const horiz = dir === "left" || dir === "right";
        const sc = (horiz ? Math.abs(dx) : Math.abs(dy)) + (horiz ? Math.abs(dy) : Math.abs(dx)) * 2;
        if (sc < bs) { bs = sc; best = r; }
      }
      if (best) { cur = best; ctx.sfx("move"); }
    }

    /* -------------------------------------------------------- pointer */
    function hitRef(x, y) {
      const inR = ([px, py]) => x >= px && x <= px + cw && y >= py && y <= py + ch;
      for (let k = P.N - 1; k >= 0; k--) if (s.pyr[k] && inR(pos(k))) return { t: "pyr", k };
      if (inR(stockP)) return { t: "stock" };
      if (inR(wasteP) && s.waste.length) return { t: "waste" };
      return null;
    }

    // Deal (solvable deals are searched for while a "Shuffling…" frame shows).
    if (!s) ctx.later(() => { s = P.newDeal(ctx.rng, passes, { solvable: ctx.opt("deals") !== "any" }); s.gone = []; ready = true; hud(); ctx.save(); ctx.dirty(); ctx.sfx("deal"); }, 60);
    else hud();

    return {
      get animating() { return !ready || !!drag || flyer.active || party.active || hintT > 0 || cursorOn || tip > 0 || fx.list.length > 0; },
      get dbg() { return s && { s, pos, stockP, wasteP, cw, ch, cur, sel }; }, // for automated tests
      update(dt) {
        flyer.update(dt); fx.update(dt);
        if (party.active) party.update(dt, H);
        if (hintT > 0) { hintT -= dt; if (hintT <= 0) hint = null; }
        if (tip > 0 && ready) tip -= dt;
        if (Math.floor(ctx.time) !== secs && !won && ready) { secs = Math.floor(ctx.time); hud(); }
      },
      button(b, p, repeat) {
        if (won || !ready) return;
        if (["up", "down", "left", "right"].includes(b)) return moveCur(b);
        if (repeat) return;
        cursorOn = true; fixCur();
        if (b === "a") tapRef(cur);
        else if (b === "b") drawCardFromStock();
        else if (b === "c") undo();
      },
      key(e) {
        if (!ready) return false;
        const k = e.key.toLowerCase();
        if (k === "u" || (k === "z" && (e.ctrlKey || e.metaKey))) { undo(); return true; }
        if (k === "n" || k === "d") { drawCardFromStock(); return true; }
        if (k === "h") { showHint(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (won || !ready) return;
        if (type === "down") {
          cursorOn = false; tip = 0;
          const b = btnAt(x, y);
          if (b) { drag = { btn: b }; return; }
          const ref = hitRef(x, y);
          if (!ref) { sel = null; return; }
          const [px, py] = refPos(ref);
          drag = { ref, ox: x - px, oy: y - py, x0: x, y0: y, x, y, moved: false, can: ref.t !== "stock" && P.selectable(s, ref) };
        } else if (type === "move" && drag && drag.ref) {
          drag.x = x; drag.y = y;
          if (drag.can && Math.hypot(x - drag.x0, y - drag.y0) > 8) drag.moved = true;
        } else if (type === "up" && drag) {
          const d = drag; drag = null;
          if (d.btn) { if (btnAt(x, y) === d.btn) pressBtn(d.btn); ctx.dirty(); return; }
          if (!d.moved) { const now = performance.now(); if (now - lastTap > 40) { cur = d.ref; tapRef(d.ref); } lastTap = now; return; }
          // dropped on a partner?
          const cx = x - d.ox + cw / 2, cy = y - d.oy + ch / 2;
          const target = hitRef(cx, cy);
          if (target && !same(target, d.ref) && P.selectable(s, target) && P.pairs(P.cardAt(s, d.ref), P.cardAt(s, target))) {
            flyer.snap([{ c: P.cardAt(s, d.ref), x: x - d.ox, y: y - d.oy }]);
            tryRemove(d.ref, target);
          } else if (P.cardAt(s, d.ref).r === 13) tryRemove(d.ref);
          else { flyer.snap([{ c: P.cardAt(s, d.ref), x: x - d.ox, y: y - d.oy }]); flyer.start(layout()); ctx.sfx("error"); }
          ctx.dirty();
        }
      },
      serialize: () => (s ? { s, undo: undoStack.slice(-50) } : null),
      draw(g) {
        g.drawImage(bg, 0, 0, W, H);
        const sc = scale(), t = performance.now() / 1000;
        if (!s) { text(g, "Shuffling…", W / 2, H / 2, { size: 26, color: "#fff7e0", shadow: "rgba(0,0,0,.4)" }); return; }
        drawSlot(g, stockP[0], stockP[1], cw, ch, P.canDraw(s) && !s.stock.length ? "↻" : s.stock.length ? "" : "✕");
        drawSlot(g, wasteP[0], wasteP[1], cw, ch, "");
        drawSlot(g, discP[0], discP[1], cw, ch, "");
        const lab = { size: portrait ? 13 : 14, weight: 700, color: "rgba(255,247,224,.85)" };
        text(g, `Stock ${s.stock.length}`, stockP[0] + cw / 2, stockP[1] + ch + 14, lab);
        text(g, `Pass ${s.pass + 1}/${s.passes}`, wasteP[0] + cw / 2, wasteP[1] + ch + 14, lab);
        text(g, `${s.removed}/28`, discP[0] + cw / 2, discP[1] + ch + 14, lab);
        if (party.active) { party.draw(g, cw, ch, sc); fx.draw(g); return; }
        const list = layout();
        const dragging = drag && drag.moved ? cardName(P.cardAt(s, drag.ref)) : null;
        const selName = sel && P.cardAt(s, sel) ? cardName(P.cardAt(s, sel)) : null;
        const flying = [];
        for (const p of list) {
          const n = cardName(p.c);
          if (n === dragging) continue;
          const [fx2, fy, fl] = flyer.at(p.c, p.x, p.y);
          if (fl) { flying.push([p, fx2, fy]); continue; }
          const lift = n === selName ? -8 : 0;
          drawCard(g, p.c, fx2, fy + lift, cw, ch, { scale: sc, back: "#c0562a" });
          if (p.ref.t === "pyr" && !P.exposed(s, p.ref.k)) { g.fillStyle = "rgba(40,16,0,.22)"; rr(g, fx2, fy, cw, ch, cw * 0.09).fill(); }
          if (lift) { g.strokeStyle = "#ffd23f"; g.lineWidth = 3; rr(g, fx2, fy + lift, cw, ch, cw * 0.09).stroke(); }
        }
        for (const [p, fx2, fy] of flying) drawCard(g, p.c, fx2, fy, cw, ch, { scale: sc, back: "#c0562a" });
        if (dragging) {
          g.save(); g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 18; g.shadowOffsetY = 8;
          drawCard(g, P.cardAt(s, drag.ref), drag.x - drag.ox, drag.y - drag.oy, cw, ch, { scale: sc });
          g.restore();
        }
        // stock count bubble + selection partners glow
        if (sel && P.cardAt(s, sel)) for (const r of partnersOf(sel)) { const [x, y] = refPos(r); g.strokeStyle = `rgba(255,255,255,${0.35 + Math.sin(t * 6) * 0.25})`; g.lineWidth = 2.5; rr(g, x - 2, y - 2, cw + 4, ch + 4, 9).stroke(); }
        if (hint) {
          const a = 0.5 + Math.sin(t * 8) * 0.4;
          g.strokeStyle = `rgba(255,210,63,${a})`; g.lineWidth = 4;
          const refs = hint.kind === "draw" ? [{ t: "stock" }] : hint.refs;
          for (const r of refs) { const [x, y] = refPos(r); rr(g, x - 3, y - 3, cw + 6, ch + 6, 10).stroke(); }
        }
        if (cursorOn) { fixCur(); const [x, y] = refPos(cur); focusRing(g, x - 5, y - 5, cw + 10, ch + 10, sel ? "#ffd23f" : "#fff", t, 10); }
        fx.draw(g);
        for (const b of btns()) {
          g.fillStyle = b.on ? "rgba(40,14,0,.5)" : "rgba(40,14,0,.22)";
          rr(g, b.x, b.y, b.w, b.h, b.h / 2).fill();
          text(g, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: 16, color: b.on ? "#fff" : "rgba(255,255,255,.45)" });
        }
        if (tip > 0) {
          g.globalAlpha = Math.min(1, tip);
          const msg = "Pair uncovered cards that make 13 · J=11 Q=12 · Kings go alone";
          g.font = `600 ${portrait ? 14 : 15}px system-ui, sans-serif`; const tw = Math.min(W - 16, g.measureText(msg).width + 28);
          const ty = portrait ? pileY + ch + 40 : H - BAR - 26;
          g.fillStyle = "rgba(40,14,0,.72)"; rr(g, W / 2 - tw / 2, ty - 17, tw, 34, 17).fill();
          text(g, msg, W / 2, ty, { size: portrait ? 14 : 15, weight: 600, color: "#fff" });
          g.globalAlpha = 1;
        }
      },
    };
  },
};

// Warm desert-dusk backdrop with a low sun and dunes (cached).
function makeBackdrop(W, H) {
  const c = document.createElement("canvas");
  c.width = Math.round(W); c.height = Math.round(H);
  const g = c.getContext("2d");
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#3b1d4a"); sky.addColorStop(0.45, "#a2412c"); sky.addColorStop(0.75, "#d9822b"); sky.addColorStop(1, "#7a3b12");
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const sx = W / 2, sy = H * 0.42, R = Math.min(W, H) * 0.32;
  const glow = g.createRadialGradient(sx, sy, R * 0.2, sx, sy, R * 1.6);
  glow.addColorStop(0, "rgba(255,214,120,.55)"); glow.addColorStop(1, "rgba(255,214,120,0)");
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  g.fillStyle = "rgba(255,200,110,.28)"; g.beginPath(); g.arc(sx, sy, R, 0, Math.PI * 2); g.fill();
  const dune = (y, amp, col, ph) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 12) g.lineTo(x, y + Math.sin(x / W * Math.PI * 2 + ph) * amp + Math.sin(x / 90 + ph) * amp * 0.2); g.lineTo(W, H); g.fill(); };
  dune(H * 0.7, H * 0.025, "rgba(120,52,16,.55)", 0.4);
  dune(H * 0.8, H * 0.03, "rgba(92,38,10,.65)", 2.1);
  dune(H * 0.9, H * 0.02, "rgba(64,24,6,.75)", 4.0);
  for (let i = 0; i < W * H / 160; i++) { g.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,.02)" : "rgba(0,0,0,.03)"; g.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5); }
  return c;
}
