import test from "node:test";
import assert from "node:assert/strict";
import * as D from "../lib/dev3.js";

const ascii = (s) => new TextEncoder().encode(s);

test("TOTP: RFC 6238 appendix B vectors", async () => {
  const keys = { SHA1: ascii("12345678901234567890"), SHA256: ascii("12345678901234567890123456789012"), SHA512: ascii("1234567890123456789012345678901234567890123456789012345678901234") };
  const vec = [[59, "94287082", "46119246", "90693936"], [1111111109, "07081804", "68084774", "25091201"], [1111111111, "14050471", "67062674", "99943326"],
    [1234567890, "89005924", "91819424", "93441116"], [2000000000, "69279037", "90698825", "38618901"], [20000000000, "65353130", "77737706", "47863826"]];
  for (const [t, a, b, c] of vec) {
    assert.equal(await D.totp(keys.SHA1, t, { digits: 8, algorithm: "SHA1" }), a, "sha1 " + t);
    assert.equal(await D.totp(keys.SHA256, t, { digits: 8, algorithm: "SHA256" }), b, "sha256 " + t);
    assert.equal(await D.totp(keys.SHA512, t, { digits: 8, algorithm: "SHA512" }), c, "sha512 " + t);
  }
});
test("HOTP: RFC 4226 appendix D", async () => {
  const want = ["755224", "287082", "359152", "969429", "338314", "254676", "287922", "162583", "399871", "520489"];
  for (let i = 0; i < 10; i++) assert.equal(await D.hotp(ascii("12345678901234567890"), i), want[i]);
});
test("Base32 and otpauth", () => {
  assert.equal(new TextDecoder().decode(D.base32Decode("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ")), "12345678901234567890");
  assert.equal(new TextDecoder().decode(D.base32Decode("mzxw 6ytb oi======")), "foobar");
  assert.equal(D.base32Encode(ascii("foobar")), "MZXW6YTBOI");
  assert.throws(() => D.base32Decode("ABC1"), /Base32/);
  const o = D.parseOtpauth("otpauth://totp/ACME%20Co:john@example.com?secret=HXDMVJECJJWSRB3HWIZR4IFUGFTMXBOZ&issuer=ACME%20Co&algorithm=SHA256&digits=8&period=60");
  assert.deepEqual([o.type, o.issuer, o.account, o.algorithm, o.digits, o.period], ["totp", "ACME Co", "john@example.com", "SHA256", 8, 60]);
  const back = D.parseOtpauth(D.otpauthURI(o));
  assert.equal(back.secret, o.secret); assert.equal(back.issuer, "ACME Co"); assert.equal(back.period, 60);
});

