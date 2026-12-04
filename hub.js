import {
  h, icon, iconBtn, APPS, appIcon, boot, openSettings, install, canInstall, applyTheme, device, installSteps, storageInfo, persistStorage, fmt, toast,
  openPalette, backupDialog, registerCommand, shortcut, shared, LINKS, STORAGE_LINKS, recentApps, storageByApp, peekDB, plural, formatList,
} from "./core/core.js";

boot("hub");
applyTheme();

const apps = APPS.filter((a) => a.id !== "hub");
const byId = Object.fromEntries(APPS.map((a) => [a.id, a]));
const byName = Object.fromEntries(APPS.map((a) => [a.name, a]));
const ic = (name) => h("span", { html: icon(name), style: "display:contents" });
const safe = async (fn, fallback = null) => { try { return await fn(); } catch { return fallback; } };
const readLS = (k, def = null) => { try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch { return def; } };
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (key, n) => { const [y, m, d] = key.split("-").map(Number); return ymd(new Date(y, m - 1, d + n)); };
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/* ------------------------------------------------------------ top bar */

const installBtn = h("button.btn.ghost.sm.install-only", { type: "button", onclick: () => install("hub") }, ic("install"), canInstall() ? "Install" : "Get the app");
document.addEventListener("fc:installable", () => { installBtn.lastChild.textContent = "Install"; });

// Online / offline status. "Ready offline" once the service worker controls the page.
const net = h("span.net-pill", { role: "status", "aria-live": "polite" });
const paintNet = () => {
  const on = navigator.onLine !== false;
  const ready = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
  net.className = "net-pill " + (on ? "on" : "off");
  net.replaceChildren(ic(on ? "wifi" : "wifiOff"), h("span", on ? (ready ? "Online · ready offline" : "Online") : "Offline · saved things still work"));
  net.title = on ? (ready ? "This page is saved on your device and opens without a connection." : "Connected.") : "No connection. Everything saved on this device keeps working.";
};
addEventListener("online", paintNet); addEventListener("offline", paintNet);
if (navigator.serviceWorker) navigator.serviceWorker.addEventListener("controllerchange", paintNet);
paintNet();

/* ---------------------------------------------- pinned & ordered apps */

const pinned = () => (shared.get("hub.pinned", []) || []).filter((id) => byId[id]);
const savedOrder = () => (shared.get("hub.order", []) || []).filter((id) => byId[id]);
function orderedApps() {
  const order = savedOrder();
  const rest = apps.filter((a) => !order.includes(a.id));
  const all = [...order.map((id) => byId[id]).filter((a) => a && a.id !== "hub"), ...rest];
  const p = pinned();
  return [...all.filter((a) => p.includes(a.id)), ...all.filter((a) => !p.includes(a.id))];
}
let editing = false;
const grid = h("div.apps", { id: "apps" });
function togglePin(a) {
  const p = pinned();
  shared.set("hub.pinned", p.includes(a.id) ? p.filter((x) => x !== a.id) : [...p, a.id]);
  toast(p.includes(a.id) ? `${a.name} unpinned.` : `${a.name} pinned to the top.`, { id: "pin" });
  renderGrid(a.id);
}
function move(a, dir) {
  const list = orderedApps().map((x) => x.id), i = list.indexOf(a.id), j = i + dir;
  const p = pinned();
  if (j < 0 || j >= list.length || p.includes(list[i]) !== p.includes(list[j])) return;
  [list[i], list[j]] = [list[j], list[i]];
  shared.set("hub.order", list);
  renderGrid(a.id, dir < 0 ? "left" : "right");
}
function renderGrid(focusId, focusWhich) {
  const q = norm(searchInput.value.trim());
  const p = pinned();
  const list = orderedApps();
  const shown = q ? list.filter((a) => norm(a.name + " " + a.desc).includes(q) || q.split(/\s+/).every((w) => norm(a.name + " " + a.desc).includes(w))) : list;
  grid.classList.toggle("editing", editing);
  grid.replaceChildren(...shown.map((a, i) => {
    const isPinned = p.includes(a.id);
    const prev = list[list.indexOf(a) - 1], next = list[list.indexOf(a) + 1];
    const canL = prev && p.includes(prev.id) === isPinned, canR = next && p.includes(next.id) === isPinned;
    return h("div.app-card", { style: { "--c": a.color }, dataset: { id: a.id }, class: isPinned ? "pinned" : "" },
      appIcon(a, 56),
      h("h3", h("a.app-link", { href: a.path }, a.name), a.soon ? h("span.badge", "Being built") : null, isPinned ? h("span.pin-mark", { title: "Pinned", html: icon("pin") }) : null),
      h("p", a.desc),
      h("span.go", "Open ", ic("back")),
      h("div.card-tools",
        iconBtn(isPinned ? "pin" : "starOutline", isPinned ? `Unpin ${a.name}` : `Pin ${a.name} to the top`, () => togglePin(a), "sm pin-btn" + (isPinned ? " on" : "")),
        editing ? iconBtn("back", `Move ${a.name} earlier`, () => move(a, -1), "sm move-l") : null,
        editing ? iconBtn("back", `Move ${a.name} later`, () => move(a, 1), "sm move-r") : null));
  }));
  grid.querySelectorAll(".move-l").forEach((b, i) => { const a = shown[i]; const l = orderedApps(); const k = l.indexOf(a); b.disabled = !(k > 0 && p.includes(l[k - 1].id) === p.includes(a.id)); });
  grid.querySelectorAll(".move-r").forEach((b, i) => { const a = shown[i]; const l = orderedApps(); const k = l.indexOf(a); b.disabled = !(k < l.length - 1 && p.includes(l[k + 1].id) === p.includes(a.id)); });
  if (!shown.length) grid.append(h("div.empty", ic("search"), h("p", `No app matches "${searchInput.value.trim()}".`)));
  if (focusId) {
    const card = grid.querySelector(`[data-id="${focusId}"]`);
    const el = card && (focusWhich === "left" ? card.querySelector(".move-l") : focusWhich === "right" ? card.querySelector(".move-r") : card.querySelector(".pin-btn"));
    if (el && !el.disabled) el.focus(); else if (card) (card.querySelector(".pin-btn") || card).focus();
  }
  renderJump(q);
}
const editBtn = h("button.btn.ghost.sm", { type: "button", "aria-pressed": "false", onclick: () => {
  editing = !editing;
  editBtn.setAttribute("aria-pressed", String(editing));
  editBtn.lastChild.textContent = editing ? "Done" : "Arrange";
  resetBtn.hidden = !editing;
  renderGrid();
} }, ic("drag"), "Arrange");
const resetBtn = h("button.btn.ghost.sm", { type: "button", hidden: true, onclick: () => { shared.remove("hub.order"); shared.remove("hub.pinned"); toast("App order reset.", { id: "pin" }); renderGrid(); } }, "Reset");

