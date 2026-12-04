// Open network stream (like a desktop player's "Open network stream"): paste a link to an
// MP4 / WebM / HLS stream, or open your own M3U playlist (file or URL) with
// an optional XMLTV guide. Nothing is bundled: every link comes from you.
import { h, fmt, toast, dialog, menu, promptDialog, confirmDialog, pickFiles, debounce } from "../../core/core.js";
import { isKids } from "../ctx.js";
import * as st from "../streams.js";
import { streamKind, nowNext, guideWindow, guideCells, MAX_TEXT } from "../m3u.js";
import { emptyBox, errorBox, vi, pageHead } from "../ui.js";

const KIND_LABEL = { hls: "HLS stream", file: "Video file", dash: "DASH (not supported)", unsupported: "Not supported in browsers", unknown: "Stream" };
const hhmm = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
export const streamHref = (id) => `#/watch/stream/${encodeURIComponent(id)}`;

// Plays a pasted link, or imports it as a playlist when it is one.
export async function openLink(raw, { title = "" } = {}) {
  const url = String(raw || "").trim();
  if (!url) return;
  if (!/^https?:\/\//i.test(url)) {
    toast(streamKind(url) === "unsupported" ? "Browsers can't play rtmp://, rtsp://, udp:// or similar links. Use an http(s) HLS (.m3u8) or MP4 link." : "Enter a link starting with http:// or https://");
    return;
  }
  const kind = streamKind(url);
  if (kind === "dash") { toast("DASH (.mpd) streams aren't supported. Try an HLS (.m3u8) or MP4 link."); return; }
  const path = url.split(/[?#]/)[0].toLowerCase();
  // .m3u is a channel list; .m3u8 may be either, so peek at it.
  if (/\.m3u$/.test(path) || kind === "hls" || kind === "unknown") {
    let text = null;
    try { text = await st.fetchText(url, { timeout: 12000 }); } catch { text = null; }
    if (text && st.looksLikePlaylist(text)) {
      try {
        const meta = await st.addList({ text, url });
        toast(`Added “${meta.name}”: ${meta.count} streams`);
        location.hash = `/stream/list/${meta.id}`;
      } catch (e) { toast(e.message || String(e)); }
      return;
    }
  }
  st.addRecent(url, title);
  location.hash = streamHref(st.urlId(url)).slice(1);
}

/* ---------------------------------------------------------- main page */

export function streamPage() {
  const root = h("div.page.stream-page");
  if (isKids()) { root.append(pageHead("Network stream"), emptyBox("kids", "Not in the Kids profile", "Network streams can't be checked automatically, so they're off in Kids profiles.")); return root; }
  const url = h("input.input.big-input", { type: "url", inputmode: "url", placeholder: "https://example.com/live/stream.m3u8", "aria-label": "Stream link", autocomplete: "off", spellcheck: "false" });
  const form = h("form.stream-form", { onsubmit: (e) => { e.preventDefault(); openLink(url.value); } },
    h("label.field", h("span", "Link to a video or stream (MP4, WebM, HLS .m3u8) or an M3U playlist"), h("div.row", url, h("button.btn.primary", { type: "submit" }, vi("play"), "Play"))));
  const listsBox = h("div.stream-lists");
  const recentBox = h("div.stream-recent");

  const importFile = async () => {
    const files = await pickFiles({ accept: ".m3u,.m3u8,.txt,audio/x-mpegurl,application/vnd.apple.mpegurl", multiple: false });
    const f = files[0];
    if (!f) return;
    try {
      if (f.size > MAX_TEXT) throw new Error(`That file is too big (${Math.round(f.size / 1048576)} MB).`);
      const meta = await st.addList({ text: await f.text(), name: f.name.replace(/\.(m3u8?|txt)$/i, "") });
      toast(`Added “${meta.name}”: ${meta.count} streams`);
      location.hash = `/stream/list/${meta.id}`;
    } catch (e) { toast(e.message || String(e)); }
  };
  const importURL = async () => {
    const u = h("input.input", { type: "url", placeholder: "https://…/playlist.m3u", "aria-label": "Playlist link" });
    const g = h("input.input", { type: "url", placeholder: "Optional: https://…/guide.xml(.gz)", "aria-label": "Guide link" });
    const n = h("input.input", { placeholder: "Optional name", "aria-label": "Name" });
    const v = await dialog({ title: "Add a playlist from a link", body: h("div.stack", h("label.field", h("span", "M3U playlist link"), u), h("label.field", h("span", "XMLTV guide link (for now / next)"), g), h("label.field", h("span", "Name"), n),
      h("p.muted.small", "The server has to allow web pages to read the file (CORS). Many do; if not, download it and use “Open M3U file”.")),
      actions: [{ label: "Cancel", value: null }, { label: "Add", primary: true, value: "ok" }], onOpen: () => setTimeout(() => u.focus(), 50) });
    if (v !== "ok" || !u.value.trim()) return;
    try {
      toast("Loading the playlist…");
      const meta = await st.addList({ url: u.value.trim(), name: n.value.trim(), epgUrl: g.value.trim() });
      toast(`Added “${meta.name}”: ${meta.count} streams`);
      location.hash = `/stream/list/${meta.id}`;
    } catch (e) { toast(e.message || String(e)); }
  };

  function drawLists() {
    const ls = st.lists();
    listsBox.replaceChildren(h("div.section", h("h2", "Your playlists"),
      h("div.row.wrap", h("button.btn.ghost.sm", { type: "button", onclick: importFile }, vi("upload"), "Open M3U file"), h("button.btn.ghost.sm", { type: "button", onclick: importURL }, vi("link"), "Add from a link"))),
      ls.length ? h("div.list", ls.map((l) => h("div.item.stream-list-row",
        h("a.meta", { href: `#/stream/list/${l.id}` }, h("div.title", l.name), h("div.sub", [`${l.count} streams`, l.groups ? `${l.groups} groups` : "", l.epgUrl ? "guide" : "", l.fromFile ? "from a file" : "from a link", "added " + fmt.ago(l.added)].filter(Boolean).join(" · "))),
        h("button.icon-btn", { type: "button", "aria-label": "More for " + l.name, onclick: (e) => listMenu(e, l) }, vi("more")))))
        : h("p.muted.small", "No playlists yet. Open an .m3u file you have, or add one from a link (for example your TV provider's or your own server's playlist)."));
  }
  function listMenu(e, l) {
    menu(e.currentTarget, [
      { label: "Open", icon: "playlist", onclick: () => { location.hash = `/stream/list/${l.id}`; } },
      l.url ? { label: "Update from the link", icon: "refresh", onclick: async () => { try { await st.refreshList(l.id); toast("Updated"); drawLists(); } catch (er) { toast(er.message); } } } : null,
      { label: "Rename", icon: "edit", onclick: async () => { const n = await promptDialog("Rename playlist", { value: l.name }); if (n && n.trim()) { st.updateList(l.id, { name: n.trim().slice(0, 80) }); drawLists(); } } },
      { label: l.epgUrl ? "Change guide link" : "Add a guide (XMLTV) link", icon: "tv", onclick: async () => { const g = await promptDialog("Guide (XMLTV) link", { value: l.epgUrl || "", placeholder: "https://…/guide.xml.gz", type: "url" }); if (g != null) { st.updateList(l.id, { epgUrl: g.trim() }); drawLists(); } } },
      "-",
      { label: "Remove", icon: "delete", danger: true, onclick: async () => { if (await confirmDialog("Remove playlist?", `“${l.name}” will be removed from this device.`, "Remove", true)) { await st.removeList(l.id); drawLists(); } } },
    ].filter(Boolean));
  }
  function drawRecent() {
    const r = st.recent();
    recentBox.replaceChildren(!r.length ? null : h("div.section", h("h2", "Recent links"), h("button.btn.ghost.sm", { type: "button", onclick: () => { st.clearRecent(); drawRecent(); } }, "Clear")),
      !r.length ? null : h("div.list", r.map((x) => h("div.item",
        h("a.meta", { href: streamHref(st.urlId(x.url)) }, h("div.title.ellipsis", x.title || x.url.replace(/^https?:\/\//, "")), h("div.sub.ellipsis", [KIND_LABEL[x.kind] || "Stream", fmt.ago(x.at), x.title ? x.url : ""].filter(Boolean).join(" · "))),
        h("button.icon-btn", { type: "button", "aria-label": "Remove", onclick: () => { st.removeRecent(x.url); drawRecent(); } }, vi("close"))))));
  }

  root.append(pageHead("Network stream"), form,
    h("p.muted.small.legal", vi("info"), " Only open streams you have the right to watch: your own server, your provider's official links, or free public streams. FreeVideo doesn't include or suggest any channel lists."),
    listsBox, recentBox,
    h("details.stream-help", h("summary", "What works?"),
      h("ul.muted.small",
        h("li", "HLS (.m3u8) live and on-demand streams: played with the browser's own player where it supports HLS, or with hls.js everywhere else."),
        h("li", "Direct MP4 / WebM / MP3 links."),
        h("li", "M3U / M3U8 playlists with #EXTINF names, group-title groups and tvg-logo logos; an XMLTV guide (url-tvg in the playlist, or added by you) adds now / next and a guide grid."),
        h("li", "Not possible in a browser: rtmp://, rtsp://, udp://, DASH with DRM. Streams whose server doesn't allow web pages (CORS) can't be loaded by hls.js."))));
  drawLists(); drawRecent();
  setTimeout(() => url.focus({ preventScroll: true }), 50);
  return root;
}

/* ---------------------------------------------------------- list page */

export function streamListPage({ id }) {
  const root = h("div.page.stream-list-page");
  const meta = st.getList(id);
  if (!meta) { root.append(emptyBox("warning", "Playlist not found", "It may have been removed from this device.", h("a.btn.primary", { href: "#/stream" }, "Network stream"))); return root; }
  if (isKids()) { root.append(emptyBox("kids", "Not in the Kids profile", "Network streams are off in Kids profiles.")); return root; }
  const state = { q: "", group: sessionStorage.getItem("fv.streamgroup." + id) || "", view: sessionStorage.getItem("fv.streamview") || "list" };
  const body = h("div.stream-body", h("div.center", h("span.spinner")));
  const search = h("input.input", { type: "search", placeholder: "Search streams", "aria-label": "Search streams", oninput: debounce(() => { state.q = search.value.trim().toLowerCase(); draw(); }, 150) });
  const chips = h("div.chips.stream-groups");
  const viewBtns = h("div.seg", [["list", "listView", "List"], ["guide", "grid", "Guide"]].map(([v, icn, l]) => h("button.chip" + (state.view === v ? ".on" : ""), { type: "button", "aria-pressed": String(state.view === v), onclick: () => { state.view = v; sessionStorage.setItem("fv.streamview", v); viewBtns.querySelectorAll(".chip").forEach((c, i) => c.classList.toggle("on", i === (v === "list" ? 0 : 1))); draw(); } }, vi(icn), l)));
  const guideNote = h("span.muted.small");
  root.append(pageHead(meta.name, h("a.btn.ghost.sm", { href: "#/stream" }, vi("back"), "All playlists")),
    h("div.row.wrap.stream-tools", search, viewBtns, guideNote), chips, body);

  let data = null, guide = null;
  const progsOf = (ch) => (guide && guide.byChannel.get(ch.id)) || null;
  const logoOf = (ch) => ch.logo || (guide && guide.icons.get(ch.id)) || "";

  function filtered() {
    return data.channels.filter((c) => (!state.group || c.group === state.group) && (!state.q || c.name.toLowerCase().includes(state.q) || (c.group || "").toLowerCase().includes(state.q)));
  }
  function drawChips() {
    if (!data.groups.length) { chips.hidden = true; return; }
    chips.hidden = false;
    const counts = new Map();
    for (const c of data.channels) counts.set(c.group, (counts.get(c.group) || 0) + 1);
    const chip = (g, label) => h("button.chip" + (state.group === g ? ".on" : ""), { type: "button", onclick: () => { state.group = g; sessionStorage.setItem("fv.streamgroup." + id, g); drawChips(); draw(); } }, label);
    chips.replaceChildren(chip("", `All (${data.channels.length})`), ...data.groups.map((g) => chip(g, `${g} (${counts.get(g) || 0})`)));
  }
  const logo = (ch) => {
    const src = logoOf(ch);
    const fb = h("span.ch-fallback", (ch.name.match(/[A-Za-z0-9]/) || ["?"])[0].toUpperCase());
    return h("span.ch-logo", src ? h("img", { src, alt: "", loading: "lazy", referrerpolicy: "no-referrer", onerror: (e) => e.target.replaceWith(fb) }) : fb);
  };
  function drawList(list) {
    const now = Date.now();
    const rows = list.slice(0, 2000).map((ch) => {
      const p = progsOf(ch);
      const nn = p ? nowNext(p, now) : null;
      return h("a.item.channel", { href: streamHref(st.channelId(id, ch.id)) }, logo(ch),
        h("div.meta",
          h("div.title.ellipsis", ch.name),
          nn && nn.now ? h("div.sub.ellipsis", h("strong", "Now: "), nn.now.title, nn.next ? h("span.muted", ` · ${hhmm(nn.next.start)} ${nn.next.title}`) : null)
            : h("div.sub.ellipsis", [ch.group, KIND_LABEL[ch.kind] || "", ch.duration > 0 ? fmt.time(ch.duration) : ""].filter(Boolean).join(" · ")),
          nn && nn.now ? h("span.ch-prog", h("i", { style: { width: Math.round(nn.progress * 100) + "%" } })) : null));
    });
    body.replaceChildren(list.length ? h("div.list.channels", rows) : emptyBox("search", "No streams match", "Try another word or group."),
      list.length > 2000 ? h("p.muted.small.center", `Showing the first 2000 of ${list.length}. Search to narrow it down.`) : null);
  }
  function drawGuide(list) {
    if (!meta.epgUrl) {
      body.replaceChildren(emptyBox("tv", "No guide yet", "Add an XMLTV guide link to see what's on now and next.",
        h("button.btn.primary", { type: "button", onclick: async () => { const g = await promptDialog("Guide (XMLTV) link", { placeholder: "https://…/guide.xml.gz", type: "url" }); if (g && g.trim()) { st.updateList(id, { epgUrl: g.trim() }); meta.epgUrl = g.trim(); loadGuide(); } } }, vi("add"), "Add guide link")));
      return;
    }
    if (!guide) { body.replaceChildren(h("div.center", h("span.spinner"), h("p.muted.small", "Loading the guide…"))); return; }
    const now = Date.now();
    const win = guideWindow(now, 3);
    const span = win.end - win.start;
    const withGuide = list.filter((c) => progsOf(c)).slice(0, 300);
    if (!withGuide.length) { body.replaceChildren(emptyBox("tv", "No guide data for these streams", guide.matched ? "Try another group." : "The guide's channel ids don't match this playlist's tvg-id / names.")); return; }
    const ticks = [];
    for (let t = win.start; t < win.end; t += 1800000) ticks.push(h("span.g-tick", { style: { left: ((t - win.start) / span) * 100 + "%" } }, hhmm(t)));
    const nowLeft = ((now - win.start) / span) * 100 + "%";
    const grid = h("div.guide", { role: "grid", "aria-label": "Programme guide" },
      h("div.g-row.g-head", h("div.g-ch"), h("div.g-line", ...ticks, h("span.g-now", { style: { left: nowLeft } }))),
      ...withGuide.map((ch) => h("div.g-row", { role: "row" },
        h("a.g-ch", { href: streamHref(st.channelId(id, ch.id)), title: ch.name }, logo(ch), h("span.ellipsis", ch.name)),
        h("div.g-line", ...guideCells(progsOf(ch), win).map((p) => h("button.g-cell" + (p.start <= now && now < p.stop ? ".on" : ""), {
          type: "button", style: { left: p.left * 100 + "%", width: `calc(${p.width * 100}% - 2px)` }, title: `${hhmm(p.start)}–${hhmm(p.stop)} ${p.title}`,
          onclick: () => progDialog(ch, p) }, h("strong.ellipsis", p.title), h("span.ellipsis", `${hhmm(p.start)}–${hhmm(p.stop)}`))), h("span.g-now", { style: { left: nowLeft } })))));
    body.replaceChildren(grid);
  }
  function progDialog(ch, p) {
    const live = p.start <= Date.now() && Date.now() < p.stop;
    dialog({ title: p.title, body: h("div.stack", h("p.muted", `${ch.name} · ${new Date(p.start).toLocaleDateString([], { weekday: "short" })} ${hhmm(p.start)}–${hhmm(p.stop)}${p.cat ? " · " + p.cat : ""}`), p.desc ? h("p", p.desc) : null),
      actions: [{ label: "Close", value: null }, { label: live ? "Watch now" : "Open channel", primary: true, value: () => { location.hash = streamHref(st.channelId(id, ch.id)).slice(1); } }] });
  }
  function draw() {
    if (!data) return;
    const list = filtered();
    if (state.view === "guide") drawGuide(list); else drawList(list);
  }
  async function loadGuide(force = false) {
    if (!meta.epgUrl) { guideNote.textContent = ""; return; }
    guideNote.replaceChildren(h("span.spinner.sm"), " guide…");
    try {
      guide = await st.loadGuide(id, { force });
      guideNote.replaceChildren(`Guide: ${guide.matched} matched · `, h("button.linkish", { type: "button", onclick: () => loadGuide(true) }, "refresh"));
    } catch (e) { guideNote.textContent = "Guide: " + (e.message || e); guide = null; }
    draw();
  }
  (async () => {
    try { data = await st.loadList(id); }
    catch (e) { body.replaceChildren(errorBox(e, () => location.reload())); return; }
    guide = st.cachedGuide(id);
    drawChips(); draw();
    loadGuide();
    // Keep now / next fresh while the page is open.
    const t = setInterval(() => { if (!root.isConnected) clearInterval(t); else if (guide) draw(); }, 60000);
  })();
  return root;
}
