// FreeBooks library tools (Calibre-style): edit a book's details, original
// generated covers, tags, bulk actions on many books at once, a duplicate
// finder and library export (CSV / JSON). Everything stays on this device;
// custom covers are stored next to the book files ("freebooks-files").
import { h, toast, dialog, menu, confirmDialog, promptDialog, pickFiles, downloadBlob, plural } from "../core/core.js";
import { getBook, patchBook, allBooks, allProgress, allShelves, saveShelf, removeBook, files, forgetCover, highlightsFor } from "./store.js";
import { cover, STATUS } from "./ui.js";
import { normTags, findDuplicates, keeperOf, libraryCsv, libraryRows } from "./logic.js";
import { myBooks } from "./profiles.js";

const refreshPage = () => dispatchEvent(new HashChangeEvent("hashchange"));

/* -------------------------------------------------------- cover generator */
const hash = (s = "") => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; };
const PALETTES = [["#1f3a5f", "#f2e8cf", "#e0a458"], ["#5b2333", "#f7f4f3", "#c9a227"], ["#264d3b", "#efe6d2", "#d98e48"], ["#2b2d42", "#edf2f4", "#ef233c"], ["#3d405b", "#f4f1de", "#e07a5f"],
  ["#0b3954", "#fefffe", "#ff5a5f"], ["#4a306d", "#f4ebd9", "#d4a373"], ["#283618", "#fefae0", "#dda15e"], ["#14213d", "#e5e5e5", "#fca311"], ["#6b2737", "#f3e9dc", "#5e8c61"]];
export const COVER_STYLES = [["classic", "Classic"], ["modern", "Modern"], ["minimal", "Minimal"], ["geometric", "Geometric"], ["stripes", "Penguin-ish stripes"]];

function wrapLines(g, text, maxW, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (g.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, "") + "…"; }
  return lines;
}
// Fit a title into a box: shrink the font until it fits in at most `maxLines` lines.
function fitText(g, text, { font, size, min, maxW, maxLines, weight = "700" }) {
  let s = size, lines;
  do { g.font = `${weight} ${s}px ${font}`; lines = wrapLines(g, text, maxW, maxLines); s -= 4; } while (s >= min && (lines.length > maxLines || lines.some((l) => g.measureText(l).width > maxW)));
  return { lines, size: s + 4 };
}

