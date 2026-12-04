// Tests for subjects/social (Social studies). Run from the app folder:  node --test "tests/social.test.mjs"
// Every answer is recomputed here from problem.data with independent code (bank lookups, map geometry,
// BCE/CE arithmetic with no year 0, supply/demand rules, economics formulas, voting methods).
import test from "node:test";
import assert from "node:assert/strict";
import { SUBJECT, GENERATORS as ALL_GENERATORS, SKILLS as ALL_SKILLS, VISUALS } from "../subjects/social/index.js";
import { GENERATORS as MORE_GENERATORS, SKILLS as MORE_SKILLS } from "../subjects/social/more.js";
// The expansion (more.js) has its own test file: tests/social-more.test.mjs.
const MORE_IDS = new Set(MORE_SKILLS.map((s) => s.id));
const SKILLS = ALL_SKILLS.filter((s) => !MORE_IDS.has(s.id));
const GENERATORS = Object.fromEntries(Object.entries(ALL_GENERATORS).filter(([k]) => !(k in MORE_GENERATORS)));
import { FACTS, CLASSIFY } from "../subjects/social/gen-facts.js";
import { CONTINENTS, OCEANS, REGIONS6, COUNTRIES, STATES, US_REGIONS, ELECTORAL, CITIES, TZ_CITIES, US_ZONES } from "../subjects/social/banks-geo.js";
import { EVENTS, ERA_NAMES, SEQUENCES, AMENDMENTS, BILL_STEPS, SD_EVENTS } from "../subjects/social/banks-time.js";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const SEEDS = 100;
const LEVELS = [1, 2, 3, 4, 5];
const BUILTIN = new Set(["objects", "tenframe", "dice", "fingers", "clock", "coins", "base10", "numberline", "fracbar", "fraccircle",
  "array", "areamodel", "grid", "shape", "shapes", "polygon", "rect", "circle", "solid", "angle", "lines", "righttri", "plane", "bars",
  "pictograph", "lineplot", "linegraph", "histogram", "boxplot", "scatter", "pie", "table", "tally", "spinner", "venn", "pattern",
  "ruler", "scale", "thermometer", "cup", "tree", "graph", "unitcircle", "vectors", "transform"]);
