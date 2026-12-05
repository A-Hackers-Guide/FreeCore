// FreeBooks service worker: app shell offline, covers cached as you browse.
// Downloaded and imported books live in IndexedDB ("freebooks-files") on this
// device, so they open offline without the network.
importScripts("../core/sw-lib.js");

// Share target: files shared to FreeBooks are stashed in a cache the app
// imports on launch (on this device only); shared text/links become a search.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "POST" || !url.pathname.endsWith("/share-target")) return;
  e.respondWith((async () => {
    let n = 0, text = "";
    try {
      const fd = await e.request.formData();
      const c = await caches.open("freebooks-share");
      for (const f of fd.getAll("books")) {
        if (!f || typeof f === "string" || !f.name) continue;
        await c.put(`./shared/${Date.now()}-${n++}`, new Response(f, { headers: { "content-type": f.type || "application/octet-stream", "x-name": encodeURIComponent(f.name) } }));
      }
      text = [fd.get("title"), fd.get("text"), fd.get("url")].filter(Boolean).join(" ").trim();
    } catch {}
    return Response.redirect(n ? "./#/library" : text ? "./#/search?q=" + encodeURIComponent(text.slice(0, 120)) : "./", 303);
  })());
});

freecoreSW({
  name: "freebooks",
  version: 21,
  shell: ["./", "index.html", "style.css", "app.js", "reader.js", "views.js", "libview.js", "books.js", "store.js", "sources.js", "olsource.js", "formats.js", "formats-more.js", "zip.js", "ui.js",
    "pages.js", "profiles.js", "journal.js", "review.js", "discover.js", "opds.js", "audio.js", "translate.js", "fonts.js", "xray.js",
    "logic.js", "rsvp.js", "vocab.js", "clippings.js", "insights.js", "wikisource.js",
    "docx.js", "cite.js", "tools.js", "study.js", "club.js", "virtual.js", "streak.js", "safe.js", "cards.js", "flash.js", "flash-logic.js",
    // Textbook scanning (the OCR engine and language data in core/vendor/tesseract are cached on first use, not here).
    "scan.js", "scan-store.js", "scan-image.js", "scan-text.js", "pdf-images.js",
    "manifest.webmanifest", "icon.svg", "icons/book.svg", "icons/search.svg", "icons/library.svg", "icons/note.svg", "icons/upload.svg"],
  runtime: [/^https:\/\/www\.gutenberg\.org\/cache\/epub\/\d+\/pg\d+\.cover/, /^https:\/\/archive\.org\/services\/img\//, /^https:\/\/covers\.openlibrary\.org\//, /^https:\/\/upload\.wikimedia\.org\//],
  runtimeMax: 400,
  // Covers are plain <img> loads, so the image hosts answer "opaque" (no-CORS)
  // responses, which the browser charges as several MB of storage each. Keep
  // the 30 most recent: the library's not-yet-downloaded books still show their
  // covers offline, while downloaded books use the cover stored with the file.
  // Only the hosts above are cached (a restored record can't add one).
  opaque: 30,
});
