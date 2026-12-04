// Answer Catcher: answers fall from the sky; slide the basket under the right one.
import { createShell, safeNext, applyAnswer, newStats, hearts, el, clamp, loseLife } from "./common.js";

export const CATCH = { lives: 3, rounds: 20, basketW: 0.24, basketY: 0.88, speed: 1.5 };
// Seconds for an answer to fall from top to the basket line.
export function fallTime(level = 1, round = 0, reduced = false) {
  const t = Math.max(2.6, 7.2 - clamp(level, 1, 5) * 0.6 - round * 0.08);
  return reduced ? t * 1.4 : t;
}
// Normalised (0..1) positions: is the item at x inside a basket centred at bx?
export const caught = (bx, bw, x) => Math.abs(x - bx) <= bw / 2;
// Column centres for n falling answers.
export const columns = (n) => Array.from({ length: n }, (_, i) => (i + 0.5) / n);
export const moveBasket = (bx, dir, dt, bw = CATCH.basketW) => clamp(bx + dir * CATCH.speed * dt, bw / 2, 1 - bw / 2);

const basketSvg = `<svg viewBox="0 0 80 40" aria-hidden="true"><path d="M4 8 H76 L66 38 H14 Z" fill="#b45309"/><path d="M4 8 H76" stroke="#78350f" stroke-width="5" stroke-linecap="round"/><path d="M10 16 H70 M12 24 H68 M15 31 H65" stroke="#92400e" stroke-width="2.5"/><path d="M24 8 L28 38 M40 8 V38 M56 8 L52 38" stroke="#92400e" stroke-width="2.5"/></svg>`;

