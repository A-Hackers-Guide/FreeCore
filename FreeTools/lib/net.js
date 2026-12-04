// Networking & system reference logic for FreeTools: HTTP status codes, MIME
// types and headers (data), a user-agent parser, IPv4/IPv6 subnet maths and
// chmod permissions. Pure functions; no network.

/* ===================================================================== HTTP */
// [code, name, meaning, unofficial?]
export const HTTP_STATUS = [
  [100, "Continue", "The server got the request headers; the client should send the body."],
  [101, "Switching Protocols", "The server agrees to switch protocol, e.g. to WebSocket."],
  [102, "Processing", "WebDAV: the request is being worked on, no response yet."],
  [103, "Early Hints", "Preload hints (Link headers) sent before the final response."],
  [200, "OK", "Success. The response carries the requested data."],
  [201, "Created", "A new resource was created (usually after POST/PUT); see the Location header."],
  [202, "Accepted", "Accepted for processing, but not finished yet (async jobs)."],
  [203, "Non-Authoritative Information", "Success, but a proxy changed the response."],
  [204, "No Content", "Success with nothing to send back (common for DELETE or saves)."],
  [205, "Reset Content", "Success; the client should reset the form/view."],
  [206, "Partial Content", "Part of the file, as asked with a Range header (video seeking, resumable downloads)."],
  [207, "Multi-Status", "WebDAV: several status codes for several resources."],
  [208, "Already Reported", "WebDAV: members already listed earlier in this response."],
  [226, "IM Used", "Delta encoding: the response is a set of changes."],
  [300, "Multiple Choices", "Several representations are available; pick one."],
  [301, "Moved Permanently", "The URL changed for good; update links and bookmarks. Search engines move ranking."],
  [302, "Found", "Temporary redirect (browsers usually switch POST to GET)."],
  [303, "See Other", "Go GET another URL (typical after submitting a form)."],
  [304, "Not Modified", "Your cached copy is still good (conditional GET with If-None-Match / If-Modified-Since)."],
  [305, "Use Proxy", "Deprecated."],
  [307, "Temporary Redirect", "Temporary redirect that keeps the method and body."],
  [308, "Permanent Redirect", "Permanent redirect that keeps the method and body."],
  [400, "Bad Request", "The server couldn't understand the request: malformed syntax, bad JSON, invalid parameters."],
  [401, "Unauthorized", "You need to log in (or your token is missing/expired). Comes with WWW-Authenticate."],
  [402, "Payment Required", "Reserved; some APIs use it for billing or quota problems."],
  [403, "Forbidden", "The server knows who you are but won't allow this (permissions, IP blocks, CSRF failures)."],
  [404, "Not Found", "Nothing at this URL: typo, deleted page or wrong route."],
  [405, "Method Not Allowed", "The URL exists but not for this method (e.g. POST to a GET-only route). See Allow."],
  [406, "Not Acceptable", "The server can't produce a format matching your Accept headers."],
  [407, "Proxy Authentication Required", "Log in to the proxy first."],
  [408, "Request Timeout", "The client took too long to send the request."],
  [409, "Conflict", "The request conflicts with the current state (edit conflicts, duplicates)."],
  [410, "Gone", "Removed on purpose and won't come back."],
  [411, "Length Required", "Send a Content-Length header."],
  [412, "Precondition Failed", "An If-Match / If-Unmodified-Since condition didn't hold."],
  [413, "Content Too Large", "The upload/body is bigger than the server allows."],
  [414, "URI Too Long", "The URL is too long (often a huge query string)."],
  [415, "Unsupported Media Type", "The body's Content-Type isn't accepted (e.g. sending form data to a JSON API)."],
  [416, "Range Not Satisfiable", "The requested Range is outside the file."],
  [417, "Expectation Failed", "The Expect header can't be met."],
  [418, "I'm a teapot", "An April Fools' joke (RFC 2324), sometimes used for refusing bots."],
  [421, "Misdirected Request", "The request reached a server that can't answer for this host (HTTP/2 connection reuse)."],
  [422, "Unprocessable Content", "Well-formed but semantically wrong (validation errors)."],
  [423, "Locked", "WebDAV: the resource is locked."],
  [424, "Failed Dependency", "WebDAV: an earlier request this one depended on failed."],
  [425, "Too Early", "The server won't risk replaying a TLS early-data request."],
  [426, "Upgrade Required", "Switch to another protocol (see Upgrade header)."],
  [428, "Precondition Required", "The server requires conditional requests (If-Match) to avoid lost updates."],
  [429, "Too Many Requests", "Rate limited. Slow down; check Retry-After."],
  [431, "Request Header Fields Too Large", "Headers are too big (often oversized cookies)."],
  [451, "Unavailable For Legal Reasons", "Blocked for legal reasons (censorship, court order)."],
  [500, "Internal Server Error", "The server crashed or hit an unhandled error. Check the server logs."],
  [501, "Not Implemented", "The server doesn't support this feature/method."],
  [502, "Bad Gateway", "A proxy/load balancer got a bad answer from the app server behind it (app down or crashing)."],
  [503, "Service Unavailable", "Overloaded or down for maintenance. Try later; may include Retry-After."],
  [504, "Gateway Timeout", "A proxy waited too long for the app server behind it."],
  [505, "HTTP Version Not Supported", "The server doesn't support this HTTP version."],
  [506, "Variant Also Negotiates", "Server misconfiguration in content negotiation."],
  [507, "Insufficient Storage", "WebDAV: the server is out of space."],
  [508, "Loop Detected", "WebDAV: infinite loop while processing."],
  [510, "Not Extended", "Further extensions are required."],
  [511, "Network Authentication Required", "Log in to the network first (captive portal, hotel Wi-Fi)."],
  [419, "Page Expired", "Some web frameworks: the CSRF (form) token expired.", true],
  [420, "Enhance Your Calm", "An old social-network API's rate limit (use 429 today).", true],
  [440, "Login Time-out", "Some Windows web servers: the session expired.", true],
  [444, "No Response", "Some web servers: closed the connection without a response.", true],
  [449, "Retry With", "Some Windows web servers: retry after doing the requested action.", true],
  [494, "Request Header Too Large", "Some web servers' variant of 431.", true],
  [495, "SSL Certificate Error", "Some web servers: invalid client certificate.", true],
  [496, "SSL Certificate Required", "Some web servers: no client certificate.", true],
  [497, "HTTP Request Sent to HTTPS Port", "Some web servers: plain HTTP sent to the HTTPS port.", true],
  [499, "Client Closed Request", "Some web servers: the client gave up before the server answered.", true],
  [509, "Bandwidth Limit Exceeded", "Hosting bandwidth quota used up.", true],
  [520, "Web Server Returned an Unknown Error", "Some CDNs: the origin returned something unexpected.", true],
  [521, "Web Server Is Down", "Some CDNs: the origin refused the connection.", true],
  [522, "Connection Timed Out", "Some CDNs: couldn't reach the origin in time.", true],
  [523, "Origin Is Unreachable", "Some CDNs: no route to the origin.", true],
  [524, "A Timeout Occurred", "Some CDNs: connected but the origin took too long.", true],
  [525, "SSL Handshake Failed", "Some CDNs: TLS handshake with the origin failed.", true],
  [526, "Invalid SSL Certificate", "Some CDNs: the origin's certificate is invalid.", true],
  [530, "Site Frozen / Origin DNS Error", "Some hosts and CDNs: the site is frozen or the origin's DNS failed.", true],
  [598, "Network Read Timeout Error", "Some proxies: read timeout.", true],
];
export const statusClass = (c) => ({ 1: "Informational", 2: "Success", 3: "Redirect", 4: "Client error", 5: "Server error" })[String(c)[0]] || "";

