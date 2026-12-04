// Dockhand — push every crate onto a marked loading bay. 60 original quays in four docks.
// Progress (stars / best moves) lives in the saved game and in the runner's ghost store, so it
// survives finishing a level (ctx.end clears the Continue save).
import { parse, tryMove, walkPath, solve, solved, isDeadlocked, starsFor, DIRS, DCH, CHD } from "../logic/dockhand.js";
import { compute } from "../lib/worker.js";
import { LEVELS, DOCKS } from "../logic/dockhand-levels.js";
import { text, rr, focusRing, particles, clamp, lerp, alpha, shade, TAU } from "../lib/draw.js";

const N = LEVELS.length;
let pending = null; // level to open after "Play again" on the win screen (module state survives restarts)
const blankProg = () => ({ stars: new Array(N).fill(0), best: new Array(N).fill(0) });
function mergeProg(a, b) {
  const p = blankProg();
  for (let i = 0; i < N; i++) {
    p.stars[i] = Math.max(a?.stars?.[i] | 0, b?.stars?.[i] | 0);
    const x = a?.best?.[i] | 0, y = b?.best?.[i] | 0;
    p.best[i] = x && y ? Math.min(x, y) : x || y;
  }
  return p;
}
const hash = (i) => { let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; return (h >>> 0) / 4294967296; };

