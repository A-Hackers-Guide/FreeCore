// Headless-browser check: FreeBooks "Listen in Study Mix" -> Study Mix deep link (#/studymix?book=<id>[&ch=<n>]) and the chapter recap.
// Needs the dev server (node tools/serve.mjs, default http://localhost:8420/FreeCore/) and Edge or Chrome.
//   FC_SCRATCH=E:/fc-scratch/studyint node FreeMusic/tests/studyint.check.mjs
// Seeds two short books into a throw-away browser profile and clicks through the real UI. The speech engine is a fake (a tone per sentence).
// the sleep timer and gentle review. The speech engine is a fake (a tone per sentence): no model download.
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = process.env.BASE_ROOT || "http://localhost:8420/FreeCore/";
const BASE = ROOT + "FreeMusic/", FB = ROOT + "FreeBooks/";
const browser = [process.env.CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean).find((b) => existsSync(b));
if (!browser) { console.error("No Edge/Chrome found; set CHROME=path"); process.exit(2); }
const scratch = (process.env.FC_SCRATCH || join(tmpdir(), "fc-studymix")).replace(/\\/g, "/");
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


/* ------------------------------------------------------------------ seed */
await go(BASE + "#/");
const sent = (n, k) => Array.from({ length: n }, (_, i) => `${k} filler sentence ${i + 1} mentions plenty of ordinary words here.`).join(" ");
const CH1 = "Photosynthesis is the process by which plants turn light into chemical energy. " + sent(4, "Alpha") + " About 70 percent of the oxygen we breathe comes from the oceans.\n\nThe Calvin cycle is defined as the set of reactions that build sugar from carbon dioxide. " + sent(4, "Beta") + " Each turn of the cycle fixes 1 carbon atom.";
const CH2 = "Respiration is the opposite process of photosynthesis in every cell. " + sent(3, "Gamma") + " A single glucose molecule can yield about 30 molecules of ATP.";
const CHAPTERS = [["Chapter One: Light", CH1], ["Chapter Two: Energy", CH2]];
await ev(`(async () => {
  const st = await import(${JSON.stringify(FB + "store.js")});
  const mk = (id, title, extra = {}) => ({ id, title, author: "A. Teacher", lang: "en", cover: null, subjects: [], source: { kind: "local", id }, added: Date.now(), status: "reading", shelves: [], readSec: 0, profile: "main", format: "html", size: 10, downloaded: true, fileName: title + ".html", hasCover: false, pages: 0, chapters: 2, ...extra });
  const ch = ${JSON.stringify(CHAPTERS)}.map(([title, text]) => ({ title, text }));
  const html = (t) => "<!doctype html><html><head><title>" + t + "</title></head><body>" + ch.map((c) => "<h2>" + c.title + "</h2><p>" + c.text.split("\\n\\n").join("</p><p>") + "</p>").join("") + "</body></html>";
  for (const [id, title, extra] of [["scan-1", "Intro Biology (scanned)", { scanned: true, scanId: "s1", subjects: ["Scanned"] }], ["local:adult1", "Adult Story", { subjects: ["Erotica"] }]]) {
    await st.putFile(id, new Blob([html(title)], { type: "text/html" }));
    await st.files.put("files", "text:" + id, { v: 1, title, chapters: ch });
    await st.saveBook(mk(id, title, extra));
  }
  return true;
})()`);
await ev(`localStorage.setItem("freecore.tour.music", "1"); localStorage.setItem("freecore.tour.books", "1")`);
const installEngine = () => ev(`import(${JSON.stringify(BASE + "studymix.js")}).then((m) => { window.__calls = []; m._test.engine = { synth(t, k, speed) { window.__calls.push(t); return new Promise((res) => setTimeout(() => { const sr = 24000, n = Math.round(sr * 0.5 / speed), pcm = new Float32Array(n); for (let i = 0; i < n; i++) pcm[i] = 0.25 * Math.sin(2 * Math.PI * 190 * i / sr); res({ pcm, sr }); }, 10)); } }; return true; })`);
const key = async (k, code, vk) => { await S("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk, text: k.length === 1 ? k : undefined }); await S("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk }); };

