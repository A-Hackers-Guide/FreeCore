// FreeMusic service worker: app shell offline, artwork cached as you browse.
// Streamed audio (archive.org, radio, podcasts) is never cached here; your own
// library and your downloads live in IndexedDB and play offline.
importScripts("../core/sw-lib.js");
freecoreSW({
  name: "freemusic",
  version: 2,
  shell: ["./", "index.html", "style.css", "app.js", "player.js", "store.js", "sources.js", "library.js", "tags.js", "ui.js",
    "views.js", "radio.js", "libview.js", "nowplaying.js", "offline.js", "downloads.js", "stats.js", "smart.js", "podcasts.js",
    "books.js", "radiofrom.js", "karaoke.js", "pip.js", "car.js", "alarm.js", "manifest.webmanifest", "icon.svg",
    "icons/radio.svg", "icons/podcast.svg", "icons/bookmark.svg", "icons/library.svg", "icons/search.svg", "icons/car.svg", "icons/music.svg"],
  runtime: [/^https:\/\/archive\.org\/services\/img\//, /^https:\/\/is\d-ssl\.mzstatic\.com\//],
  runtimeMax: 250,
});
