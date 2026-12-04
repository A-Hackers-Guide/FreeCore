// Share cards and covers, drawn on a canvas on this device (original art,
// no templates or fonts downloaded):
//   recapCard      your month / year in music (4:5 image)
//   songCard       "song of the day" with a note
//   playlistCover  generated cover art for a playlist (5 styles, seeded)
// shareImage() hands the PNG to the system share sheet, or saves it.
import { h, dialog, toast, downloadBlob, canShareFiles, promptDialog } from "../core/core.js";
import { db, emit } from "./store.js";
import { artURL, playlists } from "./library.js";
import { paletteFor, hashSeed, seededRandom, clockWedges } from "./recap.js";
import { btn } from "./ui.js";

const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const hrsText = (sec) => sec >= 3600 ? `${Math.round(sec / 360) / 10} hours` : `${Math.max(1, Math.round(sec / 60))} minutes`;

function canvas(w, h0) { const c = document.createElement("canvas"); c.width = w; c.height = h0; return c; }
// Wraps text into at most `lines` lines that fit `max` pixels; ellipsis on overflow.
function wrap(ctx, text, max, lines = 2) {
  const words = String(text || "").split(/\s+/).filter(Boolean), out = [];
  let line = "";
  for (const w of words) {
    const test = line ? line + " " + w : w;
    if (ctx.measureText(test).width <= max) { line = test; continue; }
    if (line) out.push(line);
    line = w;
    if (out.length === lines) break;
  }
  if (out.length < lines && line) out.push(line);
  if (out.length === lines && words.join(" ") !== out.join(" ")) {
    let last = out[lines - 1];
    while (last && ctx.measureText(last + "…").width > max) last = last.slice(0, -1);
    out[lines - 1] = last + "…";
  }
  for (let i = 0; i < out.length; i++) while (ctx.measureText(out[i]).width > max && out[i].length > 1) out[i] = out[i].slice(0, -2) + "…";
  return out;
}
function background(ctx, w, h0, seed) {
  const pal = paletteFor(seed), rnd = seededRandom(seed);
  const g = ctx.createLinearGradient(0, 0, w, h0);
  g.addColorStop(0, pal[0]); g.addColorStop(1, "#0b0b10");
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h0);
  ctx.globalAlpha = 0.55;
  for (let i = 0; i < 5; i++) {
    const x = rnd() * w, y = rnd() * h0, r = (0.25 + rnd() * 0.45) * w;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, pal[1 + (i % 3)]); rg.addColorStop(1, "transparent");
    ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h0);
  }
  ctx.globalAlpha = 1;
  return pal;
}
async function loadImage(src) {
  if (!src) return null;
  return new Promise((res) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = src;
    setTimeout(() => res(null), 6000);
  });
}
// Artwork that won't taint the canvas: our own blobs, or CORS-enabled images.
async function artImage(t) {
  if (!t) return null;
  if (t.artId) { const u = await artURL(t.artId).catch(() => null); if (u) return loadImage(u); }
  if (t.art && /^https:\/\//.test(t.art)) return loadImage(t.art);
  return null;
}
function drawCover(ctx, img, x, y, s, radius = 28) {
  ctx.save();
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, s, s, radius) : ctx.rect(x, y, s, s); ctx.clip();
  const r = Math.max(s / img.width, s / img.height);
  ctx.drawImage(img, x + (s - img.width * r) / 2, y + (s - img.height * r) / 2, img.width * r, img.height * r);
  ctx.restore();
}
const footer = (ctx, w, h0) => { ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.font = `500 30px ${FONT}`; ctx.textAlign = "left"; ctx.fillText("♫ FreeMusic", 70, h0 - 60); ctx.textAlign = "right"; ctx.font = `400 26px ${FONT}`; ctx.fillText("made on my device", w - 70, h0 - 60); ctx.textAlign = "left"; };

