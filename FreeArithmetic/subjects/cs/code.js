// CS part 2: reading code. Programs are generated as ASTs from templates with random
// values, rendered as pseudocode / Python-style / JavaScript-style, and the answer is
// computed by interpreting the AST (util.run), never by eval.
import { L, mc, num, txt, code, listAns, E, S, inc, run, render, LANG_NAME, showVal } from "./util.js";

const G = {};
const WORDS = ["planet", "garden", "rocket", "silver", "banana", "pencil", "window", "button", "dragon", "tablet", "orange", "puzzle", "castle", "monkey", "laptop", "canvas", "cookie", "spider"];
const v = E.v, n = E.n;
const ic = (s) => s.replace(/`([^`]+)`/g, "“$1”");

/* ---------------------------------------------------------- templates */
const T = {};
T.vars = (r, level) => {
  const names = r.pick([["x", "y", "z"], ["a", "b", "c"], ["score", "bonus", "total"], ["n", "m", "k"], ["apples", "pears", "fruit"]]);
  const ops = L(level, [["+"], ["+", "-"], ["+", "-", "*"], ["+", "-", "*", "//", "%"], ["+", "-", "*", "//", "%"]]);
  const k = L(level, [1, 2, 3, 3, 4]);
  for (let t = 0; t < 100; t++) {
    const prog = [S.set(names[0], n(r.int(1, L(level, [9, 12, 15, 20, 25]))))];
    const defined = [names[0]];
    if (level >= 2) { prog.push(S.set(names[1], n(r.int(1, 10)))); defined.push(names[1]); }
    for (let i = 0; i < k; i++) {
      const o = r.pick(ops);
      const a = r.pick(defined);
      const bExpr = o === "//" || o === "%" ? n(r.int(2, 5)) : r.chance(0.5) && defined.length > 1 ? v(r.pick(defined.filter((d) => d !== a))) : n(r.int(1, o === "*" ? 4 : 9));
      const tgt = i === k - 1 && level >= 3 && !defined.includes(names[2]) ? names[2] : r.pick(defined);
      prog.push(S.set(tgt, E.op(o, v(a), bExpr)));
      if (!defined.includes(tgt)) defined.push(tgt);
    }
    const last = prog[prog.length - 1].n;
    prog.push(S.print(v(last)));
    if (ok(prog, (o) => o.length === 1 && o[0] >= 0 && o[0] <= 400)) return prog;
  }
  return [S.set("x", n(3)), S.set("x", E.op("+", v("x"), n(4))), S.print(v("x"))];
};
T.ifs = (r, level) => {
  for (let t = 0; t < 100; t++) {
    let prog;
    if (level === 1) {
      const [w1, w2] = r.pick([["yes", "no"], ["hot", "cold"], ["win", "lose"], ["big", "small"], ["go", "stop"]]);
      const T0 = r.int(3, 15), x = r.chance(0.25) ? T0 : r.int(0, 20), op = r.pick([">", "<", ">="]);
      prog = [S.set("x", n(x)), S.if(E.op(op, v("x"), n(T0)), [S.print(E.s(w1))], [S.print(E.s(w2))])];
    } else if (level === 2) {
      const x = r.int(1, 30), y = r.int(1, 30);
      prog = [S.set("x", n(x)), S.set("y", n(y)), S.set("d", n(0)), S.if(E.op(">", v("x"), v("y")), [S.set("d", E.op("-", v("x"), v("y")))], [S.set("d", E.op("-", v("y"), v("x")))]), S.print(v("d"))];
    } else if (level === 3) {
      const a = r.int(80, 92), b = a - r.int(10, 20), s = r.int(b - 15, a + 8);
      prog = [S.set("score", n(s)), S.set("grade", E.s("")), S.if(E.op(">=", v("score"), n(a)), [S.set("grade", E.s("A"))], [S.if(E.op(">=", v("score"), n(b)), [S.set("grade", E.s("B"))], [S.set("grade", E.s("C"))])]), S.print(v("grade"))];
    } else if (level === 4) {
      const x = r.int(1, 20), y = r.int(1, 20), a = r.int(4, 16), b = r.int(4, 16);
      const c1 = E.op(r.pick(["and", "or"]), E.op(">", v("x"), n(a)), E.op("<", v("y"), n(b)));
      prog = [S.set("x", n(x)), S.set("y", n(y)), S.set("r", n(0)), S.if(c1, [S.set("r", E.op("+", v("x"), v("y")))], [S.set("r", E.op("-", v("x"), v("y")))]), S.print(v("r"))];
    } else {
      const k = r.int(2, 40), d1 = r.pick([2, 3, 4]), d2 = r.pick([3, 5]);
      prog = [S.set("n", n(k)), S.if(E.op("==", E.op("%", v("n"), n(d1)), n(0)), [S.if(E.op("==", E.op("%", v("n"), n(d2)), n(0)), [S.print(E.s("both"))], [S.print(E.s("first"))])], [S.if(E.op("==", E.op("%", v("n"), n(d2)), n(0)), [S.print(E.s("second"))], [S.print(E.s("neither"))])])];
    }
    if (ok(prog, (o) => o.length === 1 && (typeof o[0] === "string" || o[0] >= 0))) return prog;
  }
  return [S.set("x", n(5)), S.if(E.op(">", v("x"), n(3)), [S.print(E.s("yes"))], [S.print(E.s("no"))])];
};
T.loop = (r, level) => {
  for (let t = 0; t < 100; t++) {
    let prog;
    if (level === 1) { const k = r.int(3, 6), c = r.int(2, 5); prog = [S.set("total", n(0)), S.for("i", 0, k, 1, [inc("total", c)]), S.print(v("total"))]; }
    else if (level === 2) { const k = r.int(4, 8); prog = [S.set("total", n(0)), S.for("i", 1, k + 1, 1, [S.set("total", E.op("+", v("total"), v("i")))]), S.print(v("total"))]; }
    else if (level === 3) { const a = r.int(0, 5), s = r.int(2, 4), b = a + s * r.int(3, 5) + r.int(0, 1); prog = [S.set("total", n(0)), S.for("i", a, b, s, [S.set("total", E.op("+", v("total"), v("i")))]), S.print(v("total"))]; }
    else if (level === 4) { const k = r.int(8, 16), d = r.int(2, 4); prog = [S.set("count", n(0)), S.for("i", 1, k, 1, [S.if(E.op("==", E.op("%", v("i"), n(d)), n(0)), [inc("count")])]), S.print(v("count"))]; }
    else { const k = r.int(3, 5), m = r.int(2, 3); prog = [S.set("a", n(1)), S.set("b", n(0)), S.for("i", 0, k, 1, [S.set("a", E.op("*", v("a"), n(m))), S.set("b", E.op("+", v("b"), v("a")))]), S.print(v("b"))]; }
    if (ok(prog, (o) => o.length === 1 && o[0] >= 0 && o[0] < 2000)) return prog;
  }
};
T.printloop = (r, level) => {
  let prog;
  if (level === 1) { const a = r.int(0, 3); prog = [S.for("i", a, a + r.int(3, 4), 1, [S.print(v("i"))])]; }
  else if (level === 2) { const a = r.int(1, 4), k = r.int(2, 5); prog = [S.for("i", a, a + r.int(3, 4), 1, [S.print(E.op("*", v("i"), n(k)))])]; }
  else if (level === 3) { const a = r.int(8, 15), s = r.pick([-2, -3]); prog = [S.for("i", a, a + s * r.int(3, 4) - (s < 0 ? -1 : 1) * 0, s, [S.print(v("i"))])]; }
  else if (level === 4) { const k = r.int(7, 11), d = r.pick([2, 3]); prog = [S.for("i", 1, k, 1, [S.if(E.op("==", E.op("%", v("i"), n(d)), n(0)), [S.print(v("i"))])])]; }
  else { const x = r.int(1, 3), N = r.int(20, 60), c = r.int(0, 2); prog = [S.set("x", n(x)), S.while(E.op("<", v("x"), n(N)), [S.print(v("x")), S.set("x", E.op("+", E.op("*", v("x"), n(2)), n(c)))])]; }
  return prog;
};
T.whiles = (r, level) => {
  for (let t = 0; t < 100; t++) {
    let prog;
    if (level === 1) { const s = r.int(2, 5), N = r.int(8, 25); prog = [S.set("x", n(0)), S.while(E.op("<", v("x"), n(N)), [inc("x", s)]), S.print(v("x"))]; }
    else if (level === 2) { const N = r.int(10, 30), s = r.int(2, 6); prog = [S.set("n", n(N)), S.set("count", n(0)), S.while(E.op(">", v("n"), n(0)), [S.set("n", E.op("-", v("n"), n(s))), inc("count")]), S.print(v("count"))]; }
    else if (level === 3) { const N = r.int(20, 300); prog = [S.set("x", n(1)), S.set("steps", n(0)), S.while(E.op("<", v("x"), n(N)), [S.set("x", E.op("*", v("x"), n(2))), inc("steps")]), S.print(r.chance(0.5) ? v("x") : v("steps"))]; }
    else if (level === 4) { const N = r.int(20, 200); prog = [S.set("n", n(N)), S.set("c", n(0)), S.while(E.op(">", v("n"), n(1)), [S.set("n", E.op("//", v("n"), n(2))), inc("c")]), S.print(v("c"))]; }
    else { const N = r.int(3, 30); prog = [S.set("n", n(N)), S.set("steps", n(0)), S.while(E.op("!=", v("n"), n(1)), [S.if(E.op("==", E.op("%", v("n"), n(2)), n(0)), [S.set("n", E.op("//", v("n"), n(2)))], [S.set("n", E.op("+", E.op("*", n(3), v("n")), n(1)))]), inc("steps")]), S.print(v("steps"))]; }
    if (ok(prog, (o) => o.length === 1 && o[0] >= 0 && o[0] <= 600, 3000)) return prog;
  }
};
T.nested = (r, level) => {
  const a = r.int(2, 4), b = r.int(2, 5);
  if (level <= 2) return [S.set("count", n(0)), S.for("i", 0, a, 1, [S.for("j", 0, b + (level - 1), 1, [inc("count")])]), S.print(v("count"))];
  if (level === 3) return [S.set("total", n(0)), S.for("i", 1, a + 1, 1, [S.for("j", 1, b + 1, 1, [S.set("total", E.op("+", v("total"), E.op("*", v("i"), v("j"))))])]), S.print(v("total"))];
  if (level === 4) return [S.set("count", n(0)), S.for("i", 0, a + 2, 1, [S.for("j", 0, v("i"), 1, [inc("count")])]), S.print(v("count"))];
  return [S.set("count", n(0)), S.for("i", 0, a + 1, 1, [S.for("j", 0, b + 1, 1, [S.if(E.op("==", E.op("%", E.op("+", v("i"), v("j")), n(2)), n(0)), [inc("count")])])]), S.print(v("count"))];
};
T.func = (r, level) => {
  if (level === 1) { const k = r.int(2, 30), m = r.int(2, 5); return [S.def("times", ["n"], [S.ret(E.op("*", v("n"), n(m)))]), S.print(E.call("times", n(k)))]; }
  if (level === 2) { const a = r.int(2, 12), b = r.int(2, 12); return [S.def("area", ["w", "h"], [S.ret(E.op("*", v("w"), v("h")))]), S.print(E.call("area", n(a), n(b)))]; }
  if (level === 3) { const a = r.int(2, 3), b = r.int(1, 5), c = r.int(1, 4); return [S.def("f", ["x"], [S.ret(E.op("+", E.op("*", v("x"), n(a)), n(b)))]), S.print(E.call("f", E.call("f", n(c))))]; }
  if (level === 4) {
    const xs = [r.int(1, 30), r.int(1, 30), r.int(1, 30), r.int(1, 30)];
    return [S.def("big", ["a", "b"], [S.if(E.op(">", v("a"), v("b")), [S.ret(v("a"))]), S.ret(v("b"))]), S.print(E.op("+", E.call("big", n(xs[0]), n(xs[1])), E.call("big", n(xs[2]), n(xs[3]))))];
  }
  const a = r.int(5, 9), b = r.int(2, 4);
  return [S.def("sum_to", ["n"], [S.set("t", n(0)), S.for("i", 1, E.op("+", v("n"), n(1)), 1, [S.set("t", E.op("+", v("t"), v("i")))]), S.ret(v("t"))]), S.print(E.op("-", E.call("sum_to", n(a)), E.call("sum_to", n(b))))];
};
T.list = (r, level, lang) => {
  const k = L(level, [4, 5, 5, 6, 6]);
  const xs = Array.from({ length: k }, () => r.int(1, 30));
  const base = [S.set("nums", E.list(xs.map(n)))];
  const last = (a) => (lang === "py" && r.chance(0.5) ? E.idx(a, n(-1)) : E.idx(a, E.op("-", E.len(a), n(1))));
  if (level === 1) return [...base, S.print(E.idx(v("nums"), n(r.int(0, k - 1))))];
  if (level === 2) return r.chance(0.5) ? [...base, S.push("nums", n(r.int(1, 30))), S.print(E.len(v("nums")))] : [...base, S.push("nums", n(r.int(1, 30))), S.print(last(v("nums")))];
  if (level === 3) { const i = r.int(0, k - 1), j = r.int(0, k - 1); return [...base, S.seti("nums", n(i), E.op("+", E.idx(v("nums"), n(i)), E.idx(v("nums"), n(j)))), S.print(E.idx(v("nums"), n(i)))]; }
  if (level === 4) {
    if (r.chance(0.5)) { if (xs[0] === Math.max(...xs)) xs.reverse(); return [S.set("nums", E.list(xs.map(n))), S.set("big", E.idx(v("nums"), n(0))), S.forin("x", v("nums"), [S.if(E.op(">", v("x"), v("big")), [S.set("big", v("x"))])]), S.print(v("big"))]; }
    const t = r.int(8, 20); return [...base, S.set("count", n(0)), S.forin("x", v("nums"), [S.if(E.op(">", v("x"), n(t)), [inc("count")])]), S.print(v("count"))];
  }
  return [...base, S.set("out", E.list([])), S.forin("x", v("nums"), [S.if(E.op("==", E.op("%", v("x"), n(2)), n(0)), [S.push("out", E.op("*", v("x"), n(2)))])]), S.print(r.chance(0.5) ? E.len(v("out")) : E.len(v("nums")) ), S.print(E.op("-", E.len(v("nums")), E.len(v("out"))))];
};
T.string = (r, level) => {
  const w = r.pick(WORDS), k = w.length;
  const base = [S.set("word", E.s(w))];
  if (level === 1) return [...base, S.print(E.idx(v("word"), n(r.int(0, k - 1))))];
  if (level === 2) return r.chance(0.5) ? [...base, S.print(E.len(v("word")))] : [...base, S.set("w2", E.op("+", v("word"), E.s("s"))), S.print(E.len(v("w2")))];
  if (level === 3) { const i = r.int(0, k - 3), j = r.int(i + 2, Math.min(k, i + 4)); return [...base, S.print(E.slice(v("word"), n(i), n(j)))]; }
  if (level === 4) { const ch = r.pick(w.split("")); return [...base, S.set("c", n(0)), S.forin("ch", v("word"), [S.if(E.op("==", v("ch"), E.s(ch)), [inc("c")])]), S.print(v("c"))]; }
  return r.chance(0.5) ? [...base, S.set("out", E.s("")), S.forin("ch", v("word"), [S.set("out", E.op("+", v("ch"), v("out")))]), S.print(v("out"))]
    : [...base, S.print(E.up(E.slice(v("word"), n(r.int(0, 2)), n(r.int(3, k)))))];
};
T.recursion = (r, level) => {
  if (level <= 2) { const k = r.int(3, L(level, [5, 8])); return [S.def("f", ["n"], [S.if(E.op("==", v("n"), n(0)), [S.ret(n(0))]), S.ret(E.op("+", v("n"), E.call("f", E.op("-", v("n"), n(1)))))]), S.print(E.call("f", n(k)))]; }
  if (level === 3) { const k = r.int(3, 6); return [S.def("fact", ["n"], [S.if(E.op("<=", v("n"), n(1)), [S.ret(n(1))]), S.ret(E.op("*", v("n"), E.call("fact", E.op("-", v("n"), n(1)))))]), S.print(E.call("fact", n(k)))]; }
  if (level === 4) { const b = r.int(2, 4), e = r.int(2, 5); return [S.def("power", ["b", "e"], [S.if(E.op("==", v("e"), n(0)), [S.ret(n(1))]), S.ret(E.op("*", v("b"), E.call("power", v("b"), E.op("-", v("e"), n(1)))))]), S.print(E.call("power", n(b), n(e)))]; }
  const k = r.int(4, 9); return [S.def("fib", ["n"], [S.if(E.op("<", v("n"), n(2)), [S.ret(v("n"))]), S.ret(E.op("+", E.call("fib", E.op("-", v("n"), n(1))), E.call("fib", E.op("-", v("n"), n(2)))))]), S.print(E.call("fib", n(k)))];
};
T.bool = (r, level) => {
  const x = r.int(1, 20), y = r.int(1, 20), a = r.int(2, 18), b = r.int(2, 18);
  const cmp = () => E.op(r.pick([">", "<", ">=", "<=", "==", "!="]), v(r.pick(["x", "y"])), n(r.pick([a, b, x, y])));
  let e;
  if (level === 1) e = cmp();
  else if (level === 2) e = E.op("and", cmp(), cmp());
  else if (level === 3) e = E.op(r.pick(["and", "or"]), cmp(), cmp());
  else if (level === 4) e = E.op(r.pick(["and", "or"]), E.not(cmp()), cmp());
  else e = E.op("or", E.op("and", cmp(), cmp()), E.not(E.op("or", cmp(), cmp())));
  return [S.set("x", n(x)), S.set("y", n(y)), S.print(e)];
};

function ok(prog, test, limit = 2000) {
  try { const { out } = run(prog, limit); return out.length > 0 && test(out); } catch { return false; }
}

const KIND_INFO = {
  vars: ["A **variable** is a named box that holds a value. `x = 5` (or *set x to 5*) puts 5 in the box called x.", "When a variable gets a new value, the old value is **thrown away**. `x = x + 2` means: work out x + 2 using the old x, then store the answer back in x.", "To trace a program, keep a little table of every variable and update it line by line, top to bottom."],
  ifs: ["An **if statement** runs some lines only when its condition is true. **else** gives the lines to run when it is false.", "With **elif** / **else if**, the conditions are checked from the top, and only the **first** true branch runs, even if later ones are true too.", "**and** needs both sides true; **or** needs at least one side true. `%` gives the remainder after dividing: 14 % 4 is 2."],
  loop: ["A **for loop** repeats its indented lines once for each value of the loop variable.", "In Python-style code, `range(a, b)` counts from a up to **but not including** b; `range(a, b, s)` counts in steps of s. `range(5)` means 0, 1, 2, 3, 4. In pseudocode, *for i from 1 to 4* includes both ends.", "An **accumulator** such as `total` starts at 0 and has something added each time round. Track it in a table, one row per pass."],
  printloop: ["When a **print** is inside a loop, it runs every time round, so the program prints several lines.", "List the value of the loop variable on each pass, then work out what is printed for that pass.", "A negative step counts **down**: range(10, 4, -2) gives 10, 8, 6 (it stops before reaching 4)."],
  whiles: ["A **while loop** keeps repeating as long as its condition is true. It checks the condition **before** each pass.", "Something inside the loop must change, or the loop would never stop. Trace each pass in a table and check the condition again after each one.", "`//` is whole-number division: 17 // 2 is 8 (the remainder is dropped)."],
  nested: ["A loop **inside** another loop is called a **nested loop**. For each single pass of the outer loop, the inner loop runs all the way through.", "If the outer loop runs a times and the inner loop runs b times, the innermost line runs $a \\times b$ times.", "When the inner range depends on the outer variable (like range(i)), add up the inner counts pass by pass instead."],
  func: ["A **function** is a named, reusable chunk of code. The names in brackets in its definition are **parameters**; the values you pass in are **arguments**.", "When the function reaches **return**, it stops and hands that value back to the place where it was called.", "For a call inside a call, like f(f(2)), work from the inside out."],
  list: ["A **list** (or array) holds several values in order. Positions are numbered from **0**: in [7, 3, 9], item 0 is 7 and item 2 is 9.", "`len(nums)` / `nums.length` is how many items there are. Adding an item with append / push puts it on the end. In Python, nums[-1] is the last item.", "A `for x in nums` loop visits each item in turn, so you can count, add up or find the biggest value."],
  string: ["A **string** is text, a list of characters. Like lists, positions start at **0**: in \"rocket\", character 0 is r and character 3 is k.", "A **slice** word[a:b] (or word.slice(a, b)) takes characters from position a up to **but not including** b.", "Adding strings joins them together. `ch + out` puts the new character in front, which builds the word backwards."],
  recursion: ["A **recursive** function calls itself on a smaller input. It needs a **base case** that returns an answer straight away, or it would never stop.", "To trace it, write the calls going down until you hit the base case, then fill in the answers coming back up.", "For example f(3) = 3 + f(2) = 3 + 2 + f(1) = 3 + 2 + 1 + f(0) = 6."],
  bool: ["A **Boolean** value is either true or false. Comparisons like x > 5 produce Booleans.", "**and** is true only when both sides are true. **or** is true when at least one side is true. **not** flips true and false.", "Work out each comparison first, then combine them, doing brackets first, then not, then and, then or."],
};