export function drawCover(book, style = "classic", W = 600, H = 900) {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  const seed = hash((book.title || "") + "|" + (book.author || ""));
  const [ink, paper, accent] = PALETTES[seed % PALETTES.length];
  const title = (book.title || "Untitled").replace(/\s*[;]\s*/g, ": ");
  const [main, sub] = title.split(/:\s+/, 2);
  const author = (book.author || "").toUpperCase();
  const serif = 'Georgia, "Iowan Old Style", "Times New Roman", serif', sans = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif';
  g.textAlign = "center"; g.textBaseline = "alphabetic";
  const lines = (arr, x, y, lh) => arr.forEach((l, i) => g.fillText(l, x, y + i * lh));
  if (style === "classic") {
    g.fillStyle = ink; g.fillRect(0, 0, W, H);
    g.strokeStyle = accent; g.lineWidth = 6; g.strokeRect(30, 30, W - 60, H - 60); g.lineWidth = 2; g.strokeRect(44, 44, W - 88, H - 88);
    g.fillStyle = paper;
    const t = fitText(g, main, { font: serif, size: 64, min: 30, maxW: W - 140, maxLines: 5 });
    const top = H * 0.36 - (t.lines.length * t.size * 1.15) / 2;
    lines(t.lines, W / 2, top + t.size, t.size * 1.15);
    let y = top + t.size + t.lines.length * t.size * 1.15;
    if (sub) { g.font = `italic 26px ${serif}`; lines(wrapLines(g, sub, W - 160, 3), W / 2, y + 10, 34); }
    g.fillStyle = accent; g.beginPath(); g.arc(W / 2, H * 0.66, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = paper; g.font = `600 24px ${sans}`; g.letterSpacing = "4px";
    lines(wrapLines(g, author, W - 160, 2), W / 2, H * 0.78, 32);
  } else if (style === "modern") {
    g.fillStyle = paper; g.fillRect(0, 0, W, H);
    g.fillStyle = accent; g.fillRect(0, 0, W, H * 0.55);
    g.fillStyle = ink; g.fillRect(60, H * 0.55 - 6, W * 0.4, 12);
    g.textAlign = "left"; g.fillStyle = ink;
    const t = fitText(g, main, { font: sans, size: 76, min: 32, maxW: W - 120, maxLines: 5, weight: "800" });
    lines(t.lines, 60, H * 0.55 - 40 - (t.lines.length - 1) * t.size * 1.05, t.size * 1.05);
    if (sub) { g.font = `400 26px ${sans}`; lines(wrapLines(g, sub, W - 120, 3), 60, H * 0.55 + 60, 34); }
    g.font = `700 26px ${sans}`; lines(wrapLines(g, author, W - 120, 2), 60, H - 80, 34);
  } else if (style === "minimal") {
    g.fillStyle = "#f6f3ee"; g.fillRect(0, 0, W, H);
    g.fillStyle = "#1a1a1a";
    g.font = `500 22px ${sans}`; lines(wrapLines(g, author, W - 120, 2), W / 2, 110, 30);
    const t = fitText(g, main, { font: serif, size: 58, min: 28, maxW: W - 120, maxLines: 6, weight: "400" });
    lines(t.lines, W / 2, H / 2 - ((t.lines.length - 1) * t.size * 1.2) / 2, t.size * 1.2);
    g.fillStyle = accent; g.fillRect(W / 2 - 30, H - 120, 60, 4);
  } else if (style === "geometric") {
    g.fillStyle = ink; g.fillRect(0, 0, W, H);
    let r = seed;
    const rnd = () => ((r = Math.imul(r ^ (r >>> 15), 2246822519) >>> 0) % 1000) / 1000;
    for (let i = 0; i < 14; i++) {
      g.globalAlpha = 0.25 + rnd() * 0.5;
      g.fillStyle = [accent, paper, "#ffffff"][i % 3];
      const x = rnd() * W, y = rnd() * H * 0.6, s = 40 + rnd() * 180;
      g.beginPath();
      if (i % 3 === 0) g.arc(x, y, s / 2, 0, Math.PI * 2);
      else if (i % 3 === 1) g.rect(x - s / 2, y - s / 2, s, s);
      else { g.moveTo(x, y - s / 2); g.lineTo(x + s / 2, y + s / 2); g.lineTo(x - s / 2, y + s / 2); g.closePath(); }
      g.fill();
    }
    g.globalAlpha = 1;
    g.fillStyle = paper; g.fillRect(0, H * 0.62, W, H * 0.38);
    g.fillStyle = ink;
    const t = fitText(g, main, { font: serif, size: 54, min: 26, maxW: W - 100, maxLines: 3 });
    lines(t.lines, W / 2, H * 0.62 + 30 + t.size, t.size * 1.12);
    g.fillStyle = accent; g.font = `700 22px ${sans}`; lines(wrapLines(g, author, W - 100, 1), W / 2, H - 50, 28);
  } else {
    // stripes: three bands, title on the middle one
    g.fillStyle = accent; g.fillRect(0, 0, W, H);
    g.fillStyle = paper; g.fillRect(0, H * 0.3, W, H * 0.4);
    g.fillStyle = ink; g.font = `700 20px ${sans}`; g.fillText("FREEBOOKS", W / 2, H * 0.15);
    const t = fitText(g, main, { font: sans, size: 56, min: 26, maxW: W - 90, maxLines: 4, weight: "700" });
    const block = t.lines.length * t.size * 1.1;
    lines(t.lines, W / 2, H * 0.5 - block / 2 + t.size * 0.85 - (author ? 20 : 0), t.size * 1.1);
    g.font = `400 24px ${sans}`; lines(wrapLines(g, book.author || "", W - 90, 1), W / 2, H * 0.5 + block / 2 + 18, 30);
  }
  return c;
}
export const coverBlob = (book, style) => new Promise((res) => drawCover(book, style).toBlob((b) => res(b), "image/jpeg", 0.88));

async function setCoverBlob(id, blob) {
  await files.put("files", "cover:" + id, blob);
  forgetCover(id);
  await patchBook(id, { hasCover: true, customCover: true });
}
async function clearCustomCover(id) {
  await files.del("files", "cover:" + id).catch(() => {});
  forgetCover(id);
  await patchBook(id, { hasCover: false, customCover: false });
}

export async function coverDialog(id) {
  const b = await getBook(id);
  if (!b) return;
  let close;
  const pick = async (style) => { await setCoverBlob(id, await coverBlob(b, style)); toast("New cover saved."); close && close(); };
  const grid = h("div.cover-styles", COVER_STYLES.map(([k, l]) => {
    const cv = drawCover(b, k);
    return h("button.cover-style", { type: "button", onclick: () => pick(k), "aria-label": "Use the " + l + " cover" }, cv, h("span.small", l));
  }));
  await dialog({ title: "Make a cover", wide: true, body: h("div.stack", h("p.small.muted", "Original typeset covers made on this device from the title and author."), grid), actions: [{ label: "Cancel" }], onOpen: (_b, c) => { close = c; } });
}

/* ---------------------------------------------------------- details editor */
export async function editBookDialog(id) {
  const b = await getBook(id);
  if (!b) { toast("Add this book to your library first."); return false; }
  const f = (label, input, hint) => h("label.field", h("span", label), input, hint ? h("span.small.muted", hint) : null);
  const inp = (v, attrs = {}) => h("input.input", { value: v ?? "", ...attrs });
  const title = inp(b.title, { required: true }), author = inp(b.author, { placeholder: "e.g. Jane Austen; Mark Twain" });
  const series = inp(b.series && b.series.name, { placeholder: "Series name", list: "fb-series-list" }), num = inp(b.series && b.series.n, { type: "number", step: "0.5", min: "0", placeholder: "#", style: "max-width:6em" });
  const tags = inp((b.tags || []).join(", "), { placeholder: "e.g. classics, school, favourites", list: "fb-tag-list" });
  const lang = inp(b.lang, { placeholder: "en", maxlength: "8", style: "max-width:7em" }), year = inp(b.year, { placeholder: "1813", maxlength: "12", style: "max-width:8em" });
  const publisher = inp(b.publisher, { placeholder: "Publisher (for citations)" }), translator = inp(b.translator, { placeholder: "Translator" });
  const desc = h("textarea.input", { rows: 4, placeholder: "Description" }, b.description || "");
  const all = await allBooks();
  const seriesList = h("datalist#fb-series-list", [...new Set(all.map((x) => x.series && x.series.name).filter(Boolean))].map((s) => h("option", { value: s })));
  const tagList = h("datalist#fb-tag-list", [...new Set(all.flatMap((x) => x.tags || []))].map((s) => h("option", { value: s })));
  const cv = h("div.edit-cover", cover(b));
  const redrawCover = async () => { const nb = await getBook(id); cv.replaceChildren(cover(nb)); };
  const coverBtns = h("div.row.wrap",
    h("button.btn.ghost.sm", { type: "button", onclick: async () => { const [img] = await pickFiles({ accept: "image/*", multiple: false }); if (!img) return; if (img.size > 8e6) { toast("That image is too big (8 MB max)."); return; } await setCoverBlob(id, img); redrawCover(); } }, "Choose image…"),
    h("button.btn.ghost.sm", { type: "button", onclick: async () => { await coverDialog(id); redrawCover(); } }, "Generate…"),
    b.customCover ? h("button.btn.ghost.sm", { type: "button", onclick: async () => { await clearCustomCover(id); redrawCover(); } }, "Remove custom cover") : null);
  const body = h("form.stack.edit-book", { onsubmit: (e) => e.preventDefault() },
    h("div.row.edit-top", cv, h("div.stack.grow", f("Title", title), f("Author(s)", author, "Separate several authors with ; or \"and\"."), coverBtns)),
    h("div.row.wrap", f("Series", series), f("Number", num)),
    f("Tags", tags, "Comma-separated. Tags show up as filters in your library."),
    h("div.row.wrap", f("Language", lang), f("First published", year), f("Translator", translator)),
    f("Publisher", publisher),
    f("Description", desc), seriesList, tagList);
  const ok = await dialog({ title: "Edit details", wide: true, body, actions: [{ label: "Cancel" }, { label: "Save", value: true, primary: true }] });
  if (!ok) return false;
  const name = series.value.trim();
  await patchBook(id, {
    title: title.value.trim() || b.title, author: author.value.trim(), series: name ? { name, n: num.value === "" ? null : parseFloat(num.value) } : null,
    tags: normTags(tags.value), lang: lang.value.trim().toLowerCase(), year: year.value.trim(), publisher: publisher.value.trim(), translator: translator.value.trim(), description: desc.value.trim(), edited: Date.now(),
  });
  toast("Details saved.");
  return true;
}

/* ------------------------------------------------------------ bulk actions */
export async function bulkMenu(e, ids, done) {
  if (!ids.length) { toast("Select some books first."); return; }
  const n = ids.length;
  const each = async (fn) => { for (const id of ids) await patchBook(id, fn); done(); };
  const shelves = await allShelves();
  menu(e, [
    { label: "Add tags…", icon: "add", onclick: async () => { const t = await promptDialog(`Add tags to ${plural(n, "book")}`, { placeholder: "e.g. school, summer", okLabel: "Add" }); const add = normTags(t || ""); if (add.length) { await each((b) => ({ tags: normTags([...(b.tags || []), ...add]) })); toast(`Tagged ${plural(n, "book")}.`); } } },
    { label: "Remove a tag…", icon: "remove", onclick: async () => { const t = await promptDialog("Remove which tag?", { okLabel: "Remove" }); const rm = normTags(t || ""); if (rm.length) await each((b) => ({ tags: (b.tags || []).filter((x) => !rm.includes(x)) })); } },
    ...shelves.map((s) => ({ label: "Add to shelf: " + s.name, icon: "library", onclick: () => each((b) => ({ shelves: [...new Set([...(b.shelves || []), s.id])] })) })),
    { label: "Add to a new shelf…", icon: "library", onclick: async () => { const nm = await promptDialog("New shelf", { okLabel: "Create" }); if (!nm || !nm.trim()) return; const s = await saveShelf({ name: nm.trim() }); await each((b) => ({ shelves: [...(b.shelves || []), s.id] })); toast(`Added to ${s.name}.`); } },
    "-",
    ...Object.entries(STATUS).map(([k, l]) => ({ label: "Mark: " + l, icon: k === "finished" ? "check" : "bookmark", onclick: () => each((b) => ({ status: k, finishedAt: k === "finished" ? b.finishedAt || Date.now() : b.finishedAt })) })),
    { label: "Set series…", icon: "library", onclick: async () => { const nm = await promptDialog(`Series for ${plural(n, "book")}`, { placeholder: "Numbered in the order shown", okLabel: "Set" }); if (!nm || !nm.trim()) return; let i = 1; for (const id of ids) await patchBook(id, { series: { name: nm.trim(), n: i++ } }); done(); } },
    "-",
    { label: "Make covers for books without one", icon: "photo", onclick: async () => { let made = 0; for (const id of ids) { const b = await getBook(id); if (b && !b.hasCover && !b.cover) { await setCoverBlob(id, await coverBlob(b, COVER_STYLES[made % COVER_STYLES.length][0])); made++; } } toast(made ? `Made ${plural(made, "cover")}.` : "All of these already have covers."); done(); } },
    { label: "Export these (CSV)", icon: "download", onclick: () => exportLibrary("csv", ids) },
    { label: `Remove ${plural(n, "book")} from library`, icon: "delete", danger: true, onclick: async () => {
      if (!(await confirmDialog(`Remove ${plural(n, "book")}?`, "Their files, highlights, notes and bookmarks are removed from this device. This can't be undone.", "Remove", true))) return;
      for (const id of ids) await removeBook(id);
      toast(`Removed ${plural(n, "book")}.`); done(true);
    } },
  ]);
}

/* --------------------------------------------------------------- export */
export async function exportLibrary(kind = "csv", ids = null) {
  const [all, progress, shelves] = await Promise.all([myBooks(), allProgress(), allShelves()]);
  const books = ids ? all.filter((b) => ids.includes(b.id)) : all;
  if (!books.length) { toast("Your library is empty."); return; }
  const day = new Date().toISOString().slice(0, 10);
  if (kind === "json") {
    const data = { app: "FreeBooks", exported: new Date().toISOString(), books: libraryRows(books, { progress, shelves }) };
    downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), `freebooks-library-${day}.json`);
  } else downloadBlob(new Blob([libraryCsv(books, { progress, shelves })], { type: "text/csv;charset=utf-8" }), `freebooks-library-${day}.csv`);
  toast(`Exported ${plural(books.length, "book")}.`);
}

