// Time tools: world clock & meeting planner, date calculator, age, countdowns,
// stopwatch, timers, the focus timer and alarms.
import { h, toast, haptic, device, keepAwake, confirmDialog, icon, downloadBlob } from "../../core/core.js";
import * as D from "../lib/datemath.js";
import { allZones as calZones, localZone } from "../lib/cal.js";
import * as S from "../services.js";
import { btn, field, input, num, select, seg, toggle, kv, kvList, fmtN, copyText, shareRow, card, emptyNote, errorBox, playSound, SOUNDS, audio, ic, textarea } from "../ui.js";

const pad2 = (n) => String(n).padStart(2, "0");
const localISO = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const soundSelect = (value, onchange) => select(Object.entries(SOUNDS), value, (v) => { onchange(v); playSound(v); }, { "aria-label": "Sound" });

/* ================================================================ world clock */
function zoneOffset(tz, date = new Date()) {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(date).filter((x) => x.type !== "literal").map((x) => [x.type, +x.value]));
    return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - date.getTime()) / 60000);
  } catch { return 0; }
}
const cityOf = (tz) => tz === "UTC" ? "UTC" : tz.split("/").pop().replace(/_/g, " ");
const allZones = calZones;
const offStr = (m) => (m === 0 ? "same time" : `${m > 0 ? "+" : "−"}${Math.floor(Math.abs(m) / 60)}${Math.abs(m) % 60 ? ":" + pad2(Math.abs(m) % 60) : ""} h`);
export async function worldclock(ctx) {
  const here = localZone();
  let zones = await ctx.saved.get("zones", [here, "UTC", "America/New_York", "Europe/London", "Asia/Tokyo"].filter((z, i, a) => a.indexOf(z) === i));
  const save = () => ctx.saved.set("zones", zones);
  const list = h("div.clocks");
  const planner = h("div.planner");
  let planDate = localISO();
  let selHour = null;
  const dl = h("datalist#tzlist", allZones().map((z) => h("option", { value: z }, cityOf(z))));
  const addIn = input({ list: "tzlist", placeholder: "Add a city or time zone (e.g. Paris, Asia/Tokyo)", "aria-label": "Add time zone" });
  const add = () => {
    const q = addIn.value.trim().toLowerCase().replace(/\s+/g, "_");
    if (!q) return;
    const z = allZones().find((x) => x.toLowerCase() === q) || allZones().find((x) => x.toLowerCase().endsWith("/" + q)) || allZones().find((x) => x.toLowerCase().includes(q));
    if (!z) { toast("No time zone matches that. Try a big city in the same zone."); return; }
    if (!zones.includes(z)) { zones.push(z); save(); }
    addIn.value = ""; renderList(); renderPlanner();
  };
  addIn.onkeydown = (e) => { if (e.key === "Enter") add(); };
  function renderList() {
    const now = new Date(), myOff = zoneOffset(here, now);
    list.replaceChildren(...zones.map((z, i) => {
      const off = zoneOffset(z, now), hr = +new Intl.DateTimeFormat("en-US", { timeZone: z, hour: "numeric", hourCycle: "h23" }).format(now);
      return h("div.clock-row" + (z === here ? ".here" : ""), { dataset: { tz: z } },
        h("div.cl-ico", { "aria-hidden": "true" }, hr >= 7 && hr < 19 ? "☀" : "☾"),
        h("div.grow", h("div.cl-city", cityOf(z) + (z === here ? " · here" : "")), h("div.small.muted", `${new Intl.DateTimeFormat(undefined, { timeZone: z, weekday: "short", day: "numeric", month: "short" }).format(now)} · ${offStr(off - myOff)}`)),
        h("div.cl-time.mono", new Intl.DateTimeFormat(undefined, { timeZone: z, hour: "numeric", minute: "2-digit" }).format(now)),
        z === here ? null : h("button.icon-btn.sm", { type: "button", "aria-label": "Remove " + cityOf(z), html: '<svg viewBox="0 0 24 24"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>', onclick: () => { zones.splice(i, 1); save(); renderList(); renderPlanner(); } }));
    }));
  }
  function renderPlanner() {
    const [y, m, d] = planDate.split("-").map(Number);
    const hours = Array.from({ length: 24 }, (_, i) => new Date(y, m - 1, d, i));
    const cls = (hr) => (hr >= 9 && hr < 17 ? "work" : hr >= 7 && hr < 22 ? "edge" : "night");
    const grid = h("div.plan-grid", { style: { "--cols": 24 } },
      ...zones.map((z) => h("div.plan-row", h("div.plan-z", cityOf(z)), ...hours.map((t, i) => {
        const hr = +new Intl.DateTimeFormat("en-US", { timeZone: z, hour: "numeric", hourCycle: "h23" }).format(t);
        return h("button.plan-c." + cls(hr) + (selHour === i ? ".sel" : ""), { type: "button", title: new Intl.DateTimeFormat(undefined, { timeZone: z, weekday: "short", hour: "numeric", minute: "2-digit" }).format(t), onclick: () => { selHour = i; renderPlanner(); } }, String(hr));
      }))));
    const best = hours.map((t, i) => ({ i, score: zones.reduce((a, z) => { const hr = +new Intl.DateTimeFormat("en-US", { timeZone: z, hour: "numeric", hourCycle: "h23" }).format(t); return a + (cls(hr) === "work" ? 2 : cls(hr) === "edge" ? 1 : 0); }, 0) }));
    const top = Math.max(...best.map((b) => b.score));
    const goods = best.filter((b) => b.score === top && top > 0).map((b) => b.i);
    let summary = null;
    if (selHour != null) {
      const t = hours[selHour];
      const lines = zones.map((z) => `${cityOf(z)}: ${new Intl.DateTimeFormat(undefined, { timeZone: z, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(t)}`);
      summary = h("div.card.plan-sum", h("pre.mono.small", lines.join("\n")), shareRow(() => "Meeting time:\n" + lines.join("\n")));
    }
    planner.replaceChildren(
      h("div.row.wrap", h("h3.grow", "Meeting planner"), input({ type: "date", value: planDate, "aria-label": "Meeting date", style: "max-width:180px", onchange: (e) => { planDate = e.target.value || localISO(); renderPlanner(); } })),
      h("p.small.muted", goods.length ? `Best hours (your time): ${goods.map((i) => pad2(i) + ":00").join(", ")}. Tap an hour to see it everywhere.` : "Tap an hour to see it in every zone."),
      h("div.plan-scroll", grid), h("div.row.small.muted.legend-row", h("span.plan-c.work.lg"), "Working hours", h("span.plan-c.edge.lg"), "Early / evening", h("span.plan-c.night.lg"), "Night"),
      summary);
  }
  renderList(); renderPlanner();
  ctx.every(1000, () => { if (new Date().getSeconds() === 0 || !list.firstChild) renderList(); });
  ctx.every(15000, renderList);
  return h("div.stack", list, h("div.row", addIn, btn("add", "Add", add, "primary")), dl, planner);
}

