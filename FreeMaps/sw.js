// FreeMaps service worker. App + core files are network-first with an
// offline copy; map tiles you've viewed are cached (capped) so the map still
// works offline in places you've already seen. No bulk tile downloading
// (the OSM tile policy forbids it). Rain-radar tiles are not cached: they
// go stale within minutes. Screens that load on demand are still listed
// here so every screen works offline after the first visit.
//
// Opaque (no-CORS) tiles: the transit base map's server sends no CORS header,
// so its tiles are opaque responses. Core no longer keeps those by default
// (the browser counts each one as several megabytes of storage quota, and its
// status can't be checked). We opt in for a small, bounded number: 30 is
// about one phone screen of the transit map plus its edges, so the last area
// you looked at still shows offline, while at most ~30 opaque entries can
// count against the quota (the other tile servers send CORS and are cached
// normally, up to runtimeMax). Opaque entries are dropped oldest-first; a
// server error cached as a tile goes away the same way.
importScripts("../core/sw-lib.js");
freecoreSW({
  name: "freemaps",
  version: 20,
  shell: ["./", "index.html", "msgcard.js", "liveloc.js", "app.js", "style.css", "map.js", "geo.js", "api.js", "services.js", "data.js", "location.js", "nav.js", "navui.js",
    "ui.js", "icons.js", "directions.js", "saved.js", "tracks.js", "measure.js", "weather.js", "reach.js", "placeinfo.js",
    "radar.js", "events.js", "bikes.js", "hike.js", "sky.js", "iss.js", "draw.js", "qr.js", "share.js", "travel.js", "access.js", "quiz.js", "commute.js", "countries.js",
    "oh.js", "coords.js", "fitstats.js", "fitness.js", "terrain.js", "offpack.js", "offline.js", "compass.js", "notes.js", "parking.js",
    "navextra.js", "listshare.js", "wayback.js",
    "emergency.js", "sos.js", "checkin.js", "trails.js", "grades.js", "filters.js", "wikilayer.js",
    "routeflags.js", "placename.js", "cleanview.js", "compare.js", "gbfs.js", "placesio.js", "levels.js", "indoor.js",
    "gpsfilter.js", "stoporder.js", "tripcost.js", "printdir.js", "cluster.js", "reminders.js", "freedrive.js", "mapviews.js", "stoplines.js",
    "tripcalc.js", "transitlines.js", "remindlogic.js", "odometer.js", "viewlogic.js",
    "routemodel.js", "netpolicy.js", "geochain.js", "tour.js", "maplist.js", "safe.js", "xmlscan.js",
    "manifest.webmanifest", "icon.svg", "icon-192.png"],
  runtime: [
    /^https:\/\/tile\.openstreetmap\.org\//,
    /^https:\/\/tile\.openstreetmap\.de\//,
    /^https:\/\/[abc]\.tile\.openstreetmap\.fr\//,
    /^https:\/\/[abc]\.tile\.opentopomap\.org\//,
    /^https:\/\/server\.arcgisonline\.com\/ArcGIS\/rest\/services\//,
    /^https:\/\/[abcd]\.basemaps\.cartocdn\.com\//,
    /^https:\/\/[abc]\.tile-cyclosm\.openstreetmap\.fr\//,
    /^https:\/\/tileserver\.memomaps\.de\//,
    /^https:\/\/tile\.waymarkedtrails\.org\//,
    /^https:\/\/[abc]\.tiles\.openrailwaymap\.org\//,
    // Terrain tiles (AWS open data) behind contours, slope, relief and elevation.
    /^https:\/\/s3\.amazonaws\.com\/elevation-tiles-prod\//,
  ],
  runtimeMax: 1500,
  opaque: 30,
});
