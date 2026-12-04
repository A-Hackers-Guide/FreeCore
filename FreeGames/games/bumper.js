// Bumper Garden — pinball-lite. Capsule (circle-vs-segment) physics with substeps,
// moving flippers that impart surface velocity, bumpers, slingshots, flower targets.
import { particles, text, circle, TAU, shaker } from "../lib/draw.js";
import { mem } from "../lib/data.js";

const W = 400, H = 720, BR = 9, GRAV = 980, MAXV = 1650;
const LANE_X = 348, REST_Y = 672;
const FL = 64;                                   // flipper length
const PIV = [[112, 608], [256, 608]];
const REST = 0.5, UP = -0.48;

function seg(ax, ay, bx, by, o = {}) { return { ax, ay, bx, by, r: o.r ?? 4, e: o.e ?? 0.45, kick: o.kick || 0, sling: !!o.sling }; }
function buildWalls() {
  const s = [];
  s.push(seg(20, 740, 20, 200), seg(380, 740, 380, 200), seg(LANE_X, 712, LANE_X, 250, { r: 3 }));
  const cx = 200, cy = 200, R = 180, n = 20;
  for (let i = 0; i < n; i++) {
    const a0 = Math.PI + (i / n) * Math.PI, a1 = Math.PI + ((i + 1) / n) * Math.PI;
    s.push(seg(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R, cx + Math.cos(a1) * R, cy + Math.sin(a1) * R));
  }
  // inlane guides
  s.push(seg(20, 520, 108, 604), seg(LANE_X, 520, 260, 604));
  // slingshots (front face kicks)
  s.push(seg(58, 420, 94, 505, { kick: 360, sling: true }), seg(94, 505, 58, 500), seg(58, 500, 58, 420));
  s.push(seg(310, 420, 274, 505, { kick: 360, sling: true }), seg(274, 505, 310, 500), seg(310, 500, 310, 420));
  // little upper-left deflector post
  s.push(seg(52, 300, 70, 330, { r: 5 }));
  return s;
}

