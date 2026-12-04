// FreeMessenger cards from FreeNotes (msgcard.js): event invites and note
// cards pass core's validateCard; an invite's #/calendar?add= route reads back
// (readInvite) to the same event; hostile or broken invites can only ever
// describe a plain event, or nothing. The confirm screen and "hide while the
// app lock is on" are checked in the source (calendar.js / editor.js).
//   node --test tests/share-cards.test.mjs
process.env.TZ = "Europe/London";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { eventCard, noteCard, readInvite, inviteRoute, inviteToEvent, cleanInvite, splitWhen } from "../msgcard.js";
import { validateCard, cardShareUrl, decodeCardParam, CARD_LIMITS } from "../../core/messenger.js";

const C = (...cps) => String.fromCharCode(...cps);
const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
const addOf = (route) => new URLSearchParams(route.split("?")[1]).get("add");
const valid = (card) => {
  assert.ok(card, "a card was built");
  assert.deepEqual(validateCard(card), card, "the card is already clean");
  assert.equal(card.app, "notes");
  const q = new URLSearchParams(cardShareUrl(card).split("?")[1]);
  assert.deepEqual(decodeCardParam(q.get("card")), card);
  assert.ok(card.route.length <= CARD_LIMITS.route && JSON.stringify(card).length <= CARD_LIMITS.json);
  return card;
};
const lunch = { id: "e1", title: "Lunch with Sam", start: "2026-12-05", end: "2026-12-05", allDay: false, startTime: "13:00", endTime: "14:30", location: "Café Rouge, High St", notes: "secret notes" };

test("event invite: card fields, data, and a route that reads back to the same event", () => {
  const c = valid(eventCard(lunch, { tz: "Europe/London", locale: "en-GB" }));
  assert.equal(c.kind, "event");
  assert.equal(c.title, "Lunch with Sam");
  assert.match(c.subtitle, /^Sat,? 5 Dec · 13:00–14:30 · Café Rouge, High St$/);
  assert.deepEqual(c.data, { start: "2026-12-05T13:00", end: "2026-12-05T14:30", allDay: false, where: "Café Rouge, High St", tz: "Europe/London" });
  assert.ok(c.route.startsWith("#/calendar?add="));
  const inv = readInvite(addOf(c.route));
  assert.deepEqual(inv, { title: "Lunch with Sam", ...c.data });
  assert.ok(!JSON.stringify(c).includes("secret"), "the event's notes are never sent");
  // Same zone: saved exactly as sent.
  assert.deepEqual(inviteToEvent(inv, { tz: "Europe/London" }),
    { title: "Lunch with Sam", start: "2026-12-05", end: "2026-12-05", allDay: false, startTime: "13:00", endTime: "14:30", location: "Café Rouge, High St", notes: "" });
});

test("all-day, multi-day and repeating-occurrence invites", () => {
  const trip = valid(eventCard({ title: "Trip", start: "2026-12-24", end: "2026-12-27", allDay: true }, { tz: "UTC" }));
  assert.deepEqual(trip.data, { start: "2026-12-24", end: "2026-12-27", allDay: true, where: "", tz: "UTC" });
  assert.deepEqual(inviteToEvent(readInvite(addOf(trip.route))), { title: "Trip", start: "2026-12-24", end: "2026-12-27", allDay: true, startTime: null, endTime: null, location: "", notes: "" });
  const weekly = { title: "Yoga", start: "2026-01-05", end: "2026-01-05", startTime: "18:00", endTime: "19:00", recur: { freq: "weekly" } };
  const occ = valid(eventCard(weekly, { occurrence: "2026-12-07", tz: "UTC" }));
  assert.equal(occ.data.start, "2026-12-07T18:00");
  assert.equal(occ.data.end, "2026-12-07T19:00");
  const overnight = valid(eventCard({ title: "Night shift", start: "2026-12-05", end: "2026-12-06", startTime: "22:00", endTime: "06:00" }, { tz: "UTC" }));
  assert.equal(overnight.data.end, "2026-12-06T06:00");
});

