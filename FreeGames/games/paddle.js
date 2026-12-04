// Paddle Duel — two-paddle tennis with spin. vs computer or 2-player split versus. First to 7.
import { particles, text, circle, rr, shaker } from "../lib/draw.js";

const W = 800, H = 480, PW = 14, PH = 84, MARGIN = 30, BR = 8, TARGET = 7;

export default {
  size: [W, H],
  realtime: true,
  touch: "ud",
  create(ctx) {
    const versus = !!ctx.modeDef.split;
    // Side colours follow the colour-blind palette (standard keeps the original cyan / pink).
    const colors = ctx.pal.id === "standard" ? ["#7ffff0", "#ff9ad5"] : [ctx.pal.players[0], ctx.pal.players[1]];
    const D = ctx.diff;
    const AI = { speed: [250, 360, 500][D], react: [0.22, 0.12, 0.05][D], err: [55, 28, 10][D] };
    const fx = particles(ctx.lowFx ? 60 : 300), shake = shaker();
    const pads = [{ x: MARGIN, y: H / 2, vy: 0, target: null }, { x: W - MARGIN - PW, y: H / 2, vy: 0, target: null }];
    const score = [0, 0];
    let ball, state = "serve", timer = 1.2, server = 0, rally = 0, aiTimer = 0, aiAim = H / 2, trail = [], over = false;
    const names = versus ? ["Player 1", "Player 2"] : ["You", "Computer"];
    const hud = () => ctx.hud({ [names[0]]: score[0], "First to": TARGET, [names[1]]: score[1] });

    function serve() {
      const dir = server === 0 ? 1 : -1;
      const a = (ctx.rng() - 0.5) * 0.7;
      ball = { x: W / 2, y: H / 2, vx: Math.cos(a) * 360 * dir, vy: Math.sin(a) * 360, spin: 0 };
      rally = 0; trail = []; state = "play";
      ctx.sfx("select");
    }
    function point(p) {
      score[p]++; hud();
      shake.add(8);
      fx.burst(ball.x < W / 2 ? 4 : W - 4, ball.y, { n: ctx.lowFx ? 10 : 30, color: ["#7ff", "#fff"], speed: 220, life: 0.7 });
      ctx.sfx(versus || p === 0 ? "coin" : "error"); ctx.haptic(p === 0 || versus ? "success" : "warn");
      server = p; // next serve travels away from the scorer, toward the player who lost the point
      if (score[p] >= TARGET) {
        over = true; state = "done";
        ctx.later(() => {
          if (versus) ctx.end({ title: `${names[p]} wins!`, detail: `${score[0]} – ${score[1]}` });
          else ctx.end({ won: p === 0, title: p === 0 ? "You win!" : "The computer wins", detail: `${score[0]} – ${score[1]}` });
        }, 900);
      } else { state = "serve"; timer = 1.1; }
    }
    function movePad(i, dt) {
      const p = pads[i];
      const prevY = p.y;
      const human = versus || i === 0;
      if (human) {
        const dir = (ctx.held("down", versus ? i : 0) ? 1 : 0) - (ctx.held("up", versus ? i : 0) ? 1 : 0);
        if (dir) { p.target = null; p.y += dir * 470 * dt; }
        else if (p.target != null) { const d = p.target - p.y; p.y += Math.sign(d) * Math.min(Math.abs(d), 900 * dt); }
      } else {
        aiTimer -= dt;
        if (aiTimer <= 0) {
          aiTimer = AI.react;
          if (ball && ball.vx > 0) {
            // predict the y where the ball reaches the paddle, with bounces
            let t = (p.x - ball.x) / ball.vx, y = ball.y + ball.vy * t;
            const span = H - BR * 2;
            y -= BR; y = ((y % (2 * span)) + 2 * span) % (2 * span); if (y > span) y = 2 * span - y; y += BR;
            aiAim = y + (ctx.rng() - 0.5) * 2 * AI.err;
          } else aiAim = H / 2 + (ball ? (ball.y - H / 2) * 0.3 : 0);
        }
        const d = aiAim - p.y;
        p.y += Math.sign(d) * Math.min(Math.abs(d), AI.speed * dt);
      }
      p.y = Math.max(PH / 2, Math.min(H - PH / 2, p.y));
      p.vy = (p.y - prevY) / Math.max(dt, 1e-4);
    }

    hud();
    return {
      update(dt) {
        fx.update(dt); shake.update(dt);
        movePad(0, dt); movePad(1, dt);
        if (state === "serve") { timer -= dt; if (timer <= 0) serve(); return; }
        if (state !== "play") return;
        const steps = 3, h = dt / steps;
        for (let s = 0; s < steps; s++) {
          ball.vy += ball.spin * h * 60; ball.spin *= Math.pow(0.4, h);
          ball.x += ball.vx * h; ball.y += ball.vy * h;
          if (ball.y < BR) { ball.y = BR; ball.vy = Math.abs(ball.vy); ctx.sfx("bounce", { pitch: 0.8 }); }
          if (ball.y > H - BR) { ball.y = H - BR; ball.vy = -Math.abs(ball.vy); ctx.sfx("bounce", { pitch: 0.8 }); }
          for (let i = 0; i < 2; i++) {
            const p = pads[i];
            const towards = i === 0 ? ball.vx < 0 : ball.vx > 0;
            if (!towards) continue;
            if (ball.x + BR > p.x && ball.x - BR < p.x + PW && Math.abs(ball.y - p.y) < PH / 2 + BR) {
              rally++;
              const off = (ball.y - p.y) / (PH / 2); // -1..1
              const speed = Math.min(900, Math.hypot(ball.vx, ball.vy) * 1.06 + 8);
              const ang = off * 0.95;
              ball.vx = Math.cos(ang) * speed * (i === 0 ? 1 : -1);
              ball.vy = Math.sin(ang) * speed + p.vy * 0.18;
              ball.spin = p.vy * 0.012;
              ball.x = i === 0 ? p.x + PW + BR : p.x - BR;
              ctx.sfx("hit", { pitch: 1 + Math.min(0.6, rally * 0.03) }); ctx.haptic("tap");
              fx.burst(ball.x, ball.y, { n: ctx.lowFx ? 4 : 12, color: ctx.pal.id === "standard" ? (i === 0 ? "#7ff" : "#ff9ad5") : colors[i], speed: 160, angle: i === 0 ? 0 : Math.PI, spread: 1.6, life: 0.4 });
            }
          }
          if (ball.x < -BR * 2) { point(1); break; }
          if (ball.x > W + BR * 2) { point(0); break; }
        }
        if (ball) { trail.push([ball.x, ball.y]); if (trail.length > (ctx.lowFx ? 4 : 12)) trail.shift(); }
      },
      pointer(type, x, y, e) {
        if (type === "up") return;
        if (type === "move" && !(e.buttons || e.pointerType === "touch")) return;
        const i = versus ? (x < W / 2 ? 0 : 1) : 0;
        pads[i].target = y;
      },
      draw(g) {
        g.fillStyle = "#04201f"; g.fillRect(0, 0, W, H);
        g.save(); shake.apply(g);
        const gr = g.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, W * 0.6);
        gr.addColorStop(0, "#0b3b39"); gr.addColorStop(1, "#021413");
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
        g.strokeStyle = "rgba(255,255,255,.18)"; g.lineWidth = 3; g.setLineDash([12, 12]);
        g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke(); g.setLineDash([]);
        g.strokeStyle = "rgba(255,255,255,.08)"; g.beginPath(); g.arc(W / 2, H / 2, 60, 0, Math.PI * 2); g.stroke();
        text(g, String(score[0]), W / 2 - 70, 64, { size: 64, color: "rgba(255,255,255,.22)", weight: 900 });
        text(g, String(score[1]), W / 2 + 70, 64, { size: 64, color: "rgba(255,255,255,.22)", weight: 900 });
        pads.forEach((p, i) => {
          if (!ctx.lowFx) { g.shadowBlur = 16; g.shadowColor = colors[i]; }
          g.fillStyle = colors[i]; rr(g, p.x, p.y - PH / 2, PW, PH, 6).fill();
          g.shadowBlur = 0;
        });
        if (ball && state === "play") {
          trail.forEach(([x, y], i) => { g.globalAlpha = (i / trail.length) * 0.35; circle(g, x, y, BR * (i / trail.length), "#bffff8"); });
          g.globalAlpha = 1;
          if (!ctx.lowFx) { g.shadowBlur = 18; g.shadowColor = "#fff"; }
          circle(g, ball.x, ball.y, BR, "#fff");
          g.shadowBlur = 0;
        }
        fx.draw(g);
        g.restore();
        if (state === "serve" && !over) {
          const t = Math.ceil(timer * 2) / 2;
          text(g, score[0] + score[1] === 0 ? "Get ready" : "Serve", W / 2, H / 2 + 100, { size: 22, color: "#d9fffb" });
          if (versus && score[0] + score[1] === 0) { text(g, "P1: W / S", W * 0.25, H - 30, { size: 16, color: colors[0] }); text(g, "P2: ↑ / ↓", W * 0.75, H - 30, { size: 16, color: colors[1] }); }
        }
      },
    };
  },
};
