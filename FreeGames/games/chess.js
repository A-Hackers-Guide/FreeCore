// Chess — full rules, five AI strengths (engine runs in a worker), hot-seat for two, generated tactics
// puzzles with a rating, an analysis board with engine evaluation, PGN import/export, clocks and themes.
import { parseFEN, START, legalMoves, make, unmake, status, san, positionKey, kingSquare, sameMove, LEVELS, VALUE, sqName, sqIndex, toFEN, uci, fromUci, analyse, newClock, tickClock, pressClock, flagResult, TIME_CONTROLS } from "../logic/chess.js";
import { toPGN, parsePGN, validFEN } from "../logic/chess-pgn.js";
import { openingOf, openingForMoves } from "../logic/chess-openings.js";
import { puzzles, pickPuzzle, dailyPuzzle, recordPuzzle, newStats } from "../logic/chess-puzzles.js";
import { text, rr, fillRR, circle, gridCursor, focusRing, particles, TAU } from "../lib/draw.js";
import { dailySeed, todayKey } from "../lib/rng.js";
import { h, dialog, promptDialog, confirmDialog } from "../../core/core.js";

/* ------------------------------------------------------- classic piece art */
// Original vector glyphs in a 100×100 box (base near y = 90).
const GLYPH = {
  P: "M50 17a13 13 0 1 1 0 26a13 13 0 1 1 0-26ZM41 44h18c-1 9 2 18 9 27l2 7H30l2-7c7-9 10-18 9-27Z",
  R: "M28 16h10v8h7v-8h10v8h7v-8h10v20l-6 6v26l5 10H29l5-10V42l-6-6Z",
  N: "M33 78c1-10 6-17 13-22c-6 1-12 4-16 9l-6-5c3-9 8-17 14-23l4-15l8 7c13 1 24 10 27 26c2 9 1 17-1 23Z",
  B: "M50 10a6 6 0 1 1 0 12a6 6 0 1 1 0-12ZM50 22c11 8 18 18 17 29c-1 8-6 13-11 15h-12c-5-2-10-7-11-15c-1-11 6-21 17-29ZM40 66h20l6 12H34Z",
  Q: "M22 26l10 30l8-26l10 24l10-24l8 26l10-30l-4 40l4 12H22l4-12Z",
  K: "M46 6h8v8h8v8h-8v8h-8v-8h-8v-8h8ZM50 30c16 0 26 8 24 22l-6 14l4 12H28l4-12l-6-14c-2-14 8-22 24-22Z",
};
const DECO = { P: "", R: "M34 42h32M35 68h30", N: "M58 34a3 3 0 1 0 0.1 0M48 30c-4 6-6 10-6 16", B: "M44 36l14 14M40 66h20", Q: "M30 66h40", K: "M32 66h36M50 34v28" };
const BALLS = { Q: [[22, 24], [40, 28], [50, 22], [60, 28], [78, 24]] };

/* ---------------------------------------------- flat / minimal piece set */
// A second original set: bold flat silhouettes on a shared rounded plinth, no gradients.
const FLAT = {
  P: "M50 20a12 12 0 1 1 0 24a12 12 0 1 1 0-24ZM40 47h20l7 31H33Z",
  R: "M29 20h11v8h5v-8h10v8h5v-8h11v19l-7 5v34H36V44l-7-5Z",
  N: "M34 78l3-19-11-2-5-10 15-17 5-14 8 10c16 1 25 12 26 27l-3 25Z",
  B: "M50 12a6 6 0 1 1 0 12a6 6 0 1 1 0-12ZM50 25c15 11 18 28 9 40H41c-9-12-6-29 9-40ZM38 66h24l4 12H34Z",
  Q: "M21 30l13 25 2-30 10 26 4-32 4 32 10-26 2 30 13-25-7 48H28Z",
  K: "M46 9h8v8h8v8h-8v9h-8v-9h-8v-8h8ZM29 44c13-8 29-8 42 0l-6 34H35Z",
};
const FLAT_CUT = { N: [[45, 37, 3.2]], B: [], K: [], Q: [], R: [], P: [] }; // eye etc.
const FLAT_LINE = { B: "M44 46l12-10", R: "M36 46h28", K: "M34 60h32", Q: "M30 64h40", P: "", N: "M52 32c-5 8-7 14-6 22" };
const FLAT_BALLS = { Q: [[21, 27], [36, 22], [50, 18], [64, 22], [79, 27]] };

const paths = {};
const P2 = (d) => paths[d] || (paths[d] = new Path2D(d));
// set: "classic" | "flat"; contrast: high-contrast outlines
export function drawPiece(g, p, x, y, size, alpha = 1, set = "classic", contrast = false) {
  const white = p < "a", t = p.toUpperCase();
  g.save();
  g.globalAlpha = alpha;
  g.translate(x - size / 2, y - size / 2);
  g.scale(size / 100, size / 100);
  g.lineJoin = "round"; g.lineCap = "round";
  if (set === "flat") {
    // flat two-tone look: solid colour, darker right half, one uniform outline, no gradients
    const fill = white ? "#fbf8f2" : "#3b3734", shadeC = white ? "#ddd5c6" : "#232020", edge = white ? "#2a2522" : contrast ? "#ffffff" : "#0e0d0c", det = white ? "#8d8272" : "#bdb3a6";
    const body = P2(FLAT[t]);
    const plinth = P2("M27 79h46a4 4 0 0 1 4 4v3a3 3 0 0 1-3 3H26a3 3 0 0 1-3-3v-3a4 4 0 0 1 4-4Z");
    const two = (path) => { g.fillStyle = fill; g.fill(path); g.save(); g.clip(path); g.fillStyle = shadeC; g.fillRect(52, 0, 60, 100); g.restore(); };
    g.strokeStyle = edge; g.lineWidth = contrast ? 7 : 6;
    g.stroke(plinth); g.stroke(body);
    for (const [bx, by] of FLAT_BALLS[t] || []) { g.beginPath(); g.arc(bx, by, 4.5, 0, TAU); g.stroke(); }
    two(plinth); two(body);
    for (const [bx, by] of FLAT_BALLS[t] || []) { const c = new Path2D(); c.arc(bx, by, 4.5, 0, TAU); two(c); }
    for (const [cx, cy, r] of FLAT_CUT[t]) circle(g, cx, cy, r, edge);
    if (FLAT_LINE[t]) { g.strokeStyle = det; g.lineWidth = 3.5; g.stroke(P2(FLAT_LINE[t])); }
    g.restore();
    return;
  }
  const fill = white ? "#f8f2e4" : "#2d2622", edge = white ? "#3a2c1f" : contrast ? "#ffffff" : "#0b0806", line = white ? "#8a7560" : "#8c7d70";
  g.fillStyle = "rgba(0,0,0,.22)"; g.beginPath(); g.ellipse(50, 90, 30, 5, 0, 0, TAU); g.fill();
  g.fillStyle = fill; g.strokeStyle = edge; g.lineWidth = contrast ? 5 : 4;
  rr(g, 24, 78, 52, 11, 5); g.fill(); g.stroke();
  const body = P2(GLYPH[t]);
  const grd = g.createLinearGradient(20, 0, 80, 0);
  grd.addColorStop(0, white ? "#ffffff" : "#4a403a"); grd.addColorStop(1, fill);
  g.fillStyle = grd; g.fill(body); g.stroke(body);
  for (const [bx, by] of BALLS[t] || []) { g.beginPath(); g.arc(bx, by, 5, 0, TAU); g.fillStyle = fill; g.fill(); g.stroke(); }
  if (DECO[t]) { g.strokeStyle = line; g.lineWidth = 3; g.stroke(P2(DECO[t])); }
  g.restore();
}

