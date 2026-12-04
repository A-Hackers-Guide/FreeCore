// Line diff (LCS) for note version history. Pure.
// lineDiff(a, b) → [{ type: "same" | "add" | "del", text }]
export function lineDiff(a, b) {
  const A = String(a ?? "").split("\n"), B = String(b ?? "").split("\n");
  // Trim the common head and tail first: most edits are local.
  let s = 0;
  while (s < A.length && s < B.length && A[s] === B[s]) s++;
  let ea = A.length, eb = B.length;
  while (ea > s && eb > s && A[ea - 1] === B[eb - 1]) { ea--; eb--; }
  const head = A.slice(0, s).map((text) => ({ type: "same", text }));
  const tail = A.slice(ea).map((text) => ({ type: "same", text }));
  const a2 = A.slice(s, ea), b2 = B.slice(s, eb);
  const n = a2.length, m = b2.length;
  let mid = [];
  if (n * m > 4e6) {
    // Too big for a table: show it as a replace.
    mid = [...a2.map((text) => ({ type: "del", text })), ...b2.map((text) => ({ type: "add", text }))];
  } else {
    const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a2[i] === b2[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (a2[i] === b2[j]) { mid.push({ type: "same", text: a2[i] }); i++; j++; }
      else if (L[i + 1][j] >= L[i][j + 1]) mid.push({ type: "del", text: a2[i++] });
      else mid.push({ type: "add", text: b2[j++] });
    }
    while (i < n) mid.push({ type: "del", text: a2[i++] });
    while (j < m) mid.push({ type: "add", text: b2[j++] });
  }
  return [...head, ...mid, ...tail];
}
export function diffStats(d) {
  return { added: d.filter((x) => x.type === "add").length, removed: d.filter((x) => x.type === "del").length };
}
// Keep only changed lines with `context` lines around them; gaps become { type: "gap", count }.
export function compact(d, context = 2) {
  const keep = d.map(() => false);
  d.forEach((x, i) => { if (x.type !== "same") for (let k = Math.max(0, i - context); k <= Math.min(d.length - 1, i + context); k++) keep[k] = true; });
  const out = [];
  let gap = 0;
  d.forEach((x, i) => { if (keep[i]) { if (gap) { out.push({ type: "gap", count: gap }); gap = 0; } out.push(x); } else gap++; });
  if (gap) out.push({ type: "gap", count: gap });
  return out;
}
