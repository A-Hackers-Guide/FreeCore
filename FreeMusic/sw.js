// FreeMusic service worker: app shell offline, artwork cached as you browse.
// Audio (archive.org, radio streams) is never cached here; your own library
// lives in IndexedDB and plays offline.
importScripts("../core/sw-lib.js");
freecoreSW({
  name: "freemusic",
  version: 1,
  shell: ["./", "index.html", "style.css", "app.js", "player.js", "store.js", "sources.js", "library.js", "tags.js", "ui.js",
    "views.js", "radio.js", "libview.js", "nowplaying.js", "manifest.webmanifest", "icon.svg"],
  runtime: [/^https:\/\/archive\.org\/services\/img\//],
  runtimeMax: 150,
});