/* ------------------------------------------------- search + jump to */

const searchInput = h("input.hub-search-input", { type: "search", placeholder: "Search apps and screens…", "aria-label": "Search Free apps and their screens", autocomplete: "off", spellcheck: "false" });
const jump = h("div.jump", { hidden: true });
function linkMatches(q) {
  if (!q) return [];
  const words = q.split(/\s+/).filter(Boolean);
  return LINKS.map(([id, hash, label, kw]) => {
    const a = byId[id];
    if (!a) return null;
    const hay = norm(`${label} ${a.name} ${kw || ""}`);
    let s = 0;
    for (const w of words) { const i = hay.indexOf(w); if (i < 0) return null; s += 10 - Math.min(9, i / 4) + (i === 0 || hay[i - 1] === " " ? 5 : 0); }
    return { a, hash, label, s };
  }).filter(Boolean).sort((x, y) => y.s - x.s).slice(0, 12);
}
function renderJump(q) {
  const m = linkMatches(q);
  jump.hidden = !m.length;
  jump.replaceChildren(...(m.length ? [h("h3.small.muted", "Jump straight to"), h("div.jump-list", m.map(({ a, hash, label }) =>
    h("a.jump-item", { href: a.path + hash, style: { "--c": a.color } }, appIcon(a, 28), h("span.grow", h("strong", label), h("span.small.muted", " in " + a.name)))))] : []));
}
searchInput.addEventListener("input", () => renderGrid());
searchInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    const first = grid.querySelector(".app-link") || jump.querySelector("a");
    const j = jump.querySelector("a");
    // Prefer a screen when the query names one more precisely than an app.
    const target = j && !grid.querySelector(".app-link") ? j : first;
    if (target) { e.preventDefault(); location.href = target.href; }
  } else if (e.key === "Escape" && searchInput.value) { e.stopPropagation(); searchInput.value = ""; renderGrid(); }
});
shortcut("/", "Search apps and screens", () => { location.hash = ""; searchInput.focus(); searchInput.select(); });

const searchBar = h("div.hub-search",
  ic("search"), searchInput,
  h("button.kbd-btn", { type: "button", onclick: openPalette, title: "Search every action (command palette)", "aria-label": "Open the command palette" }, h("kbd.badge", device.apple ? "⌘K" : "Ctrl K")));

/* ---------------------------------------------------- recently used */

const recentRow = h("div.recent-row");
function renderRecent() {
  const ids = recentApps().filter((id) => byId[id] && id !== "hub").slice(0, 6);
  recentRow.hidden = !ids.length;
  recentRow.replaceChildren(...(ids.length ? [h("span.small.muted", "Recently used"), ...ids.map((id) => { const a = byId[id]; return h("a.recent-chip", { href: a.path, style: { "--c": a.color } }, appIcon(a, 22), a.name); })] : []));
}

/* -------------------------------------------------------------- Today */
// Read-only peek at what the apps already saved on this device. Nothing is
// written, nothing leaves the device, and anything missing is skipped quietly.

const WMO = [[0, "Clear"], [1, "Mostly clear"], [2, "Partly cloudy"], [3, "Cloudy"], [45, "Fog"], [48, "Fog"], [51, "Drizzle"], [53, "Drizzle"], [55, "Drizzle"],
  [56, "Freezing drizzle"], [57, "Freezing drizzle"], [61, "Light rain"], [63, "Rain"], [65, "Heavy rain"], [66, "Freezing rain"], [67, "Freezing rain"],
  [71, "Light snow"], [73, "Snow"], [75, "Heavy snow"], [77, "Snow grains"], [80, "Showers"], [81, "Showers"], [82, "Heavy showers"], [85, "Snow showers"],
  [86, "Snow showers"], [95, "Thunderstorm"], [96, "Thunderstorm, hail"], [99, "Thunderstorm, hail"]];
const wmoText = (c) => (WMO.find(([k]) => k === c) || [0, ""])[1];

let dbNames = null; // Set of existing IndexedDB names (null = browser can't list them)
const hasDB = (n) => !dbNames || dbNames.has(n);
const peek = (db, store, key, opts) => hasDB(db) ? safe(() => peekDB(db, store, key, opts)) : Promise.resolve(undefined);

