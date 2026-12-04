// CS extra skills, part C: grades 11-12 and college (encoding, networks, AI, data structures,
// graph algorithms, cryptography, architecture, operating systems, theory of computation).
import { L, mc, num, txt, code, listAns, clamp, LETTERS } from "./util.js";
import { bTex, truthTable } from "./algo.js";

const G = {};
const distinct = (r, k, lo, hi) => { const s = new Set(); while (s.size < k) s.add(r.int(lo, hi)); return [...s]; };
const r2 = (x) => Math.round(x * 100) / 100;
const fx = (x) => String(r2(x));
const near2 = (x) => Math.abs(x * 100 - Math.round(x * 100)) < 1e-6;

/* ================================================================= UTF-8 */
export const utf8Len = (cp) => (cp <= 0x7f ? 1 : cp <= 0x7ff ? 2 : cp <= 0xffff ? 3 : 4);
const KNOWN = [["A", 0x41], ["é", 0xe9], ["ß", 0xdf], ["π", 0x3c0], ["€", 0x20ac], ["中", 0x4e2d], ["あ", 0x3042], ["😀", 0x1f600], ["7", 0x37], ["ñ", 0xf1]];
const hexCp = (cp) => "U+" + cp.toString(16).toUpperCase().padStart(4, "0");
function randCp(r, bytes) { const lo = [0x20, 0x80, 0x800, 0x10000][bytes - 1], hi = [0x7e, 0x7ff, 0xffff, 0x10ffff][bytes - 1]; let c; do { c = r.int(lo, hi); } while (c >= 0xd800 && c <= 0xdfff); return c; }
G["cs.utf8"] = {
  lesson: "**Unicode** gives every character in every writing system (and every emoji) a number called a **code point**, written like U+0041 (that is hexadecimal 41, the letter A).\n\n**UTF-8** stores each code point in 1 to 4 bytes:\n\nU+0000 to U+007F (the ASCII characters): **1 byte**. U+0080 to U+07FF (for example é, ß, π): **2 bytes**. U+0800 to U+FFFF (for example €, 中, あ): **3 bytes**. U+10000 to U+10FFFF (for example most emoji): **4 bytes**.\n\nBecause plain English text only uses the 1-byte range, UTF-8 files of English are exactly as small as old ASCII files, which is one reason UTF-8 is used by almost every web page.",
  gen(r, level) {
    const maxB = L(level, [2, 3, 4, 4, 4]);
    const one = () => { if (r.chance(0.3)) { const k = r.pick(KNOWN.filter(([, c]) => utf8Len(c) <= maxB)); return { cp: k[1], ch: k[0] }; } return { cp: randCp(r, r.int(1, maxB)), ch: null }; };
    if (level <= 3) { const c = one(); return { q: `How many bytes does UTF-8 use to store the code point **${hexCp(c.cp)}**${c.ch ? ` (${c.ch})` : ""}?`, a: num(utf8Len(c.cp)), unit: "bytes", hints: ["Compare the code point with the range limits 007F, 07FF and FFFF.", "Hex digits go 0-9 then A-F."], steps: [`${hexCp(c.cp)} is in the ${utf8Len(c.cp)}-byte range.`, `**${utf8Len(c.cp)}** bytes`], data: { cps: [c.cp] } }; }
    const k = L(level, [0, 0, 0, 3, 5]), cs = Array.from({ length: k }, one), tot = cs.reduce((s, c) => s + utf8Len(c.cp), 0);
    return { q: `A short string is made of these code points:\n\n**${cs.map((c) => hexCp(c.cp) + (c.ch ? ` (${c.ch})` : "")).join(", ")}**\n\nHow many bytes does it take in UTF-8?`, a: num(tot), unit: "bytes", hints: ["Work out the bytes for each code point, then add.", "1 byte up to 007F, 2 up to 07FF, 3 up to FFFF, otherwise 4."], steps: [cs.map((c) => `${hexCp(c.cp)}: ${utf8Len(c.cp)}`).join(", "), `Total: **${tot}** bytes`], data: { cps: cs.map((c) => c.cp) } };
  },
};

/* ============================================================ perceptron */
G["cs.perceptron"] = {
  lesson: "A **perceptron** is the simplest artificial neuron, the building block of neural networks. It multiplies each input by a **weight**, adds them up, adds a **bias**, and then makes a decision: output **1 if the total is greater than 0**, otherwise **0**.\n\ntotal = w₁x₁ + w₂x₂ + ... + b. Big positive weights mean \"this input pushes towards yes\"; negative weights push towards no.\n\nIt **learns** from mistakes. With learning rate 1, after each example: new weight = old weight + (target − output) × input, and new bias = old bias + (target − output). If the output was right, nothing changes.",
  gen(r, level) {
    const n = level >= 4 ? 3 : 2;
    for (let t = 0; t < 100; t++) {
      const w = Array.from({ length: n }, () => r.int(-5, 5)), x = Array.from({ length: n }, () => r.int(level >= 3 ? -2 : 0, 3)), b = level === 1 ? 0 : r.int(-6, 6);
      const tot = w.reduce((s, wi, i) => s + wi * x[i], 0) + b;
      if (tot === 0) continue;
      const out = tot > 0 ? 1 : 0;
      const ws = w.map((wi, i) => `w${i + 1} = ${wi}`).join(", "), xs = x.map((xi, i) => `x${i + 1} = ${xi}`).join(", ");
      const calc = `${w.map((wi, i) => `(${wi})(${x[i]})`).join(" + ")}${level > 1 ? ` + (${b})` : ""} = ${tot}`;
      if (level <= 2) return { q: `A perceptron has weights ${ws}${level > 1 ? ` and bias b = ${b}` : ""}. The inputs are ${xs}. What is the weighted total${level > 1 ? " (including the bias)" : ""}?`, a: num(tot), hints: ["Multiply each input by its weight.", level > 1 ? "Add the products, then add the bias." : "Add the products."], steps: [calc, `**${tot}**`], data: { w, x, b, ask: "total" } };
      if (level <= 4) return { q: `A perceptron has weights ${ws} and bias b = ${b}. It outputs 1 if the total is greater than 0, otherwise 0. What does it output for ${xs}?`, a: num(out), hints: ["Work out w·x + b first.", "Then compare it with 0."], steps: [calc, `${tot} ${tot > 0 ? "> 0" : "≤ 0"}, so the output is **${out}**.`], data: { w, x, b, ask: "out" } };
      const target = 1 - out, nw = w[0] + (target - out) * x[0];
      if (x[0] === 0) continue;
      return { q: `A perceptron has weights ${ws} and bias b = ${b} (output 1 if the total > 0, else 0). For the inputs ${xs} the correct answer is **${target}**. Using learning rate 1, what is the **new value of w1** after this example?`, a: num(nw), hints: ["First find what the perceptron outputs now.", "new w1 = w1 + (target − output) × x1"], steps: [calc, `Output ${out}, target ${target}, error ${target - out}.`, `${w[0]} + (${target - out}) × ${x[0]} = **${nw}**`], data: { w, x, b, ask: "learn", target } };
    }
    throw new Error("perceptron");
  },
};

