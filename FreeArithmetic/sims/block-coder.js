// FreeArithmetic simulation: Block coding puzzles (cs / coding). Tap-to-add blocks drive a robot through maze levels.
// Pure at import time (no DOM) so node tests can import `model`. See engine/contract.js section 8.
/* ---- sim kit: shared helpers, copied into every sim so each module stands alone.
   Nothing here touches the DOM until mount() calls makeKit(). ---- */
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const round = (x, d = 2) => { const p = 10 ** d; return Math.round(x * p) / p; };
// Short human number: up to d decimals, trailing zeros trimmed, never "-0".
const fmt = (x, d = 2) => { if (!Number.isFinite(x)) return "—"; let s = round(x, d).toFixed(d); if (s.includes(".")) s = s.replace(/\.?0+$/, ""); return s === "-0" ? "0" : s; };

// ---- quiz helpers (pure) ----
function numP({ q, value, tol, unit, hints, steps, data, prompt }) {
  const a = { kind: "num", value };
  if (tol != null) a.tol = tol;
  if (unit) a.unit = unit;
  const p = { q, a, hints, steps, data };
  if (unit) p.unit = unit;
  if (prompt) p.prompt = prompt;
  return p;
}
// Multiple choice: `correct` is the right markup, `wrong` the distractors (deduped, never equal to correct).
function choiceP(r, { q, correct, wrong, hints, steps, data }) {
  const seen = new Set([correct]);
  const ds = [];
  for (const w of wrong) if (!seen.has(w)) { seen.add(w); ds.push(w); }
  const choices = r.shuffle([correct, ...ds.slice(0, 5)]);
  return { q, a: { kind: "choice", index: choices.indexOf(correct) }, choices, hints, steps, data };
}

// ---- DOM kit (only inside mount) ----
function kitCss(id) {
  const p = `.sim-${id}-`;
  return `
${p}wrap{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start;color:var(--text);max-width:100%}
${p}stage{flex:3 1 340px;min-width:0;display:flex;flex-direction:column;gap:8px}
${p}view{position:relative;width:100%;background:var(--panel-2);border:1px solid var(--line);border-radius:12px;overflow:hidden;touch-action:none;user-select:none}
${p}view canvas{display:block;width:100%;height:100%}
${p}panel{flex:1 1 250px;min-width:0;display:flex;flex-direction:column;gap:10px;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px;box-sizing:border-box}
${p}ctl{display:grid;grid-template-columns:1fr auto;gap:2px 8px;font-size:.92em;align-items:center}
${p}ctl input[type=range]{grid-column:1/-1;width:100%;margin:0;accent-color:var(--accent);min-height:30px}
${p}ctl output{font-variant-numeric:tabular-nums;color:var(--muted);white-space:nowrap}
${p}btns{display:flex;flex-wrap:wrap;gap:6px}
${p}btn{appearance:none;border:1px solid var(--line);background:var(--panel-2);color:var(--text);border-radius:999px;padding:8px 14px;font:inherit;font-size:.92em;cursor:pointer;min-height:40px;line-height:1.1}
${p}btn:hover{border-color:var(--accent)}
${p}btn[aria-pressed=true]{background:var(--accent);color:var(--accent-text,#fff);border-color:var(--accent)}
${p}btn:disabled{opacity:.5;cursor:default}
${p}wrap :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
${p}tog{display:flex;align-items:center;gap:8px;cursor:pointer;min-height:32px;font-size:.92em}
${p}tog input{width:20px;height:20px;margin:0;accent-color:var(--accent)}
${p}sel{display:grid;gap:3px;font-size:.92em}
${p}sel select{font:inherit;color:var(--text);background:var(--panel-2);border:1px solid var(--line);border-radius:8px;padding:7px 8px;min-height:38px;max-width:100%}
${p}out{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:6px}
${p}out div{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:6px 8px;min-width:0}
${p}out b{display:block;font-size:1.05em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
${p}out span{display:block;font-size:.78em;color:var(--muted)}
${p}h{font-weight:700;font-size:.9em;margin:2px 0 0;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
${p}msg{min-height:1.3em;color:var(--accent);font-weight:600;font-size:.92em}
${p}note{font-size:.85em;color:var(--muted);margin:0}
:root[data-form="tv"] ${p}btn{min-height:52px;padding:10px 20px}
:root[data-form="tv"] ${p}sel select{min-height:48px}
`;
}

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}