function todayCard(app, title, body, { href, cls = "" } = {}) {
  const a = byId[app];
  if (!a) return null;
  return h("section.today-card" + (cls ? "." + cls : ""), { style: { "--c": a.color }, "aria-label": title },
    h("header", appIcon(a, 26), h("h3", title), href ? h("a.small", { href: a.path + href, "aria-label": `${title}: open ${a.name}` }, "Open") : null),
    body);
}
const progress = (frac) => h("span.bar", { role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.round(frac * 100)) }, h("i", { style: { width: Math.max(2, Math.min(100, frac * 100)) + "%" } }));

const readers = {
  async video() {
    const prof = readLS("freevideo.profile", "main") || "main";
    const all = readLS(prof === "main" ? "freevideo.resume" : `freevideo.p.${prof}.resume`, null);
    if (!all || typeof all !== "object") return null;
    const items = Object.values(all).filter((x) => x && x.title && x.pos > 0).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 3);
    if (!items.length) return null;
    const v = byId.video;
    return todayCard("video", "Continue watching", h("div.today-list", items.map((x) =>
      h("a.today-row", { href: v.path + (x.href && String(x.href).startsWith("#/") ? x.href : "") },
        h("span.grow", h("span.t", x.title), h("span.s", x.dur ? `${fmt.time(x.pos)} of ${fmt.time(x.dur)}` : fmt.time(x.pos) + " in"), x.dur ? progress(x.pos / x.dur) : null)))), { href: "#/history" });
  },
  async music() {
    const s = readLS("freemusic.session", null);
    const cur = s && Array.isArray(s.queue) ? s.queue[s.index | 0] : null;
    const last = cur || (readLS("freemusic.history", []) || [])[0];
    if (!last || !last.title) return null;
    const live = last.kind === "radio" || last.kind === "url";
    const sub = [last.artist || last.album, live ? "Live radio" : last.kind === "podcast" ? "Podcast" : last.kind === "book" ? "Audiobook" : ""].filter(Boolean).join(" · ");
    const more = cur && s.queue.length > 1 ? plural(s.queue.length - 1, "more in the queue", "more in the queue") : "";
    return todayCard("music", live ? "Listen again" : "Continue listening", h("a.today-row", { href: byId.music.path + "#/now" },
      h("span.grow", h("span.t", last.title), h("span.s", [sub, more].filter(Boolean).join(" · ") || "Tap to pick up where you left off"))), { href: "#/now" });
  },
  async books() {
    const prog = await peek("freebooks", "progress", undefined, { entries: true });
    if (!prog || !prog.length) return null;
    const open = prog.filter(([, p]) => p && p.updated && (p.pct || 0) < 0.995).sort((a, b) => b[1].updated - a[1].updated).slice(0, 2);
    if (!open.length) return null;
    const rows = [];
    for (const [id, p] of open) {
      const b = await peek("freebooks", "books", id);
      if (!b || !b.title) continue;
      rows.push(h("a.today-row", { href: byId.books.path + "#/read/" + encodeURIComponent(id) },
        h("span.grow", h("span.t", b.title), h("span.s", [b.author, Math.floor((p.pct || 0) * 100) + "% read"].filter(Boolean).join(" · ")), progress(p.pct || 0))));
    }
    return rows.length ? todayCard("books", "Continue reading", h("div.today-list", rows), { href: "#/library" }) : null;
  },
  async notes() {
    const tasks = await peek("freenotes", "tasks");
    if (!Array.isArray(tasks)) return null;
    const today = ymd();
    const due = tasks.filter((t) => t && !t.done && !t.trashed && t.status !== "done" && t.due && t.due <= today)
      .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : (b.priority || 0) - (a.priority || 0)));
    if (!due.length) return todayCard("notes", "Today's tasks", h("p.s", "Nothing due today. Enjoy it."), { href: "#/tasks/today" });
    const late = due.filter((t) => t.due < today).length;
    const summary = [plural(due.length - late, "task", "tasks") + " due today", late ? plural(late, "overdue", "overdue") : ""].filter(Boolean).join(" · ");
    // FreeNotes app lock on: show counts only, never titles.
    const locked = !!readLS("freenotes.appLock", null);
    return todayCard("notes", "Today's tasks", h("div.today-list",
      h("p.s", summary),
      locked ? h("p.s", "FreeNotes is locked, so task names stay hidden here.") :
        due.slice(0, 4).map((t) => h("a.today-row.task", { href: byId.notes.path + "#/tasks/today" }, ic("task"),
          h("span.grow", h("span.t", t.title || "Untitled task"), t.due < today ? h("span.s.late", "Overdue · " + t.due) : t.time ? h("span.s", t.time) : null))),
      !locked && due.length > 4 ? h("p.s", `+ ${due.length - 4} more`) : null), { href: "#/tasks/today" });
  },
  async weather() {
    const places = readLS("freeweather.places", []) || [];
    const curId = readLS("freeweather.current", null);
    let place = (Array.isArray(places) && places.find((p) => p && p.id === curId)) || (Array.isArray(places) ? places[0] : null);
    if (!place && typeof curId === "string" && curId.startsWith("t:")) { const [lat, lon] = curId.slice(2).split(","); place = { lat, lon, name: "Last place" }; }
    if (!place || place.lat == null) return null;
    const k = `${(+place.lat).toFixed(3)},${(+place.lon).toFixed(3)}`;
    const rec = (await peek("freeweather-offline", "cache", "fc:" + k)) || (await peek("freeweather-offline", "cache", "brief:" + k));
    const c = rec && rec.v && rec.v.current;
    if (!c || c.temperature_2m == null) return null;
    const unit = (rec.v.current_units && rec.v.current_units.temperature_2m) || "°";
    const d = rec.v.daily;
    let hiLo = "";
    if (d && Array.isArray(d.time) && d.temperature_2m_max) {
      const i = d.time.findIndex((t) => ymd(new Date(t * 1000)) === ymd());
      if (i >= 0) hiLo = `High ${Math.round(d.temperature_2m_max[i])}° · Low ${Math.round(d.temperature_2m_min[i])}°`;
    }
    const age = Date.now() - rec.t;
    return todayCard("weather", place.name || "Weather", h("a.today-row.weather", { href: byId.weather.path + "#/" },
      h("span.big", Math.round(c.temperature_2m) + unit),
      h("span.grow", h("span.t", wmoText(c.weather_code) || "Now"), h("span.s", [hiLo, (age > 3 * 3600e3 ? "Saved " : "Updated ") + fmt.ago(rec.t)].filter(Boolean).join(" · ")))), { href: "#/" });
  },
  async streaks() {
    const rows = [];
    const today = ymd();
    const run = (has) => { let d = has(today) ? today : addDays(today, -1), n = 0; while (has(d) && n < 3660) { n++; d = addDays(d, -1); } return n; };
    const daily = await peek("freegames", "meta", "daily");
    if (daily && typeof daily === "object") {
      const n = run((d) => !!daily[d]);
      if (n || Object.keys(daily).length) rows.push(["games", "Daily game", n, !!daily[today], "#/daily"]);
    }
    const active = await peek("freearithmetic", "meta", "active");
    if (active) {
      const p = await peek("freearithmetic", "profiles", active);
      if (p && p.days) {
        const n = run((d) => (p.days[d] && p.days[d].q > 0) || (p.daily && p.daily[d]));
        rows.push(["math", (p.name ? p.name + "'s " : "") + "learning", n, !!(p.days[today] && p.days[today].q > 0), "#/daily"]);
      }
    }
    const rs = readLS("freebooks.reviewStreak", null);
    if (rs && rs.last) { const n = rs.last === today || rs.last === addDays(today, -1) ? rs.n || 0 : 0; rows.push(["books", "Highlights review", n, rs.last === today, "#/review"]); }
    if (!rows.length) return null;
    return h("section.today-card.streaks", { "aria-label": "Streaks" },
      h("header", h("span.app-icon.fire", { html: icon("fire") }), h("h3", "Streaks")),
      h("div.today-list", rows.map(([id, label, n, done, href]) => { const a = byId[id]; return a ? h("a.today-row", { href: a.path + href, style: { "--c": a.color } },
        appIcon(a, 22), h("span.grow", h("span.t", label), h("span.s", done ? "Done today" : n ? "Keep it going today" : "Start one today")),
        h("strong.streak-n", { "aria-label": plural(n, "day") + " in a row" }, n ? plural(n, "day") : "–")) : null; })));
  },
};

