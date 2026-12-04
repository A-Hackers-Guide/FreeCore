// Strava-lite, entirely on this device: activity types for tracks, moving
// time, pace, per-km / per-mile splits, best efforts (fastest 1 km, 5 km...),
// weekly totals, personal records, TCX export (Strava / Garmin Connect /
// Runalyze import it), and a personal heatmap of everywhere you've been.
import { h, clear, toast, downloadBlob, fmt, settings } from "../core/core.js";
import * as data from "./data.js";
import { simplify, bboxOf } from "./geo.js";
import { app, ico, ibtn, header, loadingBox, distText, durText, eleText } from "./ui.js";
import { ACTIVITIES, activitySummary, splits, bestEfforts, paceText, weeklyTotals, toTCX, guessActivity, movingTime } from "./fitstats.js";

const imperial = () => settings.get("units") === "imperial";
const unitM = () => (imperial() ? 1609.344 : 1000);
const unitName = () => (imperial() ? "mi" : "km");
const PACED = new Set(["walk", "run", "hike"]);
const fileName = (s) => (s || "activity").replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "activity";

// Activity type: stored on the track, else guessed from its moving speed.
export function activityOf(t) {
  if (t.activity && ACTIVITIES[t.activity]) return t.activity;
  if (!t.points || !t.points.length || !t.points[0][3]) return "other";
  return guessActivity(t.stats ? t.stats.distance : 0, t.stats && t.stats.moving ? t.stats.moving : movingTime(t.points));
}
// Memo of heavy per-track maths (best efforts) keyed by id + point count.
const memo = new Map();
function fitOf(t) {
  const k = t.id + ":" + t.points.length + ":" + unitM();
  if (!memo.has(k)) memo.set(k, activitySummary(t.points, unitM()));
  return memo.get(k);
}

export function exportTCX(t) {
  try { downloadBlob(new Blob([toTCX(t, ACTIVITIES[activityOf(t)].sport)], { type: "application/vnd.garmin.tcx+xml" }), fileName(t.name) + ".tcx"); }
  catch (e) { toast(e.message); }
}

const stat = (k, v) => h("div.fm-stat", h("span", k), h("b", v));

// Extra section on a track screen: type, pace, splits, best efforts.
export function trackFitBox(t, onSaved) {
  const timed = t.points.length > 1 && !!t.points[0][3];
  const box = h("div.fm-fitbox");
  const type = activityOf(t);
  const sel = h("select.input.sm", { "aria-label": "Activity type", onchange: async (e) => {
    const rec = await data.saveTrack({ ...t, activity: e.target.value });
    toast("Saved as " + ACTIVITIES[e.target.value].label.toLowerCase());
    onSaved && onSaved(rec);
  } }, Object.entries(ACTIVITIES).map(([k, a]) => h("option", { value: k, selected: k === type }, a.label)));
  box.append(h("div.row.fm-gap", ico(ACTIVITIES[type].icon), h("span.grow", "Activity type"), sel));
  if (!timed) { box.append(h("p.muted.small", "This track has no timestamps, so pace and splits aren't available.")); return box; }
  const f = fitOf(t), u = unitName();
  box.append(h("div.fm-stats",
    stat("Moving time", durText(f.moving)),
    PACED.has(type) ? stat("Avg pace", paceText(f.pace) + " /" + u) : stat("Moving speed", fmt.speed(f.speed))));
  if (f.splits.length > 1) {
    const maxPace = Math.max(...f.splits.map((s) => s.pace)), minPace = Math.min(...f.splits.map((s) => s.pace));
    box.append(h("div.fm-sec", "Splits"), h("table.fm-splits", h("thead", h("tr", h("th", u), h("th", PACED.has(type) ? "Pace" : "Speed"), h("th", { "aria-hidden": "true" }), h("th", "Climb"))),
      h("tbody", f.splits.map((s) => h("tr" + (s.pace === minPace && !s.partial ? ".best" : ""),
        h("td", s.partial ? (s.dist / unitM()).toFixed(2) : String(s.n)),
        h("td", PACED.has(type) ? paceText(s.pace) : fmt.speed(unitM() / (s.pace || 1))),
        h("td", h("i.fm-splitbar", { style: { width: Math.max(8, Math.round((minPace / (s.pace || 1)) * 100)) + "%" }, "aria-hidden": "true" })),
        h("td", s.gain ? "↑ " + eleText(s.gain) : ""))))),
    maxPace !== minPace ? h("p.muted.small", "The fastest full split is highlighted.") : null);
  }
  if (f.efforts.length) box.append(h("div.fm-sec", "Best efforts"), h("div.fm-stats", f.efforts.map((e) => stat(e.label, durText(e.time)))));
  box.append(h("div.row.wrap.fm-gap", h("button.btn.sm", { type: "button", onclick: () => exportTCX(t) }, ico("download"), "Export TCX (Strava, Garmin)")));
  return box;
}

