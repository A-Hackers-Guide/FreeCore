// FreeTools round 6, developer tools: regex explainer, ID inspector, CSS specificity,
// HTML → JSX, CSV ⇄ SQL, CSS grid builder, SVG path editor and check digits.
// Logic lives in lib/r6dev.js (unit-tested in tests/r6-dev.test.mjs).
import { h, debounce, downloadBlob } from "../../core/core.js";
import * as D from "../lib/r6dev.js";
import { btn, field, input, textarea, seg, toggle, kv, kvList, copyBtn, card, emptyNote, errorBox, select, table, num, parseNum } from "../ui.js";

const keep = (ctx, map) => { for (const [k, el] of Object.entries(map)) { el.value = ctx.pref(k, el.value); el.addEventListener("input", () => ctx.setPref(k, el.value)); } };
const live = (els, f, ms = 150) => { const d = debounce(f, ms); for (const el of els) el.addEventListener("input", d); };
const pre = (cls = "") => h("pre.code.r6-out" + cls, { tabindex: "0" });

/* ===================================================== regex explainer */
export function regexexplain(ctx) {
  const pat = input({ value: ctx.input?.text ?? "^(?<user>[\\w.+-]+)@([\\w-]+\\.)+[a-z]{2,}$", "aria-label": "Regular expression", class: "input mono" });
  const flags = input({ value: "i", "aria-label": "Flags", class: "input mono r6-flags", maxlength: "8" });
  const sample = textarea({ rows: 3, value: "someone@example.com\nnot an email", "aria-label": "Text to test" });
  keep(ctx, { p: pat, f: flags, s: sample });
  const err = errorBox(), list = h("ol.r6-rx"), flagList = h("div.small.muted"), matches = h("div.small");
  let found = [];
  // "/pattern/flags" pasted whole: its flags are merged with the Flags box.
  const parts = () => {
    let p = pat.value, f = flags.value.trim();
    const lit = /^\/(.*)\/([a-z]*)$/s.exec(p);
    if (lit) { p = lit[1]; f = [...new Set(f + lit[2])].join(""); }
    return [p, f];
  };
  const plain = () => { const [p, f] = parts(); return D.explainRegex(p, f).items.map((x) => "  ".repeat(x.depth) + x.src + "  →  " + x.desc).join("\n"); };
  // Matching runs in a worker that is stopped after 1.5 s, so a pattern that backtracks
  // catastrophically (like (a+)+$ on a long line) can't freeze the page.
  let worker = null, timer = 0, workerUrl = null;
  const stopWorker = () => { clearTimeout(timer); if (worker) { worker.terminate(); worker = null; } };
  const matchInline = (p, f, t) => { const out = []; const re = new RegExp(p, f.includes("g") ? f : f + "g"); let m; while (out.length < 200 && (m = re.exec(t))) { out.push(m[0]); if (m[0] === "") re.lastIndex++; } return { out }; };
  const findMatches = (p, f, t, done) => {
    stopWorker();
    try {
      workerUrl = workerUrl || URL.createObjectURL(new Blob([`onmessage = (e) => { const { p, f, t } = e.data; const out = []; try { const re = new RegExp(p, f.includes("g") ? f : f + "g"); let m; while (out.length < 200 && (m = re.exec(t))) { out.push(m[0]); if (m[0] === "") re.lastIndex++; } } catch {} postMessage({ out }); };`], { type: "text/javascript" }));
      worker = new Worker(workerUrl);
    } catch { try { done(matchInline(p, f, t)); } catch { done({ out: [] }); } return; }
    worker.onmessage = (e) => { stopWorker(); done(e.data); };
    worker.onerror = () => { stopWorker(); done({ out: [] }); };
    timer = setTimeout(() => { stopWorker(); done({ out: [], slow: true }); }, 1500);
    worker.postMessage({ p, f, t });
  };
  const run = () => {
    const [p, f] = parts();
    const r = D.explainRegex(p, f);
    err.show(r.error ? "This pattern has an error: " + r.error : "");
    list.replaceChildren(...r.items.map((x) => h("li", { style: { "--d": x.depth } }, h("code", x.src), h("span", x.desc))));
    if (!r.items.length) list.append(h("li.muted", "Type a pattern to see it explained piece by piece."));
    flagList.replaceChildren(...r.flags.map((x) => h("div", h("code", x.flag), " ", x.desc)));
    matches.replaceChildren(); found = [];
    if (r.error || !p || !sample.value) { stopWorker(); return; }
    matches.append(h("span.muted", "Matching…"));
    findMatches(p, f, sample.value, ({ out = [], slow }) => {
      found = out;
      if (slow) { matches.replaceChildren(h("strong", "Stopped: this pattern takes too long on the test text. Nested repeats like (a+)+ can backtrack for ages; make the inner part more specific.")); return; }
      matches.replaceChildren(h("strong", out.length ? `${out.length}${out.length >= 200 ? "+" : ""} match${out.length === 1 ? "" : "es"}: ` : "No matches in the test text."), ...out.slice(0, 20).map((x) => h("code.r6-chip", x || "(empty)")),
        out.length ? h("div.row.wrap", copyBtn(() => found.join("\n"), "Copy matches")) : null);
    });
  };
  live([pat, flags, sample], run);
  run();
  return h("div.stack",
    h("div.r6-rxrow", field("Pattern", pat, "Paste /pattern/flags or just the pattern"), field("Flags", flags)),
    err, card(h("h3", "What it means"), list, flagList, h("div.row.wrap", copyBtn(plain, "Copy explanation"))),
    field("Test text (optional)", sample), matches);
}

