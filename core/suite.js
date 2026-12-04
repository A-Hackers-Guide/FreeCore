// Suite-wide features shared by every Free app:
//
//   Command palette   Ctrl+K / Cmd+K (or "/" on TV remotes via Settings): search every
//                     action of the current app plus every Free app. Apps add actions with
//                     registerCommand({ id, label, icon?, hint?, keywords?, run }).
//   Backup & restore  One file with everything every Free app saved on this device
//                     (settings, libraries, playlists, places, history...). Moves your stuff
//                     to a new phone/computer without any account. Downloads (audio/video
//                     files) are left out to keep the file small.
//   Send to FreeMessenger   sendToMessenger({ text, url }) opens FreeMessenger with the
//                     message ready to send to a chat.
//
// UI primitives come in via init(ui) from core.js to avoid an import cycle.

let U = null;
export function initSuite(ui) { U = ui; }

/* ---------------------------------------------------------- command palette */

const commands = new Map();
export function registerCommand(cmd) {
  if (!cmd || !cmd.id || !cmd.run) return () => {};
  commands.set(cmd.id, cmd);
  return () => commands.delete(cmd.id);
}
// A command may carry `when: () => boolean` to show only in some states (e.g. while a player is open),
// and `searchOnly: true` to be left out of the empty-query list (it still matches typed text).
export const listCommands = () => [...commands.values()].filter((c) => { try { return !c.when || c.when(); } catch { return false; } });

const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
// Simple fuzzy score: all query words must appear; earlier/whole-word matches rank higher.
// Commands with `input: true` take the typed text: they always match a non-empty query
// (ranked last) and `label` may be a function of the query, e.g. q => `Search radio for "${q}"`.
const labelOf = (cmd, q) => (typeof cmd.label === "function" ? cmd.label(q || "") : cmd.label);
export function scoreCommand(cmd, q) {
  if (cmd.input) { const s = String(q || "").trim(); return s ? 0.5 : 0; }
  const hay = norm([labelOf(cmd), cmd.hint, ...(cmd.keywords || [])].join(" "));
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return 1;
  let s = 0;
  for (const w of words) {
    const i = hay.indexOf(w);
    if (i < 0) return 0;
    s += 10 - Math.min(9, i / 4) + (i === 0 || hay[i - 1] === " " ? 5 : 0);
  }
  return s;
}

let open = false;
export function openPalette() {
  if (open || !U) return;
  const { h, icon, dialog } = U;
  open = true;
  const recentKey = "freecore.palette.recent";
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem(recentKey) || "[]"); } catch {}
  const input = h("input.input", { type: "search", placeholder: "Type a command or search…", "aria-label": "Command", autocomplete: "off", spellcheck: "false" });
  const list = h("div.list.palette-list", { role: "listbox" });
  let items = [], sel = 0, close;
  const run = (c) => {
    if (!c.input) recent = [c.id, ...recent.filter((x) => x !== c.id)].slice(0, 8);
    try { localStorage.setItem(recentKey, JSON.stringify(recent)); } catch {}
    close && close();
    setTimeout(() => c.run(input.value), 30);
  };
  const render = () => {
    const q = input.value.trim();
    const all = listCommands();
    items = q
      ? all.map((c) => [c, scoreCommand(c, q)]).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).map(([c]) => c)
      : [...recent.map((id) => all.find((c) => c.id === id)).filter((c) => c && !c.input), ...all.filter((c) => !c.input && !c.searchOnly && !recent.includes(c.id))];
    items = items.slice(0, 40);
    sel = Math.min(sel, Math.max(0, items.length - 1));
    list.replaceChildren(...(items.length ? items.map((c, i) => h("button.item" + (i === sel ? ".on" : ""), {
      type: "button", role: "option", "aria-selected": String(i === sel), onclick: () => run(c), onmousemove: () => { if (sel !== i) { sel = i; mark(); } } },
      h("span.thumb", { html: icon(c.icon || "chevron") }),
      h("span.meta", h("span.title", labelOf(c, q)), c.hint ? h("span.sub", c.hint) : null),
      c.key ? h("kbd.badge", c.key) : null)) : [h("div.empty", h("p", q ? `Nothing matches "${q}".` : "No commands yet."))]));
  };
  const mark = () => [...list.children].forEach((el, i) => { el.classList.toggle("on", i === sel); el.setAttribute("aria-selected", String(i === sel)); if (i === sel) el.scrollIntoView({ block: "nearest" }); });
  input.addEventListener("input", () => { sel = 0; render(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); e.stopPropagation(); sel = Math.min(items.length - 1, sel + 1); mark(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); sel = Math.max(0, sel - 1); mark(); }
    else if (e.key === "Enter" && items[sel]) { e.preventDefault(); run(items[sel]); }
  });
  render();
  const p = dialog({ title: "Search actions", body: h("div.stack.palette", input, list), actions: [], onOpen: (_box, c) => { close = c; setTimeout(() => input.focus(), 20); } });
  Promise.resolve(p).finally(() => { open = false; });
}