/* ============================================================ date calculator */
export function datecalc(ctx) {
  let mode = ctx.pref("mode", "diff");
  const area = h("div.stack");
  const err = errorBox();
  const date = (v, label) => input({ type: "date", value: v, "aria-label": label });
  const views = {
    diff() {
      const a = date(ctx.pref("a", localISO()), "Start date"), b = date(ctx.pref("b", D.addToDate(localISO(), { months: 3 })), "End date");
      let incl = false;
      const out = h("div.kvs");
      const calc = () => {
        ctx.setPref("a", a.value); ctx.setPref("b", b.value);
        try {
          const days = D.daysBetween(a.value, b.value) + (incl ? Math.sign(D.daysBetween(a.value, b.value) || 1) : 0), ymd = D.diffYMD(a.value, b.value);
          const parts = [ymd.years && `${Math.abs(ymd.years)} year${Math.abs(ymd.years) === 1 ? "" : "s"}`, ymd.months && `${Math.abs(ymd.months)} month${Math.abs(ymd.months) === 1 ? "" : "s"}`, `${Math.abs(ymd.days)} day${Math.abs(ymd.days) === 1 ? "" : "s"}`].filter(Boolean);
          out.replaceChildren(kv("Difference", parts.join(", "), { big: true }), kv("Total days", fmtN(Math.abs(days))), kv("Weeks", `${Math.floor(Math.abs(days) / 7)} weeks ${Math.abs(days) % 7} days`),
            kv("Business days (Mon-Fri)", fmtN(Math.abs(D.businessDays(a.value, b.value, { inclusive: incl })))), kv("Hours", fmtN(Math.abs(days) * 24)), kv("Minutes", fmtN(Math.abs(days) * 1440)));
          err.show("");
        } catch (e) { err.show(e.message); }
      };
      a.oninput = b.oninput = calc; calc();
      return [h("div.grid2", field("From", a), field("To", b)), toggle("Include the end day", incl, (v) => { incl = v; calc(); }), out];
    },
    add() {
      const a = date(ctx.pref("a", localISO()), "Start date");
      const n = { years: num({ value: "0" }), months: num({ value: "0" }), weeks: num({ value: "0" }), days: num({ value: "30" }) };
      let sign = 1;
      const out = h("div.kvs");
      const calc = () => {
        try {
          const g = (k) => sign * (parseInt(n[k].value) || 0);
          const r = D.addToDate(a.value, { years: g("years"), months: g("months"), weeks: g("weeks"), days: g("days") });
          out.replaceChildren(kv("Result", new Date(D.parseDate(r)).toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }), { big: true }), kv("ISO date", r, { mono: true }));
          err.show("");
        } catch (e) { err.show(e.message); }
      };
      [a, ...Object.values(n)].forEach((i) => (i.oninput = calc)); calc();
      return [field("Start", a), seg([[1, "Add"], [-1, "Subtract"]], 1, (v) => { sign = v; calc(); }, "Add or subtract"),
        h("div.grid4", field("Years", n.years), field("Months", n.months), field("Weeks", n.weeks), field("Days", n.days)), out];
    },
    work() {
      const a = date(ctx.pref("a", localISO()), "Start date"), b = date(ctx.pref("b", D.addToDate(localISO(), { months: 1 })), "End date");
      const hol = textarea({ rows: 3, value: ctx.pref("hol", ""), placeholder: "Holidays to skip, one per line (2026-12-25)", "aria-label": "Holidays" });
      const addN = num({ value: "10" });
      let sat = false;
      const out = h("div.kvs");
      const calc = () => {
        ctx.setPref("hol", hol.value);
        try {
          const holidays = hol.value.split(/[\n,]+/).map((s) => s.trim()).filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s));
          const weekend = sat ? [0] : [0, 6];
          out.replaceChildren(kv("Working days between (end day included)", fmtN(D.businessDays(a.value, b.value, { holidays, weekend, inclusive: true })), { big: true }),
            kv(`${addN.value || 0} working days after the start`, D.addBusinessDays(a.value, parseInt(addN.value) || 0, { holidays, weekend }), { mono: true }));
          err.show("");
        } catch (e) { err.show(e.message); }
      };
      [a, b, hol, addN].forEach((i) => (i.oninput = calc)); calc();
      return [h("div.grid2", field("From", a), field("To", b)), field("Add working days", addN), toggle("Saturday is a working day", sat, (v) => { sat = v; calc(); }), field("Holidays", hol), out];
    },
    info() {
      const a = date(localISO(), "Date");
      const out = h("div.kvs");
      const calc = () => {
        try {
          const y = +a.value.slice(0, 4);
          out.replaceChildren(kv("Weekday", D.weekday(a.value), { big: true }), kv("ISO week", String(D.isoWeek(a.value))), kv("Day of the year", `${D.dayOfYear(a.value)} of ${D.isLeap(y) ? 366 : 365}`),
            kv("Leap year", D.isLeap(y) ? "Yes" : "No"), kv("Quarter", "Q" + (Math.floor((+a.value.slice(5, 7) - 1) / 3) + 1)), kv("Days from today", fmtN(D.daysBetween(localISO(), a.value))),
            kv("Unix time (midnight UTC)", String(D.parseDate(a.value) / 1000)));
          err.show("");
        } catch (e) { err.show(e.message); }
      };
      a.oninput = calc; calc();
      return [field("Date", a), out];
    },
  };
  const render = () => { ctx.setPref("mode", mode); err.show(""); area.replaceChildren(...views[mode]()); };
  render();
  return h("div.stack.narrow", seg([["diff", "Difference"], ["add", "Add / subtract"], ["work", "Business days"], ["info", "Date info"]], mode, (m) => { mode = m; render(); }, "Mode"), area, err);
}

