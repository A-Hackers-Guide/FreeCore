import { test } from "node:test";
import assert from "node:assert/strict";
import { parseICS, generateICS, foldLine, unfold, parseRRule, formatRRule, parseDuration, escapeText, unescapeText, parseLine } from "../ics.js";
import { lineDiff, compact, diffStats } from "../diff.js";
import { encrypt, decrypt } from "../crypto.js";

const SAMPLE = [
  "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Test//EN",
  "BEGIN:VEVENT", "UID:abc@test", "DTSTART;VALUE=DATE:20261224", "DTEND;VALUE=DATE:20261226",
  "SUMMARY:Holiday\\, family", "DESCRIPTION:Line one\\nLine two", "CATEGORIES:Family,Fun", "END:VEVENT",
  "BEGIN:VEVENT", "UID:m1", "DTSTART;TZID=\"America/New_York\":20261207T093000", "DURATION:PT45M",
  "SUMMARY:Standup with a very long title that needs folding because it goes past seventy-five octets",
  "RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;UNTIL=20270131T000000Z", "EXDATE;TZID=America/New_York:20261209T093000",
  "BEGIN:VALARM", "TRIGGER:-PT10M", "DESCRIPTION:ignore me", "ACTION:DISPLAY", "END:VALARM", "END:VEVENT",
  "BEGIN:VEVENT", "DTSTART:20261210T230000Z", "SUMMARY:UTC event", "END:VEVENT",
  "BEGIN:VTODO", "UID:t1", "SUMMARY:Buy gifts", "DUE;VALUE=DATE:20261220", "PRIORITY:1", "STATUS:NEEDS-ACTION", "CATEGORIES:shopping", "END:VTODO",
  "END:VCALENDAR", ""].join("\r\n");

test("unfold, escape, params", () => {
  assert.equal(unfold("SUMMARY:a\r\n b\r\n\tc"), "SUMMARY:abc");
  assert.equal(unescapeText("a\\, b\\; c\\n d\\\\"), "a, b; c\n d\\");
  assert.equal(escapeText("a, b; c\nd\\"), "a\\, b\\; c\\nd\\\\");
  assert.deepEqual(parseLine('DTSTART;TZID="A:B";VALUE=DATE-TIME:20261225T150000'), { name: "DTSTART", params: { TZID: "A:B", VALUE: "DATE-TIME" }, value: "20261225T150000" });
});

test("parse events, todos, all-day end, durations, rules, exdates", () => {
  const { events, todos } = parseICS(SAMPLE);
  assert.equal(events.length, 3);
  const [hol, stand, utc] = events;
  assert.equal(hol.title, "Holiday, family");
  assert.equal(hol.allDay, true);
  assert.equal(hol.start, "2026-12-24");
  assert.equal(hol.end, "2026-12-25"); // DTEND exclusive
  assert.equal(hol.notes, "Line one\nLine two");
  assert.equal(hol.category, "Family");
  // Round 5: TZID times are converted to this device's zone (09:30 New York = 14:30 UTC in December).
  const hm = (d) => String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  assert.equal(stand.startTime, hm(new Date(Date.UTC(2026, 11, 7, 14, 30))));
  assert.equal(stand.endTime, hm(new Date(Date.UTC(2026, 11, 7, 15, 15))));
  // UNTIL is a UTC instant: midnight UTC on Jan 31 is Jan 30 or 31 locally depending on the zone.
  const until = new Date(Date.UTC(2027, 0, 31));
  const localUntil = `${until.getFullYear()}-${String(until.getMonth() + 1).padStart(2, "0")}-${String(until.getDate()).padStart(2, "0")}`;
  assert.deepEqual(stand.recur, { freq: "weekly", interval: 1, byday: [1, 3, 5], until: localUntil });
  assert.deepEqual(stand.exdates, ["2026-12-09"]);
  const d = new Date(Date.UTC(2026, 11, 10, 23, 0));
  assert.equal(utc.startTime, String(d.getHours()).padStart(2, "0") + ":00");
  assert.equal(utc.endTime != null, true);
  assert.equal(todos.length, 1);
  assert.deepEqual({ ...todos[0] }, { uid: "t1", title: "Buy gifts", due: "2026-12-20", time: null, priority: 3, done: false, notes: "", tags: ["shopping"], recur: null });
});

