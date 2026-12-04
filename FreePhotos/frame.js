// Photo frame: turns a TV, tablet or old phone into a digital picture frame.
// Cross-fading photos with a slow pan, a big clock and date, and the weather
// for your place if FreeWeather has already saved a forecast on this device
// (read-only; nothing is fetched). Moves the clock now and then so screens
// don't burn in, dims at night, keeps the screen awake. Esc / Back / B closes.
import { h, icon, iconBtn, toast, keepAwake, peekDB, menu, device, shuffleArray } from "../core/core.js";
import { store } from "./store.js";
import { lib, allItems, albumById, smartAlbums } from "./library.js";
import { bigMedia } from "./cull.js";
import { modes } from "./viewer.js";

const WMO = [[0, "Clear"], [1, "Mostly clear"], [2, "Partly cloudy"], [3, "Cloudy"], [45, "Fog"], [48, "Fog"], [51, "Drizzle"], [53, "Drizzle"], [55, "Drizzle"], [56, "Freezing drizzle"], [57, "Freezing drizzle"],
  [61, "Light rain"], [63, "Rain"], [65, "Heavy rain"], [66, "Freezing rain"], [67, "Freezing rain"], [71, "Light snow"], [73, "Snow"], [75, "Heavy snow"], [77, "Snow grains"], [80, "Showers"], [81, "Showers"], [82, "Heavy showers"],
  [85, "Snow showers"], [86, "Snow showers"], [95, "Thunderstorm"], [96, "Thunderstorm, hail"], [99, "Thunderstorm, hail"]];
const wmoText = (c) => (WMO.find(([k]) => k === c) || [0, ""])[1];
const readLS = (k, d = null) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };

// FreeWeather's saved forecast for the current place, or null. Never throws, never creates a database.
export async function savedWeather() {
  try {
    const places = readLS("freeweather.places", []) || [];
    const curId = readLS("freeweather.current", null);
    let place = (Array.isArray(places) && places.find((p) => p && p.id === curId)) || (Array.isArray(places) ? places[0] : null);
    if (!place && typeof curId === "string" && curId.startsWith("t:")) { const [lat, lon] = curId.slice(2).split(","); place = { lat, lon, name: "" }; }
    if (!place || place.lat == null) return null;
    if (indexedDB.databases) { const dbs = await indexedDB.databases(); if (!dbs.some((d) => d.name === "freeweather-offline")) return null; }
    const k = `${(+place.lat).toFixed(3)},${(+place.lon).toFixed(3)}`;
    const rec = (await peekDB("freeweather-offline", "cache", "fc:" + k)) || (await peekDB("freeweather-offline", "cache", "brief:" + k));
    const c = rec && rec.v && rec.v.current;
    if (!c || c.temperature_2m == null) return null;
    if (Date.now() - (rec.t || 0) > 36 * 3600e3) return null; // too old to show as "now"
    const unit = (rec.v.current_units && rec.v.current_units.temperature_2m) || "°";
    return { temp: Math.round(c.temperature_2m) + unit, text: wmoText(c.weather_code), place: place.name || "", t: rec.t };
  } catch { return null; }
}