/* ------------------------------------------------------------ recap card */
export async function recapCard(r, label) {
  const W = 1080, H = 1350, c = canvas(W, H), ctx = c.getContext("2d");
  const pal = background(ctx, W, H, hashSeed("recap" + label));
  ctx.fillStyle = "#fff";
  ctx.font = `600 40px ${FONT}`; ctx.fillText("My " + label + " in music", 70, 120);
  ctx.font = `800 150px ${FONT}`; ctx.fillText(r.minutes.toLocaleString(), 70, 290);
  ctx.font = `500 40px ${FONT}`; ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.fillText("minutes listened", 76, 345);
  const top = r.artists[0];
  const img = top ? await artImage(top.t) : null;
  if (img) drawCover(ctx, img, W - 70 - 300, 70, 300);
  const col = (title, items, x, y, wmax) => {
    ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.font = `600 32px ${FONT}`; ctx.fillText(title, x, y);
    items.slice(0, 5).forEach((it, i) => {
      ctx.fillStyle = "#fff"; ctx.font = `700 38px ${FONT}`;
      const [line] = wrap(ctx, `${i + 1}. ${it}`, wmax, 1);
      ctx.fillText(line, x, y + 62 + i * 58);
    });
  };
  col("Top artists", r.artists.map((a) => a.label), 70, 470, 440);
  col("Top songs", r.tracks.map((a) => a.label), 560, 470, 450);
  // Personality + genre + streak
  ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(70, 820, W - 140, 300, 32) : ctx.rect(70, 820, W - 140, 300); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = `800 54px ${FONT}`; ctx.fillText(r.personality.name, 110, 900);
  ctx.font = `400 32px ${FONT}`; ctx.fillStyle = "rgba(255,255,255,.85)";
  wrap(ctx, r.personality.text, W - 520, 3).forEach((l, i) => ctx.fillText(l, 110, 955 + i * 42));
  ctx.font = `600 32px ${FONT}`; ctx.fillStyle = "#fff";
  const facts = [r.genres[0] ? "Top genre: " + r.genres[0].label : null, r.streak > 1 ? `${r.streak}-day streak` : null, `${r.days} days with music`].filter(Boolean);
  facts.slice(0, 2).forEach((f, i) => ctx.fillText(f, 110, 1075 - (facts.length > 1 ? 40 - i * 40 : 0)));
  // Mini listening clock
  const cx = W - 220, cy = 970;
  ctx.fillStyle = pal[2];
  for (const wdg of clockWedges(r.hours, cx, cy, 34, 120)) ctx.fill(new Path2D(wdg.d));
  ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.font = `500 22px ${FONT}`; ctx.textAlign = "center";
  ctx.fillText("24h", cx, cy + 8); ctx.textAlign = "left";
  footer(ctx, W, H);
  return c;
}

/* -------------------------------------------------------- song of the day */
export async function songCard(t, note = "") {
  const W = 1080, H = 1350, c = canvas(W, H), ctx = c.getContext("2d");
  background(ctx, W, H, hashSeed((t.artist || "") + (t.title || "")));
  ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.font = `600 38px ${FONT}`;
  ctx.fillText("Song of the day · " + new Date().toLocaleDateString(undefined, { month: "long", day: "numeric" }), 70, 110);
  const img = await artImage(t);
  const S = 760, x = (W - S) / 2, y = 160;
  if (img) drawCover(ctx, img, x, y, S, 36);
  else {
    const pal = paletteFor(hashSeed(t.title || "x"));
    ctx.fillStyle = pal[1]; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, S, S, 36) : ctx.rect(x, y, S, S); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.font = `800 320px ${FONT}`; ctx.textAlign = "center"; ctx.fillText((t.title || "?").trim()[0].toUpperCase(), W / 2, y + S / 2 + 110); ctx.textAlign = "left";
  }
  ctx.fillStyle = "#fff"; ctx.font = `800 64px ${FONT}`;
  wrap(ctx, t.title, W - 140, 2).forEach((l, i) => ctx.fillText(l, 70, 1010 + i * 72));
  ctx.font = `500 42px ${FONT}`; ctx.fillStyle = "rgba(255,255,255,.85)";
  const lines = wrap(ctx, t.title, W - 140, 2).length;
  ctx.fillText(wrap(ctx, t.artist || "", W - 140, 1)[0] || "", 70, 1010 + lines * 72 + 6);
  if (note) { ctx.font = `italic 400 36px ${FONT}`; ctx.fillStyle = "#fff"; wrap(ctx, "“" + note + "”", W - 140, 2).forEach((l, i) => ctx.fillText(l, 70, 1180 + i * 46)); }
  footer(ctx, W, H);
  return c;
}

