// CS part 4: algorithms, data structures and theory.
// Searching, sorting passes, stacks & queues, graph traversal & shortest paths, binary search
// trees, hashing, logic gates, Boolean logic & simplification, finite automata, regular
// expressions, and simple AI (nearest neighbour, accuracy).
import { L, mc, num, orderQ, listAns, code, LETTERS, cap } from "./util.js";

const G = {};
const distinct = (r, k, lo, hi) => { const s = new Set(); while (s.size < k) s.add(r.int(lo, hi)); return [...s]; };

/* ================================================================ search */
export function binarySearchTrace(arr, target) {
  let lo = 0, hi = arr.length - 1; const probes = [];
  while (lo <= hi) { const mid = Math.floor((lo + hi) / 2); probes.push(mid); if (arr[mid] === target) return { found: true, probes }; if (arr[mid] < target) lo = mid + 1; else hi = mid - 1; }
  return { found: false, probes };
}
G["cs.search"] = {
  lesson: (p = {}) => ({
    linear: "**Linear search** checks the items one at a time from the start until it finds the target or runs out of items.\n\nIf the target is the 5th item, it takes 5 comparisons. If the target is not there at all, it has to check **every** item.\n\nLinear search works on any list, sorted or not, but it is slow for long lists.",
    binary: "**Binary search** only works on a **sorted** list. Look at the middle item. If it is the target, stop. If the target is bigger, throw away the left half; if smaller, throw away the right half. Repeat on what is left.\n\nHere the middle position is (low + high) ÷ 2, **rounded down**, with positions numbered from 0.\n\nEach comparison halves the list, so even a million items need only about 20 comparisons.",
    worst: "In the worst case, binary search keeps halving until one item is left. A list of $n$ items needs at most the smallest $k$ with $2^k > n$ comparisons, which is $\\lfloor \\log_2 n \\rfloor + 1$.\n\nLinear search, in the worst case, needs $n$ comparisons. For 1000 items that is 1000 versus just 10.",
  }[p.kind] || "Searching finds an item in a list."),
  gen(r, level, p = {}) {
    const kind = p.kind || "linear";
    if (kind === "worst") {
      const n = r.int(L(level, [5, 10, 30, 100, 1000]), L(level, [15, 60, 250, 2000, 1000000]));
      const k = Math.floor(Math.log2(n)) + 1;
      const askLinear = level <= 2 && r.chance(0.3);
      if (askLinear) return { q: `A list has **${n}** items. In the worst case, how many comparisons does **linear search** need?`, a: num(n), hints: ["Worst case: the item is last or missing."], steps: [`It may have to check all **${n}** items.`], data: { kind, n, askLinear } };
      return { q: `A **sorted** list has **${n}** items. In the worst case, how many comparisons does **binary search** need?`, a: num(k), hints: ["Each comparison halves what is left.", "Find the smallest k with $2^k > n$."], steps: [`$2^{${k - 1}} = ${2 ** (k - 1)} \\le ${n}$ and $2^{${k}} = ${2 ** k} > ${n}$.`, `So at most **${k}** comparisons.`], data: { kind, n, askLinear } };
    }
    const len = L(level, [5, 7, 9, 12, 15]);
    const arr = distinct(r, len, 1, len * 6);
    if (kind === "binary") arr.sort((a, b) => a - b);
    const present = r.chance(level <= 2 ? 0.85 : 0.7);
    let target;
    if (present) target = r.pick(arr);
    else { do target = r.int(1, len * 6); while (arr.includes(target)); }
    if (kind === "linear") {
      const c = present ? arr.indexOf(target) + 1 : arr.length;
      return { q: `Linear search looks for **${target}** in this list, checking from the left:\n\n**[${arr.join(", ")}]**\n\nHow many items does it compare with ${target} before it stops?`, a: num(c), hints: ["Count each item checked, including the one that matches.", present ? `${target} is in the list.` : `Is ${target} in the list at all?`], steps: [present ? `${target} is item number ${c}, so it takes **${c}** comparisons.` : `${target} is not in the list, so all **${c}** items are checked.`], data: { kind, arr, target } };
    }
    const tr = binarySearchTrace(arr, target);
    return { q: `Binary search looks for **${target}** in this sorted list (positions start at 0; middle = (low + high) ÷ 2 rounded down):\n\n**[${arr.join(", ")}]**\n\nHow many comparisons does it make before it stops?`, a: num(tr.probes.length), hints: [`The first middle position is ${Math.floor((arr.length - 1) / 2)}, which holds ${arr[Math.floor((arr.length - 1) / 2)]}.`, "After each comparison, keep only the half that could hold the target."], steps: [...tr.probes.map((m, i) => `Comparison ${i + 1}: position ${m} holds ${arr[m]}${arr[m] === target ? " = target, found!" : arr[m] < target ? ` < ${target}, go right` : ` > ${target}, go left`}`), ...(tr.found ? [] : ["Nothing is left to search: not found."]), `Total: **${tr.probes.length}** comparisons.`], data: { kind, arr, target } };
  },
};

