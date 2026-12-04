// FreeWeather: forecasts, rain radar, air quality, pollen, marine, ski,
// history and severe-weather hints for anywhere. Free, no account, no ads, no
// tracking. Entry point: shell, routes, data refresh, commands, shortcuts,
// settings, device modes (TV / watch / car / compact) and OS integrations.
import { h, icon, shell, makeRouter, boot, shortcut, extraSettings, registerCommand, toast, iconBtn, menu, device, gamepadMap, sendToMessenger, settings, confirmDialog, clear } from "../core/core.js";
import { store, UNIT_OPTS, units } from "./wx.js";
import * as places from "./places.js";
import * as data from "./data.js";
import { db } from "./api.js";
import { homePage, dayPage, share, placeUrl } from "./home.js";
import { placesPage, chartsPage, airPage, marinePage, skiPage, climatePage, comparePage, activitiesPage, alertsPage } from "./pages.js";
import { radarView } from "./radar.js";
import { tvPage, watchPage, carPage, compactPage } from "./modes.js";
import { shareText } from "./model.js";
import { empty, loading, go } from "./ui.js";
import { enableNotify, notifyOn } from "./alerts.js";

const MORE = [
  { href: "#/activities", label: "Best time to…", icon: "walk" },
  { href: "#/alerts", label: "Alerts", icon: "warning" },
  { href: "#/marine", label: "Marine & surf", icon: "straighten" },
  { href: "#/ski", label: "Ski & snow", icon: "cloud" },
  { href: "#/climate", label: "This day in history", icon: "history" },
  { href: "#/compare", label: "Compare places", icon: "listView" },
  { href: "#/car", label: "Car mode", icon: "car" },
  { href: "#/tv", label: "TV dashboard", icon: "tv" },
  { href: "#/compact", label: "Compact view", icon: "pip" },
];
const { main } = shell({
  app: "weather",
  nav: [
    { href: "#/", label: "Today", icon: "home", tab: true },
    { href: "#/radar", label: "Radar", icon: "map", tab: true },
    { href: "#/charts", label: "Graphs", icon: "equalizer", tab: true },
    { href: "#/air", label: "Air & pollen", short: "Air", icon: "globe", tab: true },
    { href: "#/places", label: "Places", icon: "place", tab: true },
    "-",
    { label: "Plan" },
    { href: "#/activities", label: "Best time to…", icon: "walk" },
    { href: "#/alerts", label: "Alerts", icon: "warning" },
    { href: "#/compare", label: "Compare places", icon: "listView" },
    { href: "#/climate", label: "This day in history", icon: "history" },
    "-",
    { label: "Outdoors" },
    { href: "#/marine", label: "Marine & surf", icon: "straighten" },
    { href: "#/ski", label: "Ski & snow", icon: "cloud" },
    "-",
    { href: "#/car", label: "Car mode", icon: "car" },
    { href: "#/tv", label: "TV dashboard", icon: "tv" },
  ],
  topActions: [iconBtn("menu", "More", (e) => menu(e, MORE.map((m) => ({ label: m.label, icon: m.icon, onclick: () => go(m.href) }))), "top-more")],
});
boot("weather");

/* --------------------------------------------------------------- data */
const DATA_ROUTES = new Set(["home", "full", "day", "charts", "air", "ski", "activities", "alerts", "tv", "car", "compact"]);
let refreshing = null;
function refresh(force = false) {
  const p = places.current();
  if (!p) return Promise.resolve();
  if (refreshing && !force) return refreshing;
  refreshing = data.load(p, { force }).catch((e) => {
    if (!data.get(p)) renderError(e);
    else if (force) toast(navigator.onLine === false ? "You're offline. Showing the last saved forecast." : "Couldn't update the forecast.");
  }).finally(() => { refreshing = null; });
  return refreshing;
}
function renderError() {
  clear(main).append(h("div.page", empty("wifiOff", "Couldn't load the forecast", navigator.onLine === false ? "You're offline and there's no saved forecast for this place yet." : "The weather service didn't answer. Try again in a moment.",
    h("button.btn.primary", { type: "button", onclick: () => { clear(main).append(loading()); refresh(true); } }, "Try again"), h("a.btn.ghost", { href: "#/places" }, "Places"))));
}
// Get what we have now (memory → offline cache), refreshing in the background when old.
async function getState(p) {
  let s = data.get(p) || await data.cachedOnly(p);
  if (!s || Date.now() - s.t > 10 * 60e3 || s.stale) refresh();
  return s;
}
const route = () => (location.hash.slice(2).split(/[/?]/)[0] || "home");
data.onData(async (p, s, kind) => {
  const cur = places.current();
  if (!cur || cur.id !== p.id) return;
  const r = route();
  if (!DATA_ROUTES.has(r)) return;
  if (kind === "extra" && !["home", "full", "air", "activities", "alerts", "tv"].includes(r)) return;
  const y = main.scrollTop;
  await router.render();
  main.scrollTop = y;
});
places.onPlaces(() => {
  const r = route();
  registerPlaceCommands();
  if (r === "places" || r === "compare" || r === "radar") return;
  router.render();
});

