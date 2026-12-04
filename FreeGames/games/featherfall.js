// Featherfall — steer a tiny lander onto the pads of ever-heavier moons. Three landers per game.
import { config, terrain, newLander, step, touching, classify, gauges, landScore, groundUnder, CRASH_TEXT, HALF, FEET } from "../logic/featherfall.js";
import { mulberry32 } from "../lib/rng.js";
import { particles, shaker, text, fillRR, circle, TAU } from "../lib/draw.js";

export default {
  // Landscape on wide screens; on phones a taller world so the moon fills the screen.
  size: (aspect) => (aspect >= 1 ? [Math.round(600 * Math.min(2, Math.max(1.2, aspect))), 600] : [600, Math.round(Math.min(1150, Math.max(760, 600 / aspect)))]),
  realtime: true,
  touch: "lr+a",
  labels: { a: "Thrust" },
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H;
    const fx = particles(ctx.lowFx ? 80 : 400);
    const shake = shaker();
    let score = saved?.score ?? 0, moon = saved?.moon ?? 1, landers = saved?.landers ?? 3;
    let terr, cfg, s, state = "fly", stateT = 0, ptrThrust = false, lastResult = null, stars, flame = 0, fuelWarned = false;
    const moonSeed = () => (ctx.seed ^ Math.imul(moon, 7919)) >>> 0;

    function startMoon(fresh) {
      cfg = config(ctx.diff, moon);
      terr = terrain(moonSeed(), moon, W, H, ctx.diff);
      const r = mulberry32(moonSeed() ^ landers);
      s = newLander(terr, r);
      s.x = Math.max(s.x, 280); // start clear of the gauge panel (top left) so the lander is always visible
      s.fuel = cfg.fuel;
      state = "fly"; stateT = 0; fuelWarned = false;
      const sr = mulberry32(moonSeed() + 1);
      stars = Array.from({ length: 70 }, () => [sr() * W, sr() * H * 0.6, sr() * 1.4 + 0.3]);
      hud();
      if (fresh) ctx.announce(`Moon ${moon}. ${terr.pads.length} landing pads. Gravity ${cfg.grav.toFixed(0)}.`);
      ctx.save();
    }
    function hud() { ctx.hud({ Score: score, Moon: moon, Fuel: Math.round((s ? s.fuel / cfg.fuel : 1) * 100) + "%", Landers: landers }); }

    function land(res) {
      const pts = landScore(res.pad.mult, s.fuel, moon);
      score += pts;
      state = "landed"; stateT = 0; lastResult = { ok: true, mult: res.pad.mult, pts };
      s.vx = 0; s.vy = 0; s.y = res.pad.y - FEET;
      ctx.sfx("win"); ctx.haptic("success");
      if (!ctx.lowFx) fx.burst(s.x, s.y + FEET, { n: 14, color: ["#ffffff", ctx.pal.good], speed: 80, life: 0.7, angle: -Math.PI / 2, spread: Math.PI });
      if (res.pad.mult === 5) ctx.badge("x5");
      if (Math.abs(lastVy) < cfg.vy / 3) ctx.badge("feather");
      ctx.announce(`Landed on the times ${res.pad.mult} pad. Plus ${pts}. Score ${score}.`);
      hud();
    }
    let lastVy = 0;
    function crash(res) {
      state = "crash"; stateT = 0; lastResult = { ok: false, why: CRASH_TEXT[res.result] };
      landers--;
      ctx.sfx("explode"); ctx.haptic("error");
      shake.add(10);
      fx.burst(s.x, s.y, { n: ctx.lowFx ? 14 : 40, color: ["#ffb347", "#ff6a3d", "#dfe6ff", "#888"], speed: 180, life: 1, gravity: cfg.grav * 3, size: 4 });
      ctx.announce(`Crashed: ${lastResult.why}. ${landers ? landers + (landers === 1 ? " lander" : " landers") + " left." : "No landers left."}`, { assertive: true });
      hud();
    }

    startMoon(true);

    const held = (b) => ctx.held(b) || ctx.held(b, 1);
    return {
      update(dt) {
        fx.update(dt); shake.update(dt);
        stateT += dt;
        if (state === "fly") {
          const inp = { left: held("left"), right: held("right"), thrust: held("up") || held("a") || ptrThrust, level: held("down") };
          lastVy = s.vy;
          step(s, inp, dt, cfg);
          flame = s.thrusting ? Math.min(1, flame + dt * 8) : Math.max(0, flame - dt * 10);
          if (s.thrusting && !ctx.lowFx && Math.random() < 0.6) fx.burst(s.x - Math.sin(s.angle) * 14, s.y + Math.cos(s.angle) * 14, { n: 1, color: ["#ffb347", "#ffd27a"], speed: 60, life: 0.35, angle: s.angle + Math.PI / 2, spread: 0.5, size: 3 });
          if (s.thrusting && Math.random() < dt * 20) hud();
          if (!fuelWarned && s.fuel < cfg.fuel * 0.15) { fuelWarned = true; ctx.sfx("tick"); ctx.announce("Fuel low"); }
          if (touching(s, terr)) { const r = classify(s, terr, cfg); r.result === "safe" ? land(r) : crash(r); }
        } else if (state === "landed" && stateT > 2.2) {
          moon++;
          if (moon === 5) ctx.badge("moon5");
          startMoon(true);
        } else if (state === "crash" && stateT > 2.2) {
          if (landers <= 0) { state = "over"; ctx.end({ score, detail: `Reached moon ${moon}` }); }
          else startMoon(false);
        }
      },
      button(b, p, repeat) {
        if (state === "landed" && b === "a" && !repeat && stateT > 0.6) stateT = 9;
      },
      pointer(type, x) {
        if (type === "down") { if (state === "landed" && stateT > 0.6) { stateT = 9; return; } ptrThrust = x > W / 2; }
        else if (type === "up") ptrThrust = false;
      },
      pause() { ptrThrust = false; },
      // Saved between landers: resume restarts the current moon.
      serialize: () => ({ score, moon, landers }),
      get debug() { return { s, terr, cfg, state, score, moon, landers }; },
      draw(g) {
        g.save();
        shake.apply(g);
        const sky = g.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, "#05061a"); sky.addColorStop(1, "#1b2050");
        g.fillStyle = sky; g.fillRect(-20, -20, W + 40, H + 40);
        for (const [x, y, r] of stars) circle(g, x, y, r, "rgba(255,255,255,.8)");
        circle(g, W * 0.82, H * 0.12, 30, "rgba(255,233,168,.85)");
        // ground
        g.beginPath(); g.moveTo(0, H + 20);
        for (const [x, y] of terr.pts) g.lineTo(x, y);
        g.lineTo(W, H + 20); g.closePath();
        const gr = g.createLinearGradient(0, H * 0.45, 0, H); gr.addColorStop(0, "#7a7f9c"); gr.addColorStop(1, "#3a3d52");
        g.fillStyle = gr; g.fill();
        g.strokeStyle = "#b8bdd8"; g.lineWidth = 2; g.stroke();
        // pads (text label + shape, colour is only a hint)
        for (const p of terr.pads) {
          fillRR(g, p.x0, p.y - 3, p.x1 - p.x0, 7, 3, ctx.pal.good);
          for (let x = p.x0 + 4; x < p.x1; x += 12) circle(g, x, p.y - 6, 2, "#ffffff");
          text(g, "×" + p.mult, (p.x0 + p.x1) / 2, p.y + 18, { size: 16, color: "#ffffff", shadow: "rgba(0,0,0,.6)" });
        }
        fx.draw(g);
        if (state !== "crash" && state !== "over") drawLander(g);
        g.restore();
        drawGauges(g);
        if (state === "landed" || state === "crash") {
          const msg = state === "landed" ? `Landed! ×${lastResult.mult}  +${lastResult.pts}` : `Crashed: ${lastResult.why}`;
          fillRR(g, W / 2 - 220, H * 0.3 - 34, 440, 68, 16, "rgba(0,0,0,.55)");
          text(g, msg, W / 2, H * 0.3, { size: 26, color: state === "landed" ? "#ffffff" : "#ffd0c0" });
        }
      },
    };

    function drawLander(g) {
      g.save();
      g.translate(s.x, s.y); g.rotate(s.angle);
      if (flame > 0) {
        const fl = 10 + flame * (14 + (ctx.reducedMotion ? 0 : Math.random() * 8));
        g.fillStyle = "#ffb347"; g.beginPath(); g.moveTo(-5, 8); g.lineTo(0, 8 + fl); g.lineTo(5, 8); g.closePath(); g.fill();
        g.fillStyle = "#fff3c4"; g.beginPath(); g.moveTo(-2.5, 8); g.lineTo(0, 8 + fl * 0.55); g.lineTo(2.5, 8); g.closePath(); g.fill();
      }
      g.strokeStyle = "#dfe6ff"; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(-8, 5); g.lineTo(-HALF, FEET); g.moveTo(8, 5); g.lineTo(HALF, FEET); g.stroke();
      g.beginPath(); g.moveTo(-HALF - 3, FEET); g.lineTo(-HALF + 3, FEET); g.moveTo(HALF - 3, FEET); g.lineTo(HALF + 3, FEET); g.stroke();
      g.fillStyle = "#c9d2f2"; g.beginPath(); g.moveTo(-10, 8); g.lineTo(10, 8); g.lineTo(7, -1); g.lineTo(-7, -1); g.closePath(); g.fill();
      circle(g, 0, -7, 8, "#9fb4ff"); g.strokeStyle = "#dfe6ff"; g.beginPath(); g.arc(0, -7, 8, 0, TAU); g.stroke();
      circle(g, 2.5, -9, 2.6, "rgba(255,255,255,.7)");
      g.restore();
    }
    function mark(g, x, y, ok) {
      g.save(); g.lineWidth = 3.5; g.lineCap = "round"; g.strokeStyle = ok ? ctx.pal.good : ctx.pal.bad;
      g.beginPath();
      if (ok) { g.moveTo(x - 7, y); g.lineTo(x - 2, y + 5); g.lineTo(x + 7, y - 6); }
      else { g.moveTo(x - 6, y - 6); g.lineTo(x + 6, y + 6); g.moveTo(x + 6, y - 6); g.lineTo(x - 6, y + 6); }
      g.stroke(); g.restore();
    }
    function drawGauges(g) {
      const gs = gauges(s, cfg);
      const alt = Math.max(0, Math.round(groundUnder(terr, s.x) - (s.y + FEET)));
      const rows = [["Fall", gs.vy, Math.round(s.vy)], ["Drift", gs.vx, Math.round(s.vx)], ["Tilt", gs.tilt, Math.round((s.angle * 180) / Math.PI) + "°"]];
      const x = 14, y = 14, w = 230, rh = 34;
      fillRR(g, x, y, w, rh * 4 + 16, 12, "rgba(0,0,0,.45)");
      rows.forEach(([label, gg, v], i) => {
        const yy = y + 12 + i * rh + rh / 2;
        text(g, label, x + 12, yy, { size: 15, color: "#dfe6ff", align: "left", weight: 600 });
        text(g, String(v), x + 112, yy, { size: 16, color: "#ffffff", align: "right" });
        mark(g, x + 132, yy, gg.ok);
        text(g, gg.ok ? "SAFE" : "UNSAFE", x + 146, yy, { size: 14, color: gg.ok ? "#ffffff" : "#ffd0c0", align: "left" });
      });
      const fy = y + 12 + 3 * rh + rh / 2;
      text(g, "Fuel", x + 12, fy, { size: 15, color: "#dfe6ff", align: "left", weight: 600 });
      const k = s.fuel / cfg.fuel;
      fillRR(g, x + 60, fy - 7, w - 120, 14, 7, "rgba(255,255,255,.15)");
      if (k > 0) fillRR(g, x + 60, fy - 7, (w - 120) * k, 14, 7, k < 0.15 ? ctx.pal.warn : "#9fb4ff");
      text(g, alt + " m", x + w - 12, fy, { size: 14, color: "#dfe6ff", align: "right" });
      text(g, `Moon ${moon}`, W - 14, 26, { size: 18, color: "#ffffff", align: "right" });
      text(g, "▲".repeat(Math.max(0, landers)), W - 14, 52, { size: 16, color: "#dfe6ff", align: "right" });
    }
  },
};
