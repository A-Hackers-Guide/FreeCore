// Device detection + adaptation for every Free app.
//
// On import this tags <html> with what the app is running on, and keeps the
// tags current (rotation, resizing, a gamepad plugged in, switching from touch
// to mouse, installing the app...). CSS in core.css adapts layout, sizes and
// effects from these attributes; apps read `device` for behaviour.
//
//   data-platform  ios | ipados | android | windows | mac | linux | chromeos | tizen | webos | firetv | androidtv | xbox | playstation | nintendo | quest | visionos | kaios | other
//   data-form      phone | tablet | desktop | tv | vr | watch      (user can override in Settings)
//   data-size      compact (<600px) | medium (<1024) | expanded (<1600) | large
//   data-input     touch | mouse | pen | keys | gamepad             (last thing the user actually used)
//   data-display   browser | standalone | fullscreen | minimal-ui | window-controls-overlay
//   data-browser   safari | chrome | edge | firefox | samsung | opera | oculus | other
//   data-orient    portrait | landscape
//   data-lowend    present on slow devices / data saver: effects off, lighter images
//   data-fold      present on dual-screen / foldable spans

const ua = navigator.userAgent || "";
const uaData = navigator.userAgentData || null;
const mq = (q) => typeof matchMedia === "function" && matchMedia(q).matches;
const has = (re) => re.test(ua);

function detectPlatform() {
  if (has(/OculusBrowser|Quest|Pico/i)) return "quest";
  if (has(/Xbox/i)) return "xbox";
  if (has(/PlayStation|PS5|PS4/i)) return "playstation";
  if (has(/Nintendo/i)) return "nintendo";
  if (has(/Tizen/i)) return "tizen";
  if (has(/Web0S|webOS|NetCast/i)) return "webos";
  if (has(/AFT[A-Z]|Fire TV|AmazonWebAppPlatform/i)) return "firetv";
  if (has(/Android/i) && has(/\bTV\b|GoogleTV|BRAVIA|AndroidTV|SMART-TV|Large Screen/i)) return "androidtv";
  if (has(/KAIOS/i)) return "kaios";
  if (has(/iPhone|iPod/)) return "ios";
  if (has(/iPad/) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
    // visionOS Safari reports as iPad-ish desktop with touch; no reliable flag, so treat as iPad.
    return "ipados";
  }
  if (has(/Android/i)) return "android";
  if (has(/CrOS/)) return "chromeos";
  const p = (uaData && uaData.platform) || navigator.platform || "";
  if (/Win/i.test(p) || has(/Windows/)) return "windows";
  if (/Mac/i.test(p) || has(/Macintosh/)) return "mac";
  if (/Linux|X11/i.test(p) || has(/Linux|X11/)) return "linux";
  return "other";
}

