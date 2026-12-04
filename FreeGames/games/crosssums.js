// Cross Sums — fill the white squares with 1–9 so every run adds up to the clue
// in the dark square at its start, with no digit repeated inside a run.
// Unique-solution generator, notes, run-combination helper, hints, undo.
import { generate, puzzleRuns, cellRuns, fitCombos, isSolved, runState, maskDigits, SIZES } from "../logic/crosssums.js";
import { text, rr, focusRing, particles, alpha, clamp } from "../lib/draw.js";

import { V } from "../lib/safe.js";
const fmt = (s) => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const INK = "#1d3a6e", PAPER = "#fbf3e0", NAVY = "#22304a", BRASS = "#f1c96b";

export default {
  size: (aspect) => (aspect > 1.15 ? [Math.round(Math.min(1500, Math.max(1000, 720 * aspect))), 720] : [600, Math.round(Math.min(1100, Math.max(760, 600 / aspect)))]),
  touch: "none",
  // A restored save is checked before create() (lib/safe.js): the board size drives every loop.
  validate(s) {
    const p = s.p;
    if (!V.obj(p) || !V.int(p.n, 4, 14)) return false;
    const N = p.n * p.n;
    return V.ints(p.sol, N, 0, 9) && V.ints(p.across, N, 0, 45) && V.ints(p.down, N, 0, 45) && V.ints(s.grid, N, 0, 9) && V.ints(s.notes, N, 0, 1023);
  },
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    const showMistakes = ctx.opt("mistakes") !== "off";
    const fx = particles(ctx.lowFx ? 50 : 240);
    let st = saved && saved.p ? saved : null;
    let n = 8, T = 60, BS = 600, BX = 0, BY = 0, runs = [], cr = null, pad = [], info = null;
    let cur = 0, zone = "board", padSel = 0, done = false, ended = false, glow = 0, secs = -1, flash = [];

    /* ---------------------------------------------------------- layout */
    function setup() {
      n = st.p.n;
      runs = puzzleRuns(st.p); cr = cellRuns(n, runs);
      pad = [];
      const TOOLS = [["notes", "Notes"], ["erase", "Erase"], ["undo", "Undo"], ["hint", "Hint"]];
      if (wide) {
        const PW = 330, gap = 50;
        BS = Math.min(H - 56, W - PW - gap - 80);
        BX = Math.round((W - (BS + gap + PW)) / 2); BY = Math.round((H - BS) / 2);
        const px = BX + BS + gap, cs = (PW - 20) / 3;
        info = { x: px, y: BY, w: PW, h: 150 };
        const top = BY + 166;
        const dh = Math.min(cs, (BS - 166 - 2 * 70 - 10) / 3 - 10);
        for (let d = 1; d <= 9; d++) pad.push({ kind: "digit", d, x: px + ((d - 1) % 3) * (cs + 10), y: top + Math.floor((d - 1) / 3) * (dh + 10), w: cs, h: dh });
        const ty = top + 3 * (dh + 10) + 6, tw = (PW - 10) / 2;
        TOOLS.forEach(([k, l], i) => pad.push({ kind: k, label: l, x: px + (i % 2) * (tw + 10), y: ty + Math.floor(i / 2) * 80, w: tw, h: 70 }));
      } else {
        BS = Math.min(W - 16, H - 330);
        BX = Math.round((W - BS) / 2);
        const block = BS + 330;
        BY = Math.max(14, Math.round((H - block) / 2));
        info = { x: BX, y: BY + BS + 12, w: BS, h: 96 };
        const py = info.y + info.h + 12, cw = (BS - 8 * 6) / 9;
        for (let d = 1; d <= 9; d++) pad.push({ kind: "digit", d, x: BX + (d - 1) * (cw + 6), y: py, w: cw, h: 84 });
        const tw = (BS - 3 * 10) / 4;
        TOOLS.forEach(([k, l], i) => pad.push({ kind: k, label: l, x: BX + i * (tw + 10), y: py + 98, w: tw, h: 72 }));
      }
      T = BS / n;
      if (!st.p.sol[cur]) cur = st.p.sol.findIndex((v, i) => v && !st.grid[i]);
      if (cur < 0) cur = st.p.sol.findIndex((v) => v);
      hud();
    }
    const white = (i) => st.p.sol[i] > 0;
    const wrong = (i) => st.grid[i] && st.grid[i] !== st.p.sol[i];
    const cellXY = (i) => [BX + (i % n) * T, BY + Math.floor(i / n) * T];
    function hud() { if (st) ctx.hud({ Time: fmt(ctx.time), Filled: `${st.grid.filter((v, i) => v && white(i)).length}/${st.p.sol.filter(Boolean).length}`, Notes: st.notesMode ? "On" : "Off" }); }
    const runCells = (i) => { const o = new Set(); if (cr.a[i] >= 0) runs[cr.a[i]].cells.forEach((j) => o.add(j)); if (cr.d[i] >= 0) runs[cr.d[i]].cells.forEach((j) => o.add(j)); o.delete(i); return [...o]; };
    // Digits that can still go in cell i given both runs' clues and the digits already placed there.
    function candidates(i) {
      let m = 1022;
      for (const k of [cr.a[i], cr.d[i]]) {
        if (k < 0) continue;
        const r = runs[k], placed = r.cells.filter((j) => j !== i).map((j) => st.grid[j]).filter(Boolean);
        let u = 0; for (const c of fitCombos(r.cells.length, r.sum, placed)) u |= c;
        for (const d of placed) u &= ~(1 << d);
        m &= u;
      }
      return m;
    }
    function comboLine(k, i) {
      if (k < 0) return "";
      const r = runs[k], placed = r.cells.filter((j) => j !== i).map((j) => st.grid[j]).filter(Boolean);
      const list = fitCombos(r.cells.length, r.sum, placed).map((m) => maskDigits(m).join(""));
      return `${r.sum} in ${r.cells.length}: ${list.length ? list.join("  ") : "no fit — check the run"}`;
    }

    /* ------------------------------------------------------------ moves */
    function setCell(i, v, asNote = false) {
      if (done || !white(i)) { ctx.sfx("error"); return; }
      if (asNote && v) {
        if (st.grid[i]) return;
        pushU({ i, v: st.grid[i], nt: st.notes[i] });
        st.notes[i] ^= 1 << v;
        ctx.sfx("click", { pitch: 1.2 });
      } else {
        if (st.grid[i] === v) return;
        const ps = runCells(i);
        pushU({ i, v: st.grid[i], nt: st.notes[i], peers: v ? ps.map((p) => [p, st.notes[p]]) : null });
        st.grid[i] = v; st.notes[i] = 0;
        if (v) {
          for (const p of ps) st.notes[p] &= ~(1 << v);
          if (v !== st.p.sol[i]) { st.mistakes++; if (showMistakes) { ctx.sfx("error"); ctx.haptic("warn"); } else ctx.sfx("place"); }
          else ctx.sfx("place", { pitch: 0.85 + v * 0.04 });
          checkRuns(i);
        } else ctx.sfx("flip");
      }
      ctx.save(); hud(); ctx.dirty();
      if (isSolved(st.p, st.grid)) win();
    }
    function pushU(u) { st.u.push(u); if (st.u.length > 300) st.u.shift(); }
    function checkRuns(i) {
      for (const k of [cr.a[i], cr.d[i]]) {
        if (k < 0) continue;
        const r = runs[k];
        if (runState(r, st.grid) === "good" && (!showMistakes || r.cells.every((j) => st.grid[j] === st.p.sol[j]))) {
          flash.push({ cells: r.cells, t: 0.7 });
          ctx.sfx("match", { pitch: 1 + r.cells.length * 0.04 });
          const [x, y] = cellXY(r.clue);
          if (!ctx.lowFx) fx.burst(x + T / 2, y + T / 2, { n: 12, color: [BRASS, "#fff6d8", ctx.pal.good], speed: 110, life: 0.55, size: 3 });
        }
      }
    }
    function doUndo() {
      const u = st.u.pop();
      if (!u || done) return;
      st.grid[u.i] = u.v; st.notes[u.i] = u.nt;
      if (u.peers) for (const [p, x] of u.peers) st.notes[p] = x;
      cur = u.i; ctx.sfx("whoosh"); ctx.save(); hud(); ctx.dirty();
    }
    function hint() {
      if (done) return;
      let i = cur;
      if (!white(i) || st.grid[i] === st.p.sol[i]) {
        const open = st.p.sol.map((v, k) => k).filter((k) => white(k) && st.grid[k] !== st.p.sol[k]);
        if (!open.length) return;
        open.sort((a, b) => countBits(candidates(a)) - countBits(candidates(b)));
        i = open[0];
      }
      st.hints++;
      ctx.resetClock(ctx.time + 15);
      cur = i;
      ctx.toast("Hint: one square filled (+15 s)");
      setCell(i, st.p.sol[i]);
    }
    function win() {
      done = true; glow = 0;
      ctx.sfx("combo");
      for (let k = 0; k < (ctx.lowFx ? 3 : 9); k++) fx.burst(BX + Math.random() * BS, BY + Math.random() * BS, { n: 14, color: [BRASS, "#fff6d8", "#ff9f6b", ctx.pal.good], speed: 200, life: 0.9, size: 4, gravity: 220 });
      ctx.badge("first");
      if (n >= 10 && !st.hints) ctx.badge("pure");
      if (n >= 8 && !st.hints && !st.mistakes) ctx.badge("clean");
      if (ctx.daily) ctx.badge("daily");
    }
    function finish() {
      if (ended) return; ended = true;
      const detail = `${n}×${n} · ${st.mistakes} mistake${st.mistakes === 1 ? "" : "s"} · ${st.hints ? st.hints + " hint" + (st.hints > 1 ? "s" : "") : "no hints"}`;
      ctx.later(() => ctx.end({ won: true, title: st.hints || st.mistakes ? "Sums crossed!" : "Flawless sums!", detail }), 700);
    }
    function usePad(item) {
      if (!item) return;
      if (item.kind === "digit") setCell(cur, item.d, st.notesMode);
      else if (item.kind === "notes") { st.notesMode = !st.notesMode; ctx.sfx("select"); hud(); ctx.save(); }
      else if (item.kind === "erase") setCell(cur, 0);
      else if (item.kind === "undo") doUndo();
      else if (item.kind === "hint") hint();
      ctx.dirty();
    }
    function padMove(dir) {
      const a = pad[padSel], ax = a.x + a.w / 2, ay = a.y + a.h / 2;
      let best = -1, bs = Infinity;
      pad.forEach((b, k) => {
        if (k === padSel) return;
        const dx = b.x + b.w / 2 - ax, dy = b.y + b.h / 2 - ay;
        const ok = dir === "left" ? dx < -4 : dir === "right" ? dx > 4 : dir === "up" ? dy < -4 : dy > 4;
        if (!ok) return;
        const hz = dir === "left" || dir === "right";
        const sc = (hz ? Math.abs(dx) : Math.abs(dy)) + (hz ? Math.abs(dy) : Math.abs(dx)) * 2.5;
        if (sc < bs) { bs = sc; best = k; }
      });
      if (best >= 0) { padSel = best; ctx.sfx("move"); }
      else if ((dir === "up" && !wide) || (dir === "left" && wide)) zone = "board";
    }
    function moveCursor(dir) {
      const dx = dir === "left" ? -1 : dir === "right" ? 1 : 0, dy = dir === "up" ? -1 : dir === "down" ? 1 : 0;
      let r = Math.floor(cur / n), c = cur % n;
      for (let k = 0; k < n; k++) {
        c += dx; r += dy;
        if (c < 0 || r < 0 || c >= n || r >= n) {
          if (wide && dir === "right" && c >= n) { zone = "pad"; padSel = Math.max(0, (st.grid[cur] || 1) - 1); ctx.sfx("select"); return; }
          if (!wide && dir === "down" && r >= n) { zone = "pad"; padSel = Math.max(0, (st.grid[cur] || 1) - 1); ctx.sfx("select"); return; }
          c = (c + n) % n; r = (r + n) % n;
        }
        if (white(r * n + c)) { cur = r * n + c; ctx.sfx("move"); return; }
      }
    }
    const hit = (x, y) => pad.findIndex((p) => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h);

    // ---- generation (after a "Generating…" frame) or restore
    if (st) setup();
    else ctx.later(() => {
      const p = generate(ctx.rng, SIZES[ctx.diff] ?? 8);
      st = { p, grid: p.sol.map(() => 0), notes: p.sol.map(() => 0), hints: 0, mistakes: 0, notesMode: false, u: [] };
      setup(); ctx.save(); ctx.dirty(); ctx.sfx("deal");
    }, 60);

    /* ----------------------------------------------------------- drawing */
    function drawBoard(g, t) {
      const p = st.p, curRuns = new Set(runCells(cur));
      const aRun = cr.a[cur], dRun = cr.d[cur];
      // frame
      g.fillStyle = "rgba(0,0,0,.35)"; rr(g, BX - 6, BY + 2, BS + 16, BS + 16, 14).fill();
      g.fillStyle = "#6b4a2b"; rr(g, BX - 10, BY - 10, BS + 20, BS + 20, 14).fill();
      g.fillStyle = "#8a6238"; rr(g, BX - 10, BY - 10, BS + 20, 8, 6).fill();
      const flashOf = new Map();
      for (const f of flash) for (const i of f.cells) flashOf.set(i, Math.max(flashOf.get(i) || 0, f.t));
      const fsClue = Math.max(15, T * 0.39); // bigger clues: readable on phones even at 10×10
      for (let i = 0; i < n * n; i++) {
        const [x, y] = cellXY(i);
        if (!white(i)) {
          const gr = g.createLinearGradient(x, y, x + T, y + T);
          gr.addColorStop(0, "#2c3c5c"); gr.addColorStop(1, NAVY);
          g.fillStyle = gr; g.fillRect(x, y, T, T);
          const a = p.across[i], d = p.down[i];
          if (a || d) {
            g.strokeStyle = "rgba(241,201,107,.45)"; g.lineWidth = 1.2;
            g.beginPath(); g.moveTo(x + 2, y + 2); g.lineTo(x + T - 2, y + T - 2); g.stroke();
          }
          const colOf = (k) => {
            if (k < 0) return BRASS;
            const s = runState(runs[k], st.grid);
            if (s === "good") return ctx.pal.good;
            if (s === "bad" && showMistakes) return ctx.pal.bad;
            return k === aRun || k === dRun ? "#fff3c4" : BRASS;
          };
          if (a) { const k = runs.findIndex((r) => r.clue === i && r.dir === "a"); text(g, String(a), x + T * 0.71, y + T * 0.29, { size: fsClue, color: colOf(k), weight: 800 }); }
          if (d) { const k = runs.findIndex((r) => r.clue === i && r.dir === "d"); text(g, String(d), x + T * 0.29, y + T * 0.73, { size: fsClue, color: colOf(k), weight: 800 }); }
          continue;
        }
        let bg = PAPER;
        if (curRuns.has(i)) bg = "#f6e2b3";
        if (i === cur) bg = zone === "board" ? "#f2c96a" : "#f4d48a";
        if (showMistakes && wrong(i)) bg = mixHex(PAPER, ctx.pal.bad, 0.28);
        const fl = flashOf.get(i);
        if (fl) bg = mixHex(bg, BRASS, Math.min(1, fl * 1.6));
        if (done) { const k = clamp(glow * 2.2 - ((i % n) + Math.floor(i / n)) / (2 * n), 0, 1); bg = mixHex(bg, "#ffe08a", Math.sin(k * Math.PI) * 0.8 + (k >= 1 ? 0.25 : 0)); }
        g.fillStyle = bg; g.fillRect(x, y, T, T);
        // graph-paper ticks
        g.strokeStyle = "rgba(120,150,190,.18)"; g.lineWidth = 1;
        g.beginPath(); g.moveTo(x + T / 2, y + 3); g.lineTo(x + T / 2, y + T - 3); g.moveTo(x + 3, y + T / 2); g.lineTo(x + T - 3, y + T / 2); g.stroke();
        const v = st.grid[i];
        if (v) {
          const bad = showMistakes && wrong(i);
          text(g, String(v), x + T / 2, y + T / 2 + T * 0.05, { size: T * 0.56, weight: 700, color: bad ? shadeBad(ctx.pal.bad) : INK, font: "Georgia, 'Times New Roman', serif" });
          if (bad && ctx.pal.shapes) { g.strokeStyle = ctx.pal.bad; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x + T * 0.22, y + T * 0.82); g.lineTo(x + T * 0.78, y + T * 0.82); g.stroke(); }
        } else if (st.notes[i]) {
          const fs = Math.max(10, T * 0.24);
          for (let d = 1; d <= 9; d++) if (st.notes[i] & (1 << d)) text(g, String(d), x + ((d - 1) % 3 + 0.5) * T / 3, y + (Math.floor((d - 1) / 3) + 0.5) * T / 3 + 1, { size: fs, weight: 600, color: "#5b6e8f" });
        }
      }
      // grid lines
      g.strokeStyle = "#2a2018"; g.lineWidth = 1.5;
      g.beginPath();
      for (let k = 0; k <= n; k++) { g.moveTo(BX + k * T, BY); g.lineTo(BX + k * T, BY + BS); g.moveTo(BX, BY + k * T); g.lineTo(BX + BS, BY + k * T); }
      g.stroke();
      if (zone === "board" && !done) focusRing(g, BX + (cur % n) * T + 2, BY + Math.floor(cur / n) * T + 2, T - 4, T - 4, "#c2410c", t, 5);
    }
    function drawInfo(g) {
      const { x, y, w, h } = info;
      g.fillStyle = "rgba(251,243,224,.1)"; rr(g, x, y, w, h, 14).fill();
      g.strokeStyle = "rgba(241,201,107,.35)"; g.lineWidth = 1.5; rr(g, x, y, w, h, 14).stroke();
      const fs = wide ? 20 : 22, lh = wide ? 34 : 30;
      const lines = [["→", comboLine(cr.a[cur], cur)], ["↓", comboLine(cr.d[cur], cur)]];
      const cand = maskDigits(candidates(cur));
      if (wide) lines.push(["✎", cand.length ? "Fits here: " + cand.join(" ") : "Nothing fits — something above is wrong"]);
      lines.forEach(([ic, s], k) => {
        const ly = y + (wide ? 30 : 26) + k * lh;
        text(g, ic, x + 22, ly, { size: fs, color: BRASS, weight: 800 });
        g.font = `600 ${fs}px system-ui, sans-serif`;
        let line = s; const max = w - 50;
        while (g.measureText(line).width > max && line.length > 6) line = line.slice(0, -3).trimEnd() + "…";
        text(g, line, x + 42, ly, { size: fs, color: "#f6ecd4", align: "left", weight: 600 });
      });
      if (wide) text(g, "Digit sets for the selected square's runs", x + w / 2, y + h - 16, { size: 15, color: "rgba(246,236,212,.55)", weight: 600 });
    }
    function drawPad(g, t) {
      const cand = candidates(cur);
      pad.forEach((b, k) => {
        const on = b.kind === "notes" && st.notesMode;
        if (b.kind === "digit") {
          const ok = cand & (1 << b.d);
          g.fillStyle = "rgba(0,0,0,.3)"; rr(g, b.x, b.y + 4, b.w, b.h, 12).fill();
          g.fillStyle = ok ? PAPER : "#c9bc9f"; rr(g, b.x, b.y, b.w, b.h, 12).fill();
          text(g, String(b.d), b.x + b.w / 2, b.y + b.h / 2 + 2, { size: Math.min(40, b.w * 0.62), weight: 700, color: ok ? INK : "rgba(29,58,110,.45)", font: "Georgia, 'Times New Roman', serif" });
          if (st.notesMode) { g.fillStyle = "#c2410c"; g.beginPath(); g.arc(b.x + b.w - 10, b.y + 10, 4, 0, Math.PI * 2); g.fill(); }
        } else {
          g.fillStyle = "rgba(0,0,0,.3)"; rr(g, b.x, b.y + 4, b.w, b.h, 14).fill();
          const gr = g.createLinearGradient(0, b.y, 0, b.y + b.h);
          gr.addColorStop(0, on ? "#f1c96b" : "#3b4d70"); gr.addColorStop(1, on ? "#c9962f" : "#26334d");
          g.fillStyle = gr; rr(g, b.x, b.y, b.w, b.h, 14).fill();
          text(g, b.label + (b.kind === "notes" ? (st.notesMode ? ": on" : ": off") : ""), b.x + b.w / 2, b.y + b.h / 2 + 1, { size: wide ? 21 : 22, weight: 700, color: on ? "#2a1d08" : "#f6ecd4" });
        }
        if (zone === "pad" && k === padSel) focusRing(g, b.x - 3, b.y - 3, b.w + 6, b.h + 6, "#ffb347", t, 14);
      });
    }

    return {
      get animating() { return true; }, // focus ring pulses
      _solve() { if (!st || done) return false; st.grid = st.p.sol.slice(); hud(); if (isSolved(st.p, st.grid)) win(); return true; },
      update(dt) {
        fx.update(dt);
        for (let k = flash.length - 1; k >= 0; k--) { flash[k].t -= dt; if (flash[k].t <= 0) flash.splice(k, 1); }
        if (done) { glow += dt; if (glow > 0.6) finish(); }
        if (st && !done && Math.floor(ctx.time) !== secs) { secs = Math.floor(ctx.time); hud(); }
      },
      button(b) {
        if (!st || done) return;
        if (zone === "pad") {
          if (["up", "down", "left", "right"].includes(b)) padMove(b);
          else if (b === "a") usePad(pad[padSel]);
          else if (b === "b") zone = "board";
          else if (b === "c") usePad(pad.find((p) => p.kind === "notes"));
          ctx.dirty();
          return;
        }
        if (["up", "down", "left", "right"].includes(b)) moveCursor(b);
        else if (b === "a") { zone = "pad"; const v = st.grid[cur]; padSel = v ? v - 1 : Math.min(padSel, 8); ctx.sfx("select"); }
        else if (b === "b") setCell(cur, 0);
        else if (b === "c") { st.notesMode = !st.notesMode; ctx.sfx("select"); hud(); ctx.save(); }
        ctx.dirty();
      },
      key(e) {
        if (!st) return false;
        if (e.ctrlKey || e.metaKey || e.altKey) { if ((e.key === "z" || e.key === "Z") && !e.altKey) { doUndo(); return true; } return false; }
        const k = e.key;
        const dm = /^Digit([1-9])$/.exec(e.code || "") || /^Numpad([1-9])$/.exec(e.code || "");
        const d = /^[1-9]$/.test(k) ? Number(k) : dm ? Number(dm[1]) : 0;
        if (d) { setCell(cur, d, st.notesMode !== e.shiftKey); zone = "board"; return true; }
        if (k === "0" || k === "Delete" || k === "Backspace") { setCell(cur, 0); return true; }
        if (k === "n" || k === "N") { st.notesMode = !st.notesMode; ctx.sfx("select"); hud(); ctx.save(); return true; }
        if (k === "h" || k === "H") { hint(); return true; }
        if (k === "u" || k === "U") { doUndo(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "down" || !st || done) return;
        if (x >= BX && x < BX + BS && y >= BY && y < BY + BS) {
          const i = Math.floor((y - BY) / T) * n + Math.floor((x - BX) / T);
          if (white(i)) { cur = i; zone = "board"; ctx.sfx("move"); }
        } else { const k = hit(x, y); if (k >= 0) { padSel = k; zone = "board"; usePad(pad[k]); } }
        ctx.dirty();
      },
      serialize: () => st,
      draw(g) {
        const t = performance.now() / 1000;
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, "#3d2b1c"); bg.addColorStop(1, "#1e150d");
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        g.strokeStyle = "rgba(255,220,170,.035)"; g.lineWidth = 2;
        for (let y = 8; y < H; y += 22) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(W * 0.3, y + 6, W * 0.6, y - 6, W, y + 3); g.stroke(); }
        if (!st) {
          text(g, "Ruling the grid…", W / 2, H / 2 - 10, { size: 30, color: "#f6ecd4" });
          text(g, `${SIZES[ctx.diff] ?? 8}×${SIZES[ctx.diff] ?? 8} cross sums`, W / 2, H / 2 + 28, { size: 20, weight: 600, color: "rgba(246,236,212,.6)" });
          return;
        }
        drawBoard(g, t);
        drawInfo(g);
        drawPad(g, t);
        fx.draw(g);
      },
    };
  },
};
function countBits(m) { let c = 0; while (m) { m &= m - 1; c++; } return c; }
function mixHex(a, b, k) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}
function shadeBad(c) { return mixHex(c, "#000000", 0.25); }