export default {
  size: [W, H],
  realtime: true,
  touch: "none",
  touchHelp: "Touch: hold the left or right half of the table for that flipper. Touch and release while the ball sits on the plunger to launch.",
  create(ctx) {
    const D = ctx.diff;
    const gravity = GRAV * [0.85, 1, 1.15][D];
    const walls = buildWalls();
    const bumpers = [[130, 270], [238, 270], [184, 350]].map(([x, y]) => ({ x, y, r: 22, flash: 0 }));
    const flowers = [104, 144, 184, 224, 264].map((x, i) => ({ x, y: [178, 158, 150, 158, 178][i], r: 11, lit: false, flash: 0 }));
    const flips = PIV.map(([x, y], i) => ({ x, y, side: i, th: REST, w: 0, pressed: false }));
    const fx = particles(ctx.lowFx ? 80 : 400), shake = shaker();
    const best = () => mem.stats.bumper?.best ?? 0;
    let ball, balls = 3, score = 0, mult = 1, pull = 0, pulling = false, state = "lane", msg = "", msgT = 0, keyL = false, keyR = false, resetT = 0;
    const touches = new Map();

    const hud = () => ctx.hud({ Score: score.toLocaleString(), Ball: `${Math.min(3, 4 - balls)}/3`, Mult: "×" + mult, Best: Math.max(best(), score).toLocaleString() });
    const say = (m, t = 1.6) => { msg = m; msgT = t; };
    const add = (n) => { score += n * mult; hud(); };
    function newBall() { ball = { x: 364, y: REST_Y, vx: 0, vy: 0 }; state = "lane"; pull = 0; }
    const inLane = () => ball.x > LANE_X && ball.y > 560;

    function flipperSeg(f) {
      const dx = Math.cos(f.th) * FL, dy = Math.sin(f.th) * FL;
      return f.side === 0 ? [f.x, f.y, f.x + dx, f.y + dy] : [f.x, f.y, f.x - dx, f.y + dy];
    }
    // circle vs capsule; surface velocity (sx, sy) at contact for moving flippers
    function collideSeg(ax, ay, bx, by, r, e, surf, kick, onHit) {
      const abx = bx - ax, aby = by - ay, L2 = abx * abx + aby * aby;
      let u = L2 ? ((ball.x - ax) * abx + (ball.y - ay) * aby) / L2 : 0;
      u = Math.max(0, Math.min(1, u));
      const rr = typeof r === "function" ? r(u) : r;
      const cx = ax + abx * u, cy = ay + aby * u;
      let nx = ball.x - cx, ny = ball.y - cy;
      const d = Math.hypot(nx, ny), min = BR + rr;
      if (d >= min || d === 0) return false;
      nx /= d; ny /= d;
      ball.x = cx + nx * min; ball.y = cy + ny * min;
      const [sx, sy] = surf ? surf(cx, cy) : [0, 0];
      let rvx = ball.vx - sx, rvy = ball.vy - sy;
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        rvx -= (1 + e) * vn * nx; rvy -= (1 + e) * vn * ny;
        ball.vx = rvx + sx; ball.vy = rvy + sy;
        if (kick && -vn > 60) { ball.vx += nx * kick; ball.vy += ny * kick; }
        onHit && onHit(-vn, cx, cy);
      }
      return true;
    }
    function step(h) {
      // flippers
      for (const f of flips) {
        const pressed = f.side === 0 ? (ctx.held("left") || ctx.held("c") || keyL || [...touches.values()].includes("L")) : (ctx.held("right") || ctx.held("b") || keyR || [...touches.values()].includes("R"));
        if (pressed && !f.pressed) ctx.sfx("click", { pitch: 0.6 });
        f.pressed = pressed;
        const target = pressed ? UP : REST;
        const speed = pressed ? 24 : 15;
        const prev = f.th;
        if (f.th > target) f.th = Math.max(target, f.th - speed * h); else f.th = Math.min(target, f.th + speed * h);
        f.w = (f.th - prev) / h; // d(theta)/dt in the left-flipper frame
      }
      if (state === "lane") {
        ball.x = 364; ball.y = REST_Y + pull * 26; ball.vx = 0; ball.vy = 0;
        return;
      }
      ball.vy += gravity * h;
      const sp = Math.hypot(ball.vx, ball.vy);
      if (sp > MAXV) { ball.vx *= MAXV / sp; ball.vy *= MAXV / sp; }
      ball.x += ball.vx * h; ball.y += ball.vy * h;
      for (const s of walls) collideSeg(s.ax, s.ay, s.bx, s.by, s.r, s.e, null, s.kick, s.sling ? (v, cx, cy) => { add(10); ctx.sfx("bounce", { pitch: 1.3 }); fx.burst(cx, cy, { n: 6, color: "#ffd23f", speed: 120, life: 0.3 }); } : (v) => { if (v > 380) ctx.sfx("tick", { pitch: 0.6 }); });
      for (const f of flips) {
        const [ax, ay, bx, by] = flipperSeg(f);
        const wWorld = f.side === 0 ? f.w : -f.w;
        collideSeg(ax, ay, bx, by, (u) => 8 - 3.5 * u, 0.25, (cx, cy) => [-wWorld * (cy - f.y), wWorld * (cx - f.x)], 0,
          (v) => { if (v > 300) ctx.sfx("thud", { pitch: 1.6 }); });
      }
      for (const b of bumpers) {
        let nx = ball.x - b.x, ny = ball.y - b.y; const d = Math.hypot(nx, ny), min = BR + b.r;
        if (d < min && d > 0) {
          nx /= d; ny /= d; ball.x = b.x + nx * min; ball.y = b.y + ny * min;
          const vn = ball.vx * nx + ball.vy * ny;
          ball.vx -= 2 * vn * nx; ball.vy -= 2 * vn * ny;
          const out = ball.vx * nx + ball.vy * ny;
          if (out < 560) { ball.vx += nx * (560 - out); ball.vy += ny * (560 - out); }
          b.flash = 0.25; add(100); shake.add(3);
          ctx.sfx("bounce", { pitch: 0.9 + Math.random() * 0.3 }); ctx.haptic("tap");
          fx.burst(b.x + nx * b.r, b.y + ny * b.r, { n: ctx.lowFx ? 4 : 12, color: ["#7cf", "#fff"], speed: 180, life: 0.4 });
        }
      }
      for (const fl of flowers) {
        let nx = ball.x - fl.x, ny = ball.y - fl.y; const d = Math.hypot(nx, ny), min = BR + fl.r;
        if (d < min && d > 0) {
          nx /= d; ny /= d; ball.x = fl.x + nx * min; ball.y = fl.y + ny * min;
          const vn = ball.vx * nx + ball.vy * ny;
          if (vn < 0) { ball.vx -= 1.7 * vn * nx; ball.vy -= 1.7 * vn * ny; }
          fl.flash = 0.3;
          if (!fl.lit && resetT <= 0) {
            fl.lit = true; add(250); ctx.sfx("coin");
            fx.burst(fl.x, fl.y, { n: ctx.lowFx ? 6 : 18, color: ["#ff8fb1", "#ffe066"], speed: 140, life: 0.6 });
            if (flowers.every((x) => x.lit)) {
              add(2000); mult = Math.min(5, mult + 1); hud();
              say("Garden in bloom! ×" + mult); ctx.sfx("power"); resetT = 0.9;
            }
          } else add(20);
        }
      }
      // fell back into the lane from above: rest on the plunger again
      if (ball.x > LANE_X && ball.y >= REST_Y && ball.vy >= 0) { ball.y = REST_Y; state = "lane"; pull = 0; }
      if (ball.y > H + 30) drain();
    }
    function drain() {
      balls--;
      ctx.sfx("lose", { pitch: 1.4 }); ctx.haptic("warn"); shake.add(6);
      if (balls <= 0) { state = "over"; hud(); ctx.later(() => ctx.end({ score, detail: `Best multiplier ×${mult}` }), 900); return; }
      say("Ball " + (4 - balls)); hud();
      newBall();
    }
    function launch() {
      if (state !== "lane") { pull = 0; return; }
      const p = Math.max(0.25, pull);
      ball.vy = -(1080 + p * 600); ball.vx = 0;
      state = "play"; pull = 0;
      ctx.sfx("whoosh"); ctx.haptic("tap");
    }

    // Z and / are extra flipper keys (Z is otherwise "A" in the shared keymap).
    const onUp = (e) => { if (e.code === "KeyZ") keyL = false; if (e.code === "Slash") keyR = false; };
    addEventListener("keyup", onUp);
    newBall(); hud(); say("Hold Space to pull, release to launch", 3);
    return {
      update(dt) {
        fx.update(dt); shake.update(dt);
        if (msgT > 0) msgT -= dt;
        if (resetT > 0) { resetT -= dt; if (resetT <= 0) flowers.forEach((f) => (f.lit = false)); }
        for (const b of bumpers) b.flash = Math.max(0, b.flash - dt);
        for (const f of flowers) f.flash = Math.max(0, f.flash - dt);
        const wantPull = ctx.held("a") || ctx.held("down") || [...touches.values()].includes("P");
        if (state === "lane") {
          if (wantPull) { pull = Math.min(1, pull + dt * 1.3); pulling = true; }
          else if (pulling) { pulling = false; launch(); }
        } else pulling = false;
        if (state === "over") return;
        const n = 12, h = dt / n;
        for (let i = 0; i < n && state !== "over"; i++) step(h);
      },
      key(e) {
        if (e.code === "KeyZ") { keyL = true; return true; }
        if (e.code === "Slash") { keyR = true; return true; }
        return false;
      },
      pointer(type, x, y, e) {
        if (type === "down") touches.set(e.pointerId, state === "lane" ? "P" : x < W / 2 ? "L" : "R");
        else if (type === "up") touches.delete(e.pointerId);
      },
      get _dbg() { return { x: Math.round(ball.x), y: Math.round(ball.y), vx: Math.round(ball.vx), vy: Math.round(ball.vy), state }; },
      pause() { touches.clear(); keyL = keyR = false; },
      destroy() { removeEventListener("keyup", onUp); },
      draw(g) {
        const t = performance.now() / 1000;
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, "#2a0b2e"); bg.addColorStop(0.6, "#1a0a24"); bg.addColorStop(1, "#0b1a14");
        g.fillStyle = "#07040a"; g.fillRect(0, 0, W, H);
        g.save(); shake.apply(g);
        // table shape
        g.fillStyle = bg; g.beginPath(); g.moveTo(20, H); g.lineTo(20, 200); g.arc(200, 200, 180, Math.PI, TAU); g.lineTo(380, H); g.closePath(); g.fill();
        // decorative grass & glow dots
        g.fillStyle = "rgba(124,194,90,.12)";
        for (let i = 0; i < 18; i++) { const x = 30 + ((i * 97) % 310), y = 230 + ((i * 53) % 330); g.beginPath(); g.ellipse(x, y, 3, 9, (i % 5) * 0.3 - 0.6, 0, TAU); g.fill(); }
        // lane
        g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(LANE_X + 2, 250, 380 - LANE_X - 2, H - 250);
        // walls
        g.strokeStyle = "#d9b8ff"; g.lineCap = "round"; g.lineJoin = "round";
        if (!ctx.lowFx) { g.shadowBlur = 8; g.shadowColor = "#b56bff"; }
        for (const s of walls) { g.lineWidth = s.r * 2; g.strokeStyle = s.sling ? "#ffd23f" : "#d9b8ff"; g.beginPath(); g.moveTo(s.ax, s.ay); g.lineTo(s.bx, s.by); g.stroke(); }
        g.shadowBlur = 0;
        // flowers
        for (const f of flowers) {
          const on = f.lit || (resetT > 0 && Math.sin(t * 20) > 0);
          if (on && !ctx.lowFx) { g.shadowBlur = 16; g.shadowColor = "#ff8fb1"; }
          for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU + t * 0.5; circle(g, f.x + Math.cos(a) * 7, f.y + Math.sin(a) * 7, 5.5 + f.flash * 6, on ? "#ff8fb1" : "#5a3a5e"); }
          g.shadowBlur = 0;
          circle(g, f.x, f.y, 5, on ? "#ffe066" : "#806a40");
        }
        // bumpers (glowing mushroom caps)
        for (const b of bumpers) {
          if (!ctx.lowFx) { g.shadowBlur = 14 + b.flash * 60; g.shadowColor = "#5ce1ff"; }
          circle(g, b.x, b.y, b.r + 2 + b.flash * 8, b.flash > 0 ? "#ffffff" : "#2a7fa8");
          g.shadowBlur = 0;
          circle(g, b.x, b.y, b.r - 3, "#5ce1ff");
          for (let k = 0; k < 4; k++) circle(g, b.x + Math.cos(k * 1.7 + 0.4) * 9, b.y + Math.sin(k * 1.7 + 0.4) * 9, 2.6, "#e6fbff");
        }
        // flippers
        for (const f of flips) {
          const [ax, ay, bx, by] = flipperSeg(f);
          g.lineCap = "round"; g.strokeStyle = "#ffffff"; g.lineWidth = 15;
          g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
          g.strokeStyle = "#ff7ab6"; g.lineWidth = 7; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
          circle(g, ax, ay, 4, "#7a2a55");
        }
        // plunger
        const py = REST_Y + BR + pull * 26;
        g.strokeStyle = "#999"; g.lineWidth = 2; g.beginPath();
        for (let k = 0; k <= 8; k++) g.lineTo(364 + (k % 2 ? 9 : -9), py + 4 + (k * (H - py - 4)) / 8);
        g.stroke();
        g.fillStyle = "#e5484d"; g.fillRect(352, py, 24, 7);
        // ball
        if (state !== "over") {
          const gr = g.createRadialGradient(ball.x - 3, ball.y - 3, 1, ball.x, ball.y, BR);
          gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.5, "#cfd6e0"); gr.addColorStop(1, "#6b7380");
          g.fillStyle = gr; g.beginPath(); g.arc(ball.x, ball.y, BR, 0, TAU); g.fill();
        }
        fx.draw(g);
        g.restore();
        text(g, "×" + mult, 184, 225, { size: 22, color: mult > 1 ? "#ffe066" : "rgba(255,255,255,.3)", weight: 900 });
        if (msgT > 0 && msg) text(g, msg, 184, 455, { size: 17, color: "#fff", shadow: "rgba(0,0,0,.6)" });
      },
    };
  },
};
