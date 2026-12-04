// FreeArithmetic simulation: Coding sandbox (CS). Program a robot on a grid with tap-to-add blocks
// (move, turn, repeat, if wall ahead, repeat until goal), then run it step by step with highlighting.
// Pure at import time (no DOM) so node tests can import `model`. See engine/contract.js section 8.

/* ---------- shared sim helpers (inlined so each sim stays a single file) ---------- */
const SVGNS = "http://www.w3.org/2000/svg";
function h(tag, attrs, ...kids) {
  const svg = tag.startsWith("svg:");
  const e = svg ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else if (k === "text") e.textContent = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
}
function injectCss(id, css) { if (!document.querySelector(`style[data-sim="${id}"]`)) document.head.append(h("style", { "data-sim": id }, css)); }
function mc(r, q, correct, wrongs, hints, steps, data, extra = {}) {
  const seen = new Set([String(correct)]);
  const opts = [String(correct)];
  for (const w of wrongs) { const s = String(w); if (!seen.has(s) && opts.length < 4) { seen.add(s); opts.push(s); } }
  r.shuffle(opts);
  return { q, a: { kind: "choice", index: opts.indexOf(String(correct)) }, choices: opts, hints, steps, data, keypad: "choice", ...extra };
}

/* ---------- model (pure) ---------- */
// Directions: 0 = north (up), 1 = east, 2 = south, 3 = west.
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
const DIR_NAME = ["north", "east", "south", "west"];
const B = (t, n) => (n ? { t, n } : { t });
const OPENERS = new Set(["repeat", "ifwall", "until"]);
// Levels: '#' wall, 'S' start, 'G' goal, '.' floor. Off the grid counts as a wall.
const LEVELS = [
  { name: "First steps", map: ["S...G"], dir: 1, text: "Walk to the star.", solution: [B("repeat", 4), B("move"), B("end")] },
  { name: "Round the corner", map: ["S..#", "##.#", "##.G"], dir: 1, text: "Turn at the corners.", solution: [B("move"), B("move"), B("right"), B("move"), B("move"), B("left"), B("move")] },
  { name: "Staircase", map: ["S#####", "..####", "#..###", "##..##", "###..G"], dir: 2, text: "Find the pattern and repeat it.",
    solution: [B("repeat", 4), B("move"), B("left"), B("move"), B("right"), B("end"), B("left"), B("move")] },
  { name: "Feel the walls", map: ["S...#", "###.#", "G...#"], dir: 1, text: "Turn right whenever a wall is ahead.",
    solution: [B("until"), B("ifwall"), B("right"), B("end"), B("move"), B("end")] },
  { name: "Zigzag", map: ["S..#", "##.#", "...#", ".###", "...G"], dir: 1, text: "Right, right, left, left...",
    solution: [B("move"), B("move"), B("right"), B("move"), B("move"), B("right"), B("move"), B("move"), B("left"), B("move"), B("move"), B("left"), B("move"), B("move"), B("move")] },
  { name: "Open field", map: ["S.....", "......", "...#..", ".....G"], dir: 1, text: "Use repeats to keep the program short.",
    solution: [B("repeat", 5), B("move"), B("end"), B("right"), B("repeat", 3), B("move"), B("end")] },
];
for (const L of LEVELS) L.best = L.solution.length;

function parseLevel(L) {
  const h = L.map.length, w = L.map[0].length, walls = new Set();
  let start = null, goal = null;
  L.map.forEach((row, y) => [...row].forEach((c, x) => { if (c === "#") walls.add(x + "," + y); if (c === "S") start = { x, y }; if (c === "G") goal = { x, y }; }));
  return { w, h, walls, start: { ...start, dir: L.dir }, goal };
}
const blocked = (P, x, y) => x < 0 || y < 0 || x >= P.w || y >= P.h || P.walls.has(x + "," + y);

