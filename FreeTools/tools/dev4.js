// FreeTools round 4 (dev4): developer & admin tools (ports, .gitignore,
// licence chooser, Compose/Kubernetes lint, Dockerfile lint, curl converter,
// git cheat sheet, commit messages, ASCII table, redirects) and accessibility
// tools (dyslexia-friendly reader, contrast fixer, alt-text helper, HTML a11y
// lint, plain-language checker). Logic: lib/dev4.js and lib/a11y4.js.
import { h, toast, debounce, downloadBlob } from "../../core/core.js";
import * as D from "../lib/dev4.js";
import * as A from "../lib/a11y4.js";
import { parseColor, contrast, toHex } from "../lib/color.js";
import { btn, field, input, textarea, seg, toggle, select, range, copyBtn, card, emptyNote, table, fmtN } from "../ui.js";

const issueList = (issues, okText = "No problems found.") => {
  if (!issues.length) return h("div.r4-issues", h("div.r4-issue.ok", h("span.r4-lvl", "OK"), h("span", okText)));
  const order = { error: 0, warn: 1, info: 2, ok: 3 };
  return h("div.r4-issues", issues.slice().sort((a, b) => (order[a.level] ?? 2) - (order[b.level] ?? 2) || (a.line || 0) - (b.line || 0)).map((i) =>
    h("div.r4-issue." + (i.level || "info"), h("span.r4-lvl", { error: "Error", warn: "Warning", info: "Tip", ok: "OK" }[i.level] || "Tip"), i.line ? h("span.r4-line", `line ${i.line}`) : null, h("span", i.msg))));
};
// Plain-text version of an issue list, for the "Copy report" buttons.
const reportText = (issues) => issues.map((i) => `${{ error: "Error", warn: "Warning", info: "Tip", ok: "OK" }[i.level] || "Tip"}${i.line ? ` (line ${i.line})` : ""}: ${i.msg}`).join("\n");
const copyReport = (get) => copyBtn(() => reportText(get()) || "No problems found.", "Copy report");
const counts = (issues) => {
  const e = issues.filter((i) => i.level === "error").length, w = issues.filter((i) => i.level === "warn").length, t = issues.filter((i) => i.level === "info").length;
  return h("p.small.muted", `${e} error${e === 1 ? "" : "s"} · ${w} warning${w === 1 ? "" : "s"} · ${t} tip${t === 1 ? "" : "s"}`);
};

/* ================================================================ ports */
export function ports(ctx) {
  const q = input({ type: "search", placeholder: "Port number or name (e.g. 5432, redis, ssh)", "aria-label": "Search ports", value: ctx.pref("q", "") });
  const out = h("div");
  const render = () => {
    ctx.setPref("q", q.value);
    const rows = D.searchPorts(q.value);
    out.replaceChildren(rows.length ? table([["Port", "Proto", "Service", "Notes"], ...rows.map((p) => [String(p[0]), p[1], p[2], p[3]])], { cls: "r4-table" }) : emptyNote("No well-known port matches. Ports 49152–65535 are dynamic / private."));
  };
  q.addEventListener("input", debounce(render, 80));
  render();
  return h("div.stack", q, out, h("p.small.muted", "0–1023: well-known (need admin to listen on most systems) · 1024–49151: registered · 49152–65535: dynamic."));
}

/* ============================================================ gitignore */
export function gitignore(ctx) {
  const chosen = new Set(ctx.pref("keys", ["Node", "Secrets"]));
  const extra = textarea({ rows: 3, placeholder: "Your own lines (one per line)", "aria-label": "Extra lines", value: ctx.pref("extra", "") });
  const out = h("pre.r4-out");
  const render = () => { ctx.setPref("keys", [...chosen]); ctx.setPref("extra", extra.value); out.textContent = D.buildGitignore(Object.keys(D.GITIGNORE).filter((k) => chosen.has(k)), extra.value) || "# Pick what your project uses"; };
  const chips = h("div.chips.wrap-chips", Object.keys(D.GITIGNORE).map((k) => h("button.chip" + (chosen.has(k) ? ".on" : ""), { type: "button", "aria-pressed": String(chosen.has(k)), onclick: (e) => { chosen.has(k) ? chosen.delete(k) : chosen.add(k); e.currentTarget.classList.toggle("on", chosen.has(k)); e.currentTarget.setAttribute("aria-pressed", String(chosen.has(k))); render(); } }, k)));
  extra.addEventListener("input", debounce(render, 150));
  render();
  return h("div.stack", h("p.small.muted", "Pick languages, frameworks, editors and systems:"), chips, field("Extra", extra), out,
    h("div.row.wrap", copyBtn(() => out.textContent, "Copy", "primary"), btn("download", "Save .gitignore", () => downloadBlob(new Blob([out.textContent], { type: "text/plain" }), ".gitignore"), "ghost sm")));
}

