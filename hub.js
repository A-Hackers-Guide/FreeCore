import {
  h, icon, iconBtn, APPS, appIcon, boot, openSettings, install, canInstall, applyTheme, device, installSteps, storageInfo, persistStorage, fmt, toast,
  openPalette, backupDialog, registerCommand, shortcut, shared, LINKS, STORAGE_LINKS, recentApps, storageByApp, peekDB, plural, formatList,
  menu, dialog, showQR, clearAppData, backupApps, appOfKey, dataSaver, devicePrefs, setDevicePref, settings,
  messengerStatus, onMessengerStatus, unreadLabel, safeAvatar, readSummary, clearSummary,
} from "./core/core.js";
import { cleanIf } from "./core/clean.js";

boot("hub");
applyTheme();

const apps = APPS.filter((a) => a.id !== "hub");
const byId = Object.fromEntries(APPS.map((a) => [a.id, a]));
const byName = Object.fromEntries(APPS.map((a) => [a.name, a]));
// The home-screen shortcut to FreeMessenger: manifest shortcuts must stay in
// this app's scope (/FreeCore/), so it comes here and goes on.
if (location.search === "?open=messenger" && byId.messenger) location.replace(byId.messenger.path);
const ic = (name) => h("span", { html: icon(name), style: "display:contents" });
const safe = async (fn, fallback = null) => { try { return await fn(); } catch { return fallback; } };
const safeSync = (fn, fallback = null) => { try { return fn(); } catch { return fallback; } };
const readLS = (k, def = null) => { try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch { return def; } };
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (key, n) => { const [y, m, d] = key.split("-").map(Number); return ymd(new Date(y, m - 1, d + n)); };
// Text read from storage: only strings and numbers are shown, and always as text
// (a restored record's "title" could be an object, which h() would read as attributes).
const txt = (v, def = "") => (typeof v === "string" ? v : typeof v === "number" && Number.isFinite(v) ? String(v) : def);
const ids = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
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
  net.replaceChildren(ic(on ? "wifi" : "wifiOff"), h("span.net-text", on ? (ready ? "Online · ready offline" : "Online") : "Offline · saved things still work"));
  net.title = on ? (ready ? "This page is saved on your device and opens without a connection." : "Connected.") : "No connection. Everything saved on this device keeps working.";
};
addEventListener("online", paintNet); addEventListener("offline", paintNet);
if (navigator.serviceWorker) navigator.serviceWorker.addEventListener("controllerchange", paintNet);
paintNet();

/* --------------------------------------------------------- FreeMessenger */
// Read only from the messenger's presence bridge (core/messenger.js): signed in
// or not, an unread count and, if the user allows it there, up to 8 recent
// chats' names and avatars. Everything is cleaned by core first (counts clamped,
// names plain text, avatars only data:image / this site's blob: / same-origin)
// and shown here as text. Nothing is sent from the hub: links open FreeMessenger,
// which asks the user before anything goes out.
const MSG = byId.messenger;
let msgStatus = messengerStatus();
const msgBadge = h("span.badge.msg-unread", { hidden: true, role: "status" });
const msgSection = h("section.today-card.messenger-card", { style: { "--c": MSG ? MSG.color : "" }, "aria-label": "Messages" });
function paintMessenger() {
  const st = msgStatus, n = st.signedIn ? st.unread : 0;
  msgBadge.hidden = !n;
  msgBadge.textContent = n ? unreadLabel(n) : "";
  msgBadge.setAttribute("aria-label", n ? plural(n, "unread message") : "");
  msgBadge.title = n ? plural(n, "unread message") : "";
  if (!MSG || !st.signedIn) { msgSection.replaceChildren(); return; }
  const chatLink = (c) => h("a.today-row.msg-chat", { href: MSG.path + "?to=" + encodeURIComponent(c.token), title: "Open your chat with " + c.name },
    c.avatar && safeAvatar(c.avatar) ? h("img.msg-avatar", { src: safeAvatar(c.avatar), alt: "", width: 28, height: 28, loading: "lazy", style: { width: "28px", height: "28px", borderRadius: "50%", objectFit: "cover", flex: "none" } })
      : h("span.msg-avatar", { "aria-hidden": "true", style: { width: "28px", height: "28px", borderRadius: "50%", display: "inline-grid", placeItems: "center", flex: "none", background: "var(--line)", fontWeight: "700" } }, (Array.from(c.name)[0] || "?").toUpperCase()),
    h("span.grow", h("span.t", c.name)));
  msgSection.replaceChildren(
    h("header", appIcon(MSG, 26), h("h3", "Messages"), h("a.small", { href: MSG.path, "aria-label": "Messages: open FreeMessenger" }, "Open")),
    h("p.s", n ? plural(n, "unread message") : "No unread messages"),
    st.chats.length ? h("div.today-list.msg-chats", st.chats.slice(0, 4).map(chatLink)) : null,
    h("div.row.wrap", h("a.btn.sm.primary", { href: MSG.path + "?action=new" }, ic("chat"), "Message someone"), h("a.btn.sm.ghost", { href: MSG.path }, "Open chats")));
}
paintMessenger();
onMessengerStatus((st) => {
  const had = msgStatus.signedIn;
  msgStatus = st;
  paintMessenger();
  if (had !== st.signedIn && !home.hidden) renderToday();
}, { now: false });

