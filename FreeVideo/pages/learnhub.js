// Learn (Kanopy / Nebula style): documentaries, university courses and
// lectures from openly licensed collections, plus a weekly watch goal.
import { h, promptDialog, toast } from "../../core/core.js";
import { S, isKids, archiveSearch, nasaSearch } from "../ctx.js";
import { TOPICS as NASA_TOPICS } from "../sources/nasa.js";
import { shelf, pageHead, vi } from "../ui.js";

// Every collection checked on archive.org (December 2026): searchable with
// CORS, playable MP4s, public domain or Creative Commons.
export const LEARN_SHELVES = [
  { id: "mit_ocw", title: "University courses · MIT OpenCourseWare", desc: "Full lecture series (CC BY-NC-SA)", collection: "mit_ocw" },
  { id: "ucberkeley-webcast", title: "UC Berkeley lectures", desc: "Recorded classes from UC Berkeley (CC BY-NC-ND)", collection: "ucberkeley-webcast" },
  { id: "docs", title: "Documentaries", desc: "Public-domain documentaries", collection: "feature_films", query: "subject:(documentary)" },
  { id: "nasa", title: "NASA films", desc: "Science and space films from NASA", collection: "nasa" },
  { id: "nationalfilmpreservationfoundation", title: "Film history · National Film Preservation Foundation", desc: "Restored American films", collection: "nationalfilmpreservationfoundation" },
  { id: "computerchronicles", title: "Computer Chronicles", desc: "Twenty years of computing history", collection: "computerchronicles" },
  { id: "educationalfilms", title: "Classroom films", desc: "Educational films of the 20th century", collection: "educationalfilms" },
];
export const learnTitle = (id) => (LEARN_SHELVES.find((x) => x.collection === id) || {}).title || "";

// The weekly goal card (also used on the stats page).
export function goalCard() {
  const box = h("div.card.goal-card");
  const draw = () => {
    const g = S.goal.get();
    const p = S.goal.progress();
    const hm = (sec) => { const m = Math.round(sec / 60); return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60) + " min"; };
    const max = Math.max(1, ...p.days.map((d) => d.sec), p.goalSec / 7);
    box.replaceChildren(
      h("div.row", h("div.grow", h("strong", g.weeklyMin ? (p.done ? "Weekly goal reached!" : "Weekly goal") : "Set a weekly goal"),
        h("div.muted.small", g.weeklyMin ? `${hm(p.sec)} of ${hm(p.goalSec)} this week` : "Learning habit: aim for a number of minutes each week.")),
        h("button.btn.ghost.sm", { type: "button", onclick: async () => {
          const v = await promptDialog("Weekly goal", { label: "Minutes per week (0 = no goal)", type: "number", value: String(g.weeklyMin || 120), okLabel: "Save" });
          if (v == null) return;
          S.goal.set({ weeklyMin: +v || 0 });
          toast(+v ? `Goal: ${+v} minutes a week` : "Goal removed");
          draw();
        } }, g.weeklyMin ? "Change" : "Set goal")),
      g.weeklyMin ? h("div.meter", { role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.round(p.pct * 100)) }, h("i", { style: { width: p.pct * 100 + "%" } })) : null,
      g.weeklyMin ? h("div.goal-days", p.days.map((d) => h("div.goal-day" + (d.future ? ".future" : ""), { title: `${d.day}: ${hm(d.sec)}` },
        h("i", { style: { height: Math.max(3, (d.sec / max) * 100) + "%" } }), h("span", new Date(d.day + "T12:00").toLocaleDateString(undefined, { weekday: "narrow" }))))) : null);
  };
  draw();
  return box;
}

export function learnPage() {
  const kids = isKids();
  const root = h("div.page.learn-page",
    pageHead("Learn"),
    h("p.muted", kids ? "Space and science films from NASA." : "Documentaries, full university courses and talks, all free and openly licensed. Set a weekly goal to make it a habit."),
    goalCard());
  const W = "220px";
  if (kids) {
    for (const t of NASA_TOPICS.slice(0, 6)) root.append(shelf({ title: "NASA: " + t.title, href: `#/browse/nasa/${t.id}`, load: () => nasaSearch({ q: t.q, pageSize: 18 }), tileW: W }));
    return root;
  }
  for (const s of LEARN_SHELVES) {
    root.append(shelf({ title: s.title, href: !s.query ? `#/browse/${encodeURIComponent(s.collection)}` : "#/search?q=documentary&src=archive",
      load: () => archiveSearch({ collection: s.collection, extra: s.query || "", rows: 18 }), tileW: W }));
  }
  root.append(h("p.muted.small.credits", "Courses from MIT OpenCourseWare and UC Berkeley are shared by those universities under Creative Commons licences and hosted by the Internet Archive. FreeVideo isn't affiliated with them."));
  return root;
}
