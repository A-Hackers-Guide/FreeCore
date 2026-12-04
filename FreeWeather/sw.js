// FreeWeather service worker: the app shell works offline. Forecasts are kept
// in IndexedDB by the app itself (so "updated X ago" is honest); only radar and
// map tiles you've viewed are cached here.
importScripts("../core/sw-lib.js");
freecoreSW({
  name: "freeweather",
  version: 1,
  shell: ["./", "index.html", "style.css", "app.js", "wx.js", "api.js", "places.js", "data.js", "model.js", "alerts.js", "activities.js",
    "scene.js", "charts.js", "radar.js", "ui.js", "home.js", "pages.js", "modes.js", "manifest.webmanifest", "icon.svg",
    "icons/today.svg", "icons/radar.svg", "icons/air.svg", "icons/places.svg", "icons/tv.svg"],
  runtime: [/^https:\/\/tile\.openstreetmap\.org\//, /^https:\/\/tilecache\.rainviewer\.com\//],
  runtimeMax: 400,
});
