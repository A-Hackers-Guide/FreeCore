// "App support" for every Free app: install it like a real app on any device.
//
//   installGuide(app)      dialog with the exact steps for THIS device/browser
//                          (or the browser's own install prompt where there is one)
//   installBanner(app)     a polite one-line offer after a couple of visits
//   iosSplash(meta)        generates iPhone/iPad launch screens on the fly
//
// Works with core.js dialogs; imported by core.js, no setup needed in apps.

import { device } from "./device.js";
import { PATHS } from "./icons.js";
import { syncOverlayInset } from "./messenger.js";

let deferred = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; document.dispatchEvent(new Event("fc:installable")); });
addEventListener("appinstalled", () => { deferred = null; try { localStorage.setItem("freecore.installed." + location.pathname, "1"); } catch {} document.dispatchEvent(new Event("fc:installed")); });
export const canPrompt = () => !!deferred;

async function prompt() {
  if (!deferred) return false;
  deferred.prompt();
  const r = await deferred.userChoice.catch(() => null);
  deferred = null;
  return !!r && r.outcome === "accepted";
}

// Step-by-step instructions for the current device. Returns
// { where, steps: [text], note?, can: bool }  (can = installable here at all)
// Pass `p`/`b` to get the steps for another platform/browser (the hub's
// "every device" guide); defaults to the current device.
export function installSteps(name, p = device.platform, b = device.browser) {
  const share = "the Share button (square with an arrow)";
  if (p === "ios" || p === "ipados") {
    const where = p === "ios" ? "iPhone" : "iPad";
    if (b === "safari" || b === "other")
      return { where, can: true, steps: [`Tap ${share} ${p === "ios" ? "at the bottom" : "at the top"} of Safari.`, "Scroll down and tap \"Add to Home Screen\".", `Keep "Open as Web App" on, then tap Add. ${name} appears on your Home Screen and opens full screen, works offline, and can sit in your Dock.`] };
    return { where, can: true, steps: [`Tap ${share} in ${b === "chrome" ? "Chrome (top right)" : b === "edge" ? "Edge (bottom bar)" : b === "firefox" ? "Firefox (menu ☰ → Share)" : "your browser"}.`, "Choose \"Add to Home Screen\".", "Tap Add."], note: "Needs iOS 16.4 or newer in browsers other than Safari. If you don't see it, open this page in Safari." };
  }
  if (p === "android") {
    if (b === "samsung") return { where: "Android", can: true, steps: ["Tap the menu ☰ at the bottom right.", "Tap \"Add page to\" → \"Home screen\" (or the install icon in the address bar).", "Tap Add / Install."] };
    if (b === "firefox") return { where: "Android", can: true, steps: ["Tap the menu ⋮.", "Tap \"Add app to Home screen\" (or \"Install\").", "Tap Add."] };
    if (b === "opera") return { where: "Android", can: true, steps: ["Tap the menu ⋮.", "Tap \"Add to\" → \"Home screen\"."] };
    return { where: "Android", can: true, steps: ["Tap the menu ⋮ at the top right of Chrome.", "Tap \"Install app\" (or \"Add to Home screen\").", `Tap Install. ${name} gets its own icon, opens without the browser bar, and shows in your app drawer.`] };
  }
  if (p === "quest") return { where: "Meta Quest", can: true, steps: ["Point at the address bar and select the install icon (or open the ⋯ menu and choose \"Install app\").", `${name} appears in your Library; pin it to your universal menu or a home environment.`] };
  if (p === "mac") {
    if (b === "safari") return { where: "Mac", can: true, steps: ["In Safari's menu bar choose File → \"Add to Dock…\" (or Share → Add to Dock).", `Click Add. ${name} opens in its own window from the Dock, Launchpad and Spotlight.`], note: "Needs macOS Sonoma (14) or newer." };
    if (b === "firefox") return { where: "Mac", can: false, steps: ["Firefox on Mac can't install web apps yet.", "Open this page in Safari, Chrome or Edge and install it from there, or bookmark it."] };
    return { where: "Mac", can: true, steps: [`Click the install icon at the right end of the address bar (or menu ⋮ → "Cast, save and share" → "Install page as app…").`, `${name} gets its own window, Dock icon and shows in Launchpad.`] };
  }
  if (p === "windows" || p === "linux" || p === "chromeos") {
    const os = p === "windows" ? "Windows PC" : p === "linux" ? "Linux PC" : "Chromebook";
    const land = p === "windows" ? "the Start menu and can be pinned to the taskbar" : p === "chromeos" ? "your launcher and shelf" : "your app menu";
    if (b === "firefox") return { where: os, can: p === "windows", steps: p === "windows" ? ["Firefox 143+ on Windows: right-click the tab or use the address bar's \"Add to taskbar\" icon.", "Older Firefox can't install web apps; use Edge or Chrome instead."] : ["Firefox can't install web apps here.", "Open this page in Chrome, Edge or Chromium and install it from there."] };
    if (b === "edge") return { where: os, can: true, steps: ["Click the app icon in the address bar (or menu … → Apps → \"Install this site as an app\").", `Click Install. ${name} gets its own window and appears in ${land}.`] };
    return { where: os, can: true, steps: ["Click the install icon at the right end of the address bar (or menu ⋮ → \"Cast, save and share\" → \"Install page as app…\").", `Click Install. ${name} opens in its own window and appears in ${land}.`] };
  }
  if (/^(tv|tizen|webos|firetv|androidtv|xbox|playstation)$/.test(p) || (p === device.platform && device.form === "tv")) return { where: "TV", can: false, steps: ["TVs can't install web apps, but every Free app works full screen with your remote: arrows to move, OK to choose, Back to go back.", "Bookmark this page in your TV's browser, or open it on your phone and cast it."] };
  return { where: "this device", can: p === device.platform && !!deferred, steps: ["Open your browser's menu and look for \"Install app\", \"Add to Home screen\" or \"Add to Dock\"."] };
}

