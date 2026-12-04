// Developer tools: JSON, encoders, hashes, UUIDs, passwords, JWT, regex,
// colours, gradients, cron, timestamps, QR codes and the barcode scanner.
import { h, toast, downloadBlob, debounce, haptic, device, pickFiles } from "../../core/core.js";
import { md5, md5Stream } from "../lib/md5.js";
import * as T from "../lib/text.js";
import { password as genPassword, passphrase, pin, strength, uuid4, uuid7, nanoid } from "../lib/secrets.js";
import * as C from "../lib/color.js";
import { explainCron, nextRuns, parseCron } from "../lib/cron.js";
import { encodeQR, toSVG, wifiPayload, vcardPayload } from "../lib/qr.js";
import { offThread, superseded } from "../lib/guard.js";
import { btn, field, input, num, textarea, select, seg, toggle, range, kv, kvList, fmtN, copyText, copyBtn, shareRow, errorBox, card, emptyNote, ic, readBytes, dropZone } from "../ui.js";

const fromInput = (ctx, key, def = "") => (ctx.input && ctx.input.text != null ? ctx.input.text : ctx.pref(key, def));
export const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

/* ================================================================== JSON */
export function json(ctx) {
  const src = textarea({ rows: 14, value: fromInput(ctx, "text", '{"name":"FreeTools","free":true,"tools":["json","qr","pdf"],"version":1}'), "aria-label": "JSON input", class: "input ta mono" });
  const out = textarea({ rows: 14, readonly: true, "aria-label": "Result", class: "input ta mono" });
  const err = errorBox(), info = h("div.small.muted");
  let indent = ctx.pref("indent", "2"), sortKeys = false;
  const sortDeep = (v) => Array.isArray(v) ? v.map(sortDeep) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortDeep(v[k])])) : v;
  const parse = () => {
    ctx.setPref("text", src.value.length < 200000 ? src.value : "");
    if (!src.value.trim()) { err.show(""); info.textContent = ""; out.value = ""; return undefined; }
    try { const v = JSON.parse(src.value); err.show(""); return v; }
    catch (e) {
      const m = /position (\d+)/.exec(e.message) || /column (\d+)/.exec(e.message);
      let where = "";
      if (m && /position/.test(m[0])) { const pos = +m[1], before = src.value.slice(0, pos); where = ` (line ${before.split("\n").length}, column ${pos - before.lastIndexOf("\n")})`; }
      err.show("Not valid JSON: " + e.message.replace(/^JSON\.parse: /, "") + where);
      info.textContent = ""; return undefined;
    }
  };
  const describe = (v) => {
    let keys = 0, depth = 0;
    const walk = (x, d) => { depth = Math.max(depth, d); if (x && typeof x === "object") for (const k in x) { keys++; walk(x[k], d + 1); } };
    walk(v, 0);
    info.textContent = `Valid ✓ · ${Array.isArray(v) ? `array of ${v.length}` : typeof v} · ${keys} keys/items · depth ${depth} · ${fmtN(new TextEncoder().encode(out.value).length)} bytes`;
  };
  const format = () => { let v = parse(); if (v === undefined) return; if (sortKeys) v = sortDeep(v); out.value = JSON.stringify(v, null, indent === "tab" ? "\t" : Number(indent)); describe(v); };
  const minify = () => { let v = parse(); if (v === undefined) return; if (sortKeys) v = sortDeep(v); out.value = JSON.stringify(v); describe(v); };
  src.oninput = debounce(format, 250);
  format();
  return h("div.stack",
    h("div.row.wrap", btn("check", "Format", format, "primary"), btn("remove", "Minify", minify, "ghost"),
      select([["2", "2 spaces"], ["4", "4 spaces"], ["tab", "Tabs"]], indent, (v) => { indent = v; ctx.setPref("indent", v); format(); }, { style: "max-width:130px", "aria-label": "Indent" }),
      toggle("Sort keys", sortKeys, (v) => { sortKeys = v; format(); }),
      btn("upload", "Open file", async () => { const [f] = await pickFiles({ accept: ".json,application/json,text/plain", multiple: false }); if (f) { src.value = await f.text(); format(); } }, "ghost sm")),
    err, h("div.grid2", src, out), info,
    h("div.row.wrap", copyBtn(() => out.value, "Copy result"), btn("download", "Download", () => downloadBlob(new Blob([out.value], { type: "application/json" }), "data.json"), "ghost sm"), btn("sort", "Use result as input", () => { src.value = out.value; format(); }, "ghost sm")));
}

