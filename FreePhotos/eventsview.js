// Events (photos grouped by gaps in time: a party, a day out, a trip) and
// "Jump to date" for long timelines.
import { h, icon, clear, dialog, fmt, debounce, plural } from "../core/core.js";
import { store, onWhile } from "./store.js";
import { allItems, createAlbum, placeLabel } from "./library.js";
import { detectEvents, eventTitle, timelineIndex } from "./events.js";
import { thumbImg, emptyState, chipRow, go } from "./ui.js";

const GAPS = [["4", "Short (4 h)"], ["8", "Normal (8 h)"], ["24", "Trips (1 day)"]];
const coverOf = (list) => list.slice().sort((a, b) => (b.fav ? 4 : 0) + (b.rating || 0) + (b.flag === "pick" ? 3 : 0) - ((a.fav ? 4 : 0) + (a.rating || 0) + (a.flag === "pick" ? 3 : 0)))[0];

export function eventsPage() {
  const page = h("div.page.events-page");
  let shown = 60;
  const render = () => {
    const gap = +store.get("eventGap", 8);
    const evs = detectEvents(allItems(), { gapHours: gap, minItems: gap >= 24 ? 10 : 6 });
    const grid = h("div.grid.albums.events-grid");
    for (const ev of evs.slice(0, shown)) {
      const cover = coverOf(ev.items);
      const sub = [plural(ev.items.length, "item"), ev.days > 1 ? ev.days + " days" : "", ev.place ? placeLabel(ev.place) : ""].filter(Boolean).join(" · ");
      grid.append(h("a.tile.album-tile", { href: "#/album/" + encodeURIComponent("smart:event:" + ev.key), "aria-label": eventTitle(ev) + ", " + sub },
        h("span.art", cover ? thumbImg(cover) : h("span", { html: icon("calendar"), style: "display:contents" })),
        h("span.title", eventTitle(ev)), h("span.sub", sub)));
    }
    clear(page).append(
      h("div.page-head", h("h1", "Events"), h("span.muted.small", evs.length ? plural(evs.length, "event") : "")),
      h("div.row.wrap.events-gap", h("span.small.muted", "Split when nothing was taken for"), chipRow(GAPS, String(gap), (v) => { store.set("eventGap", +v); shown = 60; render(); }, "wrap")),
      h("p.small.muted", "Events are found from when photos were taken, on this device. Open one to play it as a slideshow or keep it as an album."),
      evs.length ? grid : emptyState("calendar", "No events yet", "When you take several photos close together (a party, a day out, a trip) they show up here as an event."),
      evs.length > shown ? h("div.center-text", h("button.btn.ghost", { type: "button", onclick: () => { shown += 120; render(); } }, `Show more (${fmt.num(evs.length - shown)} left)`)) : null);
  };
  render();
  onWhile(page, "library", debounce(render, 600));
  return page;
}

// Keeps an event as a normal album.
export async function saveEventAsAlbum(a) {
  const al = await createAlbum(a.name, a.items.map((i) => i.id));
  go("#/album/" + al.id);
  return al;
}

// Find the section for a "YYYY" / "YYYY-MM" key on the Photos page and scroll to it.
function scrollToKey(key, tries = 40) {
  const secs = [...document.querySelectorAll(".photos-page section.ph-group")];
  const s = secs.find((x) => (x.dataset.key || "").startsWith(key)) || (key.length === 7 ? secs.find((x) => (x.dataset.key || "") === key.slice(0, 4)) : null);
  if (!s) { if (tries > 0) setTimeout(() => scrollToKey(key, tries - 1), 60); return; }
  s.scrollIntoView({ block: "start" });
  const t = s.querySelector(".ph-tile");
  if (t) t.focus({ preventScroll: true });
}

export async function jumpToDate() {
  const idx = timelineIndex(allItems());
  if (!idx.length) return;
  const MON = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString(undefined, { month: "short" }));
  let pick = null;
  const body = h("div.stack.jump-list", idx.map((y) => h("div.jump-year",
    h("button.btn.ghost.sm.jump-y", { type: "button", onclick: (e) => { pick = String(y.year); e.currentTarget.closest(".dialog").querySelector(".btn.primary").click(); } }, h("strong", String(y.year)), h("span.muted.small", " " + fmt.num(y.count))),
    h("div.chips.wrap", y.months.slice().reverse().map((m) => h("button.chip", { type: "button", "aria-label": `${MON[m.month]} ${y.year}, ${plural(m.count, "item")}`, onclick: (e) => { pick = m.key; e.currentTarget.closest(".dialog").querySelector(".btn.primary").click(); } }, MON[m.month], h("span.muted.small", " " + m.count)))))));
  const v = await dialog({ title: "Jump to date", body, actions: [{ label: "Cancel", value: null }, { label: "Go", primary: true, value: () => pick }] });
  if (!v) return;
  const sort = store.get("sort", "taken-desc");
  if (sort !== "taken-desc" && sort !== "taken-asc") store.set("sort", "taken-desc");
  if (store.get("group", "day") === "all") store.set("group", "month");
  if (location.hash !== "#/" && location.hash !== "") go("#/");
  else window.dispatchEvent(new HashChangeEvent("hashchange"));
  setTimeout(() => scrollToKey(v), 30);
}
