// FreeBooks custom fonts: import font files (TTF, OTF, WOFF, WOFF2) from your
// device and read with them. Files stay on this device (IndexedDB
// "freebooks-files", key "font:<name>"); the list is localStorage "freebooks.fonts".
import { toast, pickFiles, confirmDialog } from "../core/core.js";
import { store, files } from "./store.js";

export const customFonts = () => store.get("fonts", []);
// Fonts are read into memory whole; real font files are well under 30 MB (big CJK fonts ~20 MB).
export const FONT_MAX = 30 * 1024 * 1024;
const loaded = new Set();

export async function loadCustomFonts() {
  if (typeof FontFace !== "function") return;
  for (const f of customFonts()) {
    if (loaded.has(f.family)) continue;
    try {
      const blob = await files.get("files", f.key);
      if (!blob) continue;
      const face = new FontFace(f.family, await blob.arrayBuffer());
      await face.load();
      document.fonts.add(face);
      loaded.add(f.family);
    } catch (e) { console.warn("FreeBooks: couldn't load font", f.name, e); }
  }
}

export async function importFonts() {
  const list = await pickFiles({ accept: ".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2", multiple: true });
  let added = null;
  for (const file of list) {
    if (!/\.(ttf|otf|woff2?)$/i.test(file.name)) { toast(`"${file.name}" isn't a font file.`); continue; }
    if (file.size > FONT_MAX) { toast(`"${file.name}" is too big for a font (30 MB at most).`); continue; }
    const name = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
    const family = "FB " + name.replace(/[^\w ]+/g, "");
    try {
      const face = new FontFace(family, await file.arrayBuffer());
      await face.load();
      document.fonts.add(face);
      loaded.add(family);
    } catch { toast(`"${file.name}" couldn't be read as a font.`); continue; }
    const key = "font:" + family;
    await files.put("files", key, file);
    store.set("fonts", [...customFonts().filter((f) => f.family !== family), { name, family, key, size: file.size }]);
    added = family;
  }
  if (added) toast("Font added. Pick it in the reader's Aa menu.");
  return added;
}

export async function removeFont(family) {
  const f = customFonts().find((x) => x.family === family);
  if (!f || !(await confirmDialog("Remove font?", `"${f.name}" is deleted from this device.`, "Remove", true))) return false;
  await files.del("files", f.key).catch(() => {});
  store.set("fonts", customFonts().filter((x) => x.family !== family));
  return true;
}
