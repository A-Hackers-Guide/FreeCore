// Bubble Burst: answer bubbles float up; pop the right one before it escapes.
// 2 players: split screen, each with their own question, bubbles and keys.
import { createShell, safeNext, applyAnswer, newStats, hearts, el, button, clamp, fmtClock, P1_KEYS, P2_KEYS } from "./common.js";

export const BUBBLE = { lives: 3, time1: 75, time2: 60, wrongPenalty2: 5, stagger: 0.35 };
// Seconds for a bubble to rise from the bottom to the top of the field.
export function riseTime(level = 1, reduced = false) {
  const t = Math.max(4.2, 9.5 - clamp(level, 1, 5) * 0.95);
  return reduced ? t * 1.4 : t;
}
// Two-player scoring: a wrong pop costs points (never below zero), no lives.
export function duelPop(score, ok, streak, level) {
  if (ok) return score + 10 + 2 * (clamp(level, 1, 5) - 1) + 2 * Math.min(Math.max(streak - 1, 0), 5);
  return Math.max(0, score - BUBBLE.wrongPenalty2);
}
export function bubbleWinner(scores) { return scores[0] === scores[1] ? null : scores[0] > scores[1] ? 0 : 1; }

const HUES = [190, 280, 330, 150, 45];

const game = {
  id: "bubble", name: "Bubble Burst", icon: "🫧",
  desc: "Pop the bubble with the right answer before it floats away.",
  players: [1, 2], input: "choice",
  art: `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#1e3a8a"/><circle cx="20" cy="40" r="13" fill="#38bdf8" opacity=".5" stroke="#bae6fd" stroke-width="2"/><circle cx="15" cy="34" r="3" fill="#fff" opacity=".8"/><circle cx="44" cy="22" r="11" fill="#e879f9" opacity=".5" stroke="#f5d0fe" stroke-width="2"/><circle cx="40" cy="17" r="2.5" fill="#fff" opacity=".8"/><circle cx="46" cy="50" r="6" fill="#4ade80" opacity=".5" stroke="#bbf7d0" stroke-width="2"/><path d="M28 10 l2 4 4 1 -4 1 -2 4 -2 -4 -4 -1 4 -1z" fill="#fde047"/></svg>`,
  howTo: "Answer bubbles float up from the bottom. Pop the one with the right answer before it floats away! Popping a wrong bubble costs a heart (or points in 2-player mode).",
  mount(root, ctx) {
    const two = ctx.players === 2;
    const shell = createShell(root, ctx, game, {
      controls: () => ctx.touch ? (two ? "Each player taps bubbles on their own side." : "Tap the right bubble.") : two ? "Player 1: keys 1 2 3 4 · Player 2: keys 7 8 9 0 (shown on the bubbles)" : "Click a bubble or press its number key.",
      onStart: () => sides.forEach((s) => nextQ(s)),
    });
    const wrap = el("div", "gm-bb-wrap" + (two ? " gm-split" : ""));
    shell.stage.append(wrap);
    const rise = riseTime(ctx.level, ctx.reducedMotion);
    let timeLeft = two ? BUBBLE.time2 : BUBBLE.time1;

    const sides = [0, 1].slice(0, two ? 2 : 1).map((i) => {
      const side = el("div", "gm-bb-side gm-p" + (i + 1));
      const q = el("div", "gm-q gm-bb-q");
      const field = el("div", "gm-bb-field");
      side.append(q, field);
      if (two) side.prepend(el("div", "gm-bb-who", "Player " + (i + 1)));
      wrap.append(side);
      return { i, side, q, field, stats: newStats(two ? null : BUBBLE.lives), score: 0, item: null, bubbles: [], locked: true, lockUntil: 0, keys: i === 0 ? P1_KEYS : P2_KEYS };
    });

    function nextQ(s) {
      if (shell.ended) return;
      for (const b of s.bubbles) b.el.remove();
      s.item = safeNext(ctx);
      s.q.innerHTML = ctx.math(s.item.q);
      const n = s.item.choices.length;
      const slots = ctx.rng.shuffle(Array.from({ length: n }, (_, k) => 0.14 + 0.72 * (k + 0.5) / n));
      s.bubbles = s.item.choices.map((c, k) => {
        const hue = HUES[(k + s.i * 2) % HUES.length];
        const b = button("gm-bb-bubble", (ctx.touch ? "" : `<kbd class="gm-key">${s.keys[k]}</kbd>`) + `<span>${ctx.math(c)}</span>`, () => pop(s, k));
        b.style.setProperty("--h", hue);
        b.style.setProperty("--x", slots[k].toFixed(3));
        s.field.append(b);
        return { k, el: b, y: 1.15 + k * BUBBLE.stagger * (1.35 / rise), x: slots[k], phase: ctx.rng() * 6.28, gone: false };
      });
      s.locked = false;
      if (ctx.tv && !two) s.bubbles[0].el.focus({ preventScroll: true });
    }
    function pop(s, k) {
      if (s.locked || !shell.running || shell.time < s.lockUntil) return;
      const b = s.bubbles[k];
      if (!b || b.gone) return;
      const ok = k === s.item.correct;
      if (two) { s.stats = applyAnswer(s.stats, ok, ctx.level, { loseLife: false }); s.score = duelPop(s.score, ok, s.stats.streak, ctx.level); }
      else s.stats = applyAnswer(s.stats, ok, ctx.level);
      b.gone = true;
      if (ok) {
        s.locked = true;
        ctx.sfx("pop"); ctx.sfx("correct"); ctx.haptic("success");
        shell.burstAt(b.el, ctx.lowEnd ? 6 : 18);
        b.el.classList.add("gm-popped");
        for (const o of s.bubbles) if (o !== b) o.el.classList.add("gm-fade");
        shell.after(0.45, () => nextQ(s));
      } else {
        ctx.sfx("wrong"); ctx.haptic("error");
        b.el.classList.add("gm-bad");
        b.el.disabled = true;
        if (two) s.lockUntil = shell.time + 0.8;
        if (!two && s.stats.lives <= 0) { finish(); }
      }
    }
    function finish() {
      if (two) {
        const sc = sides.map((s) => s.score);
        const w = bubbleWinner(sc);
        if (w != null) shell.burstAt(sides[w].q, ctx.lowEnd ? 10 : 30);
        shell.end({ score: Math.max(...sc), correct: sides[0].stats.correct + sides[1].stats.correct, wrong: sides[0].stats.wrong + sides[1].stats.wrong, winner: w });
      } else {
        const s = sides[0].stats, won = s.lives > 0;
        shell.end({ score: s.score + (won ? s.lives * 10 : 0), correct: s.correct, wrong: s.wrong, winner: won ? 0 : null, lost: !won });
      }
    }
    shell.onKey = (e) => {
      for (const s of sides) { const k = s.keys.indexOf(e.key); if (k >= 0 && s.item && k < s.item.choices.length) { pop(s, k); return true; } }
      if (!two) { const k = P2_KEYS.indexOf(e.key); if (k >= 0 && sides[0].item && k < sides[0].item.choices.length) { pop(sides[0], k); return true; } }
      return false;
    };
    shell.onTick = (dt, t) => {
      timeLeft -= dt;
      for (const s of sides) {
        if (!s.item) continue;
        for (const b of s.bubbles) {
          if (b.el.classList.contains("gm-popped")) continue;
          b.y -= dt / rise * 1.35;
          const sway = ctx.reducedMotion ? 0 : Math.sin(t * 1.6 + b.phase) * 0.03;
          b.el.style.setProperty("--y", b.y.toFixed(4));
          b.el.style.setProperty("--sx", sway.toFixed(4));
        }
        if (!s.locked) {
          const right = s.bubbles[s.item.correct];
          if (right && right.y < -0.2) {
            // the right answer escaped
            s.locked = true;
            if (!two) s.stats = { ...s.stats, lives: Math.max(0, s.stats.lives - 1), wrong: s.stats.wrong + 1, streak: 0 };
            else s.stats = { ...s.stats, streak: 0 };
            ctx.sfx("wrong");
            s.q.classList.add("gm-missed");
            setTimeout(() => s.q.classList.remove("gm-missed"), 600);
            if (!two && s.stats.lives <= 0) { finish(); return; }
            shell.after(0.3, () => nextQ(s));
          }
        }
      }
      shell.hud(two ? { P1: sides[0].score, Time: fmtClock(timeLeft), P2: sides[1].score } : { Score: sides[0].stats.score, Time: fmtClock(timeLeft), Hearts: hearts(sides[0].stats.lives, BUBBLE.lives) });
      if (timeLeft <= 0) finish();
    };
    shell.hud(two ? { P1: 0, Time: fmtClock(timeLeft), P2: 0 } : { Score: 0, Time: fmtClock(timeLeft), Hearts: hearts(BUBBLE.lives, BUBBLE.lives) });
    shell.start();
    return { destroy: () => shell.destroy() };
  },
};
export default game;
