// Headless Web Audio check for the playback graph, with generated audio.
// Needs the dev server (node tools/serve.mjs) and Edge or Chrome.
//   node FreeMusic/tests/webaudio.check.mjs
// Env: BASE (default http://localhost:8420/FreeCore/FreeMusic/), CHROME (browser path),
//      FC_SCRATCH (folder for the throwaway browser profile; default: the OS temp folder).
//
// A. The real chain (graphchain.js) in an OfflineAudioContext: full-scale tones
//    and noise through every EQ preset × ReplayGain × normalisation × volume
//    limit. The output must never exceed the limit.
// B. Crossfade / pause curves rendered offline: no clicks (second-difference
//    test against the clean signal), compared with the old stepped fade.
// C. The live player in the page: volume limit measured at the master output
//    with a +12 dB EQ and a +9 dB ReplayGain boost, a crossfade, pause/resume
//    inside the fade-out, and 30 fast track switches (one AudioContext, three
//    media elements, one element playing at the end).
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.env.BASE || "http://localhost:8420/FreeCore/FreeMusic/";
const browser = [process.env.CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean).find((b) => existsSync(b));
if (!browser) { console.error("No Edge/Chrome found; set CHROME=path"); process.exit(2); }
const profile = mkdtempSync(join(process.env.FC_SCRATCH || tmpdir(), "fm-webaudio-"));
const port = 9400 + Math.floor(Math.random() * 400);
const proc = spawn(browser, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
  "--disable-extensions", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver;
for (let i = 0; i < 200 && !ver; i++) { try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(250); } }
if (!ver) { console.error("Browser didn't start"); proc.kill(); process.exit(2); }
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
// Count AudioContexts the page creates.
await S("Page.addScriptToEvaluateOnNewDocument", { source: `(() => { const AC = window.AudioContext; window.__acCount = 0; window.AudioContext = class extends AC { constructor(...a) { super(...a); window.__acCount++; } }; })();` });
await S("Page.navigate", { url: BASE + "#/" });
for (let i = 0; i < 100; i++) { await sleep(100); if ((await ev("document.readyState").catch(() => "")) === "complete") break; }
await sleep(1500);

