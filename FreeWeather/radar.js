// Rain radar: RainViewer composite radar frames (past 2 h + nowcast when the
// service offers it) animated over OpenStreetMap tiles, on a small pannable /
// zoomable tile map written for FreeWeather (DOM <img> tiles, Web Mercator,
// mouse, touch pinch, wheel, keyboard and remote). Radar tiles only exist up
// to zoom 7; deeper zooms scale those tiles up.
import { h, icon, iconBtn, device } from "../core/core.js";
import { radarIndex } from "./api.js";
import { tTime, tDay, store } from "./wx.js";
import { normLon } from "./tz.js";

const D2R = Math.PI / 180;
// Junk coordinates (a damaged or hostile backup) land on 0,0 instead of
// putting the map somewhere no tile loop can reach.
const project = (lat, lon) => {
  lat = isFinite(+lat) ? +lat : 0; lon = isFinite(+lon) ? normLon(+lon) : 0;
  const s = Math.sin(Math.max(-85.05, Math.min(85.05, lat)) * D2R);
  return { x: (lon + 180) / 360, y: 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) };
};
const unproject = (x, y) => ({ lon: x * 360 - 180, lat: (Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) * 2 - Math.PI / 2) / D2R });

export class TileMap {
  constructor(el, { lat = 20, lon = 0, zoom = 6, minZoom = 2, maxZoom = 12 } = {}) {
    this.el = el; el.classList.add("tmap"); el.tabIndex = 0; el.dataset.nav = "off";
    el.setAttribute("role", "application"); el.setAttribute("aria-label", "Radar map. Drag to move, scroll or pinch to zoom, arrow keys to pan, plus and minus to zoom.");
    const p = project(lat, lon); this.x = p.x; this.y = p.y; this.z = zoom; this.minZoom = minZoom; this.maxZoom = maxZoom;
    this.layers = []; this.markers = []; this.listeners = {};
    this.markerEl = h("div.tmap-markers"); el.append(this.markerEl);
    this._bind();
    // Disconnects itself once the map has left the page (no leaked observers).
    this.ro = "ResizeObserver" in window ? new ResizeObserver(() => { if (!el.isConnected) { if (this._seen) this.destroy(); return; } this._seen = true; this.render(); }) : null;
    this.ro?.observe(el);
  }
  on(t, f) { (this.listeners[t] ||= []).push(f); }
  emit(t, e) { (this.listeners[t] || []).forEach((f) => f(e)); }
  addLayer({ id, url, maxZoom = 19, opacity = 1, className = "", cors = false, size = 256, lazy = false }) {
    const L = { id, url, maxZoom, opacity, cors, zOff: Math.log2(size / 256), lazy, hidden: lazy, el: h("div.tmap-layer" + (className ? "." + className : ""), { style: { opacity } }), tiles: new Map() };
    this.el.insertBefore(L.el, this.markerEl);
    this.layers.push(L); this.render(); return L;
  }
  removeLayer(L) { L.el.remove(); this.layers = this.layers.filter((x) => x !== L); }
  addMarker(lat, lon, node) { const m = { lat, lon, node }; this.markerEl.append(node); this.markers.push(m); this.render(); return m; }
  removeMarker(m) { m.node.remove(); this.markers = this.markers.filter((x) => x !== m); }
  center() { return unproject(this.x, this.y); }
  setView(lat, lon, z = this.z) { const p = project(lat, lon); this.x = p.x; this.y = p.y; this.z = Math.max(this.minZoom, Math.min(this.maxZoom, z)); this.render(); this.emit("move"); }
  zoomBy(d, cx, cy) {
    const nz = Math.max(this.minZoom, Math.min(this.maxZoom, this.z + d));
    if (nz === this.z) return;
    const r = this.el.getBoundingClientRect();
    if (cx != null) { // keep the point under the cursor fixed
      const ws = 256 * 2 ** this.z, dx = cx - r.left - r.width / 2, dy = cy - r.top - r.height / 2;
      const px = this.x + dx / ws, py = this.y + dy / ws, nws = 256 * 2 ** nz;
      this.x = px - dx / nws; this.y = py - dy / nws;
    }
    this.z = nz; this.render(); this.emit("move");
  }
  pan(dx, dy) { const ws = 256 * 2 ** this.z; this.x = (((this.x - dx / ws) % 1) + 1) % 1; this.y = Math.max(0, Math.min(1, this.y - dy / ws)); this.render(); this.emit("move"); }
  toLatLon(clientX, clientY) {
    const r = this.el.getBoundingClientRect(), ws = 256 * 2 ** this.z;
    const ll = unproject(this.x + (clientX - r.left - r.width / 2) / ws, this.y + (clientY - r.top - r.height / 2) / ws);
    return { lat: Math.max(-85.05, Math.min(85.05, ll.lat)), lon: normLon(ll.lon) };
  }
  // Visible layers follow every frame; hidden (lazy) layers catch up once the map settles.
  render() {
    cancelAnimationFrame(this._raf);
    this._raf = requestAnimationFrame(() => this._render(false));
    clearTimeout(this._settle);
    this._settle = setTimeout(() => this._render(true), 450);
  }
  _render(all) {
    const w = this.el.clientWidth, hgt = this.el.clientHeight;
    if (!w || !hgt) return;
    if (!isFinite(this.x) || !isFinite(this.y) || !isFinite(this.z)) { this.x = 0.5; this.y = 0.5; this.z = this.minZoom; }
    const ws = 256 * 2 ** this.z, left = this.x * ws - w / 2, top = this.y * ws - hgt / 2;
    for (const L of this.layers) {
      if (L.hidden && !all) continue;
      const tz = Math.max(0, Math.min(this.z - L.zOff, L.maxZoom)), ts = 256 * 2 ** (this.z - tz), n = 2 ** tz;
      const keep = new Set();
      const ix0 = Math.floor(left / ts), ix1 = Math.min(ix0 + 64, Math.floor((left + w) / ts)), iy0 = Math.max(0, Math.floor(top / ts)), iy1 = Math.min(n - 1, Math.floor((top + hgt) / ts));
      for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
        const k = `${tz}/${ix}/${iy}`; keep.add(k);
        let img = L.tiles.get(k);
        if (!img) {
          img = h("img", { alt: "", draggable: false, decoding: "async", referrerpolicy: "no-referrer" });
          if (L.cors) img.crossOrigin = "anonymous";
          // Busy tile servers answer 429: retry a couple of times, then give up quietly.
          let tries = 0;
          img.onerror = () => { if (tries++ < 2 && img.isConnected) setTimeout(() => { if (img.isConnected) img.src = img.src.split("#")[0] + "#r" + tries; }, 2500 * tries); else img.style.visibility = "hidden"; };
          img.src = L.url(tz, ((ix % n) + n) % n, iy);
          L.tiles.set(k, img); L.el.append(img);
        }
        img.style.width = img.style.height = ts + 0.5 + "px";
        img.style.transform = `translate(${Math.round(ix * ts - left)}px, ${Math.round(iy * ts - top)}px)`;
      }
      for (const [k, img] of L.tiles) if (!keep.has(k)) { img.remove(); L.tiles.delete(k); }
    }
    for (const m of this.markers) {
      const p = project(m.lat, m.lon);
      let px = p.x * ws - left; const py = p.y * ws - top;
      if (px < -ws / 2) px += ws; if (px > ws / 2 + w) px -= ws;
      m.node.style.transform = `translate(${Math.round(px)}px, ${Math.round(py)}px)`;
    }
  }
  _bind() {
    const el = this.el, pts = new Map();
    let moved = 0, pinch0 = 0, lastTap = 0;
    el.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".tmap-ui")) return;
      el.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0;
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); }
    });
    el.addEventListener("pointermove", (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      if (pts.size === 1) { const dx = e.clientX - p.x, dy = e.clientY - p.y; moved += Math.abs(dx) + Math.abs(dy); this.pan(dx, dy); }
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); moved += 10;
        if (pinch0 && (d / pinch0 > 1.5 || d / pinch0 < 0.66)) { this.zoomBy(d > pinch0 ? 1 : -1, (a.x + b.x) / 2, (a.y + b.y) / 2); pinch0 = d; }
      }
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size === 0 && moved < 6 && e.type === "pointerup") {
        const now = Date.now();
        if (now - lastTap < 300) { this.zoomBy(1, e.clientX, e.clientY); lastTap = 0; }
        else { lastTap = now; const ll = this.toLatLon(e.clientX, e.clientY); setTimeout(() => { if (lastTap === now) this.emit("click", ll); }, 310); }
      }
    };
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    let wheelAcc = 0, wheelT = 0;
    el.addEventListener("wheel", (e) => {
      e.preventDefault(); wheelAcc += e.deltaY;
      if (Math.abs(wheelAcc) > 60 && Date.now() - wheelT > 180) { this.zoomBy(wheelAcc < 0 ? 1 : -1, e.clientX, e.clientY); wheelAcc = 0; wheelT = Date.now(); }
    }, { passive: false });
    el.addEventListener("keydown", (e) => {
      if (e.target !== el) return;
      const k = e.key, s = 80;
      if (k === "ArrowLeft") this.pan(s, 0); else if (k === "ArrowRight") this.pan(-s, 0);
      else if (k === "ArrowUp") this.pan(0, s); else if (k === "ArrowDown") this.pan(0, -s);
      else if (k === "+" || k === "=") this.zoomBy(1); else if (k === "-" || k === "_") this.zoomBy(-1);
      else return;
      e.preventDefault(); e.stopPropagation();
    });
  }
  destroy() { this.ro?.disconnect(); this.ro = null; cancelAnimationFrame(this._raf); clearTimeout(this._settle); this.emit("destroy"); this.listeners = {}; }
}

