// The Free apps registry. Plain data, no side effects, so it can be imported
// both by core.js (inside the apps) and by launcher.js (on any other site).
// `path` is relative to the site root, so links work on GitHub Pages and on the
// local dev server (tools/serve.mjs mirrors the layout).
export const ORIGIN = "https://a-hackers-guide.github.io";

// `soon: true` marks an app that is still being built (shown with a "Being built" badge on the hub).
export const ALL_APPS = [
  { id: "hub", name: "FreeCore", path: "/FreeCore/", color: "#2f6fed", icon: "apps", desc: "Every Free app in one place." },
  { id: "messenger", name: "FreeMessenger", path: "/FreeMessenger/", color: "#2f6fed", icon: "chat", desc: "Free texting, voice and video calls. Your username works like a phone number." },
  { id: "music", name: "FreeMusic", path: "/FreeCore/FreeMusic/", color: "#e0405e", icon: "music", desc: "Live radio from 50,000 stations, free legal music, your own library, lyrics and an equalizer." },
  { id: "maps", name: "FreeMaps", path: "/FreeCore/FreeMaps/", color: "#1f9d6b", icon: "navigation", desc: "Maps, search and voice turn-by-turn GPS for driving, cycling and walking. No account, no tracking." },
  { id: "video", name: "FreeVideo", path: "/FreeCore/FreeVideo/", color: "#7a4dff", icon: "movie", desc: "Classic films, NASA, your own videos and your own media server, with subtitles and resume." },
  { id: "weather", name: "FreeWeather", path: "/FreeCore/FreeWeather/", color: "#0b8fd6", icon: "cloud", desc: "Forecasts, rain radar, air quality, pollen, UV and severe-weather alerts for anywhere. No ads, no tracking." },
  { id: "books", name: "FreeBooks", path: "/FreeCore/FreeBooks/", color: "#a4652a", icon: "book", desc: "70,000+ free classic ebooks and your own EPUBs, with a beautiful reader, read-aloud and highlights." },
  { id: "notes", name: "FreeNotes", path: "/FreeCore/FreeNotes/", color: "#e08a00", icon: "note", desc: "Notes, to-dos, checklists and a calendar that stay on your device. Markdown, tags, reminders, offline." },
  { id: "photos", name: "FreePhotos", path: "/FreeCore/FreePhotos/", color: "#c026d3", icon: "photo", desc: "Your photo gallery and a full editor: crop, filters, adjustments, collages, albums and slideshows." },
  { id: "games", name: "FreeGames", path: "/FreeCore/FreeGames/", color: "#e5484d", icon: "gamepad", desc: "Original arcade, puzzle and board games for one or two players. Touch, keyboard and controller." },
  { id: "math", soon: true, name: "FreeArithmetic", path: "/FreeCore/FreeArithmetic/", color: "#65a30d", icon: "calc", desc: "Every school subject for every grade, Pre-K to college: maths, science, English, history, languages and more, with lessons, simulations, practice, tests and games. Progress stays in your browser." },
  { id: "tools", name: "FreeTools", path: "/FreeCore/FreeTools/", color: "#5b6b7f", icon: "build", desc: "Calculator, unit and currency converter, timers, QR codes, PDF and image tools, and dozens more utilities." },
];
export const APPS = ALL_APPS;
