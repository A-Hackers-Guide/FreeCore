// Batch operations: paste edits / apply a filter to many photos, and the
// small edited thumbnails that make the grid show edits. All on-device.
import { h, toast, dialog } from "../core/core.js";
import { store } from "./store.js";
import { getEdit, saveEdit, thumbFrom } from "./library.js";
import { loadBitmap, render } from "./render.js";
import { normalizeRecipe, pasteInto, pasteParts, partsIn, COPY_PARTS, FILTERS } from "./recipe.js";

export async function renderThumbFor(item, recipe) {
  try {
    const bmp = await loadBitmap(item, { maxSide: 900 });
    const c = render(bmp, recipe, { maxSide: 700 });
    return await thumbFrom(c, c.width, c.height);
  } catch { return null; }
}

async function applyEach(items, makeRecipe, label) {
  const imgs = items.filter((i) => i.kind === "image" && !i.missing);
  if (!imgs.length) { toast("Choose some photos first."); return 0; }
  const t = toast(`${label} 0 of ${imgs.length}…`, { ms: 600000 });
  const span = t.querySelector("span");
  let n = 0;
  try {
    for (const it of imgs) {
      const r = makeRecipe(normalizeRecipe(getEdit(it.id) || {}));
      await saveEdit(it.id, r, await renderThumbFor(it, r));
      n++;
      if (span) span.textContent = `${label} ${n} of ${imgs.length}…`;
    }
  } finally { t.remove(); }
  toast(`${label.replace(/…$/, "")} done on ${n} photo${n === 1 ? "" : "s"}.`);
  return n;
}

export function pasteEditsTo(items) {
  const c = store.get("clipboard", null);
  if (!c) { toast("Copy edits from a photo first (Editor → Copy edits)."); return; }
  return applyEach(items, (r) => pasteInto(r, c), "Pasting edits");
}

// Tick list of the parts a copy holds (editor and grid "Paste some edits…"). Resolves to part ids or null.
export async function choosePartsDialog(copied, title = "Paste some edits") {
  const have = partsIn(copied);
  if (!have.length) { toast("The copied edits don't change anything."); return null; }
  const last = new Set(store.get("pasteParts", have));
  const boxes = COPY_PARTS.filter((p) => have.includes(p.id)).map((p) => {
    const cb = h("input", { type: "checkbox", checked: last.has(p.id), value: p.id });
    return { cb, row: h("label.row.paste-part", cb, h("span", p.label)) };
  });
  const ok = await dialog({ title, body: h("div.stack", h("p.small.muted", "Choose what to bring over. Everything else on the photo stays as it is."), ...boxes.map((b) => b.row)), actions: [{ label: "Cancel", value: false }, { label: "Paste", primary: true, value: true }] });
  if (!ok) return null;
  const parts = boxes.filter((b) => b.cb.checked).map((b) => b.cb.value);
  if (!parts.length) { toast("Nothing chosen."); return null; }
  store.set("pasteParts", parts);
  return parts;
}
export async function pasteSomeTo(items) {
  const c = store.get("clipboard", null);
  if (!c) { toast("Copy edits from a photo first (Editor → Copy edits)."); return; }
  const parts = await choosePartsDialog(c, `Paste some edits on ${items.length} photo${items.length === 1 ? "" : "s"}`);
  if (!parts) return;
  return applyEach(items, (r) => pasteParts(r, c, parts), "Pasting edits");
}

export async function applyFilterTo(items) {
  let pick = null, amount = 100;
  const grid = h("div.filter-pick", FILTERS.map((f) => h("button.chip", { type: "button", onclick: (e) => { pick = f.id; for (const b of grid.children) b.classList.toggle("on", b === e.currentTarget); } }, f.name)));
  const amt = h("input.range", { type: "range", min: "10", max: "100", value: "100", "aria-label": "Strength", oninput: () => { amount = +amt.value; } });
  const ok = await dialog({ title: `Apply a filter to ${items.length} photo${items.length === 1 ? "" : "s"}`, body: h("div.stack", grid, h("label.field", h("span", "Strength"), amt), h("p.small.muted", "Edits are non-destructive: each photo keeps its original and its other edits.")), actions: [{ label: "Cancel", value: false }, { label: "Apply", primary: true, value: true }] });
  if (!ok || !pick) return;
  return applyEach(items, (r) => ({ ...r, filter: { id: pick, amount } }), "Applying filter");
}

// Apply a saved look preset (Editor → Filters → Presets) to many photos.
export async function applyPresetTo(items) {
  const presets = store.get("presets", []);
  if (!presets.length) { toast("Save a preset first: Editor → Filters → Save as preset."); return; }
  let pick = null;
  const grid = h("div.filter-pick", presets.map((p) => h("button.chip", { type: "button", onclick: (e) => { pick = p; for (const b of grid.children) b.classList.toggle("on", b === e.currentTarget); } }, p.name)));
  const ok = await dialog({ title: `Apply a preset to ${items.length} photo${items.length === 1 ? "" : "s"}`, body: h("div.stack", grid, h("p.small.muted", "The preset's look replaces each photo's colour settings. Crops and retouching stay.")), actions: [{ label: "Cancel", value: false }, { label: "Apply", primary: true, value: true }] });
  if (!ok || !pick) return;
  return applyEach(items, (r) => pasteInto(r, pick.look), "Applying preset");
}
