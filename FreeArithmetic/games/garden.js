// Answer Garden: a calm, untimed game for young learners. Every right answer
// plants or grows a flower; three in a row gives a bonus growth step; a
// wrong answer only brings a passing cloud (nothing is lost).
import { createShell, choiceGrid, safeNext, applyAnswer, newStats, el, P1_KEYS, P2_KEYS } from "./common.js";

// plots: number of flower beds; maxStage: fully bloomed; streakEvery: a streak
// of this many gives a bonus growth step; maxQ: questions before the day ends.
export const GARDEN = { plots: 6, maxStage: 3, streakEvery: 3, maxQ: 24 };
export const newGarden = (plots = GARDEN.plots) => ({ plots: Array(plots).fill(0), cloud: false });
export const gardenDone = (g) => g.plots.every((s) => s >= GARDEN.maxStage);
// Pure: apply one answer. streak = streak INCLUDING this answer (0 when wrong).
// Returns { garden, grew: [plot indexes that changed], bloom: bool (streak bonus) }.
export function gardenStep(g, ok, streak = 0) {
  const n = { plots: g.plots.slice(), cloud: false };
  const grew = new Set();
  if (!ok) { n.cloud = true; return { garden: n, grew: [], bloom: false }; }
  // grow the flower that is already growing, otherwise plant the next empty bed
  const growOne = () => {
    let i = n.plots.findIndex((s) => s > 0 && s < GARDEN.maxStage);
    if (i < 0) i = n.plots.indexOf(0);
    if (i >= 0) { n.plots[i]++; grew.add(i); }
  };
  growOne();
  // a streak (every streakEvery in a row) gives a bonus growth step
  const bloom = streak > 0 && streak % GARDEN.streakEvery === 0;
  if (bloom) growOne();
  return { garden: n, grew: [...grew].sort((a, b) => a - b), bloom };
}

const FLOWERS = ["🌷", "🌻", "🌼", "🌸", "🌺", "🪻"];
const stageFace = (stage, k) => stage <= 0 ? "" : stage === 1 ? "🌱" : stage === 2 ? "🌿" : FLOWERS[k % FLOWERS.length];
const STAGE_NAME = ["empty bed", "a seedling", "a growing plant", "a flower in bloom"];
const CHEERS = ["Lovely!", "It's growing!", "Well done!", "Beautiful!", "Yes!", "Super!"];

