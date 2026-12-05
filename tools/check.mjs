// Syntax-check every .js file in the repo.
// Plain `node --check file.js` is NOT reliable for ES modules (Node's module
// auto-detection lets real syntax errors through), so each file is parsed
// explicitly: as an ES module if it uses import/export, else as a classic
// script (service workers, workers). Parsing happens in-process via node:vm
// (SourceTextModule needs --experimental-vm-modules, so this re-launches itself
// once with that flag).
//   node tools/check.mjs            -> exits 1 if any file fails
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { spawn } from "node:child_process";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

if (typeof vm.SourceTextModule !== "function") {
  if (process.env.FC_CHECK_CHILD) { console.error("node:vm SourceTextModule unavailable"); process.exit(2); }
  const r = spawn(process.execPath, ["--experimental-vm-modules", "--no-warnings", ...process.argv.slice(1)],
    { stdio: "inherit", env: { ...process.env, FC_CHECK_CHILD: "1" } });
  r.on("close", (code) => process.exit(code ?? 1));
} else {
  const skip = new Set(["node_modules", ".git"]);
  // Third-party bundles in core/vendor are shipped as published (minified, some are
  // ES modules without import/export at the top); only FreeCore's own files there are checked.
  const VENDOR = join(root, "core", "vendor");
  const OWN_VENDOR = new Set([join(VENDOR, "tesseract", "ocr-worker.js")]);
  const files = [];
  (function walk(dir) {
    for (const n of readdirSync(dir)) {
      if (skip.has(n)) continue;
      const p = join(dir, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(m?js)$/.test(n) && (!p.startsWith(VENDOR) || OWN_VENDOR.has(p))) files.push(p);
    }
  })(root);

  const failures = [];
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    const isModule = f.endsWith(".mjs") || /^\s*(import\s[^(]|import\{|export\s)/m.test(src);
    try {
      if (isModule) new vm.SourceTextModule(src, { identifier: f });
      else new vm.Script(src, { filename: f });
    } catch (e) {
      if (!(e instanceof SyntaxError)) throw e;
      const where = (e.stack || "").split("\n").find((l) => l.includes(f)) || "";
      failures.push({ f, err: `${e.message}${where ? "\n  " + where.trim() : ""}` });
    }
  }
  for (const { f, err } of failures) console.log(`FAIL ${relative(root, f)}\n  ${err}\n`);
  console.log(`${files.length - failures.length}/${files.length} files OK`);
  process.exit(failures.length ? 1 : 0);
}
