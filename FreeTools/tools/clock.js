// Clock tools: time-zone converter, sunrise & sunset, printable calendar with
// week numbers, HIIT interval timer, chess clock, metronome and tally counter.
import { h, toast, haptic, keepAwake, confirmDialog, promptDialog, icon, rangeFill } from "../../core/core.js";
import * as C from "../lib/cal.js";
import { sunTimes, sunPosition, moonInfo, CITIES } from "../lib/sun.js";
import { btn, field, input, num, select, seg, toggle, range, kv, kvList, copyText, copyBtn, card, emptyNote, errorBox, playSound, audio, ic, table } from "../ui.js";

const pad2 = (n) => String(n).padStart(2, "0");
const localTZ = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };
const allZones = () => { try { const z = Intl.supportedValuesOf("timeZone"); return z.includes("UTC") ? z : ["UTC", ...z]; } catch { return ["UTC", "Europe/London", "Europe/Paris", "Europe/Berlin", "Europe/Moscow", "Asia/Dubai", "Asia/Kolkata", "Asia/Shanghai", "Asia/Tokyo", "Australia/Sydney", "Pacific/Auckland", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Sao_Paulo"]; } };
const iconB = (name, label, onclick, cls = "") => h("button.icon-btn.sm" + (cls ? "." + cls : ""), { type: "button", "aria-label": label, title: label, html: icon(name), onclick });
const fmtT = (ms, tz, opts = {}) => new Date(ms).toLocaleTimeString([], { timeZone: tz, hour: "numeric", minute: "2-digit", ...opts });
const fmtD = (ms, tz, opts = {}) => new Date(ms).toLocaleDateString([], { timeZone: tz, weekday: "short", day: "numeric", month: "short", ...opts });
const durHM = (ms) => { const m = Math.round(ms / 60000); return `${Math.floor(m / 60)} h ${pad2(m % 60)} min`; };

// A search box that lists matching zones (or cities) as you type.
function picker({ placeholder, search, onPick, label }) {
  const box = input({ type: "search", placeholder, "aria-label": label || placeholder });
  const list = h("div.list.ckx-picks", { hidden: true });
  box.oninput = () => {
    const res = box.value.trim() ? search(box.value).slice(0, 8) : [];
    list.hidden = !res.length;
    list.replaceChildren(...res.map((r) => h("button.item", { type: "button", onclick: () => { onPick(r.value); box.value = ""; list.hidden = true; } }, h("span.meta", h("span.title", r.title), h("span.sub", r.sub)))));
  };
  box.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); list.querySelector("button")?.click(); } };
  return h("div.ckx-picker", box, list);
}
const zoneResult = (z) => ({ value: z, title: C.cityOf(z), sub: `${C.regionOf(z) || "Coordinated Universal Time"} · ${C.offsetLabel(C.zoneOffset(z))}` });

/* ========================================================= time zone converter */
export async function tzconvert(ctx) {
  const zones = allZones(), here = localTZ();
  let targets = await ctx.saved.get("tzconvert", [here, "UTC", "America/New_York", "Europe/London", "Asia/Kolkata", "Asia/Tokyo"].filter((z, i, a) => a.indexOf(z) === i));
  const saveT = () => ctx.saved.set("tzconvert", targets);
  let src = ctx.pref("src", here);
  const now = () => { const p = C.zoneParts(src, Date.now()); return { date: `${p.y}-${pad2(p.m)}-${pad2(p.d)}`, min: p.hh * 60 + p.mm }; };
  let { date, min } = now();
  const dateIn = input({ type: "date", value: date, "aria-label": "Date" });
  const timeIn = input({ type: "time", value: `${pad2(Math.floor(min / 60))}:${pad2(min % 60)}`, "aria-label": "Time" });
  const slider = range(0, 1425, 15, Math.floor(min / 15) * 15, (v) => { min = v; timeIn.value = `${pad2(Math.floor(v / 60))}:${pad2(v % 60)}`; render(); }, "Scrub the time");
  const srcLabel = h("div.ckx-src");
  const list = h("div.ckx-zones");
  const instant = () => { const [y, m, d] = (dateIn.value || date).split("-").map(Number); return C.zonedToUtc(y, m, d, Math.floor(min / 60), min % 60, src); };
  const dayNum = (tz, ms) => { const p = C.zoneParts(tz, ms); return Date.UTC(p.y, p.m - 1, p.d) / C.DAY; };
  function render() {
    ctx.setPref("src", src);
    const t = instant(), so = C.zoneOffset(src, t);
    srcLabel.replaceChildren(h("strong", C.cityOf(src)), h("span.muted.small", ` ${C.regionOf(src)} · ${C.offsetLabel(so)}${C.isDST(src, t) ? " · daylight saving" : ""}`));
    const sd = dayNum(src, t);
    list.replaceChildren(...targets.map((z, i) => {
      const off = C.zoneOffset(z, t), dd = dayNum(z, t) - sd, p = C.zoneParts(z, t);
      const diff = off - so, night = p.hh < 7 || p.hh >= 22, work = p.hh >= 9 && p.hh < 17;
      return h("div.ckx-zone" + (z === src ? ".src" : "") + (night ? ".night" : work ? ".work" : ""),
        h("div.grow",
          h("div.ckx-zcity", C.cityOf(z), z === here ? h("span.badge", "you") : null),
          h("div.small.muted", `${C.offsetLabel(off)}${C.isDST(z, t) ? " · DST" : C.observesDST(z) ? " · standard time" : ""}${diff ? ` · ${diff > 0 ? "+" : "−"}${Math.floor(Math.abs(diff) / 60)}${Math.abs(diff) % 60 ? ":" + pad2(Math.abs(diff) % 60) : ""} h` : ""}`)),
        h("div.ckx-ztime", h("div.mono", fmtT(t, z)), h("div.small.muted", fmtD(t, z), dd ? h("span.ckx-shift", ` ${dd > 0 ? "+" : "−"}${Math.abs(dd)} day`) : null)),
        h("div.ckx-zbtns",
          iconB("chevron", "Move up", () => { if (i) { [targets[i - 1], targets[i]] = [targets[i], targets[i - 1]]; saveT(); render(); } }, "up"),
          iconB("check", "Use as source", () => { const tt = instant(); src = z; const pp = C.zoneParts(z, tt); dateIn.value = `${pp.y}-${pad2(pp.m)}-${pad2(pp.d)}`; setMin(pp.hh * 60 + pp.mm); render(); }),
          iconB("close", "Remove", () => { targets.splice(i, 1); saveT(); render(); })));
    }));
    if (!targets.length) list.append(emptyNote("Add time zones below."));
  }
  const setMin = (m) => { min = m; timeIn.value = `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`; slider.value = String(Math.floor(m / 15) * 15); rangeFill(slider); };
  timeIn.oninput = () => { if (!timeIn.value) return; const [a, b] = timeIn.value.split(":").map(Number); min = a * 60 + b; slider.value = String(Math.floor(min / 15) * 15); render(); };
  dateIn.oninput = render;
  const search = (q) => C.searchZones(q, zones).map(zoneResult);
  const text = () => { const t = instant(); return targets.map((z) => `${C.cityOf(z)}: ${fmtD(t, z)} ${fmtT(t, z)} (${C.offsetLabel(C.zoneOffset(z, t))})`).join("\n"); };
  render();
  return h("div.stack.ckx-tz",
    card(h("h3", "Time in"), srcLabel,
      picker({ placeholder: "Change source zone: city, country or abbreviation (PST, CET, IST…)", search, onPick: (z) => { src = z; render(); } }),
      h("div.grid2", field("Date", dateIn), field("Time", timeIn)), slider,
      h("div.row.wrap", btn("timer", "Now", () => { const n = now(); dateIn.value = n.date; setMin(n.min); render(); }, "ghost sm"),
        btn("add", "+1 h", () => { setMin((min + 60) % 1440); render(); }, "ghost sm"), btn("remove", "−1 h", () => { setMin((min + 1380) % 1440); render(); }, "ghost sm"))),
    list,
    picker({ placeholder: "Add a time zone: city, country or abbreviation", search, onPick: (z) => { if (!targets.includes(z)) { targets.push(z); saveT(); } render(); }, label: "Add a time zone" }),
    h("div.row.wrap", copyBtn(text, "Copy all", "ghost sm")),
    h("p.small.muted", "Green: working hours (9-17). Dim: night (22-7). Times skipped by a daylight-saving change move forward an hour."));
}

