// CS extra skills, part B: grades 6-10 (strings, lists, SQL, bits, recursion, data structures).
// Procedural generators; problem.data holds everything needed to recompute each answer.
import { L, mc, num, txt, code, listAns, orderQ, clamp } from "./util.js";

const G = {};
const bin = (x, w = 0) => x.toString(2).padStart(w, "0");
const binTxt = (x, w) => txt([...new Set([bin(x, w), x.toString(2)])], { display: bin(x, w) });
const distinct = (r, k, lo, hi) => { const s = new Set(); while (s.size < k) s.add(r.int(lo, hi)); return [...s]; };

/* ======================================================== string compare */
G["cs.strOrder"] = {
  lesson: "Computers compare text using the **character codes** (ASCII / Unicode). They look at the first character of each string; whichever has the smaller code comes first. If those match, they compare the second characters, and so on.\n\nIn ASCII the digits 0-9 (codes 48-57) come before the uppercase letters A-Z (65-90), which come before the lowercase letters a-z (97-122). So \"Zebra\" sorts before \"apple\", and \"10\" sorts before \"9\" because the character 1 comes before 9.\n\nIf one string runs out first and everything so far matched, the **shorter** string comes first: \"car\" before \"card\".",
  gen(r, level) {
    const SETS = [
      [["apple", "banana", "cherry", "grape", "lemon", "mango", "peach", "plum"]],
      [["table", "tank", "tap", "tape", "tart", "task"], ["sand", "salt", "save", "safe", "sail", "same"]],
      [["Zebra", "apple", "Mango", "banana", "Kiwi", "cherry"], ["delta", "Echo", "alpha", "Bravo", "charlie", "Golf"]],
      [["10", "9", "100", "25", "3", "42"], ["A2", "a1", "B7", "10b", "b3", "9z"]],
      [["car", "card", "Car", "cart", "CAR", "care"], ["log", "Log", "login", "logo", "LOG", "logs"]],
    ];
    const pool = r.pick(SETS[level - 1]);
    const k = level === 5 ? 4 : L(level, [3, 4, 4, 4]);
    const items = r.sample(pool, k);
    const sorted = items.slice().sort();
    if (level === 5) return orderQ(r, { q: "Put these strings in the order a computer would sort them (by character codes, smallest first).", items: sorted, hints: ["Uppercase letters have smaller codes than lowercase letters.", "If one string is the start of another, the shorter one comes first."], steps: [`Sorted: **${sorted.join(", ")}**`], data: { level } });
    return mc(r, {
      q: "Sorting by character codes (ASCII), which string comes **first**?", correct: sorted[0], wrongs: items.filter((x) => x !== sorted[0]), n: k, label: (s) => `"${s}"`,
      hints: ["Compare the first characters. Digits < uppercase < lowercase.", ...(level === 2 ? ["The first letters match, so compare the next letters."] : [])],
      steps: [`In code order: ${sorted.map((s) => `"${s}"`).join(" < ")}.`, `**"${sorted[0]}"** comes first.`], data: { items },
    });
  },
};

/* ============================================================ check digit */
export const checkWeighted = (ds) => (10 - (ds.reduce((s, d, i) => s + d * (i % 2 ? 3 : 1), 0) % 10)) % 10;
G["cs.checkDigit"] = {
  lesson: "A **check digit** is an extra digit added to the end of a number (like a barcode or a library card) so that typing mistakes can be caught. The computer recalculates it and complains if it does not match.\n\nA simple rule: the check digit is the **sum of the digits mod 10** (the last digit of the sum). For 4 7 3 the sum is 14, so the check digit is 4.\n\nA stronger rule uses **weights** so that swapped digits are also caught: multiply the digits by 1, 3, 1, 3, ... from the left, add them up, and the check digit is the number you must add to reach the next multiple of 10 (0 if the total already is one). Many shop barcodes use this idea.",
  gen(r, level, p = {}) {
    const eff = clamp(level + (p.shift || 0), 1, 5);
    const n = L(eff, [3, 4, 5, 6, 6]);
    const ds = Array.from({ length: n }, () => r.int(0, 9));
    if (eff <= 2) {
      const s = ds.reduce((a, b) => a + b, 0);
      return { q: `The check digit is the **sum of the digits mod 10** (the last digit of the sum). What is the check digit for **${ds.join(" ")}**?`, a: num(s % 10), hints: ["Add up all the digits.", `The sum is ${s}.`], steps: [`${ds.join(" + ")} = ${s}`, `${s} mod 10 = **${s % 10}**`], data: { rule: "sum", ds } };
    }
    if (eff <= 4) {
      const ws = ds.map((d, i) => d * (i % 2 ? 3 : 1)), s = ws.reduce((a, b) => a + b, 0), c = checkWeighted(ds);
      return { q: `Weighted check digit: multiply the digits by **1, 3, 1, 3, ...** from the left and add. The check digit is what you add to reach the next multiple of 10 (0 if the total is already a multiple of 10). What is the check digit for **${ds.join(" ")}**?`, a: num(c), hints: ["Multiply every second digit by 3.", `The weighted total is ${s}.`], steps: [`${ds.map((d, i) => `${d}×${i % 2 ? 3 : 1}`).join(" + ")} = ${s}`, `Next multiple of 10 is ${Math.ceil(s / 10) * 10}, so the check digit is **${c}**.`], data: { rule: "weighted", ds } };
    }
    for (let t = 0; t < 50; t++) {
      const good = [...ds, checkWeighted(ds)].join("");
      const wrongs = new Set();
      for (let k = 0; k < 30 && wrongs.size < 3; k++) { const a = good.split("").map(Number); const i = r.int(0, a.length - 2); if (r.chance(0.5)) a[i] = (a[i] + r.int(1, 9)) % 10; else if (a[i] !== a[i + 1]) [a[i], a[i + 1]] = [a[i + 1], a[i]]; else continue; const s = a.join(""); if (checkWeighted(a.slice(0, -1).map(Number)) !== a[a.length - 1]) wrongs.add(s); }
      if (wrongs.size < 3) continue;
      return mc(r, { q: "These codes use the weighted check digit (weights 1, 3, 1, 3, ... on every digit except the last; the last digit makes the weighted total of the others reach the next multiple of 10). Only one was typed correctly. Which one?", correct: good, wrongs: [...wrongs], n: 4, hints: ["Work out the check digit for each code and compare it with its last digit."], steps: [`For ${good}, the check digit works out to ${good.slice(-1)}, which matches.`, `**${good}** is valid.`], data: { rule: "valid" } });
    }
    throw new Error("checkDigit");
  },
};

/* ============================================================= str trace */
const SW = ["planet", "garden", "rocket", "silver", "pencil", "window", "button", "dragon", "castle", "monkey", "laptop", "spider", "pirate", "forest"];
export function applyStrOps(w, ops) { let s = w; for (const o of ops) { if (o.op === "slice") s = s.slice(o.i, o.j); else if (o.op === "add") s = s + o.x; else if (o.op === "mul") s = s.repeat(o.k); else if (o.op === "rev") s = s.split("").reverse().join(""); else if (o.op === "idx") s = s[o.i]; } return s; }
G["cs.strTrace"] = {
  lesson: "A **string** is a sequence of characters. In Python, positions start at **0**, so in s = \"rocket\", s[0] is \"r\" and s[5] is \"t\". len(s) counts the characters.\n\nA **slice** s[a:b] takes characters from position a up to **but not including** b. s[::-1] is the whole string **reversed**. The plus sign joins two strings, and a string times a whole number repeats it:\n\n```\n\"rocket\"[1:4]   gives  \"ock\"\n\"rocket\"[::-1]  gives  \"tekcor\"\n\"ab\" + \"cd\"     gives  \"abcd\"\n\"ab\" * 3        gives  \"ababab\"\n```\n\nWork one line at a time and write down the new value of s after every line.",
  gen(r, level, p = {}) {
    const eff = clamp(level + (p.shift || 0), 1, 5);
    const w = r.pick(SW), k = w.length;
    let ops, askLen = false;
    if (eff === 1) { ops = [{ op: "add", x: r.pick(["!", "s", "123", "ly"]) }]; askLen = r.chance(0.5); }
    else if (eff === 2) { const i = r.int(0, k - 3); ops = [{ op: "slice", i, j: r.int(i + 2, Math.min(k, i + 4)) }]; }
    else if (eff === 3) { const i = r.int(0, k - 3); ops = [{ op: "slice", i, j: r.int(i + 1, i + 3) }, { op: "mul", k: r.int(2, 3) }]; askLen = r.chance(0.4); }
    else if (eff === 4) { const i = r.int(0, 2); ops = [{ op: "slice", i, j: i + r.int(2, 3) }, { op: "add", x: w[r.int(0, k - 1)] }, { op: "rev" }]; }
    else { const i = r.int(0, 3); ops = [{ op: "rev" }, { op: "slice", i, j: i + r.int(2, 3) }, { op: "mul", k: 2 }]; askLen = r.chance(0.3); }
    const lines = [`s = "${w}"`];
    for (const o of ops) lines.push(o.op === "slice" ? `s = s[${o.i}:${o.j}]` : o.op === "add" ? `s = s + "${o.x}"` : o.op === "mul" ? `s = s * ${o.k}` : "s = s[::-1]");
    lines.push(askLen ? "print(len(s))" : "print(s)");
    const out = applyStrOps(w, ops);
    const trail = []; let cur = w; for (const o of ops) { cur = applyStrOps(cur, [o]); trail.push(`"${cur}"`); }
    return {
      q: `What does this Python code print?${askLen ? "" : " (Type the text without quotes.)"}\n\n${code(lines)}`,
      a: askLen ? num(out.length) : txt([out], { display: out }), keypad: askLen ? "num" : "text",
      hints: ["Work line by line and write down s after each line.", "Remember: positions start at 0 and a slice stops before its end position."],
      steps: [`s becomes: ${trail.join(" → ")}`, askLen ? `len(s) = **${out.length}**` : `It prints **${out}**.`],
      data: { w, ops, askLen },
    };
  },
};

