// Rocket Fuel: every right answer fuels the next stage and the rocket climbs
// through the layers of the atmosphere to orbit. Solo (3 misfires allowed) or
// 2 players split-screen racing to orbit (a wrong answer stalls your engine).
import { createShell, choiceGrid, safeNext, applyAnswer, newStats, hearts, el, clamp, P1_KEYS, P2_KEYS } from "./common.js";

// Altitude (km) after n fuel stages. Stage GOAL (400 km, where many space
// stations orbit) wins; the last two stages just give the sky column headroom.
export const ROCKET = { lives: 3, stall: 1.2, goal: 12, alt: [0, 3, 8, 12, 20, 35, 50, 65, 85, 100, 180, 280, 400, 550, 700] };
// Approximate layer boundaries of Earth's atmosphere (km). Space is usually
// counted from the Kármán line at 100 km.
export const LAYERS = [
  { id: "tropo", name: "Troposphere", from: 0, to: 12, note: "Weather and clouds happen here." },
  { id: "strato", name: "Stratosphere", from: 12, to: 50, note: "The ozone layer is here." },
  { id: "meso", name: "Mesosphere", from: 50, to: 85, note: "Most meteors burn up here." },
  { id: "thermo", name: "Thermosphere", from: 85, to: 600, note: "Auroras glow and space stations orbit here." },
  { id: "exo", name: "Exosphere", from: 600, to: 10000, note: "The thin outer edge, fading into space." },
];
export const KARMAN = 100;
export const skyLayer = (km) => LAYERS.find((l) => km < l.to) || LAYERS[LAYERS.length - 1];
export const altitudeFor = (stages) => ROCKET.alt[clamp(Math.floor(stages), 0, ROCKET.alt.length - 1)];
// Position (0..1) in the sky column for an altitude: piecewise-linear in stages.
export function altToFrac(km) {
  const A = ROCKET.alt, top = A.length - 1;
  if (km <= 0) return 0;
  if (km >= A[top]) return 1;
  for (let i = 1; i <= top; i++) if (km <= A[i]) return (i - 1 + (km - A[i - 1]) / (A[i] - A[i - 1])) / top;
  return 1;
}
export const reachedOrbit = (stages) => stages >= ROCKET.goal;

const rocketSvg = (body, fin) => `<svg viewBox="0 0 32 64" aria-hidden="true"><path class="gm-rk-flame" d="M11 50 Q16 66 21 50 Z" fill="#f97316"/><path class="gm-rk-flame" d="M13 50 Q16 60 19 50 Z" fill="#fde047"/><path d="M16 2 Q27 14 25 46 L7 46 Q5 14 16 2Z" fill="${body}"/><circle cx="16" cy="22" r="5" fill="#bae6fd" stroke="#334155" stroke-width="2"/><path d="M7 34 L1 48 L8 46Z M25 34 L31 48 L24 46Z" fill="${fin}"/><rect x="9" y="46" width="14" height="4" rx="1" fill="#475569"/></svg>`;
const COLORS = [["#f1f5f9", "#ef4444"], ["#e0f2fe", "#3b82f6"]];

