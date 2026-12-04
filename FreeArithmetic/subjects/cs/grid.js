// CS part 1: computational thinking for young learners and robot-grid puzzles.
// Sequencing, patterns, robot programs on a grid, loops (repeat), events, simple conditionals.
import { L, mc, orderQ, num, code, cap, sum } from "./util.js";

const G = {};

/* ================================================================ sequencing */
// Each routine: steps in the only sensible order. Original text.
const ROUTINES = [
  ["Plant a seed", ["Dig a small hole in the soil", "Drop the seed into the hole", "Cover the seed with soil", "Water the soil gently", "Put the pot in a sunny spot", "Wait for a green shoot to appear"]],
  ["Wash your hands", ["Turn on the tap", "Wet your hands", "Rub soap all over your hands", "Rinse the soap away", "Turn off the tap", "Dry your hands on a towel"]],
  ["Make a jam sandwich", ["Take out two slices of bread", "Open the jam jar", "Spread jam on one slice", "Put the second slice on top", "Cut the sandwich in half", "Eat your sandwich"]],
  ["Brush your teeth", ["Pick up your toothbrush", "Squeeze toothpaste onto the brush", "Brush every tooth for two minutes", "Spit out the toothpaste", "Rinse your mouth with water", "Rinse the toothbrush and put it away"]],
  ["Get dressed to play in the snow", ["Put on warm socks", "Pull on your snow trousers", "Put on your boots", "Zip up your coat", "Pull on your hat", "Put on your gloves last"]],
  ["Build a block tower", ["Find a flat place to build", "Put the biggest block at the bottom", "Stack a medium block on top", "Stack a small block on top of that", "Check that the tower is steady", "Count the blocks in your tower"]],
  ["Feed a pet fish", ["Check the fish food label", "Open the fish food tub", "Take a small pinch of food", "Sprinkle the food on the water", "Close the tub", "Watch the fish eat"]],
  ["Paint a picture", ["Put on an apron", "Fill a cup with water", "Dip the brush in paint", "Paint on the paper", "Wash the brush in the water", "Leave the picture to dry"]],
  ["Send a letter", ["Write the letter", "Fold the letter", "Put it in an envelope", "Write the address on the envelope", "Stick a stamp in the corner", "Drop it in a post box"]],
  ["Bake muffins with a grown-up", ["Wash your hands", "Mix the flour, sugar and eggs", "Spoon the mixture into paper cases", "A grown-up puts the tray in the hot oven", "A grown-up takes the tray out when they are golden", "Let the muffins cool before eating"]],
];
const TECH_ROUTINES = [
  ["Save a drawing on a tablet", ["Open the drawing app", "Draw your picture", "Tap the menu button", "Choose Save", "Type a name for the drawing", "Tap OK to finish"]],
  ["Start a video call with family (with a grown-up)", ["Ask a grown-up for permission", "Open the video call app", "Find the contact's name", "Press the call button", "Wait for them to answer", "Say hello and wave"]],
  ["Print a document", ["Open the document", "Check it for mistakes", "Choose Print from the menu", "Pick the printer", "Set the number of copies", "Press the Print button"]],
  ["Charge a laptop", ["Find the laptop charger", "Plug the charger into the wall socket", "Connect the cable to the laptop", "Check that the charging light comes on", "Wait until the battery is full", "Unplug the charger"]],
  ["Search for a library book online", ["Open the library website", "Click in the search box", "Type the title of the book", "Press Enter to search", "Click the right book in the results", "Check whether it is on the shelf"]],
  ["Make a new folder for school work", ["Open the file manager", "Go to your Documents area", "Choose New Folder", "Type a name such as Science", "Press Enter", "Drag your science files into the folder"]],
  ["Update an app", ["Ask a grown-up if you may update", "Open the app store", "Go to the updates list", "Find the app", "Tap Update", "Wait for the update to finish, then open the app"]],
];

G["cs.sequence"] = {
  lesson: (p = {}) => (p.bank === "tech"
    ? "Computers do exactly what they are told, **in the order** they are told. A list of steps in the right order is called an **algorithm**.\n\nWhen you put steps in order, ask: *what has to happen first so the next step is possible?* You cannot press Print before the document is open!\n\nGood algorithms have no missing steps and no steps in the wrong place."
    : "A **sequence** is a set of steps done in order: first, next, then, last.\n\nSome steps must come before others. You have to dig a hole *before* you can drop a seed into it.\n\nTo order steps, find the very first thing you would do. Then ask, \"What comes next?\" until you reach the end."),
  gen(r, level, p = {}) {
    const bank = p.bank === "tech" ? TECH_ROUTINES : ROUTINES;
    const ri = r.int(0, bank.length - 1);
    const [title, all] = bank[ri];
    const n = Math.min(all.length, p.max || 6, (p.base || 3) + Math.floor((level - 1) / 2));
    const keep = r.shuffle(all.map((_, i) => i)).slice(0, n).sort((a, b) => a - b);
    const items = keep.map((i) => all[i]);
    return orderQ(r, {
      q: `**${title}.** Put the steps in the right order. Tap the first step first.`,
      items,
      hints: [`What do you need to do before anything else can happen?`, `The first step is "${items[0]}".`],
      steps: [...items.map((s, i) => `${i + 1}. ${s}`), "Each step makes the next one possible."],
      data: { bank: p.bank || "daily", ri, keep },
    });
  },
};

