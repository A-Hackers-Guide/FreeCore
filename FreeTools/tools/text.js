// Text tools: word counter, case converter, find & replace, diff, lorem ipsum, Markdown.
import { h, toast, downloadBlob, debounce } from "../../core/core.js";
import { countText, topWords, CASES, diff as diffLines, lorem as loremGen, markdown as md, escHTML, findRegex, replaceAllText } from "../lib/text.js";
import { offThread, superseded } from "../lib/guard.js";
import { readability as readScore } from "../lib/text3.js";
import { gradeLabel } from "../lib/study5.js";
import { btn, field, input, num, textarea, select, seg, toggle, kv, fmtN, copyText, copyBtn, shareRow, errorBox, card } from "../ui.js";

const fromInput = (ctx, key, def = "") => (ctx.input && ctx.input.text != null ? ctx.input.text : ctx.pref(key, def));

/* ============================================================ word counter */
export function counter(ctx) {
  const ta = textarea({ rows: 10, value: fromInput(ctx, "text"), placeholder: "Type or paste text here…", "aria-label": "Text" });
  const stats = h("div.count-grid");
  const top = h("div.chips.top-words");
  const limits = h("div.small.muted");
  const calc = () => {
    ctx.setPref("text", ta.value.length < 200000 ? ta.value : "");
    const c = countText(ta.value);
    const rd = ta.value.length < 300000 ? readScore(ta.value) : null; // Flesch-Kincaid grade and reading ease
    const mins = (m) => (m < 1 ? `${Math.max(0, Math.round(m * 60))} sec` : `${Math.round(m)} min`);
    stats.replaceChildren(...[["Words", c.words], ["Characters", c.chars], ["Without spaces", c.noSpaces], ["Sentences", c.sentences], ["Paragraphs", c.paragraphs], ["Lines", c.lines], ["Reading time", mins(c.readingMin)], ["Speaking time", mins(c.speakingMin)], ["Bytes (UTF-8)", c.bytes], ["Reading grade (Flesch-Kincaid)", rd ? gradeLabel(rd.fkGrade) : "—"], ["Reading ease (0 hard, 100 easy)", rd ? String(Math.max(0, Math.min(100, Math.round(rd.fleschRE)))) : "—"]]
      .map(([l, v]) => h("div.count-c", h("div.count-v", typeof v === "number" ? fmtN(v) : v), h("div.count-l", l))));
    top.replaceChildren(...topWords(ta.value, 12).map(([w, n]) => h("span.chip", `${w} · ${n}`)));
    const fits = [["Short social post", 280], ["SMS", 160], ["Meta description", 160], ["Long photo caption", 2200]].map(([n, l]) => `${n}: ${c.chars}/${l}${c.chars > l ? " ✗" : " ✓"}`);
    limits.textContent = fits.join(" · ");
  };
  ta.oninput = debounce(calc, 60);
  calc();
  return h("div.stack", ta, stats, limits, h("h3", "Most used words"), top,
    h("div.row.wrap", copyBtn(() => ta.value, "Copy text"),
      copyBtn(() => [...stats.querySelectorAll(".count-c")].map((c) => `${c.querySelector(".count-l").textContent}: ${c.querySelector(".count-v").textContent}`).join("\n"), "Copy counts"),
      btn("delete", "Clear", () => { ta.value = ""; calc(); ta.focus(); }, "ghost sm")));
}

/* =========================================================== case converter */
export { caseTool as case };
function caseTool(ctx) {
  const ta = textarea({ rows: 7, value: fromInput(ctx, "text", "The quick brown fox jumps over the lazy dog"), "aria-label": "Text" });
  const out = textarea({ rows: 7, readonly: true, "aria-label": "Result" });
  let mode = ctx.pref("mode", "title");
  const run = () => { ctx.setPref("text", ta.value); ctx.setPref("mode", mode); out.value = CASES[mode].fn(ta.value); };
  ta.oninput = run;
  const chips = h("div.chips.wrap-chips", Object.entries(CASES).map(([id, c]) => h("button.chip" + (id === mode ? ".on" : ""), { type: "button", onclick: (e) => { mode = id; chips.querySelectorAll(".chip").forEach((x) => x.classList.remove("on")); e.currentTarget.classList.add("on"); run(); } }, c.name)));
  run();
  return h("div.stack", ta, chips, out, h("div.row.wrap", copyBtn(() => out.value, "Copy result", "primary"), btn("upload", "Use as input", () => { ta.value = out.value; run(); }, "ghost sm")));
}