const todayWrap = h("div.today-grid", { "aria-live": "polite" });
const todayHead = h("p.today-date");
const todaySection = h("section.today", { "aria-labelledby": "today-h" });
async function renderToday() {
  const off = shared.get("hub.today", true) === false;
  const greet = (hr) => hr < 5 ? "Good night" : hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
  const now = new Date();
  todayHead.textContent = `${greet(now.getHours())} · ${now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}`;
  const toggle = h("button.btn.ghost.sm", { type: "button", onclick: () => { shared.set("hub.today", off); renderToday(); } }, off ? "Show" : "Hide");
  todaySection.replaceChildren(h("div.section", h("h2#today-h", "Today"), h("span.small.muted.today-note", { title: "Read on this device only. Nothing is sent anywhere." }, ic("shield"), "On this device only"), toggle), todayHead);
  if (off) { todaySection.classList.add("collapsed"); return; }
  todaySection.classList.remove("collapsed");
  todaySection.append(todayWrap);
  if (!todayWrap.children.length) todayWrap.replaceChildren(h("div.skeleton.today-skel"), h("div.skeleton.today-skel"));
  if (!dbNames) dbNames = await safe(async () => indexedDB.databases ? new Set((await indexedDB.databases()).map((d) => d.name)) : null);
  const cards = (await Promise.all(Object.values(readers).map((f) => safe(f)))).filter(Boolean);
  todayWrap.replaceChildren(...(cards.length ? cards : [h("div.today-empty", ic("today"),
    h("p", "Your day shows up here as you use the apps: what you were watching, listening to and reading, today's tasks, the weather for your place and your streaks."),
    h("p.small.muted", "It's read straight from this device. Nothing is collected or sent anywhere."))]));
}
addEventListener("pageshow", (e) => { if (e.persisted) { renderToday(); renderRecent(); } });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !location.hash.slice(2)) { renderToday(); renderRecent(); } });

/* ------------------------------------------------------- what's new */