G["cs.program"] = {
  lesson: (p = {}) => `${ic((KIND_INFO[p.kind] || KIND_INFO.vars).join("\n\n"))}\n\nThe code here is ${LANG_NAME[p.lang || "py"]}. It is never run by the app: you trace it in your head, like a computer would.`,
  gen(r, level, p = {}) {
    const lang = p.lang || "py", kind = p.kind || "vars";
    const prog = T[kind](r, level, lang);
    const trace = [];
    const { out } = run(prog, 5000, trace);
    const lines = render(prog, lang);
    let a, ask;
    if (out.length > 1) { a = listAns(out); ask = "What does it print? Type the outputs in order, separated by commas."; }
    else {
      const o = out[0];
      if (typeof o === "number") a = num(o);
      else if (typeof o === "boolean") a = txt([showVal(o, lang), String(o)]);
      else a = txt([o], { display: `"${o}"` });
      ask = typeof o === "string" ? "What does it print? (Type just the text, without quotes.)" : "What does it print?";
    }
    const quiet = trace.filter((t) => !t.startsWith("print") && !t.includes(" returns ")).slice(0, 4).filter((t, i, arr) => !(out.length === 1 && i === arr.length - 1 && t.endsWith(" = " + JSON.stringify(out[0]))));
    const rets = [...new Set(trace.filter((t) => t.includes(" returns ")))];
    const shown = trace.length > 14 ? [...trace.slice(0, 6), "…", ...trace.slice(-6)] : trace;
    return {
      q: `Here is a ${LANG_NAME[lang]} program:\n\n${code(lines)}\n\n${ask}`,
      a,
      hints: [ic(KIND_INFO[kind][0]), `Trace it line by line. The first thing that happens: ${quiet[0] || "the function is defined"}.`, ...(quiet.length > 3 ? [`Keep going: ${quiet.slice(1, 3).join(", then ")}…`] : [])],
      steps: [`Trace: ${shown.join("; ")}.`, ...(rets.length ? [`Return values: ${rets.slice(-8).join("; ")}.`] : []), `Output: **${out.map((o) => showVal(o, lang)).join(", ")}**.`],
      data: { lang, kind, prog, out },
      keypad: typeof out[0] === "number" && out.length === 1 ? "num" : "text",
    };
  },
};

