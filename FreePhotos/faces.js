// Photos with faces, using the browser's own built-in FaceDetector (Shape
// Detection API) only when it exists: no model is downloaded, nothing leaves
// the device, and faces are only counted, never recognised or matched.
// Results (face counts per photo) live in IndexedDB "freephotos" meta "faces".
import { h, clear, toast, fmt } from "../core/core.js";
import { db, onWhile } from "./store.js";
import { allItems, thumbURL, byTaken } from "./library.js";
import { photoGrid, emptyState, btn, chipRow } from "./ui.js";
import { openViewer } from "./viewer.js";

export const facesAvailable = () => typeof window !== "undefined" && "FaceDetector" in window;
let cache = null;
const load = async () => cache || (cache = (await db.get("meta", "faces").catch(() => null)) || { v: 1, map: {} });
const save = () => db.put("meta", "faces", cache);

async function countFaces(det, it) {
  const url = await thumbURL(it);
  if (!url) return null;
  const img = new Image();
  img.src = url;
  await img.decode();
  const bmp = await createImageBitmap(img);
  try { return (await det.detect(bmp)).length; } finally { bmp.close && bmp.close(); }
}
let running = false;
export async function scanFaces({ onProgress } = {}) {
  if (!facesAvailable() || running) return 0;
  running = true;
  await load();
  let det;
  try { det = new window.FaceDetector({ maxDetectedFaces: 20, fastMode: true }); } catch { running = false; return 0; }
  const todo = allItems().filter((i) => i.kind === "image" && i.thumb && !(i.id in cache.map));
  let n = 0;
  try {
    for (const it of todo) {
      try { const c = await countFaces(det, it); cache.map[it.id] = c == null ? -1 : c; } catch { cache.map[it.id] = -1; }
      n++;
      if (n % 25 === 0) { await save(); onProgress && onProgress(n, todo.length); }
    }
  } finally { await save(); running = false; }
  return n;
}

const GROUPS = [["any", "With faces"], ["one", "Portraits"], ["two", "Two people"], ["group", "Groups (3+)"], ["none", "No faces"]];
const inGroup = (c, g) => (g === "any" ? c > 0 : g === "one" ? c === 1 : g === "two" ? c === 2 : g === "group" ? c >= 3 : c === 0);

export function facesPage(q = {}) {
  const page = h("div.page.faces-page");
  let group = GROUPS.some(([g]) => g === q.g) ? q.g : "any";
  const render = async () => {
    clear(page).append(h("div.page-head", h("h1", "People photos"), h("span.muted.small", "Faces are counted, never recognised")));
    if (!facesAvailable()) {
      page.append(emptyState("face", "Not available in this browser", "This uses the face detection built into some browsers (Chrome on Android and macOS, or with the Shape Detection flag). FreePhotos doesn't download face models, so nothing changes here until the browser has it."));
      return;
    }
    await load();
    const items = allItems().filter((i) => i.kind === "image" && i.thumb);
    const scanned = items.filter((i) => i.id in cache.map).length;
    const status = h("p.small.muted", `${fmt.num(scanned)} of ${fmt.num(items.length)} photos checked on this device.`);
    page.append(h("div.row.wrap", chipRow(GROUPS, group, (v) => { group = v; history.replaceState(null, "", "#/faces?g=" + v); render(); }, "wrap"),
      scanned < items.length ? btn("face", "Check photos now", async () => { status.textContent = "Checking…"; await scanFaces({ onProgress: (n, t) => { status.textContent = `Checking… ${n} of ${t}`; } }); render(); }, "primary sm") : null), status);
    const list = byTaken(items.filter((i) => i.id in cache.map && inGroup(cache.map[i.id], group)));
    page.append(list.length ? photoGrid({ items: list, group: "month", onOpen: (it, l) => openViewer(l, l.indexOf(it)) }) : emptyState("face", "Nothing here yet", scanned < items.length ? "Check your photos first: it runs on this device." : "No photos in this group."));
    if (scanned < items.length && !running) scanFaces().then((n) => { if (n && page.isConnected) render(); });
  };
  render();
  onWhile(page, "library", () => { if (!running) render(); });
  return page;
}
void toast;