// [extension(s), mime, description]
export const MIME = [
  ["html htm", "text/html", "Web page"], ["css", "text/css", "Stylesheet"], ["js mjs", "text/javascript", "JavaScript"], ["json", "application/json", "JSON data"],
  ["jsonld", "application/ld+json", "JSON-LD"], ["map", "application/json", "Source map"], ["webmanifest", "application/manifest+json", "Web app manifest"],
  ["xml", "application/xml", "XML"], ["xhtml", "application/xhtml+xml", "XHTML"], ["txt", "text/plain", "Plain text"], ["csv", "text/csv", "Comma-separated values"],
  ["tsv", "text/tab-separated-values", "Tab-separated values"], ["md markdown", "text/markdown", "Markdown"], ["ics", "text/calendar", "Calendar (iCalendar)"],
  ["vcf vcard", "text/vcard", "Contact card"], ["rtf", "application/rtf", "Rich text"], ["yaml yml", "application/yaml", "YAML"], ["toml", "application/toml", "TOML"],
  ["wasm", "application/wasm", "WebAssembly"], ["pdf", "application/pdf", "PDF document"], ["rss", "application/rss+xml", "RSS feed"], ["atom", "application/atom+xml", "Atom feed"],
  ["png", "image/png", "PNG image"], ["jpg jpeg jfif", "image/jpeg", "JPEG image"], ["gif", "image/gif", "GIF image"], ["webp", "image/webp", "WebP image"],
  ["avif", "image/avif", "AVIF image"], ["svg svgz", "image/svg+xml", "SVG vector image"], ["ico", "image/vnd.microsoft.icon", "Icon (also image/x-icon)"],
  ["bmp", "image/bmp", "Bitmap image"], ["tif tiff", "image/tiff", "TIFF image"], ["heic", "image/heic", "HEIC photo"], ["heif", "image/heif", "HEIF image"],
  ["jxl", "image/jxl", "JPEG XL"], ["apng", "image/apng", "Animated PNG"], ["psd", "image/vnd.adobe.photoshop", "Layered image (PSD)"],
  ["mp3", "audio/mpeg", "MP3 audio"], ["m4a", "audio/mp4", "AAC/ALAC audio"], ["aac", "audio/aac", "AAC audio"], ["ogg oga", "audio/ogg", "Ogg audio"],
  ["opus", "audio/opus", "Opus audio"], ["wav", "audio/wav", "WAV audio"], ["flac", "audio/flac", "FLAC audio"], ["weba", "audio/webm", "WebM audio"],
  ["mid midi", "audio/midi", "MIDI"], ["aif aiff", "audio/aiff", "AIFF audio"], ["mp4 m4v", "video/mp4", "MP4 video"], ["webm", "video/webm", "WebM video"],
  ["ogv", "video/ogg", "Ogg video"], ["mov", "video/quicktime", "QuickTime video"], ["avi", "video/x-msvideo", "AVI video"], ["mkv", "video/x-matroska", "Matroska video"],
  ["mpeg mpg", "video/mpeg", "MPEG video"], ["ts", "video/mp2t", "MPEG transport stream"], ["3gp", "video/3gpp", "3GPP video"], ["m3u8", "application/vnd.apple.mpegurl", "HLS playlist"],
  ["mpd", "application/dash+xml", "DASH manifest"], ["vtt", "text/vtt", "WebVTT subtitles"], ["srt", "application/x-subrip", "SubRip subtitles"],
  ["woff", "font/woff", "Web font"], ["woff2", "font/woff2", "Web font 2"], ["ttf", "font/ttf", "TrueType font"], ["otf", "font/otf", "OpenType font"],
  ["eot", "application/vnd.ms-fontobject", "Embedded OpenType"], ["zip", "application/zip", "ZIP archive"], ["gz", "application/gzip", "Gzip"],
  ["tar", "application/x-tar", "Tar archive"], ["tgz", "application/gzip", "Gzipped tar"], ["bz2", "application/x-bzip2", "Bzip2"], ["xz", "application/x-xz", "XZ"],
  ["7z", "application/x-7z-compressed", "7-Zip"], ["rar", "application/vnd.rar", "RAR"], ["zst", "application/zstd", "Zstandard"],
  ["doc", "application/msword", "Word-processor document (old binary)"], ["docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "Word-processor document (Office Open XML)"],
  ["xls", "application/vnd.ms-excel", "Spreadsheet (old binary)"], ["xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Spreadsheet (Office Open XML)"],
  ["ppt", "application/vnd.ms-powerpoint", "Slides (old binary)"], ["pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation", "Slides (Office Open XML)"],
  ["odt", "application/vnd.oasis.opendocument.text", "OpenDocument text"], ["ods", "application/vnd.oasis.opendocument.spreadsheet", "OpenDocument sheet"],
  ["odp", "application/vnd.oasis.opendocument.presentation", "OpenDocument slides"], ["epub", "application/epub+zip", "EPUB ebook"],
  ["mobi", "application/x-mobipocket-ebook", "Ebook (MOBI)"], ["azw3", "application/vnd.amazon.ebook", "Ebook (AZW3)"], ["apk", "application/vnd.android.package-archive", "Phone app package (APK)"],
  ["exe dll", "application/vnd.microsoft.portable-executable", "Program / library (PE)"], ["msi", "application/x-msi", "Installer package (MSI)"],
  ["dmg", "application/x-apple-diskimage", "Disk image (DMG)"], ["deb", "application/vnd.debian.binary-package", "Debian package"],
  ["rpm", "application/x-rpm", "RPM package"], ["jar", "application/java-archive", "Java archive"], ["iso", "application/x-iso9660-image", "Disc image"],
  ["bin", "application/octet-stream", "Arbitrary binary (download)"], ["sh", "application/x-sh", "Shell script"], ["py", "text/x-python", "Python"],
  ["php", "application/x-httpd-php", "PHP"], ["java", "text/x-java-source", "Java source"], ["c h", "text/x-c", "C source"], ["sql", "application/sql", "SQL"],
  ["gpx", "application/gpx+xml", "GPS track"], ["kml", "application/vnd.google-earth.kml+xml", "KML"], ["kmz", "application/vnd.google-earth.kmz", "KMZ"],
  ["geojson", "application/geo+json", "GeoJSON"], ["glb", "model/gltf-binary", "3D model (glTF binary)"], ["gltf", "model/gltf+json", "3D model (glTF)"],
  ["stl", "model/stl", "3D print model"], ["obj", "model/obj", "3D model (OBJ)"], ["usdz", "model/vnd.usdz+zip", "AR model (USDZ)"],
  ["eml", "message/rfc822", "Email message"],
  ["msg", "application/vnd.ms-outlook", "Email message (MSG)"], ["pages", "application/vnd.apple.pages", "Word-processor document (Pages)"], ["numbers", "application/vnd.apple.numbers", "Spreadsheet (Numbers)"],
  ["key", "application/vnd.apple.keynote", "Slides (Keynote)"], ["xlsm", "application/vnd.ms-excel.sheet.macroEnabled.12", "Spreadsheet with macros"], ["dotx", "application/vnd.openxmlformats-officedocument.wordprocessingml.template", "Word template"],
  ["ai", "application/postscript", "Illustrator / PostScript"], ["eps ps", "application/postscript", "PostScript"], ["dwg", "image/vnd.dwg", "AutoCAD drawing"], ["dxf", "image/vnd.dxf", "CAD exchange"],
  ["raw dng", "image/x-adobe-dng", "Camera RAW (DNG)"], ["cr2", "image/x-canon-cr2", "Camera RAW (CR2)"], ["nef", "image/x-nikon-nef", "Camera RAW (NEF)"], ["amr", "audio/amr", "AMR voice"],
  ["wma", "audio/x-ms-wma", "WMA audio"], ["wmv", "video/x-ms-wmv", "WMV video"], ["flv", "video/x-flv", "FLV video"], ["ini", "text/plain", "Settings file"],
  ["log", "text/plain", "Log file"], ["pem crt", "application/x-pem-file", "Certificate (PEM)"], ["der cer", "application/pkix-cert", "Certificate (DER)"], ["p12 pfx", "application/x-pkcs12", "Certificate bundle"],
  ["pkpass", "application/vnd.apple.pkpass", "Wallet pass"], ["sqlite db", "application/vnd.sqlite3", "SQLite database"], ["parquet", "application/vnd.apache.parquet", "Parquet data"], ["torrent", "application/x-bittorrent", "BitTorrent"], ["swf", "application/x-shockwave-flash", "Flash (obsolete)"],
  ["", "multipart/form-data", "Form upload with files"], ["", "application/x-www-form-urlencoded", "Normal HTML form body"], ["", "text/event-stream", "Server-sent events"],
  ["", "application/problem+json", "API error details (RFC 9457)"], ["", "application/graphql-response+json", "GraphQL response"], ["", "multipart/byteranges", "Several ranges of a file"],
];

// [name, kind: req|res|both|sec, explanation]
export const HEADERS = [
  ["Accept", "req", "Formats the client can handle, e.g. application/json."], ["Accept-Encoding", "req", "Compression the client supports (gzip, br, zstd)."],
  ["Accept-Language", "req", "Preferred languages."], ["Authorization", "req", "Credentials, e.g. Bearer <token> or Basic <base64>."],
  ["Cache-Control", "both", "Caching rules: max-age, no-store, no-cache, private, immutable…"], ["Content-Type", "both", "Format of the body (MIME type, charset)."],
  ["Content-Length", "both", "Body size in bytes."], ["Content-Encoding", "res", "Compression used on the body."], ["Content-Disposition", "res", "inline or attachment; filename=… (forces a download)."],
  ["Cookie", "req", "Cookies sent back to the server."], ["Set-Cookie", "res", "Stores a cookie (use Secure; HttpOnly; SameSite)."],
  ["ETag", "res", "Version tag of a resource for caching / If-None-Match."], ["If-None-Match", "req", "Only send if the ETag changed (→ 304)."],
  ["Last-Modified", "res", "When the resource last changed."], ["If-Modified-Since", "req", "Only send if changed since this date."],
  ["Location", "res", "Where a redirect (3xx) or new resource (201) is."], ["Host", "req", "Which site on the server is wanted."],
  ["Origin", "req", "Origin of a cross-site or POST request (CORS)."], ["Referer", "req", "Page that linked here (misspelling is official)."],
  ["User-Agent", "req", "Client software description (see User-agent parser)."], ["Range", "req", "Ask for part of a file (bytes=0-1023)."],
  ["Retry-After", "res", "When to try again (429/503)."], ["Vary", "res", "Which request headers change the response (for caches)."],
  ["Access-Control-Allow-Origin", "res", "CORS: which origins may read the response."], ["Access-Control-Allow-Methods", "res", "CORS: allowed methods for preflights."],
  ["Access-Control-Allow-Headers", "res", "CORS: allowed request headers."], ["Access-Control-Allow-Credentials", "res", "CORS: allow cookies/auth cross-site."],
  ["Strict-Transport-Security", "sec", "HSTS: always use HTTPS for this site (max-age; includeSubDomains; preload)."],
  ["Content-Security-Policy", "sec", "Which sources scripts, styles, images… may load from. Main defence against XSS."],
  ["X-Content-Type-Options", "sec", "nosniff: browsers must trust Content-Type."], ["X-Frame-Options", "sec", "DENY/SAMEORIGIN: stop clickjacking (CSP frame-ancestors replaces it)."],
  ["Referrer-Policy", "sec", "How much of the URL is sent as Referer (strict-origin-when-cross-origin is a good default)."],
  ["Permissions-Policy", "sec", "Turn off powerful features (camera, geolocation…) for the page and iframes."],
  ["Cross-Origin-Opener-Policy", "sec", "Isolate the window from cross-origin popups (same-origin)."], ["Cross-Origin-Embedder-Policy", "sec", "require-corp: needed with COOP for SharedArrayBuffer."],
  ["Cross-Origin-Resource-Policy", "sec", "Who may embed this resource (same-site, same-origin, cross-origin)."],
  ["Upgrade-Insecure-Requests", "req", "The browser prefers HTTPS."], ["Sec-Fetch-Site", "req", "Fetch metadata: same-origin, same-site, cross-site, none."],
  ["Sec-Fetch-Mode", "req", "Fetch metadata: navigate, cors, no-cors…"], ["X-Forwarded-For", "req", "Original client IP behind proxies (not trustworthy unless set by your proxy)."],
  ["Forwarded", "req", "Standard version of X-Forwarded-*."], ["Server-Timing", "res", "Server-side timing metrics shown in DevTools."],
  ["Link", "res", "Preload/preconnect hints, pagination links."], ["Alt-Svc", "res", "Advertises HTTP/3 or other endpoints."], ["Connection", "both", "keep-alive / close (HTTP/1.1 only)."],
  ["Transfer-Encoding", "res", "chunked: body sent in pieces (HTTP/1.1)."], ["WWW-Authenticate", "res", "How to authenticate (with 401)."], ["Allow", "res", "Methods allowed on this URL (with 405)."],
  ["Expires", "res", "Old-style cache expiry date (Cache-Control wins)."], ["Age", "res", "Seconds the response has been in a cache."], ["DNT", "req", "Do Not Track (deprecated)."],
  ["Sec-GPC", "req", "Global Privacy Control: opt out of sale/sharing of data."],
];

/* =============================================================== user agent */
const ver = (s, re) => { const m = re.exec(s); return m ? m[1].replace(/_/g, ".") : ""; };
export function parseUA(ua = "") {
  const s = String(ua);
  const r = { browser: "", version: "", engine: "", os: "", osVersion: "", device: "desktop", vendor: "", model: "", bot: false };
  // Bots
  const bot = /(googlebot|bingbot|duckduckbot|baiduspider|yandex(?:bot)?|slurp|facebookexternalhit|twitterbot|linkedinbot|applebot|ahrefsbot|semrushbot|gptbot|claudebot|ccbot|bytespider|petalbot|discordbot|telegrambot|whatsapp|slackbot|pinterest(?:bot)?|mj12bot|dotbot|crawler|spider|bot\b)[\/ ]?([\d.]*)/i.exec(s);
  if (bot) { r.bot = true; r.device = "bot"; r.browser = bot[1].replace(/^./, (c) => c.toUpperCase()); r.version = bot[2] || ""; }
  if (/\b(curl|wget|python-requests|okhttp|go-http-client|axios|node-fetch|postmanruntime|httpie|java)\/([\d.]+)/i.test(s)) {
    const m = /\b(curl|wget|python-requests|okhttp|go-http-client|axios|node-fetch|postmanruntime|httpie|java)\/([\d.]+)/i.exec(s);
    r.browser = m[1]; r.version = m[2]; r.device = "tool"; return r;
  }
  // Engine
  if (/Gecko\/\d/.test(s) && /Firefox|rv:/.test(s) && !/like Gecko/.test(s)) r.engine = "Gecko";
  else if (/AppleWebKit/.test(s)) r.engine = /Chrome|Chromium|CriOS|Edg|OPR|SamsungBrowser/.test(s) && !/CriOS|EdgiOS|FxiOS|OPiOS/.test(s) ? "Blink" : "WebKit";
  else if (/Trident|MSIE/.test(s)) r.engine = "Trident";
  else if (/Presto/.test(s)) r.engine = "Presto";
  // OS
  let m;
  if ((m = /Windows NT ([\d.]+)/.exec(s))) {
    r.os = "Windows";
    r.osVersion = { "10.0": "10 or 11", "6.3": "8.1", "6.2": "8", "6.1": "7", "6.0": "Vista", "5.1": "XP", "5.2": "XP x64" }[m[1]] || m[1];
  } else if (/Windows Phone/.test(s)) { r.os = "Windows Phone"; r.osVersion = ver(s, /Windows Phone (?:OS )?([\d.]+)/); r.device = "phone"; }
  else if ((m = /(iPhone|iPad|iPod)(?:.*?OS ([\d_]+))?/.exec(s))) { r.os = m[1] === "iPad" ? "iPadOS" : "iOS"; r.osVersion = (m[2] || "").replace(/_/g, "."); r.vendor = "Apple"; r.model = m[1]; r.device = m[1] === "iPad" ? "tablet" : "phone"; }
  else if (/CrOS/.test(s)) { r.os = "ChromeOS"; r.osVersion = ver(s, /CrOS \S+ ([\d.]+)/); }
  else if ((m = /Android(?: ([\d.]+))?/.exec(s))) {
    r.os = "Android"; r.osVersion = m[1] || "";
    r.device = /Mobile/.test(s) ? "phone" : "tablet";
    const mm = /Android[^;)]*;(?: [a-z]{2}[-_][A-Za-z]{2};)? ([^;)]+?)(?: Build\/[^;)]*)?\)/.exec(s);
    if (mm && !/^(wv|K|Linux|U)$/.test(mm[1].trim())) r.model = mm[1].trim();
    if (/^SM-|Galaxy/i.test(r.model)) r.vendor = "Samsung"; else if (/^Pixel/i.test(r.model)) r.vendor = "Google"; else if (/^(Redmi|Mi |M\d{4}|2\d{3})/i.test(r.model)) r.vendor = "Xiaomi";
    else if (/^(HUAWEI|[A-Z]{3}-L\d)/.test(r.model)) r.vendor = "Huawei"; else if (/OnePlus|^(CPH|IN20|LE21|KB20)/i.test(r.model)) r.vendor = "OnePlus/Oppo"; else if (/moto/i.test(r.model)) r.vendor = "Motorola";
    else if (/^Quest|Oculus/i.test(r.model) || /OculusBrowser/.test(s)) { r.vendor = "Meta"; }
  } else if ((m = /Mac OS X ([\d_.]+)/.exec(s)) || /Macintosh/.test(s)) { r.os = "macOS"; r.osVersion = m ? m[1].replace(/_/g, ".") : ""; r.vendor = "Apple"; }
  else if (/Tizen/.test(s)) { r.os = "Tizen"; r.osVersion = ver(s, /Tizen ([\d.]+)/); }
  else if (/Web0S|webOS/.test(s)) { r.os = "webOS"; }
  else if (/PlayStation/.test(s)) { r.os = "PlayStation"; r.osVersion = ver(s, /PlayStation \w+\/([\d.]+)/); }
  else if (/Xbox/.test(s)) { r.os = "Xbox"; }
  else if (/Nintendo/.test(s)) { r.os = "Nintendo"; }
  else if (/Linux/.test(s)) { r.os = /Ubuntu/.test(s) ? "Ubuntu" : /Fedora/.test(s) ? "Fedora" : "Linux"; }
  // Device type overrides
  if (/OculusBrowser|Quest|Pico|VR\b|SamsungBrowser\/[\d.]+ .*VR/.test(s)) { r.device = "vr"; r.vendor = r.vendor || (/Pico/.test(s) ? "Pico" : "Meta"); if (/Quest ?\d?/.test(s)) r.model = /Quest ?\w*/.exec(s)[0]; }
  else if (/SmartTV|SMART-TV|HbbTV|Tizen.*TV|Web0S|webOS.*TV|AppleTV|GoogleTV|Android TV|AFT[A-Z]|BRAVIA|CrKey|Roku/i.test(s)) { r.device = "tv"; if (/AFT[A-Z]/.test(s)) { r.vendor = "Amazon"; r.model = "Fire TV"; } else if (/CrKey/.test(s)) { r.vendor = "Google"; r.model = "Chromecast"; } else if (/Roku/.test(s)) r.vendor = "Roku"; else if (/Tizen|SAMSUNG/i.test(s)) r.vendor = "Samsung"; else if (/Web0S|webOS/.test(s)) r.vendor = "LG"; }
  else if (/PlayStation|Xbox|Nintendo/.test(s)) r.device = "console";
  else if (/Kindle|Silk/.test(s)) { r.device = "tablet"; r.vendor = "Amazon"; }
  if (r.bot) return r;
  // Browser (order matters)
  const B = [
    ["Edge", /Edg(?:e|A|iOS)?\/([\d.]+)/], ["Opera", /(?:OPR|OPiOS|Opera)\/([\d.]+)/], ["Oculus Browser", /OculusBrowser\/([\d.]+)/], ["Samsung Internet", /SamsungBrowser\/([\d.]+)/], ["Vivaldi", /Vivaldi\/([\d.]+)/],
    ["Yandex", /YaBrowser\/([\d.]+)/], ["UC Browser", /UCBrowser\/([\d.]+)/], ["Brave", /Brave\/([\d.]+)/],
    ["Silk", /Silk\/([\d.]+)/], ["DuckDuckGo", /DuckDuckGo\/([\d.]+)/], ["Firefox", /(?:Firefox|FxiOS)\/([\d.]+)/], ["Chrome", /(?:Chrome|CriOS)\/([\d.]+)/],
    ["Internet Explorer", /(?:MSIE |rv:)([\d.]+)\) like Gecko|MSIE ([\d.]+)/], ["Safari", /Version\/([\d.]+).*Safari/],
  ];
  for (const [name, re] of B) { const x = re.exec(s); if (x) { r.browser = name; r.version = x[1] || x[2] || ""; break; } }
  if (!r.browser && /Safari/.test(s) && r.engine === "WebKit") r.browser = "Safari";
  if (!r.browser && /AppleWebKit/.test(s) && (r.os === "iOS" || r.os === "iPadOS")) r.browser = "WebView (iOS app)";
  if (/; wv\)/.test(s)) r.browser = "Android WebView";
  if (r.browser === "Internet Explorer") r.engine = "Trident";
  return r;
}

