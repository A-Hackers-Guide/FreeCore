// Web clipper, pure parts (no DOM): URL checks, page metadata from HTML text,
// Wikipedia's keyless CORS-enabled summary API, and the note text we build.

export const isUrl = (s) => /^https?:\/\/[^\s/$.?#][^\s]*$/i.test(String(s || "").trim());
export function normalizeUrl(s) {
  s = String(s || "").trim();
  if (/^www\./i.test(s)) s = "https://" + s;
  return isUrl(s) ? s : null;
}
const decode = (s) => String(s || "")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
  .replace(/\s+/g, " ").trim();
function metaContent(html, attr, name) {
  // round 2: "[^<>]" (not "[^>]") so a page of unclosed "<meta …" tags is read
  // in one pass instead of re-scanning the rest of the page from each one
  const re = new RegExp(`<meta\\b[^<>]*\\b${attr}\\s*=\\s*["']${name}["'][^<>]*>`, "i");
  const tag = re.exec(html);
  if (!tag) return "";
  const c = /\bcontent\s*=\s*("([^"]*)"|'([^']*)')/i.exec(tag[0]);
  return c ? decode(c[2] ?? c[3]) : "";
}
// The first <title>…</title> (indexOf, not a lazy regex that re-scanned from every "<title").
function titleOf(h) {
  const lower = h.toLowerCase(), a = lower.indexOf("<title");
  if (a < 0) return null;
  const b = lower.indexOf(">", a), c = b < 0 ? -1 : lower.indexOf("</title>", b);
  return c < 0 ? null : [null, h.slice(b + 1, c)];
}
// → { title, description, image, site, author, published, canonical }
export function extractMeta(html, url = "") {
  const h = String(html || "").slice(0, 300000);
  const get = (...keys) => { for (const [a, n] of keys) { const v = metaContent(h, a, n); if (v) return v; } return ""; };
  const t = titleOf(h);
  const canon = /<link\b[^<>]*rel\s*=\s*["']canonical["'][^<>]*>/i.exec(h);
  const href = canon && /href\s*=\s*["']([^"']+)["']/i.exec(canon[0]);
  const abs = (u) => { if (!u) return ""; try { return new URL(u, url || undefined).href; } catch { return ""; } };
  let host = "";
  try { host = new URL(url).hostname.replace(/^www\./, ""); } catch {}
  return {
    title: get(["property", "og:title"], ["name", "twitter:title"]) || (t ? decode(t[1]) : "") || host,
    description: get(["property", "og:description"], ["name", "description"], ["name", "twitter:description"]),
    image: abs(get(["property", "og:image"], ["name", "twitter:image"])),
    site: get(["property", "og:site_name"]) || host,
    author: get(["name", "author"], ["property", "article:author"]),
    published: get(["property", "article:published_time"], ["name", "date"]).slice(0, 10),
    canonical: abs(href && href[1]) || url,
  };
}
// https://en.wikipedia.org/wiki/Foo_bar → REST summary URL (keyless, CORS "*").
export function wikiApi(url, kind = "summary") {
  const m = /^https?:\/\/([a-z0-9-]+)\.(?:m\.)?wikipedia\.org\/wiki\/([^?#]+)/i.exec(String(url || ""));
  if (!m) return null;
  return `https://${m[1].toLowerCase()}.wikipedia.org/api/rest_v1/page/${kind}/${m[2]}`;
}
const mdEscape = (s) => String(s || "").replace(/([[\]])/g, "\\$1");
// The note we save for a clip. meta: from extractMeta (or Wikipedia); text: Markdown body (may be "").
export function clipNote(url, meta = {}, text = "", { blocked = false } = {}) {
  const title = (meta.title || url).slice(0, 200);
  const lines = [`@[${mdEscape(title)}](${url})`, ""];
  const by = [meta.site, meta.author, meta.published].filter(Boolean).join(" · ");
  if (by) lines.push(`_${by}_`, "");
  if (meta.description) lines.push(`> ${meta.description.replace(/\n+/g, " ")}`, "");
  if (text) lines.push(text.trim(), "");
  if (blocked) lines.push("_This site doesn't let other web pages read it, so only the link was saved. Open it to read, then paste anything you want to keep._", "");
  lines.push(`Clipped ${new Date().toISOString().slice(0, 10)} from ${url}`, "", "#clipped");
  return { title, body: lines.join("\n") };
}
// Title from a URL when nothing else is known: "example.com — some page".
export function titleFromUrl(url) {
  try {
    const u = new URL(url);
    const last = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() || "").replace(/\.[a-z]{2,5}$/i, "").replace(/[-_]+/g, " ").trim();
    return u.hostname.replace(/^www\./, "") + (last ? " — " + last : "");
  } catch { return url; }
}

// Should a paste of `html` become Markdown? Only when it carries structure
// (links, lists, headings, emphasis, tables) — not for code editors' coloured spans.
export function pasteWantsMarkdown(html, plain = "") {
  if (!html || html.length > 2_000_000) return false;
  if (!/<(a\s[^>]*href|li\b|h[1-6]\b|strong\b|b\b|em\b|i\b|table\b|blockquote\b|ul\b|ol\b)/i.test(html)) return false;
  if (/<meta[^>]+vscode|data-vscode|class="?(?:hljs|highlight|code)/i.test(html)) return false;
  return !!plain || /<a\s/i.test(html);
}
