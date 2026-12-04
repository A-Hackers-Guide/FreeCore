// FreeTools: dozens of everyday utilities that run on your device.
// Entry point: shell, hub (search, favourites, recent, categories), the tool
// page frame and its lifecycle, command palette entries, OS integrations
// (share target, file handlers, shortcuts) and device adaptations.
import { h, shell, makeRouter, boot, shortcut, registerCommand, extraSettings, toast, iconBtn, device, gamepadMap, $, haptic, shareOrCopy, confirmDialog, icon } from "../core/core.js";
import { CATS, TOOLS, byId, catOf, searchTools } from "./registry.js";
import { initData, favs, isFav, toggleFav, moveFav, recent, touchRecent, clearRecent, onData, prefs, history, saved } from "./data.js";
import { initServices, state as svc, addTimer } from "./services.js";
import { ic, toggle } from "./ui.js";
import { parseDuration } from "./lib/datemath.js";

const go = (hash) => { location.hash = hash; };

const { main } = shell({
  app: "tools",
  nav: [
    { href: "#/", label: "All tools", short: "Tools", icon: "apps", tab: true },
    { href: "#/favourites", label: "Favourites", short: "Favourites", icon: "star" },
    "-",
    { label: "Categories" },
    ...CATS.map((c) => ({ href: "#/cat/" + c.id, label: c.name, icon: c.icon })),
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
function hubPage(query = {}, onlyCat = null) {
  const page = h("div.page.hub");
  const results = h("div.hub-body");
  searchBox = h("input.input", { type: "search", placeholder: `Search ${TOOLS.length} tools…`, "aria-label": "Search tools", value: query.q || "", autocomplete: "off",
    oninput: () => render(), onkeydown: (e) => { if (e.key === "Enter") { const first = results.querySelector(".ttile"); if (first) first.click(); } } });
  const cat = onlyCat && CATS.find((c) => c.id === onlyCat);
  page.append(
    h("div.page-head", cat ? h("h1", cat.name) : h("h1", "FreeTools"),
      cat ? null : h("span.muted.small.hub-tag", "Free, private, works offline")),
    h("div.search.hub-search", { html: icon("search") }, searchBox),
    results);
  function render() {
    const q = searchBox.value.trim();
    results.replaceChildren();
    if (q) {
      const found = searchTools(q, onlyCat ? TOOLS.filter((t) => t.cat === onlyCat) : TOOLS);
      results.append(found.length ? tileGrid(found) : h("div.empty", h("h3", "No tool matches"), h("p", `Nothing for "${q}". Try another word, like "convert" or "pdf".`)));
      return;
    }
    if (onlyCat) { results.append(tileGrid(TOOLS.filter((t) => t.cat === onlyCat))); return; }
    if (device.form === "watch") {
      results.append(h("div.section", h("h2", "On your wrist")), tileGrid(TOOLS.filter((t) => t.watch)));
    }
    if (device.form === "tv") {
      results.append(h("div.section", h("h2", "Made for the remote")), tileGrid(TOOLS.filter((t) => t.tv)));
    }
    const f = favs().map((id) => byId[id]).filter(Boolean);
    if (f.length) results.append(h("div.section", h("h2", "Favourites"), h("a.small", { href: "#/favourites" }, "Edit")), tileGrid(f));
    const r = recent().map((x) => byId[x.id]).filter((t) => t && !favs().includes(t.id)).slice(0, 8);
    if (r.length) results.append(h("div.section", h("h2", "Recent"), h("button.small.linkish", { type: "button", onclick: async () => { await clearRecent(); render(); } }, "Clear")),
      h("div.chips.recent", r.map((t) => h("a.chip", { href: "#/" + t.id }, h("span.chip-g", t.glyph), t.name))));
    for (const c of CATS) {
      results.append(h("div.section", h("h2", h("span.cat-dot", { style: { background: c.color } }), c.name), h("a.small", { href: "#/cat/" + c.id }, "Only these")),
        tileGrid(TOOLS.filter((t) => t.cat === c.id)));
    }
    results.append(h("p.muted.small.hub-foot", "Everything runs on this device: files you open are never uploaded. Only the currency converter goes online (for exchange rates)."));
  }
  render();
  if (!device.touch && device.form !== "tv") setTimeout(() => searchBox && searchBox.focus({ preventScroll: true }), 50);
  return page;
}

function favouritesPage() {
  const page = h("div.page.hub");
  const body = h("div");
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
  page.append(h("div.page-head", h("h1", "Favourites")), body);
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
    history: { list: () => history.list(t.id), add: (e, max) => history.add(t.id, e, max), clear: () => history.clear(t.id) },
    saved,
    open: openTool,
  };
  // Kept briefly: the first render after a share / file launch may happen twice.
  if (ctx.input) setTimeout(() => { if (handoff.get(t.id) === ctx.input) handoff.delete(t.id); }, 1500);
  return ctx;
}

async function toolPage(id) {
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
        iconBtn("share", "Share this tool", () => shareOrCopy({ title: t.name + " - FreeTools", text: t.desc, url: location.origin + location.pathname + "#/" + id }))),
      how, body));
  try {
    const mod = await import(`./tools/${t.mod}.js`);
    const fn = mod[t.id];
    if (!fn) throw new Error("This tool is missing.");
    const node = await fn(makeCtx(t));
    body.replaceChildren(node);
  } catch (e) {
    console.error(e);
    body.replaceChildren(h("div.empty", h("h3", "This tool couldn't start"), h("p", String(e.message || e)), h("button.btn", { type: "button", onclick: () => location.reload() }, "Reload")));
  }
  return page;
}

