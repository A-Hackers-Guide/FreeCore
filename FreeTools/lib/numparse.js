// Parse a number typed the way people type them: "1,234.5", "1.234.567,8", "1 234,5", "0,125", "12k".
// Pure (no DOM) so it is unit-tested; ui.js re-exports it as parseNum for every tool.
// Rules: one dot is always a decimal point ("0.125" is an eighth, "1.234" is one point two three four);
// dots are only thousands separators when there are several ("1.234.567") or a comma decimal follows
// ("1.234,50"). Commas group thousands in "1,234" / "12,345.6" and are a decimal comma otherwise ("12,5", "0,125").
export function parseNum(s) {
  s = String(s ?? "").trim().replace(/[\s_'   ]/g, "").replace(/^−/, "-");
  if (!s) return NaN;
  const mult = /k$/i.test(s) ? 1e3 : /m$/i.test(s) ? 1e6 : 1;
  s = s.replace(/[km]$/i, "");
  if (/^[+-]?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  else if (/^[+-]?[1-9]\d{0,2}(\.\d{3}){2,}(,\d+)?$/.test(s) || /^[+-]?[1-9]\d{0,2}(\.\d{3})+,\d+$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^[+-]?\d*,\d+$/.test(s)) s = s.replace(",", ".");
  // (\d+(\.\d*)? rather than \d+\.?\d*: the latter backtracks quadratically on a long run of digits plus junk.)
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i.test(s)) return NaN;
  const n = Number(s) * mult;
  return Number.isFinite(n) ? n : NaN;
}