/* ===================================================================== IPv4 */
export function parseIPv4(s) {
  const p = String(s).trim().split(".");
  if (p.length !== 4 || p.some((x) => !/^\d{1,3}$/.test(x) || +x > 255)) return null;
  return ((+p[0] << 24) | (+p[1] << 16) | (+p[2] << 8) | +p[3]) >>> 0;
}
export const ipv4ToString = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");
export const prefixToMask = (p) => (p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0);
export function maskToPrefix(m) {
  const n = typeof m === "number" ? m : parseIPv4(m);
  if (n == null) return null;
  const inv = ~n >>> 0;
  if ((inv & (inv + 1)) !== 0) return null; // not contiguous
  let c = 0; for (let x = n; x; x = (x << 1) >>> 0) c++;
  return c;
}
export const toBinary32 = (n) => n.toString(2).padStart(32, "0").replace(/(.{8})(?!$)/g, "$1.");
export function ipv4Kind(n) {
  const a = n >>> 24, b = (n >>> 16) & 255;
  if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return "Private (RFC 1918)";
  if (a === 127) return "Loopback";
  if (a === 169 && b === 254) return "Link-local (APIPA)";
  if (a === 100 && b >= 64 && b <= 127) return "Carrier-grade NAT (RFC 6598)";
  if (a >= 224 && a <= 239) return "Multicast";
  if (n === 0xffffffff) return "Broadcast";
  if (a >= 240) return "Reserved";
  if (a === 0) return "\"This network\"";
  if ((a === 192 && b === 0 && ((n >>> 8) & 255) === 2) || (a === 198 && b === 51 && ((n >>> 8) & 255) === 100) || (a === 203 && b === 0 && ((n >>> 8) & 255) === 113)) return "Documentation (TEST-NET)";
  if (a === 198 && (b === 18 || b === 19)) return "Benchmarking";
  return "Public";
}
export const ipv4Class = (n) => { const a = n >>> 24; return a < 128 ? "A" : a < 192 ? "B" : a < 224 ? "C" : a < 240 ? "D (multicast)" : "E (reserved)"; };

