// CS part 3: binary & data. Number bases, bits & bytes, ASCII, pixels & colour,
// run-length encoding, Caesar / Vigenère ciphers, two's complement, networks maths, passwords.
import { L, mc, num, txt, code, LETTERS, cap } from "./util.js";

const G = {};
const bin = (x, w = 0) => x.toString(2).padStart(w, "0");
const hex = (x, w = 0) => x.toString(16).toUpperCase().padStart(w, "0");
const binAns = (x, w) => { const s = bin(x); const acc = [s]; if (w && w > s.length) acc.push(bin(x, w)); if (s.length % 4) acc.push(bin(x, Math.ceil(s.length / 4) * 4)); return txt([...new Set(acc)], { display: s }); };
const hexAns = (x) => { const s = hex(x); return txt([...new Set([s, s.toLowerCase(), hex(x, 2), "0x" + s])], { display: s }); };
const placeRow = (bits) => bits.split("").map((b, i) => `${b}×${2 ** (bits.length - 1 - i)}`).join(" + ");

/* =============================================================== bases */
G["cs.base"] = {
  lesson: (p = {}) => ({
    cards: "Computers store everything using just two symbols, **0** and **1**. Imagine cards with 1, 2, 4 and 8 dots. Each card is either face up (1) or face down (0).\n\nTo read a binary number, add up the dots on the face-up cards. 1010 means the 8-card and the 2-card are up: $8 + 2 = 10$.\n\nEach card has **double** the dots of the card to its right.",
    hex: "**Hexadecimal** (base 16) uses sixteen digits: 0-9 and then A=10, B=11, C=12, D=13, E=14, F=15. Each place is worth 16 times the place to its right.\n\nTo turn hex into decimal: multiply each digit by its place value (1, 16, 256...) and add. 2F = $2 \\times 16 + 15 = 47$.\n\nOne hex digit stands for exactly **four bits**, so binary and hex convert easily: split the binary into groups of 4 from the right and convert each group (1010 = A, 1111 = F).",
    add: "Binary addition works like ordinary column addition, but you carry when a column reaches **2**.\n\n$0 + 0 = 0$, $0 + 1 = 1$, $1 + 1 = 10$ (write 0, carry 1), and $1 + 1 + 1 = 11$ (write 1, carry 1).\n\nWork from the right-hand column to the left, and do not forget a final carry.",
    bitsNeeded: "With $n$ bits you can make $2^n$ different patterns. 3 bits give $2^3 = 8$ patterns: 000 up to 111.\n\nTo store N different values, you need the smallest $n$ with $2^n \\ge N$. For 20 values: $2^4 = 16$ is too few, $2^5 = 32$ is enough, so 5 bits.\n\nThe biggest number you can write with $n$ bits is $2^n - 1$.",
  }[p.kind] || "**Binary** (base 2) uses only 0 and 1. Each place is worth double the place to its right: ..., 32, 16, 8, 4, 2, 1.\n\n**Binary to decimal:** add the place values where there is a 1. 1101 = $8 + 4 + 0 + 1 = 13$.\n\n**Decimal to binary:** find the biggest place value that fits, write 1 there and subtract, then keep going down the places writing 1 or 0. Or keep dividing by 2 and read the remainders from the bottom up."),
  gen(r, level, p = {}) {
    const kind = p.kind || "bin2dec";
    const maxBits = Math.min(p.maxBits || 8, L(level, [3, 4, 5, 6, 8]) + (p.extraBits || 0));
    if (kind === "cards") {
      const bitsN = L(level, [3, 4, 4, 5, 5]);
      const x = r.int(1, 2 ** bitsN - 1), b = bin(x, bitsN);
      const vals = b.split("").map((_, i) => 2 ** (bitsN - 1 - i));
      return {
        q: `Each card shows a number of dots: ${vals.join(", ")}. A **1** means the card is face up and a **0** means face down.\n\nThe cards read **${b.split("").join(" ")}**. How many dots are showing?`,
        a: num(x),
        hints: ["Only count the cards marked 1.", `Face-up cards: ${vals.filter((_, i) => b[i] === "1").join(", ")}.`],
        steps: [`${vals.filter((_, i) => b[i] === "1").join(" + ")} = **${x}**.`],
        data: { kind, x, b },
      };
    }
    if (kind === "bin2dec") {
      const x = r.int(2 ** (maxBits - 2) + 1, 2 ** maxBits - 1), b = bin(x);
      return { q: `Convert the binary number **${b}** to decimal.`, a: num(x), hints: [`The place values from the right are ${b.split("").map((_, i) => 2 ** i).reverse().join(", ")}.`, `Add the place values where there is a 1.`], steps: [placeRow(b), `$= ${b.split("").map((d, i) => d === "1" ? 2 ** (b.length - 1 - i) : null).filter((v) => v !== null).join(" + ")} = ${x}$`], data: { kind, b, x } };
    }
    if (kind === "dec2bin") {
      const x = r.int(2 ** (maxBits - 2) + 1, 2 ** maxBits - 1), b = bin(x);
      const st = []; let y = x; while (y > 0) { st.push(`${y} ÷ 2 = ${Math.floor(y / 2)} remainder ${y % 2}`); y = Math.floor(y / 2); }
      return { q: `Write the decimal number **${x}** in binary.`, a: binAns(x), hints: ["Find the biggest power of 2 that is not more than the number.", `The biggest power of 2 that fits is ${2 ** (b.length - 1)}.`], steps: [...st, `Read the remainders from the bottom up: **${b}**.`], data: { kind, x }, keypad: "text" };
    }
    if (kind === "hex2dec" || kind === "dec2hex") {
      const x = r.int(L(level, [10, 16, 30, 100, 256]), L(level, [15, 60, 255, 255, 4095]));
      const h = hex(x), digits = h.split("");
      const work = digits.map((d, i) => `${d}(${parseInt(d, 16)})×${16 ** (digits.length - 1 - i)}`).join(" + ");
      if (kind === "hex2dec") return { q: `Convert the hexadecimal number **${h}** to decimal.`, a: num(x), hints: ["A=10, B=11, C=12, D=13, E=14, F=15.", "Place values are 1, 16, 256 from the right."], steps: [work, `= **${x}**`], data: { kind, h, x } };
      return { q: `Write the decimal number **${x}** in hexadecimal.`, a: hexAns(x), hints: ["How many 16s fit into the number? That is the left digit (for numbers under 256).", `${x} ÷ 16 = ${Math.floor(x / 16)} remainder ${x % 16}.`], steps: [x >= 256 ? `${x} = ${Math.floor(x / 256)}×256 + ${Math.floor((x % 256) / 16)}×16 + ${x % 16}` : `${x} = ${Math.floor(x / 16)}×16 + ${x % 16}`, `Digits above 9 become letters, giving **${h}**.`], data: { kind, x }, keypad: "text" };
    }
    if (kind === "bin2hex" || kind === "hex2bin") {
      const nyb = L(level, [1, 2, 2, 3, 4]);
      const x = r.int(16 ** (nyb - 1), 16 ** nyb - 1), b = bin(x, nyb * 4), h = hex(x);
      const groups = b.match(/.{4}/g);
      if (kind === "bin2hex") return { q: `Convert the binary number **${groups.join(" ")}** to hexadecimal.`, a: hexAns(x), hints: ["Each group of 4 bits is one hex digit.", `${groups[0]} = ${parseInt(groups[0], 2)} = ${hex(parseInt(groups[0], 2))}.`], steps: [...groups.map((g) => `${g} → ${parseInt(g, 2)} → ${hex(parseInt(g, 2))}`), `So the answer is **${h}**.`], data: { kind, x, b }, keypad: "text" };
      return { q: `Convert the hexadecimal number **${h}** to binary.`, a: txt([...new Set([b, bin(x), groups.join(" ")])], { display: groups.join(" ") }), hints: ["Each hex digit becomes exactly 4 bits.", `${h[0]} = ${parseInt(h[0], 16)} = ${bin(parseInt(h[0], 16), 4)}.`], steps: [...h.split("").map((d) => `${d} → ${bin(parseInt(d, 16), 4)}`), `So the answer is **${groups.join(" ")}**.`], data: { kind, x, h }, keypad: "text" };
    }
    if (kind === "add") {
      const w = L(level, [3, 4, 5, 6, 8]);
      const x = r.int(1, 2 ** w - 1), y = r.int(1, 2 ** w - 1), s = x + y;
      const bx = bin(x, w), by = bin(y, w);
      return { q: `Add these binary numbers:\n\n${code([`  ${bx}`, `+ ${by}`, "  " + "-".repeat(w)])}\n\nGive the answer in binary.`, a: binAns(s), hints: ["Start at the right-hand column.", "1 + 1 = 10 in binary: write 0 and carry 1."], steps: addSteps(bx, by).concat([`Check: ${x} + ${y} = ${s}, and ${bin(s)} in binary is ${s}. Answer: **${bin(s)}**.`]), data: { kind, x, y }, keypad: "text" };
    }
    if (kind === "bitsNeeded") {
      const form = level <= 2 ? "patterns" : level === 3 ? r.pick(["patterns", "max"]) : r.pick(["needed", "needed", "max"]);
      if (form === "patterns") { const k = r.int(L(level, [1, 3, 4, 5, 8]), L(level, [5, 6, 8, 10, 16])); return { q: `How many different patterns can you make with **${k} bits**?`, a: num(2 ** k), hints: ["Each extra bit doubles the number of patterns.", `That is $2^{${k}}$.`], steps: [`$2^{${k}} = ${2 ** k}$ patterns.`], data: { kind, form, k } }; }
      if (form === "max") { const k = r.int(3, L(level, [4, 4, 6, 8, 12])); return { q: `What is the **largest** whole number you can store in **${k} bits** (no negatives)?`, a: num(2 ** k - 1), hints: ["The largest number has every bit set to 1.", `There are $2^{${k}}$ patterns, starting from 0.`], steps: [`${"1".repeat(k)} in binary = $2^{${k}} - 1 = ${2 ** k - 1}$.`], data: { kind, form, k } }; }
      const N = r.int(L(level, [3, 5, 9, 20, 100]), L(level, [8, 16, 60, 500, 5000])); let k = 0; while (2 ** k < N) k++;
      return { q: `A game needs to give each of **${N}** players a different code made of bits. What is the smallest number of bits needed?`, a: num(k), hints: ["Find the smallest power of 2 that is at least the number of players.", `$2^{${k - 1}} = ${2 ** (k - 1)}$ is not enough.`], steps: [`$2^{${k - 1}} = ${2 ** (k - 1)} < ${N}$ but $2^{${k}} = ${2 ** k} \\ge ${N}$.`, `So **${k}** bits.`], data: { kind, form, N } };
    }
    throw new Error("base kind " + kind);
  },
};
function addSteps(a, b) {
  const out = []; let c = 0, res = "";
  for (let i = a.length - 1; i >= 0; i--) {
    const s = +a[i] + +b[i] + c;
    out.push(`Column ${a.length - i}: ${a[i]} + ${b[i]}${c ? " + 1 (carry)" : ""} = ${s} → write ${s % 2}${s >= 2 ? ", carry 1" : ""}`);
    res = (s % 2) + res; c = s >= 2 ? 1 : 0;
  }
  if (c) out.push("Write the final carry 1 on the left.");
  return out;
}

