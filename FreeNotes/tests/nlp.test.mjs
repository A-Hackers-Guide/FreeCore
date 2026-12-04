import { test } from "node:test";
import assert from "node:assert/strict";
import { parseQuickAdd as p } from "../nlp.js";

const NOW = new Date(2026, 11, 3, 10, 0); // Thursday 3 Dec 2026, 10:00

test("the headline example", () => {
  assert.deepEqual(p("call mom tomorrow 5pm !high #family", NOW),
    { title: "call mom", due: "2026-12-04", time: "17:00", priority: 3, tags: ["family"], list: null, recur: null, remind: null });
});

test("relative days and weekdays", () => {
  assert.equal(p("x today", NOW).due, "2026-12-03");
  assert.equal(p("x tmrw", NOW).due, "2026-12-04");
  assert.equal(p("x friday", NOW).due, "2026-12-04");
  assert.equal(p("x thursday", NOW).due, "2026-12-03");
  assert.equal(p("x mon", NOW).due, "2026-12-07");
  assert.equal(p("x next friday", NOW).due, "2026-12-11");
  assert.equal(p("x next week", NOW).due, "2026-12-07");
  assert.equal(p("x next month", NOW).due, "2027-01-01");
  assert.equal(p("x this weekend", NOW).due, "2026-12-05");
  assert.equal(p("x in 3 days", NOW).due, "2026-12-06");
  assert.equal(p("x in 2 weeks", NOW).due, "2026-12-17");
  assert.equal(p("x day after tomorrow", NOW).due, "2026-12-05");
  const t = p("x tonight", NOW);
  assert.equal(t.due, "2026-12-03"); assert.equal(t.time, "20:00");
});

test("calendar dates", () => {
  assert.equal(p("x dec 25", NOW).due, "2026-12-25");
  assert.equal(p("x december 25th 2027", NOW).due, "2027-12-25");
  assert.equal(p("x 25 dec", NOW).due, "2026-12-25");
  assert.equal(p("x 25th of january", NOW).due, "2027-01-25"); // past this year → next year
  assert.equal(p("x nov 1", NOW).due, "2027-11-01");
  assert.equal(p("x 2027-03-04", NOW).due, "2027-03-04");
  assert.equal(p("x 12/25", NOW).due, "2026-12-25");
  assert.equal(p("x 25/12", NOW, { dmy: true }).due, "2026-12-25");
  assert.equal(p("x 1/2/2027", NOW).due, "2027-01-02");
  assert.equal(p("x the 15th", NOW).due, "2026-12-15");
  assert.equal(p("x the 1st", NOW).due, "2027-01-01");
  assert.equal(p("x feb 30", NOW).due, null);
});

test("times", () => {
  assert.equal(p("x at 5", NOW).time, "17:00");
  assert.equal(p("x at 9", NOW).time, "09:00");
  assert.equal(p("x 5:30pm", NOW).time, "17:30");
  assert.equal(p("x 5 pm", NOW).time, "17:00");
  assert.equal(p("x 12am", NOW).time, "00:00");
  assert.equal(p("x 12pm", NOW).time, "12:00");
  assert.equal(p("x 17:45", NOW).time, "17:45");
  assert.equal(p("x noon", NOW).time, "12:00");
  assert.equal(p("x tomorrow morning", NOW).time, "09:00");
  assert.equal(p("x in the evening", NOW).time, "18:00");
  // time already passed today → tomorrow
  assert.equal(p("x at 9am", NOW).due, "2026-12-04");
  assert.equal(p("x at 11am", NOW).due, "2026-12-03");
  const inH = p("x in 2 hours", NOW);
  assert.equal(inH.time, "12:00"); assert.equal(inH.due, "2026-12-03");
});

test("words that look like dates stay in the title when they aren't", () => {
  assert.equal(p("morning pages", NOW).title, "morning pages");
  assert.equal(p("morning pages", NOW).time, null);
  assert.equal(p("plan on top of things", NOW).title, "plan on top of things");
  assert.equal(p("ship on friday", NOW).title, "ship");
  assert.equal(p("read chapter 5", NOW).title, "read chapter 5");
  assert.equal(p("read chapter 5", NOW).due, null);
});

test("priority, tags, list, reminder", () => {
  assert.equal(p("x !!!", NOW).priority, 3);
  assert.equal(p("x !med", NOW).priority, 2);
  assert.equal(p("x !low", NOW).priority, 1);
  assert.equal(p("x p1", NOW).priority, 3);
  assert.equal(p("x p3", NOW).priority, 1);
  assert.deepEqual(p("x #A #b #a", NOW).tags, ["a", "b"]);
  assert.equal(p("x @Work", NOW).list, "Work");
  assert.equal(p("x tomorrow 5pm remind 15m", NOW).remind, 15);
  assert.equal(p("x remind me 1h before", NOW).remind, 60);
});

test("repeats", () => {
  assert.deepEqual(p("x daily", NOW).recur, { freq: "daily", interval: 1 });
  assert.deepEqual(p("x every weekday", NOW).recur, { freq: "weekly", interval: 1, byday: [1, 2, 3, 4, 5] });
  const g = p("gym every mon and thu at 7pm", NOW);
  assert.deepEqual(g.recur, { freq: "weekly", interval: 1, byday: [1, 4] });
  assert.equal(g.title, "gym"); assert.equal(g.due, "2026-12-03"); assert.equal(g.time, "19:00");
  assert.equal(p("gym every mon and thu at 7am", NOW).due, "2026-12-07");
  assert.deepEqual(p("x every 2 weeks", NOW).recur, { freq: "weekly", interval: 2, byday: [4] });
  assert.deepEqual(p("x every other month", NOW).recur, { freq: "monthly", interval: 2 });
  assert.deepEqual(p("pay rent every 1st", NOW).recur, { freq: "monthly", interval: 1, bymonthday: 1 });
  assert.equal(p("pay rent every 1st", NOW).due, "2027-01-01");
  assert.deepEqual(p("birthday every dec 25", NOW).recur, { freq: "yearly", interval: 1 });
  assert.equal(p("birthday every dec 25", NOW).due, "2026-12-25");
  assert.equal(p("x yearly", NOW).recur.freq, "yearly");
});