/* ================================================================== sort */
export function sortPasses(arr, alg, passes) {
  const a = arr.slice(); let swaps = 0;
  if (alg === "bubble") for (let p = 0; p < passes; p++) for (let i = 0; i < a.length - 1 - p; i++) { if (a[i] > a[i + 1]) { [a[i], a[i + 1]] = [a[i + 1], a[i]]; swaps++; } }
  if (alg === "selection") for (let p = 0; p < passes; p++) { let m = p; for (let i = p + 1; i < a.length; i++) if (a[i] < a[m]) m = i; if (m !== p) { [a[p], a[m]] = [a[m], a[p]]; swaps++; } }
  if (alg === "insertion") for (let p = 1; p <= passes; p++) { const x = a[p]; let j = p - 1; while (j >= 0 && a[j] > x) { a[j + 1] = a[j]; j--; swaps++; } a[j + 1] = x; }
  return { a, swaps };
}
const SORT_INFO = {
  bubble: "**Bubble sort** walks along the list comparing each pair of neighbours and swapping them if they are in the wrong order. After one full pass, the biggest value has \"bubbled\" to the end.",
  selection: "**Selection sort** finds the smallest value in the unsorted part and swaps it into the first unsorted position. After pass 1 the smallest value is first; after pass 2 the two smallest are in place.",
  insertion: "**Insertion sort** builds a sorted section at the left. Each pass takes the next value and slides it left past any bigger values until it is in the right spot, like sorting playing cards in your hand.",
};
G["cs.sort"] = {
  lesson: (p = {}) => `${SORT_INFO[p.alg || "bubble"]}\n\nWe sort from smallest to largest. To trace a sorting algorithm, rewrite the whole list after each pass so you never lose track.\n\nBubble, selection and insertion sort all take about $n^2$ steps for $n$ items in the worst case. Faster algorithms such as merge sort take about $n \\log n$.`,
  gen(r, level, p = {}) {
    const alg = p.alg || "bubble";
    const len = L(level, [4, 5, 6, 6, 7]);
    for (let t = 0; t < 50; t++) {
      const arr = distinct(r, len, 1, 50);
      const passes = level <= 3 ? 1 : level === 4 ? 2 : r.int(2, 3);
      const askSwaps = level >= 3 && p.swaps && r.chance(0.5);
      const res = sortPasses(arr, alg, passes);
      if (JSON.stringify(res.a) === JSON.stringify(arr) || JSON.stringify(res.a) === JSON.stringify(arr.slice().sort((x, y) => x - y)) && t < 40) continue;
      const trail = []; for (let k = 1; k <= passes; k++) trail.push(`After pass ${k}: [${sortPasses(arr, alg, k).a.join(", ")}]`);
      if (askSwaps) return { q: `${cap(alg)} sort is used on **[${arr.join(", ")}]** (smallest to largest). How many ${alg === "insertion" ? "shifts (values moved one place right)" : "swaps"} happen in the first **${passes}** pass${passes > 1 ? "es" : ""}?`, a: num(res.swaps), hints: [SORT_INFO[alg], "Trace carefully and count every swap."], steps: [...trail, `Total: **${res.swaps}**`], data: { alg, arr, passes, askSwaps: true } };
      return { q: `${cap(alg)} sort is used on this list to sort it from smallest to largest:\n\n**[${arr.join(", ")}]**\n\nWhat does the list look like after **${passes === 1 ? "one pass" : `${passes} passes`}**? Type the numbers separated by commas.`, a: listAns(res.a), hints: [SORT_INFO[alg], alg === "bubble" ? `Compare ${arr[0]} and ${arr[1]} first.` : alg === "selection" ? `The smallest value is ${Math.min(...arr)}.` : `The first pass inserts ${arr[1]} into the sorted part [${arr[0]}].`], steps: [...trail, `Answer: **${res.a.join(", ")}**`], data: { alg, arr, passes, askSwaps: false } };
    }
    throw new Error("sort");
  },
};

/* ======================================================= stack & queue */
export function runSQ(kind, ops) { const s = []; const popped = []; for (const o of ops) { if (o[0] === "push") s.push(o[1]); else popped.push(kind === "stack" ? s.pop() : s.shift()); } return { s, popped }; }
G["cs.stackQueue"] = {
  lesson: (p = {}) => (p.kind === "queue"
    ? "A **queue** is first in, first out (**FIFO**), like a line at a shop. **enqueue** adds to the back; **dequeue** removes from the front.\n\nThe item that has waited longest always leaves first. Printers, chat messages and breadth-first search all use queues.\n\nTo trace a queue, write it left (front) to right (back) and update it after each operation."
    : "A **stack** is last in, first out (**LIFO**), like a pile of plates. **push** puts an item on top; **pop** takes the top item off.\n\nYou can only reach the top. The Undo button, the Back button in a browser and function calls inside a computer all use stacks.\n\nTo trace a stack, write it bottom to top and update it after each operation."),
  gen(r, level, p = {}) {
    const kind = p.kind || "stack";
    const n = L(level, [4, 5, 6, 8, 10]);
    for (let t = 0; t < 50; t++) {
      const ops = []; let size = 0; const vals = distinct(r, n, 1, 60); let vi = 0;
      for (let i = 0; i < n; i++) { if (size > 0 && r.chance(0.4)) { ops.push(["pop"]); size--; } else if (vi < vals.length) { ops.push(["push", vals[vi++]]); size++; } }
      const { s, popped } = runSQ(kind, ops);
      if (!s.length || !popped.length && level > 1) continue;
      const [pushW, popW] = kind === "stack" ? ["push", "pop"] : ["enqueue", "dequeue"];
      const lines = ops.map((o) => (o[0] === "push" ? `${pushW}(${o[1]})` : `${popW}()`));
      const ask = level <= 2 ? "top" : level === 3 ? "lastPopped" : "contents";
      const where = kind === "stack" ? "top" : "front";
      const pretty = kind === "stack" ? "bottom → top" : "front → back";
      const trace = []; for (let i = 1; i <= ops.length; i++) trace.push(`${lines[i - 1]} → [${runSQ(kind, ops.slice(0, i)).s.join(", ")}]`);
      if (ask === "top") { const v = kind === "stack" ? s[s.length - 1] : s[0]; return { q: `Start with an empty ${kind}, then do:\n\n${code(lines)}\n\nWhich value is at the **${where}** now?`, a: num(v), hints: [kind === "stack" ? "The last value pushed (and not yet popped) is on top." : "The value that has been waiting longest is at the front.", `Write the ${kind} after each step (${pretty}).`], steps: [...trace, `The ${where} is **${v}**.`], data: { kind, ops, ask } }; }
      if (ask === "lastPopped") { const v = popped[popped.length - 1]; return { q: `Start with an empty ${kind}, then do:\n\n${code(lines)}\n\nWhat value does the **last** ${popW}() return?`, a: num(v), hints: [`Write the ${kind} after each step (${pretty}).`, kind === "stack" ? "pop takes from the top." : "dequeue takes from the front."], steps: [...trace, `The last ${popW} returns **${v}**.`], data: { kind, ops, ask } }; }
      return { q: `Start with an empty ${kind}, then do:\n\n${code(lines)}\n\nWhat is left in the ${kind}? List it **${pretty}**, separated by commas.`, a: listAns(s), hints: [`Write the ${kind} after each step.`, kind === "stack" ? "pop removes the most recent value." : "dequeue removes the oldest value."], steps: [...trace, `Left (${pretty}): **${s.join(", ")}**`], data: { kind, ops, ask } };
    }
    throw new Error("sq");
  },
};

