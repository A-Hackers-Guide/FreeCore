// Starlance — vertical space shooter: waves of drones, weapon upgrades, shields,
// nova bombs and a hive core boss every fifth wave.
import { particles, shaker, text, circle, rr, TAU, clamp } from "../lib/draw.js";
import { mem } from "../lib/data.js";

const W = 450, H = 760;

export default {
  size: [W, H],
  realtime: true,
  touch: "dpad+ab",
  labels: { a: "Fire", b: "Nova" },
  create(ctx) {
    const rng = ctx.rng;
    const dmgMul = [0.6, 1, 1.35][ctx.diff];
    const fx = particles(ctx.lowFx ? 150 : 900), shake = shaker();
    const best = () => mem.stats.starlance?.best ?? 0;
    const stars = Array.from({ length: ctx.lowFx ? 50 : 120 }, () => ({ x: rng() * W, y: rng() * H, z: 0.3 + rng() * 1.7 }));
    const ship = { x: W / 2, y: H - 110, r: 12, inv: 2, cd: 0 };
    let score = 0, lives = 3, shield = 1, weapon = 1, bombs = 2, wave = 0, waveT = 0, spawnQ = [], enemies = [], shots = [], ebullets = [], pickups = [], state = "play", flash = 0, banner = "", bannerT = 0, drag = null, touchFire = false, time = 0;

    const hud = () => ctx.hud({ Score: score, Best: Math.max(best(), score), Wave: wave });

    function nextWave() {
      wave++;
      const boss = wave % 5 === 0;
      banner = boss ? "HIVE CORE APPROACHING" : `WAVE ${wave}`; bannerT = 2.2;
      ctx.sfx(boss ? "power" : "select");
      spawnQ = [];
      if (boss) { spawnQ.push({ t: 1.5, kind: "hive" }); return; }
      const n = 6 + wave * 2;
      const kinds = ["drone", "drone", wave > 1 ? "dart" : "drone", wave > 2 ? "gunship" : "drone", wave > 3 ? "spinner" : "dart"];
      let t = 1.2;
      for (let i = 0; i < n; i++) {
        const k = kinds[rng.int(kinds.length)];
        const group = k === "drone" ? 4 : 1;
        const x0 = 50 + rng() * (W - 100);
        for (let j = 0; j < group && i < n; j++, i++) spawnQ.push({ t: t + j * 0.28, kind: k, x: x0, phase: j });
        t += 0.9 + rng() * 1.1 - Math.min(0.5, wave * 0.04);
      }
    }
    function spawn(s) {
      const hpMul = 1 + wave * 0.12;
      const base = { x: s.x ?? W / 2, y: -30, t: 0, hit: 0, phase: s.phase || 0, cd: 1 + rng() * 2 };
      if (s.kind === "drone") enemies.push({ ...base, kind: "drone", r: 14, hp: 2 * hpMul, pts: 100 });
      else if (s.kind === "dart") enemies.push({ ...base, kind: "dart", r: 13, hp: 2 * hpMul, pts: 150, vx: 0 });
      else if (s.kind === "gunship") enemies.push({ ...base, kind: "gunship", r: 22, hp: 9 * hpMul, pts: 400, ty: 120 + rng() * 160 });
      else if (s.kind === "spinner") enemies.push({ ...base, kind: "spinner", r: 18, hp: 6 * hpMul, pts: 300, ty: 100 + rng() * 200 });
      else if (s.kind === "hive") enemies.push({ ...base, x: W / 2, kind: "hive", r: 52, hp: 160 + wave * 30, max: 160 + wave * 30, pts: 5000, ty: 150 });
    }
    function eshoot(x, y, a, sp = 220) { ebullets.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp }); }
    const aim = (e) => Math.atan2(ship.y - e.y, ship.x - e.x);

    function fire() {
      if (ship.cd > 0 || state !== "play") return;
      ship.cd = 0.11;
      const pat = [[0], [-6, 6], [-10, 0, 10], [-12, -4, 4, 12], [-14, -6, 0, 6, 14]][weapon - 1];
      pat.forEach((ox, i) => shots.push({ x: ship.x + ox, y: ship.y - 16, vx: weapon >= 3 ? ox * 6 : 0, vy: -720, dmg: 1 }));
      ctx.sfx("shoot", { pitch: 1 + rng() * 0.1 });
    }
    function nova() {
      if (bombs <= 0 || state !== "play") return;
      bombs--; flash = 0.6; shake.add(16);
      ctx.sfx("explode", { pitch: 0.6 }); ctx.haptic("warn");
      for (const b of ebullets) fx.burst(b.x, b.y, { n: 2, color: "#9fe8ff", speed: 60, life: 0.4 });
      ebullets = [];
      for (const e of enemies.slice()) damage(e, e.kind === "hive" ? 25 : 12);
      hud();
    }
    function damage(e, d) {
      e.hp -= d; e.hit = 0.08;
      if (e.hp > 0) return;
      enemies.splice(enemies.indexOf(e), 1);
      score += e.pts;
      const big = e.kind === "hive";
      ctx.sfx(big ? "explode" : "break", { pitch: big ? 0.5 : 1 });
      shake.add(big ? 20 : 3);
      fx.burst(e.x, e.y, { n: ctx.lowFx ? (big ? 30 : 6) : big ? 160 : 22, color: ["#ffd23f", "#ff6a3d", "#fff"], speed: big ? 360 : 200, life: big ? 1.4 : 0.6, size: big ? 6 : 4 });
      if (big) { ctx.badge("hive"); pickups.push({ x: e.x - 30, y: e.y, k: "weapon" }, { x: e.x + 30, y: e.y, k: "shield" }, { x: e.x, y: e.y, k: "bomb" }); }
      else { const r = rng(); if (r < 0.07) pickups.push({ x: e.x, y: e.y, k: "weapon" }); else if (r < 0.12) pickups.push({ x: e.x, y: e.y, k: "shield" }); else if (r < 0.135) pickups.push({ x: e.x, y: e.y, k: "bomb" }); }
      hud();
    }
    function hurt() {
      if (ship.inv > 0 || state !== "play") return;
      ctx.haptic("error"); shake.add(10);
      if (shield > 0) { shield--; ship.inv = 1.2; ctx.sfx("hit", { pitch: 0.7 }); return; }
      lives--; weapon = Math.max(1, weapon - 1);
      fx.burst(ship.x, ship.y, { n: ctx.lowFx ? 15 : 60, color: ["#7cf", "#fff", "#ff8a5c"], speed: 260, life: 1 });
      ctx.sfx("explode");
      hud();
      if (lives <= 0) { state = "dead"; ctx.later(() => ctx.end({ score, detail: `Reached wave ${wave}` }), 1300); return; }
      ship.inv = 2.5; ebullets = [];
    }

    function updateEnemy(e, dt) {
      e.t += dt; e.cd -= dt; e.hit -= dt;
      const shootRate = 1 / dmgMul;
      if (e.kind === "drone") {
        e.y += 120 * dt; e.x += Math.cos(e.t * 2.4 + e.phase) * 110 * dt;
        if (e.cd <= 0 && e.y > 40) { e.cd = (2.4 + rng() * 2) * shootRate; eshoot(e.x, e.y, aim(e), 200); }
      } else if (e.kind === "dart") {
        if (e.t < 0.9) e.y += 160 * dt; else { e.vx += Math.sign(ship.x - e.x) * 500 * dt; e.vx = clamp(e.vx, -180, 180); e.x += e.vx * dt; e.y += 330 * dt; }
      } else if (e.kind === "gunship") {
        e.y += (e.ty - e.y) * Math.min(1, dt * 1.5); e.x += Math.sin(e.t * 0.8) * 50 * dt;
        if (e.cd <= 0) { e.cd = 1.8 * shootRate; const a = aim(e); for (const d of [-0.2, 0, 0.2]) eshoot(e.x, e.y + 14, a + d, 230); ctx.sfx("laser", { pitch: 0.6 }); }
        if (e.t > 14) e.y += 120 * dt;
      } else if (e.kind === "spinner") {
        e.y += (e.ty - e.y) * Math.min(1, dt * 1.2);
        if (e.cd <= 0) { e.cd = 2.2 * shootRate; const n = 10; for (let i = 0; i < n; i++) eshoot(e.x, e.y, (i / n) * TAU + e.t, 160); }
        if (e.t > 12) e.y += 140 * dt;
      } else if (e.kind === "hive") {
        e.y += (e.ty - e.y) * Math.min(1, dt); e.x = W / 2 + Math.sin(e.t * 0.6) * (W / 2 - 80);
        const phase = e.hp < e.max * 0.4 ? 2 : e.hp < e.max * 0.75 ? 1 : 0;
        if (e.cd <= 0) {
          if (phase === 0) { e.cd = 1.3 * shootRate; for (let i = 0; i < 14; i++) eshoot(e.x, e.y, (i / 14) * TAU + e.t * 0.5, 150); }
          else if (phase === 1) { e.cd = 0.5 * shootRate; const a = aim(e); for (const d of [-0.3, -0.1, 0.1, 0.3]) eshoot(e.x, e.y + 30, a + d, 240); }
          else { e.cd = 0.16 * shootRate; eshoot(e.x, e.y + 20, e.t * 3, 200); eshoot(e.x, e.y + 20, -e.t * 3 + Math.PI, 200); }
        }
        if (phase > 0 && rng() < dt * 0.25 && enemies.length < 10) spawnQ.push({ t: 0, kind: "drone", x: e.x, phase: rng() * 6 });
      }
    }

    nextWave(); hud();
    return {
      update(dt) {
        time += dt;
        fx.update(dt); shake.update(dt);
        flash = Math.max(0, flash - dt); bannerT -= dt;
        for (const s of stars) { s.y += s.z * 60 * dt; if (s.y > H) { s.y = 0; s.x = rng() * W; } }
        if (state !== "play") { for (const e of enemies) updateEnemy(e, dt); return; }
        ship.inv -= dt; ship.cd -= dt;
        const sp = 330;
        const mx = (ctx.held("right") ? 1 : 0) - (ctx.held("left") ? 1 : 0), my = (ctx.held("down") ? 1 : 0) - (ctx.held("up") ? 1 : 0);
        ship.x += mx * sp * dt; ship.y += my * sp * dt;
        ship.x = clamp(ship.x, 16, W - 16); ship.y = clamp(ship.y, 60, H - 30);
        if (ctx.held("a") || touchFire) fire();
        // spawning
        waveT += dt;
        for (let i = spawnQ.length - 1; i >= 0; i--) { spawnQ[i].t -= dt; if (spawnQ[i].t <= 0) { spawn(spawnQ[i]); spawnQ.splice(i, 1); } }
        for (const e of enemies.slice()) updateEnemy(e, dt);
        enemies = enemies.filter((e) => e.y < H + 60 && e.x > -80 && e.x < W + 80);
        if (!spawnQ.length && !enemies.length) { score += wave * 200; nextWave(); hud(); }
        // shots
        for (const s of shots) { s.x += s.vx * dt; s.y += s.vy * dt; }
        shots = shots.filter((s) => s.y > -20);
        for (const s of shots.slice()) for (const e of enemies) {
          if ((s.x - e.x) ** 2 + (s.y - e.y) ** 2 < (e.r + 4) ** 2) { shots.splice(shots.indexOf(s), 1); if (!ctx.lowFx) fx.burst(s.x, s.y, { n: 2, color: "#ffe0a3", speed: 80, life: 0.2 }); damage(e, s.dmg); break; }
        }
        for (const b of ebullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
        ebullets = ebullets.filter((b) => b.y > -20 && b.y < H + 20 && b.x > -20 && b.x < W + 20);
        for (const b of ebullets) if ((b.x - ship.x) ** 2 + (b.y - ship.y) ** 2 < 49) { b.y = H + 99; hurt(); }
        for (const e of enemies) if ((e.x - ship.x) ** 2 + (e.y - ship.y) ** 2 < (e.r + ship.r - 4) ** 2) { hurt(); if (e.kind !== "hive") damage(e, 99); break; }
        for (const p of pickups) {
          p.y += 90 * dt;
          if ((p.x - ship.x) ** 2 + (p.y - ship.y) ** 2 < 26 ** 2) {
            p.y = H + 99; ctx.sfx("power"); score += 250;
            if (p.k === "weapon") { if (weapon < 5) weapon++; } else if (p.k === "shield") shield = Math.min(3, shield + 1); else bombs = Math.min(5, bombs + 1);
            hud();
          }
        }
        pickups = pickups.filter((p) => p.y < H + 20);
      },
      button(b, p, repeat) {
        if (repeat) return;
        if (b === "b" || b === "c") nova();
      },
      pointer(type, x, y) {
        if (type === "down") { drag = { sx: ship.x, sy: ship.y, px: x, py: y }; touchFire = true; }
        else if (type === "move" && drag) { ship.x = clamp(drag.sx + (x - drag.px) * 1.2, 16, W - 16); ship.y = clamp(drag.sy + (y - drag.py) * 1.2, 60, H - 30); }
        else if (type === "up") { drag = null; touchFire = false; }
      },
      draw(g) {
        const t = performance.now() / 1000;
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, "#0a0620"); bg.addColorStop(1, "#1d0a33");
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        for (const s of stars) { g.fillStyle = `rgba(255,255,255,${0.25 + s.z * 0.35})`; g.fillRect(s.x, s.y, s.z, s.z * 2.2); }
        g.save(); shake.apply(g);
        for (const p of pickups) {
          const c = p.k === "weapon" ? "#ff8a3d" : p.k === "shield" ? "#4fc3ff" : "#c08bff";
          circle(g, p.x, p.y, 13 + Math.sin(t * 6) * 1.5, c);
          text(g, p.k === "weapon" ? "P" : p.k === "shield" ? "S" : "N", p.x, p.y + 1, { size: 13, color: "#140a2e", weight: 900 });
        }
        for (const e of enemies) drawEnemy(g, e, t);
        g.fillStyle = "#ffe08a";
        for (const s of shots) g.fillRect(s.x - 1.5, s.y - 8, 3, 14);
        for (const b of ebullets) { circle(g, b.x, b.y, 5, "rgba(255,80,140,.45)"); circle(g, b.x, b.y, 3, "#ffd0e4"); }
        if (state === "play" && !(ship.inv > 0 && Math.floor(t * 12) % 2)) drawShip(g, ship.x, ship.y, t);
        fx.draw(g);
        g.restore();
        if (flash > 0) { g.fillStyle = `rgba(180,230,255,${flash * 0.8})`; g.fillRect(0, 0, W, H); }
        // status
        for (let i = 0; i < shield; i++) { g.strokeStyle = "#4fc3ff"; g.lineWidth = 2; g.beginPath(); g.arc(20 + i * 22, H - 20, 8, 0, TAU); g.stroke(); }
        text(g, "PWR " + "■".repeat(weapon), W - 12, H - 20, { size: 13, align: "right", color: "#ff8a3d" });
        text(g, "▲".repeat(Math.max(0, lives)), 12, 60, { size: 16, align: "left", color: "#ff8a5c" });
        text(g, "NOVA " + "●".repeat(bombs), W - 12, 60, { size: 13, align: "right", color: "#c08bff" });
        const boss = enemies.find((e) => e.kind === "hive");
        if (boss) { g.fillStyle = "rgba(255,255,255,.15)"; rr(g, 40, 14, W - 80, 10, 5).fill(); g.fillStyle = "#ff5c8a"; rr(g, 40, 14, (W - 80) * Math.max(0, boss.hp / boss.max), 10, 5).fill(); }
        if (bannerT > 0) text(g, banner, W / 2, H * 0.4, { size: 26, color: `rgba(255,255,255,${Math.min(1, bannerT)})`, shadow: "rgba(0,0,0,.5)" });
      },
    };

    function drawShip(g, x, y, t) {
      if (!ctx.lowFx) { g.fillStyle = `rgba(255,210,63,${0.6 + Math.sin(t * 30) * 0.3})`; g.beginPath(); g.moveTo(x - 6, y + 14); g.lineTo(x, y + 26 + Math.sin(t * 40) * 4); g.lineTo(x + 6, y + 14); g.fill(); }
      g.fillStyle = "#ff8a5c"; g.beginPath(); g.moveTo(x, y - 20); g.lineTo(x + 15, y + 14); g.lineTo(x, y + 8); g.lineTo(x - 15, y + 14); g.closePath(); g.fill();
      g.fillStyle = "#ffe0a3"; g.beginPath(); g.moveTo(x, y - 12); g.lineTo(x + 5, y + 4); g.lineTo(x - 5, y + 4); g.closePath(); g.fill();
      if (shield > 0) { g.strokeStyle = `rgba(79,195,255,${0.35 + Math.sin(t * 5) * 0.15})`; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 24, 0, TAU); g.stroke(); }
    }
    function drawEnemy(g, e, t) {
      const hit = e.hit > 0;
      const { x, y } = e;
      if (e.kind === "drone") {
        circle(g, x, y, 13, hit ? "#fff" : "#5ce1a0"); circle(g, x, y, 6, "#0b3a28");
        g.strokeStyle = "#5ce1a0"; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 18, y - 6 + Math.sin(t * 20) * 3); g.lineTo(x - 10, y); g.moveTo(x + 18, y - 6 + Math.sin(t * 20) * 3); g.lineTo(x + 10, y); g.stroke();
      } else if (e.kind === "dart") {
        g.fillStyle = hit ? "#fff" : "#ff5c8a"; g.beginPath(); g.moveTo(x, y + 16); g.lineTo(x + 11, y - 12); g.lineTo(x, y - 4); g.lineTo(x - 11, y - 12); g.closePath(); g.fill();
      } else if (e.kind === "gunship") {
        g.fillStyle = hit ? "#fff" : "#8f7bff"; rr(g, x - 22, y - 12, 44, 24, 8).fill();
        g.fillStyle = "#2a1f66"; rr(g, x - 8, y + 6, 16, 12, 3).fill(); circle(g, x, y - 2, 5, "#ffd23f");
      } else if (e.kind === "spinner") {
        g.save(); g.translate(x, y); g.rotate(t * 3);
        g.fillStyle = hit ? "#fff" : "#ffd23f";
        for (let i = 0; i < 4; i++) { g.rotate(TAU / 4); g.beginPath(); g.moveTo(0, 0); g.lineTo(18, -6); g.lineTo(18, 6); g.fill(); }
        g.restore(); circle(g, x, y, 7, "#7a4f00");
      } else if (e.kind === "hive") {
        g.save(); g.translate(x, y);
        for (let i = 0; i < 6; i++) { g.rotate(TAU / 6); g.fillStyle = hit ? "#fff" : i % 2 ? "#b8336a" : "#e04a8a"; g.beginPath(); g.moveTo(0, 0); g.lineTo(52, -26); g.lineTo(52, 26); g.closePath(); g.fill(); }
        g.restore();
        circle(g, x, y, 28, "#3a0d26"); circle(g, x, y, 16 + Math.sin(t * 6) * 3, "#ff9ad5"); circle(g, x, y, 8, "#fff");
      }
    }
  },
};
