// Round 7 audit of the developer tools: known answers from published references, plus
// empty / huge / invalid input that must never throw, freeze or show NaN / undefined / Infinity.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as D from "../lib/r6dev.js";

const BAD_TEXT = /NaN|undefined|Infinity|\bnull\b/;
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const timed = (f, ms = 2000) => { const t = Date.now(); const r = f(); assert.ok(Date.now() - t < ms, `took ${Date.now() - t} ms`); return r; };

/* ------------------------------------------------------------- check digits */
test("check digits: published examples", () => {
  assert.ok(D.checkCode("0-306-40615-2").some((x) => /ISBN-10/.test(x.kind) && x.ok));
  assert.ok(D.checkCode("0-8044-2957-X").some((x) => /ISBN-10/.test(x.kind) && x.ok));
  assert.ok(D.checkCode("0-306-40615-3").some((x) => /ISBN-10/.test(x.kind) && !x.ok && x.expected === "2"));
  assert.ok(D.checkCode("978-0-306-40615-7").some((x) => /ISBN-13/.test(x.kind) && x.ok));
  assert.ok(D.checkCode("036000291452").some((x) => /UPC-A/.test(x.kind) && x.ok));
  assert.ok(D.checkCode("96385074").some((x) => /EAN-8/.test(x.kind) && x.ok));
  assert.ok(D.checkCode("0378-5955").some((x) => /ISSN/.test(x.kind) && x.ok));
  assert.equal(D.issnDigit("0378595"), "5");
  assert.ok(D.luhnValid("79927398713"));
  assert.ok(!D.luhnValid("79927398712"));
  assert.ok(D.luhnValid("4111 1111 1111 1111"));
  for (const iban of ["GB82WEST12345698765432", "DE89370400440532013000", "FR1420041010050500013M02606", "NL91ABNA0417164300", "gb82 west 1234 5698 7654 32"]) assert.ok(D.ibanCheck(iban).ok, iban);
  assert.equal(D.ibanCheck("GB82WEST12345698765432").formatted, "GB82 WEST 1234 5698 7654 32");
  assert.ok(!D.ibanCheck("GB28WEST12345698765432").ok);
});
test("check digits: short, odd and huge input never show null / NaN", () => {
  for (const s of ["5", "0", "12", "X", "--", "   ", "978", "1".repeat(9), "123456789X", "GB", "GB00", "9".repeat(200000), "abc 123"]) {
    const r = D.checkCode(s);
    for (const x of r) assert.doesNotMatch(String(x.note) + String(x.kind), BAD_TEXT, s);
  }
  assert.match(D.checkCode("5")[0].note, /at least 2 digits/);
  assert.equal(D.gtinDigit("12345678"), null); // an 8-digit body isn't any GTIN length
  assert.equal(D.gtinDigit("1234567"), "0");
  assert.equal(D.gtinDigit("0360002914"), null);
  assert.equal(D.luhnDigit(""), null);
});

