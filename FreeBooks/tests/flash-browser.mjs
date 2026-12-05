// FreeBooks Study (flashcards) in a real browser: headless Edge/Chrome over the DevTools protocol.
//
//   node FreeBooks/tests/flash-browser.mjs            phone + desktop
//   node FreeBooks/tests/flash-browser.mjs desktop
//
// Needs the dev server (node tools/serve.mjs). Environment:
//   BASE     app URL (default http://localhost:8420/FreeCore/FreeBooks/)
//   PROFILE  folder for the throwaway profile (default: OS temp); deleted at the end
//   CHROME   browser path if it isn't found
//   SHOTS    folder for screenshots
// Flow (seeded book -> real UI): home -> open the book -> library -> Study -> make cards -> edit / remove / save ->
// review with the keyboard -> quick quiz -> export CSV -> due chip on the home screen; plus the reader's
// one-tap "highlight -> card" function and a check for console errors, CSP trouble and sideways scrolling.
// Exit code 0 = passed, 1 = a check failed, 2 = the harness failed. (No ".test." in the name: `node --test` skips it.)
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const BASE = (process.env.BASE || "http://localhost:8420/FreeCore/FreeBooks/").replace(/\/?$/, "/");
const WAIT = 20000;
const SIZES = {
  phone: { w: 412, h: 915, mobile: true, ua: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" },
  desktop: { w: 1280, h: 800, mobile: false },
};
const want = process.argv.slice(2).filter((a) => SIZES[a]);
const runSizes = want.length ? want : Object.keys(SIZES);
const browserPath = [process.env.CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean).find((b) => existsSync(b));
if (!browserPath) { console.error("No Edge/Chrome found; set CHROME=path"); process.exit(2); }
try { const r = await fetch(BASE, { signal: AbortSignal.timeout(5000) }); if (!r.ok) throw new Error("HTTP " + r.status); }
catch (e) { console.error(`Dev server not reachable at ${BASE} (${e.message}). Start it with: node tools/serve.mjs`); process.exit(2); }

let profile;
if (process.env.PROFILE) { mkdirSync(process.env.PROFILE, { recursive: true }); profile = mkdtempSync(join(process.env.PROFILE, "flash-")); }
else profile = mkdtempSync(join(tmpdir(), "flash-"));
// Port 0: the browser picks a free DevTools port itself and writes it to DevToolsActivePort in the profile.
const proc = spawn(browserPath, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-sync", "--mute-audio",
  "--disable-background-timer-throttling", "--disable-renderer-backgrounding", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank"], { stdio: "ignore" });
let ws = null, finished = false;
async function shutdown(code) {
  if (finished) return; finished = true;
  try { if (ws && ws.readyState === 1) { ws.send(JSON.stringify({ id: 999999, method: "Browser.close" })); await sleep(800); ws.close(); } } catch {}
  if (proc.exitCode == null) { try { proc.kill(); } catch {} await sleep(500); if (proc.exitCode == null && process.platform === "win32") spawnSync("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { stdio: "ignore" }); }
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 400 }); } catch {}
  process.exit(code);
}
const watchdog = setTimeout(() => { console.error("Timed out (5 minutes)."); shutdown(2); }, 5 * 60 * 1000);
process.on("SIGINT", () => shutdown(2));
const portFile = join(profile, "DevToolsActivePort");
for (let i = 0; i < 120 && !existsSync(portFile); i++) await sleep(250);
if (!existsSync(portFile)) { console.error("Browser didn't start"); await shutdown(2); }
const [port, wsPath] = readFileSync(portFile, "utf8").trim().split("\n");
ws = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("DevTools socket failed")); });
let nextId = 1;
const pending = new Map(), listeners = new Set();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); } else if (m.method) for (const l of listeners) l(m); };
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
  const errors = [], violations = [];
  const onEvent = (m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === "Runtime.exceptionThrown") { const d = m.params.exceptionDetails; errors.push((d.exception && d.exception.description) || d.text); }
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
    if (m.method === "Log.entryAdded" && /Content Security Policy/i.test(m.params.entry.text || "")) violations.push(m.params.entry.text);
  };
  listeners.add(onEvent);
  for (const d of ["Runtime", "Page", "Log", "Network"]) await send(d + ".enable", {}, sessionId);
  // Nothing outside this machine is contacted: other hosts get a canned 503.
  await send("Fetch.enable", { patterns: [{ urlPattern: "*" }] }, sessionId);
  const onFetch = (m) => {
    if (m.sessionId !== sessionId || m.method !== "Fetch.requestPaused") return;
    const local = (() => { try { const x = new URL(m.params.request.url); return !/^(https?|wss?):$/.test(x.protocol) || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(x.hostname); } catch { return true; } })();
    if (local) send("Fetch.continueRequest", { requestId: m.params.requestId }, sessionId).catch(() => {});
    else send("Fetch.fulfillRequest", { requestId: m.params.requestId, responseCode: 503, responseHeaders: [{ name: "Access-Control-Allow-Origin", value: "*" }], body: "" }, sessionId).catch(() => {});
  };
  listeners.add(onFetch);
  await send("Emulation.setDeviceMetricsOverride", { width: s.w, height: s.h, deviceScaleFactor: 1, mobile: s.mobile, screenWidth: s.w, screenHeight: s.h }, sessionId);
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }, sessionId).catch(() => {});
  if (s.mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, sessionId);
  if (s.ua) await send("Emulation.setUserAgentOverride", { userAgent: s.ua }, sessionId);
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("freebooks.seenReaderHelp", "true"); localStorage.setItem("freebooks.seenPagesHelp", "true");
    for (const t of ["books", "books-club", "books-reader"]) localStorage.setItem("freecore.tour." + t, JSON.stringify("done")); } catch {}` }, sessionId);
  const evaluate = async (expression, { timeout = WAIT } = {}) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, timeout }, sessionId);
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
    return r.result.value;
  };
  const waitFor = async (expression, label, ms = WAIT) => {
    const end = Date.now() + ms; let last = null;
    while (Date.now() < end) { try { const v = await evaluate(`(async () => (${expression}))()`, { timeout: 5000 }); if (v) return v; } catch (e) { last = e; } await sleep(100); }
    throw new Error(`waiting for ${label} timed out${last ? " (" + String(last.message).split("\n")[0] + ")" : ""}`);
  };
  const key = async (k, code, vk) => { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, text: type === "keyDown" && k.length === 1 ? k : undefined }, sessionId); };
  const shot = async (name) => { if (!process.env.SHOTS) return; try { mkdirSync(process.env.SHOTS, { recursive: true }); const { data } = await send("Page.captureScreenshot", { format: "png" }, sessionId); writeFileSync(join(process.env.SHOTS, `${size}-${name}.png`), Buffer.from(data, "base64")); } catch {} };
  const close = async () => { listeners.delete(onEvent); listeners.delete(onFetch); await send("Target.closeTarget", { targetId }).catch(() => {}); await send("Target.disposeBrowserContext", { browserContextId }).catch(() => {}); };
  return { sessionId, evaluate, waitFor, key, shot, close, errors, violations };
}

const results = [];
const record = (size, name, ok, detail = "") => results.push({ size, name, ok: !!ok, detail: String(detail).slice(0, 300) });
async function step(size, name, fn) {
  try { const r = await fn(); if (r && typeof r === "object" && "ok" in r) record(size, name, r.ok, r.detail); else record(size, name, true, r == null ? "" : r); }
  catch (e) { record(size, name, false, String(e.message || e).split("\n")[0]); }
}
const M = (p) => JSON.stringify(BASE + p);
const KEYS = { " ": [" ", "Space", 32], Enter: ["Enter", "Enter", 13], 1: ["1", "Digit1", 49], 2: ["2", "Digit2", 50], 3: ["3", "Digit3", 51], 4: ["4", "Digit4", 52] };

const TEXT = [
  { title: "The Cell", paras: [
    "A cell is the basic structural and functional unit of all living organisms. Mitochondria are organelles that produce most of the chemical energy a cell needs.",
    "Photosynthesis refers to the process by which plants convert light energy into chemical energy stored in glucose. Osmosis means the movement of water across a selectively permeable membrane from a low solute concentration to a high one.",
    "Robert Hooke first described cells in 1665 while looking at thin slices of cork under a microscope. A typical human body temperature is about 37 °C when measured at rest in a warm room.",
    "The powerhouse of the cell is called the mitochondrion because it generates most of the cell's supply of ATP. Water covers about 71% of the Earth's surface, and the oceans hold roughly 97% of all that water.",
    "The cell membrane is selectively permeable and controls what enters the cell. Enzymes are proteins that speed up chemical reactions in the body without being used up themselves."] },
  { title: "Genetics", paras: [
    "A gene is a section of DNA that carries the instructions for making one protein. Chromosomes are long structures of DNA that are found in the nucleus of every cell.",
    "Gregor Mendel studied inheritance in pea plants during the 1860s and counted thousands of offspring in his garden. Humans normally have 46 chromosomes arranged in 23 pairs inside each body cell.",
    "An allele is a different version of the same gene that can produce a different trait. Heredity means the passing of traits from parents to their children through genes.",
    "This kind of reaction is called a mutation by most biologists today when the DNA sequence changes. DNA replication takes about 8 hours in a typical dividing human cell."] },
];

async function runSize(size) {
  const pg = await openPage(size);
  const { evaluate, waitFor, key, shot } = pg;
  const click = (sel, text) => evaluate(`(() => { const els = [...document.querySelectorAll(${JSON.stringify(sel)})].filter((e) => !${JSON.stringify(text || "")} || e.textContent.trim().includes(${JSON.stringify(text || "")})); if (!els.length) return false; els[0].click(); return true; })()`);
  const press = async (k) => { const [kk, code, vk] = KEYS[k]; await key(kk, code, vk); };
  const noSideways = async (label) => { const r = await evaluate(`[document.documentElement.scrollWidth, innerWidth]`); return { ok: r[0] <= r[1] + 1, detail: `${label}: ${r.join(" <= ")}` }; };
  try {
    await send("Page.navigate", { url: BASE + "#/" }, pg.sessionId);
    await step(size, "home renders", () => waitFor(`document.documentElement.dataset.route === "home" && !!document.querySelector(".hero") ? 1 : null`, "home"));
    // Seed: a two-chapter biology textbook, imported like a user's own EPUB.
    const bookId = await evaluate(`(async () => {
      const g = await import(${M("tests/epubgen.mjs")});
      const b = await import(${M("books.js")});
      const chapters = ${JSON.stringify(TEXT)}.map((c) => ({ title: c.title, html: c.paras.map((p) => "<p>" + p + "</p>").join("") }));
      const [r] = await b.importFiles([new File([g.makeEpub({ title: "Biology Basics", author: "A. Teacher", chapters })], "biology-basics.epub", { type: "application/epub+zip" })]);
      return r.id;
    })()`);
    await step(size, "book imported", async () => ({ ok: !!bookId, detail: bookId }));
    await evaluate(`location.hash = "#/library"; true`);
    await evaluate(`location.hash = "#/"; true`);
    await step(size, "home: no Study box before any deck exists", async () => { await waitFor(`document.querySelector(".book-tile")`, "tile"); return { ok: !(await evaluate(`!!document.querySelector(".sd-home")`)) }; });
    await step(size, "home: open the book from Continue reading", async () => {
      await waitFor(`(() => { const t = document.querySelector(".shelf.continue .book-tile"); if (!t) return false; t.click(); return true; })()`, "continue tile");
      await waitFor(`location.hash.startsWith("#/read/")`, "reader route");
      return waitFor(`(async () => { const d = (await import(${M("reader.js")})).readerDebug(); return d && !d.rendering && d.pages >= 1 ? 1 : null; })()`, "reader ready");
    });
    // Through the library's book menu, like a user would.
    await evaluate(`location.hash = "#/library"; true`);
    await step(size, "library: book menu -> Study", async () => {
      await waitFor(`document.querySelector(".tile-more")`, "library tile");
      await click(".tile-more");
      await waitFor(`[...document.querySelectorAll(".menu [role=menuitem]")].some((b) => /Study: flashcards/.test(b.textContent))`, "menu item");
      await click(`.menu [role=menuitem]`, "Study: flashcards");
      return waitFor(`location.hash.startsWith("#/study/") && document.querySelector(".sd-head h1")?.textContent.includes("Biology Basics")`, "deck page");
    });
    await step(size, "deck page: empty state", async () => ({ ok: await evaluate(`!!document.querySelector(".empty") && /No cards yet/.test(document.body.textContent)`) }));
    await shot("deck-empty");

    // Make cards.
    await step(size, "make cards: generate from the whole book", async () => {
      await click(".sd-actions button", "Make cards");
      await waitFor(`document.querySelector(".sd-gen")`, "make screen");
      await waitFor(`document.querySelectorAll(".sd-ch option").length >= 3`, "chapter list");
      await click(".sd-gen button", "Make cards");
      const n = await waitFor(`document.querySelectorAll(".sd-cand").length >= 4 ? document.querySelectorAll(".sd-cand").length : null`, "candidate cards");
      return { ok: n >= 4, detail: n + " candidates" };
    });
    await shot("make");
    const types = await evaluate(`[...document.querySelectorAll(".sd-cand .sd-type")].map((b) => b.textContent)`);
    await step(size, "make cards: definitions, fill-ins and numbers all appear", async () => ({ ok: ["Definition", "Fill in", "Number"].every((t) => types.includes(t)), detail: [...new Set(types)].join(", ") }));
    await step(size, "make cards: edit one card and remove another", async () => {
      await evaluate(`(() => { const ta = document.querySelector(".sd-cand textarea"); ta.value = "EDITED FRONT"; ta.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
      const before = await evaluate(`document.querySelectorAll(".sd-cand").length`);
      await evaluate(`[...document.querySelectorAll('.sd-cand button[aria-label="Remove this card"]')].pop().click()`);
      const after = await evaluate(`document.querySelectorAll(".sd-cand").length`);
      return { ok: after === before - 1, detail: `${before} -> ${after}` };
    });
    const nSave = await evaluate(`document.querySelectorAll(".sd-cand").length`);
    await step(size, "make cards: save to the deck", async () => {
      await click("#sd-save");
      await waitFor(`document.querySelector(".sd-list")`, "deck list");
      const rows = await evaluate(`document.querySelectorAll(".sd-row").length`);
      const edited = await evaluate(`document.body.textContent.includes("EDITED FRONT")`);
      return { ok: rows === nSave && edited, detail: `${rows} rows (expected ${nSave}), edited kept: ${edited}` };
    });
    await step(size, "deck is stored in IndexedDB (one deck per book)", async () => {
      const d = await evaluate(`import(${M("flash.js")}).then(async (m) => { const x = await m.getDeck(${JSON.stringify(bookId)}); return { n: x.cards.length, due: x.cards.filter((c) => c.due <= Date.now()).length, bookId: x.bookId }; })`);
      return { ok: d.n === nSave && d.due === nSave && d.bookId === bookId, detail: JSON.stringify(d) };
    });
    await step(size, "making cards again skips duplicates", async () => {
      await click(".sd-actions button", "Make cards");
      await waitFor(`document.querySelectorAll(".sd-ch option").length >= 3`, "chapters");
      await click(".sd-gen button", "Make cards");
      await waitFor(`/already in the deck|Couldn't find/.test(document.querySelector(".sd-gen")?.parentElement.textContent || "") || document.querySelectorAll(".sd-cand").length`, "second run");
      const left = await evaluate(`document.querySelectorAll(".sd-cand").length`);
      await click(".sd-foot button", "Cancel");
      await waitFor(`document.querySelector(".sd-list")`, "home");
      return { ok: left <= 2, detail: left + " new candidates" }; // only the card whose front was edited and the one removed can come back
    });

    // Review with the keyboard.
    await step(size, "review: due count on the button, then Space flips and 3 grades Good", async () => {
      const label = await evaluate(`[...document.querySelectorAll(".sd-actions button")].map((b) => b.textContent.trim()).find((t) => /^Review/.test(t))`);
      if (!new RegExp(`Review ${nSave} due`).test(label || "")) return { ok: false, detail: label };
      await click(".sd-actions button", "Review");
      await waitFor(`document.querySelector("#sd-flip")`, "review screen");
      await shot("review-front");
      await press(" ");
      await waitFor(`document.querySelector(".sd-grades")`, "answer shown");
      const labels = await evaluate(`[...document.querySelectorAll(".sd-grades .btn")].map((b) => b.querySelector("span").textContent + ":" + b.querySelector("small").textContent)`);
      await shot("review-back");
      await press("3");
      await waitFor(`!document.querySelector(".sd-grades")`, "next card");
      return { ok: labels.length === 4 && /Again:10 min/.test(labels[0]) && /Good:1 day/.test(labels[2]), detail: labels.join(" ") };
    });
    await step(size, "review: 1 (Again), 2 (Hard), 4 (Easy) and Space+Space (Good)", async () => {
      await press(" "); await press("1"); await waitFor(`!document.querySelector(".sd-grades")`, "after again");
      await press(" "); await press("2"); await waitFor(`!document.querySelector(".sd-grades")`, "after hard");
      await press(" "); await press("4"); await waitFor(`!document.querySelector(".sd-grades")`, "after easy");
      await press(" "); await press(" "); await waitFor(`!document.querySelector(".sd-grades")`, "after space-space");
      const d = await evaluate(`import(${M("flash.js")}).then(async (m) => (await m.getDeck(${JSON.stringify(bookId)})).cards.filter((c) => c.reps > 0 || c.lapses > 0).map((c) => [c.reps, c.lapses, c.interval, c.ease]))`);
      const intervals = d.map((x) => x[2]).sort((a, b) => a - b);
      return { ok: d.length === 5 && intervals.includes(0) && intervals.includes(4) && intervals.filter((i) => i === 1).length >= 3, detail: JSON.stringify(d) };
    });
    await step(size, "review: Listen button is wired (no crash; a toast if no voice is ready)", async () => {
      await click("#sd-listen");
      await sleep(600);
      return { ok: !(await evaluate(`!!document.querySelector(".fc-error")`)), detail: (await evaluate(`document.querySelector(".toast")?.textContent || "(no toast)"`)) };
    });
    await step(size, "review: no sideways scroll", () => noSideways("review"));
    await step(size, "review: Done returns to the deck, due count dropped", async () => {
      await click(".sd-bar button", "Done");
      await waitFor(`document.querySelector(".sd-list")`, "deck");
      const t = await evaluate(`document.querySelector(".sd-stats")?.textContent || ""`);
      const due = +(t.match(/(\d+) due/) || [])[1];
      return { ok: due === nSave - 5, detail: t }; // five graded: the Again card comes back in 10 minutes, the rest are scheduled days ahead
    });

    // Quiz.
    await step(size, "quiz: answer every question with the 1-4 keys; score is shown", async () => {
      await click(".sd-actions button", "Quick quiz");
      await waitFor(`document.querySelector(".sd-opt")`, "first question");
      await shot("quiz");
      const total = +(await evaluate(`document.querySelector(".sd-stage .small")?.textContent`)).match(/of (\d+)/)[1];
      if (total < 5 || total > 10) return { ok: false, detail: "questions: " + total };
      for (let i = 0; i < total; i++) {
        await waitFor(`document.querySelector(".sd-opt:not([aria-disabled=true])")`, "question " + (i + 1));
        await press(i % 2 ? "1" : "2");
        await waitFor(`document.querySelector(".sd-opt.right")`, "feedback");
        await press("Enter");
      }
      const txt = await waitFor(`document.querySelector(".sd-score")?.textContent`, "score");
      return { ok: new RegExp(`/ ${total}$`).test(txt), detail: txt };
    });
    await step(size, "quiz: missed cards are due again", async () => {
      const t = await evaluate(`document.querySelector(".sd-done p")?.textContent || ""`);
      const missed = /(\d+) cards? you missed/.exec(t);
      const dueNow = await evaluate(`import(${M("flash.js")}).then(async (m) => (await m.getDeck(${JSON.stringify(bookId)})).cards.filter((c) => c.due <= Date.now()).length)`);
      return { ok: !!missed ? dueNow >= +missed[1] : /got them all/.test(t), detail: `${t} (due now: ${dueNow})` };
    });
    await step(size, "quiz: no sideways scroll", () => noSideways("quiz"));
    await click(".sd-done button", "Back to the deck");

    // Export.
    await step(size, "export: CSV has a BOM and one front,back row per card", async () => {
      await evaluate(`window.__blob = null; const o = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { window.__blob = b; return o(b); }; true`);
      await waitFor(`document.querySelector(".sd-list")`, "deck");
      await click(".sd-actions button", "Export");
      await waitFor(`[...document.querySelectorAll(".menu [role=menuitem]")].some((b) => /CSV/.test(b.textContent))`, "export menu");
      await click(`.menu [role=menuitem]`, "Download CSV");
      const csv = await waitFor(`window.__blob ? window.__blob.text() : null`, "csv blob");
      const bom = await evaluate(`window.__blob.arrayBuffer().then((b) => [...new Uint8Array(b).slice(0, 3)].join())`); // Blob.text() drops the BOM, so look at the bytes
      const lines = csv.replace(/^\ufeff/, "").split("\r\n").filter(Boolean);
      return { ok: bom === "239,187,191" && lines.length >= nSave && /EDITED FRONT/.test(csv), detail: `${lines.length} lines for ${nSave} cards; first: ${lines[0].slice(0, 60)}` };
    });
    await step(size, "export: Study Mix link and FreeNotes route", async () => {
      const href = await evaluate(`document.querySelector("a.studymix-link")?.getAttribute("href")`);
      const notes = await evaluate(`import(${M("../core/intents.js")}).then((m) => m.routes.notesImport({ kind: "text", title: "t", text: "x", source: "s", from: "books" }))`);
      return { ok: href === "../FreeMusic/#/studymix?book=" + encodeURIComponent(bookId) && /^#\/import\?d=/.test(notes), detail: href };
    });
    await step(size, "deck page: no sideways scroll", () => noSideways("deck"));
    await shot("deck");

    // Reader highlight -> card, and the home screen's due box.
    await step(size, "reader highlight becomes a card in one call", async () => {
      const r = await evaluate(`import(${M("flash.js")}).then(async (m) => { const before = (await m.getDeck(${JSON.stringify(bookId)})).cards.length; await m.cardFromReaderHighlight(${JSON.stringify(bookId)}, { text: "Vacuoles are storage compartments that hold water, food and waste inside plant cells.", ch: 0, chTitle: "The Cell" }); return [before, (await m.getDeck(${JSON.stringify(bookId)})).cards.length]; })`);
      return { ok: r[1] === r[0] + 1, detail: r.join(" -> ") };
    });
    await step(size, "home: Study box with the due count", async () => {
      await evaluate(`location.hash = "#/library"; true`);
      await evaluate(`location.hash = "#/"; true`);
      const t = await waitFor(`document.querySelector(".sd-home .btn")?.textContent`, "study box");
      const due = await evaluate(`import(${M("flash.js")}).then(async (m) => (await m.dueSummary())[0].due)`);
      await shot("home");
      return { ok: new RegExp(String(due)).test(t) && due > 0, detail: t };
    });
    await step(size, "decks list and review link", async () => {
      await evaluate(`location.hash = "#/study"; true`);
      await waitFor(`document.querySelector(".sd-deck .sd-due")`, "deck row");
      return { ok: true };
    });
    await step(size, "no console errors or CSP violations", async () => ({ ok: !pg.errors.length && !pg.violations.length, detail: [...pg.errors, ...pg.violations].slice(0, 3).join(" | ") }));
  } catch (e) { record(size, "run", false, String(e.message || e).split("\n")[0]); }
  await pg.close();
}

for (const s of runSizes) await runSize(s);
clearTimeout(watchdog);
let failed = 0;
for (const r of results) { if (!r.ok) failed++; console.log(`${r.ok ? "PASS" : "FAIL"} [${r.size}] ${r.name}${r.detail ? " - " + r.detail : ""}`); }
console.log(`\n${results.length - failed}/${results.length} checks passed`);
await shutdown(failed ? 1 : 0);