/* ======================================================= ID inspector */
const EPOCHS = [["1288834974657", "2010-11-04 01:42:54.657 UTC"], ["1420070400000", "2015-01-01 UTC"], ["0", "1970-01-01 UTC (Unix)"]];
export function idinspect(ctx) {
  const id = input({ value: ctx.input?.text ?? "", placeholder: "Paste a UUID, ULID, 12-byte object ID or snowflake ID", "aria-label": "ID to inspect", class: "input mono" });
  const epoch = select(EPOCHS, ctx.pref("epoch", EPOCHS[0][0]), (v) => { ctx.setPref("epoch", v); run(); }, { "aria-label": "Snowflake epoch" });
  const out = h("div.stack"), gen = h("div.stack");
  const run = () => {
    const r = D.inspectId(id.value, { epoch: Number(epoch.value) });
    if (!r) { out.replaceChildren(emptyNote("Paste an ID above to see what kind it is and when it was made.")); return; }
    out.replaceChildren(kvList([kv("Type", r.kind, { big: true }), r.canonical ? kv("Normalised", r.canonical, { mono: true }) : null,
      ...r.fields.map(([k, v]) => kv(k, v || "—", { mono: /Created|Epoch/.test(k) })),
      Number.isFinite(r.ms) && Math.abs(r.ms) < 8.64e15 ? kv("Local time", new Date(r.ms).toLocaleString()) : null]));
  };
  const makeNew = () => {
    const now = Date.now();
    const u = D.ulid(now), v4 = crypto.randomUUID ? crypto.randomUUID() : "";
    gen.replaceChildren(kvList([kv("ULID", u, { mono: true }), v4 ? kv("UUID v4", v4, { mono: true }) : null]),
      h("div.row.wrap", btn("history", "New IDs", makeNew, "ghost sm"), btn("search", "Inspect this ULID", () => { id.value = u; run(); }, "ghost sm")));
  };
  id.addEventListener("input", debounce(run, 100));
  run(); makeNew();
  return h("div.stack", field("ID", id), field("Snowflake epoch", epoch, "Snowflake IDs count from a start date that depends on the service that made them"), out,
    card(h("h3", "Make new IDs"), gen, h("p.small.muted", "Made on this device with its secure random generator.")));
}

