// The HTML playground's preview page (playground.html), CSP round.
//
// playground.html is a static page of FreeTools loaded in an <iframe
// sandbox="allow-scripts allow-modals"> (no allow-same-origin): it runs in an
// opaque origin with no access to FreeTools, its storage or cookies. The user's
// HTML, CSS and JavaScript arrive once through postMessage from the tool
// (tools/code.js); this script then writes them as the frame's document, so the
// code runs like a normal page (inline scripts, on* attributes,
// DOMContentLoaded / load all work). The page's own Content Security Policy
// allows inline script and eval (it is the user's own code, sealed in the
// sandbox) but no network at all: connect-src 'none', and images, media and
// fonts only from data: / blob:.
//
// Before this round the preview was a srcdoc string with an inline <script>;
// a srcdoc frame inherits the page's CSP, so FreeTools' policy
// (script-src 'self') would have stopped it.
//
// Messages to the parent: { __fc: token, kind: "ready" | "log" | "info" |
// "warn" | "error" | "debug" | "done", args: [string] }. "done" comes after the
// user's scripts have run; if it never comes (an endless loop) the tool removes
// the frame after a few seconds.
(function () {
  "use strict";
  var token = null;
  var str = function (x) {
    try { return typeof x === "string" ? x : x instanceof Error ? String(x) : x === undefined ? "undefined" : typeof x === "function" ? "ƒ " + (x.name || "anonymous") + "()" : JSON.stringify(x); }
    catch (e) { return String(x); }
  };
  var send = function (kind, args) {
    try { parent.postMessage({ __fc: token, kind: kind, args: [].map.call(args || [], str) }, "*"); } catch (e) {}
  };
  var off = 0; // lines before the JavaScript tab in the written document

  // Called from the written document's <head>: document.open() clears every
  // listener on the window, so the error hooks are added again from inside it.
  window.__fcHook = function () {
    addEventListener("error", function (e) {
      // The loop guard's own error was already reported by __fcLoop (it comes from this file,
      // which to the sandbox's opaque origin is cross-origin, so the browser hides it as "Script error.").
      if (tripped && /^Script error\.?$/.test(e.message || "")) return;
      var n = e.lineno || 0;
      send("error", [(e.message || "Error") + (n ? " (line " + (n > off ? n - off : n) + ")" : "")]);
    });
    addEventListener("unhandledrejection", function (e) {
      send("error", ["Unhandled promise rejection: " + ((e.reason && e.reason.message) || e.reason)]);
    });
  };
  window.__fcDone = function () { send("done", []); };

  // Loop guard. A sandboxed frame usually shares the page's thread (browsers only
  // sometimes give it its own process), so an endless loop would freeze FreeTools
  // too and the tool's own time limit could never fire. Every while / for / do
  // loop condition in the JavaScript tab is therefore wrapped as
  // "__fcLoop() && (condition)" (see protectLoops below; no newlines are added, so
  // error line numbers stay right). __fcLoop() throws once one synchronous run of
  // code has been looping for LOOP_MS; the clock restarts after each task.
  var LOOP_MS = 3000, loopT0 = 0, tripped = false;
  window.__fcLoop = function () {
    var now = Date.now();
    if (!loopT0) { loopT0 = now; Promise.resolve().then(function () { loopT0 = 0; setTimeout(function () { tripped = false; }, 0); }); return true; }
    if (now - loopT0 > LOOP_MS) {
      var msg = "Stopped after " + LOOP_MS / 1000 + " seconds: a loop didn't finish (an endless loop?)";
      if (!tripped) { tripped = true; send("error", [msg]); }
      throw new Error(msg);
    }
    return true;
  };

  var started = false;
  addEventListener("message", function (e) {
    // Only the page that embeds this frame, only once, only strings.
    var d = e.data;
    if (started || e.source !== parent || !d || d.__fcRun !== 1 || typeof d.token !== "string" ||
      typeof d.html !== "string" || typeof d.css !== "string" || typeof d.js !== "string") return;
    started = true;
    token = d.token;
    ["log", "info", "warn", "error", "debug"].forEach(function (k) {
      var o = console[k];
      console[k] = function () { send(k, arguments); if (o) o.apply(console, arguments); };
    });
    var head = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      "<script>__fcHook()<\/script><style>" + d.css.replace(/<\/style/gi, "<\\/style") + "</style></head><body>" + d.html + "<script>";
    off = (head.match(/\n/g) || []).length;
    var doc = head + protectLoops(d.js).replace(/<\/script/gi, "<\\/script") + "<\/script><script>__fcDone()<\/script></body></html>";
    document.open();
    document.write(doc);
    document.close();
  });
  // A small JavaScript tokenizer: just enough to tell code from strings, template
  // literals, comments and regular expressions, so only real loop keywords are touched.
  var KW_BEFORE_RE = /^(return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else|yield|await)$/;
  function lex(src) {
    var toks = [], i = 0, n = src.length, braces = [];
    var regexOK = function () {
      var p = toks[toks.length - 1];
      if (!p) return true;
      if (p.k === "id") return KW_BEFORE_RE.test(p.v);
      if (p.k !== "p") return false;
      return !/^[)\]}]$/.test(p.v);
    };
    var chunk = function () { // inside a template literal: up to the closing ` or the next ${
      while (i < n) {
        var c = src[i];
        if (c === "\\") { i += 2; continue; }
        if (c === "`") { i++; return false; }
        if (c === "$" && src[i + 1] === "{") { i += 2; braces.push("t"); return true; }
        i++;
      }
      return false;
    };
    while (i < n) {
      var c = src[i], s = i;
      if (/\s/.test(c)) { i++; continue; }
      if (c === "/" && src[i + 1] === "/") { while (i < n && src[i] !== "\n") i++; continue; }
      if (c === "/" && src[i + 1] === "*") { var e = src.indexOf("*/", i + 2); i = e < 0 ? n : e + 2; continue; }
      if (c === '"' || c === "'") { i++; while (i < n && src[i] !== c && src[i] !== "\n") { if (src[i] === "\\") i++; i++; } i++; toks.push({ k: "s", s: s, e: i }); continue; }
      if (c === "`" || (c === "}" && braces[braces.length - 1] === "t")) {
        if (c === "}") braces.pop();
        i++;
        var open = chunk();
        toks.push(open ? { k: "p", v: "${", s: s, e: i } : { k: c === "}" ? "tc" : "s", s: s, e: i });
        continue;
      }
      if (c === "{") braces.push("b");
      else if (c === "}") braces.pop();
      if (c === "/" && regexOK()) {
        i++;
        var cls = false;
        while (i < n && src[i] !== "\n") {
          var d = src[i];
          if (d === "\\") { i += 2; continue; }
          if (d === "[") cls = true; else if (d === "]") cls = false; else if (d === "/" && !cls) break;
          i++;
        }
        i++;
        while (i < n && /[a-z]/i.test(src[i])) i++;
        toks.push({ k: "r", s: s, e: i });
        continue;
      }
      if (/[A-Za-z_$\u0080-\uffff]/.test(c)) { while (i < n && /[\w$\u0080-\uffff]/.test(src[i])) i++; toks.push({ k: "id", v: src.slice(s, i), s: s, e: i }); continue; }
      if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] || ""))) { i++; while (i < n && /[\w.]/.test(src[i])) i++; toks.push({ k: "n", s: s, e: i }); continue; }
      toks.push({ k: "p", v: c, s: s, e: i + 1 });
      i++;
    }
    return toks;
  }
  function protectLoops(src) {
    var t, ins = [];
    try { t = lex(src); } catch (e) { return src; }
    for (var j = 0; j < t.length; j++) {
      var k = t[j];
      if (k.k !== "id" || (k.v !== "while" && k.v !== "for")) continue;
      if (j > 0 && t[j - 1].k === "p" && (t[j - 1].v === "." || t[j - 1].v === "?")) continue; // obj.while, obj?.for
      var o = j + 1;
      if (k.v === "for" && t[o] && t[o].k === "id" && t[o].v === "await") o++;
      if (!t[o] || t[o].k !== "p" || t[o].v !== "(") continue;
      var depth = 0, semis = [], close = -1;
      for (var m = o; m < t.length; m++) {
        var tk = t[m], v = tk.k === "p" ? tk.v : "";
        if (v === "(" || v === "[" || v === "{" || v === "${") depth++;
        else if (v === ")" || v === "]" || v === "}" || tk.k === "tc") { depth--; if (depth === 0) { close = m; break; } }
        else if (v === ";" && depth === 1) semis.push(m);
      }
      if (close < 0 || t[close].v !== ")") continue;
      if (k.v === "while") ins.push([t[o].e, "__fcLoop() && ("], [t[close].s, ")"]);
      else if (semis.length === 2) {
        var a = semis[0], b = semis[1];
        if (b === a + 1) ins.push([t[a].e, " __fcLoop() "]);
        else ins.push([t[a].e, " __fcLoop() && ("], [t[b].s, ")"]);
      }
      // for...in / for...of walk a finite list (almost always): left alone.
    }
    ins.sort(function (x, y) { return y[0] - x[0]; });
    for (var q = 0; q < ins.length; q++) src = src.slice(0, ins[q][0]) + ins[q][1] + src.slice(ins[q][0]);
    return src;
  }
  window.__fcProtectLoops = protectLoops; // exposed for tests

  // Ask for the code once this page has finished loading (document.open() must
  // not interrupt the page's own parsing).
  addEventListener("load", function () { send("ready", []); });
})();
