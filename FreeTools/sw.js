// FreeTools service worker: every tool works offline. Currency rates are
// cached by the app itself (IndexedDB), not here.
importScripts("../core/sw-lib.js");
freecoreSW({
  name: "freetools",
  version: 2,
  shell: ["./", "index.html", "style.css", "app.js", "registry.js", "data.js", "ui.js", "services.js",
    "tools/clock.js", "tools/code.js", "tools/convert.js", "tools/dev.js", "tools/device.js", "tools/files.js",
    "tools/hardware.js", "tools/life.js", "tools/math.js", "tools/media.js", "tools/pdf2.js", "tools/science.js",
    "tools/text.js", "tools/time.js", "tools/web.js",
    "lib/barcode.js", "lib/base.js", "lib/cal.js", "lib/codefmt.js", "lib/color.js", "lib/cron.js",
    "lib/datefmt.js", "lib/datemath.js", "lib/escape.js", "lib/exif.js", "lib/expr.js", "lib/gif.js",
    "lib/hwtext.js", "lib/ico.js", "lib/jsontools.js", "lib/jwt.js", "lib/life.js", "lib/matrix.js", "lib/md5.js",
    "lib/midi.js", "lib/net.js", "lib/numbers.js", "lib/numtheory.js", "lib/pdf.js", "lib/pdfx.js", "lib/qr.js",
    "lib/quantize.js", "lib/recipe.js", "lib/science.js", "lib/secrets.js", "lib/solve.js", "lib/subs.js",
    "lib/sun.js", "lib/svgo.js", "lib/text.js", "lib/units.js", "lib/wav.js", "lib/words.js", "lib/xml.js",
    "lib/yaml.js", "lib/zip.js",
    "manifest.webmanifest", "icon.svg", "icons/calculator.svg", "icons/convert.svg", "icons/timer.svg", "icons/qr.svg"],
});
