import { h, fmt, toast, pickFiles, menu, promptDialog, confirmDialog, throttle } from "../../core/core.js";
import * as local from "../local.js";
import { S } from "../ctx.js";
import { tile, emptyBox, vi, vbtn, pageHead } from "../ui.js";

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
  } catch (e) { toast("Couldn't import: " + (e.message || e)); }
}
function report(res) {
  if (!res) return;
  if (res.subsOnly) toast("Pick the video together with its subtitle file, or add subtitles from the video's page.");
  else if (res.added && res.added.length) {
    toast(`Added ${res.added.length} video${res.added.length === 1 ? "" : "s"}.` + (res.added.some((r) => r.relink) ? " Large files are kept for this session only." : ""));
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
  const grid = h("div.grid.vgrid");
  const dirBox = h("div.dirs");
  const status = h("div.muted.small.lib-status", { "aria-live": "polite" });
  const filterIn = h("input.input", { type: "search", placeholder: "Filter", "aria-label": "Filter videos", oninput: () => { filter = filterIn.value.trim().toLowerCase(); draw(); } });
  const sortSel = h("select.input", { "aria-label": "Sort by", onchange: () => { sort = sortSel.value; history.replaceState(null, "", "#/library?sort=" + sort); draw(); } },
    Object.entries(SORTS).map(([k, l]) => h("option", { value: k, selected: k === sort }, l)));
  const tools = h("div.lib-tools", filterIn, sortSel, status);
  const content = h("div");
  const body = h("div", tools, content);
  const root = h("div.page.library",
    pageHead("My videos",
      h("button.btn.primary", { type: "button", onclick: importPicked }, vi("add"), "Add videos"),
      h("button.btn.ghost", { type: "button", onclick: importFolder }, vi("folder"), "Add folder")),
    dirBox, body);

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
    let list = recs.filter((r) => !filter || (r.title + " " + r.name + " " + (r.folder || "")).toLowerCase().includes(filter));
    const cmp = {
      added: (a, b) => b.added - a.added,
      name: (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }),
      duration: (a, b) => (b.duration || 0) - (a.duration || 0),
      size: (a, b) => b.size - a.size,
      folder: (a, b) => (a.folder || "").localeCompare(b.folder || "") || a.title.localeCompare(b.title, undefined, { numeric: true }),
    }[sort];
    list.sort(cmp);
    grid.replaceChildren(...list.map((r) => {
      const prog = S.resume.progress("local:" + r.id);
      const t = tile(local.toCard(r), { progress: prog, badge: !local.isAvailable(r) ? "Re-link" : r.playable === false ? "May not play" : null });
      const more = vbtn("more", "More actions", (e) => { e.preventDefault(); e.stopPropagation(); itemMenu(e, r); }, "tile-more");
      t.querySelector(".art").append(more);
      t.addEventListener("contextmenu", (e) => { e.preventDefault(); itemMenu(e, r); });
      return t;
    }));
    const total = recs.reduce((s, r) => s + (r.size || 0), 0);
    const pending = local.thumbsPending();
    status.textContent = `${recs.length} video${recs.length === 1 ? "" : "s"} · ${fmt.bytes(total)}` + (pending ? ` · reading ${pending}…` : "");
    content.replaceChildren(list.length ? grid : emptyBox("search", "No matches", "Try another filter."));
  }

  const off = local.onChange(throttle(() => { if (!root.isConnected) { off(); return; } load(); }, 800));
  load();
  local.refreshMissingThumbs();
  return root;
}

export function itemMenu(e, r, after) {
  menu(e, [
    { label: "Play", icon: "play", onclick: () => { location.hash = `/watch/local/${encodeURIComponent(r.id)}`; } },
    { label: "Details", icon: "info", onclick: () => { location.hash = `/item/local/${encodeURIComponent(r.id)}`; } },
    { label: "Rename", icon: "edit", onclick: async () => { const t = await promptDialog("Rename", { value: r.title, label: "Title" }); if (t && t.trim()) { await local.update(r.id, { title: t.trim() }); after && after(); } } },
    { label: "Add subtitles…", icon: "subtitles", onclick: async () => { const [f] = await pickFiles({ accept: ".srt,.vtt,.ass,.ssa", multiple: false }); if (f) { await local.addSubtitle(r.id, f); toast("Subtitles added."); after && after(); } } },
    !local.isAvailable(r) || r.relink ? { label: "Re-link file…", icon: "link", onclick: async () => { const files = await pickFiles({ accept: "video/*,.mkv,.mov,.avi", multiple: false }); if (files.length) { const res = await local.importFiles(files); if (res.added[0] && res.added[0].id === r.id) toast("Re-linked."); else toast("That file didn't match; it was added as a new video."); after && after(); } } } : null,
    "-",
    { label: "Remove from library", icon: "delete", danger: true, onclick: async () => { if (await confirmDialog("Remove video?", `“${r.title}” will be removed from FreeVideo. The file on your device is not deleted.`, "Remove", true)) { await local.remove(r.id); S.resume.remove("local:" + r.id); after && after(true); } } },
  ]);
}