/* ================================================================ graphs */
function randGraph(r, n, extra, weighted) {
  const nodes = LETTERS.slice(0, n).split(""), edges = [], has = new Set();
  const add = (a, b) => { const k = [a, b].sort().join(""); if (a === b || has.has(k)) return false; has.add(k); edges.push(weighted ? [a, b, r.int(1, 9)] : [a, b]); return true; };
  const order = r.shuffle(nodes.slice());
  for (let i = 1; i < n; i++) add(order[i], order[r.int(0, i - 1)]);
  for (let t = 0, c = 0; t < 100 && c < extra; t++) if (add(r.pick(nodes), r.pick(nodes))) c++;
  return { nodes, edges };
}
const adjOf = (g) => { const adj = {}; for (const x of g.nodes) adj[x] = []; for (const [a, b, w] of g.edges) { adj[a].push([b, w]); adj[b].push([a, w]); } for (const x of g.nodes) adj[x].sort((p, q) => (p[0] < q[0] ? -1 : 1)); return adj; };
export function bfsOrder(g, s) { const adj = adjOf(g), seen = new Set([s]), q = [s], out = []; while (q.length) { const x = q.shift(); out.push(x); for (const [y] of adj[x]) if (!seen.has(y)) { seen.add(y); q.push(y); } } return out; }
export function dfsOrder(g, s) { const adj = adjOf(g), seen = new Set(), out = []; (function go(x) { seen.add(x); out.push(x); for (const [y] of adj[x]) if (!seen.has(y)) go(y); })(s); return out; }
export function dijkstra(g, s, t) { const adj = adjOf(g), d = {}; for (const x of g.nodes) d[x] = Infinity; d[s] = 0; const done = new Set(); while (done.size < g.nodes.length) { let u = null; for (const x of g.nodes) if (!done.has(x) && (u === null || d[x] < d[u])) u = x; if (d[u] === Infinity) break; done.add(u); for (const [y, w] of adj[u]) if (d[u] + (w ?? 1) < d[y]) d[y] = d[u] + (w ?? 1); } return d[t]; }
G["cs.graph"] = {
  lesson: (p = {}) => ({
    bfs: "A **graph** is a set of points (**nodes**) joined by lines (**edges**). Maps, social networks and the internet are all graphs.\n\n**Breadth-first search (BFS)** visits the start node, then all its neighbours, then their neighbours, level by level. It uses a **queue**: take the node at the front, visit it, and add its unvisited neighbours to the back.\n\nHere, when a node has several neighbours, take them in **alphabetical order**.",
    dfs: "**Depth-first search (DFS)** goes as deep as it can along one path before backing up. From each node, move to the first unvisited neighbour; when there is none, go back to the previous node and try its next neighbour.\n\nIt can be written with a **stack** or with recursion. Here, neighbours are tried in **alphabetical order**.",
    hops: "In an unweighted graph, the length of a path is the number of edges it uses. The **shortest path** uses the fewest edges.\n\nBFS finds it: everything one edge away is at distance 1, their new neighbours are at distance 2, and so on.",
    weighted: "In a **weighted** graph each edge has a cost, such as distance or time. The shortest path is the one with the smallest **total** weight, which may use more edges.\n\n**Dijkstra's algorithm** finds it: repeatedly pick the unvisited node with the smallest known distance, mark it done, and update its neighbours' distances if going through it is cheaper.",
  }[p.kind] || "Graphs model connections."),
  gen(r, level, p = {}) {
    const kind = p.kind || "bfs";
    const n = kind === "bfs" || kind === "dfs" ? L(level, [4, 5, 5, 6, 6]) : L(level, [4, 5, 6, 7, 8]);
    for (let t = 0; t < 60; t++) {
      const g = randGraph(r, n, L(level, [1, 2, 2, 3, 4]), kind === "weighted");
      const visual = { type: "cs-graph", nodes: g.nodes, edges: g.edges };
      const s = r.pick(g.nodes);
      if (kind === "bfs" || kind === "dfs") {
        const order = kind === "bfs" ? bfsOrder(g, s) : dfsOrder(g, s);
        return orderQ(r, { q: `Do a **${kind === "bfs" ? "breadth" : "depth"}-first search** starting at **${s}**, taking neighbours in alphabetical order. Put the nodes in the order they are visited.`, items: order, visual: { ...visual, highlight: [s] }, hints: [kind === "bfs" ? `Visit ${s}, then all of ${s}'s neighbours in ABC order.` : `From ${s}, go to its first neighbour alphabetically, and keep going deeper.`, `The second node visited is ${order[1]}.`], steps: [`Visit order: **${order.join(" → ")}**`], data: { kind, g, s } });
      }
      const tt = r.pick(g.nodes.filter((x) => x !== s));
      const d = dijkstra(g, s, tt);
      if (kind === "hops") { if (d < Math.min(2, n - 2)) continue; return { q: `What is the smallest number of edges on a path from **${s}** to **${tt}**?`, a: num(d), visual: { ...visual, highlight: [s, tt] }, hints: [`List the nodes one edge from ${s}, then two edges, and so on.`, `Is ${tt} one of ${s}'s neighbours?`], steps: [`Shortest path length from ${s} to ${tt}: **${d}** edge${d > 1 ? "s" : ""}.`], data: { kind, g, s, t: tt } }; }
      const hops = dijkstra({ nodes: g.nodes, edges: g.edges.map(([a, b]) => [a, b]) }, s, tt);
      if (hops < 2 && t < 50) continue;
      return { q: `The numbers on the edges are distances. What is the length of the **shortest** route from **${s}** to **${tt}**?`, a: num(d), visual: { ...visual, highlight: [s, tt] }, hints: ["The route with the fewest edges is not always the shortest.", `Start at ${s} with distance 0 and update its neighbours.`], steps: [`Using Dijkstra's algorithm from ${s}: ${g.nodes.map((x) => `${x}=${dijkstra(g, s, x)}`).join(", ")}.`, `Shortest distance to ${tt}: **${d}**.`], data: { kind, g, s, t: tt } };
    }
    throw new Error("graph");
  },
};

