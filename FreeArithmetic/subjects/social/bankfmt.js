// Compact bank formats for the social studies fact banks.
// F(): multiple-choice fact bank. Each line: question || answer || wrong|wrong|wrong|wrong || why
//   Lines are written roughly easiest first; lower levels draw from the start of the list.
// C(): classification bank. Each line: item || category || why
export function F(key, name, lesson, hint, text) {
  const items = text.trim().split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
    const [q, a, w, why] = line.split(" || ").map((s) => (s || "").trim());
    return { q, a, w: w ? w.split("|").map((s) => s.trim()).filter(Boolean) : [], why: why || "" };
  });
  return { key, name, lesson, hint, items, type: "fact" };
}
export function C(key, name, lesson, hint, cats, ask, text) {
  const items = text.trim().split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
    const [t, c, why] = line.split(" || ").map((s) => (s || "").trim());
    return { t, c, why: why || "" };
  });
  return { key, name, lesson, hint, cats, ask, items, type: "classify" };
}
