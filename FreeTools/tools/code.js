// Code & data tools: recipe chain, YAML ⇄ JSON, XML, SQL, CSS/JS/HTML
// formatting, HTML playground, string escaper, JSON diff, JSON Schema
// validator, JWT signer and SVG optimiser. All processing stays on the device.
import { h, toast, downloadBlob, debounce, pickFiles, dialog, promptDialog, confirmDialog, device } from "../../core/core.js";
import { OPS, runRecipe, defaultArgs, STARTERS, validRecipe } from "../lib/recipe.js";
import { parseYAMLAll, stringifyYAML } from "../lib/yaml.js";
import { parseXML, serializeXML, xmlToJSON } from "../lib/xml.js";
import { formatSQL, minifySQL, minifyCSS, beautifyCSS, minifyJS, beautifyJS, beautifyHTML, minifyHTML } from "../lib/codefmt.js";
import { FORMATS as ESC, escapeAs, unescapeAs, slugify } from "../lib/escape.js";
import { diffJSON, toPatch, pointer, dotPath, validateSchema, generateSchema } from "../lib/jsontools.js";
import { signJWT, verifyJWT, secretBytes, decodeParts, ALGS } from "../lib/jwt.js";
import { optimizeSVG } from "../lib/svgo.js";
import { offThread, superseded } from "../lib/guard.js";
import { btn, field, input, num, textarea, select, seg, toggle, range, kv, kvList, fmtN, copyText, copyBtn, shareRow, errorBox, card, emptyNote, ic, dropZone } from "../ui.js";

const fromInput = (ctx, key, def = "") => (ctx.input && ctx.input.text != null ? ctx.input.text : ctx.pref(key, def));
const bytes = (s) => new TextEncoder().encode(s).length;
const sizeInfo = (a, b) => { const x = bytes(a), y = bytes(b); return `${fmtN(x)} → ${fmtN(y)} bytes` + (x ? ` (${y <= x ? "−" : "+"}${Math.abs(Math.round((1 - y / x) * 100))}%)` : ""); };
// core h() sets string props as attributes, which a <textarea> ignores for "value": set it as a property.
const ta = (attrs) => { const { value, ...rest } = attrs; const t = textarea(rest); if (value != null) t.value = value; return t; };
const mono = (attrs) => ta({ class: "input ta mono", ...attrs });
const keep = (s) => (s.length < 200000 ? s : "");
const openFileBtn = (accept, onText, label = "Open file") => btn("upload", label, async () => { const [f] = await pickFiles({ accept, multiple: false }); if (f) onText(await f.text(), f); }, "ghost sm");

// Generic "input → output" converter used by several tools.
function converter(ctx, { sample, controls, transform, outName, outType = "text/plain", accept = "", info }) {
  const src = mono({ rows: 14, value: fromInput(ctx, "src", sample), "aria-label": "Input" });
  const out = mono({ rows: 14, readonly: true, "aria-label": "Result" });
  const err = errorBox(), meta = h("div.small.muted");
  const run = () => {
    ctx.setPref("src", keep(src.value));
    if (!src.value.trim()) { out.value = ""; err.show(""); meta.textContent = ""; return; }
    try { out.value = transform(src.value); err.show(""); meta.textContent = info ? info(src.value, out.value) : sizeInfo(src.value, out.value); }
    catch (e) { err.show(e.message); meta.textContent = ""; }
  };
  src.oninput = debounce(run, 200);
  const name = typeof outName === "function" ? outName : () => outName;
  const node = h("div.stack",
    controls(run),
    err, h("div.grid2.cdx-io", field("Input", src), field("Result", out)), meta,
    h("div.row.wrap", copyBtn(() => out.value, "Copy result", "primary"),
      btn("download", "Download", () => out.value && downloadBlob(new Blob([out.value], { type: outType }), name()), "ghost sm"),
      btn("sort", "Use result as input", () => { if (out.value) { src.value = out.value; run(); } }, "ghost sm"),
      openFileBtn(accept, (t) => { src.value = t; run(); }),
      btn("delete", "Clear", () => { src.value = ""; run(); src.focus(); }, "ghost sm")));
  run();
  node.run = run; node.src = src;
  return node;
}