/* ------------------------------------------------------------- ID inspector */
test("ID inspector: ULID time decoding (reference library examples)", () => {
  assert.equal(D.ulidTime("01ARYZ6S41TSV4RRFFQ69G5FAV"), 1469918176385);
  assert.equal(D.ulidEncodeTime(1469918176385), "01ARYZ6S41");
  assert.equal(D.ulidTime("01ARZ3NDEKTSV4RRFFQ69G5FAV"), 1469922850259); // the spec's sample ID
  assert.equal(D.ulidTime("01aryz6s41tsv4rrffq69g5fav"), 1469918176385);
  assert.equal(D.ulidTime("7ZZZZZZZZZZZZZZZZZZZZZZZZZ"), 2 ** 48 - 1);
  assert.ok(Number.isNaN(D.ulidTime("8ZZZZZZZZZZZZZZZZZZZZZZZZZ"))); // overflows 48 bits
  const r = D.inspectId("01ARYZ6S41TSV4RRFFQ69G5FAV");
  assert.equal(r.kind, "ULID"); assert.equal(r.ms, 1469918176385);
  assert.equal(r.fields[0][1], "2016-07-30T22:36:16.385Z");
});
test("ID inspector: RFC 9562 UUID examples and 12-byte object IDs", () => {
  const v1 = D.inspectId("C232AB00-9414-11EC-B3C8-9F6BDECED846");
  const v6 = D.inspectId("1EC9414C-232A-6B00-B3C8-9F6BDECED846");
  const v7 = D.inspectId("017F22E2-79B0-7CC3-98C4-DC0C0C07398F");
  for (const u of [v1, v6]) assert.equal(new Date(u.ms).toISOString(), "2022-02-22T19:22:22.000Z");
  assert.equal(v7.ms, 1645557742000);
  assert.match(v6.kind, /v6/);
  assert.ok(v1.fields.some(([k, v]) => k === "Clock sequence" && v === String(0x33c8)));
  assert.ok(v1.fields.some(([k, v]) => k === "Variant" && /RFC/.test(v)));
  assert.match(D.inspectId("ffffffff-ffff-ffff-ffff-ffffffffffff").kind, /max/);
  const oid = D.inspectId("507f1f77bcf86cd799439011");
  assert.equal(oid.ms, 0x507f1f77 * 1000);
  assert.equal(oid.kind, "Object ID (12 bytes)");
  assert.ok(oid.fields.some(([k, v]) => k === "Counter" && v === String(0x439011)));
  assert.equal(D.inspectId("000000000000000000000000").ms, 0);
  const sf = D.inspectId(String((100000000000n << 22n) | (5n << 12n) | 7n), { epoch: 1420070400000 });
  assert.equal(sf.ms, 1420070400000 + 100000000000);
  assert.ok(sf.fields.some(([k, v]) => k === "Worker / machine" && v === "5"));
  assert.ok(sf.fields.some(([k, v]) => k === "Sequence" && v === "7"));
  assert.equal(D.inspectId("175928847299117063", { epoch: 1420070400000 }).fields[0][1], "2016-04-30T11:18:25.796Z");
});
test("ID inspector: odd input never throws or shows NaN", () => {
  for (const s of ["", " ", "{", "0".repeat(32), "f".repeat(32), "1".repeat(20), "99999999999999999999", "x".repeat(1000000), "01ARYZ6S41TSV4RRFFQ69G5FA!", "\u0000"]) {
    const r = D.inspectId(s);
    if (r) for (const [k, v] of r.fields) assert.doesNotMatch(String(k) + String(v), BAD_TEXT, s);
  }
  assert.equal(D.inspectId(undefined), null);
});

/* ---------------------------------------------------------- CSS specificity */
test("CSS specificity: Selectors Level 4 rules", () => {
  const s = (x) => D.specificityOne(x);
  assert.deepEqual(s("#a .b c:hover::before"), [1, 2, 2]);
  assert.deepEqual(s(":is(#a, .b, c)"), [1, 0, 0]);
  assert.deepEqual(s(":not(.a, #b) p"), [1, 0, 1]);
  assert.deepEqual(s(":has(> img, .x .y)"), [0, 2, 0]);
  assert.deepEqual(s(":where(#a, .b) span"), [0, 0, 1]);
  assert.deepEqual(s(":is(:where(#a), .b)"), [0, 1, 0]);
  assert.deepEqual(s("svg|a"), [0, 0, 1]); // a namespace prefix isn't a type
  assert.deepEqual(s("*|*"), [0, 0, 0]);
  assert.deepEqual(s('a:not([title=")"]):hover'), [0, 2, 1]);
  assert.deepEqual(s("::slotted(.x)"), [0, 1, 1]);
  assert.deepEqual(s(":host(.dark)"), [0, 2, 0]);
  assert.deepEqual(s("li:nth-last-child(odd of #x, .y)"), [1, 1, 1]);
  assert.deepEqual(s("A:HOVER::BEFORE"), [0, 1, 2]);
  assert.deepEqual(s("p::first-letter"), [0, 0, 2]);
  assert.deepEqual(s(".a\\:b"), [0, 1, 0]); // escaped colon stays part of the class name
});
test("CSS specificity: deep nesting and huge input don't overflow or freeze", () => {
  assert.doesNotThrow(() => timed(() => D.specificity(":is(".repeat(20000))));
  assert.doesNotThrow(() => timed(() => D.specificity(".a".repeat(500000))));
  assert.doesNotThrow(() => D.specificity(":not(" + "[x='".repeat(100)));
  assert.deepEqual(D.specificity(",,,"), []);
});