/* ===================================================== CSS specificity */
export function specificity(ctx) {
  const src = textarea({ rows: 4, value: ctx.input?.text ?? "#nav .item a:hover\nul li::before\n:is(#main, .content) > p\n:where(.card) h2", "aria-label": "CSS selectors, one per line or comma-separated" });
  keep(ctx, { s: src });
  const out = h("div");
  const run = () => {
    const rows = String(src.value).split(/\n/).flatMap((l) => D.specificity(l));
    if (!rows.length) { out.replaceChildren(emptyNote("Type one or more selectors.")); return; }
    const max = rows.reduce((m, r) => (D.cmpSpec(r.spec, m) > 0 ? r.spec : m), [0, 0, 0]);
    out.replaceChildren(table([["Selector", "IDs", "Classes", "Types", "Specificity"], ...rows.slice(0, 500).map((r) => [h("code" + (D.cmpSpec(r.spec, max) === 0 ? ".r6-win" : ""), r.selector), String(r.spec[0]), String(r.spec[1]), String(r.spec[2]), `(${r.spec.join(", ")})`])], { cls: "r6-spec" }),
      h("p.small.muted", "Highlighted: the strongest. Compare IDs first, then classes / attributes / pseudo-classes, then types / pseudo-elements. :where() counts zero; :is(), :not() and :has() count their strongest argument. Inline styles and !important beat all of these."),
      copyBtn(() => rows.map((r) => `${r.selector}\t(${r.spec.join(",")})`).join("\n"), "Copy table"));
  };
  live([src], run); run();
  return h("div.stack", field("Selectors", src, "One per line; commas split a list"), out);
}

/* ========================================================= HTML → JSX */
export function htmljsx(ctx) {
  const src = textarea({ rows: 10, value: ctx.input?.text ?? '<label for="email" class="label">Email</label>\n<input id="email" type="email" required style="margin-top: 4px; font-size: 16px">\n<button onclick="send()">Send</button>', "aria-label": "HTML", class: "input ta mono" });
  keep(ctx, { s: src });
  const out = pre(), warn = h("ul.small.muted.r6-warn");
  const run = () => {
    const r = D.htmlToJsx(src.value);
    out.textContent = r.jsx || "";
    warn.replaceChildren(...r.warnings.slice(0, 20).map((w) => h("li", w)));
  };
  live([src], run, 200); run();
  return h("div.stack", field("HTML", src), h("div.row.wrap", h("strong.grow", "JSX"), copyBtn(() => out.textContent, "Copy JSX")), out, warn);
}

/* =========================================================== CSV ⇄ SQL */
export function csvsql(ctx) {
  let mode = ctx.pref("mode", "tosql");
  const src = textarea({ rows: 8, value: ctx.input?.text ?? "id,name,email,joined,active\n1,Ann Lee,ann@example.com,2024-03-01,true\n2,Bo O'Neil,bo@example.com,2024-05-17,false", "aria-label": "CSV or SQL input", class: "input ta mono" });
  const tbl = input({ value: "people", "aria-label": "Table name" });
  const dialect = select([["ansi", "Standard (\"double quotes\")"], ["backtick", "Backtick quotes (`name`)"], ["bracket", "Bracket quotes ([name])"]], ctx.pref("dialect", "ansi"), (v) => { ctx.setPref("dialect", v); run(); }, { "aria-label": "SQL dialect" });
  const per = num({ value: "1", "aria-label": "Rows per INSERT", inputmode: "numeric" });
  let create = ctx.pref("create", true);
  const createT = toggle("Add CREATE TABLE", create, (v) => { create = v; ctx.setPref("create", v); run(); });
  keep(ctx, { t: tbl, per });
  const out = pre(), info = h("div.small.muted"), err = errorBox(), opts = h("div.grid2", field("Table name", tbl), field("Dialect", dialect), field("Rows per INSERT", per, "1 = one statement per row"), createT);
  const run = () => {
    err.show("");
    if (!src.value.trim()) { out.textContent = ""; info.textContent = mode === "tosql" ? "Paste CSV with a header row." : "Paste INSERT statements."; return; }
    if (mode === "tosql") {
      const r = D.csvToSql(src.value, { table: tbl.value, dialect: dialect.value, create, rowsPer: parseNum(per.value) || 1 });
      out.textContent = r.sql;
      info.textContent = `${r.rows.toLocaleString()} row${r.rows === 1 ? "" : "s"}; columns: ${r.cols.map((c) => `${c.name} ${c.type}`).join(", ")}`;
    } else {
      const t = D.sqlToRows(src.value);
      if (!t.length) { out.textContent = ""; err.show("No INSERT INTO … VALUES (…) statements found."); info.textContent = ""; return; }
      const parts = t.map((x) => { let width = x.cols?.length || 0; for (const r of x.rows) if (r.length > width) width = r.length; const head = x.cols || Array.from({ length: width }, (_, i) => "column" + (i + 1)); return { name: x.name, csv: [head, ...x.rows].map((r) => r.map((v) => (v === null ? "" : /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v)).join(",")).join("\n") }; });
      out.textContent = parts.length === 1 ? parts[0].csv : parts.map((p) => `# ${p.name}\n${p.csv}`).join("\n\n");
      info.textContent = t.map((x) => `${x.name}: ${x.rows.length.toLocaleString()} rows`).join(" · ");
    }
  };
  const layout = () => { opts.hidden = mode !== "tosql"; };
  live([src, tbl, per], run, 200);
  layout(); run();
  return h("div.stack", seg([["tosql", "CSV → SQL"], ["tocsv", "SQL INSERTs → CSV"]], mode, (v) => { mode = v; ctx.setPref("mode", v); layout(); run(); }, "Direction"),
    field("Input", src), opts, err, info,
    h("div.row.wrap", copyBtn(() => out.textContent, "Copy"), btn("download", "Download", () => { if (out.textContent) downloadBlob(new Blob([out.textContent], { type: "text/plain" }), mode === "tosql" ? `${(tbl.value || "table").replace(/[^\w-]+/g, "_")}.sql` : "data.csv"); }, "ghost sm")), out);
}

