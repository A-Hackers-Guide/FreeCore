// Headless browser half of the security audit (tests/security.test.mjs is the
// Node half). Needs the dev server (node tools/serve.mjs) and a Chromium-based browser.
//   node FreeMusic/tests/security.check.mjs
// Env: BASE (default http://localhost:8420/FreeCore/FreeMusic/), CHROME (browser path),
//      FC_SCRATCH (folder for the throwaway browser profile and screenshots),
//      ORIG (a folder holding an older FreeMusic/ and core/ to serve instead of
//      the dev server's copy: shows which checks failed before the fixes).
//
// Nothing leaves this machine: every request to another host is answered by
// the script (the hostile feeds, tiny "episodes") or refused and recorded.
//   1. Hostile podcast feed (script in show notes, javascript:/data: links and
//      enclosures, markup in titles) at phone, desktop and TV sizes: nothing
//      runs, no script URLs in the page, no sideways scrolling.
//   2. An entity-bomb feed and a 40 MB feed: no hang, a friendly error.
//   3. A restored backup with auto-downloading subscriptions: nothing downloads
//      until Podcasts is opened, then a few per check.
//   4. Corrupt audio files imported and played: no hang, no uncaught error,
//      no request to any other host (lyrics, art, scrobbling) for local files.
//   5. Hostile stored settings (speed, volume, limit, EQ, alarm, metronome,
//      a restored scrobbling token): the app starts, values are clamped,
//      nothing is sent, the metronome doesn't hang the page.
//   6. Hostile playlist files and a deflate-bomb share link.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateRawSync } from "node:zlib";

const BASE = process.env.BASE || "http://localhost:8420/FreeCore/FreeMusic/";
const ROOT = new URL("../", BASE).href; // .../FreeCore/
const ORIG = process.env.ORIG || "";
const SCRATCH = process.env.FC_SCRATCH || tmpdir();
const browser = [process.env.CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean).find((b) => existsSync(b));
if (!browser) { console.error("No browser found; set CHROME=path"); process.exit(2); }
mkdirSync(SCRATCH, { recursive: true });
const profile = mkdtempSync(join(SCRATCH, "fm-security-"));
const shots = join(SCRATCH, "shots" + (ORIG ? "-orig" : ""));
mkdirSync(shots, { recursive: true });
const port = 9400 + Math.floor(Math.random() * 400);
const proc = spawn(browser, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
  "--disable-extensions", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver;
for (let i = 0; i < 200 && !ver; i++) { try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(250); } }
if (!ver) { console.error("Browser didn't start"); proc.kill(); process.exit(2); }
const ws = new WebSocket(ver.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let id = 0; const pend = new Map(); const handlers = new Map();
ws.addEventListener("message", (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pend.has(d.id)) { const { res, rej } = pend.get(d.id); pend.delete(d.id); d.error ? rej(new Error(d.error.message)) : res(d.result); return; }
  const h = d.sessionId && handlers.get(d.sessionId);
  if (h) h(d);
});
const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });

