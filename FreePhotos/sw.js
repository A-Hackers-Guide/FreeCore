// FreePhotos service worker: app shell offline + OpenStreetMap preview tiles.
// Photos never pass through here: they live in IndexedDB / linked folders.
//
// Share target: the system share sheet POSTs files to ./share-target. They are
// put in a local Cache ("freephotos-share") on this device only, then the app
// opens and imports them. Nothing is sent to any server.
importScripts("../core/sw-lib.js");

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "POST") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.endsWith("/share-target")) return;
  e.respondWith((async () => {
    try {
      const form = await req.formData();
      const cache = await caches.open("freephotos-share");
      let n = 0;
      for (const f of form.getAll("media")) {
        if (!f || typeof f === "string" || !/^(image|video)\//.test(f.type || "")) continue;
        const headers = { "content-type": f.type, "x-name": encodeURIComponent(f.name || "shared"), "x-modified": String(f.lastModified || Date.now()) };
        await cache.put(new Request("./shared/" + Date.now() + "-" + (n++)), new Response(f, { headers }));
      }
    } catch (err) { /* fall through: the app still opens */ }
    return Response.redirect("./?share-target=1#/", 303);
  })());
});

freecoreSW({
  name: "freephotos",
  version: 13,
  shell: ["./", "index.html", "style.css", "app.js", "icons.js", "store.js", "library.js", "exif.js", "dates.js", "recipe.js", "pixels.js",
    "render.js", "gif.js", "ui.js", "views.js", "viewer.js", "editor.js", "create.js", "share.js", "batch.js",
    "capture.css", "video.css", "design.css", "geometry.js", "stickers.js", "glpipe.js", "analyze.js", "organize.js", "smart.js",
    "camera.js", "scan.js", "scanmath.js", "soundtrack.js", "video.js", "movie.js", "design.js", "designmath.js",
    "lut.js", "luts.js", "print.js", "printmath.js", "zip.js", "batchexport.js", "stats.js", "insights.js", "vaultcrypto.js", "vault.js", "safety.js", "faces.js", "features.css",
    "fx.js", "liquify.js", "editorfx.js", "raw.js", "cullmath.js", "cull.js", "mergemath.js", "mergeworker.js", "merge.js", "socialmath.js", "social.js", "frame.js", "pro.css",
    "rules.js", "events.js", "catalog.js", "slides.js", "ruleui.js", "eventsview.js", "toolsui.js", "more.css",
    "optics.js", "pipeline.js", "pixjob.js", "pixelworker.js", "tabsync.js", "progressive.js", "librarytools.js", "libraryui.js", "textfromphoto.js", "ocrtext.js", "../FreeBooks/flash-logic.js",
    "manifest.webmanifest", "icon.svg", "icons/photos.svg", "icons/albums.svg", "icons/search.svg", "icons/create.svg", "icons/memories.svg", "icons/add.svg"],
  runtime: [/^https:\/\/tile\.openstreetmap\.org\//],
  runtimeMax: 300,
});
