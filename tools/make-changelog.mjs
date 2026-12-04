// Builds changelog.json (the hub's "Changes in each app" page, #/changelog)
// from the git log subjects. Run after committing a round:
//   node tools/make-changelog.mjs [count=200]
// Each entry: { app (registry id), date (YYYY-MM-DD), round, text }.
// Subjects are rewritten for the UI: the "FreeX round N:" prefix becomes
// fields, and names of other products are replaced with plain descriptions.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ALL_APPS } from "../core/apps.js";

const root = fileURLToPath(new URL("..", import.meta.url));

// Other products' names -> neutral wording (UI text must not carry brands).
export const PLAIN = [
  [/\bLetterboxd-style\s*/gi, ""], [/\bCalibre-style\s*/gi, ""], [/\bDay One-style\s*/gi, ""], [/\bKindle clippings\b/gi, "e-reader clippings"],
  [/\bKindle\b/gi, "e-reader"], [/\bTakeout\b/g, "exported"], [/\bAutoEQ\b/g, "headphone EQ"], [/\bListenBrainz\b/g, "listen-history service"],
  [/\bJellyfin\b/gi, "media server"], [/\bWikipedia\b/g, "encyclopedia"], [/\bWikimedia Commons\b/g, "public media archive"], [/\bWikisource\b/g, "free library texts"],
  [/\bWiktionary\b/g, "dictionary"], [/\bProject Gutenberg\b/g, "free classics"], [/\bGutenberg\b/g, "free classics"], [/\bLibriVox\b/g, "free audiobooks"],
  [/\bPeerTube\b/g, "open video networks"], [/\bLibrary of Congress\b/g, "national library archive"], [/\bNASA\b/g, "space agency"], [/\bOpenStreetMap\b/g, "open map"],
  [/\bRainViewer\b/g, "radar"], [/\bOpen-Meteo\b/g, "forecast"], [/\bInternet Archive\b/g, "public archive"], [/\bGBFS\b/g, "open bike-share feeds"],
  [/\bMediaRecorder\b/g, "recorder"], [/\bHLS\b/g, "streaming"], [/\biOS\b/g, "iPhone"], [/\bPiP\b/g, "picture-in-picture"],
];
export const plainText = (s) => PLAIN.reduce((t, [re, to]) => t.replace(re, to), s).replace(/\s{2,}/g, " ").replace(/\(\s*\)/g, "").trim();

const byName = new Map(ALL_APPS.filter((a) => a.id !== "hub").map((a) => [a.name.toLowerCase(), a.id]));
// "FreeMaps round 7: ..." / "FreeTools r2: ..." / "Hub ..." / "core: ..." -> { app, round, text }
export function parseSubject(subject) {
  let s = subject.trim();
  if (/^(merge|revert)\b/i.test(s)) return null;
  let app = "hub", round = null;
  const m = s.match(/^(Free[A-Za-z]+)\b\s*(?:(?:round|r)\s*(\d+))?\s*(?:\(([^)]*)\))?\s*:?\s*/i);
  if (m && byName.has(m[1].toLowerCase())) {
    app = byName.get(m[1].toLowerCase());
    round = m[2] ? +m[2] : null;
    s = s.slice(m[0].length);
    if (m[3]) s = `${m[3][0].toUpperCase()}${m[3].slice(1)}: ${s}`;
  } else {
    s = s.replace(/^(hub|core|suite)\s*:\s*/i, (x) => (/^core/i.test(x) ? "Shared core: " : ""));
  }
  s = s.replace(/^new app\s*-\s*/i, "New app: ");
  const text = plainText(s);
  if (!text) return null;
  return { app, round, text: text[0].toUpperCase() + text.slice(1) };
}

function main() {
  const n = Math.max(1, +process.argv[2] || 200);
  const log = execFileSync("git", ["-C", root, "log", `-${n}`, "--no-merges", "--date=short", "--format=%ad%x09%s"], { encoding: "utf8" });
  const entries = log.split("\n").filter(Boolean).map((line) => {
    const [date, ...rest] = line.split("\t");
    const e = parseSubject(rest.join("\t"));
    return e && { app: e.app, date, round: e.round, text: e.text };
  }).filter(Boolean);
  const out = { generated: new Date().toISOString().slice(0, 10), entries };
  writeFileSync(new URL("../changelog.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
  console.log(`changelog.json: ${entries.length} entries`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
