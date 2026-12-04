// Tests for the maths & non-science simulations in sims/. Run from the app folder:
//   node --test "tests/sims-other.test.mjs"
// 1. Every module imports in node (no DOM), has the contract section 8 fields, and quiz(r) returns
//    3-5 valid Problems for 50 seeds. Challenges must not throw on, and must not already be solved by,
//    model.initialState() (the object state() returns right after mount).
// 2. Each sim's pure `model` is checked against hand-computed values.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { makeRng } from "../engine/rng.js";
import { GRADES, AREAS, SUBJECTS } from "../engine/contract.js";

const ALL_IDS = ["fraction-lab", "base-ten", "clock-lab", "geo-board", "angles", "graph-explorer", "probability-lab", "area-volume", "number-line",
  "map-explorer", "timeline", "sentence-builder", "coding-sandbox", "music-keyboard", "color-mixer", "budget-sim", "typing-trainer", "market-sim"];
// SIMS_ONLY=id1,id2 restricts the run while developing; the full run requires every sim.
const IDS = process.env.SIMS_ONLY ? ALL_IDS.filter((id) => process.env.SIMS_ONLY.split(",").includes(id)) : ALL_IDS;
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);
const GRADE_IDS = new Set(GRADES.map((g) => g.id));
const MODS = {};
for (const id of IDS) MODS[id] = await import(`../sims/${id}.js`);
const M = (id) => MODS[id].model;

// Valid categories per area (ELA has no index.js yet in some checkouts: fall back to its skills' categories).
async function categoriesOf(area) {
  if (area === "math") return new Set(SUBJECTS.map((s) => s.id));
  try { const m = await import(`../subjects/${area}/index.js`); return new Set(m.SUBJECT.categories.map((c) => c.id)); }
  catch {
    const set = new Set();
    for (const f of readdirSync(new URL(`../subjects/${area}/`, import.meta.url))) {
      if (!f.endsWith(".js")) continue;
      const m = await import(`../subjects/${area}/${f}`);
      for (const s of m.SKILLS || []) if (s.category) set.add(s.category);
    }
    return set;
  }
}

const isStr = (s) => typeof s === "string" && s.trim().length > 0;
const noJunk = (s, where) => assert.ok(!/\bNaN\b|\bundefined\b|\[object Object\]|Infinity/.test(s), `${where}: junk in "${s}"`);

function checkAnswer(a, p, where) {
  assert.ok(a && KINDS.has(a.kind), `${where}: bad kind ${a && a.kind}`);
  switch (a.kind) {
    case "num": case "money": assert.ok(Number.isFinite(a.value), `${where}: value`); break;
    case "frac": assert.ok(Number.isInteger(a.n) && Number.isInteger(a.d) && a.d !== 0, `${where}: frac`); break;
    case "compare": assert.ok(["<", ">", "="].includes(a.value), `${where}: compare`); break;
    case "time": assert.ok(a.h >= 1 && a.h <= 12 && a.m >= 0 && a.m < 60, `${where}: time`); break;
    case "text": assert.ok(Array.isArray(a.accept) && a.accept.length && a.accept.every(isStr), `${where}: text`); break;
    case "expr": case "eq": assert.ok(isStr(a.value), `${where}: expr`); break;
    case "tuple": case "list": case "set": assert.ok(a.items.length > 0, `${where}: items`); a.items.forEach((x, i) => checkAnswer(x, p, where + ".item" + i)); break;
    case "choice": {
      assert.ok(Array.isArray(p.choices) && p.choices.length >= 2 && p.choices.length <= 6, `${where}: choices`);
      assert.ok(Number.isInteger(a.index) && a.index >= 0 && a.index < p.choices.length, `${where}: index`);
      assert.equal(new Set(p.choices).size, p.choices.length, `${where}: duplicate choices ${JSON.stringify(p.choices)}`);
      break;
    }
    case "multi": assert.ok(p.choices && a.indices.length && a.indices.every((i) => i >= 0 && i < p.choices.length), `${where}: multi`); assert.equal(new Set(p.choices).size, p.choices.length); break;
    case "order": assert.ok(p.choices && a.order.length === p.choices.length && new Set(a.order).size === a.order.length, `${where}: order`); assert.equal(new Set(p.choices).size, p.choices.length); break;
  }
}

/* ======================================================= generic contract checks */
for (const id of IDS) {
  test(`${id}: module shape`, async () => {
    const sim = MODS[id].default, model = MODS[id].model;
    assert.equal(sim.id, id);
    for (const k of ["title", "icon", "desc", "lesson"]) assert.ok(isStr(sim[k]), `${id}.${k}`);
    assert.ok(AREAS.some((a) => a.id === sim.area) && sim.area !== "science", `${id}: area ${sim.area}`);
    const cats = await categoriesOf(sim.area);
    assert.ok(cats.has(sim.category), `${id}: category ${sim.category} not in ${[...cats]}`);
    assert.ok(Array.isArray(sim.grades) && sim.grades.length > 0 && sim.grades.every((g) => GRADE_IDS.has(g)), `${id}: grades`);
    assert.equal(typeof sim.mount, "function");
    assert.equal(typeof sim.quiz, "function");
    assert.ok(model && typeof model === "object", `${id}: model export`);
    assert.ok(Array.isArray(sim.challenges) && sim.challenges.length >= 3 && sim.challenges.length <= 6, `${id}: 3-6 challenges`);
    assert.equal(typeof model.initialState, "function", `${id}: model.initialState`);
    const st = model.initialState();
    for (const [i, c] of sim.challenges.entries()) {
      assert.ok(isStr(c.text) && isStr(c.hint) && typeof c.check === "function", `${id}: challenge ${i}`);
      const v = c.check(JSON.parse(JSON.stringify(st)));
      assert.equal(typeof v, "boolean", `${id}: challenge ${i} check returns boolean`);
      assert.equal(v, false, `${id}: challenge ${i} already solved at start`);
    }
  });

  test(`${id}: quiz gives 3-5 valid problems for 50 seeds`, () => {
    const sim = MODS[id].default;
    for (let seed = 1; seed <= 50; seed++) {
      const ps = sim.quiz(makeRng(seed * 7919 + id.length));
      assert.ok(Array.isArray(ps) && ps.length >= 3 && ps.length <= 5, `${id} seed ${seed}: ${ps && ps.length} problems`);
      ps.forEach((p, i) => {
        const where = `${id} seed ${seed} #${i}`;
        assert.ok(isStr(p.q), `${where}: q`);
        assert.ok(Array.isArray(p.hints) && p.hints.length && p.hints.every(isStr), `${where}: hints`);
        assert.ok(Array.isArray(p.steps) && p.steps.length && p.steps.every(isStr), `${where}: steps`);
        assert.ok(p.data && typeof p.data === "object", `${where}: data`);
        checkAnswer(p.a, p, where);
        for (const s of [p.q, ...p.hints, ...p.steps, ...(p.choices || [])]) noJunk(String(s), where);
      });
    }
  });
}

/* ======================================================= model tests */
const has = (id) => IDS.includes(id);
const T = (id, name, fn) => test(`${id}: ${name}`, { skip: !has(id) }, fn);

T("fraction-lab", "equivalence, compare, add like denominators", () => {
  const F = M("fraction-lab");
  assert.ok(F.equivalent({ n: 1, d: 2 }, { n: 3, d: 6 }));
  assert.ok(!F.equivalent({ n: 2, d: 3 }, { n: 3, d: 4 }));
  assert.equal(F.compare({ n: 2, d: 3 }, { n: 3, d: 5 }), ">");
  assert.equal(F.compare({ n: 3, d: 8 }, { n: 1, d: 2 }), "<");
  assert.equal(F.compare({ n: 4, d: 6 }, { n: 2, d: 3 }), "=");
  assert.deepEqual(F.addLike({ n: 2, d: 5 }, { n: 1, d: 5 }), { n: 3, d: 5 });
  assert.throws(() => F.addLike({ n: 1, d: 2 }, { n: 1, d: 3 }));
  assert.deepEqual(F.simplify(6, 8), { n: 3, d: 4 });
  assert.deepEqual(F.equivalents(2, 4, 8), [{ n: 1, d: 2 }, { n: 2, d: 4 }, { n: 3, d: 6 }, { n: 4, d: 8 }]);
  assert.equal(F.linePos({ n: 1, d: 2 }, 2), 0.25);
  // quiz answers recomputed
  for (let seed = 1; seed <= 100; seed++) {
    const ps = MODS["fraction-lab"].default.quiz(makeRng(seed));
    const [c, miss, add, eq] = ps;
    const { a, b } = c.data;
    assert.equal(c.a.value, a.n * b.d < b.n * a.d ? "<" : a.n * b.d > b.n * a.d ? ">" : "=");
    assert.equal(miss.a.value * miss.data.d, miss.data.n * miss.data.d * miss.data.k);
    assert.equal(add.a.n * add.data.d, (add.data.n1 + add.data.n2) * add.a.d);
    const [n, d] = eq.choices[eq.a.index].split("/").map(Number);
    assert.equal(n * eq.data.d, eq.data.n * d);
    assert.equal(eq.choices.filter((x) => { const [p, q] = x.split("/").map(Number); return p * eq.data.d === eq.data.n * q; }).length, 1);
  }
});

