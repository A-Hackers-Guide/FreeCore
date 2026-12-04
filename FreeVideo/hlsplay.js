import { hlsErrorAction } from "./robust.js";

// HLS (.m3u8) playback: hls.js (vendored, Apache-2.0, loaded only when a
// stream needs it) wherever Media Source Extensions exist; the browser's own
// HLS player otherwise (phones and tablets with built-in HLS). Streams must allow CORS for hls.js.

let loading = null;
export const hasMSE = () => typeof window !== "undefined" && !!(window.MediaSource || window.ManagedMediaSource || window.WebKitMediaSource);
export const canNativeHls = () => { try { return !!document.createElement("video").canPlayType("application/vnd.apple.mpegurl"); } catch { return false; } };
export const isHlsURL = (u) => /\.m3u8(\?|#|$)/i.test(String(u || "")) || /[?&](format|type)=m3u8\b/i.test(String(u || ""));

export function loadHls() {
  if (typeof window !== "undefined" && window.Hls) return Promise.resolve(window.Hls);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = new URL("./vendor/hls.light.min.js", import.meta.url).href;
    s.async = true;
    s.onload = () => (window.Hls ? resolve(window.Hls) : reject(new Error("hls.js didn't load.")));
    s.onerror = () => { loading = null; reject(new Error("Couldn't load the HLS player (are you offline?).")); };
    document.head.append(s);
  });
  return loading;
}

// Attaches url to video. -> { hls (or null for native), destroy(), levels(), setLevel(i), level() }
// onFatal(message) is called when the stream can't be played.
export async function attachHls(video, url, { onFatal, onLevels, onStatus, startAt = -1, lowLatency = false } = {}) {
  const preferNative = !hasMSE() && canNativeHls();
  if (preferNative) {
    video.src = url;
    return { hls: null, native: true, destroy() {}, levels: () => [], setLevel() {}, level: () => -1 };
  }
  const Hls = await loadHls();
  if (!Hls.isSupported()) {
    if (canNativeHls()) { video.src = url; return { hls: null, native: true, destroy() {}, levels: () => [], setLevel() {}, level: () => -1 }; }
    throw new Error("This browser can't play HLS streams.");
  }
  const hls = new Hls({ enableWorker: true, lowLatencyMode: lowLatency, startPosition: startAt, backBufferLength: 60, maxBufferLength: 30, capLevelToPlayerSize: true });
  // Fatal errors: back-off retries (counters reset once fragments flow again),
  // wait for the connection when offline, media recovery then a codec swap.
  let mediaRetry = 0, netRetry = 0, swapped = false, timer = 0, dead = false, onOnline = null;
  const later = (ms, f) => { clearTimeout(timer); timer = setTimeout(() => { if (!dead) f(); }, ms); };
  hls.on(Hls.Events.ERROR, (_, data) => {
    if (!data || dead) return;
    const act = hlsErrorAction({ type: data.type, details: data.details, fatal: !!data.fatal, netRetry, mediaRetry, swapped,
      online: typeof navigator === "undefined" || navigator.onLine !== false, code: data.response && data.response.code });
    if (act.kind === "ignore") return;
    if (act.kind === "retry") { netRetry++; onStatus && onStatus("retry", netRetry); later(act.delay, () => hls.startLoad()); return; }
    if (act.kind === "reload") { netRetry++; onStatus && onStatus("retry", netRetry); later(act.delay, () => hls.loadSource(url)); return; }
    if (act.kind === "recover") { mediaRetry++; hls.recoverMediaError(); return; }
    if (act.kind === "swap") { swapped = true; try { hls.swapAudioCodec(); } catch {} hls.recoverMediaError(); return; }
    if (act.kind === "wait-online") {
      onStatus && onStatus("offline");
      if (!onOnline) {
        onOnline = () => { removeEventListener("online", onOnline); onOnline = null; if (dead) return; netRetry = 0; onStatus && onStatus("online"); hls.startLoad(); };
        addEventListener("online", onOnline);
      }
      return;
    }
    onFatal && onFatal(act.why, data);
  });
  hls.on(Hls.Events.FRAG_BUFFERED, () => { if (netRetry || mediaRetry) { netRetry = 0; mediaRetry = 0; onStatus && onStatus("ok"); } });
  hls.on(Hls.Events.MANIFEST_PARSED, () => onLevels && onLevels(hls.levels));
  hls.loadSource(url);
  hls.attachMedia(video);
  return {
    hls, native: false,
    destroy() { dead = true; clearTimeout(timer); if (onOnline) removeEventListener("online", onOnline); try { hls.destroy(); } catch {} },
    levels: () => (hls.levels || []).map((l, i) => ({ i, height: l.height || 0, bitrate: l.bitrate || 0, label: (l.height ? l.height + "p" : "Level " + (i + 1)) + (l.bitrate ? ` · ${(l.bitrate / 1e6).toFixed(1)} Mbps` : "") })),
    setLevel(i) { hls.currentLevel = i; },
    level: () => hls.autoLevelEnabled ? -1 : hls.currentLevel,
    get live() { return !!(hls.levels && hls.levels[hls.currentLevel >= 0 ? hls.currentLevel : 0] && hls.levels[hls.currentLevel >= 0 ? hls.currentLevel : 0].details && hls.levels[hls.currentLevel >= 0 ? hls.currentLevel : 0].details.live); },
    get liveEdge() { return hls.liveSyncPosition; },
  };
}
