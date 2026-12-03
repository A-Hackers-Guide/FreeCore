// The Free apps registry. Plain data, no side effects, so it can be imported
// both by core.js (inside the apps) and by launcher.js (on any other site).
// `path` is relative to the site root, so links work on GitHub Pages and on the
// local dev server (tools/serve.mjs mirrors the layout).
export const ORIGIN = "https://a-hackers-guide.github.io";

export const APPS = [
  { id: "hub", name: "FreeCore", path: "/FreeCore/", color: "#2f6fed", icon: "apps", desc: "Every Free app in one place." },
  { id: "messenger", name: "FreeMessenger", path: "/FreeMessenger/", color: "#2f6fed", icon: "chat", desc: "Free texting, voice and video calls. Your username works like a phone number." },
  { id: "music", name: "FreeMusic", path: "/FreeCore/FreeMusic/", color: "#e0405e", icon: "music", desc: "Live radio from 50,000 stations, free legal music, your own library, lyrics and an equalizer." },
  { id: "maps", name: "FreeMaps", path: "/FreeCore/FreeMaps/", color: "#1f9d6b", icon: "navigation", desc: "Maps, search and voice turn-by-turn GPS for driving, cycling and walking. No account, no tracking." },
  { id: "video", name: "FreeVideo", path: "/FreeCore/FreeVideo/", color: "#7a4dff", icon: "movie", desc: "Classic films, NASA, your own videos and your own media server, with subtitles and resume." },
];