const ANSWER_KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);
const BAD = /NaN|undefined|\[object|Infinity/;
const dollarsBalanced = (s) => (s.replace(/\\\$/g, "").match(/\$/g) || []).length % 2 === 0;

/* ------------------------------------------------------- independent helpers */
const r2 = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
const sum = (a) => a.reduce((s, x) => s + x, 0);
const ord = (n) => { const t = n % 100; return n + (t >= 11 && t <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"); };
// Years elapsed between year a and later year b (negative = BCE). There is no year 0.
const spanYears = (a, b) => (a < 0 && b > 0 ? b - a - 1 : b - a);
const century = (y) => Math.floor((Math.abs(y) - 1) / 100) + 1;
const COLS = "ABCDEFGH";
function direction(A, B) { // row 0 is the north edge of the map
  const ns = B.r < A.r ? "north" : B.r > A.r ? "south" : "";
  const ew = B.c > A.c ? "east" : B.c < A.c ? "west" : "";
  return ns + ew;
}
const COMPASS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
const turn = (dir, deg) => COMPASS[(((COMPASS.indexOf(dir) + deg / 45) % 8) + 8) % 8];
const latL = (v) => (v === 0 ? "0°" : `${Math.abs(v)}°${v > 0 ? "N" : "S"}`);
const lonL = (v) => (v === 0 ? "0°" : `${Math.abs(v)}°${v > 0 ? "E" : "W"}`);
const zone = (lat) => { const a = Math.abs(lat); return a < 23.5 ? "tropical" : a <= 66.5 ? "temperate" : "polar"; };
const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function clockText(mins) {
  const m = ((mins % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
const stateK = (k) => STATES.find((s) => s.key === k);
const countryK = (k) => COUNTRIES.find((c) => c.key === k);
const eventK = (k) => EVENTS.find((e) => e.key === k);

// Voting methods (independent implementations).
function firstCounts(profile, alive) {
  const t = Object.fromEntries(alive.map((c) => [c, 0]));
  for (const b of profile) t[b.rank.filter((c) => alive.includes(c))[0]] += b.n;
  return t;
}
const soleMax = (t) => { const m = Math.max(...Object.values(t)); const w = Object.keys(t).filter((k) => t[k] === m); return w.length === 1 ? w[0] : null; };
function runoff(profile, cands) {
  const total = sum(profile.map((b) => b.n));
  let alive = cands.slice();
  for (;;) {
    const t = firstCounts(profile, alive);
    for (const c of alive) if (2 * t[c] > total) return c;
    const lo = Math.min(...alive.map((c) => t[c]));
    const out = alive.filter((c) => t[c] === lo);
    assert.equal(out.length, 1, "IRV: no tie for last place");
    alive = alive.filter((c) => c !== out[0]);
  }
}
function headToHead(profile, cands) {
  const wins = cands.filter((c) => cands.every((d) => d === c || sum(profile.map((b) => (b.rank.indexOf(c) < b.rank.indexOf(d) ? b.n : 0))) * 2 > sum(profile.map((b) => b.n))));
  assert.equal(wins.length, 1, "exactly one Condorcet winner");
  return wins[0];
}

// Solver results: CH(label), NUM(value), MONEY(value), MULTI([labels]), ORDER([labels]), TEXT(word).
const CH = (v) => ({ kind: "choice", expect: v });
const NUM = (v) => ({ kind: "num", expect: v });
const MONEY = (v) => ({ kind: "money", expect: v });
const MULTI = (v) => ({ kind: "multi", expect: v });
const ORDER = (v) => ({ kind: "order", expect: v });
const TEXT = (v) => ({ kind: "text", expect: v });

const SOLVE = {
  "soc.fact": (p, d, s) => {
    assert.equal(d.bank, s.params.bank);
    const it = FACTS[d.bank].items[d.idx];
    assert.equal(p.q, it.q);
    return CH(it.a);
  },
  "soc.classify": (p, d, s) => {
    const bank = CLASSIFY[s.params.bank];
    if (d.mode === "one") { assert.deepEqual(p.choices, bank.cats); return CH(bank.items[d.idx].c); }
    assert.ok(bank.cats.includes(d.target));
    assert.deepEqual(p.choices, d.items.map((i) => bank.items[i].t));
    return MULTI(d.items.filter((i) => bank.items[i].c === d.target).map((i) => bank.items[i].t));
  },
  "soc.routineOrder": (p, d, s) => {
    const seq = SEQUENCES.find((x) => x.key === d.key);
    for (let i = 1; i < d.idx.length; i++) assert.ok(d.idx[i] > d.idx[i - 1]);
    if (s.params.maxSteps) assert.ok(d.idx.length <= s.params.maxSteps);
    return ORDER(d.idx.map((i) => seq.steps[i]));
  },
  "soc.mapKey": (p, d) => {
    assert.deepEqual(p.visual.places, d.places);
    const icon = (label) => d.legend.find((l) => l.label === label).icon;
    if (d.mode === "meaning") return CH(d.ask[0]);
    return NUM(sum(d.ask.map((lab) => d.places.filter((pl) => pl.icon === icon(lab)).length)));
  },
  "soc.mapDirection": (p, d, s) => {
    const A = d.places[d.from];
    assert.deepEqual(p.visual.places, d.places);
    if (d.mode === "move") {
      const hit = d.places.filter((pl) => pl.r === A.r - d.dy && pl.c === A.c + d.dx);
      assert.equal(hit.length, 1);
      return CH(hit[0].label);
    }
    const dir = direction(A, d.places[d.to]);
    if (s.params.set === "cardinal") assert.ok(["north", "south", "east", "west"].includes(dir));
    return CH(dir);
  },
  "soc.gridCell": (p, d) => {
    const T = d.places[d.target];
    return CH(d.mode === "what" ? T.label : `${COLS[T.c]}${T.r + 1}`);
  },
  "soc.mapScale": (p, d) => {
    const [A, B] = d.places;
    const dx = Math.abs(A.c - B.c), dy = Math.abs(A.r - B.r);
    if (d.route === "straight") assert.ok(dx === 0 || dy === 0, "straight route is along one line");
    assert.equal(p.visual.scale.cells, d.barCells);
    return NUM((dx + dy) * d.each);
  },
  "soc.compass": (p, d) => {
    if (d.mode === "point" || d.mode === "point8") { assert.equal(p.visual.highlight, d.dir); return CH(d.dir); }
    if (d.mode === "opposite") return CH(turn(d.dir, 180));
    return CH(turn(d.start, d.side === "right" ? d.amount : -d.amount));
  },
  "soc.latLong": (p, d) => {
    const T = d.points[d.target];
    assert.ok(p.visual.lats.includes(T.lat) && p.visual.lons.includes(T.lon));
    return CH(d.mode === "read" ? `${latL(T.lat)}, ${lonL(T.lon)}` : T.label);
  },
  "soc.hemisphere": (p, d) => {
    assert.ok(d.lat !== 0 && d.lon !== 0);
    const ns = d.lat > 0 ? "Northern" : "Southern", ew = d.lon > 0 ? "Eastern" : "Western";
    if (d.ask === "ns") return CH(ns + " Hemisphere");
    if (d.ask === "ew") return CH(ew + " Hemisphere");
    if (d.ask === "both") return CH(`${ns} and ${ew}`);
    return MULTI([ns + " Hemisphere", ew + " Hemisphere"]);
  },
  "soc.climateZone": (p, d) => {
    if (d.mode === "zone") return CH(zone(d.lat));
    const hits = d.lats.filter((v) => zone(v) === d.want);
    assert.equal(hits.length, 1, "exactly one latitude in the wanted zone");
    return CH(`a place at ${latL(hits[0])}`);
  },
  "soc.latDistance": (p, d) => {
    if (d.mode === "time") return NUM(Math.abs(d.lon2 - d.lon1) / 15);
    const deg = Math.abs(d.a1 - d.a2);
    return NUM(d.mode === "deg" ? deg : deg * d.per);
  },
  "soc.world": (p, d, s) => {
    if (d.mode === "number") {
      assert.deepEqual(Object.keys(d.numbered).sort(), CONTINENTS.slice().sort());
      assert.deepEqual(Object.values(d.numbered).sort(), [1, 2, 3, 4, 5, 6, 7]);
      return CH(String(d.numbered[d.target]));
    }
    assert.equal(p.visual.highlight, d.target);
    return CH(s.params.what === "ocean" ? (assert.ok(OCEANS.includes(d.target)), `${d.target} Ocean`) : (assert.ok(CONTINENTS.includes(d.target)), d.target));
  },
  "soc.stateCapital": (p, d) => {
    const st = stateK(d.key);
    if (p.visual) assert.equal(p.visual.highlight, st.abbr);
    if (d.mode === "text") return TEXT(st.capital);
    return CH(d.mode === "reverse" ? st.name : st.capital);
  },
  "soc.stateAbbr": (p, d) => {
    const st = stateK(d.key);
    if (d.mode === "text") return TEXT(st.abbr);
    return CH(d.dir === "toName" ? st.name : st.abbr);
  },
  "soc.stateRegion": (p, d) => {
    if (d.mode === "one") return CH(stateK(d.key).region);
    assert.deepEqual(p.choices, d.keys);
    return MULTI(d.keys.filter((n) => STATES.find((s) => s.name === n).region === d.reg));
  },
  "soc.countryCapital": (p, d, s) => {
    const c = countryK(d.key);
    assert.ok(!c.noCap);
    if (s.params.cont) assert.ok(s.params.cont.includes(c.continent));
    if (d.mode === "text") return TEXT(c.capital);
    return CH(d.mode === "reverse" ? c.name : c.capital);
  },
  "soc.countryContinent": (p, d) => {
    if (d.mode === "one") { const c = countryK(d.key); assert.ok(!c.noCont); return CH(c.continent); }
    assert.deepEqual(p.choices, d.keys);
    return MULTI(d.keys.filter((n) => COUNTRIES.find((c) => c.name === n).continent === d.cont));
  },
  "soc.timeZone": (p, d) => {
    if (d.mode === "diff") return NUM(Math.abs(d.offB - d.offA));
    const end = d.start + d.flight + (d.offB - d.offA) * 60;
    const dayShift = Math.floor(end / 1440);
    return CH(d.showDay ? `${WEEK[(((d.dayIdx + dayShift) % 7) + 7) % 7]} ${clockText(end)}` : clockText(end));
  },
  "soc.timelineOrder": (p, d, s) => {
    assert.equal(d.era, s.params.era);
    if (d.era === "personal") {
      const pairs = d.labels.map((l, i) => [l, d.years[i]]).sort((a, b) => a[1] - b[1]);
      for (let i = 1; i < pairs.length; i++) assert.ok(pairs[i][1] > pairs[i - 1][1], "distinct years");
      return ORDER(pairs.map((x) => x[0]));
    }
    const evs = d.keys.map(eventK).sort((a, b) => a.year - b.year);
    for (const e of evs) assert.ok(e.eras.includes(d.era), "event belongs to era");
    for (let i = 1; i < evs.length; i++) assert.ok(evs[i].year > evs[i - 1].year, `distinct years ${evs.map((e) => e.year)}`);
    // Labels start with the event text (years are appended only when shown).
    const labels = evs.map((e) => p.choices.find((c) => c === e.text || c.startsWith(e.text + " (")));
    labels.forEach((l) => assert.ok(l, "label for each event"));
    return ORDER(labels);
  },
  "soc.yearsBetween": (p, d, s) => {
    if (d.era === "personal") return NUM(d.y2 - d.y1);
    assert.ok(d.b > d.a);
    assert.ok(EVENTS.some((e) => e.year === d.a && e.eras.includes(s.params.era)) && EVENTS.some((e) => e.year === d.b && e.eras.includes(s.params.era)));
    return NUM(spanYears(d.a, d.b));
  },
  "soc.century": (p, d) => {
    const c = century(d.y);
    if (d.mode === "which") return NUM(c);
    return CH(d.y < 0 ? `${c * 100} BCE to ${c * 100 - 99} BCE` : `${c * 100 - 99} to ${c * 100}`);
  },
  "soc.amendment": (p, d, s) => {
    const am = AMENDMENTS.find((x) => x.n === d.n);
    if (s.params.set === "bor") assert.ok(d.n <= 10);
    assert.ok(p.q.includes(d.scenario ? am.scen : am.text));
    return p.a.kind === "num" ? NUM(d.n) : CH(`${ord(d.n)} Amendment`);
  },
  "soc.billOrder": (p, d) => {
    if (d.mode === "override") { let v = 0; while (3 * v < 2 * d.present) v++; return NUM(v); }
    return ORDER(d.idx.slice().sort((a, b) => a - b).map((i) => BILL_STEPS[i]));
  },
  "soc.electoral": (p, d) => {
    if (d.mode === "more") return NUM(270 - d.have);
    if (d.mode === "reps") return NUM(ELECTORAL[d.st]);
    if (d.mode === "sum") return NUM(sum(d.sts.map((x) => ELECTORAL[x])));
    const ok = d.opts.filter((x) => d.have + ELECTORAL[x] >= 270);
    assert.equal(ok.length, 1);
    return CH(`${ok[0]} (${ELECTORAL[ok[0]]})`);
  },
  "soc.oppCost": (p, d) => {
    if (d.mode === "simple") {
      const rest = d.ranked.filter((_, i) => i !== d.chosen && !d.unavailable.includes(i));
      return CH(rest.length ? rest[0] : "nothing");
    }
    const tot = d.vals.map((v) => v * (d.hours || 1));
    return MONEY(Math.max(...tot.filter((_, i) => i !== d.chosen)));
  },
  "soc.profit": (p, d) => {
    if (d.mode === "rev") return MONEY(d.price * d.qty);
    if (d.mode === "profit") return MONEY(d.price * d.qty - sum(d.costs));
    const q = d.fixed / (d.price - d.unit);
    assert.ok(Number.isInteger(q));
    return NUM(q);
  },
  "soc.supplyDemand": (p, d) => {
    const word = (x) => (x > 0 ? "rises" : x < 0 ? "falls" : "cannot be determined");
    if (d.kind === 5) {
      // Demand up: P up, Q up. Supply up: P down, Q up.
      const P = d.dD - d.dS, Q = d.dD + d.dS;
      return CH(word(d.ask === "price" ? P : Q));
    }
    const [, , curve, dir] = SD_EVENTS[d.idx];
    const P = curve === "D" ? dir : -dir, Q = dir;
    const cn = curve === "D" ? "demand" : "supply";
    if (d.kind === 1) return CH(P > 0 ? "the price rises" : "the price falls");
    if (d.kind === 2) return CH(`${cn} ${dir > 0 ? "increases" : "decreases"}`);
    if (d.kind === 3) return CH(`${cn} shifts ${dir > 0 ? "right" : "left"}`);
    return CH(`price ${P > 0 ? "rises" : "falls"}, quantity ${Q > 0 ? "rises" : "falls"}`);
  },
  "soc.equilibrium": (p, d) => {
    const P = (d.a - d.c) / (d.b + d.d);
    assert.ok(Number.isInteger(P) && P > 0);
    if (d.ask === "P") return MONEY(P);
    if (d.ask === "Q") return NUM(d.a - d.b * P);
    const qd = d.a - d.b * d.price, qs = d.c + d.d * d.price;
    if (d.ask === "surplus") assert.ok(qs > qd); else assert.ok(qd > qs);
    assert.ok(qd >= 0 && qs >= 0 && d.price > 0, `quantities ${qd} ${qs} at ${d.price}`);
    return NUM(Math.abs(qs - qd));
  },
  "soc.gdpPerCapita": (p, d) => {
    if (d.mode === "per") return MONEY((d.gdpB * 1000) / d.popM);
    if (d.mode === "gdp") return NUM((d.per * d.popM) / 1000);
    return CH(d.A[0] / d.A[1] > d.B[0] / d.B[1] ? d.names[0] : d.names[1]);
  },
  "soc.compAdv": (p, d) => {
    const [A, B] = d.names;
    assert.deepEqual(p.visual.rows, [[A, d.ax, d.ay], [B, d.bx, d.by]]);
    assert.notEqual(d.ax * d.by, d.ay * d.bx, "costs differ");
    if (d.level === 1) { assert.notEqual(d.ax, d.bx); return CH(d.ax > d.bx ? A : B); }
    if (d.level === 2) return NUM(r2(d.ay / d.ax, 2));
    if (d.level === 3) return CH(d.ay / d.ax < d.by / d.bx ? A : B);
    if (d.level === 4) return CH(d.ax / d.ay < d.bx / d.by ? A : B);
    const [X, Y] = [p.visual.head[1].toLowerCase(), p.visual.head[2].toLowerCase()];
    return CH(d.ay / d.ax < d.by / d.bx ? `${A} makes ${X}; ${B} makes ${Y}` : `${B} makes ${X}; ${A} makes ${Y}`);
  },
  "soc.inflation": (p, d) => {
    if (d.mode === "pct") return NUM(((d.nw - d.old) / d.old) * 100);
    if (d.mode === "cpi") return NUM(r2(((d.c2 - d.c1) / d.c1) * 100, 1));
    if (d.mode === "next") return MONEY(r2(d.price * (1 + d.rate / 100), 2));
    return MONEY(Math.round((d.nominal * 100) / d.cpiNow));
  },
  "soc.gdpCompute": (p, d) => {
    const gdp = d.C + d.I + d.G + (d.mode === "cig" ? 0 : d.X - d.M);
    if (d.mode === "findC") { assert.ok(p.q.includes(gdp.toLocaleString("en-US"))); return NUM(d.C); }
    if (d.mode === "share") return NUM(r2((d.C / gdp) * 100, 1));
    return NUM(gdp);
  },
  "soc.unemployment": (p, d) => {
    if (d.mode === "rate") return NUM((d.u / d.lf) * 100);
    if (d.mode === "fromE") return NUM(r2((d.u / (d.e + d.u)) * 100, 1));
    if (d.mode === "lfpr") return NUM(r2((d.lf / d.pop) * 100, 1));
    return NUM(Math.round((d.lf * d.rate) / 100));
  },
  "soc.deflator": (p, d) => {
    if (d.mode === "defl") return NUM((d.nom / d.real) * 100);
    if (d.mode === "real") return NUM((d.nom / d.defl) * 100);
    if (d.mode === "growth") return NUM(r2(((d.y2 - d.y1) / d.y1) * 100, 1));
    const ra = d.n1 / d.d1, rb = d.n2 / d.d2;
    return NUM(r2(((rb - ra) / ra) * 100, 1));
  },
  "soc.multiplier": (p, d) => {
    if (d.mode === "mm") return NUM(100 / d.rr);
    if (d.mode === "mmdep") return MONEY((d.dep * 100) / d.rr);
    if (d.mode === "sm") return NUM(r2(1 / (1 - d.mpc), 2));
    if (d.mode === "dG") return NUM(r2(d.dG / (1 - d.mpc), 2));
    return NUM(r2((d.dT * d.mpc) / (1 - d.mpc), 2));
  },
  "soc.elasticity": (p, d) => {
    const cls = (e) => (Math.abs(e - 1) < 1e-9 ? "unit elastic" : e > 1 ? "elastic" : "inelastic");
    if (d.mode === "pct") return NUM(r2(d.pq / d.pp, 2));
    if (d.mode === "classpct") return CH(cls(d.pq / d.pp));
    const e = ((d.Q1 - d.Q2) / ((d.Q1 + d.Q2) / 2)) / ((d.P2 - d.P1) / ((d.P1 + d.P2) / 2));
    assert.ok(d.P2 > d.P1 && d.Q2 < d.Q1 && d.Q2 > 0);
    if (d.mode === "mid") return NUM(r2(e, 2));
    if (d.mode === "midclass") return CH(cls(e));
    const a = d.P1 * d.Q1, b = d.P2 * d.Q2;
    return CH(b > a ? "total revenue rises" : b < a ? "total revenue falls" : "total revenue stays the same");
  },
  "soc.popDensity": (p, d) => {
    if (d.mode === "density") return NUM(Math.round(d.pop / d.area));
    if (d.mode === "pop") return NUM(d.dens * d.area);
    return CH(d.A[0] / d.A[1] > d.B[0] / d.B[1] ? d.names[0] : d.names[1]);
  },
  "soc.popChart": (p, d) => {
    assert.deepEqual(p.visual.values, d.vals);
    const yrs = p.visual.labels;
    if (d.mode === "max") { const m = Math.max(...d.vals); assert.equal(d.vals.filter((v) => v === m).length, 1); return CH(yrs[d.vals.indexOf(m)]); }
    if (d.mode === "change") return NUM(d.vals[d.j] - d.vals[d.i]);
    if (d.mode === "maxgrowth") {
      const g = d.vals.slice(1).map((v, i) => v - d.vals[i]);
      const m = Math.max(...g);
      assert.equal(g.filter((x) => x === m).length, 1);
      const k = g.indexOf(m);
      return CH(`${yrs[k]} to ${yrs[k + 1]}`);
    }
    return NUM(Math.round(((d.vals[4] - d.vals[0]) / d.vals[0]) * 100));
  },
  "soc.popGrowth": (p, d) => {
    if (d.mode === "net") return NUM(d.b - d.d + d.im - d.em);
    if (d.mode === "rni") return NUM(r2(((d.b - d.d) / d.pop) * 100, 2));
    if (d.mode === "double") return NUM(70 / d.rate);
    return NUM(r2(70 / d.years, 2));
  },
  "soc.pyramid": (p, d) => {
    assert.deepEqual([p.visual.male, p.visual.female], [d.male, d.female]);
    const tot = d.male.map((m, i) => m + d.female[i]);
    assert.equal(sum(tot), 100, "pyramid totals 100%");
    if (d.mode === "max") { const m = Math.max(...tot); assert.equal(tot.filter((v) => v === m).length, 1); return CH(p.visual.groups[tot.indexOf(m)]); }
    if (d.mode === "share") return NUM(tot[d.gi]);
    if (d.mode === "dep") { const dep = tot[0] + tot[6]; return NUM(Math.round((dep / (100 - dep)) * 100)); }
    // Shape check: expanding has the widest base; constrictive has the oldest group larger than the youngest.
    if (d.shape === "expanding") assert.ok(tot[0] > tot[6] * 2);
    if (d.shape === "constrictive") assert.ok(tot[6] > tot[0]);
    return CH(d.shape);
  },
  "soc.voting": (p, d) => {
    const { profile, cands } = d;
    if (d.method === "plurality" || d.method === "majority") {
      const t = firstCounts(profile, cands);
      const w = soleMax(t);
      assert.ok(w);
      if (d.method === "plurality") return CH(w);
      const maj = 2 * t[w] > sum(profile.map((b) => b.n));
      return CH(maj ? `Yes, ${w} has a majority` : `No, ${w} has a plurality but not a majority`);
    }
    if (d.method === "borda") {
      const t = Object.fromEntries(cands.map((c) => [c, 0]));
      for (const b of profile) b.rank.forEach((c, i) => { t[c] += b.n * (cands.length - 1 - i); });
      const w = soleMax(t);
      assert.ok(w);
      return CH(w);
    }
    if (d.method === "irv") return CH(runoff(profile, cands));
    return CH(headToHead(profile, cands));
  },
};

/* ------------------------------------------------------------------ utils */
function textsOf(p) {
  const out = [["q", p.q], ...p.hints.map((h, i) => [`hint${i}`, h]), ...p.steps.map((s, i) => [`step${i}`, s])];
  if (p.choices) p.choices.forEach((c, i) => out.push([`choice${i}`, c]));
  if (p.prompt) out.push(["prompt", p.prompt]);
  if (p.unit) out.push(["unit", p.unit]);
  return out;
}
const norm = (s) => String(s).trim().toLowerCase().replace(/\s+/g, " ");

let check = null, answerToInput = null;
try {
  const mod = await import("../engine/check.js");
  if (typeof mod.check === "function" && typeof mod.answerToInput === "function") { check = mod.check; answerToInput = mod.answerToInput; }
} catch { /* checker not written yet */ }

/* ------------------------------------------------------------------ tests */
test("SUBJECT is well formed", () => {
  assert.equal(SUBJECT.id, "social");
  assert.equal(SUBJECT.name, "Social studies");
  assert.deepEqual(SUBJECT.categories.map((c) => c.id).slice(0, 7), ["community", "geography", "ushistory", "worldhistory", "civics", "economics", "cultures"]);
  for (const c of SUBJECT.categories) assert.ok(c.name);
});

test("banks are complete and keys unique", () => {
  const uniq = (arr, what) => assert.equal(new Set(arr).size, arr.length, `duplicate ${what}`);
  assert.equal(STATES.length, 50);
  uniq(STATES.map((s) => s.key), "state key"); uniq(STATES.map((s) => s.abbr), "state abbr"); uniq(STATES.map((s) => s.capital), "state capital");
  uniq(STATES.map((s) => s.row + "," + s.col), "state tile position");
  for (const s of STATES) {
    assert.match(s.abbr, /^[A-Z]{2}$/);
    assert.ok(US_REGIONS.includes(s.region), s.name);
    assert.ok(s.accept.includes(s.capital));
    assert.ok(s.row >= 0 && s.row < 8 && s.col >= 0 && s.col < 11);
  }
  assert.equal(Object.keys(ELECTORAL).length, 51);
  assert.equal(sum(Object.values(ELECTORAL)), 538);
  for (const s of STATES) assert.ok(ELECTORAL[s.name] >= 3, `electoral votes for ${s.name}`);
  assert.ok(COUNTRIES.length >= 185 && COUNTRIES.length <= 200, `country count ${COUNTRIES.length}`);
  uniq(COUNTRIES.map((c) => c.key), "country key"); uniq(COUNTRIES.map((c) => c.name), "country name");
  uniq(COUNTRIES.filter((c) => !c.noCap).map((c) => c.capital), "country capital");
  for (const c of COUNTRIES) {
    assert.ok(REGIONS6.includes(c.continent), `${c.name} continent ${c.continent}`);
    assert.ok([1, 2].includes(c.tier), `${c.name} tier`);
    if (!c.noCap) assert.ok(c.accept.includes(c.capital));
  }
  for (const reg of REGIONS6) assert.ok(COUNTRIES.filter((c) => c.continent === reg && c.tier === 1 && !c.noCap).length >= 2, reg);
  assert.equal(CONTINENTS.length, 7); assert.equal(OCEANS.length, 5);
  for (const c of CITIES) assert.ok(c.lat !== 0 && c.lon !== 0 && Math.abs(c.lat) < 90 && Math.abs(c.lon) <= 180);
  uniq(TZ_CITIES.map((c) => c.key), "tz city");
  assert.deepEqual(US_ZONES.map((z) => z.off), [-5, -6, -7, -8, -9, -10]);
  uniq(EVENTS.map((e) => e.key), "event key");
  for (const e of EVENTS) { assert.ok(e.year !== 0 && e.eras.length && e.eras.every((x) => ERA_NAMES[x]), e.key); }
  uniq(AMENDMENTS.map((a) => a.n), "amendment");
  uniq(SEQUENCES.map((s) => s.key), "sequence");
  uniq(BILL_STEPS, "bill step");
  for (const [k, bank] of Object.entries(FACTS)) {
    assert.equal(bank.key, k);
    assert.ok(bank.items.length >= 6, `${k} has at least 6 items`);
    assert.ok(typeof bank.lesson === "string" && bank.lesson.length > 80, `${k} lesson`);
    uniq(bank.items.map((it) => it.q), `question in ${k}`);
    for (const it of bank.items) {
      assert.ok(it.w.length >= 2, `${k}: ${it.q} has wrong answers`);
      assert.ok(!it.w.includes(it.a), `${k}: ${it.q} correct answer listed as wrong`);
      assert.equal(new Set(it.w).size, it.w.length, `${k}: ${it.q} duplicate wrongs`);
    }
  }
  for (const [k, bank] of Object.entries(CLASSIFY)) {
    uniq(bank.items.map((it) => it.t), `item in ${k}`);
    for (const it of bank.items) assert.ok(bank.cats.includes(it.c), `${k}: ${it.t} category ${it.c}`);
    for (const c of bank.cats) assert.ok(bank.items.filter((it) => it.c === c).length >= 3, `${k}: ${c} has items`);
  }
  for (const ev of SD_EVENTS) assert.ok(["D", "S"].includes(ev[2]) && [1, -1].includes(ev[3]));
});

test("skill table is well formed", () => {
  const ids = new Set();
  const grades = new Set(GRADES.map((g) => g.id)), cats = new Set(SUBJECT.categories.map((c) => c.id));
  const sigs = new Set();
  for (const s of SKILLS) {
    assert.ok(!ids.has(s.id), `duplicate skill id ${s.id}`);
    ids.add(s.id);
    assert.match(s.id, /^soc-/);
    assert.ok(grades.has(s.grade), `${s.id} grade ${s.grade}`);
    assert.ok(cats.has(s.category), `${s.id} category ${s.category}`);
    assert.equal(s.subject, undefined, `${s.id} uses category, not subject`);
    assert.ok(s.name && s.topic, `${s.id} name/topic`);
    assert.ok(GENERATORS[s.gen], `${s.id} generator ${s.gen} exists`);
    assert.ok(SOLVE[s.gen], `${s.id} has an independent solver`);
    assert.match(s.gen, /^soc\./);
    if (s.gen === "soc.fact") assert.ok(FACTS[s.params.bank], `${s.id} bank ${s.params.bank}`);
    if (s.gen === "soc.classify") assert.ok(CLASSIFY[s.params.bank], `${s.id} bank ${s.params.bank}`);
    const sig = s.gen + JSON.stringify(s.params);
    assert.ok(!sigs.has(sig), `${s.id} duplicates another skill's generator and params`);
    sigs.add(sig);
  }
  for (const g of GRADES) assert.ok(SKILLS.filter((s) => s.grade === g.id).length >= 6, `grade ${g.id} has at least 6 skills`);
  for (const c of SUBJECT.categories) assert.ok(ALL_SKILLS.some((s) => s.category === c.id), `category ${c.id} used`);
  for (const k of Object.keys(FACTS)) assert.ok(SKILLS.some((s) => s.params.bank === k), `fact bank ${k} used`);
  for (const k of Object.keys(CLASSIFY)) assert.ok(SKILLS.some((s) => s.params.bank === k), `classify bank ${k} used`);
  for (const id of Object.keys(GENERATORS)) {
    assert.match(id, /^soc\./);
    assert.ok(SKILLS.some((s) => s.gen === id), `generator ${id} is used by a skill`);
    const g = GENERATORS[id];
    assert.equal(typeof g.gen, "function");
    for (const s of SKILLS.filter((k) => k.gen === id)) {
      const lesson = typeof g.lesson === "function" ? g.lesson(s.params || {}) : g.lesson;
      assert.ok(typeof lesson === "string" && lesson.length > 80, `${s.id} lesson`);
      assert.ok(!BAD.test(lesson) && dollarsBalanced(lesson), `${s.id} lesson text`);
      const paras = lesson.split(/\n\n/).filter((x) => x.trim());
      assert.ok(paras.length >= 2 && paras.length <= 6, `${s.id} lesson has 2-6 paragraphs (${paras.length})`);
    }
  }
});

for (const s of SKILLS) {
  test(`${s.id}: answers, shape and difficulty`, () => {
    const G = GENERATORS[s.gen], solve = SOLVE[s.gen];
    const early = s.grade === "prek" || s.grade === "k";
    for (const level of LEVELS) {
      const sigs = new Set();
      for (let seed = 1; seed <= SEEDS; seed++) {
        const p = G.gen(makeRng(`${s.id}:${level}:${seed}`), level, s.params || {});
        const where = `${s.id} L${level} seed ${seed}`;
        assert.ok(typeof p.q === "string" && p.q.trim(), `${where}: q`);
        assert.ok(Array.isArray(p.hints) && p.hints.length >= 2 && p.hints.every((h) => typeof h === "string" && h.trim()), `${where}: hints`);
        assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every((h) => typeof h === "string" && h.trim()), `${where}: steps`);
        assert.ok(p.data && typeof p.data === "object", `${where}: data`);
        assert.ok(p.a && ANSWER_KINDS.has(p.a.kind), `${where}: answer kind ${p.a && p.a.kind}`);
        for (const [k, t] of textsOf(p)) {
          assert.equal(typeof t, "string", `${where}: ${k} is a string`);
          assert.ok(!BAD.test(t), `${where}: bad text in ${k}: ${t}`);
          assert.ok(dollarsBalanced(t), `${where}: unbalanced $ in ${k}: ${t}`);
        }
        for (const [k, v] of Object.entries(p)) assert.notEqual(v, undefined, `${where}: undefined key ${k}`);
        if (p.visual) {
          const t = p.visual.type;
          assert.ok(BUILTIN.has(t) || (t.startsWith("social-") && VISUALS[t]), `${where}: visual type ${t}`);
          assert.ok(!/NaN|null|undefined/.test(JSON.stringify(p.visual)), `${where}: visual values`);
          if (VISUALS[t] && seed <= 5) {
            const svg = VISUALS[t](p.visual);
            assert.ok(svg.startsWith("<svg") && svg.endsWith("</svg>") && !/NaN|undefined|Infinity/.test(svg), `${where}: svg output`);
          }
        }
        if (p.choices) {
          assert.ok(Array.isArray(p.choices) && p.choices.length >= 2 && p.choices.length <= 6, `${where}: 2-6 choices`);
          assert.equal(new Set(p.choices.map(norm)).size, p.choices.length, `${where}: duplicate choice labels ${p.choices}`);
          if (early && p.a.kind === "choice") assert.ok(p.choices.length <= 4, `${where}: at most 4 choices for young learners`);
        }
        const sol = solve(p, p.data, s);
        if (sol.kind === "choice") {
          assert.equal(p.a.kind, "choice", `${where}: choice kind`);
          assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, `${where}: index`);
          assert.equal(p.choices.filter((c) => c === String(sol.expect)).length, 1, `${where}: correct answer "${sol.expect}" appears once in ${p.choices}`);
          assert.equal(p.choices[p.a.index], String(sol.expect), `${where}: answer`);
        } else if (sol.kind === "multi") {
          assert.equal(p.a.kind, "multi", `${where}: multi kind`);
          const idx = p.a.indices;
          assert.ok(idx.length >= 1 && idx.length < p.choices.length, `${where}: some but not all correct`);
          assert.ok(idx.every((i, k) => Number.isInteger(i) && i >= 0 && i < p.choices.length && (k === 0 || i > idx[k - 1])), `${where}: indices sorted & valid`);
          assert.deepEqual(idx.map((i) => p.choices[i]).sort(), sol.expect.slice().sort(), `${where}: multi answer`);
        } else if (sol.kind === "order") {
          assert.equal(p.a.kind, "order", `${where}: order kind`);
          const o = p.a.order;
          assert.deepEqual(o.slice().sort((a, b) => a - b), p.choices.map((_, i) => i), `${where}: order is a permutation`);
          assert.deepEqual(o.map((i) => p.choices[i]), sol.expect, `${where}: order answer`);
          assert.ok(o.some((v, i) => v !== i), `${where}: choices are shuffled`);
        } else if (sol.kind === "text") {
          assert.equal(p.a.kind, "text", `${where}: text kind`);
          assert.ok(p.a.accept.includes(sol.expect), `${where}: accept list has ${sol.expect}`);
        } else {
          assert.equal(p.a.kind, sol.kind, `${where}: ${sol.kind} kind`);
          assert.ok(Number.isFinite(p.a.value), `${where}: finite value`);
          const tol = Math.max(1e-6, p.a.tol ? Math.min(p.a.tol, 0.06) / 5 : 0);
          assert.ok(Math.abs(p.a.value - sol.expect) <= tol + 1e-9 * Math.abs(sol.expect), `${where}: value ${p.a.value} vs expected ${sol.expect}`);
        }
        if (check) {
          const res = check(answerToInput(p.a), p.a);
          assert.ok(res && res.ok, `${where}: checker accepts canonical answer ${JSON.stringify(p.a)}`);
        }
        sigs.add(JSON.stringify(p.data) + p.q);
      }
      assert.ok(sigs.size >= 3, `${s.id} L${level}: at least 3 distinct problems (got ${sigs.size})`);
    }
  });
}

test("levels change difficulty", () => {
  // Each skill must produce noticeably different problems at level 1 and level 5.
  for (const s of SKILLS) {
    const sig = (lv) => {
      const out = new Set();
      for (let seed = 1; seed <= 40; seed++) {
        const p = GENERATORS[s.gen].gen(makeRng(`diff:${s.id}:${lv}:${seed}`), lv, s.params || {});
        out.add([p.a.kind, (p.choices || []).length, Object.keys(p.data).sort().join(","), p.data.mode || p.data.kind || p.data.method || "", p.q.length > 120 ? "long" : "short"].join("|"));
      }
      return out;
    };
    const a = sig(1), b = sig(5);
    const sameShape = [...a].every((x) => b.has(x)) && [...b].every((x) => a.has(x));
    if (!sameShape) continue;
    // Same answer shape: the item pool must at least grow (fact banks) or the numbers must change.
    const vals = (lv) => { const v = new Set(); for (let seed = 1; seed <= 60; seed++) v.add(JSON.stringify(GENERATORS[s.gen].gen(makeRng(`v:${s.id}:${lv}:${seed}`), lv, s.params || {}).data)); return v; };
    const v1 = vals(1), v5 = vals(5);
    assert.ok([...v5].some((x) => !v1.has(x)), `${s.id}: level 5 reaches problems level 1 never does`);
  }
});

test("generators are deterministic for a seed", () => {
  for (const s of SKILLS) for (const level of LEVELS) {
    const a = GENERATORS[s.gen].gen(makeRng(`det:${s.id}:${level}`), level, s.params || {});
    const b = GENERATORS[s.gen].gen(makeRng(`det:${s.id}:${level}`), level, s.params || {});
    assert.deepEqual(a, b, `${s.id} L${level}`);
  }
});

test("visual renderers return SVG strings", () => {
  const samples = {
    "social-gridmap": { rows: 4, cols: 5, places: [{ r: 0, c: 1, icon: "🏫", label: "School" }], compass: true, coords: true, legend: [{ icon: "🏫", label: "school" }], scale: { cells: 2, label: "2 squares = 10 km" } },
    "social-compass": { highlight: "northeast", hideLabels: true },
    "social-timeline": { events: [{ year: -500, label: "500 BCE" }, { year: 300, label: "300 CE" }] },
    "social-usgrid": { highlight: "TX", regions: true },
    "social-world": { highlight: "Africa", kind: "continent" },
    "social-latlong": { lats: [-30, 0, 30], lons: [-60, 0, 60], points: [{ lat: 30, lon: 60, label: "A" }], zones: true, mark: 10 },
    "social-supplydemand": { shifts: [{ curve: "D", dir: 1 }, { curve: "S", dir: -1 }] },
    "social-pyramid": { groups: ["0-14", "15-64", "65+"], male: [10, 30, 8], female: [10, 32, 10] },
  };
  for (const t of ["social-gridmap", "social-compass", "social-timeline", "social-usgrid", "social-world", "social-latlong", "social-supplydemand", "social-pyramid"]) {
    assert.equal(typeof VISUALS[t], "function", t);
  }
  for (const [t, fn] of Object.entries(VISUALS)) {
    assert.ok(t.startsWith("social-"), t);
    for (const v of [samples[t] || {}, {}]) {
      const out = fn(v);
      assert.equal(typeof out, "string");
      assert.ok(out.startsWith("<svg") || out.startsWith("<div"), `${t} output starts with <svg`);
      assert.ok(!/NaN|undefined|Infinity|\[object/.test(out), `${t} output has no bad values`);
    }
  }
  assert.ok(VISUALS["social-world"]({ highlight: "Pacific", kind: "ocean" }).includes("★"));
  assert.ok(VISUALS["social-usgrid"]({ zones: true }).includes("Eastern"));
});
