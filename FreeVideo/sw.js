// FreeVideo service worker: app shell offline, thumbnails cached; streamed
// video is never cached (downloads live in IndexedDB, see downloads.js).
importScripts("../core/sw-lib.js");
freecoreSW({
  name: "freevideo",
  version: 2,
  shell: [
    "./", "index.html", "style.css", "manifest.webmanifest", "icon.svg",
    "icons/continue.svg", "icons/search.svg", "icons/download.svg", "icons/library.svg",
    "app.js", "ctx.js", "state.js", "ui.js", "player.js", "subs.js", "local.js",
    "logic.js", "recs.js", "qr.js", "fx.js", "downloads.js",
    "sources/net.js", "sources/archive.js", "sources/nasa.js", "sources/jellyfin.js", "sources/commons.js", "sources/peertube.js",
    "pages/home.js", "pages/browse.js", "pages/search.js", "pages/library.js", "pages/server.js",
    "pages/item.js", "pages/watch.js", "pages/lists.js", "pages/collections.js", "pages/me.js",
  ],
  runtime: [
    /^https:\/\/archive\.org\/services\/img\//,
    /^https:\/\/images-assets\.nasa\.gov\/.*\.(jpe?g|png)$/i,
    /^https:\/\/upload\.wikimedia\.org\/.*\.(jpe?g|png)$/i,
    /^https:\/\/[^/]+\/lazy-static\/(previews|thumbnails)\//,
    /^https:\/\/[^/]+\/static\/(previews|thumbnails)\//,
  ],
});
