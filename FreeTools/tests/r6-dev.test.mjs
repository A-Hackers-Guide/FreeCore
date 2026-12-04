import test from "node:test";
import assert from "node:assert/strict";
import * as D from "../lib/r6dev.js";

test("regex explainer: tokens, quantifiers, groups, classes and flags", () => {
  const r = D.explainRegex("^\\d{3}-\\d{4}$", "g");
  assert.equal(r.error, "");
  assert.deepEqual(r.items.map((x) => x.src), ["^", "\\d{3}", "-", "\\d{4}", "$"]);
  assert.match(r.items[1].desc, /digit.*exactly 3 times/i);
  assert.match(r.flags[0].desc, /global/);
  const g = D.explainRegex("(?<year>\\d{4})-(?:0[1-9]|1[0-2])");
  assert.match(g.items[0].desc, /group 1, named “year”/);
  assert.equal(g.items[1].depth, 1);
  assert.ok(g.items.some((x) => x.src === "|" && /OR/.test(x.desc)));
  assert.ok(g.items.some((x) => x.src === "[1-9]" && /One of: 1 to 9/.test(x.desc)));
  const c = D.explainRegex("[^a-z_]+?");
  assert.equal(c.items[0].src, "[^a-z_]+?");
  assert.match(c.items[0].desc, /Any character except: a to z, “_”, one or more times \(as few as possible\)/);
  const lit = D.explainRegex("colou?r");
  assert.deepEqual(lit.items.map((x) => x.src), ["colo", "u?", "r"]);
  assert.match(D.explainRegex("(?<=\\$)\\d+").items[0].desc, /Preceded by/);
  assert.match(D.explainRegex("\\bcat\\b").items[0].desc, /word boundary/);
  assert.match(D.explainRegex("a{2,}").items[0].desc, /2 or more times/);
  assert.match(D.explainRegex("\\u{1F600}", "u").items[0].desc, /U\+1F600/);
});
test("regex explainer: invalid, empty and huge input never throw", () => {
  assert.ok(D.explainRegex("(abc").error);
  assert.ok(D.explainRegex("*a").items[0].desc.includes("nothing to repeat"));
  assert.deepEqual(D.explainRegex("").items, []);
  assert.deepEqual(D.explainRegex(null).items, []);
  assert.ok(D.explainRegex("a".repeat(6000)).error);
  assert.doesNotThrow(() => D.explainRegex("[\\]]\\"));
  assert.doesNotThrow(() => D.explainRegex("((((((((a))))))))".repeat(50)));
});

test("ID inspector: ULID round trip and known values", () => {
  assert.equal(D.ulidTime("01ARZ3NDEKTSV4RRFFQ69G5FAV"), 1469922850259);
  assert.equal(D.ulidEncodeTime(1469922850259), "01ARZ3NDEK");
  const id = D.ulid(1469918176385, () => new Uint8Array(16));
  assert.equal(id, "01ARYZ6S41" + "0".repeat(16));
  assert.equal(D.ulidTime(id), 1469918176385);
  assert.ok(Number.isNaN(D.ulidTime("nope")));
  assert.throws(() => D.ulidEncodeTime(-1));
  const fresh = D.ulid();
  assert.match(fresh, /^[0-9A-HJKMNP-TV-Z]{26}$/);
});
test("ID inspector: UUID v1, v4, v7, ObjectId and snowflake", () => {
  const v7 = D.inspectId("017F22E2-79B0-7CC3-98C4-DC0C0C07398F");
  assert.match(v7.kind, /v7/); assert.equal(v7.ms, 1645557742000);
  const v1 = D.inspectId("C232AB00-9414-11EC-B3C8-9F6BDECED846");
  assert.match(v1.kind, /v1/); assert.equal(new Date(v1.ms).toISOString(), "2022-02-22T19:22:22.000Z");
  const v4 = D.inspectId("{550e8400-e29b-41d4-a716-446655440000}");
  assert.match(v4.kind, /v4 \(random\)/); assert.equal(v4.canonical, "550e8400-e29b-41d4-a716-446655440000");
  assert.equal(D.inspectId("00000000-0000-0000-0000-000000000000").kind, "UUID (nil)");
  const oid = D.inspectId("507f1f77bcf86cd799439011");
  assert.equal(new Date(oid.ms).toISOString(), "2012-10-17T21:13:27.000Z");
  const sf = D.inspectId("175928847299117063", { epoch: 1420070400000 });
  assert.equal(new Date(sf.ms).toISOString(), "2016-04-30T11:18:25.796Z");
  assert.equal(D.inspectId(""), null);
  assert.equal(D.inspectId("hello world").kind, "unknown");
  assert.equal(D.inspectId("x".repeat(500)).kind, "unknown");
  assert.match(D.inspectId("V1StGXR8_Z5jdHi6B-myT").kind, /NanoID/);
});

