// Hedgehop — guide hedgehogs over farm lanes and log-strewn stretches of brook to the four burrows
// in the hedge. Fill them all to clear the level; each level is a little quicker.
import { COLS, ROWS, START_ROW, VERGE_ROWS, WATER_ROWS, ROAD_ROWS, BURROWS, LIFE_TIME, DIFFS, makeLevel, advance, laneAt, status, carry, hop, burrowAt, homeScore, levelBonus, stepScore, validLanes, itemUnder } from "../logic/hedgehop.js";
import { mulberry32 } from "../lib/rng.js";
import { particles, shaker, text, fillRR, circle, TAU } from "../lib/draw.js";

const DEATH = { hit: "Bumped by a cart", water: "Fell in the brook", swept: "Carried off downstream", time: "Out of time", hedge: "Bumped into the hedge" };

export default {
  size: (aspect) => (aspect >= 1 ? [Math.round(760 * Math.min(1.9, Math.max(1.2, aspect))), 760] : [660, Math.round(Math.min(960, Math.max(860, 660 / aspect)))]),
  realtime: true,
  touch: "dpad",
  swipe: true,
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, D = DIFFS[ctx.diff] ?? DIFFS[1];
    const fx = particles(ctx.lowFx ? 60 : 300);
    const shake = shaker();
    let level = 1, lives = D.lives, score = 0, filled = BURROWS.map(() => false), lanes, homesSaved = 0, deathsSaved = 0;
    if (saved && validLanes(saved.lanes) && Array.isArray(saved.filled) && saved.filled.length === BURROWS.length) {
      level = Math.max(1, saved.level | 0); lives = Math.max(1, saved.lives | 0); score = Math.max(0, saved.score | 0);
      filled = saved.filled.map(Boolean); lanes = saved.lanes;
      homesSaved = Math.max(0, saved.homes | 0); deathsSaved = Math.max(0, saved.deaths | 0);
    } else lanes = makeLevel(1, ctx.diff, mulberry32((ctx.seed ^ 7919) >>> 0));

    /* ---------------------------------------------------------- layout */
    const top = W > H ? 20 : 70, bottom = W > H ? 20 : 40;
    const T = Math.floor(Math.min((W - 20) / COLS, (H - top - bottom) / ROWS));
    const FX = Math.floor((W - T * COLS) / 2), FY = top + Math.floor((H - top - bottom - T * ROWS) / 2);
    const px = (x) => FX + x * T, py = (row) => FY + row * T;

    /* ------------------------------------------------------------ state */
    let hog, from = null, hopT = 1, face = "up", state = "play", stateT = 0, timer = LIFE_TIME, furthest = START_ROW, why = "", homes = homesSaved, deathsThisLevel = deathsSaved, t = 0, tapAt = null;
    const hopTime = ctx.reducedMotion ? 0.06 : 0.12;
    function spawn() { hog = { row: START_ROW, x: Math.floor(COLS / 2) + 0.5 }; from = null; hopT = 1; face = "up"; timer = LIFE_TIME; furthest = START_ROW; state = "play"; stateT = 0; }
    function hud() { ctx.hud({ Score: score, Level: level, Lives: lives, Home: `${filled.filter(Boolean).length}/${BURROWS.length}` }); }
    spawn(); hud();
    ctx.announce(saved ? `Level ${level}. ${lives} lives. ${filled.filter(Boolean).length} of ${BURROWS.length} burrows filled.` : "Hedgehop. Hop up across the lane and the brook to an empty burrow in the hedge. Ride the logs, the water is deep.");

    function die(reason) {
      if (state !== "play") return;
      state = "dead"; stateT = 0; why = DEATH[reason] || reason; lives--; deathsThisLevel++;
      ctx.sfx(reason === "water" || reason === "swept" ? "thud" : "hit"); ctx.haptic("error");
      if (!ctx.reducedMotion) shake.add(8);
      fx.burst(px(hog.x), py(hog.row + 0.5), { n: ctx.lowFx ? 10 : 26, color: reason === "water" || reason === "swept" ? ["#bfe6ff", "#ffffff"] : ["#a0703c", "#e8c08a"], speed: 120, life: 0.7, size: 4 });
      ctx.announce(`${why}. ${lives > 0 ? lives + (lives === 1 ? " life" : " lives") + " left." : "No lives left."}`, { assertive: true });
      hud(); ctx.save();
    }
    function reachHome(b) {
      filled[b] = true; homes++;
      const pts = homeScore(timer);
      score += pts; state = "home"; stateT = 0;
      ctx.sfx("coin"); ctx.haptic("success");
      fx.burst(px(BURROWS[b] + 0.5), py(0.5), { n: 16, color: ["#ffd23f", "#ffffff", ctx.pal.good], speed: 90, life: 0.8 });
      const left = filled.filter((f) => !f).length;
      if (!left) {
        score += levelBonus(level);
        if (!deathsThisLevel) ctx.badge("clean");
        if (level === 3) ctx.badge("level3");
        ctx.announce(`Home! Plus ${pts}. All burrows filled: level ${level} cleared, bonus ${levelBonus(level)}.`, { assertive: true });
        state = "level";
      } else ctx.announce(`Home! Plus ${pts}. ${left} burrow${left === 1 ? "" : "s"} left.`);
      if (timer > LIFE_TIME - 8) ctx.badge("dash");
      hud(); ctx.save();
    }
    function nextLevel() {
      level++; deathsThisLevel = 0;
      filled = BURROWS.map(() => false);
      lanes = makeLevel(level, ctx.diff, mulberry32((ctx.seed ^ Math.imul(level, 7919)) >>> 0));
      ctx.sfx("power");
      ctx.announce(`Level ${level}. Everything moves a little faster.`);
      spawn(); hud(); ctx.save();
    }
    function tryHop(dir) {
      if (state !== "play") return;
      const to = hop(hog, dir);
      face = dir;
      if (!to) { ctx.sfx("tick"); return; }
      if (to.row === 0) {
        const b = burrowAt(to.x, filled);
        from = { ...hog }; hopT = 0; hog = to;
        if (b < 0) { die("hedge"); return; }
        reachHome(b); hog.x = BURROWS[b] + 0.5;
        return;
      }
      from = { ...hog }; hopT = 0; hog = to;
      ctx.sfx("hop");
      if (to.row < furthest) { furthest = to.row; score += stepScore; hud(); }
      if (VERGE_ROWS.includes(to.row)) ctx.announce("Safe on the verge");
    }
    // Read out what's around for players who can't see the field.
    function describe() {
      const near = (row) => {
        const l = laneAt(lanes, row);
        if (!l) return row === 0 ? `the hedge, burrows ${BURROWS.map((c, i) => (filled[i] ? null : `column ${c + 1}`)).filter(Boolean).join(", ")} free` : "grass";
        if (l.kind === "water") return itemUnder(l, hog.x, 0) ? "a log is in front of you" : "open water in front of you";
        const it = itemUnder(l, hog.x, 1.2);
        return it ? `a cart is right there, going ${l.dir > 0 ? "right" : "left"}` : `the lane is clear for a moment, traffic goes ${l.dir > 0 ? "right" : "left"}`;
      };
      ctx.announce(`Column ${Math.floor(hog.x) + 1}, row ${ROWS - hog.row} of ${ROWS}. Ahead: ${near(hog.row - 1)}. ${Math.ceil(timer)} seconds left.`);
    }

    return {
      update(dt) {
        t += dt;
        fx.update(dt); shake.update(dt);
        if (hopT < 1) hopT = Math.min(1, hopT + dt / hopTime);
        if (state === "over") return;
        if (state === "play") carry(lanes, hog, dt); // ride the log first, so it can't slide out from under you
        advance(lanes, dt);
        stateT += dt;
        if (state === "play") {
          timer -= dt;
          if (timer <= 0) { die("time"); return; }
          if (timer < 8 && timer + dt >= 8) { ctx.sfx("tick"); ctx.announce("8 seconds left"); }
          const st = status(lanes, hog);
          if (st === "hit" || st === "water" || st === "swept") die(st);
        } else if (state === "dead" && stateT > 1.2) {
          if (lives <= 0) {
            state = "over";
            ctx.end({ score, detail: `Level ${level} · ${homes} hedgehog${homes === 1 ? "" : "s"} home` });
          } else spawn();
        } else if (state === "home" && stateT > 0.5) spawn();
        else if (state === "level" && stateT > 1.6) nextLevel();
      },
      button(b, p, repeat) {
        if (repeat) return;
        if (b === "up" || b === "down" || b === "left" || b === "right") tryHop(b);
        else if (b === "c") describe();
      },
      key(e) { if (e.key === "i" || e.key === "I") { describe(); return true; } return false; },
      // A tap hops towards where you tapped; a swipe is turned into a hop by the runner, so taps
      // are only acted on when the finger lifts without having travelled.
      pointer(type, x, y) {
        if (type === "down") { tapAt = { x, y }; return; }
        if (type !== "up" || !tapAt) return;
        const moved = Math.hypot(x - tapAt.x, y - tapAt.y) > Math.min(W, H) * 0.06;
        x = tapAt.x; y = tapAt.y; tapAt = null;
        if (moved || state !== "play") return;
        const dx = x - px(hog.x), dy = y - py(hog.row + 0.5);
        if (Math.hypot(dx, dy) < T * 0.4) { tryHop("up"); return; }
        tryHop(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
      },
      serialize: () => (state === "over" || lives <= 0 ? null : { level, lives, score, filled: filled.slice(), lanes, homes, deaths: deathsThisLevel }),
      get debug() { return { hog: { ...hog }, lanes, state, level, lives, score, filled: filled.slice(), timer, homes, why, T, FX, FY }; },
      draw(g) { g.save(); if (!ctx.reducedMotion) shake.apply(g); drawField(g); g.restore(); drawTop(g); },
    };

    /* ------------------------------------------------------------ draw */
    function drawField(g) {
      g.fillStyle = "#1f3b1c"; g.fillRect(-20, -20, W + 40, H + 40);
      // hedge row with burrows
      g.fillStyle = "#24561f"; g.fillRect(px(0), py(0), T * COLS, T);
      for (let c = 0; c < COLS; c++) circle(g, px(c + 0.5), py(0.35), T * 0.42, c % 2 ? "#2f6b2a" : "#357a2f");
      BURROWS.forEach((c, i) => {
        g.fillStyle = "#3a2716"; g.beginPath(); g.ellipse(px(c + 0.5), py(0.62), T * 0.4, T * 0.32, 0, 0, TAU); g.fill();
        if (filled[i]) drawHog(g, px(c + 0.5), py(0.6), "up", true);
      });
      // brook
      for (const row of WATER_ROWS) {
        g.fillStyle = row % 2 ? "#2d6fa8" : "#2a68a0"; g.fillRect(px(0), py(row), T * COLS, T);
        if (!ctx.reducedMotion && !ctx.lowFx) { g.strokeStyle = "rgba(255,255,255,.12)"; g.lineWidth = 2; for (let k = 0; k < 4; k++) { const xx = px(((k * 3.1 + t * 0.6 * (row % 2 ? 1 : -1)) % COLS + COLS) % COLS); g.beginPath(); g.moveTo(xx, py(row + 0.5)); g.quadraticCurveTo(xx + T * 0.3, py(row + 0.35), xx + T * 0.6, py(row + 0.5)); g.stroke(); } }
      }
      g.fillStyle = "#4f9a3e"; for (const row of VERGE_ROWS) g.fillRect(px(0), py(row), T * COLS, T);
      for (const row of ROAD_ROWS) { g.fillStyle = "#6b6258"; g.fillRect(px(0), py(row), T * COLS, T); }
      g.strokeStyle = "rgba(255,240,200,.35)"; g.lineWidth = 3; g.setLineDash([T * 0.4, T * 0.4]);
      for (const row of ROAD_ROWS) if (ROAD_ROWS.includes(row - 1)) { g.beginPath(); g.moveTo(px(0), py(row)); g.lineTo(px(COLS), py(row)); g.stroke(); }
      g.setLineDash([]);
      g.fillStyle = "#5aa547"; g.fillRect(px(0), py(START_ROW), T * COLS, T);
      // logs and carts (clipped to the field)
      g.save(); g.beginPath(); g.rect(px(0), py(0), T * COLS, T * ROWS); g.clip();
      for (const l of lanes) for (const it of l.items) for (const off of [0, -COLS - 6, COLS + 6]) {
        const x = px(it.x + off), y = py(l.row);
        if (x > px(COLS) + T || x + it.len * T < px(0) - T) continue;
        if (l.kind === "water") drawLog(g, x, y, it.len);
        else drawCart(g, x, y, it.len, l.dir);
      }
      g.restore();
      // the hedgehog
      if (state !== "over" && state !== "level" && !(state === "dead" && Math.floor(stateT * 8) % 2)) {
        const k = hopT < 1 && from ? hopT : 1;
        const x = from && k < 1 ? from.x + (hog.x - from.x) * k : hog.x, row = from && k < 1 ? from.row + (hog.row - from.row) * k : hog.row;
        const lift = k < 1 && !ctx.reducedMotion ? Math.sin(k * Math.PI) * T * 0.18 : 0;
        if (state !== "home") drawHog(g, px(x), py(row + 0.5) - lift, face, false, state === "dead");
      }
      fx.draw(g);
    }
    function drawLog(g, x, y, len) {
      fillRR(g, x + 2, y + T * 0.14, len * T - 4, T * 0.72, T * 0.3, "#8a5a2b");
      g.strokeStyle = "#5e3b17"; g.lineWidth = 2;
      for (let k = 1; k < len; k++) { g.beginPath(); g.moveTo(x + k * T, y + T * 0.24); g.lineTo(x + k * T - T * 0.2, y + T * 0.42); g.stroke(); }
      g.fillStyle = "#c8975a"; g.beginPath(); g.ellipse(x + len * T - T * 0.18, y + T * 0.5, T * 0.13, T * 0.3, 0, 0, TAU); g.fill();
    }
    // Carts differ in shape as well as colour: 1 = bicycle, 2 = hay cart, 3 = tractor.
    function drawCart(g, x, y, len, dir) {
      const series = ctx.pal.series || ["#e5484d", "#4dabf7", "#f2b705"];
      const col = series[(len - 1) % series.length];
      const w = len * T;
      if (len === 1) {
        g.strokeStyle = "#1d1d1d"; g.lineWidth = 3;
        g.beginPath(); g.arc(x + T * 0.25, y + T * 0.65, T * 0.17, 0, TAU); g.arc(x + T * 0.75, y + T * 0.65, T * 0.17, 0, TAU); g.stroke();
        fillRR(g, x + T * 0.2, y + T * 0.3, T * 0.6, T * 0.2, 4, col);
        circle(g, x + T * (dir > 0 ? 0.62 : 0.38), y + T * 0.22, T * 0.12, "#f2d0a4");
      } else if (len === 2) {
        fillRR(g, x + 4, y + T * 0.18, w - 8, T * 0.52, 8, col);
        g.fillStyle = "#f3d36b"; g.fillRect(x + 10, y + T * 0.1, w - 20, T * 0.18);
        circle(g, x + T * 0.45, y + T * 0.78, T * 0.15, "#1d1d1d"); circle(g, x + w - T * 0.45, y + T * 0.78, T * 0.15, "#1d1d1d");
      } else {
        const front = dir > 0 ? x + w - T * 1.1 : x + T * 0.1;
        fillRR(g, x + 4, y + T * 0.3, w - 8, T * 0.42, 8, col);
        fillRR(g, front, y + T * 0.08, T, T * 0.5, 6, "#2b2b2b");
        circle(g, x + T * (dir > 0 ? 0.6 : w / T - 0.6), y + T * 0.72, T * 0.26, "#1d1d1d");
        circle(g, x + T * (dir > 0 ? w / T - 0.45 : 0.45), y + T * 0.78, T * 0.17, "#1d1d1d");
      }
    }
    function drawHog(g, x, y, dir, sleeping, hurt) {
      const r = T * 0.34;
      g.save(); g.translate(x, y);
      g.rotate({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[dir] || 0);
      // spines
      g.fillStyle = "#5b3a1e";
      g.beginPath();
      for (let k = 0; k <= 12; k++) { const a = Math.PI * 0.15 + (k / 12) * Math.PI * 1.7, rr2 = k % 2 ? r : r * 1.28; g.lineTo(Math.cos(a + Math.PI / 2) * rr2, Math.sin(a + Math.PI / 2) * rr2 + r * 0.15); }
      g.closePath(); g.fill();
      // face pointing forwards
      g.fillStyle = hurt ? "#e8a0a0" : "#e8c08a";
      g.beginPath(); g.ellipse(0, -r * 0.55, r * 0.5, r * 0.62, 0, 0, TAU); g.fill();
      circle(g, 0, -r * 1.12, r * 0.13, "#1d1d1d");
      if (sleeping) { g.strokeStyle = "#1d1d1d"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-r * 0.3, -r * 0.6); g.lineTo(-r * 0.12, -r * 0.6); g.moveTo(r * 0.12, -r * 0.6); g.lineTo(r * 0.3, -r * 0.6); g.stroke(); }
      else { circle(g, -r * 0.22, -r * 0.62, r * 0.08, "#1d1d1d"); circle(g, r * 0.22, -r * 0.62, r * 0.08, "#1d1d1d"); }
      g.restore();
    }
    function drawTop(g) {
      // time bar
      const k = Math.max(0, timer / LIFE_TIME), bx = FX, bw = T * COLS, by = W > H ? FY + T * ROWS + 4 : FY - 26;
      fillRR(g, bx, by, bw, 12, 6, "rgba(0,0,0,.35)");
      if (k > 0) fillRR(g, bx, by, bw * k, 12, 6, k < 0.2 ? ctx.pal.warn : ctx.pal.good);
      if (W > H) {
        const x = FX + T * COLS + 30, w = W - x - 20;
        if (w > 160) {
          text(g, `Score ${score}`, x + w / 2, 60, { size: 26, color: "#fff", weight: 800 });
          text(g, `Level ${level}`, x + w / 2, 100, { size: 20, color: "#dfe8d0" });
          text(g, "♥ ".repeat(Math.max(0, lives)).trim() || "–", x + w / 2, 136, { size: 22, color: "#ffb0b0" });
          text(g, `Burrows ${filled.filter(Boolean).length} / ${BURROWS.length}`, x + w / 2, 172, { size: 18, color: "#dfe8d0" });
        }
      }
      if (state === "dead" || state === "level") {
        const msg = state === "dead" ? why : `Level ${level} cleared!`;
        fillRR(g, W / 2 - 220, H * 0.45 - 34, 440, 68, 16, "rgba(0,0,0,.6)");
        text(g, msg, W / 2, H * 0.45, { size: 26, color: state === "dead" ? "#ffd0c0" : "#ffffff" });
      }
    }
  },
};
