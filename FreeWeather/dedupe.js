// One card per hazard. Pure (unit-tested). The computed alerts are worked out
// per day, so a long cold spell used to show "Extreme cold" today AND
// tomorrow AND the day after (McMurdo did this). Cards with the same title
// are merged into the most severe one, which then names the other days; a
// computed card is dropped when an official alert already covers the same
// hazard; exact duplicates (same id) go too.

const LEVEL = { advisory: 1, warning: 2, severe: 3 };
// Hazard family from a title or id: an official "Extreme Cold Warning" and our
// "Dangerous cold" are the same thing for the reader.
const FAMILIES = [
  ["cold", /cold|wind ?chill|freez(e|ing) (warning|watch)|frostbite/i],
  ["heat", /heat|hot\b/i],
  ["frost", /frost/i],
  ["wind", /wind(?! ?chill)|gale|gust/i],
  ["snow", /snow|blizzard|winter storm/i],
  ["ice", /freezing rain|ice storm|\bice\b|icy/i],
  ["rain", /rain|flood|downpour/i],
  ["storm", /thunder|tornado|severe storm/i],
  ["fog", /fog/i],
  ["uv", /\buv\b/i],
  ["air", /air quality|smoke|dust/i],
];
export function family(a) {
  const s = `${a?.title || ""}`;
  for (const [f, re] of FAMILIES) if (re.test(s)) return f;
  return null;
}
const dayOf = (a) => a.day || null;

// Join day names: "tomorrow", "tomorrow and Sat", "tomorrow, Sat and Sun".
export function joinDays(days) {
  const d = [...new Set(days.filter(Boolean))];
  return d.length <= 1 ? d[0] || "" : d.slice(0, -1).join(", ") + " and " + d.at(-1);
}

export function dedupeAlerts(list) {
  const seen = new Set(), uniq = [];
  for (const a of list || []) { if (!a || seen.has(a.id)) continue; seen.add(a.id); uniq.push(a); }
  // Official alerts beat computed ones of the same hazard.
  const officialFam = new Set(uniq.filter((a) => a.official).map(family).filter(Boolean));
  const kept = uniq.filter((a) => a.official || a.mine || !officialFam.has(family(a)));
  // Merge computed cards: per-day ones by hazard family ("Dangerous cold"
  // today + "Extreme cold" tomorrow = one cold card), the rest by title.
  const groups = new Map(), out = [];
  for (const a of kept) {
    if (a.official || a.mine) { out.push(a); continue; }
    const k = (a.day ? family(a) || "" : "") + "|" + (a.day && family(a) ? "" : String(a.title).toLowerCase());
    const g = groups.get(k);
    if (!g) { const first = { ...a, members: [{ day: a.day, title: a.title }] }; groups.set(k, first); out.push(first); continue; }
    g.members.push({ day: a.day, title: a.title });
    const start = Math.min(g.start ?? Infinity, a.start ?? Infinity);
    if ((LEVEL[a.level] || 0) > (LEVEL[g.level] || 0)) { const members = g.members; Object.assign(g, a, { members }); }
    g.start = start;
  }
  for (const g of groups.values()) {
    const others = g.members.filter((m) => !(m.day === g.day && m.title === g.title));
    if (others.length) {
      const byTitle = new Map();
      for (const m of others) (byTitle.get(m.title) || byTitle.set(m.title, []).get(m.title)).push(m.day);
      const bits = [...byTitle].map(([t, days]) => (t === g.title ? `Also ${joinDays(days) || "later"}` : `${t} ${joinDays(days)}`.trim()));
      g.text = `${g.text} ${bits.join(". ")}.`;
      g.days = [g.day, ...others.map((m) => m.day)].filter(Boolean);
    }
    delete g.members;
  }
  return out.sort((a, b) => (a.official === b.official ? 0 : a.official ? -1 : 1) || (LEVEL[b.level] || 0) - (LEVEL[a.level] || 0) || (a.start ?? 0) - (b.start ?? 0));
}