/* ------------------------------------------------------------- routes */
function welcome() {
  return h("div.page.welcome",
    h("div.welcome-hero", h("span.welcome-ic", { html: icon("cloud") }), h("h1", "Welcome to FreeWeather"),
      h("p.muted", "Forecasts, rain radar, air quality and alerts for anywhere. No account, no ads, no tracking. Your places stay on this device."),
      h("button.btn.primary", { type: "button", onclick: () => places.locate().then(() => go("#/")).catch((e) => toast(e.message)) }, h("span", { html: icon("myLocation"), style: "display:contents" }), "Use my location")),
    placesPage({ focusSearch: !device.touch }));
}
const needPlace = (fn) => async (params, query, isCurrent) => {
  const p = places.current();
  if (!p) return welcome();
  const s = await getState(p);
  if (!isCurrent()) return;
  return fn(p, s, params, query);
};
const wantsCompact = () => device.standalone && innerWidth <= 420 && innerHeight <= 560;
const homeFor = (p, s) => {
  const f = device.form;
  if (f === "watch") return watchPage(p, s);
  if (f === "tv") return tvPage(p, s);
  if (wantsCompact()) return compactPage(p, s);
  return homePage(p, s, { onRefresh: () => refresh(true).then(() => toast("Forecast updated.")) });
};
const notFound = () => h("div.page", empty("info", "Page not found", "That link doesn't lead anywhere in FreeWeather.", h("a.btn.primary", { href: "#/" }, "Go home")));
const router = makeRouter(main, { notFound });
router
  .add("/", needPlace(homeFor))
  .add("/full", needPlace((p, s) => homePage(p, s, { onRefresh: () => refresh(true) })))
  .add("/day/:k", needPlace((p, s, prm) => dayPage(p, s, Math.max(0, parseInt(prm.k, 10) || 0))))
  .add("/charts", needPlace((p, s, prm, q) => chartsPage(p, s, q)))
  .add("/air", needPlace(airPage))
  .add("/marine", needPlace(marinePage))
  .add("/ski", needPlace(skiPage))
  .add("/climate", needPlace(climatePage))
  .add("/activities", needPlace(activitiesPage))
  .add("/alerts", needPlace(alertsPage))
  .add("/compare", () => comparePage())
  .add("/places", (prm, q) => placesPage({ focusSearch: !!q.search }))
  .add("/radar", needPlace((p) => h("div.page.wx-radar", radarView(p, { onPick: openPoint }))))
  .add("/tv", needPlace(tvPage))
  .add("/car", needPlace(carPage))
  .add("/watch", needPlace(watchPage))
  .add("/compact", needPlace(compactPage));
router.onChange((path) => {
  const r = path.split("/")[1] || "home", root = document.documentElement;
  root.dataset.route = r;
  // Full-screen views without the app chrome.
  const homeMode = r === "home" && (device.form === "watch" || device.form === "tv" || wantsCompact());
  root.classList.toggle("wx-chromeless", homeMode || ["car", "tv", "watch", "compact"].includes(r));
});

// Radar tap: forecast for that point.
async function openPoint(lat, lon) {
  const { reverse } = await import("./api.js");
  toast("Getting the forecast there…");
  const r = await reverse(lat, lon);
  places.setTemp({ name: r.name || `${lat.toFixed(2)}, ${lon.toFixed(2)}`, admin: r.admin, country: r.country, lat, lon });
  go("#/");
}