// What installing gets you, shown under the steps.
const PERKS = ["Opens full screen in its own window, like any other app", "Works offline with everything you saved", "Home Screen / Dock / Start menu icon with quick shortcuts", "Lock-screen and media-key controls", "Still free: no store, no account, no ads"];

export async function installGuide(meta, ui) {
  const { dialog, h, toast } = ui;
  if (device.standalone) { toast(`${meta.name} is already installed on this device.`); return; }
  if (deferred) { if (await prompt()) toast(`${meta.name} installed.`); return; }
  const s = installSteps(meta.name);
  const body = h("div.stack",
    h("p.muted", `On your ${s.where} (${device.label()}):`),
    h("ol.install-steps", s.steps.map((t) => h("li", t))),
    s.note ? h("p.small.muted", s.note) : null,
    s.can ? h("ul.install-perks", PERKS.map((t) => h("li", t))) : null,
    h("p.small.muted", "Prefer a different device? Every Free app works the same on iPhone, iPad, Android, Windows, Mac, Linux, Chromebook, Meta Quest and TV browsers."));
  dialog({ title: `Install ${meta.name}`, body });
}

// One-line offer after the 2nd visit, never in an installed app, and at most
// once a fortnight after being dismissed.
export function installBanner(meta, ui) {
  const { h, icon } = ui;
  if (device.standalone || device.form === "tv" || device.form === "watch") return;
  let st = {};
  try { st = JSON.parse(localStorage.getItem("freecore.installBanner") || "{}"); } catch {}
  // Shared, restorable state: anything that isn't the expected shape starts over
  // (a "null" or "1" here used to throw inside boot() and stop every app loading).
  const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
  if (!isObj(st)) st = {};
  const key = meta.id;
  if (!isObj(st[key])) st[key] = { visits: 0, dismissed: 0 };
  st[key].visits = Number(st[key].visits) || 0;
  st[key].dismissed = Number(st[key].dismissed) || 0;
  st[key].visits++;
  try { localStorage.setItem("freecore.installBanner", JSON.stringify(st)); } catch {}
  const fortnight = 14 * 864e5;
  if (st[key].visits < 2 || Date.now() - st[key].dismissed < fortnight) return;
  if (!installSteps(meta.name).can && !deferred) return;
  // Shown for 15 s in all, then it slides away on its own (it can cover maps
  // and players). Never over a first-run tour or a dialog: it waits (or steps
  // aside) while one is open and comes back once it closes. Floating buttons
  // and map controls lift clear of it via --fc-overlay-b (syncOverlayInset).
  const SHOW_MS = 15000, blocked = () => !!document.querySelector(".backdrop, .fc-tour-layer");
  let left = SHOW_MS, since = 0, poll = 0, done = false, clear = 0;
  const detach = () => {
    if (bar.isConnected) { left -= Date.now() - since; bar.remove(); }
    removeEventListener("resize", syncOverlayInset);
    clearTimeout(clear); syncOverlayInset();
  };
  const finish = () => { done = true; clearInterval(poll); detach(); };
  const attach = () => {
    if (done || bar.isConnected) return;
    if (device.standalone || left <= 0) return finish();
    since = Date.now();
    document.body.append(bar);
    // Its height changes as the text rewraps (rotation, split screen), and toasts
    // and floating buttons stack above it from --fc-overlay-b.
    addEventListener("resize", syncOverlayInset);
    syncOverlayInset();
    setTimeout(syncOverlayInset, 300); // again once the slide-in animation has settled
    clearTimeout(clear); clear = setTimeout(finish, left);
  };
  let calm = 0; // poll ticks since the last tour / dialog closed
  const tick = () => {
    if (done) return;
    if (blocked()) { calm = 0; if (bar.isConnected) detach(); return; }
    if (!bar.isConnected && ++calm >= 2) attach();
  };
  const close = () => { finish(); st[key].dismissed = Date.now(); try { localStorage.setItem("freecore.installBanner", JSON.stringify(st)); } catch {} };
  const bar = h("div.install-banner", { role: "region", "aria-label": "Install app" },
    h("span.app-icon.sm", { style: { background: meta.color }, html: icon(meta.icon) }),
    h("div.grow", h("strong", `Get ${meta.name} as an app`), h("div.small.muted", device.mobile ? "Home Screen icon, full screen, offline" : "Own window, Dock/taskbar icon, offline")),
    h("button.btn.primary.sm", { type: "button", onclick: () => { close(); installGuide(meta, ui); } }, deferred ? "Install" : "How"),
    h("button.icon-btn", { type: "button", "aria-label": "Not now", onclick: close, html: icon("close") }));
  setTimeout(() => { if (!blocked()) attach(); poll = setInterval(tick, 600); }, 4000);
}

