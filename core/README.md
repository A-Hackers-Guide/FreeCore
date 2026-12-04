# FreeCore foundation

Every Free app (FreeMusic, FreeMaps, FreeVideo, and whatever comes next) is a
plain-JavaScript PWA that imports this folder. No framework, no bundler, no
build step: edit a file, reload, done.

All apps are served from the same origin (`a-hackers-guide.github.io`), so the
**theme and units are shared across the whole suite** (`localStorage` keys
`freecore.*`), and FreeMessenger sits right next to them at `/FreeMessenger/`.

## Layout of an app

```
FreeXxx/
  index.html            <html lang="en" data-app="xxx">, links ../core/core.css + style.css, loads app.js as a module
  app.js                import { ... } from "../core/core.js"
  style.css             app-only styles (use the core tokens: --accent, --panel, --line, ...)
  sw.js                 importScripts("../core/sw-lib.js"); freecoreSW({ name, version, shell, runtime })
  manifest.webmanifest  id/scope "./", icons icon-192.png / icon-512.png / icon.svg
  icon.svg, icon-192.png, icon-512.png
```

Register the app in `core/core.js` → `APPS` (id, name, path, color, icon, desc)
and give it an accent in `core/core.css` (`:root[data-app="xxx"] { --accent: … }`).
Run `node tools/make-icons.mjs` to generate its PNG icons.

## API (core/core.js)