/* --------------------------- FreeBooks home -> a book -> Listen in Study Mix */
await go(FB + "#/");
check(await until(() => ev(`!!document.querySelector('a[href="#/library"]')`), 8000), "FreeBooks home loads with a Library link");
await click(`document.querySelector('a[href="#/library"]')`, "Library nav link");
check(await until(() => ev(`!!document.querySelector('a[href*="#/read/scan-1"]')`), 8000), "library lists the scanned book");
// Book detail screen
await go(FB + "#/book/scan-1");
check(await until(() => ev(`!!document.querySelector("a.studymix-link")`), 8000), "book detail shows a 'Listen in Study Mix' button");
check((await ev(`document.querySelector("a.studymix-link").getAttribute("href")`)) === "../FreeMusic/#/studymix?book=scan-1", "its link is ../FreeMusic/#/studymix?book=<id>", await ev(`document.querySelector("a.studymix-link").getAttribute("href")`));
check(/Listen in Study Mix/.test(await text("a.studymix-link")), "button label");
await click(`document.querySelector("a.studymix-link")`, "Listen in Study Mix (book detail)");
check(await until(() => ev(`location.pathname.endsWith("/FreeMusic/") && location.hash.startsWith("#/studymix?book=scan-1")`), 8000), "clicking it opens FreeMusic's Study Mix", await ev(`location.href`));
check(await until(() => ev(`!!document.querySelector(".studymix") && !document.querySelector(".sm-player").hidden`), 10000), "Study Mix opens the player directly (no book picking)");
check((await text(".sm-book")) === "Intro Biology (scanned)", "the linked book is open", await text(".sm-book"));
await installEngine();
let d = await dbg();
check(d.book === "scan-1" && d.active === false && !d.state || d.state === "idle", "no autoplay: nothing is playing yet", JSON.stringify({ a: d.active, s: d.state }));
check(await ev(`!document.querySelector(".sm-ready").hidden && /play button/.test(document.querySelector(".sm-ready").textContent)`), "'Press the play button' hint is shown");
check(await ev(`(() => { const b = document.querySelector('.sm-player [aria-label="Play or pause"], .sm-player [aria-label="Play"]'); const r = b.getBoundingClientRect(); return r.width >= 40 && r.height >= 40 && b.offsetParent !== null; })()`), "the big play button is visible");
check(/^Photosynthesis is the process/.test(await text(".sm-cur")), "ready at the start of the first chapter", await text(".sm-cur"));
check((await ev(`document.querySelector("#sm-recap").checked`)) === true, "'Recap at chapter end' is on by default");

// From the reader (read-aloud panel)
await go(FB + "#/read/scan-1");
check(await until(() => ev(`!!document.querySelector(".ch-root")`), 10000), "reader opens");
await key("l", "KeyL", 76);
check(await until(() => ev(`!!document.querySelector(".rd-tts a.studymix-link")`), 8000), "read-aloud panel has 'Listen in Study Mix'");
check((await ev(`document.querySelector(".rd-tts a.studymix-link").getAttribute("href")`)) === "../FreeMusic/#/studymix?book=scan-1", "reader link points at the same book");
await click(`document.querySelector(".rd-tts a.studymix-link")`, "Listen in Study Mix (reader)");
check(await until(() => ev(`location.pathname.endsWith("/FreeMusic/") && !!document.querySelector(".sm-book") && !document.querySelector(".sm-player").hidden`), 10000), "reader link opens Study Mix with the book");

/* ---------------------------------------------------- deep link variants */
await go(BASE + "#/studymix?book=scan-1&ch=2");
check(await until(() => ev(`!document.querySelector(".sm-player").hidden && document.querySelector('select[aria-label="Chapter"]').value === "1" && /^Respiration is the opposite/.test(document.querySelector(".sm-cur").textContent)`), 10000), "?book=..&ch=2 opens the player at the second chapter", await text(".sm-cur"));
await go(BASE + "#/studymix?book=nope-123");
check(await until(() => ev(`!document.querySelector(".sm-picker").hidden && document.querySelector(".sm-player").hidden`), 5000), "unknown book id: falls back to the book list");
check(await ev(`/isn't on this device/.test(document.body.innerText)`), "...with a message");
await go(BASE + "#/studymix?book=scan-1");
await until(() => ev(`!document.querySelector(".sm-player").hidden`), 5000);
await go(BASE + "#/studymix?book=" + encodeURIComponent("local:adult1"));
check(await until(() => ev(`!document.querySelector(".sm-picker").hidden && document.querySelector(".sm-player").hidden`), 5000), "adult-flagged book via deep link stays hidden in Clean mode");