/* ------------------------------------------------------------ debugging */
const GOALS = {
  sum: (r) => { const k = r.int(4, 9); return { goal: `add up the numbers from 1 to ${k} and print the total`, expect: [k * (k + 1) / 2], good: [S.set("total", n(0)), S.for("i", 1, k + 1, 1, [S.set("total", E.op("+", v("total"), v("i")))]), S.print(v("total"))], muts: [(p) => { p[1].b = k; }, (p) => { p[1].body[0] = S.set("total", E.op("+", v("total"), n(1))); }, (p) => { p[0] = S.set("total", n(1)); }, (p) => { p[2] = S.print(v("i")); }], k }; },
  count: (r) => { const k = r.int(4, 7); return { goal: `print a countdown from ${k} to 1`, expect: Array.from({ length: k }, (_, i) => k - i), good: [S.for("i", k, 0, -1, [S.print(v("i"))])], muts: [(p) => { p[0].b = 1; }, (p) => { p[0].body[0] = S.print(E.op("-", v("i"), n(1))); }, (p) => { p[0].a = k - 1; }], k }; },
  evens: (r) => { const k = r.int(4, 6); return { goal: `print the even numbers from 2 to ${2 * k}`, expect: Array.from({ length: k }, (_, i) => 2 * (i + 1)), good: [S.for("i", 2, 2 * k + 1, 2, [S.print(v("i"))])], muts: [(p) => { p[0].a = 1; }, (p) => { p[0].b = 2 * k; }, (p) => { p[0].s = 1; }], k }; },
  product: (r) => { const k = r.int(3, 6); let f = 1; for (let i = 2; i <= k; i++) f *= i; return { goal: `multiply the numbers 1 to ${k} together and print the result`, expect: [f], good: [S.set("p", n(1)), S.for("i", 1, k + 1, 1, [S.set("p", E.op("*", v("p"), v("i")))]), S.print(v("p"))], muts: [(p) => { p[0] = S.set("p", n(0)); }, (p) => { p[1].body[0] = S.set("p", E.op("+", v("p"), v("i"))); }, (p) => { p[1].b = k; }], k }; },
  max: (r) => { let xs; do { xs = Array.from({ length: 5 }, () => r.int(1, 40)); } while (new Set(xs).size < 5 || xs[0] === Math.max(...xs) || xs[0] === Math.min(...xs)); return { goal: `print the biggest number in the list`, expect: [Math.max(...xs)], good: [S.set("nums", E.list(xs.map(n))), S.set("big", E.idx(v("nums"), n(0))), S.forin("x", v("nums"), [S.if(E.op(">", v("x"), v("big")), [S.set("big", v("x"))])]), S.print(v("big"))], muts: [(p) => { p[2].body[0].c = E.op("<", v("x"), v("big")); }, (p) => { p[3] = S.print(v("x")); }], xs }; },
  area: (r) => { const a = r.int(3, 12), b = r.int(3, 12); return { goal: `print the area of a ${a} by ${b} rectangle`, expect: [a * b], good: [S.def("area", ["w", "h"], [S.ret(E.op("*", v("w"), v("h")))]), S.print(E.call("area", n(a), n(b)))], muts: [(p) => { p[0].body[0] = S.ret(E.op("+", v("w"), v("h"))); }, (p) => { p[1] = S.print(E.call("area", n(a), n(a))); }], a, b }; },
};
const clone = (x) => JSON.parse(JSON.stringify(x));
G["cs.debugCode"] = {
  lesson: "A **bug** is a mistake that makes a program do the wrong thing. Common bugs are an **off-by-one** error (a loop that stops one too early or starts one too late), the wrong operator (+ instead of ×), or a variable that starts with the wrong value.\n\nTo debug, compare what the program **should** do with what it **actually** does. Then trace the code and find the first line where things go differently from your plan.\n\nTesting with small examples you can check by hand is the fastest way to catch bugs.",
  gen(r, level, p = {}) {
    const lang = p.lang || "py";
    const names = L(level, [["sum", "count", "evens"], ["sum", "count", "evens", "area"], ["sum", "product", "evens", "area"], ["product", "max", "count", "area"], ["max", "product", "sum", "evens"]]);
    for (let t = 0; t < 40; t++) {
      const name = r.pick(names);
      const g = GOALS[name](r);
      const mi = r.int(0, g.muts.length - 1);
      const bad = clone(g.good); g.muts[mi](bad);
      let outBad;
      try { outBad = run(bad, 3000).out; } catch { continue; }
      if (JSON.stringify(outBad) === JSON.stringify(g.expect)) continue;
      const lg = render(g.good, lang), lb = render(bad, lang);
      if (lg.length !== lb.length) continue;
      const diff = lg.map((l, i) => (l !== lb[i] ? i : -1)).filter((i) => i >= 0);
      if (diff.length !== 1) continue;
      const bugLine = diff[0] + 1;
      const allLines = lb.map((_, i) => i + 1);
      const wrongs = allLines.filter((x) => x !== bugLine);
      const shown = lb.map((l, i) => `${String(i + 1).padStart(2)}| ${l}`);
      return mc(r, {
        q: `This program should **${g.goal}**.\n\n${code(shown)}\n\nIt should print ${g.expect.join(", ")}, but it prints ${outBad.length ? outBad.join(", ") : "nothing"}. Which line has the bug?`,
        correct: bugLine, wrongs, n: Math.min(4, allLines.length), label: (k) => `Line ${k}`,
        hints: ["Run the program in your head with the numbers given. Where does it first go wrong?", name === "sum" || name === "count" || name === "evens" ? "Check the start, the end and the step of the loop carefully." : "Check each operator and starting value."],
        steps: [`Line ${bugLine} should be: “${lg[bugLine - 1].trim()}”`, `With that fix the program prints ${g.expect.join(", ")}.`, `The bug is on **line ${bugLine}**.`],
        data: { lang, name, good: g.good, bad, expect: g.expect, outBad, lines: lb, goodLines: lg, bugLine },
      });
    }
    throw new Error("debugCode");
  },
};