/* =============================================================== hamming */
export const hamm = (a, b) => a.split("").filter((c, i) => c !== b[i]).length;
const rb = (r, n) => Array.from({ length: n }, () => (r.chance(0.5) ? "1" : "0")).join("");
G["cs.hamming"] = {
  lesson: "The **Hamming distance** between two codes of the same length is the number of positions where they are different. 1011 and 1001 differ only in the third position, so their distance is 1.\n\nIt tells us how many bits were flipped when a message was damaged. If the codes a system uses are all far apart, a few flipped bits cannot turn one valid code into another, so errors can be **detected**, or even **corrected**.\n\nTo find it, line the codes up and compare them one position at a time.",
  gen(r, level) {
    if (level <= 4) {
      const n = L(level, [4, 6, 8, 10]);
      const a = rb(r, n); let b; do { b = rb(r, n); } while (b === a);
      return { q: `What is the **Hamming distance** between these codes?\n\n${code([a, b])}`, a: num(hamm(a, b)), hints: ["Compare the codes one position at a time.", "Count the positions where the bits are different."], steps: [`Different positions: ${a.split("").map((c, i) => (c !== b[i] ? i + 1 : null)).filter(Boolean).join(", ")}.`, `Distance = **${hamm(a, b)}**`], data: { a, b } };
    }
    const codes = []; while (codes.length < 4) { const c = rb(r, 6); if (!codes.includes(c)) codes.push(c); }
    let m = 99; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) m = Math.min(m, hamm(codes[i], codes[j]));
    return { q: `A system uses only these four codewords. What is the **smallest** Hamming distance between any two of them?\n\n${code(codes)}`, a: num(m), hints: ["There are 6 pairs to check.", "The smallest distance tells you how many flipped bits could turn one valid code into another."], steps: [`Checking all 6 pairs, the smallest distance is **${m}**.`], data: { codes } };
  },
};

/* ============================================================== list ops */
export function applyPyList(a0, ops) { const a = a0.slice(); for (const o of ops) { if (o.op === "append") a.push(o.x); else if (o.op === "insert") a.splice(o.i, 0, o.x); else if (o.op === "pop") a.splice(o.i === undefined ? a.length - 1 : o.i, 1); else if (o.op === "remove") a.splice(a.indexOf(o.x), 1); else if (o.op === "sort") a.sort((x, y) => x - y); else if (o.op === "reverse") a.reverse(); } return a; }
G["cs.listOps"] = {
  lesson: "Python lists have built-in **methods** that change the list:\n\n**append(x)** adds x to the end. **insert(i, x)** puts x at position i (positions start at 0) and shifts later items right. **pop()** removes the last item; **pop(i)** removes the item at position i. **remove(x)** removes the first item equal to x. **sort()** puts the items in increasing order, and **reverse()** flips their order.\n\nTo trace them, rewrite the whole list after every line. It is slow but it never goes wrong.",
  gen(r, level) {
    const n = L(level, [4, 4, 5, 5, 6]);
    const a0 = distinct(r, n, 1, 30);
    const fresh = () => { let x; do { x = r.int(1, 40); } while (a0.includes(x)); return x; };
    const pickOps = L(level, [["append", "pop"], ["append", "pop", "insert"], ["insert", "remove", "pop", "append"], ["insert", "remove", "sort", "pop", "reverse"], ["insert", "remove", "sort", "reverse", "pop", "append"]]);
    const k = L(level, [1, 2, 2, 3, 4]);
    const ops = []; let cur = a0.slice();
    for (let i = 0; i < k; i++) {
      const op = r.pick(pickOps);
      let o;
      if (op === "append") o = { op, x: fresh() };
      else if (op === "insert") o = { op, i: r.int(0, cur.length), x: fresh() };
      else if (op === "pop") o = r.chance(0.5) || level <= 1 ? { op } : { op, i: r.int(0, cur.length - 1) };
      else if (op === "remove") o = { op, x: r.pick(cur) };
      else o = { op };
      if (cur.length <= 2 && (op === "pop" || op === "remove")) o = { op: "append", x: fresh() };
      if (o.x !== undefined && cur.includes(o.x) && o.op !== "remove") o.x = fresh();
      ops.push(o); cur = applyPyList(cur, [o]);
    }
    const lines = [`nums = [${a0.join(", ")}]`, ...ops.map((o) => `nums.${o.op}(${o.op === "insert" ? `${o.i}, ${o.x}` : o.x !== undefined ? o.x : o.i !== undefined ? o.i : ""})`)];
    const askIdx = level === 5 && r.chance(0.5) ? r.int(0, cur.length - 1) : null;
    lines.push(askIdx === null ? "print(nums)" : `print(nums[${askIdx}])`);
    const trail = []; let c2 = a0.slice(); for (const o of ops) { c2 = applyPyList(c2, [o]); trail.push(`[${c2.join(", ")}]`); }
    return {
      q: `What does this Python code print?${askIdx === null ? " Type the list items in order, separated by commas." : ""}\n\n${code(lines)}`,
      a: askIdx === null ? listAns(cur) : num(cur[askIdx]), keypad: askIdx === null ? "text" : "num",
      hints: ["Rewrite the whole list after each line.", "Positions start at 0."],
      steps: [...trail.map((t, i) => `After line ${i + 2}: ${t}`), askIdx === null ? `It prints **[${cur.join(", ")}]**.` : `nums[${askIdx}] is **${cur[askIdx]}**.`],
      data: { a0, ops, askIdx },
    };
  },
};

