// Dial Lock — crack a secret combination of symbols from the lock's feedback lights.
import { level, score, generate, validGuess, countRemaining, revealDial, MAX_TRIES } from "../logic/dial.js";
import { text, fillRR, rr, circle, focusRing, particles, shade, TAU } from "../lib/draw.js";

const SHAPE_NAMES = ["circle", "square", "triangle", "diamond", "star", "hexagon", "heart", "cross"];

export function drawSymbol(g, s, x, y, r, color, digit = true) {
  g.save();
  g.fillStyle = color; g.strokeStyle = "rgba(0,0,0,.45)"; g.lineWidth = Math.max(1.5, r * 0.08);
  g.beginPath();
  if (s === 0) g.arc(x, y, r, 0, TAU);
  else if (s === 1) { const k = r * 0.86; g.rect(x - k, y - k, k * 2, k * 2); }
  else if (s === 2) { g.moveTo(x, y - r); g.lineTo(x + r * 0.95, y + r * 0.75); g.lineTo(x - r * 0.95, y + r * 0.75); g.closePath(); }
  else if (s === 3) { g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); }
  else if (s === 4) { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; i ? g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) : g.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }
  else if (s === 5) { for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; i ? g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); }
  else if (s === 6) { g.moveTo(x, y + r * 0.85); g.bezierCurveTo(x - r * 1.3, y - r * 0.1, x - r * 0.6, y - r * 1.1, x, y - r * 0.4); g.bezierCurveTo(x + r * 0.6, y - r * 1.1, x + r * 1.3, y - r * 0.1, x, y + r * 0.85); g.closePath(); }
  else { const w = r * 0.38; g.moveTo(x - w, y - r); g.lineTo(x + w, y - r); g.lineTo(x + w, y - w); g.lineTo(x + r, y - w); g.lineTo(x + r, y + w); g.lineTo(x + w, y + w); g.lineTo(x + w, y + r); g.lineTo(x - w, y + r); g.lineTo(x - w, y + w); g.lineTo(x - r, y + w); g.lineTo(x - r, y - w); g.lineTo(x - w, y - w); g.closePath(); }
  g.fill(); g.stroke();
  if (digit && r >= 9) text(g, String(s + 1), x, y + (s === 2 ? r * 0.2 : 0) + 1, { size: Math.round(r * 0.72), color: "#15111f", weight: 800 });
  g.restore();
}

