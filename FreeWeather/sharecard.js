// Share a weather card as an image: drawn on a canvas on the device (sky
// gradient for the conditions, big temperature, next hours, 5 days), then
// shared with the system share sheet, downloaded, or copied. FreeMessenger
// gets the text version (its share link carries text, not images).
import { h, icon, dialog, toast, downloadBlob, sendToMessenger } from "../core/core.js";
import { T, codeLabel, iconSVG, tHour, tDay, tWeekdayDate, tempColor } from "./wx.js";
import { dayIndex, nextHours, shareText } from "./model.js";
import { voiceLine } from "./insights.js";
import { placeUrl } from "./home.js";
import * as places from "./places.js";

const SKY = {
  clear: ["#2e8fe6", "#8ccaf7"], mostly: ["#2e8fe6", "#8ccaf7"], partly: ["#3d86c9", "#9cc4e4"], cloudy: ["#6b7f93", "#a9b8c6"], fog: ["#8b98a5", "#c9d1d8"],
  drizzle: ["#485a6d", "#7f94a8"], rain: ["#485a6d", "#7f94a8"], showers: ["#485a6d", "#7f94a8"], heavyrain: ["#3a4a5c", "#6d8296"], sleet: ["#6f8197", "#b2c0cf"],
  snow: ["#8aa0b8", "#d5e0ea"], thunder: ["#2e3746", "#5a6678"],
};
const img = (svg) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" ')); });

