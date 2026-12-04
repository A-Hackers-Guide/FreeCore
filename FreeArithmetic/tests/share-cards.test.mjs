// FreeMessenger cards for FreeArithmetic (ui/cards.js): practice challenges and
// worksheets pass core's validateCard, their routes round-trip through the
// receiving side (parseBeat / readWorksheetQuery), worksheets that can't be
// written exactly in 512 characters get no card, and hostile input is refused.
// Run: node --test tests/share-cards.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCard, cleanRoute, CARD_LIMITS } from "../../core/messenger.js";
import { practiceCard, parseBeat, BEAT_MAX, worksheetCard, worksheetRoute, readWorksheetQuery, worksheetTooBig, WS_DEFAULTS } from "../ui/cards.js";

// The router's view of a route: path params and the query object (app.js makeRouter).
function parse(route) {
  const [path, qs = ""] = route.slice(1).split("?");
  return { seg: path.split("/").slice(1).map(decodeURIComponent), q: Object.fromEntries(new URLSearchParams(qs)) };
}
const sk = { id: "m3-mult-facts", name: "Multiplication facts to 10 × 10", area: "math", grade: "3" };

test("practice card: Beat my score in <skill>, route to the skill with ?beat=", () => {
  const c = practiceCard(sk, 17, 20);
  assert.deepEqual(validateCard(c), c);
  assert.equal(c.app, "math");
  assert.equal(c.kind, "practice");
  assert.equal(c.title, "Beat my score in Multiplication facts to 10 × 10");
  assert.equal(c.subtitle, "17 of 20 right · Maths · Grade 3");
  assert.equal(cleanRoute(c.route), c.route);
  const { seg, q } = parse(c.route);
  assert.deepEqual(seg, ["skill", sk.id]);
  assert.equal(parseBeat(q.beat), 17);
  assert.equal(q.a, "math");
  assert.deepEqual(c.data, { score: 17, total: 20 });
  for (const id of ["sl-cells.2", "a/b:c+d", "x"]) assert.deepEqual(parse(practiceCard({ ...sk, id }, 1, 2).route).seg, ["skill", id]);
});

test("practice card refuses hostile skills and scores", () => {
  for (const id of ["", "a b", "<x>", "javascript:alert(1)", "__proto__", "constructor", "x".repeat(200), "a\nb", 5, null])
    assert.equal(practiceCard({ ...sk, id }, 3, 5), null, JSON.stringify(id));
  for (const s of [-1, NaN, "x", Infinity, null, undefined]) assert.equal(practiceCard(sk, s, 5), null, String(s));
  assert.equal(parse(practiceCard(sk, 1e9, 5).route).q.beat, String(BEAT_MAX), "clamped");
  assert.equal(parse(practiceCard({ ...sk, area: "evil" }, 1, 2).route).q.a, undefined, "unknown area left out");
  const t = practiceCard({ ...sk, name: "<img onerror=alert(1)>‮\n" + "y".repeat(500) }, 1, 2);
  assert.deepEqual(validateCard(t), t);
  assert.ok(!/[\n‮]/.test(t.title) && Array.from(t.title).length <= CARD_LIMITS.title);
  assert.equal(practiceCard({ ...sk, name: "" }, 1, 2).title, "Beat my score in this skill");
  assert.equal(practiceCard(null, 1, 2), null);
});

test("parseBeat: a plain whole number, clamped", () => {
  assert.equal(parseBeat("0"), 0);
  assert.equal(parseBeat("42"), 42);
  assert.equal(parseBeat("007"), 7);
  assert.equal(parseBeat("999999999"), BEAT_MAX);
  assert.equal(parseBeat(12), 12);
  for (const v of [undefined, null, "", " 4", "4 ", "-1", "+4", "4.5", "1e3", "0x10", "Infinity", "NaN", "4,5", "١٢", "9".repeat(20), {}, [4], true, -3, 2.5, NaN])
    assert.equal(parseBeat(v), null, JSON.stringify(v));
});

const ws = { area: "math", grade: "3", cat: "mult", catName: "Multiplication", skills: ["m3-mult-facts", "m3-mult-arrays"], seed: "k3x9z", title: "Friday quiz: × facts", n: 20, lv: 3, cols: 3, key: false, nl: true, wk: false };

