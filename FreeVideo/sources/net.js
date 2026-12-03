// Small fetch helpers shared by the content sources. No DOM, so the source
// modules also run in node for tests.

export class NetError extends Error {
  constructor(message, { status = 0, code = "network", cause } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    if (cause) this.cause = cause;
  }
}

// fetch -> JSON with a timeout, one retry on network errors / 5xx / 429.
export async function getJSON(url, { timeout = 15000, retries = 1, signal, ...init } = {}) {
  let last;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(new NetError("Timed out", { code: "timeout" })), timeout);
    const onAbort = () => ctl.abort(signal.reason);
    if (signal) { if (signal.aborted) throw signal.reason || new DOMException("Aborted", "AbortError"); signal.addEventListener("abort", onAbort, { once: true }); }
    try {
      const r = await fetch(url, { ...init, signal: ctl.signal });
      if (r.status === 429 || r.status >= 500) throw new NetError("Server error " + r.status, { status: r.status, code: "server" });
      if (!r.ok) throw new NetError("HTTP " + r.status, { status: r.status, code: r.status === 401 ? "auth" : r.status === 404 ? "notfound" : "http" });
      if (r.status === 204) return null;
      const text = await r.text();
      return text ? JSON.parse(text) : null;
    } catch (e) {
      if (signal && signal.aborted) throw e;
      last = ctl.signal.aborted ? new NetError("The request timed out.", { code: "timeout" }) : e;
      const retry = last.code === "server" || last.code === "timeout" || e instanceof TypeError;
      if (attempt < retries && retry) { await new Promise((r) => setTimeout(r, 700 * (attempt + 1))); continue; }
      if (e instanceof TypeError) throw new NetError("Network error: " + e.message, { code: "network", cause: e });
      throw last;
    } finally {
      clearTimeout(t);
      if (signal) signal.removeEventListener("abort", onAbort);
    }
  }
  throw last;
}

export async function getText(url, { timeout = 20000, signal } = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  if (signal) signal.addEventListener("abort", () => ctl.abort(), { once: true });
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new NetError("HTTP " + r.status, { status: r.status, code: "http" });
    return await r.text();
  } catch (e) {
    if (e instanceof NetError) throw e;
    throw new NetError(ctl.signal.aborted ? "The request timed out." : "Network error: " + e.message, { code: ctl.signal.aborted ? "timeout" : "network", cause: e });
  } finally { clearTimeout(t); }
}

// Plain text from a string that may contain HTML (Archive/NASA descriptions).
// Uses a regex pass so it works without a DOM; entities decoded for the common
// cases. The result is always inserted as text, never as HTML.
export function htmlToText(s) {
  if (!s) return "";
  return String(s)
    .replace(/<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\s*\/\s*(p|div|li|h\d|tr)\s*>/gi, "\n")
    .replace(/<\s*li[^>]*>/gi, "• ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/gi, "&")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