/* ---------------------------------------------- pinned & ordered apps */

const pinned = () => ids(shared.get("hub.pinned", [])).filter((id) => byId[id]);
const savedOrder = () => ids(shared.get("hub.order", [])).filter((id) => byId[id]);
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
      h("h3", h("a.app-link", { href: a.path }, a.name), a.soon ? h("span.badge", "Being built") : null, a.id === "messenger" ? msgBadge : null, isPinned ? h("span.pin-mark", { title: "Pinned", html: icon("pin") }) : null),
      h("p", a.desc),
      h("span.go", "Open ", ic("back")),
      h("div.card-tools",
        iconBtn(isPinned ? "pin" : "starOutline", isPinned ? `Unpin ${a.name}` : `Pin ${a.name} to the top`, () => togglePin(a), "sm pin-btn" + (isPinned ? " on" : "")),
        editing ? iconBtn("back", `Move ${a.name} earlier`, () => move(a, -1), "sm move-l") : null,
        editing ? iconBtn("back", `Move ${a.name} later`, () => move(a, 1), "sm move-r") : null,
        editing ? null : (() => { const b = iconBtn("more", `More for ${a.name}`, (e) => appMenu(a, e.currentTarget), "sm more-btn"); b.setAttribute("aria-haspopup", "menu"); return b; })()));
  }));
  grid.querySelectorAll(".move-l").forEach((b, i) => { const a = shown[i]; const l = orderedApps(); const k = l.indexOf(a); b.disabled = !(k > 0 && p.includes(l[k - 1].id) === p.includes(a.id)); });
  grid.querySelectorAll(".move-r").forEach((b, i) => { const a = shown[i]; const l = orderedApps(); const k = l.indexOf(a); b.disabled = !(k < l.length - 1 && p.includes(l[k + 1].id) === p.includes(a.id)); });
  if (!shown.length) grid.append(h("div.empty", ic("search"), h("p", `No app matches "${searchInput.value.trim()}".`)));
  // Screen readers hear how many results the search found (only while searching).
  resultsNote.textContent = q ? `${plural(shown.length, "app")}, ${plural(linkMatches(q).length, "screen")} found.` : "";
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

/* ------------------------------------------- per-app actions (⋯ menu) */

const appUrl = (a, hash = "") => new URL(a.path + hash, location.href).href;
const hasData = (a) => backupApps.includes(a.id) && a.id !== "hub";
function appMenu(a, anchor) {
  const p = pinned().includes(a.id);
  menu(anchor, [
    { label: "Open " + a.name, icon: "link", onclick: () => { location.href = a.path; } },
    { label: p ? "Unpin" : "Pin to the top", icon: p ? "pin" : "starOutline", onclick: () => togglePin(a) },
    { label: "QR code to open on another device", icon: "share", onclick: () => showQR({ url: appUrl(a), title: a.name }) },
    { label: `Changes in ${a.name}`, icon: "history", onclick: () => { location.hash = "/changelog?app=" + a.id; } },
    device.standalone || device.form === "tv" ? null : { label: "Install " + a.name, icon: "install", onclick: () => { location.href = a.path + "?install"; } },
    a.id === "messenger" ? null : { label: "Save for offline use", icon: "download", onclick: () => saveOffline(a) },
    hasData(a) ? "-" : null,
    hasData(a) ? { label: `Back up ${a.name}'s data`, icon: "backup", onclick: () => backupDialog({ apps: [a.id] }) } : null,
    hasData(a) ? { label: `Clear ${a.name}'s data…`, icon: "delete", danger: true, onclick: () => clearDialog(a) } : null,
  ]);
}

// What one app keeps on this device (counts only; nothing is read out).
async function appFootprint(a) {
  const keys = [];
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (appOfKey(k) === a.id) keys.push(k); } } catch {}
  const dbs = await safe(async () => indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name).filter((n) => appOfKey(n) === a.id) : null, null);
  const cacheNames = await safe(async () => self.caches ? (await caches.keys()).filter((k) => appOfKey(k) === a.id) : [], []);
  return { keys: keys.length, dbs, caches: cacheNames.length };
}