/* =========================================================== find & replace */
export function replace(ctx) {
  const ta = textarea({ rows: 8, value: fromInput(ctx, "text"), placeholder: "Text to search in…", "aria-label": "Text" });
  const find = input({ placeholder: "Find", "aria-label": "Find", value: ctx.pref("find", "") });
  const rep = input({ placeholder: "Replace with", "aria-label": "Replace with", value: ctx.pref("rep", "") });
  let regex = ctx.pref("regex", false), icase = ctx.pref("icase", true), whole = false;
  const preview = h("div.preview.mono");
  const info = h("div.small.muted");
  const err = errorBox();
  const build = () => findRegex(find.value, { regex, icase, whole });
  // Patterns (perhaps from a shared link) run in a worker stopped after 1.5 s, so one that backtracks
  // for ages, like (a+)+$, can't freeze the page.
  const calc = async () => {
    ctx.setPref("find", find.value); ctx.setPref("rep", rep.value); ctx.setPref("regex", regex); ctx.setPref("icase", icase);
    let re;
    try { re = build(); err.show(""); } catch (e) { err.show(e.message); preview.textContent = ""; return; }
    if (!re) { preview.textContent = ta.value.slice(0, 20000); info.textContent = ""; return; }
    const text = ta.value.slice(0, 200000);
    let r;
    try { r = await offThread("./guard.js", "regexScan", [re.source, re.flags, text, { max: 5001, skipEmpty: true }], { key: "text-replace" }); }
    catch (e) { if (superseded(e)) return; err.show(e.message); preview.textContent = text.slice(0, 20000); info.textContent = ""; return; }
    let html = "", last = 0;
    for (const { i, m } of r.matches) { html += escHTML(text.slice(last, i)) + `<mark>${escHTML(m[0])}</mark>`; last = i + m[0].length; }
    html += escHTML(text.slice(last));
    preview.innerHTML = html;
    const n = r.matches.length;
    info.textContent = `${n}${r.more ? "+" : ""} match${n === 1 ? "" : "es"}`;
  };
  const doReplace = async () => {
    if (!find.value) return;
    let r;
    try { r = await offThread("./text.js", "replaceAllText", [ta.value, find.value, rep.value, { regex, icase, whole }], { key: "text-replace-all" }); }
    catch (e) { if (!superseded(e)) err.show(e.message); return; }
    ta.value = r.text;
    toast(r.count ? `Replaced ${r.count} match${r.count === 1 ? "" : "es"}` : "Nothing to replace", { ms: 1500 });
    calc();
  };
  for (const i of [ta, find, rep]) i.oninput = calc;
  calc();
  return h("div.stack",
    h("div.grid2", find, rep),
    h("div.row.wrap", toggle("Regex", regex, (v) => { regex = v; calc(); }), toggle("Ignore case", icase, (v) => { icase = v; calc(); }), toggle("Whole words", whole, (v) => { whole = v; calc(); })),
    err, ta, info, h("div.row.wrap", btn("check", "Replace all", doReplace, "primary"), copyBtn(() => ta.value, "Copy text")),
    h("details", { open: true }, h("summary", "Matches"), preview));
}

/* =================================================================== diff */
export function diff(ctx) {
  const a = textarea({ rows: 10, value: ctx.pref("a", "The quick brown fox\njumps over\nthe lazy dog."), "aria-label": "Original text" });
  const b = textarea({ rows: 10, value: ctx.pref("b", "The quick red fox\njumps over\nthe lazy dog!\nThe end."), "aria-label": "Changed text" });
  let mode = "line", ic = false, iw = false, last = [];
  const out = h("div.diff-out.mono");
  // Line mode copies as "+ added / - removed / unchanged" lines; word and character mode as [-old-]{+new+}.
  const diffText = () => mode === "line" ? last.map((e) => (e.op === "=" ? "  " : e.op + " ") + e.text).join("\n")
    : last.map((e) => (e.op === "=" ? e.text : e.op === "+" ? `{+${e.text}+}` : `[-${e.text}-]`)).join("");
  const sum = h("div.small.muted");
  const calc = () => {
    ctx.setPref("a", a.value.length < 100000 ? a.value : ""); ctx.setPref("b", b.value.length < 100000 ? b.value : "");
    const d = (last = diffLines(a.value, b.value, { mode, ignoreCase: ic, ignoreSpace: iw }));
    const add = d.filter((x) => x.op === "+").length, del = d.filter((x) => x.op === "-").length;
    sum.textContent = add || del ? `${add} added · ${del} removed (${mode === "line" ? "lines" : mode === "word" ? "words" : "characters"})` : "The texts are identical.";
    // Drawing more rows than this freezes phones; "Copy differences" still has everything.
    const MAXROWS = mode === "line" ? 5000 : 20000;
    if (d.length > MAXROWS) sum.textContent += ` · showing the first ${fmtN(MAXROWS)} of ${fmtN(d.length)} pieces`;
    if (mode === "line") out.replaceChildren(...d.slice(0, MAXROWS).map((e) => h("div.dl." + ({ "+": "add", "-": "del", "=": "eq" })[e.op], h("span.dm", e.op === "=" ? " " : e.op), e.text || " ")));
    else out.replaceChildren(h("div.dw", ...d.slice(0, MAXROWS).map((e) => (e.op === "=" ? document.createTextNode(e.text) : h(e.op === "+" ? "ins" : "del", e.text)))));
  };
  a.oninput = b.oninput = debounce(calc, 150);
  calc();
  return h("div.stack",
    h("div.grid2", field("Original", a), field("Changed", b)),
    h("div.row.wrap", seg([["line", "Lines"], ["word", "Words"], ["char", "Characters"]], mode, (m) => { mode = m; calc(); }, "Compare by"),
      toggle("Ignore case", ic, (v) => { ic = v; calc(); }), toggle("Ignore spaces", iw, (v) => { iw = v; calc(); }),
      btn("sort", "Swap", () => { [a.value, b.value] = [b.value, a.value]; calc(); }, "ghost sm"), copyBtn(diffText, "Copy differences")),
    sum, out);
}

