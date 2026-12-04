// Puck Rink — air hockey. vs Computer or 2 players split (each player owns one half). First to 7.
// Physics live in logic/rink.js on a canonical vertical rink; landscape screens rotate it 90°.
import { particles, shaker, text, circle, rr, shade, alpha, TAU } from "../lib/draw.js";
import { RW, RL, GW, PR, MR, TARGET, makePuck, makeMallet, stepPuck, collide, clampMallet, aiTarget, steer, addPoint } from "../logic/rink.js";

const POCKET = 26;

export default {
  size: (aspect) => (aspect < 1.15 ? [520, Math.round(Math.max(820, Math.min(1000, 520 / Math.max(0.45, aspect))))] : [Math.round(Math.min(1560, Math.max(1180, 760 * aspect))), 760]),
  realtime: true,
  touch: "none",
  create(ctx) {
    const W = ctx.W, H = ctx.H, versus = !!ctx.modeDef.split, D = ctx.diff;
    const land = W > H;
    const AI = { speed: [620, 1000, 1500][D], react: [0.3, 0.16, 0.07][D], err: [70, 34, 12][D], level: D };
    const pal = ctx.pal, cols = [pal.players[0], pal.players[1]];
    const fx = particles(ctx.lowFx ? 70 : 380), shake = shaker();
    const margin = 18;
    const s = land ? Math.min((W - 2 * margin - 2 * POCKET - 200) / RL, (H - 2 * margin) / RW) : Math.min((W - 2 * margin) / RW, (H - 2 * margin - 2 * POCKET - 40) / RL);
    const ox = land ? (W - RL * s) / 2 : (W - RW * s) / 2, oy = land ? (H - RW * s) / 2 : (H - RL * s) / 2;
    // canonical <-> screen
    const toScreen = (x, y) => (land ? [ox + (RL - y) * s, oy + x * s] : [ox + x * s, oy + y * s]);
    const toCanon = (sx, sy) => (land ? [(sy - oy) / s, RL - (sx - ox) / s] : [(sx - ox) / s, (sy - oy) / s]);
    const dirToCanon = (dx, dy) => (land ? [dy, -dx] : [dx, dy]);
    const applyFrame = (g) => { if (land) g.transform(0, s, -s, 0, ox + RL * s, oy); else g.transform(s, 0, 0, s, ox, oy); };

    const names = versus ? ["Player 1", "Player 2"] : ["You", "Computer"];
    const score = [0, 0];
    const mallets = [makeMallet(0), makeMallet(1)];
    const targets = [null, null];
    const pointers = new Map();
    let puck = makePuck(RW / 2, RL * 0.68), state = "serve", timer = 1.6, flash = 0, flashSide = 0, lastHit = -1, hitSpeed = 0, aiT = 0, aiGoal = { x: RW / 2, y: 90 }, aiErr = 0, aiAim = RW / 2, banner = "Get ready", over = false;
    const trail = [];
    const hud = () => ctx.hud({ [versus ? "P1" : "You"]: score[0], "To win": TARGET, [versus ? "P2" : "CPU"]: score[1] });

    // Rink surface, pre-rendered once in canonical units (x2 for crispness).
    const SR = 2, surf = document.createElement("canvas");
    surf.width = (RW + 2 * POCKET) * SR; surf.height = (RL + 2 * POCKET) * SR;
    {
      const b = surf.getContext("2d");
      b.scale(SR, SR); b.translate(POCKET, POCKET);
      // rails
      b.fillStyle = "#1b2233"; rr(b, -POCKET, -POCKET * 0.55, RW + 2 * POCKET, RL + POCKET * 1.1, 34).fill();
      const ice = b.createLinearGradient(0, 0, RW, RL);
      ice.addColorStop(0, "#eaf6ff"); ice.addColorStop(0.5, "#cfe6fb"); ice.addColorStop(1, "#e4f1ff");
      b.fillStyle = ice; rr(b, 0, 0, RW, RL, 26).fill();
      b.fillStyle = "rgba(40,70,110,.16)";
      for (let y = 18; y < RL; y += 22) for (let x = 14 + ((y / 22) % 2) * 11; x < RW; x += 22) { b.beginPath(); b.arc(x, y, 1.6, 0, TAU); b.fill(); }
      b.strokeStyle = "rgba(220,60,80,.55)"; b.lineWidth = 4; b.beginPath(); b.moveTo(0, RL / 2); b.lineTo(RW, RL / 2); b.stroke();
      b.lineWidth = 3; b.beginPath(); b.arc(RW / 2, RL / 2, 62, 0, TAU); b.stroke();
      b.fillStyle = "rgba(220,60,80,.55)"; b.beginPath(); b.arc(RW / 2, RL / 2, 7, 0, TAU); b.fill();
      [[RL, cols[0]], [0, cols[1]]].forEach(([gy, c]) => {
        b.fillStyle = alpha(c, 0.13); b.strokeStyle = alpha(c, 0.7); b.lineWidth = 3;
        b.beginPath(); b.arc(RW / 2, gy, GW * 0.62, gy ? Math.PI : 0, gy ? TAU : Math.PI); b.fill(); b.stroke();
        b.fillStyle = "#0b0f18"; rr(b, RW / 2 - GW / 2, gy ? RL - 3 : -POCKET * 0.55, GW, POCKET * 0.55 + 3, 6).fill();
        b.fillStyle = c; b.fillRect(RW / 2 - GW / 2 - 8, gy - 4, 10, 8); b.fillRect(RW / 2 + GW / 2 - 2, gy - 4, 10, 8);
      });
      const sheen = b.createLinearGradient(0, 0, RW * 0.7, RL * 0.4);
      sheen.addColorStop(0, "rgba(255,255,255,.35)"); sheen.addColorStop(1, "rgba(255,255,255,0)");
      b.fillStyle = sheen; rr(b, 0, 0, RW, RL, 26).fill();
      b.strokeStyle = "rgba(255,255,255,.5)"; b.lineWidth = 2; rr(b, 1, 1, RW - 2, RL - 2, 25).stroke();
    }

    function faceoff(toSide) {
      puck = makePuck(RW / 2 + (ctx.rng() - 0.5) * 40, toSide === 0 ? RL * 0.7 : RL * 0.3);
      state = "serve"; timer = 1.2; trail.length = 0; lastHit = -1;
    }
    function goal(p) {
      const w = addPoint(score, p); hud();
      flash = 1; flashSide = p; shake.add(12);
      const [gx, gy] = toScreen(RW / 2, p === 0 ? 0 : RL);
      fx.burst(gx, gy, { n: ctx.lowFx ? 14 : 60, color: [cols[p], "#fff", shade(cols[p], 0.4)], speed: 380, life: 0.9, size: 5 });
      ctx.sfx(versus || p === 0 ? "coin" : "error"); ctx.haptic(versus || p === 0 ? "success" : "warn");
      if (!versus && p === 0 && hitSpeed >= 1400) ctx.badge("rocket");
      banner = versus ? names[p] + " scores!" : p === 0 ? "Goal!" : "Computer scores";
      if (w != null) {
        over = true; state = "done"; banner = versus ? names[w] + " wins!" : w === 0 ? "You win!" : "Computer wins";
        if (!versus && w === 0) { ctx.badge("win"); if (D === 2) ctx.badge("hard"); }
        if (score[1 - w] === 0) ctx.badge("shutout");
        ctx.later(() => ctx.end(versus ? { title: names[w] + " wins!", detail: `${score[0]} – ${score[1]}` } : { won: w === 0, title: w === 0 ? "You win!" : "The computer wins", detail: `${score[0]} – ${score[1]}` }), 1100);
      } else { state = "goal"; timer = 1.1; ctx.later(() => { if (!over) faceoff(1 - p); }, 1100); }
    }

    function humanControl(i, dt) {
      const p = versus ? i : 0, m = mallets[i];
      let dx = (ctx.held("right", p) ? 1 : 0) - (ctx.held("left", p) ? 1 : 0), dy = (ctx.held("down", p) ? 1 : 0) - (ctx.held("up", p) ? 1 : 0);
      if (dx || dy) {
        targets[i] = null;
        const [cx, cy] = dirToCanon(dx, dy), l = Math.hypot(cx, cy);
        const sp = ctx.held("a", p) ? 1250 : 900;
        steer(m, m.x + (cx / l) * 400, m.y + (cy / l) * 400, sp, dt);
      } else if (targets[i]) steer(m, targets[i].x, targets[i].y, 2600, dt);
      else { m.vx = 0; m.vy = 0; }
    }
    function aiControl(dt) {
      aiT -= dt;
      if (aiT <= 0) { aiT = AI.react; aiErr = (ctx.rng() - 0.5) * 2 * AI.err; if (!aiGoal.strike) aiAim = D === 0 ? RW / 2 : ctx.rng.pick(D === 2 ? [RW / 2, -RW / 2, RW * 1.5, RW / 2 - 50, RW / 2 + 50] : [RW / 2, RW / 2 - 45, RW / 2 + 45]); aiGoal = aiTarget(puck, mallets[1], 1, AI.level, aiErr, aiAim); }
      steer(mallets[1], aiGoal.x, aiGoal.y, AI.speed * (aiGoal.strike ? 1.15 : 1), dt);
    }

    let still = 0;
    hud();
    return {
      debug: () => ({ puck, mallets, score, state, toScreen }), // read-only peek for automated tests
      update(dt) {
        fx.update(dt); shake.update(dt);
        flash = Math.max(0, flash - dt * 1.6);
        if (state === "serve") { timer -= dt; if (timer <= 0) state = "play"; }
        const N = 6, h = dt / N;
        for (let k = 0; k < N; k++) {
          humanControl(0, h);
          if (versus) humanControl(1, h); else aiControl(h);
          clampMallet(mallets[0], 0); clampMallet(mallets[1], 1);
          if (state !== "play") continue;
          const r = stepPuck(puck, h, 0.12);
          if (r.wall) {
            const sp = Math.hypot(puck.vx, puck.vy);
            if (sp > 120) { ctx.sfx("bounce", { pitch: 0.7 + Math.min(0.6, sp / 3000) }); const [sx, sy] = toScreen(puck.x, puck.y); fx.burst(sx, sy, { n: ctx.lowFx ? 2 : 6, color: "#bfe3ff", speed: 120, life: 0.3 }); }
          }
          for (let i = 0; i < 2; i++) {
            const imp = collide(puck, mallets[i]);
            if (imp > 40) {
              lastHit = i; hitSpeed = Math.hypot(puck.vx, puck.vy);
              ctx.sfx("hit", { pitch: 0.8 + Math.min(0.8, imp / 1600) });
              if (versus || i === 0) ctx.haptic("tap");
              const [sx, sy] = toScreen(puck.x, puck.y);
              fx.burst(sx, sy, { n: ctx.lowFx ? 3 : 10, color: [cols[i], "#fff"], speed: 90 + imp * 0.15, life: 0.35 });
              if (imp > 1100) shake.add(4);
            }
          }
          if (r.goal != null) { goal(r.goal); break; }
        }
        // a puck resting dead-still on the centre line goes to the player who didn't touch it last
        if (state === "play" && Math.hypot(puck.vx, puck.vy) < 4 && Math.abs(puck.y - RL / 2) < PR) puck.vy = lastHit === 0 ? -60 : 60;
        // anti-stall: a puck that sits dead still jammed against an end wall or in a goal mouth
        // (where no mallet can safely play it) for 3 s drifts back out toward the centre
        if (state === "play" && Math.hypot(puck.vx, puck.vy) < 8) {
          still += dt;
          if (still > 3 && (puck.y < MR * 1.6 || puck.y > RL - MR * 1.6)) { puck.vy = puck.y < RL / 2 ? 140 : -140; puck.vx += puck.x < RW / 2 ? 40 : -40; still = 0; }
        } else still = 0;
        if (state === "play") { trail.push([puck.x, puck.y]); if (trail.length > (ctx.lowFx ? 4 : 10)) trail.shift(); }
      },
      pointer(type, x, y, e) {
        const id = e ? e.pointerId : 0;
        const [cx, cy] = toCanon(x, y);
        if (type === "down") {
          const i = versus ? (cy > RL / 2 ? 0 : 1) : 0;
          pointers.set(id, i); targets[i] = { x: cx, y: cy };
        } else if (type === "move") {
          if (pointers.has(id)) targets[pointers.get(id)] = { x: cx, y: cy };
          else if (!versus && e && e.pointerType === "mouse" && cx > -40 && cx < RW + 40 && cy > RL / 2 - 40 && cy < RL + 60) targets[0] = { x: cx, y: cy };
        } else pointers.delete(id);
      },
      draw(g) {
        const bgr = g.createLinearGradient(0, 0, 0, H);
        bgr.addColorStop(0, "#0d1324"); bgr.addColorStop(1, "#05070d");
        g.fillStyle = bgr; g.fillRect(0, 0, W, H);
        g.save(); shake.apply(g);
        g.save(); applyFrame(g);
        g.drawImage(surf, -POCKET, -POCKET, RW + 2 * POCKET, RL + 2 * POCKET);
        if (flash > 0) { g.fillStyle = alpha(cols[flashSide], flash * 0.35); rr(g, 0, 0, RW, RL, 26).fill(); }
        if (state !== "goal" && state !== "done" || puck.y > -PR && puck.y < RL + PR) {
          trail.forEach(([tx, ty], i) => { g.globalAlpha = (i / trail.length) * 0.3; circle(g, tx, ty, PR * (0.5 + 0.5 * i / trail.length), "#2a3550"); });
          g.globalAlpha = 1;
          g.fillStyle = "rgba(0,20,50,.25)"; g.beginPath(); g.ellipse(puck.x + 4, puck.y + 5, PR, PR, 0, 0, TAU); g.fill();
          const pg = g.createRadialGradient(puck.x - 6, puck.y - 6, 2, puck.x, puck.y, PR);
          pg.addColorStop(0, "#5a6684"); pg.addColorStop(1, "#141a2b");
          g.fillStyle = pg; g.beginPath(); g.arc(puck.x, puck.y, PR, 0, TAU); g.fill();
          g.strokeStyle = "#ffd43b"; g.lineWidth = 2.5; g.beginPath(); g.arc(puck.x, puck.y, PR - 5, 0, TAU); g.stroke();
        }
        mallets.forEach((m, i) => {
          const c = cols[i];
          g.fillStyle = "rgba(0,20,50,.28)"; g.beginPath(); g.arc(m.x + 5, m.y + 7, MR, 0, TAU); g.fill();
          if (!ctx.lowFx) { g.shadowBlur = 18; g.shadowColor = c; }
          const mg = g.createRadialGradient(m.x - 10, m.y - 10, 4, m.x, m.y, MR);
          mg.addColorStop(0, shade(c, 0.45)); mg.addColorStop(1, shade(c, -0.25));
          g.fillStyle = mg; g.beginPath(); g.arc(m.x, m.y, MR, 0, TAU); g.fill();
          g.shadowBlur = 0;
          g.strokeStyle = shade(c, -0.4); g.lineWidth = 3; g.beginPath(); g.arc(m.x, m.y, MR * 0.62, 0, TAU); g.stroke();
          const kg = g.createRadialGradient(m.x - 4, m.y - 4, 1, m.x, m.y, MR * 0.45);
          kg.addColorStop(0, shade(c, 0.6)); kg.addColorStop(1, c);
          g.fillStyle = kg; g.beginPath(); g.arc(m.x, m.y, MR * 0.42, 0, TAU); g.fill();
          if (pal.shapes) { g.fillStyle = "#fff"; if (i === 0) { g.beginPath(); g.arc(m.x, m.y, 6, 0, TAU); g.fill(); } else g.fillRect(m.x - 6, m.y - 6, 12, 12); }
        });
        g.restore();
        fx.draw(g);
        g.restore();
        // scoreboard + banners (screen space)
        const big = ctx.bigUI ? 1.2 : 1;
        if (land) {
          text(g, String(score[0]), ox / 2, H / 2, { size: 84 * big, color: cols[0], weight: 900, shadow: "rgba(0,0,0,.5)" });
          text(g, String(score[1]), W - ox / 2, H / 2, { size: 84 * big, color: cols[1], weight: 900, shadow: "rgba(0,0,0,.5)" });
          text(g, names[0], ox / 2, H / 2 + 62, { size: 20 * big, color: "#c9d6ee" });
          text(g, names[1], W - ox / 2, H / 2 + 62, { size: 20 * big, color: "#c9d6ee" });
        } else {
          const [, cy] = toScreen(0, RL / 2);
          text(g, String(score[1]), W - 34, cy - 40, { size: 40, color: alpha(cols[1], 0.9), weight: 900, shadow: "rgba(0,0,0,.4)" });
          text(g, String(score[0]), W - 34, cy + 40, { size: 40, color: alpha(cols[0], 0.9), weight: 900, shadow: "rgba(0,0,0,.4)" });
        }
        if (state !== "play" || over) {
          const t = state === "serve" ? (score[0] + score[1] === 0 ? "Get ready" : "Face-off") : banner;
          const [cx, cy] = toScreen(RW / 2, state === "serve" ? (puck.y > RL / 2 ? RL * 0.42 : RL * 0.58) : RL / 2);
          g.fillStyle = "rgba(5,10,24,.72)"; rr(g, cx - 150 * big, cy - 30 * big, 300 * big, 60 * big, 16).fill();
          text(g, t, cx, cy, { size: 30 * big, color: "#fff", weight: 900 });
          if (state === "serve" && score[0] + score[1] === 0) {
            const hint = versus ? (land ? "P1: W A S D · drag your half · P2: arrows" : "Drag your own half · P1 WASD · P2 arrows") : "Drag, move the mouse or use the arrows";
            text(g, hint, W / 2, land ? H - 22 : H - 16, { size: 16 * big, color: "#a9b8d6" });
          }
        }
      },
    };
  },
};
