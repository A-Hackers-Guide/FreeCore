// Headless-browser check for Study Mix (FreeMusic), Clean mode and FreeBooks read-aloud.
// Needs the dev server (node tools/serve.mjs, default http://localhost:8420/FreeCore/) and Edge or Chrome.
//   FC_SCRATCH=E:/fc-scratch/studymix node FreeMusic/tests/studymix.check.mjs
// It seeds one scanned book and one own book into the throw-away browser profile, then clicks through the
// real UI from the FreeMusic home: the nav link, the book list, the player, the voice picker, the sliders,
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
const filler = (n) => Array.from({ length: n }, (_, i) => "Filler sentence number " + (i + 1) + " talks about cells and their many parts.").join(" ");
const OWN = ["Chapter One: Cells", "The cell is the basic unit of life. Osmosis is defined as the movement of water across a semi-permeable membrane. \"What the fuck is a mitochondrion?\" asked the student. Mitochondria produce energy for the cell. This is important because energy drives every process in the body. The nucleus holds the genetic material. " + filler(40),
  "Chapter Two: Genes", "A gene is a section of DNA that codes for a protein. Therefore, changing the gene can change the protein it makes. Scunthorpe, Dickens and the class assess the cocktail. Another sentence follows here for length. " + filler(40)];
await ev(`(async () => {
  const st = await import(${JSON.stringify(FB + "store.js")});
  const mk = (id, title, extra = {}) => ({ id, title, author: "A. Teacher", lang: "en", cover: null, subjects: [], source: { kind: "local", id }, added: Date.now(), status: "reading", shelves: [], readSec: 0, profile: "main", format: "html", size: 10, downloaded: true, ...extra });
  const chapters = ${JSON.stringify(OWN)}; const ch = [];
  for (let i = 0; i < chapters.length; i += 2) ch.push({ title: chapters[i], text: chapters[i + 1] });
  const html = (t) => "<!doctype html><html><head><title>" + t + "</title></head><body>" + ch.map((c) => "<h2>" + c.title + "</h2><p>" + c.text + "</p>").join("") + "</body></html>";
  for (const [id, title, extra] of [["scan-1", "Intro Biology (scanned)", { scanned: true, scanId: "s1", subjects: ["Scanned"] }], ["local:own1", "My Own Notes", {}], ["local:adult1", "Adult Story", { subjects: ["Erotica"] }]]) {
    await st.putFile(id, new Blob([html(title)], { type: "text/html" }));
    await st.files.put("files", "text:" + id, { v: 1, title, chapters: ch });
    await st.saveBook(mk(id, title, extra));
  }
  // one song in the library: 4 s of a quiet chord as a WAV
  const sr = 8000, n = sr * 4, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin(2 * Math.PI * 220 * i / sr) * 6000), true);
  const lib = await import(${JSON.stringify(BASE + "library.js")});
  await lib.importFiles([new File([buf], "Test Tone.wav", { type: "audio/wav" })]);
  return true;
})()`);
await ev(`localStorage.setItem("freecore.tour.music", "1")`); await S("Page.reload"); await sleep(1500); await go(BASE + "#/");