test("times move into the receiver's zone (and say so)", () => {
  const inv = readInvite(addOf(eventCard(lunch, { tz: "America/New_York" }).route));
  const e = inviteToEvent(inv, { tz: "Europe/London" });
  assert.equal(e.startTime, "18:00");
  assert.equal(e.endTime, "19:30");
  assert.match(e.notes, /13:00–14:30 \(America\/New_York\)/);
  // A late event crosses midnight into the next day.
  const late = inviteToEvent(cleanInvite({ title: "x", start: "2026-12-05T22:30", end: "2026-12-05T23:30", tz: "America/Los_Angeles" }), { tz: "Europe/London" });
  assert.deepEqual([late.start, late.startTime, late.end, late.endTime], ["2026-12-06", "06:30", "2026-12-06", "07:30"]);
});

test("broken or hostile ?add= values: nothing, or a plain checked event", () => {
  const bad = ["", "!!!", "x".repeat(5000), b64("not json"), b64("[]"), b64("null"), b64({}), b64({ title: "x" }), b64({ start: "2026-02-30" }), b64({ start: "2026-12-05T25:00" }),
    b64({ start: "2026-12-05T13:00:00" }), b64({ start: "12/05/2026" }), b64({ start: 1733400000000 }), b64({ start: ["2026-12-05"] }), b64(C(0xff, 0xfe)), "%41", null, 5, {}];
  for (const v of bad) assert.equal(readInvite(v), null, String(v).slice(0, 40));
  const evil = readInvite(b64({ title: "<img src=x onerror=alert(1)>\n" + C(0x202e) + "x".repeat(300), start: "2026-12-05T13:00", end: "2025-01-01T00:00", where: { style: "url(x)" },
    tz: "../../etc", allDay: "yes", __proto__: { polluted: 1 }, constructor: { prototype: { p: 1 } }, extra: "<script>" }));
  assert.deepEqual(Object.keys(evil), ["title", "start", "end", "allDay", "where", "tz"]);
  assert.ok(evil.title.startsWith("<img src=x onerror=alert(1)> x") && Array.from(evil.title).length <= 120 && !/[\n\u202e]/.test(evil.title), "markup stays text, no controls, capped");
  assert.equal(evil.end, "2026-12-05T13:00", "an end before the start is ignored");
  assert.equal(evil.where, "");
  assert.equal(evil.tz, "UTC", "unknown zones become UTC");
  assert.equal(evil.allDay, false, "only true means all day");
  assert.equal(({}).polluted, undefined);
  assert.equal(readInvite(b64({ start: "2026-12-05", end: "2040-01-01" })).end, "2026-12-05", "spans over ten years are cut");
  assert.equal(readInvite(b64({ start: "2026-12-05T10:00", tz: "Not/AZone" })).tz, "UTC");
  assert.equal(splitWhen("2026-12-05T13:00T1"), null);
});

test("hostile event fields still make a valid, bounded card that reads back", () => {
  for (const s of ["<script>alert(1)</script>", "javascript:alert(1)", "data:text/html,x", "a".repeat(100000), "😀".repeat(3000), "Line\nbreak" + C(0, 0x202e, 0x200b), "", { toString: () => "x" }]) {
    const c = valid(eventCard({ ...lunch, title: s, location: s }, { tz: "Europe/London" }));
    const inv = readInvite(addOf(c.route));
    assert.ok(inv, "the route's invite reads back");
    assert.equal(inv.title, c.title);
    assert.equal(inv.where, c.data.where);
    assert.ok(!/[\x00-\x1f\u202e\u200b]/.test(c.title + c.subtitle + inv.where));
    assert.ok(!/[\uD800-\uDBFF]$/.test(inv.title) && !/[\uD800-\uDBFF]$/.test(inv.where), "no broken emoji");
  }
  for (const e of [null, {}, { start: "2026-13-01" }, { start: "x" }, { title: "x", start: NaN }]) assert.equal(eventCard(e), null);
  assert.equal(inviteRoute({ start: "nope" }), null);
});

