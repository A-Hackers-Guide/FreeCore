// FreeNotes' own small Markdown renderer + helpers. Pure (no DOM), safe by
// construction: raw HTML is always escaped and only safe URL schemes survive.
//
// Supports: ATX headings, paragraphs (single newlines become <br>), **bold**,
// *italic* / _italic_, ~~strike~~, ==highlight==, `code`, fenced code blocks
// (with a copy button), > quotes and > [!note] callouts, nested - * + and 1.
// lists, task lists (- [ ] / - [x], each checkbox knows its source line),
// GFM tables with alignment, links, autolinks, images (incl. att:ID
// attachments), horizontal rules, [[wiki links]] / [[target|alias]], #tags,
// backslash escapes, code highlighting, ```flow diagrams, $math$ / $$math$$,
// collapsible callouts (> [!note]- / [!note]+), link cards (@[Title](url)),
// block ids (" ^id", hidden) and block references ((id)).

// Round 6: maths, charts/diagrams and code highlighting (~49 KB) load on first
// use. Until they arrive, render() emits a plain placeholder (the source text,
// tagged data-lazy) and starts loading them; upgradeLazy() swaps placeholders
// for the real rendering once loaded (automatically for everything in the
// document, and again by hydrate() for HTML inserted later). In Node (tests,
// tools) they load up front with a top-level await, so render() stays fully
// synchronous there.
let R = null, loadingR = null;
export const renderersReady = () => !!R;
export function loadRenderers() {
  if (R) return Promise.resolve(R);
  if (!loadingR) {
    loadingR = Promise.all([import("./highlight.js"), import("./charts.js"), import("./math.js")]).then(([a, b, c]) => {
      R = { highlight: a.highlight, renderDiagram: b.renderDiagram, renderMath: c.renderMath };
      if (typeof document !== "undefined") { upgradeLazy(document); try { dispatchEvent(new Event("fn:renderers")); } catch {} }
      return R;
    }, (e) => { loadingR = null; throw e; });
  }
  return loadingR;
}
const want = () => { if (!R && typeof document !== "undefined") loadRenderers().catch((e) => console.error(e)); };
if (typeof document === "undefined") await loadRenderers();
const renderMath = (tex, display) => {
  if (R) return R.renderMath(tex, display);
  want();
  return `<span class="math lazy-r" data-lazy="math" data-display="${display ? 1 : 0}" data-src="${escAttr(tex)}">${escapeHtml(tex)}</span>`;
};
const renderDiagram = (lang, text) => {
  if (R) return R.renderDiagram(lang, text);
  want();
  return `<pre class="lazy-r" data-lazy="diagram" data-lang="${escAttr(lang)}" data-src="${escAttr(text)}">${escapeHtml(text)}</pre>`;
};
const highlight = (code, lang) => (R ? R.highlight(code, lang) : (want(), escapeHtml(code)));
// Swap placeholders inside root for the real rendering (no-op until loaded).
export function upgradeLazy(root) {
  if (!R || !root || !root.querySelectorAll) return 0;
  let n = 0;
  for (const el of root.querySelectorAll("[data-lazy]")) {
    const kind = el.dataset.lazy, src = el.dataset.src ?? el.textContent;
    try {
      if (kind === "math") el.outerHTML = R.renderMath(src, el.dataset.display === "1");
      else if (kind === "diagram") el.outerHTML = R.renderDiagram(el.dataset.lang, src);
      else if (kind === "code") { el.innerHTML = R.highlight(el.textContent, el.dataset.lang); el.removeAttribute("data-lazy"); }
      n++;
    } catch (e) { console.error(e); }
  }
  return n;
}

export const escapeHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const escAttr = escapeHtml;