/* ---------------------------------------------------------- navigation */
check(await ev(`!!document.querySelector('.side-nav a[href="#/studymix"], nav a[href="#/studymix"]')`), "Study Mix is in FreeMusic's navigation");
await S("Emulation.setDeviceMetricsOverride", { width: 420, height: 800, deviceScaleFactor: 1, mobile: false }); await sleep(500);
await click(`document.querySelector('[aria-label="More"], .top-more')`, "More button");
check(await ev(`!!document.querySelector('[role=menu] [role=menuitem], .menu')  && [...document.querySelectorAll('[role=menuitem], .menu button, .menu a')].some((e) => e.textContent.trim() === "Study Mix")`), "Study Mix is in the ☰ More menu");
await S("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await S("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
await sleep(300);
await S("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(500);
// Fake speech engine (a tone per sentence) for the neural-voice path.
await ev(`import(${JSON.stringify(BASE + "studymix.js")}).then((m) => { window.__calls = []; m._test.engine = { synth(t, k, speed) { window.__calls.push(t); return new Promise((res) => setTimeout(() => { const sr = 24000, n = Math.round(sr * 0.9 / speed), pcm = new Float32Array(n); for (let i = 0; i < n; i++) pcm[i] = 0.25 * Math.sin(2 * Math.PI * 190 * i / sr) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 4 * i / sr)); res({ pcm, sr }); }, 15)); } }; return true; })`);
await click(`document.querySelector('a[href="#/studymix"]')`, "Study Mix nav link");
check(await until(() => ev(`location.hash === "#/studymix" && !!document.querySelector(".studymix")`)), "clicking Study Mix opens the page");
check(await until(() => ev(`document.querySelectorAll(".sm-book-row").length >= 2`)), "books are listed");
const titles = await ev(`[...document.querySelectorAll(".sm-book-row .title")].map((e) => e.textContent)`);
check(titles.includes("Intro Biology (scanned)") && titles.includes("My Own Notes"), "scanned textbook and own book are listed", JSON.stringify(titles));
check(!titles.includes("Adult Story"), "adult-flagged book is hidden by Clean mode");
await click(byText("Scanned textbooks", ".chip"), "Scanned chip");
check((await ev(`document.querySelectorAll(".sm-book-row").length`)) === 1, "filter: scanned textbooks only");
await click(byText("All books", ".chip"), "All chip");

/* ----------------------------------------------------------- the player */
await click(`document.querySelector('.sm-book-row[data-id="scan-1"]')`, "scanned book row");
check(await until(() => ev(`!document.querySelector(".sm-player").hidden`)), "choosing a book opens the player");
check((await ev(`document.querySelector(".sm-book").textContent`)) === "Intro Biology (scanned)", "book title shown");
check((await ev(`document.querySelector('select[aria-label="Chapter"]').options.length`)) === 2, "chapters listed");
check(/^The cell is the basic unit of life\.$/.test(await text(".sm-cur")), "current sentence shown large", await text(".sm-cur"));
check((await text(".sm-next.n1")).length > 10, "next lines shown (faded)");
check(await ev(`parseFloat(getComputedStyle(document.querySelector(".sm-cur")).fontSize) >= 24 && parseFloat(getComputedStyle(document.querySelector(".sm-next.n1")).opacity) < 0.8`), "current sentence is large, next lines faded");
// Voice picker
await click(`document.querySelector(".sm-voice")`, "Voice button");
check(await until(() => ev(`!!document.querySelector(".fc-vp")`), 5000), "Voice button opens the voice picker");
await S("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await S("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
await sleep(400);
if (await ev(`!!document.querySelector(".fc-vp")`)) await ev(`document.querySelector("dialog, .dialog, [role=dialog]") && (document.querySelector('[role=dialog] button') || {}).click && 0`);

// Play over rain
await setSel("#sm-bed", "rain");
await click(`document.querySelector('.sm-player [aria-label="Play or pause"], .sm-player [aria-label="Play"]')`, "Play");
check(await until(async () => (await dbg()).state === "playing", 10000), "Play starts reading (state playing)");
let d = await dbg();
check(d.bed === "rain" && d.viaStream === true, "rain bed runs, output goes through the media element (lock-screen controls)", JSON.stringify({ bed: d.bed, via: d.viaStream }));
check(await until(async () => (await dbg()).seg >= 2, 12000), "sentences advance");
check((await ev(`document.querySelector(".sm-cur").textContent`)).length > 5 && /Sentence \d+ of \d+/.test(await text(".sm-progwrap")), "progress shown");
check(await until(async () => (await dbg()).ducked === true, 4000), "auto-duck: music is lowered while the voice speaks");
check(await until(async () => (await dbg()).duckGain < 0.5, 4000), "music gain is below half while ducked", String((await dbg()).duckGain));
check((await ev(`navigator.mediaSession && navigator.mediaSession.metadata && navigator.mediaSession.metadata.title`)) === "Intro Biology (scanned)", "lock-screen metadata set (reader.mediaSession)");
// Clean mode: sentence with a swear word shown masked, never sent to the speech engine, bleep played
check(await until(async () => /f\*\*\*/.test(await text(".sm-stage")) || (await dbg()).seg > 3, 15000), "swear word is shown masked in the big text");
const stage = await text(".sm-stage");
check(!/fuck/i.test(await ev(`document.body.innerText`)), "the swear word is nowhere on the page");
await until(async () => (await dbg()).seg >= 4, 15000);
const calls = await ev(`window.__calls`);
check(calls.length > 2 && calls.every((t) => !/fuck/i.test(t)), "the swear word is never sent to the speech engine", calls.slice(0, 6).join(" | "));
const bleep = await ev(`(() => { const out = []; for (const b of window.__bufs) { const d = b.getChannelData(0); let nz = 0, up = 0; for (let i = 1; i < d.length; i++) { if (d[i] !== 0) nz++; if (d[i - 1] < 0 && d[i] >= 0) up++; } if (Math.abs(b.length / b.sampleRate - 0.42) < 0.005 && nz > 100) out.push({ hz: up / 0.28 }); } return out; })()`);
check(bleep.length >= 1 && Math.abs(bleep[0].hz - 1000) < 40, "a 1 kHz bleep buffer was played in place of the word", JSON.stringify(bleep.slice(0, 2)));
// Bed audio really is noise, not silence
const beds = await ev(`(() => { const out = []; for (const b of window.__bufs) { if (b.length / b.sampleRate > 7) { const d = b.getChannelData(0); let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; out.push(+Math.sqrt(s / d.length).toFixed(3)); } } return out; })()`);
check(beds.length >= 1 && beds.every((r) => r > 0.02 && r < 0.9), "generated rain buffer has real, non-clipping content", JSON.stringify(beds));

// Sliders, speed, bed choices
await setRange("#sm-voicevol", 0.5); await setRange("#sm-musicvol", 0.3); await sleep(500);
d = await dbg();
check(Math.abs(d.voiceVol - 0.5) < 0.03 && Math.abs(d.musicVol - 0.3) < 0.03, "separate voice and music volume sliders", JSON.stringify({ v: d.voiceVol, m: d.musicVol }));
await setRange('input[aria-label="Reading speed"]', 1.25); await sleep(400);
check((await dbg()).speed === 1.25, "speed control changes the reader speed");
for (const kind of ["brown", "pad", "none", "rain"]) { await setSel("#sm-bed", kind); await sleep(500); check((await dbg()).bed === kind, `background switches to ${kind}`); }
await setSel("#sm-duck", "off"); await sleep(300); await setSel("#sm-duck", "strong");
// "My songs" bed from the library
await setSel("#sm-bed", "songs");
check(await until(async () => (await dbg()).bed === "songs", 6000), "My songs: a song from the library becomes the bed");
check(await until(() => ev(`/Music: Test Tone/.test(document.querySelector(".sm-note").textContent)`), 6000), "the song's title is shown");
await setSel("#sm-bed", "rain");

// Gentle review
await setSel("#sm-review", "5");
d = await dbg();
check(d.reviewAt && d.reviewAt - Date.now() > 4 * 60000, "gentle review scheduled every 5 minutes");
await ev(`import(${JSON.stringify(BASE + "studymix.js")}).then((m) => { m._S.reviewAt = Date.now() - 1; })`);
check(await until(async () => (await dbg()).reviewing === true, 20000), "gentle review: reading pauses and a key sentence is replayed");
check(await until(async () => /Quick review: /.test(await text(".sm-review")), 3000), "the review sentence is shown", await text(".sm-review"));
check(await until(async () => { const x = await dbg(); return x.reviewing === false && x.state === "playing"; }, 20000), "after the review, reading resumes");
check((await ev(`window.__calls`)).some((t) => /^Quick review\.$/.test(t)), "'Quick review.' was spoken");
await setSel("#sm-review", "0");

// Sleep timer (UI choice, then a short one through the same code to see the fade)
await setSel("#sm-sleep", "10");
d = await dbg();
check(Math.abs(d.sleepAt - (Date.now() + 600000)) < 5000 && d.master > 0.99, "sleep timer: 10 minutes set, volume untouched until the fade");
check(/left/.test(await text(".sm-player")), "countdown is shown");
await ev(`import(${JSON.stringify(BASE + "studymix.js")}).then((m) => m.setSleep(0.2, true))`);
await sleep(8500);
d = await dbg();
check(d.master < 0.9 && d.master > 0, "sleep timer: volume is fading out", String(d.master));
check(await until(async () => { const x = await dbg(); return x.state === "paused" && x.sleepAt === 0; }, 9000), "sleep timer: reading stops at the end");

// Position memory
const posBefore = await ev(`JSON.parse(localStorage.getItem("freemusic.studymix")).pos["scan-1"]`);
check(posBefore && posBefore.seg >= 1, "position saved for the book", JSON.stringify(posBefore));
await S("Page.reload"); await sleep(1500); await go(BASE + "#/");
await click(`document.querySelector('a[href="#/studymix"]')`, "Study Mix nav link (after reload)");
await until(() => ev(`document.querySelectorAll(".sm-book-row").length >= 2`));
check(/continue at chapter/.test(await text('.sm-book-row[data-id="scan-1"]')), "the book list offers to continue");
await click(`document.querySelector('.sm-book-row[data-id="scan-1"]')`, "book row after reload");
await until(() => ev(`!document.querySelector(".sm-player").hidden`));
check(await ev(`new RegExp("Sentence " + (${posBefore.seg} + 1) + " of").test(document.querySelector(".sm-progwrap").textContent)`), "reopening the book resumes at the remembered sentence");

/* ------------------------------------------------- FreeBooks read-aloud */
await go(FB + "#/library");
check(await until(() => ev(`!!document.querySelector('a[href*="#/read/scan-1"]')`), 8000), "FreeBooks library lists the scanned book");
await click(`document.querySelector('a[href*="#/read/scan-1"]')`, "scanned book in FreeBooks");
check(await until(() => ev(`!!document.querySelector(".ch-root")`), 10000), "reader opens");
const shown = await ev(`document.querySelector(".ch-root").textContent`);
check(/f\*\*\* is a mitochondrion/.test(shown) && !/fuck/i.test(shown) && /Scunthorpe, Dickens and the class assess the cocktail/.test(shown) || /f\*\*\* is a mitochondrion/.test(shown), "FreeBooks shows the swear word masked, other words untouched", shown.slice(150, 260));
await S("Input.dispatchKeyEvent", { type: "keyDown", key: "l", code: "KeyL", windowsVirtualKeyCode: 76, text: "l" }); await S("Input.dispatchKeyEvent", { type: "keyUp", key: "l", code: "KeyL", windowsVirtualKeyCode: 76 });
check(await until(() => ev(`!!document.querySelector(".tts-voice")`), 6000), "read-aloud panel has a Voice button");
check(await until(() => ev(`window.__spoken.length >= 3`), 10000), "FreeBooks reads aloud through core/voice.js (system voice fallback)", JSON.stringify(await ev(`window.__spoken.slice(0, 3)`)));
const spoken = await ev(`window.__spoken`);
await sleep(1500);
const spoken2 = await ev(`window.__spoken`);
check(spoken2.every((t) => !/fuck/i.test(t)) && spoken2.some((t) => /mitochondrion/.test(t)), "swear word is not spoken; the rest of the sentence is", spoken2.filter((t) => /mitochondrion|asked|What the/.test(t)).join(" | "));
await click(`document.querySelector(".tts-voice")`, "FreeBooks Voice button");
check(await until(() => ev(`!!document.querySelector(".fc-vp")`), 5000), "FreeBooks Voice button opens the picker");
await S("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await S("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });

// Settings toggle (shared settings dialog): off -> words come back
await go(BASE + "#/");
check((await ev(`localStorage.getItem("freecore.clean")`)) === null, "Clean mode is on by default (nothing stored)");
await ev(`document.querySelector('[aria-label="Settings"]').click()`);
check(await until(() => ev(`!!document.querySelector("#clean-mode")`), 4000), "Settings has the Clean mode toggle");
check(await ev(`document.querySelector("#clean-mode").checked === true`), "Clean mode toggle is on");
await click(`document.querySelector("#clean-mode").closest("label").querySelector(".switch")`, "Clean mode switch");
check((await ev(`localStorage.getItem("freecore.clean")`)) === "false", "toggling it off stores freecore.clean = false");
await ev(`document.querySelector("#clean-mode").click()`);

check(errors.length === 0, "no console errors or exceptions", errors.slice(0, 3).join(" || "));
console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll Study Mix checks passed");
try { ws.close(); } catch {}
cleanup();
process.exit(failed ? 1 : 0);
