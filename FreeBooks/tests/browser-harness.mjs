// FreeBooks headless browser harness: runs the in-browser EPUB checks
// (tests/epub-browser.mjs, with books built by tests/epubgen.mjs) and drives the
// real reader at phone, desktop and TV sizes over the DevTools protocol.
// No npm dependencies: Node's built-in WebSocket talks to headless Edge/Chrome
// (same approach as tools/make-screenshots.mjs).
//
// HOW TO RUN (needs the dev server: node tools/serve.mjs, Node 22+):
//   node FreeBooks/tests/browser-harness.mjs                    all three sizes
//   node FreeBooks/tests/browser-harness.mjs phone tv           just some sizes
//   BASE=http://localhost:8420/FreeCore/FreeBooks/ node FreeBooks/tests/browser-harness.mjs
// Environment:
//   BASE        app URL (default http://localhost:8420/FreeCore/FreeBooks/)
//   PROFILE     folder for the throwaway browser profile (default: a new temp
//               folder; point it at a roomy drive when the system drive is full).
//               It is deleted at the end.
//   CHROME      path to the browser if it isn't found automatically
//   TIMEOUT_MS  per-wait limit (default 20000); the whole run is capped at 6 minutes
//   VERBOSE=1   also print browser console errors as they happen
//   MOCK_NET=1  answer every request to another host with a canned 503 (no public
//               catalogue is contacted; the service worker is bypassed)
//   SHOTS=dir   save screenshots of the reader and the round-7 screens there (<size>-<name>.png)
// Exit code 0 = every check passed, 1 = a check failed, 2 = the harness itself failed.
//
// Sizes: phone 412x915 (touch, mobile UA), desktop 1280x800, TV 1600x900 (TV UA,
// so the app takes its ten-foot layout). Each size gets a fresh browser context
// (clean storage, like a first visit).
//
// Navigation inside the app is by hash, which fires no load event, so every
// step waits on a concrete DOM / app condition (polled with Runtime.evaluate)
// with a timeout. Never wait on Page.loadEventFired after a hash change.
// The reader state comes from readerDebug() in reader.js (kept for this harness).
//
// The file name has no ".test." in it on purpose: `node --test` must not pick it up.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const BASE = (process.env.BASE || "http://localhost:8420/FreeCore/FreeBooks/").replace(/\/?$/, "/");
const WAIT = Number(process.env.TIMEOUT_MS || 20000);
const VERBOSE = !!process.env.VERBOSE;
const SIZES = {
  phone: { w: 412, h: 915, mobile: true, ua: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" },
  desktop: { w: 1280, h: 800, mobile: false },
  tv: { w: 1600, h: 900, mobile: false, ua: "Mozilla/5.0 (Linux; Android 12; BRAVIA 4K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 SmartTV" },
};
const want = process.argv.slice(2).filter((a) => SIZES[a]);
const runSizes = want.length ? want : Object.keys(SIZES);

const browserPath = [process.env.CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].filter(Boolean).find((b) => existsSync(b));
if (!browserPath) { console.error("No Edge/Chrome found; set CHROME=path"); process.exit(2); }

// The dev server must be up before we start a browser.
try { const r = await fetch(BASE, { signal: AbortSignal.timeout(5000) }); if (!r.ok) throw new Error("HTTP " + r.status); }
catch (e) { console.error(`Dev server not reachable at ${BASE} (${e.message}). Start it with: node tools/serve.mjs`); process.exit(2); }

/* ------------------------------------------------------------ browser */
let profile;
if (process.env.PROFILE) { mkdirSync(process.env.PROFILE, { recursive: true }); profile = mkdtempSync(join(process.env.PROFILE, "fbharness-")); }
else profile = mkdtempSync(join(tmpdir(), "fbharness-"));
const proc = spawn(browserPath, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
  "--disable-sync", "--mute-audio", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
  `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank"], { stdio: "ignore" });
let ws = null;
let finished = false;
async function shutdown(code) {
  if (finished) return; finished = true;
  try { if (ws && ws.readyState === 1) { ws.send(JSON.stringify({ id: 999999, method: "Browser.close" })); await sleep(800); ws.close(); } } catch {}
  // Only ever stop the browser this script started (by its own process id and children).
  if (proc.exitCode == null) {
    try { proc.kill(); } catch {}
    await sleep(500);
    if (proc.exitCode == null && process.platform === "win32") spawnSync("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { stdio: "ignore" });
  }
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 400 }); } catch {}
  process.exit(code);
}
const watchdog = setTimeout(() => { console.error("Harness timed out (6 minutes)."); shutdown(2); }, 6 * 60 * 1000);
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
  const t = setTimeout(() => { pending.delete(id); rej(new Error(`${method} timed out`)); }, WAIT + 5000);
  pending.set(id, { res: (v) => { clearTimeout(t); res(v); }, rej: (e) => { clearTimeout(t); rej(e); } });
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
});

/* --------------------------------------------------------------- page */
async function openPage(size) {
  const s = SIZES[size];
  const { browserContextId } = await send("Target.createBrowserContext");
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const errors = [];
  const requests = []; // every request the page made: { url, type } (Network.requestWillBeSent)
  const onEvent = (m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === "Network.requestWillBeSent") requests.push({ url: m.params.request.url, type: m.params.type || "" });
    if (m.method === "Fetch.requestPaused") {
      const local = (() => { try { const x = new URL(m.params.request.url); return !/^(https?|wss?):$/.test(x.protocol) || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(x.hostname); } catch { return true; } })();
      if (local) send("Fetch.continueRequest", { requestId: m.params.requestId }, sessionId).catch(() => {});
      else send("Fetch.fulfillRequest", { requestId: m.params.requestId, responseCode: 503, responseHeaders: [{ name: "Access-Control-Allow-Origin", value: "*" }], body: "" }, sessionId).catch(() => {});
    }
    if (m.method === "Runtime.exceptionThrown") { const d = m.params.exceptionDetails; const msg = (d.exception && d.exception.description) || d.text; errors.push(msg); if (VERBOSE) console.log(`  [${size}] exception:`, msg); }
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") { const msg = m.params.args.map((a) => a.value ?? a.description ?? "").join(" "); errors.push(msg); if (VERBOSE) console.log(`  [${size}] console.error:`, msg); }
  };
  listeners.add(onEvent);
  await send("Runtime.enable", {}, sessionId);
  await send("Page.enable", {}, sessionId);
  await send("Network.enable", {}, sessionId);
  if (process.env.MOCK_NET) {
    await send("Fetch.enable", { patterns: [{ urlPattern: "*" }] }, sessionId);
    await send("Network.setBypassServiceWorker", { bypass: true }, sessionId).catch(() => {});
  }
  await send("Emulation.setDeviceMetricsOverride", { width: s.w, height: s.h, deviceScaleFactor: 1, mobile: s.mobile, screenWidth: s.w, screenHeight: s.h }, sessionId);
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }, sessionId).catch(() => {});
  if (s.mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, sessionId);
  if (s.ua) await send("Emulation.setUserAgentOverride", { userAgent: s.ua }, sessionId);
  // Skip first-run tours and the install banner so they can't take the keyboard.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("freebooks.seenReaderHelp", "true"); localStorage.setItem("freebooks.seenPagesHelp", "true");
    for (const t of ["books", "books-club", "books-reader"]) localStorage.setItem("freecore.tour." + t, JSON.stringify("done"));
    } catch {}` }, sessionId);
  const evaluate = async (expression, { timeout = WAIT } = {}) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, timeout }, sessionId);
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
    return r.result.value;
  };
  // Polls an expression until it is truthy; returns its value or throws after `ms`.
  const waitFor = async (expression, label, ms = WAIT) => {
    const end = Date.now() + ms;
    let last = null;
    while (Date.now() < end) {
      try { const v = await evaluate(`(async () => (${expression}))()`, { timeout: 5000 }); if (v) return v; } catch (e) { last = e; }
      await sleep(100);
    }
    throw new Error(`waiting for ${label} timed out after ${ms} ms${last ? " (" + String(last.message).split("\n")[0] + ")" : ""}`);
  };
  const key = async (k, code, vk) => {
    for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }, sessionId);
  };
  const shot = async (name) => {
    if (!process.env.SHOTS) return;
    try { mkdirSync(process.env.SHOTS, { recursive: true }); const { data } = await send("Page.captureScreenshot", { format: "png" }, sessionId); writeFileSync(join(process.env.SHOTS, `${size}-${name}.png`), Buffer.from(data, "base64")); } catch (e) { console.log("  screenshot failed:", e.message); }
  };
  const close = async () => {
    listeners.delete(onEvent);
    await send("Target.closeTarget", { targetId }).catch(() => {});
    await send("Target.disposeBrowserContext", { browserContextId }).catch(() => {});
  };
  return { sessionId, evaluate, waitFor, key, close, errors, shot, requests };
}

