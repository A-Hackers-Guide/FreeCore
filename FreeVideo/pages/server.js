import { h, fmt, toast, confirmDialog, cached } from "../../core/core.js";
import { S, jf, jfInfo, jfSave, jfDisconnect, deviceId, watchHref, resumeKey } from "../ctx.js";
import { Jellyfin, normalizeServer, mixedContentProblem, insecureServer } from "../sources/jellyfin.js";
import { cssURL } from "../safe.js";
import { shelf, errorBox, emptyBox, vi, pageHead, paragraphs, skeletonTiles } from "../ui.js";
import { pagedGrid } from "./browse.js";

function explain() {
  const https = location.protocol === "https:";
  return h("div.card.explain",
    h("h3", "Before you connect"),
    h("ul",
      h("li", "Your media server must be reachable from this browser: on the same home network as this device, or published through FreeMessenger's service gateway (or your own HTTPS reverse proxy)."),
      https ? h("li", "FreeVideo is open over HTTPS, so browsers only allow ", h("b", "https://"), " server addresses (plain http:// is blocked as mixed content, except http://localhost). Use your gateway/proxy's https:// address.") : null,
      h("li", "The server allows browser apps by default. If you've restricted cross-origin requests (CORS) on the server or a proxy, allow this origin: ", h("code", location.origin)),
      h("li", "Your password is sent only to your server. FreeVideo keeps just the session token on this device.")));
}

function connectForm(onDone) {
  const info = jfInfo();
  const url = h("input.input", { name: "server", type: "url", inputmode: "url", placeholder: "https://media.example.home or http://192.168.1.20:8096", required: true, value: (info && info.server) || "", autocomplete: "url" });
  const user = h("input.input", { name: "user", placeholder: "Username", required: true, autocomplete: "username", value: (info && info.userName) || "" });
  const pw = h("input.input", { name: "pw", type: "password", placeholder: "Password (may be empty)", autocomplete: "current-password" });
  const msg = h("div.form-msg", { role: "alert" });
  const go = h("button.btn.primary", { type: "submit" }, vi("server"), "Connect");
  const form = h("form.card.stack.connect", {
    onsubmit: async (e) => {
      e.preventDefault();
      msg.className = "form-msg"; msg.replaceChildren();
      let server;
      try { server = normalizeServer(url.value); } catch (er) { msg.textContent = er.message; msg.classList.add("bad"); return; }
      if (mixedContentProblem(server, location.protocol)) {
        msg.classList.add("bad");
        msg.append("This page is HTTPS but the server address is http://, which browsers block (mixed content). Use an https:// address for your server (for example through FreeMessenger's service gateway or a reverse proxy). ",
          h("button.btn.sm.ghost", { type: "button", onclick: () => attempt(server, true) }, "Try anyway"));
        return;
      }
      // Plain http:// to another machine: say clearly that the password and the
      // session token would cross the network unencrypted; connect only on request.
      if (insecureServer(server) && confirmedInsecure !== server) {
        msg.classList.add("bad");
        msg.append(h("strong", "Not encrypted. "), "This address uses http://, so your password and the session token travel over the network in plain text: anyone on the same network could read them and use your server. Prefer an https:// address (a reverse proxy or FreeMessenger's service gateway). ",
          h("button.btn.sm.ghost", { type: "button", onclick: () => { confirmedInsecure = server; attempt(server); } }, "Connect anyway (unencrypted)"));
        return;
      }
      attempt(server);
    },
  },
  h("h3", "Connect a server"),
  h("label.field", h("span", "Server address"), url),
  h("label.field", h("span", "Username"), user),
  h("label.field", h("span", "Password"), pw),
  msg, h("div.row", go, h("span.muted.small", "Server version 10.8 or newer")));

  let confirmedInsecure = "";
  async function attempt(server) {
    go.disabled = true; go.replaceChildren(h("span.spinner.sm"), "Connecting…");
    msg.className = "form-msg"; msg.replaceChildren();
    try {
      const c = new Jellyfin({ server, deviceId, timeout: 10000 });
      msg.textContent = "Contacting " + server + "…";
      const pub = await c.publicInfo();
      msg.textContent = `Found ${pub.name} (version ${pub.version}). Signing in…`;
      const a = await c.authenticate(user.value.trim(), pw.value);
      pw.value = "";
      jfSave({ server: c.server, token: a.token, userId: a.userId, userName: a.userName, serverName: pub.name, version: pub.version, serverId: a.serverId || pub.id });
      toast(`Connected to ${pub.name}.`);
      onDone && onDone();
    } catch (e) {
      msg.classList.add("bad");
      msg.textContent = e.message || String(e);
    } finally {
      go.disabled = false; go.replaceChildren(vi("server"), "Connect");
    }
  }
  return form;
}

