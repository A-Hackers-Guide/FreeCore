importScripts("core/sw-lib.js");
// The hub lives one level up from the apps, so its core paths are "core/...".
freecoreSW({ name: "freecore-hub", version: 1, core: false, shell: ["./", "index.html", "hub.js", "hub.css", "manifest.webmanifest", "icon.svg", "core/core.js", "core/core.css", "core/icons.js", "core/apps.js", "core/device.js", "core/install.js", "core/spatial.js", "core/suite.js", "launcher.js"] });