const game = {
  id: "catch", name: "Answer Catcher", icon: "🧺",
  desc: "Slide your basket under the falling right answer.",
  players: [1], input: "choice",
  art: `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#0ea5e9"/><circle cx="16" cy="14" r="8" fill="#fde047"/><text x="16" y="18" font-size="10" text-anchor="middle" font-family="sans-serif" font-weight="700">12</text><circle cx="42" cy="24" r="8" fill="#fca5a5"/><text x="42" y="28" font-size="10" text-anchor="middle" font-family="sans-serif" font-weight="700">9</text><g transform="translate(14 42) scale(.45)">${basketSvg.replace(/<\/?svg[^>]*>/g, "")}</g></svg>`,
  howTo: "Read the question, then slide your basket under the falling right answer. Catching a wrong one — or letting the right one drop — costs a heart.",
  mount(root, ctx) {
    const shell = createShell(root, ctx, game, {
      capture: true,
      controls: () => ctx.touch ? "Drag anywhere to move the basket." : ctx.tv ? "Left / right on the remote moves the basket." : "Arrow keys or A / D move the basket. You can also move with the mouse.",
      onStart: () => nextRound(),
    });
    const qBar = el("div", "gm-q gm-catch-q");
    const sky = el("div", "gm-catch-sky");
    const basket = el("div", "gm-catch-basket", basketSvg);
    sky.append(basket);
    shell.stage.append(qBar, sky);

    let stats = newStats(CATCH.lives), round = 0, item = null, drops = [], bx = 0.5, dir = 0, heldUntil = 0, settling = false, fall = 5;
    const keyDir = { ArrowLeft: -1, a: -1, A: -1, ArrowRight: 1, d: 1, D: 1 };

    function nextRound() {
      if (shell.ended) return;
      if (round >= CATCH.rounds) { finish(true); return; }
      round++;
      item = safeNext(ctx);
      qBar.innerHTML = ctx.math(item.q);
      for (const d of drops) d.el.remove();
      const cols = ctx.rng.shuffle(columns(item.choices.length).map((c) => 0.13 + 0.74 * c));
      fall = fallTime(ctx.level, round, ctx.reducedMotion);
      drops = item.choices.map((c, i) => {
        const e = el("div", "gm-catch-drop", `<span>${ctx.math(c)}</span>`);
        sky.append(e);
        return { i, x: cols[i], y: -0.08 - ctx.rng() * 0.18, el: e, gone: false };
      });
      settling = false;
    }
    function resolve(d) {
      settling = true;
      const ok = d && d.i === item.correct;
      if (d) {
        stats = applyAnswer(stats, ok, ctx.level);
        d.el.classList.add(ok ? "gm-right" : "gm-wrong");
      } else {
        stats = { ...loseLife(stats), wrong: stats.wrong + 1 };
      }
      const right = drops.find((x) => x.i === item.correct);
      if (right) right.el.classList.add("gm-right");
      if (ok) { ctx.sfx("correct"); ctx.haptic("success"); shell.burstAt(basket); }
      else { ctx.sfx("wrong"); ctx.haptic("error"); shell.flash(basket, "gm-shake", 400); }
      if (stats.lives <= 0) { shell.after(0.8, () => finish(false)); return; }
      shell.after(ok ? 0.5 : 1.1, nextRound);
    }
    function finish(won) {
      shell.end({ score: stats.score + (won ? stats.lives * 15 : 0), correct: stats.correct, wrong: stats.wrong, winner: won ? 0 : null, lost: !won });
    }
    shell.onKey = (e) => {
      if (keyDir[e.key]) {
        dir = keyDir[e.key];
        if (!e.repeat) bx = moveBasket(bx, dir, 0.03); // a tap nudges even if released at once
        held = e.isTrusted; // real keys: move until keyup; remote/gamepad (synthetic, no keyup): move briefly
        heldUntil = shell.time + 0.16;
        return true;
      }
      return false;
    };
    let held = false;
    shell.onKeyUp = (e) => { if (keyDir[e.key] === dir) { dir = 0; held = false; } };
    const toX = (e) => { const r = sky.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, CATCH.basketW / 2, 1 - CATCH.basketW / 2); };
    let dragging = false;
    shell.on(sky, "pointerdown", (e) => { if (!shell.running) return; dragging = true; sky.setPointerCapture?.(e.pointerId); bx = toX(e); e.preventDefault(); });
    shell.on(sky, "pointermove", (e) => { if (shell.running && (dragging || e.pointerType === "mouse")) bx = toX(e); });
    const stop = () => { dragging = false; };
    shell.on(sky, "pointerup", stop); shell.on(sky, "pointercancel", stop);

    shell.onTick = (dt, t) => {
      if (dir && (held || t < heldUntil)) bx = moveBasket(bx, dir, dt);
      else if (!held) dir = 0;
      basket.style.setProperty("--x", bx.toFixed(4));
      if (!settling && item) {
        const v = (CATCH.basketY + 0.1) / fall;
        let landed = null;
        for (const d of drops) {
          if (d.gone) continue;
          const before = d.y;
          d.y += v * dt;
          if (before < CATCH.basketY && d.y >= CATCH.basketY && caught(bx, CATCH.basketW, d.x)) { landed = d; d.gone = true; d.el.classList.add("gm-in"); break; }
          if (d.y > 1.08) { d.gone = true; d.el.classList.add("gm-miss"); }
        }
        if (landed) resolve(landed);
        else if (drops.find((d) => d.i === item.correct)?.gone) resolve(null);
      }
      for (const d of drops) if (!d.el.classList.contains("gm-in")) { d.el.style.setProperty("--x", d.x.toFixed(4)); d.el.style.setProperty("--y", d.y.toFixed(4)); }
      shell.hud({ Score: stats.score, Round: round + "/" + CATCH.rounds, Hearts: hearts(stats.lives, CATCH.lives) });
    };
    shell.hud({ Score: 0, Round: "0/" + CATCH.rounds, Hearts: hearts(CATCH.lives, CATCH.lives) });
    basket.style.setProperty("--x", bx);
    shell.start();
    return { destroy: () => shell.destroy() };
  },
};
export default game;
