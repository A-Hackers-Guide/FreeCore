// Fox & Hens — one fox against thirteen hens on the 33-point cross. vs computer (either side) or hot-seat.
import * as F from "../logic/foxhens.js";
import { text, rr, circle, shade, alpha, clamp, lerp, ease, TAU } from "../lib/draw.js";

const DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export default {
  size: (aspect) => (aspect < 0.9 ? [600, clamp(Math.round(600 / aspect), 860, 1150)] : [clamp(Math.round(720 * aspect), 1000, 1400), 720]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    const mode = ctx.mode;
    const human = (side) => mode === "pvp" || (mode === "hens" ? side === "hens" : side === "fox");
    const big = ctx.bigUI ? 1.1 : 1;
    const FOXC = ctx.pal.players[0], HENC = ctx.pal.players[1];

    let s = saved?.s ? { ...F.newGame(), ...saved.s } : F.newGame();
    const undoStack = saved?.undo || [];
    let sel = -1, hover = -1, cursor = s.fox, cursorOn = false, thinking = false, ended = false;
    let anim = null, queue = [], last = null, turnCaps = 0, lostHens = 0;
    const feathers = [];
    const pulse0 = performance.now();

    /* ---------------------------------------------------------- layout */
    let side, bx, by, P;
    if (wide) {
      side = H - 36; bx = 24; by = 18;
      if (ctx.lefty) bx = W - side - 24;
      const px = ctx.lefty ? 24 : bx + side + 28;
      P = { x: px, y: 28, w: W - side - 24 - 28 - 24, h: H - 56 };
    } else {
      side = Math.min(W - 20, H - 250); bx = (W - side) / 2; by = 14;
      P = { x: 16, y: by + side + 12, w: W - 32, h: H - (by + side + 12) - 14 };
    }
    const S = side / 7;
    const px = (i) => bx + (F.PTS[i].x + 0.5) * S, py = (i) => by + (F.PTS[i].y + 0.5) * S;
    const btnH = 66 * big;
    const buttons = () => {
      const out = [];
      const y = P.y + P.h - btnH;
      const chainBtn = s.chain && human("fox") && !anim && !queue.length;
      if (wide) {
        out.push({ id: "undo", label: "↶ Undo", x: P.x, y, w: P.w, h: btnH, on: canUndo() });
        if (chainBtn) out.push({ id: "stop", label: "Stop jumping", x: P.x, y: y - btnH - 14, w: P.w, h: btnH, on: true, hot: true });
      } else {
        const w = (P.w - 14) / 2;
        out.push({ id: "undo", label: "↶ Undo", x: P.x + P.w - w, y, w, h: btnH, on: canUndo() });
        if (chainBtn) out.push({ id: "stop", label: "Stop jumping", x: P.x, y, w, h: btnH, on: true, hot: true });
      }
      return out;
    };

    /* ----------------------------------------------------------- rules */
    const myTurn = () => !ended && !anim && !thinking && !queue.length && human(s.turn);
    const canUndo = () => undoStack.length > 0 && !ended && !anim && !thinking && !queue.length;
    const targets = () => {
      if (!myTurn()) return [];
      const from = s.turn === "fox" ? s.fox : sel;
      if (from < 0) return [];
      return F.legal(s).filter((m) => !m.stop && m.from === from);
    };
    const movable = (i) => myTurn() && s.turn === "hens" && s.hens[i] && F.henMoves(s).some((m) => m.from === i);
    const sideName = (t) => (t === "fox" ? "Fox" : "Hens");
    function turnLabel() {
      if (ended) return "—";
      if (thinking || (queue.length && !human(s.turn))) return "Thinking…";
      if (mode === "pvp") return sideName(s.turn);
      return human(s.turn) ? "You" : "Computer";
    }
    function hud() {
      ctx.hud({ Hens: F.henCount(s), Turn: turnLabel(), Moves: `${s.henMoves}/${F.MAX_HEN_MOVES}` });
    }

    function perform(m) {
      if (m.stop) { s = F.apply(s, m); afterMove(); return; }
      if (human(s.turn) && !s.chain && !queue.length) { undoStack.push(F.clone(s)); if (undoStack.length > 120) undoStack.shift(); }
      if (s.turn === "fox" && !s.chain) turnCaps = 0;
      const jump = m.over != null;
      anim = { m, piece: s.turn, t: 0, dur: jump ? 0.46 : 0.26, popped: false };
      ctx.sfx(jump ? "jump" : "move", { pitch: s.turn === "fox" ? 0.85 : 1.15 });
      sel = -1; hover = -1;
      ctx.dirty();
    }
    function landed() {
      const m = anim.m;
      s = F.apply(s, m);
      last = m;
      anim = null;
      ctx.announce(`${m.over != null ? "Fox jumped a hen" : "Moved"}, point ${m.from + 1} to ${m.to + 1}`);
      if (m.over != null) {
        turnCaps++;
        if (turnCaps >= 3 && human("fox") && mode !== "pvp") ctx.badge("triple");
        if (mode === "hens") lostHens++;
      } else ctx.sfx("place", { pitch: F.PTS[m.to].y / 6 + 0.7 });
      afterMove();
    }
    function afterMove() {
      hud(); ctx.save(); ctx.dirty();
      if (F.winner(s)) return finish();
      if (queue.length) { const n = queue.shift(); perform(n); return; }
      if (!human(s.turn)) think();
      else if (s.turn === "fox") { cursor = s.fox; }
    }
    function think() {
      thinking = true; hud();
      ctx.later(() => {
        const seq = F.aiTurn(s, ctx.diff, ctx.rng);
        thinking = false;
        if (!seq.length) { finish(); return; }
        queue = seq.slice(1);
        perform(seq[0]);
        hud();
      }, 420);
    }
    function finish() {
      if (ended) return;
      ended = true; sel = -1; hud(); ctx.dirty();
      const w = F.winner(s) || (s.turn === "fox" ? "hens" : "fox");
      const why = F.winReason(s) || "No moves left.";
      ctx.save();
      ctx.later(() => {
        if (mode === "pvp") { ctx.end({ title: w === "fox" ? "The fox wins!" : "The hens win!", detail: why }); return; }
        const youWon = (mode === "hens") === (w === "hens");
        if (youWon) {
          ctx.badge(mode === "hens" ? "hens" : "fox");
          if (mode === "hens" && F.henCount(s) === 13) ctx.badge("safe");
        }
        ctx.end({ won: youWon, title: youWon ? "You win!" : w === "fox" ? "The fox wins" : "The hens win", detail: why + ` ${F.henCount(s)} hens left.` });
      }, 1100);
    }
    function undo() {
      if (!canUndo()) { ctx.sfx("error"); return; }
      s = undoStack.pop();
      sel = -1; last = null; feathers.length = 0;
      ctx.sfx("flip"); hud(); ctx.save(); ctx.dirty();
    }
    function stopChain() {
      if (myTurn() && s.turn === "fox" && s.chain) { ctx.sfx("click"); perform({ stop: true }); }
    }
    function tap(i) {
      if (!myTurn()) return;
      if (s.turn === "fox") {
        if (i === s.fox) { if (s.chain) stopChain(); return; }
        const m = targets().find((t) => t.to === i);
        if (m) perform(m); else ctx.sfx("error");
        return;
      }
      if (movable(i)) { sel = i === sel ? -1 : i; ctx.sfx("select"); ctx.dirty(); return; }
      const m = targets().find((t) => t.to === i);
      if (m) perform(m);
      else { if (sel >= 0 || s.hens[i] || i === s.fox) ctx.sfx("error"); sel = -1; }
    }
    function nearest(x, y) {
      let best = -1, bd = S * 0.5;
      for (let i = 0; i < F.N; i++) { const d = Math.hypot(x - px(i), y - py(i)); if (d < bd) { bd = d; best = i; } }
      return best;
    }
    function moveCursor(dir) {
      const [dx, dy] = DIRV[dir], a = F.PTS[cursor];
      let best = -1, bs = Infinity;
      for (let i = 0; i < F.N; i++) {
        const ex = F.PTS[i].x - a.x, ey = F.PTS[i].y - a.y, main = ex * dx + ey * dy;
        if (main <= 0) continue;
        const sc = main + 2.2 * Math.abs(ex * dy + ey * dx);
        if (sc < bs) { bs = sc; best = i; }
      }
      if (best >= 0) { cursor = best; ctx.sfx("move", { pitch: 1.4 }); }
      cursorOn = true;
    }
    const hitBtn = (x, y) => buttons().find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);

    // Debug / harness hook: let the computer play both sides to the end (no animation).
    function debugAuto(level = 0, foxLevel = level, maxTurns = 400) {
      queue = []; anim = null; thinking = false;
      let n = 0;
      while (!F.winner(s) && n++ < maxTurns) for (const m of F.aiTurn(s, s.turn === "fox" ? foxLevel : level, ctx.rng)) s = F.apply(s, m);
      afterMove();
      return F.winner(s);
    }

    hud();
    if (!F.winner(s) && !human(s.turn)) think();
    else if (F.winner(s)) finish();

    /* ------------------------------------------------------------ drawing */
    function crossPath(g, pad) {
      const a = bx + 2 * S - pad, b = bx + 5 * S + pad, c = by + 2 * S - pad, d = by + 5 * S + pad;
      const l = bx + 4, r = bx + side - 4, t = by + 4, u = by + side - 4;
      g.beginPath();
      g.moveTo(a, t); g.lineTo(b, t); g.lineTo(b, c); g.lineTo(r, c); g.lineTo(r, d); g.lineTo(b, d); g.lineTo(b, u);
      g.lineTo(a, u); g.lineTo(a, d); g.lineTo(l, d); g.lineTo(l, c); g.lineTo(a, c); g.closePath();
    }
    const grain = Array.from({ length: 46 }, (_, i) => ({ y: (i + 0.5) / 46, a: Math.sin(i * 12.9898) * 0.5 + 0.5, w: 1 + ((i * 7) % 3) }));
    const tufts = Array.from({ length: 70 }, (_, i) => ({ x: (Math.sin(i * 91.7) * 0.5 + 0.5) * W, y: (Math.sin(i * 37.3 + 1) * 0.5 + 0.5) * H, k: 0.6 + ((i * 13) % 7) / 10 }));
    function drawYard(g) {
      const grd = g.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, "#77b255"); grd.addColorStop(1, "#4b8a35");
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      g.strokeStyle = "rgba(30,70,20,.35)"; g.lineWidth = 2; g.lineCap = "round";
      for (const t of tufts) { g.beginPath(); g.moveTo(t.x, t.y); g.lineTo(t.x - 4 * t.k, t.y - 9 * t.k); g.moveTo(t.x, t.y); g.lineTo(t.x + 1, t.y - 11 * t.k); g.moveTo(t.x, t.y); g.lineTo(t.x + 5 * t.k, t.y - 8 * t.k); g.stroke(); }
    }
    function drawBoard(g) {
      // shadow + plank
      g.save(); g.translate(6, 9); g.fillStyle = "rgba(0,0,0,.28)"; crossPath(g, 0); g.fill(); g.restore();
      const wood = g.createLinearGradient(bx, by, bx + side, by + side);
      wood.addColorStop(0, "#d7a566"); wood.addColorStop(0.5, "#c08a4d"); wood.addColorStop(1, "#a06c35");
      g.fillStyle = wood; crossPath(g, 0); g.fill();
      g.save(); crossPath(g, 0); g.clip();
      for (const gr of grain) {
        g.strokeStyle = `rgba(90,50,18,${0.08 + gr.a * 0.12})`; g.lineWidth = gr.w;
        const y = by + gr.y * side;
        g.beginPath(); g.moveTo(bx, y);
        for (let x = 0; x <= side; x += side / 12) g.lineTo(bx + x, y + Math.sin(x / side * 9 + gr.a * 6) * S * 0.08);
        g.stroke();
      }
      // coop: straw-covered top arm
      const cx0 = bx + 2 * S, cy0 = by, cw = 3 * S, ch = 3 * S;
      g.fillStyle = "rgba(244,214,120,.45)"; g.fillRect(cx0, cy0, cw, ch);
      g.strokeStyle = "rgba(170,120,30,.35)"; g.lineWidth = 2;
      for (let k = 0; k < 26; k++) { const x = cx0 + ((k * 37) % 100) / 100 * cw, y = cy0 + ((k * 53) % 100) / 100 * ch; g.beginPath(); g.moveTo(x, y); g.lineTo(x + S * 0.22, y + S * 0.07 * ((k % 3) - 1)); g.stroke(); }
      g.restore();
      g.strokeStyle = "#6b4220"; g.lineWidth = 4; crossPath(g, 0); g.stroke();
      // little wooden sign beside the coop
      const sx = bx + 1.05 * S, sy = by + 0.75 * S;
      g.fillStyle = "#5a3414"; g.fillRect(sx - S * 0.04, sy, S * 0.08, S * 0.7);
      g.fillStyle = "#c99a5c"; rr(g, sx - S * 0.5, sy - S * 0.22, S, S * 0.44, 6).fill();
      g.strokeStyle = "#5a3414"; g.lineWidth = 3; rr(g, sx - S * 0.5, sy - S * 0.22, S, S * 0.44, 6).stroke();
      text(g, "COOP", sx, sy + 1, { size: S * 0.22, color: "#4a2a10", weight: 800 });
      // grooves
      g.lineCap = "round";
      const lines = [];
      for (let a = 0; a < F.N; a++) for (const b of F.NB[a]) if (b > a) lines.push([a, b]);
      for (const [lw, col, off] of [[S * 0.11, "rgba(255,230,190,.35)", 1.5], [S * 0.09, "#5a3414", 0]]) {
        g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
        for (const [a, b] of lines) { g.moveTo(px(a) + off, py(a) + off); g.lineTo(px(b) + off, py(b) + off); }
        g.stroke();
      }
      for (let i = 0; i < F.N; i++) {
        circle(g, px(i) + 1.5, py(i) + 2, S * 0.17, "rgba(255,230,190,.35)");
        circle(g, px(i), py(i), S * 0.17, "#3a200c");
        circle(g, px(i) - S * 0.03, py(i) - S * 0.03, S * 0.1, "#24130a");
      }
    }
    function drawHen(g, x, y, r, { ghost = false, lift = 0 } = {}) {
      g.save(); g.translate(x, y - lift);
      if (ghost) g.globalAlpha = 0.35;
      g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.ellipse(2, r * 0.78 + lift, r * 0.85, r * 0.28, 0, 0, TAU); g.fill();
      circle(g, 0, r * 0.1, r * 0.98, HENC);
      const body = g.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
      body.addColorStop(0, "#ffffff"); body.addColorStop(1, "#e3dccb");
      g.fillStyle = body; g.beginPath(); g.ellipse(0, r * 0.08, r * 0.8, r * 0.72, 0, 0, TAU); g.fill();
      g.strokeStyle = "rgba(120,100,70,.5)"; g.lineWidth = r * 0.06; g.beginPath(); g.arc(r * 0.1, r * 0.2, r * 0.42, 0.2, 2.2); g.stroke();
      // comb, beak, eyes
      for (let k = -1; k <= 1; k++) circle(g, k * r * 0.17, -r * 0.62 - (k ? 0 : r * 0.05), r * 0.15, "#e03131");
      g.fillStyle = "#f59f00"; g.beginPath(); g.moveTo(-r * 0.13, -r * 0.18); g.lineTo(r * 0.13, -r * 0.18); g.lineTo(0, r * 0.08); g.closePath(); g.fill();
      circle(g, -r * 0.26, -r * 0.3, r * 0.08, "#222"); circle(g, r * 0.26, -r * 0.3, r * 0.08, "#222");
      circle(g, -r * 0.1, r * 0.02, r * 0.07, "#e03131");
      if (ctx.pal.shapes) { g.strokeStyle = "#111"; g.lineWidth = 2; g.beginPath(); g.arc(0, r * 0.1, r * 0.98, 0, TAU); g.stroke(); }
      g.restore();
    }
    function drawFox(g, x, y, r, { lift = 0, tilt = 0 } = {}) {
      g.save(); g.translate(x, y - lift);
      g.fillStyle = "rgba(0,0,0,.28)"; g.beginPath(); g.ellipse(2, r * 0.82 + lift, r * 0.95, r * 0.3, 0, 0, TAU); g.fill();
      g.rotate(tilt);
      // tail
      g.fillStyle = "#c2551a"; g.beginPath(); g.ellipse(r * 0.7, r * 0.45, r * 0.55, r * 0.28, -0.6, 0, TAU); g.fill();
      circle(g, r * 1.05, r * 0.15, r * 0.16, "#fff8ee");
      circle(g, 0, r * 0.1, r * 0.98, FOXC);
      const head = g.createLinearGradient(0, -r, 0, r);
      head.addColorStop(0, "#f08c3a"); head.addColorStop(1, "#c9541a");
      g.fillStyle = head;
      g.beginPath();
      g.moveTo(-r * 0.78, -r * 0.88); g.lineTo(-r * 0.32, -r * 0.42); g.lineTo(r * 0.32, -r * 0.42); g.lineTo(r * 0.78, -r * 0.88);
      g.lineTo(r * 0.82, -r * 0.05); g.quadraticCurveTo(r * 0.5, r * 0.55, 0, r * 0.8); g.quadraticCurveTo(-r * 0.5, r * 0.55, -r * 0.82, -r * 0.05); g.closePath(); g.fill();
      g.fillStyle = "#3a1a08";
      g.beginPath(); g.moveTo(-r * 0.66, -r * 0.7); g.lineTo(-r * 0.42, -r * 0.45); g.lineTo(-r * 0.66, -r * 0.35); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(r * 0.66, -r * 0.7); g.lineTo(r * 0.42, -r * 0.45); g.lineTo(r * 0.66, -r * 0.35); g.closePath(); g.fill();
      g.fillStyle = "#fff8ee";
      g.beginPath(); g.moveTo(-r * 0.62, r * 0.05); g.quadraticCurveTo(-r * 0.2, r * 0.05, 0, r * 0.78); g.quadraticCurveTo(-r * 0.45, r * 0.5, -r * 0.62, r * 0.05); g.fill();
      g.beginPath(); g.moveTo(r * 0.62, r * 0.05); g.quadraticCurveTo(r * 0.2, r * 0.05, 0, r * 0.78); g.quadraticCurveTo(r * 0.45, r * 0.5, r * 0.62, r * 0.05); g.fill();
      circle(g, 0, r * 0.66, r * 0.12, "#1a0d06");
      g.fillStyle = "#1a0d06";
      g.beginPath(); g.ellipse(-r * 0.3, -r * 0.08, r * 0.1, r * 0.06, 0.5, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(r * 0.3, -r * 0.08, r * 0.1, r * 0.06, -0.5, 0, TAU); g.fill();
      if (ctx.pal.shapes) { g.strokeStyle = "#111"; g.lineWidth = 2; g.beginPath(); g.arc(0, r * 0.1, r * 0.98, 0, TAU); g.stroke(); }
      g.restore();
    }
    function poof(x, y) {
      ctx.sfx("hit"); ctx.haptic("success");
      const n = ctx.lowFx ? 6 : 16;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, v = S * (0.8 + Math.random() * 1.6);
        feathers.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - S, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 8, life: 1.1 + Math.random() * 0.5, max: 1.6 });
      }
    }
    function button(g, b) {
      g.fillStyle = b.hot ? ctx.pal.players[0] : b.on ? "#3b2a1a" : "rgba(59,42,26,.35)";
      rr(g, b.x, b.y, b.w, b.h, 16).fill();
      g.strokeStyle = "rgba(255,240,210,.35)"; g.lineWidth = 2; rr(g, b.x + 1, b.y + 1, b.w - 2, b.h - 2, 15).stroke();
      text(g, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: 24 * big, color: b.on ? "#fff" : "rgba(255,255,255,.5)" });
    }
    function drawPanel(g) {
      const pr = wide ? 22 : 18;
      g.fillStyle = "rgba(40,26,12,.55)"; rr(g, P.x - 8, P.y - 8, P.w + 16, P.h + 16, 18).fill();
      let y = P.y + (wide ? 30 : 22);
      const status = ended ? (F.winner(s) === "fox" ? "The fox wins!" : "The hens win!") : thinking || (queue.length && !human(s.turn)) ? "Computer is thinking…"
        : s.chain && human("fox") ? "Keep jumping, or stop" : mode === "pvp" ? `${sideName(s.turn)} to move` : human(s.turn) ? (s.turn === "fox" ? "Your move, fox" : "Your move, hens") : "Computer's move";
      const foxIcon = ended ? F.winner(s) === "fox" : s.turn === "fox";
      const icon = (ix) => (foxIcon ? drawFox(g, ix, y, pr) : drawHen(g, ix, y, pr));
      icon(P.x + pr + 4);
      text(g, status, P.x + pr * 2 + 18, y + 1, { size: (wide ? 28 : 26) * big, color: "#fff8ec", align: "left", shadow: "rgba(0,0,0,.4)" });
      y += wide ? 62 : 46;
      // hen tray: 13 hens, eaten ones faded; a line marks the fox's target
      const n = F.henCount(s);
      const per = wide || P.h > 300 ? 7 : 13, hr = Math.min(wide ? 20 : 24, (P.w - 4) / per / 2.3);
      for (let i = 0; i < 13; i++) {
        const cx = P.x + hr * 1.2 + (i % per) * hr * 2.3, cy = y + Math.floor(i / per) * hr * 2.4;
        drawHen(g, cx, cy, hr, { ghost: i >= n });
        if (i === 8) { g.strokeStyle = ctx.pal.bad; g.lineWidth = 3; g.beginPath(); g.moveTo(cx + hr * 1.15, cy - hr); g.lineTo(cx + hr * 1.15, cy + hr); g.stroke(); }
      }
      y += Math.ceil(13 / per) * hr * 2.4 + 4;
      const need = Math.max(0, n - (F.FOX_WINS_BELOW - 1));
      text(g, ended ? F.winReason(s) : `Fox needs ${need} more hen${need === 1 ? "" : "s"} · ${F.MAX_HEN_MOVES - s.henMoves} hen moves left`, P.x, y, { size: (wide ? 19 : 22) * big, color: "rgba(255,248,236,.85)", align: "left", weight: 600 });
      if (wide || P.h > 300) {
        y += wide ? 40 : 44;
        const tips = mode === "pvp" ? ["Hens: step up or sideways.", "Fox: step, or jump hens.", "Trap the fox or fill the coop."]
          : mode === "hens" ? ["Move hens up or sideways.", "Keep them shoulder to shoulder —", "a lone hen gets eaten.", "Trap the fox or fill the coop."]
            : ["Step along any line,", "or jump a hen to eat it.", "Eat 5 hens to win.", `Survive ${F.MAX_HEN_MOVES} hen moves to win.`];
        for (const t of tips) { if (y > P.y + P.h - btnH - 20) break; text(g, t, P.x, y, { size: (wide ? 19 : 22) * big, color: "rgba(255,248,236,.7)", align: "left", weight: 500 }); y += (wide ? 28 : 32) * big; }
      }
      for (const b of buttons()) button(g, b);
    }

    return {
      get animating() { return !!anim || feathers.length > 0; },
      update(dt) {
        if (anim) {
          anim.t += dt / anim.dur;
          if (anim.m.over != null && !anim.popped && anim.t >= 0.55) { anim.popped = true; poof(px(anim.m.over), py(anim.m.over)); }
          if (anim.t >= 1) landed();
        }
        for (let i = feathers.length - 1; i >= 0; i--) {
          const f = feathers[i];
          f.life -= dt; if (f.life <= 0) { feathers.splice(i, 1); continue; }
          f.vx *= 1 - dt * 2.2; f.vy = f.vy * (1 - dt * 2.2) + S * 2.2 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt;
        }
      },
      button(b, p, repeat) {
        if (DIRV[b]) { if (!cursorOn) { cursorOn = true; if (s.turn === "fox") cursor = s.fox; } else moveCursor(b); ctx.dirty(); return; }
        if (repeat) return;
        if (b === "a") { if (!cursorOn) { cursorOn = true; cursor = s.turn === "fox" ? s.fox : cursor; ctx.dirty(); return; } tap(cursor); }
        else if (b === "b") { if (s.chain && myTurn()) stopChain(); else { sel = -1; ctx.dirty(); } }
        else if (b === "c") undo();
      },
      key(e) {
        if (e.key === "u" || e.key === "U") { undo(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type === "move" || type === "down") { const h = nearest(x, y); if (h !== hover) { hover = h; ctx.dirty(); } if (type === "down") cursorOn = false; return; }
        if (type === "up") {
          const b = hitBtn(x, y);
          if (b) { if (b.id === "undo") undo(); else if (b.id === "stop") stopChain(); return; }
          const i = nearest(x, y);
          if (i >= 0) { cursor = i; tap(i); }
          else { sel = -1; ctx.dirty(); }
        }
      },
      serialize: () => ({ s: F.clone(s), undo: undoStack.slice(-20) }),
      debugAuto,
      get state() { return s; },
      draw(g) {
        const now = performance.now(), tt = (now - pulse0) / 1000;
        drawYard(g);
        drawBoard(g);
        const R = S * 0.36;
        // last move trail
        if (last && !anim && !last.stop) {
          g.strokeStyle = "rgba(255,248,220,.5)"; g.lineWidth = S * 0.06; g.setLineDash([S * 0.1, S * 0.1]);
          g.beginPath(); g.moveTo(px(last.from), py(last.from)); g.lineTo(px(last.to), py(last.to)); g.stroke(); g.setLineDash([]);
        }
        const tg = targets();
        // movable hens hint
        if (myTurn() && s.turn === "hens" && sel < 0) {
          const from = new Set(F.henMoves(s).map((m) => m.from));
          g.strokeStyle = alpha(ctx.pal.good, 0.55); g.lineWidth = 3;
          for (const i of from) { g.beginPath(); g.arc(px(i), py(i), R * 1.18, 0, TAU); g.stroke(); }
        }
        // selection
        const selected = s.turn === "fox" && myTurn() ? s.fox : sel;
        if (selected >= 0) circle(g, px(selected), py(selected), R * 1.32, alpha("#fff3b0", 0.55 + 0.2 * Math.sin(tt * 5)));
        // pieces
        const moving = anim ? anim.m.from : -1;
        for (let i = 0; i < F.N; i++) {
          if (!s.hens[i] || i === moving) continue;
          if (anim && anim.m.over === i && anim.popped) continue;
          drawHen(g, px(i), py(i), R);
        }
        if (s.fox !== moving) drawFox(g, px(s.fox), py(s.fox), R * 1.08, { tilt: s.chain ? Math.sin(tt * 8) * 0.06 : 0 });
        // targets
        for (const m of tg) {
          const x = px(m.to), y = py(m.to), jump = m.over != null;
          const col = jump ? ctx.pal.warn : ctx.pal.good;
          circle(g, x, y, R * (0.55 + 0.08 * Math.sin(tt * 6)), alpha(col, hover === m.to || (cursorOn && cursor === m.to) ? 0.95 : 0.7));
          if (jump) { g.strokeStyle = alpha(ctx.pal.bad, 0.9); g.lineWidth = 4; const ox = px(m.over), oy = py(m.over), k = R * 0.35; g.beginPath(); g.moveTo(ox - k, oy - k); g.lineTo(ox + k, oy + k); g.moveTo(ox + k, oy - k); g.lineTo(ox - k, oy + k); g.stroke(); }
        }
        if (s.chain && myTurn()) text(g, "STOP", px(s.fox), py(s.fox) + R * 1.55, { size: S * 0.2, color: "#fff", shadow: "rgba(0,0,0,.6)" });
        // moving piece
        if (anim) {
          const m = anim.m, k = ease.inOut(Math.min(1, anim.t));
          const x = lerp(px(m.from), px(m.to), k), y = lerp(py(m.from), py(m.to), k);
          const lift = m.over != null ? Math.sin(Math.PI * Math.min(1, anim.t)) * S * 0.7 : Math.sin(Math.PI * Math.min(1, anim.t)) * S * 0.08;
          if (anim.piece === "fox") drawFox(g, x, y, R * 1.08, { lift, tilt: (px(m.to) - px(m.from)) / S * 0.15 * Math.sin(Math.PI * k) });
          else drawHen(g, x, y, R, { lift });
        }
        // feathers
        for (const f of feathers) {
          g.save(); g.translate(f.x, f.y); g.rotate(f.rot); g.globalAlpha = Math.min(1, f.life * 1.4);
          g.fillStyle = "#fffdf6"; g.beginPath(); g.ellipse(0, 0, S * 0.1, S * 0.035, 0, 0, TAU); g.fill();
          g.strokeStyle = "rgba(150,130,100,.7)"; g.lineWidth = 1; g.beginPath(); g.moveTo(-S * 0.1, 0); g.lineTo(S * 0.1, 0); g.stroke();
          g.restore();
        }
        // hover + cursor
        if (hover >= 0 && myTurn() && !cursorOn) { g.strokeStyle = "rgba(255,255,255,.6)"; g.lineWidth = 3; g.beginPath(); g.arc(px(hover), py(hover), R * 1.25, 0, TAU); g.stroke(); }
        if (cursorOn && !ended) {
          g.save(); g.strokeStyle = "#fff"; g.lineWidth = 4; g.globalAlpha = 0.9;
          g.beginPath(); g.arc(px(cursor), py(cursor), R * 1.38, 0, TAU); g.stroke();
          g.strokeStyle = s.turn === "fox" ? FOXC : HENC; g.lineWidth = 2; g.beginPath(); g.arc(px(cursor), py(cursor), R * 1.52, 0, TAU); g.stroke();
          g.restore();
        }
        drawPanel(g);
      },
    };
  },
};