/* ===================================================== two's complement */
G["cs.twos"] = {
  lesson: "**Two's complement** is how computers store negative whole numbers. In an 8-bit number the leftmost bit is worth **-128** instead of +128; all the other places keep their usual values.\n\nSo 11111111 = $-128 + 127 = -1$, and 10000000 = -128. An 8-bit value can hold -128 up to 127.\n\nTo write $-x$: write $x$ in binary, **flip** every bit, then **add 1**. Overflow happens when adding two numbers with the same sign gives a result with the other sign: the true answer does not fit.",
  gen(r, level, p = {}) {
    const kind = p.kind || r.pick(["toDec", "toBin"]);
    const lim = L(level, [20, 50, 100, 127, 128]);
    if (kind === "toDec") {
      const x = -r.int(1, lim), u = (x + 256) & 255, b = bin(u, 8);
      return { q: `This 8-bit pattern is a **two's complement** number: **${b}**. What decimal value does it stand for?`, a: num(x), hints: ["The leftmost bit is worth -128.", `The other seven bits ${b.slice(1)} are worth ${u - 128}.`], steps: [`$-128 + ${u - 128} = ${x}$`], data: { kind, b, x } };
    }
    if (kind === "toBin") {
      const x = -r.int(1, lim), u = (x + 256) & 255, pos = bin(-x, 8), flip = pos.split("").map((c) => (c === "1" ? "0" : "1")).join("");
      return { q: `Write **${x}** as an 8-bit two's complement number.`, a: txt([bin(u, 8)], { display: bin(u, 8) }), hints: [`Write ${-x} in 8-bit binary: ${pos}.`, "Flip every bit, then add 1."], steps: [`${-x} = ${pos}`, `Flip: ${flip}`, `Add 1: **${bin(u, 8)}**`], data: { kind, x }, keypad: "text" };
    }
    // overflow
    const sgn = () => (r.chance(0.5) ? 1 : -1);
    const a = sgn() * r.int(10, 127), b = r.chance(0.7) ? Math.sign(a) * r.int(10, 127) : -Math.sign(a) * r.int(10, 127);
    const s = a + b, over = s > 127 || s < -128;
    return mc(r, {
      q: `Two 8-bit two's complement numbers are added: ${a} + ${b}. Does the result **overflow** (fail to fit in 8 bits)?`,
      correct: over ? "yes" : "no", wrongs: ["yes", "no"], n: 2, label: (x) => (x === "yes" ? "Yes, it overflows" : "No, it fits"),
      hints: ["8-bit two's complement holds -128 to 127.", `The true sum is ${s}.`],
      steps: [`${a} + ${b} = ${s}, which is ${over ? "outside" : "inside"} the range -128 to 127.`, over ? "So the stored result would be wrong: **overflow**." : "So it **fits**."],
      data: { kind, a, b },
    });
  },
};

