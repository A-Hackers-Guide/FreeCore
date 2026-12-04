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

import { appDataPrefixes, appOfKey as ownerOf, nameBelongsTo } from "./pure.js";
import { validateCard, shareCard } from "./messenger.js";
export { appDataPrefixes };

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
  if (!Array.isArray(recent)) recent = [];
  recent = recent.filter((x) => typeof x === "string").slice(0, 8);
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
// App ids a backup can hold, in registry order ("hub" = suite-wide settings, freecore.*).
export const backupApps = ["hub", "music", "maps", "video", "weather", "books", "notes", "photos", "games", "tools", "math"];
// appOfKey("freemusic.queue") -> "music"; null for keys that aren't a Free app's.
export const appOfKey = (name) => ownerOf(name, backupApps);
const inScope = (name, apps) => !apps || apps.some((id) => nameBelongsTo(name, id));
const scopeOf = (apps) => (Array.isArray(apps) && apps.length ? apps.filter((a) => backupApps.includes(a)) : null);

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
  for (const [k, x] of Object.entries(v)) { if (k === "__proto__") continue; const p = plain(x, depth + 1); if (p !== undefined) o[k] = p; }
  return o;
}
// Opens an EXISTING database. If it didn't exist, the open is aborted rather than
// leaving an empty version-1 database behind (which would stop the app creating
// its stores later, where the browser can't list databases first).
const idb = (name) => new Promise((res, rej) => { const r = indexedDB.open(name); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onupgradeneeded = () => { try { r.transaction.abort(); } catch {} }; });
const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

// makeBackup({ apps }) -> backup object. With `apps` (ids from backupApps) only
// those apps' data is included and the file records it in `apps`.
export async function makeBackup(opts = {}) {
  const apps = scopeOf(opts && opts.apps);
  const out = { app: "FreeCore", format: 1, created: new Date().toISOString(), from: location.origin, localStorage: {}, indexedDB: {} };
  if (apps) out.apps = apps;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (LS_PREFIX.test(k) && inScope(k, apps)) out.localStorage[k] = localStorage.getItem(k);
  }
  let known = DBS.filter((n) => inScope(n, apps));
  try { if (indexedDB.databases) { const have = (await indexedDB.databases()).map((d) => d.name); known = known.filter((n) => have.includes(n)); } } catch {}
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

// A restored file comes from anywhere, so checkBackup() reads it like hostile
// input before anything is written: size and depth limits, only strings into
// localStorage, only this suite's keys and databases (and only the apps the file
// says it is for), no "__proto__" keys (nor object-valued "constructor" /
// "prototype" keys) at any depth, valid IndexedDB keys only, dates revived.
export const BACKUP_MAX_BYTES = 100 * 1024 * 1024; // a backup leaves out media, so real ones are far smaller
const MAX_DEPTH = 64, MAX_STORES = 64, MAX_RECORDS = 2e6;
const isObj = (v) => v != null && typeof v === "object" && !Array.isArray(v);
const badKey = (k, v) => k === "__proto__" || ((k === "constructor" || k === "prototype") && v != null && typeof v === "object");
// Deep copy of a parsed JSON value without prototype-pollution keys; { $date } -> Date.
function revive(v, depth = 0) {
  if (v == null || typeof v !== "object") return typeof v === "number" && !Number.isFinite(v) ? null : v;
  if (depth > MAX_DEPTH) throw new Error("That backup is nested too deeply to be a FreeCore backup.");
  if (Array.isArray(v)) return v.map((x) => revive(x, depth + 1));
  const ks = Object.keys(v);
  if (ks.length === 1 && ks[0] === "$date" && typeof v.$date === "string") { const d = new Date(v.$date); return isNaN(d) ? null : d; }
  const o = {};
  for (const k of ks) if (!badKey(k, v[k])) o[k] = revive(v[k], depth + 1);
  return o;
}
// A localStorage value is a string apps usually JSON.parse; strip the same keys inside it.
function cleanLS(v) {
  if (typeof v !== "string") return undefined;
  if (!/__proto__|constructor|prototype/.test(v)) return v;
  let parsed;
  try { parsed = JSON.parse(v); } catch { return v; } // not JSON: plain text, nothing to pollute
  return JSON.stringify(revive(parsed));
}
// IndexedDB keys: finite numbers, strings, valid Dates, arrays of keys.
function validKey(k, depth = 0) {
  if (typeof k === "number") return Number.isFinite(k);
  if (typeof k === "string") return true;
  if (k instanceof Date) return !isNaN(k);
  if (Array.isArray(k)) return depth < 8 && k.every((x) => validKey(x, depth + 1));
  return false;
}
const validStoreName = (s) => typeof s === "string" && s.length > 0 && s.length <= 128 && !badKey(s, {});
// The apps a restore may touch: the ones asked for, and never outside the apps a
// single-app file was made for.
function restoreScope(data, apps) {
  const asked = scopeOf(apps);
  const fileApps = data && Array.isArray(data.apps) && data.apps.length ? data.apps.filter((a) => backupApps.includes(a)) : null;
  if (!fileApps) return asked;
  return asked ? asked.filter((a) => fileApps.includes(a)) : fileApps;
}

