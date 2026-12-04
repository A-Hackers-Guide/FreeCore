import { h, fmt, toast, pickFiles, menu, promptDialog, confirmDialog, throttle } from "../../core/core.js";
import * as local from "../local.js";
import { S } from "../ctx.js";
import { tile, emptyBox, vi, vbtn, pageHead } from "../ui.js";
import { importPlaylistFile } from "./shows.js";
import { virtualGrid, lazyArt } from "../vgrid.js";
import { makeIndex, filterSort, storageErrorText } from "../robust.js";
import { queueMenuItems, toQueueItem } from "../queueui.js";
import { resumeTiles } from "./home.js";

const SORTS = { added: "Recently added", name: "Name", duration: "Length", size: "File size", folder: "Folder" };

export async function importPicked() {
  try {
    let res = await local.pickAndImport();
    if (!res) {
      const files = await pickFiles({ accept: "video/*,.mkv,.mov,.avi,.srt,.vtt,.ass,.ssa", multiple: true });
      if (!files.length) return;
      res = await local.importFiles(files);
    }
    report(res);
  } catch (e) { toast("Couldn't import: " + storageErrorText(e, "these videos")); }
}
function report(res) {
  if (!res) return;
  if (res.subsOnly) toast("Pick the video together with its subtitle file, or add subtitles from the video's page.");
  else if (res.added && res.added.length) {
    toast(`Added ${res.added.length} video${res.added.length === 1 ? "" : "s"}.` + (res.noRoom ? ` The browser is out of storage space, so ${res.noRoom === 1 ? "one was" : res.noRoom + " were"} not copied: they play this session and can be re-linked later.` : res.added.some((r) => r.relink) ? " Large files are kept for this session only." : ""));
    local.persist();
  } else if (res.total === 0) toast("No videos found in that folder.");
}
export async function importFolder() {
  try {
    if (local.hasDirPicker()) {
      const res = await local.addFolder();
      if (res) { toast(`Folder “${res.dir.name}”: ${res.total} video${res.total === 1 ? "" : "s"}.`); local.persist(); }
      return;
    }
    const files = await pickFiles({ directory: true, multiple: true });
    if (!files.length) return;
    report(await local.importFiles(files));
  } catch (e) { toast(e.message || "Couldn't read that folder."); }
}

