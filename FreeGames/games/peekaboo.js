// Peekaboo Patch — boop the garden critters as they peek out of their burrows. Kid friendly.
import { newGame, tick, boop, popAmount, holeForKey, timeLeft, isOver, MODES, HOLES } from "../logic/peekaboo.js";
import { particles, text, fillRR, circle, focusRing, TAU } from "../lib/draw.js";

const FUR = ["#b9845a", "#e9e3da", "#5fb24f", "#ffcf3f"]; // mole-ish, bunny, frog, chick

export default {
  size: (aspect) => (aspect >= 1 ? [Math.round(640 * Math.min(1.9, Math.max(1.1, aspect))), 640] : [640, Math.round(Math.min(1200, Math.max(820, 640 / aspect)))]),
  realtime: true,
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, mode = MODES[ctx.mode] ? ctx.mode : "gentle", M = MODES[mode];
    const st = newGame(mode);
    // Continue: score, clock and streaks come back; the burrows start empty again (critters are only up for a second or two).
    if (saved) restore(st, saved, mode);
    const fx = particles(ctx.lowFx ? 60 : 260);
    const top = 96, area = { x: 20, y: top, w: W - 40, h: H - top - 24 };
    // cells may be taller than wide (phones), so the burrows spread over the whole screen
    const cell = Math.min(area.w / 3, area.h / 3), cellH = Math.min(area.h / 3, cell * 1.45);
    const gx = area.x + (area.w - cell * 3) / 2, gy = area.y + (area.h - cellH * 3) / 2;
    const centre = (i) => [gx + (i % 3 + 0.5) * cell, gy + (((i / 3) | 0) + 0.62) * cellH];
    const R = cell * 0.3;
    const finishBtn = mode === "gentle" ? { x: W - 170, y: 22, w: 150, h: 54 } : null;
    let cur = 4, cursorOn = !!ctx.tv, ended = false, said = {}, pops = [];
    const hud = () => ctx.hud({ Score: st.score, Streak: st.combo, ...(M.time ? { Time: Math.ceil(timeLeft(st)) } : {}) });

    function end() {
      if (ended) return;
      ended = true;
      if (M.time && st.beesHit === 0 && st.hits > 0) ctx.badge("bees");
      ctx.end({ score: st.score, title: st.score > 0 ? "Great booping!" : "Finished!", detail: `${st.hits} boop${st.hits === 1 ? "" : "s"} · best streak ${st.bestCombo}${st.golds ? ` · ${st.golds} golden` : ""}` });
    }
    function hit(i) {
      if (ended) return;
      const r = boop(st, i);
      const [x, y] = centre(i);
      if (r.result === "hit" || r.result === "gold") {
        ctx.sfx(r.result === "gold" ? "coin" : "bounce", { pitch: 0.9 + Math.min(0.6, r.combo * 0.04) });
        ctx.haptic("tap");
        pops.push({ x, y: y - R * 1.4, t: 0, s: "+" + r.points });
        if (!ctx.lowFx) fx.burst(x, y - R, { n: r.result === "gold" ? 16 : 8, color: r.result === "gold" ? ["#ffd23f", "#fff6c8"] : ["#ffffff", "#ffe0ec"], speed: 120, life: 0.5, size: 4 });
        if (r.combo === 10) ctx.badge("combo10");
        if (st.golds === 5 && r.result === "gold") ctx.badge("gold");
        if (mode === "gentle" && st.hits % 10 === 0) ctx.announce(`${st.hits} boops!`);
      } else if (r.result === "bee") {
        ctx.sfx("thud"); ctx.haptic("warn");
        pops.push({ x, y: y - R * 1.4, t: 0, s: r.points ? String(r.points) : "bzz" });
      } else if (r.result === "empty") ctx.sfx("click");
      hud();
    }

    hud();
    return {
      update(dt) {
        if (ended) return;
        tick(st, dt, ctx.rng);
        fx.update(dt);
        for (let k = pops.length - 1; k >= 0; k--) { pops[k].t += dt; if (pops[k].t > 0.8) pops.splice(k, 1); }
        if (M.time) {
          const left = Math.ceil(timeLeft(st));
          for (const at of [30, 10]) if (left === at && !said[at]) { said[at] = 1; ctx.announce(`${at} seconds left`); if (at === 10) ctx.sfx("tick"); }
          if (Math.floor(st.t * 4) !== Math.floor((st.t - dt) * 4)) hud();
          if (isOver(st)) end();
        }
        if (Math.floor(st.t / 5) !== Math.floor((st.t - dt) / 5)) ctx.save(); // a crash or closed tab loses at most a few seconds
      },
      serialize: () => (ended ? null : { v: 1, mode, t: st.t, score: st.score, combo: st.combo, bestCombo: st.bestCombo, hits: st.hits, golds: st.golds, beesHit: st.beesHit, misses: st.misses, escaped: st.escaped }),
      button(b, p, repeat) {
        const d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[b];
        if (d) {
          if (!cursorOn) { cursorOn = true; return; }
          const x = Math.max(0, Math.min(2, (cur % 3) + d[0])), y = Math.max(0, Math.min(2, ((cur / 3) | 0) + d[1]));
          cur = y * 3 + x; ctx.sfx("move");
        } else if (b === "c" && !repeat && finishBtn) end(); // gentle mode has no clock: C / Y (or F) finishes, so remotes and keyboards can end it too
        else if ((b === "a" || b === "b" || b === "c") && !repeat) { cursorOn = true; hit(cur); }
      },
      key(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return false;
        if (finishBtn && (e.key === "f" || e.key === "F")) { end(); return true; }
        const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code || "");
        const k = m ? m[1] : /^[1-9]$/.test(e.key) ? e.key : null;
        if (!k) return false;
        if (!e.repeat) { cur = holeForKey(k); hit(cur); }
        return true;
      },
      pointer(type, x, y) {
        if (type !== "down") return;
        if (finishBtn && x >= finishBtn.x && x <= finishBtn.x + finishBtn.w && y >= finishBtn.y && y <= finishBtn.y + finishBtn.h) { end(); return; }
        cursorOn = false;
        // nearest burrow within reach (generous target: the whole cell)
        let best = -1, bd = Infinity;
        for (let i = 0; i < HOLES; i++) { const [cx, cy] = centre(i); const d = (cx - x) ** 2 + (cy - R * 0.5 - y) ** 2; if (d < bd) { bd = d; best = i; } }
        if (best >= 0 && bd < (Math.max(cell, cellH) * 0.62) ** 2) { cur = best; hit(best); }
      },
      get debug() { return { st, centre }; },
      draw(g) { drawAll(g); },
    };

    function critter(g, c, x, y, k) {
      const rm = ctx.reducedMotion;
      const s = R * 0.95;
      g.save();
      if (rm) g.globalAlpha = k; // calm: fade in place
      const dy = rm ? 0 : (1 - k) * s * 1.8;
      g.beginPath(); g.rect(x - cell / 2, y - cell, cell, cell + 4); g.clip(); // hide below the burrow lip
      g.translate(x, y + dy);
      if (c.kind === "bee") { bee(g, s); g.restore(); return; }
      const col = c.kind === "gold" ? "#ffd23f" : FUR[c.type];
      const dark = "#2a2018";
      // body (dome)
      g.fillStyle = col; g.beginPath(); g.moveTo(-s * 0.8, 6); g.lineTo(-s * 0.8, -s * 0.5); g.arc(0, -s * 0.5, s * 0.8, Math.PI, 0); g.lineTo(s * 0.8, 6); g.closePath(); g.fill();
      g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 2; g.stroke();
      // ears / features differ by type, so they're told apart by shape too
      if (c.type === 0) { circle(g, -s * 0.55, -s * 1.15, s * 0.22, col); circle(g, s * 0.55, -s * 1.15, s * 0.22, col); circle(g, 0, -s * 0.3, s * 0.18, "#e0708a"); }
      else if (c.type === 1) { for (const sx of [-1, 1]) { g.fillStyle = col; g.beginPath(); g.ellipse(sx * s * 0.32, -s * 1.5, s * 0.16, s * 0.45, sx * 0.15, 0, TAU); g.fill(); g.fillStyle = "#f4b6c8"; g.beginPath(); g.ellipse(sx * s * 0.32, -s * 1.5, s * 0.07, s * 0.3, sx * 0.15, 0, TAU); g.fill(); } circle(g, 0, -s * 0.32, s * 0.1, "#e0708a"); }
      else if (c.type === 2) { for (const sx of [-1, 1]) { circle(g, sx * s * 0.42, -s * 1.18, s * 0.26, col); circle(g, sx * s * 0.42, -s * 1.2, s * 0.15, "#ffffff"); circle(g, sx * s * 0.42, -s * 1.2, s * 0.08, dark); } g.strokeStyle = dark; g.lineWidth = 3; g.beginPath(); g.arc(0, -s * 0.5, s * 0.4, 0.2, Math.PI - 0.2); g.stroke(); }
      else { g.fillStyle = "#ff9a3d"; g.beginPath(); g.moveTo(-s * 0.16, -s * 0.5); g.lineTo(s * 0.16, -s * 0.5); g.lineTo(0, -s * 0.28); g.closePath(); g.fill(); g.fillStyle = col; g.beginPath(); g.moveTo(-s * 0.1, -s * 1.28); g.lineTo(0, -s * 1.55); g.lineTo(s * 0.12, -s * 1.28); g.fill(); }
      if (c.type !== 2) { const eyeY = -s * 0.72; if (c.booped) { g.strokeStyle = dark; g.lineWidth = 3; for (const sx of [-1, 1]) { g.beginPath(); g.arc(sx * s * 0.3, eyeY, s * 0.1, Math.PI, 0); g.stroke(); } } else { circle(g, -s * 0.3, eyeY, s * 0.1, dark); circle(g, s * 0.3, eyeY, s * 0.1, dark); circle(g, -s * 0.27, eyeY - s * 0.04, s * 0.035, "#fff"); circle(g, s * 0.33, eyeY - s * 0.04, s * 0.035, "#fff"); } }
      // cheeks
      g.fillStyle = "rgba(255,120,150,.35)"; g.beginPath(); g.arc(-s * 0.55, -s * 0.45, s * 0.12, 0, TAU); g.arc(s * 0.55, -s * 0.45, s * 0.12, 0, TAU); g.fill();
      if (c.kind === "gold") { // sparkle shapes, not just colour
        const tw = rm ? 1 : 0.8 + 0.2 * Math.sin(performance.now() / 120);
        for (const [sx, sy] of [[-1.05, -1.25], [1.05, -1.1], [0.9, -0.15]]) sparkle(g, sx * s, sy * s, s * 0.22 * tw);
      }
      g.restore();
    }
    function sparkle(g, x, y, r) {
      g.fillStyle = "#fffbe0"; g.strokeStyle = "#b07a00"; g.lineWidth = 1.5;
      g.beginPath();
      for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, rr2 = k % 2 ? r * 0.35 : r; g.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); }
      g.closePath(); g.fill(); g.stroke();
    }
    function bee(g, s) {
      const bob = ctx.reducedMotion ? 0 : Math.sin(performance.now() / 90) * 3;
      g.translate(0, -s * 0.8 + bob);
      // wings
      g.fillStyle = "rgba(235,245,255,.9)"; g.strokeStyle = "#7a8aa0"; g.lineWidth = 1.5;
      for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(sx * s * 0.28, -s * 0.5, s * 0.3, s * 0.42, sx * 0.5, 0, TAU); g.fill(); g.stroke(); }
      g.fillStyle = "#ffcf2a"; g.beginPath(); g.ellipse(0, 0, s * 0.62, s * 0.44, 0, 0, TAU); g.fill();
      g.save(); g.clip();
      g.fillStyle = "#1e1a14"; for (const sx of [-0.25, 0.1, 0.45]) g.fillRect(sx * s - s * 0.08, -s, s * 0.16, s * 2);
      g.restore();
      g.strokeStyle = "#1e1a14"; g.lineWidth = 2; g.beginPath(); g.ellipse(0, 0, s * 0.62, s * 0.44, 0, 0, TAU); g.stroke();
      circle(g, -s * 0.42, -s * 0.08, s * 0.07, "#1e1a14");
      g.fillStyle = "#1e1a14"; g.beginPath(); g.moveTo(s * 0.6, -s * 0.06); g.lineTo(s * 0.82, 0); g.lineTo(s * 0.6, s * 0.06); g.fill(); // stinger
    }
    function drawAll(g) {
      const t = st.t;
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#bfe9ff"); sky.addColorStop(0.18, "#d9f3c8"); sky.addColorStop(1, "#7cc35f");
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      // a few flowers
      for (let k = 0; k < 14; k++) { const fx2 = (k * 97) % W, fy = top + ((k * 173) % (H - top)); circle(g, fx2, fy, 5, ["#ff8fb1", "#ffffff", "#ffd23f"][k % 3]); circle(g, fx2, fy, 2, "#c98a00"); }
      // top bar
      text(g, String(st.score), 30, 48, { size: 40, color: "#2b4a1f", align: "left" });
      if (M.time) {
        const left = timeLeft(st), k = left / M.time, bx = 120, bw = W - 160;
        fillRR(g, bx, 34, bw, 26, 13, "rgba(255,255,255,.6)");
        fillRR(g, bx, 34, Math.max(26, bw * k), 26, 13, left <= 10 ? ctx.pal.warn : ctx.pal.good);
        text(g, Math.ceil(left) + "s", bx + bw / 2, 48, { size: 18, color: "#1d2a14" });
      } else if (finishBtn) {
        fillRR(g, finishBtn.x, finishBtn.y, finishBtn.w, finishBtn.h, 27, "rgba(255,255,255,.75)");
        g.strokeStyle = "#2b4a1f"; g.lineWidth = 3; g.beginPath(); g.moveTo(finishBtn.x + 26, finishBtn.y + 28); g.lineTo(finishBtn.x + 34, finishBtn.y + 36); g.lineTo(finishBtn.x + 48, finishBtn.y + 18); g.stroke();
        text(g, "Finish", finishBtn.x + finishBtn.w / 2 + 14, finishBtn.y + finishBtn.h / 2, { size: 20, color: "#2b4a1f" });
      }
      if (st.combo >= 3) text(g, `Streak ${st.combo}!`, W / 2, top - 14, { size: 20, color: "#2b4a1f" });
      // burrows: back half, critter, front lip
      for (let i = 0; i < HOLES; i++) {
        const [x, y] = centre(i);
        g.fillStyle = "#5a3a1c"; g.beginPath(); g.ellipse(x, y, R * 1.25, R * 0.48, 0, 0, TAU); g.fill();
        g.fillStyle = "#3a2410"; g.beginPath(); g.ellipse(x, y - 2, R * 1.05, R * 0.36, 0, 0, TAU); g.fill();
        const c = st.holes[i];
        if (c) critter(g, c, x, y, popAmount(c, t));
        g.fillStyle = "#7a5230"; g.beginPath(); g.ellipse(x, y + R * 0.18, R * 1.3, R * 0.32, 0, 0, Math.PI); g.fill();
        if (cursorOn && i === cur) focusRing(g, x - cell * 0.45, y - cell * 0.62, cell * 0.9, cell * 0.8, "#ffffff", performance.now() / 1000, 22);
      }
      fx.draw(g);
      for (const p of pops) { g.globalAlpha = 1 - p.t / 0.8; text(g, p.s, p.x, p.y - (ctx.reducedMotion ? 0 : p.t * 50), { size: 30, color: "#ffffff", shadow: "rgba(0,0,0,.45)" }); g.globalAlpha = 1; }

    }
  },
};

// Validates a saved game (throws on anything odd, so the runner starts fresh) and copies it into st.
function restore(st, sv, mode) {
  const num = (v, max = 1e7) => { if (typeof v !== "number" || !isFinite(v) || v < 0 || v > max) throw new Error("bad save"); return v; };
  if (!sv || sv.v !== 1 || sv.mode !== mode) throw new Error("bad save");
  const limit = MODES[mode].time || 1e7;
  st.t = Math.min(num(sv.t), Math.max(0, limit - 1));
  for (const k of ["score", "combo", "bestCombo", "hits", "golds", "beesHit", "misses", "escaped"]) st[k] = Math.floor(num(sv[k]));
  st.holes = Array(HOLES).fill(null);
  st.nextAt = st.t + 0.8;
}