/* ============================================================ BST & trees */
export function bstBuild(vals) {
  const root = { v: vals[0], l: null, r: null };
  for (const x of vals.slice(1)) { let c = root; for (;;) { if (x < c.v) { if (!c.l) { c.l = { v: x, l: null, r: null }; break; } c = c.l; } else { if (!c.r) { c.r = { v: x, l: null, r: null }; break; } c = c.r; } } }
  return root;
}
const pre = (t) => (t ? [t.v, ...pre(t.l), ...pre(t.r)] : []);
const ino = (t) => (t ? [...ino(t.l), t.v, ...ino(t.r)] : []);
const post = (t) => (t ? [...post(t.l), ...post(t.r), t.v] : []);
const height = (t) => (t ? 1 + Math.max(height(t.l), height(t.r)) : 0);
function treeVisual(t) {
  const xs = ino(t), nodes = [], edges = [];
  (function walk(n, d) { if (!n) return; nodes.push({ id: String(n.v), label: String(n.v), x: xs.indexOf(n.v), depth: d }); if (n.l) { edges.push([String(n.v), String(n.l.v)]); walk(n.l, d + 1); } if (n.r) { edges.push([String(n.v), String(n.r.v)]); walk(n.r, d + 1); } })(t, 0);
  return { type: "cs-tree", nodes, edges };
}
G["cs.tree"] = {
  lesson: (p = {}) => ({
    traverse: "A **tree** is made of nodes; the top one is the **root**, and each node can have child nodes below it. In a **binary tree**, each node has at most a left and a right child.\n\nThree ways to visit every node: **preorder** (node, then left subtree, then right subtree), **inorder** (left, node, right) and **postorder** (left, right, node).\n\nIn a binary search tree, an inorder traversal lists the values from smallest to largest.",
    insert: "In a **binary search tree (BST)**, every value in a node's left subtree is smaller than the node, and every value in its right subtree is bigger (or equal).\n\nTo insert a value, start at the root: go left if the value is smaller, right if it is bigger, and keep going until you find an empty spot.\n\nThe **height** here is the number of levels (a single root has height 1). A balanced BST lets you search $n$ values in about $\\log_2 n$ steps.",
  }[p.kind] || "Trees store data in levels."),
  gen(r, level, p = {}) {
    const kind = p.kind || "traverse";
    const n = kind === "traverse" ? L(level, [4, 5, 5, 6, 6]) : L(level, [4, 5, 6, 7, 8]);
    for (let t = 0; t < 50; t++) {
      const vals = distinct(r, n, 1, 60);
      const tree = bstBuild(vals);
      if (height(tree) === n && t < 40) continue; // avoid a straight line
      const visual = treeVisual(tree);
      if (kind === "traverse") {
        const way = level <= 1 ? r.pick(["preorder", "inorder"]) : r.pick(["preorder", "inorder", "postorder"]);
        const order = way === "preorder" ? pre(tree) : way === "inorder" ? ino(tree) : post(tree);
        return orderQ(r, { q: `Put the values in **${way}** traversal order for this binary tree.`, items: order.map(String), visual, hints: [{ preorder: "Visit a node first, then its whole left subtree, then its right subtree.", inorder: "Left subtree, then the node, then the right subtree.", postorder: "Left subtree, right subtree, and the node last." }[way], `The first value is ${order[0]}.`], steps: [`${cap(way)}: **${order.join(", ")}**`], data: { kind, vals, way } });
      }
      const ask = level <= 2 ? "height" : r.pick(["height", "path"]);
      if (ask === "height") return { q: `These values are inserted, in order, into an empty binary search tree:\n\n**${vals.join(", ")}**\n\nHow many levels tall is the tree (its height, counting the root as level 1)?`, a: num(height(tree)), hints: [`${vals[0]} is the root. Smaller values go left, bigger values go right.`, "Draw the tree as you insert each value."], steps: [`Final tree: preorder ${pre(tree).join(", ")}.`, `The deepest path has **${height(tree)}** levels.`], data: { kind, vals, ask } };
      const target = r.pick(vals.slice(1));
      let c = tree, k = 0; const path = []; while (c) { k++; path.push(c.v); if (c.v === target) break; c = target < c.v ? c.l : c.r; }
      return { q: `These values are inserted, in order, into an empty binary search tree:\n\n**${vals.join(", ")}**\n\nHow many nodes are compared when you search for **${target}**, starting at the root (count the node that matches)?`, a: num(k), hints: ["Build the tree first.", "At each node, go left if the target is smaller, right if bigger."], steps: [`Search path: ${path.join(" → ")}.`, `That is **${k}** comparisons.`], data: { kind, vals, ask, target } };
    }
    throw new Error("tree");
  },
};

/* ================================================================ hashing */
export function hashInsert(keys, m) { const table = Array(m).fill(null), at = {}; for (const k of keys) { let i = k % m; while (table[i] !== null) i = (i + 1) % m; table[i] = k; at[k] = i; } return { table, at }; }
G["cs.hash"] = {
  lesson: "A **hash table** stores values in numbered slots. A **hash function** turns a key into a slot number; here it is $h(k) = k \\bmod m$, the remainder when $k$ is divided by the table size $m$.\n\nTwo keys can land on the same slot: a **collision**. With **linear probing**, if the slot is full you try the next slot, then the next, wrapping round to slot 0 after the last.\n\nWhen there are few collisions, hash tables find items in about one step, which is why they are everywhere: dictionaries, sets, databases and caches.",
  gen(r, level) {
    const m = L(level, [5, 7, 7, 10, 11]), nk = L(level, [3, 4, 5, 6, 7]);
    for (let t = 0; t < 80; t++) {
      const keys = distinct(r, nk, 10, 99);
      const { table, at } = hashInsert(keys, m);
      const last = keys[keys.length - 1];
      const collide = keys.some((k) => at[k] !== k % m);
      if (level >= 2 && (at[last] === last % m) && t < 60) continue;
      if (level === 1 && collide && t < 60) continue;
      return { q: `Keys are inserted in this order into a hash table with **${m} slots** (0-${m - 1}), using $h(k) = k \\bmod ${m}$ and linear probing:\n\n**${keys.join(", ")}**\n\nIn which slot does **${last}** end up?`, a: num(at[last]), hints: [`${last} mod ${m} = ${last % m}.`, "If that slot is already taken, move to the next slot (wrapping round)."], steps: [...keys.map((k) => `${k} mod ${m} = ${k % m}${at[k] !== k % m ? `, taken, so probe on to slot ${at[k]}` : ` → slot ${at[k]}`}`), `**${last}** is in slot **${at[last]}**.`], data: { keys, m } };
    }
    throw new Error("hash");
  },
};

