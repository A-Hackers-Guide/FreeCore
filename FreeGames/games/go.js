// Go — full rules (captures, ko, suicide, passing, area scoring with dead-stone marking),
// vs a Monte-Carlo computer player or hot-seat on one device.
import { toPt, fromPt, PASS, BLACK, WHITE, replay, score, starPoints } from "../logic/go.js";
import { compute } from "../lib/worker.js";
import { text, fillRR, circle, particles, alpha, clamp, TAU } from "../lib/draw.js";

const LETTERS = "ABCDEFGHJKLMNOPQRST";
const NAMES = { 1: "Black", 2: "White" };

export default {
  size: (aspect) => (aspect >= 1.2 ? [1000, 680] : [640, Math.round(Math.min(1180, Math.max(940, 640 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    const n = [9, 13, 19].includes(Number(saved?.n)) ? Number(saved.n) : [9, 13, 19].includes(Number(ctx.opt("size"))) ? Number(ctx.opt("size")) : 9;
    const handicap = clamp(Number(saved?.handicap ?? ctx.opt("handicap") ?? 0) || 0, 0, 9);
    const komi = saved?.komi != null ? Number(saved.komi) : handicap > 0 ? 0.5 : Number(ctx.opt("komi") ?? 6.5) || 6.5;
    const ai = ctx.mode !== "pvp";
    const fx = particles(ctx.lowFx ? 60 : 240);

    /* ---------------------------------------------------------- layout */
    const BS = wide ? H - 40 : W - 24;
    const bx = wide ? 20 : 12, by = wide ? 20 : 112;
    const cell = BS / (n + 1);
    const X0 = bx + cell, Y0 = by + cell;
    const scr = (p) => { const [x, y] = fromPt(n, p); return [X0 + x * cell, Y0 + y * cell]; };
    const hit = (px, py) => { const x = Math.round((px - X0) / cell), y = Math.round((py - Y0) / cell); return x < 0 || y < 0 || x >= n || y >= n ? -1 : toPt(n, x, y); };

    /* ----------------------------------------------------------- state */
    let moves = Array.isArray(saved?.moves) ? saved.moves.slice() : [];
    let board = replay(n, handicap, moves);
    if (!board) { moves = []; board = replay(n, handicap, []); }
    let phase = saved?.phase === "mark" ? "mark" : "play";
    let dead = new Set(Array.isArray(saved?.dead) ? saved.dead : []);
    let thinking = false, estimating = false, hover = -1, msg = "", over = false, pops = new Map(), cursorOn = !!ctx.tv;
    let cur = { x: (n / 2) | 0, y: (n / 2) | 0 };
    let ownCache = null, gone = false, retries = 0;
    const human = () => phase === "play" && !over && (!ai || board.toMove === BLACK);
    const who = (c) => (ai ? (c === BLACK ? "You" : "Computer") : NAMES[c]);

    /* --------------------------------------------------------- buttons */
    function buttons() {
      const L = [];
      const mark = phase === "mark";
      const a = mark ? { id: "done", label: "Done · score", on: !estimating && !over, hot: true } : { id: "pass", label: "Pass", on: human() && !thinking, hot: board.passes > 0 && human() };
      const b = mark ? { id: "resume", label: "Resume play", on: !estimating && !over } : { id: "undo", label: "Undo", on: moves.length > 0 && !thinking && !over };
      if (wide) {
        const x = bx + BS + 26, w = W - x - 20;
        L.push({ ...a, x, y: H - 170, w, h: 66 }, { ...b, x, y: H - 90, w, h: 66 });
      } else {
        const y = by + BS + 18, w = (W - 24 - 16) / 2;
        L.push({ ...a, x: 12, y, w, h: 76 }, { ...b, x: 12 + w + 16, y, w, h: 76 });
      }
      return L;
    }
    const btnAt = (x, y) => buttons().find((b) => b.on && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);

    /* ------------------------------------------------------------ flow */
    function hud() {
      const turn = over ? "—" : phase === "mark" ? "Scoring" : thinking ? "Thinking…" : who(board.toMove);
      ctx.hud({ Turn: turn, Took: `●${board.captures[BLACK]} ○${board.captures[WHITE]}`, Board: `${n}×${n}` });
    }
    function play(p) {
      if (!human() && !(ai && board.toMove === WHITE)) return false;
      if (p !== PASS && !board.isLegal(p)) {
        ctx.sfx("error"); ctx.haptic("error");
        msg = board.color[p] ? "That point is taken" : p === board.ko ? "Ko: you can't retake right away" : "No liberties there (suicide)";
        return false;
      }
      const c = board.toMove;
      const took = board.play(p);
      moves.push(p);
      msg = "";
      if (p === PASS) ctx.announce(`${who(c)} passed`);
      else { const [x, y] = fromPt(n, p); ctx.announce(`${who(c)} played ${LETTERS[x]}${n - y}${took ? `, captured ${took}` : ""}`); }
      if (p === PASS) {
        ctx.sfx("click");
        ctx.toast(`${who(c)} ${ai && c === BLACK ? "pass" : "passes"}`);
      } else {
        pops.set(p, 0);
        ctx.sfx("place", { pitch: c === BLACK ? 0.9 : 1.1 }); ctx.haptic("tap");
        if (took) {
          ctx.sfx(took >= 3 ? "combo" : "hit");
          const [x, y] = scr(p);
          if (!ctx.lowFx) fx.burst(x, y, { n: 8 + took * 3, color: c === BLACK ? ["#f4efe6", "#c9c2b4"] : ["#2a2a2e", "#55555c"], speed: 160, life: 0.6, size: 5 });
          if (board.captures[c] >= 10 && (!ai || c === BLACK)) ctx.badge("cap10");
        }
      }
      after();
      return true;
    }
    function after() {
      ownCache = null;
      hud(); ctx.save(); ctx.dirty();
      if (board.passes >= 2) return startMarking();
      if (ai && board.toMove === WHITE) think();
    }
    // The computer thinks in a worker (lib/worker.js): seconds of search on 13×13 / 19×19 without
    // freezing the board. A reply that arrives after an undo / restart / exit is ignored.
    function think() {
      thinking = true; hud();
      const len = moves.length, seed = (ctx.rng() * 4294967296) >>> 0;
      ctx.later(async () => {
        if (moves.length !== len || phase !== "play" || over) { thinking = false; hud(); return; }
        const m = await compute("go", "aiMove", [n, handicap, moves.slice(), seed, ctx.diff, { komi }]);
        if (gone) return;
        thinking = false;
        if (moves.length !== len || phase !== "play" || over) { hud(); return; }
        if (m === undefined) { if (retries++ < 2) think(); else hud(); return; }
        retries = 0;
        play(m);
      }, 120);
    }
    function startMarking() {
      phase = "mark"; estimating = true; dead = new Set(); hud(); ctx.save();
      ctx.sfx("whoosh");
      const len = moves.length, seed = (ctx.rng() * 4294967296) >>> 0;
      ctx.later(async () => {
        const list = await compute("go", "deadStones", [n, handicap, moves.slice(), seed, { komi }]);
        if (gone || phase !== "mark" || moves.length !== len) return;
        dead = new Set(list || []);
        estimating = false;
        ctx.save(); ctx.dirty(); hud();
      }, 60);
    }
    function toggleDead(p) {
      const v = board.color[p];
      if (v !== BLACK && v !== WHITE) return;
      const g = board.groupStones(p);
      const mark = !dead.has(p);
      for (const s of g) mark ? dead.add(s) : dead.delete(s);
      ctx.sfx(mark ? "select" : "click"); ctx.save();
    }
    function resume() {
      phase = "play"; dead = new Set();
      // drop the final pass so the player who passed last can continue
      if (moves.length && moves[moves.length - 1] === PASS) { moves.pop(); board = replay(n, handicap, moves); }
      board.passes = 0;
      ctx.sfx("flip"); hud(); ctx.save();
      if (ai && board.toMove === WHITE) think();
    }
    function finish() {
      if (over) return;
      over = true;
      const s = score(board, komi, dead);
      const win = s.margin > 0 ? BLACK : WHITE, by = Math.abs(s.margin);
      const detail = `Black ${s.black} · White ${s.white - komi} + ${komi} komi · ${n}×${n}${handicap ? ` · ${handicap} handicap` : ""}`;
      ctx.sfx(ai && win !== BLACK ? "lose" : "win");
      if (ai && win === BLACK) { ctx.badge(n === 9 ? "win9" : "win13"); if (ctx.diff === 2 && !handicap) ctx.badge("hard"); }
      hud(); ctx.save(); ctx.dirty();
      ctx.later(() => {
        if (ai) ctx.end({ won: win === BLACK, title: win === BLACK ? `You win by ${by}` : `The computer wins by ${by}`, detail });
        else ctx.end({ title: `${NAMES[win]} wins by ${by}`, detail });
      }, 1100);
    }
    function undo() {
      if (thinking || over || phase !== "play" || !moves.length) return;
      if (ai) { do moves.pop(); while (moves.length && replay(n, handicap, moves).toMove !== BLACK); }
      else moves.pop();
      board = replay(n, handicap, moves);
      if (ai && board.toMove === WHITE && !moves.length) { /* handicap game: computer starts */ }
      pops.clear(); fx.clear(); msg = ""; ownCache = null;
      ctx.sfx("flip"); hud(); ctx.save(); ctx.dirty();
      if (ai && board.toMove === WHITE) think();
    }
    function press(id) {
      if (id === "pass") { if (human() && !thinking) play(PASS); }
      else if (id === "undo") undo();
      else if (id === "done") finish();
      else if (id === "resume") resume();
    }
    function act(p) {
      if (phase === "mark") { if (!estimating && !over) toggleDead(p); return; }
      if (human() && !thinking) play(p);
    }

    hud();
    if (phase === "mark" && !dead.size) startMarking();
    else if (ai && phase === "play" && board.toMove === WHITE) think();

    /* ------------------------------------------------------ board art */
    const wood = document.createElement("canvas");
    wood.width = Math.ceil(BS); wood.height = Math.ceil(BS);
    (function paintWood() {
      const g = wood.getContext("2d");
      const gr = g.createLinearGradient(0, 0, BS, BS);
      gr.addColorStop(0, "#e9c287"); gr.addColorStop(0.5, "#ddb06e"); gr.addColorStop(1, "#cf9d5a");
      g.fillStyle = gr; g.fillRect(0, 0, BS, BS);
      // grain: soft wavy bands
      for (let i = 0; i < 70; i++) {
        const y0 = (i / 70) * BS * 1.2 - BS * 0.1, amp = 6 + ((i * 37) % 11), ph = i * 1.7;
        g.strokeStyle = `rgba(${i % 3 ? "120,72,30" : "255,236,200"},${0.05 + ((i * 13) % 7) / 140})`;
        g.lineWidth = 1 + ((i * 7) % 5) * 0.6;
        g.beginPath();
        for (let x = 0; x <= BS; x += 8) { const y = y0 + Math.sin(x / 90 + ph) * amp + Math.sin(x / 23 + ph * 2) * 2; x ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
      }
      // grid
      g.strokeStyle = "rgba(40,22,6,.82)"; g.lineWidth = n === 19 ? 1.2 : 1.6;
      for (let i = 0; i < n; i++) {
        g.beginPath(); g.moveTo(cell, cell + i * cell); g.lineTo(cell + (n - 1) * cell, cell + i * cell); g.stroke();
        g.beginPath(); g.moveTo(cell + i * cell, cell); g.lineTo(cell + i * cell, cell + (n - 1) * cell); g.stroke();
      }
      g.lineWidth = n === 19 ? 2 : 2.6; g.strokeRect(cell, cell, (n - 1) * cell, (n - 1) * cell);
      const sp = starPoints(n), stars = [...sp.corners, sp.center, ...(n >= 13 ? sp.sides : [])];
      for (const [x, y] of stars) { g.fillStyle = "rgba(40,22,6,.9)"; g.beginPath(); g.arc(cell + x * cell, cell + y * cell, Math.max(3, cell * 0.1), 0, TAU); g.fill(); }
      // coordinates
      const fs = Math.max(10, Math.min(18, cell * 0.36));
      g.font = `600 ${fs}px system-ui, sans-serif`; g.fillStyle = "rgba(60,34,10,.75)"; g.textAlign = "center"; g.textBaseline = "middle";
      for (let i = 0; i < n; i++) {
        g.fillText(LETTERS[i], cell + i * cell, cell * 0.38); g.fillText(LETTERS[i], cell + i * cell, BS - cell * 0.38);
        g.fillText(String(n - i), cell * 0.38, cell + i * cell); g.fillText(String(n - i), BS - cell * 0.38, cell + i * cell);
      }
    })();

    return {
      get animating() { return pops.size > 0 || fx.list.length > 0 || thinking || estimating || cursorOn; },
      update(dt) {
        for (const [k, v] of pops) { if (v + dt * 5 >= 1) pops.delete(k); else pops.set(k, v + dt * 5); }
        fx.update(dt);
      },
      button(b, p, repeat) {
        if (b === "up" || b === "down" || b === "left" || b === "right") {
          if (!cursorOn) { cursorOn = true; ctx.sfx("move"); return; }
          if (b === "up") cur.y = Math.max(0, cur.y - 1);
          if (b === "down") cur.y = Math.min(n - 1, cur.y + 1);
          if (b === "left") cur.x = Math.max(0, cur.x - 1);
          if (b === "right") cur.x = Math.min(n - 1, cur.x + 1);
          ctx.sfx("move");
        } else if (b === "a" && !repeat) {
          if (!cursorOn) { cursorOn = true; return; }
          act(toPt(n, cur.x, cur.y));
        } else if (b === "b" && !repeat) press(phase === "mark" ? "resume" : "undo");
        else if (b === "c" && !repeat) press(phase === "mark" ? "done" : "pass");
      },
      key(e) {
        if (e.key === "u" || e.key === "U") { undo(); return true; }
        return false;
      },
      pointer(type, x, y) {
        const p = hit(x, y);
        if (type === "move") { if (p !== hover) { hover = p; ctx.dirty(); } return; }
        if (type !== "down") return;
        const bt = btnAt(x, y);
        if (bt) { press(bt.id); return; }
        if (p >= 0) { cursorOn = false; const [cx, cy] = fromPt(n, p); cur = { x: cx, y: cy }; act(p); }
      },
      serialize: () => ({ n, komi, handicap, moves: moves.slice(), phase, dead: [...dead] }),
      destroy() { gone = true; },
      get debug() { return { n, phase, toMove: board.toMove, thinking, estimating, over, passes: board.passes, legal: board.legalMoves().filter((p) => !board.trueEye(p, board.toMove)), scr: board.points().map((p) => [p, ...scr(p)]), buttons: buttons() }; },
      draw(g) { drawAll(g); },
    };

    /* ------------------------------------------------------------ draw */
    function stone(g, x, y, c, k = 1, a = 1) {
      const R = cell * 0.48 * k;
      g.save(); g.globalAlpha = a;
      g.fillStyle = "rgba(0,0,0,.32)"; g.beginPath(); g.arc(x + R * 0.12, y + R * 0.16, R, 0, TAU); g.fill();
      const gr = g.createRadialGradient(x - R * 0.35, y - R * 0.4, R * 0.1, x, y, R);
      if (c === BLACK) { gr.addColorStop(0, "#6a6d75"); gr.addColorStop(0.45, "#2a2c31"); gr.addColorStop(1, "#0b0b0d"); }
      else { gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.6, "#eeeae2"); gr.addColorStop(1, "#bdb6a8"); }
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill();
      if (c === WHITE) { // faint shell bands
        g.strokeStyle = "rgba(170,160,140,.18)"; g.lineWidth = Math.max(1, R * 0.06);
        for (let i = 1; i <= 3; i++) { g.beginPath(); g.arc(x + R * 1.6, y - R * 0.2, R * (0.9 + i * 0.28), Math.PI * 0.82, Math.PI * 1.18); g.stroke(); }
      }
      g.restore();
    }
    function drawAll(g) {
      const t = performance.now() / 1000;
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#1f2a26"); bg.addColorStop(1, "#0e1412");
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      // board with a soft shadow and edge
      g.fillStyle = "rgba(0,0,0,.45)"; fillRR(g, bx + 6, by + 10, BS, BS, 10, "rgba(0,0,0,.45)");
      fillRR(g, bx - 4, by - 4, BS + 8, BS + 8, 12, "#8a5a2b");
      g.drawImage(wood, bx, by, BS, BS);

      const mark = phase === "mark";
      const sc = mark && !estimating ? score(board, komi, dead) : null;
      // territory during scoring
      if (sc) for (const p of board.points()) {
        const o = sc.owner[p];
        if (!o || (board.color[p] && !dead.has(p))) continue;
        const [x, y] = scr(p), s = cell * 0.3;
        fillRR(g, x - s / 2, y - s / 2, s, s, 3, o === BLACK ? "rgba(20,20,24,.85)" : "rgba(250,248,242,.92)");
      }
      // stones
      let lastP = -1;
      for (let i = moves.length - 1; i >= 0; i--) if (moves[i] !== PASS) { lastP = moves[i]; break; }
      for (const p of board.points()) {
        const c = board.color[p];
        if (c !== BLACK && c !== WHITE) continue;
        const [x, y] = scr(p);
        const k = pops.has(p) ? 1.25 - 0.25 * Math.sin((pops.get(p) * Math.PI) / 2) : 1;
        const isDead = mark && dead.has(p);
        stone(g, x, y - (k - 1) * cell * 0.6, c, 1, isDead ? 0.42 : 1);
        if (isDead) {
          g.strokeStyle = c === BLACK ? "#ffe1e1" : "#c0392b"; g.lineWidth = Math.max(2, cell * 0.08); g.lineCap = "round";
          const d = cell * 0.18; g.beginPath(); g.moveTo(x - d, y - d); g.lineTo(x + d, y + d); g.moveTo(x + d, y - d); g.lineTo(x - d, y + d); g.stroke();
        }
        if (p === lastP && !mark) { g.strokeStyle = c === BLACK ? "#ffffff" : "#1b1b1f"; g.lineWidth = Math.max(2, cell * 0.07); g.beginPath(); g.arc(x, y, cell * 0.2, 0, TAU); g.stroke(); }
      }
      // ko marker
      if (!mark && board.ko > 0 && human()) { const [x, y] = scr(board.ko); g.strokeStyle = "rgba(160,30,30,.7)"; g.lineWidth = 2; g.strokeRect(x - cell * 0.18, y - cell * 0.18, cell * 0.36, cell * 0.36); }
      // hover / cursor ghost
      if (human() && !thinking) {
        const target = cursorOn ? toPt(n, cur.x, cur.y) : hover;
        if (target > 0 && board.isLegal(target)) { const [x, y] = scr(target); stone(g, x, y, board.toMove, 1, 0.45); }
      }
      if (cursorOn) {
        const [x, y] = scr(toPt(n, cur.x, cur.y)), s = cell * 0.56;
        g.strokeStyle = "#ffd23f"; g.lineWidth = 3 + Math.sin(t * 6); g.globalAlpha = 0.8 + 0.2 * Math.sin(t * 6);
        g.beginPath(); g.arc(x, y, s, 0, TAU); g.stroke(); g.globalAlpha = 1;
      }
      fx.draw(g);

      // panel
      const info = over ? "Game over" : mark ? (estimating ? "Estimating dead stones…" : "Tap groups to mark them dead, then Done") : thinking ? "Computer is thinking…" : msg || (board.passes ? `${who(3 - board.toMove)} passed — pass too to finish` : ai ? (board.toMove === BLACK ? "Your move (Black)" : "") : `${NAMES[board.toMove]} to move`);
      const tip = !mark && moves.length < 2 && !over ? "Surround empty points and capture stones. Two passes in a row end the game." : "";
      const card = (x, y, w, c) => {
        const active = !mark && !over && board.toMove === c;
        fillRR(g, x, y, w, 84, 14, active ? "rgba(255,255,255,.14)" : "rgba(255,255,255,.05)");
        if (active) { g.strokeStyle = alpha("#ffd23f", 0.6); g.lineWidth = 2; g.beginPath(); g.roundRect ? g.roundRect(x + 1, y + 1, w - 2, 82, 14) : g.rect(x + 1, y + 1, w - 2, 82); g.stroke(); }
        const R = 22, sx = x + 36;
        stoneAt(g, sx, y + 42, c, R);
        text(g, ai ? (c === BLACK ? "You" : "Computer" + (ctx.diffName ? " · " + ctx.diffName : "")) : NAMES[c], x + 70, y + 28, { size: 18, color: "#eef3ef", align: "left" });
        const extra = c === WHITE ? ` · komi ${komi}` : handicap ? ` · ${handicap} handicap` : "";
        text(g, `took ${board.captures[c]}${extra}`, x + 70, y + 56, { size: 14, color: "#a9b8b0", align: "left", weight: 500 });
        if (sc) text(g, String(c === BLACK ? sc.black : sc.white), x + w - 16, y + 44, { size: 28, color: "#fff", align: "right", weight: 800 });
      };
      if (wide) {
        const x = bx + BS + 26, w = W - x - 20;
        card(x, 20, w, BLACK); card(x, 116, w, WHITE);
        wrap(g, info, x + w / 2, 236, w, 18, "#ffd66b", 700);
        if (tip) wrap(g, tip, x + w / 2, 300, w, 15, "#b9c9c0", 500);
        if (sc) wrap(g, sc.margin > 0 ? `Black leads by ${sc.margin}` : `White leads by ${-sc.margin}`, x + w / 2, 340, w, 18, "#fff", 700);
      } else {
        const w = (W - 24 - 12) / 2;
        card(12, 12, w, BLACK); card(24 + w, 12, w, WHITE);
        const yb = by + BS + 18 + 76 + 30;
        wrap(g, sc ? `${info} · ${sc.margin > 0 ? "Black" : "White"} +${Math.abs(sc.margin)}` : info, W / 2, yb, W - 40, 19, "#ffd66b", 700);
        if (tip) wrap(g, tip, W / 2, yb + 34, W - 60, 15, "#b9c9c0", 500);
      }
      for (const b of buttons()) {
        fillRR(g, b.x, b.y, b.w, b.h, 14, b.hot && b.on ? "#d9a441" : b.on ? "rgba(255,255,255,.15)" : "rgba(255,255,255,.05)");
        text(g, b.label + (wide ? (b.id === "pass" || b.id === "done" ? "  (C)" : "  (X)") : ""), b.x + b.w / 2, b.y + b.h / 2, { size: 20, color: b.on ? (b.hot ? "#2a1a05" : "#fff") : "#5f6d66" });
      }
    }
    function stoneAt(g, x, y, c, R) {
      g.fillStyle = "rgba(0,0,0,.3)"; g.beginPath(); g.arc(x + 2, y + 3, R, 0, TAU); g.fill();
      const gr = g.createRadialGradient(x - R * 0.35, y - R * 0.4, R * 0.1, x, y, R);
      if (c === BLACK) { gr.addColorStop(0, "#6a6d75"); gr.addColorStop(1, "#0b0b0d"); } else { gr.addColorStop(0, "#fff"); gr.addColorStop(1, "#bdb6a8"); }
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill();
    }
    function wrap(g, s, x, y, w, size, color, weight) {
      if (!s) return;
      g.font = `${weight} ${size}px system-ui, sans-serif`;
      const words = s.split(" "), lines = [];
      let line = "";
      for (const wd of words) { const tst = line ? line + " " + wd : wd; if (g.measureText(tst).width > w - 10 && line) { lines.push(line); line = wd; } else line = tst; }
      if (line) lines.push(line);
      lines.forEach((l, k) => text(g, l, x, y + k * (size + 7), { size, color, weight }));
    }
  },
};