let failed = 0;
const check = (ok, label, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? "  " + detail : ""}`); if (!ok) failed++; };

/* ---------------------------------------------------------------- A */
const A = await ev(`(async () => {
  const gm = await import("${BASE}graphmath.js"), gc = await import("${BASE}graphchain.js");
  const PRESETS = { flat: [0,0,0,0,0,0,0,0,0,0], bass: [7,6,5,3,1,0,0,0,0,0], loudness: [6,4,0,0,-2,0,-1,-4,4,2], treble: [0,0,0,0,0,1,3,5,6,7], max: [12,12,12,12,12,12,12,12,12,12] };
  const fs = 48000, out = [];
  for (const [name, gains] of Object.entries(PRESETS)) for (const rgDb of [0, 9]) for (const norm of [false, true]) for (const cap of [1, 0.5]) {
    const ctx = new OfflineAudioContext(1, fs * 0.6, fs);
    const c = gc.buildChain(ctx);
    c.master.connect(ctx.destination);
    c.eqNodes.forEach((n, i) => { n.gain.value = gains[i]; });
    c.preamp.gain.value = gm.eqPreamp(gains, true, fs);
    const ns = gc.normalizeSettings(norm);
    c.comp.threshold.value = ns.threshold; c.comp.knee.value = ns.knee; c.comp.ratio.value = ns.ratio; c.makeup.gain.value = ns.makeup;
    c.master.gain.value = gm.levelPlan({ volume: 1, cap, graph: true }).master;
    const rg = ctx.createGain(); rg.gain.value = Math.min(gm.MAX_RG, gm.dbToLin(rgDb)); rg.connect(c.preamp);
    // Full-scale tones at 50 Hz, 1 kHz and 10 kHz one after another, then white noise.
    const buf = ctx.createBuffer(1, fs * 0.6, fs), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) { const t = i / fs; d[i] = t < 0.15 ? Math.sin(2*Math.PI*50*t) : t < 0.3 ? Math.sin(2*Math.PI*1000*t) : t < 0.45 ? Math.sin(2*Math.PI*10000*t) : Math.random()*2-1; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(rg); src.start();
    const r = await ctx.startRendering(); const y = r.getChannelData(0);
    let peak = 0; for (let i = 0; i < y.length; i++) peak = Math.max(peak, Math.abs(y[i]));
    out.push({ name, rgDb, norm, cap, peak: +peak.toFixed(4) });
  }
  return out;
})()`);
const overs = A.filter((r) => r.peak > r.cap + 1e-4);
check(overs.length === 0, `A. volume limit holds in ${A.length} rendered combinations (EQ × ReplayGain × normalisation × limit)`, overs.length ? JSON.stringify(overs.slice(0, 3)) : `max peak at limit 0.5: ${Math.max(...A.filter((r) => r.cap === 0.5).map((r) => r.peak))}`);
const eqOnly = A.filter((r) => r.rgDb === 0 && !r.norm && r.cap === 1);
check(eqOnly.every((r) => r.peak <= 1.0001), "A. EQ alone stays within full scale (preamp headroom)", eqOnly.map((r) => r.name + " " + r.peak).join(", "));

/* ---------------------------------------------------------------- B */
const B = await ev(`(async () => {
  const gc = await import("${BASE}graphchain.js"), gm = await import("${BASE}graphmath.js");
  const fs = 48000, len = fs * 1.5;
  async function render(mode) {
    const ctx = new OfflineAudioContext(1, len, fs);
    const g1 = ctx.createGain(), g2 = ctx.createGain(); g1.connect(ctx.destination); g2.connect(ctx.destination);
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.frequency.value = 440; o2.frequency.value = 660;
    const a1 = ctx.createGain(), a2 = ctx.createGain(); a1.gain.value = a2.gain.value = 0.7;
    o1.connect(a1).connect(g1); o2.connect(a2).connect(g2); o1.start(); o2.start();
    if (mode === "curve") { const { outC, inC } = gc.xfadeCurves(); g2.gain.value = 0; gc.scheduleCurve(g1.gain, outC, 0.2, 1); gc.scheduleCurve(g2.gain, inC, 0.2, 1); }
    else if (mode === "steps") { g2.gain.value = 0; for (let t = 0; t <= 1.0001; t += 0.06) { const k = Math.min(1, t); g1.gain.setValueAtTime(1 - k, 0.2 + t); g2.gain.setValueAtTime(k, 0.2 + t); } }
    else if (mode === "pause") { g2.gain.value = 0; g1.gain.setValueAtTime(1, 0); g1.gain.setTargetAtTime(0, 0.5, 0.006); o1.stop(0.53); }
    else if (mode === "hardstop") { g2.gain.value = 0; o1.stop(0.5); }
    else { g2.gain.value = 0; }
    const y = (await ctx.startRendering()).getChannelData(0);
    let d2 = 0; for (let i = 2; i < y.length; i++) d2 = Math.max(d2, Math.abs(y[i] - 2 * y[i - 1] + y[i - 2]));
    return d2;
  }
  return { clean: await render("none"), curve: await render("curve"), steps: await render("steps"), pause: await render("pause"), hardstop: await render("hardstop") };
})()`);
check(B.curve <= B.clean * 2.5, "B. equal-power crossfade on the audio clock has no clicks", `max 2nd difference ${B.curve.toExponential(2)} vs clean tone ${B.clean.toExponential(2)}`);
check(B.steps > B.curve * 5, "B. (the old 60 ms stepped fade clicked)", `${B.steps.toExponential(2)}`);
check(B.pause <= B.clean * 2.5 && B.hardstop > B.pause * 5, "B. 6 ms fade before pausing removes the stop click", `fade ${B.pause.toExponential(2)} vs hard stop ${B.hardstop.toExponential(2)}`);

/* ---------------------------------------------------------------- C */
const C = await ev(`(async () => {
  const P = await import("${BASE}player.js"), { store } = await import("${BASE}store.js"), am = await import("${BASE}audiomath.js");
  const wav = (freq, sec) => { const fs = 22050, n = fs * sec, ch = new Float32Array(n); for (let i = 0; i < n; i++) ch[i] = Math.sin(2 * Math.PI * freq * i / fs) * 0.99; return URL.createObjectURL(new Blob([am.encodeWAV([ch], fs)], { type: "audio/wav" })); };
  const tracks = Array.from({ length: 10 }, (_, i) => ({ id: "test:" + i, kind: "url", title: "Tone " + (i + 1), artist: "Test", src: wav(110 + i * 55, 12), duration: 12 }));
  const res = {};
  store.set("fade", 0);
  P.setVolume(1);
  P.setVolumeCap(0.5);
  P.setEQ({ enabled: true, preset: "custom", gains: [12,12,12,12,12,12,12,12,12,12] });
  P.setGainProvider(async () => 9); // pretend every song is quiet: +9 dB ReplayGain
  store.set("replayGain", true);
  P.setQueue(tracks, 0, { keepOrder: true });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 40 && !P.player.playing; i++) await wait(100);
  res.started = P.player.playing;
  const g = P.graphDebug();
  res.graph = !!g;
  const tap = g.ctx.createAnalyser(); tap.fftSize = 2048; g.master.connect(tap);
  const buf = new Float32Array(2048);
  const peakFor = async (ms) => { let p = 0; const t0 = performance.now(); while (performance.now() - t0 < ms) { tap.getFloatTimeDomainData(buf); for (const v of buf) p = Math.max(p, Math.abs(v)); await wait(20); } return p; };
  await wait(400);
  res.peakCapped = await peakFor(1200);
  res.rg = P.replayGainInfo().gain;
  // Crossfade (2 s) into the next song.
  store.set("fade", 2);
  P.seek(8.6);
  await wait(1700); // the fade starts 2 s before the end (at 10 s)
  const during = P.graphDebug().elements.filter((e) => e.playing).length;
  res.bothDuringFade = during;
  res.peakFade = await peakFor(1000);
  await wait(1200);
  res.afterFadeIndex = P.player.index;
  res.playingAfterFade = P.graphDebug().elements.filter((e) => e.playing).length;
  // Pause then Play inside the 30 ms fade-out: keeps playing.
  P.pause(); await wait(8); P.play(); await wait(300);
  res.resumeInsideFade = P.player.playing && !P.activeElement().paused;
  P.pause(); await wait(150);
  res.pausedAfter = !P.player.playing && P.activeElement().paused;
  P.play(); await wait(500);
  // 30 fast switches.
  store.set("fade", 0);
  for (let i = 0; i < 30; i++) { P.next(); await wait(25); }
  await wait(1500);
  res.afterSwitchPlaying = P.player.playing;
  res.elementsPlaying = P.graphDebug().elements.filter((e) => e.playing).length;
  res.audioElements = document.querySelectorAll("audio").length;
  res.audioContexts = window.__acCount;
  res.peakAfterSwitch = await peakFor(800);
  res.xfGain = P.graphDebug().elements.find((e) => e.playing)?.xf;
  P.pause();
  P.setVolumeCap(1); P.setEQ({ enabled: false, preset: "flat" }); store.set("replayGain", false); store.set("fade", 0);
  return res;
})()`);
check(C.started && C.graph, "C. generated songs play through the Web Audio graph");
check(C.peakCapped > 0.2 && C.peakCapped <= 0.5 + 1e-3, "C. live output stays under the 50 % limit with +12 dB EQ and +9 dB ReplayGain", `peak ${C.peakCapped.toFixed(4)}, ReplayGain ×${C.rg.toFixed(2)}`);
check(C.bothDuringFade === 2 && C.peakFade <= 0.5 + 1e-3, "C. crossfade: both songs audible, still under the limit", `playing ${C.bothDuringFade}, peak ${C.peakFade.toFixed(4)}`);
check(C.afterFadeIndex === 1 && C.playingAfterFade === 1, "C. after the crossfade only the new song plays", JSON.stringify({ index: C.afterFadeIndex, playing: C.playingAfterFade }));
check(C.resumeInsideFade, "C. Play during a pause's fade-out keeps playing");
check(C.pausedAfter, "C. Pause stops the element after its fade-out");
check(C.afterSwitchPlaying && C.elementsPlaying === 1, "C. 30 fast track switches: one song playing at the end", JSON.stringify({ playing: C.afterSwitchPlaying, elements: C.elementsPlaying, xf: C.xfGain }));
check(C.audioContexts === 1 && C.audioElements === 3, "C. no AudioContext or media element leak", JSON.stringify({ contexts: C.audioContexts, elements: C.audioElements }));
check(C.peakAfterSwitch <= 0.5 + 1e-3, "C. limit still holds after switching", C.peakAfterSwitch.toFixed(4));
const errs = errors.filter((e) => !/service ?worker|sw\.js|radio-browser|Failed to fetch|ERR_/i.test(e));
check(errs.length === 0, "no page errors", errs.slice(0, 3).join(" | "));

try { await send("Browser.close"); } catch {}
proc.kill();
await sleep(800);
try { rmSync(profile, { recursive: true, force: true }); } catch {}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll Web Audio checks passed");
process.exit(failed ? 1 : 0);