/* --------------------------------------------------------- playlist covers */
export const COVER_STYLES = [["waves", "Waves"], ["grid", "Tiles"], ["rings", "Rings"], ["stripes", "Stripes"], ["blob", "Glow"]];
export function playlistCover(name, seed, style = "waves", size = 800) {
  const c = canvas(size, size), ctx = c.getContext("2d"), S = size;
  const rnd = seededRandom(seed), pal = paletteFor(seed);
  ctx.fillStyle = pal[0]; ctx.fillRect(0, 0, S, S);
  if (style === "waves") {
    for (let k = 0; k < 7; k++) {
      ctx.beginPath();
      const y0 = S * (0.15 + k * 0.12), amp = S * (0.03 + rnd() * 0.06), f = 1 + rnd() * 3, ph = rnd() * 6;
      ctx.moveTo(0, S);
      for (let x = 0; x <= S; x += 8) ctx.lineTo(x, y0 + Math.sin((x / S) * Math.PI * 2 * f + ph) * amp);
      ctx.lineTo(S, S); ctx.closePath();
      ctx.fillStyle = pal[1 + (k % 3)]; ctx.globalAlpha = 0.35 + k * 0.06; ctx.fill();
    }
  } else if (style === "grid") {
    const n = 4 + Math.floor(rnd() * 3), cell = S / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      ctx.fillStyle = pal[Math.floor(rnd() * 4)]; ctx.globalAlpha = 0.6 + rnd() * 0.4;
      const shape = rnd();
      if (shape < 0.33) ctx.fillRect(i * cell, j * cell, cell, cell);
      else if (shape < 0.66) { ctx.beginPath(); ctx.arc(i * cell + cell / 2, j * cell + cell / 2, cell * 0.42, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.beginPath(); const q = Math.floor(rnd() * 4); const x = i * cell, y = j * cell; ctx.moveTo(x + (q & 1 ? cell : 0), y + (q & 2 ? cell : 0)); ctx.arc(x + (q & 1 ? cell : 0), y + (q & 2 ? cell : 0), cell, 0, Math.PI * 2); ctx.fill(); }
    }
  } else if (style === "rings") {
    const cx = S * (0.3 + rnd() * 0.4), cy = S * (0.3 + rnd() * 0.4);
    for (let r = S * 0.9; r > 10; r -= S * (0.04 + rnd() * 0.05)) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = pal[Math.floor(rnd() * 4)]; ctx.globalAlpha = 0.85; ctx.fill(); }
  } else if (style === "stripes") {
    ctx.save(); ctx.translate(S / 2, S / 2); ctx.rotate((rnd() - 0.5) * 1.2); ctx.translate(-S, -S);
    let x = 0;
    while (x < S * 2) { const w = S * (0.03 + rnd() * 0.12); ctx.fillStyle = pal[Math.floor(rnd() * 4)]; ctx.globalAlpha = 0.9; ctx.fillRect(x, 0, w, S * 2); x += w; }
    ctx.restore();
  } else {
    for (let i = 0; i < 6; i++) {
      const x = rnd() * S, y = rnd() * S, r = S * (0.3 + rnd() * 0.5);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, pal[1 + (i % 3)]); g.addColorStop(1, "transparent");
      ctx.globalAlpha = 0.9; ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    }
  }
  ctx.globalAlpha = 1;
  // Title band
  const grad = ctx.createLinearGradient(0, S * 0.55, 0, S); grad.addColorStop(0, "transparent"); grad.addColorStop(1, "rgba(0,0,0,.6)");
  ctx.fillStyle = grad; ctx.fillRect(0, S * 0.55, S, S * 0.45);
  ctx.fillStyle = "#fff"; ctx.font = `800 ${Math.round(S * 0.09)}px ${FONT}`;
  wrap(ctx, name, S * 0.86, 2).forEach((l, i, arr) => ctx.fillText(l, S * 0.07, S * 0.9 - (arr.length - 1 - i) * S * 0.1));
  return c;
}

