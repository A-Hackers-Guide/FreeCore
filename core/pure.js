// Side-effect-free helpers shared by core.js and suite.js. No DOM, no storage,
// so they run (and are tested) in Node: node --test tools/test-core.test.mjs

// fmt.duration: 42 -> "42 s", 600 -> "10 min", 5400 -> "1 h 30 min".
// Minutes are rounded first and then split into hours, so 3599 s is "1 h 0 min"
// (never "60 min") and 7199 s is "2 h 0 min" (never "1 h 60 min").
export function durationText(sec) {
  sec = Math.round(sec);
  if (sec < 60) return sec + " s";
  const total = Math.round(sec / 60);
  const h = Math.floor(total / 60), m = total % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}

// Which localStorage / IndexedDB / cache names belong to which Free app.
// Every app keeps its data under "free<id>" (FreeArithmetic: "freearithmetic"
// and "freemath"); the hub and suite-wide settings use "freecore".
const EXTRA = { math: ["freearithmetic", "freemath"], hub: ["freecore"] };
export function appDataPrefixes(id) {
  return EXTRA[id] || ["free" + id];
}
// "freemusic.queue" / "freemusic-files" / "freemusic-v6" -> true for app "music".
export function nameBelongsTo(name, id) {
  const n = String(name || "").toLowerCase();
  return appDataPrefixes(id).some((p) => n === p || (n.startsWith(p) && /[^a-z0-9]/.test(n[p.length])));
}
// The app id that owns a storage name, or null. `ids` = app ids to consider.
export function appOfKey(name, ids) {
  return ids.find((id) => nameBelongsTo(name, id)) || null;
}