T("base-ten", "place-value decomposition, regrouping and forms", () => {
  const B = M("base-ten");
  assert.deepEqual(B.decompose(345), { h: 3, t: 4, o: 5 });
  assert.deepEqual(B.decompose(407), { h: 4, t: 0, o: 7 });
  assert.deepEqual(B.decompose(9), { h: 0, t: 0, o: 9 });
  assert.equal(B.value({ h: 2, t: 13, o: 15 }), 345);
  assert.deepEqual(B.regroup({ h: 2, t: 13, o: 15 }), { h: 3, t: 4, o: 5 });
  assert.deepEqual(B.regroup({ h: 0, t: 9, o: 10 }), { h: 1, t: 0, o: 0 });
  assert.deepEqual(B.tradeUp({ h: 0, t: 1, o: 12 }, "o"), { h: 0, t: 2, o: 2 });
  assert.equal(B.tradeUp({ h: 0, t: 1, o: 9 }, "o"), null);
  assert.deepEqual(B.breakDown({ h: 1, t: 0, o: 0 }, "h"), { h: 0, t: 10, o: 0 });
  assert.deepEqual(B.breakDown({ h: 0, t: 2, o: 5 }, "t"), { h: 0, t: 1, o: 15 });
  assert.equal(B.breakDown({ h: 0, t: 0, o: 5 }, "t"), null);
  assert.equal(B.expanded(345), "300 + 40 + 5");
  assert.equal(B.expanded(407), "400 + 7");
  assert.equal(B.expanded(0), "0");
  assert.equal(B.words(345), "three hundred forty-five");
  assert.equal(B.words(612), "six hundred twelve");
  assert.equal(B.words(70), "seventy");
  assert.equal(B.words(800), "eight hundred");
  assert.equal(B.words(13), "thirteen");
  for (let n = 0; n < 1000; n++) {
    const d = B.decompose(n);
    assert.equal(B.value(d), n);
    assert.ok(B.isStandard(d));
    assert.equal(B.expanded(n).split(" + ").reduce((s, x) => s + Number(x), 0), n);
    // regrouping any block arrangement keeps the value
    const messy = { h: Math.max(0, d.h - 1), t: d.t + (d.h ? 10 : 0), o: d.o };
    assert.deepEqual(B.regroup(messy), d);
  }
  for (let seed = 1; seed <= 100; seed++) {
    const [pv, ex, rg, wd] = MODS["base-ten"].default.quiz(makeRng(seed));
    const n = pv.data.n, digits = String(n).split("").map(Number), idx = { hundreds: 0, tens: 1, ones: 2 }[pv.data.place];
    assert.equal(pv.a.value, digits[idx] * [100, 10, 1][idx]);
    assert.equal(ex.a.value, ex.data.h * 100 + ex.data.t * 10 + ex.data.o);
    assert.equal(rg.a.value, rg.data.h * 100 + rg.data.t * 10 + rg.data.o);
    assert.equal(wd.choices[wd.a.index], B.words(wd.data.n));
  }
});

T("clock-lab", "hand angles, angle -> time and elapsed time", () => {
  const C = M("clock-lab");
  assert.deepEqual(C.angles(3, 0), { hour: 90, minute: 0 });
  assert.deepEqual(C.angles(2, 30), { hour: 75, minute: 180 });
  assert.deepEqual(C.angles(12, 45), { hour: 22.5, minute: 270 });
  assert.equal(C.between(3, 0), 90);
  assert.equal(C.between(6, 0), 180);
  assert.equal(C.between(9, 0), 90);
  assert.equal(C.between(3, 30), 75);
  assert.equal(C.between(12, 0), 0);
  // inverse mappings, every minute of a 12-hour face
  for (let t = 0; t < 720; t++) {
    const h = Math.floor(t / 60) || 12, m = t % 60, a = C.angles(h, m);
    assert.equal(C.minutesFromHourAngle(a.hour), t);
    assert.equal(C.minuteFromAngle(a.minute), m);
  }
  assert.equal(C.gearDelta(350, 10), 20 / 6);
  assert.equal(C.gearDelta(10, 350), -20 / 6);
  assert.deepEqual(C.to12(0), { h: 12, m: 0, ampm: "AM" });
  assert.deepEqual(C.to12(13 * 60 + 5), { h: 1, m: 5, ampm: "PM" });
  assert.equal(C.from12(12, 0, "PM"), 720);
  assert.equal(C.from12(12, 30, "AM"), 30);
  assert.equal(C.elapsed(C.from12(9, 15), C.from12(11, 0)), 105);
  assert.equal(C.elapsed(C.from12(11, 30, "PM"), C.from12(12, 15, "AM")), 45); // across midnight
  assert.equal(C.addMinutes(C.from12(10, 50), 25), C.from12(11, 15));
  assert.equal(C.fmt12(14 * 60 + 5), "2:05 PM");
  assert.equal(C.fmt24(14 * 60 + 5), "14:05");
  assert.equal(C.fmtDur(105), "1 h 45 min");
  for (let seed = 1; seed <= 100; seed++) {
    const ps = MODS["clock-lab"].default.quiz(makeRng(seed));
    const [read, end, el, ang, name] = ps;
    assert.deepEqual([read.a.h, read.a.m], [read.data.h, read.data.m]);
    const e = (end.data.t0 + end.data.d) % 1440, H = Math.floor(e / 60) % 12 || 12;
    assert.deepEqual([end.a.h, end.a.m], [H, e % 60]);
    assert.equal(el.a.value, (el.data.t1 - el.data.t0 + 1440) % 1440);
    const k = ang.data.h % 12; assert.equal(ang.a.value, Math.min(k, 12 - k) * 30);
    const { h, m } = name.data, want = `${h}:${m}`;
    assert.equal(name.choices[name.a.index], want);
  }
});

T("geo-board", "shoelace area, perimeter, angles, symmetry and Pick", () => {
  const G = M("geo-board");
  const sq = [[0, 0], [3, 0], [3, 3], [0, 3]];
  assert.equal(G.area(sq), 9); assert.equal(G.perimeter(sq), 12);
  assert.deepEqual(G.angles(sq), [90, 90, 90, 90]);
  assert.deepEqual(G.angles([...sq].reverse()), [90, 90, 90, 90]); // clockwise order too
  assert.equal(G.symmetryAxes(sq).length, 4);
  const rect = [[1, 1], [5, 1], [5, 3], [1, 3]];
  assert.equal(G.area(rect), 8); assert.equal(G.perimeter(rect), 12); assert.equal(G.symmetryAxes(rect).length, 2);
  assert.ok(G.isRectangle(rect) && !G.isSquare(rect));
  // right triangle 3-4-5
  const tri = [[0, 0], [4, 0], [0, 3]];
  assert.equal(G.area(tri), 6); assert.equal(G.perimeter(tri), 12);
  const ta = G.angles(tri); assert.equal(Math.round(ta.reduce((s, a) => s + a, 0)), 180); assert.equal(ta[0], 90);
  // tilted square side sqrt(5)
  const tilt = [[3, 1], [5, 2], [4, 4], [2, 3]];
  assert.equal(G.area(tilt), 5); assert.ok(Math.abs(G.perimeter(tilt) - 4 * Math.sqrt(5)) < 1e-6); assert.ok(G.isSquare(tilt));
  assert.equal(G.symmetryAxes(tilt).length, 0); // its axes run along (2,1)-type directions, not checked lattice directions
  // concave L-hexagon: area 3 (hand count), perimeter 8, one reflex 270
  const L = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]];
  assert.equal(G.area(L), 3); assert.equal(G.perimeter(L), 8);
  assert.deepEqual(G.angles(L), [90, 90, 90, 270, 90, 90]);
  assert.equal(G.symmetryAxes(L).length, 1);
  // house pentagon: one vertical line of symmetry, angles sum 540
  const house = [[0, 0], [4, 0], [4, 3], [2, 5], [0, 3]];
  assert.equal(G.area(house), 16); assert.deepEqual(G.symmetryAxes(house), ["vertical"]);
  assert.equal(Math.round(G.angles(house).reduce((s, a) => s + a, 0)), 540);
  // Pick's theorem I + B/2 - 1 agrees with shoelace
  for (const p of [sq, rect, tri, tilt, L, house]) assert.equal(G.interior(p) + G.boundary(p) / 2 - 1, G.area(p));
  assert.equal(G.boundary(tri), 8); assert.equal(G.interior(tri), 3);
  // self-crossing bow tie is not simple
  assert.ok(!G.isSimple([[0, 0], [2, 2], [2, 0], [0, 2]]));
  assert.ok(G.isSimple(house));
  const d = G.describe(house); assert.equal(d.n, 5); assert.equal(d.symmetry, 1);
  for (let seed = 1; seed <= 100; seed++) {
    const [r1, t1, s1, sy] = MODS["geo-board"].default.quiz(makeRng(seed));
    const box = (p) => { const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]); return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; };
    const [w, hh] = box(r1.data.p); assert.equal(r1.a.value, w * hh);
    const [b] = box([t1.data.p[0], t1.data.p[1]]), ht = t1.data.p[2][1] - t1.data.p[0][1];
    assert.equal(t1.a.value, (b * ht) / 2);
    const [p0, p1] = s1.data.p, side2 = (p1[0] - p0[0]) ** 2 + (p1[1] - p0[1]) ** 2; assert.equal(s1.a.value, side2);
    assert.ok(s1.data.p.every((q) => q[0] >= 0 && q[0] <= 8 && q[1] >= 0 && q[1] <= 8));
    assert.equal(Number(sy.choices[sy.a.index]), sy.data.w === sy.data.h ? 4 : 2);
  }
});

