// Calendar (month grid with a photo per day + a year heat map), Insights
// (what, when, with which camera and lens - digiKam / Lightroom style
// statistics), and two metadata fixers: shift dates (wrong camera clock /
// time zone) and set or remove a location on a small OpenStreetMap picker.
// Everything is computed on this device from the library records.
import { h, icon, iconBtn, clear, toast, dialog, fmt, device, clamp } from "../core/core.js";
import { onWhile, store } from "./store.js";
import { allItems, placeKey, placeLabel, setTakenMany, setLocation } from "./library.js";
import { thumbImg, emptyState, btn, go, fmtDateTime } from "./ui.js";
import { openViewer } from "./viewer.js";
import { libraryInsights, monthGrid, countsByDay, heatLevel, dayKeyOf, shiftPlan, parseLatLon } from "./stats.js";

const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString(undefined, { month: "long" }));
const MON_SHORT = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString(undefined, { month: "short" }));
const weekStart = () => { try { const w = new Intl.Locale(navigator.language).weekInfo || new Intl.Locale(navigator.language).getWeekInfo?.(); return w ? w.firstDay % 7 : 1; } catch { return 1; } };
const bestOf = (list) => list.slice().sort((a, b) => (b.fav ? 4 : 0) + (b.rating || 0) + (b.flag === "pick" ? 3 : 0) - ((a.fav ? 4 : 0) + (a.rating || 0) + (a.flag === "pick" ? 3 : 0)) || a.taken - b.taken)[0];

/* --------------------------------------------------------------- calendar */

export function calendarPage(q = {}) {
  const page = h("div.page.cal-page");
  const items = () => allItems();
  let y, m;
  const latest = () => { const l = items(); const t = l.reduce((a, i) => Math.max(a, i.taken || 0), 0); return t ? new Date(t) : new Date(); };
  const fromQ = /^(\d{4})-(\d{1,2})$/.exec(q.m || "");
  if (fromQ) { y = +fromQ[1]; m = +fromQ[2] - 1; } else { const d = latest(); y = d.getFullYear(); m = d.getMonth(); }
  const ws = weekStart();
  const render = () => {
    const list = items();
    clear(page);
    page.append(h("div.page-head", h("h1", "Calendar"), h("span.muted.small", list.length ? `${fmt.num(list.length)} photos and videos` : "")));
    if (!list.length) { page.append(emptyState("calendar", "Nothing to show yet", "Add photos and they appear on the days they were taken.")); return; }
    const byDay = countsByDay(list);
    const step = (d) => { m += d; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } history.replaceState(null, "", `#/calendar?m=${y}-${m + 1}`); render(); };
    const years = [...new Set(list.map((i) => new Date(i.taken).getFullYear()))].sort((a, b) => b - a);
    const ysel = h("select.input.cal-year", { "aria-label": "Year", onchange: () => { y = +ysel.value; render(); } }, (years.includes(y) ? years : [y, ...years]).map((v) => h("option", { value: v, selected: v === y }, String(v))));
    const monthCount = list.filter((i) => { const d = new Date(i.taken); return d.getFullYear() === y && d.getMonth() === m; }).length;
    page.append(h("div.cal-head",
      iconBtn("back", "Previous month", () => step(-1)),
      h("h2.cal-title", `${MONTHS[m]} ${y}`),
      iconBtn("chevron", "Next month", () => step(1), "cal-next"),
      h("span.grow"), h("span.muted.small", monthCount ? `${monthCount} this month` : "No photos this month"),
      ysel, btn("history", "Latest", () => { const d = latest(); y = d.getFullYear(); m = d.getMonth(); render(); }, "ghost sm")));
    const grid = h("div.cal-grid", { role: "grid", "aria-label": `${MONTHS[m]} ${y}` });
    for (let i = 0; i < 7; i++) grid.append(h("div.cal-dow", new Date(2023, 0, 1 + ((ws + i) % 7)).toLocaleDateString(undefined, { weekday: "short" })));
    const today = dayKeyOf(Date.now());
    for (const week of monthGrid(y, m, ws)) for (const c of week) {
      const got = byDay.get(c.key) || [];
      const cell = h(got.length ? "button.cal-day.has" : "div.cal-day", { type: got.length ? "button" : undefined, class: (c.inMonth ? "" : "out ") + (c.key === today ? "today" : ""), "aria-label": `${c.d} ${MONTHS[c.m]}${got.length ? ", " + got.length + " items" : ""}`,
        onclick: got.length ? () => { const l = got.slice().sort((a, b) => a.taken - b.taken); openViewer(l, 0); } : undefined },
        got.length ? thumbImg(bestOf(got)) : null, h("span.cal-num", String(c.d)), got.length > 1 ? h("span.cal-count", String(got.length)) : null);
      grid.append(cell);
    }
    page.append(grid);
    // Year heat map: one square per day, darker = more photos. Click a day to open it.
    const yearDays = [...byDay.entries()].filter(([k]) => k.startsWith(y + "-"));
    const max = yearDays.reduce((a, [, l]) => Math.max(a, l.length), 0);
    const heat = h("div.cal-heat", { role: "img", "aria-label": `Photos per day in ${y}` });
    const jan1 = new Date(y, 0, 1), lead = (jan1.getDay() - ws + 7) % 7;
    for (let i = 0; i < lead; i++) heat.append(h("i.cal-hd.pad"));
    for (let d = new Date(y, 0, 1); d.getFullYear() === y; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      const k = dayKeyOf(d.getTime()), l = byDay.get(k) || [];
      const mm = d.getMonth();
      heat.append(h("i.cal-hd", { class: "l" + heatLevel(l.length, max) + (mm === m ? " cur" : ""), title: `${d.toLocaleDateString()}: ${l.length}`, onclick: l.length ? () => { if (mm !== m) { m = mm; render(); } else openViewer(l.slice().sort((a, b) => a.taken - b.taken), 0); } : () => { m = mm; render(); } }));
    }
    page.append(h("div.section", h("h3", `${y} at a glance`), h("div.cal-heat-wrap", h("div.cal-heat-months", MON_SHORT.map((s, i) => h("button.cal-hm" + (i === m ? ".on" : ""), { type: "button", onclick: () => { m = i; render(); } }, s))), heat),
      h("p.small.muted", `${yearDays.length} days with photos in ${y}.`)));
  };
  render();
  onWhile(page, "library", () => render());
  return page;
}