export const model = {
  LEVELS, DIR_NAME, parseLevel,
  turnLeft: (d) => (d + 3) % 4,
  turnRight: (d) => (d + 1) % 4,
  // Turn the flat block list into a tree. Every repeat / if / until needs a matching end.
  compile(program) {
    const root = [], stack = [root];
    for (let i = 0; i < program.length; i++) {
      const b = program[i];
      if (b.t === "end") { if (stack.length < 2) return { error: `Block ${i + 1}: "end" without a repeat or if.` }; stack.pop(); continue; }
      const node = { t: b.t, n: b.n || 0, idx: i, body: [] };
      stack[stack.length - 1].push(node);
      if (OPENERS.has(b.t)) stack.push(node.body);
    }
    if (stack.length > 1) return { error: "A repeat or if block is missing its end." };
    return { tree: root };
  },
  // Run a program on a level. Returns { result: "goal"|"crash"|"stopped"|"timeout"|"error", trace, final, moves }.
  // trace entries: { pc (block index), x, y, dir, ev: "move"|"turn"|"crash"|"loop"|"test", wall? }
  run(level, program, maxSteps = 400) {
    const L = typeof level === "number" ? LEVELS[level] : level;
    const P = parseLevel(L), c = model.compile(program);
    if (c.error) return { result: "error", error: c.error, trace: [], final: { ...P.start }, moves: 0 };
    let st = { ...P.start }, result = null, moves = 0;
    const trace = [];
    const atGoal = () => st.x === P.goal.x && st.y === P.goal.y;
    const push = (pc, ev, extra = {}) => trace.push({ pc, x: st.x, y: st.y, dir: st.dir, ev, ...extra });
    const exec = (nodes) => {
      for (const nd of nodes) {
        if (result) return;
        if (trace.length >= maxSteps) { result = "timeout"; return; }
        if (nd.t === "move") {
          const nx = st.x + DX[st.dir], ny = st.y + DY[st.dir];
          if (blocked(P, nx, ny)) { push(nd.idx, "crash"); result = "crash"; return; }
          st = { ...st, x: nx, y: ny }; moves++; push(nd.idx, "move");
          if (atGoal()) { result = "goal"; return; }
        } else if (nd.t === "left" || nd.t === "right") {
          st = { ...st, dir: nd.t === "left" ? (st.dir + 3) % 4 : (st.dir + 1) % 4 }; push(nd.idx, "turn");
        } else if (nd.t === "repeat") {
          for (let k = 0; k < nd.n && !result; k++) { push(nd.idx, "loop", { k: k + 1 }); exec(nd.body); }
        } else if (nd.t === "ifwall") {
          const wall = blocked(P, st.x + DX[st.dir], st.y + DY[st.dir]);
          push(nd.idx, "test", { wall });
          if (wall) exec(nd.body);
        } else if (nd.t === "until") {
          while (!result && !atGoal()) { if (trace.length >= maxSteps) { result = "timeout"; return; } push(nd.idx, "loop"); exec(nd.body); }
        }
      }
    };
    exec(c.tree);
    if (!result) result = atGoal() ? "goal" : "stopped";
    return { result, trace, final: st, moves };
  },
  // Shortest list of single actions (move/left/right) reaching the goal, or null. BFS over (x, y, dir).
  bfs(level) {
    const L = typeof level === "number" ? LEVELS[level] : level, P = parseLevel(L);
    const key = (s) => `${s.x},${s.y},${s.dir}`;
    const q = [{ ...P.start, path: [] }], seen = new Set([key(P.start)]);
    while (q.length) {
      const s = q.shift();
      if (s.x === P.goal.x && s.y === P.goal.y) return s.path;
      const nexts = [["left", { x: s.x, y: s.y, dir: (s.dir + 3) % 4 }], ["right", { x: s.x, y: s.y, dir: (s.dir + 1) % 4 }]];
      const nx = s.x + DX[s.dir], ny = s.y + DY[s.dir];
      if (!blocked(P, nx, ny)) nexts.push(["move", { x: nx, y: ny, dir: s.dir }]);
      for (const [a, n] of nexts) if (!seen.has(key(n))) { seen.add(key(n)); q.push({ ...n, path: [...s.path, a] }); }
    }
    return null;
  },
  stars(level, blocks) { const best = LEVELS[level].best; return blocks <= best ? 3 : blocks <= best + 3 ? 2 : 1; },
  label(b) { return b.t === "move" ? "Move forward" : b.t === "left" ? "Turn left" : b.t === "right" ? "Turn right" : b.t === "repeat" ? `Repeat ${b.n} times` : b.t === "ifwall" ? "If wall ahead" : b.t === "until" ? "Repeat until at goal" : "End"; },
  // Plain-text description for quizzes, e.g. "repeat 3 times [move, turn right]"
  text(program) {
    const c = model.compile(program);
    const f = (nodes) => nodes.map((n) => n.t === "move" ? "move" : n.t === "left" ? "turn left" : n.t === "right" ? "turn right"
      : n.t === "repeat" ? `repeat ${n.n} times [${f(n.body)}]` : n.t === "ifwall" ? `if wall ahead [${f(n.body)}]` : `repeat until goal [${f(n.body)}]`).join(", ");
    return c.error ? "(broken program)" : f(c.tree);
  },
  // Run a program on an open grid (no walls) to find the final position and direction.
  runOpen(program, start = { x: 0, y: 0, dir: 1 }) {
    const R = 40, L = { map: Array.from({ length: 2 * R + 1 }, (_, y) => Array.from({ length: 2 * R + 1 }, (_, x) => (x === R && y === R ? "S" : x === 0 && y === 0 ? "G" : ".")).join("")), dir: start.dir };
    const res = model.run(L, program, 2000);
    return { x: res.final.x - R + start.x, y: res.final.y - R + start.y, dir: res.final.dir, moves: res.moves };
  },
  initialState() { return model.describe({ level: 0, program: [], result: null, solved: {} }); },
  describe(s) {
    const prog = s.program.map((b) => ({ ...b }));
    return { level: s.level, program: prog, blocks: prog.length, result: s.result,
      stars: s.result === "goal" ? model.stars(s.level, prog.length) : 0, solved: JSON.parse(JSON.stringify(s.solved)) };
  },
};

