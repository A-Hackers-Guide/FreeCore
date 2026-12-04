// HLS (.m3u8) playback: hls.js (vendored, Apache-2.0, loaded only when a
// stream needs it) wherever Media Source Extensions exist; the browser's own
// HLS player otherwise (iPhone Safari). Streams must allow CORS for hls.js.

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
export async function attachHls(video, url, { onFatal, onLevels, startAt = -1, lowLatency = false } = {}) {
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
  let mediaRetry = 0, netRetry = 0;
  hls.on(Hls.Events.ERROR, (_, data) => {
    if (!data || !data.fatal) return;
    if (data.type === Hls.ErrorTypes.NETWORK_ERROR && netRetry < 2 && data.details !== "manifestLoadError") { netRetry++; hls.startLoad(); return; }
    if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetry < 2) { mediaRetry++; hls.recoverMediaError(); return; }
    const why = data.details === "manifestLoadError" || data.details === "manifestParsingError"
      ? (data.response && data.response.code ? `The stream answered ${data.response.code}.` : "The stream couldn't be loaded. Its server may not allow playback from web pages (CORS), or the link has expired.")
      : data.type === Hls.ErrorTypes.NETWORK_ERROR ? "The stream stopped loading (network or CORS error)."
      : "The stream couldn't be decoded by this browser.";
    onFatal && onFatal(why, data);
  });
  hls.on(Hls.Events.MANIFEST_PARSED, () => onLevels && onLevels(hls.levels));
  hls.loadSource(url);
  hls.attachMedia(video);
  return {
    hls, native: false,
    destroy() { try { hls.destroy(); } catch {} },
    levels: () => (hls.levels || []).map((l, i) => ({ i, height: l.height || 0, bitrate: l.bitrate || 0, label: (l.height ? l.height + "p" : "Level " + (i + 1)) + (l.bitrate ? ` · ${(l.bitrate / 1e6).toFixed(1)} Mbps` : "") })),
    setLevel(i) { hls.currentLevel = i; },
    level: () => hls.autoLevelEnabled ? -1 : hls.currentLevel,
    get live() { return !!(hls.levels && hls.levels[hls.currentLevel >= 0 ? hls.currentLevel : 0] && hls.levels[hls.currentLevel >= 0 ? hls.currentLevel : 0].details && hls.levels[hls.currentLevel >= 0 ? hls.currentLevel : 0].details.live); },
    get liveEdge() { return hls.liveSyncPosition; },
  };
}
