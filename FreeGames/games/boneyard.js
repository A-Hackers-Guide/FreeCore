// Boneyard — double-six dominoes (draw or block game) vs 1–3 computer players or hot-seat.
import { newRound, legalPlays, play, draw, pass, mustDraw, mustPass, ends, chooseMove, gameWinner, handPips, fitChain, layoutChain, isDouble, clone } from "../logic/boneyard.js";
import { mulberry32 } from "../lib/rng.js";
import { text, rr, fillRR, circle, shade, alpha, particles, ease, lerp, clamp, TAU } from "../lib/draw.js";

const AI_NAMES = ["Ash", "Wren", "Moss"];
const PIP_COL = ["#000", "#b3261e", "#1d5fa3", "#23804e", "#6c3aa0", "#c25a12", "#127682"];
// pip spots on a 3×3 grid (-1..1), for a vertical half
const SPOTS = [[], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]]];

export default {
  size: (aspect) => (aspect >= 1 ? [1200, clamp(Math.round(1200 / aspect), 660, 900)] : [720, clamp(Math.round(720 / aspect), 1040, 1600)]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    const pvp = ctx.mode === "pvp";
    const rules = ctx.opt("rules") === "block" ? "block" : "draw";
    const n = pvp ? 2 : 1 + clamp(Number(ctx.opt("opps")) || 1, 1, 3);
    const target = Number(ctx.opt("target")) || 100;
    const names = pvp ? ["Player 1", "Player 2"] : [ctx.profile || "You", ...AI_NAMES.slice(0, n - 1)];
    const you = (p) => (pvp ? names[p] : p === 0 ? "You" : names[p]);
    const isAI = (p) => !pvp && p > 0;
    const pcol = (p) => ctx.pal.players[p % 4];
    const big = ctx.bigUI ? 1.12 : 1;

    let st, scores, round = 1, summary = null, shown = -1, gate = false, sel = -1, choices = null, endPick = 0, hc = 0, curOn = false;
    // Undo (vs the computer): a snapshot before each of your plays / draws / passes; undoing also
    // takes back the computer turns that followed. Cleared at the end of a round. `gen` drops any
    // computer turn that was already scheduled when you undo.
    let undoStack = [], gen = 0;
    let thinking = false, anim = null, flash = null, msg = null, humanMoves = 0, shakeT = 0, shakeI = -1, focusBtn = false;
    const parts = particles(ctx.lowFx ? 60 : 300);
    const roundRng = (r) => mulberry32((ctx.seed ^ Math.imul(r, 2654435761)) >>> 0);

    if (saved && saved.st) {
      ({ st, scores, round, summary, shown } = saved);
      humanMoves = 9;
    } else {
      st = newRound(n, roundRng(1), { rules });
      scores = Array(n).fill(0);
    }

    /* ---------------------------------------------------------- layout */
    const R = wide
      ? { opp: { x: 12, y: 10, w: W - 24, h: 92 }, board: { x: 20, y: 112, w: W - 40, h: H - 112 - 206 }, hand: { x: 20, y: H - 188, w: W - 40 - 250, h: 178 }, side: { x: W - 254, y: H - 196, w: 236, h: 186 } }
      : { opp: { x: 12, y: 10, w: W - 24, h: 124 }, board: { x: 16, y: 146, w: W - 32, h: H - 146 - 470 }, hand: { x: 16, y: H - 348, w: W - 32, h: 334 }, side: { x: 16, y: H - 456, w: W - 32, h: 96 } };
    if (wide && ctx.lefty) { R.side.x = 18; R.hand.x = 18 + 250; }
    const btnRect = () => (wide ? { x: R.side.x, y: R.side.y + 96, w: R.side.w, h: 82 } : { x: R.side.x + R.side.w - 250, y: R.side.y + 8, w: 250, h: 80 });
    const stockRect = () => (wide ? { x: R.side.x, y: R.side.y, w: R.side.w, h: 88 } : { x: R.side.x, y: R.side.y + 8, w: R.side.w - 266, h: 80 });

    const viewer = () => (pvp ? (shown === st.turn && !gate ? st.turn : -1) : 0);
    const humanTurn = () => !st.over && !summary && !isAI(st.turn) && !gate && !anim && !thinking && (!pvp || shown === st.turn);
    const legal = () => (humanTurn() ? legalPlays(st) : []);
    const others = () => { const v = pvp ? (shown >= 0 ? shown : st.turn) : 0; const o = []; for (let k = 1; k < n; k++) o.push((v + k) % n); return o; };
    const oppRect = (k, m) => { const w = R.opp.w / m; return { x: R.opp.x + k * w + 4, y: R.opp.y, w: w - 8, h: R.opp.h }; };

    function handLayout(p = viewer()) {
      if (p < 0) return [];
      const hand = st.hands[p], N = hand.length, A = R.hand, gap = 10, top = A.y + 34, ah = A.h - 38;
      let hw = wide ? 58 : 76, per = 1, rows = 1;
      for (; hw >= 22; hw -= 2) {
        per = Math.max(1, Math.floor((A.w + gap) / (hw + gap)));
        rows = Math.ceil(N / per);
        if (rows * (hw * 2 + gap) - gap <= ah) break;
      }
      const out = [];
      for (let i = 0; i < N; i++) {
        const r = Math.floor(i / per), inRow = Math.min(per, N - r * per), c = i % per;
        const rowW = inRow * (hw + gap) - gap, x0 = A.x + (A.w - rowW) / 2;
        const y0 = top + (ah - (rows * (hw * 2 + gap) - gap)) / 2 + r * (hw * 2 + gap);
        out.push({ x: x0 + c * (hw + gap), y: y0 - (i === sel ? 16 : 0), w: hw, h: hw * 2, per });
      }
      return out;
    }
    function boardLayout() {
      const fit = fitChain(st.chain, st.left, R.board, wide ? 50 : 48, 12);
      return fit;
    }

    /* ------------------------------------------------------------ flow */
    function hud() {
      const turn = summary ? "—" : thinking ? "Thinking…" : you(st.turn);
      if (pvp) ctx.hud({ Round: round, P1: scores[0], P2: scores[1], Turn: turn });
      else ctx.hud({ Round: round, You: scores[0], Turn: turn });
    }
    function say(t) { msg = { t, life: 2.2 }; ctx.dirty(); if (ctx.announce) ctx.announce(t); }
    function step() {
      hud();
      if (st.over || summary) return;
      const p = st.turn;
      if (isAI(p)) {
        thinking = true; hud();
        const g0 = gen;
        ctx.later(() => { if (g0 === gen) aiTurn(); }, 520 + Math.round(ctx.rng() * 260));
      } else {
        if (pvp && shown !== p) { gate = true; sel = -1; choices = null; }
        hc = clamp(hc, 0, Math.max(0, st.hands[p].length - 1));
      }
      ctx.dirty();
    }
    function aiTurn() {
      thinking = false;
      if (st.over || summary) return;
      const p = st.turn;
      let drew = 0;
      while (mustDraw(st)) { draw(st); drew++; }
      if (drew) { ctx.sfx("deal"); say(`${names[p]} drew ${drew} from the boneyard`); }
      if (mustPass(st)) {
        pass(st); ctx.sfx("click");
        say(`${names[p]} can't play and passes`);
        ctx.save();
        if (st.over) return endRound();
        const g0 = gen;
        hud(); return ctx.later(() => { if (g0 === gen) step(); }, 380);
      }
      const mv = chooseMove(st, p, ctx.diff, ctx.rng);
      doPlay(mv);
    }
    function srcFor(p, i) {
      const v = viewer();
      if (p === v) { const L = handLayout(); const r = L[i]; if (r) return [r.x + r.w / 2, r.y + r.h / 2]; }
      const o = others(), k = o.indexOf(p);
      if (k >= 0) { const r = oppRect(k, o.length); return [r.x + r.w / 2, r.y + r.h / 2]; }
      return [W / 2, H];
    }
    function snapshot() { if (!pvp) { undoStack.push({ st: clone(st), scores: scores.slice(), humanMoves }); if (undoStack.length > 60) undoStack.shift(); } }
    const canUndo = () => !pvp && undoStack.length > 0 && !summary && !anim && !st.over;
    function undo() {
      if (!canUndo()) { ctx.sfx("error"); return; }
      const u = undoStack.pop();
      gen++;
      st = u.st; scores = u.scores; humanMoves = u.humanMoves;
      thinking = false; sel = -1; choices = null; flash = null; focusBtn = false;
      hc = clamp(hc, 0, Math.max(0, st.hands[0].length - 1));
      say("Move taken back"); ctx.sfx("flip"); ctx.save(); hud(); ctx.dirty();
      step();
    }
    const undoRect = () => ({ x: R.board.x + R.board.w - 74, y: R.board.y + 6, w: 68, h: 46 });
    function doPlay(mv) {
      const p = st.turn;
      if (!isAI(p)) snapshot();
      const [fx, fy] = srcFor(p, mv.i);
      const e = play(st, mv);
      anim = { e, fx, fy, t: 0 };
      sel = -1; choices = null;
      if (!isAI(p)) humanMoves++;
      if (ctx.announce && e) ctx.announce(`${names[p]} played ${e.l}-${e.r}`);
      ctx.sfx("select"); ctx.haptic("tap");
      ctx.save(); hud();
    }
    function landed() {
      const t = anim; anim = null;
      ctx.sfx("place", { pitch: t.e.l === t.e.r ? 1.25 : 1 });
      const L = boardLayout().L, idx = st.chain.indexOf(t.e), tl = L.tiles[idx];
      if (tl && !ctx.lowFx) parts.burst(tl.x, tl.y, { n: 8, color: ["#f4e6c8", "#d9b56a"], speed: 90, life: 0.4, size: 4 });
      if (st.over) return endRound();
      step();
    }
    function endRound() {
      undoStack = [];
      const o = st.over;
      if (o.winner != null) scores[o.winner] += o.points;
      const gw = gameWinner(scores, target);
      summary = { winner: o.winner, reason: o.reason, points: o.points, pips: o.pips, hands: st.hands.map((h) => h.map((t) => t.slice())), final: gw >= 0 };
      thinking = false; sel = -1; choices = null; gate = false;
      const good = pvp ? o.winner != null : o.winner === 0;
      if (good) { ctx.sfx("combo"); if (!ctx.lowFx) for (let i = 0; i < 4; i++) parts.burst(W * (0.2 + i * 0.2), H * 0.4, { n: 18, color: ["#ffd76a", "#fff3d6", pcol(o.winner ?? 0)], speed: 260, life: 1, gravity: 300, size: 5 }); }
      else ctx.sfx(o.winner == null ? "thud" : "error");
      if (!pvp && o.winner === 0 && o.reason === "domino") ctx.badge("domino");
      ctx.save(); hud(); ctx.dirty();
    }
    function nextRound() {
      if (!summary) return;
      if (summary.final) return finishGame();
      const starter = summary.winner ?? (st.turn + 1) % n;
      round++;
      st = newRound(n, roundRng(round), { rules, starter });
      summary = null; shown = -1; sel = -1; choices = null; hc = 0;
      ctx.sfx("deal"); ctx.save();
      step();
    }
    function finishGame() {
      const gw = gameWinner(scores, target);
      const detail = names.map((nm, p) => `${you(p)} ${scores[p]}`).join(" · ") + ` · ${round} round${round > 1 ? "s" : ""}`;
      if (pvp) return ctx.end({ title: `${names[gw]} wins!`, detail });
      const won = gw === 0;
      if (won && n === 4) ctx.badge("table");
      if (won && scores.slice(1).every((v) => v === 0)) ctx.badge("shutout");
      ctx.end({ won, title: won ? "You win the game!" : `${names[gw]} wins the game`, detail });
    }
    function humanDrawOrPass() {
      if (!humanTurn()) return;
      if (mustDraw(st)) {
        snapshot();
        draw(st); ctx.sfx("deal"); ctx.haptic("tap");
        flash = { i: st.hands[st.turn].length - 1, t: 0.8 };
        hc = st.hands[st.turn].length - 1;
        ctx.save(); hud();
      } else if (mustPass(st)) {
        const who = st.turn;
        snapshot();
        pass(st); ctx.sfx("click"); say(`${pvp ? names[who] : "You"} passed`);
        focusBtn = false;
        ctx.save();
        if (st.over) return endRound();
        step();
      }
    }
    function pickTile(i) {
      if (!humanTurn()) return;
      const mv = legal().filter((m) => m.i === i);
      if (!mv.length) { ctx.sfx("error"); shakeT = 0.35; shakeI = i; if (sel >= 0) { sel = -1; choices = null; } return; }
      if (mv.length === 1) return doPlay(mv[0]);
      if (sel === i) { return doPlay(mv[endPick] || mv[0]); }
      sel = i; choices = mv; endPick = 0; ctx.sfx("select");
    }

    /* ----------------------------------------------------------- input */
    function hitRect(r, x, y, pad = 0) { return r && x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad; }
    function ghostRects() {
      if (!choices) return [];
      const { S } = boardLayout();
      const L = layoutChain(st.chain, st.left, R.board, S);
      return choices.map((m) => { const g = L.ghost[m.side] || L.ghost.R; return { m, x: g.x - g.w / 2, y: g.y - g.h / 2, w: g.w, h: g.h }; });
    }

    hud();
    if (!summary && !st.over) step();
    else if (st.over && !summary) endRound();

    return {
      get animating() { return !!anim || thinking || !!flash || !!msg || parts.list.length > 0 || sel >= 0 || curOn || gate || shakeT > 0 || humanTurn(); },
      update(dt) {
        parts.update(dt);
        if (anim) { anim.t += dt / 0.32; if (anim.t >= 1) landed(); }
        if (flash) { flash.t -= dt; if (flash.t <= 0) flash = null; }
        if (msg) { msg.life -= dt; if (msg.life <= 0) msg = null; }
        if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
      },
      button(b, p, repeat) {
        if (gate) { if (b === "a" && !repeat) { gate = false; shown = st.turn; ctx.sfx("flip"); hud(); } return; }
        if (summary) { if (b === "a" && !repeat) nextRound(); return; }
        if (!humanTurn()) return;
        const hand = st.hands[st.turn];
        if (choices) {
          if (b === "left" || b === "up") { endPick = 0; ctx.sfx("move"); }
          else if (b === "right" || b === "down") { endPick = choices.length - 1; ctx.sfx("move"); }
          else if (b === "a" && !repeat) doPlay(choices[endPick]);
          else if (b === "b") { sel = -1; choices = null; ctx.sfx("flip"); }
          return;
        }
        const stuck = legal().length === 0;
        if (b === "c" && !repeat) return humanDrawOrPass();
        if (b === "b" && !repeat) return undo();
        if (["left", "right", "up", "down"].includes(b)) {
          if (!curOn) { curOn = true; ctx.sfx("move"); return; }
          const per = handLayout()[0]?.per || 7;
          if (b === "left") hc = (hc + hand.length - 1) % hand.length;
          else if (b === "right") hc = (hc + 1) % hand.length;
          else if (b === "up") { if (focusBtn) focusBtn = false; else hc = Math.max(0, hc - per); }
          else if (b === "down") { if (hc + per < hand.length) hc += per; else if (stuck) focusBtn = true; }
          ctx.sfx("move");
          return;
        }
        if (b === "a" && !repeat) {
          curOn = true;
          if (stuck || focusBtn) humanDrawOrPass();
          else pickTile(hc);
        }
      },
      pointer(type, x, y) {
        if (type !== "down") return;
        curOn = false;
        if (gate) { gate = false; shown = st.turn; ctx.sfx("flip"); hud(); return; }
        if (summary) { nextRound(); return; }
        if (canUndo() && hitRect(undoRect(), x, y, 6)) return undo();
        if (!humanTurn()) return;
        for (const g of ghostRects()) if (hitRect(g, x, y, 22)) return doPlay(g.m);
        const L = handLayout();
        for (let i = L.length - 1; i >= 0; i--) if (hitRect(L[i], x, y, 4)) { hc = i; return pickTile(i); }
        if (hitRect(btnRect(), x, y) || hitRect(stockRect(), x, y)) return humanDrawOrPass();
        if (choices) { sel = -1; choices = null; }
      },
      key(e) { if ((e.key === "u" || e.key === "U" || (e.key === "z" && (e.ctrlKey || e.metaKey))) && !pvp) { undo(); return true; } return false; },
      serialize: () => ({ st, scores, round, summary, shown: pvp ? -1 : shown }),
      draw(g) { drawAll(g); },
    };

    /* ------------------------------------------------------------ draw */
    function pip(g, x, y, r, v) {
      circle(g, x, y, r, PIP_COL[v]);
      g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.arc(x, y - r * 0.2, r * 0.75, Math.PI, TAU); g.fill();
      g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = Math.max(0.8, r * 0.25); g.beginPath(); g.arc(x, y, r * 0.95, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    }
    function half(g, cx, cy, s, v, horiz) {
      const o = s * 0.26, r = s * 0.085;
      for (const [a, b] of SPOTS[v]) { const dx = horiz ? b : a, dy = horiz ? -a : b; pip(g, cx + dx * o, cy + dy * o, r, v); }
    }
    // A = value at top (vertical) or left (horizontal)
    function tile(g, x, y, w, h, A, B, { a = 1, dim = false, glow = null } = {}) {
      const horiz = w > h, s = Math.min(w, h), r = s * 0.17;
      g.save(); g.globalAlpha = a;
      if (glow) { g.shadowColor = glow; g.shadowBlur = s * 0.6; }
      fillRR(g, x + s * 0.03, y + s * 0.09, w, h, r, "rgba(0,0,0,.38)");
      g.shadowBlur = 0;
      const grd = g.createLinearGradient(x, y, x + w * 0.3, y + h);
      grd.addColorStop(0, "#fffaf0"); grd.addColorStop(1, "#e3d5b8");
      g.fillStyle = grd; rr(g, x, y, w, h, r).fill();
      g.strokeStyle = "#a8956f"; g.lineWidth = Math.max(1, s * 0.03); rr(g, x, y, w, h, r).stroke();
      g.fillStyle = "rgba(255,255,255,.55)"; rr(g, x + s * 0.08, y + s * 0.06, w - s * 0.16, s * 0.1, s * 0.05).fill();
      g.strokeStyle = "#8a7756"; g.lineWidth = Math.max(1, s * 0.045);
      g.beginPath();
      if (horiz) { g.moveTo(x + w / 2, y + s * 0.14); g.lineTo(x + w / 2, y + h - s * 0.14); } else { g.moveTo(x + s * 0.14, y + h / 2); g.lineTo(x + w - s * 0.14, y + h / 2); }
      g.stroke();
      if (horiz) { half(g, x + s / 2, y + s / 2, s, A, true); half(g, x + s * 1.5, y + s / 2, s, B, true); }
      else { half(g, x + s / 2, y + s / 2, s, A, false); half(g, x + s / 2, y + s * 1.5, s, B, false); }
      const pg = g.createRadialGradient(x + w / 2 - s * 0.02, y + h / 2 - s * 0.02, 0, x + w / 2, y + h / 2, s * 0.08);
      pg.addColorStop(0, "#fff0b8"); pg.addColorStop(1, "#a87a22");
      circle(g, x + w / 2, y + h / 2, s * 0.07, pg);
      if (dim) { g.fillStyle = "rgba(20,30,30,.42)"; rr(g, x, y, w, h, r).fill(); }
      g.restore();
    }
    function back(g, x, y, w, h) {
      const s = Math.min(w, h), r = s * 0.18;
      fillRR(g, x + 1, y + 2, w, h, r, "rgba(0,0,0,.35)");
      const grd = g.createLinearGradient(x, y, x, y + h);
      grd.addColorStop(0, "#5a3d2c"); grd.addColorStop(1, "#2c1c13");
      g.fillStyle = grd; rr(g, x, y, w, h, r).fill();
      g.strokeStyle = "#c9a35a"; g.lineWidth = Math.max(1, s * 0.07);
      g.beginPath(); g.moveTo(x + w / 2, y + h * 0.18); g.lineTo(x + w * 0.78, y + h / 2); g.lineTo(x + w / 2, y + h * 0.82); g.lineTo(x + w * 0.22, y + h / 2); g.closePath(); g.stroke();
    }
    function chainTile(g, t, e, opts) {
      let A, B;
      if (t.w > t.h) [A, B] = t.dir > 0 ? [t.near, t.far] : [t.far, t.near];
      else [A, B] = t.dir === -2 ? [t.far, t.near] : [t.near, t.far];
      tile(g, t.x - t.w / 2, t.y - t.h / 2, t.w, t.h, A, B, opts);
    }
    function button(g, r, label, sub, on, focus) {
      const tt = performance.now() / 1000;
      g.save();
      if (on) { g.shadowColor = "#ffd36a"; g.shadowBlur = 14 + Math.sin(tt * 5) * 6; }
      const grd = g.createLinearGradient(0, r.y, 0, r.y + r.h);
      grd.addColorStop(0, on ? "#f2c45a" : "#2d4a48"); grd.addColorStop(1, on ? "#c08a1e" : "#1c3130");
      g.fillStyle = grd; rr(g, r.x, r.y, r.w, r.h, 16).fill();
      g.restore();
      g.strokeStyle = on ? "#fff1c4" : "rgba(255,255,255,.12)"; g.lineWidth = 2; rr(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 15).stroke();
      text(g, label, r.x + r.w / 2, r.y + r.h / 2 - (sub ? 10 : 0), { size: 26 * big, color: on ? "#3a2400" : "rgba(255,255,255,.6)", weight: 800 });
      if (sub) text(g, sub, r.x + r.w / 2, r.y + r.h / 2 + 18, { size: 14 * big, color: on ? "#5a3a00" : "rgba(255,255,255,.45)", weight: 600 });
      if (focus) { g.strokeStyle = "#fff"; g.lineWidth = 3 + Math.sin(tt * 6); rr(g, r.x - 5, r.y - 5, r.w + 10, r.h + 10, 20).stroke(); }
    }

    function drawAll(g) {
      const tt = performance.now() / 1000;
      // felt table
      const bg = g.createRadialGradient(W / 2, H * 0.45, 40, W / 2, H * 0.45, Math.max(W, H) * 0.8);
      bg.addColorStop(0, "#17504c"); bg.addColorStop(1, "#071b1a");
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      g.strokeStyle = "rgba(255,255,255,.025)"; g.lineWidth = 1;
      for (let i = -H; i < W; i += 28) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + H, H); g.stroke(); }
      const B = R.board;
      fillRR(g, B.x - 8, B.y - 8, B.w + 16, B.h + 16, 22, "rgba(0,0,0,.18)");
      g.strokeStyle = "rgba(214,184,120,.22)"; g.lineWidth = 2; rr(g, B.x - 8, B.y - 8, B.w + 16, B.h + 16, 22).stroke();

      // chain
      const { S, L } = boardLayout();
      const lp = legal();
      const e = ends(st);
      const endIdx = e ? [0, st.chain.length - 1] : [];
      const matchL = lp.some((m) => m.side === "L"), matchR = lp.some((m) => m.side === "R");
      st.chain.forEach((c, i) => {
        const t = L.tiles[i];
        if (!t || (anim && anim.e === c)) return;
        let glow = null;
        if (!choices && humanTurn() && ((i === endIdx[0] && matchL) || (i === endIdx[1] && matchR))) glow = alpha("#ffe28a", 0.6 + Math.sin(tt * 4) * 0.3);
        chainTile(g, t, c, { glow });
        if (glow) { g.strokeStyle = glow; g.lineWidth = 3; rr(g, t.x - t.w / 2 - 5, t.y - t.h / 2 - 5, t.w + 10, t.h + 10, S * 0.3).stroke(); }
      });
      if (!st.chain.length && !anim) {
        text(g, summary ? "" : st.opening ? `Lead: double ${st.opening[0]}` : "Lead any tile", B.x + B.w / 2, B.y + B.h / 2, { size: 22 * big, color: "rgba(255,240,200,.45)", weight: 700 });
      }
      // ghosts for the selected tile
      if (choices) {
        const tl = st.hands[st.turn][sel];
        ghostRects().forEach((gr, k) => {
          const on = k === endPick, pulse = 0.5 + Math.sin(tt * 5) * 0.25;
          g.save(); g.setLineDash([8, 6]); g.lineDashOffset = -tt * 20;
          g.strokeStyle = on ? "#ffe28a" : "rgba(255,226,138,.6)"; g.lineWidth = on ? 4 : 2.5;
          rr(g, gr.x - 4, gr.y - 4, gr.w + 8, gr.h + 8, S * 0.25).stroke(); g.restore();
          g.globalAlpha = on ? 0.65 + pulse * 0.2 : 0.35;
          const side = gr.m.side, endV = e ? (side === "L" ? e[0] : e[1]) : tl[0];
          const other = tl[0] === endV ? tl[1] : tl[0];
          if (gr.w > gr.h) { const goingRight = side === "R"; tile(g, gr.x, gr.y, gr.w, gr.h, goingRight ? endV : other, goingRight ? other : endV); }
          else tile(g, gr.x, gr.y, gr.w, gr.h, side === "R" ? endV : other, side === "R" ? other : endV);
          g.globalAlpha = 1;
          if (e) text(g, side === "L" ? "◀" : "▶", gr.x + gr.w / 2, gr.y - 16, { size: 16, color: "#ffe28a" });
        });
      }
      // flying tile
      if (anim) {
        const i = st.chain.indexOf(anim.e), t = L.tiles[i];
        if (t) {
          const k = ease.out(Math.min(1, anim.t)), x = lerp(anim.fx, t.x, k), y = lerp(anim.fy, t.y, k), sc = lerp(1.25, 1, k);
          chainTile(g, { ...t, x, y, w: t.w * sc, h: t.h * sc }, anim.e, {});
        }
      }
      parts.draw(g);

      // status line
      const status = msg ? msg.t : statusText(lp);
      if (status) {
        g.font = `600 ${17 * big}px system-ui, sans-serif`;
        const tw = g.measureText(status).width + 34;
        const sy = B.y + 6;
        g.globalAlpha = msg ? Math.min(1, msg.life * 2) : 1;
        fillRR(g, W / 2 - tw / 2, sy, tw, 32 * big, 16, "rgba(5,20,20,.62)");
        text(g, status, W / 2, sy + 16 * big, { size: 17 * big, color: "#f3e7c9", weight: 600 });
        g.globalAlpha = 1;
      }

      drawOpponents(g, tt);
      drawHand(g, tt, lp);
      drawSide(g, lp);
      if (canUndo()) { const r = undoRect(); fillRR(g, r.x, r.y, r.w, r.h, 12, "rgba(8,26,25,.75)"); g.strokeStyle = "rgba(243,234,214,.35)"; g.lineWidth = 1.5; rr(g, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 12).stroke(); text(g, "↶ Undo", r.x + r.w / 2, r.y + r.h / 2 + 1, { size: 15 * big, color: "#f3ead6", weight: 700 }); }
      if (gate) drawGate(g);
      if (summary) drawSummary(g);
    }
    function statusText(lp) {
      if (summary || st.over) return "";
      if (thinking) return `${names[st.turn]} is thinking…`;
      if (pvp && (gate || shown !== st.turn)) return "";
      if (isAI(st.turn)) return "";
      if (choices) return "Choose an end for your tile";
      if (!lp.length) return mustDraw(st) ? "No match: draw from the boneyard" : "No match: you must pass";
      if (round === 1 && humanMoves < 2) return ctx.tv || curOn ? "Pick a bright tile with ◀ ▶ and OK" : "Tap a bright tile to play it on a glowing end";
      return pvp ? `${names[st.turn]}: your move` : "Your move";
    }
    function drawOpponents(g, tt) {
      const o = others();
      o.forEach((p, k) => {
        const r = oppRect(k, o.length), active = st.turn === p && !summary;
        g.save();
        if (active) { g.shadowColor = pcol(p); g.shadowBlur = 16 + Math.sin(tt * 4) * 6; }
        fillRR(g, r.x, r.y, r.w, r.h, 16, active ? "rgba(20,48,46,.95)" : "rgba(8,26,25,.75)");
        g.restore();
        g.strokeStyle = active ? pcol(p) : "rgba(255,255,255,.08)"; g.lineWidth = active ? 3 : 1.5; rr(g, r.x, r.y, r.w, r.h, 16).stroke();
        circle(g, r.x + 24, r.y + 26, 12, pcol(p));
        text(g, names[p][0], r.x + 24, r.y + 27, { size: 13, color: "#111", weight: 800 });
        const fs = r.w < 200 ? 16 : 19;
        text(g, names[p], r.x + 44, r.y + 26, { size: fs * big, align: "left", color: "#f3ead6", weight: 700 });
        text(g, `${scores[p]}/${target}`, r.x + r.w - 12, r.y + 26, { size: fs * big, align: "right", color: "#ffd76a", weight: 800 });
        const cnt = st.hands[p].length, bh = Math.min(r.h - 56, 40), bw = bh / 2;
        const space = r.w - 24, step = Math.min(bw + 4, (space - bw) / Math.max(1, cnt - 1));
        for (let i = 0; i < cnt; i++) back(g, r.x + 12 + i * step, r.y + r.h - bh - 10, bw, bh);
        if (active && thinking) for (let i = 0; i < 3; i++) circle(g, r.x + r.w - 40 + i * 12, r.y + r.h - 22, 3.5, alpha("#ffffff", 0.3 + 0.7 * Math.max(0, Math.sin(tt * 6 - i))));
        if (!cnt) text(g, "out!", r.x + r.w / 2, r.y + r.h - 28, { size: 16, color: "#ffd76a" });
      });
    }
    function drawHand(g, tt, lp) {
      const A = R.hand, v = viewer();
      const pl = pvp ? (shown >= 0 ? shown : st.turn) : 0;
      // header: who's hand + score
      circle(g, A.x + 12, A.y + 14, 9, pcol(pl));
      text(g, `${pvp ? names[pl] : "Your tiles"}`, A.x + 28, A.y + 15, { size: 18 * big, align: "left", color: "#f3ead6", weight: 700 });
      text(g, `${scores[pl]}/${target} pts${v >= 0 ? " · " + handPips(st.hands[v]) + " pips in hand" : ""}`, A.x + A.w, A.y + 15, { size: 15 * big, align: "right", color: "rgba(243,234,214,.7)", weight: 600 });
      if (v < 0) {
        const cnt = st.hands[pl].length;
        for (let i = 0; i < cnt; i++) back(g, A.x + A.w / 2 - cnt * 22 + i * 44, A.y + 70, 36, 72);
        return;
      }
      const Ls = handLayout(), hand = st.hands[v], my = humanTurn() && v === st.turn;
      const playable = new Set(lp.map((m) => m.i));
      Ls.forEach((r, i) => {
        const t = hand[i];
        let x = r.x;
        if (shakeT > 0 && shakeI === i) x += Math.sin(shakeT * 60) * 6;
        const glow = my && playable.has(i) ? (i === sel ? "#ffe28a" : alpha("#ffe28a", 0.45 + Math.sin(tt * 3 + i) * 0.2)) : null;
        tile(g, x, r.y, r.w, r.h, t[0], t[1], { dim: my && lp.length > 0 && !playable.has(i), glow });
        if (flash && flash.i === i) { g.strokeStyle = alpha("#ffffff", flash.t); g.lineWidth = 4; rr(g, x - 4, r.y - 4, r.w + 8, r.h + 8, 12).stroke(); }
        if (curOn && my && i === hc && !focusBtn && !choices) { g.strokeStyle = "#fff"; g.lineWidth = 3 + Math.sin(tt * 6); rr(g, x - 6, r.y - 6, r.w + 12, r.h + 12, 12).stroke(); }
      });
    }
    function drawSide(g, lp) {
      const sr = stockRect(), br = btnRect();
      fillRR(g, sr.x, sr.y, sr.w, sr.h, 16, "rgba(8,26,25,.7)");
      if (rules === "draw") {
        const c = st.stock.length;
        for (let i = 0; i < Math.min(c, 6); i++) back(g, sr.x + 14 + i * 7, sr.y + sr.h / 2 - 26 - i * 1.5, 26, 52);
        text(g, "Boneyard", sr.x + 104, sr.y + sr.h / 2 - 11, { size: 16 * big, align: "left", color: "rgba(243,234,214,.75)", weight: 600 });
        text(g, `${c} tile${c === 1 ? "" : "s"}`, sr.x + 104, sr.y + sr.h / 2 + 14, { size: 20 * big, align: "left", color: "#ffd76a", weight: 800 });
      } else {
        text(g, "Block game", sr.x + sr.w / 2, sr.y + sr.h / 2 - 10, { size: 18 * big, color: "rgba(243,234,214,.8)", weight: 700 });
        text(g, "no drawing: pass if stuck", sr.x + sr.w / 2, sr.y + sr.h / 2 + 14, { size: 13 * big, color: "rgba(243,234,214,.55)", weight: 500 });
      }
      const my = humanTurn();
      const stuck = my && !lp.length;
      const canDraw = stuck && mustDraw(st);
      const label = canDraw ? "Draw" : stuck ? "Pass" : my ? "Your turn" : summary ? "Round over" : thinking ? "Waiting…" : "Waiting";
      button(g, br, label, canDraw ? "take a tile" : stuck ? "no tile fits" : null, stuck, stuck && (curOn || ctx.tv));
    }
    function drawGate(g) {
      g.fillStyle = "#061413"; g.fillRect(0, 0, W, H);
      const p = st.turn;
      circle(g, W / 2, H / 2 - 90, 34, pcol(p));
      text(g, String(p + 1), W / 2, H / 2 - 88, { size: 30, color: "#111", weight: 800 });
      text(g, `${names[p]}'s turn`, W / 2, H / 2 - 20, { size: 38 * big, color: "#f3ead6", weight: 800 });
      text(g, "Pass the device, then tap to show your tiles", W / 2, H / 2 + 26, { size: (wide ? 20 : 19) * big, color: "rgba(243,234,214,.7)", weight: 500 });
      button(g, { x: W / 2 - 130, y: H / 2 + 70, w: 260, h: 76 }, "Show tiles", null, true, false);
    }
    function drawSummary(g) {
      const s = summary;
      g.fillStyle = "rgba(3,12,12,.72)"; g.fillRect(0, 0, W, H);
      const rowH = 64, cw = Math.min(W - 40, 700), ch = 150 + n * rowH + 110, cx = (W - cw) / 2, cy = (H - ch) / 2;
      const grd = g.createLinearGradient(0, cy, 0, cy + ch);
      grd.addColorStop(0, "#1f4f4b"); grd.addColorStop(1, "#0f2c2a");
      g.fillStyle = grd; rr(g, cx, cy, cw, ch, 22).fill();
      g.strokeStyle = "rgba(214,184,120,.5)"; g.lineWidth = 2; rr(g, cx, cy, cw, ch, 22).stroke();
      const wn = s.winner;
      const title = wn == null ? "Blocked! A tie — no points" : s.reason === "domino" ? (pvp || wn ? `${names[wn]} goes out!` : "You go out!") : `Blocked! ${pvp || wn ? names[wn] : "You"} ${pvp || wn ? "has" : "have"} the fewest pips`;
      text(g, `Round ${round}`, W / 2, cy + 34, { size: 16, color: "rgba(243,234,214,.6)", weight: 600 });
      text(g, title, W / 2, cy + 70, { size: (cw < 520 ? 22 : 28) * big, color: "#ffe9b0", weight: 800 });
      if (wn != null) text(g, `+${s.points} points (pips left in the other hands)`, W / 2, cy + 104, { size: 16 * big, color: "#f3ead6", weight: 500 });
      for (let p = 0; p < n; p++) {
        const y = cy + 132 + p * rowH;
        fillRR(g, cx + 16, y, cw - 32, rowH - 8, 12, p === wn ? "rgba(255,215,106,.16)" : "rgba(0,0,0,.18)");
        circle(g, cx + 38, y + (rowH - 8) / 2, 10, pcol(p));
        text(g, you(p), cx + 58, y + (rowH - 8) / 2, { size: 17 * big, align: "left", color: "#f3ead6", weight: 700 });
        const hand = s.hands[p], ts = 17, x0 = cx + (cw < 520 ? 140 : 190);
        const maxT = Math.floor((cw - (x0 - cx) - 150) / (ts + 4));
        hand.slice(0, maxT).forEach((t, i) => tile(g, x0 + i * (ts + 4), y + (rowH - 8) / 2 - ts, ts, ts * 2, t[0], t[1]));
        if (hand.length > maxT) text(g, "…", x0 + maxT * (ts + 4) + 6, y + (rowH - 8) / 2, { size: 16, color: "#ccc" });
        text(g, `${s.pips[p]} pips`, cx + cw - 104, y + (rowH - 8) / 2, { size: 14, align: "right", color: "rgba(243,234,214,.6)", weight: 600 });
        text(g, String(scores[p]), cx + cw - 30, y + (rowH - 8) / 2, { size: 22, align: "right", color: "#ffd76a", weight: 800 });
      }
      const gw = gameWinner(scores, target);
      const bl = s.final ? (pvp || gw ? `${names[gw]} reaches ${target}!` : `You reach ${target}!`) : `First to ${target} wins`;
      text(g, bl, W / 2, cy + ch - 92, { size: 15 * big, color: "rgba(243,234,214,.65)", weight: 600 });
      button(g, { x: W / 2 - 140, y: cy + ch - 76, w: 280, h: 62 }, s.final ? "See result" : "Next round", null, true, ctx.tv);
    }
  },
};