/* ============================================================== licence */
export function license(ctx) {
  const st = { content: ctx.pref("content", false), copyleft: ctx.pref("copyleft", "none"), patent: ctx.pref("patent", false), publicDomain: ctx.pref("pd", false) };
  const out = h("div.stack");
  const T = D.LICENSE_TERMS;
  const render = () => {
    const list = D.chooseLicense(st);
    out.replaceChildren(...(list.length ? list.map((l) => card(h("h3", l.name, h("small.muted", ` · ${l.id} · ${l.kind}`)), h("p", l.summary),
      h("div.r4-lic", h("div", h("strong.r4-good", "Can"), h("ul", l.p.map((x) => h("li", T[x] || x)))), h("div", h("strong.r4-mid", "Must"), h("ul", l.c.length ? l.c.map((x) => h("li", T[x] || x)) : h("li", "Nothing"))), h("div", h("strong.r4-bad", "Can't / no"), h("ul", l.l.map((x) => h("li", T[x] || x))))),
      h("div.row.wrap", copyBtn(l.id, "Copy SPDX id"), copyBtn(`SPDX-License-Identifier: ${l.id}`, "Copy file header")))) : [emptyNote("No licence matches all of those. Try relaxing an answer.")]));
  };
  const save = () => { ctx.setPref("content", st.content); ctx.setPref("copyleft", st.copyleft); ctx.setPref("patent", st.patent); ctx.setPref("pd", st.publicDomain); render(); };
  render();
  return h("div.stack",
    seg([["code", "Code"], ["content", "Writing, art, data"]], st.content ? "content" : "code", (v) => { st.content = v === "content"; save(); }, "What are you licensing?"),
    toggle("Give it to the public domain (no conditions)", st.publicDomain, (v) => { st.publicDomain = v; save(); }),
    seg([["none", "No, anything goes"], ["weak", "Changes to my files"], ["strong", "Whole programs"], ["network", "Even web services"]], st.copyleft, (v) => { st.copyleft = v; save(); }, "Must others share their changes? (code)"),
    toggle("I want an explicit patent grant (code)", st.patent, (v) => { st.patent = v; save(); }),
    out, h("p.small.muted.disclaimer", "Short plain-language summaries written for this tool, not legal advice and not the licence text. Read the full licence before choosing."));
}

/* ======================================================= compose / k8s lint */
const COMPOSE_SAMPLE = `services:
  web:
    image: nginx:latest
    ports:
      - 80:80
    environment:
      DB_PASSWORD: hunter2
    depends_on:
      - db
  db:
    image: postgres
    restart: always
`;
export function k8slint(ctx) {
  let mode = ctx.pref("mode", "auto");
  const src = textarea({ rows: 14, spellcheck: "false", class: "mono", "aria-label": "YAML", value: ctx.pref("src", COMPOSE_SAMPLE) });
  const out = h("div.stack");
  let last = [];
  const run = () => {
    ctx.setPref("src", src.value);
    last = [];
    if (!src.value.trim()) { out.replaceChildren(emptyNote("Paste a docker-compose.yml or Kubernetes manifest.")); return; }
    const r = D.lintYamlDocs(src.value, mode);
    last = r.issues;
    out.replaceChildren(h("p.small", `Checked as ${r.mode === "k8s" ? "Kubernetes" : "Docker Compose"} · ${r.docs.length} document${r.docs.length === 1 ? "" : "s"}`), counts(r.issues), issueList(r.issues));
  };
  src.addEventListener("input", debounce(run, 250));
  run();
  return h("div.stack", seg([["auto", "Detect"], ["compose", "Compose"], ["k8s", "Kubernetes"]], mode, (v) => { mode = v; ctx.setPref("mode", v); run(); }, "Kind"), src, out, copyReport(() => last),
    h("p.small.muted", "Checks common mistakes (latest tags, plain-text secrets, missing limits and probes, removed APIs, tabs, duplicate keys). It reads the file only; nothing is run."));
}

