// Run JavaScript code blocks (opt-in). The code runs in a sandboxed iframe
// (sandbox="allow-scripts", no allow-same-origin → an opaque origin with no
// access to FreeNotes, its storage or cookies) under a strict Content Security
// Policy (no network: connect-src 'none'), inside a Web Worker so an endless
// loop can't freeze the app. It's stopped after 5 seconds. console.log output
// and the last value are shown under the block.
import { h, dialog, toast } from "../core/core.js";
import { prefs } from "./store.js";

export const RUNNABLE = new Set(["js", "javascript", "mjs"]);
const TIMEOUT = 5000;

// The page inside the sandbox: starts a worker from a blob and relays its messages.
const HOST = (code) => `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; connect-src 'none'">
<script>
const code = ${JSON.stringify(code).replace(/</g, "\\u003c")};
const send = (m) => parent.postMessage(Object.assign({ fnRun: 1 }, m), "*");
const W = \`
const fmt = (v, d = 0) => { try {
  if (typeof v === "string") return d ? JSON.stringify(v) : v;
  if (typeof v === "function") return "ƒ " + (v.name || "anonymous") + "()";
  if (typeof v === "undefined") return "undefined";
  if (typeof v === "bigint") return v + "n";
  if (v instanceof Error) return v.name + ": " + v.message;
  if (typeof v === "object" && v !== null) { if (d > 2) return Array.isArray(v) ? "[…]" : "{…}"; return JSON.stringify(v, (k, x) => typeof x === "bigint" ? x + "n" : typeof x === "function" ? "ƒ" : x, 0)?.slice(0, 4000) ?? String(v); }
  return String(v);
} catch { return String(v); } };
const out = (kind, args) => postMessage({ kind, text: args.map((a) => fmt(a)).join(" ") });
self.console = { log: (...a) => out("log", a), info: (...a) => out("log", a), debug: (...a) => out("log", a), warn: (...a) => out("warn", a), error: (...a) => out("error", a), table: (a) => out("log", [a]), clear() {} };
self.fetch = self.XMLHttpRequest = self.WebSocket = self.importScripts = undefined;
onmessage = async (e) => {
  try {
    const AsyncFunction = (async () => {}).constructor;
    let r;
    try { r = (0, eval)(e.data); } catch (err) { if (err instanceof SyntaxError && /await/.test(e.data)) r = await new AsyncFunction(e.data)(); else throw err; }
    if (r && typeof r.then === "function") r = await r;
    postMessage({ kind: "done", text: r === undefined ? "" : fmt(r, 1) });
  } catch (err) { postMessage({ kind: "error", text: (err && err.name ? err.name + ": " : "") + (err && err.message || String(err)) }); postMessage({ kind: "done", text: "" }); }
};\`;
try {
  const w = new Worker(URL.createObjectURL(new Blob([W], { type: "text/javascript" })));
  w.onmessage = (e) => send(e.data);
  w.onerror = (e) => { send({ kind: "error", text: e.message || "Error" }); send({ kind: "done", text: "" }); e.preventDefault(); };
  w.postMessage(code);
} catch (err) { send({ kind: "error", text: "Couldn't start the sandbox: " + err.message }); send({ kind: "done", text: "" }); }
<\/script>`;

// Run code; resolves with [{ kind: log|warn|error|result, text }] (and timedOut).
export function runSandboxed(code, { onLine, timeout = TIMEOUT } = {}) {
  return new Promise((resolve) => {
    const lines = [];
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.setAttribute("aria-hidden", "true");
    frame.setAttribute("tabindex", "-1");
    frame.style.cssText = "position:absolute;width:0;height:0;border:0;visibility:hidden";
    let finished = false;
    const finish = (timedOut = false) => {
      if (finished) return;
      finished = true;
      removeEventListener("message", onMsg);
      clearTimeout(timer);
      frame.remove(); // destroys the sandbox and its worker
      resolve({ lines, timedOut });
    };
    const onMsg = (e) => {
      if (e.source !== frame.contentWindow || !e.data || e.data.fnRun !== 1) return;
      const { kind, text } = e.data;
      if (kind === "done") { if (text) { lines.push({ kind: "result", text: String(text) }); onLine && onLine(lines[lines.length - 1]); } finish(); return; }
      if (lines.length < 500) { const l = { kind: ["log", "warn", "error"].includes(kind) ? kind : "log", text: String(text).slice(0, 4000) }; lines.push(l); onLine && onLine(l); }
    };
    addEventListener("message", onMsg);
    const timer = setTimeout(() => { lines.push({ kind: "error", text: `Stopped after ${timeout / 1000} seconds.` }); finish(true); }, timeout);
    frame.srcdoc = HOST(String(code));
    document.body.append(frame);
  });
}

async function allowRunning() {
  if (prefs.get("runCode", false)) return true;
  const v = await dialog({ title: "Run code in notes?", body: h("div.stack",
    h("p", "FreeNotes can run JavaScript code blocks and show what they print."),
    h("p.small.muted", "Code runs in a locked-down sandbox: it can't see your notes, storage or cookies, can't use the network, and stops after 5 seconds. Only run code you trust — for example code you wrote yourself."),
    h("p.small.muted", "You can turn this off again in Settings → FreeNotes.")),
    actions: [{ label: "Not now", value: null }, { label: "Allow running code", primary: true, value: "yes" }] });
  if (v !== "yes") return false;
  prefs.set("runCode", true);
  return true;
}

// Add a ▶ Run button to a rendered ```js block.
export function addRunButton(cb, codeEl) {
  if (cb.querySelector(".code-run")) return;
  const out = h("div.code-out", { role: "log", "aria-live": "polite", hidden: true });
  const run = h("button.code-run", { type: "button", title: "Run this code in a sandbox", "aria-label": "Run code" }, "▶ Run");
  run.addEventListener("click", async (e) => {
    e.preventDefault(); e.stopPropagation();
    if (!(await allowRunning())) return;
    run.disabled = true; run.textContent = "Running…";
    out.hidden = false; out.replaceChildren();
    const t0 = performance.now();
    const r = await runSandboxed(codeEl.textContent, { onLine: (l) => out.append(h("div.out-" + l.kind, (l.kind === "result" ? "← " : "") + l.text)) });
    if (!r.lines.length) out.append(h("div.out-muted", "(no output)"));
    out.append(h("div.out-muted.small", `${r.timedOut ? "stopped" : "finished"} in ${Math.round(performance.now() - t0)} ms`));
    run.disabled = false; run.textContent = "▶ Run";
  });
  cb.insertBefore(run, cb.querySelector("pre"));
  cb.append(out);
}
export const runCodeAllowed = () => !!prefs.get("runCode", false);
export function setRunCode(v) { prefs.set("runCode", !!v); toast(v ? "Code blocks can run (in a sandbox)." : "Running code is off."); }