function makeKit(id, root, ctx, extraCss = "") {
  ctx = ctx || {};
  const P = `sim-${id}-`;
  if (!document.querySelector(`style[data-sim="${id}"]`)) {
    const s = document.createElement("style");
    s.dataset.sim = id;
    s.textContent = kitCss(id) + extraCss;
    document.head.appendChild(s);
  }
  const cleanups = [];
  let uid = 0;
  const nextId = () => `${P}${++uid}-${Math.random().toString(36).slice(2, 7)}`;
  let colorCache = null, colorAt = 0;
  const K = {
    P, h,
    reduced: !!ctx.reducedMotion,
    lowEnd: !!ctx.lowEnd,
    changed() { try { ctx.onChange && ctx.onChange(); } catch (e) { /* host errors are not ours */ } },
    say(t) { try { ctx.say && ctx.say(t); } catch (e) { /* optional */ } },
    on(t, ev, fn, opt) { t.addEventListener(ev, fn, opt); cleanups.push(() => t.removeEventListener(ev, fn, opt)); },
    cleanup(fn) { cleanups.push(fn); },
    colors() {
      const now = (typeof performance !== "undefined" ? performance.now() : Date.now());
      if (colorCache && now - colorAt < 800) return colorCache;
      const cs = getComputedStyle(root);
      const v = (n, d) => (cs.getPropertyValue(n) || "").trim() || d;
      colorCache = { text: v("--text", "#222"), muted: v("--muted", "#777"), panel: v("--panel", "#fff"), panel2: v("--panel-2", "#eee"),
        line: v("--line", "#ccc"), accent: v("--accent", "#2f6fed"), bg: v("--bg", v("--panel", "#fff")) };
      colorAt = now;
      return colorCache;
    },
    // Labelled range. fmt(v) -> readout text. onInput(v) fires on learner input.
    slider({ label, min, max, step = 1, value, fmt: f = (x) => String(x), onInput }) {
      const iid = nextId();
      const out = h("output", { for: iid });
      const input = h("input", { type: "range", id: iid, min, max, step, value });
      const wrap = h("div", { class: P + "ctl" }, h("label", { for: iid, text: label }), out, input);
      const show = () => { out.textContent = f(Number(input.value)); input.setAttribute("aria-valuetext", out.textContent); };
      show();
      input.addEventListener("input", () => { show(); onInput && onInput(Number(input.value)); K.changed(); });
      return { el: wrap, input, get: () => Number(input.value), set(v) { input.value = v; show(); } };
    },
    toggle({ label, checked = false, onChange }) {
      const input = h("input", { type: "checkbox" });
      input.checked = checked;
      input.addEventListener("change", () => { onChange && onChange(input.checked); K.changed(); });
      return { el: h("label", { class: P + "tog" }, input, h("span", { text: label })), input, get: () => input.checked, set(v) { input.checked = !!v; } };
    },
    select({ label, options, value, onChange }) {
      const iid = nextId();
      const sel = h("select", { id: iid }, options.map(([v, t]) => h("option", { value: v, text: t })));
      sel.value = value;
      sel.addEventListener("change", () => { onChange && onChange(sel.value); K.changed(); });
      return { el: h("div", { class: P + "sel" }, h("label", { for: iid, text: label }), sel), input: sel, get: () => sel.value, set(v) { sel.value = v; } };
    },
    button(label, onClick, attrs = {}) {
      return h("button", Object.assign({ type: "button", class: P + "btn", text: label, onclick: onClick }, attrs));
    },
    heading(t) { return h("div", { class: P + "h", text: t }); },
    // Readout tiles: list of [key, label]. set(key, text).
    readouts(list) {
      const map = {};
      const el = h("div", { class: P + "out", "aria-live": "polite" }, list.map(([key, lab]) => { const b = h("b", { text: "—" }); map[key] = b; return h("div", null, b, h("span", { text: lab })); }));
      return { el, set(key, t) { if (map[key] && map[key].textContent !== t) map[key].textContent = t; } };
    },
    // Responsive DPR-aware canvas. aspect = height/width. draw(g, w, h) is called after each resize.
    canvas({ aspect = 0.6, minH = 220, maxH = 620, label = "simulation view", draw }) {
      const cv = h("canvas", { role: "img", "aria-label": label });
      const view = h("div", { class: P + "view" }, cv);
      const g = cv.getContext("2d");
      const C = { el: view, cv, g, w: 300, h: 200, draw };
      const resize = () => {
        const w = Math.max(200, view.clientWidth || 300);
        const hh = Math.round(clamp(w * aspect, minH, Math.max(minH, Math.min(maxH, (typeof innerHeight !== "undefined" ? innerHeight * 0.7 : maxH)))));
        const dpr = Math.min(3, (typeof devicePixelRatio !== "undefined" && devicePixelRatio) || 1) * (ctx.lowEnd ? 0.75 : 1);
        view.style.height = hh + "px";
        cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        C.w = w; C.h = hh;
        C.draw && C.draw(g, w, hh);
      };
      C.resize = resize;
      if (typeof ResizeObserver !== "undefined") {
        let last = -1;
        const ro = new ResizeObserver(() => { const w = view.clientWidth; if (w !== last) { last = w; resize(); } });
        ro.observe(view);
        cleanups.push(() => ro.disconnect());
      } else K.on(window, "resize", resize);
      requestAnimationFrame(resize);
      return C;
    },
    // Pointer helper: handlers get canvas-CSS-pixel coordinates.
    pointer(el, { down, move, up }) {
      const pos = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      let active = false;
      K.on(el, "pointerdown", (e) => { const [x, y] = pos(e); if (down && down(x, y, e) !== false) { active = true; try { el.setPointerCapture(e.pointerId); } catch (er) { /* ok */ } e.preventDefault(); } });
      K.on(el, "pointermove", (e) => { const [x, y] = pos(e); if (move) move(x, y, e, active); });
      const end = () => { if (active) { active = false; up && up(); } };
      K.on(el, "pointerup", end); K.on(el, "pointercancel", end);
    },
    // rAF loop with dt (s, capped). Pauses while the page is hidden.
    loop(tick) {
      let raf = 0, last = 0, running = false, hiddenPause = false;
      const frame = (t) => {
        raf = requestAnimationFrame(frame);
        const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60;
        last = t;
        tick(dt);
      };
      const L = {
        get running() { return running; },
        start() { if (running) return; running = true; last = 0; raf = requestAnimationFrame(frame); L.onstate && L.onstate(true); },
        stop() { if (!running) return; running = false; cancelAnimationFrame(raf); L.onstate && L.onstate(false); },
        toggle() { running ? L.stop() : L.start(); },
      };
      K.on(document, "visibilitychange", () => {
        if (document.hidden && running) { hiddenPause = true; running = false; cancelAnimationFrame(raf); }
        else if (!document.hidden && hiddenPause) { hiddenPause = false; L.start(); }
      });
      cleanups.push(() => { running = false; hiddenPause = false; cancelAnimationFrame(raf); });
      return L;
    },
    // Play/Pause + Step + Reset row bound to a loop.
    transport(loop, { onStep, onReset, playLabel = "Play", pauseLabel = "Pause" } = {}) {
      const play = K.button(playLabel, () => { loop.toggle(); K.changed(); }, { "aria-pressed": "false" });
      loop.onstate = (on) => { play.textContent = on ? pauseLabel : playLabel; play.setAttribute("aria-pressed", String(on)); };
      const kids = [play];
      if (onStep) kids.push(K.button("Step", () => { loop.stop(); onStep(); K.changed(); }));
      if (onReset) kids.push(K.button("Reset", () => { onReset(); K.changed(); }));
      return h("div", { class: P + "btns" }, kids);
    },
    layout(stageKids, panelKids) {
      const wrap = h("div", { class: P + "wrap" }, h("div", { class: P + "stage" }, stageKids), h("div", { class: P + "panel" }, panelKids));
      root.append(wrap);
      cleanups.push(() => wrap.remove());
      return wrap;
    },
    destroy() { while (cleanups.length) { try { cleanups.pop()(); } catch (e) { /* keep going */ } } },
  };
  return K;
}
/* ---- end sim kit ---- */