// "192.168.1.10/24", "192.168.1.10 255.255.255.0" or a bare address (= /32).
export function parseCIDR4(s) {
  const t = String(s).trim();
  let m = /^([\d.]+)\s*(?:\/\s*(\d{1,2})|\s+([\d.]+))?$/.exec(t);
  if (!m) throw new Error("Type an IPv4 address with a prefix, like 192.168.1.10/24.");
  const ip = parseIPv4(m[1]);
  if (ip == null) throw new Error(`"${m[1]}" isn't a valid IPv4 address.`);
  let prefix = 32;
  if (m[2] != null) { prefix = +m[2]; if (prefix > 32) throw new Error("The prefix must be 0-32."); }
  else if (m[3]) { prefix = maskToPrefix(m[3]); if (prefix == null) throw new Error(`"${m[3]}" isn't a valid subnet mask.`); }
  return { ip, prefix };
}
export function subnet4(s) {
  const { ip, prefix } = typeof s === "string" ? parseCIDR4(s) : s;
  const mask = prefixToMask(prefix), wildcard = ~mask >>> 0;
  const network = (ip & mask) >>> 0, broadcast = (network | wildcard) >>> 0;
  const total = 2 ** (32 - prefix);
  let first, last, usable;
  if (prefix === 32) { first = last = network; usable = 1; }
  else if (prefix === 31) { first = network; last = broadcast; usable = 2; } // RFC 3021 point-to-point
  else { first = network + 1; last = broadcast - 1; usable = total - 2; }
  return { ip, prefix, mask, wildcard, network, broadcast, first, last, total, usable, kind: ipv4Kind(ip), cls: ipv4Class(ip),
    cidr: `${ipv4ToString(network)}/${prefix}` };
}
export function inSubnet4(addr, cidr) {
  const ip = parseIPv4(addr); if (ip == null) throw new Error(`"${addr}" isn't a valid IPv4 address.`);
  const s = subnet4(cidr);
  return ((ip & s.mask) >>> 0) === s.network;
}
// Split into subnets with a longer prefix. Capped at `max` results.
export function split4(cidr, newPrefix, max = 256) {
  const s = subnet4(cidr);
  if (newPrefix < s.prefix || newPrefix > 32) throw new Error(`The new prefix must be between /${s.prefix} and /32.`);
  const count = 2 ** (newPrefix - s.prefix), size = 2 ** (32 - newPrefix), out = [];
  for (let i = 0; i < Math.min(count, max); i++) out.push(subnet4({ ip: (s.network + i * size) >>> 0, prefix: newPrefix }));
  return { count, list: out };
}
export const prefixForCount = (n) => Math.ceil(Math.log2(Math.max(1, n)));

