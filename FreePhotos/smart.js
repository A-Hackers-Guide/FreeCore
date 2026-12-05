// Smart tools (all on this device): duplicate & near-duplicate finder
// (perceptual hash), blurry photos, documents / receipts / screenshots,
// colour search; the PIN-locked Hidden album; and the Places map
// (read-only OpenStreetMap tiles - only map tiles are requested, never photos).
// No face recognition, by design.
import { h, icon, iconBtn, clear, toast, fmt, confirmDialog, dialog, debounce, device, celebrate, plural } from "../core/core.js";
import { burstGroups } from "./events.js";
import { store, onWhile } from "./store.js";
import { lib, allItems, hiddenItems, trash, restore, setHidden, byColour, analyzeLibrary, needsAnalysis, analysisState, byTaken } from "./library.js";
import { groupSimilar, bestOf, isBlurry, COLOURS, similarColours } from "./analyze.js";
import { photoGrid, emptyState, btn, chipRow, thumbImg, setSelection, go } from "./ui.js";
import { openViewer, startSlideshow } from "./viewer.js";
import { vaultOn, vaultUnlocked, unlockVault, unlockFailMessage, enableVaultDialog, changePassphraseDialog, turnOffVault, resetVault, lockVault, encryptedItems, encryptPending } from "./vault.js";

const open = (it, list) => openViewer(list, list.indexOf(it));

/* ------------------------------------------------------------ analysis bar */

function analysisBar(onDone) {
  const box = h("div.note.an-bar");
  const paint = () => {
    const todo = needsAnalysis().length;
    clear(box);
    box.hidden = false;
    if (analysisState.running) {
      box.append(h("div.spinner.sm"), h("div.grow", `Looking at your photos on this device… ${fmt.num(analysisState.done)} of ${fmt.num(analysisState.total)}`));
    } else if (todo) {
      box.append(h("span", { html: icon("sparkle"), style: "display:contents" }), h("div.grow", `${fmt.num(todo)} photo${todo === 1 ? "" : "s"} not checked yet. It takes a moment and happens only on this device.`),
        h("button.btn.sm.primary", { type: "button", onclick: () => { analyzeLibrary().then(() => onDone && onDone()); paint(); } }, "Check now"));
    } else box.hidden = true;
  };
  paint();
  box.watch = (page) => onWhile(page, "analysis", () => { paint(); if (!analysisState.running) onDone && onDone(); });
  return box;
}

/* ------------------------------------------------------------ smart tools */

const TABS = [["dupes", "Duplicates"], ["bursts", "Bursts & series"], ["blurry", "Blurry"], ["docs", "Documents"], ["shots", "Screenshots"], ["colour", "Colours"]];

