// Compass & bearing ("point me there", like Gaia GPS / Organic Maps): a live
// compass dial with an arrow to any place, distance, bearing, sun and moon
// directions, GPS altitude and the terrain height under you. Plus the
// coordinate converter (decimal, DMS, DDM, UTM, MGRS, Plus Code, geohash,
// Maidenhead) that reads any of those formats. Both work offline.
import { h, clear, toast, fmt, device, menu } from "../core/core.js";
import * as data from "./data.js";
import { Loc } from "./location.js";
import { haversine, bearing, compassName, angleDiff, formatLatLon } from "./geo.js";
import { allFormats, parseAnyCoord } from "./coords.js";
import { sunPosition, moonPosition } from "./sky.js";
import { elevationAt } from "./terrain.js";
import { app, ico, ibtn, header, copyText, distText, eleText, pinMarker } from "./ui.js";
import { latLon, text } from "./safe.js";
import { pickPlaceDialog } from "./saved.js";

/* ------------------------------------------------ compass */

const DIAL = (() => {
  const ticks = [];
  for (let a = 0; a < 360; a += 5) {
    const long = a % 30 === 0, r1 = long ? 78 : a % 15 === 0 ? 83 : 86;
    const x1 = 100 + r1 * Math.sin(a * Math.PI / 180), y1 = 100 - r1 * Math.cos(a * Math.PI / 180);
    const x2 = 100 + 92 * Math.sin(a * Math.PI / 180), y2 = 100 - 92 * Math.cos(a * Math.PI / 180);
    ticks.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="currentColor" stroke-width="${long ? 2 : 1}" opacity="${long ? 0.9 : 0.5}"/>`);
  }
  const labels = [["N", 0], ["E", 90], ["S", 180], ["W", 270]].map(([t, a]) => {
    const x = 100 + 64 * Math.sin(a * Math.PI / 180), y = 100 - 64 * Math.cos(a * Math.PI / 180) + 6;
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-size="17" font-weight="700" fill="${t === "N" ? "#e0405e" : "currentColor"}">${t}</text>`;
  }).join("");
  const nums = [30, 60, 120, 150, 210, 240, 300, 330].map((a) => {
    const x = 100 + 66 * Math.sin(a * Math.PI / 180), y = 100 - 66 * Math.cos(a * Math.PI / 180) + 4;
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-size="10" fill="currentColor" opacity=".7">${a}</text>`;
  }).join("");
  return ticks.join("") + labels + nums;
})();

export function compassView(params, query, isCurrent) {
  app.view("compass", "full");
  const tll = latLon(query.lat, query.lon); // a link's coordinates: finite and on Earth
  const target = tll ? { ...tll, name: text(query.name, 200) || formatLatLon(tll.lat, tll.lon) } : null;
  if (target) app.addViewMarker({ lon: target.lon, lat: target.lat, el: pinMarker("flag", { title: target.name, color: "#e0405e" }), z: 5 });
  const svgNode = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svgNode.setAttribute("viewBox", "0 0 200 200"); svgNode.setAttribute("class", "fm-dial"); svgNode.setAttribute("role", "img"); svgNode.setAttribute("aria-label", "Compass dial");
  svgNode.innerHTML = `<circle cx="100" cy="100" r="96" fill="var(--panel)" stroke="var(--line)" stroke-width="2"/>
    <g class="fm-rose">${DIAL}</g><g class="fm-sunmk"></g><g class="fm-moonmk"></g>
    <g class="fm-target"><path d="M100 22 L111 52 L100 46 L89 52 Z" fill="var(--accent)"/><line x1="100" y1="46" x2="100" y2="100" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/></g>
    <path d="M100 4 L106 16 L94 16 Z" fill="currentColor"/>`;
  const parts = { rose: svgNode.querySelector(".fm-rose"), sun: svgNode.querySelector(".fm-sunmk"), moon: svgNode.querySelector(".fm-moonmk"), arrow: svgNode.querySelector(".fm-target") };
  // Not live: it changes with every compass reading (a screen reader would never stop talking).
  const big = h("div.fm-cbig"), sub = h("div.fm-csub.muted"), headingEl = h("div.fm-chead");
  const facts = h("div.fm-stats.fm-cfacts");
  const warn = h("p.small.muted.fm-cwarn", { hidden: true });
  parts.arrow.style.display = target ? "" : "none";

  let terrainEle = null, terrainAt = null, lastSpoken = 0;
  const marker = (g, az, cls, label) => {
    const x = 100 + 92 * Math.sin(az * Math.PI / 180), y = 100 - 92 * Math.cos(az * Math.PI / 180);
    g.innerHTML = `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" class="${cls}"/><title>${label}</title>`;
  };
  const render = () => {
    if (!isCurrent()) return;
    const p = Loc.last;
    const heading = Loc.compass != null ? Loc.compass : p && p.speed > 1 && p.heading != null ? p.heading : null;
    const rot = heading != null ? -heading : 0;
    parts.rose.setAttribute("transform", `rotate(${rot} 100 100)`);
    headingEl.textContent = heading != null ? `Facing ${Math.round(heading)}° ${compassName(heading)}` : "Compass not available: north is up";
    warn.hidden = heading != null;
    if (p) {
      const now = new Date();
      const sp = sunPosition(now, p.lat, p.lon), mp = moonPosition(now, p.lat, p.lon);
      parts.sun.setAttribute("transform", `rotate(${rot} 100 100)`); parts.moon.setAttribute("transform", `rotate(${rot} 100 100)`);
      marker(parts.sun, sp.azimuth, sp.altitude > 0 ? "sun up" : "sun down", `Sun ${Math.round(sp.azimuth)}°, ${Math.round(sp.altitude)}° ${sp.altitude > 0 ? "up" : "below the horizon"}`);
      if (mp && isFinite(mp.azimuth)) marker(parts.moon, mp.azimuth, mp.altitude > 0 ? "moon up" : "moon down", `Moon ${Math.round(mp.azimuth)}°`);
    }
    clear(facts);
    const stat = (k, v) => facts.append(h("div.fm-stat", h("span", k), h("b", v)));
    if (target && p) {
      const d = haversine([p.lon, p.lat], [target.lon, target.lat]);
      const b = bearing([p.lon, p.lat], [target.lon, target.lat]);
      parts.arrow.setAttribute("transform", `rotate(${(heading != null ? angleDiff(heading, b) : b)} 100 100)`);
      big.textContent = distText(d);
      sub.textContent = `to ${target.name} · ${Math.round(b)}° ${compassName(b)}`;
      if (heading != null && Math.abs(angleDiff(heading, b)) < 8 && Date.now() - lastSpoken > 4000 && device.touch) { navigator.vibrate && navigator.vibrate(20); lastSpoken = Date.now(); }
    } else if (target) { big.textContent = "–"; sub.textContent = "Waiting for your location…"; }
    else { big.textContent = heading != null ? Math.round(heading) + "°" : "N"; sub.textContent = p ? formatLatLon(p.lat, p.lon) : "Waiting for your location…"; }
    if (p) {
      if (p.altitude != null && isFinite(p.altitude)) stat("GPS altitude", eleText(p.altitude));
      if (terrainEle != null) stat("Ground height", eleText(terrainEle));
      stat("Accuracy", "± " + distText(p.accuracy || 0));
      if (p.speed != null && p.speed > 0.3) stat("Speed", fmt.speed(p.speed));
      if (!terrainAt || haversine(terrainAt, [p.lon, p.lat]) > 60) {
        terrainAt = [p.lon, p.lat];
        elevationAt(p.lon, p.lat, 14).then((e) => { if (e != null) { terrainEle = e; render(); } }).catch(() => {});
      }
    }
  };
  const offs = [Loc.on("position", render), Loc.on("compass", render)];
  app.onLeave(() => offs.forEach((f) => f()));
  const tick = setInterval(render, 30000);
  app.onLeave(() => clearInterval(tick));
  app.locate({ quiet: true }).then(render).catch(() => { sub.textContent = "Location is off. Turn it on to see distance and bearing."; });
  Loc.enableCompass().then((ok) => { if (!ok) render(); });
  warn.textContent = "Your device didn't share a compass heading, so the dial shows north at the top. On phones, tap Calibrate or move in a figure of eight.";

  const go = (pl) => pl && app.replace(`/compass?lat=${(+pl.lat).toFixed(6)}&lon=${(+pl.lon).toFixed(6)}&name=${encodeURIComponent(pl.name || "")}`);
  const chooseTarget = async (e) => {
    const car = app.parking && app.parking();
    const places = (await data.getPlaces()).slice(0, 10);
    menu(e, [
      car ? { label: "Your parked car", icon: "parking", onclick: () => go({ ...car, name: "Your parked car" }) } : null,
      ...places.map((p) => ({ label: p.kind === "home" ? "Home" : p.kind === "work" ? "Work" : p.name, icon: p.kind || "bookmark", onclick: () => go({ ...p, name: p.kind === "home" ? "Home" : p.kind === "work" ? "Work" : p.name }) })),
      { label: "Map centre", icon: "myLocation", onclick: () => { const [lon, lat] = app.map.getCenter(); go({ lat, lon, name: "Map centre" }); } },
      { label: "Search for a place…", icon: "search", onclick: async () => go(await pickPlaceDialog("Point the arrow to…")) },
    ]);
  };
  const node = h("div.fm-compassview",
    header(target ? "Point me there" : "Compass", { onClose: app.back, actions: [ibtn("flag", "Choose a place to point to", chooseTarget)] }),
    h("div.fm-dialwrap", svgNode),
    headingEl, big, sub, facts, warn,
    h("div.fm-actions",
      h("button.btn", { type: "button", onclick: chooseTarget }, ico("flag"), h("span", target ? "Change place" : "Point to a place")),
      Loc.compassOn || typeof DeviceOrientationEvent === "undefined" ? null : h("button.btn", { type: "button", onclick: () => Loc.enableCompass().then((ok) => toast(ok ? "Compass on" : "No compass on this device")) }, ico("compass"), h("span", "Calibrate")),
      h("button.btn", { type: "button", onclick: () => { const p = Loc.last; if (p) app.go(`/coords?lat=${p.lat.toFixed(6)}&lon=${p.lon.toFixed(6)}`); else app.go("/coords"); } }, ico("coords"), h("span", "Coordinates"))),
    h("p.muted.small", "Sun ", h("span.fm-sunkey"), " and moon ", h("span.fm-moonkey"), " show where they are in the sky. Ground height comes from free terrain data and works offline in saved areas."));
  render();
  return node;
}

/* ------------------------------------------------ coordinate converter */

export function coordsView(params, query, isCurrent) {
  app.view("coords", "half");
  const input = h("input.input.mono", { type: "text", placeholder: "Paste or type any coordinates", "aria-label": "Coordinates in any format", autocomplete: "off", spellcheck: false });
  const out = h("div.fm-coords");
  const status = h("div.small.muted", "Decimal, DMS, DDM, UTM, MGRS / USNG, Plus Code, geohash or Maidenhead.");
  let cur = null, mk = null;
  const show = (ll, fmtName) => {
    cur = ll;
    clear(out).append(...allFormats(ll.lat, ll.lon).map(([k, v]) => h("div.fm-coordrow", h("span.muted.small", k), h("span.mono.grow", v), ibtn("copy", "Copy " + k, () => copyText(v, k + " copied"), "sm"))));
    status.textContent = fmtName ? `Read as ${fmtName}.` : "";
    mk && mk.remove();
    mk = app.map.addMarker({ lon: ll.lon, lat: ll.lat, el: pinMarker("coords", { title: "Converted point" }), z: 5 });
    if (!app.inView(ll.lon, ll.lat)) app.focus(ll.lon, ll.lat, Math.max(app.map.zoom, 14));
  };
  app.onLeave(() => mk && mk.remove());
  input.addEventListener("input", () => {
    const r = parseAnyCoord(input.value, app.map.getCenter());
    if (r) show(r, r.format);
    else if (input.value.trim()) status.textContent = "Not recognised yet. Examples: 48.8582, 2.2945 · 48°51′29″N 2°17′40″E · 31U DQ 48251 11935 · 8FW4V75V+8Q";
  });
  // Tap the map to convert that point.
  app.onMapClick = (e) => { const [lon, lat] = e.lngLat; input.value = formatLatLon(lat, lon, 6); show({ lat, lon }, "map point"); return true; };
  app.onMapEnter = (lon, lat) => { input.value = formatLatLon(lat, lon, 6); show({ lat, lon }, "map point"); return true; };
  app.onLeave(() => { app.onMapEnter = null; });
  const start = latLon(query.lat, query.lon) || (() => { const [lon, lat] = app.map.getCenter(); return { lat, lon }; })();
  const node = h("div.fm-coordsview",
    header("Coordinates", { onClose: app.back, sub: "Convert between formats · tap the map to pick a point" }),
    input, status, out,
    h("div.fm-actions",
      h("button.btn.primary", { type: "button", onclick: () => cur && app.openPlace({ id: `pt:${cur.lat.toFixed(6)},${cur.lon.toFixed(6)}`, name: "Dropped pin", lat: cur.lat, lon: cur.lon, pin: true, icon: "place", tags: {} }) }, ico("place"), h("span", "Open this point")),
      h("button.btn", { type: "button", onclick: () => cur && app.go(`/compass?lat=${cur.lat.toFixed(6)}&lon=${cur.lon.toFixed(6)}&name=${encodeURIComponent(formatLatLon(cur.lat, cur.lon))}`) }, ico("compass"), h("span", "Point me there")),
      h("button.btn", { type: "button", onclick: async () => { try { const p = await app.locate(); input.value = formatLatLon(p.lat, p.lon, 6); show({ lat: p.lat, lon: p.lon }, "your location"); } catch {} } }, ico("myLocation"), h("span", "My location"))),
    h("p.muted.small", "All open standards. Plus Codes are Open Location Codes (Apache 2.0). UTM and MGRS use WGS84; polar regions (UPS) aren't supported."));
  input.value = formatLatLon(start.lat, start.lon, 6);
  show(start, null);
  status.textContent = query.lat ? "" : "Showing the map centre.";
  setTimeout(() => { if (!device.touch) input.focus(); }, 50);
  return node;
}
