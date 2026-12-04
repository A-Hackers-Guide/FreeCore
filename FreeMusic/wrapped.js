// Your recap: a month or year in music, worked out on this device from the
// play log (stats.js) by recap.js. Big-number cards, top artists / songs /
// genres, a 24-hour listening clock, streaks, a "listening personality", the
// time smart speed saved, and a share card image made on the device.
import { h, clear, toast, fmt, notify, celebrate, plural } from "../core/core.js";
import * as P from "./player.js";
import { store, stationTrack } from "./store.js";
import { plays } from "./stats.js";
import { playlists } from "./library.js";
import { recap, parsePeriod, inPeriod, previousPeriod, clockWedges } from "./recap.js";
import { pageHead, btn, emptyState, skeletonRows, artBox, go } from "./ui.js";

const hrs = (sec) => sec >= 3600 ? `${(sec / 3600).toFixed(sec >= 36000 ? 0 : 1)} h` : `${Math.max(1, Math.round(sec / 60))} min`;
const monthKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}`;
const hourLabel = (hr) => new Date(2000, 0, 1, hr).toLocaleTimeString(undefined, { hour: "numeric" });

export function recapPage(query = {}) {
  const page = h("div.page.recap-page");
  (async () => {
    page.append(pageHead("Your recap"), skeletonRows(6));
    const all = await plays();
    const now = new Date();
    // Periods that have listening: months of the last 2 years, and years.
    const months = [...new Set(all.map((p) => monthKey(new Date(p.at))))].sort((a, b) => { const [ya, ma] = a.split("-").map(Number), [yb, mb] = b.split("-").map(Number); return yb - ya || mb - ma; }).slice(0, 18);
    const years = [...new Set(all.map((p) => new Date(p.at).getFullYear()))].sort((a, b) => b - a);
    const key = query.p || (now.getDate() <= 7 && months.includes(monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1))) ? monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)) : String(now.getFullYear()));
    const per = parsePeriod(key);
    const list = inPeriod(all, per);
    const r = recap(list, { before: all.filter((p) => p.at < per.from), smartSaved: P.smartSpeedInfo().saved });
    clear(page);
    const chips = [...months.map((m) => [m, parsePeriod(m).label]), ...years.map((y) => [String(y), String(y)]), ["all", "All time"]];
    page.append(pageHead(per.kind === "all" ? "All-time recap" : "Your " + per.label, btn("equalizer", "Stats", () => go("#/stats"), "ghost sm")),
      h("div.chips.tabs.recap-periods", { role: "tablist", "aria-label": "Period" }, chips.map(([k, l]) => h("a.chip" + (k === key ? ".on" : ""), { href: "#/recap?p=" + k, role: "tab", "aria-selected": String(k === key) }, l))));
    if (!list.length) {
      page.append(emptyState("equalizer", "Nothing to recap yet", "Play music, radio or podcasts and your recap builds itself, right here on your device.", h("a.btn.primary", { href: "#/" }, "Find something to play")));
      return;
    }
    const prevPer = previousPeriod(per);
    const prevSec = prevPer ? inPeriod(all, prevPer).reduce((a, p) => a + p.sec, 0) : 0;
    const delta = prevSec > 60 ? Math.round(((r.totalSec - prevSec) / prevSec) * 100) : null;
    const music = r.tracks.filter((x) => x.t && x.t.kind !== "radio");
    const playTop = () => { const ts = music.slice(0, 50).map((x) => x.t); if (ts.length) P.setQueue(ts, 0, { keepOrder: true }); };
    const saveTop = async () => { const ts = music.slice(0, 50).map((x) => x.t); if (!ts.length) return; const p = await playlists.create(`Top songs · ${per.label}`, ts); toast("Playlist saved.", { action: "Open", onAction: () => go("#/playlist/" + p.id) }); };
    const playOne = (t) => (t.kind === "radio" && t.station ? P.setQueue([stationTrack(t.station)], 0, { keepOrder: true }) : P.setQueue([t], 0, { keepOrder: true }));
    const maxA = r.artists[0] ? r.artists[0].sec : 1;
    const totalG = r.genres.reduce((a, g) => a + g.sec, 0) || 1;
    page.append(
      h("section.recap-card.recap-hero",
        h("p.eyebrow", per.kind === "all" ? "Since you started" : per.label),
        h("div.recap-big", r.minutes.toLocaleString()), h("p.recap-sub", "minutes of listening"),
        h("div.recap-facts",
          h("span", h("strong", fmt.num(r.plays)), " plays"), h("span", h("strong", fmt.num(r.days)), " days with music"), h("span", h("strong", fmt.num(r.artists.length)), " artists"),
          delta != null ? h("span", h("strong", (delta >= 0 ? "+" : "") + delta + "%"), ` vs ${prevPer.label}`) : null)),
      r.artists.length ? h("section.recap-card",
        h("div.recap-top", artBox({ ...r.artists[0].t, title: r.artists[0].label }, "thumb.xl"), h("div.grow", h("p.eyebrow", "Top artist"), h("h2", h("a", { href: "#/artist/" + encodeURIComponent(r.artists[0].label) }, r.artists[0].label)), h("p.muted", `${hrs(r.artists[0].sec)} together · ${plural(r.artists[0].n, "play")}`))),
        h("ol.recap-bars", r.artists.slice(0, 8).map((a, i) => h("li", h("span.rank", String(i + 1)), h("div.grow", h("div.row", h("a.grow.ellipsis", { href: "#/artist/" + encodeURIComponent(a.label) }, a.label), h("span.muted.small", hrs(a.sec))), h("div.recap-bar", h("i", { style: { width: Math.max(3, (a.sec / maxA) * 100) + "%" } })))))),
        r.newArtists ? h("p.muted.small", `${plural(r.newArtists, "artist")} you hadn't played before.`) : null) : null,
      music.length ? h("section.recap-card",
        h("p.eyebrow", "Top songs"),
        h("ol.recap-songs", music.slice(0, 10).map((x, i) => h("li", h("span.rank", String(i + 1)), artBox(x.t, "thumb"),
          h("button.linkish.grow.plain.ellipsis", { type: "button", onclick: () => playOne(x.t) }, h("strong", x.label), h("span.muted", x.t.artist ? " · " + x.t.artist : "")),
          h("span.muted.small", plural(x.n, "play"))))),
        h("div.row.wrap", btn("play", "Play my top songs", playTop, "primary sm"), btn("playlistAdd", "Save as playlist", saveTop, "ghost sm"))) : null,
      r.genres.length ? h("section.recap-card",
        h("p.eyebrow", "Top genres"),
        h("div.recap-genres", r.genres.slice(0, 8).map((g) => h("div.recap-genre", h("span.grow", g.label), h("span.muted.small", Math.round((g.sec / totalG) * 100) + "%"), h("div.recap-bar", h("i", { style: { width: Math.max(3, (g.sec / r.genres[0].sec) * 100) + "%" } })))))) : null,
      h("section.recap-card.recap-clock-card",
        h("p.eyebrow", "Your listening clock"),
        h("div.recap-clock-row", clockSVG(r.hours),
          h("div.stack", h("h2", `Peak hour: ${hourLabel(r.peakHour)}`), h("p.muted", clockText(r.peakHour)), weekBars(r.weekdays)))),
      h("section.recap-card.recap-grid",
        h("div", h("p.eyebrow", "Longest streak"), h("div.recap-mid", plural(r.streak, "day")), r.currentStreak > 1 ? h("p.muted.small", `Current streak: ${plural(r.currentStreak, "day")}`) : null),
        r.bigDay ? h("div", h("p.eyebrow", "Biggest day"), h("div.recap-mid", hrs(r.bigDay.sec)), h("p.muted.small", dayText(r.bigDay.day))) : null,
        r.smartSaved > 60 ? h("div", h("p.eyebrow", "Smart speed saved"), h("div.recap-mid", hrs(r.smartSaved)), h("p.muted.small", "of silences skipped (all time)")) : null,
        r.stations[0] ? h("div", h("p.eyebrow", "Top station"), h("div.recap-mid.ellipsis", r.stations[0].label), h("p.muted.small", hrs(r.stations[0].sec))) : null,
        r.podcasts[0] ? h("div", h("p.eyebrow", "Top podcast"), h("div.recap-mid.ellipsis", r.podcasts[0].label), h("p.muted.small", hrs(r.podcasts[0].sec))) : null),
      h("section.recap-card.recap-persona", h("p.eyebrow", "Your listening personality"), h("h2", r.personality.name), h("p", r.personality.text)),
      h("section.recap-card.recap-share",
        h("p.eyebrow", "Share it"),
        h("p.muted", "Make an image of your recap to share or keep. It's drawn on this device; nothing is uploaded unless you share it yourself."),
        btn("share", "Make my recap card", async () => {
          const { recapCard, imageDialog } = await import("./cards.js");
          const c = await recapCard(r, per.kind === "all" ? "all-time" : per.label);
          imageDialog(c, "Your recap card", `FreeMusic recap - ${per.label}`, `My ${per.label} in music: ${r.minutes.toLocaleString()} minutes${r.artists[0] ? ", top artist " + r.artists[0].label : ""}.`);
        }, "primary")),
      h("p.muted.small.foot", "Worked out from your play history on this device only. ", h("a", { href: "#/history" }, "Play history")));
    if (per.kind !== "all" && !store.get("recapCelebrated." + key) && r.minutes >= 60) { store.set("recapCelebrated." + key, true); celebrate(); }
  })();
  return page;
}

