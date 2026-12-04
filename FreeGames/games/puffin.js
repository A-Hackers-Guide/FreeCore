// Puffin Hop — one-button flyer between sea stacks. Seeded gaps (daily/challenge friendly).
import { particles, text, circle, TAU, rr } from "../lib/draw.js";
import { mem } from "../lib/data.js";

const W = 400, H = 640, SEA = 586, PX = 120, R = 15;

export default {
  size: [W, H],
  realtime: true,
  touch: "none",
  create(ctx) {
    const D = ctx.diff;
    const GAP = [200, 168, 140][D], SPEED = [140, 168, 200][D], SPACING = [250, 230, 215][D];
    const GRAV = 1450, FLAP = -430;
    const fx = particles(ctx.lowFx ? 60 : 300);
    const best = () => mem.stats.puffin?.best ?? 0;
    let y, vy, stacks, score, state, dist, wing, clouds, deadT;

    // seeded scenery shapes (far cliffs) so the look is stable
    const cliffs = Array.from({ length: 12 }, (_, i) => ({ x: i * 70, h: 40 + ctx.rng() * 70, w: 60 + ctx.rng() * 50 }));
    function reset() {
      y = H * 0.42; vy = 0; score = 0; dist = 0; wing = 0; state = "ready"; deadT = 0;
      stacks = [];
      for (let i = 0; i < 4; i++) addStack(W + 120 + i * SPACING);
      clouds = Array.from({ length: 6 }, () => ({ x: Math.random() * W, y: 40 + Math.random() * 200, s: 0.6 + Math.random() * 0.8 }));
      hud();
    }
    function addStack(x) {
      const margin = 70;
      const prev = stacks.length ? stacks[stacks.length - 1].gy : H * 0.42;
      let gy = margin + GAP / 2 + ctx.rng() * (SEA - margin * 2 - GAP);
      gy = Math.max(prev - 210, Math.min(prev + 210, gy)); // keep it fair
      stacks.push({ x, gy, w: 64, passed: false, seed: ctx.rng() });
    }
    const hud = () => ctx.hud({ Score: score, Best: Math.max(best(), score) });
    function flap() {
      if (state === "dead") return;
      if (state === "ready") state = "fly";
      vy = FLAP; wing = 1;
      ctx.sfx("hop");
      if (!ctx.lowFx) fx.burst(PX - 8, y + 6, { n: 3, color: "rgba(255,255,255,.8)", speed: 60, angle: Math.PI * 0.75, spread: 0.8, life: 0.35, size: 3 });
    }
    function die() {
      state = "dead"; deadT = 0;
      ctx.sfx("hit"); ctx.haptic("error");
      fx.burst(PX, y, { n: ctx.lowFx ? 8 : 24, color: ["#fff", "#1d2430", "#ff7a2f"], speed: 160, life: 0.8, gravity: 600 });
      ctx.later(() => ctx.end({ score, detail: score === 1 ? "1 gap" : `${score} gaps` }), 1100);
    }

    reset();
    return {
      update(dt) {
        fx.update(dt);
        wing = Math.max(0, wing - dt * 5);
        for (const c of clouds) { c.x -= SPEED * 0.15 * c.s * dt; if (c.x < -80) { c.x = W + 60; c.y = 40 + Math.random() * 200; } }
        if (state === "ready") { y = H * 0.42 + Math.sin(performance.now() / 300) * 8; dist += SPEED * 0.5 * dt; return; }
        vy += GRAV * dt; y += vy * dt;
        if (state === "dead") { if (y > SEA - R) { y = SEA - R; vy = 0; } return; }
        dist += SPEED * dt;
        for (const s of stacks) {
          s.x -= SPEED * dt;
          if (!s.passed && s.x + s.w < PX - R) { s.passed = true; score++; hud(); ctx.sfx("coin"); if (score === 25) ctx.badge("p25"); }
          // collision: circle vs two rects
          const hitRect = (x0, y0, x1, y1) => { const cx = Math.max(x0, Math.min(PX, x1)), cy = Math.max(y0, Math.min(y, y1)); return (PX - cx) ** 2 + (y - cy) ** 2 < (R - 2) ** 2; };
          if (hitRect(s.x, -100, s.x + s.w, s.gy - GAP / 2) || hitRect(s.x, s.gy + GAP / 2, s.x + s.w, H)) return die();
        }
        if (stacks[0].x + stacks[0].w < -10) { stacks.shift(); addStack(stacks[stacks.length - 1].x + SPACING); }
        if (y < R) { y = R; vy = Math.max(0, vy); }
        if (y > SEA - R + 4) die();
      },
      button(b, p, repeat) { if (!repeat && ["a", "b", "c", "up"].includes(b)) flap(); },
      pointer(type) { if (type === "down") flap(); },
      draw(g) {
        const t = performance.now() / 1000;
        // sky
        const sky = g.createLinearGradient(0, 0, 0, SEA);
        sky.addColorStop(0, "#5fc6e8"); sky.addColorStop(0.7, "#bdeaf5"); sky.addColorStop(1, "#ffe9c7");
        g.fillStyle = sky; g.fillRect(0, 0, W, SEA);
        circle(g, 320, 110, 34, "rgba(255,248,214,.9)");
        // clouds
        for (const c of clouds) {
          g.fillStyle = "rgba(255,255,255,.85)";
          g.beginPath(); g.ellipse(c.x, c.y, 34 * c.s, 13 * c.s, 0, 0, TAU); g.ellipse(c.x + 18 * c.s, c.y - 8 * c.s, 20 * c.s, 13 * c.s, 0, 0, TAU); g.ellipse(c.x - 16 * c.s, c.y - 4 * c.s, 16 * c.s, 10 * c.s, 0, 0, TAU); g.fill();
        }
        // far cliffs (slow parallax)
        g.fillStyle = "#8fb8c4";
        const off = (dist * 0.25) % 840;
        for (const c of cliffs) for (const k of [0, 840]) {
          const x = c.x - off + k;
          g.beginPath(); g.moveTo(x, SEA); g.lineTo(x + c.w * 0.2, SEA - c.h); g.lineTo(x + c.w * 0.8, SEA - c.h * 0.9); g.lineTo(x + c.w, SEA); g.fill();
        }
        // stacks
        for (const s of stacks) { stack(g, s.x, -10, s.w, s.gy - GAP / 2 + 10, s, true); stack(g, s.x, s.gy + GAP / 2, s.w, SEA - (s.gy + GAP / 2) + 30, s, false); }
        // sea with waves
        const sea = g.createLinearGradient(0, SEA, 0, H);
        sea.addColorStop(0, "#2a8fb5"); sea.addColorStop(1, "#0d4d6e");
        g.fillStyle = sea;
        g.beginPath(); g.moveTo(0, H);
        const woff = dist * 0.9;
        for (let x = 0; x <= W; x += 10) g.lineTo(x, SEA + Math.sin((x + woff) / 28 + t * 2) * 4);
        g.lineTo(W, H); g.fill();
        g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 2; g.beginPath();
        for (let x = 0; x <= W; x += 10) { const yy = SEA + Math.sin((x + woff) / 28 + t * 2) * 4; x ? g.lineTo(x, yy) : g.moveTo(x, yy); }
        g.stroke();
        // puffin
        puffinAt(g, PX, y, Math.max(-0.5, Math.min(1.2, vy / 600)), wing, state === "dead");
        fx.draw(g);
        text(g, String(score), W / 2, 70, { size: 54, color: "#fff", weight: 900, shadow: "rgba(0,0,0,.25)" });
        if (state === "ready") {
          g.fillStyle = "rgba(0,0,0,.28)"; rr(g, W / 2 - 130, H * 0.62 - 26, 260, 52, 26).fill();
          text(g, "Tap or press Space to flap", W / 2, H * 0.62, { size: 18, color: "#fff" });
        }
      },
    };

    function stack(g, x, y, w, h, s, top) {
      const gr = g.createLinearGradient(x, 0, x + w, 0);
      gr.addColorStop(0, "#6f7a86"); gr.addColorStop(0.5, "#8d97a2"); gr.addColorStop(1, "#56606b");
      g.fillStyle = gr; rr(g, x, y, w, h, 10).fill();
      g.strokeStyle = "rgba(40,48,58,.35)"; g.lineWidth = 2;
      for (let k = 1; k < 6; k++) { const yy = y + (h * k) / 6; g.beginPath(); g.moveTo(x + 6, yy + Math.sin(s.seed * 50 + k) * 4); g.lineTo(x + w - 6, yy + Math.cos(s.seed * 40 + k) * 4); g.stroke(); }
      // grassy / snowy cap at the gap edge
      g.fillStyle = top ? "#e8eef2" : "#7cc25a";
      const ey = top ? y + h - 10 : y;
      rr(g, x - 4, ey, w + 8, 12, 6).fill();
    }
    function puffinAt(g, x, y, tilt, wing, dead) {
      g.save(); g.translate(x, y); g.rotate(dead ? 1.4 : tilt * 0.6);
      g.fillStyle = "#1d2430"; g.beginPath(); g.ellipse(0, 0, R + 2, R, 0, 0, TAU); g.fill();
      g.fillStyle = "#fff"; g.beginPath(); g.ellipse(3, 4, R - 4, R - 5, 0, 0, TAU); g.fill();
      g.fillStyle = "#e9edf1"; g.beginPath(); g.ellipse(5, -5, 7, 6, 0, 0, TAU); g.fill();
      // eye
      circle(g, 7, -6, 2.6, "#fff"); circle(g, 7.6, -6, 1.4, "#111");
      // beak
      g.fillStyle = "#ff7a2f"; g.beginPath(); g.moveTo(12, -6); g.lineTo(24, -1); g.lineTo(12, 4); g.closePath(); g.fill();
      g.fillStyle = "#ffcf3f"; g.beginPath(); g.moveTo(12, -6); g.lineTo(17, -3); g.lineTo(12, 0); g.fill();
      // wing
      g.fillStyle = "#2c3644";
      g.beginPath(); g.ellipse(-4, wing > 0 ? -6 : 2, 10, 5, wing > 0 ? -0.9 : 0.3, 0, TAU); g.fill();
      // feet
      g.fillStyle = "#ff7a2f"; g.fillRect(-6, R - 3, 5, 4); g.fillRect(1, R - 3, 5, 4);
      g.restore();
    }
  },
};
