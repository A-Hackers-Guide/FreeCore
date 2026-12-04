// Target Maker: combine four numbers with + − × ÷ to make the target.
// Self-contained (doesn't use ctx.next). Every puzzle is checked by the solver.
import { createShell, el, button, clamp, P1_KEYS } from "./common.js";

export const OPS = { "+": (a, b) => a + b, "-": (a, b) => a - b, "*": (a, b) => a * b, "/": (a, b) => a / b };
export const OP_SIGN = { "+": "+", "-": "−", "*": "×", "/": "÷" };
// Kid-friendly rules (used by both the solver and the player): no negative
// results, division only when exact, no dividing by zero.
export function applyOp(a, op, b) {
  if (op === "-" && a < b) return null;
  if (op === "/" && (b === 0 || a % b !== 0)) return null;
  const v = OPS[op](a, b);
  return Number.isFinite(v) ? v : null;
}
export const LEVELS = [
  null,
  { lo: 1, hi: 6, tmin: 5, tmax: 20, ops: ["+", "-"] },
  { lo: 1, hi: 9, tmin: 10, tmax: 30, ops: ["+", "-", "*"] },
  { lo: 1, hi: 10, tmin: 12, tmax: 40, ops: ["+", "-", "*", "/"] },
  { lo: 1, hi: 13, tmin: 20, tmax: 60, ops: ["+", "-", "*", "/"] },
  { lo: 2, hi: 20, tmin: 30, tmax: 120, ops: ["+", "-", "*", "/"] },
];

// Every value reachable using ALL the numbers, mapped to one expression for it.
export function reachable(nums, ops = ["+", "-", "*", "/"]) {
  // (no memo: a memo keyed by values would mix up expressions; 4 numbers is ~10k leaves)
  function go(list) {
    const out = new Map();
    if (list.length === 1) { out.set(list[0].v, list[0].e); return out; }
    for (let i = 0; i < list.length; i++) for (let j = 0; j < list.length; j++) {
      if (i === j) continue;
      const rest = list.filter((_, k) => k !== i && k !== j);
      for (const op of ops) {
        if ((op === "+" || op === "*") && j < i) continue; // commutative: one order is enough
        const v = applyOp(list[i].v, op, list[j].v);
        if (v == null) continue;
        const sub = go([...rest, { v, e: `(${list[i].e} ${OP_SIGN[op]} ${list[j].e})` }]);
        for (const [val, ex] of sub) if (!out.has(val)) out.set(val, ex);
      }
    }
    return out;
  }
  return go(nums.map((v) => ({ v, e: String(v) })));
}
// One solution expression (outer brackets removed) or null.
export function solve(nums, target, ops) {
  const ex = reachable(nums, ops).get(target);
  return ex == null ? null : ex.replace(/^\((.*)\)$/, "$1");
}
// Re-evaluate a solver expression (× ÷ − signs) to verify it independently.
export function evalExpr(s) {
  const toks = s.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").match(/\d+|[-+*/()]/g) || [];
  let p = 0;
  const atom = () => { const t = toks[p++]; if (t === "(") { const v = sum(); p++; return v; } return Number(t); };
  const prod = () => { let v = atom(); while (toks[p] === "*" || toks[p] === "/") { const o = toks[p++]; const w = atom(); v = o === "*" ? v * w : v / w; } return v; };
  const sum = () => { let v = prod(); while (toks[p] === "+" || toks[p] === "-") { const o = toks[p++]; const w = prod(); v = o === "+" ? v + w : v - w; } return v; };
  return sum();
}
// Generate a solvable puzzle { nums, target, ops, solution } for a level.
export function makePuzzle(r, level = 1) {
  const L = LEVELS[clamp(level, 1, 5)];
  for (let tries = 0; tries < 300; tries++) {
    const nums = [0, 0, 0, 0].map(() => r.int(L.lo, L.hi));
    const reach = reachable(nums, L.ops);
    const sum = nums.reduce((a, b) => a + b, 0);
    const cands = [...reach.keys()].filter((v) => Number.isInteger(v) && v >= L.tmin && v <= L.tmax && (tries > 150 || v !== sum));
    if (!cands.length) continue;
    // prefer 24 now and then at the classic levels
    const target = level >= 3 && cands.includes(24) && r() < 0.3 ? 24 : r.pick(cands);
    return { nums, target, ops: L.ops, solution: solve(nums, target, L.ops) };
  }
  const nums = [1, 2, 3, 4];
  return { nums, target: 10, ops: L.ops, solution: "1 + 2 + 3 + 4" };
}