/* =================================================================== SQL */
const SQN = ["Ana", "Bo", "Cal", "Dina", "Ezra", "Fern", "Gil", "Hugo", "Isla", "Jai", "Kim", "Leo", "Maya", "Noor", "Owen", "Pia"];
const TEAMS = ["Red", "Blue", "Green"];
const NL = String.fromCharCode(10);
export function sqlWhere(row, w) { if (!w) return true; if (w.and) return w.and.every((x) => sqlWhere(row, x)); if (w.or) return w.or.some((x) => sqlWhere(row, x)); if (w.not) return !sqlWhere(row, w.not); const v = row[w.col]; switch (w.op) { case "=": return v === w.val; case "!=": return v !== w.val; case ">": return v > w.val; case "<": return v < w.val; case ">=": return v >= w.val; case "<=": return v <= w.val; } throw new Error("op"); }
const sqlCond = (w, top) => (w.and ? w.and.map((x) => sqlCond2(x)).join(top ? NL + "  AND " : " AND ") : w.or ? w.or.map((x) => sqlCond2(x)).join(top ? NL + "   OR " : " OR ") : w.not ? `NOT ${sqlCond2(w.not)}` : `${w.col} ${w.op} ${typeof w.val === "string" ? `'${w.val}'` : w.val}`);
const sqlCond2 = (w) => (w.and || w.or ? `(${sqlCond(w)})` : sqlCond(w));
G["cs.sql"] = {
  lesson: (p = {}) => ({
    count: "**SQL** is the language used to ask questions of databases. A table has rows (records) and columns (fields).\n\nThis query counts the rows whose team is Red:\n\n```\nSELECT COUNT(*) FROM players\nWHERE team = 'Red';\n```\n\nThe **WHERE** clause filters rows; text values go in single quotes. Comparisons: = (equal), != (not equal), >, <, >= (at least), <= (at most). To answer by hand, go down the table and tick every row that passes the WHERE test.",
    and: "In SQL, **AND** keeps a row only if **both** conditions are true; **OR** keeps it if **at least one** is true; **NOT** flips a condition.\n\nBrackets work like in maths: in *WHERE team = 'Red' AND (score > 50 OR age < 14)*, the bracket is worked out first for each row.\n\n**ORDER BY score DESC** sorts rows from highest to lowest score (ASC is lowest first), and **LIMIT 2** keeps only the first 2 rows of the result. **OFFSET 1** skips the first row before LIMIT is applied, so *LIMIT 1 OFFSET 1* returns the second row.",
    agg: "**Aggregate functions** turn many rows into one value: **COUNT** counts rows, **SUM** adds up a column, **MAX** and **MIN** find the largest and smallest, and **AVG** is the mean.\n\nThe WHERE clause is applied **first**, so this adds only the Blue players' scores:\n\n```\nSELECT SUM(score) FROM players\nWHERE team = 'Blue';\n```\n\nSorting with ORDER BY score DESC and keeping LIMIT 1 row returns the top scorer.",
    group: "**GROUP BY** splits the rows into groups that share a value, then runs the aggregate once per group. This gives one result row per team, with its number of players:\n\n```\nSELECT team, COUNT(*)\nFROM players\nGROUP BY team;\n```\n\n**HAVING** filters whole groups after they are made (WHERE filters single rows before grouping), for example HAVING COUNT(...) >= 3 keeps only teams with at least 3 players.\n\nOrder of work: FROM, then WHERE, then GROUP BY, then HAVING, then SELECT.",
  }[p.mode || "count"]),
  gen(r, level, p = {}) {
    const mode = p.mode || "count";
    const n = L(level, [5, 6, 7, 7, 8]);
    for (let t = 0; t < 300; t++) {
      const names = r.sample(SQN, n), scores = distinct(r, n, 10, 99);
      const rows = names.map((name, i) => ({ name, team: r.pick(TEAMS), score: scores[i], age: r.int(11, 16) }));
      const atom = (col) => (col === "team" ? { col, op: r.pick(level >= 3 ? ["=", "!="] : ["="]), val: r.pick(TEAMS) } : col === "score" ? { col, op: r.pick(level >= 3 ? [">", "<", ">=", "<="] : [">", "<"]), val: r.chance(0.3) && level >= 3 ? r.pick(scores) : r.int(25, 85) } : { col, op: r.pick(level >= 3 ? [">=", "<=", ">", "<"] : [">", "<"]), val: r.int(12, 15) });
      let query, ans;
      if (mode === "count") { const col = L(level, ["team", "score", r.pick(["age", "score"]), r.pick(["team", "age"]), r.pick(["score", "team", "age"])]); query = { sel: "count", where: atom(col) }; }
      else if (mode === "and") {
        if (level <= 2) query = { sel: "count", where: { and: [atom("team"), atom(r.pick(["score", "age"]))] } };
        else if (level === 3) query = { sel: "count", where: { or: [atom("team"), atom(r.pick(["score", "age"]))] } };
        else if (level === 4) query = { sel: "name", where: r.chance(0.5) ? atom("team") : null, order: r.pick(["DESC", "ASC"]), limit: 1, offset: r.chance(0.4) ? 1 : 0 };
        else query = { sel: "count", where: { and: [atom("team"), { or: [atom("score"), atom("age")] }] } };
      } else if (mode === "agg") {
        const f = L(level, ["sum", r.pick(["max", "min"]), "sum", r.pick(["avg", "sum", "max"]), r.pick(["avg", "count"])]);
        query = { sel: f, where: level === 2 ? null : level === 5 && f === "count" ? { and: [atom("team"), atom("score")] } : atom(level >= 4 ? r.pick(["team", "age"]) : "team") };
      } else {
        if (level <= 2) query = { sel: "groupRows", where: level === 2 ? atom(r.pick(["score", "age"])) : null };
        else if (level === 3) query = { sel: "groupCount", team: r.pick(TEAMS), where: atom(r.pick(["score", "age"])) };
        else if (level === 4) query = { sel: "groupSum", team: r.pick(TEAMS), where: null };
        else query = { sel: "having", k: r.int(2, 3), where: r.chance(0.5) ? atom(r.pick(["score", "age"])) : null };
      }
      const kept = rows.filter((row) => sqlWhere(row, query.where));
      const sumS = kept.reduce((s, x) => s + x.score, 0);
      const groups = {}; for (const x of kept) (groups[x.team] = groups[x.team] || []).push(x);
      const W = query.where ? `\nWHERE ${sqlCond(query.where, true)}` : "";
      let sql, text = false;
      switch (query.sel) {
        case "count": ans = kept.length; sql = `SELECT COUNT(*) FROM players${W};`; break;
        case "sum": ans = sumS; sql = `SELECT SUM(score) FROM players${W};`; if (!kept.length) ans = null; break;
        case "max": case "min": ans = kept.length ? Math[query.sel](...kept.map((x) => x.score)) : null; sql = `SELECT ${query.sel.toUpperCase()}(score)\nFROM players${W};`; break;
        case "avg": ans = kept.length && sumS % kept.length === 0 ? sumS / kept.length : null; sql = `SELECT AVG(score) FROM players${W};`; break;
        case "name": { const s2 = kept.slice().sort((a, b) => (query.order === "DESC" ? b.score - a.score : a.score - b.score)); ans = s2[query.offset] ? s2[query.offset].name : null; text = true; sql = `SELECT name FROM players${W}\nORDER BY score ${query.order}\nLIMIT 1${query.offset ? ` OFFSET ${query.offset}` : ""};`; break; }
        case "groupRows": ans = Object.keys(groups).length; sql = `SELECT team, COUNT(*)\nFROM players${W}\nGROUP BY team;`; break;
        case "groupCount": ans = (groups[query.team] || []).length || null; sql = `SELECT team, COUNT(*)\nFROM players${W}\nGROUP BY team;`; break;
        case "groupSum": ans = (groups[query.team] || []).reduce((s, x) => s + x.score, 0) || null; sql = `SELECT team, SUM(score)\nFROM players\nGROUP BY team;`; break;
        case "having": ans = Object.values(groups).filter((g) => g.length >= query.k).length; sql = `SELECT team, COUNT(*)\nFROM players${W}\nGROUP BY team\nHAVING COUNT(*) >= ${query.k};`; break;
      }
      if (ans === null || ans === undefined) continue;
      if (query.sel === "count" && (ans === 0 || ans === n) && t < 250) continue;
      if (query.sel === "having" && ans === 0 && t < 250) continue;
      const ask = query.sel === "groupRows" ? "How many rows does the result have?" : query.sel === "groupCount" ? `In the result, what number appears next to **${query.team}**?` : query.sel === "groupSum" ? `In the result, what is the sum shown for **${query.team}**?` : query.sel === "having" ? "How many rows does the result have?" : text ? "What name does it return?" : "What value does it return?";
      return {
        q: `Here is the table **players**.\n\n${code(sql.split("\n"))}\n\n${ask}`, a: text ? txt([ans], { display: ans }) : num(ans), keypad: text ? "text" : "num",
        visual: { type: "table", head: ["name", "team", "score", "age"], rows: rows.map((x) => [x.name, x.team, x.score, x.age]) },
        hints: [query.where ? "First apply WHERE: tick the rows that pass the test." : "There is no WHERE, so every row is used.", query.sel.startsWith("group") || query.sel === "having" ? "Then sort the ticked rows into teams." : "Then work out the SELECT part on the ticked rows."],
        steps: [`Rows used: ${kept.map((x) => x.name).join(", ") || "none"}.`, `Answer: **${ans}**`],
        data: { rows, query },
      };
    }
    throw new Error("sql");
  },
};