/* ========================================================= dockerfile lint */
const DOCKER_SAMPLE = `FROM node
RUN apt-get update
RUN apt-get install -y curl
ADD . /app
WORKDIR /app
RUN npm install
ENV API_KEY=abc123
EXPOSE 3000
CMD npm start
`;
export function dockerlint(ctx) {
  const src = textarea({ rows: 14, spellcheck: "false", class: "mono", "aria-label": "Dockerfile", value: ctx.pref("src", DOCKER_SAMPLE) });
  const out = h("div.stack");
  let last = [];
  const run = () => {
    ctx.setPref("src", src.value);
    if (!src.value.trim()) { last = []; out.replaceChildren(emptyNote("Paste a Dockerfile to check it.")); return; }
    const r = (last = D.lintDockerfile(src.value));
    out.replaceChildren(counts(r), issueList(r));
  };
  src.addEventListener("input", debounce(run, 250));
  run();
  return h("div.stack", src, out, copyReport(() => last));
}

/* ================================================================= curl */
export function curl(ctx) {
  const src = textarea({ rows: 6, spellcheck: "false", class: "mono", "aria-label": "curl command", value: ctx.pref("src", `curl -X POST https://api.example.com/v1/items \\\n  -H 'Content-Type: application/json' \\\n  -H 'Authorization: Bearer TOKEN' \\\n  -d '{"name":"Widget","qty":3}'`) });
  let target = ctx.pref("to", "fetch");
  const out = h("pre.r4-out"), err = h("p.r4-warn");
  const run = () => {
    ctx.setPref("src", src.value); err.textContent = "";
    try {
      const req = D.parseCurl(src.value);
      out.textContent = target === "fetch" ? D.toFetch(req) : target === "python" ? D.toPython(req) : D.toCurl(req);
    } catch (e) { out.textContent = ""; err.textContent = e.message; }
  };
  src.addEventListener("input", debounce(run, 150));
  run();
  return h("div.stack", src, seg([["fetch", "JavaScript fetch"], ["python", "Python requests"], ["curl", "Tidy curl"]], target, (v) => { target = v; ctx.setPref("to", v); run(); }, "Convert to"), err, out, copyBtn(() => out.textContent, "Copy code", "primary"),
    h("p.small.muted", "Converted on this device; the request is never sent. Supports -X -H -d/--data* --json -F -u -A -e -b -L -k --compressed."));
}

/* ============================================================== git sheet */
export function gitcheat(ctx) {
  const q = input({ type: "search", placeholder: "What do you want to do? (undo, branch, stash…)", "aria-label": "Search git commands" });
  const out = h("div.stack");
  const render = () => {
    const s = q.value.trim().toLowerCase(), groups = new Map();
    for (const [g, task, cmd] of D.GIT) if (!s || `${g} ${task} ${cmd}`.toLowerCase().includes(s)) { if (!groups.has(g)) groups.set(g, []); groups.get(g).push([task, cmd]); }
    out.replaceChildren(...(groups.size ? [...groups].map(([g, rows]) => card(h("h3", g), ...rows.map(([task, cmd]) => h("div.r4-git", h("div.small", task), h("div.r4-gitcmd", h("code", cmd), copyBtn(cmd, "Copy")))))) : [emptyNote("Nothing matches.")]));
  };
  q.addEventListener("input", debounce(render, 80));
  render();
  return h("div.stack", q, out);
}

