// Emergency screen (#/sos): the local emergency numbers (static table, works
// with no data signal), where you are in every format a dispatcher might ask
// for, the address, and the nearest hospital, police, fire station,
// defibrillator and pharmacy from OpenStreetMap. The last result is kept on
// this device so the screen still helps when the connection drops.
// FreeMaps never calls or messages anyone by itself.
import { h, clear, toast, fmt, keepAwake, sendToMessenger, shareOrCopy } from "../core/core.js";
import * as api from "./api.js";
import { haversine, bearing, compassName, formatLatLon } from "./geo.js";
import { allFormats } from "./coords.js";
import { emergencyNumbers, numberButtons, spokenCoords, digitsAloud, groupNearest } from "./emergency.js";
import { Loc } from "./location.js";
import { Voice } from "./nav.js";
import { app, ico, ibtn, header, copyText, distText, poiMarker } from "./ui.js";

const KIND_UI = {
  hospital: { label: "Hospital", icon: "hospital", color: "#d7263d" },
  police: { label: "Police", icon: "shield", color: "#2f6fed" },
  fire: { label: "Fire station", icon: "fire", color: "#f06a00" },
  aed: { label: "Defibrillator (AED)", icon: "heart", color: "#1f9d6b" },
  pharmacy: { label: "Pharmacy", icon: "pharmacy", color: "#1f9d6b" },
};

const fresh = (p, ms) => p && (Date.now() - p.timestamp < ms || p.simulated);

function query(lat, lon) {
  const c = `${lat.toFixed(5)},${lon.toFixed(5)}`;
  return `[out:json][timeout:25];(nwr["amenity"~"^(hospital|police|fire_station)$"](around:8000,${c});nwr["healthcare"="hospital"](around:8000,${c});` +
    `node["emergency"="defibrillator"](around:1500,${c});nwr["amenity"="pharmacy"](around:2500,${c}););out center tags 300;`;
}