// checkBackup(data, { apps }) -> { apps, byApp: { id: { ls: [[k, v]], db: { name, stores: { s: [[k, v]] } } } }, skipped }
// Pure: reads nothing from storage, throws on anything that isn't a FreeCore backup.
export function checkBackup(data, { apps } = {}) {
  if (!isObj(data) || data.app !== "FreeCore" || !isObj(data.localStorage)) throw new Error("That isn't a FreeCore backup file.");
  if (data.indexedDB != null && !isObj(data.indexedDB)) throw new Error("That backup file is damaged.");
  const scope = restoreScope(data, apps);
  const byApp = {};
  const row = (id) => byApp[id] || (byApp[id] = { ls: [], db: null });
  let skipped = 0, records = 0;
  for (const k of Object.keys(data.localStorage)) {
    const v = cleanLS(data.localStorage[k]);
    const id = appOfKey(k);
    if (v === undefined || !id || !LS_PREFIX.test(k) || !inScope(k, scope)) { skipped++; continue; }
    row(id).ls.push([k, v]);
  }
  for (const name of Object.keys(data.indexedDB || {})) {
    const d = data.indexedDB[name];
    const id = appOfKey(name);
    if (!DBS.includes(name) || !id || !inScope(name, scope) || !isObj(d) || !isObj(d.stores)) { skipped++; continue; }
    const stores = {};
    const names = Object.keys(d.stores);
    if (names.length > MAX_STORES) throw new Error("That backup file is damaged.");
    for (const s of names) {
      const pairs = d.stores[s];
      if (!validStoreName(s) || !Array.isArray(pairs)) { skipped++; continue; }
      const out = [];
      for (const p of pairs) {
        if (++records > MAX_RECORDS) throw new Error("That backup has too many items.");
        if (!Array.isArray(p) || p.length !== 2) { skipped++; continue; }
        const key = revive(p[0]);
        if (!validKey(key) || p[1] === undefined) { skipped++; continue; }
        out.push([key, revive(p[1])]);
      }
      stores[s] = out;
    }
    row(id).db = { name, stores };
  }
  return { apps: backupApps.filter((id) => byApp[id]), byApp, skipped };
}