/* ============================================================ logic gates */
export function evalGate(nd, inp) {
  if (nd.v) return inp[nd.v];
  const x = nd.in.map((c) => evalGate(c, inp));
  switch (nd.g) { case "NOT": return 1 - x[0]; case "AND": return x[0] & x[1]; case "OR": return x[0] | x[1]; case "XOR": return x[0] ^ x[1]; case "NAND": return 1 - (x[0] & x[1]); case "NOR": return 1 - (x[0] | x[1]); }
  throw new Error("gate");
}
function randCircuit(r, depth, gates, vars) {
  if (depth === 0) return { v: r.pick(vars) };
  const g = r.pick(gates);
  if (g === "NOT") return { g, in: [randCircuit(r, depth - 1, gates.filter((x) => x !== "NOT"), vars)] };
  return { g, in: [randCircuit(r, depth - 1 - (r.chance(0.35) ? 1 : 0) * (depth > 1 ? 1 : 0), gates, vars), randCircuit(r, depth - 1, gates, vars)].map((c) => c) };
}
const vars = (nd) => (nd.v ? [nd.v] : [...new Set(nd.in.flatMap(vars))]).sort();
const gExpr = (nd) => (nd.v ? nd.v : nd.g === "NOT" ? `NOT ${gExpr(nd.in[0])}` : `(${gExpr(nd.in[0])} ${nd.g} ${gExpr(nd.in[1])})`);
G["cs.gates"] = {
  lesson: "**Logic gates** are the tiny switches inside every chip. Each takes inputs of 0 (off) or 1 (on) and gives one output.\n\n**AND**: 1 only if both inputs are 1. **OR**: 1 if at least one input is 1. **NOT**: flips its input. **XOR**: 1 if the inputs are different. **NAND** and **NOR** are AND and OR followed by NOT.\n\nTo find a circuit's output, work from the inputs on the left towards the output on the right, writing the value on each wire.",
  gen(r, level, p = {}) {
    const ask = p.ask || "out";
    const gates = L(level, [["AND", "OR"], ["AND", "OR", "NOT"], ["AND", "OR", "NOT"], ["AND", "OR", "NOT", "XOR"], ["AND", "OR", "NOT", "XOR", "NAND", "NOR"]]);
    const depth = L(level, [1, 2, 2, 3, 3]), V = L(level, [["A", "B"], ["A", "B"], ["A", "B", "C"], ["A", "B", "C"], ["A", "B", "C"]]);
    for (let t = 0; t < 60; t++) {
      const c = randCircuit(r, depth, gates, V);
      const vs = vars(c);
      const twin = (nd) => !nd.v && ((nd.in.length === 2 && nd.in[0].v && nd.in[0].v === nd.in[1].v) || nd.in.some(twin));
      if (vs.length < Math.min(2, V.length) || (c.v) || twin(c)) continue;
      if (ask === "count") {
        let cnt = 0; const rows = [];
        for (let m = 0; m < 2 ** vs.length; m++) { const inp = {}; vs.forEach((x, i) => { inp[x] = (m >> (vs.length - 1 - i)) & 1; }); const o = evalGate(c, inp); cnt += o; rows.push(`${vs.map((x) => inp[x]).join("")} → ${o}`); }
        if (cnt === 0 && t < 50) continue;
        return { q: `For how many of the ${2 ** vs.length} possible input combinations does this circuit output **1**?`, a: num(cnt), visual: { type: "cs-gates", circuit: c, showValues: false }, hints: [`The circuit is ${gExpr(c)}.`, "Make a truth table with a row for every input combination."], steps: [`Inputs ${vs.join("")}:`, ...rows, `Rows with output 1: **${cnt}**`], data: { ask, c } };
      }
      const inp = {}; for (const x of vs) inp[x] = r.int(0, 1);
      const o = evalGate(c, inp);
      const wires = []; (function w(nd) { if (nd.v) return; nd.in.forEach(w); wires.push(`${gExpr(nd)} = ${evalGate(nd, inp)}`); })(c);
      return { q: `What is the output of this logic circuit when ${vs.map((x) => `${x} = ${inp[x]}`).join(", ")}?`, a: num(o), visual: { type: "cs-gates", circuit: c, inputs: inp }, hints: ["Start from the gates nearest the inputs.", wires[0]], steps: [...wires, `Output: **${o}**`], data: { ask, c, inp } };
    }
    throw new Error("gates");
  },
};