/* ===================================================== bits & bytes */
G["cs.bytes"] = {
  lesson: "A **bit** is a single 0 or 1. Eight bits make a **byte**, enough for one character such as a letter.\n\nBigger units go up in thousands: 1 kilobyte (KB) = 1000 bytes, 1 megabyte (MB) = 1000 KB, 1 gigabyte (GB) = 1000 MB. (Some systems use 1024 instead; the question will say which.)\n\nAn image's raw size is width × height × bits per pixel, divided by 8 to get bytes. Internet speeds are given in bits per second, so to find a download time, change the file size to bits first.",
  gen(r, level, p = {}) {
    const kind = p.kind || "units";
    if (kind === "units") {
      const form = L(level, ["b2B", "B2b", "KB", "MB", "1024"]);
      if (form === "b2B") { const B = r.int(2, 20); return { q: `How many bytes are in **${B * 8} bits**?`, a: num(B, { unit: "bytes" }), unit: "bytes", hints: ["1 byte = 8 bits.", `Divide by 8.`], steps: [`${B * 8} ÷ 8 = **${B}** bytes`], data: { kind, form, bits: B * 8 } }; }
      if (form === "B2b") { const B = r.int(3, 64); return { q: `How many bits are in **${B} bytes**?`, a: num(B * 8), unit: "bits", hints: ["1 byte = 8 bits.", "Multiply by 8."], steps: [`${B} × 8 = **${B * 8}** bits`], data: { kind, form, B } }; }
      if (form === "KB") { const k = r.int(2, 90); return { q: `A text file is **${k} KB**. How many bytes is that? (Use 1 KB = 1000 bytes.)`, a: num(k * 1000), unit: "bytes", hints: ["1 KB = 1000 bytes."], steps: [`${k} × 1000 = **${k * 1000}** bytes`], data: { kind, form, k } }; }
      if (form === "MB") { const g = r.int(2, 64), m = r.pick([4, 5, 8, 10, 20, 25]); return { q: `A memory card holds **${g} GB**. Each photo is **${m} MB**. How many photos fit? (Use 1 GB = 1000 MB.)`, a: num(Math.floor((g * 1000) / m)), unit: "photos", hints: [`Change GB to MB: ${g} GB = ${g * 1000} MB.`, "Divide by the size of one photo and round down."], steps: [`${g} × 1000 = ${g * 1000} MB`, `${g * 1000} ÷ ${m} = **${Math.floor((g * 1000) / m)}** photos`], data: { kind, form, g, m } }; }
      const k = r.int(2, 16); return { q: `Using **1 KiB = 1024 bytes**, how many bytes are in **${k} KiB**?`, a: num(k * 1024), unit: "bytes", hints: ["Multiply by 1024."], steps: [`${k} × 1024 = **${k * 1024}** bytes`], data: { kind, form, k } };
    }
    if (kind === "image") {
      const w = r.pick(L(level, [[4, 8, 10], [10, 16, 20], [20, 32, 50], [100, 200, 320], [640, 800, 1000]])), h = r.pick(L(level, [[4, 5, 8], [8, 10, 16], [16, 20, 40], [100, 150, 240], [480, 600, 750]]));
      const bpp = L(level, [1, 1, r.pick([1, 8]), r.pick([8, 24]), 24]);
      const bits = w * h * bpp;
      const askBytes = level >= 2;
      const ans = askBytes ? bits / 8 : bits;
      if (askBytes && bits % 8) return G["cs.bytes"].gen(r, level, p);
      return { q: `A ${level <= 2 ? "black-and-white" : "picture"} image is **${w} × ${h}** pixels, using **${bpp} bit${bpp > 1 ? "s" : ""} per pixel**. How many ${askBytes ? "bytes" : "bits"} does the raw image need?`, a: num(ans), unit: askBytes ? "bytes" : "bits", hints: ["Pixels = width × height.", `Bits = pixels × ${bpp}${askBytes ? ", then divide by 8 for bytes" : ""}.`], steps: [`${w} × ${h} = ${w * h} pixels`, `${w * h} × ${bpp} = ${bits} bits`, ...(askBytes ? [`${bits} ÷ 8 = **${ans}** bytes`] : [`= **${bits}** bits`])], data: { kind, w, h, bpp, askBytes } };
    }
    if (kind === "transfer") {
      const mb = r.pick(L(level, [[10, 20, 50], [25, 40, 100], [75, 120, 250], [300, 500, 900], [1500, 2000, 4500]]));
      const speed = r.pick([8, 10, 16, 20, 40, 50, 80, 100, 200]);
      const secs = (mb * 8) / speed;
      if (!Number.isInteger(secs * 10)) return G["cs.bytes"].gen(r, level, p);
      return { q: `How many **seconds** does it take to download a **${mb} MB** file on a **${speed} Mbps** (megabits per second) connection? Ignore any slowdowns.`, a: num(secs, { tol: 0.05 }), unit: "seconds", hints: ["Speeds are in megaBITS, sizes in megaBYTES. 1 byte = 8 bits.", `${mb} MB = ${mb * 8} megabits.`], steps: [`${mb} × 8 = ${mb * 8} megabits`, `${mb * 8} ÷ ${speed} = **${secs}** seconds`], data: { kind, mb, speed } };
    }
    throw new Error("bytes " + kind);
  },
};