// Opens an existing database as it is (never upgrades it, so a hostile "version"
// can't lock the app out of its own data). A database that doesn't exist yet is
// created at version 1 with the backup's stores; the app adds anything else it needs.
function openForRestore(name, storeNames) {
  return new Promise((res, rej) => {
    const r = indexedDB.open(name);
    r.onupgradeneeded = () => { for (const s of storeNames) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
const isBinary = (v) => (typeof Blob !== "undefined" && v instanceof Blob) || v instanceof ArrayBuffer || ArrayBuffer.isView(v) ||
  (typeof FileSystemHandle !== "undefined" && v instanceof FileSystemHandle);
// Merge restore: a record already on this device keeps its downloaded files / file
// handles (which backups leave out) instead of being overwritten without them.
function keepBinary(existing, incoming) {
  if (!isObj(existing) || !isObj(incoming)) return incoming;
  let out = incoming;
  for (const [k, v] of Object.entries(existing)) if (isBinary(v) && !(k in incoming)) { if (out === incoming) out = { ...incoming }; out[k] = v; }
  return out;
}
// All of one database's stores in ONE transaction: it all lands or none of it does.
async function writeDB({ name, stores }, replace) {
  const db = await openForRestore(name, Object.keys(stores));
  try {
    const names = Object.keys(stores).filter((s) => db.objectStoreNames.contains(s));
    if (!names.length) return 0;
    let n = 0;
    await new Promise((res, rej) => {
      const t = db.transaction(names, "readwrite");
      t.oncomplete = () => res();
      t.onabort = t.onerror = () => rej(t.error || new Error("The restore was cancelled."));
      const fail = (e) => { try { t.abort(); } catch {} rej(e); };
      try {
        for (const s of names) {
          const os = t.objectStore(s);
          if (replace) os.clear();
          for (const [k, v] of stores[s]) {
            if (replace) os.put(v, k);
            else { const g = os.get(k); g.onsuccess = () => { try { os.put(keepBinary(g.result, v), k); } catch (e) { fail(e); } }; }
            n++;
          }
        }
      } catch (e) { fail(e); }
    });
    return n;
  } finally { db.close(); }
}

// restoreBackup(data, { replace, apps }): merge (default) or replace. `apps`
// limits the restore to those apps; a single-app backup file is limited to its
// own apps automatically, so "replace" never wipes the other apps.
// Each app is restored as a unit: its database in one transaction, and its
// settings put back as they were if that fails, so a failed restore never leaves
// an app half-wiped. Rejects (with .restored and .failed) if any app failed.
export async function restoreBackup(data, { replace = false, apps } = {}) {
  const plan = checkBackup(data, { apps });
  let n = 0;
  const failed = [];
  for (const id of plan.apps) {
    const { ls, db } = plan.byApp[id];
    const mine = (k) => LS_PREFIX.test(k) && nameBelongsTo(k, id);
    const before = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (mine(k)) before.push([k, localStorage.getItem(k)]); }
    try {
      if (replace) for (const [k] of before) localStorage.removeItem(k);
      for (const [k, v] of ls) localStorage.setItem(k, v);
      const m = db ? await writeDB(db, replace) : 0;
      n += ls.length + m;
    } catch (e) {
      // Put this app's settings back exactly as they were.
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (mine(k)) localStorage.removeItem(k); }
        for (const [k, v] of before) localStorage.setItem(k, v);
      } catch {}
      failed.push(id);
    }
  }
  if (failed.length) throw Object.assign(new Error(`Couldn't restore ${failed.length === 1 ? "one app" : failed.length + " apps"}; ${failed.length === 1 ? "it was" : "they were"} left as before.`), { restored: n, failed });
  return n;
}

// Which apps have data in a backup object -> [{ id, settings, items }]
// (only the apps a single-app file is for).
export function backupContents(data) {
  const by = new Map();
  const scope = restoreScope(data, null);
  const row = (id) => { if (!by.has(id)) by.set(id, { id, settings: 0, items: 0 }); return by.get(id); };
  const ls = data && isObj(data.localStorage) ? data.localStorage : {};
  const dbs = data && isObj(data.indexedDB) ? data.indexedDB : {};
  for (const k of Object.keys(ls)) { const id = appOfKey(k); if (id && LS_PREFIX.test(k) && inScope(k, scope)) row(id).settings++; }
  for (const [name, d] of Object.entries(dbs)) {
    const id = appOfKey(name);
    if (id && DBS.includes(name) && inScope(name, scope)) row(id).items += Object.values((isObj(d) && isObj(d.stores) && d.stores) || {}).reduce((m, x) => m + (Array.isArray(x) ? x.length : 0), 0);
  }
  return backupApps.filter((id) => by.has(id)).map((id) => by.get(id));
}

// clearAppData(id, { offline }) removes one app's data from this device: its
// localStorage keys, all of its IndexedDB databases (including "-files" /
// "-offline" ones) and, with offline: true, its offline copy (Cache Storage).
// Never touches other apps. Resolves { keys, dbs, caches, blocked } where
// `blocked` lists databases another open tab is still using (deleted once it closes).
export async function clearAppData(id, { offline = false } = {}) {
  if (!id || !backupApps.includes(id) || id === "hub") throw new Error("Unknown app.");
  const out = { keys: 0, dbs: [], caches: 0, blocked: [] };
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i);
    if (k && nameBelongsTo(k, id)) { localStorage.removeItem(k); out.keys++; }
  }
  let names = null;
  try { if (indexedDB.databases) names = (await indexedDB.databases()).map((d) => d.name).filter(Boolean); } catch {}
  if (!names) names = appDataPrefixes(id).flatMap((p) => [p, p + "-files", p + "-offline"]);
  for (const name of names.filter((n) => nameBelongsTo(n, id))) {
    const r = await new Promise((res) => {
      let req;
      try { req = indexedDB.deleteDatabase(name); } catch { return res("error"); }
      req.onsuccess = () => res("ok"); req.onerror = () => res("error");
      req.onblocked = () => res("blocked"); // the delete still finishes when the other tab closes
    });
    if (r === "ok") out.dbs.push(name); else if (r === "blocked") out.blocked.push(name);
  }
  if (offline && self.caches) {
    try { for (const k of await caches.keys()) if (nameBelongsTo(k, id) && (await caches.delete(k))) out.caches++; } catch {}
  }
  return out;
}