/* ============================================================ recipe chain */
export async function recipe(ctx) {
  let steps = ctx.pref("steps", [{ op: "trim", args: [true] }, { op: "noempty" }, { op: "dedupe", args: [false] }, { op: "sort", args: ["az"] }]);
  if (!Array.isArray(steps) || !steps.every((s) => OPS[s.op])) steps = [];
  let library = await ctx.saved.get("recipes", []);
  const src = ta({ rows: 8, value: fromInput(ctx, "in", "banana\n apple\ncherry\n\nApple\nbanana "), "aria-label": "Input text", class: "input ta mono" });
  const out = mono({ rows: 8, readonly: true, "aria-label": "Output" });
  const list = h("div.cdx-steps"), err = errorBox(), meta = h("div.small.muted"), libBox = h("div.chips.wrap-chips");
  let results = [], seq = 0;
  const save = () => ctx.setPref("steps", steps);
  const groups = {};
  for (const [id, op] of Object.entries(OPS)) (groups[op.cat] ||= []).push([id, op.name]);
  const picker = select(Object.entries(groups).map(([g, items]) => ({ group: g, items })), "b64enc", null, { "aria-label": "Operation to add" });
  const run = async () => {
    const my = ++seq;
    ctx.setPref("in", keep(src.value)); save();
    const t0 = performance.now();
    // Regex steps run in a worker that is stopped after a few seconds (a pattern can backtrack for ages).
    let r;
    try { r = steps.some((st) => !st.off && (st.op === "regex" || st.op === "extract")) ? await offThread("./recipe.js", "runRecipe", [src.value, JSON.parse(JSON.stringify(steps))], { key: "recipe", timeout: 4000 }) : await runRecipe(src.value, steps); }
    catch (e) { if (superseded(e) || my !== seq) return; out.value = ""; err.show(e.message); return; }
    if (my !== seq) return;
    results = r.steps;
    out.value = r.output;
    err.show(r.failed >= 0 ? `Step ${r.failed + 1} (${OPS[steps[r.failed].op].name}): ${r.steps[r.failed].error}` : "");
    meta.textContent = `${steps.filter((s) => !s.off).length} step${steps.length === 1 ? "" : "s"} · ${fmtN(r.output.length)} characters · ${Math.max(1, Math.round(performance.now() - t0))} ms`;
    list.querySelectorAll(".cdx-step").forEach((el, i) => { el.classList.toggle("bad", r.failed === i); const pre = el.querySelector(".cdx-step-out"); if (pre && el.querySelector("details[open]")) pre.textContent = (results[i]?.out ?? "").slice(0, 20000); });
  };
  const rerun = debounce(run, 150);
  const argControl = (st, a, i) => {
    const [label, type] = a;
    const cur = st.args && st.args[i] !== undefined ? st.args[i] : a[2];
    const set = (v) => { st.args = st.args && st.args.length ? st.args : defaultArgs(st.op); st.args[i] = v; rerun(); };
    if (type === "bool") return toggle(label, !!cur, (v) => set(v));
    if (Array.isArray(type)) return field(label, select(type.map((o) => [o, { az: "A → Z", za: "Z → A", num: "Numbers", len: "Length", chars: "Characters", lines: "Lines", words: "Words" }[o] || o]), cur, (v) => set(v)));
    const el = (type === "number" ? num : input)({ value: String(cur ?? ""), "aria-label": label, class: "input mono", oninput: () => set(type === "number" ? Number(el.value) : el.value) });
    return field(label, el);
  };
  const render = () => {
    list.replaceChildren(...(steps.length ? steps.map((st, i) => {
      const op = OPS[st.op];
      const det = h("details.cdx-peek", { ontoggle: () => { if (det.open) det.querySelector(".cdx-step-out").textContent = (results[i]?.out ?? "").slice(0, 20000) || "(empty)"; } }, h("summary", "Output after this step"), h("pre.code.cdx-step-out"));
      return h("div.cdx-step" + (st.off ? ".off" : ""),
        h("div.cdx-step-head",
          h("span.cdx-n", String(i + 1)), h("strong.grow", op.name),
          h("button.icon-btn.sm", { type: "button", "aria-label": "Move up", title: "Move up", html: '<svg viewBox="0 0 24 24"><path d="M7.41 15.41 12 10.83l4.59 4.58L18 14l-6-6-6 6z"/></svg>', onclick: () => { if (i) { [steps[i - 1], steps[i]] = [steps[i], steps[i - 1]]; render(); rerun(); } } }),
          h("button.icon-btn.sm", { type: "button", "aria-label": "Move down", title: "Move down", html: '<svg viewBox="0 0 24 24"><path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z"/></svg>', onclick: () => { if (i < steps.length - 1) { [steps[i + 1], steps[i]] = [steps[i], steps[i + 1]]; render(); rerun(); } } }),
          h("button.icon-btn.sm" + (st.off ? "" : ".on"), { type: "button", "aria-pressed": String(!st.off), "aria-label": st.off ? "Turn step on" : "Turn step off", title: st.off ? "Turn on" : "Turn off", html: '<svg viewBox="0 0 24 24"><path d="M13 3h-2v10h2V3zm4.83 2.17-1.42 1.42A6.92 6.92 0 0 1 19 12a7 7 0 1 1-11.42-5.42L6.17 5.17A8.93 8.93 0 0 0 3 12a9 9 0 0 0 18 0c0-2.74-1.23-5.18-3.17-6.83z"/></svg>', onclick: () => { st.off = !st.off; render(); rerun(); } }),
          h("button.icon-btn.sm", { type: "button", "aria-label": "Remove step", title: "Remove", html: '<svg viewBox="0 0 24 24"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>', onclick: () => { steps.splice(i, 1); render(); rerun(); } })),
        op.args ? h("div.cdx-args", op.args.map((a, k) => argControl(st, a, k))) : null,
        det);
    }) : [emptyNote("No steps yet. Pick an operation below and tap Add.")]));
  };
  const renderLib = () => {
    libBox.replaceChildren(
      ...library.map((r, i) => h("span.chip.cdx-lib", h("button.linkish", { type: "button", onclick: () => load(r) }, r.name),
        h("button.cdx-x", { type: "button", "aria-label": `Delete recipe ${r.name}`, onclick: async () => { if (await confirmDialog(`Delete "${r.name}"?`, "", "Delete", true)) { library.splice(i, 1); await ctx.saved.set("recipes", library); renderLib(); } } }, "×"))),
      ...STARTERS.map((r) => h("button.chip.ghosty", { type: "button", title: "Starter recipe", onclick: () => load(r) }, "★ " + r.name)));
  };
  const load = (r) => { steps = JSON.parse(JSON.stringify(r.steps)); render(); run(); toast(`Loaded “${r.name}”`, { ms: 1500 }); };
  src.oninput = rerun;
  render(); renderLib(); run();
  return h("div.stack",
    field("Input", src),
    h("h3", "Steps"), list,
    h("div.row.wrap.cdx-add", picker, btn("add", "Add step", () => { steps.push({ op: picker.value, args: defaultArgs(picker.value) }); render(); run(); }, "primary"),
      btn("delete", "Clear steps", () => { steps = []; render(); run(); }, "ghost sm")),
    err, field("Output", out), meta,
    h("div.row.wrap", copyBtn(() => out.value, "Copy output", "primary"), btn("sort", "Output → input", () => { src.value = out.value; run(); }, "ghost sm"),
      btn("download", "Download", () => downloadBlob(new Blob([out.value], { type: "text/plain" }), "output.txt"), "ghost sm")),
    card(h("h3", "Saved recipes"), libBox,
      h("div.row.wrap",
        btn("star", "Save this recipe", async () => { if (!steps.length) return toast("Add some steps first."); const name = await promptDialog("Save recipe", { label: "Name", placeholder: "My recipe" }); if (!name) return; library = [{ name: name.trim() || "Recipe", steps: JSON.parse(JSON.stringify(steps)) }, ...library.filter((r) => r.name !== name.trim())]; await ctx.saved.set("recipes", library); renderLib(); toast("Saved on this device"); }, "ghost sm"),
        copyBtn(() => JSON.stringify({ name: "FreeTools recipe", steps }), "Copy recipe as text"),
        btn("upload", "Import recipe", async () => {
          const ta = textarea({ rows: 6, placeholder: '{"name":"…","steps":[{"op":"b64dec"}]}', "aria-label": "Recipe JSON", class: "input ta mono" });
          const v = await dialog({ title: "Import a recipe", body: h("div.stack", h("p.small.muted", "Paste a recipe copied from FreeTools."), ta), actions: [{ label: "Cancel", value: null }, { label: "Import", primary: true, value: () => ta.value }] });
          if (!v) return;
          try { const r = JSON.parse(v); if (!validRecipe(r)) throw new Error(); load({ name: r.name || "Imported", steps: r.steps }); } catch { toast("That isn't a FreeTools recipe."); }
        }, "ghost sm")),
      h("p.small.muted", "Recipes are saved on this device only.")));
}

