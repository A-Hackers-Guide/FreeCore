// FreeTools: dozens of everyday utilities that run on your device.
// Entry point: shell, hub (search, favourites, recent, categories), the tool
// page frame and its lifecycle, command palette entries, OS integrations
// (share target, file handlers, shortcuts) and device adaptations.
import { h, shell, makeRouter, boot, shortcut, registerCommand, extraSettings, toast, iconBtn, device, gamepadMap, $, haptic, shareOrCopy, confirmDialog, icon, dialog, closeTopDialog, menu, debounce } from "../core/core.js";
import { CATS, TOOLS, byId, catOf, searchTools, OLD_IDS } from "./registry.js";
import { initData, favs, isFav, toggleFav, moveFav, recent, touchRecent, clearRecent, onData, prefs, history, saved, pins, isPinned, togglePin, movePin, inputHistory, mostUsed } from "./data.js";
import { toolOfTheDay, categoryPreview, previewCount } from "./lib/home.js";
import { NO_STATE, captureState, applyState, sameState, summarize, encodeState, decodeState } from "./ux4.js";
import { initServices, state as svc, addTimer } from "./services.js";
import { ic, toggle, copyText } from "./ui.js";
import { parseDuration, splitDuration } from "./lib/datemath.js";
import { evaluate, formatNumber } from "./lib/expr.js";
import { findUnit, convert as convertUnit, CATEGORIES } from "./lib/units.js";
import { practiceAction } from "./cards.js";

const go = (hash) => { location.hash = hash; };

const { main } = shell({
  app: "tools",
  nav: [
    { href: "#/", label: "All tools", short: "Tools", icon: "apps", tab: true },
    { href: "#/favourites", label: "Favourites", short: "Favourites", icon: "star" },
    { href: "#/all", label: "All tools A–Z", short: "A–Z", icon: "listView" },
    "-",
    { label: "Categories" },
    ...CATS.map((c) => ({ href: "#/cat/" + c.id, label: `${c.name} (${TOOLS.filter((t) => t.cat === c.id).length})`, short: c.name, icon: c.icon })),
    "-",
    { label: "Quick" },
    { href: "#/calculator", label: "Calculator", short: "Calc", icon: "grid", tab: true },
    { href: "#/units", label: "Unit converter", short: "Convert", icon: "sort", tab: true },
    { href: "#/timers", label: "Timers", short: "Timers", icon: "timer", tab: true },
    { href: "#/qr", label: "QR codes", icon: "grid" },
  ],
  topActions: [iconBtn("search", "Search tools", () => focusSearch()), iconBtn("star", "Favourites", () => go("#/favourites"))],
});
boot("tools");

/* -------------------------------------------------------------- tool tiles */
function glyph(t, size = "") {
  const c = catOf(t);
  return h("span.glyph" + size, { style: { "--c": c.color }, "aria-hidden": "true" }, t.glyph);
}
function tile(t) {
  return h("a.ttile" + (t.tv ? ".tv" : "") + (t.watch ? ".watch" : ""), { href: "#/" + t.id, title: t.desc },
    glyph(t), h("span.tt-name", t.name), h("span.tt-desc", t.desc),
    isFav(t.id) ? h("span.tt-fav", { html: icon("star"), "aria-label": "Favourite" }) : null);
}
const tileGrid = (list) => h("div.tgrid", list.map(tile));

