// Round 9: "What should I watch tonight?" and "What fits in my time?".
// Pure (no DOM, no network): the page (pages/tonight.js) fetches the searches
// these functions describe and hands the cards back. Unit-tested in
// tests/v9.test.mjs.
//
// Privacy: the searches are fixed lists below. Nothing from your own files,
// your server or your history is ever put into a search; history is only used
// on the device to leave out what you've already seen.

/* ---------------------------------------------------------- the quiz */

export const LENGTHS = {
  short: { label: "A short one", hint: "Under 25 minutes", min: 0, max: 25 * 60 },
  medium: { label: "About an hour", hint: "25 to 70 minutes", min: 20 * 60, max: 70 * 60 },
  long: { label: "A whole film", hint: "An hour or more", min: 55 * 60, max: 4 * 3600 },
};
export const MOODS = {
  laugh: { label: "Something funny", icon: "kids" },
  thrill: { label: "Mystery & suspense", icon: "movie" },
  wonder: { label: "Space & wonder", icon: "rocket" },
  cartoons: { label: "Cartoons", icon: "star" },
  classic: { label: "A classic", icon: "movie" },
  learn: { label: "Learn something", icon: "book" },
  surprise: { label: "Surprise me", icon: "shuffle" },
};
export const WHO = { me: "Just me", family: "With the family" };

// Search plans: [mood][length] -> specs tried in order until one has a pick.
// spec: { source, collection?, q?, extra?, family? } (family: fine for all ages).
const A = (collection, extra = "", family = false) => ({ source: "archive", collection, extra, family });
const N = (q) => ({ source: "nasa", q, family: true });
const C = (q, family = false) => ({ source: "commons", q, family });
const PLANS = {
  laugh: {
    short: [A("vintage_cartoons", "", true), A("short_films", "subject:comedy"), A("animationandcartoons", "", true)],
    medium: [A("classic_tv", "subject:comedy"), A("classic_tv"), A("vintage_cartoons", "", true)],
    long: [A("Comedy_Films"), A("feature_films", "subject:comedy"), A("open-film-trust", "", true)],
  },
  thrill: {
    short: [A("short_films", "subject:(mystery OR suspense)"), A("classic_tv", "subject:mystery")],
    medium: [A("classic_tv", "subject:(mystery OR detective OR crime)"), A("Film_Noir")],
    long: [A("Film_Noir"), A("SciFi_Horror"), A("feature_films", "subject:(mystery OR thriller)")],
  },
  wonder: {
    short: [N("earth from space"), N("hubble"), N("mars rover"), C("nature documentary", true)],
    medium: [N("documentary"), N("apollo"), A("FedFlix", "subject:space", true)],
    long: [A("feature_films", "subject:(space OR astronomy)"), N("documentary"), A("film_scifi")],
  },
  cartoons: {
    short: [A("vintage_cartoons", "", true), A("animationandcartoons", "", true), C("animation", true)],
    medium: [A("animationandcartoons", "", true), A("vintage_cartoons", "", true)],
    long: [A("open-film-trust", "", true), A("feature_films", "subject:animation", true), A("animationandcartoons", "", true)],
  },
  classic: {
    short: [A("silent_films"), A("short_films")],
    medium: [A("silent_films"), A("classic_tv")],
    long: [A("feature_films"), A("silenthalloffame"), A("silent_films")],
  },
  learn: {
    short: [A("educationalfilms", "", true), A("prelinger", "", true), N("science")],
    medium: [A("computerchronicles", "", true), A("FedFlix", "", true), N("lecture")],
    long: [A("culturalandacademicfilms"), A("FedFlix", "", true)],
  },
};

