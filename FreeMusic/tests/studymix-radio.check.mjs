// Headless-browser check for Study Mix's network backgrounds: "Lofi & ambient radio" and "Calm tracks from Audius".
// Needs the dev server (node tools/serve.mjs, default http://localhost:8420/FreeCore/) and Edge or Chrome.
//   FC_SCRATCH=E:/fc-scratch/smradio node FreeMusic/tests/studymix-radio.check.mjs
// No real network: Radio Browser, Audius and the audio streams are answered through the DevTools Fetch domain with
// fixtures (a tone as WAV). One station has CORS headers, one has none (-> played "direct"), the best voted one is dead
// (-> fallback to the next). The speech engine is a fake (a short tone per sentence, an audio node so ducking is real).
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = process.env.BASE_ROOT || "http://localhost:8420/FreeCore/";
const BASE = ROOT + "FreeMusic/", FB = ROOT + "FreeBooks/";
const browser = [process.env.CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean).find((b) => existsSync(b));
if (!browser) { console.error("No Edge/Chrome found; set CHROME=path"); process.exit(2); }
const scratch = (process.env.FC_SCRATCH || join(tmpdir(), "fc-smradio")).replace(/\\/g, "/");
const profile = scratch + "/profile";
rmSync(profile, { recursive: true, force: true }); // always a fresh profile: no stored positions or settings
mkdirSync(profile, { recursive: true });
const port = 20000 + Math.floor(Math.random() * 20000);
const proc = spawn(browser, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
  "--disable-extensions", "--autoplay-policy=no-user-gesture-required", "--window-size=1280,900", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 8000, step = 100) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return false; await sleep(step); } };
