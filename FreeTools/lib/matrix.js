// Matrix maths for the matrix calculator. Matrices are arrays of rows of numbers.
const EPS = 1e-10;
export const shape = (A) => [A.length, A[0] ? A[0].length : 0];
export const zeros = (r, c) => Array.from({ length: r }, () => Array(c).fill(0));
export const identity = (n) => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
const copy = (A) => A.map((r) => r.slice());
const clean = (x) => (Math.abs(x) < 1e-12 ? 0 : Math.abs(x - Math.round(x)) < 1e-10 ? Math.round(x) : x);
export const tidy = (A) => A.map((r) => r.map(clean));
function same(A, B, op) { const [a, b] = [shape(A), shape(B)]; if (a[0] !== b[0] || a[1] !== b[1]) throw new Error(`Can't ${op} a ${a[0]}×${a[1]} and a ${b[0]}×${b[1]} matrix: sizes must match.`); }
const square = (A, what) => { const [r, c] = shape(A); if (r !== c) throw new Error(`${what} needs a square matrix (this one is ${r}×${c}).`); return r; };

export function add(A, B) { same(A, B, "add"); return A.map((r, i) => r.map((x, j) => x + B[i][j])); }
export function sub(A, B) { same(A, B, "subtract"); return A.map((r, i) => r.map((x, j) => x - B[i][j])); }
export const scale = (A, k) => A.map((r) => r.map((x) => x * k));
export const transpose = (A) => A[0].map((_, j) => A.map((r) => r[j]));
export function mul(A, B) {
  const [ar, ac] = shape(A), [br, bc] = shape(B);
  if (ac !== br) throw new Error(`Can't multiply ${ar}×${ac} by ${br}×${bc}: the first matrix's columns (${ac}) must equal the second's rows (${br}).`);
  const C = zeros(ar, bc);
  for (let i = 0; i < ar; i++) for (let k = 0; k < ac; k++) { const a = A[i][k]; if (a) for (let j = 0; j < bc; j++) C[i][j] += a * B[k][j]; }
  return C;
}
export function trace(A) { const n = square(A, "Trace"); let s = 0; for (let i = 0; i < n; i++) s += A[i][i]; return s; }

// LU-style elimination with partial pivoting.
export function det(A) {
  const n = square(A, "The determinant");
  const M = copy(A);
  // Pivot tolerance relative to the matrix's size, so a matrix of tiny (1e-12) entries isn't called singular.
  const big = Math.max(0, ...A.flat().map(Math.abs));
  if (!big) return 0;
  const tol = EPS * big;
  let d = 1;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < tol) return 0;
    if (p !== c) { [M[p], M[c]] = [M[c], M[p]]; d = -d; }
    d *= M[c][c];
    for (let r = c + 1; r < n; r++) { const f = M[r][c] / M[c][c]; for (let k = c; k < n; k++) M[r][k] -= f * M[c][k]; }
  }
  return Math.abs(d) < 1e-300 ? d : Math.abs(d) < 1e-6 ? d : clean(d);
}

// Reduced row echelon form, with optional step log.
export function rref(A, { steps = false } = {}) {
  const M = copy(A), [rows, cols] = shape(M), log = [];
  const fmt = (x) => String(+clean(x).toFixed(6));
  let lead = 0;
  const pivots = [];
  for (let r = 0; r < rows && lead < cols; lead++) {
    let p = r;
    for (let i = r + 1; i < rows; i++) if (Math.abs(M[i][lead]) > Math.abs(M[p][lead])) p = i;
    if (Math.abs(M[p][lead]) < EPS) { for (let i = r; i < rows; i++) M[i][lead] = 0; continue; }
    if (p !== r) { [M[p], M[r]] = [M[r], M[p]]; if (steps) log.push({ text: `Swap R${r + 1} ↔ R${p + 1}`, m: tidy(M) }); }
    const pv = M[r][lead];
    if (Math.abs(pv - 1) > EPS) { for (let k = 0; k < cols; k++) M[r][k] /= pv; if (steps) log.push({ text: `R${r + 1} ÷ ${fmt(pv)}`, m: tidy(M) }); }
    for (let i = 0; i < rows; i++) {
      if (i === r) continue;
      const f = M[i][lead];
      if (Math.abs(f) < EPS) continue;
      for (let k = 0; k < cols; k++) M[i][k] -= f * M[r][k];
      if (steps) log.push({ text: `R${i + 1} − ${fmt(f)}·R${r + 1}`, m: tidy(M) });
    }
    pivots.push(lead);
    r++;
  }
  return { m: tidy(M), pivots, steps: log, rank: pivots.length };
}
export const rank = (A) => rref(A).rank;

export function inverse(A) {
  const n = square(A, "The inverse");
  const aug = A.map((r, i) => [...r, ...identity(n)[i]]);
  const { m, rank: rk } = rref(aug);
  for (let i = 0; i < n; i++) if (Math.abs(m[i][i] - 1) > 1e-9) throw new Error("This matrix has no inverse (its determinant is 0).");
  if (rk < n) throw new Error("This matrix has no inverse (its determinant is 0).");
  return m.map((r) => r.slice(n));
}
export function power(A, k) {
  const n = square(A, "A power");
  if (!Number.isInteger(k)) throw new Error("The power must be a whole number.");
  if (Math.abs(k) > 1000) throw new Error("Powers up to ±1000 only.");
  let B = k < 0 ? inverse(A) : A, e = Math.abs(k), R = identity(n);
  while (e) { if (e & 1) R = mul(R, B); B = mul(B, B); e >>= 1; }
  return R;
}
// Solve A x = b (b is a column array). Returns { kind: "one"|"none"|"many", x }.
export function solve(A, b) {
  const [r, c] = shape(A);
  if (b.length !== r) throw new Error(`b needs ${r} values (one per row of A).`);
  const { m, pivots } = rref(A.map((row, i) => [...row, b[i]]));
  if (pivots.includes(c)) return { kind: "none" };
  const x = Array(c).fill(0);
  pivots.forEach((p, i) => { x[p] = m[i][c]; });
  return { kind: pivots.length < c ? "many" : "one", x: x.map(clean), free: [...Array(c).keys()].filter((j) => !pivots.includes(j)) };
}

