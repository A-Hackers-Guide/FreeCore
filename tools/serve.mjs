// Local dev server that mirrors GitHub Pages' layout:
//   http://localhost:8420/FreeCore/            -> this repo
//   http://localhost:8420/FreeMessenger/        -> ../FreeMessenger-pages/client (if present)
// Usage: node tools/serve.mjs [port]
import { createServer } from "node:http";
import { stat, readFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { join, normalize, extname, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const mounts = { "/FreeCore/": root, "/FreeMessenger/": resolve(root, "..", "FreeMessenger-pages", "client") };
const port = +process.argv[2] || 8420;
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon",
  ".mp3": "audio/mpeg", ".mp4": "video/mp4", ".webm": "video/webm", ".vtt": "text/vtt", ".glb": "model/gltf-binary", ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm" };

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (path === "/") { res.writeHead(302, { Location: "/FreeCore/" }); return res.end(); }
  const m = Object.keys(mounts).find((p) => path.startsWith(p) || path + "/" === p);
  if (!m) { res.writeHead(404); return res.end("not found"); }
  if (path + "/" === m) { res.writeHead(301, { Location: m }); return res.end(); }
  let file = normalize(join(mounts[m], path.slice(m.length)));
  if (!file.startsWith(mounts[m])) { res.writeHead(403); return res.end(); }
  try {
    let s = await stat(file);
    if (s.isDirectory()) {
      if (!path.endsWith("/")) { res.writeHead(301, { Location: path + "/" }); return res.end(); }
      file = join(file, "index.html"); s = await stat(file);
    }
    res.writeHead(200, { "Content-Type": types[extname(file).toLowerCase()] || "application/octet-stream", "Content-Length": s.size, "Cache-Control": "no-cache" });
    if (req.method === "HEAD") return res.end();
    createReadStream(file).pipe(res);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain" }); res.end("not found: " + path);
  }
}).listen(port, () => console.log(`FreeCore dev server: http://localhost:${port}/FreeCore/`));
