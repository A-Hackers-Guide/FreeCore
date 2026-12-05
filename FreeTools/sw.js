// FreeTools service worker: every tool works offline. Currency rates are
// cached by the app itself (IndexedDB), not here.
importScripts("../core/sw-lib.js");
freecoreSW({
  name: "freetools",
  version: 12,
  shell: ["./", "index.html", "style.css", "app.js", "registry.js", "data.js", "ui.js", "services.js", "ux4.js",
    "tools/clock.js", "tools/code.js", "tools/convert.js", "tools/dev.js", "tools/device.js", "tools/files.js",
    "tools/hardware.js", "tools/life.js", "tools/math.js", "tools/media.js", "tools/pdf2.js", "tools/science.js",
    "tools/text.js", "tools/time.js", "tools/web.js",
    "tools/calc3.js", "tools/play.js", "tools/text3.js", "tools/dev3.js", "tools/files3.js", "tools/image3.js", "tools/audio3.js", "tools/life3.js", "tools/device3.js",
    "lib/calc3.js", "lib/play.js", "lib/text3.js", "lib/dev3.js", "lib/pdf3.js", "lib/files3.js", "lib/image3.js", "lib/audio3.js", "lib/life3.js", "lib/device3.js",
    "styles/calc3.css", "styles/play.css", "styles/text3.css", "styles/dev3.css", "styles/files3.css", "styles/image3.css", "styles/audio3.css", "styles/life3.css", "styles/device3.css",
    "tools/q5.js", "lib/q5.js", "styles/q5.css", "lib/numparse.js", "lib/home.js", "tools/r7.js", "lib/r7.js",
    "tools/r6dev.js", "tools/r6life.js", "tools/r6docs.js", "tools/r6media.js", "lib/r6dev.js", "lib/r6life.js", "lib/r6docs.js", "lib/r6media.js", "styles/r6.css",
    "tools/learn4.js", "tools/study5.js", "lib/study5.js", "tools/sci4.js", "tools/lang4.js", "tools/life4.js", "tools/make4.js", "tools/dev4.js",
    "lib/learn4.js", "lib/sci4.js", "lib/wordlist4.js", "lib/lang4.js", "lib/life4.js", "lib/make4.js", "lib/dev4.js", "lib/a11y4.js", "styles/r4.css",
    "lib/barcode.js", "lib/base.js", "lib/cal.js", "lib/codefmt.js", "lib/color.js", "lib/cron.js",
    "lib/datefmt.js", "lib/datemath.js", "lib/escape.js", "lib/exif.js", "lib/expr.js", "lib/gif.js",
    "lib/hwtext.js", "lib/ico.js", "lib/jsontools.js", "lib/jwt.js", "lib/life.js", "lib/matrix.js", "lib/md5.js",
    "lib/midi.js", "lib/net.js", "lib/numbers.js", "lib/numtheory.js", "lib/pdf.js", "lib/pdfx.js", "lib/qr.js",
    "lib/quantize.js", "lib/recipe.js", "lib/science.js", "lib/secrets.js", "lib/solve.js", "lib/subs.js",
    "lib/sun.js", "lib/svgo.js", "lib/text.js", "lib/units.js", "lib/wav.js", "lib/words.js", "lib/xml.js",
    "lib/yaml.js", "lib/zip.js", "lib/guard.js", "lib/offthread-worker.js", "cards.js", "playground.html", "playground-sandbox.js",
    "manifest.webmanifest", "icon.svg", "icons/calculator.svg", "icons/convert.svg", "icons/timer.svg", "icons/qr.svg"],
});