export function libraryPage(_, query, isCurrent) {
  let sort = query.sort in SORTS ? query.sort : "added";
  let filter = "";
  // Big libraries (thousands of videos): a windowed grid, a reusable search
  // index and a debounced filter keep this screen fast (round 6).
  const index = makeIndex();
  let shown = [];
  const vg = virtualGrid({ render: (r) => tileFor(r), label: "My videos" });
  const grid = vg.el.firstElementChild;
  let filterT = 0;
  const dirBox = h("div.dirs");
  const status = h("div.muted.small.lib-status", { "aria-live": "polite" });
  const filterIn = h("input.input", { type: "search", placeholder: "Filter", "aria-label": "Filter videos", oninput: () => { clearTimeout(filterT); filterT = setTimeout(() => { filter = filterIn.value.trim().toLowerCase(); draw(); }, recs.length > 300 ? 150 : 0); } });
  const sortSel = h("select.input", { "aria-label": "Sort by", onchange: () => { sort = sortSel.value; history.replaceState(null, "", "#/library?sort=" + sort); draw(); } },
    Object.entries(SORTS).map(([k, l]) => h("option", { value: k, selected: k === sort }, l)));
  // Bulk actions: select several videos, then add them to a collection, move them to a folder or remove them.
  const sel = new Set();
  let selecting = false;
  const selectBtn = h("button.btn.ghost.sm", { type: "button", "aria-pressed": "false", onclick: () => { selecting = !selecting; sel.clear(); selectBtn.setAttribute("aria-pressed", String(selecting)); selectBtn.classList.toggle("on", selecting); vg.refresh(); draw(); } }, vi("doneAll"), "Select");
  const bulkBar = h("div.bulk-bar", { hidden: true, role: "toolbar", "aria-label": "Selected videos" });
  const tools = h("div.lib-tools", filterIn, sortSel, selectBtn, status);
  const content = h("div");
  // Continue watching (your files only), above the grid.
  const contBox = h("section.shelf-sec.lib-continue");
  contBox.hidden = true;
  const body = h("div", contBox, tools, bulkBar, content);
  const root = h("div.page.library",
    pageHead("My videos",
      h("button.btn.primary", { type: "button", onclick: importPicked }, vi("add"), "Add videos"),
      h("button.btn.ghost", { type: "button", onclick: importFolder }, vi("folder"), "Add folder"),
      h("a.btn.ghost", { href: "#/shows" }, vi("tv"), "TV shows"),
      h("button.btn.ghost", { type: "button", onclick: () => importPlaylistFile(), title: "Turn an M3U or XSPF playlist of your files into a collection" }, vi("playlist"), "Import playlist"),
      h("a.btn.ghost", { href: "#/studio" }, vi("record"), "Record")),
    dirBox, body);
  // Folder watch: quietly rescan saved folders that haven't been scanned lately.
  local.autoRescan({ maxAgeMin: 10 }).then((n) => { if (n) toast(`Found ${n} new video${n === 1 ? "" : "s"} in your folders.`); }).catch(() => {});

  // Drag & drop anywhere on the page
  root.addEventListener("dragover", (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); root.classList.add("drop"); } });
  root.addEventListener("dragleave", (e) => { if (e.target === root) root.classList.remove("drop"); });
  root.addEventListener("drop", async (e) => {
    e.preventDefault(); root.classList.remove("drop");
    const files = [...(e.dataTransfer.files || [])];
    if (files.length) report(await local.importFiles(files));
  });

  let recs = [];
  async function load() {
    recs = await local.list();
    index.update(recs);
    const ds = await local.dirs();
    drawDirs(ds);
    draw();
  }
  async function drawDirs(ds) {
    const rows = await Promise.all(ds.map(async (d) => {
      const perm = await local.dirPermission(d).catch(() => "denied");
      return h("div.item.dir",
        h("div.thumb", vi("folder")),
        h("div.meta", h("div.title", d.name), h("div.sub", perm === "granted" ? `${d.count ?? 0} videos · scanned ${d.scanned ? fmt.ago(d.scanned) : "never"}` : "Access needs to be allowed again after a restart")),
        perm === "granted"
          ? h("button.btn.sm.ghost", { type: "button", onclick: async (e) => { e.target.disabled = true; try { const r = await local.scanDir(d); toast(`Rescanned: ${r.total} videos, ${r.added.length} new.`); } catch (er) { toast(er.message); } e.target.disabled = false; } }, "Rescan")
          : h("button.btn.sm.primary", { type: "button", onclick: async () => { try { const p = await local.dirPermission(d, true); if (p === "granted") { await local.scanDir(d); local.refreshMissingThumbs(); } } catch (er) { toast(er.message); } } }, vi("lock"), "Allow access"),
        vbtn("delete", "Remove folder from library", async () => { if (await confirmDialog("Remove folder?", `“${d.name}” and its videos will be removed from FreeVideo. Your files are not touched.`, "Remove", true)) local.removeDir(d.id); }));
    }));
    dirBox.replaceChildren(...(rows.length ? [h("div.list", rows)] : []));
  }

  function draw() {
    tools.hidden = !recs.length;
    if (!recs.length) {
      content.replaceChildren(emptyBox("video", "Your videos, right here",
        "Add video files or a whole folder. They stay on this device: nothing is uploaded. Subtitles with the same name (.srt, .vtt, .ass) are picked up automatically.",
        h("button.btn.primary", { type: "button", onclick: importPicked }, vi("add"), "Add videos"),
        h("button.btn.ghost", { type: "button", onclick: importFolder }, vi("folder"), "Add folder")),
        h("p.muted.small.center", local.hasDirPicker() ? "Tip: drag and drop files onto this page." : "Your browser can't keep folder access, so files over 300 MB are kept for this session only (re-link them by adding them again)."));
      return;
    }
    const byId = new Map(recs.map((r) => [r.id, r]));
    const cont = filter || selecting ? [] : S.resume.list().filter((e) => e.source === "local" && byId.has(e.id)).slice(0, 12);
    contBox.hidden = !cont.length;
    if (cont.length) contBox.replaceChildren(h("div.section", h("h2", "Continue watching"), h("a.small", { href: "#/continue" }, "See all")), h("div.shelf", resumeTiles(cont, byId)));
    const list = filterSort(recs, { q: filter, sort, hays: index.hays });
    shown = list;
    drawBulk(list);
    grid.classList.toggle("selecting", selecting);
    vg.set(list);
    const total = recs.reduce((s, r) => s + (r.size || 0), 0);
    const pending = local.thumbsPending();
    status.textContent = `${recs.length} video${recs.length === 1 ? "" : "s"} · ${fmt.bytes(total)}` + (pending ? ` · reading ${pending}…` : "");
    const want = list.length ? vg.el : emptyBox("search", "No matches for “" + filter + "”", "Every word must appear in the title, file name or folder. Try fewer words, or clear the filter.",
      h("button.btn.ghost", { type: "button", onclick: () => { filterIn.value = ""; filter = ""; draw(); filterIn.focus(); } }, "Clear filter"));
    if (content.firstChild !== want) content.replaceChildren(want);
  }

  function tileFor(r) {
    const prog = S.resume.progress("local:" + r.id);
    // The thumbnail's object URL is made only once the tile settles on screen.
    const t = lazyArt(tile({ ...local.toCard(r, { noPoster: true }) }, { noMenu: true, progress: prog, badge: !local.isAvailable(r) ? "Re-link" : r.playable === false ? "May not play" : null }), () => local.thumbURL(r));
    const more = vbtn("more", "More actions", (e) => { e.preventDefault(); e.stopPropagation(); itemMenu(e, r); }, "tile-more");
    t.querySelector(".art").append(more);
    t.addEventListener("contextmenu", (e) => { e.preventDefault(); itemMenu(e, r); });
    if (selecting) {
      const box = h("span.sel-box", { "aria-hidden": "true" }, vi("check"));
      t.querySelector(".art").append(box);
      t.classList.toggle("selected", sel.has(r.id));
      t.setAttribute("aria-pressed", String(sel.has(r.id)));
      t.addEventListener("click", (e) => { if (!selecting) return; e.preventDefault(); e.stopPropagation(); if (sel.has(r.id)) sel.delete(r.id); else sel.add(r.id); t.classList.toggle("selected", sel.has(r.id)); t.setAttribute("aria-pressed", String(sel.has(r.id))); drawBulk(shown); }, true);
    }
    return t;
  }

  function drawBulk(list) {
    bulkBar.hidden = !selecting;
    if (!selecting) return;
    const picked = () => recs.filter((r) => sel.has(r.id));
    const n = sel.size;
    bulkBar.replaceChildren(
      h("strong", n ? `${n} selected` : "Tap videos to select them"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => { const all = list.every((r) => sel.has(r.id)); list.forEach((r) => (all ? sel.delete(r.id) : sel.add(r.id))); vg.refresh(); draw(); } }, list.every((r) => sel.has(r.id)) && list.length ? "Select none" : "Select all"),
      h("button.btn.ghost.sm", { type: "button", disabled: !n, onclick: (e) => bulkCollect(e, picked()) }, vi("playlistAdd"), "Add to collection"),
      h("button.btn.ghost.sm", { type: "button", disabled: !n, onclick: () => { const c = S.queue.addMany(picked().map((r) => toQueueItem({ source: "local", id: r.id, title: r.title, sub: r.folder || "My videos" }))); toast(`Queued ${n} video${n === 1 ? "" : "s"} (${c} in your queue)`, { action: "Queue", onAction: () => { location.hash = "/queue"; } }); } }, vi("next"), "Add to queue"),
      h("button.btn.ghost.sm", { type: "button", disabled: !n, onclick: async () => {
        const f = await promptDialog("Move to folder", { label: "Folder name (empty = no folder)", value: (picked()[0] || {}).folder || "" });
        if (f == null) return;
        for (const r of picked()) await local.update(r.id, { folder: f.trim().slice(0, 120) });
        toast(`Moved ${n} video${n === 1 ? "" : "s"}`); sel.clear(); load();
      } }, vi("folder"), "Move to folder"),
      h("button.btn.ghost.sm.danger", { type: "button", disabled: !n, onclick: async () => {
        if (!(await confirmDialog(`Remove ${n} video${n === 1 ? "" : "s"}?`, "They'll be removed from FreeVideo (and copies kept in the browser are freed). Files on your device are not deleted.", "Remove", true))) return;
        for (const r of picked()) { await local.remove(r.id); S.resume.remove("local:" + r.id); }
        toast(`Removed ${n} video${n === 1 ? "" : "s"}`); sel.clear(); load();
      } }, vi("delete"), "Remove"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => selectBtn.click() }, "Done"));
  }
  function bulkCollect(e, items) {
    const cards = items.map((r) => ({ source: "local", id: r.id, title: r.title, poster: "", sub: r.folder || "My videos" }));
    const addAll = (p) => { cards.forEach((c) => S.playlists.add(p.id, c)); toast(`Added ${cards.length} to “${p.name}”`); };
    menu(e.currentTarget, [
      ...S.playlists.list().slice(0, 12).map((p) => ({ label: p.name, icon: "playlist", onclick: () => addAll(p) })),
      { label: "New collection…", icon: "playlistAdd", onclick: async () => { const n = await promptDialog("New collection", { label: "Name", okLabel: "Create" }); if (n && n.trim()) addAll(S.playlists.create(n.trim(), [])); } },
    ]);
  }

  // A thumbnail or rename only touches a few records: update just those
  // (every probed thumbnail used to re-read and re-render the whole library).
  let dirtyIds = new Set(), fullReload = false;
  const flush = throttle(async () => {
    if (!root.isConnected) { off(); vg.destroy(); return; }
    const ids = [...dirtyIds], full = fullReload; dirtyIds = new Set(); fullReload = false;
    if (full || !ids.length) { load(); return; }
    const pos = new Map(recs.map((r, i) => [r.id, i]));
    for (const id of ids) {
      const r = await local.get(id);
      if (!r || !pos.has(id)) { load(); return; }
      recs[pos.get(id)] = r;
    }
    index.update(recs);
    draw();
  }, 800);
  const off = local.onChange((ids) => { if (ids && ids.length) ids.forEach((id) => dirtyIds.add(id)); else fullReload = true; flush(); });
  load();
  local.refreshMissingThumbs();
  return root;
}

