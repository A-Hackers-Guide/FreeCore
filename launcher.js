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
  ];
  let apps = null;
  const loadApps = async () => {
    if (apps) return apps;
    try { apps = (await new Function("u", "return import(u)")(new URL("core/apps.js", BASE).href)).APPS; } catch (e) { apps = FALLBACK; }
    return apps;
  };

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
    .foot { display: flex; justify-content: space-between; gap: 8px; padding: 8px 8px 2px; font-size: 12px; opacity: .7; }
    .foot a, .foot button { color: inherit; background: none; border: 0; padding: 0; font: inherit; cursor: pointer; text-decoration: underline; }
    @media (prefers-color-scheme: dark) { .panel { background: #1d2028; color: #eceef3; } }
    @media (prefers-reduced-motion: reduce) { .fab, .panel.open { transition: none; animation: none; } }
    ${noButton ? ".fab { display: none; }" : ""}
    @media print { :host { display: none !important; } }
  </style>
  <div class="panel" role="dialog" aria-label="Free apps"><div class="head">Free apps<button class="x" type="button" aria-label="Close">${svg("close")}</button></div><div class="list"></div>
  <div class="foot"><a href="https://a-hackers-guide.github.io/" target="_top">More from A Hacker's Guide</a>${noButton ? "" : '<button type="button" class="hide" title="Alt+Shift+F shows it again">Hide button</button>'}</div></div>
  <button class="fab" type="button" aria-label="Free apps" title="Free apps" aria-expanded="false">${svg("apps")}</button>`;

  const fab = root.querySelector(".fab"), panel = root.querySelector(".panel"), list = root.querySelector(".list");
  const origin = location.hostname.endsWith("github.io") ? "" : "https://a-hackers-guide.github.io";
  const render = (items) => {
    list.innerHTML = items.map((a) => `<a class="app${a.id === here ? " here" : ""}" href="${esc(origin + a.path)}" target="_top">
      <span class="ic" style="background:${esc(a.color)}">${svg(a.icon)}</span><span><div class="t">${esc(a.name)}</div><div class="d">${esc(a.desc)}</div></span></a>`).join("");
  };
  const open = async (on) => {
    if (on === undefined) on = !panel.classList.contains("open");
    if (on) { render(await loadApps()); }
    panel.classList.toggle("open", on);
    fab.setAttribute("aria-expanded", String(on));
    if (on) (list.querySelector("a") || fab).focus({ preventScroll: true });
  };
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