export function smartPage(q = {}) {
  let tab = TABS.some(([k]) => k === q.t) ? q.t : store.get("smartTab", "dupes");
  let colour = q.c || null;
  const body = h("div.smart-body");
  const bar = analysisBar(() => render());
  const tabs = chipRow(TABS, tab, (v) => { tab = v; store.set("smartTab", v); history.replaceState(null, "", "#/smart?t=" + v); render(); }, "wrap");
  const page = h("div.page.smart-page",
    h("div.page-head", h("h1", "Smart tools"), h("span.muted.small", "On this device only · no face recognition")),
    tabs, bar, body);
  const render = () => {
    clear(body);
    const items = allItems().filter((i) => i.kind === "image");
    if (!items.length) { body.append(emptyState("photo", "No photos yet", "Add some photos first.")); return; }
    if (tab === "dupes") body.append(dupesView(items));
    else if (tab === "bursts") body.append(burstsView(items));
    else if (tab === "blurry") body.append(listView(items.filter((i) => isBlurry(i.an)), "blurOn", "No blurry photos found", "Photos that look out of focus or shaken show up here, so you can review and clear them out."));
    else if (tab === "docs") {
      const docs = items.filter((i) => i.an && i.an.k);
      const rec = docs.filter((i) => i.an.k === "receipt"), pap = docs.filter((i) => i.an.k === "document");
      body.append(rec.length ? h("div.section", h("h2", "Receipts"), h("span.muted.small", String(rec.length))) : null, rec.length ? photoGrid({ items: rec, group: "none", onOpen: open }) : null,
        pap.length ? h("div.section", h("h2", "Documents & notes"), h("span.muted.small", String(pap.length))) : null, pap.length ? photoGrid({ items: pap, group: "none", onOpen: open }) : null,
        !docs.length ? emptyState("docScan", "No documents found", "Photos of paper (receipts, letters, notes, whiteboards) are sorted here automatically.", btn("docScan", "Scan a document", () => go("#/create/scan"), "primary")) : null);
      const tok = (render.tok = (render.tok || 0) + 1); // the OCR section is added once the module has loaded, unless the page was redrawn meanwhile
      import("./textfromphoto.js").then((m) => { if (render.tok === tok && tab === "docs") body.append(m.docScanPanel({ photoGrid, onOpen: open })); }).catch(() => {});
    } else if (tab === "shots") body.append(listView(items.filter((i) => i.screenshot), "phone", "No screenshots", "Screenshots are recognised by their name and screen-like size."));
    else body.append(colourView(colour, (c) => { colour = c; history.replaceState(null, "", "#/smart?t=colour" + (c ? "&c=" + c : "")); }));
  };
  function listView(list, ic, title, text) {
    if (!list.length) return emptyState(ic, title, text);
    let grid;
    return h("div",
      h("div.row.wrap", h("span.muted.small", `${list.length} photo${list.length === 1 ? "" : "s"}`), h("div.grow"),
        btn("select", "Select all", () => setSelection(list.map((i) => i.id), list[0].id), "ghost sm"),
        btn("slideshow", "Review", () => startSlideshow(list, 0, { transition: "fade" }), "ghost sm")),
      (grid = photoGrid({ items: list, group: "none", onOpen: open })));
  }
  function dupesView(items) {
    const box = h("div.stack");
    let dist = store.get("dupeDist", 6);
    const groupsBox = h("div.stack");
    const draw = () => {
      clear(groupsBox);
      const groups = groupSimilar(items.filter((i) => i.an && i.an.h).map((it) => ({ hash: it.an.h, it })), dist, (a, b) => similarColours(a.it.an, b.it.an)).map((g) => g.map((e) => e.it).sort((a, b) => a.taken - b.taken));
      if (!groups.length) { groupsBox.append(emptyState("dupe", "No duplicates found", needsAnalysis().length ? "Check the remaining photos first (above)." : "Nothing looks alike at this setting. Try \"Similar\" or \"Loose\".")); return; }
      const extras = groups.reduce((s, g) => s + g.length - 1, 0);
      groupsBox.append(h("div.row.wrap", h("span.muted.small", `${groups.length} group${groups.length === 1 ? "" : "s"} · ${extras} extra cop${extras === 1 ? "y" : "ies"}`), h("div.grow"),
        btn("delete", "Trash all extras", async () => {
          const ids = groups.flatMap((g) => { const keep = bestOf(g); return g.filter((i) => i !== keep && !i.fav).map((i) => i.id); });
          if (!ids.length) { toast("Nothing to trash: the extras are favourites."); return; }
          if (!(await confirmDialog(`Move ${ids.length} to trash?`, "Keeps the best photo of each group (favourites, picks, ratings, sharpness and size decide) and never trashes favourites. You can restore from Trash.", "Move to trash"))) return;
          const freed = ids.reduce((s, id) => s + ((lib.items.get(id) || {}).size || 0), 0);
          await trash(ids);
          toast(`Moved ${ids.length} to trash`, { action: "Undo", onAction: () => restore(ids), ms: 8000 });
          celebrate(`Tidy! ${fmt.bytes(freed)} will be freed when the trash is emptied.`);
        }, "danger sm")));
      for (const g of groups.slice(0, 200)) {
        const keep = bestOf(g);
        const row = h("div.dupe-group",
          h("div.dupe-row", g.map((it) => h("div.dupe-cell" + (it === keep ? ".keep" : ""),
            h("button.dupe-thumb", { type: "button", "aria-label": "Open " + it.name, onclick: () => openViewer(g, g.indexOf(it)) }, thumbImg(it)),
            h("span.dupe-meta", it === keep ? "Keep" : (it.w && it.h ? `${it.w}×${it.h}` : ""), " · ", fmt.bytes(it.size || 0)),
            it === keep ? null : h("button.btn.ghost.sm", { type: "button", onclick: async () => { await trash([it.id]); toast("Moved to trash", { action: "Undo", onAction: () => restore([it.id]) }); } }, "Trash")))),
          h("div.row", h("span.small.muted.grow", `${g.length} alike · ${new Date(g[0].taken).toLocaleDateString()}`),
            btn("check", "Keep best only", async () => { const ids = g.filter((i) => i !== keep && !i.fav).map((i) => i.id); if (ids.length) { await trash(ids); toast(`Moved ${ids.length} to trash`, { action: "Undo", onAction: () => restore(ids) }); } }, "ghost sm")));
        groupsBox.append(row);
      }
    };
    box.append(h("div.field", h("span.small.muted", "How alike"), chipRow([["2", "Exact"], ["6", "Similar"], ["10", "Loose"]], String(dist), (v) => { dist = +v; store.set("dupeDist", dist); draw(); })), groupsBox);
    draw();
    return box;
  }
  // Bursts & series: shots taken seconds apart that look alike. Keep the best, trash the rest.
  function burstsView(items) {
    const box = h("div.stack");
    let secs = store.get("burstSecs", 2);
    const groupsBox = h("div.stack");
    const draw = () => {
      clear(groupsBox);
      const groups = burstGroups(items, { seconds: secs });
      if (!groups.length) { groupsBox.append(emptyState("dupe", "No bursts found", "Photos taken a few seconds apart that look alike show up here, so you can keep the best of each series.")); return; }
      const extras = groups.reduce((s, g) => s + g.length - 1, 0);
      groupsBox.append(h("div.row.wrap", h("span.muted.small", `${plural(groups.length, "series", "series")} · ${plural(extras, "extra shot")}`), h("div.grow"),
        btn("delete", "Keep the best of each", async () => {
          const ids = groups.flatMap((g) => { const keep = bestOf(g); return g.filter((i) => i !== keep && !i.fav && i.flag !== "pick").map((i) => i.id); });
          if (!ids.length) { toast("Nothing to trash: the rest are favourites or picks."); return; }
          if (!(await confirmDialog(`Move ${ids.length} to trash?`, "Keeps the best shot of each series (favourites, picks, ratings, sharpness and size decide) and never trashes favourites or picks. You can restore from Trash.", "Move to trash"))) return;
          await trash(ids);
          toast(`Moved ${ids.length} to trash`, { action: "Undo", onAction: () => restore(ids), ms: 8000 });
        }, "danger sm")));
      for (const g of groups.slice(0, 150)) {
        const keep = bestOf(g);
        groupsBox.append(h("div.dupe-group",
          h("div.dupe-row", g.slice(0, 30).map((it) => h("div.dupe-cell" + (it === keep ? ".keep" : ""),
            h("button.dupe-thumb", { type: "button", "aria-label": "Open " + it.name, onclick: () => openViewer(g, g.indexOf(it)) }, thumbImg(it)),
            h("span.dupe-meta", it === keep ? "Best" : new Date(it.taken).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", second: "2-digit" })),
            it === keep ? null : h("button.btn.ghost.sm", { type: "button", onclick: async () => { await trash([it.id]); toast("Moved to trash", { action: "Undo", onAction: () => restore([it.id]) }); } }, "Trash")))),
          h("div.row", h("span.small.muted.grow", `${g.length} shots · ${new Date(g[0].taken).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`),
            btn("slideshow", "Compare", () => import("./cull.js").then((m) => m.cullWith(g)), "ghost sm"),
            btn("check", "Keep best only", async () => { const ids = g.filter((i) => i !== keep && !i.fav && i.flag !== "pick").map((i) => i.id); if (ids.length) { await trash(ids); toast(`Moved ${ids.length} to trash`, { action: "Undo", onAction: () => restore(ids) }); } }, "ghost sm"))));
      }
    };
    box.append(h("div.field", h("span.small.muted", "Shots taken within"), chipRow([["1", "1 second"], ["2", "2 seconds"], ["5", "5 seconds"], ["15", "15 seconds"]], String(secs), (v) => { secs = +v; store.set("burstSecs", secs); draw(); })), groupsBox);
    draw();
    return box;
  }
  function colourView(cur, setCur) {
    const out = h("div.stack");
    const res = h("div");
    const show = (c) => {
      cur = c; setCur(c);
      for (const b of sw.children) b.classList.toggle("on", b.dataset.c === c);
      clear(res);
      if (!c) { res.append(h("p.muted", "Pick a colour to find photos where it stands out. Try it with \"blue\" or \"green\" in Search too.")); return; }
      const list = byColour(c);
      res.append(list.length ? h("div", h("p.muted.small", `${list.length} photo${list.length === 1 ? "" : "s"}, strongest first`), photoGrid({ items: list, group: "none", keepOrder: true, onOpen: open })) : emptyState("palette", "No matches", "No photos are mostly that colour."));
    };
    const sw = h("div.colour-pick", COLOURS.map((c) => h("button.colour-sw", { type: "button", dataset: { c: c.id }, title: c.label, "aria-label": c.label, style: { "--c": c.css }, onclick: () => show(cur === c.id ? null : c.id) }, h("i"), h("span", c.label))));
    out.append(sw, res);
    show(cur);
    return out;
  }
  render();
  onWhile(page, "library", debounce(() => { if (!analysisState.running) render(); }, 400));
  bar.watch(page);
  if (needsAnalysis().length && !analysisState.running && store.get("autoAnalyze", true)) setTimeout(() => analyzeLibrary(), 300);
  return page;
}

/* ------------------------------------------------------------ hidden album */

// The Hidden album is a privacy screen, not encryption: hidden photos stay out
// of the timeline, albums, search, memories and slideshows, and seeing them
// needs the PIN (salted PBKDF2-SHA-256, checked on this device).
let unlockedUntil = 0;
const enc = new TextEncoder();
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function pinHash(pin, salt, iter = 150000) {
  const key = await crypto.subtle.importKey("raw", enc.encode(String(pin)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256);
  return b64(new Uint8Array(bits));
}
export const hasPin = () => !!store.get("lock", null);
export const isUnlocked = () => (vaultOn() ? vaultUnlocked() : !hasPin() || Date.now() < unlockedUntil);
export const lockNow = () => { unlockedUntil = 0; lockVault(); };
async function setPin(pin) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  store.set("lock", { salt: b64(salt), iter: 150000, hash: await pinHash(pin, salt) });
}
async function checkPin(pin) {
  const l = store.get("lock", null);
  if (!l) return true;
  return (await pinHash(pin, unb64(l.salt), l.iter || 150000)) === l.hash;
}
function pinField(label) {
  return h("input.input.pin-input", { type: "password", inputmode: "numeric", autocomplete: "off", maxlength: "12", placeholder: label, "aria-label": label });
}
async function askNewPin() {
  const a = pinField("New PIN (4–12 digits)"), b = pinField("Repeat the PIN");
  const ok = await dialog({ title: "Set a PIN for Hidden", body: h("div.stack", h("p.small.muted", "You'll need it to see hidden photos. If you forget it, you can reset it, which unhides everything (photos are never deleted)."), a, b), actions: [{ label: "Cancel", value: false }, { label: "Set PIN", primary: true, value: true }], onOpen: () => setTimeout(() => a.focus(), 50) });
  if (!ok) return false;
  if (!/^\d{4,12}$/.test(a.value)) { toast("Use 4 to 12 digits."); return false; }
  if (a.value !== b.value) { toast("The PINs don't match."); return false; }
  await setPin(a.value);
  unlockedUntil = Date.now() + 5 * 60000;
  toast("PIN set.");
  return true;
}

export function hiddenPage() {
  const page = h("div.page.hidden-page");
  const render = () => {
    clear(page);
    const head = h("div.page-head", h("h1", "Hidden"), h("span", { html: icon("lock"), style: "display:contents" }));
    if (!isUnlocked() && vaultOn()) {
      const pass = h("input.input", { type: "password", autocomplete: "off", placeholder: "Passphrase", "aria-label": "Passphrase" });
      let tries = 0;
      const unlock = async () => {
        if (await unlockVault(pass.value)) render();
        else { tries++; pass.value = ""; toast(unlockFailMessage()); if (tries >= 3) forgot.hidden = false; }
      };
      pass.addEventListener("keydown", (e) => { if (e.key === "Enter") unlock(); });
      const forgot = h("div.row.wrap", { hidden: true }, h("span.small.muted.grow", "Forgot it? The encrypted photos can't be recovered, but you can reset."),
        h("button.btn.danger.sm", { type: "button", onclick: async () => { if (await resetVault()) render(); } }, "Reset encryption"));
      page.append(head, h("div.card.stack.lock-card", h("span.lock-ic", { html: icon("key") }), h("p", "Hidden photos are encrypted. Enter your passphrase."), pass,
        h("button.btn.primary", { type: "button", onclick: unlock }, "Unlock"), forgot));
      setTimeout(() => pass.focus(), 60);
      return;
    }
    if (!isUnlocked()) {
      const pin = pinField("PIN");
      let tries = 0;
      const unlock = async () => {
        if (await checkPin(pin.value)) { unlockedUntil = Date.now() + 5 * 60000; render(); }
        else { tries++; pin.value = ""; toast(tries >= 3 ? "Wrong PIN. Forgot it? Use Reset below." : "Wrong PIN."); if (tries >= 3) resetRow.hidden = false; }
      };
      pin.addEventListener("keydown", (e) => { if (e.key === "Enter") unlock(); });
      const resetRow = h("div.row.wrap", { hidden: true }, h("span.small.muted.grow", "Resetting removes the PIN and puts every hidden photo back in your library."),
        h("button.btn.danger.sm", { type: "button", onclick: async () => { if (await confirmDialog("Reset the PIN?", "All hidden photos go back to your library (nothing is deleted).", "Reset", true)) { await setHidden(hiddenItems().map((i) => i.id), false); store.remove("lock"); unlockedUntil = 0; toast("PIN removed."); render(); } } }, "Reset PIN"));
      page.append(head, h("div.card.stack.lock-card", h("span.lock-ic", { html: icon("lock") }), h("p", "Enter your PIN to see hidden photos."), pin,
        h("button.btn.primary", { type: "button", onclick: unlock }, "Unlock"), resetRow));
      setTimeout(() => pin.focus(), 60);
      return;
    }
    const items = hiddenItems();
    const encN = encryptedItems().filter((i) => i.hidden && !i.trashed).length, linkedN = items.filter((i) => i.src === "fs").length;
    if (vaultOn()) {
      page.append(head,
        h("div.row.wrap",
          btn("lock", "Lock now", () => { lockNow(); render(); }, "ghost sm"),
          btn("key", "Change passphrase", () => changePassphraseDialog(), "ghost sm"),
          btn("lock", "Turn off encryption", async () => { if (await turnOffVault()) render(); }, "ghost sm"),
          items.length ? btn("eye", "Unhide all", async () => { const ids = items.map((i) => i.id); const n = await setHidden(ids, false); if (n) toast(`${n} back in your library.`, { action: "Undo", onAction: () => setHidden(ids, true) }); }, "ghost sm") : null),
        h("p.small.vault-note", h("span", { html: icon("key"), style: "display:contents" }), ` Encrypted on this device: ${encN} of ${items.length}.` + (linkedN ? ` ${linkedN} from linked folders can't be encrypted.` : "") + (items.length - encN - linkedN > 0 ? " Encrypting the rest…" : "")),
        items.length ? photoGrid({ items, group: "month", onOpen: (it, list) => openViewer(list, list.indexOf(it)) }) : emptyState("visibilityOff", "Nothing hidden", "Open a photo, then More → Hide. Or select photos and choose More → Hide."));
      if (items.length - encN - linkedN > 0) encryptPending().then((n) => { if (n && page.isConnected) render(); });
      return;
    }
    page.append(head,
      h("div.row.wrap",
        btn("key", "Encrypt hidden photos…", async () => { if (await enableVaultDialog()) render(); }, "ghost sm"),
        hasPin() ? btn("lock", "Lock now", () => { lockNow(); render(); }, "ghost sm") : btn("lock", "Set a PIN", async () => { if (await askNewPin()) render(); }, "primary sm"),
        hasPin() ? btn("edit", "Change PIN", async () => { await askNewPin(); }, "ghost sm") : null,
        items.length ? btn("eye", "Unhide all", async () => { const ids = items.map((i) => i.id); await setHidden(ids, false); toast(`${ids.length} back in your library.`, { action: "Undo", onAction: () => setHidden(ids, true) }); }, "ghost sm") : null),
      h("p.small.muted", "Hidden photos stay out of Photos, albums, search, memories and slideshows. This is a privacy screen on this device, not encryption: choose Encrypt hidden photos to lock them with a passphrase."),
      items.length ? photoGrid({ items, group: "month", onOpen: (it, list) => openViewer(list, list.indexOf(it)) }) : emptyState("visibilityOff", "Nothing hidden", "Open a photo, then More → Hide. Or select photos and choose More → Hide."));
    if (!hasPin()) page.append(h("p.small.muted", "Tip: set a PIN so only you can open Hidden."));
  };
  render();
  onWhile(page, "library", debounce(() => { if (isUnlocked()) render(); }, 300));
  onWhile(page, "vaultlock", () => render()); // locked (idle, hidden, Lock now): back to the lock screen, decrypted thumbnails gone
  return page;
}

/* --------------------------------------------------------------- map view */

const TILE = 256;
const lon2x = (lon, z) => ((lon + 180) / 360) * TILE * 2 ** z;
const lat2y = (lat, z) => { const r = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * TILE * 2 ** z; };
const x2lon = (x, z) => (x / (TILE * 2 ** z)) * 360 - 180;
const y2lat = (y, z) => { const n = Math.PI - (2 * Math.PI * y) / (TILE * 2 ** z); return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); };