/* ======================================================== BST, more ops */
function bIns(t, v) { if (!t) return { v, l: null, r: null }; if (v < t.v) t.l = bIns(t.l, v); else t.r = bIns(t.r, v); return t; }
export const bstOf = (vals) => vals.reduce((t, v) => bIns(t, v), null);
const preO = (t) => (t ? [t.v, ...preO(t.l), ...preO(t.r)] : []);
const inO = (t) => (t ? [...inO(t.l), t.v, ...inO(t.r)] : []);
const hgt = (t) => (t ? 1 + Math.max(hgt(t.l), hgt(t.r)) : 0);
function treeVis(t) { const xs = inO(t), nodes = [], edges = []; (function w(n, d) { if (!n) return; nodes.push({ id: String(n.v), label: String(n.v), x: xs.indexOf(n.v), depth: d }); for (const c of [n.l, n.r]) if (c) { edges.push([String(n.v), String(c.v)]); w(c, d + 1); } })(t, 0); return { type: "cs-tree", nodes, edges }; }
export function bstDelete(t, v) { if (!t) return null; if (v < t.v) { t.l = bstDelete(t.l, v); return t; } if (v > t.v) { t.r = bstDelete(t.r, v); return t; } if (!t.l) return t.r; if (!t.r) return t.l; let s = t.r; while (s.l) s = s.l; t.v = s.v; t.r = bstDelete(t.r, s.v); return t; }
G["cs.bstMore"] = {
  lesson: "In a **binary search tree** every node's left subtree holds smaller values and its right subtree holds larger values. Values are inserted by walking down from the root: left if smaller, right if larger.\n\nA **leaf** is a node with no children. The **depth** of a node is the number of edges from the root (the root has depth 0). The **in-order successor** of a value is the next larger value in the tree: go right once, then as far left as possible (or, if there is no right child, it is an ancestor).\n\nTo **delete** a node with two children, replace its value with its in-order successor's value, then delete the successor from the right subtree. Preorder lists a node, then its left subtree, then its right subtree.",
  gen(r, level) {
    const n = L(level, [5, 6, 6, 7, 8]);
    for (let t = 0; t < 100; t++) {
      const vals = distinct(r, n, 1, 70), tree = bstOf(vals);
      if (hgt(tree) >= n - 1 && t < 80) continue;
      const visual = treeVis(tree), sorted = vals.slice().sort((a, b) => a - b);
      const head = `These values are inserted in order into an empty binary search tree: **${vals.join(", ")}**.`;
      if (level === 1) { const mx = r.chance(0.5); const v = mx ? sorted[n - 1] : sorted[0]; return { q: `${head}\n\nWhich value do you reach by starting at the root and always going ${mx ? "**right**" : "**left**"} until you cannot go further?`, a: num(v), visual, hints: [mx ? "Going right always moves to larger values." : "Going left always moves to smaller values."], steps: [`That is the ${mx ? "largest" : "smallest"} value: **${v}**.`], data: { vals, ask: mx ? "max" : "min" } }; }
      if (level === 2) { let c = 0; (function w(x) { if (!x) return; if (!x.l && !x.r) c++; w(x.l); w(x.r); })(tree); return { q: `${head}\n\nHow many **leaves** (nodes with no children) does the tree have?`, a: num(c), visual, hints: ["Build the tree, then count the nodes at the ends of branches."], steps: [`Leaves: **${c}**`], data: { vals, ask: "leaves" } }; }
      if (level === 3) { const v = r.pick(vals.slice(1)); let d = 0, x = tree; while (x.v !== v) { x = v < x.v ? x.l : x.r; d++; } return { q: `${head}\n\nWhat is the **depth** of the node ${v}? (The root has depth 0.)`, a: num(d), visual, hints: ["Count the edges on the path from the root down to the node."], steps: [`Path from the root has **${d}** edges.`], data: { vals, ask: "depth", v } }; }
      if (level === 4) { const i = r.int(0, n - 2); const v = sorted[i]; return { q: `${head}\n\nWhat is the **in-order successor** of ${v} (the next larger value in the tree)?`, a: num(sorted[i + 1]), visual, hints: ["An in-order traversal lists the values from smallest to largest.", "The successor comes right after it in that list."], steps: [`In order: ${sorted.join(", ")}.`, `After ${v} comes **${sorted[i + 1]}**.`], data: { vals, ask: "succ", v } }; }
      const two = []; (function w(x) { if (!x) return; if (x.l && x.r) two.push(x.v); w(x.l); w(x.r); })(tree);
      if (!two.length) continue;
      const v = r.pick(two), after = preO(bstDelete(bstOf(vals), v));
      return { q: `${head}\n\nNode **${v}** is deleted (it has two children, so it is replaced by its in-order successor). List the tree in **preorder** afterwards, separated by commas.`, a: listAns(after), keypad: "text", visual, hints: [`The in-order successor of ${v} is ${sorted[sorted.indexOf(v) + 1]}.`, "Preorder: node, left subtree, right subtree."], steps: [`Preorder after deleting: **${after.join(", ")}**`], data: { vals, ask: "delete", v } };
    }
    throw new Error("bstMore");
  },
};

/* ========================================================== equivalence */
const V = (n) => ({ k: "var", n }), NOT = (a) => ({ k: "not", a }), AND = (a, b) => ({ k: "and", a, b }), OR = (a, b) => ({ k: "or", a, b });
const size = (e) => (e.k === "var" ? 1 : e.k === "not" ? 1 + size(e.a) : 1 + size(e.a) + size(e.b));
const ENUM = {};
function enumerate(vs) {
  const key = vs.join("");
  if (ENUM[key]) return ENUM[key];
  const lits = vs.flatMap((v) => [V(v), NOT(V(v))]);
  const d1 = []; for (const op of [AND, OR]) for (let i = 0; i < lits.length; i++) for (let j = i + 1; j < lits.length; j++) d1.push(op(lits[i], lits[j]));
  const terms = [...lits, ...d1];
  const all = [...terms];
  for (const op of [AND, OR]) for (let i = 0; i < d1.length; i++) for (let j = 0; j < terms.length; j++) { if (terms[j] === d1[i]) continue; all.push(op(d1[i], terms[j])); }
  const items = all.map((e) => ({ e, tex: bTex(e), tt: truthTable(e, vs).map(Number).join(""), s: size(e) }));
  const byTT = {}; for (const it of items) (byTT[it.tt] = byTT[it.tt] || []).push(it);
  return (ENUM[key] = { items, byTT });
}
function randExpr(r, vs, depth) { if (depth === 0) return r.chance(0.3) ? NOT(V(r.pick(vs))) : V(r.pick(vs)); const k = r.pick(["and", "or", "and", "or", "not"]); if (k === "not") return NOT(randExpr(r, vs, depth - 1).k === "var" ? randExpr(r, vs, depth) : randExpr(r, vs, depth - 1)); return { k, a: randExpr(r, vs, depth - 1), b: randExpr(r, vs, depth - 1) }; }
G["cs.equivExpr"] = {
  lesson: "Two Boolean expressions are **equivalent** if they give the same output for **every** combination of inputs, that is, they have the same truth table. Simplifying a circuit means finding a smaller equivalent expression, which needs fewer gates.\n\nUseful laws: **De Morgan**: $\\neg(A \\land B) = \\neg A \\lor \\neg B$ and $\\neg(A \\lor B) = \\neg A \\land \\neg B$. **Distributive**: $A \\land (B \\lor C) = (A \\land B) \\lor (A \\land C)$. **Absorption**: $A \\lor (A \\land B) = A$. **Complement**: $A \\land \\neg A = 0$ and $A \\lor \\neg A = 1$. **Double negation**: $\\neg\\neg A = A$.\n\nWhen unsure, build both truth tables and compare them row by row. Here $\\land$ is AND, $\\lor$ is OR and $\\neg$ is NOT. Without brackets, NOT is done first, then AND, then OR: $A \\land B \\lor C$ means $(A \\land B) \\lor C$.",
  gen(r, level, p = {}) {
    const vs = level >= 4 || p.three ? ["A", "B", "C"] : ["A", "B"];
    const { items, byTT } = enumerate(vs);
    for (let t = 0; t < 300; t++) {
      let target;
      if (level === 1) target = NOT(r.pick([AND, OR])(V(vs[0]), V(vs[1])));
      else target = randExpr(r, vs, L(level, [1, 2, 2, 2, 3]));
      if (target.k === "var" || size(target) < 3 || size(target) > 11) continue;
      const tt = truthTable(target, vs).map(Number).join("");
      if (/^0+$|^1+$/.test(tt)) continue;
      const ttex = bTex(target);
      const same = (byTT[tt] || []).filter((it) => it.tex !== ttex);
      if (!same.length) continue;
      const minS = Math.min(...same.map((it) => it.s));
      const corr = r.pick(same.filter((it) => it.s === minS));
      const near = items.filter((it) => it.tt !== tt && Math.abs(it.s - corr.s) <= 2);
      const wr = []; const seen = new Set([corr.tex, ttex]);
      for (const it of r.shuffle(near.slice())) { if (wr.length >= 3) break; if (seen.has(it.tex) || wr.some((w) => w.tt === it.tt)) continue; seen.add(it.tex); wr.push(it); }
      if (wr.length < 3) continue;
      return mc(r, {
        q: `Which expression is **equivalent** to $${ttex}$?`, correct: corr.tex, wrongs: wr.map((w) => w.tex), n: 4, label: (s) => `$${s}$`,
        hints: ["Try De Morgan's laws or the distributive law.", "Or build truth tables: the right answer matches on every row."],
        steps: [`Truth table of $${ttex}$ (rows ${vs.join("")} = ${vs.map(() => "0").join("")} … ${vs.map(() => "1").join("")}): ${tt}.`, `$${corr.tex}$ has the same truth table.`, `**$${corr.tex}$**`],
        data: { vs, target, exprs: Object.fromEntries([[corr.tex, corr.e], ...wr.map((w) => [w.tex, w.e])]) },
      });
    }
    throw new Error("equivExpr");
  },
};