/* ======================================================== encode / decode */
const CODECS = {
  base64: ["Base64", (s) => T.b64encode(s), (s) => T.b64decode(s)],
  base64url: ["Base64URL", (s) => T.b64encode(s, { url: true }), (s) => T.b64decode(s)],
  url: ["URL component", (s) => encodeURIComponent(s), (s) => decodeURIComponent(s.replace(/\+/g, " "))],
  uri: ["Full URL", (s) => encodeURI(s), (s) => decodeURI(s)],
  html: ["HTML entities", (s) => T.htmlEncode(s), (s) => T.htmlDecode(s)],
  htmlall: ["HTML (all non-ASCII)", (s) => T.htmlEncode(s, true), (s) => T.htmlDecode(s)],
  unicode: ["\\u escapes", (s) => [...s].map((c) => { const cp = c.codePointAt(0); return cp < 128 && cp >= 32 ? c : cp > 0xffff ? `\\u{${cp.toString(16)}}` : "\\u" + cp.toString(16).padStart(4, "0"); }).join(""),
    (s) => s.replace(/\\u\{([0-9a-f]+)\}|\\u([0-9a-f]{4})|\\x([0-9a-f]{2})|\\n|\\t/gi, (m, a, b, c) => m === "\\n" ? "\n" : m === "\\t" ? "\t" : String.fromCodePoint(parseInt(a || b || c, 16)))],
  hex: ["Hex (UTF-8)", T.hexEncode, T.hexDecode],
  binary: ["Binary (UTF-8)", T.binEncode, T.binDecode],
  rot13: ["ROT13", T.rot13, T.rot13],
};
export function encode(ctx) {
  let codec = ctx.pref("codec", "base64");
  const plain = textarea({ rows: 8, value: fromInput(ctx, "plain", "Hello, world! ✓"), "aria-label": "Plain text" });
  const coded = textarea({ rows: 8, "aria-label": "Encoded text", class: "input ta mono" });
  const err = errorBox();
  const enc = () => { try { coded.value = CODECS[codec][1](plain.value); err.show(""); ctx.setPref("plain", plain.value.slice(0, 50000)); } catch (e) { err.show("Can't encode: " + e.message); } };
  const dec = () => { try { plain.value = CODECS[codec][2](coded.value.trim()); err.show(""); } catch (e) { err.show("That isn't valid " + CODECS[codec][0] + ": " + e.message); } };
  plain.oninput = enc; coded.oninput = dec;
  enc();
  return h("div.stack",
    h("div.chips.wrap-chips", Object.entries(CODECS).map(([id, c]) => h("button.chip" + (id === codec ? ".on" : ""), { type: "button", onclick: (e) => { codec = id; ctx.setPref("codec", id); e.currentTarget.parentNode.querySelectorAll(".chip").forEach((x) => x.classList.toggle("on", x === e.currentTarget)); enc(); } }, c[0]))),
    h("div.grid2", field("Text", plain), field("Encoded", coded)), err,
    h("div.row.wrap", copyBtn(() => coded.value, "Copy encoded"), copyBtn(() => plain.value, "Copy text"),
      btn("upload", "File → data URI", async () => {
        const [f] = await pickFiles({ multiple: false });
        if (!f) return;
        if (f.size > 20e6) { toast("That file is too big for a data URI (over 20 MB)."); return; }
        coded.value = `data:${f.type || "application/octet-stream"};base64,` + T.b64encode(await readBytes(f)); plain.value = `(${f.name}, ${fmtN(f.size)} bytes)`; err.show("");
      }, "ghost sm")));
}

/* ================================================================== hash */
const ALGOS = [["MD5", null], ["SHA-1", "SHA-1"], ["SHA-256", "SHA-256"], ["SHA-384", "SHA-384"], ["SHA-512", "SHA-512"]];
export function hash(ctx) {
  const ta = textarea({ rows: 6, value: fromInput(ctx, "text", ""), placeholder: "Text to hash", "aria-label": "Text" });
  const key = input({ placeholder: "HMAC secret key (optional)", "aria-label": "HMAC key", type: "password" });
  let upper = false, b64 = false;
  const rows = h("div.kvs");
  const run = debounce(async () => {
    const data = new TextEncoder().encode(ta.value);
    const outFmt = (buf) => { const x = b64 ? T.b64encode(new Uint8Array(buf)) : hex(buf); return upper && !b64 ? x.toUpperCase() : x; };
    const res = [];
    for (const [name, algo] of ALGOS) {
      let v;
      try {
        if (key.value) {
          if (!algo) { res.push(kv("HMAC-MD5", "(not available)", { mono: true, copy: false })); continue; }
          const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key.value), { name: "HMAC", hash: algo }, false, ["sign"]);
          v = outFmt(await crypto.subtle.sign("HMAC", k, data));
          res.push(kv("HMAC-" + name, v, { mono: true }));
        } else {
          v = algo ? outFmt(await crypto.subtle.digest(algo, data)) : (b64 ? T.b64encode(new Uint8Array(md5(data).match(/../g).map((x) => parseInt(x, 16)))) : upper ? md5(data).toUpperCase() : md5(data));
          res.push(kv(name, v, { mono: true }));
        }
      } catch (e) { res.push(kv(name, "Needs a secure (https) page", { copy: false })); }
    }
    rows.replaceChildren(...res);
  }, 120);
  ta.oninput = key.oninput = run;
  run();
  return h("div.stack", ta, key, h("div.row.wrap", toggle("Uppercase", upper, (v) => { upper = v; run(); }), toggle("Base64 output", b64, (v) => { b64 = v; run(); })), rows,
    h("p.small.muted", "Tap a hash to copy it. MD5 and SHA-1 are fine for checksums but broken for security; use SHA-256 or better."));
}

/* ================================================================== UUID */
export function uuid(ctx) {
  let kind = ctx.pref("kind", "v4"), upper = false, hyphens = true;
  const count = num({ value: "5", "aria-label": "How many", style: "max-width:90px" });
  const out = textarea({ rows: 8, readonly: true, class: "input ta mono", "aria-label": "Generated IDs" });
  const gen = () => {
    const n = Math.max(1, Math.min(1000, parseInt(count.value) || 1));
    out.value = Array.from({ length: n }, () => { let v = kind === "v7" ? uuid7() : kind === "nano" ? nanoid() : uuid4(); if (kind !== "nano") { if (!hyphens) v = v.replace(/-/g, ""); if (upper) v = v.toUpperCase(); } return v; }).join("\n");
    ctx.setPref("kind", kind);
  };
  count.oninput = gen;
  gen();
  return h("div.stack",
    h("div.row.wrap", seg([["v4", "UUID v4 (random)"], ["v7", "UUID v7 (time-ordered)"], ["nano", "NanoID"]], kind, (k) => { kind = k; gen(); }, "Type"), count),
    h("div.row.wrap", toggle("Uppercase", upper, (v) => { upper = v; gen(); }), toggle("Hyphens", hyphens, (v) => { hyphens = v; gen(); })),
    out, h("div.row.wrap", btn("shuffle", "Generate", gen, "primary"), copyBtn(() => out.value, "Copy all"), copyBtn(() => out.value.split("\n")[0], "Copy first")));
}

