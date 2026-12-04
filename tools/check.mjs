// Syntax-check every .js file in the repo.
// Plain `node --check file.js` is NOT reliable for ES modules (Node's module
// auto-detection lets real syntax errors through), so each file is piped in with
// an explicit --input-type: module if it uses import/export, else commonjs
// (service workers and classic scripts).
//   node tools/check.mjs            -> exits 1 if any file fails
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { spawnSync } from "node:child_process";

const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const skip = new Set(["node_modules", ".git"]);
const files = [];
(function walk(dir) {
  for (const n of readdirSync(dir)) {
    if (skip.has(n)) continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(m?js)$/.test(n)) files.push(p);
  }
})(root);

let bad = 0;
for (const f of files) {
  const src = readFileSync(f, "utf8");
  const isModule = f.endsWith(".mjs") || /^\s*(import\s[^(]|import\{|export\s)/m.test(src);
  const r = spawnSync(process.execPath, ["--check", `--input-type=${isModule ? "module" : "commonjs"}`], { input: src, encoding: "utf8" });
  if (r.status !== 0) {
    bad++;
    const msg = (r.stderr || "").split("\n").filter((l) => l && !/^\s+at /.test(l) && !/^Node\.js/.test(l)).slice(0, 4).join("\n");
    console.log(`FAIL ${relative(root, f)}\n${msg.replace(/\[stdin\]/g, relative(root, f))}\n`);
  }
}
console.log(`${files.length - bad}/${files.length} files OK`);
process.exit(bad ? 1 : 0);