export function itemMenu(e, r, after) {
  menu(e, [
    { label: "Play", icon: "play", onclick: () => { location.hash = `/watch/local/${encodeURIComponent(r.id)}`; } },
    { label: "Details", icon: "info", onclick: () => { location.hash = `/item/local/${encodeURIComponent(r.id)}`; } },
    ...queueMenuItems({ source: "local", id: r.id, title: r.title, sub: r.folder || "My videos" }),
    { label: "Rename", icon: "edit", onclick: async () => { const t = await promptDialog("Rename", { value: r.title, label: "Title" }); if (t && t.trim()) { await local.update(r.id, { title: t.trim() }); after && after(); } } },
    { label: "Clip, GIF & poster frame…", icon: "movie", onclick: () => { location.hash = `/watch/local/${encodeURIComponent(r.id)}?clip=1`; } },
    { label: "Add subtitles…", icon: "subtitles", onclick: async () => { const [f] = await pickFiles({ accept: ".srt,.vtt,.ass,.ssa", multiple: false }); if (f) { await local.addSubtitle(r.id, f); toast("Subtitles added."); after && after(); } } },
    !local.isAvailable(r) || r.relink ? { label: "Re-link file…", icon: "link", onclick: async () => { const files = await pickFiles({ accept: "video/*,.mkv,.mov,.avi", multiple: false }); if (files.length) { const res = await local.importFiles(files); if (res.added[0] && res.added[0].id === r.id) toast("Re-linked."); else toast("That file didn't match; it was added as a new video."); after && after(); } } } : null,
    "-",
    { label: "Remove from library", icon: "delete", danger: true, onclick: async () => { if (await confirmDialog("Remove video?", `“${r.title}” will be removed from FreeVideo. The file on your device is not deleted.`, "Remove", true)) { await local.remove(r.id); S.resume.remove("local:" + r.id); after && after(true); } } },
  ]);
}