/* ============================================================== passwords */
export function password(ctx) {
  let mode = ctx.pref("mode", "password");
  const o = ctx.pref("opts", { length: 20, lower: true, upper: true, digits: true, symbols: true, avoidAmbiguous: false, words: 5, sep: "-", pinLen: 6 });
  const out = h("div.pw-out.mono", { "aria-live": "polite" });
  const meter = h("div.meter", h("span"));
  const meterText = h("div.small.muted");
  const optsBox = h("div.stack");
  let current = "";
  const gen = () => {
    ctx.setPref("opts", o); ctx.setPref("mode", mode);
    try {
      const r = mode === "password" ? genPassword(o) : mode === "passphrase" ? passphrase({ words: o.words, sep: o.sep, capitalize: true, number: true }) : pin(o.pinLen);
      current = r.value; out.textContent = r.value;
      const s = strength(r.value), bits = Math.round(mode === "password" || mode === "pin" ? r.entropy : r.entropy);
      showMeter(Math.min(4, bits < 28 ? 0 : bits < 36 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4), `${bits} bits of randomness · ${["Very weak", "Weak", "Fair", "Strong", "Very strong"][bits < 28 ? 0 : bits < 36 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4]} · would take ${(s && strengthTime(bits))} to guess`);
    } catch (e) { out.textContent = e.message; }
  };
  const strengthTime = (bits) => { const sec = Math.pow(2, bits) / 2 / 1e10; if (sec < 1) return "under a second"; const yrs = sec / 31557600; return yrs > 1e9 ? "billions of years" : yrs > 1 ? `${fmtN(Math.round(yrs))} years` : sec > 86400 ? `${Math.round(sec / 86400)} days` : `${Math.round(sec)} seconds`; };
  const showMeter = (score, text) => { meter.dataset.score = score; meter.firstChild.style.width = (score + 1) * 20 + "%"; meterText.textContent = text; };
  const renderOpts = () => {
    if (mode === "password") optsBox.replaceChildren(
      field(`Length: ${o.length}`, range(6, 64, 1, o.length, (v) => { o.length = v; optsBox.querySelector(".field span").textContent = `Length: ${v}`; gen(); }, "Length")),
      h("div.row.wrap", ...[["lower", "a-z"], ["upper", "A-Z"], ["digits", "0-9"], ["symbols", "!@#"]].map(([k, l]) => toggle(l, o[k], (v) => { o[k] = v; gen(); }))),
      toggle("Avoid look-alikes (I l 1 O 0)", o.avoidAmbiguous, (v) => { o.avoidAmbiguous = v; gen(); }));
    else if (mode === "passphrase") optsBox.replaceChildren(
      field(`Words: ${o.words}`, range(3, 10, 1, o.words, (v) => { o.words = v; optsBox.querySelector(".field span").textContent = `Words: ${v}`; gen(); }, "Words")),
      field("Separator", select([["-", "Dash -"], [" ", "Space"], [".", "Dot ."], ["_", "Underscore _"], ["", "None"]], o.sep, (v) => { o.sep = v; gen(); })));
    else optsBox.replaceChildren(field(`Digits: ${o.pinLen}`, range(4, 12, 1, o.pinLen, (v) => { o.pinLen = v; optsBox.querySelector(".field span").textContent = `Digits: ${v}`; gen(); }, "Digits")));
  };
  // Check your own password (never stored).
  const mine = input({ type: "password", placeholder: "Type a password to check", "aria-label": "Password to check", autocomplete: "off" });
  const mineMeter = h("div.meter", h("span")), mineText = h("div.small.muted"), tips = h("ul.small.tips");
  mine.oninput = () => {
    const s = strength(mine.value);
    mineMeter.dataset.score = s.score; mineMeter.firstChild.style.width = mine.value ? (s.score + 1) * 20 + "%" : "0";
    mineText.textContent = mine.value ? `${s.label} · about ${Math.round(s.bits)} bits · cracked in ${s.crack} by a fast offline attack` : "";
    tips.replaceChildren(...s.tips.map((t) => h("li", t)));
  };
  renderOpts(); gen();
  return h("div.stack.narrow",
    seg([["password", "Password"], ["passphrase", "Passphrase"], ["pin", "PIN"]], mode, (m) => { mode = m; renderOpts(); gen(); }, "Type"),
    out, meter, meterText,
    h("div.row.wrap", btn("shuffle", "Generate", () => { gen(); haptic("tap"); }, "primary"), copyBtn(() => current, "Copy", "")),
    optsBox,
    card(h("h3", "How strong is my password?"), h("div.row", mine, h("button.btn.ghost.sm", { type: "button", onclick: (e) => { mine.type = mine.type === "password" ? "text" : "password"; e.currentTarget.textContent = mine.type === "password" ? "Show" : "Hide"; } }, "Show")),
      mineMeter, mineText, tips, h("p.small.muted", "Checked on your device only; nothing is sent or saved.")));
}

/* =================================================================== JWT */
export function jwt(ctx) {
  const ta = textarea({ rows: 5, value: fromInput(ctx, "x", ""), placeholder: "Paste a JWT (eyJ…)", "aria-label": "JWT", class: "input ta mono" });
  const out = h("div.stack");
  const run = () => {
    const t = ta.value.trim();
    if (!t) { out.replaceChildren(emptyNote("Paste a token to decode it. It isn't sent anywhere.")); return; }
    try {
      const d = T.decodeJWT(t);
      const status = d.expired === true ? h("div.err", `Expired ${d.times.exp.toLocaleString()}`) : d.notYet ? h("div.err", `Not valid until ${d.times.nbf.toLocaleString()}`) : d.expired === false ? h("p.good", `Valid until ${d.times.exp.toLocaleString()}`) : null;
      out.replaceChildren(status,
        card(h("h3", "Header"), h("pre.code", JSON.stringify(d.header, null, 2))),
        card(h("h3", "Payload"), h("pre.code", JSON.stringify(d.payload, null, 2))),
        Object.keys(d.times).length ? kvList(Object.entries(d.times).map(([k, v]) => kv({ iat: "Issued at (iat)", nbf: "Not before (nbf)", exp: "Expires (exp)", auth_time: "Authenticated (auth_time)" }[k], v.toLocaleString()))) : null,
        h("p.small.muted", `Algorithm ${d.header.alg || "?"}. The signature (${d.signature.length} chars) isn't checked here: that needs the issuer's key.`),
        h("div.row.wrap", copyBtn(() => JSON.stringify(d.payload, null, 2), "Copy payload")));
    } catch (e) { out.replaceChildren(h("div.err", e.message)); }
  };
  ta.oninput = run; run();
  return h("div.stack", ta, out);
}