/* ============================================================ sound size */
G["cs.soundSize"] = {
  lesson: "Sound is stored by measuring the sound wave thousands of times a second. Each measurement is a **sample**. The **sample rate** is how many samples per second (in hertz, Hz): 8000 Hz means 8000 samples every second.\n\nThe **bit depth** is how many bits store each sample (8, 16 or 24). **Stereo** has 2 channels (left and right), so it needs twice as much data as **mono**.\n\nSize in bits = sample rate × bit depth × channels × seconds. Divide by 8 for bytes. Here 1 kilobyte (kB) = 1000 bytes and 1 megabyte (MB) = 1,000,000 bytes.",
  gen(r, level) {
    for (let t = 0; t < 100; t++) {
      const rate = r.pick(L(level, [[8000], [8000, 16000], [8000, 16000, 44100], [16000, 44100, 48000], [44100, 48000]]));
      const depth = r.pick(L(level, [[8], [8, 16], [8, 16], [16, 24], [16, 24]]));
      const ch = level >= 3 ? r.pick([1, 2]) : 1;
      const secs = r.int(1, L(level, [6, 6, 8, 10, 60]));
      const bits = rate * depth * ch * secs;
      const unit = L(level, ["bits", "bytes", "bytes", "kB", "MB"]);
      const val = unit === "bits" ? bits : unit === "bytes" ? bits / 8 : unit === "kB" ? bits / 8000 : bits / 8e6;
      if (!Number.isInteger(val * 100) && (unit !== "MB" || t < 60)) continue;
      const exact = Number.isInteger(val * 100);
      const shown = exact ? val : Math.round(val * 100) / 100;
      return {
        q: `A ${secs}-second ${ch === 2 ? "stereo" : "mono"} sound is recorded at **${rate} Hz** with a bit depth of **${depth} bits**. How big is it in **${unit}**?${unit === "kB" ? " (1 kB = 1000 bytes)" : unit === "MB" ? ` (1 MB = 1,000,000 bytes${exact ? "" : "; round to 2 decimal places"})` : ""}`,
        a: num(shown, { tol: exact ? 1e-9 : 0.006 }), unit,
        hints: ["Multiply sample rate × bit depth × channels × seconds to get bits.", unit === "bits" ? "That is already the answer in bits." : "Then divide by 8 to get bytes."],
        steps: [`${rate} × ${depth} × ${ch} × ${secs} = ${bits} bits`, ...(unit === "bits" ? [] : [`${bits} ÷ 8 = ${bits / 8} bytes`]), ...(unit === "kB" ? [`${bits / 8} ÷ 1000 = ${val} kB`] : unit === "MB" ? [`${bits / 8} ÷ 1,000,000 = ${+val.toFixed(6)} MB`] : []), `**${shown} ${unit}**`],
        data: { rate, depth, ch, secs, unit },
      };
    }
    throw new Error("sound");
  },
};

/* ================================================================== gcd */
export const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
G["cs.gcdTrace"] = {
  lesson: "**Euclid's algorithm** finds the greatest common divisor (GCD) of two numbers, and it is over 2000 years old. It is still used inside modern encryption.\n\nThe idea: replace the pair (a, b) with (b, a mod b), where *a mod b* is the remainder when a is divided by b. Repeat until b is 0. Then a is the GCD.\n\nExample: (48, 18) → (18, 12) → (12, 6) → (6, 0), so the GCD is 6. The loop ran 3 times.\n\nThe least common multiple is then LCM = a × b ÷ GCD.",
  gen(r, level) {
    const lines = ["def gcd(a, b):", "    while b != 0:", "        a, b = b, a % b", "    return a"];
    for (let t = 0; t < 100; t++) {
      const g = r.int(L(level, [2, 2, 2, 3, 2]), L(level, [6, 9, 9, 12, 8]));
      const a = g * r.int(2, L(level, [6, 12, 15, 20, 9])), b = g * r.int(2, L(level, [6, 12, 15, 20, 9]));
      if (a === b) continue;
      const pairs = [[a, b]]; let x = a, y = b; while (y) { [x, y] = [y, x % y]; pairs.push([x, y]); }
      const G0 = x, passes = pairs.length - 1;
      const kind = L(level, ["gcd", "gcd", "passes", "trace", "lcm"]);
      if (kind === "passes" && passes < 2) continue;
      const head = `Here is Euclid's algorithm in Python:\n\n${code(lines)}\n\n`;
      const steps = [`(a, b): ${pairs.map(([p, q]) => `(${p}, ${q})`).join(" → ")}`];
      if (kind === "gcd") return { q: `${head}What does **gcd(${a}, ${b})** return?`, a: num(G0), hints: ["Each pass, the new pair is (b, a % b).", "Stop when b is 0."], steps: [...steps, `It returns **${G0}**.`], data: { kind, a, b } };
      if (kind === "passes") return { q: `${head}For **gcd(${a}, ${b})**, how many times does the body of the while loop run?`, a: num(passes), hints: ["Write the pair (a, b) after every pass.", "Count the passes until b becomes 0."], steps: [...steps, `The loop body runs **${passes}** times.`], data: { kind, a, b } };
      if (kind === "trace") return { q: `${head}For **gcd(${a}, ${b})**, list the values of **b** after each pass of the loop, in order, separated by commas (the last one is 0).`, a: listAns(pairs.slice(1).map((pp) => pp[1])), keypad: "text", hints: ["The new b is the remainder a % b.", `After the first pass b = ${pairs[1][1]}.`], steps: [...steps, `b values: **${pairs.slice(1).map((pp) => pp[1]).join(", ")}**`], data: { kind, a, b } };
      return { q: `${head}Using **gcd**, what is the least common multiple of **${a}** and **${b}**? (LCM = a × b ÷ GCD)`, a: num(a * b / G0), hints: [`First find gcd(${a}, ${b}).`, `It is ${G0}.`], steps: [...steps, `${a} × ${b} ÷ ${G0} = **${a * b / G0}**`], data: { kind, a, b } };
    }
    throw new Error("gcd");
  },
};

/* ======================================================= binary search mid */
export function bsearch(arr, target) { let lo = 0, hi = arr.length - 1; const checked = []; while (lo <= hi) { const mid = Math.floor((lo + hi) / 2); checked.push(mid); if (arr[mid] === target) return { checked, found: true }; if (arr[mid] < target) lo = mid + 1; else hi = mid - 1; } return { checked, found: false }; }
G["cs.bsearchMid"] = {
  lesson: "**Binary search** finds a value in a **sorted** list by checking the middle and throwing away the half that cannot contain it.\n\nHere positions start at **0**. Keep two markers, low = 0 and high = last position. The middle is **mid = (low + high) // 2** (whole-number division, rounding down). If the value at mid is the target, stop. If the target is bigger, set low = mid + 1; if smaller, set high = mid − 1. If low passes high, the target is not there.\n\nEach check halves what is left, so even 1000 items need only about 10 checks.",
  gen(r, level) {
    const n = L(level, [7, 8, 10, 12, 15]);
    const arr = distinct(r, n, 1, 99).sort((a, b) => a - b);
    const visual = { type: "table", head: ["index", ...arr.map((_, i) => String(i))], rows: [["value", ...arr.map(String)]] };
    const kind = L(level, ["first", "firstVal", "second", "list", "absent"]);
    let target = r.pick(arr);
    if (kind === "absent") { do { target = r.int(1, 99); } while (arr.includes(target)); }
    const { checked } = bsearch(arr, target);
    if (kind === "second" && checked.length < 2) return G["cs.bsearchMid"].gen(r, level);
    const head = `Binary search for **${target}** in this sorted list (positions start at 0, mid = (low + high) // 2).`;
    if (kind === "first") return { q: `${head}\n\nWhich **index** is checked first?`, a: num(checked[0]), visual, hints: ["low = 0 and high = the last index.", `(0 + ${n - 1}) // 2 = ?`], steps: [`(0 + ${n - 1}) // 2 = **${checked[0]}**`], data: { kind, arr, target } };
    if (kind === "firstVal") return { q: `${head}\n\nWhich **value** is compared with the target first?`, a: num(arr[checked[0]]), visual, hints: ["Find the middle index first."], steps: [`mid = ${checked[0]}, value **${arr[checked[0]]}**`], data: { kind, arr, target } };
    if (kind === "second") return { q: `${head}\n\nWhich **index** is checked second?`, a: num(checked[1]), visual, hints: [`The first check is index ${checked[0]} (value ${arr[checked[0]]}).`, "Move low or high past mid, then find the new middle."], steps: [`Indices checked: ${checked.join(", ")}.`, `Second: **${checked[1]}**`], data: { kind, arr, target } };
    if (kind === "list") return { q: `${head}\n\nList **every index** checked, in order, separated by commas.`, a: listAns(checked), keypad: "text", visual, hints: [`Start with index ${checked[0]}.`, "Update low or high after each check."], steps: [`Indices checked: **${checked.join(", ")}**`], data: { kind, arr, target } };
    return { q: `${head}\n\n${target} is **not** in the list. How many values are compared before the search gives up?`, a: num(checked.length), visual, hints: ["Keep going until low is bigger than high.", `First check: index ${checked[0]}.`], steps: [`Indices checked: ${checked.join(", ")}.`, `**${checked.length}** comparisons.`], data: { kind, arr, target } };
  },
};