/* ------------------------------------------------------------- HTML to JSX */
test("HTML to JSX: attributes, styles, void tags, comments", () => {
  const j = (x) => D.htmlToJsx(x).jsx;
  assert.equal(j('<label for="a" class="b c">x</label>'), '<label htmlFor="a" className="b c">\n  x\n</label>');
  assert.equal(j('<img src="a.png" alt="">'), '<img src="a.png" alt="" />');
  assert.equal(j("<div/>"), "<div />");
  assert.equal(j('<input type="checkbox" checked="checked" disabled>'), '<input type="checkbox" defaultChecked disabled />');
  assert.equal(j('<p style="background-color: red; line-height: 1.5; --gap: 4px">x</p>').split("\n")[0], '<p style={{ backgroundColor: "red", lineHeight: 1.5, "--gap": "4px" }}>');
  assert.equal(j('<div onmouseover="go()" ondblclick="x()"></div>').split("\n")[0], "<div onMouseOver={() => { go() }} onDoubleClick={() => { x() }}>");
  assert.equal(j('<td colspan="2" tabindex="0"></td>').split("\n")[0], '<td colSpan="2" tabIndex="0">');
  assert.equal(j("<!-- a */ b --><p>x</p>"), "<>\n  {/* a * / b */}\n  <p>\n    x\n  </p>\n</>");
  assert.equal(j('<p title=\'a &amp; "b"\'>x</p>').split("\n")[0], '<p title={"a & \\"b\\""}>');
});
test("HTML to JSX: case, SVG tags, raw text, whitespace and roots", () => {
  const j = (x) => D.htmlToJsx(x).jsx;
  assert.equal(j('<DIV CLASS="a"></DIV>'), '<div className="a">\n</div>');
  assert.match(j("<svg><lineargradient id='g'></lineargradient><clippath/></svg>"), /<linearGradient id="g">\n\s*<\/linearGradient>\n\s*<clipPath \/>/);
  assert.equal(j("<style>a{color:red}</style>"), '<style>\n  {"a{color:red}"}\n</style>');
  assert.equal(j("<script>if (a<b) { x() }</script>"), '<script>\n  {"if (a<b) { x() }"}\n</script>');
  assert.equal(j("<pre><code>a\n  b</code></pre>"), '<pre>\n  <code>\n    {"a\\n  b"}\n  </code>\n</pre>');
  // Spaces between words and inline tags survive (JSX would otherwise drop them).
  assert.equal(j("<p>Hello <b>big</b> <i>world</i>!</p>"), '<p>\n  Hello{" "}\n  <b>\n    big\n  </b>\n  {" "}\n  <i>\n    world\n  </i>\n  !\n</p>');
  assert.equal(j("just text"), "<>\n  just text\n</>");
  assert.equal(j("<p>a < b {c}</p>"), '<p>\n  a &lt; b {"{"}c{"}"}\n</p>');
  assert.equal(j('<?xml version="1.0"?><svg></svg>'), "<svg>\n</svg>");
});
test("HTML to JSX: huge, deep and broken input", () => {
  const deep = timed(() => D.htmlToJsx("<div>".repeat(90000)));
  assert.ok(deep.jsx.length < 30000000);
  assert.doesNotThrow(() => timed(() => D.htmlToJsx("<p>x</p>".repeat(60000))));
  assert.doesNotThrow(() => timed(() => D.htmlToJsx("<a " + "b ".repeat(200000))));
  assert.doesNotThrow(() => timed(() => D.htmlToJsx("<script>".repeat(50000))));
  assert.doesNotThrow(() => D.htmlToJsx("</p></div><<>>"));
  assert.doesNotMatch(D.htmlToJsx("<p>").jsx + D.htmlToJsx("</x>").jsx, BAD_TEXT);
});