/* ================================================================ subnet */
export const ip2n = (s) => s.split(".").reduce((a, o) => a * 256 + Number(o), 0);
export const n2ip = (n) => [24, 16, 8, 0].map((sh) => Math.floor(n / 2 ** sh) % 256).join(".");
const maskN = (p) => (2 ** 32 - 2 ** (32 - p));
const netOf = (n, p) => n - (n % 2 ** (32 - p));
function randIp(r) { const k = r.int(0, 2); return k === 0 ? `10.${r.int(0, 255)}.${r.int(0, 255)}.${r.int(1, 254)}` : k === 1 ? `172.${r.int(16, 31)}.${r.int(0, 255)}.${r.int(1, 254)}` : `192.168.${r.int(0, 255)}.${r.int(1, 254)}`; }
G["cs.subnet"] = {
  lesson: "An IPv4 address is 32 bits, written as four numbers 0-255 (octets), like 192.168.5.77. The **prefix** /p (CIDR notation) says the first p bits are the **network** part and the rest identify the **host**.\n\nThe **network address** has all host bits set to 0; the **broadcast address** has all host bits set to 1. For a /24, the last octet is the host part: 192.168.5.77/24 is on network 192.168.5.0, broadcast 192.168.5.255.\n\nFor other prefixes, find the **block size** in the octet where the split happens: block = 2^(host bits in that octet). For /26 the block is 64, so the last octet's networks start at 0, 64, 128, 192. 77 is in the block starting at 64: network 192.168.5.64, broadcast 192.168.5.127. Two addresses are on the same subnet if they have the same network address.",
  gen(r, level) {
    const p = level === 1 ? 24 : level === 5 ? r.int(16, 23) : r.int(25, 30);
    const ip = randIp(r), n = ip2n(ip), net = netOf(n, p), bc = net + 2 ** (32 - p) - 1;
    const kind = L(level, ["net", "net", "bcast", "same", r.pick(["net", "bcast"])]);
    if (kind === "same") {
      const other = r.chance(0.5) ? net + r.int(0, 2 ** (32 - p) - 1) : (net + 2 ** (32 - p) * r.pick([-1, 1, 2]) + r.int(0, 2 ** (32 - p) - 1));
      const same = netOf(other, p) === net;
      return mc(r, { q: `Are **${ip}/${p}** and **${n2ip(other)}/${p}** on the same subnet?`, correct: same ? "Yes" : "No", wrongs: [same ? "No" : "Yes"], n: 2, hints: [`/${p} leaves ${32 - p} host bits, so blocks of ${2 ** (32 - p)} addresses in the last octet.`, "Find the network address of each and compare."], steps: [`${ip} → network ${n2ip(net)}; ${n2ip(other)} → network ${n2ip(netOf(other, p))}.`, `**${same ? "Yes" : "No"}**`], data: { ip, p, other: n2ip(other), kind } });
    }
    const ans = n2ip(kind === "net" ? net : bc);
    return { q: `What is the **${kind === "net" ? "network" : "broadcast"} address** for **${ip}/${p}**?`, a: txt([ans], { display: ans }), keypad: "text", hints: [`/${p}: ${32 - p} host bits. ${p >= 24 ? `Block size in the last octet: ${2 ** (32 - p)}.` : `Block size in the third octet: ${2 ** (24 - p)}.`}`, kind === "net" ? "Set all the host bits to 0." : "Set all the host bits to 1."], steps: [`Network: ${n2ip(net)}, broadcast: ${n2ip(bc)}.`, `**${ans}**`], data: { ip, p, kind } };
  },
};

/* ================================================================ clock */
G["cs.clock"] = {
  lesson: "A processor's **clock** ticks billions of times a second; 1 GHz = 1,000,000,000 cycles per second. The **cycle time** is 1 ÷ frequency: at 2 GHz each cycle takes 0.5 nanoseconds (ns).\n\nDifferent instructions take different numbers of cycles. The average is the **CPI** (cycles per instruction). **CPU time = instructions × CPI ÷ clock rate.** For example, 4 billion instructions at CPI 1.5 on a 3 GHz CPU take 4 × 1.5 ÷ 3 = 2 seconds.\n\nIf a program has a mix of instruction types, the average CPI is the weighted average of each type's CPI. A faster clock does not always win: a lower CPI can matter more.",
  gen(r, level) {
    for (let t = 0; t < 100; t++) {
      if (level === 1) { const f = r.pick([1, 2, 4, 5, 8, 10]); return { q: `What is the cycle time, in **nanoseconds**, of a **${f} GHz** processor?`, a: num(1 / f, { tol: 1e-9 }), unit: "ns", hints: ["Cycle time = 1 ÷ frequency.", "1 GHz gives 1 ns per cycle."], steps: [`1 ÷ ${f} = **${1 / f}** ns`], data: { kind: "cycle", f } }; }
      if (level === 2) { const f = r.int(2, 5), us = r.int(2, 20); return { q: `A **${f} GHz** processor runs for **${us} microseconds**. How many clock cycles is that? (1 microsecond = 1000 ns)`, a: num(f * 1000 * us), unit: "cycles", hints: [`A ${f} GHz clock ticks ${f} times every nanosecond.`], steps: [`${us} µs = ${us * 1000} ns`, `${us * 1000} × ${f} = **${f * 1000 * us}** cycles`], data: { kind: "cycles", f, us } }; }
      if (level === 3) { const f = r.pick([2, 2.5, 3, 4]), ni = r.int(2, 12), cpi = r.pick([1, 1.5, 2, 2.5]); const s = r2(ni * cpi / f); if (!near2(ni * cpi / f)) continue; return { q: `A program runs **${ni} billion** instructions with an average CPI of **${cpi}** on a **${f} GHz** processor. How many **seconds** does it take?`, a: num(s, { tol: 1e-6 }), unit: "s", hints: ["CPU time = instructions × CPI ÷ clock rate.", "Billions cancel with GHz."], steps: [`${ni} × ${cpi} ÷ ${f} = **${s}** s`], data: { kind: "time", ni, cpi, f } }; }
      if (level === 4) { const ps = r.pick([[50, 30, 20], [60, 25, 15], [40, 40, 20], [70, 20, 10], [50, 25, 25]]), cs = [1, r.int(2, 3), r.int(4, 6)]; const avg = ps.reduce((s, x, i) => s + x * cs[i], 0) / 100; return { q: `A program's instructions are **${ps[0]}%** simple (${cs[0]} cycle), **${ps[1]}%** memory (${cs[1]} cycles) and **${ps[2]}%** branch (${cs[2]} cycles). What is the average **CPI**?`, a: num(avg, { tol: 1e-6 }), hints: ["Multiply each fraction by its cycles and add.", `${ps[0]}% = ${ps[0] / 100}`], steps: [`${ps.map((x, i) => `${x / 100} × ${cs[i]}`).join(" + ")} = **${avg}**`], data: { kind: "cpi", ps, cs } }; }
      const fA = r.pick([2, 3, 4]), fB = r.pick([2, 3, 4]), cA = r.pick([1, 1.5, 2, 3]), cB = r.pick([1, 1.5, 2, 3]);
      const tA = cA / fA, tB = cB / fB; if (tA === tB) continue; const sp = Math.max(tA, tB) / Math.min(tA, tB);
      const faster = tA < tB ? "A" : "B";
      return { q: `CPU **A** runs at ${fA} GHz with CPI ${cA}. CPU **B** runs at ${fB} GHz with CPI ${cB}. Both run the same program. How many times faster is CPU **${faster}**? (Round to 2 decimal places.)`, a: num(r2(sp), { tol: 0.006 }), hints: ["Time per instruction = CPI ÷ clock rate.", "Speedup = slower time ÷ faster time."], steps: [`A: ${cA}/${fA} = ${fx(tA)} ns per instruction; B: ${cB}/${fB} = ${fx(tB)} ns.`, `Speedup ≈ **${fx(sp)}**`], data: { kind: "speedup", fA, fB, cA, cB } };
    }
    throw new Error("clock");
  },
};

