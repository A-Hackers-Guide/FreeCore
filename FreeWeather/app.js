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
import { mapsPage } from "./maps.js";
import { astroPage, gardenPage, recordsPage, stormsPage } from "./extra.js";
import { ambientPage, glancePage } from "./ambient.js";
import { weatherPrefRows } from "./settings-ui.js";
import { startNudges } from "./nudges.js";
import { modelsPage } from "./models-ui.js";
import { yearPage, riverPage } from "./history-ui.js";
import { sunPage } from "./sun-ui.js";
import { rulesPage, checkRules, ruleDialog } from "./rules-ui.js";
import { tripsPage, tripDialog } from "./trips-ui.js";
import { bodyPage } from "./body-ui.js";
import { mountainPage } from "./mountain-ui.js";
import { energyPage } from "./energy-ui.js";
import { windPage } from "./wind-ui.js";

const MORE = [
  { href: "#/maps", label: "Weather maps", icon: "layers" },
  { href: "#/astro", label: "Night sky", icon: "moon" },
  { href: "#/garden", label: "Garden", icon: "sun" },
  { href: "#/records", label: "Records & climate", icon: "equalizer" },
  { href: "#/storms", label: "Tropical storms", icon: "warning" },
  { href: "#/activities", label: "Best time to…", icon: "walk" },
  { href: "#/alerts", label: "Alerts", icon: "warning" },
  { href: "#/rules", label: "My alerts", icon: "flag" },
  { href: "#/models", label: "Models & confidence", icon: "listView" },
  { href: "#/trips", label: "Trips & packing", icon: "route" },
  { href: "#/uv", label: "Sun & skin", icon: "sun" },
  { href: "#/health", label: "Health & body", icon: "heart" },
  { href: "#/energy", label: "Solar & energy", icon: "sun" },
  { href: "#/mountain", label: "Mountain forecast", icon: "straighten" },
  { href: "#/wind", label: "Wind: ride & sail", icon: "navigation" },
  { href: "#/year", label: "This year so far", icon: "history" },
  { href: "#/river", label: "River levels", icon: "straighten" },
  { href: "#/marine", label: "Marine & surf", icon: "straighten" },
  { href: "#/ski", label: "Ski & snow", icon: "cloud" },
  { href: "#/climate", label: "This day in history", icon: "history" },
  { href: "#/compare", label: "Compare places", icon: "listView" },
  { href: "#/car", label: "Car mode", icon: "car" },
  { href: "#/tv", label: "TV dashboard", icon: "tv" },
  { href: "#/compact", label: "Compact view", icon: "pip" },
  { href: "#/glance", label: "Glance", icon: "grid" },
  { href: "#/ambient", label: "Ambient clock", icon: "sleep" },
];
const { main } = shell({
  app: "weather",
  nav: [
    { href: "#/", label: "Today", icon: "home", tab: true },
    { href: "#/radar", label: "Radar", icon: "map", tab: true },
    { href: "#/charts", label: "Graphs", icon: "equalizer", tab: true },
    { href: "#/air", label: "Air & pollen", short: "Air", icon: "globe", tab: true },
    { href: "#/places", label: "Places", icon: "place", tab: true },
    { href: "#/maps", label: "Weather maps", icon: "layers" },
    "-",
    { label: "Plan" },
    { href: "#/activities", label: "Best time to…", icon: "walk" },
    { href: "#/alerts", label: "Alerts", icon: "warning" },
    { href: "#/rules", label: "My alerts", icon: "flag" },
    { href: "#/trips", label: "Trips & packing", icon: "route" },
    { href: "#/models", label: "Models & confidence", icon: "listView" },
    { href: "#/compare", label: "Compare places", icon: "listView" },
    "-",
    { label: "History" },
    { href: "#/climate", label: "This day in history", icon: "history" },
    { href: "#/year", label: "This year so far", icon: "history" },
    { href: "#/records", label: "Records & climate", icon: "equalizer" },
    "-",
    { label: "Outdoors" },
    { href: "#/astro", label: "Night sky", icon: "moon" },
    { href: "#/garden", label: "Garden", icon: "sun" },
    { href: "#/uv", label: "Sun & skin", icon: "sun" },
    { href: "#/health", label: "Health & body", icon: "heart" },
    { href: "#/wind", label: "Wind: ride & sail", icon: "navigation" },
    { href: "#/mountain", label: "Mountain forecast", icon: "straighten" },
    { href: "#/marine", label: "Marine & surf", icon: "straighten" },
    { href: "#/river", label: "River levels", icon: "straighten" },
    { href: "#/ski", label: "Ski & snow", icon: "cloud" },
    { href: "#/storms", label: "Tropical storms", icon: "warning" },
    { href: "#/energy", label: "Solar & energy", icon: "sun" },
    "-",
    { href: "#/glance", label: "Glance", icon: "grid" },
    { href: "#/ambient", label: "Ambient clock", icon: "sleep" },
    { href: "#/car", label: "Car mode", icon: "car" },
    { href: "#/tv", label: "TV dashboard", icon: "tv" },
  ],
  topActions: [iconBtn("menu", "More", (e) => menu(e, MORE.map((m) => ({ label: m.label, icon: m.icon, onclick: () => go(m.href) }))), "top-more")],
});
boot("weather");