/* ------------------------------------------------- links & share target */
// ?lat=..&lon=..&name=.. (shared forecasts) and the manifest share_target
// (?text / ?url / ?title from other apps: coordinates or a place name).
async function handleLaunch() {
  const q = new URLSearchParams(location.search);
  let handled = false;
  if (q.get("lat") && q.get("lon")) {
    const lat = +q.get("lat"), lon = +q.get("lon");
    if (isFinite(lat) && isFinite(lon)) { places.setTemp({ name: q.get("name") || `${lat.toFixed(2)}, ${lon.toFixed(2)}`, lat, lon }); handled = true; }
  } else if (q.get("text") || q.get("url") || q.get("title")) {
    const txt = [q.get("title"), q.get("text"), q.get("url")].filter(Boolean).join(" ");
    const m = txt.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/) || txt.match(/[@=](-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/);
    if (m) { places.setTemp({ name: `${(+m[1]).toFixed(2)}, ${(+m[2]).toFixed(2)}`, lat: +m[1], lon: +m[2] }); handled = true; }
    else {
      const name = (q.get("title") || q.get("text") || "").replace(/https?:\/\/\S+/g, "").trim().slice(0, 80);
      if (name) {
        try { const { searchPlaces } = await import("./api.js"); const r = await searchPlaces(name); if (r[0]) { places.setTemp(r[0]); handled = true; } } catch {}
      }
    }
  }
  if (q.toString()) history.replaceState(null, "", location.pathname + location.hash);
  return handled;
}

/* ------------------------------------------------------------ commands */
const SCREENS = [
  ["home", "Today", "#/", "home", ["forecast", "now", "current"]], ["radar", "Rain radar", "#/radar", "map", ["map", "precipitation", "storm"]],
  ["charts", "Graphs", "#/charts", "equalizer", ["chart", "temperature", "wind", "rain"]], ["air", "Air quality & pollen", "#/air", "globe", ["aqi", "allergy", "pm2.5"]],
  ["places", "Places", "#/places", "place", ["cities", "locations", "saved"]], ["activities", "Best time to run, cycle, BBQ, stargaze…", "#/activities", "walk", ["golden hour", "laundry", "photography"]],
  ["alerts", "Weather alerts", "#/alerts", "warning", ["warnings", "severe"]], ["marine", "Marine & surf", "#/marine", "straighten", ["waves", "swell", "tide", "sea"]],
  ["ski", "Ski & snow", "#/ski", "cloud", ["snow depth", "powder"]], ["climate", "This day in history", "#/climate", "history", ["last year", "normals", "records"]],
  ["compare", "Compare places", "#/compare", "listView", ["side by side"]], ["car", "Car mode", "#/car", "car", ["driving"]], ["tv", "TV dashboard", "#/tv", "tv", ["ambient", "clock"]],
  ["compact", "Compact view", "#/compact", "pip", ["widget", "mini"]], ["day1", "Tomorrow", "#/day/1", "sun", ["next day"]],
];
for (const [id, label, href, ic, kw] of SCREENS) registerCommand({ id: "wx:" + id, label, icon: ic, keywords: kw, run: () => go(href) });
registerCommand({ id: "wx:refresh", label: "Refresh forecast", icon: "history", key: "R", run: () => refresh(true).then(() => toast("Forecast updated.")) });
registerCommand({ id: "wx:locate", label: "Use my location", icon: "myLocation", keywords: ["gps", "here"], run: () => places.locate().then(() => go("#/")).catch((e) => toast(e.message)) });
registerCommand({ id: "wx:search", label: "Add a place", icon: "search", key: "/", keywords: ["search", "city", "find"], run: () => go("#/places?search=1") });
registerCommand({ id: "wx:next", label: "Next place", icon: "next", key: "]", run: () => places.step(1) });
registerCommand({ id: "wx:prev", label: "Previous place", icon: "prev", key: "[", run: () => places.step(-1) });
registerCommand({ id: "wx:units", label: "Switch °C / °F", icon: "tune", key: "U", keywords: ["celsius", "fahrenheit", "units"], run: toggleTemp });
registerCommand({ id: "wx:share", label: "Share this forecast", icon: "share", run: shareCurrent });
registerCommand({ id: "wx:messenger", label: "Send forecast in FreeMessenger", icon: "chat", run: messengerCurrent });
registerCommand({ id: "wx:notify", label: "Weather alert notifications on/off", icon: "warning", run: async () => { if (notifyOn()) { store.set("notify", false); toast("Alert notifications off."); } else if (await enableNotify()) toast("Alert notifications on."); } });
registerCommand({ id: "wx:play", label: "Radar: play / pause", icon: "play", key: "Space", run: () => radarDo((r) => r.toggle()) });
let placeCmdOffs = [];
function registerPlaceCommands() {
  placeCmdOffs.forEach((f) => f());
  placeCmdOffs = places.all().map((p) => registerCommand({ id: "wx:place:" + p.id, label: "Weather in " + p.name, icon: p.gps ? "myLocation" : "place", keywords: [p.admin, p.country].filter(Boolean), run: () => { places.select(p.id); go("#/"); } }));
}
registerPlaceCommands();