/* --------------------------------------------------------------- insights */

function bars(rows, { onPick, label = (k) => String(k), max = null } = {}) {
  const mx = max || Math.max(1, ...rows.map(([, n]) => n));
  return h("div.ins-bars", rows.map(([k, n]) => h(onPick ? "button.ins-bar" : "div.ins-bar", { type: onPick ? "button" : undefined, onclick: onPick ? () => onPick(k) : undefined, "aria-label": `${label(k)}: ${n}` },
    h("span.ins-k.ellipsis", label(k)), h("span.ins-track", h("i", { style: { width: Math.max(2, (n / mx) * 100) + "%" } })), h("span.ins-n", fmt.num(n)))));
}
function columns(values, labels, { onPick } = {}) {
  const mx = Math.max(1, ...values);
  return h("div.ins-cols", values.map((n, i) => h(onPick ? "button.ins-col" : "div.ins-col", { type: onPick ? "button" : undefined, title: `${labels[i]}: ${n}`, "aria-label": `${labels[i]}: ${n}`, onclick: onPick ? () => onPick(i) : undefined },
    h("i", { style: { height: Math.max(n ? 3 : 0, (n / mx) * 100) + "%" } }), h("span", labels[i]))));
}
export function insightsPage() {
  const page = h("div.page.ins-page");
  const render = () => {
    clear(page);
    const list = allItems();
    page.append(h("div.page-head", h("h1", "Insights"), h("span.muted.small", "Worked out on this device")));
    if (!list.length) { page.append(emptyState("insights", "No photos yet", "Add some photos to see when, where and how you take them.")); return; }
    const s = libraryInsights(list, { placeOf: (it) => placeKey(it.gps) });
    const tile = (n, l, sub, href) => h(href ? "a.ins-tile" : "div.ins-tile", href ? { href } : {}, h("strong", n), h("span", l), sub ? h("span.small.muted", sub) : null);
    const search = (q) => go("#/search?q=" + encodeURIComponent(q));
    const span = s.first && s.last ? `${new Date(s.first).getFullYear()}–${new Date(s.last).getFullYear()}` : "";
    page.append(h("div.ins-tiles",
      tile(fmt.num(s.photos), "photos", span, "#/"),
      tile(fmt.num(s.videos), "videos", s.videoSecs ? fmt.duration(s.videoSecs) : "", "#/album/smart%3Avideos"),
      tile(fmt.bytes(s.bytes), "in total", `${fmt.bytes(s.total ? s.bytes / s.total : 0)} average`, "#/library"),
      tile(fmt.num(s.favs), "favourites", "", "#/album/smart%3Afavourites"),
      tile(fmt.num(s.withGps), "with a location", s.total ? Math.round((s.withGps / s.total) * 100) + "%" : "", "#/map"),
      tile(fmt.num(s.edited), "edited", ""),
      tile(fmt.num(s.activeDays), "days with photos", s.busiestDay && s.busiestDay.count > 1 ? `Busiest: ${new Date(s.busiestDay.day + "T12:00").toLocaleDateString()} (${s.busiestDay.count})` : "", s.busiestDay ? "#/calendar?m=" + s.busiestDay.day.slice(0, 7) : "#/calendar")));
    const card = (title, body, sub) => h("section.ins-card", h("h3", title), sub ? h("p.small.muted", sub) : null, body);
    const cards = h("div.ins-cards");
    cards.append(card("Photos per year", columns(s.years.map(([, n]) => n), s.years.map(([y]) => String(y)), { onPick: (i) => search(String(s.years[i][0])) })));
    cards.append(card("Month of the year", columns(s.byMonth, MON_SHORT, { onPick: (i) => search(MONTHS[i]) })));
    const wsd = weekStart();
    const wd = Array.from({ length: 7 }, (_, i) => (wsd + i) % 7);
    cards.append(card("Day of the week", columns(wd.map((d) => s.byWeekday[d]), wd.map((d) => new Date(2023, 0, 1 + d).toLocaleDateString(undefined, { weekday: "short" })))));
    if (s.byHour.some(Boolean)) cards.append(card("Time of day", columns(s.byHour, s.byHour.map((_, i) => (i % 6 === 0 ? String(i) : ""))), "From camera clocks"));
    if (s.cameras.length) cards.append(card("Cameras", bars(s.cameras, { onPick: (k) => search(k) })));
    if (s.lenses.length) cards.append(card("Lenses", bars(s.lenses)));
    if (s.focal.length) cards.append(card("Focal lengths", bars(s.focal), "35 mm equivalent where the camera records it"));
    if (s.aperture.length) cards.append(card("Apertures", bars(s.aperture)));
    if (s.iso.length) cards.append(card("ISO", bars(s.iso)));
    if (s.places.length) cards.append(card("Top places", bars(s.places, { label: (k) => placeLabel(k), onPick: () => go("#/map") }), "Rounded to about 10 km"));
    if (s.screenshots) cards.append(card("Screenshots", h("p", h("a", { href: "#/album/smart%3Ascreenshots" }, `${fmt.num(s.screenshots)} screenshots`), " - a quick place to free up space.")));
    page.append(cards);
  };
  render();
  onWhile(page, "library", () => render());
  return page;
}