async function clearDialog(a) {
  const f = await appFootprint(a);
  if (!f.keys && f.dbs && !f.dbs.length && !f.caches) { dialog({ title: `Nothing to clear`, body: `${a.name} has nothing saved on this device right now.` }); return; }
  const what = [f.keys ? plural(f.keys, "setting") : "", f.dbs ? (f.dbs.length ? plural(f.dbs.length, "database") : "") : "its databases"].filter(Boolean);
  const offline = h("input", { type: "checkbox" });
  const body = h("div.stack",
    h("p", what.length ? `This removes ${formatList(what)} that ${a.name} saved on this device: its library, history, progress and settings for that app.` : `${a.name} has nothing saved on this device right now.`),
    h("p", h("strong", "This can't be undone. "), "Other Free apps aren't touched. Make a backup first if you might want it back."),
    f.caches ? h("label.row.clear-offline", offline, h("span", `Also remove the offline copy of ${a.name} (it downloads again next time you open it)`)) : null);
  const how = await dialog({ title: `Clear ${a.name}'s data?`, body,
    actions: [{ label: "Cancel" }, { label: "Back up first", value: "backup" }, { label: "Clear data", value: "clear", danger: true }] });
  if (how === "backup") return backupDialog({ apps: [a.id] });
  if (how !== "clear") return;
  try {
    const r = await clearAppData(a.id, { offline: offline.checked });
    clearSummary(a.id); // its Today-strip summary (fc-summary:<id>) goes too
    const done = [r.keys ? plural(r.keys, "setting") : "", r.dbs.length ? plural(r.dbs.length, "database") : "", r.caches ? "the offline copy" : ""].filter(Boolean);
    toast(done.length ? `Cleared ${formatList(done)} from ${a.name}.` : `${a.name} had nothing to clear.`);
    if (r.blocked.length) toast(`Close ${a.name}'s other tabs to finish clearing it.`, { ms: 8000 });
    renderToday();
    if (location.hash.startsWith("#/storage") || location.hash.startsWith("#/health")) route(true);
  } catch (e) { toast(e.message || "Couldn't clear that app."); }
}

// Install an app's service worker from here so it opens without a connection.
// Same origin only: the app's own sw.js caches its files and the shared core.
async function saveOffline(a, { quiet = false } = {}) {
  if (!navigator.serviceWorker || location.protocol === "file:") { if (!quiet) toast("This browser can't save apps for offline use."); return false; }
  try {
    const reg = await navigator.serviceWorker.register(a.path + "sw.js", { scope: a.path, updateViaCache: "none" });
    const w = reg.installing || reg.waiting;
    if (w && w.state !== "activated") await new Promise((res) => { const t = setTimeout(res, 20000); w.addEventListener("statechange", () => { if (w.state === "activated" || w.state === "redundant") { clearTimeout(t); res(); } }); });
    if (!quiet) toast(`${a.name} is saved for offline use.`);
    return true;
  } catch { if (!quiet) toast(`Couldn't save ${a.name} for offline use.`); return false; }
}

/* ------------------------------------------------- search + jump to */

const resultsNote = h("p.sr-only", { role: "status", "aria-live": "polite" });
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

