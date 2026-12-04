// Checks that every deep link in core/links.js (and STORAGE_LINKS) points at a
// route that exists in that app's hash router.
//   node --test tools/test-links.test.mjs
//
// Routes are read from each app's source: every `.add("/pattern", ...)` call on
// a core makeRouter. A link matches a pattern when its path (the hash without
// "#" and "?query") fits the pattern with ":param" segments as wildcards. When
// the only match is a catch-all parameter (FreeTools' "/:id", "/cat/:cat"),
// the value must also appear as an id / quoted string in the app's code, so a
// renamed tool or category is still caught.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { LINKS, STORAGE_LINKS } from "../core/links.js";
import { ALL_APPS } from "../core/apps.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const SKIP = new Set(["tests", "vendor", "node_modules", "screenshots"]);

function sources(dir) {
  const out = [];
  (function walk(d) {
    for (const n of readdirSync(d)) {
      if (SKIP.has(n)) continue;
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.m?js$/.test(n)) out.push(readFileSync(p, "utf8"));
    }
  })(dir);
  return out.join("\n");
}

const cache = new Map();
export function appRoutes(appId) {
  if (cache.has(appId)) return cache.get(appId);
  const app = ALL_APPS.find((a) => a.id === appId);
  const folder = app && (app.path.match(/^\/FreeCore\/(Free\w+)\/$/) || [])[1];
  if (!folder || !existsSync(join(root, folder))) { cache.set(appId, null); return null; }
  const src = sources(join(root, folder));
  const patterns = new Set();
  for (const m of src.matchAll(/\.add\(\s*["'`](\/[^"'`]*)["'`]/g)) patterns.add(m[1]);
  const out = { folder, src, patterns: [...patterns] };
  cache.set(appId, out);
  return out;
}

const toRe = (pattern) => new RegExp("^" + pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\/:(\w+)/g, "/([^/]+)") + "/?$");

// -> { ok, why }
export function checkLink(appId, hash) {
  const r = appRoutes(appId);
  if (!r) return { ok: true, why: "external app (no folder here)" };
  if (!hash) return { ok: true, why: "app home" };
  if (!hash.startsWith("#/")) return { ok: false, why: "hash must start with #/" };
  const path = hash.slice(1).split("?")[0] || "/";
  const hits = r.patterns.filter((p) => toRe(p).test(path));
  if (!hits.length) return { ok: false, why: `no route in ${r.folder} matches ${path}` };
  const literal = hits.find((p) => !p.includes(":"));
  if (literal) return { ok: true, why: literal };
  // Only parameter routes match: the parameter values must exist in the code.
  for (const p of hits) {
    const m = path.match(toRe(p));
    const vals = m.slice(1).map(decodeURIComponent);
    // Defined as `id: "v"`, a first argument `T("v", ...)`, a tuple `["v", ...]` or `case "v":`.
    const known = vals.every((v) => new RegExp(`(?:\\bid\\s*:\\s*|\\(\\s*|\\[\\s*|case\\s+)["'\`]${v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'\`]`).test(r.src));
    if (known) return { ok: true, why: p + " with " + vals.join(", ") };
  }
  return { ok: false, why: `${path} only matches ${hits.join(", ")} and its value isn't defined in ${r.folder}` };
}

test("every LINKS entry is well-formed and its app exists", () => {
  for (const l of LINKS) {
    assert.ok(Array.isArray(l) && l.length >= 3, "entry " + JSON.stringify(l));
    assert.ok(ALL_APPS.some((a) => a.id === l[0]), "unknown app " + l[0]);
    assert.equal(typeof l[2], "string");
  }
});

test("no duplicate LINKS entries (same app + hash)", () => {
  const seen = new Set(), dup = [];
  for (const [id, hash] of LINKS) { const k = id + hash; if (seen.has(k)) dup.push(k); seen.add(k); }
  assert.deepEqual(dup, []);
});

test("every LINKS hash matches a route in that app's router", () => {
  const dead = LINKS.map(([id, hash, label]) => ({ id, hash, label, ...checkLink(id, hash) })).filter((x) => !x.ok);
  assert.deepEqual(dead.map((d) => `${d.id} ${d.hash} (${d.label}): ${d.why}`), []);
});

test("every STORAGE_LINKS hash matches a route", () => {
  const dead = Object.entries(STORAGE_LINKS).map(([id, hash]) => ({ id, hash, ...checkLink(id, hash) })).filter((x) => !x.ok);
  assert.deepEqual(dead.map((d) => `${d.id} ${d.hash}: ${d.why}`), []);
});

test("the checker itself rejects a made-up route", () => {
  assert.equal(checkLink("weather", "#/no-such-screen-xyz").ok, false);
  assert.equal(checkLink("tools", "#/no-such-tool-xyz").ok, false);
  assert.equal(checkLink("weather", "#/radar").ok, true);
});