/* ------------------------------------------------------------ board themes */
const BOARDS = {
  wood: { light: "#ecd9b8", dark: "#a97c55", frame: "#5a3f2a", inner: "#2e1f14", bg0: "#3b2c21", bg1: "#140f0c", ink: "#f3e9dc", muted: "#a8998a", accent: "#ffd66b", last: "rgba(255,214,64,.38)", sel: "rgba(90,200,120,.5)", mark: "rgba(20,60,30,.45)" },
  slate: { light: "#d6dce3", dark: "#6f7f90", frame: "#3a4551", inner: "#1b222a", bg0: "#2b3440", bg1: "#0d1115", ink: "#e9eef3", muted: "#9aa6b2", accent: "#7cc4ff", last: "rgba(120,190,255,.42)", sel: "rgba(255,190,90,.5)", mark: "rgba(15,30,50,.45)" },
  mint: { light: "#eef3e3", dark: "#7aa982", frame: "#3d5b45", inner: "#1d2f22", bg0: "#27392c", bg1: "#0b130d", ink: "#eef5ec", muted: "#9db7a2", accent: "#ffe17a", last: "rgba(255,230,90,.45)", sel: "rgba(60,140,220,.42)", mark: "rgba(20,50,30,.45)" },
  ocean: { light: "#e0ebf4", dark: "#4f7fa9", frame: "#2a4a69", inner: "#132436", bg0: "#1d3348", bg1: "#07111b", ink: "#e6f0f8", muted: "#93aec6", accent: "#ffcf5c", last: "rgba(255,206,80,.45)", sel: "rgba(80,220,170,.45)", mark: "rgba(10,30,60,.45)" },
  contrast: { light: "#ffffff", dark: "#707070", frame: "#000000", inner: "#000000", bg0: "#111111", bg1: "#000000", ink: "#ffffff", muted: "#d0d0d0", accent: "#ffd400", last: "rgba(255,200,0,.6)", sel: "rgba(0,170,255,.6)", mark: "rgba(0,0,0,.6)", contrast: true },
};
const LS_PUZZLE = "freegames.chess.puzzle", LS_LAST = "freegames.chess.lastgame";
const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const fmtClock = (ms) => { const s = Math.max(0, ms) / 1000; if (s < 10) return s.toFixed(1); const t = Math.ceil(s); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };
const START_COUNT = { P: 8, N: 2, B: 2, R: 2, Q: 1 };