let failed = 0;
const check = (ok, label, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? "  " + detail : ""}`); if (!ok) failed++; };

/* ------------------------------------------------------------ fake hosts */
const xmlEsc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const HOSTILE_NOTES = `<p>Show notes</p><script>window.__pwned='script'</script><img src=x onerror="window.__pwned='img'"><a href="javascript:window.__pwned='link'">click</a>
<svg onload="window.__pwned='svg'"></svg><iframe srcdoc="<script>parent.__pwned='frame'</script>"></iframe> 00:10 Intro 12:30 Interview`;
function hostileFeed() {
  const item = (title, url, extra = "") => `<item><title>${xmlEsc(title)}</title><guid>${xmlEsc(title)}</guid><pubDate>Mon, 01 Dec 2026 10:00:00 GMT</pubDate>
    <description><![CDATA[${HOSTILE_NOTES}]]></description><enclosure url="${xmlEsc(url)}" type="audio/mpeg" length="1"/>${extra}</item>`;
  return `<?xml version="1.0"?><rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:podcast="https://podcastindex.org/namespace/1.0"><channel>
  <title>&lt;img src=x onerror=window.__pwned='channel'&gt;</title><itunes:author><![CDATA[<b onmouseover=alert(1)>Author</b>]]></itunes:author>
  <itunes:image href="javascript:window.__pwned='art'"/><description><![CDATA[${HOSTILE_NOTES}]]></description>
  ${item("<img src=x onerror=window.__pwned='title'> Normal episode", "https://cdn.example.test/ok.mp3", `<itunes:image href="javascript:alert(1)"/><podcast:chapters url="javascript:alert(1)" type="application/json"/><podcast:transcript url="https://feeds.example.test/t.html" type="text/html"/>`)}
  ${item("JS enclosure", "javascript:window.__pwned='enclosure'")}
  ${item("Data enclosure", "data:audio/mpeg;base64,AAAA")}
  ${item("Blob enclosure", "blob:http://localhost:8420/x")}
  </channel></rss>`;
}
const BOMB = `<?xml version="1.0"?><!DOCTYPE rss [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;"><!ENTITY c "&b;&b;&b;&b;&b;&b;&b;&b;&b;&b;"><!ENTITY d "&c;&c;&c;&c;&c;&c;&c;&c;&c;&c;"><!ENTITY e "&d;&d;&d;&d;&d;&d;&d;&d;&d;&d;"><!ENTITY f "&e;&e;&e;&e;&e;&e;&e;&e;&e;&e;"><!ENTITY g "&f;&f;&f;&f;&f;&f;&f;&f;&f;&f;"><!ENTITY h "&g;&g;&g;&g;&g;&g;&g;&g;&g;&g;">]>
<rss><channel><title>&h;</title><item><title>&h;</title><enclosure url="https://cdn.example.test/b.mp3" type="audio/mpeg"/></item></channel></rss>`;
const manyFeed = (n, count) => `<?xml version="1.0"?><rss version="2.0"><channel><title>Show ${n}</title>${Array.from({ length: count }, (_, k) =>
  `<item><title>Ep ${k}</title><guid>s${n}-${k}</guid><pubDate>${new Date(Date.UTC(2026, 10, 30) - k * 864e5).toUTCString()}</pubDate><enclosure url="https://cdn.example.test/${n}/${k}.mp3" type="audio/mpeg"/></item>`).join("")}</channel></rss>`;
const b64 = (s) => Buffer.from(s).toString("base64");
const MIME = { js: "text/javascript", mjs: "text/javascript", css: "text/css", html: "text/html", json: "application/json", svg: "image/svg+xml", png: "image/png", webmanifest: "application/manifest+json" };

// One browser tab with request interception; returns helpers.
async function openTab({ width = 1280, height = 800 } = {}) {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  const tab = { targetId, S, errors: [], foreign: [], cdn: [], feeds: [] };
  handlers.set(sessionId, async (d) => {
    if (d.method === "Runtime.exceptionThrown") tab.errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method !== "Fetch.requestPaused") return;
    const { requestId, request } = d.params;
    const u = new URL(request.url);
    const reply = (body, type, status = 200) => S("Fetch.fulfillRequest", { requestId, responseCode: status, responseHeaders: [{ name: "Content-Type", value: type }, { name: "Access-Control-Allow-Origin", value: "*" }], body: Buffer.from(body).toString("base64") }).catch(() => {});
    try {
      if (u.hostname === "feeds.example.test") {
        tab.feeds.push(u.pathname);
        if (u.pathname === "/hostile.xml") return reply(hostileFeed(), "application/rss+xml");
        if (u.pathname === "/bomb.xml") return reply(BOMB, "application/rss+xml");
        if (u.pathname === "/huge.xml") return reply("<rss><channel>" + "<!-- padding -->".repeat(2.6e6) + "</channel></rss>", "application/rss+xml");
        if (u.pathname === "/t.html") return reply(`<p>Hello</p><script>window.__pwned='transcript'</script><img src=x onerror="window.__pwned='transcript-img'">`, "text/html");
        const m = /^\/many-(\d+)\.xml$/.exec(u.pathname);
        if (m) return reply(manyFeed(+m[1], 30), "application/rss+xml");
        return reply("not found", "text/plain", 404);
      }
      if (u.hostname === "cdn.example.test") { tab.cdn.push(u.pathname); return reply(Buffer.alloc(64, 1), "audio/mpeg"); }
      if (u.hostname === "localhost" || u.hostname === "127.0.0.1") {
        if (ORIG && request.url.startsWith(ROOT)) {
          const rel = decodeURIComponent(u.pathname.slice(new URL(ROOT).pathname.length)) || "FreeMusic/index.html";
          const file = join(ORIG, rel.endsWith("/") ? rel + "index.html" : rel);
          if (existsSync(file)) return S("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: MIME[file.split(".").pop()] || "application/octet-stream" }], body: readFileSync(file).toString("base64") });
        }
        return S("Fetch.continueRequest", { requestId }).catch(() => {});
      }
      if (u.protocol === "data:" || u.protocol === "blob:") return S("Fetch.continueRequest", { requestId }).catch(() => {});
      tab.foreign.push(u.hostname + u.pathname.slice(0, 40));
      return S("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" }).catch(() => {});
    } catch { S("Fetch.continueRequest", { requestId }).catch(() => {}); }
  });
  await S("Runtime.enable"); await S("Page.enable"); await S("Network.enable");
  await S("Network.setBypassServiceWorker", { bypass: true });
  await S("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Request" }] });
  await S("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 800 });
  // ev(): evaluate with a time limit (a hung page never answers).
  tab.ev = async (expr, ms = 20000) => {
    const r = await Promise.race([S("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }), sleep(ms).then(() => ({ timeout: true }))]);
    if (r.timeout) throw Object.assign(new Error("page didn't answer in " + ms + " ms"), { hang: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  tab.go = async (url) => {
    await S("Page.navigate", { url });
    for (let i = 0; i < 100; i++) { await sleep(100); if ((await tab.ev("document.readyState", 3000).catch(() => "")) === "complete") break; }
  };
  // Fresh storage, then `ls` (key -> value) written before the app starts.
  tab.setup = async (ls = {}) => {
    await tab.go(BASE + "icon.svg");
    await tab.ev(`(async () => { localStorage.clear(); sessionStorage.clear();
      for (const n of ["freemusic", "freemusic-files"]) await new Promise((r) => { const q = indexedDB.deleteDatabase(n); q.onsuccess = q.onerror = q.onblocked = () => r(); });
      const ls = ${JSON.stringify(ls)}; for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, JSON.stringify(v)); return true; })()`);
  };
  tab.shot = async (name) => { const { data } = await S("Page.captureScreenshot", { format: "png" }); writeFileSync(join(shots, name + ".png"), Buffer.from(data, "base64")); };
  tab.close = () => send("Target.closeTarget", { targetId }).catch(() => {});
  return tab;
}
const pwned = (tab) => tab.ev("window.__pwned || (window.opener && window.opener.__pwned) || ''", 5000).catch((e) => "error: " + e.message);
const domScan = `(() => {
  const all = [...document.querySelectorAll("*")];
  const onAttr = all.filter((e) => [...e.attributes].some((a) => /^on/i.test(a.name))).map((e) => e.tagName);
  const scriptUrls = all.filter((e) => ["href", "src", "action", "formaction", "poster", "xlink:href"].some((n) => /^\\s*(javascript|vbscript|data:text\\/html)/i.test(e.getAttribute(n) || ""))).map((e) => e.tagName + ":" + (e.getAttribute("href") || e.getAttribute("src")));
  const injected = [...document.querySelectorAll("main script, .page script, .page iframe, .page svg[onload], .ep-desc img, .ep-desc a")].length;
  return { onAttr, scriptUrls, injected, overflow: document.scrollingElement.scrollWidth - innerWidth };
})()`;

/* -------------------------------------------------- 1. hostile feed */
const hostileSub = { id: "f:hostile", title: "<img src=x onerror=window.__pwned='subtitle'>", author: "", art: "javascript:window.__pwned='subart'", feed: "https://feeds.example.test/hostile.xml",
  added: 1, lastSeen: 0, latest: 0, checked: Date.now(), newCount: 0, recent: [] };
for (const [name, width, height] of [["phone", 412, 915], ["desktop", 1280, 800], ["tv", 1600, 900]]) {
  const tab = await openTab({ width, height });
  await tab.setup({ "freemusic.podSubs": [hostileSub], "freemusic.onboarded": true });
  await tab.go(BASE + "#/podcast/" + encodeURIComponent("f:hostile"));
  await sleep(3500);
  await tab.ev(`document.querySelectorAll("details").forEach((d) => d.open = true); true`).catch(() => {});
  await sleep(500);
  const scan = await tab.ev(domScan).catch((e) => ({ error: e.message }));
  const titles = await tab.ev(`[...document.querySelectorAll(".ep-title")].map((b) => b.textContent)`).catch(() => []);
  await tab.shot("feed-" + name);
  check(!(await pwned(tab)), `[${name}] hostile feed: nothing ran`, await pwned(tab));
  check(scan.onAttr && !scan.onAttr.length && !scan.scriptUrls.length && !scan.injected, `[${name}] no handlers, script URLs or injected markup in the page`, JSON.stringify(scan));
  check(titles.length >= 1 && titles.some((t) => /Normal episode/.test(t)), `[${name}] the feed's playable episode is listed (as text)`, JSON.stringify(titles));
  check(!titles.some((t) => /JS enclosure|Data enclosure|Blob enclosure/.test(t)), `[${name}] episodes with javascript:/data:/blob: audio are dropped`, JSON.stringify(titles));
  check(scan.overflow <= 1, `[${name}] no sideways scrolling`, "overflow " + scan.overflow);
  if (name === "desktop") {
    // The transcript (HTML) renders as text.
    await tab.ev(`(async () => { const P = await import("${BASE}player.js"); const pod = await import("${BASE}podcasts.js");
      const eps = await pod.episodes({ id: "f:hostile", feed: "https://feeds.example.test/hostile.xml" }); const t = pod.episodeTrack({ id: "f:hostile", title: "x" }, eps.find((e) => e.transcript));
      (await import("${BASE}transcripts.js")).transcriptSheet(t); return true; })()`).catch(() => {});
    await sleep(1500);
    check(!(await pwned(tab)), "[desktop] HTML transcript: nothing ran", await pwned(tab));
  }
  check(!tab.errors.length, `[${name}] no uncaught errors`, tab.errors.slice(0, 3).join(" | "));
  await tab.close();
}