/* ============================================================ sunrise & sunset */
export function sun(ctx) {
  const here = localTZ();
  const guess = CITIES.find((c) => c.tz === here && c.name === C.cityOf(here)) || CITIES.find((c) => c.tz === here) || CITIES[0];
  let loc = ctx.pref("loc", { name: guess.name + ", " + guess.country, lat: guess.lat, lon: guess.lon, tz: guess.tz });
  const today = () => { const p = C.zoneParts(loc.tz, Date.now()); return `${p.y}-${pad2(p.m)}-${pad2(p.d)}`; };
  const dateIn = input({ type: "date", value: today(), "aria-label": "Date" });
  const head = h("div.ckx-loc"), out = h("div.stack"), err = errorBox();
  const latIn = num({ value: String(loc.lat), "aria-label": "Latitude" }), lonIn = num({ value: String(loc.lon), "aria-label": "Longitude" });
  const tzSel = select(allZones().map((z) => [z, z.replace(/_/g, " ")]), loc.tz, () => {}, { "aria-label": "Time zone" });
  const setLoc = (l) => { loc = l; ctx.setPref("loc", l); latIn.value = String(+l.lat.toFixed(4)); lonIn.value = String(+l.lon.toFixed(4)); tzSel.value = l.tz; render(); };
  const citySearch = (q) => { const s = q.toLowerCase(); return CITIES.filter((c) => (c.name + " " + c.country).toLowerCase().includes(s)).sort((a, b) => (b.name.toLowerCase().startsWith(s)) - (a.name.toLowerCase().startsWith(s))).map((c) => ({ value: c, title: c.name, sub: `${c.country} · ${c.lat.toFixed(2)}, ${c.lon.toFixed(2)}` })); };
  const geo = () => {
    if (!navigator.geolocation) return toast("This browser can't share your location.");
    navigator.geolocation.getCurrentPosition((p) => setLoc({ name: "My location", lat: p.coords.latitude, lon: p.coords.longitude, tz: here }),
      (e) => toast(e.code === 1 ? "Location permission was denied." : "Couldn't get your location."), { timeout: 15000, maximumAge: 600000 });
  };
  const day0 = () => { const [y, m, d] = (dateIn.value || today()).split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const T = (ms) => (ms == null ? "—" : fmtT(ms, loc.tz));
  const span = (a, b) => (a == null || b == null ? "—" : `${T(a)} – ${T(b)}`);
  function dayBar(r, d0) {
    // 24 h of the local day: night / twilight / day.
    const start = C.zonedToUtc(...isoParts(d0), 0, 0, loc.tz), len = 86400000;
    const pct = (ms) => Math.max(0, Math.min(100, ((ms - start) / len) * 100));
    const stops = [];
    if (r.polar) stops.push(r.polar === "day" ? "var(--ckx-day) 0 100%" : r.civilDawn ? `var(--ckx-night) 0 ${pct(r.civilDawn)}%, var(--ckx-twi) ${pct(r.civilDawn)}% ${pct(r.civilDusk)}%, var(--ckx-night) ${pct(r.civilDusk)}%` : "var(--ckx-night) 0 100%");
    else {
      const a = r.astroDawn ?? r.nauticalDawn ?? r.civilDawn ?? r.sunrise, b = r.astroDusk ?? r.nauticalDusk ?? r.civilDusk ?? r.sunset;
      stops.push(`var(--ckx-night) 0 ${pct(a)}%`, `var(--ckx-twi) ${pct(a)}% ${pct(r.sunrise)}%`, `var(--ckx-day) ${pct(r.sunrise)}% ${pct(r.sunset)}%`, `var(--ckx-twi) ${pct(r.sunset)}% ${pct(b)}%`, `var(--ckx-night) ${pct(b)}% 100%`);
    }
    const nowP = Date.now() >= start && Date.now() < start + len ? h("i.ckx-now", { style: { left: pct(Date.now()) + "%" }, title: "Now" }) : null;
    return h("div.ckx-daybar-wrap", h("div.ckx-daybar", { style: { background: `linear-gradient(90deg, ${stops.join(", ")})` }, role: "img", "aria-label": "Daylight over the day" }, nowP),
      h("div.ckx-ticks", ["0", "6", "12", "18", "24"].map((x) => h("span", x))));
  }
  const isoParts = (d0) => { const d = new Date(d0); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; };
  const nowBox = h("div.kvs");
  const updNow = () => {
    const p = sunPosition(Date.now(), loc.lat, loc.lon);
    const dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
    nowBox.replaceChildren(kv("Sun now", `${p.altitude >= 0 ? "Up" : "Below the horizon"}: altitude ${p.altitude.toFixed(1)}°, direction ${p.azimuth.toFixed(0)}° ${dirs[Math.round(p.azimuth / 22.5) % 16]}`));
  };
  let month = h("div");
  function render() {
    head.replaceChildren(h("strong", loc.name), h("span.muted.small", ` ${loc.lat.toFixed(4)}, ${loc.lon.toFixed(4)} · ${loc.tz.replace(/_/g, " ")} (${C.offsetLabel(C.zoneOffset(loc.tz))})`));
    const d0 = day0(), r = sunTimes(d0, loc.lat, loc.lon), y = sunTimes(d0 - C.DAY, loc.lat, loc.lon);
    const diff = Math.round((r.dayLength - y.dayLength) / 1000);
    const noonMs = r.noon, moon = moonInfo(noonMs);
    out.replaceChildren(
      r.polar ? h("div.ckx-polar", r.polar === "day" ? "☀ The sun doesn't set on this day (midnight sun)." : "🌙 The sun doesn't rise on this day (polar night).") : null,
      h("div.ckx-sunbig",
        h("div", h("div.small.muted", "Sunrise"), h("div.ckx-sv", T(r.sunrise))),
        h("div", h("div.small.muted", "Sunset"), h("div.ckx-sv", T(r.sunset))),
        h("div", h("div.small.muted", "Day length"), h("div.ckx-sv.sm", durHM(r.dayLength)), h("div.small.muted", r.polar || !y.dayLength ? "" : `${diff >= 0 ? "+" : "−"}${Math.floor(Math.abs(diff) / 60)}m ${Math.abs(diff) % 60}s vs yesterday`))),
      dayBar(r, d0),
      kvList([
        kv("Solar noon", `${T(r.noon)} · sun ${r.noonAlt.toFixed(1)}° high`),
        kv("Civil twilight", `${T(r.civilDawn)} dawn · ${T(r.civilDusk)} dusk`),
        kv("Nautical twilight", `${T(r.nauticalDawn)} · ${T(r.nauticalDusk)}`),
        kv("Astronomical twilight", `${T(r.astroDawn)} · ${T(r.astroDusk)}`),
        kv("Golden hour", `morning ${span(r.sunrise ?? r.blueMorningEnd, r.goldenMorningEnd)} · evening ${span(r.goldenEveningStart, r.sunset ?? r.blueEveningStart)}`),
        kv("Blue hour", `morning ${span(r.blueMorningStart, r.blueMorningEnd)} · evening ${span(r.blueEveningStart, r.blueEveningEnd)}`),
      ]),
      nowBox,
      card(h("div.ckx-moon", h("div.ckx-moon-e", { "aria-hidden": "true" }, moon.emoji), h("div",
        h("h3", moon.name), h("div.small.muted", `${Math.round(moon.illum * 100)}% lit · ${moon.age.toFixed(1)} days old`),
        h("div.small", `Next full moon ${fmtD(moon.nextFull, loc.tz, { year: "numeric" })} ${fmtT(moon.nextFull, loc.tz)} · next new moon ${fmtD(moon.nextNew, loc.tz, { year: "numeric" })} ${fmtT(moon.nextNew, loc.tz)}`)))),
      month);
    updNow();
    renderMonth(d0);
  }
  function renderMonth(d0) {
    const d = new Date(d0), y = d.getUTCFullYear(), m = d.getUTCMonth(), n = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const rows = [["Day", "Sunrise", "Sunset", "Day length"]];
    for (let i = 1; i <= n; i++) { const r = sunTimes(Date.UTC(y, m, i), loc.lat, loc.lon); rows.push([fmtD(Date.UTC(y, m, i, 12), "UTC"), T(r.sunrise), T(r.sunset), durHM(r.dayLength)]); }
    const det = h("details.card", h("summary", `Whole month: ${new Date(d0).toLocaleDateString([], { month: "long", year: "numeric", timeZone: "UTC" })}`), table(rows, { cls: "ckx-mtbl" }));
    month.replaceWith(det); month = det;
  }
  const applyManual = () => {
    const la = parseFloat(latIn.value), lo = parseFloat(lonIn.value);
    if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180)) return err.show("Latitude must be −90 to 90 and longitude −180 to 180 (east is positive).");
    err.show(""); setLoc({ name: `${la.toFixed(3)}, ${lo.toFixed(3)}`, lat: la, lon: lo, tz: tzSel.value });
  };
  dateIn.oninput = render;
  ctx.every(30000, updNow);
  render();
  return h("div.stack.ckx-sun",
    card(head,
      picker({ placeholder: "Find a city", search: citySearch, onPick: (c) => setLoc({ name: c.name + ", " + c.country, lat: c.lat, lon: c.lon, tz: c.tz }) }),
      h("div.row.wrap", btn("myLocation", "Use my location", geo, "ghost sm"), field("Date", dateIn),
        btn("timer", "Today", () => { dateIn.value = today(); render(); }, "ghost sm")),
      h("details", h("summary", "Enter coordinates"), h("div.grid3", field("Latitude", latIn), field("Longitude (east +)", lonIn), field("Time zone", tzSel)), btn("check", "Use these", applyManual, "ghost sm"), err)),
    out,
    h("p.small.muted", "Calculated on your device with NOAA's solar equations (about a minute's accuracy; hills and buildings change what you see). Your location is never sent anywhere."));
}