/* =========================== block-coder: pure model =========================== */
// Directions: 0 = north (up), 1 = east, 2 = south, 3 = west.
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
const DIR_NAME = ["north", "east", "south", "west"];
// Program AST nodes:
//   { op: "move" } { op: "left" } { op: "right" } { op: "pick" }
//   { op: "repeat", n, body: [] }
//   { op: "if", cond, then: [], else: [] }      cond: pathAhead | pathLeft | pathRight | gemHere
//   { op: "while", cond, body: [] }             cond: notGoal | pathAhead
const CONDS = { pathAhead: "path ahead", pathLeft: "path to the left", pathRight: "path to the right", gemHere: "gem here", notGoal: "not at goal" };
const IF_CONDS = ["pathAhead", "pathLeft", "pathRight", "gemHere"];
const WHILE_CONDS = ["notGoal", "pathAhead"];
const CONTAINER_KEYS = { repeat: ["body"], while: ["body"], if: ["then", "else"] };
const MV = { op: "move" }, TL = { op: "left" }, TR = { op: "right" }, PK = { op: "pick" };
const rep = (n, ...body) => ({ op: "repeat", n, body });
const iff = (cond, th, el = []) => ({ op: "if", cond, then: th, else: el });
const whl = (cond, ...body) => ({ op: "while", cond, body });
const BASIC = ["move", "left", "right", "pick"], LOOPS = [...BASIC, "repeat"], ALL = [...LOOPS, "if", "while"];

// Maps: '#' wall, '.' floor, 'S' start, 'G' goal, 'B' start and goal on the same square, '*' gem.
// Off the grid counts as a wall. Win = standing on the goal with every gem picked up.
const LEVELS = [
  { name: "Hello, robot", stage: "Sequencing", map: ["S..G"], dir: 1, blocks: BASIC, text: "Walk to the flag.", solution: [MV, MV, MV] },
  { name: "Gem on the way", stage: "Sequencing", map: ["S.*.G"], dir: 1, blocks: BASIC, text: "Stop on the gem and pick it up, then reach the flag.", solution: [MV, MV, PK, MV, MV] },
  { name: "Turn the corner", stage: "Sequencing", map: ["S..#", "##.#", "##.G"], dir: 1, blocks: BASIC, text: "Turn right, then left.", solution: [MV, MV, TR, MV, MV, TL, MV] },
  { name: "Long hall", stage: "Loops", map: ["S.......G"], dir: 1, blocks: LOOPS, text: "Eight moves... or one repeat block.", solution: [rep(8, MV)] },
  { name: "Gem row", stage: "Loops", map: ["S*.*.*.G"], dir: 1, blocks: LOOPS, text: "Find the part that repeats.", solution: [rep(3, MV, PK, MV), MV] },
  { name: "Staircase", stage: "Loops", map: ["S#####", "..####", "#..###", "##..##", "###..G"], dir: 2, blocks: LOOPS, text: "Down, across, down, across: loop the step.", solution: [rep(4, MV, TL, MV, TR), TL, MV] },
  { name: "Follow the hall", stage: "Conditionals", map: ["S....", "####.", "G...."], dir: 1, blocks: ALL, text: "Keep going while you are not at the flag: move if the path ahead is open, otherwise turn right.", solution: [whl("notGoal", iff("pathAhead", [MV], [TR]))] },
  { name: "Gem detector", stage: "Conditionals", map: ["S*..**.*.G"], dir: 1, blocks: ALL, text: "Gems are scattered: check every square.", solution: [whl("notGoal", iff("gemHere", [PK]), MV)] },
  { name: "Zigzag hall", stage: "Conditionals", map: ["S..##..G", "##.##.##", "##....##"], dir: 1, blocks: ALL, text: "The hall turns both ways. Ask: is there a path ahead? If not, which way?", solution: [whl("notGoal", iff("pathAhead", [MV], [iff("pathLeft", [TL], [TR])]))] },
  { name: "Square dance", stage: "Nested loops", map: ["S...*", "G###.", ".###.", ".###.", "*...*"], dir: 1, blocks: ALL, text: "Each side of the square is the same: a loop inside a loop.", solution: [rep(4, rep(4, MV), PK, TR)] },
  { name: "Plus sign", stage: "Nested loops", map: ["##*##", "##.##", "*.B.*", "##.##", "##*##"], dir: 0, blocks: ALL, text: "Visit the end of every arm and come back to the middle.", solution: [rep(4, rep(2, MV), PK, TR, TR, rep(2, MV), TL)] },
  { name: "Maze runner", stage: "Algorithms", map: ["S.#....", "#.#.##.", "#...#..", "####..#", "G.....#"], dir: 1, blocks: ALL, text: "A real maze. Try the right-hand rule: keep your right hand on the wall.", solution: [whl("notGoal", iff("pathRight", [TR, MV], [iff("pathAhead", [MV], [TL])]))] },
  { name: "Gem spiral", stage: "Algorithms", map: ["S.*..*", "#####.", ".*.G#*", ".####.", "*..*.."], dir: 1, blocks: ALL, text: "Spiral inward, picking up every gem on the way.", solution: [whl("notGoal", iff("gemHere", [PK]), iff("pathAhead", [MV], [TR]))] },
];

function parseLevel(L) {
  const h = L.map.length, w = L.map[0].length, walls = new Set(), gems = [];
  let start = null, goal = null;
  L.map.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === "#") walls.add(x + "," + y);
    if (c === "S" || c === "B") start = { x, y };
    if (c === "G" || c === "B") goal = { x, y };
    if (c === "*") gems.push(x + "," + y);
  }));
  return { w, h, walls, gems, start: { ...start, dir: L.dir }, goal };
}
const blockedP = (P, x, y) => x < 0 || y < 0 || x >= P.w || y >= P.h || P.walls.has(x + "," + y);
const countBlocks = (list) => list.reduce((s, n) => s + 1 + (CONTAINER_KEYS[n.op] || []).reduce((t, k) => t + countBlocks(n[k] || []), 0), 0);
for (const L of LEVELS) L.best = countBlocks(L.solution);

const clone = (x) => JSON.parse(JSON.stringify(x));
// A list path lp locates a list inside the program: [] = top level, [2, "body"] = body of block 2,
// [1, "then", 0, "body"] = body of the first block inside block 1's "then" branch.
function listAt(prog, lp) {
  let list = prog;
  for (let i = 0; i < lp.length; i += 2) { const node = list[lp[i]]; if (!node || !node[lp[i + 1]]) return null; list = node[lp[i + 1]]; }
  return list;
}

