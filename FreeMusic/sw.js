// FreeMusic service worker: app shell offline, artwork cached as you browse.
// Streamed audio (archive.org, radio, podcasts) is never cached here; your own
// library and your downloads live in IndexedDB and play offline.
importScripts("../core/sw-lib.js");
freecoreSW({
  name: "freemusic",
  version: 8,
  shell: ["./", "index.html", "style.css", "app.js", "player.js", "store.js", "sources.js", "library.js", "tags.js", "ui.js",
    "views.js", "radio.js", "libview.js", "nowplaying.js", "offline.js", "downloads.js", "stats.js", "smart.js", "podcasts.js",
    "books.js", "radiofrom.js", "karaoke.js", "pip.js", "car.js", "alarm.js", "commands.js", "concerts.js", "classical.js", "info.js",
    "ambience.js", "tools.js", "effects.js", "dj.js", "listenbrainz.js", "libtools.js", "chapters.js",
    "audiomath.js", "formats.js", "rules.js", "analysis.js", "ratings.js", "nowonair.js", "lrcsync.js", "filebrowser.js", "discover.js",
    "radiomap.js", "transcripts.js", "share.js", "party.js", "ringtone.js", "studio.js", "drums.js", "synth.js", "storage.js",
    "eqmath.js", "peq.js", "id3write.js", "chapterparse.js", "keydetect.js", "practice.js", "recap.js", "wrapped.js", "cards.js", "radiorec.js", "browse.js",
    "playlogic.js", "libindex.js", "quiz.js", "quizlogic.js", "notes.js", "app-tour.js",
    "playmath.js", "resume.js", "skips.js", "trim.js", "genreeq.js", "output.js", "sidecar.js", "remote.js",
    "graphmath.js", "graphchain.js", "radiomath.js", "safeout.js", "a11y.js",
    "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png",
    "icons/radio.svg", "icons/podcast.svg", "icons/bookmark.svg", "icons/library.svg", "icons/search.svg", "icons/car.svg", "icons/music.svg"],
  runtime: [/^https:\/\/archive\.org\/services\/img\//, /^https:\/\/is\d-ssl\.mzstatic\.com\//, /^https:\/\/(upload|thumb)\.wikimedia\.org\//],
  runtimeMax: 250,
});