export async function renderCard(place, s, { square = false } = {}) {
  const fc = s.fc, c = fc.current, tz = fc.timezone, d0 = dayIndex(fc), dl = fc.daily;
  const Wd = 1080, Hd = square ? 1080 : 1350;
  const cv = document.createElement("canvas"); cv.width = Wd; cv.height = Hd;
  const g = cv.getContext("2d");
  const { codeKind } = await import("./wx.js");
  const kind = codeKind(c.weather_code), night = !c.is_day;
  const [a, b] = night ? ["#0b1530", "#24396a"] : SKY[kind] || SKY.cloudy;
  const grad = g.createLinearGradient(0, 0, Wd * 0.3, Hd); grad.addColorStop(0, a); grad.addColorStop(1, b);
  g.fillStyle = grad; g.fillRect(0, 0, Wd, Hd);
  // Soft generated light blobs (no photos).
  for (let k = 0; k < 5; k++) {
    const x = (Math.sin(k * 2.1 + c.temperature_2m) * 0.5 + 0.5) * Wd, y = (Math.cos(k * 1.7) * 0.5 + 0.5) * Hd * 0.6, r = 260 + k * 60;
    const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, "rgba(255,255,255,.10)"); rg.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = rg; g.fillRect(0, 0, Wd, Hd);
  }
  const font = (w, px) => `${w} ${px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  g.fillStyle = "#fff"; g.textBaseline = "alphabetic"; g.shadowColor = "rgba(0,0,0,.25)"; g.shadowBlur = 12;
  g.font = font(700, 58); g.fillText(place.name.slice(0, 26), 72, 120);
  g.font = font(400, 34); g.globalAlpha = 0.88; g.fillText(tWeekdayDate(tz), 72, 172); g.globalAlpha = 1;
  g.font = font(200, 300); g.fillText(T(c.temperature_2m), 56, 470);
  const ic = await img(iconSVG(c.weather_code, !night));
  g.shadowBlur = 0;
  if (ic) g.drawImage(ic, Wd - 72 - 300, 200, 300, 300);
  g.shadowBlur = 12;
  g.font = font(600, 54); g.fillText(codeLabel(c.weather_code), 72, 560);
  g.font = font(400, 38); g.globalAlpha = 0.92;
  g.fillText(`Feels like ${T(c.apparent_temperature)} · H ${T(dl.temperature_2m_max[d0])}  L ${T(dl.temperature_2m_min[d0])}`, 72, 620); g.globalAlpha = 1;
  const voice = voiceLine(fc);
  let y = 690;
  if (voice) {
    g.font = font(500, 34);
    const words = voice.split(" "); let line = "";
    for (const w of words) { const t = line ? line + " " + w : w; if (g.measureText(t).width > Wd - 144) { g.fillText(line, 72, y); y += 46; line = w; } else line = t; }
    if (line) { g.fillText(line, 72, y); y += 46; }
  }
  g.shadowBlur = 0;
  // Panel: next hours.
  const panel = (py, ph) => { g.fillStyle = "rgba(0,0,0,.20)"; g.beginPath(); g.roundRect ? g.roundRect(48, py, Wd - 96, ph, 36) : g.rect(48, py, Wd - 96, ph); g.fill(); g.fillStyle = "#fff"; };
  const hrs = nextHours(fc, 13).filter((_, i) => i % 2 === 0).slice(0, 6);
  const py = square ? Hd - 330 : Math.max(y + 10, 760);
  panel(py, 230);
  const icons = await Promise.all(hrs.map((r) => img(iconSVG(r.weather_code, !!r.is_day))));
  hrs.forEach((r, i) => {
    const cx = 48 + ((Wd - 96) / hrs.length) * (i + 0.5);
    g.textAlign = "center"; g.font = font(500, 30); g.globalAlpha = 0.9; g.fillText(i ? tHour(r.t, tz) : "Now", cx, py + 50); g.globalAlpha = 1;
    if (icons[i]) g.drawImage(icons[i], cx - 40, py + 66, 80, 80);
    g.font = font(700, 40); g.fillText(T(r.temperature_2m), cx, py + 196);
  });
  if (!square) {
    const dy = py + 260;
    panel(dy, 250);
    const days = [1, 2, 3, 4, 5].map((k) => d0 + k).filter((d) => d < dl.time.length);
    const dIcons = await Promise.all(days.map((d) => img(iconSVG(dl.weather_code[d], true))));
    days.forEach((d, i) => {
      const cx = 48 + ((Wd - 96) / days.length) * (i + 0.5);
      g.font = font(600, 30); g.fillText(tDay(dl.time[d], tz), cx, dy + 50);
      if (dIcons[i]) g.drawImage(dIcons[i], cx - 40, dy + 66, 80, 80);
      g.font = font(700, 36); g.fillStyle = "#fff"; g.fillText(T(dl.temperature_2m_max[d]), cx, dy + 196);
      g.font = font(400, 30); g.globalAlpha = 0.8; g.fillText(T(dl.temperature_2m_min[d]), cx, dy + 234); g.globalAlpha = 1;
      g.fillStyle = tempColor(dl.temperature_2m_max[d]); g.fillRect(cx - 30, dy + 152, 60, 5); g.fillStyle = "#fff";
    });
  }
  g.textAlign = "left"; g.font = font(500, 26); g.globalAlpha = 0.75;
  g.fillText("FreeWeather · data Open-Meteo.com (CC BY 4.0)", 72, Hd - 40); g.globalAlpha = 1;
  return cv;
}

export async function shareCardDialog(place, s) {
  let square = false;
  const holder = h("div.sharecard-prev", h("div.spinner"));
  const draw = async () => { const cv = await renderCard(place, s, { square }); cv.className = "sharecard-canvas"; cv.setAttribute("role", "img"); cv.setAttribute("aria-label", shareText(place, s.fc)); holder.replaceChildren(cv); return cv; };
  const toBlob = () => new Promise((res) => holder.querySelector("canvas").toBlob(res, "image/png"));
  const fname = () => `weather-${place.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
  const body = h("div.stack",
    h("div.chips.seg", [["Portrait", false], ["Square", true]].map(([l, v]) => h("button.chip" + (v === square ? ".on" : ""), { type: "button", onclick: (e) => { square = v; e.currentTarget.parentNode.querySelectorAll(".chip").forEach((x) => x.classList.toggle("on", x === e.currentTarget)); draw(); } }, l))),
    holder,
    h("div.row.wrap",
      h("button.btn.primary.sm", { type: "button", onclick: async () => {
        const blob = await toBlob(), file = new File([blob], fname(), { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: `Weather in ${place.name}`, text: shareText(place, s.fc) }); } catch (e) { if (e.name !== "AbortError") toast("Couldn't share the image."); } }
        else { downloadBlob(blob, fname()); toast("Sharing images isn't supported here, so it was downloaded."); }
      } }, h("span", { html: icon("share"), style: "display:contents" }), "Share image"),
      h("button.btn.ghost.sm", { type: "button", onclick: async () => downloadBlob(await toBlob(), fname()) }, h("span", { html: icon("download"), style: "display:contents" }), "Download"),
      window.ClipboardItem ? h("button.btn.ghost.sm", { type: "button", onclick: async () => { try { await navigator.clipboard.write([new ClipboardItem({ "image/png": await toBlob() })]); toast("Image copied."); } catch { toast("Couldn't copy the image."); } } }, "Copy") : null,
      h("button.btn.ghost.sm", { type: "button", onclick: () => sendToMessenger({ text: shareText(place, s.fc), url: placeUrl(place) }) }, h("span", { html: icon("chat"), style: "display:contents" }), "Send in FreeMessenger")),
    h("p.small.muted", "The image is drawn on your device. FreeMessenger receives the forecast as text with a link (its share link can't carry images)."));
  setTimeout(draw, 30);
  await dialog({ title: "Share a weather card", body, wide: true });
}
export const currentPlace = () => places.current();
