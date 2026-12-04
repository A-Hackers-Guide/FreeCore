// Captures store-style screenshots of each app (wide desktop + narrow phone)
// with headless Edge/Chrome, for the manifest's "screenshots" (Android and
// desktop browsers show them in a richer install dialog).
// Needs the dev server: node tools/serve.mjs   then: node tools/make-screenshots.mjs [folders...]
//
// Drives the browser over the DevTools protocol (Node's built-in WebSocket, no
// npm deps) so the phone shot gets a real 412px mobile viewport and each page
// gets time to load its content. (`--screenshot` can't go below Edge's minimum
// window width and fires before async content renders.)
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const base = process.env.BASE || "http://localhost:8420/FreeCore/";
const browser = [process.env.CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean).find((b) => existsSync(b));
if (!browser) { console.error("No Edge/Chrome found; set CHROME=path"); process.exit(1); }

// [folder, route, label]
const shots = [
  [".", "", "Every Free app in one place"],
  ["FreeMusic", "#/", "Radio, free music and your library"],
  ["FreeMaps", "#/", "Maps, search and turn-by-turn GPS"],
  ["FreeVideo", "#/", "Free films, NASA and your own videos"],
  ["FreeWeather", "#/", "Forecasts, rain radar and air quality"],
  ["FreeBooks", "#/", "Free classic ebooks and a great reader"],
  ["FreeNotes", "#/", "Notes, tasks and calendar, on your device"],
  ["FreePhotos", "#/", "Your photos and a full editor"],
  ["FreeGames", "#/", "Original games for everyone"],
  ["FreeTools", "#/", "Dozens of everyday tools"],
  ["FreeArithmetic", "#/", "Every maths topic, every grade"],
];
// [form, width, height, mobile]
const sizes = [["wide", 1280, 800, false], ["narrow", 412, 915, true]];
const settle = Number(process.env.SETTLE_MS || 5000);
const only = process.argv.slice(2); // optional folder filter; "." = hub

// --- launch one headless browser with a throwaway profile
const profile = mkdtempSync(join(tmpdir(), "fcshots-"));
const proc = spawn(browser, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--disable-extensions",
  "--mute-audio", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank"], { stdio: "ignore" });
const portFile = join(profile, "DevToolsActivePort");
for (let i = 0; i < 120 && !existsSync(portFile); i++) await sleep(250);
if (!existsSync(portFile)) { console.error("Browser didn't start"); process.exit(1); }
const [port, path] = readFileSync(portFile, "utf8").trim().split("\n");
const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let nextId = 1;
const pending = new Map(), listeners = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
  else if (m.method) for (const l of listeners) l(m);
};
const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
  const id = nextId++; pending.set(id, { res, rej });
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
});
const waitEvent = (name, sessionId, ms) => new Promise((res) => {
  const t = setTimeout(() => { off(); res(false); }, ms);
  const l = (m) => { if (m.method === name && m.sessionId === sessionId) { clearTimeout(t); off(); res(true); } };
  const off = () => listeners.splice(listeners.indexOf(l), 1);
  listeners.push(l);
});

async function capture(url, w, hgt, mobile, out) {
  // A fresh browser context per shot = clean storage, like a first visit.
  const { browserContextId } = await send("Target.createBrowserContext");
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  try {
    await send("Page.enable", {}, sessionId);
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: hgt, deviceScaleFactor: 1, mobile, screenWidth: w, screenHeight: hgt }, sessionId);
    if (mobile) {
      await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, sessionId);
      await send("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" }, sessionId);
    }
    const loaded = waitEvent("Page.loadEventFired", sessionId, 30000);
    await send("Page.navigate", { url }, sessionId);
    await loaded;
    await sleep(settle);
    // Hide install banners/toasts so the shot shows the app itself.
    await send("Runtime.evaluate", { expression: `document.querySelectorAll('.install-banner,.toast,.toasts').forEach(e=>e.remove())` }, sessionId).catch(() => {});
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sessionId);
    writeFileSync(out, Buffer.from(data, "base64"));
    return true;
  } catch (e) { console.log("  error:", e.message); return false; }
  finally {
    await send("Target.closeTarget", { targetId }).catch(() => {});
    await send("Target.disposeBrowserContext", { browserContextId }).catch(() => {});
  }
}

for (const [dir, route, label] of shots.filter(([d]) => existsSync(join(root, d, "manifest.webmanifest")) && (!only.length || only.includes(d)))) {
  const outDir = join(root, dir, "screenshots");
  mkdirSync(outDir, { recursive: true });
  const url = base + (dir === "." ? "" : dir + "/") + route;
  const list = [];
  for (const [form, w, hgt, mobile] of sizes) {
    const out = join(outDir, `${form}.png`);
    const ok = await capture(url, w, hgt, mobile, out);
    console.log(ok ? "wrote" : "FAILED", out);
    if (ok) list.push({ src: `screenshots/${form}.png`, sizes: `${w}x${hgt}`, type: "image/png", form_factor: form, label });
  }
  if (!list.length) continue; // never point the manifest at missing files
  const mf = join(root, dir, "manifest.webmanifest");
  const m = JSON.parse(readFileSync(mf, "utf8"));
  m.screenshots = list;
  writeFileSync(mf, JSON.stringify(m, null, 2) + "\n");
}

try { await send("Browser.close"); } catch {}
ws.close();
await sleep(1000);
try { proc.kill(); } catch {}
try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }); } catch {}