export default {
  size: (aspect) => (aspect > 1.15 ? [Math.round(Math.min(1500, Math.max(1000, 720 * aspect))), 720] : [600, Math.round(Math.min(1100, Math.max(760, 600 / aspect)))]),
  touch: "none",
  swipe: true,
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    const okSave = saved && saved.prog && Number.isInteger(saved.lvl) && saved.lvl >= 0 && saved.lvl < N;
    const st = okSave ? saved : { scr: "select", lvl: 0, hist: "", hints: 0, prog: blankProg() };
    if (!okSave && pending != null && pending < N) { st.scr = "play"; st.lvl = pending; }
    pending = null;
    st.prog = mergeProg(st.prog, null);
    const fx = particles(ctx.lowFx ? 40 : 220);
    const good = ctx.pal.good, bad = ctx.pal.bad, mark = ctx.pal.warn, info = ctx.pal.info;

    /* ---------------------------------------------------------- shared */
    const solvedCount = () => st.prog.stars.filter((s) => s > 0).length;
    const unlocked = (i) => i < solvedCount() + 3 || st.prog.stars[i] > 0;
    let sel = Math.min(N - 1, st.prog.stars.findIndex((s) => !s) < 0 ? 0 : st.prog.stars.findIndex((s) => !s));
    if (st.scr === "play") sel = st.lvl;
    let selOn = false, down = null, restartArm = 0, barOn = false, barI = 0;
    ctx.ghost.load("progress").then((p) => {
      if (!p) return;
      st.prog = mergeProg(st.prog, p);
      if (st.scr === "select") { const f = st.prog.stars.findIndex((s) => !s); sel = f < 0 ? 0 : f; }
      ctx.dirty();
    }).catch(() => {});

    /* ------------------------------------------------------ level state */
    let gone = false;
    let lv, player, boxes, facing = "down", queue = [], anim = null, done = false, hintPlan = null, hintT = 0, glow = 0, stepN = 0;
    let T = 40, OX = 0, OY = 0;
    const area = wide ? { x: 24, y: 76, w: W - 24 - 340, h: H - 76 - 24 } : { x: 12, y: 84, w: W - 24, h: H - 84 - 210 };
    const pDefs = [["undo", "Undo"], ["restart", "Restart"], ["hint", "Hint"], ["levels", "Levels"]];
    const pBtns = wide
      ? pDefs.map(([k, l], i) => ({ k, l, x: W - 316, y: 250 + i * 88, w: 292, h: 72 }))
      : pDefs.map(([k, l], i) => { const bw = (W - 24 - 3 * 10) / 4; return { k, l, x: 12 + i * (bw + 10), y: H - 196, w: bw, h: 76 }; });

    function loadLevel(i, keepHist) {
      st.lvl = i; st.scr = "play";
      lv = parse(LEVELS[i].map);
      if (!keepHist) st.hist = "";
      player = lv.player; boxes = lv.boxes.slice();
      for (const ch of st.hist) { const r = tryMove(lv, player, boxes, CHD[ch.toLowerCase()]); if (!r) { st.hist = ""; player = lv.player; boxes = lv.boxes.slice(); break; } player = r.player; boxes = r.boxes; }
      queue = []; anim = null; done = false; hintPlan = null; glow = 0; barOn = false;
      T = Math.min(84, Math.floor(Math.min(area.w / lv.w, area.h / lv.h)));
      OX = Math.round(area.x + (area.w - T * lv.w) / 2); OY = Math.round(area.y + (area.h - T * lv.h) / 2);
      hud(); ctx.save(); ctx.dirty();
    }
    const moves = () => st.hist.length;
    const pushes = () => { let n = 0; for (const c of st.hist) if (c !== c.toLowerCase()) n++; return n; };
    function hud() {
      if (st.scr !== "play") { ctx.hud({ Stars: `${st.prog.stars.reduce((a, b) => a + b, 0)}/${N * 3}`, Cleared: `${solvedCount()}/${N}` }); return; }
      ctx.hud({ Level: `${Math.floor(st.lvl / 15) + 1}-${(st.lvl % 15) + 1}`, Moves: moves(), Pushes: pushes(), Par: LEVELS[st.lvl].moves });
    }
    const cellXY = (i) => [OX + (i % lv.w) * T, OY + Math.floor(i / lv.w) * T];

    function step(dir) {
      if (done) return false;
      facing = dir;
      const r = tryMove(lv, player, boxes, dir);
      if (!r) { ctx.sfx("thud", { pitch: 0.6 }); queue = []; return false; }
      const bi = r.pushed ? boxes.indexOf(r.from) : -1;
      anim = { t: 0, dur: r.pushed ? 0.13 : 0.085, p0: player, p1: r.player, bi, b0: r.from, b1: r.to };
      player = r.player; boxes = r.boxes;
      st.hist += r.pushed ? DCH[dir].toUpperCase() : DCH[dir];
      if (hintPlan) { hintPlan = null; }
      stepN++;
      if (r.pushed) {
        if (lv.goal[r.to]) { ctx.sfx("coin", { pitch: 0.9 + boxes.filter((b) => lv.goal[b]).length * 0.08 }); ctx.haptic("tap"); }
        else ctx.sfx("thud", { pitch: 0.9 + (stepN % 3) * 0.05 });
      } else if (stepN % 2) ctx.sfx("tick", { pitch: 0.7 + (stepN % 4) * 0.04 });
      hud(); ctx.save();
      return true;
    }
    function landed() {
      if (anim && anim.bi >= 0 && lv.goal[anim.b1] && !ctx.lowFx) { const [x, y] = cellXY(anim.b1); fx.burst(x + T / 2, y + T / 2, { n: 12, color: [good, "#fff3c4"], speed: T * 2, life: 0.5, size: T * 0.08 }); }
      anim = null;
      if (!done && solved(lv, boxes)) win();
    }
    function win() {
      done = true; queue = []; glow = 0.001;
      const i = st.lvl, m = moves(), par = LEVELS[i].moves, s = starsFor(m, par);
      st.prog.stars[i] = Math.max(st.prog.stars[i], s);
      st.prog.best[i] = st.prog.best[i] ? Math.min(st.prog.best[i], m) : m;
      ctx.ghost.save("progress", st.prog);
      ctx.sfx("combo");
      ctx.badge("first");
      const d0 = Math.floor(i / 15) * 15;
      if (st.prog.stars.slice(d0, d0 + 15).every((x) => x > 0)) ctx.badge("dock");
      if (st.prog.stars.filter((x) => x === 3).length >= 15) ctx.badge("stars");
      if (i === N - 1) ctx.badge("pier");
      pending = i + 1 < N ? i + 1 : null;
      const next = pending != null ? ` Play again opens level ${pending + 1}.` : " That was the last quay. Well done!";
      ctx.later(() => ctx.end({ won: true, score: m, title: `Level ${Math.floor(i / 15) + 1}-${(i % 15) + 1} cleared!`, detail: `${m} moves · ${pushes()} pushes · par ${par} · ${"★".repeat(s)}${"☆".repeat(3 - s)}.${next}` }), 1100);
    }
    function finishAnim() { if (anim) landed(); }
    function undo() {
      if (done) return;
      queue = []; finishAnim(); hintPlan = null;
      if (!st.hist.length) return;
      const ch = st.hist.slice(-1), d = DIRS[CHD[ch.toLowerCase()]];
      st.hist = st.hist.slice(0, -1);
      const back = player - d[0] - d[1] * lv.w;
      let bi = -1, b0 = -1;
      if (ch !== ch.toLowerCase()) { b0 = player + d[0] + d[1] * lv.w; bi = boxes.indexOf(b0); boxes = boxes.slice(); boxes[bi] = player; }
      anim = { t: 0, dur: 0.08, p0: player, p1: back, bi, b0, b1: player, undo: true };
      player = back;
      ctx.sfx("whoosh", { pitch: 1.3 });
      hud(); ctx.save();
    }
    function restart() {
      if (done || !st.hist.length) return;
      if (performance.now() - restartArm > 1800) { restartArm = performance.now(); ctx.toast("Press Restart again to reset the level"); return; }
      restartArm = 0;
      loadLevel(st.lvl, false); ctx.sfx("whoosh");
    }
    // Hints are solved in the worker (lib/worker.js) with a time budget: the game keeps running
    // and a hint for a position that has changed meanwhile is dropped.
    let hintBusy = false;
    async function hint() {
      if (done || hintBusy) return;
      finishAnim();
      if (hintPlan) { queue = hintPlan.split("").map((c) => CHD[c.toLowerCase()]); hintPlan = null; return; }
      if (isDeadlocked(lv, boxes)) { ctx.toast("A crate is stuck against the wall. Undo a few moves."); ctx.sfx("error"); return; }
      const key = st.lvl + "|" + st.hist.length + "|" + player + "|" + boxes.join(",");
      hintBusy = true; ctx.toast("Thinking…", { ms: 900 }); ctx.dirty();
      const s = await compute("dockhand", "solve", [lv, { player, boxes: boxes.slice(), maxNodes: 400000, timeMs: 4000 }]);
      hintBusy = false;
      if (gone || done || st.scr !== "play" || key !== st.lvl + "|" + st.hist.length + "|" + player + "|" + boxes.join(",")) return;
      if (!s) { ctx.toast(s === null ? "No way out found from here. Try undoing a few moves." : "Couldn't work out a hint. Try again."); ctx.sfx("error"); return; }
      const k = s.moves.search(/[UDLR]/);
      hintPlan = s.moves.slice(0, k + 1); hintT = 0;
      st.hints++;
      ctx.toast(`Hint: follow the dotted path (${s.pushes} push${s.pushes === 1 ? "" : "es"} left at best). Hint again to do it.`);
      ctx.sfx("select");
    }
    function toLevels() { finishAnim(); queue = []; st.scr = "select"; sel = st.lvl; selOn = false; hud(); ctx.save(); ctx.dirty(); }
    const act = { undo, restart, hint, levels: toLevels };

    /* --------------------------------------------------- select screen */
    const cols = wide ? 5 : 3, rows = 15 / cols;
    const tabs = DOCKS.map((name, i) => {
      if (wide) { const tw = Math.min(260, (W - 80 - 3 * 14) / 4); return { i, name, x: W / 2 - (4 * tw + 3 * 14) / 2 + i * (tw + 14), y: 92, w: tw, h: 66 }; }
      const tw = (W - 24 - 3 * 10) / 4; return { i, name, x: 12 + i * (tw + 10), y: 96, w: tw, h: 66 };
    });
    const gridTop = wide ? 186 : 214, gridBot = H - (wide ? 46 : 110);
    const tile = Math.min(wide ? 168 : 170, Math.floor((W - 40 - (cols - 1) * 14) / cols), Math.floor((gridBot - gridTop - (rows - 1) * 14) / rows));
    const tileXY = (k) => { const c = k % cols, r = Math.floor(k / cols), gw = cols * tile + (cols - 1) * 14, gh = rows * tile + (rows - 1) * 14; return [W / 2 - gw / 2 + c * (tile + 14), gridTop + (gridBot - gridTop - gh) / 2 + r * (tile + 14)]; };
    function startSel(i) {
      if (!unlocked(i)) { ctx.toast("Clear more levels to unlock this quay"); ctx.sfx("error"); return; }
      ctx.sfx("select"); loadLevel(i, false);
    }
    function selMove(dir) {
      const page = Math.floor(sel / 15), k = sel % 15, c = k % cols, r = Math.floor(k / cols);
      if (dir === "left") sel = c > 0 ? sel - 1 : page > 0 ? (page - 1) * 15 + r * cols + cols - 1 : sel;
      else if (dir === "right") sel = c < cols - 1 ? sel + 1 : page < 3 ? (page + 1) * 15 + r * cols : sel;
      else if (dir === "up") sel = r > 0 ? sel - cols : sel;
      else if (dir === "down") sel = r < rows - 1 ? sel + cols : sel;
      ctx.sfx("move");
    }

    /* ---------------------------------------------------------- start */
    if (st.scr === "play") loadLevel(st.lvl, true); else hud();

    return {
      get animating() { return true; },
      serialize: () => st,
      update(dt) {
        fx.update(dt);
        if (st.scr !== "play") return;
        if (anim) { anim.t += dt / anim.dur; if (anim.t >= 1) landed(); }
        if (!anim && queue.length && !done) step(queue.shift());
        if (hintPlan) hintT += dt;
        if (done) { glow += dt; if (!ctx.lowFx && Math.random() < 0.35) { const b = boxes[(Math.random() * boxes.length) | 0], [x, y] = cellXY(b); fx.burst(x + T / 2, y + T / 2, { n: 3, color: ["#ffe066", "#fff"], speed: T * 1.5, life: 0.6, size: T * 0.07 }); } }
      },
      button(b, p, repeat) {
        if (st.scr === "select") {
          if (DIRS[b]) { selOn = true; selMove(b); }
          else if (b === "a" && !repeat) { if (!selOn) { selOn = true; return; } startSel(sel); }
          return;
        }
        if (barOn) {
          if (b === "left" || b === "up") { barI = (barI + 3) % 4; ctx.sfx("move"); }
          else if (b === "right" || b === "down") { barI = (barI + 1) % 4; ctx.sfx("move"); }
          else if (b === "a" && !repeat) { barOn = false; act[pBtns[barI].k](); }
          else if (b === "b" && !repeat) barOn = false;
          return;
        }
        if (DIRS[b]) { if (queue.length < (repeat ? 1 : 3)) queue.push(b); if (hintPlan) hintPlan = null; }
        else if (b === "b") undo();
        else if (b === "c" && !repeat) restart();
        else if (b === "a" && !repeat && !done) { barOn = true; ctx.sfx("select"); }
      },
      key(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) { if (e.key.toLowerCase() === "z" && st.scr === "play") { undo(); return true; } return false; }
        const k = e.key.toLowerCase();
        if (st.scr !== "play") return false;
        if (k === "u" || k === "backspace") { undo(); return true; }
        if (k === "r") { restart(); return true; }
        if (k === "h") { hint(); return true; }
        if (k === "m" || k === "l") { toLevels(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type === "down") { down = { x, y }; return; }
        if (type !== "up" || !down) return;
        const moved = Math.hypot(x - down.x, y - down.y); down = null;
        if (moved > 16) return; // a swipe: the runner turns it into a direction press
        const hit = (r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
        if (st.scr === "select") {
          const t = tabs.find(hit);
          if (t) { sel = t.i * 15 + (sel % 15); selOn = false; ctx.sfx("click"); return; }
          const page = Math.floor(sel / 15);
          for (let k = 0; k < 15; k++) { const [tx, ty] = tileXY(k); if (x >= tx && y >= ty && x <= tx + tile && y <= ty + tile) { sel = page * 15 + k; selOn = false; startSel(sel); return; } }
          return;
        }
        const bt = pBtns.find(hit);
        if (bt) { barOn = false; act[bt.k](); return; }
        if (done) return;
        const gx = Math.floor((x - OX) / T), gy = Math.floor((y - OY) / T);
        if (gx < 0 || gy < 0 || gx >= lv.w || gy >= lv.h) return;
        finishAnim();
        const c = gy * lv.w + gx, px = player % lv.w, py = Math.floor(player / lv.w);
        if (boxes.includes(c)) {
          if (Math.abs(gx - px) + Math.abs(gy - py) === 1) queue = [gx > px ? "right" : gx < px ? "left" : gy > py ? "down" : "up"];
          else ctx.sfx("error");
          return;
        }
        const path = walkPath(lv, new Set(boxes), player, c);
        if (path && path.length) { queue = path; hintPlan = null; } else if (!path) ctx.sfx("error");
      },
      draw(g) {
        const t = performance.now() / 1000;
        drawWater(g, W, H, t);
        if (st.scr === "select") drawSelect(g, t); else drawPlay(g, t);
        fx.draw(g);
      },
      // test hook for the smoke harness: play the reference solution of the current level
      destroy() { gone = true; },
      _solve() { if (st.scr !== "play") loadLevel(sel, false); const s = solve(lv, { player, boxes }); if (s) queue = s.moves.split("").map((c) => CHD[c.toLowerCase()]); return !!s; },
    };

    /* ------------------------------------------------------------ draw */
    function drawSelect(g, t) {
      const page = Math.floor(sel / 15);
      text(g, "Dockhand", wide ? 40 : W / 2, 46, { size: 38, color: "#fff4dc", align: wide ? "left" : "center", weight: 800, shadow: "rgba(0,0,0,.5)" });
      const totS = st.prog.stars.reduce((a, b) => a + b, 0);
      text(g, `★ ${totS} / ${N * 3}`, wide ? W - 40 : W / 2, wide ? 46 : 80, { size: wide ? 26 : 22, color: "#ffd43b", align: wide ? "right" : "center", weight: 800 });
      for (const tb of tabs) {
        const on = tb.i === page;
        plankSign(g, tb.x, tb.y, tb.w, tb.h, on ? "#c58a45" : "#5d4128");
        text(g, wide ? `${tb.i + 1} · ${tb.name}` : `Dock ${tb.i + 1}`, tb.x + tb.w / 2, tb.y + tb.h / 2 + 1, { size: wide ? 21 : 22, color: on ? "#2b1606" : "#e8d3b0", weight: 800 });
      }
      if (!wide) text(g, DOCKS[page], W / 2, 186, { size: 24, color: "#fff4dc", weight: 700 });
      for (let k = 0; k < 15; k++) {
        const i = page * 15 + k, [x, y] = tileXY(k), open = unlocked(i), s = st.prog.stars[i];
        g.fillStyle = "rgba(0,0,0,.35)"; rr(g, x + 3, y + 5, tile, tile, 14).fill();
        crateArt(g, x, y, tile, open ? (s ? "#d9a256" : "#b98443") : "#6b5a48", 1);
        g.fillStyle = open ? "rgba(255,246,224,.9)" : "rgba(40,30,20,.55)"; rr(g, x + tile * 0.18, y + tile * 0.16, tile * 0.64, tile * 0.5, 10).fill();
        if (open) {
          text(g, String(k + 1), x + tile / 2, y + tile * 0.4, { size: tile * 0.3, color: "#3a220c", weight: 900 });
          for (let j = 0; j < 3; j++) star(g, x + tile / 2 + (j - 1) * tile * 0.2, y + tile * 0.8, tile * 0.085, j < s ? "#ffd43b" : "rgba(40,25,10,.55)");
        } else lock(g, x + tile / 2, y + tile * 0.42, tile * 0.13);
        if (i === sel && selOn) focusRing(g, x - 5, y - 5, tile + 10, tile + 10, "#fff", t, 16);
      }
      const hintY = wide ? H - 14 : H - 60;
      text(g, wide ? "Pick a quay · arrows + Space, or tap · ← → past the edge switch docks" : "Tap a crate to start · swipe ← → past the edge for more docks", W / 2, hintY, { size: wide ? 17 : 20, color: "rgba(255,244,220,.7)", weight: 600 });
    }
    function drawPlay(g, t) {
      const i = st.lvl;
      text(g, `Dock ${Math.floor(i / 15) + 1} · ${DOCKS[Math.floor(i / 15)]} — Level ${(i % 15) + 1}`, wide ? 28 : W / 2, wide ? 40 : 40, { size: wide ? 26 : 25, color: "#fff4dc", align: wide ? "left" : "center", weight: 800, shadow: "rgba(0,0,0,.5)" });
      if (!wide) text(g, `Moves ${moves()} · Pushes ${pushes()} · Par ${LEVELS[i].moves}`, W / 2, 70, { size: 22, color: "rgba(255,244,220,.75)", weight: 700 });
      // board
      const k = anim ? clamp(anim.t, 0, 1) : 1;
      for (let c = 0; c < lv.w * lv.h; c++) {
        const [x, y] = cellXY(c);
        if (lv.wall[c]) wallArt(g, x, y, T, c, lv);
        else if (lv.floor[c]) plankArt(g, x, y, T, c);
      }
      for (const gl of lv.goals) { const [x, y] = cellXY(gl); bayArt(g, x, y, T, mark, t); }
      // hint path
      if (hintPlan) {
        let p = player; const pts = [];
        for (const ch of hintPlan) { const d = DIRS[CHD[ch.toLowerCase()]]; if (ch === ch.toLowerCase()) { p += d[0] + d[1] * lv.w; pts.push(p); } else { pts.push(-1 - (p + d[0] + d[1] * lv.w)); } }
        for (const q of pts) {
          if (q >= 0) { const [x, y] = cellXY(q); g.fillStyle = alpha(info, 0.55 + 0.35 * Math.sin(t * 6)); g.beginPath(); g.arc(x + T / 2, y + T / 2, T * 0.1, 0, TAU); g.fill(); }
        }
        const last = hintPlan.slice(-1), d = DIRS[CHD[last.toLowerCase()]], bx = -1 - pts[pts.length - 1];
        const [x, y] = cellXY(bx); arrow(g, x + T / 2 + d[0] * T * 0.55, y + T / 2 + d[1] * T * 0.55, d, T * 0.32, info);
        g.strokeStyle = alpha(info, 0.8); g.lineWidth = 4; rr(g, x + 3, y + 3, T - 6, T - 6, T * 0.15).stroke();
      }
      // crates
      boxes.forEach((b, bi) => {
        let [x, y] = cellXY(b);
        if (anim && anim.bi === bi) { const [x0, y0] = cellXY(anim.b0); const e = k; x = lerp(x0, x, e); y = lerp(y0, y, e); }
        const onGoal = lv.goal[b] === 1, stuck = !onGoal && isDeadStatic(b);
        g.fillStyle = "rgba(0,0,0,.3)"; rr(g, x + T * 0.1, y + T * 0.14, T * 0.86, T * 0.86, T * 0.12).fill();
        crateArt(g, x + T * 0.05, y + T * 0.05, T * 0.9, onGoal ? "#e0b45e" : "#c08540", T / 64);
        if (onGoal) {
          g.strokeStyle = alpha(good, 0.7 + 0.3 * Math.sin(t * 4 + bi)); g.lineWidth = Math.max(3, T * 0.07); rr(g, x + T * 0.06, y + T * 0.06, T * 0.88, T * 0.88, T * 0.12).stroke();
          check(g, x + T * 0.5, y + T * 0.52, T * 0.2, good);
        }
        if (stuck) { g.strokeStyle = bad; g.lineWidth = Math.max(3, T * 0.07); rr(g, x + T * 0.06, y + T * 0.06, T * 0.88, T * 0.88, T * 0.12).stroke(); text(g, "!", x + T / 2, y + T / 2 + 1, { size: T * 0.5, color: bad, weight: 900, shadow: "#000" }); }
        if (done) { g.fillStyle = `rgba(255,236,150,${0.25 + 0.2 * Math.sin(glow * 8 + bi)})`; rr(g, x + T * 0.05, y + T * 0.05, T * 0.9, T * 0.9, T * 0.12).fill(); }
      });
      // worker
      let [wx, wy] = cellXY(player);
      if (anim) { const [x0, y0] = cellXY(anim.p0); wx = lerp(x0, wx, k); wy = lerp(y0, wy, k); }
      workerArt(g, wx + T / 2, wy + T / 2, T, anim && !anim.undo ? facing : facing, anim ? Math.sin(k * Math.PI) : 0);
      // panel
      if (wide) {
        const px = W - 316;
        g.fillStyle = "rgba(20,14,8,.55)"; rr(g, px, 76, 292, 156, 16).fill();
        const s = st.prog.stars[i], best = st.prog.best[i];
        text(g, `Moves ${moves()}`, px + 20, 110, { size: 26, color: "#fff4dc", align: "left", weight: 800 });
        text(g, `Pushes ${pushes()}`, px + 20, 146, { size: 22, color: "#e8d3b0", align: "left", weight: 700 });
        text(g, `Par ${LEVELS[i].moves} moves${best ? ` · best ${best}` : ""}`, px + 20, 178, { size: 19, color: "#e8d3b0", align: "left", weight: 600 });
        for (let j = 0; j < 3; j++) star(g, px + 32 + j * 34, 212, 13, j < s ? "#ffd43b" : "rgba(255,255,255,.18)");
      }
      pBtns.forEach((b, bi) => {
        plankSign(g, b.x, b.y, b.w, b.h, b.k === "hint" && hintPlan ? "#3d7f9e" : "#7a5531");
        text(g, b.k === "hint" && hintPlan ? "Do it" : b.l, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: wide ? 26 : 23, color: "#fff4dc", weight: 800, shadow: "rgba(0,0,0,.45)" });
        if (barOn && bi === barI) focusRing(g, b.x - 5, b.y - 5, b.w + 10, b.h + 10, "#fff", t, 14);
      });
      if (wide) { text(g, "Arrows or swipe to walk and push", W - 170, 620, { size: 17, color: "rgba(255,244,220,.6)", weight: 600 }); text(g, "Tap a plank to walk there", W - 170, 646, { size: 17, color: "rgba(255,244,220,.6)", weight: 600 }); }
    }
    function isDeadStatic(b) { return !lv.live[b]; }
  },
};

