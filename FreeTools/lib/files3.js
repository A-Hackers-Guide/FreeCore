// FreeTools round 3: file helpers. Magic-byte file type detection, hex dump
// rows and byte searching, value interpretations, split/join naming, Base64,
// text encoding guesses and line endings, folder trees and duplicate grouping.
// Pure functions (no DOM), tested in tests/files3.test.mjs.

const latin1 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return s; };
const at = (b, off, sig) => { if (off + sig.length > b.length) return false; for (let i = 0; i < sig.length; i++) if (sig[i] !== null && b[off + i] !== sig[i]) return false; return true; };
const A = (s) => [...s].map((c) => c.charCodeAt(0));

/* ------------------------------------------------------- file type */
// [name, ext, mime, category, test(head) ]
const SIGS = [
  ["PNG image", "png", "image/png", "Image", (b) => at(b, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
  ["JPEG image", "jpg", "image/jpeg", "Image", (b) => at(b, 0, [0xff, 0xd8, 0xff])],
  ["GIF image", "gif", "image/gif", "Image", (b) => at(b, 0, A("GIF87a")) || at(b, 0, A("GIF89a"))],
  ["WebP image", "webp", "image/webp", "Image", (b) => at(b, 0, A("RIFF")) && at(b, 8, A("WEBP"))],
  ["BMP image", "bmp", "image/bmp", "Image", (b) => at(b, 0, A("BM")) && b.length > 14 && b[14] >= 12 && b[14] <= 124 && b[15] === 0],
  ["TIFF image", "tif", "image/tiff", "Image", (b) => at(b, 0, [0x49, 0x49, 0x2a, 0x00]) || at(b, 0, [0x4d, 0x4d, 0x00, 0x2a])],
  ["Windows icon", "ico", "image/x-icon", "Image", (b) => at(b, 0, [0, 0, 1, 0]) && b[4] > 0 && b[5] === 0],
  ["Windows cursor", "cur", "image/x-icon", "Image", (b) => at(b, 0, [0, 0, 2, 0]) && b[4] > 0],
  ["Photoshop document", "psd", "image/vnd.adobe.photoshop", "Image", (b) => at(b, 0, A("8BPS"))],
  ["JPEG XL image", "jxl", "image/jxl", "Image", (b) => at(b, 0, [0xff, 0x0a]) || at(b, 0, [0, 0, 0, 0x0c, 0x4a, 0x58, 0x4c, 0x20])],
  ["JPEG 2000 image", "jp2", "image/jp2", "Image", (b) => at(b, 0, [0, 0, 0, 0x0c, 0x6a, 0x50, 0x20, 0x20])],
  ["QOI image", "qoi", "image/qoi", "Image", (b) => at(b, 0, A("qoif"))],
  ["OpenEXR image", "exr", "image/x-exr", "Image", (b) => at(b, 0, [0x76, 0x2f, 0x31, 0x01])],
  ["MP3 audio", "mp3", "audio/mpeg", "Audio", (b) => at(b, 0, A("ID3")) || (b[0] === 0xff && (b[1] & 0xe6) === 0xe2)],
  ["AAC audio (ADTS)", "aac", "audio/aac", "Audio", (b) => b[0] === 0xff && (b[1] & 0xf6) === 0xf0],
  ["WAV audio", "wav", "audio/wav", "Audio", (b) => at(b, 0, A("RIFF")) && at(b, 8, A("WAVE"))],
  ["AVI video", "avi", "video/x-msvideo", "Video", (b) => at(b, 0, A("RIFF")) && at(b, 8, A("AVI "))],
  ["FLAC audio", "flac", "audio/flac", "Audio", (b) => at(b, 0, A("fLaC"))],
  ["Ogg (Vorbis / Opus)", "ogg", "audio/ogg", "Audio", (b) => at(b, 0, A("OggS"))],
  ["AIFF audio", "aiff", "audio/aiff", "Audio", (b) => at(b, 0, A("FORM")) && (at(b, 8, A("AIFF")) || at(b, 8, A("AIFC")))],
  ["MIDI music", "mid", "audio/midi", "Audio", (b) => at(b, 0, A("MThd"))],
  ["Matroska / WebM video", "mkv", "video/x-matroska", "Video", (b) => at(b, 0, [0x1a, 0x45, 0xdf, 0xa3])],
  ["Flash video", "flv", "video/x-flv", "Video", (b) => at(b, 0, A("FLV")) && b[3] === 1],
  ["MPEG video", "mpg", "video/mpeg", "Video", (b) => at(b, 0, [0, 0, 1, 0xba]) || at(b, 0, [0, 0, 1, 0xb3])],
  ["MPEG transport stream", "ts", "video/mp2t", "Video", (b) => b[0] === 0x47 && b.length > 376 && b[188] === 0x47 && b[376] === 0x47],
  ["ISO media (ftyp)", "mp4", "video/mp4", "Video", (b) => at(b, 4, A("ftyp"))],
  ["PDF document", "pdf", "application/pdf", "Document", (b) => latin1(b.subarray(0, 1024)).includes("%PDF-")],
  ["PostScript", "ps", "application/postscript", "Document", (b) => at(b, 0, A("%!PS"))],
  ["Rich Text", "rtf", "application/rtf", "Document", (b) => at(b, 0, A("{\\rtf"))],
  ["Old Microsoft Office (OLE)", "doc", "application/x-ole-storage", "Document", (b) => at(b, 0, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])],
  ["DjVu document", "djvu", "image/vnd.djvu", "Document", (b) => at(b, 0, A("AT&TFORM"))],
  ["ZIP archive", "zip", "application/zip", "Archive", (b) => at(b, 0, [0x50, 0x4b, 0x03, 0x04]) || at(b, 0, [0x50, 0x4b, 0x05, 0x06]) || at(b, 0, [0x50, 0x4b, 0x07, 0x08])],
  ["RAR archive", "rar", "application/vnd.rar", "Archive", (b) => at(b, 0, A("Rar!\x1a\x07"))],
  ["7-Zip archive", "7z", "application/x-7z-compressed", "Archive", (b) => at(b, 0, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])],
  ["Gzip compressed", "gz", "application/gzip", "Archive", (b) => at(b, 0, [0x1f, 0x8b])],
  ["Bzip2 compressed", "bz2", "application/x-bzip2", "Archive", (b) => at(b, 0, A("BZh")) && b[3] >= 0x31 && b[3] <= 0x39],
  ["XZ compressed", "xz", "application/x-xz", "Archive", (b) => at(b, 0, [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00])],
  ["Zstandard compressed", "zst", "application/zstd", "Archive", (b) => at(b, 0, [0x28, 0xb5, 0x2f, 0xfd])],
  ["LZ4 compressed", "lz4", "application/x-lz4", "Archive", (b) => at(b, 0, [0x04, 0x22, 0x4d, 0x18])],
  ["Unix compress", "Z", "application/x-compress", "Archive", (b) => at(b, 0, [0x1f, 0x9d])],
  ["Tar archive", "tar", "application/x-tar", "Archive", (b) => at(b, 257, A("ustar"))],
  ["Microsoft Cabinet", "cab", "application/vnd.ms-cab-compressed", "Archive", (b) => at(b, 0, A("MSCF"))],
  ["Disk image (ISO 9660)", "iso", "application/x-iso9660-image", "Archive", (b) => at(b, 0x8001, A("CD001"))],
  ["Apple disk image", "dmg", "application/x-apple-diskimage", "Archive", (b) => at(b, 0, [0x78, 0x01, 0x73, 0x0d, 0x62, 0x62, 0x60])],
  ["Windows program (EXE/DLL)", "exe", "application/vnd.microsoft.portable-executable", "Program", (b) => at(b, 0, A("MZ"))],
  ["Linux / Unix program (ELF)", "elf", "application/x-elf", "Program", (b) => at(b, 0, [0x7f, 0x45, 0x4c, 0x46])],
  ["macOS program (Mach-O)", "macho", "application/x-mach-binary", "Program", (b) => at(b, 0, [0xcf, 0xfa, 0xed, 0xfe]) || at(b, 0, [0xce, 0xfa, 0xed, 0xfe]) || at(b, 0, [0xfe, 0xed, 0xfa, 0xcf])],
  ["Java class", "class", "application/java-vm", "Program", (b) => at(b, 0, [0xca, 0xfe, 0xba, 0xbe]) && b[7] >= 45 && b[7] < 80],
  ["Mach-O universal binary", "macho", "application/x-mach-binary", "Program", (b) => at(b, 0, [0xca, 0xfe, 0xba, 0xbe])],
  ["WebAssembly", "wasm", "application/wasm", "Program", (b) => at(b, 0, [0x00, 0x61, 0x73, 0x6d])],
  ["Android Dalvik (DEX)", "dex", "application/vnd.android.dex", "Program", (b) => at(b, 0, A("dex\n"))],
  ["Windows shortcut", "lnk", "application/x-ms-shortcut", "Program", (b) => at(b, 0, [0x4c, 0, 0, 0, 0x01, 0x14, 0x02, 0])],
  ["Shell script", "sh", "text/x-shellscript", "Text", (b) => at(b, 0, A("#!"))],
  ["TrueType font", "ttf", "font/ttf", "Font", (b) => at(b, 0, [0, 1, 0, 0, 0]) || at(b, 0, A("true"))],
  ["OpenType font", "otf", "font/otf", "Font", (b) => at(b, 0, A("OTTO"))],
  ["WOFF font", "woff", "font/woff", "Font", (b) => at(b, 0, A("wOFF"))],
  ["WOFF2 font", "woff2", "font/woff2", "Font", (b) => at(b, 0, A("wOF2"))],
  ["SQLite database", "sqlite", "application/vnd.sqlite3", "Data", (b) => at(b, 0, A("SQLite format 3\0"))],
  ["Parquet data", "parquet", "application/vnd.apache.parquet", "Data", (b) => at(b, 0, A("PAR1"))],
  ["Blender file", "blend", "application/x-blender", "Data", (b) => at(b, 0, A("BLENDER"))],
  ["glTF binary 3D model", "glb", "model/gltf-binary", "Data", (b) => at(b, 0, A("glTF"))],
  ["Android backup", "ab", "application/octet-stream", "Data", (b) => at(b, 0, A("ANDROID BACKUP"))],
  ["PGP / GPG armored", "asc", "application/pgp-keys", "Text", (b) => at(b, 0, A("-----BEGIN PGP"))],
  ["PEM certificate / key", "pem", "application/x-pem-file", "Text", (b) => at(b, 0, A("-----BEGIN "))],
  ["Windows registry file", "reg", "text/plain", "Text", (b) => at(b, 0, A("Windows Registry Editor")) || at(b, 2, [0x57, 0, 0x69, 0, 0x6e, 0])],
];
const ISO_BRANDS = { isom: ["MP4 video", "mp4", "video/mp4"], mp41: ["MP4 video", "mp4", "video/mp4"], mp42: ["MP4 video", "mp4", "video/mp4"], avc1: ["MP4 video", "mp4", "video/mp4"], dash: ["MP4 video (DASH)", "mp4", "video/mp4"],
  "M4A ": ["M4A audio", "m4a", "audio/mp4"], "M4B ": ["M4B audiobook", "m4b", "audio/mp4"], "M4V ": ["M4V video", "m4v", "video/x-m4v"], "qt  ": ["QuickTime video", "mov", "video/quicktime"],
  heic: ["HEIC image", "heic", "image/heic"], heix: ["HEIC image", "heic", "image/heic"], mif1: ["HEIF image", "heif", "image/heif"], msf1: ["HEIF image sequence", "heif", "image/heif"],
  avif: ["AVIF image", "avif", "image/avif"], avis: ["AVIF image sequence", "avif", "image/avif"], "3gp4": ["3GP video", "3gp", "video/3gpp"], "3gp5": ["3GP video", "3gp", "video/3gpp"], "3g2a": ["3G2 video", "3g2", "video/3gpp2"], crx: ["Canon raw (CR3)", "cr3", "image/x-canon-cr3"] };
