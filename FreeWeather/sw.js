// FreeWeather service worker: the app shell works offline. Forecasts are kept
// in IndexedDB by the app itself (so "updated X ago" is honest); only radar and
// map / satellite tiles you've viewed are cached here. Tiles are loaded with
// CORS (every tile server sends it), so they are ordinary responses with a
// known size and no opaque opt-in is needed.
importScripts("../core/sw-lib.js");
freecoreSW({
  name: "freeweather",
  version: 13,
  shell: ["./", "index.html", "style.css", "app.js", "wx.js", "api.js", "safe.js", "places.js", "data.js", "model.js", "alerts.js", "activities.js",
    "scene.js", "charts.js", "radar.js", "ui.js", "home.js", "pages.js", "modes.js", "astro.js", "insights.js", "cards.js", "settings-ui.js",
    "nudges.js", "a11y.js", "sharecard.js", "msgcard.js", "ambient.js", "extra.js", "maps.js",
    "story.js", "models.js", "history.js", "health.js", "rules.js", "trips.js", "csv.js", "story-ui.js", "models-ui.js", "history-ui.js", "sun-ui.js",
    "rules-ui.js", "trips-ui.js", "export.js",
    "wellness.js", "mountain.js", "sky.js", "energy.js", "surf.js", "body-ui.js", "mountain-ui.js", "sky-ui.js", "energy-ui.js", "wind-ui.js", "wallpaper.js", "tz.js", "net.js", "units.js", "providers.js",
    "precip.js", "contrast.js", "dedupe.js", "light.js", "light-ui.js", "severe.js", "explain-ui.js", "print-ui.js", "mini-ui.js", "plants.js", "plants-ui.js",
    "pollen.js", "pollen-ui.js", "airing.js", "airing-ui.js", "roads.js",
    "confidence.js", "confidence-ui.js", "verify.js", "verify-ui.js", "nowcast.js", "nowcast-ui.js", "outlook.js", "outlook-ui.js", "why.js", "why-ui.js", "tvcycle.js", "manifest.webmanifest", "icon.svg",
    "icons/today.svg", "icons/radar.svg", "icons/air.svg", "icons/places.svg", "icons/tv.svg"],
  runtime: [/^https:\/\/tile\.openstreetmap\.org\//, /^https:\/\/tilecache\.rainviewer\.com\//, /^https:\/\/gibs\.earthdata\.nasa\.gov\//],
  runtimeMax: 400,
});
// Tiles cached before the switch to CORS are opaque: a CORS image can't use
// them (it would show a broken tile) and their real size is unknown, so they
// are dropped once when this version takes over.
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.open("freeweather-runtime").then(async (c) => {
    for (const k of await c.keys()) { const r = await c.match(k); if (!r || r.type === "opaque") await c.delete(k); }
  }).catch(() => {}));
});