export function serverPage(_, __, isCurrent) {
  const root = h("div.page.server");
  const draw = () => {
    const c = jf();
    if (!c) {
      root.replaceChildren(pageHead("My server"),
        h("p.muted.lead", "Watch your own movies and shows from your own media server, with resume and progress synced back to the server."),
        h("div.connect-grid", connectForm(draw), explain()));
      return;
    }
    const info = jfInfo();
    const libs = h("div.cats.libs", skeletonTiles(4));
    root.replaceChildren(
      pageHead(info.serverName || "My server",
        h("span.muted.small", `${info.userName} · ${info.server}`),
        insecureServer(info.server) ? h("span.badge", { title: "This server uses http://: your session token and what you watch travel unencrypted on the network." }, "Not encrypted") : null,
        h("button.btn.ghost.sm", { type: "button", onclick: async () => { if (await confirmDialog("Disconnect?", "FreeVideo will forget this server's session on this device.", "Disconnect", true)) { await jfDisconnect(); draw(); } } }, "Disconnect")),
      h("div.section", h("h2", "Libraries")), libs);
    const libsP = cached("jf.views." + info.userId, 5 * 60000, () => c.views());
    libsP.then((views) => {
      const vids = views.filter((v) => !["music", "books", "photos", "playlists", "livetv"].includes(v.type));
      libs.replaceChildren(...(vids.length ? vids.map((v) => h("a.cat.lib", { href: `#/server/lib/${v.id}`, style: cssURL(v.image) ? `--img:${cssURL(v.image)}` : "--c:#7a4dff" },
        h("span.cat-ic", vi(v.type === "tvshows" ? "tv" : v.type === "movies" ? "movie" : "folder")), h("strong", v.name), h("span", v.type === "tvshows" ? "TV shows" : v.type === "movies" ? "Movies" : "Videos")))
        : [h("p.muted", "No video libraries on this server.")]));
      for (const v of vids.slice(0, 4)) {
        root.append(shelf({ title: "Latest in " + v.name, href: `#/server/lib/${v.id}`, load: () => c.latest(v.id, 16), ratio: "2/3", tileW: "150px" }));
      }
    }).catch((e) => {
      libs.replaceChildren(errorBox(e, draw));
      if (e.code === "auth") libs.append(h("div.center", h("button.btn.primary", { type: "button", onclick: async () => { await jfDisconnect(); draw(); } }, "Sign in again")));
    });
    root.insertBefore(shelf({ title: "Continue watching", load: () => c.resume(16), ratio: "16/9", tileOpts: (x) => ({ href: `#/watch/jellyfin/${x.id}`, ratio: "16/9" }) }), root.children[1]);
    root.insertBefore(shelf({ title: "Next up", load: () => c.nextUp(16), ratio: "16/9", tileOpts: () => ({ ratio: "16/9" }) }), root.children[2]);
  };
  draw();
  return root;
}

const JSORTS = [["SortName", "Ascending", "Name"], ["DateCreated", "Descending", "Recently added"], ["ProductionYear,SortName", "Descending", "Year"], ["CommunityRating,SortName", "Descending", "Rating"]];

