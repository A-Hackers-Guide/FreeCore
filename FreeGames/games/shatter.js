// Shatterpoint — brick breaker with original layouts, generated levels and power-ups.
import { particles, shaker, text, rr, circle, shade, TAU, clamp } from "../lib/draw.js";
import { mem } from "../lib/data.js";
import { mulberry32 } from "../lib/rng.js";

const W = 480, H = 660, COLS = 10, BW = 44, BH = 18, GAP = 2, TOPY = 70, PY = 612, R = 7;
const LEFT = (W - COLS * (BW + GAP) + GAP) / 2;
const HUES = { 1: "#6be0ff", 2: "#9d7bff", 3: "#ffb347", 4: "#ff6b8b" };
// Original layouts. digit = hits to break, # = steel (unbreakable), . = empty
const LAYOUTS = [
  ["..111111..", ".12222221.", "1233333321", "1234444321", "1233333321", ".12222221.", "..111111.."],
  ["....22....", "...2112...", "..213312..", ".21344312.", "..213312..", "...2112...", "....22...."],
  ["1.1.1.1.1.", ".2.2.2.2.2", "3.3.3.3.3.", ".4.4.4.4.4", "3.3.3.3.3.", ".2.2.2.2.2", "1.1.1.1.1."],
  ["#11111111#", "#2......2#", "#2.3333.2#", "#2.3443.2#", "#2.3333.2#", "#2......2#", "##111111##"],
  ["4........4", "34......43", "234....432", "1234..4321", "1234..4321", "234....432", "..##..##.."],
  ["..111111..", ".12222221.", "12.3..3.21", "1222222221", "12.4444.21", ".12....21.", "..111111.."],
];
const POWERS = [
  { id: "wide", c: "#5ce1ff", label: "W" }, { id: "multi", c: "#ffd23f", label: "M" }, { id: "laser", c: "#ff5c5c", label: "L" },
  { id: "slow", c: "#7cff8a", label: "S" }, { id: "sticky", c: "#c08bff", label: "G" }, { id: "life", c: "#ff8fd0", label: "+" },
];

function generated(level, seed) {
  const r = mulberry32(seed + level * 7919);
  const rows = 6 + Math.min(4, Math.floor(level / 3));
  const out = [];
  for (let y = 0; y < rows; y++) {
    const half = [];
    for (let x = 0; x < 5; x++) {
      const v = r();
      half.push(v < 0.18 ? "." : v < 0.22 + Math.min(0.1, level * 0.01) ? "#" : String(1 + Math.floor(r() * Math.min(4, 1 + level / 3))));
    }
    out.push(half.join("") + half.slice().reverse().join(""));
  }
  return out;
}

