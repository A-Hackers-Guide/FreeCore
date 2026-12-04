// FreeWeather headless browser harness: opens every screen at phone, desktop
// and TV sizes over the DevTools protocol, counts the requests each screen
// sends to outside services, checks for console errors and sideways scroll,
// then repeats key screens offline and for awkward places (a very long name,
// the ±180° line, the high Arctic). No npm dependencies: Node's built-in
// WebSocket talks to headless Edge/Chrome.
//
// HOW TO RUN (needs the dev server: node tools/serve.mjs, Node 22+):
//   node FreeWeather/tests/browser-harness.mjs                 all three sizes
//   node FreeWeather/tests/browser-harness.mjs desktop         one size
//   SCREENS=home,radar node FreeWeather/tests/browser-harness.mjs desktop
// Environment:
//   BASE      app URL (default http://localhost:8420/FreeCore/FreeWeather/)
//   PROFILE   folder for the throwaway browser profile (default: OS temp; use a
//             roomy drive when the system drive is full). Deleted at the end.
//   CHROME    browser path if not found automatically
//   SHOTS=dir save a screenshot per screen
//   EXTRA=0   skip the offline / awkward-place passes
//   MOCK_ARCHIVE=1  answer archive-api.open-meteo.com requests with synthetic
//             data inside the browser (no request leaves the machine); use it
//             when that service is rate-limiting this network
//   SHARED=0  a clean browser context per size (default: one shared context,
//             so only the first size measures cold requests)
// Exit code 0 = all checks passed, 1 = a check failed, 2 = harness failure.
// The file name has no ".test." in it on purpose: `node --test` skips it.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const BASE = (process.env.BASE || "http://localhost:8420/FreeCore/FreeWeather/").replace(/\/?$/, "/");
const ORIGIN = new URL(BASE).origin;
const SIZES = {
  phone: { w: 412, h: 915, mobile: true, ua: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" },
  desktop: { w: 1280, h: 800, mobile: false },
  tv: { w: 1600, h: 900, mobile: false, ua: "Mozilla/5.0 (Linux; Android 12; BRAVIA 4K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 SmartTV" },
};
const ALL_SCREENS = ["home", "day/1", "radar", "charts", "air", "places", "models", "climate", "records", "verify", "nowcast", "outlook", "explain", "print", "mini", "plants", "pollen", "windows", "light", "tv"];
const SCREENS = (process.env.SCREENS || ALL_SCREENS.join(",")).split(",").filter(Boolean);
const want = process.argv.slice(2).filter((a) => SIZES[a]);
const runSizes = want.length ? want : Object.keys(SIZES);
const HOME = { id: "p1", name: "London", admin: "England", country: "United Kingdom", cc: "GB", lat: 51.5085, lon: -0.1257, tz: "Europe/London" };
const AWKWARD = [
  { id: "p2", name: "Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch Village Community Weather Station", admin: "Wales", country: "United Kingdom", cc: "GB", lat: 53.2219, lon: -4.2058 },
  { id: "p3", name: "Taveuni (date line)", admin: "Northern", country: "Fiji", cc: "FJ", lat: -16.85, lon: 179.98 },
  { id: "p4", name: "Longyearbyen", admin: "Svalbard", country: "Norway", cc: "NO", lat: 78.2232, lon: 15.6267 },
];

const browserPath = [process.env.CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean).find((b) => existsSync(b));
if (!browserPath) { console.error("No Edge/Chrome found; set CHROME=path"); process.exit(2); }
try { const r = await fetch(BASE, { signal: AbortSignal.timeout(5000) }); if (!r.ok) throw new Error("HTTP " + r.status); }
catch (e) { console.error(`Dev server not reachable at ${BASE} (${e.message}).`); process.exit(2); }

let profile;
if (process.env.PROFILE) { mkdirSync(process.env.PROFILE, { recursive: true }); profile = mkdtempSync(join(process.env.PROFILE, "fwharness-")); }
else profile = mkdtempSync(join(tmpdir(), "fwharness-"));
const proc = spawn(browserPath, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
  "--disable-sync", "--mute-audio", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
  `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank"], { stdio: "ignore" });
let ws = null, finished = false;
async function shutdown(code) {
  if (finished) return; finished = true;
  try { if (ws && ws.readyState === 1) { ws.send(JSON.stringify({ id: 999999, method: "Browser.close" })); await sleep(800); ws.close(); } } catch {}
  // Only ever stop the browser this script started (its own pid and children).
  if (proc.exitCode == null) {
    try { proc.kill(); } catch {}
    await sleep(500);
    if (proc.exitCode == null && process.platform === "win32") spawnSync("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { stdio: "ignore" });
  }
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 400 }); } catch {}
  process.exit(code);
}
const watchdog = setTimeout(() => { console.error("Harness timed out (25 minutes)."); shutdown(2); }, 25 * 60 * 1000);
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

// Synthetic archive answer: daily highs/lows/rain for the requested dates
// (a smooth seasonal curve), so the history screens can be checked offline.
function mockArchive(params, sessionId) {
  const u = new URL(params.request.url), q = u.searchParams;
  const start = Date.parse(q.get("start_date") + "T00:00:00Z"), end = Date.parse(q.get("end_date") + "T00:00:00Z");
  const unix = q.get("timeformat") === "unixtime", daily = { time: [], temperature_2m_max: [], temperature_2m_min: [], precipitation_sum: [], weather_code: [] };
  for (let t = start; t <= end; t += 86400e3) {
    const doy = (t / 86400e3) % 365.25, season = Math.cos(((doy - 200) / 365.25) * 2 * Math.PI);
    daily.time.push(unix ? t / 1000 : new Date(t).toISOString().slice(0, 10));
    daily.temperature_2m_max.push(Math.round((14 + 8 * season + ((t / 86400e3) % 7) - 3) * 10) / 10);
    daily.temperature_2m_min.push(Math.round((6 + 6 * season + ((t / 86400e3) % 5) - 2) * 10) / 10);
    daily.precipitation_sum.push(((t / 86400e3) % 3) < 1 ? 4.2 : 0);
    daily.weather_code.push(((t / 86400e3) % 3) < 1 ? 61 : 3);
  }
  const body = JSON.stringify({ latitude: +q.get("latitude"), longitude: +q.get("longitude"), timezone: "GMT", utc_offset_seconds: 0, elevation: 10, daily });
  send("Fetch.fulfillRequest", { requestId: params.requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "application/json" }, { name: "Access-Control-Allow-Origin", value: "*" }],
    body: Buffer.from(body).toString("base64") }, sessionId).catch(() => {});
}
const swNoise = (msg) => /service ?worker|sw\.js|ServiceWorker/i.test(msg);
// One browser context for all sizes by default (SHARED=0 for a clean one each):
// later sizes then read the saved forecasts instead of asking the free
// services again (the 30-year history is a heavy request on a shared quota).
let sharedCtx = null;
async function openPage(size, seed) {
  const s = SIZES[size];
  const shared = process.env.SHARED !== "0";
  const { browserContextId } = shared && sharedCtx ? sharedCtx : await send("Target.createBrowserContext");
  if (shared) sharedCtx = { browserContextId };
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const errors = [], reqs = [];
  const onEvent = (m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === "Runtime.exceptionThrown") { const d = m.params.exceptionDetails; errors.push((d.exception && d.exception.description) || d.text); }
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error") errors.push("log: " + m.params.entry.text + " " + (m.params.entry.url || ""));
    if (m.method === "Fetch.requestPaused") { mockArchive(m.params, sessionId); return; }
    if (m.method === "Network.requestWillBeSent") { const u = m.params.request.url; if (/^https?:/.test(u) && !u.startsWith(ORIGIN)) reqs.push(u); }
  };
  listeners.add(onEvent);
  await send("Runtime.enable", {}, sessionId);
  await send("Log.enable", {}, sessionId);
  await send("Network.enable", {}, sessionId);
  await send("Page.enable", {}, sessionId);
  if (process.env.MOCK_ARCHIVE === "1") await send("Fetch.enable", { patterns: [{ urlPattern: "https://archive-api.open-meteo.com/*" }] }, sessionId);
  await send("Emulation.setDeviceMetricsOverride", { width: s.w, height: s.h, deviceScaleFactor: 1, mobile: s.mobile, screenWidth: s.w, screenHeight: s.h }, sessionId);
  if (s.mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, sessionId);
  if (s.ua) await send("Emulation.setUserAgentOverride", { userAgent: s.ua }, sessionId);
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `try { if (!localStorage.getItem("freeweather.places")) {
    localStorage.setItem("freeweather.places", ${JSON.stringify(JSON.stringify(seed))}); }
    if (!sessionStorage.getItem("fwh")) { sessionStorage.setItem("fwh", "1"); localStorage.setItem("freeweather.current", ${JSON.stringify(JSON.stringify(seed[0].id))}); }
    localStorage.setItem("freecore.tour.weather", JSON.stringify("done")); localStorage.setItem("freecore.installSeen", "9"); } catch {}` }, sessionId);
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, timeout: 15000 }, sessionId);
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
    return r.result.value;
  };
  const waitFor = async (expression, ms = 15000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { try { const v = await evaluate(`(async () => (${expression}))()`); if (v) return v; } catch {} await sleep(120); }
    return null;
  };
  const shot = async (name) => {
    if (!process.env.SHOTS) return;
    try { mkdirSync(process.env.SHOTS, { recursive: true }); const { data } = await send("Page.captureScreenshot", { format: "png" }, sessionId); writeFileSync(join(process.env.SHOTS, `${size}-${name.replace(/\W+/g, "_")}.png`), Buffer.from(data, "base64")); } catch {}
  };
  const offline = (on) => send("Network.emulateNetworkConditions", { offline: on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, sessionId);
  const close = async () => { listeners.delete(onEvent); await send("Target.closeTarget", { targetId }).catch(() => {}); if (!shared) await send("Target.disposeBrowserContext", { browserContextId }).catch(() => {}); };
  return { sessionId, evaluate, waitFor, shot, offline, close, errors, reqs };
}

const results = [];
const record = (size, name, ok, detail = "") => results.push({ size, name, ok: !!ok, detail: String(detail).slice(0, 240) });
const counts = {}; // screen → size → requests

// Settled = route set, no spinner/skeleton, and the page has a heading or content.
const SETTLED = `(() => { const m = document.querySelector("main") || document.body; if (!m) return false;
  if (m.querySelector(".loading, .skeleton, .spinner")) return false;
  return (m.innerText || "").trim().length > 20; })()`;
async function visit(pg, size, screen, label = screen) {
  const e0 = pg.errors.length, r0 = pg.reqs.length;
  // Leave the screen first when it's already showing, so the router redraws.
  const want = screen.split(/[/?]/)[0] || "home";
  if (await pg.evaluate(`document.documentElement.dataset.route`).catch(() => "") === want) {
    await pg.evaluate(`location.hash = "#/${want === "places" ? "explain" : "places"}"; true`);
    await pg.waitFor(`document.documentElement.dataset.route !== ${JSON.stringify(want)}`, 8000);
  }
  await pg.evaluate(`location.hash = "#/${screen === "home" ? "" : screen}"; true`);
  // Wait for the router to switch (the old page is "settled" too), then for content.
  await pg.waitFor(`document.documentElement.dataset.route === ${JSON.stringify(want)}`, 8000);
  await sleep(200);
  const settled = await pg.waitFor(SETTLED, 20000);
  await sleep(2500); // late requests (idle fetches, tiles)
  const r = await pg.evaluate(`({ sw: document.documentElement.scrollWidth, iw: innerWidth, route: document.documentElement.dataset.route, txt: (document.querySelector("main") || document.body).innerText.slice(0, 600) })`).catch((e) => ({ err: e.message }));
  const newErr = pg.errors.slice(e0).filter((m) => !swNoise(m));
  const reqs = pg.reqs.slice(r0);
  record(size, `${label}: renders`, !!settled && !r.err, settled ? "" : "never settled: " + (r.txt || r.err || ""));
  record(size, `${label}: no console errors`, newErr.length === 0, newErr.join(" | "));
  record(size, `${label}: no sideways scroll`, r.sw <= r.iw + 1, `${r.sw} <= ${r.iw}`);
  await pg.shot(label);
  return { reqs, txt: r.txt || "" };
}

async function runSize(size) {
  const pg = await openPage(size, [HOME, ...AWKWARD]);
  try {
    await send("Page.navigate", { url: BASE + "#/" }, pg.sessionId);
    record(size, "app boots", await pg.waitFor(`document.documentElement.dataset.route === "home" && ${SETTLED}`, 25000), "");
    await sleep(3000);
    record(size, "first load (home) requests", true, pg.reqs.length + " requests: " + [...new Set(pg.reqs.map((u) => new URL(u).hostname))].join(", "));
    (counts["home (cold)"] ||= {})[size] = pg.reqs.length;
    for (const sc of SCREENS) {
      const v = await visit(pg, size, sc);
      (counts[sc] ||= {})[size] = v.reqs.length;
      if (process.env.VERBOSE) console.log(size, sc, v.reqs.map((u) => u.slice(0, 110)));
    }
    // The 16-day list with its "how sure?" dots (filled once the ensemble is in).
    await visit(pg, size, "home", "home (days)");
    const dots = await pg.waitFor(`document.querySelectorAll(".daily .sure").length`, 15000);
    // The TV home is the ten-foot dashboard (7-day strip, no dots by design).
    if (size !== "tv") record(size, "home: confidence dots on the day list", (dots || 0) >= 10, (dots || 0) + " dots");
    await pg.evaluate(`(document.querySelector(".daily") || document.body).scrollIntoView(); true`).catch(() => {});
    await sleep(300); await pg.shot("home-days");
    // Second visit to a screen should come from the cache (0–1 requests).
    const again = await visit(pg, size, "home", "home (again)");
    (counts["home (again)"] ||= {})[size] = again.reqs.length;
    if (process.env.EXTRA !== "0") {
      // Offline: every screen shows saved data or a clear message, no errors.
      await pg.offline(true);
      // Round 6 and round 7 screens offline.
      for (const sc of ["home", "verify", "nowcast", "outlook", "climate", "models", "light", "plants", "pollen", "windows", "print", "mini", "explain", "tv"].filter((x) => SCREENS.includes(x) || x === "home")) {
        const v = await visit(pg, size, sc, "offline " + sc);
        // Saved data (no note needed while it's fresh) or an offline message; never "the service didn't answer".
        record(size, `offline ${sc}: saved data or an offline message`, !/didn.t answer|isn.t available(?![\s\S]*(offline|connection))/i.test(v.txt), v.txt.slice(0, 80));
      }
      await pg.offline(false);
      // Awkward places: long name, the date line, the high Arctic.
      for (const p of AWKWARD) {
        await pg.evaluate(`localStorage.setItem("freeweather.current", ${JSON.stringify(JSON.stringify(p.id))}); location.hash = "#/places"; true`);
        await sleep(300);
        for (const sc of ["home", "day/1", "verify", "nowcast", "outlook", "climate", "light", "plants", "pollen", "windows", "print", "mini", "tv"].filter((x) => SCREENS.includes(x) || x === "home")) await visit(pg, size, sc, `${p.name.slice(0, 18)} ${sc}`);
      }
    }
  } catch (e) { record(size, "harness step", false, e.message); }
  finally { await pg.close(); }
}

for (const size of runSizes) await runSize(size);
clearTimeout(watchdog);
const bad = results.filter((r) => !r.ok);
for (const r of results) if (!r.ok || process.env.VERBOSE) console.log(`${r.ok ? "ok  " : "FAIL"} [${r.size}] ${r.name}${r.detail ? " :: " + r.detail : ""}`);
console.log("\nRequests to outside services per screen (" + runSizes.join(" / ") + "):");
for (const [sc, v] of Object.entries(counts)) console.log(`  ${sc.padEnd(16)} ${runSizes.map((s) => String(v[s] ?? "-").padStart(4)).join(" ")}`);
console.log(`\n${results.length - bad.length}/${results.length} checks passed`);
await shutdown(bad.length ? 1 : 0);
