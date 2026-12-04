// Round 6: importing a whole folder of Markdown files (picked with the
// browser's folder picker). Pure helpers, tested in Node:
//   folderFor(relPath)            "Vault/Work/Clients/acme.md" → "Work/Clients"
//   resolvePath(fromFile, ref)    relative link → path inside the picked folder
//   localImageRefs(body)          image links that point at files, not the web
//   rewriteImages(body, from, ids) image links → att:ID for files we stored
//   skipPath(relPath)             hidden folders/files (".git/…", ".trash/…")

const IMG_EXT = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;
export const isNoteFile = (name) => /\.(md|markdown|mdown|txt)$/i.test(name || "");
export const isImageFile = (name) => IMG_EXT.test(name || "");

const parts = (p) => String(p || "").replace(/\\/g, "/").split("/").filter(Boolean);

// The note folder for a file: its directories below the picked folder itself.
export function folderFor(relPath) {
  const p = parts(relPath);
  return p.length > 2 ? p.slice(1, -1).join("/") : "";
}
export function skipPath(relPath) {
  return parts(relPath).some((x) => x.startsWith(".") || x === "node_modules" || x === "__MACOSX");
}

// Resolve `ref` (as written in the note) against the file's own folder.
// Returns the normalised path ("Vault/img/a.png") or null for web / absolute links.
export function resolvePath(fromFile, ref) {
  let r = String(ref || "").trim().replace(/^<|>$/g, "");
  if (!r || /^[a-z][a-z0-9+.-]*:/i.test(r) || r.startsWith("//") || r.startsWith("#")) return null;
  r = r.split("#")[0].split("?")[0];
  try { r = decodeURIComponent(r); } catch {}
  const base = parts(fromFile).slice(0, -1);
  const out = r.startsWith("/") ? [base[0]].filter(Boolean) : base.slice();
  for (const x of parts(r)) {
    if (x === ".") continue;
    if (x === "..") { if (out.length > 1) out.pop(); continue; }
    out.push(x);
  }
  return out.join("/");
}

const MD_IMG = /!\[([^\]]*)\]\(\s*(<[^>]+>|[^)\s]+)(\s+"[^"]*")?\s*\)/g;
const WIKI_IMG = /!\[\[([^\]|#]+?)(?:\|([^\]]*))?\]\]/g;

// Image references in a note that point at local files: [{ ref, kind: "md" | "wiki" }]
export function localImageRefs(body) {
  const out = [];
  const s = String(body || "");
  for (const m of s.matchAll(MD_IMG)) { const ref = m[2].replace(/^<|>$/g, ""); if (!/^(att:|data:|https?:|\/\/)/i.test(ref) && isImageFile(ref.split(/[?#]/)[0])) out.push({ ref, kind: "md" }); }
  for (const m of s.matchAll(WIKI_IMG)) if (isImageFile(m[1].trim())) out.push({ ref: m[1].trim(), kind: "wiki" });
  return out;
}

// Replace local image links with att:ID. `ids(path, name)` returns the stored
// attachment id for a resolved path (or, for ![[name.png]] embeds, a bare file
// name found anywhere in the folder), or null to leave the link alone.
export function rewriteImages(body, fromFile, ids) {
  let s = String(body || "");
  s = s.replace(MD_IMG, (m, alt, ref, title) => {
    const r = ref.replace(/^<|>$/g, "");
    if (/^(att:|data:|https?:|\/\/)/i.test(r)) return m;
    const id = ids(resolvePath(fromFile, r), parts(r).pop());
    return id ? `![${alt}](att:${id}${title || ""})` : m;
  });
  s = s.replace(WIKI_IMG, (m, name, alias) => {
    if (!isImageFile(name.trim())) return m;
    const id = ids(resolvePath(fromFile, name.trim()), parts(name.trim()).pop());
    const label = alias && !/^\d+(x\d+)?$/.test(alias.trim()) ? alias : parts(name).pop().replace(IMG_EXT, ""); // "|300" is a width, not a caption
    return id ? `![${label.replace(/[[\]]/g, "")}](att:${id})` : m;
  });
  return s;
}