/* ================================================================ age */
const ZODIAC = [["Capricorn", 120], ["Aquarius", 219], ["Pisces", 321], ["Aries", 420], ["Taurus", 521], ["Gemini", 621], ["Cancer", 723], ["Leo", 823], ["Virgo", 923], ["Libra", 1023], ["Scorpio", 1122], ["Sagittarius", 1222], ["Capricorn", 1232]];
const CHINESE = ["Monkey", "Rooster", "Dog", "Pig", "Rat", "Ox", "Tiger", "Rabbit", "Dragon", "Snake", "Horse", "Goat"];
export function age(ctx) {
  const birth = input({ type: "date", value: ctx.pref("birth", ""), "aria-label": "Date of birth", max: localISO() });
  const on = input({ type: "date", value: localISO(), "aria-label": "Age on" });
  const out = h("div.stack");
  const calc = () => {
    ctx.setPref("birth", birth.value);
    if (!birth.value) { out.replaceChildren(emptyNote("Enter a date of birth.")); return; }
    try {
      const a = D.age(birth.value, on.value || localISO());
      if (a.totalDays < 0) { out.replaceChildren(emptyNote("That date is before the birth date.")); return; }
      const md = +birth.value.slice(5, 7) * 100 + +birth.value.slice(8, 10);
      out.replaceChildren(
        h("div.age-big", h("span", a.years), " years ", h("span", a.months), " months ", h("span", a.days), " days"),
        kvList([kv("Next birthday", `${new Date(D.parseDate(a.nextBirthday)).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })} · turning ${a.turning} · ${a.daysToBirthday ? "in " + a.daysToBirthday + " days" : "today! 🎉"}`),
          kv("Born on a", D.weekday(birth.value)), kv("Total months", fmtN(a.totalMonths)), kv("Total weeks", fmtN(a.totalWeeks)), kv("Total days", fmtN(a.totalDays)),
          kv("Total hours (about)", fmtN(a.totalDays * 24)), kv("Star sign", ZODIAC.find(([, e]) => md < e)[0]), kv("Chinese zodiac (approx.)", CHINESE[+birth.value.slice(0, 4) % 12])]));
    } catch (e) { out.replaceChildren(emptyNote(e.message)); }
  };
  birth.oninput = on.oninput = calc; calc();
  return h("div.stack.narrow", h("div.grid2", field("Date of birth", birth), field("Age on", on)), out);
}

