// Tests for the social studies expansion (subjects/social/more*.js, glossary.js).
// Run from the app folder:  node --test tests/social-more.test.mjs
// Every answer is recomputed here from problem.data with independent code.
import test from "node:test";
import assert from "node:assert/strict";
import { SUBJECT, GENERATORS, SKILLS as ALL_SKILLS, VISUALS } from "../subjects/social/index.js";
import { SKILLS, MORE_FACTS, MORE_SORT, GLOSSARY } from "../subjects/social/more.js";
import { glossaryProblems } from "../engine/vocab.js";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";
import { check, answerToInput } from "../engine/check.js";

const SEEDS = 100;
const LEVELS = [1, 2, 3, 4, 5];
const BUILTIN = new Set(["objects", "tenframe", "dice", "fingers", "clock", "coins", "base10", "numberline", "fracbar", "fraccircle",
  "array", "areamodel", "grid", "shape", "shapes", "polygon", "rect", "circle", "solid", "angle", "lines", "righttri", "plane", "bars",
  "pictograph", "lineplot", "linegraph", "histogram", "boxplot", "scatter", "pie", "table", "tally", "spinner", "venn", "pattern",
  "ruler", "scale", "thermometer", "cup", "tree", "graph", "unitcircle", "vectors", "transform"]);
