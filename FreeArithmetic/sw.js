// FreeArithmetic service worker (placeholder shell; the real app replaces it).
importScripts("../core/sw-lib.js");
freecoreSW({
  name: "freearithmetic",
  version: 1,
  shell: ["./", "index.html", "app.js", "manifest.webmanifest", "icon.svg"],
});