test("semver compare & sort", () => {
  const order = ["1.0.0-alpha", "1.0.0-alpha.1", "1.0.0-alpha.beta", "1.0.0-beta", "1.0.0-beta.2", "1.0.0-beta.11", "1.0.0-rc.1", "1.0.0", "1.0.1", "1.10.0", "2.0.0"];
  assert.deepEqual(D.sortSemver([...order].reverse()), order);
  assert.equal(D.compareSemver("1.0.0+build.1", "1.0.0+other"), 0);
  assert.equal(D.parseSemver("01.2.3"), null);
  assert.equal(D.parseSemver("v1.2.3").major, 1);
});
test("semver ranges", () => {
  const yes = [["1.2.3", "^1.2.3"], ["1.9.9", "^1.2.3"], ["0.2.5", "^0.2.3"], ["0.0.3", "^0.0.3"], ["1.2.9", "~1.2.3"], ["1.4.0", "~1.4"], ["1.5.2", "1.x"],
    ["2.4.0", ">=2 <3"], ["1.5.0", "1.0 - 2.0"], ["2.0.9", "1.0 - 2.0"], ["3.1.0", "^1.2 || ^3"], ["1.2.3", "*"], ["1.2.4-beta.2", ">=1.2.4-beta.1"], ["1.3.0", ">1.2"], ["1.2.9", "<=1.2"]];
  const no = [["2.0.0", "^1.2.3"], ["0.3.0", "^0.2.3"], ["0.0.4", "^0.0.3"], ["1.3.0", "~1.2.3"], ["2.1.0", "1.0 - 2.0"], ["1.3.0-beta", "^1.2.3"], ["2.0.0-rc.1", "^1.2.3"],
    ["1.2.5-beta", ">=1.2.4-beta.1"], ["1.2.9", ">1.2"], ["1.3.0", "<=1.2"], ["1.0.0-rc", "*"]];
  for (const [v, r] of yes) assert.equal(D.satisfies(v, r), true, `${v} ${r}`);
  for (const [v, r] of no) assert.equal(D.satisfies(v, r), false, `${v} ${r}`);
  assert.equal(D.describeRange("^1.2.3"), ">=1.2.3 <2.0.0-0");
});
test("semver bump", () => {
  assert.equal(D.bumpSemver("1.2.3", "major"), "2.0.0");
  assert.equal(D.bumpSemver("1.2.3", "minor"), "1.3.0");
  assert.equal(D.bumpSemver("1.2.3", "patch"), "1.2.4");
  assert.equal(D.bumpSemver("1.2.3", "prerelease", "beta"), "1.2.4-beta.0");
  assert.equal(D.bumpSemver("1.2.4-beta.0", "prerelease", "beta"), "1.2.4-beta.1");
  assert.equal(D.bumpSemver("2.0.0-rc.1", "major"), "2.0.0");
  assert.equal(D.bumpSemver("1.2.3", "premajor", "rc"), "2.0.0-rc.0");
});

test("TOML parse", () => {
  const t = `# comment
title = "TOML \\"Example\\"" # trailing
[owner]
name = 'Tom'
dob = 1979-05-27T07:32:00-08:00
[database]
ports = [ 8000, 8001,
  8_002, ]
hex = 0xDEAD_BEEF
flt = -3.5e2
on = true
inline = { x = 1, "y z" = "q" }
a.b.c = 2
multi = """
Roses \\
   are red"""
lit = '''C:\\path'''
[[products]]
name = "Hammer"
[[products]]
name = "Nail"
[products.meta]
sku = 284758393
`;
  const o = D.parseTOML(t);
  assert.equal(o.title, 'TOML "Example"');
  assert.equal(o.owner.dob, "1979-05-27T07:32:00-08:00");
  assert.deepEqual(o.database.ports, [8000, 8001, 8002]);
  assert.equal(o.database.hex, 0xdeadbeef); assert.equal(o.database.flt, -350); assert.equal(o.database.on, true);
  assert.deepEqual(o.database.inline, { x: 1, "y z": "q" });
  assert.equal(o.database.a.b.c, 2);
  assert.equal(o.database.multi, "Roses are red");
  assert.equal(o.database.lit, "C:\\path");
  assert.equal(o.products.length, 2); assert.equal(o.products[1].meta.sku, 284758393);
});
test("TOML errors carry line numbers", () => {
  assert.throws(() => D.parseTOML('a = 1\nb = "open\n'), /Line 2/);
  assert.throws(() => D.parseTOML("a = 1\na = 2"), /Line 2: Duplicate key "a"/);
  assert.throws(() => D.parseTOML("[x]\n[x]"), /Line 2: Table \[x\] is defined twice/);
  assert.throws(() => D.parseTOML("ok = 1\n\nbad value"), /Line 3/);
});
test("TOML round trip", () => {
  const o = { name: "app", version: 3, ratio: 1.5, tags: ["a", "b"], server: { host: "localhost", port: 8080, tls: { on: false } }, users: [{ id: 1, name: "x" }, { id: 2, name: "y z" }], "odd key": "v" };
  assert.deepEqual(D.parseTOML(D.stringifyTOML(o)), o);
  assert.throws(() => D.stringifyTOML({ a: null }), /null/);
});
test("INI parse & round trip", () => {
  const o = D.parseINI("; c\nglobal = 1\n[server]\nhost = example.com ; note\nport: 8080\nsecure = yes\nname = \"quoted ; text\"\nlist[] = a\nlist[] = b\n[server.extra]\nx = y");
  assert.deepEqual(o, { global: 1, server: { host: "example.com", port: 8080, secure: true, name: "quoted ; text", list: ["a", "b"], extra: { x: "y" } } });
  assert.deepEqual(D.parseINI(D.stringifyINI(o)), o);
  assert.throws(() => D.parseINI("[a]\njunk line"), /Line 2/);
});
test(".env parse & write", () => {
  const e = D.parseEnv('# c\nexport A=1\nB="two\\nlines" # c\nC=\'lit $X\'\nD=plain value # comment\nE="multi\nline"\nEMPTY=');
  assert.deepEqual(e, { A: "1", B: "two\nlines", C: "lit $X", D: "plain value", E: "multi\nline", EMPTY: "" });
  assert.deepEqual(D.parseEnv(D.stringifyEnv(e)), e);
  assert.equal(D.stringifyEnv({ db: { host: "h", port: 5 }, apiKey: "a b" }), 'DB_HOST=h\nDB_PORT=5\nAPI_KEY="a b"\n');
  assert.throws(() => D.parseEnv("OK=1\n= bad"), /Line 2/);
});
test("config convert", () => {
  const v = D.parseConfig("a: 1\nb:\n  c: hi\n", "yaml");
  assert.equal(D.stringifyConfig(v, "toml"), "a = 1\n\n[b]\nc = \"hi\"\n");
  assert.equal(D.detectConfig('{"a":1}'), "json");
  assert.equal(D.detectConfig("A=1\nB=2"), "env");
  assert.equal(D.detectConfig("[s]\nk = v"), "ini");
  assert.equal(D.detectConfig("a: 1"), "yaml");
});

