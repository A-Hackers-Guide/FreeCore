// Know-It-Owl — a friendly trivia quiz. Solo: 10 timed questions (faster = more points).
// Pass and play: spin the category wheel, answer right to win that category's feather;
// first to collect all eight feathers wins (or the most feathers after 12 rounds).
import { QUESTIONS, CATEGORIES, SOLO_COUNT, TIME_LIMIT, MAX_ROUNDS, pickRound, pickFromCat, shuffleOrder, correctSlot, scoreAnswer, soloRating, newFeatherGame, applyAnswer, spinTarget, standings } from "../logic/owl.js";
import { rr, text, circle, particles, clamp, lerp, ease, TAU, alpha } from "../lib/draw.js";

const SHORT = ["Nature", "Science", "Geography", "History", "Food", "Sport", "Language", "Space"];
const INK = "#1a1430", CREAM = "#fff6e6", SKY1 = "#2a1b5e", SKY2 = "#0d0a24", BTN = "#2f2566", GOLD = "#ffd43b";
const SPIN_TIME = 2.8, SPIN_HOLD = 0.9;
const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
const onColor = (hex) => (lum(hex) > 0.6 ? INK : "#ffffff");

export default {
  size: (aspect) => (aspect > 1.15 ? [Math.round(640 * clamp(aspect, 1.45, 2)), 640] : [600, Math.round(clamp(600 / aspect, 900, 1300))]),
  realtime: true,
  touch: "none",
  create(ctx, saved) {
    const pass = ctx.players > 1;
    const S = ctx.pal.series, names = ctx.names.slice(0, ctx.players);
    const W = ctx.W, H = ctx.H, wide = W > H;
    let st = saved || (pass
      ? { phase: "pass", fg: newFeatherGame(ctx.players), used: [], cat: null, qi: -1, order: [0, 1, 2, 3], timeLeft: TIME_LIMIT, chosen: -1, gained: 0, res: null, wheel: 0, asked: 0 }
      : { phase: "q", list: pickRound(ctx.rng), idx: 0, score: 0, right: 0, qi: -1, order: [0, 1, 2, 3], timeLeft: TIME_LIMIT, chosen: -1, gained: 0 });
    if (st.phase === "spinning") st.phase = "spin";

    // view state
    let mood = "idle", moodT = 0, blink = 0, nextBlink = 2, revealT = 0, shake = 0, ended = false;
    let spin = null; // { from, to, t }
    const fx = particles(ctx.lowFx ? 60 : 240);
    const floats = [];
    const stars = Array.from({ length: ctx.lowFx ? 24 : 70 }, () => ({ x: Math.random() * W, y: Math.random() * H * 0.9, r: 0.6 + Math.random() * 1.8, p: Math.random() * TAU }));
    const big = ctx.bigUI ? 1.06 : 1;

    /* ------------------------------------------------------------ layout */
    const L = {};
    if (wide) {
      L.lw = 360; L.rx = L.lw + 16; L.rw = W - L.lw - 46;
      L.owl = { x: L.lw / 2, y: 196, r: 118 };
      L.head = 44; L.q = { x: L.rx, y: 78, w: L.rw, h: 172 };
      const aw = (L.rw - 16) / 2, ah = 116;
      L.ans = [0, 1, 2, 3].map((i) => ({ id: "a" + i, x: L.rx + (i % 2) * (aw + 16), y: 270 + Math.floor(i / 2) * (ah + 16), w: aw, h: ah }));
      L.next = { id: "next", x: L.rx + L.rw / 2 - 170, y: 548, w: 340, h: 70 };
      L.wheel = { x: L.rx + L.rw / 2, y: 312, r: 214 };
      L.spinBtn = { id: "spin", x: L.wheel.x - 150, y: 550, w: 300, h: 70 };
      L.stand = { x: 22, y: 352, w: L.lw - 36, row: Math.min(46, 270 / Math.max(1, ctx.players)) };
    } else {
      const ansH = 92, gap = 14, block = 4 * ansH + 3 * gap;
      const ansTop = H - 116 - block, qh = clamp(140 + (H - 900) * 0.25, 140, 200);
      L.head = 40; L.q = { x: 24, y: ansTop - 18 - qh, w: W - 48, h: qh };
      const top = 76, r = Math.min(132, (L.q.y - top) / 2 - 4);
      L.owl = { x: W / 2, y: top + (L.q.y - top) / 2, r };
      L.ans = [0, 1, 2, 3].map((i) => ({ id: "a" + i, x: 24, y: ansTop + i * (ansH + gap), w: W - 48, h: ansH }));
      L.next = { id: "next", x: W / 2 - 170, y: H - 96, w: 340, h: 72 };
      const row = 52, standTop = H - 116 - ctx.players * row;
      L.stand = { x: 24, y: standTop, w: W - 48, row };
      const wr = Math.min(250, (standTop - 20 - 70) / 2 - 6);
      L.wheel = { x: W / 2, y: 74 + wr + 6, r: wr };
      L.spinBtn = { id: "spin", x: W / 2 - 160, y: H - 96, w: 320, h: 72 };
    }
    const readyBtn = { id: "ready", x: W / 2 - 170, y: wide ? H - 150 : H - 200, w: 340, h: 80 };

    const targets = () => {
      if (st.phase === "q") return L.ans;
      if (st.phase === "reveal") return [L.next];
      if (st.phase === "spin") return [L.spinBtn];
      if (st.phase === "pass") return [readyBtn];
      return [];
    };
    const focus = { id: "a0", visible: !!ctx.tv };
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
        if (cost < bc) { bc = cost; best = b; }
      }
      return best ? best.id : null;
    }
    const fixFocus = () => { const list = targets(); if (list.length && !list.some((b) => b.id === focus.id)) focus.id = list[0].id; };

    /* -------------------------------------------------------------- flow */
    function loadQuestion(qi) {
      st.qi = qi; st.order = shuffleOrder(ctx.rng); st.timeLeft = TIME_LIMIT; st.chosen = -1; st.gained = 0; st.phase = "q";
      focus.id = "a0"; revealT = 0;
    }
    const q = () => QUESTIONS[st.qi];
    const qCat = () => CATEGORIES.indexOf(q().cat);
    function hud() {
      if (pass) ctx.hud({ Round: `${Math.min(st.fg.round, MAX_ROUNDS)}/${MAX_ROUNDS}`, Turn: names[st.fg.turn] });
      else ctx.hud({ Q: `${Math.min(st.idx + 1, SOLO_COUNT)}/${SOLO_COUNT}`, Score: st.score, ...(ctx.beat != null ? { Beat: ctx.beat } : {}) });
    }
    function setMood(m, t = 1.6) { mood = m; moodT = t; }

    function answer(slot) {
      if (st.phase !== "q") return;
      const right = slot >= 0 && slot === correctSlot(st.qi, st.order);
      st.chosen = slot;
      st.gained = scoreAnswer(right, st.timeLeft);
      st.phase = "reveal"; revealT = 0;
      const b = L.ans[correctSlot(st.qi, st.order)];
      if (right) {
        ctx.sfx("coin"); ctx.sfx("power", { pitch: 1.3 }); ctx.haptic("success"); setMood("happy", 2.2);
        fx.burst(b.x + b.w / 2, b.y + b.h / 2, { n: ctx.lowFx ? 10 : 26, color: [GOLD, "#fff", ctx.pal.good, S[qCat()]], speed: 260, life: 0.9, size: 6, gravity: 220 });
        floats.push({ s: "+" + st.gained, x: b.x + b.w / 2, y: b.y, t: 1.3 });
        if (TIME_LIMIT - st.timeLeft < 2) ctx.badge("quick");
      } else {
        ctx.sfx(slot === -2 ? "lose" : "error"); ctx.haptic("error"); setMood("sad", 2.2); shake = 0.35;
      }
      if (pass) {
        const cat = q().cat;
        st.res = applyAnswer(st.fg, cat, right, st.gained);
        if (right) ctx.toast(`${names[(st.res.passed ? (st.fg.turn - 1 + ctx.players) % ctx.players : st.fg.turn)]} wins the ${cat} feather!`);
      } else {
        st.score += st.gained; if (right) st.right++;
      }
      focus.id = "next"; hud(); ctx.save();
    }
    function next() {
      if (st.phase !== "reveal") return;
      ctx.sfx("select");
      if (!pass) {
        st.idx++;
        if (st.idx >= SOLO_COUNT) return finishSolo();
        loadQuestion(st.list[st.idx]);
      } else {
        const r = st.res;
        if (r && r.over) return finishPass();
        st.phase = r && r.again ? "spin" : "pass";
        setMood("idle", 0);
      }
      fixFocus(); hud(); ctx.save();
    }
    function startSpin() {
      if (st.phase !== "spin") return;
      const target = CATEGORIES.indexOf(spinTarget(ctx.rng, st.fg));
      const seg = TAU / 8, jitter = (ctx.rng() - 0.5) * 0.7;
      const want = -Math.PI / 2 - (target + 0.5 + jitter) * seg;
      const from = st.wheel;
      const delta = (((want - from) % TAU) + TAU) % TAU;
      spin = { from, to: from + TAU * 4 + delta, t: 0, target, lastSeg: -1 };
      st.phase = "spinning"; ctx.sfx("whoosh"); setMood("think", 4);
    }
    function ready() { if (st.phase !== "pass") return; st.phase = "spin"; ctx.sfx("select"); fixFocus(); hud(); ctx.save(); }
    function finishSolo() {
      if (ended) return; ended = true;
      if (st.right === SOLO_COUNT) ctx.badge("perfect");
      ctx.end({ score: st.score, title: soloRating(st.right), detail: `${st.right} of ${SOLO_COUNT} correct · ${st.score} points` });
    }
    function finishPass() {
      if (ended) return; ended = true;
      const w = st.fg.winner;
      ctx.badge("feathers");
      const sd = "Feathers: " + standings(st.fg).map((s) => `${names[s.i]} ${s.f}`).join(" · ");
      ctx.end({ won: true, title: `${names[w]} wins!`, detail: (st.fg.players[w].feathers.length >= 8 ? "All eight feathers collected! " : `Most feathers after ${MAX_ROUNDS} rounds. `) + sd });
    }
    function activate(id) {
      if (id === "next") return next();
      if (id === "spin") return startSpin();
      if (id === "ready") return ready();
      if (id[0] === "a") return answer(+id[1]);
    }
    if (!pass && st.qi < 0) loadQuestion(st.list[0]);
    hud();
    if (!saved && !pass) setMood("happy", 1.2);

    /* --------------------------------------------------------------- art */
    function wrap(g, s, maxW, size, weight = 700) {
      g.font = `${weight} ${size}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
      const words = s.split(" "), lines = [];
      let cur = "";
      for (const w of words) { const t = cur ? cur + " " + w : w; if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
      if (cur) lines.push(cur);
      return lines;
    }
    function fit(g, s, maxW, maxH, size, min, weight = 700) {
      for (let sz = size; sz >= min; sz -= 1) {
        const lines = wrap(g, s, maxW, sz, weight);
        if (lines.length * sz * 1.22 <= maxH && lines.every((l) => g.measureText(l).width <= maxW)) return { lines, sz };
      }
      return { lines: wrap(g, s, maxW, min, weight), sz: min };
    }
    function drawLines(g, f, x, y, color, weight = 700, align = "center") {
      const lh = f.sz * 1.22, y0 = y - ((f.lines.length - 1) * lh) / 2;
      f.lines.forEach((l, i) => text(g, l, x, y0 + i * lh, { size: f.sz, color, weight, align }));
    }

    function icon(g, ci, x, y, s, col) {
      g.save(); g.translate(x, y); g.fillStyle = col; g.strokeStyle = col; g.lineWidth = Math.max(1.5, s * 0.16); g.lineCap = "round"; g.lineJoin = "round";
      if (ci === 0) { // leaf
        g.rotate(-0.6); g.beginPath(); g.ellipse(0, 0, s * 0.5, s * 0.95, 0, 0, TAU); g.fill();
        g.strokeStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.moveTo(0, -s * 0.8); g.lineTo(0, s * 1.15); g.stroke();
      } else if (ci === 1) { // flask
        g.beginPath(); g.moveTo(-s * 0.25, -s * 0.9); g.lineTo(s * 0.25, -s * 0.9); g.lineTo(s * 0.25, -s * 0.25); g.lineTo(s * 0.85, s * 0.85); g.lineTo(-s * 0.85, s * 0.85); g.lineTo(-s * 0.25, -s * 0.25); g.closePath(); g.fill();
        g.fillStyle = "rgba(255,255,255,.55)"; circle(g, -s * 0.2, s * 0.45, s * 0.14, "rgba(255,255,255,.6)"); circle(g, s * 0.25, s * 0.25, s * 0.1, "rgba(255,255,255,.6)");
      } else if (ci === 2) { // globe
        g.beginPath(); g.arc(0, 0, s * 0.9, 0, TAU); g.stroke();
        g.beginPath(); g.ellipse(0, 0, s * 0.38, s * 0.9, 0, 0, TAU); g.stroke();
        g.beginPath(); g.moveTo(-s * 0.9, 0); g.lineTo(s * 0.9, 0); g.stroke();
      } else if (ci === 3) { // temple column
        g.beginPath(); g.moveTo(-s, -s * 0.45); g.lineTo(0, -s * 0.95); g.lineTo(s, -s * 0.45); g.closePath(); g.fill();
        for (const px of [-0.65, 0, 0.65]) g.fillRect(px * s - s * 0.13, -s * 0.35, s * 0.26, s * 1.0);
        g.fillRect(-s, s * 0.7, s * 2, s * 0.22);
      } else if (ci === 4) { // apple
        g.beginPath(); g.arc(-s * 0.3, s * 0.15, s * 0.62, 0, TAU); g.arc(s * 0.3, s * 0.15, s * 0.62, 0, TAU); g.fill();
        g.beginPath(); g.moveTo(0, -s * 0.4); g.quadraticCurveTo(s * 0.05, -s * 0.8, s * 0.2, -s * 0.95); g.stroke();
        g.beginPath(); g.ellipse(s * 0.42, -s * 0.72, s * 0.3, s * 0.14, -0.5, 0, TAU); g.fill();
      } else if (ci === 5) { // ball
        g.beginPath(); g.arc(0, 0, s * 0.9, 0, TAU); g.fill();
        g.strokeStyle = "rgba(0,0,0,.4)"; g.beginPath(); g.arc(-s * 1.2, 0, s * 0.95, -0.75, 0.75); g.stroke(); g.beginPath(); g.arc(s * 1.2, 0, s * 0.95, Math.PI - 0.75, Math.PI + 0.75); g.stroke();
      } else if (ci === 6) { // speech bubble
        rr(g, -s, -s * 0.8, s * 2, s * 1.3, s * 0.4).fill();
        g.beginPath(); g.moveTo(-s * 0.4, s * 0.45); g.lineTo(-s * 0.7, s * 0.95); g.lineTo(0, s * 0.45); g.fill();
        g.fillStyle = "rgba(0,0,0,.4)"; for (const k of [-0.45, 0, 0.45]) { g.beginPath(); g.arc(k * s, -s * 0.15, s * 0.13, 0, TAU); g.fill(); }
      } else { // star
        g.beginPath();
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? s * 0.42 : s; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        g.closePath(); g.fill();
      }
      g.restore();
    }

    function drawOwl(g, x, y, r, t) {
      const happy = mood === "happy" && moodT > 0, sad = mood === "sad" && moodT > 0, think = mood === "think" && moodT > 0;
      const bob = happy ? -Math.abs(Math.sin(t * 9)) * r * 0.12 : Math.sin(t * 1.6) * r * 0.025;
      g.save(); g.translate(x, y + bob + (sad ? r * 0.06 : 0));
      const s = r / 100;
      g.scale(s, s);
      // wings (behind)
      const flap = happy ? Math.sin(t * 18) * 0.35 - 0.9 : sad ? 0.35 : -0.05;
      for (const side of [-1, 1]) {
        g.save(); g.translate(side * 52, 10); g.rotate(side * flap);
        g.fillStyle = "#7a5230"; g.beginPath(); g.ellipse(side * 10, 30, 22, 46, side * 0.15, 0, TAU); g.fill();
        g.restore();
      }
      // body
      const bg = g.createLinearGradient(0, -80, 0, 90);
      bg.addColorStop(0, "#b78756"); bg.addColorStop(1, "#7d5432");
      g.fillStyle = bg; g.beginPath(); g.ellipse(0, 6, 64, 84, 0, 0, TAU); g.fill();
      // ear tufts
      g.beginPath(); g.moveTo(-50, -52); g.lineTo(-58, sad ? -78 : -96); g.lineTo(-24, -70); g.fill();
      g.beginPath(); g.moveTo(50, -52); g.lineTo(58, sad ? -78 : -96); g.lineTo(24, -70); g.fill();
      // belly with scallops
      g.fillStyle = "#f1dcb6"; g.beginPath(); g.ellipse(0, 34, 40, 48, 0, 0, TAU); g.fill();
      g.strokeStyle = "rgba(125,84,50,.45)"; g.lineWidth = 2.4;
      for (let row = 0; row < 3; row++) for (let k = -1; k <= 1; k++) { const bx = k * 18 + (row % 2) * 9 - 4, by = 14 + row * 18; if (Math.abs(bx) < 32) { g.beginPath(); g.arc(bx, by, 7, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); } }
      // face discs
      g.fillStyle = "#f6e7cb";
      g.beginPath(); g.arc(-25, -28, 28, 0, TAU); g.arc(25, -28, 28, 0, TAU); g.fill();
      // eyes
      const look = think ? { x: Math.sin(t * 2) * 4, y: -6 } : { x: Math.sin(t * 0.7) * 3, y: 1 };
      for (const side of [-1, 1]) {
        const ex = side * 25, ey = -28;
        if (happy) { g.strokeStyle = INK; g.lineWidth = 6; g.lineCap = "round"; g.beginPath(); g.arc(ex, ey + 6, 12, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); continue; }
        circle(g, ex, ey, 19, "#fff");
        circle(g, ex + look.x, ey + look.y, 10, "#1c1530");
        circle(g, ex + look.x + 3.5, ey + look.y - 3.5, 3.2, "#fff");
        const lid = blink > 0 ? 1 : sad ? 0.5 : 0;
        if (lid > 0) { g.fillStyle = "#c79a68"; g.beginPath(); g.rect(ex - 20, ey - 20, 40, 40 * lid); g.fill(); g.strokeStyle = "#7d5432"; g.lineWidth = 2.5; g.beginPath(); g.moveTo(ex - 18, ey - 20 + 40 * lid); g.lineTo(ex + 18, ey - 20 + 40 * lid); g.stroke(); }
      }
      // beak
      g.fillStyle = "#f59f00"; g.beginPath(); g.moveTo(-9, -12); g.lineTo(9, -12); g.lineTo(0, sad ? 2 : 6); g.closePath(); g.fill();
      // feet
      g.fillStyle = "#f59f00";
      for (const side of [-1, 1]) for (let k = -1; k <= 1; k++) { g.beginPath(); g.ellipse(side * 22 + k * 7, 88, 4, 7, 0, 0, TAU); g.fill(); }
      // mortarboard
      g.save(); g.translate(0, -76); g.rotate(happy ? Math.sin(t * 9) * 0.12 : -0.08);
      g.fillStyle = "#231b48"; g.beginPath(); g.moveTo(-44, -8); g.lineTo(0, -24); g.lineTo(44, -8); g.lineTo(0, 8); g.closePath(); g.fill();
      rr(g, -20, -6, 40, 16, 4).fill();
      g.strokeStyle = GOLD; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -8); g.quadraticCurveTo(30, -6, 34, 14); g.stroke();
      circle(g, 34, 17, 4.5, GOLD);
      g.restore();
      g.restore();
    }

    function drawTimer(g, cx, cy, r, t) {
      const k = clamp(st.timeLeft / TIME_LIMIT, 0, 1);
      const col = st.timeLeft < 4 ? ctx.pal.bad : st.timeLeft < 8 ? ctx.pal.warn : ctx.pal.good;
      g.lineCap = "round";
      g.strokeStyle = "rgba(255,255,255,.1)"; g.lineWidth = 12; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke();
      g.strokeStyle = col; g.lineWidth = 12 + (st.timeLeft < 4 ? Math.sin(t * 14) * 2 : 0);
      g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * k); g.stroke();
      // seconds badge
      const bx = cx + r * 0.72, by = cy + r * 0.72;
      circle(g, bx, by, 26, "#120c2c"); g.strokeStyle = col; g.lineWidth = 4; g.beginPath(); g.arc(bx, by, 26, 0, TAU); g.stroke();
      text(g, String(Math.ceil(st.timeLeft)), bx, by + 1, { size: 24, color: "#fff", weight: 800 });
    }

    function catPill(g, ci, x, y, align = "left") {
      g.font = "800 20px system-ui, sans-serif";
      const label = CATEGORIES[ci], w = g.measureText(label).width + 62, x0 = align === "left" ? x : x - w / 2;
      g.fillStyle = S[ci]; rr(g, x0, y - 20, w, 40, 20).fill();
      icon(g, ci, x0 + 24, y, 11, onColor(S[ci]));
      text(g, label, x0 + 42, y + 1, { size: 20, color: onColor(S[ci]), weight: 800, align: "left" });
    }

    function feathers(g, p, x, y, size, gap) {
      const have = st.fg.players[p].feathers;
      for (let i = 0; i < 8; i++) {
        const cx = x + i * (size + gap) + size / 2, own = have.includes(CATEGORIES[i]);
        if (own) { circle(g, cx, y, size / 2, S[i]); icon(g, i, cx, y, size * 0.3, onColor(S[i])); }
        else { g.strokeStyle = alpha(S[i], 0.55); g.lineWidth = 2; g.setLineDash([3, 3]); g.beginPath(); g.arc(cx, y, size / 2 - 1, 0, TAU); g.stroke(); g.setLineDash([]); }
      }
    }
    function drawStandings(g, t) {
      const { x, y, w, row } = L.stand;
      for (let p = 0; p < ctx.players; p++) {
        const ry = y + p * row, me = p === st.fg.turn;
        g.fillStyle = me ? "rgba(255,212,59,.16)" : "rgba(255,255,255,.05)"; rr(g, x, ry + 2, w, row - 6, 12).fill();
        if (me) { g.strokeStyle = alpha(GOLD, 0.6 + Math.sin(t * 4) * 0.3); g.lineWidth = 2; rr(g, x, ry + 2, w, row - 6, 12).stroke(); }
        const fs = Math.min(row - 18, 30, (w - 130) / 8 - 4), fw = 8 * fs + 7 * 4;
        const nameW = w - fw - 30;
        g.font = "700 18px system-ui, sans-serif";
        let nm = names[p]; while (g.measureText(nm).width > nameW - 10 && nm.length > 3) nm = nm.slice(0, -2) + "…";
        text(g, nm, x + 14, ry + row / 2 - 1, { size: Math.min(20, row * 0.42), color: me ? GOLD : "#fff", weight: 800, align: "left" });
        feathers(g, p, x + w - fw - 12, ry + row / 2 - 1, fs, 4);
      }
    }

    function drawWheel(g, t) {
      const { x, y, r } = L.wheel, seg = TAU / 8, a = st.wheel;
      const have = st.fg.players[st.fg.turn].feathers;
      g.save();
      g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.arc(x + 6, y + 10, r + 10, 0, TAU); g.fill();
      circle(g, x, y, r + 10, "#3b2f7a");
      for (let i = 0; i < 8; i++) {
        const a0 = a + i * seg, a1 = a0 + seg, mid = a0 + seg / 2;
        g.fillStyle = S[i]; g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, a0, a1); g.closePath(); g.fill();
        if (have.includes(CATEGORIES[i])) { g.fillStyle = "rgba(10,6,30,.55)"; g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, a0, a1); g.closePath(); g.fill(); }
        g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a0) * r, y + Math.sin(a0) * r); g.stroke();
        const fg = have.includes(CATEGORIES[i]) ? "rgba(255,255,255,.6)" : onColor(S[i]);
        icon(g, i, x + Math.cos(mid) * r * 0.78, y + Math.sin(mid) * r * 0.78, r * 0.075, fg);
        g.save(); g.translate(x + Math.cos(mid) * r * 0.45, y + Math.sin(mid) * r * 0.45); g.rotate(mid + (Math.cos(mid) < 0 ? Math.PI : 0));
        g.font = `800 100px system-ui, sans-serif`;
        const lsz = Math.max(11, Math.min(r * 0.085, (r * 0.42 * 100) / g.measureText(SHORT[i]).width));
        text(g, SHORT[i], 0, 0, { size: lsz, color: fg, weight: 800 });
        g.restore();
        if (have.includes(CATEGORIES[i])) { // owned: tick mark
          const tx = x + Math.cos(mid) * r * 0.93, ty = y + Math.sin(mid) * r * 0.93;
          g.strokeStyle = "#fff"; g.lineWidth = 3; g.beginPath(); g.moveTo(tx - 6, ty); g.lineTo(tx - 1, ty + 5); g.lineTo(tx + 7, ty - 5); g.stroke();
        }
      }
      // rim lights
      for (let i = 0; i < 16; i++) { const la = a + (i * TAU) / 16; circle(g, x + Math.cos(la) * (r + 5), y + Math.sin(la) * (r + 5), 3.2, (i + Math.floor(t * 6)) % 2 ? GOLD : "#fff"); }
      // hub
      circle(g, x, y, r * 0.17, "#231b48"); g.strokeStyle = GOLD; g.lineWidth = 4; g.beginPath(); g.arc(x, y, r * 0.17, 0, TAU); g.stroke();
      text(g, "?", x, y + 2, { size: r * 0.2, color: GOLD, weight: 900 });
      // pointer
      g.fillStyle = GOLD; g.strokeStyle = "#5a3d00"; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x - 20, y - r - 22); g.lineTo(x + 20, y - r - 22); g.lineTo(x, y - r + 14); g.closePath(); g.fill(); g.stroke();
      g.restore();
      if (spin && spin.t >= SPIN_TIME) {
        const ci = spin.target;
        const k = ease.back(clamp((spin.t - SPIN_TIME) / 0.35, 0, 1));
        g.save(); g.translate(x, y); g.scale(k, k);
        g.font = "900 34px system-ui, sans-serif";
        const w = g.measureText(CATEGORIES[ci]).width + 90;
        g.fillStyle = S[ci]; rr(g, -w / 2, -36, w, 72, 36).fill(); g.strokeStyle = "#fff"; g.lineWidth = 4; rr(g, -w / 2, -36, w, 72, 36).stroke();
        icon(g, ci, -w / 2 + 38, 0, 16, onColor(S[ci]));
        text(g, CATEGORIES[ci], 22, 2, { size: 34, color: onColor(S[ci]), weight: 900 });
        g.restore();
      }
    }

    function button(g, b, label, t, { main = true, size = 26 } = {}) {
      const f = focus.visible && focus.id === b.id;
      g.fillStyle = main ? GOLD : BTN; rr(g, b.x, b.y, b.w, b.h, b.h / 2).fill();
      g.fillStyle = "rgba(255,255,255,.25)"; rr(g, b.x + 10, b.y + 6, b.w - 20, b.h * 0.3, b.h * 0.15).fill();
      text(g, label, b.x + b.w / 2, b.y + b.h / 2 + 1, { size, color: main ? INK : "#fff", weight: 900 });
      g.strokeStyle = `rgba(255,255,255,${f ? 1 : 0.35 + Math.sin(t * 4) * 0.25})`; g.lineWidth = f ? 4 : 2.5; rr(g, b.x - 5, b.y - 5, b.w + 10, b.h + 10, b.h / 2 + 5).stroke();
    }

    function drawQuestion(g, t) {
      const ci = qCat(), qq = q();
      // header
      const hy = L.head;
      catPill(g, ci, wide ? L.rx : 24, hy);
      const right = wide ? L.rx + L.rw : W - 24;
      if (pass) text(g, names[st.fg.turn], right, hy, { size: 22, color: GOLD, weight: 800, align: "right" });
      else text(g, `${st.idx + 1} / ${SOLO_COUNT}  ·  ${st.score} pts`, right, hy, { size: 22, color: "#fff", weight: 800, align: "right" });
      // question card
      const Q = L.q, dx = shake > 0 ? Math.sin(shake * 60) * 8 * shake : 0;
      g.fillStyle = CREAM; rr(g, Q.x + dx, Q.y, Q.w, Q.h, 22).fill();
      g.fillStyle = S[ci]; rr(g, Q.x + dx, Q.y, 12, Q.h, 6).fill();
      const f = fit(g, qq.q, Q.w - 60, Q.h - 28, Math.round((wide ? 32 : 32) * big), 18, 800);
      drawLines(g, f, Q.x + Q.w / 2 + 6 + dx, Q.y + Q.h / 2, INK, 800);
      // answers
      const reveal = st.phase === "reveal", cs = correctSlot(st.qi, st.order);
      L.ans.forEach((b, k) => {
        const isRight = k === cs, chosen = k === st.chosen;
        let fill = BTN, col = "#fff", mark = 0, a = 1, sc = 1;
        if (reveal) {
          if (isRight) { fill = ctx.pal.good; col = onColor(ctx.pal.good); mark = 1; sc = 1 + Math.sin(clamp(revealT / 0.35, 0, 1) * Math.PI) * 0.06; }
          else if (chosen) { fill = ctx.pal.bad; col = onColor(ctx.pal.bad); mark = -1; }
          else a = 0.4;
        }
        g.save(); g.globalAlpha = a; g.translate(b.x + b.w / 2, b.y + b.h / 2); g.scale(sc, sc);
        g.fillStyle = "rgba(0,0,0,.3)"; rr(g, -b.w / 2 + 3, -b.h / 2 + 5, b.w, b.h, 18).fill();
        g.fillStyle = fill; rr(g, -b.w / 2, -b.h / 2, b.w, b.h, 18).fill();
        g.fillStyle = "rgba(255,255,255,.05)"; rr(g, -b.w / 2 + 6, -b.h / 2 + 5, b.w - 12, b.h * 0.3, 14).fill();
        const bx = -b.w / 2 + 38;
        circle(g, bx, 0, 22, reveal && (isRight || chosen) ? "rgba(0,0,0,.2)" : S[ci]);
        if (mark === 1) { g.strokeStyle = "#fff"; g.lineWidth = 5; g.lineCap = "round"; g.beginPath(); g.moveTo(bx - 10, 0); g.lineTo(bx - 3, 8); g.lineTo(bx + 11, -9); g.stroke(); }
        else if (mark === -1) { g.strokeStyle = "#fff"; g.lineWidth = 5; g.lineCap = "round"; g.beginPath(); g.moveTo(bx - 9, -9); g.lineTo(bx + 9, 9); g.moveTo(bx + 9, -9); g.lineTo(bx - 9, 9); g.stroke(); }
        else text(g, String(k + 1), bx, 1, { size: 22, color: onColor(S[ci]), weight: 900 });
        const af = fit(g, qq.a[st.order[k]], b.w - 92, b.h - 14, Math.round(26 * big), 15, 700);
        drawLines(g, af, -b.w / 2 + 72, 0, col, 700, "left");
        g.restore();
        if (!reveal && focus.visible && focus.id === b.id) { g.strokeStyle = "#fff"; g.lineWidth = 3 + Math.sin(t * 6); rr(g, b.x - 5, b.y - 5, b.w + 10, b.h + 10, 22).stroke(); }
      });
      if (reveal) {
        const r = st.res, right = st.chosen === cs;
        let label = "Next question";
        if (!pass && st.idx + 1 >= SOLO_COUNT) label = "See my score";
        if (pass) label = r.over ? "See results" : r.again ? "Spin again!" : `Pass to ${names[st.fg.turn]}`;
        if (label.length > 18) label = label.slice(0, 17) + "…";
        button(g, L.next, label, t);
        const msg = st.chosen === -2 ? "Time's up!" : right ? (st.gained >= 185 ? "Lightning fast!" : "Correct!") : "Not quite!";
        bubble(g, msg, right);
      }
    }
    function bubble(g, msg, good) {
      const o = L.owl, k = ease.back(clamp(revealT / 0.3, 0, 1));
      g.font = "900 24px system-ui, sans-serif";
      const w = g.measureText(msg).width + 36;
      const bx = clamp(o.x + (wide ? 0 : o.r * 1.2), w / 2 + 10, W - w / 2 - 10);
      g.save(); g.translate(bx, o.y - o.r * (wide ? 1.0 : 0.55)); g.scale(k, k);
      g.fillStyle = good ? ctx.pal.good : ctx.pal.bad; rr(g, -w / 2, -24, w, 48, 24).fill();
      text(g, msg, 0, 1, { size: 24, color: onColor(good ? ctx.pal.good : ctx.pal.bad), weight: 900 });
      g.restore();
    }

    function drawPassCard(g, t) {
      g.fillStyle = "rgba(8,5,24,.92)"; g.fillRect(0, 0, W, H);
      const p = st.fg.turn, cy = wide ? 150 : H * 0.28;
      drawOwl(g, W / 2, cy, wide ? 90 : 120, t);
      text(g, "Pass to", W / 2, cy + (wide ? 140 : 190), { size: 28, color: "rgba(255,255,255,.75)", weight: 700 });
      g.font = "900 54px system-ui, sans-serif";
      let nm = names[p]; while (g.measureText(nm).width > W - 60 && nm.length > 3) nm = nm.slice(0, -2) + "…";
      text(g, nm, W / 2, cy + (wide ? 196 : 250), { size: 54, color: GOLD, weight: 900 });
      text(g, `Round ${st.fg.round} of ${MAX_ROUNDS}  ·  ${st.fg.players[p].feathers.length} of 8 feathers`, W / 2, cy + (wide ? 246 : 306), { size: 20, color: "#fff", weight: 700 });
      const fs = 40, fw = 8 * fs + 7 * 8;
      feathers(g, p, W / 2 - fw / 2, cy + (wide ? 296 : 366), fs, 8);
      button(g, readyBtn, "I'm ready!", t, { size: 30 });
      text(g, ctx.tv ? "Press A when ready" : "Tap or press Enter when ready", W / 2, readyBtn.y + readyBtn.h + 30, { size: 18, color: "rgba(255,255,255,.6)", weight: 600 });
    }

    /* ---------------------------------------------------------- instance */
    return {
      get animating() { return true; },
      get debug() { return { st, L, correct: st.qi >= 0 ? correctSlot(st.qi, st.order) : -1, targets: targets() }; },
      update(dt) {
        if (moodT > 0) moodT -= dt;
        blink -= dt; nextBlink -= dt; if (nextBlink <= 0) { blink = 0.13; nextBlink = 2 + Math.random() * 3; }
        if (shake > 0) shake = Math.max(0, shake - dt);
                revealT += dt;
        if (st.phase === "q") {
          const before = Math.ceil(st.timeLeft);
          st.timeLeft -= dt;
          const after = Math.ceil(st.timeLeft);
          if (after < before && after <= 3 && after > 0) ctx.sfx("tick", { pitch: 1.4 });
          if (st.timeLeft <= 0) { st.timeLeft = 0; answer(-2); }
        }
        if (st.phase === "spinning" && spin) {
          spin.t += dt;
          const kk = 1 - Math.pow(1 - clamp(spin.t / SPIN_TIME, 0, 1), 3);
          st.wheel = lerp(spin.from, spin.to, kk);
          const segNow = Math.floor((((-Math.PI / 2 - st.wheel) % TAU) + TAU) % TAU / (TAU / 8));
          if (segNow !== spin.lastSeg && spin.t < SPIN_TIME) { spin.lastSeg = segNow; ctx.sfx("tick", { pitch: 0.8 + kk * 0.6 }); }
          if (spin.t >= SPIN_TIME && !spin.landed) { spin.landed = true; st.wheel = spin.to % TAU; ctx.sfx("match"); }
          if (spin.t >= SPIN_TIME + SPIN_HOLD) {
            st.cat = CATEGORIES[spin.target]; spin = null;
            loadQuestion(pickFromCat(ctx.rng, st.cat, st.used));
            setMood("think", 1); hud(); ctx.save();
          }
        }
        fx.update(dt);
        for (let i = floats.length - 1; i >= 0; i--) { floats[i].t -= dt; floats[i].y -= 50 * dt; if (floats[i].t <= 0) floats.splice(i, 1); }
      },
      button(b, p, repeat) {
        if (["up", "down", "left", "right"].includes(b)) {
          if (st.phase !== "q") return;
          if (!focus.visible) { focus.visible = true; fixFocus(); return; }
          fixFocus(); const id = navTarget(focus.id, b); if (id) { focus.id = id; ctx.sfx("move"); }
        } else if (b === "a" && !repeat) {
          if (st.phase !== "q") { const tg = targets()[0]; if (tg) activate(tg.id); return; }
          if (!focus.visible) { focus.visible = true; fixFocus(); return; }
          fixFocus(); activate(focus.id);
        }
      },
      key(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return false;
        if (/^[1-4]$/.test(e.key) && st.phase === "q") { focus.visible = false; answer(+e.key - 1); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "down") return;
        if (st.phase === "pass") return ready();
        const b = targets().find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
        if (b) { focus.visible = false; focus.id = b.id; activate(b.id); }
        else if (st.phase === "spin" && Math.hypot(x - L.wheel.x, y - L.wheel.y) < L.wheel.r) startSpin();
      },
      serialize: () => ({ ...st, phase: st.phase === "spinning" ? "spin" : st.phase }),
      draw(g) {
        const t = performance.now() / 1000;
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, SKY1); bg.addColorStop(1, SKY2);
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        for (const s of stars) { g.globalAlpha = 0.35 + 0.35 * Math.sin(t * 1.5 + s.p); circle(g, s.x, s.y, s.r, "#fff"); }
        g.globalAlpha = 1;
        // moon
        const mx = wide ? 60 : W - 70, my = wide ? 60 : 120;
        circle(g, mx, my, 30, "#fff3c4"); circle(g, mx + 12, my - 8, 26, SKY1);
        if (wide) { g.fillStyle = "rgba(255,255,255,.04)"; rr(g, 12, 12, L.lw - 24, H - 24, 24).fill(); }

        const showWheel = st.phase === "spin" || st.phase === "spinning";
        if (showWheel) {
          text(g, `${names[st.fg.turn]}, spin the wheel!`, wide ? L.wheel.x : W / 2, 34, { size: 26, color: GOLD, weight: 900 });
          drawWheel(g, t);
          if (wide) { drawOwl(g, L.owl.x, L.owl.y, L.owl.r * 0.9, t); }
          if (st.phase === "spin") button(g, L.spinBtn, "Spin!", t, { size: 32 });
          drawStandings(g, t);
        } else if (st.phase === "q" || st.phase === "reveal") {
          drawOwl(g, L.owl.x, L.owl.y + L.owl.r * 0.06, L.owl.r * 0.78, t);
          if (st.phase === "q") drawTimer(g, L.owl.x, L.owl.y, L.owl.r, t);
          drawQuestion(g, t);
          if (wide && pass) drawStandings(g, t);
          if (wide && !pass) {
            text(g, `Question ${st.idx + 1} of ${SOLO_COUNT}`, L.lw / 2, 380, { size: 24, color: "#fff", weight: 800 });
            text(g, `${st.score}`, L.lw / 2, 440, { size: 54, color: GOLD, weight: 900 });
            text(g, "points", L.lw / 2, 482, { size: 18, color: "rgba(255,255,255,.65)", weight: 700 });
            for (let i = 0; i < SOLO_COUNT; i++) { const px = L.lw / 2 - (SOLO_COUNT - 1) * 13 + i * 26; circle(g, px, 540, 8, i < st.idx ? GOLD : i === st.idx ? "#fff" : "rgba(255,255,255,.2)"); }
          }
        }
        fx.draw(g);
        for (const f of floats) { g.globalAlpha = clamp(f.t, 0, 1); text(g, f.s, f.x, f.y, { size: 34, color: GOLD, weight: 900, shadow: "rgba(0,0,0,.5)" }); }
        g.globalAlpha = 1;
        if (st.phase === "pass") drawPassCard(g, t);
      },
    };
  },
};
