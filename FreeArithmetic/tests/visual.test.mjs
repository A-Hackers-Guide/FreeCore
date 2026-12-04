// Visual renderer tests: every built-in type with typical and edge-case inputs,
// then every skill of every content module rendered for levels 1..5 x 20 seeds.
//   node --test "tests/visual.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { renderVisual, registerVisuals, VISUAL_TYPES } from "../engine/visual.js";
import { makeRng } from "../engine/rng.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function ok(out, what) {
  assert.equal(typeof out, "string", `${what}: not a string`);
  assert.match(out, /^<(svg|div|table)/, `${what}: does not start with <svg/<div/<table: ${out.slice(0, 80)}`);
  assert.ok(!out.includes("NaN"), `${what}: contains NaN`);
  assert.ok(!out.includes("undefined"), `${what}: contains undefined`);
  assert.ok(!out.includes("Infinity"), `${what}: contains Infinity`);
}
const render = (v, opts) => renderVisual(v, { strict: true, ...opts });

/* --------------------------------------------------------------- samples */
const S = {
  objects: [{ groups: [{ n: 5, shape: "apple" }] }, { groups: [{ n: 3, shape: "star", color: "red" }, { n: 4, shape: "fish" }], cross: 2 },
    { groups: [{ n: 12, shape: "car" }, { n: 7, shape: "heart" }, { n: 9, shape: "ball" }, { n: 1, shape: "dot" }, { n: 2, shape: "square" }] },
    { groups: [{ n: 0, shape: "apple" }] }, { groups: [] }, {}, { groups: [{ n: -3 }], cross: 9 }, { groups: [{ n: 4, shape: "unicorn" }] }],
  tenframe: [{ n: 7 }, { n: 7, n2: 3 }, { n: 0 }, { n: 10 }, { n: 15, n2: 8 }, {}, { n: -2, n2: -5 }],
  dice: [{ values: [3, 5] }, { values: [1, 2, 3, 4, 5, 6] }, { values: [] }, {}, { values: [0, 7, -1] }],
  fingers: [{ n: 7 }, { n: 0 }, { n: 5 }, { n: 10 }, { n: 3 }, {}, { n: 99 }],
  clock: [{ h: 3, m: 15 }, { h: 12, m: 0, showMinutes: true }, { h: 0, m: 59 }, { h: 15, m: 30 }, {}, { h: -1, m: 75 }],
  coins: [{ coins: ["penny", "nickel", "dime", "quarter", "half", "dollar"] }, { coins: ["five", "ten", "twenty", "quarter", "quarter"] }, { coins: [] }, {}, { coins: ["doubloon"] },
    { coins: Array(30).fill("dime") }],
  base10: [{ hundreds: 1, tens: 3, ones: 4 }, { thousands: 2, hundreds: 0, tens: 0, ones: 9 }, { hundreds: 0, tens: 0, ones: 0 }, {}, { tens: 25, ones: 40 }, { hundreds: -1 }],
  numberline: [{ min: 0, max: 10, step: 1, labelEvery: 5, points: [{ x: 2 }] },
    { min: 0, max: 20, step: 1, labelEvery: 5, points: [{ x: 4, label: "4" }], jumps: [{ from: 4, to: 11, label: "+7" }] },
    { min: 0, max: 2, step: 0.25, labelEvery: 4, points: [{ x: 0.75, label: "A" }], fractions: 4 },
    { min: -6, max: 6, step: 0.5, labelEvery: 2, points: [{ x: 2.5, open: true }], ray: { from: 2.5, dir: -1, open: true } },
    { min: 0, max: 100, step: 10, labelEvery: 50 }, { min: 200, max: 300, step: 10, labelEvery: 5 }, { min: 0, max: 1, step: 1 / 3, labelEvery: 3, fractions: 3 },
    { min: 5, max: 5 }, { min: 10, max: 0 }, {}, { min: 0, max: 1e6, step: 1 }, { min: 0, max: 10, step: 0, points: [{ x: "a" }, { x: 30 }], jumps: [{ from: 1 }] }],
  fracbar: [{ n: 3, d: 4 }, { n: 1, d: 2, bars: [{ n: 1, d: 2 }, { n: 2, d: 4 }] }, { n: 0, d: 5 }, { n: 7, d: 4 }, {}, { n: 3, d: 0 }, { bars: [] }],
  fraccircle: [{ n: 3, d: 8 }, { n: 0, d: 3 }, { n: 1, d: 1 }, { n: 9, d: 4 }, {}, { n: 2, d: 0 }],
  array: [{ rows: 3, cols: 4 }, { rows: 2, cols: 5, shape: "square" }, { rows: 0, cols: 0 }, {}, { rows: 1, cols: 12 }],
  areamodel: [{ a: 23, b: 15 }, { a: 13, b: 3 }, { a: 456, b: 78 }, { a: 0, b: 0 }, {}, { a: 100, b: 10 }],
  grid: [{ rows: 3, cols: 4, shaded: [[0, 0], [1, 2]] }, { rows: 10, cols: 10, shaded: [] }, {}, { rows: 0, cols: 0, shaded: [[9, 9]] }],
  shape: [{ name: "circle", color: "red" }, ...["triangle", "square", "rectangle", "pentagon", "hexagon", "octagon", "rhombus", "trapezoid", "parallelogram", "oval", "star", "heart", "kite", "cube", "sphere", "cone", "cylinder", "pyramid", "prism"].map((name) => ({ name })), {}, { name: "blob", color: "#123456" }],
  shapes: [{ items: [{ name: "star", color: "red" }, { name: "cube" }, { name: "oval", color: "green" }] }, { items: [] }, {}, { items: ["circle", null] }],
  polygon: [{ points: [[0, 0], [6, 0], [4.67, 3.65]], vertices: ["A", "B", "C"], angles: ["38°", "70°", ""] },
    { points: [[0, 0], [8, 0], [8, 3], [5, 3], [5, 6], [0, 6]], sides: ["8 cm", "3 cm", "3 cm", "3 cm", "5 cm", "6 cm"], rightAngles: [0, 1, 2, 4, 5] },
    { points: [[0, 0], [4, 0], [4, 4], [0, 4]], rightAngles: [0, 1, 2, 3], ticks: [1, 1, 1, 1] },
    { points: [[0, 0], [6, 0], [2, 4]], angles: ["$(2x+5)^{\\circ}$", "60°", "?"], sides: ["$\\sqrt{2}$", "x", ""], dims: true },
    { points: [] }, {}, { points: [[1, 1]] }, { points: [[0, 0], [0, 0], [0, 0]] }, { points: [[0, 0], [1, "a"], [2, 2]] }],
  rect: [{ w: 5, h: 3, labels: true, unit: "cm", grid: true }, { w: 12, h: 1 }, { w: 0, h: 0 }, {}, { w: 2.5, h: 4.25, unit: "m" }],
  circle: [{ r: 4, show: "radius", label: "4 cm" }, { r: 3, show: "diameter", label: "6 in" }, { r: 2, sector: 90 }, { r: 2, sector: 360, chord: true }, {}, { r: -1, sector: -20 }],
  solid: [{ name: "prism", dims: { l: 2, w: 3, h: 2 }, labels: { l: "2", w: "3", h: "2" } }, { name: "cube", dims: { l: 3 } }, { name: "cylinder", dims: { r: 2, h: 5 }, labels: { r: "2 cm", h: "5 cm" } },
    { name: "cone", dims: { r: 3, h: 4 } }, { name: "sphere", dims: { r: 5 }, labels: { r: "r" } }, { name: "pyramid", dims: { l: 4, w: 4, h: 6 } }, { name: "prism" }, {}, { name: "torus" }, { name: "prism", dims: { l: 0, w: -1, h: 1e9 } }],
  angle: [{ deg: 40, label: "x" }, { deg: 90 }, { deg: 135, protractor: true }, { deg: 180, label: "180°" }, { deg: 270, label: "y" }, { deg: 0 }, {}, { deg: 15, label: "a" }],
  lines: [{ kind: "parallel-transversal", angles: { a: "65°", b: "x" } }, { kind: "vertical", angles: { a: "(3x+5)°", b: "50°" } }, { kind: "linear-pair", angles: { a: "95°", b: "x" } },
    { kind: "triangle-ext", angles: { a: "40°", b: "60°", ext: "?" } }, { kind: "triangle-ext", angles: { a: "40°", b: "60°", c: "x" } }, { kind: "parallel-transversal" }, {}, { kind: "zigzag", angles: {} }],
  righttri: [{ a: "3", b: "4", c: "?" }, { a: "", b: "x", c: "15", angle: { at: "A", label: "θ" } }, { a: "x", b: "10", c: "", angle: { at: "B", label: "30°" } }, {}, { a: "1", b: "100" }, { a: "$\\sqrt{3}$", b: "1", c: "2" }],
  plane: [{ xmin: -10, xmax: 10, ymin: -10, ymax: 10, grid: true, points: [{ x: 2, y: 3, label: "A" }, { x: -4, y: -1 }] },
    { xmin: -5, xmax: 5, ymin: -3, ymax: 3, grid: true, fns: ["2*cos((3)*(x-(0)*pi))+(0)"] },
    { xmin: -5, xmax: 5, ymin: -5, ymax: 5, fns: ["1/x", "tan(x)", "sqrt(x)", "log(x)", "this is not maths ((", ""] },
    { xmin: -10, xmax: 10, ymin: -10, ymax: 10, lines: [{ m: 2, b: 1 }, { x: 3 }, { m: 0, b: -2 }], shade: { m: 2, b: 1, op: ">=" } },
    { xmin: -10, xmax: 10, ymin: -10, ymax: 10, shade: { m: -0.5, b: 2, op: "<" }, segments: [[0, 0, 4, 4]], polygons: [[[0, 0], [3, 0], [0, 4]]], vectors: [[0, 0, 3, 2]] },
    { xmin: -38, xmax: 38, ymin: -6, ymax: 2, grid: true }, { xmin: 0, xmax: 10, ymin: 0, ymax: 100 }, { xmin: 5, xmax: 5, ymin: 1, ymax: 1 }, {},
    { points: [{ x: 99, y: 99, label: "far" }, { x: "?", y: 1 }], segments: [[1, 2]], polygons: [[]], lines: [null, {}], fns: [null] }],
  bars: [{ labels: ["Mon", "Tue", "Wed"], values: [3, 5, 2], title: "Books", yLabel: "Number" }, { labels: ["Crayon", "Stick"], values: [1, 6], horizontal: true, yLabel: "cm" },
    { labels: ["A very long category name", "Another long label", "Third"], values: [10, 20, 30] }, { labels: [], values: [] }, {}, { labels: ["x"], values: [0] }, { labels: ["a", "b"], values: [-3, 4] }],
  pictograph: [{ labels: ["Apple", "Banana", "Grape"], values: [4, 5, 3], key: 2, icon: "star" }, { labels: ["A"], values: [0], key: 1 }, {}, { labels: ["A", "B"], values: [7], key: 0 }, { labels: ["A"], values: [100], key: 1, icon: "apple" }],
  lineplot: [{ min: 1, max: 3, step: 0.5, values: [1.5, 2, 2, 2.5, 3], label: "inches" }, { min: 0, max: 10, values: [] }, {}, { min: 0, max: 100, step: 1, values: [5, 5, 50] }, { min: 0, max: 2, step: 0.125, values: [0.375, 0.375, 1.875] }],
  linegraph: [{ labels: ["0", "2", "4"], values: [4, 5, 6], title: "Plant height" }, { labels: [], values: [] }, {}, { labels: ["a", "b"], values: [-5, "x"] }],
  histogram: [{ bins: [[15, 20], [20, 25], [25, 30]], counts: [3, 6, 5] }, { bins: [], counts: [] }, {}, { bins: [[0, 10]], counts: [0] }],
  boxplot: [{ min: 3, q1: 10, med: 14, q3: 22, max: 29, axis: [0, 34] }, { min: 5, q1: 5, med: 5, q3: 5, max: 5 }, {}, { min: 1, max: 9 }],
  scatter: [{ points: [[5, 6], [9, 9], [13, 12]], line: { m: 0.8, b: 1 } }, { points: [] }, {}, { points: [[1, 1]] }, { points: [[-5, -2], [3, 8]], line: { m: "x" } }],
  pie: [{ labels: ["Housing 34%", "Food 20%", "Fun 46%"], values: [34, 20, 46] }, { labels: ["All"], values: [1] }, { labels: [], values: [] }, {}, { labels: ["a", "b"], values: [0, 0] }],
  table: [{ head: ["$x$", "$f(x)$"], rows: [["1", "2"], ["2", "4"]] }, { head: [], rows: [] }, {}, { head: ["a"], rows: [[1, 2, 3], "loose"] }, { rows: [[null, 0]] }],
  tally: [{ n: 13 }, { n: 0 }, { n: 5 }, { n: 1 }, {}, { n: 47 }],
  spinner: [{ sections: ["red", "blue", "red", "green"] }, { sections: ["1", "2", "3"] }, { sections: [] }, {}, { sections: Array(12).fill("yellow") }],
  venn: [{ sets: ["Tea", "Coffee"], regions: { a: "6", b: "3", ab: "6", out: "1" } }, { sets: ["A", "B", "C"], regions: { a: "1", b: "2", c: "3", ab: "4", ac: "5", bc: "6", abc: "7", out: "8" } }, {}, { sets: [], regions: {} }, { regions: { abc: "?" } }],
  pattern: [{ items: ["red-circle", "blue-square", "red-circle", "?"] }, { items: ["A", "B", "A", "B", "?"] }, { items: [] }, {}, { items: ["star", "green-heart", "", "purple-triangle", "zz-qq"] }],
  ruler: [{ length: 6, unit: "cm", object: 4.5 }, { length: 6, unit: "in", object: 3.25 }, { length: 30, unit: "cm" }, {}, { length: 0, object: 99 }],
  scale: [{ value: 3, unit: "kg" }, { value: 0 }, { value: 750, unit: "g" }, {}, { value: -4 }],
  thermometer: [{ value: 25, unit: "°C", min: -10, max: 40 }, { value: 98, unit: "°F" }, { value: -30 }, {}, { value: 200, min: 50, max: 50 }],
  cup: [{ value: 250, max: 500, unit: "mL" }, { value: 0, max: 1 }, { value: 3, unit: "cups" }, {}, { value: 900, max: 500 }],
  tree: [{ levels: [["H", "T"], ["H", "T"]] }, { levels: [["H", "T"], ["1", "2", "3", "4", "5", "6"]] }, { levels: [["A", "B", "C"], ["defective", "fine"]] }, { levels: [] }, {}, { levels: [["H", "T"], ["H", "T"], ["H", "T"], ["H", "T"], ["H", "T"], ["H", "T"], ["H", "T"]] }],
  graph: [{ nodes: ["A", "B", "C", "D"], edges: [["A", "B", 3], ["B", "C"], ["C", "D", 5], ["A", "C", 2]] }, { nodes: ["A", "B", "C"], edges: [["A", "B"], ["B", "A"], ["B", "C"]], directed: true }, { nodes: [], edges: [] }, {}, { nodes: ["A"], edges: [["A", "A"], ["A", "Z"], "bad"] }],
  unitcircle: [{ angle: 135, show: "point" }, { show: "all" }, { angle: -45 }, { angle: 765, show: "all" }, {}, { angle: 360 }],
  vectors: [{ items: [[3, -4, "v"]] }, { items: [[2, 1, "u"], [-1, 3, "v"]] }, { items: [] }, {}, { items: [[0, 0], ["a", 1]] }],
  transform: [{ shape: [[-2, 2], [1, -1], [4, -3]] }, { shape: [[1, 1], [3, 1], [3, 2]], image: [[-1, 1], [-3, 1], [-3, 2]], kind: "reflection" }, { shape: [] }, {}],
};