/* ------------------------------------------------------------- CSV ⇄ SQL */
test("CSV to SQL: quoted commas, newlines, doubled quotes and apostrophes", () => {
  const csv = 'name,note,n\n"Smith, J","He said ""hi""\nline 2",1\nO\'Neil,it\'s,2\n';
  const r = D.csvToSql(csv, { table: "t", create: false });
  assert.equal(r.sql, "INSERT INTO t (name, note, n) VALUES ('Smith, J', 'He said \"hi\"\nline 2', 1);\nINSERT INTO t (name, note, n) VALUES ('O''Neil', 'it''s', 2);\n");
  const back = D.sqlToRows(r.sql);
  assert.deepEqual(back[0].rows, [["Smith, J", 'He said "hi"\nline 2', "1"], ["O'Neil", "it's", "2"]]);
});
test("CSV to SQL: dialect quoting and types", () => {
  const csv = "path,when,ok,label\nC:\\dir\\,2024-01-02 03:04,true,héllo\n";
  const bt = D.csvToSql(csv, { dialect: "backtick", table: "my table" });
  assert.match(bt.sql, /VALUES \('C:\\\\dir\\\\', '2024-01-02 03:04', TRUE, 'héllo'\);/); // backslashes doubled
  const br = D.csvToSql(csv, { dialect: "bracket", table: "t" });
  assert.match(br.sql, /\[when\] DATETIME2/); // TIMESTAMP is a row version there
  assert.match(br.sql, /ok BIT/);
  assert.match(br.sql, /label NVARCHAR\(MAX\)/);
  assert.match(br.sql, /VALUES \(N'C:\\dir\\', '2024-01-02 03:04', 1, N'héllo'\);/);
  const an = D.csvToSql(csv, { table: "t" });
  assert.match(an.sql, /"when" TIMESTAMP/);
  assert.match(an.sql, /VALUES \('C:\\dir\\', '2024-01-02 03:04', TRUE, 'héllo'\);/);
  // Every dialect reads back to the same values.
  for (const x of [bt, br, an]) assert.deepEqual(D.sqlToRows(x.sql)[0].rows[0].slice(0, 2), ["C:\\dir\\", "2024-01-02 03:04"]);
  assert.equal(D.sqlToRows(bt.sql)[0].name, "my table");
  assert.equal(D.inferType(["1e999"]), "TEXT");
  assert.equal(D.inferType(["1.5", "2"]), "REAL");
});
test("CSV to SQL: unique column names and quoted identifiers round trip", () => {
  assert.deepEqual(D.csvToSql("a,A,a_2\n1,2,3").cols.map((c) => c.name), ["a", "A_3", "a_2"]);
  for (const dialect of ["ansi", "backtick", "bracket"]) {
    const r = D.csvToSql('"first, name","say ""x""",select\n1,2,3', { dialect, table: "odd ] ` \" name" });
    const t = D.sqlToRows(r.sql);
    assert.equal(t.length, 1, dialect);
    assert.equal(t[0].name, 'odd ] ` " name', dialect);
    assert.deepEqual(t[0].cols, ["first, name", 'say "x"', "select"], dialect);
  }
  assert.deepEqual(D.sqlToRows("INSERT INTO dbo.[t 1] VALUES (N'x', E'y', NULL, 'null');")[0], { name: "dbo.t 1", cols: null, rows: [["x", "y", null, "null"]] });
});
test("CSV to SQL: 100k rows and a 1 MB statement work without overflowing", () => {
  const csv = "id,v\n" + Array.from({ length: 100000 }, (_, i) => `${i},"a,""b"""`).join("\n");
  const r = timed(() => D.csvToSql(csv, { rowsPer: 500 }), 5000);
  assert.equal(r.rows, 100000);
  const back = timed(() => D.sqlToRows(r.sql), 5000);
  assert.equal(back[0].rows.length, 100000);
  assert.deepEqual(back[0].rows[99999], ["99999", 'a,"b"']);
  assert.doesNotThrow(() => D.sqlToRows("INSERT INTO t VALUES ('" + "x".repeat(1000000)));
  assert.doesNotThrow(() => D.sqlToRows("insert into insert into values values ((((("));
});