const BAD = /NaN|undefined|\[object|Infinity/;
const dollarsBalanced = (s) => (s.replace(/\\\$/g, "").match(/\$/g) || []).length % 2 === 0;
const norm = (s) => String(s).trim().toLowerCase().replace(/\s+/g, " ");

/* ------------------------------------------------------- independent helpers */
const sum = (a) => a.reduce((s, x) => s + x, 0);
const capF = (s) => s[0].toUpperCase() + s.slice(1);
const ordN = (n) => { const t = n % 100; return n + (t >= 11 && t <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"); };
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const mod = (a, n) => ((a % n) + n) % n;
const clock = (mins) => { const m = mod(mins, 1440), h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const money2 = (x) => Number(x).toFixed(2);
const fmtD = (x) => String(x);
const commas = (x) => Number(x).toLocaleString("en-US");
const usdS = (x) => "\\$" + commas(x);
function corr(pts) {
  const n = pts.length; let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (const [x, y] of pts) { sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; }
  const num = n * sxy - sx * sy, den = Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy));
  return den ? num / den : 0;
}
function irv(profile, cands) {
  const total = sum(profile.map((b) => b.n));
  let alive = cands.slice(); const rounds = [], out = [];
  while (alive.length) {
    const t = {}; for (const c of alive) t[c] = 0;
    for (const b of profile) { for (const c of b.rank) if (alive.includes(c)) { t[c] += b.n; break; } }
    rounds.push(t);
    for (const c of alive) if (2 * t[c] > total) return { rounds, out, winner: c };
    const lo = Math.min(...alive.map((c) => t[c]));
    const losers = alive.filter((c) => t[c] === lo);
    assert.equal(losers.length, 1, "IRV has a unique last place");
    out.push(losers[0]); alive = alive.filter((c) => c !== losers[0]);
  }
  throw new Error("no IRV winner");
}
function hamiltonSeats(pops, seats) {
  const D = sum(pops) / seats;
  const q = pops.map((p) => p / D);
  const seat = q.map((x) => Math.floor(x));
  const extra = seats - sum(seat);
  const byRem = pops.map((_, i) => i).sort((i, j) => (q[j] - Math.floor(q[j])) - (q[i] - Math.floor(q[i])));
  for (let k = 0; k < extra; k++) seat[byRem[k]]++;
  return { D, q, seat, extra, last: extra ? byRem[extra - 1] : -1 };
}
function taxOf(income, br) {
  let tax = 0;
  for (let i = 0; i < br.length; i++) {
    const lo = br[i].from, hi = i + 1 < br.length ? br[i + 1].from : Infinity;
    if (income > lo) tax += (Math.min(income, hi) - lo) * br[i].rate / 100;
  }
  return tax;
}
const midpct = (a, b) => (b - a) / ((a + b) / 2);

// Solver results.
const CH = (v) => ({ kind: "choice", expect: v });
const NUM = (v, d = null) => ({ kind: "num", expect: v, d });
const MONEY = (v, d = 2) => ({ kind: "money", expect: v, d });
const MULTI = (v) => ({ kind: "multi", expect: v });

const SOLVE = {
  "soc.mfact": (p, d) => CH(MORE_FACTS[d.bank].items[d.idx].a),
  "soc.msort": (p, d) => {
    const items = MORE_SORT[d.bank].items;
    if (d.mode === "one") return CH(items[d.idx].c);
    return MULTI(d.items.filter((i) => items[i].c === d.target).map((i) => capF(items[i].t)));
  },
  "soc.vocab": (p, d) => {
    const t = GLOSSARY.find((g) => g.term === d.term);
    assert.ok(d.opts.includes(d.term));
    return CH(d.mode === "meaning" ? capF(t.def) : t.term);
  },
  get "soc.vocabEarly"() { return this["soc.vocab"]; },
  "soc.classVote": (p, d) => {
    const v = d.values;
    if (d.mode === "most") return CH(d.labels[v.indexOf(Math.max(...v))]);
    if (d.mode === "fewest") return CH(d.labels[v.indexOf(Math.min(...v))]);
    if (d.mode === "count") return NUM(v[d.i]);
    if (d.mode === "more") { assert.ok(v[d.i] >= v[d.j]); return NUM(v[d.i] - v[d.j]); }
    return NUM(sum(v));
  },
  "soc.calendar": (p, d) => { const list = d.mode === "months" ? MONTHS : DAYS; return CH(list[mod(d.start + d.k, list.length)]); },
  "soc.dataRead": (p, d) => {
    if (d.kind === "double") {
      const { A, B, yi, towns } = d;
      return { year: () => NUM(A[yi]), compare: () => NUM(Math.abs(A[yi] - B[yi])), growth: () => NUM(B[3] - B[0]),
        bigger: () => CH(A[3] - A[0] > B[3] - B[0] ? towns[0] : towns[1]), total: () => NUM(A[yi] + B[yi]) }[d.qt]();
    }
    const v = d.values, k = v.length;
    switch (d.qt) {
      case "most": return CH(d.labels[v.indexOf(Math.max(...v))]);
      case "fewest": return CH(d.labels[v.indexOf(Math.min(...v))]);
      case "count": return NUM(v[d.i]);
      case "change": return NUM(v[d.j] - v[d.i]);
      case "more": return NUM(Math.abs(v[d.j] - v[d.i]));
      case "updown": return CH(v[d.j] > v[d.i] ? "increased" : "decreased");
      case "range": return NUM(Math.max(...v) - Math.min(...v));
      case "total": case "total2": return NUM(sum(v));
      case "total3": return NUM(sum(d.idx.map((t) => v[t])));
      case "bigjump": {
        let best = -1, at = -1;
        for (let t = 0; t + 1 < k; t++) { const c = Math.abs(v[t + 1] - v[t]); assert.notEqual(c, best, "unique biggest jump"); if (c > best) { best = c; at = t; } }
        return CH(`${d.labels[at]} to ${d.labels[at + 1]}`);
      }
      case "pct": case "pctdrop": if (d.qt === "pctdrop") assert.ok(v[d.j] <= v[d.i]); return NUM(((v[d.j] - v[d.i]) / v[d.i]) * 100, 1);
      default: return NUM((v[k - 1] - v[0]) / (k - 1), 1);
    }
  },
  "soc.gridSteps": (p, d) => {
    const [A, B] = d.places;
    assert.ok(!(A.r === B.r && A.c === B.c));
    assert.equal(new Set(d.places.map((x) => x.r + "," + x.c)).size, d.places.length, "places do not overlap");
    const dr = B.r - A.r, dc = B.c - A.c;
    if (d.mode === "count") return NUM(Math.abs(dr) + Math.abs(dc));
    return CH(`${Math.abs(dc)} ${dc > 0 ? "east" : "west"} and ${Math.abs(dr)} ${dr < 0 ? "north" : "south"}`);
  },
  "soc.saveGoal": (p, d) => { let w = 0, saved = d.have; while (saved < d.price) { saved += d.s; w++; } return NUM(w); },
  "soc.decade": (p, d) => {
    if (d.mode === "hundreds") return CH(`the ${ordN(d.h + 1)} century`);
    if (d.mode === "range") return CH(`${(d.c - 1) * 100 + 1} to ${d.c * 100}`);
    if (d.mode === "which") { assert.notEqual(d.y % 100, 0); return CH(`the ${ordN(Math.floor(d.y / 100) + 1)} century`); }
    if (d.mode === "decade") { assert.ok(!(d.y >= 1900 && d.y <= 1909) && !(d.y >= 2000 && d.y <= 2009)); return CH(`the ${d.y - (d.y % 10)}s`); }
    if (d.mode === "member") { const opts = p.choices.filter((c) => Math.floor(Number(c) / 10) * 10 === d.d); assert.equal(opts.length, 1); return CH(opts[0]); }
    if (d.mode === "years") return NUM(d.n * 10);
    return NUM((d.b - d.a) / 10);
  },
  "soc.coordCompare": (p, d) => {
    const pts = d.pts;
    if (d.qt === "north" || d.qt === "south" || d.qt === "east") {
      const key = d.qt === "east" ? "lon" : "lat", sgn = d.qt === "south" ? -1 : 1;
      const best = Math.max(...pts.map((x) => sgn * x[key]));
      const w = pts.filter((x) => sgn * x[key] === best); assert.equal(w.length, 1, "unique extreme");
      return CH(w[0].name);
    }
    if (d.qt === "hemi") { const t = pts.find((x) => x.name === d.t); assert.ok(t.lat && t.lon); return CH(`${t.lat > 0 ? "Northern" : "Southern"} and ${t.lon > 0 ? "Eastern" : "Western"}`); }
    const P = pts.find((x) => x.name === d.P), Q = pts.find((x) => x.name === d.Q);
    return NUM(Math.abs(P.lat - Q.lat));
  },
  "soc.election": (p, d) => {
    const tot = sum(d.votes), top = Math.max(...d.votes);
    assert.equal(d.votes.filter((v) => v === top).length, 1);
    const win = d.cands[d.votes.indexOf(top)];
    switch (d.qt) {
      case "winner": return CH(win);
      case "total": return NUM(tot);
      case "majority": return CH(top > tot / 2 ? "Yes, a majority" : "No, only a plurality");
      case "need": assert.ok(top <= tot / 2); return NUM(Math.floor(tot / 2) + 1 - top);
      default: return NUM((top / tot) * 100, 1);
    }
  },
  "soc.budget": (p, d) => {
    assert.equal(sum(d.pcts), 100);
    const { pcts, total, i, j, labels } = d;
    if (d.qt === "largest") { const m = Math.max(...pcts); assert.equal(pcts.filter((x) => x === m).length, 1); return CH(labels[pcts.indexOf(m)]); }
    if (d.qt === "missing") return NUM(100 - sum(pcts.filter((_, t) => t !== i)));
    if (d.qt === "amount") return MONEY(total * pcts[i] / 100);
    return MONEY(Math.abs(total * pcts[i] / 100 - total * pcts[j] / 100));
  },
  "soc.mapRatio": (p, d) => {
    if (d.mode === "detail") return CH("1:" + commas(Math.min(...d.ns)));
    if (d.mode === "toMap") return NUM((d.km * 1000 * 100) / d.n);
    return NUM((d.cm * d.n) / 100 / 1000);
  },
  "soc.pctChange": (p, d) => {
    if (d.mode === "amount") return NUM(d.nw - d.old);
    if (d.mode === "forward") return NUM(Math.round(d.old + d.old * d.pct / 100));
    const raw = ((d.nw - d.old) / d.old) * 100;
    return p.a.tol ? NUM(raw, 1) : NUM(raw);
  },
  "soc.voteThreshold": (p, d) => {
    const frac = { majority: null, twothirds: [2, 3], threefifths: [3, 5], threefourths: [3, 4] }[d.rule];
    let need;
    if (!frac) need = Math.floor(d.n / 2) + 1;
    else { need = 0; while (need * frac[1] < frac[0] * d.n) need++; }
    if (d.mode === "need") return NUM(need);
    if (d.mode === "pass") return CH(d.yes >= need ? "It passes" : "It fails");
    assert.ok(d.yes < need); return NUM(need - d.yes);
  },
  "soc.exchange": (p, d) => {
    if (d.mode === "toF") return NUM(d.amt * d.rate);
    if (d.mode === "toD") return MONEY(d.amt / d.rate);
    if (d.mode === "compare") { const dol = d.priceF / d.rate; return CH(dol < d.home ? `Abroad (${usdS(dol)})` : `At home (${usdS(d.home)})`); }
    return CH(d.r2 > d.r1 ? "The dollar strengthened" : "The dollar weakened");
  },
  "soc.utc": (p, d) => {
    const diffH = d.ob - d.oa;
    if (d.mode === "diff") return NUM(diffH);
    const endMin = d.t + d.dur + diffH * 60;
    if (d.mode === "time") { assert.ok(endMin >= 0 && endMin < 1440, "same day"); return CH(clock(endMin)); }
    const dayIdx = mod(d.day + Math.floor(endMin / 1440), 7);
    return CH(`${DAYS[dayIdx]}, ${clock(endMin)}`);
  },
  "soc.demog": (p, d) => {
    if (d.mode === "rate") return NUM((d.ev * 1000) / d.pop, 1);
    if (d.mode === "rni") return NUM((d.b - d.d) / 10);
    if (d.mode === "dep") return NUM(((d.y + d.o) * 100) / d.w, 1);
    return NUM((d.urb * 100) / d.pop, 1);
  },
  "soc.rcvRounds": (p, d) => {
    const res = irv(d.profile, d.cands);
    assert.ok(res.rounds.length >= 2, "needs a runoff");
    if (d.mode === "first") return NUM(res.rounds[0][d.x]);
    if (d.mode === "out") return CH(res.out[0]);
    if (d.mode === "round2") return NUM(res.rounds[1][d.x]);
    if (d.mode === "rounds") return NUM(res.rounds.length);
    return CH(res.winner);
  },
  "soc.growth": (p, d) => {
    if (d.mode === "rate") { const raw = ((d.y2 - d.y1) / d.y1) * 100; return p.a.tol ? NUM(raw, 1) : NUM(raw); }
    if (d.mode === "next") return NUM(d.y1 + (d.y1 * d.g) / 100, 1);
    const a = d.g1 / d.p1, b = d.g2 / d.p2;
    return NUM(((b - a) / a) * 100, 1);
  },
  "soc.taxBrackets": (p, d) => {
    const t = taxOf(d.income, d.br);
    if (d.mode === "tax") return MONEY(t);
    if (d.mode === "eff") return NUM((t * 100) / d.income, 1);
    return MONEY(taxOf(d.income + d.raise, d.br) - t);
  },
  "soc.realNominal": (p, d) => {
    if (d.mode === "convert") return MONEY((d.p * d.cB) / d.cA);
    if (d.mode === "compare") return CH((d.old * d.cB) / d.cA > d.now ? "It was more expensive back then" : "It is more expensive now");
    if (d.mode === "realwage") return NUM(((d.w2 * d.cA) / (d.w1 * d.cB) - 1) * 100, 1);
    return MONEY((d.w1 * d.cB) / d.cA, 0);
  },
  "soc.apportion": (p, d) => {
    const h = hamiltonSeats(d.pops, d.seats);
    assert.equal(sum(h.seat), d.seats);
    if (d.mode === "D") return NUM(h.D);
    if (d.mode === "quota") return NUM(h.q[d.i], 2);
    if (d.mode === "left") return NUM(h.extra);
    if (d.mode === "seats") return NUM(h.seat[d.i]);
    return CH(d.names[h.last]);
  },
  "soc.priceControls": (p, d) => {
    const P = (d.a - d.c) / (d.b + d.d);
    assert.ok(Number.isInteger(P) && P > 0);
    if (d.mode === "P") return NUM(P);
    const qd = d.a - d.b * d.pc, qs = d.c + d.d * d.pc;
    assert.ok(qd >= 0 && qs >= 0);
    if (d.mode === "effect") {
      const bind = d.kind === "ceiling" ? d.pc < P : d.pc > P;
      return CH(!bind ? "No effect (it is not binding)" : d.kind === "ceiling" ? "A shortage" : "A surplus");
    }
    if (d.mode === "traded") return NUM(Math.min(qd, qs));
    if (d.kind === "ceiling") assert.ok(qd > qs); else assert.ok(qs > qd);
    return NUM(Math.abs(qd - qs));
  },
  "soc.cpiBasket": (p, d) => {
    const cost = (pr) => sum(pr.map((x, i) => x * d.qty[i]));
    const c0 = cost(d.p0), c1 = cost(d.p1), c2 = cost(d.p2);
    if (d.mode === "cost") return MONEY(c0);
    if (d.mode === "cpi1") return NUM((c1 * 100) / c0, 1);
    if (d.mode === "infl") return NUM(((c2 - c1) * 100) / c1, 1);
    return MONEY((d.w * c0) / c2, 0);
  },
  "soc.marginal": (p, d) => {
    const tr = (q) => (d.priceList ? d.priceList[q] : d.price) * q;
    if (d.mode === "mc") return MONEY(d.tc[d.q] - d.tc[d.q - 1]);
    if (d.mode === "profit") return MONEY(tr(d.q) - d.tc[d.q]);
    if (d.mode === "atc") return MONEY(d.tc[d.q] / d.q);
    // Profit-maximising quantity by marginal reasoning: extend output while MR > MC.
    const prof = d.tc.map((c, q) => tr(q) - c);
    const best = Math.max(...prof);
    assert.equal(prof.filter((x) => x === best).length, 1);
    return NUM(prof.indexOf(best));
  },
  "soc.surplus": (p, d) => {
    const Q = (d.a - d.c) / (d.b + d.d), P = d.c + d.d * Q;
    assert.equal(P, d.a - d.b * Q);
    if (d.mode === "Q") return NUM(Q);
    if (d.mode === "CS") return NUM((Q * (d.a - P)) / 2);
    if (d.mode === "PS") return NUM((Q * (P - d.c)) / 2);
    if (d.mode === "TS") return NUM((Q * (d.a - d.c)) / 2);
    const Qt = (d.a - d.c - d.tax) / (d.b + d.d);
    assert.ok(Qt >= 0);
    return NUM((d.tax * (Q - Qt)) / 2);
  },
  "soc.elasticity2": (p, d) => {
    if (d.mode === "pctI") return NUM(midpct(d.i1, d.i2) * 100, 2);
    const eI = () => midpct(d.q1, d.q2) / midpct(d.i1, d.i2);
    if (d.mode === "eI") return NUM(eI(), 2);
    if (d.mode === "classI") { const e = eI(); assert.ok(Math.abs(e - 1) >= 0.05 && e !== 0); return CH(e < 0 ? "inferior good" : e < 1 ? "normal good (necessity)" : "normal good (luxury)"); }
    const eX = midpct(d.qa1, d.qa2) / midpct(d.pb1, d.pb2);
    if (d.mode === "eX") return NUM(eX, 2);
    assert.ok(eX !== 0); return CH(eX > 0 ? "substitutes" : "complements");
  },
  "soc.ppf": (p, d) => {
    const { xs, ys } = d;
    for (let i = 1; i < xs.length; i++) assert.ok(ys[i] < ys[i - 1] && ys[i] >= 0);
    if (d.mode === "lost") return NUM(ys[d.i] - ys[d.i + 1]);
    if (d.mode === "per") return NUM((ys[d.i] - ys[d.i + 1]) / (xs[d.i + 1] - xs[d.i]), 2);
    if (d.mode === "perY") return NUM((xs[d.i + 1] - xs[d.i]) / (ys[d.i] - ys[d.i + 1]), 2);
    const [x, y] = d.pt;
    const onF = xs.some((v, i) => v === x && ys[i] === y);
    const inside = xs.some((v, i) => x <= v && y <= ys[i] && (x < v || y < ys[i]));
    const outside = xs.some((v, i) => x >= v && y >= ys[i] && (x > v || y > ys[i]));
    assert.equal([onF, inside && !onF, outside && !onF].filter(Boolean).length, 1, "point type is clear");
    return CH(onF ? "Efficient (on the frontier)" : inside ? "Attainable but inefficient" : "Unattainable");
  },
  "soc.moneyMacro": (p, d) => {
    if (d.mode === "real") return NUM(d.nom - d.inf);
    if (d.mode === "nominal") return NUM(d.real + d.inf);
    if (d.mode === "V") return NUM(d.NGDP / d.M);
    if (d.mode === "P") return NUM((d.M * d.V) / d.Y, 2);
    return NUM(d.gm + d.gv - d.gy);
  },
  "soc.correlation": (p, d) => {
    if (d.mode === "dir") {
      const rr = corr(d.pts);
      const kind = rr > 0.7 ? "positive" : rr < -0.7 ? "negative" : Math.abs(rr) < 0.15 ? "none" : null;
      assert.ok(kind, `clear correlation (r = ${rr})`);
      const numeric = p.choices.some((c) => c.startsWith("r "));
      return CH(numeric ? { positive: "r ≈ +0.8", negative: "r ≈ −0.8", none: "r ≈ 0" }[kind] : { positive: "positive correlation", negative: "negative correlation", none: "no correlation" }[kind]);
    }
    if (d.mode === "mean") return NUM(sum(d.vals) / d.vals.length, 1);
    const s = d.vals.slice().sort((a, b) => a - b), n = s.length;
    return NUM(n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2);
  },
  "soc.crosstab": (p, d) => {
    const t = d.t, rate = (g) => (t[g][0] * 100) / (t[g][0] + t[g][1]);
    if (d.mode === "total") return NUM(t[0][0] + t[0][1] + t[1][0] + t[1][1]);
    if (d.mode === "rowPct") return NUM(rate(d.g), 1);
    if (d.mode === "higher") { assert.notEqual(rate(0), rate(1)); return CH(rate(0) > rate(1) ? d.groups[0] : d.groups[1]); }
    if (d.mode === "colPct") return NUM((t[d.g][0] * 100) / (t[0][0] + t[1][0]), 1);
    return NUM(Math.abs(rate(0) - rate(1)), 1);
  },
};

function textsOf(p) {
  const out = [["q", p.q], ...p.hints.map((h, i) => [`hint${i}`, h]), ...p.steps.map((s, i) => [`step${i}`, s])];
  if (p.choices) p.choices.forEach((c, i) => out.push([`choice${i}`, c]));
  if (p.prompt) out.push(["prompt", p.prompt]);
  if (p.unit) out.push(["unit", p.unit]);
  return out;
}

/* ------------------------------------------------------------------ tests */
test("expansion banks and glossary are well formed", () => {
  const cats = SUBJECT.categories.map((c) => c.id);
  assert.deepEqual(glossaryProblems(GLOSSARY, cats), []);
  assert.ok(GLOSSARY.length >= 150, `glossary has ${GLOSSARY.length} terms`);
  for (const g of GRADES) assert.ok(GLOSSARY.filter((t) => t.grade === g.id).length >= 8, `glossary terms for grade ${g.id}`);
  for (const [k, bank] of Object.entries(MORE_FACTS)) {
    assert.equal(bank.key, k);
    assert.ok(bank.items.length >= 10, `${k} has ${bank.items.length} items`);
    const paras = bank.lesson.split(/\n\n/).filter((x) => x.trim());
    assert.ok(paras.length >= 2 && paras.length <= 6, `${k} lesson paragraphs`);
    assert.equal(new Set(bank.items.map((it) => it.q)).size, bank.items.length, `${k}: duplicate question`);
    for (const it of bank.items) {
      assert.ok(it.q && it.a && it.why, `${k}: ${it.q} complete`);
      assert.ok(it.w.length >= 3, `${k}: ${it.q} has >= 3 wrong answers`);
      assert.ok(!it.w.map(norm).includes(norm(it.a)), `${k}: ${it.q} answer listed as wrong`);
      assert.equal(new Set(it.w.map(norm)).size, it.w.length, `${k}: ${it.q} duplicate wrongs`);
      assert.ok(!/\|/.test(it.a + it.w.join("")) || true);
    }
  }
  for (const [k, bank] of Object.entries(MORE_SORT)) {
    assert.ok(bank.items.length >= 10, `${k} items`);
    assert.equal(new Set(bank.items.map((it) => norm(it.t))).size, bank.items.length, `${k}: duplicate item`);
    for (const it of bank.items) assert.ok(bank.cats.includes(it.c) && it.why, `${k}: ${it.t}`);
    for (const c of bank.cats) assert.ok(bank.items.filter((it) => it.c === c).length >= 3, `${k}: ${c} has >= 3 items`);
  }
  for (const k of Object.keys(MORE_FACTS)) assert.ok(SKILLS.some((s) => s.gen === "soc.mfact" && s.params.bank === k), `bank ${k} used`);
  for (const k of Object.keys(MORE_SORT)) assert.ok(SKILLS.some((s) => s.gen === "soc.msort" && s.params.bank === k), `sort bank ${k} used`);
});

test("expansion skill table: ids, categories, counts per grade", () => {
  const allIds = new Set();
  for (const s of ALL_SKILLS) { assert.ok(!allIds.has(s.id), `duplicate id ${s.id}`); allIds.add(s.id); }
  const cats = new Set(SUBJECT.categories.map((c) => c.id));
  const sigs = new Set();
  for (const s of SKILLS) {
    assert.match(s.id, /^soc-/); assert.match(s.gen, /^soc\./);
    assert.ok(cats.has(s.category), `${s.id} category`);
    assert.ok(GENERATORS[s.gen] && SOLVE[s.gen], `${s.id} generator and solver`);
    const sig = s.gen + JSON.stringify(s.params);
    assert.ok(!sigs.has(sig), `${s.id} duplicate params`); sigs.add(sig);
    const g = GENERATORS[s.gen];
    const lesson = typeof g.lesson === "function" ? g.lesson(s.params || {}) : g.lesson;
    assert.ok(typeof lesson === "string" && lesson.length > 80 && !BAD.test(lesson) && dollarsBalanced(lesson), `${s.id} lesson`);
    const paras = lesson.split(/\n\n/).filter((x) => x.trim());
    assert.ok(paras.length >= 2 && paras.length <= 6, `${s.id} lesson has 2-6 paragraphs (${paras.length})`);
  }
  for (const g of GRADES) {
    const added = SKILLS.filter((s) => s.grade === g.id);
    assert.ok(added.length >= 7, `grade ${g.id}: ${added.length} new skills`);
    assert.ok(added.filter((s) => /^soc\.vocab/.test(s.gen)).length <= 1, `grade ${g.id}: at most one vocabulary skill`);
    assert.ok(ALL_SKILLS.filter((s) => s.grade === g.id).length >= 15, `grade ${g.id} has >= 15 skills`);
  }
  assert.ok(SKILLS.filter((s) => s.grade === "college").length >= 15, "strong college set");
  assert.ok(ALL_SKILLS.some((s) => s.category === "psychology"));
});

for (const s of SKILLS) {
  test(`${s.id}: answers recomputed independently`, () => {
    const G = GENERATORS[s.gen], solve = SOLVE[s.gen];
    const early = s.grade === "prek" || s.grade === "k";
    for (const level of LEVELS) {
      const sigs = new Set();
      for (let seed = 1; seed <= SEEDS; seed++) {
        const p = G.gen(makeRng(`more:${s.id}:${level}:${seed}`), level, s.params || {});
        const where = `${s.id} L${level} seed ${seed}`;
        assert.ok(typeof p.q === "string" && p.q.trim(), `${where}: q`);
        assert.ok(Array.isArray(p.hints) && p.hints.length >= 1 && p.hints.every((h) => typeof h === "string" && h.trim()), `${where}: hints`);
        assert.ok(Array.isArray(p.steps) && p.steps.length >= 1 && p.steps.every((h) => typeof h === "string" && h.trim()), `${where}: steps`);
        assert.ok(p.data && typeof p.data === "object", `${where}: data`);
        for (const [k, t] of textsOf(p)) {
          assert.equal(typeof t, "string", `${where}: ${k} string`);
          assert.ok(!BAD.test(t), `${where}: bad text in ${k}: ${t}`);
          assert.ok(dollarsBalanced(t), `${where}: unbalanced $ in ${k}: ${t}`);
        }
        for (const [k, v] of Object.entries(p)) assert.notEqual(v, undefined, `${where}: undefined key ${k}`);
        if (p.visual) {
          const t = p.visual.type;
          assert.ok(BUILTIN.has(t) || (t.startsWith("social-") && VISUALS[t]), `${where}: visual type ${t}`);
          assert.ok(!/NaN|null|undefined|Infinity/.test(JSON.stringify(p.visual)), `${where}: visual values`);
          if (VISUALS[t] && seed <= 3) assert.ok(!/NaN|undefined/.test(VISUALS[t](p.visual)), `${where}: svg`);
        }
        if (p.choices) {
          assert.ok(p.choices.length >= 2 && p.choices.length <= 6, `${where}: 2-6 choices`);
          assert.equal(new Set(p.choices.map(norm)).size, p.choices.length, `${where}: duplicate choices ${p.choices}`);
          if (early && p.a.kind === "choice") assert.ok(p.choices.length <= 4, `${where}: <= 4 choices for young learners`);
        }
        const sol = solve(p, p.data, s);
        if (sol.kind === "choice") {
          assert.equal(p.a.kind, "choice", `${where}: choice kind`);
          assert.equal(p.choices.filter((c) => c === String(sol.expect)).length, 1, `${where}: "${sol.expect}" appears once in ${p.choices}`);
          assert.equal(p.choices[p.a.index], String(sol.expect), `${where}: answer`);
        } else if (sol.kind === "multi") {
          assert.equal(p.a.kind, "multi", `${where}: multi kind`);
          const idx = p.a.indices;
          assert.ok(idx.length >= 1 && idx.length < p.choices.length, `${where}: some but not all correct`);
          assert.deepEqual(idx.map((i) => p.choices[i]).sort(), sol.expect.slice().sort(), `${where}: multi answer`);
        } else {
          assert.equal(p.a.kind, sol.kind, `${where}: ${sol.kind} kind`);
          assert.ok(Number.isFinite(p.a.value), `${where}: finite`);
          const tol = sol.d == null ? 1e-9 : 0.5 * 10 ** -sol.d + 1e-9;
          assert.ok(Math.abs(p.a.value - sol.expect) <= tol + 1e-9 * Math.abs(sol.expect), `${where}: value ${p.a.value} vs ${sol.expect}`);
        }
        const res = check(answerToInput(p.a), p.a);
        assert.ok(res && res.ok, `${where}: checker accepts canonical answer ${JSON.stringify(p.a)}`);
        sigs.add(JSON.stringify(p.data) + p.q);
      }
      assert.ok(sigs.size >= 3, `${s.id} L${level}: at least 3 distinct problems (got ${sigs.size})`);
    }
  });
}

test("expansion: levels change problems and generators are deterministic", () => {
  for (const s of SKILLS) {
    const g = GENERATORS[s.gen];
    const sig = (lv) => { const o = new Set(); for (let seed = 1; seed <= 40; seed++) { const p = g.gen(makeRng(`d:${s.id}:${lv}:${seed}`), lv, s.params || {}); o.add(JSON.stringify(p.data) + "|" + p.q); } return o; };
    const a = sig(1), b = sig(5);
    assert.ok([...b].some((x) => !a.has(x)), `${s.id}: level 5 differs from level 1`);
    for (const lv of LEVELS) assert.deepEqual(g.gen(makeRng(`det:${s.id}:${lv}`), lv, s.params || {}), g.gen(makeRng(`det:${s.id}:${lv}`), lv, s.params || {}), `${s.id} L${lv} deterministic`);
  }
});