/* ===================================================================== IPv6 */
export function parseIPv6(s) {
  let t = String(s).trim().replace(/^\[|\]$/g, "").replace(/%.*$/, "");
  if (!t || !/^[0-9a-f:.]+$/i.test(t)) return null;
  // Embedded IPv4 at the end
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(t);
  if (v4) { const n = parseIPv4(v4[1]); if (n == null) return null; t = t.slice(0, -v4[1].length) + ((n >>> 16).toString(16)) + ":" + ((n & 0xffff).toString(16)); }
  const dbl = t.split("::");
  if (dbl.length > 2) return null;
  const head = dbl[0] ? dbl[0].split(":") : [], tail = dbl.length === 2 && dbl[1] ? dbl[1].split(":") : [];
  if ([...head, ...tail].some((g) => !/^[0-9a-f]{1,4}$/i.test(g))) return null;
  const fill = 8 - head.length - tail.length;
  if (dbl.length === 1 ? fill !== 0 : fill < 1) return null;
  const groups = [...head, ...Array(dbl.length === 2 ? fill : 0).fill("0"), ...tail];
  return groups.reduce((acc, g) => (acc << 16n) | BigInt(parseInt(g, 16)), 0n);
}
export const ipv6Groups = (n) => Array.from({ length: 8 }, (_, i) => Number((n >> BigInt((7 - i) * 16)) & 0xffffn));
export const ipv6Expand = (n) => ipv6Groups(n).map((g) => g.toString(16).padStart(4, "0")).join(":");
// RFC 5952: lowercase, no leading zeros, longest run (≥2) of zero groups → "::" (first if tied).
export function ipv6Compress(n) {
  const g = ipv6Groups(n);
  let best = -1, bestLen = 0;
  for (let i = 0; i < 8;) {
    if (g[i] !== 0) { i++; continue; }
    let j = i; while (j < 8 && g[j] === 0) j++;
    if (j - i > bestLen && j - i >= 2) { best = i; bestLen = j - i; }
    i = j;
  }
  const hex = g.map((x) => x.toString(16));
  if (best < 0) return hex.join(":");
  return hex.slice(0, best).join(":") + "::" + hex.slice(best + bestLen).join(":");
}
export function ipv6Kind(n) {
  const top = Number(n >> 112n);
  if (n === 0n) return "Unspecified (::)";
  if (n === 1n) return "Loopback (::1)";
  if (n >> 32n === 0xffffn) return "IPv4-mapped";
  if (n >> 96n === 0x0064ff9bn) return "IPv4/IPv6 translation (64:ff9b::/96)";
  if ((top & 0xff00) === 0xff00) return "Multicast";
  if ((top & 0xffc0) === 0xfe80) return "Link-local";
  if ((top & 0xfe00) === 0xfc00) return "Unique local (ULA, private)";
  if (n >> 96n === 0x20010db8n) return "Documentation (2001:db8::/32)";
  if (top === 0x2002) return "6to4";
  if (n >> 96n === 0x20010000n) return "Teredo";
  if ((top & 0xe000) === 0x2000) return "Global unicast";
  return "Reserved";
}
export function subnet6(s) {
  const m = /^\s*([^/\s]+)\s*(?:\/\s*(\d{1,3}))?\s*$/.exec(String(s));
  if (!m) throw new Error("Type an IPv6 address like 2001:db8::1/64.");
  const ip = parseIPv6(m[1]);
  if (ip == null) throw new Error(`"${m[1]}" isn't a valid IPv6 address.`);
  const prefix = m[2] != null ? +m[2] : 128;
  if (prefix > 128) throw new Error("The prefix must be 0-128.");
  const all = (1n << 128n) - 1n, hostBits = BigInt(128 - prefix);
  const mask = (all >> hostBits) << hostBits;
  const network = ip & mask, last = network | (all ^ mask);
  const v4 = ip >> 32n === 0xffffn ? ipv4ToString(Number(ip & 0xffffffffn)) : null;
  return { ip, prefix, network, last, count: 1n << hostBits, kind: ipv6Kind(ip), v4,
    compressed: ipv6Compress(ip), expanded: ipv6Expand(ip), cidr: `${ipv6Compress(network)}/${prefix}`, mask: ipv6Compress(mask) };
}
export function inSubnet6(addr, cidr) {
  const ip = parseIPv6(addr); if (ip == null) throw new Error(`"${addr}" isn't a valid IPv6 address.`);
  const s = subnet6(cidr), hb = BigInt(128 - s.prefix);
  return ip >> hb === s.network >> hb;
}
export function fmtBig(n) { return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","); }