export function serverLibPage({ id }, query) {
  const c = jf();
  if (!c) return needServer();
  const si = Math.max(0, JSORTS.findIndex((s) => s[0] === query.sort));
  const [sortBy, sortOrder] = JSORTS[si];
  const title = h("h1", "Library");
  cached("jf.views." + jfInfo().userId, 5 * 60000, () => c.views()).then((v) => { const l = v.find((x) => x.id === id); if (l) title.textContent = l.name; }).catch(() => {});
  return h("div.page",
    h("div.page-head", h("a.icon-btn", { href: "#/server", "aria-label": "Back to server", html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>' }), title),
    h("div.chips", JSORTS.map(([s, , l], i) => h("a.chip" + (i === si ? ".on" : ""), { href: `#/server/lib/${id}?sort=${encodeURIComponent(s)}` }, l))),
    h("div.gap"),
    pagedGrid(async (page) => c.items({ parentId: id, start: (page - 1) * 48, limit: 48, sortBy, sortOrder }), { ratio: "2/3" }));
}

function needServer() {
  return h("div.page", emptyBox("server", "No server connected", "Connect your media server to watch your own library.", h("a.btn.primary", { href: "#/server" }, "Connect a server")));
}

export function serverItemPage({ id }, query) {
  const c = jf();
  if (!c) return needServer();
  const root = h("div.page.detail", h("div.loading", h("div.spinner")));
  const load = async () => {
    root.replaceChildren(h("div.loading", h("div.spinner")));
    try {
      const it = await c.item(id);
      if (it.type === "Season" && it.seriesId) { location.replace(`#/server/item/${encodeURIComponent(it.seriesId)}?season=${encodeURIComponent(it.id)}`); return; }
      root.replaceChildren(...await renderItem(c, it, query));
    } catch (e) { root.replaceChildren(errorBox(e, load)); }
  };
  load();
  return root;
}

async function renderItem(c, it, query) {
  const out = [];
  const hero = h("div.hero" + (it.backdrop ? ".has-bg" : ""), it.backdrop ? h("img.hero-bg", { src: it.backdrop, alt: "", referrerpolicy: "no-referrer" }) : null);
  const poster = h("div.poster", { style: `--ratio:${it.ratio}` }, it.poster ? h("img", { src: it.poster, alt: "", referrerpolicy: "no-referrer" }) : vi(it.type === "Series" ? "tv" : "movie"));
  const meta = [it.year, it.runtime ? fmt.duration(it.runtime) : "", it.official, it.rating ? "★ " + it.rating.toFixed(1) : "", it.type === "Episode" ? it.epLabel : ""].filter(Boolean).join(" · ");
  const actions = h("div.row.wrap.actions");
  hero.append(h("div.hero-in", poster, h("div.hero-text",
    it.type === "Episode" && it.seriesId ? h("a.small.series-link", { href: `#/server/item/${it.seriesId}` }, it.seriesName) : null,
    h("h1", it.title), h("div.muted", meta),
    it.genres.length ? h("div.muted.small", it.genres.slice(0, 4).join(", ")) : null,
    actions)));
  out.push(hero);
  const laterBtn = () => {
    const on = S.later.has("jellyfin", it.id);
    return h("button.btn.ghost", { type: "button", "aria-pressed": String(on), onclick: (e) => { const now = S.later.toggle({ ...it }); e.currentTarget.replaceWith(laterBtn()); toast(now ? "Added to Watch later" : "Removed from Watch later"); } }, vi(on ? "check" : "watchLater"), on ? "In Watch later" : "Watch later");
  };

  if (it.playable) {
    const local = S.resume.get(resumeKey("jellyfin", it.id));
    const pos = Math.max(it.position || 0, local ? local.pos : 0);
    if (pos > 8) {
      actions.append(h("a.btn.primary", { href: watchHref("jellyfin", it.id, "", "t=" + Math.floor(pos)) }, vi("play"), "Resume " + fmt.time(pos)),
        h("a.btn.ghost", { href: watchHref("jellyfin", it.id, "", "t=0") }, vi("replay10"), "Start over"));
    } else actions.append(h("a.btn.primary", { href: watchHref("jellyfin", it.id) }, vi("play"), "Play"));
    actions.append(laterBtn());
    if (it.description) out.push(paragraphs(it.description));
    const ms = it.mediaSources && it.mediaSources[0];
    if (ms) {
      const v = ms.streams.find((s) => s.type === "Video");
      const a = ms.streams.filter((s) => s.type === "Audio");
      const st = ms.streams.filter((s) => s.type === "Subtitle");
      out.push(h("div.facts", [
        ["File", [ms.container.toUpperCase(), ms.size ? fmt.bytes(ms.size) : ""].filter(Boolean).join(" · ")],
        v ? ["Video", [v.codec.toUpperCase(), v.height ? v.height + "p" : ""].filter(Boolean).join(" · ")] : null,
        a.length ? ["Audio", a.map((s) => s.title).join(", ")] : null,
        st.length ? ["Subtitles", st.map((s) => s.title).join(", ")] : null,
      ].filter(Boolean).map(([k, val]) => h("div", h("span.muted", k), h("span", val)))));
    }
    if (it.type === "Episode" && it.seriesId) out.push(await episodesBlock(c, it.seriesId, it.seasonId, it.id));
  } else if (it.type === "Series") {
    actions.append(laterBtn());
    if (it.description) out.push(paragraphs(it.description));
    const seasons = await c.seasons(it.id);
    const nextUp = await c.nextUp(1).then((l) => l.find((x) => x.seriesId === it.id)).catch(() => null);
    if (nextUp) actions.prepend(h("a.btn.primary", { href: watchHref("jellyfin", nextUp.id) }, vi("play"), `Play ${nextUp.epLabel}`));
    const sel = query.season && seasons.find((s) => s.id === query.season) ? query.season : (nextUp && nextUp.seasonId) || (seasons[0] && seasons[0].id);
    const block = h("div");
    const chips = h("div.chips", seasons.map((s) => h("button.chip" + (s.id === sel ? ".on" : ""), { type: "button", onclick: async (e) => {
      chips.querySelectorAll(".chip").forEach((x) => x.classList.remove("on")); e.currentTarget.classList.add("on");
      history.replaceState(null, "", `#/server/item/${it.id}?season=${s.id}`);
      block.replaceChildren(await episodesBlock(c, it.id, s.id, ""));
    } }, s.title)));
    out.push(h("div.section", h("h2", "Episodes")), seasons.length > 1 ? chips : null, block);
    if (sel) block.replaceChildren(await episodesBlock(c, it.id, sel, ""));
    else block.replaceChildren(h("p.muted", "No episodes."));
  } else {
    // BoxSet / folder: show children
    if (it.description) out.push(paragraphs(it.description));
    out.push(h("div.gap"), pagedGrid((page) => c.items({ parentId: it.id, start: (page - 1) * 48, limit: 48, recursive: false, types: "" }), { ratio: "2/3" }));
  }
  return out.filter(Boolean);
}

async function episodesBlock(c, seriesId, seasonId, currentId) {
  try {
    const eps = await c.episodes(seriesId, seasonId);
    if (!eps.length) return h("p.muted", "No episodes.");
    return h("div.list.episodes", eps.map((e) => {
      const lp = S.resume.progress(resumeKey("jellyfin", e.id));
      const prog = Math.max(e.progress || 0, lp);
      return h("a.item.ep" + (e.id === currentId ? ".on" : ""), { href: watchHref("jellyfin", e.id) },
        h("div.thumb.wide", e.poster ? h("img", { src: e.poster, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : vi("tv"), prog > 0.01 ? h("span.prog", { style: { width: prog * 100 + "%" } }) : null),
        h("div.meta", h("div.title", `${e.index ?? ""}${e.index != null ? ". " : ""}${e.title}`), h("div.sub", [e.runtime ? fmt.duration(e.runtime) : "", e.played ? "Watched" : ""].filter(Boolean).join(" · ")),
          e.description ? h("div.sub.clamp2", e.description) : null),
        h("span.ep-play", vi(e.played ? "check" : "play")));
    }));
  } catch (e) { return errorBox(e); }
}
