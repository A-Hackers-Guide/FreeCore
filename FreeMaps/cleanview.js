// Clean mode helpers for FreeMaps (display only; never applied to stored data).
// adultMeta(p) turns an OSM-style place into the metadata core/clean.js isAdult() understands.
import { isAdult, hideAdult } from "../core/clean.js";

const ADULT_AMENITY = new Set(["stripclub", "brothel", "swingerclub"]);

export function adultMeta(p) {
  const t = (p && p.tags) || {};
  if (!t || typeof t !== "object") return {};
  const adult = t.adult === "yes" || t.adult === true || t.shop === "erotic" || t.shop === "erotica" || ADULT_AMENITY.has(t.amenity) || t.nsfw === "yes" || t.explicit === "yes";
  return adult ? { adult: true } : {};
}

// Result lists only (search, suggestions, nearby/category): a place opened by link or from saved places is never filtered.
export const hideAdultPlaces = (list) => hideAdult(list, adultMeta);
export { isAdult };