/* ------------------------------------------ 2. entity bomb, huge feed */
{
  const tab = await openTab();
  await tab.setup({ "freemusic.onboarded": true });
  await tab.go(BASE + "#/");
  await sleep(1000);
  const t0 = Date.now();
  const r = await tab.ev(`(async () => { const pod = await import("${BASE}podcasts.js"); const out = [];
    for (const f of ["bomb", "huge"]) { try { await pod.episodes({ id: "f:" + f, feed: "https://feeds.example.test/" + f + ".xml" }); out.push(f + ": loaded"); } catch (e) { out.push(f + ": " + e.message); } }
    return out; })()`, 30000).catch((e) => ["error: " + e.message]);
  check(Date.now() - t0 < 20000 && r.every((x) => !/loaded|error/.test(x)), "entity-bomb and 40 MB feeds are refused without a hang", JSON.stringify(r) + ` ${Date.now() - t0} ms`);
  await tab.close();
}

/* ------------------------------------- 3. restored auto-download subs */
{
  const tab = await openTab();
  const subs = [0, 1, 2, 3, 4].map((n) => ({ id: "f:many" + n, title: "Show " + n, feed: `https://feeds.example.test/many-${n}.xml`, added: 1, lastSeen: 0, latest: 0, checked: 0, newCount: 0, recent: [], autoDl: n < 3 ? 10 : 500 }));
  await tab.setup({ "freemusic.podSubs": subs, "freemusic.onboarded": true, "freemusic.persistAsked": true });
  await tab.go(BASE + "#/library");
  await sleep(8500); // the launch check runs after 6 s
  // The toast shows for 8 s: read it while it's up.
  const toast = await tab.ev(`[...document.querySelectorAll(".toast")].map((t) => t.textContent).join(" | ")`).catch(() => "");
  await sleep(5500);
  const before = tab.cdn.length;
  check(before === 0, "restored subscriptions download nothing on launch", `${before} episode downloads, ${tab.feeds.length} feed checks`);
  check(!ORIG ? /wait until you open Podcasts/.test(toast) : true, "and says why", toast.slice(0, 120));
  await tab.go(BASE + "#/podcasts");
  await sleep(1500);
  await tab.ev(`import("${BASE}podcasts.js").then((m) => m.refreshSubs({ force: true })).then(() => true)`, 30000).catch(() => {});
  await sleep(4000);
  const after = tab.cdn.length - before;
  check(after > 0 && after <= 10, "after opening Podcasts: a few downloads per check", `${after} downloads`);
  await tab.close();
}

