// Putt Park — top-down mini golf on 18 original holes. Pull back to putt (or
// aim with the D-pad and hold A for power). Hot-seat for up to 4 players.
import { particles, shaker, text, circle, rr, fillRR, clamp, lerp, TAU, alpha, shade, ease } from "../lib/draw.js";
import { HOLES, buildHole, stepBall, shoot, courseHoles, parTotal, totalStrokes, scoreName, spinnerAt, sliderAt, pointInPoly, BALL_R, CUP_R, MAX_STROKES, G } from "../logic/putt.js";

const TURF = "#4caf50", TURF2 = "#45a349";

export default {
  size: (aspect) => (aspect < 0.85 ? [420, Math.round(clamp(420 / aspect, 700, 940))] : [Math.round(clamp(600 * aspect, 760, 1100)), 600]),
  realtime: true,
  touch: "none",
  create(ctx, saved) {
    const { W, H } = ctx;
    const fx = particles(ctx.lowFx ? 120 : 500), shake = shaker();
    const players = ctx.players || 1;
    const names = Array.from({ length: players }, (_, i) => (i === 0 && players === 1 ? ctx.profile || "You" : "P" + (i + 1)));
    const pcol = ctx.pal.players;
    const course = saved?.course || ctx.opt("course") || "front";
    const list = courseHoles(course);
    const scores = saved?.scores || Array.from({ length: players }, () => list.map(() => null));
    let hi = saved?.hi ?? 0;            // index into list
    let cur = saved?.cur ?? 0;          // current player
    let strokes = saved?.strokes ?? 0;
    let ot = saved?.ot ?? 0;            // obstacle clock
    let hole = null, ball = null, lastPos = null;
    let state = "intro", stateT = 0, msg = "", msgSub = "", msgT = 0;
    let aim = -Math.PI / 2, power = 0, charging = false, chargeT = 0, osc = false, oscDir = 1, holdLR = 0;
    let drag = null, cache = null, cacheKey = "", view = null, sinkT = 0, bumpFlash = new Map(), waterSplash = null, hintT = 9;
    let pickedUp = false, dryCourse = true, aces = 0, time = 0;

    function setupHole(keepBall) {
      hole = buildHole(HOLES[list[hi]]);
      view = computeView();
      cacheKey = "";
      if (!keepBall) {
        ball = { x: hole.tee[0], y: hole.tee[1], vx: 0, vy: 0, still: true, tunnelCd: 0 };
        strokes = 0;
      }
      lastPos = [ball.x, ball.y];
      aimAtCup();
    }
    function aimAtCup() { aim = Math.atan2(hole.cup[1] - ball.y, hole.cup[0] - ball.x); }
    function computeView() {
      const b = hole.bounds, m = 14;
      const hw = b.maxX - b.minX + m * 2, hh = b.maxY - b.minY + m * 2;
      const land = W > H;
      const area = land ? { x: 8, y: 8, w: W - 196, h: H - 16 } : { x: 8, y: 64, w: W - 16, h: H - 64 - 66 };
      const s0 = Math.min(area.w / hw, area.h / hh), s1 = Math.min(area.w / hh, area.h / hw);
      const rot = s1 > s0 * 1.1;
      return { s: rot ? s1 : s0, rot, ox: area.x + area.w / 2, oy: area.y + area.h / 2, cx: (b.minX + b.maxX) / 2, cy: (b.minY + b.maxY) / 2, area, land };
    }
    const toS = (x, y) => (view.rot ? [view.ox - (y - view.cy) * view.s, view.oy + (x - view.cx) * view.s] : [view.ox + (x - view.cx) * view.s, view.oy + (y - view.cy) * view.s]);
    const dToW = (dx, dy) => (view.rot ? [dy / view.s, -dx / view.s] : [dx / view.s, dy / view.s]);
    function worldTransform(g) {
      g.translate(view.ox, view.oy);
      if (view.rot) g.rotate(Math.PI / 2);
      g.scale(view.s, view.s);
      g.translate(-view.cx, -view.cy);
    }

    function startTurn() {
      state = "intro"; stateT = 0;
      const d = HOLES[list[hi]];
      msg = `Hole ${list[hi] + 1} · Par ${d.par}`;
      msgSub = players > 1 ? `${names[cur]}'s turn` : d.name;
      msgT = 1.6;
      ctx.sfx("select");
      save();
    }
    function save() { ctx.save(); }

    /* ------------------------------------------------------------ shots */
    function fire(p) {
      if (state !== "aim" || p < 0.03) { charging = false; osc = false; power = 0; return; }
      lastPos = [ball.x, ball.y];
      shoot(ball, aim, p);
      strokes++;
      state = "roll"; stateT = 0; charging = false; osc = false; power = 0; drag = null; hintT = 0;
      ctx.sfx("hit", { pitch: 1.4 + p * 0.4 }); ctx.haptic("light");
    }
    const ev = { holed: false, water: false, wall: 0, bumper: false, tunnel: false, sand: false, out: false, lip: false };
    function roll(dt) {
      ev.holed = ev.water = ev.bumper = ev.tunnel = ev.out = ev.lip = false; ev.wall = 0;
      const wasSand = ev.sand;
      stepBall(hole, ball, ot, dt, ev);
      if (ev.wall > 30) { ctx.sfx("bounce", { pitch: clamp(0.6 + ev.wall / 500, 0.6, 1.4) }); if (ev.wall > 200) ctx.haptic("light"); }
      if (ev.bumper) {
        ctx.sfx("bounce", { pitch: 1.8 });
        for (const m of hole.bumpers) if (Math.hypot(ball.x - m.x, ball.y - m.y) < m.r + BALL_R + 3) bumpFlash.set(m, 0.25);
      }
      if (ev.sand && !wasSand) ctx.sfx("thud", { pitch: 1.3 });
      if (ev.tunnel) { ctx.sfx("whoosh"); burstW(ball.x, ball.y, "#3b2b1e", 10); }
      if (ev.lip) ctx.sfx("tick");
      if (ev.holed) return holed();
      if (ev.water || ev.out) return splash();
      if (ball.still || stateT > 25) { ball.vx = ball.vy = 0; ball.still = true; return stopped(); }
    }
    function burstW(x, y, color, n) { const [sx, sy] = toS(x, y); fx.burst(sx, sy, { n: ctx.lowFx ? Math.ceil(n / 3) : n, color, speed: 90, life: 0.5 }); }
    function holed() {
      state = "sink"; sinkT = 0; pickedUp = false;
      const d = HOLES[list[hi]];
      scores[cur][hi] = strokes;
      msg = scoreName(strokes, d.par); msgSub = `${strokes} stroke${strokes === 1 ? "" : "s"}`; msgT = 2;
      const good = strokes <= d.par;
      ctx.sfx(strokes === 1 ? "win" : good ? "coin" : "place"); ctx.haptic(good ? "success" : "light");
      const [sx, sy] = toS(hole.cup[0], hole.cup[1]);
      fx.burst(sx, sy, { n: ctx.lowFx ? 12 : strokes <= d.par ? 60 : 20, color: ["#ffd166", "#fff", pcol[cur], "#ff6b8b"], speed: 220, life: 1.1, gravity: 160 });
      if (strokes === 1) { ctx.badge("ace"); shake.add(6); }
      save();
    }
    function splash() {
      const [sx, sy] = toS(ball.x, ball.y);
      waterSplash = { x: sx, y: sy, t: 0 };
      fx.burst(sx, sy, { n: ctx.lowFx ? 10 : 34, color: ["#bfe9ff", "#fff", "#5ab4e8"], speed: 160, life: 0.7, gravity: 300, angle: -Math.PI / 2, spread: 2.6 });
      ctx.sfx("explode", { pitch: 2.2 }); ctx.haptic("warn");
      strokes++; dryCourse = false;
      msg = "Splash!"; msgSub = "+1 stroke penalty"; msgT = 1.4;
      ball.x = lastPos[0]; ball.y = lastPos[1]; ball.vx = ball.vy = 0; ball.still = true; ball.tunnelCd = 0;
      state = "wait"; stateT = 0;
      checkPickup();
    }
    function stopped() {
      state = "aim"; stateT = 0;
      if (!checkPickup()) { aimAtCup(); save(); }
    }
    function checkPickup() {
      if (strokes >= MAX_STROKES) {
        scores[cur][hi] = MAX_STROKES;
        msg = "Picked up"; msgSub = `${MAX_STROKES} strokes`; msgT = 1.6;
        state = "sink"; sinkT = 1; pickedUp = true; ctx.sfx("error");
        save();
        return true;
      }
      return false;
    }
    function nextTurn() {
      // next player who hasn't finished this hole, else the scorecard
      for (let k = 1; k <= players; k++) {
        const p = (cur + k) % players;
        if (scores[p][hi] == null) { cur = p; ball = null; setupHole(false); startTurn(); return; }
      }
      state = "card"; stateT = 0; ctx.sfx("card");
      save();
    }
    function advanceFromCard() {
      if (hi + 1 >= list.length) return finish();
      hi++;
      // the player with the best score so far tees off first
      cur = 0;
      setupHole(false);
      startTurn();
    }
    function finish() {
      state = "done";
      const totals = scores.map((r) => totalStrokes(r));
      const par = parTotal(list);
      const best = Math.min(...totals), winners = totals.map((t, i) => (t === best ? i : -1)).filter((i) => i >= 0);
      const rel = (t) => (t === par ? "even par" : t < par ? `${par - t} under par` : `${t - par} over par`);
      if (players === 1) {
        if (totals[0] < par) ctx.badge("under");
        if (dryCourse && list.length === 18) ctx.badge("dry");
        ctx.end({ won: true, score: totals[0], title: totals[0] <= par ? "Great round!" : "Round complete", detail: `${totals[0]} strokes · ${rel(totals[0])} (par ${par})` });
      } else {
        const title = winners.length > 1 ? "It's a tie!" : `${names[winners[0]]} wins!`;
        ctx.end({ won: true, score: best, title, detail: totals.map((t, i) => `${names[i]} ${t}`).join(" · ") + ` (par ${par})` });
      }
    }

    /* ----------------------------------------------------------- update */
    function update(dt) {
      time += dt; stateT += dt; ot += dt;
      if (msgT > 0) msgT -= dt;
      if (hintT > 0 && state === "aim") hintT -= dt * 0.25;
      fx.update(dt); shake.update(dt);
      for (const [m, v] of bumpFlash) { if (v - dt <= 0) bumpFlash.delete(m); else bumpFlash.set(m, v - dt); }
      if (waterSplash) { waterSplash.t += dt; if (waterSplash.t > 1) waterSplash = null; }
      if (state === "intro" && stateT > 0.9) { state = "aim"; stateT = 0; }
      if (state === "wait" && stateT > 1.1) { state = "aim"; stateT = 0; aimAtCup(); save(); }
      if (state === "roll") roll(dt);
      if (state === "sink") { sinkT += dt; if (sinkT > 1.9) nextTurn(); }
      if (state === "aim") {
        // keyboard aiming with acceleration
        const l = ctx.held("left"), r = ctx.held("right");
        if (l || r) { holdLR += dt; const sp = holdLR < 0.35 ? 0.5 : holdLR < 1 ? 1.4 : 2.6; aim += (r ? 1 : -1) * sp * dt; }
        else holdLR = 0;
        if (charging || osc) {
          chargeT += dt;
          power += oscDir * dt * 0.75;
          if (power >= 1) { power = 1; oscDir = -1; }
          if (power <= 0) { power = 0; oscDir = 1; }
        }
      }
    }

    /* ------------------------------------------------------------- draw */
    function buildCache() {
      const ratio = ctx.canvas.width / W;
      const key = ctx.canvas.width + "x" + ctx.canvas.height + ":" + list[hi];
      if (cacheKey === key && cache) return;
      cacheKey = key;
      if (!cache) cache = document.createElement("canvas");
      cache.width = ctx.canvas.width; cache.height = ctx.canvas.height;
      const c = cache.getContext("2d");
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      drawBackground(c);
      c.save(); worldTransform(c); drawStatic(c); c.restore();
    }
    function drawBackground(c) {
      const grd = c.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, "#1f4d2c"); grd.addColorStop(1, "#16391f");
      c.fillStyle = grd; c.fillRect(0, 0, W, H);
      // hedge dots + flowers around the course
      let s = 1234 + list[hi] * 77;
      const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
      for (let i = 0; i < 70; i++) { c.fillStyle = r() < 0.5 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.08)"; c.beginPath(); c.arc(r() * W, r() * H, 6 + r() * 18, 0, TAU); c.fill(); }
      for (let i = 0; i < 26; i++) { const x = r() * W, y = r() * H; circle(c, x, y, 3, ["#ff8fa3", "#ffd166", "#fff", "#b79cff"][(r() * 4) | 0]); circle(c, x, y, 1.2, "#ffe08a"); }
    }
    function polyPath(c, p) { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); }
    function drawStatic(c) {
      const h = hole;
      // shadow under the course
      c.save(); c.translate(3, 5); polyPath(c, h.outer); c.fillStyle = "rgba(0,0,0,.35)"; c.fill(); c.restore();
      // turf with mowing stripes
      c.save(); polyPath(c, h.outer); c.clip();
      c.fillStyle = TURF; c.fillRect(h.bounds.minX - 20, h.bounds.minY - 20, h.bounds.maxX - h.bounds.minX + 40, h.bounds.maxY - h.bounds.minY + 40);
      c.fillStyle = TURF2;
      for (let y = h.bounds.minY - 20, k = 0; y < h.bounds.maxY + 20; y += G * 0.75, k++) if (k % 2) c.fillRect(h.bounds.minX - 20, y, h.bounds.maxX - h.bounds.minX + 40, G * 0.75);
      // slopes: shaded zones with chevrons
      for (const s of h.slopes) {
        if (s.poly) {
          polyPath(c, s.poly); c.fillStyle = "rgba(255,255,255,.07)"; c.fill();
        } else {
          const grd = c.createRadialGradient(s.cx, s.cy, 0, s.cx, s.cy, s.r);
          if (s.k > 0) { grd.addColorStop(0, "rgba(255,255,220,.28)"); grd.addColorStop(1, "rgba(255,255,220,0)"); }
          else { grd.addColorStop(0, "rgba(0,40,0,.32)"); grd.addColorStop(1, "rgba(0,40,0,0)"); }
          c.fillStyle = grd; c.beginPath(); c.arc(s.cx, s.cy, s.r, 0, TAU); c.fill();
        }
      }
      // sand
      for (const p of h.sand) {
        polyPath(c, p); c.fillStyle = "#e8d29a"; c.fill();
        c.lineWidth = 3; c.strokeStyle = "#d4b874"; c.stroke();
        c.save(); polyPath(c, p); c.clip();
        let s = p[0] * 7 + p[1] * 13;
        const r = () => ((s = (Math.imul(s | 0, 1664525) + 1013904223) >>> 0) / 4294967296);
        const bb = bbox(p);
        for (let i = 0; i < 60; i++) circle(c, bb[0] + r() * (bb[2] - bb[0]), bb[1] + r() * (bb[3] - bb[1]), 0.9, "rgba(150,120,60,.4)");
        c.restore();
      }
      // water base
      for (const p of h.water) {
        polyPath(c, p); c.fillStyle = "#2f8fd0"; c.fill();
        c.lineWidth = 4; c.strokeStyle = "#7fc8ee"; c.stroke();
      }
      // tee mat
      c.save(); c.translate(h.tee[0], h.tee[1]);
      fillRR(c, -14, -10, 28, 20, 5, "rgba(20,80,30,.55)");
      c.restore();
      // tunnels: entrance hole + exit arch
      for (const t of h.tunnels) {
        circle(c, t.ax, t.ay, 14, "#5a4632"); circle(c, t.ax, t.ay, 11, "#1a120b");
        c.save(); c.translate(t.bx, t.by); c.rotate(t.dir + Math.PI / 2);
        c.fillStyle = "#5a4632"; c.beginPath(); c.arc(0, 6, 14, Math.PI, 0); c.lineTo(14, 10); c.lineTo(-14, 10); c.closePath(); c.fill();
        c.fillStyle = "#1a120b"; c.beginPath(); c.arc(0, 8, 9, Math.PI, 0); c.closePath(); c.fill();
        c.restore();
      }
      // cup
      circle(c, h.cup[0], h.cup[1], CUP_R + 2.5, "rgba(255,255,255,.75)");
      circle(c, h.cup[0], h.cup[1], CUP_R, "#14210f");
      circle(c, h.cup[0] - 1.5, h.cup[1] - 1.5, CUP_R - 3, "#0a1206");
      c.restore();
      // walls: wooden rails
      c.lineJoin = "round"; c.lineCap = "round";
      for (const p of h.walls) {
        polyPath(c, p);
        c.lineWidth = 9; c.strokeStyle = "#6b4423"; c.stroke();
        c.lineWidth = 5; c.strokeStyle = "#a8743f"; c.stroke();
        c.lineWidth = 1.5; c.strokeStyle = "rgba(255,230,180,.45)"; c.stroke();
      }
      for (const p of h.islands) { polyPath(c, p); c.fillStyle = "#3b7a3f"; c.fill(); c.lineWidth = 5; c.strokeStyle = "#a8743f"; c.stroke(); }
    }
    function bbox(p) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return [a, b, c, d]; }

    function drawDynamic(g) {
      const h = hole;
      // water shimmer
      for (const p of h.water) {
        g.save(); polyPath(g, p); g.clip();
        const bb = bbox(p);
        g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 1.5;
        for (let y = bb[1] + 6; y < bb[3]; y += 12) {
          g.beginPath();
          for (let x = bb[0]; x <= bb[2]; x += 8) g.lineTo(x, y + Math.sin(x * 0.12 + time * 2.4 + y) * 2);
          g.stroke();
        }
        g.restore();
      }
      // slope chevrons drift in the push direction
      for (const s of h.slopes) {
        if (!s.poly) {
          const n = 8;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU, ph = ((time * 0.5) % 1);
            const rr_ = s.k > 0 ? lerp(s.r * 0.25, s.r * 0.9, ph) : lerp(s.r * 0.9, s.r * 0.25, ph);
            g.globalAlpha = 0.35 * Math.sin(ph * Math.PI);
            chevron(g, s.cx + Math.cos(a) * rr_, s.cy + Math.sin(a) * rr_, s.k > 0 ? a : a + Math.PI);
          }
          g.globalAlpha = 1;
          continue;
        }
        const bb = bbox(s.poly), ang = Math.atan2(s.fy, s.fx), ph = (time * 0.6) % 1;
        g.save(); polyPath(g, s.poly); g.clip();
        g.globalAlpha = 0.3;
        const step = 34;
        for (let x = bb[0] + 20; x < bb[2]; x += step) for (let y = bb[1] + 10; y < bb[3] + step; y += step) chevron(g, x + Math.cos(ang) * ph * step, y + Math.sin(ang) * ph * step, ang);
        g.restore(); g.globalAlpha = 1;
      }
      // bumpers: red and cream mushrooms
      for (const m of h.bumpers) {
        const f = bumpFlash.get(m) || 0, r = m.r * (1 + f * 0.6);
        circle(g, m.x + 2, m.y + 3, r, "rgba(0,0,0,.25)");
        circle(g, m.x, m.y, r, f > 0 ? "#ffb3c1" : "#e5484d");
        circle(g, m.x, m.y, r * 0.62, "#fff3e0");
        circle(g, m.x - r * 0.3, m.y - r * 0.3, r * 0.18, "rgba(255,255,255,.8)");
      }
      // sliders: striped logs
      for (const s of h.sliders) {
        const p = sliderAt(s, ot);
        g.save(); g.translate(p.x, p.y);
        g.fillStyle = "rgba(0,0,0,.25)"; rr(g, -s.w / 2 + 2, -s.h / 2 + 3, s.w, s.h, 5).fill();
        g.fillStyle = "#8a5a2b"; rr(g, -s.w / 2, -s.h / 2, s.w, s.h, 5).fill();
        g.fillStyle = "#f2b705"; for (let x = -s.w / 2 + 6; x < s.w / 2 - 4; x += 14) g.fillRect(x, -s.h / 2 + 2, 6, s.h - 4);
        g.restore();
      }
      // spinners: four-petal whirligigs (two arms) with a flower hub
      for (const s of h.spinners) {
        const p = spinnerAt(s, ot);
        g.save(); g.translate(s.x, s.y); g.rotate(p.a);
        g.fillStyle = "rgba(0,0,0,.25)"; rr(g, -s.len + 2, -4 + 3, s.len * 2, 8, 4).fill();
        const grd = g.createLinearGradient(-s.len, 0, s.len, 0);
        grd.addColorStop(0, "#9b5cf0"); grd.addColorStop(0.5, "#d9c2ff"); grd.addColorStop(1, "#9b5cf0");
        g.fillStyle = grd; rr(g, -s.len, -4.5, s.len * 2, 9, 4.5).fill();
        for (const e of [-1, 1]) { circle(g, e * s.len, 0, 6, "#ffd166"); }
        g.restore();
        for (let i = 0; i < 5; i++) { const a = p.a * 0.5 + (i / 5) * TAU; circle(g, s.x + Math.cos(a) * 5, s.y + Math.sin(a) * 5, 4, "#ff8fa3"); }
        circle(g, s.x, s.y, 4, "#ffd166");
      }
    }
    function chevron(g, x, y, a) {
      g.save(); g.translate(x, y); g.rotate(a);
      g.strokeStyle = "#fff"; g.lineWidth = 3; g.lineCap = "round"; g.lineJoin = "round";
      g.beginPath(); g.moveTo(-5, -7); g.lineTo(3, 0); g.lineTo(-5, 7); g.stroke();
      g.restore();
    }
    function drawBall(g) {
      if (!ball) return;
      let r = BALL_R, x = ball.x, y = ball.y;
      if (state === "sink") {
        if (pickedUp) return;
        r *= 1 - sinkT * 2.2;
        if (r < 0.5) return;
      }
      circle(g, x + 1.5, y + 2.5, r, "rgba(0,0,0,.3)");
      circle(g, x, y, r, "#fff");
      circle(g, x - r * 0.3, y - r * 0.35, r * 0.35, "#ffffff");
      g.strokeStyle = shade(pcol[cur], -0.1); g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, Math.max(0.1, r - 0.8), 0, TAU); g.stroke();
    }
    function drawAim(g) {
      if (state !== "aim" || !ball) return;
      const p = drag ? drag.p : charging || osc ? power : 0;
      // dotted guide
      const len = 40 + 160 * (p || 0.25);
      const ca = Math.cos(aim), sa = Math.sin(aim);
      g.save();
      g.fillStyle = "rgba(255,255,255,.85)";
      for (let d = 12; d < len; d += 9) { const k = 1 - d / (len + 20); circle(g, ball.x + ca * d, ball.y + sa * d, 1.8 * k + 0.6, alpha("#ffffff", 0.35 + 0.6 * k)); }
      // arrow head
      const ax = ball.x + ca * len, ay = ball.y + sa * len;
      g.translate(ax, ay); g.rotate(aim);
      g.fillStyle = "#fff"; g.beginPath(); g.moveTo(7, 0); g.lineTo(-5, -5); g.lineTo(-5, 5); g.closePath(); g.fill();
      g.restore();
      // pull band when dragging
      if (drag && drag.p > 0.02) {
        g.strokeStyle = alpha(pcol[cur], 0.9); g.lineWidth = 2.5; g.setLineDash([3, 4]);
        g.beginPath(); g.moveTo(ball.x, ball.y); g.lineTo(ball.x - ca * (14 + 50 * drag.p), ball.y - sa * (14 + 50 * drag.p)); g.stroke(); g.setLineDash([]);
      }
    }
    function powerMeter(g) {
      if (state !== "aim") return;
      const p = drag ? drag.p : charging || osc ? power : null;
      const land = view.land;
      const x = land ? W - 150 : 24, y = land ? H - 50 : H - 52, w = land ? 130 : W - 48, hgt = 14;
      fillRR(g, x, y, w, hgt, 7, "rgba(0,0,0,.35)");
      if (p != null) {
        const grd = g.createLinearGradient(x, 0, x + w, 0);
        grd.addColorStop(0, "#7ee081"); grd.addColorStop(0.6, "#ffd166"); grd.addColorStop(1, "#ff5c5c");
        g.fillStyle = grd; rr(g, x, y, Math.max(hgt, w * p), hgt, 7).fill();
      }
      text(g, p != null ? "Power " + Math.round(p * 100) + "%" : ctx.tv ? "Hold OK for power" : "Drag back to putt", x + w / 2, y - 10, { size: 12, color: "rgba(255,255,255,.85)" });
    }
    function flag(g) {
      const [x, y] = toS(hole.cup[0], hole.cup[1]);
      const sunk = state === "sink";
      const lift = sunk ? Math.min(1, sinkT * 3) * 10 : 0;
      g.strokeStyle = "#eee"; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 46 - lift); g.stroke();
      const wave = Math.sin(time * 4) * 3;
      g.fillStyle = "#ff5c5c";
      g.beginPath(); g.moveTo(x, y - 46 - lift); g.quadraticCurveTo(x + 13, y - 42 - lift + wave, x + 24, y - 39 - lift); g.lineTo(x, y - 31 - lift); g.closePath(); g.fill();
      text(g, String(list[hi] + 1), x + 9, y - 39 - lift, { size: 9, color: "#fff" });
    }
    function hudPanel(g) {
      const d = HOLES[list[hi]];
      const land = view.land;
      if (land) {
        const x = W - 180, w = 172;
        fillRR(g, x, 8, w, H - 16, 16, "rgba(0,0,0,.28)");
        text(g, `Hole ${list[hi] + 1}`, x + w / 2, 34, { size: 22, color: "#fff" });
        text(g, d.name, x + w / 2, 58, { size: 13, color: "rgba(255,255,255,.8)" });
        text(g, `Par ${d.par}`, x + w / 2, 82, { size: 15, color: "#ffd166" });
        text(g, `Strokes ${strokes}`, x + w / 2, 108, { size: 15, color: "#fff" });
        for (let i = 0; i < players; i++) {
          const yy = 140 + i * 34, tot = totalStrokes(scores[i]);
          fillRR(g, x + 10, yy, w - 20, 28, 14, i === cur ? alpha(pcol[i], 0.85) : "rgba(255,255,255,.08)");
          text(g, names[i], x + 22, yy + 14, { size: 13, color: "#fff", align: "left" });
          text(g, String(tot), x + w - 22, yy + 14, { size: 13, color: "#fff", align: "right" });
        }
      } else {
        fillRR(g, 8, 6, W - 16, 52, 14, "rgba(0,0,0,.28)");
        text(g, `Hole ${list[hi] + 1} · Par ${d.par}`, 20, 22, { size: 16, color: "#fff", align: "left" });
        text(g, d.name, 20, 43, { size: 12, color: "rgba(255,255,255,.75)", align: "left" });
        text(g, `Strokes ${strokes}`, W - 20, 22, { size: 16, color: "#ffd166", align: "right" });
        if (players > 1) {
          const cw = Math.min(70, (W - 140) / players);
          for (let i = 0; i < players; i++) {
            const xx = W - 20 - (players - i) * (cw + 4);
            fillRR(g, xx, 34, cw, 18, 9, i === cur ? alpha(pcol[i], 0.9) : "rgba(255,255,255,.1)");
            text(g, `${names[i]} ${totalStrokes(scores[i])}`, xx + cw / 2, 43, { size: 11, color: "#fff" });
          }
        } else text(g, `Total ${totalStrokes(scores[0])}`, W - 20, 43, { size: 12, color: "rgba(255,255,255,.75)", align: "right" });
      }
    }
    function banner(g) {
      if (msgT <= 0) return;
      const a = clamp(msgT * 2.5, 0, 1), sc = 0.8 + 0.2 * ease.back(clamp((2 - msgT) * 3, 0, 1));
      g.save(); g.globalAlpha = a;
      g.translate(view.ox, view.oy - 40); g.scale(sc, sc);
      fillRR(g, -150, -38, 300, 76, 20, "rgba(15,30,20,.78)");
      text(g, msg, 0, -10, { size: 26, color: "#fff" });
      text(g, msgSub, 0, 18, { size: 14, color: "rgba(255,255,255,.8)" });
      g.restore();
    }
    function hint(g) {
      if (hintT <= 0 || state !== "aim" || hi > 0 || strokes > 0) return;
      g.globalAlpha = clamp(hintT, 0, 1);
      const y = view.land ? H - 100 : H - 130;
      const x = view.land ? (W - 180) / 2 : W / 2;
      fillRR(g, x - 160, y - 22, 320, 44, 14, "rgba(10,25,15,.75)");
      text(g, ctx.tv ? "◀ ▶ aim · hold OK, release to putt" : "Drag back anywhere, release to putt", x, y - 6, { size: 14, color: "#fff" });
      text(g, ctx.tv ? "or tap OK twice: start the meter, then putt" : "Keys: ◀ ▶ aim · hold Space for power", x, y + 11, { size: 11, color: "rgba(255,255,255,.75)" });
      g.globalAlpha = 1;
    }
    function scorecard(g) {
      const half = list.length > 9 ? (hi < 9 ? 0 : 9) : 0;
      const cols = list.slice(half, half + 9);
      const cw = Math.min(42, (W - 40) / (cols.length + 2.6));
      const tw = cw * (cols.length + 2.6), rowH = 30;
      const th = rowH * (2 + players) + 90;
      const x0 = (W - tw) / 2, y0 = (H - th) / 2;
      g.fillStyle = "rgba(0,0,0,.5)"; g.fillRect(0, 0, W, H);
      fillRR(g, x0 - 14, y0 - 14, tw + 28, th + 28, 18, "#fdf8ec");
      text(g, list.length === 18 ? (half ? "Back nine" : "Front nine") : course === "back" ? "Back nine" : "Front nine", W / 2, y0 + 12, { size: 18, color: "#24452c" });
      const rows = [["Hole", ...cols.map((i) => String(i + 1)), "Tot"], ["Par", ...cols.map((i) => String(HOLES[i].par)), String(parTotal(list))]];
      for (let p = 0; p < players; p++) rows.push([names[p], ...cols.map((_, k) => { const v = scores[p][half + k]; return v == null ? "" : String(v); }), String(totalStrokes(scores[p]))]);
      rows.forEach((row, r) => {
        const y = y0 + 40 + r * rowH;
        if (r >= 2) fillRR(g, x0, y, tw, rowH - 4, 8, alpha(pcol[r - 2], 0.18));
        else if (r === 1) fillRR(g, x0, y, tw, rowH - 4, 8, "rgba(36,69,44,.08)");
        row.forEach((cell, c) => {
          const cx = c === 0 ? x0 + cw * 0.8 : x0 + cw * 1.6 + (c - 1) * cw + cw / 2;
          let color = "#24452c";
          if (r >= 2 && c > 0 && c <= cols.length && cell) { const par = HOLES[cols[c - 1]].par, v = +cell; color = v < par ? "#1f7a3a" : v > par ? "#b03a2e" : "#24452c"; }
          text(g, cell, cx, y + rowH / 2 - 2, { size: c === 0 ? 12 : 13, color, weight: r === 0 || c === row.length - 1 ? 800 : 600 });
        });
      });
      const last = hi + 1 >= list.length;
      const blink = 0.6 + 0.4 * Math.sin(time * 4);
      g.globalAlpha = blink;
      text(g, (last ? "Finish round" : "Next hole") + (ctx.tv ? " · press OK" : " · tap / Space"), W / 2, y0 + th - 14, { size: 14, color: "#24452c" });
      g.globalAlpha = 1;
    }

    /* ------------------------------------------------------------ input */
    function startCharge() {
      if (state !== "aim") return;
      if (osc) { fire(power); return; }
      charging = true; chargeT = 0; power = 0; oscDir = 1;
    }
    function releaseCharge() {
      if (!charging) return;
      if (chargeT < 0.18) { charging = false; osc = true; return; } // quick tap: meter keeps swinging, next press putts
      fire(power);
    }

    // init / restore
    setupHole(false);
    if (saved) {
      strokes = saved.strokes || 0;
      if (saved.ball) { ball.x = saved.ball[0]; ball.y = saved.ball[1]; lastPos = [ball.x, ball.y]; aimAtCup(); }
      if (saved.card || scores.every((r) => r[hi] != null)) { state = "card"; }
      else if (scores[cur][hi] != null) nextTurn();
      else { startTurn(); msg = "Welcome back"; msgSub = `Hole ${list[hi] + 1} · ${names[cur]}`; }
    } else startTurn();

    return {
      update,
      draw(g) {
        buildCache();
        g.save();
        shake.apply(g);
        g.drawImage(cache, 0, 0, W, H);
        g.save(); worldTransform(g); drawDynamic(g); drawAim(g); drawBall(g); g.restore();
        flag(g);
        if (waterSplash) { const k = waterSplash.t; g.strokeStyle = alpha("#ffffff", 1 - k); g.lineWidth = 2; g.beginPath(); g.arc(waterSplash.x, waterSplash.y, 6 + k * 30, 0, TAU); g.stroke(); }
        fx.draw(g);
        g.restore();
        hudPanel(g);
        powerMeter(g);
        hint(g);
        banner(g);
        if (state === "card") scorecard(g);
      },
      button(b, p, repeat) {
        if (state === "card") { if (!repeat && (b === "a" || b === "b")) advanceFromCard(); return; }
        if (state !== "aim") return;
        if (b === "a" && !repeat) startCharge();
        else if (b === "b" && !repeat) { charging = false; osc = false; power = 0; }
        else if (b === "up") aim -= 0.01;
        else if (b === "down") aim += 0.01;
        else if ((b === "left" || b === "right") && !repeat) aim += (b === "right" ? 1 : -1) * 0.012;
      },
      release(b) { if (b === "a") releaseCharge(); },
      pointer(type, x, y) {
        if (state === "card") { if (type === "up") advanceFromCard(); return; }
        if (state !== "aim") { drag = null; return; }
        if (type === "down") { drag = { x, y, p: 0 }; charging = false; osc = false; }
        else if (type === "move" && drag) {
          const [wx, wy] = dToW(drag.x - x, drag.y - y);
          const dist = Math.hypot(wx, wy) * view.s;
          if (dist > 6) aim = Math.atan2(wy, wx);
          drag.p = clamp((dist - 6) / (Math.min(W, H) * 0.42), 0, 1);
        } else if (type === "up" && drag) {
          const p = drag.p; drag = null;
          if (p > 0.03) fire(p);
        }
      },
      serialize() {
        return { course, scores, hi, cur, strokes, ot: Math.round(ot * 100) / 100, ball: ball && state !== "sink" ? [Math.round(ball.x * 10) / 10, Math.round(ball.y * 10) / 10] : null, card: state === "card" || (state === "sink" && scores.every((r) => r[hi] != null)) };
      },
      get info() { return { state, hole: list[hi], hi, cur, strokes, ball: ball && [ball.x, ball.y], cup: hole.cup, scores, ot, view: { s: view.s, rot: view.rot, ox: view.ox, oy: view.oy, cx: view.cx, cy: view.cy } }; },
      destroy() { cache = null; },
    };
  },
};