export default {
  size: [W, H],
  realtime: true,
  touch: "lr+a",
  labels: { a: "Launch" },
  create(ctx) {
    // Brick colour shows hits left: colour-blind palettes use pal.series, and with shapes on each brick shows one dot per hit left.
    const HC = ctx.pal.id === "standard" ? HUES : { 1: ctx.pal.series[1], 2: ctx.pal.series[2], 3: ctx.pal.series[3], 4: ctx.pal.series[6] };
    const rng = ctx.rng;
    const baseSpeed = [300, 360, 420][ctx.diff];
    const fx = particles(ctx.lowFx ? 120 : 600), shake = shaker();
    let level = 1, score = 0, lives = [5, 3, 3][ctx.diff], bricks, balls, caps, lasers, paddle, timers, state, msg, targetX = null, laserCd = 0;
    const best = () => mem.stats.shatter?.best ?? 0;

    function loadLevel() {
      const lay = level <= LAYOUTS.length ? LAYOUTS[level - 1] : generated(level, ctx.seed);
      bricks = [];
      lay.forEach((row, y) => row.split("").forEach((ch, x) => {
        if (ch === ".") return;
        const steel = ch === "#";
        const hp = steel ? Infinity : Number(ch);
        bricks.push({ x: LEFT + x * (BW + GAP), y: TOPY + y * (BH + GAP), hp, max: hp, steel, hit: 0 });
      }));
      caps = []; lasers = [];
      timers = { wide: 0, laser: 0, slow: 0, sticky: 0 };
      paddle = { x: W / 2, w: 84 };
      serve();
      msg = "Level " + level; state = "serve";
      hud();
    }
    function serve() { balls = [{ x: paddle.x, y: PY - R - 1, vx: 0, vy: 0, stuck: true, off: 0 }]; }
    const speed = () => (baseSpeed + (level - 1) * 14) * (timers.slow > 0 ? 0.65 : 1);
    function launch() {
      for (const b of balls) if (b.stuck) {
        const a = -Math.PI / 2 + (b.off / (paddle.w / 2)) * 0.9 + (b.off === 0 ? (rng() - 0.5) * 0.4 : 0);
        b.vx = Math.cos(a) * speed(); b.vy = Math.sin(a) * speed(); b.stuck = false;
        ctx.sfx("bounce", { pitch: 1.3 });
      }
      state = "play"; msg = "";
    }
    const hud = () => ctx.hud({ Score: score, Best: Math.max(best(), score), Lives: lives });

    function hitBrick(br, dmg = 1) {
      br.hit = 0.15;
      if (br.steel) { ctx.sfx("click", { pitch: 0.7 }); return; }
      br.hp -= dmg;
      if (br.hp > 0) { ctx.sfx("hit", { pitch: 1.4 }); score += 10; return; }
      score += 50 * br.max;
      ctx.sfx("break", { pitch: 0.9 + rng() * 0.3 });
      fx.burst(br.x + BW / 2, br.y + BH / 2, { n: ctx.lowFx ? 5 : 16, color: [HUES[br.max], "#fff"], speed: 180, gravity: 400, life: 0.7, size: 4 });
      bricks.splice(bricks.indexOf(br), 1);
      if (rng() < 0.14) caps.push({ x: br.x + BW / 2, y: br.y + BH / 2, p: POWERS[rng() < 0.05 ? 5 : rng.int(5)] });
      if (!bricks.some((b) => !b.steel)) levelClear();
      hud();
    }
    function levelClear() {
      state = "clear"; msg = "Level clear!"; ctx.sfx("win"); shake.add(6);
      score += 500 + lives * 100;
      if (level + 1 >= 5) ctx.badge("lvl5");
      ctx.later(() => { level++; loadLevel(); }, 1600);
    }
    function power(p) {
      ctx.sfx("power"); ctx.haptic("success");
      score += 100;
      if (p.id === "wide") timers.wide = 14;
      else if (p.id === "laser") timers.laser = 11;
      else if (p.id === "slow") { timers.slow = 9; for (const b of balls) if (!b.stuck) { const s = Math.hypot(b.vx, b.vy), k = speed() / s; b.vx *= k; b.vy *= k; } }
      else if (p.id === "sticky") timers.sticky = 14;
      else if (p.id === "life") lives = Math.min(9, lives + 1);
      else if (p.id === "multi") {
        const src = balls.find((b) => !b.stuck) || balls[0];
        for (const da of [-0.5, 0.5]) {
          if (balls.length >= 8) break;
          const a = Math.atan2(src.vy || -1, src.vx) + da;
          balls.push({ x: src.x, y: src.y, vx: Math.cos(a) * speed(), vy: Math.sin(a) * speed(), stuck: false, off: 0 });
        }
        if (src.stuck) launch();
      }
      hud();
    }
    function loseBall() {
      lives--; ctx.sfx("lose"); ctx.haptic("error"); shake.add(10);
      hud();
      if (lives <= 0) { state = "over"; msg = "Out of orbs"; ctx.later(() => ctx.end({ score, detail: `Reached level ${level}` }), 1000); return; }
      timers = { wide: 0, laser: 0, slow: 0, sticky: 0 }; caps = [];
      serve(); state = "serve"; msg = "Get ready";
    }

    function stepBall(b, dt) {
      const steps = Math.ceil((Math.hypot(b.vx, b.vy) * dt) / (R * 0.8));
      const sdt = dt / steps;
      for (let s = 0; s < steps; s++) {
        b.x += b.vx * sdt; b.y += b.vy * sdt;
        if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx); ctx.sfx("bounce"); }
        if (b.x > W - R) { b.x = W - R; b.vx = -Math.abs(b.vx); ctx.sfx("bounce"); }
        if (b.y < R + 40) { b.y = R + 40; b.vy = Math.abs(b.vy); ctx.sfx("bounce"); }
        // paddle
        const pw = paddle.w;
        if (b.vy > 0 && b.y + R >= PY && b.y + R <= PY + 14 && b.x > paddle.x - pw / 2 - R && b.x < paddle.x + pw / 2 + R) {
          const off = clamp(b.x - paddle.x, -pw / 2, pw / 2);
          if (timers.sticky > 0) { b.stuck = true; b.off = off; b.vx = b.vy = 0; b.y = PY - R - 1; ctx.sfx("click"); state = "serve"; return; }
          const a = -Math.PI / 2 + (off / (pw / 2)) * 1.05;
          const sp = Math.min(speed() * 1.4, Math.hypot(b.vx, b.vy) * 1.01 + 2);
          b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp; b.y = PY - R;
          ctx.sfx("bounce", { pitch: 0.8 }); ctx.haptic("tap");
          continue;
        }
        // bricks
        for (const br of bricks) {
          const cx = clamp(b.x, br.x, br.x + BW), cy = clamp(b.y, br.y, br.y + BH);
          const dx = b.x - cx, dy = b.y - cy;
          if (dx * dx + dy * dy > R * R) continue;
          const pl = b.x + R - br.x, pr = br.x + BW - (b.x - R), pt = b.y + R - br.y, pb = br.y + BH - (b.y - R);
          const m = Math.min(pl, pr, pt, pb);
          if (m === pl) { b.x -= pl; b.vx = -Math.abs(b.vx); }
          else if (m === pr) { b.x += pr; b.vx = Math.abs(b.vx); }
          else if (m === pt) { b.y -= pt; b.vy = -Math.abs(b.vy); }
          else { b.y += pb; b.vy = Math.abs(b.vy); }
          hitBrick(br);
          break;
        }
        // avoid near-horizontal loops
        if (Math.abs(b.vy) < speed() * 0.22) { b.vy = Math.sign(b.vy || -1) * speed() * 0.22; }
      }
    }

    loadLevel();
    return {
      update(dt) {
        fx.update(dt); shake.update(dt);
        for (const k in timers) timers[k] = Math.max(0, timers[k] - dt);
        laserCd -= dt;
        const tw = timers.wide > 0 ? 136 : 84;
        paddle.w += (tw - paddle.w) * Math.min(1, dt * 10);
        const mv = (ctx.held("right") ? 1 : 0) - (ctx.held("left") ? 1 : 0);
        if (mv) { targetX = null; paddle.x += mv * 560 * dt; }
        else if (targetX != null) paddle.x += (targetX - paddle.x) * Math.min(1, dt * 18);
        paddle.x = clamp(paddle.x, paddle.w / 2, W - paddle.w / 2);
        for (const br of bricks) br.hit = Math.max(0, br.hit - dt);
        if (state === "over" || state === "clear") return;
        for (const b of balls) if (b.stuck) { b.x = paddle.x + b.off; b.y = PY - R - 1; }
        if (timers.laser > 0 && ctx.held("a") && laserCd <= 0 && !balls.some((b) => b.stuck)) fire();
        for (const b of balls) if (!b.stuck) stepBall(b, dt);
        for (let i = balls.length - 1; i >= 0; i--) if (balls[i].y > H + 20) balls.splice(i, 1);
        if (!balls.length && state !== "clear") { loseBall(); return; }
        for (let i = caps.length - 1; i >= 0; i--) {
          const c = caps[i]; c.y += 150 * dt;
          if (c.y > PY - 8 && c.y < PY + 16 && Math.abs(c.x - paddle.x) < paddle.w / 2 + 12) { caps.splice(i, 1); power(c.p); }
          else if (c.y > H) caps.splice(i, 1);
        }
        for (let i = lasers.length - 1; i >= 0; i--) {
          const l = lasers[i]; l.y -= 700 * dt;
          const br = bricks.find((b) => l.x > b.x && l.x < b.x + BW && l.y > b.y && l.y < b.y + BH);
          if (br) { lasers.splice(i, 1); hitBrick(br); } else if (l.y < 40) lasers.splice(i, 1);
        }
      },
      button(b, p, repeat) {
        if (repeat) return;
        if (b === "a" || b === "up") {
          if (balls.some((x) => x.stuck) && (state === "serve" || state === "play")) launch();
          else if (timers.laser > 0) fire();
        }
      },
      pointer(type, x, y) {
        if (type === "down" || type === "move") targetX = x;
        if (type === "up" && balls.some((b) => b.stuck) && (state === "serve" || state === "play")) launch();
      },
      draw(g) {
        const t = performance.now() / 1000;
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, "#0b1630"); bg.addColorStop(1, "#1d0b30");
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        g.strokeStyle = "rgba(120,170,255,.06)"; g.lineWidth = 1;
        for (let x = 0; x < W; x += 30) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x, H); g.stroke(); }
        g.fillStyle = "rgba(255,255,255,.04)"; g.fillRect(0, 0, W, 40);
        text(g, `LEVEL ${level}`, 12, 20, { size: 14, align: "left", color: "#8fb4ff" });
        text(g, String(score), W - 12, 20, { size: 16, align: "right", color: "#fff" });
        // active power-up timers
        let px = W / 2 - 60;
        for (const [k, c] of [["wide", "#5ce1ff"], ["laser", "#ff5c5c"], ["slow", "#7cff8a"], ["sticky", "#c08bff"]]) if (timers[k] > 0) { g.fillStyle = c; rr(g, px, 14, 26 * Math.min(1, timers[k] / 10) + 4, 10, 4).fill(); px += 36; }
        g.save(); shake.apply(g);
        for (const br of bricks) {
          const col = br.steel ? "#8892a6" : HC[br.hp] || "#fff";
          const grd = g.createLinearGradient(br.x, br.y, br.x, br.y + BH);
          grd.addColorStop(0, shade(col, 0.3)); grd.addColorStop(1, shade(col, -0.25));
          g.fillStyle = br.hit > 0 ? "#fff" : grd; rr(g, br.x, br.y, BW, BH, 4).fill();
          g.fillStyle = "rgba(255,255,255,.3)"; g.fillRect(br.x + 4, br.y + 3, BW - 8, 3);
          if (br.steel) { g.fillStyle = "rgba(0,0,0,.25)"; circle(g, br.x + 6, br.y + BH / 2, 2, "rgba(0,0,0,.35)"); circle(g, br.x + BW - 6, br.y + BH / 2, 2, "rgba(0,0,0,.35)"); }
          else if (br.max > 1 && br.hp < br.max) { g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(br.x + 10, br.y + 2); g.lineTo(br.x + 18, br.y + 10); g.lineTo(br.x + 14, br.y + 16); g.stroke(); }
          if (!br.steel && ctx.pal.shapes && br.hp > 1) for (let k = 0; k < br.hp; k++) circle(g, br.x + BW / 2 + (k - (br.hp - 1) / 2) * 8, br.y + BH / 2 + 2, 2.2, "rgba(0,0,0,.55)");
        }
        for (const c of caps) {
          g.fillStyle = c.p.c; rr(g, c.x - 16, c.y - 8, 32, 16, 8).fill();
          g.fillStyle = "rgba(255,255,255,.35)"; rr(g, c.x - 12, c.y - 6, 24, 4, 2).fill();
          text(g, c.p.label, c.x, c.y + 1, { size: 12, color: "#10131c", weight: 900 });
        }
        for (const l of lasers) { g.fillStyle = "#ff8080"; g.fillRect(l.x - 1.5, l.y - 8, 3, 16); }
        // paddle
        const pw = paddle.w, pxl = paddle.x - pw / 2;
        if (!ctx.lowFx) { g.fillStyle = "rgba(107,224,255,.15)"; rr(g, pxl - 6, PY - 6, pw + 12, 24, 12).fill(); }
        const pg = g.createLinearGradient(0, PY, 0, PY + 12);
        pg.addColorStop(0, timers.sticky > 0 ? "#e2c8ff" : "#bff3ff"); pg.addColorStop(1, timers.sticky > 0 ? "#8a52d6" : "#2a9fd0");
        g.fillStyle = pg; rr(g, pxl, PY, pw, 12, 6).fill();
        if (timers.laser > 0) { g.fillStyle = "#ff5c5c"; g.fillRect(pxl + 4, PY - 6, 6, 8); g.fillRect(pxl + pw - 10, PY - 6, 6, 8); }
        for (const b of balls) {
          if (!ctx.lowFx) { const gr = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, R * 3); gr.addColorStop(0, "rgba(255,255,255,.5)"); gr.addColorStop(1, "rgba(120,200,255,0)"); g.fillStyle = gr; g.fillRect(b.x - R * 3, b.y - R * 3, R * 6, R * 6); }
          circle(g, b.x, b.y, R, "#fff");
        }
        fx.draw(g);
        g.restore();
        if (msg) {
          text(g, msg, W / 2, H * 0.62, { size: 30, color: "#fff", shadow: "rgba(0,0,0,.6)" });
          if (state === "serve") text(g, "Space / tap to launch", W / 2, H * 0.62 + 34, { size: 15, color: "#9fb6e0", weight: 600 });
        }
      },
    };
    function fire() {
      if (laserCd > 0) return;
      laserCd = 0.28;
      lasers.push({ x: paddle.x - paddle.w / 2 + 7, y: PY - 6 }, { x: paddle.x + paddle.w / 2 - 7, y: PY - 6 });
      ctx.sfx("laser");
    }
  },
};
