import test from "node:test";
import assert from "node:assert/strict";
import {
  parseBool, boolVars, evalBool, truthTable, simplify, formatSOP, rc, rl, lc, reactanceC, reactanceL, chargeV, decay, idealGas, combinedGas,
  parseFormula, balance, splitEquation, phFrom, weakAcidPH, dilution, projectile, trajectory, thinLens, powerDb, ampDb, addLevels, levelAtDistance,
  dbToPower, weightOn, ageOn, gametes, punnett, divider, ledResistor, E96, smdResistor, capCode, R_GAS,
} from "../lib/sci4.js";

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test("boolean parsing and truth tables", () => {
  const ast = parseBool("A & (B | !C)");
  assert.deepEqual(boolVars(ast), ["A", "B", "C"]);
  assert.equal(evalBool(ast, { A: 1, B: 0, C: 0 }), true);
  assert.equal(evalBool(ast, { A: 1, B: 0, C: 1 }), false);
  assert.deepEqual(truthTable(parseBool("A xor B")).minterms, [1, 2]);
  assert.deepEqual(truthTable(parseBool("A NAND B")).minterms, [0, 1, 2]);
  assert.deepEqual(truthTable(parseBool("AB' + C")).minterms, [1, 3, 4, 5, 7]); // implicit AND + postfix NOT
  assert.deepEqual(truthTable(parseBool("not (a or b)")).minterms, [0]);
  assert.deepEqual(truthTable(parseBool("speed && !rain", { singleLetter: false })).vars, ["rain", "speed"]);
  assert.throws(() => parseBool("A & (B"));
  assert.throws(() => parseBool("A &"));
  assert.throws(() => parseBool(""));
});

test("Quine-McCluskey simplification", () => {
  assert.equal(formatSOP(simplify([2, 3], 2), ["A", "B"]), "A");
  assert.equal(formatSOP(simplify([0, 1, 2, 3], 2), ["A", "B"]), "1");
  assert.equal(formatSOP(simplify([], 2), ["A", "B"]), "0");
  // Classic: Σm(4,8,10,11,12,15) + d(9,14) = AB' + AC + BC'D'
  const t = simplify([4, 8, 10, 11, 12, 15], 4, [9, 14]);
  assert.equal(t.length, 3);
  const vars = ["A", "B", "C", "D"];
  const f = parseBool(formatSOP(t, vars));
  for (const m of [4, 8, 10, 11, 12, 15]) assert.equal(evalBool(f, Object.fromEntries(vars.map((v, k) => [v, (m >> (3 - k)) & 1]))), true);
  for (const m of [0, 1, 2, 3, 5, 6, 7, 13]) assert.equal(evalBool(f, Object.fromEntries(vars.map((v, k) => [v, (m >> (3 - k)) & 1]))), false);
  // Cyclic chart: needs 3 terms of 2 literals.
  const cyc = simplify([0, 1, 2, 5, 6, 7], 3);
  assert.equal(cyc.length, 3);
  assert.ok(cyc.every((x) => x.replace(/-/g, "").length === 2));
  assert.equal(formatSOP(["1-0", "01-"], ["A", "B", "C"], "code"), "(A & !C) | (!A & B)");
});

test("RC, RL and LC circuits", () => {
  close(rc(1000, 1e-6).tau, 0.001);
  close(rc(1000, 1e-6).fc, 159.15494309189535);
  close(rl(100, 0.01).tau, 1e-4);
  close(lc(1e-3, 1e-6).f0, 5032.921210448704);
  close(reactanceC(50, 1e-4), 31.830988618379067);
  close(reactanceL(50, 0.1), 31.41592653589793);
  close(chargeV(5, 1, 1), 5 * (1 - Math.exp(-1)));
  close(chargeV(5, 1, 1, true), 5 * Math.exp(-1));
});

test("radioactive decay", () => {
  const r = decay({ N0: 100, t: 5730 * 2, T: 5730 });
  close(r.N, 25);
  close(decay({ N0: 100, N: 12.5, T: 8 }).t, 24);
  close(decay({ N0: 80, N: 10, t: 30 }).T, 10);
  close(decay({ N: 50, t: 1, T: 1 }).N0, 100);
  close(decay({ N0: 1, N: 0.5, T: 10 }).lambda, Math.LN2 / 10);
  assert.throws(() => decay({ N0: 1, T: 2 }));
});

test("gas laws", () => {
  const g = idealGas({ P: 101325, V: null, n: 1, T: 273.15 });
  close(g.V, 0.022413969545014137, 1e-9);
  close(idealGas({ P: null, V: 0.0224, n: 1, T: 273.15 }).P, (R_GAS * 273.15) / 0.0224);
  const c = combinedGas({ P1: 100, V1: 2, T1: 300, P2: 200, V2: null, T2: 600 });
  close(c.V2, 2);
  close(combinedGas({ P1: 1, V1: 1, T1: null, P2: 2, V2: 1, T2: 600 }).T1, 300);
  assert.throws(() => idealGas({ P: 1, V: 1, n: 1, T: 1 }));
});