/* ------------------------------------------------------------ data types */
const TYPES = ["int", "float", "str", "bool", "list"];
const TNAME = { int: "integer (int)", float: "decimal number (float)", str: "string (str)", bool: "Boolean (bool)", list: "list" };
G["cs.dataType"] = {
  lesson: "Every value in a program has a **data type**, which tells the computer what kind of thing it is and what you can do with it.\n\n**int**: a whole number such as 42 or -7. **float**: a number with a decimal point such as 3.5 or 2.0. **str** (string): text inside quotes, such as \"hello\" or even \"42\". **bool** (Boolean): True or False. **list**: several values in square brackets, such as [1, 2, 3].\n\nWatch the quotes! \"7\" is a string, not a number, so \"7\" + \"7\" gives \"77\".",
  gen(r, level) {
    const pool = L(level, [["int", "str", "bool"], ["int", "str", "bool", "float"], TYPES, TYPES, TYPES]);
    const t = r.pick(pool);
    const tricky = level >= 4 && r.chance(0.6);
    let lit;
    if (t === "int") lit = String(tricky ? -r.int(1, 99) : r.int(0, 500));
    else if (t === "float") lit = tricky ? `${r.int(1, 9)}.0` : `${r.int(0, 99)}.${r.int(1, 9)}`;
    else if (t === "str") lit = tricky ? `"${r.pick([String(r.int(1, 99)), "True", "3.5", "[1, 2]", "False"])}"` : `"${r.pick(["hello", "cat", "Level 2", "blue", "pizza", "Sam"])}"`;
    else if (t === "bool") lit = r.pick(["True", "False"]);
    else lit = tricky ? r.pick(["[]", `["${r.int(1, 9)}"]`, `[True, False]`]) : `[${r.int(1, 9)}, ${r.int(1, 9)}, ${r.int(1, 9)}]`;
    const why = { int: "it is a whole number with no quotes and no decimal point", float: "it has a decimal point", str: "it is inside quotes, so it is text", bool: "True and False (no quotes) are the two Boolean values", list: "it is inside square brackets" }[t];
    return mc(r, {
      q: `In Python, what is the data type of this value?\n\n${code([`value = ${lit}`])}`,
      correct: t, wrongs: pool.concat(TYPES), n: Math.min(4, Math.max(3, pool.length)), label: (x) => TNAME[x],
      hints: ["Look for quotes, a decimal point or square brackets first.", tricky ? "Quotes win: anything inside quotes is text, even if it looks like a number." : "Whole numbers without quotes are integers."],
      steps: [`“${lit}” is a **${TNAME[t]}** because ${why}.`],
      data: { lit, t },
    });
  },
};

