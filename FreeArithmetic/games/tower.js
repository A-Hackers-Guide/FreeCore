// Castle Guard: creatures march on the castle; every right answer fires a tower
// at the creature closest to the walls. Survive five waves.
import { createShell, choiceGrid, safeNext, applyAnswer, newStats, hearts, el, P1_KEYS, P2_KEYS, clamp } from "./common.js";

export const TOWER = { lanes: 3, wall: 0.17, waves: 5, lives: 5 };
// Wave n (1-based) at difficulty level: how many creatures, how fast (field
// widths per second) and seconds between spawns.
export function towerWave(n, level = 1) {
  level = clamp(level, 1, 5);
  return {
    count: 3 + n * 2,
    speed: (1 / 15) * (1 + 0.1 * (level - 1)) * (1 + 0.07 * (n - 1)),
    gap: Math.max(1.8, 5 - 0.35 * n - 0.3 * level),
    armored: level >= 4 ? Math.floor(n / 2) : 0,
  };
}
// The creature a tower should hit: the one closest to the wall (smallest x).
export function pickTarget(creatures) {
  let best = null;
  for (const c of creatures) if (!c.dead && (!best || c.x < best.x)) best = c;
  return best;
}
// Move creatures; returns how many reached the wall this step (each costs a life).
export function advanceCreatures(creatures, dt) {
  let leaked = 0;
  for (const c of creatures) {
    if (c.dead) continue;
    c.x -= c.speed * dt;
    if (c.x <= TOWER.wall) { c.dead = true; c.leaked = true; leaked++; }
  }
  return leaked;
}

const CRITTER = ["#84cc16", "#f97316", "#a855f7", "#06b6d4", "#ec4899"];
const critterSvg = (color, armored) => `<svg viewBox="0 0 40 40" aria-hidden="true"><ellipse cx="20" cy="36" rx="13" ry="3" fill="#000" opacity=".2"/><path d="M6 30 Q4 12 20 8 Q36 12 34 30 Q20 36 6 30Z" fill="${color}"/>${armored ? `<path d="M8 22 Q20 12 32 22 L32 27 Q20 20 8 27Z" fill="#94a3b8" stroke="#475569"/>` : ""}<circle cx="14" cy="19" r="4.5" fill="#fff"/><circle cx="26" cy="19" r="4.5" fill="#fff"/><circle cx="13" cy="19.5" r="2" fill="#111"/><circle cx="25" cy="19.5" r="2" fill="#111"/><path d="M15 27 Q20 30 25 27" stroke="#111" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M12 9 L9 3 M28 9 L31 3" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/></svg>`;
const towerSvg = `<svg viewBox="0 0 32 40" aria-hidden="true"><rect x="7" y="12" width="18" height="26" fill="#9ca3af" stroke="#4b5563"/><path d="M5 12 h22 v-6 h-4 v3 h-4 v-3 h-6 v3 h-4 v-3 h-4z" fill="#d1d5db" stroke="#4b5563"/><rect x="13" y="20" width="6" height="8" rx="3" fill="#1f2937"/><path d="M16 6 v-6 l7 3 -7 3" fill="#f43f5e"/></svg>`;