/* ============================================================ countdowns */
export async function countdown(ctx) {
  let items = await ctx.saved.get("countdowns", []);
  const save = () => ctx.saved.set("countdowns", items);
  const list = h("div.cd-list");
  const name = input({ placeholder: "Event name", "aria-label": "Event name" });
  const nextNY = `${new Date().getFullYear() + 1}-01-01T00:00`;
  const when = input({ type: "datetime-local", value: nextNY, "aria-label": "Date and time" });
  const render = () => {
    const now = Date.now();
    if (!items.length) { list.replaceChildren(h("div.cd.card", h("div.cd-name", "New Year"), cdDigits(new Date(nextNY).getTime() - now)), emptyNote("Add your own events below; they're saved on this device.")); return; }
    items.sort((a, b) => new Date(a.at) - new Date(b.at));
    list.replaceChildren(...items.map((it) => {
      const ms = new Date(it.at).getTime() - now;
      return h("div.cd.card" + (ms < 0 ? ".past" : ""),
        h("div.row", h("div.cd-name.grow", it.name),
          h("button.icon-btn.sm" + (it.pin ? ".on" : ""), { type: "button", "aria-label": (it.pin ? "Unpin " : "Pin to FreeTools home: ") + it.name, title: it.pin ? "Pinned to the FreeTools home page" : "Pin to the FreeTools home page", "aria-pressed": String(!!it.pin), html: icon(it.pin ? "star" : "starOutline"), onclick: () => { it.pin = !it.pin; save(); render(); toast(it.pin ? "Pinned to the FreeTools home page" : "Unpinned", { ms: 1500 }); } }),
          h("button.icon-btn.sm", { type: "button", "aria-label": "Delete " + it.name, html: '<svg viewBox="0 0 24 24"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>', onclick: async () => { if (await confirmDialog(`Delete "${it.name}"?`, "", "Delete", true)) { items = items.filter((x) => x !== it); save(); render(); } } })),
        cdDigits(ms), h("div.small.muted", new Date(it.at).toLocaleString(undefined, { weekday: "short", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })));
    }));
  };
  const add = () => {
    if (!when.value || !Number.isFinite(new Date(when.value).getTime())) { toast("Pick a date and time."); return; }
    items.push({ id: Date.now().toString(36), name: name.value.trim() || "Event", at: when.value });
    save(); name.value = ""; render(); haptic("success");
  };
  render();
  ctx.every(1000, render);
  return h("div.stack", list, card(h("h3", "Add a countdown"), h("div.grid2", field("Name", name), field("When", when)), btn("add", "Add countdown", add, "primary")));
}
function cdDigits(ms) {
  if (!Number.isFinite(ms)) return h("div.cd-digits", h("div.small.muted", "That date can't be read."));
  const d = D.splitDuration(ms);
  const u = (v, l) => h("div.cd-u", h("div.cd-v", String(v)), h("div.cd-l", l));
  return h("div.cd-digits" + (d.neg ? ".neg" : ""), d.neg ? h("div.small.muted", "ago") : null, u(d.days, "days"), u(pad2(d.hours), "hours"), u(pad2(d.minutes), "min"), u(pad2(d.seconds), "sec"));
}

