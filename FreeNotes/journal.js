// Journal (Day One style), on top of daily notes: a calendar + entries list,
// today's writing prompt, mood, weather, place and photos for an entry,
// streaks, a year in review and a map of the places you wrote from.
//
// Privacy: nothing leaves the device unless you ask. Weather is fetched from
// Open-Meteo (free, no key) only when you press "Weather"; your location is
// read only when you press "Use my location" (the browser asks first) and is
// stored on the entry on this device. Map pictures come from
// tile.openstreetmap.org only when you open the Map tab.
import { h, toast, dialog, fetchJSON, settings, pickFiles, haptic, debounce } from "../core/core.js";
import { cleanIf } from "../core/clean.js";
import { state, prefs, saveNote, saveMeta, liveNotes, putFile, fileURL } from "./store.js";
import { stripMarkdown, previewText } from "./md.js";
import { todayYmd, addDays, addMonths, startOfMonth, startOfWeek, parseYmd, monthTitle, fmtDate, relDay } from "./dates.js";
import { ibtn, btn, go, emptyState, snippet, plural } from "./ui.js";
import { openDaily, ensureDaily } from "./views.js";
import { MOODS } from "./habits.js";
import { PROMPTS, promptFor, weatherInfo, weatherText, weatherUrl, parseWeather, streaks, photosIn, yearStats, fitView, tilesFor, lon2x, lat2y } from "./journalcore.js";

const MONTHS = [...Array(12)].map((_, i) => new Date(2020, i, 1).toLocaleDateString(undefined, { month: "short" }));
const entriesMap = () => new Map(liveNotes().filter((n) => n.daily).map((n) => [n.daily, n]));

export function journalPage(params, query) {
  if (params.date) { openDaily(params.date); return h("div.page"); }
  const view = ["entries", "year", "map", "prompts"].includes(query.view) ? query.view : "entries";
  const tab = (id, label) => h("a.chip", { href: "#/journal" + (id === "entries" ? "" : "?view=" + id), class: view === id ? "on" : "", "aria-current": view === id ? "page" : null }, label);
  const content = view === "year" ? yearView(+query.y || +todayYmd().slice(0, 4)) : view === "map" ? mapView() : view === "prompts" ? promptsView() : entriesView(query);
  return h("div.page.journal-page",
    h("div.page-head", h("h1", "Journal"), h("span.grow"), btn("book", "Today's entry", () => openDaily(), "primary")),
    h("nav.chips.journal-tabs", { "aria-label": "Journal views" }, tab("entries", "Entries"), tab("year", "Year in review"), tab("map", "Map"), tab("prompts", "Prompts")),
    content);
}

