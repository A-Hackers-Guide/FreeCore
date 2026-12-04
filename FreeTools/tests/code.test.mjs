import test from "node:test";
import assert from "node:assert/strict";
import { parseYAML, parseYAMLAll, stringifyYAML } from "../lib/yaml.js";
import { parseXML, formatXML, minifyXML, xmlToJSON } from "../lib/xml.js";
import { formatSQL, minifySQL, minifyCSS, beautifyCSS, minifyJS, beautifyJS, beautifyHTML, minifyHTML, jsTokens } from "../lib/codefmt.js";
import { escapeAs, unescapeAs, FORMATS, slugify } from "../lib/escape.js";
import { diffJSON, toPatch, validateSchema, generateSchema, pointer, dotPath } from "../lib/jsontools.js";
import { signJWT, verifyJWT, secretBytes } from "../lib/jwt.js";
import { optimizeSVG, roundNumbers } from "../lib/svgo.js";
import { runRecipe, caesar, vigenere, atbash, rot47, OPS } from "../lib/recipe.js";

test("yaml: types, nesting, blocks, anchors", () => {
  const v = parseYAML(`# c
a: 1
b: 2.5
c: true
d: ~
e: "x\\ty"
f: 'it''s'
g: [1, two, {k: v}]
h:
  - x
  - y: 1
    z: 2
i: |
  l1
  l2
j: >-
  one
  two
base: &b {p: 1, q: 2}
k:
  <<: *b
  q: 3
hex: 0x10
inf: -.inf
str: !!str 012
`);
  assert.deepEqual(v.g, [1, "two", { k: "v" }]);
  assert.deepEqual(v.h, ["x", { y: 1, z: 2 }]);
  assert.equal(v.i, "l1\nl2\n"); assert.equal(v.j, "one two");
  assert.deepEqual(v.k, { p: 1, q: 3 });
  assert.equal(v.e, "x\ty"); assert.equal(v.f, "it's"); assert.equal(v.d, null); assert.equal(v.hex, 16); assert.equal(v.inf, -Infinity);
  assert.equal(v.str, "012");
  assert.deepEqual(parseYAMLAll("a: 1\n---\n- b\n"), [{ a: 1 }, ["b"]]);
});
test("yaml: round trip and errors", () => {
  const data = { name: "x", list: [1, "2", { a: [true, null] }, []], text: "two\nlines\n", "odd key": "yes", empty: {}, neg: -1.5, colon: "a: b" };
  assert.deepEqual(parseYAML(stringifyYAML(data)), data);
  assert.throws(() => parseYAML("a: 1\n b: 2"), /line 2/);
  assert.throws(() => parseYAML("a: [1, 2"), /line 1/);
  assert.throws(() => parseYAML("a: 1\na: 2"), /Duplicate/);
  assert.throws(() => parseYAML("x: *nope"), /alias/);
});

test("xml: parse, format, errors, json", () => {
  const src = `<?xml version="1.0"?><!-- c --><root a="1"><item id='x'>Hi &amp; bye</item><item><![CDATA[<raw>]]></item><empty/></root>`;
  assert.equal(formatXML(src), `<?xml version="1.0"?>\n<!-- c -->\n<root a="1">\n  <item id='x'>Hi &amp; bye</item>\n  <item><![CDATA[<raw>]]></item>\n  <empty/>\n</root>`);
  assert.equal(minifyXML("<a>\n  <b> x </b>\n</a>", { comments: false }), "<a><b> x </b></a>");
  assert.deepEqual(xmlToJSON(src), { root: { "@a": "1", item: [{ "@id": "x", "#text": "Hi & bye" }, "<raw>"], empty: null } });
  assert.throws(() => parseXML("<a><b></a>"), /Expected <\/b>.*line 1, column 7/);
  assert.throws(() => parseXML("<a>x & y</a>"), /&amp;/);
  assert.throws(() => parseXML("<a/><b/>"), /one root/);
  assert.throws(() => parseXML("<a x=1/>"), /quotes/);
});