/* ------------------------------------------------ activities screen */

export function activitiesView(params, query, isCurrent) {
  app.view("activities", "half");
  let filter = query.type || "all";
  const node = h("div", header("Activities", { onClose: app.home }), loadingBox());
  const render = async () => {
    const all = (await data.getTracks()).filter((t) => t.points && t.points.length > 1 && t.source !== "route");
    if (!isCurrent()) return;
    const typed = all.map((t) => ({ t, type: activityOf(t) }));
    const shown = typed.filter((x) => filter === "all" || x.type === filter).map((x) => x.t);
    const present = [...new Set(typed.map((x) => x.type))];
    const weeks = weeklyTotals(shown, new Date(), 12);
    const now = new Date(), y0 = new Date(now.getFullYear(), 0, 1).getTime();
    const sum = (list) => list.reduce((a, t) => ({ d: a.d + (t.stats?.distance || 0), t: a.t + (t.stats?.duration || 0), g: a.g + (t.stats?.gain || 0), n: a.n + 1 }), { d: 0, t: 0, g: 0, n: 0 });
    const year = sum(shown.filter((t) => t.created >= y0)), ever = sum(shown), week = weeks[weeks.length - 1];
    // Personal records: fastest efforts across timed foot activities.
    const pr = new Map();
    for (const { t, type } of typed) {
      if (!PACED.has(type) || (filter !== "all" && type !== filter) || !t.points[0][3]) continue;
      for (const e of bestEfforts(t.points)) { const cur = pr.get(e.label); if (!cur || e.time < cur.time) pr.set(e.label, { ...e, track: t }); }
    }
    const longest = shown.reduce((a, t) => (!a || (t.stats?.distance || 0) > (a.stats?.distance || 0) ? t : a), null);
    clear(node).append(
      header("Activities", { onClose: app.home, sub: `${all.length} recorded or imported`, actions: [ibtn("fire", app.store.get("heatmap", false) ? "Hide my heatmap" : "Show my heatmap", () => { toggleHeatmap(); render(); }, app.store.get("heatmap", false) ? "on" : "")] }),
      present.length > 1 ? h("div.chips", [["all", "All"], ...present.map((k) => [k, ACTIVITIES[k].label])].map(([v, l]) =>
        h("button.chip" + (filter === v ? ".on" : ""), { type: "button", "aria-pressed": String(filter === v), onclick: () => { filter = v; render(); } }, l))) : null,
      !all.length ? h("div.empty", ico("run"), h("h3", "No activities yet"), h("p", "Record a walk, run or ride from Trips and tracks, or import GPX files. Everything stays on this device."),
        h("button.btn.primary", { type: "button", onclick: () => app.go("/tracks") }, ico("record"), "Record a trip")) : h("div",
        h("div.fm-stats",
          stat("This week", distText(week.distance)),
          stat(String(now.getFullYear()), distText(year.d)),
          stat("All time", distText(ever.d)),
          stat("Activities", String(ever.n)),
          ever.g ? stat("Total climb", eleText(ever.g)) : null,
          stat("Total time", durText(ever.t))),
        weekChart(weeks),
        pr.size || longest ? h("div.fm-sec", "Personal records") : null,
        pr.size || longest ? h("div.list", [
          longest ? h("button.item", { type: "button", onclick: () => app.go("/track/" + longest.id) }, h("span.thumb", ico("route")), h("span.meta", h("span.title", "Longest: " + distText(longest.stats?.distance || 0)), h("span.sub", longest.name))) : null,
          ...[...pr.values()].map((e) => h("button.item", { type: "button", onclick: () => app.go("/track/" + e.track.id) },
            h("span.thumb", ico("timer")), h("span.meta", h("span.title", `${e.label}: ${durText(e.time)}`), h("span.sub", `${paceText((e.time / e.dist) * unitM())} /${unitName()} · ${e.track.name}`))))]) : null,
        h("div.fm-sec", "Recent"),
        h("div.list", shown.slice(0, 50).map((t) => {
          const type = activityOf(t), st = t.stats || {};
          const pace = PACED.has(type) && st.duration && st.distance ? paceText((st.duration / st.distance) * unitM()) + " /" + unitName() : st.avgSpeed ? fmt.speed(st.avgSpeed) : null;
          return h("button.item", { type: "button", onclick: () => app.go("/track/" + t.id) }, h("span.thumb", ico(ACTIVITIES[type].icon)),
            h("span.meta", h("span.title", t.name), h("span.sub", [new Date(t.created).toLocaleDateString([], { month: "short", day: "numeric" }), distText(st.distance || 0), st.duration ? durText(st.duration) : null, pace].filter(Boolean).join(" · "))));
        })),
        h("p.muted.small", "Paces use time between the first and last point; moving time and splits are on each activity.")));
  };
  const off = data.onData((w) => { if (w === "tracks") render(); });
  app.onLeave(off);
  render();
  return node;
}