/* ==================================================================== chmod */
// mode: number 0-0o7777. Returns symbolic like "rwsr-xr-t".
export function modeToSymbolic(mode) {
  const bit = (b, c) => (mode & b ? c : "-");
  let s = bit(0o400, "r") + bit(0o200, "w") + bit(0o100, "x") + bit(0o40, "r") + bit(0o20, "w") + bit(0o10, "x") + bit(0o4, "r") + bit(0o2, "w") + bit(0o1, "x");
  const a = s.split("");
  if (mode & 0o4000) a[2] = a[2] === "x" ? "s" : "S";
  if (mode & 0o2000) a[5] = a[5] === "x" ? "s" : "S";
  if (mode & 0o1000) a[8] = a[8] === "x" ? "t" : "T";
  return a.join("");
}
export function symbolicToMode(sym) {
  let s = String(sym).trim();
  if (s.length === 10) s = s.slice(1); // drop file type char (-, d, l)
  if (!/^[r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-]$/.test(s)) throw new Error("Symbolic permissions look like rwxr-xr-x (9 characters).");
  let m = 0;
  const bits = [0o400, 0o200, 0o100, 0o40, 0o20, 0o10, 0o4, 0o2, 0o1];
  for (let i = 0; i < 9; i++) if (s[i] !== "-" && s[i] !== "S" && s[i] !== "T") m |= bits[i];
  if (/[sS]/.test(s[2])) m |= 0o4000;
  if (/[sS]/.test(s[5])) m |= 0o2000;
  if (/[tT]/.test(s[8])) m |= 0o1000;
  return m;
}
export function parseOctal(s) {
  const t = String(s).trim().replace(/^0o/i, "");
  if (!/^[0-7]{1,4}$/.test(t)) throw new Error("Octal permissions are 3 or 4 digits from 0-7, like 755 or 4755.");
  return parseInt(t, 8);
}
export const modeToOctal = (m) => (m > 0o777 ? m.toString(8).padStart(4, "0") : m.toString(8).padStart(3, "0"));
export function modeToUGO(m) {
  const part = (shift, special, sp) => {
    let p = (m >> shift) & 7, s = (p & 4 ? "r" : "") + (p & 2 ? "w" : "") + (p & 1 ? "x" : "");
    if (m & special) s += sp;
    return s;
  };
  return `u=${part(6, 0o4000, "s")},g=${part(3, 0o2000, "s")},o=${part(0, 0o1000, "t")}`;
}

