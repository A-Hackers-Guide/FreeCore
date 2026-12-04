// Mountain forecast screen (Mountain-Forecast style): pick a summit height and
// see temperature, wind chill, wind and cloud up there for three days, with a
// table from the valley to the top and the freezing level. Uses the model's
// pressure levels from Open-Meteo (one request, cached 2 h). The summit
// height per place is saved on this device (localStorage freeweather.summits).
import { h, clear, toast } from "../core/core.js";
import * as W from "./wx.js";
import { T, H, tTime, tDay, dirName, tempColor, store } from "./wx.js";
import { upper } from "./api.js";
import { tile, empty, loading, pageHead, placeLine, windArrow } from "./ui.js";
import { profile, atHeight, freezingLevel, heightTable, heightsBetween, cloudWord, cloudBase } from "./mountain.js";
import { windChill } from "./wellness.js";

const pkey = (p) => `${(+p.lat).toFixed(3)},${(+p.lon).toFixed(3)}`;
const summitFor = (p) => store.get("summits", {})[pkey(p)] ?? null;
function saveSummit(p, m) { const all = store.get("summits", {}); if (m == null) delete all[pkey(p)]; else all[pkey(p)] = Math.round(m); store.set("summits", all); }
const ft = () => W.units().dist === "mi";

export async function mountainPage(place) {
  const page = h("div.page.wx-r4", pageHead("Mountain forecast"), placeLine(place));
  const body = h("div.stack", loading("Reading the upper air…"));
  page.append(body);
  let r;
  try { r = (await upper(place)).v; } catch { clear(body).append(empty("wifiOff", "Mountain forecast isn't available", "It needs a connection the first time; it's saved for two hours afterwards.")); return page; }
  const hy = r.hourly, tz = r.timezone, ground = r.elevation ?? 0;
  const now = Date.now() / 1000, i0 = Math.max(0, hy.time.findIndex((t) => t > now) - 1);
  const surface = (i) => ({ z: ground, t: hy.temperature_2m[i], rh: hy.dew_point_2m[i] != null && hy.temperature_2m[i] != null ? Math.min(100, 100 * Math.exp((17.625 * hy.dew_point_2m[i]) / (243.04 + hy.dew_point_2m[i])) / Math.exp((17.625 * hy.temperature_2m[i]) / (243.04 + hy.temperature_2m[i]))) : null, ws: hy.wind_speed_10m[i], wd: hy.wind_direction_10m[i] });
  const draw = () => {
    const summit = summitFor(place) ?? Math.round(ground + 1000);
    const prof = profile(hy, i0, ground), sfc = surface(i0);
    const top = atHeight(prof, summit, sfc), fz = freezingLevel(prof, sfc);
    const input = h("input.input", { type: "number", inputmode: "numeric", min: "0", max: "9000", step: ft() ? "100" : "50", value: String(Math.round(ft() ? summit * 3.28084 : summit)), "aria-label": "Summit height", style: { maxWidth: "9em" } });
    const apply = () => { const v = +input.value; if (!isFinite(v) || v < 0) return toast("Enter a height."); const m = ft() ? v / 3.28084 : v; if (m > 9000) return toast("That's higher than Everest."); saveSummit(place, m); draw(); };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") apply(); });
    const quick = [500, 1000, 2000].map((d) => h("button.chip", { type: "button", onclick: () => { saveSummit(place, ground + d); draw(); } }, `+${H(d)}`));
    const controls = h("section.card.stack",
      h("div.row.wrap", h("label.field", h("span", `Summit height (${ft() ? "ft" : "m"})`), h("div.row", input, h("button.btn.primary.sm", { type: "button", onclick: apply }, "Show"))),
        h("div.field", h("span", "Quick picks above here"), h("div.chips", quick))),
      h("p.small.muted", `Ground here: ${H(ground)}. Enter the height of the peak, pass or hut you're heading to.`));
    const chill = top ? windChill(top.t, top.ws) : null;
    const base = cloudBase(hy.temperature_2m[i0], hy.dew_point_2m[i0]);
    const tiles = top ? h("div.tiles",
      tile(`At ${H(summit)} now`, "straighten", h("p.big", T(top.t)), h("p.small.muted", chill != null && chill < top.t - 1 ? `Feels like ${T(chill)} in the wind` : `Down here: ${T(hy.temperature_2m[i0])}`)),
      tile("Summit wind", "navigation", h("p.big", W.W(top.ws)), h("p.small.muted", top.wd != null ? `From the ${dirName(top.wd)}` : "", top.ws >= 60 ? " · walking is hard" : top.ws >= 40 ? " · strong" : "")),
      tile("Cloud at the summit", "cloud", h("p.big.small-big", cloudWord(top.rh) || "–"), h("p.small.muted", top.rh != null ? `Humidity ${Math.round(top.rh)}% up there${base != null ? ` · cloud base about ${H(ground + base)}` : ""}` : "")),
      tile("Freezing level", "straighten", h("p.big", fz == null ? (top.t <= 0 ? "Below here" : "Above the top") : fz <= ground + 1 ? "Ground level" : H(fz)), h("p.small.muted", fz != null && fz < summit ? "The summit is below freezing" : "Above freezing at the summit"))) : null;
    // The table: heights high → low, columns every 3 hours.
    // Round steps in the user's own unit (feet or metres).
    const k = ft() ? 3.28084 : 1;
    const heights = heightsBetween(ground * k, Math.max(summit, ground + 200) * k, 6).map((z) => z / k);
    const cols = heightTable(hy, heights, i0, 24, 3, { ground, surface, chill: windChill });
    const head = h("tr", h("th", ""), cols.map((c, k) => { const newDay = k === 0 || tDay(c.t, tz) !== tDay(cols[k - 1].t, tz); return h("th" + (newDay ? ".mt-day" : ""), newDay ? h("span", tDay(c.t, tz), h("br")) : h("span", " ", h("br")), tTime(c.t, tz)); }));
    const rows = heights.map((z, rIdx) => h("tr" + (rIdx === 0 ? ".mt-top" : ""), h("th", H(z)), cols.map((c) => {
      const x = c.cells[rIdx];
      if (!x) return h("td", "–");
      return h("td.mt-cell", { style: { background: tempColor(x.t) + "" }, title: `${H(z)}: ${T(x.t)}, wind ${W.W(x.ws)} from ${dirName(x.wd)}${x.chill != null && x.chill < x.t - 1 ? `, feels ${T(x.chill)}` : ""}${x.rh != null ? `, humidity ${Math.round(x.rh)}%` : ""}` },
        h("strong", T(x.t)), h("span.mt-w", windArrow(x.wd), Math.round(W.windVal(x.ws ?? 0))), x.rh != null && x.rh >= 95 ? h("i.mt-cloud", { title: "In cloud" }) : null);
    })));
    const fzRow = h("tr.mt-fz", h("th", "Freezing"), cols.map((c) => h("td", c.fz == null ? "–" : c.fz <= ground + 1 ? "Ground" : H(c.fz))));
    const table = h("section.card.wx-card", h("h2", "From the valley to the top"),
      h("div.table-wrap", h("table.hours.mt-table", h("thead", head), h("tbody", rows, fzRow))),
      h("p.small.muted", `Temperatures coloured by warmth; wind in ${W.windUnit()} with the arrow pointing where it blows; a dot means you'd likely be in cloud.`));
    clear(body).append(controls, tiles || empty("info", "No upper-air data", "The model didn't return pressure levels for this place."), table,
      h("p.small.muted", "Interpolated between the model's pressure levels (1000–300 hPa) and anchored to the 2 m forecast at the ground. Ridges are windier and colder than the open-air values here; gusts can be much stronger. Check the local avalanche and mountain forecasts before you go."),
      h("p.small.muted.credit", { html: 'Upper-air data: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0).' }));
  };
  draw();
  return page;
}
