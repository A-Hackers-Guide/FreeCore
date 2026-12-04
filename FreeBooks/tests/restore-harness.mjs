// FreeBooks hostile-restore harness (security round 2). In a headless browser:
//   1. imports a small text book, then restores tests/hostile-restore.mjs through
//      core's own restoreBackup() (as Settings > Backup & move would) and reloads;
//   2. visits every route (and opens the restored book in the reader) at phone,
//      desktop and TV sizes;
//   3. runs the DOM parser fuzz checks (tests/security-browser.mjs runFuzzChecks) and the
//      earlier in-browser suites (tests/epub-browser.mjs, runSecurityChecks) offline.
// Pass = no payload ran, no route hung or broke, nothing was requested from the
// hostile host, no CSS url() reached the reader, no horizontal scroll.
// The network is mocked: every request to another host gets a canned 503 from
// the DevTools Fetch domain, so no public catalogue is contacted, and the
// service worker is bypassed so every request is seen.
//
//   node FreeBooks/tests/restore-harness.mjs [phone|desktop|tv ...]
// Environment: BASE (default http://localhost:8420/FreeCore/FreeBooks/, server must
// already run), PROFILE (folder for the throwaway browser profile; put it on a
// roomy drive), CHROME (browser path), VERBOSE=1.
// The file name has no ".test." in it on purpose: `node --test` must not pick it up.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const BASE = (process.env.BASE || "http://localhost:8420/FreeCore/FreeBooks/").replace(/\/?$/, "/");
const VERBOSE = !!process.env.VERBOSE;
const LEAK = "leak.invalid";
const SIZES = {
  phone: { w: 412, h: 915, mobile: true, ua: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" },
  desktop: { w: 1280, h: 800, mobile: false },
  tv: { w: 1600, h: 900, mobile: false, ua: "Mozilla/5.0 (Linux; Android 12; BRAVIA 4K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 SmartTV" },
};
const want = process.argv.slice(2).filter((a) => SIZES[a]);
const runSizes = want.length ? want : Object.keys(SIZES);
const browserPath = [process.env.CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean).find((b) => existsSync(b));
if (!browserPath) { console.error("No browser found; set CHROME=path"); process.exit(2); }
try { const r = await fetch(BASE, { signal: AbortSignal.timeout(5000) }); if (!r.ok) throw new Error("HTTP " + r.status); }
catch (e) { console.error(`Dev server not reachable at ${BASE} (${e.message}).`); process.exit(2); }

let profile;
if (process.env.PROFILE) { mkdirSync(process.env.PROFILE, { recursive: true }); profile = mkdtempSync(join(process.env.PROFILE, "fbrestore-")); }
else profile = mkdtempSync(join(tmpdir(), "fbrestore-"));
const proc = spawn(browserPath, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
  "--disable-sync", "--mute-audio", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
  `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank"], { stdio: "ignore" });
let ws = null, finished = false;
async function shutdown(code) {
  if (finished) return; finished = true;
  try { if (ws && ws.readyState === 1) { ws.send(JSON.stringify({ id: 999999, method: "Browser.close" })); await sleep(800); ws.close(); } } catch {}
  // Only ever stop the browser this script started (its own process id and children).
  if (proc.exitCode == null) {
    try { proc.kill(); } catch {}
    await sleep(500);
    if (proc.exitCode == null && process.platform === "win32") spawnSync("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { stdio: "ignore" });
  }
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 400 }); } catch {}
  process.exit(code);
}
const watchdog = setTimeout(() => { console.error("Harness timed out (8 minutes)."); shutdown(2); }, 8 * 60 * 1000);
process.on("SIGINT", () => shutdown(2));

const portFile = join(profile, "DevToolsActivePort");
for (let i = 0; i < 120 && !existsSync(portFile); i++) await sleep(250);
if (!existsSync(portFile)) { console.error("Browser didn't start"); await shutdown(2); }
const [port, wsPath] = readFileSync(portFile, "utf8").trim().split("\n");
ws = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("DevTools socket failed")); });
let nextId = 1;
const pending = new Map(), listeners = new Set();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
  else if (m.method) for (const l of listeners) l(m);
};
const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
  const id = nextId++;
  const t = setTimeout(() => { pending.delete(id); rej(new Error(`${method} timed out`)); }, 30000);
  pending.set(id, { res: (v) => { clearTimeout(t); res(v); }, rej: (e) => { clearTimeout(t); rej(e); } });
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
});
const isLocal = (u) => { try { const x = new URL(u); return !/^(https?|wss?):$/.test(x.protocol) || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(x.hostname); } catch { return true; } };

async function openPage(size) {
  const s = SIZES[size];
  const { browserContextId } = await send("Target.createBrowserContext");
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const errors = [], remote = [];
  const onEvent = (m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === "Network.requestWillBeSent" && !isLocal(m.params.request.url)) remote.push(m.params.request.url);
    if (m.method === "Fetch.requestPaused") {
      const u = m.params.request.url;
      if (isLocal(u)) send("Fetch.continueRequest", { requestId: m.params.requestId }, sessionId).catch(() => {});
      else send("Fetch.fulfillRequest", { requestId: m.params.requestId, responseCode: 503, responseHeaders: [{ name: "Access-Control-Allow-Origin", value: "*" }, { name: "Content-Type", value: "text/plain" }], body: "" }, sessionId).catch(() => {});
    }
    if (m.method === "Runtime.exceptionThrown") { const d = m.params.exceptionDetails; errors.push((d.exception && d.exception.description) || d.text); }
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
  };
  listeners.add(onEvent);
  await send("Fetch.enable", { patterns: [{ urlPattern: "*" }] }, sessionId);
  await send("Runtime.enable", {}, sessionId);
  await send("Page.enable", {}, sessionId);
  await send("Network.enable", {}, sessionId);
  await send("Network.setBypassServiceWorker", { bypass: true }, sessionId).catch(() => {});
  await send("Emulation.setDeviceMetricsOverride", { width: s.w, height: s.h, deviceScaleFactor: 1, mobile: s.mobile, screenWidth: s.w, screenHeight: s.h }, sessionId);
  if (s.mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, sessionId);
  if (s.ua) await send("Emulation.setUserAgentOverride", { userAgent: s.ua }, sessionId);
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("freebooks.seenReaderHelp", "true"); localStorage.setItem("freebooks.seenPagesHelp", "true");
    for (const t of ["books", "books-club", "books-reader"]) localStorage.setItem("freecore.tour." + t, JSON.stringify("done")); } catch {} window.__fbPwned = window.__fbPwned || [];` }, sessionId);
  const evaluate = async (expression, timeout = 20000) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, timeout }, sessionId);
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
    return r.result.value;
  };
  const waitFor = async (expression, label, ms = 10000) => {
    const end = Date.now() + ms;
    let last = null;
    while (Date.now() < end) {
      try { const v = await evaluate(`(async () => (${expression}))()`, 5000); if (v) return v; } catch (e) { last = e; }
      await sleep(120);
    }
    throw new Error(`waiting for ${label} timed out${last ? " (" + String(last.message).split("\n")[0] + ")" : ""}`);
  };
  const close = async () => { listeners.delete(onEvent); await send("Target.closeTarget", { targetId }).catch(() => {}); await send("Target.disposeBrowserContext", { browserContextId }).catch(() => {}); };
  return { sessionId, evaluate, waitFor, close, errors, remote };
}