/* ------------------------------------------------------------ date shift */

export async function shiftDatesDialog(items) {
  const list = items.filter((i) => i.taken > 0).sort((a, b) => a.taken - b.taken);
  if (!list.length) { toast("Select photos first."); return; }
  const first = list[0];
  const local = (ms) => { const d = new Date(ms); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  const mode = { v: "offset" };
  const num = (label, v = 0) => h("label.field.ins-num", h("span.small.muted", label), h("input.input", { type: "number", value: String(v), step: "1", "aria-label": label }));
  const D = num("Days"), H = num("Hours"), M = num("Minutes");
  const at = h("input.input", { type: "datetime-local", value: local(first.taken), "aria-label": "New date and time of the first photo" });
  const preview = h("p.small.muted");
  const delta = () => {
    if (mode.v === "set") { const t = new Date(at.value).getTime(); return isFinite(t) ? { minutes: Math.round((t - first.taken) / 60000) } : { minutes: 0 }; }
    return { days: +D.querySelector("input").value || 0, hours: +H.querySelector("input").value || 0, minutes: +M.querySelector("input").value || 0 };
  };
  const upd = () => { const p = shiftPlan([first], delta())[0]; preview.textContent = `${list.length} item${list.length === 1 ? "" : "s"}. First: ${fmtDateTime(p.from)} → ${fmtDateTime(p.to)}`; };
  for (const el of [D, H, M]) el.querySelector("input").addEventListener("input", upd);
  at.addEventListener("input", upd);
  const offRow = h("div.row.wrap", D, H, M), setRow = h("label.field", { hidden: true }, h("span.small.muted", "The first photo was really taken at"), at);
  const tabs = h("div.chips", [["offset", "Shift by"], ["set", "Set first photo's time"]].map(([v, l]) => h("button.chip" + (v === "offset" ? ".on" : ""), { type: "button", onclick: (e) => { mode.v = v; for (const b of tabs.children) b.classList.toggle("on", b === e.currentTarget); offRow.hidden = v !== "offset"; setRow.hidden = v !== "set"; upd(); } }, l)));
  upd();
  const ok = await dialog({ title: "Shift date & time", body: h("div.stack", h("p.small.muted", "For a camera with the wrong clock or time zone. Every selected item moves by the same amount, so their order stays. Only FreePhotos' dates change; the files stay as they are."), tabs, offRow, setRow, preview),
    actions: [{ label: "Cancel", value: false }, { label: "Shift", primary: true, value: true }] });
  if (!ok) return;
  const plan = shiftPlan(list, delta());
  if (!plan.length || plan[0].from === plan[0].to) return;
  const n = await setTakenMany(plan);
  toast(`Shifted ${n}.`, { action: "Undo", onAction: () => setTakenMany(plan.map((p) => ({ id: p.id, to: p.from }))), ms: 7000 });
}

/* -------------------------------------------------------- location picker */

const TILE = 256;
const lon2x = (lon, z) => ((lon + 180) / 360) * TILE * 2 ** z;
const lat2y = (lat, z) => { const r = (clamp(lat, -85, 85) * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * TILE * 2 ** z; };
const x2lon = (x, z) => (x / (TILE * 2 ** z)) * 360 - 180;
const y2lat = (y, z) => { const n = Math.PI - (2 * Math.PI * y) / (TILE * 2 ** z); return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); };
export async function locationDialog(items) {
  if (!items.length) { toast("Select photos first."); return; }
  const known = items.find((i) => i.gps && isFinite(i.gps.lat)) || allItems().filter((i) => i.gps && isFinite(i.gps.lat)).sort((a, b) => Math.abs(a.taken - items[0].taken) - Math.abs(b.taken - items[0].taken))[0];
  let z = known ? 12 : 3, cx = lon2x(known ? known.gps.lon : 10, z), cy = lat2y(known ? known.gps.lat : 30, z);
  const W = () => view.clientWidth || 320, H = () => view.clientHeight || 260;
  const tiles = h("div.map-tiles");
  const coord = h("input.input", { placeholder: "Latitude, longitude", "aria-label": "Latitude, longitude", onchange: () => { const p = parseLatLon(coord.value); if (p) { z = Math.max(z, 12); cx = lon2x(p.lon, z); cy = lat2y(p.lat, z); paint(); } else toast("Type it like 48.8584, 2.2945"); } });
  const view = h("div.map-view.loc-view", { tabindex: "0", dataset: { nav: "off" }, "aria-label": "Map. Drag to move the pin's place, plus and minus to zoom." }, tiles, h("span.loc-pin", { html: icon("place") }),
    h("div.map-ctl", iconBtn("add", "Zoom in", () => zoom(1)), iconBtn("remove", "Zoom out", () => zoom(-1))),
    h("a.map-attr", { href: "https://www.openstreetmap.org/copyright", target: "_blank", rel: "noopener" }, "© OpenStreetMap contributors"));
  const here = () => ({ lat: Math.round(y2lat(cy, z) * 1e6) / 1e6, lon: Math.round((((x2lon(cx, z) + 540) % 360) - 180) * 1e6) / 1e6 });
  function paint() {
    const n = 2 ** z; cy = clamp(cy, 0, TILE * n);
    const left = cx - W() / 2, top = cy - H() / 2;
    clear(tiles);
    for (let ty = Math.max(0, Math.floor(top / TILE)); ty <= Math.min(n - 1, Math.floor((top + H()) / TILE)); ty++) for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + W()) / TILE); tx++) {
      const x = ((tx % n) + n) % n;
      tiles.append(h("img", { src: `https://tile.openstreetmap.org/${z}/${x}/${ty}.png`, alt: "", draggable: "false", referrerpolicy: "no-referrer", style: { transform: `translate(${tx * TILE - left}px,${ty * TILE - top}px)` }, onerror: (e) => { e.currentTarget.style.visibility = "hidden"; } }));
    }
    const p = here(); coord.value = `${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}`;
  }
  const zoom = (d) => { const nz = clamp(z + d, 2, 18); const k = 2 ** (nz - z); cx *= k; cy *= k; z = nz; paint(); };
  let last = null;
  view.addEventListener("pointerdown", (e) => { if (e.target.closest(".map-ctl,.map-attr")) return; view.setPointerCapture(e.pointerId); last = [e.clientX, e.clientY]; });
  view.addEventListener("pointermove", (e) => { if (!last) return; cx -= e.clientX - last[0]; cy -= e.clientY - last[1]; last = [e.clientX, e.clientY]; paint(); });
  view.addEventListener("pointerup", () => { last = null; });
  view.addEventListener("wheel", (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1 : -1); }, { passive: false });
  view.addEventListener("keydown", (e) => { const s = 60; const k = e.key; if (k === "ArrowLeft") cx -= s; else if (k === "ArrowRight") cx += s; else if (k === "ArrowUp") cy -= s; else if (k === "ArrowDown") cy += s; else if (k === "+" || k === "=") return zoom(1); else if (k === "-") return zoom(-1); else return; e.preventDefault(); e.stopPropagation(); paint(); });
  const hasAny = items.some((i) => i.gps);
  const res = await dialog({ title: items.length === 1 ? "Set location" : `Set location of ${items.length} items`, wide: true,
    body: h("div.stack", h("p.small.muted", "Move the map so the pin is where the photo was taken. Only map tiles are loaded; the location is saved in FreePhotos on this device (the original file isn't changed)."), view, coord),
    onOpen: () => setTimeout(() => { paint(); if (device.form === "tv") view.focus(); }, 40),
    actions: [{ label: "Cancel", value: null }, hasAny ? { label: "Remove location", value: "remove" } : null, { label: "Set location", primary: true, value: "set" }].filter(Boolean) });
  if (res === "set") { const p = here(); const before = items.map((i) => [i.id, i.gps]); await setLocation(items.map((i) => i.id), p); toast(`Location set for ${items.length}.`, { action: "Undo", onAction: () => Promise.all(before.map(([id, g]) => setLocation([id], g))) }); }
  else if (res === "remove") { const before = items.map((i) => [i.id, i.gps]); await setLocation(items.map((i) => i.id), null); toast("Location removed from FreePhotos.", { action: "Undo", onAction: () => Promise.all(before.map(([id, g]) => setLocation([id], g))) }); }
}
void store;
