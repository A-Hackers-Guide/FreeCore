// Text from images, only where the browser can do it ON THIS DEVICE with no
// download: the Shape Detection API's TextDetector (Chrome/Edge on ChromeOS,
// Android and macOS, and elsewhere behind "Experimental Web Platform
// features"). If it isn't there, the option simply doesn't show. No OCR
// library or model is ever downloaded, and no image leaves the device.
export const ocrAvailable = () => typeof window !== "undefined" && "TextDetector" in window;

// blob → recognised text (lines top-to-bottom), or "" if nothing was found.
export async function ocrImage(blob) {
  if (!ocrAvailable()) throw new Error("Text recognition isn't available in this browser");
  const bmp = await createImageBitmap(blob);
  try {
    const found = await new window.TextDetector().detect(bmp);
    return linesFrom(found.map((f) => ({ text: f.rawValue || "", y: f.boundingBox ? f.boundingBox.y : 0, x: f.boundingBox ? f.boundingBox.x : 0, h: f.boundingBox ? f.boundingBox.height : 10 })));
  } finally { bmp.close && bmp.close(); }
}
// Group detected words/blocks into reading-order lines.
export function linesFrom(items) {
  const rows = [];
  for (const it of items.filter((x) => x.text).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.find((r) => Math.abs(r.y - it.y) < Math.max(6, it.h * 0.5));
    if (row) row.items.push(it); else rows.push({ y: it.y, items: [it] });
  }
  return rows.map((r) => r.items.sort((a, b) => a.x - b.x).map((x) => x.text).join(" ")).join("\n").trim();
}