test("CSS specificity follows Selectors Level 4", () => {
  const s = (x) => D.specificityOne(x);
  assert.deepEqual(s("#nav .item a:hover"), [1, 2, 1]);
  assert.deepEqual(s("ul li::before"), [0, 0, 3]);
  assert.deepEqual(s("p:first-line"), [0, 0, 2]);
  assert.deepEqual(s(":where(#a) p"), [0, 0, 1]);
  assert.deepEqual(s(":is(#a, .b) p"), [1, 0, 1]);
  assert.deepEqual(s("*"), [0, 0, 0]);
  assert.deepEqual(s("a[href^='http']:not(.x)"), [0, 2, 1]);
  assert.deepEqual(s("li:nth-child(2n+1 of .important)"), [0, 2, 1]);
  assert.deepEqual(s("div > p + span ~ em"), [0, 0, 4]);
  assert.deepEqual(s("input[type=\"text\"]:focus-visible"), [0, 2, 1]);
  const list = D.specificity("a, .b , #c");
  assert.deepEqual(list.map((x) => x.spec), [[0, 0, 1], [0, 1, 0], [1, 0, 0]]);
  assert.deepEqual(D.specificity(":is(a, b), c").map((x) => x.selector), [":is(a, b)", "c"]);
  assert.deepEqual(D.specificity(""), []);
  assert.doesNotThrow(() => D.specificity("(((([[[".repeat(1000)));
  assert.ok(D.cmpSpec([1, 0, 0], [0, 9, 9]) > 0);
});

test("HTML to JSX", () => {
  const r = D.htmlToJsx('<label for="n" class="big">Name</label><input id="n" type="checkbox" checked disabled style="margin-top: 4px; color:red"><br>');
  assert.match(r.jsx, /^<>/);
  assert.match(r.jsx, /<label htmlFor="n" className="big">/);
  assert.match(r.jsx, /<input id="n" type="checkbox" defaultChecked disabled style=\{\{ marginTop: "4px", color: "red" \}\} \/>/);
  assert.match(r.jsx, /<br \/>/);
  const ev = D.htmlToJsx('<button onclick="go()">Go {now}</button>');
  assert.match(ev.jsx, /onClick=\{\(\) => \{ go\(\) \}\}/);
  assert.match(ev.jsx, /Go \{"\{"\}now\{"\}"\}/);
  assert.ok(ev.warnings.length);
  assert.match(D.htmlToJsx("<!-- hi --><p>x</p>").jsx, /\{\/\* hi \*\/\}/);
  assert.match(D.htmlToJsx('<svg viewBox="0 0 1 1"><path stroke-width="2" xlink:href="#a"/></svg>').jsx, /viewBox="0 0 1 1".*\n.*strokeWidth="2" xlinkHref="#a" \/>/);
  assert.match(D.htmlToJsx("<div><p>open").jsx, /<\/p>\n<\/div>$/);
  assert.match(D.htmlToJsx('<p title=\'say "hi"\'>x</p>').jsx, /title=\{"say \\"hi\\""\}/);
  assert.equal(D.styleToObject("-webkit-transform: none; --x: 1"), '{{ WebkitTransform: "none", "--x": "1" }}');
  assert.equal(D.htmlToJsx("").jsx, "");
  assert.equal(D.htmlToJsx(null).jsx, "");
  assert.ok(D.htmlToJsx("x".repeat(600000)).warnings.length);
});