/* ================================================================ ASCII */
G["cs.ascii"] = {
  lesson: "Computers store text as numbers. In **ASCII**, every character has a code: **A = 65**, B = 66, ... Z = 90, and the lowercase letters start at **a = 97**. The digit characters 0-9 are 48-57 and a space is 32.\n\nUppercase and lowercase versions of a letter are always **32 apart** (A = 65, a = 97).\n\n**Unicode** extends this idea to every writing system and emoji, with over a million possible code points. Its first 128 codes are the same as ASCII.",
  gen(r, level, p = {}) {
    const kind = p.kind || L(level, ["c2n", "n2c", "case", "word", "bin"]);
    const upper = level <= 2 || r.chance(0.5);
    const ch = String.fromCharCode((upper ? 65 : 97) + r.int(0, 25)), c = ch.charCodeAt(0);
    const ref = upper ? "A = 65" : "a = 97";
    if (kind === "c2n") return { q: `In ASCII, ${ref}. What is the code for **${ch}**?`, a: num(c), hints: ["Count on through the alphabet from A (or a).", `${ch} is letter ${c - (upper ? 64 : 96)} of the alphabet.`], steps: [`${upper ? 65 : 97} + ${c - (upper ? 65 : 97)} = **${c}**`], data: { kind, ch } };
    if (kind === "n2c") return { q: `In ASCII, ${ref}. Which letter has code **${c}**?`, a: txt([ch], { display: ch }), hints: ["Subtract to find how far through the alphabet it is.", `${c} - ${upper ? 65 : 97} = ${c - (upper ? 65 : 97)} letters after ${upper ? "A" : "a"}.`], steps: [`${c} - ${upper ? 65 : 97} = ${c - (upper ? 65 : 97)}, so it is **${ch}**.`], data: { kind, c }, keypad: "text" };
    if (kind === "case") { const U = String.fromCharCode(65 + r.int(0, 25)), cu = U.charCodeAt(0); const toLower = r.chance(0.5); return toLower ? { q: `In ASCII, **${U}** has code ${cu}. What is the code for lowercase **${U.toLowerCase()}**?`, a: num(cu + 32), hints: ["Lowercase codes are 32 more than uppercase codes."], steps: [`${cu} + 32 = **${cu + 32}**`], data: { kind, U, toLower } } : { q: `In ASCII, **${U.toLowerCase()}** has code ${cu + 32}. What is the code for uppercase **${U}**?`, a: num(cu), hints: ["Uppercase codes are 32 less than lowercase codes."], steps: [`${cu + 32} - 32 = **${cu}**`], data: { kind, U, toLower } }; }
    if (kind === "word") {
      const w = r.pick(["CAT", "DOG", "SUN", "BYTE", "CODE", "DATA", "LOOP", "BUG", "WEB", "CHIP", "MOUSE", "PIXEL"]);
      return { q: `In ASCII, A = 65. Decode this message: **${w.split("").map((x) => x.charCodeAt(0)).join(" ")}**`, a: txt([w], { display: w }), hints: ["Subtract 65 from each code to see how far through the alphabet it is.", `${w.charCodeAt(0)} is ${w[0]}.`], steps: [...w.split("").map((x) => `${x.charCodeAt(0)} → ${x}`), `Message: **${w}**`], data: { kind, w }, keypad: "text" };
    }
    const U = String.fromCharCode(65 + r.int(0, 25)), b = bin(U.charCodeAt(0), 8);
    return { q: `This byte stores an uppercase letter in ASCII (A = 65): **${b}**. Which letter is it?`, a: txt([U], { display: U }), hints: ["Convert the byte to decimal first.", `${b} = ${U.charCodeAt(0)}.`], steps: [`${b} = ${U.charCodeAt(0)}`, `${U.charCodeAt(0)} - 65 = ${U.charCodeAt(0) - 65} letters after A, so **${U}**.`], data: { kind, b }, keypad: "text" };
  },
};

