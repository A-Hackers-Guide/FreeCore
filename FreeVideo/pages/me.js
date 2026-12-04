// "You" pages: downloads, stats, profiles.
import { h, fmt, toast, dialog, promptDialog, confirmDialog, storageInfo, persistStorage, throttle } from "../../core/core.js";
import { S, profiles, pinHash, isKids, jf } from "../ctx.js";
import { wbConfig, wbActive, wbSummary } from "../wellbeing.js";
import * as dl from "../downloads.js";
import { buildTaste, topTerms } from "../recs.js";
import { goalCard } from "./learnhub.js";
import { prefs } from "../ctx.js";
import { emptyBox, vi, vbtn, pageHead, SOURCES } from "../ui.js";
import { routeHref } from "../safe.js";
import { avatarSVG, AVATARS, AVATAR_LABELS } from "../avatars.js";
import { ALLOW_SOURCES, isLimited, sourceAllowed, sourcesFromTicks, sourcesSummary } from "../allow.js";
import { PARALLEL_CHOICES, queueFits } from "../dlqueue.js";

const PROFILE_COLORS = ["#7a4dff", "#e0405e", "#0ea5e9", "#16a34a", "#f29d38", "#eab308", "#64748b", "#db2777", "#0d9488"];
const RATING_CHOICES = [["", "Any (no limit)"], ["G", "G / U / TV-G (all ages)"], ["PG", "PG / TV-PG"], ["PG-13", "PG-13 / 12 / TV-14"], ["R", "R / 15 / TV-MA"]];

/* ------------------------------------------------------------ downloads */