/* ------------------------------------------------------- backup & restore */

// "freemath" = FreeArithmetic's localStorage keys (its app id is "math").
const LS_PREFIX = /^(freecore|freemusic|freemaps|freevideo|freeweather|freebooks|freenotes|freephotos|freegames|freetools|freearithmetic|freemath)\b/;
// Each app keeps small data in IndexedDB "free<id>" (backed up) and big files in "free<id>-files" / "-offline" (skipped).
const DBS = ["freemusic", "freemaps", "freevideo", "freeweather", "freebooks", "freenotes", "freephotos", "freegames", "freetools", "freearithmetic"];

// Turn a value into something JSON can hold; returns undefined for things we
// can't/shouldn't move (Blobs, file handles, ArrayBuffers).
function plain(v, depth = 0) {
  if (v == null || typeof v !== "object") return typeof v === "function" ? undefined : v;
  if (depth > 40) return undefined;
  if (v instanceof Date) return { $date: v.toISOString() };
  if (typeof Blob !== "undefined" && v instanceof Blob) return undefined;
  if (v instanceof ArrayBuffer || ArrayBuffer.isView(v)) return undefined;
  if (typeof FileSystemHandle !== "undefined" && v instanceof FileSystemHandle) return undefined;
  if (Array.isArray(v)) return v.map((x) => plain(x, depth + 1)).filter((x) => x !== undefined);
  const o = {};
  for (const [k, x] of Object.entries(v)) { const p = plain(x, depth + 1); if (p !== undefined) o[k] = p; }
  return o;
}
function revive(v) {
  if (v == null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map(revive);
  if (v.$date && Object.keys(v).length === 1) return new Date(v.$date);
  const o = {};
  for (const [k, x] of Object.entries(v)) o[k] = revive(x);
  return o;
}
const idb = (name) => new Promise((res, rej) => { const r = indexedDB.open(name); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onupgradeneeded = () => { /* didn't exist */ }; });
const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export async function makeBackup() {
  const out = { app: "FreeCore", format: 1, created: new Date().toISOString(), from: location.origin, localStorage: {}, indexedDB: {} };
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (LS_PREFIX.test(k)) out.localStorage[k] = localStorage.getItem(k);
  }
  let known = DBS;
  try { if (indexedDB.databases) { const have = (await indexedDB.databases()).map((d) => d.name); known = DBS.filter((n) => have.includes(n)); } } catch {}
  for (const name of known) {
    try {
      const db = await idb(name);
      const stores = {};
      for (const s of db.objectStoreNames) {
        const os = db.transaction(s).objectStore(s);
        const [keys, vals] = await Promise.all([reqP(os.getAllKeys()), reqP(os.getAll())]);
        stores[s] = keys.map((k, i) => [plain(k), plain(vals[i])]).filter(([k, v]) => k !== undefined && v !== undefined);
      }
      out.indexedDB[name] = { version: db.version, stores };
      db.close();
    } catch {}
  }
  return out;
}

