// Maze Keys: walk through a small maze to the treasure. Locked doors stand on
// the way; answer the question on a door to unlock it. Arrow keys / D-pad /
// on-screen arrows / tapping a neighbouring square all move.
import { createShell, choiceGrid, safeNext, applyAnswer, newStats, el, button, clamp, P1_KEYS, P2_KEYS } from "./common.js";

export const WALL = { N: 1, E: 2, S: 4, W: 8 };
export const DIRS = {
  N: { dx: 0, dy: -1, wall: WALL.N, back: WALL.S },
  E: { dx: 1, dy: 0, wall: WALL.E, back: WALL.W },
  S: { dx: 0, dy: 1, wall: WALL.S, back: WALL.N },
  W: { dx: -1, dy: 0, wall: WALL.W, back: WALL.E },
};
export const mazeSize = (level = 1) => [5, 6, 7, 8, 9][clamp(level, 1, 5) - 1];
export const doorCount = (level = 1) => [2, 3, 3, 4, 5][clamp(level, 1, 5) - 1];

// A "perfect" maze (every square reachable, exactly one route between any two)
// carved by an iterative depth-first search. cells[i] is a bitmask of WALLs.
export function makeMaze(w, h, rng) {
  const cells = new Array(w * h).fill(15);
  const seen = new Uint8Array(w * h);
  const stack = [0];
  seen[0] = 1;
  while (stack.length) {
    const i = stack[stack.length - 1], x = i % w, y = (i - x) / w;
    const opts = [];
    for (const k of ["N", "E", "S", "W"]) {
      const d = DIRS[k], nx = x + d.dx, ny = y + d.dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h && !seen[ny * w + nx]) opts.push([k, ny * w + nx]);
    }
    if (!opts.length) { stack.pop(); continue; }
    const [k, j] = opts[Math.floor(rng() * opts.length)];
    cells[i] &= ~DIRS[k].wall;
    cells[j] &= ~DIRS[k].back;
    seen[j] = 1;
    stack.push(j);
  }
  return { w, h, cells, start: 0, goal: w * h - 1 };
}
// Neighbour index when moving dir from i, or -1 when a wall / the edge is in the way.
export function neighbour(maze, i, dir) {
  const d = DIRS[dir], x = i % maze.w, y = (i - x) / maze.w, nx = x + d.dx, ny = y + d.dy;
  if (nx < 0 || ny < 0 || nx >= maze.w || ny >= maze.h) return -1;
  if (maze.cells[i] & d.wall) return -1;
  return ny * maze.w + nx;
}
// Shortest route (list of cell indexes, both ends included) or null. Squares in
// `blocked` (a Set) cannot be entered.
export function bfsPath(maze, from = maze.start, to = maze.goal, blocked = null) {
  const prev = new Int32Array(maze.w * maze.h).fill(-2);
  prev[from] = -1;
  const q = [from];
  for (let qi = 0; qi < q.length; qi++) {
    const i = q[qi];
    if (i === to) break;
    for (const k of ["N", "E", "S", "W"]) {
      const j = neighbour(maze, i, k);
      if (j < 0 || prev[j] !== -2 || (blocked && blocked.has(j))) continue;
      prev[j] = i;
      q.push(j);
    }
  }
  if (prev[to] === -2) return null;
  const path = [];
  for (let i = to; i !== -1; i = prev[i]) path.push(i);
  return path.reverse();
}
// Spread n doors evenly along the route, never on the start, the goal or the
// square right after the start.
export function placeDoors(path, n) {
  const inner = path.slice(2, -1);
  n = Math.max(0, Math.min(n, inner.length));
  const out = [];
  for (let k = 0; k < n; k++) out.push(inner[Math.min(inner.length - 1, Math.floor(((k + 0.5) * inner.length) / n))]);
  return [...new Set(out)];
}
export function makeLevel(level, rng) {
  const s = mazeSize(level);
  const maze = makeMaze(s, s, rng);
  const path = bfsPath(maze);
  return { maze, path, doors: new Set(placeDoors(path, doorCount(level))) };
}
const KEY_DIR = { ArrowUp: "N", ArrowRight: "E", ArrowDown: "S", ArrowLeft: "W", w: "N", d: "E", s: "S", a: "W", W: "N", D: "E", S: "S", A: "W" };