/* ======================================================= CSS grid builder */
export function cssgrid(ctx) {
  const cols = input({ value: "200px 1fr 1fr", "aria-label": "Column sizes", class: "input mono" });
  const rows = input({ value: "auto 1fr auto", "aria-label": "Row sizes", class: "input mono" });
  const cg = input({ value: "16px", "aria-label": "Column gap", class: "input mono" }), rg = input({ value: "16px", "aria-label": "Row gap", class: "input mono" });
  const areas = textarea({ rows: 4, value: "header header header\nside main main\nfooter footer footer", "aria-label": "Area names, one row per line", class: "input ta mono" });
  keep(ctx, { c: cols, r: rows, cg, rg, a: areas });
  const err = errorBox(), preview = h("div.r6-grid", { "aria-label": "Layout preview", role: "img" }), css = pre(), html = pre();
  const tracks = (s) => D.splitTop(s.trim().replace(/\s+/g, " "), " ");
  const run = () => {
    const C = tracks(cols.value), R = tracks(rows.value);
    const nC = D.trackCount(C), nR = D.trackCount(R); // null with repeat(auto-fill / auto-fit, …)
    const bad = [...C, ...R].filter((t) => !D.validTrack(t));
    const gaps = [cg.value, rg.value].map((g) => g.trim() || "0");
    const badGap = gaps.find((g) => !/^(0|\d*\.?\d+(px|rem|em|%|vw|vh|ch))$/.test(g));
    let A = areas.value.trim() ? areas.value.trim().split(/\n/).map((l) => l.trim().split(/\s+/)) : null;
    const msgs = [];
    if (!C.length || !R.length) msgs.push("Give at least one column and one row size.");
    if (bad.length) msgs.push(`Not a track size: ${bad.slice(0, 5).join(", ")} (use fr, px, %, auto, minmax(…), repeat(…)).`);
    if (badGap) msgs.push(`Not a gap size: ${badGap}`);
    if (A) {
      if (A.some((r) => r.length !== A[0].length)) msgs.push("Every row of area names needs the same number of names.");
      else if (nC != null && nR != null && (A[0].length !== nC || A.length !== nR)) msgs.push(`Area names are ${A[0].length}×${A.length} but the grid is ${nC}×${nR} (columns × rows).`);
      else { const chk = D.checkAreas(A); if (!chk.ok) msgs.push(`These areas aren't rectangles: ${chk.bad.join(", ")}.`); }
      if (A.flat().some((n) => !/^\.+$/.test(n) && !/^[A-Za-z_][\w-]*$/.test(n))) msgs.push("Area names are letters, digits, - and _ (start with a letter); use . for an empty cell.");
    }
    err.show(msgs.join("\n"));
    if (msgs.length) { A = null; }
    const opt = { columns: C.length ? C : ["1fr"], rows: R.length ? R : ["auto"], colGap: badGap ? "16px" : gaps[0], rowGap: badGap ? "16px" : gaps[1], areas: A };
    css.textContent = D.gridCSS(opt);
    const cellCount = (nC || opt.columns.length) * (nR || opt.rows.length);
    html.textContent = D.gridHTML(A, "grid", cellCount);
    Object.assign(preview.style, { gridTemplateColumns: opt.columns.join(" "), gridTemplateRows: opt.rows.join(" "), columnGap: opt.colGap, rowGap: opt.rowGap, gridTemplateAreas: A ? A.map((r) => `"${r.join(" ")}"`).join(" ") : "none" });
    const names = A ? [...new Set(A.flat().filter((n) => !/^\.+$/.test(n)))] : [];
    const cells = names.length ? names.map((n, i) => h("div", { style: { gridArea: n, "--h": (i * 67) % 360 } }, n)) : Array.from({ length: Math.min(200, cellCount) },(_, i) => h("div", { style: { "--h": (i * 37) % 360 } }, String(i + 1)));
    preview.replaceChildren(...cells);
  };
  live([cols, rows, cg, rg, areas], run, 150); run();
  return h("div.stack", h("div.grid2", field("Columns", cols, "e.g. 200px 1fr 1fr or repeat(3, 1fr)"), field("Rows", rows), field("Column gap", cg), field("Row gap", rg)),
    field("Area names (optional)", areas, "One line per row; . leaves a cell empty"), err, preview,
    h("div.row.wrap", h("strong.grow", "CSS"), copyBtn(() => css.textContent, "Copy CSS")), css,
    h("div.row.wrap", h("strong.grow", "HTML"), copyBtn(() => html.textContent, "Copy HTML")), html);
}

