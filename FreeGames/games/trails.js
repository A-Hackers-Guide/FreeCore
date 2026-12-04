// Trailblaze — light-trail arena. Riders leave solid trails; touching a trail or the wall knocks you out.
// Solo vs 1–3 computer riders, or 2 players split (+ optional bots). Best of 5 rounds (first to 3).
import { particles, shaker, text, rr, shade, alpha, TAU } from "../lib/draw.js";
import { newArena, step, turn, roundResult, botDir, matchWinner, DIRS } from "../logic/trails.js";

const CELL = 16, TOP = 54, PAD = 12, NEED = 3, MAX_ROUNDS = 9;
const dims = (aspect) => (aspect < 0.9 ? [28, 44] : aspect < 1.4 ? [40, 32] : [56, 30]);

export default {
  size: (aspect) => { const [c, r] = dims(aspect); return [c * CELL + PAD * 2, r * CELL + TOP + PAD]; },
  realtime: true,
  touch: "dpad",
  create(ctx) {
    const W = ctx.W, H = ctx.H, versus = !!ctx.modeDef.split, D = ctx.diff;
    const COLS = Math.round((W - PAD * 2) / CELL), ROWS = Math.round((H - TOP - PAD) / CELL);
    const humans = versus ? 2 : 1;
    const bots = versus ? Math.max(0, Math.min(2, Number(ctx.opt("vsbots") ?? 0))) : Math.max(1, Math.min(3, Number(ctx.opt("bots") ?? 3)));
    const N = humans + bots;
    const interval = [0.1, 0.085, 0.072][D];
    const names = Array.from({ length: N }, (_, i) => (i < humans ? (versus ? "Player " + (i + 1) : "You") : "Bot " + (i - humans + 1)));
    const cols = ctx.pal.players.slice(0, 4);
    const fx = particles(ctx.lowFx ? 80 : 420), shake = shaker();
    const wins = new Array(N).fill(0);
    let s, paths, prev, queues, acc, state, timer, round = 0, msg = "", fades, humanDeadSteps, roundsLostByHuman = 0, draws = 0;
    const swipes = new Map();

    const bg = document.createElement("canvas");
    bg.width = W; bg.height = H;
    {
      const b = bg.getContext("2d");
      const gr = b.createRadialGradient(W / 2, H / 2, 30, W / 2, H / 2, Math.max(W, H) * 0.7);
      gr.addColorStop(0, "#14123a"); gr.addColorStop(1, "#05040f");
      b.fillStyle = gr; b.fillRect(0, 0, W, H);
      b.strokeStyle = "rgba(120,140,255,.08)"; b.lineWidth = 1;
      for (let x = 0; x <= COLS; x++) { b.beginPath(); b.moveTo(PAD + x * CELL + 0.5, TOP); b.lineTo(PAD + x * CELL + 0.5, TOP + ROWS * CELL); b.stroke(); }
      for (let y = 0; y <= ROWS; y++) { b.beginPath(); b.moveTo(PAD, TOP + y * CELL + 0.5); b.lineTo(PAD + COLS * CELL, TOP + y * CELL + 0.5); b.stroke(); }
      b.strokeStyle = "rgba(140,160,255,.55)"; b.lineWidth = 3; b.strokeRect(PAD - 1.5, TOP - 1.5, COLS * CELL + 3, ROWS * CELL + 3);
    }
    const cx = (x) => PAD + x * CELL + CELL / 2, cy = (y) => TOP + y * CELL + CELL / 2;

    function hud() { ctx.hud(versus ? { P1: wins[0], P2: wins[1], Round: round } : { You: wins[0], Bots: Math.max(...wins.slice(1)), Round: round }); }
    function startRound() {
      round++;
      s = newArena(COLS, ROWS, N);
      paths = s.riders.map((r) => [[r.x, r.y]]);
      prev = s.riders.map((r) => [r.x, r.y]);
      queues = s.riders.map(() => []);
      fades = []; acc = 0; humanDeadSteps = 0;
      state = "count"; timer = 2.4; msg = "";
      hud();
    }
    function kill(i) {
      const r = s.riders[i];
      const [dx, dy] = DIRS[r.dir];
      const x = cx(r.x + dx * 0.5), y = cy(r.y + dy * 0.5);
      fx.burst(x, y, { n: ctx.lowFx ? 12 : 44, color: [cols[i], "#fff", shade(cols[i], 0.4)], speed: 260, life: 0.8, size: 4 });
      shake.add(i < humans ? 10 : 6);
      ctx.sfx("explode", { pitch: 1 + i * 0.08 }); if (i < humans) ctx.haptic("error");
      fades.push({ i, t: 0.9 });
    }
    function endRound() {
      const { winner } = roundResult(s);
      state = "between"; timer = 2.2;
      if (winner >= 0) { wins[winner]++; msg = winner < humans ? (versus ? names[winner] + " takes the round!" : "You take the round!") : names[winner] + " takes the round"; ctx.sfx(winner < humans ? "coin" : "error"); }
      else { msg = "Draw — no point"; ctx.sfx("thud"); }
      if (!versus && winner !== 0) roundsLostByHuman++;
      hud();
      if (winner >= 0) draws = 0; else draws++;
      let mw = matchWinner(wins, NEED);
      // No endless matches: two idle riders crash symmetrically every round (a draw each time),
      // so after 3 draws in a row or MAX_ROUNDS rounds the leader takes the match (or it's drawn).
      if (mw == null && (draws >= 3 || round >= MAX_ROUNDS)) {
        const top = Math.max(...wins), leaders = wins.map((w, i) => (w === top ? i : -1)).filter((i) => i >= 0);
        if (leaders.length === 1) mw = leaders[0];
        else {
          state = "done"; msg = "Match drawn";
          const detail = names.map((n, i) => n + " " + wins[i]).join(" · ") + ` · ${round} rounds`;
          ctx.later(() => ctx.end({ title: "Match drawn", detail: detail + (draws >= 3 ? " · three draws in a row" : "") }), 1400);
          return;
        }
      }
      if (mw != null) {
        state = "done"; msg = mw < humans ? (versus ? names[mw] + " wins the match!" : "You win the match!") : names[mw] + " wins the match";
        if (!versus && mw === 0) { ctx.badge("match"); if (roundsLostByHuman === 0) ctx.badge("sweep"); if (D === 2 && bots === 3) ctx.badge("hard3"); }
        const detail = names.map((n, i) => n + " " + wins[i]).join(" · ");
        ctx.later(() => ctx.end(versus ? { title: names[mw] + " wins!", detail } : { won: mw === 0, title: mw === 0 ? "You win the match!" : names[mw] + " wins the match", detail }), 1400);
      }
    }
    function doStep() {
      s.riders.forEach((r, i) => {
        if (!r.alive) return;
        if (i < humans) { while (queues[i].length) { const d = queues[i].shift(); if (d !== r.dir && turn(s, i, d)) break; } }
        else turn(s, i, botDir(s, i, D, ctx.rng));
      });
      prev = s.riders.map((r) => [r.x, r.y]);
      const dead = step(s);
      s.riders.forEach((r, i) => { if (r.alive) paths[i].push([r.x, r.y]); });
      dead.forEach(kill);
      if (dead.length === 0 && !ctx.lowFx && s.steps % 2 === 0) s.riders.forEach((r, i) => { if (r.alive) fx.burst(cx(prev[i][0]), cy(prev[i][1]), { n: 1, color: cols[i], speed: 30, life: 0.4, size: 2 }); });
      if (roundResult(s).over) endRound();
    }

    function press(b, p) {
      if (!DIRS[b] || state === "done") return;
      const i = versus ? p : 0;
      if (queues && queues[i] && queues[i].length < 2) queues[i].push(b);
    }

    startRound();
    return {
      debug: () => ({ s, state, humans }), // peek for automated tests
      update(dt) {
        fx.update(dt); shake.update(dt);
        for (let k = fades.length - 1; k >= 0; k--) {
          const f = fades[k]; f.t -= dt;
          if (f.t <= 0) { for (let c = 0; c < s.grid.length; c++) if (s.grid[c] === f.i + 1) s.grid[c] = 0; paths[f.i] = []; fades.splice(k, 1); }
        }
        if (state === "count") { const before = Math.ceil(timer); timer -= dt; if (Math.ceil(timer) !== before && timer > 0) ctx.sfx("tick"); if (timer <= 0) { state = "run"; ctx.sfx("select"); } return; }
        if (state === "between") { timer -= dt; if (timer <= 0) startRound(); return; }
        if (state !== "run") return;
        const humansAlive = s.riders.slice(0, humans).some((r) => r.alive);
        acc += dt * (humansAlive ? 1 : 5); // spectate fast once every human is out
        while (acc >= interval && state === "run") { acc -= interval; doStep(); }
      },
      button(b, p) { press(b, p); },
      pointer(type, x, y, e) {
        const id = e ? e.pointerId : 0;
        if (type === "down") { swipes.set(id, { x, y, p: versus ? (W > H ? (x < W / 2 ? 0 : 1) : (y > H / 2 ? 0 : 1)) : 0 }); return; }
        const sw = swipes.get(id);
        if (!sw) return;
        if (type === "up") { swipes.delete(id); return; }
        const dx = x - sw.x, dy = y - sw.y;
        if (Math.hypot(dx, dy) > 26) {
          const dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down");
          press(dir, sw.p);
          sw.x = x; sw.y = y;
        }
      },
      draw(g) {
        g.drawImage(bg, 0, 0, W, H);
        g.save(); shake.apply(g);
        const k = state === "run" ? Math.min(1, acc / interval) : 1;
        g.lineCap = "round"; g.lineJoin = "round";
        s.riders.forEach((r, i) => {
          const path = paths[i];
          if (!path.length) return;
          const fade = fades.find((f) => f.i === i);
          const a = fade ? Math.max(0, fade.t / 0.9) * (0.5 + 0.5 * Math.sin(fade.t * 30)) : 1;
          const hx = r.alive ? prev[i][0] + (r.x - prev[i][0]) * k : r.x, hy = r.alive ? prev[i][1] + (r.y - prev[i][1]) * k : r.y;
          const line = () => { g.beginPath(); g.moveTo(cx(path[0][0]), cy(path[0][1])); for (let j = 1; j < path.length - (r.alive ? 1 : 0); j++) g.lineTo(cx(path[j][0]), cy(path[j][1])); if (r.alive) g.lineTo(cx(hx), cy(hy)); };
          g.globalAlpha = a;
          if (!ctx.lowFx) { g.strokeStyle = alpha(cols[i], 0.22); g.lineWidth = CELL * 0.95; line(); g.stroke(); }
          g.strokeStyle = cols[i]; g.lineWidth = CELL * 0.5; line(); g.stroke();
          g.strokeStyle = alpha("#ffffff", 0.7); g.lineWidth = CELL * 0.14; line(); g.stroke();
          if (r.alive) {
            const X = cx(hx), Y = cy(hy);
            if (!ctx.lowFx) { g.shadowBlur = 20; g.shadowColor = cols[i]; }
            g.fillStyle = "#fff"; g.beginPath(); g.arc(X, Y, CELL * 0.48, 0, TAU); g.fill();
            g.shadowBlur = 0;
            g.fillStyle = cols[i];
            const q = CELL * 0.26;
            g.beginPath();
            if (!ctx.pal.shapes || i === 0) g.arc(X, Y, q, 0, TAU);
            else if (i === 1) g.rect(X - q, Y - q, q * 2, q * 2);
            else if (i === 2) { g.moveTo(X, Y - q * 1.2); g.lineTo(X + q * 1.1, Y + q); g.lineTo(X - q * 1.1, Y + q); }
            else { g.moveTo(X, Y - q * 1.3); g.lineTo(X + q * 1.3, Y); g.lineTo(X, Y + q * 1.3); g.lineTo(X - q * 1.3, Y); }
            g.fill();
          }
          g.globalAlpha = 1;
        });
        fx.draw(g);
        g.restore();
        // top strip: round + win pips per rider (names only when there's room)
        g.font = "700 15px system-ui, sans-serif";
        const full = names.reduce((w, n) => w + g.measureText(n).width + 26 + NEED * 14, 0) < W - 220;
        text(g, full ? "Round " + round + " · first to " + NEED : "Round " + round, PAD, TOP / 2, { size: 18, color: "#c8ccff", align: "left" });
        let x = W - PAD;
        for (let i = N - 1; i >= 0; i--) {
          const label = full ? names[i] : i < humans ? (versus ? "P" + (i + 1) : "You") : "";
          g.font = "700 15px system-ui, sans-serif";
          const lw = label ? g.measureText(label).width + 8 : 16, wd = lw + NEED * 14;
          x -= wd;
          g.globalAlpha = s.riders[i].alive || state !== "run" ? 1 : 0.4;
          if (label) text(g, label, x, TOP / 2, { size: 15, color: cols[i], align: "left" });
          else { g.fillStyle = cols[i]; g.beginPath(); g.arc(x + 5, TOP / 2, 6, 0, TAU); g.fill(); }
          for (let p = 0; p < NEED; p++) { g.fillStyle = p < wins[i] ? cols[i] : "rgba(255,255,255,.15)"; g.beginPath(); g.arc(x + lw + 6 + p * 14, TOP / 2, 5, 0, TAU); g.fill(); }
          g.globalAlpha = 1;
          x -= 14;
        }
        const big = ctx.bigUI ? 1.2 : 1;
        if (state === "count") {
          text(g, String(Math.ceil(timer)), W / 2, TOP + ROWS * CELL / 2, { size: 96 * big, color: "#fff", weight: 900, shadow: "rgba(0,0,0,.6)" });
          if (round === 1) {
            const hint = versus ? "P1: W A S D · P2: arrows · or swipe on your side" : "Steer with the arrows, the D-pad or swipes";
            text(g, hint, W / 2, TOP + ROWS * CELL / 2 + 80, { size: 18 * big, color: "#d9dcff", shadow: "rgba(0,0,0,.6)" });
          }
          s.riders.forEach((r, i) => { if (i < humans) { text(g, versus ? "P" + (i + 1) : "YOU", cx(r.x), cy(r.y) - 22, { size: 14, color: cols[i], shadow: "rgba(0,0,0,.7)" }); } });
        }
        if ((state === "between" || state === "done") && msg) {
          g.fillStyle = "rgba(6,5,20,.78)"; rr(g, W / 2 - 220 * big, TOP + ROWS * CELL / 2 - 34 * big, 440 * big, 68 * big, 18).fill();
          text(g, msg, W / 2, TOP + ROWS * CELL / 2, { size: Math.min(28 * big, 640 / Math.max(10, msg.length)), color: "#fff", weight: 900 });
        }
      },
    };
  },
};
