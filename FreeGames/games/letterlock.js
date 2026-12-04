// Letterlock — crack a five-letter lock in seven tries. ● right spot, ○ elsewhere.
import { ANSWERS, score, marks } from "../logic/letterlock.js";
import { rr, text, circle, TAU, shade } from "../lib/draw.js";

const TRIES = 7, TS = 58, TG = 8, W0 = 520;
const ROWS = ["QWERTYUIOP", "ASDFGHJKL", "+ZXCVBNM-"]; // + Enter, - Backspace
const VIOLET = "#8f83ff", SLATE = "#2b3047", BG = "#171a2b";

export default {
  size: [W0, 740],
  touch: "none",
  textInput: true,
  create(ctx, saved) {
    const answer = ANSWERS[ctx.rng.int(ANSWERS.length)];
    let guesses = [], input = "", msg = ctx.daily ? "Today's lock: the same for everyone" : "Practice lock", msgT = 3, shake = 0, reveal = null, done = false;
    const kc = { r: 0, c: 0, visible: false };
    // Hit colours follow the colour-blind palette: right spot = pal.good, elsewhere = pal.warn (dot / ring glyphs stay).
    const std = ctx.pal.id === "standard", HIT = std ? VIOLET : ctx.pal.good, NEAR = std ? "#e8e4ff" : ctx.pal.warn;
    const KEY = [, std ? "#33395a" : shade(ctx.pal.warn, -0.62), std ? "#4a3fb0" : shade(ctx.pal.good, -0.4)];
    if (saved) { guesses = saved.guesses || []; input = saved.input || ""; msg = ""; }
    const x0 = (W0 - (5 * TS + 4 * TG)) / 2, y0 = 16;
    const keyRects = [];
    ROWS.forEach((row, r) => {
      const wide = (ch) => (ch === "+" || ch === "-" ? 72 : 46);
      const total = [...row].reduce((a, ch) => a + wide(ch), 0) + (row.length - 1) * 5;
      let x = (W0 - total) / 2;
      [...row].forEach((ch, c) => { keyRects.push({ ch, r, c, x, y: 530 + r * 64, w: wide(ch), h: 56 }); x += wide(ch) + 5; });
    });
    const keyState = () => {
      const s = {};
      guesses.forEach((g, gi) => { if (reveal && gi === guesses.length - 1) return; const sc = score(g, answer); [...g].forEach((ch, i) => { s[ch] = Math.max(s[ch] ?? -1, sc[i]); }); });
      return s;
    };
    const hud = () => ctx.hud({ Try: `${Math.min(guesses.length + (done ? 0 : 1), TRIES)}/${TRIES}`, Mode: ctx.daily ? "Daily" : "Practice" });
    hud();
    const say = (m, t = 2) => { msg = m; msgT = t; ctx.dirty(); if (ctx.announce) ctx.announce(m); };

    function typeCh(ch) {
      if (done || reveal) return;
      if (ch === "+") return submit();
      if (ch === "-") { input = input.slice(0, -1); ctx.sfx("click", { pitch: 0.8 }); return; }
      if (input.length < 5 && /^[A-Z]$/.test(ch)) { input += ch; ctx.sfx("click"); }
    }
    function submit() {
      if (input.length < 5) { shake = 0.4; say("Five letters, please"); ctx.sfx("error"); return; }
      if (guesses.includes(input)) { shake = 0.4; say("Already tried that one"); ctx.sfx("error"); return; }
      guesses.push(input); input = "";
      reveal = { row: guesses.length - 1, t: 0 };
      ctx.sfx("select"); ctx.save(); hud();
    }
    function revealed() {
      const g = guesses[guesses.length - 1];
      const sc = score(g, answer);
      reveal = null;
      const n = guesses.length;
      const grid = guesses.map((x) => marks(score(x, answer))).join("  ");
      if (sc.every((v) => v === 2)) {
        done = true; ctx.sfx("win"); say(["Genius!", "Brilliant!", "Superb!", "Great!", "Nice!", "Good job!", "Phew!"][n - 1], 9);
        if (n <= 3) ctx.badge("three");
        ctx.later(() => ctx.end({ won: true, score: n, title: "Unlocked!", detail: `${answer} in ${n}/${TRIES}: ${grid}` }), 1300);
      } else if (n >= TRIES) {
        done = true; say("The word was " + answer, 9);
        ctx.later(() => ctx.end({ won: false, score: TRIES, title: "Still locked", detail: `The word was ${answer}. ${grid}` }), 1600);
      } else {
        const hits = sc.filter((v) => v === 2).length;
        if (hits) ctx.sfx("coin", { pitch: 0.8 + hits * 0.1 });
      }
      hud(); ctx.save();
    }
    function moveKey(dir) {
      kc.visible = true;
      const row = ROWS[kc.r];
      if (dir === "left") kc.c = (kc.c + row.length - 1) % row.length;
      else if (dir === "right") kc.c = (kc.c + 1) % row.length;
      else {
        const cur = keyRects.find((k) => k.r === kc.r && k.c === kc.c);
        kc.r = (kc.r + (dir === "down" ? 1 : 2)) % 3;
        const cx = cur.x + cur.w / 2;
        let best = 0, bd = 1e9;
        keyRects.filter((k) => k.r === kc.r).forEach((k) => { const d = Math.abs(k.x + k.w / 2 - cx); if (d < bd) { bd = d; best = k.c; } });
        kc.c = best;
      }
      ctx.sfx("tick");
    }

    return {
      get animating() { return !!reveal || shake > 0 || msgT > 0; },
      update(dt) {
        if (shake > 0) shake = Math.max(0, shake - dt);
        if (msgT > 0) { msgT -= dt; if (msgT <= 0) msg = ""; }
        if (reveal) {
          const before = Math.floor(reveal.t / 0.28);
          reveal.t += dt;
          const after = Math.floor(reveal.t / 0.28);
          if (after > before && after <= 5) ctx.sfx("flip", { pitch: 0.9 + after * 0.05 });
          if (reveal.t >= 5 * 0.28 + 0.15) revealed();
        }
      },
      button(b, p, repeat) {
        if (["up", "down", "left", "right"].includes(b)) moveKey(b);
        else if (b === "a" && !repeat) { kc.visible = true; typeCh(ROWS[kc.r][kc.c]); }
        else if (b === "b") typeCh("-");
        else if (b === "c" && !repeat) submit();
      },
      key(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return false;
        if (e.key === "Enter") { if (kc.visible) typeCh(ROWS[kc.r][kc.c]); else submit(); return true; }
        if (e.key === "Backspace") { typeCh("-"); return true; }
        if (/^[a-zA-Z]$/.test(e.key)) { kc.visible = false; typeCh(e.key.toUpperCase()); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "up") return;
        const k = keyRects.find((k) => x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h);
        if (k) { kc.r = k.r; kc.c = k.c; kc.visible = false; typeCh(k.ch); }
      },
      serialize: () => ({ guesses, input }),
      draw(g) {
        const t = performance.now() / 1000;
        g.fillStyle = BG; g.fillRect(0, 0, ctx.W, ctx.H);
        const gr = g.createRadialGradient(W0 / 2, 220, 20, W0 / 2, 220, 420);
        gr.addColorStop(0, "rgba(143,131,255,.10)"); gr.addColorStop(1, "rgba(143,131,255,0)");
        g.fillStyle = gr; g.fillRect(0, 0, ctx.W, ctx.H);
        for (let r = 0; r < TRIES; r++) {
          const word = r < guesses.length ? guesses[r] : r === guesses.length ? input : "";
          const sc = r < guesses.length ? score(guesses[r], answer) : null;
          const dx = r === guesses.length && shake > 0 ? Math.sin(shake * 60) * 8 * shake : 0;
          for (let i = 0; i < 5; i++) {
            const x = x0 + i * (TS + TG) + dx, y = y0 + r * (TS + TG);
            let k = 1, shown = !!sc;
            if (reveal && reveal.row === r) { const lt = reveal.t - i * 0.28; if (lt < 0) shown = false; k = lt < 0 ? 1 : lt < 0.28 ? Math.abs(Math.cos((lt / 0.28) * Math.PI)) : 1; if (lt >= 0 && lt < 0.14) shown = false; }
            g.save(); g.translate(x + TS / 2, y + TS / 2); g.scale(1, Math.max(0.05, k));
            const ch = word[i] || "";
            const st = shown ? sc[i] : -1;
            g.fillStyle = st === 0 ? "#1f2335" : SLATE;
            rr(g, -TS / 2, -TS / 2, TS, TS, 12).fill();
            g.lineWidth = 2.5;
            g.strokeStyle = st === 2 ? HIT : ch && !sc ? "#59607e" : "rgba(255,255,255,.08)";
            rr(g, -TS / 2, -TS / 2, TS, TS, 12).stroke();
            if (ch) text(g, ch, 0, st >= 0 ? -6 : 1, { size: 28, color: st === 0 ? "#5d6380" : "#f1efff", weight: 800 });
            if (st === 2) circle(g, 0, 17, 5.5, HIT);
            else if (st === 1) { g.strokeStyle = NEAR; g.lineWidth = 2.2; g.beginPath(); g.arc(0, 17, 5, 0, TAU); g.stroke(); }
            g.restore();
          }
        }
        if (msg) text(g, msg, W0 / 2, 498, { size: 18, color: "#d6d1ff", weight: 700 });
        else text(g, "●  right spot     ○  elsewhere", W0 / 2, 498, { size: 14, color: "#6f7596", weight: 600 });
        const ks = keyState();
        for (const k of keyRects) {
          const s = ks[k.ch];
          g.fillStyle = s === 0 ? "#1c1f30" : s === 2 ? KEY[2] : s === 1 ? KEY[1] : "#33395a";
          rr(g, k.x, k.y, k.w, k.h, 9).fill();
          const label = k.ch === "+" ? "Enter" : k.ch === "-" ? "⌫" : k.ch;
          text(g, label, k.x + k.w / 2, k.y + k.h / 2 + 1, { size: k.ch === "+" ? 15 : 20, color: s === 0 ? "#565b78" : "#f1efff", weight: 700 });
          if (s === 2) circle(g, k.x + k.w - 9, k.y + 9, 3.5, "#fff");
          else if (s === 1) { g.strokeStyle = "#fff"; g.lineWidth = 1.6; g.beginPath(); g.arc(k.x + k.w - 9, k.y + 9, 3.5, 0, TAU); g.stroke(); }
          if (kc.visible && k.r === kc.r && k.c === kc.c) { g.strokeStyle = VIOLET; g.lineWidth = 3 + Math.sin(t * 6); rr(g, k.x - 2, k.y - 2, k.w + 4, k.h + 4, 11).stroke(); }
        }
      },
    };
  },
};
