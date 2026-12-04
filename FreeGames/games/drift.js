// Rock Drift — inertia ship in a wrapping field of tumbling rocks. Vector-glow look.
import { particles, shaker, text, TAU } from "../lib/draw.js";
import { mem } from "../lib/data.js";

let W = 960, H = 540; // portrait screens get a tall field (set in create)
const SIZES = [0, 14, 27, 46];          // radius by size class
const POINTS = [0, 100, 50, 20];
const wrapX = (x) => (x + W) % W, wrapY = (y) => (y + H) % H;

export default {
  size: (aspect) => (aspect < 0.9 ? [600, 900] : [960, 540]),
  realtime: true,
  touch: "dpad+ac",
  labels: { a: "Fire", c: "Warp" },
  create(ctx) {
    W = ctx.W; H = ctx.H;
    const D = ctx.diff;
    const rockSpeed = [45, 65, 90][D];
    const fx = particles(ctx.lowFx ? 120 : 600), shake = shaker();
    const best = () => mem.stats.drift?.best ?? 0;
    const glow = !ctx.lowFx;
    let ship, rocks, shots, eshots, saucer, score, lives, wave, state, timer, nextLife, saucerTimer, fireCd, msg;
    // Star field drawn once.
    const bg = document.createElement("canvas"); bg.width = W; bg.height = H;
    {
      const b = bg.getContext("2d");
      const gr = b.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, W * 0.7);
      gr.addColorStop(0, "#111a2e"); gr.addColorStop(1, "#04060c");
      b.fillStyle = gr; b.fillRect(0, 0, W, H);
      for (let i = 0; i < 160; i++) { b.fillStyle = `rgba(200,215,255,${0.15 + Math.random() * 0.6})`; const s = Math.random() < 0.1 ? 2 : 1; b.fillRect(Math.random() * W, Math.random() * H, s, s); }
    }

    function makeRock(size, x, y) {
      const n = 9 + Math.floor(ctx.rng() * 4), r = SIZES[size];
      const verts = Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; const k = 0.72 + ctx.rng() * 0.38; return [Math.cos(a) * r * k, Math.sin(a) * r * k]; });
      const a = ctx.rng() * TAU, sp = rockSpeed * (1 + (3 - size) * 0.45) * (0.6 + ctx.rng() * 0.7) * (1 + wave * 0.04);
      return { x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rot: 0, vr: (ctx.rng() - 0.5) * 2, size, r, verts };
    }
    function newShip() { return { x: W / 2, y: H / 2, vx: 0, vy: 0, a: -Math.PI / 2, inv: 2.2, thrust: false, alive: true }; }
    function startWave() {
      wave++;
      const n = Math.min(11, 2 + wave + D);
      for (let i = 0; i < n; i++) {
        let x, y;
        do { x = ctx.rng() * W; y = ctx.rng() * H; } while (Math.hypot(x - ship.x, y - ship.y) < 190);
        rocks.push(makeRock(3, x, y));
      }
      msg = "Wave " + wave; timer = 1.6;
      saucerTimer = 14 + ctx.rng() * 10;
      ctx.sfx("power");
    }
    function hud() { ctx.hud({ Score: score, Best: Math.max(best(), score), Lives: "▲".repeat(Math.max(0, lives)) || "0", Wave: wave }); }
    function reset() {
      score = 0; lives = 3; wave = 0; nextLife = 10000; rocks = []; shots = []; eshots = []; saucer = null; fireCd = 0; msg = ""; timer = 0;
      ship = newShip(); state = "play";
      startWave(); hud();
    }
    function addScore(n) {
      score += n;
      if (score >= nextLife) { lives++; nextLife += 10000; ctx.sfx("coin"); ctx.toast("Extra ship!"); }
      hud();
    }
    function splitRock(i, bx, by) {
      const r = rocks[i];
      rocks.splice(i, 1);
      addScore(POINTS[r.size]);
      fx.burst(r.x, r.y, { n: ctx.lowFx ? 6 : 8 + r.size * 6, color: ["#c8d3e6", "#8fb3ff", "#fff"], speed: 60 + r.size * 40, life: 0.7, size: 2.5 });
      ctx.sfx(r.size === 3 ? "explode" : "break", { pitch: 1.4 - r.size * 0.15 });
      shake.add(r.size * 2);
      if (r.size > 1) for (let k = 0; k < 2; k++) { const n = makeRock(r.size - 1, r.x, r.y); rocks.push(n); }
    }
    function killShip() {
      if (ship.inv > 0 || !ship.alive) return;
      ship.alive = false; lives--;
      fx.burst(ship.x, ship.y, { n: ctx.lowFx ? 14 : 50, color: ["#fff", "#ffd27a", "#ff7a4a"], speed: 220, life: 1.1, size: 3 });
      ctx.sfx("explode", { pitch: 0.7 }); ctx.haptic("error"); shake.add(14);
      hud();
      if (lives <= 0) { state = "over"; ctx.later(() => ctx.end({ score, detail: `Reached wave ${wave}` }), 1500); }
      else ctx.later(() => { ship = newShip(); ship.inv = 2.5; }, 1300);
    }
    function fire() {
      if (!ship.alive || fireCd > 0 || shots.length >= 6) return;
      fireCd = 0.17;
      const c = Math.cos(ship.a), s = Math.sin(ship.a);
      shots.push({ x: ship.x + c * 14, y: ship.y + s * 14, vx: ship.vx + c * 620, vy: ship.vy + s * 620, life: 0.95 });
      ctx.sfx("shoot");
    }
    function hyper() {
      if (!ship.alive || state !== "play") return;
      fx.burst(ship.x, ship.y, { n: 16, color: "#8fb3ff", speed: 120, life: 0.4 });
      ship.x = ctx.rng() * W; ship.y = ctx.rng() * H; ship.vx = ship.vy = 0;
      ctx.sfx("whoosh");
      // risky: 1 in 8 chance the jump fails
      if (ctx.rng() < 0.125) { ship.inv = 0; killShip(); }
    }
    function spawnSaucer() {
      const small = wave >= 4 && ctx.rng() < 0.5;
      const left = ctx.rng() < 0.5;
      saucer = { x: left ? -30 : W + 30, y: 60 + ctx.rng() * (H - 120), vx: (left ? 1 : -1) * (small ? 150 : 110), vy: 0, small, r: small ? 12 : 20, cd: 1.2, wob: 0 };
    }

    reset();
    return {
      update(dt) {
        fx.update(dt); shake.update(dt);
        if (timer > 0) { timer -= dt; if (timer <= 0) msg = ""; }
        fireCd -= dt;
        // ship
        if (ship.alive) {
          const turn = 4.3;
          if (ctx.held("left")) ship.a -= turn * dt;
          if (ctx.held("right")) ship.a += turn * dt;
          ship.thrust = ctx.held("up");
          if (ship.thrust) {
            ship.vx += Math.cos(ship.a) * 330 * dt; ship.vy += Math.sin(ship.a) * 330 * dt;
            if (!ctx.lowFx && Math.random() < 0.7) fx.burst(ship.x - Math.cos(ship.a) * 12, ship.y - Math.sin(ship.a) * 12, { n: 1, color: ["#ffb347", "#ff7a4a"], speed: 90, angle: ship.a + Math.PI, spread: 0.6, life: 0.3, size: 3 });
          }
          const sp = Math.hypot(ship.vx, ship.vy), max = 420;
          if (sp > max) { ship.vx *= max / sp; ship.vy *= max / sp; }
          const drag = Math.pow(0.55, dt); ship.vx *= drag; ship.vy *= drag;
          ship.x = wrapX(ship.x + ship.vx * dt); ship.y = wrapY(ship.y + ship.vy * dt);
          if (ship.inv > 0) ship.inv -= dt;
          if (ctx.held("a")) fire();
        }
        // rocks
        for (const r of rocks) { r.x = wrapX(r.x + r.vx * dt); r.y = wrapY(r.y + r.vy * dt); r.rot += r.vr * dt; }
        // shots
        for (const list of [shots, eshots]) for (let i = list.length - 1; i >= 0; i--) {
          const s = list[i]; s.x = wrapX(s.x + s.vx * dt); s.y = wrapY(s.y + s.vy * dt); s.life -= dt;
          if (s.life <= 0) list.splice(i, 1);
        }
        const near = (a, b, d) => { let dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y); dx = Math.min(dx, W - dx); dy = Math.min(dy, H - dy); return dx * dx + dy * dy < d * d; };
        for (let i = shots.length - 1; i >= 0; i--) {
          const s = shots[i];
          let hit = false;
          for (let j = rocks.length - 1; j >= 0; j--) if (near(s, rocks[j], rocks[j].r)) { splitRock(j); hit = true; break; }
          if (!hit && saucer && near(s, saucer, saucer.r + 2)) {
            addScore(saucer.small ? 1000 : 200);
            fx.burst(saucer.x, saucer.y, { n: ctx.lowFx ? 10 : 36, color: ["#7cffb0", "#fff", "#ff7ab6"], speed: 200, life: 0.9 });
            ctx.sfx("explode", { pitch: 1.3 }); shake.add(8); saucer = null; hit = true;
          }
          if (hit) shots.splice(i, 1);
        }
        if (ship.alive && ship.inv <= 0) {
          for (const r of rocks) if (near(ship, r, r.r * 0.85 + 9)) { killShip(); break; }
          for (const s of eshots) if (near(ship, s, 10)) { killShip(); break; }
          if (saucer && near(ship, saucer, saucer.r + 9)) killShip();
        }
        // enemy shots hit rocks too
        for (let i = eshots.length - 1; i >= 0; i--) for (let j = rocks.length - 1; j >= 0; j--) if (near(eshots[i], rocks[j], rocks[j].r)) { const r = rocks[j]; rocks.splice(j, 1); if (r.size > 1) rocks.push(makeRock(r.size - 1, r.x, r.y), makeRock(r.size - 1, r.x, r.y)); eshots.splice(i, 1); break; }
        // saucer
        if (wave >= 2 && !saucer && state === "play") { saucerTimer -= dt; if (saucerTimer <= 0) { spawnSaucer(); saucerTimer = 16 + ctx.rng() * 12; } }
        if (saucer) {
          saucer.wob += dt; saucer.x += saucer.vx * dt; saucer.y = wrapY(saucer.y + Math.sin(saucer.wob * 2) * 60 * dt);
          saucer.cd -= dt;
          if (saucer.cd <= 0 && ship.alive) {
            saucer.cd = saucer.small ? 0.9 : 1.4;
            let a = saucer.small ? Math.atan2(ship.y - saucer.y, ship.x - saucer.x) + (ctx.rng() - 0.5) * (0.5 - D * 0.15) : ctx.rng() * TAU;
            eshots.push({ x: saucer.x, y: saucer.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300, life: 1.6 });
            ctx.sfx("laser", { pitch: 0.7 });
          }
          if (saucer.x < -50 || saucer.x > W + 50) saucer = null;
        }
        if (!rocks.length && state === "play" && timer <= 0 && !saucer) { addScore(wave * 100); startWave(); }
      },
      button(b, p, repeat) {
        if (repeat) return;
        if (b === "a") fire();
        else if (b === "c" || b === "b") hyper();
      },
      draw(g) {
        g.drawImage(bg, 0, 0);
        g.save();
        shake.apply(g);
        g.lineJoin = "round"; g.lineCap = "round";
        if (glow) { g.shadowBlur = 10; }
        const t = performance.now() / 1000;
        // draw an object at all wrapped positions near edges
        const each = (x, y, r, fn) => {
          for (const ox of [0, -W, W]) for (const oy of [0, -H, H]) {
            const px = x + ox, py = y + oy;
            if (px + r < 0 || px - r > W || py + r < 0 || py - r > H) continue;
            fn(px, py);
          }
        };
        g.strokeStyle = "#c8d3e6"; g.shadowColor = "#7fa6ff"; g.lineWidth = 2;
        for (const r of rocks) each(r.x, r.y, r.r, (x, y) => {
          g.beginPath();
          const c = Math.cos(r.rot), s = Math.sin(r.rot);
          r.verts.forEach(([vx, vy], i) => { const px = x + vx * c - vy * s, py = y + vx * s + vy * c; i ? g.lineTo(px, py) : g.moveTo(px, py); });
          g.closePath(); g.stroke();
        });
        if (saucer) each(saucer.x, saucer.y, 30, (x, y) => {
          const r = saucer.r;
          g.strokeStyle = "#7cffb0"; g.shadowColor = "#3dff8a";
          g.beginPath(); g.ellipse(x, y, r * 1.4, r * 0.45, 0, 0, TAU); g.stroke();
          g.beginPath(); g.ellipse(x, y - r * 0.35, r * 0.6, r * 0.45, 0, Math.PI, TAU); g.stroke();
        });
        g.fillStyle = "#fff"; g.shadowColor = "#fff";
        for (const s of shots) { g.beginPath(); g.arc(s.x, s.y, 2.4, 0, TAU); g.fill(); }
        g.fillStyle = "#ff7ab6"; g.shadowColor = "#ff3d8a";
        for (const s of eshots) { g.beginPath(); g.arc(s.x, s.y, 3, 0, TAU); g.fill(); }
        if (ship.alive && !(ship.inv > 0 && Math.sin(t * 25) < 0)) each(ship.x, ship.y, 16, (x, y) => drawShip(g, x, y, ship.a, ship.thrust, t));
        g.shadowBlur = 0;
        fx.draw(g);
        g.restore();
        if (msg) text(g, msg, W / 2, H / 2 - 60, { size: 40, color: "#dfe8ff", shadow: "rgba(0,0,0,.6)" });
      },
    };
    function drawShip(g, x, y, a, thrust, t) {
      g.save(); g.translate(x, y); g.rotate(a);
      g.strokeStyle = "#ffffff"; g.shadowColor = "#9cc4ff"; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(16, 0); g.lineTo(-11, -10); g.lineTo(-6, 0); g.lineTo(-11, 10); g.closePath(); g.stroke();
      if (thrust && Math.sin(t * 40) > -0.3) { g.strokeStyle = "#ffb347"; g.shadowColor = "#ff7a2f"; g.beginPath(); g.moveTo(-8, -5); g.lineTo(-19 - Math.random() * 6, 0); g.lineTo(-8, 5); g.stroke(); }
      g.restore();
    }
  },
};
