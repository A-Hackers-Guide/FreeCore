importScripts("core/sw-lib.js");
// The hub lives one level up from the apps, so its core paths are "core/...".
freecoreSW({ name: "freecore-hub", version: 21, core: false, shell: ["./", "index.html", "hub.js", "hub.css", "manifest.webmanifest", "icon.svg", "icon-192.png", "changelog.json", "core/core.js", "core/core.css", "core/icons.js", "core/apps.js", "core/device.js", "core/install.js", "core/spatial.js", "core/suite.js", "core/messenger.js", "core/intents.js", "core/clean.js", "core/extras.js", "core/links.js", "core/pure.js", "core/qr.js", "launcher.js"] });
