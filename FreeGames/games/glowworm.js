// Glowworm — snake-style. Solo (walls wrap on Easy) or 2-player versus (first to 3 rounds).
import { particles, shaker, text, circle, TAU, alpha, shade } from "../lib/draw.js";
import { mem } from "../lib/data.js";

const CELL = 24;
const DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPP = { up: "down", down: "up", left: "right", right: "left" };
const WORM_COLORS = [["#6cf2a8", "#2bb673"], ["#ff9ad5", "#d1459a"]];

export default {
  size: (aspect, ctx) => (ctx.modeDef.split ? [CELL * 28, CELL * 20] : [CELL * 20, CELL * 20]),
  realtime: true,
  touch: "dpad+a",
  labels: { a: "Boost" },
  swipe: true,
  create(ctx) {
    const versus = !!ctx.modeDef.split;
    // Worm colours follow the colour-blind palette; with shapes on, P2 gets a ring marker on its head.
    const WC = ctx.pal.id === "standard" ? WORM_COLORS : [0, 1].map((i) => [ctx.pal.players[i], shade(ctx.pal.players[i], -0.3)]);
    const COLS = ctx.W / CELL, ROWS = ctx.H / CELL;
    const wrap = !versus && ctx.diff === 0;
    const baseRate = [6.5, 8.5, 11.5][ctx.diff];
    const fx = particles(ctx.lowFx ? 80 : 400), shake = shaker();
    const rng = ctx.rng;
    const best = () => mem.stats.glowworm?.best ?? 0;
    let worms, food, gold, rocks, score, state, timer, msg, round, wins, eaten, flash;

    // Night garden background, drawn once.
    const bg = document.createElement("canvas");
    bg.width = ctx.W; bg.height = ctx.H;
    {
      const b = bg.getContext("2d");
      const grd = b.createRadialGradient(ctx.W / 2, ctx.H * 0.4, 40, ctx.W / 2, ctx.H / 2, ctx.W * 0.8);
      grd.addColorStop(0, "#12301f"); grd.addColorStop(1, "#050d09");
      b.fillStyle = grd; b.fillRect(0, 0, ctx.W, ctx.H);
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if ((x + y) % 2) { b.fillStyle = "rgba(255,255,255,.018)"; b.fillRect(x * CELL, y * CELL, CELL, CELL); }
      const r2 = Math.random;
      for (let i = 0; i < 70; i++) { b.strokeStyle = `rgba(90,180,120,${0.05 + r2() * 0.08})`; b.lineWidth = 1.5; const x = r2() * ctx.W, y = r2() * ctx.H; b.beginPath(); b.moveTo(x, y); b.quadraticCurveTo(x + 3, y - 6, x + (r2() - 0.5) * 8, y - 10 - r2() * 6); b.stroke(); }
      if (!wrap) { b.strokeStyle = "rgba(108,242,168,.35)"; b.lineWidth = 3; b.strokeRect(1.5, 1.5, ctx.W - 3, ctx.H - 3); }
    }

    function makeWorm(i) {
      const y = versus ? (i ? Math.floor(ROWS * 0.7) : Math.floor(ROWS * 0.3)) : Math.floor(ROWS / 2);
      const x = versus ? (i ? COLS - 6 : 5) : 5;
      const dir = versus && i ? "left" : "right";
      const d = DIRV[dir];
      const body = [0, 1, 2, 3].map((k) => [x - d[0] * k, y - d[1] * k]);
      return { body, prev: body.map((c) => c.slice()), dir, queue: [], grow: 0, alive: true, acc: 0, colors: WC[i], boost: false };
    }
    function occupied(x, y) {
      return worms.some((w) => w.body.some((c) => c[0] === x && c[1] === y)) || rocks.some((r) => r[0] === x && r[1] === y) || (food && food.x === x && food.y === y) || (gold && gold.x === x && gold.y === y);
    }
    function spot() {
      for (let i = 0; i < 500; i++) { const x = 1 + rng.int(COLS - 2), y = 1 + rng.int(ROWS - 2); if (!occupied(x, y)) return { x, y }; }
      return { x: 1, y: 1 };
    }
    function startRound() {
      worms = versus ? [makeWorm(0), makeWorm(1)] : [makeWorm(0)];
      rocks = [];
      if (ctx.diff === 2 && !versus) for (let i = 0; i < 6; i++) { const s = spot(); if (Math.abs(s.y - ROWS / 2) > 1) rocks.push([s.x, s.y]); }
      food = null; gold = null; food = spot();
      state = versus ? "count" : "ready"; timer = versus ? 3 : 0;
      msg = versus ? "" : "Press an arrow to start";
      fx.clear();
      hud();
    }
    function reset() { score = 0; eaten = 0; round = 1; wins = [0, 0]; flash = 0; startRound(); }
    function hud() {
      if (versus) ctx.hud({ "Player 1": wins[0], Round: round, "Player 2": wins[1] });
      else ctx.hud({ Score: score, Best: Math.max(best(), score), Length: worms[0].body.length });
    }

    function step(w) {
      w.prev = w.body.map((c) => c.slice());
      if (w.queue.length) w.dir = w.queue.shift();
      const d = DIRV[w.dir];
      let [x, y] = w.body[0];
      x += d[0]; y += d[1];
      if (wrap) { x = (x + COLS) % COLS; y = (y + ROWS) % ROWS; }
      w.next = [x, y];
    }
    function collide(w) {
      const [x, y] = w.next;
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return true;
      if (rocks.some((r) => r[0] === x && r[1] === y)) return true;
      for (const o of worms) {
        const len = o.body.length - (o.grow > 0 ? 0 : 1); // tails move away this step
        for (let i = 0; i < len; i++) if (o.body[i][0] === x && o.body[i][1] === y) return true;
        if (o !== w && o.alive && o.next && o.next[0] === x && o.next[1] === y) return true; // head-on
      }
      return false;
    }
    function advance(w) {
      w.body.unshift(w.next);
      if (w.grow > 0) { w.grow--; w.prev.push(w.prev[w.prev.length - 1].slice()); } else w.body.pop();
      const [x, y] = w.next;
      const px = x * CELL + CELL / 2, py = y * CELL + CELL / 2;
      if (food && food.x === x && food.y === y) {
        w.grow += 2; eaten++;
        if (!versus) score += 10 + Math.floor(w.body.length / 5);
        fx.burst(px, py, { n: ctx.lowFx ? 6 : 16, color: ["#fff47a", "#b8ffd9"], speed: 140, life: 0.5 });
        ctx.sfx("coin", { pitch: 1 + Math.min(0.5, w.body.length / 80) }); ctx.haptic("tap");
        food = spot();
        if (!gold && rng.chance(versus ? 0.15 : 0.22)) gold = { ...spot(), t: 6 };
      }
      if (gold && gold.x === x && gold.y === y) {
        w.grow += 4;
        if (!versus) score += 50;
        fx.burst(px, py, { n: ctx.lowFx ? 10 : 30, color: ["#ffd23f", "#fff"], speed: 200, life: 0.7 });
        ctx.sfx("power"); flash = 0.25;
        gold = null;
      }
      if (!versus && w.body.length >= 40) ctx.badge("long");
    }
    function die(w) {
      w.alive = false;
      shake.add(10);
      ctx.sfx("explode"); ctx.haptic("error");
      for (const c of w.body) fx.burst(c[0] * CELL + CELL / 2, c[1] * CELL + CELL / 2, { n: ctx.lowFx ? 1 : 3, color: w.colors, speed: 90, life: 0.8 });
    }
    function endRound() {
      const alive = worms.map((w) => w.alive);
      if (!versus) {
        state = "dead";
        ctx.later(() => ctx.end({ score, detail: `Length ${worms[0].body.length} · ${eaten} fireflies` }), 900);
        return;
      }
      let text = "Draw!";
      if (alive[0] && !alive[1]) { wins[0]++; text = "Player 1 takes the round"; }
      else if (alive[1] && !alive[0]) { wins[1]++; text = "Player 2 takes the round"; }
      hud();
      state = "between"; msg = text;
      if (wins[0] >= 3 || wins[1] >= 3) {
        const p = wins[0] >= 3 ? 1 : 2;
        ctx.later(() => ctx.end({ title: `Player ${p} wins!`, detail: `${wins[0]} – ${wins[1]}` }), 1200);
      } else ctx.later(() => { round++; startRound(); }, 1600);
    }

    reset();
    return {
      update(dt) {
        fx.update(dt); shake.update(dt);
        flash = Math.max(0, flash - dt);
        if (gold) { gold.t -= dt; if (gold.t <= 0) gold = null; }
        if (state === "count") { timer -= dt; if (timer <= 0) { state = "play"; ctx.sfx("select"); } return; }
        if (state !== "play") return;
        let stepped = false;
        worms.forEach((w, i) => {
          if (!w.alive) return;
          w.boost = ctx.held("a", i);
          const rate = baseRate * (1 + Math.min(0.5, w.body.length / 120)) * (w.boost ? 1.55 : 1);
          w.acc += dt * rate;
          w.t = Math.min(1, w.acc);
        });
        // Step worms whose timer elapsed. In versus resolve simultaneously.
        const due = worms.filter((w) => w.alive && w.acc >= 1);
        if (!due.length) return;
        due.forEach((w) => { w.acc -= 1; step(w); });
        const dead = due.filter((w) => collide(w));
        due.forEach((w) => { if (!dead.includes(w)) advance(w); });
        dead.forEach(die);
        if (dead.length) { worms.forEach((w) => { w.next = null; }); if (!versus || worms.filter((w) => w.alive).length <= 1) endRound(); }
        else worms.forEach((w) => { w.next = null; });
        stepped = true;
        if (stepped) hud();
      },
      button(b, p, repeat) {
        if (repeat || !DIRV[b] && b !== "a") return;
        if (state === "ready" && DIRV[b]) { state = "play"; msg = ""; }
        const w = worms[p];
        if (!w || !w.alive || !DIRV[b]) return;
        const last = w.queue.length ? w.queue[w.queue.length - 1] : w.dir;
        if (b === last || b === OPP[last] || w.queue.length >= 2) return;
        w.queue.push(b);
        ctx.sfx("move", { pitch: 1 + p * 0.3 });
      },
      draw(g) {
        g.save();
        shake.apply(g);
        g.drawImage(bg, 0, 0);
        const t = performance.now() / 1000;
        for (const r of rocks) {
          g.fillStyle = "#3d4a44"; g.beginPath(); g.ellipse(r[0] * CELL + CELL / 2, r[1] * CELL + CELL / 2 + 2, CELL * 0.45, CELL * 0.38, 0, 0, TAU); g.fill();
          g.fillStyle = "#56645d"; g.beginPath(); g.ellipse(r[0] * CELL + CELL / 2 - 2, r[1] * CELL + CELL / 2 - 1, CELL * 0.3, CELL * 0.22, 0, 0, TAU); g.fill();
        }
        const glow = (x, y, r, c, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, alpha(c, a)); gr.addColorStop(1, alpha(c, 0)); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); };
        if (food) {
          const x = food.x * CELL + CELL / 2, y = food.y * CELL + CELL / 2 + Math.sin(t * 3) * 2;
          if (!ctx.lowFx) glow(x, y, CELL * 1.4, "#fff47a", 0.35 + Math.sin(t * 5) * 0.1);
          circle(g, x, y, 4.5, "#fff9b0");
          g.fillStyle = "rgba(220,240,255,.5)"; g.beginPath(); g.ellipse(x - 4, y - 4, 4, 2, -0.6, 0, TAU); g.ellipse(x + 4, y - 4, 4, 2, 0.6, 0, TAU); g.fill();
        }
        if (gold) {
          const x = gold.x * CELL + CELL / 2, y = gold.y * CELL + CELL / 2;
          const blink = gold.t < 2 && Math.sin(t * 20) < 0;
          if (!blink) { glow(x, y, CELL * 1.8, "#ffd23f", 0.5); circle(g, x, y, 6, "#ffe066"); circle(g, x, y, 3, "#fff"); }
        }
        // Worms (interpolated between grid steps for smooth motion).
        for (const w of worms) {
          const k = state === "play" && w.alive ? Math.min(1, w.acc) : 1;
          const pts = w.body.map((c, i) => {
            const p = w.prev[i] || c;
            const jump = Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1]) > 1;
            const kk = jump ? 1 : k;
            return [(p[0] + (c[0] - p[0]) * kk) * CELL + CELL / 2, (p[1] + (c[1] - p[1]) * kk) * CELL + CELL / 2];
          });
          const [c1, c2] = w.colors;
          g.globalAlpha = w.alive ? 1 : 0.35;
          for (let i = pts.length - 1; i >= 0; i--) {
            const [x, y] = pts[i];
            const r = CELL * (0.42 - 0.12 * (i / pts.length));
            if (!ctx.lowFx && i % 3 === 0 && w.alive) glow(x, y, r * 2.6, c1, 0.12);
            circle(g, x, y, r, i % 2 ? c2 : c1);
          }
          const [hx, hy] = pts[0];
          const d = DIRV[w.dir];
          if (!ctx.lowFx && w.alive) glow(hx, hy, CELL * 1.6, c1, 0.3 + (w.boost ? 0.2 : 0));
          circle(g, hx, hy, CELL * 0.48, c1);
          if (versus && ctx.pal.shapes && w === worms[1]) { g.strokeStyle = "#fff"; g.lineWidth = 2.5; g.beginPath(); g.arc(hx, hy, CELL * 0.62, 0, TAU); g.stroke(); }
          const ex = -d[1], ey = d[0];
          for (const s of [-1, 1]) {
            circle(g, hx + d[0] * 5 + ex * 5 * s, hy + d[1] * 5 + ey * 5 * s, 3.6, "#fff");
            circle(g, hx + d[0] * 6.5 + ex * 5 * s, hy + d[1] * 6.5 + ey * 5 * s, 1.8, "#08150e");
          }
          g.globalAlpha = 1;
        }
        fx.draw(g);
        g.restore();
        if (flash > 0) { g.fillStyle = `rgba(255,230,120,${flash})`; g.fillRect(0, 0, ctx.W, ctx.H); }
        if (state === "count") text(g, String(Math.ceil(timer)), ctx.W / 2, ctx.H / 2, { size: 96, color: "#fff", shadow: "rgba(0,0,0,.5)" });
        if (msg && state !== "play") {
          g.fillStyle = "rgba(0,0,0,.45)"; g.fillRect(0, ctx.H / 2 - 34, ctx.W, 68);
          text(g, msg, ctx.W / 2, ctx.H / 2, { size: 26, color: "#e9fff1" });
        }
        if (versus && state === "count") {
          text(g, "P1: W A S D", ctx.W * 0.25, ctx.H - 26, { size: 15, color: WC[0][0] });
          text(g, "P2: arrows", ctx.W * 0.75, ctx.H - 26, { size: 15, color: WC[1][0] });
        }
      },
    };
  },
};