/* =========================================================== commit message */
export function commitmsg(ctx) {
  const st = { type: ctx.pref("type", "feat"), breaking: false };
  const scope = input({ placeholder: "scope (optional), e.g. api", "aria-label": "Scope" }), subject = input({ placeholder: "short description, e.g. add CSV export", "aria-label": "Description" });
  const body = textarea({ rows: 3, placeholder: "Why this change? (optional)", "aria-label": "Body" }), note = input({ placeholder: "What breaks and how to migrate", "aria-label": "Breaking change note" }), issues = input({ placeholder: "Issues, e.g. 42 101", "aria-label": "Issues" });
  const out = h("pre.r4-out"), check = h("div"), noteRow = field("Breaking change", note);
  const paste = textarea({ rows: 4, placeholder: "…or paste an existing message to check it", "aria-label": "Message to check" }), pasteOut = h("div");
  const run = () => {
    out.textContent = D.buildCommit({ ...st, scope: scope.value, subject: subject.value || "describe the change", body: body.value, breakingNote: note.value, issues: issues.value });
    check.replaceChildren(issueList(D.checkCommit(out.textContent).filter((i) => subject.value || !/description/.test(i.msg)), "Follows Conventional Commits."));
    noteRow.hidden = !st.breaking;
  };
  for (const el of [scope, subject, body, note, issues]) el.addEventListener("input", run);
  paste.addEventListener("input", debounce(() => pasteOut.replaceChildren(paste.value.trim() ? issueList(D.checkCommit(paste.value.trim()), "Follows Conventional Commits.") : ""), 150));
  run();
  return h("div.stack", field("Type", select(Object.entries(D.COMMIT_TYPES).map(([k, v]) => [k, `${k}: ${v}`]), st.type, (v) => { st.type = v; ctx.setPref("type", v); run(); }, { "aria-label": "Type" })),
    h("div.grid2", field("Scope", scope), field("Description", subject)), field("Body", body), toggle("Breaking change", false, (v) => { st.breaking = v; run(); }), noteRow, field("Issues", issues),
    out, h("div.row.wrap", copyBtn(() => out.textContent, "Copy message", "primary"), copyBtn(() => `git commit -m ${JSON.stringify(out.textContent.split("\n\n")[0])}${out.textContent.split("\n\n").slice(1).map((p) => " -m " + JSON.stringify(p)).join("")}`, "Copy git command")), check,
    card(h("h3", "Check a message"), paste, pasteOut));
}

/* ============================================================ ASCII table */
export function asciitable(ctx) {
  let show = ctx.pref("show", "all");
  const q = input({ type: "search", placeholder: "Find a character, code or name", "aria-label": "Search ASCII" });
  const out = h("div");
  const all = D.asciiTable();
  const render = () => {
    const s = q.value.trim().toLowerCase();
    const rows = all.filter((r) => (show === "all" || (show === "printable" ? !r.control : r.control)) && (!s || r.char.toLowerCase() === s || String(r.dec) === s || r.hex.toLowerCase() === s.replace(/^0x/, "") || r.desc.toLowerCase().includes(s) || (s.length > 1 && r.char.toLowerCase().includes(s))));
    out.replaceChildren(rows.length ? table([["Char", "Dec", "Hex", "Oct", "Binary", "Notes"], ...rows.map((r) => [r.char, String(r.dec), "0x" + r.hex, r.oct, r.bin, [r.desc, r.caret, r.html].filter(Boolean).join(" · ")])], { cls: "r4-table mono" }) : emptyNote("No match."));
  };
  q.addEventListener("input", debounce(render, 80));
  render();
  return h("div.stack", h("div.row.wrap", q, seg([["all", "All"], ["printable", "Printable"], ["control", "Control"]], show, (v) => { show = v; ctx.setPref("show", v); render(); }, "Show")), out);
}

/* ============================================================== redirects */
export function redirects(ctx) {
  const src = textarea({ rows: 6, spellcheck: "false", class: "mono", "aria-label": "Redirect rules", value: ctx.pref("src", "# from  to  [code]\n/old-page  /new-page\n/blog/2019/hello  https://example.com/hello  302\n/gone  -  410") });
  let target = ctx.pref("to", "nginx");
  const out = h("pre.r4-out"), err = h("p.r4-warn");
  const run = () => { ctx.setPref("src", src.value); err.textContent = ""; try { out.textContent = D.redirectConfig(D.parseRedirects(src.value), target); } catch (e) { out.textContent = ""; err.textContent = e.message; } };
  src.addEventListener("input", debounce(run, 150));
  run();
  return h("div.stack", src, h("p.small.muted", "One rule per line: from, to, and optionally 301 (default, permanent), 302/307 (temporary), 308 or 410 (gone)."),
    seg([["nginx", "nginx"], ["apache", "Apache .htaccess"], ["netlify", "_redirects file (static hosts)"], ["caddy", "Caddy"], ["vercel", "JSON redirects array"], ["html", "HTML meta"]], target, (v) => { target = v; ctx.setPref("to", v); run(); }, "Output"),
    err, out, copyBtn(() => out.textContent, "Copy", "primary"));
}