const game = {
  id: "target", name: "Target Maker", icon: "🎯",
  desc: "Combine four numbers with + − × ÷ to hit the target.",
  players: [1], input: "both", selfContained: true,
  art: `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#be123c"/><circle cx="32" cy="26" r="17" fill="#fff"/><circle cx="32" cy="26" r="12" fill="#fb7185"/><circle cx="32" cy="26" r="6" fill="#fff"/><text x="32" y="30" font-size="10" text-anchor="middle" font-family="sans-serif" font-weight="800" fill="#be123c">24</text><g font-family="sans-serif" font-weight="800" font-size="9" fill="#fff" text-anchor="middle"><rect x="4" y="48" width="12" height="12" rx="3" fill="#fda4af"/><text x="10" y="57" fill="#881337">3</text><rect x="19" y="48" width="12" height="12" rx="3" fill="#fda4af"/><text x="25" y="57" fill="#881337">8</text><rect x="34" y="48" width="12" height="12" rx="3" fill="#fda4af"/><text x="40" y="57" fill="#881337">1</text><rect x="49" y="48" width="12" height="12" rx="3" fill="#fda4af"/><text x="55" y="57" fill="#881337">2</text></g></svg>`,
  howTo: "Use all four numbers once each to make the target. Pick a number, an operation, then another number — they combine into a new number. Keep going until one number is left. No negatives or leftovers when dividing!",
  mount(root, ctx) {
    const ROUNDS = 5;
    const shell = createShell(root, ctx, game, {
      controls: () => ctx.touch ? "Tap number, sign, number." : "Keys: 1-4 pick numbers, + - * / signs, Backspace undoes.",
      onStart: () => newPuzzle(),
    });
    const top = el("div", "gm-tg-top");
    const targetEl = el("div", "gm-tg-target");
    const msg = el("div", "gm-tg-msg", "&nbsp;");
    top.append(targetEl, msg);
    const tilesEl = el("div", "gm-tg-tiles");
    const opsEl = el("div", "gm-tg-ops");
    const tools = el("div", "gm-tg-tools");
    const undoBtn = button("gm-btn", "↶ Undo", () => undo());
    const resetBtn = button("gm-btn", "Reset", () => reset());
    const skipBtn = button("gm-btn gm-ghost", "Show me", () => giveUp());
    tools.append(undoBtn, resetBtn, skipBtn);
    shell.stage.append(top, tilesEl, opsEl, tools);

    let round = 0, puzzle = null, tiles = [], history = [], sel = null, op = null, solved = 0, skipped = 0, score = 0, started = 0, locked = false;
    const opBtns = {};
    for (const o of ["+", "-", "*", "/"]) {
      const b = button("gm-tg-op", OP_SIGN[o], () => pickOp(o));
      b.setAttribute("aria-label", { "+": "plus", "-": "minus", "*": "times", "/": "divided by" }[o]);
      opBtns[o] = b; opsEl.append(b);
    }
    function newPuzzle() {
      if (round >= ROUNDS) { finish(); return; }
      round++;
      puzzle = makePuzzle(ctx.rng, ctx.level);
      tiles = puzzle.nums.map((v, i) => ({ v, id: i, label: String(v) }));
      history = []; sel = null; op = null; locked = false;
      started = shell.time;
      targetEl.innerHTML = `<small>Make</small><b>${puzzle.target}</b>`;
      for (const o of Object.keys(opBtns)) opBtns[o].hidden = !puzzle.ops.includes(o);
      say("Use all four numbers.");
      render();
      const f = tilesEl.querySelector("button"); f && f.focus({ preventScroll: true });
    }
    function say(t, cls = "") { msg.className = "gm-tg-msg " + cls; msg.innerHTML = t; }
    function render() {
      tilesEl.innerHTML = "";
      tiles.forEach((t, k) => {
        const b = button("gm-tg-tile" + (sel === t ? " gm-sel" : ""), (ctx.touch ? "" : `<kbd class="gm-key">${k + 1}</kbd>`) + `<b>${t.v}</b>`, () => pickTile(t));
        b.setAttribute("aria-pressed", sel === t ? "true" : "false");
        tilesEl.append(b);
      });
      for (const [o, b] of Object.entries(opBtns)) b.classList.toggle("gm-sel", op === o);
      undoBtn.disabled = !history.length || locked;
      resetBtn.disabled = !history.length || locked;
      skipBtn.disabled = locked;
    }
    function pickTile(t) {
      if (locked || !shell.running) return;
      if (!sel || (sel && !op)) { sel = sel === t ? null : t; ctx.sfx("tick"); render(); focusTile(t); return; }
      if (t === sel) { sel = null; op = null; render(); return; }
      const v = applyOp(sel.v, op, t.v);
      if (v == null) {
        say(op === "-" ? "That would go below zero — try the other order." : "That doesn't divide evenly — try another pair.", "gm-bad");
        ctx.sfx("wrong");
        op = null; render(); return;
      }
      history.push(tiles.map((x) => ({ ...x })));
      const nt = { v, id: Math.random(), label: `${sel.v} ${OP_SIGN[op]} ${t.v}` };
      tiles = tiles.filter((x) => x !== sel && x !== t);
      tiles.push(nt);
      say(`${nt.label} = <b>${v}</b>`);
      ctx.sfx("pop");
      sel = tiles.length > 1 ? nt : null; op = null;
      render();
      if (tiles.length === 1) check();
      else focusTile(nt);
    }
    function focusTile(t) { const k = tiles.indexOf(t); const b = tilesEl.children[k]; if (b) b.focus({ preventScroll: true }); }
    function pickOp(o) {
      if (locked || !shell.running || !puzzle.ops.includes(o)) return;
      if (!sel) { say("Pick a number first."); return; }
      op = o; ctx.sfx("tick"); render();
      const other = tiles.find((x) => x !== sel); if (other) focusTile(other);
    }
    function check() {
      if (tiles[0].v === puzzle.target) {
        locked = true; solved++;
        const secs = shell.time - started;
        score += 30 + Math.max(0, Math.round(40 - secs)) + ctx.level * 4;
        say("You made " + puzzle.target + "! 🎉", "gm-good");
        ctx.sfx("correct"); ctx.haptic("success");
        shell.burstAt(targetEl, ctx.lowEnd ? 10 : 30);
        render();
        shell.after(1.4, newPuzzle);
      } else {
        say(`That makes ${tiles[0].v}, not ${puzzle.target}. Undo and try again!`, "gm-bad");
        ctx.sfx("wrong");
        shell.flash(targetEl, "gm-shake", 400);
      }
    }
    function undo() { if (locked || !history.length) return; tiles = history.pop(); sel = null; op = null; say("&nbsp;"); render(); }
    function reset() { if (locked || !history.length) return; tiles = history[0]; history = []; sel = null; op = null; say("&nbsp;"); render(); }
    function giveUp() {
      if (locked) return;
      locked = true; skipped++;
      say(`One way: <b>${puzzle.solution} = ${puzzle.target}</b>`);
      ctx.say && ctx.say("One way is " + puzzle.solution.replace(/×/g, "times").replace(/÷/g, "divided by").replace(/−/g, "minus") + " equals " + puzzle.target);
      render();
      const next = button("gm-btn gm-primary", round >= ROUNDS ? "Finish" : "Next puzzle", () => { next.remove(); newPuzzle(); });
      tools.append(next);
      next.focus({ preventScroll: true });
    }
    function finish() {
      shell.end({ score, correct: solved, wrong: skipped, winner: solved >= Math.ceil(ROUNDS / 2) ? 0 : null });
    }
    shell.onKey = (e) => {
      const k = P1_KEYS.indexOf(e.key);
      if (k >= 0 && tiles[k]) { pickTile(tiles[k]); return true; }
      const o = { "+": "+", "-": "-", "*": "*", x: "*", X: "*", "/": "/", "÷": "/", "×": "*" }[e.key];
      if (o) { pickOp(o); return true; }
      if (e.key === "Backspace") { undo(); return true; }
      return false;
    };
    shell.onTick = (dt, t) => shell.hud({ Puzzle: round + "/" + ROUNDS, Solved: solved, Score: score, Time: puzzle && !locked ? Math.floor(t - started) + "s" : "" });
    shell.hud({ Puzzle: "0/" + ROUNDS, Solved: 0, Score: 0 });
    shell.start();
    return { destroy: () => shell.destroy() };
  },
};
export default game;