// A small deterministic random generator (same seed, same suggestion).
export function seededRandom(seed = 1) {
  let a = (Number(seed) >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// answers: { length, mood, who } -> [spec]. Family viewing (or a Kids
// profile) keeps only all-ages specs and falls back to cartoons / space.
// `allowed(source)` drops sources this profile can't use.
export function tonightSpecs(answers = {}, { kids = false, allowed = () => true, seed = 1 } = {}) {
  const len = LENGTHS[answers.length] ? answers.length : "long";
  let mood = MOODS[answers.mood] ? answers.mood : "surprise";
  if (mood === "surprise") { const keys = Object.keys(PLANS); mood = keys[Math.floor(seededRandom(seed)() * keys.length)]; }
  const family = kids || answers.who === "family";
  let specs = PLANS[mood][len].slice();
  if (family) {
    specs = specs.filter((s) => s.family);
    if (!specs.length) specs = [...PLANS.cartoons[len], ...PLANS.wonder.short].filter((s) => s.family);
  }
  specs = specs.filter((s) => allowed(s.source));
  return { mood, length: len, family, specs };
}

// Picks one card. Leaves out what you've watched, disliked, or skipped in this
// session, and what clearly doesn't fit the time (unknown lengths are fine,
// but a card with a known, fitting length wins when there are enough).
export function pickTonight(cards = [], { length = "long", exclude = new Set(), seed = 1, pool = 30 } = {}) {
  const L = LENGTHS[length] || LENGTHS.long;
  const ok = cards.filter((c) => c && c.source && c.id && !exclude.has(`${c.source}:${c.id}`));
  const fits = (c) => c.runtime > 0 && c.runtime >= L.min && c.runtime <= L.max;
  const unknown = (c) => !(c.runtime > 0);
  const known = ok.filter(fits);
  const list = (known.length >= 3 ? known : [...known, ...ok.filter(unknown)]).slice(0, pool);
  if (!list.length) return null;
  return list[Math.floor(seededRandom(seed)() * list.length)];
}

// The key set pickTonight() should leave out: watched, thumbs-down, skipped.
export function tonightExclude({ watched = {}, ratings = {}, skipped = [] } = {}) {
  const out = new Set();
  for (const k of Object.keys(watched || {})) out.add(k.split("#")[0]);
  for (const [k, v] of Object.entries(ratings || {})) if (v < 0) out.add(k);
  for (const k of skipped || []) out.add(k);
  return out;
}

/* ------------------------------------------------- what fits my time */

// Minutes from `now` until the next hh:mm (bedtime). "" / invalid -> 0.
export function minutesUntil(hhmm, now = new Date()) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || "").trim());
  if (!m || +m[1] > 23 || +m[2] > 59) return 0;
  const t = new Date(now.getTime());
  t.setHours(+m[1], +m[2], 0, 0);
  if (t <= now) t.setDate(t.getDate() + 1);
  return Math.round((t - now) / 60000);
}

// Things with a known length that you could watch now:
//   in progress (what's left), Watch later and unwatched videos of your own.
// -> [{ key, source, id, ep, title, sub, sec, prio, why, href }]
export function fitCandidates({ resume = [], later = [], localRecs = [], watched = {}, allowed = () => true, now = Date.now() } = {}) {
  const out = new Map();
  const add = (c) => { if (c.sec > 30 && allowed(c.source) && !out.has(c.key)) out.set(c.key, c); };
  for (const r of resume) {
    if (!r || !r.key || !(r.dur > 0) || !(r.pos > 0) || !r.source) continue;
    const left = Math.max(0, r.dur - r.pos);
    if (now - (r.at || 0) > 120 * 86400000) continue; // started long ago: not "tonight"
    add({ key: r.key, source: r.source, id: r.id, ep: r.key.includes("#") ? r.key.split("#").slice(1).join("#") : "", title: r.title || "Video", sub: r.sub || "", sec: left, prio: 3, why: "Finish it" });
  }
  const byId = new Map(localRecs.map((r) => [r.id, r]));
  for (const l of later) {
    if (!l || !l.source || !l.id) continue;
    const key = `${l.source}:${l.id}`;
    if (watched[key]) continue;
    const rec = l.source === "local" ? byId.get(l.id) : null;
    const sec = rec ? rec.duration : (l.runtime || l.dur || 0);
    add({ key, source: l.source, id: l.id, ep: "", title: l.title || "Video", sub: l.sub || "", sec, prio: 2, why: "Watch later" });
  }
  const fresh = localRecs.filter((r) => r && r.id && r.duration > 0 && !watched["local:" + r.id]).sort((a, b) => (b.added || 0) - (a.added || 0)).slice(0, 150);
  for (const r of fresh) add({ key: "local:" + r.id, source: "local", id: r.id, ep: "", title: r.title || r.name || "Video", sub: r.folder || "My videos", sec: r.duration, prio: 1, why: "Not watched yet" });
  return [...out.values()];
}

// Fills `budgetSec` as fully as possible (0/1 knapsack in whole minutes),
// nudged towards finishing things you started and your Watch later list.
// -> { items (in progress first), total, left }
export function fitToTime(items = [], budgetSec = 0, { max = 150 } = {}) {
  const W = Math.min(24 * 60, Math.floor(budgetSec / 60));
  const list = items.filter((x) => x && x.sec > 0 && Math.ceil(x.sec / 60) <= W).slice(0, max);
  if (!W || !list.length) return { items: [], total: 0, left: Math.max(0, budgetSec) };
  const w = list.map((x) => Math.max(1, Math.ceil(x.sec / 60)));
  const val = list.map((x, i) => w[i] * 10 + (x.prio || 0) * 4);
  const best = new Float64Array(W + 1);
  const take = list.map(() => new Uint8Array(W + 1));
  for (let i = 0; i < list.length; i++) {
    for (let c = W; c >= w[i]; c--) {
      const v = best[c - w[i]] + val[i];
      if (v > best[c]) { best[c] = v; take[i][c] = 1; }
    }
  }
  const picked = [];
  let c = W;
  for (let i = list.length - 1; i >= 0; i--) if (take[i][c]) { picked.push(i); c -= w[i]; }
  const out = picked.map((i) => list[i]).sort((a, b) => (b.prio || 0) - (a.prio || 0) || a.sec - b.sec);
  const total = out.reduce((s, x) => s + x.sec, 0);
  return { items: out, total, left: Math.max(0, budgetSec - total) };
}