/* -------------------------- 4. corrupt audio: no hang, nothing leaves */
{
  const tab = await openTab();
  await tab.setup({ "freemusic.onboarded": true, "freemusic.npTab": "lyrics" });
  await tab.go(BASE + "#/now");
  await sleep(1500);
  const r = await tab.ev(`(async () => {
    const tags = await import("${BASE}tags.js"), lib = await import("${BASE}library.js"), P = await import("${BASE}player.js");
    let s = 99; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const ss = (n) => [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127];
    const seeds = [
      [0x49,0x44,0x33,3,0,0,...ss(4000), 0x54,0x49,0x54,0x32,0,0,0,9,0,0,0,...new TextEncoder().encode("Private!"), 0x41,0x50,0x49,0x43,0x7f,0xff,0xff,0xff,0,0],
      [...new TextEncoder().encode("fLaC"), 4, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff],
      [...new TextEncoder().encode("OggS"), 0, 2, ...new Array(20).fill(0), 255, ...new Array(255).fill(255)],
      [0xff, 0xfb, 0x90, 0x64, ...new Array(64).fill(0xff)],
    ];
    const t0 = performance.now(); let n = 0;
    for (const seed of seeds) for (let i = 0; i < 150; i++) {
      const b = new Uint8Array(seed.concat(new Array(512).fill(0)));
      for (let k = 0; k < 8; k++) b[Math.floor(rnd() * b.length)] = [0, 255, 127, 128][Math.floor(rnd() * 4)];
      await tags.parseTags(new Blob([b])); n++;
    }
    const parsed = performance.now() - t0;
    // Into the library and playing, like a real import.
    const files = seeds.map((sd, i) => new File([new Uint8Array(sd.concat(new Array(2048).fill(7)))], "Secret Artist - Private Song " + i + ".mp3", { type: "audio/mpeg" }));
    await Promise.race([lib.importFiles(files), new Promise((r) => setTimeout(r, 15000))]);
    const L = await lib.loadLibrary(); const songs = [...L.values()].filter((t) => /Private Song/.test(t.title || t.name || ""));
    if (songs.length) { P.setQueue(songs, 0, { keepOrder: true }); }
    return { n, parsed: Math.round(parsed), songs: songs.length };
  })()`, 60000).catch((e) => ({ error: e.message }));
  check(r && r.n === 600 && r.parsed < 15000, "600 corrupt files parsed without a hang", JSON.stringify(r));
  check(r && r.songs >= 1, "corrupt files still import as songs", JSON.stringify(r));
  // Now Playing with the local song on the lyrics tab (the player tries to play it meanwhile).
  await tab.ev(`location.hash = "#/library"; setTimeout(() => { location.hash = "#/now?tab=lyrics"; }, 300); true`).catch(() => {});
  await sleep(5000);
  const pageOk = await tab.ev("document.title.length >= 0", 5000).catch(() => false);
  check(pageOk, "page still responsive after playing corrupt files");
  const lyr = await tab.ev(`(document.querySelector(".lyrics-panel") || {}).textContent || ""`).catch(() => "");
  check(lyr.length > 0, "the lyrics panel showed the local song", lyr.slice(0, 90));
  check(!tab.foreign.length, "local files: no request to any other host (lyrics, art, info, scrobbling)", tab.foreign.slice(0, 5).join(", "));
  check(!tab.errors.length, "no uncaught errors", tab.errors.slice(0, 3).join(" | "));
  await tab.close();
}