/* ========================================================= accessibility */
export function dyslexia(ctx) {
  const st = { font: ctx.pref("font", "sans"), size: ctx.pref("size", 20), spacing: ctx.pref("spacing", 0.12), line: ctx.pref("line", 1.8), bold: ctx.pref("bold", true), chunk: ctx.pref("chunk", true), tint: ctx.pref("tint", "cream"), ruler: ctx.pref("ruler", false) };
  const src = textarea({ rows: 5, "aria-label": "Text to read", value: ctx.pref("src", "Paste any text here. Reading can be easier with larger letters, more space between letters and lines, a soft background tint and shorter paragraphs. Bold word starts give the eye an anchor. A reading ruler helps keep your place on long pages.") });
  const view = h("div.r4-read", { tabindex: "0", "aria-label": "Easier-to-read text" });
  const ruler = h("div.r4-ruler", { hidden: true, "aria-hidden": "true" });
  const tints = { none: ["var(--panel)", "var(--text)"], cream: ["#fdf6e3", "#2b2b2b"], blue: ["#e6f0fa", "#1f2a36"], green: ["#eaf5e6", "#22301f"], peach: ["#fde9dc", "#33251f"], grey: ["#2b2d31", "#e8e8e8"] };
  const fonts = { sans: "Verdana, Tahoma, 'Trebuchet MS', 'DejaVu Sans', sans-serif", round: "'Comic Sans MS', 'Comic Neue', Chilanka, 'Segoe Print', cursive", mono: "ui-monospace, Consolas, 'DejaVu Sans Mono', monospace", serif: "Georgia, 'Sitka Text', 'DejaVu Serif', serif" };
  const render = () => {
    for (const [k, v] of Object.entries(st)) ctx.setPref(k, v);
    ctx.setPref("src", src.value);
    const [bg, fg] = tints[st.tint];
    Object.assign(view.style, { fontFamily: fonts[st.font], fontSize: st.size + "px", letterSpacing: st.spacing + "em", wordSpacing: st.spacing * 2 + "em", lineHeight: st.line, background: bg, color: fg });
    const paras = st.chunk ? A.chunkParagraphs(src.value, 2) : src.value.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
    view.replaceChildren(...paras.map((p) => h("p", st.bold ? p.split(/(\s+)/).map((w) => { if (/^\s+$/.test(w)) return w; const [a, b] = A.boldSplit(w); return [h("b", a), b]; }) : p)));
    ruler.hidden = !st.ruler;
  };
  view.addEventListener("pointermove", (e) => { if (!st.ruler) return; const r = view.getBoundingClientRect(); ruler.style.top = Math.max(0, e.clientY - r.top - st.size * st.line * 0.75) + "px"; ruler.style.height = st.size * st.line * 1.5 + "px"; });
  src.addEventListener("input", debounce(render, 120));
  render();
  return h("div.stack", src,
    h("div.row.wrap", seg([["sans", "Wide sans"], ["round", "Rounded"], ["serif", "Serif"], ["mono", "Mono"]], st.font, (v) => { st.font = v; render(); }, "Font"),
      seg([["none", "None"], ["cream", "Cream"], ["blue", "Blue"], ["green", "Green"], ["peach", "Peach"], ["grey", "Dark"]], st.tint, (v) => { st.tint = v; render(); }, "Tint")),
    h("div.grid3", field("Size", range(14, 40, 1, st.size, (v) => { st.size = v; render(); }, "Text size")), field("Letter spacing", range(0, 0.35, 0.01, st.spacing, (v) => { st.spacing = v; render(); }, "Letter spacing")), field("Line height", range(1.2, 2.6, 0.1, st.line, (v) => { st.line = v; render(); }, "Line height"))),
    h("div.row.wrap", toggle("Bold word starts", st.bold, (v) => { st.bold = v; render(); }), toggle("Short paragraphs", st.chunk, (v) => { st.chunk = v; render(); }), toggle("Reading ruler", st.ruler, (v) => { st.ruler = v; render(); })),
    h("div.r4-readwrap", view, ruler),
    h("p.small.muted", "Everyone reads differently: try settings until the text feels calm. Nothing leaves this device."));
}

