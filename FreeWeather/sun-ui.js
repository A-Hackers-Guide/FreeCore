// Sun & skin screen: time to sunburn for your skin type (and sunscreen) now
// and through the day, the UV curve, low-risk hours, a vitamin D estimate
// and the week's UV peaks. Skin type and SPF are saved on this device only
// (localStorage freeweather.skin).
import { h, clear } from "../core/core.js";
import { tTime, tDay, uvInfo, store } from "./wx.js";
import { hourIndex, dayIndex, nextHours } from "./model.js";
import { SKIN, skinById, burnMinutes, burnFrom, burnText, vitaminDMinutes, lowRiskWindows, sunAdvice } from "./health.js";
import { chart } from "./charts.js";
import { pageHead, placeLine, loading, tile, seg } from "./ui.js";

const SPFS = [["1", "None"], ["15", "SPF 15"], ["30", "SPF 30"], ["50", "SPF 50+"]];
export const skinPref = () => ({ type: 2, spf: 1, ...(store.get("skin", null) || {}) });

export function sunPage(place, s) {
  if (!s) return loading();
  const page = h("div.page.wx-sun", pageHead("Sun & skin"), placeLine(place));
  const body = h("div.stack");
  page.append(body);
  const draw = () => {
    const pref = skinPref(), sk = skinById(pref.type), fc = s.fc, tz = fc.timezone, c = fc.current, i = hourIndex(fc), d0 = dayIndex(fc), dl = fc.daily;
    const uvs = fc.hourly.uv_index;
    const frac = Math.max(0, Math.min(0.99, (Date.now() / 1000 - fc.hourly.time[i]) / 3600));
    const nowMin = burnFrom(uvs, i, pref.type, pref.spf, frac);
    const bare = burnFrom(uvs, i, pref.type, 1, frac);
    const peak = dl.uv_index_max[d0] ?? 0;
    const rows = nextHours(fc, 36).map((r) => ({ t: r.t, uv: r.uv_index ?? 0, day: !!r.is_day }));
    const today = rows.filter((r) => r.t < dl.time[d0] + 86400 && r.day);
    const lowRisk = lowRiskWindows(today, pref.type, 60);
    const allDay = lowRisk.length === 1 && lowRisk[0].from === today[0]?.t && lowRisk[0].to === today.at(-1).t + 3600;
    const riskTxt = !today.length ? "Sun's down" : allDay ? "All day" : lowRisk.length ? lowRisk.map((w) => `${tTime(w.from, tz)}–${tTime(w.to, tz)}`).join(", ") : "None";
    const vd = vitaminDMinutes(Math.max(c.uv_index ?? 0, 0), pref.type);
    const peakHour = rows.slice(0, 24).reduce((b, r) => (r.uv > b.uv ? r : b), { uv: -1 });
    const burnVals = rows.map((r) => { const m = burnMinutes(r.uv, pref.type, pref.spf); return isFinite(m) && m <= 240 ? m : null; });
    const skinPick = h("div.skin-pick", { role: "radiogroup", "aria-label": "Skin type" }, SKIN.map((x) => h("button.skin" + (x.id === pref.type ? ".on" : ""), { type: "button", role: "radio", "aria-checked": String(x.id === pref.type), title: x.desc,
      onclick: () => { store.set("skin", { ...pref, type: x.id }); draw(); } }, h("i", { style: { background: x.color } }), h("span.small", x.name.replace("Type ", "")))));
    clear(body).append(
      h("section.card.stack", h("div.stack.tight", h("strong", "Your skin"), h("span.small.muted", sk.desc)), skinPick,
        h("div.stack.tight", h("strong", "Sunscreen"), seg(SPFS, String(pref.spf), (v) => { store.set("skin", { ...pref, spf: +v }); draw(); }))),
      h("div.tiles",
        tile("Burn time from now", "timer", h("p.big", !c.is_day && (c.uv_index ?? 0) < 0.5 ? "Sun's down" : burnText(nowMin)), h("p.small.muted", pref.spf > 1 ? `With ${pref.spf === 50 ? "SPF 50+" : "SPF " + pref.spf} applied well. Without: ${burnText(bare)}. Reapply every 2 hours.` : `${sk.name}, no sunscreen, in direct sun.`)),
        tile("UV now", "sun", h("p.big", Math.round(c.uv_index ?? 0), h("span.small", " " + uvInfo(c.uv_index).label)), h("p.small.muted", peakHour.uv > 0 ? `Peak ${Math.round(peakHour.uv)} around ${tTime(peakHour.t, tz)}` : "No UV until tomorrow")),
        tile("Low-risk hours today", "walk", h("p.big.small-big", riskTxt),
          h("p.small.muted", "When burning would take more than an hour")),
        tile("Vitamin D", "heart", h("p.big", vd == null ? "Little" : burnText(vd)), h("p.small.muted", vd == null ? "UV is below 3 right now, so skin makes very little vitamin D." : "Rough time with face, arms and hands uncovered for a typical daily amount (~1000 IU)."))),
      h("p.card.sun-advice", h("strong", "Today: "), sunAdvice(peak, pref.type)),
      h("section.card.wx-card", h("h2", "UV and burn time, next 36 hours"), chart({ times: rows.map((r) => r.t), tz, height: 200, series: [
        { label: "UV index", values: rows.map((r) => r.uv), color: "#f08c2e", type: "area", min: 0, fmt: (x) => x.toFixed(1) },
        ...(burnVals.some((x) => x != null) ? [{ label: "Minutes to burn", values: burnVals, color: "#e5484d", axis: "right", min: 0, fmt: (x) => Math.round(x) + " min" }] : []),
      ] })),
      h("section.card.wx-card", h("h2", "UV this week"), h("div.uv-week", dl.time.slice(d0, d0 + 7).map((t, k) => {
        const u = dl.uv_index_max[d0 + k] ?? 0, info = uvInfo(u);
        return h("div.uvd", h("span.small.muted", k === 0 ? "Today" : tDay(t + 43200, tz)), h("strong", { style: { background: info.color } }, Math.round(u)), h("span.small", burnText(burnMinutes(u, pref.type, pref.spf))));
      })), h("p.small.muted", "Peak UV per day and the shortest burn time at that peak.")),
      h("p.small.muted", "Estimates for a just-visible burn in direct sun on unprotected skin of your type. Snow, sand and water reflect UV and shorten these times; shade, clouds and clothing lengthen them. Children burn faster. Not medical advice."));
  };
  draw();
  return page;
}
