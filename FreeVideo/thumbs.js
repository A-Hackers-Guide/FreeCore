// Object URLs for your own videos' pictures (generated frame or sidecar
// poster): one per video, revoked when the picture changes or the video is
// removed. Its own tiny module so Home can show thumbnails without loading
// the whole local library code (local.js re-exports these).

import { objectURL } from "./safe.js";
// id -> { k, url }
const thumbURLs = new Map();
export function thumbURL(rec) {
  const img = rec && (rec.art || rec.thumb); // a sidecar poster wins over the generated frame
  if (!img) return "";
  const k = (rec.art ? "a" : "t") + img.size;
  const cur = thumbURLs.get(rec.id);
  if (cur && cur.k === k) return cur.url;
  if (cur) URL.revokeObjectURL(cur.url);
  const url = objectURL(img);
  thumbURLs.set(rec.id, { k, url });
  return url;
}
export function revokeThumb(id) { const cur = thumbURLs.get(id); if (cur) { URL.revokeObjectURL(cur.url); thumbURLs.delete(id); } }