test("every built-in type has samples", () => {
  for (const t of VISUAL_TYPES) assert.ok(S[t], `no samples for ${t}`);
  const required = ["objects", "tenframe", "dice", "fingers", "clock", "coins", "base10", "numberline", "fracbar", "fraccircle", "array", "areamodel", "grid", "shape", "shapes", "polygon", "rect", "circle", "solid", "angle", "lines", "righttri", "plane", "bars", "pictograph", "lineplot", "linegraph", "histogram", "boxplot", "scatter", "pie", "table", "tally", "spinner", "venn", "pattern", "ruler", "scale", "thermometer", "cup", "tree", "graph", "unitcircle", "vectors", "transform"];
  for (const t of required) assert.ok(VISUAL_TYPES.includes(t), `contract type ${t} not built in`);
});

for (const [type, list] of Object.entries(S)) {
  test(`renders ${type} (${list.length} cases)`, () => {
    list.forEach((v, i) => {
      const out = render({ type, ...v });
      ok(out, `${type}#${i}`);
      if (type !== "table") assert.match(out, /role="img" aria-label="[^"]+"/, `${type}#${i}: aria-label`);
    });
  });
}

test("aria labels describe the picture", () => {
  assert.match(render({ type: "clock", h: 3, m: 15 }), /aria-label="Clock showing 3:15"/);
  assert.match(render({ type: "objects", groups: [{ n: 7, shape: "apple" }] }), /aria-label="7 apples"/);
  assert.match(render({ type: "tally", n: 13 }), /13/);
});