// Round 7: browsers drop control characters and spaces around a URL (and tabs /
// newlines inside it), so "\u0001javascript:…" ran script on click. They're
// removed before the scheme is checked, and the cleaned URL is what we emit.
export function safeUrl(url) {
  const u = String(url || "").replace(/[\u0000-\u0020\u007f-\u009f]+/g, "");
  if (/^(https?:|mailto:|tel:|att:|#)/i.test(u)) return u;
  if (/^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(u)) return u;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) return u; // relative
  return "#";
}
export const slug = (s) => String(s).toLowerCase().replace(/<[^>]+>/g, "").replace(/[^\p{L}\p{N}\s-]/gu, "").trim().replace(/\s+/g, "-").slice(0, 80);

const TAG_RE = /(^|[\s(])#([\p{L}_][\p{L}\p{N}_\-/]*)/gu;
const URL_RE = /(^|[\s(])(https?:\/\/[^\s<]*[^\s<.,:;"')\]!?*_~])/g;

// ---------------------------------------------------------------- inline
// Finished HTML pieces are parked in a stash and stand in the text as
// \u0000N\u0001 markers until the end. Round 7 (XSS fix): a marker that ends up
// inside an attribute (a link's URL or title, a wiki target, an image's alt…)
// used to be swapped for the parked HTML, whose quotes then closed the
// attribute and let the rest become new attributes, e.g. an event handler.
// Attribute values now get the marker's plain text instead (attr()), nested
// inline() calls share one stash (they used to print "undefined"), and
// control markers typed into a note are replaced before rendering (render()).
const MARK = /\u0000(\d+)\u0001/g;
const unescapeHtml = (s) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[e]);
const htmlText = (html) => unescapeHtml(String(html).replace(/<[^>]*>/g, ""));
export const cleanControls = (s) => String(s ?? "").replace(/[\u0000\u0001]/g, "\uFFFD");
function inline(src, ctx) {
  const stash = ctx.stash || [];
  if (!ctx.stash) ctx = { ...ctx, stash };
  const put = (html) => "\u0000" + (stash.push(html) - 1) + "\u0001";
  const plain = (v) => { let x = String(v ?? ""); for (let k = 0; k < 5 && x.includes("\u0000"); k++) x = x.replace(MARK, (_, i) => htmlText(stash[+i] ?? "")); return x.replace(/[\u0000\u0001]/g, ""); };
  const attr = (v) => escAttr(plain(v));
  let s = String(src);
  // One left-to-right pass for code spans and $inline math$ BEFORE backslash
  // escapes, so "\\" (a matrix row break) and "\{" reach the maths renderer
  // intact and code spans keep their backslashes (round 5). Escaped characters
  // are stepped over unchanged. Inline math: no space inside the dollars and
  // no digit after the closing one, so "$5 and $10" stays text.
  const codeHtml = (c) => put(`<code>${escapeHtml(c.length > 2 && c[0] === " " && c[c.length - 1] === " " ? c.slice(1, -1) : c)}</code>`);
  const first = ctx.math !== false ? /\\[\s\S]|(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)|(?<![\\$\w])\$(?=\S)([^$\n]*?\S)\$(?![\d$])/g : /\\[\s\S]|(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g;
  s = s.replace(first, (m, b, c, tex) => (b ? codeHtml(c) : tex != null ? put(renderMath(tex, false)) : m));
  s = s.replace(/\\([\\`*_{}[\]()#+\-.!~=|<>$])/g, (_, c) => put(escapeHtml(c)));
  // block id marker at the end of a line: hidden anchor
  s = s.replace(/\s\^([a-z0-9][a-z0-9-]{3,31})\s*$/i, (_, id) => put(`<span class="block-id" id="blk-${attr(id)}" data-block="${attr(id)}"></span>`));
  // block references ((id))
  s = s.replace(/\(\(([a-z0-9][a-z0-9-]{3,31})\)\)/gi, (m, id) => {
    const b = ctx.resolveBlock ? ctx.resolveBlock(id) : null;
    if (!b) return put(`<span class="blockref missing" title="Block not found">((${escapeHtml(id)}))</span>`);
    return put(`<a class="blockref" href="${attr(b.href)}" data-block="${attr(id)}" title="${attr(b.from || "")}">${inline(cleanControls(b.text), { ...ctx, resolveBlock: null, wikiLinks: null })}</a>`);
  });
  // images ![alt](src "title")
  // Security round 2: the bracket part can't contain another "[" and the URL
  // only balanced "(…)" pairs (one level), so a line of "![![![…" or
  // "[a](" repeated is matched in one pass instead of re-scanning the rest of
  // the line from every bracket (seconds per long line before).
  s = s.replace(/!\[([^[\]]*)\]\(\s*<?((?:[^()\s<>]|\([^()\s<>]*\))+)>?(?:\s+"([^"]*)")?\s*\)/g, (_, alt, url, title) => put(image(plain(alt), plain(url), title == null ? title : plain(title), ctx)));
  // footnote references [^id] (only when the note defines that footnote; round 6)
  if (ctx.fn) s = s.replace(/\[\^([^\]\s]{1,40})\]/g, (m, id) => {
    if (!ctx.fn.defs.has(id)) return m;
    let k = ctx.fn.order.indexOf(id);
    const first = k < 0;
    if (first) k = ctx.fn.order.push(id) - 1;
    const p = attr(ctx.fn.prefix);
    return put(`<sup class="fn-ref"><a href="#${p}fn-${attr(id)}"${first ? ` id="${p}fnref-${attr(id)}"` : ""} data-fn="${p}fn-${attr(id)}" aria-label="Footnote ${k + 1}">${k + 1}</a></sup>`);
  });
  // wiki links [[Target#heading|alias]]
  s = s.replace(/\[\[([^[\]|#\n]+)(?:#([^[\]|\n]+))?(?:\|([^[\]\n]+))?\]\]/g, (_, target, head, alias) => {
    target = plain(target).trim();
    const r = ctx.resolveWiki ? ctx.resolveWiki(target) : null;
    const label = escapeHtml((alias || target + (head ? " › " + head : "")).trim());
    const href = r && r.href ? r.href : "#/wiki/" + encodeURIComponent(target);
    ctx.wikiLinks && ctx.wikiLinks.push(target);
    return put(`<a class="wiki${r ? "" : " missing"}" data-wiki="${attr(target)}" href="${attr(href)}">${label}</a>`);
  });
  // links [text](url "title")
  s = s.replace(/\[((?:[^[\]\\]|\\.)+)\]\(\s*<?((?:[^()\s<>]|\([^()\s<>]*\))+)>?(?:\s+"([^"]*)")?\s*\)/g, (_, text, url, title) => {
    const href = safeUrl(plain(url));
    const ext = /^(https?:)?\/\//i.test(href); // web links (also "//host/…") open in a new tab, without opener or referrer
    return put(`<a href="${attr(href)}"${title ? ` title="${attr(title)}"` : ""}${ext ? ' target="_blank" rel="noopener noreferrer"' : ""}>${inline(text, { ...ctx, wikiLinks: null })}</a>`);
  });
  // autolinks <https://…> and bare URLs
  s = s.replace(/<(https?:\/\/[^<>\s]+)>/g, (_, u) => put(`<a href="${attr(u)}" target="_blank" rel="noopener noreferrer">${escapeHtml(plain(u))}</a>`));
  s = s.replace(URL_RE, (_, pre, u) => pre + put(`<a href="${attr(u)}" target="_blank" rel="noopener noreferrer">${escapeHtml(plain(u))}</a>`));
  // #tags
  if (ctx.tags !== false) s = s.replace(TAG_RE, (_, pre, t) => pre + put(`<a class="tag" data-tag="${attr(t.toLowerCase())}" href="#/notes?tag=${encodeURIComponent(t.toLowerCase())}">#${escapeHtml(t)}</a>`));
  s = escapeHtml(s);
  // emphasis (on escaped text; placeholders are untouched)
  s = s.replace(/\*\*\*(?=\S)([\s\S]*?\S)\*\*\*/g, "<strong><em>$1</em></strong>");
  s = s.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^\p{L}\p{N}_])__(?=\S)([\s\S]*?\S)__(?![\p{L}\p{N}_])/gu, "$1<strong>$2</strong>");
  s = s.replace(/~~(?=\S)([\s\S]*?\S)~~/g, "<del>$1</del>");
  s = s.replace(/==(?=\S)([\s\S]*?\S)==/g, "<mark>$1</mark>");
  s = s.replace(/(^|[^*\\])\*(?=[^\s*])([\s\S]*?[^\s*])\*(?!\*)/g, "$1<em>$2</em>");
  s = s.replace(/(^|[^\p{L}\p{N}_])_(?=\S)([\s\S]*?\S)_(?![\p{L}\p{N}_])/gu, "$1<em>$2</em>");
  // restore stashed HTML (may be nested)
  for (let k = 0; k < 5 && s.includes("\u0000"); k++) s = s.replace(/\u0000(\d+)\u0001/g, (_, i) => stash[+i]);
  return s;
}
// Security round 2: with { remoteImages: false } an image from another site
// becomes a "Load image" placeholder (data-rimg holds the cleaned URL; the
// editor swaps it for the <img> on click), so opening an imported or restored
// note doesn't tell that site you read it. Every remote <img> is sent without
// a referrer.
export const isRemoteUrl = (u) => /^\s*(https?:)?\/\//i.test(String(u || ""));
export function hostOf(u) { try { return new URL(String(u).startsWith("//") ? "https:" + u : u).hostname.replace(/^www\./, ""); } catch { return ""; } }
export function remotePlaceholder(src, alt = "", title = "") {
  const host = hostOf(src) || "the web";
  return `<span class="rimg" role="button" tabindex="0" data-rimg="${escAttr(src)}" data-alt="${escAttr(alt)}"${title ? ` data-title="${escAttr(title)}"` : ""} title="Load this image from ${escAttr(host)}"><span class="rimg-ic" aria-hidden="true">🖼</span> <span class="rimg-alt">${escapeHtml(alt || "Image")}</span> <span class="rimg-host">Load image from ${escapeHtml(host)}</span></span>`;
}
function image(alt, url, title, ctx = {}) {
  const t = title ? ` title="${escAttr(title)}"` : "";
  if (/^att:/i.test(url)) return `<img class="att" data-att="${escAttr(url.slice(4))}" alt="${escAttr(alt)}"${t}>`;
  const src = safeUrl(url);
  if (src === "#") return escapeHtml(alt);
  if (ctx.remoteImages === false && isRemoteUrl(src)) return remotePlaceholder(src, alt, title || "");
  return `<img src="${escAttr(src)}" alt="${escAttr(alt)}"${t} loading="lazy" referrerpolicy="no-referrer">`;
}

// ---------------------------------------------------------------- blocks
const RE = {
  fence: /^ {0,3}(`{3,}|~{3,})\s*([^`\s]*)[^`]*$/,
  heading: /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/,
  hr: /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/,
  quote: /^ {0,3}> ?(.*)$/,
  list: /^( *)([-*+]|\d{1,9}[.)])(?:[ \t]+(.*))?$/,
  // round 2: no two " *" side by side (that backtracked quadratically on long lines)
  tableSep: /^ *(?:\| *)?:?-+:? *(?:\| *:?-+:? *)*(?:\| *)?$/,
};
const isBlank = (l) => !l || /^\s*$/.test(l.t);
const lnAttr = (ctx, line) => (ctx.lines ? ` data-ln="${line.ln}"` : "");
const indentOf = (t) => (t.match(/^ */)[0].length);

function startsBlock(line, next) {
  const t = line.t;
  return RE.fence.test(t) || /^ {0,3}\$\$/.test(t) || TOC_RE.test(t) || /^ {0,3}@\[[^\]]*\]\(https?:/.test(t) || (RE.heading.test(t) && /^ {0,3}#{1,6}(\s|$)/.test(t)) || RE.hr.test(t) || RE.quote.test(t) || RE.list.test(t) ||
    (t.includes("|") && next && RE.tableSep.test(next.t) && next.t.includes("-"));
}

function splitRow(t) {
  let s = t.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const cells = [];
  let cur = "", code = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\\" && s[i + 1] === "|") { cur += "|"; i++; continue; }
    if (c === "`") code = !code;
    if (c === "|" && !code) { cells.push(cur.trim()); cur = ""; continue; }
    cur += c;
  }
  cells.push(cur.trim());
  return cells;
}

// Round 2: nesting (quotes in quotes, lists in lists) is capped; deeper levels
// are shown as text. 10,000 ">" used to overflow the stack and break the note.
const MAX_DEPTH = 24;
function blocks(lines, ctx) {
  const depth = (ctx.depth || 0) + 1;
  if (depth > MAX_DEPTH) return `<p>${lines.map((l) => escapeHtml(l.t)).join("<br>")}</p>`;
  ctx = { ...ctx, depth };
  let out = "";
  let i = 0;
  let mathClose = null; // last line that ends with "$$" (found once, not per "$$" line)
  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) { i++; continue; }
    const t = line.t;
    let m;
    // fenced code
    if ((m = RE.fence.exec(t))) {
      const fence = m[1], lang = m[2] || "";
      const body = [];
      i++;
      while (i < lines.length && !new RegExp("^ {0,3}" + fence[0] + "{" + fence.length + ",}\\s*$").test(lines[i].t)) body.push(lines[i++].t);
      i++;
      const l = lang.toLowerCase();
      if (l === "flow" || l === "mermaid" || l === "flowchart" || l === "diagram" || l === "sequence" || l === "gantt" || l === "pie") {
        out += `<div class="diagram"${lnAttr(ctx, line)}>${renderDiagram(l, body.join("\n"))}</div>`;
        continue;
      }
      if (l === "math" || l === "latex" || l === "tex") {
        out += `<div class="math-block"${lnAttr(ctx, line)}>${body.join("\n").split(/\n\s*\n/).map((x) => renderMath(x, true)).join("")}</div>`;
        continue;
      }
      const code = lang ? highlight(body.join("\n"), lang) : escapeHtml(body.join("\n"));
      const lazyCode = lang && !R ? ` data-lazy="code" data-lang="${escAttr(lang)}"` : "";
      out += `<div class="code-block"${lnAttr(ctx, line)}><button type="button" class="code-copy" data-copy>Copy</button>${lang ? `<span class="code-lang">${escapeHtml(lang)}</span>` : ""}<pre><code${lang ? ` class="lang-${escAttr(lang)}"` : ""}${lazyCode}>${code}</code></pre></div>`;
      continue;
    }
    // $$ display math $$ (one line or several)
    if (ctx.math !== false && /^ {0,3}\$\$/.test(t)) {
      const one = /^ {0,3}\$\$(.+)\$\$\s*$/.exec(t);
      if (one) { out += `<div class="math-block"${lnAttr(ctx, line)}>${renderMath(one[1], true)}</div>`; i++; continue; }
      const body = [t.replace(/^ {0,3}\$\$/, "")];
      if (mathClose == null) { mathClose = -1; for (let k = lines.length - 1; k > 0; k--) if (/\$\$\s*$/.test(lines[k].t)) { mathClose = k; break; } }
      let j = i + 1;
      if (mathClose > i) while (j < lines.length && !/\$\$\s*$/.test(lines[j].t)) body.push(lines[j++].t);
      else j = lines.length;
      if (j < lines.length) {
        body.push(lines[j].t.replace(/\$\$\s*$/, ""));
        out += `<div class="math-block"${lnAttr(ctx, line)}>${renderMath(body.join(" "), true)}</div>`;
        i = j + 1;
        continue;
      }
    }
    // [TOC]: table of contents from the note's headings (round 6)
    if (ctx.toc && TOC_RE.test(t)) { out += tocHtml(ctx.toc).replace("<nav", `<nav${lnAttr(ctx, line)}`); i++; continue; }
    // link card: @[Title](https://…)
    if ((m = /^ {0,3}@\[([^\]]*)\]\(\s*(https?:\/\/[^)\s]+)\s*\)\s*$/.exec(t))) {
      const url = m[2];
      let host = url;
      try { host = new URL(url).hostname.replace(/^www\./, ""); } catch {}
      out += `<a class="link-card" href="${escAttr(safeUrl(url))}" target="_blank" rel="noopener noreferrer"${lnAttr(ctx, line)}><span class="lc-letter" aria-hidden="true">${escapeHtml(host[0] || "?").toUpperCase()}</span><span class="lc-text"><span class="lc-title">${inline(m[1] || host, { ...ctx, tags: false })}</span><span class="lc-url">${escapeHtml(host)}</span></span></a>`;
      i++;
      continue;
    }
    if ((m = RE.heading.exec(t)) && /^ {0,3}#{1,6}(\s|$)/.test(t)) {
      const lvl = m[1].length, html = inline(m[2] || "", ctx);
      const id = slug(m[2] || "");
      out += `<h${lvl} id="h-${escAttr(id)}" data-ln="${line.ln}">${html}</h${lvl}>`;
      i++;
      continue;
    }
    if (RE.hr.test(t)) { out += `<hr${lnAttr(ctx, line)}>`; i++; continue; }
    // table
    if (t.includes("|") && lines[i + 1] && RE.tableSep.test(lines[i + 1].t) && lines[i + 1].t.includes("-")) {
      const head = splitRow(t);
      const align = splitRow(lines[i + 1].t).map((c) => /^:-+:$/.test(c) ? "center" : /-+:$/.test(c) ? "right" : /^:-+/.test(c) ? "left" : "");
      i += 2;
      const rows = [];
      while (i < lines.length && !isBlank(lines[i]) && lines[i].t.includes("|")) rows.push(splitRow(lines[i++].t));
      const cell = (tag, c, k) => `<${tag}${align[k] ? ` style="text-align:${align[k]}"` : ""}>${inline(c || "", ctx)}</${tag}>`;
      out += `<div class="table-wrap"${lnAttr(ctx, line)}><table class="sortable"><thead><tr>${head.map((c, k) => cell("th", c, k)).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${head.map((_, k) => cell("td", r[k], k)).join("")}</tr>`).join("")}</tbody></table></div>`;
      continue;
    }
    // blockquote / callout
    if (RE.quote.test(t)) {
      const inner = [];
      while (i < lines.length && !isBlank(lines[i]) && (m = RE.quote.exec(lines[i].t))) { inner.push({ t: m[1], ln: lines[i].ln }); i++; }
      const c = inner.length && /^\[!(\w+)\]([+-]?)\s*(.*)$/.exec(inner[0].t);
      if (c) {
        const kind = c[1].toLowerCase();
        const title = c[3] || (kind === "toggle" ? "Details" : kind[0].toUpperCase() + kind.slice(1));
        if (c[2]) out += `<details class="callout callout-${escAttr(kind)}"${c[2] === "+" ? " open" : ""}${lnAttr(ctx, line)}><summary class="callout-title">${inline(title, ctx)}</summary>${blocks(inner.slice(1), ctx)}</details>`;
        else out += `<div class="callout callout-${escAttr(kind)}"${lnAttr(ctx, line)}><div class="callout-title">${inline(title, ctx)}</div>${blocks(inner.slice(1), ctx)}</div>`;
      } else out += `<blockquote${lnAttr(ctx, line)}>${blocks(inner, ctx)}</blockquote>`;
      continue;
    }
    // lists
    if ((m = RE.list.exec(t))) {
      const res = list(lines, i, ctx);
      out += ctx.lines ? res.html.replace(/^<(ul|ol)/, `<$1 data-ln="${line.ln}"`) : res.html;
      i = res.next;
      continue;
    }
    // paragraph
    const para = [], ln0 = line.ln;
    while (i < lines.length && !isBlank(lines[i]) && (para.length === 0 || !startsBlock(lines[i], lines[i + 1]))) {
      para.push(lines[i].t.replace(/^ {0,3}/, "").replace(/( {2,}|\\)$/, ""));
      i++;
    }
    out += `<p${ctx.lines ? ` data-ln="${ln0}"` : ""}>${para.map((p) => inline(p, ctx)).join("<br>")}</p>`;
  }
  return out;
}

function list(lines, start, ctx) {
  const first = RE.list.exec(lines[start].t);
  const base = first[1].length;
  const ordered = /\d/.test(first[2]);
  const startNum = ordered ? parseInt(first[2], 10) : 1;
  const items = [];
  let i = start, cur = null, sawBlank = false, loose = false;
  while (i < lines.length) {
    const l = lines[i];
    if (isBlank(l)) {
      // a blank line ends the list unless more indented content or another item follows
      // (round 2: the run of blank lines is skipped in one go; it was re-scanned per line)
      let j = i + 1;
      while (j < lines.length && isBlank(lines[j])) j++;
      const nxt = lines[j];
      if (!nxt) break;
      const nm = RE.list.exec(nxt.t);
      if ((nm && nm[1].length === base && /\d/.test(nm[2]) === ordered) || indentOf(nxt.t) > base + 1) { sawBlank = true; if (cur) for (let k = i; k < j; k++) cur.lines.push({ t: "", ln: lines[k].ln }); i = j; continue; }
      break;
    }
    const m = RE.list.exec(l.t);
    if (m && m[1].length <= base + 1 && m[1].length >= base - 1 && indentOf(l.t) < base + 2) {
      if (/\d/.test(m[2]) !== ordered && m[1].length === base) break;
      if (sawBlank) loose = true;
      sawBlank = false;
      const markerW = m[1].length + m[2].length + 1;
      cur = { ln: l.ln, first: m[3] || "", lines: [], w: markerW };
      items.push(cur);
      i++;
      continue;
    }
    if (!cur) break;
    if (indentOf(l.t) > base || !startsBlock(l, lines[i + 1])) {
      // continuation (indented, or lazy paragraph continuation)
      const ind = indentOf(l.t);
      cur.lines.push({ t: l.t.slice(Math.min(ind, cur.w)), ln: l.ln });
      i++;
      continue;
    }
    break;
  }
  let html = "";
  let anyTask = false;
  for (const it of items) {
    let first = it.first, task = null;
    const tm = /^\[([ xX])\](?:\s+|$)(.*)$/.exec(first);
    if (tm) { task = tm[1] !== " "; first = tm[2]; anyTask = true; }
    const rest = it.lines;
    const restHasBlank = rest.some((x) => !x.t.trim());
    let body;
    if (!rest.length) body = inline(first, ctx);
    else if (loose || restHasBlank) body = blocks([{ t: first, ln: it.ln }, ...rest], ctx);
    else {
      // tight: first line + lazy lines inline, nested blocks rendered
      const lazy = [];
      let k = 0;
      while (k < rest.length && !startsBlock(rest[k], rest[k + 1])) lazy.push(rest[k++].t.trim());
      body = [first, ...lazy].map((p) => inline(p, ctx)).join("<br>") + blocks(rest.slice(k), ctx);
    }
    if (loose && !rest.length) body = `<p>${body}</p>`;
    if (task != null) {
      html += `<li class="task-item${task ? " done" : ""}" data-ln="${it.ln}"><label class="task-box"><input type="checkbox" data-ln="${it.ln}"${task ? " checked" : ""}${ctx.readOnly ? " disabled" : ""}><span></span></label><div class="task-text">${body}</div></li>`;
    } else html += `<li>${body}</li>`;
  }
  const tag = ordered ? "ol" : "ul";
  const attrs = (ordered && startNum !== 1 ? ` start="${startNum}"` : "") + (anyTask ? ' class="tasks"' : "");
  return { html: `<${tag}${attrs}>${html}</${tag}>`, next: i };
}

// renderMarkdown(src, { resolveWiki(target) → { href } | null, tags: true, readOnly })
// Returns { html, wikiLinks } (wikiLinks: targets in the order they appear).
export function render(src, opts = {}) {
  const ctx = { ...opts, wikiLinks: [], stash: null };
  let lines = cleanControls(src || "").replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n").map((t, ln) => ({ t, ln }));
  // Round 6: footnote definitions ("[^id]: text", continued by indented lines)
  // and the headings a [TOC] block lists, both found outside code fences.
  const fn = { defs: new Map(), order: [], prefix: String(opts.idPrefix || "") };
  let fence = null, hasToc = false;
  const kept = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].t;
    const f = /^ {0,3}(`{3,}|~{3,})/.exec(t);
    if (f) { fence = nextFence(fence, f[1], t); kept.push(lines[i]); continue; }
    if (fence) { kept.push(lines[i]); continue; }
    const d = /^ {0,3}\[\^([^\]\s]{1,40})\]:[ \t]?(.*)$/.exec(t);
    if (d) {
      const body = [d[2]];
      while (i + 1 < lines.length && /^( {4}| {2,}\S)/.test(lines[i + 1].t) && lines[i + 1].t.trim()) body.push(lines[++i].t.trim());
      if (!fn.defs.has(d[1])) fn.defs.set(d[1], body.join(" ").trim());
      continue;
    }
    if (TOC_RE.test(t)) hasToc = true;
    kept.push(lines[i]);
  }
  if (fn.defs.size) lines = kept;
  ctx.fn = fn.defs.size ? fn : null;
  ctx.toc = hasToc ? tocEntries(src) : null;
  let html = blocks(lines, ctx);
  if (ctx.fn && fn.order.length) {
    const p = fn.prefix;
    html += `<section class="footnotes" aria-label="Footnotes"><hr><ol>${fn.order.map((id) =>
      `<li id="${escAttr(p)}fn-${escAttr(id)}">${inline(fn.defs.get(id) || "", { ...ctx, fn: null })} <a class="fn-back" href="#${escAttr(p)}fnref-${escAttr(id)}" data-fnback="${escAttr(p)}fnref-${escAttr(id)}" aria-label="Back to the text">↩</a></li>`).join("")}</ol></section>`;
  }
  return { html, wikiLinks: ctx.wikiLinks };
}
// Code fences: one closes only with the same character, at least as long,
// and nothing else on the line.
const nextFence = (open, mark, line) => (!open ? mark : mark[0] === open[0] && mark.length >= open.length && /^ {0,3}(`{3,}|~{3,})\s*$/.test(line) ? null : open);
// A [TOC] block: "[TOC]", "[[TOC]]" or "[[_TOC_]]" alone on a line.
const TOC_RE = /^ {0,3}\[{1,2}_?toc_?\]{1,2}\s*$/i;
function tocHtml(list) {
  if (!list.length) return `<nav class="toc" aria-label="Contents"><p class="muted">No headings yet — add some with # Heading.</p></nav>`;
  const min = Math.min(...list.map((x) => x.level));
  return `<nav class="toc" aria-label="Contents"><div class="toc-title">Contents</div><ul>${list.map((x) =>
    `<li class="toc-l${x.level - min + 1}"><a class="toc-link" href="#${escAttr(x.id)}" data-toc="${escAttr(x.id)}">${escapeHtml(x.text || "(untitled)")}</a></li>`).join("")}</ul></nav>`;
}
// Headings for a table of contents (outside code fences), as render() lists them.
export function tocEntries(src) {
  const out = [];
  let fence = null;
  for (const t of String(src || "").split("\n")) {
    const f = /^ {0,3}(`{3,}|~{3,})/.exec(t);
    if (f) { fence = nextFence(fence, f[1], t); continue; }
    if (fence) continue;
    const hm = /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/.exec(t);
    if (hm && hm[2]) out.push({ level: hm[1].length, id: "h-" + slug(hm[2]), text: stripMarkdown(hm[2]) });
  }
  return out;
}
export const renderMarkdown = (src, opts) => render(src, opts).html;

// ---------------------------------------------------------------- helpers
// Remove fenced/inline code so links/tags inside code don't count.
// Round 2: a line scanner (the old regex re-scanned the rest of the note from
// every unclosed fence: quadratic on imported text).
function withoutCode(src) {
  const out = [];
  let fence = null;
  for (const line of String(src || "").split("\n")) {
    const f = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fence) { if (f && f[1][0] === fence[0] && f[1].length >= fence.length && /^ {0,3}(`{3,}|~{3,})\s*$/.test(line)) fence = null; continue; }
    if (f) { fence = f[1]; continue; }
    out.push(line);
  }
  // an unclosed fence runs to the end, as in render()
  return out.join("\n").replace(/`[^`\n]*`/g, "");
}

export function extractWikiLinks(src) {
  const out = [];
  withoutCode(src).replace(/\[\[([^[\]|#\n]+)(?:#[^[\]|\n]+)?(?:\|[^[\]\n]+)?\]\]/g, (_, t) => { out.push(t.trim()); return ""; });
  return [...new Set(out)];
}
export function extractTags(src) {
  const out = new Set();
  for (const line of withoutCode(src).split("\n")) {
    if (/^ {0,3}#{1,6}\s/.test(line)) continue; // headings aren't tags (but tags inside them are fine below)
    line.replace(/https?:\/\/\S+/g, "").replace(TAG_RE, (_, pre, t) => { out.add(t.toLowerCase()); return ""; });
  }
  // tags written inside headings too
  for (const line of withoutCode(src).split("\n")) {
    const m = /^ {0,3}#{1,6}\s+(.*)$/.exec(line);
    if (m) m[1].replace(TAG_RE, (_, pre, t) => { out.add(t.toLowerCase()); return ""; });
  }
  return [...out];
}
// Plain text (for snippets, search, word counts, exports to .txt).
export function stripMarkdown(src) {
  return String(src || "")
    .replace(/^ {0,3}(`{3,}|~{3,}).*$/gm, "")
    // round 2: bracket parts exclude "[" (a line of "[[[[" re-scanned itself from every bracket)
    .replace(/!\[([^[\]]*)\]\([^()]*\)/g, "$1")
    .replace(/\[\[([^[\]|]+)\|([^[\]]+)\]\]/g, "$2")
    .replace(/\[\[([^[\]]+)\]\]/g, "$1")
    .replace(/\[([^[\]]+)\]\([^()]*\)/g, "$1")
    .replace(/^ {0,3}#{1,6}\s+/gm, "")
    // round 2: [ \t] instead of \s in line patterns (\s crossed newlines: a note of blank lines took seconds)
    .replace(/^ {0,3}>[ \t]?(\[!\w+\][ \t]*)?/gm, "")
    .replace(/^([ \t]*)([-*+]|\d+[.)])[ \t]+\[[ xX]\][ \t]+/gm, "$1")
    .replace(/^([ \t]*)([-*+])[ \t]+/gm, "$1• ")
    .replace(/^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/gm, "")
    .replace(/^[ \t]*(?:\|[ \t]*)?:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*(?:\|[ \t]*)?$/gm, "")
    .replace(/(\*\*|__|~~|==)(?=\S)([\s\S]*?\S)\1/g, "$2")
    .replace(/(^|[^*\w])[*_](?=\S)([^*_\n]*?\S)[*_](?!\w)/g, "$1$2")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\\([\\`*_{}[\]()#+\-.!~=|])/g, "$1")
    .replace(/\s\^[a-z0-9][a-z0-9-]{3,31}[ \t]*$/gim, "")
    .replace(/^ {0,3}@\[([^\]]*)\]\(([^)]*)\)/gm, (_, t, u) => t || u);
}
// One-line plain preview for note lists: no list bullets, table pipes, leftover emphasis.
export function previewText(src) {
  return stripMarkdown(src)
    .split(/\n/)
    .map((l) => l.replace(/^[ \t]*•\s+/, "").replace(/^\s*\|\s*/, "").replace(/\s*\|\s*$/, "").replace(/\s*\|\s*/g, " · ").trim())
    .filter((l) => /[\p{L}\p{N}]/u.test(l)).join(" ")
    .replace(/\s+/g, " ").trim();
}
export function countWords(src) {
  const text = stripMarkdown(src).trim();
  if (!text) return 0;
  // CJK characters count as one word each.
  const cjk = (text.match(/[぀-ヿ㐀-鿿가-힯]/g) || []).length;
  const rest = text.replace(/[぀-ヿ㐀-鿿가-힯]/g, " ").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  return cjk + rest;
}
export const readingMinutes = (words) => Math.max(1, Math.round(words / 220));

// Toggle the checkbox of the task item on source line `ln`.
export function toggleTask(src, ln, done) {
  const lines = String(src).split("\n");
  const l = lines[ln];
  if (l == null) return src;
  const m = /^(\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+)\[([ xX])\]/.exec(l);
  if (!m) return src;
  const now = done == null ? m[2] === " " : done;
  lines[ln] = m[1] + (now ? "[x]" : "[ ]") + l.slice(m[0].length);
  return lines.join("\n");
}
export function taskStats(src) {
  let total = 0, done = 0;
  for (const l of withoutCode(src).split("\n")) {
    const m = /^\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+\[([ xX])\]/.exec(l);
    if (m) { total++; if (m[1] !== " ") done++; }
  }
  return { total, done };
}
export function headings(src) {
  const out = [];
  String(src || "").split("\n").forEach((l, ln) => { const m = /^ {0,3}(#{1,6})\s+(.*?)\s*#*$/.exec(l); if (m) out.push({ level: m[1].length, text: stripMarkdown(m[2]), ln }); });
  return out;
}
// Title for a note with no explicit title: first heading or first line.
export function guessTitle(src) {
  const l = String(src || "").split("\n").find((x) => x.trim());
  return l ? stripMarkdown(l).trim().slice(0, 80) : "";
}
export const attachmentIds = (src) => [...new Set([...String(src || "").matchAll(/\(att:([\w-]+)\)/g)].map((m) => m[1]))];
