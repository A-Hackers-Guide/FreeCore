// Log Jam — slide the logs to float the raft out through the gap. Generated, solvable jams with par.
import { N, EXIT_ROW, generate, hint as hintInline, slideRange, applyMove, canMove, validLevel, isFree, clonePieces } from "../logic/logjam.js";
import { compute } from "../lib/worker.js";
import { text, rr, fillRR, focusRing, particles, alpha, shade } from "../lib/draw.js";

export default {
  size: (aspect) => (aspect >= 1.15 ? [1000, 680] : [640, Math.round(Math.min(1160, Math.max(880, 640 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    let st = null; // { pieces, start, par, moves, hints, hist }
    if (saved) {
      const ok = saved && validLevel(saved.pieces) && validLevel(saved.start) && saved.pieces.length === saved.start.length && Number.isInteger(saved.par) && saved.par >= 0
        && saved.pieces.every((p, i) => p.len === saved.start[i].len && !!p.h === !!saved.start[i].h && (p.h ? p.y === saved.start[i].y : p.x === saved.start[i].x));
      if (!ok) throw new Error("logjam: bad save");
      st = { pieces: clonePieces(saved.pieces), start: clonePieces(saved.start), par: saved.par, moves: Number(saved.moves) || 0, hints: Number(saved.hints) || 0,
        hist: Array.isArray(saved.hist) ? saved.hist.filter((h) => validLevel(h) && h.length === saved.pieces.length).map(clonePieces).slice(-300) : [] };
    }
    let gone = false, building = !st, done = false, outT = 0, msg = "", hintMove = null, hintT = 0, waitT = 0;
    let sel = 1, cursorOn = !!ctx.tv, grab = null, drag = null, busyHint = false;
    const fx = particles(ctx.lowFx ? 40 : 160);

    /* ---------------------------------------------------------- layout */
    const bank = 26;
    const area = wide ? { x: 36, y: 40, s: Math.min(H - 80, W - 400) } : { x: 20, y: 110, s: Math.min(W - 40, H - 110 - 170) };
    const T = Math.floor((area.s - bank * 2) / N);
    const BX = area.x + bank + Math.floor((area.s - bank * 2 - T * N) / 2), BY = area.y + bank;
    const btns = (() => {
      const defs = [["hint", "Hint (H)"], ["undo", "Undo (U)"], ["reset", "Restart (R)"]];
      if (wide) { const x = BX + T * N + bank + 50, w = W - x - 30; return defs.map(([k, l], i) => ({ k, l, x, y: BY + 170 + i * 80, w, h: 64 })); }
      const y = BY + T * N + bank + 34, w = (W - 40 - 24) / 3;
      return defs.map(([k, l], i) => ({ k, l: l.replace(/ \(.\)$/, ""), x: 20 + i * (w + 12), y, w, h: 76 }));
    })();
    const btnAt = (x, y) => btns.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    const rectOf = (p, off = 0) => ({ x: BX + (p.x + (p.h ? off : 0)) * T, y: BY + (p.y + (p.h ? 0 : off)) * T, w: (p.h ? p.len : 1) * T, h: (p.h ? 1 : p.len) * T });
    const pieceAt = (x, y) => { if (!st) return -1; const c = Math.floor((x - BX) / T), r = Math.floor((y - BY) / T); return st.pieces.findIndex((p) => (p.h ? r === p.y && c >= p.x && c < p.x + p.len : c === p.x && r >= p.y && r < p.y + p.len)); };
    const nameOf = (i) => (i === 0 ? "Raft" : "Log " + i);
    const dirWord = (p, d) => (p.h ? (d < 0 ? "left" : "right") : d < 0 ? "up" : "down");

    function hud() { ctx.hud(st ? { Moves: st.moves, Par: st.par, Hints: st.hints } : { Moves: "…" }); }

    /* ------------------------------------------------------- building */
    async function build() {
      const seed = ctx.seed >>> 0, diff = Math.max(0, Math.min(2, ctx.diff | 0));
      let lvl = await compute("logjam", "generate", [seed, diff]);
      if (gone) return;
      if (!lvl || !validLevel(lvl.pieces)) lvl = generate(seed, diff); // worker unavailable or stale: same jam, made here
      if (gone) return;
      st = { pieces: clonePieces(lvl.pieces), start: clonePieces(lvl.pieces), par: lvl.par, moves: 0, hints: 0, hist: [] };
      building = false;
      ctx.resetClock(0);
      ctx.announce(`Jam ready: ${st.pieces.length - 1} logs, par ${st.par}. Free the raft through the gap on the right.`);
      hud(); ctx.save(); ctx.dirty();
    }

    /* ----------------------------------------------------------- moves */
    function commit(m, { record = true } = {}) {
      if (!canMove(st.pieces, m)) { ctx.sfx("error"); return false; }
      if (record) { st.hist.push(clonePieces(st.pieces)); if (st.hist.length > 300) st.hist.shift(); st.moves++; }
      st.pieces = applyMove(st.pieces, m);
      hintMove = null; msg = "";
      ctx.sfx(m.i === 0 ? "whoosh" : "thud", { pitch: 0.9 + Math.abs(m.d) * 0.05 }); ctx.haptic("tap");
      ctx.announce(`${nameOf(m.i)} slid ${dirWord(st.pieces[m.i], m.d)} ${Math.abs(m.d)}`);
      hud(); ctx.save(); ctx.dirty();
      checkWin();
      return true;
    }
    function checkWin() {
      if (done || !isFree(st.pieces)) return;
      done = true; grab = null; drag = null; outT = 0;
      ctx.sfx("combo"); ctx.announce("Raft is free!", { assertive: true });
      const atPar = st.moves <= st.par;
      if (atPar) ctx.badge("par");
      if (atPar && ctx.diff === 2) ctx.badge("hardpar");
      if (ctx.diff === 2 && !st.hints) ctx.badge("nohint");
      if (!ctx.lowFx) { const r = rectOf(st.pieces[0]); fx.burst(r.x + r.w, r.y + r.h / 2, { n: 18, color: ["#bfefff", "#ffffff", "#ffcf5a"], speed: 140, life: 0.8, size: 4 }); }
      ctx.later(() => ctx.end({ won: true, score: st.moves, title: atPar ? "Perfect float!" : "The raft is free!", detail: `${st.moves} move${st.moves === 1 ? "" : "s"} · par ${st.par}${st.hints ? ` · ${st.hints} hint${st.hints > 1 ? "s" : ""}` : ""}` }), ctx.reducedMotion ? 400 : 1100);
    }
    function undo() {
      if (!st || done || !st.hist.length) return;
      grab = null; drag = null;
      st.pieces = st.hist.pop(); st.moves = Math.max(0, st.moves - 1);
      hintMove = null; ctx.sfx("flip"); ctx.announce("Undone"); hud(); ctx.save(); ctx.dirty();
    }
    function reset() {
      if (!st || done) return;
      grab = null; drag = null; hintMove = null;
      st.pieces = clonePieces(st.start); st.hist = []; st.moves = 0;
      ctx.sfx("whoosh"); ctx.announce("Jam restarted"); hud(); ctx.save(); ctx.dirty();
    }
    async function giveHint() {
      if (!st || done || busyHint) return;
      busyHint = true;
      const snap = clonePieces(st.pieces);
      let r = await compute("logjam", "hint", [snap]);
      if (gone) return;
      if (r === undefined) r = hintInline(snap);
      busyHint = false;
      if (!st || done || JSON.stringify(snap) !== JSON.stringify(st.pieces)) return;
      if (!r) { ctx.toast("No hint here."); return; }
      st.hints++; hintMove = r.move; hintT = 0; sel = r.move.i;
      msg = `Slide ${nameOf(r.move.i).toLowerCase()} ${dirWord(st.pieces[r.move.i], r.move.d)} ${Math.abs(r.move.d)} (${r.left} move${r.left === 1 ? "" : "s"} left at best)`;
      ctx.sfx("select"); ctx.announce("Hint: " + msg, { assertive: true });
      hud(); ctx.save();
    }

    /* -------------------------------------------------------- keyboard */
    const center = (p) => [p.x + (p.h ? p.len / 2 : 0.5), p.y + (p.h ? 0.5 : p.len / 2)];
    function nav(dir) {
      const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
      const [sx, sy] = center(st.pieces[sel]);
      let best = -1, bs = Infinity;
      st.pieces.forEach((p, i) => {
        if (i === sel) return;
        const [x, y] = center(p), vx = x - sx, vy = y - sy, along = vx * dx + vy * dy;
        if (along <= 0.2) return;
        const score = along + Math.abs(vx * dy - vy * dx) * 2;
        if (score < bs) { bs = score; best = i; }
      });
      if (best >= 0) { sel = best; ctx.sfx("move"); announceSel(); }
    }
    function announceSel() { const p = st.pieces[sel]; ctx.announce(`${nameOf(sel)}, ${p.h ? "lying, slides left and right" : "standing, slides up and down"}, row ${p.y + 1}, column ${p.x + 1}`); }
    function toggleGrab() {
      if (done) return;
      if (grab) { grab = null; ctx.sfx("click"); ctx.announce("Let go"); return; }
      const p = st.pieces[sel];
      grab = { i: sel, from: p.h ? p.x : p.y, counted: false, snap: clonePieces(st.pieces) };
      ctx.sfx("select"); ctx.announce(`Grabbed ${nameOf(sel).toLowerCase()}. Arrows slide it ${p.h ? "left and right" : "up and down"}`);
    }
    function slideHeld(dir) {
      const p = st.pieces[grab.i];
      const d = p.h ? (dir === "left" ? -1 : dir === "right" ? 1 : 0) : dir === "up" ? -1 : dir === "down" ? 1 : 0;
      if (!d) { grab = null; nav(dir); return; }
      if (!canMove(st.pieces, { i: grab.i, d })) { ctx.sfx("error"); return; }
      st.pieces = applyMove(st.pieces, { i: grab.i, d });
      const now = st.pieces[grab.i].h ? st.pieces[grab.i].x : st.pieces[grab.i].y;
      if (now === grab.from && grab.counted) { st.hist.pop(); st.moves--; grab.counted = false; }
      else if (now !== grab.from && !grab.counted) { st.hist.push(grab.snap); st.moves++; grab.counted = true; }
      hintMove = null; msg = "";
      ctx.sfx(grab.i === 0 ? "whoosh" : "move"); ctx.announce(`${nameOf(grab.i)} ${dirWord(st.pieces[grab.i], d)}`);
      hud(); ctx.save(); ctx.dirty();
      checkWin();
    }

    hud();
    if (building) build();

    return {
      get animating() { return true; },
      update(dt) { fx.update(dt); hintT += dt; waitT += dt; if (done) outT = Math.min(1, outT + dt / 0.8); },
      button(b, pl, repeat) {
        if (!st || done) return;
        if (["up", "down", "left", "right"].includes(b)) {
          if (!cursorOn) { cursorOn = true; announceSel(); return; }
          if (grab) slideHeld(b); else nav(b);
        } else if (b === "a" && !repeat) { cursorOn = true; toggleGrab(); }
        else if (b === "b" && !repeat) undo();
        else if (b === "c" && !repeat) giveHint();
      },
      key(e) {
        const k = e.key.toLowerCase();
        if (!st) return false;
        if ((e.ctrlKey || e.metaKey) && k === "z") { undo(); return true; }
        if (e.ctrlKey || e.metaKey) return false;
        if (k === "tab") { if (done) return true; grab = null; cursorOn = true; sel = (sel + (e.shiftKey ? st.pieces.length - 1 : 1)) % st.pieces.length; ctx.sfx("move"); announceSel(); return true; }
        if (k === "h") { giveHint(); return true; }
        if (k === "u") { undo(); return true; }
        if (k === "r") { reset(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (!st) return;
        if (type === "down") {
          const b = btnAt(x, y);
          if (b) { ({ hint: giveHint, undo, reset })[b.k](); return; }
          if (done) return;
          const i = pieceAt(x, y);
          if (i < 0) return;
          cursorOn = false; grab = null; sel = i;
          drag = { i, x0: x, y0: y, off: 0, range: slideRange(st.pieces, i) };
        } else if (type === "move" && drag) {
          const p = st.pieces[drag.i];
          const raw = ((p.h ? x - drag.x0 : y - drag.y0) / T);
          drag.off = Math.max(drag.range.min, Math.min(drag.range.max, raw));
        } else if (type === "up" && drag) {
          const d = Math.round(drag.off), i = drag.i;
          drag = null;
          if (d) commit({ i, d });
        }
      },
      serialize: () => (st ? { pieces: st.pieces, start: st.start, par: st.par, moves: st.moves, hints: st.hints, hist: st.hist.slice(-120) } : null),
      destroy() { gone = true; },
      get debug() { return { st, building, done, sel, grab: !!grab, BX, BY, T, btns }; },
      draw(g) { drawAll(g); },
    };

    /* ------------------------------------------------------------ draw */
    function drawLog(g, r, p, i) {
      const pad = T * 0.08, x = r.x + pad, y = r.y + pad, w = r.w - pad * 2, hh = r.h - pad * 2;
      g.fillStyle = "rgba(0,0,0,.25)"; rr(g, x + 3, y + 5, w, hh, Math.min(w, hh) / 2).fill();
      const gr = p.h ? g.createLinearGradient(0, y, 0, y + hh) : g.createLinearGradient(x, 0, x + w, 0);
      gr.addColorStop(0, "#c48a4e"); gr.addColorStop(0.5, "#a06a36"); gr.addColorStop(1, "#6e4420");
      g.fillStyle = gr; rr(g, x, y, w, hh, Math.min(w, hh) / 2).fill();
      g.strokeStyle = "rgba(60,34,12,.55)"; g.lineWidth = 2;
      g.beginPath();
      for (let k = 1; k < p.len * 2; k++) {
        if (p.h) { const lx = x + (w * k) / (p.len * 2); g.moveTo(lx, y + hh * 0.3); g.lineTo(lx + T * 0.15, y + hh * 0.3); }
        else { const ly = y + (hh * k) / (p.len * 2); g.moveTo(x + w * 0.65, ly); g.lineTo(x + w * 0.65, ly + T * 0.15); }
      }
      g.stroke();
      // cut end with rings
      const ex = p.h ? x + w - hh / 2 : x + w / 2, ey = p.h ? y + hh / 2 : y + hh - w / 2, er = Math.min(w, hh) * 0.36;
      g.fillStyle = "#e3b77a"; g.beginPath(); g.arc(ex, ey, er, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#a06a36"; g.lineWidth = 1.5; g.beginPath(); g.arc(ex, ey, er * 0.6, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(ex, ey, er * 0.25, 0, Math.PI * 2); g.stroke();
      text(g, String(i), p.h ? x + hh / 2 : x + w / 2, p.h ? y + hh / 2 : y + w / 2, { size: Math.max(12, T * 0.24), color: "rgba(255,240,215,.85)", weight: 800 });
    }
    function drawRaft(g, r) {
      const pad = T * 0.1, x = r.x + pad, y = r.y + pad, w = r.w - pad * 2, hh = r.h - pad * 2;
      g.fillStyle = "rgba(0,0,0,.25)"; rr(g, x + 3, y + 5, w, hh, 8).fill();
      for (let k = 0; k < 4; k++) fillRR(g, x, y + (hh * k) / 4 + 1, w, hh / 4 - 2, 4, k % 2 ? "#ffd977" : "#f4c24f");
      g.strokeStyle = "#8a5a00"; g.lineWidth = 2; rr(g, x, y, w, hh, 8).stroke();
      // mast, sail and flag: the raft's shape tells it apart, not just its colour
      const mx = x + w * 0.42;
      g.strokeStyle = "#5a3a10"; g.lineWidth = 4; g.beginPath(); g.moveTo(mx, y + hh * 0.85); g.lineTo(mx, y - hh * 0.55); g.stroke();
      g.fillStyle = "#ffffff"; g.beginPath(); g.moveTo(mx + 3, y - hh * 0.5); g.lineTo(mx + 3, y + hh * 0.6); g.lineTo(mx + w * 0.42, y + hh * 0.6); g.closePath(); g.fill();
      g.strokeStyle = "#7a8a99"; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = "#e5484d"; g.beginPath(); g.moveTo(mx, y - hh * 0.55); g.lineTo(mx - w * 0.18, y - hh * 0.42); g.lineTo(mx, y - hh * 0.3); g.closePath(); g.fill();
    }
    function arrow(g, x, y, dx, dy, s, color) {
      g.fillStyle = color; g.beginPath();
      g.moveTo(x + dx * s, y + dy * s); g.lineTo(x - dy * s * 0.6, y + dx * s * 0.6); g.lineTo(x + dy * s * 0.6, y - dx * s * 0.6); g.closePath(); g.fill();
    }
    function drawAll(g) {
      const t = performance.now() / 1000;
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#3d6b3a"); bg.addColorStop(1, "#24452a");
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      // banks + river
      fillRR(g, BX - bank, BY - bank, T * N + bank * 2, T * N + bank * 2, 18, "#7a5230");
      const wg = g.createLinearGradient(BX, BY, BX + T * N, BY + T * N); wg.addColorStop(0, "#3a9cc4"); wg.addColorStop(1, "#1f6f96");
      g.fillStyle = wg; g.fillRect(BX, BY, T * N, T * N);
      g.fillRect(BX + T * N - 2, BY + EXIT_ROW * T, bank + 4, T); // the gap
      g.fillStyle = "#3a9cc4"; g.fillRect(BX + T * N + bank, BY + EXIT_ROW * T + T * 0.1, W, T * 0.8);
      g.strokeStyle = "rgba(255,255,255,.12)"; g.lineWidth = 2;
      for (let k = 0; k < 9; k++) {
        const yy = BY + ((k + 0.5) * T * N) / 9, ph = ctx.reducedMotion ? 0 : t * 0.8 + k;
        g.beginPath(); for (let xx = 0; xx <= T * N; xx += 12) { const v = Math.sin(xx / 30 + ph) * 3; xx ? g.lineTo(BX + xx, yy + v) : g.moveTo(BX + xx, yy + v); } g.stroke();
      }
      g.strokeStyle = "rgba(255,255,255,.08)"; g.lineWidth = 1;
      for (let k = 1; k < N; k++) { g.beginPath(); g.moveTo(BX + k * T, BY); g.lineTo(BX + k * T, BY + T * N); g.moveTo(BX, BY + k * T); g.lineTo(BX + T * N, BY + k * T); g.stroke(); }
      text(g, "EXIT", BX + T * N + bank / 2, BY + EXIT_ROW * T - 12, { size: 13, color: "#f4e6c8", weight: 800 });
      if (!st) {
        text(g, "Building the jam…", BX + (T * N) / 2, BY + (T * N) / 2, { size: 26, color: "#fff", shadow: "rgba(0,0,0,.4)" });
        const dots = Math.floor(waitT * 3) % 4;
        text(g, "• ".repeat(dots + 1).trim(), BX + (T * N) / 2, BY + (T * N) / 2 + 40, { size: 22, color: "#d8f1ff" });
        return;
      }
      st.pieces.forEach((p, i) => {
        let off = drag && drag.i === i ? drag.off : 0;
        if (i === 0 && done) off += ctx.reducedMotion ? 0 : outT * outT * 3.2;
        const r = rectOf(p, off);
        if (i === 0) drawRaft(g, r); else drawLog(g, r, p, i);
      });
      if (hintMove && !done) {
        const p = st.pieces[hintMove.i], r = rectOf(p);
        g.strokeStyle = ctx.pal.info; g.lineWidth = 5; g.globalAlpha = ctx.reducedMotion ? 1 : 0.6 + 0.4 * Math.sin(hintT * 7);
        rr(g, r.x + 3, r.y + 3, r.w - 6, r.h - 6, 12).stroke(); g.globalAlpha = 1;
        const tgt = rectOf(p, hintMove.d);
        g.setLineDash([8, 6]); g.strokeStyle = alpha(ctx.pal.info, 0.8); g.lineWidth = 3; rr(g, tgt.x + 6, tgt.y + 6, tgt.w - 12, tgt.h - 12, 10).stroke(); g.setLineDash([]);
      }
      if ((cursorOn || grab) && !done) {
        const p = st.pieces[sel], r = rectOf(p);
        if (grab) {
          g.strokeStyle = "#ffffff"; g.lineWidth = 6; rr(g, r.x + 2, r.y + 2, r.w - 4, r.h - 4, 12).stroke();
          const s = T * 0.16;
          if (p.h) { arrow(g, r.x - s * 0.4, r.y + r.h / 2, -1, 0, s, "#fff"); arrow(g, r.x + r.w + s * 0.4, r.y + r.h / 2, 1, 0, s, "#fff"); }
          else { arrow(g, r.x + r.w / 2, r.y - s * 0.4, 0, -1, s, "#fff"); arrow(g, r.x + r.w / 2, r.y + r.h + s * 0.4, 0, 1, s, "#fff"); }
        } else focusRing(g, r.x + 2, r.y + 2, r.w - 4, r.h - 4, "#ffd23f", t, 12);
      }
      fx.draw(g);
      const info = done ? "The raft is free!" : msg || (grab ? `Holding ${nameOf(grab.i).toLowerCase()}: arrows slide it, A lets go` : "Slide logs along their length to clear the way.");
      if (wide) {
        const x = BX + T * N + bank + 50, w = W - x - 30;
        text(g, `Moves ${st.moves}`, x + w / 2, BY + 24, { size: 28, color: "#fff4dc", weight: 800 });
        text(g, `Par ${st.par}`, x + w / 2, BY + 62, { size: 20, color: "#d9c9a8" });
        wrap(g, info, x + w / 2, BY + 104, w, 17, "#f4e6c8");
      } else {
        text(g, `Moves ${st.moves}  ·  Par ${st.par}`, W / 2, 30, { size: 24, color: "#fff4dc", weight: 800 });
        wrap(g, info, W / 2, 66, W - 40, 17, "#f4e6c8");
      }
      for (const b of btns) { fillRR(g, b.x, b.y, b.w, b.h, 16, "rgba(20,30,18,.7)"); g.strokeStyle = shade("#7a5230", 0.2); g.lineWidth = 2; rr(g, b.x, b.y, b.w, b.h, 16).stroke(); text(g, b.l, b.x + b.w / 2, b.y + b.h / 2, { size: wide ? 19 : 20, color: "#fff4dc" }); }
    }
    function wrap(g, s, x, y, w, size, color) {
      g.font = `600 ${size}px system-ui, sans-serif`;
      const words = s.split(" "), lines = [];
      let line = "";
      for (const wd of words) { const tst = line ? line + " " + wd : wd; if (g.measureText(tst).width > w - 10 && line) { lines.push(line); line = wd; } else line = tst; }
      if (line) lines.push(line);
      lines.slice(0, 3).forEach((l, k) => text(g, l, x, y + k * (size + 7), { size, color, weight: 600 }));
    }
  },
};