/* ---------------------------------------------------------------- big-O */
const BIGO = {
  const: { o: "1", lines: (nn) => [`x = n * 2`, `y = x + ${nn}`, `print(y)`] },
  single: { o: "n", lines: () => [`total = 0`, `for i in range(n):`, `    total = total + i`, `print(total)`] },
  twoSeq: { o: "n", lines: () => [`for i in range(n):`, `    print(i)`, `for j in range(n):`, `    print(j)`] },
  innerConst: { o: "n", lines: (nn) => [`for i in range(n):`, `    for j in range(${nn}):`, `        print(i, j)`] },
  nested: { o: "n^2", lines: () => [`for i in range(n):`, `    for j in range(n):`, `        print(i, j)`] },
  triangle: { o: "n^2", lines: () => [`for i in range(n):`, `    for j in range(i):`, `        print(i, j)`] },
  halve: { o: "\\log n", lines: () => [`i = n`, `while i > 1:`, `    i = i // 2`, `    print(i)`] },
  double: { o: "\\log n", lines: () => [`i = 1`, `while i < n:`, `    i = i * 2`] },
  nlogn: { o: "n \\log n", lines: () => [`for i in range(n):`, `    j = n`, `    while j > 1:`, `        j = j // 2`] },
  triple: { o: "n^3", lines: () => [`for i in range(n):`, `    for j in range(n):`, `        for k in range(n):`, `            print(i + j + k)`] },
  fib: { o: "2^n", lines: () => [`def f(n):`, `    if n < 2:`, `        return n`, `    return f(n - 1) + f(n - 2)`] },
};
const BIGO_ALL = ["1", "\\log n", "n", "n \\log n", "n^2", "n^3", "2^n"];
G["cs.bigO"] = {
  lesson: "**Big-O notation** describes how the work an algorithm does grows as the input size $n$ grows. We ignore constant factors and keep only the fastest-growing part.\n\n$O(1)$: the same amount of work whatever $n$ is. $O(n)$: one loop over the input. $O(n^2)$: a loop inside a loop. $O(\\log n)$: the problem is halved (or a counter doubled) each step, like binary search. $O(n \\log n)$: a halving loop inside a loop over $n$, typical of good sorting algorithms.\n\nTwo loops **one after the other** add up ($n + n = 2n$), which is still $O(n)$. Loops **inside** each other multiply.",
  gen(r, level) {
    const keys = L(level, [["const", "single", "nested"], ["const", "single", "nested", "twoSeq"], ["single", "nested", "halve", "twoSeq", "innerConst"], ["nested", "triangle", "halve", "double", "nlogn", "innerConst"], ["triangle", "nlogn", "triple", "fib", "double", "innerConst"]]);
    const k = r.pick(keys), s = BIGO[k], nn = r.int(3, 10);
    return mc(r, {
      q: `What is the time complexity (big-O) of this code, where $n$ is the input size?\n\n${code(s.lines(nn))}`,
      correct: s.o, wrongs: BIGO_ALL, n: 4, label: (o) => `$O(${o})$`,
      hints: ["Count the loops, and notice whether they are one after another or one inside another.", { const: "Is there any loop at all?", single: "One loop that runs n times.", twoSeq: "The loops are one after the other, so their work adds.", innerConst: "The inner loop runs a fixed number of times, not n times.", nested: "A loop over n inside a loop over n.", triangle: "The inner loop runs 0, 1, 2, ... n-1 times: about half of n².", halve: "How many times can you halve n before reaching 1?", double: "How many doublings until i reaches n?", nlogn: "The outer loop runs n times; the inner loop halves j each time.", triple: "Three loops over n, each inside the last.", fib: "Each call makes two more calls." }[k]],
      steps: [{ const: "There are no loops, so the work does not depend on n.", single: "The loop body runs n times.", twoSeq: "n + n = 2n steps; constants are dropped.", innerConst: `n × ${nn} steps; the constant ${nn} is dropped.`, nested: "n × n = n² steps.", triangle: "0 + 1 + ... + (n − 1) = n(n − 1)/2 steps, which grows like n².", halve: "i is halved each pass, so there are about log₂ n passes.", double: "i doubles each pass, so there are about log₂ n passes.", nlogn: "n outer passes × about log₂ n inner passes.", triple: "n × n × n = n³ steps.", fib: "The number of calls roughly doubles each time n goes up by 1." }[k], `So the complexity is $O(${s.o})$.`],
      data: { k, nn },
    });
  },
};

export const GENERATORS = G;
export const _T = T;
