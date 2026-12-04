// Placeholder while FreeArithmetic is being built. It's already a full app
// shell (installable, offline, device-adaptive); the real app replaces these
// files at the same address, and installed copies update themselves.
import { h, boot, applyTheme, install, canInstall, device, iconBtn, openSettings } from "../core/core.js";

boot("math");
applyTheme();

const subjects = ["Maths", "Science", "English", "Social studies", "Languages", "Coding", "Arts & music", "Health", "Money skills", "Study skills"];
const installBtn = h("button.btn.primary.install-only", { type: "button", onclick: () => install("math") }, canInstall() ? "Install the app" : "Get the app");
document.addEventListener("fc:installable", () => { installBtn.textContent = "Install the app"; });

document.body.append(h("main.soon",
  h("img", { src: "icon.svg", alt: "" }),
  h("span.badge", "Being built now"),
  h("h1", "FreeArithmetic"),
  h("p", "Every school subject for every grade, Pre-K to college: lessons, simulations, fun practice, tests, games and printable worksheets. Free forever, no ads, no account. Progress will stay in your browser."),
  h("div.subjects", subjects.map((s) => h("span.pill", s))),
  h("div.bar", { role: "progressbar", "aria-label": "Being built" }, h("i")),
  h("p.small", device.standalone
    ? "You've installed it. When it's ready, this app updates itself: just open it again."
    : "Install it now and it will update itself into the full app as soon as it's ready."),
  h("div.row",
    device.standalone || device.form === "tv" ? null : installBtn,
    h("a.btn", { href: "../" }, "All Free apps"),
    iconBtn("settings", "Settings", () => openSettings("math")))));