const game = {
  id: "tower", name: "Castle Guard", icon: "🏰",
  desc: "Answer to fire the towers and keep the critters out of your castle.",
  players: [1], input: "choice",
  art: `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#14532d"/><rect x="0" y="44" width="64" height="20" fill="#3f6212"/><g transform="translate(4 14) scale(.9)"><rect x="2" y="12" width="20" height="30" fill="#cbd5e1" stroke="#475569"/><path d="M0 12h24v-6h-4v3h-4v-3h-6v3h-4v-3H0z" fill="#e2e8f0" stroke="#475569"/><rect x="8" y="28" width="8" height="14" rx="4" fill="#78350f"/></g><g transform="translate(36 30) scale(.62)">${critterSvg("#a855f7").replace(/<\/?svg[^>]*>/g, "")}</g><circle cx="30" cy="30" r="3" fill="#fbbf24"/></svg>`,
  howTo: "Critters are marching on your castle! Every right answer fires a tower at the critter closest to the walls. A streak of 5 fires every tower at once. Don't let them reach the gate — survive 5 waves.",
  mount(root, ctx) {
    const shell = createShell(root, ctx, game, {
      controls: () => ctx.touch ? "Tap the right answer to fire." : "Keys 1 2 3 4 or click an answer.",
      onStart: () => { startWave(1); nextQ(); },
    });
    const field = el("div", "gm-tw-field");
    const castle = el("div", "gm-tw-castle", `<svg viewBox="0 0 40 120" preserveAspectRatio="none" aria-hidden="true"><rect x="0" y="0" width="40" height="120" fill="#cbd5e1"/><path d="M0 0 H40" stroke="#64748b" stroke-width="4" stroke-dasharray="6 4"/><rect x="12" y="46" width="16" height="28" rx="8" fill="#78350f"/></svg>`);
    field.append(castle);
    const towers = [];
    for (let l = 0; l < TOWER.lanes; l++) {
      const lane = el("div", "gm-tw-lane");
      lane.style.top = (l / TOWER.lanes) * 100 + "%";
      lane.style.height = 100 / TOWER.lanes + "%";
      const tw = el("div", "gm-tw-tower", towerSvg);
      lane.append(tw);
      field.append(lane);
      towers.push({ lane, tw });
    }
    const banner = el("div", "gm-banner");
    banner.hidden = true;
    field.append(banner);
    const panel = el("div", "gm-tw-panel");
    const qEl = el("div", "gm-q");
    const ansBox = el("div", "gm-tw-ans");
    panel.append(qEl, ansBox);
    shell.stage.append(field, panel);

    let stats = newStats(TOWER.lives), creatures = [], wave = 0, toSpawn = 0, spawnIn = 0, waveDef = null, item = null, grid = null, locked = true, between = false;

    function showBanner(text, sec = 1.6) {
      banner.textContent = text; banner.hidden = false;
      shell.after(sec, () => { banner.hidden = true; });
    }
    function startWave(n) {
      wave = n; waveDef = towerWave(n, ctx.level); toSpawn = waveDef.count; spawnIn = 1.2; between = false;
      showBanner("Wave " + n + (n === TOWER.waves ? " · final!" : ""));
      ctx.sfx("level");
    }
    function spawn() {
      const lane = Math.floor(ctx.rng() * TOWER.lanes);
      const armored = waveDef.armored > 0 && toSpawn <= waveDef.armored;
      const c = { x: 1.02, lane, speed: waveDef.speed * (0.85 + ctx.rng() * 0.3), hp: armored ? 2 : 1, dead: false, el: el("div", "gm-tw-critter", critterSvg(CRITTER[Math.floor(ctx.rng() * CRITTER.length)], armored)) };
      towers[lane].lane.append(c.el);
      creatures.push(c);
    }
    function nextQ() {
      if (shell.ended) return;
      item = safeNext(ctx);
      qEl.innerHTML = ctx.math(item.q);
      grid = choiceGrid(item, ctx, { keys: ctx.touch ? null : P1_KEYS, onPick: answer });
      ansBox.innerHTML = ""; ansBox.append(grid.el);
      locked = false;
      if (ctx.tv) grid.buttons[0].focus({ preventScroll: true });
    }
    function fire(target) {
      const t = towers[target.lane];
      t.tw.classList.add("gm-fire");
      setTimeout(() => t.tw.classList.remove("gm-fire"), 250);
      const hit = () => {
        target.hp--;
        if (target.hp <= 0) {
          target.dead = true;
          if (target.el.isConnected) { shell.burstAt(target.el, ctx.lowEnd ? 5 : 12); target.el.classList.add("gm-poof"); setTimeout(() => target.el.remove(), 300); }
        } else shell.flash(target.el, "gm-hit", 300);
      };
      if (ctx.reducedMotion || !t.tw.animate) { hit(); return; }
      const [x1, y1] = shell.rel(t.tw), [x2, y2] = shell.rel(target.el);
      const b = el("i", "gm-tw-shot");
      b.style.left = x1 + "px"; b.style.top = y1 + "px";
      shell.fx.append(b);
      const a = b.animate([{ transform: "translate(-50%,-50%)" }, { transform: `translate(calc(-50% + ${x2 - x1}px), calc(-50% + ${y2 - y1}px))` }], { duration: 220, easing: "ease-in" });
      a.onfinish = () => { b.remove(); hit(); };
    }
    function answer(k) {
      if (locked || !shell.running) return;
      locked = true;
      const ok = k === item.correct;
      grid.reveal(k);
      stats = applyAnswer(stats, ok, ctx.level, { loseLife: false });
      if (ok) {
        ctx.sfx("correct"); ctx.haptic("success");
        const live = creatures.filter((c) => !c.dead);
        if (stats.streak > 0 && stats.streak % 5 === 0) {
          // volley: every tower fires at the closest critter in its lane
          for (let l = 0; l < TOWER.lanes; l++) { const tg = pickTarget(live.filter((c) => c.lane === l)); if (tg) fire(tg); }
          showBanner("Volley!", 0.9);
        } else {
          const tg = pickTarget(live);
          if (tg) fire(tg);
        }
      } else { ctx.sfx("wrong"); ctx.haptic("error"); }
      shell.after(ok ? 0.3 : 1.0, nextQ);
    }
    shell.onKey = (e) => {
      let k = P1_KEYS.indexOf(e.key); if (k < 0) k = P2_KEYS.indexOf(e.key);
      if (k >= 0 && item && k < item.choices.length) { answer(k); return true; }
      return false;
    };
    shell.onTick = (dt) => {
      if (!between && toSpawn > 0) { spawnIn -= dt; if (spawnIn <= 0) { spawn(); toSpawn--; spawnIn = waveDef.gap; } }
      const leaked = advanceCreatures(creatures, dt);
      for (const c of creatures) {
        if (c.leaked && c.el.isConnected) { c.el.remove(); }
        else if (!c.dead) c.el.style.setProperty("--x", c.x.toFixed(4));
      }
      if (leaked) {
        stats = { ...stats, lives: Math.max(0, stats.lives - leaked), streak: 0 };
        ctx.sfx("wrong"); ctx.haptic("error");
        shell.flash(castle, "gm-hurt", 500);
      }
      creatures = creatures.filter((c) => !c.dead || (c.el.isConnected && !c.leaked));
      shell.hud({ Wave: wave + "/" + TOWER.waves, Score: stats.score, Castle: hearts(stats.lives, TOWER.lives) });
      if (stats.lives <= 0) { finish(false); return; }
      if (!between && toSpawn === 0 && !creatures.some((c) => !c.dead)) {
        if (wave >= TOWER.waves) { finish(true); return; }
        between = true;
        showBanner("Wave cleared!", 1.4);
        shell.after(2, () => startWave(wave + 1));
      }
    };
    function finish(won) {
      if (won) shell.burstAt(castle, ctx.lowEnd ? 10 : 40);
      shell.end({ score: stats.score + (won ? stats.lives * 20 : 0), correct: stats.correct, wrong: stats.wrong, winner: won ? 0 : null, lost: !won });
    }
    shell.hud({ Wave: "0/" + TOWER.waves, Score: 0, Castle: hearts(TOWER.lives, TOWER.lives) });
    shell.start();
    return { destroy: () => shell.destroy() };
  },
};
export default game;
