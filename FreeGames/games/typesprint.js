// Type Sprint — race little runners by typing a passage. You vs three AI
// typists (plus your own best-run ghost), a 60-second practice mode and a
// daily passage. Hardware keys arrive through key(e); the on-canvas keyboard
// works with touch, mouse and the D-pad (TV remote).
import { PASSAGES, compare, canType, wpm, accuracy, aiPlan, progressAt, AI_WPM, AI_NAMES } from "../logic/typesprint.js";
import { particles, text, rr, circle, shade, alpha, clamp, TAU } from "../lib/draw.js";

const ROWS = [
  [["Q"], ["W"], ["E"], ["R"], ["T"], ["Y"], ["U"], ["I"], ["O"], ["P"]],
  [["A"], ["S"], ["D"], ["F"], ["G"], ["H"], ["J"], ["K"], ["L"], ["'"]],
  [["Z"], ["X"], ["C"], ["V"], ["B"], ["N"], ["M"], [","], ["."], ["⌫", 1]],
  [["?"], ["!"], ["-"], [" ", 7]],
];
const MONO = "ui-monospace, SFMono-Regular, Consolas, 'Liberation Mono', monospace";
const PRACTICE_SECS = 60;

export default {
  size: (aspect) => (aspect >= 1.15 ? [1000, 640] : [480, Math.round(Math.min(1000, Math.max(800, 480 / aspect)))]),
  realtime: true,
  touch: "none",
  textInput: true,
  create(ctx) {
    const W = ctx.W, H = ctx.H, land = W > H;
    const practice = ctx.mode === "practice" && !ctx.daily;
    const diff = clamp(ctx.diff | 0, 0, 2);
    const rng = ctx.rng;
    const fx = particles(ctx.lowFx ? 60 : 300);
    const pal = ctx.pal;

    /* layout */
    const trackY = land ? 14 : 14, laneH = land ? 34 : 38;
    const textX = land ? 50 : 20, textW = W - textX * 2;
    const fontSize = land ? 26 : 22;
    const kbW = land ? 700 : W - 16, kbX = (W - kbW) / 2, gap = land ? 7 : 5;
    const unit = (kbW - 9 * gap) / 10, keyH = land ? 50 : 58;
    const kbY = H - 4 * keyH - 3 * gap - (land ? 14 : 14);
    const textY = land ? 216 : 238, textH = land ? 132 : Math.max(176, Math.min(232, kbY - textY - 44));
    const keys = [];
    ROWS.forEach((row, r) => {
      let x = kbX;
      row.forEach(([ch, wu = 1], c) => {
        const w = unit * wu + gap * (wu - 1);
        keys.push({ ch, r, c, x, y: kbY + r * (keyH + gap), w, h: keyH });
        x += w + gap;
      });
    });
    const kc = { r: 0, c: 0, visible: ctx.tv };

    /* run state */
    let passage = PASSAGES[rng.int(PASSAGES.length)];
    let typed = "", total = 0, correctKeys = 0, state = "count", countT = 3.2, t = 0, finishT = 0, doneChars = 0, shake = 0, lastWrong = 0;
    let lines = [], linesFor = "";
    const samples = []; let sampleT = 0;
    const racers = [];
    if (!practice) {
      const speeds = AI_WPM[diff].slice();
      const names = rng.shuffle(AI_NAMES.slice()).slice(0, 3);
      speeds.forEach((w, i) => racers.push({ name: names[i], wpm: w, plan: aiPlan((ctx.seed ^ (i * 7919 + 13)) >>> 0, w, passage.length), color: pal.players[(i + 1) % 4], kind: "ai", prog: 0, fin: 0 }));
    }
    let ghost = null;
    if (!practice) ctx.ghost.load("race").then((d) => {
      if (d && Array.isArray(d.s) && d.wpm > 0 && state !== "done") ghost = { name: "Your best", wpm: d.wpm, s: d.s, color: "#d0d6e6", kind: "ghost", prog: 0, fin: 0 };
    }).catch(() => {});
    const allRacers = () => (ghost ? [ghost, ...racers] : racers);
    const you = { name: ctx.profile || "You", color: pal.players[0], prog: 0 };

    const elapsed = () => (state === "count" ? 0 : state === "done" ? finishT : t);
    const liveWpm = () => { const e = elapsed(); const c = doneChars + compare(typed, passage).correct; return e > 1.5 ? Math.round(wpm(c, e)) : 0; };
    const acc = () => accuracy(correctKeys, total);
    function place() {
      if (practice) return 0;
      const myT = state === "done" ? finishT : Infinity;
      let p = 1;
      for (const r of racers) { const ft = r.plan[r.plan.length - 1]; if (ft < myT && (state === "done" || r.prog >= passage.length)) p++; else if (state !== "done" && r.prog > you.prog) p++; }
      return p;
    }
    const ord = (n) => n + (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th");
    const hud = () => ctx.hud(practice ? { WPM: liveWpm(), Acc: Math.round(acc()) + "%", Time: Math.max(0, Math.ceil(PRACTICE_SECS - elapsed())) + "s" } : { WPM: liveWpm(), Acc: Math.round(acc()) + "%", Place: state === "count" ? "-" : ord(place()), Beat: ctx.beat ?? null });
    hud();

    function typeChar(ch) {
      if (state !== "play") return;
      if (!canType(typed, passage)) { ctx.sfx("error"); shake = 0.25; return; }
      const right = passage[typed.length] === ch && compare(typed, passage).correct === typed.length;
      typed += ch; total++;
      if (right) { correctKeys++; ctx.sfx("click", { pitch: 0.9 + Math.random() * 0.2 }); }
      else { ctx.sfx("error"); ctx.haptic("warn"); lastWrong = 0.3; }
      if (typed === passage) completePassage();
    }
    function backspace() {
      if (state !== "play" || !typed.length) return;
      typed = typed.slice(0, -1);
      ctx.sfx("click", { pitch: 0.7 });
    }
    function completePassage() {
      if (practice) {
        doneChars += passage.length + 1;
        ctx.sfx("coin");
        let next = passage;
        while (next === passage) next = PASSAGES[rng.int(PASSAGES.length)];
        passage = next; typed = "";
        return;
      }
      finishRace();
    }
    function finishRace() {
      state = "done"; finishT = t; you.prog = passage.length;
      const w = Math.round(wpm(passage.length, finishT));
      const a = acc(), p = place();
      ctx.sfx(p === 1 ? "win" : "power");
      if (!ctx.lowFx) fx.burst(W - 60, laneY(0) + laneH / 2, { n: 40, color: [pal.players[0], "#fff", "#ffd43b"], speed: 260, life: 0.9, size: 4 });
      samples.push(passage.length);
      if (!ghost || w > ghost.wpm) ctx.ghost.save("race", { wpm: w, s: samples.slice(0, 400) });
      if (p === 1) ctx.badge("first");
      if (p === 1 && diff === 2) ctx.badge("hardwin");
      if (w >= 60) ctx.badge("fast60");
      if (a >= 100) ctx.badge("clean");
      const ghostTxt = ghost ? (w > ghost.wpm ? ` · New personal best (old ${ghost.wpm} WPM)` : ` · Your best: ${ghost.wpm} WPM`) : "";
      ctx.later(() => ctx.end({ won: p === 1, score: w, title: p === 1 ? "1st place!" : `${ord(p)} place`, detail: `${w} WPM · ${a.toFixed(1)}% accuracy · ${finishT.toFixed(1)} s${ghostTxt}` }), 1100);
    }
    function finishPractice() {
      state = "done"; finishT = PRACTICE_SECS;
      const chars = doneChars + compare(typed, passage).correct;
      const w = Math.round(wpm(chars, PRACTICE_SECS)), a = acc();
      if (w >= 60) ctx.badge("fast60");
      ctx.sfx("power");
      ctx.later(() => ctx.end({ score: w, title: "Time!", detail: `${w} WPM · ${a.toFixed(1)}% accuracy · ${chars} correct characters in 60 s` }), 700);
    }

    function pressKey(k) {
      if (k.ch === "⌫") backspace();
      else if (/[A-Z]/.test(k.ch)) {
        // smart case: match the case the passage wants
        const want = passage[typed.length];
        typeChar(want && want.toUpperCase() === k.ch && compare(typed, passage).correct === typed.length ? want : k.ch.toLowerCase());
      } else typeChar(k.ch);
      k.flash = 0.18;
    }
    function moveKey(dir) {
      kc.visible = true;
      const rowKeys = keys.filter((k) => k.r === kc.r);
      if (dir === "left") kc.c = (kc.c + rowKeys.length - 1) % rowKeys.length;
      else if (dir === "right") kc.c = (kc.c + 1) % rowKeys.length;
      else {
        const cur = rowKeys[Math.min(kc.c, rowKeys.length - 1)], cx = cur.x + cur.w / 2;
        kc.r = (kc.r + (dir === "down" ? 1 : ROWS.length - 1)) % ROWS.length;
        let best = 0, bd = 1e9;
        keys.filter((k) => k.r === kc.r).forEach((k) => { const d = Math.abs(k.x + k.w / 2 - cx); if (d < bd) { bd = d; best = k.c; } });
        kc.c = best;
      }
      ctx.sfx("tick");
    }
    const curKey = () => keys.find((k) => k.r === kc.r && k.c === kc.c);

    /* drawing helpers */
    const laneY = (i) => trackY + i * laneH;
    const trackX0 = land ? 150 : 96, trackX1 = W - (land ? 50 : 30);
    function runner(g, x, y, color, pace, label, faded) {
      const bob = Math.sin(pace * 14) * 2.5;
      g.globalAlpha = faded ? 0.55 : 1;
      // legs
      g.strokeStyle = shade(color, -0.35); g.lineWidth = 3; g.lineCap = "round";
      const a = Math.sin(pace * 14) * 5;
      g.beginPath(); g.moveTo(x - 3, y + 4); g.lineTo(x - 3 + a, y + 12); g.moveTo(x + 3, y + 4); g.lineTo(x + 3 - a, y + 12); g.stroke();
      // body
      const gr = g.createRadialGradient(x - 3, y - 4 + bob, 2, x, y + bob, 12);
      gr.addColorStop(0, shade(color, 0.4)); gr.addColorStop(1, color);
      g.fillStyle = gr; g.beginPath(); g.arc(x, y + bob, 10, 0, TAU); g.fill();
      circle(g, x + 4, y - 2 + bob, 2.6, "#fff"); circle(g, x + 5, y - 2 + bob, 1.3, "#111");
      if (pal.shapes && label) text(g, label, x - 2, y + bob + 1, { size: 9, color: "#111", weight: 900 });
      g.globalAlpha = 1;
    }

    function wrap(g) {
      if (linesFor === passage) return;
      g.font = `600 ${fontSize}px ${MONO}`;
      const cw = g.measureText("M").width;
      const per = Math.max(10, Math.floor((textW - 24) / cw));
      lines = []; let i = 0;
      while (i < passage.length) {
        let end = Math.min(passage.length, i + per);
        if (end < passage.length) { const sp = passage.lastIndexOf(" ", end); if (sp > i) end = sp + 1; }
        lines.push([i, end]); i = end;
      }
      linesFor = passage;
    }

    return {
      update(dt) {
        fx.update(dt);
        shake = Math.max(0, shake - dt); lastWrong = Math.max(0, lastWrong - dt);
        for (const k of keys) if (k.flash) k.flash = Math.max(0, k.flash - dt);
        if (state === "count") {
          const before = Math.ceil(countT);
          countT -= dt;
          if (Math.ceil(countT) < before && countT > 0) ctx.sfx("tick", { pitch: 0.8 });
          if (countT <= 0) { state = "play"; ctx.sfx("select"); }
          return;
        }
        if (state !== "play") return;
        t += dt;
        const c = compare(typed, passage).correct;
        you.prog = c;
        for (const r of racers) { const p = progressAt(r.plan, t); if (p >= passage.length && !r.fin) { r.fin = t; ctx.sfx("tick", { pitch: 1.4 }); } r.prog = p; }
        if (ghost) {
          const i = t / 0.5, a = ghost.s[Math.floor(i)], b = ghost.s[Math.floor(i) + 1];
          ghost.prog = a == null ? Math.min(passage.length, (ghost.wpm * 5 / 60) * t) : Math.min(passage.length, b == null ? a : a + (b - a) * (i % 1));
        }
        sampleT += dt;
        while (sampleT >= 0.5) { sampleT -= 0.5; samples.push(c); }
        if (practice && t >= PRACTICE_SECS) finishPractice();
        hud();
      },
      button(b, p, repeat) {
        if (["up", "down", "left", "right"].includes(b)) moveKey(b);
        else if (b === "a" && !repeat) { kc.visible = true; pressKey(curKey()); }
        else if (b === "b") backspace();
        else if (b === "c") typeChar(" ");
      },
      key(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return false;
        if (e.key === "Backspace") { backspace(); return true; }
        if (e.key === "Enter") { if (kc.visible) pressKey(curKey()); return true; }
        if (e.key && e.key.length === 1 && e.key >= " " && e.key <= "~") {
          if (!e.repeat || state === "play") { kc.visible = false; typeChar(e.key); }
          return true;
        }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "down") return;
        const k = keys.find((k) => x >= k.x - gap / 2 && x <= k.x + k.w + gap / 2 && y >= k.y - gap / 2 && y <= k.y + k.h + gap / 2);
        if (k) { kc.r = k.r; kc.c = k.c; kc.visible = false; pressKey(k); ctx.haptic("tap"); }
      },
      draw(g) {
        const now = performance.now() / 1000;
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, "#0c1b33"); bg.addColorStop(1, "#071020");
        g.fillStyle = bg; g.fillRect(0, 0, W, H);

        /* track / practice header */
        if (!practice) {
          const list = [{ ...you, kind: "you" }, ...allRacers()];
          const h = list.length * laneH + 12;
          g.fillStyle = "#13294a"; rr(g, 8, trackY - 6, W - 16, h, 14).fill();
          // finish line
          for (let yy = 0; yy < h - 12; yy += 6) for (let k = 0; k < 2; k++) { g.fillStyle = (Math.floor(yy / 6) + k) % 2 ? "#fff" : "#1b1b1b"; g.fillRect(trackX1 + k * 6, trackY + yy, 6, 6); }
          list.forEach((r, i) => {
            const y = laneY(i) + laneH / 2;
            g.fillStyle = i % 2 ? "rgba(255,255,255,.025)" : "rgba(255,255,255,.05)"; g.fillRect(trackX0 - 14, laneY(i), trackX1 - trackX0 + 14, laneH);
            g.strokeStyle = "rgba(255,255,255,.12)"; g.setLineDash([6, 8]); g.beginPath(); g.moveTo(trackX0 - 14, laneY(i) + laneH); g.lineTo(trackX1, laneY(i) + laneH); g.stroke(); g.setLineDash([]);
            const nm = r.kind === "you" ? (r.name.length > 9 ? r.name.slice(0, 8) + "…" : r.name) : r.name;
            text(g, nm, 18, y - (land ? 0 : 6), { size: land ? 15 : 13, color: r.kind === "you" ? "#fff" : "#b9c6dd", align: "left", weight: r.kind === "you" ? 800 : 600 });
            const sub = r.kind === "you" ? (liveWpm() ? liveWpm() + " wpm" : "") : r.wpm + " wpm";
            text(g, sub, land ? 100 : 18, y + (land ? 0 : 9), { size: 11, color: "#7f8fab", align: "left", weight: 600 });
            const frac = Math.min(1, r.prog / passage.length);
            const x = trackX0 + (trackX1 - trackX0 - 14) * frac;
            const pace = state === "play" ? now * (0.5 + frac) : 0;
            runner(g, x, y - 2, r.color, frac < 1 ? pace : 0, r.kind === "you" ? "Y" : r.kind === "ghost" ? "G" : r.name[0], r.kind === "ghost");
            if (frac >= 1 && r.kind !== "you") text(g, "✓", x - 22, y - 2, { size: 14, color: "#8ce99a", weight: 900 });
          });
        } else {
          const left = Math.max(0, PRACTICE_SECS - elapsed());
          g.fillStyle = "#13294a"; rr(g, 8, trackY - 6, W - 16, land ? 182 : 206, 14).fill();
          text(g, "PRACTICE", W / 2, trackY + 26, { size: 15, color: "#7f8fab", weight: 800 });
          text(g, `${Math.ceil(left)}`, W / 2, trackY + (land ? 82 : 92), { size: land ? 64 : 72, color: left < 10 ? "#ffa94d" : "#fff", weight: 900 });
          g.fillStyle = "rgba(255,255,255,.1)"; rr(g, 40, trackY + (land ? 130 : 146), W - 80, 8, 4).fill();
          g.fillStyle = pal.players[0]; rr(g, 40, trackY + (land ? 130 : 146), (W - 80) * (left / PRACTICE_SECS), 8, 4).fill();
          text(g, `${liveWpm()} WPM   ·   ${Math.round(acc())}% accuracy`, W / 2, trackY + (land ? 160 : 178), { size: 16, color: "#cfe0ff", weight: 700 });
        }

        /* passage */
        wrap(g);
        const sx = shake > 0 ? Math.sin(shake * 70) * 5 : 0;
        g.fillStyle = "#f4efe3"; rr(g, textX + sx, textY, textW, textH, 14).fill();
        g.fillStyle = "rgba(0,0,0,.06)"; rr(g, textX + sx, textY + textH - 6, textW, 6, 3).fill();
        g.font = `600 ${fontSize}px ${MONO}`;
        const cw = g.measureText("M").width, lh = fontSize * 1.55;
        const visible = Math.max(1, Math.floor((textH - 16) / lh));
        const cmp = compare(typed, passage);
        const errSet = new Set(cmp.errors);
        const curLine = Math.max(0, lines.findIndex(([a, b]) => typed.length >= a && typed.length < b));
        const first = clamp(curLine - 1, 0, Math.max(0, lines.length - visible));
        g.save(); rr(g, textX, textY, textW, textH, 14); g.clip();
        for (let li = first; li < Math.min(lines.length, first + visible); li++) {
          const [a, b] = lines[li];
          const y = textY + 12 + (li - first) * lh + lh / 2;
          for (let i = a; i < b; i++) {
            const x = textX + 12 + sx + (i - a) * cw;
            const ch = passage[i];
            let color = "#9a927f";
            if (i < typed.length) {
              if (errSet.has(i)) { g.fillStyle = alpha(pal.bad, 0.85); rr(g, x, y - lh / 2 + 4, cw, lh - 8, 3).fill(); color = "#fff"; }
              else color = "#1d2a3a";
            }
            if (i === typed.length && state !== "done") {
              const blink = (Math.sin(now * 8) + 1) / 2;
              g.fillStyle = alpha(pal.info, 0.18); rr(g, x, y - lh / 2 + 4, cw, lh - 8, 3).fill();
              g.fillStyle = alpha(pal.info, 0.5 + blink * 0.5); g.fillRect(x, y + lh / 2 - 7, cw, 3);
            }
            const shown = i < typed.length && errSet.has(i) ? (typed[i] === " " ? "·" : typed[i]) : ch;
            if (shown !== " ") text(g, shown, x + cw / 2, y, { size: fontSize, color, weight: i < typed.length ? 700 : 600, font: MONO });
            if (pal.shapes && errSet.has(i)) { g.fillStyle = "#fff"; g.fillRect(x + 2, y + lh / 2 - 6, cw - 4, 2); }
          }
        }
        g.restore();
        if (cmp.errors.length) text(g, "Fix the red letters with backspace (⌫)", W / 2, textY + textH + 16, { size: 13, color: "#ffb3b3", weight: 700 });
        else if (state === "play" && t < 4 && !typed.length) text(g, "Start typing the passage above!", W / 2, textY + textH + 16, { size: 13, color: "#cfe0ff", weight: 700 });
        else if (!practice && state !== "count") {
          const pct = Math.round((100 * cmp.correct) / passage.length);
          text(g, `${pct}% of the passage`, W / 2, textY + textH + 16, { size: 13, color: "#7f8fab", weight: 600 });
        }

        /* keyboard */
        const want = passage[typed.length];
        for (const k of keys) {
          const hint = !cmp.errors.length && want && (k.ch === want.toUpperCase() || (k.ch === " " && want === " "));
          const back = cmp.errors.length && k.ch === "⌫";
          let col = "#1d3557";
          if (hint || back) col = back ? "#7a2e3a" : "#2a5aa0";
          if (k.flash) col = shade(col, 0.35);
          const gr = g.createLinearGradient(0, k.y, 0, k.y + k.h);
          gr.addColorStop(0, shade(col, 0.12)); gr.addColorStop(1, shade(col, -0.12));
          g.fillStyle = gr; rr(g, k.x, k.y + (k.flash ? 2 : 0), k.w, k.h - 2, 10).fill();
          g.fillStyle = "rgba(0,0,0,.3)"; rr(g, k.x, k.y + k.h - 4, k.w, 4, 2).fill();
          const label = k.ch === " " ? "space" : k.ch;
          text(g, label, k.x + k.w / 2, k.y + k.h / 2, { size: k.ch === " " ? 15 : land ? 20 : 21, color: "#e8f0ff", weight: 700 });
          if (kc.visible && k.r === kc.r && k.c === kc.c) { g.strokeStyle = "#ffd43b"; g.lineWidth = 3 + Math.sin(now * 6); rr(g, k.x - 2, k.y - 2, k.w + 4, k.h + 2, 12).stroke(); }
        }
        if (ctx.tv && kc.visible) text(g, "OK types · X backspace · Y space", W / 2, kbY - 14, { size: 12, color: "#7f8fab", weight: 600 });

        fx.draw(g);
        /* countdown */
        if (state === "count") {
          g.fillStyle = "rgba(4,10,22,.55)"; g.fillRect(0, 0, W, H);
          const n = Math.ceil(countT);
          text(g, n > 3 ? "Ready" : String(n), W / 2, H * 0.4, { size: 84, color: "#fff", weight: 900, shadow: "#228be6" });
          text(g, practice ? "Type as much as you can in 60 seconds" : ctx.daily ? "Daily passage: same for everyone today" : `Race ${racers.length} typists to the flag`, W / 2, H * 0.4 + 70, { size: 18, color: "#cfe0ff", weight: 700 });
        } else if (state === "play" && t < 0.6) {
          g.globalAlpha = 1 - t / 0.6;
          text(g, "GO!", W / 2, H * 0.4, { size: 90 * (1 + t), color: "#8ce99a", weight: 900 });
          g.globalAlpha = 1;
        }
      },
      // test hooks
      get passage() { return passage; }, get typed() { return typed; }, get state() { return state; },
    };
  },
};
