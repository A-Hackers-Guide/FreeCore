// Roll Call — five dice, three rolls, thirteen boxes. Solo (with daily dice), vs computer, pass-and-play 2–6.
import * as L from "../logic/rollcall.js";
import { mulberry32 } from "../lib/rng.js";
import { text, rr, fillRR, circle, shade, alpha, particles, ease, clamp, TAU, focusRing } from "../lib/draw.js";

const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
const INK = "#2b2118", PAPER = "#fbf6ea";

function drawDie(g, cx, cy, D, face, { rot = 0, held = false, col = "#e5484d", lift = 0, dim = false } = {}) {
  g.save();
  // shadow on the felt
  g.fillStyle = `rgba(0,0,0,${0.32 - Math.min(0.2, lift / D * 0.3)})`;
  g.beginPath(); g.ellipse(cx + D * 0.06, cy + D * 0.5, D * (0.5 - lift / D * 0.12), D * 0.13, 0, 0, TAU); g.fill();
  g.translate(cx, cy - lift); g.rotate(rot);
  const r = D * 0.2, h = D / 2;
  g.fillStyle = "#b9ad98"; rr(g, -h + D * 0.04, -h + D * 0.08, D, D, r).fill(); // depth
  const grd = g.createLinearGradient(-h, -h, h, h);
  grd.addColorStop(0, dim ? "#ece6da" : "#fffefa"); grd.addColorStop(1, dim ? "#cfc7b8" : "#e6dccb");
  g.fillStyle = grd; rr(g, -h, -h, D, D, r).fill();
  g.strokeStyle = held ? col : "rgba(60,40,20,.35)"; g.lineWidth = held ? D * 0.07 : 1.5; rr(g, -h, -h, D, D, r).stroke();
  g.fillStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.ellipse(-h * 0.35, -h * 0.55, h * 0.45, h * 0.16, -0.4, 0, TAU); g.fill();
  const pr = D * 0.085, off = D * 0.26;
  for (const [px, py] of PIPS[face] || []) {
    const x = px * off, y = py * off;
    circle(g, x, y + pr * 0.12, pr, "rgba(255,255,255,.7)");
    circle(g, x, y, pr, face === 1 ? "#b3261e" : INK);
    circle(g, x - pr * 0.3, y - pr * 0.3, pr * 0.3, "rgba(255,255,255,.18)");
  }
  g.restore();
}
function miniDie(g, x, y, s, face) {
  fillRR(g, x, y, s, s, s * 0.22, "#fffdf6"); g.strokeStyle = "rgba(43,33,24,.5)"; g.lineWidth = 1.2; rr(g, x, y, s, s, s * 0.22).stroke();
  for (const [px, py] of PIPS[face]) circle(g, x + s / 2 + px * s * 0.26, y + s / 2 + py * s * 0.26, s * 0.09, INK);
}