/* ================================================================= regex */
export function regex(ctx) {
  const pat = input({ value: ctx.pref("pat", "(\\w+)@(\\w+\\.\\w+)"), class: "input mono", "aria-label": "Pattern", placeholder: "Pattern" });
  const flags = input({ value: ctx.pref("flags", "g"), class: "input mono", "aria-label": "Flags", style: "max-width:90px" });
  const text = textarea({ rows: 7, value: ctx.pref("text", "Write to ada@example.com or grace@navy.mil today."), "aria-label": "Test text" });
  const rep = input({ value: ctx.pref("rep", ""), placeholder: "Replacement (optional): $1, $<name>", "aria-label": "Replacement", class: "input mono" });
  const view = h("div.preview.mono"), matches = h("div.list.matches"), err = errorBox(), info = h("div.small.muted"), repOut = h("div.preview.mono");
  // Matching runs in a worker that is stopped after 1.5 s, so a pattern that backtracks catastrophically
  // (like (a+)+$ on a long line, perhaps from a shared link) can't freeze the page.
  let found = [];
  const run = async () => {
    ctx.setPref("pat", pat.value); ctx.setPref("flags", flags.value); ctx.setPref("text", text.value.slice(0, 20000)); ctx.setPref("rep", rep.value);
    try { new RegExp(pat.value, flags.value.includes("g") ? flags.value : flags.value + "g"); err.show(""); }
    catch (e) { err.show(e.message); view.textContent = text.value; matches.replaceChildren(); found = []; return; }
    const t = text.value;
    if (!pat.value) { view.textContent = t; matches.replaceChildren(); info.textContent = "0 matches"; repOut.textContent = ""; repOut.hidden = !rep.value; found = []; return; }
    let r;
    try { r = await offThread("./guard.js", "regexScan", [pat.value, flags.value, t, { max: 1001, rep: rep.value || null }], { key: "dev-regex" }); }
    catch (e) { if (superseded(e)) return; err.show(e.message); view.textContent = t; matches.replaceChildren(); info.textContent = ""; repOut.textContent = ""; found = []; return; }
    let html = "", last = 0;
    const rows = [];
    for (const { i, m, g } of r.matches) {
      html += T.escHTML(t.slice(last, i)) + `<mark>${T.escHTML(m[0]) || "<i>∅</i>"}</mark>`;
      last = i + m[0].length;
      rows.push(h("div.item", h("div.meta", h("div.title.mono", m[0] || "(empty)"), h("div.sub", `index ${i}` + (m.length > 1 ? " · " + m.slice(1).map((x, k) => `$${k + 1}=${x ?? "∅"}`).join(" ") : "") + (g ? " · " + Object.entries(g).map(([k, v]) => `${k}=${v}`).join(" ") : "")))));
    }
    view.innerHTML = html + T.escHTML(t.slice(last));
    matches.replaceChildren(...rows);
    found = r.matches.map((x) => x.m[0]);
    info.textContent = `${rows.length}${r.more ? "+" : ""} match${rows.length === 1 ? "" : "es"}`;
    repOut.textContent = r.replaced ?? "";
    repOut.hidden = !rep.value;
  };
  for (const i of [pat, flags, text, rep]) i.oninput = run;
  run();
  return h("div.stack",
    h("div.row.regex-row", h("span.mono.muted", "/"), pat, h("span.mono.muted", "/"), flags),
    err, field("Test text", text), info, view, matches,
    h("div.row.wrap", copyBtn(() => found.slice(0, 1000).join("\n"), "Copy matches"), copyBtn(() => repOut.textContent, "Copy replaced text")),
    field("Replace with", rep), repOut,
    h("details.card", h("summary", "Cheat sheet"), h("div.cheat.mono.small", ...[[".", "any character"], ["\\d \\w \\s", "digit, word char, space"], ["\\D \\W \\S", "not digit / word / space"], ["[abc] [^abc]", "one of / none of"], ["a* a+ a?", "0+, 1+, 0 or 1"], ["a{2,5}", "2 to 5 times"], ["^ $", "start / end (m: of line)"], ["\\b", "word boundary"], ["(x) (?:x)", "group / non-capturing"], ["(?<name>x)", "named group"], ["x|y", "x or y"], ["(?=x) (?!x)", "followed / not followed by"], ["flags", "g all · i ignore case · m multiline · s dot matches newline · u unicode"]].map(([a, b]) => h("div", h("b", a), " ", b)))));
}

