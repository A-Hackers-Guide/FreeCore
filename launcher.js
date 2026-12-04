/*
 * FreeCore launcher: a small "Free apps" button for any site.
 *
 *   <script src="https://a-hackers-guide.github.io/FreeCore/launcher.js" defer></script>
 *
 * Optional attributes on the script tag:
 *   data-position="bottom-left" | "bottom-right" | "top-left" | "top-right"   (default bottom-left)
 *   data-here="messenger"   marks the current app in the list
 *   data-button="none"      no floating button; open it from your own UI with FreeCoreLauncher.open()
 *
 * Self-contained: Shadow DOM (no CSS leaks either way), no globals except
 * window.FreeCoreLauncher, nothing loaded until the panel is opened.
 * Hidden on a site with the panel's "Hide" link; Alt+Shift+F brings it back.
 *
 * Keyboard: Alt+Shift+F opens it; type to filter apps (and jump straight to an
 * app's screens, e.g. "radar"); ↑/↓, Home/End move; Enter opens; Esc closes.
 * Recently used apps (shared with the FreeCore hub, localStorage
 * "freecore.recentApps") are listed first.
 */
(() => {
  if (window.FreeCoreLauncher || window.top !== window) return;
  const me = document.currentScript;
  const BASE = new URL(".", (me && me.src) || "https://a-hackers-guide.github.io/FreeCore/launcher.js");
  const pos = (me && me.dataset.position) || "bottom-left";
  const here = me && me.dataset.here;
  const noButton = !!me && me.dataset.button === "none"; // host page opens it from its own menu via FreeCoreLauncher.open()
  // Every A-Hackers-Guide site shares one origin, so remember "hidden" per site (first path segment).
  const KEY = "freecore.launcher.hidden:" + (location.pathname.split("/")[1] || "/");
  const store = { get: () => { try { return localStorage.getItem(KEY) === "1"; } catch (e) { return false; } },
                  set: (v) => { try { v ? localStorage.setItem(KEY, "1") : localStorage.removeItem(KEY); } catch (e) {} } };

  const P = {
    apps: "M4 8h4V4H4v4zm6 12h4v-4h-4v4zm-6 0h4v-4H4v4zm0-6h4v-4H4v4zm6 0h4v-4h-4v4zm6-10v4h4V4h-4zm-6 4h4V4h-4v4zm6 6h4v-4h-4v4zm0 6h4v-4h-4v4z",
    close: "M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
    chat: "M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z",
    music: "M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z",
    navigation: "M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z",
    cloud: "M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z",
    book: "M21 5c-1.11-.35-2.33-.5-3.5-.5-1.95 0-4.05.4-5.5 1.5-1.45-1.1-3.55-1.5-5.5-1.5S2.45 4.9 1 6v14.65c0 .25.25.5.5.5.1 0 .15-.05.25-.05C3.1 20.45 5.05 20 6.5 20c1.95 0 4.05.4 5.5 1.5 1.35-.85 3.8-1.5 5.5-1.5 1.65 0 3.35.3 4.75 1.05.1.05.15.05.25.05.25 0 .5-.25.5-.5V6c-.6-.45-1.25-.75-2-1zm0 13.5c-1.1-.35-2.3-.5-3.5-.5-1.7 0-4.15.65-5.5 1.5V8c1.35-.85 3.8-1.5 5.5-1.5 1.2 0 2.4.15 3.5.5v11.5z",
    note: "M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z",
    photo: "M22 16V4c0-1.1-.9-2-2-2H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2zm-11-4l2.03 2.71L16 11l4 5H8l3-4zM2 6v14c0 1.1.9 2 2 2h14v-2H4V6H2z",
    gamepad: "M21.58 16.09l-1.09-7.66C20.21 6.46 18.52 5 16.53 5H7.47C5.48 5 3.79 6.46 3.51 8.43l-1.09 7.66C2.2 17.63 3.39 19 4.94 19c.68 0 1.32-.27 1.8-.75L9 16h6l2.25 2.25c.48.48 1.13.75 1.8.75 1.56 0 2.75-1.37 2.53-2.91zM11 11H9v2H8v-2H6v-1h2V8h1v2h2v1zm4-1c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm2 3c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1z",
    calc: "M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5.97 4.06L14.09 6l1.41 1.41L16.91 6l1.06 1.06-1.41 1.41 1.41 1.41-1.06 1.06-1.41-1.4-1.41 1.41-1.06-1.06 1.41-1.41-1.41-1.42zm-6.78.66h5v1.5h-5v-1.5zM11.5 16h-2v2H8v-2H6v-1.5h2v-2h1.5v2h2V16zm6.5 1.25h-5v-1.5h5v1.5zm0-2.5h-5v-1.5h5v1.5z",
    build: "M22.7 19l-9.1-9.1c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z",
    movie: "M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4h-4z",
  };
  const svg = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n] || P.apps}"/></svg>`;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // Fallback if apps.js can't be fetched (offline on a foreign site, CSP, ...).
  const FALLBACK = [
    { id: "hub", name: "FreeCore", path: "/FreeCore/", color: "#2f6fed", icon: "apps", desc: "Every Free app in one place." },
    { id: "messenger", name: "FreeMessenger", path: "/FreeMessenger/", color: "#2f6fed", icon: "chat", desc: "Free texting, voice and video calls." },
    { id: "music", name: "FreeMusic", path: "/FreeCore/FreeMusic/", color: "#e0405e", icon: "music", desc: "Radio, free music, your library." },
    { id: "maps", name: "FreeMaps", path: "/FreeCore/FreeMaps/", color: "#1f9d6b", icon: "navigation", desc: "Maps and voice GPS." },
    { id: "video", name: "FreeVideo", path: "/FreeCore/FreeVideo/", color: "#7a4dff", icon: "movie", desc: "Films, NASA, your videos." },
    { id: "weather", name: "FreeWeather", path: "/FreeCore/FreeWeather/", color: "#0b8fd6", icon: "cloud", desc: "Forecasts, radar and alerts." },
    { id: "books", name: "FreeBooks", path: "/FreeCore/FreeBooks/", color: "#a4652a", icon: "book", desc: "Free ebooks and a great reader." },
    { id: "notes", name: "FreeNotes", path: "/FreeCore/FreeNotes/", color: "#e08a00", icon: "note", desc: "Notes, to-dos and a calendar." },
    { id: "photos", name: "FreePhotos", path: "/FreeCore/FreePhotos/", color: "#c026d3", icon: "photo", desc: "Your photos and a full editor." },
    { id: "games", name: "FreeGames", path: "/FreeCore/FreeGames/", color: "#e5484d", icon: "gamepad", desc: "Original games for everyone." },
    { id: "math", name: "FreeArithmetic", path: "/FreeCore/FreeArithmetic/", color: "#65a30d", icon: "calc", desc: "Every school subject, every grade." },
    { id: "tools", name: "FreeTools", path: "/FreeCore/FreeTools/", color: "#5b6b7f", icon: "build", desc: "Calculator, converters and more." },
  ];

  // Pages with a Content-Security-Policy forbid eval, so use the built-in list there.
  const evalOK = !document.querySelector('meta[http-equiv="Content-Security-Policy" i]');
  const dynImport = (u) => (evalOK ? new Function("u", "return import(u)")(u) : Promise.reject(new Error("csp")));
  let apps = null;
  const loadApps = async () => {
    if (apps) return apps;
    try { apps = (await dynImport(new URL("core/apps.js", BASE).href)).APPS; } catch (e) { apps = FALLBACK; }
    return apps;
  };
  let links = null;
  const loadLinks = async () => {
    if (links) return links;
    try { links = (await dynImport(new URL("core/links.js", BASE).href)).LINKS || []; } catch (e) { links = []; }
    return links;
  };
  const RECENT = "freecore.recentApps";
  const recent = () => { try { const v = JSON.parse(localStorage.getItem(RECENT) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const markRecent = (id) => { if (!id || id === "hub") return; try { localStorage.setItem(RECENT, JSON.stringify([id].concat(recent().filter((x) => x !== id)).slice(0, 8))); } catch (e) {} };
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  const v = pos.split("-");
  const host = document.createElement("freecore-launcher");
  host.style.cssText = "all:initial;position:fixed;z-index:2147483000;" + `${v[0] === "top" ? "top" : "bottom"}:max(14px,env(safe-area-inset-${v[0] === "top" ? "top" : "bottom"}));${v[1] === "right" ? "right" : "left"}:14px;`;
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>
    * { box-sizing: border-box; }
    .panel, .fab { color-scheme: light dark; font: 14px/1.35 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; text-align: left; letter-spacing: normal; }
    svg { width: 22px; height: 22px; fill: currentColor; display: block; }
    .fab { width: 40px; height: 40px; border-radius: 50%; border: 0; cursor: pointer; display: grid; place-items: center;
      background: #2f6fed; color: #fff; box-shadow: 0 3px 12px rgba(0,0,0,.3); opacity: .72; transition: opacity .15s, transform .15s; padding: 0; }
    .fab:hover, .fab:focus-visible, .fab[aria-expanded="true"] { opacity: 1; transform: scale(1.06); }
    .fab:focus-visible { outline: 3px solid #9bb8ff; outline-offset: 2px; }
    .panel { position: absolute; ${v[0] === "top" ? "top" : "bottom"}: 50px; ${v[1] === "right" ? "right" : "left"}: 0; width: min(320px, calc(100vw - 28px));
      background: #fff; color: #15171c; border-radius: 16px; box-shadow: 0 12px 40px rgba(0,0,0,.35); padding: 10px; display: none; }
    .panel.open { display: block; animation: pop .14s ease-out; }
    @keyframes pop { from { opacity: 0; transform: translateY(${v[0] === "top" ? "-" : ""}6px) scale(.98); } }
    .head { display: flex; align-items: center; justify-content: space-between; padding: 2px 4px 8px 8px; font-weight: 650; font-size: 15px; }
    .x { background: none; border: 0; color: inherit; cursor: pointer; border-radius: 50%; width: 32px; height: 32px; display: grid; place-items: center; opacity: .7; }
    .x:hover { opacity: 1; background: rgba(127,127,127,.15); }
    .x svg { width: 18px; height: 18px; }
    a.app { display: flex; gap: 12px; align-items: center; padding: 8px; border-radius: 12px; color: inherit; text-decoration: none; }
    a.app:hover, a.app:focus-visible { background: rgba(127,127,127,.13); outline: none; }
    a.app.here { background: rgba(47,111,237,.12); }
    .ic { flex: none; width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; color: #fff; }
    .t { font-weight: 600; }
    .d { font-size: 12.5px; opacity: .68; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .q { width: 100%; margin: 0 0 6px; padding: 9px 12px; border-radius: 10px; border: 1px solid rgba(127,127,127,.35); background: transparent; color: inherit; font: inherit; outline: none; }
    .q:focus { border-color: #2f6fed; box-shadow: 0 0 0 3px rgba(47,111,237,.25); }
    .list { max-height: min(62vh, 560px); overflow: auto; overscroll-behavior: contain; }
    .lbl { font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; opacity: .6; padding: 8px 8px 2px; }
    a.app.sm { padding: 6px 8px; }
    a.app.sm .ic { width: 30px; height: 30px; border-radius: 9px; }
    a.app.sm .ic svg { width: 18px; height: 18px; }
    a.app.sel { background: rgba(127,127,127,.13); }
    .none { padding: 12px 8px; opacity: .7; }
    .foot { display: flex; justify-content: space-between; gap: 8px; padding: 8px 8px 2px; font-size: 12px; opacity: .7; }
    .foot a, .foot button { color: inherit; background: none; border: 0; padding: 0; font: inherit; cursor: pointer; text-decoration: underline; }
    @media (prefers-color-scheme: dark) { .panel { background: #1d2028; color: #eceef3; } }
    @media (prefers-reduced-motion: reduce) { .fab, .panel.open { transition: none; animation: none; } }
    ${noButton ? ".fab { display: none; }" : ""}
    @media print { :host { display: none !important; } }
  </style>
  <div class="panel" role="dialog" aria-label="Free apps"><div class="head">Free apps<button class="x" type="button" aria-label="Close">${svg("close")}</button></div><input class="q" type="search" placeholder="Search Free apps…" aria-label="Search Free apps and their screens" autocomplete="off" spellcheck="false"><div class="list" role="list"></div>
  <div class="foot"><a href="https://a-hackers-guide.github.io/" target="_top">More from A Hacker's Guide</a>${noButton ? "" : '<button type="button" class="hide" title="Alt+Shift+F shows it again">Hide button</button>'}</div></div>
  <button class="fab" type="button" aria-label="Free apps" title="Free apps" aria-expanded="false">${svg("apps")}</button>`;

  const fab = root.querySelector(".fab"), panel = root.querySelector(".panel"), list = root.querySelector(".list"), q = root.querySelector(".q");
  const origin = location.hostname.endsWith("github.io") ? "" : "https://a-hackers-guide.github.io";
  // On the suite's own origin, mark the app we're in even without data-here.
  const hereId = (items) => here || (origin ? null : ((items.filter((a) => location.pathname.startsWith(a.path)).sort((x, y) => y.path.length - x.path.length)[0]) || {}).id);
  const row = (a, cur, href, title, sub, small) => `<a class="app${a.id === cur ? " here" : ""}${small ? " sm" : ""}" role="listitem" href="${esc(href)}" target="_top" data-id="${esc(a.id)}"${a.id === cur ? ' aria-current="page"' : ""}>
      <span class="ic" style="background:${esc(a.color)}">${svg(a.icon)}</span><span><div class="t">${esc(title)}</div>${sub ? `<div class="d">${esc(sub)}</div>` : ""}</span></a>`;
  const render = (items) => {
    const cur = hereId(items);
    const text = norm(q.value.trim());
    if (text) {
      const words = text.split(/\s+/);
      const hit = (hay) => words.every((w) => norm(hay).includes(w));
      const appsHit = items.filter((a) => hit(a.name + " " + a.desc));
      const byId = {}; items.forEach((a) => { byId[a.id] = a; });
      const linkHit = (links || []).filter(([id, , label, kw]) => byId[id] && hit(label + " " + byId[id].name + " " + (kw || ""))).slice(0, 8);
      list.innerHTML = (appsHit.map((a) => row(a, cur, origin + a.path, a.name, a.desc)).join("") +
        (linkHit.length ? `<div class="lbl">Jump to</div>` + linkHit.map(([id, hash, label]) => row(byId[id], null, origin + byId[id].path + hash, label, "in " + byId[id].name, true)).join("") : "")) ||
        `<div class="none">No Free app matches that.</div>`;
    } else {
      const rec = recent().filter((id) => id !== cur).map((id) => items.find((a) => a.id === id)).filter(Boolean).slice(0, 3);
      list.innerHTML = (rec.length ? `<div class="lbl">Recent</div>` + rec.map((a) => row(a, cur, origin + a.path, a.name, "", true)).join("") + `<div class="lbl">All Free apps</div>` : "") +
        items.map((a) => row(a, cur, origin + a.path, a.name, a.desc)).join("");
    }
  };
  const links_ = () => list.querySelectorAll("a.app");
  const open = async (on) => {
    if (on === undefined) on = !panel.classList.contains("open");
    if (on) { q.value = ""; render(await loadApps()); }
    panel.classList.toggle("open", on);
    fab.setAttribute("aria-expanded", String(on));
    // Phones: don't pop up the on-screen keyboard; focus the first app instead.
    const coarse = window.matchMedia && matchMedia("(pointer: coarse)").matches;
    if (on) ((coarse ? list.querySelector("a") : q) || fab).focus({ preventScroll: true });
  };
  q.addEventListener("input", async () => { const items = await loadApps(); if (q.value.trim()) await loadLinks(); render(items); });
  list.addEventListener("click", (e) => { const a = e.target.closest && e.target.closest("a.app"); if (a) markRecent(a.dataset.id); });
  // Arrow keys move through the list; Enter in the search box opens the first match.
  root.addEventListener("keydown", (e) => {
    const items = Array.from(links_());
    if (!panel.classList.contains("open") || !items.length) return;
    const at = items.indexOf(root.activeElement);
    let to = -1;
    if (e.key === "ArrowDown") to = at < 0 ? 0 : Math.min(items.length - 1, at + 1);
    else if (e.key === "ArrowUp") { if (at <= 0) { e.preventDefault(); q.focus(); return; } to = at - 1; }
    else if (e.key === "Home" && at >= 0) to = 0;
    else if (e.key === "End" && at >= 0) to = items.length - 1;
    else if (e.key === "Enter" && root.activeElement === q) { e.preventDefault(); markRecent(items[0].dataset.id); items[0].click(); return; }
    else if (at >= 0 && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { q.focus(); return; } // typing on a row goes to the search box
    if (to >= 0) { e.preventDefault(); items[to].focus(); }
  });
  fab.addEventListener("click", () => open());
  root.querySelector(".x").addEventListener("click", () => { open(false); fab.focus(); });
  if (!noButton) root.querySelector(".hide").addEventListener("click", () => { store.set(true); open(false); host.remove(); });
  root.addEventListener("keydown", (e) => { if (e.key === "Escape") { open(false); fab.focus(); } });
  document.addEventListener("pointerdown", (e) => { if (panel.classList.contains("open") && !e.composedPath().includes(host)) open(false); }, true);
  document.addEventListener("keydown", (e) => {
    if (e.altKey && e.shiftKey && (e.key === "F" || e.key === "f" || e.code === "KeyF")) {
      e.preventDefault();
      if (!host.isConnected) { store.set(false); mount(); }
      open();
    }
  });
  // Stay out of the way in fullscreen (games, video players, emulators).
  document.addEventListener("fullscreenchange", () => { host.style.display = document.fullscreenElement ? "none" : ""; });

  const mount = () => (document.body || document.documentElement).appendChild(host);
  window.FreeCoreLauncher = { open: () => { if (!host.isConnected) mount(); open(true); }, close: () => open(false), show: () => { store.set(false); mount(); } };
  // Single-page sites (MkDocs instant navigation, SPAs) may replace <body>'s
  // children; put the launcher back unless the user hid it.
  const keepAlive = () => new MutationObserver(() => {
    if (!host.isConnected && (noButton || !store.get())) mount();
  }).observe(document.documentElement, { childList: true, subtree: true });
  const start = () => { if (noButton || !store.get()) mount(); keepAlive(); };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start, { once: true });
})();
