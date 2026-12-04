// Watch queue: "Play next" / "Add to queue" from anywhere; when a video ends
// the next queued one starts (before the series' own next episode). Kept per
// profile on this device. Pure (any store with get/set), unit-tested in
// tests/v7.test.mjs.
//   item: { source, id, ep?, title, poster?, sub? }

export const QUEUE_MAX = 200;
export const queueKey = (it) => `${it.source}:${it.id}${it.ep ? "#" + it.ep : ""}`;
const clean = (it) => ({ source: String(it.source), id: String(it.id), ep: it.ep ? String(it.ep) : "", title: String(it.title || "").slice(0, 200), poster: it.poster || "", sub: String(it.sub || "").slice(0, 120) });

export function makeQueue(store) {
  const list = () => store.get("queue", []);
  const save = (l) => { store.set("queue", l.slice(0, QUEUE_MAX)); return l.length; };
  const without = (l, k) => l.filter((x) => queueKey(x) !== k);
  return {
    list,
    size: () => list().length,
    has: (it) => list().some((x) => queueKey(x) === queueKey(it)),
    // Adds at the end (moves it there if it was queued already). Returns the new length.
    add(it) { if (!it || !it.source || !it.id) return list().length; return save([...without(list(), queueKey(it)), clean(it)]); },
    // Puts it first: plays right after the current video.
    playNext(it) { if (!it || !it.source || !it.id) return list().length; return save([clean(it), ...without(list(), queueKey(it))]); },
    addMany(items) { let l = list(); for (const it of items || []) if (it && it.source && it.id) l = [...without(l, queueKey(it)), clean(it)]; return save(l); },
    remove(k) { return save(without(list(), typeof k === "string" ? k : queueKey(k))); },
    removeAt(i) { const l = list(); l.splice(i, 1); return save(l); },
    move(from, to) { const l = list(); if (from < 0 || from >= l.length || to < 0 || to >= l.length) return l.length; const [x] = l.splice(from, 1); l.splice(to, 0, x); return save(l); },
    clear() { store.set("queue", []); },
    // The next queued item that isn't the video playing now (key), or null.
    peek(currentKey = "") { return list().find((x) => queueKey(x) !== currentKey) || null; },
    // Drops the video now playing from the queue (it has started). Returns true if it was queued.
    started(k) { const l = list(); const n = without(l, k); if (n.length === l.length) return false; save(n); return true; },
  };
}