/* --------------------------------------------------------------- data */
const DATA_ROUTES = new Set(["home", "full", "day", "charts", "air", "ski", "activities", "alerts", "tv", "car", "compact", "glance", "ambient", "astro", "uv", "rules", "health", "wind", "energy"]);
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
  try { checkRules(p, s); } catch {}
  const r = route();
  if (!DATA_ROUTES.has(r)) return;
  if (kind === "extra" && !["home", "full", "air", "activities", "alerts", "tv", "glance", "rules", "health"].includes(r)) return;
  if (r === "ambient" && kind === "extra") return; // keep the clock steady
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
  .add("/compact", needPlace(compactPage))
  .add("/maps", needPlace((p, s, prm, q) => h("div.page.wx-radar", mapsPage(p, q, { onPick: openPoint, tz: s?.fc?.timezone }))))
  .add("/astro", needPlace(astroPage))
  .add("/garden", needPlace(gardenPage))
  .add("/records", needPlace(recordsPage))
  .add("/storms", needPlace((p) => stormsPage(p)))
  .add("/glance", needPlace(glancePage))
  .add("/ambient", needPlace(ambientPage))
  .add("/models", needPlace((p) => modelsPage(p)))
  .add("/year", needPlace(yearPage))
  .add("/river", needPlace(riverPage))
  .add("/uv", needPlace(sunPage))
  .add("/rules", needPlace(rulesPage))
  .add("/trips", () => tripsPage())
  .add("/health", needPlace(bodyPage))
  .add("/mountain", needPlace((p) => mountainPage(p)))
  .add("/summit", needPlace((p) => mountainPage(p)))
  .add("/energy", needPlace(energyPage))
  .add("/solar", needPlace(energyPage))
  .add("/wind", needPlace(windPage));