/* ---------------------------------------------------------------- the hub */
let searchBox = null;
function focusSearch() {
  if (searchBox && document.body.contains(searchBox)) { searchBox.focus(); searchBox.select(); return; }
  go("#/");
  setTimeout(() => searchBox && searchBox.focus(), 60);
}
// Home: search, then what this person uses (pinned, favourites, recent, most used on this device), a tool
// of the day, and each category as a short preview with a link to its own page. Rendering all 300+ tiles
// made the first screen slow on phones (one long layout) and very long to walk with a TV remote.
// Category pages (#/cat/x) and the A–Z page (#/all) list everything.
const SEARCH_SHOWN = 48;
let todayOffset = 0;
function hubPage(query = {}, onlyCat = null) {
  pinTicks = [];
  saved.get("countdowns", []).then((v) => { const had = pinnedCache.some((x) => x.pin), has = (v || []).some((x) => x.pin); pinnedCache = v || []; if (had !== has || has) { pinTicks = []; render(); } });
  startPinTicker();
  const page = h("div.page.hub" + (onlyCat ? ".hub-cat" : ""));
  const results = h("div.hub-body", { "aria-live": "off" });
  const cat = onlyCat && CATS.find((c) => c.id === onlyCat);
  const scope = cat ? TOOLS.filter((t) => t.cat === cat.id) : TOOLS;
  const count = h("p.small.muted.hub-count", { role: "status", "aria-live": "polite" });
  searchBox = h("input.input", { type: "search", placeholder: cat ? `Search ${scope.length} ${cat.name.toLowerCase()} tools…` : `Search ${TOOLS.length} tools…`, "aria-label": cat ? `Search ${cat.name} tools` : "Search tools", value: query.q || "", autocomplete: "off", enterkeyhint: "go",
    oninput: () => render(), onkeydown: (e) => { if (e.key === "Enter") { const first = results.querySelector(".ttile"); if (first) first.click(); } } });
  page.append(
    h("div.page-head", cat ? h("h1", h("span.cat-dot", { style: { background: cat.color } }), cat.name) : h("h1", "FreeTools"),
      cat ? h("span.muted.small.hub-tag", `${scope.length} tools`) : h("span.muted.small.hub-tag", "Free, private, works offline")),
    h("div.search.hub-search", { html: icon("search") }, searchBox), count,
    results);
  const section = (title, extra, ...body) => h("section.section.hub-sec", title || extra ? h("div.hub-sec-h", title ? h("h2", title) : null, extra || null) : null, ...body);
  function render() {
    const q = searchBox.value.trim();
    results.replaceChildren(); count.textContent = "";
    if (q) {
      const found = searchTools(q, scope);
      count.textContent = found.length ? `${found.length} tool${found.length === 1 ? "" : "s"} for “${q}”${found.length > SEARCH_SHOWN ? `, best ${SEARCH_SHOWN} shown` : ""}` : "";
      if (!found.length) { results.append(h("div.empty", h("h3", "No tool matches"), h("p", `Nothing for "${q}". Try another word, like "convert" or "pdf".`), cat ? h("a.btn", { href: "#/?q=" + encodeURIComponent(q) }, "Search all tools") : null)); return; }
      results.append(tileGrid(found.slice(0, SEARCH_SHOWN)));
      if (found.length > SEARCH_SHOWN) results.append(h("div.row.hub-moreres", h("button.btn.ghost", { type: "button", onclick: (e) => { e.currentTarget.parentElement.replaceWith(tileGrid(found.slice(SEARCH_SHOWN))); } }, `Show all ${found.length}`)));
      return;
    }
    if (cat) { categoryBody(cat, scope); return; }
    results.append(h("div.chips.wrap-chips.cat-jump", { role: "navigation", "aria-label": "Categories" }, CATS.map((c) => h("a.chip", { href: "#/cat/" + c.id }, h("span.cat-dot", { style: { background: c.color } }), c.name, h("span.cat-n", String(TOOLS.filter((t) => t.cat === c.id).length)))),
      h("a.chip", { href: "#/all" }, "All A–Z")));
    const pt = pins().map((id) => byId[id]).filter(Boolean);
    if (pt.length) results.append(section("Pinned", h("a.small", { href: "#/favourites" }, "Edit"), h("div.tgrid.r4-pinned", pt.map(tile))));
    const pinCds = pinnedBox();
    if (pinCds) results.append(pinCds);
    const f = favs().map((id) => byId[id]).filter(Boolean);
    if (f.length) results.append(section("Favourites", h("a.small", { href: "#/favourites" }, "Edit"), tileGrid(f)));
    const r = recent().map((x) => byId[x.id]).filter((t) => t && !favs().includes(t.id) && !pins().includes(t.id)).slice(0, 8);
    if (r.length) results.append(section("Recent", h("button.small.linkish", { type: "button", onclick: async () => { await clearRecent(); render(); } }, "Clear"),
      h("div.chips.recent", r.map((t) => h("a.chip", { href: "#/" + t.id }, h("span.chip-g", t.glyph), t.name)))));
    const shown = new Set([...pt, ...f].map((t) => t.id));
    const used = mostUsed(12).filter((id) => byId[id] && !shown.has(id)).slice(0, previewCount(device.form, innerWidth) + 2);
    if (used.length >= 3) results.append(section("Most used on this device", null, tileGrid(used.map((id) => byId[id]))));
    if (device.form === "watch") results.append(section("On your wrist", null, tileGrid(TOOLS.filter((t) => t.watch))));
    if (device.form === "tv") results.append(section("Made for the remote", null, tileGrid(TOOLS.filter((t) => t.tv))));
    const tc = todayCard();
    if (tc) results.append(tc);
    const usedAll = mostUsed(60);
    const n = previewCount(device.form, innerWidth);
    for (const c of CATS) {
      const list = TOOLS.filter((t) => t.cat === c.id), pv = categoryPreview(list, usedAll, n);
      results.append(h("section.section.hub-sec.cat-block", { id: "sec-" + c.id },
        h("div.hub-sec-h", h("h2", h("span.cat-dot", { style: { background: c.color } }), c.name, h("span.cat-n", String(list.length))), h("a.small", { href: "#/cat/" + c.id }, "See all")),
        h("div.tgrid", pv.shown.map(tile), pv.more ? h("a.ttile.tt-more", { href: "#/cat/" + c.id, "aria-label": `All ${list.length} ${c.name} tools` }, h("span.glyph", { style: { "--c": c.color }, "aria-hidden": "true" }, "+" + pv.more), h("span.tt-name", `All ${list.length} tools`), h("span.tt-desc", `${c.name}: see the other ${pv.more}`)) : null)));
    }
    results.append(h("p.hub-all", h("a.btn.ghost", { href: "#/all" }, ic("listView"), `All ${TOOLS.length} tools, A to Z`)),
      h("p.muted.small.hub-foot", "Everything runs on this device: files you open and things you type are never uploaded. Only the currency converter goes online (for exchange rates)."));
  }
  function todayCard() {
    const skip = [...favs(), ...pins(), ...mostUsed(20)];
    const t = toolOfTheDay(TOOLS, { skip, offset: todayOffset, prefer: device.form === "tv" ? (x) => x.tv : device.form === "watch" ? (x) => x.watch : null });
    if (!t) return null;
    const c = catOf(t);
    return h("section.section.hub-sec.hub-today", { "aria-label": "Tool of the day" },
      h("div.hub-sec-h", h("h2", todayOffset ? "Another idea" : "Tool of the day"), h("button.small.linkish", { type: "button", "aria-label": "Suggest another tool", onclick: () => { todayOffset++; const old = results.querySelector(".hub-today"); const nu = todayCard(); if (old && nu) { old.replaceWith(nu); nu.querySelector(".ttile")?.focus({ preventScroll: true }); } } }, "Another")),
      h("a.ttile.today-tile", { href: "#/" + t.id, title: t.desc }, glyph(t), h("span.tt-name", t.name), h("span.tt-desc", t.desc), h("span.tt-cat.small.muted", c.name)));
  }
  function categoryBody(c, list) {
    const used = mostUsed(60).filter((id) => byId[id]?.cat === c.id).slice(0, 6);
    if (used.length >= 2) results.append(section("Most used here", null, tileGrid(used.map((id) => byId[id]))));
    results.append(section(used.length >= 2 ? `All ${list.length}` : "", null, h("div.tgrid.big-grid", list.map(tile))),
      h("div.chips.wrap-chips.cat-jump.cat-others", { role: "navigation", "aria-label": "Other categories" }, CATS.filter((x) => x.id !== c.id).map((x) => h("a.chip", { href: "#/cat/" + x.id }, h("span.cat-dot", { style: { background: x.color } }), x.name))));
  }
  render();
  if (!device.touch && device.form !== "tv") setTimeout(() => searchBox && searchBox.focus({ preventScroll: true }), 50);
  return page;
}