/* ---------------------------------------------------------------- entries */
function entriesView(query) {
  const month = query.m ? query.m + "-01" : startOfMonth(todayYmd());
  const entries = entriesMap();
  const ws = prefs.get("weekStart", 1);
  const gs = startOfWeek(month, ws);
  const today = todayYmd();
  const moods = state.moods || {};
  const cal = h("div.jcal", { role: "grid", "aria-label": monthTitle(month) },
    [...Array(7)].map((_, i) => h("div.dow", parseYmd(addDays(gs, i)).toLocaleDateString(undefined, { weekday: "narrow" }))),
    [...Array(42)].map((_, i) => {
      const d = addDays(gs, i);
      const has = entries.has(d);
      const m = moods[d] && moods[d].m;
      return h("button.jday", { type: "button", class: (d.slice(0, 7) !== month.slice(0, 7) ? "other " : "") + (d === today ? "today " : "") + (has ? "has " : "") + (m ? "mood" + m : ""),
        "aria-label": fmtDate(d, { weekday: "long", month: "long", day: "numeric" }) + (has ? " — has an entry" : "") + (m ? " — mood " + MOODS[m - 1][1] : ""), onclick: () => openDaily(d) }, String(parseYmd(d).getDate()));
    }));
  const list = [...entries.values()].sort((a, b) => b.daily.localeCompare(a.daily));
  const st = streaks([...entries.keys()], today);
  return h("div.journal-grid",
    h("div.stack",
      todayCard(entries.get(today)),
      swipeMonths(month, h("section.card.jcal-card",
        h("div.row", ibtn("chevron", "Previous month", () => go("#/journal?m=" + addMonths(month, -1).slice(0, 7)), "flip"), h("h2.grow.center", monthTitle(month)), ibtn("chevron", "Next month", () => go("#/journal?m=" + addMonths(month, 1).slice(0, 7)))),
        cal,
        h("p.small.muted", st.current ? `🔥 ${plural(st.current, "day")} in a row. ` : "", st.best > 1 ? `Best streak: ${plural(st.best, "day")}. ` : "", `${plural(list.length, "entry", "entries")} in total.`)))),
    h("section.journal-list",
      list.length ? h("div.list", list.slice(0, 150).map(entryRow)) :
        emptyState("book", "Start your journal", "One note per day, made from the Journal template. Pick any day on the calendar.", btn("book", "Write today's entry", () => openDaily(), "primary"))));
}
// Phones: swipe the calendar left / right for the next / previous month.
function swipeMonths(month, el) {
  let x0 = null, y0 = 0;
  el.addEventListener("touchstart", (e) => { if (e.touches.length === 1) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } }, { passive: true });
  el.addEventListener("touchend", (e) => {
    if (x0 == null) return;
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go("#/journal?m=" + addMonths(month, dx < 0 ? 1 : -1).slice(0, 7));
  }, { passive: true });
  return el;
}
function metaChips(n) {
  const m = (state.moods || {})[n.daily];
  const j = n.jmeta || {};
  const chips = [];
  if (m && m.m) chips.push(h("span.jchip", { title: "Mood: " + MOODS[m.m - 1][1] }, MOODS[m.m - 1][0]));
  if (j.weather && j.weather.code != null) chips.push(h("span.jchip", { title: weatherInfo(j.weather.code)[1] }, weatherText(j.weather)));
  if (j.place && j.place.lat != null) chips.push(h("span.jchip", { title: `${(+j.place.lat).toFixed(3)}, ${(+j.place.lon).toFixed(3)}` }, "📍 " + (j.place.name || "Pinned place")));
  const ph = n.locked ? 0 : photosIn(n.body).length;
  if (ph) chips.push(h("span.jchip", "🖼 " + ph));
  return chips;
}
function entryRow(n) {
  const thumb = h("span.jthumb", { "aria-hidden": "true" });
  const first = !n.locked && photosIn(n.body)[0];
  if (first) fileURL(first).then((f) => { if (f && /^image\//.test(f.type || "image/")) thumb.style.backgroundImage = `url("${f.url}")`; else thumb.remove(); }); else thumb.remove();
  const chips = metaChips(n);
  return h("a.item.jentry", { href: "#/note/" + n.id },
    h("div.jdate", h("b", String(parseYmd(n.daily).getDate())), h("span.small", parseYmd(n.daily).toLocaleDateString(undefined, { month: "short" }))),
    h("div.meta", h("div.title", relDay(n.daily) === fmtDate(n.daily, { month: "short", day: "numeric" }) ? fmtDate(n.daily, { weekday: "long", month: "long", day: "numeric", year: n.daily.slice(0, 4) === todayYmd().slice(0, 4) ? undefined : "numeric" }) : relDay(n.daily)),
      h("div.sub", n.locked ? "Locked" : snippet(previewText(n.body), "", 110)),
      chips.length ? h("div.jchips", chips) : null),
    first ? thumb : null);
}

// Today: prompt, mood and quick "add weather / place / photo".
function todayCard(entry) {
  const today = todayYmd();
  let off = 0;
  const promptEl = h("p.jprompt", promptFor(today));
  const cur = (state.moods || {})[today];
  const setMood = async (m) => {
    const was = (state.moods || {})[today] || {};
    state.moods = { ...state.moods, [today]: { ...was, m: was.m === m ? 0 : m, updated: Date.now() } };
    if (!state.moods[today].m && !state.moods[today].note) { const x = { ...state.moods }; delete x[today]; state.moods = x; }
    await saveMeta("moods");
    haptic("select");
    rerender();
  };
  return h("section.card.jtoday", { "aria-label": "Today" },
    h("div.row", h("b.grow", "Today's prompt"), ibtn("shuffle", "Another prompt", () => { off++; promptEl.textContent = promptFor(today, off); })),
    promptEl,
    h("div.row.wrap", btn("edit", "Write about it", () => writePrompt(promptEl.textContent), "ghost sm")),
    h("div.mood-pick.jmood", { role: "radiogroup", "aria-label": "Today's mood" }, MOODS.map(([e, l], i) => h("button.mood-btn", { type: "button", role: "radio", "aria-checked": String(cur?.m === i + 1), class: cur?.m === i + 1 ? "on" : "", title: l, "aria-label": l, onclick: () => setMood(i + 1) }, e))),
    entry ? h("div.jchips", metaChips(entry)) : null,
    h("div.row.wrap.jquick",
      btn("cloud", "Weather", () => addWeather(today), "ghost sm"),
      btn("map", "Place", () => setPlace(today), "ghost sm"),
      btn("image", "Photo", () => addPhoto(today), "ghost sm")));
}
// Redraw the journal page after a change (other pages update themselves).
const rerender = () => { if (location.hash.startsWith("#/journal")) window.dispatchEvent(new HashChangeEvent("hashchange")); };
async function writePrompt(text) {
  const n = await ensureDaily(todayYmd());
  n.body = (n.body || "").replace(/\s*$/, "") + `\n\n> ${text}\n\n`;
  await saveNote(n);
  go("#/note/" + n.id);
}
export async function journalPrompt() {
  const today = todayYmd();
  const p = promptFor(today, Math.floor(Math.random() * PROMPTS.length));
  const v = await dialog({ title: "Journal prompt", body: h("p.jprompt", p), actions: [{ label: "Close", value: null }, { label: "Write about it", primary: true, value: "w" }] });
  if (v === "w") writePrompt(p);
}

/* ------------------------------------------------- weather, place, photos */
function freeWeatherPlace() {
  try {
    const places = JSON.parse(localStorage.getItem("freeweather.places") || "[]");
    const cur = JSON.parse(localStorage.getItem("freeweather.current") || "null");
    const p = (Array.isArray(places) && (places.find((x) => x && x.id === cur) || places[0])) || null;
    if (p && Number.isFinite(+p.lat) && Number.isFinite(+p.lon)) return { lat: +p.lat, lon: +p.lon, name: String(p.name || "").slice(0, 80) };
  } catch {}
  return null;
}
function myLocation() {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error("This browser can't share its location."));
    navigator.geolocation.getCurrentPosition((p) => res({ lat: +p.coords.latitude.toFixed(4), lon: +p.coords.longitude.toFixed(4) }), (e) => rej(new Error(e.code === 1 ? "Location permission was denied." : "Couldn't get your location.")), { timeout: 15000, maximumAge: 600000 });
  });
}
// Pick a place: search (Open-Meteo geocoding), your current location (asks the browser) or FreeWeather's saved place.
export async function pickPlace(current) {
  const q = h("input.input", { type: "search", placeholder: "Search a town or city", "aria-label": "Search a place", value: current && current.name || "" });
  const results = h("div.list.jplaces");
  const status = h("p.small.muted", "Places are looked up on open-meteo.com when you search. Nothing else is sent.");
  let chosen = null;
  const pick = (p) => { chosen = p; results.closest(".dialog")?.querySelector(".btn.primary")?.click(); };
  const search = debounce(async () => {
    const v = q.value.trim();
    if (v.length < 2) { results.replaceChildren(); return; }
    try {
      const j = await fetchJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(v)}&count=6&format=json`, { timeout: 8000 });
      const rs = (j && j.results) || [];
      results.replaceChildren(...rs.map((r) => h("button.item", { type: "button", onclick: () => pick({ lat: +(+r.latitude).toFixed(4), lon: +(+r.longitude).toFixed(4), name: r.name }) },
        h("div.meta", h("div.title", cleanIf(r.name)), h("div.sub", cleanIf([r.admin1, r.country].filter(Boolean).join(", ")))))));
      if (!rs.length) results.replaceChildren(h("p.small.muted", "No places found."));
    } catch { results.replaceChildren(h("p.small.muted", "Couldn't search (offline?). Try “Use my location”.")); }
  }, 350);
  q.addEventListener("input", search);
  const fw = freeWeatherPlace();
  const v = await dialog({ title: "Where were you?", body: h("div.stack", q, results,
    h("div.row.wrap",
      btn("map", "Use my location", async () => { status.textContent = "Asking the browser for your location…"; try { const p = await myLocation(); pick({ ...p, name: q.value.trim().slice(0, 80) || "My location" }); } catch (e) { status.textContent = e.message; } }, "ghost sm"),
      fw ? btn("cloud", fw.name ? "FreeWeather: " + fw.name : "FreeWeather's place", () => pick(fw), "ghost sm") : null,
      current ? btn("delete", "Remove place", () => pick({ remove: true }), "ghost sm") : null),
    status),
    actions: [{ label: "Cancel", value: null }, { label: "OK", primary: true, value: () => (chosen ? "ok" : null) }] });
  return v === "ok" ? chosen : null;
}
export async function setPlace(d = todayYmd()) {
  const n = await ensureDaily(d);
  const p = await pickPlace(n.jmeta && n.jmeta.place);
  if (!p) return;
  n.jmeta = { ...(n.jmeta || {}) };
  if (p.remove) delete n.jmeta.place; else n.jmeta.place = { lat: p.lat, lon: p.lon, name: p.name || "" };
  await saveNote(n);
  toast(p.remove ? "Place removed." : `Place saved on ${relDay(d).toLowerCase()}'s entry.`);
  rerender();
}
export async function addWeather(d = todayYmd()) {
  const n = await ensureDaily(d);
  let place = (n.jmeta && n.jmeta.place) || freeWeatherPlace();
  if (!place) {
    place = await pickPlace(null);
    if (!place || place.remove) return;
    n.jmeta = { ...(n.jmeta || {}), place: { lat: place.lat, lon: place.lon, name: place.name || "" } };
  }
  const url = weatherUrl(place.lat, place.lon, d, todayYmd(), settings.get("units") === "imperial");
  if (!url) { toast("No weather for future days."); return; }
  try {
    const w = parseWeather(await fetchJSON(url, { timeout: 10000 }));
    if (!w) throw new Error("no data");
    n.jmeta = { ...(n.jmeta || {}), weather: { ...w, at: Date.now() } };
    await saveNote(n);
    toast("Weather added: " + weatherText(w) + (place.name ? " · " + place.name : ""));
    rerender();
  } catch { toast("Couldn't get the weather (offline?)."); }
}
export async function addPhoto(d = todayYmd()) {
  const files = (await pickFiles({ accept: "image/*", multiple: true })).filter((f) => /^image\//.test(f.type));
  if (!files.length) return;
  const n = await ensureDaily(d);
  if (n.locked) { toast("Unlock this entry first."); return; }
  let add = "";
  for (const f of files.slice(0, 20)) { const id = await putFile(f, f.name); add += `\n![${(f.name || "photo").replace(/[\[\]]/g, "")}](att:${id})\n`; }
  n.body = (n.body || "").replace(/\s*$/, "") + "\n" + add;
  await saveNote(n);
  toast(plural(files.length, "photo") + " added to the entry.", { action: "Open", onAction: () => go("#/note/" + n.id) });
  rerender();
}

/* ---------------------------------------------------------- year in review */
function yearView(year) {
  const entries = liveNotes().filter((n) => n.daily && !n.locked);
  const s = yearStats(entries, state.moods || {}, year);
  const maxM = Math.max(1, ...s.months);
  const stat = (v, l) => h("div.card.stat", h("b", String(v)), h("span.small.muted", l));
  const head = h("div.row.jyear-head", ibtn("chevron", "Previous year", () => go("#/journal?view=year&y=" + (year - 1)), "flip"), h("h2.grow.center", `${year} in review`), ibtn("chevron", "Next year", () => go("#/journal?view=year&y=" + (year + 1))));
  if (!s.entries && !s.moodCounts.some(Boolean)) return h("div.stack", head, emptyState("book", "No entries this year", "Write in your journal and come back for a look at your year.", btn("book", "Write today's entry", () => openDaily(), "primary")));
  const moodAvg = s.moodCounts.some(Boolean) ? (s.moodCounts.reduce((a, c, i) => a + c * (i + 1), 0) / s.moodCounts.reduce((a, c) => a + c, 0)) : null;
  return h("div.stack.jyear", head,
    h("div.stat-grid", stat(s.entries, "entries"), stat(s.words.toLocaleString(), "words"), stat(s.avgWords, "words per entry"), stat(s.bestStreak, "best streak (days)"), stat(s.photos, "photos"),
      stat(moodAvg ? MOODS[Math.round(moodAvg) - 1][0] + " " + moodAvg.toFixed(1) : "—", "average mood")),
    h("section.card", h("h3", "Entries by month"),
      h("div.jbars", { role: "img", "aria-label": "Entries per month: " + s.months.map((c, i) => `${MONTHS[i]} ${c}`).join(", ") },
        s.months.map((c, i) => h("div.jbar", { title: `${MONTHS[i]}: ${plural(c, "entry", "entries")}${s.moodByMonth[i] ? " · mood " + s.moodByMonth[i] : ""}` },
          h("span.jbar-v", { style: { height: Math.round((c / maxM) * 100) + "%" } }), h("span.jbar-m", s.moodByMonth[i] ? MOODS[Math.round(s.moodByMonth[i]) - 1][0] : ""), h("span.small.muted", MONTHS[i]))))),
    h("div.row.wrap.jyear-cards",
      s.topTags.length ? h("section.card.grow", h("h3", "Top tags"), h("div.chips", s.topTags.map(([t, c]) => h("a.chip", { href: "#/notes?tag=" + encodeURIComponent(t) }, `#${t} · ${c}`)))) : null,
      s.places.length ? h("section.card.grow", h("h3", "Places"), h("div.chips", s.places.map(([p, c]) => h("span.chip", `📍 ${p} · ${c}`))), h("a.small", { href: "#/journal?view=map" }, "Open the map")) : null,
      s.weather.length ? h("section.card.grow", h("h3", "Weather"), h("div.chips", s.weather.map(([w, c]) => h("span.chip", `${w} · ${c}`)))) : null),
    h("p.small.muted", s.busiestMonth != null ? `Busiest month: ${new Date(2020, s.busiestMonth, 1).toLocaleDateString(undefined, { month: "long" })}. ` : "", s.longest ? h("a", { href: "#/note/" + s.longest.id }, `Longest entry: ${fmtDate(s.longest.daily, { month: "long", day: "numeric" })} (${plural(s.longest.words, "word")}).`) : ""),
    h("div.row.wrap", btn("note", "Save as a note", async () => {
      const { newNote } = await import("./store.js");
      const body = `# ${year} in review\n\n- **${s.entries}** entries, **${s.words.toLocaleString()}** words (${s.avgWords} per entry)\n- Best streak: **${s.bestStreak}** days · ${s.photos} photos\n` +
        (moodAvg ? `- Average mood: ${MOODS[Math.round(moodAvg) - 1][0]} ${moodAvg.toFixed(1)}\n` : "") +
        `\n| Month | Entries | Mood |\n|---|---:|:---:|\n` + s.months.map((c, i) => `| ${MONTHS[i]} | ${c} | ${s.moodByMonth[i] ? MOODS[Math.round(s.moodByMonth[i]) - 1][0] : ""} |`).join("\n") +
        (s.topTags.length ? `\n\n## Top tags\n${s.topTags.map(([t, c]) => `- #${t} (${c})`).join("\n")}` : "") +
        (s.places.length ? `\n\n## Places\n${s.places.map(([p, c]) => `- ${p} (${c})`).join("\n")}` : "") + `\n\n## Looking back\n- \n\n## Looking ahead\n- \n`;
      const n = newNote({ title: `${year} in review`, body, folder: "Journal" });
      await saveNote(n);
      go("#/note/" + n.id);
    }, "ghost sm")));
}

/* -------------------------------------------------------------------- map */
const TILE = (t) => `https://tile.openstreetmap.org/${t.z}/${t.x}/${t.y}.png`;
function mapView() {
  const pts = liveNotes().filter((n) => n.daily && n.jmeta && n.jmeta.place && Number.isFinite(+n.jmeta.place.lat)).map((n) => ({ lat: +n.jmeta.place.lat, lon: +n.jmeta.place.lon, n }));
  if (!pts.length) return emptyState("map", "No places yet", "Press “Place” on today's entry (or on any day) to pin where you wrote it. Places stay on this device.", btn("map", "Add a place to today", () => setPlace(), "primary"));
  // group entries at (nearly) the same spot
  const groups = new Map();
  for (const p of pts) { const k = p.lat.toFixed(3) + "," + p.lon.toFixed(3); if (!groups.has(k)) groups.set(k, { lat: p.lat, lon: p.lon, name: p.n.jmeta.place.name, list: [] }); groups.get(k).list.push(p.n); }
  const box = h("div.jmap", { tabindex: "0", "data-nav": "off", role: "application", "aria-label": "Map of journal entries. Arrow keys pan, + and − zoom." });
  const layer = h("div.jmap-tiles"), marks = h("div.jmap-marks");
  box.append(layer, marks, h("div.jmap-attr", h("a", { href: "https://www.openstreetmap.org/copyright", target: "_blank", rel: "noopener" }, "© OpenStreetMap contributors")));
  let view = null;
  const draw = () => {
    const w = box.clientWidth || 600, hh = box.clientHeight || 400;
    if (!view) view = fitView([...groups.values()], w, hh, { maxZ: 13 });
    const { z, cx, cy } = view;
    layer.replaceChildren(...tilesFor(cx, cy, z, w, hh).map((t) => h("img.jtile", { src: TILE(t), alt: "", width: 256, height: 256, loading: "lazy", draggable: "false", style: { left: t.left + "px", top: t.top + "px" } })));
    marks.replaceChildren(...[...groups.values()].map((g) => {
      const x = lon2x(g.lon, z) - cx + w / 2, y = lat2y(g.lat, z) - cy + hh / 2;
      return h("button.jpin", { type: "button", style: { left: x + "px", top: y + "px" }, title: (g.name || "Place") + " · " + plural(g.list.length, "entry", "entries"), "aria-label": (g.name || "Place") + ", " + plural(g.list.length, "entry", "entries"),
        onclick: (e) => { e.stopPropagation(); showGroup(g); } }, g.list.length > 1 ? h("span", String(g.list.length)) : null);
    }));
  };
  const showGroup = (g) => {
    const sorted = g.list.slice().sort((a, b) => b.daily.localeCompare(a.daily));
    if (sorted.length === 1) { go("#/note/" + sorted[0].id); return; }
    dialog({ title: g.name || "Entries here", body: h("div.list", sorted.map((n) => h("a.item", { href: "#/note/" + n.id, onclick: () => document.querySelector(".backdrop .btn")?.click() }, h("div.meta", h("div.title", fmtDate(n.daily, { weekday: "short", year: "numeric", month: "short", day: "numeric" })), h("div.sub", n.locked ? "Locked" : snippet(previewText(n.body), "", 80)))))), actions: [{ label: "Close", value: null }] });
  };
  const zoom = (dz, px, py) => {
    const w = box.clientWidth, hh = box.clientHeight;
    const nz = Math.max(1, Math.min(18, view.z + dz));
    if (nz === view.z) return;
    const f = 2 ** (nz - view.z);
    const ox = (px ?? w / 2) - w / 2, oy = (py ?? hh / 2) - hh / 2;
    view = { z: nz, cx: (view.cx + ox) * f - ox, cy: (view.cy + oy) * f - oy };
    draw();
  };
  let drag = null;
  box.addEventListener("pointerdown", (e) => { if (e.target.closest(".jpin, a, button")) return; drag = { x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy }; try { box.setPointerCapture(e.pointerId); } catch {} box.classList.add("dragging"); });
  box.addEventListener("pointermove", (e) => { if (!drag) return; view = { ...view, cx: drag.cx - (e.clientX - drag.x), cy: drag.cy - (e.clientY - drag.y) }; draw(); });
  const end = () => { drag = null; box.classList.remove("dragging"); };
  box.addEventListener("pointerup", end); box.addEventListener("pointercancel", end);
  box.addEventListener("wheel", (e) => { e.preventDefault(); const r = box.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1 : -1, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  box.addEventListener("dblclick", (e) => { const r = box.getBoundingClientRect(); zoom(1, e.clientX - r.left, e.clientY - r.top); });
  box.addEventListener("keydown", (e) => {
    const k = e.key, step = 80;
    if (k === "+" || k === "=") zoom(1); else if (k === "-") zoom(-1);
    else if (k.startsWith("Arrow")) { e.preventDefault(); view = { ...view, cx: view.cx + (k === "ArrowLeft" ? -step : k === "ArrowRight" ? step : 0), cy: view.cy + (k === "ArrowUp" ? -step : k === "ArrowDown" ? step : 0) }; draw(); }
  });
  requestAnimationFrame(draw);
  const ro = new ResizeObserver(() => { if (!box.isConnected) { ro.disconnect(); return; } if (view) draw(); });
  ro.observe(box);
  return h("div.stack",
    h("div.jmap-wrap", box, h("div.jmap-zoom", ibtn("zoomin", "Zoom in", () => zoom(1)), ibtn("zoomout", "Zoom out", () => zoom(-1)), ibtn("fit", "Show all", () => { view = null; draw(); }))),
    h("p.small.muted", `${plural(pts.length, "entry", "entries")} in ${plural(groups.size, "place")}. Map pictures load from openstreetmap.org while this tab is open; your places stay on this device.`));
}

/* ---------------------------------------------------------------- prompts */
function promptsView() {
  const today = todayYmd();
  return h("div.stack",
    h("section.card.jtoday", h("b", "Today's prompt"), h("p.jprompt", promptFor(today)), h("div.row.wrap", btn("edit", "Write about it", () => writePrompt(promptFor(today)), "primary sm"), btn("shuffle", "Surprise me", () => journalPrompt(), "ghost sm"))),
    h("div.list.jprompt-list", PROMPTS.map((p) => h("button.item", { type: "button", onclick: () => writePrompt(p) }, h("div.meta", h("div.title", p)), h("span.small.muted", "Write")))));
}