/* ================================================================== patterns */
const PCOL = ["red", "blue", "green", "yellow", "purple"], PSH = ["circle", "square", "triangle", "star"];
G["cs.pattern"] = {
  lesson: "A **pattern** is something that repeats. The part that repeats is called the **unit** (or core).\n\nRed, blue, red, blue... has the unit *red, blue*. Once you find the unit, you can say what comes next, or fill a gap, because the unit just keeps going.\n\nSpotting patterns is a big idea in computer science: when a computer sees a pattern, it can repeat it with a loop instead of listing every step.",
  gen(r, level) {
    const units = ["AB", "AB", "AAB", "ABC", "ABCD"];
    const shape = L(level, units).length && r.pick(level <= 1 ? ["AB"] : level === 2 ? ["AAB", "ABB"] : level === 3 ? ["ABC", "AABB"] : level === 4 ? ["ABCC", "AABC", "ABAC"] : ["ABCD", "ABBCC", "AABCC"]);
    const k = new Set(shape).size;
    const sameShape = r.chance(0.5);
    let toks;
    if (sameShape) { const sh = r.pick(PSH); toks = r.sample(PCOL, k).map((c) => `${c}-${sh}`); }
    else { const c = r.pick(PCOL); toks = r.sample(PSH, k).map((s) => `${c}-${s}`); }
    const map = {}; [...new Set(shape)].forEach((ch, i) => { map[ch] = toks[i]; });
    const unit = shape.split("").map((ch) => map[ch]);
    const len = unit.length * (level <= 2 ? 2 : 2) + (level >= 3 ? r.int(1, unit.length) : 1);
    const seq = []; for (let i = 0; i < len; i++) seq.push(unit[i % unit.length]);
    const miss = level >= 3 && r.chance(0.5) ? r.int(unit.length, len - 2) : len - 1;
    const ans = seq[miss];
    const items = seq.map((t, i) => (i === miss ? "?" : t));
    const name = (t) => t.replace("-", " ");
    return mc(r, {
      q: miss === len - 1 ? "What comes next in the pattern?" : "What is hiding under the question mark?",
      correct: ans, wrongs: [...new Set(toks.concat(PCOL.map((c) => `${c}-${ans.split("-")[1]}`), PSH.map((s) => `${ans.split("-")[0]}-${s}`)))],
      n: level <= 2 ? 3 : 4, label: name,
      visual: { type: "pattern", items },
      hints: [`Find the part that repeats. Say the pattern out loud.`, `The repeating unit is: ${unit.map(name).join(", ")}.`],
      steps: [`The unit is ${unit.map(name).join(", ")}, and it repeats.`, `Position ${miss + 1} is item ${(miss % unit.length) + 1} of the unit: **${name(ans)}**.`],
      data: { unit, len, miss },
    });
  },
};