/* ------------------------------------------------------------ share / save */
const toBlob = (c) => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't make the image."))), "image/png"));
export async function shareImage(c, name, text = "") {
  const blob = await toBlob(c);
  const file = new File([blob], name.replace(/[\\/:*?"<>|]+/g, "-") + ".png", { type: "image/png" });
  if (canShareFiles && canShareFiles([file])) {
    try { await navigator.share({ files: [file], text }); return; } catch (e) { if (e && e.name === "AbortError") return; }
  }
  downloadBlob(blob, file.name);
  toast("Image saved.");
}
// Preview dialog with Share / Save buttons.
export function imageDialog(c, title, name, text) {
  const img = h("img.card-preview", { src: c.toDataURL("image/png"), alt: title });
  return dialog({ title, wide: true, body: h("div.stack.center", img,
    h("div.row.wrap.center", btn("share", "Share", () => shareImage(c, name, text), "primary"), btn("download", "Save image", async () => downloadBlob(await toBlob(c), name + ".png"), "ghost")),
    h("p.muted.small", "Made on this device. Nothing is uploaded unless you share it.")) });
}

export async function songOfTheDay(t) {
  if (!t) return toast("Nothing is playing.");
  const note = await promptDialog("Song of the day", { label: "Add a note (optional)", value: "", okLabel: "Make card" });
  if (note === null || note === undefined) return;
  const c = await songCard(t, String(note).slice(0, 120));
  imageDialog(c, "Song of the day", `Song of the day - ${t.title}`, `Song of the day: ${t.title}${t.artist ? " · " + t.artist : ""}`);
}

// Cover maker for a playlist: pick a style, shuffle, save as the cover.
export async function coverMaker(p) {
  let seed = hashSeed(p.name + (p.id || "")), style = "waves";
  const prev = h("div.cover-preview");
  const draw = () => { const c = playlistCover(p.name, seed, style, 600); c.className = "cover-canvas"; prev.replaceChildren(c); return c; };
  const styles = h("div.chips.wrap", COVER_STYLES.map(([k, l]) => h("button.chip" + (k === style ? ".on" : ""), { type: "button", "aria-pressed": String(k === style), onclick: (e) => { style = k; [...styles.children].forEach((b) => { b.classList.toggle("on", b === e.currentTarget); b.setAttribute("aria-pressed", String(b === e.currentTarget)); }); draw(); } }, l)));
  draw();
  const ok = await dialog({ title: "Playlist cover", wide: true,
    body: h("div.stack.center", prev, styles, btn("shuffle", "Shuffle colours & shapes", () => { seed = (seed * 16807 + 12345) >>> 0; draw(); }, "ghost sm"), h("p.muted.small", "Original art generated on this device.")),
    actions: [{ label: "Cancel", value: false }, p.coverId ? { label: "Remove cover", value: "remove" } : null, { label: "Use as cover", value: true, primary: true }].filter(Boolean) });
  if (!ok) return;
  const fresh = await playlists.get(p.id);
  if (!fresh) return;
  if (ok === "remove") { if (fresh.coverId && fresh.coverId.startsWith("artpl")) db.del("art", fresh.coverId).catch(() => {}); delete fresh.coverId; await playlists.save(fresh); toast("Cover removed."); return; }
  const blob = await toBlob(playlistCover(p.name, seed, style, 800));
  const id = "artpl" + p.id + "-" + seed.toString(36);
  await db.put("art", id, blob);
  if (fresh.coverId && fresh.coverId !== id && fresh.coverId.startsWith("artpl")) db.del("art", fresh.coverId).catch(() => {});
  fresh.coverId = id;
  await playlists.save(fresh);
  emit("playlists", p.id);
  toast("Cover saved.");
}