/* ============================================================== lorem ipsum */
export function lorem(ctx) {
  let kind = ctx.pref("kind", "paragraphs"), classic = true;
  const count = num({ value: String(ctx.pref("count", 3)), "aria-label": "How many", style: "max-width:100px" });
  const out = textarea({ rows: 12, readonly: true, "aria-label": "Generated text" });
  const gen = () => { const n = Math.max(1, Math.min(500, parseInt(count.value) || 1)); ctx.setPref("kind", kind); ctx.setPref("count", n); out.value = loremGen({ kind, count: n, classic }); };
  count.oninput = gen;
  gen();
  return h("div.stack",
    h("div.row.wrap", count, seg([["paragraphs", "Paragraphs"], ["sentences", "Sentences"], ["words", "Words"], ["list", "List items"]], kind, (k) => { kind = k; gen(); }, "Kind"),
      toggle("Start with “Lorem ipsum”", classic, (v) => { classic = v; gen(); })),
    out, h("div.row.wrap", copyBtn(() => out.value, "Copy", "primary"), btn("shuffle", "New text", gen, "ghost sm"),
      btn("download", "Copy as HTML", () => copyText(out.value.split(/\n\n/).map((p) => kind === "list" ? "<ul>\n" + p.split("\n").map((l) => `  <li>${escHTML(l.replace(/^- /, ""))}</li>`).join("\n") + "\n</ul>" : `<p>${escHTML(p)}</p>`).join("\n")), "ghost sm")));
}

/* ================================================================ markdown */
const SAMPLE = `# Hello, Markdown

Write **bold**, *italic*, ~~struck~~ and \`code\`.

- Lists
- [x] Task lists
- [Links](https://example.com)

> Quotes look like this.

| Tool | Free? |
|------|:-----:|
| FreeTools | yes |

\`\`\`
code blocks
\`\`\`
`;
export async function markdown(ctx) {
  const src = textarea({ rows: 18, value: ctx.input?.text ?? (await ctx.saved.get("markdown", SAMPLE)), "aria-label": "Markdown", class: "input ta md-src" });
  const view = h("div.md-view.prose");
  let layout = ctx.pref("layout", "split");
  const wrap = h("div.md-wrap");
  const render = () => { view.innerHTML = md(src.value); };
  const saveDraft = debounce(() => ctx.saved.set("markdown", src.value), 600);
  src.oninput = () => { render(); saveDraft(); };
  const setLayout = (l) => { layout = l; ctx.setPref("layout", l); wrap.dataset.layout = l; };
  setLayout(layout);
  render();
  wrap.append(src, view);
  return h("div.stack",
    h("div.row.wrap", seg([["split", "Side by side"], ["edit", "Write"], ["view", "Preview"]], layout, setLayout, "Layout"), h("span.grow"),
      copyBtn(() => src.value, "Copy Markdown"), copyBtn(() => md(src.value), "Copy HTML"),
      btn("download", ".md", () => downloadBlob(new Blob([src.value], { type: "text/markdown" }), "document.md"), "ghost sm"),
      btn("download", ".html", () => downloadBlob(new Blob([`<!doctype html><meta charset="utf-8"><title>Document</title><style>body{font:16px/1.6 system-ui;max-width:760px;margin:40px auto;padding:0 16px}pre{background:#f4f4f4;padding:12px;overflow:auto}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px 8px}blockquote{border-left:4px solid #ccc;margin:0;padding-left:12px;color:#555}</style>\n${md(src.value)}`], { type: "text/html" }), "document.html"), "ghost sm")),
    wrap);
}