function clockSVG(hours) {
  const S = 240, c = S / 2;
  const svg = (tag, attrs = {}) => { const el = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); return el; };
  const root = svg("svg", { viewBox: `0 0 ${S} ${S}`, class: "recap-clock", role: "img", "aria-label": "Listening by hour of day: " + hours.map((v, i) => v > 0 ? `${i}h ${Math.round(v / 60)} min` : "").filter(Boolean).join(", ") });
  root.append(svg("circle", { cx: c, cy: c, r: 34, class: "clock-hub" }));
  for (const w of clockWedges(hours, c, c, 38, 112)) { const p = svg("path", { d: w.d, class: "clock-wedge" + (w.value ? "" : " empty") }); const tt = svg("title"); tt.textContent = `${hourLabel(w.hour)}: ${hrs(w.value)}`; p.append(tt); root.append(p); }
  for (const [hr, x, y] of [[0, c, 14], [6, S - 10, c + 4], [12, c, S - 4], [18, 10, c + 4]]) { const t = svg("text", { x, y, class: "clock-label", "text-anchor": "middle" }); t.textContent = String(hr); root.append(t); }
  return root;
}
const clockText = (hr) => hr >= 22 || hr < 4 ? "A true night owl: your music comes alive late." : hr < 9 ? "Up early with music." : hr < 12 ? "Morning sessions are your thing." : hr < 17 ? "Afternoons sound better with you." : "Evenings are prime listening time.";
function weekBars(w) {
  const max = Math.max(1, ...w), names = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(undefined, { weekday: "narrow" }));
  return h("div.bars.recap-week", { role: "img", "aria-label": "Listening by weekday" }, w.map((v, i) => h("div.bar", { title: `${new Date(2023, 0, 1 + i).toLocaleDateString(undefined, { weekday: "long" })}: ${hrs(v)}` }, h("i", { style: { height: Math.max(2, (v / max) * 100) + "%" } }), h("span", names[i]))));
}
const dayText = (k) => new Date(Math.floor(k / 10000), Math.floor((k % 10000) / 100) - 1, k % 100).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

// Early in a month, a gentle note that last month's recap is ready (once).
export async function recapReminder() {
  const now = new Date();
  if (now.getDate() > 7) return;
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1), key = monthKey(prev);
  if (store.get("recapNoted") === key) return;
  const per = parsePeriod(key);
  const list = inPeriod(await plays(), per);
  if (list.reduce((a, p) => a + p.sec, 0) < 30 * 60) return;
  store.set("recapNoted", key);
  notify(`Your ${per.label} recap is ready`, { body: "Top artists, songs and your listening clock, made on this device.", tag: "freemusic-recap", url: location.pathname + "#/recap?p=" + key });
}
