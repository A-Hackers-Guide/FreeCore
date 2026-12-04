// FreeMaps service worker. App + core files are network-first with an
// offline copy; map tiles you've viewed are cached (capped) so the map still
// works offline in places you've already seen. No bulk tile downloading
// (the OSM tile policy forbids it). Rain-radar tiles are not cached: they
// go stale within minutes. Screens that load on demand are still listed
// here so every screen works offline after the first visit.
importScripts("../core/sw-lib.js");
freecoreSW({
  name: "freemaps",
  version: 8,
  shell: ["./", "index.html", "app.js", "style.css", "map.js", "geo.js", "api.js", "services.js", "data.js", "location.js", "nav.js", "navui.js",
    "ui.js", "icons.js", "directions.js", "saved.js", "tracks.js", "measure.js", "weather.js", "reach.js", "placeinfo.js",
    "radar.js", "events.js", "bikes.js", "hike.js", "sky.js", "iss.js", "draw.js", "qr.js", "share.js", "travel.js", "access.js", "quiz.js", "commute.js", "countries.js",
    "oh.js", "coords.js", "fitstats.js", "fitness.js", "terrain.js", "offpack.js", "offline.js", "compass.js", "notes.js", "parking.js",
    "navextra.js", "listshare.js", "wayback.js",
    "emergency.js", "sos.js", "checkin.js", "trails.js", "grades.js", "filters.js", "wikilayer.js",
    "routeflags.js", "placename.js", "compare.js", "gbfs.js", "placesio.js", "levels.js", "indoor.js",
    "gpsfilter.js", "stoporder.js", "tripcost.js", "printdir.js", "cluster.js", "reminders.js", "freedrive.js", "mapviews.js", "stoplines.js",
    "tripcalc.js", "transitlines.js", "remindlogic.js", "odometer.js", "viewlogic.js",
    "routemodel.js", "netpolicy.js", "tour.js", "maplist.js",
    "manifest.webmanifest", "icon.svg", "icon-192.png"],
  runtime: [
    /^https:\/\/tile\.openstreetmap\.org\//,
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
});