export function backupDialog(opts) {
  // Used directly as an onclick handler too, so `opts` may be an Event.
  const only = opts && !(typeof Event !== "undefined" && opts instanceof Event) ? scopeOf(opts.apps) : null;
  if (!U) return;
  const { h, dialog, toast, downloadBlob, pickFiles, fmt } = U;
  const info = h("p.small.muted", "Counting…");
  makeBackup({ apps: only }).then((b) => { const size = JSON.stringify(b).length; const recs = Object.values(b.indexedDB).reduce((n, d) => n + Object.values(d.stores).reduce((m, s) => m + s.length, 0), 0); info.textContent = `${Object.keys(b.localStorage).length} settings and ${recs} saved items, about ${fmt.bytes(size)}.`; });
  dialog({
    title: "Backup & move to a new device",
    body: h("div.stack",
      h("p", "No accounts means your stuff lives on this device. Save one file with everything every Free app has saved here (playlists, library, podcasts, places, routes, watch history, profiles, settings), then open it on your new phone or computer."),
      info,
      h("div.row.wrap",
        h("button.btn.primary", { type: "button", onclick: async () => {
          const b = await makeBackup({ apps: only });
          downloadBlob(new Blob([JSON.stringify(b)], { type: "application/json" }), `freecore-${only ? only.join("-") + "-" : ""}backup-${new Date().toISOString().slice(0, 10)}.json`);
          toast("Backup saved. Keep it somewhere safe.");
        } }, "Save backup file"),
        h("button.btn", { type: "button", onclick: async () => {
          const [f] = await pickFiles({ accept: ".json,application/json", multiple: false });
          if (!f) return;
          try {
            // Fail early and politely on anything that can't be a backup (a huge or binary file).
            if (f.size > BACKUP_MAX_BYTES) throw new Error(`That file is too big to be a FreeCore backup (over ${fmt.bytes(BACKUP_MAX_BYTES)}).`);
            let data;
            try { data = JSON.parse(await f.text()); } catch { throw new Error("That file isn't a FreeCore backup (it couldn't be read)."); }
            checkBackup(data); // throws for anything that isn't a FreeCore backup
            // Pick which apps to restore (all ticked); a scoped dialog only offers its own apps.
            const contents = backupContents(data).filter((c) => !only || only.includes(c.id));
            if (!contents.length) throw new Error(only ? "That backup has nothing for this app." : "That backup is empty.");
            const names = U.appName || ((id) => id);
            const boxes = contents.map((c) => {
              const cb = h("input", { type: "checkbox", checked: true, value: c.id });
              return { cb, el: h("label.row.restore-app", cb, h("span.grow", names(c.id)), h("span.small.muted", [c.settings ? c.settings + " settings" : "", c.items ? c.items + " items" : ""].filter(Boolean).join(", "))) };
            });
            const how = await dialog({ title: "Restore backup",
              body: h("div.stack", h("p.muted", `Backup from ${isNaN(new Date(data.created)) ? "an unknown date" : new Date(data.created).toLocaleString()}. Add it to what's on this device, or replace the chosen apps' data with it?`),
                contents.length > 1 ? h("div.stack.restore-apps", { role: "group", "aria-label": "Apps to restore" }, boxes.map((b) => b.el)) : null),
              actions: [{ label: "Cancel" }, { label: "Replace", value: "replace", danger: true }, { label: "Add to this device", value: "merge", primary: true }] });
            if (!how) return;
            const chosen = boxes.filter((b) => b.cb.checked).map((b) => b.cb.value);
            if (!chosen.length) { toast("Nothing chosen to restore."); return; }
            const n = await restoreBackup(data, { replace: how === "replace", apps: chosen });
            toast(`Restored ${n} items. Reloading…`);
            setTimeout(() => location.reload(), 1200);
          } catch (e) {
            toast(String((e && e.message) || "Couldn't read that file."));
            if (e && e.restored) setTimeout(() => location.reload(), 2400);
          }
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
// sendToMessenger({ text, url })              plain text + link (as before)
// sendToMessenger(card) / ({ card, text, url, to })  a rich card (core/messenger.js):
//   new FreeMessenger builds show a card, old ones the card's text and link. An
//   invalid card falls back to text/url when given, else nothing is opened.
// Returns the URL opened (a Promise for cards), or null.
export function sendToMessenger(opts) {
  const card = opts && typeof opts === "object" ? (opts.card !== undefined ? opts.card : opts.v !== undefined && opts.route !== undefined ? opts : null) : null;
  if (card) {
    if (validateCard(card)) return shareCard(card, opts.card !== undefined ? { to: opts.to, choose: opts.choose } : {});
    if (!(opts.text || opts.url) || opts.card === undefined) return null;
  }
  const url = messengerLink(opts);
  window.open(url, "freemessenger");
  return url;
}
