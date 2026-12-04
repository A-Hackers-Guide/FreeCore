// Inkwell Mini — a quick daily mini crossword. Fill every across and down entry.
import { generate, fromSolution, isComplete, isFull } from "../logic/inkwell.js";
import { rr, text, circle, focusRing, particles, clamp, ease } from "../lib/draw.js";

import { V } from "../lib/safe.js";
const BG = "#14213a", PAPER = "#fbf6ea", INKC = "#1d2a44", BLACK = "#0d1628", ACCENT = "#5aa9ff", WORD = "#cfe4ff", CUR = "#ffd97a", MUTED = "#8fa3c4";
const ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM-"]; // "-" = backspace
const ACTIONS = [["dir", "⇄ Direction"], ["check", "Check word"], ["reveal", "Reveal letter"]];
const CHECK_COST = 5, REVEAL_COST = 10;
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default {
  size: (aspect) => (aspect > 1.15 ? [1100, 690] : [600, Math.round(clamp(600 / aspect, 1020, 1330))]),
  touch: "none",
  textInput: true,
  // A restored save is checked before create() (lib/safe.js): the grid size drives every loop.
  validate(s) {
    if (!V.int(s.n, 3, 9) || typeof s.sol !== "string" || s.sol.length !== s.n * s.n || !/^[A-Z#]+$/.test(s.sol)) return false;
    const N = s.n * s.n, bools = (a) => a == null || (V.arr(a, N, N) && a.every((b) => typeof b === "boolean"));
    return (s.letters == null || (V.arr(s.letters, N, N) && s.letters.every((l) => typeof l === "string" && l.length <= 1))) && bools(s.rev) && bools(s.bad) && (s.cur == null || V.int(s.cur, 0, N - 1));
  },
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    const puz = saved && saved.sol ? fromSolution(saved.sol, saved.n) : generate(ctx.rng, ctx.diff);
    const n = puz.n, N = n * n;
    const white = (i) => puz.solution[i] !== "#";
    let letters = saved?.letters || new Array(N).fill("");
    let rev = saved?.rev || new Array(N).fill(false);
    let bad = saved?.bad || new Array(N).fill(false);
    let checks = saved?.checks || 0, reveals = saved?.reveals || 0;
    let dir = saved?.dir || "across";
    let cur = saved?.cur ?? puz.solution.findIndex((ch) => ch !== "#");
    let zone = "grid", kc = { r: 0, c: 0 }, cursorVis = false, done = false, msg = saved ? "" : "Tap a square or a clue, then type", msgT = saved ? 0 : 5, warnedFull = false, pop = new Array(N).fill(0), winT = 0, lastSec = -1;
    const auto = () => ctx.opt("autocheck") === "on";
    const fx = particles(ctx.lowFx ? 40 : 260);

    // entries & lookups
    const E = puz.entries;
    const entryOf = (i, d) => E.find((e) => e.dir === d && e.cells.includes(i));
    const curEntry = () => entryOf(cur, dir) || entryOf(cur, dir === "across" ? "down" : "across");
    if (!entryOf(cur, dir)) dir = dir === "across" ? "down" : "across";

    /* ---------------------------------------------------------- layout */
    const L = {};
    if (wide) {
      L.clue = { x: 24, y: 16, w: 520, h: 78 };
      L.G = 440; L.gx = 24 + (520 - L.G) / 2; L.gy = 112;
      L.list = { x: 580, y: 20, w: 496, h: 300, cols: 2 };
      L.kb = { x: 580, y: 350, w: 496, kh: 58, gap: 6 };
    } else {
      L.clue = { x: 16, y: 14, w: 568, h: 84 };
      L.G = n === 4 ? 360 : 440; L.gx = (W - L.G) / 2; L.gy = 112;
      const kbH = 4 * 58 + 3 * 7;
      L.kb = { x: 14, y: H - kbH - 16, w: 572, kh: 58, gap: 7 };
      L.list = { x: 16, y: L.gy + L.G + 16, w: 568, h: L.kb.y - (L.gy + L.G + 16) - 14, cols: 2 };
    }
    const CS = L.G / n;
    // keyboard rects (rows 0..2 letters, row 3 actions)
    const keys = [];
    ROWS.forEach((row, r) => {
      const unit = (L.kb.w - 9 * L.kb.gap) / 10;
      const wOf = (ch) => (ch === "-" ? unit * 1.6 : unit);
      const total = [...row].reduce((a, ch) => a + wOf(ch), 0) + (row.length - 1) * L.kb.gap;
      let x = L.kb.x + (L.kb.w - total) / 2;
      [...row].forEach((ch, c) => { keys.push({ ch, r, c, x, y: L.kb.y + r * (L.kb.kh + L.kb.gap), w: wOf(ch), h: L.kb.kh }); x += wOf(ch) + L.kb.gap; });
    });
    {
      const aw = (L.kb.w - 2 * L.kb.gap) / 3;
      ACTIONS.forEach(([k, label], c) => keys.push({ ch: k, label, r: 3, c, x: L.kb.x + c * (aw + L.kb.gap), y: L.kb.y + 3 * (L.kb.kh + L.kb.gap), w: aw, h: L.kb.kh, action: true }));
    }
    const rowLen = (r) => keys.filter((k) => k.r === r).length;
    const keyAt = (r, c) => keys.find((k) => k.r === r && k.c === c);
    // clue list rects (filled during draw for hit-testing)
    let clueRects = [];

    const hud = () => ctx.hud({ Time: fmt(ctx.time), Grid: `${n}×${n}`, Helps: checks + reveals || null });
    hud();
    const say = (m, t = 2.2) => { msg = m; msgT = t; if (ctx.announce) ctx.announce(m); };

    /* --------------------------------------------------------- actions */
    function select(i, d) {
      if (!white(i)) return;
      if (msgT > 0 && !checks && !reveals) msgT = 0;
      if (d && entryOf(i, d)) dir = d;
      else if (!entryOf(i, dir)) dir = dir === "across" ? "down" : "across";
      cur = i;
    }
    function selectEntry(e) {
      dir = e.dir;
      cur = e.cells.find((i) => !letters[i]) ?? e.cells[0];
      ctx.sfx("tick");
    }
    function nextEntry(step = 1) {
      const order = E.filter((e) => e.dir === "across").concat(E.filter((e) => e.dir === "down"));
      let k = order.indexOf(curEntry());
      for (let t = 0; t < order.length; t++) {
        k = (k + step + order.length) % order.length;
        if (order[k].cells.some((i) => !letters[i]) || t === order.length - 1) { selectEntry(order[k]); return; }
      }
    }
    function toggleDir() { const o = dir === "across" ? "down" : "across"; if (entryOf(cur, o)) { dir = o; ctx.sfx("flip"); } }
    function advance() {
      const e = curEntry();
      const k = e.cells.indexOf(cur);
      const nextEmpty = e.cells.slice(k + 1).find((i) => !letters[i]);
      if (nextEmpty != null) { cur = nextEmpty; return; }
      const anyEmpty = e.cells.find((i) => !letters[i]);
      if (anyEmpty != null) { cur = anyEmpty; return; }
      if (E.some((x) => x.cells.some((i) => !letters[i]))) nextEntry(1);
      else if (k < e.cells.length - 1) cur = e.cells[k + 1];
    }
    function typeLetter(ch) {
      if (done) return;
      if (msg.startsWith("Tap a square")) msgT = 0;
      if (!rev[cur]) { letters[cur] = ch; bad[cur] = auto() && ch !== puz.solution[cur]; pop[cur] = 1; }
      ctx.sfx("click", { pitch: 0.9 + Math.random() * 0.2 });
      advance();
      afterChange();
    }
    function backspace() {
      if (done) return;
      const e = curEntry();
      if (letters[cur] && !rev[cur]) { letters[cur] = ""; bad[cur] = false; }
      else {
        const k = e.cells.indexOf(cur);
        if (k > 0) { cur = e.cells[k - 1]; if (!rev[cur]) { letters[cur] = ""; bad[cur] = false; } }
      }
      ctx.sfx("click", { pitch: 0.7 });
      ctx.save();
    }
    function checkWord() {
      if (done) return;
      const e = curEntry();
      let wrong = 0, empty = 0;
      for (const i of e.cells) { if (!letters[i]) empty++; else if (letters[i] !== puz.solution[i]) { bad[i] = true; wrong++; } }
      checks++; ctx.time += CHECK_COST;
      if (wrong) { say(`${wrong} wrong letter${wrong > 1 ? "s" : ""} (+${CHECK_COST} s)`); ctx.sfx("error"); }
      else { say(empty ? `So far so good (+${CHECK_COST} s)` : `That word is right (+${CHECK_COST} s)`); ctx.sfx("coin"); }
      hud(); ctx.save();
    }
    function revealLetter() {
      if (done) return;
      if (letters[cur] === puz.solution[cur] && !bad[cur]) { advance(); return; }
      letters[cur] = puz.solution[cur]; rev[cur] = true; bad[cur] = false; pop[cur] = 1;
      reveals++; ctx.time += REVEAL_COST;
      say(`Letter revealed (+${REVEAL_COST} s)`); ctx.sfx("power");
      advance(); afterChange(); hud();
    }
    function afterChange() {
      ctx.save();
      if (isComplete(puz, letters)) return win();
      if (isFull(puz, letters)) { if (!warnedFull) { warnedFull = true; say("Every square is filled, but something's off", 3); ctx.sfx("error"); } }
      else warnedFull = false;
    }
    function win() {
      done = true; winT = 0; cursorVis = false;
      ctx.sfx("combo"); ctx.haptic("success");
      if (!checks && !reveals) ctx.badge("clean");
      if (n === 5 && ctx.time < 60) ctx.badge("swift");
      for (let k = 0; k < (ctx.lowFx ? 6 : 24); k++) ctx.later(() => fx.burst(L.gx + Math.random() * L.G, L.gy + Math.random() * L.G, { n: ctx.lowFx ? 4 : 10, color: [ACCENT, CUR, "#fff"], speed: 160, life: 0.9, size: 5 }), k * 40);
      const helps = checks + reveals ? ` · ${checks} check${checks === 1 ? "" : "s"}, ${reveals} reveal${reveals === 1 ? "" : "s"}` : " · no help";
      ctx.later(() => ctx.end({ won: true, title: !checks && !reveals ? "Inked it!" : "Solved!", detail: `${n}×${n} mini in ${fmt(ctx.time)}${helps}` }), 1500);
    }
    function pressKey(k) {
      if (k.action) { if (k.ch === "dir") toggleDir(); else if (k.ch === "check") checkWord(); else revealLetter(); return; }
      if (k.ch === "-") backspace(); else typeLetter(k.ch);
    }
    // grid cursor movement with arrows / D-pad
    function moveGrid(b) {
      const axis = b === "left" || b === "right" ? "across" : "down";
      if (axis !== dir && entryOf(cur, axis)) { dir = axis; ctx.sfx("flip"); return; }
      const dr = b === "up" ? -1 : b === "down" ? 1 : 0, dc = b === "left" ? -1 : b === "right" ? 1 : 0;
      let r = Math.floor(cur / n), c = cur % n;
      for (;;) {
        r += dr; c += dc;
        if (r < 0 || c < 0 || r >= n || c >= n) {
          // leaving the grid toward the keyboard
          if ((!wide && b === "down") || (wide && b === "right")) { zone = "keys"; kc = { r: wide ? 0 : 0, c: wide ? 0 : clamp(Math.round(((cur % n) / (n - 1)) * 9), 0, 9) }; ctx.sfx("tick"); }
          return;
        }
        if (white(r * n + c)) { cur = r * n + c; ctx.sfx("tick"); return; }
      }
    }
    function moveKeys(b) {
      if (b === "left" || b === "right") {
        if (wide && b === "left" && kc.c === 0) { zone = "grid"; ctx.sfx("tick"); return; }
        const len = rowLen(kc.r);
        kc.c = (kc.c + (b === "right" ? 1 : len - 1)) % len;
      } else {
        if (b === "up" && kc.r === 0) { if (!wide) { zone = "grid"; ctx.sfx("tick"); return; } kc.r = 3; }
        else {
          const k0 = keyAt(kc.r, kc.c), cx = k0.x + k0.w / 2;
          kc.r = b === "down" ? (kc.r + 1) % 4 : kc.r - 1;
          let best = 0, bd = 1e9;
          keys.filter((k) => k.r === kc.r).forEach((k) => { const d = Math.abs(k.x + k.w / 2 - cx); if (d < bd) { bd = d; best = k.c; } });
          kc.c = best;
        }
      }
      ctx.sfx("tick");
    }

    const inRect = (x, y, r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

    /* ------------------------------------------------------ drawing utils */
    function ellipsize(g, s, maxW) {
      if (g.measureText(s).width <= maxW) return s;
      while (s.length > 1 && g.measureText(s + "…").width > maxW) s = s.slice(0, -1);
      return s + "…";
    }
    function wrap(g, s, maxW, maxLines) {
      const words = s.split(" "), lines = [];
      let line = "";
      for (const w of words) {
        const t = line ? line + " " + w : w;
        if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
      }
      if (line) lines.push(line);
      if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = ellipsize(g, lines[maxLines - 1] + "…", maxW); }
      return lines;
    }

    return {
      get animating() { return true; },
      get dbg() { return { puz, letters, cur, dir, zone, kc, keys, L }; },
      update(dt) {
        if (msgT > 0) { msgT -= dt; if (msgT <= 0) msg = ""; }
        for (let i = 0; i < N; i++) if (pop[i] > 0) pop[i] = Math.max(0, pop[i] - dt * 5);
        if (done) winT += dt;
        fx.update(dt);
        const s = Math.floor(ctx.time);
        if (s !== lastSec && !done) { lastSec = s; hud(); }
      },
      button(b, p, repeat) {
        if (done) return;
        if (["up", "down", "left", "right"].includes(b)) { cursorVis = true; if (zone === "grid") moveGrid(b); else moveKeys(b); return; }
        if (b === "a" && !repeat) {
          cursorVis = true;
          if (zone === "keys") pressKey(keyAt(kc.r, kc.c));
          else { zone = "keys"; ctx.sfx("select"); } // pick this square, then type on the keyboard
        } else if (b === "b") backspace();
        else if (b === "c" && !repeat) nextEntry(1);
      },
      key(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return false;
        if (e.key === "Shift") return true; // don't let Shift act as a button while typing capitals
        if (done) return false;
        if (/^[a-zA-Z]$/.test(e.key)) { zone = "grid"; typeLetter(e.key.toUpperCase()); return true; }
        if (e.key === "Backspace" || e.key === "Delete") { backspace(); return true; }
        if (e.key === "Tab") { if (e.shiftKey) nextEntry(-1); else toggleDir(); return true; }
        // On a TV the remote's OK key arrives as Enter: let it act as the A button.
        if ((e.key === "Enter" || e.key === " ") && (ctx.tv || (zone === "keys" && cursorVis))) return false;
        if (e.key === "Enter" || e.key === " ") { toggleDir(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "down" || done) return;
        cursorVis = false;
        // grid
        if (x >= L.gx && x < L.gx + L.G && y >= L.gy && y < L.gy + L.G) {
          const i = Math.floor((y - L.gy) / CS) * n + Math.floor((x - L.gx) / CS);
          if (!white(i)) return;
          zone = "grid";
          if (i === cur) toggleDir(); else { select(i); ctx.sfx("tick"); }
          return;
        }
        // clue bar: left third = previous clue, right third = next, middle = switch direction
        if (inRect(x, y, L.clue)) {
          if (x < L.clue.x + 64) nextEntry(-1); else if (x > L.clue.x + L.clue.w - 64) nextEntry(1); else toggleDir();
          return;
        }
        const cr = clueRects.find((r) => inRect(x, y, r));
        if (cr) { selectEntry(cr.e); zone = "grid"; return; }
        const k = keys.find((k) => inRect(x, y, k));
        if (k) { kc = { r: k.r, c: k.c }; pressKey(k); }
      },
      serialize: () => ({ sol: puz.sol, n, letters, rev, bad, checks, reveals, dir, cur }),
      draw(g) {
        const t = performance.now() / 1000;
        g.fillStyle = BG; g.fillRect(0, 0, W, H);
        const gr = g.createRadialGradient(L.gx + L.G / 2, L.gy + L.G / 2, 40, L.gx + L.G / 2, L.gy + L.G / 2, Math.max(W, H) * 0.8);
        gr.addColorStop(0, "rgba(90,169,255,.16)"); gr.addColorStop(1, "rgba(90,169,255,0)");
        g.fillStyle = gr; g.fillRect(0, 0, W, H);

        const e = curEntry();
        // clue bar
        const cb = L.clue;
        g.fillStyle = "rgba(255,255,255,.07)"; rr(g, cb.x, cb.y, cb.w, cb.h, 16).fill();
        g.fillStyle = ACCENT; rr(g, cb.x, cb.y, 6, cb.h, 3).fill();
        text(g, "‹", cb.x + 32, cb.y + cb.h / 2, { size: 34, color: MUTED, weight: 700 });
        text(g, "›", cb.x + cb.w - 32, cb.y + cb.h / 2, { size: 34, color: MUTED, weight: 700 });
        if (msg && msgT > 0) {
          text(g, msg, cb.x + cb.w / 2, cb.y + cb.h / 2, { size: 20, color: CUR, weight: 800 });
        } else if (e) {
          text(g, `${e.num} ${e.dir === "across" ? "ACROSS" : "DOWN"}`, cb.x + cb.w / 2, cb.y + 20, { size: 14, color: ACCENT, weight: 900 });
          g.font = "700 21px system-ui, sans-serif";
          const lines = wrap(g, e.clue, cb.w - 140, 2);
          lines.forEach((ln, i) => text(g, ln, cb.x + cb.w / 2, cb.y + (lines.length === 1 ? 50 : 42 + i * 24), { size: 21, color: "#f3f6ff", weight: 700 }));
        }

        // grid
        g.fillStyle = "rgba(0,0,0,.35)"; rr(g, L.gx - 6, L.gy - 2, L.G + 12, L.G + 12, 14).fill();
        g.fillStyle = BLACK; rr(g, L.gx - 4, L.gy - 4, L.G + 8, L.G + 8, 12).fill();
        const inWord = new Set(e ? e.cells : []);
        for (let i = 0; i < N; i++) {
          const r = Math.floor(i / n), c = i % n, x = L.gx + c * CS, y = L.gy + r * CS;
          if (!white(i)) {
            g.fillStyle = "#0a1220"; rr(g, x + 2, y + 2, CS - 4, CS - 4, 6).fill();
            g.strokeStyle = "rgba(90,169,255,.08)"; g.lineWidth = 1;
            for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(x + 4, y + (k * CS) / 4); g.lineTo(x + (k * CS) / 4, y + 4); g.stroke(); }
            continue;
          }
          let fill = PAPER;
          if (done) fill = `hsl(${(210 + (r + c) * 12 + winT * 90) % 360} 80% ${85 - Math.max(0, 1 - Math.abs(winT * 4 - (r + c) * 0.5)) * 15}%)`;
          else if (i === cur) fill = CUR;
          else if (inWord.has(i)) fill = WORD;
          g.fillStyle = fill; rr(g, x + 2, y + 2, CS - 4, CS - 4, 6).fill();
          const num = puz.nums[i];
          if (num) text(g, String(num), x + 8, y + 15, { size: Math.round(CS * 0.18), color: "#4a5a7a", weight: 800, align: "left" });
          if (letters[i]) {
            const s = 1 + pop[i] * 0.25;
            g.save(); g.translate(x + CS / 2, y + CS / 2 + 4); g.scale(s, s);
            text(g, letters[i], 0, 0, { size: Math.round(CS * 0.56), color: bad[i] ? "#d6304a" : rev[i] ? "#2b6fd6" : INKC, weight: 800 });
            g.restore();
            if (bad[i]) { g.strokeStyle = "#d6304a"; g.lineWidth = 3; g.beginPath(); g.moveTo(x + CS - 10, y + 8); g.lineTo(x + 10, y + CS - 8); g.stroke(); }
            if (rev[i]) { g.fillStyle = "#2b6fd6"; g.beginPath(); g.moveTo(x + CS - 4, y + 4); g.lineTo(x + CS - 18, y + 4); g.lineTo(x + CS - 4, y + 18); g.closePath(); g.fill(); }
          }
          if (i === cur && !done) { g.strokeStyle = zone === "grid" ? "#e09a00" : "rgba(224,154,0,.5)"; g.lineWidth = 3; rr(g, x + 3, y + 3, CS - 6, CS - 6, 6).stroke(); }
        }
        if (cursorVis && zone === "grid" && !done) { const x = L.gx + (cur % n) * CS, y = L.gy + Math.floor(cur / n) * CS; focusRing(g, x - 1, y - 1, CS + 2, CS + 2, "#ffffff", t, 8); }

        // clue lists
        clueRects = [];
        const li = L.list, colW = (li.w - 16) / 2;
        const across = E.filter((x) => x.dir === "across"), down = E.filter((x) => x.dir === "down");
        const maxRows = Math.max(across.length, down.length);
        const lineH = clamp((li.h - 30) / maxRows, 24, wide ? 44 : 40);
        const fs = wide ? 16 : 15;
        [["ACROSS", across], ["DOWN", down]].forEach(([title, list], ci) => {
          const x0 = li.x + ci * (colW + 16);
          text(g, title, x0 + 4, li.y + 10, { size: 14, color: ACCENT, weight: 900, align: "left" });
          list.forEach((en, k) => {
            const y = li.y + 26 + k * lineH;
            const active = en === e, crossing = !active && e && en.cells.includes(cur);
            const full = en.cells.every((i) => letters[i]);
            if (active) { g.fillStyle = "rgba(90,169,255,.22)"; rr(g, x0, y, colW, lineH - 3, 8).fill(); }
            else if (crossing) { g.fillStyle = "rgba(255,255,255,.06)"; rr(g, x0, y, colW, lineH - 3, 8).fill(); }
            g.font = `700 ${fs}px system-ui, sans-serif`;
            text(g, String(en.num), x0 + 8, y + (lineH - 3) / 2, { size: fs, color: active ? "#fff" : ACCENT, weight: 900, align: "left" });
            g.font = `600 ${fs}px system-ui, sans-serif`;
            text(g, ellipsize(g, en.clue, colW - 44), x0 + 34, y + (lineH - 3) / 2, { size: fs, color: full && !active ? "rgba(220,230,250,.45)" : "#e6ecfa", weight: 600, align: "left" });
            clueRects.push({ x: x0, y, w: colW, h: lineH - 3, e: en });
          });
        });

        // keyboard
        for (const k of keys) {
          const focused = cursorVis && zone === "keys" && kc.r === k.r && kc.c === k.c && !done;
          const grd = g.createLinearGradient(0, k.y, 0, k.y + k.h);
          if (k.action) { grd.addColorStop(0, "#2e4a78"); grd.addColorStop(1, "#24395e"); } else { grd.addColorStop(0, "#33466b"); grd.addColorStop(1, "#283958"); }
          g.fillStyle = grd; rr(g, k.x, k.y, k.w, k.h, 10).fill();
          g.strokeStyle = "rgba(255,255,255,.08)"; g.lineWidth = 1.5; rr(g, k.x, k.y, k.w, k.h, 10).stroke();
          const label = k.action ? k.label : k.ch === "-" ? "⌫" : k.ch;
          const sub = k.ch === "check" ? `+${CHECK_COST} s` : k.ch === "reveal" ? `+${REVEAL_COST} s` : "";
          if (sub) { text(g, label, k.x + k.w / 2, k.y + k.h / 2 - 7, { size: 17, color: "#eef3ff", weight: 800 }); text(g, sub, k.x + k.w / 2, k.y + k.h / 2 + 14, { size: 12, color: MUTED, weight: 700 }); }
          else text(g, label, k.x + k.w / 2, k.y + k.h / 2 + 1, { size: k.action ? 17 : 21, color: "#eef3ff", weight: 800 });
          if (focused) focusRing(g, k.x - 3, k.y - 3, k.w + 6, k.h + 6, CUR, t, 12);
        }
        if (wide) text(g, ctx.daily ? "Daily mini: the same for everyone today" : "Practice mini", L.kb.x + L.kb.w / 2, L.kb.y + 4 * (L.kb.kh + L.kb.gap) + 22, { size: 14, color: "rgba(143,163,196,.75)", weight: 600 });
        fx.draw(g);
      },
    };
  },
};