// Newest first. Shown on the hub (and #/news) so people discover features.
const NEWS = [
  ["FreeCore", "A Today view (continue watching, reading and listening, today's tasks, weather, streaks), pin and arrange your apps, search every app's screens from the hub, storage used by each app, and privacy, accessibility and keyboard pages."],
  ["Every app", "Ctrl+K now finds the main screens of every Free app: type \"radar\", \"calendar\" or \"podcasts\" from anywhere."],
  ["FreeArithmetic", "New app: every school subject for every grade, Pre-K to college, with 3,300+ skills, lessons, 77 science and maths labs, practice, tests, games and printable worksheets."],
  ["FreeWeather", "New app: forecasts, rain radar, air quality, pollen, UV and severe-weather alerts."],
  ["FreeBooks", "New app: 70,000+ free classic ebooks and your own EPUBs, with read-aloud and highlights."],
  ["FreeNotes", "New app: notes, to-dos, checklists and a calendar that stay on your device."],
  ["FreePhotos", "New app: your on-device gallery plus a full photo editor, collages, albums and slideshows."],
  ["FreeGames", "New app: original arcade, puzzle and board games for one or two players."],
  ["FreeTools", "New app: calculator, converters, timers, QR codes, PDF and image tools and more."],
  ["FreeMessenger", "Adapts to every device, Ctrl+K search, chat folders, and share to FreeMessenger from other apps."],
  ["Every app", "Search any action with Ctrl+K, one-file backup to move to a new device, high-contrast theme, colour and font choices."],
  ["Every app", "Adapts to phone, tablet, computer, TV, VR headset and watch; drive it with a TV remote or game controller; install it on any device."],
  ["FreeMusic", "Podcasts, free audiobooks, car mode, TV screensaver, smart playlists, listening stats, offline downloads, alarm clock and karaoke lyrics."],
  ["FreeMaps", "Avoid tolls and motorways, multi-stop routes, public transit, weather, speed limits in driving mode, street-level photos and more map layers."],
  ["FreeVideo", "Profiles with a Kids mode, recommendations, Wikimedia Commons and PeerTube, downloads, casting and a much more powerful player."],
  ["FreeMessenger", "Now in the Free apps menu, so you can jump between every Free app."],
];
const newsKey = ([who, what]) => { let x = 0; for (const c of who + what) x = (x * 31 + c.charCodeAt(0)) | 0; return (x >>> 0).toString(36); };
const shipped = (who) => who === "Every app" || who === "FreeCore" || !!byName[who];
const seenNews = new Set(shared.get("hub.newsSeen", null) || []);
const firstVisit = !shared.get("hub.newsSeen", null);
const unseen = (n) => !firstVisit && !seenNews.has(newsKey(n));
function newsList(limit) {
  const items = NEWS.filter(([who]) => shipped(who)).slice(0, limit || Infinity);
  return h("div.list.news", items.map((n) => {
    const [who, what] = n, a = byName[who];
    return h(a ? "a.item" : "div.item", a ? { href: a.path } : {},
      a ? appIcon(a, 36) : h("span.thumb", { html: icon("apps") }),
      h("div.meta", h("div.title", who, unseen(n) ? h("span.badge.new", "New") : null), h("div.sub.wrap", what)));
  }));
}
// Remember what was seen once the page has been open a moment.
setTimeout(() => shared.set("hub.newsSeen", NEWS.map(newsKey)), 4000);

/* ----------------------------------------------- install + devices */

const why = [
  ["check", "Free, forever", "No price, no premium tier, no ads, no in-app purchases. MIT-licensed source on GitHub. It costs nothing to run either: every app is static files plus free public services."],
  ["person", "No accounts", "Open an app and use it. Nothing to sign up for."],
  ["wifiOff", "Works offline", "Install any app and it keeps working without a connection for everything saved on your device."],
  ["shield", "No tracking", "No analytics, no cookies. Your library, places and history stay on your device."],
  ["devices", "Made for your device", "Each app detects your phone, tablet, computer, TV or headset and adapts its layout, controls and effects to it."],
  ["gamepad", "Remote & controller ready", "Use a TV remote, game controller, Quest controller or just the keyboard: arrows move, OK chooses, Back goes back."],
];

const PLATFORMS = [
  ["ios", "safari", "iPhone"], ["ipados", "safari", "iPad"], ["android", "chrome", "Android phone & tablet"],
  ["windows", "edge", "Windows PC"], ["mac", "safari", "Mac"], ["linux", "chrome", "Linux"], ["chromeos", "chrome", "Chromebook"],
  ["quest", "oculus", "Meta Quest"], ["tv", "other", "Smart TV, Fire TV, Android TV, consoles"],
];
const isHere = (p) => p === device.platform || (p === "tv" && device.form === "tv");
const guide = h("div.device-guide", PLATFORMS.map(([p, b, label]) => {
  const s = installSteps("any Free app", p, b);
  return h("details.card", { open: isHere(p) },
    h("summary", h("strong", label), isHere(p) ? h("span.badge", "This device") : null),
    h("ol.install-steps", s.steps.map((t) => h("li", t))),
    s.note ? h("p.small.muted", s.note) : null);
}));
const getApps = h("div.get-apps", apps.map((a) => h("div.get-app",
  appIcon(a, 44),
  h("div.grow", h("strong", a.name), h("div.small.muted.ellipsis", a.desc)),
  h("a.btn.sm", { href: a.path }, "Open"),
  device.standalone || device.form === "tv" ? null : h("a.btn.primary.sm.install-only", { href: a.path + "?install" }, "Install"))));

const storageLine = h("p.small.muted");
storageInfo().then((s) => {
  if (!s.quota) return;
  storageLine.replaceChildren(`Free apps are using ${fmt.bytes(s.used)} of ${fmt.bytes(s.quota)} available on this device${s.persisted ? " (protected from automatic clean-up)" : ""}. `,
    h("a", { href: "#/storage" }, "See each app"));
});

/* --------------------------------------------------------- sub-pages */

