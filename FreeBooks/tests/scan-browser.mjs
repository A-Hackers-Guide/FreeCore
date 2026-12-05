// FreeBooks textbook scanning: real-browser checks over the DevTools protocol
// (headless Edge/Chrome, no npm dependencies; same approach as browser-harness.mjs).
//
//   node FreeBooks/tests/scan-browser.mjs              everything
//   node FreeBooks/tests/scan-browser.mjs ocr          just the OCR accuracy runs
//   node FreeBooks/tests/scan-browser.mjs flow         just the scan → review → save → read flow
//
// Needs the dev server (node tools/serve.mjs). Environment:
//   BASE      app URL (default http://localhost:8420/FreeCore/FreeBooks/)
//   PROFILE   folder for the throwaway browser profile + generated test pictures (default: OS temp); deleted at the end
//   CHROME    browser path if it isn't found automatically
//   SHOTS     folder for screenshots (<size>-<name>.png)
//   VERBOSE=1 print browser console errors as they happen
//
// What it does
//   1. OCR accuracy: renders a textbook page of known text in the browser (canvas), photographs it
//      (rotation, perspective, uneven light, noise, blur, dark background), runs the app's own
//      pipeline (edge detection → perspective fix → enhance → core/ocr.js) and reports character
//      accuracy (1 - edit distance / length) per distortion.
//   2. Flow at phone (412x915) and desktop (1280x800): a fake camera (--use-file-for-fake-video-capture
//      with a .y4m made from a rendered page) → scan screen → shutter → OCR → review → save → the book
//      opens in the reader → read-aloud starts. No CSP violations, no console errors, no horizontal scroll.
// Exit code 0 = all passed, 1 = a check failed, 2 = the harness failed.
// The file name has no ".test." in it on purpose: `node --test` must not pick it up.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const BASE = (process.env.BASE || "http://localhost:8420/FreeCore/FreeBooks/").replace(/\/?$/, "/");
const WAIT = 30000;
const VERBOSE = !!process.env.VERBOSE;
const phases = process.argv.slice(2).filter((a) => ["ocr", "flow"].includes(a));
const runPhases = phases.length ? phases : ["ocr", "flow"];
const SIZES = {
  phone: { w: 412, h: 915, mobile: true, ua: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" },
  desktop: { w: 1280, h: 800, mobile: false },
};

const browserPath = [process.env.CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean).find((b) => existsSync(b));
if (!browserPath) { console.error("No Edge/Chrome found; set CHROME=path"); process.exit(2); }
try { const r = await fetch(BASE, { signal: AbortSignal.timeout(5000) }); if (!r.ok) throw new Error("HTTP " + r.status); }
catch (e) { console.error(`Dev server not reachable at ${BASE} (${e.message}). Start it with: node tools/serve.mjs`); process.exit(2); }

const root = process.env.PROFILE ? (mkdirSync(process.env.PROFILE, { recursive: true }), mkdtempSync(join(process.env.PROFILE, "fbscan-"))) : mkdtempSync(join(tmpdir(), "fbscan-"));
const profile = join(root, "profile");
mkdirSync(profile, { recursive: true });

/* --------------------------------------------- the fake camera's video */
// A tiny .y4m (YUV4MPEG2, 4:2:0) of a textbook page lying on a dark desk, slightly turned.
// Drawn here in Node (no canvas): white page, black "text" bars would not OCR, so the page
// picture itself is rendered by the browser first (phase 0) and handed back as grey pixels.
function writeY4m(file, gray, w, h, frames = 3) {
  const head = Buffer.from(`YUV4MPEG2 W${w} H${h} F5:1 Ip A1:1 C420jpeg\n`);
  const cw = w >> 1, ch = h >> 1;
  const uv = Buffer.alloc(cw * ch, 128);
  const parts = [head];
  for (let f = 0; f < frames; f++) { parts.push(Buffer.from("FRAME\n"), Buffer.from(gray.buffer, gray.byteOffset, w * h), uv, uv); }
  writeFileSync(file, Buffer.concat(parts));
}

/* ------------------------------------------------------------ browser */
let proc = null, ws = null, finished = false;
async function startBrowser(extra = []) {
  proc = spawn(browserPath, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
    "--disable-sync", "--mute-audio", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
    "--use-fake-ui-for-media-stream", ...extra, `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank"], { stdio: "ignore" });
  const portFile = join(profile, "DevToolsActivePort");
  for (let i = 0; i < 160 && !existsSync(portFile); i++) await sleep(250);
  if (!existsSync(portFile)) throw new Error("Browser didn't start");
  const [port, wsPath] = readFileSync(portFile, "utf8").trim().split("\n");
  ws = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("DevTools socket failed")); });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
    else if (m.method) for (const l of listeners) l(m);
  };
}
async function stopBrowser() {
  try { if (ws && ws.readyState === 1) { ws.send(JSON.stringify({ id: 999999, method: "Browser.close" })); await sleep(800); ws.close(); } } catch {}
  // Only ever stop the browser this script started (its own process id and children).
  if (proc && proc.exitCode == null) {
    try { proc.kill(); } catch {}
    await sleep(500);
    if (proc.exitCode == null && process.platform === "win32") spawnSync("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { stdio: "ignore" });
  }
  await sleep(300);
  try { rmSync(join(profile, "DevToolsActivePort"), { force: true }); } catch {}
}
async function shutdown(code) {
  if (finished) return; finished = true;
  await stopBrowser();
  try { rmSync(root, { recursive: true, force: true, maxRetries: 8, retryDelay: 400 }); } catch {}
  process.exit(code);
}
setTimeout(() => { console.error("Harness timed out (12 minutes)."); shutdown(2); }, 12 * 60 * 1000).unref();
process.on("SIGINT", () => shutdown(2));

let nextId = 1;
const pending = new Map(), listeners = new Set();
const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
  const id = nextId++;
  const t = setTimeout(() => { pending.delete(id); rej(new Error(`${method} timed out`)); }, WAIT * 4);
  pending.set(id, { res: (v) => { clearTimeout(t); res(v); }, rej: (e) => { clearTimeout(t); rej(e); } });
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
});

async function openPage(size) {
  const s = SIZES[size];
  const { browserContextId } = await send("Target.createBrowserContext");
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const errors = [], csp = [];
  const onEvent = (m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === "Runtime.exceptionThrown") { const d = m.params.exceptionDetails; const msg = (d.exception && d.exception.description) || d.text; errors.push(msg); if (VERBOSE) console.log(`  [${size}] exception:`, msg); }
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") { const msg = m.params.args.map((a) => a.value ?? a.description ?? "").join(" "); errors.push(msg); if (VERBOSE) console.log(`  [${size}] console.error:`, msg); }
    if (m.method === "Log.entryAdded" && /Content Security Policy|Refused to/i.test(m.params.entry.text)) { csp.push(m.params.entry.text); if (VERBOSE) console.log(`  [${size}] CSP:`, m.params.entry.text); }
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error" && !/Content Security Policy/i.test(m.params.entry.text) && VERBOSE) console.log(`  [${size}] log:`, m.params.entry.text, m.params.entry.url || "");
  };
  listeners.add(onEvent);
  await send("Runtime.enable", {}, sessionId);
  await send("Page.enable", {}, sessionId);
  await send("Log.enable", {}, sessionId);
  await send("Emulation.setDeviceMetricsOverride", { width: s.w, height: s.h, deviceScaleFactor: 1, mobile: s.mobile, screenWidth: s.w, screenHeight: s.h }, sessionId);
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }, sessionId).catch(() => {});
  if (s.mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, sessionId);
  if (s.ua) await send("Emulation.setUserAgentOverride", { userAgent: s.ua }, sessionId);
  await send("Browser.grantPermissions", { permissions: ["videoCapture"], origin: new URL(BASE).origin, browserContextId }).catch(() => {});
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("freebooks.seenReaderHelp", "true"); localStorage.setItem("freebooks.seenPagesHelp", "true");
    for (const t of ["books", "books-club", "books-reader", "books-scan"]) localStorage.setItem("freecore.tour." + t, JSON.stringify("done"));
    } catch {}` }, sessionId);
  const evaluate = async (expression, { timeout = WAIT * 3 } = {}) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, timeout }, sessionId);
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
    return r.result.value;
  };
  const waitFor = async (expression, label, ms = WAIT) => {
    const end = Date.now() + ms;
    let last = null;
    while (Date.now() < end) {
      try { const v = await evaluate(`(async () => (${expression}))()`, { timeout: 8000 }); if (v) return v; } catch (e) { last = e; }
      await sleep(150);
    }
    throw new Error(`waiting for ${label} timed out after ${ms} ms${last ? " (" + String(last.message).split("\n")[0] + ")" : ""}`);
  };
  const click = (selector) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error("no " + ${JSON.stringify(selector)}); el.click(); return true; })()`);
  const shot = async (name) => {
    if (!process.env.SHOTS) return;
    try { mkdirSync(process.env.SHOTS, { recursive: true }); const { data } = await send("Page.captureScreenshot", { format: "png" }, sessionId); writeFileSync(join(process.env.SHOTS, `${size}-${name}.png`), Buffer.from(data, "base64")); } catch (e) { console.log("  screenshot failed:", e.message); }
  };
  const close = async () => {
    listeners.delete(onEvent);
    await send("Target.closeTarget", { targetId }).catch(() => {});
    await send("Target.disposeBrowserContext", { browserContextId }).catch(() => {});
  };
  return { sessionId, evaluate, waitFor, click, close, errors, csp, shot };
}

const results = [];
function record(group, name, ok, detail = "") { results.push({ group, name, ok: !!ok, detail: String(detail).slice(0, 400) }); console.log(`${ok ? "ok  " : "FAIL"} [${group}] ${name}${detail ? " — " + String(detail).slice(0, 400) : ""}`); }
async function step(group, name, fn) {
  try { const r = await fn(); if (r && typeof r === "object" && "ok" in r) record(group, name, r.ok, r.detail); else record(group, name, true, r == null ? "" : r); return r; }
  catch (e) { record(group, name, false, String(e.message || e).split("\n")[0]); return null; }
}
const M = (p) => JSON.stringify(new URL(p, BASE).href);

/* ------------------------------------------------- 1. OCR accuracy */
async function ocrPhase() {
  await startBrowser();
  const pg = await openPage("desktop");
  try {
    await send("Page.navigate", { url: BASE + "#/library" }, pg.sessionId);
    await pg.waitFor(`document.documentElement.dataset.route === "library"`, "library");
    const runs = await pg.evaluate(`import(${M("tests/scan-fixtures.mjs")}).then((m) => m.ocrAccuracyRuns())`, { timeout: 600000 });
    for (const r of runs) record("ocr", r.name, r.ok, r.detail);
    await step("ocr", "no CSP violations", () => ({ ok: !pg.csp.length, detail: pg.csp.join(" | ") }));
    await step("ocr", "no console errors", () => ({ ok: !pg.errors.length, detail: pg.errors.join(" | ") }));
    if (process.env.DUMP) writeFileSync(process.env.DUMP, JSON.stringify(await pg.evaluate(`import(${M("tests/scan-fixtures.mjs")}).then((m) => m.debugCameraLines())`), null, 1));
    // Hand a rendered page back for the fake camera.
    return await pg.evaluate(`import(${M("tests/scan-fixtures.mjs")}).then((m) => m.cameraFrame(1280, 960))`);
  } finally { await pg.close(); await stopBrowser(); }
}

/* ------------------------------------------- 2. scan flow per size */
async function flowPhase(frame) {
  const y4m = join(root, "page.y4m");
  writeY4m(y4m, Uint8Array.from(frame.gray), frame.width, frame.height);
  await startBrowser(["--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${y4m}`]);
  try {
    for (const size of Object.keys(SIZES)) {
      const pg = await openPage(size);
      const G = "flow " + size;
      try {
        await send("Page.navigate", { url: BASE + "#/library" }, pg.sessionId);
        await step(G, "library shows Scan a textbook", () => pg.waitFor(`!!document.querySelector(".scan-start-btn")`, "scan button"));
        await pg.click(".scan-start-btn");
        await step(G, "scan screen opens", () => pg.waitFor(`document.documentElement.dataset.route === "scan" && !!document.querySelector(".scan-page")`, "scan route"));
        await pg.click(".scan-camera-btn");
        await step(G, "camera preview runs (fake camera)", () => pg.waitFor(`(() => { const v = document.querySelector(".scan-cam video"); return v && v.videoWidth > 0 && !v.paused ? v.videoWidth + "x" + v.videoHeight : null; })()`, "video"));
        await sleep(800);
        await pg.shot("camera");
        await pg.click(".scan-shutter");
        await step(G, "shutter adds a page", () => pg.waitFor(`document.querySelectorAll(".scan-cam .scan-strip img").length >= 1`, "thumbnail"));
        await pg.click(".scan-cam-done");
        await step(G, "OCR finishes in the background", () => pg.waitFor(`(() => { const s = document.querySelector(".scan-review [data-status]"); return s && s.dataset.status === "done" ? "done" : null; })()`, "ocr done", 120000));
        await pg.shot("review");
        const text = await pg.evaluate(`(async () => { const m = await import(${M("scan.js")}); return (await m.scanDebug()).pages.map((p) => p.text).join("\\n"); })()`);
        await step(G, "recognised text looks right", () => ({ ok: /cell/i.test(text) && /membrane/i.test(text), detail: JSON.stringify(text.slice(0, 160)) }));
        await step(G, "no horizontal scroll on review", async () => { const r = await pg.evaluate(`[document.documentElement.scrollWidth, innerWidth]`); return { ok: r[0] <= r[1] + 1, detail: r.join(" <= ") }; });
        // Open the first page's editor and back.
        await pg.click(".scan-review .scan-thumb");
        await step(G, "page editor shows image and text", () => pg.waitFor(`!!document.querySelector(".scan-editor img, .scan-editor canvas") && !!document.querySelector(".scan-editor textarea")`, "editor"));
        await pg.shot("editor");
        await pg.evaluate(`(() => { const t = document.querySelector(".scan-editor input[name=title], .scan-title"); return true; })()`);
        await pg.click(".scan-editor-close");
        await pg.evaluate(`(() => { const t = document.querySelector(".scan-review input.scan-title"); t.value = "Biology Scan ${size}"; t.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
        await pg.click(".scan-save");
        await step(G, "saved book opens in the reader", () => pg.waitFor(`document.documentElement.dataset.route === "read" && document.querySelector(".rd-flow") && /cell/i.test(document.querySelector(".rd-flow").textContent) ? "ok" : null`, "reader", 45000));
        await pg.shot("reader");
        await step(G, "book is in the library with chapters", async () => {
          const r = await pg.evaluate(`(async () => { const api = await import(${M("../core/books-api.js")}); const all = await api.listBooks(); const b = all.find((x) => x.title === "Biology Scan ${size}"); if (!b) return null; const ch = await api.getChapters(b.id); const t = await api.getChapterText(b.id, 0); return { scanned: b.scanned, chapters: ch.length, first: ch[0] && ch[0].title, text: t.slice(0, 80) }; })()`);
          return { ok: !!r && r.scanned && r.chapters >= 1 && /cell/i.test(r.text), detail: JSON.stringify(r) };
        });
        await step(G, "read aloud starts", async () => {
          await pg.evaluate(`(() => { window.__spoke = 0; const s = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = (u) => { window.__spoke++; try { s(u); } catch {} }; return true; })()`);
          await pg.evaluate(`import(${M("reader.js")}).then((m) => { m.readerAction("listen"); return true; })`);
          return pg.waitFor(`window.__spoke > 0 ? "spoke " + window.__spoke : null`, "speech", 10000);
        });
        await pg.evaluate(`import(${M("reader.js")}).then((m) => { try { m.readerAction("listen"); } catch {} return true; })`).catch(() => {});
        await step(G, "no CSP violations", () => ({ ok: !pg.csp.length, detail: pg.csp.join(" | ") }));
        await step(G, "no console errors", () => ({ ok: !pg.errors.length, detail: pg.errors.join(" | ") }));
      } catch (e) { record(G, "flow", false, e.message); }
      finally { await pg.close(); }
    }
  } finally { await stopBrowser(); }
}

try {
  let frame = null;
  if (runPhases.includes("ocr") || runPhases.includes("flow")) {
    if (runPhases.includes("ocr")) frame = await ocrPhase();
    else {
      await startBrowser();
      const pg = await openPage("desktop");
      await send("Page.navigate", { url: BASE + "#/library" }, pg.sessionId);
      await pg.waitFor(`document.documentElement.dataset.route === "library"`, "library");
      frame = await pg.evaluate(`import(${M("tests/scan-fixtures.mjs")}).then((m) => m.cameraFrame(1280, 960))`);
      await pg.close(); await stopBrowser();
    }
  }
  if (runPhases.includes("flow")) await flowPhase(frame);
} catch (e) { console.error("Harness error:", e); await shutdown(2); }
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
await shutdown(failed.length ? 1 : 0);