T("angles", "types, pairs and triangle sum", () => {
  const A = M("angles");
  assert.equal(A.classify(35), "acute"); assert.equal(A.classify(90), "right"); assert.equal(A.classify(120), "obtuse");
  assert.equal(A.classify(180), "straight"); assert.equal(A.classify(250), "reflex"); assert.equal(A.classify(360), "full turn");
  assert.equal(A.complement(35), 55); assert.equal(A.supplement(110), 70); assert.equal(A.third(50, 60), 70);
  assert.equal(A.direction(1, 1), 45); assert.equal(A.direction(-1, 0), 180); assert.equal(A.direction(0, -1), 270);
  assert.equal(A.ccw(350, 20), 30);
  const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, `${x} vs ${y}`);
  const t = A.triangleAngles([0, 0], [4, 0], [0, 3]);
  near(t[0], 90); near(t[0] + t[1] + t[2], 180);
  const eq = A.triangleAngles([0, 0], [2, 0], [1, Math.sqrt(3)]); eq.forEach((x) => near(x, 60));
  for (let i = 0; i < 200; i++) { const r = makeRng(i); const P = () => [r.int(0, 10), r.int(0, 7)];
    const a = P(), b = P(), c = P(); if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) === 0) continue;
    const s = A.triangleAngles(a, b, c); near(s[0] + s[1] + s[2], 180); }
  for (let seed = 1; seed <= 100; seed++) {
    const [comp, supp, third, type, meas] = MODS["angles"].default.quiz(makeRng(seed));
    assert.equal(comp.a.value + comp.data.d, 90);
    assert.equal(supp.a.value + supp.data.d, 180);
    assert.equal(third.a.value + third.data.a + third.data.b, 180); assert.ok(third.a.value > 0);
    const d = type.data.d, want = d < 90 ? "acute" : d === 90 ? "right" : d < 180 ? "obtuse" : d === 180 ? "straight" : "reflex";
    assert.equal(type.choices[type.a.index], want);
    assert.equal(meas.a.value, meas.data.d);
  }
});

T("area-volume", "area, perimeter, volume, surface area", () => {
  const V = M("area-volume");
  assert.equal(V.rectArea(3, 4), 12); assert.equal(V.rectPerimeter(3, 4), 14);
  assert.equal(V.prismVolume(2, 3, 4), 24); assert.equal(V.prismSurface(2, 3, 4), 52); assert.equal(V.prismSurface(3, 3, 3), 54);
  const r = V.rectCells(3, 4); assert.equal(V.cellsArea(r), 12); assert.equal(V.cellsPerimeter(r), 14); assert.deepEqual(V.asRect(r), { w: 3, h: 4 });
  const Lsh = [[0, 0], [0, 1], [0, 2], [1, 2]]; // L tetromino
  assert.equal(V.cellsArea(Lsh), 4); assert.equal(V.cellsPerimeter(Lsh), 10); assert.equal(V.asRect(Lsh), null);
  const plus = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]];
  assert.equal(V.cellsPerimeter(plus), 12);
  assert.equal(V.cellsArea([[0, 0], [0, 0]]), 1);
  const ring = [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]]; // hole counts inner edges too
  assert.equal(V.cellsPerimeter(ring), 16);
  // perimeter of any w x h rectangle of cells = 2(w+h)
  for (let w = 1; w <= 6; w++) for (let h = 1; h <= 6; h++) assert.equal(V.cellsPerimeter(V.rectCells(w, h, 2, 1)), 2 * (w + h));
  const b12 = V.boxesWithVolume(12);
  assert.deepEqual(b12[0], { l: 2, w: 2, h: 3, sa: 32 });
  assert.ok(b12.every((b) => b.l * b.w * b.h === 12));
  assert.equal(b12.length, 4); // 1x1x12, 1x2x6, 1x3x4, 2x2x3
  for (let seed = 1; seed <= 100; seed++) {
    const [ap, vol, sa, side, wrap] = MODS["area-volume"].default.quiz(makeRng(seed));
    const { w, h, ask } = ap.data; assert.equal(ap.a.value, ask === "area" ? w * h : 2 * w + 2 * h);
    assert.equal(vol.a.value, vol.data.l * vol.data.w * vol.data.h);
    const { l, w: w2, h: h2 } = sa.data; assert.equal(sa.a.value, 2 * l * w2 + 2 * l * h2 + 2 * w2 * h2);
    assert.equal(side.a.value * side.data.w, side.data.A);
    const dims = wrap.choices.map((c) => c.split(" × ").map(Number));
    const sas = dims.map(([a, b, c]) => { assert.equal(a * b * c, wrap.data.V); return 2 * (a * b + a * c + b * c); });
    assert.equal(sas[wrap.a.index], Math.min(...sas));
    assert.equal(sas.filter((x) => x === Math.min(...sas)).length, 1);
  }
});

T("graph-explorer", "evaluation, parameter effects, matching, quiz answers", () => {
  const G = M("graph-explorer");
  assert.equal(G.evaluate("linear", { m: 2, b: -3 }, 4), 5);
  assert.equal(G.evaluate("quadratic", { a: -1, h: 2, k: 3 }, 2), 3);
  assert.equal(G.evaluate("quadratic", { a: 2, h: 1, k: 0 }, 3), 8);
  assert.ok(Math.abs(G.evaluate("sine", { a: 3, b: 1, c: 0, d: 1 }, Math.PI / 2) - 4) < 1e-12);
  assert.equal(G.evaluate("exponential", { a: 1, b: 2, k: 0 }, 3), 8);
  assert.equal(G.evaluate("exponential", { a: 4, b: 0.5, k: 1 }, 2), 2);
  // parameter effects: b shifts a line up, k shifts a parabola up, d shifts the midline
  for (const x of [-3, 0, 2.5]) {
    assert.equal(G.evaluate("linear", { m: 1.5, b: 4 }, x) - G.evaluate("linear", { m: 1.5, b: 1 }, x), 3);
    assert.equal(G.evaluate("quadratic", { a: 1, h: 0, k: 2 }, x + 3), G.evaluate("quadratic", { a: 1, h: 3, k: 2 }, x + 6)); // shift right by h
  }
  assert.deepEqual(G.features("quadratic", { a: -2, h: 1, k: 5 }).vertex, [1, 5]);
  assert.equal(G.features("quadratic", { a: -2, h: 1, k: 5 }).opens, "down");
  assert.ok(Math.abs(G.features("sine", { a: -3, b: 2, c: 0, d: 0 }).period - Math.PI) < 1e-12);
  assert.equal(G.features("sine", { a: -3, b: 2, c: 0, d: 1 }).max, 4);
  assert.equal(G.features("exponential", { a: 1, b: 0.5, k: 2 }).growth, "decay");
  assert.equal(G.features("linear", { m: 2, b: -4 }).xIntercept, 2);
  assert.ok(G.matches("quadratic", { a: 0, h: 3, k: 2 }, "linear", { m: 0, b: 2 }));
  assert.ok(!G.matches("linear", { m: 1, b: 0 }, "linear", { m: 1, b: 1 }));
  assert.deepEqual(G.setParam("linear", { m: 1, b: 0 }, "m", 9), { m: 5, b: 0 }); // clamped
  assert.equal(G.setParam("sine", G.defaults("sine"), "c", 0.3).c, 0.25); // snapped to step
  assert.equal(G.equation("linear", { m: 2, b: -3 }), "y = 2x − 3");
  assert.equal(G.equation("quadratic", { a: -1, h: 2, k: 3 }), "y = −(x − 2)² + 3");
  for (let seed = 1; seed <= 100; seed++) {
    const r = makeRng(seed);
    for (const fam of Object.keys(G.FAMILIES)) {
      const t = G.makeTarget(r, fam);
      for (const spec of G.FAMILIES[fam].params) assert.ok(t.p[spec.k] >= spec.min && t.p[spec.k] <= spec.max, "target in slider range");
      assert.ok(!G.matches(fam, t.p, fam, G.defaults(fam)), "target is not the parent graph");
      if (fam === "quadratic") assert.ok(Math.abs(t.p.k) <= 6 && t.p.a !== 0, "parabola vertex visible");
    }
    const [lin, vert, amp, exp, shift] = MODS["graph-explorer"].default.quiz(makeRng(seed));
    assert.equal(lin.a.value, lin.data.m * lin.data.x + lin.data.b);
    assert.deepEqual(vert.a.items.map((i) => i.value), [vert.data.h, vert.data.k]);
    assert.equal(amp.a.value, Math.abs(amp.data.a));
    assert.equal(exp.choices[exp.a.index], exp.data.b > 1 ? "Exponential growth" : "Exponential decay");
    const dl = shift.data.b2 - shift.data.b1;
    assert.equal(shift.choices[shift.a.index], `It moves ${dl > 0 ? "up" : "down"} ${Math.abs(dl)} units`);
  }
});