/* ================================================================= heap */
export function heapPush(h, v) { h.push(v); let i = h.length - 1; while (i > 0) { const p = Math.floor((i - 1) / 2); if (h[p] <= h[i]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; } return h; }
export function heapPop(h) { const last = h.pop(); if (!h.length) return h; h[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, rr = l + 1; let m = i; if (l < h.length && h[l] < h[m]) m = l; if (rr < h.length && h[rr] < h[m]) m = rr; if (m === i) break; [h[m], h[i]] = [h[i], h[m]]; i = m; } return h; }
G["cs.heap"] = {
  lesson: "A **min-heap** is a binary tree where every parent is smaller than (or equal to) its children, so the smallest value is always at the top. Priority queues and fast sorting (heapsort) use heaps.\n\nIt is stored in an **array** level by level: the root at index 0, and the children of index i at **2i + 1** and **2i + 2**.\n\n**Insert**: put the new value at the end, then **sift up**: while it is smaller than its parent, swap them. **Remove the minimum**: take the root out, move the **last** value to the root, then **sift down**: swap it with its smaller child while it is bigger than that child.",
  gen(r, level) {
    const n = L(level, [3, 4, 6, 6, 7]);
    const vals = distinct(r, n, 1, 60);
    const h = []; for (const v of vals) heapPush(h, v);
    if (level <= 3) return { q: `These values are inserted one at a time into an empty **min-heap**: **${vals.join(", ")}**. What does the heap array look like at the end? Type it separated by commas.`, a: listAns(h), keypad: "text", hints: ["Add each value at the end, then swap it upwards while it is smaller than its parent.", "The parent of index i is (i − 1) // 2."], steps: [`Heap array: **[${h.join(", ")}]**`], data: { vals, pops: 0 } };
    const pops = level === 4 ? 1 : r.int(1, 2);
    const h2 = h.slice(); for (let i = 0; i < pops; i++) heapPop(h2);
    return { q: `This min-heap array was built by inserting ${vals.join(", ")}:\n\n**[${h.join(", ")}]**\n\nThe minimum is removed **${pops === 1 ? "once" : "twice"}**. What does the array look like afterwards? Type it separated by commas.`, a: listAns(h2), keypad: "text", hints: ["Move the last value to the root, then sift it down.", "Swap with the smaller child each time."], steps: [`After removing ${pops === 1 ? "the minimum" : "the minimum twice"}: **[${h2.join(", ")}]**`], data: { vals, pops } };
  },
};

/* ============================================================== huffman */
export function huffTotal(fr) { const q = fr.slice(); let tot = 0; while (q.length > 1) { q.sort((a, b) => a - b); const s = q.shift() + q.shift(); tot += s; q.push(s); } return tot; }
G["cs.huffman"] = {
  lesson: "**Huffman coding** compresses data by giving **short codes to common symbols** and longer codes to rare ones. Its codes are *prefix-free*: no code is the start of another, so the bits can be decoded without separators.\n\nTo build the tree: list the frequencies, repeatedly **join the two smallest** into a new node whose frequency is their sum, and repeat until one node is left. Each symbol's code length is its depth in the tree.\n\nNeat fact: the total number of bits for the whole message equals the **sum of all the merged totals** you made along the way. A fixed-length code for k symbols instead needs ⌈log₂ k⌉ bits for every symbol.",
  gen(r, level) {
    const k = L(level, [3, 4, 5, 5, 6]);
    const fr = Array.from({ length: k }, () => r.int(1, L(level, [10, 12, 15, 20, 25])));
    const syms = LETTERS.slice(0, k).split("");
    const tot = huffTotal(fr), count = fr.reduce((a, b) => a + b, 0);
    const merges = []; { const q = fr.slice(); while (q.length > 1) { q.sort((a, b) => a - b); const a = q.shift(), b = q.shift(); merges.push(`${a} + ${b} = ${a + b}`); q.push(a + b); } }
    const table = `Symbol frequencies: ${syms.map((s, i) => `**${s}**: ${fr[i]}`).join(", ")}`;
    if (level === 4) { const fixed = Math.ceil(Math.log2(k)) * count; return { q: `${table}\n\nHow many bits does Huffman coding **save** compared with a fixed-length code (${Math.ceil(Math.log2(k))} bits per symbol)?`, a: num(fixed - tot), unit: "bits", hints: ["Huffman total = the sum of all merged totals.", `Fixed total = ${Math.ceil(Math.log2(k))} × ${count}.`], steps: [`Merges: ${merges.join("; ")}`, `Huffman: ${tot} bits; fixed: ${fixed} bits.`, `Saved: **${fixed - tot}** bits`], data: { fr, ask: "save" } }; }
    if (level === 5) { const avg = r2(tot / count); return { q: `${table}\n\nWith a Huffman code, what is the **average** number of bits per symbol? (Round to 2 decimal places.)`, a: num(avg, { tol: 0.006 }), hints: ["Find the total bits, then divide by the number of symbols in the message."], steps: [`Merges: ${merges.join("; ")}`, `Total ${tot} bits ÷ ${count} symbols ≈ **${fx(tot / count)}**`], data: { fr, ask: "avg" } }; }
    return { q: `${table}\n\nUsing a Huffman code, how many bits does the whole message take?`, a: num(tot), unit: "bits", hints: ["Repeatedly join the two smallest frequencies.", "Add up every merged total."], steps: [`Merges: ${merges.join("; ")}`, `Total: **${tot}** bits`], data: { fr, ask: "total" } };
  },
};

/* ======================================================= weighted graphs */
function randWGraph(r, n, extra) {
  const nodes = LETTERS.slice(0, n).split(""), edges = [], has = new Set();
  const ws = r.shuffle(Array.from({ length: 20 }, (_, i) => i + 1));
  const add = (a, b) => { const k = [a, b].sort().join(""); if (a === b || has.has(k)) return false; has.add(k); edges.push([a, b, ws[edges.length]]); return true; };
  const order = r.shuffle(nodes.slice());
  for (let i = 1; i < n; i++) add(order[i], order[r.int(0, i - 1)]);
  for (let t = 0, c = 0; t < 100 && c < extra; t++) if (add(r.pick(nodes), r.pick(nodes))) c++;
  return { nodes, edges };
}
export function kruskal(g) { const par = Object.fromEntries(g.nodes.map((x) => [x, x])); const f = (x) => (par[x] === x ? x : (par[x] = f(par[x]))); const out = []; for (const e of g.edges.slice().sort((a, b) => a[2] - b[2])) { const a = f(e[0]), b = f(e[1]); if (a !== b) { par[a] = b; out.push(e); } } return out; }
G["cs.mst"] = {
  lesson: "A **spanning tree** of a connected graph uses some of its edges to connect **every** node with no loops; with n nodes it always has n − 1 edges. The **minimum spanning tree (MST)** is the one with the smallest total weight, such as the cheapest way to cable every building on a campus.\n\n**Kruskal's algorithm**: sort the edges from lightest to heaviest. Take each edge in turn and add it **unless** it would make a loop with edges already chosen. Stop when you have n − 1 edges.\n\n(**Prim's algorithm** grows the tree from one node instead, always adding the cheapest edge leaving the tree; it finds the same total.)",
  gen(r, level) {
    const n = L(level, [4, 5, 5, 6, 7]);
    const g = randWGraph(r, n, L(level, [2, 2, 3, 4, 5]));
    const t = kruskal(g), tot = t.reduce((s, e) => s + e[2], 0);
    const visual = { type: "cs-graph", nodes: g.nodes, edges: g.edges };
    if (level === 5) return { q: "Kruskal's algorithm is run on this graph (edge numbers are weights). What is the weight of the **third** edge it adds to the tree?", a: num(t[2][2]), visual, hints: ["List the edges from lightest to heaviest.", "Skip any edge that would make a loop."], steps: [`Edges added: ${t.map((e) => `${e[0]}${e[1]} (${e[2]})`).join(", ")}.`, `The third is weight **${t[2][2]}**.`], data: { g, ask: "third" } };
    return { q: "What is the **total weight** of the minimum spanning tree of this graph? (Edge numbers are weights.)", a: num(tot), visual, hints: ["Add edges from lightest to heaviest, skipping any that make a loop.", `You need ${n - 1} edges.`], steps: [`Chosen edges: ${t.map((e) => `${e[0]}${e[1]} (${e[2]})`).join(", ")}.`, `Total: **${tot}**`], data: { g, ask: "total" } };
  },
};

/* ======================================================= topological sort */
export const topoValid = (order, edges) => edges.every(([a, b]) => order.indexOf(a) < order.indexOf(b));
G["cs.topo"] = {
  lesson: "A **directed acyclic graph (DAG)** has arrows and no loops. It can show tasks where some must happen before others: an arrow A → B means *A must be done before B*. Course prerequisites, build systems and spreadsheets all work like this.\n\nA **topological order** lists every node so that every arrow points **forwards** (from earlier to later in the list). There can be several valid orders.\n\nTo check an order, look at each arrow and make sure its tail comes before its head. To make one, repeatedly take a node with no arrows coming into it from the nodes that are left.",
  gen(r, level) {
    const n = L(level, [4, 5, 5, 6, 6]);
    for (let t = 0; t < 200; t++) {
      const nodes = LETTERS.slice(0, n).split("");
      const hidden = r.shuffle(nodes.slice());
      const edges = [], has = new Set();
      const want = L(level, [3, 4, 5, 6, 7]);
      for (let k = 0; k < 100 && edges.length < want; k++) { const i = r.int(0, n - 2), j = r.int(i + 1, n - 1); const key = hidden[i] + hidden[j]; if (!has.has(key)) { has.add(key); edges.push([hidden[i], hidden[j]]); } }
      const valid = [hidden.join("")];
      const wrongs = new Set();
      for (let k = 0; k < 200 && wrongs.size < 3; k++) { const p = r.shuffle(nodes.slice()); if (!topoValid(p, edges)) wrongs.add(p.join("")); }
      if (wrongs.size < 3) continue;
      const lbl = (s) => s.split("").join(" → ");
      return mc(r, {
        q: "An arrow X → Y means X must come before Y. Which list is a valid **topological order** of this graph?", correct: valid[0], wrongs: [...wrongs], n: 4, label: lbl,
        visual: { type: "cs-graph", nodes, edges, directed: true },
        hints: ["Check every arrow: its start must come earlier in the list than its end.", "Which node has no arrows coming in? It must be near the start."],
        steps: [`In **${lbl(valid[0])}** every arrow points forwards.`], data: { edges },
      });
    }
    throw new Error("topo");
  },
};

/* ========================================================== hash chaining */
G["cs.hashChain"] = {
  lesson: "A **hash table** stores keys in an array of **buckets**. A **hash function** picks the bucket; here it is **h(k) = k mod m**, the remainder when k is divided by the table size m.\n\nWhen two keys land in the same bucket it is a **collision**. With **separate chaining**, each bucket holds a list (chain), and a new key is added to the **end** of its bucket's chain.\n\nSearching for a key means computing its bucket and walking along that chain, comparing one key at a time. Short chains keep lookups fast, which is why the table is made bigger when it gets too full (its **load factor**, keys ÷ buckets, grows).",
  gen(r, level) {
    const m = r.pick(L(level, [[5, 7], [7, 8], [7, 9, 10], [8, 10, 11], [9, 11, 13]]));
    const keys = distinct(r, L(level, [5, 6, 8, 9, 10]), 10, 99);
    const table = Array.from({ length: m }, () => []); for (const k of keys) table[k % m].push(k);
    const head = `Keys **${keys.join(", ")}** are inserted in that order into a hash table with **m = ${m}** buckets (0 to ${m - 1}), using h(k) = k mod ${m} and separate chaining (new keys go on the end of the chain).`;
    const kind = L(level, ["bucket", "count", "longest", "empty", "search"]);
    const steps0 = `Buckets: ${table.map((c, i) => `${i}: [${c.join(", ")}]`).join("; ")}`;
    if (kind === "bucket") { const k = r.pick(keys); return { q: `${head}\n\nWhich bucket does **${k}** go in?`, a: num(k % m), hints: [`Divide ${k} by ${m} and take the remainder.`], steps: [`${k} mod ${m} = **${k % m}**`], data: { m, keys, kind, k } }; }
    if (kind === "count") { const b = r.pick(keys) % m; return { q: `${head}\n\nHow many keys end up in bucket **${b}**?`, a: num(table[b].length), hints: ["Work out k mod m for every key."], steps: [steps0, `Bucket ${b} holds **${table[b].length}** keys.`], data: { m, keys, kind, b } }; }
    if (kind === "longest") return { q: `${head}\n\nHow long is the **longest** chain?`, a: num(Math.max(...table.map((c) => c.length))), hints: ["Put every key in its bucket, then compare the chain lengths."], steps: [steps0, `Longest chain: **${Math.max(...table.map((c) => c.length))}**`], data: { m, keys, kind } };
    if (kind === "empty") return { q: `${head}\n\nHow many buckets are left **empty**?`, a: num(table.filter((c) => !c.length).length), hints: ["Mark each bucket that gets at least one key."], steps: [steps0, `Empty buckets: **${table.filter((c) => !c.length).length}**`], data: { m, keys, kind } };
    const deep = keys.filter((x) => table[x % m].indexOf(x) > 0), k = deep.length ? r.pick(deep) : r.pick(keys);
    const pos = table[k % m].indexOf(k) + 1;
    return { q: `${head}\n\nSearching for **${k}**, how many keys are compared (including ${k} itself)?`, a: num(pos), hints: [`${k} is in bucket ${k % m}.`, "Walk along that chain from the start."], steps: [steps0, `${k} is number ${pos} in bucket ${k % m}'s chain: **${pos}** comparisons.`], data: { m, keys, kind, k } };
  },
};

/* ================================================================ mod exp */
export const modPow = (b, e, m) => { let x = 1; b %= m; for (let i = 0; i < e; i++) x = (x * b) % m; return x; };
export const modInv = (a, m) => { for (let d = 1; d < m; d++) if ((a * d) % m === 1) return d; return null; };
const SMALLP = [3, 5, 7, 11, 13, 17, 19, 23];
G["cs.modCrypto"] = {
  lesson: (p = {}) => (p.kind === "dh"
    ? "**Diffie-Hellman key exchange** lets two people agree on a shared secret over a public channel. They publicly agree on a prime **p** and a base **g**. Alice picks a secret a and sends **A = gᵃ mod p**; Bob picks a secret b and sends **B = gᵇ mod p**.\n\nAlice computes **Bᵃ mod p** and Bob computes **Aᵇ mod p**. Both equal g^(ab) mod p, the **shared secret**, but an eavesdropper who sees only p, g, A and B would have to solve the hard *discrete logarithm* problem to find it.\n\nTo compute a power mod p by hand, multiply step by step and reduce mod p after every multiplication so the numbers stay small. Real systems use numbers hundreds of digits long."
    : "**Modular arithmetic** is clock arithmetic: a mod n is the remainder after dividing by n. To compute bᵉ mod n by hand, multiply one factor at a time and reduce mod n after **each** step.\n\n**RSA** (toy version): pick primes p and q. Then n = p × q and φ(n) = (p − 1)(q − 1). Choose e with no common factor with φ(n). The private key d is the **inverse** of e mod φ(n): the number with e × d mod φ(n) = 1.\n\nTo **encrypt** a message number m: c = mᵉ mod n. To decrypt: m = cᵈ mod n. Security comes from how hard it is to factor a huge n back into p and q."),
  gen(r, level, p = {}) {
    for (let t = 0; t < 200; t++) {
      if (p.kind === "dh") {
        const P = r.pick(L(level, [[11, 13], [13, 17, 19], [17, 19, 23], [23, 29, 31], [29, 31, 37]])), g = r.int(2, 6), a = r.int(2, L(level, [3, 4, 5, 6, 7])), b = r.int(2, L(level, [3, 4, 5, 6, 7]));
        const A = modPow(g, a, P), B = modPow(g, b, P), s = modPow(B, a, P);
        if (A <= 1 || B <= 1) continue;
        if (level <= 2) return { q: `Diffie-Hellman with public p = ${P} and g = ${g}. Alice's secret is a = ${a}. What does she send? (A = gᵃ mod p)`, a: num(A), hints: ["Multiply g by itself a times, reducing mod p each time."], steps: [`${g}^${a} mod ${P} = **${A}**`], data: { kind: "dhA", P, g, a } };
        return { q: `Diffie-Hellman with public p = ${P} and g = ${g}. Alice's secret is a = ${a}; Bob's secret is b = ${b}. What is their **shared secret**?`, a: num(s), hints: [`First find B = ${g}^${b} mod ${P}.`, "Then Alice computes Bᵃ mod p."], steps: [`A = ${A}, B = ${B}.`, `${B}^${a} mod ${P} = ${s} (and ${A}^${b} mod ${P} = ${modPow(A, b, P)}).`, `Shared secret: **${s}**`], data: { kind: "dhS", P, g, a, b } };
      }
      if (level === 1) { const b = r.int(2, 9), e = r.int(2, 5), m = r.int(7, 30); return { q: `What is **${b}^${e} mod ${m}**?`, a: num(modPow(b, e, m)), hints: ["Multiply step by step, taking the remainder mod n each time."], steps: [`${b}^${e} = ${b ** e}`, `${b ** e} mod ${m} = **${modPow(b, e, m)}**`], data: { kind: "pow", b, e, m } }; }
      const [P, Q] = r.sample(SMALLP.slice(0, L(level, [4, 5, 6, 8, 8])), 2), n = P * Q, phi = (P - 1) * (Q - 1);
      const es = [3, 5, 7, 11, 13].filter((e) => e < phi && gcdA(e, phi) === 1); if (!es.length) continue;
      const e = r.pick(es), d = modInv(e, phi);
      if (level === 2) { if (d === e) continue; return { q: `In toy RSA, φ(n) = **${phi}** and e = **${e}**. What is the private key d? (d is the number from 1 to ${phi - 1} with e × d mod ${phi} = 1.)`, a: num(d), hints: [`Try multiples of ${e} and look for one that is 1 more than a multiple of ${phi}.`], steps: [`${e} × ${d} = ${e * d} = ${Math.floor(e * d / phi)} × ${phi} + 1`, `d = **${d}**`], data: { kind: "inv", e, phi } }; }
      if (level === 3) return { q: `Toy RSA uses the primes p = **${P}** and q = **${Q}**. What is φ(n) = (p − 1)(q − 1)?`, a: num(phi), hints: ["Subtract 1 from each prime and multiply."], steps: [`(${P} − 1)(${Q} − 1) = **${phi}**`], data: { kind: "phi", P, Q } };
      if (level === 4) { if (d === e) continue; return { q: `Toy RSA: p = ${P}, q = ${Q}, e = ${e}. What is the private key **d**?`, a: num(d), hints: [`φ(n) = (${P} − 1)(${Q} − 1) = ${phi}.`, `Find d with ${e} × d mod ${phi} = 1.`], steps: [`φ(n) = ${phi}`, `${e} × ${d} mod ${phi} = 1, so d = **${d}**`], data: { kind: "d", P, Q, e } }; }
      const m = r.int(2, Math.min(n - 1, 20)), c = modPow(m, e, n);
      if (c === m) continue;
      return { q: `Toy RSA public key: n = **${n}**, e = **${e}**. Encrypt the message m = **${m}**. (c = mᵉ mod n)`, a: num(c), hints: ["Multiply m by itself e times, reducing mod n after each multiplication."], steps: [`${m}^${e} mod ${n} = **${c}**`], data: { kind: "enc", m, e, n } };
    }
    throw new Error("modCrypto");
  },
};
const gcdA = (a, b) => (b ? gcdA(b, a % b) : a);

/* ================================================================ k-means */
const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
G["cs.kmeans"] = {
  lesson: "**k-means clustering** is an unsupervised machine learning method: it groups data points without being told the answers. You choose k, the number of groups, and start with k **centroids** (centre points).\n\nStep 1, **assign**: each point joins the cluster of its **nearest** centroid (by straight-line distance; comparing squared distances (Δx)² + (Δy)² gives the same answer and avoids square roots). Step 2, **update**: move each centroid to the **mean** (average x, average y) of the points in its cluster. Repeat until nothing changes.\n\nShops use it to group customers with similar habits, and image tools use it to reduce a picture to k colours.",
  gen(r, level) {
    for (let t = 0; t < 200; t++) {
      const k = level <= 2 ? 2 : 3;
      const cents = []; while (cents.length < k) { const c = [r.int(0, 10), r.int(0, 10)]; if (!cents.some((x) => d2(x, c) < 9)) cents.push(c); }
      const npts = L(level, [1, 1, 1, 6, 6]);
      const pts = Array.from({ length: npts }, () => [r.int(0, 10), r.int(0, 10)]);
      const asg = pts.map((pp) => { const ds = cents.map((c) => d2(pp, c)); const m = Math.min(...ds); return ds.filter((x) => x === m).length === 1 ? ds.indexOf(m) : -1; });
      if (asg.includes(-1)) continue;
      const ctab = cents.map((c, i) => `C${i + 1} = (${c[0]}, ${c[1]})`).join(", ");
      if (level <= 3) {
        const P = pts[0], i = asg[0];
        return mc(r, { q: `Centroids: ${ctab}. Which cluster is the point **P = (${P[0]}, ${P[1]})** assigned to?`, correct: `C${i + 1}`, wrongs: cents.map((_, j) => `C${j + 1}`).filter((x) => x !== `C${i + 1}`), n: k, hints: ["Work out the squared distance from P to each centroid.", "The smallest distance wins."], steps: [cents.map((c, j) => `to C${j + 1}: ${d2(P, c)}`).join(", "), `Nearest: **C${i + 1}**`], data: { cents, pts, ask: "assign" } });
      }
      const ptab = pts.map((pp, j) => `P${j + 1} = (${pp[0]}, ${pp[1]})`).join(", ");
      if (level === 4) { const ci = r.int(0, k - 1); const c = asg.filter((x) => x === ci).length; if (c === 0) continue; return { q: `Centroids: ${ctab}.\nPoints: ${ptab}.\n\nAfter the **assign** step, how many points are in cluster **C${ci + 1}**?`, a: num(c), hints: ["For each point, find its nearest centroid."], steps: [`Assignments: ${asg.map((a, j) => `P${j + 1}→C${a + 1}`).join(", ")}`, `C${ci + 1} has **${c}** points.`], data: { cents, pts, ask: "count", ci } }; }
      const ci = r.int(0, k - 1), mem = pts.filter((_, j) => asg[j] === ci);
      if (mem.length < 2) continue;
      const ax = mem.reduce((s, pp) => s + pp[0], 0), ay = mem.reduce((s, pp) => s + pp[1], 0);
      if (ax % mem.length || ay % mem.length) continue;
      return { q: `Centroids: ${ctab}.\nPoints: ${ptab}.\n\nAfter one **assign** step and one **update** step, where is centroid **C${ci + 1}**? Answer as (x, y).`, a: { kind: "tuple", items: [num(ax / mem.length), num(ay / mem.length)] }, prompt: "(x, y) =", hints: ["First assign every point to its nearest centroid.", `Then average the points in cluster C${ci + 1}.`], steps: [`Cluster C${ci + 1}: ${mem.map((pp) => `(${pp[0]}, ${pp[1]})`).join(", ")}`, `New centroid: **(${ax / mem.length}, ${ay / mem.length})**`], data: { cents, pts, ask: "update", ci } };
    }
    throw new Error("kmeans");
  },
};

/* ============================================================ scheduling */
export function schedule(procs, alg, q = 2) {
  const n = procs.length, rem = procs.map((p) => p.burst), finish = Array(n).fill(0);
  let time = 0;
  if (alg === "rr") {
    const queue = procs.map((_, i) => i);
    while (queue.length) { const i = queue.shift(); const run = Math.min(q, rem[i]); time += run; rem[i] -= run; if (rem[i] > 0) queue.push(i); else finish[i] = time; }
  } else {
    const done = Array(n).fill(false);
    for (let c = 0; c < n; c++) {
      let avail = procs.map((p, i) => i).filter((i) => !done[i] && procs[i].arr <= time);
      if (!avail.length) { time = Math.min(...procs.filter((_, i) => !done[i]).map((p) => p.arr)); avail = procs.map((p, i) => i).filter((i) => !done[i] && procs[i].arr <= time); }
      const i = alg === "sjf" ? avail.sort((a, b) => procs[a].burst - procs[b].burst || a - b)[0] : avail.sort((a, b) => procs[a].arr - procs[b].arr || a - b)[0];
      time += procs[i].burst; finish[i] = time; done[i] = true;
    }
  }
  const wait = procs.map((p, i) => finish[i] - p.arr - p.burst);
  return { finish, wait, avg: wait.reduce((a, b) => a + b, 0) / n };
}
G["cs.sched"] = {
  lesson: (p = {}) => "An operating system decides which process gets the CPU next; this is **CPU scheduling**. A process's **waiting time** is the time it spends ready but not running: waiting = finish time − arrival time − burst time.\n\n**FCFS** (first come, first served) runs processes in arrival order. **SJF** (shortest job first, non-pre-emptive) always picks the waiting process with the **shortest burst**; once started, a process runs to the end. Ties go to the lower process number, and if no process has arrived the CPU waits idle.\n\n" + (p.alg === "rr" ? "**Round Robin** gives each process a time slice called the **quantum**, q. A process runs for up to q time units; if it is not finished it goes to the **back** of the queue. Here all processes arrive at time 0 and start in the queue in order P1, P2, P3, ... RR is fair and responsive, which suits interactive systems." : "SJF gives the smallest possible average waiting time, but long jobs can be kept waiting a long time (starvation)."),
  gen(r, level, p = {}) {
    const alg = p.alg === "rr" ? "rr" : L(level, ["fcfs", "sjf", "fcfs", "sjf", "sjf"]);
    const n = L(level, [3, 3, 4, 4, 5]);
    const arrivals = alg !== "rr" && level >= 3;
    const procs = Array.from({ length: n }, (_, i) => ({ id: `P${i + 1}`, burst: r.int(1, L(level, [8, 9, 10, 10, 12])), arr: arrivals ? (i === 0 ? 0 : r.int(0, 8)) : 0 }));
    if (arrivals) procs.sort((a, b) => a.arr - b.arr).forEach((x, i) => { x.id = `P${i + 1}`; });
    const q = alg === "rr" ? r.int(2, L(level, [3, 3, 4, 4, 5])) : 0;
    const res = schedule(procs, alg, q);
    const avg = r2(res.avg), exact = Number.isInteger(res.avg * 100);
    const name = { fcfs: "FCFS (first come, first served)", sjf: "non-pre-emptive SJF (shortest job first)", rr: `Round Robin with quantum q = ${q}` }[alg];
    return {
      q: `Schedule these processes using **${name}**. What is the **average waiting time**?${exact ? "" : " (Round to 2 decimal places.)"}`,
      a: num(avg, { tol: exact ? 1e-9 : 0.006 }),
      visual: { type: "table", head: ["Process", "Arrival", "Burst"], rows: procs.map((x) => [x.id, x.arr, x.burst]) },
      hints: ["Draw a timeline (Gantt chart) of which process runs when.", "waiting = finish − arrival − burst for each process; then average."],
      steps: [`Finish times: ${procs.map((x, i) => `${x.id}=${res.finish[i]}`).join(", ")}.`, `Waiting times: ${procs.map((x, i) => `${x.id}=${res.wait[i]}`).join(", ")}.`, `Average = ${res.wait.reduce((a, b) => a + b, 0)} ÷ ${n} = **${fx(res.avg)}**`],
      data: { procs, alg, q },
    };
  },
};

/* ================================================================== cache */
G["cs.cache"] = {
  lesson: "A **cache** is a small, fast memory that keeps copies of recently used data. If the data is in the cache it is a **hit**; if not it is a **miss** and the data must come from slower memory.\n\nThe **average memory access time** is AMAT = hit time + miss rate × miss penalty. With a 2 ns hit time, a 5% miss rate and a 100 ns penalty, AMAT = 2 + 0.05 × 100 = 7 ns. The miss rate is 1 − hit rate.\n\nWith **two levels** of cache, the L1 miss penalty is itself the AMAT of L2: AMAT = h₁ + m₁ × (h₂ + m₂ × memory time). Even a small improvement in miss rate can make a big difference, because the penalty is so large.",
  gen(r, level) {
    for (let t = 0; t < 100; t++) {
      if (level <= 3) {
        const h = r.int(1, 5), pen = r.pick([50, 80, 100, 120, 200]), mr = r.pick(L(level, [[0.1, 0.2, 0.25], [0.02, 0.04, 0.05, 0.08], [0.03, 0.05, 0.06, 0.1]]));
        const am = h + mr * pen; if (!near2(am)) continue;
        const qq = level === 3 ? `A cache has a **hit rate of ${Math.round((1 - mr) * 100)}%**, a hit time of ${h} ns and a miss penalty of ${pen} ns.` : `A cache has a hit time of **${h} ns**, a miss rate of **${Math.round(mr * 100)}%** and a miss penalty of **${pen} ns**.`;
        return { q: `${qq} What is the average memory access time, in ns?`, a: num(r2(am), { tol: 1e-6 }), unit: "ns", hints: ["AMAT = hit time + miss rate × miss penalty.", ...(level === 3 ? ["Miss rate = 1 − hit rate."] : [])], steps: [`${h} + ${mr} × ${pen} = **${r2(am)}** ns`], data: { kind: "amat", h, mr, pen } };
      }
      if (level === 4) {
        const h1 = 1, m1 = r.pick([0.05, 0.1, 0.2]), h2 = r.int(5, 12), m2 = r.pick([0.1, 0.2, 0.25, 0.5]), mem = r.pick([100, 200]);
        const am = h1 + m1 * (h2 + m2 * mem); if (!near2(am)) continue;
        return { q: `L1 cache: hit time ${h1} ns, miss rate ${Math.round(m1 * 100)}%. L2 cache: hit time ${h2} ns, miss rate ${Math.round(m2 * 100)}%. Main memory: ${mem} ns. What is the AMAT, in ns?`, a: num(r2(am), { tol: 1e-6 }), unit: "ns", hints: ["First find the AMAT of L2: h₂ + m₂ × memory.", "That is the miss penalty of L1."], steps: [`L2: ${h2} + ${m2} × ${mem} = ${h2 + m2 * mem} ns`, `AMAT = ${h1} + ${m1} × ${h2 + m2 * mem} = **${r2(am)}** ns`], data: { kind: "two", h1, m1, h2, m2, mem } };
      }
      const h = r.int(1, 4), pen = r.pick([50, 100, 200]), target = h + r.pick([1, 2, 3, 4, 5]);
      const mr = (target - h) / pen; const pct = mr * 100; if (!near2(pct)) continue;
      return { q: `A cache has a hit time of ${h} ns and a miss penalty of ${pen} ns. What is the **largest miss rate**, as a percentage, that keeps the AMAT at most **${target} ns**?`, a: num(r2(pct), { tol: 1e-6 }), unit: "%", hints: ["Set h + m × penalty = target and solve for m."], steps: [`m = (${target} − ${h}) ÷ ${pen} = ${mr}`, `= **${r2(pct)}%**`], data: { kind: "solve", h, pen, target } };
    }
    throw new Error("cache");
  },
};

/* ================================================================ paging */
export function pageFaults(refs, frames, alg) { const mem = []; let f = 0; for (const p of refs) { const i = mem.indexOf(p); if (i >= 0) { if (alg === "lru") { mem.splice(i, 1); mem.push(p); } continue; } f++; if (mem.length >= frames) mem.shift(); mem.push(p); } return f; }
G["cs.paging"] = {
  lesson: "**Virtual memory** lets programs use more memory than the RAM has, by keeping pages on disk. When a program needs a page that is not in RAM, a **page fault** happens and the page is loaded, which is slow. If the frames are full, a page must be **replaced**.\n\n**FIFO** replaces the page that has been in memory the **longest**. **LRU** (least recently used) replaces the page that was **used** longest ago, so a page that is used again moves to the \"most recent\" end.\n\nTo count faults, keep a list of the pages in the frames, and go through the reference string one page at a time. Loading a page into an empty frame at the start also counts as a fault.",
  gen(r, level, p = {}) {
    const alg = p.alg || L(level, ["fifo", "fifo", "fifo", "lru", "lru"]);
    const frames = L(level, [2, 3, 3, 3, 4]), len = L(level, [6, 8, 10, 10, 12]), pages = L(level, [3, 4, 5, 5, 6]);
    const refs = []; while (refs.length < len) { const x = r.int(1, pages); if (refs[refs.length - 1] !== x) refs.push(x); }
    const f = pageFaults(refs, frames, alg);
    return { q: `A process uses **${frames}** page frames (all empty at the start). Using **${alg.toUpperCase()}** replacement, how many page faults occur for this reference string?\n\n**${refs.join(" ")}**`, a: num(f), hints: ["Write down the contents of the frames after each reference.", alg === "lru" ? "On a hit, the page becomes the most recently used." : "On a hit, nothing changes."], steps: [`Total page faults: **${f}**`], data: { refs, frames, alg } };
  },
};

/* ============================================================== pipeline */
G["cs.pipeline"] = {
  lesson: "**Pipelining** overlaps instructions like a car factory assembly line. A k-stage pipeline (for example fetch, decode, execute, memory, write-back) works on up to k instructions at once, each in a different stage.\n\nWithout pipelining, n instructions take **k × n** cycles. With an ideal pipeline, the first instruction takes k cycles to come out and then one finishes every cycle: **k + n − 1** cycles. **Speedup** = k·n ÷ (k + n − 1), which approaches k for long programs.\n\nReal pipelines lose time to **stalls** (bubbles) when an instruction must wait for an earlier result; each stall cycle adds one to the total.",
  gen(r, level) {
    const k = r.int(3, 6), n = r.int(L(level, [4, 5, 10, 10, 20]), L(level, [10, 12, 30, 30, 100]));
    if (level === 1) return { q: `A **${k}-stage** pipeline runs **${n}** instructions with no stalls. How many clock cycles does it take?`, a: num(k + n - 1), unit: "cycles", hints: ["The first instruction needs k cycles; after that one finishes every cycle."], steps: [`${k} + ${n} − 1 = **${k + n - 1}**`], data: { kind: "cycles", k, n } };
    if (level === 2) return { q: `Without pipelining, each instruction passes through all **${k}** stages (1 cycle each) before the next starts. How many cycles do **${n}** instructions take? And how many with an ideal ${k}-stage pipeline? Give the **difference**.`, a: num(k * n - (k + n - 1)), unit: "cycles", hints: ["Non-pipelined: k × n. Pipelined: k + n − 1."], steps: [`${k * n} − ${k + n - 1} = **${k * n - (k + n - 1)}**`], data: { kind: "diff", k, n } };
    if (level === 3) { const sp = (k * n) / (k + n - 1); return { q: `What is the **speedup** of an ideal **${k}-stage** pipeline over no pipelining for **${n}** instructions? (Round to 2 decimal places.)`, a: num(r2(sp), { tol: 0.006 }), hints: ["Speedup = k·n ÷ (k + n − 1)."], steps: [`${k * n} ÷ ${k + n - 1} ≈ **${fx(sp)}**`], data: { kind: "speedup", k, n } }; }
    if (level === 4) { const ns = r.pick([0.5, 1, 2, 2.5]); const tot = (k + n - 1) * ns; return { q: `A **${k}-stage** pipeline has a clock cycle of **${ns} ns**. How many **nanoseconds** does it take to run **${n}** instructions with no stalls?`, a: num(tot, { tol: 1e-6 }), unit: "ns", hints: ["First count the cycles: k + n − 1.", "Then multiply by the cycle time."], steps: [`(${k} + ${n} − 1) × ${ns} = **${tot}** ns`], data: { kind: "ns", k, n, ns } }; }
    const st = r.int(2, 12); return { q: `A **${k}-stage** pipeline runs **${n}** instructions, and dependencies cause **${st}** stall cycles in total. How many clock cycles does it take?`, a: num(k + n - 1 + st), unit: "cycles", hints: ["Start with the ideal k + n − 1, then add the stalls."], steps: [`${k} + ${n} − 1 + ${st} = **${k + n - 1 + st}**`], data: { kind: "stall", k, n, st } };
  },
};

/* ======================================================== regex counting */
// Tiny regex engine for the syntax  a b . * + ? | ( )  (no anchors; whole-string match).
function parseRe(s) {
  let i = 0;
  const alt = () => { const opts = [seq()]; while (s[i] === "|") { i++; opts.push(seq()); } return opts.length === 1 ? opts[0] : { t: "alt", opts }; };
  const seq = () => { const items = []; while (i < s.length && s[i] !== ")" && s[i] !== "|") items.push(rep()); return { t: "seq", items }; };
  const rep = () => { let a = atom(); while ("*+?".includes(s[i]) && i < s.length) { a = { t: s[i], a }; i++; } return a; };
  const atom = () => { const c = s[i++]; if (c === "(") { const e = alt(); i++; return e; } return c === "." ? { t: "any" } : { t: "ch", c }; };
  return alt();
}
function m(node, str, pos, k) {
  switch (node.t) {
    case "ch": return str[pos] === node.c && k(pos + 1);
    case "any": return pos < str.length && k(pos + 1);
    case "seq": { const go = (j, p) => (j === node.items.length ? k(p) : m(node.items[j], str, p, (q) => go(j + 1, q))); return go(0, pos); }
    case "alt": return node.opts.some((o) => m(o, str, pos, k));
    case "?": return m(node.a, str, pos, k) || k(pos);
    case "*": { const star = (p) => k(p) || m(node.a, str, p, (q) => q > p && star(q)); return star(pos); }
    case "+": { const star = (p) => k(p) || m(node.a, str, p, (q) => q > p && star(q)); return m(node.a, str, pos, (q) => star(q)); }
  }
  throw new Error("re");
}
export const reFull = (pat, str) => m(parseRe(pat), str, 0, (p) => p === str.length);
const allStrings = (n) => Array.from({ length: 2 ** n }, (_, x) => x.toString(2).padStart(n, "0").replace(/0/g, "a").replace(/1/g, "b")).map((s) => (n === 0 ? "" : s));
const RE_T = [["a*b", "ab*", "a.b", "(ab)*", "b.*"], ["a+b+", "(a|b)b", "b?a*", "a*b*", ".a."], ["(a|b)*bb", "a(a|b)*a", "(ab|ba)*", "b*ab*", "(a|b)*b(a|b)"], ["(a|b)*a(a|b)", "b*(ab*ab*)*", "(aa|b)*", "a*(ba*ba*)*", "(a|b)(a|b)*a"], ["(a|bb)*", "(a|b)*aba(a|b)*", "(b|ab)*a?", "(a|b)*a(a|b)(a|b)", "((a|b)(a|b))*b"]];
G["cs.regexCount"] = {
  lesson: "A **regular expression** describes a set of strings. In this simple syntax, a and b match themselves, a **dot** matches any one symbol, **brackets** group things and a **bar** means *or*. After a symbol or a group, a **star** means zero or more copies, a **plus** means one or more, and a **question mark** means zero or one. The whole string must match.\n\nExamples over the alphabet {a, b}:\n\n```\n(a|b)*bb      ends in bb\nb*(ab*ab*)*   even number of a's\na.b           a, any symbol, b\n```\n\nTo count the matches of length n, describe the set in words first, then count with multiplication: each free position where a or b may go gives 2 choices.",
  gen(r, level) {
    for (let t = 0; t < 100; t++) {
      const pat = r.pick(RE_T[level - 1]), n = r.int(L(level, [2, 3, 3, 4, 5]), L(level, [3, 4, 5, 5, 6]));
      const c = allStrings(n).filter((s) => reFull(pat, s)).length;
      if (c === 0 && t < 90) continue;
      return { q: `Over the alphabet {a, b}, how many strings of length **${n}** fully match this regular expression?\n\n${code([pat])}`, a: num(c), hints: ["Describe in words which strings it matches.", `There are ${2 ** n} strings of length ${n} in total.`], steps: [`Matching strings: ${allStrings(n).filter((s) => reFull(pat, s)).slice(0, 12).join(", ")}${c > 12 ? ", …" : ""}`, `Count: **${c}**`], data: { pat, n } };
    }
    throw new Error("regexCount");
  },
};

/* ======================================================= Turing machines */
export const TMS = {
  invert: { name: "flip every bit", start: "q0", rules: { q0: { 0: ["1", "R", "q0"], 1: ["0", "R", "q0"], _: ["_", "L", "H"] } } },
  increment: { name: "add 1 in binary", start: "q0", rules: { q0: { 0: ["0", "R", "q0"], 1: ["1", "R", "q0"], _: ["_", "L", "q1"] }, q1: { 1: ["0", "L", "q1"], 0: ["1", "L", "H"], _: ["1", "L", "H"] } } },
  parity: { name: "append a parity bit", start: "q0", rules: { q0: { 0: ["0", "R", "q0"], 1: ["1", "R", "q1"], _: ["0", "R", "H"] }, q1: { 0: ["0", "R", "q1"], 1: ["1", "R", "q0"], _: ["1", "R", "H"] } } },
  fill: { name: "turn leading 0s into 1s", start: "q0", rules: { q0: { 0: ["1", "R", "q0"], 1: ["1", "R", "H"], _: ["_", "L", "H"] } } },
  negate: { name: "negate a number in two's complement (copy bits from the right up to the first 1, then flip the rest)", start: "q0", rules: { q0: { 0: ["0", "R", "q0"], 1: ["1", "R", "q0"], _: ["_", "L", "q1"] }, q1: { 0: ["0", "L", "q1"], 1: ["1", "L", "q2"], _: ["_", "R", "H"] }, q2: { 0: ["1", "L", "q2"], 1: ["0", "L", "q2"], _: ["_", "R", "H"] } } },
};
export function runTM(tm, input) { const tape = {}; input.split("").forEach((c, i) => { tape[i] = c; }); let pos = 0, st = tm.start, steps = 0; while (st !== "H" && steps < 500) { const c = tape[pos] ?? "_"; const [w, mv, nx] = tm.rules[st][c]; tape[pos] = w; pos += mv === "R" ? 1 : -1; st = nx; steps++; } const ks = Object.keys(tape).map(Number).filter((k) => tape[k] !== "_"); if (!ks.length) return { out: "", steps }; const lo = Math.min(...ks), hi = Math.max(...ks); let out = ""; for (let i = lo; i <= hi; i++) out += tape[i] ?? "_"; return { out, steps }; }
G["cs.turing"] = {
  lesson: "A **Turing machine** is the simplest model of a computer, yet it can compute anything any computer can. It has an endless **tape** of cells, a **head** that reads one cell, and a current **state**.\n\nEach step it looks up a rule for (state, symbol read): the rule says what to **write**, which way to **move** (L or R) and which **state** to go to next. It stops when it enters the halting state **H**. Blank cells are shown as _.\n\nHere the head starts on the **leftmost** symbol of the input in state q0. To trace it, write the tape out and move a pointer underneath it one step at a time.",
  gen(r, level) {
    const keys = L(level, [["invert", "fill"], ["invert", "fill", "parity"], ["parity", "increment"], ["increment", "negate", "parity"], ["increment", "negate", "parity", "invert"]]);
    for (let t = 0; t < 100; t++) {
      const key = r.pick(keys), tm = TMS[key];
      const len = L(level, [3, 4, 4, 5, 6]);
      const input = Array.from({ length: len }, () => (r.chance(0.5) ? "1" : "0")).join("");
      const { out, steps } = runTM(tm, input);
      if (!out || out.includes("_")) continue;
      const rows = []; for (const [st, rs] of Object.entries(tm.rules)) for (const [c, [w, mv, nx]] of Object.entries(rs)) rows.push([st, c, w, mv, nx]);
      const askSteps = level === 5 && r.chance(0.5);
      const shown = out.replace(/^_+|_+$/g, "");
      return {
        q: `This Turing machine starts in state q0 with the head on the leftmost symbol of the input **${input}**.\n\n${askSteps ? "How many steps (rule uses) does it take until it halts?" : "What is written on the tape when it halts? (Ignore the blanks at either end.)"}`,
        a: askSteps ? num(steps) : txt([shown], { display: shown }), keypad: askSteps ? "num" : "text",
        visual: { type: "table", head: ["state", "read", "write", "move", "next"], rows },
        hints: ["Find the rule for the current state and the symbol under the head.", "Write, move, change state, and repeat until state H."],
        steps: [`This machine ${tm.name}.`, askSteps ? `It halts after **${steps}** steps.` : `Final tape: **${shown}**`],
        data: { key, input, askSteps },
      };
    }
    throw new Error("turing");
  },
};

export const GENERATORS = G;
