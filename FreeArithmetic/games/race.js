// Number Rally: answer to boost your car. 1 player vs a pace car, or 2 players
// split-screen (each with their own question and buttons on their half).
import { createShell, choiceGrid, safeNext, applyAnswer, newStats, el, P1_KEYS, P2_KEYS, clamp } from "./common.js";

// Pure race physics. pos 0..1 (1 = finish), v in track-lengths per second.
export const RACE = { cruise: 0.005, boost: 0.11, decay: 1.2, max: 0.3, stall: 0.9, streakBonus: 0.1 };
export const newCar = () => ({ pos: 0, v: RACE.cruise, stall: 0 });
export function raceBoost(car, streak = 1) {
  const mult = 1 + RACE.streakBonus * Math.min(Math.max(streak - 1, 0), 4);
  car.v = Math.min(RACE.max, car.v + RACE.boost * mult);
  car.stall = 0;
  return car;
}
export function raceStall(car) { car.stall = RACE.stall; car.v = 0; return car; }
// Advance a car by dt seconds; returns true once it crosses the finish line.
export function raceStep(car, dt) {
  if (car.stall > 0) { car.stall = Math.max(0, car.stall - dt); car.v = 0; if (car.stall === 0) car.v = RACE.cruise; }
  else car.v = RACE.cruise + (car.v - RACE.cruise) * Math.exp(-RACE.decay * dt);
  car.pos = Math.min(1, car.pos + car.v * dt);
  return car.pos >= 1;
}
// Seconds the solo pace car needs for one lap at a difficulty level.
export const paceTime = (level) => 110 - clamp(level, 1, 5) * 11;

const carSvg = (body, trim) => `<svg viewBox="0 0 64 32" aria-hidden="true"><path d="M6 22 L10 13 Q12 9 18 9 L36 9 Q41 9 45 13 L52 17 Q60 18 60 23 L60 25 L4 25 L4 23 Z" fill="${body}"/><path d="M17 12 L34 12 L39 17 L14 17 Z" fill="#cfe9ff" opacity=".9"/><rect x="40" y="18" width="10" height="3" rx="1.5" fill="${trim}"/><circle cx="17" cy="25" r="5.5" fill="#1f2937"/><circle cx="17" cy="25" r="2.2" fill="#d1d5db"/><circle cx="47" cy="25" r="5.5" fill="#1f2937"/><circle cx="47" cy="25" r="2.2" fill="#d1d5db"/><path d="M4 19 L0 19 M5 15 L1 14" stroke="${trim}" stroke-width="2" stroke-linecap="round"/></svg>`;
const COLORS = [["#ef4444", "#fde047"], ["#3b82f6", "#a5f3fc"], ["#9ca3af", "#e5e7eb"]];

