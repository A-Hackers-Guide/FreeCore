// Doodle Pass — draw-and-guess for one device. The artist secretly sees a word and
// sketches it in 60 seconds while everyone else shouts guesses; then the artist taps
// who got it. Everyone draws twice; most points wins.
import { DRAW_TIME, turnOrder, tierFor, pickWord, scoreTurn, resultText, QUICK_LEFT } from "../logic/doodle.js";
import { rr, text, circle, particles, clamp, TAU, alpha } from "../lib/draw.js";

const INKS = ["#1d1d1f", "#e03131", "#f76707", "#fcc419", "#2f9e44", "#1c7ed6", "#7048e8", "#8d5524"];
const SIZES = [0.007, 0.016, 0.034];
const PAPER = "#fffdf7", BG1 = "#3a1630", BG2 = "#14081a", CREAM = "#fff3e6", PINK = "#ff8cc6";
const TIER_COL = { easy: "#2bb673", medium: "#f2b705", hard: "#e5484d" };
const MAX_SAVE_PTS = 6000;

export default {
  size: (aspect) => (aspect > 1.15 ? [Math.round(640 * clamp(aspect, 1.3, 2)), 640] : [600, Math.round(clamp(600 / aspect, 900, 1300))]),
  touch: "none",
  create(ctx, saved) {
    const n = Math.max(3, ctx.players || 3);
    const names = ctx.names.slice(0, n);
    const pcol = (i) => ctx.pal.series[i % 8];
    let st = saved ? { ...saved } : {
      phase: "pass", turn: 0, order: turnOrder(n), scores: new Array(n).fill(0), used: [], word: "", tier: "easy",
      skips: 1, timeLeft: DRAW_TIME, guesser: null, gained: [], ink: 0, size: 1, eraser: false, strokes: [],
    };
    if (!saved) newWord();
    let strokes = st.strokes || [];
    let cleared = null;           // strokes removed by Clear (Undo brings them back)
    let cur = null;               // stroke being drawn
    let ended = false, lastTick = Math.ceil(st.timeLeft), msg = "", msgT = 0, pulse = 0;
    const pen = { x: 0.5, y: 0.5, down: false, visible: !!ctx.tv, hold: 0 };
    const fx = particles(ctx.lowFx ? 50 : 220);

    /* ------------------------------------------------------------- layout */
    const W = ctx.W, H = ctx.H, wide = W > H;
    const L = {};
    if (wide) {
      const SP = 252;
      L.strip = { x: 12, y: 8, w: W - 24, h: 54 };
      L.paper = { x: 14, y: 72, w: W - SP - 40, h: H - 72 - 14 };
      L.side = { x: W - SP - 14, y: 72, w: SP, h: H - 86 };
    } else {
      const BP = 236;
      L.strip = { x: 12, y: 8, w: W - 24, h: 62 };
      L.paper = { x: 14, y: 80, w: W - 28, h: H - 80 - BP - 22 };
      L.side = { x: 12, y: H - BP - 10, w: W - 24, h: BP };
    }
    const P = L.paper, S = L.side;
    // Strokes are stored 0..1 inside a drawing box with a fixed aspect ratio (st.ar), letterboxed
    // into the paper, so a drawing resumed on a rotated / resized screen keeps its shape.
    if (!(st.ar > 0.2 && st.ar < 5)) st.ar = P.w / P.h;
    const box = () => {
      let w = P.w, h = P.w / st.ar;
      if (h > P.h) { h = P.h; w = P.h * st.ar; }
      return { x: P.x + (P.w - w) / 2, y: P.y + (P.h - h) / 2, w, h };
    };
    let B = box();

    function toolButtons() {
      const out = [];
      if (wide) {
        const bs = 54, gap = 10, x0 = S.x + (S.w - (4 * bs + 3 * gap)) / 2;
        INKS.forEach((c, i) => out.push({ id: "c" + i, x: x0 + (i % 4) * (bs + gap), y: S.y + 140 + Math.floor(i / 4) * (bs + gap), w: bs, h: bs }));
        ["s0", "s1", "s2", "eraser"].forEach((id, i) => out.push({ id, x: x0 + i * (bs + gap), y: S.y + 284, w: bs, h: bs }));
        const hw = (4 * bs + 3 * gap - gap) / 2;
        out.push({ id: "undo", label: "Undo", x: x0, y: S.y + 350, w: hw, h: bs });
        out.push({ id: "clear", label: "Clear", x: x0 + hw + gap, y: S.y + 350, w: hw, h: bs });
        out.push({ id: "done", label: "Done!", x: x0, y: S.y + 420, w: 4 * bs + 3 * gap, h: 70, main: true });
      } else {
        const bs = 64, gap = (S.w - 8 * bs) / 7;
        INKS.forEach((c, i) => out.push({ id: "c" + i, x: S.x + i * (bs + gap), y: S.y + 4, w: bs, h: bs }));
        const g2 = 8;
        ["s0", "s1", "s2", "eraser", "undo", "clear"].forEach((id, i) => out.push({ id, x: S.x + i * (bs + g2), y: S.y + 80, w: bs, h: bs }));
        const dx = S.x + 6 * (bs + g2);
        out.push({ id: "done", label: "Done!", x: dx, y: S.y + 80, w: S.x + S.w - dx, h: bs, main: true });
      }
      return out;
    }
    function guessButtons() {
      const others = [...Array(n).keys()].filter((i) => i !== drawer());
      const items = [...others.map((i) => ({ id: "g" + i, label: names[i], p: i })), { id: "gnone", label: "Nobody got it" }];
      if (wide) {
        const h = 58, gap = 10, y0 = S.y + 70;
        return items.map((b, i) => ({ ...b, x: S.x, y: y0 + i * (h + gap), w: S.w, h }));
      }
      const cols = 2, gap = 8, w = (S.w - gap) / cols, h = 56, y0 = S.y + 40;
      return items.map((b, i) => ({ ...b, x: S.x + (i % cols) * (w + gap), y: y0 + Math.floor(i / cols) * (h + gap), w, h }));
    }
    const mainBtnRect = (id, label) => (wide ? { id, label, x: S.x, y: S.y + S.h - 96, w: S.w, h: 80, main: true } : { id, label, x: S.x, y: S.y + S.h - 84, w: S.w, h: 76, main: true });
    function targets() {
      switch (st.phase) {
        case "pass": return [{ id: "ready", label: `I'm ${names[drawer()]}, ready!`, x: W / 2 - 200, y: H * 0.62, w: 400, h: 84, main: true }];
        case "word": {
          const out = [{ id: "start", label: "Start drawing", x: W / 2 - 190, y: H * 0.66, w: 380, h: 84, main: true }];
          if (st.skips > 0) out.push({ id: "skip", label: "Skip word", x: W / 2 - 130, y: H * 0.66 + 104, w: 260, h: 60 });
          return out;
        }
        case "draw": return toolButtons();
        case "guess": return guessButtons();
        case "reveal": return [mainBtnRect("next", st.turn + 1 >= st.order.length ? "Final scores" : "Next artist")];
      }
      return [];
    }
    const focus = { id: st.phase === "draw" ? "paper" : null, visible: !!ctx.tv };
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
    const fixFocus = () => {
      if (st.phase === "draw" && focus.id === "paper") return;
      const list = targets();
      if (list.length && !list.some((b) => b.id === focus.id)) focus.id = list[0].id;
    };
    fixFocus();

    /* --------------------------------------------------------------- flow */
    function drawer() { return st.order[st.turn]; }
    function newWord() {
      st.tier = tierFor(st.turn, n);
      st.word = pickWord(ctx.rng, st.tier, st.used);
      st.used.push(st.word);
    }
    const say = (m, t = 2) => { msg = m; msgT = t; };
    function hud() {
      const o = { Artist: names[drawer()], Turn: `${Math.min(st.turn + 1, st.order.length)}/${st.order.length}` };
      if (st.phase === "draw") o.Time = Math.ceil(st.timeLeft) + "s";
      ctx.hud(o);
    }
    function setPhase(ph) {
      st.phase = ph; msg = ""; msgT = 0;
      focus.id = ph === "draw" ? "paper" : null;
      fixFocus(); hud(); ctx.save(); ctx.dirty();
    }
    function ready() { ctx.sfx("card"); setPhase("word"); }
    function skip() {
      if (st.skips <= 0) return;
      st.skips--; newWord(); ctx.sfx("flip"); pulse = 0.4; hud(); ctx.save();
    }
    function startDrawing() {
      strokes = []; cleared = null; cur = null; st.timeLeft = DRAW_TIME; lastTick = DRAW_TIME;
      st.ar = P.w / P.h; B = box();
      pen.x = 0.5; pen.y = 0.5; pen.down = false;
      ctx.sfx("whoosh");
      setPhase("draw");
      say(ctx.tv ? "D-pad moves the pen · A: pen down / up" : "Draw! No letters or numbers.", 2.5);
    }
    function endDrawing(timeUp) {
      endStroke();
      setPhase("guess");
      if (timeUp) { say("Time's up!", 2); ctx.sfx("lose"); } else ctx.sfx("select");
    }
    function award(p) {
      const r = scoreTurn(st.scores, drawer(), p, st.timeLeft);
      st.scores = r.scores; st.gained = r.gained; st.guesser = p;
      if (p != null) {
        ctx.sfx("coin"); ctx.haptic("success");
        if (st.timeLeft >= QUICK_LEFT) ctx.badge("quickdraw");
        if (!ctx.lowFx) for (let i = 0; i < 3; i++) fx.burst(P.x + P.w * (0.25 + i * 0.25), P.y + 60, { n: 18, color: [pcol(p), pcol(drawer()), "#ffd43b", "#fff"], speed: 220, life: 1, size: 6, gravity: 260 });
      } else { ctx.sfx("error"); }
      setPhase("reveal");
    }
    function next() {
      if (st.turn + 1 >= st.order.length) return finish();
      st.turn++; st.skips = 1; st.guesser = null; st.gained = []; st.eraser = false;
      strokes = []; cleared = null;
      newWord();
      ctx.sfx("whoosh");
      setPhase("pass");
    }
    function finish() {
      if (ended) return; ended = true;
      const r = resultText(st.scores, names);
      if (r.winner != null) ctx.badge("artist");
      ctx.end({ title: r.title, detail: r.detail });
    }
    function activate(id) {
      if (id === "ready") return ready();
      if (id === "start") return startDrawing();
      if (id === "skip") return skip();
      if (id === "next") return next();
      if (id === "done") return endDrawing(false);
      if (id === "undo") return undo();
      if (id === "clear") { if (strokes.length) { cleared = strokes; strokes = []; ctx.sfx("break"); ctx.save(); } return; }
      if (id === "eraser") { st.eraser = !st.eraser; ctx.sfx("click"); return; }
      if (/^c\d$/.test(id)) { st.ink = +id.slice(1); st.eraser = false; ctx.sfx("click", { pitch: 1 + st.ink * 0.05 }); return; }
      if (/^s\d$/.test(id)) { st.size = +id.slice(1); ctx.sfx("click", { pitch: 0.8 + st.size * 0.2 }); return; }
      if (id === "gnone") return award(null);
      if (id[0] === "g") return award(+id.slice(1));
    }
    function undo() {
      endStroke();
      if (strokes.length) strokes.pop();
      else if (cleared) { strokes = cleared; cleared = null; }
      else return;
      ctx.sfx("click", { pitch: 0.7 }); ctx.save();
    }

    /* ------------------------------------------------------------ strokes */
    const norm = (x, y) => [clamp((x - B.x) / B.w, 0, 1), clamp((y - B.y) / B.h, 0, 1)];
    const inPaper = (x, y) => x >= P.x && x <= P.x + P.w && y >= P.y && y <= P.y + P.h;
    function beginStroke(nx, ny) {
      cleared = null;
      cur = { c: st.ink, s: st.eraser ? Math.max(SIZES[st.size] * 2, 0.04) : SIZES[st.size], e: st.eraser ? 1 : 0, p: [round(nx), round(ny)] };
      strokes.push(cur);
    }
    function addPoint(nx, ny) {
      if (!cur) return;
      const p = cur.p, lx = p[p.length - 2], ly = p[p.length - 1];
      if (Math.hypot((nx - lx) * B.w, (ny - ly) * B.h) < 2) return;
      if (p.length > 4000) return;
      p.push(round(nx), round(ny));
    }
    function endStroke() { if (cur) { cur = null; ctx.save(); } pen.down = false; }
    const round = (v) => Math.round(v * 10000) / 10000;
    const totalPts = () => strokes.reduce((a, s) => a + s.p.length / 2, 0);

    function drawStrokes(g, list) {
      g.save();
      g.beginPath(); g.rect(P.x, P.y, P.w, P.h); g.clip();
      g.lineCap = "round"; g.lineJoin = "round";
      for (const s of list) {
        const col = s.e ? PAPER : INKS[s.c] || INKS[0], lw = s.s * B.w, p = s.p;
        const X = (i) => B.x + p[i] * B.w, Y = (i) => B.y + p[i + 1] * B.h;
        if (p.length <= 2) { circle(g, X(0), Y(0), lw / 2, col); continue; }
        g.strokeStyle = col; g.lineWidth = lw;
        g.beginPath(); g.moveTo(X(0), Y(0));
        for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 2)) / 2, (Y(i) + Y(i + 2)) / 2);
        g.lineTo(X(p.length - 2), Y(p.length - 2));
        g.stroke();
      }
      g.restore();
    }

    /* --------------------------------------------------------------- art */
    function background(g, t) {
      const bg = g.createLinearGradient(0, 0, W * 0.4, H);
      bg.addColorStop(0, BG1); bg.addColorStop(1, BG2);
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      // faint floating doodles
      g.save(); g.strokeStyle = "rgba(255,140,198,.08)"; g.lineWidth = 3; g.lineCap = "round";
      for (let i = 0; i < 9; i++) {
        const x = ((i * 173) % W) + Math.sin(t * 0.3 + i) * 10, y = ((i * 251) % H) + Math.cos(t * 0.25 + i) * 10, r = 18 + (i % 3) * 10;
        g.beginPath();
        if (i % 3 === 0) g.arc(x, y, r, 0, TAU);
        else if (i % 3 === 1) { for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k * 4 * Math.PI) / 5; k ? g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); }
        else { g.moveTo(x - r, y); for (let k = 1; k <= 4; k++) g.quadraticCurveTo(x - r + (k - 0.5) * r / 2, y + (k % 2 ? -r / 2 : r / 2), x - r + k * r / 2, y); }
        g.stroke();
      }
      g.restore();
    }
    function fitText(g, s, maxW, size, weight = 700) {
      g.font = `${weight} ${size}px system-ui, sans-serif`;
      if (g.measureText(s).width <= maxW) return s;
      while (s.length > 1 && g.measureText(s + "…").width > maxW) s = s.slice(0, -1);
      return s + "…";
    }
    function strip(g) {
      const R = L.strip, gap = 8, cw = (R.w - gap * (n - 1)) / n;
      for (let i = 0; i < n; i++) {
        const x = R.x + i * (cw + gap), isD = i === drawer() && st.phase !== "pass";
        g.fillStyle = isD ? alpha(pcol(i), 0.28) : "rgba(255,255,255,.07)"; rr(g, x, R.y, cw, R.h, 12).fill();
        if (isD) { g.strokeStyle = pcol(i); g.lineWidth = 2.5; rr(g, x + 1, R.y + 1, cw - 2, R.h - 2, 11).stroke(); }
        if (cw < 130) {
          const cr = 12, cx = x + 8 + cr, cy = R.y + 18;
          circle(g, cx, cy, cr, pcol(i));
          text(g, String(i + 1), cx, cy + 1, { size: 14, color: "#111", weight: 900 });
          text(g, String(st.scores[i]) + (isD ? " ✎" : ""), cx + cr + 7, cy + 1, { size: 20, color: "#fff", align: "left", weight: 900 });
          text(g, fitText(g, names[i], cw - 12, 14, 700), x + cw / 2, R.y + R.h - 14, { size: 14, color: CREAM, weight: 700 });
          continue;
        }
        const cr = Math.min(15, R.h * 0.26), cx = x + 8 + cr, cy = R.y + R.h / 2;
        circle(g, cx, cy, cr, pcol(i));
        text(g, String(i + 1), cx, cy + 1, { size: cr * 1.15, color: "#111", weight: 900 });
        const tx = cx + cr + 7, tw = x + cw - tx - 6;
        text(g, fitText(g, names[i], tw, 14, 700), tx, R.y + R.h * 0.32, { size: 14, color: CREAM, align: "left", weight: 700 });
        text(g, String(st.scores[i]) + (isD ? " ✎" : ""), tx, R.y + R.h * 0.7, { size: 20, color: "#fff", align: "left", weight: 900 });
      }
    }
    function paper(g, t) {
      g.fillStyle = "rgba(0,0,0,.35)"; rr(g, P.x + 5, P.y + 7, P.w, P.h, 10).fill();
      g.fillStyle = PAPER; rr(g, P.x, P.y, P.w, P.h, 10).fill();
      g.strokeStyle = "rgba(90,120,200,.08)"; g.lineWidth = 1;
      for (let y = P.y + 32; y < P.y + P.h; y += 32) { g.beginPath(); g.moveTo(P.x + 6, y); g.lineTo(P.x + P.w - 6, y); g.stroke(); }
      if (B.w < P.w - 4 || B.h < P.h - 4) { g.save(); g.setLineDash([6, 6]); g.strokeStyle = "rgba(90,120,200,.35)"; g.lineWidth = 1.5; g.strokeRect(B.x + 1, B.y + 1, B.w - 2, B.h - 2); g.restore(); }
      drawStrokes(g, strokes);
      // tape corners
      g.fillStyle = "rgba(255,212,120,.7)";
      for (const [x, y, a] of [[P.x + 10, P.y + 4, -0.6], [P.x + P.w - 10, P.y + 4, 0.6]]) { g.save(); g.translate(x, y); g.rotate(a); g.fillRect(-26, -9, 52, 18); g.restore(); }
    }
    function button(g, b, t, opts = {}) {
      const foc = focus.visible && focus.id === b.id;
      const fill = opts.fill || (b.main ? PINK : "#3d2438");
      g.fillStyle = fill; rr(g, b.x, b.y, b.w, b.h, Math.min(18, b.h / 2.6)).fill();
      if (opts.on) { g.strokeStyle = "#fff"; g.lineWidth = 4; rr(g, b.x + 2, b.y + 2, b.w - 4, b.h - 4, Math.min(16, b.h / 2.8)).stroke(); }
      if (b.label) text(g, fitText(g, b.label, b.w - 16, opts.size || 20, 800), b.x + b.w / 2, b.y + b.h / 2 + 1, { size: opts.size || 20, color: opts.color || (b.main ? "#3a0a22" : CREAM), weight: 800 });
      if (foc) { g.strokeStyle = "#fff"; g.lineWidth = 3 + Math.sin(t * 6); rr(g, b.x - 5, b.y - 5, b.w + 10, b.h + 10, 18).stroke(); }
    }
    function toolIcon(g, b) {
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      if (/^s\d$/.test(b.id)) {
        const k = +b.id.slice(1);
        circle(g, cx, cy, [4, 8, 14][k], st.eraser ? "#bbb" : INKS[st.ink] === "#1d1d1f" ? "#f2f2f2" : INKS[st.ink]);
      } else if (b.id === "eraser") {
        g.save(); g.translate(cx, cy); g.rotate(-0.6);
        g.fillStyle = "#ff9ec7"; rr(g, -15, -9, 20, 18, 3).fill(); g.fillStyle = "#e8e8f0"; rr(g, 3, -9, 12, 18, 3).fill();
        g.restore();
      } else if (b.id === "undo") {
        g.strokeStyle = CREAM; g.lineWidth = 4; g.lineCap = "round";
        g.beginPath(); g.arc(cx + 2, cy + 3, 11, Math.PI * 1.1, Math.PI * 2.3); g.stroke();
        g.fillStyle = CREAM; g.beginPath(); g.moveTo(cx - 16, cy - 4); g.lineTo(cx - 4, cy - 6); g.lineTo(cx - 12, cy + 6); g.fill();
      } else if (b.id === "clear") {
        g.strokeStyle = CREAM; g.lineWidth = 3.5; g.lineCap = "round";
        g.strokeRect(cx - 9, cy - 8, 18, 20); g.beginPath(); g.moveTo(cx - 13, cy - 12); g.lineTo(cx + 13, cy - 12); g.moveTo(cx - 4, cy - 16); g.lineTo(cx + 4, cy - 16); g.moveTo(cx - 3, cy - 3); g.lineTo(cx - 3, cy + 8); g.moveTo(cx + 3, cy - 3); g.lineTo(cx + 3, cy + 8); g.stroke();
      }
    }
    function drawToolbar(g, t) {
      for (const b of toolButtons()) {
        if (/^c\d$/.test(b.id)) {
          const i = +b.id.slice(1), on = !st.eraser && st.ink === i;
          g.fillStyle = "#3d2438"; rr(g, b.x, b.y, b.w, b.h, 14).fill();
          circle(g, b.x + b.w / 2, b.y + b.h / 2, b.w * (on ? 0.36 : 0.3), INKS[i]);
          if (i === 0) { g.strokeStyle = "rgba(255,255,255,.4)"; g.lineWidth = 1.5; g.beginPath(); g.arc(b.x + b.w / 2, b.y + b.h / 2, b.w * (on ? 0.36 : 0.3), 0, TAU); g.stroke(); }
          if (on) { g.strokeStyle = "#fff"; g.lineWidth = 3.5; rr(g, b.x + 2, b.y + 2, b.w - 4, b.h - 4, 12).stroke(); }
          if (focus.visible && focus.id === b.id) { g.strokeStyle = "#fff"; g.lineWidth = 3 + Math.sin(t * 6); rr(g, b.x - 5, b.y - 5, b.w + 10, b.h + 10, 16).stroke(); }
          continue;
        }
        const on = (/^s\d$/.test(b.id) && +b.id.slice(1) === st.size) || (b.id === "eraser" && st.eraser);
        const hasIcon = /^s\d$/.test(b.id) || b.id === "eraser" || (!wide && (b.id === "undo" || b.id === "clear"));
        button(g, hasIcon ? { ...b, label: "" } : b, t, { on, size: b.main ? 24 : 18 });
        if (hasIcon) toolIcon(g, b);
      }
    }
    function timerUI(g, t) {
      const frac = clamp(st.timeLeft / DRAW_TIME, 0, 1), low = st.timeLeft <= 10;
      const col = low ? ctx.pal.bad : frac < 0.5 ? ctx.pal.warn : ctx.pal.good;
      if (wide) {
        const cx = S.x + 52, cy = S.y + 52, r = 40;
        g.lineWidth = 10; g.strokeStyle = "rgba(255,255,255,.12)"; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke();
        g.strokeStyle = col; g.lineCap = "round"; g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * frac); g.stroke();
        const s = low ? 1 + Math.max(0, Math.sin(t * 10)) * 0.08 : 1;
        text(g, String(Math.ceil(st.timeLeft)), cx, cy + 2, { size: 32 * s, color: "#fff", weight: 900 });
        text(g, "Your word", S.x + 112, S.y + 34, { size: 14, color: alpha(CREAM, 0.7), align: "left", weight: 700 });
        text(g, fitText(g, st.word.toUpperCase(), S.w - 116, 24, 900), S.x + 112, S.y + 62, { size: 24, color: "#fff", align: "left", weight: 900 });
        text(g, "Tap Done! when someone guesses", S.x + S.w / 2, S.y + 118, { size: 13, color: alpha(CREAM, 0.6), weight: 600 });
      } else {
        const y = S.y + 160, bw = S.w;
        g.fillStyle = "rgba(255,255,255,.1)"; rr(g, S.x, y, bw, 22, 11).fill();
        g.fillStyle = col; rr(g, S.x, y, Math.max(22, bw * frac), 22, 11).fill();
        text(g, Math.ceil(st.timeLeft) + "s", S.x + 14, y + 12, { size: 16, color: "#111", align: "left", weight: 900 });
        text(g, fitText(g, "Your word: " + st.word.toUpperCase(), S.w - 10, 22, 900), S.x + S.w / 2, y + 50, { size: 22, color: "#fff", weight: 900 });
      }
    }
    function card(g, t, lines) {
      // full-screen card for pass / word phases
      const cw = Math.min(W - 40, 640), ch = Math.min(H - 40, wide ? 600 : 760);
      const x = (W - cw) / 2, y = (H - ch) / 2;
      g.fillStyle = "rgba(0,0,0,.35)"; rr(g, x + 6, y + 8, cw, ch, 26).fill();
      g.fillStyle = "#2a1024"; rr(g, x, y, cw, ch, 26).fill();
      g.strokeStyle = alpha(PINK, 0.5); g.lineWidth = 3; rr(g, x, y, cw, ch, 26).stroke();
      lines(x, y, cw, ch);
    }
    function pencil(g, x, y, s, rot) {
      g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
      g.fillStyle = "#ffd43b"; rr(g, -40, -9, 64, 18, 3).fill();
      g.fillStyle = "#ff8cc6"; rr(g, -52, -9, 14, 18, 4).fill();
      g.fillStyle = "#c0c0c8"; g.fillRect(-40, -9, 6, 18);
      g.fillStyle = "#f3d2a2"; g.beginPath(); g.moveTo(24, -9); g.lineTo(42, 0); g.lineTo(24, 9); g.fill();
      g.fillStyle = "#333"; g.beginPath(); g.moveTo(36, -3); g.lineTo(42, 0); g.lineTo(36, 3); g.fill();
      g.restore();
    }

    hud();
    if (!saved) say("Everyone draws twice. Most points wins!", 3);

    /* ----------------------------------------------------------- instance */
    return {
      get animating() { return true; },
      get debug() { return { st, strokes, focus, pen, targets: targets() }; },
      update(dt) {
        if (msgT > 0) { msgT -= dt; if (msgT <= 0) msg = ""; }
        if (pulse > 0) pulse = Math.max(0, pulse - dt);
        fx.update(dt);
        if (st.phase !== "draw") return;
        st.timeLeft -= dt;
        const sec = Math.ceil(st.timeLeft);
        if (sec !== lastTick) { lastTick = sec; if (sec <= 10 && sec > 0) ctx.sfx("tick", { pitch: sec <= 3 ? 1.3 : 1 }); if (sec % 5 === 0 || sec <= 10) hud(); }
        if (st.timeLeft <= 0) { st.timeLeft = 0; endDrawing(true); return; }
        // keyboard / gamepad pen
        if (focus.id === "paper") {
          let vx = (ctx.held("right") ? 1 : 0) - (ctx.held("left") ? 1 : 0), vy = (ctx.held("down") ? 1 : 0) - (ctx.held("up") ? 1 : 0);
          if (vx || vy) {
            pen.hold += dt;
            const sp = (180 + Math.min(1, pen.hold / 0.8) * 340) * dt, k = vx && vy ? Math.SQRT1_2 : 1;
            pen.x = clamp(pen.x + (vx * sp * k) / B.w, 0, 1); pen.y = clamp(pen.y + (vy * sp * k) / B.h, 0, 1);
            if (pen.down) addPoint(pen.x, pen.y);
          } else pen.hold = 0;
        }
      },
      button(b, p, repeat) {
        const dirs = ["up", "down", "left", "right"];
        if (st.phase === "draw" && focus.id === "paper") {
          if (dirs.includes(b)) {
            pen.visible = true; focus.visible = true;
            if (repeat) return;
            const edge = (b === "up" && pen.y <= 0.001) || (b === "down" && pen.y >= 0.999) || (b === "left" && pen.x <= 0.001) || (b === "right" && pen.x >= 0.999);
            if (edge) { endStroke(); focus.id = wide ? "c0" : "c0"; ctx.sfx("tick"); }
            return;
          }
          if (b === "a" && !repeat) {
            pen.visible = true; focus.visible = true;
            if (pen.down) { endStroke(); ctx.sfx("tick", { pitch: 0.8 }); }
            else { pen.down = true; beginStroke(pen.x, pen.y); ctx.sfx("tick", { pitch: 1.2 }); }
            return;
          }
        }
        if (b === "b" && !repeat) { if (st.phase === "draw") undo(); else if (st.phase === "word") skip(); return; }
        if (b === "c" && !repeat) { if (st.phase === "draw") endDrawing(false); return; }
        if (dirs.includes(b)) {
          if (!focus.visible) { focus.visible = true; fixFocus(); return; }
          fixFocus();
          const id = navTarget(focus.id, b);
          if (id) { focus.id = id; ctx.sfx("tick"); }
          else if (st.phase === "draw") { focus.id = "paper"; pen.visible = true; ctx.sfx("tick"); }
        } else if (b === "a" && !repeat) {
          if (st.phase === "pass") return ready();
          fixFocus();
          if (focus.id) activate(focus.id);
          focus.visible = true;
        }
      },
      pointer(type, x, y) {
        if (st.phase === "draw") {
          if (type === "down") {
            if (inPaper(x, y)) { if (pen.down) endStroke(); pen.visible = false; focus.visible = false; focus.id = "paper"; const [nx, ny] = norm(x, y); beginStroke(nx, ny); return; }
            const b = targets().find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
            if (b) { focus.visible = false; focus.id = b.id; activate(b.id); }
          } else if (type === "move") { if (cur && !pen.down) { const [nx, ny] = norm(x, y); addPoint(nx, ny); } }
          else if (type === "up") { if (cur && !pen.down) endStroke(); }
          return;
        }
        if (type !== "down") return;
        if (st.phase === "pass") return ready();
        const b = targets().find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
        if (b) { focus.visible = false; focus.id = b.id; activate(b.id); }
      },
      serialize() {
        const keep = st.phase === "draw" || st.phase === "guess" || st.phase === "reveal";
        return { ...st, strokes: keep && totalPts() <= MAX_SAVE_PTS ? strokes : [] };
      },
      draw(g) {
        const t = performance.now() / 1000;
        background(g, t);
        if (st.phase === "pass") {
          card(g, t, (x, y, cw, ch) => {
            const d = drawer();
            pencil(g, W / 2, y + ch * 0.17, 1.4, -0.35 + Math.sin(t * 2) * 0.08);
            text(g, `Drawing ${st.turn + 1} of ${st.order.length}`, W / 2, y + ch * 0.32, { size: 18, color: alpha(CREAM, 0.7), weight: 700 });
            text(g, "Pass to", W / 2, y + ch * 0.4, { size: 26, color: CREAM, weight: 700 });
            circle(g, W / 2, y + ch * 0.5, 22, pcol(d)); text(g, String(d + 1), W / 2, y + ch * 0.5 + 1, { size: 24, color: "#111", weight: 900 });
            text(g, fitText(g, names[d], cw - 60, 46, 900), W / 2, y + ch * 0.59, { size: 46, color: "#fff", weight: 900 });
            text(g, "Only the artist looks at the next screen!", W / 2, H * 0.62 + 120, { size: 18, color: alpha(CREAM, 0.75), weight: 600 });
            text(g, ctx.tv ? "Press A when ready" : "Tap anywhere when ready", W / 2, H * 0.62 + 150, { size: 15, color: alpha(CREAM, 0.5), weight: 600 });
          });
          for (const b of targets()) button(g, b, t, { size: 24 });
        } else if (st.phase === "word") {
          card(g, t, (x, y, cw, ch) => {
            text(g, `${names[drawer()]}, your secret word is`, W / 2, y + ch * 0.12, { size: 20, color: alpha(CREAM, 0.8), weight: 700 });
            const pw = cw - 70, ph = ch * 0.3, px = W / 2 - pw / 2, py = y + ch * 0.2;
            const k = 1 + pulse * 0.15;
            g.save(); g.translate(W / 2, py + ph / 2); g.scale(k, k); g.rotate(-0.015);
            g.fillStyle = PAPER; rr(g, -pw / 2, -ph / 2, pw, ph, 14).fill();
            const ws = st.word.length > 14 ? 40 : st.word.length > 9 ? 52 : 66;
            text(g, fitText(g, st.word.toUpperCase(), pw - 30, ws, 900), 0, 4, { size: ws, color: "#2a1024", weight: 900 });
            g.restore();
            const tc = TIER_COL[st.tier];
            g.font = "800 16px system-ui, sans-serif";
            const tw = g.measureText(st.tier.toUpperCase()).width + 34;
            g.fillStyle = alpha(tc, 0.25); rr(g, W / 2 - tw / 2, py + ph + 18, tw, 30, 15).fill();
            text(g, st.tier.toUpperCase(), W / 2, py + ph + 34, { size: 16, color: tc, weight: 800 });
            text(g, `Draw it in ${DRAW_TIME} seconds. No letters or numbers!`, W / 2, py + ph + 74, { size: 17, color: alpha(CREAM, 0.75), weight: 600 });
          });
          for (const b of targets()) button(g, b, t, { size: b.main ? 26 : 20 });
        } else {
          strip(g);
          paper(g, t);
          if (st.phase === "draw") {
            drawToolbar(g, t);
            timerUI(g, t);
            if (pen.visible && focus.id === "paper") {
              const px = B.x + pen.x * B.w, py = B.y + pen.y * B.h, r = Math.max(6, (st.eraser ? Math.max(SIZES[st.size] * 2, 0.04) : SIZES[st.size]) * B.w / 2);
              g.strokeStyle = "#222"; g.lineWidth = 2;
              g.beginPath(); g.arc(px, py, r + 3, 0, TAU); g.stroke();
              if (pen.down) circle(g, px, py, r, st.eraser ? "#ccc" : INKS[st.ink]);
              g.beginPath(); g.moveTo(px - r - 10, py); g.lineTo(px - r - 4, py); g.moveTo(px + r + 4, py); g.lineTo(px + r + 10, py); g.moveTo(px, py - r - 10); g.lineTo(px, py - r - 4); g.moveTo(px, py + r + 4); g.lineTo(px, py + r + 10); g.stroke();
            }
          } else if (st.phase === "guess") {
            text(g, "Who guessed it?", S.x + S.w / 2, S.y + (wide ? 30 : 16), { size: wide ? 28 : 24, color: "#fff", weight: 900 });
            if (wide) text(g, `${names[drawer()]} taps the first right guess`, S.x + S.w / 2, S.y + 56, { size: 13, color: alpha(CREAM, 0.6), weight: 600 });
            for (const b of targets()) {
              if (b.p != null) {
                button(g, { ...b, label: "" }, t, { fill: alpha(pcol(b.p), 0.3) });
                circle(g, b.x + 26, b.y + b.h / 2, 15, pcol(b.p)); text(g, String(b.p + 1), b.x + 26, b.y + b.h / 2 + 1, { size: 17, color: "#111", weight: 900 });
                text(g, fitText(g, b.label, b.w - 64, 20, 800), b.x + 50, b.y + b.h / 2 + 1, { size: 20, color: "#fff", align: "left", weight: 800 });
              } else button(g, b, t, { fill: "rgba(255,255,255,.06)", color: alpha(CREAM, 0.8), size: 18 });
            }
          } else if (st.phase === "reveal") {
            // banner over the drawing
            const bw = Math.min(P.w - 40, 520), bx = P.x + P.w / 2 - bw / 2, by = P.y + 22;
            g.fillStyle = "rgba(42,16,36,.92)"; rr(g, bx, by, bw, 92, 18).fill();
            text(g, "It was", P.x + P.w / 2, by + 24, { size: 16, color: alpha(CREAM, 0.75), weight: 700 });
            text(g, fitText(g, st.word.toUpperCase(), bw - 30, 40, 900), P.x + P.w / 2, by + 60, { size: 40, color: "#fff", weight: 900 });
            const lines = st.guesser == null ? ["Nobody got it this time.", "No points."] : st.gained.map((x) => `${names[x.p]} +${x.pts}${x.p === drawer() && x.pts > 1 ? " (quick!)" : ""}`);
            lines.forEach((ln, i) => text(g, fitText(g, ln, S.w - 10, 22, 800), S.x + S.w / 2, S.y + (wide ? 40 : 22) + i * 34, { size: 22, color: st.guesser == null ? alpha(CREAM, 0.8) : "#fff", weight: 800 }));
            const left = st.order.length - st.turn - 1;
            if (left > 0) text(g, `${left} drawing${left === 1 ? "" : "s"} to go · next: ${names[st.order[st.turn + 1]]}`, S.x + S.w / 2, S.y + (wide ? 120 : 90), { size: 15, color: alpha(CREAM, 0.6), weight: 600 });
            for (const b of targets()) button(g, b, t, { size: 26 });
          }
          fx.draw(g);
        }
        if (msg) {
          g.font = "800 18px system-ui, sans-serif";
          const mw = Math.min(g.measureText(msg).width + 36, W - 40), mx = st.phase === "draw" || st.phase === "guess" ? P.x + P.w / 2 : W / 2, my = st.phase === "pass" || st.phase === "word" ? 40 : P.y + P.h - 34;
          g.globalAlpha = clamp(msgT * 3, 0, 1);
          g.fillStyle = "rgba(42,16,36,.9)"; rr(g, mx - mw / 2, my - 19, mw, 38, 19).fill();
          text(g, msg, mx, my + 1, { size: 18, color: "#fff", weight: 800 });
          g.globalAlpha = 1;
        }
      },
    };
  },
};
