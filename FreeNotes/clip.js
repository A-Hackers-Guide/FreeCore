// Web clipper: paste a link → a note with the page's title, summary and
// (when the site allows it) its readable text as Markdown. Pages are fetched
// straight from this browser with no cookies; most sites block that (CORS),
// and then only the link is saved. Wikipedia links use Wikipedia's free,
// keyless API. No proxy, no tracking, nothing sent anywhere else.
import { h, toast, dialog } from "../core/core.js";
import { newNote, saveNote } from "./store.js";
import { isUrl, normalizeUrl, extractMeta, wikiApi, clipNote, titleFromUrl } from "./clipcore.js";
import { go } from "./ui.js";
import { cleanIf } from "../core/clean.js";

async function get(url, ms = 12000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer", signal: ac.signal, headers: { Accept: "text/html,application/json;q=0.9,*/*;q=0.5" } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r;
  } finally { clearTimeout(t); }
}

/* -------------------------------------------- readable HTML → Markdown */
const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "NAV", "FOOTER", "HEADER", "ASIDE", "FORM", "BUTTON", "SVG", "IFRAME", "SELECT", "TEMPLATE", "FIGCAPTION", "SUP"]);
function mainElement(doc) {
  const cands = [...doc.querySelectorAll("article, main, [role=main], #content, .post, .entry-content, .article-body")];
  let best = null, bestLen = 0;
  for (const c of cands) { const n = (c.textContent || "").length; if (n > bestLen) { best = c; bestLen = n; } }
  return best || doc.body;
}
export function htmlToMarkdown(root, base) {
  const abs = (u) => { try { return new URL(u, base).href; } catch { return ""; } };
  const inline = (node) => {
    let s = "";
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { s += c.nodeValue.replace(/\s+/g, " "); continue; }
      if (c.nodeType !== 1 || SKIP.has(c.tagName)) continue;
      if (c.matches && c.matches(".mw-editsection, .reference, .noprint, [hidden], [aria-hidden=true]")) continue;
      const t = c.tagName, inner = inline(c).trim();
      if (t === "BR") s += "  \n";
      else if (t === "STRONG" || t === "B") s += inner ? `**${inner}**` : "";
      else if (t === "EM" || t === "I") s += inner ? `*${inner}*` : "";
      else if (t === "CODE") s += inner ? "`" + inner.replace(/`/g, "") + "`" : "";
      else if (t === "A") { const href = abs(c.getAttribute("href") || ""); s += inner && /^https?:/.test(href) ? `[${inner.replace(/[[\]]/g, "")}](${href})` : inner; }
      // Images stay links so viewing the note never loads anything from the site.
      else if (t === "IMG") { const src = abs(c.getAttribute("src") || ""); if (/^https?:/.test(src)) s += ` [🖼 ${(c.getAttribute("alt") || "image").replace(/[[\]]/g, "").slice(0, 60)}](${src}) `; }
      else s += inline(c);
    }
    return s;
  };
  const out = [];
  const block = (node, depth = 0) => {
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { const t = c.nodeValue.replace(/\s+/g, " ").trim(); if (t) out.push(t, ""); continue; }
      if (c.nodeType !== 1 || SKIP.has(c.tagName)) continue;
      if (c.matches(".mw-editsection, .reference, .reflist, .navbox, .infobox, .metadata, .noprint, .toc, .sidebar, [hidden], [aria-hidden=true]")) continue;
      const t = c.tagName;
      if (/^H[1-6]$/.test(t)) { const x = inline(c).trim(); if (x) out.push("#".repeat(Math.min(6, +t[1] + (t === "H1" ? 1 : 0))) + " " + x, ""); }
      else if (t === "P") { const x = inline(c).trim(); if (x) out.push(x, ""); }
      else if (t === "UL" || t === "OL") {
        let i = 1;
        for (const li of c.children) if (li.tagName === "LI") {
          const nested = [...li.children].filter((x) => x.tagName === "UL" || x.tagName === "OL");
          const clone = li.cloneNode(true);
          clone.querySelectorAll("ul, ol").forEach((x) => x.remove());
          const x = inline(clone).trim();
          if (x) out.push("  ".repeat(depth) + (t === "OL" ? i++ + ". " : "- ") + x);
          for (const n of nested) block({ childNodes: [n] }, depth + 1);
        }
        if (!depth) out.push("");
      } else if (t === "BLOCKQUOTE") { const x = inline(c).trim(); if (x) out.push("> " + x, ""); }
      else if (t === "PRE") { out.push("```", c.textContent.replace(/\n+$/, ""), "```", ""); }
      else if (t === "TABLE") {
        const rows = [...c.querySelectorAll("tr")].slice(0, 60).map((tr) => [...tr.children].map((td) => inline(td).trim().replace(/\|/g, "\\|") || " "));
        if (rows.length > 1 && rows[0].length > 1) {
          const w = Math.max(...rows.map((r) => r.length));
          const pad = (r) => [...r, ...Array(w - r.length).fill(" ")];
          out.push("| " + pad(rows[0]).join(" | ") + " |", "|" + " --- |".repeat(w), ...rows.slice(1).map((r) => "| " + pad(r).join(" | ") + " |"), "");
        }
      } else if (t === "HR") out.push("---", "");
      else if (t === "IMG" || t === "FIGURE") { const x = inline(c).trim(); if (x) out.push(x, ""); }
      else block(c, depth);
    }
  };
  block(root);
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/* --------------------------------------------------------------- clip */
// → { note, blocked } — saves a new note and returns it.
export async function clipUrl(raw, { full = true, open = true } = {}) {
  const url = normalizeUrl(raw);
  if (!url) { toast("That doesn't look like a web address."); return null; }
  toast("Clipping " + url.replace(/^https?:\/\//, "").slice(0, 60) + "…", { id: "clip" });
  let meta = { title: titleFromUrl(url) }, text = "", blocked = false;
  const wiki = wikiApi(url);
  try {
    if (wiki) {
      const s = await (await get(wiki)).json();
      meta = { title: s.title || meta.title, description: "", site: "Wikipedia", published: (s.timestamp || "").slice(0, 10) };
      text = s.extract || "";
      if (full) {
        try {
          const html = await (await get(wikiApi(url, "html"))).text();
          const doc = new DOMParser().parseFromString(html, "text/html");
          const md = htmlToMarkdown(doc.body, url);
          if (md.length > text.length) text = md.slice(0, 60000);
        } catch {}
      }
    } else {
      const r = await get(url);
      const type = r.headers.get("content-type") || "";
      const body = await r.text();
      if (/html|xml/i.test(type) || /^\s*</.test(body)) {
        meta = extractMeta(body, url);
        if (full) {
          const doc = new DOMParser().parseFromString(body, "text/html");
          text = htmlToMarkdown(mainElement(doc), url).slice(0, 60000);
        }
      } else if (/^text\//i.test(type)) text = "```\n" + body.slice(0, 30000) + "\n```";
    }
  } catch (e) { blocked = true; }
  const x = clipNote(url, meta, text, { blocked });
  const n = newNote({ title: x.title, body: x.body, manualTags: ["clipped"], source: url, mark: null });
  await saveNote(n);
  toast(blocked ? "Saved the link — that site doesn't allow reading it from here." : "Clipped “" + cleanIf(x.title.slice(0, 50)) + "”.", { id: "clip", action: open ? null : "Open", onAction: () => go("#/note/" + n.id) });
  if (open) go("#/note/" + n.id);
  return { note: n, blocked };
}

export async function clipDialog(prefill = "") {
  if (!prefill) { try { const c = (await navigator.clipboard.readText()).trim(); if (isUrl(c)) prefill = c; } catch {} }
  const input = h("input.input", { type: "url", value: prefill, placeholder: "https://…", "aria-label": "Web address", inputmode: "url" });
  const full = h("input", { type: "checkbox", checked: true });
  const ok = await dialog({ title: "Clip a web page", body: h("form.stack", { onsubmit: (e) => { e.preventDefault(); e.target.closest(".dialog").querySelector(".btn.primary").click(); } },
    input, h("label.row", full, h("span", "Save the page's text too (when the site allows it)")),
    h("p.small.muted", "FreeNotes reads the page directly from this device without cookies. Many sites don't allow that — then just the link is saved. Wikipedia always works.")),
  actions: [{ label: "Cancel", value: false }, { label: "Clip", value: true, primary: true }] });
  if (!ok) return null;
  return clipUrl(input.value, { full: full.checked });
}
