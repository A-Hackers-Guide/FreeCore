// Measure distance (and area when the shape is closed). Tap the map to add
// points, drag points to move them, tap a point to remove it, tap the first
// point to close the shape.
import { h, clear, fmt, settings } from "../core/core.js";
import { haversine, polygonArea, formatLatLon } from "./geo.js";
import { app, ico, ibtn, header, copyText } from "./ui.js";
import { mi } from "./icons.js";
import { elevationDialog } from "./draw.js";

function areaText(m2) {
  if (settings.get("units") === "imperial") {
    const acres = m2 / 4046.856;
    return acres >= 640 ? (m2 / 2589988).toFixed(2) + " sq mi" : acres >= 1 ? acres.toFixed(acres < 10 ? 2 : 1) + " acres" : Math.round(m2 * 10.7639).toLocaleString() + " sq ft";
  }
  return m2 >= 1e6 ? (m2 / 1e6).toFixed(m2 < 1e7 ? 2 : 1) + " km²" : m2 >= 1e4 ? (m2 / 1e4).toFixed(2) + " ha" : Math.round(m2).toLocaleString() + " m²";
}

export function measureView(params, query, isCurrent) {
  app.view("measure", "peek", { peek: 196 });
  app.setSearchText("");
  const map = app.map;
  const pts = [];
  let closed = false;
  let handles = [];
  if (app.measureStart) { pts.push(app.measureStart); app.measureStart = null; }
  app.mode = "measure";
  map.doubleClickZoom = false;
  app.root.classList.add("measuring");

  const total = () => { let d = 0; for (let i = 1; i < pts.length; i++) d += haversine(pts[i - 1], pts[i]); if (closed && pts.length > 2) d += haversine(pts[pts.length - 1], pts[0]); return d; };

  map.addLayer({
    id: "measure", z: 30,
    draw(ctx, m) {
      if (!pts.length) return;
      const xy = pts.map((p) => m.project(p[0], p[1]));
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      if (closed && pts.length > 2) {
        ctx.beginPath(); xy.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
        ctx.fillStyle = "rgba(31,157,107,.18)"; ctx.fill();
      }
      const path = () => { ctx.beginPath(); xy.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (closed && pts.length > 2) ctx.closePath(); };
      path(); ctx.lineWidth = 6; ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.setLineDash([]); ctx.stroke();
      path(); ctx.lineWidth = 3; ctx.strokeStyle = app.accent; ctx.setLineDash([10, 7]); ctx.stroke();
      ctx.setLineDash([]);
      // segment labels
      ctx.font = "600 12px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const segs = [];
      for (let i = 1; i < pts.length; i++) segs.push([i - 1, i]);
      if (closed && pts.length > 2) segs.push([pts.length - 1, 0]);
      for (const [a, b] of segs) {
        const [x1, y1] = xy[a], [x2, y2] = xy[b];
        if (Math.hypot(x2 - x1, y2 - y1) < 70) continue;
        const label = fmt.distance(haversine(pts[a], pts[b]));
        const w = ctx.measureText(label).width + 10, x = (x1 + x2) / 2, y = (y1 + y2) / 2;
        ctx.fillStyle = "rgba(20,22,28,.82)"; roundRect(ctx, x - w / 2, y - 10, w, 20, 6); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.fillText(label, x, y + 0.5);
      }
    },
  });

  const placeHandles = () => {
    handles.forEach((m) => m.remove());
    handles = pts.map((p, i) => {
      const el = h("div.fm-vertex" + (i === 0 ? ".first" : ""), { dataset: { interactive: "1" }, role: "button", tabindex: "-1",
        title: i === 0 && pts.length > 2 ? "Tap to close the shape, drag to move" : "Drag to move, tap to remove" });
      let drag = null;
      el.addEventListener("pointerdown", (e) => {
        e.stopPropagation(); e.preventDefault();
        el.setPointerCapture(e.pointerId);
        drag = { x: e.clientX, y: e.clientY, moved: false };
      });
      el.addEventListener("pointermove", (e) => {
        if (!drag) return;
        if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
        drag.moved = true;
        const r = map.el.getBoundingClientRect();
        const ll = map.unproject(e.clientX - r.left, e.clientY - r.top);
        pts[i] = ll; mk.setLngLat(ll[0], ll[1]);
        update(false);
      });
      el.addEventListener("pointerup", () => {
        if (!drag) return;
        const d = drag; drag = null;
        if (d.moved) return;
        if (i === 0 && pts.length > 2 && !closed) { closed = true; update(); return; }
        pts.splice(i, 1);
        if (pts.length < 3) closed = false;
        update();
      });
      const mk = map.addMarker({ lon: p[0], lat: p[1], el, z: 6 });
      return mk;
    });
  };

  const totalEl = h("div.fm-mtotal");
  const areaEl = h("div.fm-marea");
  const segEl = h("ol.fm-msegs");
  const undoBtn = h("button.btn.sm", { type: "button", onclick: () => { if (closed) closed = false; else pts.pop(); update(); } }, ico("undo"), "Undo");
  const closeBtn = h("button.btn.sm", { type: "button", onclick: () => { closed = !closed; update(); } }, ico("polygon"), "Close shape");
  const clearBtn = h("button.btn.sm", { type: "button", onclick: () => { pts.length = 0; closed = false; update(); } }, ico("delete"), "Clear");
  const copyBtn = ibtn("copy", "Copy measurement", () => copyText(`${fmt.distance(total())}${closed && pts.length > 2 ? ", area " + areaText(polygonArea(pts)) : ""}`, "Measurement copied"), "sm");
  const elevBtn = h("button.btn.sm", { type: "button", onclick: () => elevationDialog(closed ? [...pts, pts[0]] : pts.slice()) }, ico("terrain"), "Elevation");
  const node = h("div.fm-measure",
    header("Measure distance", { onClose: () => app.back() }),
    h("div.fm-mresult", h("div.grow", totalEl, areaEl), copyBtn),
    h("div.row.wrap.fm-gap", undoBtn, closeBtn, clearBtn, elevBtn),
    segEl);

  function update(handlesToo = true) {
    const n = pts.length;
    totalEl.textContent = n < 2 ? (n ? "Tap the next point" : "Tap the map to start measuring") : (closed && n > 2 ? "Perimeter " : "") + fmt.distance(total());
    areaEl.textContent = closed && n > 2 ? "Area " + areaText(polygonArea(pts)) : n >= 2 ? `${n} points · drag to move, tap a point to remove it` : "";
    undoBtn.disabled = !n; clearBtn.disabled = !n;
    closeBtn.disabled = n < 3;
    elevBtn.disabled = n < 2;
    closeBtn.innerHTML = mi("polygon") + `<span>${closed ? "Open shape" : "Close shape"}</span>`;
    clear(segEl);
    if (n >= 2) {
      let acc = 0;
      for (let i = 1; i < n; i++) { const d = haversine(pts[i - 1], pts[i]); acc += d; segEl.append(h("li", h("span.grow", `Point ${i} → ${i + 1}`), h("span.muted", fmt.distance(d)), h("b", fmt.distance(acc)))); }
      if (closed && n > 2) { const d = haversine(pts[n - 1], pts[0]); acc += d; segEl.append(h("li", h("span.grow", `Point ${n} → 1`), h("span.muted", fmt.distance(d)), h("b", fmt.distance(acc)))); }
    }
    if (handlesToo) placeHandles();
    map.redraw();
  }

  app.onMapClick = (e) => {
    if (closed) { closed = false; }
    pts.push(e.lngLat);
    update();
    return true;
  };
  app.onLeave(() => {
    map.removeLayer("measure");
    handles.forEach((m) => m.remove());
    app.mode = null;
    map.doubleClickZoom = true;
    app.root.classList.remove("measuring");
  });
  update();
  void isCurrent; void formatLatLon;
  return node;
}

function roundRect(ctx, x, y, w, h2, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h2, r); ctx.arcTo(x + w, y + h2, x, y + h2, r);
  ctx.arcTo(x, y + h2, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