// Files inside a ZIP give it away: [needle in names, name, ext, mime]
const ZIP_KINDS = [
  ["word/", "Word document (DOCX)", "docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  ["xl/", "Excel workbook (XLSX)", "xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  ["ppt/", "PowerPoint presentation (PPTX)", "pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  ["application/epub+zip", "EPUB e-book", "epub", "application/epub+zip"],
  ["application/vnd.oasis.opendocument.text", "OpenDocument text (ODT)", "odt", "application/vnd.oasis.opendocument.text"],
  ["application/vnd.oasis.opendocument.spreadsheet", "OpenDocument spreadsheet (ODS)", "ods", "application/vnd.oasis.opendocument.spreadsheet"],
  ["application/vnd.oasis.opendocument.presentation", "OpenDocument presentation (ODP)", "odp", "application/vnd.oasis.opendocument.presentation"],
  ["AndroidManifest.xml", "Android app (APK)", "apk", "application/vnd.android.package-archive"],
  ["META-INF/MANIFEST.MF", "Java archive (JAR)", "jar", "application/java-archive"],
  ["xpsdocument", "XPS document", "xps", "application/vnd.ms-xpsdocument"],
  ["visio/", "Visio drawing (VSDX)", "vsdx", "application/vnd.ms-visio.drawing"],
  ["manifest.json", "Browser extension / package (ZIP)", "zip", "application/zip"],
];
// Text-ish formats, checked last.
function textKind(b) {
  const s = latin1(b.subarray(0, 4096));
  const bom8 = at(b, 0, [0xef, 0xbb, 0xbf]), bom16 = at(b, 0, [0xff, 0xfe]) || at(b, 0, [0xfe, 0xff]);
  const t = (bom8 ? s.slice(3) : s).trimStart();
  if (/^<\?xml/.test(t)) { if (/<svg[\s>]/.test(t)) return ["SVG image", "svg", "image/svg+xml", "Image"]; return ["XML document", "xml", "application/xml", "Text"]; }
  if (/^<svg[\s>]/i.test(t)) return ["SVG image", "svg", "image/svg+xml", "Image"];
  if (/^(<!doctype html|<html|<head|<body)/i.test(t)) return ["HTML page", "html", "text/html", "Text"];
  if (/^[{[]/.test(t)) { try { JSON.parse(new TextDecoder().decode(b)); return ["JSON data", "json", "application/json", "Text"]; } catch {} }
  if (/^BEGIN:VCARD/.test(t)) return ["Contact card (vCard)", "vcf", "text/vcard", "Text"];
  if (/^BEGIN:VCALENDAR/.test(t)) return ["Calendar (iCalendar)", "ics", "text/calendar", "Text"];
  if (/^WEBVTT/.test(t)) return ["WebVTT subtitles", "vtt", "text/vtt", "Text"];
  if (/^1\r?\n\d\d:\d\d:\d\d,\d{3} --> /.test(t)) return ["SRT subtitles", "srt", "application/x-subrip", "Text"];
  if (bom16) return ["Text (UTF-16)", "txt", "text/plain", "Text"];
  let bad = 0;
  const n = Math.min(b.length, 4096);
  for (let i = 0; i < n; i++) { const c = b[i]; if (c === 0 || (c < 32 && c !== 9 && c !== 10 && c !== 13 && c !== 12 && c !== 27)) bad++; }
  if (n && bad / n < 0.01) return [isUtf8(b.subarray(0, n), true) ? "Plain text" : "Plain text (not UTF-8)", "txt", "text/plain", "Text"];
  return null;
}
// head: first bytes (≥ 64 KB ideally; ISO needs 32 KB+), tail: last bytes (for ZIP central directory), name: file name.
export function detectType(head, tail = null, name = "") {
  const b = head instanceof Uint8Array ? head : new Uint8Array(head);
  let found = null;
  for (const [nm, ext, mime, cat, test] of SIGS) if (test(b)) { found = { name: nm, ext, mime, cat }; break; }
  if (found && found.ext === "mp4") {
    const brand = latin1(b.subarray(8, 12));
    const kb = ISO_BRANDS[brand] || ISO_BRANDS[brand.trim()];
    if (kb) found = { name: kb[0], ext: kb[1], mime: kb[2], cat: kb[2].split("/")[0] === "image" ? "Image" : kb[2].startsWith("audio") ? "Audio" : "Video" };
    else found.name = `ISO media (${brand.trim() || "?"})`;
  }
  if (found && found.ext === "zip") {
    const names = latin1(b) + (tail ? latin1(tail) : "");
    for (const [needle, nm, ext, mime] of ZIP_KINDS) if (names.includes(needle)) { found = { name: nm, ext, mime, cat: "Document" }; break; }
    if (found.ext === "apk" || found.ext === "jar") found.cat = "Program";
  }
  if (found && found.ext === "doc") {
    const s = latin1(b);
    const u = (w) => [...w].map((c) => c + "\0").join("");
    if (s.includes(u("WordDocument"))) found.name = "Word 97-2003 document (DOC)";
    else if (s.includes(u("Workbook")) || s.includes(u("Book"))) { found.name = "Excel 97-2003 workbook (XLS)"; found.ext = "xls"; }
    else if (s.includes(u("PowerPoint Document"))) { found.name = "PowerPoint 97-2003 (PPT)"; found.ext = "ppt"; }
    else if (/\.msi$/i.test(name)) { found.name = "Windows installer (MSI)"; found.ext = "msi"; }
  }
  if (!found) { const t = textKind(b); if (t) found = { name: t[0], ext: t[1], mime: t[2], cat: t[3] }; }
  if (!found) return { name: "Unknown", ext: "", mime: "application/octet-stream", cat: "Unknown", match: null };
  const given = (/\.([^./\\]+)$/.exec(name) || [])[1]?.toLowerCase() || "";
  found.match = given ? extMatches(found.ext, given) : null;
  found.given = given;
  return found;
}
const SAME = [["jpg", "jpeg", "jpe", "jfif"], ["tif", "tiff"], ["mp4", "m4v", "m4a", "mov", "3gp", "m4b", "f4v"], ["mkv", "webm", "mka"], ["ogg", "oga", "ogv", "opus", "spx"],
  ["html", "htm", "xhtml"], ["txt", "text", "md", "csv", "tsv", "log", "ini", "cfg", "conf", "js", "mjs", "css", "py", "c", "h", "cpp", "java", "ts", "yml", "yaml", "toml", "sh", "bat", "ps1", "srt", "env", "sql", "rs", "go", "rb", "php"],
  ["xml", "plist", "rss", "atom", "xsd", "xsl", "kml", "gpx", "csproj", "config", "svg", "xaml"], ["exe", "dll", "sys", "scr", "cpl", "ocx", "efi", "msi"], ["zip", "zipx", "xpi", "crx", "nupkg", "whl", "kmz", "cbz", "sketch", "ipa"],
  ["doc", "xls", "ppt", "msi", "msg", "dot", "xlt", "pps"], ["gz", "tgz"], ["mid", "midi"], ["aiff", "aif", "aifc"], ["mpg", "mpeg", "m2v", "vob"], ["sqlite", "db", "sqlite3"], ["ico", "cur"],
  ["ttf", "ttc"], ["heic", "heif"], ["sh", "py", "pl", "rb", "bash", "zsh"], ["pem", "crt", "cer", "key", "csr"], ["jp2", "j2k", "jpf"], ["elf", "so", "o", "bin", ""], ["macho", "dylib", "bundle"], ["json", "geojson", "webmanifest", "map"]];
export function extMatches(detected, given) {
  if (!detected) return null;
  if (detected === given) return true;
  return SAME.some((g) => g.includes(detected) && g.includes(given));
}

/* ----------------------------------------------------------- errors */
// Plain-language message for an error thrown while working on a file.
export function friendlyError(e) {
  const msg = String((e && e.message) || e || "");
  const name = (e && e.name) || "";
  if (name === "QuotaExceededError" || /quota/i.test(msg)) return "Not enough storage space on this device for that.";
  if (name === "NotAllowedError" || name === "SecurityError") return "The browser didn't allow that. Try again, or check this site's permissions.";
  if (name === "AbortError") return "Cancelled.";
  if (/outside the bounds|offset is out/i.test(msg)) return "That file is damaged or cut short, so it couldn't be read.";
  if (name === "RangeError" || /array length|allocation|out of memory/i.test(msg)) return "That's too big to handle in the browser. Try a smaller file or size.";
  if (name === "EncodingError" || /decode|source image/i.test(msg)) return "That file couldn't be read: it may be damaged or a format this browser doesn't support.";
  if (!msg || name === "TypeError") return "Something went wrong with that file. It may be damaged or in an unexpected format.";
  return msg;
}

/* ------------------------------------------------------------------ hex */
export const hex2 = (b) => (b < 16 ? "0" : "") + b.toString(16).toUpperCase();
// One hex-dump row: { off: "0000001A", hex: ["48", ...], ascii: "He.." }
export function hexRow(bytes, offset, perRow, offDigits = 8) {
  const hex = [], chars = [];
  for (let i = 0; i < perRow; i++) {
    if (i >= bytes.length) { hex.push("  "); chars.push(" "); continue; }
    const c = bytes[i];
    hex.push(hex2(c));
    chars.push(c >= 32 && c < 127 ? String.fromCharCode(c) : ".");
  }
  return { off: offset.toString(16).toUpperCase().padStart(offDigits, "0"), hex, ascii: chars.join("") };
}
// "48 65 6C", "0x48,0x65", "48656c" → bytes (null if not hex).
export function parseHexBytes(s) {
  const t = String(s).replace(/0x/gi, "").replace(/[\s,;:-]/g, "");
  if (!t || /[^0-9a-f]/i.test(t) || t.length % 2) return null;
  const out = new Uint8Array(t.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(t.substr(i * 2, 2), 16);
  return out;
}
// "0x1A0", "1A0h", "416" → number (NaN if invalid).
export function parseOffset(s) {
  s = String(s).trim();
  if (/^0x[0-9a-f]+$/i.test(s)) return parseInt(s.slice(2), 16);
  if (/^[0-9a-f]+h$/i.test(s)) return parseInt(s.slice(0, -1), 16);
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  if (/^[0-9a-f]+$/i.test(s)) return parseInt(s, 16);
  return NaN;
}
// First index of needle in hay at or after `from` (−1 if none). caseless: ASCII letters match either case.
export function findBytes(hay, needle, from = 0, caseless = false) {
  const n = needle.length;
  if (!n) return -1;
  const lower = (c) => (caseless && c >= 65 && c <= 90 ? c + 32 : c);
  const nd = caseless ? needle.map(lower) : needle;
  const first = nd[0];
  outer: for (let i = Math.max(0, from); i + n <= hay.length; i++) {
    if (lower(hay[i]) !== first) continue;
    for (let j = 1; j < n; j++) if (lower(hay[i + j]) !== nd[j]) continue outer;
    return i;
  }
  return -1;
}
// Numbers a run of bytes could mean (little and big endian).
export function interpret(bytes) {
  const b = bytes.subarray(0, 8);
  const dv = new DataView(b.buffer, b.byteOffset, b.length);
  const out = [];
  const add = (label, need, le, be) => { if (b.length >= need) out.push([label, le(), be()]); };
  add("uint8 / int8", 1, () => String(dv.getUint8(0)), () => String(dv.getInt8(0)));
  add("uint16", 2, () => String(dv.getUint16(0, true)), () => String(dv.getUint16(0, false)));
  add("int16", 2, () => String(dv.getInt16(0, true)), () => String(dv.getInt16(0, false)));
  add("uint32", 4, () => String(dv.getUint32(0, true)), () => String(dv.getUint32(0, false)));
  add("int32", 4, () => String(dv.getInt32(0, true)), () => String(dv.getInt32(0, false)));
  add("float32", 4, () => fmtF(dv.getFloat32(0, true)), () => fmtF(dv.getFloat32(0, false)));
  add("uint64", 8, () => String(dv.getBigUint64(0, true)), () => String(dv.getBigUint64(0, false)));
  add("int64", 8, () => String(dv.getBigInt64(0, true)), () => String(dv.getBigInt64(0, false)));
  add("float64", 8, () => fmtF(dv.getFloat64(0, true)), () => fmtF(dv.getFloat64(0, false)));
  return out; // [label, littleEndian, bigEndian]; first row: [label, unsigned, signed]
}
const fmtF = (x) => (Number.isFinite(x) ? String(+x.toPrecision(9)) : String(x));
export const toBinary = (bytes) => [...bytes].map((b) => b.toString(2).padStart(8, "0")).join(" ");

/* ------------------------------------------------------------- split/join */
// Parts are "name.001", "name.002"…
export function partName(name, i, total = 0) { const w = Math.max(3, String(total).length); return `${name}.${String(i + 1).padStart(w, "0")}`; }
export function splitPlan(size, partSize) {
  partSize = Math.floor(partSize);
  if (!(partSize >= 1)) throw new Error("Choose a part size (at least 1 byte).");
  const count = Math.max(1, Math.ceil(size / partSize));
  if (count > 9999) throw new Error("That would make more than 9,999 parts: choose a bigger part size.");
  return Array.from({ length: count }, (_, i) => ({ start: i * partSize, end: Math.min(size, (i + 1) * partSize) }));
}
// Sort part file names by their numeric suffix (or natural order); returns the original name.
export function sortParts(names) {
  const key = (n) => { const m = /\.(\d+)$/.exec(n) || /(?:part|p)(\d+)/i.exec(n); return m ? +m[1] : Infinity; };
  return names.slice().sort((a, b) => key(a) - key(b) || a.localeCompare(b, undefined, { numeric: true }));
}
export const joinedName = (first) => String(first).replace(/\.(\d{3,})$/, "") || "joined.bin";
export function joinBytes(parts) {
  const len = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(len);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/* ----------------------------------------------------------------- base64 */
export function bytesToBase64(bytes, lineLen = 0) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  const b = btoa(s);
  return lineLen ? b.replace(new RegExp(`(.{${lineLen}})`, "g"), "$1\n").replace(/\n$/, "") : b;
}
// Base64 / base64url / data URI → { bytes, mime }. Throws on bad input.
export function base64ToBytes(text) {
  let t = String(text).trim(), mime = "";
  const m = /^data:([^;,]*)(;[^,]*)?,/i.exec(t);
  if (m) {
    mime = m[1] || "text/plain";
    t = t.slice(m[0].length);
    if (!/;base64/i.test(m[2] || "")) {
      let s;
      try { s = decodeURIComponent(t); } catch { throw new Error("That data URI has a broken %-escape, so it can't be read."); }
      return { bytes: new TextEncoder().encode(s), mime };
    }
  }
  t = t.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (/[^A-Za-z0-9+/=]/.test(t)) throw new Error("That isn't Base64: it has characters Base64 doesn't use.");
  t = t.replace(/=+$/, "");
  if (t.length % 4 === 1) throw new Error("That Base64 is cut short (wrong length).");
  t += "=".repeat((4 - (t.length % 4)) % 4);
  const s = atob(t);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return { bytes: out, mime };
}
export const MIME_EXT = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/svg+xml": "svg", "image/avif": "avif", "image/x-icon": "ico", "image/bmp": "bmp",
  "application/pdf": "pdf", "application/zip": "zip", "application/json": "json", "text/plain": "txt", "text/html": "html", "text/css": "css", "text/csv": "csv", "text/javascript": "js",
  "audio/mpeg": "mp3", "audio/wav": "wav", "audio/ogg": "ogg", "video/mp4": "mp4", "video/webm": "webm", "font/woff2": "woff2", "font/woff": "woff", "font/ttf": "ttf" };

/* --------------------------------------------------------- text encodings */
export const ENCODINGS = [
  ["utf-8", "UTF-8"], ["utf-16le", "UTF-16 LE"], ["utf-16be", "UTF-16 BE"],
  ["windows-1252", "Western (Windows-1252 / Latin-1)"], ["iso-8859-15", "Western (ISO-8859-15)"], ["iso-8859-2", "Central European (ISO-8859-2)"], ["windows-1250", "Central European (Windows-1250)"],
  ["windows-1251", "Cyrillic (Windows-1251)"], ["koi8-r", "Cyrillic (KOI8-R)"], ["koi8-u", "Cyrillic (KOI8-U)"], ["iso-8859-5", "Cyrillic (ISO-8859-5)"], ["ibm866", "Cyrillic (DOS 866)"],
  ["windows-1253", "Greek (Windows-1253)"], ["iso-8859-7", "Greek (ISO-8859-7)"], ["windows-1254", "Turkish (Windows-1254)"], ["windows-1255", "Hebrew (Windows-1255)"], ["iso-8859-8", "Hebrew (ISO-8859-8)"],
  ["windows-1256", "Arabic (Windows-1256)"], ["iso-8859-6", "Arabic (ISO-8859-6)"], ["windows-1257", "Baltic (Windows-1257)"], ["windows-1258", "Vietnamese (Windows-1258)"], ["windows-874", "Thai (Windows-874)"],
  ["shift_jis", "Japanese (Shift_JIS)"], ["euc-jp", "Japanese (EUC-JP)"], ["iso-2022-jp", "Japanese (ISO-2022-JP)"], ["gbk", "Chinese simplified (GBK)"], ["gb18030", "Chinese simplified (GB18030)"],
  ["big5", "Chinese traditional (Big5)"], ["euc-kr", "Korean (EUC-KR)"], ["macintosh", "Mac Roman"], ["x-mac-cyrillic", "Mac Cyrillic"],
];
export function isUtf8(b, allowCut = false) {
  let i = 0;
  const n = b.length;
  while (i < n) {
    const c = b[i];
    if (c < 0x80) { i++; continue; }
    let k = c >= 0xc2 && c <= 0xdf ? 1 : c >= 0xe0 && c <= 0xef ? 2 : c >= 0xf0 && c <= 0xf4 ? 3 : -1;
    if (k < 0) return false;
    for (let j = 1; j <= k; j++) { if (i + j >= n) return allowCut; if ((b[i + j] & 0xc0) !== 0x80) return false; }
    i += k + 1;
  }
  return true;
}
// Best guess: { encoding, bom, why }
export function guessEncoding(b) {
  if (at(b, 0, [0xef, 0xbb, 0xbf])) return { encoding: "utf-8", bom: true, why: "UTF-8 byte order mark" };
  if (at(b, 0, [0xff, 0xfe])) return { encoding: "utf-16le", bom: true, why: "UTF-16 LE byte order mark" };
  if (at(b, 0, [0xfe, 0xff])) return { encoding: "utf-16be", bom: true, why: "UTF-16 BE byte order mark" };
  const n = Math.min(b.length, 65536);
  let evenZero = 0, oddZero = 0, high = 0;
  for (let i = 0; i < n; i++) { if (b[i] === 0) (i % 2 ? oddZero++ : evenZero++); if (b[i] >= 0x80) high++; }
  if (n > 3 && oddZero > n * 0.3 && evenZero < n * 0.05) return { encoding: "utf-16le", bom: false, why: "every other byte is zero" };
  if (n > 3 && evenZero > n * 0.3 && oddZero < n * 0.05) return { encoding: "utf-16be", bom: false, why: "every other byte is zero" };
  if (!high) return { encoding: "utf-8", bom: false, why: "plain ASCII (reads the same in most encodings)" };
  if (isUtf8(b.subarray(0, n), b.length > n)) return { encoding: "utf-8", bom: false, why: "valid UTF-8" };
  return { encoding: "windows-1252", bom: false, why: "not valid UTF-8; Western is the most common older encoding" };
}
export function lineEndings(text) {
  const crlf = (text.match(/\r\n/g) || []).length;
  const cr = (text.match(/\r(?!\n)/g) || []).length;
  const lf = (text.match(/(?<!\r)\n/g) || []).length;
  const kinds = [crlf && "CRLF", lf && "LF", cr && "CR"].filter(Boolean);
  return { crlf, lf, cr, label: kinds.length > 1 ? "Mixed (" + kinds.join(", ") + ")" : kinds[0] || "None (one line)" };
}
export function convertEOL(text, to) {
  const t = text.replace(/\r\n?/g, "\n");
  return to === "crlf" ? t.replace(/\n/g, "\r\n") : to === "cr" ? t.replace(/\n/g, "\r") : t;
}
// Text → UTF-8 (optionally with BOM) or UTF-16 bytes.
export function encodeText(text, enc = "utf-8", bom = false) {
  if (enc === "utf-16le" || enc === "utf-16be") {
    const out = new Uint8Array(text.length * 2 + (bom ? 2 : 0));
    let o = 0;
    if (bom) { out[0] = enc === "utf-16le" ? 0xff : 0xfe; out[1] = enc === "utf-16le" ? 0xfe : 0xff; o = 2; }
    for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); if (enc === "utf-16le") { out[o++] = c & 255; out[o++] = c >> 8; } else { out[o++] = c >> 8; out[o++] = c & 255; } }
    return out;
  }
  const u = new TextEncoder().encode(text);
  if (!bom) return u;
  const out = new Uint8Array(u.length + 3); out.set([0xef, 0xbb, 0xbf]); out.set(u, 3);
  return out;
}

/* -------------------------------------------------------------- folders */
// files: [{ path: "a/b/c.txt", size }] → tree node { name, path, size, count, dirs: Map, files: [] }
export function buildTree(files) {
  const root = { name: "", path: "", size: 0, count: 0, dirs: new Map(), files: [] };
  for (const f of files) {
    const parts = String(f.path).split("/").filter(Boolean);
    let node = root;
    node.size += f.size; node.count++;
    for (let i = 0; i < parts.length - 1; i++) {
      let next = node.dirs.get(parts[i]);
      if (!next) { next = { name: parts[i], path: (node.path ? node.path + "/" : "") + parts[i], size: 0, count: 0, dirs: new Map(), files: [] }; node.dirs.set(parts[i], next); }
      next.size += f.size; next.count++;
      node = next;
    }
    node.files.push({ name: parts[parts.length - 1] || f.path, path: f.path, size: f.size });
  }
  // A single top folder (as webkitdirectory gives) becomes the root.
  return root.files.length === 0 && root.dirs.size === 1 ? [...root.dirs.values()][0] : root;
}
export const extOf = (name) => { const m = /\.([^./]+)$/.exec(name); return m ? m[1].toLowerCase() : "(none)"; };
export function byExtension(files) {
  const m = new Map();
  for (const f of files) { const e = extOf(f.path || f.name); const x = m.get(e) || { ext: e, size: 0, count: 0 }; x.size += f.size; x.count++; m.set(e, x); }
  return [...m.values()].sort((a, b) => b.size - a.size);
}
// Groups of indexes with equal size (size > 0), only groups of 2+.
export function sameSizeGroups(sizes) {
  const m = new Map();
  sizes.forEach((s, i) => { if (s > 0) { const a = m.get(s) || []; a.push(i); m.set(s, a); } });
  return [...m.values()].filter((g) => g.length > 1);
}
// Final duplicate groups from [index, hash] pairs: [[i, j, ...], ...] (2+ each).
export function groupByHash(pairs) {
  const m = new Map();
  for (const [i, h] of pairs) { const a = m.get(h) || []; a.push(i); m.set(h, a); }
  return [...m.values()].filter((g) => g.length > 1);
}
