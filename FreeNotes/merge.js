// Merging FreeNotes data from another device (sync file or peer-to-peer).
// Pure. Rule: per item, the newer `updated` wins; nothing is ever deleted by a
// merge (an item missing on the other side stays). Trashed state travels with
// the item, so trashing on one device and syncing trashes it on the other.

const stamp = (x) => x && (x.updated || x.created || x.t || 0);
// Which incoming records should be written locally? → { write: [...], same, older, added }
export function mergeRecords(localMap, incoming) {
  const write = [];
  let same = 0, older = 0, added = 0;
  for (const x of incoming || []) {
    if (!x || !x.id) continue;
    const cur = localMap.get(x.id);
    if (!cur) { write.push(x); added++; continue; }
    if (stamp(x) > stamp(cur)) write.push(x);
    else if (stamp(x) === stamp(cur)) same++;
    else older++;
  }
  return { write, same, older, added };
}
const byId = (arr) => new Map((arr || []).filter((x) => x && x.id).map((x) => [x.id, x]));
export function mergeById(a, b) {
  const m = byId(a);
  for (const x of b || []) { if (!x || !x.id) continue; const cur = m.get(x.id); if (!cur || stamp(x) > stamp(cur)) m.set(x.id, x); }
  return [...m.values()];
}
export const mergeSet = (a, b) => [...new Set([...(a || []), ...(b || [])])];
export function mergeLog(a, b, key = (x) => x.t + ":" + (x.id || x.taskId || "")) {
  const m = new Map();
  for (const x of [...(a || []), ...(b || [])]) if (x) m.set(key(x), x);
  return [...m.values()].sort((x, y) => (x.t || 0) - (y.t || 0));
}
export function mergeKeyed(a, b) {
  const out = { ...(a || {}) };
  for (const [k, v] of Object.entries(b || {})) if (!out[k] || stamp(v) > stamp(out[k])) out[k] = v;
  return out;
}
// How each meta key merges.
export const META_MERGE = {
  folders: mergeSet, lists: mergeSet, categories: mergeSet,
  templates: mergeById, collections: mergeById, canvases: mergeById, habits: mergeHabits, goals: mergeById, smart: mergeById, calsubs: mergeById, projects: mergeById, boards: mergeKeyed,
  moods: mergeKeyed, cards: mergeKeyed, log: (a, b) => mergeLog(a, b), pomo: (a, b) => mergeLog(a, b),
};
// Habits: merge the done-days of both sides (union), other fields from the newer one.
export function mergeHabits(a, b) {
  const m = byId(a);
  for (const x of b || []) {
    if (!x || !x.id) continue;
    const cur = m.get(x.id);
    if (!cur) { m.set(x.id, x); continue; }
    const newer = stamp(x) > stamp(cur) ? x : cur;
    m.set(x.id, { ...newer, days: { ...(cur.days || {}), ...(x.days || {}) } });
  }
  return [...m.values()];
}
export function mergeMeta(key, a, b) {
  const f = META_MERGE[key];
  if (!f) return b ?? a;
  return f(a, b);
}
