// Quiet Cove — relaxing fishing. Cast with a power meter, strike when the bobber dips, then reel
// against the fish while keeping the line tension out of the red. Session (3 min score) or Relax.
import { particles, shaker, text, rr, shade, alpha, TAU, clamp, lerp } from "../lib/draw.js";
import { FISH, RARITY, SESSION, timeOfDay, pickBite, waitTime, newFight, tensionStep, scoreFish, logCatch } from "../logic/cove.js";

const hex = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return "#" + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, "0")).join(""); };
// sky keyframes (top, bottom, water) centred on dawn / day / dusk / night
const SKY = [["#f29a6b", "#fde2b8", "#5a8fa0"], ["#4f9fe0", "#cfeaff", "#2f8fa6"], ["#3a2a6b", "#f08a5d", "#3a4f78"], ["#070c26", "#1d2a55", "#0d1a33"]];
const LOOK = ["#ffe7a0", "#ffffff", "#ffc48a", "#b8c8ff"];

export default {
  size: (aspect) => (aspect < 1 ? [540, Math.round(clamp(540 / Math.max(aspect, 0.45), 820, 1000))] : [Math.round(clamp(720 * aspect, 1100, 1400)), 720]),
  realtime: true,
  touch: "none",
  create(ctx) {
    const W = ctx.W, H = ctx.H, relax = ctx.mode === "relax", port = H > W;
    const HZ = H * (port ? 0.36 : 0.4), DOCK_Y = H * (port ? 0.8 : 0.78), TIP = [W * (port ? 0.3 : 0.24), H * (port ? 0.56 : 0.5)];
    const DAY = relax ? 300 : SESSION;
    const fx = particles(ctx.lowFx ? 60 : 300), shake = shaker();
    const rng = ctx.rng;
    let state = "idle", power = 0, pdir = 1, castPower = 0, t = 0, waitT = 0, nibbleT = -1, bite = null, windowT = 0, fight = null, dist0 = 1, msg = "", msgT = 0, card = null, cardT = 0;
    let elapsed = 0, score = 0, caught = 0, best = null, logOpen = false, held = false, reelClick = 0, bob = 0, dip = 0, finished = false, lastTick = -1;
    let log = {}, sessionNew = 0, loaded = false, saveWanted = false;
    const ripples = [];
    const stars = Array.from({ length: 70 }, () => [Math.random() * W, Math.random() * HZ * 0.95, 0.5 + Math.random() * 1.5]);
    const hills = [0, 1].map((k) => Array.from({ length: 13 }, (_, i) => [i / 12 * W, HZ - (k ? 18 : 40) - Math.sin(i * 1.7 + k * 2) * (k ? 10 : 22) - Math.random() * 12]));
    ctx.ghost.load("log").then((saved) => { if (saved && typeof saved === "object") { for (const [id, e] of Object.entries(log)) { const s = saved[id]; saved[id] = s ? { n: s.n + e.n, best: Math.max(s.best, e.best) } : e; } log = saved; } }).catch(() => {}).finally(() => { loaded = true; if (saveWanted) ctx.ghost.save("log", log); });

    const BTN = { log: { x: 12, y: 12, w: 104, h: 50, label: "Fish log" }, fin: { x: W - 116, y: 12, w: 104, h: 50, label: "Finish" } };
    const inBtn = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    const species = () => Object.keys(log).length;
    const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
    const hud = () => ctx.hud(relax ? { Fish: caught, Log: species() + "/" + FISH.length } : { Score: score, Time: fmt(Math.max(0, SESSION - elapsed)), Fish: caught });
    const bobberPos = (d) => { const s = clamp(d, 0, 1); return [W * (port ? 0.42 : 0.36) + W * (port ? 0.36 : 0.46) * s, H * 0.9 - (H * 0.9 - HZ - H * 0.05) * (0.12 + 0.88 * s), 1 - 0.55 * s]; };
    const curD = () => (state === "reel" ? castPower * clamp(fight.dist / dist0, 0, 1.1) : castPower);

    function say(m, d = 1.6) { msg = m; msgT = d; }
    function ripple(x, y, s, n = 2) { for (let i = 0; i < n; i++) ripples.push({ x, y, r: 4 * s, max: (30 + i * 16) * s, a: 0.7, d: i * 0.15 }); }
    function aDown() {
      if (finished) return;
      if (logOpen) { logOpen = false; return; }
      held = true;
      if (state === "idle") { state = "charge"; power = 0; pdir = 1; ctx.sfx("tick"); }
      else if (state === "wait") { say("Too early — the fish swam off"); ctx.sfx("error"); state = "lost"; t = 1.3; }
      else if (state === "bite") { fight = newFight(bite.fish, castPower, rng); dist0 = fight.dist; state = "reel"; ctx.sfx("hit"); ctx.haptic("tap"); shake.add(4); const [bx, by, s] = bobberPos(castPower); fx.burst(bx, by, { n: ctx.lowFx ? 5 : 16, color: ["#e8f8ff", "#9fd8ea"], speed: 120, angle: -Math.PI / 2, spread: 2, life: 0.5, gravity: 300 }); ripple(bx, by, s, 3); }
      else if (state === "caught" && cardT < 2.0) cardT = 0;
    }
    function aUp() {
      held = false;
      if (state === "charge") {
        castPower = clamp(power, 0.06, 1); state = "cast"; t = 0;
        ctx.sfx("whoosh");
      }
    }
    function land() {
      const { fish, size } = bite;
      const pts = scoreFish(fish, size);
      if (!relax) score += pts;
      caught++;
      const isNew = logCatch(log, fish, size);
      if (isNew) sessionNew++;
      if (loaded) ctx.ghost.save("log", log); else saveWanted = true;
      if (!best || pts > best.pts) best = { fish, size, pts };
      card = { fish, size, pts, isNew }; cardT = 2.8; state = "caught";
      ctx.sfx(fish.rarity === "common" ? "coin" : "power"); ctx.haptic("success");
      ctx.badge("first");
      if (fish.rarity === "rare") ctx.badge("rare");
      if (fish.rarity === "legendary") { ctx.badge("legend"); ctx.celebrate("Legendary! " + fish.name); }
      if (species() >= 12) ctx.badge("log12");
      const [bx, by] = bobberPos(0.05);
      fx.burst(bx, by, { n: ctx.lowFx ? 8 : 30, color: ["#e8f8ff", "#9fd8ea", fish.c1], speed: 200, angle: -Math.PI / 2, spread: 1.6, life: 0.7, gravity: 400 });
      hud();
    }
    function finish() {
      if (finished) return;
      finished = true;
      const detail = caught ? `${caught} fish${best ? ` · best: ${best.fish.name}, ${best.size} cm` : ""}${sessionNew ? ` · ${sessionNew} new for your log` : ""}` : "No bites this time — the cove will be here tomorrow.";
      if (relax) ctx.end({ title: "A quiet day by the water", detail: `${detail} · log ${species()}/${FISH.length}` });
      else ctx.end({ score, title: "Session over", detail });
    }

    function drawFish(g, x, y, len, f, known = true) {
      const h = len * (["lampwick", "ribbon"].includes(f.id) ? 0.08 : ["thistle", "spearjaw", "reedfin", "shiner", "sliplet"].includes(f.id) ? 0.13 : ["copperback", "tumbler", "glimmer", "opal", "pebble"].includes(f.id) ? 0.25 : 0.19);
      g.save(); g.translate(x, y);
      const body = known ? (() => { const gr = g.createLinearGradient(0, -h, 0, h); gr.addColorStop(0, f.c2); gr.addColorStop(0.5, f.c1); gr.addColorStop(1, shade(f.c1, 0.3)); return gr; })() : "rgba(255,255,255,.14)";
      g.fillStyle = body;
      g.beginPath(); g.moveTo(len * 0.36, 0); g.lineTo(len * 0.5, -h * 0.9); g.lineTo(len * 0.5, h * 0.9); g.closePath(); g.fill(); // tail
      g.beginPath(); g.moveTo(-len * 0.1, -h * 0.8); g.quadraticCurveTo(len * 0.05, -h * 1.5, len * 0.2, -h * 0.7); g.fill(); // fin
      g.beginPath(); g.ellipse(0, 0, len * 0.38, h, 0, 0, TAU); g.fill();
      if (known) {
        g.fillStyle = "#fff"; g.beginPath(); g.arc(-len * 0.27, -h * 0.2, Math.max(2, h * 0.2), 0, TAU); g.fill();
        g.fillStyle = "#111"; g.beginPath(); g.arc(-len * 0.28, -h * 0.2, Math.max(1.2, h * 0.11), 0, TAU); g.fill();
        if (f.id === "moonwhisker" || f.id === "whiskerfish") { g.strokeStyle = f.c2; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-len * 0.38, h * 0.2); g.quadraticCurveTo(-len * 0.55, h * 0.6, -len * 0.6, h * 1.1); g.stroke(); }
        g.strokeStyle = "rgba(255,255,255,.25)"; g.lineWidth = 1; g.beginPath(); g.moveTo(-len * 0.15, -h * 0.8); g.quadraticCurveTo(-len * 0.05, 0, -len * 0.15, h * 0.8); g.stroke();
      }
      g.restore();
    }

    hud();
    return {
      debug: () => ({ state, fight, bite, elapsed }), // peek for automated tests
      update(dt) {
        fx.update(dt); shake.update(dt);
        for (let i = ripples.length - 1; i >= 0; i--) { const r = ripples[i]; if (r.d > 0) { r.d -= dt; continue; } r.r += dt * 40; r.a -= dt * 0.7; if (r.a <= 0 || r.r > r.max) ripples.splice(i, 1); }
        if (msgT > 0) msgT -= dt;
        if (logOpen || finished) return;
        elapsed += dt;
        bob += dt; dip = Math.max(0, dip - dt * 3);
        if (!relax) {
          const left = SESSION - elapsed;
          if (left < 10 && left > 0 && Math.ceil(left) !== lastTick) { lastTick = Math.ceil(left); ctx.sfx("tick"); }
          if (left <= 0 && !["reel", "bite", "caught"].includes(state)) { finish(); return; }
          if (Math.floor(elapsed * 2) !== Math.floor((elapsed - dt) * 2)) hud();
        }
        if (state === "charge") { power += pdir * dt * 0.85; if (power >= 1) { power = 1; pdir = -1; } if (power <= 0) { power = 0; pdir = 1; } }
        else if (state === "cast") {
          t += dt / 0.7;
          if (t >= 1) {
            state = "wait"; waitT = waitTime(rng, castPower); nibbleT = rng() < 0.55 ? waitT * (0.3 + rng() * 0.5) : -1;
            const [bx, by, s] = bobberPos(castPower); ripple(bx, by, s, 3); ctx.sfx("place");
            fx.burst(bx, by, { n: ctx.lowFx ? 4 : 12, color: ["#e8f8ff", "#9fd8ea"], speed: 90, angle: -Math.PI / 2, spread: 1.4, life: 0.5, gravity: 300 });
          }
        } else if (state === "wait") {
          const before = waitT; waitT -= dt;
          if (nibbleT > 0 && before > nibbleT && waitT <= nibbleT) { dip = 0.45; const [bx, by, s] = bobberPos(castPower); ripple(bx, by, s * 0.6, 1); ctx.sfx("tick", { pitch: 0.7 }); }
          if (waitT <= 0) {
            bite = pickBite(rng, timeOfDay(elapsed, DAY).name, castPower);
            state = "bite"; windowT = 0.95; dip = 1;
            const [bx, by, s] = bobberPos(castPower); ripple(bx, by, s, 3);
            ctx.sfx("select", { pitch: 0.6 }); ctx.haptic("tap");
          }
        } else if (state === "bite") {
          dip = 1; windowT -= dt;
          if (windowT <= 0) { say("Missed it — strike when the ring flashes"); ctx.sfx("error"); state = "lost"; t = 1.2; }
        } else if (state === "reel") {
          const reeling = held;
          const r = tensionStep(fight, reeling, dt, rng);
          if (reeling) { reelClick -= dt; if (reelClick <= 0) { reelClick = 0.11; ctx.sfx("click", { pitch: 0.8 + fight.tension * 0.6 }); } }
          if (fight.tension > 0.8) shake.add(1.5);
          if (fight.surge > 0 && !ctx.lowFx && rng() < 0.3) { const [bx, by, s] = bobberPos(curD()); fx.burst(bx + (rng() - 0.5) * 20, by, { n: 2, color: "#d8f3ff", speed: 70, angle: -Math.PI / 2, spread: 1.2, life: 0.4, gravity: 300 }); if (rng() < 0.2) ripple(bx, by, s, 1); }
          if (r === "caught") land();
          else if (r === "snap") { say("Snap! The line broke"); ctx.sfx("break"); shake.add(8); ctx.haptic("error"); state = "lost"; t = 1.4; }
          else if (r === "escaped") { say(fight.slack > 3 ? "The line went slack and it slipped away" : "It swam off with the slack line"); ctx.sfx("error"); state = "lost"; t = 1.4; }
        } else if (state === "lost") { t -= dt; if (t <= 0) state = "idle"; }
        else if (state === "caught") { cardT -= dt; if (cardT <= 0) { state = "idle"; card = null; } }
      },
      button(b, p, repeat) {
        if (repeat) return;
        if (b === "a") aDown();
        else if (b === "c") logOpen = !logOpen;
        else if (b === "b") { if (logOpen) logOpen = false; else if (relax) finish(); }
        else if (logOpen) logOpen = false;
      },
      release(b) { if (b === "a") aUp(); },
      pointer(type, x, y) {
        if (type === "down") {
          if (inBtn(BTN.log, x, y)) { logOpen = !logOpen; ctx.sfx("click"); return; }
          if (relax && inBtn(BTN.fin, x, y) && !logOpen) { finish(); return; }
          aDown();
        } else if (type === "up") aUp();
      },
      draw(g) {
        const tod = timeOfDay(elapsed, DAY), ph = tod.phase;
        // blend sky keyframes centred on 0.125, 0.375, 0.625, 0.875
        const f = ((ph - 0.125 + 1) % 1) * 4, i0 = Math.floor(f) % 4, i1 = (i0 + 1) % 4, k = f - Math.floor(f);
        const skyTop = mix(SKY[i0][0], SKY[i1][0], k), skyBot = mix(SKY[i0][1], SKY[i1][1], k), water = mix(SKY[i0][2], SKY[i1][2], k), light = mix(LOOK[i0], LOOK[i1], k);
        const night = i0 === 3 ? 1 - k : i1 === 3 ? k : 0;
        g.save(); shake.apply(g);
        const sg = g.createLinearGradient(0, 0, 0, HZ); sg.addColorStop(0, skyTop); sg.addColorStop(1, skyBot);
        g.fillStyle = sg; g.fillRect(-10, -10, W + 20, HZ + 12);
        if (night > 0.05) for (const [sx, sy, sr] of stars) { g.globalAlpha = night * (0.5 + 0.5 * Math.sin(bob * 2 + sx)); g.fillStyle = "#fff"; g.fillRect(sx, sy, sr, sr); }
        g.globalAlpha = 1;
        // sun by day, moon at night
        const sunA = (ph + 0.02) / 0.74, moonA = ((ph - 0.7 + 1) % 1) / 0.36;
        if (sunA >= 0 && sunA <= 1) { const sx = W * (0.08 + 0.84 * sunA), sy = HZ - Math.sin(sunA * Math.PI) * HZ * 0.75; const gl = g.createRadialGradient(sx, sy, 4, sx, sy, 70); gl.addColorStop(0, alpha(light, 0.9)); gl.addColorStop(1, alpha(light, 0)); g.fillStyle = gl; g.beginPath(); g.arc(sx, sy, 70, 0, TAU); g.fill(); g.fillStyle = light; g.beginPath(); g.arc(sx, sy, 22, 0, TAU); g.fill(); }
        if (moonA >= 0 && moonA <= 1 && night > 0.05) { const mx = W * (0.1 + 0.8 * moonA), my = HZ - Math.sin(moonA * Math.PI) * HZ * 0.7; g.globalAlpha = Math.min(1, night * 1.5); const mg = g.createRadialGradient(mx, my, 4, mx, my, 50); mg.addColorStop(0, "rgba(240,240,220,.5)"); mg.addColorStop(1, "rgba(240,240,220,0)"); g.fillStyle = mg; g.beginPath(); g.arc(mx, my, 50, 0, TAU); g.fill(); g.fillStyle = "#f4f1d8"; g.beginPath(); g.arc(mx, my, 17, 0, TAU); g.fill(); g.fillStyle = "rgba(180,175,150,.5)"; g.beginPath(); g.arc(mx - 5, my - 3, 4, 0, TAU); g.arc(mx + 6, my + 5, 3, 0, TAU); g.fill(); g.globalAlpha = 1; }
        hills.forEach((pts, hk) => { g.fillStyle = mix(skyBot, "#1b2a2a", hk ? 0.75 : 0.5); g.beginPath(); g.moveTo(0, HZ + 2); for (const [hx, hy] of pts) g.lineTo(hx, hy); g.lineTo(W, HZ + 2); g.closePath(); g.fill(); });
        // water
        const wg = g.createLinearGradient(0, HZ, 0, H); wg.addColorStop(0, mix(skyBot, water, 0.55)); wg.addColorStop(0.35, water); wg.addColorStop(1, shade(water, -0.45));
        g.fillStyle = wg; g.fillRect(-10, HZ, W + 20, H - HZ + 10);
        if (sunA >= 0 && sunA <= 1) { const sx = W * (0.08 + 0.84 * sunA); g.fillStyle = alpha(light, 0.18); for (let y = HZ + 4; y < H; y += 9) { const w = (12 + (y - HZ) * 0.12) * (0.6 + 0.4 * Math.sin(y * 0.3 + bob * 3)); g.fillRect(sx - w / 2, y, w, 2); } }
        g.strokeStyle = alpha(light, 0.14); g.lineWidth = 1.5;
        const lines = ctx.lowFx ? 18 : 40;
        for (let n = 0; n < lines; n++) { const yy = HZ + ((n * 37) % 100) / 100 * (H - HZ), sc = 0.3 + (yy - HZ) / (H - HZ), xx = ((n * 173 + bob * 12 * sc) % (W + 80)) - 40; g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + 26 * sc, yy); g.stroke(); }
        // lily pads + reeds on the right shore
        for (const [lx, ly, lr] of [[0.82, 0.62, 16], [0.9, 0.7, 22], [0.7, 0.55, 10]]) { g.fillStyle = mix("#3f7a3a", water, 0.3 + night * 0.4); g.beginPath(); g.ellipse(W * lx, H * ly, lr, lr * 0.4, 0, 0.3, TAU - 0.1); g.fill(); }
        g.strokeStyle = mix("#355c2a", "#0d1a10", night); g.lineWidth = 3;
        for (let n = 0; n < 9; n++) { const rx = W - 18 - n * 11, ry = H * 0.98; g.beginPath(); g.moveTo(rx, ry); g.quadraticCurveTo(rx - 6 + Math.sin(bob + n) * 3, ry - 60, rx - 10 + Math.sin(bob * 1.3 + n) * 5, ry - 110 - (n % 3) * 18); g.stroke(); }
        for (const r of ripples) { if (r.d > 0) continue; g.strokeStyle = `rgba(230,250,255,${Math.max(0, r.a)})`; g.lineWidth = 1.5; g.beginPath(); g.ellipse(r.x, r.y, r.r, r.r * 0.35, 0, 0, TAU); g.stroke(); }
        // fish shadow while reeling
        const d = state === "cast" ? castPower * t : curD();
        let [bx, by, bs] = bobberPos(d);
        if (state === "reel") { const off = Math.sin(fight.phase * 2) * 18 * bs * (fight.surge > 0 ? 2 : 1); g.fillStyle = "rgba(0,10,20,.3)"; g.beginPath(); g.ellipse(bx + off + 10 * bs, by + 16 * bs, 30 * bs * (0.6 + fight.fish.pull), 9 * bs, Math.sin(fight.phase) * 0.3, 0, TAU); g.fill(); }
        // dock
        const dg = g.createLinearGradient(0, DOCK_Y, 0, DOCK_Y + 30); dg.addColorStop(0, mix("#a8794a", "#2a2018", night * 0.7)); dg.addColorStop(1, mix("#6b4a2a", "#15100b", night * 0.7));
        g.fillStyle = mix("#5a3e22", "#120d08", night * 0.7);
        for (const px of [0.04, 0.13, 0.22]) g.fillRect(W * px * (port ? 1.25 : 1), DOCK_Y + 20, 10, H - DOCK_Y);
        g.fillStyle = dg; g.fillRect(-10, DOCK_Y, W * (port ? 0.34 : 0.28), 26);
        g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 1; for (let px = 0; px < W * (port ? 0.34 : 0.28); px += 26) { g.beginPath(); g.moveTo(px, DOCK_Y); g.lineTo(px, DOCK_Y + 26); g.stroke(); }
        // angler (sitting) + rod
        const ax = W * (port ? 0.22 : 0.18), ay = DOCK_Y;
        const body = mix("#2f4858", "#0b1218", night * 0.8);
        g.fillStyle = body; rr(g, ax - 16, ay - 52, 30, 46, 10).fill();
        g.beginPath(); g.arc(ax, ay - 64, 13, 0, TAU); g.fill();
        g.fillStyle = mix("#d9a441", "#3a2c12", night * 0.7); g.beginPath(); g.ellipse(ax, ay - 74, 22, 6, 0, 0, TAU); g.fill(); rr(g, ax - 11, ay - 90, 22, 16, 5).fill();
        g.fillStyle = body; rr(g, ax - 2, ay - 12, 34, 12, 5).fill(); rr(g, ax + 24, ay - 12, 10, 34, 4).fill();
        const tension = state === "reel" ? fight.tension : 0;
        const bend = state === "reel" ? 30 + tension * 50 : state === "bite" ? 22 : 8;
        const charging = state === "charge" ? power : 0;
        const tipX = TIP[0] - charging * 70, tipY = TIP[1] + bend * 0.6 - charging * 40 + (state === "reel" ? Math.sin(bob * 30) * tension * 3 : 0);
        g.strokeStyle = "#3b2a1a"; g.lineWidth = 4; g.lineCap = "round";
        g.beginPath(); g.moveTo(ax + 10, ay - 36); g.quadraticCurveTo((ax + tipX) / 2, (ay - 36 + tipY) / 2 - 20 + bend * 0.4, tipX, tipY); g.stroke();
        // line + bobber
        if (state === "cast") { const h = Math.sin(t * Math.PI) * H * 0.18; by -= h; }
        if (state !== "idle" && state !== "charge" && !(state === "lost" && t < 0.3) && state !== "caught") {
          const yb = by + Math.sin(bob * 2.5) * 2 * bs + dip * 9 * bs;
          g.strokeStyle = state === "reel" && tension > 0.85 ? "rgba(255,120,120,.9)" : "rgba(255,255,255,.75)"; g.lineWidth = 1.2;
          const sag = state === "reel" ? (1 - tension) * 40 : 50;
          g.beginPath(); g.moveTo(tipX, tipY); g.quadraticCurveTo((tipX + bx) / 2, Math.max(tipY, yb) + sag, bx, yb); g.stroke();
          if (dip < 0.9 || state === "reel") {
            const r = 7 * bs;
            g.fillStyle = "#fff"; g.beginPath(); g.arc(bx, yb, r, 0, Math.PI); g.fill();
            g.fillStyle = "#e5484d"; g.beginPath(); g.arc(bx, yb, r, Math.PI, TAU); g.fill();
            g.fillStyle = "#222"; g.fillRect(bx - 1, yb - r - 5 * bs, 2, 5 * bs);
          }
          if (state === "bite") {
            const pulse = (bob * 6) % 1;
            g.strokeStyle = `rgba(255,230,120,${1 - pulse})`; g.lineWidth = 4; g.beginPath(); g.ellipse(bx, yb, (20 + pulse * 40) * bs, (8 + pulse * 16) * bs, 0, 0, TAU); g.stroke();
            text(g, "!", bx, yb - 46 * bs - 10, { size: 46, color: "#ffe066", weight: 900, shadow: "rgba(0,0,0,.6)" });
          }
        }
        if (night > 0.3 && !ctx.lowFx) for (let n = 0; n < 8; n++) { const fx2 = W * (0.55 + 0.4 * ((n * 0.37 + Math.sin(bob * 0.3 + n)) % 1)), fy = HZ + 30 + (n * 53 % 120) + Math.sin(bob * 1.7 + n) * 10; g.globalAlpha = night * (0.4 + 0.6 * Math.abs(Math.sin(bob * 2 + n))); g.fillStyle = "#fff3a0"; g.beginPath(); g.arc(fx2, fy, 2.2, 0, TAU); g.fill(); }
        g.globalAlpha = 1;
        fx.draw(g);
        g.restore();
        const big = ctx.bigUI ? 1.15 : 1;
        // power meter
        if (state === "charge") {
          const mx = ax - 60, my = ay - 190, mh = 160;
          g.fillStyle = "rgba(0,0,0,.45)"; rr(g, mx - 4, my - 4, 30, mh + 8, 10).fill();
          const pg = g.createLinearGradient(0, my + mh, 0, my); pg.addColorStop(0, "#69db7c"); pg.addColorStop(0.6, "#ffd43b"); pg.addColorStop(1, "#ff6b6b");
          g.fillStyle = pg; rr(g, mx, my + mh * (1 - power), 22, mh * power, 7).fill();
          text(g, "Power", mx + 11, my - 18, { size: 15 * big, color: "#fff", shadow: "rgba(0,0,0,.6)" });
        }
        // tension bar
        if (state === "reel") {
          const tw = Math.min(W * 0.7, 560), tx = (W - tw) / 2, ty = H - 70;
          g.fillStyle = "rgba(0,0,0,.5)"; rr(g, tx - 10, ty - 44, tw + 20, 96, 14).fill();
          g.fillStyle = "rgba(255,255,255,.12)"; rr(g, tx, ty, tw, 22, 8).fill();
          g.fillStyle = "rgba(255,80,80,.35)"; rr(g, tx + tw * 0.82, ty, tw * 0.18, 22, 8).fill();
          const tc = fight.tension < 0.6 ? ctx.pal.good : fight.tension < 0.82 ? ctx.pal.warn : ctx.pal.bad;
          g.fillStyle = tc; rr(g, tx, ty, Math.max(8, tw * Math.min(1, fight.tension)), 22, 8).fill();
          text(g, held ? "Reeling…" : "Hold to reel · let go in the red", tx, ty - 26, { size: 16 * big, color: "#fff", align: "left" });
          const lp = clamp(fight.dist / dist0, 0, 1);
          text(g, "Line", tx + tw - 140, ty - 26, { size: 14 * big, color: "#cfe9f2", align: "left" });
          g.fillStyle = "rgba(255,255,255,.2)"; g.fillRect(tx + tw - 100, ty - 28, 100, 4);
          g.fillStyle = "#9fe3ff"; g.beginPath(); g.arc(tx + tw - 100 + 100 * lp, ty - 26, 6, 0, TAU); g.fill();
          if (fight.surge > 0) text(g, "It's pulling!", W / 2, ty + 36, { size: 15 * big, color: "#ffd8a8" });
        }
        if (state === "idle" && !logOpen) text(g, ctx.tv ? "Hold A to charge, let go to cast" : "Hold to charge your cast, let go to throw", W / 2, H - 40, { size: 18 * big, color: "#fff", shadow: "rgba(0,0,0,.6)" });
        if (state === "wait") text(g, "Waiting for a bite…", W / 2, H - 40, { size: 17 * big, color: "rgba(255,255,255,.8)", shadow: "rgba(0,0,0,.6)" });
        if (state === "bite") text(g, "Strike now!", W / 2, H - 40, { size: 24 * big, color: "#ffe066", weight: 900, shadow: "rgba(0,0,0,.6)" });
        if (msgT > 0 && state !== "caught") text(g, msg, W / 2, H * 0.3, { size: 22 * big, color: "#fff", shadow: "rgba(0,0,0,.7)" });
        // time of day chip
        text(g, tod.name[0].toUpperCase() + tod.name.slice(1), W / 2, 36, { size: 18 * big, color: "#fff", shadow: "rgba(0,0,0,.5)" });
        // caught card
        if (state === "caught" && card) {
          const cw = Math.min(W - 40, 420), ch = 250, cx = (W - cw) / 2, cy = H * 0.28;
          g.fillStyle = "rgba(10,25,35,.88)"; rr(g, cx, cy, cw, ch, 20).fill();
          g.strokeStyle = alpha(card.fish.c1, 0.8); g.lineWidth = 3; rr(g, cx, cy, cw, ch, 20).stroke();
          drawFish(g, W / 2, cy + 82, Math.min(cw * 0.6, 120 + card.fish.max), card.fish);
          text(g, card.fish.name, W / 2, cy + 150, { size: 26 * big, color: "#fff", weight: 900 });
          text(g, `${card.size} cm · ${"★".repeat(RARITY[card.fish.rarity].stars)} ${card.fish.rarity}`, W / 2, cy + 184, { size: 17 * big, color: "#ffe8a3" });
          text(g, (relax ? "" : `+${card.pts} points`) + (card.isNew ? (relax ? "" : " · ") + "New for your log!" : ""), W / 2, cy + 218, { size: 17 * big, color: card.isNew ? "#9ff0c0" : "#cfe9f2" });
        }
        // canvas buttons
        const btn = (b) => { g.fillStyle = "rgba(10,25,35,.6)"; rr(g, b.x, b.y, b.w, b.h, 14).fill(); g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 1.5; rr(g, b.x, b.y, b.w, b.h, 14).stroke(); text(g, b.label, b.x + b.w / 2, b.y + b.h / 2, { size: 17, color: "#fff" }); };
        btn(BTN.log); if (relax) btn(BTN.fin);
        if (!relax && SESSION - elapsed < 10 && !finished) text(g, String(Math.max(0, Math.ceil(SESSION - elapsed))), W - 50, 40, { size: 34, color: "#ffd8a8", weight: 900, shadow: "rgba(0,0,0,.6)" });
        // collection log
        if (logOpen) {
          g.fillStyle = "rgba(6,16,24,.94)"; g.fillRect(0, 0, W, H);
          text(g, `Fish log · ${species()} of ${FISH.length}`, W / 2, 40, { size: 26 * big, color: "#fff", weight: 900 });
          const colsN = port ? 3 : 6, rowsN = Math.ceil(FISH.length / colsN), gx = 16, gy = 76, cw = (W - gx * 2) / colsN, ch = Math.min(150, (H - gy - 50) / rowsN);
          FISH.forEach((fi, i) => {
            const c = i % colsN, r = Math.floor(i / colsN), x = gx + c * cw, y = gy + r * ch, e = log[fi.id];
            g.fillStyle = e ? "rgba(255,255,255,.07)" : "rgba(255,255,255,.03)"; rr(g, x + 4, y + 4, cw - 8, ch - 8, 10).fill();
            drawFish(g, x + cw / 2, y + ch * 0.36, Math.min(cw * 0.55, ch * 0.9), fi, !!e);
            text(g, e ? fi.name : "???", x + cw / 2, y + ch * 0.68, { size: Math.min(15, ch * 0.13), color: e ? "#fff" : "#7b8a96" });
            text(g, e ? `best ${e.best} cm · ×${e.n}` : fi.times.join(" / "), x + cw / 2, y + ch * 0.86, { size: Math.min(12.5, ch * 0.105), color: e ? "#ffe8a3" : "#6f7f8c", weight: 600 });
          });
          text(g, ctx.tv ? "Press any button to close" : "Tap or press any key to close", W / 2, H - 22, { size: 15 * big, color: "#9fb3c0" });
        }
      },
    };
  },
};