/* ============================================================ Boolean logic */
// expression trees: {k:"var",n} {k:"not",a} {k:"and"|"or",a,b} {k:"const",v}
export function evalB(e, env) { switch (e.k) { case "var": return env[e.n]; case "const": return e.v; case "not": return !evalB(e.a, env); case "and": return evalB(e.a, env) && evalB(e.b, env); case "or": return evalB(e.a, env) || evalB(e.b, env); } throw new Error("b"); }
const bVars = (e) => (e.k === "var" ? [e.n] : e.k === "const" ? [] : [...new Set([...bVars(e.a), ...(e.b ? bVars(e.b) : [])])]).sort();
export const truthTable = (e, vs) => { const out = []; for (let m = 0; m < 2 ** vs.length; m++) { const env = {}; vs.forEach((x, i) => { env[x] = !!((m >> (vs.length - 1 - i)) & 1); }); out.push(evalB(e, env)); } return out; };
const BP = { or: 1, and: 2 };
export function bTex(e, par = 0) { switch (e.k) { case "var": return e.n; case "const": return e.v ? "1" : "0"; case "not": return `\\neg ${e.a.k === "var" || e.a.k === "const" || e.a.k === "not" ? bTex(e.a, 3) : `(${bTex(e.a)})`}`; default: { const s = `${bTex(e.a, BP[e.k])} ${e.k === "and" ? "\\land" : "\\lor"} ${bTex(e.b, BP[e.k] + 0.5)}`; return BP[e.k] < par ? `(${s})` : s; } } }
const V = (n) => ({ k: "var", n }), NOT = (a) => ({ k: "not", a }), AND = (a, b) => ({ k: "and", a, b }), OR = (a, b) => ({ k: "or", a, b }), C = (v) => ({ k: "const", v });
function randB(r, depth, vs) { if (depth === 0) return r.chance(0.25) ? NOT(V(r.pick(vs))) : V(r.pick(vs)); const k = r.pick(["and", "or", "and", "or", "not"]); if (k === "not") return NOT(randB(r, depth - 1, vs)); return { k, a: randB(r, depth - 1, vs), b: randB(r, depth - 1, vs) }; }
G["cs.boolean"] = {
  lesson: (p = {}) => (p.kind === "simplify"
    ? "Boolean expressions can often be **simplified** without changing their value. Here $\\land$ means AND, $\\lor$ means OR and $\\neg$ means NOT.\n\nUseful laws: **absorption** $A \\lor (A \\land B) = A$ and $A \\land (A \\lor B) = A$; **De Morgan** $\\neg(A \\land B) = \\neg A \\lor \\neg B$ and $\\neg(A \\lor B) = \\neg A \\land \\neg B$; **complement** $A \\land \\neg A = 0$, $A \\lor \\neg A = 1$; **distributive** $(A \\land B) \\lor (A \\land C) = A \\land (B \\lor C)$; **double negation** $\\neg\\neg A = A$.\n\nTwo expressions are equivalent exactly when they have the same truth table, so you can always check by trying every row."
    : "A **truth table** lists the value of an expression for every combination of inputs. With $n$ inputs there are $2^n$ rows.\n\nHere $\\land$ means AND (true only when both sides are true), $\\lor$ means OR (true when at least one side is true) and $\\neg$ means NOT (flips the value). 1 means true and 0 means false.\n\nWork inside brackets first, then NOT, then AND, then OR."),
  gen(r, level, p = {}) {
    const kind = p.kind || "eval";
    if (kind === "simplify") {
      const vs = ["A", "B", "C"].slice(0, L(level, [2, 2, 3, 3, 3]));
      const [x, y, z] = r.shuffle(vs.slice()).concat(["C"]);
      const laws = [
        () => [OR(V(x), AND(V(x), V(y))), V(x), "absorption"],
        () => [AND(V(x), OR(V(x), V(y))), V(x), "absorption"],
        () => [NOT(AND(V(x), V(y))), OR(NOT(V(x)), NOT(V(y))), "De Morgan's law"],
        () => [NOT(OR(V(x), V(y))), AND(NOT(V(x)), NOT(V(y))), "De Morgan's law"],
        () => [AND(V(x), NOT(V(x))), C(false), "the complement law"],
        () => [OR(V(y), NOT(V(y))), C(true), "the complement law"],
        () => [NOT(NOT(V(x))), V(x), "double negation"],
        () => [OR(AND(V(x), V(y)), AND(V(x), NOT(V(y)))), V(x), "factoring out x and the complement law"],
        () => [OR(AND(V(x), V(y)), AND(V(x), V(z))), AND(V(x), OR(V(y), V(z))), "the distributive law"],
        () => [AND(OR(V(x), V(y)), OR(V(x), NOT(V(y)))), V(x), "the distributive and complement laws"],
        () => [OR(V(x), AND(NOT(V(x)), V(y))), OR(V(x), V(y)), "the distributive and complement laws"],
      ];
      const pool = L(level, [laws.slice(0, 2).concat(laws.slice(6, 7)), laws.slice(0, 7), laws.slice(0, 9), laws.slice(2, 11), laws.slice(7, 11)]);
      const [ex, simp, law] = r.pick(pool)();
      const all = ["A", "B", "C"];
      const tt = JSON.stringify(truthTable(ex, all));
      const cands = [V(x), V(y), NOT(V(x)), AND(V(x), V(y)), OR(V(x), V(y)), AND(NOT(V(x)), NOT(V(y))), OR(NOT(V(x)), NOT(V(y))), AND(V(x), NOT(V(y))), C(true), C(false), OR(V(x), V(z)), AND(V(x), OR(V(y), V(z))), AND(V(y), V(z))];
      const wrongs = cands.filter((c) => JSON.stringify(truthTable(c, all)) !== tt);
      return mc(r, { q: `Which expression is equivalent to $${bTex(ex)}$?`, correct: simp, wrongs, n: 4, label: (e) => `$${bTex(e)}$`, hints: ["Try a law: absorption, De Morgan, complement, distributive or double negation.", `This one uses ${law}.`], steps: [`By ${law}, $${bTex(ex)} = ${bTex(simp)}$.`, "Check: both have the same truth table for every input."], data: { kind, ex, simp, vars: all } });
    }
    const vs = ["A", "B", "C"].slice(0, L(level, [2, 2, 2, 3, 3]));
    for (let t = 0; t < 60; t++) {
      const e = randB(r, L(level, [1, 1, 2, 2, 3]), vs);
      const used = bVars(e);
      if (used.length < Math.min(2, vs.length) || e.k === "var" || (e.k === "not" && e.a.k === "var")) continue;
      if (kind === "count") {
        const tt = truthTable(e, used), c = tt.filter(Boolean).length;
        return { q: `In the truth table for $${bTex(e)}$, how many of the ${2 ** used.length} rows are **true**?`, a: num(c), hints: [`There are ${used.length} inputs, so $2^{${used.length}} = ${2 ** used.length}$ rows.`, "Work out the expression for each row."], steps: [...tt.map((v, m) => `${used.map((x, i) => `${x}=${(m >> (used.length - 1 - i)) & 1}`).join(", ")} → ${v ? 1 : 0}`), `True rows: **${c}**`], data: { kind, e, used } };
      }
      const env = {}; for (const x of used) env[x] = r.chance(0.5);
      const val = evalB(e, env);
      return mc(r, { q: `Let ${used.map((x) => `${x} = ${env[x] ? "true" : "false"}`).join(", ")}. What is the value of $${bTex(e)}$?`, correct: val, wrongs: [true, false], n: 2, label: (b) => (b ? "true" : "false"), hints: ["Replace each letter with its value.", "Work inside brackets first, then NOT, then AND, then OR."], steps: [`Substituting: $${bTex(e).replace(/[ABC]/g, (m) => (env[m] ? "1" : "0"))}$`, `= **${val ? "true" : "false"}**`], data: { kind, e, env } });
    }
    throw new Error("bool");
  },
};