/* ================================================================ robot grid */
export const DIRS = { U: [0, 1], D: [0, -1], L: [-1, 0], R: [1, 0] };
export const ARROW = { U: "↑", D: "↓", L: "←", R: "→" };
const DNAME = { U: "up", D: "down", L: "left", R: "right" };
const key = (c, r) => c + "," + r;
export function expand(prog) { const out = []; for (const t of prog) { if (typeof t === "string") out.push(t); else for (let i = 0; i < t.rep; i++) out.push(...expand(t.body)); } return out; }
export function simulate(g, moves) {
  const walls = new Set(g.walls.map(([c, r]) => key(c, r)));
  let [c, r] = g.start; const path = [[c, r]];
  for (let i = 0; i < moves.length; i++) {
    const [dc, dr] = DIRS[moves[i]]; const nc = c + dc, nr = r + dr;
    if (nc < 1 || nr < 1 || nc > g.w || nr > g.h || walls.has(key(nc, nr))) return { ok: false, pos: [c, r], failAt: i, path };
    c = nc; r = nr; path.push([c, r]);
  }
  return { ok: true, pos: [c, r], path };
}
export function bfs(g, from, to) {
  const walls = new Set(g.walls.map(([c, r]) => key(c, r)));
  const dist = new Map([[key(...from), 0]]), prev = new Map(), q = [from];
  while (q.length) {
    const [c, r] = q.shift();
    if (c === to[0] && r === to[1]) break;
    for (const d of ["U", "R", "D", "L"]) {
      const nc = c + DIRS[d][0], nr = r + DIRS[d][1], k = key(nc, nr);
      if (nc < 1 || nr < 1 || nc > g.w || nr > g.h || walls.has(k) || dist.has(k)) continue;
      dist.set(k, dist.get(key(c, r)) + 1); prev.set(k, [key(c, r), d]); q.push([nc, nr]);
    }
  }
  const tk = key(...to);
  if (!dist.has(tk)) return null;
  const moves = []; let k = tk;
  while (prev.has(k)) { const [pk, d] = prev.get(k); moves.unshift(d); k = pk; }
  return { dist: dist.get(tk), moves };
}
const progText = (prog) => prog.map((t) => (typeof t === "string" ? ARROW[t] : `repeat ${t.rep} × (${progText(t.body)})`)).join(" ");
const progLines = (prog, d = 0) => prog.flatMap((t) => (typeof t === "string" ? [" ".repeat(d * 4) + `move ${DNAME[t]} ${ARROW[t]}`] : [" ".repeat(d * 4) + `repeat ${t.rep} times`, ...progLines(t.body, d + 1)]));
function randWalls(r, w, h, n, avoid) {
  const out = [], used = new Set(avoid.map(([c, rr]) => key(c, rr)));
  for (let t = 0; t < 200 && out.length < n; t++) { const c = r.int(1, w), rr = r.int(1, h), k = key(c, rr); if (!used.has(k)) { used.add(k); out.push([c, rr]); } }
  return out;
}
function randomWalk(r, g, n, noRevisit = true) {
  for (let t = 0; t < 60; t++) {
    const moves = []; let [c, rr] = g.start; const seen = new Set([key(c, rr)]);
    const walls = new Set(g.walls.map(([a, b]) => key(a, b)));
    for (let i = 0; i < n; i++) {
      const opts = Object.keys(DIRS).filter((d) => { const nc = c + DIRS[d][0], nr = rr + DIRS[d][1]; return nc >= 1 && nr >= 1 && nc <= g.w && nr <= g.h && !walls.has(key(nc, nr)) && (!noRevisit || !seen.has(key(nc, nr))); });
      if (!opts.length) break;
      // prefer going straight on sometimes for tidier programs
      const d = moves.length && opts.includes(moves[moves.length - 1]) && r.chance(0.45) ? moves[moves.length - 1] : r.pick(opts);
      moves.push(d); c += DIRS[d][0]; rr += DIRS[d][1]; seen.add(key(c, rr));
    }
    if (moves.length === n) return moves;
  }
  return null;
}
const TURN_L = { N: "W", W: "S", S: "E", E: "N" }, TURN_R = { N: "E", E: "S", S: "W", W: "N" }, HEAD = { N: [0, 1], S: [0, -1], E: [1, 0], W: [-1, 0] };
const HNAME = { N: "up", S: "down", E: "right", W: "left" };
export function turtle(g, dir, moves) {
  const walls = new Set(g.walls.map(([c, r]) => key(c, r)));
  let [c, r] = g.start, d = dir;
  for (const m of moves) {
    if (m === "L") d = TURN_L[d]; else if (m === "R") d = TURN_R[d];
    else { const nc = c + HEAD[d][0], nr = r + HEAD[d][1]; if (nc < 1 || nr < 1 || nc > g.w || nr > g.h || walls.has(key(nc, nr))) return { ok: false, pos: [c, r], dir: d }; c = nc; r = nr; }
  }
  return { ok: true, pos: [c, r], dir: d };
}
const TNAME = { F: "forward", L: "turn left", R: "turn right" };