/* ================================================================ stopwatch */
export function stopwatch(ctx) {
  let st = ctx.pref("state", { start: null, acc: 0, laps: [] });
  const save = () => ctx.setPref("state", st);
  const elapsed = () => st.acc + (st.start ? Date.now() - st.start : 0);
  const disp = h("div.digits.sw-digits", { "aria-live": "off" }, "00:00.00");
  const lapDisp = h("div.sw-lap.mono.muted", "");
  const laps = h("div.list.laps");
  const startBtn = btn("play", "Start", () => toggleRun(), "primary lg-btn");
  const lapBtn = btn("flag", "Lap", () => (st.start ? lap() : reset()), "lg-btn");
  const toggleRun = () => {
    haptic("tap");
    if (st.start) { st.acc = elapsed(); st.start = null; } else st.start = Date.now();
    save(); sync();
  };
  const lap = () => { st.laps.push(elapsed()); save(); renderLaps(); haptic("select"); };
  const reset = () => { st = { start: null, acc: 0, laps: [] }; save(); sync(); renderLaps(); };
  function renderLaps() {
    const L = st.laps.map((t, i) => t - (st.laps[i - 1] || 0));
    const best = L.length > 2 ? Math.min(...L) : null, worst = L.length > 2 ? Math.max(...L) : null;
    laps.replaceChildren(...L.map((d, i) => h("div.item" + (d === best ? ".best" : d === worst ? ".worst" : ""), h("span.lap-n", `Lap ${i + 1}`), h("span.grow.mono", D.clock(d, { hundredths: true })), h("span.mono.muted", D.clock(st.laps[i], { hundredths: true })))).reverse());
    laps.hidden = !L.length;
    lapExport.hidden = !L.length;
  }
  // Lap export (round 4): CSV with lap number, lap time and total, in seconds and as clock text.
  const lapCSV = () => "lap,lap_seconds,total_seconds,lap,total\n" + st.laps.map((t, i) => { const d = t - (st.laps[i - 1] || 0); return [i + 1, (d / 1000).toFixed(2), (t / 1000).toFixed(2), D.clock(d, { hundredths: true }), D.clock(t, { hundredths: true })].join(","); }).join("\n") + "\n";
  const lapExport = h("div.row.wrap", btn("download", "Save laps (CSV)", () => downloadBlob(new Blob([lapCSV()], { type: "text/csv" }), `laps-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.csv`), "ghost sm"),
    btn("check", "Copy laps", () => copyText(lapCSV(), "Laps copied as CSV"), "ghost sm"));
  function sync() {
    startBtn.replaceChildren(ic(st.start ? "pause" : "play"), st.start ? "Stop" : "Start");
    startBtn.classList.toggle("danger", !!st.start); startBtn.classList.toggle("primary", !st.start);
    lapBtn.replaceChildren(ic(st.start || !elapsed() ? "flag" : "replay10"), st.start || !elapsed() ? "Lap" : "Reset");
    lapBtn.disabled = !st.start && !elapsed();
    keepAwake(!!st.start, "stopwatch");
  }
  ctx.raf(() => {
    const e = elapsed();
    disp.textContent = D.clock(e, { hundredths: true });
    lapDisp.textContent = st.laps.length ? "Lap " + (st.laps.length + 1) + "  " + D.clock(e - st.laps[st.laps.length - 1], { hundredths: true }) : "";
  });
  ctx.cleanup(() => keepAwake(false, "stopwatch"));
  ctx.key(" ", "Start / stop", toggleRun, { when: () => !document.activeElement?.closest?.("button") });
  ctx.key("l", "Lap", () => st.start && lap());
  ctx.key("r", "Reset", () => !st.start && reset());
  sync(); renderLaps();
  return h("div.stack.sw", h("div.sw-face", disp, lapDisp), h("div.row.sw-btns", lapBtn, startBtn),
    laps, lapExport, shareRow(() => `Stopwatch ${D.clock(elapsed(), { hundredths: true })}` + (st.laps.length ? "\n" + st.laps.map((t, i) => `Lap ${i + 1}: ${D.clock(t - (st.laps[i - 1] || 0), { hundredths: true })}`).join("\n") : "")));
}