T("probability-lab", "theoretical values, seeded runs approach them, quiz answers", () => {
  const P = M("probability-lab");
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  assert.deepEqual(P.probs("coin"), [0.5, 0.5]);
  assert.ok(P.probs("die").every((p) => Math.abs(p - 1 / 6) < 1e-12));
  const d2 = P.outcomes("dice2");
  assert.equal(d2.length, 11);
  assert.equal(d2.find((o) => o.label === "7").n, 6);
  assert.equal(d2.find((o) => o.label === "2").n, 1);
  assert.equal(sum(d2.map((o) => o.n)), 36);
  assert.deepEqual(P.outcomes("spinner", ["red", "blue", "red", "green"]).map((o) => [o.label, o.n, o.d]), [["red", 2, 4], ["blue", 1, 4], ["green", 1, 4]]);
  assert.ok(Math.abs(sum(P.probs("dice2")) - 1) < 1e-12);
  assert.equal(P.expected(600, 1 / 6), 100);
  for (const exp of ["coin", "die", "dice2", "spinner"]) {
    const sp = ["red", "red", "blue", "green", "yellow"];
    const probs = P.probs(exp, sp);
    const small = P.run(exp, 20, makeRng(11), sp), big = P.run(exp, 200000, makeRng(11), sp);
    assert.equal(sum(small), 20); assert.equal(sum(big), 200000);
    assert.ok(P.maxDeviation(big, probs) < 0.01, `${exp}: 200000 seeded trials within 1 point (${P.maxDeviation(big, probs)})`);
    // the gap generally shrinks: averaged over seeds, 10000-trial runs beat 50-trial runs
    let gs = 0, gb = 0;
    for (let seed = 1; seed <= 20; seed++) { gs += P.maxDeviation(P.run(exp, 50, makeRng(seed), sp), probs); gb += P.maxDeviation(P.run(exp, 10000, makeRng(seed), sp), probs); }
    assert.ok(gb < gs / 4, `${exp}: law of large numbers`);
  }
  // runs are deterministic for a seed
  assert.deepEqual(P.run("die", 500, makeRng(5)), P.run("die", 500, makeRng(5)));
  for (let seed = 1; seed <= 100; seed++) {
    const [die, two, expct, spin, lln] = MODS["probability-lab"].default.quiz(makeRng(seed));
    assert.equal(die.a.n * 6, die.data.set.length * die.a.d);
    let ways = 0; for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b === two.data.sum) ways++;
    assert.equal(two.a.n * 36, ways * two.a.d);
    assert.equal(expct.a.value, expct.data.n * (expct.data.exp === "coin" ? 1 / 2 : 1 / 6));
    const c = spin.data.sections.filter((x) => x === spin.data.colour).length;
    assert.equal(spin.a.n * spin.data.sections.length, c * spin.a.d);
    assert.match(lln.choices[lln.a.index], /closer to the theoretical/);
  }
});

T("number-line", "jump arithmetic, absolute value, compare, labels, quiz answers", () => {
  const N = M("number-line");
  assert.equal(N.land(-3, [5, -2]), 0);
  assert.equal(N.land(5, [-8]), -3);
  assert.equal(N.expression(-3, [5, -2], "integers"), "−3 + 5 − 2 = 0");
  assert.equal(N.expression(5, [8], "decimals"), "0.5 + 0.8 = 1.3");
  assert.equal(N.expression(3, [2], "fractions", 4), "3/4 + 1/2 = 5/4");
  assert.equal(N.value(13, "decimals"), 1.3);
  assert.equal(N.value(-6, "fractions", 4), -1.5);
  assert.equal(N.label(-10, "decimals"), "−1");
  assert.equal(N.label(4, "fractions", 4), "1");
  assert.equal(N.label(-2, "fractions", 6), "−1/3");
  assert.equal(N.abs(-7), 7);
  assert.equal(N.compare(-2, -7), ">");
  assert.equal(N.compare(-4, 1), "<");
  assert.equal(N.compare(3, 3), "=");
  assert.equal(N.range("fractions", 5), 10);
  const st = N.describe({ mode: "integers", den: 4, start: -3, jumps: [7], size: 7, b: -4 });
  assert.equal(st.pos, 4); assert.equal(st.abs, 4); assert.equal(st.cmp, ">");
  for (let seed = 1; seed <= 100; seed++) {
    const [add, abs, cmp, dec, frac] = MODS["number-line"].default.quiz(makeRng(seed));
    assert.equal(add.a.value, add.data.a + add.data.b);
    assert.equal(abs.a.value, Math.abs(abs.data.a));
    assert.equal(cmp.a.value, cmp.data.a < cmp.data.b ? "<" : cmp.data.a > cmp.data.b ? ">" : "=");
    assert.ok(Math.abs(dec.a.value - (dec.data.k0 + dec.data.j) / 10) < 1e-12);
    assert.equal(frac.a.n * frac.data.d, (frac.data.a + frac.data.b) * frac.a.d);
  }
});

T("map-explorer", "projection, lat/long lookup, scale distance, directions, quiz answers", () => {
  const G = M("map-explorer");
  assert.deepEqual(G.project(0, 0), [360, 180]);
  assert.deepEqual(G.project(90, -180), [0, 0]);
  assert.deepEqual(G.unproject(...G.project(-34, 151)), [-34, 151]);
  assert.equal(G.landAt(10, 20), "Africa");
  assert.equal(G.landAt(-25, 135), "Australia");
  assert.equal(G.landAt(45, -100), "North America");
  assert.equal(G.landAt(-10, -60), "South America");
  assert.equal(G.landAt(50, 90), "Asia");
  assert.equal(G.landAt(48, 10), "Europe");
  assert.equal(G.landAt(0, -30), "ocean");
  assert.equal(G.landAt(-80, 0), "Antarctica");
  // every listed city sits on land in the simplified outlines
  for (const p of G.PLACES) assert.notEqual(G.landAt(p.lat, p.lon), "ocean", p.name);
  for (const t of G.TOWNS) assert.ok(G.inPoly(t.x, t.y, G.ISLAND), t.name + " is on the island");
  assert.deepEqual(G.hemispheres(-34, 151), ["Southern", "Eastern"]);
  assert.deepEqual(G.hemispheres(41, -74), ["Northern", "Western"]);
  assert.equal(G.fmtLat(-34), "34°S"); assert.equal(G.fmtLon(-74), "74°W");
  assert.equal(G.nearestPlace(35, 141).place.name, "Tokyo");
  assert.ok(Math.abs(G.greatCircle(0, 0, 0, 90) - (Math.PI / 2) * 6371) < 1e-6);
  assert.ok(Math.abs(G.greatCircle(0, 0, 90, 0) - (Math.PI / 2) * 6371) < 1e-6);
  assert.equal(G.islandDistance("Harbor Town", "Pine Ridge"), 50); // 30-40-50 triangle
  assert.equal(G.islandDistance("Harbor Town", "Millbrook"), 60);
  assert.equal(G.direction8(G.bearing("Harbor Town", "Millbrook")), "E");
  assert.equal(G.direction8(G.bearing("Harbor Town", "Saltmarsh")), "N");
  assert.equal(G.direction8(G.bearing("Pine Ridge", "Harbor Town")), "SW");
  assert.equal(G.direction8(G.bearing("Harbor Town", "Pine Ridge")), "NE");
  assert.equal(G.scaleDistance(3.5, 20), 70);
  assert.equal(G.wrapLon(185), -175);
  for (let seed = 1; seed <= 100; seed++) {
    const [city, hemi, scale, dir] = MODS["map-explorer"].default.quiz(makeRng(seed));
    assert.equal(city.choices[city.a.index], city.data.name);
    const p = G.PLACES.find((q) => q.name === hemi.data.name);
    assert.equal(hemi.choices[hemi.a.index], `${p.lat > 0 ? "Northern" : "Southern"} and ${p.lon > 0 ? "Eastern" : "Western"}`);
    assert.equal(scale.a.value, scale.data.cm * scale.data.k);
    const A = G.TOWNS.find((t) => t.name === dir.data.a), B = G.TOWNS.find((t) => t.name === dir.data.b);
    const deg = ((Math.atan2(B.x - A.x, B.y - A.y) * 180) / Math.PI + 360) % 360;
    const names = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
    assert.equal(dir.choices[dir.a.index], names[Math.round(deg / 45) % 8]);
  }
});

T("timeline", "ordering with BCE, durations with no year 0, centuries, quiz answers", () => {
  const L = M("timeline");
  assert.equal(L.fmtYear(-776), "776 BCE"); assert.equal(L.fmtYear(1492), "1492 CE");
  assert.equal(L.yearsBetween(-1, 1), 1);          // 1 BCE -> 1 CE is one year
  assert.equal(L.yearsBetween(-44, 79), 122);
  assert.equal(L.yearsBetween(-776, -221), 555);   // both BCE
  assert.equal(L.yearsBetween(1914, 1945), 31);
  assert.equal(L.yearsBetween(1945, 1914), 31);    // symmetric
  assert.equal(L.axis(-1), 0); assert.equal(L.axis(1), 1);
  assert.deepEqual(L.sortIds(["moon", "olympics", "caesar", "pyramid", "rome"]), ["pyramid", "olympics", "caesar", "rome", "moon"]);
  assert.ok(L.isOrdered(["writing", "qin", "vesuvius", "web"]));
  assert.ok(!L.isOrdered(["qin", "olympics"]));     // 221 BCE is after 776 BCE
  assert.equal(L.century(1492), 15); assert.equal(L.century(1900), 19); assert.equal(L.century(1901), 20); assert.equal(L.century(-150), -2);
  const years = L.EVENTS.map((e) => e.year);
  assert.equal(new Set(L.EVENTS.map((e) => e.id)).size, L.EVENTS.length);
  assert.ok(years.every((y) => y !== 0 && Number.isInteger(y)));
  for (let seed = 1; seed <= 100; seed++) {
    const deck = L.makeDeck(makeRng(seed), 5 + (seed % 2));
    assert.equal(new Set(deck).size, deck.length);
    assert.ok(!L.isOrdered(deck), "a new deck is never already solved");
    const [ord, dur, cent, first] = MODS["timeline"].default.quiz(makeRng(seed));
    const picked = ord.a.order.map((i) => ord.data.ids[i]);
    assert.deepEqual(picked, L.sortIds(ord.data.ids));
    const { a, b } = dur.data; // a is BCE (negative)
    assert.equal(dur.a.value, -a + b - 1);
    assert.equal(cent.a.value, Math.ceil(Math.abs(cent.data.year) / 100));
    assert.equal(first.choices[first.a.index], `${Math.max(-first.data.a, -first.data.b)} BCE`);
  }
});

