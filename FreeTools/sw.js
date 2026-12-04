// FreeTools service worker: every tool works offline. Currency rates are
// cached by the app itself (IndexedDB), not here.
importScripts("../core/sw-lib.js");
freecoreSW({
  name: "freetools",
  version: 1,
  shell: ["./", "index.html", "style.css", "app.js", "registry.js", "data.js", "ui.js", "services.js",
    "tools/math.js", "tools/convert.js", "tools/time.js", "tools/text.js", "tools/dev.js", "tools/files.js", "tools/device.js",
    "lib/expr.js", "lib/units.js", "lib/base.js", "lib/datemath.js", "lib/md5.js", "lib/qr.js", "lib/numbers.js", "lib/color.js",
    "lib/text.js", "lib/cron.js", "lib/secrets.js", "lib/exif.js", "lib/pdf.js",
    "manifest.webmanifest", "icon.svg", "icons/calculator.svg", "icons/convert.svg", "icons/timer.svg", "icons/qr.svg"],
});