const results = [];
const record = (size, name, ok, detail = "") => results.push({ size, name, ok: !!ok, detail: String(detail).slice(0, 300) });
async function step(size, name, fn) {
  try { const r = await fn(); if (r && typeof r === "object" && "ok" in r) record(size, name, r.ok, r.detail); else record(size, name, true, r == null ? "" : r); }
  catch (e) { record(size, name, false, String(e.message || e).split("\n")[0]); }
}
const M = (p) => JSON.stringify(BASE + p);

async function runSize(size) {
  const pg = await openPage(size);
  const { evaluate, waitFor } = pg;
  try {
    await send("Page.navigate", { url: BASE + "#/" }, pg.sessionId);
    await step(size, "app shell renders", () => waitFor(`document.documentElement.dataset.route === "home" && !!document.querySelector("main, .main")`, "home route", 20000));
    // A real book to read, then the hostile backup on top (merge, as a restore does).
    const readId = await evaluate(`(async () => {
      const b = await import(${M("books.js")});
      const text = "Title: Restore Harness\\nAuthor: Harness\\n\\n" + Array.from({ length: 6 }, (_, i) => "CHAPTER " + (i + 1) + "\\n\\n" + "Some words in a sentence. ".repeat(200)).join("\\n\\n");
      const [r] = await b.importFiles([new File([text], "restore-harness.txt", { type: "text/plain" })]);
      const { hostileBackup } = await import(${M("tests/hostile-restore.mjs")});
      const core = await import(${M("../core/core.js")});
      await core.restoreBackup(hostileBackup({ readId: r.id }));
      return r.id;
    })()`, 30000).catch((e) => { record(size, "restore the hostile backup", false, e.message); return null; });
    if (readId) record(size, "restore the hostile backup", true, readId);
    const mark = pg.remote.length;
    await send("Page.reload", { ignoreCache: true }, pg.sessionId);
    await step(size, "app starts after the restore", () => waitFor(`document.documentElement.dataset.route === "home" && !!document.querySelector("main, .main")`, "home after restore", 20000));
    await sleep(3500); // launch tasks (club reminder, audio dock, idle reader load) run
    const routes = ["#/", "#/search", "#/search?q=pride", "#/library", "#/library?f=downloaded", "#/library?f=shelf:s1", "#/library?f=want", "#/stats", "#/notes", "#/browse",
      "#/shelf/x", "#/author/Real%20Author", "#/book/g1342", "#/book/ok%3A1", "#/book/se%3Aevil", "#/book/local%3Abad", "#/review", "#/lists", "#/lists?id=x", "#/kids", "#/series", "#/series?name=x",
      "#/opds", "#/vocab", "#/wikisource", "#/club", "#/club?id=c1", "#/club?id=c2", "#/streak", "#/read/ok%3A1", "#/nowhere"];
    if (readId) routes.push("#/read/" + encodeURIComponent(readId));
    const broken = [], slow = [], wide = [];
    for (const r of routes) {
      await evaluate(`location.hash = ${JSON.stringify(r)}; true`);
      try {
        await waitFor(`(() => { const m = document.querySelector("main, .main"); return m && m.textContent.trim().length > 0 && !m.querySelector(".loading .spinner, .rd-loading .spinner"); })()`, r, 9000);
      } catch { slow.push(r); }
      await sleep(400);
      const w = await evaluate(`[document.documentElement.scrollWidth, innerWidth]`).catch(() => [0, 0]);
      if (w[0] > w[1] + 1) wide.push(`${r} ${w[0]}>${w[1]}`);
      const crashed = await evaluate(`/Something went wrong|TypeError|is not a function/.test((document.querySelector("main, .main") || document.body).textContent)`).catch(() => true);
      if (crashed) broken.push(r);
    }
    record(size, `every route renders (${routes.length})`, !broken.length, broken.join(" "));
    record(size, "no route stays loading", !slow.length, slow.join(" "));
    record(size, "no horizontal scroll on any route", !wide.length, wide.join(" | "));
    if (readId) {
      await evaluate(`location.hash = "#/read/" + ${JSON.stringify(encodeURIComponent(readId))}; true`);
      await step(size, "restored book opens in the reader", () => waitFor(`(async () => { const d = (await import(${M("reader.js")})).readerDebug(); return d && !d.rendering && document.querySelector(".rd-flow") && document.querySelector(".rd-flow").textContent.length > 50 ? "ch " + d.ch : null; })()`, "reader", 15000));
      await step(size, "reader: no CSS url() from restored colours, fonts or custom CSS", async () => {
        const r = await evaluate(`(() => {
          const root = document.querySelector(".reader");
          const vars = root ? ["--rd-bg", "--rd-fg", "--rd-font", "--rd-size", "--rd-line"].map((k) => k + "=" + root.style.getPropertyValue(k)) : [];
          const css = Array.from(document.querySelectorAll("style")).map((s) => s.textContent).join("\\n");
          return { vars: vars.join(" "), bad: /url\\(|leak\\.invalid/i.test(vars.join(" ")) || /leak\\.invalid/.test(css) };
        })()`);
        return { ok: !r.bad, detail: r.vars };
      });
      await evaluate(`(async () => { (await import(${M("reader.js")})).readerAction && (await import(${M("reader.js")})).readerAction("nextChapter"); return true; })()`).catch(() => {});
      await sleep(1200);
      await evaluate(`location.hash = "#/library"; true`);
      await waitFor(`(async () => !(await import(${M("reader.js")})).readerOpen())()`, "reader closed", 8000).catch(() => {});
    }
    // The restored catalog list shows where each catalog points.
    await evaluate(`location.hash = "#/opds"; true`);
    await step(size, "restored catalogs show their host", () => waitFor(`[...document.querySelectorAll(".list .item .sub")].some((e) => e.textContent.includes(${JSON.stringify(LEAK)}))`, "catalog host", 6000));
    // The earlier in-browser suites (EPUB reading, hostile books), here with the network mocked.
    for (const [file, fn] of [["tests/epub-browser.mjs", "runEpubChecks"], ["tests/security-browser.mjs", "runSecurityChecks"]]) {
      const res = await evaluate(`import(${M(file)}).then((m) => m.${fn}())`, 120000).catch((e) => [{ name: fn, ok: false, detail: e.message }]);
      const bad = res.filter((c) => !c.ok);
      record(size, `${fn}: ${res.length - bad.length}/${res.length}`, !bad.length, bad.slice(0, 3).map((c) => c.name + ": " + c.detail).join(" | "));
    }
    const fuzz = await evaluate(`import(${M("tests/security-browser.mjs")}).then((m) => m.runFuzzChecks())`, 120000).catch((e) => [{ name: "runFuzzChecks", ok: false, detail: e.message }]);
    for (const c of fuzz) record(size, "fuzz: " + c.name, c.ok, c.ok ? "" : c.detail);
    await sleep(800);
    await step(size, "no payload ran", async () => { const p = await evaluate(`(window.__fbPwned || []).join(", ")`); return { ok: !p, detail: p }; });
    const leaks = pg.remote.slice(mark).filter((u) => u.includes(LEAK));
    record(size, "the hostile host was never contacted", !leaks.length, leaks.slice(0, 5).join(" "));
    // Positive control: the watcher does see a request to the hostile host when one is made.
    const before = pg.remote.length;
    await evaluate(`(() => { const i = new Image(); i.src = "https://${LEAK}/probe-" + Date.now() + ".png"; return true; })()`);
    await sleep(800);
    record(size, "network watcher sees a request to the hostile host (control)", pg.remote.slice(before).some((u) => u.includes(LEAK + "/probe-")));
    const others = [...new Set(pg.remote.slice(mark, before).map((u) => { try { return new URL(u).host; } catch { return u; } }))];
    record(size, `other hosts asked: ${others.length} (all answered by the mock)`, true, others.join(", ") || "none");
    const errs = pg.errors.filter((e) => !/Failed to load resource|net::ERR_|503|favicon|HTTP 5\d\d/i.test(e));
    record(size, "no uncaught page errors", !errs.length, errs.slice(0, 3).join(" | "));
  } finally { await pg.close(); }
}

const t0 = Date.now();
for (const size of runSizes) {
  const s = SIZES[size];
  console.log(`\n== ${size} ${s.w}x${s.h}`);
  const before = results.length;
  try { await runSize(size); } catch (e) { record(size, "harness", false, e.message); }
  for (const r of results.slice(before)) console.log(`  ${r.ok ? "ok  " : "FAIL"} ${r.name}${r.detail && (!r.ok || VERBOSE || r.detail.length < 90) ? "  -- " + r.detail : ""}`);
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed at ${runSizes.join(", ")} in ${Math.round((Date.now() - t0) / 1000)} s.`);
for (const f of failed) console.log(`  FAIL [${f.size}] ${f.name}: ${f.detail}`);
clearTimeout(watchdog);
await shutdown(failed.length ? 1 : 0);