const game = {
  id: "rocket", name: "Rocket Fuel", icon: "🚀",
  desc: "Fuel your rocket with right answers and climb through the sky to orbit.",
  players: [1, 2], input: "choice",
  art: `<svg viewBox="0 0 64 64"><defs><linearGradient id="gmrkg" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#7dd3fc"/><stop offset=".55" stop-color="#1e3a8a"/><stop offset="1" stop-color="#020617"/></linearGradient></defs><rect width="64" height="64" rx="12" fill="url(#gmrkg)"/><circle cx="12" cy="10" r="1.2" fill="#fff"/><circle cx="50" cy="8" r="1" fill="#fff"/><circle cx="42" cy="18" r=".9" fill="#fff"/><path d="M0 54 Q16 48 32 54 T64 54 V64 H0Z" fill="#e2e8f0"/><g transform="translate(22 8) scale(.62)">${rocketSvg("#f1f5f9", "#ef4444").replace(/<\/?svg[^>]*>/g, "")}</g></svg>`,
  howTo: "Each right answer fuels the next stage of your rocket. Climb from the troposphere, past the edge of space at 100 km, all the way to orbit at 400 km! Three misfires and the flight is over (in 2-player mode a wrong answer just stalls your engine for a moment).",
  mount(root, ctx) {
    const two = ctx.players === 2;
    const shell = createShell(root, ctx, game, {
      controls: () => ctx.touch ? "Tap an answer on your side." : two ? "Player 1: keys 1 2 3 4 · Player 2: keys 7 8 9 0" : "Keys 1 2 3 4, or click an answer.",
      onStart: () => players.forEach((p) => nextQ(p)),
    });
    const wrap = el("div", "gm-rk-wrap" + (two ? " gm-split" : ""));
    const sky = el("div", "gm-rk-sky");
    sky.setAttribute("aria-hidden", "true");
    for (const L of LAYERS) {
      const lo = altToFrac(L.from), hi = altToFrac(L.to);
      if (lo >= 1) continue;
      const band = el("div", "gm-rk-band gm-rk-" + L.id, `<span>${L.name}</span>`);
      band.style.setProperty("--lo", lo.toFixed(4));
      band.style.setProperty("--hi", Math.min(1, hi).toFixed(4));
      sky.append(band);
    }
    const mark = (km, label, cls) => { const m = el("div", "gm-rk-mark " + cls, `<span>${label}</span>`); m.style.setProperty("--f", altToFrac(km).toFixed(4)); sky.append(m); };
    mark(KARMAN, "Edge of space · 100 km", "gm-rk-karman");
    mark(altitudeFor(ROCKET.goal), "Orbit · 400 km", "gm-rk-orbit");
    const pads = el("div", "gm-rk-pads" + (two ? " gm-split" : ""));
    wrap.append(sky, pads);
    shell.stage.append(wrap);

    const players = [0, 1].slice(0, two ? 2 : 1).map((i) => {
      const ship = el("div", "gm-rk-ship gm-p" + (i + 1), rocketSvg(COLORS[i][0], COLORS[i][1]));
      ship.style.setProperty("--lane", two ? (i === 0 ? 0.3 : 0.7) : 0.5);
      sky.append(ship);
      const pad = el("div", "gm-rk-pad gm-p" + (i + 1));
      pad.append(el("div", "gm-rk-who", two ? `Player ${i + 1}` : ""), el("div", "gm-rk-layer"), el("div", "gm-q"), el("div", "gm-rk-ans"));
      pads.append(pad);
      return { i, ship, pad, stages: 0, shown: 0, stats: newStats(two ? null : ROCKET.lives), item: null, grid: null, locked: true, keys: i === 0 ? P1_KEYS : P2_KEYS, spaced: false };
    });

    function setLayer(p, extra = "") {
      const km = altitudeFor(p.stages), L = skyLayer(km);
      p.pad.querySelector(".gm-rk-layer").innerHTML = `<b>${km} km</b> · ${L.name}${extra ? " · " + extra : ""}`;
    }
    function nextQ(p) {
      if (shell.ended) return;
      p.item = safeNext(ctx);
      p.pad.querySelector(".gm-q").innerHTML = ctx.math(p.item.q);
      p.grid = choiceGrid(p.item, ctx, { keys: ctx.touch ? null : p.keys, onPick: (k) => answer(p, k) });
      const box = p.pad.querySelector(".gm-rk-ans");
      box.innerHTML = "";
      box.append(p.grid.el);
      p.locked = false;
      if (!two) p.grid.buttons[0].focus({ preventScroll: true });
    }
    function answer(p, k) {
      if (p.locked || !shell.running) return;
      p.locked = true;
      const ok = k === p.item.correct;
      p.grid.reveal(k);
      p.stats = applyAnswer(p.stats, ok, ctx.level);
      if (ok) {
        p.stages = Math.min(ROCKET.goal, p.stages + 1);
        ctx.sfx("correct"); ctx.haptic("success");
        shell.flash(p.ship, "gm-rk-burn", 700);
        let note = skyLayer(altitudeFor(p.stages)).note;
        if (!p.spaced && altitudeFor(p.stages) >= KARMAN) { p.spaced = true; note = "You crossed the edge of space!"; shell.burstAt(p.ship, ctx.lowEnd ? 6 : 20); }
        setLayer(p, note);
        if (reachedOrbit(p.stages)) { shell.after(ctx.reducedMotion ? 0.2 : 1.0, () => finish(p.i)); return; }
      } else {
        ctx.sfx("wrong"); ctx.haptic("error");
        shell.flash(p.ship, "gm-rk-misfire", 800);
        setLayer(p, two ? "Engine stalled!" : "Misfire!");
        if (!two && p.stats.lives <= 0) { shell.after(1.2, () => finish(null)); return; }
      }
      shell.after(ok ? 0.45 : two ? ROCKET.stall : 1.1, () => nextQ(p));
    }
    function finish(winner) {
      if (shell.ended) return;
      const s = players.map((p) => p.stats);
      const alt = Math.max(...players.map((p) => altitudeFor(p.stages)));
      shell.end({
        score: s.reduce((a, x) => a + x.score, 0) + (two ? 0 : Math.round(alt / 10) + (winner === 0 ? 50 : 0)),
        correct: s.reduce((a, x) => a + x.correct, 0), wrong: s.reduce((a, x) => a + x.wrong, 0),
        winner, lost: !two && winner == null,
      });
    }
    shell.onKey = (e) => {
      for (const p of players) {
        const k = p.keys.indexOf(e.key);
        if (k >= 0 && p.item && k < p.item.choices.length) { answer(p, k); return true; }
      }
      if (!two) { const k = P2_KEYS.indexOf(e.key); if (k >= 0 && players[0].item && k < players[0].item.choices.length) { answer(players[0], k); return true; } }
      return false;
    };
    const place = (p) => p.ship.style.setProperty("--f", altToFrac(p.shown).toFixed(4));
    shell.onTick = (dt) => {
      for (const p of players) {
        const target = altitudeFor(p.stages);
        if (p.shown !== target) {
          p.shown = ctx.reducedMotion || Math.abs(target - p.shown) < 0.5 ? target : p.shown + (target - p.shown) * (1 - Math.exp(-dt * 3.5));
          place(p);
        }
      }
      const a = (p) => Math.round(p.shown) + " km";
      shell.hud(two ? { P1: a(players[0]), P2: a(players[1]) } : { Altitude: a(players[0]), Lives: hearts(players[0].stats.lives, ROCKET.lives), Score: players[0].stats.score });
    };
    players.forEach((p) => { place(p); setLayer(p, "Ready for launch"); });
    shell.hud(two ? { P1: "0 km", P2: "0 km" } : { Altitude: "0 km", Lives: hearts(ROCKET.lives, ROCKET.lives), Score: 0 });
    shell.start();
    return { destroy: () => shell.destroy() };
  },
};
export default game;