/* ======================================================= calendar & week numbers */
export function calendar(ctx) {
  const now = new Date();
  const todayT = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  let o = ctx.pref("o", { mode: "month", start: 1, weeks: true, weekends: true });
  let year = now.getFullYear(), month = now.getMonth();
  const save = () => ctx.setPref("o", o);
  const view = h("div.ckx-cal");
  const title = h("h2.ckx-cal-title");
  const dayNames = (start) => Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2023, 0, 1 + ((start + i) % 7))).toLocaleDateString([], { weekday: "short", timeZone: "UTC" }));
  const monthName = (y, m, style = "long") => new Date(Date.UTC(y, m, 1)).toLocaleDateString([], { month: style, timeZone: "UTC" });
  const monthTable = (y, m, small) => {
    const g = C.monthGrid(y, m, o.start);
    return h("table.ckx-month" + (small ? ".small" : ""),
      small ? h("caption", monthName(y, m)) : null,
      h("thead", h("tr", o.weeks ? h("th.ckx-wk", { title: "ISO week" }, "Wk") : null, dayNames(o.start).map((d, i) => h("th" + (o.weekends && [0, 6].includes((o.start + i) % 7) ? ".we" : ""), small ? d.slice(0, 2) : d)))),
      h("tbody", g.map((w) => h("tr", o.weeks ? h("td.ckx-wk", String(w.week)) : null,
        w.cells.map((c) => h("td" + (c.inMonth ? "" : ".out") + (c.t === todayT ? ".today" : "") + (o.weekends && (c.wd === 0 || c.wd === 6) ? ".we" : ""), c.inMonth || !small ? String(c.day) : ""))))));
  };
  function render() {
    save();
    if (o.mode === "month") { title.textContent = `${monthName(year, month)} ${year}`; view.replaceChildren(h("div.ckx-cal-head", `${monthName(year, month)} ${year}`), monthTable(year, month, false)); }
    else { title.textContent = String(year); view.replaceChildren(h("div.ckx-cal-head", String(year)), h("div.ckx-year", Array.from({ length: 12 }, (_, m) => monthTable(year, m, true)))); }
  }
  const step = (d) => { if (o.mode === "year") year += d; else { month += d; if (month < 0) { month = 11; year--; } if (month > 11) { month = 0; year++; } } render(); };
  const print = () => {
    document.body.classList.add("ckx-printing");
    const done = () => { document.body.classList.remove("ckx-printing"); removeEventListener("afterprint", done); };
    addEventListener("afterprint", done);
    setTimeout(() => { try { window.print(); } catch {} setTimeout(done, 1000); }, 50);
  };
  ctx.cleanup(() => document.body.classList.remove("ckx-printing"));
  ctx.key("arrowleft", "Previous month / year", () => step(-1));
  ctx.key("arrowright", "Next month / year", () => step(1));
  // Week numbers.
  const w = C.isoWeek(todayT);
  const dIn = input({ type: "date", value: C.isoDate(todayT), "aria-label": "Date" });
  const dOut = h("div.kvs");
  const wy = num({ value: String(w.year), "aria-label": "Year" }), ww = num({ value: String(w.week), "aria-label": "Week" });
  const wOut = h("div.kvs");
  const dCalc = () => {
    if (!dIn.value) return;
    const t = C.toDay(dIn.value), iw = C.isoWeek(t);
    dOut.replaceChildren(kv("ISO week", `Week ${iw.week} of ${iw.year} (${C.isoWeekString(t)})`, { big: true }), kv("US week (Sunday start)", `Week ${C.usWeek(t)}`), kv("Day of the year", `${C.dayOfYear(t)} of ${C.dayOfYear(Date.UTC(new Date(t).getUTCFullYear(), 11, 31))}`));
  };
  const wCalc = () => {
    const y = parseInt(wy.value), k = parseInt(ww.value);
    if (!(y > 0 && y < 10000)) return wOut.replaceChildren(emptyNote("Type a year."));
    const n = C.weeksInYear(y);
    if (!(k >= 1 && k <= n)) return wOut.replaceChildren(emptyNote(`${y} has weeks 1 to ${n}.`));
    const r = C.isoWeekRange(y, k), f = (t) => new Date(t).toLocaleDateString([], { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" });
    wOut.replaceChildren(kv(`Week ${k}, ${y}`, `${f(r.start)} – ${f(r.end)}`, { big: true }), kv(`Weeks in ${y}`, String(n)));
  };
  dIn.oninput = dCalc; wy.oninput = ww.oninput = wCalc;
  dCalc(); wCalc(); render();
  return h("div.stack",
    h("div.row.wrap.ckx-cal-ctl",
      iconB("chevron", "Previous", () => step(-1), "ckx-prev"), title, iconB("chevron", "Next", () => step(1), "ckx-next"),
      btn("timer", "Today", () => { year = now.getFullYear(); month = now.getMonth(); render(); }, "ghost sm"),
      seg([["month", "Month"], ["year", "Year"]], o.mode, (v) => { o.mode = v; render(); }, "View")),
    h("div.row.wrap",
      select([[1, "Weeks start Monday"], [0, "Weeks start Sunday"], [6, "Weeks start Saturday"]], o.start, (v) => { o.start = Number(v); render(); }, { "aria-label": "First day of the week", style: "max-width:220px" }),
      toggle("Week numbers", o.weeks, (v) => { o.weeks = v; render(); }), toggle("Shade weekends", o.weekends, (v) => { o.weekends = v; render(); }),
      btn("download", "Print", print, "primary")),
    view,
    card(h("h3", "Week numbers"), h("div.ckx-weeknow", h("span.small.muted", "This week is"), h("strong", ` week ${w.week}`), h("span.small.muted", ` of ${w.year} (ISO 8601)`)),
      field("Date → week", dIn), dOut, h("div.grid2", field("Year", wy), field("ISO week", ww)), wOut,
      h("p.small.muted", "ISO weeks start on Monday; week 1 is the week with the year's first Thursday. US weeks start on Sunday and week 1 contains January 1.")));
}

/* ======================================================== HIIT interval timer */
const HIIT_PRESETS = [
  { name: "Tabata", warm: 60, work: 20, rest: 10, rounds: 8, sets: 1, setRest: 60, cool: 60 },
  { name: "30 / 30", warm: 120, work: 30, rest: 30, rounds: 10, sets: 1, setRest: 60, cool: 120 },
  { name: "EMOM 10", warm: 0, work: 60, rest: 0, rounds: 10, sets: 1, setRest: 0, cool: 0 },
  { name: "45 / 15 × 3", warm: 120, work: 45, rest: 15, rounds: 6, sets: 3, setRest: 90, cool: 120 },
];
const PHASE = { warm: ["Warm up", "#e0a100"], work: ["Work", "#d32f2f"], rest: ["Rest", "#1f9d6b"], setrest: ["Set break", "#2f6fed"], cool: ["Cool down", "#7a4dff"], done: ["Done", "#5b6b7f"] };
export async function hiit(ctx) {
  let cfg = ctx.pref("cfg", { ...HIIT_PRESETS[0] });
  let custom = await ctx.saved.get("hiitPresets", []);
  let voice = ctx.pref("voice", "speechSynthesis" in window), beeps = ctx.pref("beeps", true);
  let plan = C.hiitPlan(cfg), i = 0, endAt = null, left = plan[0]?.dur * 1000 || 0, lastSec = null;
  const ring = h("div.ckx-ring"), phaseEl = h("div.ckx-phase"), digitsEl = h("div.digits.ckx-hd"), infoEl = h("div.ckx-hinfo"), nextEl = h("div.small.muted"), totalEl = h("div.small.muted");
  const startBtn = btn("play", "Start", () => toggle_(), "primary lg-btn");
  const say = (t) => { if (!voice || !("speechSynthesis" in window)) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.rate = 1.05; speechSynthesis.speak(u); } catch {} };
  const beep = (f = 880, d = 0.12) => { if (!beeps) return; const c = audio(); if (!c) return; const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; o.type = "sine"; g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(0.5, c.currentTime + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + d); o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + d + 0.05); };
  const running = () => endAt != null;
  const remaining = () => (running() ? Math.max(0, endAt - Date.now()) : left);
  const cur = () => plan[i] || { kind: "done", dur: 0, round: 0, set: 0 };
  const announce = () => { const p = cur(); say(p.kind === "done" ? "Workout complete. Well done!" : p.kind === "work" ? (cfg.rounds > 1 ? `Work. Round ${p.round}` : "Work") : PHASE[p.kind][0]); };
  const go = (k, keepRunning) => {
    i = Math.max(0, Math.min(plan.length, k)); left = cur().dur * 1000; lastSec = null;
    endAt = keepRunning && i < plan.length ? Date.now() + left : null;
    if (i >= plan.length) { endAt = null; beep(660, 0.5); haptic("success"); }
    announce(); sync();
  };
  function toggle_() {
    audio();
    if (i >= plan.length) { go(0, true); return; }
    if (running()) { left = remaining(); endAt = null; say("Paused"); }
    else { endAt = Date.now() + left; if (left === cur().dur * 1000) announce(); }
    haptic("tap"); sync();
  }
  const reset = () => { plan = C.hiitPlan(cfg); endAt = null; i = 0; left = (plan[0]?.dur || 0) * 1000; lastSec = null; sync(); };
  function sync() {
    startBtn.replaceChildren(ic(running() ? "pause" : "play"), running() ? "Pause" : i >= plan.length ? "Again" : left < cur().dur * 1000 ? "Resume" : "Start");
    keepAwake(running(), "hiit");
    draw();
  }
  function draw() {
    const p = cur(), [name, col] = PHASE[p.kind], rem = remaining();
    ring.style.setProperty("--c", col);
    ring.style.setProperty("--p", p.dur ? String(1 - rem / (p.dur * 1000)) : "1");
    phaseEl.textContent = name;
    digitsEl.textContent = C.fmtSecs(Math.ceil(rem / 1000));
    infoEl.textContent = p.round ? `Round ${p.round}/${cfg.rounds}${cfg.sets > 1 ? ` · Set ${p.set}/${cfg.sets}` : ""}` : "";
    const nx = plan[i + 1];
    nextEl.textContent = nx ? `Next: ${PHASE[nx.kind][0]} ${C.fmtSecs(nx.dur)}` : i < plan.length ? "Last one!" : "";
    const tot = plan.slice(i + 1).reduce((a, x) => a + x.dur, 0) + Math.ceil(rem / 1000);
    totalEl.textContent = i < plan.length ? `${C.fmtSecs(tot)} left of ${C.fmtSecs(plan.reduce((a, x) => a + x.dur, 0))}` : "Workout complete 🎉";
  }
  ctx.every(100, () => {
    if (!running()) return;
    const rem = remaining(), s = Math.ceil(rem / 1000);
    if (s !== lastSec) { lastSec = s; if (s <= 3 && s >= 1 && cur().dur > 4) { beep(s === 1 ? 990 : 880); if (voice && cur().dur >= 10) say(String(s)); } }
    if (rem <= 0) { beep(1320, 0.3); haptic("warn"); go(i + 1, true); return; }
    draw();
  });
  ctx.cleanup(() => { keepAwake(false, "hiit"); try { speechSynthesis.cancel(); } catch {} });
  ctx.key(" ", "Start / pause", toggle_, { when: () => !document.activeElement?.closest?.("button") });
  ctx.key("arrowright", "Skip to the next interval", () => go(i + 1, running()));
  ctx.key("arrowleft", "Restart this interval", () => go(i, running()));
  ctx.key("r", "Reset", reset);
  // Settings.
  const fieldsBox = h("div.grid3.ckx-hcfg");
  const presetsBox = h("div.chips.wrap-chips");
  const renderCfg = () => {
    const f = (k, label, isCount) => { const el = input({ value: isCount ? String(cfg[k]) : C.fmtSecs(cfg[k]), "aria-label": label, inputmode: isCount ? "numeric" : "text" });
      el.onchange = () => { const v = isCount ? parseInt(el.value) : C.parseSecs(el.value); if (Number.isFinite(v) && v >= (isCount ? 1 : 0)) { cfg[k] = Math.min(v, isCount ? 99 : 5999); ctx.setPref("cfg", cfg); reset(); } el.value = isCount ? String(cfg[k]) : C.fmtSecs(cfg[k]); };
      return field(label, el); };
    fieldsBox.replaceChildren(f("warm", "Warm up"), f("work", "Work"), f("rest", "Rest"), f("rounds", "Rounds", true), f("sets", "Sets", true), f("setRest", "Rest between sets"), f("cool", "Cool down"));
    presetsBox.replaceChildren(...[...HIIT_PRESETS, ...custom].map((p, k) => h("button.chip", { type: "button", onclick: () => { cfg = { ...p }; ctx.setPref("cfg", cfg); renderCfg(); reset(); } }, p.name,
      k >= HIIT_PRESETS.length ? h("span.ckx-x", { role: "button", "aria-label": "Delete preset " + p.name, onclick: (e) => { e.stopPropagation(); custom = custom.filter((x) => x !== p); ctx.saved.set("hiitPresets", custom); renderCfg(); } }, " ×") : null)));
  };
  renderCfg(); reset();
  return h("div.stack.ckx-hiit",
    h("div.ckx-hface", ring, h("div.ckx-hcenter", phaseEl, digitsEl, infoEl)), nextEl, totalEl,
    h("div.row.ckx-hbtns", btn("prev", "Back", () => go(i, running()), "lg-btn"), startBtn, btn("next", "Skip", () => go(i + 1, running()), "lg-btn")),
    h("div.row.wrap", btn("delete", "Reset", reset, "ghost sm"), toggle("Voice cues", voice, (v) => { voice = v; ctx.setPref("voice", v); if (v && !("speechSynthesis" in window)) toast("This browser can't speak; beeps only."); }), toggle("Beeps", beeps, (v) => { beeps = v; ctx.setPref("beeps", v); })),
    card(h("h3", "Workout"), presetsBox, fieldsBox,
      btn("add", "Save as preset", async () => { const n = await promptDialog("Preset name", { value: "My workout" }); if (!n) return; custom.push({ ...cfg, name: n.trim().slice(0, 40) || "My workout" }); await ctx.saved.set("hiitPresets", custom); renderCfg(); toast("Preset saved on this device."); }, "ghost sm"),
      h("p.small.muted", "Times as 0:30, 45 or 1m 30s. The timer runs while FreeTools is open and keeps the screen awake. Space starts/pauses, → skips, ← restarts the interval.")));
}

