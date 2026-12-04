// ListenBrainz scrobbling (free, open, run by the MetaBrainz Foundation).
// FreeMusic itself stays keyless: YOU paste your own user token (from
// listenbrainz.org/settings) and it's kept only on this device. Songs count as
// listened after half their length or 4 minutes, like everywhere else; listens
// made offline are queued and sent later. The stats page shows your
// ListenBrainz charts.
import { h, icon, clear, toast, fmt, sleep } from "../core/core.js";
import * as P from "./player.js";
import { store, on, onWhile, emit, plural, hashStr } from "./store.js";
import { acks } from "./deviceacks.js";
import { btn, pageHead, emptyState, skeletonRows, section, artBox } from "./ui.js";

const API = "https://api.listenbrainz.org/1/";
const token = () => store.get("lbToken", "");
export const lbUser = () => store.get("lbUser", "");
// A token that arrived with a restored backup sends nothing (not even your own
// songs' titles) until it's confirmed in Settings on this device.
const tokenAcked = () => !!token() && acks.has("lb", hashStr(String(token())));
export const lbOn = () => tokenAcked() && store.get("lbEnabled", true);
// A connection made before this check existed counts as confirmed.
acks.ready.then(() => { if (acks.legacy && token()) acks.add("lb", hashStr(String(token()))); });
const SCROBBLE_KINDS = new Set(["local", "archive", "url"]);

async function call(path, { method = "GET", body, auth = true, tok = token() } = {}) {
  const headers = {};
  if (auth && tok) headers.Authorization = "Token " + tok;
  if (body) headers["Content-Type"] = "application/json";
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal });
    if (r.status === 204) return null;
    const j = await r.json().catch(() => null);
    if (!r.ok) throw Object.assign(new Error((j && (j.error || j.message)) || "HTTP " + r.status), { status: r.status });
    return j;
  } finally { clearTimeout(t); }
}
export async function validateToken(tok) {
  const j = await call("validate-token", { tok });
  if (!j || !j.valid) throw new Error("That token isn't valid. Copy it again from listenbrainz.org/settings.");
  return j.user_name;
}

/* --------------------------------------------------------- submitting */
const meta = (t) => {
  const m = { artist_name: t.artist || "Unknown artist", track_name: t.title || "Unknown", additional_info: { media_player: "FreeMusic", submission_client: "FreeMusic", submission_client_version: "3", music_service_name: t.kind === "archive" ? "Internet Archive" : undefined, duration_ms: t.duration ? Math.round(t.duration * 1000) : undefined, origin_url: t.kind === "archive" && t.ident ? "https://archive.org/details/" + t.ident : undefined } };
  if (t.album) m.release_name = t.album;
  if (t.track) m.additional_info.tracknumber = String(t.track);
  return m;
};
let current = null; // { qid, id, start, acc, sent, track }
on("track", (t) => {
  current = t && SCROBBLE_KINDS.has(t.kind) && !/^unknown artist$/i.test(t.artist || "") ? { qid: t.qid, id: t.id, start: Math.floor(Date.now() / 1000), acc: 0, sent: false, nowSent: false, track: t } : null;
});
on("state", (s) => {
  if (!s.playing || !current || current.nowSent || !lbOn()) return;
  current.nowSent = true;
  call("submit-listens", { method: "POST", body: { listen_type: "playing_now", payload: [{ track_metadata: meta(current.track) }] } }).catch(() => {});
});
on("listen", ({ track, sec }) => {
  if (!current || !track || track.id !== current.id || current.sent) return;
  current.acc += sec;
  const d = track.duration || current.track.duration || 0;
  if (d && d < 30) return;
  if (current.acc >= Math.min(240, d ? d / 2 : 240)) { current.sent = true; submit({ listened_at: current.start, track_metadata: meta(current.track) }); }
});
async function submit(listen) {
  if (!lbOn()) return;
  try {
    await call("submit-listens", { method: "POST", body: { listen_type: "single", payload: [listen] } });
    store.update("lbCount", 0, (n) => n + 1);
    emit("lb");
  } catch (e) {
    if (e.status === 401) { toast("ListenBrainz: your token stopped working. Check it in Settings."); return; }
    store.update("lbQueue", [], (q) => [...q, listen].slice(-500));
    emit("lb");
  }
}
// Send listens queued while offline, in batches.
export async function flushQueue() {
  let q = store.get("lbQueue", []);
  if (!q.length || !lbOn() || navigator.onLine === false) return 0;
  let sent = 0;
  while (q.length) {
    const batch = q.slice(0, 100);
    try { await call("submit-listens", { method: "POST", body: { listen_type: "import", payload: batch } }); }
    catch { break; }
    sent += batch.length;
    q = q.slice(batch.length);
    store.set("lbQueue", q);
    await sleep(500);
  }
  if (sent) { store.update("lbCount", 0, (n) => n + sent); emit("lb"); }
  return sent;
}
addEventListener("online", () => setTimeout(flushQueue, 3000));
setTimeout(flushQueue, 15000);

