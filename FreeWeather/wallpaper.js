// Weather wallpaper generator: a generated image for a phone lock screen or a
// desktop background, painted on the device from the current conditions (sky
// colours for the weather and time of day, soft light, rain streaks, snow,
// stars or a sun glow) with the temperature and five days in the lower part
// so the phone's own clock stays readable at the top. No photos, no upload.
import { h, icon, dialog, toast, downloadBlob } from "../core/core.js";
import { T, codeLabel, codeKind, iconSVG, tDay, tempColor } from "./wx.js";
import { dayIndex } from "./model.js";

const SKY = {
  clear: ["#1f6fd1", "#7fc3f5", "#f6d79a"], mostly: ["#2a76c9", "#8cc4ee", "#f1dcae"], partly: ["#3b77b5", "#9cc0df", "#e2e6ea"], cloudy: ["#4f6275", "#93a6b8", "#c9d3dc"],
  fog: ["#7b8894", "#b4bec7", "#dde2e6"], drizzle: ["#33465a", "#6e859b", "#a5b5c4"], rain: ["#2a3b4e", "#5c7389", "#93a6b8"], showers: ["#2f4459", "#66809a", "#a3b6c8"],
  heavyrain: ["#1f2c3b", "#475d73", "#7d91a5"], sleet: ["#56677b", "#9aabbd", "#d0dae4"], snow: ["#6d84a0", "#b9cadb", "#eef3f8"], thunder: ["#1a1f2b", "#3d4658", "#6c6f86"],
};
const NIGHT = ["#050b1d", "#14254d", "#2c3f6e"];
const img = (svg, px) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.replace("<svg ", `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" `)); });
// Small seeded random so the same weather gives the same picture.
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export const SIZES = [
  ["screen", "This screen", () => { const d = Math.min(3, devicePixelRatio || 1); return [Math.round(screen.width * d), Math.round(screen.height * d)]; }],
  ["phone", "Phone 1080×2400", () => [1080, 2400]],
  ["tablet", "Tablet 2048×2732", () => [2048, 2732]],
  ["desktop", "Desktop 2560×1440", () => [2560, 1440]],
];