T("sentence-builder", "pattern checker accepts and rejects known sentences", () => {
  const S = M("sentence-builder");
  const good = { "The dog sleeps.": "subject + verb", "Maya kicks the ball!": "subject + verb + object", "I kick the ball.": "subject + verb + object",
    "An owl eats an apple.": "subject + verb + object", "They chased her today.": "subject + verb + object", "The happy children laughed loudly!": "subject + verb",
    "Two dogs run.": "subject + verb", "He found my red kite.": "subject + verb + object" };
  for (const [s, pat] of Object.entries(good)) { const c = S.checkString(s); assert.ok(c.ok, s + " " + c.issues.join("|")); assert.equal(c.pattern, pat, s); }
  const bad = ["the dog sleeps.", "The dog sleeps", "The dogs sleeps.", "He kick the ball.", "Maya kicks.", "The owl sleeps the ball.", "A apple eats.",
    "Dog sleeps.", "These dog runs.", "Her chased they.", "The dog.", "Sleeps the dog.", "The dog sleeps. the", "i kick the ball.", "The dog Sleeps."];
  for (const s of bad) assert.ok(!S.isCorrect(s), "should reject: " + s);
  assert.equal(S.checkString("the dog sleeps.").capital, false);
  assert.equal(S.checkString("The dog sleeps").endMark, false);
  assert.equal(S.posName("happy"), "adjective");
  assert.equal(S.posName("quickly"), "adverb");
  assert.equal(S.posName("kicks"), "verb");
  // random sentences are always correct; quiz answers recomputed
  for (let seed = 1; seed <= 100; seed++) {
    const r = makeRng(seed);
    const t = S.randomSentence(r);
    assert.ok(S.check(t).ok, S.join(t) + " " + S.check(t).issues.join("|"));
    const [which, pos, agree, pat] = MODS["sentence-builder"].default.quiz(makeRng(seed));
    assert.equal(which.choices.filter((c) => S.isCorrect(c)).length, 1, JSON.stringify(which.choices));
    assert.ok(S.isCorrect(which.choices[which.a.index]));
    assert.equal(pos.choices[pos.a.index], S.posName(pos.data.tokens[pos.data.index]));
    const sent = `${agree.data.subj.join(" ")} ${agree.choices[agree.a.index]} loudly.`;
    assert.ok(S.isCorrect(sent), sent);
    assert.equal(pat.choices[pat.a.index], S.check(pat.data.tokens).pattern);
  }
});

T("coding-sandbox", "interpreter, walls, BFS-solvable levels and bundled solutions", () => {
  const C = M("coding-sandbox");
  const b = (t, n) => (n ? { t, n } : { t });
  // straight line: 4 moves reach the goal, 3 stop short, 5 never needed (stops at goal)
  assert.equal(C.run(0, [b("repeat", 4), b("move"), b("end")]).result, "goal");
  assert.equal(C.run(0, [b("repeat", 3), b("move"), b("end")]).result, "stopped");
  assert.equal(C.run(0, [b("repeat", 9), b("move"), b("end")]).result, "goal");
  // walls and grid edge
  assert.equal(C.run(1, [b("move"), b("move"), b("move")]).result, "crash");
  assert.equal(C.run(0, [b("left"), b("move")]).result, "crash");
  const crash = C.run(1, [b("move"), b("move"), b("move")]);
  assert.equal(crash.moves, 2); assert.equal(crash.trace[crash.trace.length - 1].ev, "crash"); assert.equal(crash.trace[crash.trace.length - 1].pc, 2);
  // compile errors and runaway loops
  assert.equal(C.run(0, [b("end")]).result, "error");
  assert.equal(C.run(0, [b("repeat", 2), b("move")]).result, "error");
  assert.equal(C.run(0, [b("until"), b("left"), b("end")]).result, "timeout");
  // turning
  assert.equal(C.turnRight(3), 0); assert.equal(C.turnLeft(0), 3);
  assert.deepEqual(C.runOpen([b("move"), b("right"), b("move"), b("move")]), { x: 1, y: 2, dir: 2, moves: 3 });
  // every level: BFS finds a path, replaying the BFS path reaches the goal, and the bundled solution reaches it within the 3-star budget
  C.LEVELS.forEach((L, i) => {
    const path = C.bfs(i);
    assert.ok(path && path.length > 0, `level ${i} unsolvable`);
    assert.equal(C.run(i, path.map((t) => b(t))).result, "goal", `level ${i} BFS replay`);
    const res = C.run(i, L.solution);
    assert.equal(res.result, "goal", `level ${i} solution`);
    assert.ok(L.solution.length <= L.best);
    assert.equal(C.stars(i, L.solution.length), 3);
    assert.ok(res.moves >= path.filter((t) => t === "move").length, "solution cannot beat the shortest path's moves");
  });
  // quiz answers recomputed
  for (let seed = 1; seed <= 100; seed++) {
    const [dir, cnt, fix, wall] = MODS["coding-sandbox"].default.quiz(makeRng(seed));
    let d = dir.data.start; for (const x of dir.data.program) d = x.t === "left" ? (d + 3) % 4 : x.t === "right" ? (d + 1) % 4 : d;
    assert.equal(dir.choices[dir.a.index], C.DIR_NAME[d]);
    assert.equal(cnt.a.value, cnt.data.a * cnt.data.b * cnt.data.inner);
    assert.equal(fix.a.value, fix.data.d); assert.equal(fix.data.check, "goal");
    assert.equal(wall.a.value, wall.data.k);
  }
});

T("music-keyboard", "equal temperament, scales, chords, intervals, tempo", () => {
  const K = M("music-keyboard");
  assert.equal(K.freq(69), 440);
  assert.equal(K.freq(81), 880);
  assert.equal(K.freq(57), 220);
  assert.ok(Math.abs(K.freq(60) - 261.6256) < 0.001);
  assert.ok(Math.abs(K.freq(61) / K.freq(60) - Math.pow(2, 1 / 12)) < 1e-12);
  assert.equal(K.midiOf("A4"), 69); assert.equal(K.midiOf("C4"), 60); assert.equal(K.midiOf("Bb3"), 58); assert.equal(K.name(61), "C#4");
  assert.deepEqual(K.scale(60, "major"), [60, 62, 64, 65, 67, 69, 71, 72]);
  assert.deepEqual(K.scale(57, "natural minor"), [57, 59, 60, 62, 64, 65, 67, 69]);
  assert.deepEqual(K.spell("F", "major"), ["F", "G", "A", "Bb", "C", "D", "E"]);
  assert.deepEqual(K.spell("D", "major"), ["D", "E", "F#", "G", "A", "B", "C#"]);
  assert.deepEqual(K.spell("Eb", "major"), ["Eb", "F", "G", "Ab", "Bb", "C", "D"]);
  assert.deepEqual(K.spell("A", "minor", true), ["A", "C", "E"]);
  assert.deepEqual(K.spell("E", "major", true), ["E", "G#", "B"]);
  assert.deepEqual(K.chord(60, "dominant 7th"), [60, 64, 67, 70]);
  assert.equal(K.chordType([60, 64, 67]), "major");
  assert.equal(K.chordType([64, 67, 72]), "major"); // first inversion
  assert.equal(K.chordType([57, 60, 64]), "minor");
  assert.equal(K.chordType([59, 62, 65]), "diminished");
  assert.equal(K.chordType([60, 62, 64]), null);
  assert.equal(K.intervalName(60, 67), "perfect 5th"); assert.equal(K.intervalName(60, 72), "octave"); assert.equal(K.intervalName(60, 66), "tritone");
  assert.ok(K.isScale([62, 64, 66, 67, 69, 71, 73, 74], "major")); assert.ok(!K.isScale([60, 62, 63, 65, 67, 69, 71, 72], "major"));
  assert.equal(Math.round(K.tapBpm([0, 500, 1000, 1500])), 120);
  assert.equal(K.tapBpm([0]), null);
  for (let seed = 1; seed <= 100; seed++) {
    const [oct, chord, iv, deg] = MODS["music-keyboard"].default.quiz(makeRng(seed));
    assert.equal(oct.a.value, 440 * 2 ** oct.data.k);
    const want = K.spell(chord.data.root, chord.data.type, true).map(K.pretty).join(" – ");
    assert.equal(chord.choices[chord.a.index], want);
    assert.equal(iv.choices[iv.a.index], K.INTERVALS[iv.data.hi - iv.data.lo]);
    // independent major-scale check: semitone of the chosen degree from the root
    const sc = K.spell(deg.data.root, "major");
    const pc = (n) => ((({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 })[n[0]] + (n.slice(1) === "#" ? 1 : n.slice(1) === "b" ? -1 : 0)) % 12 + 12) % 12;
    assert.equal((pc(sc[deg.data.deg - 1]) - pc(deg.data.root) + 12) % 12, [0, 2, 4, 5, 7, 9, 11][deg.data.deg - 1]);
    assert.equal(deg.choices[deg.a.index], K.pretty(sc[deg.data.deg - 1]));
  }
});