/* ------------------------------------------------------------- CSS grid */
test("CSS grid: track sizes, counts and areas", () => {
  for (const t of ["1fr", "200px", "auto", "minmax(0, 1fr)", "repeat(3, 1fr)", "repeat(auto-fit, minmax(120px, 1fr))", "repeat(2, 100px 1fr)", "calc(100% - 2rem)", "fit-content(20ch)", "10vmin", "[main-start]"]) assert.ok(D.validTrack(t), t);
  for (const t of ["12", "1fx", "minmax(1fr, 2fr)", "repeat(0, 1fr)", "repeat(3)", "fit-content(1fr)", "-5px", ""]) assert.ok(!D.validTrack(t), t);
  assert.equal(D.trackCount(["repeat(3, 1fr 2fr)", "100px", "[end]"]), 7);
  assert.equal(D.trackCount(["repeat(auto-fill, 100px)"]), null);
  assert.ok(D.checkAreas([["a", "..."], ["a", "."]]).ok);
  assert.deepEqual(D.checkAreas([["constructor", "x"], ["x", "x"]]).bad, ["x"]);
  assert.doesNotMatch(D.gridCSS({ areas: [["a", "..."]] }), /\.\.\.\s*\{/);
});

/* ------------------------------------------------------------- SVG path */
const absStr = (d, p = 6) => D.serializePath(D.toAbsolute(D.parsePath(d)), p);
test("SVG path: relative / absolute round trips", () => {
  const d = "M10 20 l5 5 h10 v-5 c1 1 2 2 3 3 s1 1 2 2 q1 1 2 2 t3 3 a5 5 0 0 1 10 0 z m5 5 l1 1 Z";
  const abs = absStr(d);
  assert.equal(abs, "M10 20L15 25H25V20C26 21 27 22 28 23S29 24 30 25Q31 26 32 27T35 30A5 5 0 0 1 45 30ZM15 25L16 26Z");
  assert.equal(absStr(D.serializePath(D.toRelative(D.parsePath(d)), 6)), abs);
  assert.equal(absStr(D.serializePath(D.toRelative(D.parsePath(abs)), 6)), abs);
  assert.equal(absStr("m1 1 2 2"), "M1 1L3 3"); // pairs after m are relative lines
});
test("SVG path: rounding doesn't drift and numbers never merge", () => {
  const d = "M0 0" + " l0.004 0".repeat(1000);
  const rel = D.serializePath(D.toRelative(D.parsePath(d), 2), 2);
  const end = D.toAbsolute(D.parsePath(rel)).at(-1).a;
  assert.ok(Math.abs(end[0] - 4) <= 0.005, String(end[0]));
  const tricky = [{ c: "L", a: [1.5, -2] }, { c: "L", a: [0.5, 0.25] }, { c: "C", a: [1.5, -2, 0.5, 3, 0.75, -0.5] }];
  const s = D.serializePath(tricky, 3);
  assert.deepEqual(D.parsePath("M0 0" + s).slice(1).map((x) => x.a), tricky.map((x) => x.a));
  assert.equal(D.serializePath([{ c: "L", a: [1.5, -2, 0.5] }].map((x) => ({ c: "M", a: x.a.slice(0, 2) }))), "M1.5-2");
  assert.equal(D.serializePath([{ c: "C", a: [1.5, -2, 0.5, 1, 1, 1] }]), "C1.5-2 .5 1 1 1");
});
test("SVG path: exact bounding boxes for curves and arcs", () => {
  const box = (d) => { const g = D.pathGeometry(D.parsePath(d)); return [g.x, g.y, g.w, g.h]; };
  const close = (a, b) => a.every((v, i) => near(v, b[i], 1e-9));
  assert.ok(close(box("M0 0 C0 10 10 10 10 0"), [0, 0, 10, 7.5]));
  assert.ok(close(box("M0 0 Q5 10 10 0"), [0, 0, 10, 5]));
  assert.ok(close(box("M0 10 A10 10 0 0 1 20 10 A10 10 0 0 1 0 10"), [0, 0, 20, 20]));
  assert.ok(close(box("M0 -10 A10 5 90 1 1 0 10 A10 5 90 1 1 0 -10"), [-5, -10, 10, 20]), JSON.stringify(box("M0 -10 A10 5 90 1 1 0 10 A10 5 90 1 1 0 -10")));
  assert.ok(close(box("M0 0 A5 5 0 0 0 10 0"), [0, 0, 10, 5])); // sweep 0 bulges downward (y grows down)
  assert.ok(close(box("M0 0 A1 1 0 0 1 10 0"), [0, -5, 10, 5])); // radius too small: scaled up to fit
  const circle = D.pathGeometry(D.parsePath("M0 10 A10 10 0 0 1 20 10 A10 10 0 0 1 0 10"));
  assert.ok(Math.abs(circle.length - 2 * Math.PI * 10) < 0.05);
  // Arcs with the same start and end, or a zero radius, never give NaN.
  const same = D.pathGeometry(D.parsePath("M5 5 A10 10 0 0 1 5 5"));
  assert.deepEqual([same.x, same.y, same.w, same.h, same.length], [5, 5, 0, 0, 0]);
  const flat = D.pathGeometry(D.parsePath("M0 0 A0 10 0 0 1 10 0"));
  assert.deepEqual([flat.w, flat.h, flat.length], [10, 0, 10]);
});
test("SVG path: mirroring an arc mirrors its box", () => {
  const d = D.parsePath("M0 0 A10 5 30 0 1 20 0");
  const g = D.pathGeometry(d);
  const m = D.pathGeometry(D.transformPath(d, { sx: 1, sy: -1 }));
  assert.ok(near(m.y, -(g.y + g.h), 1e-6) && near(m.h, g.h, 1e-6) && near(m.x, g.x, 1e-6) && near(m.w, g.w, 1e-6), JSON.stringify([g, m]));
  const s2 = D.pathGeometry(D.transformPath(d, { sx: 2, dx: 3, dy: -1 }));
  assert.ok(near(s2.w, g.w * 2, 1e-6) && near(s2.x, g.x * 2 + 3, 1e-6) && near(s2.y, g.y * 2 - 1, 1e-6));
});
test("SVG path: bad, huge and extreme input", () => {
  assert.throws(() => D.parsePath("M0 0 L1e999 0"), /too big/);
  assert.throws(() => D.parsePath("M0 0 A1 1 0 2 1 5 5"), /arc flag/);
  assert.throws(() => D.parsePath("M0 0".padEnd(D.MAX_PATH + 1, " ")), /2,000,000/);
  const big = "M0 0" + " l1 1".repeat(200000); // about 1 MB
  const cmds = timed(() => D.parsePath(big));
  assert.equal(cmds.length, 200001);
  const g = timed(() => D.pathGeometry(cmds));
  assert.deepEqual([g.w, g.h], [200000, 200000]);
  assert.doesNotMatch(timed(() => D.serializePath(D.toRelative(cmds, 2), 2)).slice(-50), BAD_TEXT);
  const huge = D.pathGeometry(D.parsePath("M-1e300 0 L1e300 1e300"));
  for (const v of [huge.x, huge.y, huge.h]) assert.ok(Number.isFinite(v));
});

/* ------------------------------------------------------------- regex explainer */
test("regex explainer: unicode classes only with the u / v flag", () => {
  assert.match(D.explainRegex("\\p{L}+", "u").items[0].desc, /Unicode class “L”/);
  assert.doesNotMatch(D.explainRegex("\\p{L}").items[0].desc, /Unicode class/);
  assert.match(D.explainRegex("[\\p{Lu}]", "v").items[0].desc, /Unicode class “Lu”/);
});
test("regex explainer: long, nested and hostile patterns finish quickly", () => {
  assert.doesNotThrow(() => timed(() => D.explainRegex("(a+)+$".repeat(800))));
  assert.doesNotThrow(() => timed(() => D.explainRegex("(".repeat(4999))));
  assert.doesNotThrow(() => timed(() => D.explainRegex("[".repeat(4999))));
  assert.doesNotThrow(() => timed(() => D.explainRegex("\\".repeat(4999))));
  assert.match(D.explainRegex("x".repeat(1000000)).error, /5,000/);
  for (const p of ["a{2,1}", "(?<n>a)\\k<n>", "a{,3}", "[z-a]", "\\u{110000}", "(?i:a)", "\\c", "\\x4", "a**"]) {
    const r = D.explainRegex(p, "");
    for (const it of r.items) assert.doesNotMatch(it.desc, /NaN|undefined/, p);
  }
});

/* ------------------------------------------------------------- UI source checks */
test("UI: every text input has a label and nothing uses a fixed pixel width", () => {
  const src = readFileSync(new URL("../tools/r6dev.js", import.meta.url), "utf8");
  const calls = src.match(/\b(?:input|textarea|num)\(\{[\s\S]*?\}\)/g) || [];
  assert.ok(calls.length >= 15);
  for (const c of calls) assert.match(c, /"aria-label"/, c);
  assert.doesNotMatch(src, /width:\s*["']?\d{3,}px/);
  assert.match(src, /new Worker\(/); // test-text matching can be stopped when it backtracks forever
});