G["cs.grid"] = {
  lesson: (p = {}) => ({
    count: "The robot moves **one square** for each step. To find how many steps it needs, count the squares between the robot and the star, one at a time.\n\nDo not count the square the robot is standing on. Start counting with the very next square and stop when you land on the star.",
    arrow: "An **arrow** tells the robot which way to go: ↑ up, ↓ down, ← left, → right.\n\nLook at where the star is compared with the robot. If the star is to the right, the robot needs the → arrow.",
    pick: "A **program** is a list of instructions. Each arrow moves the robot one square: ↑ up, ↓ down, ← left, → right.\n\nTo test a program, put your finger on the robot and follow the arrows one at a time. If the robot would bump into a wall or fall off the grid, the program does not work.\n\nOnly one program here ends exactly on the star.",
    final: "To find where a program leaves the robot, **trace** it: follow each instruction in order and keep track of the square.\n\nSquares are named (column, row). Columns are counted from the **left**, rows from the **bottom**. So (3, 1) is three columns across on the bottom row.\n\nA **repeat** block runs the instructions inside it several times. *repeat 3 × (→)* is the same as → → →.",
    shortest: "The **shortest path** is the route with the fewest moves. The robot can move up, down, left or right, but not diagonally, and not through walls.\n\nA good method is to spread out from the robot like a ripple: mark every square you can reach in 1 move, then every new square in 2 moves, and so on. The first time the ripple reaches the star tells you the shortest number of moves.\n\nComputer scientists call this **breadth-first search**.",
    debug: "A **bug** is a mistake in a program. **Debugging** means finding and fixing it.\n\nTrace the program step by step from the robot. Notice the first step where the robot starts going the wrong way or would hit a wall. Changing just that one step should make the program reach the star.",
    turtle: "This robot has a **direction** it faces (the red pointer). *forward* moves it one square the way it is facing. *turn left* and *turn right* spin it a quarter turn **without moving**.\n\nTrack two things as you trace: the square and the direction. Turning right from facing up makes it face right; turning left from facing up makes it face left.",
  }[p.mode] || "Robots follow programs one instruction at a time."),
  gen(r, level, p = {}) {
    const mode = p.mode || "final";
    if (mode === "count" || mode === "arrow") {
      const w = L(level, [4, 5, 5, 6, 7]), h = mode === "arrow" ? L(level, [3, 3, 4, 4, 5]) : (p.axis === "both" ? L(level, [3, 4, 4, 5, 6]) : 1);
      const vertical = mode !== "count" || p.axis === "both" ? r.chance(0.5) : false;
      const maxD = mode === "arrow" ? L(level, [1, 2, 2, 3, 3]) : L(level, [2, 3, 4, 5, 6]);
      const lenAxis = vertical ? h : w;
      const dist = Math.max(1, Math.min(maxD, lenAxis - 1) - (level === 1 ? 0 : r.int(0, 1)));
      const along = r.int(1, lenAxis - dist), sign = r.chance(0.5) ? 1 : -1;
      const a0 = sign > 0 ? along : along + dist, a1 = a0 + sign * dist;
      const other = r.int(1, vertical ? w : h);
      const start = vertical ? [other, a0] : [a0, other], goal = vertical ? [other, a1] : [a1, other];
      const dir = vertical ? (sign > 0 ? "U" : "D") : (sign > 0 ? "R" : "L");
      const g = { w, h, walls: [], start, goal };
      const visual = { type: "cs-grid", w, h, walls: [], robot: start, goal };
      if (mode === "count") {
        return {
          q: "The robot moves one square at a time. How many steps does it take to reach the star?",
          a: num(dist), visual,
          hints: ["Do not count the robot's own square.", `Count the squares going ${DNAME[dir]}, one at a time, until you reach the star.`],
          steps: [`Going ${DNAME[dir]}: ${Array.from({ length: dist }, (_, i) => i + 1).join(", ")}.`, `The robot takes **${dist}** step${dist > 1 ? "s" : ""}.`],
          data: { mode, ...g, dist },
        };
      }
      return mc(r, {
        q: "Which arrow should the robot follow to move towards the star?",
        correct: dir, wrongs: ["U", "D", "L", "R"], n: 4, label: (d) => `${ARROW[d]} ${DNAME[d]}`, visual,
        hints: ["Is the star above, below, left or right of the robot?", `The star is ${DNAME[dir]} from the robot.`],
        steps: [`The star is ${DNAME[dir]} from the robot, so it follows the ${ARROW[dir]} arrow.`],
        data: { mode, ...g },
      });
    }
    const w = L(level, [4, 5, 5, 6, 7]), h = L(level, [4, 4, 5, 5, 6]);
    for (let tries = 0; tries < 200; tries++) {
      const start = [r.int(1, w), r.int(1, h)];
      const nWalls = mode === "shortest" || mode === "debug" ? L(level, [3, 4, 6, 7, 9]) : (p.walls === false ? 0 : L(level, [0, 1, 2, 3, 4]));
      if (mode === "turtle") {
        const walls = randWalls(r, w, h, Math.max(0, nWalls - 1), [start]);
        const g = { w, h, walls, start };
        const dir = r.pick(["N", "E", "S", "W"]);
        const n = L(level, [3, 4, 6, 7, 9]);
        const moves = []; for (let i = 0; i < n; i++) moves.push(i === 0 || moves[i - 1] !== "F" ? "F" : r.pick(["F", "F", "L", "R"]));
        if (moves.filter((m) => m !== "F").length === 0) continue;
        const res = turtle(g, dir, moves);
        if (!res.ok) continue;
        return {
          q: `The robot faces **${HNAME[dir]}**. It runs this program:\n\n${code(moves.map((m) => TNAME[m]))}\n\nOn which square does it finish? Answer as (column, row).`,
          a: { kind: "tuple", items: [num(res.pos[0]), num(res.pos[1])] },
          visual: { type: "cs-grid", w, h, walls, robot: start, dir },
          hints: ["Track the square AND the way the robot is facing.", "A turn changes only the direction, not the square."],
          steps: turtleSteps(g, dir, moves), data: { mode, ...g, dir, moves, pos: res.pos },
          keypad: "point",
        };
      }
      const walls = randWalls(r, w, h, nWalls, [start]);
      const g = { w, h, walls, start };
      if (mode === "shortest") {
        const goal = [r.int(1, w), r.int(1, h)];
        if (walls.some(([c, rr]) => c === goal[0] && rr === goal[1])) continue;
        const res = bfs(g, start, goal);
        const minD = L(level, [2, 3, 4, 5, 6]);
        if (!res || res.dist < minD) continue;
        const manhattan = Math.abs(goal[0] - start[0]) + Math.abs(goal[1] - start[1]);
        if (level >= 4 && res.dist === manhattan && tries < 150) continue; // make walls matter at higher levels
        return {
          q: "The robot can move up, down, left or right, one square at a time, but not through grey walls. What is the **smallest** number of moves it needs to reach the star?",
          a: num(res.dist), visual: { type: "cs-grid", w, h, walls, robot: start, goal },
          hints: ["First count how far across and how far up or down the star is.", res.dist === manhattan ? "Can you find a route with no detour around walls?" : "A wall is in the way, so the route has to go around it. Spread out from the robot one move at a time."],
          steps: [`One shortest route is: ${res.moves.map((d) => ARROW[d]).join(" ")}.`, `Counting the arrows gives **${res.dist}** moves.`, ...(res.dist > manhattan ? [`That is ${res.dist - manhattan} more than going straight across, because of the walls.`] : [])],
          data: { mode, ...g, goal, dist: res.dist },
        };
      }
      const n = L(level, [2, 3, 4, 6, 7]) + (mode === "debug" ? 1 : 0);
      let prog, moves;
      if (mode === "final" && p.loops) {
        const body = randomWalk(r, g, L(level, [1, 1, 2, 2, 2]), false);
        if (!body) continue;
        const reps = r.int(2, L(level, [3, 3, 3, 4, 4]));
        prog = [{ rep: reps, body: body.slice() }];
        if (level >= 3) { const extra = r.pick(Object.keys(DIRS)); prog = r.chance(0.5) ? [extra, ...prog] : [...prog, extra]; }
        if (level >= 5) prog.push({ rep: 2, body: [r.pick(Object.keys(DIRS))] });
        moves = expand(prog);
      } else {
        moves = randomWalk(r, g, n);
        if (!moves) continue;
        prog = moves.slice();
      }
      const res = simulate(g, moves);
      if (!res.ok) continue;
      const goal = res.pos;
      if (goal[0] === start[0] && goal[1] === start[1]) continue;
      if (mode === "final") {
        const desc = p.loops ? code(progLines(prog)) : `**${progText(prog)}**`;
        return {
          q: `The robot starts at (${start[0]}, ${start[1]}) and runs this program:\n\n${desc}\n\nOn which square does it stop? Answer as (column, row).`,
          a: { kind: "tuple", items: [num(goal[0]), num(goal[1])] },
          visual: { type: "cs-grid", w, h, walls, robot: start },
          hints: ["Put your finger on the robot and move it one square for each arrow.", p.loops ? `First write the program out in full: ${moves.map((d) => ARROW[d]).join(" ")}.` : "Columns count from the left, rows count from the bottom."],
          steps: walkSteps(start, moves), data: { mode, ...g, prog, moves, pos: goal }, keypad: "point",
        };
      }
      if (mode === "pick") {
        const wrongs = [];
        for (let t = 0; t < 40 && wrongs.length < 6; t++) {
          const m = moves.slice(), kind = r.int(0, 3), i = r.int(0, m.length - 1);
          if (kind === 0) m[i] = r.pick(Object.keys(DIRS).filter((d) => d !== m[i]));
          else if (kind === 1 && m.length > 2) m.splice(i, 1);
          else if (kind === 2) m.splice(i, 0, r.pick(Object.keys(DIRS)));
          else m[i] = { U: "D", D: "U", L: "R", R: "L" }[m[i]];
          const s2 = simulate(g, m);
          if (s2.ok && s2.pos[0] === goal[0] && s2.pos[1] === goal[1]) continue;
          wrongs.push(m);
        }
        if (wrongs.length < 3) continue;
        return mc(r, {
          q: "Which program takes the robot to the star without bumping into a wall or leaving the grid?",
          correct: moves, wrongs, n: level <= 1 ? 3 : 4, label: (m) => m.map((d) => ARROW[d]).join(" "),
          visual: { type: "cs-grid", w, h, walls, robot: start, goal },
          hints: ["Test each program: move your finger one square per arrow.", `The correct program starts with ${ARROW[moves[0]]}.`],
          steps: [`Trace ${moves.map((d) => ARROW[d]).join(" ")}:`, ...walkSteps(start, moves).slice(0, -1), `It ends on the star at (${goal[0]}, ${goal[1]}). The other programs miss the star or crash.`],
          data: { mode, ...g, goal },
        });
      }
      if (mode === "debug") {
        const i = r.int(0, moves.length - 1);
        const others = Object.keys(DIRS).filter((d) => d !== moves[i]);
        const bad = moves.slice(); bad[i] = r.pick(others);
        const ok = (m) => { const s = simulate(g, m); return s.ok && s.pos[0] === goal[0] && s.pos[1] === goal[1]; };
        if (ok(bad)) continue;
        const fixable = [];
        for (let j = 0; j < bad.length; j++) if (Object.keys(DIRS).some((d) => { const m = bad.slice(); m[j] = d; return ok(m); })) fixable.push(j);
        if (fixable.length !== 1 || fixable[0] !== i) continue;
        return {
          q: `This program should take the robot to the star, but **one step is wrong**:\n\n**${bad.map((d, k) => `${k + 1}:${ARROW[d]}`).join("  ")}**\n\nWhich step number is the bug?`,
          a: num(i + 1), visual: { type: "cs-grid", w, h, walls, robot: start, goal },
          hints: ["Trace the program from the robot, one step at a time.", "Find the first step that sends the robot the wrong way or into a wall."],
          steps: [`Step ${i + 1} should be ${ARROW[moves[i]]} (${DNAME[moves[i]]}), not ${ARROW[bad[i]]}.`, `Fixed program: ${moves.map((d) => ARROW[d]).join(" ")} reaches the star at (${goal[0]}, ${goal[1]}).`, `The bug is step **${i + 1}**.`],
          data: { mode, ...g, goal, bad, i },
        };
      }
    }
    throw new Error("cs.grid: no puzzle " + mode);
  },
};
function walkSteps(start, moves) {
  let [c, r] = start; const out = [];
  const chunks = [];
  moves.forEach((d) => { c += DIRS[d][0]; r += DIRS[d][1]; chunks.push(`${ARROW[d]} (${c}, ${r})`); });
  for (let i = 0; i < chunks.length; i += 4) out.push(chunks.slice(i, i + 4).join(", "));
  out.push(`The robot stops at **(${c}, ${r})**.`);
  return out;
}
function turtleSteps(g, dir, moves) {
  let [c, r] = g.start, d = dir; const out = [];
  for (const m of moves) {
    if (m === "L") d = TURN_L[d]; else if (m === "R") d = TURN_R[d]; else { c += HEAD[d][0]; r += HEAD[d][1]; }
    out.push(`${TNAME[m]}: at (${c}, ${r}), facing ${HNAME[d]}`);
  }
  out.push(`The robot finishes at **(${c}, ${r})**.`);
  return out;
}