/* ============================================================ YAML ⇄ JSON */
export function yaml(ctx) {
  let dir = ctx.pref("dir", "y2j"), indent = ctx.pref("indent", 2);
  const note = h("div.small.muted");
  const c = converter(ctx, {
    sample: "# A sample YAML file\nname: FreeTools\nfree: true\nversion: 2\ntools:\n  - yaml\n  - json\nowner:\n  name: You\n  email: you@example.com\nnotes: |\n  Runs on your device.\n  Nothing is uploaded.\n",
    accept: ".yaml,.yml,.json,text/plain,application/json",
    outName: () => (dir === "y2j" ? "data.json" : "data.yaml"),
    controls: (run) => h("div.row.wrap",
      seg([["y2j", "YAML → JSON"], ["j2y", "JSON → YAML"]], dir, (d) => { if (d !== dir && c.querySelector("textarea[readonly]").value) c.src.value = c.querySelector("textarea[readonly]").value; dir = d; ctx.setPref("dir", d); run(); }, "Direction"),
      select([[2, "2 spaces"], [4, "4 spaces"]], indent, (v) => { indent = Number(v); ctx.setPref("indent", indent); run(); }, { "aria-label": "Indent", style: "max-width:130px" })),
    transform: (text) => {
      if (dir === "y2j") {
        const docs = parseYAMLAll(text);
        note.textContent = docs.length > 1 ? `${docs.length} documents (---) → a JSON array.` : "";
        const hasSpecial = JSON.stringify(docs, (k, v) => (typeof v === "number" && !Number.isFinite(v) ? "__X__" : v)).includes("__X__");
        if (hasSpecial) note.textContent += " .inf / .nan have no JSON equivalent and become null.";
        return JSON.stringify(docs.length === 1 ? docs[0] : docs, null, indent);
      }
      note.textContent = "";
      let v;
      try { v = JSON.parse(text); } catch (e) { throw new Error("Not valid JSON: " + e.message); }
      return stringifyYAML(v, { indent });
    },
  });
  return h("div.stack", c, note, h("p.small.muted", "Supports maps, lists, flow [ ] { }, quoted strings, | and > blocks, comments, several documents, anchors (&a / *a) and << merges. Complex ? keys aren't supported."));
}

/* ============================================================ XML */
export function xml(ctx) {
  let mode = ctx.pref("mode", "format"), indent = ctx.pref("indent", 2), comments = ctx.pref("comments", true);
  const status = h("div.small");
  const c = converter(ctx, {
    sample: '<?xml version="1.0" encoding="UTF-8"?>\n<library><!-- sample --><book id="1" lang="en"><title>Free &amp; Open</title><year>2026</year></book><book id="2"><title>Offline First</title><tags><tag>pwa</tag><tag>private</tag></tags></book></library>',
    accept: ".xml,.svg,.xhtml,.rss,.atom,.plist,text/xml,application/xml,text/plain",
    outName: () => (mode === "json" ? "data.json" : "formatted.xml"),
    outType: "application/xml",
    controls: (run) => h("div.row.wrap",
      seg([["format", "Format"], ["minify", "Minify"], ["json", "XML → JSON"]], mode, (m) => { mode = m; ctx.setPref("mode", m); run(); }, "Mode"),
      select([[2, "2 spaces"], [4, "4 spaces"], ["\t", "Tabs"]], indent, (v) => { indent = v === "\t" ? v : Number(v); ctx.setPref("indent", indent); run(); }, { "aria-label": "Indent", style: "max-width:130px" }),
      toggle("Keep comments", comments, (v) => { comments = v; ctx.setPref("comments", v); run(); })),
    transform: (text) => {
      let tree;
      try { tree = parseXML(text); } catch (e) { status.replaceChildren(h("span.err-inline", "✗ Not well-formed")); throw e; }
      let els = 0, depth = 0;
      const walk = (n, d) => { if (n.type === "el") { els++; depth = Math.max(depth, d); } (n.children || []).forEach((c) => walk(c, d + 1)); };
      walk(tree, 0);
      status.replaceChildren(h("span.good", `✓ Well-formed · ${fmtN(els)} elements · depth ${depth}`));
      if (mode === "json") return JSON.stringify(xmlToJSON(tree), null, 2);
      return serializeXML(tree, { indent, minify: mode === "minify", comments });
    },
  });
  return h("div.stack", c, status, h("p.small.muted", "Checks that the XML is well-formed (not validated against a DTD or XSD). Entities and attribute quoting are kept exactly as written."));
}

/* ============================================================ SQL */
export function sqlfmt(ctx) {
  const o = ctx.pref("o", { mode: "format", upper: true, commaFirst: false, indent: 2 });
  const c = converter(ctx, {
    sample: "select u.id, u.name, count(o.id) as orders from users u left join orders o on o.user_id = u.id and o.status = 'paid' where u.created_at > '2026-01-01' and u.country in ('GB','US') group by u.id, u.name having count(o.id) > 2 order by orders desc limit 20;",
    accept: ".sql,text/plain", outName: "query.sql",
    controls: (run) => h("div.row.wrap",
      seg([["format", "Format"], ["minify", "Minify"]], o.mode, (m) => { o.mode = m; ctx.setPref("o", o); run(); }, "Mode"),
      select([[2, "2 spaces"], [4, "4 spaces"]], o.indent, (v) => { o.indent = Number(v); ctx.setPref("o", o); run(); }, { "aria-label": "Indent", style: "max-width:130px" }),
      toggle("UPPERCASE keywords", o.upper, (v) => { o.upper = v; ctx.setPref("o", o); run(); }),
      toggle("Commas first", o.commaFirst, (v) => { o.commaFirst = v; ctx.setPref("o", o); run(); })),
    transform: (t) => (o.mode === "minify" ? minifySQL(t) : formatSQL(t, o)),
  });
  return h("div.stack", c, h("p.small.muted", "Works with most SQL dialects. Strings, quoted names and comments are kept as they are (minify removes comments)."));
}