/* ============================================================ automata */
export function runDFA(d, s) { let q = d.start; for (const c of s) q = d.delta[q][c]; return q; }
function randDFA(r, n, alpha) {
  const states = Array.from({ length: n }, (_, i) => "q" + i), delta = {};
  for (const s of states) { delta[s] = {}; for (const c of alpha) delta[s][c] = r.pick(states); }
  const acc = r.sample(states, r.int(1, n - 1));
  return { states, start: "q0", accept: acc.sort(), delta, alpha };
}
const reach = (d) => { const seen = new Set([d.start]), st = [d.start]; while (st.length) { const q = st.pop(); for (const c of d.alpha) { const t = d.delta[q][c]; if (!seen.has(t)) { seen.add(t); st.push(t); } } } return seen.size; };
G["cs.automaton"] = {
  lesson: "A **finite automaton** (DFA) is a simple machine that reads a string one symbol at a time. It is always in one **state** (a circle). The arrow labelled *start* shows where it begins.\n\nFor each symbol, follow the arrow from the current state labelled with that symbol. After the last symbol, the string is **accepted** if the machine is in an **accepting state** (drawn with a double circle) and **rejected** otherwise.\n\nAutomata are used to check patterns: in text search, in compilers, and in the design of circuits and protocols.",
  gen(r, level, p = {}) {
    const ask = p.ask || "accept";
    const n = L(level, [2, 2, 3, 3, 4]), alpha = r.chance(0.5) ? ["a", "b"] : ["0", "1"];
    for (let t = 0; t < 80; t++) {
      const d = randDFA(r, n, alpha);
      if (reach(d) < n) continue;
      const visual = { type: "cs-automaton", states: d.states, start: d.start, accept: d.accept, delta: d.delta };
      const rs = (len) => Array.from({ length: len }, () => r.pick(alpha)).join("");
      if (ask === "multi") {
        const strs = []; for (let i = 0; i < 5 && strs.length < L(level, [4, 4, 5, 5, 5]); i++) { let s; let k = 0; do s = rs(r.int(1, L(level, [3, 4, 4, 5, 6]))); while (strs.includes(s) && ++k < 20); if (!strs.includes(s)) strs.push(s); }
        const idx = strs.map((s, i) => (d.accept.includes(runDFA(d, s)) ? i : -1)).filter((i) => i >= 0);
        if (!idx.length || idx.length === strs.length) continue;
        return { q: "Select **all** the strings this automaton **accepts**.", choices: strs, a: { kind: "multi", indices: idx }, visual, hints: ["Trace each string from the start state.", `Accepting states: ${d.accept.join(", ")}.`], steps: strs.map((s) => `${s}: ends in ${runDFA(d, s)} → ${d.accept.includes(runDFA(d, s)) ? "accepted" : "rejected"}`), data: { ask, d, strs }, keypad: "choice" };
      }
      const s = rs(r.int(L(level, [2, 3, 3, 4, 5]), L(level, [3, 4, 5, 6, 8])));
      const end = runDFA(d, s), acc = d.accept.includes(end);
      const tr = []; let q = d.start; for (const c of s) { const nq = d.delta[q][c]; tr.push(`${q} --${c}--> ${nq}`); q = nq; }
      if (ask === "state") return mc(r, { q: `In which state does this automaton finish after reading **${s}**?`, correct: end, wrongs: d.states, n: Math.min(4, d.states.length + (d.states.length < 3 ? 0 : 0)), label: (x) => x, visual, hints: ["Begin at the start state and follow one arrow per symbol.", tr[0]], steps: [...tr, `It finishes in **${end}**.`], data: { ask, d, s } });
      return mc(r, { q: `Does this automaton **accept** the string **${s}**?`, correct: acc, wrongs: [true, false], n: 2, label: (b) => (b ? "Accepted" : "Rejected"), visual, hints: ["Begin at the start state and follow one arrow per symbol.", tr[0]], steps: [...tr, `${end} is ${acc ? "" : "not "}an accepting state, so the string is **${acc ? "accepted" : "rejected"}**.`], data: { ask, d, s } });
    }
    throw new Error("dfa");
  },
};

/* ===================================================== regular expressions */
const REGEX = [
  // [pattern, alphabet for test strings, level]
  ["ab*", "ab", 1], ["a+b", "ab", 1], ["(ab)+", "ab", 2], ["a?b+", "ab", 2], ["[abc]x", "abcx", 2], ["c[aeiou]t", "caeiout", 2],
  ["(a|b)c", "abc", 2], ["\\d\\d", "0123ab", 3], ["[0-9]+", "0128x", 3], ["(cat|dog)s?", "catdogs", 3], ["a.c", "abcx", 3],
  ["[a-c]*d", "abcd", 4], ["(ab|ba)*", "ab", 4], ["0(10)*1?", "01", 4], ["[^a]+", "abc", 4], ["\\d{3}", "01234a", 4],
  ["(0|1)*00", "01", 5], ["1(0|1)*1", "01", 5], ["(a|b)*abb", "ab", 5], ["[a-z]+\\d", "abz19", 5], ["(xy?)+z", "xyz", 5],
];
function mutate(r, s, alpha) { const a = s.split(""); const k = r.int(0, 2); if (k === 0 && a.length) a[r.int(0, a.length - 1)] = r.pick(alpha); else if (k === 1 && a.length > 1) a.splice(r.int(0, a.length - 1), 1); else a.splice(r.int(0, a.length), 0, r.pick(alpha)); return a.join(""); }
function sample(r, pat, alpha) {
  // generate a matching string by a tiny random expansion, verified with RegExp
  const re = new RegExp("^(?:" + pat + ")$");
  for (let t = 0; t < 400; t++) { const len = r.int(1, 7); let s = ""; for (let i = 0; i < len; i++) s += r.pick(alpha); if (re.test(s)) return s; }
  return null;
}
G["cs.regex"] = {
  lesson: "A **regular expression** (regex) describes a pattern of text. Here the whole string must match the pattern.\n\nA letter matches itself. A dot (.) matches any one character. [abc] matches one of a, b or c; [0-9] matches any digit; [^a] matches anything except a. \\d is a digit.\n\nAfter a symbol or a group in brackets: a star means zero or more times, + means one or more, ? means zero or one, and {3} means exactly three. The bar | means or. So (ab)+ matches ab, abab, ababab...",
  gen(r, level) {
    const pool = REGEX.filter((x) => x[2] === level || (level >= 3 && x[2] === level - 1));
    for (let t = 0; t < 80; t++) {
      const [pat, alphaS] = r.pick(pool), alpha = alphaS.split("");
      const re = new RegExp("^(?:" + pat + ")$");
      const strs = new Set();
      const m1 = sample(r, pat, alpha); if (!m1) continue; strs.add(m1);
      const m2 = sample(r, pat, alpha); if (m2) strs.add(m2);
      for (let k = 0; k < 30 && strs.size < L(level, [4, 4, 5, 5, 5]); k++) { const s = mutate(r, r.pick([...strs]), alpha); if (s) strs.add(s); }
      const opts = r.shuffle([...strs]);
      const idx = opts.map((s, i) => (re.test(s) ? i : -1)).filter((i) => i >= 0);
      if (opts.length < 4 || !idx.length || idx.length === opts.length) continue;
      return { q: `Select **all** the strings that match the regular expression below **completely** (the whole string must fit the pattern).\n\n${code([pat])}`, choices: opts, a: { kind: "multi", indices: idx }, hints: ["Read the pattern piece by piece: what must come first, and what can repeat?", "Check each string from left to right against the pattern."], steps: opts.map((s) => `${s}: ${re.test(s) ? "matches" : "does not match"}`), data: { pat, opts }, keypad: "choice" };
    }
    throw new Error("regex");
  },
};

