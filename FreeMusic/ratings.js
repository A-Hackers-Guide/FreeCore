// Five-star ratings (like desktop music players), kept on this device in
// localStorage "freemusic.ratings" ({ trackId: 1..5 }). Smart playlists,
// mixes and the library sort can use them.
import { h, toast } from "../core/core.js";
import { store, emit, onWhile } from "./store.js";

let cache = null;
const all = () => cache || (cache = store.get("ratings", {}));
store.on("ratings", (v) => { cache = v || {}; });
export const rating = (id) => all()[id] || 0;
export const ratingsMap = () => all();
export function setRating(t, n) {
  if (!t || !t.id) return;
  n = Math.max(0, Math.min(5, Math.round(n || 0)));
  const m = { ...all() };
  if (n) m[t.id] = n; else delete m[t.id];
  cache = m;
  store.set("ratings", m);
  emit("ratings", t.id);
}
const STAR = "★", EMPTY = "☆";
export const starText = (n) => (n ? STAR.repeat(n) + EMPTY.repeat(5 - n) : "");

// A row of 5 star buttons; tap the current rating again to clear it.
// Arrow keys change it while focused.
export function stars(t, { size = "", quiet = false } = {}) {
  const wrap = h("div.stars" + (size ? "." + size : ""), { role: "radiogroup", "aria-label": "Rating", "data-nav": "" });
  const btns = [1, 2, 3, 4, 5].map((n) => h("button.star", {
    type: "button", role: "radio", title: `${n} star${n > 1 ? "s" : ""}`, "aria-label": `${n} star${n > 1 ? "s" : ""}`,
    onclick: (e) => { e.stopPropagation(); const v = rating(t.id) === n ? 0 : n; setRating(t, v); if (!quiet) toast(v ? `Rated ${starText(v)}` : "Rating removed", { ms: 1200 }); },
  }, STAR));
  wrap.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault(); e.stopPropagation();
    const v = Math.max(0, Math.min(5, rating(t.id) + (e.key === "ArrowRight" ? 1 : -1)));
    setRating(t, v);
    (btns[Math.max(0, v - 1)] || btns[0]).focus();
  });
  const sync = () => {
    const r = rating(t.id);
    btns.forEach((b, i) => { b.classList.toggle("on", i < r); b.setAttribute("aria-checked", String(i + 1 === r)); b.tabIndex = (r ? i + 1 === r : i === 0) ? 0 : -1; });
  };
  wrap.append(...btns);
  sync();
  onWhile(wrap, "ratings", sync);
  return wrap;
}
// Menu items for the track menu: "Rate ★★★★☆".
export function rateItems(t) {
  const r = rating(t.id);
  return [1, 2, 3, 4, 5].map((n) => ({ label: STAR.repeat(n) + (r === n ? "  ✓" : ""), onclick: () => setRating(t, r === n ? 0 : n) }))
    .concat(r ? [{ label: "Remove rating", icon: "close", onclick: () => setRating(t, 0) }] : []);
}