// iOS shows a white screen while a home-screen app starts unless the page
// lists launch images for that exact screen size. Draw one for this device.
export function iosSplash(meta) {
  if (!(device.platform === "ios" || device.platform === "ipados") || device.standalone) return;
  try {
    const dpr = devicePixelRatio || 2, w = screen.width, hgt = screen.height;
    const make = (pw, ph, orient) => {
      const c = document.createElement("canvas"); c.width = pw * dpr; c.height = ph * dpr;
      const g = c.getContext("2d");
      const dark = matchMedia("(prefers-color-scheme: dark)").matches;
      g.fillStyle = dark ? "#0f1115" : "#f4f5f8"; g.fillRect(0, 0, c.width, c.height);
      const s = Math.min(c.width, c.height) * 0.22, x = (c.width - s) / 2, y = (c.height - s) / 2 - s * 0.2;
      g.fillStyle = meta.color; roundRect(g, x, y, s, s, s * 0.24); g.fill();
      g.fillStyle = dark ? "#e8eaee" : "#15171c"; g.font = `700 ${Math.round(s * 0.22)}px -apple-system, system-ui, sans-serif`; g.textAlign = "center";
      g.fillText(meta.name, c.width / 2, y + s + s * 0.42);
      if (PATHS[meta.icon] && typeof Path2D === "function") {
        g.save(); g.translate(x + s * 0.2, y + s * 0.2); g.scale(s * 0.6 / 24, s * 0.6 / 24);
        g.fillStyle = "#fff"; g.fill(new Path2D(PATHS[meta.icon])); g.restore();
      }
      return { c, g, x, y, s, orient };
    };
    for (const [pw, ph, o] of [[w, hgt, "portrait"], [hgt, w, "landscape"]]) {
      const d = make(pw, ph, o);
      const link = document.createElement("link");
      link.rel = "apple-touch-startup-image";
      link.media = `(device-width: ${w}px) and (device-height: ${hgt}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: ${o})`;
      link.href = d.c.toDataURL("image/png");
      document.head.append(link);
    }
  } catch {}
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

// iOS needs these tags to run full screen from the Home Screen.
export function appleMeta(meta) {
  const add = (name, content) => { if (!document.querySelector(`meta[name="${name}"]`)) { const m = document.createElement("meta"); m.name = name; m.content = content; document.head.append(m); } };
  add("apple-mobile-web-app-capable", "yes");
  add("mobile-web-app-capable", "yes");
  add("apple-mobile-web-app-title", meta.name);
  add("apple-mobile-web-app-status-bar-style", "black-translucent");
  add("application-name", meta.name);
  add("format-detection", "telephone=no");
}