function toggleTemp() {
  const u = store.get("units", {});
  u.temp = units().temp === "c" ? "f" : "c";
  store.set("units", u);
  toast(u.temp === "f" ? "Showing °F" : "Showing °C");
  router.render();
}
function shareCurrent() { const p = places.current(), s = p && data.get(p); if (s) share(p, s); }
function messengerCurrent() { const p = places.current(), s = p && data.get(p); if (s) sendToMessenger({ text: shareText(p, s.fc), url: placeUrl(p) }); }
const radarDo = (f) => { const r = main.querySelector(".radar"); if (r) f(r); };

/* ------------------------------------------------------------ shortcuts */
shortcut("r", "Refresh forecast", () => refresh(true).then(() => toast("Forecast updated.")));
shortcut("/", "Search places", () => go("#/places?search=1"));
shortcut("]", "Next place", () => places.step(1));
shortcut("[", "Previous place", () => places.step(-1));
for (let n = 1; n <= 9; n++) shortcut(String(n), n === 1 ? "Go to place 1–9" : "", () => { const p = places.all()[n - 1]; if (p) { places.select(p.id); if (route() !== "home") go("#/"); } }, { when: () => route() !== "radar" });
shortcut("u", "Switch °C / °F", toggleTemp);
shortcut("h", "Today", () => go("#/"));
shortcut("m", "Rain radar", () => go("#/radar"));
shortcut("g", "Graphs", () => go("#/charts"));
shortcut("a", "Air quality & pollen", () => go("#/air"));
shortcut("b", "Best time to…", () => go("#/activities"));
shortcut("t", "TV dashboard", () => go("#/tv"));
shortcut("s", "Share forecast", shareCurrent);
shortcut(" ", "Radar: play / pause", () => radarDo((r) => r.toggle()), { when: () => route() === "radar" });
shortcut(",", "Radar: previous frame", () => radarDo((r) => { r.toggle(false); r.step(-1); }), { when: () => route() === "radar" });
shortcut(".", "Radar: next frame", () => radarDo((r) => { r.toggle(false); r.step(1); }), { when: () => route() === "radar" });