/* ================================================== repeat loops (young) */
const ACTS = { clap: "👏 clap", stomp: "🦶 stomp", jump: "🐸 jump", spin: "🌀 spin", wave: "👋 wave" };
export function countActs(prog, target) { let n = 0; for (const t of prog) n += typeof t === "string" ? (t === target ? 1 : 0) : t.rep * countActs(t.body, target); return n; }
const loopLines = (prog, d = 0) => prog.flatMap((t) => (typeof t === "string" ? [" ".repeat(d * 4) + ACTS[t]] : [" ".repeat(d * 4) + `repeat ${t.rep} times`, ...loopLines(t.body, d + 1)]));
G["cs.loopCount"] = {
  lesson: "A **loop** repeats instructions. *repeat 3 times* followed by *clap* means clap, clap, clap.\n\nEverything indented under a repeat is inside the loop and happens each time round. Instructions that are not indented happen only once.\n\nA loop **inside** another loop multiplies: repeat 2 times { repeat 3 times { clap } } gives $2 \\times 3 = 6$ claps.",
  gen(r, level) {
    const target = r.pick(Object.keys(ACTS));
    const other = () => r.pick(Object.keys(ACTS).filter((a) => a !== target));
    let prog;
    for (let t = 0; t < 50; t++) {
      const a = r.int(2, L(level, [4, 5, 5, 4, 4])), b = r.int(2, L(level, [3, 4, 5, 3, 4]));
      if (level === 1) prog = [{ rep: a, body: [target] }];
      else if (level === 2) prog = r.chance(0.5) ? [target, { rep: a, body: [target, other()] }] : [{ rep: a, body: [other(), target] }, target];
      else if (level === 3) prog = [{ rep: a, body: [target] }, other(), { rep: b, body: [target, other()] }];
      else if (level === 4) prog = [{ rep: a, body: [other(), { rep: b, body: [target] }] }];
      else prog = [target, { rep: a, body: [target, { rep: b, body: [target, other()] }] }];
      if (countActs(prog, target) > 0) break;
    }
    const ans = countActs(prog, target);
    return {
      q: `How many times will you **${target}**?\n\n${code(loopLines(prog))}`,
      a: num(ans),
      hints: ["Indented lines are inside the repeat and happen every time round.", level >= 4 ? "For a loop inside a loop, multiply the two repeat numbers." : "Count the lines that are not in any loop just once."],
      steps: loopSteps(prog, target).concat([`Total: **${ans}** time${ans === 1 ? "" : "s"}.`]),
      data: { prog, target },
    };
  },
};
function loopSteps(prog, target) {
  const out = [];
  for (const t of prog) {
    if (typeof t === "string") { if (t === target) out.push(`One ${target} on its own: 1.`); continue; }
    const inner = countActs(t.body, target);
    if (inner) out.push(`repeat ${t.rep} times with ${inner} ${target}${inner > 1 ? "s" : ""} inside each time: $${t.rep} \\times ${inner} = ${t.rep * inner}$.`);
  }
  return out.length ? out : ["No lines match."];
}