/* -------------------------------------------------------------- checks */
const results = []; // { size, name, ok, detail }
function record(size, name, ok, detail = "") { results.push({ size, name, ok: !!ok, detail: String(detail).slice(0, 300) }); }

async function step(size, name, fn) {
  try { const r = await fn(); if (r && typeof r === "object" && "ok" in r) record(size, name, r.ok, r.detail); else record(size, name, true, r == null ? "" : r); }
  catch (e) { record(size, name, false, String(e.message || e).split("\n")[0]); }
}

const M = (p) => JSON.stringify(BASE + p); // absolute module URL: the same instance the app uses

async function runSize(size) {
  const s = SIZES[size];
  const pg = await openPage(size);
  const { evaluate, waitFor, key, shot } = pg;
  try {
    await send("Page.navigate", { url: BASE + "#/" }, pg.sessionId);
    await step(size, "app shell renders", () => waitFor(`document.documentElement.dataset.route === "home" && !!document.querySelector("main, .main") && location.href.startsWith(${JSON.stringify(BASE)}) ? "form=" + document.documentElement.dataset.form : null`, "home route"));
    if (size === "tv") await step(size, "TV size gets the ten-foot layout", async () => { const f = await evaluate(`document.documentElement.dataset.form`); return { ok: f === "tv", detail: "form=" + f }; });
    await step(size, "no horizontal scroll on home", async () => { const r = await evaluate(`[document.documentElement.scrollWidth, innerWidth]`); return { ok: r[0] <= r[1] + 1, detail: r.join(" <= ") }; });

    // 1. In-browser EPUB parser checks (DOMParser needed).
    await step(size, "epub-browser.mjs loads", () => waitFor(`import(${M("tests/epub-browser.mjs")}).then(() => true)`, "epub checks module"));
    const epub = await evaluate(`import(${M("tests/epub-browser.mjs")}).then((m) => m.runEpubChecks())`).catch((e) => [{ name: "runEpubChecks", ok: false, detail: e.message }]);
    for (const c of epub) record(size, "epub: " + c.name, c.ok, c.ok ? "" : c.detail);

    // 2. Import generated books (epubgen.mjs) through the app's own import path.
    const ids = await evaluate(`(async () => {
      const g = await import(${M("tests/epubgen.mjs")});
      const b = await import(${M("books.js")});
      const prose = g.bigBookChapters({ words: 9000, chapters: 6 });
      const main = new File([g.makeEpub({ title: "Harness Prose", author: "Harness", chapters: prose })], "harness-prose.epub", { type: "application/epub+zip" });
      const rtl = new File([g.makeEpub({ title: "Harness RTL", lang: "ar", rtl: true, chapters: [{ title: "a", html: "<p>" + "مرحبا بالعالم ".repeat(400) + "</p>" }, { title: "b", html: "<p>ثانيا</p>" }] })], "harness-rtl.epub", { type: "application/epub+zip" });
      const edge = new File([g.edgeCaseEpub()], "harness-edge.epub", { type: "application/epub+zip" });
      const out = await b.importFiles([main, rtl, edge]);
      return out.map((r) => r.id);
    })()`).catch((e) => { record(size, "import generated EPUBs", false, e.message); return null; });
    if (ids) record(size, "import generated EPUBs", ids.length === 3, ids.join(", "));
    const [mainId, rtlId, edgeId] = ids || [];

    // 3. The reader itself (hash navigation: wait on reader state, not load events).
    if (mainId) {
      const dbg = `(await import(${M("reader.js")})).readerDebug()`;
      const ready = `(async () => { const d = ${dbg}; return d && !d.rendering && d.pages >= 1 && !document.querySelector(".reader .rd-loading") ? d : null; })()`;
      await evaluate(`location.hash = "#/read/" + encodeURIComponent(${JSON.stringify(mainId)}); true`);
      let d0 = null;
      await step(size, "reader opens a chapter", async () => { d0 = await waitFor(ready, "reader ready"); return { ok: d0.length > 100, detail: JSON.stringify(d0) }; });
      await shot("reader");
      if (d0) {
        await step(size, "reader: page text is visible", async () => {
          const t = await evaluate(`(() => { const f = document.querySelector(".rd-flow"); const r = f && f.getBoundingClientRect(); return f ? [Math.round(r.width), Math.round(r.height), f.textContent.trim().length] : null; })()`);
          return { ok: t && t[0] > 200 && t[1] > 200 && t[2] > 100, detail: JSON.stringify(t) };
        });
        await step(size, "reader: no horizontal page scroll", async () => { const r = await evaluate(`[document.documentElement.scrollWidth, innerWidth]`); return { ok: r[0] <= r[1] + 1, detail: r.join(" <= ") }; });
        await step(size, "reader: layout fits the size", async () => {
          const d = await waitFor(ready, "reader ready");
          // Phones always show one column; wide screens may show two.
          return { ok: s.w < 600 ? d.cols === 1 : d.cols >= 1, detail: `cols=${d.cols} pages=${d.pages} mode=${d.mode}` };
        });
        if (d0.mode !== "scroll" && d0.pages > 1) {
          await evaluate(`document.querySelector(".rd-flow").focus(); true`);
          await key("ArrowRight", "ArrowRight", 39);
          await step(size, "reader: ArrowRight turns the page", async () => { const d = await waitFor(`(async () => { const d = ${dbg}; return d && d.page === ${d0.page + 1} && !d.rendering ? d : null; })()`, "next page", 8000); return { ok: d.start > d0.start, detail: `page ${d0.page} -> ${d.page}, offset ${d0.start} -> ${d.start}` }; });
          await key("ArrowLeft", "ArrowLeft", 37);
          await step(size, "reader: ArrowLeft goes back", () => waitFor(`(async () => { const d = ${dbg}; return d && d.page === ${d0.page} ? "page " + d.page : null; })()`, "previous page", 8000));
        } else record(size, "reader: page turning", true, `skipped (${d0.mode} mode, ${d0.pages} page)`);
        await evaluate(`(async () => { (await import(${M("reader.js")})).readerAction("nextChapter"); return true; })()`);
        await step(size, "reader: next chapter", () => waitFor(`(async () => { const d = ${dbg}; return d && d.ch === ${d0.ch + 1} && !d.rendering ? "chapter " + d.ch : null; })()`, "chapter change", 10000));
        await step(size, "reader: position saved", () => waitFor(`(async () => { const s = await import(${M("store.js")}); const p = await s.getProgress(${JSON.stringify(mainId)}); return p && p.ch === ${d0.ch + 1} ? "ch " + p.ch + " " + Math.round((p.pct || 0) * 100) + "%" : null; })()`, "saved progress", 10000));
        await evaluate(`(async () => { (await import(${M("reader.js")})).readerAction("toc"); return true; })()`);
        await step(size, "reader: contents dialog opens", () => waitFor(`document.querySelector(".backdrop") ? document.querySelectorAll(".backdrop a, .backdrop button.item, .backdrop .item").length : 0`, "contents dialog", 8000));
        await evaluate(`document.querySelectorAll(".backdrop").forEach((b) => b.remove()); true`);
      }
      // Leaving the reader closes it (hash change again: wait on the DOM).
      await evaluate(`location.hash = "#/library"; true`);
      await step(size, "reader closes on leaving", () => waitFor(`(async () => !(await import(${M("reader.js")})).readerOpen() && !document.querySelector(".reader") && document.documentElement.dataset.route === "library")()`, "reader closed"));
    }
    if (rtlId) {
      await evaluate(`location.hash = "#/read/" + encodeURIComponent(${JSON.stringify(rtlId)}); true`);
      await step(size, "RTL book opens right-to-left", async () => {
        const d = await waitFor(`(async () => { const d = (await import(${M("reader.js")})).readerDebug(); return d && !d.rendering && d.rtl != null && document.querySelector(".rd-flow") ? d : null; })()`, "RTL reader");
        const dir = await evaluate(`(() => { const f = document.querySelector(".rd-flow"); const el = f && f.querySelector("[dir]"); return getComputedStyle(el || f).direction; })()`);
        return { ok: d.rtl === true && dir === "rtl", detail: `rtl=${d.rtl} direction=${dir}` };
      });
      await evaluate(`location.hash = "#/library"; true`);
      await waitFor(`(async () => !(await import(${M("reader.js")})).readerOpen())()`, "reader closed").catch(() => {});
    }
    if (edgeId) {
      await evaluate(`location.hash = "#/read/" + encodeURIComponent(${JSON.stringify(edgeId)}) + "?ch=1"; true`);
      await step(size, "edge-case book: notes chapter renders", async () => {
        await waitFor(`(async () => { const d = (await import(${M("reader.js")})).readerDebug(); return d && d.ch === 1 && !d.rendering; })()`, "edge chapter");
        const r = await evaluate(`(() => { const f = document.querySelector(".rd-flow"); const t = f.querySelector("table.bk-table"); return { table: !!t, noteref: !!f.querySelector("a[data-href]"), overflow: document.documentElement.scrollWidth > innerWidth + 1 }; })()`);
        return { ok: r.table && r.noteref && !r.overflow, detail: JSON.stringify(r) };
      });
      await evaluate(`location.hash = "#/library"; true`);
      await waitFor(`(async () => !(await import(${M("reader.js")})).readerOpen())()`, "reader closed").catch(() => {});
    }

    // 4. Screens added in round 7 render at this size.
    await evaluate(`location.hash = "#/streak"; true`);
    await step(size, "streak calendar page renders", () => waitFor(`document.documentElement.dataset.route === "streak" && document.querySelectorAll(".streak-cal .sc-day").length >= 28 ? document.querySelectorAll(".streak-cal .sc-day").length + " days" : null`, "streak calendar"));
    await shot("streak");
    await step(size, "streak page: no horizontal scroll", async () => { const r = await evaluate(`[document.documentElement.scrollWidth, innerWidth]`); return { ok: r[0] <= r[1] + 1, detail: r.join(" <= ") }; });
    if (mainId) {
      await evaluate(`location.hash = "#/read/" + encodeURIComponent(${JSON.stringify(mainId)}); true`);
      await waitFor(`(async () => { const d = (await import(${M("reader.js")})).readerDebug(); return d && !d.rendering; })()`, "reader ready").catch(() => {});
      await evaluate(`(async () => { (await import(${M("reader.js")})).readerAction("readability"); return true; })()`);
      await step(size, "reading level dialog", () => waitFor(`(() => { const el = document.querySelector(".backdrop .rl-grade"); return el && el.textContent.trim(); })()`, "reading level", 15000));
      await shot("reading-level");
      await evaluate(`document.querySelectorAll(".backdrop").forEach((b) => b.remove()); true`);
      await evaluate(`(async () => { (await import(${M("reader.js")})).readerAction("colorLabels"); return true; })()`);
      await step(size, "highlight colour meanings dialog", () => waitFor(`document.querySelectorAll(".backdrop .cl-row input").length === 5 ? "5 colours" : null`, "colour meanings", 8000));
      await evaluate(`document.querySelectorAll(".backdrop").forEach((b) => b.remove()); true`);
      await evaluate(`(async () => { (await import(${M("reader.js")})).readerAction("ttsSettings"); return true; })()`);
      await step(size, "read-aloud: per-book voice and speed switch", async () => {
        const box = await waitFor(`(() => { const p = document.querySelector(".rd-tts"); if (!p) return null; const row = [...p.querySelectorAll("label.row")].find((l) => /Only for this book/.test(l.textContent)); return row ? true : null; })()`, "read-aloud panel", 8000);
        const saved = await evaluate(`(async () => { const p = document.querySelector(".rd-tts"); const row = [...p.querySelectorAll("label.row")].find((l) => /Only for this book/.test(l.textContent)); const cb = row.querySelector("input"); cb.click(); await new Promise((r) => setTimeout(r, 150)); return localStorage.getItem("freebooks.ttsBook:" + ${JSON.stringify(mainId)}); })()`);
        return { ok: box && saved && JSON.parse(saved).rate > 0, detail: saved };
      });
      await evaluate(`location.hash = "#/library"; true`);
      await waitFor(`(async () => !(await import(${M("reader.js")})).readerOpen())()`, "reader closed").catch(() => {});
    }
    // Club packet file: build one, add it, and see it on the club page.
    await step(size, "club packet file opens into a club", async () => {
      const id = await evaluate(`(async () => {
        const L = await import(${M("logic.js")}); const C = await import(${M("club.js")});
        const p = L.makeClubPacket({ club: { name: "Harness club", book: { title: "Harness Prose", author: "Harness" }, sessions: [{ date: "2026-12-20", label: "Chapters 1-3", from: 0, to: 2, q: [] }] },
          highlights: [{ text: "A shared line", ch: 0, chTitle: "Chapter 1", start: 0, end: 13, color: "green" }], questions: ["What did you think?"], by: "Harness" });
        return C.addPacket(L.parseClubPacket(JSON.stringify(p)));
      })()`);
      await evaluate(`location.hash = "#/club?id=" + encodeURIComponent(${JSON.stringify(id)}); true`);
      const r = await waitFor(`document.querySelector(".club-packets .pk-card") && /What did you think/.test(document.querySelector(".club-packets").textContent) ? "packet shown" : null`, "club packet section");
      await evaluate(`document.querySelector(".club-packets").scrollIntoView(); true`); await shot("club-packet");
      return r;
    });
    // A tiny PDF: the page viewer opens and the colour modes apply to the PDF frame.
    await step(size, "PDF viewer: colour modes (sepia -> dimmed)", async () => {
      const pdfId = await evaluate(`(async () => {
        const body = ["%PDF-1.4", "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj", "2 0 obj<</Type/Pages/Kids[3 0 R 4 0 R]/Count 2>>endobj", "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj",
          "4 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj", "5 0 obj<</Title(Harness PDF)>>endobj", "trailer<</Root 1 0 R/Info 5 0 R>>", "%%EOF"].join(String.fromCharCode(10));
        const b = await import(${M("books.js")});
        const [r] = await b.importFiles([new File([body], "harness.pdf", { type: "application/pdf" })]);
        return r && r.id;
      })()`);
      if (!pdfId) return { ok: false, detail: "PDF import failed" };
      await evaluate(`location.hash = "#/read/" + encodeURIComponent(${JSON.stringify(pdfId)}); true`);
      await waitFor(`(async () => (await import(${M("pages.js")})).pagesOpen() && document.querySelector(".pv-pdf") && !document.querySelector(".pv .rd-loading"))()`, "PDF viewer");
      await evaluate(`(async () => { const s = await import(${M("store.js")}); s.store.set("pdfMode:" + ${JSON.stringify(pdfId)}, "sepia"); (await import(${M("pages.js")})).pagesAction("colors"); return true; })()`);
      const r = await waitFor(`(() => { const b = document.querySelector(".pv-pdf"); return b && b.dataset.mode === "dim" ? { mode: b.dataset.mode, filter: b.style.filter, info: document.querySelector(".pv .rd-info").textContent } : null; })()`, "PDF colour mode", 5000);
      await evaluate(`(async () => { const s = await import(${M("store.js")}); s.store.remove("pdfMode"); location.hash = "#/library"; return true; })()`);
      await waitFor(`(async () => !(await import(${M("pages.js")})).pagesOpen())()`, "PDF viewer closed").catch(() => {});
      return { ok: /brightness/.test(r.filter) && /of 2/.test(r.info), detail: JSON.stringify(r) };
    });
    // 5. Hostile books: the in-browser security checks (tests/security-browser.mjs), then a
    // malicious EPUB and HTML file opened in the real reader. Nothing may run, and the page
    // may not request anything from a host other than this dev server while reading.
    await step(size, "security-browser.mjs loads", () => waitFor(`import(${M("tests/security-browser.mjs")}).then(() => true)`, "security checks module"));
    const remote = (from) => pg.requests.slice(from).filter((r) => { try { const u = new URL(r.url); return /^(https?|wss?):$/.test(u.protocol) && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname); } catch { return false; } }).map((r) => r.url);
    let mark = pg.requests.length;
    const sec = await evaluate(`import(${M("tests/security-browser.mjs")}).then((m) => m.runSecurityChecks())`, { timeout: 60000 }).catch((e) => [{ name: "runSecurityChecks", ok: false, detail: e.message }]);
    for (const c of sec) record(size, "security: " + c.name, c.ok, c.ok ? "" : c.detail);
    record(size, "security: parsing hostile books made no remote request", remote(mark).length === 0, remote(mark).slice(0, 4).join(" "));
    const evilIds = await evaluate(`(async () => {
      window.__fbPwned = [];
      const g = await import(${M("tests/evilgen.mjs")});
      const b = await import(${M("books.js")});
      const out = await b.importFiles([new File([g.evilEpub()], "evil.epub", { type: "application/epub+zip" }), new File([g.evilHtml()], "evil.html", { type: "text/html" }), new File([g.evilFb2()], "evil.fb2", { type: "" })]);
      return out.map((r) => r.id);
    })()`).catch((e) => { record(size, "security: import hostile books", false, e.message); return []; });
    record(size, "security: import hostile books", evilIds.length === 3, evilIds.join(", "));
    mark = pg.requests.length;
    for (const [i, id] of evilIds.entries()) {
      await evaluate(`location.hash = "#/read/" + encodeURIComponent(${JSON.stringify(id)}); true`);
      await step(size, `security: hostile book ${i + 1} opens in the reader`, () => waitFor(`(async () => { const d = (await import(${M("reader.js")})).readerDebug(); return d && !d.rendering && document.querySelector(".rd-flow") && document.querySelector(".rd-flow").textContent.trim().length > 3 ? "ch " + d.ch : null; })()`, "hostile book reader"));
      if (i === 0) {
        await evaluate(`(async () => { (await import(${M("reader.js")})).readerAction("nextChapter"); return true; })()`);
        await waitFor(`(async () => { const d = (await import(${M("reader.js")})).readerDebug(); return d && d.ch === 1 && !d.rendering; })()`, "hostile chapter 2").catch(() => {});
      }
      await sleep(1200);
      await shot("hostile-" + (i + 1));
      await evaluate(`location.hash = "#/library"; true`);
      await waitFor(`(async () => !(await import(${M("reader.js")})).readerOpen())()`, "reader closed").catch(() => {});
    }
    await step(size, "security: no payload ran while reading", async () => { const p = await evaluate(`(window.__fbPwned || []).join(", ")`); return { ok: !p, detail: p }; });
    record(size, "security: zero requests to other hosts while reading", remote(mark).length === 0, remote(mark).slice(0, 4).join(" ") || `${pg.requests.length - mark} local requests`);
    const errs = pg.errors.filter((e) => !/Failed to load resource|net::ERR_|favicon|gutendex|standardebooks|archive\.org|wikipedia|wikimedia/i.test(e));
    record(size, "no uncaught page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  } finally { await pg.close(); }
}

const t0 = Date.now();
for (const size of runSizes) {
  const s = SIZES[size];
  console.log(`\n== ${size} ${s.w}x${s.h}`);
  const before = results.length;
  try { await runSize(size); } catch (e) { record(size, "harness", false, e.message); }
  for (const r of results.slice(before)) console.log(`  ${r.ok ? "ok  " : "FAIL"} ${r.name}${r.detail && (!r.ok || VERBOSE) ? "  -- " + r.detail : r.detail && r.ok && r.detail.length < 70 ? "  (" + r.detail + ")" : ""}`);
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed at ${runSizes.join(", ")} in ${Math.round((Date.now() - t0) / 1000)} s.`);
if (failed.length) for (const f of failed) console.log(`  FAIL [${f.size}] ${f.name}: ${f.detail}`);
clearTimeout(watchdog);
await shutdown(failed.length ? 1 : 0);
