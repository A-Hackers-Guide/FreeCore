// Jellyfin client (your own media server). Request building and response
// parsing are pure so they can be tested in node with a fake fetch.
// Endpoints follow the Jellyfin 10.8–10.10 API; where 10.9 moved an endpoint
// (/UserViews, /UserItems/Resume, /Items/{id}?userId=) the old /Users/{id}/...
// path is tried as a fallback.

export const CLIENT = { client: "FreeVideo", device: "Browser", version: "1.0.0" };
export const TICKS = 1e7;
// Ids come from links (#/watch/jellyfin/<id>) and from server answers: always
// encoded into paths, so "../" or "?" can never reach another endpoint.
const P = (v) => encodeURIComponent(String(v ?? ""));
export const toTicks = (sec) => Math.max(0, Math.round((sec || 0) * TICKS));
export const fromTicks = (t) => (t || 0) / TICKS;

export class JellyfinError extends Error {
  constructor(message, code = "network", status = 0) { super(message); this.code = code; this.status = status; }
}

const q = (s) => String(s).replace(/"/g, "'");
export function authHeader({ deviceId, token } = {}) {
  let h = `MediaBrowser Client="${q(CLIENT.client)}", Device="${q(CLIENT.device)}", DeviceId="${q(deviceId || "")}", Version="${q(CLIENT.version)}"`;
  if (token) h += `, Token="${q(token)}"`;
  return h;
}

// "192.168.1.5:8096/web/#/home" -> "http://192.168.1.5:8096"
export function normalizeServer(input) {
  let s = String(input || "").trim();
  if (!s) throw new JellyfinError("Enter your server address, for example http://192.168.1.20:8096", "input");
  if (!/^https?:\/\//i.test(s)) s = "http://" + s;
  let u;
  try { u = new URL(s); } catch { throw new JellyfinError("That doesn't look like a web address.", "input"); }
  let path = u.pathname.replace(/\/(web\/?.*)?$/i, "").replace(/\/+$/, "");
  return `${u.protocol}//${u.host}${path}`;
}

// The browser blocks http:// requests from an https:// page (mixed content),
// except to localhost.
export function mixedContentProblem(server, pageProtocol) {
  if (pageProtocol !== "https:") return false;
  try {
    const u = new URL(server);
    return u.protocol === "http:" && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname);
  } catch { return false; }
}

// Plain http:// to anything but this device: the password and the session
// token travel unencrypted on the network (the UI warns before connecting).
export function insecureServer(server) {
  try {
    const u = new URL(server);
    return u.protocol === "http:" && !/^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(u.hostname);
  } catch { return false; }
}

export function qs(params) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") p.set(k, Array.isArray(v) ? v.join(",") : String(v));
  const s = p.toString();
  return s ? "?" + s : "";
}

export class Jellyfin {
  constructor({ server, token = "", userId = "", deviceId, fetch: f, timeout = 12000 } = {}) {
    this.server = server ? normalizeServer(server) : "";
    this.token = token;
    this.userId = userId;
    this.deviceId = deviceId;
    this.fetch = f || ((...a) => globalThis.fetch(...a));
    this.timeout = timeout;
  }
  get connected() { return !!(this.server && this.token && this.userId); }
  url(path, params = {}) { return this.server + path + qs(params); }