/* ===================================================== events (young) */
const EVENTS = ["green flag is clicked", "red button is pressed", "space key is pressed", "cat is tapped", "blue button is pressed", "star is tapped"];
const EVSHORT = { "green flag is clicked": "green flag", "red button is pressed": "red button", "space key is pressed": "space key", "cat is tapped": "cat", "blue button is pressed": "blue button", "star is tapped": "star" };
export function applyOp(s, op) { return op[0] === "add" ? s + op[1] : op[0] === "sub" ? s - op[1] : op[0] === "dbl" ? s * 2 : 0; }
const opText = (op) => (op[0] === "add" ? `change score by ${op[1]}` : op[0] === "sub" ? `change score by -${op[1]}` : op[0] === "dbl" ? "set score to score × 2" : "set score to 0");
G["cs.events"] = {
  lesson: "In many programs, code waits for an **event**: a click, a key press, a tap. Each event has its own **handler**, the code that runs when it happens.\n\nTo work out the result, go through the events in the order they happen and run the matching handler each time.\n\nKeep a running total. The order matters when a handler doubles or resets the score!",
  gen(r, level) {
    for (let t = 0; t < 80; t++) {
      const nEv = L(level, [2, 2, 3, 3, 3]);
      const evs = r.sample(EVENTS, nEv);
      const ops = evs.map((_, i) => {
        if (level >= 4 && i === nEv - 1) return level === 5 && r.chance(0.4) ? ["zero"] : ["dbl"];
        if (level >= 2 && i === 1) return ["sub", r.int(1, L(level, [2, 2, 3, 4, 5]))];
        return ["add", r.int(1, L(level, [3, 4, 5, 6, 10]))];
      });
      const start = level <= 2 ? 0 : r.int(0, 5);
      const len = L(level, [3, 4, 5, 6, 7]);
      const seq = []; for (let i = 0; i < len; i++) seq.push(r.int(0, nEv - 1));
      let s = start, ok = true;
      const trace = [];
      for (const i of seq) { s = applyOp(s, ops[i]); trace.push(`${EVSHORT[evs[i]]}: score = ${s}`); if (s < 0 || s > 200) ok = false; }
      if (!ok || new Set(seq).size < Math.min(2, nEv)) continue;
      if (level >= 4 && !seq.some((i) => i === nEv - 1)) continue;
      const handlers = evs.map((e, i) => `when ${e}:\n    ${opText(ops[i])}`);
      return {
        q: `The score starts at ${start}.\n\n${code(handlers.join("\n"))}\n\nThese events happen in order: **${seq.map((i) => EVSHORT[evs[i]]).join(", ")}**. What is the score at the end?`,
        a: num(s),
        hints: ["Take the events one at a time, in order.", `After the first event (${EVSHORT[evs[seq[0]]]}), the score is ${applyOp(start, ops[seq[0]])}.`],
        steps: [`Start: score = ${start}`, ...trace, `Final score: **${s}**.`],
        data: { start, ops, seq, evs },
      };
    }
    throw new Error("events");
  },
};