const searchBar = h("div.hub-search", { role: "search" },
  ic("search"), searchInput, resultsNote,
  h("button.kbd-btn", { type: "button", onclick: openPalette, title: "Search every action (command palette)", "aria-label": "Open the command palette" }, h("span.kbd-icon", { html: icon("command") }), h("kbd.badge", device.apple ? "⌘K" : "Ctrl K")));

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
const progress = (frac, label = "Progress") => h("span.bar", { role: "progressbar", "aria-label": label, "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.round(frac * 100)) }, h("i", { style: { width: Math.max(2, Math.min(100, frac * 100)) + "%" } }));

const readers = {
  // Signed in to FreeMessenger on this device: unread count, "Message someone".
  async messenger() {
    paintMessenger(); // msgStatus is kept current by onMessengerStatus (storage events + the bridge channel)
    return msgStatus.signedIn && MSG ? msgSection : null;
  },
  // Today's study: FreeBooks flashcards due, FreeArithmetic reviews due + warm-up streak, and a Study Mix "continue" line.
  // All read-only (core/decks.js dueCount, peekDB: neither creates nor upgrades a database), loaded only now, after first paint.
  async study() {
    const [{ dueCount }, { studyCardModel, mathStudy, mixCandidates }] = await Promise.all([import("./core/decks.js"), import("./core/study-today.js")]);
    const books = hasDB("freebooks") ? await safe(() => dueCount(), null) : null;
    let math = null;
    if (hasDB("freearithmetic")) {
      const active = await peek("freearithmetic", "meta", "active");
      const p = typeof active === "string" ? await peek("freearithmetic", "profiles", active) : null;
      math = safeSync(() => mathStudy(p));
    }
    let mix = null;
    for (const c of safeSync(() => mixCandidates(readLS("freemusic.studymix", null)), [])) {
      if (c.bookId === "sample-study") { mix = { ...c, title: "Sample" }; break; }
      const b = await peek("freebooks", "books", c.bookId);
      if (b && typeof b === "object" && txt(b.title)) { mix = { ...c, title: txt(b.title).slice(0, 80) }; break; }
    }
    const m = studyCardModel({ books, math, mix });
    if (!m) return null;
    return h("section.today-card.study-card", { "aria-label": "Today's study", dataset: { total: String(m.total) } },
      h("header", h("span.app-icon", { html: icon("task") }), h("h3", "Today's study")),
      h("div.today-list", m.rows.map((r) => { const a = byId[r.app]; return a ? h("a.today-row", { href: a.path + r.route, dataset: { act: r.id }, style: { "--c": a.color }, "aria-label": cleanIf(`${r.title}${r.sub ? ", " + r.sub : ""} (${a.name})`) },
        appIcon(a, 22), h("span.grow", h("span.t", cleanIf(r.title)), r.sub ? h("span.s", cleanIf(r.sub)) : null)) : null; })));
  },
  async video() {
    const prof = readLS("freevideo.profile", "main") || "main";
    const all = readLS(prof === "main" ? "freevideo.resume" : `freevideo.p.${prof}.resume`, null);
    if (!all || typeof all !== "object") return null;
    const items = Object.values(all).filter((x) => x && txt(x.title) && x.pos > 0).sort((a, b) => (+b.at || 0) - (+a.at || 0)).slice(0, 3);
    if (!items.length) return null;
    const v = byId.video;
    return todayCard("video", "Continue watching", h("div.today-list", items.map((x) =>
      h("a.today-row", { href: v.path + (x.href && String(x.href).startsWith("#/") ? x.href : "") },
        h("span.grow", h("span.t", cleanIf(txt(x.title))), h("span.s", x.dur ? `${fmt.time(x.pos)} of ${fmt.time(x.dur)}` : fmt.time(x.pos) + " in"), x.dur ? progress(x.pos / x.dur, "Watched") : null)))), { href: "#/continue" });
  },
  async music() {
    const s = readLS("freemusic.session", null);
    const cur = s && Array.isArray(s.queue) ? s.queue[s.index | 0] : null;
    const last = cur || (readLS("freemusic.history", []) || [])[0];
    if (!last || !txt(last.title)) return null;
    const live = last.kind === "radio" || last.kind === "url";
    const sub = [cleanIf(txt(last.artist) || txt(last.album)), live ? "Live radio" : last.kind === "podcast" ? "Podcast" : last.kind === "book" ? "Audiobook" : ""].filter(Boolean).join(" · ");
    const more = cur && s.queue.length > 1 ? plural(s.queue.length - 1, "more in the queue", "more in the queue") : "";
    return todayCard("music", live ? "Listen again" : "Continue listening", h("a.today-row", { href: byId.music.path + "#/now" },
      h("span.grow", h("span.t", cleanIf(txt(last.title))), h("span.s", [sub, more].filter(Boolean).join(" · ") || "Tap to pick up where you left off"))), { href: "#/now" });
  },
  async books() {
    const prog = await peek("freebooks", "progress", undefined, { entries: true });
    if (!prog || !prog.length) return null;
    const open = prog.filter(([, p]) => p && p.updated && (p.pct || 0) < 0.995).sort((a, b) => b[1].updated - a[1].updated).slice(0, 2);
    if (!open.length) return null;
    const rows = [];
    for (const [id, p] of open) {
      const b = await peek("freebooks", "books", id);
      if (!b || !txt(b.title)) continue;
      rows.push(h("a.today-row", { href: byId.books.path + "#/read/" + encodeURIComponent(txt(id)) },
        h("span.grow", h("span.t", cleanIf(txt(b.title))), h("span.s", [cleanIf(txt(b.author)), Math.floor((p.pct || 0) * 100) + "% read"].filter(Boolean).join(" · ")), progress(p.pct || 0, "Read"))));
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
          h("span.grow", h("span.t", txt(t.title, "Untitled task") || "Untitled task"), t.due < today ? h("span.s.late", "Overdue · " + txt(t.due)) : t.time ? h("span.s", txt(t.time)) : null))),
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
    if (!c || c.temperature_2m == null || !Number.isFinite(+c.temperature_2m)) return null;
    // Same units as FreeWeather and its Today-strip line (its own °C/°F choice,
    // else the suite's Units setting), not the units the forecast was saved in.
    const u = weatherUnits(settings.get("units"), readLS("freeweather.units", {}));
    const tf = recTempFn(rec.v, u.temp);
    const d = rec.v.daily;
    let hiLo = "";
    if (d && Array.isArray(d.time) && Array.isArray(d.temperature_2m_max) && Array.isArray(d.temperature_2m_min)) {
      const i = d.time.findIndex((t) => ymd(new Date(t * 1000)) === ymd());
      if (i >= 0 && Number.isFinite(+d.temperature_2m_max[i]) && Number.isFinite(+d.temperature_2m_min[i])) hiLo = `High ${tf(d.temperature_2m_max[i])}° · Low ${tf(d.temperature_2m_min[i])}°`;
    }
    const age = Date.now() - rec.t;
    return todayCard("weather", txt(place.name) || "Weather", h("a.today-row.weather", { href: byId.weather.path + "#/" },
      h("span.big", tf(c.temperature_2m) + (u.temp === "f" ? "°F" : "°C")),
      h("span.grow", h("span.t", wmoText(c.weather_code) || "Now"), h("span.s", [hiLo, (age > 3 * 3600e3 ? "Saved " : "Updated ") + fmt.ago(rec.t)].filter(Boolean).join(" · ")))), { href: "#/" });
  },
  // Only shown when the browser's space for Free apps is nearly used up.
  async storage() {
    const s = await storageInfo();
    if (!s.quota || s.used / s.quota < 0.85) return null;
    return h("section.today-card.warn-card", { "aria-label": "Storage almost full" },
      h("header", h("span.app-icon.warn", { html: icon("storage") }), h("h3", "Storage almost full"), h("a.small", { href: "#/storage" }, "Manage")),
      h("p.s", `Free apps are using ${fmt.bytes(s.used)} of the ${fmt.bytes(s.quota)} this browser allows. ${s.persisted ? "" : "The browser may clear offline data to make room. "}See what each app keeps, or clear one app's downloads.`),
      progress(s.used / s.quota, "Storage used"));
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
        rows.push(["math", (txt(p.name) ? txt(p.name) + "'s " : "") + "learning", n, !!(p.days[today] && p.days[today].q > 0), "#/daily"]);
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

// Weather units as FreeWeather resolves them (FreeWeather/units.js
// resolveUnits): a per-unit choice stored by FreeWeather ("freeweather.units",
// "auto" or missing = follow the suite) wins over the suite's Units setting.
// Values come from storage, so only known choices count.
const WX_UNITS = { temp: ["c", "f"], wind: ["kmh", "mph", "ms", "kn", "bft"], precip: ["mm", "in"] };
export function weatherUnits(suite, over) {
  const imp = suite === "imperial", o = over && typeof over === "object" ? over : {};
  const pick = (k, metric, imperial) => (WX_UNITS[k].includes(o[k]) ? o[k] : imp ? imperial : metric);
  return { temp: pick("temp", "c", "f"), wind: pick("wind", "kmh", "mph"), precip: pick("precip", "mm", "in") };
}
// Rounds a temperature from a saved forecast into the wanted unit ("c"/"f"),
// reading the unit the forecast was saved in (Open-Meteo's current_units;
// FreeWeather saves °C) so it is never converted twice.
export function recTempFn(v, want) {
  const saved = String((v && (v.current_units || v.daily_units) && ((v.current_units || {}).temperature_2m || (v.daily_units || {}).temperature_2m_max)) || "°C");
  const fromF = /F/i.test(saved);
  return (x) => {
    const n = +x;
    if (!Number.isFinite(n)) return "–";
    const c = fromF ? (n - 32) / 1.8 : n;
    return String(Math.round(want === "f" ? c * 1.8 + 32 : c));
  };
}

// The Today strip: one line per app, read ONLY from the small text summaries
// the apps publish (core/intents.js publishSummary, localStorage
// "fc-summary:<app>"): the next calendar event, the weather for the current
// place, and what you were watching, listening to and reading. readSummary
// checks everything (text only, at most 3 items, each link the app's own
// #/ route, nothing stale or from the future); anything else is skipped.
const STRIP = [
  ["notes", "Next", 7 * 864e5], ["weather", "Weather", 12 * 3600e3], ["video", "Watching", 14 * 864e5],
  ["music", "Listening", 14 * 864e5], ["books", "Reading", 30 * 864e5],
];
export function todayStrip({ now = Date.now() } = {}) {
  const items = [];
  for (const [app, what, maxAge] of STRIP) {
    const a = byId[app];
    const s = a && readSummary(app, { now, maxAge });
    if (!s) continue;
    const it = s.items[0];
    items.push(h("a.today-row.strip-item", { href: it.url, dataset: { app }, title: cleanIf(`${what}${it.sub ? " · " + it.sub : ""}: ${it.title}`), "aria-label": cleanIf(`${what}: ${it.title}${it.sub ? ", " + it.sub : ""} (${a.name})`),
      style: { "--c": a.color, flex: "0 0 auto", width: "min(250px, 72vw)", margin: "0", background: "var(--panel)", border: "1px solid var(--line)", scrollSnapAlign: "start" } },
      appIcon(a, 22), h("span.grow", h("span.s", what + (it.sub ? " · " + cleanIf(it.sub) : "")), h("span.t", cleanIf(it.title)))));
  }
  return items.length ? h("nav.today-strip", { "aria-label": "At a glance", style: { display: "flex", gap: "8px", overflowX: "auto", padding: "2px 2px 10px", scrollSnapType: "x proximity" } }, items) : null;
}

// Not a live region: Today re-renders whenever the tab comes back, which would be noisy.
const todayWrap = h("div.today-grid");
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
  const strip = safeSync(() => todayStrip());
  if (strip) todaySection.append(strip);
  todaySection.append(todayWrap);
  if (!todayWrap.children.length) todayWrap.replaceChildren(h("div.skeleton.today-skel", { "aria-hidden": "true" }), h("div.skeleton.today-skel", { "aria-hidden": "true" }));
  todayWrap.setAttribute("aria-busy", "true");
  if (!dbNames) dbNames = await safe(async () => indexedDB.databases ? new Set((await indexedDB.databases()).map((d) => d.name)) : null);
  const cards = (await Promise.all(Object.values(readers).map((f) => safe(f)))).filter(Boolean);
  todayWrap.replaceChildren(...(cards.length ? cards : [h("div.today-empty", ic("today"),
    h("p", "Your day shows up here as you use the apps: what you were watching, listening to and reading, today's tasks, the weather for your place and your streaks."),
    h("p.small.muted", "It's read straight from this device. Nothing is collected or sent anywhere."))]));
  todayWrap.removeAttribute("aria-busy");
}
addEventListener("pageshow", (e) => { if (e.persisted) { renderToday(); renderRecent(); } });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !location.hash.slice(2)) { renderToday(); renderRecent(); } });