  // -> { method, url, headers, body } (exposed for tests)
  build(method, path, params = {}, body) {
    const headers = { Authorization: authHeader({ deviceId: this.deviceId, token: this.token }), Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    return { method, url: this.url(path, params), headers, body: body === undefined ? undefined : JSON.stringify(body) };
  }

  async request(method, path, params, body, { signal } = {}) {
    const req = this.build(method, path, params, body);
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), this.timeout);
    if (signal) signal.addEventListener("abort", () => ctl.abort(), { once: true });
    let r;
    try {
      r = await this.fetch(req.url, { method: req.method, headers: req.headers, body: req.body, signal: ctl.signal, mode: "cors" });
    } catch (e) {
      if (signal && signal.aborted) throw e;
      if (ctl.signal.aborted) throw new JellyfinError("The server didn't answer in time. Is it running and reachable from this device?", "timeout");
      throw new JellyfinError("Couldn't reach the server. Check the address, that this device is on the same network (or using a gateway), and that the server allows this page's origin (CORS).", "network");
    } finally { clearTimeout(timer); }
    if (r.status === 401 || r.status === 403) throw new JellyfinError(path.includes("Authenticate") ? "Wrong username or password." : "Your session expired. Sign in again.", "auth", r.status);
    if (r.status === 404) throw new JellyfinError("Not found on the server.", "notfound", 404);
    if (!r.ok) throw new JellyfinError(`The server answered with an error (${r.status}).`, "http", r.status);
    if (r.status === 204) return null;
    const text = await r.text();
    if (!text) return null;
    try { return JSON.parse(text); } catch { throw new JellyfinError("The server's answer wasn't understood. Is this a supported media server?", "parse"); }
  }
  get(path, params, opts) { return this.request("GET", path, params, undefined, opts); }
  post(path, body, params, opts) { return this.request("POST", path, params, body, opts); }

  // Try the 10.9+ path; on 404 use the legacy one.
  async getEither(newPath, newParams, oldPath, oldParams, opts) {
    try { return await this.get(newPath, newParams, opts); }
    catch (e) { if (e.code === "notfound" && oldPath) return this.get(oldPath, oldParams, opts); throw e; }
  }

  /* ---------------------------------------------------------- endpoints */

  async publicInfo(opts) {
    const info = await this.get("/System/Info/Public", {}, opts);
    if (!info || !(info.Id || info.ServerName)) throw new JellyfinError("That address answered, but it isn't a supported media server.", "parse");
    return { name: info.ServerName || "Media server", version: info.Version || "", id: info.Id || "", product: info.ProductName || "Media server" };
  }
  async authenticate(username, password, opts) {
    const r = await this.post("/Users/AuthenticateByName", { Username: username, Pw: password }, {}, opts);
    if (!r || !r.AccessToken || !r.User) throw new JellyfinError("The server didn't return a session.", "parse");
    this.token = r.AccessToken;
    this.userId = r.User.Id;
    return { token: r.AccessToken, userId: r.User.Id, userName: r.User.Name, serverId: r.ServerId || "" };
  }
  async logout() { try { await this.post("/Sessions/Logout"); } catch {} }

  async views(opts) {
    const r = await this.getEither("/UserViews", { userId: this.userId }, `/Users/${P(this.userId)}/Views`, {}, opts);
    return ((r && r.Items) || []).map((v) => ({ id: v.Id, name: v.Name, type: v.CollectionType || "", image: v.ImageTags && v.ImageTags.Primary ? this.image(v.Id, v.ImageTags.Primary, { maxWidth: 640 }) : "" }));
  }

  static FIELDS = "Overview,PrimaryImageAspectRatio,ProductionYear,RunTimeTicks,UserData,Genres,OfficialRating,CommunityRating";
  async items({ parentId, start = 0, limit = 48, sortBy = "SortName", sortOrder = "Ascending", types = "Movie,Series,Video,MusicVideo", search, recursive = true } = {}, opts) {
    const p = { userId: this.userId, ParentId: parentId, Recursive: recursive, IncludeItemTypes: types, SortBy: sortBy, SortOrder: sortOrder, Fields: Jellyfin.FIELDS, StartIndex: start, Limit: limit, searchTerm: search, ImageTypeLimit: 1, EnableImageTypes: "Primary,Backdrop,Thumb" };
    const r = await this.getEither("/Items", p, `/Users/${P(this.userId)}/Items`, { ...p, userId: undefined }, opts);
    return { total: (r && r.TotalRecordCount) || 0, items: ((r && r.Items) || []).map((it) => this.card(it)) };
  }
  async item(id, opts) {
    const it = await this.getEither(`/Items/${P(id)}`, { userId: this.userId }, `/Users/${P(this.userId)}/Items/${P(id)}`, {}, opts);
    return this.card(it, true);
  }
  async seasons(seriesId, opts) {
    const r = await this.get(`/Shows/${P(seriesId)}/Seasons`, { userId: this.userId, Fields: "PrimaryImageAspectRatio,UserData" }, opts);
    return ((r && r.Items) || []).map((it) => this.card(it));
  }
  async episodes(seriesId, seasonId, opts) {
    const r = await this.get(`/Shows/${P(seriesId)}/Episodes`, { userId: this.userId, seasonId, Fields: "Overview,PrimaryImageAspectRatio,UserData,RunTimeTicks" }, opts);
    return ((r && r.Items) || []).map((it) => this.card(it));
  }
  async resume(limit = 16, opts) {
    const p = { userId: this.userId, Limit: limit, MediaTypes: "Video", Fields: Jellyfin.FIELDS, EnableImageTypes: "Primary,Backdrop,Thumb" };
    const r = await this.getEither("/UserItems/Resume", p, `/Users/${P(this.userId)}/Items/Resume`, { ...p, userId: undefined }, opts);
    return ((r && r.Items) || []).map((it) => this.card(it));
  }
  async nextUp(limit = 16, opts) {
    const r = await this.get("/Shows/NextUp", { userId: this.userId, Limit: limit, Fields: Jellyfin.FIELDS }, opts);
    return ((r && r.Items) || []).map((it) => this.card(it));
  }
  async latest(parentId, limit = 16, opts) {
    const p = { userId: this.userId, ParentId: parentId, Limit: limit, Fields: Jellyfin.FIELDS };
    const r = await this.getEither("/Items/Latest", p, `/Users/${P(this.userId)}/Items/Latest`, { ...p, userId: undefined }, opts);
    return (Array.isArray(r) ? r : []).map((it) => this.card(it));
  }

  image(id, tag, { type = "Primary", maxHeight, maxWidth, quality = 90 } = {}) {
    return this.url(`/Items/${P(id)}/Images/${P(type)}`, { maxHeight, maxWidth, quality, tag });
  }

  // Normalised card for the UI.
  card(it, full = false) {
    if (!it) return null;
    const type = it.Type || "Video";
    const tags = it.ImageTags || {};
    const portrait = type === "Movie" || type === "Series" || type === "Season" || type === "BoxSet";
    let poster = "";
    if (tags.Primary) poster = this.image(it.Id, tags.Primary, portrait ? { maxHeight: 480 } : { maxWidth: 640 });
    else if (type === "Episode" && it.SeriesId && it.SeriesPrimaryImageTag) poster = this.image(it.SeriesId, it.SeriesPrimaryImageTag, { maxHeight: 480 });
    else if (it.ParentThumbItemId && it.ParentThumbImageTag) poster = this.image(it.ParentThumbItemId, it.ParentThumbImageTag, { type: "Thumb", maxWidth: 640 });
    const backdrop = (it.BackdropImageTags && it.BackdropImageTags[0]) ? this.image(it.Id, it.BackdropImageTags[0], { type: "Backdrop", maxWidth: 1280 })
      : (it.ParentBackdropItemId && it.ParentBackdropImageTags && it.ParentBackdropImageTags[0]) ? this.image(it.ParentBackdropItemId, it.ParentBackdropImageTags[0], { type: "Backdrop", maxWidth: 1280 }) : "";
    const ud = it.UserData || {};
    const runtime = fromTicks(it.RunTimeTicks);
    const epLabel = type === "Episode" ? `S${it.ParentIndexNumber ?? "?"}:E${it.IndexNumber ?? "?"}` : "";
    const c = {
      source: "jellyfin", id: it.Id, type, title: it.Name || "Untitled",
      year: it.ProductionYear ? String(it.ProductionYear) : "",
      sub: type === "Episode" ? [it.SeriesName, epLabel].filter(Boolean).join(" · ") : [it.ProductionYear, it.OfficialRating].filter(Boolean).join(" · "),
      poster, backdrop, ratio: portrait ? "2/3" : "16/9",
      runtime, description: it.Overview || "",
      progress: ud.PlayedPercentage ? ud.PlayedPercentage / 100 : (runtime && ud.PlaybackPositionTicks ? fromTicks(ud.PlaybackPositionTicks) / runtime : 0),
      position: fromTicks(ud.PlaybackPositionTicks), played: !!ud.Played,
      seriesId: it.SeriesId || "", seasonId: it.SeasonId || "", seriesName: it.SeriesName || "",
      index: it.IndexNumber, parentIndex: it.ParentIndexNumber, epLabel,
      genres: it.Genres || [], rating: it.CommunityRating || 0, official: it.OfficialRating || "",
      playable: type !== "Series" && type !== "Season" && type !== "BoxSet" && type !== "Folder" && type !== "CollectionFolder",
    };
    if (full) {
      c.chapters = (it.Chapters || []).map((ch, i) => ({ start: fromTicks(ch.StartPositionTicks), title: ch.Name || `Chapter ${i + 1}` }));
      c.tags = it.Tags || [];
      c.studios = (it.Studios || []).map((s) => s.Name).filter(Boolean);
      c.mediaSources = (it.MediaSources || []).map((ms) => ({
        id: ms.Id, container: ms.Container || "", name: ms.Name || "", size: ms.Size || 0, bitrate: ms.Bitrate || 0,
        streams: (ms.MediaStreams || []).map((s) => ({ index: s.Index, type: s.Type, codec: s.Codec || "", lang: s.Language || "", title: s.DisplayTitle || s.Title || s.Language || ("Track " + s.Index), isDefault: !!s.IsDefault, isText: s.IsTextSubtitleStream !== false && s.Type === "Subtitle" && !/pgs|dvd|dvb|vobsub/i.test(s.Codec || ""), external: !!s.IsExternal, height: s.Height || 0, width: s.Width || 0 })),
      }));
    }
    return c;
  }

  /* ------------------------------------------------------------ playback */

  // The session token rides in the query (api_key) of stream, HLS and subtitle
  // URLs: a video element can't send an Authorization header. These URLs only
  // ever go to your own server (whose access log may record them); FreeVideo
  // never shows, shares, saves or downloads them, and the token is not in
  // backups (see JF_SECRET_KEY in safe.js). Signing out ends the session.
  // Direct (original file) stream. Plays when the browser supports the container/codecs.
  streamURL(id, { mediaSourceId, playSessionId } = {}) {
    return this.url(`/Videos/${P(id)}/stream`, { static: "true", mediaSourceId: mediaSourceId || id, playSessionId, deviceId: this.deviceId, api_key: this.token });
  }
  // Transcoded HLS (native HLS players).
  hlsURL(id, { mediaSourceId, playSessionId, bitrate = 8e6, audioStreamIndex, startSec, maxHeight } = {}) {
    return this.url(`/Videos/${P(id)}/master.m3u8`, {
      mediaSourceId: mediaSourceId || id, playSessionId, deviceId: this.deviceId, api_key: this.token,
      VideoCodec: "h264", AudioCodec: "aac,mp3", TranscodingMaxAudioChannels: 2, SegmentContainer: "ts", MinSegments: 1, BreakOnNonKeyFrames: "true",
      VideoBitrate: Math.round(bitrate - 192000), AudioBitrate: 192000, MaxStreamingBitrate: Math.round(bitrate), AudioStreamIndex: audioStreamIndex, MaxHeight: maxHeight,
      StartTimeTicks: startSec ? toTicks(startSec) : undefined,
    });
  }
  // Progressive transcode to fragmented MP4 (any browser; seeking restarts the stream at StartTimeTicks).
  transcodeURL(id, { mediaSourceId, playSessionId, bitrate = 8e6, audioStreamIndex, startSec = 0, maxHeight } = {}) {
    return this.url(`/Videos/${P(id)}/stream.mp4`, {
      static: "false", mediaSourceId: mediaSourceId || id, playSessionId, deviceId: this.deviceId, api_key: this.token,
      Container: "mp4", VideoCodec: "h264", AudioCodec: "aac", AudioChannels: 2, VideoBitrate: Math.round(bitrate - 192000), AudioBitrate: 192000,
      AudioStreamIndex: audioStreamIndex, MaxHeight: maxHeight, StartTimeTicks: startSec ? toTicks(startSec) : undefined, CopyTimestamps: "false",
    });
  }
  subtitleURL(id, mediaSourceId, index) {
    return this.url(`/Videos/${P(id)}/${P(mediaSourceId || id)}/Subtitles/${P(index)}/Stream.vtt`, { api_key: this.token });
  }

  progressBody({ itemId, mediaSourceId, playSessionId, positionSec, paused = false, method = "DirectStream", audioStreamIndex, event }) {
    return {
      ItemId: itemId, MediaSourceId: mediaSourceId || itemId, PlaySessionId: playSessionId, PositionTicks: toTicks(positionSec),
      IsPaused: !!paused, IsMuted: false, CanSeek: true, PlayMethod: method, AudioStreamIndex: audioStreamIndex, EventName: event,
    };
  }
  reportStart(info) { return this.post("/Sessions/Playing", this.progressBody(info)); }
  reportProgress(info) { return this.post("/Sessions/Playing/Progress", this.progressBody(info)); }
  reportStopped(info) { return this.post("/Sessions/Playing/Stopped", this.progressBody(info)); }
}
