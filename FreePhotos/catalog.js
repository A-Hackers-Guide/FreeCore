// Library catalog as CSV (pure, no DOM): one row per photo / video with the
// facts FreePhotos knows (dates, camera settings, location, rating, tags,
// albums). Made on this device; the user saves it wherever they like.
import { shutterText } from "./exif.js";

export const CATALOG_COLUMNS = [
  ["name", "Name"], ["kind", "Type"], ["taken", "Taken"], ["added", "Added"], ["width", "Width"], ["height", "Height"],
  ["size", "Bytes"], ["duration", "Seconds"], ["camera", "Camera"], ["lens", "Lens"], ["iso", "ISO"], ["fnumber", "Aperture"],
  ["exposure", "Shutter"], ["focal", "Focal length (mm)"], ["lat", "Latitude"], ["lon", "Longitude"], ["rating", "Rating"],
  ["flag", "Flag"], ["label", "Label"], ["favourite", "Favourite"], ["tags", "Tags"], ["albums", "Albums"], ["path", "Folder path"], ["edited", "Edited"],
];

// RFC 4180 quoting. Cells starting with = + - @ (or tab / CR) get a leading
// apostrophe so spreadsheet apps don't run them as formulas.
export function csvCell(v) {
  if (v == null) return "";
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

const pad = (n) => String(n).padStart(2, "0");
// Local "YYYY-MM-DD HH:MM:SS" (what a spreadsheet parses as a date).
export function localStamp(ms) {
  if (!(ms > 0)) return "";
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function catalogRow(it, albumNames = []) {
  const e = it.exif || {};
  const exp = e.exposure ? shutterText(e.exposure) : "";
  return {
    name: it.name || "", kind: it.kind === "video" ? "video" : "photo", taken: localStamp(it.taken), added: localStamp(it.added),
    width: it.w || "", height: it.h || "", size: it.size || "", duration: it.kind === "video" ? it.duration || "" : "",
    camera: it.camera || "", lens: e.lens || "", iso: e.iso || "", fnumber: e.fNumber ? "f/" + e.fNumber : "", exposure: exp,
    focal: e.focal || "", lat: it.gps && isFinite(it.gps.lat) ? (+it.gps.lat).toFixed(6) : "", lon: it.gps && isFinite(it.gps.lon) ? (+it.gps.lon).toFixed(6) : "",
    rating: it.rating || "", flag: it.flag || "", label: it.label || "", favourite: it.fav ? "yes" : "",
    tags: (it.tags || []).join("; "), albums: albumNames.join("; "), path: it.path || "", edited: it.edited || it.copyOf ? "yes" : "",
  };
}

// items: library items; albumsOf(id) → album names. includeGps false leaves location columns empty.
export function catalogCSV(items, { albumsOf = () => [], includeGps = true, columns = CATALOG_COLUMNS } = {}) {
  const lines = [columns.map(([, label]) => csvCell(label)).join(",")];
  for (const it of items) {
    const row = catalogRow(it, albumsOf(it.id) || []);
    if (!includeGps) { row.lat = ""; row.lon = ""; }
    lines.push(columns.map(([k]) => csvCell(row[k])).join(","));
  }
  // BOM so spreadsheet apps read UTF-8 names correctly
  return "﻿" + lines.join("\r\n") + "\r\n";
}