/* ========================================================== SVG path */
export function svgpath(ctx) {
  const src = textarea({ rows: 4, value: ctx.input?.text ?? "M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z", "aria-label": "SVG path data (the d attribute)", class: "input ta mono" });
  const prec = num({ value: "2", "aria-label": "Decimal places", inputmode: "numeric" });
  const dx = num({ value: "0", "aria-label": "Move X" }), dy = num({ value: "0", "aria-label": "Move Y" }), sc = num({ value: "1", "aria-label": "Scale" });
  keep(ctx, { d: src, p: prec, dx, dy, s: sc });
  let form = ctx.pref("form", "abs");
  const err = errorBox(), info = kvList([]), out = pre(), svgBox = h("div.r6-svg");
  const NS = "http://www.w3.org/2000/svg";
  const run = () => {
    let cmds;
    try { cmds = D.parsePath(src.value); err.show(""); } catch (e) { err.show(e.message); out.textContent = ""; info.replaceChildren(); svgBox.replaceChildren(); return; }
    if (!cmds.length) { out.textContent = ""; info.replaceChildren(); svgBox.replaceChildren(emptyNote("Paste a path's d attribute.")); return; }
    const p = Math.max(0, Math.min(8, Math.round(parseNum(prec.value)) || 0));
    const t = { dx: parseNum(dx.value) || 0, dy: parseNum(dy.value) || 0, sx: Number.isFinite(parseNum(sc.value)) && parseNum(sc.value) !== 0 ? parseNum(sc.value) : 1 };
    let res = t.dx || t.dy || t.sx !== 1 ? D.transformPath(cmds, t) : cmds;
    res = form === "rel" ? D.toRelative(res, p) : D.toAbsolute(res);
    const d = D.serializePath(res, p);
    out.textContent = d;
    const g = D.pathGeometry(res);
    info.replaceChildren(kv("Commands", res.length.toLocaleString()), kv("Size", g ? `${+g.w.toFixed(p)} × ${+g.h.toFixed(p)}` : "—"), kv("Bounding box", g ? `x ${+g.x.toFixed(p)}, y ${+g.y.toFixed(p)}` : "—"),
      kv("Length (approx.)", g ? String(+g.length.toFixed(p)) : "—"), kv("Characters", `${src.value.trim().length.toLocaleString()} → ${d.length.toLocaleString()}`));
    if (g) {
      const pad = Math.max(g.w, g.h) * 0.05 || 1;
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", `${g.x - pad} ${g.y - pad} ${g.w + 2 * pad || 2} ${g.h + 2 * pad || 2}`);
      svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "Path preview");
      const path = document.createElementNS(NS, "path"); path.setAttribute("d", d);
      svg.append(path); svgBox.replaceChildren(svg);
    }
  };
  live([src, prec, dx, dy, sc], run, 150); run();
  return h("div.stack", field("Path data", src), err,
    h("div.grid2", h("div.field", h("span", "Commands"), seg([["abs", "Absolute"], ["rel", "Relative"]], form, (v) => { form = v; ctx.setPref("form", v); run(); }, "Command form")), field("Decimal places", prec), field("Move X", dx), field("Move Y", dy), field("Scale", sc, "Arcs scale exactly only with the same scale on both axes")),
    svgBox, info, h("div.row.wrap", h("strong.grow", "Result"), copyBtn(() => out.textContent, "Copy path"), copyBtn(() => out.textContent && `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${svgBox.querySelector("svg")?.getAttribute("viewBox") || "0 0 24 24"}"><path d="${out.textContent}"/></svg>`, "Copy as SVG")), out);
}