test("sql format/minify", () => {
  const f = formatSQL("select a, b from t where x = 1 and y = 'it''s' order by a");
  assert.equal(f, "SELECT\n  a,\n  b\nFROM\n  t\nWHERE\n  x = 1\n  AND y = 'it''s'\nORDER BY\n  a");
  assert.match(formatSQL("select * from t where id in (select id from u)"), /IN \(\n {4}SELECT\n {6}id\n {4}FROM\n {6}u\n {2}\)/);
  assert.equal(formatSQL("SELECT count(*) FROM t", { upper: false }), "select\n  count(*)\nfrom\n  t");
  assert.equal(minifySQL("select a ,\n b -- note\n from t where s = 'a  b'"), "select a,b from t where s='a  b'");
});
test("css", () => {
  assert.equal(minifyCSS("/* x */ a  >  b , .c:hover {  color : red ; margin : 0 auto ; } .d { width: calc(100% - 2px) }"), "a>b,.c:hover{color:red;margin:0 auto}.d{width:calc(100% - 2px)}");
  assert.equal(minifyCSS("a :first-child { content: ' a ; b ' }"), "a :first-child{content:' a ; b '}");
  assert.equal(beautifyCSS("a,b{color:red;top:0}"), "a,\nb {\n  color: red;\n  top: 0;\n}\n");
  assert.equal(beautifyCSS("@media (min-width:1px){.x{top:0}}"), "@media (min-width:1px) {\n  .x {\n    top: 0;\n  }\n}\n");
});
test("js tokenizer, minify, beautify", () => {
  const src = "// c\nconst re = /a\\/b[/]/g, s = 'x // y', t = `a${ {b:1}.b }c`;\nlet x = a\n++b\nreturn /re/.test(s) /* note */\n";
  const types = jsTokens(src).map((t) => t.type);
  assert.ok(types.includes("regex") && types.includes("template"));
  const m = minifyJS(src);
  assert.equal(m, "const re=/a\\/b[/]/g,s='x // y',t=`a${ {b:1}.b }c`;let x=a\n++b\nreturn/re/.test(s)");
  assert.equal(minifyJS("a = b\n(c)"), "a=b\n(c)");
  assert.equal(minifyJS("x = 1 + +y; z = a - -b"), "x=1+ +y;z=a- -b");
  assert.equal(beautifyJS("function f(a,b){if(a){return -b}else{return a+b}}"), "function f(a, b) {\n  if (a) {\n    return -b\n  } else {\n    return a + b\n  }\n}\n");
  assert.equal(beautifyJS("let a = 1\nlet b = 2"), "let a = 1\nlet b = 2\n");
  assert.equal(beautifyJS("for(let i=0;i<3;i++){x=i?1:2}"), "for (let i = 0; i < 3; i++) {\n  x = i ? 1 : 2\n}\n");
});
test("html", () => {
  assert.equal(beautifyHTML("<div><p>Hi <b>you</b></p><ul><li>a</li></ul></div>"), "<div>\n  <p>Hi <b>you</b></p>\n  <ul>\n    <li>a</li>\n  </ul>\n</div>\n");
  assert.equal(minifyHTML("<div>\n  <p>Hello  <b>world</b> !</p>\n  <!-- c -->\n  <pre>  a\n b</pre>\n</div>"), "<div><p>Hello <b>world</b> !</p><pre>  a\n b</pre></div>");
  assert.match(beautifyHTML("<pre>  x\n  y</pre>"), /<pre> {2}x\n {2}y<\/pre>/);
});

test("escapes round trip", () => {
  const s = `He said "it's"\n\ttab \\ é 😀`;
  for (const f of Object.keys(FORMATS)) assert.equal(unescapeAs(f, escapeAs(f, s)), s, f);
  assert.equal(escapeAs("sql", "O'Brien"), "O''Brien");
  assert.equal(escapeAs("shell", "it's"), `'it'\\''s'`);
  assert.equal(escapeAs("csv", 'a,"b"'), '"a,""b"""');
  assert.equal(escapeAs("regex", "a.b*c"), "a\\.b\\*c");
  assert.equal(escapeAs("json", 'a"\n'), 'a\\"\\n');
  assert.equal(slugify("Héllo, Wörld & Straße!"), "hello-world-and-strasse");
  assert.equal(slugify("A very long title here", { max: 12 }), "a-very-long");
  assert.equal(slugify("Ab Cd", { sep: "_", lower: false }), "Ab_Cd");
});

test("json diff and patch", () => {
  const a = { name: "x", n: 1, list: [1, 2, 3], obj: { k: 1 } }, b = { name: "y", n: 1.0000001, list: [1, 2], obj: { k: 1, j: 2 } };
  const d = diffJSON(a, b, { tolerance: 0.001 });
  assert.deepEqual(d.map((x) => [x.op, pointer(x.path)]), [["change", "/name"], ["remove", "/list/2"], ["add", "/obj/j"]]);
  assert.deepEqual(toPatch(d), [{ op: "replace", path: "/name", value: "y" }, { op: "remove", path: "/list/2" }, { op: "add", path: "/obj/j", value: 2 }]);
  assert.equal(diffJSON([1, 2, 3], [3, 1, 2], { ignoreOrder: true }).length, 0);
  assert.equal(diffJSON({ A: 1 }, { a: 1 }, { ignoreCase: true }).length, 0);
  assert.equal(dotPath(["a", 0, "b c"]), 'a[0]["b c"]');
});
test("json schema", () => {
  const schema = { type: "object", required: ["id", "email"], additionalProperties: false, $defs: { tag: { type: "string", minLength: 2 } },
    properties: { id: { type: "integer", minimum: 1 }, email: { type: "string", format: "email" }, tags: { type: "array", items: { $ref: "#/$defs/tag" }, uniqueItems: true }, kind: { enum: ["a", "b"] }, x: { oneOf: [{ type: "string" }, { type: "number" }] } } };
  assert.equal(validateSchema({ id: 3, email: "a@b.co", tags: ["xy"], kind: "a", x: 1 }, schema).valid, true);
  const r = validateSchema({ id: 1.5, email: "nope", tags: ["x", "x"], kind: "c", extra: 1 }, schema);
  const paths = r.errors.map((e) => e.path).sort();
  assert.deepEqual(paths, ["/email", "/extra", "/id", "/kind", "/tags", "/tags/0", "/tags/1"]);
  assert.ok(validateSchema("x", { if: { type: "string" }, then: { minLength: 3 } }).errors.length === 1);
  assert.deepEqual(validateSchema(1, { type: "number", foo: 1 }).ignored, ["foo"]);
  const g = generateSchema([{ a: 1, b: "2020-01-01" }, { a: 2.5 }]);
  assert.deepEqual(g.items, { type: "object", properties: { a: { type: "number" }, b: { type: "string", format: "date" } }, required: ["a"] });
});

