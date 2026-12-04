// Organisation helpers (pure): sort orders, bulk-rename patterns, ratings and
// flags (Lightroom-style picks), album HTML escaping. No DOM.

export const SORTS = [
  ["taken-desc", "Date taken, newest first"], ["taken-asc", "Date taken, oldest first"], ["added-desc", "Recently added"],
  ["name", "Name"], ["size-desc", "Biggest files"], ["rating-desc", "Rating"],
];
export const isDateSort = (k) => !k || k === "taken-desc" || k === "taken-asc";
const collator = typeof Intl !== "undefined" ? new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }) : null;
export function sortItems(list, key = "taken-desc") {
  const a = list.slice();
  const by = {
    "taken-desc": (x, y) => y.taken - x.taken,
    "taken-asc": (x, y) => x.taken - y.taken,
    "added-desc": (x, y) => (y.added || 0) - (x.added || 0),
    name: (x, y) => (collator ? collator.compare(x.name || "", y.name || "") : String(x.name).localeCompare(String(y.name))),
    "size-desc": (x, y) => (y.size || 0) - (x.size || 0),
    "rating-desc": (x, y) => (y.rating || 0) - (x.rating || 0) || (y.flag === "pick") - (x.flag === "pick") || y.taken - x.taken,
  }[key] || ((x, y) => y.taken - x.taken);
  return a.sort(by);
}

/* ------------------------------------------------------------ bulk rename */

// Tokens: {name} original name without extension, {ext}, {n} counter (or {n:3} padded,
// {n:3:100} starting at 100), {date} YYYY-MM-DD, {time} HH-MM-SS, {year} {month} {day},
// {camera}, {w} {h}. The original extension is kept unless the pattern has {ext}.
export function renderName(pattern, item, index = 0) {
  const name = String(item.name || "photo");
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot + 1) : "";
  const d = new Date(item.taken || 0);
  const p2 = (n) => String(n).padStart(2, "0");
  let usedExt = false;
  let out = String(pattern || "{name}").replace(/\{(\w+)(?::(\d+))?(?::(\d+))?\}/g, (m, key, a, b) => {
    switch (key) {
      case "name": return base;
      case "ext": usedExt = true; return ext;
      case "n": { const start = b != null ? +b : 1; return String(start + index).padStart(a ? +a : 1, "0"); }
      case "date": return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
      case "time": return `${p2(d.getHours())}-${p2(d.getMinutes())}-${p2(d.getSeconds())}`;
      case "year": return String(d.getFullYear());
      case "month": return p2(d.getMonth() + 1);
      case "day": return p2(d.getDate());
      case "camera": return item.camera || "";
      case "w": return String(item.w || "");
      case "h": return String(item.h || "");
      default: return m;
    }
  });
  out = out.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/\s+/g, " ").trim().replace(/^\.+/, "");
  if (!out) out = base || "photo";
  if (!usedExt && ext) out += "." + ext;
  return out.slice(0, 200);
}

/* --------------------------------------------------------- ratings, flags */

export const clampRating = (n) => Math.max(0, Math.min(5, Math.round(+n || 0)));
// Pressing the current rating again clears it (like most photo apps).
export const nextRating = (cur, pressed) => (clampRating(pressed) === (cur || 0) ? 0 : clampRating(pressed));
export const FLAGS = [["pick", "Pick"], ["reject", "Reject"]];
export const starText = (n) => (n ? "★".repeat(n) + "☆".repeat(5 - n) : "");

/* ------------------------------------------------------------- HTML album */

export const escapeHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// A self-contained album page: photos are data: URLs, inline CSS + JS, no network.
// photos: [{ src, w, h, caption }]
export function albumHtml(title, photos, { note = "" } = {}) {
  const items = photos.map((p, i) => `<figure><a href="#p${i}" data-i="${i}"><img src="${p.src}" width="${p.w}" height="${p.h}" alt="${escapeHtml(p.caption)}" loading="lazy"></a>${p.caption ? `<figcaption>${escapeHtml(p.caption)}</figcaption>` : ""}</figure>`).join("\n");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>${escapeHtml(title)}</title>
<style>
:root{color-scheme:light dark;--bg:#fafafa;--fg:#1b1b1f;--mut:#6b6b76}@media(prefers-color-scheme:dark){:root{--bg:#111215;--fg:#ececf1;--mut:#9a9aa6}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
header{padding:28px 18px 10px;max-width:1200px;margin:auto}h1{margin:0 0 4px;font-size:28px}p{margin:0;color:var(--mut)}
main{max-width:1200px;margin:auto;padding:10px 12px 40px;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px}
figure{margin:0}figure img{width:100%;height:220px;object-fit:cover;border-radius:8px;display:block;background:#8883}
figcaption{font-size:13px;color:var(--mut);padding:4px 2px}
#lb{position:fixed;inset:0;background:#000e;display:none;align-items:center;justify-content:center;z-index:9}#lb.on{display:flex}
#lb img{max-width:96vw;max-height:86vh;object-fit:contain}#lb .cap{position:fixed;bottom:14px;left:0;right:0;text-align:center;color:#ddd;font-size:14px}
#lb button{position:fixed;top:50%;background:#0008;color:#fff;border:0;font-size:30px;width:52px;height:52px;border-radius:50%;cursor:pointer}
#lb .pv{left:10px}#lb .nx{right:10px}#lb .x{top:12px;right:12px}
footer{text-align:center;color:var(--mut);font-size:12px;padding:0 0 30px}
</style></head><body>
<header><h1>${escapeHtml(title)}</h1><p>${photos.length} photo${photos.length === 1 ? "" : "s"}${note ? " · " + escapeHtml(note) : ""}</p></header>
<main>
${items}
</main>
<div id="lb" role="dialog" aria-label="Photo"><button class="x" aria-label="Close">×</button><button class="pv" aria-label="Previous">‹</button><img alt=""><button class="nx" aria-label="Next">›</button><div class="cap"></div></div>
<footer>Made with FreePhotos. This file contains the photos themselves and works offline.</footer>
<script>
(function(){var a=[].slice.call(document.querySelectorAll("main img")),lb=document.getElementById("lb"),im=lb.querySelector("img"),cap=lb.querySelector(".cap"),i=0;
function show(n){i=(n+a.length)%a.length;im.src=a[i].src;cap.textContent=a[i].alt;lb.classList.add("on")}
function hide(){lb.classList.remove("on")}
document.querySelector("main").addEventListener("click",function(e){var t=e.target.closest("a");if(!t)return;e.preventDefault();show(+t.dataset.i)});
lb.querySelector(".x").onclick=hide;lb.querySelector(".pv").onclick=function(){show(i-1)};lb.querySelector(".nx").onclick=function(){show(i+1)};
lb.addEventListener("click",function(e){if(e.target===lb)hide()});
addEventListener("keydown",function(e){if(!lb.classList.contains("on"))return;if(e.key==="Escape")hide();if(e.key==="ArrowRight")show(i+1);if(e.key==="ArrowLeft")show(i-1)});
var x0=null;lb.addEventListener("touchstart",function(e){x0=e.touches[0].clientX},{passive:true});lb.addEventListener("touchend",function(e){if(x0==null)return;var dx=e.changedTouches[0].clientX-x0;if(Math.abs(dx)>50)show(i+(dx<0?1:-1));x0=null});
})();
</script>
</body></html>`;
}
