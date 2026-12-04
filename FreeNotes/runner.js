// Run JavaScript code blocks (opt-in). The code runs in runner.html, a static
// page of FreeNotes loaded in an <iframe sandbox="allow-scripts"> (no
// allow-same-origin → an opaque origin with no access to FreeNotes, its storage
// or cookies) under its own strict Content Security Policy (no network:
// connect-src 'none'), inside a Web Worker so an endless loop can't freeze the
// app. It's stopped after 5 seconds. console.log output and the last value are
// shown under the block.
//
// Security round 2:
//  - the sandbox is a real page (runner.html + sandbox.js) that gets the code
//    through postMessage; it used to be a srcdoc string with an inline script,
//    which FreeNotes' own CSP (script-src 'self', no 'unsafe-inline') blocks;
//  - "allow running code" is kept on this device only (trust.js), outside the
//    settings that backups carry: a restored backup can't switch it on, so the
//    app always asks here first.
import { h, dialog, toast } from "../core/core.js";
import { runCodeAllowed as allowedHere, setRunCodeAllowed } from "./trust.js";

export const RUNNABLE = new Set(["js", "javascript", "mjs"]);
const TIMEOUT = 5000;
const START_TIMEOUT = 10000; // the sandbox page itself must load (offline: from the cache)
export const RUNNER_URL = "runner.html";

// Run code; resolves with { lines: [{ kind: log|warn|error|result, text }], timedOut }.
export function runSandboxed(code, { onLine, timeout = TIMEOUT } = {}) {
  return new Promise((resolve) => {
    const lines = [];
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.setAttribute("aria-hidden", "true");
    frame.setAttribute("tabindex", "-1");
    frame.setAttribute("title", "Code sandbox");
    frame.setAttribute("referrerpolicy", "no-referrer");
    frame.style.cssText = "position:absolute;width:0;height:0;border:0;visibility:hidden";
    let finished = false, timer = null;
    const finish = (timedOut = false) => {
      if (finished) return;
      finished = true;
      removeEventListener("message", onMsg);
      clearTimeout(timer);
      frame.remove(); // destroys the sandbox and its worker
      resolve({ lines, timedOut });
    };
    const push = (kind, text) => { if (lines.length < 500) { const l = { kind, text: String(text).slice(0, 4000) }; lines.push(l); onLine && onLine(l); } };
    const onMsg = (e) => {
      if (e.source !== frame.contentWindow || !e.data || e.data.fnRun !== 1) return;
      const { kind, text } = e.data;
      if (kind === "ready") {
        // The page is up: send the code (its origin is opaque, so "*" is the only target) and start the clock.
        clearTimeout(timer);
        frame.contentWindow.postMessage({ fnRun: 1, code: String(code) }, "*");
        timer = setTimeout(() => { push("error", `Stopped after ${timeout / 1000} seconds.`); finish(true); }, timeout);
        return;
      }
      if (kind === "done") { if (text) push("result", text); finish(); return; }
      push(["log", "warn", "error"].includes(kind) ? kind : "log", text);
    };
    addEventListener("message", onMsg);
    timer = setTimeout(() => { push("error", "The code sandbox didn't start. Reload FreeNotes and try again."); finish(true); }, START_TIMEOUT);
    frame.src = new URL(RUNNER_URL, import.meta.url).href;
    document.body.append(frame);
  });
}

async function allowRunning() {
  if (allowedHere()) return true;
  const v = await dialog({ title: "Run code in notes?", body: h("div.stack",
    h("p", "FreeNotes can run JavaScript code blocks and show what they print."),
    h("p.small.muted", "Code runs in a locked-down sandbox: it can't see your notes, storage or cookies, can't use the network, and stops after 5 seconds. Only run code you trust — for example code you wrote yourself."),
    h("p.small.muted", "This choice is kept on this device only (backups don't carry it). You can turn it off again in Settings → FreeNotes.")),
    actions: [{ label: "Not now", value: null }, { label: "Allow running code", primary: true, value: "yes" }] });
  if (v !== "yes") return false;
  setRunCodeAllowed(true);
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
export const runCodeAllowed = () => allowedHere();
// Turning it ON from a command or the settings still asks first (round 2).
export async function setRunCode(v) {
  if (v) { if (!allowedHere() && !(await allowRunning())) return false; toast("Code blocks can run (in a sandbox)."); return true; }
  setRunCodeAllowed(false); toast("Running code is off.");
  return false;
}