/* ------------------------------------------------------- duplicate finder */
export async function duplicatesDialog() {
  const books = await myBooks();
  const groups = findDuplicates(books);
  const notes = new Map();
  await Promise.all(books.map(async (b) => notes.set(b.id, (await highlightsFor(b.id)).length)));
  const body = h("div.stack");
  let close;
  const render = async () => {
    const cur = findDuplicates(await myBooks());
    if (!cur.length) { body.replaceChildren(h("p", "No duplicates found. Every book in your library is there once.")); return; }
    body.replaceChildren(h("p.small.muted", `${plural(cur.length, "possible duplicate")}. The suggested copy to keep is marked; removing a copy adds its shelves, tags and rating to the one you keep.`),
      ...cur.map((g) => {
        const keep = keeperOf(g, (b) => notes.get(b.id) || 0);
        return h("div.card.dup-group", h("strong", g[0].title),
          h("div.list", g.map((b) => h("div.item",
            h("span.thumb", cover(b, { size: "mini" })),
            h("span.meta", h("span.title", (b === keep ? "✓ Keep · " : "") + (b.author || "Unknown author")),
              h("span.sub", [b.format ? b.format.toUpperCase() : "", b.downloaded ? "on this device" : "not downloaded", (b.source && b.source.kind) || "", notes.get(b.id) ? plural(notes.get(b.id), "highlight") : "", b.status ? STATUS[b.status] : ""].filter(Boolean).join(" · "))),
            b === keep ? null : h("button.btn.ghost.sm", { type: "button", onclick: async () => {
              const n = notes.get(b.id) || 0;
              if (n && !(await confirmDialog("Remove this copy?", `It has ${plural(n, "highlight")} that will be removed too.`, "Remove", true))) return;
              await patchBook(keep.id, (k) => ({ shelves: [...new Set([...(k.shelves || []), ...(b.shelves || [])])], tags: normTags([...(k.tags || []), ...(b.tags || [])]), rating: k.rating || b.rating, status: k.status || b.status, review: k.review || b.review }));
              await removeBook(b.id);
              toast("Duplicate removed.");
              render();
            } }, "Remove")))));
      }));
  };
  await render();
  await dialog({ title: "Duplicate finder", wide: true, body, actions: [{ label: "Done" }], onOpen: (_b, c) => { close = c; } });
  refreshPage();
  return groups.length;
}

export async function makeMissingCovers() {
  const bs = (await myBooks()).filter((b) => !b.hasCover && !b.cover);
  let i = 0;
  for (const b of bs) await setCoverBlob(b.id, await coverBlob(b, COVER_STYLES[i++ % COVER_STYLES.length][0]));
  toast(bs.length ? `Made ${plural(bs.length, "cover")}.` : "Every book already has a cover.");
  refreshPage();
}

/* ---------------------------------------------------- library tools menu */
export function libraryToolsMenu(e, { select } = {}) {
  menu(e, [
    select ? { label: "Select books…", icon: "check", onclick: select } : null,
    { label: "Find duplicates", icon: "search", onclick: () => duplicatesDialog() },
    { label: "Make covers for books without one", icon: "photo", onclick: makeMissingCovers },
    "-",
    { label: "Export library (CSV spreadsheet)", icon: "download", onclick: () => exportLibrary("csv") },
    { label: "Export library (JSON)", icon: "download", onclick: () => exportLibrary("json") },
    { label: "Book clubs", icon: "chat", onclick: () => { location.hash = "#/club"; } },
  ]);
}
