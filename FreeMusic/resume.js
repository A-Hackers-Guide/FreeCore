// Resume long music tracks: live concerts, DJ mixes and whole albums in one
// file (20 minutes or longer) pick up where you stopped, like podcasts do.
// Positions are kept on this device only (localStorage "freemusic.longPos",
// newest 200). Turn it off in Settings → FreeMusic.
import * as P from "./player.js";
import { store, on, isStream, isSpoken } from "./store.js";
import { resumePoint, resumeToSave } from "./playmath.js";

const KEY = "longPos", MAX = 200;
export const longResumeOn = () => store.get("longResume", true);
const all = () => store.get(KEY, {});
export function savedSpot(id) { const e = all()[id]; return e ? e.pos : 0; }
export function forgetSpot(id) { store.update(KEY, {}, (m) => { delete m[id]; return m; }); }
function remember(id, pos) {
  store.update(KEY, {}, (m) => {
    m[id] = { pos, at: Date.now() };
    const ids = Object.keys(m);
    if (ids.length > MAX) ids.sort((a, b) => m[a].at - m[b].at).slice(0, ids.length - MAX).forEach((k) => delete m[k]);
    return m;
  });
}

P.setResumeProvider((t) => (longResumeOn() && t && t.duration ? resumePoint(savedSpot(t.id), t.duration) : 0));

let last = 0;
on("time", ({ time, duration }) => {
  const t = P.player.current;
  if (!longResumeOn() || !t || isStream(t) || isSpoken(t) || t.start != null || !isFinite(duration)) return;
  const now = Date.now();
  if (now - last < 5000) return;
  last = now;
  const pos = resumeToSave(time, duration);
  if (pos != null) remember(t.id, pos);
  else if (time > duration - 60 && all()[t.id]) forgetSpot(t.id);
});