/* ------------------------------------------------------------------ routes */
const router = makeRouter(main, { notFound: () => h("div.page", h("div.empty", h("h3", "No such tool"), h("a.btn.primary", { href: "#/" }, "All tools"))) });
router
  .add("/", (p, q) => hubPage(q))
  .add("/favourites", () => favouritesPage())
  .add("/cat/:cat", (p, q) => hubPage(q, p.cat))
  .add("/:id", async (p) => (await toolPage(p.id)) || h("div.page", h("div.empty", h("h3", "No such tool"), h("p", `There's no tool called "${p.id}".`), h("a.btn.primary", { href: "#/" }, "All tools"))));
let inAppNav = 0;
router.onChange((path) => {
  inAppNav++;
  runCleanups();
  const id = path.split("/")[1] || "home";
  document.documentElement.dataset.route = byId[id] ? "tool" : id;
  if (!byId[id]) document.title = "FreeTools";
});

/* --------------------------------------------------------------- commands */
for (const t of TOOLS) {
  registerCommand({ id: "tool:" + t.id, label: t.name, hint: t.desc, icon: catOf(t).icon, keywords: t.keywords.split(" ").concat(["tool", catOf(t).name.toLowerCase()]), run: () => go("#/" + t.id) });
}
registerCommand({ id: "tools:search", label: "Search tools", icon: "search", keywords: ["find"], run: () => focusSearch() });
registerCommand({ id: "tools:favs", label: "Favourite tools", icon: "star", run: () => go("#/favourites") });
registerCommand({ id: "tools:timer", label: "Start a timer…", hint: "Type a length after it, e.g. 'timer 10' or '1h 30m'", icon: "timer", keywords: ["countdown", "kitchen"],
  run: (q) => {
    const ms = parseDuration(String(q || "").replace(/^.*?timer\s*/i, "")) || 0;
    if (ms > 0) { addTimer({ name: "Timer", dur: ms }); toast("Timer started"); }
    go("#/timers");
  } });
for (const m of [1, 3, 5, 10, 15, 25, 30, 60]) registerCommand({ id: "tools:timer" + m, label: `${m}-minute timer`, icon: "timer", keywords: ["timer", "countdown", String(m)], run: () => { addTimer({ name: `${m} min`, dur: m * 60000 }); go("#/timers"); } });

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
  h("div.row.wrap",
    h("button.btn.ghost.sm", { type: "button", onclick: async () => { await clearRecent(); toast("Recent tools cleared."); } }, "Clear recent tools"),
    h("button.btn.ghost.sm", { type: "button", onclick: async () => {
      if (!(await confirmDialog("Clear tool history?", "Calculator history and other saved results are deleted from this device. Favourites, timers and countdowns stay.", "Clear", true))) return;
      for (const t of TOOLS) await history.clear(t.id);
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
    else openTool("filehash", { files });
  });
}

/* ------------------------------------------------------------------ start */
await initData();
await initServices();
onData(() => { if (document.documentElement.dataset.route === "home") router.render(); });
router.render();
