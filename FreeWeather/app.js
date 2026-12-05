// FreeWeather: forecasts, rain radar, air quality, pollen, marine, ski,
// history and severe-weather hints for anywhere. Free, no account, no ads, no
// tracking. Entry point: shell, routes, data refresh, commands, shortcuts,
// settings, device modes (TV / watch / car / compact) and OS integrations.
import { h, icon, shell, makeRouter, boot, shortcut, extraSettings, registerCommand, toast, iconBtn, menu, device, gamepadMap, sendToMessenger, settings, confirmDialog, clear, onboarding, shareOrCopy } from "../core/core.js";
import { store, UNIT_OPTS, units } from "./wx.js";
import * as places from "./places.js";
import * as data from "./data.js";
import { clearCache, searchPlaces } from "./api.js";
import { ORDER, PROVIDERS } from "./providers.js";
import { homePage, dayPage, share, placeUrl, sendWeather, sendLabel, mapAction, planAction } from "./home.js";
import { placesPage, chartsPage, airPage, marinePage, skiPage, climatePage, comparePage, activitiesPage, alertsPage } from "./pages.js";
import { shareText } from "./model.js";
import { empty, loading, go } from "./ui.js";
import { enableNotify, notifyOn } from "./alerts.js";
import { startNudges } from "./nudges.js";
import { rulesPage, checkRules } from "./rules-ui.js";
import { parseLaunch, parseHashLaunch, keepPickParams, launchDayIndex, searchTries, topMatch } from "./safe.js";
import { weatherRoute } from "./msgcard.js";
import { publishSummary } from "../core/core.js";
import { T, codeLabel } from "./wx.js";
import { dayIndex } from "./model.js";

// Heavy or rarely used screens load on first visit (the maps, wind particles,
// models, history, energy, mountain...): the first paint only needs Today.
const lazy = (load, name) => async (...args) => (await load())[name](...args);
const M = {
  radar: () => import("./radar.js"), maps: () => import("./maps.js"), modes: () => import("./modes.js"), extra: () => import("./extra.js"),
  ambient: () => import("./ambient.js"), models: () => import("./models-ui.js"), history: () => import("./history-ui.js"), sun: () => import("./sun-ui.js"),
  trips: () => import("./trips-ui.js"), body: () => import("./body-ui.js"), mountain: () => import("./mountain-ui.js"), energy: () => import("./energy-ui.js"),
  wind: () => import("./wind-ui.js"), rules: () => import("./rules-ui.js"), settings: () => import("./settings-ui.js"),
  light: () => import("./light-ui.js"), explain: () => import("./explain-ui.js"), print: () => import("./print-ui.js"), mini: () => import("./mini-ui.js"),
  plants: () => import("./plants-ui.js"), pollen: () => import("./pollen-ui.js"), windows: () => import("./airing-ui.js"),
  verify: () => import("./verify-ui.js"), nowcast: () => import("./nowcast-ui.js"), outlook: () => import("./outlook-ui.js"),
};
const tvPage = lazy(M.modes, "tvPage"), watchPage = lazy(M.modes, "watchPage"), carPage = lazy(M.modes, "carPage"), compactPage = lazy(M.modes, "compactPage");
const astroPage = lazy(M.extra, "astroPage"), gardenPage = lazy(M.extra, "gardenPage"), recordsPage = lazy(M.extra, "recordsPage"), stormsPage = lazy(M.extra, "stormsPage");
const ambientPage = lazy(M.ambient, "ambientPage"), glancePage = lazy(M.ambient, "glancePage");
const modelsPage = lazy(M.models, "modelsPage"), yearPage = lazy(M.history, "yearPage"), riverPage = lazy(M.history, "riverPage"), sunPage = lazy(M.sun, "sunPage");
const tripsPage = lazy(M.trips, "tripsPage"), tripDialog = lazy(M.trips, "tripDialog"), bodyPage = lazy(M.body, "bodyPage"), mountainPage = lazy(M.mountain, "mountainPage");
const energyPage = lazy(M.energy, "energyPage"), windPage = lazy(M.wind, "windPage"), ruleDialog = lazy(M.rules, "ruleDialog");
const lightPage = lazy(M.light, "lightPage"), explainPage = lazy(M.explain, "explainPage"), printPage = lazy(M.print, "printPage"), miniPage = lazy(M.mini, "miniPage");
const verifyPage = lazy(M.verify, "verifyPage"), nowcastPage = lazy(M.nowcast, "nowcastPage"), outlookPage = lazy(M.outlook, "outlookPage");
const plantsPage = lazy(M.plants, "plantsPage"), plantDialog = lazy(M.plants, "plantDialog"), pollenPage = lazy(M.pollen, "pollenPage"), windowsPage = lazy(M.windows, "windowsPage");