/* ------------------------------------------- 5. hostile stored settings */
{
  const tab = await openTab();
  await tab.setup({ "freemusic.onboarded": true, "freemusic.rate": "abc", "freemusic.spokenRate": 100, "freemusic.volume": 50, "freemusic.volumeCap": "x",
    "freemusic.eq": { enabled: true, gains: "nope", preset: "__proto__" }, "freemusic.alarm": { on: true, time: 7, days: "x", source: { a: 1 } },
    "freemusic.metBpm": -1, "freemusic.metSub": 0, "freemusic.lbToken": "restored-token", "freemusic.lbUser": "someone", "freemusic.lbEnabled": true,
    "freemusic.lbQueue": [{ listened_at: 1, track_metadata: { artist_name: "Me", track_name: "Private" } }] });
  await tab.go(BASE + "#/");
  await sleep(2500);
  const st = await tab.ev(`import("${BASE}player.js").then((P) => ({ rate: P.player.rate, spokenRate: P.player.spokenRate, volume: P.player.volume, cap: P.volumeCap(), eq: P.getEQ() }))`).catch((e) => ({ error: e.message }));
  check(st.rate >= 0.5 && st.rate <= 3 && st.spokenRate >= 0.5 && st.spokenRate <= 3, "stored speeds are clamped", JSON.stringify(st));
  check(st.volume >= 0 && st.volume <= 1 && st.cap > 0 && st.cap <= 1 && Array.isArray(st.eq && st.eq.gains) && st.eq.gains.every((g) => Math.abs(g) <= 12), "stored volume, limit and EQ are clamped", JSON.stringify(st));
  // A restored scrobbling token: play a local song for a while.
  await tab.ev(`(async () => { const s = await import("${BASE}store.js"); const lb = await import("${BASE}listenbrainz.js");
    const t = { id: "l:1", qid: "q1", kind: "local", title: "Private Song", artist: "Secret Artist", duration: 100 };
    s.emit("track", t); s.emit("state", { playing: true }); s.emit("listen", { track: t, sec: 80 }); await lb.flushQueue(); return true; })()`).catch(() => {});
  await sleep(17000); // the queued-listens flush runs 15 s after start
  check(!tab.foreign.some((h) => /listenbrainz/.test(h)), "a restored scrobbling token sends nothing until confirmed here", tab.foreign.join(", "));
  check(!tab.errors.length, "the app starts with hostile stored values (no uncaught errors)", tab.errors.slice(0, 3).join(" | "));
  // Metronome with tempo -1: the scheduler must return.
  let hung = false;
  const m = await tab.ev(`import("${BASE}tools.js").then((t) => { t.metronomeStart(); const s = t.metronomeState(); t.metronomeStop && t.metronomeStop(); return s; })`, 8000).catch((e) => { hung = !!e.hang; return { error: e.message }; });
  check(!hung && m.bpm >= 30 && m.bpm <= 300, "metronome with a stored tempo of -1 doesn't hang the page", JSON.stringify(m));
  await tab.close();
}

