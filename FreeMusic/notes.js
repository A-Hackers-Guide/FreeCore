// Per-song notes ("learn the bridge", "Dad's favourite", chords...): kept on
// this device in FreeMusic's settings store, so they're in backups too.
// Also: resetting a song's play count without touching your listening stats.
import { h, dialog, toast } from "../core/core.js";
import { store, emit } from "./store.js";
import { countsAfterReset } from "./playlogic.js";

const MAX = 2000;
export const noteFor = (id) => (id && (store.get("notes", {})[id] || {}).text) || "";
export const hasNote = (id) => !!noteFor(id);
export function setNote(t, text) {
  text = String(text || "").trim().slice(0, MAX);
  store.update("notes", {}, (m) => {
    if (text) m[t.id] = { text, title: t.title || "", artist: t.artist || "", at: Date.now() };
    else delete m[t.id];
    return m;
  });
  emit("notes", t.id);
}
export async function editNote(t) {
  if (!t) return;
  const old = noteFor(t.id);
  const area = h("textarea.input", { rows: 5, maxlength: MAX, placeholder: "Chords, memories, where you heard it…", "aria-label": `Note for "${t.title}"` });
  area.value = old;
  const v = await dialog({ title: old ? "Edit note" : "Add a note", body: h("label.field", h("span", t.title + (t.artist ? " · " + t.artist : "")), area),
    actions: [old ? { label: "Delete note", value: () => "" } : null, { label: "Cancel", value: null }, { label: "Save", primary: true, value: () => area.value }].filter(Boolean),
    onOpen: () => setTimeout(() => area.focus(), 50) });
  if (v == null) return;
  setNote(t, v);
  toast(String(v).trim() ? "Note saved." : "Note removed.", { ms: 1500 });
}
export const allNotes = () => Object.entries(store.get("notes", {})).map(([id, n]) => ({ id, ...n })).sort((a, b) => b.at - a.at);

/* ------------------------------------------------------------ play counts */
// { id: timestamp }: plays before that moment don't count for this song.
// "*" resets every song. Listening time and stats keep everything.
export const countResets = () => store.get("countReset", {});
export function resetPlayCount(ids) {
  const now = Date.now();
  store.update("countReset", {}, (m) => { for (const id of ids) m[id] = now; return m; });
  emit("playcounts");
}
export function resetAllPlayCounts() { store.set("countReset", { "*": Date.now() }); emit("playcounts"); }
export { countsAfterReset };