/* ================================================================ colours */
export function color(ctx) {
  let cur = C.parseColor(fromInput(ctx, "c", "#5b6b7f")) || C.parseColor("#5b6b7f");
  const picker = h("input.color-in", { type: "color", "aria-label": "Pick a colour" });
  const text = input({ "aria-label": "Colour in any format", class: "input mono", placeholder: "#hex, rgb(), hsl(), oklch() or a name" });
  const swatch = h("div.swatch-big");
  const rows = h("div.kvs"), pal = h("div.palette");
  const fg = input({ value: ctx.pref("fg", "#ffffff"), class: "input mono", "aria-label": "Text colour" }), bg = input({ value: ctx.pref("bg", "#5b6b7f"), class: "input mono", "aria-label": "Background colour" });
  const fgP = h("input.color-in", { type: "color", "aria-label": "Pick the text colour" }), bgP = h("input.color-in", { type: "color", "aria-label": "Pick the background colour" });
  const ratio = h("div.ratio"), badges = h("div.row.wrap"), sample = h("div.contrast-sample", h("div.cs-big", "Large text 24px"), h("div", "Normal body text should be easy to read."));
  const set = (c, from) => {
    cur = c; ctx.setPref("c", C.toHex(c));
    const f = C.formats(c);
    if (from !== "text") text.value = f.hex;
    picker.value = C.toHex({ ...c, a: 1 });
    swatch.style.background = f.hex;
    swatch.style.color = C.contrast(c, { r: 255, g: 255, b: 255 }) > 4.5 ? "#fff" : "#000";
    swatch.textContent = f.hex;
    rows.replaceChildren(...Object.entries(f).map(([k, v]) => kv(k.toUpperCase(), v, { mono: true })));
    pal.replaceChildren(...C.palette(c, 9).map((x) => h("button.pal", { type: "button", style: { background: x }, title: x, "aria-label": x, onclick: () => set(C.parseColor(x)) })));
  };
  text.oninput = () => { const c = C.parseColor(text.value); if (c) set(c, "text"); };
  picker.oninput = () => set(C.parseColor(picker.value));
  const contrastRun = () => {
    const a = C.parseColor(fg.value), b = C.parseColor(bg.value);
    if (!a || !b) { ratio.textContent = "—"; return; }
    ctx.setPref("fg", fg.value); ctx.setPref("bg", bg.value);
    fgP.value = C.toHex({ ...a, a: 1 }); bgP.value = C.toHex({ ...b, a: 1 });
    const r = C.contrast(a, b), w = C.wcag(r);
    ratio.textContent = r.toFixed(2) + " : 1";
    sample.style.color = C.toHex(a); sample.style.background = C.toHex(b);
    const badge = (ok, l) => h("span.wcag" + (ok ? ".ok" : ".no"), (ok ? "✓ " : "✗ ") + l);
    badges.replaceChildren(badge(w.aaNormal, "AA text"), badge(w.aaLarge, "AA large"), badge(w.aaaNormal, "AAA text"), badge(w.aaaLarge, "AAA large"), badge(w.ui, "UI parts"));
  };
  fg.oninput = bg.oninput = contrastRun;
  fgP.oninput = () => { fg.value = fgP.value; contrastRun(); };
  bgP.oninput = () => { bg.value = bgP.value; contrastRun(); };
  set(cur); contrastRun();
  return h("div.stack",
    h("div.color-top", swatch, h("div.stack.grow", h("div.row", picker, text),
      "EyeDropper" in window ? btn("place", "Pick from screen", async () => { try { const r = await new window.EyeDropper().open(); set(C.parseColor(r.sRGBHex)); } catch {} }, "ghost sm") : null)),
    rows, h("h3", "Tints & shades"), pal,
    card(h("h3", "Contrast checker (WCAG)"),
      h("div.grid2", field("Text", h("div.row", fgP, fg)), field("Background", h("div.row", bgP, bg))),
      h("div.row.wrap", ratio, btn("sort", "Swap", () => { [fg.value, bg.value] = [bg.value, fg.value]; contrastRun(); }, "ghost sm"), btn("check", "Use picked colour as background", () => { bg.value = C.toHex(cur); contrastRun(); }, "ghost sm")),
      badges, sample));
}

/* ============================================================== gradients */
export function gradient(ctx) {
  const st = ctx.pref("g", { type: "linear", angle: 135, stops: [{ c: "#5b6b7f", p: 0 }, { c: "#2f6fed", p: 50 }, { c: "#c026d3", p: 100 }] });
  const preview = h("div.grad-preview"), code = h("pre.code.mono"), stopsEl = h("div.stack");
  const css = () => {
    const stops = st.stops.slice().sort((a, b) => a.p - b.p).map((s) => `${s.c} ${s.p}%`).join(", ");
    return st.type === "linear" ? `linear-gradient(${st.angle}deg, ${stops})` : st.type === "radial" ? `radial-gradient(circle at center, ${stops})` : `conic-gradient(from ${st.angle}deg at center, ${stops})`;
  };
  const render = () => { ctx.setPref("g", st); const c = css(); preview.style.background = c; code.textContent = `background: ${c};`; };
  const renderStops = () => {
    stopsEl.replaceChildren(...st.stops.map((s, i) => {
      const ci = h("input.color-in", { type: "color", value: s.c, "aria-label": `Stop ${i + 1} colour`, oninput: () => { s.c = ci.value; render(); } });
      return h("div.row.stop-row", ci, range(0, 100, 1, s.p, (v) => { s.p = v; render(); }, `Stop ${i + 1} position`),
        st.stops.length > 2 ? h("button.icon-btn.sm", { type: "button", "aria-label": "Remove stop", html: '<svg viewBox="0 0 24 24"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>', onclick: () => { st.stops.splice(i, 1); renderStops(); render(); } }) : null);
    }));
  };
  const randomize = () => { const n = 2 + Math.floor(Math.random() * 2), h0 = Math.random() * 360; st.stops = Array.from({ length: n }, (_, i) => ({ c: C.toHex(C.oklchToRgb(0.65 + Math.random() * 0.15, 0.15, (h0 + i * (60 + Math.random() * 60)) % 360)), p: Math.round((i / (n - 1)) * 100) })); st.angle = Math.round(Math.random() * 360); renderStops(); render(); angleIn.value = st.angle; };
  const angleIn = range(0, 360, 1, st.angle, (v) => { st.angle = v; render(); }, "Angle");
  renderStops(); render();
  return h("div.stack", preview,
    h("div.row.wrap", seg([["linear", "Linear"], ["radial", "Radial"], ["conic", "Conic"]], st.type, (t) => { st.type = t; render(); }, "Type"), btn("shuffle", "Random", randomize, "ghost sm")),
    field("Angle", angleIn), h("h3", "Colour stops"), stopsEl,
    btn("add", "Add stop", () => { st.stops.push({ c: "#ffffff", p: 50 }); renderStops(); render(); }, "ghost sm"),
    code, copyBtn(() => code.textContent, "Copy CSS", "primary"));
}

