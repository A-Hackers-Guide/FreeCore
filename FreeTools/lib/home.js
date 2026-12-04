// FreeTools home page helpers (pure, unit-tested in tests/r7-home.test.mjs): "most used on this
// device", the tool of the day and the short per-category previews. Everything is computed from data
// kept on this device; nothing is sent anywhere.

// uses: { id: [opens, lastOpenedMs] }. Opens fade by half for every 30 days a tool goes unused;
// only tools opened at least twice count, so one curious tap doesn't stick around.
export function rankUses(uses, n = 8, now = Date.now()) {
  const score = ([c, at]) => c * Math.pow(0.5, Math.max(0, now - at) / (30 * 86400000));
  return Object.entries(uses || {})
    .filter(([, v]) => Array.isArray(v) && Number(v[0]) >= 2 && Number.isFinite(Number(v[1])))
    .sort((a, b) => score(b[1]) - score(a[1]) || b[1][1] - a[1][1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, Math.max(0, n)).map(([id]) => id);
}

// Local calendar day number (days since 1970-01-01 on this device's calendar).
export const dayNumber = (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);

// The same tool all day, a different one tomorrow, cycling through every tool before repeating
// (a fixed shuffle of the list stepped one place a day). `skip` ids (already favourites or used a lot)
// are passed over. `offset` gives "another one" for a shuffle button.
export function toolOfTheDay(tools, { day = dayNumber(), skip = [], offset = 0, prefer = null } = {}) {
  const list = (tools || []).filter(Boolean);
  if (!list.length) return null;
  const skipSet = new Set(skip);
  let pool = list.filter((t) => !skipSet.has(t.id));
  if (prefer) { const p = pool.filter(prefer); if (p.length >= 7) pool = p; }
  if (!pool.length) pool = list;
  // Stable order that doesn't follow the registry (so neighbours aren't suggested on neighbouring days).
  const key = (id) => { let x = 2166136261; for (let i = 0; i < id.length; i++) x = Math.imul(x ^ id.charCodeAt(i), 16777619); return x >>> 0; };
  const order = pool.slice().sort((a, b) => key(a.id) - key(b.id) || (a.id < b.id ? -1 : 1));
  const i = ((Math.floor(day) + Math.floor(offset)) % order.length + order.length) % order.length;
  return order[i];
}

// The first `n` tools of a category for the home page: the ones used most on this device first,
// then the category's usual order. Returns { shown, more } (more = how many are left out).
export function categoryPreview(catTools, used = [], n = 8) {
  const ids = new Set(catTools.map((t) => t.id));
  const first = used.filter((id) => ids.has(id)).map((id) => catTools.find((t) => t.id === id));
  const rest = catTools.filter((t) => !first.includes(t));
  const shown = [...first, ...rest].slice(0, Math.max(0, n));
  return { shown, more: Math.max(0, catTools.length - shown.length) };
}

// How many tools to preview per category on each kind of screen.
export const previewCount = (form, width = 1280) => (form === "watch" ? 3 : form === "tv" ? 6 : form === "phone" || width < 600 ? 4 : width < 1000 ? 6 : 8);