export default {
  size: (aspect) => (aspect >= 1.2 ? [1000, 640] : [600, Math.round(Math.min(1150, Math.max(900, 600 / aspect)))]),
  touch: "none",
  create(ctx, saved) {
    const lv = level(ctx.diff);
    const N = lv.dials, K = lv.symbols;
    const W = ctx.W, H = ctx.H, wide = W > H;
    const col = (s) => ctx.pal.series[s % ctx.pal.series.length];
    const symName = (s) => `${SHAPE_NAMES[s]} (${s + 1})`;

    let st;
    if (saved) {
      if (!Array.isArray(saved.secret) || !validGuess(lv, saved.secret) || !Array.isArray(saved.hist) || !Array.isArray(saved.entry) || saved.entry.length !== N) throw new Error("bad save");
      for (const h of saved.hist) if (!validGuess(lv, h.guess)) throw new Error("bad save");
      st = { secret: saved.secret.slice(), hist: saved.hist.map((h) => ({ guess: h.guess.slice(), ...score(saved.secret, h.guess) })), entry: saved.entry.map((v) => (Number.isInteger(v) && v >= 0 && v < K ? v : null)), sel: Math.min(N - 1, Math.max(0, saved.sel | 0)), hints: saved.hints | 0, revealed: Array.isArray(saved.revealed) ? saved.revealed.filter((r) => r && r.dial >= 0 && r.dial < N) : [], remaining: saved.remaining ?? null };
    } else st = { secret: generate(ctx.rng, lv), hist: [], entry: new Array(N).fill(null), sel: 0, hints: 0, revealed: [], remaining: null };

    let done = false, cursorOn = !!ctx.tv, pegAnim = ctx.reducedMotion ? 99 : 0, msg = "", shake = 0, focus = "dials", trayCur = 0;
    const fx = particles(ctx.lowFx ? 40 : 160);

    /* ------------------------------------------------------------ layout */
    const rowsH = wide ? Math.min(56, (H - 60) / MAX_TRIES) : Math.min(46, (H * 0.46) / MAX_TRIES);
    const hist = wide ? { x: 28, y: 30, w: 450, rh: rowsH } : { x: 24, y: 20, w: W - 48, rh: rowsH };
    const right = wide ? { x: 510, w: W - 540 } : { x: 24, w: W - 48 };
    const dialY = wide ? 150 : hist.y + rowsH * MAX_TRIES + 104;
    const dialR = Math.min(wide ? 52 : 50, (right.w - 20) / N / 2 - 8);
    const dialX = (i) => right.x + right.w / 2 + (i - (N - 1) / 2) * (dialR * 2 + 14);
    const trayY = dialY + dialR + (wide ? 70 : 62);
    const perRow = wide ? K : Math.min(K, K > 6 ? 4 : K);
    const trayR = Math.min(34, (right.w - 20) / perRow / 2 - 6);
    const trayPos = (s) => { const r = Math.floor(s / perRow), c = s % perRow, inRow = Math.min(perRow, K - r * perRow); return [right.x + right.w / 2 + (c - (inRow - 1) / 2) * (trayR * 2 + 12), trayY + r * (trayR * 2 + 14)]; };
    const trayRows = Math.ceil(K / perRow);
    const btnY = trayY + trayRows * (trayR * 2 + 14) + 18;
    const bw = Math.min(170, (right.w - 24) / 3);
    const btns = [["try", "Try"], ["hint", "Hint (H)"], ["clear", "Clear"]].map(([k, l], i) => ({ k, l, x: right.x + right.w / 2 + (i - 1) * (bw + 12) - bw / 2, y: btnY, w: bw, h: 60 }));

    const tries = () => st.hist.length;
    function hud() { ctx.hud({ Tries: `${tries()}/${MAX_TRIES}`, Hints: st.hints }); }
    const full = () => st.entry.every((v) => v != null);
    const isRevealed = (i) => st.revealed.some((r) => r.dial === i);
    function prefill() { for (const r of st.revealed) st.entry[r.dial] = r.symbol; }

    function sayDial() { const v = st.entry[st.sel]; ctx.announce(`Dial ${st.sel + 1}: ${v == null ? "empty" : symName(v)}${isRevealed(st.sel) ? ", revealed" : ""}`); }
    function setDial(i, v) {
      if (done) return;
      if (isRevealed(i) && v !== st.entry[i]) { ctx.sfx("error"); ctx.toast("That dial was revealed by a hint."); return; }
      st.entry[i] = v; ctx.sfx(v == null ? "click" : "select", { pitch: 0.8 + (v ?? 0) * 0.06 }); ctx.save();
    }
    function nextEmpty(from) { for (let k = 1; k <= N; k++) { const i = (from + k) % N; if (st.entry[i] == null) return i; } return from; }
    function place(s) {
      if (done) return;
      let i = st.entry[st.sel] == null || !isRevealed(st.sel) ? st.sel : nextEmpty(st.sel);
      if (isRevealed(i)) return;
      setDial(i, s);
      st.sel = nextEmpty(i);
      ctx.announce(`Dial ${i + 1}: ${symName(s)}`);
    }
    function tryCode() {
      if (done) return;
      if (!full()) { st.sel = st.entry.findIndex((v) => v == null); ctx.sfx("error"); msg = "Set every dial first."; ctx.toast(msg); sayDial(); return; }
      if (!validGuess(lv, st.entry)) { ctx.sfx("error"); shake = 0.4; msg = "No repeated symbols on this lock."; ctx.toast(msg); return; }
      const guess = st.entry.slice(), r = score(st.secret, guess);
      st.hist.push({ guess, ...r });
      st.remaining = null;
      pegAnim = ctx.reducedMotion ? 99 : 0;
      ctx.sfx(r.exact === N ? "combo" : r.exact ? "coin" : r.near ? "flip" : "thud");
      ctx.haptic("tap");
      ctx.announce(`Try ${tries()}: ${r.exact} right place, ${r.near} wrong place${r.exact === N ? ". Unlocked!" : ""}`);
      msg = "";
      if (r.exact === N) return win();
      if (tries() >= MAX_TRIES) return lose();
      st.entry = new Array(N).fill(null); prefill(); st.sel = st.entry.findIndex((v) => v == null); if (st.sel < 0) st.sel = 0;
      hud(); ctx.save();
    }
    function win() {
      done = true; hud();
      const t = tries();
      if (ctx.diff === 1 && t <= 3) ctx.badge("three");
      if (ctx.diff === 2 && !st.hints) ctx.badge("nohint");
      if (t === MAX_TRIES) ctx.badge("last");
      if (!ctx.lowFx) for (let i = 0; i < N; i++) fx.burst(dialX(i), dialY, { n: 14, color: ["#ffd23f", "#fff3b0", col(st.secret[i])], speed: 160, life: 0.9 });
      ctx.later(() => ctx.end({ won: true, score: t, title: t <= 3 ? "Cracked it!" : "Unlocked!", detail: `${t} ${t === 1 ? "try" : "tries"}${st.hints ? ` · ${st.hints} hint${st.hints > 1 ? "s" : ""}` : ""}` }), ctx.reducedMotion ? 600 : 1400);
    }
    function lose() {
      done = true; hud();
      const code = st.secret.map(symName).join(", ");
      ctx.later(() => ctx.end({ won: false, title: "The lock held", detail: "The code was " + code }), 1200);
    }
    function hint() {
      if (done) return;
      if (st.hints === 0 || st.revealed.length >= N - 1) {
        st.remaining = countRemaining(lv, st.hist);
        st.hints++;
        msg = st.remaining === 1 ? "Only one code still fits everything you've seen!" : `${st.remaining.toLocaleString()} codes still fit everything you've seen.` + (st.revealed.length < N - 1 ? " Ask again to reveal a dial." : "");
      } else {
        const r = revealDial(lv, st.hist, st.secret, st.revealed.map((x) => x.dial));
        if (!r) return;
        st.revealed.push({ dial: r.dial, symbol: r.symbol });
        st.hints++;
        st.entry[r.dial] = r.symbol;
        if (st.sel === r.dial) st.sel = nextEmpty(r.dial);
        msg = `Dial ${r.dial + 1} is the ${symName(r.symbol)}.`;
      }
      ctx.sfx("power"); ctx.announce(msg); hud(); ctx.save();
    }
    function clearDial() { if (done) return; if (isRevealed(st.sel)) return; if (st.entry[st.sel] == null) { st.sel = (st.sel + N - 1) % N; if (!isRevealed(st.sel)) setDial(st.sel, null); } else setDial(st.sel, null); sayDial(); }
    function press(k) { if (k === "try") tryCode(); else if (k === "hint") hint(); else clearDial(); }

    prefill();
    hud();

    return {
      get animating() { return !done || fx.list.length > 0; },
      update(dt) { pegAnim += dt * 4; shake = Math.max(0, shake - dt); fx.update(dt); },
      button(b, p, repeat) {
        if (done) return;
        if (b === "left" || b === "right") {
          if (!cursorOn) { cursorOn = true; sayDial(); return; }
          st.sel = (st.sel + (b === "left" ? N - 1 : 1)) % N; ctx.sfx("move"); sayDial();
        } else if (b === "up" || b === "down") {
          cursorOn = true;
          if (isRevealed(st.sel)) { ctx.sfx("error"); return; }
          const v = st.entry[st.sel];
          const nv = v == null ? (b === "up" ? 0 : K - 1) : (v + (b === "up" ? 1 : K - 1)) % K;
          setDial(st.sel, nv); sayDial();
        } else if (b === "a" && !repeat) { cursorOn = true; tryCode(); }
        else if (b === "b" && !repeat) clearDial();
        else if (b === "c" && !repeat) hint();
      },
      key(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return false;
        const k = e.key;
        if (/^[1-8]$/.test(k)) { const s = Number(k) - 1; if (s < K) { cursorOn = true; place(s); } else ctx.sfx("error"); return true; }
        if (k === "Backspace" || k === "Delete") { clearDial(); return true; }
        if (k === "h" || k === "H") { hint(); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "down" || done) return;
        cursorOn = false;
        const b = btns.find((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
        if (b) { press(b.k); return; }
        for (let s = 0; s < K; s++) { const [tx, ty] = trayPos(s); if (Math.hypot(x - tx, y - ty) <= trayR + 6) { place(s); return; } }
        for (let i = 0; i < N; i++) if (Math.hypot(x - dialX(i), y - dialY) <= dialR + 6) {
          if (st.entry[i] != null && !isRevealed(i)) setDial(i, null);
          st.sel = i; sayDial(); return;
        }
      },
      serialize: () => ({ secret: st.secret, hist: st.hist.map((h) => ({ guess: h.guess })), entry: st.entry, sel: st.sel, hints: st.hints, revealed: st.revealed, remaining: st.remaining }),
      get debug() { return { secret: st.secret.slice(), hist: st.hist, entry: st.entry.slice(), done, tray: Array.from({ length: K }, (_, s) => trayPos(s)), btns }; },
      draw(g) { drawAll(g); },
    };

    function pegs(g, x, y, r, exact, near, k = 99) {
      const sz = Math.min(9, r);
      for (let i = 0; i < N; i++) {
        const px = x + (i % 3) * (sz * 2.5), py = y + Math.floor(i / 3) * (sz * 2.5) - (N > 3 ? sz * 1.25 : 0);
        if (i >= k) { circle(g, px, py, sz * 0.35, "rgba(255,255,255,.12)"); continue; }
        if (i < exact) { circle(g, px, py, sz, "#ffd23f"); g.strokeStyle = "#7a5a00"; g.lineWidth = 1.5; g.beginPath(); g.arc(px, py, sz, 0, TAU); g.stroke(); }
        else if (i < exact + near) { g.strokeStyle = "#ffd23f"; g.lineWidth = 2.6; g.beginPath(); g.arc(px, py, sz - 1.3, 0, TAU); g.stroke(); }
        else circle(g, px, py, sz * 0.35, "rgba(255,255,255,.25)");
      }
    }
    function drawAll(g) {
      const t = performance.now() / 1000;
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#241a44"); bg.addColorStop(1, "#0e0a1e");
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      // history board
      fillRR(g, hist.x - 10, hist.y - 10, hist.w + 20, hist.rh * MAX_TRIES + 20, 16, "rgba(0,0,0,.28)");
      const symR = Math.min(hist.rh * 0.36, 20);
      for (let r = 0; r < MAX_TRIES; r++) {
        const y = hist.y + r * hist.rh + hist.rh / 2, h0 = st.hist[r];
        if (r === tries() && !done) fillRR(g, hist.x - 4, y - hist.rh / 2 + 2, hist.w + 8, hist.rh - 4, 10, "rgba(255,255,255,.07)");
        text(g, String(r + 1), hist.x + 14, y, { size: 15, color: "rgba(230,220,255,.45)" });
        for (let i = 0; i < N; i++) {
          const x = hist.x + 50 + i * (symR * 2 + 10);
          if (h0) drawSymbol(g, h0.guess[i], x, y, symR, col(h0.guess[i]));
          else circle(g, x, y, 4, "rgba(255,255,255,.12)");
        }
        if (h0) pegs(g, hist.x + hist.w - 3 * Math.min(9, symR) * 2.5 + 4, y, symR, h0.exact, h0.near, r === tries() - 1 ? Math.floor(pegAnim) : 99);
      }
      // dials
      const sx = shake > 0 ? Math.sin(t * 60) * 6 * shake : 0;
      for (let i = 0; i < N; i++) {
        const x = dialX(i) + sx, y = dialY, v = st.entry[i];
        circle(g, x, y + 4, dialR, "#0b0818");
        const gr = g.createRadialGradient(x - dialR * 0.3, y - dialR * 0.3, 4, x, y, dialR);
        gr.addColorStop(0, "#8d7fbd"); gr.addColorStop(1, "#3b2f66");
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, dialR, 0, TAU); g.fill();
        for (let k = 0; k < 12; k++) { const a = (k * Math.PI) / 6; g.strokeStyle = "rgba(20,14,40,.6)"; g.lineWidth = 2; g.beginPath(); g.moveTo(x + Math.cos(a) * dialR * 0.82, y + Math.sin(a) * dialR * 0.82); g.lineTo(x + Math.cos(a) * dialR * 0.95, y + Math.sin(a) * dialR * 0.95); g.stroke(); }
        circle(g, x, y, dialR * 0.7, "#1d1538");
        if (v != null) drawSymbol(g, v, x, y, dialR * 0.48, col(v));
        else text(g, "?", x, y + 2, { size: dialR * 0.6, color: "rgba(230,220,255,.3)" });
        if (isRevealed(i)) { fillRR(g, x - 26, y - dialR - 26, 52, 20, 10, "#ffd23f"); text(g, "HINT", x, y - dialR - 16, { size: 12, color: "#3a2a00", weight: 800 }); }
        if (i === st.sel && !done) { g.strokeStyle = cursorOn ? "#5ec8ff" : "rgba(255,255,255,.75)"; g.lineWidth = cursorOn ? 4 + Math.sin(t * 6) : 3; g.beginPath(); g.arc(x, y, dialR + 7, 0, TAU); g.stroke(); }
        text(g, String(i + 1), x, y + dialR + 18, { size: 13, color: "rgba(230,220,255,.5)" });
      }
      // tray
      for (let s = 0; s < K; s++) {
        const [x, y] = trayPos(s);
        circle(g, x, y, trayR + 4, "rgba(255,255,255,.08)");
        drawSymbol(g, s, x, y, trayR * 0.8, col(s));
      }
      // buttons
      for (const b of btns) {
        const on = b.k === "try" ? full() && !done : !done;
        fillRR(g, b.x, b.y, b.w, b.h, 16, b.k === "try" && on ? "#ffd23f" : on ? "rgba(255,255,255,.13)" : "rgba(255,255,255,.05)");
        text(g, b.l, b.x + b.w / 2, b.y + b.h / 2 + 1, { size: 19, color: b.k === "try" && on ? "#2a1e00" : on ? "#efe8ff" : "#6f6590" });
      }
      // message
      const info = msg || (done ? "" : tries() === 0 ? `Find the ${N}-symbol code${lv.repeats ? " (symbols may repeat)" : " (no repeats)"}.` : `${MAX_TRIES - tries()} ${MAX_TRIES - tries() === 1 ? "try" : "tries"} left`);
      wrap(g, info, right.x + right.w / 2, btnY + 90, right.w, 17, "#d8ccff");
      if (wide) text(g, "● right place   ○ wrong place", right.x + right.w / 2, 40, { size: 16, color: "#bfb2e6", weight: 600 });
      else text(g, "● right place   ○ wrong place", W / 2, hist.y + hist.rh * MAX_TRIES + 28, { size: 15, color: "#bfb2e6", weight: 600 });
      fx.draw(g);
    }
    function wrap(g, s, x, y, w, size, color) {
      if (!s) return;
      g.font = `600 ${size}px system-ui, sans-serif`;
      const words = s.split(" "), out = [];
      let line = "";
      for (const wd of words) { const tst = line ? line + " " + wd : wd; if (g.measureText(tst).width > w - 10 && line) { out.push(line); line = wd; } else line = tst; }
      if (line) out.push(line);
      out.forEach((l, k) => text(g, l, x, y + k * (size + 6), { size, color, weight: 600 }));
    }
  },
};
