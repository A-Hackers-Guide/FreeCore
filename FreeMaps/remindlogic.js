// Nearby reminder logic (pure, no DOM): which reminders a GPS fix triggers.
import { haversine } from "./geo.js";

export const RADII = [100, 200, 500, 1000];
export const COOLDOWN_MS = 6 * 3600e3; // a repeating reminder rests this long after it fires
export const MAX_REMINDERS = 50;

// Pure: which reminders fire for this fix. A fix less accurate than the
// radius can't trigger one (it could be a false alarm); `inside` holds the
// ids we were already inside of, so walking around inside doesn't re-fire.
export function dueReminders(list, pos, { now = Date.now(), inside = new Set(), cooldown = COOLDOWN_MS } = {}) {
  if (!pos || !isFinite(pos.lat) || !isFinite(pos.lon)) return [];
  const out = [];
  for (const r of list || []) {
    if (!r || r.off) continue;
    const d = haversine([pos.lon, pos.lat], [r.lon, r.lat]);
    const acc = pos.accuracy || 0;
    const isIn = d <= r.radius && acc <= Math.max(r.radius, 60);
    const wasIn = inside.has(r.id);
    // Leaving needs a margin, so hovering at the edge doesn't flap.
    if (!isIn && wasIn && d > r.radius * 1.3 + acc) inside.delete(r.id);
    if (!isIn) continue;
    inside.add(r.id);
    if (wasIn) continue;
    if (r.fired != null && now - r.fired < cooldown) continue;
    out.push({ ...r, dist: d });
  }
  return out;
}