export async function restoreBackup(data, { replace = false } = {}) {
  if (!data || data.app !== "FreeCore" || !data.localStorage) throw new Error("That isn't a FreeCore backup file.");
  let n = 0;
  if (replace) for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (LS_PREFIX.test(k)) localStorage.removeItem(k); }
  for (const [k, v] of Object.entries(data.localStorage)) if (LS_PREFIX.test(k)) { localStorage.setItem(k, v); n++; }
  for (const [name, { version, stores }] of Object.entries(data.indexedDB || {})) {
    if (!DBS.includes(name)) continue;
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open(name, version || 1);
      r.onupgradeneeded = () => { for (const s of Object.keys(stores)) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }).catch(() => idb(name));
    for (const [s, pairs] of Object.entries(stores)) {
      if (!db.objectStoreNames.contains(s)) continue;
      await new Promise((res, rej) => {
        const t = db.transaction(s, "readwrite"), os = t.objectStore(s);
        if (replace) os.clear();
        for (const [k, v] of pairs) { os.put(revive(v), revive(k)); n++; }
        t.oncomplete = res; t.onerror = () => rej(t.error);
      });
    }
    db.close();
  }
  return n;
}

export function backupDialog() {
  if (!U) return;
  const { h, dialog, toast, downloadBlob, pickFiles, fmt } = U;
  const info = h("p.small.muted", "Counting…");
  makeBackup().then((b) => { const size = JSON.stringify(b).length; const recs = Object.values(b.indexedDB).reduce((n, d) => n + Object.values(d.stores).reduce((m, s) => m + s.length, 0), 0); info.textContent = `${Object.keys(b.localStorage).length} settings and ${recs} saved items, about ${fmt.bytes(size)}.`; });
  dialog({
    title: "Backup & move to a new device",
    body: h("div.stack",
      h("p", "No accounts means your stuff lives on this device. Save one file with everything every Free app has saved here (playlists, library, podcasts, places, routes, watch history, profiles, settings), then open it on your new phone or computer."),
      info,
      h("div.row.wrap",
        h("button.btn.primary", { type: "button", onclick: async () => {
          const b = await makeBackup();
          downloadBlob(new Blob([JSON.stringify(b)], { type: "application/json" }), `freecore-backup-${new Date().toISOString().slice(0, 10)}.json`);
          toast("Backup saved. Keep it somewhere safe.");
        } }, "Save backup file"),
        h("button.btn", { type: "button", onclick: async () => {
          const [f] = await pickFiles({ accept: ".json,application/json", multiple: false });
          if (!f) return;
          try {
            const data = JSON.parse(await f.text());
            if (data.app !== "FreeCore") throw new Error("That isn't a FreeCore backup file.");
            const how = await dialog({ title: "Restore backup", body: `Backup from ${new Date(data.created).toLocaleString()}. Add it to what's on this device, or replace everything here with it?`,
              actions: [{ label: "Cancel" }, { label: "Replace everything", value: "replace", danger: true }, { label: "Add to this device", value: "merge", primary: true }] });
            if (!how) return;
            const n = await restoreBackup(data, { replace: how === "replace" });
            toast(`Restored ${n} items. Reloading…`);
            setTimeout(() => location.reload(), 1200);
          } catch (e) { toast(e.message || "Couldn't read that file."); }
        } }, "Restore from file")),
      h("p.small.muted", "Downloaded songs and videos aren't included (they'd make the file huge); download them again on the new device. The file isn't encrypted: treat it like a diary.")),
  });
}

/* ---------------------------------------------------- send to FreeMessenger */

// FreeMessenger accepts /FreeMessenger/?share=<text> and lets the user pick a chat.
export function messengerLink({ text = "", url = "" } = {}) {
  const msg = [text, url].filter(Boolean).join(" ");
  return "/FreeMessenger/?share=" + encodeURIComponent(msg);
}
export function sendToMessenger(opts) {
  window.open(messengerLink(opts), "freemessenger");
}