/* ----------------------------------------------------------------- game */
export default {
  size: (aspect, ctx) => (aspect >= 1.2 ? [1060, 660] : [640, Math.round(Math.min(ctx && (ctx.mode === "puzzles" || ctx.daily) ? 1090 : 1240, Math.max(1000, 640 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    const MODE = ctx.daily ? "puzzles" : ["ai", "pvp", "puzzles", "analysis"].includes(ctx.mode) ? ctx.mode : "ai";
    const ai = MODE === "ai", pvp = MODE === "pvp", PZ = MODE === "puzzles", AN = MODE === "analysis", PLAY = ai || pvp;
    const opt = (k, d) => { const v = ctx.opt ? ctx.opt(k) : undefined; return v == null ? d : v; };
    const T = BOARDS[opt("board", "wood")] || BOARDS.wood;
    const SET = opt("pieces", "classic") === "flat" ? "flat" : "classic";
    const COORDS = opt("coords", "on") !== "off", LEGAL = opt("legal", "dots");
    const TC = PLAY && TIME_CONTROLS[opt("clock", "none")] ? opt("clock", "none") : "none";
    const level = LEVELS[ctx.diff] || LEVELS[2];
    const big = ctx.bigUI ? 1.1 : 1;

    // geometry
    const Q = wide ? 75 : AN ? 70 : 72, BY = wide ? 30 : 118;
    const BX = wide ? 52 : AN ? 56 : 32;
    const PX = wide ? BX + Q * 8 + 24 : 32, PW = wide ? W - PX - 20 : W - 64;
    const BH = wide ? 52 : 68;
    const EB = wide ? { x: 18, y: BY, w: 20, h: Q * 8 } : { x: 14, y: BY, w: 24, h: Q * 8 };

    // state
    let startFen = START, line = [], ply = 0, s = parseFEN(START), keys = [positionKey(s)], st = status(s, keys);
    let flipped = false, sel = -1, targets = [], drag = null, anim = null, picker = null, thinking = false, reqId = 0, last = null, flash = 0, opening = null;
    let clock = TC !== "none" ? newClock(TC) : null, lowBeep = -1, gameOver = null, restoring = false, msg = null;
    let zone = "board", focusId = null, btns = [], cells = [], listScroll = 0;
    let worker = null, workerOk = typeof Worker !== "undefined", aw = null, awBusy = false, aReq = 0, evalInfo = null, evalShown = 0.5, evalTimer = 0;
    let hasLast = !!lsGet(LS_LAST);
    let pz = null, stats = { ...newStats(), ...(lsGet(LS_PUZZLE) || {}) }, pzBusy = false;
    const fx = particles(ctx.lowFx ? 60 : 220);
    const cur = gridCursor(8, 8, { x: 4, y: 6 });

    const toScreen = (sq) => { let r = sq >> 3, c = sq & 7; if (flipped) { r = 7 - r; c = 7 - c; } return [BX + c * Q, BY + r * Q]; };
    const fromScreen = (x, y) => { let c = Math.floor((x - BX) / Q), r = Math.floor((y - BY) / Q); if (c < 0 || c > 7 || r < 0 || r > 7) return -1; if (flipped) { r = 7 - r; c = 7 - c; } return r * 8 + c; };
    const cursorSq = () => (flipped ? (7 - cur.y) * 8 + (7 - cur.x) : cur.y * 8 + cur.x);
    const setCursorTo = (sq) => { let r = sq >> 3, c = sq & 7; if (flipped) { r = 7 - r; c = 7 - c; } cur.x = c; cur.y = r; };
    const own = (sq) => s.board[sq] && (s.board[sq] < "a" ? "w" : "b") === s.turn;
    const sideName = (c) => (c === "w" ? "White" : "Black");
    const sfx = (n, o) => { if (!restoring) ctx.sfx(n, o); };

    function humanTurn() {
      if (gameOver || anim) return false;
      if (AN) return !st.over;
      if (PZ) return !!pz && pz.state === "play" && !pzBusy && s.turn === pz.side;
      return !st.over && !thinking && (!ai || s.turn === "w");
    }
    function hud() {
      if (PZ) ctx.hud({ Rating: stats.rating, Streak: stats.streak });
      else if (AN) ctx.hud({ Eval: evalText() || "…", Move: Math.ceil(ply / 2) || "—" });
      else ctx.hud({ Turn: st.over || gameOver ? "—" : thinking ? "Thinking…" : ai ? (s.turn === "w" ? "You" : "Computer") : sideName(s.turn), Move: s.full });
    }

    /* ------------------------------------------------------------ positions */
    function rebuild(n) {
      s = parseFEN(startFen); keys = [positionKey(s)];
      opening = startFen === START ? openingOf(s) : null;
      n = Math.max(0, Math.min(n, line.length));
      for (let i = 0; i < n; i++) { make(s, line[i].m); keys.push(positionKey(s)); if (startFen === START && i < 40) opening = openingOf(s) || opening; }
      ply = n;
      last = n ? line[n - 1].m : pz && pz.last ? pz.last : null;
      st = status(s, keys);
      deselect(); picker = null;
      requestEval();
    }
    function setPly(n, animate = false) {
      n = Math.max(0, Math.min(n, line.length));
      if (n === ply) return;
      const step = n === ply + 1 ? line[ply].m : null;
      rebuild(n);
      if (animate && step) anim = { m: step, t: 0 };
      sfx(step ? (step.captured ? "hit" : "place") : "flip");
      hud(); ctx.save(); ctx.dirty();
    }
    function select(sq) { sel = sq; targets = st.moves.filter((m) => m.from === sq); sfx("select"); }
    function deselect() { sel = -1; targets = []; }
    function tryMove(from, to) {
      const ms = st.moves.filter((m) => m.from === from && m.to === to);
      if (!ms.length) return false;
      if (ms.length > 1) { picker = { moves: ms, i: 0, to }; deselect(); return true; }
      userMove(ms[0]);
      return true;
    }
    function userMove(m) {
      if (PZ) return puzzleMove(m);
      play(m);
    }
    function play(m, animate = true) {
      const notation = san(s, m, st.moves);
      const mover = s.turn;
      if (AN && ply < line.length && sameMove(line[ply].m, m)) m = line[ply].m;
      else { line.length = ply; line.push({ m, san: notation }); }
      make(s, m); ply++;
      keys.push(positionKey(s));
      last = m;
      deselect(); picker = null;
      st = status(s, keys);
      if (startFen === START && ply <= 40) opening = openingOf(s) || opening;
      if (clock && line.length > 1) clock = pressClock(clock, mover);
      if (animate && !restoring) anim = { m, t: 0 };
      sfx(m.captured ? "hit" : m.flag === "K" || m.flag === "Q" ? "deal" : "place");
      if (st.check && !st.over) { sfx("flip", { pitch: 0.7 }); flash = 1; }
      if (!restoring) ctx.haptic("tap");
      if (!restoring && ctx.announce) ctx.announce((mover === "w" ? "White " : "Black ") + notation + (st.over ? "" : st.check ? ", check" : ""));
      hud();
      if (!restoring) ctx.save();
      requestEval();
      if (PLAY && st.over) return endGame(st.result, st.reason);
      if (ai && s.turn === "b" && !restoring) think();
    }

    /* -------------------------------------------------------------- engine */
    function getWorker() {
      if (!workerOk) return null;
      try {
        if (!worker) {
          worker = new Worker(new URL("../logic/chess-worker.js", import.meta.url), { type: "module" });
          worker.onerror = () => { workerOk = false; worker = null; if (pending) { const p = pending; pending = null; p.fail(); } };
          worker.onmessage = (e) => { if (pending && e.data.id === pending.id) { const p = pending; pending = null; if (e.data.error) p.fail(); else p.ok(e.data.move); } };
        }
        return worker;
      } catch { workerOk = false; return null; }
    }
    let pending = null;
    // Ask the worker for a move; falls back to the main thread only if workers are unavailable.
    function engineMove(opts, cb) {
      const id = ++reqId, fen = toFEN(s);
      const local = () => ctx.later(() => { if (id !== reqId) return; const r = analyse(s, { depth: Math.min(3, opts.depth), time: Math.min(400, opts.time) }); cb(r.lines[0] ? r.lines[0].move : null, id); }, 60);
      const w = getWorker();
      if (!w) { local(); return; }
      pending = { id, ok: (mv) => cb(mv, id), fail: () => local() };
      w.postMessage({ id, fen, opts });
    }
    function think() {
      thinking = true; hud();
      const t0 = performance.now();
      const time = clock ? Math.min(level.time, Math.max(150, clock.b / 30)) : level.time;
      engineMove({ ...level, time, seed: (ctx.seed + line.length * 7919) >>> 0 }, (mv, id) => {
        ctx.later(() => {
          if (id !== reqId || st.over || gameOver) return;
          thinking = false;
          const m = mv && st.moves.find((x) => sameMove(x, mv));
          play(m || st.moves[0]);
        }, Math.max(0, 350 - (performance.now() - t0)));
      });
    }
    function hint() {
      if (PZ) return puzzleHint();
      if (!humanTurn()) return;
      thinking = true; hud();
      engineMove({ depth: 3, time: 600, random: 0, seed: 1 }, (mv, id) => {
        if (id !== reqId) return;
        thinking = false; hud();
        const m = mv && st.moves.find((x) => sameMove(x, mv));
        if (m) { select(m.from); targets = targets.filter((x) => x.to === m.to); setCursorTo(m.to); ctx.toast(`Try ${san(s, m, st.moves)}`); }
        ctx.dirty();
      });
    }
    // analysis board: evaluation in a separate worker (terminated when a new position comes in mid-search)
    function requestEval() {
      if (!AN || restoring) return;
      clearTimeout(evalTimer);
      evalTimer = ctx.later(() => {
        const fen = toFEN(s);
        if (evalInfo && evalInfo.fen === fen) return;
        evalInfo = { fen, turn: s.turn, depth: 0, lines: [], pending: true };
        if (st.over) { evalInfo.pending = false; hud(); ctx.dirty(); return; }
        const id = ++aReq;
        const onData = (d) => {
          if (d.id !== aReq) return;
          if (d.error) { awBusy = false; return; }
          if (d.lines) evalInfo = { fen, turn: evalInfo.turn, depth: d.depth, lines: d.lines, pending: !d.done };
          if (d.done) awBusy = false;
          hud(); ctx.dirty();
        };
        if (!workerOk) {
          ctx.later(() => { if (id !== aReq) return; const r = analyse(s, { depth: 3, time: 300 }); onData({ id, done: true, depth: r.depth, lines: r.lines.map((l) => ({ uci: uci(l.move), score: l.score, mate: mateOf(l.score), pv: l.pv.slice(0, 8).map(uci) })) }); }, 30);
          return;
        }
        try {
          if (aw && awBusy) { aw.terminate(); aw = null; }
          if (!aw) {
            aw = new Worker(new URL("../logic/chess-worker.js", import.meta.url), { type: "module" });
            aw.onerror = () => { workerOk = false; aw = null; awBusy = false; };
          }
          aw.onmessage = (e) => onData(e.data);
          awBusy = true;
          aw.postMessage({ id, type: "analyse", fen, opts: { depth: 16, time: 1600, multi: 1 } });
        } catch { workerOk = false; }
      }, 140);
    }
    const mateOf = (sc) => (Math.abs(sc) > 99000 ? Math.sign(sc) * Math.ceil((100000 - Math.abs(sc)) / 2) : 0);
    function evalWhite() { // { cp, mate } from White's side, or null
      if (st.over) return st.reason === "checkmate" ? { cp: 0, mate: 0, result: st.result } : { cp: 0, mate: 0, result: "1/2-1/2" };
      if (!evalInfo || evalInfo.fen !== toFEN(s) || !evalInfo.lines.length) return null;
      const l = evalInfo.lines[0], k = evalInfo.turn === "w" ? 1 : -1;
      return { cp: l.score * k, mate: l.mate * k };
    }
    function evalText() {
      const e = evalWhite();
      if (!e) return "";
      if (e.result) return e.result === "1/2-1/2" ? "½–½" : e.result;
      if (e.mate) return (e.mate > 0 ? "M" : "-M") + Math.abs(e.mate);
      const v = e.cp / 100;
      return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1);
    }

    /* ----------------------------------------------------------- game end */
    function endGame(result, reason) {
      if (gameOver) return;
      gameOver = { result, reason };
      reqId++; thinking = false;
      lsSet(LS_LAST, currentPGN()); hasLast = true;
      hud();
      const detail = `${reason[0].toUpperCase() + reason.slice(1)} after ${Math.ceil(line.length / 2)} moves`;
      ctx.later(() => {
        if (result === "1/2-1/2") ctx.end({ title: "Draw", detail });
        else if (ai) {
          const won = result === "1-0";
          if (won && ctx.diff >= 2 && reason === "checkmate") ctx.badge("mate");
          if (won && clock) ctx.badge("clock");
          const how = reason === "checkmate" ? "Checkmate" : reason === "time forfeit" ? "On time" : "By resignation";
          ctx.end({ won, title: won ? `${how}! You win` : `${how}. The computer wins`, detail });
        } else ctx.end({ title: `${result === "1-0" ? "White" : "Black"} wins${reason === "checkmate" ? " by checkmate" : reason === "time forfeit" ? " on time" : " by resignation"}`, detail });
      }, 1100);
    }
    async function resign() {
      if (!PLAY || gameOver || st.over) return;
      const who = ai ? "w" : s.turn;
      if (!(await confirmDialog("Resign?", ai ? "The computer will win this game." : `${sideName(who)} resigns and ${sideName(who === "w" ? "b" : "w")} wins.`, "Resign", true))) return;
      endGame(who === "w" ? "0-1" : "1-0", "resignation");
    }
    async function offerDraw() {
      if (!pvp || gameOver || st.over) return;
      if (await confirmDialog("Draw?", `${sideName(s.turn)} offers a draw. Do both players agree?`, "Agree to draw")) endGame("1/2-1/2", "agreement");
    }
    function currentPGN() {
      const result = gameOver ? gameOver.result : st.over ? st.result : "*";
      const lvl = ai ? `Computer (${ctx.diffName || "Club"})` : "Black";
      const headers = {
        Event: AN ? "Analysis" : PZ ? "Puzzle" : ai ? "Game vs computer" : "Casual game", White: ai ? ctx.profile || "You" : "White", Black: ai ? lvl : "Black",
      };
      if (clock) { const [b, i] = TIME_CONTROLS[TC]; headers.TimeControl = `${b}+${i}`; }
      if (gameOver) headers.Termination = gameOver.reason;
      const op = startFen === START ? openingForMoves(line.map((l) => l.m)) : null;
      if (op) headers.Opening = op;
      return toPGN({ moves: line.map((l) => l.m), fen: startFen, headers, result });
    }

    /* -------------------------------------------------------------- clocks */
    function flag(color) {
      const r = flagResult(s.board, color);
      sfx("error"); ctx.haptic("error");
      endGame(r.result, r.reason);
    }

    /* ------------------------------------------------------------- undo */
    function undo() {
      if (!PLAY || !line.length || anim || gameOver) return;
      reqId++; thinking = false;
      let n = line.length;
      if (ai) { do n--; while (n > 0 && n % 2 === 1); } else n--;
      line.length = n; rebuild(n);
      sfx("flip"); hud(); ctx.save();
    }

    /* ------------------------------------------------------------ puzzles */
    function loadPuzzle(p, daily = false) {
      reqId++;
      pz = { p, k: 0, side: parseFEN(p.fen).turn, state: "play", hinted: 0, failed: false, recorded: false, daily, last: null };
      if (p.last) { const a = sqIndex(p.last.slice(0, 2)), b = sqIndex(p.last.slice(2, 4)); pz.last = { from: a, to: b }; }
      startFen = p.fen; line = []; rebuild(0);
      flipped = pz.side === "b";
      msg = { text: `${sideName(pz.side)} to move: ${p.code[0] === "m" ? p.theme.replace("mate", "Mate") : "find the winning move"}`, color: T.ink };
      pzBusy = false; cur.x = 4; cur.y = 6;
      if (zone === "btn") { zone = "board"; cur.visible = true; }
      hud(); ctx.save(); ctx.dirty();
    }
    function record(solved, assisted) {
      if (pz.recorded) return 0;
      pz.recorded = true;
      const before = stats.rating;
      stats = recordPuzzle(stats, pz.p, { solved, assisted, day: pz.daily ? todayKey() : null });
      lsSet(LS_PUZZLE, stats);
      if (stats.solved >= 10) ctx.badge("puzzler");
      if (stats.streak >= 5) ctx.badge("streak");
      hud();
      return stats.rating - before;
    }
    function puzzleMove(m) {
      const exp = pz.p.line[pz.k];
      const u = make(s, m); const mate = status(s).reason === "checkmate";
      unmake(s, m, u);
      const correct = uci(m) === exp || mate;
      play(m);
      if (correct) {
        pz.k++;
        if (mate || pz.k >= pz.p.line.length) return puzzleSolved();
        sfx("coin");
        msg = { text: "Good move! Keep going…", color: ctx.pal.good };
        pzBusy = true;
        ctx.later(() => {
          const reply = fromUci(s, pz.p.line[pz.k], st.moves);
          if (reply) play(reply);
          pz.k++; pzBusy = false;
          if (pz.k >= pz.p.line.length) puzzleSolved();
          ctx.dirty();
        }, 520);
      } else {
        pz.failed = true;
        const d = record(false, false);
        msg = { text: `Not the best move${d ? ` (${d})` : ""}. Try again!`, color: ctx.pal.bad };
        ctx.haptic("error");
        pzBusy = true;
        ctx.later(() => { sfx("error"); line.length = ply - 1; rebuild(ply - 1); pzBusy = false; ctx.dirty(); }, 650);
      }
    }
    function puzzleSolved() {
      pz.state = "solved";
      const d = pz.failed ? 0 : record(true, pz.hinted > 0);
      msg = { text: pz.failed ? "Solved, after a slip." : pz.hinted ? "Solved with a hint." : `Solved! ${d >= 0 ? "+" : ""}${d} · ${pz.p.theme}`, color: ctx.pal.good };
      sfx("win"); ctx.haptic("success");
      const [x, y] = toScreen(last ? last.to : 0);
      fx.burst(x + Q / 2, y + Q / 2, { n: ctx.lowFx ? 12 : 40, color: ["#ffd66b", "#7cf29a", "#7cc4ff", "#ff8fb1"], speed: 260, life: 0.9, size: 6, gravity: 300 });
      if (pz.daily) { ctx.badge("daily"); ctx.later(() => ctx.end({ won: !pz.failed, title: pz.failed ? "Daily puzzle done" : "Daily puzzle solved!", detail: `${pz.p.theme} · puzzle rating ${pz.p.rating} · your rating ${stats.rating}` }), 1400); }
      focusId = "next";
      hud(); ctx.dirty();
    }
    function puzzleHint() {
      if (!pz || pz.state !== "play" || pzBusy || s.turn !== pz.side) return;
      const m = fromUci(s, pz.p.line[pz.k], st.moves);
      if (!m) return;
      pz.hinted++;
      if (!pz.recorded) msg = { text: pz.hinted > 1 ? "Hint: move here." : "Hint: this piece moves.", color: T.accent };
      pz.hintSq = m.from;
      select(m.from);
      if (pz.hinted > 1) { targets = targets.filter((x) => x.to === m.to); pz.hintTo = m.to; }
      setCursorTo(pz.hinted > 1 ? m.to : m.from);
      ctx.dirty();
    }
    function showSolution() {
      if (!pz || pz.state !== "play" || pzBusy) return;
      record(false, true);
      pz.state = "shown"; pzBusy = true;
      msg = { text: `Solution: ${pz.p.theme}`, color: T.accent };
      const step = () => {
        if (pz.k >= pz.p.line.length) { pzBusy = false; focusId = "next"; if (pz.daily) ctx.later(() => ctx.end({ won: false, title: "Daily puzzle", detail: "Solution shown · " + pz.p.theme }), 1400); ctx.dirty(); return; }
        const m = fromUci(s, pz.p.line[pz.k], st.moves);
        if (m) play(m);
        pz.k++;
        ctx.later(step, 750);
      };
      ctx.later(step, 200);
    }
    function nextPuzzle() { if (pzBusy) return; loadPuzzle(pickPuzzle(stats.rating, stats.done, ctx.rng, pz ? pz.p.id : -1)); sfx("deal"); }
    function dailyBtn() { if (pzBusy) return; loadPuzzle(dailyPuzzle(dailySeed("chess")), false); msg = { ...msg, text: "Puzzle of the day · " + msg.text }; }

    /* ------------------------------------------------------ import / export */
    async function copyText(t, what) {
      try { await navigator.clipboard.writeText(t); ctx.toast(what + " copied"); }
      catch { promptDialog("Copy " + what, { value: t, okLabel: "Done" }); }
    }
    function exportDialog() {
      const pgn = currentPGN(), fen = toFEN(s);
      const ta = h("textarea.input", { readOnly: true, rows: 8, "aria-label": "PGN", style: { width: "100%", fontFamily: "ui-monospace, monospace", fontSize: "13px", minHeight: "9em" } });
      ta.value = pgn;
      const fi = h("input.input", { readOnly: true, "aria-label": "FEN", style: { width: "100%", fontFamily: "ui-monospace, monospace", fontSize: "13px" } });
      fi.value = fen;
      dialog({ title: "Export game", body: h("div.stack", h("span.small.muted", "PGN (moves and game details)"), ta, h("span.small.muted", "FEN (this position)"), fi),
        actions: [{ label: "Copy PGN", value: "pgn", primary: true }, { label: "Copy FEN", value: "fen" }, { label: "Share", value: "share" }, { label: "Close", value: null }],
        onOpen: (boxEl) => { ta.scrollTop = 0; const pb = boxEl.querySelector(".btn.primary"); if (pb) pb.focus(); } })
        .then(async (v) => {
          if (v === "pgn") copyText(pgn, "PGN");
          else if (v === "fen") copyText(fen, "FEN");
          else if (v === "share") { if (navigator.share) { try { await navigator.share({ title: "Chess game", text: pgn }); } catch {} } else copyText(pgn, "PGN"); }
        });
    }
    function loadGame(text, quiet = false) {
      const t = String(text || "").trim();
      if (!t) return false;
      // pasted text, or a "last game" from a restored backup: a very long one would freeze the replay
      if (t.length > 100000) { if (!quiet) ctx.toast("That game is too long to import"); return false; }
      if (validFEN(t)) { startFen = t; line = []; rebuild(0); if (!quiet) ctx.toast("Position loaded"); ctx.save(); hud(); return true; }
      const r = parsePGN(t);
      if (r.error && !r.moves.length) { ctx.toast(r.error); sfx("error"); return false; }
      startFen = r.fen; line = r.moves.map((m, i) => ({ m, san: r.sans[i] }));
      rebuild(0);
      if (!quiet) ctx.toast(r.error ? `Loaded ${line.length} moves. ${r.error}` : `Loaded ${line.length} moves: step through with the arrows`);
      sfx("deal"); ctx.save(); hud(); ctx.dirty();
      return true;
    }
    async function importDialog() {
      const t = await promptDialog("Import PGN or FEN", { label: "Paste a game (PGN) or a position (FEN)", placeholder: "1. e4 e5 2. Nf3 Nc6 …", okLabel: "Import" });
      if (t != null) loadGame(t);
    }
    function loadLast() { const p = lsGet(LS_LAST); if (p) loadGame(p); else ctx.toast("No finished game yet"); }

    /* ------------------------------------------------------------ actions */
    function act() { // "A" on the cursor square
      if (picker) { userMove(picker.moves[picker.i]); return; }
      if (!humanTurn()) return;
      const sq = cursorSq();
      if (sel >= 0 && targets.some((m) => m.to === sq)) { tryMove(sel, sq); return; }
      if (own(sq)) { if (sel === sq) deselect(); else select(sq); }
      else if (sel >= 0) { deselect(); sfx("error"); }
    }
    const flip = () => { flipped = !flipped; ctx.save(); sfx("flip"); ctx.dirty(); };

    /* ------------------------------------------------------ restore saved */
    if (PZ) {
      const ps = puzzles();
      if (ctx.daily) loadPuzzle(dailyPuzzle(ctx.seed), true);
      else if (saved && saved.pid != null && ps[saved.pid]) loadPuzzle(ps[saved.pid]);
      else loadPuzzle(pickPuzzle(stats.rating, stats.done, ctx.rng));
      if (saved && saved.flipped != null && !ctx.daily) flipped = !!saved.flipped;
    } else if (AN) {
      if (saved && saved.fen) {
        startFen = validFEN(saved.fen) ? saved.fen : START;
        const s0 = parseFEN(startFen);
        for (const mv of saved.moves || []) { const legal = legalMoves(s0); const m = legal.find((x) => sameMove(x, mv)); if (!m) break; line.push({ m, san: san(s0, m, legal) }); make(s0, m); }
        flipped = !!saved.flipped;
        rebuild(saved.ply ?? line.length);
      } else rebuild(0);
    } else if (saved) {
      flipped = !!saved.flipped;
      restoring = true;
      for (const mv of saved.moves || []) { const m = st.moves.find((x) => sameMove(x, mv)); if (!m) break; play(m, false); }
      restoring = false;
      if (saved.clock && clock) clock = { ...clock, ...saved.clock };
      last = line.length ? line[line.length - 1].m : null;
      if (st.over) endGame(st.result, st.reason);
      else if (ai && s.turn === "b" && !thinking) think();
    }
    hud();

    /* ----------------------------------------------------------- buttons */
    function buttonDefs() {
      if (PZ) return [
        [{ id: "hint", label: "Hint", key: "H", fn: hint, on: pz && pz.state === "play" && !pzBusy }, { id: "sol", label: "Solution", fn: showSolution, on: pz && pz.state === "play" && !pzBusy }, { id: "next", label: "Next", key: "N", fn: nextPuzzle, on: !pzBusy, hot: pz && pz.state !== "play" }],
        [{ id: "daily", label: stats.daily && stats.daily.day === todayKey() && stats.daily.solved ? "Daily ✓" : "Daily", fn: dailyBtn, on: !pzBusy && !ctx.daily }, { id: "flip", label: "Flip", key: "F", fn: flip }, { id: "export", label: "FEN / PGN", fn: exportDialog }],
      ];
      if (AN) return [
        [{ id: "first", icon: "first", fn: () => setPly(0), on: ply > 0 }, { id: "prev", icon: "prev", fn: () => setPly(ply - 1), on: ply > 0 }, { id: "nextm", icon: "next", fn: () => setPly(ply + 1, true), on: ply < line.length }, { id: "lastm", icon: "last", fn: () => setPly(line.length), on: ply < line.length }],
        [{ id: "import", label: "Import", key: "I", fn: importDialog }, { id: "export", label: "Export", key: "E", fn: exportDialog }, { id: "flip", label: "Flip", key: "F", fn: flip }, { id: "lastgame", label: "Last game", fn: loadLast, on: hasLast }],
      ];
      const live = !gameOver && !st.over;
      return [
        [{ id: "undo", label: "Undo", key: "U", fn: undo, on: line.length > 0 && !anim && live }, { id: "flip", label: "Flip", key: "F", fn: flip }, ai ? { id: "hint", label: "Hint", key: "H", fn: hint, on: live && humanTurn() } : { id: "draw", label: "Draw", fn: offerDraw, on: live && line.length > 0 }],
        [{ id: "resign", label: "Resign", fn: resign, on: live && line.length > 0 }, { id: "export", label: "PGN / FEN", key: "E", fn: exportDialog }],
      ];
    }

    /* ------------------------------------------------------------ layout */
    function layout() {
      const L = {};
      const hasBottom = PLAY || PZ;
      const topH = AN ? 86 : PZ ? 74 : 64;
      if (wide) {
        L.top = { x: PX, y: BY - 12, w: PW, h: topH };
        L.bottom = hasBottom ? { x: PX, y: BY + Q * 8 + 12 - 64, w: PW, h: 64 } : null;
        const end = L.bottom ? L.bottom.y - 10 : BY + Q * 8 + 12;
        L.rows = [end - BH * 2 - 8, end - BH];
        L.caption = { x: PX + PW / 2, y: L.top.y + L.top.h + 17, w: PW };
        L.list = { x: PX, y: L.caption.y + 15, w: PW, h: L.rows[0] - 10 - (L.caption.y + 15) };
      } else {
        L.top = { x: PX, y: 14, w: PW, h: AN ? 86 : 70 };
        L.caption = { x: W / 2, y: BY - 16, w: PW };
        if (AN) L.caption.y = BY - 14;
        L.bottom = hasBottom ? { x: PX, y: BY + Q * 8 + 12, w: PW, h: 64 } : null;
        L.rows = [H - 2 * BH - 14, H - BH - 8];
        const ly = L.bottom ? L.bottom.y + L.bottom.h + 10 : BY + Q * 8 + 12;
        L.list = { x: PX, y: ly, w: PW, h: L.rows[0] - 10 - ly };
      }
      if (AN && !wide) { L.top.y = 10; L.top.h = 78; }
      return L;
    }
    function buildButtons(L) {
      const out = [];
      buttonDefs().forEach((row, ri) => {
        const n = row.length, gap = 8, bw = (PW - gap * (n - 1)) / n;
        row.forEach((b, i) => out.push({ ...b, on: b.on !== false, x: PX + i * (bw + gap), y: L.rows[ri], w: bw, h: BH }));
      });
      return out;
    }
    function refreshButtons() { btns = buildButtons(layout()); if (zone === "btn" && !btns.some((b) => b.id === focusId && b.on)) { const f = btns.find((b) => b.on); focusId = f ? f.id : null; if (!f) zone = "board"; } }
    function navButtons(dir) {
      refreshButtons();
      const curB = btns.find((b) => b.id === focusId) || btns[0];
      const cx = curB.x + curB.w / 2, cy = curB.y + curB.h / 2;
      let best = null, bd = Infinity;
      for (const b of btns) {
        if (b === curB || !b.on) continue;
        const dx = b.x + b.w / 2 - cx, dy = b.y + b.h / 2 - cy;
        const ok = dir === "left" ? dx < -4 : dir === "right" ? dx > 4 : dir === "up" ? dy < -4 : dy > 4;
        if (!ok) continue;
        const horiz = dir === "left" || dir === "right";
        const d = (horiz ? Math.abs(dx) : Math.abs(dy)) + (horiz ? Math.abs(dy) : Math.abs(dx)) * 2.5;
        if (d < bd) { bd = d; best = b; }
      }
      if (best) { focusId = best.id; sfx("move"); }
      else if (dir === (wide ? "left" : "up")) { zone = "board"; cur.visible = true; sfx("move"); }
    }
    function enterButtons() {
      refreshButtons();
      const [x, y] = toScreen(cursorSq());
      let best = null, bd = Infinity;
      for (const b of btns) { if (!b.on) continue; const d = wide ? Math.abs(b.y + b.h / 2 - (y + Q / 2)) + Math.abs(b.x - PX) * 0.1 : Math.abs(b.x + b.w / 2 - (x + Q / 2)) + (b.y - BY) * 0.01; if (d < bd) { bd = d; best = b; } }
      const hot = btns.find((b) => b.hot && b.on);
      if (hot) best = hot;
      if (best) { zone = "btn"; focusId = best.id; sfx("move"); }
    }
    function pressButton(b) { if (b && b.on) { sfx("click"); b.fn(); refreshButtons(); ctx.dirty(); } }

    /* ------------------------------------------------------------ instance */
    return {
      get animating() { return !!anim || !!drag || cur.visible || zone === "btn" || thinking || !!picker || flash > 0 || fx.list.length > 0 || (!!clock && !gameOver && line.length > 0) || (AN && (!evalInfo || evalInfo.pending || Math.abs(evalShown - evalTarget()) > 0.002)) || pzBusy || (pz && pz.hintSq != null && pz.state === "play"); },
      update(dt) {
        if (anim) { anim.t += dt / 0.18; if (anim.t >= 1) { anim = null; ctx.dirty(); } }
        if (flash > 0) { flash = Math.max(0, flash - dt * 1.2); if (!flash) ctx.dirty(); }
        fx.update(dt);
        if (AN) evalShown += (evalTarget() - evalShown) * Math.min(1, dt * 6);
        if (clock && !gameOver && !st.over && line.length > 0) {
          const side = s.turn, r = tickClock(clock, side, dt * 1000);
          clock = r.clock;
          const human = pvp || side === "w";
          const secs = Math.ceil(clock[side] / 1000);
          if (human && secs <= 10 && secs !== lowBeep && clock[side] > 0) { lowBeep = secs; ctx.sfx("tick", { pitch: secs <= 5 ? 1.3 : 1 }); if (secs === 10) ctx.haptic("tap"); }
          if (r.flagged) flag(side);
        }
      },
      button(b, p, repeat) {
        if (picker) {
          if (b === "left" || b === "up") picker.i = (picker.i + picker.moves.length - 1) % picker.moves.length;
          else if (b === "right" || b === "down") picker.i = (picker.i + 1) % picker.moves.length;
          else if (b === "a" && !repeat) userMove(picker.moves[picker.i]);
          else if (b === "b" && !repeat) picker = null;
          sfx("move");
          return;
        }
        const dirs = ["up", "down", "left", "right"];
        if (zone === "btn") {
          if (dirs.includes(b)) navButtons(b);
          else if (b === "a" && !repeat) pressButton(btns.find((x) => x.id === focusId));
          else if (b === "b" && !repeat) { zone = "board"; cur.visible = true; }
          else if (b === "c" && !repeat) flip();
          return;
        }
        if (dirs.includes(b)) {
          if (AN && !cur.visible && (b === "left" || b === "right")) { setPly(ply + (b === "left" ? -1 : 1), b === "right"); return; }
          if (!cur.visible) { cur.visible = true; if (sel >= 0) setCursorTo(sel); sfx("move"); return; }
          if ((wide && b === "right" && cur.x === 7) || (!wide && b === "down" && cur.y === 7)) { enterButtons(); return; }
          cur.move(b);
          sfx("move");
        } else if (b === "a" && !repeat) { if (!cur.visible) { cur.visible = true; return; } act(); }
        else if (b === "b" && !repeat) {
          if (sel >= 0) deselect();
          else if (AN && cur.visible) cur.visible = false;
          else if (PLAY) undo();
          else if (PZ) hint();
        } else if (b === "c" && !repeat) flip();
      },
      key(e) {
        const k = e.key;
        const lk = k.length === 1 ? k.toLowerCase() : k;
        if (lk === "f") { flip(); return true; }
        if (PLAY && (lk === "u" || (lk === "z" && (e.ctrlKey || e.metaKey)))) { undo(); return true; }
        if ((ai || PZ) && lk === "h") { hint(); return true; }
        if (PZ && lk === "n") { nextPuzzle(); return true; }
        if (lk === "e") { exportDialog(); return true; }
        if (AN) {
          if (lk === "i") { importDialog(); return true; }
          if (k === "," || k === "PageUp") { setPly(ply - 1); return true; }
          if (k === "." || k === "PageDown") { setPly(ply + 1, true); return true; }
          if (k === "Home") { setPly(0); return true; }
          if (k === "End") { setPly(line.length); return true; }
        }
        return false;
      },
      pointer(type, x, y) {
        if (picker) {
          if (type === "down") picker.armed = true; // the tap that opened the picker doesn't close it
          if (type !== "up" || !picker.armed) return;
          const i = pickerHit(x, y);
          if (i >= 0) userMove(picker.moves[i]); else picker = null;
          return;
        }
        if (type === "up") {
          const b = btns.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
          if (b && !drag) { zone = "board"; pressButton(b); return; }
          const c = cells.find((c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
          if (c && !drag && AN) { setPly(c.ply); return; }
        }
        const sq = fromScreen(x, y);
        if (type === "down") {
          cur.visible = false; zone = "board";
          if (!humanTurn() || sq < 0) return;
          if (sel >= 0 && targets.some((m) => m.to === sq)) { tryMove(sel, sq); return; }
          if (own(sq)) { if (sel !== sq) select(sq); drag = { from: sq, x, y }; }
          else deselect();
        } else if (type === "move" && drag) {
          drag.x = x; drag.y = y;
        } else if (type === "up" && drag) {
          const from = drag.from; drag = null;
          if (sq >= 0 && sq !== from && !tryMove(from, sq)) sfx("error");
        }
      },
      serialize: () => (PZ ? { pid: pz ? pz.p.id : null, flipped }
        : AN ? { fen: startFen, moves: line.map((l) => ({ from: l.m.from, to: l.m.to, promo: l.m.promo || null })), ply, flipped }
        : { moves: line.map((l) => ({ from: l.m.from, to: l.m.to, promo: l.m.promo || null })), flipped, clock, tc: TC }),
      destroy() { reqId++; aReq++; if (worker) worker.terminate(); if (aw) aw.terminate(); },
      draw(g) { drawAll(g); },
      // test hooks (used by the browser checks; harmless in play)
      get _s() { return { zone, focusId, fen: toFEN(s), ply, line: line.map((l) => l.san), pz: pz && { id: pz.p.id, k: pz.k, state: pz.state, line: pz.p.line }, stats, evalInfo, clock, gameOver, mode: MODE, opening }; },
      _load: (t) => loadGame(t, true),
    };

    function evalTarget() {
      const e = evalWhite();
      if (!e) return evalShown;
      if (e.result) return e.result === "1-0" ? 1 : e.result === "0-1" ? 0 : 0.5;
      if (e.mate) return e.mate > 0 ? 1 : 0;
      return Math.max(0.03, Math.min(0.97, 1 / (1 + Math.exp(-e.cp / 280))));
    }

    /* --------------------------------------------------------------- draw */
    function pickerRect() {
      const [x, y] = toScreen(picker.to);
      const n = picker.moves.length, w = Q * 1.05 * n + 16, hh = Q * 1.25;
      const px = Math.min(Math.max(BX, x + Q / 2 - w / 2), BX + Q * 8 - w);
      const py = Math.min(Math.max(BY, y + (y < BY + Q * 4 ? Q : -hh)), BY + Q * 8 - hh);
      return { px, py, w, h: hh };
    }
    function pickerHit(x, y) {
      const { px, py, h: hh } = pickerRect();
      if (y < py || y > py + hh) return -1;
      const i = Math.floor((x - px - 8) / (Q * 1.05));
      return i >= 0 && i < picker.moves.length ? i : -1;
    }

    function drawAll(g) {
      const t = performance.now() / 1000;
      const L = layout();
      btns = buildButtons(L);
      if (zone === "btn" && !btns.some((b) => b.id === focusId && b.on)) refreshButtons();
      const bgr = g.createRadialGradient(W / 2, H / 3, 50, W / 2, H / 2, Math.max(W, H));
      bgr.addColorStop(0, T.bg0); bgr.addColorStop(1, T.bg1);
      g.fillStyle = bgr; g.fillRect(0, 0, W, H);
      // frame
      fillRR(g, BX - 12, BY - 12, Q * 8 + 24, Q * 8 + 24, 12, T.frame);
      fillRR(g, BX - 4, BY - 4, Q * 8 + 8, Q * 8 + 8, 6, T.inner);
      const lastSq = last ? [last.from, last.to] : [];
      for (let sq = 0; sq < 64; sq++) {
        const [x, y] = toScreen(sq);
        const light = ((sq >> 3) + (sq & 7)) % 2 === 0;
        g.fillStyle = light ? T.light : T.dark; g.fillRect(x, y, Q, Q);
        if (lastSq.includes(sq)) { g.fillStyle = T.last; g.fillRect(x, y, Q, Q); }
        if (sq === sel) { g.fillStyle = T.sel; g.fillRect(x, y, Q, Q); }
        if (LEGAL === "squares" && targets.some((m) => m.to === sq)) { g.fillStyle = T.sel; g.globalAlpha = 0.55; g.fillRect(x, y, Q, Q); g.globalAlpha = 1; }
      }
      if (st.check) {
        const [x, y] = toScreen(kingSquare(s.board, s.turn));
        const gr = g.createRadialGradient(x + Q / 2, y + Q / 2, 4, x + Q / 2, y + Q / 2, Q * 0.7);
        gr.addColorStop(0, `rgba(255,40,40,${0.75 + flash * 0.25})`); gr.addColorStop(1, "rgba(255,40,40,0)");
        g.fillStyle = gr; g.fillRect(x, y, Q, Q);
      }
      // coordinates
      if (COORDS) for (let i = 0; i < 8; i++) {
        const file = flipped ? 7 - i : i, rank = flipped ? i + 1 : 8 - i;
        text(g, "abcdefgh"[file], BX + i * Q + Q - 7, BY + Q * 8 - 9, { size: 12, color: i % 2 ? T.dark : T.light, weight: 800 });
        text(g, String(rank), BX + 7, BY + i * Q + 10, { size: 12, color: i % 2 ? T.light : T.dark, weight: 800 });
      }
      // pieces
      const hide = new Set();
      if (anim) hide.add(anim.m.to);
      if (drag) hide.add(drag.from);
      const PS = Q * 0.92;
      for (let sq = 0; sq < 64; sq++) {
        const p = s.board[sq];
        if (!p || hide.has(sq)) continue;
        const [x, y] = toScreen(sq);
        drawPiece(g, p, x + Q / 2, y + Q / 2, PS, 1, SET, T.contrast);
      }
      if (drag) { const [x, y] = toScreen(drag.from); drawPiece(g, s.board[drag.from], x + Q / 2, y + Q / 2, PS, 0.35, SET, T.contrast); }
      if (LEGAL === "dots") for (const m of targets) {
        const [x, y] = toScreen(m.to);
        if (s.board[m.to] || m.flag === "ep") { g.strokeStyle = T.mark; g.lineWidth = 6; g.beginPath(); g.arc(x + Q / 2, y + Q / 2, Q * 0.42, 0, TAU); g.stroke(); }
        else circle(g, x + Q / 2, y + Q / 2, Q * 0.15, T.mark);
      }
      // puzzle hint ring
      if (PZ && pz && pz.hintSq != null && pz.state === "play" && s.turn === pz.side) {
        const [x, y] = toScreen(pz.hintSq);
        g.save(); g.strokeStyle = T.accent; g.lineWidth = 4 + Math.sin(t * 6) * 1.5; g.globalAlpha = 0.9; rr(g, x + 4, y + 4, Q - 8, Q - 8, 10).stroke(); g.restore();
      }
      if (anim) {
        const [x0, y0] = toScreen(anim.m.from), [x1, y1] = toScreen(anim.m.to);
        const k = 1 - Math.pow(1 - Math.min(1, anim.t), 3);
        drawPiece(g, anim.m.promo || anim.m.piece, x0 + (x1 - x0) * k + Q / 2, y0 + (y1 - y0) * k + Q / 2, PS, 1, SET, T.contrast);
      }
      // best-move arrow (analysis)
      if (AN && evalInfo && evalInfo.fen === toFEN(s) && evalInfo.lines[0] && !anim) {
        const u = evalInfo.lines[0].uci;
        arrow(g, sqIndex(u.slice(0, 2)), sqIndex(u.slice(2, 4)), "rgba(40,180,110,.78)");
      }
      if (PZ && pz && pz.hintTo != null && pz.state === "play" && s.turn === pz.side && sel === pz.hintSq) arrow(g, pz.hintSq, pz.hintTo, "rgba(255,200,60,.8)");
      if (drag) drawPiece(g, s.board[drag.from], drag.x, drag.y, Q * 1.05, 1, SET, T.contrast);
      if (cur.visible && !picker && zone === "board") { const [x, y] = toScreen(cursorSq()); focusRing(g, x + 3, y + 3, Q - 6, Q - 6, "#2f6fed", t, 6); }
      if (picker) {
        const { px, py, w, h: hh } = pickerRect();
        g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(BX, BY, Q * 8, Q * 8);
        fillRR(g, px, py, w, hh, 14, "#fbf6ec");
        picker.moves.forEach((m, i) => {
          const x = px + 8 + i * Q * 1.05;
          if (i === picker.i) fillRR(g, x, py + 6, Q, hh - 12, 10, "rgba(47,111,237,.25)");
          drawPiece(g, m.promo, x + Q / 2, py + hh / 2, Q * 0.9, 1, SET);
        });
        text(g, "Promote to", px + w / 2, py - 14, { size: 16, color: "#fff" });
      }
      if (AN) drawEvalBar(g);
      fx.draw(g);
      drawPanel(g, L, t);
    }

    function arrow(g, from, to, color) {
      const [x0, y0] = toScreen(from), [x1, y1] = toScreen(to);
      const ax = x0 + Q / 2, ay = y0 + Q / 2, bx = x1 + Q / 2, by = y1 + Q / 2;
      const ang = Math.atan2(by - ay, bx - ax), len = Math.hypot(bx - ax, by - ay) - Q * 0.18;
      g.save(); g.translate(ax, ay); g.rotate(ang);
      g.fillStyle = color;
      const sw = Q * 0.13, hw = Q * 0.3, hl = Q * 0.36;
      g.beginPath(); g.moveTo(Q * 0.1, -sw / 2); g.lineTo(len - hl, -sw / 2); g.lineTo(len - hl, -hw / 2 * 1.3); g.lineTo(len, 0); g.lineTo(len - hl, hw / 2 * 1.3); g.lineTo(len - hl, sw / 2); g.lineTo(Q * 0.1, sw / 2); g.closePath(); g.fill();
      g.restore();
    }

    function drawEvalBar(g) {
      const { x, y, w, h: hh } = EB;
      fillRR(g, x - 2, y - 2, w + 4, hh + 4, 7, "#0b0b0b");
      fillRR(g, x, y, w, hh, 5, "#2a2a2a");
      const wf = Math.max(0, Math.min(1, evalShown)), wh = hh * wf;
      g.save(); rr(g, x, y, w, hh, 5); g.clip();
      g.fillStyle = "#f2f0ea";
      if (!flipped) g.fillRect(x, y + hh - wh, w, wh); else g.fillRect(x, y, w, wh);
      g.fillStyle = "rgba(255,80,80,.7)"; g.fillRect(x, y + hh / 2 - 1, w, 2);
      g.restore();
      const label = evalText();
      if (label) {
        const whiteAhead = evalShown >= 0.5;
        const atBottom = whiteAhead !== flipped;
        text(g, label.replace("+", ""), x + w / 2, atBottom ? y + hh - 12 : y + 12, { size: label.length > 3 ? 9 : 11, color: whiteAhead ? "#222" : "#eee", weight: 800 });
      }
    }

    function box(g, r, on) { fillRR(g, r.x, r.y, r.w, r.h, 12, on ? "rgba(255,255,255,.13)" : "rgba(255,255,255,.06)"); }
    function material() { // white minus black, in pawns; captured lists
      let wv = 0, bv = 0;
      const cnt = { w: { P: 0, N: 0, B: 0, R: 0, Q: 0 }, b: { P: 0, N: 0, B: 0, R: 0, Q: 0 } };
      for (const p of s.board) { if (!p || p === "K" || p === "k") continue; const t = p.toUpperCase(), c = p < "a" ? "w" : "b"; cnt[c][t]++; if (c === "w") wv += VALUE[t]; else bv += VALUE[t]; }
      const lost = (c) => { const out = []; for (const t of ["Q", "R", "B", "N", "P"]) for (let i = cnt[c][t]; i < START_COUNT[t]; i++) out.push(c === "w" ? t : t.toLowerCase()); return out; };
      return { diff: Math.round((wv - bv) / 100), lostW: lost("w"), lostB: lost("b") };
    }
    function playerBox(g, r, color, label, isTurn) {
      box(g, r, isTurn && !gameOver && !st.over);
      circle(g, r.x + 22, r.y + 22, 9, color === "w" ? "#f8f2e4" : "#2d2622");
      g.strokeStyle = "#8a7560"; g.lineWidth = 2; g.beginPath(); g.arc(r.x + 22, r.y + 22, 9, 0, TAU); g.stroke();
      text(g, label, r.x + 40, r.y + 22, { size: 17 * big, color: T.ink, align: "left" });
      let right = r.x + r.w - 12;
      if (clock) {
        const ms = clock[color], low = ms < 10000, active = isTurn && !gameOver && !st.over && line.length > 0;
        const cw = 92;
        fillRR(g, right - cw + 4, r.y + 8, cw, 48, 10, active ? (low ? `rgba(229,72,77,${0.55 + 0.3 * Math.sin(performance.now() / 120)})` : "rgba(255,255,255,.92)") : "rgba(0,0,0,.35)");
        text(g, fmtClock(ms), right - cw / 2 + 4, r.y + 33, { size: 24 * big, color: active ? (low ? "#fff" : "#111") : low ? "#ff8a8a" : T.ink, weight: 800 });
        right -= cw + 6;
      }
      if (isTurn && !st.over && !gameOver) text(g, thinking && ai && color === "b" ? "thinking…" : "to move", right, r.y + 22, { size: 13, color: T.accent, align: "right", weight: 600 });
      const m = material();
      const caps = color === "w" ? m.lostB : m.lostW;
      caps.slice(0, 15).forEach((p, i) => drawPiece(g, p, r.x + 18 + i * 15, r.y + 48, 24, 1, SET));
      const adv = color === "w" ? m.diff : -m.diff;
      if (adv > 0) text(g, "+" + adv, r.x + 28 + Math.min(15, caps.length) * 15, r.y + 48, { size: 13, color: T.muted, align: "left" });
    }
    function caption(g, L, str, color = T.muted) {
      if (!str) return;
      g.font = `600 ${14 * big}px system-ui, sans-serif`;
      let t2 = str;
      while (g.measureText(t2).width > L.caption.w - 10 && t2.length > 4) t2 = t2.slice(0, -2);
      if (t2 !== str) t2 = t2.slice(0, -1) + "…";
      text(g, t2, L.caption.x, L.caption.y, { size: 14 * big, color, weight: 600 });
    }
    function moveList(g, r) {
      cells = [];
      if (r.h < 30) return;
      fillRR(g, r.x, r.y, r.w, r.h, 12, "rgba(0,0,0,.25)");
      const rows = [];
      const s0 = parseFEN(startFen), blackFirst = s0.turn === "b";
      const items = line.map((l, i) => ({ san: l.san, ply: i + 1 }));
      if (blackFirst) items.unshift(null);
      for (let i = 0; i < items.length; i += 2) rows.push([s0.full + i / 2, items[i], items[i + 1]]);
      const lineH = 26, maxRows = Math.max(1, Math.floor((r.h - 12) / lineH));
      let start = Math.max(0, rows.length - maxRows);
      if (AN) { const curRow = Math.floor((ply - 1 + (blackFirst ? 1 : 0)) / 2); start = Math.max(0, Math.min(rows.length - maxRows, curRow - Math.floor(maxRows / 2))); }
      if (!rows.length) {
        const hint0 = AN ? "Play moves for both sides, or import a game" : ai ? "You play White. Good luck!" : pvp ? "White to start" : "";
        text(g, hint0, r.x + r.w / 2, r.y + r.h / 2, { size: 15, color: T.muted, weight: 600 });
        return;
      }
      const colW = Math.min(130, (r.w - 70) / 2);
      rows.slice(start, start + maxRows).forEach((row, i) => {
        const y = r.y + 8 + i * lineH;
        text(g, row[0] + ".", r.x + 14, y + lineH / 2, { size: 15, color: T.muted, align: "left", weight: 600 });
        [row[1], row[2]].forEach((it, j) => {
          if (!it) return;
          const x = r.x + 56 + j * colW;
          const curP = (AN || PZ) && it.ply === ply;
          if (curP) fillRR(g, x - 6, y + 2, colW - 6, lineH - 4, 6, "rgba(255,255,255,.18)");
          text(g, it.san, x, y + lineH / 2, { size: 16, color: it.ply > ply ? T.muted : T.ink, align: "left", weight: 700 });
          cells.push({ x: x - 6, y, w: colW - 6, h: lineH, ply: it.ply });
        });
      });
    }
    function drawIcon(g, kind, cx, cy, color) {
      g.fillStyle = color;
      const tri = (dx, dir) => { g.beginPath(); g.moveTo(cx + dx + dir * 7, cy - 9); g.lineTo(cx + dx - dir * 7, cy); g.lineTo(cx + dx + dir * 7, cy + 9); g.closePath(); g.fill(); };
      if (kind === "prev") tri(0, 1);
      else if (kind === "next") tri(0, -1);
      else if (kind === "first") { tri(3, 1); g.fillRect(cx - 9, cy - 9, 3.5, 18); }
      else if (kind === "last") { tri(-3, -1); g.fillRect(cx + 5.5, cy - 9, 3.5, 18); }
    }
    function drawButtons(g, t) {
      for (const b of btns) {
        const focused = zone === "btn" && b.id === focusId;
        fillRR(g, b.x, b.y, b.w, b.h, 12, b.hot && b.on ? "rgba(90,200,120,.55)" : b.on ? "rgba(255,255,255,.13)" : "rgba(255,255,255,.04)");
        const col = b.on ? T.ink : "rgba(255,255,255,.3)";
        if (b.icon) drawIcon(g, b.icon, b.x + b.w / 2, b.y + b.h / 2, col);
        else text(g, b.label, b.x + b.w / 2, b.y + b.h / 2, { size: (b.w < 100 ? 14 : 16) * big, color: col });
        if (focused) focusRing(g, b.x - 3, b.y - 3, b.w + 6, b.h + 6, "#2f6fed", t, 14);
      }
    }
    function drawPanel(g, L, t) {
      if (PLAY) {
        const topColor = flipped ? "w" : "b", botColor = flipped ? "b" : "w";
        const name = (c) => (ai ? (c === "w" ? ctx.profile || "You" : `Computer · ${ctx.diffName}`) : c === "w" ? "White" : "Black");
        playerBox(g, L.top, topColor, name(topColor), s.turn === topColor);
        playerBox(g, L.bottom, botColor, name(botColor), s.turn === botColor);
        const status0 = gameOver ? (gameOver.result === "1/2-1/2" ? "Draw · " + gameOver.reason : `${gameOver.result} · ${gameOver.reason}`) : st.check ? "Check!" : null;
        caption(g, L, status0 || (opening ? opening : clock ? `Clock ${TIME_CONTROLS[TC][0] / 60}+${TIME_CONTROLS[TC][1]}` : ""), status0 ? T.accent : T.muted);
        moveList(g, L.list);
      } else if (PZ) {
        const r = L.top, p = pz && pz.p;
        box(g, r, false);
        if (p) {
          text(g, `Puzzle #${p.id + 1}${pz.daily || (stats.daily && stats.daily.day === todayKey() && stats.daily.id === p.id) ? " · daily" : ""}`, r.x + 16, r.y + 22, { size: 18 * big, color: T.ink, align: "left" });
          text(g, `Rated ${p.rating}`, r.x + r.w - 16, r.y + 22, { size: 15, color: T.muted, align: "right", weight: 600 });
          circle(g, r.x + 24, r.y + 52, 8, pz.side === "w" ? "#f8f2e4" : "#2d2622");
          text(g, `${sideName(pz.side)} to play · ${pz.state === "play" ? (p.code[0] === "m" ? p.theme : "win something") : p.theme}`, r.x + 40, r.y + 52, { size: 14 * big, color: T.muted, align: "left", weight: 600 });
        }
        caption(g, L, msg ? msg.text : "", msg ? msg.color : T.muted);
        const b = L.bottom;
        box(g, b, false);
        text(g, "Your rating", b.x + 16, b.y + 20, { size: 13, color: T.muted, align: "left", weight: 600 });
        text(g, String(stats.rating), b.x + 16, b.y + 44, { size: 24 * big, color: T.ink, align: "left", weight: 800 });
        text(g, "Streak", b.x + b.w * 0.42, b.y + 20, { size: 13, color: T.muted, align: "left", weight: 600 });
        text(g, String(stats.streak), b.x + b.w * 0.42, b.y + 44, { size: 24 * big, color: stats.streak ? T.accent : T.ink, align: "left", weight: 800 });
        text(g, "Solved", b.x + b.w * 0.7, b.y + 20, { size: 13, color: T.muted, align: "left", weight: 600 });
        text(g, `${stats.done.length}/${puzzles().length}`, b.x + b.w * 0.7, b.y + 44, { size: 22 * big, color: T.ink, align: "left", weight: 800 });
        // solution progress list
        const lr = L.list;
        if (lr.h > 40) {
          fillRR(g, lr.x, lr.y, lr.w, lr.h, 12, "rgba(0,0,0,.22)");
          const sans = line.map((l) => l.san).join("  ");
          text(g, sans || (pz && pz.state === "play" ? "Tip: B / X shows a hint · Flip turns the board" : ""), lr.x + lr.w / 2, lr.y + Math.min(lr.h / 2, 26), { size: 15, color: sans ? T.ink : T.muted, weight: 600 });
        }
      } else if (AN) {
        const r = L.top;
        box(g, r, false);
        const ev = evalText();
        text(g, ev || "…", r.x + 16, r.y + 28, { size: 28 * big, color: T.ink, align: "left", weight: 800 });
        const info = st.over ? (st.reason === "checkmate" ? "Checkmate" : "Draw · " + st.reason) : evalInfo && evalInfo.depth ? `depth ${evalInfo.depth}${evalInfo.pending ? "…" : ""}` : "thinking…";
        text(g, info, r.x + r.w - 16, r.y + 24, { size: 13, color: T.muted, align: "right", weight: 600 });
        // principal variation in SAN
        let pvText = "";
        if (evalInfo && evalInfo.fen === toFEN(s) && evalInfo.lines[0]) {
          const s2 = parseFEN(toFEN(s)); const parts = [];
          for (const u of evalInfo.lines[0].pv.slice(0, 6)) { const legal = legalMoves(s2); const m = fromUci(s2, u, legal); if (!m) break; parts.push((s2.turn === "w" ? s2.full + ". " : parts.length ? "" : s2.full + "… ") + san(s2, m, legal)); make(s2, m); }
          pvText = "Best: " + parts.join(" ");
        }
        g.font = `600 ${14 * big}px system-ui, sans-serif`;
        while (pvText && g.measureText(pvText).width > r.w - 32) pvText = pvText.slice(0, -2);
        text(g, pvText, r.x + 16, r.y + r.h - 20, { size: 14 * big, color: "#7fdcaa", align: "left", weight: 600 });
        caption(g, L, opening ? opening : st.check ? "Check" : `${sideName(s.turn)} to move`, T.muted);
        moveList(g, L.list);
      }
      drawButtons(g, t);
      if (AN && !cur.visible && zone === "board" && L.list.h > 60) text(g, "◂ ▸ step · ▴ ▾ cursor", L.list.x + L.list.w - 10, L.list.y + L.list.h - 12, { size: 11, color: T.muted, align: "right", weight: 600 });
    }
  },
};
