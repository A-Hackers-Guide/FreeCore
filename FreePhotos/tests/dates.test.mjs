// Date parsing, timeline grouping and memories. Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { exifDateToMs, dateFromFilename, dayKey, monthKey, groupItems, groupLabel, onThisDay, parseDateQuery, matchesDateQuery, isScreenshotName } from "../dates.js";

const at = (y, m, d, hh = 12, mi = 0, ss = 0) => new Date(y, m - 1, d, hh, mi, ss).getTime();

test("EXIF dates", () => {
  assert.equal(exifDateToMs("2023:05:01 12:34:56"), at(2023, 5, 1, 12, 34, 56));
  assert.equal(exifDateToMs("2023-05-01T08:00"), at(2023, 5, 1, 8, 0));
  assert.equal(exifDateToMs("0000:00:00 00:00:00"), 0);
  assert.equal(exifDateToMs("2023:02:30 10:00:00"), 0);
  assert.equal(exifDateToMs(""), 0);
  assert.equal(exifDateToMs(undefined), 0);
});

test("dates in filenames", () => {
  assert.equal(dateFromFilename("IMG_20230501_123456.jpg"), at(2023, 5, 1, 12, 34, 56));
  assert.equal(dateFromFilename("PXL_20221224_181500123.jpg"), at(2022, 12, 24, 18, 15, 0));
  assert.equal(dateFromFilename("Screenshot_20210102-030405.png"), at(2021, 1, 2, 3, 4, 5));
  assert.equal(dateFromFilename("Screenshot 2024-03-09 at 14.22.10.png"), at(2024, 3, 9, 14, 22, 10));
  assert.equal(dateFromFilename("IMG-20200715-WA0003.jpg"), at(2020, 7, 15, 12, 0, 0));
  assert.equal(dateFromFilename("signal-2023-11-30-195501.jpg"), at(2023, 11, 30, 19, 55, 1));
  assert.equal(dateFromFilename("1683000000000.jpg"), 1683000000000);
  assert.equal(dateFromFilename("holiday.jpg"), 0);
  assert.equal(dateFromFilename("DSC_1234.JPG"), 0);
  assert.equal(dateFromFilename("IMG_20231399_000000.jpg"), 0);
});

test("screenshot names", () => {
  assert.ok(isScreenshotName("Screenshot_20210102-030405.png"));
  assert.ok(isScreenshotName("Screen Shot 2019-01-01 at 10.00.00.png"));
  assert.ok(isScreenshotName("Bildschirmfoto 2023-01-01.png"));
  assert.ok(!isScreenshotName("IMG_1234.jpg"));
});

test("keys", () => {
  assert.equal(dayKey(at(2023, 5, 1)), "2023-05-01");
  assert.equal(monthKey(at(2023, 12, 31, 23, 59)), "2023-12");
});

test("groups by day / month / year, newest first", () => {
  const now = at(2024, 6, 15, 10);
  const items = [
    { id: "a", taken: at(2024, 6, 15, 9) },
    { id: "b", taken: at(2024, 6, 15, 8) },
    { id: "c", taken: at(2024, 6, 14, 20) },
    { id: "d", taken: at(2024, 6, 11, 7) },
    { id: "e", taken: at(2023, 1, 2) },
    { id: "f", taken: at(2024, 5, 1) },
  ];
  const days = groupItems(items, "day", { now, locale: "en-US" });
  assert.deepEqual(days.map((g) => g.key), ["2024-06-15", "2024-06-14", "2024-06-11", "2024-05-01", "2023-01-02"]);
  assert.deepEqual(days[0].items.map((i) => i.id), ["a", "b"]);
  assert.equal(days[0].label, "Today");
  assert.equal(days[1].label, "Yesterday");
  assert.equal(days[2].label, "Tuesday");
  assert.match(days[4].label, /2023/);
  const months = groupItems(items, "month", { now, locale: "en-US" });
  assert.deepEqual(months.map((g) => [g.key, g.items.length]), [["2024-06", 4], ["2024-05", 1], ["2023-01", 1]]);
  assert.equal(months[0].label, "June");
  assert.equal(months[2].label, "January 2023");
  const years = groupItems(items, "year", { now });
  assert.deepEqual(years.map((g) => [g.label, g.items.length]), [["2024", 5], ["2023", 1]]);
  const all = groupItems(items, "all", { now });
  assert.equal(all.length, 1);
  assert.equal(all[0].items.length, 6);
  assert.deepEqual(groupItems([], "day"), []);
  assert.equal(groupLabel("2024-06-15", "day", now), "Today");
});

test("on this day in past years", () => {
  const now = at(2024, 3, 1, 9);
  const items = [
    { id: "a", taken: at(2023, 3, 1, 8) },
    { id: "b", taken: at(2023, 3, 1, 18) },
    { id: "c", taken: at(2020, 3, 1, 12) },
    { id: "d", taken: at(2020, 3, 2, 12) },
    { id: "e", taken: at(2024, 3, 1, 7) },  // this year: not a memory
    { id: "f", taken: at(2019, 8, 1) },
    { id: "g", taken: 0 },
  ];
  const mem = onThisDay(items, { now });
  assert.deepEqual(mem.map((m) => [m.yearsAgo, m.items.map((i) => i.id)]), [[1, ["a", "b"]], [4, ["c"]]]);
  assert.equal(mem[0].label, "1 year ago");
  assert.equal(mem[1].label, "4 years ago");
  const wide = onThisDay(items, { now, spread: 1 });
  assert.deepEqual(wide.find((m) => m.year === 2020).items.map((i) => i.id), ["c", "d"]);
});

test("date search queries", () => {
  const now = at(2024, 6, 15);
  const y = parseDateQuery("2023", now);
  assert.ok(matchesDateQuery(at(2023, 7, 1), y));
  assert.ok(!matchesDateQuery(at(2024, 1, 1), y));
  const my = parseDateQuery("May 2022", now);
  assert.ok(matchesDateQuery(at(2022, 5, 31, 23), my));
  assert.ok(!matchesDateQuery(at(2022, 6, 1, 0), my));
  const m = parseDateQuery("december", now);
  assert.ok(matchesDateQuery(at(2015, 12, 25), m));
  assert.ok(!matchesDateQuery(at(2015, 11, 25), m));
  assert.ok(matchesDateQuery(at(2023, 1, 9), parseDateQuery("last year", now)));
  assert.ok(matchesDateQuery(at(2021, 2, 3), parseDateQuery("2021-02-03", now)));
  assert.ok(matchesDateQuery(at(2021, 2, 28), parseDateQuery("2021-02", now)));
  assert.equal(parseDateQuery("beach", now), null);
  assert.equal(parseDateQuery("may beach", now), null);
});
