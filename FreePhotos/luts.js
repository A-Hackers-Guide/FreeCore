// The user's LUT library: .cube files imported on this device, kept compactly
// in IndexedDB "freephotos" (meta "luts" + "lut:<id>", so they're in the suite
// backup) and registered for the pixel pipeline (lut.js). Also "export this
// look as a .cube" for other apps. Nothing is uploaded.
import { downloadBlob, toast } from "../core/core.js";
import { db } from "./store.js";
import { parseCube, packLut, unpackLut, setLut, dropLut, identityImage, cubeFromImage, MAX_CUBE_BYTES } from "./lut.js";
import { colorPass, lutPass } from "./pixels.js";
import { normalizeRecipe } from "./recipe.js";

let list = [];
let ready = null;
export const lutList = () => list.slice();
export function loadLuts() {
  return ready || (ready = (async () => {
    try {
      list = (await db.get("meta", "luts")) || [];
      for (const l of list) { const p = await db.get("meta", "lut:" + l.id); const u = unpackLut(p); if (u) setLut(l.id, u); }
    } catch { list = []; }
    return list;
  })());
}
export async function importCubeFile(file) {
  await loadLuts();
  if (file.size > MAX_CUBE_BYTES) throw new Error("This .cube file is too big."); // checked before reading it into memory
  const text = await file.text();
  const lut = parseCube(text); // throws with a readable message
  const id = "l" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const name = (lut.title || String(file.name || "").replace(/\.cube$/i, "")).replace(/[\u0000-\u001f\u007f]+/g, " ").slice(0, 60).trim() || "LUT";
  const packed = packLut(lut);
  await db.put("meta", "lut:" + id, packed);
  setLut(id, unpackLut(packed)); // same 8-bit data as after a reload, so previews never shift
  list = [...list, { id, name, size: lut.size, kind: lut.kind, added: Date.now() }];
  await db.put("meta", "luts", list);
  return { id, name };
}
export async function deleteLutFile(id) {
  await loadLuts();
  list = list.filter((l) => l.id !== id);
  await db.put("meta", "luts", list);
  await db.del("meta", "lut:" + id);
  dropLut(id);
}
// The colour part of a recipe (adjustments, filter, curves, levels, colour mixer, split toning, LUT) as a 33³ .cube.
export function lookToCube(recipe, title = "FreePhotos look", n = 33) {
  const r = normalizeRecipe(recipe);
  const img = identityImage(n);
  colorPass(img, r, { A: 0.9 });
  lutPass(img, r);
  return cubeFromImage(img, n, title);
}
export function downloadLook(recipe, name = "freephotos-look") {
  const text = lookToCube(recipe, name);
  downloadBlob(new Blob([text], { type: "text/plain" }), name.replace(/[^\w.-]+/g, "-") + ".cube");
  toast("Saved a .cube LUT. It works in Lightroom, Photoshop, Resolve, Premiere and more.", { ms: 4000 });
}