/* ================================================================== AI */
const KNN = [["cat", "dog", "ear size", "weight (kg)"], ["apple", "lemon", "redness", "sourness"], ["robin", "eagle", "wingspan (dm)", "weight (kg)"], ["song", "podcast", "music %", "speech %"]];
G["cs.ai"] = {
  lesson: (p = {}) => (p.kind === "accuracy"
    ? "Machine-learning models are tested on examples they have **not** seen during training. **Accuracy** is the percentage of test examples the model gets right: correct ÷ total × 100.\n\nAccuracy is not the whole story. For a rare event, **precision** asks: of the times the model said *yes*, how many were really yes? $\\text{precision} = \\frac{TP}{TP + FP}$. **Recall** asks: of the real yes cases, how many did it find? $\\text{recall} = \\frac{TP}{TP + FN}$.\n\nTP = true positives, FP = false positives (said yes, really no), FN = false negatives (said no, really yes)."
    : "One of the simplest machine-learning methods is the **nearest neighbour** classifier. The computer stores labelled examples, each described by numbers called **features**.\n\nTo label a new example, find the stored example that is **closest** to it and copy its label. Closeness here is straight-line distance: $\\sqrt{(x_1 - x_2)^2 + (y_1 - y_2)^2}$.\n\nThe model is only as good as its data: if the examples are few or unfair, its guesses will be too."),
  gen(r, level, p = {}) {
    const kind = p.kind || "knn";
    if (kind === "accuracy") {
      const form = level <= 2 ? "acc" : level === 3 ? r.pick(["acc", "precision"]) : r.pick(["precision", "recall"]);
      if (form === "acc") { const total = r.pick([10, 20, 25, 40, 50, 100, 200]), right = r.int(Math.ceil(total * 0.5), total); return { q: `A model labels **${total}** test photos and gets **${right}** right. What is its accuracy, as a percentage?`, a: num((right / total) * 100, { tol: 0.05 }), unit: "%", hints: ["Accuracy = correct ÷ total × 100."], steps: [`${right} ÷ ${total} × 100 = **${+((right / total) * 100).toFixed(2)}%**`], data: { kind, form, total, right } }; }
      for (let t = 0; t < 50; t++) { const tp = r.int(5, 60), fp = r.int(1, 40), fn = r.int(1, 40); const den = form === "precision" ? tp + fp : tp + fn; const v = (tp / den) * 100; if (Math.abs(v * 10 - Math.round(v * 10)) > 1e-9) continue; return { q: `A spam filter is tested. True positives (spam caught): **${tp}**. False positives (good mail marked spam): **${fp}**. False negatives (spam missed): **${fn}**. What is its **${form}**, as a percentage?`, a: num(v, { tol: 0.05 }), unit: "%", hints: [form === "precision" ? "Precision = TP ÷ (TP + FP)." : "Recall = TP ÷ (TP + FN).", `The denominator is ${den}.`], steps: [`${tp} ÷ ${den} × 100 = **${+v.toFixed(2)}%**`], data: { kind, form, tp, fp, fn } }; }
      return G["cs.ai"].gen(r, 1, p);
    }
    const [A, B, f1, f2] = r.pick(KNN);
    const nPer = L(level, [2, 2, 3, 3, 4]);
    for (let t = 0; t < 80; t++) {
      const pts = [];
      const cA = [r.int(2, 4), r.int(2, 4)], cB = [r.int(6, 8), r.int(6, 8)];
      for (let i = 0; i < nPer; i++) { pts.push([cA[0] + r.int(-2, 2), cA[1] + r.int(-2, 2), A]); pts.push([cB[0] + r.int(-2, 2), cB[1] + r.int(-2, 2), B]); }
      const q = [r.int(1, 9), r.int(1, 9)];
      const d2 = pts.map(([x, y]) => (x - q[0]) ** 2 + (y - q[1]) ** 2);
      const mn = Math.min(...d2);
      if (d2.filter((d) => d === mn).length !== 1 || new Set(pts.map((p) => p[0] + "," + p[1])).size < pts.length) continue;
      if (level >= 4 && d2.filter((d) => d <= mn + 2).length < 2) continue;
      const best = pts[d2.indexOf(mn)];
      return mc(r, { q: `A nearest-neighbour model has these labelled examples (${f1}, ${f2}):\n\n${pts.map(([x, y, l]) => `(${x}, ${y}) = ${l}`).join("\n")}\n\nWhat label does it give a new example at **(${q[0]}, ${q[1]})**?`, correct: best[2], wrongs: [A, B], n: 2, label: cap, visual: { type: "scatter", points: pts.map(([x, y]) => [x, y]).concat([q]) }, hints: ["Find the example closest to the new point.", "Compare squared distances: (difference in x)² + (difference in y)²."], steps: [...pts.map(([x, y, l], i) => `(${x}, ${y}) ${l}: ${d2[i]}`), `Closest: (${best[0]}, ${best[1]}), so the label is **${best[2]}**.`], data: { kind, pts, q } });
    }
    throw new Error("knn");
  },
};

export const GENERATORS = G;