/* ============================================================== brackets */
const PAIRS = { ")": "(", "]": "[", "}": "{" };
export function bracketInfo(s) { const st = []; let depth = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if ("([{".includes(c)) { st.push(c); depth = Math.max(depth, st.length); } else { if (!st.length || st[st.length - 1] !== PAIRS[c]) return { ok: false, err: i + 1, depth }; st.pop(); } } return { ok: st.length === 0, err: st.length ? s.length + 1 : 0, depth }; }
function randBal(r, n, types) { if (n === 0) return ""; const k = r.int(0, n - 1); const [o, c] = r.pick(types); return o + randBal(r, k, types) + c + randBal(r, n - 1 - k, types); }
G["cs.brackets"] = {
  lesson: "Code is full of brackets, and every opening bracket needs a matching closing bracket of the **same type**, closed in the right order. Compilers check this with a **stack**.\n\nRead left to right. Every opening bracket ( [ { is **pushed** onto the stack. For a closing bracket, the top of the stack must be its partner: if it is, **pop** it; if not (or the stack is empty), the brackets are broken at that point. At the end, the stack must be empty.\n\nThe **depth** is the largest number of brackets on the stack at once: (()) has depth 2, ()() has depth 1.",
  gen(r, level) {
    const types = level <= 2 ? [["(", ")"]] : [["(", ")"], ["[", "]"], ["{", "}"]];
    const n = L(level, [3, 4, 4, 5, 5]);
    let s = randBal(r, n, types);
    if (level === 2 || level === 4) { const d = bracketInfo(s).depth; return { q: `What is the **largest depth** of the stack while checking this string?\n\n${code([s])}`, a: num(d), hints: ["Push on every opening bracket, pop on every closing one.", "Keep track of how many are on the stack after each character."], steps: [`The stack is tallest with **${d}** brackets on it.`], data: { s, ask: "depth" } }; }
    if (level === 5) {
      for (let t = 0; t < 50; t++) {
        const a = s.split(""); const i = r.int(0, a.length - 1);
        if (")]}".includes(a[i])) a[i] = r.pick(")]}".split("").filter((c) => c !== a[i])); else { a.splice(i, 1); }
        const b = a.join(""), info = bracketInfo(b);
        if (!info.ok && info.err <= b.length) return { q: `This string has a bracket error. Reading left to right with a stack, at which **character position** (counting from 1) is the error first found?\n\n${code([b])}`, a: num(info.err), hints: ["Push opening brackets. For a closing bracket, the top of the stack must be its partner.", "The error is found at the first closing bracket that does not match."], steps: [`The stack check fails at position **${info.err}**.`], data: { s: b, ask: "err" } };
        s = randBal(r, n, types);
      }
    }
    if (r.chance(0.5)) { const a = s.split(""); const i = r.int(0, a.length - 1); if (level >= 3 && r.chance(0.5)) { const j = r.int(0, a.length - 1); [a[i], a[j]] = [a[j], a[i]]; } else a.splice(i, 1); s = a.join(""); }
    const ok = bracketInfo(s).ok;
    return mc(r, { q: `Are the brackets in this string correctly matched?\n\n${code([s || "(empty)"])}`, correct: ok ? "Yes, balanced" : "No, not balanced", wrongs: [ok ? "No, not balanced" : "Yes, balanced"], n: 2, hints: ["Use a stack: push opening brackets, pop when the matching closing bracket arrives.", "At the end the stack must be empty."], steps: [ok ? "Every bracket finds its partner and the stack ends empty: **balanced**." : "At some point a closing bracket has no matching partner, or brackets are left over: **not balanced**."], data: { s, ask: "ok" } });
  },
};

/* =============================================================== bitwise */
G["cs.bitwise"] = {
  lesson: (p = {}) => (p.kind === "shift"
    ? "A **left shift** moves every bit one place to the left and puts a 0 on the right: 0101 << 1 is 1010. Each left shift **doubles** the number, so x << k multiplies by 2^k.\n\nA **right shift** moves the bits right and drops the rightmost bit: 1011 >> 1 is 0101. Each right shift **halves** the number, rounding down, so x >> k is x // 2^k.\n\nShifts are much faster for a processor than general multiplication, so compilers use them whenever they can."
    : "**Bitwise operators** work on each pair of bits in the same position.\n\n**AND**: 1 only if both bits are 1. **OR**: 1 if at least one bit is 1. **XOR** (exclusive or): 1 if the bits are **different**. **NOT** flips every bit.\n\nThey are used for masks: x AND 00001111 keeps only the low four bits; x OR a mask turns bits on; x XOR a mask flips them. Line the numbers up and work column by column."),
  gen(r, level, p = {}) {
    if (p.kind === "shift") {
      const k = r.int(1, L(level, [1, 2, 3, 3, 3]));
      const x = r.int(L(level, [1, 3, 5, 10, 20]), L(level, [10, 20, 40, 60, 120]));
      const dir = level >= 2 && r.chance(0.5) ? ">>" : "<<";
      if (level === 5) { const k2 = r.int(1, 2); const v = (x << k) >> k2; return { q: `What is **(${x} << ${k}) >> ${k2}** in decimal?`, a: num(v), hints: ["Do the bracket first: a left shift by k multiplies by 2^k.", "A right shift by k divides by 2^k, rounding down."], steps: [`${x} << ${k} = ${x << k}`, `${x << k} >> ${k2} = **${v}**`], data: { kind: "shift2", x, k, k2 } }; }
      const v = dir === "<<" ? x << k : x >> k;
      return { q: `What is **${x} ${dir} ${k}** in decimal?\n\n(${x} in binary is ${x.toString(2)}.)`, a: num(v), hints: [dir === "<<" ? `Shifting left by ${k} multiplies by ${2 ** k}.` : `Shifting right by ${k} divides by ${2 ** k} and drops the remainder.`], steps: [`${x.toString(2)} ${dir} ${k} = ${v.toString(2)}`, `= **${v}**`], data: { kind: "shift", x, k, dir } };
    }
    const w = level <= 2 && (p.small !== false) ? 4 : 8;
    const ops = L(level, [["AND", "OR"], ["AND", "OR"], ["AND", "OR", "XOR"], ["AND", "OR", "XOR", "NOT"], ["AND", "OR", "XOR", "NOT"]]);
    const op = r.pick(ops), a = r.int(1, 2 ** w - 1), b = r.int(1, 2 ** w - 1), m = 2 ** w - 1;
    const v = op === "AND" ? a & b : op === "OR" ? a | b : op === "XOR" ? a ^ b : ~a & m;
    if (level === 5 && op !== "NOT") { const c = r.int(1, m); const v2 = (op === "AND" ? a & b : op === "OR" ? a | b : a ^ b) ^ c; return { q: `Work out **(${bin(a, w)} ${op} ${bin(b, w)}) XOR ${bin(c, w)}**. Give all ${w} bits.`, a: binTxt(v2, w), keypad: "text", hints: ["Do the bracket first, column by column.", "XOR gives 1 where the bits differ."], steps: [`${bin(a, w)} ${op} ${bin(b, w)} = ${bin(op === "AND" ? a & b : op === "OR" ? a | b : a ^ b, w)}`, `… XOR ${bin(c, w)} = **${bin(v2, w)}**`], data: { w, op, a, b, c } }; }
    const expr = op === "NOT" ? `NOT ${bin(a, w)}` : `${bin(a, w)} ${op} ${bin(b, w)}`;
    return { q: `Work out **${expr}**. Give all ${w} bits.`, a: binTxt(v, w), keypad: "text", hints: [{ AND: "AND gives 1 only where both bits are 1.", OR: "OR gives 1 where at least one bit is 1.", XOR: "XOR gives 1 where the bits are different.", NOT: "NOT flips every bit." }[op], "Work one column at a time."], steps: [`${expr} = **${bin(v, w)}**`], data: { w, op, a, b } };
  },
};

