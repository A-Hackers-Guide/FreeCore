// Share a list of places as a link or a file, with no server: the whole list
// travels inside the link's #fragment (never sent to any web server), packed
// as compact JSON, deflated when the browser supports CompressionStream, and
// base64url-encoded. Pure functions (no DOM) so they can be tested in node.

export const LINK_MAX = 7500; // longer links break in some chat apps; offer a file instead
const r5 = (v) => Math.round(+v * 1e5) / 1e5;
const clip = (s, n) => String(s || "").slice(0, n);

// Compact form: { v, n, i, c, p: [[name, lat, lon, osm?, note?, address?]] }
export function packList(list, places) {
  return {
    v: 1, n: clip(list.name, 80) || "Shared list", i: list.icon || "bookmark", c: list.color || "",
    p: places.filter((p) => isFinite(p.lat) && isFinite(p.lon)).slice(0, 2000).map((p) => {
      const row = [clip(p.name, 120), r5(p.lat), r5(p.lon), p.osm || 0, clip(p.note, 280), clip(p.address, 160)];
      while (row.length > 3 && !row[row.length - 1]) row.pop();
      return row;
    }),
  };
}

const ICON_OK = /^[a-zA-Z0-9]{1,24}$/, COLOR_OK = /^#[0-9a-fA-F]{3,8}$/, OSM_OK = /^[NWR]\d{1,12}$/;
// Validates untrusted input (a link anyone could craft) into safe records.
export function unpackList(o) {
  if (!o || typeof o !== "object" || !Array.isArray(o.p)) throw new Error("This doesn't look like a shared FreeMaps list.");
  const places = [];
  for (const row of o.p.slice(0, 2000)) {
    if (!Array.isArray(row)) continue;
    const lat = +row[1], lon = +row[2];
    if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    places.push({ name: clip(row[0], 120) || "Place", lat, lon, osm: OSM_OK.test(row[3]) ? row[3] : null, note: clip(row[4], 280), address: clip(row[5], 160) });
  }
  return { list: { name: clip(o.n, 80) || "Shared list", icon: ICON_OK.test(o.i) ? o.i : "bookmark", color: COLOR_OK.test(o.c) ? o.c : "" }, places };
}

export function b64urlEncode(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function b64urlDecode(str) {
  const s = atob(String(str).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

// A link is untrusted: its code may be at most CODE_MAX characters, and a
// compressed one may unpack to at most UNPACKED_MAX bytes (a few kB of
// deflated zeros would otherwise unpack to gigabytes and freeze the tab).
// A full 2,000-place list is well under 1 MB of JSON.
export const CODE_MAX = 2 * 1024 * 1024, UNPACKED_MAX = 4 * 1024 * 1024;
async function pipe(bytes, stream, max = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > max) { try { await reader.cancel(); } catch {} throw new Error("too large"); }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
const canZip = () => typeof CompressionStream === "function" && typeof DecompressionStream === "function";

// → "z…" (deflated) or "j…" (plain), whichever is shorter.
export async function encodeList(list, places) {
  const json = new TextEncoder().encode(JSON.stringify(packList(list, places)));
  let best = "j" + b64urlEncode(json);
  if (canZip()) {
    try { const z = "z" + b64urlEncode(await pipe(json, new CompressionStream("deflate-raw"))); if (z.length < best.length) best = z; } catch {}
  }
  return best;
}
export async function decodeList(code) {
  code = typeof code === "string" ? code.trim() : "";
  if (code.length > CODE_MAX) throw new Error("This list link is too long to open. Ask for the list as a file instead.");
  const kind = code[0], body = code.slice(1);
  let bytes;
  try { bytes = b64urlDecode(body); } catch { throw new Error("This list link is damaged (it may have been cut short)."); }
  if (kind === "z") {
    if (!canZip()) throw new Error("This browser can't open compressed list links. Ask for the list as a file instead.");
    try { bytes = await pipe(bytes, new DecompressionStream("deflate-raw"), UNPACKED_MAX); }
    catch (e) { throw new Error(e && e.message === "too large" ? "This list is too large to open from a link." : "This list link is damaged (it may have been cut short)."); }
  } else if (kind === "j" && bytes.length > UNPACKED_MAX) { throw new Error("This list is too large to open from a link.");
  } else if (kind !== "j") throw new Error("This doesn't look like a shared FreeMaps list.");
  let o;
  try { o = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new Error("This list link is damaged (it may have been cut short)."); }
  return unpackList(o);
}
