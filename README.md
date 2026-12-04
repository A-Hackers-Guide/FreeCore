# FreeCore

**Everyday apps, completely free.** FreeCore is a family of open-source web apps
that install like native apps on phones, PCs, Macs, Chromebooks and VR headsets.
No ads, no accounts, no tracking. Everything you save stays on your device.

**Open it:** https://a-hackers-guide.github.io/FreeCore/

| App | What it does | Link |
|---|---|---|
| **FreeMessenger** | Free texting, voice and video calls. Your username works like a phone number. | [open](https://a-hackers-guide.github.io/FreeMessenger/) · [source](https://github.com/A-Hackers-Guide/FreeMessenger) |
| **FreeMusic** | Live radio from 50,000+ stations, free legal music from the Internet Archive, your own music library, synced lyrics, 10-band EQ, playlists, sleep timer. | [open](https://a-hackers-guide.github.io/FreeCore/FreeMusic/) |
| **FreeMaps** | Maps (street, topo, satellite, dark), search, voice turn-by-turn GPS for driving, cycling and walking, saved places, trip recorder with GPX. | [open](https://a-hackers-guide.github.io/FreeCore/FreeMaps/) |
| **FreeVideo** | Classic films and TV from the Internet Archive, NASA videos, your own videos and your own Jellyfin server, with subtitles, resume and picture-in-picture. | [open](https://a-hackers-guide.github.io/FreeCore/FreeVideo/) |
| **FreeWeather** | Forecasts, rain radar, air quality, pollen, UV and severe-weather alerts. | [open](https://a-hackers-guide.github.io/FreeCore/FreeWeather/) |
| **FreeBooks** | 70,000+ free classic ebooks and your own EPUBs, with read-aloud and highlights. | [open](https://a-hackers-guide.github.io/FreeCore/FreeBooks/) |
| **FreeNotes** | Notes, to-dos, checklists and a calendar that stay on your device. | [open](https://a-hackers-guide.github.io/FreeCore/FreeNotes/) |
| **FreePhotos** | On-device gallery and a full photo editor, collages, albums and slideshows. | [open](https://a-hackers-guide.github.io/FreeCore/FreePhotos/) |
| **FreeGames** | Original arcade, puzzle and board games for one or two players. | [open](https://a-hackers-guide.github.io/FreeCore/FreeGames/) |
| **FreeArithmetic** | Every school subject for every grade, with lessons, labs, practice and tests. | [open](https://a-hackers-guide.github.io/FreeCore/FreeArithmetic/) |
| **FreeTools** | Calculator, converters, timers, QR codes, PDF and image tools and more. | [open](https://a-hackers-guide.github.io/FreeCore/FreeTools/) |

The hub has a **Today** view (continue watching, reading and listening, today's tasks,
weather, streaks: read only from this device), pinned and arranged apps, search across
every app's screens, per-app storage, and [privacy](https://a-hackers-guide.github.io/FreeCore/#/privacy),
[accessibility](https://a-hackers-guide.github.io/FreeCore/#/accessibility) and
[keyboard shortcut](https://a-hackers-guide.github.io/FreeCore/#/shortcuts) pages.

## The foundation

Every app is built on [`core/`](core/README.md): one design system, one runtime
(DOM helpers, router, dialogs, storage, offline support, keyboard shortcuts, app
switcher) and one shared settings store. Plain JavaScript modules, with no framework and no
build step. A new Free app is a folder with `index.html`, `app.js`, `style.css`,
`sw.js` and a manifest. See [core/README.md](core/README.md).

```
node tools/serve.mjs        # local dev server at http://localhost:8420/FreeCore/
node tools/make-icons.mjs   # render icon.svg → icon-192/512.png for every app
```

Pushing to `main` publishes everything to GitHub Pages (`.github/workflows/pages.yml`).

## Credits

Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors ·
topo tiles © OpenTopoMap (CC-BY-SA) · satellite © Esri · dark/light basemaps © CARTO ·
routing by FOSSGIS OSRM · search by Photon (komoot) and Nominatim · radio directory by
[radio-browser.info](https://www.radio-browser.info/) · lyrics by [LRCLIB](https://lrclib.net/) ·
films and music via the [Internet Archive](https://archive.org/) · NASA media is public domain ·
icons are Material Icons (Apache 2.0).

MIT License.
