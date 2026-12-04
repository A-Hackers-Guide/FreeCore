// Tank Tussle — top-down tanks in a fresh block maze every round. Shells ricochet; 3 hits destroys.
// vs Computer (1–3 AI tanks) or 2 players split. First to 3 rounds.
import { particles, shaker, text, rr, shade, alpha, TAU } from "../lib/draw.js";
import { genArena, moveCircle, stepShell, shellHitsTank, findShot, nextStep, pathHits, ricochetPath, TANK_R, SHELL_R } from "../logic/tanks.js";

const CELL = 46, TOP = 46, NEED = 3, HP = 3, SPEED = 2.7, SHELL_V = 6.5, MAX_SHELLS = 3;
const dims = (aspect) => (aspect < 1 ? [11, 15] : aspect < 1.45 ? [15, 13] : [19, 11]);
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

export default {
  size: (aspect) => { const [c, r] = dims(aspect); return [c * CELL, r * CELL + TOP]; },
  realtime: true,
  touch: "dpad+a",
  labels: { a: "Fire" },
  create(ctx) {
    const W = ctx.W, H = ctx.H, versus = !!ctx.modeDef.split, D = ctx.diff;
    const COLS = Math.round(W / CELL), ROWS = Math.round((H - TOP) / CELL);
    const foes = versus ? 1 : Math.max(1, Math.min(3, Number(ctx.opt("foes") ?? 2)));
    const BOUNCES = Number(ctx.opt("bounces") ?? 1) === 2 ? 2 : 1;
    const AI = { think: [0.6, 0.32, 0.16][D], err: [0.16, 0.07, 0.025][D], cool: [1.3, 0.8, 0.5][D], samples: [0, 0, 120][D], turn: [3.2, 4.2, 5.2][D] };
    const N = 1 + foes;
    const cols = ctx.pal.players.slice(0, 4);
    const names = versus ? ["Player 1", "Player 2"] : ["You", ...Array.from({ length: foes }, (_, i) => (foes > 1 ? "CPU " + (i + 1) : "CPU"))];
    const fx = particles(ctx.lowFx ? 90 : 500), smoke = particles(ctx.lowFx ? 0 : 160), shake = shaker();
    const wins = [0, 0]; // side 0 = player 1 / you, side 1 = player 2 / computer
    let arena, tanks, shells, scorch, state, timer, round = 0, msg = "", bg;
    const px = (v) => v * CELL, py = (v) => TOP + v * CELL;

    function renderBg() {
      bg = document.createElement("canvas"); bg.width = W; bg.height = H;
      const b = bg.getContext("2d");
      b.fillStyle = "#1d2414"; b.fillRect(0, 0, W, H);
      const fl = b.createLinearGradient(0, TOP, W, H);
      fl.addColorStop(0, "#9aa868"); fl.addColorStop(1, "#7d8c4f");
      b.fillStyle = fl; b.fillRect(0, TOP, W, H - TOP);
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if ((x + y) % 2) { b.fillStyle = "rgba(0,0,0,.035)"; b.fillRect(px(x), py(y), CELL, CELL); }
      const r2 = ctx.rng;
      for (let i = 0; i < 90; i++) { b.fillStyle = `rgba(${r2() < 0.5 ? "60,70,30" : "200,210,150"},${0.08 + r2() * 0.1})`; b.beginPath(); b.arc(r2() * W, TOP + r2() * (H - TOP), 1 + r2() * 3, 0, TAU); b.fill(); }
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        if (!arena.walls[y * COLS + x]) continue;
        const X = px(x), Y = py(y);
        b.fillStyle = "rgba(0,0,0,.28)"; b.fillRect(X + 5, Y + 6, CELL, CELL);
      }
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        if (!arena.walls[y * COLS + x]) continue;
        const X = px(x), Y = py(y), border = x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1;
        const base = border ? "#4a4f57" : "#8a6a42";
        b.fillStyle = shade(base, -0.3); b.fillRect(X, Y + CELL * 0.72, CELL, CELL * 0.28);
        const tg = b.createLinearGradient(X, Y, X + CELL, Y + CELL);
        tg.addColorStop(0, shade(base, 0.25)); tg.addColorStop(1, base);
        b.fillStyle = tg; b.fillRect(X, Y, CELL, CELL * 0.74);
        b.strokeStyle = shade(base, -0.4); b.lineWidth = 1.5; b.strokeRect(X + 0.75, Y + 0.75, CELL - 1.5, CELL - 1.5);
        if (!border) { b.strokeStyle = shade(base, -0.25); b.beginPath(); b.moveTo(X + 4, Y + 4); b.lineTo(X + CELL - 4, Y + CELL * 0.7); b.moveTo(X + CELL - 4, Y + 4); b.lineTo(X + 4, Y + CELL * 0.7); b.stroke(); }
      }
    }
    function hud() { ctx.hud({ [versus ? "P1" : "You"]: wins[0], "To win": NEED, [versus ? "P2" : "CPU"]: wins[1], Round: round }); }
    function startRound() {
      round++;
      arena = genArena(ctx.rng, COLS, ROWS, 0.17);
      tanks = Array.from({ length: N }, (_, i) => {
        const [x, y] = arena.spawns[i];
        return { i, x, y, ang: Math.atan2(ROWS / 2 - y, COLS / 2 - x), hp: HP, alive: true, side: i === 0 ? 0 : 1, human: i === 0 || versus, cool: 0.6, think: 0.3 + i * 0.1, aim: null, goal: null, tread: 0, flash: 0, moving: false, hits: 0 };
      });
      shells = []; scorch = []; state = "count"; timer = 2; msg = "";
      renderBg(); hud();
    }
    function fire(t) {
      if (!t.alive || t.cool > 0 || shells.filter((s) => s.owner === t.i).length >= MAX_SHELLS) return;
      const dx = Math.cos(t.ang), dy = Math.sin(t.ang);
      shells.push({ x: t.x + dx * (TANK_R + 0.12), y: t.y + dy * (TANK_R + 0.12), vx: dx * SHELL_V, vy: dy * SHELL_V, bounces: 0, owner: t.i, age: 0, trail: [] });
      t.cool = t.human ? 0.32 : AI.cool;
      ctx.sfx("shoot", { pitch: 0.7 + t.i * 0.08 });
      fx.burst(px(t.x + dx * 0.55), py(t.y + dy * 0.55), { n: ctx.lowFx ? 2 : 6, color: ["#ffe08a", "#fff"], speed: 90, angle: t.ang, spread: 0.8, life: 0.25 });
    }
    function drive(t, want, dt, turnRate) {
      const d = angDiff(t.ang, want), step = turnRate * dt;
      t.ang += Math.abs(d) <= step ? d : Math.sign(d) * step;
      const c = Math.cos(angDiff(t.ang, want));
      if (c > 0.5) {
        const sp = SPEED * c * dt;
        [t.x, t.y] = moveCircle(arena, t.x, t.y, Math.cos(t.ang) * sp, Math.sin(t.ang) * sp);
        t.tread += sp * 6; t.moving = true;
      }
    }
    function aiThink(t) {
      const targets = tanks.filter((o) => o.alive && o.side !== t.side);
      if (!targets.length) { t.aim = null; t.goal = null; return; }
      const tgt = targets.reduce((a, b) => (Math.hypot(a.x - t.x, a.y - t.y) < Math.hypot(b.x - t.x, b.y - t.y) ? a : b));
      const shot = findShot(arena, t, tgt, BOUNCES, AI.samples);
      if (shot) {
        // don't shoot through a team-mate (Normal/Hard)
        const pts = ricochetPath(arena, t.x, t.y, shot.angle, BOUNCES, 40);
        const mate = D > 0 && tanks.some((o) => o.alive && o !== t && o.side === t.side && pathHits(pts, o.x, o.y, TANK_R + 0.1) >= 0 && pathHits(pts, o.x, o.y, TANK_R + 0.1) <= pathHits(pts, tgt.x, tgt.y, TANK_R));
        if (!mate) { t.aim = shot.angle + (ctx.rng() - 0.5) * 2 * AI.err; t.goal = null; return; }
      }
      t.aim = null;
      const n = nextStep(arena, Math.floor(t.x), Math.floor(t.y), Math.floor(tgt.x), Math.floor(tgt.y));
      t.goal = n ? [n[0] + 0.5, n[1] + 0.5] : null;
    }
    function damage(t, s) {
      t.hp--; t.flash = 0.3; t.hits++;
      fx.burst(px(s.x), py(s.y), { n: ctx.lowFx ? 5 : 16, color: ["#ffd43b", "#fff", "#ff8a3d"], speed: 160, life: 0.4 });
      ctx.sfx("hit"); if (t.human) ctx.haptic("warn");
      shake.add(4);
      if (t.hp <= 0) {
        t.alive = false;
        scorch.push([t.x, t.y]);
        fx.burst(px(t.x), py(t.y), { n: ctx.lowFx ? 16 : 60, color: [cols[t.i], "#ffb347", "#ff6b3d", "#333"], speed: 260, life: 0.9, size: 5 });
        smoke.burst(px(t.x), py(t.y), { n: 20, color: ["rgba(40,40,40,.6)", "rgba(80,80,80,.5)"], speed: 50, life: 1.4, size: 14, shrink: false });
        shake.add(12); ctx.sfx("explode");
        const shooter = tanks[s.owner];
        if (s.bounces > 0 && shooter && shooter.human && shooter !== t && shooter.side !== t.side) ctx.badge("bank");
      }
    }
    function checkRound() {
      const alive = [0, 1].map((side) => tanks.some((t) => t.alive && t.side === side));
      if (alive[0] && alive[1]) return;
      state = "between"; timer = 2.4;
      if (!alive[0] && !alive[1]) { msg = "Draw — both sides wiped out"; ctx.sfx("thud"); }
      else {
        const w = alive[0] ? 0 : 1; wins[w]++;
        msg = versus ? `Player ${w + 1} takes round ${round}` : w === 0 ? `You win round ${round}!` : `The computer takes round ${round}`;
        ctx.sfx(versus || w === 0 ? "coin" : "error");
        if (!versus && w === 0 && tanks[0].hp === HP) ctx.badge("clean");
      }
      hud();
      const mw = wins[0] >= NEED ? 0 : wins[1] >= NEED ? 1 : null;
      if (mw != null) {
        state = "done";
        msg = versus ? `Player ${mw + 1} wins the match!` : mw === 0 ? "You win the match!" : "The computer wins the match";
        if (!versus && mw === 0) { ctx.badge("win"); if (D === 2 && foes === 3) ctx.badge("hard"); }
        const detail = `${wins[0]} – ${wins[1]} in rounds`;
        ctx.later(() => ctx.end(versus ? { title: `Player ${mw + 1} wins!`, detail } : { won: mw === 0, title: mw === 0 ? "You win!" : "The computer wins", detail }), 1500);
      }
    }

    startRound();
    return {
      debug: () => ({ tanks, shells, arena, state }), // peek for automated tests
      update(dt) {
        fx.update(dt); smoke.update(dt); shake.update(dt);
        if (state === "count") { timer -= dt; if (timer <= 0) { state = "play"; ctx.sfx("select"); } }
        if (state === "between") { timer -= dt; if (timer <= 0) startRound(); }
        const live = state === "play" || state === "between" || state === "done";
        for (const t of tanks) {
          t.flash = Math.max(0, t.flash - dt); t.cool -= dt; t.moving = false;
          if (!t.alive || state !== "play") continue;
          if (t.human) {
            const p = versus ? t.i : 0;
            const dx = (ctx.held("right", p) ? 1 : 0) - (ctx.held("left", p) ? 1 : 0), dy = (ctx.held("down", p) ? 1 : 0) - (ctx.held("up", p) ? 1 : 0);
            if (dx || dy) drive(t, Math.atan2(dy, dx), dt, 6);
          } else {
            t.think -= dt;
            if (t.think <= 0) { t.think = AI.think * (0.8 + ctx.rng() * 0.4); aiThink(t); }
            if (t.aim != null) {
              const d = angDiff(t.ang, t.aim), step = AI.turn * dt;
              t.ang += Math.abs(d) <= step ? d : Math.sign(d) * step;
              if (Math.abs(angDiff(t.ang, t.aim)) < 0.06) fire(t);
            } else if (t.goal) drive(t, Math.atan2(t.goal[1] - t.y, t.goal[0] - t.x), dt, AI.turn);
          }
          if (t.moving && !ctx.lowFx && ctx.rng() < 0.25) smoke.burst(px(t.x - Math.cos(t.ang) * 0.4), py(t.y - Math.sin(t.ang) * 0.4), { n: 1, color: "rgba(120,110,80,.35)", speed: 10, life: 0.6, size: 7, shrink: false });
        }
        // tanks push each other apart
        for (let a = 0; a < tanks.length; a++) for (let b = a + 1; b < tanks.length; b++) {
          const A = tanks[a], B = tanks[b];
          if (!A.alive || !B.alive) continue;
          const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy), min = TANK_R * 2;
          if (d < min && d > 1e-6) { const push = (min - d) / 2, nx = dx / d, ny = dy / d; [A.x, A.y] = moveCircle(arena, A.x, A.y, -nx * push, -ny * push); [B.x, B.y] = moveCircle(arena, B.x, B.y, nx * push, ny * push); }
        }
        if (!live) return;
        for (const sh of shells) {
          if (sh.dead) continue;
          sh.age += dt;
          const r = stepShell(arena, sh, dt, BOUNCES);
          if (r === "bounce") { ctx.sfx("bounce", { pitch: 1.4 }); fx.burst(px(sh.x), py(sh.y), { n: ctx.lowFx ? 1 : 4, color: "#ffe08a", speed: 80, life: 0.2 }); }
          if (r === "dead" || sh.age > 7) { fx.burst(px(sh.x), py(sh.y), { n: ctx.lowFx ? 2 : 6, color: ["#ccc", "#ffe08a"], speed: 60, life: 0.3 }); sh.dead = true; continue; }
          if (!ctx.lowFx) { sh.trail.push([sh.x, sh.y]); if (sh.trail.length > 6) sh.trail.shift(); }
          for (const t of tanks) {
            if (!t.alive || (t.i === sh.owner && sh.age < 0.15 && sh.bounces === 0)) continue;
            if (shellHitsTank(sh, t)) { damage(t, sh); sh.dead = true; break; }
          }
          if (!sh.dead) for (const o of shells) {
            if (o !== sh && !o.dead && Math.hypot(o.x - sh.x, o.y - sh.y) < SHELL_R * 2.4) { fx.burst(px(sh.x), py(sh.y), { n: 6, color: "#fff", speed: 90, life: 0.25 }); ctx.sfx("break"); sh.dead = o.dead = true; break; }
          }
        }
        shells = shells.filter((sh) => !sh.dead);
        if (state === "play") checkRound();
      },
      button(b, p, repeat) {
        if (b !== "a" || repeat || state !== "play") return;
        const t = tanks[versus ? p : 0];
        if (t && t.human) fire(t);
      },
      draw(g) {
        g.drawImage(bg, 0, 0, W, H);
        g.save(); shake.apply(g);
        for (const [x, y] of scorch) { const sg = g.createRadialGradient(px(x), py(y), 2, px(x), py(y), CELL * 0.7); sg.addColorStop(0, "rgba(20,15,10,.55)"); sg.addColorStop(1, "rgba(20,15,10,0)"); g.fillStyle = sg; g.beginPath(); g.arc(px(x), py(y), CELL * 0.7, 0, TAU); g.fill(); }
        smoke.draw(g);
        for (const t of tanks) {
          if (!t.alive) continue;
          const X = px(t.x), Y = py(t.y), s = CELL * TANK_R, c = cols[t.i];
          g.save(); g.translate(X, Y);
          g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.ellipse(4, 5, s * 1.25, s * 1.05, t.ang, 0, TAU); g.fill();
          g.rotate(t.ang);
          // treads
          for (const side of [-1, 1]) {
            g.fillStyle = "#23262b"; rr(g, -s * 1.15, side * s * 0.95 - s * 0.32, s * 2.3, s * 0.64, 4).fill();
            g.strokeStyle = "#4a4f57"; g.lineWidth = 2;
            for (let k = -3; k <= 3; k++) { const off = ((t.tread * 3 + k * s * 0.36) % (s * 2.2) + s * 2.2) % (s * 2.2) - s * 1.1; g.beginPath(); g.moveTo(off, side * s * 0.95 - s * 0.28); g.lineTo(off, side * s * 0.95 + s * 0.28); g.stroke(); }
          }
          const hg = g.createLinearGradient(-s, -s, s, s);
          hg.addColorStop(0, shade(c, 0.3)); hg.addColorStop(1, shade(c, -0.3));
          g.fillStyle = t.flash > 0 ? "#fff" : hg; rr(g, -s * 0.95, -s * 0.72, s * 1.9, s * 1.44, 5).fill();
          g.strokeStyle = shade(c, -0.45); g.lineWidth = 2; rr(g, -s * 0.95, -s * 0.72, s * 1.9, s * 1.44, 5).stroke();
          g.fillStyle = shade(c, -0.35); rr(g, 0, -s * 0.13, s * 1.45, s * 0.26, 3).fill();
          g.fillStyle = "#222"; g.fillRect(s * 1.3, -s * 0.16, s * 0.2, s * 0.32);
          const tg = g.createRadialGradient(-s * 0.15, -s * 0.15, 1, 0, 0, s * 0.55);
          tg.addColorStop(0, shade(c, 0.5)); tg.addColorStop(1, shade(c, -0.2));
          g.fillStyle = tg; g.beginPath(); g.arc(0, 0, s * 0.52, 0, TAU); g.fill();
          if (ctx.pal.shapes) { g.fillStyle = "#fff"; g.beginPath(); if (t.i === 0) g.arc(0, 0, 4, 0, TAU); else if (t.i === 1) g.rect(-4, -4, 8, 8); else if (t.i === 2) { g.moveTo(0, -5); g.lineTo(5, 4); g.lineTo(-5, 4); } else { g.moveTo(0, -5); g.lineTo(5, 0); g.lineTo(0, 5); g.lineTo(-5, 0); } g.fill(); }
          g.restore();
          // hp pips
          for (let k = 0; k < HP; k++) { g.fillStyle = k < t.hp ? "#ff5d6c" : "rgba(0,0,0,.35)"; g.beginPath(); g.arc(X - 10 + k * 10, Y - CELL * 0.55, 3.6, 0, TAU); g.fill(); }
        }
        for (const s of shells) {
          s.trail.forEach(([x, y], i) => { g.globalAlpha = (i / s.trail.length) * 0.5; g.fillStyle = "#ffe08a"; g.beginPath(); g.arc(px(x), py(y), CELL * SHELL_R * (0.4 + 0.6 * i / s.trail.length), 0, TAU); g.fill(); });
          g.globalAlpha = 1;
          if (!ctx.lowFx) { g.shadowBlur = 10; g.shadowColor = "#ffd43b"; }
          g.fillStyle = "#fff6cf"; g.beginPath(); g.arc(px(s.x), py(s.y), CELL * SHELL_R * 1.1, 0, TAU); g.fill();
          g.shadowBlur = 0;
          g.strokeStyle = cols[s.owner]; g.lineWidth = 2; g.stroke();
        }
        fx.draw(g);
        g.restore();
        // top bar
        g.fillStyle = "#151a10"; g.fillRect(0, 0, W, TOP);
        let x = 10;
        tanks.forEach((t) => {
          g.globalAlpha = t.alive ? 1 : 0.35;
          text(g, names[t.i], x, TOP / 2, { size: 16, color: cols[t.i], align: "left" });
          g.font = "700 16px system-ui, sans-serif";
          const w = g.measureText(names[t.i]).width;
          for (let k = 0; k < HP; k++) { g.fillStyle = k < t.hp ? "#ff5d6c" : "rgba(255,255,255,.18)"; g.beginPath(); g.arc(x + w + 12 + k * 13, TOP / 2, 5, 0, TAU); g.fill(); }
          x += w + 12 + HP * 13 + 16;
          g.globalAlpha = 1;
        });
        text(g, `${wins[0]} – ${wins[1]}`, W - 12, TOP / 2, { size: 20, color: "#e9f2c8", align: "right", weight: 900 });
        const big = ctx.bigUI ? 1.2 : 1, cy = TOP + (H - TOP) / 2;
        if (state === "count") {
          g.fillStyle = "rgba(15,20,8,.7)"; rr(g, W / 2 - 170 * big, cy - 44 * big, 340 * big, 88 * big, 18).fill();
          text(g, "Round " + round, W / 2, cy - 12 * big, { size: 30 * big, color: "#fff", weight: 900 });
          text(g, versus ? "P1: WASD + F · P2: arrows + Enter" : "Drive with the arrows · Space fires", W / 2, cy + 22 * big, { size: 15 * big, color: "#dfe8c0" });
        }
        if ((state === "between" || state === "done") && msg) {
          g.fillStyle = "rgba(15,20,8,.78)"; rr(g, W / 2 - 220 * big, cy - 34 * big, 440 * big, 68 * big, 18).fill();
          text(g, msg, W / 2, cy, { size: Math.min(26 * big, 700 / Math.max(10, msg.length)), color: "#fff", weight: 900 });
        }
      },
    };
  },
};