test("CSV to SQL and back", () => {
  const r = D.csvToSql("id,name,price,active,joined\n1,Ann,9.5,true,2024-01-02\n2,O'Neil,10,false,\n", { table: "people" });
  assert.equal(r.rows, 2);
  assert.deepEqual(r.cols.map((c) => c.type), ["INTEGER", "TEXT", "REAL", "BOOLEAN", "DATE"]);
  assert.match(r.sql, /CREATE TABLE people \(\n  id INTEGER,/);
  assert.match(r.sql, /INSERT INTO people \(id, name, price, active, joined\) VALUES \(1, 'Ann', 9.5, TRUE, '2024-01-02'\);/);
  assert.match(r.sql, /\(2, 'O''Neil', 10, FALSE, NULL\)/);
  const my = D.csvToSql("order,first name\n1,a\n2,b\n3,c", { dialect: "backtick", rowsPer: 2, create: false, table: "my table" });
  assert.match(my.sql, /^INSERT INTO `my table` \(`order`, `first name`\) VALUES\n  \('1'|^INSERT INTO `my table` \(`order`, `first name`\) VALUES\n  \(1, 'a'\),\n  \(2, 'b'\);/);
  assert.equal(my.sql.split("INSERT").length - 1, 2);
  assert.equal(D.csvToSql("").sql, "");
  assert.equal(D.inferType(["007", "1"]), "TEXT"); // leading zeros stay text
  const back = D.sqlToRows(r.sql);
  assert.equal(back.length, 1);
  assert.deepEqual(back[0].cols, ["id", "name", "price", "active", "joined"]);
  assert.deepEqual(back[0].rows[1], ["2", "O'Neil", "10", "FALSE", null]);
  const multi = D.sqlToRows("insert into `t` values (1,'a,b'),(2, 'it''s (fine)');");
  assert.deepEqual(multi[0].rows, [["1", "a,b"], ["2", "it's (fine)"]]);
  assert.equal(multi[0].cols, null);
  assert.deepEqual(D.sqlToRows("select 1"), []);
  assert.deepEqual(D.sqlToRows(undefined), []);
});

test("CSS grid builder", () => {
  assert.ok(D.checkAreas([["h", "h"], ["s", "m"]]).ok);
  const bad = D.checkAreas([["a", "b"], ["b", "a"]]);
  assert.equal(bad.ok, false); assert.deepEqual(bad.bad.sort(), ["a", "b"]);
  const css = D.gridCSS({ columns: ["200px", "1fr"], rows: ["auto", "1fr"], colGap: "8px", rowGap: "8px", areas: [["header", "header"], ["side", "main"]] });
  assert.match(css, /grid-template-columns: 200px 1fr;/);
  assert.match(css, /gap: 8px;/);
  assert.match(css, /"header header"\n    "side main";/);
  assert.match(css, /\.side \{ grid-area: side; \}/);
  assert.match(D.gridCSS({ colGap: "1rem", rowGap: "2rem" }), /gap: 2rem 1rem;/);
  assert.equal(D.gridHTML(null, "g", 2), '<div class="g">\n  <div>1</div>\n  <div>2</div>\n</div>');
  assert.equal(D.gridHTML(null, "g", NaN), '<div class="g">\n</div>');
  assert.ok(D.validTrack("minmax(100px, 1fr)"));
  assert.ok(D.validTrack("repeat(auto-fill, minmax(120px, 1fr))"));
  assert.ok(!D.validTrack("12 apples"));
  assert.match(D.gridHTML([["a", "."], ["b", "b"]]), /<div class="a">a<\/div>\n  <div class="b">b<\/div>/);
});

test("SVG path parse, absolute/relative, bbox and transform", () => {
  const p = D.parsePath("M10 10 h 20 v 20 z");
  assert.equal(D.serializePath(D.toAbsolute(p)), "M10 10H30V30Z");
  assert.equal(D.serializePath(D.toRelative(D.parsePath("M10 10 L30 10 L30 30 Z"))), "M10 10l20 0l0 20z");
  const g = D.pathGeometry(p);
  assert.deepEqual([g.x, g.y, g.w, g.h], [10, 10, 20, 20]);
  assert.ok(Math.abs(g.length - (20 + 20 + Math.hypot(20, 20))) < 1e-9);
  const arc = D.pathGeometry(D.parsePath("M0 0 A10 10 0 0 1 20 0"));
  assert.ok(Math.abs(arc.y + 10) < 0.05 && Math.abs(arc.w - 20) < 1e-6, JSON.stringify(arc)); // half circle bulges up to y = -10
  assert.ok(Math.abs(arc.length - Math.PI * 10) < 0.05);
  assert.deepEqual(D.parsePath("M0 0a1 1 0 001 1").map((c) => c.a), [[0, 0], [1, 1, 0, 0, 0, 1, 1]]); // packed arc flags "001" = large 0, sweep 0, x 1
  assert.deepEqual(D.parsePath("M1 2 3 4").map((c) => c.c), ["M", "L"]); // extra pairs after M are lines
  assert.equal(D.serializePath(D.transformPath(D.parsePath("M0 0L10 5"), { dx: 1, dy: 1, sx: 2 })), "M1 1L21 11");
  assert.equal(D.serializePath([{ c: "M", a: [0.5, -0.25] }]), "M.5-.25");
  assert.throws(() => D.parsePath("10 10"), /start with M/);
  assert.throws(() => D.parsePath("M10"), /needs 2/);
  assert.throws(() => D.parsePath("M0 0 X"), /Unexpected/);
  assert.deepEqual(D.parsePath(""), []);
  assert.equal(D.pathGeometry([]), null);
});

test("check digits: Luhn, ISBN, EAN/UPC, ISSN, IBAN", () => {
  assert.ok(D.luhnValid("79927398713"));
  assert.ok(!D.luhnValid("79927398710"));
  assert.equal(D.luhnDigit("7992739871"), "3");
  assert.equal(D.isbn10Digit("030640615"), "2");
  assert.equal(D.isbn10Digit("080442957"), "X");
  assert.equal(D.gtinDigit("978030640615"), "7");
  assert.equal(D.gtinDigit("400638133393"), "1");
  assert.equal(D.gtinDigit("03600029145"), "2");
  assert.equal(D.issnDigit("0317847"), "1");
  assert.ok(D.ibanCheck("GB82 WEST 1234 5698 7654 32").ok);
  assert.ok(!D.ibanCheck("GB82 WEST 1234 5698 7654 33").ok);
  assert.match(D.ibanCheck("GB82 WEST 1234").why, /22 characters/);
  assert.ok(D.ibanCheck("DE89370400440532013000").ok);
  const isbn = D.checkCode("978-0-306-40615-7");
  assert.ok(isbn.some((x) => /ISBN-13/.test(x.kind) && x.ok));
  assert.ok(D.checkCode("0-306-40615-2").some((x) => /ISBN-10/.test(x.kind) && x.ok));
  assert.ok(D.checkCode("036000291452").some((x) => /UPC-A/.test(x.kind) && x.ok));
  assert.ok(D.checkCode("0317-8471").some((x) => /ISSN/.test(x.kind) && x.ok));
  const wrong = D.checkCode("4006381333932").find((x) => /EAN-13/.test(x.kind));
  assert.equal(wrong.ok, false); assert.equal(wrong.expected, "1");
  assert.deepEqual(D.checkCode(""), []);
  assert.equal(D.checkCode("hello")[0].kind, "Unknown");
  assert.doesNotThrow(() => D.checkCode("9".repeat(100000)));
});
