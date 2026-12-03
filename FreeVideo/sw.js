// FreeVideo service worker: app shell offline, thumbnails cached; video is never cached.
importScripts("../core/sw-lib.js");
freecoreSW({
  name: "freevideo",
  version: 1,
  shell: [
    "./", "index.html", "style.css", "manifest.webmanifest", "icon.svg",
    "app.js", "ctx.js", "state.js", "ui.js", "player.js", "subs.js", "local.js",
    "sources/net.js", "sources/archive.js", "sources/nasa.js", "sources/jellyfin.js",
    "pages/home.js", "pages/browse.js", "pages/search.js", "pages/library.js", "pages/server.js",
    "pages/item.js", "pages/watch.js", "pages/lists.js",
  ],
  runtime: [
    /^https:\/\/archive\.org\/services\/img\//,
    /^https:\/\/images-assets\.nasa\.gov\/.*\.(jpe?g|png)$/i,
  ],
});
