// Even Keel — fill the grid with suns and moons: no three in a line, balanced lines, no twin lines.
import { SIZES, EMPTY, SUN, MOON, generate, solved, hint as findHint, ruleBreaks } from "../logic/evenkeel.js";
import { text, fillRR, rr, circle, particles, alpha, TAU } from "../lib/draw.js";

const NAME = { [SUN]: "sun", [MOON]: "moon", [EMPTY]: "empty" };
const UNDO_CAP = 300;

export default {
  size: (aspect) => (aspect >= 1.2 ? [980, 680] : [600, Math.round(Math.min(1100, Math.max(820, 600 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    let st;
    if (saved) {
      const n = saved.n;
      const ok = SIZES.includes(n) && [saved.givens, saved.sol, saved.grid].every((a) => Array.isArray(a) && a.length === n * n && a.every((v) => v === -1 || v === 0 || v === 1)) && solved(saved.sol, n);
      if (!ok) throw new Error("bad save");
      st = { n, givens: saved.givens.slice(), sol: saved.sol.slice(), grid: saved.grid.slice(), hints: saved.hints | 0, undo: Array.isArray(saved.undo) ? saved.undo.filter((u) => Array.isArray(u) && u.length === 3).slice(-UNDO_CAP) : [] };
      st.givens.forEach((v, i) => { if (v !== EMPTY) st.grid[i] = v; });
    } else {
      const n = SIZES[ctx.diff] ?? 8;
      const p = generate(ctx.rng, n);
      st = { n, givens: p.givens, sol: p.solution, grid: p.givens.slice(), hints: 0, undo: [] };
    }
    const n = st.n;
    const showErr = ctx.opt("errors") !== "off";

    const BS = wide ? Math.min(H - 60, W - 360) : Math.min(W - 40, H - 260);
    const T = BS / n;
    const BX = wide ? 40 : (W - BS) / 2, BY = wide ? (H - BS) / 2 : 30;
    const panel = wide ? { x: BX + BS + 36, w: W - (BX + BS + 36) - 30 } : { x: 20, w: W - 40 };
    const btns = (() => {
      const list = [["undo", "Undo (U)"], ["hint", "Hint (H)"]];
      if (wide) return list.map(([k, l], i) => ({ k, l, x: panel.x, y: BY + BS - 140 + i * 76, w: panel.w, h: 62 }));
      const w = (W - 60) / 2;
      return list.map(([k, l], i) => ({ k, l, x: 20 + i * (w + 20), y: BY + BS + 24, w, h: 66 }));
    })();

    let cx = 0, cy = 0, cursorOn = !!ctx.tv, done = false, hintCell = -1, msg = "", errs = new Set(), givenToast = 0;
    const pop = new Map();
    const fx = particles(ctx.lowFx ? 40 : 200);
    const isGiven = (i) => st.givens[i] !== EMPTY;
    const filled = () => st.grid.filter((v) => v !== EMPTY).length;
    function hud() { ctx.hud({ Size: `${n}×${n}`, Filled: `${filled()}/${n * n}`, Hints: st.hints }); }
    function refresh() { errs = showErr ? ruleBreaks(st.grid, n) : new Set(); }
    const cellText = (i) => `Row ${((i / n) | 0) + 1}, column ${(i % n) + 1}, ${NAME[st.grid[i]]}${isGiven(i) ? ", given" : ""}`;

    function set(i, v, record = true) {
      if (done || i < 0 || i >= n * n) return;
      if (isGiven(i)) {
        ctx.sfx("error");
        if (performance.now() - givenToast > 3000) { givenToast = performance.now(); ctx.toast("That one is given and can't change."); }
        return;
      }
      if (st.grid[i] === v) return;
      if (record) { st.undo.push([i, st.grid[i], v]); if (st.undo.length > UNDO_CAP) st.undo.shift(); }
      st.grid[i] = v;
      if (!ctx.reducedMotion) pop.set(i, 0);
      if (i === hintCell) { hintCell = -1; msg = ""; }
      ctx.sfx(v === EMPTY ? "click" : v === SUN ? "place" : "flip", { pitch: v === SUN ? 1.1 : 0.9 });
      ctx.haptic("tap");
      refresh(); hud(); ctx.save();
      if (errs.has(i)) ctx.announce(cellText(i) + ". That breaks a rule.");
      checkWin();
    }
    const cycle = (i) => set(i, st.grid[i] === EMPTY ? SUN : st.grid[i] === SUN ? MOON : EMPTY);
    function checkWin() {
      if (st.grid.every((v, i) => v === st.sol[i]) || solved(st.grid, n)) {
        done = true; hintCell = -1;
        ctx.sfx("combo");
        if (n >= 8 && !st.hints) ctx.badge("nohint");
        if (n === 10) ctx.badge("big");
        if (n === 6 && ctx.time < 90) ctx.badge("fast");
        if (!ctx.lowFx) for (let k = 0; k < 24; k++) { const i = (Math.random() * n * n) | 0; fx.burst(BX + (i % n + 0.5) * T, BY + (((i / n) | 0) + 0.5) * T, { n: 5, color: ["#ffd23f", "#e8f1ff", "#7de0d2"], speed: 100, life: 0.8 }); }
        ctx.later(() => ctx.end({ won: true, title: "Perfectly balanced!", detail: `${n}×${n}${st.hints ? ` · ${st.hints} hint${st.hints > 1 ? "s" : ""}` : " · no hints"}` }), ctx.reducedMotion ? 700 : 1400);
      }
    }
    function undo() {
      if (done || !st.undo.length) return;
      const [i, from] = st.undo.pop();
      st.grid[i] = from;
      ctx.sfx("flip"); refresh(); hud(); ctx.save();
      ctx.announce("Undo. " + cellText(i));
    }
    function hint() {
      if (done) return;
      const h = findHint(st.grid, n, st.sol);
      if (!h) return;
      st.hints++;
      hintCell = h.i;
      cx = h.i % n; cy = (h.i / n) | 0;
      if (h.kind === "reveal") { set(h.i, h.v); hintCell = h.i; msg = `Free cell: a ${NAME[h.v]}.`; }
      else if (h.kind === "wrong") msg = h.text + " Try the other symbol or clear it.";
      else msg = h.text;
      ctx.sfx("power"); hud(); ctx.save();
      ctx.announce(`Hint, row ${cy + 1}, column ${cx + 1}: ${msg}`);
    }
    function press(k) { if (k === "undo") undo(); else hint(); }
    const btnAt = (x, y) => btns.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    const cellAt = (x, y) => { const c = Math.floor((x - BX) / T), r = Math.floor((y - BY) / T); return c < 0 || r < 0 || c >= n || r >= n ? -1 : r * n + c; };

    refresh(); hud();

    return {
      get animating() { return pop.size > 0 || fx.list.length > 0 || cursorOn || hintCell >= 0 || done; },
      update(dt) {
        for (const [k, v] of pop) { if (v + dt * 7 >= 1) pop.delete(k); else pop.set(k, v + dt * 7); }
        fx.update(dt);
      },
      button(b, p, repeat) {
        const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[b];
        if (d) {
          if (!cursorOn) cursorOn = true;
          else { cx = Math.max(0, Math.min(n - 1, cx + d[0])); cy = Math.max(0, Math.min(n - 1, cy + d[1])); }
          ctx.sfx("move"); ctx.announce(cellText(cy * n + cx));
        } else if (b === "a" && !repeat) { cursorOn = true; cycle(cy * n + cx); }
        else if (b === "b" && !repeat) undo();
        else if (b === "c" && !repeat) hint();
      },
      key(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) { if ((e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "Z")) { undo(); return true; } return false; }
        const k = e.key.toLowerCase(), i = cy * n + cx;
        if (k === "1" || k === "s") { cursorOn = true; set(i, SUN); return true; }
        if (k === "2" || k === "m") { cursorOn = true; set(i, MOON); return true; }
        if (k === "0" || k === "backspace" || k === "delete") { cursorOn = true; set(i, EMPTY); return true; }
        if (k === "h") { hint(); return true; }
        if (k === "u") { undo(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "down" || done) return;
        const b = btnAt(x, y);
        if (b) { press(b.k); return; }
        const i = cellAt(x, y);
        if (i >= 0) { cursorOn = false; cx = i % n; cy = (i / n) | 0; cycle(i); }
      },
      serialize: () => ({ n, givens: st.givens, sol: st.sol, grid: st.grid, hints: st.hints, undo: st.undo.slice(-UNDO_CAP) }),
      get debug() { return { n, grid: st.grid.slice(), sol: st.sol.slice(), givens: st.givens.slice(), done, BX, BY, T, btns }; },
      _solve() { st.sol.forEach((v, i) => { if (!isGiven(i)) st.grid[i] = v; }); refresh(); checkWin(); },
      draw(g) { drawAll(g); },
    };

    function sun(g, x, y, r, given) {
      g.save();
      g.strokeStyle = given ? "#c79a12" : "#ffcf33"; g.lineWidth = Math.max(2, r * 0.16); g.lineCap = "round";
      for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78); g.lineTo(x + Math.cos(a) * r * 1.08, y + Math.sin(a) * r * 1.08); g.stroke(); }
      circle(g, x, y, r * 0.58, given ? "#d9a514" : "#ffd23f");
      g.restore();
    }
    function moon(g, x, y, r, given) {
      g.save();
      g.fillStyle = given ? "#aeb9cc" : "#e8f1ff";
      g.beginPath(); g.rect(x - r * 2, y - r * 2, r * 4, r * 4); g.arc(x + r * 0.42, y - r * 0.28, r * 0.62, 0, TAU); g.clip("evenodd");
      g.beginPath(); g.arc(x, y, r * 0.8, 0, TAU); g.fill();
      g.restore();
    }
    function drawAll(g) {
      const t = performance.now() / 1000;
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#14514a"); bg.addColorStop(1, "#08221f");
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      fillRR(g, BX - 10, BY - 10, BS + 20, BS + 20, 16, "#0a2e2a");
      for (let i = 0; i < n * n; i++) {
        const c = i % n, r = (i / n) | 0, x = BX + c * T, y = BY + r * T, v = st.grid[i], gv = isGiven(i);
        fillRR(g, x + 2, y + 2, T - 4, T - 4, T * 0.14, gv ? "#0f3c37" : "#1c5b54");
        if (errs.has(i)) {
          fillRR(g, x + 2, y + 2, T - 4, T - 4, T * 0.14, alpha(ctx.pal.bad, 0.42));
          if (ctx.pal.shapes) {
            g.save(); rr(g, x + 2, y + 2, T - 4, T - 4, T * 0.14).clip();
            g.strokeStyle = alpha(ctx.pal.bad, 0.9); g.lineWidth = 2;
            for (let k = -T; k < T; k += 9) { g.beginPath(); g.moveTo(x + k, y + T); g.lineTo(x + k + T, y); g.stroke(); }
            g.restore();
            g.strokeStyle = ctx.pal.bad; g.lineWidth = 3; rr(g, x + 3, y + 3, T - 6, T - 6, T * 0.14).stroke();
          }
        }
        const k = pop.has(i) ? 0.6 + 0.4 * pop.get(i) : 1;
        if (v === SUN) sun(g, x + T / 2, y + T / 2, T * 0.36 * k, gv);
        else if (v === MOON) moon(g, x + T / 2, y + T / 2, T * 0.38 * k, gv);
        if (gv) circle(g, x + T - T * 0.16, y + T * 0.16, Math.max(2, T * 0.05), "rgba(255,255,255,.35)");
        if (i === hintCell) { g.strokeStyle = ctx.reducedMotion ? "#7ce0ff" : `rgba(124,224,255,${0.6 + 0.4 * Math.sin(t * 7)})`; g.lineWidth = 4; rr(g, x + 1, y + 1, T - 2, T - 2, T * 0.16).stroke(); }
      }
      // guide lines at the half
      if (cursorOn && !done) {
        const x = BX + cx * T, y = BY + cy * T;
        g.save(); g.strokeStyle = "#fff"; g.lineWidth = 3 + (ctx.reducedMotion ? 0 : Math.sin(t * 6)); rr(g, x + 1, y + 1, T - 2, T - 2, T * 0.16).stroke(); g.restore();
      }
      fx.draw(g);
      for (const b of btns) {
        const on = b.k === "undo" ? st.undo.length > 0 && !done : !done;
        fillRR(g, b.x, b.y, b.w, b.h, 16, on ? "rgba(255,255,255,.14)" : "rgba(255,255,255,.05)");
        text(g, b.l, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: 19, color: on ? "#e9fffb" : "#5d8a84" });
      }
      const rules = "No three alike in a line · equal suns and moons in every line · no twin lines";
      if (wide) {
        text(g, "Even Keel", panel.x, BY + 18, { size: 24, color: "#e9fffb", align: "left" });
        wrap(g, rules, panel.x, BY + 58, panel.w, 16, "#a8d8d0", "left");
        if (msg) wrap(g, msg, panel.x, BY + 180, panel.w, 17, "#ffe08a", "left");
      } else {
        const y0 = BY + BS + 120;
        wrap(g, msg || rules, W / 2, y0, W - 40, 17, msg ? "#ffe08a" : "#a8d8d0", "center");
      }
    }
    function wrap(g, s, x, y, w, size, color, align) {
      g.font = `600 ${size}px system-ui, sans-serif`;
      const words = s.split(" "), out = [];
      let line = "";
      for (const wd of words) { const tst = line ? line + " " + wd : wd; if (g.measureText(tst).width > w - 6 && line) { out.push(line); line = wd; } else line = tst; }
      if (line) out.push(line);
      out.forEach((l, k) => text(g, l, x, y + k * (size + 6), { size, color, weight: 600, align }));
    }
  },
};
