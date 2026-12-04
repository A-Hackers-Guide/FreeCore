// Share sheet for a place, your location or a route: send it in FreeMessenger
// (as a link that reopens it in FreeMaps), the system share sheet, copy the
// link, a geo: link for other map apps, and a QR code made on the device.
import { h, clear, dialog, shareOrCopy, sendToMessenger, downloadBlob, toast } from "../core/core.js";
import { app, ico, copyText } from "./ui.js";
import { qrSVG, qrPNG } from "./qr.js";
import { olcEncode } from "./geo.js";
import { placeCard } from "./msgcard.js";

// Plain-text location that reads well in a text message (works with no app at all).
export function plainText({ name, text, lat, lon, url }) {
  const ll = `${(+lat).toFixed(6)}, ${(+lon).toFixed(6)}`;
  return [text && text !== name ? text : name, `Coordinates: ${ll}`, `Plus Code: ${olcEncode(+lat, +lon)}`, url ? url : null].filter(Boolean).join(String.fromCharCode(10));
}

const geoLink = (lat, lon, name) => `geo:${(+lat).toFixed(6)},${(+lon).toFixed(6)}?q=${(+lat).toFixed(6)},${(+lon).toFixed(6)}(${encodeURIComponent(name || "Place")})`;

// opts: { title, text, url, lat?, lon?, name?, kind: "place"|"location"|"route" }
export function shareSheet(opts) {
  const { title = "Share", text = "", url, lat, lon, name } = opts;
  const hasPt = isFinite(lat) && isFinite(lon);
  const qrBox = h("div.fm-qr", { "aria-label": "QR code for the link" });
  let qrOk = true;
  try { qrBox.innerHTML = qrSVG(url, { px: 5 }); } catch { qrOk = false; qrBox.append(h("p.muted.small", "This link is too long for a QR code.")); }
  const opt = (iconName, label, sub, onclick) => h("button.item", { type: "button", onclick }, h("span.thumb", ico(iconName)), h("span.meta", h("span.title", label), sub ? h("span.sub", sub) : null));
  let close = null;
  const done = (fn) => () => { close && close(); fn(); };
  const body = h("div.fm-share",
    h("div.list",
      // With a card (msgcard.js) FreeMessenger shows a rich "Open in FreeMaps" card; in pick mode it goes back to that chat.
      opts.card ? opt("chat", app.sendLabel(), "Opens a chat with this place ready to send", done(() => app.sendCard(opts.card)))
        : opt("chat", "Send in FreeMessenger", "Opens a chat with the link ready to send", done(() => sendToMessenger({ text: text || title, url }))),
      navigator.share ? opt("share", "Share…", "Other apps on this device", done(() => navigator.share({ title, text, url }).catch(() => {}))) : null,
      opt("link", "Copy link", "Opens this in FreeMaps", done(() => copyText(url, "Link copied"))),
      hasPt ? opt("openInNew", "Open in another map app", "geo: link", done(() => { location.href = geoLink(lat, lon, name || title); })) : null,
      hasPt ? opt("text", "Copy as plain text", "Name, coordinates and Plus Code, for SMS or email", done(() => copyText(plainText({ name: name || title, text, lat, lon, url }), "Text copied"))) : null,
      hasPt ? opt("copy", "Copy geo: link", geoLink(lat, lon, name || title).slice(0, 48) + "…", done(() => copyText(geoLink(lat, lon, name || title), "geo: link copied"))) : null),
    qrOk ? h("div.fm-qrwrap", qrBox, h("div.grow", h("b", "Scan to open"), h("p.muted.small", "Point another phone's camera at the code to open this in FreeMaps."),
      h("button.btn.sm", { type: "button", onclick: async () => { const b = await qrPNG(url); if (b) downloadBlob(b, (name || title || "FreeMaps").replace(/[^\w\- ]+/g, "").trim().slice(0, 40) + " QR.png"); } }, ico("download"), "Save QR image"))) : null);
  dialog({ title, body, onOpen: (_, c) => { close = c; } });
}

export function sharePlace(p) {
  const name = p.pin ? p.title || "Dropped pin" : p.name;
  shareSheet({ title: `Share “${name}”`, text: [name, p.address].filter(Boolean).join(", "), url: app.placeUrl(p), lat: p.lat, lon: p.lon, name, kind: "place", card: app.placeCard(p) });
}
export async function shareMyLocation() {
  let p;
  try { p = await app.locate(); } catch { return; }
  const url = app.placeUrl({ lat: p.lat, lon: p.lon, name: "My location" }).replace(/,\d+z\?/, ",17z?");
  const text = `I'm here (±${Math.round(p.accuracy || 0)} m)`;
  shareSheet({ title: "Share my location", text, url, lat: p.lat, lon: p.lon, name: "My location", kind: "location", card: placeCard({ name: "My location", address: text, lat: p.lat, lon: p.lon, z: 17 }) });
}
export function shareRoute(destLabel, url) {
  shareSheet({ title: "Share this route", text: `Directions to ${destLabel || "the destination"}`, url, kind: "route" });
}
void clear; void shareOrCopy; void toast;
