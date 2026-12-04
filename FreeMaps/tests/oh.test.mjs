// Tests for oh.js (opening_hours). Run from the app folder:  node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { parseOH, ohState, ohIsOpen, ohStatusText, ohWeek, ohIntervals } from "../oh.js";
import { isOpenNow, openStatusText, nextChange } from "../geo.js";

// 2026-12-03 is a Thursday. Local time.
const at = (d, h, m = 0, mo = 11, y = 2026) => new Date(y, mo, d, h, m);
const THU = 3, FRI = 4, SAT = 5, SUN = 6, MON = 7;

test("24/7 is always open", () => {
  assert.equal(ohIsOpen("24/7", at(THU, 3)), true);
  const s = ohStatusText("24/7", at(THU, 3));
  assert.equal(s.text, "Open 24 hours");
});

test("simple weekday ranges", () => {
  const oh = "Mo-Fr 09:00-17:30; Sa 10:00-14:00; Su off";
  assert.equal(ohIsOpen(oh, at(THU, 9)), true);
  assert.equal(ohIsOpen(oh, at(THU, 8, 59)), false);
  assert.equal(ohIsOpen(oh, at(THU, 17, 30)), false);
  assert.equal(ohIsOpen(oh, at(SAT, 13)), true);
  assert.equal(ohIsOpen(oh, at(SUN, 12)), false);
});

test("split shifts and lists of days", () => {
  const oh = "Mo,We,Fr 08:00-12:00,13:00-17:00";
  assert.equal(ohIsOpen(oh, at(FRI, 12, 30)), false);
  assert.equal(ohIsOpen(oh, at(FRI, 13, 30)), true);
  assert.equal(ohIsOpen(oh, at(THU, 10)), false);
});

test("hours past midnight carry into the next day", () => {
  const oh = "Fr-Sa 20:00-03:00";
  assert.equal(ohIsOpen(oh, at(SAT, 1)), true);   // Friday night
  assert.equal(ohIsOpen(oh, at(SUN, 2)), true);   // Saturday night
  assert.equal(ohIsOpen(oh, at(MON, 2)), false);  // no Sunday night
  assert.equal(ohIsOpen("Mo-Su 22:00-26:00", at(FRI, 1, 30)), true);
});

test("later rules override earlier ones for their days", () => {
  const oh = "Mo-Fr 08:00-18:00; We 12:00-14:00 off";
  assert.equal(ohIsOpen(oh, at(9, 10)), false); // Wed Dec 9: whole day replaced by a closed rule
  assert.equal(ohIsOpen(oh, at(THU, 10)), true);
});

test("additional rules after a comma add to the day", () => {
  const oh = "Mo-Fr 08:00-12:00, We 14:00-18:00";
  assert.equal(ohIsOpen(oh, at(9, 15)), true);
  assert.equal(ohIsOpen(oh, at(9, 10)), true);
  assert.equal(ohIsOpen(oh, at(THU, 15)), false);
});

test("months and dates", () => {
  const oh = "Apr-Sep 08:00-20:00; Oct-Mar 09:00-17:00";
  assert.equal(ohIsOpen(oh, at(THU, 18)), false);
  assert.equal(ohIsOpen(oh, at(2, 18, 0, 6)), true); // July 2nd
  assert.equal(ohIsOpen("Mo-Su 09:00-18:00; Dec 24-26 off", at(25, 12)), false);
  assert.equal(ohIsOpen("Mo-Su 09:00-18:00; Dec 25-Jan 06 off", at(3, 12, 0, 0, 2027)), false);
  assert.equal(ohIsOpen("Mo-Su 09:00-18:00; Dec 25-Jan 06 off", at(8, 12, 0, 0, 2027)), true);
  assert.equal(ohIsOpen("Apr 01-Sep 30: 10:00-18:00", at(15, 12, 0, 4)), true);
});

test("nth weekday of the month", () => {
  // First Saturday of December 2026 is the 5th.
  assert.equal(ohIsOpen("Sa[1] 10:00-12:00", at(SAT, 11)), true);
  assert.equal(ohIsOpen("Sa[1] 10:00-12:00", at(12, 11)), false);
  assert.equal(ohIsOpen("Th[-1] 10:00-12:00", at(31, 11)), true); // last Thursday
});

test("week numbers and years", () => {
  // 2026-12-03 is ISO week 49.
  assert.equal(ohIsOpen("week 49 Mo-Su 10:00-12:00", at(THU, 11)), true);
  assert.equal(ohIsOpen("week 01-48 Mo-Su 10:00-12:00", at(THU, 11)), false);
  assert.equal(ohIsOpen("week 01-53/2 Mo-Su 10:00-12:00", at(THU, 11)), true);
  assert.equal(ohIsOpen("2027 Mo-Su 10:00-12:00", at(THU, 11)), false);
  assert.equal(ohIsOpen("2025-2027 Mo-Su 10:00-12:00", at(THU, 11)), true);
});