const SUITE_KEYS = [
  [device.apple ? "⌘ K" : "Ctrl + K", "Search every action and screen (command palette), in every app"],
  ["?", "Show the shortcuts of the app you're in"],
  ["/", "Search (most apps)"],
  ["Esc", "Close a dialog, menu or panel"],
  ["Alt + Shift + F", "Show the Free apps button on other sites after hiding it"],
  ["Arrows · Enter · Back", "TV remote, game controller or keyboard: move, choose, go back"],
];
const APP_KEYS = {
  music: [["Space", "Play / pause"], ["← / →", "Back / forward 5 seconds"], ["/", "Search"]],
  maps: [["/", "Search"], ["D", "Directions"], ["+ / −", "Zoom in / out"], ["G", "Focus the map (arrows pan, Enter: what's here)"], ["Esc", "Close the panel"]],
  video: [["/", "Search"], ["?", "Player shortcuts (Space, ←/→, F, M, C and more)"]],
  weather: [["/", "Search places"], ["H", "Today"], ["[ / ]", "Previous / next place"], ["G", "Graphs"], ["A", "Air quality & pollen"], ["Space", "Radar play / pause"]],
  books: [["/", "Search books"], ["R", "Continue reading"], ["G", "Library"], ["I", "Import books"], ["P", "Audiobook play / pause"]],
  notes: [["/", "Search"], ["1 – 9", "Notes, Today, Upcoming, Calendar, Journal, Board, Habits, Databases, Canvases"], ["C", "New calendar event"], ["Ctrl + Shift + L", "Lock FreeNotes"]],
  photos: [["← / →", "Previous / next photo"], ["E", "Edit"], ["Space", "Play video / slideshow"], ["Delete", "Move to trash"], ["Ctrl + A", "Select all"]],
  games: [["/", "Search games"], ["R", "Random game"], ["T", "Today's daily challenge"], ["F", "Full screen"], ["M", "Sound on / off"]],
  tools: [["/", "Search tools"], ["G", "All tools"], ["Alt + F", "Favourite this tool"]],
  math: [["?", "Shortcuts inside a lesson or practice"]],
  messenger: [[device.apple ? "⌘ K" : "Ctrl + K", "Search chats and actions"]],
};

const keyTable = (rows) => h("div.list.keys", rows.map(([k, d]) => h("div.item", h("div.meta", d), h("kbd.badge", k))));

const PAGES = {
  shortcuts: { title: "Keyboard shortcuts", icon: "keyboard", render: () => h("div.stack",
    h("p.muted", "Every Free app works with a keyboard, a TV remote or a game controller. These work across the suite; inside an app press ? to see all of its shortcuts."),
    h("h2", "Everywhere"), keyTable(SUITE_KEYS),
    h("h2", "On this page"), keyTable([["/", "Search apps and screens"], ["Enter", "Open the first result"], [device.apple ? "⌘ K" : "Ctrl + K", "Command palette"]]),
    ...apps.filter((a) => APP_KEYS[a.id]).map((a) => h("div.stack.app-keys", h("h2.row", appIcon(a, 28), a.name), keyTable(APP_KEYS[a.id])))) },

  privacy: { title: "Privacy", icon: "shield", render: () => h("div.stack.prose",
    h("p.lead", "Short version: there's nothing to collect, because there are no accounts and no servers of ours. Everything you save stays on this device."),
    h("h2", "What we collect"),
    h("p", "Nothing. FreeCore has no analytics, no advertising, no cookies, no fingerprinting and no crash reporting. The apps are static files served by GitHub Pages; GitHub sees ordinary web requests when the pages download, like any website host."),
    h("h2", "Where your stuff lives"),
    h("ul",
      h("li", h("strong", "On this device only. "), "Settings, libraries, playlists, places, watch and reading progress, notes, photos and game progress are kept in your browser's storage (localStorage, IndexedDB and the offline cache) for this site."),
      h("li", h("strong", "Nothing is uploaded. "), "There's no cloud copy. To move to a new device, use ", h("a", { href: "#", onclick: (e) => { e.preventDefault(); backupDialog(); } }, "Backup & move"), ": one file you keep."),
      h("li", h("strong", "You can see and delete it. "), h("a", { href: "#/storage" }, "Storage"), " shows what each app keeps; clearing this site's data in your browser removes all of it.")),
    h("h2", "When an app goes online"),
    h("p", "Some features fetch public content directly from free services. Your device talks to them like any website (they see your IP address and what you ask for), but they get no account, no identifier and nothing from your library:"),
    h("ul.services",
      h("li", h("strong", "FreeMusic: "), "radio-browser.info (station directory), the Internet Archive and LibriVox (free music and audiobooks), LRCLIB (lyrics), MusicBrainz / Cover Art Archive (artwork), podcast feeds you add."),
      h("li", h("strong", "FreeMaps: "), "OpenStreetMap tiles, Photon / Nominatim (search), FOSSGIS OSRM and Valhalla (routes), Transitous (transit), Open-Meteo (weather), Esri (satellite)."),
      h("li", h("strong", "FreeVideo: "), "the Internet Archive, NASA, Wikimedia Commons, PeerTube, and your own media server if you add one."),
      h("li", h("strong", "FreeWeather: "), "Open-Meteo (forecasts, air quality), RainViewer (radar), NOAA and national weather services (alerts)."),
      h("li", h("strong", "FreeBooks: "), "Project Gutenberg / Gutendex, Standard Ebooks, Open Library, Wikisource and Wiktionary when you search, download or look up a word."),
      h("li", h("strong", "FreeTools: "), "a public exchange-rate feed for the currency converter."),
      h("li", h("strong", "FreeNotes, FreePhotos, FreeGames, FreeArithmetic: "), "work entirely on your device (FreePhotos only loads map tiles for its places map)."),
      h("li", h("strong", "FreeMessenger: "), "messages go through its relay to reach the other person; see FreeMessenger's own page for details.")),
    h("h2", "Permissions"),
    h("p", "Location, camera, microphone and notifications are only requested when you use a feature that needs them, and only used on your device. You can revoke them any time in your browser's site settings."),
    h("p.small.muted", "Questions or concerns? Open an issue on GitHub. The full source is public, so anyone can check all of this.")) },

  accessibility: { title: "Accessibility", icon: "accessibility", render: () => h("div.stack.prose",
    h("p.lead", "FreeCore aims to meet WCAG 2.2 level AA in every app. We haven't had a formal audit, so here's an honest picture of what works and what doesn't yet."),
    h("h2", "What's built in"),
    h("ul",
      h("li", h("strong", "Keyboard: "), "everything works without a mouse; Ctrl+K reaches any action, ? lists each app's shortcuts. ", h("a", { href: "#/shortcuts" }, "Shortcut list")),
      h("li", h("strong", "Screen readers: "), "buttons and icons have labels, dialogs are announced and keep focus, status messages are spoken through live regions."),
      h("li", h("strong", "Seeing: "), "high-contrast theme, dark and black themes, text size from 85% to 160%, an extra-readable font, and the apps reflow down to 320 px wide."),
      h("li", h("strong", "Motion: "), "animations follow your system's reduce-motion setting, or turn them off in Settings → This device. Celebrations like confetti are skipped."),
      h("li", h("strong", "Remote, controller, switch-style use: "), "arrow keys / D-pad move between controls spatially, OK chooses, Back goes back."),
      h("li", h("strong", "Hearing: "), "FreeVideo shows subtitles and lets you style and time them; FreeMusic shows synced lyrics."),
      h("li", h("strong", "Reading: "), "FreeBooks reads aloud, with adjustable fonts, spacing and colours.")),
    h("div.row.wrap", h("button.btn", { type: "button", onclick: () => openSettings("hub") }, ic("settings"), "Open Settings (theme, text size, motion)")),
    h("h2", "Known limitations"),
    h("ul",
      h("li", "Map canvases (FreeMaps, weather radar) can't be fully described to screen readers; search, directions and saved places are available as lists."),
      h("li", "Some arcade games need quick reactions; most games have slower or turn-based modes."),
      h("li", "Content from outside services (film descriptions, ebook files, radio stream names) may lack captions or proper structure.")),
    h("h2", "Tell us"),
    h("p", "If something gets in your way, please open an issue on ", h("a", { href: "https://github.com/A-Hackers-Guide/FreeCore/issues" }, "GitHub"), ". Accessibility bugs are treated as bugs, not feature requests.")) },

  storage: { title: "Storage on this device", icon: "storage", render: () => {
    const box = h("div.stack", h("div.loading", h("span.spinner"), "Measuring…"));
    renderStorage(box);
    return box;
  } },

  news: { title: "What's new", icon: "star", render: () => newsList() },
};

