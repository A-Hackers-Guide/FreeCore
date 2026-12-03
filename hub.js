import { h, icon, iconBtn, APPS, appIcon, boot, openSettings, install, canInstall, applyTheme } from "./core/core.js";

boot("hub");
applyTheme();

const apps = APPS.filter((a) => a.id !== "hub");
const installBtn = h("button.btn.ghost.sm", { type: "button", onclick: install, hidden: !canInstall() }, h("span", { html: icon("install"), style: "display:contents" }), "Install");
document.addEventListener("fc:installable", () => { installBtn.hidden = false; });

const why = [
  ["check", "Free, forever", "No price, no premium tier, no ads. MIT-licensed source on GitHub."],
  ["person", "No accounts", "Open an app and use it. Nothing to sign up for."],
  ["wifiOff", "Works offline", "Installable apps that keep working without a connection for everything saved on your device."],
  ["info", "No tracking", "No analytics, no cookies. Your library, places and history stay on your device."],
  ["apps", "One family", "One look, one theme setting and one switcher across every Free app."],
  ["globe", "Runs anywhere", "Phones, tablets, PCs, Macs, Chromebooks and VR headsets: anything with a modern browser."],
];

document.body.append(h("div.hub",
  h("header.hub-top",
    h("a.brand", { href: "./" }, h("span.logo", { html: icon("apps") }), "FreeCore"),
    installBtn,
    iconBtn("settings", "Settings", () => openSettings("hub"))),
  h("section.hero",
    h("h1", { html: "Everyday apps, <em>completely free.</em>" }),
    h("p", "FreeCore is a family of open-source apps for talking, listening, getting around and watching. No ads, no accounts, no tracking. Open one and go."),
    h("div.pills", ["No ads", "No sign-up", "Open source", "Works offline"].map((t) => h("span.pill", { html: icon("check") + t })))),
  h("div.section", h("h2", "The apps")),
  h("div.apps", apps.map((a) => h("a.app-card", { href: a.path, style: { "--c": a.color } },
    appIcon(a, 56), h("h3", a.name), h("p", a.desc), h("span.go", "Open ", h("span", { html: icon("back"), style: "display:contents" }))))),
  h("div.section", h("h2", "Why FreeCore")),
  h("div.why", why.map(([i, t, d]) => h("div.card", h("span", { html: icon(i), style: "display:contents" }), h("h3", t), h("p", d)))),
  h("footer",
    h("span", "FreeCore · MIT License"),
    h("a", { href: "https://github.com/A-Hackers-Guide/FreeCore" }, "Source on GitHub"),
    h("a", { href: "https://github.com/A-Hackers-Guide/FreeMessenger" }, "FreeMessenger source"),
    h("span", "Map data © OpenStreetMap contributors · Radio directory by radio-browser.info · Films & music via the Internet Archive · NASA media is public domain"))));