/* ============================================================ regex library */
// Regex library: [name, pattern, flags, what it matches, caveat, sample text].
export const REGEX_LIB = [
  ["Email address", "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}", "g", "Practical check for normal addresses.", "Full RFC 5322 is far more permissive; confirm by sending an email.", "ada@example.com, bad@, grace.hopper+navy@mail.co.uk"],
  ["URL (http/https)", "https?:\\/\\/[^\\s/$.?#][^\\s]*?(?=[.,;:!?)\\]'\"]*(?:\\s|$))", "gi", "Links starting with http:// or https://.", "Punctuation right after a link (. , ; : ! ? ) ] quotes) is left out.", "See https://example.com/path?q=1 or http://x.org."],
  ["Domain name", "\\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,}\\b", "gi", "Host names like sub.example.co.uk.", "Doesn't check that the domain exists.", "example.com mail.server.co.uk not_a_domain"],
  ["IPv4 address", "\\b(?:(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\b", "g", "Four numbers 0-255 separated by dots.", "", "192.168.1.1 256.1.1.1 10.0.0.254"],
  ["IPv6 address (common forms)", "(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|(?:[0-9a-fA-F]{1,4}:){1,7}:|(?:[0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|::(?:[0-9a-fA-F]{1,4}:){0,5}[0-9a-fA-F]{1,4}|::1?", "g", "Full and :: compressed IPv6 addresses.", "Validate exactly with the IP subnet calculator.", "2001:db8::1 fe80::1 ::1"],
  ["MAC address", "\\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\\b", "g", "Six hex pairs with : or -.", "", "00:1A:2B:3C:4D:5E 00-1a-2b-3c-4d-5e"],
  ["UUID", "\\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\b", "gi", "UUID v1-v8 with hyphens.", "", "550e8400-e29b-41d4-a716-446655440000"],
  ["Hex colour", "#(?:[0-9a-fA-F]{3,4}){1,2}\\b", "g", "#rgb, #rgba, #rrggbb, #rrggbbaa.", "", "#fff #2f6fed #12345678 #12"],
  ["ISO date (YYYY-MM-DD)", "\\b\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])\\b", "g", "Dates like 2026-12-31.", "Accepts 2026-02-31; check real dates in code.", "2026-12-31 2026-13-01"],
  ["US date (MM/DD/YYYY)", "\\b(?:0?[1-9]|1[0-2])\\/(?:0?[1-9]|[12]\\d|3[01])\\/\\d{4}\\b", "g", "Month first.", "", "12/31/2026 1/5/2025"],
  ["European date (DD/MM/YYYY)", "\\b(?:0?[1-9]|[12]\\d|3[01])[\\/.](?:0?[1-9]|1[0-2])[\\/.]\\d{4}\\b", "g", "Day first, / or . separators.", "", "31/12/2026 05.01.2025"],
  ["Time 24-hour", "\\b(?:[01]\\d|2[0-3]):[0-5]\\d(?::[0-5]\\d)?\\b", "g", "HH:MM or HH:MM:SS.", "", "09:30 23:59:59 24:00"],
  ["Time 12-hour", "\\b(?:1[0-2]|0?[1-9]):[0-5]\\d\\s?(?:[AaPp][Mm])\\b", "g", "With AM/PM.", "", "9:30 am 12:00PM"],
  ["Phone number (E.164)", "\\+[1-9]\\d{6,14}\\b", "g", "International format like +14155550123.", "Real numbers vary; use a phone library for validation.", "+14155550123 +442071838750"],
  ["US ZIP code", "\\b\\d{5}(?:-\\d{4})?\\b", "g", "12345 or 12345-6789.", "", "90210 10001-1234"],
  ["UK postcode", "\\b[A-Z]{1,2}\\d[A-Z\\d]? ?\\d[A-Z]{2}\\b", "gi", "Like SW1A 1AA.", "Shape only.", "SW1A 1AA, M1 1AE, EC1A1BB"],
  ["Canadian postal code", "\\b[ABCEGHJ-NPRSTVXY]\\d[ABCEGHJ-NPRSTV-Z] ?\\d[ABCEGHJ-NPRSTV-Z]\\d\\b", "gi", "Like K1A 0B1.", "", "K1A 0B1 H0H0H0"],
  ["Credit card number (shape)", "\\b(?:\\d[ -]?){12,18}\\d\\b", "g", "13-19 digits, spaces/dashes allowed. Matches are Luhn-checked below.", "Never paste real card numbers into websites; this runs on your device only.", "4111 1111 1111 1111 4111 1111 1111 1112"],
  ["IBAN (shape)", "\\b[A-Z]{2}\\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\\b", "g", "Country code, check digits, account.", "Doesn't verify the mod-97 checksum.", "GB82 WEST 1234 5698 7654 32 DE89370400440532013000"],
  ["Semantic version", "\\bv?(?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)(?:-[0-9A-Za-z.-]+)?(?:\\+[0-9A-Za-z.-]+)?\\b", "g", "1.2.3, 2.0.0-beta.1+build.5.", "", "v1.2.3 2.0.0-rc.1 1.2"],
  ["URL slug", "^[a-z0-9]+(?:-[a-z0-9]+)*$", "gm", "lowercase-words-with-dashes (one per line).", "", "my-blog-post\nNot A Slug\nanother-one"],
  ["Username", "^[a-zA-Z][a-zA-Z0-9_.-]{2,19}$", "gm", "3-20 chars, starts with a letter.", "", "ada_l\n1bad\ngrace.hopper"],
  ["Strong password rule", "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{12,}$", "gm", "12+ chars with lower, upper, digit and symbol.", "Length matters more than rules; a long passphrase is better.", "Tr0ub4dor&3xyz\npassword"],
  ["HTML tag", "<\\/?([a-zA-Z][a-zA-Z0-9-]*)\\b[^>]*>", "g", "Opening/closing tags; group 1 = tag name.", "Don't parse HTML with regex for anything serious.", "<p class=\"x\">Hi</p><br/>"],
  ["Markdown link", "\\[([^\\]]+)\\]\\(([^)\\s]+)(?:\\s+\"([^\"]*)\")?\\)", "g", "[text](url \"title\").", "", "See [FreeTools](https://example.com \"tools\")."],
  ["Hashtag", "(?<=^|\\s)#([\\p{L}\\p{N}_]+)", "gu", "Words starting with #.", "", "Loving #FreeTools and #privacy!"],
  ["@mention", "(?<=^|\\s)@([A-Za-z0-9_]{1,30})", "g", "@username.", "", "Thanks @ada and @grace_h"],
  ["Leading/trailing spaces", "^\\s+|\\s+$", "gm", "Whitespace at line starts/ends (replace with nothing to trim).", "", "  padded line  \nclean"],
  ["Repeated word", "\\b(\\w+)\\s+\\1\\b", "gi", "\"the the\" typos.", "", "This is the the test."],
  ["Integer", "(?<![\\d.])-?\\b\\d+\\b(?!\\.\\d)", "g", "Whole numbers (not the parts of a decimal).", "", "-12 0 42 3.14"],
  ["Decimal number", "-?\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?", "g", "Decimals and scientific notation.", "", "3.14 -0.5 6.02e23 7"],
  ["Number with thousands separators", "\\b\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?\\b", "g", "1,234,567.89.", "", "1,234 12,345,678.9 1234"],
  ["Base64 string", "^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$", "gm", "Standard Base64 (one per line).", "", "SGVsbG8=\nnot base64!"],
  ["JWT", "\\beyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]*", "g", "header.payload.signature starting with eyJ.", "", "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc"],
  ["Latitude, longitude", "(?<![\\d.])[-+]?(?:[1-8]?\\d(?:\\.\\d+)?|90(?:\\.0+)?),\\s*[-+]?(?:180(?:\\.0+)?|(?:1[0-7]\\d|[1-9]?\\d)(?:\\.\\d+)?)(?![\\d.])", "g", "Decimal degrees pair.", "", "51.5074, -0.1278 and 91, 10"],
  ["File extension", "\\.([A-Za-z0-9]+)$", "gm", "Group 1 = extension (one file per line).", "", "photo.jpeg\narchive.tar.gz"],
  ["Windows path", "^[A-Za-z]:\\\\(?:[^\\\\/:*?\"<>|\\r\\n]+\\\\)*[^\\\\/:*?\"<>|\\r\\n]*$", "gm", "C:\\folder\\file.txt.", "", "C:\\Users\\Ada\\notes.txt\n/not/windows"],
  ["Unix path", "^\\/(?:[^\\/\\0\\r\\n]+\\/?)*$", "gm", "Absolute POSIX paths.", "", "/usr/local/bin\nrelative/path"],
  ["Video share-link ID", "(?:youtu\\.be\\/|youtube\\.com\\/(?:watch\\?v=|embed\\/|shorts\\/))([\\w-]{11})", "g", "Group 1 = 11-char ID.", "", "https://youtu.be/dQw4w9WgXcQ https://www.youtube.com/watch?v=abcdefghijk"],
  ["Emoji (most)", "\\p{Extended_Pictographic}", "gu", "Pictographic emoji characters.", "", "Hi 👋 there 🎉!"],
  ["Non-ASCII characters", "[^\\x00-\\x7F]", "g", "Finds accents, curly quotes, emoji…", "", "café “quotes” naïve"],
];
// Luhn checksum (card numbers): true when the digits pass and there are at least 12.
export const luhn = (s) => { const d = s.replace(/\D/g, ""); let sum = 0; for (let i = 0; i < d.length; i++) { let n = +d[d.length - 1 - i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; } return d.length >= 12 && sum % 10 === 0; };