/* ============================================================ CSS · JS · HTML */
export function minify(ctx) {
  const o = ctx.pref("o", { lang: "css", action: "beautify", indent: 2 });
  const SAMPLES = {
    css: "/* Buttons */\n.btn{display:inline-flex;padding:8px 14px;border-radius:8px}\n.btn:hover,.btn:focus-visible{background:#eef;color:#123}\n@media (max-width:600px){.btn{width:100%}}",
    js: "// Greet everyone\nfunction greet(names){for(const n of names){if(n){console.log(`Hello, ${n}!`)}else{console.warn('empty name')}}}\nconst list=['Ada','Grace','']\ngreet(list)",
    html: "<!doctype html><html><head><title>Demo</title><style>p{color:#333}</style></head><body><main><h1>Hello</h1><p>Some <b>bold</b> text and a <a href=\"#\">link</a>.</p><ul><li>One</li><li>Two</li></ul></main></body></html>",
  };
  const fns = { css: [beautifyCSS, minifyCSS], js: [beautifyJS, minifyJS], html: [beautifyHTML, minifyHTML] };
  const note = h("p.small.muted");
  const setNote = () => { note.textContent = o.lang === "js" ? "JavaScript minify only removes comments and spaces (it never renames variables) and keeps line breaks where they could matter, so code behaves the same. For maximum savings use a full build tool." : o.lang === "html" ? "<pre>, <textarea>, <script> and <style> contents are kept intact (styles are minified)." : "Comments starting /*! are kept when minifying."; };
  const c = converter(ctx, {
    sample: SAMPLES[o.lang],
    accept: ".css,.js,.mjs,.html,.htm,text/plain",
    outName: () => (o.action === "minify" ? "min." : "pretty.") + o.lang,
    controls: (run) => h("div.row.wrap",
      seg([["css", "CSS"], ["js", "JavaScript"], ["html", "HTML"]], o.lang, (l) => { const wasSample = Object.values(SAMPLES).includes(c.src.value); o.lang = l; ctx.setPref("o", o); if (wasSample || !c.src.value.trim()) c.src.value = SAMPLES[l]; setNote(); run(); }, "Language"),
      seg([["beautify", "Beautify"], ["minify", "Minify"]], o.action, (a) => { o.action = a; ctx.setPref("o", o); run(); }, "Action"),
      select([[2, "2 spaces"], [4, "4 spaces"]], o.indent, (v) => { o.indent = Number(v); ctx.setPref("o", o); run(); }, { "aria-label": "Indent", style: "max-width:130px" })),
    transform: (t) => (o.action === "minify" ? fns[o.lang][1](t) : fns[o.lang][0](t, { indent: o.indent })),
  });
  setNote();
  return h("div.stack", c, note);
}

/* ============================================================ HTML playground */
const PG_TEMPLATES = {
  blank: { html: "", css: "", js: "" },
  hello: { html: '<main>\n  <h1>Hello!</h1>\n  <button id="b">Click me</button>\n  <p id="out"></p>\n</main>', css: "body { font-family: system-ui, sans-serif; padding: 16px; }\nbutton { font-size: 1rem; padding: 8px 14px; }", js: "let n = 0;\ndocument.getElementById('b').onclick = () => {\n  n++;\n  document.getElementById('out').textContent = `Clicked ${n} time${n === 1 ? '' : 's'}`;\n  console.log('clicks', n);\n};" },
  card: { html: '<div class="card">\n  <h2>Card title</h2>\n  <p>Some text inside a card.</p>\n</div>', css: "body { display: grid; place-items: center; min-height: 90vh; background: linear-gradient(135deg, #a5b4fc, #f0abfc); font-family: system-ui; }\n.card { background: white; padding: 24px; border-radius: 16px; box-shadow: 0 10px 30px #0003; max-width: 280px; }", js: "" },
  canvas: { html: '<canvas id="c" width="300" height="200"></canvas>', css: "body { margin: 0; background: #111; display: grid; place-items: center; height: 100vh; }", js: "const g = document.getElementById('c').getContext('2d');\nlet t = 0;\n(function draw() {\n  g.fillStyle = '#111'; g.fillRect(0, 0, 300, 200);\n  for (let i = 0; i < 12; i++) {\n    g.fillStyle = `hsl(${i * 30 + t}, 80%, 60%)`;\n    g.beginPath(); g.arc(150 + Math.cos(t / 20 + i) * 80, 100 + Math.sin(t / 30 + i) * 60, 10, 0, 7); g.fill();\n  }\n  t++; requestAnimationFrame(draw);\n})();" },
};
// The preview is a static page of FreeTools (playground.html + playground-sandbox.js) in an
// <iframe sandbox="allow-scripts allow-modals"> (no allow-same-origin: an opaque origin that can't
// see FreeTools' storage or cookies) with its own Content Security Policy (inline script allowed,
// no network). The code is sent with postMessage. Each run gets a fresh frame; one whose scripts
// don't finish within PG_TIMEOUT is removed. Loops in the JavaScript tab are also guarded inside the
// sandbox (playground-sandbox.js), since a sandboxed frame often shares this page's thread.
// CSP round: it used to be a srcdoc string with inline scripts, which FreeTools' page policy
// (script-src 'self') would block, since a srcdoc frame inherits the page's CSP. Code that arrives
// from a shared link (or "Recent inputs") no longer runs by itself: it waits for a press of Run.
const PG_URL = new URL("../playground.html", import.meta.url).href;
const PG_TIMEOUT = 5000, PG_START_TIMEOUT = 10000;
export function playground(ctx) {
  const st = ctx.pref("doc", PG_TEMPLATES.hello);
  let tab = "html", auto = ctx.pref("auto", true);
  const eds = {};
  for (const k of ["html", "css", "js"]) eds[k] = mono({ rows: 14, value: st[k] || "", "aria-label": k.toUpperCase() + " code", spellcheck: "false", class: "input ta mono cdx-ed", wrap: "off" });
  const edBox = h("div.cdx-eds");
  const newFrame = () => h("iframe.cdx-frame", { sandbox: "allow-scripts allow-modals", title: "Preview", referrerpolicy: "no-referrer" });
  let frame = newFrame();
  const prevBox = h("div.cdx-frame-box", frame);
  const logs = h("div.cdx-console.mono", { role: "log", "aria-live": "polite" });
  const showTab = () => { edBox.replaceChildren(eds[tab]); };
  const log = (kind, text) => {
    logs.append(h("div.cdx-log." + String(kind).replace(/[^a-z]/g, ""), String(text)));
    if (logs.children.length > 500) logs.firstChild.remove();
    logs.scrollTop = logs.scrollHeight;
  };
  let token = "", timer = 0, code = null;
  const stop = () => { clearTimeout(timer); timer = 0; };
  // Code from a shared link (or restored recent inputs) is held until Run is pressed.
  let held = false;
  const heldNote = h("div.card.cdx-held", { hidden: true, role: "status" },
    h("p.small", h("strong", "This code came from a link. "), "It won't run until you've looked at it and pressed Run."),
    btn("play", "Run it", () => run(), "primary sm"));
  const hold = () => { held = true; stop(); heldNote.hidden = false; };
  const save = () => ctx.setPref("doc", { html: eds.html.value, css: eds.css.value, js: eds.js.value });
  const run = () => {
    held = false; heldNote.hidden = true;
    save();
    logs.replaceChildren();
    stop();
    token = Math.random().toString(36).slice(2) + Date.now().toString(36);
    code = { __fcRun: 1, token, html: eds.html.value, css: eds.css.value, js: eds.js.value };
    const f = newFrame();
    frame.replaceWith(f); // a fresh page each run (also stops whatever the last run was doing)
    frame = f;
    frame.src = PG_URL;
    timer = setTimeout(() => { log("error", "The preview didn't start. Reload FreeTools and try again."); stop(); }, PG_START_TIMEOUT);
  };
  const autoRun = debounce(() => { if (auto && !held) run(); }, 700);
  for (const k in eds) eds[k].addEventListener("input", (e) => {
    save();
    // Inputs filled in by FreeTools itself (a shared link, recent inputs) aren't trusted events.
    if (!e.isTrusted) { hold(); return; }
    autoRun();
  });
  ctx.on(window, "message", (e) => {
    if (!frame || e.source !== frame.contentWindow || !e.data) return;
    const d = e.data;
    if (d.kind === "ready" && code) {
      // The page is up: send the code (its origin is opaque, so "*" is the only target) and start the clock.
      stop();
      frame.contentWindow.postMessage(code, "*");
      code = null;
      timer = setTimeout(() => {
        stop();
        const f = newFrame();
        frame.replaceWith(f); frame = f;
        log("error", `Stopped after ${PG_TIMEOUT / 1000} seconds: the code didn't finish (an endless loop?).`);
      }, PG_TIMEOUT);
      return;
    }
    if (d.__fc !== token) return;
    if (d.kind === "done") { stop(); return; }
    log(d.kind, (Array.isArray(d.args) ? d.args : []).map(String).join(" "));
  });
  ctx.cleanup(stop);
  // Tab inserts spaces in the editors.
  for (const k in eds) eds[k].addEventListener("keydown", (e) => {
    if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && device.form !== "tv") { e.preventDefault(); const t = e.target, s = t.selectionStart; t.setRangeText("  ", s, t.selectionEnd, "end"); save(); autoRun(); }
  });
  ctx.key("ctrl+enter", "Run the playground", run);
  showTab();
  setTimeout(() => { if (!held) run(); }, 50);
  return h("div.stack",
    h("div.row.wrap", seg([["html", "HTML"], ["css", "CSS"], ["js", "JavaScript"]], tab, (t) => { tab = t; showTab(); }, "Editor"),
      btn("play", "Run", run, "primary"),
      // Not part of shared-link inputs: a link can't switch auto-run on or pick a template.
      h("span", { "data-noshare": "" }, toggle("Auto-run", auto, (v) => { auto = v; ctx.setPref("auto", v); })),
      h("span", { "data-noshare": "" }, select([["", "Templates…"], ["hello", "Hello button"], ["card", "Card"], ["canvas", "Canvas animation"], ["blank", "Blank"]], "", async (v) => {
        if (!v) return;
        if (Object.values(eds).some((e) => e.value.trim()) && !(await confirmDialog("Replace your code?", "The editors will be replaced by the template.", "Replace"))) return;
        for (const k in eds) eds[k].value = PG_TEMPLATES[v][k]; run();
      }, { "aria-label": "Templates", style: "max-width:170px" }))),
    heldNote,
    h("div.cdx-pg", edBox, h("div.stack.cdx-prev", prevBox, h("div.row", h("strong.small.grow", "Console"), btn("delete", "Clear", () => logs.replaceChildren(), "ghost sm")), logs)),
    h("div.row.wrap",
      btn("download", "Download .html", () => downloadBlob(new Blob([`<!doctype html>\n<html>\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<style>\n${eds.css.value}\n</style>\n</head>\n<body>\n${eds.html.value}\n<script>\n${eds.js.value}\n<\/script>\n</body>\n</html>\n`], { type: "text/html" }), "playground.html"), "ghost sm"),
      openFileBtn(".html,.htm", (t) => {
        const css = [...t.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1].trim()).join("\n");
        const js = [...t.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1].trim()).join("\n");
        const body = (/<body[^>]*>([\s\S]*)<\/body>/i.exec(t)?.[1] ?? t).replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "").trim();
        eds.html.value = body; eds.css.value = css; eds.js.value = js; run();
      }, "Open .html")),
    h("p.small.muted", `Code runs in a locked-down sandbox: it can't read FreeTools' data, your cookies or other sites' logins, and it has no network access (images and media only from data: or blob: addresses). A loop that runs for more than a few seconds is stopped. Ctrl+Enter runs it. Your draft is kept on this device.`));
}

