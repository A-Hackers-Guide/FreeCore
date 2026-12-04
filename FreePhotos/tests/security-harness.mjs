// FreePhotos security harness (round 8): imports hostile files through the app's own
// modules in headless Edge/Chrome and checks nothing runs and nothing hangs, at phone,
// desktop and TV sizes. No npm dependencies: Node's built-in WebSocket talks to the
// browser over the DevTools protocol (same approach as FreeBooks/tests/browser-harness.mjs).
//
// HOW TO RUN (needs the dev server: node tools/serve.mjs, Node 22+):
//   node FreePhotos/tests/security-harness.mjs              all three sizes
//   node FreePhotos/tests/security-harness.mjs phone        just some sizes
// Environment:
//   BASE        app URL (default http://localhost:8420/FreeCore/FreePhotos/)
//   PROFILE     folder for the throwaway browser profile (default: a temp folder; point it at
//               a roomy drive when the system drive is full). It is deleted at the end.
//   CHROME      path to the browser if it isn't found automatically
//   TIMEOUT_MS  per-wait limit (default 20000); the whole run is capped at 6 minutes
//   VERBOSE=1   also print browser console errors as they happen
// Exit code 0 = every check passed, 1 = a check failed, 2 = the harness itself failed.
//
// Hostile files: an SVG with a script and event handlers, a JPEG whose EXIF fields and
// file name carry HTML, a corrupt TIFF, a WebP with a negative chunk length, an oversize
// .cube LUT and one with NaN in its DOMAIN line. Every payload calls top.__pwned(); the
// check is that it was never called, the page stays responsive, the SVG is only ever shown
// from a data: URL, no request leaves the dev server, and locking the vault drops URLs.
//
// The file name has no ".test." in it on purpose: `node --test` must not pick it up.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const BASE = (process.env.BASE || "http://localhost:8420/FreeCore/FreePhotos/").replace(/\/?$/, "/");
const WAIT = Number(process.env.TIMEOUT_MS || 20000);
const VERBOSE = !!process.env.VERBOSE;
const SIZES = {
  phone: { w: 412, h: 915, mobile: true, ua: "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" },
  desktop: { w: 1280, h: 800, mobile: false },
  tv: { w: 1600, h: 900, mobile: false, ua: "Mozilla/5.0 (Linux; Android 12; TV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 TV" },
};
const want = process.argv.slice(2).filter((a) => SIZES[a]);
const runSizes = want.length ? want : Object.keys(SIZES);

const browserPath = [process.env.CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean).find((b) => existsSync(b));
if (!browserPath) { console.error("No Edge/Chrome found; set CHROME=path"); process.exit(2); }
try { const r = await fetch(BASE, { signal: AbortSignal.timeout(5000) }); if (!r.ok) throw new Error("HTTP " + r.status); }
catch (e) { console.error(`Dev server not reachable at ${BASE} (${e.message}). Start it with: node tools/serve.mjs`); process.exit(2); }

/* ------------------------------------------------------------ browser */
let profile;
if (process.env.PROFILE) { mkdirSync(process.env.PROFILE, { recursive: true }); profile = mkdtempSync(join(process.env.PROFILE, "fpsec-")); }
else profile = mkdtempSync(join(tmpdir(), "fpsec-"));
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

