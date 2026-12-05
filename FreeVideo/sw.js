// FreeVideo service worker: app shell offline, thumbnails cached; streamed
// video is never cached (downloads live in IndexedDB, see downloads.js).
// vendor/hls.light.min.js (~300 KB) is left out of the shell: it's only
// loaded for HLS streams, which need the network anyway.
importScripts("../core/sw-lib.js");
freecoreSW({
  name: "freevideo",
  version: 18,
  shell: [
    "./", "index.html", "style.css", "manifest.webmanifest", "icon.svg",
    "icons/continue.svg", "icons/search.svg", "icons/download.svg", "icons/library.svg",
    "app.js", "ctx.js", "state.js", "ui.js", "player.js", "subs.js", "local.js",
    "logic.js", "recs.js", "qr.js", "fx.js", "downloads.js",
    "m3u.js", "streams.js", "hlsplay.js", "extras.js", "learn.js", "wellbeing.js", "gif.js", "gifworker.js", "webm.js", "media.js",
    "party.js", "learnpanel.js", "wbguard.js", "commands.js", "keys.js",
    "channels.js", "channeldata.js", "ownmedia.js", "avatars.js", "companion.js", "a11y.js", "marks.js",
    "timeline.js", "editor.js", "diary.js", "subedit.js", "scenes.js", "tools.js", "vr360.js", "pagekeys.js",
    "robust.js", "overlays.js", "tour.js", "vgrid.js",
    "study.js", "studytools.js", "../FreeBooks/flash-logic.js", "queue.js", "queueui.js", "chapfile.js", "remote.js",
    "thumbs.js", "resilience.js", "textcodec.js", "safe.js", "cards.js", "livesync.js",
    "allow.js", "tonight.js", "groups.js", "insights.js", "bookmarks.js", "dlqueue.js", "quick.js",
    "sources/net.js", "sources/archive.js", "sources/nasa.js", "sources/jellyfin.js", "sources/commons.js", "sources/peertube.js", "sources/loc.js", "sources/classics.js", "sources/festival.js",
    "pages/home.js", "pages/browse.js", "pages/search.js", "pages/library.js", "pages/server.js",
    "pages/item.js", "pages/watch.js", "pages/lists.js", "pages/collections.js", "pages/me.js",
    "pages/stream.js", "pages/studio.js", "pages/live.js", "pages/shows.js", "pages/learnhub.js",
    "pages/editor.js", "pages/subeditor.js", "pages/diary.js", "pages/festival.js",
    "pages/tonight.js", "pages/groups.js", "pages/insights.js", "pages/bookmarks.js",
  ],
  runtime: [
    /^https:\/\/archive\.org\/services\/img\//,
    /^https:\/\/images-assets\.nasa\.gov\/.*\.(jpe?g|png)$/i,
    /^https:\/\/upload\.wikimedia\.org\/.*\.(jpe?g|png)$/i,
    /^https:\/\/[^/]+\/lazy-static\/(previews|thumbnails)\//,
    /^https:\/\/[^/]+\/static\/(previews|thumbnails)\//,
    /^https:\/\/tile\.loc\.gov\/.*\.(jpe?g|png|gif)$/i,
  ],
});
