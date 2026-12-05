// Old app caches must be cleaned up whether the version is a number (local)
// or the 8-hex commit stamp the Pages deploy writes; shared caches must survive.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../core/sw-lib.js", import.meta.url), "utf8");
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const line = src.split("\n").find((l) => l.includes("const OLD = new RegExp"));
const OLD_FOR = new Function("esc", "name", line.trim().replace(/^const OLD = /, "return ").replace(/;$/, ""));

test("old versioned caches match, shared caches never do", () => {
  const vid = OLD_FOR(esc, "freevideo");
  for (const k of ["freevideo-v53aa1f05", "freevideo-v12", "freevideo-vc1b643e4"]) assert.ok(vid.test(k), k);
  for (const k of ["freevideo-runtime", "freevideox-v12", "freecore-vendor"]) assert.ok(!vid.test(k), k);
  const hub = OLD_FOR(esc, "freecore-hub");
  assert.ok(hub.test("freecore-hub-v400191c2"));
  for (const k of ["freecore-vendor", "freecore-voice-parts", "freecore-ocr-langs", "kokoro-voices", "transformers-cache"]) assert.ok(!hub.test(k), k);
});
