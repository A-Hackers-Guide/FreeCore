// Cage Sums — 9×9 sum cages (number place + cage totals) and n×n calc cages
// (Latin square + target/operation cages). Unique-solution generators, notes,
// cell cursor, on-canvas number pad, hints, mistake highlighting, undo.
import { generate, cageLabel, cageOk, labelCell, CALC_N } from "../logic/cages.js";
import { rr, text, focusRing, alpha, particles } from "../lib/draw.js";

const DIFF_NAMES = ["Easy", "Medium", "Hard"];
// Combinations of k distinct digits 1..9 that sum to s (for the cage helper line).
function combos(k, s, max = 9) {
  const out = [];
  (function rec(start, left, sum, acc) {
    if (left === 0) { if (sum === s) out.push(acc.slice()); return; }
    for (let d = start; d <= max; d++) { if (sum + d > s) break; acc.push(d); rec(d + 1, left - 1, sum + d, acc); acc.pop(); }
  })(1, k, 0, []);
  return out;
}

export default {
  size: (aspect) => (aspect > 1.15 ? [900, 580] : [560, Math.round(Math.min(1240, Math.max(800, 560 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const C = ctx.colors;
    const USER = "#1f8fa3";
    const wide = ctx.W > ctx.H;
    const kind = ctx.mode === "calc" ? "calc" : "killer";
    const showMistakes = ctx.opt("mistakes") !== "off";
    const fx = particles(ctx.lowFx ? 60 : 260);
    let st = saved && saved.p ? saved : null;
    let n = 9, S = 58, B = 522, BX = 0, BY = 0, pad = [], cageOf = [], cageTint = [];
    const undo = [];
    let cur = 0, zone = "board", padSel = 0, flash = null, done = false, secs = Math.floor(ctx.time), tip = 0;

    function setup() {
      n = st.p.n;
      B = wide ? 522 : 528; S = B / n;
      BX = wide ? 30 : (ctx.W - B) / 2;
      BY = wide ? (ctx.H - B) / 2 : Math.max(16, (ctx.H - B - 236) / 2);
      cageOf = new Array(n * n).fill(0);
      st.p.cages.forEach((cg, k) => cg.cells.forEach((i) => (cageOf[i] = k)));
      // Four-colour the cages (greedy) for a faint tint that helps the eye.
      cageTint = new Array(st.p.cages.length).fill(-1);
      st.p.cages.forEach((cg, k) => {
        const used = new Set();
        for (const i of cg.cells) for (const j of nb(i)) if (cageOf[j] !== k && cageTint[cageOf[j]] >= 0) used.add(cageTint[cageOf[j]]);
        let c = 0; while (used.has(c)) c++; cageTint[k] = c;
      });
      // pad
      pad = [];
      const TOOLS = [["notes", "Notes"], ["erase", "Erase"], ["undo", "Undo"], ["hint", "Hint"]];
      if (wide) {
        const px = BX + B + 36, pw = ctx.W - px - 26, cols = 3, cs = Math.min(86, (pw - 16) / 3);
        const ox = px + (pw - cs * 3 - 16) / 2, rows = Math.ceil(n / cols);
        for (let d = 1; d <= n; d++) pad.push({ kind: "digit", d, x: ox + ((d - 1) % cols) * (cs + 8), y: BY + Math.floor((d - 1) / cols) * (cs + 8), w: cs, h: cs });
        const ty = BY + rows * (cs + 8) + 10, tw = (cs * 3 + 16 - 8) / 2, th = 54;
        TOOLS.forEach(([k, l], i) => pad.push({ kind: k, label: l, x: ox + (i % 2) * (tw + 8), y: ty + Math.floor(i / 2) * (th + 8), w: tw, h: th }));
      } else {
        const py = BY + B + 52, cw = (B - 6 * (n - 1)) / n;
        for (let d = 1; d <= n; d++) pad.push({ kind: "digit", d, x: BX + (d - 1) * (cw + 6), y: py, w: cw, h: n > 6 ? 70 : 64 });
        const tw = (B - 3 * 10) / 4;
        TOOLS.forEach(([k, l], i) => pad.push({ kind: k, label: l, x: BX + i * (tw + 10), y: py + 84, w: tw, h: 58 }));
      }
      cur = st.grid.findIndex((v, i) => !v && !st.p.givens.includes(i)); if (cur < 0) cur = 0;
      padSel = 0;
      hud();
    }
    function nb(i) { const r = Math.floor(i / n), c = i % n, o = []; if (r > 0) o.push(i - n); if (r < n - 1) o.push(i + n); if (c > 0) o.push(i - 1); if (c < n - 1) o.push(i + 1); return o; }
    const given = (i) => st.p.givens.includes(i);
    const wrong = (i) => st.grid[i] && st.grid[i] !== st.p.solution[i];
    const remaining = (d) => n - st.grid.filter((v) => v === d).length;
    const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
    function hud() { if (st) ctx.hud({ Time: fmt(ctx.time), Mistakes: st.mistakes, Hints: st.hints, Notes: st.notesMode ? "On" : "Off" }); }
    const peers = (i) => { const r = Math.floor(i / n), c = i % n, out = new Set(); for (let k = 0; k < n; k++) { out.add(r * n + k); out.add(k * n + c); } if (st.p.box) { const br = r - (r % 3), bc = c - (c % 3); for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) out.add((br + y) * n + bc + x); } for (const j of st.p.cages[cageOf[i]].cells) if (st.p.kind === "killer") out.add(j); out.delete(i); return [...out]; };

    function setCell(i, v, asNote = false) {
      if (done || given(i)) { ctx.sfx("error"); return; }
      if (asNote && v) {
        if (st.grid[i]) return;
        undo.push({ i, v: st.grid[i], nt: st.notes[i] });
        st.notes[i] ^= 1 << v;
        ctx.sfx("click");
      } else {
        if (st.grid[i] === v) return;
        const ps = peers(i);
        undo.push({ i, v: st.grid[i], nt: st.notes[i], peers: ps.map((p) => [p, st.notes[p]]) });
        st.grid[i] = v; st.notes[i] = 0;
        if (v) {
          for (const p of ps) st.notes[p] &= ~(1 << v);
          if (v !== st.p.solution[i]) { st.mistakes++; if (showMistakes) { ctx.sfx("error"); ctx.haptic("warn"); } else ctx.sfx("place"); }
          else { ctx.sfx("place"); checkCage(i); }
        } else ctx.sfx("flip");
      }
      ctx.save(); hud(); ctx.dirty();
      if (st.grid.every((x, k) => x === st.p.solution[k])) win();
    }
    function checkCage(i) {
      const cg = st.p.cages[cageOf[i]];
      if (cageOk(st.p, cg, st.grid) && cg.cells.every((k) => st.grid[k] === st.p.solution[k]) && cg.cells.length > 1) {
        flash = { cells: new Set(cg.cells), t: 0.6 };
        ctx.sfx("match");
        const [x, y] = cellXY(labelCell(cg));
        fx.burst(x + S / 2, y + S / 2, { n: ctx.lowFx ? 5 : 14, color: ["#5ce1e6", "#ffd23f", "#ffffff"], speed: 120, life: 0.5, size: 3 });
      }
    }
    const cellXY = (i) => [BX + (i % n) * S, BY + Math.floor(i / n) * S];
    function hint() {
      if (done) return;
      let i = cur;
      if (given(i) || st.grid[i] === st.p.solution[i]) {
        const open = [...Array(n * n).keys()].filter((k) => !given(k) && st.grid[k] !== st.p.solution[k]);
        if (!open.length) return;
        // smallest cage first: easiest to reason about from there
        open.sort((a, b) => st.p.cages[cageOf[a]].cells.length - st.p.cages[cageOf[b]].cells.length);
        i = open[0];
      }
      st.hints++;
      ctx.time += 20;
      cur = i;
      setCell(i, st.p.solution[i]);
      ctx.toast("Hint: +20 s");
    }
    function doUndo() {
      const u = undo.pop();
      if (!u || done) return;
      st.grid[u.i] = u.v; st.notes[u.i] = u.nt;
      if (u.peers) for (const [p, x] of u.peers) st.notes[p] = x;
      cur = u.i; ctx.sfx("flip"); ctx.save(); hud(); ctx.dirty();
    }
    function win() {
      done = true;
      flash = { cells: new Set([...Array(n * n).keys()]), t: 1.2 };
      for (let k = 0; k < (ctx.lowFx ? 3 : 8); k++) fx.burst(BX + Math.random() * B, BY + Math.random() * B, { n: 14, color: ["#5ce1e6", "#ffd23f", "#ff8fab", "#ffffff"], speed: 200, life: 0.9, size: 4, gravity: 200 });
      if (st.hints === 0 && kind === "killer" && ctx.diff >= 2) ctx.badge("killer3");
      if (st.hints === 0 && kind === "calc" && n >= 6) ctx.badge("calc6");
      const label = kind === "calc" ? `${n}×${n} calc cages` : `9×9 sum cages · ${DIFF_NAMES[ctx.diff] || ""}`;
      ctx.later(() => ctx.end({ won: true, title: "Solved!", detail: `${label} · ${st.mistakes} mistake${st.mistakes === 1 ? "" : "s"} · ${st.hints} hint${st.hints === 1 ? "" : "s"}` }), 1300);
    }
    function usePad(item) {
      if (!item) return;
      if (item.kind === "digit") { setCell(cur, item.d, st.notesMode); if (!st.notesMode) zone = "board"; }
      else if (item.kind === "notes") { st.notesMode = !st.notesMode; ctx.sfx("select"); hud(); ctx.save(); }
      else if (item.kind === "erase") { setCell(cur, 0); zone = "board"; }
      else if (item.kind === "undo") doUndo();
      else if (item.kind === "hint") { hint(); zone = "board"; }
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
        const h = dir === "left" || dir === "right";
        const sc = (h ? Math.abs(dx) : Math.abs(dy)) + (h ? Math.abs(dy) : Math.abs(dx)) * 2.5;
        if (sc < bs) { bs = sc; best = k; }
      });
      if (best >= 0) { padSel = best; ctx.sfx("move"); }
      else if ((dir === "up" && !wide) || (dir === "left" && wide)) zone = "board";
    }
    const hit = (x, y) => pad.findIndex((p) => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h);

    // A line about the selected cage: its clue and (sum cages) the digit sets that fit.
    function cageInfo() {
      const cg = st.p.cages[cageOf[cur]], k = cg.cells.length;
      if (st.p.kind === "calc") {
        if (cg.op === "") return `Given: ${cg.sum}`;
        const name = { "+": "add to", "-": "differ by", "*": "multiply to", "/": "divide to" }[cg.op];
        return `${k} cells that ${name} ${cg.sum}`;
      }
      if (k === 1) return `Given: ${cg.sum}`;
      const list = combos(k, cg.sum);
      const shown = list.slice(0, wide ? 4 : 5).map((c) => c.join("")).join("  ");
      return `${cg.sum} in ${k} cells: ${shown}${list.length > (wide ? 4 : 5) ? "  …" : ""}`;
    }

    // ---- generation (after a "Generating…" frame) or restore
    if (st) setup();
    else ctx.later(() => {
      const p = generate(ctx.rng, kind, ctx.diff);
      st = { p, grid: p.solution.map((v, i) => (p.givens.includes(i) ? v : 0)), notes: new Array(p.n * p.n).fill(0), hints: 0, mistakes: 0, notesMode: false };
      setup(); tip = 6; ctx.save(); ctx.dirty(); ctx.sfx("deal");
    }, 60);

    return {
      get animating() { return !st || !!flash || fx.list.length > 0 || tip > 0 || zone === "board"; },
      get dbg() { return st && { st, cellXY, S, pad, padSel, zone, cur }; }, // for automated tests
      update(dt) {
        fx.update(dt);
        if (flash) { flash.t -= dt; if (flash.t <= 0) flash = null; }
        if (tip > 0) tip -= dt;
        if (st && !done && Math.floor(ctx.time) !== secs) { secs = Math.floor(ctx.time); hud(); }
      },
      button(b) {
        if (!st) return;
        tip = 0;
        if (zone === "pad") {
          if (["up", "down", "left", "right"].includes(b)) padMove(b);
          else if (b === "a") usePad(pad[padSel]);
          else if (b === "b") zone = "board";
          else if (b === "c") usePad(pad.find((p) => p.kind === "notes"));
          ctx.dirty();
          return;
        }
        const r = Math.floor(cur / n), c = cur % n;
        if (b === "up") cur = ((r + n - 1) % n) * n + c;
        else if (b === "down") cur = ((r + 1) % n) * n + c;
        else if (b === "left") cur = r * n + (c + n - 1) % n;
        else if (b === "right") cur = r * n + (c + 1) % n;
        else if (b === "a") { zone = "pad"; const v = st.grid[cur]; padSel = v ? v - 1 : Math.min(padSel, n - 1); ctx.sfx("select"); }
        else if (b === "b") setCell(cur, 0);
        else if (b === "c") { st.notesMode = !st.notesMode; hud(); }
        if (["up", "down", "left", "right"].includes(b)) ctx.sfx("move");
        ctx.dirty();
      },
      key(e) {
        if (!st) return false;
        if (e.ctrlKey || e.metaKey || e.altKey) { if ((e.key === "z" || e.key === "Z") && !e.altKey) { doUndo(); return true; } return false; }
        const k = e.key;
        // Shift+digit arrives as a symbol on many layouts: use the code too.
        const dm = /^Digit([1-9])$/.exec(e.code || "") || /^Numpad([1-9])$/.exec(e.code || "");
        const d = /^[1-9]$/.test(k) ? Number(k) : dm ? Number(dm[1]) : 0;
        if (d && d <= n) { setCell(cur, d, st.notesMode !== e.shiftKey); zone = "board"; tip = 0; return true; }
        if (k === "0" || k === "Delete" || k === "Backspace") { setCell(cur, 0); return true; }
        if (k === "n" || k === "N") { st.notesMode = !st.notesMode; hud(); ctx.save(); return true; }
        if (k === "h" || k === "H") { hint(); return true; }
        if (k === "u" || k === "U") { doUndo(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "down" || !st) return;
        tip = 0;
        if (x >= BX && x < BX + B && y >= BY && y < BY + B) { cur = Math.floor((y - BY) / S) * n + Math.floor((x - BX) / S); zone = "board"; ctx.sfx("move"); }
        else { const k = hit(x, y); if (k >= 0) { padSel = k; usePad(pad[k]); zone = "board"; } }
        ctx.dirty();
      },
      serialize: () => st,
      draw(g) {
        const t = performance.now() / 1000;
        g.fillStyle = C.bg; g.fillRect(0, 0, ctx.W, ctx.H);
        if (!st) {
          const a = 0.5 + Math.sin(t * 5) * 0.3;
          text(g, "Generating…", ctx.W / 2, ctx.H / 2 - 10, { size: 26, color: C.text });
          text(g, kind === "calc" ? `${CALC_N[ctx.diff] || 5}×${CALC_N[ctx.diff] || 5} calc cages` : "9×9 sum cages", ctx.W / 2, ctx.H / 2 + 24, { size: 15, weight: 600, color: C.muted });
          g.globalAlpha = a; g.strokeStyle = USER; g.lineWidth = 3; g.setLineDash([6, 6]); rr(g, ctx.W / 2 - 40, ctx.H / 2 - 110, 80, 80, 10).stroke(); g.setLineDash([]); g.globalAlpha = 1;
          return;
        }
        const p = st.p, tints = ctx.pal.series;
        g.fillStyle = C.panel; rr(g, BX - 8, BY - 8, B + 16, B + 16, 14).fill();
        const cv = st.grid[cur], ccage = cageOf[cur];
        for (let i = 0; i < n * n; i++) {
          const [x, y] = cellXY(i);
          g.fillStyle = alpha(tints[[1, 2, 4, 6, 0, 5][cageTint[cageOf[i]] % 6]], 0.09); g.fillRect(x, y, S, S);
          let bg = null;
          if (Math.floor(i / n) === Math.floor(cur / n) || i % n === cur % n) bg = alpha(USER, 0.08);
          if (cageOf[i] === ccage) bg = alpha(USER, 0.14);
          if (cv && st.grid[i] === cv) bg = alpha(USER, 0.24);
          if (i === cur) bg = alpha(USER, 0.36);
          if (flash && flash.cells.has(i)) bg = alpha("#ffd23f", 0.5 * Math.min(1, flash.t * 2));
          if (showMistakes && wrong(i)) bg = "rgba(229,72,77,.24)";
          if (bg) { g.fillStyle = bg; g.fillRect(x, y, S, S); }
        }
        // grid lines
        g.strokeStyle = C.line; g.lineWidth = 1;
        for (let k = 1; k < n; k++) { line(g, BX + k * S, BY, BX + k * S, BY + B); line(g, BX, BY + k * S, BX + B, BY + k * S); }
        if (p.box) { g.strokeStyle = alpha(hexOf(C.text), 0.75); g.lineWidth = 2.5; for (let k = 3; k < 9; k += 3) { line(g, BX + k * S, BY, BX + k * S, BY + B); line(g, BX, BY + k * S, BX + B, BY + k * S); } }
        g.strokeStyle = C.text; g.lineWidth = 2.5; rr(g, BX, BY, B, B, 2).stroke();
        // cage outlines (dotted, inset)
        const ins = Math.max(3, S * 0.07);
        g.strokeStyle = alpha(hexOf(C.text), 0.8); g.lineWidth = p.kind === "calc" ? 2.4 : 1.4; g.setLineDash(p.kind === "calc" ? [] : [4, 3]);
        g.beginPath();
        const same = (i, j) => j >= 0 && j < n * n && cageOf[i] === cageOf[j];
        for (let i = 0; i < n * n; i++) {
          const r = Math.floor(i / n), c = i % n, [x, y] = cellXY(i);
          const up = r > 0 ? i - n : -1, dn = r < n - 1 ? i + n : -1, lf = c > 0 ? i - 1 : -1, rt = c < n - 1 ? i + 1 : -1;
          const diag = (dr, dc) => { const rr2 = r + dr, cc = c + dc; return rr2 >= 0 && rr2 < n && cc >= 0 && cc < n && cageOf[rr2 * n + cc] === cageOf[i]; };
          const endL = (side) => (!same(i, lf) ? x + ins : diag(side, -1) ? x - ins : x);
          const endR = (side) => (!same(i, rt) ? x + S - ins : diag(side, 1) ? x + S + ins : x + S);
          const endT = (side) => (!same(i, up) ? y + ins : diag(-1, side) ? y - ins : y);
          const endB = (side) => (!same(i, dn) ? y + S - ins : diag(1, side) ? y + S + ins : y + S);
          if (!same(i, up)) { g.moveTo(endL(-1), y + ins); g.lineTo(endR(-1), y + ins); }
          if (!same(i, dn)) { g.moveTo(endL(1), y + S - ins); g.lineTo(endR(1), y + S - ins); }
          if (!same(i, lf)) { g.moveTo(x + ins, endT(-1)); g.lineTo(x + ins, endB(-1)); }
          if (!same(i, rt)) { g.moveTo(x + S - ins, endT(1)); g.lineTo(x + S - ins, endB(1)); }
        }
        g.stroke(); g.setLineDash([]);
        // cage clues
        const fs = p.kind === "calc" ? Math.min(20, S * 0.2) : Math.max(12, S * 0.24);
        p.cages.forEach((cg) => {
          if (cg.cells.length === 1) return;
          const i = labelCell(cg), [x, y] = cellXY(i), lab = cageLabel(p, cg);
          g.font = `700 ${fs}px system-ui, sans-serif`;
          const tw = g.measureText(lab).width;
          g.fillStyle = C.panel; g.fillRect(x + ins - 1, y + ins - 1, tw + 5, fs + 2);
          const bad = showMistakes && cageOk(p, cg, st.grid) === false;
          text(g, lab, x + ins + 1.5, y + ins + fs / 2 + 1, { size: fs, align: "left", weight: 700, color: bad ? "#e5484d" : C.text });
        });
        // digits + notes
        for (let i = 0; i < n * n; i++) {
          const [x, y] = cellXY(i), v = st.grid[i];
          if (v) text(g, String(v), x + S / 2, y + S / 2 + S * 0.07, { size: S * (n > 6 ? 0.5 : 0.44), weight: given(i) ? 800 : 600, color: given(i) ? C.text : showMistakes && wrong(i) ? "#e5484d" : USER });
          else if (st.notes[i]) {
            const cols = n > 6 ? 3 : n > 4 ? 3 : 2, rows = Math.ceil(n / cols), top = p.kind === "killer" ? S * 0.26 : S * 0.3;
            for (let d = 1; d <= n; d++) if (st.notes[i] & (1 << d)) text(g, String(d), x + ((d - 1) % cols + 0.5) * S / cols, y + top + (Math.floor((d - 1) / cols) + 0.5) * (S - top - 3) / rows, { size: Math.min(13, S * 0.2), weight: 600, color: cv === d ? USER : C.muted });
          }
        }
        if (zone === "board") focusRing(g, BX + (cur % n) * S + 2, BY + Math.floor(cur / n) * S + 2, S - 4, S - 4, USER, t, 6);
        // cage helper line
        const info = cageInfo();
        const iy = wide ? pad[pad.length - 1].y + pad[pad.length - 1].h + 24 : BY + B + 26;
        const ix = wide ? (pad[n].x + pad[pad.length - 1].x + pad[pad.length - 1].w) / 2 : ctx.W / 2;
        g.save(); g.font = `600 14px system-ui, sans-serif`;
        let line2 = info; const maxW = wide ? ctx.W - (BX + B + 40) : B;
        while (g.measureText(line2).width > maxW && line2.length > 10) line2 = line2.slice(0, -4) + "…";
        g.restore();
        text(g, line2, ix, iy, { size: 14, weight: 600, color: C.muted });
        // pad
        pad.forEach((b, k) => {
          const on = b.kind === "notes" && st.notesMode;
          const left = b.kind === "digit" ? remaining(b.d) : 1;
          g.globalAlpha = left <= 0 ? 0.35 : 1;
          g.fillStyle = on ? USER : C.panel; rr(g, b.x, b.y, b.w, b.h, 12).fill();
          if (b.kind === "digit") {
            text(g, String(b.d), b.x + b.w / 2, b.y + b.h / 2 - 4, { size: Math.min(34, b.w * 0.55), weight: 700, color: USER });
            text(g, left > 0 ? String(left) : "✓", b.x + b.w / 2, b.y + b.h - 11, { size: 11, weight: 600, color: C.muted });
          } else text(g, b.label + (b.kind === "notes" ? (st.notesMode ? " on" : " off") : ""), b.x + b.w / 2, b.y + b.h / 2, { size: 16, weight: 700, color: on ? "#fff" : C.text });
          g.globalAlpha = 1;
          if (zone === "pad" && k === padSel) focusRing(g, b.x - 2, b.y - 2, b.w + 4, b.h + 4, USER, t, 12);
        });
        fx.draw(g);
        if (tip > 0) {
          g.globalAlpha = Math.min(1, tip);
          const msg = p.kind === "calc" ? `Each row and column holds 1–${n} once; cages must make their target.` : "Rows, columns and boxes hold 1–9; cage digits add to the clue, no repeats.";
          g.font = "600 14px system-ui, sans-serif"; const tw = Math.min(ctx.W - 12, g.measureText(msg).width + 26);
          const ty = BY + B / 2;
          g.fillStyle = "rgba(10,20,28,.82)"; rr(g, ctx.W / 2 - tw / 2 + (wide ? BX + B / 2 - ctx.W / 2 : 0), ty - 18, tw, 36, 18).fill();
          text(g, msg, wide ? BX + B / 2 : ctx.W / 2, ty, { size: 14, weight: 600, color: "#fff" });
          g.globalAlpha = 1;
        }
      },
    };
  },
};
function line(g, a, b, c, d) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
function hexOf(c) {
  if (/^#[0-9a-f]{6}$/i.test(c)) return c;
  if (/^#[0-9a-f]{3}$/i.test(c)) return "#" + c.slice(1).split("").map((x) => x + x).join("");
  const m = c.match(/\d+/g);
  return m ? "#" + m.slice(0, 3).map((v) => Number(v).toString(16).padStart(2, "0")).join("") : "#e8eaee";
}