const MORE = [
  { href: "#/maps", label: "Weather maps", icon: "layers" },
  { href: "#/astro", label: "Night sky", icon: "moon" },
  { href: "#/garden", label: "Garden", icon: "sun" },
  { href: "#/records", label: "Records & climate", icon: "equalizer" },
  { href: "#/storms", label: "Tropical storms", icon: "warning" },
  { href: "#/activities", label: "Best time to…", icon: "walk" },
  { href: "#/light", label: "Photo light", icon: "photo" },
  { href: "#/alerts", label: "Alerts", icon: "warning" },
  { href: "#/explain", label: "Severe weather explained", icon: "info" },
  { href: "#/rules", label: "My alerts", icon: "flag" },
  { href: "#/plants", label: "My plants", icon: "sun" },
  { href: "#/pollen", label: "Pollen calendar", icon: "globe" },
  { href: "#/windows", label: "Windows & fresh air", icon: "home" },
  { href: "#/print", label: "Printable forecast", icon: "file" },
  { href: "#/models", label: "Models & confidence", icon: "listView" },
  { href: "#/nowcast", label: "Rain in the next hour", icon: "timer" },
  { href: "#/verify", label: "Forecast check", icon: "task" },
  { href: "#/outlook", label: "Season ahead", icon: "today" },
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
  { href: "#/mini", label: "Mini (home-screen widget)", icon: "pip" },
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
    { href: "#/explain", label: "Severe weather explained", icon: "info" },
    { href: "#/rules", label: "My alerts", icon: "flag" },
    { href: "#/trips", label: "Trips & packing", icon: "route" },
    { href: "#/print", label: "Printable forecast", icon: "file" },
    { href: "#/models", label: "Models & confidence", icon: "listView" },
    { href: "#/nowcast", label: "Rain in the next hour", icon: "timer" },
    { href: "#/verify", label: "Forecast check", icon: "task" },
    { href: "#/outlook", label: "Season ahead", icon: "today" },
    { href: "#/compare", label: "Compare places", icon: "listView" },
    "-",
    { label: "History" },
    { href: "#/climate", label: "This day in history", icon: "history" },
    { href: "#/year", label: "This year so far", icon: "history" },
    { href: "#/records", label: "Records & climate", icon: "equalizer" },
    "-",
    { label: "Outdoors" },
    { href: "#/astro", label: "Night sky", icon: "moon" },
    { href: "#/light", label: "Photo light", icon: "photo" },
    { href: "#/garden", label: "Garden", icon: "sun" },
    { href: "#/plants", label: "My plants", icon: "sun" },
    { href: "#/pollen", label: "Pollen calendar", icon: "globe" },
    { href: "#/windows", label: "Windows & fresh air", icon: "home" },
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
    { href: "#/mini", label: "Mini widget", icon: "pip" },
    { href: "#/ambient", label: "Ambient clock", icon: "sleep" },
    { href: "#/car", label: "Car mode", icon: "car" },
    { href: "#/tv", label: "TV dashboard", icon: "tv" },
  ],
  topActions: [iconBtn("menu", "More", (e) => menu(e, MORE.map((m) => ({ label: m.label, icon: m.icon, onclick: () => go(m.href) }))), "top-more")],
});
boot("weather");

/* --------------------------------------------------------------- data */
const DATA_ROUTES = new Set(["home", "full", "day", "charts", "air", "ski", "activities", "alerts", "tv", "car", "compact", "glance", "ambient", "astro", "uv", "rules", "health", "wind", "energy",
  "light", "explain", "print", "mini", "plants", "pollen", "windows", "verify", "nowcast", "outlook"]);