/* ================================================================ pixels */
const COLS = { "255,0,0": "red", "0,255,0": "green", "0,0,255": "blue", "255,255,0": "yellow", "0,255,255": "cyan", "255,0,255": "magenta", "0,0,0": "black", "255,255,255": "white" };
G["cs.pixels"] = {
  lesson: (p = {}) => (p.kind === "rgb" || p.kind === "hexcol"
    ? "Screens make every colour by mixing **red, green and blue** light (RGB). Each channel usually goes from 0 (off) to 255 (full).\n\nrgb(255, 0, 0) is pure red. Red + green light makes **yellow**, green + blue makes **cyan**, red + blue makes **magenta**, all three make **white**, and none makes black.\n\nWeb colours are often written in hex: #RRGGBB, two hex digits per channel. #FF8000 has red FF = 255, green 80 = 128, blue 00 = 0, an orange."
    : "A digital picture is a grid of tiny squares called **pixels**. In a black-and-white picture each pixel can be stored as one bit: **1 = coloured, 0 = blank**.\n\nSo the row 0110 means blank, coloured, coloured, blank. A whole picture is just a list of rows like this.\n\nPictures can also be stored with **run lengths**: instead of listing every pixel, write how many blanks, then how many coloured, and so on."),
  gen(r, level, p = {}) {
    const kind = p.kind || "count";
    if (kind === "count" || kind === "decode") {
      const w = L(level, [3, 4, 5, 6, 8]), h = L(level, [3, 4, 4, 5, 6]);
      const rows = Array.from({ length: h }, () => Array.from({ length: w }, () => (r.chance(0.45) ? "1" : "0")).join(""));
      if (kind === "count") {
        const total = rows.join("").split("").filter((c) => c === "1").length;
        if (!total) return G["cs.pixels"].gen(r, level, p);
        return { q: "Each dark square is a pixel set to **1**. How many pixels are set to 1?", a: num(total), visual: { type: "cs-pixels", rows, labels: true }, hints: ["Count the dark squares row by row.", `Row 1 has ${rows[0].split("").filter((c) => c === "1").length}.`], steps: [...rows.map((row, i) => `Row ${i + 1}: ${row} → ${row.split("").filter((c) => c === "1").length}`), `Total: **${total}**`], data: { kind, rows } };
      }
      const k = r.int(1, h), cnt = rows[k - 1].split("").filter((c) => c === "1").length;
      return { q: `A picture is stored as these rows of bits (1 = coloured):\n\n${code(rows)}\n\nHow many coloured pixels are in **row ${k}** (counting rows from the top)?`, a: num(cnt), hints: [`Row ${k} is ${rows[k - 1]}.`, "Count the 1s."], steps: [`Row ${k} = ${rows[k - 1]}, which has **${cnt}** ones.`], data: { kind, rows, k } };
    }
    if (kind === "runs") {
      const w = L(level, [5, 6, 8, 10, 12]);
      const row = Array.from({ length: w }, () => (r.chance(0.5) ? "1" : "0")).join("");
      const runs = []; let cur = "0", cnt = 0;
      for (const c of row) { if (c === cur) cnt++; else { runs.push(cnt); cur = c; cnt = 1; } }
      runs.push(cnt);
      return { q: `A row of pixels is stored as run lengths, **always starting with blanks** (0s): **${runs.join(", ")}**. The numbers alternate: blanks, coloured, blanks, ...\n\nHow many **coloured** pixels are in the row?`, a: num(runs.filter((_, i) => i % 2).reduce((a, b) => a + b, 0)), hints: ["The 1st, 3rd, 5th... numbers are blanks.", "Add the 2nd, 4th, 6th... numbers."], steps: [`Coloured runs: ${runs.filter((_, i) => i % 2).join(" + ") || "none"} = **${runs.filter((_, i) => i % 2).reduce((a, b) => a + b, 0)}**`, `(The row is ${row}.)`], data: { kind, runs } };
    }
    if (kind === "rgb") {
      const keys = Object.keys(COLS).slice(0, L(level, [3, 6, 8, 8, 8]));
      const k = r.pick(keys);
      return mc(r, { q: `Which colour does a screen show for **rgb(${k.replace(/,/g, ", ")})**?`, correct: COLS[k], wrongs: Object.values(COLS), n: 4, label: cap, hints: ["The numbers are red, green, blue. 255 = full on, 0 = off.", `Channels on: ${["red", "green", "blue"].filter((_, i) => k.split(",")[i] === "255").join(" + ") || "none"}.`], steps: [`rgb(${k}) mixes ${["red", "green", "blue"].filter((_, i) => k.split(",")[i] === "255").join(" + ") || "no light"}, giving **${COLS[k]}**.`], data: { kind, k } });
    }
    if (kind === "hexcol") {
      const ch = r.int(0, 2), name = ["red", "green", "blue"][ch];
      const vals = [0, 0, 0].map(() => r.int(0, 255));
      const s = "#" + vals.map((x) => hex(x, 2)).join("");
      return { q: `What is the **${name}** value (0-255) of the web colour **${s}**?`, a: num(vals[ch]), hints: ["The format is #RRGGBB.", `The ${name} digits are ${hex(vals[ch], 2)}.`], steps: [`${name}: ${hex(vals[ch], 2)} = ${parseInt(hex(vals[ch], 2)[0], 16)}×16 + ${parseInt(hex(vals[ch], 2)[1], 16)} = **${vals[ch]}**`], data: { kind, s, ch } };
    }
    // colours from bit depth
    const bits = r.pick(L(level, [[1, 2], [2, 3, 4], [4, 8], [8, 16], [16, 24]]));
    return { q: `If each pixel uses **${bits} bit${bits > 1 ? "s" : ""}**, how many different colours can a pixel be?`, a: num(2 ** bits), hints: ["n bits make 2^n patterns."], steps: [`$2^{${bits}} = ${2 ** bits}$ colours.`], data: { kind: "depth", bits } };
  },
};