/* ================================================================ chess clock */
const CHESS_PRESETS = [["1+0", 1, 0, "fischer"], ["3+2", 3, 2, "fischer"], ["5+0", 5, 0, "fischer"], ["10+0", 10, 0, "fischer"], ["15+10", 15, 10, "fischer"], ["30+0", 30, 0, "fischer"], ["5 d3", 5, 3, "delay"]];
export function chessclock(ctx) {
  let o = ctx.pref("o", { min: 5, inc: 0, mode: "fischer", sound: true });
  let left, active, turnStart, moves, flag, paused;
  const halves = [0, 1].map((k) => h("button.ckx-half.p" + k, { type: "button", "aria-label": `Player ${k + 1} clock: tap to end your turn`, onclick: () => press(k) }, h("div.ckx-ctime"), h("div.ckx-cmoves.small")));
  const pauseBtn = btn("pause", "Pause", () => togglePause(), "ghost");
  const status = h("div.small.muted.ckx-cstatus");
  const used = () => (active != null && !paused ? Date.now() - turnStart : 0);
  const shown = (k) => (k !== active ? left[k] : o.mode === "delay" ? left[k] - Math.max(0, used() - o.inc * 1000) : left[k] - used());
  const reset = () => { left = [o.min * 60000, o.min * 60000]; active = null; moves = [0, 0]; flag = null; paused = false; ctx.setPref("o", o); sync(); };
  function press(k) {
    if (flag != null) return;
    audio();
    if (active == null) { active = 1 - k; turnStart = Date.now(); paused = false; haptic("tap"); sync(); return; } // starting: the other side's clock runs
    if (k !== active || paused) return;
    const u = Date.now() - turnStart;
    left[k] = C.chessAfterMove(left[k], u, { mode: o.mode, inc: o.inc });
    moves[k]++; active = 1 - k; turnStart = Date.now();
    haptic("tap"); if (o.sound) clickSound(); sync();
  }
  const clickSound = () => { const c = audio(); if (!c) return; const os = c.createOscillator(), g = c.createGain(); os.type = "square"; os.frequency.value = 1800; g.gain.setValueAtTime(0.15, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.04); os.connect(g).connect(c.destination); os.start(); os.stop(c.currentTime + 0.05); };
  function togglePause() {
    if (active == null || flag != null) return;
    if (paused) { paused = false; turnStart = Date.now() - pausedUsed; } else { pausedUsed = Date.now() - turnStart; paused = true; }
    sync();
  }
  let pausedUsed = 0, modeSel;
  const fmt = (ms) => {
    ms = Math.max(0, ms);
    if (ms < 20000) return `${Math.floor(ms / 1000)}.${Math.floor((ms % 1000) / 100)}`;
    const s = Math.ceil(ms / 1000);
    return s >= 3600 ? `${Math.floor(s / 3600)}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}` : `${Math.floor(s / 60)}:${pad2(s % 60)}`;
  };
  function draw() {
    for (const k of [0, 1]) {
      let v = shown(k);
      if (paused && k === active) v = o.mode === "delay" ? left[k] - Math.max(0, pausedUsed - o.inc * 1000) : left[k] - pausedUsed;
      if (v <= 0 && flag == null && k === active && !paused) { flag = k; left[k] = 0; active = null; keepAwake(false, "chess"); haptic("error"); if (o.sound) playSound("beep"); sync(); return; }
      halves[k].firstChild.textContent = flag === k ? "0.0" : fmt(v);
      halves[k].classList.toggle("on", active === k && !paused);
      halves[k].classList.toggle("low", v < 10000 && v > 0);
      halves[k].classList.toggle("flag", flag === k);
    }
  }
  function sync() {
    for (const k of [0, 1]) halves[k].lastChild.textContent = `${moves[k]} move${moves[k] === 1 ? "" : "s"}${flag === k ? " · out of time" : ""}`;
    pauseBtn.replaceChildren(ic(paused ? "play" : "pause"), paused ? "Resume" : "Pause");
    pauseBtn.disabled = active == null;
    status.textContent = flag != null ? `Player ${flag + 1} ran out of time.` : active == null ? "Tap your clock to start your opponent's time." : paused ? "Paused" : "";
    keepAwake(active != null && !paused, "chess");
    draw();
  }
  ctx.raf(() => { if (active != null && !paused) draw(); });
  ctx.cleanup(() => keepAwake(false, "chess"));
  ctx.key(" ", "End the current turn", () => { if (active == null) press(1); else press(active); });
  ctx.key("enter", "End the current turn", () => { if (document.activeElement?.closest?.("button,a,input,select")) return; if (active == null) press(1); else press(active); });
  ctx.key("p", "Pause / resume", togglePause);
  const incLabel = () => (o.mode === "fischer" ? "Increment (s)" : o.mode === "none" ? "Increment (s)" : "Delay (s)");
  const minIn = num({ value: String(o.min), "aria-label": "Minutes each" }), incIn = num({ value: String(o.inc), "aria-label": "Increment or delay seconds" });
  const incField = field(incLabel(), incIn);
  const apply = () => { const m = parseFloat(minIn.value), s = parseFloat(incIn.value); if (m > 0 && m <= 600) o.min = m; if (s >= 0 && s <= 600) o.inc = s; reset(); };
  minIn.onchange = incIn.onchange = apply;
  reset();
  return h("div.stack.ckx-chesswrap",
    h("div.ckx-chess", halves[0], h("div.ckx-cbar", pauseBtn, btn("delete", "Reset", async () => { if (active == null || await confirmDialog("Reset the clock?", "", "Reset", true)) reset(); }, "ghost")), halves[1]),
    status,
    h("details.card", h("summary", "Time control"),
      h("div.chips.wrap-chips", CHESS_PRESETS.map(([l, m, s, md]) => h("button.chip", { type: "button", onclick: () => { o.min = m; o.inc = s; o.mode = md; minIn.value = String(m); incIn.value = String(s); modeSel.value = md; incField.firstChild.textContent = incLabel(); reset(); } }, l))),
      h("div.grid3", field("Minutes each", minIn), incField, field("Mode", (modeSel = select([["fischer", "Fischer increment"], ["bronstein", "Bronstein delay"], ["delay", "Simple (US) delay"], ["none", "No increment"]], o.mode, (v) => { o.mode = v; incField.firstChild.textContent = incLabel(); reset(); })))),
      toggle("Sounds", o.sound, (v) => { o.sound = v; ctx.setPref("o", o); }),
      h("p.small.muted", "Fischer adds time after each move. Bronstein gives back the time you used, up to the delay. Simple delay waits before your clock starts counting. Space or Enter ends the current turn; P pauses.")));
}

