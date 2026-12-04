// Treetop Climb — roll, count, climb ladders, slide down vines. vs a computer critter or 2–4 players.
import { CLASSIC, LAST, cellOf, jumpsOf, move, generate, tallestLadder, cleanState } from "../logic/treetop.js";
import { text, fillRR, rr, circle, particles, shade, alpha, TAU } from "../lib/draw.js";

const ANIMALS = ["Owl", "Fox", "Bear", "Bunny"];
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };

export default {
  size: (aspect) => (aspect >= 1.15 ? [1060, 680] : [680, Math.round(Math.min(1320, Math.max(1000, 680 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    const ai = ctx.mode === "ai";
    const N = ai ? 2 : Math.min(4, Math.max(2, Number(String(ctx.mode).slice(1)) || 2));
    const finishRule = ["exact", "bounce", "any"].includes(ctx.opt("finish")) ? ctx.opt("finish") : "exact";
    const spd = { slow: 0.42, fast: 0.13 }[ctx.opt("speed")] || 0.24;
    const calm = () => ctx.reducedMotion;
    const stepDur = () => (calm() ? 0.1 : spd), jumpDur = () => (calm() ? 0.3 : 0.9);

    let st = cleanState(saved, N);
    if (st) { for (let i = 0; i < st.rolls; i++) ctx.rng(); } // keep the dice sequence going after Continue
    else {
      const layout = ctx.opt("layout") === "new" ? generate(ctx.rng) : { ladders: CLASSIC.ladders.map((p) => p.slice()), vines: CLASSIC.vines.map((p) => p.slice()) };
      st = { layout, players: Array.from({ length: N }, () => ({ pos: 0, slid: 0, sixes: 0, big: false, rolls: 0 })), turn: 0, rolls: 0, last: 0 };
    }
    const jumps = jumpsOf(st.layout), tall = tallestLadder(st.layout);
    const name = (p) => (ai ? (p === 0 ? "You" : "Fox") : ctx.names[p] || "Player " + (p + 1));
    const who = (p) => (ai ? name(p) : `${name(p)} (${ANIMALS[p]})`);
    const isHuman = (p) => !ai || p === 0;
    const fx = particles(ctx.lowFx ? 60 : 240);

    // geometry
    const BS = 640, C = BS / 10, BX = 20, BY = wide ? 20 : 96;
    const panel = wide ? { x: BX + BS + 24, y: 20, w: W - (BX + BS + 24) - 20, h: H - 40 } : { x: 20, y: BY + BS + 20, w: W - 40, h: H - (BY + BS + 20) - 20 };
    const die = wide ? { x: panel.x + panel.w / 2 - 80, y: 150, s: 160 } : { x: panel.x + 16, y: panel.y + 16, s: Math.min(230, panel.w * 0.4, panel.h - 80) };
    const sq = (n) => { if (n <= 0) return [BX + C * 0.5, BY + BS - C * 0.42]; /* waiting at the foot of the tree, on square 1 */ const { row, col } = cellOf(n); return [BX + (col + 0.5) * C, BY + (9 - row + 0.5) * C]; };
    function vinePoint(a, b, t) {
      const [x0, y0] = sq(a), [x1, y1] = sq(b), dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
      const w = Math.sin(t * Math.PI * 3) * C * 0.32 * Math.sin(t * Math.PI);
      return [x0 + dx * t + (-dy / l) * w, y0 + dy * t + (dx / l) * w];
    }

    let anim = null, dice = null, over = false, msg = "", pulse = 0, winner = -1;
    function hud() {
      const p = anim ? anim.p : st.turn;
      ctx.hud({ Turn: over ? "—" : name(p), Square: st.players[p].pos || "Start" });
    }
    const busy = () => !!anim || !!dice || over;

    function roll() {
      if (busy()) return;
      const v = 1 + Math.floor(ctx.rng() * 6);
      dice = { t: 0, dur: calm() ? 0.15 : 0.6, val: v, face: v, p: st.turn };
      ctx.sfx("deal"); ctx.haptic("tap");
    }
    function startMove(p, v) {
      st.last = v;
      const pl = st.players[p];
      const m = move(pl.pos, v, finishRule, jumps);
      if (m.blocked) {
        const need = LAST - pl.pos;
        msg = `${name(p)} needs exactly ${need}`;
        ctx.announce(`${who(p)} rolled ${v}. Needs exactly ${need} to reach the top.`);
        ctx.sfx("error");
        commit(p, v, m);
        return;
      }
      anim = { p, v, m, i: 0, t: 0, phase: m.path.length ? "walk" : "jump", from: pl.pos };
      hud();
    }
    function commit(p, v, m) {
      const pl = st.players[p];
      st.rolls++; pl.rolls++;
      if (v === 6) { pl.sixes++; if (pl.sixes >= 3 && isHuman(p)) ctx.badge("six"); }
      pl.pos = m.end;
      if (m.jump?.kind === "vine") pl.slid++;
      if (m.jump?.kind === "ladder" && tall && m.jump.from === tall[0]) { pl.big = true; if (isHuman(p)) ctx.badge("big"); }
      if (!m.blocked) {
        let s = `${who(p)} rolled ${v} and moved to ${m.jump ? m.jump.from : m.end}.`;
        if (m.bounced) s += " Bounced back from the top.";
        if (m.jump?.kind === "ladder") s += ` A ladder! Up to ${m.jump.to}.`;
        if (m.jump?.kind === "vine") s += ` Oh no, a vine! Down to ${m.jump.to}.`;
        ctx.announce(s);
        msg = m.jump?.kind === "ladder" ? "Up the ladder!" : m.jump?.kind === "vine" ? "Wheee! Down the vine!" : m.end === LAST ? "" : `${name(p)}: square ${m.end}`;
      }
      if (pl.pos === LAST) return finish(p);
      st.turn = (st.turn + 1) % N;
      hud(); ctx.save();
      const nx = st.turn;
      if (ai && nx === 1) ctx.later(() => { if (!over && st.turn === 1) roll(); }, calm() ? 600 : 1000);
      else ctx.later(() => { if (!over && st.turn === nx && !busy()) ctx.announce(ai ? "Your turn. Roll the die." : `${who(nx)}'s turn. Roll the die.`); }, 500);
    }
    function finish(p) {
      over = true; winner = p; hud();
      const pl = st.players[p];
      ctx.sfx("win");
      if (!ctx.lowFx) { const [x, y] = sq(LAST); for (let k = 0; k < 4; k++) fx.burst(x, y, { n: 18, color: [ctx.pal.players[p], "#ffd23f", "#ffffff", "#7ee06a"], speed: 220, life: 1.2, size: 5, gravity: 200 }); }
      if (isHuman(p)) { ctx.badge("win"); if (!pl.slid) ctx.badge("clean"); }
      const detail = `${pl.rolls} rolls · ${pl.slid ? pl.slid + (pl.slid === 1 ? " vine slide" : " vine slides") : "no vine slides"}`;
      ctx.later(() => {
        if (ai) ctx.end({ won: p === 0, title: p === 0 ? "You reach the treehouse!" : "Fox reaches the treehouse!", detail: p === 0 ? detail : "Good try! Roll again for a rematch?" });
        else ctx.end({ title: `${name(p)} reaches the treehouse!`, detail });
      }, 1600);
    }

    hud();
    if (ai && st.turn === 1) ctx.later(() => { if (!over && st.turn === 1) roll(); }, 900);
    else ctx.later(() => ctx.announce(ai ? "Your turn. Press to roll the die." : `${who(st.turn)} goes first. Press to roll the die.`), 900);

    return {
      get animating() { return true; },
      update(dt) {
        pulse += dt;
        fx.update(dt);
        if (dice) {
          dice.t += dt;
          if (dice.t < dice.dur) { if (Math.floor(dice.t * 14) !== Math.floor((dice.t - dt) * 14)) dice.face = 1 + Math.floor(Math.random() * 6); }
          else { const d = dice; dice = null; d.face = d.val; st.last = d.val; ctx.sfx("select"); startMove(d.p, d.val); }
        }
        if (anim) {
          anim.t += dt;
          if (anim.phase === "walk" && anim.t >= stepDur()) {
            anim.t = 0;
            const s = anim.m.path[anim.i];
            ctx.sfx("hop", { pitch: 0.9 + (anim.i % 6) * 0.08 });
            anim.i++;
            if (anim.i >= anim.m.path.length) {
              if (anim.m.jump) { anim.phase = "jump"; ctx.sfx(anim.m.jump.kind === "ladder" ? "power" : "whoosh"); ctx.haptic(anim.m.jump.kind === "ladder" ? "success" : "warn"); }
              else { const a = anim; anim = null; commit(a.p, a.v, a.m); }
            }
            void s;
          } else if (anim && anim.phase === "jump" && anim.t >= jumpDur()) {
            const a = anim; anim = null;
            if (a.m.jump.kind === "ladder" && !ctx.lowFx) { const [x, y] = sq(a.m.jump.to); fx.burst(x, y, { n: 12, color: ["#ffd23f", "#fff"], speed: 120, life: 0.6 }); }
            commit(a.p, a.v, a.m);
          }
        }
      },
      button(b, p, repeat) {
        if (repeat) return;
        if ((b === "a" || b === "c") && isHuman(st.turn)) roll();
      },
      key(e) { if ((e.key === "r" || e.key === "R") && !e.ctrlKey && isHuman(st.turn)) { roll(); return true; } return false; },
      pointer(type) { if (type === "down" && isHuman(st.turn)) roll(); },
      serialize: () => (over ? null : JSON.parse(JSON.stringify(st))),
      get debug() { return { st, busy: busy(), jumps: [...jumps] }; },
      draw(g) { drawAll(g); },
    };

    /* -------------------------------------------------------------- drawing */
    function tokenPos(p) {
      const pl = st.players[p];
      if (anim && anim.p === p) {
        const k = Math.min(1, anim.t / (anim.phase === "walk" ? stepDur() : jumpDur()));
        if (anim.phase === "walk") {
          const a = anim.i === 0 ? anim.from : anim.m.path[anim.i - 1], b = anim.m.path[anim.i];
          const [x0, y0] = sq(a), [x1, y1] = sq(b);
          const hop = calm() ? 0 : Math.sin(Math.PI * k) * C * 0.35;
          return [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k - hop];
        }
        const j = anim.m.jump;
        if (j.kind === "vine") return vinePoint(j.from, j.to, k);
        const [x0, y0] = sq(j.from), [x1, y1] = sq(j.to);
        return [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k];
      }
      const [x, y] = sq(pl.pos);
      const same = st.players.map((q, i) => i).filter((i) => st.players[i].pos === pl.pos && !(anim && anim.p === i));
      const k = same.indexOf(p), n = same.length;
      if (n <= 1) return [x, y];
      const off = [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.2], [0.2, 0.2]][k] || [0, 0];
      return [x + off[0] * C, y + off[1] * C];
    }
    function token(g, p, x, y, s = 1, ring = false) {
      const col = ctx.pal.players[p], dark = shade(col, -0.45), R = C * 0.3 * s;
      g.save();
      g.fillStyle = "rgba(0,0,0,.28)"; g.beginPath(); g.ellipse(x, y + R * 0.95, R * 0.9, R * 0.3, 0, 0, TAU); g.fill();
      if (ring) { g.strokeStyle = "#fff8c4"; g.lineWidth = 4 * s; g.globalAlpha = calm() ? 0.9 : 0.6 + 0.4 * Math.sin(pulse * 6); g.beginPath(); g.arc(x, y, R * 1.45, 0, TAU); g.stroke(); g.globalAlpha = 1; }
      g.fillStyle = col; g.strokeStyle = dark; g.lineWidth = Math.max(2, 2.5 * s);
      g.beginPath();
      if (p === 0) { // owl: round body with ear tufts
        g.moveTo(x - R * 0.8, y - R * 0.55); g.lineTo(x - R * 0.55, y - R * 1.15); g.lineTo(x - R * 0.2, y - R * 0.8);
        g.lineTo(x + R * 0.2, y - R * 0.8); g.lineTo(x + R * 0.55, y - R * 1.15); g.lineTo(x + R * 0.8, y - R * 0.55);
        g.arc(x, y, R * 0.95, -0.6, Math.PI + 0.6); g.closePath();
      } else if (p === 1) { // fox: pointed triangle face with ears
        g.moveTo(x, y + R); g.lineTo(x + R, y - R * 0.45); g.lineTo(x + R * 0.85, y - R * 1.15); g.lineTo(x + R * 0.35, y - R * 0.65);
        g.lineTo(x - R * 0.35, y - R * 0.65); g.lineTo(x - R * 0.85, y - R * 1.15); g.lineTo(x - R, y - R * 0.45); g.closePath();
      } else if (p === 2) { // bear: rounded square with round ears
        g.arc(x - R * 0.65, y - R * 0.75, R * 0.35, 0, TAU); g.moveTo(x + R, y - R * 0.75); g.arc(x + R * 0.65, y - R * 0.75, R * 0.35, 0, TAU);
        g.fill(); g.stroke(); g.beginPath(); rr(g, x - R * 0.95, y - R * 0.85, R * 1.9, R * 1.8, R * 0.5);
      } else { // bunny: tall oval with long ears
        g.ellipse(x - R * 0.35, y - R * 1.05, R * 0.22, R * 0.6, -0.15, 0, TAU); g.moveTo(x + R * 0.57, y - R * 1.05); g.ellipse(x + R * 0.35, y - R * 1.05, R * 0.22, R * 0.6, 0.15, 0, TAU);
        g.fill(); g.stroke(); g.beginPath(); g.ellipse(x, y + R * 0.05, R * 0.75, R * 0.95, 0, 0, TAU);
      }
      g.fill(); g.stroke();
      // face
      const ey = p === 1 ? y - R * 0.25 : y - R * 0.2, ex = p === 0 ? R * 0.36 : R * 0.3, er = p === 0 ? R * 0.26 : R * 0.14;
      if (p === 0) { circle(g, x - ex, ey, er, "#fff"); circle(g, x + ex, ey, er, "#fff"); }
      circle(g, x - ex, ey, er * (p === 0 ? 0.5 : 1), "#1b1b1f"); circle(g, x + ex, ey, er * (p === 0 ? 0.5 : 1), "#1b1b1f");
      if (p === 0) { g.fillStyle = "#f2a83a"; g.beginPath(); g.moveTo(x - R * 0.1, y + R * 0.05); g.lineTo(x + R * 0.1, y + R * 0.05); g.lineTo(x, y + R * 0.3); g.fill(); }
      else circle(g, x, y + R * (p === 1 ? 0.45 : 0.25), R * 0.12, "#1b1b1f");
      g.restore();
    }
    function drawDie(g, x, y, s, face, glow) {
      g.save();
      if (glow) { g.shadowColor = "#fff4a0"; g.shadowBlur = calm() ? 14 : 14 + 10 * Math.sin(pulse * 5); }
      fillRR(g, x, y, s, s, s * 0.18, "#fffdf6");
      g.restore();
      g.strokeStyle = "#b9a98a"; g.lineWidth = 3; rr(g, x, y, s, s, s * 0.18).stroke();
      for (const [dx, dy] of PIPS[face] || []) circle(g, x + s / 2 + dx * s * 0.27, y + s / 2 + dy * s * 0.27, s * 0.085, "#2a2320");
    }
    function drawAll(g) {
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#9fe0ff"); sky.addColorStop(1, "#d8f6c8");
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      // trunk and canopy behind the board
      g.fillStyle = "#7a4a24"; g.fillRect(BX + BS / 2 - 50, BY + BS - 10, 100, H - (BY + BS) + 10);
      g.fillStyle = "#3f8f35"; g.beginPath(); g.arc(BX + BS / 2, BY + BS / 2, BS * 0.62, 0, TAU); g.fill();
      fillRR(g, BX - 8, BY - 8, BS + 16, BS + 16, 18, "#2f6b2a");
      for (let n = 1; n <= LAST; n++) {
        const { row, col } = cellOf(n), x = BX + col * C, y = BY + (9 - row) * C;
        g.fillStyle = (row + col) % 2 ? "#a8dc7c" : "#c4ea96";
        g.fillRect(x, y, C, C);
        text(g, String(n), x + 5, y + 11, { size: 12, color: "rgba(30,70,20,.7)", align: "left", weight: 700 });
      }
      // start and treehouse
      { const [x, y] = sq(LAST);
        fillRR(g, x - C * 0.36, y - C * 0.1, C * 0.72, C * 0.42, 4, "#c9773a");
        g.fillStyle = "#e5484d"; g.beginPath(); g.moveTo(x - C * 0.45, y - C * 0.08); g.lineTo(x, y - C * 0.42); g.lineTo(x + C * 0.45, y - C * 0.08); g.fill();
        fillRR(g, x - C * 0.08, y + C * 0.08, C * 0.16, C * 0.24, 2, "#5a3216"); }
      // ladders
      for (const [a, b] of st.layout.ladders) {
        const [x0, y0] = sq(a), [x1, y1] = sq(b), dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), px = (-dy / l) * C * 0.17, py = (dx / l) * C * 0.17;
        g.strokeStyle = "#8a5a2b"; g.lineWidth = 6; g.lineCap = "round";
        g.beginPath(); g.moveTo(x0 + px, y0 + py); g.lineTo(x1 + px, y1 + py); g.moveTo(x0 - px, y0 - py); g.lineTo(x1 - px, y1 - py); g.stroke();
        g.strokeStyle = "#e8c27a"; g.lineWidth = 4;
        const rungs = Math.max(2, Math.floor(l / (C * 0.4)));
        g.beginPath();
        for (let k = 1; k < rungs; k++) { const t = k / rungs, cx = x0 + dx * t, cy = y0 + dy * t; g.moveTo(cx + px, cy + py); g.lineTo(cx - px, cy - py); }
        g.stroke();
      }
      // vines
      for (const [a, b] of st.layout.vines) {
        g.strokeStyle = "#2f7a1f"; g.lineWidth = 9; g.lineCap = "round"; g.lineJoin = "round";
        g.beginPath();
        for (let k = 0; k <= 40; k++) { const [x, y] = vinePoint(a, b, k / 40); k ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
        g.strokeStyle = "#7ed957"; g.lineWidth = 3; g.stroke();
        for (let k = 1; k < 8; k++) { const [x, y] = vinePoint(a, b, k / 8); g.fillStyle = "#4caf3a"; g.beginPath(); g.ellipse(x + 6, y, 7, 4, k % 2 ? 0.6 : -0.6, 0, TAU); g.fill(); }
        const [tx, ty] = sq(a); circle(g, tx, ty - C * 0.05, C * 0.15, "#ff8ad8"); circle(g, tx, ty - C * 0.05, C * 0.06, "#ffd23f");
        const [bx, by] = sq(b); g.strokeStyle = "#2f7a1f"; g.lineWidth = 5; g.beginPath(); g.arc(bx + 6, by, 7, 0, Math.PI * 1.6); g.stroke();
      }
      // tokens (current mover drawn last)
      const order = st.players.map((q, i) => i).sort((a, b) => (anim?.p === a ? 1 : 0) - (anim?.p === b ? 1 : 0));
      for (const p of order) { const [x, y] = tokenPos(p); token(g, p, x, y, 1, !over && !anim && !dice && p === st.turn); }
      fx.draw(g);

      // panel
      fillRR(g, panel.x, panel.y, panel.w, panel.h, 20, wide ? "rgba(255,255,255,.55)" : "rgba(240,252,230,.92)");
      const cur = dice ? dice.p : anim ? anim.p : st.turn;
      const face = dice ? dice.face : st.last || 6;
      const myTurn = !over && !busy() && isHuman(st.turn);
      if (wide) {
        token(g, cur, panel.x + panel.w / 2, 80, 1.6);
        text(g, over ? `${name(winner)} won!` : `${name(cur)}${ai && cur === 0 ? "r turn" : "'s turn"}`, panel.x + panel.w / 2, 128, { size: 22, color: "#24401a" });
        drawDie(g, die.x, die.y, die.s, face, myTurn);
        text(g, msg, panel.x + panel.w / 2, die.y + die.s + 34, { size: 19, color: "#24401a" });
        st.players.forEach((pl, i) => {
          const y = die.y + die.s + 80 + i * 58;
          fillRR(g, panel.x + 14, y, panel.w - 28, 50, 12, i === cur && !over ? "rgba(255,255,255,.85)" : "rgba(255,255,255,.35)");
          token(g, i, panel.x + 44, y + 27, 0.7);
          text(g, name(i), panel.x + 76, y + 25, { size: 18, color: "#24401a", align: "left" });
          text(g, pl.pos ? String(pl.pos) : "Start", panel.x + panel.w - 30, y + 25, { size: 20, color: "#24401a", align: "right" });
        });
      } else {
        // phone / portrait: turn banner above the board, die + players below
        fillRR(g, 20, 14, W - 40, 66, 18, "rgba(255,255,255,.6)");
        token(g, cur, 58, 50, 1.05);
        text(g, over ? `${name(winner)} won!` : `${name(cur)}${ai && cur === 0 ? "r turn" : "'s turn"}`, 96, 47, { size: 24, color: "#24401a", align: "left" });
        drawDie(g, die.x, die.y, die.s, face, myTurn);
        const lx = die.x + die.s + 20, lw = panel.x + panel.w - lx - 14, rh = Math.min(80, (die.s + 10) / N);
        st.players.forEach((pl, i) => {
          const y = panel.y + 10 + i * rh;
          fillRR(g, lx, y, lw, rh - 8, 12, i === cur && !over ? "rgba(255,255,255,.85)" : "rgba(255,255,255,.35)");
          token(g, i, lx + 30, y + (rh - 8) / 2 + 2, 0.7);
          text(g, name(i), lx + 62, y + (rh - 8) / 2, { size: 19, color: "#24401a", align: "left" });
          text(g, pl.pos ? String(pl.pos) : "Start", lx + lw - 14, y + (rh - 8) / 2, { size: 21, color: "#24401a", align: "right" });
        });
        text(g, msg, panel.x + panel.w / 2, die.y + die.s + 40, { size: 24, color: "#24401a" });
      }
      if (myTurn && !calm()) { g.strokeStyle = alpha("#ffffff", 0.5 + 0.4 * Math.sin(pulse * 5)); g.lineWidth = 4; rr(g, die.x - 8, die.y - 8, die.s + 16, die.s + 16, die.s * 0.22).stroke(); }
    }
  },
};
