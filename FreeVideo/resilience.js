// Round 8: small, DOM-free building blocks for staying steady under load and
// on bad networks. Unit-tested in node (tests/v8.test.mjs).
//   makeBatcher    - collect writes and save them in one IndexedDB transaction
//   makeWorkQueue  - one-at-a-time background jobs (thumbnails) that dedupe,
//                    wait while something more important runs, and yield
//   retryAfterMs / backoffDelay - how long to wait after "too many requests"
//   makeHostGate   - at most N requests per host at once, plus a cool-down
//                    after the host asked us to slow down
//   staleCached    - a time-limited cache that answers with the last good
//                    result when the network fails or the host is busy

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------ batching */

// add(item) queues; the batch is written when it reaches `size` items or
// `delay` ms after the first one. flush(items) must return a promise.
export function makeBatcher({ flush, size = 100, delay = 400 } = {}) {
  let items = [], timer = 0, running = Promise.resolve();
  const flushNow = () => {
    clearTimeout(timer); timer = 0;
    if (!items.length) return running;
    const batch = items; items = [];
    running = running.then(() => flush(batch)).catch(() => {});
    return running;
  };
  return {
    add(item) {
      items.push(item);
      if (items.length >= size) return flushNow();
      if (!timer) timer = setTimeout(flushNow, delay);
      return running;
    },
    flushNow,
    get pending() { return items.length; },
  };
}

// [a, b, c, d, e] -> [[a, b], [c, d], [e]]
export function chunk(list, n) {
  const out = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
}

/* ----------------------------------------------------- background work */

// run(id) does one job. held() -> true pauses the queue (checked before each
// job and every `wait` ms while paused). Ids are deduplicated (a Set, so
// queueing 2,000 videos isn't quadratic). `gap` ms between jobs lets the page
// breathe (scrolling, input) on slow phones.
export function makeWorkQueue({ run, held = () => false, wait = 1500, gap = 30, pause = sleep } = {}) {
  const ids = new Set();
  let busy = false;
  async function loop() {
    if (busy) return;
    busy = true;
    try {
      while (ids.size) {
        while (held()) await pause(wait);
        const id = ids.values().next().value;
        ids.delete(id);
        try { await run(id); } catch {}
        if (gap) await pause(gap);
      }
    } finally { busy = false; }
  }
  return {
    add(list) { for (const id of list) ids.add(id); return loop(); },
    remove(id) { ids.delete(id); },
    get size() { return ids.size + (busy ? 1 : 0); },
    get busy() { return busy; },
  };
}

/* ------------------------------------------------------------ backoff */

// Retry-After header (seconds or an HTTP date) -> ms, or 0 when absent/invalid.
export function retryAfterMs(value, now = Date.now()) {
  if (value == null || value === "") return 0;
  const s = String(value).trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Math.min(120000, Math.round(+s * 1000));
  const t = Date.parse(s);
  return isFinite(t) ? Math.max(0, Math.min(120000, t - now)) : 0;
}

// Wait before retry number `attempt` (0-based): the server's Retry-After when
// it gave one, else exponential backoff with jitter, capped.
export function backoffDelay(attempt, { retryAfter = 0, base = 800, max = 20000, rand = Math.random } = {}) {
  if (retryAfter > 0) return Math.min(max * 3, retryAfter);
  const exp = Math.min(max, base * Math.pow(2, Math.max(0, attempt)));
  return Math.round(exp / 2 + rand() * exp / 2);
}

/* ---------------------------------------------------------- host gate */

// run(host, fn): at most `limit(host)` calls at once per host; while a host is
// cooling down (cool(host, ms) after a 429 / 503) new calls wait it out.
export function makeHostGate({ limit = () => 4, now = () => Date.now(), pause = sleep } = {}) {
  const st = new Map(); // host -> { active, queue: [resolve], until }
  const get = (host) => { let s = st.get(host); if (!s) st.set(host, (s = { active: 0, queue: [], until: 0 })); return s; };
  // A finished call hands its slot straight to the next waiter (active stays counted).
  const next = (s) => { if (s.queue.length && s.active < s.lim) { s.active++; s.queue.shift()(); } };
  async function run(host, fn) {
    const s = get(host);
    s.lim = Math.max(1, limit(host));
    if (s.active >= s.lim) await new Promise((r) => s.queue.push(r));
    else s.active++;
    try {
      const w = s.until - now();
      if (w > 0) await pause(w);
      return await fn();
    } finally { s.active--; next(s); }
  }
  return {
    run,
    cool(host, ms) { const s = get(host); s.until = Math.max(s.until, now() + ms); },
    coolingFor(host) { const s = st.get(host); return s ? Math.max(0, s.until - now()) : 0; },
    active(host) { const s = st.get(host); return s ? s.active : 0; },
    waiting(host) { const s = st.get(host); return s ? s.queue.length : 0; },
  };
}

/* ------------------------------------------------------- stale cache */

// store: { getItem(k), setItem(k, v) } (sessionStorage / localStorage / a fake).
// Fresh hit -> cached value. Miss -> fn(); on success it's stored. If fn()
// fails and an older entry exists (up to `staleMax`), that's returned instead
// (with onStale(ageMs) called) so a busy or unreachable host doesn't blank a
// shelf that worked a minute ago.
export async function staleCached(store, key, ttl, fn, { now = () => Date.now(), staleMax = 24 * 3600e3, onStale } = {}) {
  let hit = null;
  try { hit = JSON.parse((store && store.getItem(key)) || "null"); } catch {}
  if (hit && now() - hit.t < ttl) return hit.v;
  try {
    const v = await fn();
    try { store && store.setItem(key, JSON.stringify({ t: now(), v })); } catch {}
    return v;
  } catch (e) {
    if (hit && now() - hit.t < staleMax) { if (onStale) onStale(now() - hit.t); return hit.v; }
    throw e;
  }
}