/* ===================================================== run-length encoding */
export function rleEncode(s) { let out = "", i = 0; while (i < s.length) { let j = i; while (j < s.length && s[j] === s[i]) j++; out += (j - i) + s[i]; i = j; } return out; }
G["cs.rle"] = {
  lesson: "**Compression** makes data smaller so it takes less space and downloads faster. **Run-length encoding** (RLE) is one of the simplest methods.\n\nA **run** is a group of the same symbol in a row. RLE replaces each run with its length and the symbol: AAAABB becomes **4A2B**.\n\nRLE works well when there are long runs (like a picture with big blank areas) but can make data *longer* when nothing repeats: ABC becomes 1A1B1C.",
  gen(r, level, p = {}) {
    const kind = p.kind || "encode";
    const alpha = L(level, ["AB", "AB", "ABC", "ABCD", "WBRG"]);
    const nRuns = L(level, [2, 3, 4, 5, 6]);
    let s = "", prev = "";
    for (let i = 0; i < nRuns; i++) { let c; do c = r.pick(alpha.split("")); while (c === prev); prev = c; s += c.repeat(r.int(1, L(level, [4, 5, 6, 7, 9]))); }
    const enc = rleEncode(s);
    if (kind === "encode") return { q: `Use run-length encoding on **${s}**. (Write each run as count then letter, like 3A.)`, a: txt([enc], { display: enc }), hints: ["Split the text into runs of the same letter.", `The first run is ${s.match(/^(.)\1*/)[0]}.`], steps: [`Runs: ${s.match(/(.)\1*/g).join(" | ")}`, `Encoded: **${enc}**`], data: { kind, s }, keypad: "text" };
    if (kind === "decode") return { q: `Decode this run-length encoded text: **${enc}**`, a: txt([s], { display: s }), hints: ["Each number tells how many times to write the letter after it.", `${enc.match(/^\d+\D/)[0]} means ${s.match(/^(.)\1*/)[0]}.`], steps: [...enc.match(/\d+\D/g).map((t) => `${t} → ${t.slice(-1).repeat(+t.slice(0, -1))}`), `Decoded: **${s}**`], data: { kind, enc }, keypad: "text" };
    const saved = s.length - enc.length;
    return { q: `The text **${s}** has ${s.length} characters. After run-length encoding, how many characters **shorter** is it? (Give a negative number if it gets longer.)`, a: num(saved), hints: ["Encode it first, then count the characters in the code.", `Encoded: ${enc}.`], steps: [`Encoded: ${enc} (${enc.length} characters)`, `${s.length} - ${enc.length} = **${saved}**`], data: { kind, s } };
  },
};