/* ========================================================= recursion trace */
export const REC = {
  sumDigits: { lines: ["def f(n):", "    if n < 10:", "        return n", "    return n % 10 + f(n // 10)"], fn: (n) => (n < 10 ? n : (n % 10) + REC.sumDigits.fn(Math.floor(n / 10))), calls: (n) => (n < 10 ? 1 : 1 + REC.sumDigits.calls(Math.floor(n / 10))) },
  countDown: { lines: ["def f(n):", "    if n <= 0:", "        return 0", "    return 1 + f(n - 2)"], fn: (n) => (n <= 0 ? 0 : 1 + REC.countDown.fn(n - 2)), calls: (n) => (n <= 0 ? 1 : 1 + REC.countDown.calls(n - 2)) },
  power: { lines: ["def f(n):", "    if n == 0:", "        return 1", "    return 2 * f(n - 1)"], fn: (n) => (n === 0 ? 1 : 2 * REC.power.fn(n - 1)), calls: (n) => n + 1 },
  halve: { lines: ["def f(n):", "    if n <= 1:", "        return 0", "    return 1 + f(n // 2)"], fn: (n) => (n <= 1 ? 0 : 1 + REC.halve.fn(Math.floor(n / 2))), calls: (n) => (n <= 1 ? 1 : 1 + REC.halve.calls(Math.floor(n / 2))) },
  fib: { lines: ["def f(n):", "    if n < 2:", "        return n", "    return f(n - 1) + f(n - 2)"], fn: (n) => (n < 2 ? n : REC.fib.fn(n - 1) + REC.fib.fn(n - 2)), calls: (n) => (n < 2 ? 1 : 1 + REC.fib.calls(n - 1) + REC.fib.calls(n - 2)) },
  tri: { lines: ["def f(n):", "    if n == 1:", "        return 1", "    return n + f(n - 1)"], fn: (n) => (n === 1 ? 1 : n + REC.tri.fn(n - 1)), calls: (n) => n },
  digits: { lines: ["def f(n):", "    if n < 2:", "        return str(n)", "    return f(n // 2) + str(n % 2)"], fn: (n) => (n < 2 ? String(n) : REC.digits.fn(Math.floor(n / 2)) + String(n % 2)), calls: (n) => (n < 2 ? 1 : 1 + REC.digits.calls(Math.floor(n / 2))) },
};
G["cs.recTrace"] = {
  lesson: (p = {}) => "A **recursive** function solves a problem by calling **itself** on a smaller version of the problem. It must have a **base case** that answers straight away, or the calls would never stop.\n\nTo trace one, write the calls going **down** until you reach the base case, then fill in the return values coming back **up**. For example, if f(n) = n + f(n − 1) and f(1) = 1, then f(3) = 3 + f(2) = 3 + (2 + f(1)) = 3 + 2 + 1 = 6.\n\n" + (p.kind === "calls" ? "Counting calls: every time f is entered counts as one call, including the very first call. A function that calls itself **twice** (like the Fibonacci one) makes the number of calls grow very quickly, which is why it is slow for big n." : "% is the remainder and // is whole-number division, so 347 % 10 is 7 and 347 // 10 is 34. str(n) turns a number into text, and + joins text together."),
  gen(r, level, p = {}) {
    const calls = p.kind === "calls";
    const pool = calls ? L(level, [["tri", "power"], ["countDown", "sumDigits"], ["halve", "sumDigits", "countDown"], ["fib"], ["fib"]]) : L(level, [["tri", "power"], ["countDown", "sumDigits"], ["sumDigits", "halve"], ["digits", "sumDigits"], ["fib", "digits"]]);
    const fn = r.pick(pool);
    const arg = { tri: r.int(3, 7), power: r.int(2, 6), countDown: r.int(3, 11), sumDigits: r.int(level >= 3 ? 100 : 10, level >= 3 ? 9999 : 99), halve: r.int(5, 100), fib: calls ? r.int(level === 4 ? 3 : 6, level === 4 ? 5 : 8) : r.int(4, 8), digits: r.int(4, 40) }[fn];
    const R0 = REC[fn], v = R0.fn(arg), c = R0.calls(arg);
    const isStr = typeof v === "string";
    return {
      q: `Here is a recursive Python function:\n\n${code(R0.lines)}\n\n${calls ? `How many times is **f** called in total when you run f(${arg})? (Count the first call too.)` : `What does **f(${arg})** return?${isStr ? " (Type it without quotes.)" : ""}`}`,
      a: calls ? num(c) : isStr ? txt([v], { display: v }) : num(v), keypad: calls || !isStr ? "num" : "text",
      hints: ["Find the base case first.", calls ? "Draw the calls as a tree: each call that is not a base case makes further calls." : `Write f(${arg}) in terms of a smaller call, and keep going down to the base case.`],
      steps: [calls ? `f(${arg}) makes **${c}** calls in total.` : `Working back up from the base case, f(${arg}) = **${v}**.`],
      data: { fn, arg, calls },
    };
  },
};

/* ================================================================ merging */
export function mergeCount(a, b) { const out = []; let i = 0, j = 0, comps = 0; while (i < a.length && j < b.length) { comps++; out.push(a[i] <= b[j] ? a[i++] : b[j++]); } return { out: [...out, ...a.slice(i), ...b.slice(j)], comps }; }
export function mergeRound(arr, size) { const out = []; for (let i = 0; i < arr.length; i += 2 * size) out.push(...mergeCount(arr.slice(i, i + size), arr.slice(i + size, i + 2 * size)).out); return out; }
G["cs.merge"] = {
  lesson: (p = {}) => (p.kind === "sort"
    ? "**Merge sort** sorts by merging. Start by treating every single item as a sorted list of length 1. In **round 1**, merge neighbouring pairs into sorted lists of 2. In **round 2**, merge those into sorted lists of 4, and so on until one list is left.\n\nWith n items there are about log₂ n rounds, and each round touches every item once, so merge sort takes about **n log n** steps, much faster than bubble sort for big lists.\n\nHere the list is split into groups from the **left**: positions 0-1, 2-3, ... in round 1, then 0-3, 4-7 ... in round 2."
    : "**Merging** combines two lists that are already sorted into one sorted list. Look at the front item of each list, take the **smaller** one, and repeat. When one list runs out, copy the rest of the other list on the end.\n\nEach time you look at the two fronts and pick one, that is one **comparison**. Copying the leftovers needs no comparisons.\n\nMerging is the key step of merge sort, one of the fastest general sorting methods."),
  gen(r, level, p = {}) {
    if (p.kind === "sort") {
      const n = L(level, [4, 4, 6, 8, 8]);
      const arr = distinct(r, n, 1, 60);
      const rounds = L(level, [1, 1, 1, 2, 3]);
      if (level === 2 || level === 3) { const k = Math.ceil(Math.log2(n)), m = 2 ** r.int(2, 7); return level === 2 ? { q: `Merge sort round 1 merges neighbouring pairs. What is the list after **round 1**? Type the items separated by commas.\n\n**[${arr.join(", ")}]**`, a: listAns(mergeRound(arr, 1)), keypad: "text", hints: ["Sort each pair: positions 0-1, 2-3, ..."], steps: [`After round 1: **[${mergeRound(arr, 1).join(", ")}]**`], data: { kind: "round", arr, rounds: 1 } } : { q: `How many merge **rounds** does merge sort need to sort a list of **${m}** items (round 1 makes sorted pairs, round 2 sorted groups of 4, ...)?`, a: num(Math.log2(m)), hints: ["Each round doubles the size of the sorted groups.", "How many doublings from 1 to the whole list?"], steps: [`Group sizes 1 → 2 → 4 → ... → ${m}: **${Math.log2(m)}** rounds.`], data: { kind: "rounds", m: m, k } }; }
      let cur = arr.slice(); for (let i = 0, s = 1; i < rounds; i++, s *= 2) cur = mergeRound(cur, s);
      return { q: `Bottom-up merge sort: round 1 merges pairs, round 2 merges groups of 4, round 3 groups of 8. What is the list after **round ${rounds}**? Type the items separated by commas.\n\n**[${arr.join(", ")}]**`, a: listAns(cur), keypad: "text", hints: ["Do the rounds one at a time.", `After round 1: [${mergeRound(arr, 1).join(", ")}]`], steps: [`After round ${rounds}: **[${cur.join(", ")}]**`], data: { kind: "round", arr, rounds } };
    }
    const na = L(level, [3, 3, 4, 4, 5]), nb = L(level, [2, 3, 3, 4, 4]);
    const all = distinct(r, na + nb, 1, 60); const a = all.slice(0, na).sort((x, y) => x - y), b = all.slice(na).sort((x, y) => x - y);
    const { out, comps } = mergeCount(a, b);
    if (level <= 2) return { q: `Merge these two sorted lists into one sorted list. Type the items separated by commas.\n\n**A = [${a.join(", ")}]**\n**B = [${b.join(", ")}]**`, a: listAns(out), keypad: "text", hints: ["Compare the front of A with the front of B and take the smaller.", `The first item is ${out[0]}.`], steps: [`Merged: **[${out.join(", ")}]**`], data: { kind: "merge", a, b } };
    if (level <= 4) return { q: `How many **comparisons** does merging these two sorted lists take? (One comparison each time the two front items are compared; leftovers are copied without comparing.)\n\n**A = [${a.join(", ")}]**\n**B = [${b.join(", ")}]**`, a: num(comps), hints: ["Do the merge, counting each time you compare the two fronts.", "Stop counting when one list is empty."], steps: [`Merged: [${out.join(", ")}]`, `Comparisons: **${comps}**`], data: { kind: "comps", a, b } };
    const k = r.int(2, comps);
    const sofar = []; { let i = 0, j = 0; for (let c = 0; c < k; c++) sofar.push(a[i] <= b[j] ? a[i++] : b[j++]); }
    return { q: `Merging these two sorted lists, what does the output list contain after **${k}** comparisons? Type the items separated by commas.\n\n**A = [${a.join(", ")}]**\n**B = [${b.join(", ")}]**`, a: listAns(sofar), keypad: "text", hints: ["Each comparison moves exactly one item to the output.", `So the output has ${k} items.`], steps: [`Output so far: **[${sofar.join(", ")}]**`], data: { kind: "partial", a, b, k } };
  },
};

