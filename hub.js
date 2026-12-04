import { h, icon, iconBtn, APPS, appIcon, boot, openSettings, install, canInstall, applyTheme, device, installSteps, storageInfo, fmt, toast } from "./core/core.js";

boot("hub");
applyTheme();

const apps = APPS.filter((a) => a.id !== "hub");
const installBtn = h("button.btn.ghost.sm.install-only", { type: "button", onclick: () => install("hub") }, h("span", { html: icon("install"), style: "display:contents" }), canInstall() ? "Install" : "Get the app");
document.addEventListener("fc:installable", () => { installBtn.lastChild.textContent = "Install"; });

const why = [
  ["check", "Free, forever", "No price, no premium tier, no ads, no in-app purchases. MIT-licensed source on GitHub. It costs nothing to run either: every app is static files plus free public services."],
  ["person", "No accounts", "Open an app and use it. Nothing to sign up for."],
  ["wifiOff", "Works offline", "Install any app and it keeps working without a connection for everything saved on your device."],
  ["info", "No tracking", "No analytics, no cookies. Your library, places and history stay on your device."],
  ["devices", "Made for your device", "Each app detects your phone, tablet, computer, TV or headset and adapts its layout, controls and effects to it."],
  ["gamepad", "Remote & controller ready", "Use a TV remote, game controller, Quest controller or just the keyboard: arrows move, OK chooses, Back goes back."],
];

// The "every device" guide: steps for each platform, current one opened first.
const PLATFORMS = [
  ["ios", "safari", "iPhone"], ["ipados", "safari", "iPad"], ["android", "chrome", "Android phone & tablet"],
  ["windows", "edge", "Windows PC"], ["mac", "safari", "Mac"], ["linux", "chrome", "Linux"], ["chromeos", "chrome", "Chromebook"],
  ["quest", "oculus", "Meta Quest"], ["tv", "other", "Smart TV, Fire TV, Android TV, consoles"],
];
const isHere = (p) => p === device.platform || (p === "tv" && device.form === "tv");
const guide = h("div.device-guide", PLATFORMS.map(([p, b, label]) => {
  const s = installSteps("any Free app", p, b);
  return h("details.card", { open: isHere(p) },
    h("summary", h("strong", label), isHere(p) ? h("span.badge", "This device") : null),
    h("ol.install-steps", s.steps.map((t) => h("li", t))),
    s.note ? h("p.small.muted", s.note) : null);
}));

// Per-app "install on this device" — opens the app with its install guide.
const getApps = h("div.get-apps", apps.map((a) => h("div.get-app",
  appIcon(a, 44),
  h("div.grow", h("strong", a.name), h("div.small.muted.ellipsis", a.desc)),
  h("a.btn.sm", { href: a.path }, "Open"),
  device.standalone || device.form === "tv" ? null : h("a.btn.primary.sm.install-only", { href: a.path + "?install" }, "Install"))));

const storage = h("p.small.muted");
storageInfo().then((s) => {
  if (!s.quota) return;
  storage.textContent = `Free apps are using ${fmt.bytes(s.used)} of ${fmt.bytes(s.quota)} available on this device${s.persisted ? " (protected from automatic clean-up)" : ""}.`;
});

document.body.append(h("div.hub",
  h("header.hub-top",
    h("a.brand", { href: "./" }, h("span.logo", { html: icon("apps") }), "FreeCore"),
    installBtn,
    iconBtn("settings", "Settings", () => openSettings("hub"))),
  h("section.hero",
    h("h1", { html: "Everyday apps, <em>completely free.</em>" }),
    h("p", "FreeCore is a family of open-source apps for talking, listening, getting around and watching. No ads, no accounts, no tracking, and free for everyone, including the people who host it."),
    h("div.pills", ["No ads", "No sign-up", "Open source", "Works offline", "Every device"].map((t) => h("span.pill", { html: icon("check") + t })))),
  h("div.section", h("h2", "The apps")),
  h("div.apps", apps.map((a) => h("a.app-card", { href: a.path, style: { "--c": a.color } },
    appIcon(a, 56), h("h3", a.name), h("p", a.desc), h("span.go", "Open ", h("span", { html: icon("back"), style: "display:contents" }))))),
  h("div.section", h("h2", "Get them as apps"), h("span.small.muted", device.label())),
  h("div.card.stack",
    h("p", device.form === "tv"
      ? "TVs can't install web apps, but every Free app runs full screen here with your remote."
      : device.standalone ? "You're using FreeCore as an installed app. Install the others the same way." : `Install each app on your ${device.mobile ? "Home Screen" : device.apple ? "Dock" : "computer"}: its own icon and window, full screen, works offline, and still 100% free.`),
    getApps, storage),
  h("div.section", h("h2", "Works on every device")),
  guide,
  h("div.section", h("h2", "Why FreeCore")),
  h("div.why", why.map(([i, t, d]) => h("div.card", h("span", { html: icon(i), style: "display:contents" }), h("h3", t), h("p", d)))),
  h("footer",
    h("span", "FreeCore · MIT License"),
    h("a", { href: "https://github.com/A-Hackers-Guide/FreeCore" }, "Source on GitHub"),
    h("a", { href: "https://github.com/A-Hackers-Guide/FreeMessenger" }, "FreeMessenger source"),
    h("a", { href: "https://a-hackers-guide.github.io/" }, "More from A Hacker's Guide"),
    h("span", "Map data © OpenStreetMap contributors · Radio directory by radio-browser.info · Films & music via the Internet Archive · NASA media is public domain"))));

if (/[?&]installed/.test(location.search)) toast("Installed.");