// Groups points that would overlap on screen at zoom z. Pure, exported for tests.
export function clusterPoints(points, z, cell = 60) {
  const cells = new Map();
  for (const p of points) {
    const x = lon2x(p.lon, z), y = lat2y(p.lat, z);
    const k = Math.floor(x / cell) + ":" + Math.floor(y / cell);
    let c = cells.get(k);
    if (!c) { c = { x: 0, y: 0, items: [] }; cells.set(k, c); }
    c.x += x; c.y += y; c.items.push(p.item);
  }
  return [...cells.values()].map((c) => ({ x: c.x / c.items.length, y: c.y / c.items.length, items: c.items }));
}

export function mapPage() {
  const allPts = allItems().filter((i) => i.gps && isFinite(i.gps.lat) && isFinite(i.gps.lon)).map((i) => ({ lat: i.gps.lat, lon: i.gps.lon, item: i, y: new Date(i.taken).getFullYear() }));
  let pts = allPts;
  const page = h("div.page.map-page");
  const years = [...new Set(allPts.map((p) => p.y))].sort((a, b) => b - a);
  let year = "all";
  const counter = h("span.muted.small", allPts.length ? `${fmt.num(allPts.length)} photos with a location` : "");
  const yearRow = years.length > 1 ? chipRow([["all", "All years"], ...years.slice(0, 30).map((y) => [String(y), String(y)])], "all", (v) => {
    year = v; pts = v === "all" ? allPts : allPts.filter((p) => String(p.y) === v); clusterCache.clear();
    counter.textContent = `${fmt.num(pts.length)} photo${pts.length === 1 ? "" : "s"} with a location${v === "all" ? "" : " in " + v}`;
    clear(strip); fit();
  }, "wrap map-years") : null;
  page.append(h("div.page-head", h("h1", "Places"), counter), yearRow);
  if (!pts.length) { page.append(emptyState("map", "No photos with a location", "Photos taken with location turned on appear on the map. Location never leaves your device; only map tiles are loaded.")); return page; }
  if (!navigator.onLine) page.append(h("p.small.muted", "You're offline: map tiles you've seen before still show; markers always work."));
  const tiles = h("div.map-tiles"), marks = h("div.map-marks");
  const view = h("div.map-view", { tabindex: "0", role: "application", "aria-label": "Map of your photos. Arrow keys pan, plus and minus zoom.", dataset: { nav: "off" } }, tiles, marks,
    h("div.map-ctl", iconBtn("add", "Zoom in", () => zoomAt(1)), iconBtn("remove", "Zoom out", () => zoomAt(-1)), iconBtn("aspect", "Fit all photos", () => fit())),
    h("a.map-attr", { href: "https://www.openstreetmap.org/copyright", target: "_blank", rel: "noopener" }, "© OpenStreetMap contributors"));
  const strip = h("div.map-strip");
  page.append(view, strip);
  let z = 2, cx = 0, cy = 0; // centre in world px at zoom z
  const size = () => { const r = view.getBoundingClientRect(); return [r.width || 360, r.height || 400]; };
  function fit() {
    const [W, H] = size();
    let minLa = 90, maxLa = -90, minLo = 180, maxLo = -180;
    for (const p of pts) { minLa = Math.min(minLa, p.lat); maxLa = Math.max(maxLa, p.lat); minLo = Math.min(minLo, p.lon); maxLo = Math.max(maxLo, p.lon); }
    for (z = 16; z > 1; z--) { if (lon2x(maxLo, z) - lon2x(minLo, z) < W * 0.8 && lat2y(minLa, z) - lat2y(maxLa, z) < H * 0.8) break; }
    cx = (lon2x(minLo, z) + lon2x(maxLo, z)) / 2; cy = (lat2y(minLa, z) + lat2y(maxLa, z)) / 2;
    draw();
  }
  function zoomAt(d, px, py) {
    const [W, H] = size();
    const nz = Math.max(1, Math.min(18, z + d));
    if (nz === z) return;
    const ox = px == null ? 0 : px - W / 2, oy = py == null ? 0 : py - H / 2;
    const k = 2 ** (nz - z);
    cx = (cx + ox) * k - ox; cy = (cy + oy) * k - oy; z = nz;
    draw();
  }
  let raf = 0;
  const draw = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); };
  // Clusters only depend on the zoom level: worked out once per zoom, and marker
  // buttons are kept between frames so panning doesn't rebuild hundreds of thumbnails.
  const clusterCache = new Map();
  const clustersAt = (zz) => { if (!clusterCache.has(zz)) clusterCache.set(zz, clusterPoints(pts, zz, 64)); return clusterCache.get(zz); };
  let markEls = new Map(), markZ = -1;
  function paint() {
    const [W, H] = size();
    const n = 2 ** z, world = TILE * n;
    cy = Math.max(0, Math.min(world, cy));
    const left = cx - W / 2, top = cy - H / 2;
    const tx0 = Math.floor(left / TILE), ty0 = Math.max(0, Math.floor(top / TILE)), tx1 = Math.floor((left + W) / TILE), ty1 = Math.min(n - 1, Math.floor((top + H) / TILE));
    const want = new Map();
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const x = ((tx % n) + n) % n;
      want.set(`${z}/${x}/${ty}@${tx}`, [x, ty, tx * TILE - left, ty * TILE - top]);
    }
    for (const img of [...tiles.children]) { const k = img.dataset.k; if (!want.has(k)) img.remove(); else { const [, , l, t] = want.get(k); img.style.transform = `translate(${l}px,${t}px)`; want.delete(k); } }
    for (const [k, [x, ty, l, t]] of want) {
      tiles.append(h("img", { src: `https://tile.openstreetmap.org/${z}/${x}/${ty}.png`, alt: "", draggable: "false", referrerpolicy: "no-referrer", dataset: { k }, style: { transform: `translate(${l}px,${t}px)` }, onerror: (e) => { e.currentTarget.style.visibility = "hidden"; } }));
    }
    if (markZ !== z || marks.dataset.year !== year) { clear(marks); markEls = new Map(); markZ = z; marks.dataset.year = year; }
    const clusters = clustersAt(z);
    const keep = new Set();
    for (const c of clusters) {
      // wrap horizontally to the copy nearest the view
      let x = c.x - left; x -= Math.round((c.x - cx) / world) * world;
      const y = c.y - top;
      if (x < -40 || y < -40 || x > W + 40 || y > H + 40) continue;
      keep.add(c);
      let m = markEls.get(c);
      if (!m) {
        m = h("button.map-mark", { type: "button", "aria-label": `${c.items.length} photo${c.items.length === 1 ? "" : "s"} here`, onclick: (e) => { e.stopPropagation(); pick(c); } }, thumbImg(c.items[0]), c.items.length > 1 ? h("span.map-count", c.items.length > 999 ? "999+" : String(c.items.length)) : null);
        markEls.set(c, m); marks.append(m);
      }
      m.style.transform = `translate(${x}px,${y}px)`;
    }
    for (const [c, m] of markEls) if (!keep.has(c)) { m.remove(); markEls.delete(c); }
  }
  function pick(c) {
    const list = byTaken(c.items);
    clear(strip).append(h("div.row", h("strong.grow", `${list.length} photo${list.length === 1 ? "" : "s"}`),
      list.length > 1 && z < 16 ? btn("zoomIn", "Zoom in here", () => { const [W, H] = size(); const left = cx - W / 2, top = cy - H / 2; zoomAt(Math.min(3, 18 - z), c.x - left, c.y - top); }, "ghost sm") : null,
      btn("slideshow", "Slideshow", () => startSlideshow(list, 0), "ghost sm"),
      iconBtn("close", "Close", () => clear(strip))),
      h("div.shelf", list.slice(0, 60).map((it, i) => h("button.map-thumb", { type: "button", onclick: () => openViewer(list, i), "aria-label": it.name }, thumbImg(it)))));
  }
  // pan / zoom
  const ptrs = new Map();
  let pinch = 0, moved = false;
  view.addEventListener("pointerdown", (e) => { if (e.target.closest(".map-ctl,.map-mark,.map-attr")) return; view.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); moved = false; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  view.addEventListener("pointermove", (e) => {
    if (!ptrs.has(e.pointerId)) return;
    const [px, py] = ptrs.get(e.pointerId);
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptrs.size === 1) { cx -= e.clientX - px; cy -= e.clientY - py; if (Math.abs(e.clientX - px) + Math.abs(e.clientY - py) > 2) moved = true; draw(); }
    else if (ptrs.size === 2 && pinch) {
      const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const r = view.getBoundingClientRect();
      if (d / pinch > 1.6) { zoomAt(1, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); pinch = d; }
      else if (d / pinch < 0.62) { zoomAt(-1, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); pinch = d; }
    }
  });
  const up = (e) => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = 0; };
  view.addEventListener("pointerup", up); view.addEventListener("pointercancel", up);
  view.addEventListener("dblclick", (e) => { const r = view.getBoundingClientRect(); zoomAt(1, e.clientX - r.left, e.clientY - r.top); });
  view.addEventListener("wheel", (e) => { e.preventDefault(); const r = view.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1 : -1, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  view.addEventListener("keydown", (e) => {
    const step = 80;
    const k = e.key;
    if (k === "ArrowLeft") cx -= step; else if (k === "ArrowRight") cx += step; else if (k === "ArrowUp") cy -= step; else if (k === "ArrowDown") cy += step;
    else if (k === "+" || k === "=" || k === "-") { e.preventDefault(); e.stopPropagation(); return zoomAt(k === "-" ? -1 : 1); } // not the grid-size shortcut
    else if (k === "Enter") { const [W, H] = size(); const left = cx - W / 2, top = cy - H / 2; const cs = clustersAt(z).map((c) => [Math.hypot(c.x - left - W / 2, c.y - top - H / 2), c]).sort((a, b) => a[0] - b[0]); if (cs[0]) pick(cs[0][1]); e.preventDefault(); return; }
    else return;
    e.preventDefault(); e.stopPropagation(); draw();
  });
  void moved;
  const ro = new ResizeObserver(() => { if (!page.isConnected && page.dataset.shown) { ro.disconnect(); return; } if (page.isConnected) page.dataset.shown = "1"; draw(); });
  ro.observe(view);
  addEventListener("hashchange", () => { if (!page.isConnected) ro.disconnect(); }, { once: true });
  setTimeout(() => { fit(); if (device.form === "tv") view.focus(); }, 0);
  return page;
}
void x2lon; void y2lat;