export const model = {
  LEVELS, DIR_NAME, CONDS, IF_CONDS, WHILE_CONDS, CONTAINER_KEYS, parseLevel,
  turnLeft: (d) => (d + 3) % 4,
  turnRight: (d) => (d + 1) % 4,
  countBlocks,
  stars(level, blocks, result = "win") { if (result !== "win") return 0; const best = LEVELS[level].best; return blocks <= best ? 3 : blocks <= best + 2 ? 2 : 1; },
  // Fresh block of a given kind for the editor.
  makeBlock(op) {
    if (op === "repeat") return { op, n: 3, body: [] };
    if (op === "if") return { op, cond: "pathAhead", then: [], else: [] };
    if (op === "while") return { op, cond: "notGoal", body: [] };
    return { op };
  },
  // ---- pure editing helpers (all return a NEW program) ----
  listAt,
  insert(prog, lp, index, node) { const p = clone(prog), L = listAt(p, lp); if (!L) return p; L.splice(Math.max(0, Math.min(index, L.length)), 0, clone(node)); return p; },
  remove(prog, lp, index) { const p = clone(prog), L = listAt(p, lp); if (L && index >= 0 && index < L.length) L.splice(index, 1); return p; },
  move(prog, lp, index, delta) {
    const p = clone(prog), L = listAt(p, lp), j = index + delta;
    if (!L || index < 0 || index >= L.length || j < 0 || j >= L.length) return p;
    [L[index], L[j]] = [L[j], L[index]];
    return p;
  },
  update(prog, lp, index, fields) { const p = clone(prog), L = listAt(p, lp); if (L && L[index]) Object.assign(L[index], fields); return p; },
  pathStr: (lp, index) => [...lp, index].join("."),
  // Readable text, e.g. "repeat 3 { move; turn right }".
  toText(list) {
    return list.map((n) => {
      if (n.op === "move") return "move forward";
      if (n.op === "left") return "turn left";
      if (n.op === "right") return "turn right";
      if (n.op === "pick") return "pick up gem";
      if (n.op === "repeat") return `repeat ${n.n} { ${model.toText(n.body)} }`;
      if (n.op === "while") return `while ${CONDS[n.cond]} { ${model.toText(n.body)} }`;
      return `if ${CONDS[n.cond]} { ${model.toText(n.then)} }` + (n.else && n.else.length ? ` else { ${model.toText(n.else)} }` : "");
    }).join("; ");
  },
  // ---- interpreter ----
  // Runs a program AST on a level (index or level object) and returns every state the robot passes through.
  // Each executed block, test and loop pass costs one instruction; at `cap` instructions the run stops ("limit"),
  // so a program that loops forever cannot freeze the page.
  // result: "win" | "crash" (walked into a wall) | "nogem" (picked where there is no gem) | "stopped" (program ended) | "limit"
  run(level, program, cap = 1000) {
    const L = typeof level === "number" ? LEVELS[level] : level, P = parseLevel(L);
    let st = { ...P.start };
    const gems = new Set(P.gems);
    let result = null, steps = 0, moves = 0, picks = 0;
    const states = [{ x: st.x, y: st.y, dir: st.dir, gems: [...gems], path: null, ev: "start" }];
    const push = (path, ev, extra) => states.push({ x: st.x, y: st.y, dir: st.dir, gems: [...gems], path, ev, ...(extra || {}) });
    const atGoal = () => !!P.goal && st.x === P.goal.x && st.y === P.goal.y;
    const won = () => gems.size === 0 && (P.goal ? atGoal() : true);
    const free = (d) => !blockedP(P, st.x + DX[d], st.y + DY[d]);
    const test = (cond) => cond === "pathAhead" ? free(st.dir) : cond === "pathLeft" ? free((st.dir + 3) % 4) : cond === "pathRight" ? free((st.dir + 1) % 4)
      : cond === "gemHere" ? gems.has(st.x + "," + st.y) : cond === "notGoal" ? !atGoal() : false;
    const tick = () => { if (++steps > cap) { result = "limit"; return false; } return true; };
    const exec = (list, base) => {
      for (let i = 0; i < list.length; i++) {
        if (result) return;
        const n = list[i], path = base === "" ? String(i) : `${base}.${i}`;
        if (!tick()) return;
        if (n.op === "move") {
          if (!free(st.dir)) { push(path, "crash"); result = "crash"; return; }
          st = { ...st, x: st.x + DX[st.dir], y: st.y + DY[st.dir] }; moves++; push(path, "move");
          if (won()) { result = "win"; return; }
        } else if (n.op === "left" || n.op === "right") {
          st = { ...st, dir: n.op === "left" ? (st.dir + 3) % 4 : (st.dir + 1) % 4 }; push(path, "turn");
        } else if (n.op === "pick") {
          const k = st.x + "," + st.y;
          if (!gems.has(k)) { push(path, "nogem"); result = "nogem"; return; }
          gems.delete(k); picks++; push(path, "pick");
          if (won()) { result = "win"; return; }
        } else if (n.op === "repeat") {
          const times = Math.max(0, Math.min(20, n.n | 0));
          for (let k = 0; k < times && !result; k++) { push(path, "loop", { k: k + 1 }); exec(n.body || [], path + ".body"); if (!result && k + 1 < times && !tick()) return; }
        } else if (n.op === "while") {
          let first = true;
          while (!result) {
            if (!first && !tick()) return;
            first = false;
            const ok = test(n.cond);
            push(path, "test", { ok });
            if (!ok) break;
            exec(n.body || [], path + ".body");
          }
        } else if (n.op === "if") {
          const ok = test(n.cond);
          push(path, "test", { ok });
          exec(ok ? n.then || [] : n.else || [], path + (ok ? ".then" : ".else"));
        }
      }
    };
    exec(program, "");
    if (!result) result = won() ? "win" : "stopped";
    return { result, states, steps, moves, picks, final: { ...st }, gemsLeft: gems.size, blocks: countBlocks(program) };
  },
  // Shortest list of single actions (move/left/right/pick) that wins, or null. BFS over (x, y, dir, gems left).
  bfs(level) {
    const L = typeof level === "number" ? LEVELS[level] : level, P = parseLevel(L);
    const all = P.gems, key = (s) => `${s.x},${s.y},${s.dir},${s.g.join("|")}`;
    const start = { x: P.start.x, y: P.start.y, dir: P.start.dir, g: all.slice(), path: [] };
    const q = [start], seen = new Set([key(start)]);
    const win = (s) => s.g.length === 0 && (!P.goal || (s.x === P.goal.x && s.y === P.goal.y));
    while (q.length) {
      const s = q.shift();
      const nexts = [["left", { ...s, dir: (s.dir + 3) % 4 }], ["right", { ...s, dir: (s.dir + 1) % 4 }]];
      const nx = s.x + DX[s.dir], ny = s.y + DY[s.dir];
      if (!blockedP(P, nx, ny)) nexts.push(["move", { ...s, x: nx, y: ny }]);
      const here = s.x + "," + s.y;
      if (s.g.includes(here)) nexts.push(["pick", { ...s, g: s.g.filter((k) => k !== here) }]);
      for (const [a, n] of nexts) {
        const nn = { x: n.x, y: n.y, dir: n.dir, g: n.g, path: [...s.path, a] };
        if (win(nn)) return nn.path;
        const k = key(nn);
        if (!seen.has(k)) { seen.add(k); q.push(nn); }
      }
    }
    return null;
  },
  initialState: () => ({ level: 0, blocks: 0, result: null, running: false, solved: [], stars: {}, threeStars: 0, lastBlocks: 0 }),
  snapshot(S) {
    const stars = { ...S.stars };
    return { level: S.level, blocks: S.blocks, result: S.result, running: !!S.running, solved: S.solved.slice(), stars,
      threeStars: Object.values(stars).filter((v) => v >= 3).length, lastBlocks: S.lastBlocks };
  },
};