T("color-mixer", "light and paint mixing tables, wheel harmonies", () => {
  const X = M("color-mixer");
  assert.deepEqual(X.addLight([255, 0, 0], [0, 255, 0]), [255, 255, 0]);
  assert.deepEqual(X.addLight([255, 0, 0], [0, 255, 0], [0, 0, 255]), [255, 255, 255]);
  const L = { "255,255,0": "yellow", "0,255,255": "cyan", "255,0,255": "magenta", "255,255,255": "white", "0,0,0": "black", "255,0,0": "red" };
  for (const [k, v] of Object.entries(L)) assert.equal(X.lightName(...k.split(",").map(Number)), v);
  assert.equal(X.hex([255, 128, 0]), "#ff8000");
  const P = [[{ red: 1, yellow: 1 }, "orange"], [{ yellow: 2, blue: 2 }, "green"], [{ red: 1, blue: 1 }, "violet"], [{ red: 1, yellow: 1, blue: 1 }, "brown"],
    [{ red: 2, yellow: 1 }, "red-orange"], [{ yellow: 1, blue: 2 }, "blue-green"], [{ yellow: 2, blue: 1 }, "yellow-green"], [{ red: 1, blue: 3 }, "blue-violet"],
    [{ red: 1, white: 1 }, "light red"], [{ blue: 1, black: 1 }, "dark blue"], [{ white: 1, black: 1 }, "grey"], [{}, "empty"]];
  for (const [d, n] of P) assert.equal(X.paintName(d), n, JSON.stringify(d));
  // RYB cube corners
  assert.deepEqual(X.rybToRgb(1, 0, 0), [255, 0, 0]);
  assert.deepEqual(X.rybToRgb(0, 1, 0), [255, 255, 0]);
  assert.deepEqual(X.rybToRgb(1, 1, 0), [255, 128, 0]);
  assert.deepEqual(X.rybToRgb(0, 0, 0), [255, 255, 255]);
  const green = X.mixPaint({ yellow: 1, blue: 1 }); assert.ok(green[1] > green[0] && green[1] > green[2], "yellow+blue paint looks green");
  const tint = X.mixPaint({ red: 1, white: 1 }); assert.ok(tint[1] > 100 && tint[0] === 255, "tint is lighter");
  assert.deepEqual(X.mixPaint({ black: 2 }), [0, 0, 0]);
  assert.equal(X.WHEEL[X.complement(X.WHEEL.indexOf("blue"))], "orange");
  assert.equal(X.WHEEL[X.complement(X.WHEEL.indexOf("red"))], "green");
  assert.deepEqual(X.harmony(0, "triadic").map((i) => X.WHEEL[i]), ["red", "yellow", "blue"]);
  assert.deepEqual(X.harmony(0, "analogous").map((i) => X.WHEEL[i]), ["red-violet", "red", "red-orange"]);
  assert.deepEqual(X.harmony(4, "split-complementary").map((i) => X.WHEEL[i]), ["yellow", "blue-violet", "red-violet"]);
  for (let seed = 1; seed <= 100; seed++) {
    const [light, paint, comp, tri] = MODS["color-mixer"].default.quiz(makeRng(seed));
    const c = light.data.combo, rgb = [c.includes("r") ? 255 : 0, c.includes("g") ? 255 : 0, c.includes("b") ? 255 : 0];
    assert.equal(light.choices[light.a.index], X.lightName(...rgb));
    assert.equal(paint.choices[paint.a.index], X.PAINT_TABLE[["red", "yellow", "blue"].filter((k) => paint.data.drops[k]).join("+")]);
    assert.equal(comp.choices[comp.a.index], X.WHEEL[(comp.data.base + 6) % 12]);
    assert.equal(tri.choices[tri.a.index], [4, 8].map((o) => X.WHEEL[(tri.data.base + o) % 12]).join(" and "));
  }
});

T("budget-sim", "month-by-month balances add up; interest; determinism", () => {
  const B = M("budget-sim");
  const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);
  // hand-computed interest
  assert.equal(B.interest(1200, 0.22), 22);          // 1200 * 0.22 / 12
  assert.equal(B.interest(2400, 0.045), 9);          // 2400 * 0.045 / 12
  assert.equal(B.interest(1000, 0.06), 5);
  assert.equal(B.minPayment(1200), 36);               // 3%
  assert.equal(B.minPayment(500), 25);                // floor of 25
  assert.equal(B.minPayment(10), 10);
  assert.deepEqual(B.split503020(3200), { needs: 1600, wants: 960, savings: 640 });
  assert.equal(B.needsOf({ housing: "shared", food: "cook" }), 1500);
  // a first month by hand (seed chosen so month 1 has no surprise)
  let seed = 1; while (B.eventFor(seed, 1)) seed++;
  let s = B.initial(seed);
  s = B.step(s);
  const r1 = s.history[0];
  assert.equal(r1.di, 22); assert.equal(r1.si, 0);
  // cash: 400 + 3200 - 1900 - 300 = 1400; save 100 -> 1300; min pay on 1222 = 36.66 -> 1263.34
  assert.equal(r1.saved, 100); assert.equal(r1.paid, 36.66);
  assert.equal(s.cash, 1263.34); assert.equal(s.savings, 100); assert.equal(s.debt, 1185.34);
  // many seeded runs with varied choices: every month's parts add up
  for (let sd = 1; sd <= 60; sd++) {
    const r = makeRng(sd);
    let st = B.initial(sd);
    for (let m = 0; m < 12; m++) {
      st.choices = { housing: r.pick(["shared", "studio", "apartment"]), food: r.pick(["cook", "mix", "takeout"]), fun: r.int(0, 16) * 50, save: r.int(0, 30) * 50, pay: r.int(0, 24) * 50 };
      const before = B.netWorth(st), prev = st;
      st = B.step(st);
      const rec = st.history[m];
      assert.equal(rec.month, m + 1);
      near(B.netWorth(st) - before, rec.income - rec.needs - rec.wants + rec.eventAmt + rec.si - rec.di, `net worth sd${sd} m${m + 1}`);
      near(st.cash, prev.cash + rec.income - rec.needs - rec.wants + rec.eventAmt - rec.saved - rec.paid + rec.withdrawn + rec.borrowed, `cash sd${sd} m${m + 1}`);
      near(st.savings, prev.savings + rec.si + rec.saved - rec.withdrawn, `savings sd${sd} m${m + 1}`);
      near(st.debt, prev.debt + rec.di - rec.paid + rec.borrowed, `debt sd${sd} m${m + 1}`);
      assert.equal(rec.si, B.interest(prev.savings, 0.045));
      assert.equal(rec.di, B.interest(prev.debt, 0.22));
      assert.ok(st.cash >= 0 && st.savings >= 0 && st.debt >= 0);
      const ev = B.eventFor(sd, m + 1);
      assert.equal(rec.eventAmt, ev ? ev.amt : 0);
    }
    assert.equal(st.month, 12);
    assert.equal(B.step(st), st, "no 13th month");
  }
  // deterministic: same seed + same choices -> same year
  const run = (sd) => { let st = B.initial(sd); for (let m = 0; m < 12; m++) st = B.step(st); return JSON.stringify(st); };
  assert.equal(run(7), run(7));
  assert.notEqual(run(7), run(8));
  // quiz answers recomputed
  for (let sd = 1; sd <= 100; sd++) {
    const [p1, p2, p3, p4, p5] = MODS["budget-sim"].default.quiz(makeRng(sd));
    assert.equal(p1.a.value, p1.data.income * { needs: 0.5, wants: 0.3, savings: 0.2 }[p1.data.which]);
    near(p2.a.value, Math.round(p2.data.bal * p2.data.rate / 1200 * 100) / 100, "interest quiz");
    const d = p3.data; assert.equal(p3.a.value, d.income - d.rent - d.food - d.bills - d.fun); assert.ok(p3.a.value > 0);
    assert.equal(p4.a.value, Math.ceil(p4.data.goal / p4.data.save));
    assert.ok(p4.a.value * p4.data.save >= p4.data.goal && (p4.a.value - 1) * p4.data.save < p4.data.goal);
    assert.equal(p5.choices[p5.a.index], p5.data.kind === "need" ? "A need" : "A want");
  }
});