function weekChart(weeks) {
  const W = 320, H = 96, max = Math.max(1, ...weeks.map((w) => w.distance)), bw = W / weeks.length;
  const bars = weeks.map((w, i) => {
    const bh = Math.max(w.distance ? 3 : 1, (w.distance / max) * (H - 22));
    return `<rect x="${(i * bw + 3).toFixed(1)}" y="${(H - 14 - bh).toFixed(1)}" width="${(bw - 6).toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="${i === weeks.length - 1 ? "var(--accent)" : "var(--accent-soft, rgba(31,157,107,.35))"}"><title>Week of ${w.start.toLocaleDateString([], { month: "short", day: "numeric" })}: ${distText(w.distance)}, ${w.count} activit${w.count === 1 ? "y" : "ies"}</title></rect>`;
  }).join("");
  const labels = [0, Math.floor(weeks.length / 2), weeks.length - 1].map((i) => `<text x="${(i * bw + bw / 2).toFixed(1)}" y="${H - 2}" text-anchor="middle" font-size="10" fill="currentColor" opacity=".6">${weeks[i].start.toLocaleDateString([], { month: "short", day: "numeric" })}</text>`).join("");
  const desc = weeks.map((w) => `${w.start.toLocaleDateString([], { month: "short", day: "numeric" })}: ${distText(w.distance)}`).join("; ");
  return h("figure.fm-weekchart", h("div", { html: `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Distance per week for the last 12 weeks. ${desc}">${bars}${labels}</svg>` }),
    h("figcaption.muted.small", `Weekly distance · best week ${distText(max)}`));
}

/* ------------------------------------------------ personal heatmap layer */

let heat = null; // [{ coords, bbox }]
async function loadHeat() {
  const tracks = (await data.getTracks()).filter((t) => t.points && t.points.length > 1 && t.source !== "route");
  heat = tracks.map((t) => { const c = simplify(t.points.map((p) => [p[0], p[1]]), 8); return { coords: c, bbox: bboxOf(c) }; });
  app.map.redraw();
}
function drawHeat(ctx, m) {
  if (!heat || !app.store.get("heatmap", false)) return;
  const [w, s, e, n] = m.getBounds();
  ctx.save();
  ctx.globalCompositeOperation = document.documentElement.dataset.theme === "dark" || app.root.dataset.night != null ? "lighter" : "multiply";
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.lineWidth = m.zoom > 14 ? 4 : m.zoom > 11 ? 3 : 2;
  ctx.strokeStyle = "rgba(240,90,20,0.28)";
  for (const t of heat) {
    const b = t.bbox;
    if (b[2] < w || b[0] > e || b[3] < s || b[1] > n) continue;
    const pts = m.projectLine(t.coords);
    ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
  }
  ctx.restore();
}
export function initHeatmap() {
  app.map.addLayer({ id: "heatmap", z: 3, draw: drawHeat });
  data.onData((w) => { if (w === "tracks" && heat) loadHeat(); });
  if (app.store.get("heatmap", false)) loadHeat();
}
export async function toggleHeatmap(force) {
  const on = force ?? !app.store.get("heatmap", false);
  app.store.set("heatmap", on);
  if (on) {
    await loadHeat();
    if (!heat.length) { toast("No tracks yet: record or import some to build your heatmap"); return; }
    const all = heat.flatMap((t) => [[t.bbox[0], t.bbox[1]], [t.bbox[2], t.bbox[3]]]);
    app.fitBounds(bboxOf(all), 15);
    toast(`Heatmap of ${heat.length} track${heat.length === 1 ? "" : "s"}`);
  } else { app.map.redraw(); toast("Heatmap hidden"); }
}
void splits;