/* -------------------------------------------------------------- the recap */
await go(BASE + "#/studymix?book=scan-1");
await until(() => ev(`!document.querySelector(".sm-player").hidden && /^Photosynthesis/.test(document.querySelector(".sm-cur").textContent)`), 10000);
await installEngine();
await setRange('input[aria-label="Reading speed"]', 1.6);
await setSel("#sm-bed", "none");
await click(`document.querySelector('.sm-player [aria-label="Play or pause"], .sm-player [aria-label="Play"]')`, "Play");
check(await until(async () => (await dbg()).state === "playing", 10000), "Play starts reading");
check(await until(async () => (await dbg()).recapCount === 1, 30000), "at the end of chapter 1 a recap starts");
d = await dbg();
check(/^Chapter recap: /.test(await text(".sm-review")), "the recap sentences are shown on screen", (await text(".sm-review")).slice(0, 120));
check(d.recapPicks.length >= 3 && d.recapPicks.length <= 5, "the recap has 3 to 5 sentences", String(d.recapPicks.length));
check(d.recapPicks.some((t) => /^Photosynthesis is the process/.test(t)) && d.recapPicks.some((t) => /70 percent|Calvin cycle is defined|1 carbon/.test(t)), "they are key sentences (a definition, a number)", JSON.stringify(d.recapPicks).slice(0, 300));
check(await until(async () => (await ev(`window.__calls`)).includes("Chapter recap."), 5000), "the voice says 'Chapter recap.'");
const calls = await ev(`window.__calls`);
check(calls.indexOf("Chapter recap.") > 5, "'Chapter recap.' comes after the chapter's own sentences", `index ${calls.indexOf("Chapter recap.")} of ${calls.length}`);
check(await until(async () => (await dbg()).reviewing === false && (await ev(`window.__calls`)).some((t) => /^Respiration is the opposite/.test(t)), 20000), "after the recap it continues with chapter 2");
check((await ev(`document.querySelector('select[aria-label="Chapter"]').value`)) === "1", "chapter selector moved on to chapter 2");

// Recap now (chapter 2 is long enough to still be playing)
await until(async () => (await dbg()).seg >= 3, 15000);
await click(byText("Recap now", "button"), "Recap now");
check(await until(async () => { const x = await dbg(); return x.recapCount === 2 && x.reviewing === true; }, 8000), "'Recap now' starts a recap on demand");
check(await until(async () => { const x = await dbg(); return x.reviewing === false && x.state === "playing"; }, 20000), "after it, reading carries on in the chapter");

// Option off: no recap at the chapter end
await click(`document.querySelector("#sm-recap").closest("label").querySelector(".switch")`, "Recap switch");
check((await ev(`JSON.parse(localStorage.getItem("freemusic.studymix")).prefs.recap`)) === false, "turning it off is remembered");
await go(BASE + "#/studymix?book=scan-1&ch=1");
await sleep(500);
await until(() => ev(`!document.querySelector(".sm-player").hidden && /^Photosynthesis/.test(document.querySelector(".sm-cur").textContent)`), 10000);
check((await ev(`document.querySelector("#sm-recap").checked`)) === false, "the option stays off");
await installEngine();
await click(`document.querySelector('.sm-player [aria-label="Play or pause"], .sm-player [aria-label="Play"]')`, "Play (recap off)");
check(await until(async () => { const x = await dbg(); return x.ch === 1 && x.state === "playing"; }, 40000), "with recap off, chapter 2 starts right after chapter 1");
check((await dbg()).recapCount === 2, "no further recap was made");

check(errors.length === 0, "no console errors or exceptions", errors.slice(0, 3).join(" || "));
console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll Study Mix integration checks passed");
try { ws.close(); } catch {}
cleanup();
process.exit(failed ? 1 : 0);