/* ================================================================== cron */
export function cron(ctx) {
  const inp = input({ value: ctx.pref("expr", "30 9 * * 1-5"), class: "input mono big-input", "aria-label": "Cron expression" });
  const out = h("div.cron-out"), runs = h("div.list"), fields = h("div.cron-fields"), err = errorBox();
  const run = () => {
    ctx.setPref("expr", inp.value);
    try {
      out.textContent = explainCron(inp.value); err.show("");
      const p = parseCron(inp.value);
      fields.replaceChildren(...["Minute", "Hour", "Day", "Month", "Weekday"].map((l, i) => h("div.cf", h("div.mono.cf-v", p.parts[i]), h("div.small.muted", l))));
      const next = nextRuns(inp.value, 8);
      if (!next.length) { runs.replaceChildren(emptyNote("This never runs: no date matches every field (for example 30 February).")); return; }
      runs.replaceChildren(...next.map((d) => h("div.item", h("div.meta", h("div.title", d.toLocaleString(undefined, { weekday: "short", year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })), h("div.sub", relTime(d))))));
    } catch (e) { err.show(e.message); out.textContent = ""; runs.replaceChildren(); }
  };
  inp.oninput = run; run();
  const presets = [["Every minute", "* * * * *"], ["Every 5 minutes", "*/5 * * * *"], ["Hourly", "0 * * * *"], ["Daily at midnight", "0 0 * * *"], ["Weekdays 9:00", "0 9 * * 1-5"], ["Sundays 3:30", "30 3 * * 0"], ["1st of month", "0 0 1 * *"], ["Last day of month", "0 18 L * *"], ["Every quarter", "0 0 1 */3 *"]];
  return h("div.stack", inp, err, out, h("div.row.wrap", copyBtn(() => inp.value, "Copy expression"), copyBtn(() => out.textContent, "Copy explanation")), fields,
    h("div.chips.wrap-chips", presets.map(([l, e]) => h("button.chip", { type: "button", onclick: () => { inp.value = e; run(); } }, l))),
    h("h3", "Next runs (your time)"), runs, cronBuilder(inp, run));
}
// Visual builder: each field is every / every N / specific values / a range.
function cronBuilder(inp, run) {
  const MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], DN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const F = [["Minute", 0, 59], ["Hour", 0, 23], ["Day of month", 1, 31], ["Month", 1, 12, MN], ["Weekday", 0, 6, DN]];
  const st = F.map(([, lo]) => ({ mode: "every", step: 5, vals: new Set([lo]), from: lo, to: lo }));
  const label = (f, v) => (f[3] ? f[3][v - f[1]] : String(v));
  const expr = () => st.map((x, i) => {
    const [, lo, hi] = F[i];
    if (x.mode === "step") return `*/${Math.max(1, Math.min(hi, x.step | 0))}`;
    if (x.mode === "list") return x.vals.size ? [...x.vals].sort((a, b) => a - b).join(",") : String(lo);
    if (x.mode === "range") return `${Math.min(x.from, x.to)}-${Math.max(x.from, x.to)}`;
    return "*";
  }).join(" ");
  const apply = () => { inp.value = expr(); run(); };
  const rows = F.map((f, i) => {
    const x = st[i], ctl = h("div.cronb-ctl");
    const opts = Array.from({ length: f[2] - f[1] + 1 }, (_, k) => [f[1] + k, label(f, f[1] + k)]);
    const draw = () => {
      if (x.mode === "step") ctl.replaceChildren(h("span.small", "every"), num({ value: String(x.step), "aria-label": `${f[0]} step`, style: "max-width:80px", oninput: (e) => { x.step = parseInt(e.target.value) || 1; apply(); } }), h("span.small", f[0].toLowerCase() + "s"));
      else if (x.mode === "list") ctl.replaceChildren(h("div.chips.wrap-chips.cronb-chips", opts.map(([v, l]) => h("button.chip" + (x.vals.has(v) ? ".on" : ""), { type: "button", "aria-pressed": String(x.vals.has(v)), onclick: (e) => { x.vals.has(v) ? x.vals.delete(v) : x.vals.add(v); e.currentTarget.classList.toggle("on", x.vals.has(v)); e.currentTarget.setAttribute("aria-pressed", String(x.vals.has(v))); apply(); } }, l))));
      else if (x.mode === "range") ctl.replaceChildren(select(opts, x.from, (v) => { x.from = +v; apply(); }, { "aria-label": `${f[0]} from`, style: "max-width:110px" }), h("span.small", "to"), select(opts, x.to, (v) => { x.to = +v; apply(); }, { "aria-label": `${f[0]} to`, style: "max-width:110px" }));
      else ctl.replaceChildren(h("span.small.muted", "any " + f[0].toLowerCase()));
    };
    draw();
    return h("div.cronb-row", h("b.cronb-l", f[0]), select([["every", "Every"], ["step", "Every N"], ["list", "Specific"], ["range", "Range"]], x.mode, (v) => { x.mode = v; draw(); apply(); }, { "aria-label": `${f[0]} mode`, style: "max-width:130px" }), ctl);
  });
  return h("details.card.cronb", h("summary", "Builder"), h("p.small.muted", "Pick each field; the expression above updates as you go."), ...rows);
}
function relTime(d) {
  const s = (d - Date.now()) / 1000, rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (Math.abs(s) < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (Math.abs(s) < 86400) return rtf.format(Math.round(s / 3600), "hour");
  return rtf.format(Math.round(s / 86400), "day");
}

/* ============================================================= timestamps */
export function timestamp(ctx) {
  const nowS = h("div.digits.ts-now"), nowMs = h("div.mono.small.muted");
  const inp = input({ value: fromInput(ctx, "ts", String(Math.floor(Date.now() / 1000))), class: "input mono big-input", "aria-label": "Timestamp", inputmode: "numeric" });
  const out = h("div.kvs"), err = errorBox();
  const tzs = (() => { try { return Intl.supportedValuesOf("timeZone"); } catch { return ["UTC"]; } })();
  let tz = ctx.pref("tz", Intl.DateTimeFormat().resolvedOptions().timeZone);
  try { new Intl.DateTimeFormat(undefined, { timeZone: tz }); } catch { tz = "UTC"; } // a saved zone this browser doesn't know
  const dt = input({ type: "datetime-local", step: "1", "aria-label": "Date and time" });
  const dtOut = h("div.kvs");
  const show = () => {
    ctx.setPref("ts", inp.value);
    const s = inp.value.trim();
    // Seconds, milliseconds or microseconds are told apart by size (see parseTimestamp).
    const ms = T.parseTimestamp(s);
    if (!Number.isFinite(ms)) { err.show("Type a Unix time (seconds or milliseconds) or a date like 2026-12-31T12:00Z."); out.replaceChildren(); return; }
    err.show("");
    const d = new Date(ms);
    out.replaceChildren(
      kv("Your time", d.toLocaleString(undefined, { dateStyle: "full", timeStyle: "long" }), { big: true }),
      kv(tz, d.toLocaleString(undefined, { timeZone: tz, dateStyle: "full", timeStyle: "long" })),
      kv("UTC", d.toUTCString()), kv("ISO 8601", d.toISOString(), { mono: true }),
      kv("Seconds", String(Math.floor(ms / 1000)), { mono: true }), kv("Milliseconds", String(Math.round(ms)), { mono: true }), kv("Relative", relTime(d)));
  };
  const fromDate = () => {
    const ms = dt.value ? new Date(dt.value).getTime() : NaN;
    if (!Number.isFinite(ms)) { dtOut.replaceChildren(); return; }
    dtOut.replaceChildren(kv("Unix seconds", String(Math.floor(ms / 1000)), { mono: true }), kv("Milliseconds", String(ms), { mono: true }), kv("ISO 8601 (UTC)", new Date(ms).toISOString(), { mono: true }));
  };
  inp.oninput = show; dt.oninput = fromDate;
  ctx.every(250, () => { const n = Date.now(); nowS.textContent = String(Math.floor(n / 1000)); nowMs.textContent = n + " ms"; });
  show();
  return h("div.stack",
    card(h("div.small.muted", "Unix time now"), nowS, nowMs, h("div.row.wrap", copyBtn(() => nowS.textContent, "Copy seconds"), btn("check", "Convert now", () => { inp.value = nowS.textContent; show(); }, "ghost sm"))),
    field("Timestamp or date", inp), err,
    field("Also show in", select(tzs.map((z) => [z, z.replace(/_/g, " ")]), tz, (v) => { tz = v; ctx.setPref("tz", v); show(); })),
    out, card(h("h3", "Date → timestamp"), dt, dtOut));
}

/* ==================================================================== QR */
export function qr(ctx) {
  let kind = ctx.pref("kind", "text");
  const st = ctx.pref("st", { ecl: "M", dark: "#000000", light: "#ffffff", size: 1024, margin: 4 });
  if (ctx.input?.text) kind = "text";
  const formBox = h("div.stack");
  const canvas = h("canvas.qr-canvas", { "aria-label": "QR code" });
  const info = h("div.small.muted"), err = errorBox();
  let payload = "", code = null;
  const v = ctx.pref("v", {});
  const fld = (k, label, attrs = {}) => { const i = (attrs.rows ? textarea : input)({ value: v[k] ?? attrs.value ?? "", "aria-label": label, ...attrs, oninput: () => { v[k] = i.value; ctx.setPref("v", v); make(); } }); return field(label, i); };
  const forms = {
    text: () => [fld("text", "Text or link", { rows: 4, placeholder: "https://… or any text", value: ctx.input?.text || "https://a-hackers-guide.github.io/FreeCore/FreeTools/" })],
    wifi: () => [fld("ssid", "Network name (SSID)"), fld("pass", "Password", { type: "text" }), field("Security", select([["WPA", "WPA/WPA2/WPA3"], ["WEP", "WEP"], ["nopass", "None (open)"]], v.sec || "WPA", (x) => { v.sec = x; ctx.setPref("v", v); make(); })),
      toggle("Hidden network", !!v.hidden, (x) => { v.hidden = x; ctx.setPref("v", v); make(); })],
    vcard: () => [h("div.grid2", fld("first", "First name"), fld("last", "Last name"), fld("phone", "Phone", { type: "tel" }), fld("email", "Email", { type: "email" }), fld("org", "Company"), fld("title", "Job title"), fld("url", "Website"), fld("address", "Address"))],
    email: () => [fld("to", "To", { type: "email" }), fld("subject", "Subject"), fld("body", "Message", { rows: 3 })],
    sms: () => [fld("sms", "Phone number", { type: "tel" }), fld("smsbody", "Message", { rows: 3 })],
    phone: () => [fld("tel", "Phone number", { type: "tel" })],
  };
  const build = () => {
    if (kind === "text") return v.text ?? (ctx.input?.text || "https://a-hackers-guide.github.io/FreeCore/FreeTools/");
    if (kind === "wifi") return v.ssid ? wifiPayload({ ssid: v.ssid, password: v.pass || "", security: v.sec || "WPA", hidden: !!v.hidden }) : "";
    if (kind === "vcard") return v.first || v.last || v.phone || v.email ? vcardPayload(v) : "";
    if (kind === "email") return v.to ? `mailto:${v.to}${v.subject || v.body ? "?" + new URLSearchParams(Object.entries({ subject: v.subject || "", body: v.body || "" }).filter(([, x]) => x)).toString().replace(/\+/g, "%20") : ""}` : "";
    if (kind === "sms") return v.sms ? `SMSTO:${v.sms}:${v.smsbody || ""}` : "";
    if (kind === "phone") return v.tel ? `tel:${v.tel.replace(/[^\d+]/g, "")}` : "";
    return "";
  };
  function make() {
    payload = build();
    if (!payload) { code = null; canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height); info.textContent = "Fill in the fields to make a code."; err.show(""); return; }
    try { code = encodeQR(payload, { ecl: st.ecl }); err.show(""); }
    catch (e) { code = null; err.show(e.message); canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height); info.textContent = ""; return; }
    draw(canvas, 8);
    info.textContent = `Version ${code.version} · ${code.size}×${code.size} modules · error correction ${code.ecl} · ${new TextEncoder().encode(payload).length} bytes`;
  }
  function draw(cv, scale) {
    const n = code.size + st.margin * 2;
    cv.width = cv.height = n * scale;
    const g = cv.getContext("2d");
    g.fillStyle = st.light; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = st.dark;
    for (let y = 0; y < code.size; y++) for (let x = 0; x < code.size; x++) if (code.get(x, y)) g.fillRect((x + st.margin) * scale, (y + st.margin) * scale, scale, scale);
  }
  const pngBlob = () => new Promise((res) => { if (!code) return res(null); const c = document.createElement("canvas"); draw(c, Math.max(1, Math.round(st.size / (code.size + st.margin * 2)))); c.toBlob(res, "image/png"); });
  const renderForm = () => { ctx.setPref("kind", kind); formBox.replaceChildren(...forms[kind]()); make(); };
  const saveSt = () => { ctx.setPref("st", st); make(); };
  renderForm();
  return h("div.qr-layout",
    h("div.stack",
      seg([["text", "Text / link"], ["wifi", "Wi-Fi"], ["vcard", "Contact"], ["email", "Email"], ["sms", "SMS"], ["phone", "Phone"]], kind, (k) => { kind = k; renderForm(); }, "Type"),
      formBox,
      h("details.card", h("summary", "Style"),
        h("div.grid2",
          field("Error correction", select([["L", "Low (7%)"], ["M", "Medium (15%)"], ["Q", "High (25%)"], ["H", "Highest (30%)"]], st.ecl, (x) => { st.ecl = x; saveSt(); })),
          field("PNG size", select([[512, "512 px"], [1024, "1024 px"], [2048, "2048 px"]], st.size, (x) => { st.size = Number(x); saveSt(); })),
          field("Dots", h("input.color-in", { type: "color", value: st.dark, oninput: (e) => { st.dark = e.target.value; saveSt(); } })),
          field("Background", h("input.color-in", { type: "color", value: st.light, oninput: (e) => { st.light = e.target.value; saveSt(); } })),
          field("Quiet zone", select([[2, "Small"], [4, "Standard"], [6, "Large"]], st.margin, (x) => { st.margin = Number(x); saveSt(); }))),
        h("p.small.muted", "Keep dark dots on a light background for the most reliable scanning."))),
    h("div.stack.qr-side",
      h("div.qr-box", canvas), info, err,
      h("div.row.wrap",
        btn("download", "PNG", async () => { const b = await pngBlob(); if (b) downloadBlob(b, "qr-code.png"); }, "primary"),
        btn("download", "SVG", () => code && downloadBlob(new Blob([toSVG(code, { border: st.margin, dark: st.dark, light: st.light })], { type: "image/svg+xml" }), "qr-code.svg"), "ghost"),
        navigator.canShare ? btn("share", "Share", async () => { const b = await pngBlob(); if (!b) return; const f = new File([b], "qr-code.png", { type: "image/png" }); try { if (navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: "QR code" }); else await navigator.share({ text: payload }); } catch {} }, "ghost") : null,
        copyBtn(() => payload, "Copy text"))));
}