// Eigenvalues: closed form for 2×2, otherwise QR iteration on a Hessenberg form.
// Returns [{ re, im }] sorted by real part (descending).
export function eigenvalues(A) {
  const n = square(A, "Eigenvalues");
  const out = [];
  const pair = (a, b, c, d) => {
    const tr = a + d, dt = a * d - b * c, disc = (tr * tr) / 4 - dt;
    if (disc >= -1e-12) { const s = Math.sqrt(Math.max(0, disc)); return [{ re: tr / 2 + s, im: 0 }, { re: tr / 2 - s, im: 0 }]; }
    const s = Math.sqrt(-disc); return [{ re: tr / 2, im: s }, { re: tr / 2, im: -s }];
  };
  if (n === 1) return [{ re: A[0][0], im: 0 }];
  let H = copy(A);
  // Hessenberg reduction (Householder) keeps QR cheap and stable.
  for (let k = 0; k < n - 2; k++) {
    const x = []; for (let i = k + 1; i < n; i++) x.push(H[i][k]);
    const alpha = -Math.sign(x[0] || 1) * Math.hypot(...x);
    if (Math.abs(alpha) < EPS) continue;
    const v = x.slice(); v[0] -= alpha;
    const vn = Math.hypot(...v); if (vn < EPS) continue;
    for (let i = 0; i < v.length; i++) v[i] /= vn;
    for (let j = 0; j < n; j++) { let s = 0; for (let i = 0; i < v.length; i++) s += v[i] * H[k + 1 + i][j]; for (let i = 0; i < v.length; i++) H[k + 1 + i][j] -= 2 * v[i] * s; }
    for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < v.length; j++) s += H[i][k + 1 + j] * v[j]; for (let j = 0; j < v.length; j++) H[i][k + 1 + j] -= 2 * s * v[j]; }
  }
  let m = n;
  let iter = 0;
  while (m > 0 && iter < 10000) {
    if (m === 1) { out.push({ re: H[0][0], im: 0 }); m = 0; break; }
    // Deflate when a sub-diagonal entry becomes negligible.
    let l = m - 1;
    while (l > 0 && Math.abs(H[l][l - 1]) > EPS * (Math.abs(H[l][l]) + Math.abs(H[l - 1][l - 1]) + 1e-300)) l--;
    if (l === m - 1) { out.push({ re: H[m - 1][m - 1], im: 0 }); m--; iter = 0; continue; }
    if (l === m - 2) { out.push(...pair(H[m - 2][m - 2], H[m - 2][m - 1], H[m - 1][m - 2], H[m - 1][m - 1])); m -= 2; iter = 0; continue; }
    // Shifted QR step on the active block [l, m).
    iter++;
    const a = H[m - 2][m - 2], b = H[m - 2][m - 1], c = H[m - 1][m - 2], d = H[m - 1][m - 1];
    const ev = pair(a, b, c, d);
    let mu = ev[0].im === 0 ? (Math.abs(ev[0].re - d) < Math.abs(ev[1].re - d) ? ev[0].re : ev[1].re) : d;
    if (iter % 11 === 10) mu += Math.abs(H[m - 1][m - 2]); // exceptional shift
    const sz = m - l;
    for (let i = l; i < m; i++) H[i][i] -= mu;
    // Givens QR on the block, then RQ.
    const rots = [];
    for (let k = l; k < m - 1; k++) {
      const x = H[k][k], y = H[k + 1][k], r = Math.hypot(x, y) || 1, cs = x / r, sn = y / r;
      rots.push([cs, sn]);
      for (let j = l; j < n; j++) { const t1 = H[k][j], t2 = H[k + 1][j]; H[k][j] = cs * t1 + sn * t2; H[k + 1][j] = -sn * t1 + cs * t2; }
    }
    for (let k = l; k < m - 1; k++) {
      const [cs, sn] = rots[k - l];
      for (let i = 0; i < m; i++) { const t1 = H[i][k], t2 = H[i][k + 1]; H[i][k] = cs * t1 + sn * t2; H[i][k + 1] = -sn * t1 + cs * t2; }
    }
    for (let i = l; i < m; i++) H[i][i] += mu;
    if (sz < 2) break;
  }
  return out.map((e) => ({ re: clean(e.re), im: clean(e.im) })).sort((p, q) => q.re - p.re || q.im - p.im);
}

// Parse pasted text (spreadsheet tabs, commas, spaces, semicolons for rows).
export function parseMatrix(text) {
  const rows = String(text).trim().split(/\r?\n|;/).map((l) => l.trim()).filter(Boolean)
    .map((l) => l.replace(/^\[|\]$/g, "").split(/[\t,]+|\s+/).filter(Boolean).map((x) => { const v = Number(x); if (!Number.isFinite(v)) throw new Error(`"${x}" isn't a number.`); return v; }));
  if (!rows.length) throw new Error("No numbers found.");
  const c = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => [...r, ...Array(c - r.length).fill(0)]);
}