/* ============================================ simple conditionals (young) */
G["cs.ruleIf"] = {
  lesson: "A **conditional** lets a program choose. It checks a **condition**, something that is either true or false.\n\n*If* the condition is true, the program does one thing. *Otherwise* (else), it does something different.\n\nRead the condition carefully: \"more than 5\" is false for 5 itself, because 5 is not more than 5.",
  gen(r, level, p = {}) {
    const type = p.young ? (level <= 2 ? "weather" : "number") : level <= 1 ? "weather" : level === 2 ? r.pick(["weather", "number"]) : level === 3 ? "number" : level === 4 ? "three" : r.pick(["and", "three"]);
    if (type === "weather") {
      const raining = r.chance(0.5);
      const [yes, no] = r.pick([["take an umbrella", "wear a sun hat"], ["wear wellies", "wear trainers"], ["play inside", "play in the park"]]);
      return mc(r, {
        q: `Rule: **If it is raining, ${yes}. Otherwise, ${no}.**\n\nToday it is ${raining ? "raining 🌧️" : "sunny ☀️"}. What should you do?`,
        correct: raining ? yes : no, wrongs: [yes, no, "do nothing"], n: 3, label: cap,
        hints: ["Is it raining today? Yes or no?", raining ? "It IS raining, so do the first part." : "It is NOT raining, so do the 'otherwise' part."],
        steps: [`The condition "it is raining" is ${raining ? "true" : "false"}.`, `So: **${raining ? yes : no}**.`],
        data: { type, raining, yes, no },
      });
    }
    if (type === "number") {
      const T = r.int(3, 9 + level * 2), n = r.chance(0.3) ? T : r.int(Math.max(0, T - 5), T + 5);
      const big = n > T;
      return mc(r, {
        q: `Rule: **If the number is more than ${T}, the robot says "big". Otherwise it says "small".**\n\nThe number is **${n}**. What does the robot say?`,
        correct: big ? "big" : "small", wrongs: ["big", "small"], n: 2, label: (s) => `"${s}"`,
        hints: [`Is ${n} more than ${T}?`, n === T ? `${n} is equal to ${T}, which is not *more than* ${T}.` : `Compare ${n} and ${T}.`],
        steps: [`${n} ${n > T ? ">" : n === T ? "=" : "<"} ${T}, so "more than ${T}" is ${big ? "true" : "false"}.`, `The robot says **"${big ? "big" : "small"}"**.`],
        data: { type, n, T },
      });
    }
    if (type === "three") {
      const A = r.int(10, 30), B = A + r.int(10, 30), n = r.pick([A - r.int(1, 9), A, r.int(A + 1, B - 1), B, B + r.int(1, 20)]);
      const out = n < A ? "cold" : n < B ? "warm" : "hot";
      return mc(r, {
        q: `A thermostat program:\n\n${code([`if temp < ${A} then`, `    say "cold"`, `else if temp < ${B} then`, `    say "warm"`, `else`, `    say "hot"`, `end if`])}\n\nWhat does it say when temp is **${n}**?`,
        correct: out, wrongs: ["cold", "warm", "hot"], n: 3, label: (s) => `"${s}"`,
        hints: ["Check the conditions from the top. Stop at the first one that is true.", `Is ${n} < ${A}?`],
        steps: [`${n} < ${A} is ${n < A}.`, ...(n < A ? [] : [`${n} < ${B} is ${n < B}.`]), `So it says **"${out}"**.`],
        data: { type, A, B, n },
      });
    }
    const green = r.chance(0.6), clear = r.chance(0.6);
    const go = green && clear;
    return mc(r, {
      q: `Rule: **If the light is green AND the road is clear, cross. Otherwise, wait.**\n\nThe light is ${green ? "green" : "red"} and the road is ${clear ? "clear" : "busy"}. What should you do?`,
      correct: go ? "cross" : "wait", wrongs: ["cross", "wait"], n: 2, label: cap,
      hints: ["AND means both parts must be true.", `Light green: ${green}. Road clear: ${clear}.`],
      steps: [`green AND clear = ${green} AND ${clear} = ${go}.`, `So: **${go ? "cross" : "wait"}**.`],
      data: { type, green, clear },
    });
  },
};

export const GENERATORS = G;
export const BANK_ROUTINES = { daily: ROUTINES, tech: TECH_ROUTINES };
