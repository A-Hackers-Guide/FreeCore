// Trail grades from OpenStreetMap tags: the SAC hiking scale (sac_scale,
// T1–T6), the mountain-bike scale (mtb:scale, 0–6) and trail_visibility.
// Pure functions (no DOM), used by the trail difficulty overlay and place
// sheets; unit-tested in node.

export const SAC = [
  ["hiking", "T1", "Hiking", "Well-made path, flat or gently sloping. Trainers are fine."],
  ["mountain_hiking", "T2", "Mountain hiking", "Continuous path, steep in places, some fall risk. Hiking boots recommended."],
  ["demanding_mountain_hiking", "T3", "Demanding mountain hiking", "Path not always visible, exposed spots with ropes or chains. Sure-footedness needed."],
  ["alpine_hiking", "T4", "Alpine hiking", "Often no path, hands needed in places, exposed terrain. Alpine experience needed."],
  ["demanding_alpine_hiking", "T5", "Demanding alpine hiking", "Mostly pathless, easy climbing, may cross snowfields. Mountaineering experience needed."],
  ["difficult_alpine_hiking", "T6", "Difficult alpine hiking", "Pathless, climbing up to grade II, glaciers. Experts only."],
];
export const MTB = [
  "Easy: gravel or firm ground, no obstacles.",
  "Small obstacles like roots and loose stones; basic bike handling.",
  "Bigger roots, rocks and steps, loose ground; good technique needed.",
  "Blocky, steep switchbacks and drops; for experienced riders.",
  "Very steep and technical, big drops; experts only.",
  "Extremely technical, very exposed; for very few riders.",
  "Not rideable for practically anyone.",
];
export const GRADE_COLORS = ["#2e9e44", "#d9b200", "#f07c00", "#d7263d", "#8e2fb8", "#1d1d1d", "#1d1d1d"];

// sac_scale value → { grade 1..6, code "T3", label, desc, color } or null.
export function sacInfo(v) {
  if (!v) return null;
  const s = String(v).trim().toLowerCase().split(/[;,]/)[0];
  let i = SAC.findIndex((r) => r[0] === s);
  if (i < 0) { const m = /^t\s*([1-6])$/.exec(s); if (m) i = +m[1] - 1; }
  if (i < 0) return null;
  const [, code, label, desc] = SAC[i];
  return { grade: i + 1, code, label, desc, color: GRADE_COLORS[i] };
}
// mtb:scale value ("2", "2+", "3-") → { grade 0..6, code "S2", label, desc, color } or null.
export function mtbInfo(v) {
  if (v == null || v === "") return null;
  const m = /^\s*([0-6])\s*([+-])?/.exec(String(v));
  if (!m) return null;
  const g = +m[1];
  return { grade: g, code: "S" + g + (m[2] || ""), label: "MTB scale " + g + (m[2] || ""), desc: MTB[g], color: GRADE_COLORS[g] };
}
const VIS = { excellent: 0, good: 0, intermediate: 1, bad: 2, horrible: 3, no: 3 };
const VIS_TEXT = ["Easy to follow", "Visible but faint in places", "Hard to see; map and orientation skills needed", "Often no visible path; good navigation skills needed"];
export function visibilityInfo(v) {
  if (!v || !(v in VIS)) return null;
  return { level: VIS[v], text: VIS_TEXT[VIS[v]] };
}

// How to draw a way: { color, width, dash, info } or null when it has no grade for this scale.
export function trailStyle(tags, scale = "hike") {
  const t = tags || {};
  const info = scale === "mtb" ? mtbInfo(t["mtb:scale"]) : sacInfo(t.sac_scale);
  if (!info) return null;
  const vis = visibilityInfo(t.trail_visibility);
  return { color: info.color, width: 3.5, dash: vis && vis.level >= 2 ? [6, 5] : null, info };
}

// Facts for a place sheet / info dialog: [[label, text], ...].
export function trailFacts(tags) {
  const t = tags || {}, out = [];
  const s = sacInfo(t.sac_scale);
  if (s) out.push(["Hiking grade", `${s.code} ${s.label}. ${s.desc}`]);
  const m = mtbInfo(t["mtb:scale"]);
  if (m) out.push(["Mountain bike", `${m.code}. ${m.desc}`]);
  const up = mtbInfo(t["mtb:scale:uphill"]);
  if (up) out.push(["MTB uphill", `${up.code.replace("S", "")} of 5`]);
  const v = visibilityInfo(t.trail_visibility);
  if (v) out.push(["Trail visibility", v.text]);
  if (t.surface) out.push(["Surface", t.surface.replace(/_/g, " ")]);
  if (t.smoothness && /^(bad|very_bad|horrible|very_horrible|impassable)$/.test(t.smoothness)) out.push(["Smoothness", t.smoothness.replace(/_/g, " ")]);
  if (t.incline && /%|up|down/.test(t.incline)) out.push(["Incline", t.incline]);
  return out;
}

