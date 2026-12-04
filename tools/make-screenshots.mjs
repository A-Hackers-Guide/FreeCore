// Captures store-style screenshots of each app (wide desktop + narrow phone)
// with headless Edge/Chrome, for the manifest's "screenshots" (Android and
// desktop browsers show them in a richer install dialog).
// Needs the dev server: node tools/serve.mjs   then: node tools/make-screenshots.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const base = process.env.BASE || "http://localhost:8420/FreeCore/";
const browser = [process.env.CHROME, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean).find((b) => existsSync(b));
if (!browser) { console.error("No Edge/Chrome found; set CHROME=path"); process.exit(1); }

// [folder, route, label]
const shots = [
  [".", "", "Every Free app in one place"],
  ["FreeMusic", "#/", "Radio, free music and your library"],
  ["FreeMaps", "#/", "Maps, search and turn-by-turn GPS"],
  ["FreeVideo", "#/", "Free films, NASA and your own videos"],
  ["FreeWeather", "#/", "Forecasts, rain radar and air quality"],
  ["FreeBooks", "#/", "Free classic ebooks and a great reader"],
  ["FreeNotes", "#/", "Notes, tasks and calendar, on your device"],
  ["FreePhotos", "#/", "Your photos and a full editor"],
  ["FreeGames", "#/", "Original games for everyone"],
  ["FreeTools", "#/", "Dozens of everyday tools"],
  ["FreeArithmetic", "#/", "Every maths topic, every grade"],
];
// Only folders that exist (new apps may not be built yet).
const sizes = [["wide", 1280, 800], ["narrow", 412, 915]];
// A throwaway profile per capture, so a running Edge/Chrome (or the previous
// capture still shutting down) doesn't swallow the job.
const profiles = [];

for (const [dir, route, label] of shots.filter(([d]) => existsSync(join(root, d, "manifest.webmanifest")))) {
  const outDir = join(root, dir, "screenshots");
  mkdirSync(outDir, { recursive: true });
  const url = base + (dir === "." ? "" : dir + "/") + route;
  const list = [];
  for (const [form, w, hgt] of sizes) {
    const out = join(outDir, `${form}.png`);
    if (existsSync(out)) unlinkSync(out);
    const profile = mkdtempSync(join(tmpdir(), "fcshots-")); profiles.push(profile);
    execFileSync(browser, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--disable-extensions", `--user-data-dir=${profile}`,
      `--window-size=${w},${hgt}`, "--virtual-time-budget=9000", `--screenshot=${out}`, url], { stdio: "ignore", timeout: 90000 });
    // Edge's launcher can return before the real browser writes the file: wait for it.
    for (let i = 0; i < 120 && !existsSync(out); i++) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
    console.log(existsSync(out) ? "wrote" : "FAILED", out);
    if (existsSync(out)) list.push({ src: `screenshots/${form}.png`, sizes: `${w}x${hgt}`, type: "image/png", form_factor: form, label });
  }
  const mf = join(root, dir, "manifest.webmanifest");
  const m = JSON.parse(readFileSync(mf, "utf8"));
  if (!list.length) continue; // never point the manifest at missing files
  m.screenshots = list;
  writeFileSync(mf, JSON.stringify(m, null, 2) + "\n");
}
for (const p of profiles) { try { rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }); } catch {} } // Edge may still hold one briefly