const SAMPLE = { id: 7, name: "Ann", score: 9.5, tags: ["x"], owner: { userId: 1, email: null }, items: [{ sku: "a", qty: 1 }, { sku: "b", qty: 2, note: "n" }] };
test("JSON → TypeScript", () => {
  const ts = D.jsonToTypes(SAMPLE, "ts");
  assert.match(ts, /export interface Root \{\n  id: number;\n  name: string;\n  score: number;\n  tags: string\[\];\n  owner: Owner;\n  items: Item\[\];\n\}/);
  assert.match(ts, /export interface Owner \{\n  userId: number;\n  email: null;\n\}/);
  assert.match(ts, /export interface Item \{\n  sku: string;\n  qty: number;\n  note\?: string;\n\}/);
  assert.match(D.jsonToTypes([{ a: 1 }, { a: 2.5 }], "ts", "List"), /export interface ListItem \{\n  a: number;\n\}\n\nexport type List = ListItem\[\];/);
  assert.throws(() => D.jsonToTypes(5, "ts"));
});
test("JSON → Go / Python / Rust", () => {
  const go = D.jsonToTypes(SAMPLE, "go");
  assert.match(go, /type Root struct \{/); assert.match(go, /\tID +int64 +`json:"id"`/); assert.match(go, /Note +string +`json:"note,omitempty"`/); assert.match(go, /Score +float64/);
  const py = D.jsonToTypes(SAMPLE, "python");
  assert.ok(py.indexOf("class Item:") < py.indexOf("class Root:"));
  assert.match(py, /    user_id: int/); assert.match(py, /    note: Optional\[str\] = None/); assert.match(py, /    items: List\[Item\]/);
  const rs = D.jsonToTypes(SAMPLE, "rust");
  assert.match(rs, /#\[serde\(rename = "userId"\)\]\n    pub user_id: i64,/); assert.match(rs, /pub note: Option<String>,/);
  assert.match(D.jsonToTypes(SAMPLE, "csharp"), /public List<Item> Items \{ get; set; \}/);
  assert.match(D.jsonToTypes(SAMPLE, "kotlin"), /@SerialName\("note"\) val note: String\? = null,/);
});

test("URL parse/build", () => {
  const u = D.parseURL("https://user:p%40ss@example.com:8443/a/b%20c?x=1&y=two%20words&x=3#frag");
  assert.equal(u.protocol, "https"); assert.equal(u.username, "user"); assert.equal(u.password, "p@ss"); assert.equal(u.port, "8443");
  assert.deepEqual(u.segments, ["a", "b c"]); assert.deepEqual(u.params, [["x", "1"], ["y", "two words"], ["x", "3"]]); assert.equal(u.hash, "frag");
  assert.equal(D.buildURL("https://example.com/p?old=1", [["q", "a b"], ["", "skip"], ["n", "&"]], "top"), "https://example.com/p?q=a+b&n=%26#top");
  assert.throws(() => D.parseURL("not a url"));
});

test("CSS units", () => {
  const r = D.cssConvert(24, "px", { root: 16, parent: 16, vw: 1200, vh: 800 });
  assert.equal(r.rem, 1.5); assert.equal(r.pt, 18); assert.equal(r.vw, 2); assert.equal(r.vh, 3); assert.equal(r["%"], 150); assert.equal(r.in, 0.25);
  assert.equal(D.cssConvert(1, "in").cm, 2.54);
  assert.equal(D.cssConvert(2, "rem", { root: 10 }).px, 20);
});
test("cubic-bezier", () => {
  const ease = D.cubicBezier(0.25, 0.1, 0.25, 1);
  assert.ok(Math.abs(ease(0.5) - 0.8024) < 1e-3, String(ease(0.5)));
  assert.ok(Math.abs(ease(0.25) - 0.4094) < 2e-3, String(ease(0.25)));
  assert.equal(ease(0), 0); assert.equal(ease(1), 1);
  const io = D.cubicBezier(0.42, 0, 0.58, 1);
  assert.ok(Math.abs(io(0.5) - 0.5) < 1e-6);
  assert.ok(Math.abs(io(0.3) + io(0.7) - 1) < 1e-6);
  const lin = D.cubicBezier(0, 0, 1, 1);
  for (const x of [0.1, 0.33, 0.9]) assert.ok(Math.abs(lin(x) - x) < 1e-6);
});
test("type scale & clamp", () => {
  assert.equal(D.fluidClamp(16, 24, 320, 1280), "clamp(1rem, 0.8333rem + 0.8333vw, 1.5rem)");
  const s = D.typeScale(16, 1.25, 1, 2);
  assert.deepEqual(s.map((x) => +x.px.toFixed(2)), [25, 20, 16, 12.8]);
  assert.throws(() => D.fluidClamp(1, 2, 500, 400));
});
test("meta tags escape", () => {
  const m = D.metaTags({ title: 'A "quoted" <b>', description: "d & e", image: "https://x/i.png", url: "https://x/" });
  assert.match(m, /<title>A &quot;quoted&quot; &lt;b&gt;<\/title>/);
  assert.match(m, /<meta property="og:description" content="d &amp; e">/);
  assert.match(m, /<meta name="twitter:card" content="summary_large_image">/);
  assert.ok(!m.includes("<b>"));
});
test("mock data is deterministic", () => {
  const f = [{ name: "id", type: "id" }, { name: "name", type: "fullName" }, { name: "email", type: "email" }, { name: "u", type: "uuid" }, { name: "d", type: "date" }];
  const a = D.mockRows(f, 5, 42), b = D.mockRows(f, 5, 42), c = D.mockRows(f, 5, 43);
  assert.deepEqual(a, b); assert.notDeepEqual(a, c);
  assert.equal(a[4].id, 5); assert.match(a[0].email, /@example\.(com|org|net)$/); assert.match(a[0].u, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(D.mulberry32(1)(), D.mulberry32(1)());
  assert.equal(D.rowsToCSV([{ a: 'x,"y"', b: 1 }]), 'a,b\n"x,""y""",1\n');
  assert.equal(D.rowsToSQL([{ a: "O'Neil", b: null, c: true }], "t"), "INSERT INTO t (a, b, c) VALUES ('O''Neil', NULL, TRUE);\n");
});
test("placeholder svg", () => {
  const s = D.placeholderSVG(300, 150, "#eee", "#333", "<hi>");
  assert.match(s, /width="300" height="150"/); assert.match(s, /&lt;hi&gt;/);
  assert.match(D.svgDataURI(s), /^data:image\/svg\+xml,/);
});
