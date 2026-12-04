// Polite networking rules for free weather services (pure, unit-tested).
// Open-Meteo answers 429 when a device (or a busy shared IP) asks too often
// and 5xx when it's overloaded: back off exponentially with jitter, honour
// Retry-After, and after a 429 stop asking that host for a while (screens
// show the saved copy with its age instead).

// Delay (ms) before retry number `attempt` (0-based).
export function retryDelay(attempt, { base = 800, cap = 15000, retryAfter = null, rand = Math.random } = {}) {
  if (retryAfter != null && isFinite(retryAfter) && retryAfter >= 0) return Math.min(cap * 4, Math.max(250, retryAfter));
  const exp = Math.min(cap, base * 2 ** attempt);
  return Math.round(exp / 2 + rand() * (exp / 2)); // "equal jitter"
}
// Retry-After header → ms (seconds or an HTTP date); null if absent / junk.
export function parseRetryAfter(v, now = Date.now()) {
  if (v == null || v === "") return null;
  const s = String(v).trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Math.round(+s * 1000);
  const t = Date.parse(s);
  return isFinite(t) ? Math.max(0, t - now) : null;
}
// Is this failure worth retrying?
export const retryable = (status) => status === 429 || status === 408 || (status >= 500 && status <= 599) || status === 0;
// Per-host cool-down after a 429: hosts → until (ms epoch).
export function makeCooldown(now = () => Date.now()) {
  const until = new Map();
  return {
    hit(host, ms) { until.set(host, Math.max(until.get(host) || 0, now() + ms)); },
    left(host) { const u = until.get(host) || 0, l = u - now(); return l > 0 ? l : 0; },
    clear() { until.clear(); },
  };
}
// "5 min ago" style age for saved data (minutes / hours / days).
export function ageText(t, now = Date.now()) {
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 90) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return m + " min ago";
  const h = Math.round(m / 60);
  if (h < 36) return h + (h === 1 ? " hour ago" : " hours ago");
  const d = Math.round(h / 24);
  return d + (d === 1 ? " day ago" : " days ago");
}