/* ================================================================== metronome */
const CLICKS = { click: "Click", wood: "Woodblock", beep: "Beep" };
export function metronome(ctx) {
  let o = ctx.pref("o", { bpm: 100, beats: 4, accent: true, sub: 1, sound: "click", vol: 0.8 });
  const save = () => ctx.setPref("o", o);
  let playing = false, timer = null, nextTime = 0, beat = 0, subI = 0, queue = [], taps = [];
  const bpmEl = h("div.digits.ckx-bpm"), nameEl = h("div.ckx-tname"), dots = h("div.ckx-dots");
  const playBtn = btn("play", "Start", () => toggle_(), "primary lg-btn");
  const slider = range(20, 300, 1, o.bpm, (v) => { o.bpm = v; save(); render(); }, "Tempo");
  function setBpm(v) { o.bpm = Math.max(20, Math.min(300, Math.round(v))); save(); slider.value = String(o.bpm); rangeFill(slider); render(); }
  const render = () => { bpmEl.textContent = String(o.bpm); nameEl.textContent = C.tempoName(o.bpm); dots.replaceChildren(...Array.from({ length: o.beats }, (_, k) => h("span.ckx-dot" + (k === 0 && o.accent ? ".acc" : "")))); };
  const tone = (c, t, level) => {
    const g = c.createGain(), osc = c.createOscillator();
    const v = o.vol * (level === 2 ? 1 : level === 1 ? 0.7 : 0.35);
    let f, dur, type;
    if (o.sound === "beep") { f = level === 2 ? 1320 : level === 1 ? 880 : 660; dur = 0.08; type = "sine"; }
    else if (o.sound === "wood") { f = level === 2 ? 1100 : level === 1 ? 800 : 600; dur = 0.05; type = "triangle"; }
    else { f = level === 2 ? 2000 : level === 1 ? 1400 : 1000; dur = 0.025; type = "square"; }
    osc.type = type; osc.frequency.setValueAtTime(f, t);
    if (o.sound === "wood") osc.frequency.exponentialRampToValueAtTime(f * 0.6, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.001, v * (type === "square" ? 0.35 : 0.8)), t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(c.destination); osc.start(t); osc.stop(t + dur + 0.02);
  };
  const schedule = () => {
    const c = audio();
    while (nextTime < c.currentTime + 0.12) {
      const level = subI === 0 ? (beat === 0 && o.accent ? 2 : 1) : 0;
      tone(c, nextTime, level);
      if (subI === 0) queue.push({ t: nextTime, beat });
      nextTime += 60 / o.bpm / o.sub;
      subI++;
      if (subI >= o.sub) { subI = 0; beat = (beat + 1) % o.beats; }
    }
  };
  function start() { const c = audio(); if (!c) return toast("This browser can't play sounds."); playing = true; beat = 0; subI = 0; nextTime = c.currentTime + 0.06; queue = []; schedule(); timer = setInterval(schedule, 25); sync(); }
  function stop() { playing = false; clearInterval(timer); timer = null; queue = []; dots.querySelectorAll(".on").forEach((d) => d.classList.remove("on")); sync(); }
  const toggle_ = () => (playing ? stop() : start());
  const sync = () => { playBtn.replaceChildren(ic(playing ? "stop" : "play"), playing ? "Stop" : "Start"); keepAwake(playing, "metronome"); };
  ctx.raf(() => {
    if (!playing || !queue.length) return;
    const c = audio(); let cur = null;
    while (queue.length && queue[0].t <= c.currentTime) cur = queue.shift();
    if (cur) [...dots.children].forEach((d, k) => d.classList.toggle("on", k === cur.beat));
  });
  ctx.cleanup(() => { clearInterval(timer); keepAwake(false, "metronome"); });
  const tap = () => { const n = performance.now(); if (taps.length && n - taps[taps.length - 1] > 2000) taps = []; taps.push(n); const b = C.tapBpm(taps); if (b) setBpm(b); haptic("tap"); };
  ctx.key(" ", "Start / stop", toggle_, { when: () => !document.activeElement?.closest?.("button") });
  ctx.key("arrowleft", "Slower", () => setBpm(o.bpm - 1)); ctx.key("arrowright", "Faster", () => setBpm(o.bpm + 1));
  ctx.key("shift+arrowleft", "Much slower", () => setBpm(o.bpm - 10)); ctx.key("shift+arrowright", "Much faster", () => setBpm(o.bpm + 10));
  ctx.key("t", "Tap tempo", tap);
  render(); sync();
  return h("div.stack.narrow.ckx-metro",
    h("div.ckx-mface", h("div.ckx-mrow", h("button.btn.ghost.lg-btn", { type: "button", "aria-label": "Slower", onclick: () => setBpm(o.bpm - 1) }, "−"), h("div", bpmEl, h("div.small.muted", "BPM"), nameEl), h("button.btn.ghost.lg-btn", { type: "button", "aria-label": "Faster", onclick: () => setBpm(o.bpm + 1) }, "+")), dots),
    slider,
    h("div.row.ckx-mbtns", playBtn, btn("music", "Tap tempo", tap, "lg-btn")),
    h("div.grid2",
      field("Beats per bar", select(Array.from({ length: 12 }, (_, k) => [k + 1, String(k + 1)]), o.beats, (v) => { o.beats = Number(v); beat = 0; save(); render(); })),
      field("Subdivision", select([[1, "None (quarters)"], [2, "Eighths"], [3, "Triplets"], [4, "Sixteenths"]], o.sub, (v) => { o.sub = Number(v); subI = 0; save(); })),
      field("Sound", select(Object.entries(CLICKS), o.sound, (v) => { o.sound = v; save(); })),
      field("Volume", range(0.1, 1, 0.05, o.vol, (v) => { o.vol = v; save(); }, "Volume"))),
    toggle("Accent the first beat", o.accent, (v) => { o.accent = v; save(); render(); }),
    h("div.chips.wrap-chips", [60, 80, 100, 120, 140, 160].map((b) => h("button.chip", { type: "button", onclick: () => setBpm(b) }, String(b)))),
    h("p.small.muted", "Space starts/stops, ←/→ change the tempo (Shift for ±10), T taps. ", h("a", { href: "../FreeMusic/" }, "More music tools in FreeMusic")));
}

