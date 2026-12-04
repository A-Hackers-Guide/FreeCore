// Cross-app actions in FreeNotes (core/intents.js): the event card other apps
// act on, the hub summary of the next event, and the routes other apps open
// here (#/calendar?new=, #/import?d=) which save nothing until confirmed.
//   node --test FreeNotes/tests/intents.test.mjs
process.env.TZ = "Europe/London";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { eventActionCard, nextEventSummary, readInvite } from "../msgcard.js";
import { actionsFor, routes, readNoteImport, noteImportBody } from "../../core/intents.js";
import { validateCard } from "../../core/messenger.js";

const src = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8").split(String.fromCharCode(13)).join("");
const NOW = new Date(2026, 11, 4, 10, 0);

test("eventActionCard: title, day, time and place only (never the notes)", () => {
  const c = eventActionCard({ title: "Picnic", start: "2026-12-06", startTime: "12:30", allDay: false, location: "Hyde Park", notes: "secret", attendees: ["a@b.c"] });
  assert.ok(validateCard(c));
  assert.deepEqual(c.data, { start: "2026-12-06T12:30", allDay: false, where: "Hyde Park" });
  assert.equal(c.route, "#/calendar/agenda?d=2026-12-06");
  assert.ok(!JSON.stringify(c).includes("secret") && !JSON.stringify(c).includes("a@b.c"));
  const ids = actionsFor(c, { now: NOW.getTime() }).map((a) => a.id);
  assert.deepEqual(ids, ["weather:day", "maps:directions"]);
  assert.deepEqual(eventActionCard({ title: "Day", start: "2026-12-06", allDay: true }).data, { start: "2026-12-06", allDay: true });
  for (const bad of [null, 1, {}, { start: "x" }, { start: "2026-13-01" }]) assert.equal(eventActionCard(bad), null);
  assert.equal(eventActionCard({ title: "<b>" + "x".repeat(500), start: "2026-12-06", location: "javascript:alert(1)" }).route, "#/calendar/agenda?d=2026-12-06");
});

test("nextEventSummary: the next event that hasn't ended, text only", () => {
  const ev = (title, startTime, endTime, extra = {}) => ({ title, startTime, endTime, allDay: !startTime, notes: "private notes", ...extra });
  const list = [
    { ev: ev("Done", "08:00", "09:00"), date: "2026-12-04" },
    { ev: ev("Binned", "11:00", "12:00", { trashed: true }), date: "2026-12-04" },
    { ev: ev("Dentist", "15:00", "15:30"), date: "2026-12-04" },
    { ev: ev("Party", "19:00", ""), date: "2026-12-05" },
  ];
  const s = nextEventSummary(list, { now: NOW, locale: "en-GB" });
  assert.deepEqual(s, [{ title: "Dentist", sub: "Today · 15:00", route: "#/calendar/agenda?d=2026-12-04", until: new Date(2026, 11, 4, 15, 30).getTime() }]);
  assert.ok(!JSON.stringify(s).includes("private"));
  assert.deepEqual(nextEventSummary(list.slice(3), { now: NOW }).map((x) => x.sub), ["Tomorrow · 19:00"]);
  assert.deepEqual(nextEventSummary([{ ev: ev("Holiday"), date: "2026-12-03", end: "2026-12-06" }], { now: NOW })[0].sub, "Today · All day");
  for (const bad of [null, "x", [null, 1, { ev: null }, { ev: {}, date: "bad" }]]) assert.deepEqual(nextEventSummary(bad, { now: NOW }), []);
});

test("routes other apps send here read back", () => {
  const draft = routes.notesEventDraft({ title: "Outdoor plan", start: "2026-12-05T14:00", end: "2026-12-05T15:00", where: "London" });
  assert.equal(readInvite(draft.split("?new=")[1]).where, "London");
  const imp = routes.notesImport({ kind: "lyrics", title: "Song · Artist", text: "line 1\nline 2", from: "music" });
  const r = readNoteImport(imp.split("?d=")[1]);
  assert.equal(r.title, "Song · Artist");
  assert.match(noteImportBody(r), /line 1\nline 2/);
});

test("confirm-only flows: the import and draft routes save only after the user agrees", () => {
  const app = src("app.js"), cal = src("calendar.js");
  assert.match(app, /\/import/);
  const imp = app.slice(app.indexOf("async function openImport"), app.indexOf("\n}\n", app.indexOf("async function openImport")));
  assert.ok(imp.indexOf("await whenUnlocked()") >= 0 && imp.indexOf("await whenUnlocked()") < imp.indexOf("readNoteImport"), "never over the lock screen");
  const ok = imp.indexOf("if (!ok) return;"), save = imp.indexOf("saveNote(");
  assert.ok(imp.indexOf("confirmDialog(") >= 0 && ok > imp.indexOf("confirmDialog(") && save > ok, "saveNote only after the confirm");
  assert.equal(imp.split("saveNote(").length, 2, "one save, after confirm");
  const dr = cal.slice(cal.indexOf("export async function openDraft"), cal.indexOf("\n}\n", cal.indexOf("export async function openDraft")));
  assert.match(dr, /await whenUnlocked\(\)/);
  assert.match(dr, /editEvent\(newEvent\(/, "the draft opens the editor");
  assert.ok(!/saveEvent|putEvent|\.put\(/.test(dr), "the draft itself stores nothing");
});