/* ======================================================== check digits */
export function checkdigit(ctx) {
  const code = input({ value: ctx.input?.text ?? "978-0-306-40615-7", "aria-label": "Code to check", class: "input mono", inputmode: "text" });
  // Card and account numbers are checked here: the code is never kept in localStorage (older versions did, so wipe it).
  ctx.forgetPref?.("c");
  const out = h("div.stack");
  const comp = input({ value: "", placeholder: "e.g. 400638133393", "aria-label": "Code without its check digit", class: "input mono" });
  let kind = ctx.pref("kind", "gtin");
  const compOut = h("div");
  const run = () => {
    const r = D.checkCode(code.value);
    out.replaceChildren(...(r.length ? r.map((x) => h("div.r6-check" + (x.ok ? ".ok" : ".bad"), h("strong", x.kind), h("span", x.ok ? "✓ " : "✗ ", x.note), x.formatted ? h("code", x.formatted) : null))
      : [emptyNote("Type an ISBN, EAN/UPC barcode, ISSN, IBAN or any number to Luhn-check.")]));
  };
  const runComp = () => {
    const v = comp.value;
    if (!v.trim()) { compOut.replaceChildren(); return; }
    const d = kind === "gtin" ? D.gtinDigit(v) : kind === "isbn10" ? D.isbn10Digit(v) : kind === "issn" ? D.issnDigit(v) : D.luhnDigit(v);
    const need = { gtin: "7, 11, 12, 13 or 17 digits", isbn10: "the first 9 digits", issn: "the first 7 digits", luhn: "digits" }[kind];
    compOut.replaceChildren(d == null ? h("div.err", `Type ${need}.`) : kvList([kv("Check digit", d, { big: true }), kv("Full code", v.replace(/[\s-]/g, "") + d, { mono: true })]));
  };
  live([code], run, 100); live([comp], runComp, 100);
  run();
  return h("div.stack", field("Code", code, "Spaces and dashes are ignored"), out,
    card(h("h3", "Work out a check digit"), seg([["gtin", "EAN / UPC / ISBN-13"], ["isbn10", "ISBN-10"], ["issn", "ISSN"], ["luhn", "Luhn"]], kind, (v) => { kind = v; ctx.setPref("kind", v); runComp(); }, "Code type"), field("Code without the last digit", comp), compOut),
    h("p.small.muted", "Checked on this device only. A valid check digit only means the code is well-formed, not that the book, product or account exists."));
}
