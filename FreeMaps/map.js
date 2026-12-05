// FreeMaps map engine: a slippy raster-tile map drawn on a <canvas>.
// Web Mercator, fractional zoom, rotation, inertia, pinch/rotate, tile
// pyramid fallback, retina tiles, an LRU tile cache, canvas overlays and
// DOM markers. No libraries.
import { makeTileWatch } from "./geochain.js";
import { project, unproject, TILE, metersPerPixel, niceScale, clampLat, normDeg, angleDiff } from "./geo.js";

const D2R = Math.PI / 180;
// Backup tile servers: the standard map fails over to OSM Germany (FOSSGIS) and the other way round
// when the first one clearly isn't answering (see makeTileWatch). Light interactive use only, with credit.
const OSMDE = { url: "https://tile.openstreetmap.de/{z}/{x}/{y}.png", maxZoom: 18, credit: 'Tiles: <a href="https://tile.openstreetmap.de" target="_blank" rel="noopener">OpenStreetMap Deutschland</a>' };
const OSMORG = { url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", maxZoom: 19, credit: "" };
const OSM_CREDIT = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';

export const LAYERS = {
  osm: { id: "osm", name: "Standard", url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", maxZoom: 19, credit: "", backup: OSMDE },
  // A second standard-style server (OpenStreetMap Deutschland, FOSSGIS) and the Humanitarian style (HOT, hosted by OSM France).
  osmde: { id: "osmde", name: "Standard (OSM Germany)", url: OSMDE.url, maxZoom: OSMDE.maxZoom, credit: OSMDE.credit, backup: OSMORG },
  hot: { id: "hot", name: "Humanitarian", url: "https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png", subdomains: "abc", maxZoom: 19, backup: OSMORG,
    credit: 'Map style: <a href="https://www.hotosm.org" target="_blank" rel="noopener">Humanitarian OSM Team</a>, hosted by <a href="https://openstreetmap.fr" target="_blank" rel="noopener">OSM France</a>' },
  topo: { id: "topo", name: "Topographic", url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", subdomains: "abc", maxZoom: 17,
    credit: 'Map style: © <a href="https://opentopomap.org" target="_blank" rel="noopener">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">CC-BY-SA</a>), SRTM' },
  satellite: { id: "satellite", name: "Satellite", url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", maxZoom: 19,
    credit: 'Tiles © <a href="https://www.esri.com/" target="_blank" rel="noopener">Esri</a>, Maxar, Earthstar Geographics' , dark: true },
  // CARTO's basemaps now need an API key, so Dark and Light are OSM tiles
  // recoloured on the device (see recolorTile) — keyless and always in sync.
  dark: { id: "dark", name: "Dark", url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", maxZoom: 19, credit: "", dark: true, recolor: "dark", backup: OSMDE },
  light: { id: "light", name: "Light", url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", maxZoom: 19, credit: "", recolor: "light", backup: OSMDE },
  // Label-free relief map, used by the geo quiz (hidden from the layer pickers).
  physical: { id: "physical", name: "Relief (no labels)", url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}", maxZoom: 8, hidden: true,
    credit: 'Relief © <a href="https://www.esri.com/" target="_blank" rel="noopener">Esri</a>, US National Park Service' },
  // Low-vision style: OSM tiles pushed to strong contrast on the device (dark roads/labels on white, saturated water and parks).
  contrast: { id: "contrast", name: "High contrast", url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", maxZoom: 19, credit: "", recolor: "contrast", backup: OSMDE },
  // CyclOSM (OSM France): bike lanes, surfaces, parking. Normal interactive use is allowed with credit.
  cycle: { id: "cycle", name: "Cycling", url: "https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png", subdomains: "abc", maxZoom: 20,
    credit: 'Map style: <a href="https://www.cyclosm.org" target="_blank" rel="noopener">CyclOSM</a>, hosted by <a href="https://openstreetmap.fr" target="_blank" rel="noopener">OSM France</a>' },
  // ÖPNVKarte (memomaps.de): public transport lines. Server sends no CORS header, so tiles load without crossOrigin.
  transit: { id: "transit", name: "Transit", url: "https://tileserver.memomaps.de/tilegen/{z}/{x}/{y}.png", maxZoom: 18, cors: false,
    credit: 'Map style: <a href="https://memomaps.de" target="_blank" rel="noopener">MeMoMaps</a> (ÖPNVKarte), CC-BY-SA' },
};
// Transparent overlays drawn on top of the base map (several can be on).
export const OVERLAYS = {
  hillshade: { id: "hillshade", name: "Hillshade", url: "https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}", maxZoom: 16,
    opacity: 0.4, blend: "multiply", heavy: true, credit: 'Hillshade © <a href="https://www.esri.com/" target="_blank" rel="noopener">Esri</a>' },
  hiking: { id: "hiking", name: "Hiking trails", url: "https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png", maxZoom: 18, opacity: 0.85,
    credit: 'Trails: <a href="https://hiking.waymarkedtrails.org" target="_blank" rel="noopener">Waymarked Trails</a> (CC-BY-SA)' },
  cycling: { id: "cycling", name: "Cycle routes", url: "https://tile.waymarkedtrails.org/cycling/{z}/{x}/{y}.png", maxZoom: 18, opacity: 0.85,
    credit: 'Cycle routes: <a href="https://cycling.waymarkedtrails.org" target="_blank" rel="noopener">Waymarked Trails</a> (CC-BY-SA)' },
  rail: { id: "rail", name: "Railways", url: "https://{s}.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png", subdomains: "abc", maxZoom: 19, opacity: 0.9,
    credit: '<a href="https://www.openrailwaymap.org" target="_blank" rel="noopener">OpenRailwayMap</a> (CC-BY-SA)' },
};
// Tile hosts the service worker may cache (only tiles you actually viewed).
export const TILE_PATTERNS = [/^https:\/\/tile\.openstreetmap\.org\//, /^https:\/\/tile\.openstreetmap\.de\//, /^https:\/\/[abc]\.tile\.openstreetmap\.fr\//, /^https:\/\/[abc]\.tile\.opentopomap\.org\//,
  /^https:\/\/server\.arcgisonline\.com\/ArcGIS\/rest\/services\//, /^https:\/\/[abcd]\.basemaps\.cartocdn\.com\//,
  /^https:\/\/[abc]\.tile-cyclosm\.openstreetmap\.fr\//, /^https:\/\/tileserver\.memomaps\.de\//, /^https:\/\/tile\.waymarkedtrails\.org\//,
  /^https:\/\/[abc]\.tiles\.openrailwaymap\.org\//];

const MIN_ZOOM = 1, MAX_ZOOM = 20.5;
const CACHE_MAX = 500;
// Reduced motion (system setting or Settings → This device → Animations): camera moves jump instead of gliding, no fling.
const reducedMotion = () => typeof document !== "undefined" && document.documentElement.hasAttribute("data-reducemotion");
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export class MapView {
  constructor(container, { center = [0, 20], zoom = 2, bearing = 0, layer = "osm" } = {}) {
    this.el = container;
    this.el.classList.add("fm-map");
    this.el.tabIndex = 0;
    this.el.setAttribute("role", "application");
    this.el.setAttribute("aria-roledescription", "map");
    this.el.setAttribute("aria-label", "Map. Drag to pan, scroll or pinch to zoom, use the arrow keys and plus or minus.");
    this.canvas = document.createElement("canvas");
    this.canvas.className = "fm-canvas";
    this.ctx = this.canvas.getContext("2d");
    this.markerLayer = document.createElement("div");
    this.markerLayer.className = "fm-markers";
    this.scaleEl = document.createElement("div");
    this.scaleEl.className = "fm-scale";
    this.scaleEl.setAttribute("aria-hidden", "true");
    this.attribEl = document.createElement("div");
    this.attribEl.className = "fm-attrib";
    this.el.append(this.canvas, this.markerLayer, this.scaleEl, this.attribEl);

    const p = project(center[0], center[1]);
    this.x = p.x; this.y = p.y;
    this.zoom = zoom; this.bearing = bearing;
    this.W = 0; this.H = 0; this.dpr = 1;
    this.tiles = new Map();
    this.layers = [];
    this.markers = new Set();
    this.listeners = {};
    this.frameNo = 0;
    this.anim = null;
    this.doubleClickZoom = true;
    this.interactive = true;
    this.overlays = [];   // active OVERLAYS entries
    this.extraTiles = []; // app-managed tile layers on top (rain radar frames...): { id, url, maxZoom, opacity, overlay: true }
    this.lowEnd = false;  // no tile fades, lower resolution canvas
    this.bigLabels = false; // draw the base map one zoom level lower, scaled up: labels twice as big
    this.tileWatch = makeTileWatch();
    this.setLayer(layer);
    this._bind();
    this.resize();
    if ("ResizeObserver" in window) new ResizeObserver(() => this.resize()).observe(this.el);
    else addEventListener("resize", () => this.resize());
    matchMedia("(resolution: 2dppx)").addEventListener?.("change", () => this.resize());
  }

  /* ------------------------------------------------ events */
  on(t, f) { (this.listeners[t] ||= []).push(f); return () => this.off(t, f); }
  off(t, f) { const l = this.listeners[t]; if (l) l.splice(l.indexOf(f) >>> 0, 1); }
  emit(t, e = {}) { (this.listeners[t] || []).slice().forEach((f) => f(e)); }

  /* ------------------------------------------------ state */
  getCenter() { const c = unproject(this.x, this.y); return [c.lon, c.lat]; }
  get worldSize() { return TILE * 2 ** this.zoom; }
  setLayer(id) {
    this.primaryLayer = null; this.tileWatch.reset();
    this.layer = Object.prototype.hasOwnProperty.call(LAYERS, id) ? LAYERS[id] : LAYERS.osm; // a restored setting can't pick "constructor"
    this.updateAttribution();
    this.redraw();
    this.emit("layer", { layer: this.layer });
  }
  // The base map's server isn't answering: carry on with the layer's backup server (same style, other host).
  _failover() {
    const L = this.layer;
    if (!L.backup || this.primaryLayer) return;
    this.primaryLayer = L;
    this.layer = { ...L, ...L.backup, id: L.id + "~b", backup: null, subdomains: undefined };
    this.updateAttribution(); this.redraw();
    this.emit("failover", { from: L, to: this.layer });
  }
  // Turns transparent overlays on/off: setOverlays(["hiking", "hillshade"]).
  setOverlays(ids) {
    this.overlays = (Array.isArray(ids) ? ids : []).filter((id) => Object.prototype.hasOwnProperty.call(OVERLAYS, id)).map((id) => OVERLAYS[id]);
    this.updateAttribution();
    this.redraw();
  }
  // App-managed tile layers drawn above the overlays (e.g. animated rain radar).
  setExtraTiles(list) { this.extraTiles = list || []; this.updateAttribution(); this.redraw(); }
  updateAttribution() {
    const extra = [...new Set([this.layer, ...this.overlays, ...(this.extraTiles || [])].map((l) => l.credit).filter(Boolean))].map((c) => " | " + c).join("");
    this.attribEl.innerHTML = OSM_CREDIT + extra;
  }
  _clampState() {
    this.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.zoom));
    this.x = ((this.x % 1) + 1) % 1;
    // Keep the world from scrolling far past the poles.
    const halfH = this.H / 2 / this.worldSize;
    this.y = halfH >= 0.5 ? 0.5 : Math.min(1 - halfH, Math.max(halfH, this.y));
    this.bearing = normDeg(this.bearing);
  }
  setView(center, zoom = this.zoom, bearing = this.bearing) {
    this.stop();
    if (center) { const p = project(center[0], clampLat(center[1])); this.x = p.x; this.y = p.y; }
    this.zoom = zoom; this.bearing = bearing;
    this._changed();
  }

  /* ------------------------------------------------ projection */
  // lon/lat → CSS pixel position in the container.
  project(lon, lat) {
    const p = project(lon, lat);
    return this._worldToScreen(p.x, p.y);
  }
  _worldToScreen(wx, wy) {
    let dx = wx - this.x;
    if (dx > 0.5) dx -= 1; else if (dx < -0.5) dx += 1;
    return this._viewToScreen(dx, wy - this.y);
  }
  _viewToScreen(dx, dy) {
    const ws = this.worldSize, vx = dx * ws, vy = dy * ws;
    const t = -this.bearing * D2R, c = Math.cos(t), s = Math.sin(t);
    return [vx * c - vy * s + this.W / 2, vx * s + vy * c + this.H / 2];
  }
  _screenToWorld(sx, sy, st = this) {
    const ws = TILE * 2 ** st.zoom;
    const vx = sx - this.W / 2, vy = sy - this.H / 2;
    const t = st.bearing * D2R, c = Math.cos(t), s = Math.sin(t);
    return { x: st.x + (vx * c - vy * s) / ws, y: st.y + (vx * s + vy * c) / ws };
  }
  unproject(sx, sy) { const w = this._screenToWorld(sx, sy); const ll = unproject(w.x, w.y); return [((ll.lon + 540) % 360) - 180, ll.lat]; }
  // Projects a polyline using one copy of the world for every point, so lines never jump.
  projectLine(coords) {
    if (!coords.length) return [];
    const p0 = project(coords[0][0], coords[0][1]);
    const shift = Math.round(this.x - p0.x);
    const out = new Array(coords.length);
    for (let i = 0; i < coords.length; i++) {
      const p = i ? project(coords[i][0], coords[i][1]) : p0;
      out[i] = this._viewToScreen(p.x + shift - this.x, p.y - this.y);
    }
    return out;
  }
  metersPerPixel() { return metersPerPixel(this.getCenter()[1], this.zoom); }
  getBounds() {
    const pts = [[0, 0], [this.W, 0], [this.W, this.H], [0, this.H]].map(([x, y]) => this.unproject(x, y));
    const lons = pts.map((p) => p[0]), lats = pts.map((p) => p[1]);
    return [Math.min(...lons), Math.max(-85, Math.min(...lats)), Math.max(...lons), Math.min(85, Math.max(...lats))];
  }

  /* ------------------------------------------------ sizing */
  resize() {
    const r = this.el.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, this.lowEnd ? 1.5 : 3);
    if (r.width === this.W && r.height === this.H && dpr === this.dpr) return;
    this.W = Math.max(1, r.width); this.H = Math.max(1, r.height); this.dpr = dpr;
    this.canvas.width = Math.round(this.W * dpr);
    this.canvas.height = Math.round(this.H * dpr);
    this.canvas.style.width = this.W + "px";
    this.canvas.style.height = this.H + "px";
    this._clampState();
    this.redraw(true);
  }

  /* ------------------------------------------------ rendering */
  redraw(now) {
    this._dirty = true;
    if (now) { cancelAnimationFrame(this._raf); this._raf = 0; this._frame(performance.now()); return; }
    if (!this._raf) this._raf = requestAnimationFrame((t) => { this._raf = 0; this._frame(t); });
  }
  _changed() { this._clampState(); this._moved = true; this.redraw(); }

  _frame(now) {
    let again = false;
    if (this.anim) again = this.anim(now) !== false || again;
    if (this.anim && !again) this.anim = null;
    this._inFrame = true;
    this.emit("prerender", now); // camera controllers (GPS follow) adjust the view here
    this._inFrame = false;
    this.frameNo++;
    let fading = this._renderTiles(now, this.layer);
    for (const o of this.overlays) fading = this._renderTiles(now, o, true) || fading;
    for (const o of this.extraTiles) if (!o.hidden) fading = this._renderTiles(now, o, true) || fading;
    this._renderOverlays();
    this._placeMarkers();
    // First frame (the opening view never "moved"), or the units setting changed since the bar was drawn: redo the bar.
    if (!this.scaleEl.textContent || (this.units ? this.units() : "metric") !== this._scaleUnits) this._updateScale();
    if (this._moved) {
      this._moved = false;
      this._updateScale();
      this.emit("move");
      clearTimeout(this._endT);
      this._endT = setTimeout(() => { if (!this.anim && !this._gesture) this.emit("moveend"); }, 180);
    }
    if (again || fading || this.anim) this.redraw();
  }

  _tileUrl(L, z, x, y) {
    const s = L.subdomains ? L.subdomains[(x + y) % L.subdomains.length] : "";
    return L.url.replace("{s}", s).replace("{z}", z).replace("{x}", x).replace("{y}", y)
      .replace("{r}", L.retina && this.dpr > 1.3 ? "@2x" : "");
  }
  _key(L, z, x, y) { return L.id + (L.retina && this.dpr > 1.3 ? "@2" : "") + "/" + z + "/" + x + "/" + y; }
  _getTile(L, z, x, y, load) {
    const k = this._key(L, z, x, y);
    let t = this.tiles.get(k);
    if (t) { this.tiles.delete(k); this.tiles.set(k, t); }
    if (t && t.error && load && performance.now() > t.retryAt && t.tries < 4) { t.error = false; this._load(t); }
    if (!t && load) {
      t = { k, z, x, y, img: null, loaded: false, error: false, tries: 0, loadedAt: 0, frame: 0, url: L.gen ? null : this._tileUrl(L, z, x, y), gen: L.gen || null, cors: L.cors !== false, recolor: L.recolor || null, overlay: L.id in OVERLAYS || !!L.overlay };
      this.tiles.set(k, t);
      this._load(t);
    }
    if (t) t.frame = this.frameNo;
    return t;
  }
  _load(t) {
    if (t.gen) {
      // Tiles drawn on the device (contours, slope shading...): gen(z, x, y) → canvas | null.
      const token = {}; t.img = token; t.tries++;
      Promise.resolve().then(() => t.gen(t.z, t.x, t.y)).then((c) => {
        if (t.img !== token) return;
        if (!c) { t.error = true; t.retryAt = performance.now() + 8000 * t.tries; return; }
        t.img = c; t.loaded = true; t.loadedAt = performance.now(); this.redraw();
      }).catch(() => { if (t.img === token) { t.error = true; t.retryAt = performance.now() + 8000 * t.tries; } });
      return;
    }
    const img = new Image();
    if (t.cors) img.crossOrigin = "anonymous";
    // Tile servers ask for a valid Referer (pages can't set User-Agent).
    img.referrerPolicy = "strict-origin-when-cross-origin";
    img.decoding = "async";
    t.img = img; t.tries++;
    img.onload = () => { if (t.img !== img) return; if (!t.overlay) this.tileWatch.ok(); if (t.recolor) t.img = recolorTile(img, t.recolor); t.loaded = true; t.loadedAt = performance.now(); this.redraw(); };
    img.onerror = () => { if (t.img !== img) return; t.error = true; t.retryAt = performance.now() + 4000 * t.tries; if (!t.overlay) { if (navigator.onLine !== false && this.layer.backup && this.tileWatch.error()) this._failover(); this.emit("tileerror", { tile: t }); } };
    img.src = t.url;
  }
  _evict() {
    if (this.tiles.size <= CACHE_MAX) return;
    for (const [k, t] of this.tiles) {
      if (this.tiles.size <= CACHE_MAX * 0.85) break;
      if (t.frame >= this.frameNo - 1) continue;
      if (!t.loaded && t.img && !t.gen) { t.img.onload = t.img.onerror = null; t.img.src = ""; }
      this.tiles.delete(k);
    }
  }
  // Cancels downloads for tiles that scrolled out of view before arriving.
  _cancelStale() {
    for (const [k, t] of this.tiles) {
      if (!t.loaded && !t.error && t.img && t.frame < this.frameNo - 30) {
        if (!t.gen) { t.img.onload = t.img.onerror = null; t.img.src = ""; }
        this.tiles.delete(k);
      }
    }
  }
  clearTiles() { for (const t of this.tiles.values()) if (t.img && !t.gen) { t.img.onload = t.img.onerror = null; } this.tiles.clear(); this.redraw(); }
  // Drops the cached tiles of one layer (e.g. after the settings of a generated overlay change).
  clearLayerTiles(id) { for (const k of [...this.tiles.keys()]) if (k.startsWith(id + "/") || k.startsWith(id + "@")) this.tiles.delete(k); this.redraw(); }

  // Draws one tile layer (the base map, or a transparent overlay on top).
  _renderTiles(now, L, overlay = false) {
    const ctx = this.ctx, dpr = this.dpr, W = this.W, H = this.H;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!overlay) { ctx.fillStyle = this.background || "#dcdcdc"; ctx.fillRect(0, 0, W, H); }
    // zoomOffset -1 with 512 px tiles: same sharpness, a quarter of the requests.
    const boost = this.bigLabels && !overlay && !L.noBoost ? 1 : 0;
    const tz = Math.max(0, Math.min(L.maxZoom, Math.round(this.zoom - boost) + (L.zoomOffset || 0)));
    const n = 2 ** tz;
    const scale = 2 ** (this.zoom - tz);
    // world (tile-pixel) coordinates at tz of the 4 screen corners
    const corners = [[0, 0], [W, 0], [W, H], [0, H]].map(([sx, sy]) => this._screenToWorld(sx, sy));
    const xs = corners.map((c) => c.x * n), ys = corners.map((c) => c.y * n);
    const x0 = Math.floor(Math.min(...xs)), x1 = Math.floor(Math.max(...xs));
    const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(n - 1, Math.floor(Math.max(...ys)));
    const cx = this.x * n, cy = this.y * n;
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-this.bearing * D2R);
    ctx.scale(scale, scale);
    ctx.translate(-cx * TILE, -cy * TILE);
    ctx.imageSmoothingEnabled = true;
    if (overlay && L.blend) ctx.globalCompositeOperation = L.blend;
    const base = overlay ? L.opacity ?? 1 : 1;
    const list = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) list.push([x, y, (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2]);
    list.sort((a, b) => a[2] - b[2]);
    if (list.length > 400) list.length = 400;
    const overlap = 0.5 / scale; // hide hairline seams between tiles
    let fading = false;
    for (const [x, y] of list) {
      const wx = ((x % n) + n) % n;
      const t = this._getTile(L, tz, wx, y, true);
      const dx = x * TILE, dy = y * TILE;
      let alpha = 1;
      if (t.loaded && !this.lowEnd) { alpha = Math.min(1, (now - t.loadedAt) / 160); if (alpha < 1) fading = true; }
      ctx.globalAlpha = base;
      if (!t.loaded || alpha < 1) this._drawFallback(tz, wx, y, dx, dy, L);
      if (t.loaded) {
        ctx.globalAlpha = alpha * base;
        ctx.drawImage(t.img, dx, dy, TILE + overlap, TILE + overlap);
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
    if (this.frameNo % 30 === 0) { this._evict(); this._cancelStale(); }
    return fading;
  }
  // Pyramid fallback: draw the nearest loaded ancestor (scaled up), else loaded children.
  _drawFallback(z, x, y, dx, dy, L) {
    const ctx = this.ctx;
    for (let d = 1; d <= Math.min(z, 8); d++) {
      const f = 2 ** d;
      const p = this._getTile(L, z - d, Math.floor(x / f), Math.floor(y / f), false);
      if (p && p.loaded) {
        const sz = (p.img.naturalWidth || p.img.width) / f;
        const sx = (x % f) * sz, sy = (y % f) * sz;
        ctx.drawImage(p.img, sx, sy, sz, sz, dx, dy, TILE + 0.5, TILE + 0.5);
        return;
      }
    }
    if (z + 1 <= L.maxZoom) {
      for (let i = 0; i < 4; i++) {
        const cx = x * 2 + (i & 1), cy = y * 2 + (i >> 1);
        const c = this._getTile(L, z + 1, cx, cy, false);
        if (c && c.loaded) ctx.drawImage(c.img, dx + (i & 1) * TILE / 2, dy + (i >> 1) * TILE / 2, TILE / 2 + 0.5, TILE / 2 + 0.5);
      }
    }
  }

  /* ------------------------------------------------ overlays & markers */
  // addLayer({ id, z, draw(ctx, map) }) - canvas overlays drawn above the tiles in CSS pixels.
  addLayer(layer) { this.removeLayer(layer.id); this.layers.push(layer); this.layers.sort((a, b) => (a.z || 0) - (b.z || 0)); this.redraw(); return layer; }
  removeLayer(id) { const i = this.layers.findIndex((l) => l.id === id); if (i >= 0) { this.layers.splice(i, 1); this.redraw(); } }
  _renderOverlays() {
    const ctx = this.ctx;
    for (const l of this.layers) {
      if (l.hidden) continue;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.save();
      try { l.draw(ctx, this); } catch (e) { console.error("layer", l.id, e); }
      ctx.restore();
    }
  }
  // addMarker({ lon, lat, el, z }) → handle with setLngLat(lon, lat) and remove()
  addMarker(m) {
    m.el.classList.add("fm-marker");
    if (m.z) m.el.style.zIndex = m.z;
    this.markerLayer.append(m.el);
    m.setLngLat = (lon, lat) => { m.lon = lon; m.lat = lat; this.redraw(); return m; };
    m.remove = () => { m.el.remove(); this.markers.delete(m); };
    this.markers.add(m);
    this.redraw();
    return m;
  }
  _placeMarkers() {
    for (const m of this.markers) {
      const [x, y] = this.project(m.lon, m.lat);
      const out = x < -60 || y < -60 || x > this.W + 60 || y > this.H + 60;
      if (out !== m._hidden) { m.el.style.display = out ? "none" : ""; m._hidden = out; }
      if (!out) m.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }
  _updateScale() {
    const units = this.units ? this.units() : "metric";
    this._scaleUnits = units;
    const { px, label } = niceScale(this.metersPerPixel(), 110, units);
    this.scaleEl.style.width = Math.round(px) + "px";
    this.scaleEl.textContent = label;
  }

  /* ------------------------------------------------ camera moves */
  // Sets the camera immediately without cancelling running animations
  // (used by GPS follow every frame). offset as in easeTo.
  jumpTo(o) {
    if (o.zoom != null) this.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, o.zoom));
    if (o.bearing != null) this.bearing = o.bearing;
    if (o.center) {
      const p = project(o.center[0], clampLat(o.center[1]));
      let x = p.x, y = p.y;
      if (o.offset && (o.offset[0] || o.offset[1])) {
        const ws = this.worldSize, t = this.bearing * D2R, c = Math.cos(t), s = Math.sin(t);
        x -= (o.offset[0] * c - o.offset[1] * s) / ws;
        y -= (o.offset[0] * s + o.offset[1] * c) / ws;
      }
      this.x = x; this.y = y;
    }
    this._clampState();
    this._moved = true;
    if (!this._inFrame) this.redraw();
  }
  stop() { if (this.anim) { this.anim = null; this.emit("animstop"); } }
  // Pans by screen pixels (positive dx moves the map content left, i.e. view goes right).
  panBy(dx, dy, animate = true) {
    const ws = this.worldSize, t = this.bearing * D2R, c = Math.cos(t), s = Math.sin(t);
    const tx = this.x + (dx * c - dy * s) / ws, ty = this.y + (dx * s + dy * c) / ws;
    if (!animate) { this.x = tx; this.y = ty; this._changed(); return; }
    const ll = unproject(tx, ty);
    this.easeTo({ center: [ll.lon, ll.lat], duration: 250 });
  }
  zoomAround(sx, sy, z) {
    const before = this._screenToWorld(sx, sy);
    this.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
    const after = this._screenToWorld(sx, sy);
    this.x += before.x - after.x; this.y += before.y - after.y;
    this._changed();
  }
  zoomIn(d = 1, at) { this.easeTo({ zoom: Math.round(this.zoom + d * 0.999), around: at, duration: 300 }); }
  zoomOut(d = 1, at) { this.easeTo({ zoom: Math.round(this.zoom - d * 0.999), around: at, duration: 300 }); }
  resetNorth() { this.easeTo({ bearing: 0, duration: 400 }); }

  // easeTo({ center:[lon,lat], zoom, bearing, duration, offset:[dx,dy], around:[sx,sy], linear })
  // offset: where the target centre should appear, relative to the container centre.
  easeTo(o) {
    this.stop();
    const z0 = this.zoom, b0 = this.bearing, x0 = this.x, y0 = this.y;
    const z1 = o.zoom != null ? Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, o.zoom)) : z0;
    const b1 = o.bearing != null ? o.bearing : b0;
    const db = angleDiff(b0, b1);
    let x1 = x0, y1 = y0;
    if (o.center) {
      const p = project(o.center[0], clampLat(o.center[1]));
      x1 = p.x; y1 = p.y;
      if (o.offset && (o.offset[0] || o.offset[1])) {
        const ws = TILE * 2 ** z1, t = b1 * D2R, c = Math.cos(t), s = Math.sin(t);
        x1 -= (o.offset[0] * c - o.offset[1] * s) / ws;
        y1 -= (o.offset[0] * s + o.offset[1] * c) / ws;
      }
      if (x1 - x0 > 0.5) x1 -= 1; else if (x0 - x1 > 0.5) x1 += 1;
    }
    let around = null;
    if (o.around && !o.center) around = { s: o.around, w: this._screenToWorld(o.around[0], o.around[1]) };
    const duration = o.duration ?? 500;
    // Long hops zoom out in the middle so the move stays readable.
    const distPx = Math.hypot(x1 - x0, y1 - y0) * TILE * 2 ** Math.min(z0, z1);
    const bump = o.center && distPx > Math.max(this.W, this.H) * 1.5 ? Math.min(Math.log2(distPx / Math.max(this.W, this.H)) + 0.5, Math.min(z0, z1) - 1.5) : 0;
    const dur = reducedMotion() ? 0 : bump > 0 ? Math.max(duration, Math.min(2200, 700 + bump * 180)) : duration;
    if (dur <= 0) { this.x = x1; this.y = y1; this.zoom = z1; this.bearing = b1; this._changed(); return; }
    const start = performance.now();
    const step = (now) => {
      const r = Math.min(1, (now - start) / dur);
      const k = o.linear ? r : ease(r);
      this.zoom = z0 + (z1 - z0) * k - (bump > 0 ? bump * Math.sin(Math.PI * k) : 0);
      this.bearing = b0 + db * k;
      if (around) {
        const after = this._screenToWorld(around.s[0], around.s[1]);
        this.x += around.w.x - after.x; this.y += around.w.y - after.y;
      } else if (o.center) {
        // interpolate in a zoom-aware way so the target doesn't overshoot when zooming in
        this.x = x0 + (x1 - x0) * k; this.y = y0 + (y1 - y0) * k;
      }
      this._clampState();
      this._moved = true;
      if (r >= 1) { this.anim = null; return false; }
      return true;
    };
    this.anim = step;
    this.redraw();
  }

  // fitBounds([w,s,e,n], { padding: {top,right,bottom,left}|number, maxZoom, duration })
  fitBounds(b, o = {}) {
    const pad = typeof o.padding === "number" ? { top: o.padding, right: o.padding, bottom: o.padding, left: o.padding } : { top: 40, right: 40, bottom: 40, left: 40, ...(o.padding || {}) };
    const a = project(b[0], b[3]), c = project(b[2], b[1]);
    const w = Math.max(1e-9, Math.abs(c.x - a.x)), hh = Math.max(1e-9, Math.abs(c.y - a.y));
    const aw = Math.max(40, this.W - pad.left - pad.right), ah = Math.max(40, this.H - pad.top - pad.bottom);
    let z = Math.log2(Math.min(aw / (w * TILE), ah / (hh * TILE)));
    z = Math.min(o.maxZoom ?? 17, z);
    const mid = unproject((a.x + c.x) / 2, (a.y + c.y) / 2);
    this.easeTo({ center: [mid.lon, mid.lat], zoom: z, bearing: 0, duration: o.duration ?? 600,
      offset: [(pad.left - pad.right) / 2, (pad.top - pad.bottom) / 2] });
  }

  /* ------------------------------------------------ input */
  _bind() {
    const el = this.el;
    const pointers = new Map();
    let pan = null, pinch = null, lastTap = null, longT = 0, twoTap = null;
    const pos = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const startPan = (p) => { pan = { last: p, start: p, moved: false, samples: [{ t: performance.now(), p }] }; };
    const startPinch = () => {
      const [a, b] = [...pointers.values()];
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      pinch = { d0: Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, a0: Math.atan2(b[1] - a[1], b[0] - a[0]), z0: this.zoom, b0: this.bearing,
        w: this._screenToWorld(mid[0], mid[1]), rotating: false, rotOff: 0, moved: false };
    };
    const userStart = () => { if (!this._gesture) { this._gesture = true; this.stop(); this.emit("dragstart"); } };

    el.addEventListener("pointerdown", (e) => {
      if (!this.interactive || (e.pointerType === "mouse" && e.button !== 0)) return;
      if (e.target.closest(".fm-marker") && e.target.closest(".fm-marker").dataset.interactive) return;
      el.focus({ preventScroll: true });
      try { el.setPointerCapture(e.pointerId); } catch {}
      const p = pos(e);
      pointers.set(e.pointerId, p);
      this.stop();
      cancelAnimationFrame(this._inertia);
      if (pointers.size === 1) {
        startPan(p);
        clearTimeout(longT);
        if (e.pointerType !== "mouse") longT = setTimeout(() => {
          if (pan && !pan.moved && pointers.size === 1) {
            pan.long = true;
            navigator.vibrate && navigator.vibrate(15);
            this.emit("longpress", { point: p, lngLat: this.unproject(p[0], p[1]) });
          }
        }, 550);
      } else if (pointers.size === 2) {
        clearTimeout(longT);
        pan = null;
        startPinch();
        twoTap = { t: performance.now() };
      }
    });
    el.addEventListener("pointermove", (e) => {
      if (!pointers.has(e.pointerId)) return;
      const p = pos(e);
      pointers.set(e.pointerId, p);
      if (pointers.size === 1 && pan) {
        const dx = p[0] - pan.last[0], dy = p[1] - pan.last[1];
        if (!pan.moved && Math.hypot(p[0] - pan.start[0], p[1] - pan.start[1]) < (e.pointerType === "mouse" ? 3 : 8)) return;
        if (!pan.moved) { pan.moved = true; clearTimeout(longT); userStart(); el.classList.add("grabbing"); }
        pan.last = p;
        this.panBy(-dx, -dy, false);
        const now = performance.now();
        pan.samples.push({ t: now, p });
        while (pan.samples.length > 2 && now - pan.samples[0].t > 100) pan.samples.shift();
      } else if (pointers.size === 2 && pinch) {
        const [a, b] = [...pointers.values()];
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        let dAng = (ang - pinch.a0) * 180 / Math.PI;
        dAng = ((dAng + 540) % 360) - 180;
        if (!pinch.moved && (Math.abs(d - pinch.d0) > 6 || Math.abs(dAng) > 4)) { pinch.moved = true; userStart(); }
        if (!pinch.moved) return;
        if (!pinch.rotating && Math.abs(dAng) > 12 && this.rotatable !== false) { pinch.rotating = true; pinch.rotOff = dAng > 0 ? 12 : -12; }
        this.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, pinch.z0 + Math.log2(d / pinch.d0)));
        if (pinch.rotating) this.bearing = normDeg(pinch.b0 - (dAng - pinch.rotOff));
        // keep the world point that started under the fingers under them
        const now = this._screenToWorld(mid[0], mid[1]);
        this.x += pinch.w.x - now.x; this.y += pinch.w.y - now.y;
        this._changed();
      }
    });
    const end = (e) => {
      if (!pointers.has(e.pointerId)) return;
      const p = pos(e);
      const wasTwo = pointers.size === 2;
      pointers.delete(e.pointerId);
      clearTimeout(longT);
      el.classList.remove("grabbing");
      if (wasTwo) {
        // two-finger tap → zoom out
        if (twoTap && pinch && !pinch.moved && performance.now() - twoTap.t < 300 && e.type === "pointerup") this.zoomOut(1);
        twoTap = null; pinch = null;
        const rest = [...pointers.values()][0];
        if (rest) { startPan(rest); pan.moved = true; }
        return;
      }
      if (pointers.size) return;
      const g = pan; pan = null;
      if (!g) { this._endGesture(); return; }
      if (g.moved) {
        // inertia
        const s = g.samples, first = s[0], last = s[s.length - 1];
        const dt = last.t - first.t;
        if (dt > 0 && performance.now() - last.t < 60 && e.type === "pointerup" && !reducedMotion()) {
          let vx = (last.p[0] - first.p[0]) / dt, vy = (last.p[1] - first.p[1]) / dt;
          const sp = Math.hypot(vx, vy);
          if (sp > 0.25) {
            const max = 4; if (sp > max) { vx *= max / sp; vy *= max / sp; }
            let prev = performance.now();
            const tick = (now) => {
              const ddt = Math.min(40, now - prev); prev = now;
              this.panBy(-vx * ddt, -vy * ddt, false);
              const k = Math.exp(-ddt / 300); vx *= k; vy *= k;
              if (Math.hypot(vx, vy) > 0.02 && !this.anim) this._inertia = requestAnimationFrame(tick);
              else this._endGesture();
            };
            this._inertia = requestAnimationFrame(tick);
            return;
          }
        }
        this._endGesture();
        return;
      }
      this._endGesture();
      if (g.long || e.type !== "pointerup") return;
      // a tap
      const now = performance.now();
      const lngLat = this.unproject(p[0], p[1]);
      if (lastTap && now - lastTap.t < 320 && Math.hypot(p[0] - lastTap.p[0], p[1] - lastTap.p[1]) < 30) {
        lastTap = null;
        this.emit("dblclick", { point: p, lngLat });
        if (this.doubleClickZoom) e.shiftKey ? this.zoomOut(1, p) : this.zoomIn(1, p);
        return;
      }
      lastTap = { t: now, p };
      this.emit("click", { point: p, lngLat, originalEvent: e });
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("lostpointercapture", (e) => { if (pointers.has(e.pointerId)) end(e); });
    el.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      if (!this.interactive) return;
      if (e.pointerType && e.pointerType !== "mouse") return; // handled by long-press
      const p = pos(e);
      if (pointers.size) return;
      this.emit("longpress", { point: p, lngLat: this.unproject(p[0], p[1]), mouse: true, clientX: e.clientX, clientY: e.clientY });
    });

    // Wheel / trackpad zoom, smoothed toward a target zoom around the cursor.
    let wheel = null;
    el.addEventListener("wheel", (e) => {
      if (!this.interactive) return;
      e.preventDefault();
      const p = pos(e);
      let dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
      // ctrlKey = trackpad pinch; small pixel deltas = trackpad scroll; big ones = mouse wheel notches
      const dz = e.ctrlKey ? -dy * 0.02 : Math.abs(dy) < 40 ? -dy * 0.01 : -dy / 160;
      if (!wheel || performance.now() - wheel.t > 300) { this.stop(); wheel = { target: this.zoom }; userStart(); this._gesture = false; }
      wheel.t = performance.now();
      wheel.target = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, wheel.target + Math.max(-1.2, Math.min(1.2, dz))));
      wheel.p = p;
      const w = wheel;
      this.anim = () => {
        const diff = w.target - this.zoom;
        if (Math.abs(diff) < 0.003) { this.zoomAround(w.p[0], w.p[1], w.target); return false; }
        this.zoomAround(w.p[0], w.p[1], this.zoom + diff * 0.3);
        return true;
      };
      this.redraw();
    }, { passive: false });
  }
  _endGesture() { if (this._gesture) { this._gesture = false; this._moved = true; this.redraw(); } }
}

