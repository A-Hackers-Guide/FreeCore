// Round 9: per-profile source allow-list. A profile (usually a Kids one) can
// be limited to the sources a parent picked: the watch page refuses the rest,
// search hides them and the palette leaves their commands out. Pure (no DOM),
// unit-tested in tests/v9.test.mjs.
//   profile.sources: undefined / not an array = every source; otherwise the
//   ids in ALLOW_SOURCES that stay on.

export const ALLOW_SOURCES = [
  { id: "archive", label: "Internet Archive films & cartoons" },
  { id: "nasa", label: "NASA space videos" },
  { id: "commons", label: "Wikimedia Commons" },
  { id: "peertube", label: "PeerTube" },
  { id: "loc", label: "Library of Congress" },
  { id: "channel", label: "Live TV channels" },
  { id: "local", label: "My videos (files on this device)" },
  { id: "jellyfin", label: "My media server" },
  { id: "stream", label: "Network streams and links" },
];
const IDS = new Set(ALLOW_SOURCES.map((s) => s.id));

// Only known ids survive (a restored backup can't add odd values).
export function cleanSources(list) {
  if (!Array.isArray(list)) return undefined;
  return [...new Set(list.filter((x) => typeof x === "string" && IDS.has(x)))];
}
export const isLimited = (profile) => Array.isArray(profile && profile.sources);

// Is `source` allowed for this profile? Unknown sources are refused once a
// profile is limited (a new source must be ticked on purpose).
export function sourceAllowed(profile, source) {
  if (!isLimited(profile)) return true;
  return cleanSources(profile.sources).includes(String(source));
}

// The profile editor's answer: every box ticked = no limit (undefined).
export function sourcesFromTicks(ticked = []) {
  const l = cleanSources(ticked) || [];
  return l.length === IDS.size ? undefined : l;
}

// "3 of 9 sources" / "All sources" for the profile card.
export function sourcesSummary(profile) {
  if (!isLimited(profile)) return "All sources";
  const l = cleanSources(profile.sources);
  if (!l.length) return "No sources (nothing plays)";
  if (l.length <= 2) return "Only " + l.map((id) => ALLOW_SOURCES.find((s) => s.id === id).label.split(" (")[0]).join(" and ");
  return `${l.length} of ${IDS.size} sources`;
}

// Which source a hash route belongs to ("" = none / every profile may open it).
// Used by app.js to guard whole screens, so a limited profile can't reach a
// source through a saved link, a tile or the address bar.
export function routeSource(hash = "") {
  const p = String(hash || "").replace(/^#/, "").split("?")[0];
  let m = /^\/(?:watch|item)\/([a-z]+)\//.exec(p);
  if (m) return m[1];
  if ((m = /^\/browse\/(nasa|commons|peertube|loc)(\/|$)/.exec(p))) return m[1];
  if (/^\/browse\/./.test(p) || /^\/classics(\/|$)/.test(p)) return "archive";
  if (/^\/(library|shows|show|groups)(\/|$)/.test(p)) return "local";
  if (/^\/server(\/|$)/.test(p)) return "jellyfin";
  if (/^\/stream(\/|$)/.test(p)) return "stream";
  if (/^\/live(\/|$)/.test(p)) return "channel";
  return "";
}