export function contrastfix(ctx) {
  const fg = input({ value: ctx.pref("fg", "#8a8f98"), "aria-label": "Text colour", spellcheck: "false" }), bg = input({ value: ctx.pref("bg", "#ffffff"), "aria-label": "Background colour", spellcheck: "false" });
  const fgP = h("input", { type: "color", "aria-label": "Pick text colour" }), bgP = h("input", { type: "color", "aria-label": "Pick background colour" });
  let target = ctx.pref("target", 4.5);
  const out = h("div.stack");
  const sample = (f, b, label, ratio) => h("div.r4-cfix", { style: { color: f, background: b } }, h("strong", label), h("span", ` ${fmtN(ratio, { max: 2 })}:1`), h("div.small", "The quick brown fox jumps over the lazy dog."));
  const run = () => {
    ctx.setPref("fg", fg.value); ctx.setPref("bg", bg.value);
    const F = parseColor(fg.value), B = parseColor(bg.value);
    if (!F || !B) { out.replaceChildren(h("p.r4-warn", "Use colours like #336699, rgb(51 102 153) or a name.")); return; }
    fgP.value = toHex(F).slice(0, 7); bgP.value = toHex(B).slice(0, 7);
    const ratio = contrast(F, B), r = A.fixPair(fg.value, bg.value, target);
    const rows = [sample(fg.value, bg.value, ratio >= target ? "Passes" : "Original", ratio)];
    if (ratio < target) {
      if (r.text.color) rows.push(h("div.r4-cfixrow", sample(r.text.color, bg.value, `Text → ${r.text.color}`, r.text.ratio), copyBtn(r.text.color, "Copy")));
      for (const alt of r.text.alternatives || []) rows.push(h("div.r4-cfixrow", sample(alt.color, bg.value, `Text ${alt.dir} → ${alt.color}`, alt.ratio), copyBtn(alt.color, "Copy")));
      if (r.background.color) rows.push(h("div.r4-cfixrow", sample(fg.value, r.background.color, `Background → ${r.background.color}`, r.background.ratio), copyBtn(r.background.color, "Copy")));
      if (!r.text.color && !r.background.color) rows.push(h("p.r4-warn", "Can't reach that ratio by changing one colour; change both."));
    }
    out.replaceChildren(h("div.r4-lvls", A.LEVELS.map(([n, t]) => h("span.chip" + (ratio >= t ? ".on" : ""), `${ratio >= t ? "✓" : "✗"} ${n} (${t}:1)`))), ...rows);
  };
  fgP.addEventListener("input", () => { fg.value = fgP.value; run(); }); bgP.addEventListener("input", () => { bg.value = bgP.value; run(); });
  for (const el of [fg, bg]) el.addEventListener("input", debounce(run, 150));
  run();
  return h("div.stack", h("div.grid2", field("Text", h("div.row", fgP, fg)), field("Background", h("div.row", bgP, bg))),
    seg([[3, "3:1 large / UI"], [4.5, "4.5:1 AA"], [7, "7:1 AAA"]], target, (v) => { target = Number(v); ctx.setPref("target", target); run(); }, "Target"), out,
    h("p.small.muted", "Suggestions keep the hue and change only lightness (OKLCH), so your brand colour still feels the same."));
}

export function alttext(ctx) {
  const alt = textarea({ rows: 2, "aria-label": "Alt text", placeholder: "Type your alt text", value: ctx.pref("alt", "image of IMG_2041.jpg") });
  const near = input({ "aria-label": "Nearby caption or link text", placeholder: "Nearby caption / text (optional)" });
  let deco = false;
  const out = h("div"), code = h("pre.r4-out.small"), cnt = h("span.small.muted");
  const run = () => {
    ctx.setPref("alt", alt.value);
    const res = A.checkAlt(alt.value, { decorative: deco, context: near.value });
    out.replaceChildren(issueList(res.filter((r) => r.level !== "ok"), res.find((r) => r.level === "ok")?.msg || "Looks good."));
    cnt.textContent = `${alt.value.trim().length} characters`;
    code.textContent = `<img src="photo.jpg" alt="${deco ? "" : alt.value.trim().replace(/"/g, "&quot;")}">`;
  };
  for (const el of [alt, near]) el.addEventListener("input", debounce(run, 120));
  run();
  return h("div.stack", field("Alt text", alt), cnt, field("Nearby text", near), toggle("This image is only decoration", false, (v) => { deco = v; run(); }), out, code, copyBtn(() => code.textContent, "Copy HTML"),
    card(h("h3", "Checklist"), h("ul.r4-checklist", A.ALT_CHECKLIST.map((c) => h("li", h("label", h("input", { type: "checkbox" }), " ", c))))));
}

