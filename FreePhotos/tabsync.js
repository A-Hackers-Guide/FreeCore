// Two tabs, one photo: FreePhotos tabs on this device tell each other (with a
// BroadcastChannel, which never leaves the browser) when a photo is opened in
// the editor and when its edits are saved. A second tab opening the same photo
// is warned, a save in one tab refreshes the other tabs' library, and an open
// editor offers to load the newer version instead of silently overwriting it.

const TAB = Math.random().toString(36).slice(2, 10);
let ch = null;
const editing = new Map(); // item id → handlers { onBusy, onRemoteSave }
let onSaved = null;          // library hook: (id, recipe | null) => void

// Pure routing of one message: what this tab should do about it. Exported for tests.
//   state: { tab, editing: Set(ids) }   msg: { t, id, tab, to?, recipe? }
export function routeSync(state, msg) {
  const out = [];
  if (!msg || !msg.id || msg.tab === state.tab) return out;
  if (msg.to && msg.to !== state.tab) return out;
  if (msg.t === "open" && state.editing.has(msg.id)) {
    out.push({ do: "reply", msg: { t: "busy", id: msg.id, tab: state.tab, to: msg.tab } });
    out.push({ do: "busy", id: msg.id }); // both sides learn about each other
  } else if (msg.t === "busy") out.push({ do: "busy", id: msg.id });
  else if (msg.t === "saved") {
    out.push({ do: "library", id: msg.id, recipe: msg.recipe || null });
    if (state.editing.has(msg.id)) out.push({ do: "remoteSave", id: msg.id, recipe: msg.recipe || null });
  }
  return out;
}

function channel() {
  if (ch || typeof BroadcastChannel === "undefined") return ch;
  ch = new BroadcastChannel("freephotos-edits");
  ch.onmessage = (e) => {
    for (const a of routeSync({ tab: TAB, editing: new Set(editing.keys()) }, e.data)) {
      const hd = editing.get(a.id);
      if (a.do === "reply") ch.postMessage(a.msg);
      else if (a.do === "busy") hd && hd.onBusy && hd.onBusy();
      else if (a.do === "library") onSaved && onSaved(a.id, a.recipe);
      else if (a.do === "remoteSave") hd && hd.onRemoteSave && hd.onRemoteSave(a.recipe);
    }
  };
  return ch;
}

export function initTabSync(hooks = {}) { onSaved = hooks.onSaved || null; channel(); }

// The editor calls this when it opens a photo; close() when it's done.
export function announceOpen(id, handlers) {
  const c = channel();
  editing.set(id, handlers || {});
  if (c) c.postMessage({ t: "open", id, tab: TAB });
  return { close: () => { if (editing.get(id) === handlers) editing.delete(id); } };
}

// library.js calls this after an edit is saved (recipe) or reverted (null).
export function announceSaved(id, recipe) {
  const c = channel();
  if (c) { try { c.postMessage({ t: "saved", id, tab: TAB, recipe: recipe || null }); } catch {} }
}