// Recolour one pixel (pure, so tests can check label contrast). "dark" flips
// lightness but keeps hue (water stays blue, parks green), then dims; "light"
// is a pale, muted grey. Labels: the light style used to lift every tone by
// the same 30 %, which washed street and place names (dark grey, thin and
// anti-aliased) into the pale background so they were barely visible. Now
// only the light tones (land, roads, buildings) are lifted; dark tones (text,
// outlines, icons) keep their darkness, so names stay readable. The dark
// style keeps dark tones (inverted label halos) dark and pushes the inverted
// text a little brighter for the same reason.
const setOut = (out, x, y, z) => { out[0] = x; out[1] = y; out[2] = z; return out; };
export function recolorPixel(r, gr, b, mode, out = [0, 0, 0]) {
  if (mode === "contrast") {
    const y = 0.3 * r + 0.59 * gr + 0.11 * b, mx = Math.max(r, gr, b), mn = Math.min(r, gr, b), sat = mx - mn;
    if (sat > 28) { // coloured areas (water, parks, major roads): deepen and saturate
      const k = 1.6; return setOut(out, (r - y) * k + y * 0.78, (gr - y) * k + y * 0.78, (b - y) * k + y * 0.78);
    }
    if (y > 200) return setOut(out, 255, 255, 255); // background → white
    const v = Math.max(0, (y - 70) * 1.9), o = v > 190 ? 235 : v; // lines + text → near black
    return setOut(out, o, o, o);
  }
  if (mode === "dark") {
    const shift = 255 - Math.max(r, gr, b) - Math.min(r, gr, b); // HSL lightness inversion
    const x = (r + shift) * 0.82 + 8, y = (gr + shift) * 0.82 + 10, z = (b + shift) * 0.82 + 16;
    const l = 0.3 * x + 0.59 * y + 0.11 * z;
    const k = l > 120 ? Math.min(1.12, 1 + (l - 120) / 800) : 1; // brighten inverted text
    return setOut(out, Math.min(255, x * k), Math.min(255, y * k), Math.min(255, z * k));
  }
  const y = 0.3 * r + 0.59 * gr + 0.11 * b;
  // Muted colour, then lift factor: 0.7 for light tones (y >= 190), easing to 1 (unchanged) for dark ones (y <= 120).
  const keep = Math.max(0, Math.min(1, (190 - y) / 70));
  const k = 0.7 + 0.3 * keep;
  return setOut(out, 255 - (255 - (y * 0.75 + r * 0.25)) * k, 255 - (255 - (y * 0.75 + gr * 0.25)) * k, 255 - (255 - (y * 0.75 + b * 0.25)) * k);
}

// Recolour a tile on a canvas (see recolorPixel).
export function recolorTile(img, mode) {
  try {
    const c = document.createElement("canvas");
    c.width = img.naturalWidth || TILE; c.height = img.naturalHeight || TILE;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data, o = [0, 0, 0];
    for (let i = 0; i < p.length; i += 4) {
      recolorPixel(p[i], p[i + 1], p[i + 2], mode, o);
      p[i] = o[0]; p[i + 1] = o[1]; p[i + 2] = o[2];
    }
    g.putImageData(d, 0, 0);
    return c;
  } catch { return img; } // tainted canvas etc.: show the original
}