const OSM = (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
export const RADAR_TILE = /^https:\/\/tilecache\.rainviewer\.com\//;
export const OSM_TILE = /^https:\/\/tile\.openstreetmap\.org\//;

// The radar page. onPick(lat, lon) opens the forecast for a tapped point.
export function radarView(place, { onPick, compact = false, tz } = {}) {
  const box = h("div.radar" + (compact ? ".compact" : ""));
  const mapEl = h("div.radar-map");
  box.append(mapEl);
  const map = new TileMap(mapEl, { lat: place.lat, lon: place.lon, zoom: compact ? 6 : 7, maxZoom: 12 });
  map.addLayer({ id: "base", url: OSM, maxZoom: 19, className: "base", cors: true });
  const pin = h("div.radar-pin", { html: icon("place"), title: place.name });
  map.addMarker(place.lat, place.lon, pin);

  let frames = [], host = "", idx = 0, playing = false, timer = 0, layers = [], opacity = 0.75;
  const time = h("strong.radar-time", "Loading radar…");
  const slider = h("input.range", { type: "range", min: "0", max: "0", value: "0", "aria-label": "Radar time", oninput: () => show(+slider.value) });
  const playBtn = iconBtn("play", "Play", () => toggle(), "fill");
  // Playback speed (saved) and a link to the forecast rain map for the hours ahead.
  const SPEEDS = [0.5, 1, 2, 4];
  let speed = SPEEDS.includes(+store.get("radarSpeed", 1)) ? +store.get("radarSpeed", 1) : 1;
  const speedBtn = h("button.btn.ghost.sm.radar-speed", { type: "button", title: "Playback speed", "aria-label": "Playback speed", onclick: () => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]) }, speed + "×");
  function setSpeed(v) { speed = v; store.set("radarSpeed", v); speedBtn.textContent = v + "×"; }
  const ahead = compact ? null : h("a.btn.ghost.sm.radar-ahead", { href: "#/maps?layer=rain", title: "Forecast rain map for the next 48 hours" }, "Next 48 h →");
  const ui = h("div.tmap-ui.radar-bar", playBtn, h("div.radar-tl", time, slider), compact ? null : speedBtn, ahead, compact ? null : h("label.radar-op.small", "Opacity",
    h("input.range", { type: "range", min: "0.2", max: "1", step: "0.05", value: String(opacity), "aria-label": "Radar opacity", oninput: (e) => { opacity = +e.target.value; if (layers[idx]) layers[idx].el.style.opacity = opacity; } })));
  const zoom = h("div.tmap-ui.radar-zoom", iconBtn("add", "Zoom in", () => map.zoomBy(1)), iconBtn("remove", "Zoom out", () => map.zoomBy(-1)), iconBtn("myLocation", "Back to " + place.name, () => map.setView(place.lat, place.lon, 7)));
  const legend = h("div.tmap-ui.radar-legend", h("span", "Light"), h("i"), h("span", "Heavy"));
  const credit = h("div.tmap-ui.radar-credit", { html: 'Radar <a href="https://www.rainviewer.com" target="_blank" rel="noopener">RainViewer</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' });
  box.append(zoom, legend, ui, credit);

  // Frames load lazily (the next one is prefetched) so the radar stays well
  // below RainViewer's per-device rate limit; 512 px tiles mean 4x fewer requests.
  const ensure = (i) => layers[i] || (layers[i] = map.addLayer({ id: "r" + frames[i].time, url: (z, x, y) => `${host}${frames[i].path}/512/${z}/${x}/${y}/2/1_1.png`, maxZoom: 7, size: 512, lazy: true, opacity: 0, className: "radar-layer", cors: true }));
  const ready = (L) => [...L.tiles.values()].every((img) => img.complete);
  function prefetch(i) { const L = ensure((i + frames.length) % frames.length); map._render(true); return L; }
  function show(i) {
    if (!frames.length) return;
    idx = (i + frames.length) % frames.length;
    const cur = ensure(idx);
    layers.forEach((L) => { if (!L) return; L.hidden = L !== cur; L.el.style.opacity = L === cur ? opacity : 0; });
    map._render(true);
    const f = frames[idx];
    const mins = Math.round((f.time - Date.now() / 1000) / 60);
    // In the place's own time zone, like every other time in FreeWeather.
    time.textContent = `${tDay(f.time, tz)} ${tTime(f.time, tz)} · ${Math.abs(mins) < 6 ? "now" : mins < 0 ? -mins + " min ago" : "in " + mins + " min"}${f.kind === "nowcast" ? " (forecast)" : ""}`;
    slider.setAttribute("aria-valuetext", time.textContent);
    slider.value = String(idx);
  }
  function toggle(on = !playing) {
    playing = on; clearTimeout(timer);
    playBtn.innerHTML = icon(playing ? "pause" : "play"); playBtn.title = playing ? "Pause" : "Play";
    if (playing) tick();
  }
  let waited = 0;
  function tick() {
    if (!playing || !box.isConnected) { playing = false; return; }
    const next = prefetch(idx + 1);
    if (!ready(next) && waited < 4000) { waited += 200; timer = setTimeout(tick, 200); return; }
    waited = 0;
    show(idx + 1);
    timer = setTimeout(tick, (idx === frames.length - 1 ? 1800 : 600) / speed);
  }
  radarIndex().then((r) => {
    host = r.host;
    frames = device.lowEnd || compact ? r.frames.slice(-7) : r.frames;
    if (!frames.length) throw new Error("no frames");
    layers = new Array(frames.length).fill(null);
    slider.max = String(frames.length - 1);
    // Start on the latest observed frame.
    const lastPast = frames.map((f) => f.kind).lastIndexOf("past");
    show(lastPast >= 0 ? lastPast : frames.length - 1);
    // Autoplay, except on slow devices and with reduced motion (play is one tap away).
    if (!compact && !device.lowEnd && !document.documentElement.hasAttribute("data-reducemotion")) setTimeout(() => { if (box.isConnected) toggle(true); }, 1500);
  }).catch(() => { time.textContent = navigator.onLine === false ? "You're offline: radar needs a connection." : "Radar isn't available right now."; });

  map.on("click", (ll) => onPick && onPick(ll.lat, ll.lon));
  box.map = map; box.toggle = toggle; box.step = (d) => show(idx + d);
  box.faster = () => setSpeed(SPEEDS[Math.min(SPEEDS.length - 1, SPEEDS.indexOf(speed) + 1)]);
  box.cycleSpeed = () => speedBtn.click();
  box.slower = () => setSpeed(SPEEDS[Math.max(0, SPEEDS.indexOf(speed) - 1)]);
  return box;
}