const game = {
  id: "garden", name: "Answer Garden", icon: "🌷",
  desc: "A calm, untimed game: every right answer grows a flower.",
  players: [1], input: "choice",
  art: `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#bae6fd"/><circle cx="50" cy="14" r="7" fill="#fde047"/><rect y="44" width="64" height="20" fill="#86efac"/><rect y="52" width="64" height="12" fill="#a16207"/><path d="M16 52 V34 M32 52 V28 M48 52 V38" stroke="#15803d" stroke-width="3"/><path d="M16 42 q-6 -2 -7 -7 q6 0 7 7z M32 38 q6 -2 7 -7 q-6 0 -7 7z" fill="#22c55e"/><circle cx="16" cy="30" r="5" fill="#f472b6"/><circle cx="16" cy="30" r="2" fill="#fde047"/><circle cx="32" cy="23" r="6" fill="#facc15"/><circle cx="32" cy="23" r="2.4" fill="#92400e"/><circle cx="48" cy="34" r="4.5" fill="#a78bfa"/><circle cx="48" cy="34" r="1.8" fill="#fef9c3"/></svg>`,
  howTo: "Take your time, there is no clock. Each right answer plants a seed or helps a flower grow. Get three in a row for a bonus burst of growth! A wrong answer just brings a little cloud. Can you make every flower bloom?",
  mount(root, ctx) {
    const shell = createShell(root, ctx, game, {
      controls: () => ctx.touch ? "Tap an answer." : "Keys 1 2 3 4, or click an answer.",
      onStart: () => nextQ(),
    });
    const scene = el("div", "gm-gd-scene");
    const sun = el("div", "gm-gd-sun", "☀️");
    const cloud = el("div", "gm-gd-cloud", "☁️");
    cloud.setAttribute("aria-hidden", "true"); sun.setAttribute("aria-hidden", "true");
    const beds = el("div", "gm-gd-beds");
    beds.setAttribute("role", "list");
    beds.setAttribute("aria-label", "Your garden");
    const bedEls = [];
    for (let k = 0; k < GARDEN.plots; k++) {
      const b = el("div", "gm-gd-bed", `<span class="gm-gd-plant"></span><span class="gm-gd-soil"></span>`);
      b.setAttribute("role", "listitem");
      beds.append(b);
      bedEls.push(b);
    }
    scene.append(sun, cloud, beds);
    const msg = el("div", "gm-gd-msg", "&nbsp;");
    msg.setAttribute("aria-live", "polite");
    const qEl = el("div", "gm-q gm-gd-q");
    const ans = el("div", "gm-gd-ans");
    shell.stage.append(scene, msg, qEl, ans);

    let garden = newGarden(), stats = newStats(), item = null, grid = null, locked = true, asked = 0;
    function paint(changed = []) {
      garden.plots.forEach((s, k) => {
        const b = bedEls[k];
        b.querySelector(".gm-gd-plant").textContent = stageFace(s, k);
        b.dataset.stage = s;
        b.setAttribute("aria-label", `Bed ${k + 1}: ${STAGE_NAME[s]}`);
        if (changed.includes(k) && !ctx.reducedMotion) shell.flash(b, "gm-gd-grow", 600);
      });
      cloud.classList.toggle("gm-on", garden.cloud);
    }
    function nextQ() {
      if (shell.ended) return;
      if (gardenDone(garden) || asked >= GARDEN.maxQ) { finish(); return; }
      asked++;
      item = safeNext(ctx);
      qEl.innerHTML = ctx.math(item.q);
      grid = choiceGrid(item, ctx, { keys: ctx.touch ? null : P1_KEYS, onPick: answer });
      ans.innerHTML = "";
      ans.append(grid.el);
      locked = false;
      grid.buttons[0].focus({ preventScroll: true });
    }
    function answer(k) {
      if (locked || !shell.running) return;
      locked = true;
      const ok = k === item.correct;
      grid.reveal(k);
      stats = applyAnswer(stats, ok, ctx.level, { loseLife: false });
      const r = gardenStep(garden, ok, ok ? stats.streak : 0);
      garden = r.garden;
      paint(r.grew);
      if (ok) {
        ctx.sfx("correct"); ctx.haptic("success");
        msg.className = "gm-gd-msg gm-good";
        msg.textContent = r.bloom ? `${stats.streak} in a row: bonus growth!` : CHEERS[stats.correct % CHEERS.length];
        const target = bedEls[r.grew[0] ?? 0];
        shell.burstAt(target, ctx.lowEnd ? 4 : r.bloom ? 24 : 10);
      } else {
        ctx.sfx("wrong");
        msg.className = "gm-gd-msg";
        msg.innerHTML = "A little cloud floats by. The answer was " + ctx.math(item.answerText) + ".";
      }
      shell.after(ok ? 0.9 : 2.0, nextQ);
    }
    function finish() {
      const full = gardenDone(garden);
      const bloomed = garden.plots.filter((s) => s >= GARDEN.maxStage).length;
      if (full) shell.burstAt(beds, ctx.lowEnd ? 10 : 40);
      shell.end({ score: stats.score + bloomed * 10 + (full ? 40 : 0), correct: stats.correct, wrong: stats.wrong, winner: full ? 0 : null, lost: false });
    }
    shell.onKey = (e) => {
      if (!item || locked) return false;
      let k = P1_KEYS.indexOf(e.key);
      if (k < 0) k = P2_KEYS.indexOf(e.key);
      if (k >= 0 && k < item.choices.length) { answer(k); return true; }
      return false;
    };
    shell.onTick = () => {
      const bloomed = garden.plots.filter((s) => s >= GARDEN.maxStage).length;
      shell.hud({ Flowers: bloomed + "/" + GARDEN.plots, Streak: stats.streak, Score: stats.score });
    };
    paint();
    shell.hud({ Flowers: "0/" + GARDEN.plots, Streak: 0, Score: 0 });
    shell.start();
    return { destroy: () => shell.destroy() };
  },
};
export default game;