/* ============================================================== base any */
const BN = { 2: "binary", 8: "octal", 10: "decimal", 16: "hexadecimal" };
G["cs.baseAny"] = {
  lesson: "A **number base** says how many digits you can use and what each place is worth. In base 10 the places are 1, 10, 100...; in **base 2** (binary) they are 1, 2, 4, 8...; in **base 8** (octal) 1, 8, 64...; in **base 16** (hexadecimal) 1, 16, 256..., with A-F standing for 10-15.\n\nTo convert **to decimal**, multiply each digit by its place value and add. To convert **from decimal**, divide by the base again and again; the remainders, read from last to first, are the digits.\n\nShortcut: each octal digit is exactly 3 bits, and each hex digit is exactly 4 bits, so binary ↔ octal/hex can be done in groups.",
  gen(r, level, p = {}) {
    const pairs = p.octal ? L(level, [[[8, 10]], [[10, 8]], [[2, 8], [8, 2]], [[8, 16], [16, 8]], [[8, 16], [16, 8], [2, 16]]]) : L(level, [[[8, 10], [16, 10]], [[10, 8], [10, 16]], [[2, 8], [8, 2], [2, 16]], [[16, 8], [8, 16], [16, 2]], [[8, 16], [16, 8], [2, 8]]]);
    const [from, to] = r.pick(pairs);
    const x = r.int(L(level, [8, 20, 9, 30, 64]), L(level, [63, 255, 255, 511, 4095]));
    const show = (v, b) => v.toString(b).toUpperCase();
    const ans = show(x, to);
    return {
      q: `Convert **${show(x, from)}** from ${BN[from]} (base ${from}) to ${BN[to]} (base ${to}).`,
      a: to === 10 ? num(x) : txt([...new Set([ans, ans.toLowerCase()])], { display: ans }), keypad: to === 10 ? "num" : "text",
      hints: [from === 10 ? `Divide by ${to} repeatedly and read the remainders from the bottom up.` : `It may help to convert to decimal first: ${show(x, from)} in base ${from} = ${x}.`, (from === 2 || to === 2) && (from === 8 || to === 8 || from === 16 || to === 16) ? `Group the bits in ${from === 8 || to === 8 ? "threes" : "fours"} from the right.` : `Place values in base ${to}: ${[1, to, to * to, to ** 3].join(", ")}.`],
      steps: [`${show(x, from)} (base ${from}) = ${x} in decimal`, `${x} = **${ans}** in base ${to}`], data: { x, from, to },
    };
  },
};

/* =============================================================== growth */
G["cs.growth"] = {
  lesson: "Big-O tells us how fast the work grows. Plugging in numbers makes it real. For n = 1024: an $O(\\log n)$ algorithm takes about 10 steps (because $2^{10} = 1024$), $O(n)$ about 1024, $O(n \\log n)$ about 10,240, and $O(n^2)$ over a million.\n\nHere **log means log base 2**: $\\log_2 n$ is how many times you can halve n before reaching 1.\n\nWhen n **doubles**, $O(n)$ work doubles, $O(n^2)$ work becomes 4 times bigger, $O(n^3)$ 8 times bigger, and $O(\\log n)$ work goes up by just **one** step. $O(2^n)$ doubles every time n goes up by one, which quickly becomes impossible.",
  gen(r, level) {
    const k = r.int(3, L(level, [6, 8, 10, 10, 12])), n = 2 ** k;
    const kinds = L(level, [["n", "log"], ["n2", "log"], ["nlog", "n2"], ["exp", "nlog", "n3"], ["ratio", "ratioLog"]]);
    const kind = r.pick(kinds);
    if (kind === "ratio") { const f = r.pick(["n", "n2", "n3"]); const m = { n: 2, n2: 4, n3: 8 }[f]; const tex = { n: "n", n2: "n^2", n3: "n^3" }[f]; return { q: `An algorithm is $O(${tex})$ and takes 5 seconds when n = ${n}. About how many seconds will it take when n = ${2 * n}?`, a: num(5 * m), unit: "seconds", hints: ["Doubling n multiplies n by 2.", `What happens to $${tex}$ when n doubles?`], steps: [`$(2n)^{${f === "n" ? 1 : f === "n2" ? 2 : 3}} = ${m} \\times ${tex}$`, `5 × ${m} = **${5 * m}** seconds`], data: { kind, f } }; }
    if (kind === "ratioLog") return { q: `Binary search ($O(\\log n)$) needs at most ${k} checks for a list of ${n} items. How many checks at most for a list of ${2 * n} items?`, a: num(k + 1), hints: ["Doubling the list adds just one halving step."], steps: [`$\\log_2 ${2 * n} = ${k + 1}$`, `**${k + 1}** checks`], data: { kind, k } };
    const m3 = 2 ** Math.min(k, 6);
    const f = { n: [n, "n"], log: [k, "\\log n"], n2: [n * n, "n^2"], nlog: [n * k, "n \\log n"], n3: [m3 ** 3, "n^3"], exp: [2 ** (k + 2), "2^n"] }[kind];
    const nn = kind === "exp" ? k + 2 : kind === "n3" ? m3 : n;
    return { q: `An algorithm takes exactly $${f[1]}$ steps (log is base 2). How many steps does it take when **n = ${nn}**?`, a: num(f[0]), hints: [kind === "log" || kind === "nlog" ? `$2^{${k}} = ${n}$, so $\\log_2 ${n} = ${k}$.` : "Substitute the value of n.", "Work it out carefully."], steps: [`$${f[1]}$ with n = ${nn} gives **${f[0]}**`], data: { kind, nn } };
  },
};

/* =========================================================== linked list */
export function walkLL(nodes, head) { const by = Object.fromEntries(nodes.map((x) => [x.addr, x])); const out = []; let c = head; let g = 0; while (c !== null && g++ < 50) { out.push(by[c].val); c = by[c].next; } return out; }
G["cs.linkedList"] = {
  lesson: (p = {}) => "A **linked list** stores items in separate **nodes** that can be anywhere in memory. Each node holds a **value** and the **address of the next node**. A variable called **head** holds the address of the first node, and the last node's next is **null** (nothing).\n\nTo read the list, start at head, read that node's value, then jump to the address in its next field, and repeat until you reach null. The order in the memory table does **not** matter; only the links do.\n\n" + (p.ops ? "**Deleting** a node is just changing one link: the node before it now points to the node after it. **Inserting** after a node X: the new node points to X's old next, and X points to the new node. No items need to move, which is the big advantage over arrays." : "Finding the 5th item means following 4 links, so linked lists are slower than arrays for jumping to a position, but faster for inserting and deleting."),
  gen(r, level, p = {}) {
    const n = L(level, [4, 4, 5, 5, 6]);
    const addrs = distinct(r, n + 1, 10, 99).map((x) => x * 10), vals = distinct(r, n + 1, 1, 50);
    const order = addrs.slice(0, n);
    const nodes = order.map((addr, i) => ({ addr, val: vals[i], next: i + 1 < n ? order[i + 1] : null }));
    const head = order[0];
    const shuffled = r.shuffle(nodes.slice());
    const visual = { type: "table", head: ["address", "value", "next"], rows: shuffled.map((x) => [x.addr, x.val, x.next === null ? "null" : x.next]) };
    const list = walkLL(nodes, head);
    const kind = p.ops ? L(level, ["delete", "delete", "insert", "insert", r.pick(["delete", "insert"])]) : L(level, ["kth", "kth", "all", "len", "all"]);
    const pre = `A linked list is stored in memory like this. **head = ${head}**.`;
    if (kind === "kth") { const kk = r.int(2, n); return { q: `${pre}\n\nWhat is the **${["", "1st", "2nd", "3rd", "4th", "5th", "6th"][kk]}** value in the list?`, a: num(list[kk - 1]), visual, hints: [`Start at address ${head}.`, "Follow the next addresses one at a time."], steps: [`List: ${list.join(" → ")}`, `Item ${kk} is **${list[kk - 1]}**.`], data: { nodes, head, kind, k: kk } }; }
    if (kind === "len") { return { q: `${pre}\n\nHow many nodes are in the list?`, a: num(n), visual, hints: ["Follow the links until next is null, counting nodes."], steps: [`List: ${list.join(" → ")}`, `**${n}** nodes`], data: { nodes, head, kind } }; }
    if (kind === "all") return { q: `${pre}\n\nList the values in order from head to the end, separated by commas.`, a: listAns(list), keypad: "text", visual, hints: [`Start at address ${head}.`, `The first value is ${list[0]}.`], steps: [`**${list.join(", ")}**`], data: { nodes, head, kind } };
    if (kind === "delete") { const di = r.int(1, n - 1); const victim = list[di]; const prev = nodes[di - 1]; const after = nodes[di].next; const res = list.filter((_, i) => i !== di); return { q: `${pre}\n\nTo delete the node with value **${victim}**, the node at address ${prev.addr} has its next changed. What is its **new next** value? (Type null if it should be null.)`, a: after === null ? txt(["null"], { display: "null" }) : num(after), keypad: after === null ? "text" : "num", visual, hints: ["Find the node that points to the one being deleted.", "It must skip over it and point to the node after."], steps: [`Node ${prev.addr} now points to ${after === null ? "null" : after}.`, `New list: ${res.join(" → ")}`], data: { nodes, head, kind, di } }; }
    const ai = r.int(0, n - 1); const newAddr = addrs[n], newVal = vals[n];
    const res = [...list.slice(0, ai + 1), newVal, ...list.slice(ai + 1)];
    return { q: `${pre}\n\nA new node (address ${newAddr}, value ${newVal}) is inserted **after** the node with value ${list[ai]}. List all the values from head to the end afterwards, separated by commas.`, a: listAns(res), keypad: "text", visual, hints: [`The new node's next becomes the old next of the node with value ${list[ai]}.`, "Then that node points to the new node."], steps: [`New list: **${res.join(", ")}**`], data: { nodes, head, kind, ai, newVal } };
  },
};