export function downloadsPage() {
  const root = h("div.page.downloads");
  const store = h("div.card.storage");
  const listBox = h("div");
  const tools = h("div.row.wrap.dl-tools");
  const qBox = h("section.dl-queue", { "aria-label": "Download queue" });
  let sortBy = "date";
  root.append(pageHead("Downloads"), store, qBox, tools, listBox);
  // Round 9: the download queue (waiting downloads, pause, order, parallel, space check).
  const drawQueue = async () => {
    const wait = dl.waiting();
    const running = dl.activeKeys().length;
    const est = await storageInfo().catch(() => null);
    const left = dl.activeKeys().reduce((a, k) => { const p = dl.progress(k) || {}; return a + Math.max(0, (p.total || 0) - (p.got || 0)); }, 0);
    const fit = queueFits(wait, est && est.quota ? { quota: est.quota, usage: est.used } : null, left);
    const par = h("select.input.sm", { "aria-label": "Downloads at the same time", onchange: () => dl.setParallel(+par.value) },
      PARALLEL_CHOICES.map((n) => h("option", { value: String(n), selected: n === dl.parallel() }, n === 1 ? "One at a time" : n + " at a time")));
    const paused = dl.isPaused();
    // Keep keyboard / remote focus on the same button across redraws (TV).
    const fa = document.activeElement && qBox.contains(document.activeElement) ? document.activeElement : null;
    const fKey = fa ? [fa.closest("[data-k]")?.dataset.k || "", fa.getAttribute("aria-label") || fa.textContent] : null;
    qBox.replaceChildren(
      h("div.section", h("h2", "Download queue"), h("span.muted.small", running ? `${running} downloading` + (wait.length ? ` · ${wait.length} waiting` : "") : wait.length ? `${wait.length} waiting` : "Nothing waiting")),
      h("div.row.wrap.dlq-tools", par,
        wait.length || paused ? h("button.btn.sm" + (paused ? ".primary" : ".ghost"), { type: "button", onclick: () => dl.setPaused(!paused) }, vi(paused ? "play" : "pause"), paused ? "Resume downloads" : "Pause queue") : null,
        wait.length ? h("button.btn.ghost.sm", { type: "button", onclick: async () => { if (await confirmDialog("Clear the queue?", `${wait.length} waiting download${wait.length === 1 ? "" : "s"} will be removed from the queue. Finished downloads stay.`, "Clear", true)) wait.forEach((w) => dl.removeWaiting(w.key)); } }, vi("close"), "Clear queue") : null),
      wait.length ? h("p.small" + (fit.fits === false ? ".dlq-warn" : ".muted"),
        fit.fits === false ? `Not enough space: the queue needs about ${fmt.bytes(fit.need)} but only ${fmt.bytes(fit.free)} is free. Delete downloads or remove some from the queue.`
          : `Needs about ${fmt.bytes(fit.need)}${fit.unknown ? ` (+ ${fit.unknown} of unknown size)` : ""}` + (fit.free != null ? ` · ${fmt.bytes(fit.free)} free` : "")) : null,
      paused && wait.length ? h("p.muted.small", "Downloads are paused. Waiting downloads from an earlier visit (or a restored backup) start only when you press Resume.") : null,
      wait.length ? h("ol.list.dlq-list", wait.map((w, i) => h("li.item", { dataset: { k: w.key } },
        h("div.thumb", h("span.dlq-n", String(i + 1))),
        h("div.meta", h("div.title", w.title || "Video"), h("div.sub", w.size ? fmt.bytes(w.size) : "Size unknown")),
        h("div.row.dlq-acts",
          vbtn("arrowUp", "Move up", () => dl.moveWaiting(w.key, -1)),
          vbtn("arrowDown", "Move down", () => dl.moveWaiting(w.key, 1)),
          vbtn("download", "Start now", () => dl.startNow(w.key)),
          vbtn("close", "Remove from queue", () => dl.removeWaiting(w.key)))))) : null);
    if (fKey) {
      const scope = fKey[0] ? [...qBox.querySelectorAll("[data-k]")].find((x) => x.dataset.k === fKey[0]) : qBox;
      const t = scope && [...scope.querySelectorAll("button, select")].find((b) => (b.getAttribute("aria-label") || b.textContent) === fKey[1]);
      (t || qBox.querySelector("button, select"))?.focus({ preventScroll: true });
    }
  };
  const smart = h("input", { type: "checkbox", checked: !!prefs.get("smartDownloads"), onchange: () => prefs.set("smartDownloads", smart.checked) });
  const drawTools = (recs) => {
    const watched = recs.filter((r) => S.resume.watched(r.key));
    const bySrc = {};
    for (const r of recs) bySrc[r.source] = (bySrc[r.source] || 0) + (r.size || 0);
    tools.replaceChildren(
      h("label.row.setting.smart-dl", h("div.grow", h("div", "Smart downloads"), h("div.muted.small", "Finish a downloaded episode and the next one downloads by itself.")), h("span.switch", smart, h("i"))),
      recs.length ? h("div.row.wrap",
        h("div.seg", ["date", "size"].map((k) => h("button.chip" + (sortBy === k ? ".on" : ""), { type: "button", "aria-pressed": String(sortBy === k), onclick: () => { sortBy = k; draw(); } }, k === "date" ? "Newest" : "Largest"))),
        watched.length ? h("button.btn.ghost.sm", { type: "button", onclick: async () => { if (await confirmDialog("Delete watched downloads?", `${watched.length} download${watched.length === 1 ? "" : "s"} you've finished (${fmt.bytes(watched.reduce((a, r) => a + (r.size || 0), 0))}) will be removed from this device.`, "Delete", true)) { for (const r of watched) await dl.remove(r.key); toast("Deleted"); } } }, vi("delete"), `Delete watched (${watched.length})`) : null,
        h("span.muted.small", Object.entries(bySrc).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${SOURCES[k]?.short || k} ${fmt.bytes(v)}`).join(" · "))) : null);
  };
  const drawStore = async () => {
    const st = await storageInfo();
    const total = await dl.totalSize();
    const pct = st.quota ? Math.min(100, (st.used / st.quota) * 100) : 0;
    store.replaceChildren(
      h("div.row", h("div.grow", h("strong", fmt.bytes(total) + " of videos"), h("div.muted.small", `Browser storage: ${fmt.bytes(st.used)} used${st.quota ? " of " + fmt.bytes(st.quota) : ""}`)),
        st.persisted ? h("span.badge", vi("lock"), "Protected") : h("button.btn.ghost.sm", { type: "button", onclick: async () => { const ok = await persistStorage(); toast(ok ? "Your downloads are protected from automatic clean-up." : "The browser didn't allow it (installing FreeVideo usually helps)."); drawStore(); } }, "Protect downloads")),
      h("div.meter", h("i", { style: { width: pct + "%" } })));
  };
  const draw = async () => {
    const recs = (await dl.list()).filter((r) => !isKids() || r.kids);
    if (sortBy === "size") recs.sort((a, b) => (b.size || 0) - (a.size || 0));
    drawTools(recs);
    const act = dl.activeKeys();
    const rows = [
      ...act.filter((k) => !recs.some((r) => r.key === k)).map((k) => {
        const p = dl.progress(k) || {};
        return h("div.item", h("div.thumb", h("span.spinner.sm")), h("div.meta", h("div.title", "Downloading…"), h("div.sub", `${fmt.bytes(p.got || 0)}${p.total ? " of " + fmt.bytes(p.total) + " · " + Math.round(((p.got || 0) / p.total) * 100) + "%" : ""}`),
          h("div.meter.sm", h("i", { style: { width: p.total ? ((p.got || 0) / p.total) * 100 + "%" : "8%" } }))),
          h("button.btn.ghost.sm", { type: "button", onclick: () => dl.cancel(k) }, "Cancel"));
      }),
      ...recs.map((r) => h("div.item",
        h("a.thumb.wide", { href: routeHref(r.href), "aria-label": "Play " + r.title }, r.poster ? h("img", { src: r.poster, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : vi(SOURCES[r.source]?.icon || "movie")),
        h("a.meta", { href: routeHref(r.href) }, h("div.title", r.title), h("div.sub", [SOURCES[r.source]?.short, r.label, fmt.bytes(r.size), "saved " + fmt.ago(r.at), S.resume.watched(r.key) ? "watched" : ""].filter(Boolean).join(" · "))),
        vbtn("delete", "Delete download", async () => { if (await confirmDialog("Delete download?", `“${r.title}” will be removed from this device. You can stream it again any time.`, "Delete", true)) { await dl.remove(r.key); toast("Download deleted"); } }))),
    ];
    drawQueue();
    listBox.replaceChildren(rows.length ? h("div.list", rows) : emptyBox("download", "No downloads yet", "Use “Download” on a film from the Internet Archive, NASA, Wikimedia Commons or PeerTube to watch it without a connection.", h("a.btn.primary", { href: "#/browse" }, "Browse")));
    drawStore();
  };
  const off = dl.onChange(throttle(() => { if (!root.isConnected) { off(); return; } draw(); }, 500));
  draw();
  return root;
}

/* ---------------------------------------------------------------- stats */

const hm = (sec) => { const m = Math.round(sec / 60); return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60) + " min"; };

export function statsPage() {
  const s = S.stats.summary();
  const max = Math.max(1, ...s.last7.map((d) => d.sec));
  const taste = buildTaste(S.history.list(), S.ratings.all(), S.finishedMap());
  const top = topTerms(taste, 10).map((t) => t.replace(/^(col|by|cat):/, ""));
  const srcs = Object.entries(s.sources).sort((a, b) => b[1] - a[1]);
  const ratings = Object.values(S.ratings.all());
  const card = (label, value, sub) => h("div.card.stat", h("div.muted.small", label), h("div.stat-v", value), sub ? h("div.muted.small", sub) : null);
  return h("div.page.stats",
    pageHead("Your stats", h("a.btn.ghost.sm", { href: "#/insights" }, vi("today"), "Insights"), h("button.btn.ghost.sm", { type: "button", onclick: async () => { if (await confirmDialog("Reset stats?", "Watch-time statistics, the Top 10 and replay heatmaps for this profile will be cleared. History and lists stay.", "Reset", true)) { S.stats.clear(); S.plays.clear(); S.heat.clear(); location.reload(); } } }, "Reset")),
    h("p.muted", "Counted on this device only, for the “" + profiles.current().name + "” profile. Nothing is sent anywhere."),
    h("div.stat-grid",
      card("Watch time", hm(s.total), s.days + " day" + (s.days === 1 ? "" : "s") + " with viewing"),
      card("Finished", String(s.finished), "videos watched to the end"),
      card("Streak", s.streak + " day" + (s.streak === 1 ? "" : "s"), "in a row"),
      card("Ratings", String(ratings.length), `${ratings.filter((x) => x > 0).length} liked · ${ratings.filter((x) => x < 0).length} not for you`)),
    goalCard(),
    (() => { const top = S.plays.top(10); return top.length ? [h("div.section", h("h2", "Most watched lately")), h("ol.list.top-list", top.map((e) => h("li.item", h("a.meta", { href: routeHref(e.href) || "#/" }, h("div.title", e.title), h("div.sub", [SOURCES[e.source]?.short, hm(e.sec) + " watched"].filter(Boolean).join(" · "))))))] : null; })(),
    h("div.section", h("h2", "Last 7 days")),
    h("div.bars", s.last7.map((d) => h("div.bar", { title: d.day + ": " + hm(d.sec) },
      h("i", { style: { height: Math.max(2, (d.sec / max) * 100) + "%" } }),
      h("span", new Date(d.day + "T12:00").toLocaleDateString(undefined, { weekday: "short" }))))),
    srcs.length ? [h("div.section", h("h2", "By source")),
      h("div.list", srcs.map(([k, v]) => h("div.item", h("div.thumb", vi(SOURCES[k]?.icon || "movie")), h("div.meta", h("div.title", SOURCES[k]?.label || k), h("div.sub", hm(v))),
        h("div.meter.grow-meter", h("i", { style: { width: (v / Math.max(1, srcs[0][1])) * 100 + "%" } })))))] : null,
    top.length ? [h("div.section", h("h2", "Your taste")), h("p.muted.small", "What “Because you watched…” recommendations are based on:"),
      h("div.chips.wrap", top.map((t) => h("a.chip", { href: `#/search?q=${encodeURIComponent(t)}` }, t)))] : null);
}

/* ------------------------------------------------------------- profiles */

// Who's watching? Switch, add, edit (Kids filter, PIN), delete.
export async function profilesDialog() {
  const body = h("div.stack.profiles");
  let closeFn = null;
  const draw = () => {
    const cur = profiles.current();
    body.replaceChildren(
      h("div.profile-grid", profiles.list().map((p) => h("div.profile" + (p.id === cur.id ? ".on" : ""),
        h("button.avatar", { type: "button", style: { "--c": p.color }, "aria-label": "Switch to " + p.name, onclick: () => switchTo(p), html: avatarSVG(p) }),
        h("strong", p.name), h("span.muted.small", p.kids ? "Kids" : p.id === cur.id ? "Watching" : ""), wbActive(wbConfig(p)) ? h("span.muted.small.wb-sum", vi("timer"), wbSummary(wbConfig(p))) : null, isLimited(p) ? h("span.muted.small.wb-sum", vi("lock"), sourcesSummary(p)) : null,
        isKids() ? null : h("button.btn.ghost.sm", { type: "button", onclick: () => editProfile(p).then(draw) }, "Edit")))),
      isKids() ? h("p.muted.small", "Kids profiles can't add or edit profiles.") :
        h("div.row.wrap", h("button.btn.ghost", { type: "button", onclick: async () => { const n = await promptDialog("New profile", { label: "Name", okLabel: "Add" }); if (n && n.trim()) { profiles.add({ name: n.trim() }); draw(); } } }, vi("add"), "Add profile"),
          h("button.btn.ghost", { type: "button", onclick: async () => { const n = await promptDialog("New Kids profile", { label: "Name", value: "Kids", okLabel: "Add" }); if (n && n.trim()) { profiles.add({ name: n.trim(), kids: true }); draw(); } } }, vi("kids"), "Add Kids profile")),
      h("p.muted.small", "Each profile has its own history, Continue watching, lists, ratings and recommendations. Kids profiles only show cartoons, family films, NASA and kid-friendly PeerTube videos."));
  };
  const switchTo = async (p) => {
    const cur = profiles.current();
    if (p.id === cur.id) { closeFn && closeFn(); return; }
    if (cur.kids && cur.pin) {
      const pin = await promptDialog("Enter the PIN", { label: "PIN to leave the Kids profile", type: "password", okLabel: "Unlock" });
      if (pin == null) return;
      if (pinHash(pin) !== cur.pin) { toast("Wrong PIN"); return; }
    }
    profiles.switchTo(p.id);
    toast(`Hi, ${p.name}!`);
    closeFn && closeFn();
  };
  draw();
  await dialog({ title: "Who's watching?", body, wide: true, onOpen: (_, close) => { closeFn = close; } });
}

async function editProfile(p) {
  const name = h("input.input", { value: p.name, "aria-label": "Name" });
  let av = p.avatar || "letter", col = p.color;
  const avBox = h("div.av-pick", { role: "radiogroup", "aria-label": "Avatar" });
  const drawAv = () => avBox.replaceChildren(
    ...AVATARS.map((a) => h("button.av-opt" + (a === av ? ".on" : ""), { type: "button", role: "radio", "aria-checked": String(a === av), title: AVATAR_LABELS[a], "aria-label": AVATAR_LABELS[a], html: avatarSVG({ ...p, name: name.value || p.name, avatar: a, color: col }), onclick: () => { av = a; drawAv(); } })),
    h("div.av-colors", PROFILE_COLORS.map((c) => h("button.av-col" + (c === col ? ".on" : ""), { type: "button", style: { background: c }, "aria-label": "Colour " + c, "aria-pressed": String(c === col), onclick: () => { col = c; drawAv(); } }))));
  drawAv();
  const maxRating = h("select.input", { "aria-label": "Maximum rating" }, RATING_CHOICES.map(([v, l]) => h("option", { value: v, selected: (p.maxRating || "") === v }, l)));
  const kids = h("input", { type: "checkbox", checked: !!p.kids });
  const pin = h("input.input", { type: "password", inputmode: "numeric", placeholder: p.pin ? "PIN set (leave empty to keep)" : "Optional 4-digit PIN", maxlength: "8", "aria-label": "PIN" });
  const allowLocal = h("input", { type: "checkbox", checked: !!p.allowLocal });
  const allowServer = h("input", { type: "checkbox", checked: !!p.allowServer });
  // Round 9: which sources this profile may use.
  const srcBoxes = ALLOW_SOURCES.map((x) => [x.id, h("input", { type: "checkbox", checked: sourceAllowed(p, x.id), "aria-label": x.label })]);
  const srcBox = h("fieldset.src-allow", h("legend", "Sources this profile can use"),
    h("p.muted.small", "Untick a source to hide it from this profile: its screens, search results and videos won't open. Everything ticked means no limit."),
    h("div.src-allow-grid", srcBoxes.map(([id, box]) => h("label.row.src-allow-row", box, h("span", ALLOW_SOURCES.find((x) => x.id === id).label)))),
    h("div.row.wrap", h("button.btn.ghost.sm", { type: "button", onclick: () => srcBoxes.forEach(([, b]) => { b.checked = true; }) }, "Tick all"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => srcBoxes.forEach(([id, b]) => { b.checked = ["archive", "nasa"].includes(id); }) }, "Only Archive & NASA")));
  const wb = wbConfig(p);
  const numIn = (v, max) => h("input.input", { type: "number", min: "0", max: String(max), step: "1", inputmode: "numeric", value: String(v || 0) });
  const wbLimit = numIn(wb.limitMin, 1440), wbWarn = numIn(wb.warnMin, 60), wbStill = numIn(wb.stillN, 20), wbBreak = numIn(wb.breakMin, 240);
  const wbFrom = h("input.input", { type: "time", value: wb.bedFrom || "" }), wbTo = h("input.input", { type: "time", value: wb.bedTo || "" });
  const num = (input, label) => h("label.field", h("span", label), input);
  const sw = (input, label, hint) => h("label.row.setting", h("div.grow", h("div", label), hint ? h("div.muted.small", hint) : null), h("span.switch", input, h("i")));
  const v = await dialog({
    title: "Edit profile",
    body: h("div.stack", h("label.field", h("span", "Name"), name),
      h("div.field", h("span", "Avatar & colour"), avBox),
      h("label.field", h("span", "Maturity rating limit (where the video has a rating: your server, .nfo files)"), maxRating),
      sw(kids, "Kids profile", "Only family-friendly sources and titles."),
      h("label.field", h("span", "PIN (to leave Kids, or to add screen time)"), pin),
      sw(allowLocal, "Allow “My videos” in Kids", "Your own files can't be checked automatically."),
      jf() ? sw(allowServer, "Allow my media server in Kids", "Only items rated G / TV-Y / TV-G / PG / U are shown.") : null,
      srcBox,
      h("h3", "Screen time & wellbeing"),
      h("p.muted.small", "Works for any profile. With a PIN set, adding time or staying up needs the PIN."),
      h("div.row.wrap.wb-fields",
        num(wbLimit, "Daily limit (minutes, 0 = none)"), num(wbWarn, "Wind-down warning (minutes before)")),
      h("div.row.wrap.wb-fields",
        h("label.field", h("span", "Bedtime from"), wbFrom), h("label.field", h("span", "until"), wbTo)),
      h("div.row.wrap.wb-fields",
        num(wbStill, "“Still watching?” after N autoplayed episodes (0 = off)"), num(wbBreak, "Break reminder every N minutes (0 = off)"))),
    actions: [
      ...(p.id !== "main" ? [{ label: "Delete", danger: true, value: "delete" }] : []),
      { label: "Cancel", value: null }, { label: "Save", primary: true, value: "save" }],
  });
  if (v === "delete") {
    if (await confirmDialog("Delete profile?", `“${p.name}” and its history, lists and ratings will be deleted from this device.`, "Delete", true)) profiles.remove(p.id);
    return;
  }
  if (v !== "save") return;
  const patch = { name: name.value.trim() || p.name, kids: kids.checked, allowLocal: allowLocal.checked, allowServer: allowServer.checked, avatar: av, color: col, maxRating: maxRating.value };
  patch.sources = sourcesFromTicks(srcBoxes.filter(([, b]) => b.checked).map(([id]) => id));
  const n = (el, max) => Math.max(0, Math.min(max, Math.round(+el.value || 0)));
  patch.wb = { limitMin: n(wbLimit, 1440), warnMin: n(wbWarn, 60) || 5, bedFrom: wbFrom.value && wbTo.value ? wbFrom.value : "", bedTo: wbFrom.value && wbTo.value ? wbTo.value : "", stillN: n(wbStill, 20), breakMin: n(wbBreak, 240) };
  if (pin.value.trim()) patch.pin = pinHash(pin.value.trim());
  if (!kids.checked && !wbActive(patch.wb)) patch.pin = undefined;
  profiles.update(p.id, patch);
}
