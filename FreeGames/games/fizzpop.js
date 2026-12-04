// Fizzpop — bubble shooter. Aim (with wall banks), match 3+ to pop, drop hanging clusters, beat the ceiling.
import { particles, shaker, text, rr, shade, alpha, TAU, clamp } from "../lib/draw.js";
import { COLS, DEATH, ROW_H, fillField, cellXY, traceShot, resolve, colorsLeft, isLost, count } from "../logic/fizzpop.js";

import { V } from "../lib/safe.js";
const R = 20, FW = COLS * 2 * R, SHOOT = R + DEATH * ROW_H * R + 2.4 * R, FIELD_H = SHOOT + 2 * R, MAXA = 1.35;

export default {
  size: (aspect) => (aspect < 1.1 ? [FW + 40, Math.round(clamp((FW + 40) / Math.max(aspect, 0.45), FIELD_H + 190, FIELD_H + 330))] : [Math.round(clamp(700 * aspect, 1000, 1300)), Math.round(FIELD_H + 40)]),
  realtime: true,
  touch: "none",
  // A restored save is checked before create() (lib/safe.js): the grid and ceiling drop drive the shot tracing.
  validate: (s) => V.arr(s.grid, 1, 16) && s.grid.every((r) => V.ints(r, null, -1, 9) && r.length <= 11) && V.int(s.drop, 0, 16) && V.int(s.shots, 0, 1e6) && V.num(s.score, 0, 1e12) && V.int(s.cur, 0, 9) && V.int(s.next, 0, 9) && V.int(s.level, 1, 1e4),
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, D = ctx.diff, wide = W > H;
    const NCOL = [4, 5, 6][D], EVERY = [10, 8, 6][D], START_ROWS = [5, 6, 7][D];
    const FX = Math.round((W - FW) / 2), FY = wide ? 20 : 14;
    const SX = FX + FW / 2, SY = FY + SHOOT;
    const colors = ctx.pal.series.slice(0, 6);
    const fx = particles(ctx.lowFx ? 90 : 500), shake = shaker();
    const rng = ctx.rng;
    let grid, drop, shots, score, cur, next, level, angle = 0, aiming = false, flying = null, pops = [], falling = [], over = false, ceilingAnim = 0, poppedTotal = 0, aimSeen = false;
    // next-bubble / swap button position
    const NB = wide ? { x: FX + FW + (W - FX - FW) / 2, y: FY + FIELD_H * 0.62, r: 34 } : { x: FX + 70, y: FY + FIELD_H + 70, r: 34 };

    const pickColor = () => { const left = colorsLeft(grid); return left.length ? rng.pick(left) : rng.int(NCOL); };
    function newWave() { grid = fillField(rng, START_ROWS + Math.min(3, level - 1), NCOL); drop = 0; shots = 0; }
    if (saved && saved.grid) ({ grid, drop, shots, score, cur, next, level } = saved);
    else { level = 1; score = 0; newWave(); cur = pickColor(); next = pickColor(); }
    const hud = () => ctx.hud({ Score: score.toLocaleString(), Level: level, Drop: EVERY - (shots % EVERY) });
    hud();

    function fire() {
      if (flying || over) return;
      const t = traceShot(grid, SX - FX, SY - FY, angle, R, drop);
      if (!t.cell) return;
      flying = { pts: t.points, seg: 0, d: 0, col: cur, cell: t.cell, x: SX, y: SY };
      cur = next; next = pickColor();
      ctx.sfx("shoot", { pitch: 0.8 }); aimSeen = true;
    }
    function swap() { if (flying || over) return; [cur, next] = [next, cur]; ctx.sfx("flip"); }
    function land(f) {
      const [r, c] = f.cell;
      const res = resolve(grid, r, c, f.col);
      if (res.popped.length) {
        res.popped.forEach(([a, b, col], i) => { const [x, y] = cellXY(a, b, R, drop); pops.push({ x: FX + x, y: FY + y, col, t: -i * 0.035 }); });
        res.dropped.forEach(([a, b, col]) => { const [x, y] = cellXY(a, b, R, drop); falling.push({ x: FX + x, y: FY + y, vx: (rng() - 0.5) * 120, vy: -60 - rng() * 120, col }); });
        score += res.score; poppedTotal += res.popped.length + res.dropped.length;
        ctx.sfx(res.dropped.length ? "combo" : "match", { pitch: 1 + Math.min(0.5, res.popped.length * 0.04) }); ctx.haptic("tap");
        if (res.dropped.length >= 4) { shake.add(5); ctx.toast("+" + res.score + " drop bonus!"); }
        if (res.dropped.length >= 10) ctx.badge("drop10");
      } else { ctx.sfx("place"); }
      shots++;
      if (count(grid) === 0) {
        const bonus = 1000 * level; score += bonus; level++;
        ctx.badge("clear"); ctx.celebrate("Board clear! +" + bonus);
        newWave(); next = pickColor(); cur = pickColor();
      } else {
        if (shots % EVERY === 0) { drop++; ceilingAnim = 1; shake.add(7); ctx.sfx("thud"); }
        // keep the shooter's colours relevant
        const left = colorsLeft(grid);
        if (!left.includes(cur)) cur = pickColor();
        if (!left.includes(next)) next = pickColor();
      }
      if (score >= 10000) ctx.badge("s10k");
      hud();
      if (isLost(grid, drop)) {
        over = true; ctx.sfx("lose"); shake.add(10);
        ctx.later(() => ctx.end({ score, title: "The bubbles reached the line", detail: `Level ${level} · ${poppedTotal} bubbles popped` }), 1300);
      } else ctx.save();
    }
    function setAim(x, y) {
      const dy = SY - y, dx = x - SX;
      if (dy < 14) return false;
      angle = clamp(Math.atan2(dx, dy), -MAXA, MAXA);
      return true;
    }

    function drawBubble(g, x, y, col, r = R, a = 1) {
      const c = colors[col % colors.length];
      g.globalAlpha = a;
      const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
      gr.addColorStop(0, shade(c, 0.55)); gr.addColorStop(0.55, c); gr.addColorStop(1, shade(c, -0.35));
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r - 0.6, 0, TAU); g.fill();
      g.fillStyle = "rgba(255,255,255,.75)"; g.beginPath(); g.ellipse(x - r * 0.35, y - r * 0.42, r * 0.28, r * 0.17, -0.6, 0, TAU); g.fill();
      if (ctx.pal.shapes) {
        g.fillStyle = "rgba(255,255,255,.85)"; const q = r * 0.32; g.beginPath();
        switch (col % 6) {
          case 0: g.arc(x, y, q, 0, TAU); break;
          case 1: g.moveTo(x, y - q * 1.2); g.lineTo(x + q * 1.1, y + q * 0.8); g.lineTo(x - q * 1.1, y + q * 0.8); break;
          case 2: g.rect(x - q, y - q, q * 2, q * 2); break;
          case 3: g.moveTo(x, y - q * 1.3); g.lineTo(x + q * 1.1, y); g.lineTo(x, y + q * 1.3); g.lineTo(x - q * 1.1, y); break;
          case 4: g.rect(x - q * 1.2, y - q * 0.35, q * 2.4, q * 0.7); g.rect(x - q * 0.35, y - q * 1.2, q * 0.7, q * 2.4); break;
          default: g.rect(x - q * 1.2, y - q * 0.35, q * 2.4, q * 0.7);
        }
        g.fill();
      }
      g.globalAlpha = 1;
    }

    // static backdrop
    const bg = document.createElement("canvas");
    bg.width = W; bg.height = H;
    {
      const b = bg.getContext("2d");
      const gr = b.createLinearGradient(0, 0, W, H);
      gr.addColorStop(0, "#3a0f4f"); gr.addColorStop(0.6, "#1b0b33"); gr.addColorStop(1, "#0b0a24");
      b.fillStyle = gr; b.fillRect(0, 0, W, H);
      for (let i = 0; i < 40; i++) { b.fillStyle = `rgba(255,${150 + Math.random() * 100 | 0},230,${0.03 + Math.random() * 0.06})`; b.beginPath(); b.arc(Math.random() * W, Math.random() * H, 6 + Math.random() * 40, 0, TAU); b.fill(); }
      const fg = b.createLinearGradient(0, FY, 0, FY + FIELD_H);
      fg.addColorStop(0, "rgba(20,10,40,.85)"); fg.addColorStop(1, "rgba(40,12,60,.85)");
      b.fillStyle = fg; rr(b, FX - 8, FY - 6, FW + 16, FIELD_H + 12, 18).fill();
      b.strokeStyle = "rgba(255,160,220,.35)"; b.lineWidth = 2; rr(b, FX - 8, FY - 6, FW + 16, FIELD_H + 12, 18).stroke();
    }

    return {
      serialize: () => (over ? null : { grid, drop, shots, score, cur, next, level }),
      update(dt) {
        fx.update(dt); shake.update(dt);
        ceilingAnim = Math.max(0, ceilingAnim - dt * 3);
        const turn = (ctx.held("right") ? 1 : 0) - (ctx.held("left") ? 1 : 0);
        if (turn) angle = clamp(angle + turn * 1.5 * dt, -MAXA, MAXA);
        if (flying) {
          let move = 1500 * dt;
          while (move > 0 && flying) {
            const a = flying.pts[flying.seg], b = flying.pts[flying.seg + 1];
            const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
            if (flying.d + move >= len) {
              move -= len - flying.d; flying.seg++; flying.d = 0;
              if (flying.seg >= flying.pts.length - 1) { const f = flying; flying = null; land(f); break; }
              ctx.sfx("bounce", { pitch: 1.3 });
            } else flying.d += move, move = 0;
          }
          if (flying) { const a = flying.pts[flying.seg], b = flying.pts[flying.seg + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = flying.d / len; flying.x = FX + a[0] + (b[0] - a[0]) * k; flying.y = FY + a[1] + (b[1] - a[1]) * k; }
        }
        for (let i = pops.length - 1; i >= 0; i--) {
          const p = pops[i]; const was = p.t; p.t += dt;
          if (was < 0 && p.t >= 0) fx.burst(p.x, p.y, { n: ctx.lowFx ? 3 : 9, color: [colors[p.col % 6], "#fff"], speed: 150, life: 0.45, size: 4 });
          if (p.t > 0.22) pops.splice(i, 1);
        }
        for (let i = falling.length - 1; i >= 0; i--) {
          const f = falling[i]; f.vy += 1400 * dt; f.x += f.vx * dt; f.y += f.vy * dt;
          if (f.y > H + R) { falling.splice(i, 1); }
        }
      },
      button(b, p, repeat) {
        if (b === "left" || b === "right") { if (!repeat) angle = clamp(angle + (b === "left" ? -0.03 : 0.03), -MAXA, MAXA); aiming = false; }
        else if (b === "a" || b === "up") { if (!repeat) fire(); }
        else if (b === "b" || b === "c" || b === "down") { if (!repeat) swap(); }
      },
      pointer(type, x, y, e) {
        if (type === "down") {
          if (Math.hypot(x - NB.x, y - NB.y) < NB.r + 18) { swap(); aiming = false; return; }
          aiming = setAim(x, y);
        } else if (type === "move") {
          const pressed = e && (e.buttons || e.pointerType === "touch");
          if (pressed) aiming = setAim(x, y);
          else if (e && e.pointerType === "mouse") setAim(x, y);
        } else if (type === "up") {
          if (aiming && setAim(x, y)) fire();
          aiming = false;
        }
      },
      draw(g) {
        g.drawImage(bg, 0, 0, W, H);
        g.save(); shake.apply(g);
        // ceiling plate
        const ceilY = FY + drop * ROW_H * R - ceilingAnim * ROW_H * R * 0.4;
        if (drop > 0 || ceilingAnim > 0) {
          const cg = g.createLinearGradient(0, FY, 0, ceilY);
          cg.addColorStop(0, "#5b3d7a"); cg.addColorStop(1, "#8a63b0");
          g.fillStyle = cg; g.fillRect(FX - 4, FY - 2, FW + 8, Math.max(0, ceilY - FY + 2));
          g.fillStyle = "rgba(255,255,255,.25)"; g.fillRect(FX - 4, ceilY - 3, FW + 8, 3);
          for (let x = FX + 18; x < FX + FW; x += 40) { g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.arc(x, ceilY - 10, 3, 0, TAU); g.fill(); }
        }
        // death line
        const dl = FY + R + (DEATH - 0.5) * ROW_H * R;
        g.strokeStyle = over ? "#ff6b6b" : "rgba(255,120,160,.55)"; g.lineWidth = 2; g.setLineDash([10, 8]);
        g.beginPath(); g.moveTo(FX, dl); g.lineTo(FX + FW, dl); g.stroke(); g.setLineDash([]);
        // bubbles
        if (over) g.filter = "grayscale(0.8)";
        for (let r = 0; r < grid.length; r++) for (let c = 0; c < COLS; c++) {
          const v = grid[r][c]; if (v < 0) continue;
          const [x, y] = cellXY(r, c, R, drop);
          drawBubble(g, FX + x, FY + y, v);
        }
        g.filter = "none";
        for (const p of pops) { if (p.t < 0) drawBubble(g, p.x, p.y, p.col); else drawBubble(g, p.x, p.y, p.col, R * (1 + p.t * 2.2), Math.max(0, 1 - p.t / 0.22)); }
        for (const f of falling) drawBubble(g, f.x, f.y, f.col, R, 0.9);
        // aim line
        if (!flying && !over) {
          const t = traceShot(grid, SX - FX, SY - FY, angle, R, drop);
          g.fillStyle = alpha(colors[cur % 6], 0.9);
          let carry = 0;
          for (let i = 0; i < t.points.length - 1; i++) {
            const a = t.points[i], b = t.points[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
            for (let d = carry; d < len; d += 18) { const k = d / len; const s = 3.2 - Math.min(2, (i * 300 + d) / 400); g.beginPath(); g.arc(FX + a[0] + (b[0] - a[0]) * k, FY + a[1] + (b[1] - a[1]) * k, Math.max(1.4, s), 0, TAU); g.fill(); }
            carry = (carry - len) % 18; if (carry < 0) carry += 18;
          }
          if (t.cell) { const [x, y] = cellXY(t.cell[0], t.cell[1], R, drop); g.strokeStyle = alpha(colors[cur % 6], 0.7); g.lineWidth = 2; g.setLineDash([4, 4]); g.beginPath(); g.arc(FX + x, FY + y, R - 2, 0, TAU); g.stroke(); g.setLineDash([]); }
        }
        // launcher
        g.save(); g.translate(SX, SY); g.rotate(angle);
        const lg = g.createLinearGradient(-12, 0, 12, 0); lg.addColorStop(0, "#c9a3e6"); lg.addColorStop(1, "#6d4a8f");
        g.fillStyle = lg; rr(g, -11, -R * 2.4, 22, R * 2.2, 8).fill();
        g.restore();
        g.fillStyle = "#2a1640"; g.beginPath(); g.arc(SX, SY + 6, R * 1.5, Math.PI, TAU); g.fill();
        if (flying) drawBubble(g, flying.x, flying.y, flying.col); else if (!over) drawBubble(g, SX, SY, cur);
        fx.draw(g);
        g.restore();
        // next bubble / swap button and shot counter
        const big = ctx.bigUI ? 1.15 : 1;
        g.fillStyle = "rgba(255,255,255,.08)"; g.beginPath(); g.arc(NB.x, NB.y, NB.r + 8, 0, TAU); g.fill();
        g.strokeStyle = "rgba(255,190,235,.5)"; g.lineWidth = 2; g.stroke();
        drawBubble(g, NB.x, NB.y, next, R * 1.1);
        text(g, "Next · swap", NB.x, NB.y + NB.r + 24, { size: 15 * big, color: "#f3d4ff" });
        const left = EVERY - (shots % EVERY);
        const px = wide ? NB.x : W - 150, py = wide ? NB.y - 120 : NB.y;
        text(g, "Ceiling drops in", px, py - 26, { size: 15 * big, color: "#f3d4ff" });
        for (let i = 0; i < EVERY; i++) { g.fillStyle = i < left ? "#ffb3e0" : "rgba(255,255,255,.14)"; g.beginPath(); g.arc(px - (EVERY - 1) * 7 + i * 14, py, 5, 0, TAU); g.fill(); }
        if (wide) {
          const lx = FX / 2;
          text(g, "Score", lx, FY + 80, { size: 18 * big, color: "#d8b8ec" });
          text(g, score.toLocaleString(), lx, FY + 118, { size: 40 * big, color: "#fff", weight: 900 });
          text(g, "Level " + level, lx, FY + 170, { size: 22 * big, color: "#ffb3e0" });
          if (ctx.daily) text(g, "Daily board", lx, FY + 206, { size: 16 * big, color: "#d8b8ec" });
        }
        if (!aimSeen && !over) text(g, ctx.tv ? "◀ ▶ aim · A fire · X swap" : "Drag to aim · release to fire", SX, SY - R * 3.4, { size: 17 * big, color: "#fff", shadow: "rgba(0,0,0,.6)" });
      },
    };
  },
};
