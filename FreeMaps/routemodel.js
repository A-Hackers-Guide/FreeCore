// Route model (pure, no DOM): turns an OSRM-format route (from OSRM or from
// Valhalla's osrm output) into what directions and navigation use: one
// polyline (coords + cumulative metres) and steps that index into it.
import { cumulative, bboxOf, maneuverIcon, instruction } from "./geo.js";
import { stepClassShares } from "./routeflags.js";
import { plainText } from "./safe.js";

export function normalizeRoute(r, mode = "car") {
  const coords = [], steps = [];
  r.legs.forEach((leg, li) => {
    leg.steps.forEach((s) => {
      const g = (s.geometry && s.geometry.coordinates) || [s.maneuver.location];
      let idx;
      const last = coords[coords.length - 1];
      if (last && last[0] === g[0][0] && last[1] === g[0][1]) { idx = coords.length - 1; for (let i = 1; i < g.length; i++) coords.push(g[i]); }
      else { idx = coords.length; for (const c of g) coords.push(c); }
      const m = s.maneuver;
      const ints = s.intersections || [];
      const lanes = ints[0] && Array.isArray(ints[0].lanes) && ints[0].lanes.length > 1 ? ints[0].lanes.map((l) => ({ ind: l.indications || [], valid: !!l.valid, active: !!l.active })) : null;
      const step = {
        type: m.type, modifier: m.modifier, exit: m.exit, location: m.location, bearing_after: m.bearing_after, bearing_before: m.bearing_before,
        // Street names come from map data and are shown and spoken: plain text only.
        name: plainText(s.name, 200), ref: plainText(s.ref, 60), destinations: plainText(s.destinations, 200), rotary_name: plainText(s.rotary_name, 200),
        distance: s.distance, duration: s.duration, idx, leg: li, lanes, ferry: s.mode === "ferry",
        cls: stepClassShares(ints), // share of toll / motorway / tunnel / ferry intersections (route comparison)
      };
      const isLastLeg = li === r.legs.length - 1;
      step.text = instruction({ ...step, maneuver: m }, { stop: m.type === "arrive" && !isLastLeg ? li + 1 : 0 });
      const ic = maneuverIcon(m.type, m.modifier);
      step.icon = ic.icon; step.rot = ic.rot;
      // Later legs start with a "depart" at the stop we just announced; exits of roundabouts are covered by the entry instruction.
      step.silent = (m.type === "depart" && li > 0) || m.type === "exit roundabout" || m.type === "exit rotary";
      // Minor steps (the road just changes name, "continue straight") are listed but not announced or shown as the next turn.
      step.minor = step.silent || m.type === "new name" || m.type === "notification" ||
        ((m.type === "continue" || m.type === "use lane") && (!m.modifier || m.modifier === "straight"));
      steps.push(step);
    });
  });
  // Remove consecutive duplicate points (zero-length segments) while keeping step indices valid.
  const cum = cumulative(coords);
  return {
    mode, coords, cum, steps, distance: r.distance, duration: r.duration,
    legs: r.legs.map((l) => ({ distance: l.distance, duration: l.duration, summary: l.summary || "" })),
    summary: r.legs.map((l) => l.summary).filter(Boolean).join(", "),
    bbox: bboxOf(coords),
  };
}

