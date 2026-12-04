// Live radio decisions, pure (no DOM, no audio), tested in Node
// (tests/round8.test.mjs): what went wrong with a stream, what to tell you,
// and when to try again after the connection drops.

// HLS streams (.m3u8 playlists of short segments) only play where the browser
// supports HLS natively; MP3 / AAC / Ogg streams play everywhere.
export const isHlsUrl = (u) => /\.m3u8(\?|#|$)/i.test(String(u || ""));
export function streamKind(station = {}, url = "") {
  const u = url || station.url_resolved || station.url || "";
  if (station.hls || isHlsUrl(u)) return "hls";
  const c = String(station.codec || "").toLowerCase();
  if (/aac|mp4/.test(c) || /\.(aac|m4a)(\?|$)/i.test(u)) return "aac";
  if (/ogg|opus|vorbis|flac/.test(c) || /\.(ogg|opus|oga)(\?|$)/i.test(u)) return "ogg";
  return "mp3";
}

// Why a station stopped or never started.
//   offline     the device has no connection
//   dropped     it was playing and the connection went (or the server hung up)
//   insecure    an http-only stream, blocked on this https page
//   format      the browser can't decode this stream
//   hls         an HLS stream and this browser has no HLS support
//   unreachable it never started (dead link, server down, refused)
// o: { code (MediaError code or 0), online, played, upgraded, hls, canHls, ended, stalled }
export function radioFailure(o = {}) {
  if (o.online === false) return "offline";
  if (o.hls && o.canHls === false) return "hls";
  if (o.played && (o.ended || o.stalled || o.code === 2 || o.code === 0 || o.code == null)) return "dropped";
  if (o.upgraded && !o.played) return "insecure";
  if (o.code === 4 || o.code === 3) return o.played ? "dropped" : "format";
  return o.played ? "dropped" : "unreachable";
}
// Worth retrying the same station (rather than moving on to another one)?
export const shouldReconnect = (kind) => kind === "offline" || kind === "dropped";

export function radioMessage(kind, name = "This station") {
  const n = `"${name}"`;
  switch (kind) {
    case "offline": return `You're offline. ${n} will reconnect when the connection is back.`;
    case "dropped": return `Lost the connection to ${n}. Reconnecting…`;
    case "insecure": return `${n} only streams over insecure HTTP, which browsers block on this page.`;
    case "format": return `${n} streams in a format this browser can't play.`;
    case "hls": return `${n} uses an HLS stream, which this browser can't play.`;
    case "gaveup": return `Couldn't reconnect to ${n}. Check your connection and press Play to try again.`;
    default: return `Couldn't connect to ${n}. The station may be off the air.`;
  }
}

// Back-off between reconnect attempts (ms); null = give up.
export const RECONNECT_DELAYS = [1000, 2500, 5000, 10000, 20000, 30000];
export const reconnectDelay = (attempt) => (attempt >= 0 && attempt < RECONNECT_DELAYS.length ? RECONNECT_DELAYS[attempt] : null);
// How long a live stream may sit buffering mid-play before we reconnect.
export const STALL_MS = 12000;
// How long a station may take to start before it counts as not responding.
export const START_TIMEOUT_MS = 20000;