test("jwt sign & verify (jwt.io example)", async () => {
  const tok = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";
  const key = secretBytes("your-256-bit-secret");
  assert.equal(await signJWT({ alg: "HS256", typ: "JWT" }, { sub: "1234567890", name: "John Doe", iat: 1516239022 }, key), tok);
  assert.equal((await verifyJWT(tok, key)).valid, true);
  assert.equal((await verifyJWT(tok, secretBytes("wrong"))).valid, false);
  const t512 = await signJWT({ typ: "JWT" }, { a: 1, exp: 1 }, key, "HS512");
  const v = await verifyJWT(t512, key);
  assert.equal(v.valid, true); assert.equal(v.header.alg, "HS512"); assert.equal(v.expired, true);
});

test("svg optimiser", () => {
  const src = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generator: Inkscape -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" version="1.1" width="24" height="24" viewBox="0 0 24 24" inkscape:version="1.2">
  <metadata><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"/></metadata>
  <sodipodi:namedview id="nv"/>
  <g>
    <path d="M 10.123456 20.000001 L 3.5 -4.25" fill-opacity="1" fill="#000"/>
  </g>
  <g/>
  <text x="1.00001"> keep  spaces </text>
</svg>`;
  const out = optimizeSVG(src, { decimals: 2 });
  assert.equal(out, `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="M 10.12 20 L 3.5-4.25" fill="#000"/><text x="1"> keep  spaces </text></svg>`);
  assert.match(optimizeSVG(src, { removeSize: true }), /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 24 24">/);
  assert.equal(roundNumbers("0.5 -0.0001 12.3456", 2), ".5 0 12.35");
  assert.throws(() => optimizeSVG("<html/>"), /SVG/);
  assert.throws(() => optimizeSVG("<svg><g></svg>"), /line/);
});

test("recipe ops and runner", async () => {
  assert.equal(caesar("Hello", 3), "Khoor"); assert.equal(caesar("Khoor", -3), "Hello");
  assert.equal(vigenere("ATTACK AT DAWN", "LEMON"), "LXFOPV EF RNHR"); assert.equal(vigenere("LXFOPV EF RNHR", "LEMON", true), "ATTACK AT DAWN");
  assert.equal(atbash("abc XYZ"), "zyx CBA"); assert.equal(rot47(rot47("Hello!")), "Hello!");
  const r = await runRecipe(" b\na\n\nb \n", [{ op: "trim", args: [true] }, { op: "noempty" }, { op: "dedupe" }, { op: "sort" }, { op: "b64enc" }, { op: "b64dec" }]);
  assert.equal(r.output, "a\nb"); assert.equal(r.failed, -1); assert.equal(r.steps.length, 6);
  const g = await runRecipe("hello hello hello", [{ op: "gzip" }, { op: "gunzip" }]);
  assert.equal(g.output, "hello hello hello");
  assert.equal((await runRecipe("abc", [{ op: "sha256" }])).output, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.equal((await runRecipe("abc", [{ op: "md5" }])).output, "900150983cd24fb0d6963f7d28e17f72");
  assert.equal((await runRecipe("a: 1", [{ op: "yaml2json" }, { op: "jsonmin" }])).output, '{"a":1}');
  const bad = await runRecipe("not json", [{ op: "upper" }, { op: "jsonfmt" }, { op: "lower" }]);
  assert.equal(bad.failed, 1); assert.match(bad.steps[1].error, /JSON/); assert.equal(bad.output, "NOT JSON");
  const off = await runRecipe("x", [{ op: "upper", off: true }]);
  assert.equal(off.output, "x");
  assert.ok(Object.keys(OPS).length >= 45);
});
