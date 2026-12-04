// Arbitrary-size base conversion with BigInt (bases 2..36), plus fractions.
//   convertBase("ff", 16, 2) → "11111111"
const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";

export function parseBig(str, base) {
  let s = String(str).trim().toLowerCase().replace(/[\s_,']/g, "");
  if (!s) throw new Error("Empty");
  let neg = false;
  if (s[0] === "-") { neg = true; s = s.slice(1); } else if (s[0] === "+") s = s.slice(1);
  if (base === 16) s = s.replace(/^0x/, ""); else if (base === 2) s = s.replace(/^0b/, ""); else if (base === 8) s = s.replace(/^0o/, "");
  if (!s) throw new Error("Empty");
  const B = BigInt(base);
  let n = 0n;
  for (const ch of s) {
    const d = DIGITS.indexOf(ch);
    if (d < 0 || d >= base) throw new Error(`'${ch}' isn't a base-${base} digit`);
    n = n * B + BigInt(d);
  }
  return neg ? -n : n;
}

export function formatBig(n, base) {
  if (n === 0n) return "0";
  const neg = n < 0n;
  if (neg) n = -n;
  const B = BigInt(base);
  let out = "";
  while (n > 0n) { out = DIGITS[Number(n % B)] + out; n /= B; }
  return (neg ? "-" : "") + out;
}

export function convertBase(str, from, to) {
  const s = String(str).trim();
  if (s.includes(".")) return convertFraction(s, from, to);
  return formatBig(parseBig(s, from), to);
}

// Fractional part conversion (e.g. "0.1" dec → "0.0001100110011…" bin), up to `places` digits.
export function convertFraction(str, from, to, places = 24) {
  let [ip, fp = ""] = str.toLowerCase().split(".");
  const neg = ip.startsWith("-");
  if (neg) ip = ip.slice(1);
  const int = formatBig(parseBig(ip || "0", from), to);
  // Fraction as exact rational num / den.
  let num = 0n, den = 1n;
  const F = BigInt(from), T = BigInt(to);
  for (const ch of fp) {
    const d = DIGITS.indexOf(ch);
    if (d < 0 || d >= from) throw new Error(`'${ch}' isn't a base-${from} digit`);
    num = num * F + BigInt(d); den *= F;
  }
  let frac = "";
  for (let i = 0; i < places && num !== 0n; i++) { num *= T; const d = num / den; frac += DIGITS[Number(d)]; num -= d * den; }
  return (neg ? "-" : "") + int + (frac ? "." + frac : "");
}

// Group digits for readability: groupDigits("11111111", 4) → "1111 1111".
export function groupDigits(s, n) {
  const neg = s.startsWith("-"), body = neg ? s.slice(1) : s;
  const [ip, fp] = body.split(".");
  const g = ip.replace(new RegExp(`\\B(?=(.{${n}})+$)`, "g"), " ");
  return (neg ? "-" : "") + g + (fp != null ? "." + fp : "");
}

// Two's complement view of a (possibly negative) integer in `bits` bits.
export function twosComplement(n, bits) {
  const mod = 1n << BigInt(bits);
  let v = n % mod;
  if (v < 0n) v += mod;
  return formatBig(v, 2).padStart(bits, "0");
}