const heroSvg = `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="11" r="7" fill="#fcd34d"/><path d="M8 10 Q16 1 24 10 L24 8 Q16 -2 8 8Z" fill="#16a34a"/><circle cx="13.5" cy="11.5" r="1.3" fill="#111"/><circle cx="18.5" cy="11.5" r="1.3" fill="#111"/><path d="M13 15 Q16 17 19 15" stroke="#111" stroke-width="1.2" fill="none"/><rect x="10" y="18" width="12" height="11" rx="4" fill="#16a34a"/><circle cx="26" cy="20" r="3" fill="#fde047" stroke="#a16207" stroke-width="1.2"/><path d="M26 23 v6 M26 27 h2" stroke="#a16207" stroke-width="1.5"/></svg>`;

const game = {
  id: "dungeon", name: "Maze Keys", icon: "🗝️",
  desc: "Find your way through the maze. Answer questions to unlock the doors.",
  players: [1], input: "choice",
  art: `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#44403c"/><path d="M8 8 H56 V56 H8Z M8 22 H30 M20 22 V44 M34 8 V34 H46 M46 22 V48 M8 44 H20 M32 44 V56 M34 34 V44 H46" stroke="#e7e5e4" stroke-width="3" fill="none" stroke-linecap="round"/><rect x="36" y="38" width="8" height="10" rx="2" fill="#b45309"/><circle cx="42" cy="44" r="1.2" fill="#fde047"/><circle cx="14" cy="14" r="4" fill="#fcd34d"/><path d="M48 50 l3 -4 3 4 -3 3z" fill="#22d3ee"/></svg>`,
  howTo: "Guide the explorer to the treasure 💎. Locked doors 🔒 block the way: walk into one and answer its question to open it. A wrong answer just gives you a new question. Take your time!",
  mount(root, ctx) {
    const shell = createShell(root, ctx, game, {
      capture: true,
      controls: () => ctx.touch ? "Tap the arrows, or tap a square next to the explorer." : "Arrow keys or W A S D move. Answer doors with 1 2 3 4 or a click.",
      onStart: () => { say("Find the treasure! Walk into a locked door to open it."); shell.focusRoot(); },
    });
    const { maze, doors } = makeLevel(ctx.level, ctx.rng);
    const wrap = el("div", "gm-mz-wrap");
    const board = el("div", "gm-mz-board");
    board.style.setProperty("--w", maze.w);
    board.style.setProperty("--h", maze.h);
    board.setAttribute("role", "img");
    const cellEls = maze.cells.map((m, i) => {
      const c = el("div", "gm-mz-cell" + (m & WALL.N ? " gm-mz-n" : "") + (m & WALL.E ? " gm-mz-e" : "") + (m & WALL.S ? " gm-mz-s" : "") + (m & WALL.W ? " gm-mz-w" : ""));
      c.dataset.i = i;
      board.append(c);
      return c;
    });
    const hero = el("div", "gm-mz-hero", heroSvg);
    board.append(hero);
    const side = el("div", "gm-mz-side");
    const msg = el("div", "gm-mz-msg", "&nbsp;");
    msg.setAttribute("aria-live", "polite");
    const quiz = el("div", "gm-mz-quiz");
    quiz.hidden = true;
    const qEl = el("div", "gm-q gm-mz-q");
    const ans = el("div", "gm-mz-ans");
    quiz.append(el("div", "gm-mz-qhead", "🔒 This door asks:"), qEl, ans);
    const pad = el("div", "gm-mz-pad");
    const arrows = {};
    for (const [dir, label, name] of [["N", "▲", "Up"], ["W", "◀", "Left"], ["S", "▼", "Down"], ["E", "▶", "Right"]]) {
      const b = button("gm-btn gm-mz-arrow gm-mz-go-" + dir.toLowerCase(), label, () => move(dir));
      b.setAttribute("aria-label", "Move " + name.toLowerCase());
      b.tabIndex = -1;
      arrows[dir] = b;
      pad.append(b);
    }
    side.append(msg, quiz, pad);
    wrap.append(board, side);
    shell.stage.append(wrap);

    let pos = maze.start, stats = newStats(), steps = 0, asking = -1, item = null, grid = null, locked = false;
    const visited = new Set([pos]);
    function say(t) { msg.textContent = t; }
    function paint() {
      cellEls.forEach((c, i) => {
        c.classList.toggle("gm-mz-door", doors.has(i));
        c.classList.toggle("gm-mz-seen", visited.has(i));
        c.textContent = doors.has(i) ? "🔒" : i === maze.goal ? "💎" : "";
      });
      const x = pos % maze.w, y = (pos - x) / maze.w;
      hero.style.setProperty("--x", x);
      hero.style.setProperty("--y", y);
      const left = doors.size;
      board.setAttribute("aria-label", `Maze, ${maze.w} by ${maze.h}. You are at column ${x + 1}, row ${y + 1}. ${left} locked door${left === 1 ? "" : "s"} left.`);
      for (const k of Object.keys(arrows)) arrows[k].disabled = asking >= 0;
    }
    function move(dir) {
      if (!shell.running || asking >= 0 || locked) return;
      const j = neighbour(maze, pos, dir);
      if (j < 0) { ctx.sfx("tick"); shell.flash(hero, "gm-mz-bump", 250); return; }
      if (doors.has(j)) { ask(j); return; }
      pos = j; steps++;
      visited.add(j);
      paint();
      if (pos === maze.goal) win();
    }
    function ask(door) {
      asking = door;
      item = safeNext(ctx);
      qEl.innerHTML = ctx.math(item.q);
      grid = choiceGrid(item, ctx, { keys: ctx.touch ? null : P1_KEYS, onPick: answer });
      ans.innerHTML = "";
      ans.append(grid.el);
      quiz.hidden = false;
      cellEls[door].classList.add("gm-mz-asking");
      delete root.dataset.nav; // let the D-pad / arrow keys move focus between answers
      say("Answer to open the door.");
      paint();
      grid.buttons[0].focus({ preventScroll: true });
    }
    function answer(k) {
      if (asking < 0 || !grid || grid.buttons[0].disabled || !shell.running) return;
      const ok = k === item.correct;
      grid.reveal(k);
      stats = applyAnswer(stats, ok, ctx.level, { loseLife: false });
      if (ok) {
        ctx.sfx("correct"); ctx.haptic("success");
        say("Click! The door is open.");
        const door = asking;
        shell.burstAt(cellEls[door], ctx.lowEnd ? 5 : 14);
        shell.after(0.6, () => {
          doors.delete(door);
          cellEls[door].classList.remove("gm-mz-asking");
          quiz.hidden = true;
          asking = -1;
          root.dataset.nav = "capture";
          shell.focusRoot();
          paint();
        });
      } else {
        ctx.sfx("wrong"); ctx.haptic("error");
        msg.innerHTML = "Not quite: it was " + ctx.math(item.answerText) + ". Here's another one.";
        const door = asking;
        shell.after(1.6, () => { if (asking === door) ask(door); });
      }
    }
    function win() {
      locked = true;
      say("You found the treasure!");
      shell.burstAt(hero, ctx.lowEnd ? 10 : 40);
      shell.after(0.6, () => shell.end({ score: stats.score + 50 + Math.max(0, maze.w * maze.h - steps), correct: stats.correct, wrong: stats.wrong, winner: 0 }));
    }
    shell.on(board, "click", (e) => {
      const c = e.target.closest(".gm-mz-cell");
      if (!c) return;
      const j = Number(c.dataset.i), x = pos % maze.w, y = (pos - x) / maze.w, jx = j % maze.w, jy = (j - jx) / maze.w;
      const dir = jx === x && jy === y - 1 ? "N" : jx === x && jy === y + 1 ? "S" : jy === y && jx === x - 1 ? "W" : jy === y && jx === x + 1 ? "E" : null;
      if (dir) move(dir);
    });
    shell.onKey = (e) => {
      if (asking >= 0) {
        let k = P1_KEYS.indexOf(e.key);
        if (k < 0) k = P2_KEYS.indexOf(e.key);
        if (k >= 0 && item && k < item.choices.length) { answer(k); return true; }
        return false;
      }
      const dir = KEY_DIR[e.key];
      if (dir) { move(dir); return true; }
      return false;
    };
    shell.onTick = (dt, t) => shell.hud({ Doors: doors.size, Steps: steps, Score: stats.score, Time: Math.floor(t) + "s" });
    shell.onPause = (p) => {
      // the shell re-captures the arrows on resume; hand them back to the answers
      if (!p && asking >= 0) setTimeout(() => { if (asking >= 0 && !shell.ended) { delete root.dataset.nav; grid && grid.buttons.find((b) => !b.disabled)?.focus({ preventScroll: true }); } }, 0);
    };
    paint();
    shell.hud({ Doors: doors.size, Steps: 0, Score: 0 });
    shell.start();
    return { destroy: () => shell.destroy() };
  },
};
export default game;