test("fuzz: random events give valid cards whose invite reads back to their data", () => {
  let seed = 11;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const bits = ["a", " ", ":", "/", "%", "&", "=", "?", "#", "<", "data", "javascript", "://", C(0x202e), C(0), "\n", "é", "😀", "+", "\\"];
  const p2 = (n) => String(n).padStart(2, "0");
  for (let i = 0; i < 1500; i++) {
    const str = () => Array.from({ length: rnd(80) }, () => bits[rnd(bits.length)]).join("");
    const d = `20${p2(20 + rnd(20))}-${p2(1 + rnd(12))}-${p2(1 + rnd(28))}`;
    const e = { title: str(), location: str(), start: d, end: d, allDay: !rnd(4), startTime: `${p2(rnd(23))}:${p2(rnd(60))}`, endTime: "23:59" };
    const c = valid(eventCard(e, { tz: ["UTC", "Asia/Tokyo", "America/New_York"][rnd(3)] }));
    const inv = readInvite(addOf(c.route));
    assert.deepEqual({ start: inv.start, end: inv.end, allDay: inv.allDay, where: inv.where, tz: inv.tz }, c.data);
  }
});

test("note card: title and first line only, opens the notes list; locked notes never", () => {
  const c = valid(noteCard({ title: "Shopping", body: "# Shopping\n\n- [ ] **Milk** and eggs\n- bread\nsecret second line" }));
  assert.deepEqual([c.kind, c.title, c.subtitle, c.route], ["note", "Shopping", "Milk and eggs", "#/notes"]);
  assert.ok(!JSON.stringify(c).includes("secret"));
  assert.equal(valid(noteCard({ title: "", body: "First line is the title\nSecond" })).title, "First line is the title");
  assert.equal(valid(noteCard({ title: "", body: "" })).title, "Note");
  assert.equal(noteCard({ title: "x", body: "y", locked: true }), null);
  const h = valid(noteCard({ title: "<img src=x onerror=alert(1)>" + "x".repeat(9999), body: C(0x202e) + "<script>alert(1)</script>\n" + "😀".repeat(999) }));
  assert.ok(Array.from(h.title).length <= CARD_LIMITS.title && !/\u202e/.test(h.subtitle));
  assert.equal(valid(noteCard({ title: { style: "x" }, body: 42 })).title, "42");
  assert.equal(valid(noteCard({ title: { style: "x" }, body: { x: 1 } })).title, "Note");
});

test("the app asks before saving an invite, and hides sending while the app lock is on", () => {
  const cal = readFileSync(new URL("../calendar.js", import.meta.url), "utf8");
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const ed = readFileSync(new URL("../editor.js", import.meta.url), "utf8");
  assert.match(app, /\.add\("\/calendar", \(p, q\) => \{ if \(q\.add\) openInvite\(q\.add\)/);
  const open = cal.slice(cal.indexOf("export async function openInvite"), cal.indexOf("export async function openInvite") + 2500);
  assert.ok(open.indexOf('confirmDialog("Add to my calendar?"') > 0 && open.indexOf("saveEvent(") > open.indexOf('confirmDialog("Add to my calendar?"'), "saved only after the question");
  assert.match(open, /if \(!ok\) \{ leave\(\); return; \}/);
  assert.match(open, /await whenUnlocked\(\)/);
  assert.match(cal, /export const canSend = \(\) => !appLockOn\(\) && !isAppLocked\(\);/);
  assert.match(cal, /return canSend\(\) \? h\("div\.ag-row"/);
  assert.match(cal, /const inviteRow = canSend\(\) \?/);
  assert.match(ed, /canSend\(\) \? \{ label: sendLabel\(\) \+ "…"/);
  assert.ok(!/innerHTML|html:\s*(inv|ev|e)\./.test(open), "the invite is shown as text");
});
