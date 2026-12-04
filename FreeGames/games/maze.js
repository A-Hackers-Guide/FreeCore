// Lantern Maze — walk a lantern-bearer through a dark generated maze, gather
// fireflies (each takes 3 s off your time) and find the glowing exit.
// Mazes come from three generators (logic/maze.js); your best path for a
// seed + size is kept as a ghost to race next time.
import { makeLevel, ALGO_NAMES, solve, canMove, step, SIZES } from "../logic/maze.js";
import { particles, shaker, text, rr, circle, shade, alpha, clamp, lerp, TAU } from "../lib/draw.js";

import { V } from "../lib/safe.js";
const DIR_NAMES = ["up", "right", "down", "left"];
const OPP = { up: "down", down: "up", left: "right", right: "left" };
const FLY_BONUS = 3, HINT_COST = 10;

const fmt = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

export default {
  size: (aspect) => (aspect >= 1.15 ? [960, 600] : [480, Math.round(Math.min(1000, Math.max(760, 480 / aspect)))]),
  realtime: true,
  touch: "dpad+ab",
  labels: { a: "Hint", b: "Map" },
  swipe: true,
  // A restored save is checked before create() (lib/safe.js): positions must be cells of this maze.
  validate(s, ctx) {
    const n = SIZES[Math.min(2, Math.max(0, ctx.diff | 0))] ?? SIZES[1], N = n * n;
    return V.int(s.pos ?? 0, 0, N - 1) && V.ints(s.got ?? [], null, 0, N - 1) && (s.got ?? []).length <= N && V.ints(s.explored ?? [], null, 0, N - 1) && (s.explored ?? []).length <= N
      && V.int(s.hints ?? 0, 0, 1e6) && V.int(s.steps ?? 0, 0, 1e7) && V.arr(s.samples ?? [], 0, 6000) && (s.samples ?? []).every((x) => V.num(x, -1e6, 1e6));
  },
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H;
    const diff = clamp(ctx.diff | 0, 0, 2);
    const L = makeLevel(ctx.seed, diff);
    const m = L.maze, n = L.size;
    const CS = Math.round([54, 46, 40][diff] * (ctx.bigUI ? 1.12 : 1));
    const lightsOn = ctx.opt("lights") === "on";
    const autorun = ctx.opt("autorun") !== "off";
    const fx = particles(ctx.lowFx ? 60 : 300), shake = shaker();
    const ghostKey = `${ctx.seed}-${n}`;
    const cx = (i) => (i % n) * CS + CS / 2, cy = (i) => ((i / n) | 0) * CS + CS / 2;

    let pos = L.start, from = L.start, to = L.start, prog = 1, facing = "right", queued = null, lastDir = null;
    let got = new Set(), hints = 0, steps = 0, showMap = false, hintPath = null, hintT = 0, flare = 0, won = false, introT = 4, bump = 0;
    let samples = [], sampleT = 0;
    const explored = new Uint8Array(n * n);
    if (saved) {
      pos = from = to = saved.pos ?? L.start; got = new Set(saved.got || []); hints = saved.hints || 0; steps = saved.steps || 0;
      samples = saved.samples || []; (saved.explored || []).forEach((i) => { explored[i] = 1; }); introT = 0;
    }
    let ghost = null;
    ctx.ghost.load(ghostKey).then((d) => { if (d && Array.isArray(d.p) && d.p.length > 1) ghost = d; }).catch(() => {});

    function reveal(i) {
      const x0 = i % n, y0 = (i / n) | 0;
      for (let y = Math.max(0, y0 - 2); y <= Math.min(n - 1, y0 + 2); y++) for (let x = Math.max(0, x0 - 2); x <= Math.min(n - 1, x0 + 2); x++) if (Math.abs(x - x0) + Math.abs(y - y0) <= 3) explored[y * n + x] = 1;
    }
    reveal(pos);
    let hudT = 0;
    const hud = () => ctx.hud({ Time: fmt(ctx.time), Fireflies: `${got.size}/${L.flies.length}`, Hints: hints, Best: ghost ? fmt(ghost.t) : null });
    hud();

    /* pre-rendered maze */
    const pad = CS;
    const mc = document.createElement("canvas");
    mc.width = n * CS + pad * 2; mc.height = n * CS + pad * 2;
    {
      const b = mc.getContext("2d");
      b.fillStyle = "#120d22"; b.fillRect(0, 0, mc.width, mc.height);
      b.translate(pad, pad);
      const r = ctx.rng;
      for (let i = 0; i < n * n; i++) {
        const x = (i % n) * CS, y = ((i / n) | 0) * CS, v = r();
        b.fillStyle = v < 0.33 ? "#2a2342" : v < 0.66 ? "#2d2547" : "#272040";
        b.fillRect(x, y, CS, CS);
        b.fillStyle = "rgba(255,255,255,.025)"; b.fillRect(x + 3, y + 3, CS / 2 - 4, CS / 2 - 4); b.fillRect(x + CS / 2 + 1, y + CS / 2 + 1, CS / 2 - 4, CS / 2 - 4);
        if (v > 0.9) { b.fillStyle = "rgba(120,200,120,.18)"; b.beginPath(); b.arc(x + CS * (0.2 + r() * 0.6), y + CS * (0.2 + r() * 0.6), CS * 0.08, 0, TAU); b.fill(); }
      }
      const lw = Math.max(5, CS * 0.2);
      const walls = new Path2D();
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const c = m.cells[y * n + x], X = x * CS, Y = y * CS;
        if (!(c & 1)) { walls.moveTo(X, Y); walls.lineTo(X + CS, Y); }
        if (!(c & 8)) { walls.moveTo(X, Y); walls.lineTo(X, Y + CS); }
        if (y === n - 1) { walls.moveTo(X, Y + CS); walls.lineTo(X + CS, Y + CS); }
        if (x === n - 1) { walls.moveTo(X + CS, Y); walls.lineTo(X + CS, Y + CS); }
      }
      b.lineCap = "round"; b.lineJoin = "round";
      b.strokeStyle = "rgba(0,0,0,.45)"; b.lineWidth = lw + 4; b.save(); b.translate(2, 3); b.stroke(walls); b.restore();
      b.strokeStyle = "#5b4b94"; b.lineWidth = lw; b.stroke(walls);
      b.strokeStyle = "#8a78c8"; b.lineWidth = lw * 0.35; b.save(); b.translate(-lw * 0.15, -lw * 0.18); b.stroke(walls); b.restore();
    }
    const dark = document.createElement("canvas");
    dark.width = W; dark.height = H;
    const dg = dark.getContext("2d");

    /* camera */
    const viewTop = 0;
    const camFor = (px, py) => {
      const mw = n * CS, mh = n * CS;
      return [mw + 2 * pad <= W ? (mw - W) / 2 : clamp(px - W / 2, -pad, mw + pad - W), mh + 2 * pad <= H - viewTop ? (mh - H) / 2 : clamp(py - H / 2, -pad, mh + pad - H)];
    };
    const playerXY = () => { const t = prog; return [lerp(cx(from), cx(to), t), lerp(cy(from), cy(to), t)]; };
    let [camX, camY] = camFor(...playerXY());

    /* movement */
    const moving = () => prog < 1;
    function tryMove(dir) {
      if (won) return false;
      facing = dir;
      if (!canMove(m, pos, dir)) { bump = 0.15; ctx.sfx("thud", { pitch: 1.5 }); ctx.haptic("tap"); return false; }
      from = pos; to = step(m, pos, dir); prog = 0; lastDir = dir;
      return true;
    }
    function arrive() {
      pos = to; from = to; prog = 1; steps++;
      reveal(pos);
      const fi = L.flies.indexOf(pos);
      if (fi >= 0 && !got.has(pos)) {
        got.add(pos); flare = 1; ctx.time = Math.max(0, ctx.time - FLY_BONUS);
        ctx.sfx("coin"); ctx.haptic("tap");
        fx.burst(cx(pos), cy(pos), { n: ctx.lowFx ? 8 : 22, color: ["#fff47a", "#d8ff8a", "#fff"], speed: 120, life: 0.8, size: 3 });
        ctx.toast(`Firefly! −${FLY_BONUS} s`, { ms: 900 });
      }
      if (pos === L.exit) return escape();
      ctx.save();
      hud();
      // what next: queued press, held direction, or auto-run along a corridor
      if (queued) { const q = queued; queued = null; if (canMove(m, pos, q)) { tryMove(q); return; } }
      for (const d of [lastDir, ...DIR_NAMES]) if (d && ctx.held(d) && canMove(m, pos, d)) { tryMove(d); return; }
      if (autorun && lastDir) {
        const exits = DIR_NAMES.filter((d) => d !== OPP[lastDir] && canMove(m, pos, d));
        if (exits.length === 1 && !L.flies.includes(pos)) { tryMove(exits[0]); return; }
      }
    }
    function escape() {
      won = true;
      samples.push(pos);
      const t = ctx.time;
      if (!ghost || t < ghost.t) ctx.ghost.save(ghostKey, { t: Math.round(t * 10) / 10, p: samples.slice(0, 3000) });
      ctx.sfx("win");
      if (!ctx.lowFx) fx.burst(cx(pos), cy(pos), { n: 60, color: ["#ffe08a", "#fff", "#b197fc"], speed: 220, life: 1.2, size: 4 });
      if (got.size === L.flies.length) ctx.badge("allflies");
      if (hints === 0 && diff === 2) ctx.badge("nohint");
      if (steps <= L.par + 4) ctx.badge("direct");
      const par = L.par;
      const ghostTxt = ghost ? (t < ghost.t ? ` · Beat your ghost by ${(ghost.t - t).toFixed(1)} s` : ` · Ghost best ${fmt(ghost.t)}`) : "";
      ctx.later(() => ctx.end({ won: true, title: "Escaped!", detail: `${fmt(t)} · ${got.size}/${L.flies.length} fireflies · ${hints} hint${hints === 1 ? "" : "s"} · ${steps} steps (shortest ${par})${ghostTxt}` }), 900);
    }
    function useHint() {
      if (won) return;
      const p = solve(m, moving() ? to : pos, L.exit);
      hintPath = p ? p.slice(0, 14) : null; hintT = 4;
      hints++; ctx.time += HINT_COST;
      ctx.sfx("power"); ctx.toast(`Hint: +${HINT_COST} s`, { ms: 1000 });
      hud(); ctx.save();
    }
    function toggleMap() { showMap = !showMap; ctx.sfx("click"); }

    /* on-canvas buttons */
    const btnR = 26;
    const btns = [{ id: "hint", x: W - 40, y: 40, label: "?" }, { id: "map", x: W - 100, y: 40, label: "▦" }];
    let downAt = null;

    function drawPlayer(g, x, y, t) {
      const bob = moving() ? Math.sin(t * 18) * 1.6 : Math.sin(t * 3) * 0.8;
      const s = CS / 46;
      g.save(); g.translate(x, y + bob);
      g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(0, 14 * s, 11 * s, 4 * s, 0, 0, TAU); g.fill();
      // cloak
      const gr = g.createLinearGradient(0, -14 * s, 0, 14 * s);
      gr.addColorStop(0, "#3fb8a8"); gr.addColorStop(1, "#1d6f73");
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(0, -15 * s); g.quadraticCurveTo(12 * s, -6 * s, 11 * s, 13 * s); g.lineTo(-11 * s, 13 * s); g.quadraticCurveTo(-12 * s, -6 * s, 0, -15 * s); g.fill();
      // face
      const fdx = facing === "left" ? -2.5 : facing === "right" ? 2.5 : 0, fdy = facing === "up" ? -2 : facing === "down" ? 1.5 : 0;
      g.fillStyle = "#ffe0bd"; g.beginPath(); g.arc(fdx * s, (-4 + fdy) * s, 5.5 * s, 0, TAU); g.fill();
      if (facing !== "up") { circle(g, (fdx - 2) * s, (-4.5 + fdy) * s, 1.1 * s, "#2b1d14"); circle(g, (fdx + 2) * s, (-4.5 + fdy) * s, 1.1 * s, "#2b1d14"); }
      // lantern
      const lx = (facing === "left" ? -12 : 12) * s, ly = 4 * s;
      g.strokeStyle = "#c9a45c"; g.lineWidth = 1.5 * s; g.beginPath(); g.moveTo(lx * 0.6, -1 * s); g.lineTo(lx, ly - 4 * s); g.stroke();
      const fl = 0.85 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.3) * 0.07;
      g.fillStyle = `rgba(255,214,110,${0.35 * fl})`; g.beginPath(); g.arc(lx, ly, 9 * s, 0, TAU); g.fill();
      g.fillStyle = "#ffe08a"; rr(g, lx - 3.5 * s, ly - 4 * s, 7 * s, 8 * s, 2 * s).fill();
      g.fillStyle = "#fff8d6"; g.beginPath(); g.arc(lx, ly, 2 * s, 0, TAU); g.fill();
      g.restore();
    }
    function drawFly(g, x, y, t, k) {
      const ox = Math.sin(t * 2.1 + k) * CS * 0.12, oy = Math.cos(t * 1.7 + k * 1.3) * CS * 0.12;
      const glow = 0.6 + Math.sin(t * 5 + k) * 0.4;
      g.fillStyle = `rgba(230,255,120,${0.18 * glow})`; g.beginPath(); g.arc(x + ox, y + oy, CS * 0.42, 0, TAU); g.fill();
      g.fillStyle = `rgba(250,255,170,${0.5 + glow * 0.5})`; g.beginPath(); g.arc(x + ox, y + oy, CS * 0.1, 0, TAU); g.fill();
    }

    return {
      update(dt) {
        fx.update(dt); shake.update(dt);
        introT = Math.max(0, introT - dt); hintT = Math.max(0, hintT - dt); flare = Math.max(0, flare - dt * 0.5); bump = Math.max(0, bump - dt);
        if (hintT <= 0) hintPath = null;
        if (!won && moving()) {
          prog += dt * (autorun ? 9 : 8);
          if (prog >= 1) arrive();
        } else if (!won && !moving()) {
          for (const d of [lastDir, ...DIR_NAMES]) if (d && ctx.held(d) && canMove(m, pos, d)) { tryMove(d); break; }
        }
        if (!won) {
          sampleT += dt;
          while (sampleT >= 0.2) { sampleT -= 0.2; samples.push(prog < 0.5 ? from : to); }
        }
        const [px, py] = playerXY();
        const [tx, ty] = camFor(px, py);
        const k = 1 - Math.pow(0.0001, dt);
        camX = lerp(camX, tx, k); camY = lerp(camY, ty, k);
        hudT -= dt; if (hudT <= 0) { hudT = 0.25; hud(); }
      },
      button(b, p, repeat) {
        if (DIR_NAMES.includes(b)) {
          if (repeat) return;
          introT = Math.min(introT, 1);
          if (moving()) queued = b;
          else tryMove(b);
        } else if (b === "a" && !repeat) useHint();
        else if ((b === "b" || b === "c") && !repeat) toggleMap();
      },
      pointer(type, x, y) {
        if (type === "down") { downAt = [x, y]; return; }
        if (type !== "up" || !downAt) return;
        const [x0, y0] = downAt; downAt = null;
        if (Math.hypot(x - x0, y - y0) > Math.min(W, H) * 0.06) return; // a swipe: the runner turns it into a direction
        for (const bt of btns) if (Math.hypot(x - bt.x, y - bt.y) < btnR + 8) { bt.id === "hint" ? useHint() : toggleMap(); return; }
        // tap: step towards the tap
        const [px, py] = playerXY();
        const dx = x - (px - camX), dy = y - (py - camY);
        if (Math.hypot(dx, dy) < CS * 0.4) return;
        const dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down");
        if (moving()) queued = dir; else tryMove(dir);
      },
      serialize: () => ({ pos: moving() ? to : pos, got: [...got], hints, steps, samples: samples.slice(-3000), explored: explored.reduce((a, v, i) => (v && a.push(i), a), []) }),
      draw(g) {
        const t = performance.now() / 1000;
        g.fillStyle = "#08060f"; g.fillRect(0, 0, W, H);
        g.save();
        shake.apply(g);
        const bx = bump > 0 ? Math.sin(bump * 80) * 2 : 0;
        const ox = -camX + bx, oy = -camY;
        g.drawImage(mc, ox - pad, oy - pad);
        // exit
        {
          const ex = cx(L.exit) + ox, ey = cy(L.exit) + oy, p = 0.6 + Math.sin(t * 3) * 0.25;
          const gr = g.createRadialGradient(ex, ey, 2, ex, ey, CS * 1.2);
          gr.addColorStop(0, `rgba(255,224,138,${p})`); gr.addColorStop(1, "rgba(255,224,138,0)");
          g.fillStyle = gr; g.fillRect(ex - CS * 1.3, ey - CS * 1.3, CS * 2.6, CS * 2.6);
          g.fillStyle = "#3a2a10"; rr(g, ex - CS * 0.28, ey - CS * 0.36, CS * 0.56, CS * 0.72, CS * 0.28).fill();
          g.fillStyle = "#ffe08a"; rr(g, ex - CS * 0.2, ey - CS * 0.28, CS * 0.4, CS * 0.6, CS * 0.2).fill();
          if (ctx.pal.shapes) text(g, "EXIT", ex, ey - CS * 0.55, { size: 11, color: "#ffe08a", weight: 900 });
        }
        // hint path
        if (hintPath) {
          g.globalAlpha = Math.min(1, hintT);
          hintPath.forEach((i, k) => { if (k) circle(g, cx(i) + ox, cy(i) + oy, CS * 0.1 + Math.sin(t * 6 - k * 0.6) * CS * 0.03, "#7cf7ff"); });
          g.globalAlpha = 1;
        }
        // ghost
        if (ghost && !won) {
          const f = ctx.time * 5, i0 = Math.min(ghost.p.length - 1, Math.floor(f)), i1 = Math.min(ghost.p.length - 1, i0 + 1), k = f - Math.floor(f);
          const gx = lerp(cx(ghost.p[i0]), cx(ghost.p[i1]), k) + ox, gy = lerp(cy(ghost.p[i0]), cy(ghost.p[i1]), k) + oy;
          g.globalAlpha = 0.55; circle(g, gx, gy, CS * 0.26, "#a5d8ff"); circle(g, gx - CS * 0.07, gy - CS * 0.04, CS * 0.04, "#1c3150"); circle(g, gx + CS * 0.07, gy - CS * 0.04, CS * 0.04, "#1c3150"); g.globalAlpha = 1;
        }
        const [px, py] = playerXY();
        drawPlayer(g, px + ox, py + oy, t);
        fx.draw(g);
        // darkness
        if (!lightsOn) {
          dg.globalCompositeOperation = "source-over";
          dg.clearRect(0, 0, W, H);
          dg.fillStyle = "rgba(5,3,12,.975)"; dg.fillRect(0, 0, W, H);
          dg.globalCompositeOperation = "destination-out";
          // remembered cells stay faintly visible
          dg.fillStyle = "rgba(0,0,0,.13)";
          const c0 = Math.max(0, Math.floor(camX / CS)), c1 = Math.min(n - 1, Math.ceil((camX + W) / CS)), r0 = Math.max(0, Math.floor(camY / CS)), r1 = Math.min(n - 1, Math.ceil((camY + H) / CS));
          for (let y = r0; y <= r1; y++) for (let x = c0; x <= c1; x++) if (explored[y * n + x]) dg.fillRect(x * CS + ox - 1, y * CS + oy - 1, CS + 2, CS + 2);
          const fl = 1 + Math.sin(t * 9) * 0.03 + Math.sin(t * 5.3) * 0.03;
          const R = CS * (2.7 + flare * 1.6) * fl;
          const lg = dg.createRadialGradient(px + ox, py + oy, CS * 0.3, px + ox, py + oy, R);
          lg.addColorStop(0, "rgba(0,0,0,1)"); lg.addColorStop(0.55, "rgba(0,0,0,.9)"); lg.addColorStop(1, "rgba(0,0,0,0)");
          dg.fillStyle = lg; dg.beginPath(); dg.arc(px + ox, py + oy, R, 0, TAU); dg.fill();
          const ex = cx(L.exit) + ox, ey = cy(L.exit) + oy;
          const eg = dg.createRadialGradient(ex, ey, 1, ex, ey, CS * 0.9);
          eg.addColorStop(0, "rgba(0,0,0,.85)"); eg.addColorStop(1, "rgba(0,0,0,0)");
          dg.fillStyle = eg; dg.beginPath(); dg.arc(ex, ey, CS * 0.9, 0, TAU); dg.fill();
          g.drawImage(dark, 0, 0);
          // warm lantern tint
          const wg = g.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, R);
          wg.addColorStop(0, "rgba(255,190,90,.14)"); wg.addColorStop(1, "rgba(255,190,90,0)");
          g.fillStyle = wg; g.beginPath(); g.arc(px + ox, py + oy, R, 0, TAU); g.fill();
        }
        // fireflies glow through the dark: little beacons
        L.flies.forEach((f, k) => { if (!got.has(f)) drawFly(g, cx(f) + ox, cy(f) + oy, t, k); });
        g.restore();

        /* minimap */
        if (showMap) {
          const ms = Math.min(W, H) * (W > H ? 0.42 : 0.62), cell = ms / n;
          const right = px - camX < W / 2, below = py - camY < H / 2;
          const mx = W > H ? (right ? W - ms - 16 : 16) : (W - ms) / 2, my = W > H ? 80 : below ? H - ms - 24 : 80;
          g.fillStyle = "rgba(10,8,20,.85)"; rr(g, mx - 8, my - 8, ms + 16, ms + 16, 12).fill();
          g.strokeStyle = "#8a78c8"; g.lineWidth = Math.max(1, cell * 0.18); g.lineCap = "round";
          g.beginPath();
          for (let i = 0; i < n * n; i++) {
            const x = mx + (i % n) * cell, y = my + ((i / n) | 0) * cell, c = m.cells[i];
            const seen = lightsOn || explored[i];
            g.fillStyle = seen ? "rgba(255,255,255,.09)" : "rgba(255,255,255,.025)"; g.fillRect(x, y, cell, cell);
            if (!seen) continue;
            if (!(c & 1)) { g.moveTo(x, y); g.lineTo(x + cell, y); }
            if (!(c & 8)) { g.moveTo(x, y); g.lineTo(x, y + cell); }
            if (!(c & 4)) { g.moveTo(x, y + cell); g.lineTo(x + cell, y + cell); }
            if (!(c & 2)) { g.moveTo(x + cell, y); g.lineTo(x + cell, y + cell); }
          }
          g.stroke();
          if (lightsOn || explored[L.exit]) circle(g, mx + cx(L.exit) / CS * cell, my + cy(L.exit) / CS * cell, Math.max(3, cell * 0.4), "#ffe08a");
          circle(g, mx + px / CS * cell, my + py / CS * cell, Math.max(3, cell * 0.4) * (1 + Math.sin(t * 6) * 0.15), "#3fe0c8");
        }

        /* buttons + labels */
        for (const bt of btns) {
          g.fillStyle = "rgba(20,14,40,.75)"; g.beginPath(); g.arc(bt.x, bt.y, btnR, 0, TAU); g.fill();
          g.strokeStyle = bt.id === "map" && showMap ? "#3fe0c8" : "rgba(180,160,255,.5)"; g.lineWidth = 2; g.beginPath(); g.arc(bt.x, bt.y, btnR, 0, TAU); g.stroke();
          text(g, bt.label, bt.x, bt.y + 1, { size: 22, color: "#e6dcff", weight: 800 });
        }
        text(g, fmt(ctx.time), 18, 30, { size: 22, color: "#fff", align: "left", weight: 900, shadow: "rgba(0,0,0,.6)" });
        text(g, `✦ ${got.size}/${L.flies.length}`, 18, 56, { size: 15, color: "#e6ff8a", align: "left", weight: 800, shadow: "rgba(0,0,0,.6)" });
        if (ghost && !won) text(g, `ghost ${fmt(ghost.t)}`, 18, 78, { size: 13, color: "#a5d8ff", align: "left", weight: 700, shadow: "rgba(0,0,0,.6)" });
        if (introT > 0) {
          g.globalAlpha = Math.min(1, introT);
          g.fillStyle = "rgba(10,8,20,.8)"; rr(g, 20, H - 132, W - 40, 100, 16).fill();
          text(g, ctx.daily ? "Daily maze: the same for everyone today" : `${n}×${n} maze · ${ALGO_NAMES[L.algo]}`, W / 2, H - 108, { size: 15, color: "#b9a8ff", weight: 700 });
          text(g, "Find the glowing exit.", W / 2, H - 82, { size: 18, color: "#fff", weight: 800 });
          text(g, `Fireflies take ${FLY_BONUS} s off · hints cost ${HINT_COST} s`, W / 2, H - 56, { size: 14, color: "#e6ff8a", weight: 600 });
          g.globalAlpha = 1;
        }
      },
      // test hooks
      get level() { return L; }, get pos() { return pos; }, get busy() { return moving(); }, get won() { return won; },
    };
  },
};
