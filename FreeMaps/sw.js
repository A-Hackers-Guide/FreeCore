// FreeMaps service worker. App + core files are network-first with an
// offline copy; map tiles you've viewed are cached (capped) so the map still
// works offline in places you've already seen. No bulk tile downloading.
importScripts("../core/sw-lib.js");
freecoreSW({
  name: "freemaps",
  version: 1,
  shell: ["./", "index.html", "app.js", "style.css", "map.js", "geo.js", "api.js", "data.js", "location.js", "nav.js", "navui.js",
    "ui.js", "icons.js", "directions.js", "saved.js", "tracks.js", "measure.js", "manifest.webmanifest", "icon.svg"],
  runtime: [
    /^https:\/\/tile\.openstreetmap\.org\//,
    /^https:\/\/[abc]\.tile\.opentopomap\.org\//,
    /^https:\/\/server\.arcgisonline\.com\/ArcGIS\/rest\/services\/World_Imagery\//,
    /^https:\/\/[abcd]\.basemaps\.cartocdn\.com\//,
  ],
  runtimeMax: 1500,
});