export default {
  size: (aspect) => (aspect >= 1 ? [clamp(Math.round(740 * aspect), 1100, 1500), 740] : [480, clamp(Math.round(480 / aspect), 800, 1040)]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    const mode = ctx.mode;
    const n = mode === "solo" ? 1 : mode === "ai" ? 2 : clamp(Number(mode.slice(1)) || 2, 2, 6);
    const names = mode === "solo" ? [ctx.profile || "You"] : mode === "ai" ? ["You", "Computer"] : ctx.names.slice(0, n);
    const isAI = (p) => mode === "ai" && p === 1;
    const pcol = (p) => (p < 4 ? ctx.pal.players[p] : ctx.pal.series[p]);
    let s = saved?.s || L.newGame(n);
    let rng = mulberry32(saved?.rs ?? ctx.seed);
    let sel = -1, focus = 5, cursorOn = false, view = -1, busy = false, planner = null, ended = false;
    let tumble = [], banner = null, flash = null;
    const parts = particles(ctx.lowFx ? 40 : 220);
    const now = () => performance.now() / 1000;

    /* -------------------------------------------------------- layout */
    const pad = 14;
    const Lay = {};
    if (!wide) {
      Lay.head = { x: pad, y: 10, w: W - 2 * pad, h: 58 };
      Lay.tray = { x: pad, y: 78, w: W - 2 * pad, h: 150 };
      Lay.D = 70;
      Lay.roll = { x: pad, y: 240, w: W - 2 * pad, h: 64 };
      Lay.cardY = 318;
      Lay.rh = Math.min(72, Math.floor((H - Lay.cardY - 72) / 7));
      Lay.hw = (W - 2 * pad - 10) / 2;
      Lay.totalY = Lay.cardY + 7 * Lay.rh + 8;
    } else {
      const LW = Math.min(540, Math.round(W * 0.42));
      Lay.head = { x: 24, y: 16, w: LW, h: 64 };
      Lay.tray = { x: 24, y: 96, w: LW, h: 220 };
      Lay.D = Math.min(86, (LW - 60) / 5.6);
      Lay.roll = { x: 24, y: 334, w: LW, h: 76 };
      Lay.info = { x: 24, y: 430, w: LW, h: H - 446 };
      Lay.tab = { x: LW + 52, y: 16, w: W - LW - 52 - 24, h: H - 32 };
      Lay.rh = Lay.tab.h / 16;
      Lay.lw = Math.min(230, Lay.tab.w * 0.36);
      Lay.pw = (Lay.tab.w - Lay.lw) / n;
    }
    const dieCenter = (i) => { const T = Lay.tray, D = Lay.D, gap = (T.w - 5 * D) / 6; return [T.x + gap + D / 2 + i * (D + gap), T.y + (wide ? 92 : 64)]; };
    const dieRect = (i) => { const [x, y] = dieCenter(i), D = Lay.D; return { x: x - D / 2 - 6, y: y - D / 2 - 10, w: D + 12, h: D + 34 }; };
    function catRect(c) { // whole row (pointer target / focus ring)
      if (!wide) { const up = c < 6, r = up ? c : c - 6; return { x: pad + (up ? 0 : Lay.hw + 10), y: Lay.cardY + r * Lay.rh, w: Lay.hw, h: Lay.rh }; }
      const r = c < 6 ? c + 1 : c + 2;
      return { x: Lay.tab.x, y: Lay.tab.y + r * Lay.rh, w: Lay.tab.w, h: Lay.rh };
    }
    const chipRect = (i) => { const A = Lay.head, w = A.w / n; return { x: A.x + i * w + 3, y: A.y, w: w - 6, h: A.h }; };
    const items = () => [0, 1, 2, 3, 4].map(dieRect).concat([Lay.roll], L.CATS.map((_, c) => catRect(c)));
    const inR = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

    /* --------------------------------------------------------- state */
    const P = () => s.players[s.turn];
    const tumbling = () => tumble.some((t) => t && now() - t.t0 < t.dur);
    const human = () => !s.over && !ended && !isAI(s.turn) && !busy;
    function hud() {
      const o = {};
      if (n <= 2) s.players.forEach((p, i) => { o[n === 1 ? "Score" : names[i]] = L.total(p); });
      o.Turn = s.over ? "—" : `${Math.min(13, s.round + 1)}/13`;
      ctx.hud(o);
    }
    function save() { ctx.save(); }
    function doRoll() {
      if (s.rolls >= 3 || s.over) return false;
      if (s.rolls === 0) s.held = [false, false, false, false, false];
      L.roll(s, rng);
      const t0 = now();
      tumble = s.held.map((h, i) => (h ? null : { t0, dur: 0.5 + i * 0.07 + Math.random() * 0.08, spin: (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 5), seed: Math.random() * 100 }));
      sel = -1;
      ctx.sfx("deal", { pitch: 0.8 + Math.random() * 0.3 }); ctx.haptic("light");
      ctx.later(() => { ctx.sfx("thud"); ctx.dirty(); afterRoll(); }, 650);
      save(); ctx.dirty();
      return true;
    }
    function afterRoll() {
      if (L.isFive(s.dice) && !isAI(s.turn)) {
        ctx.badge("five");
        if (P().card[L.FIVE] == null || P().card[L.FIVE] === 50) ctx.celebrate("Five alike!");
      }
      if (!isAI(s.turn)) { if (s.rolls >= 3) { focus = bestOpen(); } }
    }
    const bestOpen = () => 6 + Math.max(0, L.bestCat(s.dice, P()).cat);
    function hold(i) {
      if (!human() || tumbling()) return;
      if (!L.toggleHold(s, i)) { ctx.sfx("error"); return; }
      ctx.sfx(s.held[i] ? "select" : "click"); save(); ctx.dirty();
    }
    function rollBtn() {
      if (!human() || tumbling()) return;
      if (s.rolls >= 3) { ctx.sfx("error"); ctx.toast("No rolls left: pick a box to score"); return; }
      doRoll();
    }
    function doScore(c) {
      const who = s.turn, p = P(), hadBonus = L.bonusOf(p) > 0;
      const r = L.scoreCat(s, c);
      if (!r) { ctx.sfx("error"); return; }
      const R = catRect(c);
      const cx = wide ? Lay.tab.x + Lay.lw + Lay.pw * (who + 0.5) : R.x + R.w * 0.8;
      flash = { c, who, t0: now() };
      if (r.points > 0 || r.extra) { ctx.sfx("coin", { pitch: 0.9 + Math.min(0.6, r.points / 80) }); parts.burst(cx, R.y + R.h / 2, { n: ctx.lowFx ? 8 : 22, color: [pcol(who), "#ffd43b", "#fff"], speed: 160, life: 0.7, size: 5 }); }
      else ctx.sfx("thud");
      if (r.extra) ctx.toast("Extra Five Alike: +100!");
      if (!isAI(who)) {
        if (!hadBonus && L.bonusOf(p)) { ctx.badge("bonus"); ctx.toast("Top bonus +35!"); }
      }
      sel = -1; view = -1; tumble = [];
      hud(); save(); ctx.dirty();
      if (s.over) { ended = true; ctx.later(finish, 1100); return; }
      newTurn();
    }
    function newTurn() {
      planner = null; focus = 5;
      if (n > 1) banner = { text: isAI(s.turn) ? "Computer's turn" : mode === "ai" ? "Your turn" : `${names[s.turn]}'s turn`, col: pcol(s.turn), t0: now() };
      ctx.dirty();
      if (isAI(s.turn)) { busy = true; ctx.later(aiStep, 1100); }
    }
    function aiStep() {
      if (s.over) return;
      planner = planner || L.makePlanner(P());
      const st = L.aiStep(s, planner);
      if (st.type === "roll") {
        const changed = s.rolls > 0 && st.held.some((h, i) => h !== s.held[i]);
        if (changed) { s.held = st.held; ctx.sfx("select"); ctx.dirty(); }
        ctx.later(() => { doRoll(); ctx.later(aiStep, 1000); }, changed ? 600 : 150);
      } else {
        sel = st.cat; ctx.dirty();
        ctx.later(() => { busy = false; sel = -1; doScore(st.cat); if (!isAI(s.turn)) busy = false; }, 850);
      }
    }
    function finish() {
      const t = L.totals(s);
      const det = s.players.map((p, i) => `${names[i]} ${t[i]}`).join(" · ");
      const p0 = s.players[0];
      if (n === 1) {
        if (t[0] >= 250) ctx.badge("s250");
        ctx.end({ score: t[0], title: ctx.daily ? "Daily dice done" : "Final score", detail: `Top section ${L.upperSum(p0)}/63${L.bonusOf(p0) ? " (+35 bonus)" : ""}${p0.extra ? ` · Five Alike bonus +${p0.extra}` : ""}` });
      } else if (mode === "ai") {
        if (t[0] >= 250) ctx.badge("s250");
        if (t[0] > t[1]) ctx.badge("beat");
        ctx.end({ won: t[0] === t[1] ? undefined : t[0] > t[1], score: t[0], title: t[0] === t[1] ? "It's a tie" : t[0] > t[1] ? "You win!" : "The computer wins", detail: `You ${t[0]} – ${t[1]} Computer` });
      } else {
        const w = L.winners(s);
        ctx.end({ title: w.length > 1 ? "Tie: " + w.map((i) => names[i]).join(" & ") : `${names[w[0]]} wins!`, detail: det });
      }
    }
    function tapCat(c, confirm) {
      if (!human() || tumbling()) return;
      if (s.rolls === 0) { ctx.sfx("error"); ctx.toast("Roll the dice first"); return; }
      if (P().card[c] != null) { ctx.sfx("error"); return; }
      if (confirm || sel === c) doScore(c);
      else { sel = c; ctx.sfx("move"); ctx.dirty(); }
    }
    function moveFocus(dir) {
      const its = items(), a = its[focus], ax = a.x + a.w / 2, ay = a.y + a.h / 2;
      const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
      let best = -1, bs = Infinity;
      its.forEach((r, i) => {
        if (i === focus) return;
        const ex = r.x + r.w / 2 - ax, ey = r.y + r.h / 2 - ay, main = ex * dx + ey * dy;
        if (main <= 4) return;
        const sc = main + (Math.abs(ex * dy) + Math.abs(ey * dx)) * 2.2;
        if (sc < bs) { bs = sc; best = i; }
      });
      if (best >= 0) { focus = best; ctx.sfx("move"); }
    }

    /* ----------------------------------------------------- drawing */
    let bg = null;
    function background(g) {
      if (!bg) {
        bg = document.createElement("canvas"); bg.width = W; bg.height = H;
        const b = bg.getContext("2d");
        const grd = b.createLinearGradient(0, 0, W, H); grd.addColorStop(0, "#5a3520"); grd.addColorStop(1, "#2e190d");
        b.fillStyle = grd; b.fillRect(0, 0, W, H);
        for (let i = 0; i < 70; i++) { b.strokeStyle = `rgba(${Math.random() < 0.5 ? "255,220,180" : "0,0,0"},${0.03 + Math.random() * 0.04})`; b.lineWidth = 1 + Math.random() * 3; b.beginPath(); const y = Math.random() * H; b.moveTo(0, y); b.bezierCurveTo(W * 0.3, y + (Math.random() - 0.5) * 40, W * 0.7, y + (Math.random() - 0.5) * 40, W, y + (Math.random() - 0.5) * 30); b.stroke(); }
        const T = Lay.tray;
        b.fillStyle = "rgba(0,0,0,.35)"; rr(b, T.x + 3, T.y + 6, T.w, T.h, 22).fill();
        const fr = b.createLinearGradient(0, T.y, 0, T.y + T.h); fr.addColorStop(0, "#a8703f"); fr.addColorStop(1, "#6b4020");
        b.fillStyle = fr; rr(b, T.x, T.y, T.w, T.h, 22).fill();
        const felt = b.createRadialGradient(T.x + T.w / 2, T.y + T.h * 0.4, 10, T.x + T.w / 2, T.y + T.h / 2, T.w * 0.7);
        felt.addColorStop(0, "#1f8a57"); felt.addColorStop(1, "#0d4a2d");
        b.fillStyle = felt; rr(b, T.x + 12, T.y + 12, T.w - 24, T.h - 24, 14).fill();
        b.strokeStyle = "rgba(0,0,0,.35)"; b.lineWidth = 4; rr(b, T.x + 13, T.y + 14, T.w - 26, T.h - 26, 13).stroke();
        for (let i = 0; i < T.w * T.h / 60; i++) { b.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,.03)" : "rgba(0,0,0,.05)"; b.fillRect(T.x + 14 + Math.random() * (T.w - 28), T.y + 14 + Math.random() * (T.h - 28), 1.5, 1.5); }
      }
      g.drawImage(bg, 0, 0, W, H);
    }
    function drawHeader(g) {
      for (let i = 0; i < n; i++) {
        const R = chipRect(i), cur = i === s.turn && !s.over, viewing = !wide && view === i;
        fillRR(g, R.x, R.y, R.w, R.h, 14, cur ? alpha(pcol(i), 0.92) : "rgba(255,255,255,.08)");
        if (viewing) { g.strokeStyle = "#fff"; g.lineWidth = 3; rr(g, R.x, R.y, R.w, R.h, 14).stroke(); }
        const small = R.w < 90;
        const nm = names[i].length > (small ? 6 : 12) ? names[i].slice(0, small ? 5 : 11) + "…" : names[i];
        text(g, nm, R.x + R.w / 2, R.y + R.h * 0.32, { size: small ? 13 : 16, color: cur ? "#fff" : "rgba(255,240,220,.8)", weight: 700 });
        text(g, String(L.total(s.players[i])), R.x + R.w / 2, R.y + R.h * 0.7, { size: small ? 19 : 22, color: "#fff", weight: 800 });
        if (ctx.pal.shapes && n > 1) text(g, String(i + 1), R.x + 12, R.y + 13, { size: 11, color: "rgba(255,255,255,.8)" });
      }
    }
    function drawDice(g, t) {
      for (let i = 0; i < 5; i++) {
        const [x, y] = dieCenter(i), D = Lay.D, tm = tumble[i];
        let face = s.dice[i], rot = 0, lift = s.held[i] ? 6 : 0, ox = 0;
        if (tm && t - tm.t0 < tm.dur) {
          const k = (t - tm.t0) / tm.dur;
          face = 1 + (Math.floor(t * 18 + tm.seed) % 6);
          rot = tm.spin * (1 - ease.out(k));
          lift = Math.abs(Math.sin(k * Math.PI * 2.2)) * D * 0.32 * (1 - k);
          ox = (1 - ease.out(k)) * D * 0.3 * (i < 2 ? 1 : i > 2 ? -1 : 0);
        }
        const dim = s.rolls === 0 && !s.over;
        drawDie(g, x + ox, y, D, face, { rot, held: s.held[i] && s.rolls > 0, col: pcol(s.turn), lift, dim });
        if (s.held[i] && s.rolls > 0) {
          fillRR(g, x - 30, y + D / 2 + 8, 60, 22, 11, pcol(s.turn));
          text(g, "HELD", x, y + D / 2 + 19.5, { size: 13, color: "#fff", weight: 800 });
        }
      }
      if (s.rolls === 0 && !s.over && !tumbling()) text(g, isAI(s.turn) ? "" : "Roll to start your turn", Lay.tray.x + Lay.tray.w / 2, Lay.tray.y + Lay.tray.h - 22, { size: 15, color: "rgba(255,255,255,.75)", weight: 600 });
    }
    function drawRoll(g) {
      const R = Lay.roll, can = human() && s.rolls < 3 && !tumbling();
      g.fillStyle = "rgba(0,0,0,.35)"; rr(g, R.x + 2, R.y + 5, R.w, R.h, R.h / 2).fill();
      const grd = g.createLinearGradient(0, R.y, 0, R.y + R.h);
      grd.addColorStop(0, can ? "#ef6b4e" : "#6b5a4e"); grd.addColorStop(1, can ? "#b8321c" : "#4a3d34");
      g.fillStyle = grd; rr(g, R.x, R.y, R.w, R.h, R.h / 2).fill();
      g.fillStyle = "rgba(255,255,255,.18)"; rr(g, R.x + 10, R.y + 5, R.w - 20, R.h * 0.35, R.h / 4).fill();
      const label = s.over ? "Game over" : isAI(s.turn) ? "Computer is playing…" : s.rolls === 0 ? "Roll the dice" : s.rolls < 3 ? "Roll again" : "Pick a box to score";
      text(g, label, R.x + R.w / 2 - (s.rolls > 0 && s.rolls < 3 ? 30 : 0), R.y + R.h / 2 + 1, { size: wide ? 26 : 23, color: "#fff", weight: 800, shadow: "rgba(0,0,0,.3)" });
      for (let k = 0; k < 3; k++) circle(g, R.x + R.w - 70 + k * 22, R.y + R.h / 2, 7, k < s.rolls ? "rgba(255,255,255,.35)" : "#fff");
    }
    function rowLabel(g, c, x, y, h, size) {
      if (c < 6) { const m = Math.min(26, h * 0.5); miniDie(g, x, y + (h - m) / 2, m, c + 1); text(g, L.CATS[c].label, x + m + 8, y + h / 2 + 1, { size, color: INK, align: "left", weight: 700 }); }
      else text(g, L.CATS[c].label, x, y + h / 2 + 1, { size, color: INK, align: "left", weight: 700 });
    }
    function valueText(g, p, who, c, x, y, size) {
      const v = s.players[p].card[c];
      if (v != null) { text(g, String(v), x, y, { size, color: v ? INK : "rgba(43,33,24,.4)", weight: 800 }); return; }
      if (p === s.turn && s.rolls > 0 && !s.over && !tumbling()) text(g, String(L.scoreFor(c, s.dice)), x, y, { size: size * 0.92, color: alpha(shade(pcol(p), -0.25), sel === c ? 1 : 0.6), weight: sel === c ? 800 : 600 });
    }
    function drawCardPortrait(g, t) {
      const vp = view >= 0 ? view : s.turn, p = s.players[vp], rh = Lay.rh;
      for (const up of [true, false]) {
        const x = pad + (up ? 0 : Lay.hw + 10), y = Lay.cardY, w = Lay.hw;
        g.fillStyle = "rgba(0,0,0,.35)"; rr(g, x + 2, y + 4, w, rh * 7, 12).fill();
        fillRR(g, x, y, w, rh * 7, 12, PAPER);
        for (let r = 0; r < 7; r++) {
          const c = up ? r : r + 6, ry = y + r * rh;
          if (r) { g.strokeStyle = "rgba(43,33,24,.14)"; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 8, ry); g.lineTo(x + w - 8, ry); g.stroke(); }
          if (up && r === 6) {
            fillRR(g, x + 4, ry + 4, w - 8, rh - 8, 8, "rgba(43,33,24,.07)");
            text(g, "Bonus", x + 12, ry + rh / 2 - 7, { size: 15, color: INK, align: "left", weight: 700 });
            text(g, "top 63+", x + 12, ry + rh / 2 + 11, { size: 12, color: "rgba(43,33,24,.6)", align: "left", weight: 600 });
            const b = L.bonusOf(p);
            text(g, b ? "+35" : `${L.upperSum(p)}/63`, x + w - 40, ry + rh / 2 + 1, { size: b ? 21 : 16, color: b ? shade(ctx.pal.good, -0.2) : "rgba(43,33,24,.65)", weight: 800 });
            continue;
          }
          const fl = flash && flash.c === c && flash.who === vp ? Math.max(0, 1 - (t - flash.t0) / 0.8) : 0;
          if (vp === s.turn && sel === c) { fillRR(g, x + 3, ry + 3, w - 6, rh - 6, 9, alpha(pcol(vp), 0.22)); g.strokeStyle = pcol(vp); g.lineWidth = 2.5; rr(g, x + 3, ry + 3, w - 6, rh - 6, 9).stroke(); }
          if (fl) fillRR(g, x + 3, ry + 3, w - 6, rh - 6, 9, alpha("#ffd43b", fl * 0.6));
          rowLabel(g, c, x + 10, ry, rh, c < 6 ? 17 : 16);
          valueText(g, vp, vp, c, x + w - 32, ry + rh / 2 + 1, 22);
        }
      }
      const ty = Lay.totalY;
      fillRR(g, pad, ty, W - 2 * pad, 48, 14, "rgba(0,0,0,.3)");
      const lbl = view >= 0 && view !== s.turn ? `${names[vp]}'s card · tap to go back` : n > 1 ? `${names[vp]} · Turn ${Math.min(13, s.round + 1)} of 13` : `Turn ${Math.min(13, s.round + 1)} of 13`;
      text(g, lbl, pad + 16, ty + 24, { size: 15, color: "rgba(255,240,220,.85)", align: "left", weight: 600 });
      text(g, "Total " + L.total(p), W - pad - 16, ty + 24, { size: 21, color: "#fff", align: "right", weight: 800 });
    }
    function drawTable(g, t) {
      const T = Lay.tab, rh = Lay.rh, lw = Lay.lw, pw = Lay.pw;
      g.fillStyle = "rgba(0,0,0,.35)"; rr(g, T.x + 3, T.y + 6, T.w, T.h, 14).fill();
      fillRR(g, T.x, T.y, T.w, T.h, 14, PAPER);
      if (!s.over) fillRR(g, T.x + lw + s.turn * pw + 2, T.y + 2, pw - 4, T.h - 4, 10, alpha(pcol(s.turn), 0.1));
      for (let i = 0; i < n; i++) {
        const cx = T.x + lw + pw * (i + 0.5);
        const nm = names[i].length > Math.floor(pw / 11) ? names[i].slice(0, Math.max(3, Math.floor(pw / 11) - 1)) + "…" : names[i];
        text(g, nm, cx, T.y + rh / 2 + 1, { size: 16, color: shade(pcol(i), -0.3), weight: 800 });
      }
      text(g, "Box", T.x + 16, T.y + rh / 2 + 1, { size: 15, color: "rgba(43,33,24,.6)", align: "left", weight: 700 });
      for (let r = 1; r < 16; r++) {
        const y = T.y + r * rh;
        g.strokeStyle = r === 8 || r === 15 || r === 7 ? "rgba(43,33,24,.35)" : "rgba(43,33,24,.13)"; g.lineWidth = r === 8 || r === 15 || r === 7 ? 2 : 1;
        g.beginPath(); g.moveTo(T.x + 8, y); g.lineTo(T.x + T.w - 8, y); g.stroke();
        const c = r <= 6 ? r - 1 : r >= 8 && r <= 14 ? r - 2 : -1;
        if (c >= 0) {
          if (sel === c && !s.over) { fillRR(g, T.x + 3, y + 2, T.w - 6, rh - 4, 8, alpha(pcol(s.turn), 0.2)); g.strokeStyle = pcol(s.turn); g.lineWidth = 2.5; rr(g, T.x + 3, y + 2, T.w - 6, rh - 4, 8).stroke(); }
          if (flash && flash.c === c) { const fl = Math.max(0, 1 - (t - flash.t0) / 0.8); if (fl) fillRR(g, T.x + lw + flash.who * pw + 3, y + 3, pw - 6, rh - 6, 8, alpha("#ffd43b", fl * 0.7)); }
          rowLabel(g, c, T.x + 14, y, rh, 17);
          for (let i = 0; i < n; i++) valueText(g, i, i, c, T.x + lw + pw * (i + 0.5), y + rh / 2 + 1, 20);
        } else if (r === 7) {
          text(g, "Bonus (top 63+)", T.x + 14, y + rh / 2 + 1, { size: 15, color: INK, align: "left", weight: 700 });
          for (let i = 0; i < n; i++) { const p = s.players[i], b = L.bonusOf(p); text(g, b ? "+35" : `${L.upperSum(p)}/63`, T.x + lw + pw * (i + 0.5), y + rh / 2 + 1, { size: b ? 19 : 15, color: b ? shade(ctx.pal.good, -0.2) : "rgba(43,33,24,.6)", weight: 800 }); }
        } else if (r === 15) {
          text(g, "Total", T.x + 14, y + rh / 2 + 1, { size: 19, color: INK, align: "left", weight: 800 });
          for (let i = 0; i < n; i++) text(g, String(L.total(s.players[i])), T.x + lw + pw * (i + 0.5), y + rh / 2 + 1, { size: 22, color: INK, weight: 800 });
        }
      }
    }
    function drawInfo(g) {
      const A = Lay.info; if (!A) return;
      const lines = s.over ? ["Final scores are in!"] : isAI(s.turn) ? ["The computer is rolling…"] :
        s.rolls === 0 ? [`${n > 1 ? names[s.turn] + ": " : ""}roll the dice to start turn ${s.round + 1} of 13.`] :
        s.rolls < 3 ? [`Roll ${s.rolls} of 3. Tap dice to hold them,`, "then roll again or pick a box on the card."] : ["Last roll: pick a box on the card to score."];
      lines.forEach((l, i) => text(g, l, A.x + A.w / 2, A.y + 16 + i * 26, { size: 18, color: "rgba(255,240,220,.85)", weight: 600 }));
      if (!s.over && s.rolls > 0) {
        const p = P(), b = L.bestCat(s.dice, p);
        if (!isAI(s.turn) && b.cat >= 0) text(g, `Best looking box: ${L.CATS[b.cat].label} (${L.scoreFor(b.cat, s.dice)})`, A.x + A.w / 2, A.y + 92, { size: 15, color: "rgba(255,240,220,.55)", weight: 500 });
      }
      text(g, ctx.daily ? "Daily dice: everyone gets the same rolls today" : "", A.x + A.w / 2, A.y + A.h - 18, { size: 14, color: "rgba(255,240,220,.5)", weight: 500 });
    }
    function drawBanner(g, t) {
      if (!banner) return;
      const k = (t - banner.t0) / 1.3;
      if (k >= 1) { banner = null; return; }
      const a = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1;
      const T = Lay.tray, w = Math.min(T.w - 40, 360), x = T.x + (T.w - w) / 2, y = T.y + T.h / 2 - 32 - (1 - ease.out(Math.min(1, k * 4))) * 20;
      g.globalAlpha = a;
      fillRR(g, x, y, w, 64, 32, alpha(banner.col, 0.95));
      g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 3; rr(g, x, y, w, 64, 32).stroke();
      text(g, banner.text, x + w / 2, y + 33, { size: 26, color: "#fff", weight: 800, shadow: "rgba(0,0,0,.3)" });
      g.globalAlpha = 1;
    }

    hud();
    if (!saved && n > 1) newTurn();
    else if (isAI(s.turn) && !s.over) { busy = true; ctx.later(aiStep, 700); }

    return {
      get animating() { return tumbling() || !!banner || parts.list.length > 0 || (flash && now() - flash.t0 < 0.9); },
      update(dt) { parts.update(dt); },
      button(b, p, repeat) {
        if (["up", "down", "left", "right"].includes(b)) { if (!cursorOn) { cursorOn = true; ctx.dirty(); return; } moveFocus(b); ctx.dirty(); return; }
        if (repeat) return;
        cursorOn = true;
        if (b === "a") {
          if (focus < 5) hold(focus);
          else if (focus === 5) rollBtn();
          else tapCat(focus - 6, true);
        } else if (b === "b") { focus = s.rolls > 0 ? 0 : 5; sel = -1; ctx.sfx("click"); }
        else if (b === "c") rollBtn();
        ctx.dirty();
      },
      key(e) {
        if (/^[1-5]$/.test(e.key)) { hold(Number(e.key) - 1); return true; }
        if (e.key === "r" || e.key === "R") { rollBtn(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "up") return;
        cursorOn = false;
        if (!wide) for (let i = 0; i < n; i++) if (inR(chipRect(i), x, y)) { view = view === i || i === s.turn ? -1 : i; ctx.sfx("click"); ctx.dirty(); return; }
        if (!wide && view >= 0 && y > Lay.cardY) { view = -1; ctx.dirty(); return; }
        for (let i = 0; i < 5; i++) if (inR(dieRect(i), x, y)) { focus = i; hold(i); return; }
        if (inR(Lay.roll, x, y)) { focus = 5; rollBtn(); return; }
        for (let c = 0; c < L.NCAT; c++) if (inR(catRect(c), x, y)) { focus = 6 + c; tapCat(c, false); return; }
      },
      serialize: () => ({ s, rs: rng.state() }),
      draw(g) {
        const t = now();
        background(g);
        drawHeader(g);
        drawDice(g, t);
        drawRoll(g);
        if (wide) { drawTable(g, t); drawInfo(g); } else drawCardPortrait(g, t);
        parts.draw(g);
        drawBanner(g, t);
        if (cursorOn && human()) { const r = items()[focus]; focusRing(g, r.x - 3, r.y - 3, r.w + 6, r.h + 6, "#ffd43b", t, 12); }
      },
      // test hook for the harness: let the computer play the current human turn
      _auto() { if (!human() || tumbling()) return false; const st = L.aiStep(s); if (st.type === "roll") { s.held = st.held; doRoll(); } else doScore(st.cat); return true; },
      get _over() { return s.over; },
    };
  },
};
