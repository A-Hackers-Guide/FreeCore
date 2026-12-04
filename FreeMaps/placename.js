// Names and subtitles for places (pure, no DOM).
// Many OSM objects (viewpoints, benches, toilets, peaks...) have no name.
// They used to show the type twice ("Viewpoint · Viewpoint"); these helpers
// pick the best available label and only repeat the type when it adds
// something.

// Tag keys that say what a thing is, most specific first.
export const KIND_KEYS = ["amenity", "shop", "tourism", "leisure", "healthcare", "historic", "emergency", "natural", "man_made", "railway", "public_transport", "aeroway", "office", "craft", "sport", "highway", "building"];

// The best human label from OSM tags, or "" when there's none.
export function nameFromTags(t, lang) {
  if (!t) return "";
  const l = (lang || (typeof navigator !== "undefined" && navigator.language) || "en").slice(0, 2).toLowerCase();
  return t[`name:${l}`] || t.name || t.brand || t.official_name || t.loc_name || t.alt_name || t.short_name ||
    (t.ref && (t.railway || t.public_transport || t.highway === "bus_stop") ? t.ref : "") || t.operator || "";
}

// Which tag key describes the thing.
export const kindKey = (t) => KIND_KEYS.find((k) => t && t[k] && t[k] !== "no") || "amenity";

// The type to show under a place's name: "" when it would just repeat the name.
export function distinctType(p) {
  const type = (p && p.type) || "";
  if (!type) return "";
  const name = String((p && p.name) || "").trim().toLowerCase();
  const tl = type.trim().toLowerCase();
  if (name === tl || name === "unnamed " + tl) return "";
  return type;
}

// Subtitle parts for a list row: address, else a distinct type, else a hint for unnamed places.
export function placeSub(p) {
  if (p && p.address) return p.address;
  const t = distinctType(p);
  if (t) return t;
  return p && p.unnamed ? "No name on the map" : "";
}
