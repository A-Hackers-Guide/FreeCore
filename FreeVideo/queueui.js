// Watch queue in the interface: menu entries for tiles and pages, and the
// "Up next from your queue" hand-off when a video ends. The queue itself
// (queue.js) lives in this profile's state on this device.
import { toast, haptic } from "../core/core.js";
import { S, watchHref } from "./ctx.js";
import { queueKey } from "./queue.js";

// Things that can't be played directly (a whole series or folder on a server).
const NOT_PLAYABLE = /^(Series|Season|Folder|BoxSet|CollectionFolder|Playlist|Person)$/i;
export const canQueue = (c) => !!(c && c.source && c.id && !NOT_PLAYABLE.test(c.type || ""));
// A card or saved item -> queue item (no object URLs: local thumbnails are made on the fly).
export const toQueueItem = (c) => ({ source: c.source, id: c.id, ep: c.ep || "", title: c.title || "", poster: c.source === "local" ? "" : (c.poster || ""), sub: c.sub || "" });
export const queueHref = (it) => watchHref(it.source, it.id, it.ep);

export function addToQueue(c, { next = false } = {}) {
  if (!canQueue(c)) { toast("This can't go in the queue."); return; }
  const it = toQueueItem(c);
  const n = next ? S.queue.playNext(it) : S.queue.add(it);
  haptic("select");
  toast(next ? `“${it.title || "Video"}” plays next` : `Added to your queue (${n})`, { id: "fv-queue", action: "Queue", onAction: () => { location.hash = "/queue"; } });
}
// Menu entries for a card (core menu() items).
export function queueMenuItems(c) {
  if (!canQueue(c)) return [];
  const queued = S.queue.has(toQueueItem(c));
  return [
    { label: "Play next", icon: "next", onclick: () => addToQueue(c, { next: true }) },
    queued ? { label: "Remove from queue", icon: "close", onclick: () => { S.queue.remove(queueKey(toQueueItem(c))); toast("Removed from your queue", { id: "fv-queue" }); } }
      : { label: "Add to queue", icon: "playlistAdd", onclick: () => addToQueue(c) },
  ];
}
// What plays after `currentKey` ends: the first queued video that isn't this one.
export function queuedNext(...currentKeys) {
  const it = S.queue.list().find((x) => !currentKeys.includes(queueKey(x)));
  return it ? { href: queueHref(it), title: it.title, poster: it.poster, queued: true, key: queueKey(it) } : null;
}