function cleanup() {
  try { proc.kill(); } catch {}
  // Only browser processes started with this scratch profile (their command line names the folder).
  try { execFileSync("powershell", ["-NoProfile", "-Command", `Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'msedge.exe' -or $_.Name -eq 'chrome.exe') -and $_.CommandLine -like '*--user-data-dir=${profile.replace(/\//g, "*")}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`], { stdio: "ignore" }); } catch {}
}
let ver;
for (let i = 0; i < 200 && !ver; i++) { try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(250); } }
if (!ver) { console.error("Browser didn't start"); cleanup(); process.exit(2); }
const ws = new WebSocket(ver.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let id = 0; const pend = new Map(); const errors = [];
ws.addEventListener("message", (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pend.has(d.id)) { const { res, rej } = pend.get(d.id); pend.delete(d.id); d.error ? rej(new Error(d.error.message)) : res(d.result); }
  else if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  else if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push(d.params.args.map((a) => a.value ?? a.description).join(" "));
});
const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
const { targetId } = await send("Target.createTarget", { url: "about:blank" });
const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
const S = (m, p) => send(m, p, sessionId);
const ev = async (expr) => { const r = await S("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
await S("Runtime.enable"); await S("Page.enable");
await S("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
// Recorded audio buffers + a fake speechSynthesis (for FreeBooks' system-voice path).
await S("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
  window.__bufs = [];
  const cb = BaseAudioContext.prototype.createBuffer;
  BaseAudioContext.prototype.createBuffer = function (...a) { const b = cb.apply(this, a); window.__bufs.push(b); return b; };
  window.__spoken = [];
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  const voices = [{ name: "Test Voice", lang: "en-US", localService: true, voiceURI: "Test Voice", default: true }];
  const ss = { speaking: false, pending: false, getVoices: () => voices, addEventListener() {}, removeEventListener() {}, current: null,
    cancel() { const u = ss.current; ss.current = null; if (u && u.onerror) u.onerror({ error: "interrupted" }); },
    speak(u) { window.__spoken.push(u.text); ss.current = u; setTimeout(() => { if (ss.current !== u) return; u.onstart && u.onstart(); u.onboundary && u.onboundary({ name: "word", charIndex: 0, charLength: 3 }); setTimeout(() => { if (ss.current === u) { ss.current = null; u.onend && u.onend(); } }, 60); }, 20); } };
  Object.defineProperty(window, "speechSynthesis", { value: ss, configurable: true });
})();` });
const go = async (url) => { await S("Page.navigate", { url }); await sleep(300); for (let i = 0; i < 150; i++) { if ((await ev("document.readyState").catch(() => "")) === "complete") break; await sleep(100); } await sleep(900); };

process.on("uncaughtException", (e) => { console.error("ABORTED:", e && e.message || e); cleanup(); process.exit(1); });
process.on("unhandledRejection", (e) => { console.error("ABORTED:", e && e.message || e); cleanup(); process.exit(1); });
let failed = 0;
const check = (ok, label, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? "  " + detail : ""}`); if (!ok) failed++; };
const mouse = async (x, y) => { await S("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }); await S("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 }); await S("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 }); };
const rectOf = (expr) => ev(`(() => { const e = ${expr}; if (!e) return null; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; })()`);
const click = async (expr, what = expr) => { const r = await rectOf(expr); if (!r) throw new Error("not found/visible: " + what); await mouse(r.x, r.y); await sleep(250); };
const byText = (txt, sel = "a,button,[role=button]") => `[...document.querySelectorAll(${JSON.stringify(sel)})].find((e) => e.offsetParent && e.textContent.trim() === ${JSON.stringify(txt)})`;
const setSel = (sel, v) => ev(`(() => { const s = document.querySelector(${JSON.stringify(sel)}); s.value = ${JSON.stringify(v)}; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
const setRange = (sel, v) => ev(`(() => { const s = document.querySelector(${JSON.stringify(sel)}); s.value = ${JSON.stringify(String(v))}; s.dispatchEvent(new Event("input", { bubbles: true })); s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
const dbg = () => ev(`import(${JSON.stringify(BASE + "studymix.js")}).then((m) => { const d = m.debug(); return d; })`);
const text = (sel) => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).textContent || ""`);

/* ------------------------------------------------------------ fixtures */
const wav = (() => { const sr = 8000, n = sr * 90, b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 220 * i / sr) * 9000), 44 + i * 2); return b; })();
const stn = (id, name, votes, o = {}) => ({ stationuuid: id, name, url_resolved: "https://radio.test/" + id + ".wav", lastcheckok: 1, votes, clickcount: 3, tags: "lofi,chill", hls: 0, countrycode: "DE", codec: "WAV", bitrate: 128, ...o });
const STATIONS = [stn("x1", "Broken Beats", 1000, { url_resolved: "https://radio.test/broken" }), stn("c1", "Cors Chill", 900), stn("n1", "Nocors Night", 800), stn("h1", "Plain Http", 5000, { url_resolved: "http://radio.test/h.wav" }),
  stn("d1", "Dead Listed", 4000, { lastcheckok: 0 }), stn("a1", "Adult Lounge", 3000), stn("e1", "Explicit Tagged", 2000, { tags: "ambient,explicit" })];
const au = (id, title, o = {}) => ({ id, title, duration: 90, user: { name: "Artist " + id }, genre: "Lo-Fi", is_streamable: true, play_count: 1, permalink: "/a/" + id, ...o });
const AUDIUS = { "lofi study": [au("L1", "Rainy Desk"), au("L2", "Explicit Beat", { parental_warning_type: "explicit" })], ambient: [au("A1", "Slow Clouds")], piano: [au("P1", "Quiet Keys")] };
const CORS = { name: "Access-Control-Allow-Origin", value: "*" };
const reqLog = [];
S("Fetch.enable", { patterns: [{ urlPattern: "https://*" }] });
ws.addEventListener("message", async (m) => {
  const d = JSON.parse(m.data);
  if (d.method !== "Fetch.requestPaused") return;
  const { requestId, request } = d.params, u = new URL(request.url);
  const ok = (body, type, headers = [CORS]) => S("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: type }, ...headers], body: Buffer.from(body).toString("base64") });
  const json = (v) => ok(JSON.stringify(v), "application/json");
  if (u.host === "all.api.radio-browser.info") return json([{ name: "de1.api.radio-browser.info" }]);
  if (u.host === "de1.api.radio-browser.info" && u.pathname === "/json/stations/search") { reqLog.push(u.searchParams.get("tag")); return json(u.searchParams.get("tag") === "lofi" ? STATIONS : []); }
  if (u.host === "radio.test") { reqLog.push(u.pathname); if (u.pathname === "/broken") return S("Fetch.fulfillRequest", { requestId, responseCode: 404, responseHeaders: [CORS], body: "" }); return ok(wav, "audio/wav", u.pathname === "/n1.wav" ? [] : [CORS]); }
  if (u.host === "api.audius.co") return json({ data: ["https://audius.test"] });
  if (u.host === "audius.test" && u.pathname === "/v1/tracks/search") return json({ data: AUDIUS[u.searchParams.get("query")] || [] });
  if (u.host === "audius.test") { reqLog.push(u.pathname); return ok(wav, "audio/wav"); }
  return S("Fetch.continueRequest", { requestId }).catch(() => {});
});

/* ----------------------------------------------------------------- run */
await go(BASE + "#/");
await ev(`localStorage.setItem("freecore.tour.music", "1")`); await S("Page.reload"); await sleep(1500); await go(BASE + "#/");
await ev(`import(${JSON.stringify(BASE + "studymix.js")}).then((m) => { m._test.engine = { synth(t, k, speed) { return new Promise((res) => setTimeout(() => { const sr = 24000, n = Math.round(sr * 0.3 / speed), pcm = new Float32Array(n); for (let i = 0; i < n; i++) pcm[i] = 0.25 * Math.sin(2 * Math.PI * 190 * i / sr); res({ pcm, sr }); }, 10)); } }; return true; })`);
const D = () => dbg();
const levels = async (ms, step = 60) => { const out = []; const t0 = Date.now(); while (Date.now() - t0 < ms) { out.push((await D()).bedLevel); await sleep(step); } return out; };
const near = (v, t, tol = 0.05) => Math.abs(v - t) <= tol;
const advances = async () => { const t1 = (await D()).bedTime; await sleep(1500); const t2 = (await D()).bedTime; return t2 > t1 + 0.8; };

await click(`document.querySelector('a[href="#/studymix"]')`, "Study Mix nav link");
check(await until(() => ev(`!!document.querySelector('.sm-book-row[data-id="sample-study"]')`)), "Study Mix lists the built-in sample");
await click(`document.querySelector('.sm-book-row[data-id="sample-study"]')`, "open the sample");
await until(() => ev(`!document.querySelector(".sm-player").hidden`));
check(await ev(`[...document.querySelectorAll("#sm-bed option")].map((o) => o.textContent).filter((t) => /radio|Audius/.test(t)).join("|")`) === "Lofi & ambient radio|Calm tracks from Audius", "Background offers both new choices");
check(await ev(`document.querySelector(".sm-radio").hidden`), "no station list for other backgrounds");

/* --- radio: list */
await setSel("#sm-bed", "radio");
check(await until(() => ev(`document.querySelectorAll(".sm-station").length > 0`), 8000), "choosing the radio background shows a station list");
const names = await ev(`[...document.querySelectorAll(".sm-station")].map((e) => e.dataset.uuid)`);
check(JSON.stringify(names) === JSON.stringify(["x1", "c1", "n1"]), "list = working https non-adult stations, most votes first (http, unchecked, adult and explicit are hidden)", JSON.stringify(names));
check(await ev(`[...document.querySelectorAll(".sm-station")].every((e) => e.querySelector(".sm-st-play") && e.querySelector(".sm-st-prev"))`), "every station has Play and Preview");
check(reqLog.filter((t) => /^(lofi|chillout|ambient|study|classical|piano|sleep)$/.test(t)).length === 7, "one Radio Browser search per tag", JSON.stringify(reqLog.slice(0, 8)));
await click(`document.querySelector('.sm-station[data-uuid="c1"] .sm-st-prev')`, "Preview Cors Chill");
check(await ev(`document.querySelector('.sm-station[data-uuid="c1"] .sm-st-prev').textContent`) === "Stop preview", "Preview starts (button turns into Stop preview)");
await sleep(800);
await click(`document.querySelector('.sm-station[data-uuid="c1"] .sm-st-prev')`, "Stop preview");
check(await ev(`document.querySelector('.sm-station[data-uuid="c1"] .sm-st-prev').textContent`) === "Preview", "Stop preview stops it");

/* --- radio: play, fallback past the dead top station */
await click(`document.querySelector('.sm-player [aria-label="Play or pause"], .sm-player [aria-label="Play"]')`, "Play");
check(await until(async () => (await D()).state === "playing", 15000), "reading starts");
check(await until(async () => (await D()).radioNow === "c1", 15000), "top station is dead, so the next one plays (fallback)", JSON.stringify(await D().then((d) => [d.radioNow, d.nowSong])));
check(await ev(`/Broken Beats didn't play, trying Cors Chill/.test(document.body.textContent)`), "and says so");
let d = await D();
check(d.bed === "radio" && d.bedMode === "wa", "station plays through WebAudio (CORS ok)", JSON.stringify([d.bed, d.bedMode]));
check(await advances(), "media currentTime advances");
check(/Cors Chill \(live radio\)/.test(await text(".sm-note")) || /Cors Chill/.test((await D()).nowSong), "the player names the station", (await D()).nowSong);
// ducking + music volume (webaudio)
await ev(`document.querySelector("#sm-duck").value !== "medium" && (document.querySelector("#sm-duck").value = "medium", document.querySelector("#sm-duck").dispatchEvent(new Event("change", { bubbles: true })))`);
await setRange("#sm-musicvol", 0.5);
let lv = await levels(3000);
check(Math.min(...lv) < 0.5 * 0.3 + 0.05, "ducking lowers the bed while the voice speaks (medium -> about 30%)", `min ${Math.min(...lv).toFixed(3)}`);
await setSel("#sm-duck", "off"); await sleep(1500);
check(near((await D()).bedLevel, 0.5), "Duck off: bed returns to the music volume", String((await D()).bedLevel));
await setRange("#sm-musicvol", 0.2); await sleep(500);
check(near((await D()).bedLevel, 0.2, 0.03), "music volume slider sets the station's level", String((await D()).bedLevel));
await setRange("#sm-musicvol", 0.5); await setSel("#sm-duck", "medium");

/* --- radio: a station without CORS -> direct element volume */
await click(`document.querySelector('.sm-station[data-uuid="n1"] .sm-st-play')`, "Play Nocors Night");
check(await until(async () => (await D()).radioNow === "n1" && (await D()).bedMode === "direct", 15000), "a stream without CORS falls back to direct element control", JSON.stringify(await D().then((d) => [d.radioNow, d.bedMode])));
check(await advances(), "it plays (currentTime advances)");
check(await ev(`JSON.parse(localStorage.getItem("freemusic.studymix")).prefs.radioStation.uuid`) === "n1", "the choice is remembered");
lv = await levels(3000);
check(Math.min(...lv) < 0.5 * 0.3 + 0.06 && Math.max(...lv) <= 0.51, "direct mode: ducking changes the element volume while the voice speaks", `min ${Math.min(...lv).toFixed(3)} max ${Math.max(...lv).toFixed(3)}`);
await setSel("#sm-duck", "off"); await sleep(1500);
check(near((await D()).bedLevel, 0.5), "direct mode: Duck off returns to the music volume", String((await D()).bedLevel));
await setRange("#sm-musicvol", 0.2); await sleep(500);
check(near((await D()).bedLevel, 0.2, 0.03), "direct mode: the music volume slider applies", String((await D()).bedLevel));
await setRange("#sm-musicvol", 0.5); await setSel("#sm-duck", "medium");

/* --- Audius */
await setSel("#sm-bed", "audius");
check(await until(async () => (await D()).bed === "audius" && /\(Audius\)/.test((await D()).nowSong || ""), 15000), "switching to Audius queues tracks and plays one, labelled Audius", JSON.stringify(await D().then((d) => [d.bed, d.nowSong])));
check(await advances(), "the Audius track plays (currentTime advances)");
d = await D();
check(d.bedMode === "wa", "Audius goes through the bed gain too", String(d.bedMode));
const q = await text(".sm-radio");
check(/Audius/.test(q) && /Rainy Desk/.test(q) && /Slow Clouds/.test(q) && /Quiet Keys/.test(q) && !/Explicit Beat/.test(q), "queue shows the calm tracks and hides the explicit one", q.slice(0, 200));
lv = await levels(3000);
check(Math.min(...lv) < 0.5 * 0.3 + 0.05, "Audius bed is ducked while the voice speaks", `min ${Math.min(...lv).toFixed(3)}`);
await click(byText("Change book", "button"), "Change book");
check(await until(async () => !(await D()).active || true, 500), "");

check(errors.length === 0, "no console errors or exceptions", errors.slice(0, 3).join(" || "));
console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll Study Mix radio checks passed");
try { ws.close(); } catch {}
cleanup();
process.exit(failed ? 1 : 0);
