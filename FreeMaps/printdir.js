// Printable directions: a plain page with the stops, totals and numbered
// steps, printed from a hidden frame (works in installed apps, no pop-up).

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Pure: the whole printable document as a string.
// opts: { title, mode, stops: [label], route: { distance, duration, steps, legs }, dist(m), dur(s), etas: [Date] }
export function directionsHTML({ title = "Directions", mode = "", stops = [], route, dist = (m) => Math.round(m) + " m", dur = (s) => Math.round(s / 60) + " min", etas = [], when = new Date() }) {
  const steps = (route && route.steps) || [];
  const stopList = stops.map((s, i) => `<li><b>${i === 0 ? "Start" : i === stops.length - 1 ? "Destination" : "Stop " + i}:</b> ${esc(s)}${i > 0 && etas[i - 1] ? ` <span class="m">(about ${esc(etas[i - 1].toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }))})</span>` : ""}</li>`).join("");
  const rows = steps.map((s, i) => `<tr><td class="n">${i + 1}</td><td>${esc(s.text)}</td><td class="d">${s.type !== "arrive" && s.distance > 0 ? esc(dist(s.distance)) : ""}</td></tr>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body{font:12pt/1.4 system-ui,sans-serif;color:#000;margin:16mm}h1{font-size:16pt;margin:0 0 4pt}.m{color:#444}
ul{padding-left:16pt}table{width:100%;border-collapse:collapse;margin-top:8pt}td{border-top:1px solid #bbb;padding:4pt 6pt;vertical-align:top}
td.n{width:2em;color:#444}td.d{white-space:nowrap;text-align:right;color:#444}footer{margin-top:12pt;font-size:9pt;color:#555}
</style></head><body><h1>${esc(title)}</h1>
<p class="m">${esc(mode)}${route ? ` · ${esc(dist(route.distance))} · ${esc(dur(route.duration))}` : ""} · printed ${esc(when.toLocaleString([], { dateStyle: "medium", timeStyle: "short" }))}</p>
<ul>${stopList}</ul><table>${rows}</table>
<footer>Route data © OpenStreetMap contributors. Check road signs: conditions may differ from the map.</footer></body></html>`;
}

export function printDirections(opts) {
  const html = directionsHTML(opts); // caller passes dist / dur formatters (units setting)
  const f = document.createElement("iframe");
  f.setAttribute("aria-hidden", "true");
  f.tabIndex = -1;
  Object.assign(f.style, { position: "fixed", width: "0", height: "0", border: "0", right: "0", bottom: "0", visibility: "hidden" });
  document.body.append(f);
  const doc = f.contentDocument;
  doc.open(); doc.write(html); doc.close();
  const go = () => {
    try { f.contentWindow.focus(); f.contentWindow.print(); } catch {}
    setTimeout(() => f.remove(), 60000);
  };
  if (doc.readyState === "complete") setTimeout(go, 50); else f.onload = go;
}