export function sosView(params, query_, isCurrent) {
  app.view("sos", "half");
  app.setSearchText("");
  keepAwake(true, "sos");
  app.onLeave(() => keepAwake(false, "sos"));
  const cache = app.store.get("sosCache", null);
  const S = { pos: null, source: "", country: null, address: "", near: null, nearErr: "", loadingNear: false };

  const numbersEl = h("div.fm-sosnums");
  const whereEl = h("div.fm-soswhere", { "aria-live": "polite" });
  const nearEl = h("div.fm-sosnear");
  const node = h("div.fm-sos",
    header("Emergency", { sub: "Call for help · tell them where you are", onClose: app.back }),
    numbersEl, whereEl,
    h("div.fm-sec", "Help nearby"), nearEl,
    h("div.row.wrap.fm-gap",
      h("button.btn.ghost.sm", { type: "button", onclick: () => app.go("/checkin") }, ico("checkin"), "Trip check-in"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => app.go("/category/hospital") }, ico("hospital"), "All hospitals"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => app.go("/category/aed") }, ico("heart"), "All defibrillators")),
    h("p.muted.small.fm-credit", "Numbers are stored on this device and can change; if in doubt, 112 reaches emergency services from most mobile phones (911 in North America). FreeMaps never calls or messages anyone for you. Places © OpenStreetMap contributors."));

  /* ---------------- numbers */
  const renderNumbers = () => {
    const n = emergencyNumbers(S.country && S.country.code);
    const btns = numberButtons(n);
    clear(numbersEl).append(
      h("div.fm-sosbtns", btns.map((b, i) => h("a.fm-soscall" + (i === 0 ? ".main" : ""), { href: "tel:" + b.number, "aria-label": `Call ${b.number}, ${b.label}` },
        ico("phone"), h("b", b.number), h("span", b.label)))),
      h("p.small.muted", S.country ? (n.known ? `Numbers for ${S.country.name || S.country.code}${S.country.guess ? " (last known country)" : ""}.` : `No number list for ${S.country.name || S.country.code} yet: 112 and 911 work on most mobile phones.`)
        : "Finding which country you're in… 112 works from most mobile phones, 911 in North America."));
  };

  /* ---------------- location */
  const formatsText = () => {
    if (!S.pos) return "";
    const { lat, lon } = S.pos;
    return [`My location: ${formatLatLon(lat, lon, 5)}`, S.address ? `Address: ${S.address}` : null,
      ...allFormats(lat, lon).slice(1, 6).map(([k, v]) => `${k}: ${v}`),
      `Map: https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lon.toFixed(5)}#map=17/${lat.toFixed(5)}/${lon.toFixed(5)}`].filter(Boolean).join("\n");
  };
  const renderWhere = () => {
    clear(whereEl);
    if (!S.pos) { whereEl.append(h("div.fm-loading", h("div.spinner"), h("span.muted", "Getting your GPS position…"))); return; }
    const { lat, lon } = S.pos;
    const acc = S.pos.accuracy ? `±${distText(Math.round(S.pos.accuracy))}` : "";
    const fm = allFormats(lat, lon);
    whereEl.append(
      h("div.fm-soscoords",
        h("div.fm-sosbig.mono", { "aria-label": "Your coordinates: " + spokenCoords(lat, lon) }, `${lat.toFixed(5)}, ${lon.toFixed(5)}`),
        h("div.small" + (S.source === "gps" ? ".muted" : ".warn-text"), [S.source === "gps" ? "GPS" : S.source === "cache" ? "Last known position" : "Map centre, not your GPS position", acc, S.pos.timestamp ? fmt.ago(S.pos.timestamp) : null].filter(Boolean).join(" · ")),
        S.address ? h("div.fm-sosaddr", ico("place"), h("span", S.address)) : null),
      h("dl.fm-facts.fm-sosformats", fm.slice(1, 6).map(([k, v]) => [h("dt", k), h("dd.mono", v)])),
      h("div.fm-actions.wrap",
        h("button.btn.primary", { type: "button", onclick: () => copyText(formatsText(), "Location copied") }, ico("copy"), h("span", "Copy all")),
        h("button.btn", { type: "button", onclick: () => sendToMessenger({ text: "I need help. " + formatsText() }) }, ico("chat"), h("span", "Send in FreeMessenger")),
        h("button.btn", { type: "button", onclick: () => shareOrCopy({ title: "My location", text: formatsText() }) }, ico("share"), h("span", "Share")),
        Voice.supported ? h("button.btn", { type: "button", onclick: () => Voice.speak(`My position is latitude ${digitsAloud(Math.abs(lat).toFixed(5))} ${lat >= 0 ? "north" : "south"}, longitude ${digitsAloud(Math.abs(lon).toFixed(5))} ${lon >= 0 ? "east" : "west"}.${S.address ? " Near " + S.address + "." : ""}`, 2, true) }, ico("volume"), h("span", "Read aloud")) : null,
        ibtn("myLocation", "Show on the map", () => app.focus(lon, lat, 17))));
  };

  /* ---------------- nearest help */
  const renderNear = () => {
    clear(nearEl);
    app.clearViewMarkers();
    if (S.loadingNear && !S.near) { nearEl.append(h("div.fm-loading", h("div.spinner"), h("span.muted", "Searching OpenStreetMap…"))); return; }
    if (S.nearErr && !S.near) { nearEl.append(h("div.fm-error", ico("warning"), h("div.grow", S.nearErr), h("button.btn.sm", { type: "button", onclick: () => loadNear(true) }, "Try again"))); return; }
    if (!S.near) return;
    if (S.nearErr) nearEl.append(h("p.small.warn-text", "Showing saved results from " + fmt.ago(S.near.t) + ": " + S.nearErr));
    const me = S.pos ? [S.pos.lon, S.pos.lat] : null;
    const rows = [];
    for (const [k, ui] of Object.entries(KIND_UI)) {
      const list = S.near.kinds[k] || [];
      if (!list.length) { rows.push(h("div.item.fm-sosnone", h("span.thumb", { style: { background: ui.color } }, ico(ui.icon)), h("span.meta", h("span.title", ui.label), h("span.sub", "None mapped nearby")))); continue; }
      for (const p of list.slice(0, k === "hospital" ? 2 : 1)) {
        const d = me ? haversine(me, [p.lon, p.lat]) : p.dist;
        const dir = me ? compassName(bearing(me, [p.lon, p.lat])) : "";
        const phone = p.phone ? p.phone.split(";")[0].trim() : "";
        const place = { id: p.osm ? "osm:" + p.osm : `pt:${p.lat.toFixed(6)},${p.lon.toFixed(6)}`, name: p.name || ui.label, lat: p.lat, lon: p.lon, osm: p.osm || null, type: ui.label, icon: ui.icon, tags: p.tags || {} };
        app.addViewMarker({ lon: p.lon, lat: p.lat, el: poiMarker(ui.icon, { title: place.name, color: ui.color, onclick: () => app.openPlace(place) }) });
        rows.push(h("div.item.fm-sositem",
          h("span.thumb", { style: { background: ui.color } }, ico(ui.icon)),
          h("button.meta.fm-plain", { type: "button", onclick: () => app.openPlace(place) },
            h("span.title", p.name || ui.label),
            h("span.sub", [ui.label, p.er > 0 ? "emergency department" : null, d != null ? `${distText(d)} ${dir}`.trim() : null].filter(Boolean).join(" · "))),
          phone ? h("a.icon-btn.sm", { href: "tel:" + phone.replace(/[^\d+]/g, ""), title: "Call " + phone, "aria-label": "Call " + (p.name || ui.label) + " " + phone }, ico("phone")) : null,
          ibtn("directions", "Directions to " + (p.name || ui.label), () => app.setDirections({ to: place, mode: d != null && d < 1500 ? "foot" : "car" }), "sm accent")));
      }
    }
    nearEl.append(h("div.list", rows));
  };

  const loadNear = async (force = false) => {
    if (!S.pos || S.loadingNear) return;
    const { lat, lon } = S.pos;
    if (!force && S.near && S.near.lat != null && haversine([S.near.lon, S.near.lat], [lon, lat]) < 300) return;
    S.loadingNear = true; S.nearErr = ""; renderNear();
    try {
      const j = await api.overpass(query(lat, lon));
      let els = j.elements || [];
      // No hospital within 8 km (mountains, countryside): look further, hospitals only.
      if (!els.some((e) => e.tags && (e.tags.amenity === "hospital" || e.tags.healthcare === "hospital"))) {
        try { const far = await api.overpass(`[out:json][timeout:25];nwr["amenity"="hospital"](around:40000,${lat.toFixed(5)},${lon.toFixed(5)});out center tags 60;`); els = els.concat(far.elements || []); } catch {}
      }
      const g = groupNearest(els, (lo, la) => haversine([lon, lat], [lo, la]), 3);
      const kinds = {};
      for (const [k, list] of Object.entries(g)) kinds[k] = list.map((x) => ({ name: x.tags.name || x.tags.operator || "", lat: x.lat, lon: x.lon, dist: x.dist, er: x.er,
        phone: x.tags.phone || x.tags["contact:phone"] || "", osm: { node: "N", way: "W", relation: "R" }[x.el.type] + x.el.id, tags: x.tags }));
      S.near = { lat, lon, t: Date.now(), kinds };
      saveCache();
    } catch (e) {
      S.nearErr = e.message || "Couldn't search nearby.";
    } finally { S.loadingNear = false; }
    if (isCurrent()) renderNear();
  };

  const saveCache = () => {
    if (!S.pos || S.source === "centre") return;
    const near = S.near ? { ...S.near, kinds: Object.fromEntries(Object.entries(S.near.kinds).map(([k, l]) => [k, l.map(({ tags, ...rest }) => ({ ...rest, tags: { name: tags.name, phone: tags.phone, emergency: tags.emergency } }))])) } : null;
    app.store.set("sosCache", { lat: S.pos.lat, lon: S.pos.lon, accuracy: S.pos.accuracy || null, t: S.pos.timestamp || Date.now(), country: S.country && !S.country.guess ? S.country : (cache && cache.country) || null, address: S.address, near });
  };

  const lookups = async () => {
    const { lat, lon } = S.pos;
    if (!navigator.onLine) return;
    try {
      const c = await api.countryAt(lat, lon);
      if (c) { S.country = c; renderNumbers(); }
    } catch {}
    try {
      const r = await api.reverse(lat, lon);
      if (r) { S.address = r.address || r.name || ""; if (isCurrent()) renderWhere(); }
    } catch {}
    saveCache();
  };

  const setPos = (p, source) => {
    const moved = !S.pos || haversine([S.pos.lon, S.pos.lat], [p.lon, p.lat]) > 150;
    if (!S.pos || S.source !== source) app.focus(p.lon, p.lat, Math.max(14, Math.min(16, app.map.zoom)));
    S.pos = { lat: p.lat, lon: p.lon, accuracy: p.accuracy || null, timestamp: p.timestamp || Date.now() };
    S.source = source;
    renderWhere();
    if (moved) { lookups(); loadNear(); }
  };

  // Start: cached data first (works offline), then a live GPS fix.
  if (cache) {
    if (cache.country) S.country = { ...cache.country, guess: true };
    if (cache.near) S.near = cache.near;
  }
  renderNumbers();
  if (fresh(Loc.last, 120000)) setPos(Loc.last, "gps");
  else if (cache && Date.now() - cache.t < 6 * 3600e3) { S.pos = { lat: cache.lat, lon: cache.lon, accuracy: cache.accuracy, timestamp: cache.t }; S.source = "cache"; S.address = cache.address || ""; renderWhere(); if (S.near) renderNear(); }
  else renderWhere();
  app.locate({ quiet: true }).then((p) => { if (isCurrent()) setPos(p, "gps"); }).catch(() => {
    if (!isCurrent() || S.pos) return;
    const [lon, lat] = app.map.getCenter();
    setPos({ lon, lat, timestamp: Date.now() }, "centre");
    toast("Couldn't get your GPS position. Showing the map centre.", { id: "sos" });
  });
  const offPos = Loc.on("position", (p) => { if (isCurrent() && S.source !== "gps") setPos(p, "gps"); else if (isCurrent() && S.pos && Math.abs((p.accuracy || 0) - (S.pos.accuracy || 0)) > 5) { S.pos = { lat: p.lat, lon: p.lon, accuracy: p.accuracy, timestamp: p.timestamp }; renderWhere(); } });
  app.onLeave(offPos);
  return node;
}
