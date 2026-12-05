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
| `toast(msg, { action, onAction, ms, id })` queueing | Same message twice at once restarts its timer instead of stacking; at most 3 toasts on screen (oldest plain ones go first); `id` replaces the earlier toast with that id; hover/focus pauses the timer. Still returns the toast element. |
| `plural(n, one, other?, { num, locale })` | Intl.PluralRules + locale number format: `plural(12500, "song")` → "12,500 songs"; `{ num: false }` returns just the word. |
| `formatList(items, { type, style })` | Intl.ListFormat: `formatList(["Radio","Podcasts","Books"])` → "Radio, Podcasts, and Books"; `type: "disjunction"` for "or", `"unit"` for plain commas. |
| `notify(title, { body, tag, icon, url, ask, why, onclick, fallback })` → Promise<bool> | System notification (through the service worker when there is one, needed on Android). `ask: true` runs `askNotify()` first; falls back to a toast when not allowed. |
| `askNotify({ why, force })`, `notifyPermission()` | Explains in our own dialog first, then shows the browser prompt only on "Allow"; "Not now" is remembered for 30 days per app. Permission: `granted/denied/default/unsupported`. |
| `confetti({ colors, count, origin, duration })`, `celebrate(message, opts)` | Confetti burst on a throwaway canvas; skipped with reduced motion (returns false), trimmed on low-end devices. `celebrate` adds a toast and a short vibration. |
| `onboarding(id, steps, { force })` → Promise<"done"\|"skipped"\|"seen"> | First-run tour. Steps `{ target: selector\|Element (optional), title, text }`; shown once per id (`freecore.tour.<id>`), missing/hidden targets skipped, Enter/→ next, ← back, Esc skip. `resetOnboarding(id)`. |
| `readShareTarget({ clean, params })`, `canShareFiles(files)` | For a manifest `share_target` (GET, params title/text/url): returns `{ title, text, url }` or null (pulls a link out of `text`), and removes the query so a reload doesn't share again. |
| `storageByApp(APPS)` | Per-app storage estimate: localStorage bytes by prefix (`free<id>`, folder name, `freecore` for the hub), IndexedDB sizes (only databases the browser already lists; never creates one), offline-cache entry counts. |
| `peekDB(name, store, key?, { entries })` | Read-only peek into another app's existing database without creating it (all values if no key; `[key, value]` pairs with `entries`). |
| `recentApps()` | Recently used Free app ids, newest first (`freecore.recentApps`; `boot()` records each app). Shared with the hub and the launcher. |
| `LINKS`, `STORAGE_LINKS` (core/links.js) | Static deep links to every app's main screens (`[appId, hash, label, keywords]`). `boot()` registers the other apps' links as `searchOnly` palette commands, so typing "radar" or "calendar" in any app's Ctrl+K jumps there. `STORAGE_LINKS[app]` = each app's storage screen. Keep hashes in sync with app routers. |

| `dataSaver()` | Suite-wide reduced-data flag: true for Settings → This device → "Data saver", `freecore.reduceData = true`, or the browser's save-data / 2G hint ("Full quality" always wins). Also `device.dataSaver` and `<html data-datasaver>`. Skip autoplaying previews, prefetching and big artwork when it's on. |
| `makeBackup({ apps })`, `restoreBackup(data, { replace, apps })`, `backupDialog({ apps })`, `backupContents(data)`, `backupApps` | Backups can cover just some apps (ids from `backupApps`; `"hub"` = `freecore.*` settings). A single-app file remembers its apps, so restoring it with "replace" only replaces those apps. Restoring offers a tick list of the apps in the file. |
| `clearAppData(id, { offline })` | Removes one app's localStorage keys and all its IndexedDB databases (and, with `offline: true`, its offline copy). Never touches other apps. Returns `{ keys, dbs, caches, blocked }`. |
| `appDataPrefixes(id)`, `appOfKey(name)` | Which storage names belong to which app (`free<id>`; FreeArithmetic also `freemath`; hub `freecore`). Pure helpers live in `core/pure.js`. |
| `qrSVG(text, opts)` → Promise, `showQR({ url, title })` | QR codes made on the device (encoder in `core/qr.js`, loaded on first use). `showQR` is a dialog with copy + save. Palette: "Show a QR code for this page". |
| `gamepadHelp[i] = "label"` | Labels mapped controller buttons in the help overlay. `?` (or the controller's View button when an app hasn't mapped it) opens "Shortcuts & controls": keyboard keys plus remote/controller buttons. |
| `fmt.duration` | Rounds to whole minutes before splitting hours, so 3599 s is "1 h 0 min", never "60 min". |

