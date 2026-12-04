// Renders each app's icon.svg to icon-192.png / icon-512.png with headless
// Edge or Chrome (no npm dependencies). Usage: node tools/make-icons.mjs
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { join, resolve, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const browsers = [
  process.env.CHROME,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);
const browser = browsers.find((b) => existsSync(b));
if (!browser) { console.error("No Edge/Chrome found; set CHROME=path"); process.exit(1); }

const dirs = [".", "FreeMusic", "FreeMaps", "FreeVideo", "FreeWeather", "FreeBooks", "FreeNotes", "FreePhotos", "FreeGames", "FreeTools", "FreeArithmetic"].concat(process.argv.slice(2));
const tmp = mkdtempSync(join(tmpdir(), "fcicons-"));
for (const d of [...new Set(dirs)]) {
  const svgPath = join(root, d, "icon.svg");
  if (!existsSync(svgPath)) { console.log("skip (no icon.svg):", d); continue; }
  const svg = readFileSync(svgPath, "utf8");
  for (const size of [192, 512]) {
    const html = join(tmp, `i${size}.html`);
    writeFileSync(html, `<!doctype html><html><body style="margin:0;background:transparent"><img src="${pathToFileURL(svgPath)}" width="${size}" height="${size}" style="display:block"></body></html>`);
    const out = join(root, d, `icon-${size}.png`);
    // Fresh profile per render (Edge hands off to an already-running instance otherwise)
    // and wait for the file: the Edge launcher can exit before the screenshot is written.
    const before = existsSync(out) ? statSync(out).mtimeMs : 0;
    const profile = mkdtempSync(join(tmp, "p"));
    try {
      execFileSync(browser, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", `--user-data-dir=${profile}`, "--default-background-color=00000000",
        `--window-size=${size},${size}`, `--screenshot=${out}`, pathToFileURL(html).href], { stdio: "ignore", timeout: 60000 });
    } catch {}
    const t0 = Date.now();
    while (Date.now() - t0 < 30000 && !(existsSync(out) && statSync(out).mtimeMs > before && statSync(out).size > 0)) await sleep(250);
    const ok = existsSync(out) && statSync(out).mtimeMs > before;
    console.log("wrote", out, ok ? "" : "(FAILED)");
  }
  void svg;
}
rmSync(tmp, { recursive: true, force: true });