router.onChange((path) => {
  const r = path.split("/")[1] || "home", root = document.documentElement;
  root.dataset.route = r;
  // Full-screen views without the app chrome.
  const homeMode = r === "home" && (device.form === "watch" || device.form === "tv" || wantsCompact());
  root.classList.toggle("wx-chromeless", homeMode || ["car", "tv", "watch", "compact", "ambient"].includes(r));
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
  ["maps", "Weather maps: wind, temperature, rain, clouds, UV, air, satellite", "#/maps", "layers", ["windy", "particles", "satellite", "clouds", "temperature map", "uv map", "aqi map"]],
  ["map-wind", "Wind map (animated)", "#/maps?layer=wind", "navigation", ["windy", "gusts"]], ["map-sat", "Satellite map", "#/maps?layer=sat", "photo", ["clouds", "nasa", "gibs"]],
  ["astro", "Night sky: moonrise, meteors, aurora", "#/astro", "moon", ["moonrise", "moonset", "stargazing", "meteor shower", "aurora", "northern lights", "kp"]],
  ["garden", "Garden: frost dates, degree days, soil", "#/garden", "sun", ["frost", "gdd", "growing", "soil", "watering"]],
  ["records", "Records & climate", "#/records", "equalizer", ["record high", "warmest", "coldest", "monthly", "calendar"]],
  ["storms", "Tropical storms & hurricanes", "#/storms", "warning", ["hurricane", "typhoon", "cyclone", "gdacs"]],
  ["models", "Models & confidence: ECMWF, GFS, ICON, ensembles", "#/models", "listView", ["model comparison", "ensemble", "plume", "confidence", "ecmwf", "gfs", "icon", "spread", "forecast changes"]],
  ["year", "This year so far: rain to date, degree days", "#/year", "history", ["ytd", "year to date", "rainfall", "heating degree days", "cooling", "hdd", "cdd", "anomaly", "dry spell"]],
  ["river", "River levels & flood outlook", "#/river", "straighten", ["flood", "discharge", "glofas", "river"]],
  ["uv", "Sun & skin: burn time, UV, vitamin D", "#/uv", "sun", ["sunburn", "skin type", "spf", "sunscreen", "vitamin d", "uv index"]],
  ["rules", "My alerts (custom rules)", "#/rules", "flag", ["rule", "notify", "frost tonight", "rain next hour", "threshold", "custom alert"]],
  ["trips", "Trips & packing list", "#/trips", "route", ["travel", "holiday", "vacation", "packing", "planner", "itinerary"]],
  ["health", "Health & body: heat stress, WBGT, wind chill, migraine, arthritis, asthma", "#/health", "heart", ["wbgt", "heat index", "wind chill", "frostbite", "migraine", "pressure", "arthritis", "joint", "asthma", "breathing", "exercise", "running"]],
  ["mountain", "Mountain forecast: summit temperature, wind, freezing level", "#/mountain", "straighten", ["summit", "peak", "hiking", "climbing", "elevation", "altitude", "freezing level", "mountain-forecast"]],
  ["energy", "Solar & energy: solar panel output, heating & cooling", "#/energy", "sun", ["solar panels", "pv", "kwh", "photovoltaic", "heating", "cooling", "degree days", "energy bill"]],
  ["wind", "Wind: cycling headwind, sailing & boating warnings", "#/wind", "navigation", ["cycling", "bike", "headwind", "tailwind", "sailing", "boat", "kayak", "paddle", "small craft", "gale"]],
  ["surf", "Surf forecast", "#/marine", "straighten", ["surf", "surfline", "swell", "offshore", "waves"]],
  ["glance", "Glance (widget board)", "#/glance", "grid", ["widget", "summary"]], ["ambient", "Ambient clock (lock screen)", "#/ambient", "sleep", ["clock", "screensaver", "always on", "tv"]],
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
registerCommand({ id: "wx:play", label: "Radar / map: play / pause", icon: "play", key: "Space", run: () => radarDo((r) => r.toggle()) });
registerCommand({ id: "wx:card", label: "Share a weather card image", icon: "photo", keywords: ["picture", "screenshot", "instagram"], run: () => { const p = places.current(), s = p && data.get(p); if (s) import("./sharecard.js").then((m) => m.shareCardDialog(p, s)); } });
registerCommand({ id: "wx:speak", label: "Read the forecast aloud", icon: "volume", keywords: ["speech", "screen reader", "accessibility", "tts"], run: () => { const p = places.current(), s = p && data.get(p); if (s) import("./a11y.js").then((m) => m.speak(m.fullSummary(p, s))); } });
registerCommand({ id: "wx:sonify", label: "Hear the temperature graph", icon: "music", keywords: ["sonify", "audio", "blind", "accessibility"], run: () => { const p = places.current(), s = p && data.get(p); if (s) import("./a11y.js").then((m) => m.sonify(s.fc, 24)); } });
registerCommand({ id: "wx:activity", label: "New custom activity", icon: "add", keywords: ["best time", "thresholds", "tennis", "kite"], run: () => import("./settings-ui.js").then((m) => m.activityDialog()).then((ok) => { if (ok) go("#/activities"); }) });
registerCommand({ id: "wx:commute", label: "Set commute times", icon: "car", keywords: ["work", "leave", "travel"], run: () => import("./settings-ui.js").then((m) => m.commuteDialog()).then(() => router.render()) });
registerCommand({ id: "wx:voice", label: "Summary personality: plain / friendly / snarky / formal", icon: "chat", keywords: ["carrot", "tone", "funny", "voice"], run: () => { const v = ["plain", "friendly", "snarky", "formal"], i = v.indexOf(store.get("voice", "plain")); store.set("voice", v[(i + 1) % 4]); toast("Personality: " + v[(i + 1) % 4]); router.render(); } });
registerCommand({ id: "wx:clock", label: "Switch 12 / 24-hour clock", icon: "timer", keywords: ["time format", "am pm"], run: () => { const c = store.get("clock", "auto"), n = c === "24" ? "12" : "24"; store.set("clock", n); toast(n + "-hour clock"); router.render(); } });
registerCommand({ id: "wx:nudge", label: "Rain-soon nudges on/off", icon: "timer", keywords: ["notification", "rain starting"], run: async () => { const on = !store.get("nudgeRain", false); if (on) { const { askNotify } = await import("./nudges.js"); await askNotify(); } store.set("nudgeRain", on); toast(on ? "Rain nudges on (while FreeWeather is open)." : "Rain nudges off."); } });
registerCommand({ id: "wx:goto", input: true, icon: "search", label: (q) => `Weather in "${q}"`, run: async (q) => { try { const { searchPlaces } = await import("./api.js"); const r = await searchPlaces(q); if (r[0]) { places.setTemp(r[0]); go("#/"); } else toast(`No place called "${q}".`); } catch { toast("Search isn't available offline."); } } });
registerCommand({ id: "wx:newrule", label: "New weather alert rule", icon: "flag", keywords: ["notify me", "frost", "custom alert"], run: () => ruleDialog().then((ok) => { if (ok) go("#/rules"); }) });
registerCommand({ id: "wx:newtrip", label: "Plan a trip", icon: "route", keywords: ["travel", "packing", "holiday"], run: () => tripDialog().then((ok) => { if (ok) go("#/trips"); }) });
registerCommand({ id: "wx:csv", label: "Export forecast as CSV", icon: "download", keywords: ["spreadsheet", "excel", "data", "download"], run: () => { const p = places.current(), s = p && data.get(p); if (s) import("./export.js").then((m) => m.exportCSV(p, s)); } });
registerCommand({ id: "wx:wallpaper", label: "Make a weather wallpaper", icon: "photo", keywords: ["lock screen", "background", "desktop", "image", "picture"], run: openWallpaper });
registerCommand({ id: "wx:nudgebuzz", label: "Vibrate for rain-soon nudges on/off", icon: "timer", keywords: ["haptic", "vibration", "buzz", "deaf", "accessibility"], run: () => { const on = !store.get("nudgeHaptic", true); store.set("nudgeHaptic", on); toast(on ? "Rain nudges will vibrate (phones, while open)." : "Rain nudges won't vibrate."); } });
registerCommand({ id: "wx:story", label: "Read the day ahead aloud", icon: "volume", keywords: ["story", "summary", "narrative"], run: () => { const p = places.current(), s = p && data.get(p); if (s) Promise.all([import("./story.js"), import("./a11y.js"), import("./ui.js")]).then(([st, a, u]) => { const f = u.wxFmt(s.fc.timezone), w = st.weatherStory(s.fc, f); a.speak(w.periods.map((x) => x.name + ": " + x.text).join(" ") + " " + st.weekAhead(s.fc, f).text); }); } });
registerCommand({ id: "wx:radarspeed", label: "Radar: change playback speed", icon: "speed", when: () => route() === "radar", run: () => radarDo((r) => r.cycleSpeed()) });
registerCommand({ id: "wx:trip", input: true, icon: "route", label: (q) => `Plan a trip to "${q}"`, run: async (q) => { try { const { searchPlaces } = await import("./api.js"); const r = await searchPlaces(q); if (!r[0]) { toast(`No place called "${q}".`); return; } const p = r[0], d = (n) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10); const all = (await import("./trips-ui.js")).allTrips(); store.set("trips", [...all, { id: "t" + Date.now().toString(36), name: "", place: { name: p.name, admin: p.admin, country: p.country, lat: p.lat, lon: p.lon }, start: d(7), end: d(11), packed: {} }]); go("#/trips"); toast(`Trip to ${p.name} added; tap the pencil to set the dates.`); } catch { toast("Search isn't available offline."); } } });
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
function openWallpaper() { const p = places.current(), s = p && data.get(p); if (s) import("./wallpaper.js").then((m) => m.wallpaperDialog(p, s)); else toast("Pick a place first."); }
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
shortcut("w", "Weather maps", () => go("#/maps"));
shortcut("n", "Night sky", () => go("#/astro"));
shortcut("c", "Ambient clock", () => go("#/ambient"));
shortcut("o", "Models & confidence", () => go("#/models"));
shortcut("y", "This year so far", () => go("#/year"));
shortcut("v", "Sun & skin (UV)", () => go("#/uv"));
shortcut("p", "Trips & packing", () => go("#/trips"));
shortcut("l", "My alerts", () => go("#/rules"));
shortcut("k", "Health & body", () => go("#/health"));
shortcut("e", "Solar & energy", () => go("#/energy"));
shortcut("i", "Wind: ride & sail", () => go("#/wind"));
shortcut("shift+m", "Mountain forecast", () => go("#/mountain"));
shortcut("shift+w", "Make a weather wallpaper", openWallpaper);
shortcut("shift+e", "Export forecast as CSV", () => { const p = places.current(), s = p && data.get(p); if (s) import("./export.js").then((m) => m.exportCSV(p, s)); });
shortcut(">", "Radar: faster", () => radarDo((r) => r.faster()), { when: () => route() === "radar" });
shortcut("<", "Radar: slower", () => radarDo((r) => r.slower()), { when: () => route() === "radar" });
shortcut("shift+s", "Share a weather card image", () => { const p = places.current(), s = p && data.get(p); if (s) import("./sharecard.js").then((m) => m.shareCardDialog(p, s)); });
shortcut(" ", "Radar: play / pause", () => radarDo((r) => r.toggle()), { when: () => route() === "radar" || route() === "maps" });
shortcut(",", "Radar: previous frame", () => radarDo((r) => { r.toggle(false); r.step(-1); }), { when: () => route() === "radar" || route() === "maps" });
shortcut(".", "Radar: next frame", () => radarDo((r) => { r.toggle(false); r.step(1); }), { when: () => route() === "radar" || route() === "maps" });

/* --------------------------------------------------- controllers & TV */
gamepadMap[2] = () => refresh(true);           // X: refresh
gamepadMap[3] = () => go("#/radar");           // Y: radar
gamepadMap[4] = () => places.step(-1);         // LB: previous place
gamepadMap[5] = () => places.step(1);          // RB: next place
gamepadMap[9] = () => go("#/");                // Menu: home
gamepadMap[6] = () => radarDo((r) => { r.toggle(false); r.step(-1); }); // LT: radar / map time back
gamepadMap[7] = () => radarDo((r) => { r.toggle(false); r.step(1); });  // RT: radar / map time forward
gamepadMap[8] = () => go("#/alerts");          // View: alerts
gamepadMap[10] = () => go("#/models");         // L3: models & confidence
gamepadMap[11] = () => go("#/uv");             // R3: sun & UV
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
      ...weatherPrefRows(() => router.render()),
      h("label.field.grow", h("span", "Skin type (for sunburn times)"), h("select.input", { onchange: (e) => { const v = +e.target.value; store.set("skin", v ? { spf: 1, ...(store.get("skin", null) || {}), type: v } : null); router.render(); } },
        [["0", "Not set"], ["1", "I · very fair, always burns"], ["2", "II · fair, usually burns"], ["3", "III · medium, sometimes burns"], ["4", "IV · olive, rarely burns"], ["5", "V · brown, very rarely burns"], ["6", "VI · dark, almost never burns"]]
          .map(([v, l]) => h("option", { value: v, selected: String(store.get("skin", null)?.type || 0) === v }, l)))),
      h("button.btn.ghost.sm", { type: "button", onclick: async () => { if (await confirmDialog("Clear saved forecasts?", "Offline copies of forecasts and history are deleted. Your places stay.", "Clear", true)) { await db.clear("cache"); toast("Saved forecasts cleared."); } } }, "Clear saved forecasts"),
      h("div.about.small",
        h("strong", "Data & credits"),
        h("p", { html: 'Weather, air quality, pollen, marine, history and geocoding by <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a>, licensed <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> (models from national weather services; air quality from <a href="https://atmosphere.copernicus.eu/" target="_blank" rel="noopener">CAMS / Copernicus</a>).' }),
        h("p", { html: 'Rain radar by <a href="https://www.rainviewer.com/" target="_blank" rel="noopener">RainViewer</a>. Map tiles © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors; place names for "my location" by <a href="https://nominatim.org/" target="_blank" rel="noopener">Nominatim</a> (ODbL).' }),
        h("p", { html: 'US official alerts from the <a href="https://www.weather.gov/" target="_blank" rel="noopener">National Weather Service</a>. FreeWeather\'s own alerts are computed hints, not official warnings.' }),
        h("p", { html: 'Model comparison, ensembles, previous runs and river flow (<a href="https://www.globalfloods.eu/" target="_blank" rel="noopener">GloFAS</a>, Copernicus) also via Open-Meteo.' }),
        h("p", { html: 'Satellite imagery from <a href="https://earthdata.nasa.gov/gibs" target="_blank" rel="noopener">NASA GIBS</a>. Kp index and aurora nowcast from <a href="https://www.swpc.noaa.gov/" target="_blank" rel="noopener">NOAA SWPC</a>. Tropical cyclones from <a href="https://www.gdacs.org/" target="_blank" rel="noopener">GDACS</a>.' }),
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
startNudges(() => { const p = places.current(); return { place: p, s: p && data.get(p) }; });
// Your own alert rules: also checked every 5 minutes (the hour windows move on).
setInterval(() => { const p = places.current(), s = p && data.get(p); if (s) { try { checkRules(p, s); } catch {} } }, 5 * 60e3);