const game = {
  id: "race", name: "Number Rally", icon: "🏎️",
  desc: "Every right answer is a turbo boost. First to the flag wins!",
  players: [1, 2], input: "choice",
  art: `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#334155"/><rect x="0" y="27" width="64" height="2" fill="#fbbf24" stroke-dasharray="6 5"/><path d="M0 28 H64" stroke="#fbbf24" stroke-width="2" stroke-dasharray="6 5"/><g transform="translate(6 30) scale(.7)">${carSvg("#ef4444", "#fde047").replace(/<\/?svg[^>]*>/g, "")}</g><g transform="translate(18 6) scale(.6)">${carSvg("#3b82f6", "#a5f3fc").replace(/<\/?svg[^>]*>/g, "")}</g><path d="M52 4 v24" stroke="#fff" stroke-width="2"/><path d="M52 4 h10 v8 h-10z" fill="#fff"/><path d="M52 4 h5 v4 h-5z M57 8 h5 v4 h-5z" fill="#111"/></svg>`,
  howTo: "Answer questions to boost your car. A wrong answer makes your engine sputter for a moment. Reach the flag first!",
  mount(root, ctx) {
    const two = ctx.players === 2;
    const shell = createShell(root, ctx, game, {
      controls: () => ctx.touch ? "Tap an answer on your side." : two ? "Player 1: keys 1 2 3 4 · Player 2: keys 7 8 9 0" : "Keys 1 2 3 4, or click an answer.",
      onStart: () => { players.forEach((p) => nextQ(p)); },
    });
    const track = el("div", "gm-race-track");
    const pads = el("div", "gm-race-pads" + (two ? " gm-split" : ""));
    shell.stage.append(track, pads);

    const lane = (label, colors) => {
      const ln = el("div", "gm-race-lane");
      ln.append(el("span", "gm-race-label", label), el("span", "gm-race-flag"));
      const car = el("div", "gm-race-car", carSvg(colors[0], colors[1]));
      ln.append(car);
      track.append(ln);
      return { ln, car };
    };
    const players = [0, 1].slice(0, two ? 2 : 1).map((i) => {
      const view = lane(two ? "P" + (i + 1) : "You", COLORS[i]);
      const pad = el("div", "gm-race-pad gm-p" + (i + 1));
      pad.append(el("div", "gm-race-who", two ? `Player ${i + 1}` : ""), el("div", "gm-q"), el("div", "gm-race-ans"));
      pads.append(pad);
      return { i, view, pad, car: newCar(), stats: newStats(), item: null, grid: null, locked: true, keys: i === 0 ? P1_KEYS : P2_KEYS };
    });
    const bot = two ? null : { view: lane("Pace", COLORS[2]), pos: 0 };

    function nextQ(p) {
      if (shell.ended) return;
      p.item = safeNext(ctx);
      p.pad.querySelector(".gm-q").innerHTML = ctx.math(p.item.q);
      p.grid = choiceGrid(p.item, ctx, { keys: ctx.touch ? null : p.keys, onPick: (k) => answer(p, k) });
      const box = p.pad.querySelector(".gm-race-ans");
      box.innerHTML = "";
      box.append(p.grid.el);
      p.locked = false;
      if (ctx.tv && !two) p.grid.buttons[0].focus({ preventScroll: true });
    }
    function answer(p, k) {
      if (p.locked || !shell.running) return;
      p.locked = true;
      const ok = k === p.item.correct;
      p.grid.reveal(k);
      p.stats = applyAnswer(p.stats, ok, ctx.level);
      if (ok) {
        raceBoost(p.car, p.stats.streak);
        ctx.sfx("correct"); ctx.haptic("success");
        shell.burstAt(p.view.car, ctx.lowEnd ? 5 : 14);
        p.view.car.classList.add("gm-boost");
        setTimeout(() => p.view.car.classList.remove("gm-boost"), 600);
      } else {
        raceStall(p.car);
        ctx.sfx("wrong"); ctx.haptic("error");
        shell.flash(p.view.car, "gm-sputter", 800);
      }
      shell.after(ok ? 0.35 : 1.0, () => nextQ(p));
    }
    shell.onKey = (e) => {
      for (const p of players) {
        const k = p.keys.indexOf(e.key);
        if (k >= 0 && p.item && k < p.item.choices.length) { answer(p, k); return true; }
      }
      if (!two) { const k = P2_KEYS.indexOf(e.key); if (k >= 0 && players[0].item && k < players[0].item.choices.length) { answer(players[0], k); return true; } }
      return false;
    };
    const place = (carEl, pos) => carEl.style.setProperty("--pos", pos.toFixed(4));
    shell.onTick = (dt) => {
      let winner = null;
      for (const p of players) { if (raceStep(p.car, dt) && winner == null) winner = p.i; place(p.view.car, p.car.pos); }
      if (bot) { bot.pos = Math.min(1, bot.pos + dt / paceTime(ctx.level)); place(bot.view.car, bot.pos); }
      const s = players.map((p) => p.stats);
      shell.hud(two ? { P1: Math.round(players[0].car.pos * 100) + "%", P2: Math.round(players[1].car.pos * 100) + "%" } : { Score: s[0].score, Streak: s[0].streak, Lap: Math.round(players[0].car.pos * 100) + "%" });
      if (winner != null || (bot && bot.pos >= 1)) {
        const won = winner != null;
        if (won) shell.burstAt(players[winner].view.car, ctx.lowEnd ? 10 : 40);
        shell.end({
          score: s.reduce((a, x) => a + x.score, 0) + (won && !two ? 50 : 0),
          correct: s.reduce((a, x) => a + x.correct, 0), wrong: s.reduce((a, x) => a + x.wrong, 0),
          winner: two ? winner : won ? 0 : null, lost: !two && !won,
        });
      }
    };
    shell.hud(two ? { P1: "0%", P2: "0%" } : { Score: 0, Streak: 0, Lap: "0%" });
    players.forEach((p) => place(p.view.car, 0));
    if (bot) place(bot.view.car, 0);
    shell.start();
    return { destroy: () => shell.destroy() };
  },
};
export default game;