/* --------------------------------------------------- controllers & TV */
gamepadMap[2] = () => refresh(true);           // X: refresh
gamepadMap[3] = () => go("#/radar");           // Y: radar
gamepadMap[4] = () => places.step(-1);         // LB: previous place
gamepadMap[5] = () => places.step(1);          // RB: next place
gamepadMap[9] = () => go("#/");                // Menu: home
// Swipe left/right on the hero to switch places (phones).
let sx = null;
main.addEventListener("touchstart", (e) => { sx = e.target.closest(".wx-hero, .compact, .tv, .watch") ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
main.addEventListener("touchend", (e) => {
  if (!sx) return;
  const dx = e.changedTouches[0].clientX - sx[0], dy = e.changedTouches[0].clientY - sx[1];
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5 && places.all().length > 1) places.step(dx < 0 ? 1 : -1);
  sx = null;
}, { passive: true });

/* ------------------------------------------------------------- settings */
extraSettings.weather = () => {
  const u = store.get("units", {});
  const sel = (k, label) => h("label.field.grow", h("span", label), h("select.input", { onchange: (e) => { const v = store.get("units", {}); v[k] = e.target.value; store.set("units", v); router.render(); } },
    UNIT_OPTS[k].map(([v, l]) => h("option", { value: v, selected: (u[k] || "auto") === v }, l))));
  const sw = (label, sub, get, set) => { const i = h("input", { type: "checkbox", checked: get(), onchange: () => set(i.checked, i) }); return h("label.row", h("span.grow", label, sub ? h("br") : null, sub ? h("span.small.muted", sub) : null), h("span.switch", i, h("i"))); };
  return h("details.wx-settings", { open: true },
    h("summary", h("span", { html: icon("cloud"), style: "display:contents" }), h("span.grow", "FreeWeather")),
    h("div.stack",
      h("p.small.muted", "Units follow the suite setting above unless you choose here."),
      h("div.row.wrap", sel("temp", "Temperature"), sel("wind", "Wind")),
      h("div.row.wrap", sel("precip", "Rain & snow"), sel("pressure", "Pressure"), sel("dist", "Distance")),
      sw("Animated weather scenes", "Off automatically on low-end devices and with reduced motion.", () => store.get("scene", true), (v) => { store.set("scene", v); router.render(); }),
      sw("Alert notifications", "New warnings while FreeWeather is open.", () => notifyOn(), async (v, i) => { if (v) i.checked = await enableNotify(); else store.set("notify", false); }),
      sw("Show my location in places", "", () => store.get("useGps", true), (v) => { store.set("useGps", v); router.render(); }),
      h("button.btn.ghost.sm", { type: "button", onclick: async () => { if (await confirmDialog("Clear saved forecasts?", "Offline copies of forecasts and history are deleted. Your places stay.", "Clear", true)) { await db.clear("cache"); toast("Saved forecasts cleared."); } } }, "Clear saved forecasts"),
      h("div.about.small",
        h("strong", "Data & credits"),
        h("p", { html: 'Weather, air quality, pollen, marine, history and geocoding by <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a>, licensed <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> (models from national weather services; air quality from <a href="https://atmosphere.copernicus.eu/" target="_blank" rel="noopener">CAMS / Copernicus</a>).' }),
        h("p", { html: 'Rain radar by <a href="https://www.rainviewer.com/" target="_blank" rel="noopener">RainViewer</a>. Map tiles © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors; place names for "my location" by <a href="https://nominatim.org/" target="_blank" rel="noopener">Nominatim</a> (ODbL).' }),
        h("p", { html: 'US official alerts from the <a href="https://www.weather.gov/" target="_blank" rel="noopener">National Weather Service</a>. FreeWeather\'s own alerts are computed hints, not official warnings.' }),
        h("p.muted", "No API keys, no accounts, no trackers. Requests go straight from your device to these free services."))));
};

/* ------------------------------------------------------------- start */
(async () => {
  const launched = await handleLaunch();
  if (!places.current() && !launched && places.gpsPlace()) places.select("gps");
  router.render();
  if (launched) go("#/");
  // Quietly refresh "my location" if the user already granted it.
  try {
    if (store.get("useGps", true) && places.gpsPlace() && navigator.permissions) {
      const st = await navigator.permissions.query({ name: "geolocation" });
      if (st.state === "granted") places.locate({ quiet: true }).catch(() => {});
    }
  } catch {}
})();
// Keep it fresh while visible.
setInterval(() => { if (document.visibilityState === "visible" && places.current()) refresh(); }, 15 * 60e3);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  const p = places.current(), s = p && data.get(p);
  if (p && (!s || Date.now() - s.t > 10 * 60e3)) refresh();
});
// Small installed windows switch to the compact view and back.
let wasCompact = wantsCompact();
addEventListener("resize", () => { const c = wantsCompact(); if (c !== wasCompact) { wasCompact = c; if (route() === "home") router.render(); } });
// Layout changed in Settings → This device (phone / TV / watch...): the home screen changes too.
let lastForm = device.form;
addEventListener("fc:device", () => { if (device.form !== lastForm) { lastForm = device.form; if (route() === "home") router.render(); } });
settings.on("units", () => router.render());