/* ================================================================ entropy */
G["cs.entropy"] = {
  lesson: "Password **entropy** measures how hard a random password is to guess, in **bits**. If each character is picked at random from N possible symbols, each character adds $\\log_2 N$ bits, so a password of length L has $L \\times \\log_2 N$ bits.\n\nFor example, 16 symbols = $2^4$, so each character is worth 4 bits, and a 6-character password has 24 bits. An attacker would need up to $2^{24}$ (about 17 million) guesses.\n\nEvery extra bit **doubles** the number of guesses. That is why length matters so much: adding characters adds bits, but only if they are chosen randomly, not as a dictionary word.",
  gen(r, level) {
    if (level === 5) { const Lx = r.int(4, 8), bits = Lx * Math.log2(10); return { q: `A random PIN has **${Lx} digits** (0-9). About how many bits of entropy does it have? Give your answer to 1 decimal place. ($\\log_2 10 \\approx 3.32$)`, a: num(Math.round(bits * 10) / 10, { tol: 0.06 }), unit: "bits", hints: ["Each digit adds log₂ 10 bits."], steps: [`${Lx} × 3.32 ≈ **${(Math.round(bits * 10) / 10).toFixed(1)}** bits`], data: { kind: "pin", L: Lx } }; }
    if (level === 4) { const bits = r.int(8, 20); return { q: `A password has **${bits} bits** of entropy. In the worst case, how many guesses does an attacker need to try every possibility? (Give the exact number.)`, a: num(2 ** bits), hints: ["n bits give 2^n possibilities."], steps: [`$2^{${bits}}$ = **${2 ** bits}**`], data: { kind: "guesses", bits } }; }
    const N = r.pick(L(level, [[2], [4, 8, 16], [16, 32, 64]])), Lx = r.int(4, L(level, [12, 10, 16]));
    const b = Lx * Math.log2(N);
    return { q: `Each character of a password is chosen at random from **${N}** possible symbols. The password has **${Lx}** characters. How many bits of entropy does it have?`, a: num(b), unit: "bits", hints: [`${N} = 2^${Math.log2(N)}, so each character is worth ${Math.log2(N)} bit${N > 2 ? "s" : ""}.`], steps: [`${Lx} × log₂ ${N} = ${Lx} × ${Math.log2(N)} = **${b}** bits`], data: { kind: "bits", N, L: Lx } };
  },
};

/* ============================================================= xor cipher */
G["cs.xorCipher"] = {
  lesson: "**XOR** (exclusive or) gives 1 when two bits are different and 0 when they are the same. It has a magic property: doing XOR with the same key **twice** gives back what you started with, because (m XOR k) XOR k = m.\n\nThat makes a simple cipher: to encrypt, XOR each byte of the message with a secret key byte; to decrypt, XOR the result with the same key. If you know a plaintext byte and its ciphertext byte, XOR them together to reveal the key, which is why keys must never be reused.\n\nIn ASCII, A = 65 = 01000001. Line the bytes up and work column by column.",
  gen(r, level) {
    const w = level === 1 ? 4 : 8, m = 2 ** w - 1;
    const k = r.int(1, m);
    if (level <= 2) { const p0 = r.int(1, m); return { q: `Encrypt the plaintext **${bin(p0, w)}** by XOR with the key **${bin(k, w)}**. Give all ${w} bits.`, a: binTxt(p0 ^ k, w), keypad: "text", hints: ["XOR gives 1 where the bits differ."], steps: [`${bin(p0, w)} XOR ${bin(k, w)} = **${bin(p0 ^ k, w)}**`], data: { kind: "enc", w, p: p0, k } }; }
    if (level === 3) { const c = r.int(1, m); return { q: `A byte was encrypted with XOR and the key **${bin(k, 8)}**. The ciphertext is **${bin(c, 8)}**. What was the plaintext? Give all 8 bits.`, a: binTxt(c ^ k, 8), keypad: "text", hints: ["XOR with the same key again to decrypt."], steps: [`${bin(c, 8)} XOR ${bin(k, 8)} = **${bin(c ^ k, 8)}**`], data: { kind: "dec", w: 8, c, k } }; }
    if (level === 4) { const ch = String.fromCharCode(65 + r.int(0, 25)), pc = ch.charCodeAt(0); return { q: `The letter **${ch}** (ASCII ${pc} = ${bin(pc, 8)}) is XOR-encrypted with the key **${bin(k, 8)}**. What is the ciphertext as a **decimal** number?`, a: num(pc ^ k), hints: ["Do the XOR in binary first.", "Then convert the result to decimal."], steps: [`${bin(pc, 8)} XOR ${bin(k, 8)} = ${bin(pc ^ k, 8)}`, `= **${pc ^ k}**`], data: { kind: "letter", ch, k } }; }
    const p0 = r.int(1, m), c = p0 ^ k;
    return { q: `A spy knows that the plaintext byte **${bin(p0, 8)}** was XOR-encrypted to **${bin(c, 8)}**. What is the key? Give all 8 bits.`, a: binTxt(k, 8), keypad: "text", hints: ["plaintext XOR key = ciphertext, so key = plaintext XOR ciphertext."], steps: [`${bin(p0, 8)} XOR ${bin(c, 8)} = **${bin(k, 8)}**`], data: { kind: "key", p: p0, c } };
  },
};

/* ============================================================== partition */
export function lomuto(a0) { const a = a0.slice(), hi = a.length - 1, pv = a[hi]; let i = 0; for (let j = 0; j < hi; j++) if (a[j] < pv) { [a[i], a[j]] = [a[j], a[i]]; i++; } [a[i], a[hi]] = [a[hi], a[i]]; return { a, p: i }; }
G["cs.partition"] = {
  lesson: "**Quicksort** picks a **pivot** and **partitions** the list: smaller values to its left, bigger values to its right. The pivot is then in its final sorted place, and each side is sorted the same way.\n\nThis version (called Lomuto partition) uses the **last** item as the pivot. A marker i starts at position 0. Scan j from the start up to just before the pivot: whenever a[j] < pivot, **swap a[i] and a[j]**, then move i one place right. Finally swap the pivot with a[i].\n\nThe pivot's final position equals how many values are smaller than it (positions start at 0).",
  gen(r, level) {
    const n = L(level, [4, 5, 6, 7, 8]);
    const a = distinct(r, n, 1, 60);
    const { a: res, p } = lomuto(a);
    const lines = ["pivot = a[last]", "i = 0", "for j from 0 to last - 1:", "    if a[j] < pivot:", "        swap a[i] and a[j]", "        i = i + 1", "swap a[i] and a[last]"];
    if (level <= 2) return { q: `Quicksort partitions **[${a.join(", ")}]** using the last value (${a[n - 1]}) as the pivot. At which position (starting from 0) does the pivot end up?`, a: num(p), hints: ["Count how many values are smaller than the pivot."], steps: [`${p} values are smaller than ${a[n - 1]}, so it ends at position **${p}**.`], data: { a, ask: "pos" } };
    return { q: `Run this partition on **a = [${a.join(", ")}]**:\n\n${code(lines)}\n\nWhat is the list afterwards? Type the items separated by commas.`, a: listAns(res), keypad: "text", hints: [`The pivot is ${a[n - 1]}. Track i and swap whenever a[j] < pivot.`, `The pivot ends at position ${p}.`], steps: [`After partition: **[${res.join(", ")}]**`], data: { a, ask: "list" } };
  },
};

export const GENERATORS = G;