/* -------------------------------- 6. hostile playlists and share links */
{
  const tab = await openTab();
  await tab.setup({ "freemusic.onboarded": true });
  await tab.go(BASE + "#/");
  await sleep(1500);
  const r = await tab.ev(`(async () => { const lib = await import("${BASE}library.js"); const out = {};
    const run = async (name, text) => { const t0 = performance.now(); try { const p = await lib.importPlaylistFile(new File([text], name)); out[name] = (p ? "imported " + p.tracks.length : "none") + " " + Math.round(performance.now() - t0) + "ms"; } catch (e) { out[name] = "threw: " + e.message; } };
    await run("broken.m3u", "#EXTM3U\\nhttp://[broken\\nhttps://archive.org/download/x/%E0%A4%A.mp3\\nhttps://ok.example.test/a.mp3\\n");
    await run("refs.xspf", '<playlist xmlns="http://xspf.org/ns/0/"><trackList><track><location>https://ok.example.test/b.mp3</location><title>&#x110000;</title></track></trackList></playlist>');
    await run("bomb.xspf", '<playlist xmlns="http://xspf.org/ns/0/"><trackList>' + "<track><location>x".repeat(60000) + "</trackList></playlist>");
    await run("evil.json", JSON.stringify({ name: { html: "<img onerror=x>" }, tracks: [{ id: "u:1", kind: "url", title: "x", src: "javascript:alert(1)" }, { id: "u:2", kind: "url", title: { html: "<b>" }, src: "https://ok.example.test/c.mp3" }, { id: "u:3", kind: "url", title: "Fine", src: "https://ok.example.test/d.mp3" }] }));
    return out; })()`, 60000).catch((e) => ({ error: e.message }));
  check(r["broken.m3u"] && !/threw/.test(r["broken.m3u"]), "M3U with broken addresses imports without throwing", JSON.stringify(r["broken.m3u"] || r));
  check(r["refs.xspf"] && !/threw/.test(r["refs.xspf"]), "XSPF with out-of-range character references imports", JSON.stringify(r["refs.xspf"]));
  check(r["bomb.xspf"] && parseInt(String(r["bomb.xspf"]).split(" ").pop()) < 3000, "60,000 unclosed <track> tags don't stall the import", JSON.stringify(r["bomb.xspf"]));
  check(/imported 1 /.test(r["evil.json"] || ""), "JSON playlist: script URLs and non-text titles are skipped", JSON.stringify(r["evil.json"]));
  // Share link that inflates to ~300 MB.
  const bomb = "z" + Buffer.from(deflateRawSync(Buffer.alloc(300e6))).toString("base64url");
  await tab.ev(`window.__bomb = ${JSON.stringify(bomb)}; true`);
  const t0 = Date.now();
  const s = await tab.ev(`(async () => { const f = await import("${BASE}formats.js"); try { await f.unpackShare(window.__bomb); return "opened"; } catch (e) { return e.message; } })()`, 30000).catch((e) => "error: " + e.message);
  check(/too big/.test(s) && Date.now() - t0 < 1500, "deflate-bomb share link stops early", `${s} ${Date.now() - t0} ms`);
  check(!(await pwned(tab)) && !tab.errors.length, "nothing ran, no uncaught errors", tab.errors.slice(0, 3).join(" | "));
  await tab.close();
}

console.log(failed ? `\n${failed} check(s) FAILED` : "\nall security checks passed");
try { await send("Browser.close"); } catch {}
await sleep(1000);
try { proc.kill(); } catch {}
await sleep(500);
try { rmSync(profile, { recursive: true, force: true }); } catch {}
process.exit(failed ? 1 : 0);