test("table uses opts.math, else escapes", () => {
  const v = { type: "table", head: ["<b>", "$x$"], rows: [["1", "a&b"]] };
  const plainOut = render(v);
  assert.ok(plainOut.includes("&lt;b&gt;") && plainOut.includes("a&amp;b") && !plainOut.includes("$"));
  const mathOut = render(v, { math: (s) => `<span class="m">${s.length}</span>` });
  assert.ok(mathOut.includes('<span class="m">3</span>'));
});

test("unknown, prefixed and broken inputs fall back to a placeholder", () => {
  for (const v of [null, undefined, 5, "x", {}, { type: "nope" }, { type: "zz-custom" }, { type: "__proto__" }, { type: "constructor" }, { type: "toString" }]) {
    const out = renderVisual(v);
    ok(out, JSON.stringify(v) ?? String(v));
  }
  registerVisuals({ "zz-ok": () => "<svg></svg>", "zz-bad": () => { throw new Error("boom"); }, "zz-nan": () => "<svg x='NaN'></svg>" });
  assert.equal(renderVisual({ type: "zz-ok" }), "<svg></svg>");
  ok(renderVisual({ type: "zz-bad" }), "throwing custom");
  ok(renderVisual({ type: "zz-nan" }), "NaN custom");
  registerVisuals(null); registerVisuals({ x: 5 });
});

