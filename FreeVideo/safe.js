// Security helpers. Pure (no DOM), so they run in node tests too
// (tests/security.test.mjs). Everything that turns outside data into a link,
// a CSS url(), an object URL or an action from a watch-together peer goes
// through one of these.

const CTRL = /[\u0000-\u001f\u007f]/;

// An absolute http(s) URL, normalised by the URL parser, or "". The parser
// drops tabs and newlines inside the scheme, so "java\nscript:" is caught too.
export function webURL(u) {
  if (typeof u !== "string" || !u || u.length > 8192) return "";
  try {
    const x = new URL(u.trim());
    return x.protocol === "http:" || x.protocol === "https:" ? x.href : "";
  } catch { return ""; }
}
export const isWebURL = (u) => !!webURL(u);

// A link to another site (credits, licences, caption files): http(s) only.
export const externalHref = (u) => webURL(u);

// A link inside the app: only "#/..." routes (history, downloads, lists and
// anything else that was saved and may come back from an imported backup).
export function routeHref(u, fallback = "#/") {
  return typeof u === "string" && u.startsWith("#/") && u.length < 4096 && !CTRL.test(u) ? u : fallback;
}

// url("...") for a style attribute / custom property, or "" when the URL
// isn't a picture we'd load (http(s), blob: or a data: image). Quotes,
// brackets, backslashes and control characters are percent-encoded so the
// value can't end the string or the declaration.
export function cssURL(u) {
  const s = typeof u === "string" ? u.trim() : "";
  if (!s || s.length > 8192 || !/^(https?:\/\/|blob:|data:image\/(png|jpe?g|webp|gif|avif);)/i.test(s)) return "";
  return 'url("' + s.replace(/[\u0000-\u001f\u007f"'()\\ ]/g, (c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0").toUpperCase()) + '")';
}

// "16/9", "2/3", "1.85/1" or the fallback (the value goes into a style attribute).
export const safeRatio = (r, fallback = "16/9") => (typeof r === "string" && /^\d{1,5}(\.\d{1,4})?\/\d{1,5}(\.\d{1,4})?$/.test(r) ? r : fallback);

// String.fromCodePoint that never throws ("&#99999999;" in a description).
export const safeCodePoint = (n) => (Number.isInteger(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "");

/* ---------------------------------------------------------- object URLs */

// A blob: URL has the app's origin. If a picked file, a downloaded file or a
// sidecar picture were HTML or SVG and that URL were ever opened as a page
// ("open video in new tab", a stray link), its scripts would run as the app.
// Only media and plain picture types keep their type; everything else
// (including "", which browsers may sniff as HTML) becomes a download type.
// Media elements don't need the type: they read the bytes.
const INERT = /^(video|audio)\/[a-z0-9][\w.+-]*$|^image\/(jpeg|png|webp|gif|avif|bmp)$/;
export function inertType(type) {
  const t = String(type || "").split(";")[0].trim().toLowerCase();
  return INERT.test(t) ? t : "application/octet-stream";
}
export function inertBlob(blob) {
  if (!blob || typeof blob.slice !== "function") return blob;
  const t = inertType(blob.type);
  return t === String(blob.type || "").toLowerCase() ? blob : blob.slice(0, blob.size, t);
}
export const objectURL = (blob) => URL.createObjectURL(inertBlob(blob));

/* ------------------------------------------------------- watch together */

export const PEER_MAX_CHARS = 4096;
const PEER_SOURCES = /^\/watch\/(archive|nasa|commons|peertube|loc|local|jellyfin|channel|stream)\/[^/?#]{1,400}(\?[^#]{0,400})?$/;
// A route a friend's app may open on ours. Hash routes only (the page never
// leaves the app), known sources only, no direct links: "/watch/stream/u.…"
// carries an arbitrary URL, which would make this device contact a server the
// friend picked. -> the path, or "" (refused).
export function peerPath(p) {
  if (typeof p !== "string" || !PEER_SOURCES.test(p) || CTRL.test(p) || /[\s"'<>\\`]/.test(p)) return "";
  if (/^\/watch\/stream\/u\./i.test(p)) return "";
  return p;
}
const cleanText = (s, n) => (typeof s === "string" ? s.replace(/[\u0000-\u001f\u007f‪-‮⁦-⁩]/g, " ").trim().slice(0, n) : "");
const num = (x) => (typeof x === "number" && isFinite(x) ? x : null);

// One data-channel message (a string) -> a fresh, validated object or null.
// Only known types and fields survive; numbers are finite and in range, so
// "__proto__", huge rates and NaN positions never reach the player.
export function peerMessage(data) {
  if (typeof data !== "string" || data.length > PEER_MAX_CHARS) return null;
  let m;
  try { m = JSON.parse(data); } catch { return null; }
  if (!m || typeof m !== "object" || Array.isArray(m)) return null;
  switch (m.type) {
    case "ping": { const t0 = num(m.t0); return t0 == null ? null : { type: "ping", t0 }; }
    case "pong": { const t0 = num(m.t0), tr = num(m.tr); return t0 == null || tr == null ? null : { type: "pong", t0, tr }; }
    case "hello":
    case "open": {
      const path = peerPath(m.path);
      return { type: m.type, path, refused: !path && typeof m.path === "string" && m.path !== "", title: cleanText(m.title, 200) };
    }
    case "state": {
      const t = num(m.t), at = num(m.at), rate = num(m.rate);
      if (typeof m.key !== "string" || m.key.length > 600 || t == null || at == null) return null;
      return { type: "state", key: m.key, playing: m.playing === true, t: Math.max(0, Math.min(t, 1e7)), at,
        rate: rate == null ? 1 : Math.max(0.25, Math.min(4, rate)), periodic: m.periodic === true };
    }
    default: return null;
  }
}

// At most `n` events per `ms` (a peer flooding pings or states is ignored).
export function rateLimiter(n = 30, ms = 1000, now = () => Date.now()) {
  let start = 0, count = 0;
  return () => {
    const t = now();
    if (t - start >= ms) { start = t; count = 0; }
    return ++count <= n;
  };
}

/* ---------------------------------------------------- media server secret */

// The media server's session token is kept apart from the rest of the app's
// data so "Backup & move" files never contain it: the suite's backup takes
// localStorage keys matching /^freevideo\b/ ("_" is a word character, so
// "freevideo_…" is left out), while "Clear this app's data" removes every key
// that starts with "freevideo" followed by a non-alphanumeric character
// ("freevideo_…" included). tests/security.test.mjs checks both rules.
export const JF_SECRET_KEY = "freevideo_secret.jf";
// { server, token, userId, ... } -> { pub (saved with the app's data), secret (kept apart) }
export function splitServerSecret(info = {}) {
  const { token = "", ...pub } = info || {};
  return { pub, secret: token ? { server: pub.server || "", userId: pub.userId || "", token } : null };
}
// The token for this server record, only if it was issued for the same
// server and user (a restored backup pointing at another server never gets it).
export function serverToken(pub, secret) {
  if (!pub || !secret || typeof secret.token !== "string" || !secret.token) return "";
  return secret.server === pub.server && (secret.userId || "") === (pub.userId || "") ? secret.token : "";
}
