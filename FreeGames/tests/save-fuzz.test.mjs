// Fuzz: corrupted / hostile saves (as a restored backup could leave them) go through every game's
// restore path (lib/safe.js: cleanSave → validate → create), then a few frames of play. Nothing may
// throw after the restore, hang, pollute prototypes, or reject a real save.
// Each game runs in its own worker thread so a hang is caught (and reported with the case) instead
// of freezing the test.   node --test tests/save-fuzz.test.mjs      (FUZZ_ONLY=sapper,go to narrow)
import test from "node:test";
import assert from "node:assert/strict";
import { Worker } from "node:worker_threads";
import { availableParallelism } from "node:os";
import { GAMES } from "../games/index.js";

const CASE_MS = Number(process.env.FUZZ_CASE_MS || 6000);
const only = (process.env.FUZZ_ONLY || "").split(",").filter(Boolean);
const games = GAMES.filter((g) => !g.dom && (!only.length || only.includes(g.id))); // the DOM-based flashcard games have no canvas create()/save path
const WORKER = new URL("./fuzz-worker.mjs", import.meta.url);

function runGame(id) {
  return new Promise((resolve) => {
    const out = { id, failures: [], recovered: [], dropped: 0, real: null, cases: 0, bytes: 0, total: 0 };
    const launch = (start) => {
      const w = new Worker(WORKER, { workerData: { id, start }, resourceLimits: { maxOldGenerationSizeMb: 1024 } });
      let cur = { case: start - 1, label: "(load)" }, timer = null, done = false, hung = false;
      const arm = () => { clearTimeout(timer); timer = setTimeout(() => { hung = true; out.failures.push({ i: cur.case, label: cur.label, kind: "hang" }); w.terminate(); }, CASE_MS); };
      arm();
      w.on("message", (m) => {
        if (m.case != null) { cur = m; arm(); return; }
        if (m.real !== undefined && !m.done) { out.real = m.real; out.bytes = m.bytes; return; }
        if (!m.done) return;
        done = true; clearTimeout(timer);
        const r = m.report;
        out.total = r.total; out.cases += r.cases; out.failures.push(...r.failures);
        out.recovered.push(...r.recovered); out.dropped += r.dropped;
        w.terminate();
      });
      w.on("error", (e) => { out.failures.push({ i: cur.case, label: cur.label, kind: "crash", msg: String((e && e.message) || e).slice(0, 200) }); });
      w.on("exit", () => {
        clearTimeout(timer);
        if (done) return resolve(out);
        if (!hung && !out.failures.some((f) => f.i === cur.case)) out.failures.push({ i: cur.case, label: cur.label, kind: "exit" });
        if (cur.case >= 0 && out.failures.length < 40) launch(cur.case + 1); else resolve(out);
      });
    };
    launch(0);
  });
}

test(`corrupted saves never crash, hang or run code in any of ${games.length} games`, { timeout: 30 * 60 * 1000 }, async () => {
  const queue = games.map((g) => g.id), results = [];
  const par = Math.max(1, Math.min(6, availableParallelism() - 1));
  await Promise.all(Array.from({ length: par }, async () => { while (queue.length) results.push(await runGame(queue.shift())); }));
  results.sort((a, b) => a.id.localeCompare(b.id));
  const bad = results.filter((r) => r.failures.length || (r.real && r.real !== "ok" && r.real !== "none"));
  for (const r of bad) {
    console.log(`\n${r.id}: real=${r.real} ${r.failures.length} failure(s) of ${r.total}`);
    for (const f of r.failures.slice(0, 6)) console.log(`  #${f.i} ${f.kind} ${f.label}${f.msg ? " :: " + f.msg : ""}`);
  }
  if (process.env.FUZZ_SUMMARY) console.log(results.map((r) => `${r.id}: real=${r.real} ${r.bytes}B cases=${r.total} dropped=${r.dropped} recovered=${r.recovered.length}${r.recovered.length ? " e.g. " + r.recovered[0].label + " :: " + r.recovered[0].why : ""}`).join("\n"));
  assert.equal(bad.length, 0, `${bad.length} game(s) failed: ${bad.map((r) => r.id).join(", ")}`);
});