/* ------------------------------------------------------------- art */
function drawWater(g, W, H, t) {
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, "#0d3346"); gr.addColorStop(1, "#06161f");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(160,220,240,.08)"; g.lineWidth = 2;
  for (let y = 20; y < H; y += 34) {
    g.beginPath();
    for (let x = -20; x <= W + 20; x += 20) { const yy = y + Math.sin(x * 0.03 + t * 1.2 + y) * 4; x === -20 ? g.moveTo(x, yy) : g.lineTo(x, yy); }
    g.stroke();
  }
}
function plankArt(g, x, y, T, c) {
  const h = hash(c);
  g.fillStyle = h < 0.5 ? "#a8763f" : "#9e6d38"; g.fillRect(x, y, T + 0.5, T + 0.5);
  g.strokeStyle = "rgba(70,40,15,.55)"; g.lineWidth = Math.max(1, T * 0.03);
  for (let k = 1; k < 3; k++) { g.beginPath(); g.moveTo(x, y + (T * k) / 3); g.lineTo(x + T, y + (T * k) / 3); g.stroke(); }
  const off = (h * 3) | 0;
  for (let k = 0; k < 3; k++) { const sx = x + T * (((k + off) % 3) * 0.33 + 0.2); g.beginPath(); g.moveTo(sx, y + (T * k) / 3); g.lineTo(sx, y + (T * (k + 1)) / 3); g.stroke(); }
  g.fillStyle = "rgba(255,230,190,.08)"; g.fillRect(x, y, T, T * 0.06);
}
function wallArt(g, x, y, T, c, lv) {
  const h = hash(c + 77);
  g.fillStyle = "#4b4a47"; g.fillRect(x, y, T + 0.5, T + 0.5);
  const top = h < 0.5 ? "#77736b" : "#6d6a63";
  g.fillStyle = top; rr(g, x + T * 0.04, y + T * 0.04, T * 0.92, T * 0.8, T * 0.1).fill();
  g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(x + T * 0.08, y + T * 0.06, T * 0.84, T * 0.08);
  g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = Math.max(1, T * 0.025);
  g.beginPath(); g.moveTo(x + T * (0.3 + h * 0.4), y + T * 0.04); g.lineTo(x + T * (0.3 + h * 0.4), y + T * 0.84); g.stroke();
  if (h > 0.86) { // an iron bollard now and then
    g.fillStyle = "#1f2326"; g.beginPath(); g.arc(x + T / 2, y + T * 0.45, T * 0.2, 0, TAU); g.fill();
    g.fillStyle = "#3b4247"; g.beginPath(); g.arc(x + T / 2 - T * 0.04, y + T * 0.41, T * 0.12, 0, TAU); g.fill();
  }
}
function bayArt(g, x, y, T, col, t) {
  const m = T * 0.14;
  g.save();
  g.beginPath(); g.rect(x + m, y + m, T - 2 * m, T - 2 * m); g.clip();
  g.strokeStyle = alpha(col, 0.5); g.lineWidth = T * 0.07;
  for (let k = -T; k < T * 2; k += T * 0.22) { g.beginPath(); g.moveTo(x + k, y); g.lineTo(x + k + T, y + T); g.stroke(); }
  g.restore();
  g.strokeStyle = col; g.lineWidth = Math.max(2, T * 0.06); g.strokeRect(x + m, y + m, T - 2 * m, T - 2 * m);
  g.fillStyle = alpha(col, 0.55 + 0.25 * Math.sin(t * 3 + x)); g.beginPath(); g.moveTo(x + T / 2, y + T * 0.32); g.lineTo(x + T * 0.68, y + T / 2); g.lineTo(x + T / 2, y + T * 0.68); g.lineTo(x + T * 0.32, y + T / 2); g.closePath(); g.fill();
}
function crateArt(g, x, y, s, col, k) {
  const gr = g.createLinearGradient(x, y, x, y + s);
  gr.addColorStop(0, shade(col, 0.18)); gr.addColorStop(1, shade(col, -0.18));
  g.fillStyle = gr; rr(g, x, y, s, s, s * 0.1).fill();
  const f = s * 0.13;
  g.strokeStyle = shade(col, -0.45); g.lineWidth = Math.max(1.5, s * 0.035);
  rr(g, x + f * 0.5, y + f * 0.5, s - f, s - f, s * 0.06).stroke();
  g.fillStyle = shade(col, -0.25);
  g.fillRect(x, y, s, f * 0.9); g.fillRect(x, y + s - f * 0.9, s, f * 0.9);
  g.save(); g.beginPath(); g.rect(x + f, y + f, s - 2 * f, s - 2 * f); g.clip();
  g.strokeStyle = shade(col, -0.3); g.lineWidth = f * 0.9;
  g.beginPath(); g.moveTo(x, y + s); g.lineTo(x + s, y); g.stroke();
  g.strokeStyle = "rgba(60,30,8,.35)"; g.lineWidth = Math.max(1, s * 0.02);
  for (let j = 1; j < 4; j++) { g.beginPath(); g.moveTo(x, y + f + ((s - 2 * f) * j) / 4); g.lineTo(x + s, y + f + ((s - 2 * f) * j) / 4); g.stroke(); }
  g.restore();
  g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(x + s * 0.06, y + s * 0.03, s * 0.88, s * 0.04);
  g.fillStyle = "#3a2a1a";
  for (const [a, b] of [[0.06, 0.05], [0.94, 0.05], [0.06, 0.95], [0.94, 0.95]]) { g.beginPath(); g.arc(x + s * a, y + s * b, Math.max(1, s * 0.025), 0, TAU); g.fill(); }
}
function workerArt(g, x, y, T, facing, bob) {
  const d = DIRS[facing] || [0, 1], r = T * 0.34, by = y - bob * T * 0.05;
  g.fillStyle = "rgba(0,0,0,.3)"; g.beginPath(); g.ellipse(x, y + T * 0.2, r * 1.05, r * 0.45, 0, 0, TAU); g.fill();
  // hands (pushing direction)
  g.fillStyle = "#e0a878";
  for (const s of [-1, 1]) { g.beginPath(); g.arc(x + d[0] * r * 0.9 - d[1] * s * r * 0.6, by + d[1] * r * 0.9 + d[0] * s * r * 0.6, r * 0.22, 0, TAU); g.fill(); }
  // body: hi-vis vest
  g.fillStyle = "#2f4a6b"; g.beginPath(); g.ellipse(x, by, r * 0.95, r * 0.8, 0, 0, TAU); g.fill();
  g.fillStyle = "#ffd43b"; g.beginPath(); g.ellipse(x, by, r * 0.78, r * 0.62, 0, 0, TAU); g.fill();
  g.strokeStyle = "#e8eef2"; g.lineWidth = Math.max(1.5, T * 0.035);
  g.beginPath(); g.moveTo(x - r * 0.7, by); g.lineTo(x + r * 0.7, by); g.stroke();
  // hard hat
  const hx = x + d[0] * r * 0.12, hy = by + d[1] * r * 0.12 - r * 0.05;
  g.fillStyle = "#c95f10"; g.beginPath(); g.arc(hx, hy, r * 0.55, 0, TAU); g.fill();
  g.fillStyle = "#ff8a1a"; g.beginPath(); g.arc(hx - r * 0.06, hy - r * 0.08, r * 0.46, 0, TAU); g.fill();
  g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.ellipse(hx - r * 0.18, hy - r * 0.22, r * 0.16, r * 0.09, -0.6, 0, TAU); g.fill();
  g.fillStyle = "#c95f10"; g.beginPath(); g.arc(hx + d[0] * r * 0.45, hy + d[1] * r * 0.45, r * 0.16, 0, TAU); g.fill(); // brim
}
function plankSign(g, x, y, w, h, col) {
  g.fillStyle = "rgba(0,0,0,.35)"; rr(g, x + 2, y + 4, w, h, 12).fill();
  const gr = g.createLinearGradient(x, y, x, y + h);
  gr.addColorStop(0, shade(col, 0.15)); gr.addColorStop(1, shade(col, -0.15));
  g.fillStyle = gr; rr(g, x, y, w, h, 12).fill();
  g.strokeStyle = "rgba(0,0,0,.2)"; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(x + 8, y + h / 2); g.lineTo(x + w - 8, y + h / 2); g.stroke();
  g.fillStyle = "rgba(255,255,255,.14)"; g.fillRect(x + 8, y + 4, w - 16, 3);
}
function star(g, x, y, r, col) {
  g.fillStyle = col; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr2 = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); }
  g.closePath(); g.fill();
}
function lock(g, x, y, s) {
  g.strokeStyle = "#e8d3b0"; g.lineWidth = s * 0.35; g.beginPath(); g.arc(x, y - s * 0.3, s * 0.75, Math.PI, 0); g.stroke();
  g.fillStyle = "#e8d3b0"; rr(g, x - s * 1.1, y - s * 0.3, s * 2.2, s * 1.7, s * 0.3).fill();
  g.fillStyle = "#4a3828"; g.beginPath(); g.arc(x, y + s * 0.4, s * 0.25, 0, TAU); g.fill();
}
function check(g, x, y, s, col) {
  g.strokeStyle = "rgba(0,0,0,.45)"; g.lineWidth = s * 0.5; g.lineCap = "round";
  g.beginPath(); g.moveTo(x - s, y); g.lineTo(x - s * 0.25, y + s * 0.7); g.lineTo(x + s, y - s * 0.7); g.stroke();
  g.strokeStyle = col; g.lineWidth = s * 0.3;
  g.beginPath(); g.moveTo(x - s, y); g.lineTo(x - s * 0.25, y + s * 0.7); g.lineTo(x + s, y - s * 0.7); g.stroke();
  g.lineCap = "butt";
}
function arrow(g, x, y, d, s, col) {
  g.fillStyle = col; g.beginPath();
  const px = -d[1], py = d[0];
  g.moveTo(x + d[0] * s, y + d[1] * s); g.lineTo(x + px * s * 0.7, y + py * s * 0.7); g.lineTo(x - px * s * 0.7, y - py * s * 0.7); g.closePath(); g.fill();
}
