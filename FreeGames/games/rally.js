// Pocket Rally — top-down toy-car racing on seven original tracks. Race three
// AI drivers, chase your own ghost in time trial, or race a friend on one screen.
import { particles, shaker, text, circle, rr, fillRR, clamp, lerp, TAU, alpha, shade } from "../lib/draw.js";
import { mulberry32, hashStr } from "../lib/rng.js";
import { TRACKS, buildTrack, nearest, pointAt, wrapDelta, createProgress, updateProgress, raceOrder, newCar, stepCar, surfaceAt, aiInput, wallCheck, collideCars, ghostPose, fmtLap, GHOST_HZ, CAR } from "../logic/rally.js";

const LAPS = 3;
const THEMES = {
  meadow: { grass: "#5cae4a", dots: "#4f9c3f", road: "#555b66", edge: "#f4f4f4", accent: "#e5484d" },
  forest: { grass: "#3f8a3e", dots: "#357a35", road: "#545a63", edge: "#f0f0f0", accent: "#f2b705" },
  desert: { grass: "#e3bd78", dots: "#d4ab62", road: "#6b6259", edge: "#fff4dc", accent: "#e0662f" },
  snow: { grass: "#e9f2f8", dots: "#d8e6f0", road: "#687280", edge: "#ffffff", accent: "#2f6fed" },
  night: { grass: "#1d3326", dots: "#183021", road: "#3b4150", edge: "#ffe08a", accent: "#ff4fd8" },
  autumn: { grass: "#8f9a3c", dots: "#7f8a32", road: "#59565a", edge: "#f6efe0", accent: "#ff7b2e" },
  beach: { grass: "#ecd9a2", dots: "#e0ca8c", road: "#5d6470", edge: "#ffffff", accent: "#1fb5c9" },
};
const AI_NAMES = ["Zippy", "Bolt", "Pebble", "Comet", "Nugget", "Sprocket"];
let lastPick = 0; // remembered for "play again" within a session
const ordinal = (n) => n + (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th");

export default {
  size: (aspect) => (aspect < 0.85 ? [420, Math.round(clamp(420 / aspect, 700, 940))] : [Math.round(clamp(560 * aspect, 760, 1100)), 560]),
  realtime: true,
  touch: "lr+ab",
  labels: { a: "Gas", b: "Brake" },
  create(ctx) {
    const { W, H } = ctx;
    const mode = ctx.mode === "trial" ? "trial" : ctx.mode === "versus" ? "versus" : "race";
    const humans = mode === "versus" ? 2 : 1;
    const fx = particles(ctx.lowFx ? 150 : 700), shake = shaker();
    const isTouch = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    const ag = ctx.opt("autogas") || "touch";
    const autoGas = ag === "on" || (ag === "touch" && isTouch && mode !== "versus");
    const pickSetting = ctx.opt("track") || "pick";
    let pickIdx = TRACKS.findIndex((t) => t.id === pickSetting);
    if (pickIdx < 0) pickIdx = lastPick;
    let state = pickSetting === "pick" || !TRACKS.some((t) => t.id === pickSetting) ? "pick" : "load";
    let tr = null, theme = null, paths = null, scenery = [], cars = [], cam = { x: 0, y: 0, z: 1 }, raceT = 0, countT = 0, endT = 0;
    let ghost = null, ghostRec = [], ghostT = 0, ghostPoseObj = { x: 0, y: 0, a: 0 }, bestLap = null, banner = "", bannerT = 0, time = 0, hudKey = "";
    const bests = {}; // trackId -> best lap ms (from ghosts)
    const skid = new Float32Array(4 * 900); let skidN = 0, skidHead = 0;
    let pattern = null, patternTheme = "";
    const zBase = clamp(Math.min(W, H) / 440, 0.95, 1.5) * (ctx.bigUI ? 1.08 : 1);

    // best laps for the picker
    for (const t of TRACKS) ctx.ghost.load("lap-" + t.id).then((g) => { if (g && g.lap) bests[t.id] = g.lap; }).catch(() => {});

    function start(trackIdx) {
      tr = buildTrack(TRACKS[trackIdx]);
      theme = THEMES[tr.def.theme] || THEMES.meadow;
      paths = buildPaths(tr);
      scenery = buildScenery(tr);
      cars = [];
      const pc = ctx.pal.players;
      const aiColors = ["#9b5cf0", "#ff8a3d", "#1fb5c9", "#e04a8a"];
      const nAI = mode === "trial" ? 0 : mode === "versus" ? 2 : 3;
      const diffSkill = [0.86, 0.95, 1.02][ctx.diff] ?? 0.95;
      const slots = [];
      const total = nAI + humans;
      for (let i = 0; i < total; i++) slots.push({ s: tr.len - 34 - Math.floor(i / 2) * 38, lat: (i % 2 ? 1 : -1) * tr.width * 0.22 });
      // AI in front, humans at the back of the grid
      let si = 0;
      const nameOff = ctx.rng.int(AI_NAMES.length);
      for (let i = 0; i < nAI; i++) {
        const sl = slots[si++];
        cars.push(makeCar(sl, aiColors[i % aiColors.length], AI_NAMES[(i + nameOff) % AI_NAMES.length], -1, diffSkill * (0.97 + ctx.rng() * 0.05), (ctx.rng() - 0.5) * tr.width * 0.25));
      }
      for (let h = 0; h < humans; h++) cars.push(makeCar(slots[si++], pc[h], humans > 1 ? "P" + (h + 1) : ctx.profile || "You", h, 1, 0));
      const me = cars.find((c) => c.human === 0);
      cam.x = me.c.x; cam.y = me.c.y; cam.z = zBase;
      state = "grid"; countT = 3.4; raceT = 0;
      ghost = null; ghostRec = []; bestLap = null;
      if (mode === "trial") ctx.ghost.load("lap-" + tr.id).then((g) => { if (g && g.pts && g.lap) { ghost = g; bestLap = g.lap; } }).catch(() => {});
      skidN = 0; skidHead = 0;
      banner = tr.name; bannerT = 2;
      hud(true);
    }
    function makeCar(sl, color, name, human, skill, lane) {
      const p = pointAt(tr, sl.s, sl.lat);
      const c = newCar(p.x, p.y, p.a);
      const car = { c, color, name, human, skill, lane, pr: createProgress(tr, sl.s), near: {}, ctl: { steer: 0, throttle: 0, brake: 0 }, finish: null, laps: [], lapStart: 0, driftT: 0, dustT: 0, braking: false };
      nearest(tr, c.x, c.y, -1, 0, car.near);
      return car;
    }

    /* ------------------------------------------------------- geometry */
    function buildPaths(t) {
      const center = new Path2D(), left = new Path2D(), right = new Path2D(), kerbs = new Path2D(), grid = new Path2D();
      const hw = t.width / 2;
      for (let i = 0; i <= t.n; i++) {
        const k = i % t.n, x = t.x[k], y = t.y[k];
        if (i === 0) center.moveTo(x, y); else center.lineTo(x, y);
        const lx = x + t.nx[k] * (hw - 3), ly = y + t.ny[k] * (hw - 3), rx = x - t.nx[k] * (hw - 3), ry = y - t.ny[k] * (hw - 3);
        if (i === 0) { left.moveTo(lx, ly); right.moveTo(rx, ry); } else { left.lineTo(lx, ly); right.lineTo(rx, ry); }
      }
      center.closePath();
      // kerbs on corners (outside and inside)
      for (const side of [1, -1]) {
        let on = false;
        for (let i = 0; i <= t.n; i++) {
          const k = i % t.n, corner = Math.abs(t.curv[k]) > 0.0028;
          const x = t.x[k] + t.nx[k] * (hw + 3) * side, y = t.y[k] + t.ny[k] * (hw + 3) * side;
          if (corner && !on) { kerbs.moveTo(x, y); on = true; } else if (corner) kerbs.lineTo(x, y); else on = false;
        }
      }
      // grid boxes
      for (let i = 0; i < 6; i++) {
        const p = pointAt(t, t.len - 34 - Math.floor(i / 2) * 38, (i % 2 ? 1 : -1) * t.width * 0.22);
        const ca = Math.cos(p.a), sa = Math.sin(p.a);
        const fx_ = p.x + ca * 16, fy_ = p.y + sa * 16;
        grid.moveTo(fx_ - sa * 10, fy_ + ca * 10); grid.lineTo(fx_ + sa * 10, fy_ - ca * 10);
      }
      // minimap path (normalised)
      const b = t.bounds, mw = b.maxX - b.minX, mh = b.maxY - b.minY;
      return { center, left, right, kerbs, grid, mini: { b, mw, mh } };
    }
    function buildScenery(t) {
      const rng = mulberry32(hashStr(t.id));
      const b = t.bounds, out = [];
      const pad = 260;
      const types = {
        meadow: ["tree", "tree", "bush", "flowers", "hay"], forest: ["pine", "pine", "pine", "rock", "log"], desert: ["cactus", "cactus", "rock", "rock", "dune"],
        snow: ["snowpine", "snowpine", "snowman", "rock", "ice"], night: ["building", "building", "lamp", "lamp", "crate"], autumn: ["maple", "maple", "maple", "leaves", "hay"],
        beach: ["palm", "palm", "umbrella", "towel", "shell"],
      }[t.def.theme] || ["tree"];
      const near = {};
      for (let k = 0; k < 420 && out.length < 150; k++) {
        const x = b.minX - pad + rng() * (b.maxX - b.minX + pad * 2), y = b.minY - pad + rng() * (b.maxY - b.minY + pad * 2);
        nearest(t, x, y, -1, 0, near);
        const type = types[Math.floor(rng() * types.length)];
        const clear = type === "lamp" ? t.width / 2 + 34 : t.width / 2 + 60;
        if (near.dist < clear) continue;
        if (type === "lamp" && near.dist > t.width / 2 + 60) continue;
        out.push({ x, y, type, s: 0.75 + rng() * 0.6, r: rng() * TAU, c: rng() });
      }
      // grandstand by the start line
      const st = pointAt(t, 30, t.width / 2 + 70);
      out.push({ x: st.x, y: st.y, type: "stand", a: st.a, s: 1, r: 0, c: 0 });
      out.sort((p, q) => p.y - q.y);
      return out;
    }
    function makePattern(g) {
      if (patternTheme === tr.def.theme && pattern) return pattern;
      const c = document.createElement("canvas"); c.width = c.height = 96;
      const x = c.getContext("2d");
      x.fillStyle = theme.grass; x.fillRect(0, 0, 96, 96);
      const rng = mulberry32(7);
      for (let i = 0; i < 46; i++) { x.fillStyle = theme.dots; x.globalAlpha = 0.5 + rng() * 0.5; x.fillRect(rng() * 96, rng() * 96, 2 + rng() * 3, 2 + rng() * 2); }
      x.globalAlpha = 1;
      pattern = g.createPattern(c, "repeat"); patternTheme = tr.def.theme;
      return pattern;
    }

    /* --------------------------------------------------------- input */
    function humanInput(car) {
      const p = humans > 1 ? car.human : 0;
      const l = ctx.held("left", p), r = ctx.held("right", p);
      const brake = ctx.held("down", p) || ctx.held("b", p);
      const gas = ctx.held("up", p) || ctx.held("a", p) || (autoGas && !brake);
      car.ctl.steer = (r ? 1 : 0) - (l ? 1 : 0);
      car.ctl.throttle = gas ? 1 : 0;
      car.ctl.brake = brake ? 1 : 0;
      car.braking = brake;
    }

    /* -------------------------------------------------------- update */
    function update(dt) {
      time += dt;
      fx.update(dt); shake.update(dt);
      if (bannerT > 0) bannerT -= dt;
      if (state === "pick" || state === "load") { if (state === "load") start(pickIdx); return; }
      if (state === "grid") {
        const before = Math.ceil(countT - 0.4);
        countT -= dt;
        const after = Math.ceil(countT - 0.4);
        if (after !== before && after >= 1 && after <= 3) { ctx.sfx("tick", { pitch: 0.5 }); ctx.sfx("select", { pitch: 0.7 }); }
        if (countT <= 0.4 && before > 0) { ctx.sfx("power"); ctx.haptic("medium"); }
        if (countT <= 0.4) { state = "race"; raceT = 0; ctx.time = 0; banner = "GO!"; bannerT = 0.8; }
        camera(dt);
        return;
      }
      if (state === "race" || state === "finish") {
        raceT += state === "race" ? dt : 0;
        const steps = Math.ceil(dt / (1 / 120));
        const h = dt / steps;
        for (let k = 0; k < steps; k++) physics(h);
        // ghost recording / playback
        if (mode === "trial") {
          const me = cars[0];
          ghostT += dt;
          while (ghostT >= 1 / GHOST_HZ) { ghostT -= 1 / GHOST_HZ; ghostRec.push(Math.round(me.c.x), Math.round(me.c.y), Math.round(me.c.a * 100)); }
        }
        if (state === "finish") { endT -= dt; if (endT <= 0) finishRace(); }
        hud(false);
      }
      camera(dt);
    }
    function physics(h) {
      for (const car of cars) {
        const c = car.c;
        if (car.finish != null && car.human >= 0) { car.ctl.throttle = 0; car.ctl.brake = 0.4; car.ctl.steer = 0; }
        else if (car.human >= 0) humanInput(car);
        else aiInput(c, tr, car.near, car.skill * rubber(car), car.lane, car.ctl);
        if (car.human < 0 && car.finish != null) car.ctl.throttle = 0.5;
        const surf = surfaceAt(tr, car.near.lat);
        const ox = c.x, oy = c.y;
        stepCar(c, car.ctl, surf, h, car.human >= 0 ? 1 : car.skill * rubber(car));
        nearest(tr, c.x, c.y, car.near.i, 30, car.near);
        const imp = wallCheck(c, tr, car.near);
        if (imp > 60 && car.human >= 0) { ctx.sfx("thud", { pitch: 0.7 }); ctx.haptic("light"); shake.add(Math.min(8, imp / 40)); }
        // boost pads
        for (const b of tr.boosts) {
          if (Math.abs(wrapDelta(car.near.s - b.s, tr.len)) < 16 && Math.abs(car.near.lat) < tr.width * 0.36 && c.boost < 0.3) {
            c.boost = 1.1;
            const sp = Math.max(c.speed, 1); c.vx += (c.vx / sp) * 70; c.vy += (c.vy / sp) * 70;
            if (car.human >= 0) { ctx.sfx("power", { pitch: 1.3 }); ctx.haptic("light"); }
          }
        }
        // effects
        if (surf === "grass" && c.speed > 70) { car.dustT -= h; if (car.dustT <= 0) { car.dustT = ctx.lowFx ? 0.12 : 0.04; dust(c, theme.dots); } }
        const sliding = c.slip > 75 || (car.ctl.brake > 0 && c.speed > 140);
        if (sliding) addSkid(c, ox, oy);
        if (c.drift > 0.6 && c.speed > 180) { car.driftT += h; if (car.human >= 0 && car.driftT > 2) ctx.badge("drift"); if (!ctx.lowFx && Math.random() < h * 30) smoke(c); } else car.driftT = 0;
        if (c.boost > 0 && !ctx.lowFx && Math.random() < h * 40) flame(c);
        // laps
        if (car.finish == null && state === "race" && updateProgress(car.pr, tr, car.near.s)) lapDone(car);
      }
      for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
        const imp = collideCars(cars[i].c, cars[j].c);
        if (imp > 50 && (cars[i].human >= 0 || cars[j].human >= 0)) { ctx.sfx("hit", { pitch: 1.2 }); ctx.haptic("light"); }
      }
    }
    // gentle catch-up so races stay close
    function rubber(car) {
      const me = cars.find((c) => c.human === 0);
      if (!me || car.human >= 0) return 1;
      const gap = car.pr.prog - me.pr.prog;
      return gap > 300 ? 0.95 : gap < -300 ? 1.05 : 1;
    }
    function lapDone(car) {
      const ms = Math.round((raceT - car.lapStart) * 1000);
      car.laps.push(ms); car.lapStart = raceT;
      if (car.human >= 0) {
        const lapN = car.laps.length;
        if (mode === "trial") {
          if (bestLap == null || ms < bestLap) {
            const had = bestLap != null;
            bestLap = ms; bests[tr.id] = ms;
            ctx.ghost.save("lap-" + tr.id, { lap: ms, pts: ghostRec.slice() });
            ghost = { lap: ms, pts: ghostRec.slice() };
            banner = had ? "New best lap! " + fmtLap(ms) : "Lap " + fmtLap(ms); bannerT = 1.8;
            if (had) ctx.badge("ghost");
            ctx.sfx("coin");
          } else { banner = "Lap " + fmtLap(ms); bannerT = 1.4; ctx.sfx("select"); }
          ghostRec = []; ghostT = 0;
        } else if (lapN < LAPS) { banner = lapN === LAPS - 1 ? "Final lap!" : "Lap " + (lapN + 1); bannerT = 1.4; ctx.sfx("select"); }
      }
      if (car.laps.length >= LAPS) {
        car.finish = raceT;
        if (car.human >= 0 && state === "race") { state = "finish"; endT = 2.2; banner = "FINISH!"; bannerT = 2; ctx.sfx("win"); ctx.haptic("success"); }
      }
    }
    function finishRace() {
      if (state === "done") return;
      state = "done";
      const order = raceOrder(cars);
      const me = cars.find((c) => c.human === 0);
      const best = (car) => (car.laps.length ? Math.min(...car.laps) : 0);
      if (mode === "versus") {
        const win = order.find((c) => c.human >= 0);
        ctx.time = win.finish ?? raceT;
        ctx.end({ won: true, title: win.name + " wins!", detail: `${tr.name} · ${order.map((c, i) => `${i + 1}. ${c.name}`).join("  ")}` });
        return;
      }
      ctx.time = me.finish ?? raceT;
      if (mode === "trial") {
        ctx.end({ won: true, title: "Time trial done", detail: `${tr.name} · ${fmtLap(me.finish * 1000)} total · best lap ${fmtLap(best(me))}` });
        return;
      }
      const pos = order.indexOf(me) + 1;
      if (pos === 1) { ctx.badge("win"); if (ctx.diff === 2) ctx.badge("hardwin"); }
      ctx.end({ won: pos === 1, title: pos === 1 ? "Victory!" : `${ordinal(pos)} place`, detail: `${tr.name} · ${fmtLap(me.finish * 1000)} · best lap ${fmtLap(best(me))}` });
    }
    function hud(force) {
      const me = cars.find((c) => c.human === 0);
      if (!me) return;
      const order = raceOrder(cars);
      let obj;
      if (mode === "trial") obj = { Lap: `${Math.min(LAPS, me.laps.length + 1)}/${LAPS}`, Best: bestLap ? fmtLap(bestLap) : "-" };
      else if (mode === "versus") { const p2 = cars.find((c) => c.human === 1); obj = { P1: ordinal(order.indexOf(me) + 1) + " L" + Math.min(LAPS, me.laps.length + 1), P2: ordinal(order.indexOf(p2) + 1) + " L" + Math.min(LAPS, p2.laps.length + 1) }; }
      else obj = { Lap: `${Math.min(LAPS, me.laps.length + 1)}/${LAPS}`, Pos: `${order.indexOf(me) + 1}/${cars.length}` };
      const key = JSON.stringify(obj);
      if (!force && key === hudKey) return;
      hudKey = key; ctx.hud(obj);
    }
    function camera(dt) {
      const hs = cars.filter((c) => c.human >= 0);
      if (!hs.length) return;
      let tx, ty, tz = zBase;
      if (hs.length === 1) {
        const c = hs[0].c;
        tx = c.x + c.vx * 0.35; ty = c.y + c.vy * 0.35;
      } else {
        const a = hs[0].c, b = hs[1].c;
        tx = (a.x + b.x) / 2; ty = (a.y + b.y) / 2;
        const need = Math.min(W / (Math.abs(a.x - b.x) + 260), H / (Math.abs(a.y - b.y) + 260));
        const bb = tr.bounds, full = Math.min(W / (bb.maxX - bb.minX + 240), H / (bb.maxY - bb.minY + 240));
        tz = clamp(need, full, zBase);
      }
      const k = Math.min(1, dt * 4);
      cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k; cam.z += (tz - cam.z) * Math.min(1, dt * 2);
    }
    function addSkid(c, ox, oy) {
      const ca = Math.cos(c.a), sa = Math.sin(c.a);
      for (const side of [-1, 1]) {
        const wx = -ca * 9 - sa * 6 * side, wy = -sa * 9 + ca * 6 * side;
        const o = skidHead * 4;
        skid[o] = ox + wx; skid[o + 1] = oy + wy; skid[o + 2] = c.x + wx; skid[o + 3] = c.y + wy;
        skidHead = (skidHead + 1) % 900; skidN = Math.min(900, skidN + 1);
      }
    }
    const toScreen = (x, y) => [W / 2 + (x - cam.x) * cam.z, H / 2 + (y - cam.y) * cam.z];
    function dust(c, color) { const [x, y] = toScreen(c.x, c.y); fx.burst(x, y, { n: 2, color: [color, shade(color, 0.3)], speed: 40, life: 0.5, size: 5 * cam.z }); }
    function smoke(c) { const [x, y] = toScreen(c.x - Math.cos(c.a) * 12, c.y - Math.sin(c.a) * 12); fx.burst(x, y, { n: 1, color: "rgba(230,230,230,0.6)", speed: 20, life: 0.6, size: 7 * cam.z, shrink: false }); }
    function flame(c) { const [x, y] = toScreen(c.x - Math.cos(c.a) * 14, c.y - Math.sin(c.a) * 14); fx.burst(x, y, { n: 1, color: ["#ffd166", "#ff8a3d"], speed: 60, life: 0.25, size: 4 * cam.z, angle: c.a + Math.PI, spread: 0.6 }); }

    /* ---------------------------------------------------------- draw */
    function drawWorld(g) {
      g.save();
      g.translate(W / 2, H / 2); g.scale(cam.z, cam.z); g.translate(-cam.x, -cam.y);
      const vx0 = cam.x - W / 2 / cam.z - 40, vy0 = cam.y - H / 2 / cam.z - 40, vw = W / cam.z + 80, vh = H / cam.z + 80;
      g.fillStyle = makePattern(g); g.fillRect(vx0, vy0, vw, vh);
      if (tr.def.theme === "beach") { g.fillStyle = "#3aa7d6"; g.fillRect(vx0, tr.bounds.maxY + 210, vw, Math.max(0, vy0 + vh - tr.bounds.maxY - 210)); g.fillStyle = "rgba(255,255,255,.5)"; g.fillRect(vx0, tr.bounds.maxY + 206, vw, 6); }
      // shoulder, kerbs, asphalt, edges
      g.lineJoin = "round"; g.lineCap = "round";
      g.strokeStyle = "rgba(0,0,0,.12)"; g.lineWidth = tr.width + 44; g.stroke(paths.center);
      g.strokeStyle = "#fff"; g.lineWidth = 9; g.stroke(paths.kerbs);
      g.setLineDash([12, 12]); g.strokeStyle = theme.accent; g.stroke(paths.kerbs); g.setLineDash([]);
      g.strokeStyle = theme.road; g.lineWidth = tr.width; g.stroke(paths.center);
      g.strokeStyle = alpha(theme.edge, 0.85); g.lineWidth = 2.5; g.stroke(paths.left); g.stroke(paths.right);
      g.setLineDash([18, 26]); g.strokeStyle = "rgba(255,255,255,.18)"; g.lineWidth = 2; g.stroke(paths.center); g.setLineDash([]);
      // start / finish checkers
      const s0 = pointAt(tr, 0);
      g.save(); g.translate(s0.x, s0.y); g.rotate(s0.a);
      const cw = 6, rows = Math.ceil(tr.width / cw);
      for (let r = 0; r < rows; r++) for (let col = 0; col < 2; col++) { g.fillStyle = (r + col) % 2 ? "#111" : "#fff"; g.fillRect(-cw + col * cw, -tr.width / 2 + r * cw, cw, cw); }
      g.restore();
      g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 2; g.stroke(paths.grid);
      // boost pads
      for (const b of tr.boosts) {
        const p = pointAt(tr, b.s);
        g.save(); g.translate(p.x, p.y); g.rotate(p.a);
        fillRR(g, -20, -tr.width * 0.3, 40, tr.width * 0.6, 6, "rgba(255,180,0,.35)");
        for (let k = 0; k < 3; k++) {
          const ph = ((time * 2 + k / 3) % 1);
          g.globalAlpha = 0.4 + 0.6 * ph;
          g.strokeStyle = "#ffd166"; g.lineWidth = 4;
          g.beginPath(); g.moveTo(-14 + k * 11, -12); g.lineTo(-6 + k * 11, 0); g.lineTo(-14 + k * 11, 12); g.stroke();
        }
        g.globalAlpha = 1; g.restore();
      }
      // skid marks
      if (skidN) {
        g.strokeStyle = tr.def.theme === "snow" ? "rgba(70,80,100,.25)" : "rgba(20,20,20,.28)"; g.lineWidth = 3; g.beginPath();
        for (let i = 0; i < skidN; i++) { const o = i * 4; g.moveTo(skid[o], skid[o + 1]); g.lineTo(skid[o + 2], skid[o + 3]); }
        g.stroke();
      }
      // scenery
      for (const s of scenery) {
        if (s.x < vx0 - 80 || s.x > vx0 + vw + 80 || s.y < vy0 - 80 || s.y > vy0 + vh + 80) continue;
        prop(g, s);
      }
      // ghost
      if (mode === "trial" && ghost && state === "race") {
        const me = cars[0];
        const p = ghostPose(ghost, raceT - me.lapStart, ghostPoseObj);
        if (p) { g.globalAlpha = 0.38; drawCar(g, p.x, p.y, p.a, "#cfe8ff", false, 0); g.globalAlpha = 1; }
      }
      // cars
      for (const car of cars) drawCar(g, car.c.x, car.c.y, car.c.a, car.color, car.braking || car.ctl.brake > 0, car.c.boost, car);
      if (tr.def.theme === "night") { // headlight glow
        g.globalCompositeOperation = "lighter";
        for (const car of cars) { const c = car.c; const hx = c.x + Math.cos(c.a) * 34, hy = c.y + Math.sin(c.a) * 34; const grd = g.createRadialGradient(hx, hy, 2, hx, hy, 36); grd.addColorStop(0, "rgba(255,240,180,.28)"); grd.addColorStop(1, "rgba(255,240,180,0)"); g.fillStyle = grd; g.beginPath(); g.arc(hx, hy, 36, 0, TAU); g.fill(); }
        g.globalCompositeOperation = "source-over";
      }
      g.restore();
    }
    function drawCar(g, x, y, a, color, brake, boost, car) {
      g.save(); g.translate(x, y); g.rotate(a);
      g.fillStyle = "rgba(0,0,0,.28)"; rr(g, -13 + 2, -7 + 3, 26, 14, 5).fill();
      g.fillStyle = "#1b1b22";
      for (const [wx, wy] of [[-8, -8], [7, -8], [-8, 8], [7, 8]]) g.fillRect(wx - 3.5, wy - 2, 7, 4);
      g.fillStyle = color; rr(g, -13, -7, 26, 14, 5).fill();
      g.fillStyle = shade(color, -0.25); rr(g, -6, -5.5, 11, 11, 3).fill();
      g.fillStyle = "rgba(200,235,255,.9)"; rr(g, 2, -5, 4, 10, 2).fill();
      g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(-12, -1, 24, 2);
      g.fillStyle = brake ? "#ff3b3b" : "#7a1a1a"; g.fillRect(-13, -6, 2, 3); g.fillRect(-13, 3, 2, 3);
      g.fillStyle = "#fff6c8"; g.fillRect(11.5, -6, 1.5, 3); g.fillRect(11.5, 3, 1.5, 3);
      g.restore();
      if (car && (car.human >= 0) && (humans > 1 || state === "grid")) {
        // name tag above the car (screen-up)
        const lbl = car.name;
        fillRR(g, x - 13, y - 30, 26, 14, 7, alpha(color, 0.9));
        text(g, lbl.length > 3 ? lbl.slice(0, 3) : lbl, x, y - 23, { size: 9, color: "#fff" });
      }
    }
    function prop(g, s) {
      const x = s.x, y = s.y, k = s.s;
      switch (s.type) {
        case "tree": case "maple": {
          const col = s.type === "maple" ? ["#e2672c", "#f2a33a", "#c94b2a"][Math.floor(s.c * 3)] : ["#3f8f3a", "#4ea444", "#367d33"][Math.floor(s.c * 3)];
          circle(g, x + 5, y + 6, 22 * k, "rgba(0,0,0,.18)");
          circle(g, x, y, 22 * k, col); circle(g, x - 6 * k, y - 6 * k, 12 * k, shade(col, 0.2));
          break;
        }
        case "pine": case "snowpine": {
          circle(g, x + 5, y + 6, 18 * k, "rgba(0,0,0,.2)");
          const cols = s.type === "snowpine" ? ["#2d5f3a", "#3b7449", "#f4f8fb"] : ["#1f5126", "#2a6a30", "#3a8240"];
          for (let i = 0; i < 3; i++) circle(g, x - i * 2 * k, y - i * 2.5 * k, (18 - i * 5.5) * k, cols[i]);
          circle(g, x - 6 * k, y - 7 * k, 2.5 * k, "rgba(255,255,255,.35)");
          break;
        }
        case "bush": circle(g, x, y, 11 * k, "#3d8b37"); circle(g, x + 8 * k, y + 3, 8 * k, "#4a9c41"); break;
        case "flowers": for (let i = 0; i < 6; i++) circle(g, x + Math.cos(i + s.r) * 10 * k, y + Math.sin(i * 1.7 + s.r) * 8 * k, 2.6, ["#ff8fa3", "#ffd166", "#fff"][i % 3]); break;
        case "hay": g.save(); g.translate(x, y); g.rotate(s.r); fillRR(g, -12 * k, -8 * k, 24 * k, 16 * k, 6, "#e3c15a"); g.strokeStyle = "#c9a640"; g.lineWidth = 2; g.beginPath(); g.moveTo(-4 * k, -8 * k); g.lineTo(-4 * k, 8 * k); g.moveTo(4 * k, -8 * k); g.lineTo(4 * k, 8 * k); g.stroke(); g.restore(); break;
        case "rock": circle(g, x + 2, y + 3, 10 * k, "rgba(0,0,0,.15)"); circle(g, x, y, 10 * k, tr.def.theme === "desert" ? "#b48a5a" : "#8d939c"); circle(g, x - 3 * k, y - 3 * k, 4 * k, "rgba(255,255,255,.25)"); break;
        case "log": g.save(); g.translate(x, y); g.rotate(s.r); fillRR(g, -18 * k, -5 * k, 36 * k, 10 * k, 5, "#7a5230"); circle(g, 18 * k, 0, 5 * k, "#c8a070"); g.restore(); break;
        case "cactus": g.fillStyle = "#4f9a52"; rr(g, x - 4 * k, y - 14 * k, 8 * k, 28 * k, 4).fill(); rr(g, x - 13 * k, y - 6 * k, 6 * k, 12 * k, 3).fill(); rr(g, x + 7 * k, y - 10 * k, 6 * k, 10 * k, 3).fill(); break;
        case "dune": g.fillStyle = "rgba(190,140,70,.25)"; g.beginPath(); g.ellipse(x, y, 40 * k, 14 * k, s.r, 0, TAU); g.fill(); break;
        case "snowman": circle(g, x, y + 6, 9 * k, "#fff"); circle(g, x, y - 6 * k, 6 * k, "#fff"); circle(g, x + 2, y - 6 * k, 1.5, "#ff8a3d"); break;
        case "ice": g.fillStyle = "rgba(170,210,240,.55)"; g.beginPath(); g.ellipse(x, y, 28 * k, 16 * k, s.r, 0, TAU); g.fill(); break;
        case "building": {
          g.save(); g.translate(x, y); g.rotate(Math.round(s.r / (Math.PI / 2)) * (Math.PI / 2));
          const w = 46 * k, h2 = 34 * k;
          g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(-w / 2 + 5, -h2 / 2 + 6, w, h2);
          g.fillStyle = ["#2c3550", "#3a2c50", "#24414a"][Math.floor(s.c * 3)]; g.fillRect(-w / 2, -h2 / 2, w, h2);
          for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { g.fillStyle = (i * 7 + j * 3 + Math.floor(s.c * 10)) % 3 ? "rgba(255,220,120,.85)" : "rgba(80,90,120,.8)"; g.fillRect(-w / 2 + 5 + i * (w - 10) / 4, -h2 / 2 + 5 + j * (h2 - 10) / 3, (w - 10) / 4 - 3, (h2 - 10) / 3 - 3); }
          g.restore(); break;
        }
        case "lamp": { const grd = g.createRadialGradient(x, y, 1, x, y, 40); grd.addColorStop(0, "rgba(255,230,150,.45)"); grd.addColorStop(1, "rgba(255,230,150,0)"); g.fillStyle = grd; g.beginPath(); g.arc(x, y, 40, 0, TAU); g.fill(); circle(g, x, y, 4, "#fff3c0"); break; }
        case "crate": g.save(); g.translate(x, y); g.rotate(s.r); g.fillStyle = "#b5651d"; g.fillRect(-9, -9, 18, 18); g.strokeStyle = "#7a4210"; g.lineWidth = 2; g.strokeRect(-9, -9, 18, 18); g.restore(); break;
        case "leaves": for (let i = 0; i < 7; i++) circle(g, x + Math.cos(i * 2.1 + s.r) * 12 * k, y + Math.sin(i * 1.3 + s.r) * 9 * k, 3.5, ["#e2672c", "#f2a33a", "#c94b2a"][i % 3]); break;
        case "palm": {
          g.fillStyle = "rgba(0,0,0,.15)"; g.beginPath(); g.ellipse(x + 8, y + 8, 22 * k, 10 * k, 0.5, 0, TAU); g.fill();
          g.strokeStyle = "#2f9e52"; g.lineWidth = 6 * k; g.lineCap = "round";
          for (let i = 0; i < 6; i++) { const aa = s.r + (i / 6) * TAU; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(aa) * 14 * k, y + Math.sin(aa) * 14 * k - 4, x + Math.cos(aa) * 24 * k, y + Math.sin(aa) * 24 * k); g.stroke(); }
          circle(g, x, y, 5 * k, "#8a5a2b"); break;
        }
        case "umbrella": { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#fff" : ["#e5484d", "#2f6fed", "#f2b705"][Math.floor(s.c * 3)]; g.beginPath(); g.moveTo(x, y); g.arc(x, y, 16 * k, (i / 8) * TAU + s.r, ((i + 1) / 8) * TAU + s.r); g.closePath(); g.fill(); } break; }
        case "towel": g.save(); g.translate(x, y); g.rotate(s.r); g.fillStyle = ["#ff8fa3", "#7ad0f0", "#ffd166"][Math.floor(s.c * 3)]; g.fillRect(-8 * k, -14 * k, 16 * k, 28 * k); g.fillStyle = "rgba(255,255,255,.6)"; g.fillRect(-8 * k, -6 * k, 16 * k, 3 * k); g.restore(); break;
        case "shell": circle(g, x, y, 4, "#fff0e0"); break;
        case "stand": {
          g.save(); g.translate(x, y); g.rotate(s.a);
          g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(-60 + 4, -16 + 5, 120, 32);
          g.fillStyle = "#c8ccd6"; g.fillRect(-60, -16, 120, 32);
          for (let i = 0; i < 30; i++) circle(g, -56 + (i % 15) * 8, -9 + Math.floor(i / 15) * 14, 3, ["#e5484d", "#2f6fed", "#f2b705", "#2bb673", "#fff"][(i * 7) % 5]);
          g.fillStyle = theme.accent; g.fillRect(-60, 12, 120, 4);
          g.restore(); break;
        }
      }
    }
    function minimap(g) {
      const m = paths.mini, land = W > H;
      const bw = land ? 150 : 120, bh = bw * Math.min(1, m.mh / m.mw) + 10;
      const x0 = ctx.lefty ? 10 : W - bw - 10, y0 = 10;
      fillRR(g, x0, y0, bw, bh, 12, "rgba(10,14,24,.55)");
      const s = Math.min((bw - 16) / m.mw, (bh - 16) / m.mh);
      const ox = x0 + bw / 2 - (m.b.minX + m.mw / 2) * s, oy = y0 + bh / 2 - (m.b.minY + m.mh / 2) * s;
      g.save(); g.translate(ox, oy); g.scale(s, s);
      g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 3 / s * 1.6; g.lineJoin = "round"; g.stroke(paths.center);
      const st = pointAt(tr, 0); circle(g, st.x, st.y, 3.5 / s, "#fff");
      g.restore();
      for (const car of cars) {
        const px = ox + car.c.x * s, py = oy + car.c.y * s;
        if (car.human >= 0) { circle(g, px, py, 5.5, "#fff"); }
        circle(g, px, py, car.human >= 0 ? 4 : 3, car.color);
      }
      if (mode === "trial" && ghost && state === "race") { const p = ghostPose(ghost, raceT - cars[0].lapStart, ghostPoseObj); if (p) circle(g, ox + p.x * s, oy + p.y * s, 3, "rgba(200,230,255,.8)"); }
    }
    function timers(g) {
      const me = cars.find((c) => c.human === 0);
      if (!me) return;
      const x0 = ctx.lefty ? W - 150 : 12, y0 = 12;
      fillRR(g, x0, y0, 138, mode === "versus" ? 34 : 62, 12, "rgba(10,14,24,.55)");
      const t = state === "grid" ? 0 : me.finish ?? raceT;
      text(g, fmtLap(t * 1000), x0 + 69, y0 + 18, { size: 20, color: "#fff", font: "ui-monospace, Menlo, Consolas, monospace" });
      if (mode !== "versus") {
        const cur = state === "race" && me.finish == null ? raceT - me.lapStart : null;
        const last = me.laps.length ? me.laps[me.laps.length - 1] : null;
        text(g, cur != null ? "Lap " + fmtLap(cur * 1000) : last ? "Last " + fmtLap(last) : "", x0 + 69, y0 + 44, { size: 12, color: "rgba(255,255,255,.75)" });
      }
      // position badge (race)
      if (mode === "race") {
        const pos = raceOrder(cars).indexOf(me) + 1;
        const bx = ctx.lefty ? W - 60 : 160, by = 14;
        fillRR(g, bx, by, 46, 46, 12, pos === 1 ? "#f2b705" : "rgba(10,14,24,.55)");
        text(g, String(pos), bx + 23, by + 20, { size: 22, color: pos === 1 ? "#3a2a00" : "#fff" });
        text(g, ordinal(pos).slice(-2), bx + 23, by + 37, { size: 9, color: pos === 1 ? "#3a2a00" : "rgba(255,255,255,.8)" });
      }
    }
    function countdown(g) {
      if (state !== "grid") return;
      const n = Math.ceil(countT - 0.4);
      const cx = W / 2, cy = H * 0.3;
      fillRR(g, cx - 84, cy - 30, 168, 60, 30, "rgba(10,14,24,.75)");
      for (let i = 0; i < 3; i++) circle(g, cx - 50 + i * 50, cy, 18, i < 4 - n ? "#ff4040" : "#3a1a1a");
      if (n <= 3) text(g, String(n), cx, cy + 56, { size: 34, color: "#fff", shadow: "rgba(0,0,0,.5)" });
      if (time < 6 && (autoGas || isTouch)) text(g, autoGas ? "Auto-gas is on: just steer (Brake reverses)" : "Gas + steer with the buttons", cx, cy + 90, { size: 13, color: "#fff", shadow: "rgba(0,0,0,.6)" });
      else if (time < 6) text(g, humans > 1 ? "P1: W A S D   ·   P2: arrow keys" : "↑ / A gas · ↓ / X brake · ← → steer", cx, cy + 90, { size: 13, color: "#fff", shadow: "rgba(0,0,0,.6)" });
    }
    function bannerDraw(g) {
      if (bannerT <= 0 || !banner) return;
      g.globalAlpha = clamp(bannerT * 2, 0, 1);
      const big = banner === "GO!" || banner === "FINISH!";
      text(g, banner, W / 2, H * (big ? 0.3 : 0.2), { size: big ? 52 : 26, color: big ? "#ffd166" : "#fff", shadow: "rgba(0,0,0,.55)" });
      g.globalAlpha = 1;
    }
    function results(g) {
      if (state !== "finish") return;
      const order = raceOrder(cars);
      const w = 240, h = 30 + order.length * 26, x0 = W / 2 - w / 2, y0 = H * 0.42;
      fillRR(g, x0, y0, w, h, 14, "rgba(10,14,24,.78)");
      order.forEach((c, i) => {
        const y = y0 + 26 + i * 26;
        circle(g, x0 + 22, y, 7, c.color);
        text(g, `${i + 1}. ${c.name}`, x0 + 38, y, { size: 14, color: c.human >= 0 ? "#ffd166" : "#fff", align: "left" });
        text(g, c.finish != null ? fmtLap(c.finish * 1000) : "racing", x0 + w - 14, y, { size: 13, color: "rgba(255,255,255,.8)", align: "right" });
      });
    }
    function picker(g) {
      const t = TRACKS[pickIdx], th = THEMES[t.theme];
      const grd = g.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, shade(th.grass, -0.35)); grd.addColorStop(1, shade(th.grass, -0.6));
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      text(g, "Choose a track", W / 2, 44, { size: 24, color: "#fff" });
      text(g, mode === "trial" ? "Time trial · beat your ghost" : mode === "versus" ? "2 players · same screen" : "Race · 3 laps vs 3 rivals", W / 2, 72, { size: 13, color: "rgba(255,255,255,.75)" });
      const pv = pickPreview || (pickPreview = {});
      if (pv.id !== t.id) { pv.id = t.id; pv.tr = buildTrack(t, 20); }
      const p = pv.tr, b = p.bounds, bw = Math.min(W - 120, 560), bh = Math.min(H - 300, 380);
      const s = Math.min(bw / (b.maxX - b.minX + p.width), bh / (b.maxY - b.minY + p.width));
      const cx = W / 2, cy = 110 + bh / 2;
      fillRR(g, cx - bw / 2 - 12, cy - bh / 2 - 12, bw + 24, bh + 24, 22, th.grass);
      g.save(); g.translate(cx, cy); g.scale(s, s); g.translate(-(b.minX + b.maxX) / 2, -(b.minY + b.maxY) / 2);
      g.beginPath(); for (let i = 0; i < p.n; i++) i ? g.lineTo(p.x[i], p.y[i]) : g.moveTo(p.x[i], p.y[i]); g.closePath();
      g.lineJoin = "round"; g.strokeStyle = "#fff"; g.lineWidth = p.width + 12; g.stroke();
      g.strokeStyle = th.road; g.lineWidth = p.width; g.stroke();
      const st = pointAt(p, 0); g.save(); g.translate(st.x, st.y); g.rotate(st.a); g.fillStyle = "#fff"; g.fillRect(-6, -p.width / 2, 12, p.width); g.restore();
      // a little car lapping the preview
      const car = pointAt(p, (time * 380) % p.len);
      g.save(); g.translate(car.x, car.y); g.rotate(car.a); g.fillStyle = ctx.pal.players[0]; rr(g, -26, -14, 52, 28, 10).fill(); g.restore();
      g.restore();
      text(g, t.name, cx, cy + bh / 2 + 40, { size: 26, color: "#fff" });
      const best = bests[t.id];
      text(g, `${pickIdx + 1} / ${TRACKS.length}` + (best ? " · best lap " + fmtLap(best) : ""), cx, cy + bh / 2 + 66, { size: 13, color: "rgba(255,255,255,.75)" });
      // arrows
      for (const d of [-1, 1]) {
        const ax = cx + d * (bw / 2 + 2), ay = cy;
        circle(g, ax, ay, 26, "rgba(0,0,0,.45)");
        g.fillStyle = "#fff"; g.beginPath(); g.moveTo(ax + d * 9, ay); g.lineTo(ax - d * 6, ay - 11); g.lineTo(ax - d * 6, ay + 11); g.closePath(); g.fill();
      }
      const by = cy + bh / 2 + 98;
      fillRR(g, cx - 100, by - 24, 200, 48, 24, ctx.colors.accent || "#e5484d");
      text(g, "Start race", cx, by, { size: 18, color: "#fff" });
      text(g, ctx.tv ? "◀ ▶ choose · OK starts" : "◀ ▶ or tap the arrows · tap Start", cx, by + 36, { size: 12, color: "rgba(255,255,255,.7)" });
      picker.layout = { cx, cy, bw, by };
    }
    let pickPreview = null;
    function pickMove(d) { pickIdx = (pickIdx + d + TRACKS.length) % TRACKS.length; ctx.sfx("move"); }
    function pickGo() { ctx.sfx("select"); lastPick = pickIdx; start(pickIdx); }

    return {
      update,
      draw(g) {
        if (state === "pick" || !tr) { picker(g); return; }
        g.save(); shake.apply(g);
        drawWorld(g);
        g.restore();
        fx.draw(g);
        timers(g); minimap(g); countdown(g); results(g); bannerDraw(g);
      },
      button(b, p, repeat) {
        if (state === "pick") {
          if (b === "left" || b === "up") pickMove(-1);
          else if (b === "right" || b === "down") pickMove(1);
          else if (b === "a" && !repeat) pickGo();
        }
      },
      pointer(type, x, y) {
        if (state !== "pick" || type !== "down" || !picker.layout) return;
        const L = picker.layout;
        if (Math.abs(y - L.by) < 30 && Math.abs(x - L.cx) < 110) return pickGo();
        if (Math.abs(y - L.cy) < 60) { if (x < L.cx - L.bw / 2 + 40) return pickMove(-1); if (x > L.cx + L.bw / 2 - 40) return pickMove(1); }
        if (Math.abs(y - L.cy) < 160 && Math.abs(x - L.cx) < L.bw / 2) pickGo();
      },
      get info() {
        const me = cars.find((c) => c.human === 0);
        return { state, mode, track: tr && tr.id, laps: me ? me.laps.slice() : [], prog: me ? me.pr.prog : 0, len: tr ? tr.len : 0, pos: me ? raceOrder(cars).indexOf(me) + 1 : 0, raceT, ghost: !!ghost, cars: cars.map((c) => ({ x: c.c.x, y: c.c.y, a: c.c.a, vx: c.c.vx, vy: c.c.vy, laps: c.laps.length, human: c.human })) };
      },
      destroy() { pattern = null; },
    };
  },
};