function detectBrowser() {
  if (has(/OculusBrowser/)) return "oculus";
  if (has(/SamsungBrowser/)) return "samsung";
  if (has(/Edg(e|A|iOS)?\//)) return "edge";
  if (has(/OPR\/|Opera/)) return "opera";
  if (has(/Firefox|FxiOS/)) return "firefox";
  if (has(/CriOS|Chrome|Chromium/)) return "chrome";
  if (has(/Safari/)) return "safari";
  return "other";
}

const TV = new Set(["tizen", "webos", "firetv", "androidtv", "xbox", "playstation"]);

function sizeClass(w) { return w < 600 ? "compact" : w < 1024 ? "medium" : w < 1600 ? "expanded" : "large"; }

function detectForm(platform) {
  if (TV.has(platform)) return "tv";
  if (platform === "quest" || platform === "visionos") return "vr";
  if (platform === "nintendo") return "tablet";
  const sw = Math.min(screen.width || innerWidth, screen.height || innerHeight);
  const coarse = mq("(pointer: coarse)") && !mq("(any-pointer: fine)");
  if (sw && sw < 300) return "watch";
  if (platform === "ios" || platform === "kaios") return "phone";
  if (platform === "ipados") return "tablet";
  if (platform === "android") return sw < 600 ? "phone" : "tablet";
  if (coarse) return sw < 600 ? "phone" : "tablet";
  return "desktop";
}

function displayMode() {
  for (const m of ["window-controls-overlay", "fullscreen", "standalone", "minimal-ui"]) if (mq(`(display-mode: ${m})`)) return m;
  if (navigator.standalone) return "standalone"; // iOS home-screen apps
  return "browser";
}

function lowEnd() {
  const c = navigator.connection || {};
  const mem = navigator.deviceMemory || 8;
  const cpu = navigator.hardwareConcurrency || 8;
  return !!(c.saveData || /(^|-)2g$/.test(c.effectiveType || "") || mem <= 2 || cpu <= 2);
}

const platform = detectPlatform();
const browser = detectBrowser();

// The live device description. `form` honours the user's override.
export const device = {
  platform, browser,
  detectedForm: detectForm(platform),
  form: "desktop",
  size: "expanded",
  input: mq("(pointer: coarse)") ? "touch" : "mouse",
  display: displayMode(),
  orient: "landscape",
  lowEnd: lowEnd(),
  fold: false,
  get standalone() { return this.display !== "browser"; },
  get touch() { return navigator.maxTouchPoints > 0 || "ontouchstart" in window; },
  get tenFoot() { return this.form === "tv"; },
  get apple() { return /^(ios|ipados|mac|visionos)$/.test(this.platform); },
  get mobile() { return this.form === "phone" || this.form === "tablet" || this.form === "watch"; },
  // Human label, e.g. "Android phone · Chrome · installed"
  label() {
    const P = { ios: "iPhone", ipados: "iPad", android: "Android", windows: "Windows", mac: "Mac", linux: "Linux", chromeos: "Chromebook",
      tizen: "Samsung TV", webos: "LG TV", firetv: "Fire TV", androidtv: "Android / Google TV", xbox: "Xbox", playstation: "PlayStation",
      nintendo: "Nintendo", quest: "Meta Quest", visionos: "Vision Pro", kaios: "KaiOS phone", other: "This device" }[this.platform];
    const F = { phone: "phone", tablet: "tablet", desktop: "computer", tv: "TV", vr: "headset", watch: "watch" }[this.form];
    const B = { safari: "Safari", chrome: "Chrome", edge: "Edge", firefox: "Firefox", samsung: "Samsung Internet", opera: "Opera", oculus: "Meta Quest Browser", other: "browser" }[this.browser];
    const head = /iPhone|iPad|Chromebook|TV|Xbox|PlayStation|Quest|Vision|KaiOS/.test(P) ? P : `${P} ${F}`;
    return `${head} · ${B}${this.standalone ? " · installed app" : ""}`;
  },
};

// User overrides (shared by every Free app on this origin).
const PREF = "freecore.device";
export function devicePrefs() {
  try { return Object.assign({ form: "auto", textScale: 1, motion: "auto", data: "auto", haptics: true }, JSON.parse(localStorage.getItem(PREF) || "{}")); }
  catch { return { form: "auto", textScale: 1, motion: "auto", data: "auto", haptics: true }; }
}
export function setDevicePref(key, value) {
  const p = devicePrefs(); p[key] = value;
  try { localStorage.setItem(PREF, JSON.stringify(p)); } catch {}
  update();
}
addEventListener("storage", (e) => { if (e.key === PREF || e.key === "freecore.reduceData") update(); });

// Reduced-data mode, one flag for the whole suite. True when the user picked
// "Data saver" (Settings → This device), turned on the suite-wide
// `freecore.reduceData` setting, or the browser/OS asks to save data (or the
// connection is 2G). "Full quality" in Settings always wins. Apps should skip
// autoplaying previews, prefetching and big artwork when it's on.
// Also mirrored as <html data-datasaver> and `device.dataSaver`.
export function dataSaver() {
  const p = devicePrefs();
  if (p.data === "saver") return true;
  if (p.data === "full") return false;
  try { if (JSON.parse(localStorage.getItem("freecore.reduceData") || "false") === true) return true; } catch {}
  const c = navigator.connection || {};
  return !!(c.saveData || /(^|-)2g$/.test(c.effectiveType || ""));
}

const root = document.documentElement;
let last = "";
function update() {
  const prefs = devicePrefs();
  device.form = prefs.form !== "auto" ? prefs.form : device.detectedForm;
  device.size = sizeClass(innerWidth);
  device.orient = innerWidth >= innerHeight ? "landscape" : "portrait";
  device.display = displayMode();
  device.lowEnd = prefs.data === "saver" ? true : prefs.data === "full" ? false : lowEnd();
  device.fold = mq("(horizontal-viewport-segments: 2)") || mq("(vertical-viewport-segments: 2)") || mq("(spanning: single-fold-vertical)");
  const ds = root.dataset;
  ds.platform = device.platform; ds.browser = device.browser; ds.form = device.form; ds.size = device.size;
  ds.input = device.input; ds.display = device.display; ds.orient = device.orient;
  device.dataSaver = dataSaver();
  toggle("lowend", device.lowEnd); toggle("fold", device.fold); toggle("datasaver", device.dataSaver);
  toggle("reducemotion", prefs.motion === "reduce" || (prefs.motion === "auto" && (mq("(prefers-reduced-motion: reduce)") || device.lowEnd)));
  // Text scale: user setting × form default (TVs are read from across the room).
  const base = device.form === "tv" ? 1.35 : device.form === "vr" ? 1.2 : device.form === "watch" ? 0.9 : 1;
  root.style.setProperty("--text-scale", String(Math.round(base * (Number(prefs.textScale) || 1) * 100) / 100));
  const sig = JSON.stringify([device.form, device.size, device.input, device.display, device.orient, device.lowEnd, device.fold, device.dataSaver]);
  if (sig !== last) { last = sig; dispatchEvent(new CustomEvent("fc:device", { detail: device })); }
}
function toggle(name, on) { if (on) root.setAttribute("data-" + name, ""); else root.removeAttribute("data-" + name); }

// Track the input the user actually uses (shows focus rings for keys/remotes,
// bigger targets for touch, etc.).
function setInput(kind) { if (device.input !== kind) { device.input = kind; update(); } }
addEventListener("pointerdown", (e) => setInput(e.pointerType === "pen" ? "pen" : e.pointerType === "touch" ? "touch" : "mouse"), { capture: true, passive: true });
addEventListener("keydown", (e) => { if (/^(Arrow|Tab|Enter)/.test(e.key) && !e.ctrlKey && !e.metaKey) setInput("keys"); }, { capture: true, passive: true });
addEventListener("gamepadconnected", () => setInput("gamepad"));
export const markGamepadInput = () => setInput("gamepad");

addEventListener("resize", () => requestAnimationFrame(update), { passive: true });
addEventListener("orientationchange", update);
for (const q of ["(display-mode: standalone)", "(display-mode: window-controls-overlay)", "(display-mode: fullscreen)", "(prefers-reduced-motion: reduce)", "(pointer: coarse)"]) {
  try { matchMedia(q).addEventListener("change", update); } catch {}
}
if (navigator.connection && navigator.connection.addEventListener) navigator.connection.addEventListener("change", update);
update();

// Light haptic feedback on phones (respects the user's setting).
export function haptic(kind = "tap") {
  if (!devicePrefs().haptics || !navigator.vibrate || device.input !== "touch") return;
  try { navigator.vibrate({ tap: 8, select: 12, success: [10, 40, 18], warn: [30, 60, 30], error: [60, 40, 60] }[kind] || 8); } catch {}
}

// App icon badge (installed apps on desktop/Android/iOS 16.4+).
export function setBadge(n) {
  try { if (n > 0 && navigator.setAppBadge) navigator.setAppBadge(n); else if (navigator.clearAppBadge) navigator.clearAppBadge(); } catch {}
}

// Ask the browser to keep this app's saved data (offline music, maps, videos).
export async function persistStorage() {
  try { return navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false; } catch { return false; }
}
export async function storageInfo() {
  try { const e = await navigator.storage.estimate(); const p = navigator.storage.persisted ? await navigator.storage.persisted() : false; return { used: e.usage || 0, quota: e.quota || 0, persisted: p }; }
  catch { return { used: 0, quota: 0, persisted: false }; }
}