/* ------------------------------------------------------- what's new */

// Newest first. Shown on the hub (and #/news) so people discover features.
const NEWS = [
  ["FreeCore", "Back up or restore one app at a time, clear one app's data, QR codes to open any app on another device, a list of changes in each app, an offline check for every app, install steps per device, and a help overlay for keyboards, TV remotes and controllers (View button)."],
  ["FreeCore", "A Today view (continue watching, reading and listening, today's tasks, weather, streaks), pin and arrange your apps, search every app's screens from the hub, storage used by each app, and privacy, accessibility and keyboard pages."],
  ["Every app", "Ctrl+K now finds the main screens of every Free app: type \"radar\", \"calendar\" or \"podcasts\" from anywhere."],
  ["FreeArithmetic", "New app: every school subject for every grade, Pre-K to college, with 3,300+ skills, lessons, 98 interactive labs, practice, tests, games and printable worksheets."],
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
const seenNews = new Set(ids(shared.get("hub.newsSeen", null)));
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
// Built only when the install page opens (keeps the home screen quick to show).
const installGuideList = () => h("div.device-guide", PLATFORMS.map(([p, b, label]) => {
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

  news: { title: "What's new", icon: "star", render: () => h("div.stack", newsList(), h("p", h("a", { href: "#/changelog" }, "Every change, app by app"))) },

  install: { title: "Install on any device", icon: "install", render: () => h("div.stack",
    h("p.muted", device.form === "tv"
      ? "TVs can't install web apps, but every Free app runs full screen here with your remote. To use one on your phone, scan its code."
      : "Each Free app installs like a native app: its own icon and window, full screen, and it keeps working offline. Pick your device for the exact steps."),
    h("div.row.wrap",
      h("button.btn", { type: "button", onclick: () => showQR({ url: appUrl(byId.hub), title: "Open FreeCore on your phone" }) }, ic("share"), "QR code for this page"),
      device.standalone || device.form === "tv" ? null : h("button.btn.primary", { type: "button", onclick: () => install("hub") }, ic("install"), "Install FreeCore")),
    installGuideList(),
    h("h2", "Each app"),
    h("div.list.install-apps", apps.map((a) => h("div.item", appIcon(a, 36),
      h("div.meta", h("div.title", a.name), h("div.sub", a.id === "messenger" ? "Opens at its own address" : "Installs separately, with its own icon")),
      iconBtn("share", `QR code for ${a.name}`, () => showQR({ url: appUrl(a), title: a.name }), "sm"),
      device.standalone || device.form === "tv" ? null : h("a.btn.ghost.sm", { href: a.path + "?install" }, "Install"))))) },

  changelog: { title: "Changes in each app", icon: "history", render: (q) => { const box = h("div.stack", h("div.loading", h("span.spinner"), "Loading…")); renderChangelog(box, q.app); return box; } },

  health: { title: "Offline check", icon: "wifiOff", render: () => { const box = h("div.stack", h("div.loading", h("span.spinner"), "Checking each app…")); renderHealth(box); return box; } },
};

/* ------------------------------------------------- changes in each app */
// changelog.json is written by tools/make-changelog.mjs from the git history and
// shipped with the hub (same origin, cached for offline). Nothing is fetched elsewhere.
let changelogData = null;
async function renderChangelog(box, appId) {
  if (!changelogData) changelogData = await safe(async () => { const r = await fetch("changelog.json", { cache: "no-cache" }); if (!r.ok) throw 0; return r.json(); });
  const entries = (changelogData && Array.isArray(changelogData.entries) ? changelogData.entries : [])
    .filter((e) => e && typeof e.app === "string" && Object.hasOwn(byId, e.app) && typeof e.text === "string" && e.text && /^\d{4}-\d{2}-\d{2}$/.test(e.date))
    .map((e) => ({ app: e.app, text: e.text, date: e.date, round: Number.isInteger(e.round) ? e.round : null }));
  if (!entries.length) { box.replaceChildren(h("div.empty", ic("history"), h("p", "The list of changes isn't available right now. It's saved for offline use the first time it loads."))); return; }
  const present = [...new Set(entries.map((e) => e.app))];
  const order = ["hub", ...APPS.map((a) => a.id).filter((id) => id !== "hub")].filter((id) => present.includes(id));
  const sel = appId && present.includes(appId) ? appId : "";
  const shown = sel ? entries.filter((e) => e.app === sel) : entries;
  const label = (id) => (id === "hub" ? "FreeCore & every app" : byId[id].name);
  const chip = (id, text) => h("a.chip" + (sel === id ? ".on" : ""), { href: "#/changelog" + (id ? "?app=" + id : ""), "aria-current": sel === id ? "page" : null }, text);
  box.replaceChildren(
    h("p.muted", sel ? `What changed in ${label(sel)}, newest first.` : "What changed in every Free app, newest first. Pick an app to see only its changes."),
    h("nav.chips.wrap-chips", { "aria-label": "Filter by app" }, chip("", "All"), order.map((id) => chip(id, label(id)))),
    h("ol.list.changelog", shown.map((e) => {
      const a = byId[e.app];
      return h("li.item", { style: { "--c": a.color } }, appIcon(a, 32),
        h("div.meta", h("div.title", sel ? "" : label(e.app) + " ", e.round ? h("span.badge", "Round " + e.round) : null, h("time.small.muted", { datetime: e.date }, " " + new Date(e.date + "T12:00").toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }))),
          h("div.sub.wrap", e.text)));
    })),
    typeof changelogData.generated === "string" ? h("p.small.muted", "List updated " + changelogData.generated + ".") : null);
}

/* ---------------------------------------------------------- offline check */
const cacheBytes = async (cache, limit = 400) => {
  const reqs = await cache.keys();
  let bytes = 0, measured = 0;
  for (const r of reqs.slice(0, limit)) {
    const res = await cache.match(r);
    if (!res) continue;
    const len = +res.headers.get("content-length");
    if (len) bytes += len; else if (res.type !== "opaque") bytes += (await res.blob()).size;
    measured++;
  }
  return { count: reqs.length, bytes: measured && reqs.length > measured ? Math.round((bytes / measured) * reqs.length) : bytes, approx: reqs.length > measured };
};
async function appHealth(a, regs, cacheNames) {
  const scope = appUrl(a);
  const reg = regs.find((r) => r.scope === scope);
  const mine = cacheNames.filter((k) => appOfKey(k) === a.id);
  const shellName = mine.filter((k) => /-v\d+$/.test(k)).sort().pop();
  let shell = null, extra = { count: 0, bytes: 0, approx: false }, ready = false;
  if (shellName) {
    const c = await caches.open(shellName);
    shell = await cacheBytes(c);
    ready = !!((await c.match(a.path)) || (await c.match(a.path + "index.html")));
  }
  for (const k of mine.filter((k) => k !== shellName)) { const x = await cacheBytes(await caches.open(k), 150); extra.count += x.count; extra.bytes += x.bytes; extra.approx = extra.approx || x.approx; }
  return { a, reg, shellName, shell, extra, ready: ready && !!reg };
}
async function renderHealth(box) {
  if (!self.caches || !navigator.serviceWorker) { box.replaceChildren(h("p", "This browser can't keep apps for offline use (or this page isn't served securely).")); return; }
  const regs = await safe(() => navigator.serviceWorker.getRegistrations(), []);
  const cacheNames = await safe(() => caches.keys(), []);
  const list = [byId.hub, ...apps.filter((a) => a.id !== "messenger")];
  const rows = await Promise.all(list.map((a) => safe(() => appHealth(a, regs, cacheNames), { a, reg: null, shell: null, extra: { count: 0, bytes: 0 }, ready: false })));
  const [info] = await Promise.all([storageInfo()]);
  const okCount = rows.filter((r) => r.ready).length;
  const missing = rows.filter((r) => !r.ready && r.a.id !== "hub");
  const saveAll = h("button.btn.primary", { type: "button", disabled: !missing.length, onclick: async () => {
    saveAll.disabled = true; saveAll.lastChild.textContent = "Saving…";
    let n = 0;
    for (const r of missing) { if (await saveOffline(r.a, { quiet: true })) n++; saveAll.lastChild.textContent = `Saving… ${n} of ${missing.length}`; }
    toast(n ? `Saved ${plural(n, "app")} for offline use.` : "Couldn't save the apps for offline use.");
    renderHealth(box);
  } }, ic("download"), missing.length ? `Save the other ${plural(missing.length, "app")} for offline use` : "Every app is saved");
  const saver = h("input", { type: "checkbox", checked: dataSaver(), onchange: () => { setDevicePref("data", saver.checked ? "saver" : "auto"); toast(saver.checked ? "Data saver on in every Free app." : "Data saver follows your device again."); } });
  box.replaceChildren(
    h("div.card.stack",
      h("p", h("strong", `${okCount} of ${rows.length}`), " Free apps open without a connection on this device."),
      progress(okCount / rows.length, "Apps ready offline"),
      h("div.row.wrap", saveAll, info.persisted ? h("span.badge", "Protected from automatic clean-up") : h("button.btn.ghost", { type: "button", onclick: async () => { toast((await persistStorage()) ? "Protected from automatic clean-up." : "Your browser didn't allow it. Installing an app usually does."); renderHealth(box); } }, ic("shield"), "Protect from clean-up")),
      h("p.small.muted", "Saving an app downloads its own files from this site (about 1 to 11 MB each). Nothing else is sent or fetched.")),
    h("div.list.health-list", rows.map((r) => {
      const a = r.a;
      const status = r.ready ? "Ready offline" : r.reg ? "Saving or out of date" : "Not saved yet";
      const bits = [r.shell ? `App files ${fmt.bytes(r.shell.bytes)} (${plural(r.shell.count, "file")})` : "",
        r.extra.count ? `saved for offline viewing ${r.extra.approx ? "about " : ""}${fmt.bytes(r.extra.bytes)} (${plural(r.extra.count, "item")})` : ""].filter(Boolean);
      return h("div.item", appIcon(a, 36),
        h("div.meta", h("div.title", a.name, " ", h("span.badge" + (r.ready ? ".ok" : ".warn"), status)), h("div.sub.wrap", bits.length ? formatList(bits, { type: "unit" }) : "Nothing saved for offline use")),
        r.ready || a.id === "hub" ? null : h("button.btn.ghost.sm", { type: "button", onclick: async (e) => { e.currentTarget.disabled = true; await saveOffline(a); renderHealth(box); } }, "Save"));
    })),
    h("h2", "Data saver"),
    h("label.row.card", h("span.grow", h("strong", "Use less data in every Free app"), h("br"), h("span.small.muted", "Lighter images, no autoplaying previews or effects. Apps read this one setting.")), h("span.switch", saver, h("i"))),
    h("p.small.muted", "FreeMessenger lives at its own address; open it once to save it."));
}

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
        a.id === "hub" ? null : h("div.row.storage-actions",
          h("a.btn.ghost.sm", { href: a.path + (manage || ""), title: manage ? `Manage ${a.name} storage` : `Open ${a.name}` }, manage ? "Manage" : "Open"),
          hasData(a) ? iconBtn("more", `More for ${a.name}: back up or clear its data`, (e) => menu(e.currentTarget, [
            { label: `Back up ${a.name}'s data`, icon: "backup", onclick: () => backupDialog({ apps: [a.id] }) },
            { label: `Clear ${a.name}'s data…`, icon: "delete", danger: true, onclick: () => clearDialog(a) }]), "sm") : null));
    })),
    h("p.small.muted", "Nothing here leaves your device. Use ⋯ to back up or clear one app. To remove everything, clear this site's data in your browser's settings (make a backup first)."),
    h("p", h("a", { href: "#/health" }, "Which apps open offline?")));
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
  h("div.section", h("h2", "Works on every device"), h("a.small", { href: "#/install" }, "Install steps")),
  h("div.card.row.wrap.devices-card", ic("devices"),
    h("p.grow", "iPhone, iPad, Android, Windows, Mac, Linux, Chromebook, headsets and TVs. Each app adapts to the screen and works with touch, keyboard, remote or controller."),
    h("div.row.wrap", h("a.btn", { href: "#/install" }, "Install steps"), h("button.btn.ghost", { type: "button", onclick: () => showQR({ url: appUrl(byId.hub), title: "Open FreeCore on your phone" }) }, ic("share"), "Open on your phone"))),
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
let shownKey = "";
function route() {
  const [key, qs] = location.hash.replace(/^#\/?/, "").split("?");
  const page = PAGES[key];
  if (!page) {
    shownKey = "";
    const wasPage = !pageBox.hidden;
    pageBox.hidden = true; home.hidden = false;
    document.title = "FreeCore: free apps for everything";
    if (wasPage) { scrollTo(0, lastScroll); renderToday(); renderRecent(); }
    return;
  }
  if (pageBox.hidden) lastScroll = scrollY;
  // Same page again (a filter chip, or a refresh after clearing data): keep the
  // scroll position and put focus back on the control that was used.
  const same = shownKey === key, y = scrollY, focusHref = same && document.activeElement && document.activeElement.getAttribute("href");
  shownKey = key;
  home.hidden = true; pageBox.hidden = false;
  document.title = page.title + " · FreeCore";
  const head = h("h1", { tabindex: "-1" }, page.title);
  pageBox.replaceChildren(h("div.page-head", h("a.btn.ghost.sm", { href: "#", onclick: (e) => { e.preventDefault(); goHome(); } }, ic("back"), "All apps"), head), page.render(Object.fromEntries(new URLSearchParams(qs || ""))));
  if (same) {
    scrollTo(0, y);
    const again = focusHref && [...pageBox.querySelectorAll("a[href]")].find((x) => x.getAttribute("href") === focusHref);
    (again || head).focus({ preventScroll: true });
    return;
  }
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