const HTML_SAMPLE = `<html>
<head><title>Shop</title><meta name="viewport" content="width=device-width, user-scalable=no"></head>
<body>
  <h1>Welcome</h1>
  <h3>Offers</h3>
  <img src="sale.png">
  <a href="/deals">click here</a>
  <input type="email" placeholder="Email">
  <button><svg></svg></button>
  <div onclick="buy()">Buy</div>
</body>
</html>`;
export function htmla11y(ctx) {
  const src = textarea({ rows: 14, spellcheck: "false", class: "mono", "aria-label": "HTML", value: ctx.pref("src", HTML_SAMPLE) });
  const out = h("div.stack");
  let last = [];
  const run = () => {
    ctx.setPref("src", src.value);
    if (!src.value.trim()) { last = []; out.replaceChildren(emptyNote("Paste some HTML to check it.")); return; }
    const r = (last = A.lintHTML(src.value));
    out.replaceChildren(counts(r), issueList(r));
  };
  src.addEventListener("input", debounce(run, 250));
  run();
  return h("div.stack", src, out, copyReport(() => last), h("p.small.muted", "A quick static check of the markup (labels, alt, headings, links, buttons, zoom, focus). It can't test real screen-reader output or keyboard behaviour; test those by hand too."));
}

export function plainlang(ctx) {
  const src = textarea({ rows: 8, "aria-label": "Text", value: ctx.pref("src", "In order to facilitate the processing of your application, it is essential that the form is submitted prior to the deadline. Please be advised that applications received subsequent to this date will not be considered due to the fact that numerous requests have been received.") });
  const marked = h("div.r4-plain"), list = h("div.stack"), stats = h("p.small.muted");
  const run = () => {
    ctx.setPref("src", src.value);
    const t = src.value, hits = A.plainCheck(t), parts = [];
    let pos = 0;
    for (const x of hits) { if (x.index < pos) continue; parts.push(t.slice(pos, x.index), h("mark.r4-m-" + x.kind, { title: x.suggestion }, t.slice(x.index, x.index + x.length))); pos = x.index + x.length; }
    parts.push(t.slice(pos));
    marked.replaceChildren(...parts);
    const words = hits.filter((x) => x.kind === "word"), seen = new Set();
    list.replaceChildren(...(hits.length ? [
      ...words.filter((x) => !seen.has(x.text.toLowerCase()) && seen.add(x.text.toLowerCase())).map((x) => h("div.r4-issue.info", h("span.r4-lvl", "Word"), h("span", h("s", x.text), " → ", h("strong", x.suggestion)))),
      ...hits.filter((x) => x.kind === "passive").map((x) => h("div.r4-issue.warn", h("span.r4-lvl", "Passive"), h("span", `“${x.text}”: ${x.suggestion}`))),
      ...hits.filter((x) => x.kind === "long").map((x) => h("div.r4-issue.warn", h("span.r4-lvl", "Long"), h("span", x.suggestion))),
    ] : [h("div.r4-issue.ok", h("span.r4-lvl", "OK"), h("span", "Nice and plain."))]));
    const nw = (t.match(/[A-Za-z0-9']+/g) || []).length, ns = t.split(/(?<=[.!?])\s+/).filter((s) => s.trim()).length;
    stats.textContent = ns ? `${nw} words · ${ns} sentence${ns === 1 ? "" : "s"} · ${fmtN(nw / ns, { max: 1 })} words per sentence (aim for 15–20)` : "Paste some text to check it.";
  };
  src.addEventListener("input", debounce(run, 200));
  run();
  return h("div.stack", src, stats, h("div.r4-legend.small", h("mark.r4-m-word", "wordy"), " ", h("mark.r4-m-passive", "passive"), " ", h("mark.r4-m-long", "long sentence")), marked, list);
}
