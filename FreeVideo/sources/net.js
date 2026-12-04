// Small fetch helpers shared by the content sources. No DOM, so the source
// modules also run in node for tests.

import { makeHostGate, backoffDelay, retryAfterMs } from "../resilience.js";
import { decodeSubtitleBytes } from "../textcodec.js";
import { safeCodePoint } from "../safe.js";

export class NetError extends Error {
  constructor(message, { status = 0, code = "network", cause } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    if (cause) this.cause = cause;
  }
}

// Round 8: requests go through a per-host gate (a couple at once for hosts
// that rate-limit, like the Commons API) and a host that answers 429 / 503
// gets a cool-down (its Retry-After, else exponential backoff with jitter)
// that every later request to it respects. Offline: fail at once with a
// clear "offline" error instead of waiting for a timeout.
const HOST_LIMITS = { "commons.wikimedia.org": 2, "api.wikimedia.org": 2 };
export const hostGate = makeHostGate({ limit: (host) => HOST_LIMITS[host] || 6 });
const hostOf = (url) => { try { return new URL(url).host; } catch { return ""; } };
const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;

// fetch -> JSON with a timeout; retries network errors / 5xx (once by default)
// and "too many requests" (429, twice more, after the host's cool-down).
export async function getJSON(url, { timeout = 15000, retries = 1, signal, ...init } = {}) {
  let last, busyTries = 0;
  const host = hostOf(url);
  for (let attempt = 0; attempt <= retries + busyTries; attempt++) {
    if (isOffline()) throw new NetError("You're offline.", { code: "offline" });
    const ctl = new AbortController();
    let t = 0;
    const onAbort = () => ctl.abort(signal.reason);
    if (signal) { if (signal.aborted) throw signal.reason || new DOMException("Aborted", "AbortError"); signal.addEventListener("abort", onAbort, { once: true }); }
    try {
      const r = await hostGate.run(host, () => {
        // The timeout starts when the request is actually sent (not while queued).
        t = setTimeout(() => ctl.abort(new NetError("Timed out", { code: "timeout" })), timeout);
        return fetch(url, { ...init, signal: ctl.signal });
      });
      if (r.status === 429 || r.status === 503) {
        const wait = backoffDelay(attempt, { retryAfter: retryAfterMs(r.headers && r.headers.get && r.headers.get("Retry-After")) });
        hostGate.cool(host, wait);
        if (r.status === 429 && busyTries < 2) busyTries++;
        throw new NetError(r.status === 429 ? "busy" : "Server error 503", { status: r.status, code: r.status === 429 ? "busy" : "server" });
      }
      if (r.status >= 500) throw new NetError("Server error " + r.status, { status: r.status, code: "server" });
      if (!r.ok) throw new NetError("HTTP " + r.status, { status: r.status, code: r.status === 401 ? "auth" : r.status === 404 ? "notfound" : "http" });
      if (r.status === 204) return null;
      const text = await r.text();
      return text ? JSON.parse(text) : null;
    } catch (e) {
      if (signal && signal.aborted) throw e;
      last = ctl.signal.aborted && !(e instanceof NetError && e.code !== "timeout") ? new NetError("The request timed out.", { code: "timeout" }) : e;
      if (e instanceof TypeError && isOffline()) throw new NetError("You're offline.", { code: "offline", cause: e });
      const retry = last.code === "server" || last.code === "busy" || last.code === "timeout" || e instanceof TypeError;
      if (attempt < retries + busyTries && retry) {
        // Busy / unavailable hosts: the gate already holds the next request for the cool-down.
        if (last.code !== "busy" && last.status !== 503) await new Promise((r) => setTimeout(r, backoffDelay(attempt, { base: 700, max: 4000 })));
        continue;
      }
      if (e instanceof TypeError) throw new NetError("Network error: " + e.message, { code: "network", cause: e });
      throw last;
    } finally {
      clearTimeout(t);
      if (signal) signal.removeEventListener("abort", onAbort);
    }
  }
  throw last;
}

// Text files (subtitles, playlists). When the server doesn't name a charset,
// the bytes are checked: UTF-16 and Windows-1252 subtitle files used to come
// out garbled ("Ã©"). Offline fails at once; busy hosts get the same cool-down.
export async function getText(url, { timeout = 20000, signal } = {}) {
  if (isOffline()) throw new NetError("You're offline.", { code: "offline" });
  const ctl = new AbortController();
  let t = 0;
  if (signal) signal.addEventListener("abort", () => ctl.abort(), { once: true });
  const host = hostOf(url);
  try {
    const r = await hostGate.run(host, () => { t = setTimeout(() => ctl.abort(), timeout); return fetch(url, { signal: ctl.signal }); });
    if (r.status === 429 || r.status === 503) {
      hostGate.cool(host, backoffDelay(0, { retryAfter: retryAfterMs(r.headers && r.headers.get && r.headers.get("Retry-After")) }));
      throw new NetError("busy", { status: r.status, code: r.status === 429 ? "busy" : "server" });
    }
    if (!r.ok) throw new NetError("HTTP " + r.status, { status: r.status, code: "http" });
    const type = (r.headers && r.headers.get && r.headers.get("content-type")) || "";
    if (/charset=/i.test(type) || typeof r.arrayBuffer !== "function") return await r.text();
    return decodeSubtitleBytes(new Uint8Array(await r.arrayBuffer())).text;
  } catch (e) {
    if (e instanceof NetError) throw e;
    if (isOffline()) throw new NetError("You're offline.", { code: "offline", cause: e });
    throw new NetError(ctl.signal.aborted ? "The request timed out." : "Network error: " + e.message, { code: ctl.signal.aborted ? "timeout" : "network", cause: e });
  } finally { clearTimeout(t); }
}

// Plain text from a string that may contain HTML (Archive/NASA descriptions).
// Uses a regex pass so it works without a DOM; entities decoded for the common
// cases. The result is always inserted as text, never as HTML.
export function htmlToText(s) {
  if (!s) return "";
  return String(s).slice(0, 200000) // descriptions are short; bounds the regex work on hostile ones
    .replace(/<\s*(script|style)[^<>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\s*\/\s*(p|div|li|h\d|tr)\s*>/gi, "\n")
    .replace(/<\s*li[^<>]*>/gi, "• ")
    .replace(/<[^<>]*>/g, "")
    .replace(/&nbsp;/gi, " ").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    // safeCodePoint: "&#99999999;" used to throw and break the whole search page.
    .replace(/&#(\d+);/g, (_, n) => safeCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => safeCodePoint(parseInt(n, 16)))
    .replace(/&amp;/gi, "&")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
