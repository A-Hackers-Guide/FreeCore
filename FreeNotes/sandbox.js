// The code runner's sandbox page (runner.html), security round 2.
//
// runner.html is a static page of FreeNotes loaded in an <iframe
// sandbox="allow-scripts"> (no allow-same-origin): it runs in an opaque origin
// with no access to FreeNotes, its storage or cookies. Its own Content Security
// Policy allows only this script, blob: workers and eval (to show the value of
// the last expression), and no network at all (connect-src 'none'; a blob
// worker inherits the page's policy). The code arrives once through
// postMessage from the parent; it runs in a Web Worker so an endless loop
// can't freeze anything, and the parent removes the frame (and with it the
// worker) after the time limit. Output goes back to the parent with
// postMessage: { fnRun: 1, kind: "log" | "warn" | "error" | "done", text }.
//
// Before this round the page was a srcdoc string with an inline <script>, which
// a page-wide CSP without 'unsafe-inline' would have blocked (a srcdoc frame
// inherits the parent's policy).
(function () {
  "use strict";
  var WORKER = [
    "const fmt = (v, d = 0) => { try {",
    "  if (typeof v === 'string') return d ? JSON.stringify(v) : v;",
    "  if (typeof v === 'function') return 'ƒ ' + (v.name || 'anonymous') + '()';",
    "  if (typeof v === 'undefined') return 'undefined';",
    "  if (typeof v === 'bigint') return v + 'n';",
    "  if (v instanceof Error) return v.name + ': ' + v.message;",
    "  if (typeof v === 'object' && v !== null) { if (d > 2) return Array.isArray(v) ? '[…]' : '{…}'; return JSON.stringify(v, (k, x) => typeof x === 'bigint' ? x + 'n' : typeof x === 'function' ? 'ƒ' : x, 0)?.slice(0, 4000) ?? String(v); }",
    "  return String(v);",
    "} catch { return String(v); } };",
    "const out = (kind, args) => postMessage({ kind, text: args.map((a) => fmt(a)).join(' ') });",
    "self.console = { log: (...a) => out('log', a), info: (...a) => out('log', a), debug: (...a) => out('log', a), warn: (...a) => out('warn', a), error: (...a) => out('error', a), table: (a) => out('log', [a]), clear() {} };",
    "self.fetch = self.XMLHttpRequest = self.WebSocket = self.importScripts = self.EventSource = undefined;",
    "onmessage = async (e) => {",
    "  onmessage = null;",
    "  try {",
    "    const AsyncFunction = (async () => {}).constructor;",
    "    let r;",
    "    try { r = (0, eval)(e.data); } catch (err) { if (err instanceof SyntaxError && /await/.test(e.data)) r = await new AsyncFunction(e.data)(); else throw err; }",
    "    if (r && typeof r.then === 'function') r = await r;",
    "    postMessage({ kind: 'done', text: r === undefined ? '' : fmt(r, 1) });",
    "  } catch (err) { postMessage({ kind: 'error', text: (err && err.name ? err.name + ': ' : '') + (err && err.message || String(err)) }); postMessage({ kind: 'done', text: '' }); }",
    "};",
  ].join("\n");

  var send = function (m) {
    var o = { fnRun: 1 };
    for (var k in m) if (Object.prototype.hasOwnProperty.call(m, k)) o[k] = m[k];
    parent.postMessage(o, "*"); // the parent checks that the message comes from this frame
  };
  var started = false;
  addEventListener("message", function (e) {
    // Only the page that embeds this frame, only once, only a string of code.
    if (started || e.source !== parent || !e.data || e.data.fnRun !== 1 || typeof e.data.code !== "string") return;
    started = true;
    try {
      var url = URL.createObjectURL(new Blob([WORKER], { type: "text/javascript" }));
      var w = new Worker(url);
      w.onmessage = function (ev) { send(ev.data); };
      w.onerror = function (ev) { send({ kind: "error", text: ev.message || "Error" }); send({ kind: "done", text: "" }); ev.preventDefault(); };
      w.postMessage(e.data.code);
    } catch (err) {
      send({ kind: "error", text: "Couldn't start the sandbox: " + (err && err.message) });
      send({ kind: "done", text: "" });
    }
  });
  send({ kind: "ready" });
})();