| `isSafeUrl(url)`, `safeHTML(str)` → fragment, `setHTML(el, str)`, `cleanTree(node)`, `safeColor(c)`, `webUrl(u)` | Safe-markup helpers (see **Security**). `h()` already uses them; use them directly when you set markup or URLs yourself. `webUrl` returns the string only if it's an http(s) address. |
| `checkBackup(data, { apps })`, `BACKUP_MAX_BYTES` | Validates a backup object without touching storage (throws on anything that isn't a FreeCore backup); `restoreBackup` runs it first. |

Tests for core: `node --test tools/test-core.test.mjs` (pure helpers, scoped backup/restore/clear, QR), `node --test tools/test-security.test.mjs` and `node --test tools/test-hub-security.test.mjs` (the security audit's findings, run in the small fake DOM + IndexedDB in `tools/fake-dom.mjs`), and `node --test tools/test-links.test.mjs` (every `LINKS` / `STORAGE_LINKS` hash must match a route in that app's router; parameter routes must use an id the app defines).

Command palette: a command with `searchOnly: true` is left out of the empty-query list but still matches typed text. Ctrl/Cmd+K now also opens the palette while a one-line `<input>` has focus (textareas and rich editors keep Ctrl+K).

New icons: `pin`, `today`, `shield`, `accessibility`, `storage`, `wifi`, `task`, `fire`. Backups now include FreeArithmetic's `freemath.*` localStorage keys.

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
It has a search box (filters apps and jumps to app screens from `core/links.js`),
arrow-key / Home / End navigation, Enter to open, and lists recently used apps
first (`freecore.recentApps`, shared with the hub). On phones it focuses the first
app instead of the search box so the on-screen keyboard doesn't pop up.

## The hub

`index.html` + `hub.js` + `hub.css`: a **Today** view that only *reads* what the apps
already saved on this device (continue watching / listening / reading, today's tasks,
cached weather for the saved place, game / learning / review streaks; task names are
hidden when FreeNotes' app lock is on), app search + "jump to" screens, pinning and
arranging apps (`freecore.hub.pinned`, `freecore.hub.order`), recently used apps,
"What's new" with *New* badges (`freecore.hub.newsSeen`), an online/offline pill, and
pages at `#/storage` (per-app usage, protect from clean-up, back up or clear one app), `#/privacy`,
`#/accessibility`, `#/shortcuts`, `#/news`, `#/install` (steps per device + QR codes), `#/changelog`
(changes per app, from `changelog.json`: run `node tools/make-changelog.mjs` after committing a round) and `#/health`
(which apps open offline, their cache sizes, save every app for offline, data saver). A **Today's study** card appears only when something is due: FreeBooks flashcards (`dueCount()` in `core/decks.js`: read-only, counts due cards without returning schedules), FreeArithmetic reviews due + warm-up streak (read-only `peekDB`), and, alongside, a "Continue Study Mix" line from `freemusic.studymix`. The card model is the pure `core/study-today.js`. Each app card has a ⋯ menu
(QR code, changes, install, save offline, back up / clear its data). Hide Today with `freecore.hub.today = false`
(the Hide button). Every reader is defensive: missing data is skipped silently.

## Messenger integration

FreeMessenger (`/FreeMessenger/`, separate repo, **same origin**) and the Free apps
work together without any new server. Code: `core/messenger.js` (re-exported by
`core.js`); tests: `node --test tools/test-messenger-bridge.test.mjs`. The
messenger side of the protocol is in `FreeMessenger-pages/client/INTEGRATION.md`.

**Same origin is not a wall.** Any script on `a-hackers-guide.github.io` can read
any other's `localStorage` / IndexedDB, so the separation below is a rule of the
code, checked by tests: FreeCore **never** reads FreeMessenger's own storage
(`fm.*` keys, its databases), backups never include it (`LS_PREFIX` / `DBS`), and
FreeCore **never sends a message**: it can only open FreeMessenger with something
ready, and the user checks and taps Send there.

### 1. Cards

A card describes one thing in a Free app, as text only:

```js
{ v: 1, app: "maps", kind: "place", title: "Big Ben", subtitle: "Westminster, London",
  route: "#/@51.50073,-0.12463,17?q=Big%20Ben", data: { lat: 51.50073, lon: -0.12463 } }
```

| Field | Rule (`validateCard`) |
|---|---|
| `v` | exactly `1` |
| `app` | an id from `core/apps.js`, not `messenger` (`CARD_APPS`) |
| `kind` | `/^[a-z][a-z0-9-]{0,23}$/`; suggested: `CARD_KINDS` (place, station, song, playlist, video, watch, challenge, note, event, album, photo, weather, worksheet, practice, tool, result...). Unknown kinds get the app's icon. |
| `title` | required, ≤ 120 characters; `subtitle` ≤ 160. Newlines, control, invisible and direction-override characters removed. |
| `route` | the app's own hash route: `#/` then URL-fragment characters only (`[A-Za-z0-9-._~!$&'()*+,;=:@%/?]`), ≤ 512, not `#//`, valid %-escapes, and after decoding no control characters, backslashes, `javascript:` / `data:` / `blob:` / `file:`-style schemes or `://`. |
| `data` | optional flat object: ≤ 16 keys matching `/^[A-Za-z][A-Za-z0-9_]{0,23}$/` and not on `Object.prototype`; values string (≤ 200), finite number, boolean or null. Anything else is dropped. |
| size | raw input ≤ 4 KB (refused before parsing), clean card JSON ≤ 2 KB |

`validateCard(x)` never throws and returns a **fresh** object with only these
fields (or `null`). The page a card opens is always built as
`<registered app path> + route` (`cardUrl`), never taken from the card, so a crafted
card can only open a screen of a Free app. Run `validateCard` on every card that
crosses a boundary (URL, chat message, `BroadcastChannel`, `postMessage`).

`makeCard({...})` is for app code: it %-encodes the route ("#/place/Big Ben" works),
trims long text and throws with a reason on programming errors.

**On the wire** (no messenger change needed to keep working):

```
/FreeMessenger/?share=<cardToText(card)>&card=<base64url(UTF-8 JSON)>[&to=<chat token>]
```

- `cardToText(card)` = `"Title · Subtitle\nOpen in FreeMaps: https://a-hackers-guide.github.io/FreeCore/FreeMaps/#/…"`.
  Old messenger builds only read `share`, so they put exactly this readable text and
  link in the composer; old receivers drop the unknown message field.
- New builds read `card`, validate it, ignore `share` when the card is valid (they
  regenerate the text from the card, so text and card can't disagree), send the text
  plus the card, and show an "Open in FreeMaps" button.
- `shareCard(card, { to, choose })` validates and opens that URL (window
  `freemessenger`). With recent chats on the bridge it first shows a "Send to…" list
  (`choose: false` skips it); the chosen chat is only a preselection in the messenger.
- `sendToMessenger({ text, url })` works as before; `sendToMessenger(card)` or
  `sendToMessenger({ card, text, url, to })` sends a card, falling back to text/url
  when the card is invalid.

### 2. Invites (live and interactive things)

No new servers: an invite is a card whose route starts the shared thing.

| Invite | How | Needs messenger work? |
|---|---|---|
| FreeGames challenge | `kind: "challenge"`, route `#/play/<id>?seed=<n>&diff=<d>&beat=<score>&from=<name>` (already checked by FreeGames' `linkOpts`); daily: `&daily=1` | No: pure link. Optional (phase 3): show the score in the card. |
| FreeGames pass-and-play | `kind: "game"`, route `#/party` or `#/play/<id>?mode=<versus mode>` | No |
| FreeGames live game in a chat | `kind: "play"`, route `#/together/<game>?sync=<sid>&first=<host\|guest>`, `data: { sync, live: true, game, first }`; moves over the `fc-sync` relay as `app: "games"` (section 7) | Yes: the relay must accept `app: "games"` |
| FreeVideo watch together | (a) synced start link: `kind: "watch"`, route `#/watch/<source>/<id>?t=<pos>&at=<epoch ms>` (party.js `partyLink`), pure link. (b) live over the chat: `kind: "watch"`, route `#/watch/<source>/<id>?t=<pos>&sync=<sid>`, `data: { sync, live: true }` (section 5) | (a) no, (b) yes: the `fc-sync` relay |
| FreeNotes event | `kind: "event"`, `data: { start, end, allDay, where, tz }` (ISO local date-times, an .ics-like subset), route `#/calendar?add=<base64url of the same fields>`; FreeNotes shows the event and only saves it after "Add to my calendar" | Card button "Add to my calendar" (phase 3); FreeNotes needs the `?add=` confirm screen (phase 2) |
| FreeMaps place / meet here | `kind: "place"`, route `#/@lat,lon,zoom?q=<name>` (FreeMaps `atView`) | No |
| FreeMaps live location | `kind: "location"`, route `#/live?sync=<sid>&until=<epoch ms>`, `data: { sync, live: true, until }` (no position in the card); positions go over the `fc-sync` relay as `app: "maps"`, `type: "loc"` (section 6) | Yes: the `fc-sync` relay must accept `app: "maps"` (INTEGRATION.md) |
| FreeMusic listen along | "listen to this": station / song / playlist cards. Live: `kind: "listen"`, route `#/album/<id>?sync=<sid>&track=<n>` or `#/radio/station/<uuid>?sync=<sid>`, `data: { sync, live: true, track? }` (section 5) | No for "listen to this"; live: the `fc-sync` relay |
| FreeArithmetic practice challenge | `kind: "practice"`, route `#/skill/<id>` or `#/run/<mode>?skill=<id>&n=<count>&beat=<score>` | No (needs the `beat` param in FreeArithmetic, phase 2) |

**Watch together / listen along over the chat** is section 5: the app tab and an
open FreeMessenger tab talk on `BroadcastChannel("fc-sync")`, and the messenger
relays to the chat as ephemeral `{ kind: "fc-sync", app, sid, m }` messages, the
same transport as the VR Loft's `{ kind: "loft" }`. FreeVideo's code/QR WebRTC
session and the synced-start link still work without the messenger.

### 3. Presence bridge (read-only, minimal)

FreeMessenger may publish **only** this, under `localStorage["fc-messenger-bridge"]`
and on `BroadcastChannel("fc-messenger-bridge")` as `{ type: "status", status }`:

```js
{ v: 1, at: <epoch ms>, signedIn: true, unread: 3,
  chats: [{ t: "<opaque token>", name: "Ann", avatar: "data:image/png;base64,…" }] } // chats: optional, ≤ 8
```

- **Exposed**: signed in or not, the total unread count, and, only if the user turns
  it on in the messenger, display names + avatars of up to 8 recent chats with a
  per-device opaque token (random, not the username, meaningless outside the
  messenger).
- **Never exposed**: usernames, keys, message text or previews, who sent what,
  per-chat unread counts, contacts, groups' members, call state.
- **Off switch**: a messenger setting turns the bridge off; it then removes the key
  and posts `{ v: 1, off: true }`. Signing out publishes `signedIn: false`.
- FreeCore reads it with `messengerStatus()` / `onMessengerStatus(cb)` → `off()`
  (now + on storage events + channel posts). `cleanStatus` returns
  `{ available, signedIn, unread, at, chats: [{ token, name, avatar }] }`: raw
  over 200 KB, wrong version, `off`, older than 30 days or from the future →
  `available: false`; unread clamped to 0–9999 (shown as "99+" above 99 via
  `unreadLabel`); names plain text ≤ 40; avatars only `data:image/(png|jpeg|gif|webp|avif);base64`
  ≤ 24 KB, `blob:` URLs of this origin or same-origin paths (`safeAvatar`), never SVG
  or another host. Safe when the bridge is absent.
- The hub shows an unread badge on the FreeMessenger tile and a **Messages** card in
  Today (count, up to 4 recent chats, "Message someone" → `/FreeMessenger/?action=new`,
  a chat → `/FreeMessenger/?to=<token>`), only while signed in.

### 4. Messenger → apps (pick mode)

A chat's **Apps** drawer opens an app to choose something to send:

1. The messenger makes a random id (`pid`, 16–64 of `[A-Za-z0-9_-]`) and opens
   `<app path>?pick=1&return=messenger&pid=<id>#/<start route>`.
2. `boot()` (through `initMessenger()`) sees it, keeps it in `sessionStorage`
   (`freecore.pick`) for this tab only, removes it from the address, and shows a small
   banner: "Choose something to send in FreeMessenger · Send this screen · Cancel"
   (centred, 16 px from both edges at most, as wide as its content, like `syncBar`).
   Apps check `isPicking()` to show their own "Send" buttons.
3. The app calls `returnCard(card)`: validated, then posted as
   `{ type: "fc-pick", v: 1, id, card }` on `BroadcastChannel("fc-pick")` and to
   `window.opener` (target origin = this origin); pick mode ends and the window closes
   (or goes back to the messenger). `cancelPick()` posts `{ type: "fc-pick-cancel", v: 1, id }`.
   `returnCard(card, { stay: true })` hands the card back but keeps the window open
   (pick mode still ends): FreeMaps uses it for a live location card, since that
   tab has to keep sending.
4. The messenger accepts only: same origin (`postMessage` origin and source window
   checked), its own pending id, single use, within the timeout
   (`PICK_TIMEOUT_MS` = 10 min; pick mode also expires in the app), and a card that
   passes `validateCard`. Anything else is ignored. It then shows the card in the
   composer; **the user taps Send**.

`requestPick(appId, { route, timeoutMs })` → `Promise<card | null>` is the reference
opener (used by the tests; the messenger can copy it). Palette commands from
`initMessenger()`: "Message someone in FreeMessenger", and while picking "Send this
screen to FreeMessenger" / "Stop choosing for FreeMessenger".

### 5. Live sync: watch together (FreeVideo) and listen along (FreeMusic)

No server and no new network calls: the app tab talks to an open FreeMessenger
tab on this origin over `BroadcastChannel("fc-sync")`; the messenger relays to the
chat the session belongs to (ephemeral, never stored) and back. Each side streams
its own copy of a public item.

```js
const s = startSync({ app: "video", item: "archive/<id>", route: "#/watch/archive/<id>" }); // host
const s = joinSync(sid, { app: "video", item: "archive/<id>" });                           // guest
s.send({ t, playing, rate, track? });  s.on((msg) => …);  s.onStatus((status) => …);  s.end();
syncMedia(s, { get, play, pause, seek, setRate, setTrack?, onEvent?, duration?, live? });  // keeps a player in step
document.body.append(syncBar(s, { what: "watch together" }));                            // status + "Open FreeMessenger" + End
```

**Messages** (`validateSync(x, { now })`: strict, never throws, returns a fresh object):

| Field | Rule |
|---|---|
| `v` | `1` |
| `type` | `"hello"` (every 5 s, and in answer to a join; optional `item`, `route`), `"join"` (a guest arrived), `"state"` (`t`, `playing`, `rate`, optional `track`), `"leave"` |
| `sid` | session id, `/^[A-Za-z0-9_-]{16,32}$/` (random, made by `startSync`) |
| `app` | `"video"` or `"music"` |
| `from` | sender's random per-tab id, `/^[A-Za-z0-9_-]{8,32}$/` |
| `seq` | safe integer ≥ 0, strictly increasing per sender (`seqGuard`; replays and older ones dropped; ≤ 16 senders per session) |
| `at` | sender's wall clock (epoch ms) when `t` was true; dropped if more than 10 min from ours |
| `host` | boolean, `true` only from the session's host |
| `t` | media time, finite, 0 – 10,000,000 s |
| `playing` | boolean |
| `rate` | finite, 0.25 – 4 (refused outside, not clamped) |
| `track` | integer 0 – 9999 (album track index, FreeMusic) |
| `item` | `/^[A-Za-z0-9\-._~!$&'()*+,;=:@%/]{1,200}$/` (what is playing) |
| `route` | a card route (`cleanRoute`) |
| size | ≤ 1 KB of JSON, refused before parsing; any other key (`__proto__`, `constructor`, …) refuses the message |

The messenger answers on the same channel, **local only** (never relayed):
`{ v: 1, type: "relay", sid, app, status: "ready" | "waiting" | "ended" }` (`validateRelay`).
No answer within 1.5 s (or for 12 s) → status `no-messenger`: `syncBar` shows
"Open FreeMessenger to watch together / listen along" with an **Open FreeMessenger**
button. `waiting`: the messenger is open but not relaying this session (card not sent
or joined yet, or another chat is open). `ended`: the session ends.

**Session statuses**: `connecting`, `no-messenger`, `waiting`, `live`, `lost` (guest:
no word from the host for 30 s), `ended`. Limits: ≤ 30 messages/s in (more dropped),
≤ 10/s out (a burst of states collapses to the newest), hello every 5 s. A guest
follows the first host it hears and ignores any other `host: true` sender; a `leave`
from the host ends the session. `pagehide` sends `leave`.

**Keeping in step** (`syncMedia`, decisions from the pure `syncDrift`):
- The host is authoritative: it sends its state on every play / pause / seek / speed /
  track change (and when its position leaves the last-sent line by 0.35 s), plus every 2 s.
- A guest computes where the host is now (`t + (now - at) × rate` while playing) four
  times a second: more than 1 s off → seek; 0.05 – 1 s off → play up to 10 % faster or
  slower (0.25 × drift) until in step; paused → same pause point (± 0.2 s); a live
  station → only play / pause. Speed nudges go to the media element, not the saved
  speed.
- A guest's own pause / play / seek / track pick is sent as a request (`host: false`
  state) and not undone; the host carries it out (pause / seek where the guest is) and
  its next state, once it agrees, ends the request (3 s timeout otherwise). At that
  moment the guest seeks if more than 0.25 s off, since the round trip and the host's
  own start-up can leave nearly a second that a speed nudge would take seconds to close.
- Clocks are assumed to be in step (NTP), as for the synced-start links.

**Apps.** FreeVideo (`livesync.js`): Watch together dialog → **Watch together in a
chat** (`liveWatchCard`: public catalogue sources only, `cardBlocked` + `allow.js`
profile limits; never files on this device, the media server, pasted links or live
channels). The friend's watch page sees `?sync=`, doesn't autoplay, and shows **Join**;
nothing is joined before that. FreeMusic (`listenalong.js`): **Listen along in a chat**
on Now playing and in the palette, for online albums (`#/album/<id>?sync=&track=`:
track + position) and stations (`#/radio/station/<uuid>?sync=`: live, play / pause
only); never your own files, web streams, podcasts or audiobooks. A `?sync=` route
asks "Listen along, live" with **Join**. In pick mode (a window choosing for a chat)
live sessions can't start.

Tests: `node --test tools/test-sync.test.mjs` (schema fuzz, drift, a two-device
simulation through a relay with 0–500 ms jitter: host and guest within 0.5 s through
seeks, pauses, speed changes and guest requests), `FreeVideo/tests/livesync.test.mjs`,
`FreeMusic/tests/listen-along.test.mjs`. The messenger's half of the contract is in
`FreeMessenger-pages/client/INTEGRATION.md` ("Ephemeral sync").

### 6. Live location (FreeMaps) over the same relay

FreeMaps shares the user's position with a chat, live, for 15 min, 1 h or 8 h.
It reuses section 5's transport: `BroadcastChannel("fc-sync")`, the same
`hello` / `join` / `leave` messages, the same `relay` answers and session
statuses, relayed by FreeMessenger as ephemeral `{ kind: "fc-sync", app: "maps",
sid, m }` payloads. The only additions are the app id `"maps"` and one message
type, `"loc"`. `validateSync`, `SYNC_APPS` and `SYNC_TYPES` are unchanged (watch
together / listen along stay exactly as they were); live location has its own
validator, and `validateRelayed(x)` = `validateSync(x) || validateLoc(x)` is what a
relay runs.

```js
const s = startLocShare({ durationMs: 60 * 60e3 });   // sharer: 1 min – 8 h; s.until = now + durationMs
s.send({ lat, lon, accuracy });                        // rounded; ≤ 1 per 5 s, the newest waits
const g = joinLocShare(sid, { until });                // viewer (null for a bad id / end time)
g.on((m) => m.type === "loc" && draw(m.lat, m.lon, m.acc));
locGate(lastSent, fix, Date.now());                    // FreeMaps' "worth sending?" (5 s, 10 m, 1 min refresh)
document.body.append(syncBar(s, { what: "share your live location", endLabel: "Stop", text: (status) => … }));
```

**Messages** (`validateLoc(x, { now })`: strict, never throws, fresh object):

| Field | Rule |
|---|---|
| `v`, `sid`, `from`, `seq`, `at`, `host` | as in section 5 |
| `app` | exactly `"maps"` |
| `type` | `"hello"` (optional `until`), `"join"`, `"leave"`, `"loc"` |
| `loc` | only with `host: true` (only the sharer sends a position); `lat` finite −90…90, `lon` finite −180…180, `acc` finite 0…5000 m (refused outside, not clamped), `until` required |
| `until` | safe integer epoch ms, `at < until ≤ at + 8 h + 1 min` |
| output | `lat` / `lon` rounded to 5 decimals (about 1 m), `acc` rounded up and never below 5 m |
| size | ≤ 512 characters of JSON, refused before parsing; any other key refuses the message (no names, speed, heading, text…) |

**Privacy rules** (core enforces the first four; FreeMaps the rest):
- Opt-in, per chat: nothing is sent until the user picks a duration and sends the
  card; the messenger relays only for the chat the card was sent in, and only while
  that chat is open there. The viewer's FreeMaps asks before joining ("Show it on
  your map?") and never sends its own position (a guest's `send` returns `false`;
  `loc` without `host: true` is refused).
- Time-limited: `startLocShare` takes at most 8 h; both sessions end at `until`
  by themselves (the viewer takes the earlier of the card's and the sharer's
  `until`, so a card can't claim longer). `pagehide` sends `leave`, so closing the
  tab stops it.
- Rate-limited: at most one `loc` per 5 s per session (the newest waits); FreeMaps
  sends only after moving more than 10 m, or once a minute standing still so
  "updated" stays honest; fixes older than 2 min and the drive simulator are never sent.
- Rounded: about 1 m (5 decimals), accuracy ≥ 5 m.
- Visible: a "Sharing live location · 42 min left · Stop" bar (`syncBar` with
  `endLabel` / `text`) the whole time; the viewer gets "Live location · updated
  12 s ago · 450 m away · Stop".
- Nothing stored: the card holds only the session id and end time (no position);
  positions travel only as ephemeral messages; FreeMaps keeps the friend's last
  position in memory and drops it when the session ends. No server sees it (the
  distance and time shown are a straight-line estimate, not a route request).

**FreeMaps** (`liveloc.js`, cards in `msgcard.js`): "Share live location in a
chat" in the main menu, a place's More menu, the navigation menu and the palette
→ 15 min / 1 hour / 8 hours → the card goes through the usual send flow (in pick
mode straight back to the chat, with `returnCard(card, { stay: true })`). The
receiver's `#/live?sync=&until=` asks first, then draws an orange marker with its
accuracy circle (grey after 2 min without news), "updated Xs ago", accuracy and,
if FreeMaps already knows where you are, distance and a rough walking / driving
time. Tests: `node --test tools/test-liveloc.test.mjs` (hostile vectors, a
20,000-case fuzz, rounding, the gate, and two devices through a stand-in relay
with 0–500 ms delay: following, Stop, expiry, a crafted position from another
member) and `FreeMaps/tests/liveloc.test.mjs`.

Note: the hub's `sw.js` precaches `core/messenger.js`; `core/sw-lib.js`'s `CORE`
list should include `../core/messenger.js` too so apps saved offline from the hub
(never opened online) have it.

### 7. Play together in a chat (FreeGames)

FreeGames' turn-based two-player board games (**Four Up, Flipside, Checkers,
Mancala**: `GAME_IDS`) can be played live with someone in a chat, each on their
own device. Same transport as sections 5–6: `BroadcastChannel("fc-sync")`, the
same `hello` / `join` / `leave`, `relay` answers and session statuses, relayed
by FreeMessenger as ephemeral `{ kind: "fc-sync", app: "games", sid, m }`
payloads. Additions: the app id `"games"` and four message types. Watch
together, listen along and live location are unchanged; `validateRelayed(x)` is
now `validateSync(x) || validateLoc(x) || validateGame(x)`.

```js
const s = startGameSync({ game: "fourup" });                 // host (the card's sender)
const s = joinGameSync(sid, { game: "fourup" });             // guest, after Join
const s = resumeGameSync({ sid, role, game, from, peerFrom }); // the same tab after a reload
s.sendGame("move", { r, n, mv, h });  s.on((m) => …);  s.onStatus((st) => …);  s.end();
s.helloExtra = () => ({ r, n, h, first });                   // what the 5 s hello carries
```

**Invite card** (`FreeGames/lib/cards.js` `togetherCard`): `kind: "play"`, "Play
Four Up with me", subtitle "Live in this chat · I move first", route
`#/together/<game>?sync=<sid>&first=<host|guest>`, `data: { sync, live: true,
game, first }`. Sent through the usual flow (`shareCard`; in pick mode
`returnCard(card, { stay: true })`, since the tab keeps playing).

**Messages** (`validateGame(x, { now })`: strict, never throws, fresh object):

| Field | Rule |
|---|---|
| `v`, `sid`, `from`, `seq`, `at`, `host` | as in section 5 |
| `app` | exactly `"games"` |
| `type` | `"hello"`, `"join"`, `"move"`, `"state"`, `"sync"`, `"ctl"`, `"leave"` |
| `game` | one of `GAME_IDS`; required in `move` / `state` / `sync` / `ctl`, optional in `hello` / `join` |
| `r` | round (rematch number), integer 0–999; required in `move` / `state` / `sync` / `ctl` |
| `n` | moves played so far in the round (for `move`: before this one), integer 0–9999 |
| `mv` | the move, game-specific: 1–16 parts of `[0-9a-z]{1,3}` joined by `.`, ≤ 48 chars (Four Up `"3"` = column, Flipside `"19"` = square, Checkers `"41.32"` / `"45.36.27"` = the path, Mancala `"9"` = pit) |
| `h` | 8 lowercase hex: FNV-1a hash of the position (and who resigned) after the move |
| `st` | `state` only: the whole position, `[0-9a-z,.:]`, ≤ 640 chars (Four Up 44, Flipside 66, Checkers ≤ 69, Mancala ≤ 44) |
| `first` | `"host"` or `"guest"`: who moves first in this round |
| `resigned` | `state` only, optional: `"host"` or `"guest"` |
| `act` | `ctl` only: `"resign"`, `"rematch"`, `"accept"`, `"decline"` |
| who | `state` only with `host: true`; `sync` only with `host: false`; `move` / `ctl` from either |
| size | ≤ 1 KB of JSON, refused before parsing; any other key, or a missing required one, refuses the message |

Per type: `move { game, r, n, mv, h? }`, `state { game, r, n, st, h, first, resigned? }`,
`sync { game, r, n, h? }`, `ctl { game, r, act }`, `hello { game?, r?, n?, h?, first? }`, `join { game? }`.

**How the two-host problem is solved.** Unlike watch together, both players
send authoritative moves on their own turn. Each side's messages carry its own
`host` flag as before (`true` only from the card's sender, which is all the
messenger ever lets through as `host: true`), so the guest's moves are simply
`host: false`. The host is the **referee**: only it sends `state`. Both sides
check every move with the game's own rules (`FreeGames/lib/together.js`):
- A move with the wrong round, an old `n` (a resend) is ignored; a gap (`n` ahead)
  → resync. Out of turn, illegal or after the end → refused, shown ("Your friend's
  move (column 9) was refused: that move isn't allowed"), then resync.
- After applying a move, `h` is compared: a mismatch → resync.
- Resync: the guest sends `sync`; the host answers with `state`, which the guest
  always takes for this round or a newer one (the host's board wins). The host
  also sends `state` on a guest's `join`, after a rejected move and at a new round.
- The 5 s `hello` carries `{ r, n, h, first }`: a guest that is behind or on a
  different board asks for `state` (≤ 1 per 2 s); a side whose last move the other
  hasn't got (their `n` equals it, ≥ 2.5 s later) sends it again (same `n`, so it is
  applied once); a resign the other side missed is said again.

**Sessions** (core): a game session listens to **one opponent**: a guest only to the
host (`host: true`, the first host heard), the host only to the first guest that
speaks (another sender only after that one has been silent 30 s and sends `join`,
e.g. the same friend in a new tab). `seq` starts at the clock so a resumed tab
(same `from`) keeps increasing. `pagehide` closes a game **without** `leave` (a
reload must not end it; the page resumes from `sessionStorage`); an explicit End
sends `leave`, which ends the game for both. Statuses as in section 5, plus for the
host: `waiting` until someone joins, `lost` after 30 s without the opponent.

**FreeGames** (`lib/together.js` pure rules + `Match`, `lib/together-ui.js` the
screens): the game page's **Play with someone in a chat** (in pick mode: **Play live
in this chat**; also in the palette) → "I move first / My friend moves first" → the
card goes through the send flow and the board opens at `#/together/<game>?sync=`.
The friend's page asks first ("Play Four Up with your friend? … Join / Not now");
nothing is joined before that. The board is DOM buttons (keyboard and screen-reader
usable), moves only on your turn while the session is `live`. Bar: "Playing Four
Up with a chat · your turn · Board · Resign · End" (`syncBar` with `text`), on every
FreeGames screen while the game runs. Game over → **Rematch** (the other side moves
first; both asking at once counts as yes) or End. Reload: the game is kept in
`sessionStorage["freegames.together"]` (session id, role, this tab's random id, the
opponent's random id, round, move count, position: ≤ 400 bytes, strictly checked
by `loadTogether`, ignored after 12 h) and resumed; closing the tab forgets it.
Nothing is stored anywhere else and nothing but the relay is used (no network).

Tests: `node --test tools/test-games-sync.test.mjs` (hostile vectors, a 20,000-case
fuzz, sessions, and two devices through a stand-in relay with 0–400 ms delay: all
four games to the end, an illegal and an out-of-turn move, a desync repaired from
the host, a lost move resent, a reload, resign, rematch, decline, a disconnect,
End, and a third chat member who can't move for anyone) and
`FreeGames/tests/together.test.mjs` (rules adapters, 200 random games each, hostile
positions, the card, the page in a fake DOM).

**Messenger side** (`FreeMessenger-pages/client/fcsync.js`, to do there): accept
`app: "games"` everywhere `RELAY_APPS` is used, run `validateGame` in
`validateRelayed`, treat a `kind: "play"` games card with `data.sync` and a
`data.game` in `GAME_IDS` as a live card, relay `move` / `ctl` / `sync` like hello
(never coalesced), and on the host's device let `host: false` game messages through
only from the one member who joined. The exact list is in INTEGRATION.md once it
is added there.

## Cross-app actions (core/intents.js)

Apps hand each other work with links, never shared data. `core/intents.js` is
pure (no DOM at import) and re-exported from `core.js`.

- `ACCEPTS` is the static registry of what each app accepts, keyed by app id:
  `{ id, label, icon, kinds, route(card) }`. Kinds are the messenger card kinds
  (`place`, `event`, `weather`, `photo`, `quote`, `text`, `lyrics`, `song`, `book`,
  `author`, `tool`, `game`, `practice`).
- `actionsFor(card, { from, now })` → `[{ id, app, appName, label, icon, route, url, run() }]`,
  for a card in the messenger format (`validateCard`), never the card's own app.
  `actionFor(card, id)` picks one. Example: a FreeMaps place gives
  `weather:here` and `notes:place-event`.
- `openIn(appId, route, { newTab })` / `intentUrl(appId, route)`: the app's own path
  plus a checked `#/` route (`safeRoute`: the card route rules; longer routes only
  as a checked head plus a base64url payload, at most 8192 characters). Unknown
  apps, the hub and FreeMessenger give `null`, so nothing can leave the site.
- `routes.*` build each receiving app's route (FreeWeather `#/?lat=&lon=&name=&day=`
  and `#/?q=`, FreeMaps `#/@lat,lon,zz?q=` / `#/search?q=` / `#/directions?to=`,
  FreeNotes `#/calendar?add=` / `#/calendar?new=` / `#/import?d=`, FreeMusic
  `#/books?q=` / `#/search?q=`, FreeVideo `#/search?q=`, FreeArithmetic
  `#/skill/<id>?a=math`, FreeTools `#/<tool>`, FreeGames `#/game/<id>`).
- FreeNotes never saves what another app sends without the user: `?add=` asks
  first, `?new=` opens the event editor (saved only on Save), `#/import?d=` shows
  the text and saves only on "Save note". Imported text is plain text (capped,
  control and invisible characters removed) and becomes a Markdown quote that
  can't load images.

### Summaries for the hub

`publishSummary(app, [{ title, sub?, route, until? }])` writes
`localStorage["fc-summary:<app>"] = { v: 1, at, items }` (at most 3 items, text
only, each route the app's own `#/` route); an empty list removes it.
`readSummary(app, { maxAge })` returns `null` for anything malformed, stale, from
the future or from an app not in `SUMMARY_APPS` (notes, weather, video, music,
books). Never publish private content: no note bodies, no vault data, nothing
while an app is locked (FreeNotes clears its summary when its app lock is on).

Note: `core.js` imports `intents.js`, so `core/sw-lib.js`'s `CORE` list and the
hub's `sw.js` need `core/intents.js` for offline use.

## Study (core/study.js, FreeBooks flashcards)

`core/study.js` holds the pure key-sentence logic shared by FreeMusic's Study Mix and FreeBooks' flashcards:
`pickKeySentence(sentences, from, to)`, `pickRecap(sentences, { starts, from, to, max, min })`, `paragraphStarts(text, segs)`,
`DEFINITION`, `hasNumber` (`FreeMusic/studymix-logic.js` re-exports them). It is in the `core/sw-lib.js` CORE list.

FreeBooks **Study** (`FreeBooks/flash.js`, pure parts in `FreeBooks/flash-logic.js`): routes `#/study` (decks, due counts) and
`#/study/<bookId>` (`?mode=review|quiz|make`). One deck per book in IndexedDB `freebooks` -> `decks` (database version 2; included in
Backup & move). Cards come from the book's text through `core/books-api.js` (scanned books too): definition cards ("What is X?"),
cloze cards (a key sentence with a term blanked) and key-number cards; the user edits, removes and saves them. A highlight becomes a card
from the highlight menu in the reader ("Make a flashcard"). Review uses an SM-2 style schedule (Again / Hard / Good / Easy, keys 1-4,
Space to flip then Good); "Listen" reads the card with `core/voice.js` and the answer after a pause ("Hands-free" keeps going without
changing the schedule). The quick quiz makes 5-10 multiple-choice questions with other cards' answers as distractors and puts missed
cards back to due. Export: Anki CSV (front, back), "Send to FreeNotes" (`routes.notesImport`, as many whole cards as fit), and the
Study Mix link. Displayed card text goes through `cleanIf`. The home screen shows a "Study" box with the due count.
Tests: `node --test FreeBooks/tests/flashcards.test.mjs`; in a real browser: `node FreeBooks/tests/flash-browser.mjs` (needs the dev server).

## Voice (core/voice.js)

Realistic text-to-speech that runs **on the device**, for read-aloud (FreeBooks, scanned
textbooks) and mixing a reading voice with music (FreeMusic). The text never leaves the
device: the only network traffic is downloading model files, and the synthesis worker gets
the text by `postMessage`.

| Engine | Voices | Quality | Size | Notes |
|---|---|---|---|---|
| `kokoro` | 28 English: American female Heart, Bella, Nicole, Aoede, Kore, Sarah, Alloy, Nova, Sky, Jessica, River; American male Fenrir, Michael, Puck, Echo, Eric, Liam, Onyx, Santa, Adam; British female Emma, Isabella, Alice, Lily; British male George, Fable, Lewis, Daniel | neural, natural | model 92 MB (q8, shared) + 0.5 MB per voice, once | [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0) via kokoro-js / transformers.js / onnxruntime-web, in `core/voice-worker.js`. Recommended: Heart, Bella, Michael, Fenrir, Emma, George |
| `system` | whatever `speechSynthesis` has | standard | 0 | instant fallback; only `localService` (offline) voices unless `setVoiceOptions({ onlineSystemVoices: true })` |

Online system voices (Edge "… Online (Natural)", Chrome "Google …") are **hidden by
default**: the browser sends the text to Microsoft's / Google's servers, which breaks the
"text never leaves the device" rule. When turned on they're listed as `"<name> (online)"`
with `online: true`. Piper is not included (Kokoro covers English better; Piper would add
other languages, but needs its own phonemizer build).

```js
import { listVoices, ensureVoice, previewVoice, createReader, splitIntoSegments } from "../core/voice.js";

listVoices({ online? }) -> Promise<[{ id, name, engine: "kokoro"|"piper"|"system", lang, gender, accent,
  quality: "neural"|"standard", sizeMB, ready, recommended, totalMB, grade?, note?, online? }]>
  // id "kokoro:af_heart" | "system:<voiceURI>"; sizeMB = MB still to download (0 when ready)
ensureVoice(id, { onProgress(fraction), signal }) -> Promise<void>   // download (resumable) + start the engine
previewVoice(id, text?) -> Promise<void>                              // short sample; stops any other preview (stopPreview())
createReader({ voice, speed = 1, gap = 0, audioContext?, destination?, citations: "skip"|"keep" }) -> Reader  // gap: minimum seconds of silence after each sentence (r.setGap(s))
splitIntoSegments(text) -> string[]
normalizeForSpeech(text, { citations, heading }) -> string           // what the engine is given
setVoiceOptions({ device: "auto"|"wasm"|"webgpu", workers: 0|1..4, onlineSystemVoices, autoFallback }), voiceOptions()
voiceEngineInfo() -> { device, dtype, workers, threads, rtf, effectiveRtf, loadMs } | null
voiceStorage() -> { bytes, files };  deleteDownloadedVoices()
resolveVoice(id?) -> Promise<id|null>                                  // a voice that can speak now: id if ready, else the best device voice
openVoicePicker({ value, title }) -> Promise<id>                       // dialog; or voicePicker() from core/voice-picker.js
```

**Reader** plays a list of segments as speech, synthesising ahead in the worker(s):

```js
const r = createReader({ voice: "kokoro:af_heart", speed: 1, audioContext: ctx, destination: musicBus });
r.load(splitIntoSegments(text), { startAt: 0 });   // or r.load("plain text")
r.play(); r.pause(); r.stop(); r.seek(i); r.setSpeed(1.25); r.setVoice("kokoro:bm_george");
r.output        // GainNode for neural voices (mix / duck it), null for system voices
r.on("segment", (i) => highlight(i));
r.on("word", ({ segment, charIndex, length, estimated }) => …);  // Kokoro: estimated from word lengths; system: real boundaries
r.on("state", (s) => …);   // "loading" | "playing" | "paused" | "ended" | "error" (also "idle" after load)
r.on("progress", (fraction) => …);   r.on("error", (e) => …);
r.on("notice", ({ kind: "slow", message, switching }) => toast(message));
r.mediaSession({ title, artist, artwork });   // lock-screen / headset play, pause, previous / next sentence
r.state, r.index, r.voice, r.speed, r.audioContext;  r.destroy();
```

- `stop()` ends playback (state `ended`) and keeps the position; `play()` after `ended`
  starts again from the top. `seek()` while paused just moves (emits `segment`).
- Pass your own `audioContext` + `destination` to mix with music (FreeMusic's Study Mix):
  the reader connects `output` to `destination` and never suspends the context (pause stops
  only its own sources). Without a destination it plays to `ctx.destination`;
  `mediaSession()` then routes it through a hidden `<audio>` (MediaStream) so Chrome shows
  lock-screen controls and keeps a background tab fully alive.
- Gapless: buffers are scheduled back to back on the AudioContext clock with natural pauses
  (≈0.3 s after a sentence, 0.55 s after a heading, 0.09 s between pieces of one sentence,
  divided by speed); Kokoro's own leading/trailing silence is trimmed. Background tabs keep
  playing: scheduling is driven by `onended` and worker messages, not timers.
- First audio fast: the first sentence starts with a short clause; long sentences are cut at
  clause boundaries into pieces sized to the device's measured speed (whole sentences on a
  fast device, short clauses on a slow one, so several workers share a sentence).
- Synthesised audio is kept in an in-memory LRU (≈12 min of audio, shared by all readers),
  so seeking back is instant. Speed changes re-synthesise from the current piece (Kokoro's
  own speed control, no pitch change).
- Textbook reading (`normalizeForSpeech`): "Fig. 3.2" → "figure 3 point 2", Eq./Sec./p./pp./
  Vol./No., e.g. / i.e. / etc. / cf. / vs., Dr./Prof./St., units after numbers (km, m/s, °C,
  mL, Hz, …), ×, ÷, ≤, ≥, ≠, ≈, ±, √, ², ³, x^n, subscripts, Greek letters, %, en-dash ranges,
  Roman numerals after Chapter/Part/Book/… (and a heading that is only a numeral), citation
  brackets `[12]` skipped (`citations: "keep"` to read them), links read as their site name.
  `splitIntoSegments` handles abbreviations, initials, decimals, quotes, lists, headings,
  paragraphs, hard-wrapped / OCR text (re-joins hyphenated line breaks) and keeps pieces
  ≤ 260 characters.

**Engine details.** `core/voice-worker.js` is a same-origin module worker (`worker-src 'self'`,
no blob workers, no eval). WASM by default (q8, 92 MB). Without cross-origin isolation ORT
runs one thread per worker, so the reader starts several workers (1–4 by
`hardwareConcurrency` / `deviceMemory`; each holds its own model copy) that synthesise
different pieces side by side. WebGPU (`setVoiceOptions({ device: "webgpu" })`, fp32,
326 MB) is checked with a test sentence on start and falls back to WASM if the audio is
broken (seen on an AMD RX 580: garbage output for q8 and fp32; fp16 needs `shader-f16`).
q4 isn't offered: Kokoro's q4 file is 305 MB and no faster on WASM. When the device can't
keep up on average (effective real-time factor > 0.9) the reader emits a `notice`, and with
`autoFallback` (default) switches to the best English system voice above 1.1.

Downloads: model files go to Cache Storage `transformers-cache` (keys = the huggingface.co
URLs, where transformers.js looks) and voices to `kokoro-voices` (where kokoro-js looks).
Big files download in 4 MB range requests kept in `freecore-voice-parts`, so a dropped
connection or closed tab resumes; each part's `Content-Range` and the final size are checked.
`deleteDownloadedVoices()` removes only Kokoro's entries. Settings live in
`localStorage["freecore.voice"]` (suite-wide: device, workers, last voice, measured speed).

**CSP.** Apps that use natural voices need `script-src 'self' 'wasm-unsafe-eval'` (FreeBooks
and FreeMusic have it; it allows compiling WebAssembly only, not `eval`) and
`connect-src https:` (or `https://huggingface.co https://*.hf.co`) for the model download.
This replaces the earlier note that no app needs `'wasm-unsafe-eval'`. Bump the app's
`sw.js` version after the CSP change.

**Service worker.** Don't precache `core/vendor/kokoro/` (21 MB wasm + 2 MB JS) or the
model: they should be runtime-cached once, suite-wide (see the report for `sw-lib.js`).

Vendored code: `core/vendor/kokoro/` (kokoro-js 1.2.1 `kokoro.web.js`, which bundles
transformers.js 3.5.1, the onnxruntime-web 1.22.0-dev JS and phonemizer with eSpeak NG's
English data; plus the matching `ort-wasm-simd-threaded.jsep.mjs/.wasm`). Licences and how to
update are in `core/vendor/kokoro/NOTICE.txt` (note: eSpeak NG is GPL-3.0).

Tests: `node --test tools/test-voice.test.mjs` (segmenting and normalisation edge cases,
voice list shape with a fake `speechSynthesis`, the reader state machine with a fake engine
and AudioContext: order, gapless scheduling, pause/resume, seek, speed, cache hits, errors,
system voices).

## Clean mode (core/clean.js)

ON by default, one switch for the whole suite: Settings → "Clean mode" (shared settings dialog, so every app and the
hub have it; `localStorage["freecore.clean"]`, absent = on). Pure module, no imports, nothing leaves the device.

```js
import { cleanText, cleanIf, hasProfanity, bleepSegments, isAdult, hideAdult, cleanMode, bleepPcm } from "../core/clean.js";
cleanText("what the fuck")      // "what the f***"  same length, so text offsets stay valid
cleanIf(title)                  // cleanText when Clean mode is on, unchanged when off (use this for displays)
isAdult({ nsfw: true })         // nsfw / adult / explicit flags (PeerTube nsfw, iTunes *Explicitness), Archive.org
                                // collection ids starting adult/nsfw/xxx..., subjects/tags such as "adult", "explicit", "erotica"
hideAdult(items, metaOf?)       // drops adult-flagged results while Clean mode is on (search results)
bleepSegments("oh shit, no")    // [{text:"oh "},{bleep:true,word:"shit"},{text:", no"}]
```

Whole words only (Unicode-aware boundaries): Scunthorpe, class, assess, Dickens, cocktail, Essex stay. Words that are
also ordinary words (dick as a name, ass, cock, hell, damn, retard, dyke, chink, coon) are not masked, except lower-case "dick".

**Read aloud.** `createReader({ clean })` (default: the shared setting, checked live). A swear word is never given to the
engine: the sentence is split around it, a `BLEEP` part (70 ms pause, 280 ms 1 kHz tone, 70 ms pause) is scheduled in its place,
so it plays through `reader.output` like the speech (and is ducked/mixed with it). System voices have no output node, so
they speak the clean parts and a beep is played on the shared AudioContext. Apps show `cleanIf(text)` but pass the original text to
the reader (FreeBooks keeps the original of each masked text node in a WeakMap for this).

Where it is applied: FreeMusic (titles, artists, lyrics, karaoke, search results, podcasts), FreeBooks (book text, titles,
search results, read-aloud), FreeVideo (titles, subtitles, Internet Archive results; PeerTube nsfw was already excluded),
FreeMusic Study Mix. Tests: `node --test tools/test-clean.test.mjs`.

## Security

Everything an app stores can come back from somewhere else: a restored backup
file, an imported file, a shared link. Core treats all of it as untrusted.

**What core guarantees**

- `h()` never runs stored data. `html` / `innerHTML` go through `safeHTML()`
  (drops `<script>`, frames, `<object>/<embed>`, `<base>/<meta>/<link>`, every
  `on*` attribute, `srcdoc`, and `javascript:` / `vbscript:` / `data:text/html`
  URLs; ordinary markup, icons, inline styles and images are untouched, and
  strings with nothing risky in them skip the walk entirely). An `on<event>` attr
  must be a function; `href` / `src` / `action` / `formaction` / `poster` etc.
  refuse script URLs; `outerHTML` / `srcdoc` can't be set through `h()`.
  This matters because `h(tag, value)` reads a plain-object `value` as attributes,
  so `h("span", record.title)` with a restored title of `{ "html": "<img onerror>" }`
  used to become markup. Still prefer `String(value)` for text from storage.
- `toast()` / `dialog()` show non-string, non-Node values as text.
- Suite settings are validated where they're used: theme/font must be known
  values, `accent` must be a `#hex` colour (a custom property accepts `url(...)`,
  which would make every button fetch a remote image).
- `restoreBackup()` (through `checkBackup()`): files over `BACKUP_MAX_BYTES`
  (100 MB) are refused before they're read; only strings go into localStorage;
  only Free apps' keys and main databases (never `-files` / `-offline`); a
  single-app file can only touch the apps it was made for, whatever the caller
  asks; `__proto__` keys and object-valued `constructor` / `prototype` keys are
  dropped at every depth (also inside JSON stored in localStorage); invalid
  IndexedDB keys are skipped; nesting and record counts are capped. Existing
  databases are opened as they are (a hostile `version` can't lock the app out);
  missing ones are created at version 1 so the app's own upgrade still runs.
  Each app is restored as a unit (one IndexedDB transaction, localStorage put
  back if it fails), so a failed restore never leaves an app half-wiped. A merge
  keeps the downloaded files / file handles a record already has.
- `readShareTarget()` only returns an http(s) `url` (anything else stays in
  `text`); `notify()` only navigates to http(s) pages.
- `sw-lib.js` caches same-origin GETs only when they're complete 200s (not
  redirected, not `no-store`), stores pages without their `?query`, falls back to
  `index.html` offline only inside the app's own folder (the hub's scope covers
  the apps' folders and must not answer for them), doesn't keep opaque (no-CORS)
  responses unless the app passes `opaque: N`, and removes only `<name>-v<n>`
  caches on update.
- QR: input over 7,089 characters is refused before encoding; `toSVG` only
  accepts plain colours and a numeric border.

**Content Security Policy**

GitHub Pages can't send headers, so each app's policy is a
`<meta http-equiv="Content-Security-Policy">` as the first element of its
`index.html` (`frame-ancestors`, `report-uri` and `sandbox` don't work in a meta
tag). Apps without one still rely on the checks above alone. Suite-wide base:

```
default-src 'self'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline';
img-src 'self' data: blob: <per app>; media-src <per app>; font-src 'self';
connect-src 'self' <per app>; frame-src 'none'; object-src 'none'; base-uri 'self';
form-action 'self'; manifest-src 'self'
```

- `style-src 'unsafe-inline'` is needed because apps set `style="..."` strings
  (through `h()` and in markup). It allows CSS, not script.
- No app needs `'unsafe-eval'`, `'wasm-unsafe-eval'` or inline scripts (checked:
  no `eval`, `new Function`, wasm or inline `<script>` / `on*=` handlers in any
  app; `launcher.js` uses `new Function` but runs on other sites, not under these
  pages, and the hub doesn't load it). Workers are same-origin module workers,
  so `worker-src 'self'` (no `blob:`) is enough where there's no blob worker.
- An `about:blank` frame or window an app writes into (FreeMaps' print frame,
  FreePhotos' printable shortcuts sheet) inherits the policy; they only hold
  markup and inline styles, so `frame-src 'none'` doesn't affect them.
- Changing a policy means bumping that app's `sw.js` version so the new
  `index.html` is fetched.

| App | CSP | `connect-src` | `img-src` extra | `media-src` | Notes |
| --- | --- | --- | --- | --- | --- |
| Hub | yes | `'self'` (only `changelog.json`) | none | `'none'` | the strictest |
| FreeMusic | yes | `'self' https: blob:` | `https:` | `'self' blob: https:` | user-chosen podcast feeds, radio directory mirrors, lyrics, art; `blob:` because song BPM/key and offline copies `fetch()` blob URLs. Plain-`http://` stations already only play on an `http://` page (mixed content), and are now refused there too |
| FreeMaps | yes | `'self' https:` | `https:` | `'none'` | tiles, geocoders and routing are a fixed list, but GBFS bike-share feeds come from a directory of many hosts, so `https:` |
| FreePhotos | yes | `'self'` | `https://tile.openstreetmap.org` | `'self' blob:` | nothing is fetched; places-map tiles are the only remote images; pixel and merge workers are same-origin |
| FreeGames | yes | `'self'` | none | `'none'` | all sound is Web Audio; AI and chess workers are same-origin module workers |
| FreeNotes | yes | `'self' https:` | `https:` | `'self' data: blob: https:` | code runner is a static sandboxed `runner.html` with its own strict policy |
| FreeVideo | yes | `'self' https: http:` | `https: http:` | `'self' data: blob: https: http:` | `http:` only for the user's own media server (Jellyfin/Emby) and pasted stream links, which may be plain `http://` on a LAN: a CSP can't say "LAN only", so it's all `http:` or none. Over HTTPS browsers block those as mixed content anyway (except `http://localhost`); it matters when FreeVideo itself is opened over `http://`. The trade-off (no CSP limit on plain-http hosts) is noted in `index.html`. `worker-src 'self' blob:` for hls.js's blob worker; `frame-src 'none'` |
| FreeBooks | yes | `'self' https:` | `https:` | `'self' data: blob: https:` | catalogues/OPDS servers are user-chosen hosts; `frame-src blob:` only, for the PDF viewer (the browser's viewer in a blob iframe works under `object-src 'none'`); EPUBs are sanitized into the page, no frames; `font-src 'self' data: blob:` for EPUB fonts; no workers (`worker-src 'self'` for the service worker) |
| FreeTools | yes | `'self' https://open.er-api.com https://api.frankfurter.dev` | `https:` | `'self' data: blob:` | only the currency rates are fetched; `img-src https:` for remote images in the Markdown preview. `worker-src 'self' blob:` (the regex explainer's blob worker; `lib/offthread-worker.js` is same-origin). The HTML playground is a static `playground.html` (`frame-src 'self'`) in `sandbox="allow-scripts allow-modals"` (no `allow-same-origin`) with its own policy: inline script and eval allowed (the user's code), no network (`connect-src 'none'`, images/media only `data:`/`blob:`); code arrives by `postMessage`, loops are guarded, and code from a shared link waits for Run. The document preview/print `srcdoc` frames keep their own CSP and inherit the page's |
| FreeWeather | yes | `'self' https://*.open-meteo.com https://api.weather.gov https://nominatim.openstreetmap.org https://api.rainviewer.com https://tilecache.rainviewer.com https://services.swpc.noaa.gov https://www.gdacs.org` | `https://tile.openstreetmap.org https://tilecache.rainviewer.com https://gibs.earthdata.nasa.gov` | `'none'` | a host list, not `https:`: every service is a fixed, hard-coded host (nothing user-chosen), so a list costs nothing. `*.open-meteo.com` covers its forecast, air-quality, marine, archive, ensemble, previous-runs, seasonal, flood, geocoding and elevation APIs; `tilecache.rainviewer.com` is in both lists because the rain-next-hour nowcast `fetch()`es radar tiles to read their pixels. Sound (sonify) is Web Audio and read-aloud is speech synthesis, neither governed by CSP; no workers |
| FreeArithmetic | yes | `'self'` | none | `'none'` | nothing is fetched; all sound is Web Audio, sims draw on canvas/WebGL. Voice answers and read-aloud use the Web Speech API, which the browser runs itself, outside CSP (checked: no violation when recognition starts) |

Notes for the apps that don't ship one yet (or where it's still being added):

  - **FreeWeather**: `connect-src` can list the hosts (open-meteo, rainviewer,
    NOAA, ...) but `https:` is the practical choice.
  - **FreeArithmetic**: `connect-src 'self'`.
- Roll out with each app's tests plus a click-through in a browser with the
  console open: CSP violations show there.

**Known gaps outside core** (apps' own code; see the audit notes)

- FreeVideo / FreeMusic links built with `h()` are now covered by core, but
  FreeBooks opens a stored book `url` with `window.open()` without a scheme check.
- A restored FreeVideo media-server setting is contacted on Home load, and
  restored FreeMusic podcast subscriptions are fetched (and may auto-download)
  shortly after launch: a backup can make those apps talk to a server of the
  file author's choosing. Consider confirming restored servers/feeds once.
- Remote images in restored notes load automatically (a tracking pixel at worst).

## Study Mix deep link and Clean mode in the other apps

- `routes.studyMix(bookId, ch?)` (core/intents.js) builds `#/studymix?book=<id>[&ch=<n>]` (`ch` is the 1-based chapter). FreeMusic's Study Mix opens that book ready to play (never autoplays; the user taps play). FreeBooks links to it as `../FreeMusic/#/studymix?book=<id>` ("Listen in Study Mix": book detail, the reader's read-aloud panel, the scan review screen and the save toast). An unknown or adult-flagged book falls back to the book list.
- Study Mix "Recap at chapter end" (on by default) says "Chapter recap." and 3 to 5 key sentences (`pickRecap` in FreeMusic/studymix-logic.js: definitions, sentences with numbers, first sentences of paragraphs), then moves on; "Recap now" does it on demand.
- Clean mode (`cleanIf`, `hideAdult`) now also covers the display of third-party text in FreeMaps, FreeNotes (calendar subscriptions and invites, imported text), FreeWeather (alerts, place search) and the hub's Today strip. Only what is shown changes, never stored data.

| `listDecks()`, `getCards(bookId)` (core/decks.js) | Read-only view of FreeBooks' flashcard decks (IndexedDB `freebooks` → `decks`, v2): `[{ bookId, title, author, count }]` and `[{ id, type, front, back, extra }]`. Opens the database without a version, so it never upgrades or creates it; a missing DB/store gives `[]`. Scheduling fields are not returned. Used by FreeGames' flashcard games. Test: `node --test tools/test-decks.test.mjs`. |
