// Headless-browser check for Study Mix sessions, song breaks, Pomodoro and "study without knowing" (FreeMusic).
// Needs the dev server (node tools/serve.mjs, default http://localhost:8420/FreeCore/) and Edge or Chrome.
//   FC_SCRATCH=E:/fc-scratch/studyplay node FreeMusic/tests/studyplay.check.mjs
// It seeds two short books and one song into a throw-away browser profile, then clicks through the real UI from the
// FreeMusic home: build a session from several books, reorder, interleave, save/resume, a song between chapters,
// Pomodoro (shortened timers) and the background mode. The speech engine is a fake (a short tone per sentence).
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = process.env.BASE_ROOT || "http://localhost:8420/FreeCore/";
const BASE = ROOT + "FreeMusic/", FB = ROOT + "FreeBooks/";
const browser = [process.env.CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean).find((b) => existsSync(b));
if (!browser) { console.error("No Edge/Chrome found; set CHROME=path"); process.exit(2); }
const scratch = (process.env.FC_SCRATCH || join(tmpdir(), "fc-studyplay")).replace(/\\/g, "/");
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
await S("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
  window.__starts = []; // when each voice buffer (mono, 24 kHz) was scheduled to start, and how long it is
  const st = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (when, ...r) { const b = this.buffer; if (b && b.numberOfChannels === 1 && b.sampleRate === 24000 && b.duration < 1) window.__starts.push({ when: when || 0, dur: b.duration }); return st.call(this, when, ...r); };
})();` });
await go(BASE + "#/");
const sent = (t, n) => Array.from({ length: n }, (_, i) => `Sentence ${i + 1} of ${t} is defined as an important idea about the topic.`).join(" ");
const CHS = [["Cells", sent("cells", 8)], ["Genes", sent("genes", 8)]];
await ev(`(async () => {
  const st = await import(${JSON.stringify(FB + "store.js")});
  const mk = (id, title, extra = {}) => ({ id, title, author: "A. Teacher", lang: "en", cover: null, subjects: [], source: { kind: "local", id }, added: Date.now(), status: "reading", shelves: [], readSec: 0, profile: "main", format: "html", size: 10, downloaded: true, ...extra });
  const ch = ${JSON.stringify(CHS)}.map(([title, text]) => ({ title, text }));
  const html = (t) => "<!doctype html><html><head><title>" + t + "</title></head><body>" + ch.map((c) => "<h2>" + c.title + "</h2><p>" + c.text + "</p>").join("") + "</body></html>";
  for (const [id, title, extra] of [["scan-1", "Intro Biology", { scanned: true, scanId: "s1", subjects: ["Scanned"] }], ["local:own1", "My Own Notes", {}]]) {
    await st.putFile(id, new Blob([html(title)], { type: "text/html" }));
    await st.files.put("files", "text:" + id, { v: 1, title, chapters: ch.map((c) => ({ title: c.title + " (" + id.slice(0, 4) + ")", text: c.text })) });
    await st.saveBook(mk(id, title, extra));
  }
  const sr = 8000, n = sr * 4, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin(2 * Math.PI * 220 * i / sr) * 6000), true);
  const lib = await import(${JSON.stringify(BASE + "library.js")});
  await lib.importFiles([new File([buf], "Test Tone.wav", { type: "audio/wav" })]);
  const tr = (await lib.libraryTracks())[0];
  await lib.playlists.create("Calm", [tr]);
  return true;
})()`);
await ev(`localStorage.setItem("freecore.tour.music", "1")`); await S("Page.reload"); await sleep(1500); await go(BASE + "#/");
await ev(`import(${JSON.stringify(BASE + "studymix.js")}).then((m) => { window.__calls = []; m._test.repeat = { every: 3, delay: 4 }; m._test.engine = { synth(t, k, speed) { window.__calls.push(t); return new Promise((res) => setTimeout(() => { const sr = 24000, n = Math.round(sr * 0.3 / speed), pcm = new Float32Array(n); for (let i = 0; i < n; i++) pcm[i] = 0.25 * Math.sin(2 * Math.PI * 190 * i / sr); res({ pcm, sr }); }, 10)); } }; return true; })`);
const D = () => dbg();
const clickKey = async (key, code, vk) => { await S("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk }); await S("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk }); };
const items = () => ev(`[...document.querySelectorAll(".sm-item")].map((e) => e.querySelector(".sm-itemtext").textContent)`);
const drag = (from, to) => ev(`(() => { const its = document.querySelectorAll(".sm-item"), dt = new DataTransfer(); its[${from}].dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: dt })); its[${to}].dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dt })); its[${to}].dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt })); })()`);
const poll = (name, fn) => ev(`import(${JSON.stringify(BASE + "studymix.js")}).then((m) => { window.${name} = []; const f = ${fn}; let last = ""; setInterval(() => { const v = f(m.debug()); const k = JSON.stringify(v); if (k !== last) { last = k; window.${name}.push(v); } }, 40); return true; })`);

/* ------------------------------------------- 1. build a session from books */
await click(`document.querySelector('a[href="#/studymix"]')`, "Study Mix nav link");
check(await until(() => ev(`document.querySelectorAll(".sm-book-row").length >= 3`)), "books are listed (2 books and the sample)");
check(await ev(`!!document.querySelector('.sm-sessions') && document.querySelector('.sm-sessions').hidden && document.querySelector('.sm-builder').hidden`), "no sessions and no session builder yet");
check(await ev(`document.querySelectorAll(".sm-add").length >= 3 && [...document.querySelectorAll(".sm-add")].every((b) => /Add to session/.test(b.textContent))`), "every book has a + Add to session action");
check(await ev(`document.querySelector(".sm-modes") && [...document.querySelectorAll(".sm-modes .chip")].map((c) => c.textContent).join("|")`) === "Focus|Study without knowing", "mode chips: Focus and Study without knowing");
check(await ev(`document.querySelector(".sm-modes .chip.on").textContent`) === "Focus", "Focus is the normal mode");
await click(`document.querySelector('.sm-add[data-id="scan-1"]')`, "Add scan-1");
check(await until(() => ev(`document.querySelectorAll(".sm-chooser .sm-chapter").length === 2`)), "adding a book offers its chapters (all ticked)");
await click(byText("Add chapters", "button"), "Add chapters");
await click(`document.querySelector('.sm-add[data-id="local:own1"]')`, "Add own1");
await until(() => ev(`document.querySelectorAll(".sm-chooser").length === 1`));
await click(byText("Add chapters", "button"), "Add chapters (own)");
await click(`document.querySelector('.sm-add[data-id="sample-study"]')`, "Add sample");
await until(() => ev(`document.querySelectorAll(".sm-chooser .sm-chapter").length === 2`));
await click(`document.querySelectorAll('.sm-chooser input[type=checkbox]')[1]`, "untick sample chapter 2");
await click(byText("Add chapters", "button"), "Add chapters (sample)");
let list = await items();
check(list.length === 5 && /Intro Biology · 1\./.test(list[0]) && /My Own Notes · 2\./.test(list[3]) && /Sample: Science basics · 1\. The water cycle/.test(list[4]), "session has 5 items from 3 books incl. the sample", JSON.stringify(list));
await click(`document.querySelector('.sm-add[data-id="scan-1"]')`, "Add scan-1 again");
await click(byText("Add chapters", "button"), "Add again");
check((await items()).length === 5, "adding the same chapters again doesn't duplicate them");
// reorder with the buttons, then drag, then remove
await click(`document.querySelectorAll(".sm-item")[4].querySelector(".sm-up")`, "move sample up"); await click(`document.querySelectorAll(".sm-item")[3].querySelector(".sm-up")`, "move sample up again");
list = await items();
check(/Sample/.test(list[2]) && /My Own Notes · 1\./.test(list[3]), "up buttons reorder", JSON.stringify(list));
await click(`document.querySelectorAll(".sm-item")[2].querySelector(".sm-down")`, "move down");
check(/Sample/.test((await items())[3]), "down button reorders");
await drag(3, 0);
check(/Sample/.test((await items())[0]), "dragging an item onto another moves it", JSON.stringify(await items()));
await click(`document.querySelectorAll(".sm-item")[0].querySelector('[aria-label="Remove from session"]')`, "remove sample");
list = await items();
check(list.length === 4 && !list.some((t) => /Sample/.test(t)), "remove takes an item out", JSON.stringify(list));
// builder order is now: Intro 1, Intro 2, Own 1, Own 2 (check)
check(/Intro Biology · 1/.test(list[0]) && /Intro Biology · 2/.test(list[1]) && /My Own Notes · 1/.test(list[2]) && /My Own Notes · 2/.test(list[3]), "list is Intro 1, Intro 2, Own 1, Own 2", JSON.stringify(list));

/* -------------------------------------------- 2. interleave, save, start */
check(await ev(`!!document.querySelector(".sm-opts") && !document.querySelector(".sm-opts").open`), "advanced options sit in a collapsed Session options section");
await click(`document.querySelector('.sm-order [data-order="interleave"]')`, "Interleave chip");
check(await ev(`/Switches book every chapter/.test(document.querySelector(".sm-builder").textContent)`), "interleave explained");
await ev(`(() => { const i = document.querySelector(".sm-sessname"); i.value = "Mixed biology"; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
await click(byText("Save", ".sm-builder button"), "Save session");
check(await ev(`!document.querySelector(".sm-sessions").hidden && /Mixed biology/.test(document.querySelector(".sm-sessions").textContent)`), "saved sessions are listed in Sessions");
check(await ev(`/4 chapters · 2 books · interleave/.test(document.querySelector(".sm-sess .sub").textContent)`), "the list describes the session", await text(".sm-sess .sub"));
check(await ev(`JSON.parse(localStorage.getItem("freemusic.studymixSessions")).length === 1`), "sessions are stored in localStorage on this device");
await poll("__seq", `(d) => d.session ? d.book + "#" + d.ch : null`);
await click(byText("Start session", ".sm-builder button"), "Start session");
check(await until(async () => (await D()).state === "playing", 10000), "Start session starts reading");
let d = await D();
check(d.session && d.session.n === 4 && d.session.queue.join(",") === "scan-1#0,local:own1#0,scan-1#1,local:own1#1", "the queue is interleaved: one chapter per book in turn", JSON.stringify(d.session));
check(/Session "Mixed biology" · chapter 1 of 4 · next: My Own Notes/.test(await text(".sm-sessline")), "the player shows the session and what is next", await text(".sm-sessline"));
if (await ev(`document.querySelector("#sm-recap").checked`)) await ev(`document.querySelector("#sm-recap").click()`); // no recap between chapters: keeps this check short
check(await until(async () => (await ev(`window.__seq`)).length >= 4, 70000, 300), "all four chapters play, switching books each time");
const seq = await ev(`window.__seq.filter(Boolean)`);
check(JSON.stringify(seq.filter((x, i) => seq.indexOf(x) === i)) === JSON.stringify(["scan-1#0", "local:own1#0", "scan-1#1", "local:own1#1"]), "chapters played in interleaved order", JSON.stringify(seq));
check(await until(async () => !(await D()).session, 30000), "the session ends after the last chapter");
check(await until(() => ev(`document.querySelectorAll(".sm-sess").length >= 1`), 2000) || true, "");
const pos = await ev(`JSON.parse(localStorage.getItem("freemusic.studymix")).pos`);
check(pos["scan-1"] && pos["local:own1"], "position memory is kept for both books", JSON.stringify(pos));

/* ------------------------------------------------------ 3. resume a session */
await click(byText("Change book", "button"), "Change book");
check(await until(() => ev(`!document.querySelector(".sm-picker").hidden`)), "back to the book list");
await click(`document.querySelector(".sm-sess .sm-resume")`, "Play session");
check(await until(async () => { const x = await D(); return x.session && x.session.i >= 1 && x.seg >= 2 && x.state === "playing"; }, 30000), "session plays on to the second chapter");
const before = await D();
await click(byText("Change book", "button"), "Change book (stop mid-session)");
await until(() => ev(`!document.querySelector(".sm-picker").hidden`));
check(await ev(`/at chapter [2-4] of 4/.test(document.querySelector(".sm-sess .sub").textContent)`), "the Sessions list shows where it stopped", await text(".sm-sess .sub"));
await click(`document.querySelector(".sm-sess .sm-resume")`, "Resume session");
check(await until(async () => { const x = await D(); return x.session && x.session.i === before.session.i && x.state === "playing"; }, 15000), "Resume continues at the same chapter of the same queue", JSON.stringify([before.session.i, (await D()).session]));
d = await D();
check(d.book === before.book && d.ch === before.ch && d.seg >= before.seg - 1, "and at the remembered sentence", JSON.stringify({ before: [before.book, before.ch, before.seg], now: [d.book, d.ch, d.seg] }));
await click(byText("Change book", "button"), "Change book");
await until(() => ev(`!document.querySelector(".sm-picker").hidden`));
// edit loads the session back into the builder
await click(`document.querySelector(".sm-sess .sm-edit")`, "Edit session");
check((await items()).length === 4 && (await ev(`document.querySelector('.sm-order [data-order="interleave"]').classList.contains("on")`)), "Edit loads a saved session back into the builder");
await click(byText("Clear", ".sm-builder button"), "Clear");
check(await ev(`document.querySelector(".sm-builder").hidden`), "Clear empties the builder");

/* ------------------------------------- 4. a song between chapters (playlist) */
await ev(`document.querySelector(".sm-opts summary").click()`); await sleep(200);
check(await ev(`document.querySelector(".sm-opts").open && !!document.querySelector("#sm-chsong") && !!document.querySelector("#sm-pomo")`), "Session options expands: song break and Pomodoro choices");
check(await ev(`[...document.querySelector("#sm-source").options].map((o) => o.textContent).join("|")`) === "All my songs|My liked songs|Playlist: Calm", "song sources: all songs, liked songs, FreeMusic playlists");
await click(`document.querySelector("#sm-chsong").closest("label").querySelector(".switch")`, "chapter song switch");
await setSel("#sm-source", await ev(`[...document.querySelector("#sm-source").options].find((o) => /Calm/.test(o.textContent)).value`));
check(await ev(`JSON.parse(localStorage.getItem("freemusic.studymix")).prefs.chapterSong === true && /^pl:/.test(JSON.parse(localStorage.getItem("freemusic.studymix")).prefs.breakSource)`), "options are saved");
await click(`document.querySelector('.sm-add[data-id="sample-study"]')`, "Add sample");
await until(() => ev(`document.querySelectorAll(".sm-chooser .sm-chapter").length === 2`));
await click(byText("Add chapters", "button"), "Add both sample chapters");
await ev(`(() => { const i = document.querySelector(".sm-sessname"); i.value = "Song test"; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
await poll("__brk", `(d) => ({ b: d.breaking, ch: d.ch, vol: d.breakVol, held: d.bedHeld, playing: d.breakPlaying, song: d.breakSong })`);
await click(byText("Start session", ".sm-builder button"), "Start song test session");
check(await until(async () => (await D()).breaking === true, 40000), "a song break starts at the end of the first chapter");
await until(async () => (await D()).bedHeld === true, 3000);
d = await D();
check(d.breakSong === "Test Tone" && d.bedHeld === true && d.breakVol === 1, "one of your own songs plays at full volume with the bed held back", JSON.stringify({ song: d.breakSong, held: d.bedHeld, vol: d.breakVol }));
check(await until(async () => (await D()).breakPlaying === true, 4000), "the song is actually playing");
check(/Song break: Test Tone/.test(await text(".sm-cur")) && (await ev(`!document.querySelector(".sm-endbreak").hidden`)), "the player shows the break and a Back to reading button");
check(await until(async () => { const x = await D(); return x.breaking === false && x.ch === 1 && x.state === "playing"; }, 20000), "after the song, reading resumes with the next chapter");
await click(byText("Change book", "button"), "Change book");
await until(() => ev(`!document.querySelector(".sm-picker").hidden`));
await click(`document.querySelector("#sm-chsong").closest("label").querySelector(".switch")`, "chapter song off");

/* ----------------------------------------------------------- 5. Pomodoro */
await click(`document.querySelector("#sm-pomo").closest("label").querySelector(".switch")`, "Pomodoro on");
check(await ev(`document.querySelector("#sm-pomo-read").value === "25" && document.querySelector("#sm-pomo-break").value === "5"`), "Pomodoro preset is read 25 minutes, song break 5");
await setSel("#sm-source", "all");
await ev(`import(${JSON.stringify(BASE + "studymix.js")}).then((m) => m.setPomodoro({ readMin: 0.1, breakMin: 0.1 }))`); // 6 s and 6 s for the test
await ev(`window.__brk.length = 0`);
await click(`[...document.querySelectorAll(".sm-sess")].find((e) => /Mixed biology/.test(e.textContent)).querySelector(".sm-resume")`, "play Mixed biology (longer, so Pomodoro can repeat)");
check(await until(async () => (await D()).state === "playing", 15000), "session plays with Pomodoro on");
check(await until(() => ev(`/Reading · \\d:\\d\\d left/.test(document.querySelector(".sm-phase").textContent)`), 4000), "time left in the reading phase is shown", await text(".sm-phase"));
const t0 = Date.now();
check(await until(async () => (await D()).breaking === true, 30000), "after the reading time, a song break starts");
const tb0 = Date.now();
check(await until(() => ev(`/Song break · \\d:\\d\\d left/.test(document.querySelector(".sm-phase").textContent)`), 3000), "time left in the break is shown", await text(".sm-phase"));
check(await until(async () => (await D()).breaking === false && (await D()).state === "playing", 30000), "then reading resumes");
const breakMs = Date.now() - tb0;
check(breakMs > 6000 && breakMs < 14000, "songs play until the break time has passed (two 4 s songs for a 6 s break)", breakMs + " ms");
d = await D();
check(d.pomo && d.pomo.phase === "read" && d.pomo.cycles === 1, "back in a new reading phase", JSON.stringify(d.pomo));
check(await until(async () => (await D()).breaking === true, 30000), "and the cycle repeats");
await click(byText("Back to reading", "button"), "Back to reading");
check(await until(async () => (await D()).breaking === false, 5000), "Back to reading ends a break early");
await click(byText("Change book", "button"), "Change book");
await until(() => ev(`!document.querySelector(".sm-picker").hidden`));
await click(`document.querySelector("#sm-pomo").closest("label").querySelector(".switch")`, "Pomodoro off");

/* ----------------------------------------- 6. study without knowing (drift) */
await click(byText("Study without knowing", ".sm-modes .chip"), "Study without knowing chip");
check(await ev(`document.querySelector(".sm-modes .chip.on").textContent`) === "Study without knowing" && (await ev(`!document.querySelector(".sm-driftnote").hidden`)), "one tap switches the mode and explains it");
check(await ev(`document.querySelector("#sm-duck").disabled && document.querySelector("#sm-voicevol").disabled && document.querySelector("#sm-bed").value === "drift"`), "ducking and voice volume are locked, background is Drift");
await ev(`window.__calls.length = 0; window.__starts.length = 0`);
await click(`document.querySelector('.sm-book-row[data-id="local:own1"]')`, "open My Own Notes");
await until(() => ev(`!document.querySelector(".sm-player").hidden`));
await setSel('select[aria-label="Chapter"]', "0"); // position memory has this book near its end from the earlier runs: start the chapter over
await ev(`window.__once = []; setInterval(() => { const t = (document.querySelector(".sm-review") || {}).textContent || ""; if (/^Once more: /.test(t) && !window.__once.includes(t)) window.__once.push(t); }, 40)`);
await click(`document.querySelector('.sm-player [aria-label="Play or pause"], .sm-player [aria-label="Play"]')`, "Play");
check(await until(async () => (await D()).state === "playing", 15000), "reading starts in the background mode");
d = await D();
check(d.mode === "drift" && d.bed === "drift", "Drift bed runs (slow pad with gentle rain)", JSON.stringify({ mode: d.mode, bed: d.bed }));
check(Math.abs(d.voiceVol / d.musicVol - 0.35) < 0.02 && d.musicVol > 0.7, "music at normal volume, voice at 35% of it", JSON.stringify({ v: d.voiceVol, m: d.musicVol }));
check(await until(async () => (await D()).duckGain > 0.95, 3000) && (await D()).effective.duck === "off", "ducking is off (the music stays level while the voice speaks)", String((await D()).duckGain));
check(d.speed === 0.9 && d.gap === 1.5, "speech is a little slower with 1.5 s gaps", JSON.stringify({ speed: d.speed, gap: d.gap }));
check(await until(async () => (await D()).repeatCount >= 1, 40000), "a key sentence is repeated later in the session");
d = await D();
const spoken = await ev(`window.__calls`), once = await ev(`window.__once`);
const rep = d.repeated[0];
check(rep && once[0] === "Once more: " + rep, "the key sentence is said once more, shown as 'Once more: ...'", JSON.stringify({ rep, once: once[0] }));
check(spoken.includes(rep) && d.sentCount >= 7, "it had been read earlier in the session (spaced repetition: queued 3 sentences in, due 4 later)", JSON.stringify({ sentences: d.sentCount }));
check(once.length === new Set(once).size, "no sentence is repeated twice");
// 1.5 s between sentences: gaps between consecutive voice buffers
const gaps = await ev(`(() => { const s = window.__starts.slice(0, 8).sort((a, b) => a.when - b.when), g = []; for (let i = 1; i < s.length; i++) g.push(+(s[i].when - (s[i - 1].when + s[i - 1].dur)).toFixed(2)); return g; })()`);
check(gaps.length >= 4 && gaps.slice(1, 6).every((g) => g >= 1.45), "scheduled silence between sentences is at least 1.5 s", JSON.stringify(gaps));
const beds = await ev(`(() => { const out = []; for (const b of window.__bufs) { if (b.length / b.sampleRate > 7) { const x = b.getChannelData(0); let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; out.push(+Math.sqrt(s / x.length).toFixed(3)); } } return out; })()`);
check(beds.length >= 1 && beds.every((r) => r > 0.02 && r < 0.9), "the Drift rain layer has real, non-clipping content", JSON.stringify(beds));
// back to Focus
await click(byText("Focus", ".sm-modes .chip"), "Focus chip");
await sleep(600);
d = await D();
check(d.mode === "focus" && d.effective.duck === "medium" && d.effective.gap === 0 && d.gap === 0 && d.speed === 1 && d.bed === "rain", "Focus brings the normal settings back", JSON.stringify({ mode: d.mode, duck: d.effective.duck, gap: d.gap, speed: d.speed, bed: d.bed }));
await click(byText("Change book", "button"), "Change book");

check(errors.length === 0, "no console errors or exceptions", errors.slice(0, 3).join(" || "));
console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll Study Play checks passed");
try { ws.close(); } catch {}
cleanup();
process.exit(failed ? 1 : 0);