/* ================================================================ timers */
export function timers(ctx) {
  const list = h("div.timers");
  const dur = input({ placeholder: "5, 1:30 or 1h 20m", "aria-label": "Duration", value: ctx.pref("last", "5") });
  const name = input({ placeholder: "Name (optional)", "aria-label": "Timer name" });
  let sound = ctx.pref("sound", "chime");
  const err = errorBox();
  const add = (ms, nm) => {
    ms = ms ?? D.parseDuration(dur.value);
    if (!(ms > 0)) { err.show("Type a length like 5 (minutes), 1:30 or 1h 20m."); return; }
    if (ms > 100 * 86400000) { err.show("Timers can be up to 100 days long."); return; }
    err.show("");
    ctx.setPref("last", dur.value);
    S.addTimer({ name: nm || name.value.trim() || D.clock(ms), dur: ms, sound });
    name.value = ""; haptic("success"); render();
  };
  dur.onkeydown = name.onkeydown = (e) => { if (e.key === "Enter") add(); };
  function render() {
    if (!S.state.timers.length) { list.replaceChildren(emptyNote("No timers yet. Pick a quick one or type a length.")); return; }
    list.replaceChildren(...S.state.timers.map((t) => {
      const left = S.timeLeft(t), running = !!t.endAt;
      const ring = h("div.t-ring", { style: { "--p": t.dur ? (1 - left / t.dur) * 100 : 0 } }, h("div.t-left.mono", D.clock(Math.ceil(left / 1000) * 1000)));
      return h("div.timer.card" + (running ? ".running" : "") + (t.done ? ".done" : ""), { dataset: { id: t.id } },
        ring,
        h("div.t-meta", h("div.t-name", t.name), h("div.small.muted", t.done ? "Done" : running ? `Ends ${new Date(t.endAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : `${D.clock(t.dur)} timer${left < t.dur ? " · paused" : ""}`)),
        h("div.row.t-btns",
          btn(running ? "pause" : "play", running ? "Pause" : t.done ? "Restart" : "Start", () => { running ? S.pauseTimer(t) : S.startTimer(t); render(); }, running ? "" : "primary"),
          h("button.btn.ghost.sm", { type: "button", onclick: () => { S.addTime(t, 60000); render(); } }, "+1 min"),
          h("button.icon-btn", { type: "button", "aria-label": "Reset", html: '<svg viewBox="0 0 24 24"><path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/></svg>', onclick: () => { S.resetTimer(t); render(); } }),
          h("button.icon-btn", { type: "button", "aria-label": "Delete", html: '<svg viewBox="0 0 24 24"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>', onclick: () => { S.removeTimer(t); render(); } })));
    }));
  }
  const tickUI = () => {
    for (const el of list.querySelectorAll(".timer")) {
      const t = S.state.timers.find((x) => x.id === el.dataset.id);
      if (!t) continue;
      const left = S.timeLeft(t);
      el.querySelector(".t-left").textContent = D.clock(Math.ceil(left / 1000) * 1000);
      el.querySelector(".t-ring").style.setProperty("--p", t.dur ? (1 - left / t.dur) * 100 : 0);
    }
  };
  ctx.every(250, tickUI);
  ctx.cleanup(S.onChange(render));
  render();
  const notifBtn = "Notification" in window && Notification.permission === "default" ? btn("info", "Notify me when FreeTools is in the background", async () => { const r = await S.askNotifications(); toast(r === "granted" ? "Notifications on." : "Notifications are off."); notifBtn.remove(); }, "ghost sm") : null;
  return h("div.stack",
    h("div.chips.quick", [1, 3, 5, 10, 15, 20, 30, 45, 60].map((m) => h("button.chip", { type: "button", onclick: () => add(m * 60000, `${m} min`) }, m < 60 ? `${m} min` : "1 hour"))),
    card(h("div.grid3.timer-add", field("Length", dur), field("Name", name), field("Sound", soundSelect(sound, (v) => { sound = v; ctx.setPref("sound", v); })))), err, btn("add", "Start timer", () => add(), "primary"),
    list, notifBtn,
    h("p.small.muted", "Timers keep counting while you use other tools or reload. Browsers can only ring while FreeTools is open."));
}

/* ================================================================ pomodoro */
export function pomodoro(ctx) {
  const p = () => S.state.pomo;
  const phaseEl = h("div.pomo-phase"), left = h("div.digits.pomo-digits"), round = h("div.small.muted"), today = h("div.small.pomo-today", { role: "status" });
  const ring = h("div.pomo-ring", left);
  const startBtn = btn("play", "Start", () => { p().endAt ? S.pomoPause() : S.pomoStart(); sync(); }, "primary lg-btn");
  const NAMES = { focus: "Focus", short: "Short break", long: "Long break" };
  function sync() {
    const P = p(), l = S.pomoLeft(), total = P[P.phase] * 60000;
    phaseEl.textContent = NAMES[P.phase];
    phaseEl.dataset.phase = P.phase;
    ring.dataset.phase = P.phase;
    left.textContent = D.clock(Math.ceil(l / 1000) * 1000);
    ring.style.setProperty("--p", (1 - l / total) * 100);
    round.textContent = `Round ${P.round} · long break every ${P.every}`;
    const n = S.pomoToday();
    today.textContent = `Today: ${n} focus session${n === 1 ? "" : "s"}`;
    startBtn.replaceChildren(ic(P.endAt ? "pause" : "play"), P.endAt ? "Pause" : l < total ? "Resume" : "Start");
  }
  ctx.every(250, sync);
  ctx.cleanup(S.onChange(sync));
  const setting = (k, label, min, max) => {
    const i = num({ value: String(p()[k]), "aria-label": label, oninput: () => { const v = Math.max(min, Math.min(max, parseInt(i.value) || 0)); if (!v) return; p()[k] = v; if (!p().endAt && p().phase === k) p().left = v * 60000; S.savePomo(); sync(); } });
    return field(label, i);
  };
  ctx.key(" ", "Start / pause", () => startBtn.click(), { when: () => !document.activeElement?.closest?.("button,input") });
  sync();
  return h("div.stack.pomo",
    h("div.pomo-face", phaseEl, ring, round, today),
    h("div.row.sw-btns", btn("next", "Skip", () => { S.pomoSkip(); sync(); }, "lg-btn"), startBtn),
    btn("replay10", "Reset all", () => { S.pomoReset(); sync(); }, "ghost sm"),
    h("details.card", h("summary", "Settings"),
      h("div.grid4", setting("focus", "Focus (min)", 1, 180), setting("short", "Short break", 1, 60), setting("long", "Long break", 1, 90), setting("every", "Long break every", 2, 12)),
      toggle("Start the next session automatically", p().auto, (v) => { p().auto = v; S.savePomo(); }),
      field("Sound", soundSelect(p().sound, (v) => { p().sound = v; S.savePomo(); }))));
}

/* ================================================================ alarm */
const DAY_SHORT = ["S", "M", "T", "W", "T", "F", "S"];
export function alarm(ctx) {
  const now = h("div.digits.alarm-now");
  const list = h("div.alarms");
  const t = input({ type: "time", value: ctx.pref("time", "07:00"), "aria-label": "Alarm time", class: "input big-input" });
  const label = input({ placeholder: "Label (optional)", "aria-label": "Label" });
  let days = [], sound = ctx.pref("sound", "bell");
  const dayChips = h("div.chips.days", DAY_SHORT.map((d, i) => h("button.chip", { type: "button", "aria-pressed": "false", "aria-label": ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][i],
    onclick: (e) => { days = days.includes(i) ? days.filter((x) => x !== i) : [...days, i]; e.currentTarget.classList.toggle("on", days.includes(i)); e.currentTarget.setAttribute("aria-pressed", String(days.includes(i))); } }, d)));
  const add = () => {
    if (!t.value) return;
    audio();
    ctx.setPref("time", t.value);
    S.state.alarms.push({ id: Date.now().toString(36), time: t.value, label: label.value.trim(), days: days.slice().sort(), sound, on: true, snooze: 9 });
    S.saveAlarms(); label.value = ""; render(); haptic("success");
    const a = S.state.alarms[S.state.alarms.length - 1], nx = S.nextAlarmTime(a);
    if (nx) toast(`Alarm set for ${inText(nx)}.`);
  };
  const inText = (d) => { const tm = Math.max(0, Math.round((d - Date.now()) / 60000)), hh = Math.floor(tm / 60), mm = tm % 60; return `${hh ? hh + " h " : ""}${mm} min from now`; };
  function render() {
    const A = S.state.alarms.slice().sort((a, b) => a.time.localeCompare(b.time));
    if (!A.length) { list.replaceChildren(emptyNote("No alarms set.")); return; }
    list.replaceChildren(...A.map((a) => {
      const nx = a.on ? (a.snoozeUntil ? new Date(a.snoozeUntil) : S.nextAlarmTime(a)) : null;
      return h("div.alarm-row.card" + (a.on ? "" : ".off"),
        h("div.grow", h("div.alarm-t.mono", a.time), h("div.small.muted", [a.label, a.days?.length ? a.days.map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(" ") : "Once", nx ? (a.snoozeUntil ? "snoozed · " : "") + inText(nx) : "off"].filter(Boolean).join(" · "))),
        (() => { const tg = toggle("", a.on, (v) => { a.on = v; a.snoozeUntil = null; S.saveAlarms(); render(); }); tg.input.setAttribute("aria-label", `Alarm ${a.time} on`); return tg; })(),
        h("button.icon-btn", { type: "button", "aria-label": "Delete alarm", html: '<svg viewBox="0 0 24 24"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>', onclick: () => { S.state.alarms = S.state.alarms.filter((x) => x !== a); S.saveAlarms(); render(); } }));
    }));
  }
  ctx.every(1000, () => { now.textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" }); });
  ctx.every(30000, render);
  ctx.cleanup(S.onChange(render));
  now.textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });
  render();
  return h("div.stack.narrow", now,
    card(h("div.grid2", field("Time", t), field("Label", label)), field("Repeat on (none = once)", dayChips),
      h("div.row.wrap", field("Sound", soundSelect(sound, (v) => { sound = v; ctx.setPref("sound", v); })), btn("volume", "Test", () => playSound(sound), "ghost sm")),
      btn("add", "Set alarm", add, "primary")),
    list,
    h("p.small.muted", "Keep FreeTools open: the screen stays on while an alarm is set (change this in Settings). Turn your volume up."));
}