/* ------------------------------------------- every skill of every module */
function contentModules() {
  const mods = [];
  for (const f of readdirSync(join(ROOT, "gen"))) if (f.endsWith(".js")) mods.push(`gen/${f}`);
  for (const d of readdirSync(join(ROOT, "subjects"))) if (existsSync(join(ROOT, "subjects", d, "index.js"))) mods.push(`subjects/${d}/index.js`);
  for (const p of ["subjects/science/life.js", "subjects/science/physical.js", "subjects/ela/early.js", "subjects/ela/upper.js"]) if (existsSync(join(ROOT, p)) && !mods.includes(p)) mods.push(p);
  return mods;
}

for (const mod of contentModules()) {
  test(`renders every visual from ${mod} (levels 1-5 x 20 seeds)`, async () => {
    const M = await import(pathToFileURL(join(ROOT, mod)).href);
    if (M.VISUALS) registerVisuals(M.VISUALS);
    const G = M.GENERATORS || {}, fails = [];
    let n = 0;
    for (const sk of M.SKILLS || []) {
      const g = G[sk.gen];
      if (!g) continue;
      for (let level = 1; level <= 5; level++) for (let seed = 1; seed <= 20; seed++) {
        let p;
        try { p = g.gen(makeRng(`${sk.id}|${level}|${seed}`), level, sk.params || {}); } catch { continue; }   // generator bugs belong to the generator tests
        if (!p || !p.visual) continue;
        n++;
        try { ok(render(p.visual), `${sk.id} L${level} s${seed} ${p.visual.type}`); }
        catch (e) { if (fails.length < 8) fails.push(`${sk.id} L${level} s${seed}: ${e.message.split("\n")[0]} :: ${JSON.stringify(p.visual).slice(0, 160)}`); else fails.length++; }
      }
    }
    assert.equal(fails.length, 0, `${fails.length} failing visuals in ${mod} (of ${n}):\n` + fails.slice(0, 8).join("\n"));
  });
}