/* ============================================================ string escaper */
export function escape(ctx) {
  let fmt = ctx.pref("fmt", "json"), mode = ctx.pref("mode", "esc");
  const src = ta({ rows: 6, value: fromInput(ctx, "src", 'She said "hello"\nPath: C:\\Temp\\new — ünïcödé ✓'), "aria-label": "Text", class: "input ta mono" });
  const out = mono({ rows: 6, readonly: true, "aria-label": "Result" });
  const err = errorBox(), all = h("div.kvs");
  const run = () => {
    ctx.setPref("src", keep(src.value)); ctx.setPref("fmt", fmt); ctx.setPref("mode", mode);
    try { out.value = mode === "esc" ? escapeAs(fmt, src.value) : unescapeAs(fmt, src.value); err.show(""); }
    catch (e) { out.value = ""; err.show((mode === "esc" ? "Can't escape: " : "Can't unescape: ") + e.message); }
    if (allBox.open) all.replaceChildren(...Object.entries(ESC).map(([k, f]) => { let v; try { v = f.esc(src.value); } catch { v = "—"; } return kv(f.name, v.length > 400 ? v.slice(0, 400) + "…" : v, { mono: true }); }));
  };
  const allBox = h("details.card", { ontoggle: run }, h("summary", "Escape for every language at once"), all);
  // Slugify
  const so = ctx.pref("slug", { sep: "-", lower: true, max: 0, translit: true });
  const slugIn = input({ value: ctx.pref("slugIn", "Ünïcode & Friends: A Guide (2026)"), "aria-label": "Text to slugify" });
  const slugOut = kv("Slug", "", { mono: true, big: true });
  const slugRun = () => { ctx.setPref("slugIn", slugIn.value); ctx.setPref("slug", so); slugOut.set(slugify(slugIn.value, so) || "—"); };
  slugIn.oninput = slugRun;
  src.oninput = debounce(run, 120);
  run(); slugRun();
  const dirSeg = seg([["esc", "Escape"], ["unesc", "Unescape"]], mode, (m) => { mode = m; run(); }, "Direction");
  return h("div.stack",
    h("div.row.wrap", select(Object.entries(ESC).map(([k, f]) => [k, f.name]), fmt, (v) => { fmt = v; run(); }, { "aria-label": "Language", style: "max-width:240px" }),
      dirSeg),
    h("div.grid2.cdx-io", field("Text", src), field("Result", out)), err,
    h("div.row.wrap", copyBtn(() => out.value, "Copy result", "primary"), btn("sort", "Swap", () => { src.value = out.value; mode = mode === "esc" ? "unesc" : "esc"; dirSeg.value = mode; run(); }, "ghost sm")),
    allBox,
    card(h("h3", "Slugify"), slugIn, slugOut,
      h("div.row.wrap",
        field("Separator", select([["-", "Dash -"], ["_", "Underscore _"], [".", "Dot ."], ["", "None"]], so.sep, (v) => { so.sep = v; slugRun(); })),
        field("Max length", num({ value: String(so.max || ""), placeholder: "no limit", oninput: (e) => { so.max = parseInt(e.target.value) || 0; slugRun(); }, style: "max-width:110px" }))),
      h("div.row.wrap", toggle("Lowercase", so.lower, (v) => { so.lower = v; slugRun(); }), toggle("Replace accents (é → e)", so.translit, (v) => { so.translit = v; slugRun(); }))),
    h("p.small.muted", "Need camelCase, snake_case or Title Case? ", h("a", { href: "#/case" }, "Open the case converter"), "."));
}

