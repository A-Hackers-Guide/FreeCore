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
| `dialog({ title, body, actions, wide })` → Promise | Modal (bottom sheet on phones). Also `confirmDialog`, `promptDialog`, `menu(eventOrEl, items)`. |
| `makeStore(ns)` | Namespaced localStorage JSON: `get/set/update/remove/on`. |
| `settings` | Suite-wide settings (`theme`, `units`). `extraSettings[app] = () => Node` adds rows to the Settings dialog. |
| `openDB(name, stores)` | IndexedDB key-value: `get/put/del/all/keys/entries/clear/putMany`. Stores Blobs and file handles. |
| `fetchJSON(url, { timeout, retries })`, `cached(key, ttl, fn)` | Network with timeout/retry, short session cache. |
| `fmt.time/bytes/num/distance/speed/duration/ago/clock` | Formatting (distance/speed honour the units setting). |
| `shortcut(combo, desc, fn, { when })` → `off()` | Keyboard shortcuts, listed in the `?` help. `when()` gates it (key left alone when false); returns an unregister function. Ignored while a dialog is open. |
| `shareOrCopy`, `downloadBlob`, `pickFiles`, `keepAwake`, `lazyImg`, `hashColor`, `rangeFill`, `debounce`, `throttle`, `shuffleArray`, `uid`, `clamp` | Small helpers. |
| `APPS`, `openSwitcher(here)`, `appIcon(app)` | The suite registry and app switcher. |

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
