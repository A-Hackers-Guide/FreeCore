// Tower Tumble — a swinging crane drops wobbly blocks; build the tallest tower
// you can on a little stone plinth. Physics lives in logic/tumble.js.
import { particles, shaker, text, circle, rr, fillRR, clamp, lerp, TAU, alpha, shade } from "../lib/draw.js";
import { createWorld, makePoly, boxVerts, SHAPES, towerHeight, cranePos } from "../logic/tumble.js";

const U = 44;               // block unit (1 world unit = 1 cm)
const PLINTH_W = 220, GROUND = 130;
const COLORS = { cube: "#ff8fa3", brick: "#ffb35c", plank: "#c9a26b", tall: "#7fd1ae", wedge: "#8fb8ff", roof: "#f27d72", house: "#ffd166", hex: "#b79cff", slab: "#6fd0e8" };

export default {
  size: (aspect) => (aspect < 0.9 ? [450, Math.round(clamp(450 / aspect, 720, 980))] : [Math.round(clamp(640 * aspect, 640, 1140)), 640]),
  realtime: true,
  touch: "none",
  create(ctx) {
    const { W, H } = ctx, rng = ctx.rng;
    const diff = ctx.diff;
    // Difficulty profile. Easy: wider plinth, 5 lives, slow steady crane, tricky shapes later, gentle
    // late wind, grippier blocks. Hard: narrower plinth, tricky shapes from the start, faster swing,
    // wind from level 2. (Before this, the levels differed only by ±25% crane speed.)
    const D = [
      { plinth: 1.3, lives: 5, speed: 0.6, swing: 0.55, hardFrom: 8, hardMax: 0.45, wind: 7, windK: 0.5, grip: 0.9 },
      { plinth: 1, lives: 3, speed: 1, swing: 1, hardFrom: 4, hardMax: 0.75, wind: 3, windK: 1, grip: 0.75 },
      { plinth: 0.82, lives: 3, speed: 1.3, swing: 1.3, hardFrom: 1, hardMax: 0.85, wind: 2, windK: 1.35, grip: 0.68 },
    ][diff] || { plinth: 1, lives: 3, speed: 1, swing: 1, hardFrom: 4, hardMax: 0.75, wind: 3, windK: 1, grip: 0.75 };
    const PW = PLINTH_W * D.plinth, ps = D.plinth; // plinth width + drawing scale
    const fx = particles(ctx.lowFx ? 120 : 600), shake = shaker();
    const world = createWorld({ gravity: 1000 });
    const plinth = world.add(makePoly(boxVerts(PW, 40), { x: 0, y: 20, static: true, friction: 0.8 }));
    const bodies = []; // dynamic blocks
    let lives = D.lives, placed = 0, best = 0, height = 0, level = 1, state = "aim", stateT = 0, overT = 0;
    let craneT = rng() * 4, hanging = null, next = pickShape(), cool = 0, acc = 0, time = 0;
    let camY = GROUND + 40 - H, wind = 0, windShow = 0, hintT = 7, banner = "", bannerT = 0, rotBtnPulse = 0;
    let prevHook = null, lastDropped = null;
    const hookScreenY = 64;
    let rope = 92;
    const rot = { r: 0, target: 0 };
    const clouds = Array.from({ length: 14 }, (_, i) => ({ x: rng() * 1400 - 700, y: -i * 260 - rng() * 200 + 100, s: 0.6 + rng() * 0.8, p: 0.35 + rng() * 0.4 }));
    const stars = Array.from({ length: ctx.lowFx ? 40 : 110 }, () => ({ x: rng() * W, y: rng() * H, r: 0.6 + rng() * 1.4, t: rng() * TAU }));
    const flowers = Array.from({ length: 16 }, () => ({ x: (rng() - 0.5) * 1200, c: rng.pick(["#ff6b8b", "#ffd166", "#fff", "#b79cff"]) }));
    const toY = (y) => y - camY, toX = (x) => W / 2 + x;
    const rotBtn = () => ({ x: ctx.lefty ? 50 : W - 50, y: H - 56, r: ctx.bigUI ? 40 : 34 });

    function pickShape() {
      const easy = ["cube", "brick", "brick", "slab", "cube", "tall"];
      const hard = ["plank", "wedge", "roof", "house", "hex", "tall", "slab", "brick"];
      const pool = placed < D.hardFrom ? easy : rng() < Math.min(D.hardMax, 0.25 + (placed - D.hardFrom) * 0.03) ? hard : easy;
      return rng.pick(pool);
    }
    const params = () => {
      return {
        span: Math.min(W / 2 - 50, 120 + level * 8),
        speed: (0.22 + level * 0.035) * D.speed,
        swing: Math.min(0.42, (0.08 + level * 0.03) * D.swing),
        rope,
      };
    };
    function newHanging() {
      const shape = next; next = pickShape();
      const verts = SHAPES[shape](U);
      hanging = { shape, verts, color: COLORS[shape], in: 0, d: Math.max(...verts.map((q) => Math.hypot(q[0], q[1]))) * 0.8 + 6 };
      rot.r = rot.target = 0;
      state = "aim";
    }
    function hookWorld() {
      const p = cranePos(craneT, params());
      return { x: p.x, y: camY + hookScreenY + p.y, ang: p.ang, tx: p.tx };
    }
    function drop() {
      if (state !== "aim" || !hanging || hanging.in < 0.6) return;
      const h = hookWorld();
      const angle = h.ang + rot.r;
      const b = makePoly(hanging.verts, { x: h.x - Math.sin(h.ang) * hanging.d, y: h.y + Math.cos(h.ang) * hanging.d, angle, friction: D.grip, restitution: 0.05, data: { shape: hanging.shape, color: hanging.color, born: time, falling: true, blink: rng() * 4, id: placed } });
      if (prevHook) { b.vx = clamp(prevHook.vx * 0.6, -300, 300); b.vy = clamp(prevHook.vy * 0.6, 0, 200); b.w = clamp(prevHook.w * 0.5, -2, 2); }
      b.data.x0 = b.x;
      world.add(b); bodies.push(b); lastDropped = b;
      hanging = null; state = "cool"; cool = 0.85; placed++;
      ctx.sfx("whoosh"); ctx.haptic("light");
      const nl = 1 + Math.floor(placed / 6);
      if (nl > level) { level = nl; banner = "Level " + level + (windOn() ? " · windy!" : ""); bannerT = 2; ctx.sfx("power"); }
      hud();
    }
    const windOn = () => level >= D.wind;
    function rotate() {
      if (!hanging || state !== "aim") return;
      rot.target += Math.PI / 2; rotBtnPulse = 0.3;
      ctx.sfx("flip");
    }
    const lostLog = [];
    function lose(b) {
      lostLog.push({ shape: b.data.shape, x0: Math.round(b.data.x0), x: Math.round(b.x), age: +(time - b.data.born).toFixed(1), n: bodies.length });
      lives = Math.max(0, lives - 1);
      const x = toX(b.x);
      fx.burst(x, toY(GROUND) - 4, { n: ctx.lowFx ? 8 : 26, color: [b.data.color, "#fff", "#7ccf6b"], speed: 220, life: 0.8, gravity: 500, angle: -Math.PI / 2, spread: 2.2 });
      shake.add(8); ctx.sfx("thud", { pitch: 0.8 }); ctx.haptic("error");
      if (lives <= 0 && state !== "over") {
        state = "over"; overT = 1.6;
        ctx.sfx("lose");
      } else if (lives > 0) { banner = lives === 1 ? "Last life!" : "Oops! " + lives + " lives left"; bannerT = 1.6; }
      hud();
    }
    let hudKey = "";
    function hud() {
      const k = Math.round(best) + "|" + level;
      if (k === hudKey) return;
      hudKey = k;
      ctx.hud({ Best: (best / 100).toFixed(2) + "m", Level: level });
    }
    const fmtM = (cm) => (cm / 100).toFixed(2) + " m";

    newHanging();
    hanging.in = 1;
    hud();

    function update(dt) {
      time += dt; stateT += dt;
      if (hintT > 0) hintT -= dt;
      if (bannerT > 0) bannerT -= dt;
      if (rotBtnPulse > 0) rotBtnPulse -= dt;
      // crane
      const prev = hookWorld();
      craneT += dt;
      const cur = hookWorld();
      prevHook = { vx: (cur.x - prev.x) / Math.max(dt, 1e-3), vy: (cur.y - prev.y) / Math.max(dt, 1e-3), w: (cur.ang - prev.ang) / Math.max(dt, 1e-3) };
      rot.r += (rot.target - rot.r) * Math.min(1, dt * 14);
      if (hanging) hanging.in = Math.min(1, hanging.in + dt * 2.5);
      if (state === "cool") { cool -= dt; if (cool <= 0 && lives > 0) newHanging(); }
      // wind
      if (windOn()) {
        const k = (level - D.wind + 1) * 18 * D.windK;
        wind = Math.sin(time * 0.37) * Math.min(160, k) + Math.sin(time * 1.3) * 20;
      } else wind = 0;
      windShow += (wind - windShow) * Math.min(1, dt * 2);
      // physics (fixed step)
      acc += dt;
      let n = 0;
      while (acc >= 1 / 60 && n < 3) {
        for (const b of bodies) {
          if (!b.data.falling) continue;
          if (world.contactsOf(b) > 0 || time - b.data.born > 4) b.data.falling = false;
          else if (!b.sleeping) b.vx += wind * (1 / 60);
        }
        world.step(1 / 60); acc -= 1 / 60; n++;
      }
      if (n === 3) acc = 0;
      // fallen blocks
      for (let i = bodies.length - 1; i >= 0; i--) {
        const b = bodies[i];
        if (b.minY > GROUND + 6) { world.remove(b); bodies.splice(i, 1); lose(b); }
        else if (!b.data.hitSfx && world.contactsOf(b) > 0) {
          b.data.hitSfx = true;
          const v = Math.hypot(b.vx, b.vy);
          ctx.sfx("place", { pitch: 0.8 + rng() * 0.4 }); ctx.haptic("light");
          if (!ctx.lowFx) fx.burst(toX(b.x), toY(b.maxY), { n: 6, color: "#fff8e0", speed: 60 + v * 0.1, life: 0.4, size: 3 });
        }
      }
      // height
      height = towerHeight(bodies, 0, { maxSpeed: 22, skip: state === "cool" ? lastDropped : null });
      if (height > best + 0.5) {
        const before = best; best = height;
        for (const m of [200, 500, 1000, 1500, 2000]) if (before < m && best >= m) { banner = (m / 100) + " m!"; bannerT = 1.6; ctx.sfx("coin"); if (!ctx.lowFx) fx.burst(W / 2, toY(-best), { n: 30, color: ["#ffd166", "#fff", "#ff8fa3"], speed: 260, life: 1 }); }
        if (best >= 500) ctx.badge("m5");
        if (best >= 1000) ctx.badge("m10");
      }
      let resting = 0; for (const b of bodies) if (b.sleeping) resting++;
      if (resting >= 30) ctx.badge("b30");
      hud();
      // the crane lowers its rope so drops stay short on tall screens
      const wantRope = clamp(toY(-height) - hookScreenY - 250, 80, 420);
      rope += (wantRope - rope) * Math.min(1, dt * 1.5);
      // camera
      const topScreen = Math.max(330, H * 0.56);
      const target = Math.min(GROUND + 40 - H, -height - topScreen + 60);
      const ny = camY + (target - camY) * Math.min(1, dt * 1.6);
      camYv = (ny - camY) / Math.max(dt, 1e-3);
      camY = ny;
      fx.update(dt); shake.update(dt);
      if (state === "over") { overT -= dt; if (overT <= 0) { state = "done"; ctx.end({ score: Math.round(best), detail: `${placed} block${placed === 1 ? "" : "s"} dropped · tallest tower ${fmtM(best)}` }); } }
    }
    let camYv = 0;

    /* ---------------------------------------------------------- drawing */
    function sky(g) {
      const alt = clamp((GROUND + 40 - H - camY) / 2600, 0, 1);
      const stops = [[0, "#8fd8ff", "#e9f8ff"], [0.35, "#ffa987", "#ffe3b8"], [0.65, "#2b2f72", "#7a5ea8"], [1, "#05061a", "#1a1748"]];
      let i = 0; while (i < stops.length - 2 && alt > stops[i + 1][0]) i++;
      const a = stops[i], b = stops[i + 1], t = clamp((alt - a[0]) / (b[0] - a[0]), 0, 1);
      const grd = g.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, mix(a[1], b[1], t)); grd.addColorStop(1, mix(a[2], b[2], t));
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      const night = clamp((alt - 0.4) / 0.3, 0, 1);
      if (night > 0) for (const s of stars) { g.globalAlpha = night * (0.5 + 0.5 * Math.sin(time * 2 + s.t)); circle(g, s.x, s.y, s.r, "#fff"); }
      g.globalAlpha = 1;
      // sun / moon
      const sunY = toY(-700) * 0.25 + 120;
      if (alt < 0.6) circle(g, W * 0.8, sunY, 34, alpha("#fff4c2", 0.9 - alt));
      // clouds (parallax)
      for (const c of clouds) {
        const y = (c.y - camY) * c.p + H * (1 - c.p) * 0.5;
        if (y < -60 || y > H + 60) continue;
        const x = ((c.x + time * 8 * c.s + windShow * time * 0.02) % 1400 + 1400) % 1400 - 700 + W / 2;
        cloud(g, x, y, c.s, night);
      }
    }
    function cloud(g, x, y, s, night) {
      g.fillStyle = night > 0.5 ? "rgba(180,180,230,.18)" : "rgba(255,255,255,.85)";
      g.beginPath();
      g.arc(x, y, 22 * s, 0, TAU); g.arc(x + 24 * s, y - 8 * s, 26 * s, 0, TAU); g.arc(x + 52 * s, y, 20 * s, 0, TAU);
      g.rect(x, y, 52 * s, 20 * s);
      g.fill();
    }
    function ground(g) {
      const gy = toY(GROUND);
      if (gy > H + 200) return;
      // far hills
      g.fillStyle = "#86c97a";
      g.beginPath(); g.moveTo(0, gy);
      for (let x = 0; x <= W; x += 40) g.lineTo(x, gy - 50 - Math.sin(x * 0.012 + 1) * 30 - Math.sin(x * 0.031) * 10);
      g.lineTo(W, gy); g.fill();
      g.fillStyle = "#5fb35a"; g.fillRect(0, gy, W, H);
      g.fillStyle = "#4e9f4b"; g.fillRect(0, gy, W, 6);
      // plinth: tapered stone pedestal
      const px = toX(0), py = toY(0);
      const grd = g.createLinearGradient(px - 120 * ps, 0, px + 120 * ps, 0);
      grd.addColorStop(0, "#9aa3b5"); grd.addColorStop(0.5, "#d6dbe6"); grd.addColorStop(1, "#8a93a6");
      g.fillStyle = grd;
      g.beginPath(); g.moveTo(px - 110 * ps, py); g.lineTo(px + 110 * ps, py); g.lineTo(px + 92 * ps, py + 34); g.lineTo(px + 80 * ps, gy); g.lineTo(px - 80 * ps, gy); g.lineTo(px - 92 * ps, py + 34); g.closePath(); g.fill();
      fillRR(g, px - 118 * ps, py - 2, 236 * ps, 18, 6, "#e9edf5");
      g.fillStyle = "rgba(0,0,0,.12)"; g.fillRect(px - 92 * ps, py + 34, 184 * ps, 5);
      g.strokeStyle = "rgba(60,70,90,.25)"; g.lineWidth = 2;
      for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(px - (84 - i * 3) * ps, py + 34 + i * 22); g.lineTo(px + (84 - i * 3) * ps, py + 34 + i * 22); g.stroke(); }
      // flowers
      for (const f of flowers) {
        const fx_ = toX(f.x); if (Math.abs(f.x) < 100 * ps) continue;
        g.strokeStyle = "#3d8a3a"; g.lineWidth = 2; g.beginPath(); g.moveTo(fx_, gy + 14); g.lineTo(fx_, gy + 4); g.stroke();
        circle(g, fx_, gy + 3, 4, f.c); circle(g, fx_, gy + 3, 1.6, "#ffd166");
      }
    }
    function polyPath(g, v, n) {
      g.beginPath();
      g.moveTo(toX(v[0]), toY(v[1]));
      for (let i = 1; i < n; i++) g.lineTo(toX(v[i * 2]), toY(v[i * 2 + 1]));
      g.closePath();
    }
    function face(g, x, y, ang, scared, sleepy, blink, s = 1) {
      g.save(); g.translate(x, y); g.rotate(ang);
      const ex = 8 * s, ey = -3 * s;
      g.fillStyle = "#3a2a3a"; g.strokeStyle = "#3a2a3a"; g.lineWidth = 2.2 * s; g.lineCap = "round";
      if (sleepy || blink) {
        for (const sx of [-ex, ex]) { g.beginPath(); g.arc(sx, ey, 3.4 * s, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
      } else {
        for (const sx of [-ex, ex]) { circle(g, sx, ey, (scared ? 4.2 : 3.2) * s, "#fff"); circle(g, sx, ey + (scared ? 0 : 0.5), (scared ? 2 : 2.2) * s, "#3a2a3a"); }
      }
      if (scared) { g.beginPath(); g.ellipse(0, 6 * s, 3 * s, 4 * s, 0, 0, TAU); g.fill(); }
      else { g.beginPath(); g.arc(0, 3 * s, 4 * s, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
      circle(g, -ex - 5 * s, 3 * s, 2.6 * s, "rgba(255,120,140,.35)"); circle(g, ex + 5 * s, 3 * s, 2.6 * s, "rgba(255,120,140,.35)");
      g.restore();
    }
    function drawBody(g, b) {
      const c = b.data.color;
      polyPath(g, b.wv, b.n);
      g.lineJoin = "round"; g.lineWidth = 7; g.strokeStyle = c; g.stroke();
      g.fillStyle = c; g.fill();
      g.lineWidth = 2; g.strokeStyle = shade(c, -0.3); g.stroke();
      // light rim
      g.save(); g.clip();
      g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 6;
      g.beginPath(); g.moveTo(toX(b.wv[0]), toY(b.wv[1])); g.lineTo(toX(b.wv[2]), toY(b.wv[3])); g.stroke();
      g.restore();
      const sp = b.vx * b.vx + b.vy * b.vy + b.w * b.w * 2000;
      const scared = sp > 140 * 140 || Math.abs(Math.sin(b.a * 2)) > 0.5 && !b.sleeping && sp > 400;
      const blink = (time + b.data.blink) % 4 < 0.14;
      face(g, toX(b.x), toY(b.y), b.a, scared, b.sleeping && (time + b.data.blink) % 9 < 3, blink, b.data.shape === "plank" ? 0.7 : 1);
    }
    function drawHanging(g) {
      const p = cranePos(craneT, params());
      const tx = toX(p.tx), hx = toX(p.x), hy = hookScreenY + p.y;
      // rail
      g.fillStyle = "#3b4258"; g.fillRect(0, 22, W, 10);
      g.fillStyle = "#f2b705"; for (let x = -((time * 0) % 40); x < W; x += 40) { g.beginPath(); g.moveTo(x, 22); g.lineTo(x + 20, 22); g.lineTo(x + 10, 32); g.closePath(); g.fill(); }
      g.fillStyle = "#2b3044"; g.fillRect(0, 32, W, 3);
      // trolley
      fillRR(g, tx - 22, 16, 44, 26, 7, "#f2b705");
      fillRR(g, tx - 22, 16, 44, 9, 6, "#ffd34d");
      circle(g, tx - 12, 44, 5, "#3b4258"); circle(g, tx + 12, 44, 5, "#3b4258");
      // rope
      g.strokeStyle = "#5b4a3a"; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(tx, 44); g.lineTo(hx, hy); g.stroke();
      circle(g, hx, hy, 4, "#5b4a3a");
      if (!hanging) return;
      // block hanging under the hook
      const k = hanging.in, ang = p.ang + rot.r, d = hanging.d;
      const ox = hx - Math.sin(p.ang) * d, oy = hy + Math.cos(p.ang) * d - (1 - k) * 60;
      g.strokeStyle = "#5b4a3a"; g.lineWidth = 2;
      g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx - Math.sin(p.ang) * d * 0.45, hy + Math.cos(p.ang) * d * 0.45 - (1 - k) * 60); g.stroke();
      g.save();
      g.globalAlpha = Math.min(1, k * 1.5);
      g.translate(ox, oy);
      g.rotate(ang);
      const v = hanging.verts;
      g.beginPath(); v.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath();
      g.lineJoin = "round"; g.lineWidth = 7; g.strokeStyle = hanging.color; g.stroke(); g.fillStyle = hanging.color; g.fill();
      g.lineWidth = 2; g.strokeStyle = shade(hanging.color, -0.3); g.stroke();
      g.restore();
      // compute the centre for the face (verts are not centred exactly, close enough)
      let cx = 0, cy = 0; v.forEach((q) => { cx += q[0]; cy += q[1]; }); cx /= v.length; cy /= v.length;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      face(g, ox + ca * cx - sa * cy, oy + sa * cx + ca * cy, ang, false, false, (time % 3.3) < 0.12);
      // drop guide
      g.save(); g.setLineDash([4, 8]); g.strokeStyle = "rgba(255,255,255,.45)"; g.lineWidth = 2;
      g.beginPath(); g.moveTo(ox, oy + d); g.lineTo(ox, Math.min(H, toY(-height) - 6)); g.stroke(); g.restore();
    }
    function drawWind(g) {
      if (Math.abs(windShow) < 4) return;
      const x = W / 2, y = 64 + rope + 70;
      const len = clamp(windShow * 0.4, -60, 60);
      g.globalAlpha = 0.7;
      g.strokeStyle = "#fff"; g.lineWidth = 3; g.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        const yy = y + (i - 1) * 9, off = Math.sin(time * 3 + i) * 4;
        g.beginPath(); g.moveTo(x - len * 0.6 + off, yy); g.lineTo(x + len * 0.6 + off, yy); g.stroke();
      }
      const tipX = x + len * 0.6 + Math.sign(len) * 6;
      g.beginPath(); g.moveTo(tipX, y); g.lineTo(tipX - Math.sign(len) * 10, y - 8); g.lineTo(tipX - Math.sign(len) * 10, y + 8); g.closePath(); g.fillStyle = "#fff"; g.fill();
      g.globalAlpha = 1;
      text(g, "WIND", x, y + 22, { size: 11, color: "rgba(255,255,255,.8)" });
    }
    function drawMarks(g) {
      // best height line
      if (best > 20) {
        const y = toY(-best);
        if (y > 0 && y < H) {
          g.save(); g.setLineDash([10, 8]); g.strokeStyle = "rgba(255,209,102,.9)"; g.lineWidth = 2;
          g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); g.restore();
          fillRR(g, ctx.lefty ? 6 : W - 86, y - 13, 80, 22, 11, "rgba(40,30,60,.65)");
          text(g, "Best " + (best / 100).toFixed(2) + "m", ctx.lefty ? 46 : W - 46, y - 2, { size: 12, color: "#ffd166" });
        }
      }
      // ruler on the left
      for (let m = 1; m < 40; m++) {
        const y = toY(-m * 100); if (y < 130 || y > H) continue;
        g.fillStyle = "rgba(255,255,255,.5)"; g.fillRect(ctx.lefty ? W - 14 : 0, y - 1, 14, 2);
        text(g, m + "m", ctx.lefty ? W - 20 : 20, y, { size: 11, color: "rgba(255,255,255,.75)", align: ctx.lefty ? "right" : "left" });
      }
    }
    function drawUI(g) {
      // next preview
      const bx = ctx.lefty ? W - 78 : 12, by = 50;
      fillRR(g, bx, by, 66, 66, 14, "rgba(30,24,50,.45)");
      text(g, "NEXT", bx + 33, by + 11, { size: 10, color: "rgba(255,255,255,.8)" });
      g.save(); g.translate(bx + 33, by + 39); g.scale(0.42, 0.42);
      g.beginPath(); SHAPES[next](U).forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath();
      g.fillStyle = COLORS[next]; g.fill(); g.restore();
      // rotate button
      const rb = rotBtn();
      const pulse = rotBtnPulse > 0 ? 1 + rotBtnPulse : 1;
      circle(g, rb.x, rb.y, rb.r * pulse, "rgba(30,24,50,.5)");
      g.strokeStyle = "#fff"; g.lineWidth = 3.5; g.lineCap = "round";
      g.beginPath(); g.arc(rb.x, rb.y, rb.r * 0.45, -Math.PI * 0.8, Math.PI * 0.6); g.stroke();
      const ax = rb.x + Math.cos(Math.PI * 0.6) * rb.r * 0.45, ay = rb.y + Math.sin(Math.PI * 0.6) * rb.r * 0.45;
      g.beginPath(); g.moveTo(ax - 8, ay + 1); g.lineTo(ax + 2, ay - 8); g.lineTo(ax + 3, ay + 5); g.closePath(); g.fillStyle = "#fff"; g.fill();
      // lives
      for (let i = 0; i < D.lives; i++) heart(g, ctx.lefty ? W - 100 - i * 26 : 100 + i * 26, 60, 9, i < lives);
      // current height
      fillRR(g, ctx.lefty ? W - 160 : 86, 46, 74, 54, 14, "rgba(30,24,50,.35)");
      text(g, (height / 100).toFixed(2) + " m", ctx.lefty ? W - 139 : 139, 86, { size: 16, color: "#fff", shadow: "rgba(0,0,0,.35)", align: "center" });
      if (hintT > 0 && placed < 2) {
        g.globalAlpha = clamp(hintT, 0, 1);
        fillRR(g, W / 2 - 150, H - 120, 300, 54, 16, "rgba(30,24,50,.7)");
        text(g, ctx.tv ? "OK drops the block · ↑ / X rotates" : "Tap to drop the block", W / 2, H - 101, { size: 16, color: "#fff" });
        text(g, ctx.tv ? "Stack it high on the plinth!" : "⟳ or ↑ rotates · stack it high!", W / 2, H - 80, { size: 13, color: "rgba(255,255,255,.8)" });
        g.globalAlpha = 1;
      }
      if (bannerT > 0) {
        g.globalAlpha = clamp(bannerT * 2, 0, 1);
        text(g, banner, W / 2, H * 0.36, { size: 34, color: "#fff", shadow: "rgba(40,20,60,.5)" });
        g.globalAlpha = 1;
      }
    }
    function heart(g, x, y, s, full) {
      if (!s) return;
      g.save(); g.translate(x, y); g.scale(s / 9, s / 9);
      g.beginPath(); g.moveTo(0, 7); g.bezierCurveTo(-12, -2, -6, -11, 0, -4); g.bezierCurveTo(6, -11, 12, -2, 0, 7); g.closePath();
      g.fillStyle = full ? "#ff5c7a" : "rgba(255,255,255,.25)"; g.fill();
      g.restore();
    }

    return {
      update,
      draw(g) {
        g.save();
        shake.apply(g);
        sky(g);
        ground(g);
        drawMarks(g);
        for (const b of bodies) if (b.maxY - camY > -20 && b.minY - camY < H + 20) drawBody(g, b);
        // grass in front of fallen blocks
        const gy = toY(GROUND);
        if (gy < H) { g.fillStyle = "#5fb35a"; g.fillRect(0, gy + 6, W, H); for (let x = 6; x < W; x += 14) { g.fillStyle = "#4e9f4b"; g.beginPath(); g.moveTo(x, gy + 8); g.lineTo(x + 4, gy - 2); g.lineTo(x + 8, gy + 8); g.fill(); } }
        drawWind(g);
        drawHanging(g);
        fx.draw(g);
        g.restore();
        drawUI(g);
      },
      button(b, p, repeat) {
        if (repeat) return;
        if (b === "a") drop();
        else if (b === "up" || b === "b" || b === "c") rotate();
      },
      pointer(type, x, y) {
        if (type !== "down") return;
        const rb = rotBtn();
        if (Math.hypot(x - rb.x, y - rb.y) < rb.r + 10) rotate();
        else drop();
      },
      destroy() {},
      // read-only snapshot for automated tests
      get info() { const h = hookWorld(); return { hookX: h.x - Math.sin(h.ang) * (hanging ? hanging.d : 0), state, lives, height, best, blocks: bodies.length, lost: lostLog, ready: !!hanging && hanging.in >= 0.6 }; },
    };
  },
};

function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(lerp(pa >> 16, pb >> 16, t)), g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t)), bl = Math.round(lerp(pa & 255, pb & 255, t));
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}