test("worksheet card: every setting in the route, read back exactly", () => {
  const c = worksheetCard(ws);
  assert.deepEqual(validateCard(c), c);
  assert.equal(c.kind, "worksheet");
  assert.equal(c.title, "Worksheet: Friday quiz: × facts");
  assert.match(c.subtitle, /Grade 3 · Multiplication · 20 questions · seed k3x9z/);
  assert.ok(c.route.length <= CARD_LIMITS.route);
  const { seg, q } = parse(c.route);
  assert.deepEqual(seg, ["worksheet"]);
  const back = readWorksheetQuery(q);
  for (const k of ["area", "grade", "cat", "skills", "seed", "title", "n", "lv", "cols", "key", "nl", "wk"]) assert.deepEqual(back[k], ws[k], k);
  // Defaults: "all skills" and no title stay out of the route.
  const plain = worksheetCard({ ...ws, cat: "", skills: [], title: "", key: true, wk: true });
  const pq = parse(plain.route).q;
  assert.equal(pq.sk, undefined);
  assert.equal(pq.t, undefined);
  assert.equal(plain.title, "Maths worksheet");
  assert.deepEqual(readWorksheetQuery(pq).skills, []);
});

test("worksheet card: skipped (null) when the settings don't fit or can't be written exactly", () => {
  const many = Array.from({ length: 40 }, (_, i) => "science-skill-number-" + i);
  assert.ok(worksheetRoute({ ...ws, skills: many }).length > CARD_LIMITS.route);
  assert.equal(worksheetCard({ ...ws, skills: many }), null);
  assert.match(worksheetTooBig({ ...ws, skills: many }), /too many settings/);
  for (const bad of [{ seed: "" }, { seed: "has space" }, { seed: "x".repeat(13) }, { seed: "javascript:" }, { area: "evil" }, { grade: "99" }, { n: 13 }, { lv: 9 }, { cols: 4 },
    { skills: ["a,b"] }, { skills: ["<x>"] }, { cat: "a b" }, { title: "line\nbreak" }, { title: "x".repeat(81) }]) {
    assert.equal(worksheetCard({ ...ws, ...bad }), null, JSON.stringify(bad));
    assert.match(worksheetTooBig({ ...ws, ...bad }), /can't be put in a chat card|too many settings/);
  }
  const ascii = worksheetCard({ ...ws, title: "javascript:alert(1)" });
  assert.equal(ascii, null, "core refuses a script-looking route, so no card");
});

test("readWorksheetQuery: hostile links fall back to safe defaults", () => {
  const q = readWorksheetQuery({ area: "../x", grade: "<b>", cat: "a b", sk: "ok-1,<x>,__proto__,ok-1," + "y".repeat(200), seed: "javascript:alert(1)", t: "a‮b\n" + "z".repeat(300),
    n: "1e3", lv: "-1", cols: "0x2", key: "yes", nl: "0", wk: "1", __proto__: { polluted: 1 } });
  assert.equal(q.area, "");
  assert.equal(q.grade, "");
  assert.equal(q.cat, "");
  assert.deepEqual(q.skills, ["ok-1"]);
  assert.equal(q.seed, "");
  assert.ok(!/[\n‮]/.test(q.title) && Array.from(q.title).length <= 80);
  assert.equal(q.n, WS_DEFAULTS.n);
  assert.equal(q.lv, WS_DEFAULTS.lv);
  assert.equal(q.cols, WS_DEFAULTS.cols);
  assert.equal(q.key, true);
  assert.equal(q.nl, false);
  assert.equal(q.wk, true);
  assert.equal({}.polluted, undefined);
  assert.deepEqual(readWorksheetQuery(), { ...readWorksheetQuery({}) });
  assert.equal(readWorksheetQuery({ sk: Array.from({ length: 100 }, (_, i) => "s" + i).join(",") }).skills.length, 60);
  // Old share links (area, grade, seed only) still work.
  const old = readWorksheetQuery({ area: "science", grade: "k", seed: "abc123" });
  assert.deepEqual([old.area, old.grade, old.seed, old.n], ["science", "k", "abc123", 12]);
});
