// Rediscover old notes: "On this day" (journal entries and notes written on
// today's date in earlier months and years, like Day One / Apple Photos
// memories) and "Open a random note" (Obsidian).
import { h, dialog, toast } from "../core/core.js";
import { liveNotes, noteTitle } from "./store.js";
import { stripMarkdown } from "./md.js";
import { todayYmd, fmtDate, addMonths } from "./dates.js";
import { go, emptyState, plural } from "./ui.js";

const ymdOf = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
// Pure: notes whose journal date / creation date is the same day of the year
// in an earlier year, or the same day of the month 1, 3 or 6 months ago.
export function memoriesFor(notes, today = todayYmd()) {
  const md = today.slice(5);
  const months = [1, 3, 6].map((m) => [m, addMonths(today, -m)]);
  const out = [];
  for (const n of notes) {
    const d = n.daily || ymdOf(n.created);
    if (d >= today) continue;
    if (d.slice(5) === md) out.push({ n, d, label: plural(+today.slice(0, 4) - +d.slice(0, 4), "year") + " ago" });
    else { const hit = months.find(([, x]) => x === d); if (hit) out.push({ n, d, label: plural(hit[0], "month") + " ago" }); }
  }
  return out.sort((a, b) => b.d.localeCompare(a.d));
}

export async function onThisDay() {
  const list = memoriesFor(liveNotes().filter((n) => !n.archived));
  let close;
  const body = list.length
    ? h("div.list.memories", list.slice(0, 50).map(({ n, d, label }) => h("a.item", { href: "#/note/" + n.id, onclick: () => close && close() },
      h("div.meta", h("div.title", noteTitle(n)), h("div.sub", `${label} · ${fmtDate(d, { weekday: "short", year: "numeric", month: "short", day: "numeric" })}`),
        n.locked ? null : h("div.sub.small", stripMarkdown(n.body || "").slice(0, 140))))))
    : emptyState("history", "Nothing from this day yet", "Notes and journal entries you write today will show up here next month and next year.");
  await dialog({ title: "On this day", body, wide: true, onOpen: (b, c) => { close = c; } });
}

export function randomNote() {
  const pool = liveNotes().filter((n) => !n.archived);
  if (!pool.length) { toast("No notes yet."); return; }
  const cur = (location.hash.match(/^#\/note\/([^?]+)/) || [])[1];
  const others = pool.length > 1 ? pool.filter((n) => n.id !== cur) : pool;
  go("#/note/" + others[Math.floor(Math.random() * others.length)].id);
}