// Every tool A to Z, grouped by first letter, with a letter bar to jump.
function allPage() {
  const page = h("div.page.hub.hub-az");
  const sorted = TOOLS.slice().sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  const groups = new Map();
  for (const t of sorted) { const k = /^[a-z]/i.test(t.name) ? t.name[0].toUpperCase() : "#"; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
  const letters = [...groups.keys()];
  page.append(h("div.page-head", h("h1", "All tools A–Z"), h("span.muted.small.hub-tag", `${TOOLS.length} tools`)),
    h("div.az-bar", { role: "navigation", "aria-label": "Jump to letter" }, letters.map((k) => h("a.chip", { href: "#/all", onclick: (e) => { e.preventDefault(); const el = document.getElementById("az-" + k); el?.scrollIntoView({ block: "start" }); el?.querySelector("a")?.focus({ preventScroll: true }); } }, k))),
    ...letters.map((k) => h("section.section.az-group", { id: "az-" + k }, h("h2", k), h("div.list.az-list", groups.get(k).map((t) => h("a.item", { href: "#/" + t.id }, glyph(t), h("span.meta", h("span.title", t.name), h("span.sub", t.desc))))))));
  return page;
}

// Countdowns pinned from the Countdowns tool, live on the home page.
let pinnedCache = [];
function pinnedBox() {
  pinTicks = [];
  const list = pinnedCache.filter((x) => x.pin);
  if (!list.length) return null;
  const cell = (it) => {
    const v = h("div.pin-v");
    const upd = () => { const d = splitDuration(new Date(it.at).getTime() - Date.now()); v.textContent = (d.neg ? "−" : "") + (d.days ? `${d.days}d ` : "") + `${String(d.hours).padStart(2, "0")}:${String(d.minutes).padStart(2, "0")}:${String(d.seconds).padStart(2, "0")}`; };
    upd(); pinTicks.push(upd);
    return h("a.pin-cd", { href: "#/countdown" }, h("div.pin-n.ellipsis", it.name), v);
  };
  return h("div.section", h("h2", "Pinned countdowns"), h("div.pin-row", list.map(cell)));
}
let pinTicks = [], pinTimer = null;
function startPinTicker() {
  clearInterval(pinTimer);
  pinTimer = setInterval(() => { if (!document.querySelector(".pin-cd")) { pinTicks = []; return; } pinTicks.forEach((f) => f()); }, 1000);
}

function favouritesPage() {
  const page = h("div.page.hub");
  const body = h("div");
  const pinBox = h("div");
  const renderPins = () => {
    const p = pins().map((id) => byId[id]).filter(Boolean);
    pinBox.replaceChildren(...(p.length ? [h("div.section", h("h2", "Pinned to home")), h("div.list.fav-list", p.map((t, i) => h("div.item",
      glyph(t), h("a.meta", { href: "#/" + t.id }, h("div.title", t.name), h("div.sub", t.desc)),
      iconBtn("chevron", "Move up", async () => { await movePin(t.id, -1); renderPins(); }, i ? "up" : "up hide"),
      iconBtn("chevron", "Move down", async () => { await movePin(t.id, 1); renderPins(); }, i < p.length - 1 ? "down" : "down hide"),
      iconBtn("close", "Unpin from home", async () => { await togglePin(t.id); renderPins(); })))), h("div.section", h("h2", "Favourites"))] : []));
  };
  renderPins();
  const render = () => {
    const f = favs().map((id) => byId[id]).filter(Boolean);
    body.replaceChildren(f.length ? h("div.list.fav-list", f.map((t, i) => h("div.item",
      glyph(t), h("a.meta", { href: "#/" + t.id }, h("div.title", t.name), h("div.sub", t.desc)),
      iconBtn("chevron", "Move up", async () => { await moveFav(t.id, -1); render(); }, i ? "up" : "up hide"),
      iconBtn("chevron", "Move down", async () => { await moveFav(t.id, 1); render(); }, i < f.length - 1 ? "down" : "down hide"),
      iconBtn("close", "Remove from favourites", async () => { await toggleFav(t.id); render(); }))))
      : h("div.empty", h("span", { html: icon("starOutline"), style: "display:contents" }), h("h3", "No favourites yet"), h("p", "Tap the star on any tool to pin it to the top of FreeTools."), h("a.btn.primary", { href: "#/" }, "Browse tools")));
  };
  render();
  page.append(h("div.page-head", h("h1", "Favourites")), pinBox, body);
  return page;
}

/* ---------------------------------------------------- tool page + lifecycle */
let cleanups = [];
function runCleanups() { const c = cleanups; cleanups = []; for (const f of c) { try { f(); } catch {} } }
const handoff = new Map(); // tool id → payload from share target / file handler / another tool
export function openTool(id, payload) { if (payload !== undefined) handoff.set(id, payload); go("#/" + id); }

function makeCtx(t) {
  const ctx = {
    tool: t,
    input: handoff.has(t.id) ? handoff.get(t.id) : null,
    cleanup: (f) => cleanups.push(f),
    every(ms, f) { const id = setInterval(f, ms); cleanups.push(() => clearInterval(id)); return id; },
    raf(f) { let on = true, id; const loop = (ts) => { if (!on) return; f(ts); id = requestAnimationFrame(loop); }; id = requestAnimationFrame(loop); cleanups.push(() => { on = false; cancelAnimationFrame(id); }); },
    on(target, ev, f, opts) { target.addEventListener(ev, f, opts); cleanups.push(() => target.removeEventListener(ev, f, opts)); },
    key(combo, desc, f, opts) { cleanups.push(shortcut(combo, desc, f, opts)); },
    pref: (k, d) => prefs.get(t.id + "." + k, d),
    setPref: (k, v) => prefs.set(t.id + "." + k, v),
    // Drop a stored preference (used to wipe secret inputs that older versions kept).
    forgetPref: (k) => prefs.remove(t.id + "." + k),
    history: { list: () => history.list(t.id), add: (e, max) => history.add(t.id, e, max), clear: () => history.clear(t.id) },
    // Save a result to this tool's on-device history (History button in the header).
    remember: (text, label = "") => { if (text != null && String(text).trim()) history.add(t.id, { text: String(text).slice(0, 4000), label: String(label).slice(0, 200) }, 50); },
    saved,
    open: openTool,
  };
  // Kept briefly: the first render after a share / file launch may happen twice.
  if (ctx.input) setTimeout(() => { if (handoff.get(t.id) === ctx.input) handoff.delete(t.id); }, 1500);
  return ctx;
}

// Current tool page, for saving recent inputs when leaving it.
let cur = null;
const keepInputs = (t) => !NO_STATE.has(t.id) && prefs.get("rememberInputs", true);
function saveInputs() {
  const c = cur;
  if (!c || !keepInputs(c.t) || !document.body.contains(c.body)) return;
  try { const st = captureState(c.body); if (st.f.length && !sameState(st, c.initial)) inputHistory.add(c.t.id, st); } catch {}
}
async function copyStateLink(t, body) {
  if (NO_STATE.has(t.id)) { shareOrCopy({ title: t.name + " - FreeTools", url: location.origin + location.pathname + "#/" + t.id }); return; }
  const code = await encodeState(captureState(body));
  const url = location.origin + location.pathname + "#/" + t.id + "?s=" + code;
  if (url.length > 16000) toast("Inputs are long: the link may not open everywhere.", { ms: 3000 });
  await copyText(url, "Link with your inputs copied. They stay in the link only; nothing is uploaded.");
}
async function recentInputsDialog(t, body) {
  const items = await inputHistory.list(t.id);
  const list = h("div.r4-recent", items.length ? items.map((e) => h("button", { type: "button", onclick: async () => { closeTopDialog(); await applyState(body, e.state); toast("Inputs restored", { ms: 1200 }); } },
    h("span", summarize(e.state)), h("span.small.muted", new Date(e.at).toLocaleString())))
    : h("p.muted", "Nothing yet. When you leave this tool after changing its inputs, they're kept here (on this device only) so you can bring them back."));
  const v = await dialog({ title: t.name + ": recent inputs", body: h("div.stack", h("p.small.muted", "Tap one to fill the tool with it."), list), actions: [{ label: "Clear", value: "clear" }, { label: "Close", value: null, primary: true }] });
  if (v === "clear") { await inputHistory.clear(t.id); toast("Recent inputs cleared."); }
}
function printTool(t, page) {
  const head = h("div.r4-printhead", `${t.name} · FreeTools · ${new Date().toLocaleString()}`);
  page.querySelector(".tool-main")?.prepend(head);
  document.body.classList.add("r4-printing");
  const done = () => { document.body.classList.remove("r4-printing"); head.remove(); removeEventListener("afterprint", done); };
  addEventListener("afterprint", done);
  setTimeout(() => { window.print(); setTimeout(() => { if (!matchMedia("print").matches) done(); }, 500); }, 30);
}

async function toolPage(id, query = {}) {
  if (OLD_IDS[id]) { id = OLD_IDS[id]; window.history.replaceState(null, "", location.pathname + location.search + "#/" + id); }
  const t = byId[id];
  if (!t) return null;
  touchRecent(id);
  document.title = t.name + " - FreeTools";
  const cat = catOf(t);
  const star = iconBtn(isFav(id) ? "star" : "starOutline", isFav(id) ? "Remove from favourites" : "Add to favourites", async () => {
    const on = await toggleFav(id);
    haptic("select");
    star.innerHTML = icon(on ? "star" : "starOutline");
    star.classList.toggle("on", on);
    star.setAttribute("aria-label", on ? "Remove from favourites" : "Add to favourites");
    toast(on ? `${t.name} pinned to Favourites` : "Removed from Favourites", { ms: 1500 });
  }, isFav(id) ? "on" : "");
  const seenHow = prefs.get("seen", []);
  const how = h("details.howto", { open: !seenHow.includes(id) && device.form !== "watch" }, h("summary", ic("info"), "How to use"), h("p", t.how));
  if (!seenHow.includes(id)) prefs.set("seen", [...seenHow, id].slice(-200));
  const body = h("div.tool-body", h("div.loading", h("div.spinner")));
  const practice = practiceAction(id); // FreeArithmetic skill for maths tools (core/intents.js)
  const rail = h("nav.tool-rail", { "aria-label": cat.name + " tools" }, h("div.rail-h", cat.name),
    TOOLS.filter((x) => x.cat === t.cat).map((x) => h("a" + (x.id === id ? ".on" : ""), { href: "#/" + x.id }, h("span.rail-g", x.glyph), h("span.ellipsis", x.name))));
  const page = h("div.page.tool-page", { dataset: { tool: id, cat: t.cat } },
    rail,
    h("div.tool-main",
      h("div.tool-head",
        iconBtn("back", "All tools", () => (inAppNav > 1 ? window.history.back() : go("#/")), "back-btn"),
        glyph(t, ".lg"),
        h("div.grow", h("h1", t.name), h("div.muted.small.ellipsis", t.desc)),
        star,
        practice ? h("button.btn.ghost.sm.practice-btn", { type: "button", title: "Practise this in FreeArithmetic", dataset: { action: practice.id }, onclick: () => practice.run() }, ic("calc"), "Practice this") : null,
        t.hist ? iconBtn("history", "Saved results", () => historyDialog(t)) : null,
        iconBtn("share", "Share this tool", () => shareOrCopy({ title: t.name + " - FreeTools", text: t.desc, url: location.origin + location.pathname + "#/" + id })),
        iconBtn("more", "More", (e) => menu(e, [
          { icon: "share", label: "Share this tool", onclick: () => shareOrCopy({ title: t.name + " - FreeTools", text: t.desc, url: location.origin + location.pathname + "#/" + id }) },
          { icon: "pin", label: isPinned(id) ? "Unpin from home" : "Pin to home", onclick: async () => { const on = await togglePin(id); toast(on ? `${t.name} pinned to the home page` : "Unpinned from home", { ms: 1500 }); } },
          NO_STATE.has(id) ? null : { icon: "link", label: "Copy link with my inputs", onclick: () => copyStateLink(t, body) },
          keepInputs(t) ? { icon: "history", label: "Recent inputs", onclick: () => recentInputsDialog(t, body) } : null,
          { icon: "file", label: "Print", onclick: () => printTool(t, page) },
        ]))),
      how, body));
  try {
    const mod = await import(`./tools/${t.mod}.js`);
    const fn = mod[t.id];
    if (!fn) throw new Error("This tool is missing.");
    const node = await fn(makeCtx(t));
    body.replaceChildren(node);
    const me = (cur = { t, body, initial: null });
    const startCapture = () => { if (cur !== me) return; try { me.initial = captureState(body); } catch {} };
    if (query.s && !NO_STATE.has(id)) {
      // Inputs from a shared link: restore once the page is on screen, then drop them from the address bar.
      decodeState(query.s).then((st) => setTimeout(async () => {
        if (cur !== me) return;
        if (st) { const n = await applyState(body, st); if (n) toast("Filled in from the link", { ms: 1500 }); } else toast("That link's inputs couldn't be read.");
        window.history.replaceState(null, "", location.pathname + location.search + "#/" + id);
        setTimeout(startCapture, 50);
      }, 60));
    } else setTimeout(startCapture, 400);
    if (keepInputs(t)) body.addEventListener("input", debounce(() => { if (cur === me && me.initial) saveInputs(); }, 4000));
  } catch (e) {
    console.error(e);
    body.replaceChildren(h("div.empty", h("h3", "This tool couldn't start"), h("p", String(e.message || e)), h("button.btn", { type: "button", onclick: () => location.reload() }, "Reload")));
  }
  return page;
}

async function historyDialog(t) {
  const list = h("div.list.hist-list");
  const render = async () => {
    const items = await history.list(t.id);
    list.replaceChildren(...(items.length ? items.map((e) => h("button.item", { type: "button", onclick: () => copyText(e.text) },
      h("span.meta", h("span.title", { style: "white-space:pre-wrap" }, e.text.length > 300 ? e.text.slice(0, 300) + "…" : e.text), h("span.sub", [e.label, new Date(e.at).toLocaleString()].filter(Boolean).join(" · ")))))
      : [h("div.empty", h("p", "Nothing saved yet. Results you save in this tool appear here, on this device only."))]));
  };
  await render();
  const v = await dialog({ title: t.name + ": saved results", body: h("div.stack", h("p.small.muted", "Tap a result to copy it."), list), actions: [{ label: "Clear all", value: "clear" }, { label: "Close", value: null, primary: true }] });
  if (v === "clear" && (await confirmDialog("Clear saved results?", `Everything saved in ${t.name} is deleted from this device.`, "Clear", true))) { await history.clear(t.id); toast("Cleared."); }
}

/* ------------------------------------------------------------------ routes */
const router = makeRouter(main, { notFound: () => h("div.page", h("div.empty", h("h3", "No such tool"), h("a.btn.primary", { href: "#/" }, "All tools"))) });
router
  .add("/", (p, q) => hubPage(q))
  .add("/favourites", () => favouritesPage())
  .add("/all", () => allPage())
  .add("/cat/:cat", (p, q) => hubPage(q, p.cat))
  .add("/:id", async (p, q) => (await toolPage(p.id, q)) || h("div.page", h("div.empty", h("h3", "No such tool"), h("p", `There's no tool called "${p.id}".`), h("a.btn.primary", { href: "#/" }, "All tools"))));
let inAppNav = 0;
router.onChange((path) => {
  inAppNav++;
  saveInputs(); cur = null;
  runCleanups();
  const id = path.split("/")[1] || "home";
  document.documentElement.dataset.route = byId[id] ? "tool" : id;
  if (!byId[id]) document.title = "FreeTools";
});

/* --------------------------------------------------------------- commands */
for (const t of TOOLS) {
  registerCommand({ id: "tool:" + t.id, label: t.name, hint: t.desc, icon: catOf(t).icon, keywords: t.keywords.split(" ").concat(["tool", catOf(t).name.toLowerCase()]), run: () => go("#/" + t.id) });
}
// "Practice this" in FreeArithmetic for the maths tool on show.
const toolOnShow = () => { const m = /^#\/([a-z][a-z0-9]{0,39})(?:\?|$)/.exec(location.hash); return m && byId[m[1]] ? m[1] : null; };
registerCommand({ id: "tools:practice", label: "Practice this in FreeArithmetic", icon: "calc", keywords: ["learn", "practise", "skill", "maths", "school"],
  when: () => !!(toolOnShow() && practiceAction(toolOnShow())), run: () => { const a = toolOnShow() && practiceAction(toolOnShow()); if (a) a.run(); } });
registerCommand({ id: "tools:search", label: "Search tools", icon: "search", keywords: ["find"], run: () => focusSearch() });
registerCommand({ id: "tools:favs", label: "Favourite tools", icon: "star", run: () => go("#/favourites") });
registerCommand({ id: "tools:az", label: "All tools A–Z", icon: "listView", keywords: ["list", "every", "index", "browse"], run: () => go("#/all") });
for (const c of CATS) registerCommand({ id: "tools:cat:" + c.id, label: c.name + " tools", hint: `All ${TOOLS.filter((t) => t.cat === c.id).length} tools in this category`, icon: c.icon, keywords: ["category", "browse"], searchOnly: true, run: () => go("#/cat/" + c.id) });
registerCommand({ id: "tools:timer", label: "Start a timer…", hint: "Type a length after it, e.g. 'timer 10' or '1h 30m'", icon: "timer", keywords: ["countdown", "kitchen"],
  run: (q) => {
    const ms = parseDuration(String(q || "").replace(/^.*?timer\s*/i, "")) || 0;
    if (ms > 0) { addTimer({ name: "Timer", dur: ms }); toast("Timer started"); }
    go("#/timers");
  } });
for (const m of [1, 3, 5, 10, 15, 25, 30, 60]) registerCommand({ id: "tools:timer" + m, label: `${m}-minute timer`, icon: "timer", keywords: ["timer", "countdown", String(m)], run: () => { addTimer({ name: `${m} min`, dur: m * 60000 }); go("#/timers"); } });

// The single best FreeTools match for a palette query (cached for the last query: the label is asked often).
let bestQ = null, bestT = null;
function bestTool(q) {
  const s = String(q || "").trim();
  if (s.length < 2) return null;
  if (s !== bestQ) { bestQ = s; bestT = searchTools(s)[0] || null; }
  return bestT;
}
// Quick answers from the command palette: "5 km to miles", "15% of 80", "2^10/3", "timer 10 min".
export function quickAnswer(q) {
  const s = String(q || "").trim().replace(/^=\s*/, "");
  if (!s) return null;
  let m = /^(?:timer|countdown)\s+(.+)$/i.exec(s);
  if (m) { const ms = parseDuration(m[1].replace(/\b(minutes?|mins?)\b/gi, "m").replace(/\b(hours?|hrs?)\b/gi, "h").replace(/\b(seconds?|secs?)\b/gi, "s").replace(/\s+(?=[hms]\b)/g, "")); if (ms > 0) return { kind: "timer", ms, label: `Start a ${m[1].trim()} timer` }; }
  m = /^(?:convert\s+)?(-?[\d.,]+)\s*([^\d\s].*?)\s+(?:to|in|into|as|->|→)\s+(.+)$/i.exec(s);
  if (m) {
    const a = findUnit(m[2]), b = findUnit(m[3]);
    const v = Number(m[1].replace(/,/g, ""));
    if (a && b && a.cat === b.cat && Number.isFinite(v)) {
      const r = convertUnit(v, a.cat, a.id, b.id), cat = CATEGORIES[a.cat];
      const text = `${formatNumber(r, 8)} ${cat.units[b.id].sym}`;
      return { kind: "value", text, label: `${m[1]} ${cat.units[a.id].sym} = ${text}` };
    }
  }
  m = /^(-?[\d.]+)\s*%\s*(?:of)\s*(-?[\d.]+)$/i.exec(s);
  if (m) { const text = formatNumber((+m[1] / 100) * +m[2], 10); return { kind: "value", text, label: `${m[1]}% of ${m[2]} = ${text}` }; }
  m = /^(-?[\d.]+)\s*(?:is\s+)?what\s*(?:%|percent)\s*of\s*(-?[\d.]+)\??$/i.exec(s);
  if (m) { const text = formatNumber((+m[1] / +m[2]) * 100, 8) + "%"; return { kind: "value", text, label: `${m[1]} is ${text} of ${m[2]}` }; }
  if (/\d/.test(s) && /[-+*/^×÷()!%]|\b(sqrt|sin|cos|tan|log|ln|pi)\b/i.test(s) && s.length < 200) {
    try { const r = evaluate(s.replace(/×/g, "*").replace(/÷/g, "/")); if (typeof r === "number" && Number.isFinite(r)) { const text = formatNumber(r, 12); return { kind: "value", text, label: `${s} = ${text}` }; } } catch {}
  }
  return null;
}
registerCommand({ id: "tools:quick", input: true, icon: "calc",
  label: (q) => { const a = quickAnswer(q); if (a) return a.label; const best = bestTool(q); return best ? `Open ${best.name} (best match for "${String(q).trim()}")` : `Search FreeTools for "${String(q).trim()}"`; },
  hint: "Quick answer: maths, 15% of 80, 5 km to miles, timer 10 min",
  run: (q) => {
    const a = quickAnswer(q);
    if (!a) { const best = bestTool(q); return go(best ? "#/" + best.id : "#/?q=" + encodeURIComponent(String(q || "").trim())); }
    if (a.kind === "timer") { addTimer({ name: "Timer", dur: a.ms }); toast(a.label.replace(/^Start/, "Started")); go("#/timers"); return; }
    copyText(a.text, `${a.label} (copied)`);
  } });

/* ------------------------------------------------------------- shortcuts */
shortcut("/", "Search tools", () => focusSearch());
shortcut("g", "All tools", () => go("#/"));
shortcut("alt+f", "Favourite / unfavourite this tool", () => { const b = $(".tool-head .icon-btn[aria-label*='avourites']"); if (b) b.click(); });
gamepadMap[9] = () => go("#/");          // Menu: home
gamepadMap[8] = () => go("#/favourites"); // View: favourites

/* -------------------------------------------------------------- settings */
extraSettings.tools = () => h("div.stack",
  h("h3.settings-h", "FreeTools"),
  toggle("Keep the screen on while a timer runs", prefs.get("awakeTimers", true), (v) => prefs.set("awakeTimers", v)),
  toggle("Keep the screen on while an alarm is set", prefs.get("awakeAlarm", true), (v) => prefs.set("awakeAlarm", v), "Browsers can only ring while FreeTools is open."),
  toggle("Remember recent inputs in each tool", prefs.get("rememberInputs", true), (v) => prefs.set("rememberInputs", v), "Kept on this device only (More menu → Recent inputs). Never for password, encryption, 2FA, JWT, clipboard, snippet, net worth, invoice or resume tools."),
  h("div.row.wrap",
    h("button.btn.ghost.sm", { type: "button", onclick: async () => { await clearRecent(); toast("Recent tools cleared."); } }, "Clear recent tools"),
    h("button.btn.ghost.sm", { type: "button", onclick: async () => {
      if (!(await confirmDialog("Clear tool history?", "Calculator history, other saved results and recent inputs are deleted from this device. Favourites, pins, timers and countdowns stay.", "Clear", true))) return;
      for (const t of TOOLS) { await history.clear(t.id); await inputHistory.clear(t.id); }
      toast("History cleared.");
    } }, "Clear tool history")));

/* --------------------------------------------------------- OS integrations */
// Share target (GET ?text=&url=&title=) → the most relevant tool.
function routeShared(text, url) {
  const s = (text || "").trim();
  if (url && !s.replace(url, "").trim()) return openTool("qr", { text: url });
  if (/^eyJ[\w-]+\.[\w-]+\.[\w-]*$/.test(s)) return openTool("jwt", { text: s });
  if (/^\s*[[{]/.test(s)) { try { JSON.parse(s); return openTool("json", { text: s }); } catch {} }
  if (/^https?:\/\/\S+$/.test(s)) return openTool("qr", { text: s });
  if (/^#?[0-9a-f]{6}$/i.test(s)) return openTool("color", { text: s });
  if (/^\d{9,13}$/.test(s)) return openTool("timestamp", { text: s });
  return openTool("counter", { text: [s, url].filter(Boolean).join("\n") });
}
(function handleShared() {
  const sp = new URLSearchParams(location.search);
  const text = [sp.get("title"), sp.get("text")].filter(Boolean).join("\n"), url = sp.get("url") || "";
  const tool = sp.get("tool");
  if (!text && !url && !tool) return;
  window.history.replaceState(null, "", location.pathname + (location.hash || "#/"));
  if (tool && byId[tool]) return openTool(tool, text || url ? { text: text || url } : undefined);
  routeShared(text, url);
})();
// Files opened with FreeTools (file_handlers): PDFs → PDF pages; images → image converter.
if ("launchQueue" in window) {
  window.launchQueue.setConsumer(async (params) => {
    if (!params.files || !params.files.length) return;
    const files = [];
    for (const fh of params.files) { try { files.push(await fh.getFile()); } catch {} }
    if (!files.length) return;
    if (files.every((f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name))) openTool("pdf", { files });
    else if (files.every((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(f.name))) openTool("image", { files });
    else if (files.every((f) => /\.(csv|tsv|txt)$/i.test(f.name))) openTool("csv", { files });
    else if (files.every((f) => /\.zip$/i.test(f.name))) openTool("zip", { files });
    else if (files.length === 1 && /\.(srt|vtt)$/i.test(files[0].name)) openTool("subtitles", { text: await files[0].text() });
    else openTool("filehash", { files });
  });
}

/* ------------------------------------------------- unexpected tool errors */
// A tool that fails inside a click handler or a promise says so in plain words
// instead of failing silently (the details still go to the console).
let lastErrToast = 0;
function toolError(err) {
  if (document.documentElement.dataset.route !== "tool") return;
  const msg = String((err && (err.message || err.reason)) || err || "");
  if (!msg || /ResizeObserver|service ?worker|AbortError|NotAllowedError|The user aborted|Load failed|Failed to fetch/i.test(msg)) return;
  if (Date.now() - lastErrToast < 4000) return;
  lastErrToast = Date.now();
  toast("Something went wrong: " + msg.slice(0, 140), { id: "tool-error", ms: 5000 });
}
window.addEventListener("unhandledrejection", (e) => toolError(e.reason));
window.addEventListener("error", (e) => { if (e.error) toolError(e.error); });

/* ------------------------------------------------------------------ start */
await initData();
await initServices();
onData(() => { if (document.documentElement.dataset.route === "home") router.render(); });
router.render();
