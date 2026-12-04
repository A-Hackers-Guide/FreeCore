// Nearby reminders: "remind me when I'm near this place" (pick up a parcel,
// buy stamps at the post office). Checked against your position only while
// FreeMaps is open and has location on; nothing leaves the device and no
// background tracking is done. Kept in localStorage (freemaps.reminders).
import { h, clear, dialog, toast, notify, confirmDialog, promptDialog, haptic } from "../core/core.js";
import { formatLatLon } from "./geo.js";
import { RADII, MAX_REMINDERS, dueReminders } from "./remindlogic.js";
export { RADII, COOLDOWN_MS, MAX_REMINDERS, dueReminders } from "./remindlogic.js";
import { Loc } from "./location.js";
import { plainText } from "./safe.js";
import { app, ico, ibtn, distText } from "./ui.js";

const list = () => app.store.get("reminders", []);
const save = (l) => app.store.set("reminders", l);

export function initReminders() {
  const inside = new Set();
  let busy = false;
  Loc.on("position", (p) => {
    if (busy || p.simulated) return;
    const l = list();
    if (!l.length) return;
    const due = dueReminders(l, p, { inside });
    if (!due.length) return;
    busy = true;
    const now = Date.now();
    save(l.map((r) => due.some((d) => d.id === r.id) ? { ...r, fired: now } : r).filter((r) => !(r.once && due.some((d) => d.id === r.id))));
    for (const r of due) {
      haptic("warn");
      // Names and notes are shown as plain text (they may come from a restored backup).
      const name = plainText(r.name, 120) || "a saved place", note = plainText(r.note, 200);
      notify(`You're near ${name}`, { body: note || `Within ${distText(r.radius)} of ${name}.`, tag: "fm-rem-" + r.id, url: app.placeUrl ? app.placeUrl({ lat: r.lat, lon: r.lon, name: r.name }) : undefined, fallback: true });
    }
    busy = false;
  });
}

// "Remind me when I'm near…" for a place { name, lat, lon }.
export async function addReminder(place) {
  const l = list();
  if (l.length >= MAX_REMINDERS) { toast(`Up to ${MAX_REMINDERS} reminders`); return; }
  const note = h("input.input", { placeholder: "What to remember (optional)", "aria-label": "Reminder note", maxlength: "140" });
  const rad = h("select.input", { "aria-label": "Distance" }, RADII.map((r) => h("option", { value: r, selected: r === 200 }, "Within " + distText(r))));
  const once = h("input", { type: "checkbox", checked: true });
  const v = await dialog({ title: `Remind me near ${place.name || "this place"}`, body: h("div.stack",
    h("p.muted.small", "Works while FreeMaps is open with your location on (for example while navigating or recording). Kept on this device only."),
    note, rad, h("label.fm-switchrow", h("span.grow", "Only once (then delete it)"), h("span.switch", once, h("i")))),
  actions: [{ label: "Cancel", value: false }, { label: "Add reminder", value: true, primary: true }] });
  if (!v) return;
  const r = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: (place.name || formatLatLon(place.lat, place.lon)).slice(0, 80), lat: +place.lat, lon: +place.lon,
    radius: +rad.value, note: note.value.trim(), once: once.checked, created: Date.now() };
  save(l.concat(r));
  toast("Reminder added", { action: "Undo", onAction: () => save(list().filter((x) => x.id !== r.id)) });
  if (!Loc.watching) toast("Turn on your location to get this reminder", { action: "Turn on", onAction: () => app.locate().catch(() => {}) });
}

export function remindersDialog() {
  const body = h("div.stack.fm-reminders");
  const render = () => {
    const l = list();
    clear(body);
    if (!l.length) { body.append(h("div.empty", ico("bell"), h("h3", "No nearby reminders"), h("p", "Open a place and choose “Remind me nearby”, or add one at the map centre."))); }
    else body.append(h("div.list", l.map((r) => h("div.item",
      h("span.thumb", ico("bell")),
      h("span.meta", h("span.title", r.name), h("span.sub", [`within ${distText(r.radius)}`, r.note, r.once ? "once" : "repeats", r.off ? "paused" : null].filter(Boolean).join(" · "))),
      ibtn(r.off ? "play" : "pause", r.off ? "Resume reminder" : "Pause reminder", () => { save(list().map((x) => x.id === r.id ? { ...x, off: !x.off } : x)); render(); }, "sm"),
      ibtn("edit", "Edit note", async () => { const n = await promptDialog("Reminder note", { value: r.note || "" }); if (n != null) { save(list().map((x) => x.id === r.id ? { ...x, note: n.trim().slice(0, 140) } : x)); render(); } }, "sm"),
      ibtn("delete", "Delete reminder", async () => { if (await confirmDialog("Delete reminder?", r.name, "Delete", true)) { save(list().filter((x) => x.id !== r.id)); render(); } }, "sm")))));
    body.append(h("button.btn.ghost.sm", { type: "button", onclick: () => { const [lon, lat] = app.map.getCenter(); addReminder({ name: "Map centre " + formatLatLon(lat, lon, 4), lat, lon }).then(render); } }, ico("add"), "Add one at the map centre"));
  };
  render();
  dialog({ title: "Nearby reminders", body });
}
