// Thaw — guess the hidden word letter by letter before the snowman melts.
// Solo: keep a streak going. 2 players: one hides a word, the other guesses (pass and play).
import { DIFFS, pickEntry, newRound, guess, isSolved, isMelted, validSecret, normalize, letterCount } from "../logic/thaw.js";
import { rr, text, circle, particles, clamp, lerp, ease, TAU } from "../lib/draw.js";

const ABC = ["ABCDEFG", "HIJKLMN", "OPQRSTU", "VWXYZ"];
const HINTS = ["No hint", "Animal", "Food", "Place", "Thing", "Activity", "Nature", "Phrase", "Job", "Feeling"];
const SKY = "#13284a", ICE = "#e8f4ff", NAVY = "#0d1b33";
const WIN_POINTS = 3;

export default {
  size: (aspect) => (aspect > 1.15 ? [1000, 640] : [600, Math.round(clamp(600 / aspect, 1000, 1300))]),
  touch: "none",
  textInput: true,
  create(ctx, saved) {
    const pvp = ctx.mode === "pvp";
    const diff = DIFFS[ctx.diff] || DIFFS[1];
    const melts = diff.melts;
    const P = ctx.pal.players;
    // ---- game state (serializable)
    let st = saved || {
      phase: pvp ? "setup" : "guess", // setup | handoff | guess | result
      streak: 0, used: [], cat: "", round: null,
      setter: 0, points: [0, 0], secret: "", hint: 0, rounds: 0,
    };
    if (!saved && !pvp) startSolo();

    // ---- view state
    let shownM = st.round ? st.round.misses / melts : 0, cheer = 0, shake = 0, msg = "", msgT = 0, done = false, ended = false, flash = {};
    const fx = particles(ctx.lowFx ? 60 : 300);
    const flakes = Array.from({ length: ctx.lowFx ? 14 : 44 }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.6, v: 0.03 + Math.random() * 0.05, p: Math.random() * TAU }));
    const drips = [];

    /* ------------------------------------------------------------ layout */
    const wide = ctx.W > ctx.H;
    let L;
    if (wide) L = { sx: 220, ground: 470, sceneH: 640, sceneW: 440, cx: 720, catY: 70, wordY: 175, wordW: 500, meltY: 270, kbY: 312, kw: 62, kh: 60, kg: 8 };
    else {
      const kbY = ctx.H - (4 * 74 + 96), meltY = kbY - 44, wordY = meltY - 92, catY = wordY - 84;
      L = { sx: 300, ground: Math.min(480, catY - 56), sceneW: 600, cx: 300, catY, wordY, wordW: 556, meltY, kbY, kw: 70, kh: 66, kg: 8 };
      L.sceneH = L.ground + 40;
    }
    const big = ctx.bigUI ? 1.06 : 1;
    function keyRects() {
      const out = [];
      const setup = st.phase === "setup";
      ABC.forEach((row, r) => {
        const chars = [...row];
        if (setup && r === 3) chars.push(" ", "-");
        const widths = chars.map((c) => (c === " " ? L.kw * 1.5 : c === "-" ? L.kw * 1.2 : L.kw));
        const total = widths.reduce((a, b) => a + b, 0) + (chars.length - 1) * L.kg;
        let x = L.cx - total / 2;
        chars.forEach((c, i) => { out.push({ id: "k" + c, ch: c, x, y: L.kbY + r * (L.kh + L.kg), w: widths[i], h: L.kh }); x += widths[i] + L.kg; });
      });
      const by = L.kbY + 4 * (L.kh + L.kg) + 6;
      if (setup) {
        out.push({ id: "hint", label: "Hint: " + HINTS[st.hint], x: L.cx - 250, y: by, w: 290, h: 56 });
        out.push({ id: "done", label: "Hide it!", x: L.cx + 60, y: by, w: 190, h: 56, main: true });
      }
      return out;
    }
    const mainBtn = () => {
      if (st.phase === "handoff") return { id: "ready", label: "I'm ready", x: L.cx - 120, y: wide ? 400 : L.kbY + 80, w: 240, h: 64, main: true };
      if (st.phase === "result" && !done) return { id: "next", label: pvp ? "Next round" : "Next word", x: L.cx - 120, y: wide ? 470 : L.kbY + 150, w: 240, h: 64, main: true };
      return null;
    };
    const targets = () => {
      if (st.phase === "setup") return keyRects();
      if (st.phase === "guess") return keyRects();
      const m = mainBtn(); return m ? [m] : [];
    };
    const focus = { id: "kA", visible: !!ctx.tv };
    const centerOf = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
    function navTarget(fromId, dir) {
      const list = targets(); if (!list.length) return null;
      const cur = list.find((b) => b.id === fromId) || list[0], c = centerOf(cur);
      const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
      let best = null, bc = 1e9;
      for (const b of list) {
        if (b.id === cur.id) continue;
        const p = centerOf(b), vx = p.x - c.x, vy = p.y - c.y, along = vx * dx + vy * dy, dist = Math.hypot(vx, vy);
        if (along < 10 || along / dist < 0.34) continue;
        const cost = (dist * dist * dist) / (along * along);
        if (cost < bc - 0.5) { bc = cost; best = b; }
      }
      return best ? best.id : null;
    }
    const fixFocus = () => { const list = targets(); if (list.length && !list.some((b) => b.id === focus.id)) focus.id = list[0].id; };

    /* ----------------------------------------------------------- flow */
    function startSolo() {
      const e = pickEntry(ctx.rng, ctx.diff, st.used);
      st.used.push(e.answer); st.cat = e.category; st.round = newRound(e.answer); st.phase = "guess";
    }
    const guesser = () => 1 - st.setter;
    const hud = () => {
      if (pvp) ctx.hud({ [`P1`]: st.points[0], [`P2`]: st.points[1], Snow: st.phase === "guess" ? `${melts - st.round.misses}/${melts}` : "" });
      else ctx.hud({ ...(ctx.daily ? {} : { Streak: st.streak }), Snow: st.round ? `${melts - st.round.misses}/${melts}` : "", ...(ctx.daily ? { Word: "Today's" } : {}), ...(ctx.beat != null ? { Beat: ctx.beat } : {}) });
    };
    const say = (m, t = 1.8) => { msg = m; msgT = t; if (ctx.announce) ctx.announce(m); };
    hud();
    if (!saved) say(pvp ? `Player ${st.setter + 1}: type a secret word or phrase` : ctx.daily ? "Today's word: the same for everyone" : "Guess letters before the snowman melts!", 3.5);

    function guessLetter(ch) {
      if (st.phase !== "guess" || done) return;
      const r = guess(st.round, ch);
      if (r.result === "invalid") return;
      if (r.result === "repeat") { shake = 0.3; say(`You already tried ${ch}`, 1.3); ctx.sfx("error"); flash[ch] = 0.6; return; }
      st.round = r.state;
      flash[ch] = 0.6;
      if (r.result === "hit") {
        ctx.sfx("coin", { pitch: 0.9 + Math.min(r.count, 4) * 0.08 }); ctx.haptic("tap");
        cheer = Math.max(cheer, 0.5);
      } else {
        ctx.sfx("hit", { pitch: 0.7 }); ctx.haptic("error"); shake = 0.25;
        const left = melts - st.round.misses;
        say(left > 0 ? (left === 1 ? "Careful: one more and he's a puddle!" : `No ${ch}. The sun comes out…`) : "Oh no, a puddle!", 1.6);
        for (let i = 0; i < (ctx.lowFx ? 3 : 8); i++) drips.push({ x: L.sx + (Math.random() - 0.5) * 80, y: L.ground - 140 + Math.random() * 80, vy: 30 + Math.random() * 60, life: 1 });
      }
      hud();
      if (isSolved(st.round)) roundOver(true);
      else if (isMelted(st.round, melts)) roundOver(false);
      ctx.save();
    }
    function roundOver(won) {
      st.phase = "result";
      const ans = st.round.answer;
      if (won) {
        cheer = 2.2; ctx.sfx("combo"); ctx.haptic("success");
        if (!ctx.lowFx) for (let i = 0; i < 4; i++) fx.burst(L.sx + (Math.random() - 0.5) * 160, L.ground - 160 - Math.random() * 120, { n: 20, color: ["#ffffff", "#bfe3ff", "#ffe066", "#8fd3ff"], speed: 220, life: 1.1, size: 5, gravity: 120 });
        if (st.round.misses === 0) ctx.badge("flawless");
      } else { ctx.sfx("lose"); }
      if (pvp) {
        const winner = won ? guesser() : st.setter;
        st.points[winner]++;
        st.rounds++;
        say(won ? `Player ${guesser() + 1} saved the snowman! +1` : `Melted! Player ${st.setter + 1} scores`, 3);
        if (st.points[winner] >= WIN_POINTS) {
          done = true;
          ctx.later(() => endGame({ title: `Player ${winner + 1} wins!`, detail: `${st.points[0]} – ${st.points[1]} after ${st.rounds} rounds · last word: ${ans}` }), 2200);
        }
      } else if (won) {
        st.streak++;
        say(["Saved!", "Brrrilliant!", "Snow problem!", "Cool!", "Chilly work!"][st.streak % 5], 2.2);
        if (st.streak >= 5) ctx.badge("streak5");
        if (st.streak >= 10) ctx.badge("streak10");
        if (ctx.daily) { done = true; ctx.later(() => endGame({ won: true, score: 1, title: "Today's word: solved!", detail: `${ans} (${st.cat}) with ${st.round.misses} melt${st.round.misses === 1 ? "" : "s"}` }), 2000); }
      } else {
        done = true;
        say("The answer was " + ans, 4);
        ctx.later(() => endGame(ctx.daily
          ? { won: false, score: 0, title: "Melted!", detail: `Today's word was ${ans} (${st.cat})` }
          : { score: st.streak, title: "Melted!", detail: `${st.streak} word${st.streak === 1 ? "" : "s"} solved · the answer was ${ans} (${st.cat})` }), 2600);
      }
      hud(); fixFocus(); ctx.save();
    }
    function endGame(r) { if (ended) return; ended = true; ctx.end(r); }
    function next() {
      if (st.phase !== "result" || done) return;
      ctx.sfx("select");
      if (pvp) { st.setter = 1 - st.setter; st.secret = ""; st.hint = 0; st.round = null; st.phase = "setup"; say(`Player ${st.setter + 1}: type a secret. No peeking, Player ${guesser() + 1}!`, 3); }
      else startSolo();
      shownM = st.round ? 0 : shownM; cheer = 0; flash = {};
      focus.id = "kA"; hud(); fixFocus(); ctx.save();
    }
    function setupKey(ch) {
      if (ch === "-") { st.secret = st.secret.slice(0, -1); ctx.sfx("click", { pitch: 0.7 }); return; }
      if (ch === " ") { if (!st.secret || st.secret.endsWith(" ")) return; }
      const next = st.secret + ch;
      if (next.length > 18) { shake = 0.3; ctx.sfx("error"); return; }
      st.secret = next; ctx.sfx("click");
    }
    function hideSecret() {
      if (!validSecret(st.secret)) { shake = 0.4; ctx.sfx("error"); say("At least 3 letters (18 characters max)", 2); return; }
      st.round = newRound(normalize(st.secret));
      st.cat = st.hint ? HINTS[st.hint] : `From Player ${st.setter + 1}`;
      st.secret = "";
      st.phase = "handoff"; ctx.sfx("whoosh"); say("");
      fixFocus(); hud(); ctx.save();
    }
    function ready() { st.phase = "guess"; shownM = 0; focus.id = "kA"; ctx.sfx("select"); say(`Player ${guesser() + 1}, save the snowman!`, 2.5); hud(); ctx.save(); }
    function activate(id) {
      if (id === "next") return next();
      if (id === "ready") return ready();
      if (id === "done") return hideSecret();
      if (id === "hint") { st.hint = (st.hint + 1) % HINTS.length; ctx.sfx("tick"); return; }
      if (id[0] === "k") { const ch = id.slice(1); if (st.phase === "setup") setupKey(ch); else guessLetter(ch); }
    }
    const inRect = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    if (ctx.tv) fixFocus();

    /* ------------------------------------------------------------- art */
    function drawSky(g, t, m) {
      const W = wide ? L.sceneW : ctx.W, H = wide ? ctx.H : L.sceneH + 40;
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, mix("#0f2448", "#2d6cb0", m)); gr.addColorStop(1, mix("#3d6fa8", "#9fd0f0", m));
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      // sun grows as the snowman melts
      const sx = W - 80, sy = 80, sr = 26 + m * 22;
      const glow = g.createRadialGradient(sx, sy, sr * 0.5, sx, sy, sr * 3.2);
      glow.addColorStop(0, `rgba(255,214,90,${0.25 + m * 0.45})`); glow.addColorStop(1, "rgba(255,214,90,0)");
      g.fillStyle = glow; g.fillRect(sx - sr * 3.2, sy - sr * 3.2, sr * 6.4, sr * 6.4);
      g.save(); g.translate(sx, sy); g.rotate(t * 0.3);
      g.strokeStyle = `rgba(255,220,110,${0.4 + m * 0.5})`; g.lineWidth = 4; g.lineCap = "round";
      for (let i = 0; i < 10; i++) { const a = (i * TAU) / 10; g.beginPath(); g.moveTo(Math.cos(a) * (sr + 6), Math.sin(a) * (sr + 6)); g.lineTo(Math.cos(a) * (sr + 14 + m * 6), Math.sin(a) * (sr + 14 + m * 6)); g.stroke(); }
      g.restore();
      circle(g, sx, sy, sr, mix("#ffe9a0", "#ffd23f", m));
      circle(g, sx - sr * 0.3, sy - sr * 0.1, sr * 0.09, "#7a4b00"); circle(g, sx + sr * 0.3, sy - sr * 0.1, sr * 0.09, "#7a4b00");
      g.strokeStyle = "#7a4b00"; g.lineWidth = 2; g.beginPath(); g.arc(sx, sy + sr * 0.05, sr * 0.35, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
      // hills
      g.fillStyle = mix("#c9dcf2", "#d7ecd5", m * 0.6);
      g.beginPath(); g.moveTo(0, L.ground - 30); g.quadraticCurveTo(W * 0.25, L.ground - 90, W * 0.55, L.ground - 40); g.quadraticCurveTo(W * 0.8, L.ground - 5, W, L.ground - 60); g.lineTo(W, H); g.lineTo(0, H); g.fill();
      const sn = g.createLinearGradient(0, L.ground - 20, 0, H);
      sn.addColorStop(0, "#f4f9ff"); sn.addColorStop(1, "#cfe2f7");
      g.fillStyle = sn; g.beginPath(); g.moveTo(0, L.ground - 6); g.quadraticCurveTo(W / 2, L.ground - 26, W, L.ground - 4); g.lineTo(W, H); g.lineTo(0, H); g.fill();
      // little pine trees
      for (const [px, s] of [[W * 0.1, 1], [W * 0.18, 0.75], [W * 0.86, 0.9]]) {
        const by = L.ground - 18;
        g.fillStyle = "#2f6b57";
        for (let k = 0; k < 3; k++) { const w = (36 - k * 8) * s, y = by - k * 18 * s; g.beginPath(); g.moveTo(px - w, y); g.lineTo(px + w, y); g.lineTo(px, y - 34 * s); g.fill(); }
        g.fillStyle = "rgba(255,255,255,.85)";
        for (let k = 0; k < 3; k++) { const w = (36 - k * 8) * s * 0.45, y = by - k * 18 * s - 34 * s * 0.55; g.beginPath(); g.moveTo(px - w, y); g.lineTo(px + w, y); g.lineTo(px, y - 34 * s * 0.45); g.fill(); }
      }
      // snowflakes
      g.fillStyle = "rgba(255,255,255,.85)";
      for (const f of flakes) { const x = (f.x + Math.sin(t * 0.8 + f.p) * 0.01) * W, y = f.y * (L.ground + 10); g.globalAlpha = 0.5 + 0.5 * (1 - m * 0.7); g.beginPath(); g.arc(x, y, f.r, 0, TAU); g.fill(); }
      g.globalAlpha = 1;
    }
    function drawSnowman(g, t, m, happy) {
      const x = L.sx, gy = L.ground, s = 1 - m;
      const bounce = happy > 0 ? Math.abs(Math.sin(t * 9)) * 10 * Math.min(1, happy) : 0;
      // puddle
      const pr = 46 + m * 120, pry = 9 + m * 14;
      const pg = g.createRadialGradient(x, gy, 4, x, gy, pr);
      pg.addColorStop(0, "rgba(150,205,255,.85)"); pg.addColorStop(1, "rgba(150,205,255,.35)");
      g.fillStyle = pg; g.beginPath(); g.ellipse(x, gy + 2, pr, pry, 0, 0, TAU); g.fill();
      g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 2; g.beginPath(); g.ellipse(x - pr * 0.2, gy, pr * 0.4, pry * 0.4, 0, Math.PI * 1.1, Math.PI * 1.7); g.stroke();
      if (m >= 0.985) {
        // only the bits are left, floating in the puddle
        drawHat(g, x + 58, gy - 6, 0.85, 1.35);
        carrot(g, x - 20, gy - 2, 0.9, 0.3);
        circle(g, x - 54, gy, 4.5, "#1b1d24"); circle(g, x + 12, gy + 5, 4.5, "#1b1d24");
        g.fillStyle = "#e5484d"; rr(g, x - 92, gy - 3, 44, 9, 4).fill(); rr(g, x - 60, gy - 3, 9, 18, 4).fill();
        g.strokeStyle = "#7a4a22"; g.lineWidth = 4; g.lineCap = "round";
        g.beginPath(); g.moveTo(x + 90, gy + 4); g.lineTo(x + 130, gy - 2); g.stroke();
        g.beginPath(); g.moveTo(x - 100, gy + 8); g.lineTo(x - 140, gy + 2); g.stroke();
        return;
      }
      const r1 = 66 * (0.42 + 0.58 * s), r2 = 48 * (0.42 + 0.58 * s), r3 = 36 * (0.5 + 0.5 * s);
      const sq = 1 + m * 0.35;
      const y1 = gy - r1 / sq * 0.95 - bounce, y2 = y1 - r1 / sq * 0.8 - r2 * 0.82, y3 = y2 - r2 * 0.8 - r3 * 0.86;
      const snowBall = (cx, cy, r, squash) => {
        const gr = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r * 1.1);
        gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.7, mix("#e9f3ff", "#d6ecff", m)); gr.addColorStop(1, mix("#b9d3ef", "#9cc6ee", m));
        g.fillStyle = gr; g.beginPath(); g.ellipse(cx, cy, r * squash, r / squash, 0, 0, TAU); g.fill();
      };
      // arms (behind the body)
      const armDroop = (k) => clamp((m - k) / 0.25, 0, 1);
      const arm = (side, droop) => {
        const ax = x + side * r2 * 0.85, ay = y2 - r2 * 0.1;
        const up = happy > 0 ? -1.1 : -0.45;
        const a = lerp(up, 1.2, ease.out(droop));
        const len = 58 * (0.6 + 0.4 * s);
        const ex = ax + side * Math.cos(a) * len, ey = ay + Math.sin(a) * len;
        g.strokeStyle = "#7a4a22"; g.lineWidth = 5; g.lineCap = "round";
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(ex, ey); g.stroke();
        const mx = lerp(ax, ex, 0.65), my = lerp(ay, ey, 0.65);
        g.lineWidth = 3.5; g.beginPath(); g.moveTo(mx, my); g.lineTo(mx + side * 12, my - 14 + droop * 10); g.stroke();
        g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + side * 10, ey - 6); g.stroke();
      };
      arm(-1, armDroop(0.3)); arm(1, armDroop(0.55));
      snowBall(x, y1, r1, sq);
      snowBall(x, y2, r2, 1 + m * 0.2);
      // coal buttons
      for (let i = 0; i < 3; i++) circle(g, x, y2 - r2 * 0.4 + i * r2 * 0.4, 3.6 * (0.6 + 0.4 * s), "#1b1d24");
      snowBall(x, y3, r3, 1 + m * 0.12);
      // scarf
      const scarfY = y3 + r3 * 0.82;
      g.fillStyle = P[0] === "#e5484d" ? "#e5484d" : P[0];
      rr(g, x - r3 * 0.95, scarfY - 6, r3 * 1.9, 12, 6).fill();
      g.save(); g.translate(x + r3 * 0.5, scarfY + 2); g.rotate(0.25 + Math.sin(t * 2.4) * 0.12);
      rr(g, -5, 0, 12, 30 * (0.6 + 0.4 * s), 5).fill();
      g.fillStyle = "rgba(255,255,255,.55)"; g.fillRect(-5, 12, 12, 3); g.fillRect(-5, 19, 12, 3);
      g.restore();
      g.fillStyle = "rgba(255,255,255,.55)"; for (let i = -2; i <= 2; i++) g.fillRect(x + i * r3 * 0.36 - 1.5, scarfY - 6, 3, 12);
      // face
      const ey = y3 - r3 * 0.18, ex = r3 * 0.34;
      const worried = m > 0.55;
      circle(g, x - ex, ey, 4.2, "#1b1d24"); circle(g, x + ex, ey, 4.2, "#1b1d24");
      circle(g, x - ex + 1.3, ey - 1.4, 1.3, "#fff"); circle(g, x + ex + 1.3, ey - 1.4, 1.3, "#fff");
      if (worried) { g.strokeStyle = "#1b1d24"; g.lineWidth = 2; g.beginPath(); g.moveTo(x - ex - 6, ey - 9); g.lineTo(x - ex + 4, ey - 12); g.moveTo(x + ex + 6, ey - 9); g.lineTo(x + ex - 4, ey - 12); g.stroke(); }
      circle(g, x - r3 * 0.6, y3 + r3 * 0.2, 5, "rgba(255,140,160,.35)"); circle(g, x + r3 * 0.6, y3 + r3 * 0.2, 5, "rgba(255,140,160,.35)");
      carrot(g, x + 2, y3 + r3 * 0.05, 0.6 + 0.4 * s, 0);
      // mouth: smile → small "o" as he gets worried
      const my = y3 + r3 * 0.45;
      if (happy > 0 || m < 0.3) for (let i = -2; i <= 2; i++) { const a = Math.PI / 2 + i * 0.32; circle(g, x + Math.cos(a) * r3 * 0.42, my - r3 * 0.28 + Math.sin(a) * r3 * 0.3, 2.3, "#1b1d24"); }
      else if (!worried) for (let i = -2; i <= 2; i++) circle(g, x + i * r3 * 0.15, my, 2.2, "#1b1d24");
      else { g.strokeStyle = "#1b1d24"; g.lineWidth = 2.6; g.beginPath(); g.ellipse(x, my, 4.5, 6 + Math.sin(t * 5) * 1, 0, 0, TAU); g.stroke(); }
      // hat slides as he melts
      const tilt = -0.15 + m * 0.9, slide = m > 0.6 ? (m - 0.6) * 60 : 0;
      drawHat(g, x + r3 * 0.1 + slide, y3 - r3 * 0.78 + slide * 0.3, 0.9 * (0.75 + 0.25 * s), tilt);
      // sweat drops when worried
      if (m > 0.3) { const dy = (t * 40) % 30; g.fillStyle = "rgba(160,210,255,.9)"; g.beginPath(); g.ellipse(x - r3 * 1.05, y3 - 4 + dy, 3, 4.5, 0, 0, TAU); g.fill(); }
    }
    function drawHat(g, x, y, s, rot) {
      g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
      g.fillStyle = "#232838"; rr(g, -34, -6, 68, 12, 6).fill();
      g.fillStyle = "#2d3347"; rr(g, -22, -46, 44, 44, 7).fill();
      g.fillStyle = P[1]; g.fillRect(-22, -16, 44, 9);
      g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(-18, -42, 6, 24);
      g.restore();
    }
    function carrot(g, x, y, s, rot) {
      g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
      g.fillStyle = "#ff8a2a"; g.beginPath(); g.moveTo(0, -6); g.lineTo(34, 1); g.lineTo(0, 6); g.closePath(); g.fill();
      g.strokeStyle = "rgba(160,70,0,.5)"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(10, -3); g.lineTo(13, 2); g.moveTo(20, -1); g.lineTo(22, 2); g.stroke();
      g.restore();
    }

    function drawWord(g, t) {
      const answer = st.round.answer, revealAll = st.phase === "result";
      const words = answer.split(" ");
      let ts = 48, lines;
      for (ts = 50; ts >= 22; ts -= 2) {
        const gap = ts * 0.12, space = ts * 0.7;
        lines = [[]]; let w = 0;
        for (const wd of words) {
          const ww = wd.length * (ts + gap) - gap;
          if (lines.at(-1).length && w + space + ww > L.wordW) { lines.push([]); w = 0; }
          w += (lines.at(-1).length ? space : 0) + ww; lines.at(-1).push(wd);
        }
        if (lines.length <= 2 && lines.every((ln) => ln.join(" ").length * (ts + gap) <= L.wordW + space)) break;
      }
      const gap = ts * 0.12, space = ts * 0.7, lh = ts * 1.32;
      const dx = shake > 0 ? Math.sin(shake * 70) * 9 * shake : 0;
      lines.forEach((ln, li) => {
        const lw = ln.reduce((a, wd) => a + wd.length * (ts + gap) - gap, 0) + space * (ln.length - 1);
        let x = L.cx - lw / 2 + dx;
        const y = L.wordY - ((lines.length - 1) * lh) / 2 + li * lh;
        for (const wd of ln) {
          for (const ch of wd) {
            const known = st.round.guessed.includes(ch);
            g.fillStyle = known ? "rgba(232,244,255,.95)" : "rgba(232,244,255,.10)";
            rr(g, x, y - ts / 2, ts, ts, ts * 0.2).fill();
            if (!known && !revealAll) { g.fillStyle = "rgba(232,244,255,.55)"; g.fillRect(x + ts * 0.18, y + ts * 0.36, ts * 0.64, 3); }
            if (known) text(g, ch, x + ts / 2, y + 2, { size: ts * 0.62, color: NAVY, weight: 800 });
            else if (revealAll) text(g, ch, x + ts / 2, y + 2, { size: ts * 0.62, color: ctx.pal.warn, weight: 800 });
            x += ts + gap;
          }
          x += space - gap;
        }
      });
    }

    /* ---------------------------------------------------------- instance */
    return {
      get animating() { return true; },
      get focusInfo() { return { id: focus.id, visible: focus.visible, targets: targets(), navTarget, phase: st.phase, answer: st.round?.answer }; },
      update(dt) {
        const target = st.round && st.phase !== "setup" && st.phase !== "handoff" ? st.round.misses / melts : 0;
        shownM += (target - shownM) * Math.min(1, dt * 3);
        if (cheer > 0) cheer = Math.max(0, cheer - dt);
        if (shake > 0) shake = Math.max(0, shake - dt);
        if (msgT > 0) { msgT -= dt; if (msgT <= 0) msg = ""; }
        for (const k in flash) { flash[k] -= dt; if (flash[k] <= 0) delete flash[k]; }
        for (const f of flakes) { f.y += f.v * dt; if (f.y > 1) { f.y = 0; f.x = Math.random(); } }
        for (let i = drips.length - 1; i >= 0; i--) { const d = drips[i]; d.vy += 300 * dt; d.y += d.vy * dt; if (d.y > L.ground) drips.splice(i, 1); }
        fx.update(dt);
      },
      button(b, p, repeat) {
        if (["up", "down", "left", "right"].includes(b)) {
          if (!focus.visible) { focus.visible = true; fixFocus(); return; }
          fixFocus(); const id = navTarget(focus.id, b); if (id) { focus.id = id; ctx.sfx("tick"); }
        } else if (b === "a" && !repeat) {
          const m = mainBtn(); if (m) return activate(m.id);
          if (!focus.visible) { focus.visible = true; fixFocus(); return; }
          fixFocus(); activate(focus.id);
        } else if (b === "b" && st.phase === "setup") setupKey("-");
        else if (b === "c" && !repeat && st.phase === "setup") hideSecret();
      },
      key(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return false;
        const k = e.key;
        if (/^[a-zA-Z]$/.test(k)) {
          focus.visible = false;
          if (st.phase === "setup") setupKey(k.toUpperCase()); else if (st.phase === "guess") guessLetter(k.toUpperCase());
          return true;
        }
        if (st.phase === "setup") {
          if (k === "Backspace") { setupKey("-"); return true; }
          if (k === " ") { setupKey(" "); return true; }
          if (k === "Enter") { if (focus.visible) activate(focus.id); else hideSecret(); return true; }
        }
        if (k === "Enter" || k === " ") {
          const m = mainBtn(); if (m) { activate(m.id); return true; }
          if (st.phase === "guess" && focus.visible) { activate(focus.id); return true; }
          return k === "Enter";
        }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "down") return;
        const list = targets();
        const b = list.find((r) => inRect(r, x, y));
        if (b) { focus.visible = false; focus.id = b.id; activate(b.id); }
      },
      serialize: () => st,
      draw(g) {
        const t = performance.now() / 1000;
        // background panel
        const bg = g.createLinearGradient(0, 0, 0, ctx.H);
        bg.addColorStop(0, "#102040"); bg.addColorStop(1, "#08111f");
        g.fillStyle = bg; g.fillRect(0, 0, ctx.W, ctx.H);
        const hideScene = st.phase === "setup";
        g.save(); g.beginPath(); g.rect(0, 0, wide ? L.sceneW : ctx.W, wide ? ctx.H : L.sceneH); g.clip();
        drawSky(g, t, hideScene ? 0 : shownM);
        if (!hideScene && st.phase !== "handoff") drawSnowman(g, t, shownM, cheer);
        else drawSnowman(g, t, 0, 0);
        for (const d of drips) { g.fillStyle = "rgba(150,205,255,.9)"; g.beginPath(); g.ellipse(d.x, d.y, 2.5, 4, 0, 0, TAU); g.fill(); }
        g.restore();
        fx.draw(g);
        if (wide) { g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(L.sceneW, 0, 2, ctx.H); }

        // message bubble over the scene
        if (msg) {
          g.font = "700 17px system-ui, sans-serif";
          const w = Math.min(g.measureText(msg).width + 34, (wide ? L.sceneW : ctx.W) - 30);
          const mx = wide ? L.sceneW / 2 : ctx.W / 2, my = 36;
          g.globalAlpha = clamp(msgT * 3, 0, 1);
          g.fillStyle = "rgba(10,22,44,.85)"; rr(g, mx - w / 2, my - 18, w, 36, 18).fill();
          text(g, msg, mx, my + 1, { size: 17, color: "#e8f4ff", weight: 700 });
          g.globalAlpha = 1;
        }

        if (st.phase === "setup") {
          const who = st.setter;
          text(g, `Player ${who + 1}: hide a word`, L.cx, L.catY - (wide ? 0 : 6), { size: 24, color: P[who], weight: 800 });
          text(g, `Player ${2 - who}, look away!`, L.cx, L.catY + 30, { size: 16, color: "rgba(232,244,255,.7)", weight: 600 });
          const shown = st.secret ? st.secret.replace(/[A-Z]/g, (c) => c) : "";
          g.fillStyle = "rgba(232,244,255,.08)"; rr(g, L.cx - L.wordW / 2, L.wordY - 34, L.wordW, 68, 16).fill();
          text(g, shown ? shown.replace(/ /g, "·") : "type here", L.cx, L.wordY, { size: shown.length > 12 ? 26 : 34, color: shown ? "#fff" : "rgba(232,244,255,.3)", weight: 800 });
          text(g, `${letterCount(normalize(st.secret))} letters · up to 18 characters · Space makes a phrase`, L.cx, L.meltY - 20, { size: 14, color: "rgba(232,244,255,.55)", weight: 600 });
        } else if (st.phase === "handoff") {
          g.fillStyle = "rgba(10,22,44,.6)"; rr(g, L.cx - 240, (wide ? 140 : L.catY - 30), 480, 220, 22).fill();
          text(g, `Pass to Player ${guesser() + 1}`, L.cx, (wide ? 200 : L.catY + 30), { size: 30, color: P[guesser()], weight: 800 });
          text(g, `The secret has ${letterCount(st.round.answer)} letters`, L.cx, (wide ? 250 : L.catY + 80), { size: 18, color: "#e8f4ff", weight: 600 });
          text(g, `Hint: ${st.cat}`, L.cx, (wide ? 285 : L.catY + 115), { size: 18, color: "rgba(232,244,255,.7)", weight: 600 });
        } else {
          // category clue
          g.font = "800 18px system-ui, sans-serif";
          const label = st.cat.toUpperCase();
          const cw = g.measureText(label).width + 50;
          g.fillStyle = "rgba(143,211,255,.16)"; rr(g, L.cx - cw / 2, L.catY - 18, cw, 36, 18).fill();
          text(g, label, L.cx, L.catY + 1, { size: 18, color: "#bfe3ff", weight: 800 });
          if (pvp) text(g, `Player ${guesser() + 1} guessing`, L.cx, L.catY + 36, { size: 14, color: P[guesser()], weight: 700 });
          drawWord(g, t);
          // snow left: snowflake pips
          const left = melts - st.round.misses, pw = 30;
          for (let i = 0; i < melts; i++) {
            const x = L.cx - ((melts - 1) * pw) / 2 + i * pw, on = i < left;
            flakeIcon(g, x, L.meltY, on ? 10 : 7, on ? "#e8f4ff" : "rgba(232,244,255,.18)");
          }
        }

        // keyboard
        if (st.phase === "setup" || st.phase === "guess") {
          for (const b of keyRects()) {
            const isKey = !!b.ch;
            let fill = "rgba(232,244,255,.12)", col = "#e8f4ff", mark = 0;
            if (isKey && st.phase === "guess" && st.round.guessed.includes(b.ch)) {
              const hit = st.round.answer.includes(b.ch);
              fill = hit ? ctx.pal.good : "rgba(255,255,255,.04)"; col = hit ? "#fff" : "rgba(232,244,255,.28)"; mark = hit ? 1 : -1;
            }
            if (b.main) fill = "#8fd3ff";
            const k = flash[b.ch] > 0 ? 1 + flash[b.ch] * 0.12 : 1;
            g.save(); g.translate(b.x + b.w / 2, b.y + b.h / 2); g.scale(k, k);
            g.fillStyle = fill; rr(g, -b.w / 2, -b.h / 2, b.w, b.h, 12).fill();
            const label = b.label || (b.ch === " " ? "Space" : b.ch === "-" ? "⌫" : b.ch);
            text(g, label, 0, 1, { size: b.label || b.ch === " " ? 18 : 26 * big, color: b.main ? NAVY : col, weight: 800 });
            if (mark === 1) circle(g, b.w / 2 - 9, -b.h / 2 + 9, 3.5, "#fff");
            if (mark === -1) { g.strokeStyle = "rgba(232,244,255,.35)"; g.lineWidth = 2; g.beginPath(); g.moveTo(-b.w * 0.3, b.h * 0.3); g.lineTo(b.w * 0.3, -b.h * 0.3); g.stroke(); }
            g.restore();
            if (focus.visible && focus.id === b.id) { g.strokeStyle = "#fff"; g.lineWidth = 3 + Math.sin(t * 6); rr(g, b.x - 4, b.y - 4, b.w + 8, b.h + 8, 15).stroke(); }
          }
        }
        const m = mainBtn();
        if (m) {
          g.fillStyle = "#8fd3ff"; rr(g, m.x, m.y, m.w, m.h, 32).fill();
          text(g, m.label, m.x + m.w / 2, m.y + m.h / 2 + 1, { size: 22, color: NAVY, weight: 800 });
          g.strokeStyle = `rgba(255,255,255,${0.5 + Math.sin(t * 5) * 0.4})`; g.lineWidth = 3; rr(g, m.x - 4, m.y - 4, m.w + 8, m.h + 8, 36).stroke();
          if (st.phase === "result") text(g, ctx.tv ? "Press A to continue" : "Tap or press Enter", m.x + m.w / 2, m.y + m.h + 26, { size: 14, color: "rgba(232,244,255,.5)", weight: 600 });
        }
        if (st.phase === "result" && !pvp) text(g, isSolved(st.round) ? (ctx.daily ? "Solved!" : `Streak: ${st.streak}`) : "", L.cx, wide ? 440 : L.kbY + 110, { size: 22, color: "#e8f4ff", weight: 800 });
        if (st.phase === "result" && pvp) text(g, `Player 1  ${st.points[0]}  –  ${st.points[1]}  Player 2   ·   first to ${WIN_POINTS}`, L.cx, wide ? 440 : L.kbY + 110, { size: 18, color: "#e8f4ff", weight: 700 });
      },
    };
  },
};

function flakeIcon(g, x, y, r, color) {
  g.save(); g.translate(x, y); g.strokeStyle = color; g.lineWidth = 2.2; g.lineCap = "round";
  for (let i = 0; i < 3; i++) {
    g.rotate(Math.PI / 3);
    g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.stroke();
    g.beginPath(); g.moveTo(r * 0.55, 0); g.lineTo(r * 0.8, -r * 0.25); g.moveTo(r * 0.55, 0); g.lineTo(r * 0.8, r * 0.25); g.stroke();
    g.beginPath(); g.moveTo(-r * 0.55, 0); g.lineTo(-r * 0.8, -r * 0.25); g.moveTo(-r * 0.55, 0); g.lineTo(-r * 0.8, r * 0.25); g.stroke();
  }
  g.restore();
}
function mix(a, b, k) {
  k = Math.max(0, Math.min(1, k));
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