export function openPhotoFrame(opts = {}) {
  if (document.querySelector(".pframe")) return;
  const pick = () => {
    const srcId = opts.src || store.get("frameSrc", "auto");
    let list;
    if (srcId === "auto") { const all = allItems().filter((i) => i.kind === "image" && !i.missing && i.flag !== "reject"); const fav = all.filter((i) => i.fav || i.flag === "pick" || (i.rating || 0) >= 4); list = fav.length >= 8 ? fav : all; }
    else { const a = albumById(srcId); list = a ? a.items.filter((i) => i.kind === "image" && !i.missing) : []; }
    return shuffleArray(list); // fair shuffle (sorting by random() favours the original order)
  };
  let list = pick();
  if (!list.length) { toast("Add some photos first: the frame shows your favourites (or all photos)."); return; }
  let i = 0, timer = 0, clockT = 0, wxT = 0, shiftT = 0, hideT = 0, closed = false;
  const delay = () => store.get("frameDelay", 15) * 1000;
  const layerA = h("div.pf-layer"), layerB = h("div.pf-layer");
  const clock = h("div.pf-time"), date = h("div.pf-date"), wx = h("div.pf-wx");
  const info = h("div.pf-info", { "aria-live": "off" }, clock, date, wx);
  const bar = h("div.pf-bar",
    iconBtn("close", "Close (Esc)", () => close()),
    h("div.grow"),
    iconBtn("prev", "Previous", () => advance(-1)),
    iconBtn("next", "Next", () => advance(1)),
    iconBtn("settings", "Frame settings", (e) => settings(e)));
  const root = h("div.pframe", { role: "dialog", "aria-modal": "true", "aria-label": "Photo frame", tabindex: "-1", dataset: { nav: "capture" } }, layerA, layerB, info, bar);
  let front = layerA;
  document.body.append(root);
  root.focus();
  keepAwake(true, "photoframe");
  modes.slideshow = modes.slideshow || { toggle: () => {}, next: () => advance(1), prev: () => advance(-1), frame: true };
  if (store.get("frameFullscreen", true) && root.requestFullscreen && !document.fullscreenElement) root.requestFullscreen().catch(() => {});

  const tick = () => {
    const now = new Date();
    clock.textContent = now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    date.textContent = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
    const hr = now.getHours();
    root.classList.toggle("night", store.get("frameNight", true) && (hr >= 22 || hr < 7));
    info.hidden = !store.get("frameClock", true);
  };
  const loadWx = async () => { const w = store.get("frameWeather", true) ? await savedWeather() : null; wx.replaceChildren(...(w ? [h("strong", w.temp), " ", w.text, w.place ? h("span.pf-place", " · " + w.place) : ""] : [])); };
  // burn-in protection: the clock box drifts between corners
  const corners = ["bl", "br", "tr", "tl"];
  const shift = () => { const c = corners[Math.floor(Date.now() / 600000) % 4]; info.dataset.at = c; };

  async function showAt(k) {
    if (closed) return;
    const it = list[((k % list.length) + list.length) % list.length];
    const maxSide = Math.round(Math.max(innerWidth, innerHeight) * Math.min(2, devicePixelRatio || 1));
    let m = null;
    try { m = await bigMedia(it, maxSide, () => !closed); } catch {}
    if (closed) return;
    if (!m) { list.splice(list.indexOf(it), 1); if (list.length) { timer = setTimeout(() => advance(1), 50); } return; }
    const back = front === layerA ? layerB : layerA;
    m.className = "pf-img";
    back.replaceChildren(m);
    if (!device.lowEnd && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      m.animate([{ transform: `scale(1.06) translate(${-dir * 1.2}%, 0.6%)` }, { transform: `scale(1.0) translate(${dir * 1.2}%, -0.6%)` }], { duration: delay() + 2500, easing: "linear", fill: "forwards" });
    }
    back.classList.add("on"); front.classList.remove("on");
    front = back;
    clearTimeout(timer);
    timer = setTimeout(() => advance(1), delay());
  }
  function advance(d) { i += d; if (i >= list.length) { list = pick(); i = 0; } showAt(i); }
  function settings(e) {
    const albums = [["auto", "Favourites, picks & top rated"], ["smart:recent", "Recently added"], ...[...lib.albums.values()].map((a) => [a.id, a.name]), ...smartAlbums().filter((a) => a.id === "smart:located" && a.items.length).map((a) => [a.id, a.name])];
    const tg = (key, def, label) => ({ label: (store.get(key, def) ? "✓ " : "") + label, onclick: () => { store.set(key, !store.get(key, def)); tick(); loadWx(); } });
    menu(e, [
      ...albums.map(([id, n]) => ({ label: (store.get("frameSrc", "auto") === id ? "✓ " : "") + n, icon: "album", onclick: () => { store.set("frameSrc", id); list = pick(); if (!list.length) { toast("That album has no photos."); store.set("frameSrc", "auto"); list = pick(); } i = 0; showAt(0); } })),
      "-",
      ...[8, 15, 30, 60, 300].map((s) => ({ label: (store.get("frameDelay", 15) === s ? "✓ " : "") + (s < 60 ? s + " seconds" : s / 60 + " minute" + (s > 60 ? "s" : "")), icon: "timer", onclick: () => { store.set("frameDelay", s); advance(0); } })),
      "-",
      tg("frameClock", true, "Clock & date"), tg("frameWeather", true, "Weather (from FreeWeather on this device)"), tg("frameNight", true, "Dim at night (10 pm – 7 am)"), tg("frameFullscreen", true, "Open full screen"),
    ]);
  }
  const wake = () => { root.classList.add("ui"); clearTimeout(hideT); hideT = setTimeout(() => root.classList.remove("ui"), 3500); };
  root.addEventListener("pointermove", wake);
  root.addEventListener("pointerdown", (e) => { if (!e.target.closest(".pf-bar")) wake(); });
  const onKey = (e) => {
    if (document.querySelector(".backdrop, .menu")) return;
    const k = e.key;
    if (k === "Escape" || k === "Backspace" || k === "BrowserBack" || k === "GoBack") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (k === "ArrowRight" || k === "MediaTrackNext") { e.preventDefault(); e.stopPropagation(); advance(1); wake(); }
    else if (k === "ArrowLeft" || k === "MediaTrackPrevious") { e.preventDefault(); e.stopPropagation(); advance(-1); wake(); }
    else if (k === "ArrowUp" || k === "ArrowDown" || k === "Enter" || k === " ") { if (!e.target.closest || !e.target.closest(".pf-bar")) { e.preventDefault(); e.stopPropagation(); wake(); (bar.querySelector("button") || root).focus(); } }
  };
  document.addEventListener("keydown", onKey, true);
  const onBack = (e) => { e.preventDefault(); close(); };
  addEventListener("fc:back", onBack);
  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timer); clearInterval(clockT); clearInterval(wxT); clearInterval(shiftT); clearTimeout(hideT);
    document.removeEventListener("keydown", onKey, true);
    removeEventListener("fc:back", onBack);
    keepAwake(false, "photoframe");
    if (modes.slideshow && modes.slideshow.frame) modes.slideshow = null;
    if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
    root.remove();
  }
  tick(); shift(); loadWx(); wake();
  clockT = setInterval(tick, 10000);
  wxT = setInterval(loadWx, 15 * 60000);
  shiftT = setInterval(shift, 60000);
  showAt(0);
  return { close };
}