/* ============================================================ JSON diff */
export function jsondiff(ctx) {
  const a = mono({ rows: 12, value: ctx.pref("a", '{\n  "name": "FreeTools",\n  "version": 1,\n  "tags": ["json", "diff"],\n  "owner": { "name": "Ada", "email": "ada@example.com" }\n}'), "aria-label": "Original JSON" });
  const b = mono({ rows: 12, value: ctx.pref("b", '{\n  "name": "FreeTools",\n  "version": 2,\n  "tags": ["json", "diff", "patch"],\n  "owner": { "name": "Ada" },\n  "free": true\n}'), "aria-label": "Changed JSON" });
  const o = ctx.pref("o", { ignoreOrder: false, ignoreCase: false, tolerance: 0 });
  const err = errorBox(), sum = h("div.small"), list = h("div.list.cdx-changes"), panes = h("div.grid2.cdx-panes"), patch = mono({ rows: 8, readonly: true, "aria-label": "JSON Patch" });
  const parse = (ta, label) => { try { return JSON.parse(ta.value); } catch (e) { throw new Error(`${label} isn't valid JSON: ${e.message}`); } };
  const short = (v) => { const s = JSON.stringify(v); return s === undefined ? "undefined" : s.length > 80 ? s.slice(0, 80) + "…" : s; };
  const pane = (value, marks, side) => {
    const lines = [];
    const has = (ptr) => { for (;;) { if (marks.has(ptr)) return marks.get(ptr); const i = ptr.lastIndexOf("/"); if (i < 0) return null; ptr = ptr.slice(0, i); } };
    const walk = (v, path, ind, key, last) => {
      const ptr = pointer(path), pre = "  ".repeat(ind) + (key !== null ? JSON.stringify(key) + ": " : ""), comma = last ? "" : ",";
      const m = has(ptr);
      if (v && typeof v === "object" && (Array.isArray(v) ? v.length : Object.keys(v).length)) {
        const isArr = Array.isArray(v);
        lines.push([pre + (isArr ? "[" : "{"), m]);
        const ent = isArr ? v.map((x, i) => [i, x]) : Object.entries(v);
        ent.forEach(([k, x], i) => walk(x, [...path, k], ind + 1, isArr ? null : k, i === ent.length - 1));
        lines.push(["  ".repeat(ind) + (isArr ? "]" : "}") + comma, m]);
      } else lines.push([pre + JSON.stringify(v) + comma, m]);
    };
    walk(value, [], 0, null, true);
    return h("pre.code.cdx-pane", { "aria-label": side }, lines.slice(0, 5000).map(([t, m]) => h("div" + (m ? ".cdx-" + m : ""), t || " ")));
  };
  const run = () => {
    ctx.setPref("a", keep(a.value)); ctx.setPref("b", keep(b.value)); ctx.setPref("o", o);
    let A, B;
    try { A = parse(a, "Original"); B = parse(b, "Changed"); err.show(""); } catch (e) { err.show(e.message); list.replaceChildren(); panes.replaceChildren(); sum.textContent = ""; return; }
    const d = diffJSON(A, B, o);
    const n = (op) => d.filter((x) => x.op === op).length;
    sum.replaceChildren(d.length ? h("span", h("b.cdx-add-t", `+${n("add")} added`), " · ", h("b.cdx-del-t", `−${n("remove")} removed`), " · ", h("b.cdx-chg-t", `~${n("change")} changed`)) : h("span.good", "✓ The two JSON documents are the same."));
    list.replaceChildren(...d.slice(0, 500).map((x) => h("div.item", h("span.cdx-op.cdx-" + { add: "add", remove: "del", change: "chg" }[x.op], { add: "+", remove: "−", change: "~" }[x.op]),
      h("div.meta", h("div.title.mono", dotPath(x.path)), h("div.sub.mono", x.op === "add" ? short(x.to) : x.op === "remove" ? short(x.from) : `${short(x.from)} → ${short(x.to)}`)))));
    const left = new Map(), right = new Map();
    for (const x of d) { const p = pointer(x.path); if (x.op === "remove") left.set(p, "del"); else if (x.op === "add") right.set(p, "add"); else { left.set(p, "chg"); right.set(p, "chg"); } }
    panes.replaceChildren(h("div", h("div.small.muted", "Original"), pane(A, left, "Original")), h("div", h("div.small.muted", "Changed"), pane(B, right, "Changed")));
    patch.value = JSON.stringify(toPatch(d), null, 2);
  };
  a.oninput = b.oninput = debounce(run, 250);
  run();
  return h("div.stack",
    h("div.grid2.cdx-io", field("Original", a), field("Changed", b)),
    h("div.row.wrap", toggle("Ignore array order", o.ignoreOrder, (v) => { o.ignoreOrder = v; run(); }), toggle("Ignore key case", o.ignoreCase, (v) => { o.ignoreCase = v; run(); }),
      field("Number tolerance", num({ value: String(o.tolerance || ""), placeholder: "0", style: "max-width:110px", oninput: (e) => { o.tolerance = Math.abs(parseFloat(e.target.value)) || 0; run(); } })),
      btn("sort", "Swap", () => { [a.value, b.value] = [b.value, a.value]; run(); }, "ghost sm")),
    err, sum, list,
    h("details.card", { open: !device.mobile }, h("summary", "Side by side"), panes),
    h("details.card", h("summary", "JSON Patch (RFC 6902)"), patch, copyBtn(() => patch.value, "Copy patch")));
}