/* ---------- view ---------- */
const ID = "coding-sandbox";
const BLOCK_COL = { move: "#3b82f6", left: "#8b5cf6", right: "#8b5cf6", repeat: "#f59e0b", ifwall: "#ec4899", until: "#10b981", end: "#64748b" };
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text);grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));align-items:start}
.sim-${ID}-col{display:grid;gap:10px;min-width:0}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-svg{width:100%;height:auto;max-height:52vh;background:var(--panel);border:1px solid var(--line);border-radius:12px}
.sim-${ID}-pal button{border-left:6px solid var(--c)}
.sim-${ID}-prog{list-style:none;margin:0;padding:6px;background:var(--panel-2);border-radius:12px;display:grid;gap:4px;min-height:60px;counter-reset:b}
.sim-${ID}-prog:empty::before{content:"Tap blocks above to build a program.";color:var(--muted);padding:8px}
.sim-${ID}-blk{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.sim-${ID}-blk>button.lab{flex:1;min-width:120px;text-align:left;min-height:40px;border-radius:8px;border:2px solid transparent;border-left:8px solid var(--c);background:var(--panel);color:var(--text);font:600 1em system-ui,sans-serif;padding:4px 8px;cursor:pointer}
.sim-${ID}-blk>button.lab[aria-pressed="true"]{border-color:var(--accent)}
.sim-${ID}-blk.now>button.lab{background:color-mix(in srgb,var(--c) 30%,var(--panel))}
.sim-${ID}-blk .btn{background:var(--panel);border:1px solid var(--line);min-width:38px}
.sim-${ID}-read{background:var(--panel-2);border-radius:12px;padding:10px;line-height:1.5}
.sim-${ID}-read .good{color:#16a34a;font-weight:700}.sim-${ID}-read .bad{color:#dc2626;font-weight:700}
.sim-${ID}-stars{font-size:1.4em;letter-spacing:2px;color:#f59e0b}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let s = { level: 0, program: [], result: null, solved: {} }, sel = -1;
  let run = null, ti = -1, timer = null; // current trace playback
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };
  const stop = () => { if (timer) clearInterval(timer); timer = null; };
  const editProgram = (fn) => { stop(); run = null; ti = -1; fn(); s.result = null; changed(); };

  const svg = h("svg:svg", { class: `sim-${ID}-svg`, role: "img", "aria-label": "Robot grid" });
  const lvlName = h("strong", {});
  const read = h("div", { class: `sim-${ID}-read`, "aria-live": "polite" });
  const prog = h("ol", { class: `sim-${ID}-prog`, "aria-label": "Program" });
  const btn = (label, fn, extra = {}) => h("button", { class: "btn sm", type: "button", onclick: fn, ...extra }, label);
  const setLevel = (i) => { stop(); s.level = (i + LEVELS.length) % LEVELS.length; s.program = []; s.result = null; sel = -1; run = null; ti = -1; changed(); };

  const insert = (t) => editProgram(() => {
    const at = sel >= 0 ? sel + 1 : s.program.length;
    const b = t === "repeat" ? B("repeat", 3) : B(t);
    s.program.splice(at, 0, b, ...(OPENERS.has(t) ? [B("end")] : []));
    sel = at;
  });
  const pal = h("div", { class: `sim-${ID}-row sim-${ID}-pal`, role: "group", "aria-label": "Add block" },
    ...[["move", "+ Move"], ["left", "+ Turn left"], ["right", "+ Turn right"], ["repeat", "+ Repeat"], ["ifwall", "+ If wall ahead"], ["until", "+ Until goal"]]
      .map(([t, l]) => btn(l, () => insert(t), { style: `--c:${BLOCK_COL[t]}` })));

  const finish = () => {
    stop();
    s.result = run.result;
    if (run.result === "goal") {
      const used = new Set(s.program.map((b) => b.t)), stars = model.stars(s.level, s.program.length);
      const prev = s.solved[s.level];
      if (!prev || stars > prev.stars || s.program.length < prev.blocks)
        s.solved[s.level] = { stars: Math.max(stars, prev ? prev.stars : 0), blocks: Math.min(s.program.length, prev ? prev.blocks : 99),
          usedRepeat: !!(used.has("repeat") || (prev && prev.usedRepeat)), usedIf: !!(used.has("ifwall") || (prev && prev.usedIf)), usedUntil: !!(used.has("until") || (prev && prev.usedUntil)) };
    }
    changed();
  };
  const ensureRun = () => { if (!run) { run = model.run(s.level, s.program); ti = -1; } };
  const step = () => {
    ensureRun();
    if (run.result === "error") { finish(); return; }
    if (ti < run.trace.length - 1) { ti++; draw(); }
    if (ti >= run.trace.length - 1) finish();
  };
  const play = () => {
    stop();
    if (run && ti >= run.trace.length - 1) { run = null; ti = -1; }
    ensureRun();
    if (ctx.reducedMotion) { ti = run.trace.length - 1; finish(); return; }
    timer = setInterval(() => { if (typeof document !== "undefined" && document.hidden) return; step(); }, ctx.lowEnd ? 450 : 350);
  };
  const resetRobot = () => { stop(); run = null; ti = -1; s.result = null; changed(); };

  const left = h("div", { class: `sim-${ID}-col` },
    h("div", { class: `sim-${ID}-row` }, btn("◀", () => setLevel(s.level - 1), { "aria-label": "Previous level" }), lvlName, btn("▶", () => setLevel(s.level + 1), { "aria-label": "Next level" })),
    svg,
    h("div", { class: `sim-${ID}-row` }, btn("▶ Run", play, { class: "btn sm primary" }), btn("Step", () => { stop(); if (run && ti >= run.trace.length - 1) { run = null; ti = -1; } step(); }), btn("⏸ Pause", stop), btn("Reset robot", resetRobot)),
    read);
  const right = h("div", { class: `sim-${ID}-col` }, pal, prog,
    h("div", { class: `sim-${ID}-row` }, btn("Clear program", () => editProgram(() => { s.program = []; sel = -1; })), btn("Reset level", () => setLevel(s.level))));
  root.append(h("div", { class: `sim-${ID}-wrap` }, left, right));

  const moveBlock = (i, by) => editProgram(() => { const j = i + by; if (j < 0 || j >= s.program.length) return; [s.program[i], s.program[j]] = [s.program[j], s.program[i]]; sel = j; });
  function drawProgram(pc) {
    let depth = 0;
    prog.replaceChildren(...s.program.map((b, i) => {
      if (b.t === "end") depth = Math.max(0, depth - 1);
      const li = h("li", { class: `sim-${ID}-blk${i === pc ? " now" : ""}`, style: `--c:${BLOCK_COL[b.t]};padding-left:${depth * 18}px` },
        h("button", { type: "button", class: "lab", "aria-pressed": String(i === sel), onclick: () => { sel = sel === i ? -1 : i; draw(); }, "aria-label": `Block ${i + 1}: ${model.label(b)}${i === sel ? ", selected" : ""}` }, model.label(b)));
      if (i === sel) {
        if (b.t === "repeat") li.append(btn("−", () => editProgram(() => { b.n = Math.max(2, b.n - 1); }), { "aria-label": "Fewer repeats" }), btn("+", () => editProgram(() => { b.n = Math.min(9, b.n + 1); }), { "aria-label": "More repeats" }));
        li.append(btn("↑", () => moveBlock(i, -1), { "aria-label": "Move block up" }), btn("↓", () => moveBlock(i, 1), { "aria-label": "Move block down" }),
          btn("✕", () => editProgram(() => { s.program.splice(i, 1); sel = Math.min(i, s.program.length - 1); }), { "aria-label": "Delete block" }));
      }
      if (OPENERS.has(b.t)) depth++;
      return li;
    }));
  }
  function draw() {
    const L = LEVELS[s.level], P = parseLevel(L), C = 60;
    lvlName.textContent = `Level ${s.level + 1}: ${L.name}`;
    svg.setAttribute("viewBox", `0 0 ${P.w * C} ${P.h * C}`);
    svg.replaceChildren();
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) {
      const wall = P.walls.has(x + "," + y);
      svg.append(h("svg:rect", { x: x * C + 1, y: y * C + 1, width: C - 2, height: C - 2, rx: 6, fill: wall ? "#64748b" : "var(--panel-2)" }));
    }
    const cur = run && ti >= 0 ? run.trace[ti] : { ...P.start, pc: -1, ev: "" };
    if (run && ti >= 0) for (let k = 0; k <= ti; k++) { const t = run.trace[k]; if (t.ev === "move") svg.append(h("svg:circle", { cx: t.x * C + C / 2, cy: t.y * C + C / 2, r: 6, fill: "#3b82f6", opacity: 0.5 })); }
    svg.append(h("svg:text", { x: P.goal.x * C + C / 2, y: P.goal.y * C + C / 2 + 13, "text-anchor": "middle", "font-size": 38, fill: "#f59e0b" }, "★"));
    const cx = cur.x * C + C / 2, cy = cur.y * C + C / 2;
    const body = h("svg:g", { transform: `translate(${cx} ${cy}) rotate(${cur.dir * 90})` },
      h("svg:circle", { r: 22, fill: cur.ev === "crash" ? "#ef4444" : "#10b981", stroke: "var(--text)", "stroke-width": 2 }),
      h("svg:path", { d: "M 0 -18 L 10 -2 L -10 -2 Z", fill: "#fff" }),
      h("svg:circle", { cx: -8, cy: 6, r: 3, fill: "#fff" }), h("svg:circle", { cx: 8, cy: 6, r: 3, fill: "#fff" }));
    svg.append(body);
    drawProgram(run && ti >= 0 ? cur.pc : -1);
    const st = model.describe(s);
    const best = s.solved[s.level];
    const msg = s.result === "goal" ? h("span", { class: "good" }, `Goal reached with ${st.blocks} blocks!`)
      : s.result === "crash" ? h("span", { class: "bad" }, "Bump! The robot hit a wall. Fix the highlighted block.")
      : s.result === "stopped" ? h("span", { class: "bad" }, "The program ended before the robot reached the star.")
      : s.result === "timeout" ? h("span", { class: "bad" }, "The program ran too long. Does the loop ever reach the goal?")
      : s.result === "error" ? h("span", { class: "bad" }, run && run.error ? run.error : "The program has a problem.")
      : run && ti >= 0 ? `Running... step ${ti + 1} of ${run.trace.length}` : L.text;
    read.replaceChildren(h("div", {}, msg),
      s.result === "goal" ? h("div", { class: `sim-${ID}-stars`, "aria-label": `${st.stars} stars` }, "★".repeat(st.stars) + "☆".repeat(3 - st.stars)) : "",
      h("div", { class: "small muted" }, `Blocks: ${st.blocks}. Three stars at ${L.best} blocks or fewer.${best ? ` Best so far: ${best.stars}★.` : ""} Facing ${DIR_NAME[cur.dir]}.`));
  }
  draw();
  return {
    destroy() { stop(); root.replaceChildren(); },
    state: () => model.describe(s),
  };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  // 1 final direction after turns
  {
    const prog = Array.from({ length: r.int(2, 4) }, () => B(r.pick(["left", "right"])));
    if (r.chance(0.5)) prog.splice(1, 0, B("move"));
    const start = r.int(0, 3), end = model.runOpen(prog, { x: 0, y: 0, dir: start }).dir;
    out.push(mc(r, `A robot faces **${DIR_NAME[start]}**. It runs: *${model.text(prog)}*. Which way does it face now?`, DIR_NAME[end], DIR_NAME.filter((d) => d !== DIR_NAME[end]),
      ["Moving forward never changes the direction.", "A right turn goes north → east → south → west; a left turn goes the other way."],
      [`Follow each turn from ${DIR_NAME[start]}: it ends facing ${DIR_NAME[end]}.`], { program: prog, start }));
  }
  // 2 count moves in nested repeats
  {
    const a = r.int(2, 4), b = r.int(2, 4), inner = r.int(1, 2);
    const prog = [B("repeat", a), B("repeat", b), ...Array.from({ length: inner }, () => B("move")), B("end"), B("right"), B("end")];
    const moves = model.runOpen(prog).moves;
    out.push({ q: `How many times does the robot move forward? *${model.text(prog)}*`, a: { kind: "num", value: moves },
      hints: ["Work from the inside out.", `The inner loop moves ${inner} × ${b} times; the outer loop runs it ${a} times.`],
      steps: [`Inner loop: $${inner} \\times ${b} = ${inner * b}$ moves.`, `Outer loop: $${inner * b} \\times ${a} = ${moves}$ moves.`], data: { a, b, inner, program: prog } });
  }
  // 3 fix the repeat count
  {
    const d = r.int(3, 8);
    const L = { map: ["S" + ".".repeat(d - 1) + "G"], dir: 1 };
    out.push({ q: `The star is **${d}** squares in front of the robot. What number should go in *repeat ___ times [move]* so it lands exactly on the star?`, a: { kind: "num", value: d },
      hints: ["Each repeat moves the robot one square.", "Count the squares between the robot and the star, including the star's square."],
      steps: [`It needs ${d} moves, so repeat ${d} times.`], data: { d, check: model.run(L, [B("repeat", d), B("move"), B("end")]).result } });
  }
  // 4 crash: how many moves before the wall
  {
    const k = r.int(2, 5), n = k + r.int(1, 3);
    const L = { map: ["S" + ".".repeat(k) + "#G"], dir: 1 };
    const res = model.run(L, [B("repeat", n), B("move"), B("end")]);
    out.push({ q: `A corridor has **${k}** empty squares in front of the robot, then a wall. The program is *repeat ${n} times [move]*. How many squares does the robot move before it bumps the wall?`,
      a: { kind: "num", value: res.moves }, hints: ["The robot stops when the next square is a wall.", `It can only use ${k} of its ${n} moves.`],
      steps: [`It moves ${k} squares, then move number ${k + 1} hits the wall, so the answer is ${res.moves}.`], data: { k, n } });
  }
  return out;
}