/* ------------------------------------------------------------ settings */
export function lbSettings() {
  const status = h("div.muted.small");
  const input = h("input.input", { type: "password", placeholder: "Paste your ListenBrainz user token", "aria-label": "ListenBrainz user token", autocomplete: "off", value: token() ? "••••••••••••" : "" });
  const draw = () => {
    const q = store.get("lbQueue", []).length;
    status.textContent = token() && !tokenAcked() ? `Restored from a backup: ${String(lbUser() || "an account")}. Nothing is sent until you confirm it here.`
      : token() ? `Connected as ${lbUser() || "?"} · ${plural(store.get("lbCount", 0), "listen")} sent from this device${q ? ` · ${q} waiting to send` : ""}` : "Not connected. Your token stays on this device and is only sent to ListenBrainz.";
    confirmBtn.hidden = !(token() && !tokenAcked());
  };
  const confirmBtn = btn("check", "Confirm this account", async () => { await acks.add("lb", hashStr(String(token()))); draw(); emit("lb"); flushQueue(); }, "sm");
  const save = async () => {
    const v = input.value.trim();
    if (!v || /^•+$/.test(v)) return;
    status.textContent = "Checking…";
    try {
      const user = await validateToken(v);
      await acks.add("lb", hashStr(v));
      store.set("lbToken", v); store.set("lbUser", user); store.set("lbEnabled", true);
      input.value = "••••••••••••";
      toast(`ListenBrainz connected: ${user}.`);
      flushQueue();
    } catch (e) { status.textContent = e.message || "Couldn't check the token."; return; }
    draw(); emit("lb");
  };
  const en = h("input", { type: "checkbox", checked: store.get("lbEnabled", true), onchange: () => { store.set("lbEnabled", en.checked); emit("lb"); } });
  const box = h("div.stack.lb-settings",
    h("div.setting", h("div.grow", h("div", "ListenBrainz scrobbling"), h("div.muted.small", "Free and open listening history at listenbrainz.org. Optional.")), h("span.switch", en, h("i"))),
    h("div.row", h("label.grow", input), btn("check", "Connect", save, "sm")),
    status,
    confirmBtn,
    h("div.row.wrap",
      h("a.btn.ghost.sm", { href: "https://listenbrainz.org/settings/", target: "_blank", rel: "noopener noreferrer" }, "Get your token"),
      h("a.btn.ghost.sm", { href: "#/listenbrainz" }, "Your stats"),
      token() ? btn("close", "Disconnect", () => { store.remove("lbToken"); store.remove("lbUser"); input.value = ""; draw(); emit("lb"); toast("ListenBrainz disconnected."); }, "ghost sm") : null));
  draw();
  return box;
}

/* --------------------------------------------------------------- stats */
const RANGES = [["week", "This week"], ["month", "This month"], ["year", "This year"], ["all_time", "All time"]];
export function listenBrainzPage(query = {}) {
  const user = query.user || lbUser();
  const range = RANGES.some(([k]) => k === query.range) ? query.range : "month";
  const page = h("div.page.lb-page", pageHead("ListenBrainz"));
  if (!user) {
    page.append(h("p.muted", "Connect your free ListenBrainz account to keep a listening history you own, see your charts and get recommendations there."), h("div.card", lbSettings()));
    onWhile(page, "lb", () => { if (lbUser()) dispatchEvent(new HashChangeEvent("hashchange")); });
    return page;
  }
  const head = h("p.muted");
  const body = h("div");
  page.append(head,
    h("div.chips.tabs", RANGES.map(([k, l]) => h("a.chip" + (k === range ? ".on" : ""), { href: `#/listenbrainz?range=${k}${query.user ? "&user=" + encodeURIComponent(user) : ""}` }, l))),
    body,
    h("details.card", h("summary", "Scrobbling settings"), lbSettings()));
  if (navigator.onLine === false) { body.append(emptyState("wifiOff", "You're offline", "Your ListenBrainz stats load when you're back online.")); return page; }
  call(`user/${encodeURIComponent(user)}/listen-count`, { auth: false }).then((j) => { head.textContent = `${user} · ${fmt.num(j && j.payload ? j.payload.count : 0)} listens on ListenBrainz`; }).catch(() => { head.textContent = user; });
  const box = (title, path, render) => {
    const el = h("div", skeletonRows(5));
    body.append(section(title, null, el));
    call(path, { auth: false }).then((j) => {
      const items = j && j.payload ? render(j.payload) : [];
      clear(el).append(items.length ? h("div.list", items) : h("p.muted.small", "Nothing yet. ListenBrainz updates its charts every day or so."));
    }).catch((e) => clear(el).append(h("p.muted.small", "Couldn't load: " + (e.message || e))));
  };
  const row = (n, title, sub, count) => h("div.item", h("span.num", String(n)), artBox({ title }), h("div.meta", h("div.title", title), sub ? h("div.sub", sub) : null), h("span.dur", plural(count, "play")));
  box("Top artists", `stats/user/${encodeURIComponent(user)}/artists?count=15&range=${range}`, (p) => (p.artists || []).map((a, i) => row(i + 1, a.artist_name, "", a.listen_count)));
  box("Top songs", `stats/user/${encodeURIComponent(user)}/recordings?count=15&range=${range}`, (p) => (p.recordings || []).map((r, i) => row(i + 1, r.track_name, [r.artist_name, r.release_name].filter(Boolean).join(" · "), r.listen_count)));
  box("Top albums", `stats/user/${encodeURIComponent(user)}/releases?count=10&range=${range}`, (p) => (p.releases || []).map((r, i) => row(i + 1, r.release_name, r.artist_name, r.listen_count)));
  box("Recent listens", `user/${encodeURIComponent(user)}/listens?count=20`, (p) => (p.listens || []).map((l) => h("div.item", artBox({ title: l.track_metadata.track_name }),
    h("div.meta", h("div.title", l.track_metadata.track_name), h("div.sub", l.track_metadata.artist_name + (l.listened_at ? " · " + fmt.ago(l.listened_at * 1000) : ""))))));
  return page;
}