/* =============================================================== tally counter */
const TALLY_COLORS = ["#2f6fed", "#d32f2f", "#1f9d6b", "#e0a100", "#7a4dff", "#00838f", "#c2185b", "#5b6b7f"];
export async function tally(ctx) {
  let items = await ctx.saved.get("tally", [{ id: "a", name: "Count", count: 0, step: 1, target: 0, color: TALLY_COLORS[0] }]);
  let sel = Math.min(ctx.pref("sel", 0), items.length - 1);
  const save = () => { ctx.saved.set("tally", items); ctx.setPref("sel", sel); };
  const list = h("div.ckx-tallies"), total = h("div.small.muted");
  const bump = (it, d) => { it.count = Math.round((it.count + d * (it.step || 1)) * 1000) / 1000; haptic(d > 0 ? "tap" : "select"); if (it.target && it.count === it.target) { haptic("success"); playSound("chime"); toast(`${it.name}: target reached!`); } save(); render(); };
  function render() {
    list.replaceChildren(...items.map((it, k) => {
      const pct = it.target ? Math.min(100, (it.count / it.target) * 100) : 0;
      return h("div.ckx-tally" + (k === sel ? ".sel" : ""), { style: { "--c": it.color }, onclick: (e) => { if (!e.target.closest("button,input")) { sel = k; save(); render(); } } },
        h("div.row.ckx-thead",
          h("button.linkish.ckx-tname2.grow.ellipsis", { type: "button", "aria-label": "Rename " + it.name, onclick: async () => { const n = await promptDialog("Counter name", { value: it.name }); if (n != null && n.trim()) { it.name = n.trim().slice(0, 40); save(); render(); } } }, it.name),
          iconB("chevron", "Move up", () => { if (k) { [items[k - 1], items[k]] = [items[k], items[k - 1]]; sel = k - 1; save(); render(); } }, "up"),
          iconB("tune", "Colour", () => { it.color = TALLY_COLORS[(TALLY_COLORS.indexOf(it.color) + 1) % TALLY_COLORS.length]; save(); render(); }),
          iconB("delete", "Delete " + it.name, async () => { if (items.length === 1) { it.count = 0; save(); render(); return; } if (await confirmDialog(`Delete "${it.name}"?`, "", "Delete", true)) { items.splice(k, 1); sel = Math.min(sel, items.length - 1); save(); render(); } })),
        h("div.ckx-tcount", { "aria-live": "polite" }, String(it.count)),
        it.target ? h("div.ckx-tprog", h("span", { style: { width: pct + "%" } }), h("small", `${it.count} / ${it.target}`)) : null,
        h("div.ckx-tbtns",
          h("button.btn.ckx-tminus", { type: "button", "aria-label": `${it.name} minus ${it.step}`, onclick: () => bump(it, -1) }, "−"),
          h("button.btn.primary.ckx-tplus", { type: "button", "aria-label": `${it.name} plus ${it.step}`, onclick: () => bump(it, 1) }, "+")),
        h("div.row.wrap.small.ckx-topts",
          h("label", "Step ", input({ value: String(it.step), inputmode: "decimal", class: "input ckx-tin", "aria-label": "Step", onchange: (e) => { const v = parseFloat(e.target.value); if (v > 0) { it.step = v; save(); } render(); } })),
          h("label", "Target ", input({ value: it.target ? String(it.target) : "", placeholder: "none", inputmode: "decimal", class: "input ckx-tin", "aria-label": "Target", onchange: (e) => { const v = parseFloat(e.target.value); it.target = v > 0 ? v : 0; save(); render(); } })),
          h("button.linkish", { type: "button", onclick: async () => { if (await confirmDialog(`Reset "${it.name}" to 0?`, "", "Reset", true)) { it.count = 0; save(); render(); } } }, "Reset")));
    }));
    total.textContent = items.length > 1 ? `Total across counters: ${Math.round(items.reduce((a, x) => a + x.count, 0) * 1000) / 1000}` : "";
  }
  const cur = () => items[sel];
  ctx.key("+", "Count up", () => bump(cur(), 1)); ctx.key("=", "Count up", () => bump(cur(), 1));
  ctx.key(" ", "Count up", () => bump(cur(), 1), { when: () => !document.activeElement?.closest?.("button") });
  ctx.key("-", "Count down", () => bump(cur(), -1));
  ctx.key("arrowup", "Previous counter", () => { sel = Math.max(0, sel - 1); save(); render(); });
  ctx.key("arrowdown", "Next counter", () => { sel = Math.min(items.length - 1, sel + 1); save(); render(); });
  render();
  return h("div.stack.ckx-tallywrap", list, total,
    h("div.row.wrap", btn("add", "Add counter", () => { items.push({ id: Date.now().toString(36), name: `Counter ${items.length + 1}`, count: 0, step: 1, target: 0, color: TALLY_COLORS[items.length % TALLY_COLORS.length] }); sel = items.length - 1; save(); render(); }, "ghost"),
      btn("check", "Copy counts", () => copyText(items.map((x) => `${x.name}: ${x.count}`).join("\n")), "ghost sm")),
    h("p.small.muted", "Keys: + or Space counts up, − counts down, ↑/↓ choose the counter. Counts are saved on this device."));
}