export async function renderWallpaper(place, s, { w = 1080, h: hgt = 2400, forecast = true } = {}) {
  const fc = s.fc, c = fc.current, dl = fc.daily, tz = fc.timezone, d0 = dayIndex(fc);
  const cv = document.createElement("canvas"); cv.width = Math.min(w, 4096); cv.height = Math.min(hgt, 4096);
  const W = cv.width, H = cv.height, g = cv.getContext("2d"), u = Math.min(W, H) / 1080;
  const kind = codeKind(c.weather_code), night = !c.is_day, cols = night ? NIGHT : SKY[kind] || SKY.cloudy;
  const rand = rng(Math.round((c.temperature_2m ?? 0) * 10) + (c.weather_code ?? 0) * 997 + Math.round(+place.lat * 100));
  const grad = g.createLinearGradient(0, 0, W * 0.25, H);
  grad.addColorStop(0, cols[0]); grad.addColorStop(0.6, cols[1]); grad.addColorStop(1, cols[2]);
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  // Soft light: the sun (or moon) glow up high, and drifting blobs.
  const glow = (x, y, r, a) => { const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, `rgba(255,255,255,${a})`); rg.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = rg; g.fillRect(0, 0, W, H); };
  if (["clear", "mostly", "partly"].includes(kind)) glow(W * 0.78, H * 0.16, Math.max(W, H) * 0.45, night ? 0.12 : 0.45);
  for (let k = 0; k < 7; k++) glow(rand() * W, rand() * H * 0.8, (220 + rand() * 420) * u, 0.05 + rand() * 0.07);
  // Weather texture.
  if (night && ["clear", "mostly", "partly"].includes(kind)) {
    for (let k = 0; k < 420; k++) { g.fillStyle = `rgba(255,255,255,${0.25 + rand() * 0.7})`; const r = rand() * 1.8 * u + 0.4; g.beginPath(); g.arc(rand() * W, rand() * H * 0.75, r, 0, 7); g.fill(); }
  }
  if (["cloudy", "partly", "mostly", "fog", "drizzle", "rain", "showers", "heavyrain", "sleet", "snow", "thunder"].includes(kind)) {
    const n = kind === "partly" || kind === "mostly" ? 4 : 9;
    g.save(); g.filter = `blur(${Math.round(28 * u)}px)`; // soft clouds where canvas filters work (Safari draws them crisp)
    for (let k = 0; k < n; k++) {
      const cx = rand() * W, cy = rand() * H * 0.55, r = (120 + rand() * 220) * u;
      g.fillStyle = `rgba(255,255,255,${night ? 0.04 : 0.10 + rand() * 0.08})`;
      for (let b = 0; b < 5; b++) { g.beginPath(); g.ellipse(cx + (b - 2) * r * 0.55, cy + Math.sin(b * 1.7) * r * 0.18, r * 0.6, r * 0.38, 0, 0, 7); g.fill(); }
    }
    g.restore();
  }
  if (["drizzle", "rain", "showers", "heavyrain", "thunder", "sleet"].includes(kind)) {
    const n = kind === "heavyrain" || kind === "thunder" ? 900 : kind === "drizzle" ? 260 : 520;
    g.strokeStyle = "rgba(220,235,255,.28)"; g.lineWidth = 1.6 * u; g.lineCap = "round";
    for (let k = 0; k < n; k++) { const x = rand() * W, y = rand() * H, l = (18 + rand() * 30) * u; g.beginPath(); g.moveTo(x, y); g.lineTo(x - l * 0.25, y + l); g.stroke(); }
  }
  if (kind === "snow" || kind === "sleet") {
    for (let k = 0; k < 500; k++) { g.fillStyle = `rgba(255,255,255,${0.4 + rand() * 0.5})`; g.beginPath(); g.arc(rand() * W, rand() * H, (1.5 + rand() * 4) * u, 0, 7); g.fill(); }
  }
  if (kind === "thunder") {
    g.strokeStyle = "rgba(255,250,210,.75)"; g.lineWidth = 4 * u; g.beginPath();
    let x = W * (0.3 + rand() * 0.4), y = 0; g.moveTo(x, y);
    while (y < H * 0.45) { x += (rand() - 0.5) * 120 * u; y += (40 + rand() * 60) * u; g.lineTo(x, y); }
    g.stroke();
  }
  if (kind === "fog") for (let k = 0; k < 6; k++) { g.fillStyle = "rgba(255,255,255,.10)"; g.fillRect(0, H * (0.35 + k * 0.1), W, 60 * u); }
  // Text: lower part, leaving the top for the lock-screen clock.
  if (forecast) {
    const font = (wt, px) => `${wt} ${Math.round(px * u)}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    const portrait = H >= W;
    const x0 = portrait ? 80 * u : W * 0.06, base = portrait ? H * 0.62 : H * 0.42;
    g.fillStyle = "#fff"; g.shadowColor = "rgba(0,0,0,.28)"; g.shadowBlur = 16 * u; g.textAlign = "left";
    g.font = font(200, 260); g.fillText(T(c.temperature_2m), x0 - 10 * u, base);
    g.font = font(600, 56); g.fillText(codeLabel(c.weather_code), x0, base + 80 * u);
    g.font = font(400, 40); g.globalAlpha = 0.9;
    g.fillText(`${place.name.slice(0, 28)} · H ${T(dl.temperature_2m_max[d0])}  L ${T(dl.temperature_2m_min[d0])}`, x0, base + 140 * u); g.globalAlpha = 1;
    g.shadowBlur = 0;
    const days = [1, 2, 3, 4, 5].map((k) => d0 + k).filter((d) => d < dl.time.length);
    const icons = await Promise.all(days.map((d) => img(iconSVG(dl.weather_code[d], true), 128)));
    const rowY = base + 210 * u, rowW = portrait ? W - 2 * x0 : Math.min(W * 0.5, 1200 * u), cell = rowW / Math.max(1, days.length);
    g.fillStyle = "rgba(0,0,0,.18)"; g.beginPath(); g.roundRect ? g.roundRect(x0 - 24 * u, rowY, rowW + 48 * u, 250 * u, 36 * u) : g.rect(x0 - 24 * u, rowY, rowW + 48 * u, 250 * u); g.fill();
    g.textAlign = "center"; g.fillStyle = "#fff";
    days.forEach((d, i) => {
      const cx = x0 + cell * (i + 0.5);
      g.font = font(600, 30); g.fillText(tDay(dl.time[d] + 43200, tz), cx, rowY + 50 * u);
      if (icons[i]) g.drawImage(icons[i], cx - 40 * u, rowY + 66 * u, 80 * u, 80 * u);
      g.font = font(700, 36); g.fillText(T(dl.temperature_2m_max[d]), cx, rowY + 192 * u);
      g.font = font(400, 28); g.globalAlpha = 0.8; g.fillText(T(dl.temperature_2m_min[d]), cx, rowY + 230 * u); g.globalAlpha = 1;
      g.fillStyle = tempColor(dl.temperature_2m_max[d]); g.fillRect(cx - 28 * u, rowY + 150 * u, 56 * u, 5 * u); g.fillStyle = "#fff";
    });
    g.textAlign = "left"; g.font = font(500, 22); g.globalAlpha = 0.6;
    g.fillText("FreeWeather · Open-Meteo.com (CC BY 4.0)", x0, H - 60 * u); g.globalAlpha = 1;
  }
  return cv;
}

export async function wallpaperDialog(place, s) {
  let size = "screen", forecast = true;
  const holder = h("div.wallpaper-prev", h("div.spinner"));
  const dims = () => SIZES.find(([k]) => k === size)[2]();
  const draw = async () => { const [w, hh] = dims(); const cv = await renderWallpaper(place, s, { w, h: hh, forecast }); cv.className = "wallpaper-canvas"; cv.setAttribute("role", "img"); cv.setAttribute("aria-label", `Weather wallpaper: ${T(s.fc.current.temperature_2m)}, ${codeLabel(s.fc.current.weather_code)} in ${place.name}`); holder.replaceChildren(cv); };
  const segEl = (opts, get, set) => h("div.chips.seg", opts.map(([v, l]) => h("button.chip" + (v === get() ? ".on" : ""), { type: "button", onclick: (e) => { set(v); e.currentTarget.parentNode.querySelectorAll(".chip").forEach((x) => x.classList.toggle("on", x === e.currentTarget)); draw(); } }, l)));
  const fname = () => `weather-wallpaper-${place.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
  const toBlob = () => new Promise((res) => holder.querySelector("canvas").toBlob(res, "image/png"));
  const body = h("div.stack",
    segEl(SIZES.map(([k, l]) => [k, l]), () => size, (v) => { size = v; }),
    segEl([[true, "With forecast"], [false, "Just the sky"]], () => forecast, (v) => { forecast = v; }),
    holder,
    h("div.row.wrap",
      h("button.btn.primary.sm", { type: "button", onclick: async () => { const b = await toBlob(); if (b) downloadBlob(b, fname()); } }, h("span", { html: icon("download"), style: "display:contents" }), "Download"),
      h("button.btn.ghost.sm", { type: "button", onclick: async () => {
        const b = await toBlob(), file = b && new File([b], fname(), { type: "image/png" });
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: "Weather wallpaper" }); } catch (e) { if (e.name !== "AbortError") toast("Couldn't share the image."); } }
        else if (b) { downloadBlob(b, fname()); toast("Sharing images isn't supported here, so it was downloaded."); }
      } }, h("span", { html: icon("share"), style: "display:contents" }), "Share")),
    h("p.small.muted", "Painted on your device from the current weather. Set it as your wallpaper from your phone's photos or your computer's settings; make a fresh one whenever the weather changes."));
  setTimeout(draw, 30);
  await dialog({ title: "Weather wallpaper", body, wide: true });
}
