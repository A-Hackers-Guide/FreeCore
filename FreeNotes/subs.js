// Calendar subscriptions: show a public .ics calendar (holidays, sports, a
// school calendar…) read-only on top of your own. Only a download: FreeNotes
// fetches the URL you typed, keeps a cached copy on this device (in the
// "freenotes-files" database, so it isn't part of backups) and never sends
// anything back. Many calendar sites block other web pages from downloading
// their files (CORS); then you can download the .ics yourself and import it.
import { h, toast, dialog, confirmDialog, uid } from "../core/core.js";
import { state, saveMeta, filesDB, emit } from "./store.js";
import { parseICS } from "./ics.js";
import { btn, ibtn, plural } from "./ui.js";
import { EVENT_COLORS } from "./ui.js";
import { isMine, markFor } from "./trust.js";
import { cleanIf } from "../core/clean.js";
import { calendarLink } from "./notesafe.js";

const cache = new Map(); // subId → [event]
let loaded = false;
const REFRESH_MS = 12 * 3600e3;

export const normalizeUrl = (u) => String(u || "").trim().replace(/^webcals?:\/\//i, "https://");

// Events from every enabled subscription (synchronous, from memory).
export function subEvents() {
  const out = [];
  for (const s of state.calsubs || []) {
    if (s.off) continue;
    for (const e of cache.get(s.id) || []) out.push(e);
  }
  return out;
}

export async function loadSubs() {
  if (loaded) return;
  loaded = true;
  for (const s of state.calsubs || []) {
    try {
      const rec = await filesDB.get("files", "calsub:" + s.id);
      if (rec && rec.text) cache.set(s.id, toEvents(s, rec.text));
    } catch {}
  }
  if ((state.calsubs || []).length) emit("events");
  // refresh stale ones quietly — round 2: only subscriptions added on this device.
  // One that arrived in a restored backup or an import isn't contacted until you
  // press "Refresh now" (that confirms it), so a backup can't make FreeNotes call
  // a server of the file author's choosing on launch.
  for (const s of state.calsubs || []) if (!s.off && isMine(s) && Date.now() - (s.fetched || 0) > REFRESH_MS) refresh(s, { quiet: true });
}

function toEvents(s, text) {
  const { events } = parseICS(text);
  return events.map((e, i) => ({ ...e, id: "sub:" + s.id + ":" + i, sub: s.id, subName: s.name, color: s.color, readOnly: true }));
}

export async function refresh(s, { quiet = false } = {}) {
  try {
    const url = calendarLink(s.url);
    if (!url) throw new Error("That isn't a web address.");
    const res = await fetch(url, { credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const text = await res.text();
    if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error("That address didn't return a calendar (.ics) file.");
    if (text.length > 8e6) throw new Error("That calendar is too big (over 8 MB).");
    await filesDB.put("files", "calsub:" + s.id, { text, at: Date.now() });
    cache.set(s.id, toEvents(s, text));
    s.fetched = Date.now(); s.error = "";
    await saveMeta("calsubs");
    emit("events");
    if (!quiet) toast(`Updated “${s.name}”: ${plural(cache.get(s.id).length, "event")}.`);
    return true;
  } catch (e) {
    s.error = /Failed to fetch|NetworkError|Load failed/i.test(e.message) ? "Couldn't download it — you may be offline, or that site doesn't allow other apps to read its calendar. Download the .ics file and use Import instead." : e.message;
    await saveMeta("calsubs");
    if (!quiet) toast(s.error, { ms: 7000 });
    return false;
  }
}

export async function addSubscription() {
  const url = h("input.input", { type: "url", placeholder: "https://… or webcal://…  (.ics)", "aria-label": "Calendar address" });
  const name = h("input.input", { placeholder: "Name, e.g. Holidays", "aria-label": "Name" });
  const v = await dialog({ title: "Subscribe to a calendar", body: h("div.stack", url, name,
    h("p.small.muted", "Read-only. FreeNotes downloads this address now and about twice a day while open, and keeps a copy on this device. Nothing about you or your notes is sent — but the calendar's website will see your IP address, like visiting any page.")),
    actions: [{ label: "Cancel", value: null }, { label: "Subscribe", primary: true, value: () => url.value.trim() }] });
  if (!v) return;
  if (!/^(https?|webcals?):\/\//i.test(v)) { toast("Enter a web address starting with https:// or webcal://"); return; }
  const id = uid();
  const s = { id, mark: markFor(id), url: v, name: name.value.trim() || new URL(normalizeUrl(v)).hostname, color: EVENT_COLORS[(state.calsubs.length + 3) % EVENT_COLORS.length], off: false, fetched: 0, created: Date.now(), updated: Date.now() };
  state.calsubs = [...state.calsubs, s];
  await saveMeta("calsubs");
  if (!(await refresh(s))) toast("Saved — it will retry later. You can remove it under Calendar → Subscriptions.", { ms: 6000 });
}

export async function manageSubscriptions() {
  const box = h("div.stack");
  const draw = () => box.replaceChildren(
    ...(state.calsubs.length ? state.calsubs.map((s) => h("div.sub-row.row", { style: { "--ec": s.color } },
      h("label.row.grow", h("input", { type: "checkbox", checked: !s.off, "aria-label": "Show " + s.name, onchange: async (e) => { s.off = !e.target.checked; s.updated = Date.now(); await saveMeta("calsubs"); emit("events"); } }),
        h("span.sub-dot"), h("div", h("b", s.name), h("div.small.muted.ellipsis", normalizeUrl(s.url)),
          h("div.small" + (s.error ? ".danger-text" : ".muted"), s.error || (s.fetched ? `${plural((cache.get(s.id) || []).length, "event")} · updated ${new Date(s.fetched).toLocaleString()}` : "Not downloaded yet")),
          isMine(s) ? null : h("div.small.muted", "Added on another device or from a backup: it updates only when you press Refresh (that also turns on automatic updates)."))),
      ibtn("sync", "Refresh now", async () => { if (!isMine(s)) { s.mark = markFor(s.id); await saveMeta("calsubs"); } await refresh(s); draw(); }),
      ibtn("delete", "Unsubscribe", async () => {
        if (!(await confirmDialog("Unsubscribe?", `“${s.name}” disappears from your calendar. Your own events aren't touched.`, "Unsubscribe", true))) return;
        state.calsubs = state.calsubs.filter((x) => x.id !== s.id); cache.delete(s.id);
        try { await filesDB.del("files", "calsub:" + s.id); } catch {}
        await saveMeta("calsubs"); emit("events"); draw();
      }))) : [h("p.muted", "No subscriptions yet.")]),
    btn("add", "Subscribe to a calendar…", async () => { await addSubscription(); draw(); }, "ghost sm"));
  draw();
  await dialog({ title: "Calendar subscriptions", body: box, wide: true });
}

// Read-only details for a subscribed event.
export function showSubEvent(e) {
  const when = e.allDay || !e.startTime ? (e.start === (e.end || e.start) ? e.start : `${e.start} – ${e.end}`) : `${e.start} ${e.startTime}–${e.endTime || ""}`;
  return dialog({ title: cleanIf(e.title) || "(No title)", body: h("div.stack",
    h("p", when), e.location ? h("p", cleanIf(e.location)) : null, e.notes ? h("p.pre-wrap", cleanIf(e.notes)) : null,
    h("p.small.muted", `From the subscribed calendar “${cleanIf(e.subName)}”. Read-only — it changes when that calendar does.`)) });
}