| Export | What it does |
|---|---|
| `h(tag, attrs?, ...children)` | Element builder. `h("button.btn.primary", { onclick }, "Play")`. Attrs: `html`, `class`, `style` (obj), `dataset`, `on<event>`. |
| `$`, `$$`, `clear(el)` | Query helpers. |
| `icon(name)` / `iconBtn(name, label, onclick, cls?)` | SVG icons from `icons.js` (`PATHS` lists all names). |
| `shell({ app, nav, footer?, topActions? })` | Builds the responsive frame: side nav on desktop, top bar + bottom tabs on phones. Returns `{ main, dock, ... }`. `nav` items: `{ href: "#/x", label, icon, tab: true, short? }`, `"-"` separator, `{ label }` heading. Put a player in `dock`. |
| `makeRouter(outlet)` | Hash router: `.add("/artist/:id", (params, query, isCurrent) => Node)`, `.go(path)`, `.render()`. |
| `boot(app)` | Theme, service worker, `?` shortcut help, online/offline toasts. |
| `toast(msg, { action, onAction, ms })` | Snackbar. |
| `dialog({ title, body, actions, wide })` → Promise | Modal (bottom sheet on phones). Also `confirmDialog`, `promptDialog`, `menu(eventOrEl, items)` (item `icon` is a core icon name or a raw `<svg>` string). |
| `makeStore(ns)` | Namespaced localStorage JSON: `get/set/update/remove/on`. |
| `settings` | Suite-wide settings (`theme`, `units`). `extraSettings[app] = () => Node` adds rows to the Settings dialog. |
| `openDB(name, stores)` | IndexedDB key-value: `get/put/del/all/keys/entries/clear/putMany`. Stores Blobs and file handles. |
| `fetchJSON(url, { timeout, retries })`, `cached(key, ttl, fn)` | Network with timeout/retry, short session cache. |
| `fmt.time/bytes/num/distance/speed/duration/ago/clock` | Formatting (distance/speed honour the units setting). |
| `shortcut(combo, desc, fn, { when })` → `off()` | Keyboard shortcuts, listed in the `?` help. `when()` gates it (key left alone when false); `"shift+n"` binds separately from `"n"` (Shift+N falls back to `"n"` if there's no shift binding); returns an unregister function. Ignored while a dialog is open. |
| `pickFiles({ accept, multiple, directory, capture })` | File picker → `File[]`. `capture: "environment"` (or `"user"`) opens the camera directly on phones. |
| `shareOrCopy`, `downloadBlob`, `keepAwake`, `lazyImg`, `hashColor`, `rangeFill`, `debounce`, `throttle`, `shuffleArray`, `uid`, `clamp` | Small helpers. |
| `APPS`, `openSwitcher(here)`, `appIcon(app)` | The suite registry and app switcher. |
| `device` | Live description of what we're running on: `platform`, `browser`, `form` (phone/tablet/desktop/tv/vr/watch), `size`, `input` (touch/mouse/pen/keys/gamepad), `display` (browser/standalone/...), `orient`, `lowEnd`, `fold`, plus `standalone`, `touch`, `tenFoot`, `apple`, `mobile`, `label()`. Listen for `fc:device` on `window` for changes. |
| `devicePrefs()`, `setDevicePref(key, v)` | User overrides: `form`, `textScale`, `motion`, `data`, `haptics` (shared by the whole suite, edited in Settings → This device). |
| `install(app)`, `installSteps(name)`, `canInstall()` | Install like a native app: native prompt where the browser has one, otherwise exact steps for this device (iPhone/iPad Safari + others, Android Chrome/Samsung/Firefox, Mac Safari "Add to Dock", Windows/Linux/ChromeOS Chrome/Edge, Meta Quest, TVs). `boot()` also shows a polite install banner on the 2nd visit, adds iOS meta tags and generates iOS launch screens. |
| `haptic(kind)` | `tap/select/success/warn/error` vibration on touch devices (user can turn off). |
| `setBadge(n)` | Number on the installed app's icon. |
| `persistStorage()`, `storageInfo()` | Ask the browser not to evict offline data; `{ used, quota, persisted }`. |
| `gamepadMap[i] = fn`, `enableSpatialNav()`, `spatialMove(dir)` | Remote / controller navigation (on automatically for TV, VR and gamepads): arrows/D-pad move focus spatially, Enter/A activates, Back/Escape/B goes back. Map extra gamepad buttons (2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 View, 9 Menu, 10 L3, 11 R3, 16 Home) to app actions. Add `data-nav="off"` to an element that wants raw arrow keys (a map canvas), or `data-nav="capture"` on a view while it should own the arrows (a video player). |

| `registerCommand({ id, label, icon?, hint?, keywords?, key?, run })` → `off()` | Adds an action to the **command palette** (Ctrl/Cmd+K, also in Settings). Core registers app switching, themes, settings, backup, install, share, fullscreen; apps should register their main actions (screens, play/pause, "directions home", "new collection"...). `openPalette()` opens it. Add `input: true` (and optionally `label: q => ...`) for a command that takes what the user typed, e.g. `{ id: "music:search", input: true, label: (q) => "Search music for " + q, run: (q) => search(q) }`; it shows for any typed text, ranked after real matches. Add `when: () => bool` to show a command only in some states. |
| `backupDialog()`, `makeBackup()`, `restoreBackup(data, { replace })` | One-file backup of every Free app's data on this device (localStorage `freecore.*` and `free<app>.*` + IndexedDB `free<app>` for music, maps, video, weather, books, notes, photos, games and tools; Blobs/file handles skipped). Put big or rebuildable data in a separate `free<app>-files` / `free<app>-offline` database, which backups leave out (e.g. `freephotos-files`, `freeweather-offline`). New apps must be added to `LS_PREFIX` and `DBS` in `suite.js`. and restore (merge or replace). In Settings as "Backup & move". |
| `sendToMessenger({ text, url })`, `messengerLink(...)` | Opens FreeMessenger (`/FreeMessenger/?share=…`) with the message ready to send to a chat. `shareOrCopy` offers it after copying a link. |

Settings also has theme **High contrast** (`data-theme="contrast"`), a suite-wide **colour** override (`--accent`) and **font** (`data-font="readable"|"mono"`).

### Device attributes on `<html>`

`data-platform`, `data-form`, `data-size`, `data-input`, `data-display`, `data-browser`, `data-orient`, and flags `data-lowend`, `data-fold`, `data-reducemotion`. Style with them, e.g. `:root[data-form="tv"] .my-row { … }`. `--text-scale` holds the current text scale (TV 1.35×, VR 1.2×, × the user's setting). Class `.install-only` hides an element inside installed apps and on TVs.

## CSS components (core/core.css)

`.btn` (`.primary .ghost .danger .sm .block`), `.icon-btn` (`.on .fill .lg .accent`),
`.input`, `.search`, `.switch`, `input.range`, `.chips/.chip`, `.badge`,
`.card`, `.list > .item` (`.thumb .meta .title .sub`), `.grid > .tile`
(`.art .title .sub`, set `--tile` / `--ratio`), `.shelf`, `.empty`, `.skeleton`,
`.spinner`, `.loading`, `.page`, `.page-head`, `.section`, `.row`, `.stack`,
`.muted`, `.small`, `.ellipsis`.

Themes: `auto`, `light`, `dark`, `black` (OLED), all from the same tokens.

## Local development

```
node tools/serve.mjs            # http://localhost:8420/FreeCore/
```

The dev server mirrors GitHub Pages (`/FreeCore/...`, and `/FreeMessenger/`
from `../FreeMessenger-pages/client` if it's there).

## The launcher on other sites

`launcher.js` (repo root) is a self-contained "Free apps" button for any page,
including sites outside FreeCore. It reads the same registry (`core/apps.js`),
renders in Shadow DOM, skips iframes, hides in fullscreen, and can be hidden per
site (Alt+Shift+F brings it back).

```html
<script src="https://a-hackers-guide.github.io/FreeCore/launcher.js" defer></script>
<!-- optional: data-position="bottom-right" data-here="messenger" -->
```

Adding an app to `core/apps.js` updates the launcher on every site at once.