test("sunrise and sunset use the given sun times", () => {
  const sunFor = () => ({ sunrise: 7 * 60, sunset: 16 * 60 + 30, dawn: 6 * 60 + 30, dusk: 17 * 60 });
  assert.equal(ohIsOpen("sunrise-sunset", at(THU, 16), { sunFor }), true);
  assert.equal(ohIsOpen("sunrise-sunset", at(THU, 16, 45), { sunFor }), false);
  assert.equal(ohIsOpen("(sunset-01:00)-22:00", at(THU, 15, 45), { sunFor }), true);
  assert.equal(ohIsOpen("(sunset-01:00)-22:00", at(THU, 15, 15), { sunFor }), false);
});

test("unknown, comments and fallbacks", () => {
  assert.equal(ohIsOpen("Mo-Fr 09:00-17:00 unknown", at(THU, 10)), null);
  const s = ohState('"by appointment"', at(THU, 10));
  assert.equal(s.open, null);
  assert.equal(s.comment, "by appointment");
  assert.equal(ohIsOpen("Mo-Fr 09:00-17:00 || \"call ahead\"", at(SAT, 10)), null);
  assert.equal(ohIsOpen("Mo-Fr 09:00-17:00 || \"call ahead\"", at(THU, 10)), true);
});

test("public holiday rules are flagged, not evaluated", () => {
  const s = ohState("Mo-Fr 09:00-17:00; PH off", at(THU, 10));
  assert.equal(s.open, true);
  assert.equal(s.maybe, true);
});

test("open end", () => {
  assert.equal(ohIsOpen("Fr 18:00+", at(FRI, 20)), true);
  const w = ohWeek("Fr 18:00+", at(THU, 10), { h12: false });
  assert.equal(w[4].text, "18:00–late");
});

test("status text and next change", () => {
  const oh = "Mo-Fr 09:00-17:00";
  assert.match(ohStatusText(oh, at(THU, 10), { h12: false }).text, /^Open · closes 17:00$/);
  assert.match(ohStatusText(oh, at(THU, 18), { h12: false }).text, /^Closed · opens 09:00 tomorrow$/);
  assert.match(ohStatusText(oh, at(FRI, 18), { h12: false }).text, /^Closed · opens Mon 09:00$/);
  assert.equal(ohStatusText(oh, at(THU, 16, 30), { h12: false }).soon, true);
  assert.match(ohStatusText(oh, at(THU, 10), { h12: true }).text, /closes 5 pm$/);
  const n = ohState(oh, at(THU, 10)).next;
  assert.equal(n.getHours(), 17);
});

test("week table", () => {
  const w = ohWeek("Mo-Fr 08:00-12:00,13:00-17:00; Sa 10:00-14:00", at(THU, 10), { h12: false });
  assert.equal(w.length, 7);
  assert.equal(w[0].day, "Mon");
  assert.equal(w[3].today, true);
  assert.equal(w[3].text, "08:00–12:00, 13:00–17:00");
  assert.equal(w[6].closed, true);
  assert.equal(ohWeek("24/7", at(THU, 10))[2].text, "Open 24 hours");
});

test("case-insensitive day and month names", () => {
  assert.equal(ohIsOpen("mo-fr 09:00-17:00", at(THU, 10)), true);
  assert.equal(ohIsOpen("DEC 03 10:00-11:00", at(THU, 10, 30)), true);
});

test("bad values are reported, not thrown", () => {
  assert.equal(ohIsOpen("whenever we feel like it", at(THU, 10)), null);
  assert.throws(() => parseOH(""));
  assert.equal(ohState("easter off", at(THU, 10)).open, null);
});

test("intervals across a range", () => {
  const ivs = ohIntervals("Mo-Fr 09:00-17:00", at(MON, 0), at(MON + 7, 0));
  assert.equal(ivs.length, 5);
});

test("geo.js wrappers keep their old contract", () => {
  assert.equal(isOpenNow("Mo-Fr 09:00-17:00", at(THU, 10)), true);
  assert.equal(isOpenNow("", at(THU, 10)), null);
  assert.equal(nextChange("24/7", at(THU, 10)), null);
  assert.equal(nextChange("Mo-Fr 09:00-17:00", at(THU, 10)).open, true);
  assert.ok(openStatusText("Mo-Fr 09:00-17:00", at(THU, 10)).text.startsWith("Open"));
});