/* ============================================================ JSON Schema */
export function jsonschema(ctx) {
  const schemaTa = mono({ rows: 14, value: ctx.pref("schema", JSON.stringify({ $schema: "https://json-schema.org/draft/2020-12/schema", type: "object", required: ["id", "email"],
    properties: { id: { type: "integer", minimum: 1 }, email: { type: "string", format: "email" }, tags: { type: "array", items: { type: "string" }, uniqueItems: true }, role: { enum: ["admin", "user"] } }, additionalProperties: false }, null, 2)), "aria-label": "JSON Schema" });
  const dataTa = mono({ rows: 14, value: ctx.pref("data", JSON.stringify({ id: 0, email: "not-an-email", tags: ["a", "a"], role: "guest", extra: true }, null, 2)), "aria-label": "JSON data" });
  const err = errorBox(), result = h("div.stack");
  const run = async () => {
    ctx.setPref("schema", keep(schemaTa.value)); ctx.setPref("data", keep(dataTa.value));
    let s, d;
    try { s = JSON.parse(schemaTa.value); } catch (e) { err.show("The schema isn't valid JSON: " + e.message); result.replaceChildren(); return; }
    try { d = JSON.parse(dataTa.value); } catch (e) { err.show("The data isn't valid JSON: " + e.message); result.replaceChildren(); return; }
    err.show("");
    let r;
    // In a worker with a time limit: a schema's "pattern" is a regular expression from whoever wrote the schema.
    try { r = await offThread("./jsontools.js", "validateSchema", [d, s], { key: "jsonschema", timeout: 3000 }); }
    catch (e) { if (superseded(e)) return; err.show(e.message); result.replaceChildren(); return; }
    result.replaceChildren(
      r.valid ? h("p.good.cdx-verdict", "✓ Valid: the data matches the schema.") : h("div.err.cdx-verdict", `✗ ${r.errors.length} problem${r.errors.length === 1 ? "" : "s"} found`),
      r.errors.length ? h("div.list.cdx-changes", r.errors.slice(0, 300).map((e) => h("div.item", h("span.cdx-op.cdx-del", "!"), h("div.meta", h("div.title", e.message), h("div.sub.mono", `at ${e.path || "(root)"} · rule ${e.schemaPath}`))))) : null,
      r.ignored.length ? h("p.small.muted", `Not checked (unsupported or unknown keywords): ${r.ignored.join(", ")}`) : null);
  };
  schemaTa.oninput = dataTa.oninput = debounce(run, 250);
  run();
  return h("div.stack",
    h("div.grid2.cdx-io", field("Schema", schemaTa), field("Data", dataTa)), err, result,
    h("div.row.wrap",
      btn("build", "Generate schema from the data", () => { try { schemaTa.value = JSON.stringify(generateSchema(JSON.parse(dataTa.value)), null, 2); run(); toast("Schema generated: review and tighten it."); } catch (e) { toast("The data isn't valid JSON."); } }, "ghost sm"),
      copyBtn(() => schemaTa.value, "Copy schema"),
      openFileBtn(".json,application/json", (t) => { dataTa.value = t; run(); }, "Open data file")),
    h("p.small.muted", "Covers the common keywords of drafts 07 and 2020-12: type, enum, const, properties, required, additionalProperties, patternProperties, items, prefixItems, contains, lengths, ranges, pattern, multipleOf, anyOf / oneOf / allOf / not, if / then / else, local $ref and common formats. Remote $refs aren't fetched."));
}

/* ============================================================ JWT signer */
export function jwtsign(ctx) {
  const now = () => Math.floor(Date.now() / 1000);
  let alg = ctx.pref("alg", "HS256");
  const head = mono({ rows: 3, value: ctx.pref("head", '{\n  "typ": "JWT"\n}'), "aria-label": "Header JSON" });
  // Claims can hold personal data: the payload isn't kept in localStorage (older versions did, so wipe it).
  ctx.forgetPref?.("pay");
  const pay = mono({ rows: 8, value: JSON.stringify({ sub: "user-123", name: "Ada Lovelace", admin: true, iat: now() }, null, 2), "aria-label": "Payload JSON" });
  // Secrets are never saved or sent anywhere.
  const secret = input({ type: "password", placeholder: "Secret key", "aria-label": "Secret key", autocomplete: "off" });
  let b64 = false;
  const tokenOut = h("div.cdx-token.mono", { "aria-live": "polite" });
  const err = errorBox();
  let token = "";
  const sign = debounce(async () => {
    ctx.setPref("head", keep(head.value)); ctx.setPref("alg", alg);
    let H, P;
    try { H = JSON.parse(head.value || "{}"); } catch (e) { err.show("Header isn't valid JSON: " + e.message); return; }
    try { P = JSON.parse(pay.value || "{}"); } catch (e) { err.show("Payload isn't valid JSON: " + e.message); return; }
    if (!secret.value) { err.show(""); token = ""; tokenOut.replaceChildren(emptyNote("Type a secret to sign the token.")); return; }
    try {
      token = await signJWT(H, P, secretBytes(secret.value, { base64: b64 }), alg);
      const [x, y, z] = token.split(".");
      tokenOut.replaceChildren(h("span.cdx-t1", x), ".", h("span.cdx-t2", y), ".", h("span.cdx-t3", z));
      err.show("");
    } catch (e) { err.show(e.message); token = ""; tokenOut.replaceChildren(); }
  }, 150);
  const setClaim = (k, v) => { try { const P = JSON.parse(pay.value || "{}"); P[k] = v; pay.value = JSON.stringify(P, null, 2); sign(); } catch { toast("Fix the payload JSON first."); } };
  head.oninput = pay.oninput = secret.oninput = sign;
  // Verify
  const vTok = mono({ rows: 4, placeholder: "Paste a JWT (eyJ…)", "aria-label": "Token to verify", value: ctx.input?.text || "" });
  const vSecret = input({ type: "password", placeholder: "Secret key", "aria-label": "Secret key for verifying", autocomplete: "off" });
  let vb64 = false;
  const vOut = h("div.stack");
  const verify = debounce(async () => {
    const t = vTok.value.trim();
    if (!t) { vOut.replaceChildren(emptyNote("Paste a token and its secret to check the signature.")); return; }
    let parts;
    try { parts = decodeParts(t); } catch (e) { vOut.replaceChildren(h("div.err", e.message)); return; }
    let verdict = h("p.small.muted", "Type the secret to check the signature.");
    if (vSecret.value) {
      try {
        const r = await verifyJWT(t, secretBytes(vSecret.value, { base64: vb64 }));
        verdict = r.valid ? h("p.good", `✓ Signature is valid (${r.header.alg})${r.expired ? ", but the token has expired" : r.notYet ? ", but it isn't valid yet (nbf)" : ""}.`) : h("div.err", "✗ " + r.reason);
      } catch (e) { verdict = h("div.err", e.message); }
    }
    const times = ["iat", "nbf", "exp"].filter((k) => typeof parts.payload[k] === "number").map((k) => kv({ iat: "Issued (iat)", nbf: "Not before (nbf)", exp: "Expires (exp)" }[k], Math.abs(parts.payload[k]) < 8.64e12 ? new Date(parts.payload[k] * 1000).toLocaleString() : `${parts.payload[k]} (out of range)`));
    vOut.replaceChildren(verdict, h("div.grid2", card(h("h3", "Header"), h("pre.code", JSON.stringify(parts.header, null, 2))), card(h("h3", "Payload"), h("pre.code", JSON.stringify(parts.payload, null, 2)))), times.length ? kvList(times) : null);
  }, 150);
  vTok.oninput = vSecret.oninput = verify;
  sign(); verify();
  const showBtn = (inp) => h("button.btn.ghost.sm", { type: "button", onclick: (e) => { inp.type = inp.type === "password" ? "text" : "password"; e.currentTarget.textContent = inp.type === "password" ? "Show" : "Hide"; } }, "Show");
  return h("div.stack",
    card(h("h3", "Create a token"),
      h("div.row.wrap", seg(Object.keys(ALGS).map((a) => [a, a]), alg, (a) => { alg = a; sign(); }, "Algorithm")),
      field("Header", head), field("Payload", pay),
      h("div.chips.wrap-chips", [["iat now", () => setClaim("iat", now())], ["nbf now", () => setClaim("nbf", now())], ["exp +1 hour", () => setClaim("exp", now() + 3600)], ["exp +1 day", () => setClaim("exp", now() + 86400)], ["exp +7 days", () => setClaim("exp", now() + 7 * 86400)], ["exp +30 days", () => setClaim("exp", now() + 30 * 86400)]]
        .map(([l, f]) => h("button.chip", { type: "button", onclick: f }, l))),
      h("div.row", secret, showBtn(secret)), toggle("Secret is Base64 / Base64URL", b64, (v) => { b64 = v; sign(); }),
      err, tokenOut, h("div.row.wrap", copyBtn(() => token, "Copy token", "primary"), btn("check", "Verify it below", () => { vTok.value = token; vSecret.value = secret.value; vb64 = b64; verify(); }, "ghost sm"))),
    card(h("h3", "Verify a token"), vTok, h("div.row", vSecret, showBtn(vSecret)), toggle("Secret is Base64 / Base64URL", vb64, (v) => { vb64 = v; verify(); }), vOut),
    h("p.small.muted", "Signing uses your device's WebCrypto. Secrets are never saved or sent anywhere. Only HMAC (HS256/384/512) tokens can be made or checked here; to just read any token use the JWT decoder."));
}