/* ================================================================ ciphers */
const CWORDS = ["HELLO", "ROBOT", "SECRET", "CODE", "PIXEL", "LOGIC", "SPACE", "TIGER", "PLANET", "MAGIC", "BINARY", "CASTLE", "SUNNY", "QUIZ", "ZEBRA", "WIZARD", "JUMP", "FOX"];
const PHRASES = ["MEET AT NOON", "THE KEY IS BLUE", "LOOK UNDER THE MAT", "CODE IS FUN", "SAVE YOUR WORK", "OPEN THE BOX", "BRING SNACKS", "GO TO THE LIBRARY"];
export const caesar = (s, k) => s.replace(/[A-Z]/g, (c) => LETTERS[((c.charCodeAt(0) - 65 + k) % 26 + 26) % 26]);
export const vigenere = (s, key, dir = 1) => { let j = 0; return s.replace(/[A-Z]/g, (c) => { const k = key.charCodeAt(j++ % key.length) - 65; return LETTERS[((c.charCodeAt(0) - 65 + dir * k) % 26 + 26) % 26]; }); };
G["cs.cipher"] = {
  lesson: (p = {}) => (p.kind && p.kind.startsWith("vig")
    ? "The **Vigenère cipher** uses a keyword to give each letter its own Caesar shift. Write the keyword under the message, repeating it as needed. Each key letter is a shift: A = 0, B = 1, C = 2, ... Z = 25.\n\nTo **encrypt**, shift each message letter forward by its key letter. To **decrypt**, shift backwards. Wrap round from Z to A.\n\nBecause the same letter can be encrypted in different ways, Vigenère is much harder to crack by counting letters than a Caesar cipher."
    : "**Encryption** scrambles a message so only someone with the **key** can read it. The **Caesar cipher** shifts every letter the same number of places along the alphabet.\n\nWith a shift of 3: A → D, B → E, ... X → A, Y → B, Z → C (it wraps round). To **decrypt**, shift back by the same amount.\n\nCaesar ciphers are easy to break, because there are only 25 possible shifts. A computer can try them all in a blink, which is called a **brute-force** attack."),
  gen(r, level, p = {}) {
    const kind = p.kind || "caesarEnc";
    const plain = level >= 4 && kind !== "caesarShift" ? r.pick(PHRASES) : r.pick(CWORDS.filter((w) => w.length <= L(level, [4, 5, 6, 6, 6])));
    const strip = (s) => s;
    if (kind.startsWith("caesar")) {
      const k = kind === "caesarShift" ? r.int(1, 25) : r.int(1, L(level, [3, 5, 9, 13, 25]));
      const ct = caesar(plain, k);
      const strip2 = level >= 4 ? " (Keep the spaces.)" : "";
      if (kind === "caesarEnc") return { q: `Encrypt **${plain}** with a Caesar shift of **${k}** (move each letter ${k} place${k > 1 ? "s" : ""} forward).${strip2}`, a: txt([ct], { display: ct }), hints: ["Write out the alphabet and count forward.", `${plain[0]} → ${ct[0]}.`], steps: [...plain.split("").filter((c) => c !== " ").slice(0, 6).map((c) => `${c} → ${caesar(c, k)}`), `Ciphertext: **${ct}**`], data: { kind, plain, k }, keypad: "text" };
      if (kind === "caesarDec") return { q: `This message was encrypted with a Caesar shift of **${k}**. Decrypt it: **${ct}**${strip2}`, a: txt([plain], { display: plain }), hints: [`Move each letter ${k} places **back** in the alphabet.`, `${ct[0]} → ${plain[0]}.`], steps: [...ct.split("").filter((c) => c !== " ").slice(0, 6).map((c) => `${c} → ${caesar(c, -k)}`), `Plaintext: **${plain}**`], data: { kind, ct, k }, keypad: "text" };
      return { q: `A Caesar cipher turned **${plain}** into **${ct}**. What shift (1-25) was used?`, a: num(k), hints: ["Compare the first letter of each word.", `${plain[0]} is letter ${plain.charCodeAt(0) - 64}; ${ct[0]} is letter ${ct.charCodeAt(0) - 64}.`], steps: [`${plain[0]} → ${ct[0]}: ${ct.charCodeAt(0) - 64} - ${plain.charCodeAt(0) - 64}${ct[0] < plain[0] ? " + 26" : ""} = **${k}**`, "Check the other letters move by the same amount."], data: { kind, plain, ct }, };
    }
    const key = r.pick(L(level, [["AB", "BC"], ["ACE", "KEY", "BED"], ["KEY", "CODE", "LIME"], ["CODE", "LEMON", "STAR"], ["LEMON", "PIXEL", "ORBIT"]]));
    const msg = strip(level >= 4 ? r.pick(PHRASES) : r.pick(CWORDS));
    const ct = vigenere(msg, key, 1);
    const pairs = []; let j = 0; for (const c of msg) if (c !== " ") { pairs.push(`${c}+${key[j % key.length]}(${key.charCodeAt(j % key.length) - 65}) → ${LETTERS[(c.charCodeAt(0) - 65 + key.charCodeAt(j % key.length) - 65) % 26]}`); j++; }
    if (kind === "vigEnc") return { q: `Encrypt **${msg}** with the Vigenère keyword **${key}**. (A = shift 0, B = 1, ...; skip spaces when using the key.)`, a: txt([ct], { display: ct }), hints: [`Write ${key} repeatedly under the letters.`, `First letter: ${pairs[0]}.`], steps: [...pairs.slice(0, 6), ...(pairs.length > 6 ? ["…"] : []), `Ciphertext: **${ct}**`], data: { kind, msg, key }, keypad: "text" };
    return { q: `Decrypt **${ct}**, which was encrypted with the Vigenère keyword **${key}**. (A = shift 0, B = 1, ...; spaces are not encrypted.)`, a: txt([msg], { display: msg }), hints: ["Shift each letter BACK by its key letter.", `First letter: ${ct[0]} back ${key.charCodeAt(0) - 65} → ${msg[0]}.`], steps: [`Key letters repeat: ${key}${key}${key}…`, `Shifting back gives **${msg}**.`], data: { kind, ct, key }, keypad: "text" };
  },
};

/* ======================================================== networks maths */
G["cs.netmath"] = {
  lesson: (p = {}) => ({
    packets: "Data sent across the internet is chopped into small **packets**. Each packet travels separately, maybe by different routes, and the receiving computer puts them back together in order.\n\nTo find how many packets a file needs, divide the file size by how much data fits in one packet, and **round up**: a half-full packet is still a packet.",
    ip: "An **IPv4 address** is four numbers separated by dots, like 192.168.1.20. Each number is one byte, so it must be a whole number from **0 to 255**.\n\nThere must be exactly four parts, and no part can be empty. 256.1.1.1 is not valid because 256 does not fit in a byte.",
    hosts: "A network written as 192.168.1.0/24 has a **prefix length** of 24: the first 24 bits name the network and the remaining $32 - 24 = 8$ bits number the devices (hosts).\n\nWith $h$ host bits there are $2^h$ addresses, but two are reserved (the network address and the broadcast address), so there are $2^h - 2$ usable hosts.",
  }[p.kind] || "Networks move data in packets."),
  gen(r, level, p = {}) {
    const kind = p.kind || "packets";
    if (kind === "packets") {
      const size = r.int(L(level, [10, 50, 200, 1000, 5000]), L(level, [40, 200, 1000, 6000, 40000]));
      const per = r.pick(L(level, [[5, 10], [10, 20, 25], [50, 64, 100], [128, 256, 500], [512, 1000, 1460]]));
      const header = level >= 5 ? 0 : 0;
      const k = Math.ceil(size / (per - header));
      return { q: `A message of **${size} bytes** is sent in packets that each carry **${per} bytes** of data. How many packets are needed?`, a: num(k), unit: "packets", hints: ["Divide the message size by the packet size.", "If there is a remainder, you need one more packet for the leftover bytes."], steps: [`${size} ÷ ${per} = ${(size / per).toFixed(2).replace(/\.?0+$/, "")}`, `Round up: **${k}** packets`], data: { kind, size, per } };
    }
    if (kind === "ip") {
      const good = () => [r.int(1, 223), r.int(0, 255), r.int(0, 255), r.int(1, 254)].join(".");
      const bad = () => { const parts = [r.int(1, 223), r.int(0, 255), r.int(0, 255), r.int(1, 254)].map(String); const t = r.int(0, 3); if (t === 0) parts[r.int(0, 3)] = String(r.int(256, 999)); else if (t === 1) parts.pop(); else if (t === 2) parts.push(String(r.int(0, 255))); else parts[r.int(0, 3)] = ""; return parts.join("."); };
      const k = L(level, [4, 4, 5, 5, 6]), opts = [];
      const nGood = r.int(1, k - 1);
      for (let i = 0; i < k; i++) opts.push(i < nGood ? good() : bad());
      r.shuffle(opts);
      if (new Set(opts).size < opts.length) return G["cs.netmath"].gen(r, level, p);
      const valid = (s) => { const ps = s.split("."); return ps.length === 4 && ps.every((x) => /^\d+$/.test(x) && +x <= 255); };
      const idx = opts.map((o, i) => (valid(o) ? i : -1)).filter((i) => i >= 0);
      return { q: "Select **all** the valid IPv4 addresses.", choices: opts, a: { kind: "multi", indices: idx }, hints: ["A valid address has exactly 4 parts.", "Each part must be a number from 0 to 255."], steps: opts.map((o) => `${o}: ${valid(o) ? "valid" : "not valid"}`), data: { kind, opts }, keypad: "choice" };
    }
    const pre = r.int(L(level, [24, 24, 22, 20, 16]), 30);
    const h = 32 - pre;
    return { q: `How many **usable host addresses** are there in a network with prefix **/${pre}**?`, a: num(2 ** h - 2), hints: [`Host bits = 32 - ${pre} = ${h}.`, "Subtract the 2 reserved addresses from $2^h$."], steps: [`$2^{${h}} = ${2 ** h}$ addresses`, `${2 ** h} - 2 = **${2 ** h - 2}** usable hosts`], data: { kind, pre } };
  },
};