/* =========================== block-coder: sim =========================== */
const SVGNS = "http://www.w3.org/2000/svg";
function sv(tag, attrs, ...kids) {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null && v !== false) e.setAttribute(k, v);
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
const BLOCK_INFO = {
  move: { label: "Move forward", icon: "⬆", col: "#2563eb" },
  left: { label: "Turn left", icon: "↺", col: "#7c3aed" },
  right: { label: "Turn right", icon: "↻", col: "#7c3aed" },
  pick: { label: "Pick up gem", icon: "💎", col: "#0891b2" },
  repeat: { label: "Repeat", icon: "🔁", col: "#d97706" },
  if: { label: "If / else", icon: "❓", col: "#16a34a" },
  while: { label: "While", icon: "⟳", col: "#dc2626" },
};
const ID = "block-coder";
const RESULT_TEXT = {
  win: "Solved! The robot reached the flag with every gem.",
  crash: "Bonk! The robot walked into a wall.",
  nogem: "There is no gem on that square to pick up.",
  stopped: "The program ended before the robot finished the level.",
  limit: "The robot ran 1000 instructions without finishing: probably a loop that never ends.",
};

export default {
  id: ID,
  title: "Block coding puzzles",
  area: "cs",
  category: "coding",
  grades: ["1", "2", "3", "4", "5", "6", "7", "8", "9"],
  icon: "🤖",
  desc: "Snap together move, turn, repeat, if/else and while blocks to guide a robot through 13 maze levels, from simple sequences to nested loops, and earn stars for the fewest blocks.",
  topics: ["block coding", "programming", "algorithms", "sequencing", "loops", "repeat", "conditionals", "if else", "while loop", "nested loops", "debugging", "coding robot", "maze"],
  lesson: `# What to try
Pick a level, then build a program by **tapping blocks** in the palette: each new block goes where the **▸ insert here** marker is. Tap a block in your program to select it, then use **Up**, **Down** and **Delete** to rearrange it. Tap a "+ inside" line to put blocks inside a loop or an if.

Press **Run** to watch the robot, or **Step** to go one instruction at a time while the running block lights up. **Reset** puts the robot back. A level is solved when the robot stands on the flag with **every gem** picked up. Use as few blocks as you can for **three stars**.

# The big ideas
**Sequencing:** a computer does exactly what the instructions say, one after another, in order. Turning left and turning right are different, and a robot never guesses.

**Loops:** "repeat 8 times { move forward }" does the work of eight blocks. A **while** loop keeps going as long as its condition is true, so it works even when you do not know how many steps are needed.

**Conditionals:** "if path ahead { move } else { turn right }" lets the program make a decision from what the robot senses. Put a conditional inside a while loop and one short program can solve a whole family of mazes; the right-hand rule (keep your right hand on the wall) is a famous example of such an **algorithm**.

**Nested loops:** a loop inside a loop repeats a pattern of patterns, like walking all four sides of a square.

**Debugging:** when the robot crashes, Step through and find the first block that did something you did not expect. A loop that never ends is stopped after 1000 instructions.`,

  mount(root, ctx) {
    const extra = `
.sim-${ID}-svg{width:100%;height:auto;display:block;background:var(--panel-2);border:1px solid var(--line);border-radius:12px}
.sim-${ID}-robot{transition:transform .28s ease}
.sim-${ID}-still .sim-${ID}-robot{transition:none}
.sim-${ID}-pal{display:flex;flex-wrap:wrap;gap:6px}
.sim-${ID}-pal .sim-${ID}-btn{border-left:6px solid var(--bc);border-radius:10px}
.sim-${ID}-prog{display:flex;flex-direction:column;gap:3px;background:var(--panel-2);border:1px solid var(--line);border-radius:10px;padding:6px;max-height:420px;overflow:auto}
.sim-${ID}-list{display:flex;flex-direction:column;gap:3px}
.sim-${ID}-blk{display:flex;flex-wrap:wrap;align-items:center;gap:4px;border:2px solid transparent;border-left:6px solid var(--bc);border-radius:8px;background:var(--panel);padding:3px 4px}
.sim-${ID}-blk.sel{border-color:var(--accent)}
.sim-${ID}-blk.run{background:color-mix(in srgb,var(--accent) 22%,var(--panel))}
.sim-${ID}-lab{appearance:none;border:0;background:transparent;color:var(--text);font:inherit;font-weight:700;cursor:pointer;padding:6px 4px;min-height:34px;text-align:left}
.sim-${ID}-kids{margin-left:16px;padding-left:6px;border-left:3px solid var(--bc);display:flex;flex-direction:column;gap:3px}
.sim-${ID}-branch{font-size:.8em;color:var(--muted);font-weight:700}
.sim-${ID}-slot{appearance:none;border:1px dashed var(--line);background:transparent;color:var(--muted);border-radius:6px;font:inherit;font-size:.82em;padding:3px 8px;cursor:pointer;text-align:left;min-height:28px}
.sim-${ID}-slot.cur{border:2px solid var(--accent);color:var(--accent);font-weight:700}
.sim-${ID}-blk select{font:inherit;font-size:.9em;color:var(--text);background:var(--panel-2);border:1px solid var(--line);border-radius:6px;padding:4px;min-height:32px;max-width:100%}
.sim-${ID}-num{display:inline-flex;align-items:center;gap:2px}
.sim-${ID}-num .sim-${ID}-btn{min-height:32px;padding:4px 10px}
.sim-${ID}-stars{font-size:1.4em;letter-spacing:2px}
`;
    const K = makeKit(ID, root, ctx, extra);
    const S = model.initialState();
    let prog = [];
    let cursor = { lp: [], index: 0 };     // where the next palette block goes
    let sel = null;                        // { lp, index } of the selected block
    let res = null, ti = 0, timer = 0;

    const view = sv("svg", { class: K.P + "svg" + (K.reduced ? " " + K.P + "still" : ""), role: "img", "aria-label": "Robot maze" });
    const msg = h("div", { class: K.P + "msg", "aria-live": "polite" });
    const levelSel = K.select({ label: "Level", value: "0", options: LEVELS.map((L, i) => [String(i), `${i + 1}. ${L.name} (${L.stage})`]), onChange: (v) => setLevel(Number(v)) });
    const prevBtn = K.button("◀ Prev", () => setLevel(S.level - 1));
    const nextBtn = K.button("Next ▶", () => setLevel(S.level + 1));
    const goal = h("div", { class: K.P + "note" });
    const pal = h("div", { class: K.P + "pal", role: "group", "aria-label": "Block palette" });
    const progBox = h("div", { class: K.P + "prog", "aria-label": "Your program" });
    const out = K.readouts([["blocks", "Blocks used"], ["best", "3-star target"], ["stars", "Stars"], ["steps", "Step"]]);
    const runBtn = K.button("▶ Run", () => runAll());
    const stepBtn = K.button("Step", () => stepOnce());
    const resetBtn = K.button("Reset", () => { stopTimer(); ti = 0; S.running = false; drawRobot(); highlight(); updateOut(); msg.textContent = ""; K.changed(); });
    const speedSel = K.select({ label: "Speed", value: "220", options: [["500", "Slow"], ["220", "Normal"], ["80", "Fast"], ["20", "Turbo"]], onChange: () => { if (timer) runAll(true); } });
    const upBtn = K.button("Up", () => editSel("up"), { "aria-label": "Move selected block up" });
    const downBtn = K.button("Down", () => editSel("down"), { "aria-label": "Move selected block down" });
    const delBtn = K.button("Delete", () => editSel("del"), { "aria-label": "Delete selected block" });
    const clearBtn = K.button("Clear all", () => { prog = []; cursor = { lp: [], index: 0 }; sel = null; programChanged(); });

    function setLevel(i) {
      stopTimer();
      S.level = (i + LEVELS.length) % LEVELS.length;
      levelSel.set(String(S.level));
      prog = []; cursor = { lp: [], index: 0 }; sel = null; res = null; ti = 0; S.result = null; S.running = false;
      buildPalette(); programChanged(); drawMaze();
    }
    function buildPalette() {
      const L = LEVELS[S.level];
      goal.textContent = `${L.stage}: ${L.text}`;
      pal.replaceChildren(...L.blocks.map((op) => K.button(`${BLOCK_INFO[op].icon} ${BLOCK_INFO[op].label}`, () => addBlock(op), { style: `--bc:${BLOCK_INFO[op].col}`, "aria-label": "Add " + BLOCK_INFO[op].label })));
    }
    function addBlock(op) {
      const node = model.makeBlock(op);
      prog = model.insert(prog, cursor.lp, cursor.index, node);
      sel = { lp: cursor.lp.slice(), index: cursor.index };
      if (model.CONTAINER_KEYS[op]) cursor = { lp: [...cursor.lp, cursor.index, model.CONTAINER_KEYS[op][0]], index: 0 };
      else cursor = { lp: cursor.lp, index: cursor.index + 1 };
      programChanged();
    }
    function editSel(what) {
      if (!sel) { msg.textContent = "Tap a block in your program first."; return; }
      const L = model.listAt(prog, sel.lp);
      if (!L || !L[sel.index]) { sel = null; return; }
      if (what === "del") {
        prog = model.remove(prog, sel.lp, sel.index);
        cursor = { lp: sel.lp, index: sel.index }; sel = null;
      } else {
        const d = what === "up" ? -1 : 1, j = sel.index + d;
        if (j < 0 || j >= L.length) return;
        prog = model.move(prog, sel.lp, sel.index, d);
        sel = { lp: sel.lp, index: j }; cursor = { lp: sel.lp, index: j + 1 };
      }
      programChanged();
    }
    function programChanged() {
      stopTimer();
      res = model.run(S.level, prog); ti = 0; S.running = false;
      S.blocks = model.countBlocks(prog);
      // cursor may point into a removed list
      if (!model.listAt(prog, cursor.lp)) cursor = { lp: [], index: prog.length };
      renderProg(); drawRobot(); highlight(); updateOut();
      msg.textContent = "";
      K.changed();
    }
    function updateOut() {
      const L = LEVELS[S.level], st = S.stars[S.level] || 0;
      out.set("blocks", String(S.blocks)); out.set("best", `${L.best} or fewer`);
      out.set("stars", st ? "★".repeat(st) + "☆".repeat(3 - st) : "—");
      out.set("steps", res ? `${Math.min(ti, res.states.length - 1)} / ${res.states.length - 1}` : "0");
      upBtn.disabled = downBtn.disabled = delBtn.disabled = !sel;
    }

    /* ---- program editor ---- */
    const sameLp = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
    function slot(lp, index, text) {
      const cur = sameLp(cursor.lp, lp) && cursor.index === index;
      return h("button", { type: "button", class: K.P + "slot" + (cur ? " cur" : ""), "aria-pressed": String(cur), onclick: () => { cursor = { lp, index }; renderProg(); } }, cur ? "▸ insert here" : text);
    }
    function renderList(list, lp) {
      const box = h("div", { class: K.P + "list" });
      list.forEach((n, i) => {
        const info = BLOCK_INFO[n.op], isSel = sel && sameLp(sel.lp, lp) && sel.index === i;
        const path = model.pathStr(lp, i);
        const lab = h("button", { type: "button", class: K.P + "lab", "aria-pressed": String(!!isSel), onclick: () => { sel = { lp, index: i }; cursor = { lp, index: i + 1 }; renderProg(); updateOut(); } },
          `${info.icon} ${n.op === "repeat" ? "Repeat" : n.op === "if" ? "If" : n.op === "while" ? "While" : info.label}`);
        const row = h("div", { class: K.P + "blk" + (isSel ? " sel" : ""), style: `--bc:${info.col}`, "data-path": path }, lab);
        if (n.op === "repeat") {
          const set = (v) => { prog = model.update(prog, lp, i, { n: Math.max(1, Math.min(20, v)) }); programChanged(); };
          row.append(h("span", { class: K.P + "num" }, K.button("−", () => set(n.n - 1), { "aria-label": "Fewer repeats" }), h("b", { text: String(n.n) }), K.button("+", () => set(n.n + 1), { "aria-label": "More repeats" })), h("span", { text: "times" }));
        } else if (n.op === "if" || n.op === "while") {
          const opts = n.op === "if" ? model.IF_CONDS : model.WHILE_CONDS;
          const s0 = h("select", { "aria-label": (n.op === "if" ? "If" : "While") + " condition" }, opts.map((c) => h("option", { value: c, text: model.CONDS[c] })));
          s0.value = n.cond;
          s0.addEventListener("change", () => { prog = model.update(prog, lp, i, { cond: s0.value }); programChanged(); });
          row.append(s0);
        }
        box.append(row);
        for (const key of model.CONTAINER_KEYS[n.op] || []) {
          const klp = [...lp, i, key];
          const kids = h("div", { class: K.P + "kids", style: `--bc:${info.col}` });
          if (n.op === "if") kids.append(h("div", { class: K.P + "branch", text: key === "then" ? "then do:" : "else do:" }));
          kids.append(renderList(n[key], klp), slot(klp, n[key].length, "+ inside" + (n.op === "if" ? ` (${key})` : "")));
          box.append(kids);
        }
      });
      return box;
    }
    function renderProg() {
      const lst = renderList(prog, []);
      progBox.replaceChildren(lst, slot([], prog.length, prog.length ? "+ add at the end" : "+ start here"));
      // place the cursor marker inside lists: show an "insert here" slot before the block it points at
      const curList = model.listAt(prog, cursor.lp);
      if (curList && cursor.index < curList.length) {
        const target = progBox.querySelector(`[data-path="${model.pathStr(cursor.lp, cursor.index)}"]`);
        if (target) target.parentNode.insertBefore(slot(cursor.lp, cursor.index, ""), target);
      }
      highlight();
    }

    /* ---- maze drawing ---- */
    let robotG = null, gemEls = {}, lastDeg = 0;
    const cell = 60;
    function drawMaze() {
      while (view.firstChild) view.firstChild.remove();
      const L = LEVELS[S.level], P = model.parseLevel(L);
      const W = P.w * cell, H = P.h * cell;
      view.setAttribute("viewBox", `-4 -4 ${W + 8} ${H + 8}`);
      gemEls = {};
      for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) {
        const wall = P.walls.has(x + "," + y);
        view.append(sv("rect", { x: x * cell + 1, y: y * cell + 1, width: cell - 2, height: cell - 2, rx: 6, fill: wall ? "#64748b" : "var(--panel)", stroke: "var(--line)" }));
      }
      if (P.goal) {
        const gx = P.goal.x * cell, gy = P.goal.y * cell;
        view.append(sv("line", { x1: gx + 20, y1: gy + 12, x2: gx + 20, y2: gy + 50, stroke: "var(--text)", "stroke-width": 3 }),
          sv("path", { d: `M${gx + 21},${gy + 12} l22,8 l-22,8 z`, fill: "#16a34a" }));
      }
      for (const k of P.gems) {
        const [x, y] = k.split(",").map(Number), cx = x * cell + cell / 2, cy = y * cell + cell / 2;
        const g = sv("path", { d: `M${cx},${cy - 13} l11,9 l-11,16 l-11,-16 z`, fill: "#06b6d4", stroke: "#0e7490", "stroke-width": 2 });
        gemEls[k] = g; view.append(g);
      }
      robotG = sv("g", { class: K.P + "robot" },
        sv("circle", { cx: 0, cy: 0, r: 19, fill: "#f59e0b", stroke: "#92400e", "stroke-width": 2.5 }),
        sv("path", { d: "M0,-26 l9,12 l-18,0 z", fill: "#92400e" }),
        sv("circle", { cx: -6, cy: -4, r: 3.2, fill: "#111" }), sv("circle", { cx: 6, cy: -4, r: 3.2, fill: "#111" }));
      view.append(robotG);
      drawRobot();
    }
    function drawRobot() {
      if (!robotG || !res) return;
      const st = res.states[Math.min(ti, res.states.length - 1)];
      let deg = st.dir * 90;
      while (deg - lastDeg > 180) deg -= 360;
      while (lastDeg - deg > 180) deg += 360;
      lastDeg = deg;
      robotG.style.transform = `translate(${st.x * cell + cell / 2}px, ${st.y * cell + cell / 2}px) rotate(${deg}deg)`;
      const left = new Set(st.gems);
      for (const k in gemEls) gemEls[k].setAttribute("opacity", left.has(k) ? "1" : "0.12");
      const crashed = st.ev === "crash";
      robotG.firstChild.setAttribute("fill", crashed ? "#ef4444" : "#f59e0b");
      view.setAttribute("aria-label", `Robot at column ${st.x + 1}, row ${st.y + 1}, facing ${model.DIR_NAME[st.dir]}; ${left.size} gem${left.size === 1 ? "" : "s"} left`);
    }
    function highlight() {
      progBox.querySelectorAll("." + K.P + "blk.run").forEach((e) => e.classList.remove("run"));
      if (!res || ti === 0) return;
      const st = res.states[Math.min(ti, res.states.length - 1)];
      if (st.path == null) return;
      const el = progBox.querySelector(`[data-path="${st.path}"]`);
      if (el) { el.classList.add("run"); if (!K.reduced && el.scrollIntoView) try { el.scrollIntoView({ block: "nearest" }); } catch (e) { /* ok */ } }
    }

    /* ---- running ---- */
    function finish() {
      stopTimer(); S.running = false;
      S.result = res.result; S.lastBlocks = S.blocks;
      msg.textContent = RESULT_TEXT[res.result];
      if (res.result === "win") {
        if (!S.solved.includes(S.level)) S.solved.push(S.level);
        const st = model.stars(S.level, S.blocks, "win");
        S.stars[S.level] = Math.max(S.stars[S.level] || 0, st);
        msg.textContent += ` ${"★".repeat(st)}${"☆".repeat(3 - st)} with ${S.blocks} block${S.blocks === 1 ? "" : "s"}` + (st < 3 ? ` (3 stars needs ${LEVELS[S.level].best} or fewer).` : ".");
        K.say("Solved!");
      } else K.say(RESULT_TEXT[res.result]);
      updateOut(); K.changed();
    }
    function stepOnce() {
      stopTimer();
      if (!prog.length) { msg.textContent = "Add some blocks first."; return; }
      if (ti >= res.states.length - 1) { ti = 0; }
      ti++;
      drawRobot(); highlight(); updateOut();
      if (ti >= res.states.length - 1) finish(); else { msg.textContent = `Step ${ti}`; K.changed(); }
    }
    function runAll(keep) {
      stopTimer();
      if (!prog.length) { msg.textContent = "Add some blocks first."; return; }
      if (!keep && ti >= res.states.length - 1) ti = 0;
      if (K.reduced) { ti = res.states.length - 1; drawRobot(); highlight(); finish(); return; }
      S.running = true; K.changed();
      timer = setInterval(() => {
        if (typeof document !== "undefined" && document.hidden) return;
        ti++;
        drawRobot(); highlight(); updateOut();
        if (ti >= res.states.length - 1) finish();
      }, Number(speedSel.get()) || 220);
    }
    function stopTimer() { if (timer) clearInterval(timer); timer = 0; }
    K.cleanup(stopTimer);

    K.layout(
      [view, h("div", { class: K.P + "btns" }, runBtn, stepBtn, resetBtn), speedSel.el, msg, out.el],
      [h("div", { class: K.P + "btns" }, prevBtn, nextBtn), levelSel.el, goal, K.heading("Blocks (tap to add)"), pal,
        K.heading("Your program"), progBox, h("div", { class: K.P + "btns" }, upBtn, downBtn, delBtn, clearBtn)]
    );
    setLevel(0);

    return {
      destroy() { stopTimer(); K.destroy(); },
      state() { return model.snapshot(S); },
    };
  },

  challenges: [
    { text: "Solve level 1, **Hello, robot**.", check: (s) => s.solved.includes(0), hint: "Add three Move forward blocks and press Run." },
    { text: "Solve **Long hall** (level 4) with **3 stars**: use a loop.", check: (s) => (s.stars[3] || 0) >= 3, hint: "Add Repeat, set it to 8, and put one Move forward inside it: just 2 blocks." },
    { text: "Solve **Follow the hall** (level 7) with **3 stars** using a while loop and an if / else.", check: (s) => (s.stars[6] || 0) >= 3, hint: "While not at goal { if path ahead { move } else { turn right } } is 4 blocks." },
    { text: "Solve **Plus sign** (level 11) with **3 stars**: a loop inside a loop.", check: (s) => (s.stars[10] || 0) >= 3, hint: "Each arm is: repeat 2 { move }, pick, turn around, repeat 2 { move }, then turn left to face the next arm. Repeat that 4 times." },
    { text: "Escape the **Maze runner** (level 12).", check: (s) => s.solved.includes(11), hint: "Right-hand rule: if path to the right { turn right; move } else if path ahead { move } else { turn left }, inside while not at goal." },
    { text: "Earn **3 stars on 8 different levels**.", check: (s) => s.threeStars >= 8, hint: "Look for repeating patterns and replace them with loops. The 3-star target is shown under the maze." },
  ],

  quiz(r) {
    const out = [];
    // 1. nested repeat: how many moves
    const a = r.int(2, 5), b = r.int(2, 4), extra = r.int(0, 2);
    const p1 = [rep(a, rep(b, MV)), ...Array(extra).fill(MV)];
    out.push(numP({
      q: `How many times does the robot move forward when it runs this program (on an open field)?\n\n**${model.toText(p1)}**`,
      value: a * b + extra, unit: "moves",
      hints: ["Work from the inside out: the inner loop runs completely every time the outer loop goes round once.", `The inner loop moves ${b} times; the outer loop runs it ${a} times.`],
      steps: [`Inner loop: ${b} moves. Outer loop: ${a} × ${b} = ${a * b} moves.`].concat(extra ? [`Plus ${extra} more after the loop: ${a * b} + ${extra} = ${a * b + extra}.`] : []),
      data: { a, b, extra },
    }));
    // 2. facing after turns
    const start = r.int(0, 3), turns = Array.from({ length: r.int(3, 6) }, () => r.pick([TL, TR, TR]));
    let d = start; for (const t of turns) d = t.op === "left" ? (d + 3) % 4 : (d + 1) % 4;
    out.push(choiceP(r, {
      q: `A robot faces **${DIR_NAME[start]}**. It runs: **${model.toText(turns)}**. Which way does it face now?`,
      correct: DIR_NAME[d], wrong: DIR_NAME.filter((x) => x !== DIR_NAME[d]),
      hints: ["Each turn is a quarter turn. Right goes north → east → south → west.", "A left and a right cancel each other out."],
      steps: [`Count: ${turns.filter((t) => t.op === "right").length} right turn(s) and ${turns.filter((t) => t.op === "left").length} left turn(s).`, `Net result: facing ${DIR_NAME[d]}.`],
      data: { start, turns: turns.map((t) => t.op) },
    }));
    // 3. while loop on a corridor
    const len = r.int(3, 9);
    const corridor = { name: "quiz", map: ["S" + ".".repeat(len - 1) + "G"], dir: 1, blocks: [] };
    const ran = model.run(corridor, [whl("notGoal", MV)]);
    out.push(numP({
      q: `The flag is **${len} squares** east of a robot that faces east. It runs **while not at goal { move forward }**. How many times does the loop body run?`,
      value: ran.moves, unit: "times",
      hints: ["The condition is checked before every pass.", "After each move, is the robot on the flag yet?"],
      steps: [`Each pass moves one square. After ${len} passes the robot is on the flag, the condition "not at goal" is false and the loop stops.`, `Answer: ${len}.`],
      data: { len },
    }));
    // 4. if / else decision
    const cond = r.pick(["pathAhead", "gemHere"]), truth = r() < 0.5;
    const thenA = cond === "pathAhead" ? "move forward" : "pick up the gem", elseA = cond === "pathAhead" ? "turn right" : "move forward";
    const sit = cond === "pathAhead" ? (truth ? "The square ahead is open." : "A wall is directly ahead.") : (truth ? "The robot is standing on a gem." : "There is no gem on the robot's square.");
    const prog4 = cond === "pathAhead" ? "if path ahead { move forward } else { turn right }" : "if gem here { pick up gem } else { move forward }";
    out.push(choiceP(r, {
      q: `${sit} The robot runs **${prog4}**. What does it do?`,
      correct: truth ? thenA : elseA, wrong: ["move forward", "turn right", "pick up the gem", "turn left", "nothing"],
      hints: ["Is the condition true or false right now?", "True runs the first branch; false runs the else branch."],
      steps: [`The condition "${CONDS[cond]}" is ${truth ? "true" : "false"}, so the ${truth ? "first" : "else"} branch runs: ${truth ? thenA : elseA}.`],
      data: { cond, truth },
    }));
    // 5. infinite loop idea
    out.push(choiceP(r, {
      q: "A robot stands in the middle of a big empty room, with no walls next to it. It runs **while path ahead { turn left }**. What happens?",
      correct: "It turns forever: the loop never ends", wrong: ["It stops after 4 turns", "It moves forward once", "It crashes into a wall", "It turns right instead"],
      hints: ["Does turning ever change whether there is a path ahead in an empty room?"],
      steps: ["Turning never makes the path ahead disappear, so the condition stays true. The loop is infinite, which is why the robot stops itself after 1000 instructions."],
      data: { variant: "infinite" },
    }));
    return out;
  },
};