export default {
  id: ID, title: "Coding sandbox", area: "cs", category: "coding",
  grades: ["k", "1", "2", "3", "4", "5", "6"], icon: "🤖",
  desc: "Program a robot with move, turn, repeat and if-wall blocks; run step by step and earn stars for short solutions.",
  lesson: `# Programs are instructions
A **program** is a list of instructions that a computer follows exactly, one at a time, in order. Tap blocks to add them to your program, then press **Run** (or **Step** to go one instruction at a time and watch the highlighted block).

# Loops
**Repeat** runs the blocks inside it again and again, so *repeat 4 times [move]* does the same as four move blocks. **Repeat until at goal** keeps going until the robot reaches the star. Shorter programs earn more stars.

# Decisions and debugging
**If wall ahead** only runs its blocks when a wall (or the edge) is in front of the robot. Programs that react to their surroundings can solve many mazes with the same few blocks. When the robot bumps a wall, the highlighted block shows where the bug is: fix it and run again. That is **debugging**.`,
  mount,
  challenges: [
    { text: "Solve **level 1** (walk to the star).", check: (s) => !!s.solved["0"] || !!s.solved[0], hint: "Add four *Move* blocks, or one *Repeat 4 times* with a *Move* inside." },
    { text: "Solve any level using a **Repeat** block.", check: (s) => Object.values(s.solved).some((v) => v.usedRepeat), hint: "Add *Repeat*, then with it selected add *Move* so the move goes inside." },
    { text: "Solve **level 3 (Staircase)** and earn **3 stars**.", check: (s) => !!s.solved[2] && s.solved[2].stars === 3, hint: "The stairs repeat: move, turn left, move, turn right. Put that inside a repeat." },
    { text: "Solve **level 4** using **If wall ahead**.", check: (s) => !!s.solved[3] && !!s.solved[3].usedIf, hint: "Repeat until at goal: if wall ahead, turn right; then move." },
    { text: "Solve **three different levels**.", check: (s) => Object.keys(s.solved).length >= 3, hint: "Use ◀ ▶ to change level." },
  ],
  quiz,
};