/* ========================================================= QR / barcode scan */
export async function scan(ctx) {
  const supported = "BarcodeDetector" in window;
  const results = h("div.list.scan-results");
  const status = h("div.small.muted");
  const video = h("video.scan-video", { playsinline: true, muted: true, autoplay: true });
  const frame = h("div.scan-frame", { hidden: true }, video, h("div.scan-box"));
  let detector = null, stream = null, timer = null;
  const seen = new Set();
  if (supported) {
    try { const fmts = await window.BarcodeDetector.getSupportedFormats(); detector = new window.BarcodeDetector({ formats: fmts.length ? fmts : ["qr_code"] }); status.textContent = "Reads: " + fmts.map((f) => f.replace(/_/g, " ")).join(", "); }
    catch { detector = null; }
  }
  const addResult = (code) => {
    const v = code.rawValue;
    if (seen.has(v)) return;
    seen.add(v); haptic("success");
    const isUrl = /^https?:\/\//i.test(v), wifi = /^WIFI:/i.exec(v);
    const extra = wifi ? h("div.sub", "Wi-Fi " + (/S:((?:\\.|[^;])*)/.exec(v)?.[1] || "") + (/P:((?:\\.|[^;])*)/.test(v) ? " · password: " + /P:((?:\\.|[^;])*)/.exec(v)[1].replace(/\\(.)/g, "$1") : "")) : null;
    results.prepend(h("div.item", h("div.meta", h("div.title", { style: "white-space:normal;word-break:break-all" }, v), h("div.sub", code.format.replace(/_/g, " ")), extra),
      copyBtn(v, "Copy"), isUrl ? h("a.btn.ghost.sm", { href: v, target: "_blank", rel: "noopener noreferrer" }, "Open") : null));
  };
  const stop = () => { clearInterval(timer); timer = null; if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; frame.hidden = true; camBtn.replaceChildren(ic("photo"), "Scan with camera"); };
  const start = async () => {
    if (stream) return stop();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } }, audio: false });
      video.srcObject = stream; frame.hidden = false; await video.play().catch(() => {});
      camBtn.replaceChildren(ic("stop"), "Stop camera");
      timer = setInterval(async () => { if (video.readyState < 2) return; try { (await detector.detect(video)).forEach(addResult); } catch {} }, 300);
    } catch (e) { stop(); toast(e.name === "NotAllowedError" ? "Camera permission was denied." : "Couldn't open the camera."); }
  };
  const camBtn = btn("photo", "Scan with camera", start, "primary");
  ctx.cleanup(stop);
  const fromFiles = async (files) => {
    for (const f of files) {
      try { const bmp = await createImageBitmap(f); const r = await detector.detect(bmp); if (!r.length) toast(`No code found in ${f.name}.`); r.forEach(addResult); }
      catch { toast(`Couldn't read ${f.name}.`); }
    }
  };
  if (!detector) {
    return h("div.stack.narrow", h("div.card", h("h3", "This browser can't read barcodes yet"),
      h("p", "Scanning uses the browser's built-in barcode detector. Only some browsers have it so far, mostly on phones, tablets and laptops with built-in cameras; many desktop browsers don't yet."),
      h("p.muted.small", "Tip: most phone cameras scan QR codes directly in the camera app. To make a code, use the QR code generator."),
      h("a.btn.primary", { href: "#/qr" }, "Open QR code generator")));
  }
  return h("div.stack.narrow", h("div.row.wrap", camBtn), frame, dropZone({ accept: "image/*", onFiles: fromFiles, label: "Scan a picture", hint: "or drop a photo or screenshot of a code" }), status, results);
}
