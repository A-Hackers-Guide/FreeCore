// Sudoku — unique-solution puzzles in four difficulties, notes, hints, mistake check, undo.
import { generate, PEERS, ROW, COL, BOX } from "../logic/sudoku.js";
import { rr, text, focusRing, alpha } from "../lib/draw.js";

const DIFF_NAMES = ["Easy", "Medium", "Hard", "Expert"];

export default {
  size: (aspect) => (aspect > 1.15 ? [880, 560] : [560, Math.round(Math.min(1000, Math.max(760, 560 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const C = ctx.colors;
    const USER = "#3d7be0"; // your entries (accent red is kept for mistakes)
    const BAD = ctx.pal.id === "standard" ? "#e5484d" : ctx.pal.bad; // mistakes follow the colour-blind palette
    const wide = ctx.W > ctx.H;
    const S = 58, B = S * 9, BX = wide ? 28 : (ctx.W - B) / 2, BY = wide ? (ctx.H - B) / 2 : Math.max(20, (ctx.H - B - 172) / 2);
    let st;
    if (saved) st = saved;
    else {
      const g = generate(ctx.rng, ctx.diff);
      st = { puzzle: g.puzzle, solution: g.solution, grid: g.puzzle.slice(), notes: new Array(81).fill(0), hints: 0, mistakes: 0, notesMode: false, check: true };
    }
    const undo = [];
    let cur = st.grid.findIndex((v) => !v); if (cur < 0) cur = 0;
    let zone = "board", padSel = 4, flash = null, done = false;

    // ---- pad (digits + tools) layout
    const pad = [];
    const TOOLS = [["notes", "Notes"], ["erase", "Erase"], ["undo", "Undo"], ["hint", "Hint"]];
    if (wide) {
      const px = BX + B + 40, pw = ctx.W - px - 28, cs = Math.min(92, (pw - 16) / 3);
      const ox = px + (pw - cs * 3 - 16) / 2;
      for (let d = 1; d <= 9; d++) pad.push({ kind: "digit", d, x: ox + ((d - 1) % 3) * (cs + 8), y: BY + Math.floor((d - 1) / 3) * (cs + 8), w: cs, h: cs });
      const ty = BY + 3 * (cs + 8) + 12, tw = (cs * 3 + 16 - 8) / 2, th = 56;
      TOOLS.forEach(([k, l], i) => pad.push({ kind: k, label: l, x: ox + (i % 2) * (tw + 8), y: ty + Math.floor(i / 2) * (th + 8), w: tw, h: th }));
    } else {
      const py = BY + B + 22, cw = (B - 8 * 6) / 9;
      for (let d = 1; d <= 9; d++) pad.push({ kind: "digit", d, x: BX + (d - 1) * (cw + 6), y: py, w: cw, h: 74 });
      const tw = (B - 3 * 10) / 4;
      TOOLS.forEach(([k, l], i) => pad.push({ kind: k, label: l, x: BX + i * (tw + 10), y: py + 90, w: tw, h: 60 }));
    }

    const remaining = (d) => 9 - st.grid.filter((v) => v === d).length;
    const editable = (i) => !st.puzzle[i];
    const wrong = (i) => st.grid[i] && st.grid[i] !== st.solution[i];
    const hud = () => ctx.hud({ Mistakes: st.mistakes, Hints: st.hints, Notes: st.notesMode ? "On" : "Off" });

    function setCell(i, v, asNote = false) {
      if (done || !editable(i)) { ctx.sfx("error"); return; }
      if (asNote && v) {
        if (st.grid[i]) return;
        undo.push({ i, v: st.grid[i], n: st.notes[i] });
        st.notes[i] ^= 1 << v;
        ctx.sfx("click");
      } else {
        if (st.grid[i] === v) return;
        const peers = PEERS[i].map((p) => [p, st.notes[p]]);
        undo.push({ i, v: st.grid[i], n: st.notes[i], peers });
        st.grid[i] = v; st.notes[i] = 0;
        if (v) {
          for (const p of PEERS[i]) st.notes[p] &= ~(1 << v);
          if (v !== st.solution[i]) { st.mistakes++; ctx.sfx("error"); ctx.haptic("warn"); }
          else { ctx.sfx("place"); checkUnits(i); }
        } else ctx.sfx("flip");
      }
      ctx.save(); hud(); ctx.dirty();
      if (st.grid.every((v, k) => v === st.solution[k])) win();
    }
    function checkUnits(i) {
      const units = [[ROW, ROW(i)], [COL, COL(i)], [BOX, BOX(i)]];
      const cells = [];
      for (const [f, n] of units) {
        const u = [...Array(81).keys()].filter((k) => f(k) === n);
        if (u.every((k) => st.grid[k] === st.solution[k])) cells.push(...u);
      }
      if (cells.length) { flash = { cells: new Set(cells), t: 0.6 }; ctx.sfx("match"); }
    }
    function hint() {
      if (done) return;
      // Prefer the selected cell if it's empty or wrong, else the empty cell with fewest candidates.
      let i = cur;
      if (!editable(i) || st.grid[i] === st.solution[i]) {
        const empties = [...Array(81).keys()].filter((k) => editable(k) && st.grid[k] !== st.solution[k]);
        if (!empties.length) return;
        const cands = (k) => { let m = 0; for (const p of PEERS[k]) if (st.grid[p]) m |= 1 << st.grid[p]; let n = 0; for (let d = 1; d <= 9; d++) if (!(m & (1 << d))) n++; return n; };
        empties.sort((a, b) => cands(a) - cands(b));
        i = empties[0];
      }
      st.hints++;
      ctx.time += 20; // hints cost time
      cur = i;
      setCell(i, st.solution[i]);
      ctx.toast("Hint: +20 s");
    }
    function doUndo() {
      const u = undo.pop();
      if (!u || done) return;
      st.grid[u.i] = u.v; st.notes[u.i] = u.n;
      if (u.peers) for (const [p, n] of u.peers) st.notes[p] = n;
      cur = u.i; ctx.sfx("flip"); ctx.save(); hud(); ctx.dirty();
    }
    function win() {
      done = true;
      flash = { cells: new Set([...Array(81).keys()]), t: 1.2 };
      if (ctx.diff >= 2 && st.hints === 0) ctx.badge("nohint");
      ctx.later(() => ctx.end({ won: true, title: "Solved!", detail: `${DIFF_NAMES[ctx.diff]} · ${st.mistakes} mistake${st.mistakes === 1 ? "" : "s"} · ${st.hints} hint${st.hints === 1 ? "" : "s"}` }), 1200);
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
        const main = dir === "left" || dir === "right" ? Math.abs(dx) : Math.abs(dy), cross = dir === "left" || dir === "right" ? Math.abs(dy) : Math.abs(dx);
        const s = main + cross * 2.5;
        if (s < bs) { bs = s; best = k; }
      });
      if (best >= 0) { padSel = best; ctx.sfx("move"); }
      else if (dir === "up" && !wide) { zone = "board"; }
      else if (dir === "left" && wide) { zone = "board"; }
    }
    const hit = (x, y) => pad.findIndex((p) => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h);

    hud();
    return {
      get animating() { return !!flash; },
      update(dt) { if (flash) { flash.t -= dt; if (flash.t <= 0) flash = null; } },
      button(b) {
        if (zone === "pad") {
          if (["up", "down", "left", "right"].includes(b)) padMove(b);
          else if (b === "a") usePad(pad[padSel]);
          else if (b === "b") zone = "board";
          else if (b === "c") usePad(pad.find((p) => p.kind === "notes"));
          ctx.dirty();
          return;
        }
        const r = ROW(cur), c = COL(cur);
        if (b === "up") cur = ((r + 8) % 9) * 9 + c;
        else if (b === "down") cur = ((r + 1) % 9) * 9 + c;
        else if (b === "left") cur = r * 9 + (c + 8) % 9;
        else if (b === "right") cur = r * 9 + (c + 1) % 9;
        else if (b === "a") { zone = "pad"; const v = st.grid[cur]; padSel = v ? v - 1 : padSel; ctx.sfx("select"); }
        else if (b === "b") setCell(cur, 0);
        else if (b === "c") { st.notesMode = !st.notesMode; hud(); }
        if (["up", "down", "left", "right"].includes(b)) ctx.sfx("move");
        ctx.dirty();
      },
      key(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) { if ((e.key === "z" || e.key === "Z") && !e.altKey) { doUndo(); return true; } return false; }
        const k = e.key;
        if (/^[1-9]$/.test(k)) { setCell(cur, Number(k), st.notesMode !== e.shiftKey); zone = "board"; return true; }
        if (k === "0" || k === "Delete" || k === "Backspace") { setCell(cur, 0); return true; }
        if (k === "n" || k === "N") { st.notesMode = !st.notesMode; hud(); ctx.save(); return true; }
        if (k === "h" || k === "H") { hint(); return true; }
        if (k === "u" || k === "U") { doUndo(); return true; }
        if (k === "m" || k === "M") return false;
        return false;
      },
      pointer(type, x, y) {
        if (type !== "down") return;
        if (x >= BX && x < BX + B && y >= BY && y < BY + B) { cur = Math.floor((y - BY) / S) * 9 + Math.floor((x - BX) / S); zone = "board"; ctx.sfx("move"); }
        else { const k = hit(x, y); if (k >= 0) { padSel = k; usePad(pad[k]); zone = "board"; } }
        ctx.dirty();
      },
      serialize: () => st,
      draw(g) {
        const t = performance.now() / 1000;
        g.fillStyle = C.bg; g.fillRect(0, 0, ctx.W, ctx.H);
        fillPanel(g, BX - 6, BY - 6, B + 12, B + 12, 14, C.panel);
        const cv = st.grid[cur];
        for (let i = 0; i < 81; i++) {
          const x = BX + COL(i) * S, y = BY + ROW(i) * S;
          let bg = null;
          if (ROW(i) === ROW(cur) || COL(i) === COL(cur) || BOX(i) === BOX(cur)) bg = alpha(hexOf(C.accent), 0.07);
          if (cv && st.grid[i] === cv) bg = alpha(hexOf(C.accent), 0.2);
          if (i === cur) bg = alpha(hexOf(C.accent), 0.32);
          if (flash && flash.cells.has(i)) bg = alpha("#ffd23f", 0.5 * Math.min(1, flash.t * 2));
          if (st.check && wrong(i)) bg = ctx.pal.id === "standard" ? "rgba(229,72,77,.22)" : alpha(BAD, 0.22);
          if (bg) { g.fillStyle = bg; g.fillRect(x, y, S, S); }
          const v = st.grid[i];
          if (v) text(g, String(v), x + S / 2, y + S / 2 + 2, { size: 32, weight: st.puzzle[i] ? 800 : 600, color: st.puzzle[i] ? C.text : st.check && wrong(i) ? BAD : USER });
          if (v && !st.puzzle[i] && st.check && wrong(i) && ctx.pal.shapes) { g.strokeStyle = BAD; g.lineWidth = 3; g.beginPath(); g.moveTo(x + S * 0.3, y + S * 0.82); g.lineTo(x + S * 0.7, y + S * 0.82); g.stroke(); } // underline, not just colour
          else if (st.notes[i]) for (let d = 1; d <= 9; d++) if (st.notes[i] & (1 << d)) text(g, String(d), x + ((d - 1) % 3 + 0.5) * S / 3, y + (Math.floor((d - 1) / 3) + 0.55) * S / 3, { size: 13, weight: 600, color: cv === d ? C.accent : C.muted });
        }
        g.strokeStyle = C.line; g.lineWidth = 1;
        for (let k = 1; k < 9; k++) if (k % 3) { line(g, BX + k * S, BY, BX + k * S, BY + B); line(g, BX, BY + k * S, BX + B, BY + k * S); }
        g.strokeStyle = C.text; g.lineWidth = 2.5;
        for (let k = 0; k <= 9; k += 3) { line(g, BX + k * S, BY, BX + k * S, BY + B); line(g, BX, BY + k * S, BX + B, BY + k * S); }
        if (zone === "board") focusRing(g, BX + COL(cur) * S + 2, BY + ROW(cur) * S + 2, S - 4, S - 4, C.accent, t, 6);
        // pad
        pad.forEach((p, k) => {
          const on = p.kind === "notes" && st.notesMode;
          const left = p.kind === "digit" ? remaining(p.d) : 1;
          g.globalAlpha = left <= 0 ? 0.35 : 1;
          fillPanel(g, p.x, p.y, p.w, p.h, 12, on ? C.accent : C.panel);
          if (p.kind === "digit") {
            text(g, String(p.d), p.x + p.w / 2, p.y + p.h / 2 - 4, { size: Math.min(34, p.w * 0.6), weight: 700, color: USER });
            text(g, left > 0 ? String(left) : "✓", p.x + p.w / 2, p.y + p.h - 11, { size: 11, weight: 600, color: C.muted });
          } else text(g, p.label + (p.kind === "notes" ? (st.notesMode ? " on" : " off") : ""), p.x + p.w / 2, p.y + p.h / 2, { size: 16, weight: 700, color: on ? "#fff" : C.text });
          g.globalAlpha = 1;
          if (zone === "pad" && k === padSel) focusRing(g, p.x - 2, p.y - 2, p.w + 4, p.h + 4, C.accent, t, 12);
        });
      },
    };
  },
};
function line(g, a, b, c, d) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
function fillPanel(g, x, y, w, h, r, color) { g.fillStyle = color; rr(g, x, y, w, h, r).fill(); }
// Theme colours may come back as rgb()/named; alpha() wants #rrggbb.
function hexOf(c) {
  if (/^#[0-9a-f]{6}$/i.test(c)) return c;
  if (/^#[0-9a-f]{3}$/i.test(c)) return "#" + c.slice(1).split("").map((x) => x + x).join("");
  const m = c.match(/\d+/g);
  return m ? "#" + m.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, "0")).join("") : "#e5484d";
}