async function renderStorage(box) {
  const [info, rows] = await Promise.all([storageInfo(), safe(() => storageByApp(APPS), [])]);
  const max = Math.max(1, ...rows.map((r) => r.total));
  const persistBtn = h("button.btn.sm", { type: "button", onclick: async () => {
    const ok = await persistStorage();
    toast(ok ? "Protected: the browser won't clear Free apps' data to free up space." : "Your browser didn't allow it. Installing an app usually does.");
    if (ok) renderStorage(box);
  } }, ic("shield"), "Protect from clean-up");
  box.replaceChildren(
    h("div.card.stack",
      info.quota ? h("p", h("strong", fmt.bytes(info.used)), ` used of ${fmt.bytes(info.quota)} your browser allows this site.`) : h("p", "Your browser doesn't report how much space is used."),
      info.quota ? progress(info.used / info.quota) : null,
      h("div.row.wrap", info.persisted ? h("span.badge", "Protected from automatic clean-up") : persistBtn,
        h("button.btn.ghost.sm", { type: "button", onclick: backupDialog }, ic("backup"), "Backup & move")),
      h("p.small.muted", "The browser's total also counts offline copies of the apps and downloaded media, so it's bigger than the sum below. Sizes per app are estimates.")),
    h("div.list.storage-list", rows.filter((r) => r.total || r.caches || r.app.id === "hub").sort((a, b) => b.total - a.total).map((r) => {
      const a = r.app, manage = STORAGE_LINKS[a.id];
      const bits = [r.local ? fmt.bytes(r.local) + " settings" : "", r.dbs.length ? fmt.bytes(r.db) + (r.dbs.some((d) => d.approx) ? " (approx.)" : "") + " in " + plural(r.dbs.reduce((n, d) => n + d.records, 0), "saved item") : "", r.caches ? plural(r.caches, "file") + " kept for offline use" : ""].filter(Boolean);
      return h("div.item", appIcon(a, 36),
        h("div.meta", h("div.title", a.name, h("span.small.muted", " " + fmt.bytes(r.total))), h("div.sub.wrap", bits.length ? formatList(bits, { type: "unit" }) : "Nothing saved yet"), progress(r.total / max)),
        a.id === "hub" ? null : h("a.btn.ghost.sm", { href: a.path + (manage || ""), title: manage ? `Manage ${a.name} storage` : `Open ${a.name}` }, manage ? "Manage" : "Open"));
    })),
    h("p.small.muted", "Nothing here leaves your device. To remove everything, clear this site's data in your browser's settings (make a backup first)."));
}

/* ------------------------------------------------------------- layout */