test("chemical formulas and balancing", () => {
  assert.deepEqual(parseFormula("Ca(OH)2").counts, { Ca: 1, O: 2, H: 2 });
  assert.deepEqual(parseFormula("CuSO4·5H2O").counts, { Cu: 1, S: 1, O: 9, H: 10 });
  assert.deepEqual(parseFormula("K4[Fe(CN)6]").counts, { K: 4, Fe: 1, C: 6, N: 6 });
  assert.equal(parseFormula("MnO4^-").charge, -1);
  assert.equal(parseFormula("Fe^3+").charge, 3);
  assert.throws(() => parseFormula("Xx2"));
  const b = (eq) => balance(eq).coef;
  assert.deepEqual(b("H2 + O2 -> H2O"), [2, 1, 2]);
  assert.deepEqual(b("C3H8 + O2 → CO2 + H2O"), [1, 5, 3, 4]);
  assert.deepEqual(b("Fe + O2 = Fe2O3"), [4, 3, 2]);
  assert.deepEqual(b("KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2"), [2, 16, 2, 2, 8, 5]);
  assert.deepEqual(b("Ca(OH)2 + H3PO4 -> Ca3(PO4)2 + H2O"), [3, 2, 1, 6]);
  assert.deepEqual(b("2H2 + O2 -> 2H2O"), [2, 1, 2]);
  assert.deepEqual(b("MnO4^- + Fe^2+ + H^+ -> Mn^2+ + Fe^3+ + H2O"), [1, 5, 8, 1, 5, 4]);
  assert.equal(balance("H2 + O2 -> H2O").text, "2H2 + O2 → 2H2O");
  assert.deepEqual(splitEquation("Fe^3+ + e^- -> Fe^2+"), { left: ["Fe^3+", "e^-"], right: ["Fe^2+"] });
  assert.throws(() => balance("H2O"));
  assert.throws(() => balance("NaCl -> KBr"));
});

test("pH and dilution", () => {
  close(phFrom({ H: 1e-3 }).pH, 3);
  close(phFrom({ pOH: 4 }).pH, 10);
  close(phFrom({ OH: 1e-2 }).pH, 12);
  assert.equal(phFrom({ pH: 7 }).kind, "neutral");
  close(weakAcidPH(0.1, 1.8e-5).pH, 2.8737, 1e-3);
  const d = dilution({ C1: 2, V1: null, C2: 0.5, V2: 100 });
  close(d.V1, 25); close(d.add, 75);
});

test("projectile motion", () => {
  const p = projectile(20, 45, 0, 9.81);
  close(p.tFlight, 2.883208, 1e-5);
  close(p.range, 40.774719, 1e-5);
  close(p.maxHeight, 10.193680, 1e-5);
  const q = projectile(10, 0, 20, 9.81);
  close(q.tFlight, Math.sqrt(40 / 9.81));
  const pts = trajectory(20, 45, 0, 9.81, 10);
  assert.equal(pts.length, 11);
  close(pts[10][0], p.range);
});

test("thin lens", () => {
  const a = thinLens({ f: 10, dO: 30 });
  close(a.dI, 15); close(a.m, -0.5); assert.equal(a.real, true); assert.equal(a.size, "smaller");
  const b = thinLens({ f: 10, dO: 5 });
  close(b.dI, -10); close(b.m, 2); assert.equal(b.upright, true);
  close(thinLens({ dO: 20, dI: 20 }).f, 10);
  close(thinLens({ f: -10, dO: 10 }).dI, -5);
});

test("decibels", () => {
  close(powerDb(2), 3.0103, 1e-4);
  close(ampDb(10), 20);
  close(addLevels([80, 80]), 83.0103, 1e-4);
  close(levelAtDistance(100, 1, 10), 80);
  close(dbToPower(30), 1000);
});

test("planets", () => {
  close(weightOn(70, 1.62), 11.5636, 1e-4);
  close(ageOn(365.256 * 30, 686.98), 15.9505, 1e-4);
});

test("Punnett squares", () => {
  assert.deepEqual(gametes("AaBb").gametes, ["AB", "Ab", "aB", "ab"]);
  const mono = punnett("Aa", "Aa");
  assert.deepEqual(mono.genotypes, [["Aa", 2], ["AA", 1], ["aa", 1]]);
  assert.deepEqual(mono.phenotypes, [["A_", 3], ["aa", 1]]);
  const di = punnett("AaBb", "AaBb");
  assert.equal(di.total, 16);
  assert.deepEqual(di.phenotypes.map((x) => x[1]), [9, 3, 3, 1]);
  assert.throws(() => gametes("Ab"));
  assert.throws(() => punnett("Aa", "AaBb"));
});

test("electronics helpers", () => {
  close(divider(12, 10000, 5000).Vout, 4);
  close(ledResistor(5, 2, 0.02).R, 150);
  close(ledResistor(12, 3, 0.02, 3).R, 150);
  assert.throws(() => ledResistor(3, 2, 0.02, 2));
  assert.deepEqual(E96.slice(0, 12), [100, 102, 105, 107, 110, 113, 115, 118, 121, 124, 127, 130]);
  assert.deepEqual(E96.slice(-8), [825, 845, 866, 887, 909, 931, 953, 976]);
  assert.equal(E96.length, 96);
  assert.equal(smdResistor("472"), 4700);
  assert.equal(smdResistor("1002"), 10000);
  assert.equal(smdResistor("4R7"), 4.7);
  assert.equal(smdResistor("R10"), 0.1);
  assert.equal(smdResistor("01C"), 10000);
  close(smdResistor("68X"), 49.9);
  assert.equal(smdResistor("000"), 0);
  close(capCode("104").farads, 100e-9, 1e-12);
  assert.equal(capCode("472J").pf, 4700); assert.equal(capCode("472J").tolerance, "±5%");
  assert.equal(capCode("22").pf, 22);
  assert.equal(capCode("1R5").pf, 1.5);
  assert.throws(() => capCode("abc"));
});