// One update per PLACE at a time (data.load dedupes). The old app-wide
// single flight made a quick switch to another place wait for, and then
// silently skip, the new place's update.
function refresh(force = false, p = places.current()) {
  if (!p) return Promise.resolve();
  return data.load(p, { force }).catch((e) => {
    const cur = places.current();
    if (!cur || cur.id !== p.id) return;
    if (!data.get(p)) renderError(e);
    else if (force) toast(navigator.onLine === false ? "You're offline. Showing the last saved forecast." : e?.status === 429 ? "The weather service is busy. Showing the saved forecast; try again in a minute." : "Couldn't update the forecast. Showing the saved one.");
  });
}
function renderError(e) {
  const r = route();
  if (!DATA_ROUTES.has(r)) return;
  const why = navigator.onLine === false ? "You're offline and there's no saved forecast for this place yet. It will load when you're back online."
    : e?.status === 429 ? "The weather service is busy right now (too many requests). Try again in a minute."
    : e?.status >= 400 && e?.status < 500 ? "The weather service couldn't make a forecast for this spot." : "The weather service didn't answer. Try again in a moment.";
  clear(main).append(h("div.page", empty("wifiOff", "Couldn't load the forecast", why,
    h("button.btn.primary", { type: "button", onclick: () => { clear(main).append(loading()); refresh(true).then(() => router.render()); } }, "Try again"), h("a.btn.ghost", { href: "#/places" }, "Places"))));
}
// Get what we have now (memory → offline cache), refreshing in the background
// when old. Rapid place switching ([ ], swipes, the place menu) only updates
// the place you stop on: the update waits a moment and checks it's still current.
let switchT = 0, lastPlaceId = null;
async function getState(p) {
  const s = data.get(p) || await data.cachedOnly(p);
  if (s && places.current()?.id === p.id) publishWeather(p, s);
  if (!s || Date.now() - s.t > 10 * 60e3 || s.stale || s.pending) {
    const switching = lastPlaceId && lastPlaceId !== p.id;
    clearTimeout(switchT);
    if (!switching || data.isLoading(p)) refresh(false, p);
    else switchT = setTimeout(() => { const c = places.current(); if (c && c.id === p.id) refresh(false, p); }, 300);
  }
  lastPlaceId = p.id;
  return s;
}
const route = () => (location.hash.slice(2).split(/[/?]/)[0] || "home");
// #/mini?place=<id> pins one saved place, which may not be the current one.
const miniPinned = () => (route() === "mini" ? new URLSearchParams(location.hash.split("?")[1] || "").get("place") : null);
data.onData(async (p, s, kind) => {
  const cur = places.current();
  if (miniPinned()) { if (miniPinned() === p.id && kind !== "status") router.render(); return; }
  if (!cur || cur.id !== p.id) return;
  if (kind !== "status") { try { checkRules(p, s); } catch {} }
  const r = route();
  if (!DATA_ROUTES.has(r)) return;
  if (kind === "status" && !["home", "full", "air", "tv"].includes(r)) return;
  if (kind === "extra" && !["home", "full", "air", "activities", "alerts", "tv", "glance", "rules", "health", "pollen", "windows", "explain"].includes(r)) return;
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
  const page = h("div.page.welcome",
    h("div.welcome-hero", h("span.welcome-ic", { html: icon("cloud") }), h("h1", "Welcome to FreeWeather"),
      h("p.muted", "Forecasts, rain radar, air quality and alerts for anywhere. No account, no ads, no tracking. Your places stay on this device."),
      h("button.btn.primary.welcome-locate", { type: "button", onclick: () => places.locate().then(() => go("#/")).catch((e) => toast(e.message)) }, h("span", { html: icon("myLocation"), style: "display:contents" }), "Use my location"),
      h("p.small.muted.welcome-try", "Or search below: a city, a town, a postcode, a ski resort. Try ",
        ...["Reykjavík", "Tokyo", "Chamonix"].flatMap((n, i) => [i ? ", " : "", h("button.linkish", { type: "button", onclick: (e) => openExample(n, e.currentTarget) }, n)]), ".")),
    placesPage({ focusSearch: !device.touch && !tourPending() }));
  setTimeout(() => startTour(), 600);
  return page;
}

// "Try Reykjavík, Tokyo, Chamonix": open that place's forecast straight away (the
// most populated match), not a list to pick from; Today offers "Save place" for it.
let exampleCtl = null;
async function openExample(name, btn) {
  exampleCtl?.abort(); exampleCtl = new AbortController();
  const ctl = exampleCtl;
  if (btn) btn.setAttribute("aria-busy", "true");
  try {
    const p = topMatch(await searchPlaces(name, ctl.signal));
    if (ctl.signal.aborted) return;
    if (!p) { toast(`Couldn't find ${name}.`); return; }
    places.setTemp(p);
    go("#/");
  } catch (e) {
    if (e?.name !== "AbortError") toast(navigator.onLine === false ? "Search isn't available offline." : `Couldn't look up ${name}. Try again in a moment.`);
  } finally { if (btn) btn.removeAttribute("aria-busy"); }
}

/* ---------------------------------------------------------- first run */
// A short tour on the very first visit: find a place (or use GPS), where
// Today and the radar live, and the command palette.
const TOUR = "weather";
const tourPending = () => { try { return !localStorage.getItem("freecore.tour." + TOUR); } catch { return false; } };
// First VISIBLE match: the sidebar and the bottom tab bar both link to each
// screen and only one of them is shown (onboarding skips hidden targets).
const firstVisible = (sel) => [...document.querySelectorAll(sel)].find((el) => el.getClientRects().length > 0) || sel;
function tourSteps() {
  const tv = device.form === "tv", touch = device.touch;
  return [
    { target: ".welcome .search, .wx-places .search", title: "Find a place", text: "Type a city, town or postcode and press Add to save it. Saved places stay on this device only." },
    { target: ".welcome-locate", title: "Or use your location", text: "FreeWeather asks your browser once. Your position never leaves your device except to fetch the forecast." },
    { target: firstVisible('a[href="#/"]'), title: "Today", text: "Now, the next hours, the day ahead in words and 16 days. Swipe the top card (or press [ and ]) to switch places." },
    { target: firstVisible('a[href="#/radar"]'), title: "Rain radar", text: "The last two hours of rain, animated, plus a short forecast. Tap anywhere on the map for the forecast there." },
    { target: null, title: tv ? "Everything else" : "Every screen, one search away", text: tv ? "Use the arrows to move and OK to open. The menu lists maps, night sky, ski, marine and more."
      : touch ? "The menu at the top lists maps, alerts, night sky, ski, marine and more. With a keyboard, Ctrl+K opens a search of every screen and action."
      : "Press Ctrl+K (⌘K on a Mac) to search every screen and action: \"radar\", \"frost\", \"surf\", \"°F\"… Press ? for keyboard shortcuts." },
  ];
}
let touring = false;
function startTour(force = false) {
  if (touring || (!force && !tourPending())) return;
  touring = true;
  onboarding(TOUR, tourSteps(), { force }).finally(() => { touring = false; });
}
const needPlace = (fn) => async (params, query, isCurrent) => {
  const p = places.current();
  if (!p) return welcome();
  const s = await getState(p);
  if (!isCurrent()) return;
  return fn(p, s, params, query);
};
const wantsCompact = () => device.standalone && innerWidth <= 420 && innerHeight <= 560;
const homeFor = async (p, s) => {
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
  .add("/radar", needPlace(async (p, s) => h("div.page.wx-radar", (await M.radar()).radarView(p, { onPick: openPoint, tz: s?.fc?.timezone }))))
  .add("/tv", needPlace(tvPage))
  .add("/car", needPlace(carPage))
  .add("/watch", needPlace(watchPage))
  .add("/compact", needPlace(compactPage))
  .add("/maps", needPlace(async (p, s, prm, q) => h("div.page.wx-radar", (await M.maps()).mapsPage(p, q, { onPick: openPoint, tz: s?.fc?.timezone }))))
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
  .add("/wind", needPlace(windPage))
  .add("/light", needPlace(lightPage))
  .add("/explain", needPlace((p, s) => explainPage(p, s)))
  .add("/explain/:id", needPlace((p, s, prm) => explainPage(p, s, prm.id)))
  .add("/print", needPlace((p, s, prm, q) => printPage(p, s, q)))
  .add("/plants", needPlace(plantsPage))
  .add("/pollen", needPlace(pollenPage))
  .add("/windows", needPlace(windowsPage))
  .add("/verify", needPlace((p, s) => verifyPage(p, s)))
  .add("/nowcast", needPlace((p, s) => nowcastPage(p, s)))
  .add("/outlook", needPlace((p) => outlookPage(p)))
  .add("/mini", async (prm, q, isCurrent) => {
    const pin = q.place ? places.byId(q.place) : null, p = pin || places.current();
    if (!p) return welcome();
    const s = pin ? (data.get(p) || await data.cachedOnly(p)) : await getState(p);
    if (pin && (!s || Date.now() - s.t > 10 * 60e3 || s.pending)) refresh(false, p);
    if (!isCurrent()) return;
    return miniPage(p, s, { pinned: !!pin });
  });
router.onChange((path) => {
  const r = path.split("/")[1] || "home", root = document.documentElement;
  root.dataset.route = r;
  // Full-screen views without the app chrome.
  const homeMode = r === "home" && (device.form === "watch" || device.form === "tv" || wantsCompact());
  root.classList.toggle("wx-chromeless", homeMode || ["car", "tv", "watch", "compact", "ambient", "mini"].includes(r));
});

// Radar tap: forecast for that point.
async function openPoint(lat, lon) {
  const { reverse } = await import("./api.js");
  toast("Getting the forecast there…");
  const r = await reverse(lat, lon);
  places.setTemp({ name: r.name || `${lat.toFixed(2)}, ${places.lonFix(lon).toFixed(2)}`, admin: r.admin, country: r.country, lat, lon });
  go("#/");
}

/* ------------------------------------------------- links & share target */
// ?lat=..&lon=..&name=.. (shared forecasts) and the manifest share_target
// (?text / ?url / ?title from other apps: coordinates or a place name).
// Coordinates must be valid (refused, not clamped onto a pole), names are
// plain text, and the share-target text is capped (safe.js parseLaunch).
// The same link in the hash, "#/?lat=..&lon=..&name=.." (FreeMessenger cards
// only carry a hash route), is read too, with the same checks (parseHashLaunch).
// Clearing the query keeps FreeMessenger's pick parameters (keepPickParams):
// boot() normally reads and removes them first, but pick mode must survive
// whichever runs first.
// From another Free app (core/intents.js) the hash may also name a day
// ("&day=YYYY-MM-DD": that day's page when it's within the forecast) or a
// place name to look up ("#/?q=<name>", FreeNotes' "Weather that day").
let launchDay = "";
async function handleLaunch() {
  const hashLaunch = parseHashLaunch(location.hash);
  const r = parseLaunch(location.search) || hashLaunch;
  let handled = false;
  launchDay = r === hashLaunch && r?.day ? r.day : "";
  if (r?.place) handled = !!places.setTemp(r.place);
  else if (r?.search) handled = await lookUp(r.search);
  if (location.search || hashLaunch) history.replaceState(null, "", location.pathname + keepPickParams(location.search) + (hashLaunch ? "#/" : location.hash));
  return handled;
}
async function lookUp(name) {
  try {
    const { searchPlaces } = await import("./api.js");
    // The place search knows towns, not addresses: "Hyde Park, London" (an
    // event's "where") finds nothing, so drop leading parts until something
    // does ("London").
    for (const q of searchTries(name)) { const hits = await searchPlaces(q); if (hits[0]) return !!places.setTemp(hits[0]); }
  } catch {}
  toast(`Couldn't find “${name}”. Search for it in Places.`);
  return false;
}
// "#/" or that day's page ("#/day/<k>"), with a note when the day is out of reach.
function launchRoute() {
  const day = launchDay;
  launchDay = "";
  if (!day) return "#/";
  const k = launchDayIndex(day);
  if (k < 0) { toast("That day isn't in the 16-day forecast, so here's the forecast from today."); return "#/"; }
  return "#/day/" + k;
}
// A card opened while FreeWeather is already open only changes the hash.
addEventListener("hashchange", async () => {
  const r = parseHashLaunch(location.hash);
  if (!r) return;
  history.replaceState(null, "", location.pathname + location.search + "#/");
  launchDay = r.day || "";
  const ok = r.place ? !!places.setTemp(r.place) : await lookUp(r.search);
  if (ok) go(launchRoute()); else launchDay = "";
});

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
  ["surf", "Surf forecast", "#/marine", "straighten", ["surf", "swell", "offshore", "waves"]],
  ["glance", "Glance (widget board)", "#/glance", "grid", ["widget", "summary"]], ["ambient", "Ambient clock (lock screen)", "#/ambient", "sleep", ["clock", "screensaver", "always on", "tv"]],
  ["light", "Photo light: golden hour & blue hour timeline", "#/light", "photo", ["golden hour", "blue hour", "photography", "sunrise", "sunset", "twilight", "magic hour"]],
  ["explain", "Severe weather explained: what warnings mean", "#/explain", "info", ["warning", "hazard", "what to do", "tornado", "hail", "flood", "heatwave", "wind chill", "black ice", "safety"]],
  ["print", "Printable weekly forecast", "#/print", "file", ["print", "pdf", "paper", "week", "fridge"]],
  ["mini", "Mini forecast (home-screen widget page)", "#/mini", "pip", ["widget", "small", "shortcut", "home screen", "mini"]],
  ["plants", "My plants: frost protection & watering", "#/plants", "sun", ["frost", "garden", "plant care", "tomatoes", "fleece", "watering", "bring in pots"]],
  ["pollen", "Pollen calendar & allergy forecast", "#/pollen", "globe", ["hay fever", "allergy", "birch", "grass", "ragweed", "season"]],
  ["windows", "Windows & fresh air: when to open or shut", "#/windows", "home", ["ventilation", "cool the house", "night cooling", "air out", "open windows", "stuffy"]],
  ["roads", "Icy roads & windscreen frost", "#/", "car", ["black ice", "ice", "windscreen", "windshield", "defrost", "scrape"]],
  ["nowcast", "Rain in the next hour (radar nowcast) & storms nearby", "#/nowcast", "timer", ["minute by minute", "nowcast", "rain starting", "when will it stop", "thunderstorm", "lightning", "storm nearby", "radar"]],
  ["verify", "Forecast check: yesterday's forecast vs what happened", "#/verify", "task", ["accuracy", "verification", "how good", "was it right", "error", "previous runs"]],
  ["outlook", "Season ahead: the next weeks and months vs usual", "#/outlook", "today", ["seasonal", "long range", "monthly outlook", "winter outlook", "summer outlook", "next month"]],
];
for (const [id, label, href, ic, kw] of SCREENS) registerCommand({ id: "wx:" + id, label, icon: ic, keywords: kw, run: () => go(href) });
registerCommand({ id: "wx:refresh", label: "Refresh forecast", icon: "history", key: "R", run: () => refresh(true).then(() => toast("Forecast updated.")) });
registerCommand({ id: "wx:locate", label: "Use my location", icon: "myLocation", keywords: ["gps", "here"], run: () => places.locate().then(() => go("#/")).catch((e) => toast(e.message)) });
registerCommand({ id: "wx:search", label: "Add a place", icon: "search", key: "/", keywords: ["search", "city", "find"], run: () => go("#/places?search=1") });
registerCommand({ id: "wx:next", label: "Next place", icon: "next", key: "]", run: () => places.step(1) });
registerCommand({ id: "wx:prev", label: "Previous place", icon: "prev", key: "[", run: () => places.step(-1) });
registerCommand({ id: "wx:units", label: "Switch °C / °F", icon: "tune", key: "U", keywords: ["celsius", "fahrenheit", "units"], run: toggleTemp });
registerCommand({ id: "wx:share", label: "Share this forecast", icon: "share", run: shareCurrent });
registerCommand({ id: "wx:messenger", label: () => sendLabel("this forecast "), icon: "chat", keywords: ["messenger", "message", "chat", "share", "card"], run: messengerCurrent });
registerCommand({ id: "wx:notify", label: "Weather alert notifications on/off", icon: "warning", run: async () => { if (notifyOn()) { store.set("notify", false); toast("Alert notifications off."); } else if (await enableNotify()) toast("Alert notifications on."); } });
registerCommand({ id: "wx:play", label: "Radar / map: play / pause", icon: "play", key: "Space", run: () => radarDo((r) => r.toggle()) });
registerCommand({ id: "wx:tour", label: "Show the FreeWeather tour", icon: "info", keywords: ["help", "onboarding", "getting started", "intro"], run: () => { if (route() !== "home" && route() !== "places") go("#/"); setTimeout(() => startTour(true), 500); } });
// Other Free apps (core/intents.js): this place on FreeMaps; an outdoor plan in FreeNotes for the day on screen (or today).
const shownDay = (s) => { const m = /^#\/day\/(\d+)/.exec(location.hash); return dayIndex(s.fc) + (m ? Math.min(15, +m[1]) : 0); };
registerCommand({ id: "wx:open-map", label: "Open this place on the map (FreeMaps)", icon: "map", keywords: ["maps", "location", "where"], when: () => !!places.current(),
  run: () => { const p = places.current(), a = p && mapAction(p); if (a) a.run(); } });
registerCommand({ id: "wx:plan-outdoor", label: "Plan an outdoor event (FreeNotes)", icon: "today", keywords: ["calendar", "picnic", "event", "notes", "plan"],
  when: () => { const p = places.current(); return !!(p && data.get(p)?.fc); },
  run: () => { const p = places.current(), s = p && data.get(p), a = s && s.fc && planAction(p, s, shownDay(s)); if (a) a.run(); else toast("No forecast for this place yet."); } });
// A place opened from a link isn't saved: "#/" would open the welcome screen
// (or another place) from the hub, so its link carries the place itself.
const summaryRoute = (p) => (p && p.temp && weatherRoute({ lat: p.lat, lon: p.lon, name: p.name })) || "#/";
// The hub's Today strip (core/intents.js publishSummary): the current place,
// its temperature, sky and today's high / low. Text only.
function publishWeather(p, s) {
  try {
    const c = s?.fc?.current, dl = s?.fc?.daily;
    if (!p || !c || c.temperature_2m == null) return;
    const d = dayIndex(s.fc);
    const hiLo = dl && dl.temperature_2m_max?.[d] != null ? `H ${T(dl.temperature_2m_max[d])} L ${T(dl.temperature_2m_min[d])}` : "";
    publishSummary("weather", [{ title: p.name || "Weather", sub: [T(c.temperature_2m) + " " + codeLabel(c.weather_code), hiLo].filter(Boolean).join(" · "), route: summaryRoute(p) }]);
  } catch {}
}
data.onData((p, s, kind) => { if (kind !== "status" && places.current()?.id === p.id) publishWeather(p, data.get(p) || s); });
registerCommand({ id: "wx:card", label: "Share a weather card image", icon: "photo", keywords: ["picture", "screenshot", "instagram"], run: () => { const p = places.current(), s = p && data.get(p); if (s) import("./sharecard.js").then((m) => m.shareCardDialog(p, s)); } });
registerCommand({ id: "wx:speak", label: "Read the forecast aloud", icon: "volume", keywords: ["speech", "screen reader", "accessibility", "tts"], run: () => { const p = places.current(), s = p && data.get(p); if (s) import("./a11y.js").then((m) => m.speak(m.fullSummary(p, s))); } });
registerCommand({ id: "wx:sonify", label: "Hear the temperature graph", icon: "music", keywords: ["sonify", "audio", "blind", "accessibility"], run: () => { const p = places.current(), s = p && data.get(p); if (s) import("./a11y.js").then((m) => m.sonify(s.fc, 24)); } });
registerCommand({ id: "wx:activity", label: "New custom activity", icon: "add", keywords: ["best time", "thresholds", "tennis", "kite"], run: () => M.settings().then((m) => m.activityDialog()).then((ok) => { if (ok) go("#/activities"); }) });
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
registerCommand({ id: "wx:printnow", label: "Print the weekly forecast", icon: "file", keywords: ["print", "pdf", "paper"], run: () => { go("#/print"); setTimeout(() => { if (route() === "print") window.print(); }, 900); } });
registerCommand({ id: "wx:addplant", label: "Add a plant to watch for frost", icon: "add", keywords: ["garden", "frost", "plant", "tomato"], run: () => plantDialog().then((ok) => { if (ok) go("#/plants"); }) });
registerCommand({ id: "wx:tvcycle", label: "TV dashboard: cycle places on/off", icon: "tv", keywords: ["rotate", "slideshow", "dashboard"], run: () => { const on = !store.get("tvCycle", false); store.set("tvCycle", on); toast(on ? "The TV dashboard will move to the next place every minute." : "TV place cycling off."); if (route() === "tv" || (route() === "home" && device.form === "tv")) router.render(); } });
registerCommand({ id: "wx:tvdim", label: "TV dashboard: dim at night on/off", icon: "sleep", keywords: ["night", "brightness", "burn-in"], run: () => { const on = !store.get("tvDim", true); store.set("tvDim", on); toast(on ? "The TV dashboard dims from 23:00 to 06:00." : "TV night dimming off."); router.render(); } });
registerCommand({ id: "wx:sure", label: "How sure is tomorrow's forecast?", icon: "info", keywords: ["confidence", "certainty", "ensemble", "reliable"], run: () => go("#/day/1") });
registerCommand({ id: "wx:why", label: "Why is it so warm or cold today?", icon: "info", keywords: ["anomaly", "normal", "unusual", "heat", "cold snap", "average"], run: () => go("#/climate") });
registerCommand({ id: "wx:nowcastnow", label: "Will it rain in the next hour?", icon: "timer", keywords: ["umbrella", "radar", "rain soon"], run: () => go("#/nowcast") });
registerCommand({ id: "wx:minilink", label: "Copy a mini-page link for this place", icon: "link", keywords: ["widget", "home screen", "shortcut"], run: () => { const p = places.current(); if (!p || p.temp) { toast("Save the place first."); return; } shareOrCopy({ title: `FreeWeather mini: ${p.name}`, url: location.href.split("#")[0] + "#/mini?place=" + encodeURIComponent(p.id) }); } });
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
// FreeMessenger card for the current place (home.js sendWeather; "Send to chat" in pick mode).
function messengerCurrent() { const p = places.current(), s = p && data.get(p); if (s) sendWeather(p, s); else toast("Pick a place first."); }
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
shortcut("shift+p", "Printable forecast", () => go("#/print"));
shortcut("shift+l", "Photo light (golden hour)", () => go("#/light"));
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
// A placeholder that fills in once a lazily loaded module arrives.
function lazySlot(load, build) {
  const slot = h("div.stack.lazy-slot");
  load().then((m) => slot.replaceChildren(...[].concat(build(m)))).catch(() => {});
  return slot;
}
extraSettings.weather = () => {
  const u = store.get("units", {});
  const sel = (k, label) => h("label.field.grow", h("span", label), h("select.input", { onchange: (e) => { const v = store.get("units", {}); v[k] = e.target.value; store.set("units", v); router.render(); } },
    UNIT_OPTS[k].map(([v, l]) => h("option", { value: v, selected: (u[k] || "auto") === v }, l))));
  const sw = (label, sub, get, set) => { const i = h("input", { type: "checkbox", checked: get(), onchange: () => set(i.checked, i) }); return h("label.row", h("span.grow", label, sub ? h("br") : null, sub ? h("span.small.muted", sub) : null), h("span.switch", i, h("i"))); };
  return h("details.wx-settings", { open: true },
    h("summary", h("span", { html: icon("cloud"), style: "display:contents" }), h("span.grow", "FreeWeather")),
    h("div.stack",
      h("p.small.muted", "Units follow the suite setting above unless you choose here."),
      h("label.field.grow", h("span", "Forecast source"), h("select.input", { "aria-label": "Forecast source", onchange: (e) => { store.set("provider", e.target.value); const p = places.current(); if (p) data.load(p, { force: true }).catch(() => {}); router.render(); } },
        [["auto", "Auto (Open-Meteo, then MET Norway, then US NWS)"], ...ORDER.map((id) => [id, PROVIDERS[id].pick])].map(([v, l]) => h("option", { value: v, selected: store.get("provider", "auto") === v }, l))),
        h("span.small.muted", "Auto tries them in order and switches by itself when one is down. A source you pick is tried first, with the others as backup.")),
      h("div.row.wrap", sel("temp", "Temperature"), sel("wind", "Wind")),
      h("div.row.wrap", sel("precip", "Rain & snow"), sel("pressure", "Pressure"), sel("dist", "Distance")),
      sw("Animated weather scenes", "Off automatically on low-end devices and with reduced motion.", () => store.get("scene", true), (v) => { store.set("scene", v); router.render(); }),
      sw("Alert notifications", "New warnings while FreeWeather is open.", () => notifyOn(), async (v, i) => { if (v) i.checked = await enableNotify(); else store.set("notify", false); }),
      sw("Show my location in places", "", () => store.get("useGps", true), (v) => { store.set("useGps", v); router.render(); }),
      lazySlot(M.settings, (m) => m.weatherPrefRows(() => router.render())),
      h("label.field.grow", h("span", "Skin type (for sunburn times)"), h("select.input", { onchange: (e) => { const v = +e.target.value; store.set("skin", v ? { spf: 1, ...(store.get("skin", null) || {}), type: v } : null); router.render(); } },
        [["0", "Not set"], ["1", "I · very fair, always burns"], ["2", "II · fair, usually burns"], ["3", "III · medium, sometimes burns"], ["4", "IV · olive, rarely burns"], ["5", "V · brown, very rarely burns"], ["6", "VI · dark, almost never burns"]]
          .map(([v, l]) => h("option", { value: v, selected: String(store.get("skin", null)?.type || 0) === v }, l)))),
      h("button.btn.ghost.sm", { type: "button", onclick: async () => { if (await confirmDialog("Clear saved forecasts?", "Offline copies of forecasts and history are deleted. Your places stay.", "Clear", true)) { await clearCache(); toast("Saved forecasts cleared."); refresh(true); } } }, "Clear saved forecasts"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => { go("#/"); setTimeout(() => startTour(true), 500); } }, "Show the tour again"),
      h("div.about.small",
        h("strong", "Data & credits"),
        h("p", { html: 'Weather, air quality, pollen, marine, history and geocoding by <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a>, licensed <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> (models from national weather services; air quality from <a href="https://atmosphere.copernicus.eu/" target="_blank" rel="noopener">CAMS / Copernicus</a>).' }),
        h("p", { html: 'Rain radar by <a href="https://www.rainviewer.com/" target="_blank" rel="noopener">RainViewer</a>. Map tiles © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors; place names for "my location" by <a href="https://nominatim.org/" target="_blank" rel="noopener">Nominatim</a> (ODbL).' }),
        h("p", { html: 'Backup forecasts: <a href="https://api.met.no/" target="_blank" rel="noopener">MET Norway</a> (CC BY 4.0, data from the Norwegian Meteorological Institute) and, in the US, the <a href="https://www.weather.gov/" target="_blank" rel="noopener">National Weather Service</a> (public domain). Values a backup does not give (rain chance, gusts, UV...) are estimated or left out, and the source is named under the forecast.' }),
        h("p", { html: 'US official alerts from the <a href="https://www.weather.gov/" target="_blank" rel="noopener">National Weather Service</a>. FreeWeather\'s own alerts are computed hints, not official warnings.' }),
        h("p", { html: 'Model comparison, ensembles (also the "how sure?" dots), previous runs (the forecast check), the seasonal outlook and river flow (<a href="https://www.globalfloods.eu/" target="_blank" rel="noopener">GloFAS</a>, Copernicus) also via Open-Meteo.' }),
        h("p", { html: 'Satellite imagery from <a href="https://earthdata.nasa.gov/gibs" target="_blank" rel="noopener">NASA GIBS</a>. Kp index and aurora nowcast from <a href="https://www.swpc.noaa.gov/" target="_blank" rel="noopener">NOAA SWPC</a>. Tropical cyclones from <a href="https://www.gdacs.org/" target="_blank" rel="noopener">GDACS</a>.' }),
        h("p.muted", "No API keys, no accounts, no trackers. Requests go straight from your device to these free services."))));
};

/* ------------------------------------------------------------- start */
(async () => {
  const launched = await handleLaunch();
  if (!places.current() && !launched && places.gpsPlace()) places.select("gps");
  router.render();
  if (launched) go(launchRoute());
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
