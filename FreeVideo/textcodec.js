// Round 8: text files whose encoding isn't declared (subtitles, playlists).
// Pure (TextDecoder only), so it runs in node tests too.

// Subtitle file bytes -> text. Files come in UTF-8 (with or without a BOM),
// UTF-16 ("Unicode" saves) or old Windows-1252 / Latin-1 encodings, which
// used to show up as "Ã©" or boxes. Returns { text, encoding }.
export function decodeSubtitleBytes(input) {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input || []);
  const dec = (enc, bytes, fatal = false) => new TextDecoder(enc, { fatal }).decode(bytes);
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return { text: dec("utf-8", b.subarray(3)), encoding: "utf-8" };
  if (b[0] === 0xff && b[1] === 0xfe) return { text: dec("utf-16le", b.subarray(2)), encoding: "utf-16le" };
  if (b[0] === 0xfe && b[1] === 0xff) return { text: dec("utf-16be", b.subarray(2)), encoding: "utf-16be" };
  // UTF-16 without a BOM: every other byte of plain text is zero.
  const n = Math.min(b.length, 400);
  let zEven = 0, zOdd = 0;
  for (let i = 0; i < n; i++) if (!b[i]) { if (i % 2) zOdd++; else zEven++; }
  if (n >= 4 && zOdd > n / 4 && zEven < n / 20) return { text: dec("utf-16le", b), encoding: "utf-16le" };
  if (n >= 4 && zEven > n / 4 && zOdd < n / 20) return { text: dec("utf-16be", b), encoding: "utf-16be" };
  try { return { text: dec("utf-8", b, true), encoding: "utf-8" }; } catch {}
  try { return { text: dec("windows-1252", b), encoding: "windows-1252" }; } catch {}
  return { text: dec("latin1", b), encoding: "latin1" };
}
export const MAX_SUB_BYTES = 16 * 1024 * 1024;
// A File / Blob -> text with the encoding worked out (see above).
export async function readSubtitleFile(file) {
  // Real subtitle files are well under 1 MB; refuse a huge one before reading it.
  if (file && file.size > MAX_SUB_BYTES) throw new Error(`That subtitle file is too big (${Math.round(file.size / 1048576)} MB).`);
  if (file && typeof file.arrayBuffer === "function") return decodeSubtitleBytes(new Uint8Array(await file.arrayBuffer())).text;
  return file && typeof file.text === "function" ? file.text() : "";
}
