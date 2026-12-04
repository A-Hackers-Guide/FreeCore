// Polite use of the free public services (pure, no DOM, testable in Node).
// Each service FreeMaps talks to has a usage policy; these helpers enforce
// the request-rate and caching parts of them in one place:
//   * Nominatim (search, addresses): at most 1 request a second, results
//     cached, never used for search-as-you-type (suggestions come from Photon).
//   * Photon (suggestions while typing): debounced by the caller, and at most
//     1 request a second here, with a short cache so retyping costs nothing.
//   * Routing (FOSSGIS Valhalla / OSRM): at most 1 request a second, repeats cached.
//   * Overpass: at most 2 queries at once (the public servers give each
//     address 2 slots), cached, with the back-off the servers ask for.
//   * Map tiles: only tiles on screen are loaded, cached by the service
//     worker; no bulk or offline tile downloading (see offline.js).
// Browsers don't let pages set User-Agent, so services identify the app by
// the Referer (the page's origin), which index.html's referrer policy keeps.

// Serialises calls with at least `minInterval` ms between their starts.
// run(fn, signal): waits its turn; skipped with an AbortError if `signal` is
// aborted while waiting (a newer keystroke replaced it), so superseded
// requests never reach the server. `now`/`sleep` are injectable for tests.
export function makeGate(minInterval, { now = () => Date.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let queue = Promise.resolve(), last = -Infinity;
  const gate = {
    sent: 0,
    run(fn, signal) {
      const go = async () => {
        if (signal && signal.aborted) throw abortError();
        const wait = last + minInterval - now();
        if (wait > 0) await sleep(wait);
        if (signal && signal.aborted) throw abortError();
        last = now();
        gate.sent++;
        return fn();
      };
      const p = queue.then(go, go);
      queue = p.catch(() => {});
      return p;
    },
  };
  return gate;
}

// At most `max` calls running at once; the rest wait in order.
export function makeLimiter(max) {
  let active = 0;
  const waiting = [];
  const next = () => { if (active < max && waiting.length) { active++; waiting.shift()(); } };
  return {
    get active() { return active; },
    get waiting() { return waiting.length; },
    async run(fn) {
      await new Promise((res) => { waiting.push(res); next(); });
      try { return await fn(); } finally { active--; next(); }
    },
  };
}

// Small LRU cache with a time limit per entry.
export function makeCache(max, ttl, now = () => Date.now()) {
  const m = new Map();
  return {
    get size() { return m.size; },
    get(k) {
      const e = m.get(k);
      if (!e) return undefined;
      if (now() - e.t > ttl) { m.delete(k); return undefined; }
      m.delete(k); m.set(k, e);
      return e.v;
    },
    has(k) { return this.get(k) !== undefined; },
    set(k, v) { m.delete(k); m.set(k, { v, t: now() }); while (m.size > max) m.delete(m.keys().next().value); return v; },
    clear() { m.clear(); },
  };
}

// Cache key for a free-text query near a point: case/space-insensitive, the
// point rounded to ~1 km so panning a little reuses the answer.
export const queryKey = (q, lat, lon) => String(q || "").trim().toLowerCase().replace(/\s+/g, " ") +
  (isFinite(lat) && isFinite(lon) ? `@${(+lat).toFixed(2)},${(+lon).toFixed(2)}` : "");

// Offline areas: a per-device budget so the Overpass servers can't be used
// for bulk downloading through FreeMaps (a person saving a few areas never
// notices). `log` is a list of download timestamps (ms).
export const OFFLINE_MAX_AREAS = 25;
export const OFFLINE_PER_DAY = 12;
export function offlineBudget(log, areaCount, now = Date.now()) {
  const recent = (log || []).filter((t) => now - t < 86400000);
  if (areaCount >= OFFLINE_MAX_AREAS) return { ok: false, recent, reason: `You already have ${OFFLINE_MAX_AREAS} offline areas. Delete one you no longer need first.` };
  if (recent.length >= OFFLINE_PER_DAY) {
    const wait = Math.ceil((86400000 - (now - Math.min(...recent))) / 3600000);
    return { ok: false, recent, reason: `To be fair to OpenStreetMap's free servers, up to ${OFFLINE_PER_DAY} areas can be saved or updated a day. Try again in about ${wait} hour${wait === 1 ? "" : "s"}.` };
  }
  return { ok: true, recent };
}

function abortError() {
  try { return new DOMException("Aborted", "AbortError"); } catch { const e = new Error("Aborted"); e.name = "AbortError"; return e; }
}
