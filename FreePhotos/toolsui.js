// Small library tools: tags for many photos at once, the CSV catalog,
// invert selection, and the shortcuts & gestures sheet (keyboard, remote /
// gamepad, touch) for every way FreePhotos can be driven.
import { h, dialog, toast, downloadBlob, plural, confirmDialog } from "../core/core.js";
import { lib, allItems, allTags, tagMany, albumsOf } from "./library.js";
import { catalogCSV } from "./catalog.js";
import { sel, setSelection } from "./ui.js";

export async function tagDialog(items) {
  if (!items.length) { toast("Select photos first."); return; }
  const ids = items.map((i) => i.id);
  const counts = new Map();
  for (const it of items) for (const t of it.tags || []) counts.set(t, (counts.get(t) || 0) + 1);
  const input = h("input.input", { type: "text", placeholder: "New tags, separated by commas", "aria-label": "Tags to add", autocomplete: "off" });
  const remove = new Set();
  const have = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const haveRow = h("div.chips.wrap", have.map(([t, n]) => {
    const c = h("button.chip", { type: "button", "aria-pressed": "false", title: "Remove this tag", onclick: () => { const on = !remove.has(t); on ? remove.add(t) : remove.delete(t); c.classList.toggle("strike", on); c.setAttribute("aria-pressed", String(on)); } }, t, h("span.muted.small", ` ${n}/${items.length}`));
    return c;
  }));
  const others = allTags().filter((t) => !counts.has(t)).slice(0, 24);
  const suggest = h("div.chips.wrap", others.map((t) => h("button.chip", { type: "button", onclick: () => { input.value = (input.value.trim() ? input.value.replace(/,?\s*$/, ", ") : "") + t; input.focus(); } }, "+ " + t)));
  const ok = await dialog({
    title: `Tags for ${plural(items.length, "item")}`,
    body: h("div.stack",
      h("label.field", h("span", "Add"), input),
      others.length ? h("div.stack", h("span.small.muted", "Tags you've used"), suggest) : null,
      have.length ? h("div.stack", h("span.small.muted", "On these photos (tap to remove)"), haveRow) : null,
      h("p.small.muted", "Tags are searchable (Search → type the tag) and usable in smart albums.")),
    actions: [{ label: "Cancel", value: false }, { label: "Save", primary: true, value: true }],
  });
  if (!ok) return;
  const add = input.value.split(",").map((t) => t.trim()).filter(Boolean);
  if (!add.length && !remove.size) return;
  await tagMany(ids, add, [...remove]);
  toast([add.length ? `Added ${plural(add.length, "tag")}` : "", remove.size ? `removed ${plural(remove.size, "tag")}` : ""].filter(Boolean).join(", ") + ".");
}

// CSV of the selection (or the whole library). Location only when the user says so.
export async function exportCatalog(items = null) {
  const list = (items && items.length ? items : allItems()).slice().sort((a, b) => a.taken - b.taken);
  if (!list.length) { toast("Nothing to list yet."); return; }
  const hasGps = list.some((i) => i.gps);
  const withGps = hasGps ? await confirmDialog("Include locations?", "The file will list where each photo was taken. Leave locations out if you plan to share the file.", "Include locations") : false;
  const csv = catalogCSV(list, { albumsOf: (id) => albumsOf(id).map((a) => a.name), includeGps: !!withGps });
  const d = new Date();
  downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), `FreePhotos catalog ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.csv`);
  toast(`Listed ${plural(list.length, "item")}. Opens in any spreadsheet app.`);
}

export function invertSelection() {
  if (!sel.order.length) { toast("Nothing to select here."); return; }
  const next = sel.order.filter((id) => !sel.ids.has(id));
  setSelection(next, next[0] || null);
  toast(next.length ? `${plural(next.length, "item")} selected.` : "Selection cleared.", { ms: 1500 });
}

const KEYS = [
  ["Browsing", [["← →", "Move between photos (grid and viewer)"], ["↑ ↓", "Move up and down the grid"], ["Enter", "Open photo"], ["Shift + arrows", "Select while moving"], ["X", "Select / unselect the focused photo"], ["Ctrl + A", "Select all"], ["Esc", "Close / clear selection"], ["/", "Search"], ["J", "Jump to date"], ["+ / -", "Bigger / smaller thumbnails"], ["S", "Slideshow"], ["M", "Places map"], ["N", "Add photos"], ["C", "Camera"], ["Ctrl + K", "Command palette (every action)"], ["?", "Keyboard help for this screen"]]],
  ["Organising", [["F", "Favourite"], ["1 … 5", "Rate"], ["0", "Clear rating"], ["P / X / U", "Pick / reject / clear flag (viewer)"], ["6 7 8 9", "Red, yellow, green, blue label"], ["A", "Add selected to an album"], ["T", "Tags for selected"], ["Delete", "Move to trash"], ["Ctrl + Shift + S", "Share selected"]]],
  ["Viewer", [["I", "Photo info"], ["E", "Edit"], ["R", "Rotate"], ["Space", "Play video / slideshow"], ["Home / End", "First / last photo"]]],
];
const PAD = [["D-pad", "Move focus"], ["A", "Open / choose"], ["B", "Back"], ["X", "Favourite (viewer)"], ["Y", "Slideshow / play"], ["LB / RB", "Previous / next photo"], ["LT / RT", "Zoom out / in"], ["View", "Flag as pick"], ["Menu", "Photo info"], ["L3", "Calendar"], ["R3", "Memories slideshow"]];
const TOUCH = [["Tap", "Open photo"], ["Long-press", "Start selecting"], ["Pinch the grid", "Bigger / smaller thumbnails"], ["Swipe in the viewer", "Next / previous photo"], ["Pinch / double-tap a photo", "Zoom"], ["Drag the right edge", "Scrub through years"], ["Ctrl + scroll", "Thumbnail size (mouse)"]];

export function shortcutsSheet() {
  const table = (rows) => h("table.keys-table", h("tbody", rows.map(([k, d]) => h("tr", h("th", { scope: "row" }, h("kbd", k)), h("td", d)))));
  const body = h("div.keys-sheet",
    ...KEYS.map(([title, rows]) => h("section", h("h3", title), table(rows))),
    h("section", h("h3", "Remote & game controller"), table(PAD)),
    h("section", h("h3", "Touch & mouse"), table(TOUCH)));
  return dialog({ title: "Shortcuts & gestures", wide: true, body, actions: [{ label: "Print", value: "print" }, { label: "Close", primary: true, value: null }] }).then((v) => {
    if (v !== "print") return;
    const w = window.open("", "_blank");
    if (!w) { toast("Allow pop-ups to print the sheet."); return; }
    w.document.title = "FreePhotos shortcuts";
    const st = w.document.createElement("style");
    st.textContent = "body{font:14px system-ui,sans-serif;margin:24px;color:#111}h1{font-size:20px}h3{margin:18px 0 6px}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:4px 8px;border-bottom:1px solid #ddd;vertical-align:top}th{width:34%;white-space:nowrap}kbd{font:600 12px ui-monospace,monospace;border:1px solid #bbb;border-radius:4px;padding:1px 5px}section{break-inside:avoid}";
    w.document.head.append(st);
    const hd = w.document.createElement("h1"); hd.textContent = "FreePhotos: shortcuts & gestures";
    w.document.body.append(hd, w.document.importNode(body, true));
    w.focus(); w.print();
  });
}
void lib;