/* ============================================================ SVG optimiser */
const SVG_SAMPLE = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!-- Created with a vector editor -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" version="1.1" width="120" height="120" viewBox="0 0 120 120" inkscape:version="1.3">
  <metadata id="meta1">
    <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"/>
  </metadata>
  <sodipodi:namedview id="base" pagecolor="#ffffff" inkscape:zoom="2.0"/>
  <g inkscape:label="Layer 1" inkscape:groupmode="layer">
    <circle cx="60.000000" cy="60.000000" r="54.123456" fill="#5b6b7f" fill-opacity="1" stroke="none"/>
    <path d="M 35.000001,62.500004 L 52.250000,79.749996 L 86.000002,40.000003" fill="none" stroke="#ffffff" stroke-width="10.000000" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
  <g></g>
</svg>`;
export function svgopt(ctx) {
  const o = ctx.pref("o", { decimals: 2, comments: true, metadata: true, editor: true, dataName: false, removeSize: false, title: false });
  const src = mono({ rows: 10, value: fromInput(ctx, "src", SVG_SAMPLE), "aria-label": "SVG code" });
  const out = mono({ rows: 10, readonly: true, "aria-label": "Optimised SVG" });
  const err = errorBox(), meta = h("div.cdx-saving");
  const imgA = h("img.cdx-svgimg", { alt: "Original" }), imgB = h("img.cdx-svgimg", { alt: "Optimised" });
  const capA = h("div.small.muted"), capB = h("div.small.muted");
  let urls = [];
  const revoke = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };
  ctx.cleanup(revoke);
  const blobUrl = (s) => { const u = URL.createObjectURL(new Blob([s], { type: "image/svg+xml" })); urls.push(u); return u; };
  let name = "image.svg";
  const run = () => {
    ctx.setPref("src", keep(src.value)); ctx.setPref("o", o);
    revoke();
    if (!src.value.trim()) { out.value = ""; err.show(""); meta.textContent = ""; imgA.removeAttribute("src"); imgB.removeAttribute("src"); return; }
    try { out.value = optimizeSVG(src.value, o); err.show(""); }
    catch (e) { err.show(e.message); out.value = ""; meta.textContent = ""; return; }
    const a = bytes(src.value), b = bytes(out.value);
    meta.replaceChildren(h("strong", `${Math.max(0, Math.round((1 - b / a) * 100))}% smaller`), ` · ${fmtN(a)} → ${fmtN(b)} bytes`);
    imgA.src = blobUrl(src.value); imgB.src = blobUrl(out.value);
    capA.textContent = `Original · ${fmtN(a)} B`; capB.textContent = `Optimised · ${fmtN(b)} B`;
  };
  src.oninput = debounce(run, 250);
  const opt = (k, label, sub) => toggle(label, o[k], (v) => { o[k] = v; run(); }, sub);
  const decLabel = h("span", `Number precision: ${o.decimals} decimals`);
  run();
  return h("div.stack",
    dropZone({ accept: ".svg,image/svg+xml", multiple: false, onFiles: async ([f]) => { name = f.name.replace(/(\.svg)?$/i, ".min.svg"); src.value = await f.text(); run(); }, label: "Open an SVG", hint: "or paste the code below" }),
    field("SVG code", src), err,
    h("div.cdx-compare", h("figure", h("div.cdx-check", imgA), capA), h("figure", h("div.cdx-check", imgB), capB)),
    meta,
    h("label.field", decLabel, range(0, 6, 1, o.decimals, (v) => { o.decimals = v; decLabel.textContent = `Number precision: ${v} decimals`; run(); }, "Number precision")),
    h("div.cdx-opts",
      opt("comments", "Remove comments"), opt("metadata", "Remove <metadata>"), opt("editor", "Remove editor data", "Extra namespaces and attributes that drawing programs add"),
      opt("dataName", "Remove data-name / design-tool attributes"), opt("title", "Remove <title> and <desc>", "They help screen readers; keep them for icons with meaning"),
      opt("removeSize", "Remove width / height", "Keeps viewBox so the image scales to its container")),
    field("Optimised SVG", out),
    h("div.row.wrap", btn("download", "Download", () => out.value && downloadBlob(new Blob([out.value], { type: "image/svg+xml" }), name), "primary"), copyBtn(() => out.value, "Copy code"),
      copyBtn(() => "data:image/svg+xml," + encodeURIComponent(out.value).replace(/%20/g, " ").replace(/%3D/g, "=").replace(/%3A/g, ":").replace(/%2F/g, "/"), "Copy as data URI")),
    h("p.small.muted", "Previews are drawn as images, so scripts inside an SVG never run. Check the preview before using the result."));
}