const home = h("div.hub-home",
  h("section.hero",
    h("h1", { html: "Everyday apps, <em>completely free.</em>" }),
    h("p", "FreeCore is a family of open-source apps for talking, listening, getting around, watching, reading, writing, learning, photos, games and everyday tools. No ads, no accounts, no tracking, and free for everyone, including the people who host it."),
    h("div.pills", ["No ads", "No sign-up", "Open source", "Works offline", "Every device"].map((t) => h("span.pill", { html: icon("check") + t })))),
  searchBar,
  recentRow,
  jump,
  todaySection,
  h("div.section", h("h2#apps-h", "The apps"), editBtn, resetBtn),
  grid,
  h("div.section", h("h2", "Get them as apps"), h("span.small.muted", device.label())),
  h("div.card.stack",
    h("p", device.form === "tv"
      ? "TVs can't install web apps, but every Free app runs full screen here with your remote."
      : device.standalone ? "You're using FreeCore as an installed app. Install the others the same way." : `Install each app on your ${device.mobile ? "Home Screen" : device.apple ? "Dock" : "computer"}: its own icon and window, full screen, works offline, and still 100% free.`),
    getApps, storageLine),
  h("div.section", h("h2", "Works on every device")),
  guide,
  h("div.section", h("h2", "What's new"), h("a.small", { href: "#/news" }, "See all")),
  newsList(6),
  h("div.section", h("h2", "Your stuff, your device")),
  h("div.card.row.wrap",
    ic("backup"),
    h("p.grow", "No accounts means nothing is stored on our side. Move everything (playlists, podcasts, places, watch history, profiles, settings) to a new phone or computer with one backup file."),
    h("div.row.wrap", h("a.btn", { href: "#/storage" }, "Storage"), h("button.btn.primary", { type: "button", onclick: backupDialog }, "Backup & move"))),
  h("div.section", h("h2", "Why FreeCore")),
  h("div.why", why.map(([i, t, d]) => h("div.card", ic(i), h("h3", t), h("p", d)))),
  h("div.section", h("h2", "Good to know")),
  h("div.more-links", Object.entries(PAGES).filter(([k]) => k !== "news").map(([k, p]) => h("a.more-link", { href: "#/" + k }, ic(p.icon), h("span", p.title)))));

const pageBox = h("div.hub-page", { hidden: true });
const main = h("main#main", { tabindex: "-1" }, home, pageBox);

document.body.append(h("div.hub",
  h("a.skip", { href: "#main", onclick: (e) => { e.preventDefault(); main.focus(); } }, "Skip to content"),
  h("header.hub-top",
    h("a.brand", { href: "./" }, h("span.logo", { html: icon("apps") }), "FreeCore"),
    net,
    installBtn,
    iconBtn("command", "Search actions (Ctrl+K)", openPalette, "cmd"),
    iconBtn("settings", "Settings", () => openSettings("hub"))),
  main,
  h("footer",
    h("span", "FreeCore · MIT License"),
    h("a", { href: "#/privacy" }, "Privacy"),
    h("a", { href: "#/accessibility" }, "Accessibility"),
    h("a", { href: "#/shortcuts" }, "Keyboard shortcuts"),
    h("a", { href: "#/storage" }, "Storage"),
    h("a", { href: "https://github.com/A-Hackers-Guide/FreeCore" }, "Source on GitHub"),
    h("a", { href: "https://github.com/A-Hackers-Guide/FreeMessenger" }, "FreeMessenger source"),
    h("a", { href: "https://a-hackers-guide.github.io/" }, "More from A Hacker's Guide"),
    h("span", "Map data © OpenStreetMap contributors · Radio directory by radio-browser.info · Films & music via the Internet Archive · Weather by Open-Meteo · NASA media is public domain"))));

// Tiny hash router for the info pages: #/privacy, #/accessibility, #/shortcuts, #/storage, #/news.
let lastScroll = 0;
function route() {
  const key = location.hash.replace(/^#\/?/, "").split("?")[0];
  const page = PAGES[key];
  if (!page) {
    const wasPage = !pageBox.hidden;
    pageBox.hidden = true; home.hidden = false;
    document.title = "FreeCore: free apps for everything";
    if (wasPage) { scrollTo(0, lastScroll); renderToday(); renderRecent(); }
    return;
  }
  if (pageBox.hidden) lastScroll = scrollY;
  home.hidden = true; pageBox.hidden = false;
  document.title = page.title + " · FreeCore";
  const head = h("h1", { tabindex: "-1" }, page.title);
  pageBox.replaceChildren(h("div.page-head", h("a.btn.ghost.sm", { href: "#", onclick: (e) => { e.preventDefault(); goHome(); } }, ic("back"), "All apps"), head), page.render());
  scrollTo(0, 0);
  head.focus({ preventScroll: true });
}
const goHome = () => { history.pushState(null, "", location.pathname + location.search); route(); };
addEventListener("hashchange", route);
// Remote / controller Back on a sub-page returns to the hub home.
addEventListener("fc:back", (e) => { if (!pageBox.hidden && !document.querySelector(".backdrop")) { e.preventDefault(); goHome(); } });

for (const [k, p] of Object.entries(PAGES)) registerCommand({ id: "hub:" + k, label: p.title, icon: p.icon, keywords: ["freecore", "hub", k], run: () => { location.hash = "/" + k; } });
registerCommand({ id: "hub:backup", label: "Backup all Free apps", icon: "backup", run: backupDialog });
registerCommand({ id: "hub:arrange", label: "Arrange and pin apps", icon: "drag", keywords: ["order", "favourite", "pin", "reorder"], run: () => { goHome(); if (!editing) editBtn.click(); document.getElementById("apps-h").scrollIntoView(); } });
registerCommand({ id: "hub:today", label: "Show or hide Today", icon: "today", keywords: ["dashboard", "continue"], run: () => { shared.set("hub.today", shared.get("hub.today", true) === false); renderToday(); } });

renderGrid();
renderRecent();
renderToday();
route();

if (/[?&]installed/.test(location.search)) toast("Installed.");