test("rrule round trip and durations", () => {
  assert.deepEqual(parseRRule("FREQ=MONTHLY;BYDAY=-1FR;COUNT=4"), { freq: "monthly", interval: 1, byday: [5], nth: -1, count: 4 });
  assert.equal(formatRRule({ freq: "monthly", interval: 1, byday: [5], nth: -1, count: 4 }), "FREQ=MONTHLY;BYDAY=-1FR;COUNT=4");
  assert.equal(formatRRule({ freq: "weekly", interval: 2, byday: [1, 3], until: "2027-01-31" }), "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;UNTIL=20270131");
  assert.equal(parseRRule("FREQ=HOURLY"), null);
  assert.equal(parseDuration("P1DT2H3M"), 1563);
  assert.equal(parseDuration("-PT15M"), -15);
  assert.equal(parseDuration("P2W"), 20160);
});

test("folding respects 75 octets and multibyte characters", () => {
  const long = "SUMMARY:" + "é".repeat(60);
  const folded = foldLine(long);
  for (const part of folded.split("\r\n")) assert.ok(Buffer.byteLength(part) <= 75, part);
  assert.equal(unfold(folded), long);
});

test("generate → parse round trip", () => {
  const events = [
    { id: "e1", title: "Dinner; with, friends", start: "2026-12-12", end: "2026-12-12", allDay: false, startTime: "19:00", endTime: "21:30", location: "Home", notes: "Bring\nwine", category: "Personal", recur: { freq: "weekly", interval: 1, byday: [6] }, exdates: ["2026-12-19"], remind: 30 },
    { id: "e2", title: "Trip", start: "2027-01-03", end: "2027-01-05", allDay: true },
  ];
  const todos = [{ id: "t1", title: "Pack", due: "2027-01-02", time: "18:00", priority: 2, tags: ["travel"], done: true, completedAt: Date.UTC(2027, 0, 2) }];
  const text = generateICS({ events, todos }, { now: Date.UTC(2026, 11, 3) });
  assert.match(text, /^BEGIN:VCALENDAR\r\n/);
  assert.match(text, /DTEND;VALUE=DATE:20270106/);
  assert.match(text, /TRIGGER:-PT30M/);
  for (const line of text.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75);
  const back = parseICS(text);
  assert.equal(back.events[0].title, "Dinner; with, friends");
  assert.equal(back.events[0].notes, "Bring\nwine");
  assert.equal(back.events[0].startTime, "19:00");
  assert.equal(back.events[0].endTime, "21:30");
  assert.deepEqual(back.events[0].recur, { freq: "weekly", interval: 1, byday: [6] });
  assert.deepEqual(back.events[0].exdates, ["2026-12-19"]);
  assert.equal(back.events[0].uid, "e1@freenotes");
  assert.equal(back.events[1].end, "2027-01-05");
  assert.equal(back.todos[0].priority, 2);
  assert.equal(back.todos[0].time, "18:00");
  assert.equal(back.todos[0].done, true);
});

test("line diff", () => {
  const d = lineDiff("a\nb\nc\nd", "a\nB\nc\nd\ne");
  assert.deepEqual(d.map((x) => x.type + ":" + x.text), ["same:a", "del:b", "add:B", "same:c", "same:d", "add:e"]);
  assert.deepEqual(diffStats(d), { added: 2, removed: 1 });
  const c = compact(lineDiff("1\n2\n3\n4\n5\n6\n7\n8", "1\n2\n3\n4\n5\n6\n7\nX"), 1);
  assert.deepEqual(c[0], { type: "gap", count: 6 });
});

test("passcode lock: AES-GCM round trip, wrong passcode fails", async () => {
  const box = await encrypt("correct horse", "secret note ✓");
  assert.equal(box.alg, "AES-GCM-256");
  assert.ok(!JSON.stringify(box).includes("secret"));
  assert.equal(await decrypt("correct horse", box), "secret note ✓");
  await assert.rejects(decrypt("wrong", box));
});
