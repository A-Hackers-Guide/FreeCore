// Every FreeTools tool: id (= route #/id), category, module (tools/<mod>.js,
// export named like the id), a short glyph for its tile, search keywords and a
// one-paragraph how-to. tv: remote-friendly (highlighted on TVs). watch: shown on watches.
export const CATS = [
  { id: "math", name: "Math", icon: "add", color: "#3d6fd8" },
  { id: "time", name: "Units & time", icon: "timer", color: "#1f9d6b" },
  { id: "text", name: "Text", icon: "textsize", color: "#b4561f" },
  { id: "dev", name: "Developer", icon: "build", color: "#7a4dff" },
  { id: "files", name: "Files", icon: "file", color: "#c2185b" },
  { id: "device", name: "Device", icon: "devices", color: "#00838f" },
];

const T = (id, cat, mod, glyph, name, desc, keywords, how, extra = {}) => ({ id, cat, mod, glyph, name, desc, keywords, how, ...extra });

export const TOOLS = [
  /* ---------------------------------------------------------------- math */
  T("calculator", "math", "math", "=", "Calculator", "Basic and scientific calculator with history and memory.", "calc maths sum add sin cos sqrt scientific memory",
    "Tap the keys or type on a keyboard (Enter = equals, Backspace, Esc clears). Switch to Scientific for sin, log, powers and brackets. Tap a history line to reuse it. M+ / M− / MR keep a number in memory.", { tv: false }),
  T("graph", "math", "math", "ƒ", "Graphing calculator", "Plot several functions; zoom and pan.", "plot graph function curve y= chart",
    "Type functions of x like sin(x) or x^2 - 3. Drag to pan, pinch or scroll to zoom, tap the graph to read values. Add as many functions as you like."),
  T("percent", "math", "math", "%", "Percentage calculator", "What is X% of Y, percentage change and more.", "percent percentage increase decrease change ratio",
    "Fill in any row: every answer updates as you type."),
  T("tip", "math", "math", "¢", "Tip & split bill", "Tip, total and each person's share.", "tip gratuity split bill restaurant share",
    "Enter the bill, pick a tip and the number of people. Round up makes each share a whole amount."),
  T("loan", "math", "math", "⌂", "Loan & mortgage", "Monthly payment, total interest and an amortisation table.", "loan mortgage repayment amortization emi car home interest",
    "Enter the amount, yearly interest rate and length. Add an extra monthly payment to see how much sooner you'd finish and what you'd save."),
  T("interest", "math", "math", "↗", "Compound interest", "Savings growth with regular deposits.", "compound interest savings investment growth deposit",
    "Enter a starting amount, rate, years and an optional monthly deposit. The table shows the balance year by year."),
  T("discount", "math", "math", "−%", "Discount & tax", "Sale price, savings and sales tax / VAT.", "discount sale price off tax vat gst",
    "Enter the price and the discount. Add your sales tax or VAT rate to see the final price; or work backwards from a price that includes tax."),
  T("fraction", "math", "math", "½", "Fraction calculator", "Exact fraction maths, mixed numbers and decimal to fraction.", "fraction mixed number simplify decimal rational",
    "Type something like 1 1/2 + 3/4 × 2/3. Results are exact and simplified. Decimal → fraction finds the nearest simple fraction."),
  T("base", "math", "math", "0x", "Base converter", "Binary, octal, decimal, hex and any base 2-36.", "binary hex hexadecimal octal decimal base radix bits",
    "Type in any box; the others follow. Very large numbers stay exact. Two's complement shows how a negative number is stored in 8-64 bits."),
  T("random", "math", "math", "⚄", "Random picker", "Numbers, dice, coin flips, a spinning wheel and list shuffles.", "random dice coin flip wheel spinner pick lottery shuffle decide",
    "Pick a mode: numbers in a range, dice, a coin, a wheel of your own choices or shuffle a list. Uses your device's secure random generator.", { tv: true }),
  T("stats", "math", "math", "σ", "Statistics", "Mean, median, mode, standard deviation, quartiles.", "statistics mean median mode average deviation variance quartile",
    "Paste or type numbers separated by spaces, commas or new lines."),

  /* ------------------------------------------------------------ units & time */
  T("units", "time", "convert", "⇄", "Unit converter", "Length, weight, temperature, volume, cooking, speed, data, fuel and more.", "convert unit length weight mass temperature volume cooking speed area data energy pressure fuel metric imperial",
    "Pick a category, type a value and choose the units. Tap ⇅ to swap. All units shows every conversion at once."),
  T("currency", "time", "convert", "$", "Currency converter", "Live exchange rates, saved for offline use.", "currency exchange rate money dollar euro pound yen forex",
    "Pick currencies and type an amount. Rates come from a free public service once a day and are kept on this device, so it works offline (it shows how old the rates are)."),
  T("worldclock", "time", "time", "◷", "World clock & meeting planner", "Times around the world and the best hours to meet.", "world clock time zone timezone meeting planner utc gmt",
    "Add cities or time zones. The planner lines up the hours so you can see when everyone is awake; green is working hours.", { tv: true }),
  T("datecalc", "time", "time", "📅", "Date calculator", "Days between dates, add or subtract time, business days.", "date difference days between add subtract business working days weekday week number",
    "Difference: pick two dates. Add / subtract: pick a date and an amount. Business days skip weekends and any holidays you list."),
  T("age", "time", "time", "🎂", "Age calculator", "Exact age, next birthday and fun totals.", "age birthday born how old years",
    "Enter a date of birth. Change the second date to see your age on any day."),
  T("countdown", "time", "time", "⏳", "Countdowns", "Count down to birthdays, holidays and deadlines.", "countdown event days until deadline holiday",
    "Add an event with a date and time. Countdowns are saved on this device.", { tv: true }),
  T("stopwatch", "time", "time", "⏱", "Stopwatch", "Precise stopwatch with laps.", "stopwatch lap split time chronometer",
    "Start, Lap and Stop. Keyboard: Space starts/stops, L records a lap, R resets. It keeps running if you switch tools or reload.", { tv: true, watch: true }),
  T("timers", "time", "time", "⏲", "Timers", "Several named timers with sounds.", "timer countdown kitchen alarm egg minutes",
    "Add a timer (type 5, 1:30 or 1h 20m), name it and start. They keep running in the background of FreeTools and ring with a sound. The screen stays awake while one runs.", { tv: true, watch: true }),
  T("pomodoro", "time", "time", "🍅", "Pomodoro", "Focus sessions and breaks.", "pomodoro focus work break productivity tomato",
    "Start a focus session; FreeTools rings for a short break, and a long break every fourth round. Lengths are adjustable.", { tv: true }),
  T("alarm", "time", "time", "⏰", "Alarm", "An alarm clock while FreeTools is open.", "alarm clock wake up ring",
    "Set a time and a sound. Keep FreeTools open (it keeps the screen awake); browsers can't ring when the app is closed.", { tv: true }),

  /* -------------------------------------------------------------------- text */
  T("counter", "text", "text", "123", "Word counter", "Words, characters, sentences, reading time.", "word count character letters count sentences reading time",
    "Type or paste text. Counts update as you type; the top words show what the text is about."),
  T("case", "text", "text", "Aa", "Case converter", "UPPER, lower, Title, camelCase, snake_case…", "case upper lower title sentence camel snake kebab slug",
    "Paste text and tap a style. Copy the result with one tap."),
  T("replace", "text", "text", "⇋", "Find & replace", "Search and replace, with regular expressions.", "find replace search substitute regex",
    "Type what to find and the replacement. Turn on Regex for patterns ($1 inserts a captured group)."),
  T("diff", "text", "text", "±", "Text diff", "Compare two texts line by line or word by word.", "diff compare difference text changes",
    "Paste the original on the left and the changed text on the right."),
  T("lorem", "text", "text", "¶", "Lorem ipsum", "Placeholder text: paragraphs, sentences, words or lists.", "lorem ipsum placeholder dummy filler text",
    "Choose how much and copy."),
  T("markdown", "text", "text", "M↓", "Markdown preview", "Write Markdown and see it formatted.", "markdown md preview editor html",
    "Type Markdown on one side and see the result. Copy the HTML or download a .md file. Your draft is kept on this device."),

  /* --------------------------------------------------------------------- dev */
  T("json", "dev", "dev", "{ }", "JSON formatter", "Format, validate and minify JSON.", "json format pretty validate minify lint beautify",
    "Paste JSON. Errors point at the line and column. Sort keys for stable output."),
  T("encode", "dev", "dev", "%2F", "Encode / decode", "Base64, URL, HTML entities, hex, binary, ROT13.", "base64 url encode decode html entities escape hex binary rot13 percent",
    "Pick a format and type on either side."),
  T("hash", "dev", "dev", "#", "Hash generator", "MD5, SHA-1, SHA-256, SHA-384, SHA-512 of text.", "hash md5 sha1 sha256 sha512 checksum digest hmac",
    "Type text to see every hash at once. For files use File hash checker."),
  T("uuid", "dev", "dev", "id", "UUID generator", "Random v4 and time-ordered v7 UUIDs, NanoIDs.", "uuid guid unique id generator nanoid v4 v7",
    "Choose the type and how many, then copy."),
  T("password", "dev", "dev", "***", "Password generator", "Strong passwords, passphrases and PINs, with a strength meter.", "password passphrase generator strong secure random pin strength",
    "Choose length and characters, or a passphrase of random words. Check your own password's strength too: nothing you type leaves your device."),
  T("jwt", "dev", "dev", "JWT", "JWT decoder", "Read a JSON Web Token's header and claims.", "jwt json web token decode bearer claims",
    "Paste a token. Times are shown in your time zone. The signature isn't verified (that needs the secret key)."),
  T("regex", "dev", "dev", ".*", "Regex tester", "Test regular expressions with live highlights.", "regex regular expression test match pattern",
    "Type a pattern and flags, then test text. Matches highlight live, with their groups listed."),
  T("color", "dev", "dev", "◐", "Colour picker & contrast", "HEX, RGB, HSL, OKLCH, palettes and WCAG contrast.", "color colour picker hex rgb hsl oklch contrast wcag accessibility palette eyedropper",
    "Pick or type a colour in any format. The contrast checker tells you if text is readable (WCAG AA / AAA)."),
  T("gradient", "dev", "dev", "▤", "CSS gradient", "Build linear, radial and conic gradients.", "css gradient linear radial conic background",
    "Add colour stops, set the angle and copy the CSS."),
  T("cron", "dev", "dev", "* *", "Cron explainer", "Cron schedules in plain English, with next run times.", "cron crontab schedule expression job",
    "Type a cron line like 30 9 * * 1-5 to read it in plain English and see when it runs next."),
  T("timestamp", "dev", "dev", "⌚", "Unix timestamp", "Epoch seconds ⇄ dates in any time zone.", "unix timestamp epoch time date convert iso milliseconds",
    "Paste a timestamp (seconds or milliseconds) or pick a date."),
  T("qr", "dev", "dev", "▦", "QR code generator", "Text, links, Wi-Fi and contact cards; PNG or SVG.", "qr code generator barcode wifi vcard contact link",
    "Choose what to encode and fill it in. Download as PNG or SVG, or share it. Made on your device; nothing is uploaded."),
  T("scan", "dev", "dev", "⌖", "QR & barcode scanner", "Scan with the camera or from a picture.", "qr scanner barcode scan reader camera",
    "Point your camera at a code, or pick a photo of one. Needs a browser with built-in barcode detection (Chrome on Android, ChromeOS, macOS)."),

  /* ------------------------------------------------------------------- files */
  T("image", "files", "files", "🖼", "Image converter", "Convert, resize and compress images in batches.", "image convert resize compress jpg jpeg png webp photo shrink batch",
    "Add images, choose the format, size and quality, then download. Everything happens on your device."),
  T("img2pdf", "files", "files", "⇢PDF", "Images to PDF", "Turn photos or scans into one PDF.", "image to pdf jpg to pdf scan photos document",
    "Add images, drag to reorder, pick a page size and save the PDF."),
  T("pdf", "files", "files", "PDF", "PDF pages", "Merge, split, reorder, rotate and delete PDF pages.", "pdf merge combine split extract reorder rotate delete pages organize",
    "Add one or more PDFs. Reorder or rotate pages, remove the ones you don't want and save. Split extracts page ranges into separate files. Password-protected PDFs aren't supported."),
  T("exif", "files", "files", "ⓘ", "Photo info & privacy", "See EXIF data (camera, GPS) and remove it.", "exif metadata gps location camera remove strip privacy photo",
    "Add photos to see hidden details like where they were taken. Remove metadata cleans them without re-compressing."),
  T("filehash", "files", "files", "✓#", "File hash checker", "Check downloads with MD5 / SHA checksums.", "file hash checksum verify md5 sha256 download integrity",
    "Pick a file, optionally paste the expected checksum, and FreeTools tells you if it matches."),
  T("csv", "files", "files", "▥", "CSV viewer", "Open CSV / TSV / text files; sort and filter.", "csv tsv spreadsheet table viewer sort filter excel",
    "Open a file or paste data. Click a column to sort; type to filter. Export the filtered rows."),
  T("csvjson", "files", "files", "⇄{}", "CSV ⇄ JSON", "Convert between CSV and JSON.", "csv json convert transform table",
    "Paste CSV to get JSON, or JSON (an array of objects) to get CSV. Nested objects become dotted columns."),

  /* ------------------------------------------------------------------ device */
  T("flashlight", "device", "device", "☀", "Flashlight", "Bright screen light, and the camera torch where supported.", "flashlight torch light lamp bright screen",
    "Tap the screen light for a bright white (or warm/red) screen. Torch uses the camera's light on phones whose browser supports it.", { tv: true }),
  T("soundmeter", "device", "device", "dB", "Sound level meter", "Approximate loudness from the microphone.", "sound level meter decibel db noise loudness microphone",
    "Allow the microphone. Readings are approximate (phone microphones vary); calibrate with a known source if you have one."),
  T("tuner", "device", "device", "♪", "Instrument tuner", "Chromatic tuner using the microphone.", "tuner guitar ukulele violin pitch note tune chromatic",
    "Allow the microphone and play one note at a time. Centre the needle. FreeMusic has the full music toolkit."),
  T("ruler", "device", "device", "📏", "Ruler", "On-screen ruler, calibrated with a bank card.", "ruler measure length cm inch screen",
    "Calibrate once: hold a bank card to the screen and match its width. Then measure small objects in cm or inches."),
  T("level", "device", "device", "◎", "Spirit level", "Bubble level using the motion sensors.", "level bubble spirit inclinometer angle tilt",
    "Lay the phone flat or on its edge. Tap Calibrate on a surface you know is level."),
  T("compass", "device", "device", "🧭", "Compass", "Magnetic compass heading.", "compass north heading direction bearing",
    "Hold the phone flat, away from metal. On iPhone tap Start to allow motion access."),
  T("screentest", "device", "device", "▣", "Screen tester", "Dead pixels, colours, gradients and uniformity.", "screen test dead pixel stuck monitor display colors backlight bleed",
    "Goes full screen. Tap / click / press arrows or OK to cycle colours; Esc to leave.", { tv: true }),
  T("keyboard", "device", "device", "⌨", "Keyboard tester", "See every key press, code and modifier.", "keyboard test keys keycode key code",
    "Press keys: each one lights up on the board and is listed with its code."),
  T("gamepad", "device", "device", "🎮", "Gamepad tester", "Buttons, sticks, triggers and vibration.", "gamepad controller joystick test xbox playstation buttons drift",
    "Connect a controller and press any button. Stick drift shows as a dot that isn't centred.", { tv: true }),
  T("network", "device", "device", "📶", "Network info", "Connection type, speed estimate and latency.", "network internet connection online wifi speed latency ping",
    "Shows what your browser knows about the connection. Latency is measured to this site."),
  T("battery", "device", "device", "🔋", "Battery", "Charge level and time remaining.", "battery charge level charging power",
    "Works in Chromium browsers; others don't share battery information."),
  T("deviceinfo", "device", "device", "ℹ", "Device info", "Screen, browser, hardware and supported features.", "device info screen resolution browser user agent hardware features",
    "Useful when asking for help: copy the summary."),
  T("dictation", "device", "device", "🎤", "Dictation", "Speech to text.", "speech to text dictation voice typing transcribe microphone",
    "Tap the microphone and speak. Needs a browser with speech recognition (Chrome, Edge, Safari); some send audio to their own speech service."),
  T("speak", "device", "device", "🔊", "Text to speech", "Read text aloud with your device's voices.", "text to speech read aloud tts voice",
    "Type or paste text, choose a voice and speed, and press Speak."),
  T("noise", "device", "device", "≋", "White noise", "White, pink and brown noise, made on the device.", "white noise pink brown sleep focus sound",
    "Choose a noise colour and volume. For rain, ocean, fan sounds and sleep timers open FreeMusic's sleep sounds.", { tv: true }),
];

export const byId = Object.fromEntries(TOOLS.map((t) => [t.id, t]));
export const catOf = (t) => CATS.find((c) => c.id === t.cat);

// Search score: name matches beat keyword matches; all words must match.
export function searchTools(q, list = TOOLS) {
  const words = q.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.map((t) => {
    const name = t.name.toLowerCase(), hay = `${name} ${t.desc.toLowerCase()} ${t.keywords}`;
    let s = 0;
    for (const w of words) {
      const i = hay.indexOf(w);
      if (i < 0) return null;
      s += name.startsWith(w) ? 30 : name.includes(w) ? 20 : new RegExp("\\b" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(hay) ? 10 : 4;
    }
    return { t, s };
  }).filter(Boolean).sort((a, b) => b.s - a.s).map((x) => x.t);
}
