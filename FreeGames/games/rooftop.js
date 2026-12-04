// Rooftop Run — endless runner over a neon city. Jump (hold = higher), slide under signs.
import { particles, shaker, text, rr, circle, clamp } from "../lib/draw.js";
import { mem } from "../lib/data.js";

const GRAV = 2300, JUMP = 760, STAND = 46, SLIDE = 22, PW = 22;

export default {
  size: (aspect) => (aspect < 0.9 ? [480, 680] : [800, 450]),
  realtime: true,
  touch: "+ab",
  labels: { a: "Jump", b: "Slide" },
  create(ctx) {
    const W = ctx.W, H = ctx.H, PX = W < 600 ? 100 : 170, OY = H - 450;
    const rng = ctx.rng;
    const startV = [230, 270, 310][ctx.diff], maxV = [520, 620, 720][ctx.diff];
    const fx = particles(ctx.lowFx ? 60 : 300), shake = shaker();
    const best = () => mem.stats.rooftop?.best ?? 0;
    let v = startV, dist = 0, sparks = 0, roofs = [], items = [], state = "ready", t = 0;
    const pl = { y: 0, vy: 0, ground: true, coyote: 0, buffer: 0, hold: 0, slide: false, dead: false, run: 0 };
    let pJump = false, pSlide = false, kmBadge = false;

    // Parallax skyline layers (generated once, tiled).
    const layers = [0.15, 0.35, 0.6].map((speed, li) => {
      const bs = []; let x = 0;
      while (x < W * 2) { const w = 40 + rng() * 70 + li * 10; const h = 80 + rng() * (120 + li * 50); bs.push({ x, w, h, win: rng() }); x += w + 4 + rng() * 10; }
      return { speed, bs, span: x, off: 0, color: ["#1b1340", "#241650", "#2e1a5e"][li] };
    });

    function addRoof(x, y, w) {
      const r = { x, y, w };
      roofs.push(r);
      // obstacles + sparks
      if (w > 260 && dist > 150) {
        const n = w > 520 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const ox = x + 120 + (i + rng() * 0.6) * ((w - 220) / n);
          if (rng() < 0.55) items.push({ kind: "crate", x: ox, y: y - 34, w: 34, h: 34 });
          else items.push({ kind: "sign", x: ox, y: y - STAND - 52, w: 70, h: 30, hue: rng() < 0.5 ? "#ff4fa3" : "#38e1ff", label: ["OPEN", "NOODLE", "24/7", "ARCADE", "TAXI"][rng.int(5)] });
        }
      }
      const sc = 3 + rng.int(5), arc = rng() < 0.4;
      for (let i = 0; i < sc; i++) items.push({ kind: "spark", x: x + 60 + i * 34, y: y - 40 - (arc ? Math.sin((i / (sc - 1 || 1)) * Math.PI) * 70 : 0), got: false });
    }
    function genUntil(edge) {
      while (true) {
        const last = roofs[roofs.length - 1];
        if (last.x + last.w > edge) break;
        const gapMax = Math.min(260, v * 0.5);
        const gap = 70 + rng() * (gapMax - 70);
        const y = clamp(last.y + (rng() - 0.55) * 120, 250 + OY, 380 + OY);
        const yy = Math.max(y, last.y - 70);
        addRoof(last.x + last.w + gap, yy, 220 + rng() * 420);
      }
    }
    roofs.push({ x: -50, y: 330 + OY, w: 900 });
    genUntil(W * 2);
    pl.y = 330 + OY;

    const hgt = () => (pl.slide ? SLIDE : STAND);
    const hud = () => ctx.hud({ Score: score(), Best: Math.max(best(), score()), Distance: Math.floor(dist / 40) + " m" });
    const score = () => Math.floor(dist / 40) + sparks * 25;
    function die(why) {
      if (pl.dead) return;
      pl.dead = true; state = "dead"; shake.add(12);
      ctx.sfx("explode"); ctx.haptic("error");
      fx.burst(PX, pl.y - 20, { n: ctx.lowFx ? 10 : 30, color: ["#ff7ab6", "#fff", "#38e1ff"], speed: 260, gravity: 600, life: 0.9, size: 4 });
      ctx.later(() => ctx.end({ score: score(), detail: `${Math.floor(dist / 40)} m · ${sparks} sparks · ${why}` }), 1100);
    }
    const jumpHeld = () => ctx.held("a") || ctx.held("up") || pJump;
    const slideHeld = () => ctx.held("down") || ctx.held("b") || pSlide;
    function tryJump() { pl.buffer = 0.13; if (state === "ready") state = "play"; }

    hud();
    return {
      update(dt) {
        t += dt;
        fx.update(dt); shake.update(dt);
        if (state !== "play") return;
        v = Math.min(maxV, v + dt * 7);
        const dx = v * dt;
        dist += dx;
        for (const r of roofs) r.x -= dx;
        for (const it of items) it.x -= dx;
        for (const l of layers) l.off = (l.off + dx * l.speed) % l.span;
        roofs = roofs.filter((r) => r.x + r.w > -100);
        items = items.filter((i) => i.x + (i.w || 10) > -100);
        genUntil(W * 1.6);
        // player physics
        pl.coyote -= dt; pl.buffer -= dt;
        pl.slide = slideHeld() && pl.ground;
        if (pl.buffer > 0 && (pl.ground || pl.coyote > 0)) { pl.vy = -JUMP; pl.ground = false; pl.coyote = 0; pl.buffer = 0; pl.hold = 0.24; ctx.sfx("jump"); }
        const g = !pl.ground && pl.vy < 0 && jumpHeld() && pl.hold > 0 ? GRAV * 0.42 : slideHeld() && !pl.ground ? GRAV * 1.8 : GRAV;
        pl.hold -= dt;
        const prevY = pl.y;
        pl.vy += g * dt; pl.y += pl.vy * dt;
        const under = roofs.find((r) => PX + PW / 2 > r.x && PX - PW / 2 < r.x + r.w);
        const wasGround = pl.ground;
        pl.ground = false;
        if (under && pl.vy >= 0 && prevY <= under.y + 2 && pl.y >= under.y) { pl.y = under.y; pl.vy = 0; pl.ground = true; if (!wasGround) { ctx.sfx("thud", { pitch: 1.5 }); if (!ctx.lowFx) fx.burst(PX, pl.y, { n: 6, color: "#b9a6ff", speed: 80, angle: -Math.PI / 2, spread: 2.4, life: 0.3 }); } }
        else if (under && pl.y > under.y + 6) return die("hit a wall");
        if (wasGround && !pl.ground && pl.vy >= 0) pl.coyote = 0.09;
        if (pl.y > H + 60) return die("fell between buildings");
        pl.run += dt * v / 40;
        // obstacles
        const top = pl.y - hgt();
        for (const it of items) {
          if (it.kind === "spark") {
            if (!it.got && Math.abs(it.x - PX) < 18 && it.y > top - 14 && it.y < pl.y + 10) { it.got = true; sparks++; ctx.sfx("coin", { pitch: 1 + (sparks % 5) * 0.06 }); if (!ctx.lowFx) fx.burst(it.x, it.y, { n: 8, color: "#fff47a", speed: 120, life: 0.4 }); }
          } else if (PX + PW / 2 > it.x + 3 && PX - PW / 2 < it.x + it.w - 3 && pl.y > it.y + 3 && top < it.y + it.h - 2) {
            if (it.kind === "crate" && pl.vy > 0 && pl.y - pl.vy * dt <= it.y + 4) { pl.y = it.y; pl.vy = 0; pl.ground = true; continue; }
            return die(it.kind === "sign" ? "hit a sign" : "tripped on a crate");
          }
        }
        if (dist / 40 >= 1000 && !kmBadge) { kmBadge = true; ctx.badge("k1"); }
        hud();
      },
      button(b, p, repeat) {
        if (repeat) return;
        if (b === "a" || b === "up") tryJump();
        if ((b === "down" || b === "b") && state === "ready") state = "play";
      },
      pointer(type, x) {
        if (type === "down") { if (x < W * 0.35) { pSlide = true; if (state === "ready") state = "play"; } else { pJump = true; tryJump(); } }
        if (type === "up") { pJump = false; pSlide = false; }
      },
      draw(g) {
        const sky = g.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, "#130a33"); sky.addColorStop(0.6, "#3a1764"); sky.addColorStop(1, "#ff6fa8");
        g.fillStyle = sky; g.fillRect(0, 0, W, H);
        circle(g, W * 0.8, 110, 46, "rgba(255,190,220,.25)"); circle(g, W * 0.8, 110, 34, "#ffd6e8");
        for (const [li, l] of layers.entries()) {
          for (const b of l.bs) for (const rep of [0, l.span]) {
            const x = b.x - l.off + rep;
            if (x > W || x + b.w < 0) continue;
            const by = H - b.h - 40 + li * 30;
            g.fillStyle = l.color; g.fillRect(x, by, b.w, H - by);
            if (li > 0 && !ctx.lowFx) { g.fillStyle = b.win > 0.5 ? "rgba(255,220,120,.35)" : "rgba(120,220,255,.25)"; for (let wy = by + 10; wy < H - 20; wy += 18) for (let wx = x + 6; wx < x + b.w - 8; wx += 14) if (((wx * 7 + wy * 3) | 0) % 5 < 2) g.fillRect(wx, wy, 6, 8); }
          }
        }
        g.save(); shake.apply(g);
        for (const r of roofs) {
          g.fillStyle = "#0c0820"; g.fillRect(r.x, r.y, r.w, H - r.y + 20);
          g.fillStyle = "#4b2f8f"; g.fillRect(r.x, r.y, r.w, 6);
          g.fillStyle = "#ff4fa3"; g.fillRect(r.x, r.y, r.w, 2);
          if (!ctx.lowFx) { g.fillStyle = "rgba(255,200,120,.18)"; for (let wy = r.y + 30; wy < H; wy += 30) for (let wx = r.x + 16; wx < r.x + r.w - 20; wx += 36) g.fillRect(wx, wy, 14, 12); }
        }
        const tt = performance.now() / 1000;
        for (const it of items) {
          if (it.kind === "spark") { if (!it.got) { const s = 7 + Math.sin(tt * 8 + it.x) * 1.5; g.fillStyle = "#fff47a"; g.beginPath(); g.moveTo(it.x, it.y - s); g.lineTo(it.x + s * 0.6, it.y); g.lineTo(it.x, it.y + s); g.lineTo(it.x - s * 0.6, it.y); g.fill(); } }
          else if (it.kind === "crate") { g.fillStyle = "#6b4a8f"; rr(g, it.x, it.y, it.w, it.h, 3).fill(); g.strokeStyle = "#a07ad0"; g.lineWidth = 2; g.strokeRect(it.x + 4, it.y + 4, it.w - 8, it.h - 8); g.beginPath(); g.moveTo(it.x + 4, it.y + 4); g.lineTo(it.x + it.w - 4, it.y + it.h - 4); g.stroke(); }
          else { g.strokeStyle = "#888"; g.lineWidth = 2; g.beginPath(); g.moveTo(it.x + 10, it.y); g.lineTo(it.x + 10, 0); g.moveTo(it.x + it.w - 10, it.y); g.lineTo(it.x + it.w - 10, 0); g.stroke(); g.fillStyle = "#14102a"; rr(g, it.x, it.y, it.w, it.h, 5).fill(); g.strokeStyle = it.hue; g.lineWidth = 2.5; rr(g, it.x + 2, it.y + 2, it.w - 4, it.h - 4, 4).stroke(); text(g, it.label, it.x + it.w / 2, it.y + it.h / 2 + 1, { size: 12, color: it.hue, weight: 900 }); }
        }
        // runner
        if (!pl.dead) {
          const x = PX, y = pl.y, h = hgt(), ph = pl.run * 2.2;
          g.strokeStyle = "#fff"; g.lineCap = "round"; g.lineWidth = 5;
          if (pl.slide) {
            circle(g, x + 12, y - 16, 7, "#fff");
            g.beginPath(); g.moveTo(x + 6, y - 12); g.lineTo(x - 12, y - 6); g.lineTo(x - 22, y - 2); g.moveTo(x - 4, y - 8); g.lineTo(x + 18, y - 2); g.stroke();
          } else {
            const air = !pl.ground;
            circle(g, x + 3, y - h + 6, 8, "#fff");
            g.beginPath(); g.moveTo(x, y - h + 15); g.lineTo(x - 2, y - 18);
            const l1 = air ? 0.9 : Math.sin(ph), l2 = air ? -0.5 : -Math.sin(ph);
            g.moveTo(x - 2, y - 18); g.lineTo(x - 2 + l1 * 10, y - 8); g.lineTo(x - 2 + l1 * 12, y);
            g.moveTo(x - 2, y - 18); g.lineTo(x - 2 + l2 * 10, y - 8); g.lineTo(x - 2 + l2 * 12, y);
            g.moveTo(x, y - h + 18); g.lineTo(x + l2 * 12, y - h + 28); g.moveTo(x, y - h + 18); g.lineTo(x + l1 * 12, y - h + 28);
            g.stroke();
            // scarf
            g.strokeStyle = "#38e1ff"; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y - h + 13); g.quadraticCurveTo(x - 12, y - h + 10 + Math.sin(tt * 14) * 3, x - 22, y - h + 14 + Math.sin(tt * 14 + 1) * 4); g.stroke();
          }
        }
        fx.draw(g);
        g.restore();
        text(g, `${Math.floor(dist / 40)} m`, 16, 24, { size: 18, align: "left", color: "#fff" });
        text(g, `✦ ${sparks}`, W - 16, 24, { size: 18, align: "right", color: "#fff47a" });
        if (state === "ready") {
          g.fillStyle = "rgba(0,0,0,.45)"; g.fillRect(0, H / 2 - 50, W, 100);
          text(g, "Press Jump to run", W / 2, H / 2 - 12, { size: 30, color: "#fff" });
          text(g, W < 600 ? "Tap right: jump · tap left: slide" : "Space / ↑ / tap right: jump (hold = higher)   ↓ / tap left: slide", W / 2, H / 2 + 24, { size: 15, color: "#d7c8ff", weight: 600 });
        }
      },
    };
  },
};