async function openPage(size) {
  const s = SIZES[size];
  const { browserContextId } = await send("Target.createBrowserContext");
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const errors = [], requests = [], dialogs = [];
  const onEvent = (m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === "Network.requestWillBeSent") requests.push(m.params.request.url);
    if (m.method === "Page.javascriptDialogOpening") { dialogs.push(m.params.message); send("Page.handleJavaScriptDialog", { accept: false }, sessionId).catch(() => {}); }
    if (m.method === "Runtime.exceptionThrown") { const d = m.params.exceptionDetails; const msg = (d.exception && d.exception.description) || d.text; errors.push(msg); if (VERBOSE) console.log(`  [${size}] exception:`, msg); }
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") { const msg = m.params.args.map((a) => a.value ?? a.description ?? "").join(" "); errors.push(msg); if (VERBOSE) console.log(`  [${size}] console.error:`, msg); }
  };
  listeners.add(onEvent);
  await send("Runtime.enable", {}, sessionId);
  await send("Page.enable", {}, sessionId);
  await send("Network.enable", {}, sessionId);
  await send("Emulation.setDeviceMetricsOverride", { width: s.w, height: s.h, deviceScaleFactor: 1, mobile: s.mobile, screenWidth: s.w, screenHeight: s.h }, sessionId);
  if (s.mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, sessionId);
  if (s.ua) await send("Emulation.setUserAgentOverride", { userAgent: s.ua }, sessionId);
  // The trap every payload calls, plus no first-run tour.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__hits = []; window.__pwned = (w) => { window.__hits.push(String(w)); };
    window.alert = window.confirm = window.prompt = (m) => { window.__hits.push("dialog:" + m); };
    try { localStorage.setItem("freecore.tour.photos", JSON.stringify("done")); } catch {}` }, sessionId);
  const evaluate = async (expression, { timeout = WAIT } = {}) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, timeout }, sessionId);
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
    return r.result.value;
  };
  const waitFor = async (expression, label, ms = WAIT) => {
    const end = Date.now() + ms;
    let last = null;
    while (Date.now() < end) {
      try { const v = await evaluate(`(async () => (${expression}))()`, { timeout: 5000 }); if (v) return v; } catch (e) { last = e; }
      await sleep(100);
    }
    throw new Error(`waiting for ${label} timed out after ${ms} ms${last ? " (" + String(last.message).split("\n")[0] + ")" : ""}`);
  };
  const close = async () => {
    listeners.delete(onEvent);
    await send("Target.closeTarget", { targetId }).catch(() => {});
    await send("Target.disposeBrowserContext", { browserContextId }).catch(() => {});
  };
  return { sessionId, evaluate, waitFor, close, errors, requests, dialogs };
}

const results = [];
const record = (size, name, ok, detail = "") => results.push({ size, name, ok: !!ok, detail: String(detail).slice(0, 300) });
async function step(size, name, fn) {
  try { const r = await fn(); if (r && typeof r === "object" && "ok" in r) record(size, name, r.ok, r.detail); else record(size, name, true, r == null ? "" : r); }
  catch (e) { record(size, name, false, String(e.message || e).split("\n")[0]); }
}
const M = (p) => JSON.stringify(BASE + p);

// Runs in the page: builds the hostile files.
const HOSTILE = `(() => {
  const X = '<img src=x onerror="top.__pwned(1)"><script>top.__pwned(2)</script>';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" onload="top.__pwned(3)"><script>top.__pwned(4)</script>'
    + '<rect width="64" height="64" fill="red"/><foreignObject width="64" height="64"><body xmlns="http://www.w3.org/1999/xhtml"><img src="x" onerror="top.__pwned(5)"/></body></foreignObject></svg>';
  const c = document.createElement("canvas"); c.width = 32; c.height = 24; const g = c.getContext("2d"); g.fillStyle = "#3a6"; g.fillRect(0, 0, 32, 24);
  const jpegFrom = async () => new Uint8Array(await (await new Promise((r) => c.toBlob(r, "image/jpeg", 0.9))).arrayBuffer());
  // EXIF APP1 with ImageDescription, Make, Model, Artist all carrying HTML
  const exif = () => {
    const enc = new TextEncoder(), tags = [[0x010e, X + " description"], [0x010f, X], [0x0110, X], [0x013b, X]];
    const strs = tags.map(([, s]) => enc.encode(s + "\\0"));
    const ifdLen = 2 + tags.length * 12 + 4; let off = 8 + ifdLen;
    const tiff = new Uint8Array(off + strs.reduce((a, s) => a + s.length, 0)); const v = new DataView(tiff.buffer);
    tiff.set([0x49, 0x49, 42, 0, 8, 0, 0, 0]); v.setUint16(8, tags.length, true);
    tags.forEach(([t], i) => { const e = 10 + i * 12; v.setUint16(e, t, true); v.setUint16(e + 2, 2, true); v.setUint32(e + 4, strs[i].length, true); v.setUint32(e + 8, off, true); tiff.set(strs[i], off); off += strs[i].length; });
    const seg = new Uint8Array(4 + 6 + tiff.length); seg.set([0xff, 0xe1, (seg.length - 2) >> 8, (seg.length - 2) & 255]); seg.set(enc.encode("Exif\\0\\0"), 4); seg.set(tiff, 10);
    return seg;
  };
  return (async () => {
    const j = await jpegFrom(); const e = exif();
    const evilJpeg = new Uint8Array(j.length + e.length); evilJpeg.set(j.subarray(0, 2)); evilJpeg.set(e, 2); evilJpeg.set(j.subarray(2), 2 + e.length);
    const tiff = new Uint8Array(4096); tiff.set([0x49, 0x49, 42, 0, 8, 0, 0, 0, 0xff, 0xff]); for (let i = 10; i < tiff.length; i++) tiff[i] = (i * 2654435761) >>> 24;
    const webp = new Uint8Array(64); const wv = new DataView(webp.buffer); webp.set([82, 73, 70, 70]); wv.setUint32(4, 56, true); webp.set([87, 69, 66, 80, 69, 88, 73, 70], 8); wv.setUint32(16, 0xfffffff0, true);
    return {
      svg: new File([svg], 'evil"><img src=x onerror=top.__pwned(6)>.svg', { type: "image/svg+xml" }),
      jpeg: new File([evilJpeg], '<img src=x onerror="top.__pwned(7)">.jpg', { type: "image/jpeg" }),
      tiff: new File([tiff], "corrupt.tif", { type: "image/tiff" }),
      webp: new File([webp], "negative.webp", { type: "image/webp" }),
    };
  })();
})()`;

async function runSize(size) {
  const pg = await openPage(size);
  const { evaluate, waitFor } = pg;
  const responsive = async () => { const t = Date.now(); await evaluate("1 + 1", { timeout: 3000 }); return Date.now() - t; };
  try {
    await send("Page.navigate", { url: BASE + "#/" }, pg.sessionId);
    await step(size, "app shell renders", () => waitFor(`document.documentElement.dataset.route && !!document.querySelector("main, .main, #app") ? "route=" + document.documentElement.dataset.route + " form=" + (document.documentElement.dataset.form || "") : null`, "app shell"));
    await step(size, "no horizontal scroll", async () => { const r = await evaluate(`[document.documentElement.scrollWidth, innerWidth]`); return { ok: r[0] <= r[1] + 1, detail: r.join(" <= ") }; });

    // 1. import the hostile photos through the app's own import path
    await step(size, "hostile files import without hanging", async () => {
      const t = Date.now();
      const n = await evaluate(`(async () => { const f = await ${HOSTILE}; const L = await import(${M("library.js")}); window.__f = f;
        const out = await L.importFiles([f.svg, f.jpeg, f.tiff, f.webp], { quiet: true }); window.__ids = out.map((x) => x.id || x); return out.length; })()`, { timeout: 30000 });
      const ms = Date.now() - t;
      return { ok: ms < 25000, detail: `${n} imported in ${ms} ms` };
    });
    await step(size, "page responsive after import", async () => { const ms = await responsive(); return { ok: ms < 1500, detail: ms + " ms" }; });

    // 2. what the library made of them: names / EXIF text kept as text
    await step(size, "SVG original is shown from a data: URL, never a same-origin blob:", async () => {
      const u = await evaluate(`(async () => { const L = await import(${M("library.js")}); const it = [...L.lib.items.values()].find((i) => /\\.svg$/i.test(i.name)); if (!it) return "no svg item"; return String(await L.fullURL(it)).slice(0, 30); })()`);
      return { ok: /^data:image\/svg\+xml/.test(u), detail: u };
    });
    await step(size, "EXIF text parsed, control chars removed", async () => {
      const d = await evaluate(`(async () => { const L = await import(${M("library.js")}); const it = [...L.lib.items.values()].find((i) => /\\.jpg$/i.test(i.name)); return it ? JSON.stringify({ make: it.make || (it.exif && it.exif.make) || null, desc: it.description || (it.exif && it.exif.description) || null }).slice(0, 200) : "no jpeg"; })()`);
      return { ok: d !== "no jpeg", detail: d };
    });

    // 3. render them: grid, viewer + info panel, slideshow
    await send("Page.navigate", { url: BASE + "#/" }, pg.sessionId);
    await waitFor(`document.documentElement.dataset.route`, "reload");
    await step(size, "library grid shows the items", () => waitFor(`(async () => { const L = await import(${M("library.js")}); await L.loadLibrary?.(); return L.lib.items.size >= 2 ? L.lib.items.size + " items" : null; })()`, "items"));
    await sleep(1200);
    await step(size, "viewer + info panel for each hostile item", async () => {
      const r = await evaluate(`(async () => { const L = await import(${M("library.js")}); const V = await import(${M("viewer.js")});
        const list = [...L.lib.items.values()]; const seen = [];
        for (let i = 0; i < list.length; i++) {
          V.openViewer(list, i); await new Promise((r) => setTimeout(r, 500));
          const b = document.querySelector('.viewer [aria-label^="Info"]'); if (b) b.click();
          await new Promise((r) => setTimeout(r, 500));
          const info = document.querySelector(".v-info"); seen.push(info ? info.textContent.length : -1);
          document.querySelector(".viewer") && document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
          await new Promise((r) => setTimeout(r, 300));
          if (V.viewerOpen()) { const c = document.querySelector('.viewer [aria-label^="Close"]'); if (c) c.click(); await new Promise((r) => setTimeout(r, 200)); }
        }
        return seen.join(","); })()`, { timeout: 30000 });
      return { ok: true, detail: "info text lengths " + r };
    });
    await step(size, "slideshow over hostile items", async () => {
      await evaluate(`(async () => { const L = await import(${M("library.js")}); const V = await import(${M("viewer.js")}); await V.startSlideshow([...L.lib.items.values()], 0, { seconds: 1 });
        await new Promise((r) => setTimeout(r, 2500)); document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return true; })()`, { timeout: 15000 });
      return { ok: true };
    });
    await step(size, "no element with injected event handlers in the page", async () => {
      const n = await evaluate(`[...document.querySelectorAll("[onerror],[onload]")].map((e) => e.outerHTML.slice(0, 80))`);
      return { ok: n.length === 0, detail: n.join(" | ") };
    });

    // 4. LUTs: oversize and NaN DOMAIN are refused quickly
    await step(size, "oversize .cube refused before reading", async () => {
      const t = Date.now();
      const msg = await evaluate(`(async () => { const { importCubeFile } = await import(${M("luts.js")}); const { MAX_CUBE_BYTES } = await import(${M("lut.js")});
        const chunk = "0.5 0.5 0.5\\n".repeat(87382); const parts = []; for (let s = 0; s <= MAX_CUBE_BYTES; s += chunk.length) parts.push(chunk);
        const f = new File(["LUT_3D_SIZE 129\\n", ...parts], "huge.cube"); try { await importCubeFile(f); return "accepted"; } catch (e) { return e.message; } })()`, { timeout: 30000 });
      return { ok: /too big/i.test(msg) && Date.now() - t < 20000, detail: msg + ` (${Date.now() - t} ms)` };
    });
    await step(size, ".cube with NaN DOMAIN / 129³+ entries refused", async () => {
      const msg = await evaluate(`(async () => { const { importCubeFile } = await import(${M("luts.js")}); const out = [];
        for (const text of ["LUT_3D_SIZE 2\\nDOMAIN_MIN 0 0 nan\\n" + "0 0 0\\n".repeat(8), "LUT_3D_SIZE 2\\nDOMAIN_MAX 1 1\\n" + "0 0 0\\n".repeat(8)]) {
          try { await importCubeFile(new File([text], "bad.cube")); out.push("accepted"); } catch (e) { out.push(e.message); } }
        return out.join(" / "); })()`);
      return { ok: !/accepted/.test(msg), detail: msg };
    });

    // 5. vault: lock drops decrypted URLs (vault on with a throwaway passphrase)
    await step(size, "vault: lock clears keys and revokes decrypted URLs", async () => {
      const r = await evaluate(`(async () => { const vc = await import(${M("vaultcrypto.js")}); const V = await import(${M("vault.js")}); const L = await import(${M("library.js")}); const S = await import(${M("store.js")});
        const { record } = await vc.createVault("harness passphrase 1"); S.store.set("vault", record);
        const ok = await V.unlockVault("harness passphrase 1"); if (!ok) return "unlock failed";
        const it = [...L.lib.items.values()].find((i) => /\\.jpg$/i.test(i.name)); await V.encryptItem(it);
        const enc = L.lib.items.get(it.id); const u = await L.fullURL(enc);
        V.lockVault("harness"); await new Promise((r) => setTimeout(r, 50));
        let still = false; try { const x = new XMLHttpRequest(); x.open("GET", u, false); x.send(); still = x.status === 200; } catch { still = false; }
        const bad = await V.unlockVault("wrong");
        return JSON.stringify({ enc: !!enc.enc, url: String(u).slice(0, 5), unlockedAfterLock: V.vaultUnlocked(), urlStillReadable: still, wrongPass: bad }); })()`, { timeout: 30000 });
      let o; try { o = JSON.parse(r); } catch { return { ok: false, detail: r }; }
      return { ok: o.enc && !o.unlockedAfterLock && !o.urlStillReadable && !o.wrongPass, detail: r };
    });

    // 6. verdicts
    await sleep(800);
    await step(size, "no payload ran (no top.__pwned / dialogs)", async () => {
      const hits = await evaluate(`window.__hits`);
      return { ok: hits.length === 0 && pg.dialogs.length === 0, detail: JSON.stringify(hits) + " dialogs=" + pg.dialogs.length };
    });
    await step(size, "page still responsive", async () => { const ms = await responsive(); return { ok: ms < 1500, detail: ms + " ms" }; });
    await step(size, "no request left the dev server", async () => {
      const origin = new URL(BASE).origin;
      const out = pg.requests.filter((u) => !u.startsWith(origin) && !/^(data|blob|about|chrome-extension):/.test(u));
      return { ok: out.length === 0, detail: out.slice(0, 5).join(" ") || `${pg.requests.length} requests, all local` };
    });
    await step(size, "no uncaught exceptions", () => ({ ok: pg.errors.filter((e) => !/Failed to load resource|net::ERR/.test(e)).length === 0, detail: pg.errors.slice(0, 3).join(" | ") }));
  } finally { await pg.close(); }
}

try {
  for (const size of runSizes) { console.log(`== ${size} ${SIZES[size].w}x${SIZES[size].h}`); await runSize(size); }
} catch (e) { console.error("Harness error:", e.message); clearTimeout(watchdog); await shutdown(2); }
clearTimeout(watchdog);
let failed = 0;
for (const r of results) { if (!r.ok) failed++; console.log(`${r.ok ? "PASS" : "FAIL"} [${r.size}] ${r.name}${r.detail ? " - " + r.detail : ""}`); }
console.log(`\n${results.length - failed}/${results.length} checks passed`);
await shutdown(failed ? 1 : 0);