/* ================================================================ passwords */
const CHARSETS = [["digits", 10], ["lowercase letters", 26], ["lowercase and uppercase letters", 52], ["letters and digits", 62], ["letters, digits and symbols", 94]];
G["cs.password"] = {
  lesson: "A password is strong when it would take an attacker a very long time to guess. The number of possible passwords is $(\\text{number of possible characters})^{\\text{length}}$.\n\nA 4-digit PIN has $10^4 = 10\\,000$ possibilities. A computer guessing billions of times a second can try them all instantly! Each extra character **multiplies** the possibilities, so **length** matters most.\n\nGood passwords are long, unique for each account, and not based on names, birthdays or common words. A **passphrase** of several random words is long and easy to remember. Use a password manager and turn on two-factor authentication.",
  gen(r, level, p = {}) {
    const kind = p.kind || "combos";
    if (kind === "combos") {
      const [name, size] = r.pick(L(level, [CHARSETS.slice(0, 1), CHARSETS.slice(0, 2), CHARSETS.slice(0, 2), CHARSETS.slice(0, 3), CHARSETS.slice(1, 4)]));
      const len = r.int(L(level, [2, 2, 3, 3, 4]), L(level, [4, 4, 4, 5, 6]));
      const total = size ** len;
      return { q: `A password is exactly **${len} characters** long and uses only **${name}** (${size} possible characters). How many different passwords are possible?`, a: num(total), hints: ["Each position can be any of the possible characters.", `Multiply ${size} by itself ${len} times.`], steps: [`$${size}^{${len}} = ${total}$`], data: { kind, size, len } };
    }
    if (kind === "guessTime") {
      const len = r.int(3, L(level, [4, 4, 5, 6, 6])), size = 10, rate = r.pick([10, 100, 1000]);
      const total = size ** len, secs = total / rate;
      return { q: `A PIN has **${len} digits**. An attacker can test **${rate} PINs per second**. How many seconds would it take to try **every** PIN?`, a: num(secs), unit: "seconds", hints: [`There are $10^{${len}}$ PINs.`, "Divide by the guesses per second."], steps: [`$10^{${len}} = ${total}$ PINs`, `${total} ÷ ${rate} = **${secs}** seconds`], data: { kind, len, rate } };
    }
    // strongest password among candidates (scored by length × bits per character)
    const pick = (setIdx, len) => { const sets = ["0123456789", "abcdefghjkmnpqrstuvwxyz", "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ", "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789", "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789!?#%&@"]; let s = ""; for (let i = 0; i < len; i++) s += r.pick(sets[setIdx].split("")); return s; };
    const sizeOf = (s) => (/[^A-Za-z0-9]/.test(s) ? 94 : /\d/.test(s) && /[A-Za-z]/.test(s) ? 62 : /[A-Z]/.test(s) && /[a-z]/.test(s) ? 52 : /[a-z]/.test(s) ? 26 : 10);
    for (let t = 0; t < 50; t++) {
      const cands = [];
      for (let i = 0; i < 4; i++) { const si = r.int(0, 4), len = r.int(4, L(level, [8, 10, 12, 14, 16])); cands.push(pick(si, len)); }
      const score = cands.map((c) => c.length * Math.log2(sizeOf(c)));
      const best = Math.max(...score), bi = score.indexOf(best);
      if (score.filter((s) => s > best - 6).length !== 1 || new Set(cands).size < 4) continue;
      return mc(r, { q: "Which password would take an attacker the **longest** to guess by trying every combination?", correct: cands[bi], wrongs: cands.filter((_, i) => i !== bi), n: 4, label: (s) => `“${s}”`, hints: ["Count the length of each password and what kinds of characters it uses.", "Length multiplies the possibilities much faster than adding symbols does."], steps: [...cands.map((c, i) => `“${c}”: ${c.length} characters from a set of ${sizeOf(c)} → about $2^{${Math.round(score[i])}}$ possibilities`), `The strongest is **“${cands[bi]}”**.`], data: { kind, cands } });
    }
    return G["cs.password"].gen(r, level, { kind: "combos" });
  },
};

export const GENERATORS = G;