T("budget-sim", "life stages, 50/30/20 comparison, emergency fund, debt payoff by amortisation", () => {
  const B = M("budget-sim");
  const near = (a, b, msg, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${msg}: ${a} vs ${b}`);
  assert.deepEqual(B.STAGE_IDS.slice().sort(), ["family", "first", "teen"]);
  // the original scenario is unchanged and is the default
  assert.deepEqual(B.initial(5), B.initial(5, "first"));
  for (let m = 1; m <= 12; m++) assert.deepEqual(B.eventFor(9, m), B.eventFor(9, m, "first"));
  // needs per stage, by hand
  assert.equal(B.needsOf({ housing: "bus", food: "mix" }, "teen"), 35 + 60 + 25);
  assert.equal(B.needsOf({ housing: "apt2", food: "cook" }, "family"), 1700 + 900 + 800);
  assert.equal(B.needsOf({ housing: "apt2", food: "cook" }, "family"), B.STAGES.family.income * 0.5, "family can just meet the 50% guide");
  // a teen's first month by hand (seed chosen so month 1 has no surprise): parent loan has no interest
  let seed = 1; while (B.eventFor(seed, 1, "teen")) seed++;
  let t = B.step(B.initial(seed, "teen"));
  const r1 = t.history[0];
  assert.equal(r1.di, 0); assert.equal(r1.income, 420);
  // cash 60 + 420 - 120 needs - 100 wants = 260; save 20 -> 240; min payment max(25, 3% of 150) = 25 -> 215
  assert.equal(t.cash, 215); assert.equal(t.savings, 20); assert.equal(t.debt, 125);
  // every stage: the parts of each month add up
  for (const stage of B.STAGE_IDS) for (let sd = 1; sd <= 25; sd++) {
    const r = makeRng(sd * 3), T0 = B.STAGES[stage];
    let st = B.initial(sd, stage);
    for (let m = 0; m < 12; m++) {
      st.choices = { housing: r.pick(Object.keys(T0.housing)), food: r.pick(Object.keys(T0.food)), fun: r.int(0, T0.max.fun / T0.step) * T0.step, save: r.int(0, T0.max.save / T0.step) * T0.step, pay: r.int(0, T0.max.pay / T0.step) * T0.step };
      const before = B.netWorth(st), prev = st;
      st = B.step(st);
      const rec = st.history[m];
      near(B.netWorth(st) - before, rec.income - rec.needs - rec.wants + rec.eventAmt + rec.si - rec.di, `${stage} net worth sd${sd} m${m + 1}`);
      assert.equal(rec.si, Math.round(prev.savings * T0.saveAPR / 12 * 100) / 100);
      assert.equal(rec.di, Math.round(prev.debt * T0.debtAPR / 12 * 100) / 100);
      assert.equal(rec.needs, T0.housing[st.choices.housing] + T0.food[st.choices.food] + T0.bills);
      assert.ok(st.cash >= 0 && st.savings >= 0 && st.debt >= 0);
      const ev = B.eventFor(sd, m + 1, stage); assert.equal(rec.eventAmt, ev ? ev.amt : 0);
      if (ev) assert.ok(T0.events.includes(ev));
    }
    const d = B.describe(st);
    assert.equal(d.stage, stage); assert.equal(d.income, T0.income); assert.equal(d.goal, T0.goal);
    near(d.efMonths, Math.round(st.savings / d.needs * 100) / 100, "efMonths", 1e-9);
  }
  // 50/30/20 comparison
  const cmp = B.compare503020(3200, 1500, 1100, 600);
  assert.deepEqual(cmp.map((r) => [r.key, r.guide, r.guidePct]), [["needs", 1600, 50], ["wants", 960, 30], ["savings", 640, 20]]);
  assert.deepEqual(cmp.map((r) => r.diff), [-100, 140, -40]);
  near(cmp[0].pct, 1500 / 3200 * 100, "needs %", 0.006);
  // emergency fund: months of needs covered
  assert.equal(B.emergencyMonths(3600, 1200), 3); assert.equal(B.emergencyMonths(500, 0), 0);
  // single loan: months from the amortisation formula n = -ln(1 - rB/P) / ln(1 + r), rounded up
  const nIndep = (Bal, apr, P) => { const r = apr / 12; return Math.ceil(-Math.log(1 - r * Bal / P) / Math.log(1 + r) - 1e-9); };
  assert.equal(B.amortMonths(1000, 0.12, 100), 11);                       // 10.59 -> 11
  assert.equal(B.amortMonths(5000, 0.18, 200), nIndep(5000, 0.18, 200));  // 32 months
  assert.equal(B.amortMonths(5000, 0.18, 200), 32);
  assert.equal(B.amortMonths(1200, 0, 100), 12);
  assert.equal(B.amortMonths(1000, 0.24, 20), Infinity, "payment equal to the monthly interest never pays it off");
  for (const [Bal, apr, P] of [[1000, 0.12, 100], [5000, 0.18, 200], [2400, 0.24, 150], [800, 0.07, 75], [12000, 0.05, 400]]) {
    const r = apr / 12, n = nIndep(Bal, apr, P);
    // balance after k payments: B(1+r)^k - P((1+r)^k - 1)/r; the last payment clears what is left plus its interest
    const left = Bal * (1 + r) ** (n - 1) - P * ((1 + r) ** (n - 1) - 1) / r;
    const interest = (n - 1) * P + left * (1 + r) - Bal;
    const res = B.payoff([{ balance: Bal, apr, min: P }], P);
    assert.equal(res.months, n, `${Bal}@${apr}`); near(res.interest, Math.round(interest * 100) / 100, `${Bal}@${apr} interest`, 0.011);
    assert.equal(B.payoff([{ balance: Bal, apr, min: 25 }], P, "snowball").months, n, "extra above the minimum counts too");
  }
  // several debts: an independent month-by-month simulation of both methods
  const sim = (debts, budget, method) => {
    const b = debts.map((d) => d.balance); let months = 0, interest = 0;
    const order = [];
    while (b.some((x) => x > 1e-9) && months < 600) {
      months++;
      b.forEach((x, i) => { if (x > 1e-9) { const it = x * debts[i].apr / 12; b[i] += it; interest += it; } });
      let cash = budget;
      b.forEach((x, i) => { if (x > 1e-9) { const p = Math.min(debts[i].min, b[i]); b[i] -= p; cash -= p; } });
      for (;;) {
        const live = b.map((x, i) => i).filter((i) => b[i] > 1e-9);
        if (!live.length || cash <= 1e-9) break;
        live.sort((i, j) => method === "snowball" ? b[i] - b[j] || debts[j].apr - debts[i].apr || i - j : debts[j].apr - debts[i].apr || b[i] - b[j] || i - j);
        const p = Math.min(cash, b[live[0]]); b[live[0]] -= p; cash -= p;
      }
      b.forEach((x, i) => { if (x <= 1e-9 && !order.includes(i)) { b[i] = 0; order.push(i); } });
    }
    return { months, interest: Math.round(interest * 100) / 100, order };
  };
  const D = B.DEFAULT_DEBTS;
  for (const method of ["avalanche", "snowball"]) {
    const got = B.payoff(D, 450, method), want = sim(D, 450, method);
    assert.equal(got.months, want.months); near(got.interest, want.interest, method, 0.011);
    assert.deepEqual(got.order, want.order.map((i) => D[i].name));
  }
  assert.deepEqual(B.payoff(D, 450, "avalanche").order, ["Credit card", "Store card", "Car loan"], "avalanche: 24% card first");
  assert.equal(B.payoff(D, 450, "snowball").order[0], "Store card", "snowball: smallest balance first");
  assert.ok(B.payoff(D, 450, "avalanche").interest < B.payoff(D, 450, "snowball").interest);
  const rr = makeRng(2024);
  for (let k = 0; k < 150; k++) {
    const debts = Array.from({ length: rr.int(2, 4) }, () => { const bal = rr.int(2, 60) * 100; return { balance: bal, apr: rr.int(0, 30) / 100, min: Math.max(25, Math.round(bal * 0.03)) }; });
    const budget = debts.reduce((s, d) => s + d.min, 0) + rr.int(0, 20) * 25;
    const a = B.payoff(debts, budget, "avalanche"), sn = B.payoff(debts, budget, "snowball");
    const wa = sim(debts, budget, "avalanche");
    if (!a.feasible) { assert.ok(wa.months >= 600 || a.reason === "never"); continue; }
    assert.equal(a.months, wa.months); near(a.interest, wa.interest, "random avalanche", 0.011);
    assert.ok(a.interest <= sn.interest + 0.011, "avalanche never pays more interest than snowball");
  }
  assert.deepEqual(B.payoff(D, 200, "avalanche"), { feasible: false, reason: "budget", minSum: 257 });
  assert.equal(B.payoff([{ balance: 10000, apr: 0.3, min: 250 }], 250).reason, "never");
});

T("typing-trainer", "WPM, accuracy, fingers, comparing", () => {
  const Y = M("typing-trainer");
  assert.equal(Y.wpm(250, 60000), 50);       // 250 chars = 50 words in 1 minute
  assert.equal(Y.wpm(100, 30000), 40);       // 20 words in half a minute
  assert.equal(Y.wpm(0, 0), 0);
  assert.equal(Y.netWpm(250, 5, 60000), 45);
  assert.equal(Y.netWpm(10, 9, 60000), 0);
  assert.equal(Y.accuracy(95, 100), 95);
  assert.equal(Y.accuracy(47, 50), 94);
  assert.equal(Y.accuracy(0, 0), 100);
  assert.equal(Y.fingerFor("f"), "Left index");
  assert.equal(Y.fingerFor("J"), "Right index");
  assert.equal(Y.fingerFor("a"), "Left pinky");
  assert.equal(Y.fingerFor(";"), "Right pinky");
  assert.equal(Y.fingerFor("e"), "Left middle");
  assert.equal(Y.fingerFor("o"), "Right ring");
  assert.equal(Y.fingerFor(" "), "Thumb");
  assert.equal(Y.fingerFor("?"), "Right pinky");
  // every character in every phrase has a finger
  for (const L of Y.LEVELS) for (const p of L.phrases) for (const ch of p) assert.ok(Y.fingerFor(ch), `no finger for "${ch}" in "${p}"`);
  assert.deepEqual(Y.compare("cat", "cax"), { correct: 2, wrong: 1, next: 3, done: false });
  assert.deepEqual(Y.compare("cat", "cat"), { correct: 3, wrong: 0, next: 3, done: true });
  assert.deepEqual(Y.compare("cat", ""), { correct: 0, wrong: 0, next: 0, done: false });
  for (let sd = 1; sd <= 100; sd++) {
    const [w, a, f, hr] = MODS["typing-trainer"].default.quiz(makeRng(sd));
    assert.equal(w.a.value, (w.data.chars / 5) / (w.data.sec / 60));
    assert.ok(Number.isInteger(w.a.value));
    assert.equal(a.a.value, Math.round((a.data.total - a.data.m) / a.data.total * 10000) / 100);
    assert.equal(f.choices[f.a.index], Y.fingerFor(f.data.key));
    assert.equal(hr.choices[hr.a.index], hr.data.hand === "left" ? "A S D F" : "J K L ;");
  }
});

T("typing-trainer", "progressive levels, pass rules, unlocks, heat-map and saved progress", () => {
  const Y = M("typing-trainer");
  assert.deepEqual(Y.LEVELS.map((L) => L.id), ["home", "top", "bottom", "numbers", "caps", "punct", "common", "words", "para"]);
  // drills only use keys taught so far (cumulative), until the free-text levels
  const allowed = ["asdfghjkl; ", "qwertyuiop", "zxcvbnm,./", "1234567890", "ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
  let pool = "";
  Y.LEVELS.slice(0, 5).forEach((L, i) => { pool += allowed[i]; for (const p of L.phrases) for (const ch of p) assert.ok(pool.includes(ch), `${L.id}: "${ch}" in "${p}" not taught yet`); });
  assert.ok(Y.LEVELS[5].phrases.every((p) => /[.,;:'"?!()-]/.test(p)), "punctuation drills use punctuation");
  assert.ok(Y.LEVELS[4].phrases.every((p) => /[A-Z]/.test(p)), "capital drills use capitals");
  for (const L of Y.LEVELS) {
    assert.ok(L.phrases.length >= 4, L.id + " drills");
    assert.ok(L.pass.acc >= 95 && L.pass.wpm > 0, L.id + " pass rule");
  }
  for (let i = 1; i < Y.LEVELS.length; i++) assert.ok(Y.LEVELS[i].pass.wpm >= Y.LEVELS[i - 1].pass.wpm, "speed targets never drop");
  const para = Y.LEVELS.find((L) => L.id === "para");
  assert.equal(para.timed, 60); assert.ok(para.phrases.every((p) => p.length >= 200));
  // a full minute of typing: WPM = correct characters / 5
  assert.equal(Y.wpm(150, 60000), 30);
  // pass rule needs both targets
  assert.equal(Y.passes("home", 10, 95), true);
  assert.equal(Y.passes("home", 9.9, 100), false);
  assert.equal(Y.passes("home", 40, 94), false);
  assert.equal(Y.passes(8, 25, 96), true); assert.equal(Y.passes("para", 24, 99), false);
  // unlocking
  assert.deepEqual(Y.unlocked([]), [0]);
  assert.deepEqual(Y.unlocked(["home"]), [0, 1]);
  assert.deepEqual(Y.unlocked(["home", "top", "numbers"]), [0, 1, 2, 4]);
  assert.equal(Y.unlocked(Y.LEVELS.map((L) => L.id)).length, Y.LEVELS.length);
  // heat-map: counted on the key that should have been pressed
  let h = { tries: {}, errs: {} };
  h = Y.recordKey(h, "a", "a"); h = Y.recordKey(h, "a", "s"); h = Y.recordKey(h, "A", "A"); h = Y.recordKey(h, "?", "/");
  h = Y.recordKey(h, " ", " "); h = Y.recordKey(h, "j", "k"); h = Y.recordKey(h, "j", "j"); h = Y.recordKey(h, "j", "h");
  assert.deepEqual(h.tries, { a: 3, "/": 1, " ": 1, j: 3 });
  assert.deepEqual(h.errs, { a: 1, "/": 1, j: 2 });
  assert.equal(Y.errorRate(h, "j"), 2 / 3); assert.equal(Y.errorRate(h, "q"), 0);
  assert.deepEqual(Y.weakestKeys(h), ["j", "a"], "keys tried fewer than 3 times are ignored");
  assert.deepEqual(Y.weakestKeys(h, 3, 1), ["/", "j", "a"]);
  assert.equal(Y.baseKey("Q"), "q"); assert.equal(Y.baseKey('"'), "'");
  // saved progress (fake storage)
  assert.ok(Y.STORAGE_KEY.startsWith("freearithmetic."));
  const mem = {}; const store = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  assert.deepEqual(Y.loadProgress(store), { passed: [], heat: { tries: {}, errs: {} } });
  assert.equal(Y.saveProgress(store, { passed: ["home", "top"], heat: h }), true);
  assert.deepEqual(Y.loadProgress(store), { passed: ["home", "top"], heat: h });
  mem[Y.STORAGE_KEY] = "{not json";
  assert.deepEqual(Y.loadProgress(store).passed, []);
  mem[Y.STORAGE_KEY] = JSON.stringify({ passed: ["home", "bogus"] });
  assert.deepEqual(Y.loadProgress(store).passed, ["home"]);
  const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  assert.deepEqual(Y.loadProgress(broken).passed, []); assert.equal(Y.saveProgress(broken, { passed: [] }), false);
  assert.deepEqual(Y.loadProgress(null).passed, []);
  // describe: timed level shows the clock; challenge 6 needs a pass
  const st = Y.initial(); st.level = 8; st.ms = 15500;
  const d = Y.describe(st);
  assert.equal(d.level, "para"); assert.equal(d.timed, 60); assert.equal(d.timeLeft, 45);
  const sim = MODS["typing-trainer"].default;
  assert.equal(sim.challenges.length, 6);
  assert.equal(sim.challenges[5].check({ ...Y.initialState(), passed: ["home"] }), true);
  assert.equal(sim.challenges[2].check({ ...Y.initialState(), levelsDone: ["words"] }), true, "old challenge still uses the 'words' level id");
});

T("market-sim", "equilibrium, shortage and surplus, shifts", () => {
  const K = M("market-sim");
  // Qd = 100 - 2P, Qs = 10 + P  ->  P* = 30, Q* = 40
  assert.deepEqual(K.equilibrium({ a: 100, b: 2 }, { c: 10, d: 1 }), { p: 30, q: 40 });
  // Qd = 120 - 3P, Qs = 2P  ->  P* = 24, Q* = 48
  assert.deepEqual(K.equilibrium({ a: 120, b: 3 }, { c: 0, d: 2 }), { p: 24, q: 48 });
  const D = { a: 100, b: 2 }, S = { c: 10, d: 1 };
  assert.deepEqual(K.atPrice(20, D, S), { qd: 60, qs: 30, gap: 30, status: "shortage", sold: 30 });
  assert.deepEqual(K.atPrice(40, D, S), { qd: 20, qs: 50, gap: 30, status: "surplus", sold: 20 });
  assert.equal(K.atPrice(30, D, S).status, "equilibrium");
  assert.equal(K.demandQ(60, D), 0);       // never negative
  assert.equal(K.effectText(K.shiftEffect(D, S, "demand", 1)), "Price rises, quantity rises");
  assert.equal(K.effectText(K.shiftEffect(D, S, "demand", -1)), "Price falls, quantity falls");
  assert.equal(K.effectText(K.shiftEffect(D, S, "supply", 1)), "Price falls, quantity rises");
  assert.equal(K.effectText(K.shiftEffect(D, S, "supply", -1)), "Price rises, quantity falls");
  const st = K.initialState();
  assert.equal(st.eqPrice, 30); assert.equal(st.status, "shortage"); assert.equal(st.gap, 30);
  for (let sd = 1; sd <= 100; sd++) {
    const [p1, p2, p3, p4] = MODS["market-sim"].default.quiz(makeRng(sd));
    const { D: d1, S: s1 } = p1.data;
    // independent check: quantities match at the answer price
    assert.equal(d1.a - d1.b * p1.a.value, s1.c + s1.d * p1.a.value);
    assert.equal(p2.a.value, p2.data.D.a - p2.data.D.b * p2.data.p);
    const { D: d3, S: s3, p } = p3.data, qd = d3.a - d3.b * p, qs = s3.c + s3.d * p;
    assert.ok(qd >= 0 && qs >= 0 && qd !== qs);
    assert.equal(p3.choices[p3.a.index], qd > qs ? `A shortage of ${qd - qs} units` : `A surplus of ${qs - qd} units`);
    const want = { "demand:1": "Price rises, quantity rises", "demand:-1": "Price falls, quantity falls", "supply:1": "Price falls, quantity rises", "supply:-1": "Price rises, quantity falls" }[p4.data.which + ":" + p4.data.dir];
    assert.equal(p4.choices[p4.a.index], want);
  }
});

