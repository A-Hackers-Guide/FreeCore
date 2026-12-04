// FreeArithmetic science, extra skills for grades 9-12 and college: chemistry (naming, organic, stoichiometry,
// equilibrium, kinetics, acids & bases, thermochemistry), physics (mechanics, E&M, waves, modern physics),
// biology (genetics, PCR, osmosis) and earth/space (Hubble's law).
// Generator prefix "sc2.", skill ids "sc2-". Pure ES module, no DOM. All wording is original.
// Constants are always stated in the question. Exports: GENERATORS, SKILLS, BANKS, CLASSES, COVALENT,
// OX_SPECIES, alkaneName, alkaneCondensed, ISOMER_COUNTS (tables/functions exported for tests).
import { nCr, gcd } from "../../engine/num.js";
import { L, cap, img, fmt, roundTo, numA, numX, mcProblem, bankGen, classifyGen, fixedTex } from "./more-util.js";

const G = {};
const numP = (o) => ({ keypad: "num", ...o });
const m = (x) => `$${x}$`;
const sum = (a) => a.reduce((s, x) => s + x, 0);
// decimals that keep about `sf` significant figures (0..6)
export const dpFor = (x, sf = 3) => (x === 0 ? 2 : Math.max(0, Math.min(6, sf - 1 - Math.floor(Math.log10(Math.abs(x))))));
const roundWord = (dp) => (dp === 0 ? "Round to the nearest whole number." : `Round to ${dp} decimal place${dp === 1 ? "" : "s"}.`);
// numeric problem with automatic rounding instruction
function calc(r, { q, exact, unit, sf = 3, dp, hints, steps, data, visual, prompt }) {
  const d = dp ?? dpFor(exact, sf);
  const v = roundTo(exact, d);
  const p = { q: `${q} ${roundWord(d)}`, a: numA(exact, d, unit), keypad: "num", hints, steps: [...steps, `**Answer:** ${d > 0 ? `$${fixedTex(v, d)}$` : fmt(v)}${unit ? " " + unit : ""}`], data: { ...data, dp: d } };
  if (unit) p.unit = unit;
  if (visual) p.visual = visual;
  if (prompt) p.prompt = prompt;
  return p;
}
const sci = (mant, e) => `${mant} \\times 10^{${e}}`;
const sub = (s) => s.replace(/\d/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[d]);
const chemTex = (f) => "$" + ("\\text{" + f.replace(/(\d+)/g, "}_{$1}\\text{") + "}").replace(/\\text\{\}/g, "") + "$";

/* =================================================================== BANKS */
export const BANKS = {
  "9-enzymes": { lesson: "# Enzymes\n\n**Enzymes** are proteins that speed up chemical reactions in living things without being used up. Each enzyme has an **active site** whose shape fits particular **substrate** molecules, a bit like a key in a lock.\n\nEnzymes work best at an **optimum temperature and pH**. Human enzymes work best near 37 °C; pepsin in the stomach prefers acidic pH near 2, while enzymes in the small intestine prefer slightly basic conditions. Too much heat or the wrong pH changes the active site's shape (**denaturation**) and the enzyme stops working.\n\nEveryday example: biological laundry detergents contain enzymes that digest food stains, and they work best in warm, not boiling, water. Try the *Cell explorer* lab.",
    items: [
      ["What does an enzyme do to a reaction?", "speeds it up without being used up", ["slows it down permanently", "is used up as a reactant", "changes which products form every time"], "Enzymes are **catalysts**: they speed reactions up and are reused.", "⚗️"],
      ["The part of an enzyme where the substrate binds is the...", "active site", ["cell wall", "nucleus", "ribosome"], "Substrates bind at the **active site**.", null],
      ["What happens to most human enzymes at 70 °C?", "they denature and stop working", ["they work ten times faster forever", "they turn into fats", "nothing changes"], "High heat changes their shape: they **denature**.", "🔥"],
      ["Pepsin works in the stomach. Its optimum pH is about...", "2 (acidic)", ["7 (neutral)", "12 (strongly basic)", "14"], "The stomach is acidic, so pepsin's optimum is near **pH 2**.", null],
      ["Why does each enzyme work on only certain substrates?", "the active site's shape fits only certain molecules", ["enzymes can only work once", "substrates are all identical", "enzymes are made of sugar"], "Specificity comes from **the shape of the active site**.", "🔑"],
      ["Raising temperature from 10 °C to 30 °C usually makes an enzyme reaction...", "faster, because molecules collide more often", ["stop completely", "slower in every case", "produce different products"], "Below the optimum, warming means **more frequent collisions**.", null],
      ["Enzymes lower the reaction's...", "activation energy", ["total mass", "temperature", "number of atoms"], "They provide a path with a lower **activation energy**.", null],
      ["Most enzymes are made of...", "protein", ["starch", "fat", "salt"], "Most enzymes are **proteins**.", null],
      ["Adding more substrate stops increasing the rate when...", "all the enzyme active sites are busy", ["the enzyme is destroyed by substrate", "the water evaporates", "the products disappear"], "At saturation **all active sites are busy**.", null],
      ["A molecule that blocks the active site is called a...", "competitive inhibitor", ["coenzyme product", "substrate copy that speeds it up", "denaturing salt"], "It competes with the substrate: a **competitive inhibitor**.", null],
      ["Why do biological detergents work poorly in boiling water?", "the enzymes in them denature", ["the dirt becomes heavier", "the water becomes acidic", "soap freezes"], "Boiling **denatures the enzymes**.", "🧺"],
    ] },
  "10-vsepr": { lesson: "# Molecular shapes (VSEPR)\n\nElectron pairs around a central atom push each other as far apart as possible. This **VSEPR** idea (valence-shell electron-pair repulsion) predicts molecular shapes.\n\nCount the **electron domains** around the central atom (bonds, with a double or triple bond counting as one, plus lone pairs). 2 domains: linear; 3: trigonal planar; 4: tetrahedral; 5: trigonal bipyramidal; 6: octahedral. **Lone pairs** are invisible in the shape's name: 4 domains with 1 lone pair is **trigonal pyramidal** (NH₃), with 2 lone pairs it is **bent** (H₂O).\n\nShape decides properties: water's bent shape makes it polar, which is why it dissolves salt and has a high boiling point. Try the *Molecule builder* lab.",
    items: [
      ["What is the shape of methane, CH₄?", "tetrahedral", ["trigonal planar", "linear", "bent"], "4 bonding domains, no lone pairs: **tetrahedral**.", null],
      ["What is the shape of ammonia, NH₃?", "trigonal pyramidal", ["trigonal planar", "tetrahedral", "T-shaped"], "3 bonds + 1 lone pair: **trigonal pyramidal**.", null],
      ["What is the shape of water, H₂O?", "bent", ["linear", "tetrahedral", "trigonal planar"], "2 bonds + 2 lone pairs: **bent**.", "💧"],
      ["What is the shape of carbon dioxide, CO₂?", "linear", ["bent", "trigonal planar", "tetrahedral"], "2 double-bond domains, no lone pairs: **linear**.", null],
      ["What is the shape of boron trifluoride, BF₃?", "trigonal planar", ["trigonal pyramidal", "tetrahedral", "T-shaped"], "3 domains, no lone pairs: **trigonal planar**.", null],
      ["What is the shape of sulfur hexafluoride, SF₆?", "octahedral", ["trigonal bipyramidal", "square planar", "tetrahedral"], "6 domains, no lone pairs: **octahedral**.", null],
      ["What is the shape of phosphorus pentachloride, PCl₅?", "trigonal bipyramidal", ["octahedral", "square pyramidal", "tetrahedral"], "5 domains, no lone pairs: **trigonal bipyramidal**.", null],
      ["What is the shape of beryllium chloride, BeCl₂ (as a single gas molecule)?", "linear", ["bent", "tetrahedral", "trigonal planar"], "2 domains, no lone pairs: **linear**.", null],
      ["What is the shape of xenon tetrafluoride, XeF₄?", "square planar", ["tetrahedral", "seesaw", "octahedral"], "4 bonds + 2 lone pairs (6 domains): **square planar**.", null],
      ["What is the bond angle in a perfect tetrahedral molecule?", "about 109.5°", ["90°", "120°", "180°"], "Tetrahedral angles are **about 109.5°**.", null],
      ["What is the shape of sulfur trioxide, SO₃?", "trigonal planar", ["trigonal pyramidal", "T-shaped", "bent"], "3 domains, no lone pairs on S: **trigonal planar**.", null],
      ["Why is water bent instead of linear?", "its two lone pairs push the bonds closer together", ["oxygen is too small", "hydrogen atoms attract each other", "water molecules are ionic"], "**Two lone pairs** on O repel the bonding pairs.", null],
    ] },
  "10-climate-factors": { lesson: "# What controls climate?\n\n**Climate** is the long-term pattern of weather in a place. Several factors shape it.\n\n**Latitude**: near the equator sunlight hits more directly, so it is warmer. **Altitude**: air gets colder as you go up, roughly 6.5 °C per kilometre. **Nearness to oceans**: water heats and cools slowly, so coasts have milder summers and winters than continental interiors. **Mountains** force moist air to rise and rain on the windward side, leaving a dry **rain shadow** on the other side. **Ocean currents** and **prevailing winds** carry heat and moisture.\n\nExample: Quito, Ecuador is almost on the equator but has cool spring-like weather all year because it sits about 2.8 km above sea level. Try the *Greenhouse effect & climate* lab.",
    items: [
      ["Why are places near the equator usually warmer?", "sunlight strikes more directly there", ["they are closer to the Sun's core", "they have more volcanoes", "the air there is thinner"], "Direct rays concentrate energy: **sunlight strikes more directly**.", "☀️"],
      ["Two towns are at the same latitude; one is high in the mountains. The mountain town is...", "cooler", ["warmer", "always rainier", "exactly the same"], "Temperature drops with **altitude**: the mountain town is **cooler**.", "🏔️"],
      ["Why do coastal cities have milder winters than inland cities at the same latitude?", "water warms and cools slowly", ["oceans produce heat from salt", "coasts are closer to the equator", "the air there has no water vapour"], "Water's high heat capacity: it **warms and cools slowly**.", "🌊"],
      ["What is a rain shadow?", "a dry area on the downwind side of a mountain range", ["a shadow cast by a cloud", "the wettest side of a mountain", "fog near the ocean"], "Air drops its rain going up, so the far side is **dry**.", null],
      ["The side of a mountain facing moist prevailing winds usually gets...", "more rain", ["less rain", "no wind", "only snow in summer"], "Rising air cools and condenses: **more rain** on the windward side.", "🌧️"],
      ["Which factor best explains why Quito, near the equator, has cool weather?", "its high altitude", ["its latitude", "a cold ocean current at the city", "it is in a rain shadow"], "Quito is about 2.8 km up: **high altitude**.", null],
      ["Continental interiors far from oceans tend to have...", "hot summers and very cold winters", ["mild weather all year", "no seasons", "constant rain"], "Without the ocean's moderating effect: **hot summers and very cold winters**.", null],
      ["How does a cold ocean current affect the nearby coast?", "it cools the air and can make it foggy and dry", ["it makes it tropical", "it brings hurricanes every week", "it has no effect"], "Cold water **cools the air** and reduces rainfall.", null],
      ["Weather is to climate as...", "one day's conditions are to long-term averages", ["a city is to a country", "rain is to snow", "summer is to winter"], "Weather is **short-term**; climate is **long-term averages**.", null],
      ["About how much does air temperature drop per kilometre climbed in the lower atmosphere?", "about 6.5 °C", ["about 0.1 °C", "about 50 °C", "it rises instead"], "The average lapse rate is **about 6.5 °C per km**.", null],
    ] },
  "12-lechatelier": { lesson: "# Le Châtelier's principle\n\nWhen a system at **equilibrium** is disturbed, it shifts in the direction that partly undoes the disturbance.\n\nAdd a reactant: the reaction shifts **right** (toward products) to use it up. Remove a product: also shifts right. **Increase pressure** (by shrinking the volume): shifts toward the side with **fewer gas molecules**. **Raise temperature**: shifts in the **endothermic** direction (treat heat as a reactant of the endothermic direction). A **catalyst** speeds up both directions equally, so it does **not** shift the equilibrium.\n\nIndustrial example: in the Haber process, N₂ + 3H₂ ⇌ 2NH₃ (exothermic), high pressure favours ammonia, and ammonia is removed as it forms. Try the *Balancing equations* lab.",
    items: [
      ["N₂ + 3H₂ ⇌ 2NH₃. Extra N₂ is added. Which way does the equilibrium shift?", "toward the products (right)", ["toward the reactants (left)", "no shift", "it stops reacting"], "Adding a reactant shifts **right**.", null],
      ["N₂ + 3H₂ ⇌ 2NH₃. The pressure is increased by reducing the volume. Which way does it shift?", "toward NH₃ (fewer gas molecules)", ["toward N₂ and H₂", "no shift", "it depends only on the catalyst"], "4 gas molecules on the left vs 2 on the right: shift **toward NH₃**.", null],
      ["N₂ + 3H₂ ⇌ 2NH₃ is exothermic. The temperature is raised. Which way does it shift?", "toward the reactants (left)", ["toward the products (right)", "no shift", "both sides vanish"], "Heating favours the endothermic (reverse) direction: **left**.", "🌡️"],
      ["A catalyst is added to a system at equilibrium. What happens?", "no shift; equilibrium is just reached faster", ["shift to the right", "shift to the left", "K doubles"], "A catalyst **does not shift** equilibrium.", null],
      ["H₂ + I₂ ⇌ 2HI (all gases). The pressure is increased. Which way does it shift?", "no shift (equal gas moles on both sides)", ["right", "left", "the reaction becomes irreversible"], "2 gas molecules each side: **no shift**.", null],
      ["N₂ + 3H₂ ⇌ 2NH₃. NH₃ is removed as it forms. Which way does it shift?", "toward the products (right)", ["toward the reactants (left)", "no shift", "it stops"], "Removing a product shifts **right**.", null],
      ["2SO₂ + O₂ ⇌ 2SO₃ is exothermic. Which change increases the amount of SO₃?", "lowering the temperature", ["raising the temperature", "lowering the pressure", "removing O₂"], "Exothermic forward: **lowering the temperature** favours SO₃.", null],
      ["CO₂ dissolves in a soft drink: CO₂(g) ⇌ CO₂(aq). Opening the bottle lowers the pressure. What happens?", "CO₂ comes out of solution as bubbles", ["more CO₂ dissolves", "nothing happens", "the drink freezes"], "Lower pressure shifts toward gas: **bubbles form**.", "🥤"],
      ["N₂O₄ ⇌ 2NO₂ is endothermic. The temperature is raised. Which way does it shift?", "toward NO₂ (right)", ["toward N₂O₄ (left)", "no shift", "it explodes"], "Heating favours the endothermic forward direction: **right**.", null],
      ["Which change alters the value of the equilibrium constant K?", "changing the temperature", ["adding a catalyst", "adding more reactant", "changing the pressure"], "Only **temperature** changes K.", null],
      ["Fe³⁺ + SCN⁻ ⇌ FeSCN²⁺ (deep red). More SCN⁻ is added. The colour becomes...", "a deeper red", ["paler", "colourless", "unchanged"], "Shifting right makes more FeSCN²⁺: **deeper red**.", null],
      ["2NO₂ ⇌ N₂O₄. The volume of the container is doubled. Which way does it shift?", "toward NO₂ (more gas molecules)", ["toward N₂O₄", "no shift", "it stops"], "Lower pressure favours more gas molecules: **toward NO₂**.", null],
    ] },
  "12-induction": { lesson: "# Electromagnetic induction\n\nA **changing magnetic field** through a coil of wire pushes charges around it, creating a voltage (an **induced EMF**). This is **Faraday's law**: the faster the magnetic flux changes and the more turns the coil has, the larger the EMF.\n\n**Lenz's law** gives the direction: the induced current flows so that its own magnetic field **opposes the change** that caused it. Push a magnet's north pole into a coil and the coil's near end becomes a north pole, repelling it.\n\nGenerators in power stations, electric guitar pickups, wireless phone chargers and induction cooktops all rely on induction. Try the *Magnets & electromagnets* lab.",
    items: [
      ["A magnet is held still inside a coil. What is the induced current?", "zero", ["a large steady current", "it doubles every second", "it depends on the coil's colour"], "No change in flux means **zero** induced current.", "🧲"],
      ["A magnet is pushed into a coil faster. The induced EMF...", "increases", ["decreases", "stays the same", "becomes zero"], "Faster change of flux: larger EMF, it **increases**.", null],
      ["What does Lenz's law say about the induced current?", "its magnetic field opposes the change that produced it", ["it always flows clockwise", "it adds to the change", "it only exists in superconductors"], "Induced current **opposes the change**.", null],
      ["The number of turns in a coil is doubled (same change of flux per turn). The EMF...", "doubles", ["halves", "stays the same", "becomes four times larger"], "EMF is proportional to the number of turns: it **doubles**.", null],
      ["Which device turns mechanical energy into electrical energy using induction?", "a generator", ["an electric motor", "a light bulb", "a resistor"], "**A generator** spins coils in a magnetic field.", "⚡"],
      ["The north pole of a magnet approaches a coil. The near end of the coil becomes...", "a north pole, repelling the magnet", ["a south pole, attracting the magnet", "neither pole", "a permanent magnet"], "To oppose the approach it becomes **a north pole, repelling the magnet**.", null],
      ["Why does a transformer not work with steady DC?", "steady current makes no change in magnetic flux", ["DC is too dangerous", "DC has no voltage", "iron blocks DC"], "Induction needs **changing flux**; steady DC gives none.", null],
      ["A copper ring is dropped through a strong magnet's field and falls slowly. Why?", "induced currents in the ring oppose its motion", ["copper is magnetic like iron", "air resistance is huge", "gravity is weaker near magnets"], "Eddy currents **oppose its motion** (Lenz's law).", null],
      ["Which of these does NOT increase the EMF from a rotating generator coil?", "using thicker insulation on the wire", ["spinning faster", "a stronger magnet", "more turns of wire"], "Insulation thickness does not change the flux change rate: **thicker insulation**.", null],
      ["An induction cooktop heats a steel pan by...", "inducing currents in the pan with a changing magnetic field", ["shining infrared light only", "burning gas", "passing current through the cook"], "**Changing fields induce currents** that heat the pan.", "🍳"],
    ] },
};

/* =================================================================== CLASSIFY */
export const CLASSES = {
  "12-acid-strength": { q: "Classify {x}.", lesson: "# Strong and weak acids and bases\n\nA **strong acid** ionises completely in water: every molecule gives up its H⁺. The common strong acids are HCl, HBr, HI, HNO₃, H₂SO₄ (first proton) and HClO₄. A **weak acid** ionises only partly, so most molecules stay intact: acetic acid (vinegar), HF, carbonic acid and HCN are weak.\n\n**Strong bases** are mostly hydroxides of group 1 and the heavier group 2 metals (NaOH, KOH, LiOH, Ca(OH)₂, Ba(OH)₂), which release OH⁻ completely. **Weak bases** such as ammonia and amines take H⁺ from water only partly.\n\nStrong does not mean concentrated: a very dilute HCl solution is still a strong acid. Try the *pH scale lab*.",
    cats: { "strong acid": [["HCl (hydrochloric acid)"], ["HNO₃ (nitric acid)"], ["HBr (hydrobromic acid)"], ["HI (hydroiodic acid)"], ["HClO₄ (perchloric acid)"], ["H₂SO₄ (sulfuric acid)"]],
      "weak acid": [["CH₃COOH (acetic acid)"], ["HF (hydrofluoric acid)"], ["H₂CO₃ (carbonic acid)"], ["HCN (hydrocyanic acid)"], ["HNO₂ (nitrous acid)"]],
      "strong base": [["NaOH (sodium hydroxide)"], ["KOH (potassium hydroxide)"], ["LiOH (lithium hydroxide)"], ["Ba(OH)₂ (barium hydroxide)"]],
      "weak base": [["NH₃ (ammonia)"], ["CH₃NH₂ (methylamine)"], ["C₅H₅N (pyridine)"]] },
    why: { "strong acid": "It gives up H⁺ completely in water.", "weak acid": "It ionises only partly in water.", "strong base": "It releases OH⁻ completely in water.", "weak base": "It accepts H⁺ from water only partly." } },
};

for (const [k, b] of Object.entries(BANKS)) G["sc2.b." + k] = bankGen(b);
for (const [k, c] of Object.entries(CLASSES)) G["sc2.c." + k] = classifyGen(c);

/* =================================================================== GRADE 9 */
G["sc2.displacement"] = {
  lesson: "# Distance and displacement\n\n**Distance** is how much ground you cover: add up every step, ignoring direction. **Displacement** is how far you end up from where you started, **with a direction**: on a straight line, take one direction as positive and add the moves with signs.\n\nExample: walk 5 m east, then 3 m west. Distance = 5 + 3 = 8 m. Displacement = +5 − 3 = +2 m (2 m east).\n\nLikewise **average speed** = distance ÷ time, but **average velocity** = displacement ÷ time. A runner who finishes one lap of a track where she started has a large average speed but zero average velocity! Try the *Forces & motion* lab.",
  gen(r, level) {
    const k = L(level, [2, 2, 3, 3, 4]);
    let legs;
    for (let t = 0; t < 30; t++) { legs = Array.from({ length: k }, (_, i) => (i % 2 === 0 ? 1 : -1) * r.int(2, L(level, [10, 20, 30, 50, 80]))); if (sum(legs) !== 0) break; }
    const desc = legs.map((x) => `${Math.abs(x)} m ${x > 0 ? "east" : "west"}`).join(", then ");
    const dist = sum(legs.map(Math.abs)), disp = sum(legs);
    const ask = L(level, ["dist", "disp", r.pick(["dist", "disp"]), "disp", r.pick(["spd", "vel"])]);
    const base = `A dog walks ${desc} along a straight path. Take east as positive.`;
    if (ask === "spd" || ask === "vel") {
      const T = r.pick([10, 20, 25, 40, 50]);
      const ex = ask === "spd" ? dist / T : disp / T;
      return calc(r, { q: `${base} The walk takes ${T} s. What is the dog's average ${ask === "spd" ? "speed" : "velocity"} in m/s?${ask === "vel" ? " (Use a negative sign for west.)" : ""}`, exact: ex, dp: 2, unit: "m/s",
        hints: [ask === "spd" ? "Average speed uses the total distance." : "Average velocity uses the displacement (with sign).", `Divide by the time, ${T} s.`], steps: [ask === "spd" ? `Distance = ${dist} m.` : `Displacement = ${legs.join(" + ").replace(/\+ -/g, "− ")} = ${disp} m.`, `${ask === "spd" ? dist : disp} ÷ ${T} = ${fmt(roundTo(ex, 2))}`], data: { legs, ask, T } });
    }
    if (ask === "dist") return numP({ q: `${base} What total **distance** did it walk, in metres?`, a: numX(dist, "m"), unit: "m", hints: ["Distance ignores direction.", "Add all the lengths."], steps: [`${legs.map(Math.abs).join(" + ")} = ${dist}`, `**Answer:** ${dist} m`], data: { legs, ask } });
    return numP({ q: `${base} What is its **displacement**, in metres? (Use a negative number for west.)`, a: numX(disp, "m"), unit: "m", hints: ["East moves are +, west moves are −.", "Add them with their signs."], steps: [`${legs.map((x) => (x < 0 ? `(${x})` : x)).join(" + ")} = ${disp}`, `**Answer:** ${disp} m`], data: { legs, ask } });
  },
};

G["sc2.efficiency"] = {
  lesson: "# Energy efficiency\n\nNo machine turns all of its input energy into the form we want. Some always becomes wasted energy, usually heat (and sound).\n\n**Efficiency = useful energy out ÷ total energy in × 100%.** The wasted energy is input − useful output. Energy is always conserved: useful + wasted = input.\n\nExample: an LED bulb uses 100 J of electrical energy and gives out 40 J of light, so it is 40% efficient; an old filament bulb might give only 5 J of light (5%) and turn the rest into heat. Power (in watts) works the same way. Try the *Energy skate park* lab.",
  gen(r, level) {
    const devices = ["an electric motor", "an LED lamp", "a car engine", "a kettle", "a wind turbine", "a phone charger", "a solar panel"];
    const dev = r.pick(devices);
    const ask = L(level, ["eff", "wasted", "eff", "out", r.pick(["in", "out", "eff"])]);
    const Ein = r.int(2, 40) * L(level, [10, 10, 25, 50, 50]);
    const effPct = r.int(1, 19) * 5;
    const out = (Ein * effPct) / 100;
    const base = `${cap(dev)} takes in ${Ein} J of energy`;
    if (ask === "eff") return calc(r, { q: `${base} and gives out ${fmt(out)} J of useful energy. What is its efficiency, in percent?`, exact: effPct, dp: 1, unit: "%", hints: ["Efficiency = useful out ÷ input × 100%."], steps: [`${fmt(out)} ÷ ${Ein} × 100 = ${effPct}`], data: { ask, Ein, out } });
    if (ask === "wasted") return numP({ q: `${base} and gives out ${fmt(out)} J of useful energy. How many joules are wasted?`, a: numX(roundTo(Ein - out, 6), "J"), unit: "J", hints: ["Energy is conserved: input = useful + wasted."], steps: [`${Ein} − ${fmt(out)} = ${fmt(Ein - out)}`, `**Answer:** ${fmt(Ein - out)} J`], data: { ask, Ein, out } });
    if (ask === "out") return calc(r, { q: `${base} and is ${effPct}% efficient. How much useful energy does it give out, in joules?`, exact: out, dp: 1, unit: "J", hints: ["Useful out = efficiency × input."], steps: [`${effPct}% × ${Ein} = ${fmt(out)}`], data: { ask, Ein, effPct } });
    return calc(r, { q: `${cap(dev)} is ${effPct}% efficient and gives out ${fmt(out)} J of useful energy. How much energy did it take in, in joules?`, exact: Ein, dp: 1, unit: "J", hints: ["Input = useful out ÷ efficiency."], steps: [`${fmt(out)} ÷ ${effPct / 100} = ${Ein}`], data: { ask, out, effPct } });
  },
};

const CONV = [
  { from: "km/h", to: "m/s", f: 1 / 3.6, how: "1 km/h = 1000 m ÷ 3600 s, so divide by 3.6" },
  { from: "m/s", to: "km/h", f: 3.6, how: "multiply by 3600 s/h and divide by 1000 m/km, i.e. multiply by 3.6" },
  { from: "g/cm³", to: "kg/m³", f: 1000, how: "1 g/cm³ = 0.001 kg ÷ 0.000001 m³ = 1000 kg/m³" },
  { from: "min", to: "s", f: 60, how: "1 min = 60 s" },
  { from: "h", to: "s", f: 3600, how: "1 h = 60 × 60 = 3600 s" },
  { from: "mL", to: "L", f: 0.001, how: "1 mL = 0.001 L" },
  { from: "cm²", to: "m²", f: 0.0001, how: "1 cm² = (0.01 m)² = 0.0001 m²" },
  { from: "L", to: "cm³", f: 1000, how: "1 L = 1000 cm³" },
  { from: "mi", to: "km", f: 1.609, how: "1 mi ≈ 1.609 km (given)" },
];
G["sc2.unitConv"] = {
  lesson: "# Unit conversions (dimensional analysis)\n\nTo convert units, multiply by **conversion factors** written as fractions equal to 1, arranged so the unwanted units cancel.\n\nExample: 72 km/h to m/s: $72\\,\\dfrac{\\text{km}}{\\text{h}} \\times \\dfrac{1000\\text{ m}}{1\\text{ km}} \\times \\dfrac{1\\text{ h}}{3600\\text{ s}} = 20$ m/s. A handy shortcut: divide km/h by 3.6.\n\nSquared and cubed units need the factor squared or cubed: 1 m = 100 cm, so 1 m² = 10 000 cm² and 1 m³ = 1 000 000 cm³. Always check that the units you are left with are the ones you want.",
  gen(r, level) {
    const pool = level <= 2 ? CONV.slice(0, 5) : CONV;
    const c = r.pick(pool);
    const v = level <= 1 ? r.int(2, 20) * (c.from === "km/h" ? 18 : 1) : level <= 3 ? r.int(5, 150) : roundTo(r.int(15, 9999) / 10, 1);
    const ex = v * c.f;
    return calc(r, { q: `Convert ${fmt(v)} ${c.from} to ${c.to}.${c.from === "mi" ? " Use 1 mi = 1.609 km." : ""}`, exact: ex, sf: 4, unit: c.to, hints: [`${cap(c.how)}.`, "Write the factor so the old unit cancels."], steps: [`${fmt(v)} × ${fmt(c.f, 6)} = ${fmt(roundTo(ex, 6))}`], data: { v, f: c.f, from: c.from, to: c.to } });
  },
};

// binary covalent naming
const PREFIX = ["", "mono", "di", "tri", "tetra", "penta", "hexa", "hepta", "octa", "nona", "deca"];
const EL_NAME = { C: "carbon", N: "nitrogen", S: "sulfur", P: "phosphorus", Si: "silicon", B: "boron", Cl: "chlorine", I: "iodine", Xe: "xenon", Br: "bromine", Se: "selenium", O: "oxygen", F: "fluorine" };
const IDE = { O: "oxide", F: "fluoride", Cl: "chloride", S: "sulfide", N: "nitride", Br: "bromide", I: "iodide", Se: "selenide" };
export const COVALENT = ["CO", "CO2", "NO", "NO2", "N2O", "N2O3", "N2O4", "N2O5", "SO2", "SO3", "PCl3", "PCl5", "CCl4", "SF6", "P4O10", "SiO2", "BF3", "IF7", "CS2", "Cl2O7", "XeF4", "SiCl4", "P2O5", "SeO2", "BrF5"];
const splitBin = (f) => { const mt = /^([A-Z][a-z]?)(\d*)([A-Z][a-z]?)(\d*)$/.exec(f); return [mt[1], +(mt[2] || 1), mt[3], +(mt[4] || 1)]; };
function covName(f, opt = {}) {
  const [a, na, b, nb] = splitBin(f);
  const first = (na === 1 && !opt.monoFirst ? "" : PREFIX[na]) + EL_NAME[a];
  let p = PREFIX[nb], second = IDE[b];
  if (!opt.noElide && /[ao]$/.test(p) && second.startsWith("o")) p = p.slice(0, -1);
  return `${first} ${opt.noPrefix2 ? "" : p}${second}`;
}
G["sc2.covalentName"] = {
  lesson: "# Naming binary covalent compounds\n\nCompounds of two **nonmetals** are named with Greek-number **prefixes**: mono (1), di (2), tri (3), tetra (4), penta (5), hexa (6), hepta (7), octa (8), nona (9), deca (10).\n\nName the first element with a prefix (but **skip mono** for the first element), then the second element with a prefix and the ending **-ide**. When a prefix ending in *a* or *o* meets *oxide*, drop that vowel: monoxide, tetroxide, pentoxide.\n\nExamples: CO is carbon monoxide (a dangerous gas from faulty heaters), CO₂ is carbon dioxide, N₂O₄ is dinitrogen tetroxide (a rocket propellant) and SF₆ is sulfur hexafluoride. Try the *Molecule builder* lab.",
  gen(r, level) {
    const f = r.pick(COVALENT);
    const correct = covName(f);
    const [a, na, b, nb] = splitBin(f);
    if (level >= 4 && r.chance(0.5)) {
      const wr = new Set();
      const swap = (x, y) => `${x}${y === 1 ? "" : y}`;
      wr.add(swap(a, nb) + swap(b, na));
      wr.add(swap(a, na + 1) + swap(b, nb));
      wr.add(swap(a, na) + swap(b, nb + 1));
      if (nb > 1) wr.add(swap(a, na) + swap(b, nb - 1));
      wr.add(swap(b, nb) + swap(a, na));
      wr.delete(f);
      const toTex = (x) => chemTex(x);
      return mcProblem(r, { q: `What is the formula of **${correct}**?`, correct: toTex(f), wrongs: [...wr].map(toTex), n: L(level, [3, 3, 4, 4, 5]),
        hints: ["Each prefix tells how many atoms of that element.", "No prefix on the first element means 1."], steps: [`${correct}: ${na} ${EL_NAME[a]}, ${nb} ${EL_NAME[b]}.`, `**Answer:** ${toTex(f)}`], data: { f, dir: "formula" } });
    }
    const nb2 = nb < 10 ? nb + 1 : nb - 1;
    const wr = [covName(f, { monoFirst: true }), covName(f, { noElide: true }), `${EL_NAME[a]} ${IDE[b]}`, covName(`${a}${nb === 1 ? "" : nb}${b}${na === 1 ? "" : na}`), covName(`${a}${na === 1 ? "" : na}${b}${nb2}`)];
    return mcProblem(r, { q: `What is the name of ${chemTex(f)}?`, correct, wrongs: wr.filter((w) => w !== correct), n: L(level, [3, 3, 4, 4, 5]),
      hints: ["Use prefixes for the number of each atom.", "Skip 'mono' on the first element; drop a/o before 'oxide'."], steps: [`${na} ${EL_NAME[a]} → ${na === 1 ? "" : PREFIX[na]}${EL_NAME[a]}; ${nb} ${b} → ${PREFIX[nb]} + ${IDE[b]}.`, `**Answer:** ${correct}`], data: { f, dir: "name" } });
  },
};
export { covName };

/* =================================================================== GRADE 10 */
G["sc2.friction"] = {
  lesson: "# Friction force\n\n**Friction** opposes sliding between two surfaces. On a flat surface the **normal force** equals the object's weight, $N = mg$, and the friction force on a sliding object is $f = \\mu N$, where $\\mu$ (mu) is the **coefficient of friction** (no units).\n\nRubber on dry concrete has $\\mu$ around 0.7 to 0.8; ice on ice is around 0.03. If you push a box with force $F$ and it slides, the **net force** is $F - f$ and its acceleration is $a = (F - f)/m$.\n\nThis is why cars skid more easily on wet or icy roads: a smaller $\\mu$ means less friction to stop or turn. Try the *Forces & motion* lab.",
  gen(r, level) {
    const g = 9.8;
    const mass = r.int(2, 60), mu = r.int(5, 80) / 100;
    const Nf = mass * g, f = mu * Nf;
    const ask = L(level, ["f", "f", "mu", "net", "acc"]);
    const base = `A ${mass} kg crate slides across a level floor. Use g = 9.8 m/s².`;
    if (ask === "f") return calc(r, { q: `${base} The coefficient of kinetic friction is ${mu}. What is the friction force, in newtons?`, exact: f, dp: 1, unit: "N", hints: ["N = mg on a level floor.", "f = μN"], steps: [`N = ${mass} × 9.8 = ${fmt(roundTo(Nf, 2))} N`, `f = ${mu} × ${fmt(roundTo(Nf, 2))} = ${fmt(roundTo(f, 2))} N`], data: { ask, mass, mu } });
    if (ask === "mu") return calc(r, { q: `${base} The friction force on it is ${fmt(roundTo(f, 1))} N. What is the coefficient of kinetic friction?`, exact: roundTo(f, 1) / Nf, dp: 2, hints: ["μ = f ÷ N", `N = ${mass} × 9.8`], steps: [`μ = ${fmt(roundTo(f, 1))} ÷ ${fmt(roundTo(Nf, 2))} = ${fmt(roundTo(roundTo(f, 1) / Nf, 3))}`], data: { ask, mass, f: roundTo(f, 1) } });
    const F = Math.ceil(f) + r.int(5, 60);
    if (ask === "net") return calc(r, { q: `${base} μ = ${mu}. A worker pushes it with a horizontal force of ${F} N. What is the net force on the crate, in newtons?`, exact: F - f, dp: 1, unit: "N", hints: ["Find the friction force first.", "Net force = push − friction."], steps: [`f = ${mu} × ${mass} × 9.8 = ${fmt(roundTo(f, 2))} N`, `Net = ${F} − ${fmt(roundTo(f, 2))} = ${fmt(roundTo(F - f, 2))} N`], data: { ask, mass, mu, F } });
    return calc(r, { q: `${base} μ = ${mu}. A worker pushes it with a horizontal force of ${F} N. What is its acceleration, in m/s²?`, exact: (F - f) / mass, dp: 2, unit: "m/s²", hints: ["Net force = push − friction.", "a = F_net ÷ m"], steps: [`f = ${fmt(roundTo(f, 2))} N, net = ${fmt(roundTo(F - f, 2))} N`, `a = ${fmt(roundTo(F - f, 2))} ÷ ${mass} = ${fmt(roundTo((F - f) / mass, 3))}`], data: { ask, mass, mu, F } });
  },
};

const IC_TRAITS = [
  { kind: "incomplete", org: "snapdragon flowers", A: "red", B: "white", AB: "pink", a: "R", b: "W" },
  { kind: "incomplete", org: "four-o'clock flowers", A: "red", B: "white", AB: "pink", a: "R", b: "W" },
  { kind: "codominant", org: "cattle coats", A: "red", B: "white", AB: "roan (red and white hairs mixed)", a: "R", b: "W" },
  { kind: "codominant", org: "chickens", A: "black", B: "white", AB: "speckled black and white", a: "B", b: "W" },
];
G["sc2.incomplete"] = {
  lesson: "# Incomplete dominance and codominance\n\nNot every allele is fully dominant. In **incomplete dominance** the heterozygote shows a **blend**: a red snapdragon (RR) crossed with a white one (WW) gives all pink (RW) offspring.\n\nIn **codominance** both alleles show **fully and separately**: in some cattle, RR is red, WW is white and RW is **roan**, with red and white hairs mixed. Human AB blood type is another codominant example.\n\nIn both cases each genotype has its own phenotype, so phenotype ratios match genotype ratios. Crossing two pink snapdragons (RW × RW) gives 1 red : 2 pink : 1 white. Try the *Punnett squares* lab.",
  gen(r, level) {
    const t = r.pick(IC_TRAITS);
    const gts = [t.a + t.a, t.a + t.b, t.b + t.b];
    const pheno = { [gts[0]]: t.A, [gts[1]]: t.AB, [gts[2]]: t.B };
    const p1 = level <= 1 ? gts[0] : r.pick(gts), p2 = level <= 1 ? gts[2] : level === 2 ? gts[1] : r.pick(gts);
    const kids = [];
    for (const x of p1) for (const y of p2) kids.push([x, y].sort((u, v) => (u === t.a ? -1 : v === t.a ? 1 : 0)).join(""));
    const want = r.pick(gts);
    const cnt = kids.filter((k) => k === want).length;
    const pct = cnt * 25;
    return numP({ q: `In ${t.org}, ${t.kind === "incomplete" ? "colour shows incomplete dominance" : "colour is codominant"}: ${gts[0]} is ${t.A}, ${gts[1]} is ${t.AB} and ${gts[2]} is ${t.B}.\n\nA ${pheno[p1]} parent (${p1}) is crossed with a ${pheno[p2]} parent (${p2}). What percent of the offspring are expected to be **${pheno[want]}**?`, a: numX(pct, "%"), unit: "%",
      hints: ["Draw a 2 × 2 Punnett square.", `Count the boxes that are ${want}.`], steps: [`Offspring: ${kids.join(", ")}.`, `${cnt} of 4 boxes are ${want}: ${pct}%.`, `**Answer:** ${pct}%`], data: { p1, p2, want, a: t.a, b: t.b } });
  },
};

G["sc2.harmonics"] = {
  lesson: "# Standing waves on a string\n\nPluck a guitar string fixed at both ends and waves reflect back and forth, forming **standing waves**. Both ends must be **nodes** (points that do not move), so only certain wavelengths fit: $\\lambda_n = \\dfrac{2L}{n}$ for $n = 1, 2, 3, \\ldots$\n\nUsing $v = f\\lambda$, the allowed frequencies are $f_n = \\dfrac{nv}{2L}$. The lowest, $f_1 = \\dfrac{v}{2L}$, is the **fundamental**; the others are whole-number multiples called **harmonics**: $f_n = n f_1$.\n\nShortening the string (pressing a fret) or tightening it (raising $v$) raises the pitch. Try the *Waves on a string & sound* lab.",
  gen(r, level) {
    const Lm = r.pick([0.5, 0.6, 0.65, 0.8, 1, 1.2, 1.5, 2]);
    const v = r.int(10, 60) * 10;
    const n = level <= 1 ? 1 : r.int(2, L(level, [1, 3, 4, 5, 6]));
    const ask = L(level, ["f", "f", "lam", r.pick(["f", "lam", "v"]), r.pick(["v", "fn"])]);
    const base = `A string ${fmt(Lm)} m long is fixed at both ends.`;
    if (ask === "lam") return calc(r, { q: `${base} What is the wavelength of the harmonic n = ${n}, in metres?`, exact: (2 * Lm) / n, dp: 3, unit: "m", hints: ["λₙ = 2L ÷ n"], steps: [`λ = 2 × ${fmt(Lm)} ÷ ${n} = ${fmt(roundTo((2 * Lm) / n, 4))}`], data: { ask, Lm, n } });
    if (ask === "v") { const f1 = v / (2 * Lm); return calc(r, { q: `${base} Its fundamental frequency is ${fmt(roundTo(f1, 2))} Hz. What is the wave speed on the string, in m/s?`, exact: roundTo(f1, 2) * 2 * Lm, dp: 1, unit: "m/s", hints: ["f₁ = v ÷ 2L, so v = 2L f₁"], steps: [`v = 2 × ${fmt(Lm)} × ${fmt(roundTo(f1, 2))} = ${fmt(roundTo(roundTo(f1, 2) * 2 * Lm, 2))}`], data: { ask, Lm, f1: roundTo(f1, 2) } }); }
    if (ask === "fn") { const f1 = roundTo(v / (2 * Lm), 2); return calc(r, { q: `${base} Its fundamental frequency is ${fmt(f1)} Hz. What is the frequency of harmonic n = ${n}, in Hz?`, exact: n * f1, dp: 1, unit: "Hz", hints: ["fₙ = n f₁"], steps: [`${n} × ${fmt(f1)} = ${fmt(n * f1)}`], data: { ask, f1, n } }); }
    return calc(r, { q: `${base} Waves travel along it at ${v} m/s. What is the frequency of harmonic n = ${n}, in Hz?`, exact: (n * v) / (2 * Lm), dp: 1, unit: "Hz", hints: ["fₙ = nv ÷ 2L"], steps: [`f = ${n} × ${v} ÷ (2 × ${fmt(Lm)}) = ${fmt(roundTo((n * v) / (2 * Lm), 3))}`], data: { ask, Lm, v, n } });
  },
};

/* =================================================================== GRADE 11 */
const GAS_RXNS = [
  { eq: "N₂ + 3H₂ → 2NH₃", sp: ["N₂", "H₂", "NH₃"], c: [1, 3, 2] },
  { eq: "2H₂ + O₂ → 2H₂O (steam)", sp: ["H₂", "O₂", "H₂O"], c: [2, 1, 2] },
  { eq: "2CO + O₂ → 2CO₂", sp: ["CO", "O₂", "CO₂"], c: [2, 1, 2] },
  { eq: "2SO₂ + O₂ → 2SO₃", sp: ["SO₂", "O₂", "SO₃"], c: [2, 1, 2] },
  { eq: "H₂ + Cl₂ → 2HCl", sp: ["H₂", "Cl₂", "HCl"], c: [1, 1, 2] },
];
const GAS_M = [["O₂", 32.0], ["CO₂", 44.0], ["N₂", 28.0], ["CH₄", 16.0], ["NH₃", 17.0], ["He", 4.0], ["Ar", 39.9]];
G["sc2.gasStoich"] = {
  lesson: "# Gas volumes at STP\n\nAt **STP** (0 °C and 1 atm), one mole of any ideal gas takes up about **22.4 L**. That makes gas calculations quick: $V = n \\times 22.4$ L/mol.\n\nTo go from mass to volume: grams → moles (divide by molar mass) → litres (× 22.4). For reacting gases measured at the same temperature and pressure, **volumes are in the same ratio as the coefficients** (Avogadro's law): in N₂ + 3H₂ → 2NH₃, 1 L of N₂ reacts with 3 L of H₂ to make 2 L of NH₃.\n\nExample: 8.0 g of O₂ (32.0 g/mol) is 0.25 mol, which fills 0.25 × 22.4 = 5.6 L at STP. Try the *Gas laws & states of matter* lab.",
  gen(r, level) {
    const ask = L(level, ["nToV", "vToN", "gToV", "ratio", r.pick(["gToV", "ratio", "vToG"])]);
    if (ask === "ratio") {
      const rx = r.pick(GAS_RXNS);
      const [i, j] = r.sample([0, 1, 2], 2);
      const V = r.int(2, 60) * (level >= 5 ? 0.5 : 1);
      return calc(r, { q: `For the reaction ${rx.eq}, with all gases at the same temperature and pressure: what volume of ${rx.sp[j]} ${j === 2 ? "is produced" : "is needed"} when ${fmt(V)} L of ${rx.sp[i]} ${i === 2 ? "is produced" : "reacts"}? Give the answer in litres.`, exact: (V * rx.c[j]) / rx.c[i], dp: 1, unit: "L", hints: ["Gas volumes are in the ratio of the coefficients.", `${rx.sp[i]} : ${rx.sp[j]} = ${rx.c[i]} : ${rx.c[j]}`], steps: [`${fmt(V)} × ${rx.c[j]} ÷ ${rx.c[i]} = ${fmt(roundTo((V * rx.c[j]) / rx.c[i], 3))}`], data: { ask, V, ci: rx.c[i], cj: rx.c[j] } });
    }
    const [gas, M] = r.pick(GAS_M);
    if (ask === "nToV") { const n = r.int(1, 40) / 4; return calc(r, { q: `What volume does ${fmt(n)} mol of ${gas} occupy at STP? Use 22.4 L/mol.`, exact: n * 22.4, dp: 1, unit: "L", hints: ["V = n × 22.4 L/mol"], steps: [`${fmt(n)} × 22.4 = ${fmt(n * 22.4)}`], data: { ask, n } }); }
    if (ask === "vToN") { const V = r.int(5, 200) / 2; return calc(r, { q: `How many moles of ${gas} are in ${fmt(V)} L at STP? Use 22.4 L/mol.`, exact: V / 22.4, dp: 3, unit: "mol", hints: ["n = V ÷ 22.4"], steps: [`${fmt(V)} ÷ 22.4 = ${fmt(roundTo(V / 22.4, 4))}`], data: { ask, V } }); }
    if (ask === "vToG") { const V = r.int(5, 100) / 2; return calc(r, { q: `What is the mass of ${fmt(V)} L of ${gas} at STP? Molar mass = ${M} g/mol; use 22.4 L/mol.`, exact: (V / 22.4) * M, dp: 2, unit: "g", hints: ["Litres → moles: ÷ 22.4", "Moles → grams: × molar mass"], steps: [`n = ${fmt(V)} ÷ 22.4 = ${fmt(roundTo(V / 22.4, 4))} mol`, `m = ${fmt(roundTo(V / 22.4, 4))} × ${M} = ${fmt(roundTo((V / 22.4) * M, 3))} g`], data: { ask, V, M } }); }
    const g = r.int(2, 120);
    return calc(r, { q: `What volume does ${g} g of ${gas} occupy at STP? Molar mass = ${M} g/mol; use 22.4 L/mol.`, exact: (g / M) * 22.4, dp: 2, unit: "L", hints: ["Grams → moles: ÷ molar mass", "Moles → litres: × 22.4"], steps: [`n = ${g} ÷ ${M} = ${fmt(roundTo(g / M, 4))} mol`, `V = ${fmt(roundTo(g / M, 4))} × 22.4 = ${fmt(roundTo((g / M) * 22.4, 3))} L`], data: { ask, g, M } });
  },
};

const FUELS = [
  { name: "methane", f: "CH₄", M: 16.04, dH: 890 },
  { name: "propane", f: "C₃H₈", M: 44.1, dH: 2220 },
  { name: "hydrogen", f: "H₂", M: 2.02, dH: 286 },
  { name: "ethanol", f: "C₂H₅OH", M: 46.07, dH: 1367 },
  { name: "glucose", f: "C₆H₁₂O₆", M: 180.16, dH: 2803 },
];
G["sc2.rxnHeat"] = {
  lesson: "# Heat from a reaction\n\nA thermochemical equation gives the **enthalpy change** $\\Delta H$ for the amounts written. For example, burning one mole of methane releases 890 kJ: $\\Delta H = -890$ kJ per mole of CH₄ (negative = exothermic).\n\nHeat scales with the amount: **q = n × |ΔH|**. Burn 2 mol of methane and 1780 kJ is released. If you are given grams, convert to moles first with the molar mass.\n\nThis is how fuel energy values are compared: per gram, hydrogen releases far more energy than methane or propane, which is why it is used as a rocket fuel. Try the *Balancing equations* lab.",
  gen(r, level) {
    const fu = r.pick(FUELS);
    const ask = L(level, ["mol", "mol", "g", "g", r.pick(["needG", "g"])]);
    const base = `Burning ${fu.name} (${fu.f}, molar mass ${fu.M} g/mol) has ΔH = −${fu.dH} kJ per mole of ${fu.name}.`;
    if (ask === "mol") { const n = r.int(1, 20) / (level === 1 ? 1 : 4); return calc(r, { q: `${base} How much heat is released when ${fmt(n)} mol burns, in kJ?`, exact: n * fu.dH, dp: 1, unit: "kJ", hints: ["q = n × |ΔH|"], steps: [`${fmt(n)} × ${fu.dH} = ${fmt(n * fu.dH)}`], data: { ask, n, dH: fu.dH } }); }
    if (ask === "g") { const g = r.int(2, 200); return calc(r, { q: `${base} How much heat is released when ${g} g burns, in kJ?`, exact: (g / fu.M) * fu.dH, sf: 4, unit: "kJ", hints: ["Grams → moles first.", "Then q = n × |ΔH|"], steps: [`n = ${g} ÷ ${fu.M} = ${fmt(roundTo(g / fu.M, 4))} mol`, `q = ${fmt(roundTo(g / fu.M, 4))} × ${fu.dH} = ${fmt(roundTo((g / fu.M) * fu.dH, 2))} kJ`], data: { ask, g, M: fu.M, dH: fu.dH } }); }
    const q = r.int(5, 100) * 100;
    return calc(r, { q: `${base} What mass must burn to release ${q} kJ, in grams?`, exact: (q / fu.dH) * fu.M, dp: 2, unit: "g", hints: ["n = q ÷ |ΔH|", "mass = n × molar mass"], steps: [`n = ${q} ÷ ${fu.dH} = ${fmt(roundTo(q / fu.dH, 4))} mol`, `m = ${fmt(roundTo(q / fu.dH, 4))} × ${fu.M} = ${fmt(roundTo((q / fu.dH) * fu.M, 3))} g`], data: { ask, q, M: fu.M, dH: fu.dH } });
  },
};

const WORLDS = [["Earth", 5.97, 6.37], ["Mars", 0.642, 3.39], ["the Moon", 0.0735, 1.74], ["Venus", 4.87, 6.05], ["Mercury", 0.330, 2.44]];
G["sc2.surfaceG"] = {
  lesson: "# Gravity on other worlds\n\nNewton's law of gravitation, $F = \\dfrac{GMm}{r^2}$, gives the gravitational field strength at a planet's surface: $g = \\dfrac{GM}{r^2}$, with $G = 6.67 \\times 10^{-11}$ N·m²/kg², $M$ the planet's mass and $r$ its radius.\n\nTip for the arithmetic: if $M$ is given in units of $10^{24}$ kg and $r$ in units of $10^{6}$ m, then $g = 66.7 \\times \\dfrac{M}{r^2}$ m/s² (because $6.67 \\times 10^{-11} \\times 10^{24} / 10^{12} = 66.7$).\n\nFor Earth, $66.7 \\times 5.97 / 6.37^2 \\approx 9.8$ m/s². On the Moon it is about 1.6 m/s², which is why astronauts could bound around. Your **weight** is $mg$; your mass never changes. Try the *Orbits & gravity* lab.",
  gen(r, level) {
    let name, M, R;
    if (level <= 3) [name, M, R] = r.pick(WORLDS);
    else { name = `exoplanet ${r.pick(["Kepler-X", "Tau-4b", "Nova-7c", "Gliese-Q"])}`; M = roundTo(r.int(5, 400) / 10, 1); R = roundTo(r.int(20, 150) / 10, 1); }
    const g = (66.7 * M) / (R * R);
    const ask = level === 5 || (level === 3 && r.chance(0.5)) ? "weight" : "g";
    const base = `${cap(name)} has mass ${sci(M, 24)} kg and radius ${sci(R, 6)} m. Use G = ${sci(6.67, -11)} N·m²/kg².`;
    if (ask === "weight") { const mass = r.int(40, 120); return calc(r, { q: `${base} What would a ${mass} kg astronaut weigh there, in newtons?`, exact: mass * g, dp: 0, unit: "N", hints: ["g = GM ÷ r² = 66.7 × M ÷ r² (M in 10²⁴ kg, r in 10⁶ m)", "Weight = mg"], steps: [`g = 66.7 × ${M} ÷ ${R}² = ${fmt(roundTo(g, 3))} m/s²`, `W = ${mass} × ${fmt(roundTo(g, 3))} = ${fmt(roundTo(mass * g, 1))} N`], data: { ask, M, R, mass } }); }
    return calc(r, { q: `${base} What is the gravitational field strength g at its surface, in m/s²?`, exact: g, dp: 2, unit: "m/s²", hints: ["g = GM ÷ r²", "With these units, g = 66.7 × M ÷ r²."], steps: [`g = ${m("6.67 \\times 10^{-11}")} × ${m(sci(M, 24))} ÷ (${m(sci(R, 6))})²`, `= 66.7 × ${M} ÷ ${fmt(roundTo(R * R, 4))} = ${fmt(roundTo(g, 3))}`], data: { ask, M, R } });
  },
};

// oxidation numbers: species, central atom, count, charge. Others use fixed values (H +1, O -2, F -1, Cl -1 (non-central), Na/K +1, Ca +2)
export const OX_SPECIES = [
  ["SO4", -2, "S"], ["SO3", -2, "S"], ["H2SO4", 0, "S"], ["NO3", -1, "N"], ["NO2", -1, "N"], ["NH3", 0, "N"], ["NH4", 1, "N"], ["MnO4", -1, "Mn"],
  ["Cr2O7", -2, "Cr"], ["CrO4", -2, "Cr"], ["ClO4", -1, "Cl"], ["ClO3", -1, "Cl"], ["ClO", -1, "Cl"], ["PO4", -3, "P"], ["CO3", -2, "C"], ["CH4", 0, "C"],
  ["CO2", 0, "C"], ["Fe2O3", 0, "Fe"], ["KMnO4", 0, "Mn"], ["K2Cr2O7", 0, "Cr"], ["HNO3", 0, "N"], ["N2O5", 0, "N"], ["P4O10", 0, "P"], ["SO2", 0, "S"],
  ["H2S", 0, "S"], ["NaClO3", 0, "Cl"], ["CaCO3", 0, "C"], ["SF6", 0, "S"], ["N2O", 0, "N"], ["CO", 0, "C"], ["H3PO4", 0, "P"], ["KNO2", 0, "N"],
];
const FIXED_OX = { H: 1, O: -2, F: -1, Cl: -1, Na: 1, K: 1, Ca: 2 };
function parseF(f) { const out = {}; const re = /([A-Z][a-z]?)(\d*)/g; let mt; while ((mt = re.exec(f))) out[mt[1]] = (out[mt[1]] || 0) + +(mt[2] || 1); return out; }
const ionShow = (f, q) => chemTex(f).replace(/\$$/, q === 0 ? "$" : `^{${Math.abs(q) === 1 ? "" : Math.abs(q)}${q > 0 ? "+" : "-"}}$`);
G["sc2.oxNum"] = {
  lesson: "# Oxidation numbers\n\nAn **oxidation number** is the charge an atom would have if all its bonds were ionic. They help track electrons in redox reactions.\n\nRules: an element on its own is 0. In compounds, **H is +1** (with nonmetals), **O is −2** (except in peroxides), **F is −1**, group 1 metals are +1 and group 2 metals are +2. The oxidation numbers in a neutral compound add up to **0**; in an ion they add up to the **ion's charge**.\n\nExample: in the sulfate ion SO₄²⁻, S + 4(−2) = −2, so S = +6. In permanganate MnO₄⁻ (the purple antiseptic), Mn is +7. Try the *Periodic table explorer* lab.",
  gen(r, level) {
    const pool = level <= 2 ? OX_SPECIES.filter((s) => Object.keys(parseF(s[0])).length === 2 && s[1] === 0) : level === 3 ? OX_SPECIES.filter((s) => Object.keys(parseF(s[0])).length === 2) : OX_SPECIES;
    const [f, q, c] = r.pick(pool);
    const counts = parseF(f);
    let others = 0;
    const parts = [];
    for (const [e, n] of Object.entries(counts)) if (e !== c) { others += FIXED_OX[e] * n; parts.push(`${n} × (${FIXED_OX[e] > 0 ? "+" : ""}${FIXED_OX[e]}) for ${e}`); }
    const x = (q - others) / counts[c];
    return numP({ q: `What is the oxidation number of **${c}** in ${ionShow(f, q)}?`, a: numX(x), prompt: `${c}:`,
      hints: ["H = +1, O = −2, F = −1, group 1 = +1, group 2 = +2.", `All oxidation numbers add up to ${q === 0 ? "0" : "the charge, " + q}.`],
      steps: [`Others: ${parts.join(", ")} = ${others}.`, `${counts[c]}x + (${others}) = ${q}, so x = ${x > 0 ? "+" : ""}${x}.`, `**Answer:** ${x > 0 ? "+" : ""}${x}`], data: { f, q, c } });
  },
};

const GENES = [["A", "a"], ["B", "b"], ["C", "c"], ["D", "d"]];
G["sc2.genProb"] = {
  lesson: "# Probability with several genes\n\nGenes on different chromosomes are inherited **independently** (Mendel's law of independent assortment). So you can treat each gene as its own small Punnett square and **multiply** the probabilities (the **product rule**).\n\nExample: AaBb × AaBb. The chance of aa is 1/4 and the chance of bb is 1/4, so the chance of aabb is 1/4 × 1/4 = 1/16. The chance of showing both dominant traits (A_B_) is 3/4 × 3/4 = 9/16.\n\nThis shortcut makes big crosses easy: a 3-gene cross would need a 64-box Punnett square, but just three quick multiplications. Try the *Punnett squares* lab.",
  gen(r, level) {
    const k = L(level, [2, 2, 2, 3, 3]);
    const genes = GENES.slice(0, k);
    const pick = () => r.pick(["hom-dom", "het", "het", "hom-rec"]);
    const geno = (g, t) => (t === "hom-dom" ? g[0] + g[0] : t === "het" ? g[0] + g[1] : g[1] + g[1]);
    const p1 = genes.map((g) => geno(g, level <= 2 ? "het" : pick())), p2 = genes.map((g) => geno(g, level <= 2 ? "het" : pick()));
    const mode = level === 1 ? "geno" : r.pick(["geno", "pheno"]);
    let n = 1, d = 1;
    const target = [], parts = [];
    genes.forEach((g, i) => {
      const kids = [];
      for (const x of p1[i]) for (const y of p2[i]) kids.push(x + y);
      if (mode === "geno") {
        const opts = [g[0] + g[0], g[0] + g[1], g[1] + g[1]].filter((o) => kids.some((kk) => [...kk].sort().join("") === [...o].sort().join("")));
        const t = r.pick(opts);
        const c = kids.filter((kk) => [...kk].sort().join("") === [...t].sort().join("")).length;
        target.push(t); parts.push(`P(${t}) = ${c}/4`); n *= c; d *= 4;
      } else {
        const dom = r.chance(0.6);
        const c = kids.filter((kk) => (dom ? kk.includes(g[0]) : !kk.includes(g[0]))).length;
        if (c === 0) { const c2 = kids.filter((kk) => (!dom ? kk.includes(g[0]) : !kk.includes(g[0]))).length; target.push(!dom ? `${g[0]}_` : g[1] + g[1]); parts.push(`P(${!dom ? `${g[0]}_` : g[1] + g[1]}) = ${c2}/4`); n *= c2; d *= 4; }
        else { target.push(dom ? `${g[0]}_` : g[1] + g[1]); parts.push(`P(${dom ? `${g[0]}_` : g[1] + g[1]}) = ${c}/4`); n *= c; d *= 4; }
      }
    });
    const gg = gcd(n, d);
    const what = mode === "geno" ? `have the genotype **${target.join("")}**` : `show the phenotype **${target.join(" ")}** (a letter followed by _ means at least one dominant allele)`;
    return { q: `The genes are on different chromosomes. In the cross **${p1.join("")} × ${p2.join("")}**, what is the probability that an offspring will ${what}? Give a fraction.`, a: { kind: "frac", n: n / gg, d: d / gg }, keypad: "frac",
      hints: ["Treat each gene separately with a small Punnett square.", "Multiply the probabilities (product rule)."], steps: [parts.join(", ") + ".", `Product = ${n}/${d} = ${n / gg}/${d / gg}.`, `**Answer:** ${n / gg}/${d / gg}`], data: { p1, p2, target, mode } };
  },
};

/* =================================================================== GRADE 12 */
G["sc2.workFriction"] = {
  lesson: "# Work, energy and friction\n\nThe **work–energy theorem** says the net work done on an object equals its change in kinetic energy: $W_{net} = \\Delta KE$.\n\nWhen a sliding object is slowed only by kinetic friction on a level surface, friction does negative work $-\\mu mg d$. Setting this equal to the KE lost gives the **stopping distance** $d = \\dfrac{v_0^2}{2\\mu g}$ (the mass cancels!) and the speed after sliding a distance $d$: $v = \\sqrt{v_0^2 - 2\\mu g d}$.\n\nThat is why stopping distance grows with the **square** of speed and is much longer on ice (small μ). Try the *Energy skate park* lab.",
  gen(r, level) {
    const g = 9.8, v0 = r.int(3, 30), mu = r.int(5, 80) / 100, mass = r.int(1, 50);
    const dStop = (v0 * v0) / (2 * mu * g);
    const ask = L(level, ["stop", "stop", "work", "speed", r.pick(["mu", "speed"])]);
    const base = `A ${mass} kg block slides on a level floor with initial speed ${v0} m/s. Use g = 9.8 m/s².`;
    if (ask === "stop") return calc(r, { q: `${base} μ = ${mu}. How far does it slide before stopping, in metres?`, exact: dStop, dp: 2, unit: "m", hints: ["Friction's work removes all the KE.", "d = v₀² ÷ (2μg)"], steps: [`d = ${v0}² ÷ (2 × ${mu} × 9.8) = ${v0 * v0} ÷ ${fmt(roundTo(2 * mu * g, 4))} = ${fmt(roundTo(dStop, 3))}`], data: { ask, v0, mu, mass } });
    if (ask === "work") return calc(r, { q: `${base} It slides to a stop. How much work does friction do on it? Give the magnitude in joules.`, exact: 0.5 * mass * v0 * v0, dp: 1, unit: "J", hints: ["Friction removes all the kinetic energy.", "|W| = ½mv₀²"], steps: [`½ × ${mass} × ${v0}² = ${fmt(0.5 * mass * v0 * v0)}`], data: { ask, v0, mass } });
    if (ask === "mu") { const d = roundTo(dStop, 1); return calc(r, { q: `${base} It slides ${fmt(d)} m before stopping. What is the coefficient of kinetic friction?`, exact: (v0 * v0) / (2 * g * d), dp: 3, hints: ["μ = v₀² ÷ (2gd)"], steps: [`μ = ${v0 * v0} ÷ (2 × 9.8 × ${fmt(d)}) = ${fmt(roundTo((v0 * v0) / (2 * g * d), 4))}`], data: { ask, v0, d } }); }
    const d = roundTo(dStop * r.int(2, 8) / 10, 1);
    const v = Math.sqrt(v0 * v0 - 2 * mu * g * d);
    return calc(r, { q: `${base} μ = ${mu}. What is its speed after sliding ${fmt(d)} m, in m/s?`, exact: v, dp: 2, unit: "m/s", hints: ["v² = v₀² − 2μgd"], steps: [`v = √(${v0 * v0} − 2 × ${mu} × 9.8 × ${fmt(d)}) = √${fmt(roundTo(v * v, 3))} = ${fmt(roundTo(v, 3))}`], data: { ask, v0, mu, d } });
  },
};

G["sc2.pcr"] = {
  lesson: "# PCR: copying DNA\n\nThe **polymerase chain reaction (PCR)** copies a chosen piece of DNA over and over. Each **cycle** has three temperature steps: heat to separate the strands (about 95 °C), cool so short **primers** attach, then warm so a heat-tolerant **DNA polymerase** builds new strands.\n\nIdeally every cycle **doubles** the number of copies: after $n$ cycles, copies $= N_0 \\times 2^n$. Starting from one copy, 10 cycles give 1024 copies and 30 cycles give over a billion!\n\nPCR is used in medical tests that detect viruses, in forensic DNA profiling and in ancestry testing. Try the *Punnett squares* lab for inheritance, then imagine reading those genes with PCR.",
  gen(r, level) {
    const N0 = r.int(1, L(level, [1, 5, 10, 20, 50]));
    const ask = L(level, ["copies", "copies", "copies", "time", "cycles"]);
    if (ask === "cycles") {
      const target = r.pick([1000, 5000, 10000, 100000, 1000000]);
      let n = 0; while (N0 * 2 ** n < target) n++;
      return numP({ q: `A PCR starts with ${N0} cop${N0 === 1 ? "y" : "ies"} of a DNA segment and doubles every cycle. What is the **fewest** number of cycles needed to reach at least ${target.toLocaleString("en-US")} copies?`, a: numX(n), hints: ["Copies = N₀ × 2ⁿ.", "Try doubling until you pass the target (or use logarithms)."], steps: [`${N0} × 2^${n - 1} = ${(N0 * 2 ** (n - 1)).toLocaleString("en-US")} (too few); ${N0} × 2^${n} = ${(N0 * 2 ** n).toLocaleString("en-US")}.`, `**Answer:** ${n}`], data: { N0, target, ask } });
    }
    const n = r.int(3, L(level, [8, 10, 15, 15, 20]));
    if (ask === "time") {
      const per = r.pick([2, 3, 4, 5]);
      const nc = r.int(10, 35);
      return numP({ q: `Each PCR cycle takes ${per} minutes. How many minutes do ${nc} cycles take, and how many copies would 1 starting copy become? Enter the **minutes**.`, a: numX(per * nc, "min"), unit: "min", hints: ["Time = cycles × minutes per cycle."], steps: [`${nc} × ${per} = ${per * nc} min (and 2^${nc} = ${(2 ** nc).toLocaleString("en-US")} copies).`, `**Answer:** ${per * nc} min`], data: { per, nc, ask } });
    }
    const c = N0 * 2 ** n;
    return numP({ q: `A PCR starts with ${N0} cop${N0 === 1 ? "y" : "ies"} of a DNA segment. Assuming the amount doubles every cycle, how many copies are there after ${n} cycles?`, a: numX(c), hints: ["Each cycle doubles the number of copies.", `Copies = ${N0} × 2^${n}`], steps: [`2^${n} = ${(2 ** n).toLocaleString("en-US")}`, `${N0} × ${(2 ** n).toLocaleString("en-US")} = ${c.toLocaleString("en-US")}`, `**Answer:** ${c.toLocaleString("en-US")}`], data: { N0, n, ask } });
  },
};

/* =================================================================== COLLEGE: ORGANIC */
const FG = [
  ["CH₃CH₂OH", "alcohol"], ["CH₃CH₂CH₂OH", "alcohol"], ["CH₃CHO", "aldehyde"], ["CH₃CH₂CHO", "aldehyde"], ["CH₃COCH₃", "ketone"], ["CH₃COCH₂CH₃", "ketone"],
  ["CH₃COOH", "carboxylic acid"], ["CH₃CH₂COOH", "carboxylic acid"], ["CH₃COOCH₂CH₃", "ester"], ["HCOOCH₃", "ester"], ["CH₃CH₂NH₂", "amine"], ["(CH₃)₂NH", "amine"],
  ["CH₃CONH₂", "amide"], ["CH₃OCH₃", "ether"], ["CH₃CH₂OCH₂CH₃", "ether"], ["CH₃CH₂Cl", "haloalkane"], ["CH₃Br", "haloalkane"], ["CH₂=CH₂", "alkene"], ["CH₃CH=CH₂", "alkene"],
  ["HC≡CH", "alkyne"], ["CH₃C≡CH", "alkyne"], ["CH₃CN", "nitrile"], ["CH₃SH", "thiol"],
];
const FG_NAMES = [...new Set(FG.map((x) => x[1]))];
const FG_TELL = { alcohol: "–OH on a carbon with no C=O", aldehyde: "–CHO: C=O at the end of the chain, bonded to an H", ketone: "C=O between two carbons", "carboxylic acid": "–COOH", ester: "–COO– linking two carbon groups", amine: "N bonded to carbon (and H), no C=O", amide: "N bonded directly to a C=O carbon", ether: "O between two carbons", haloalkane: "a halogen (F, Cl, Br, I) on a carbon", alkene: "a C=C double bond", alkyne: "a C≡C triple bond", nitrile: "–C≡N", thiol: "–SH" };
G["sc2.funcGroup"] = {
  lesson: "# Functional groups\n\nOrganic molecules are built on carbon skeletons, but their chemistry is mostly decided by **functional groups**: small groups of atoms that react in characteristic ways.\n\nKey groups: **alcohol** R–OH; **ether** R–O–R; **aldehyde** R–CHO; **ketone** R–CO–R; **carboxylic acid** R–COOH; **ester** R–COO–R; **amine** R–NH₂; **amide** R–CONH₂; **haloalkane** R–X; **alkene** C=C; **alkyne** C≡C; **nitrile** R–C≡N; **thiol** R–SH.\n\nIn a condensed formula look carefully at what the O or N is attached to: CH₃COOH (vinegar's acetic acid) has C=O and O–H on the same carbon, so it is an acid, not an alcohol plus a ketone. Esters such as ethyl acetate give fruity smells. Try the *Molecule builder* lab.",
  gen(r, level) {
    const [f, grp] = r.pick(FG);
    return mcProblem(r, { q: `Which functional group does **${f}** contain?`, correct: grp, wrongs: FG_NAMES.filter((x) => x !== grp), n: L(level, [3, 4, 4, 5, 6]),
      hints: ["Look at what the O, N, S or halogen is bonded to.", "C=O plus O on the same carbon means acid or ester."], steps: [`${f} has ${FG_TELL[grp]}: **${grp}**.`, `**Answer:** ${grp}`], data: { f } });
  },
};

// alkanes: main chain n, substituents [{p, t: 1 (methyl) | 2 (ethyl)}] numbered from the left as drawn
const ROOT = ["", "meth", "eth", "prop", "but", "pent", "hex", "hept", "oct", "non", "dec"];
const MULT = ["", "", "di", "tri", "tetra"];
const SUBN = { 1: "methyl", 2: "ethyl" };
export function alkaneName(n, subs) {
  if (!subs.length) return ROOT[n] + "ane";
  const fwd = subs.map((s) => ({ p: s.p, t: s.t })), rev = subs.map((s) => ({ p: n + 1 - s.p, t: s.t }));
  const loc = (arr) => arr.map((s) => s.p).sort((a, b) => a - b);
  const cmp = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
  let use = fwd;
  const c = cmp(loc(fwd), loc(rev));
  if (c > 0) use = rev;
  else if (c === 0) {
    // tie: give the lower number to the group cited first alphabetically (ethyl before methyl)
    const first = (arr) => arr.filter((s) => s.t === 2).map((s) => s.p).sort((a, b) => a - b);
    if (cmp(first(rev), first(fwd)) < 0) use = rev;
  }
  const parts = [2, 1].filter((t) => use.some((s) => s.t === t)).map((t) => {
    const ps = use.filter((s) => s.t === t).map((s) => s.p).sort((a, b) => a - b);
    return `${ps.join(",")}-${MULT[ps.length]}${SUBN[t]}`;
  });
  return parts.join("-") + ROOT[n] + "ane";
}
const H3 = "CH₃", H2 = "CH₂";
export function alkaneCondensed(n, subs) {
  const out = [];
  for (let i = 1; i <= n; i++) {
    const here = subs.filter((s) => s.p === i);
    const hs = (i === 1 || i === n ? 3 : 2) - here.length;
    const grp = here.map((s) => (s.t === 1 ? "(CH₃)" : "(CH₂CH₃)"));
    const counts = {};
    for (const g of grp) counts[g] = (counts[g] || 0) + 1;
    const br = Object.entries(counts).map(([g, k]) => (k > 1 ? g + "₂" : g)).join("");
    out.push((hs === 0 ? "C" : hs === 1 ? "CH" : hs === 2 ? H2 : H3) + br);
  }
  return out.join("–");
}
function randomAlkane(r, level) {
  for (let t = 0; t < 200; t++) {
    const n = r.int(L(level, [3, 4, 5, 5, 6]), L(level, [5, 6, 7, 8, 8]));
    const k = r.int(L(level, [1, 1, 1, 2, 2]), L(level, [1, 2, 2, 3, 4]));
    const subs = [];
    const free = {}; // remaining H capacity
    for (let i = 2; i < n; i++) free[i] = 2;
    let ok = true;
    for (let j = 0; j < k; j++) {
      const ethylOK = level >= 3 && n >= 5;
      const tt = ethylOK && r.chance(0.3) && !subs.some((s) => s.t === 2) ? 2 : 1;
      const p = tt === 2 ? r.int(3, n - 2) : r.int(2, n - 1);
      if (!free[p]) { ok = false; break; }
      free[p]--; subs.push({ p, t: tt });
    }
    if (!ok || !subs.length) continue;
    const eth = subs.find((s) => s.t === 2);
    if (eth && ((eth.p === 3 && subs.some((s) => s.p === 2)) || (eth.p === n - 2 && subs.some((s) => s.p === n - 1)))) continue;
    if (eth && subs.filter((s) => s.p === eth.p).length > 1) continue; // keep ethyl carbons simple
    return { n, subs };
  }
  return { n: 4, subs: [{ p: 2, t: 1 }] };
}
const nCarb = (n, subs) => n + sum(subs.map((s) => s.t));
G["sc2.alkaneName"] = {
  lesson: "# Naming alkanes (IUPAC)\n\n1. Find the **longest continuous carbon chain**: this is the parent (meth-, eth-, prop-, but-, pent-, hex-, hept-, oct- + **-ane**).\n2. Number the chain from the end that gives the **substituents the lowest locants** (compare the sets at the first point of difference). If there is a tie, the group that comes first alphabetically gets the lower number.\n3. Name the branches: **methyl** (–CH₃), **ethyl** (–CH₂CH₃). Use **di-, tri-, tetra-** for repeats, and put each locant in, e.g. 2,2-dimethyl.\n4. List branches **alphabetically** (ignore di/tri when alphabetising), with commas between numbers and hyphens between numbers and words.\n\nExamples: CH₃–CH(CH₃)–CH₃ is 2-methylpropane (isobutane, a refrigerant), and CH₃–C(CH₃)₂–CH₂–CH₃ is 2,2-dimethylbutane. Try the *Molecule builder* lab.",
  gen(r, level) {
    const { n, subs } = randomAlkane(r, level);
    const correct = alkaneName(n, subs);
    const wr = new Set();
    const good = alkaneNameSubs(n, subs);
    wr.add(rawName(n, good.map((x) => ({ p: n + 1 - x.p, t: x.t })))); // numbered from the wrong end
    if (nCarb(n, subs) <= 10) wr.add(rawName(nCarb(n, subs), [])); // counted every carbon as the chain
    wr.add(correct.replace(/(\d)(,\d)+-(di|tri|tetra)/g, "$1-$3")); // locant written only once
    if (n > 4) wr.add(rawName(n - 1, subs.filter((s) => s.p < n - 1)));
    wr.add(rawName(n + 1, subs));
    wr.add(correct.replace(/ane$/, "ene"));
    wr.delete(correct);
    return mcProblem(r, { q: `What is the IUPAC name of this alkane?\n\n**${alkaneCondensed(n, subs)}**`, correct, wrongs: [...wr].filter((w) => w && w !== correct), n: L(level, [3, 4, 4, 5, 5]),
      hints: [`The longest chain here has ${n} carbons.`, "Number from the end nearer the first branch; list branches alphabetically."], steps: [`Parent chain: ${n} carbons → ${ROOT[n]}ane.`, `Branches and lowest locants give **${correct}**.`, `**Answer:** ${correct}`], data: { n, subs } });
  },
};
// name with the given numbering (no renumbering), used for distractors
function rawName(n, subs) {
  if (!subs.length) return ROOT[n] + "ane";
  const parts = [2, 1].filter((t) => subs.some((s) => s.t === t)).map((t) => { const ps = subs.filter((s) => s.t === t).map((s) => s.p).sort((a, b) => a - b); return `${ps.join(",")}-${MULT[ps.length]}${SUBN[t]}`; });
  return parts.join("-") + ROOT[n] + "ane";
}
function alkaneNameSubs(n, subs) { const nm = alkaneName(n, subs); return rawName(n, subs) === nm ? subs : subs.map((s) => ({ p: n + 1 - s.p, t: s.t })); }
// note: rawName lists locants sorted, so it matches alkaneName exactly when the numbering is the chosen one

const ROOTS2 = ["", "meth", "eth", "prop", "but", "pent", "hex", "hept", "oct"];
export function chainName(kind, n, k) {
  // kind "ene": double bond between C_k and C_k+1 ; kind "ol": OH on C_k. returns current IUPAC style name.
  if (kind === "ene") { const loc = Math.min(k, n - k); return n <= 3 ? `${ROOTS2[n]}ene` : `${ROOTS2[n]}-${loc}-ene`; }
  const loc = Math.min(k, n + 1 - k);
  return n <= 2 ? `${ROOTS2[n]}anol` : `${ROOTS2[n]}an-${loc}-ol`;
}
function chainCondensed(kind, n, k) {
  const out = [];
  if (kind === "ol") {
    if (n === 1) return "CH₃OH";
    const kk = k === 1 ? n : k; // draw a terminal OH on the right-hand carbon (same molecule)
    for (let i = 1; i <= n; i++) {
      const h = i === 1 || i === n ? 3 : 2;
      out.push(i === kk ? (h === 3 ? "CH₂OH" : "CH(OH)") : h === 3 ? H3 : H2);
    }
    return out.join("–");
  }
  for (let i = 1; i <= n; i++) {
    { let h = i === 1 || i === n ? 3 : 2; if (i === k || i === k + 1) h -= 1; out.push(h === 3 ? H3 : h === 2 ? H2 : h === 1 ? "CH" : "C"); }
  }
  if (kind === "ene") return out.map((s, i) => (i < n - 1 ? s + (i + 1 === k ? "=" : "–") : s)).join("");
  return out.join("–");
}
G["sc2.alkeneAlcohol"] = {
  lesson: "# Naming alkenes and alcohols\n\n**Alkenes** contain a C=C double bond; their names end in **-ene**. Number the chain from the end that gives the double bond the **lowest number** and put that number before -ene: CH₂=CH–CH₂–CH₃ is **but-1-ene**, CH₃–CH=CH–CH₃ is **but-2-ene** (older style: 1-butene, 2-butene). Ethene and propene need no number.\n\n**Alcohols** contain –OH; replace the final -e of the alkane with **-ol** and give the OH carbon the lowest number: CH₃–CH(OH)–CH₃ is **propan-2-ol** (rubbing alcohol). Methanol and ethanol need no number.\n\nEthene is the starting material for polyethylene plastic, and ethanol is the alcohol in drinks and some fuels. Try the *Molecule builder* lab.",
  gen(r, level) {
    const kind = r.pick(["ene", "ol"]);
    const n = kind === "ene" ? r.int(L(level, [2, 3, 4, 4, 5]), L(level, [4, 5, 6, 7, 8])) : r.int(L(level, [1, 2, 3, 3, 4]), L(level, [3, 5, 6, 7, 8]));
    const k = kind === "ene" ? r.int(1, n - 1) : r.int(1, n);
    const correct = chainName(kind, n, k);
    const wr = new Set();
    if (kind === "ene") { const loc = Math.min(k, n - k), hi = n - loc; if (n > 3 && hi !== loc) wr.add(`${ROOTS2[n]}-${hi}-ene`); wr.add(`${ROOTS2[n]}ane`); if (n > 3) wr.add(`${ROOTS2[n]}an-${Math.min(k, n + 1 - k)}-ol`); else wr.add(`${ROOTS2[n]}anol`); if (n < 8) wr.add(n + 1 <= 3 ? `${ROOTS2[n + 1]}ene` : `${ROOTS2[n + 1]}-${loc}-ene`); if (n > 2) wr.add(n - 1 <= 3 ? `${ROOTS2[n - 1]}ene` : `${ROOTS2[n - 1]}-${Math.min(loc, n - 2)}-ene`); wr.add(`${ROOTS2[n]}yne`); }
    else { const loc = Math.min(k, n + 1 - k), hi = n + 1 - loc; if (n > 2 && hi !== loc) wr.add(`${ROOTS2[n]}an-${hi}-ol`); wr.add(`${ROOTS2[n]}ane`); if (n >= 2) wr.add(n <= 3 ? `${ROOTS2[n]}ene` : `${ROOTS2[n]}-${Math.min(loc, n - 1)}-ene`); if (n < 8) wr.add(n + 1 <= 2 ? `${ROOTS2[n + 1]}anol` : `${ROOTS2[n + 1]}an-${loc}-ol`); wr.add(`${ROOTS2[n]}anal`); }
    wr.delete(correct);
    return mcProblem(r, { q: `What is the IUPAC name of\n\n**${chainCondensed(kind, n, k)}**?`, correct, wrongs: [...wr], n: L(level, [3, 3, 4, 4, 5]),
      hints: [`Count the carbons: ${n}.`, kind === "ene" ? "Give the double bond the lowest possible number." : "Give the OH carbon the lowest possible number."], steps: [`${n} carbons → ${ROOTS2[n]}-; ${kind === "ene" ? "C=C → -ene" : "–OH → -ol"}.`, `**Answer:** ${correct}`], data: { kind, n, k } });
  },
};

G["sc2.dou"] = {
  lesson: "# Degrees of unsaturation\n\nThe **degree of unsaturation** (DoU, also called the index of hydrogen deficiency) counts how many **rings plus π bonds** a molecule has. Each ring or double bond removes 2 H compared with the saturated chain $\\text{C}_n\\text{H}_{2n+2}$; a triple bond counts as 2.\n\nFor a formula $\\text{C}_c\\text{H}_h\\text{N}_n\\text{O}_o\\text{X}_x$ (X = halogen): $\\text{DoU} = \\dfrac{2c + 2 + n - h - x}{2}$. Oxygen and sulfur do not change it; treat halogens like H; each N adds one.\n\nExample: benzene, C₆H₆: (12 + 2 − 6)/2 = 4 (one ring + three C=C). A chemist who sees DoU = 4 in an unknown with 6+ carbons immediately suspects a benzene ring. Try the *Molecule builder* lab.",
  gen(r, level) {
    for (let t = 0; t < 100; t++) {
      const c = r.int(2, L(level, [6, 8, 10, 12, 14]));
      const d = r.int(0, Math.min(6, c));
      const nN = level >= 3 ? r.int(0, 2) : 0, nO = level >= 2 ? r.int(0, 3) : 0, nX = level >= 4 ? r.int(0, 2) : 0;
      const h = 2 * c + 2 + nN - nX - 2 * d;
      if (h < 0 || (h === 0 && nX === 0)) continue;
      const X = r.pick(["Cl", "Br"]);
      const f = `C${c}H${h}` + (nN ? `N${nN === 1 ? "" : nN}` : "") + (nO ? `O${nO === 1 ? "" : nO}` : "") + (nX ? `${X}${nX === 1 ? "" : nX}` : "");
      return numP({ q: `What is the degree of unsaturation (rings + π bonds) of ${chemTex(f.replace(/H0/, ""))}?`, a: numX(d), hints: ["DoU = (2C + 2 + N − H − X) ÷ 2", "Ignore O; count halogens like H."], steps: [`(2×${c} + 2 + ${nN} − ${h} − ${nX}) ÷ 2 = ${2 * c + 2 + nN - h - nX} ÷ 2 = ${d}`, `**Answer:** ${d}`], data: { c, h, nN, nO, nX } });
    }
    return numP({ q: `What is the degree of unsaturation of ${chemTex("C6H6")}?`, a: numX(4), hints: ["DoU = (2C + 2 − H) ÷ 2"], steps: ["(12 + 2 − 6) ÷ 2 = 4", "**Answer:** 4"], data: { c: 6, h: 6, nN: 0, nO: 0, nX: 0 } });
  },
};

export const ISOMER_COUNTS = { 1: 1, 2: 1, 3: 1, 4: 2, 5: 3, 6: 5, 7: 9 };
const ISO_NAMES = { 4: ["butane", "2-methylpropane"], 5: ["pentane", "2-methylbutane", "2,2-dimethylpropane"], 6: ["hexane", "2-methylpentane", "3-methylpentane", "2,2-dimethylbutane", "2,3-dimethylbutane"], 7: ["heptane", "2-methylhexane", "3-methylhexane", "2,2-dimethylpentane", "2,3-dimethylpentane", "2,4-dimethylpentane", "3,3-dimethylpentane", "3-ethylpentane", "2,2,3-trimethylbutane"] };
G["sc2.isomers"] = {
  lesson: "# Structural isomers of alkanes\n\n**Structural (constitutional) isomers** have the same molecular formula but atoms connected in different orders. Alkanes $\\text{C}_n\\text{H}_{2n+2}$ with four or more carbons can branch, so they have isomers.\n\nC₄H₁₀ has **2** (butane and 2-methylpropane), C₅H₁₂ has **3** (pentane, 2-methylbutane, 2,2-dimethylpropane), C₆H₁₄ has **5** and C₇H₁₆ has **9**. The number grows very fast: C₂₀H₄₂ has over 366 000!\n\nIsomers have different properties: branched alkanes have lower boiling points and burn more smoothly in engines, which is why 2,2,4-trimethylpentane defines the 100 point of the octane rating. Try the *Molecule builder* lab.",
  gen(r, level) {
    if (level >= 3 && r.chance(0.6)) {
      const n = r.pick([5, 6, 7]);
      const correct = r.pick(ISO_NAMES[n].slice(1));
      const others = Object.entries(ISO_NAMES).filter(([k]) => +k !== n).flatMap(([, v]) => v);
      return mcProblem(r, { q: `Which compound is a structural isomer of ${ISO_NAMES[n][0]} (${sub(`C${n}H${2 * n + 2}`)})?`, correct, wrongs: others, n: L(level, [3, 3, 4, 4, 5]),
        hints: ["Count the carbons in each name: parent chain plus branches.", `You need ${n} carbons in total.`], steps: [`${correct} has ${n} carbons, the same formula ${sub(`C${n}H${2 * n + 2}`)}, but a different structure.`, `**Answer:** ${correct}`], data: { n, mode: "which" } });
    }
    const n = level <= 2 ? r.int(4, 6) : r.int(3, 7);
    return numP({ q: `How many structural isomers have the formula ${sub(`C${n}H${2 * n + 2}`)}?`, a: numX(ISOMER_COUNTS[n]), hints: ["Start with the straight chain, then shorten it by one carbon and place branches.", "Make sure no two structures are the same molecule turned around."], steps: [n >= 4 ? `They are: ${ISO_NAMES[n].join(", ")}.` : "Only one arrangement is possible.", `**Answer:** ${ISOMER_COUNTS[n]}`], data: { n, mode: "count" } });
  },
};

/* =================================================================== COLLEGE: GENERAL CHEMISTRY */
const YIELD_RXNS = [
  { eq: "CaCO₃ → CaO + CO₂", R: "CaCO₃", MR: 100.09, P: "CaO", MP: 56.08, a: 1, b: 1 },
  { eq: "2Mg + O₂ → 2MgO", R: "Mg", MR: 24.31, P: "MgO", MP: 40.30, a: 2, b: 2 },
  { eq: "N₂ + 3H₂ → 2NH₃", R: "N₂", MR: 28.02, P: "NH₃", MP: 17.03, a: 1, b: 2 },
  { eq: "C₆H₁₂O₆ → 2C₂H₅OH + 2CO₂", R: "C₆H₁₂O₆", MR: 180.16, P: "C₂H₅OH", MP: 46.07, a: 1, b: 2 },
  { eq: "2H₂ + O₂ → 2H₂O", R: "H₂", MR: 2.02, P: "H₂O", MP: 18.02, a: 2, b: 2 },
  { eq: "4Fe + 3O₂ → 2Fe₂O₃", R: "Fe", MR: 55.85, P: "Fe₂O₃", MP: 159.70, a: 4, b: 2 },
];
G["sc2.percentYield"] = {
  lesson: "# Percent yield\n\nThe **theoretical yield** is the most product a reaction could make, calculated by stoichiometry from the limiting reactant. The **actual yield** is what you really collect. **Percent yield = actual ÷ theoretical × 100%.**\n\nTheoretical yield: grams of reactant → moles (÷ molar mass) → moles of product (× mole ratio from the coefficients) → grams of product (× molar mass).\n\nYields below 100% are normal: side reactions, incomplete reactions and product lost during filtering or transfer. Industrial chemists work hard to push yields up, because every lost percent costs money. Try the *Balancing equations* lab.",
  gen(r, level) {
    const rx = r.pick(YIELD_RXNS);
    const g = r.int(5, 200);
    const theo = (g / rx.MR) * (rx.b / rx.a) * rx.MP;
    const ask = L(level, ["theo", "theo", "pct", "pct", r.pick(["actual", "pct"])]);
    const base = `For ${rx.eq}, ${g} g of ${rx.R} (molar mass ${rx.MR} g/mol) reacts completely. Molar mass of ${rx.P} = ${rx.MP} g/mol.`;
    const tsteps = [`n(${rx.R}) = ${g} ÷ ${rx.MR} = ${fmt(roundTo(g / rx.MR, 4))} mol`, `n(${rx.P}) = ${fmt(roundTo(g / rx.MR, 4))} × ${rx.b}/${rx.a} = ${fmt(roundTo((g / rx.MR) * (rx.b / rx.a), 4))} mol`, `Theoretical = ${fmt(roundTo((g / rx.MR) * (rx.b / rx.a), 4))} × ${rx.MP} = ${fmt(roundTo(theo, 3))} g`];
    if (ask === "theo") return calc(r, { q: `${base} What is the theoretical yield of ${rx.P}, in grams?`, exact: theo, dp: 2, unit: "g", hints: ["grams → moles → mole ratio → grams"], steps: tsteps, data: { ask, g, ...rx } });
    const pct = r.int(50, 98);
    const actual = roundTo((theo * pct) / 100, 2);
    if (ask === "pct") return calc(r, { q: `${base} The chemist collects ${fmt(actual)} g of ${rx.P}. What is the percent yield?`, exact: (actual / theo) * 100, dp: 1, unit: "%", hints: ["Find the theoretical yield first.", "% yield = actual ÷ theoretical × 100"], steps: [...tsteps, `% = ${fmt(actual)} ÷ ${fmt(roundTo(theo, 3))} × 100 = ${fmt(roundTo((actual / theo) * 100, 2))}`], data: { ask, g, actual, ...rx } });
    return calc(r, { q: `${base} The percent yield is ${pct}%. What mass of ${rx.P} is actually collected, in grams?`, exact: (theo * pct) / 100, dp: 2, unit: "g", hints: ["Find the theoretical yield first.", "actual = % × theoretical"], steps: [...tsteps, `Actual = ${pct}% × ${fmt(roundTo(theo, 3))} = ${fmt(roundTo((theo * pct) / 100, 3))} g`], data: { ask, g, pct, ...rx } });
  },
};

const SOLUTES = [["glucose", 180.16, 1], ["sucrose", 342.30, 1], ["sodium chloride (NaCl)", 58.44, 2], ["calcium chloride (CaCl₂)", 110.98, 3], ["potassium bromide (KBr)", 119.0, 2]];
G["sc2.colligative"] = {
  lesson: "# Freezing-point depression and boiling-point elevation\n\nDissolved particles make a solvent harder to freeze and harder to boil. These **colligative properties** depend on the **number** of dissolved particles, not their identity.\n\n$\\Delta T_f = i K_f m$ and $\\Delta T_b = i K_b m$, where $m$ is the **molality** (mol solute per kg solvent), $i$ is the **van 't Hoff factor** (particles per formula unit: 1 for sugars, about 2 for NaCl, about 3 for CaCl₂, assuming complete dissociation), and for water $K_f = 1.86$ °C·kg/mol and $K_b = 0.512$ °C·kg/mol.\n\nThis is why roads are salted in winter (CaCl₂ works even better than NaCl because it gives three ions) and why antifreeze protects car engines. Try the *Concentration & molarity* lab.",
  gen(r, level) {
    const [name, M, i] = level <= 2 ? r.pick(SOLUTES.slice(0, 2)) : r.pick(SOLUTES);
    const g = r.int(10, 300), kg = r.pick([0.25, 0.5, 0.75, 1, 1.5, 2]);
    const molal = g / M / kg;
    const ask = L(level, ["m", "dTf", "fp", "fp", r.pick(["bp", "fp"])]);
    const base = `${g} g of ${name} (molar mass ${M} g/mol) is dissolved in ${fmt(kg)} kg of water. Assume i = ${i}${i > 1 ? " (complete dissociation)" : ""}.`;
    const ms = `m = ${g} ÷ ${M} ÷ ${fmt(kg)} = ${fmt(roundTo(molal, 4))} mol/kg`;
    if (ask === "m") return calc(r, { q: `${base} What is the molality of the solution, in mol/kg?`, exact: molal, dp: 3, unit: "mol/kg", hints: ["molality = moles of solute ÷ kg of solvent"], steps: [ms], data: { ask, g, M, kg, i } });
    if (ask === "dTf") return calc(r, { q: `${base} By how many °C is the freezing point lowered? Use Kf = 1.86 °C·kg/mol.`, exact: i * 1.86 * molal, dp: 2, unit: "°C", hints: ["ΔTf = i Kf m"], steps: [ms, `ΔTf = ${i} × 1.86 × ${fmt(roundTo(molal, 4))} = ${fmt(roundTo(i * 1.86 * molal, 3))}`], data: { ask, g, M, kg, i } });
    if (ask === "bp") return calc(r, { q: `${base} What is the boiling point of the solution at 1 atm, in °C? Use Kb = 0.512 °C·kg/mol (pure water boils at 100.00 °C).`, exact: 100 + i * 0.512 * molal, dp: 2, unit: "°C", hints: ["ΔTb = i Kb m", "Add ΔTb to 100 °C."], steps: [ms, `ΔTb = ${i} × 0.512 × ${fmt(roundTo(molal, 4))} = ${fmt(roundTo(i * 0.512 * molal, 3))}`, `bp = 100 + ${fmt(roundTo(i * 0.512 * molal, 3))}`], data: { ask, g, M, kg, i } });
    return calc(r, { q: `${base} What is the freezing point of the solution, in °C? Use Kf = 1.86 °C·kg/mol (pure water freezes at 0.00 °C).`, exact: -i * 1.86 * molal, dp: 2, unit: "°C", hints: ["ΔTf = i Kf m", "Freezing point = 0 − ΔTf"], steps: [ms, `ΔTf = ${i} × 1.86 × ${fmt(roundTo(molal, 4))} = ${fmt(roundTo(i * 1.86 * molal, 3))}`, `fp = 0 − ${fmt(roundTo(i * 1.86 * molal, 3))}`], data: { ask, g, M, kg, i } });
  },
};

G["sc2.weakAcid"] = {
  lesson: "# pH of a weak acid\n\nA weak acid HA only partly ionises: HA ⇌ H⁺ + A⁻, with $K_a = \\dfrac{[\\text{H}^+][\\text{A}^-]}{[\\text{HA}]}$.\n\nStart with concentration $C$ and let $x$ ionise: $K_a = \\dfrac{x^2}{C - x}$. If $x$ is tiny compared with $C$ (the **small-x approximation**, fine when x is under about 5% of C), then $K_a \\approx \\dfrac{x^2}{C}$, so $x = [\\text{H}^+] \\approx \\sqrt{K_a C}$ and pH $= -\\log x$. **Percent ionisation** $= x/C \\times 100\\%$.\n\nExample: 0.10 M acetic acid ($K_a = 1.8 \\times 10^{-5}$): $x = \\sqrt{1.8 \\times 10^{-6}} = 1.34 \\times 10^{-3}$ M, pH ≈ 2.87, much higher than the pH 1.00 of 0.10 M HCl. Try the *pH scale lab*.",
  gen(r, level) {
    for (let t = 0; t < 100; t++) {
      const mant = roundTo(r.int(10, 99) / 10, 1), e = -r.int(4, 7);
      const Ka = mant * 10 ** e;
      const C = r.pick([0.010, 0.020, 0.050, 0.10, 0.20, 0.25, 0.50, 1.0]);
      const x = Math.sqrt(Ka * C);
      if (x / C > 0.05) continue;
      const ask = L(level, ["pH", "pH", "pH", "pct", r.pick(["Ka", "pct", "pH"])]);
      const base = `A ${fmt(C)} M solution of a weak acid HA has ${m("K_a = " + sci(mant, e))}. Use the small-x approximation.`;
      if (ask === "pct") return calc(r, { q: `${base} What is the percent ionisation?`, exact: (x / C) * 100, sf: 3, unit: "%", hints: ["x = √(Ka·C)", "% = x ÷ C × 100"], steps: [`x = √(Ka × ${fmt(C)}) =${fmt(Number(x.toPrecision(4)))} M`, `% = ${fmt(Number(x.toPrecision(4)))} ÷ ${fmt(C)} × 100 = ${fmt(Number(((x / C) * 100).toPrecision(4)))}`], data: { ask, mant, e, C } });
      if (ask === "Ka") {
        const pH = roundTo(-Math.log10(x), 2);
        const H = 10 ** -pH;
        const KaEst = (H * H) / C;
        const ee = Math.floor(Math.log10(KaEst));
        const mm = KaEst / 10 ** ee;
        return calc(r, { q: `A ${fmt(C)} M solution of a weak acid has pH ${pH.toFixed(2)}. Using the small-x approximation, ${m("K_a \\approx [\\text{H}^+]^2 / C")}. Find ${m("K_a")} and give the number that multiplies ${m("10^{" + ee + "}")}, i.e. ${m("K_a = \\blank \\times 10^{" + ee + "}")}.`, exact: mm, dp: 2, hints: ["[H⁺] = 10^(−pH)", "Ka ≈ [H⁺]² ÷ C"], steps: [`[H⁺] = 10^(−${pH.toFixed(2)}) = ${fmt(Number(H.toPrecision(4)))} M`, `Ka ≈ (${fmt(Number(H.toPrecision(4)))})² ÷ ${fmt(C)} = ${fmt(roundTo(mm, 3))} × 10^${ee}`], data: { ask, C, pH, ee } });
      }
      return calc(r, { q: `${base} What is the pH?`, exact: -Math.log10(x), dp: 2, hints: ["[H⁺] = x ≈ √(Ka·C)", "pH = −log[H⁺]"], steps: [`x = √(Ka × ${fmt(C)}) = ${fmt(Number(x.toPrecision(4)))} M`, `pH = −log(${fmt(Number(x.toPrecision(4)))}) = ${fmt(roundTo(-Math.log10(x), 3))}`], data: { ask, mant, e, C } });
    }
    throw new Error("weakAcid: no case");
  },
};

const STRONG = [["HCl", "acid", 1], ["HNO₃", "acid", 1], ["HBr", "acid", 1], ["NaOH", "base", 1], ["KOH", "base", 1], ["Ba(OH)₂", "base", 2], ["Ca(OH)₂", "base", 2]];
G["sc2.strongPH"] = {
  lesson: "# pH of strong acids and bases\n\nStrong acids and bases ionise **completely**, so the ion concentration comes straight from the formula. For HCl, $[\\text{H}^+] = C$. For Ba(OH)₂, each unit releases **two** OH⁻, so $[\\text{OH}^-] = 2C$.\n\nThen pH $= -\\log[\\text{H}^+]$, pOH $= -\\log[\\text{OH}^-]$ and, at 25 °C, pH + pOH $= 14.00$.\n\nDilution lowers the concentration: $C_2 = C_1 V_1 / V_2$. Diluting a strong acid tenfold raises its pH by exactly 1 (until it gets close to 7). Example: 0.0050 M Ba(OH)₂ has [OH⁻] = 0.010 M, pOH = 2.00 and pH = 12.00. Try the *pH scale lab*.",
  gen(r, level) {
    const [f, kind, nIon] = level <= 2 ? r.pick(STRONG.filter((s) => s[2] === 1)) : r.pick(STRONG);
    const mant = r.pick([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8]), e = -r.int(2, 4);
    let C = mant * 10 ** e;
    let pre = `${fmt(Number(C.toPrecision(6)))} M ${f}`;
    let dil = null;
    if (level === 5) { const V1 = r.pick([10, 20, 25, 50]), V2 = V1 * r.pick([2, 4, 5, 10]); dil = { V1, V2 }; pre = `${V1} mL of ${fmt(Number(C.toPrecision(6)))} M ${f} is diluted with water to a total volume of ${V2} mL. The resulting solution`; C = (C * V1) / V2; }
    const ion = nIon * C;
    const pH = kind === "acid" ? -Math.log10(ion) : 14 + Math.log10(ion);
    const ask = level === 3 && kind === "base" ? "pOH" : "pH";
    const ans = ask === "pOH" ? 14 - pH : pH;
    return calc(r, { q: `${dil ? pre : "A solution of " + pre} at 25 °C${dil ? "" : ""}: what is its ${ask}? (Strong ${kind}; assume complete ionisation.)`, exact: ans, dp: 2, hints: [kind === "acid" ? "[H⁺] = C × (number of H⁺ released)" : `[OH⁻] = ${nIon} × C`, kind === "acid" ? "pH = −log[H⁺]" : "pOH = −log[OH⁻], pH = 14 − pOH"],
      steps: [...(dil ? [`C₂ = C₁V₁ ÷ V₂ = ${fmt(Number(C.toPrecision(6)))} M`] : []), `[${kind === "acid" ? "H⁺" : "OH⁻"}] = ${fmt(Number(ion.toPrecision(6)))} M`, kind === "acid" ? `pH = −log(${fmt(Number(ion.toPrecision(6)))}) = ${fmt(roundTo(pH, 3))}` : `pOH = ${fmt(roundTo(14 - pH, 3))}, pH = ${fmt(roundTo(pH, 3))}`], data: { mant, e, nIon, kind, ask, dil } });
  },
};

const TITR = [
  { eq: "HCl + NaOH → NaCl + H₂O", A: "HCl", B: "NaOH", a: 1, b: 1 },
  { eq: "H₂SO₄ + 2NaOH → Na₂SO₄ + 2H₂O", A: "H₂SO₄", B: "NaOH", a: 1, b: 2 },
  { eq: "H₃PO₄ + 3NaOH → Na₃PO₄ + 3H₂O", A: "H₃PO₄", B: "NaOH", a: 1, b: 3 },
  { eq: "2HCl + Ba(OH)₂ → BaCl₂ + 2H₂O", A: "Ba(OH)₂", B: "HCl", a: 1, b: 2 },
  { eq: "2HNO₃ + Ca(OH)₂ → Ca(NO₃)₂ + 2H₂O", A: "Ca(OH)₂", B: "HNO₃", a: 1, b: 2 },
];
G["sc2.titrationRatio"] = {
  lesson: "# Titrations with mole ratios\n\nIn a titration you add a solution of known concentration (the **titrant**) until the reaction is exactly complete (the **equivalence point**). Then use stoichiometry.\n\n1. Moles of titrant = $M \\times V$ (V in litres).\n2. Use the **mole ratio** from the balanced equation: H₂SO₄ needs **2** NaOH, H₃PO₄ (fully neutralised) needs **3**.\n3. Concentration of the unknown = moles ÷ its volume (in litres).\n\nExample: 25.0 mL of H₂SO₄ needs 30.0 mL of 0.100 M NaOH. Moles NaOH = 0.00300; moles H₂SO₄ = 0.00150; [H₂SO₄] = 0.00150 ÷ 0.0250 = 0.0600 M. Try the *pH scale lab*.",
  gen(r, level) {
    const t = level <= 2 ? TITR[r.int(0, 1)] : r.pick(TITR);
    const Mb = r.pick([0.0500, 0.100, 0.150, 0.200, 0.250]), Vb = roundTo(r.int(100, 450) / 10, 1), Va = r.pick([10.0, 20.0, 25.0, 50.0]);
    const nB = (Mb * Vb) / 1000, nA = (nB * t.a) / t.b, Ma = nA / (Va / 1000);
    return calc(r, { q: `For ${t.eq}: ${fmt(Va)} mL of ${t.A} solution is titrated with ${fmt(Mb)} M ${t.B}. The equivalence point is reached after ${fmt(Vb)} mL. What is the concentration of the ${t.A}, in mol/L?`, exact: Ma, dp: 4, unit: "M",
      hints: [`Moles of ${t.B} = M × V (in L).`, `Ratio ${t.A} : ${t.B} = ${t.a} : ${t.b}.`], steps: [`n(${t.B}) = ${fmt(Mb)} × ${fmt(Vb / 1000)} = ${fmt(roundTo(nB, 7))} mol`, `n(${t.A}) = ${fmt(roundTo(nB, 7))} × ${t.a}/${t.b} = ${fmt(roundTo(nA, 7))} mol`, `M = ${fmt(roundTo(nA, 7))} ÷ ${fmt(Va / 1000)} = ${fmt(roundTo(Ma, 5))} M`], data: { a: t.a, b: t.b, Mb, Vb, Va } });
  },
};

// Hess's law with abstract species
const HESS_SETS = [
  { rx: [{ A: -1, B: -1, C: 1 }, { C: -1, B: -1, D: 1 }], combos: [[1, 1], [1, -1], [2, 1], [-1, -1], [2, 2], [1, 2]] },
  { rx: [{ X2: -1, Y2: -1, XY2: 2 }, { XY2: -1, Y2: -1, XY3: 1 }], combos: [[1, 2], [1, -2], [-1, 2], [0.5, 1], [1, 1]] },
  { rx: [{ P: -1, Q: -2, R: 1 }, { R: -1, S: -1, T: 2 }, { T: -1, Q: -1, U: 1 }], combos: [[1, 1, 2], [1, 1, 1], [-1, -1, -2], [2, 1, 2], [1, -1, 0]] },
];
function eqTex(spec) {
  const L1 = [], R1 = [];
  for (const [s, c] of Object.entries(spec)) { if (Math.abs(c) < 1e-9) continue; const t = (Math.abs(c) === 1 ? "" : fmt(Math.abs(c))) + s; (c < 0 ? L1 : R1).push(t); }
  return `${L1.join(" + ")} → ${R1.join(" + ")}`;
}
G["sc2.hess"] = {
  lesson: "# Hess's law\n\nEnthalpy is a **state function**: the total ΔH depends only on the start and end, not the route. So if a target reaction can be built by adding other reactions, its ΔH is the **sum** of theirs (**Hess's law**).\n\nRules for manipulating the given steps: **reverse** a reaction → change the sign of ΔH; **multiply** a reaction by a number → multiply ΔH by the same number. Species that appear on both sides after adding cancel.\n\nClassic example: C + O₂ → CO₂ (ΔH = −393.5 kJ) and CO + ½O₂ → CO₂ (ΔH = −283.0 kJ). Reverse the second and add: C + ½O₂ → CO, ΔH = −393.5 + 283.0 = −110.5 kJ, a value that is hard to measure directly. Try the *Balancing equations* lab.",
  gen(r, level) {
    const set = level <= 2 ? HESS_SETS[0] : r.pick(HESS_SETS);
    const combos = level <= 1 ? set.combos.slice(0, 2) : set.combos;
    const cs = r.pick(combos);
    const dH = set.rx.map(() => r.nz(-60, 60) * 5);
    const target = {};
    set.rx.forEach((rx, i) => { for (const [s, c] of Object.entries(rx)) target[s] = (target[s] || 0) + c * cs[i]; });
    const ans = sum(dH.map((h, i) => h * cs[i]));
    const lines = set.rx.map((rx, i) => `(${i + 1}) ${eqTex(rx)}   ΔH${sub(String(i + 1))} = ${dH[i]} kJ`).join("\n");
    return calc(r, { q: `Use these reactions:\n\n${lines}\n\nFind ΔH for: **${eqTex(target)}** (in kJ).`, exact: ans, dp: 1, unit: "kJ",
      hints: ["Reversing a reaction flips the sign of ΔH; multiplying scales it.", "Find the multiple of each step that adds up to the target."], steps: [cs.map((c, i) => `${fmt(c)} × (${dH[i]})`).join(" + ") + ` = ${fmt(ans)}`], data: { rx: set.rx, dH, target } });
  },
};

G["sc2.rateLaw"] = {
  lesson: "# Rate laws from initial rates\n\nA **rate law** has the form rate $= k[\\text{A}]^m[\\text{B}]^n$. The **orders** $m$ and $n$ must be found by experiment; they are **not** the equation's coefficients in general.\n\nMethod of initial rates: compare two experiments where **only one** concentration changes. If [A] doubles and the rate doubles, the order in A is 1; if the rate quadruples, it is 2; if the rate does not change, it is 0. In general $(\\text{conc. factor})^m = \\text{rate factor}$. The **overall order** is $m + n$. Then substitute any experiment to find $k$.\n\nKnowing the rate law lets chemists predict how fast a drug breaks down or a pollutant forms. Try the *Balancing equations* lab.",
  gen(r, level) {
    const mo = r.int(0, 2), no = r.int(0, 2);
    const k = r.pick([0.5, 1.2, 2, 2.5, 4, 5, 8, 10]);
    const A0 = r.pick([0.10, 0.20]), B0 = r.pick([0.10, 0.20]);
    const fA = r.pick([2, 3]), fB = r.pick([2, 3]);
    const exps = [[A0, B0], [A0 * fA, B0], [A0, B0 * fB]].map(([a, b]) => [roundTo(a, 4), roundTo(b, 4)]);
    const rate = (a, b) => Number((k * a ** mo * b ** no).toPrecision(6));
    const rows = exps.map(([a, b], i) => [String(i + 1), fmt(a), fmt(b), fmt(rate(a, b))]);
    const visual = { type: "table", head: ["Experiment", "[A] (M)", "[B] (M)", "Initial rate (M/s)"], rows };
    const ask = L(level, ["mA", r.pick(["mA", "nB"]), "overall", "k", r.pick(["k", "newRate"])]);
    const base = "For the reaction A + B → products, these initial rates were measured.";
    const stepsOrders = [`Exp 1→2: [A] × ${fA}, rate × ${fmt(roundTo(fA ** mo, 4))} → order in A = ${mo}.`, `Exp 1→3: [B] × ${fB}, rate × ${fmt(roundTo(fB ** no, 4))} → order in B = ${no}.`];
    if (ask === "mA" || ask === "nB") { const v = ask === "mA" ? mo : no; return numP({ q: `${base}\n\nWhat is the order of the reaction with respect to **${ask === "mA" ? "A" : "B"}**?`, a: numX(v), visual, hints: ["Compare two experiments where only that concentration changes.", "(concentration factor)^order = rate factor"], steps: [ask === "mA" ? stepsOrders[0] : stepsOrders[1], `**Answer:** ${v}`], data: { exps, rates: exps.map(([a, b]) => rate(a, b)), ask } }); }
    if (ask === "overall") return numP({ q: `${base}\n\nWhat is the **overall** order of the reaction?`, a: numX(mo + no), visual, hints: ["Find the order in A and in B.", "Add them."], steps: [...stepsOrders, `Overall = ${mo} + ${no} = ${mo + no}`, `**Answer:** ${mo + no}`], data: { exps, rates: exps.map(([a, b]) => rate(a, b)), ask } });
    if (ask === "k") return calc(r, { q: `${base}\n\nWhat is the value of the rate constant k (in the appropriate units)?`, exact: k, sf: 3, visual, hints: ["Find both orders first.", "k = rate ÷ ([A]^m [B]^n) using any experiment."], steps: [...stepsOrders, `k = ${fmt(rate(exps[0][0], exps[0][1]))} ÷ (${fmt(exps[0][0])}^${mo} × ${fmt(exps[0][1])}^${no}) = ${fmt(k)}`], data: { exps, rates: exps.map(([a, b]) => rate(a, b)), ask } });
    const a = r.pick([0.15, 0.25, 0.30, 0.40]), b = r.pick([0.05, 0.15, 0.30]);
    const nr = k * a ** mo * b ** no;
    return calc(r, { q: `${base}\n\nPredict the initial rate when [A] = ${a} M and [B] = ${b} M, in M/s.`, exact: nr, sf: 3, visual, hints: ["Find the rate law and k first.", "Substitute the new concentrations."], steps: [...stepsOrders, `k = ${fmt(k)}`, `rate = ${fmt(k)} × ${a}^${mo} × ${b}^${no} = ${fmt(Number(nr.toPrecision(5)))}`], data: { exps, rates: exps.map(([x, y]) => rate(x, y)), ask, a, b } });
  },
};

G["sc2.firstOrder"] = {
  lesson: "# First-order kinetics and half-life\n\nIn a **first-order** reaction the rate is proportional to the amount present: rate $= k[\\text{A}]$. The integrated rate law is $[\\text{A}] = [\\text{A}]_0 e^{-kt}$, or equivalently $\\ln\\dfrac{[\\text{A}]_0}{[\\text{A}]} = kt$.\n\nThe **half-life** is constant: $t_{1/2} = \\dfrac{\\ln 2}{k} \\approx \\dfrac{0.693}{k}$, no matter how much you start with. After $n$ half-lives, $(1/2)^n$ remains.\n\nRadioactive decay and the elimination of many drugs from the body follow first-order kinetics, which is why doctors schedule doses by a medicine's half-life. Try the *Rock layers & relative dating* lab for decay used as a clock.",
  gen(r, level) {
    const ask = L(level, ["kFromHalf", "halfFromK", "remain", "remain", r.pick(["time", "remain"])]);
    if (ask === "kFromHalf") { const th = r.int(2, 120); return calc(r, { q: `A first-order reaction has a half-life of ${th} min. What is its rate constant k, in min⁻¹?`, exact: Math.LN2 / th, sf: 3, unit: "min⁻¹", hints: ["k = ln 2 ÷ t½"], steps: [`k = 0.6931 ÷ ${th} = ${fmt(Number((Math.LN2 / th).toPrecision(4)))}`], data: { ask, th } }); }
    if (ask === "halfFromK") { const k = r.int(5, 400) / 1000; return calc(r, { q: `A first-order reaction has k = ${fmt(k)} s⁻¹. What is its half-life, in seconds?`, exact: Math.LN2 / k, sf: 3, unit: "s", hints: ["t½ = ln 2 ÷ k"], steps: [`t½ = 0.6931 ÷ ${fmt(k)} = ${fmt(Number((Math.LN2 / k).toPrecision(4)))}`], data: { ask, k } }); }
    const A0 = r.pick([0.80, 1.00, 0.50, 2.00, 100]);
    const unit = A0 === 100 ? "mg" : "M";
    if (ask === "remain") {
      const k = r.int(10, 300) / 1000, t = r.int(2, 30);
      return calc(r, { q: `A first-order reaction has k = ${fmt(k)} min⁻¹. Starting with ${fmt(A0)} ${unit}, how much remains after ${t} min (in ${unit})?`, exact: A0 * Math.exp(-k * t), sf: 3, unit, hints: ["[A] = [A]₀ e^(−kt)"], steps: [`${fmt(A0)} × e^(−${fmt(k)} × ${t}) = ${fmt(A0)} × e^(−${fmt(roundTo(k * t, 4))}) = ${fmt(Number((A0 * Math.exp(-k * t)).toPrecision(4)))}`], data: { ask, A0, k, t } });
    }
    const th = r.int(5, 60), frac = r.pick([0.5, 0.25, 0.2, 0.1, 0.4, 0.75]);
    const t = (th / Math.LN2) * Math.log(1 / frac);
    return calc(r, { q: `A first-order reaction has a half-life of ${th} min. How long does it take for the concentration to fall to ${fmt(frac * 100)}% of its starting value, in minutes?`, exact: t, sf: 3, unit: "min", hints: ["k = ln 2 ÷ t½", "t = ln([A]₀/[A]) ÷ k"], steps: [`k = 0.6931 ÷ ${th} = ${fmt(Number((Math.LN2 / th).toPrecision(4)))} min⁻¹`, `t = ln(1 ÷ ${fmt(frac)}) ÷ k = ${fmt(Number(t.toPrecision(4)))}`], data: { ask, th, frac } });
  },
};

G["sc2.gibbsK"] = {
  lesson: "# Free energy and the equilibrium constant\n\nThe standard free-energy change and the equilibrium constant are linked: $\\Delta G^\\circ = -RT\\ln K$, with $R = 8.314$ J/(mol·K) and $T$ in kelvin.\n\nIf $K > 1$ (products favoured at equilibrium), $\\ln K > 0$ and $\\Delta G^\\circ < 0$. If $K < 1$, $\\Delta G^\\circ > 0$. If $K = 1$, $\\Delta G^\\circ = 0$. Going the other way, $K = e^{-\\Delta G^\\circ / RT}$; remember to convert kJ to J.\n\nBecause of the exponential, a modest $\\Delta G^\\circ$ of −20 kJ/mol at 298 K already gives $K \\approx 3 \\times 10^{3}$. Biochemists use this to judge which metabolic steps are effectively one-way. Try the *Balancing equations* lab.",
  gen(r, level) {
    const T = level <= 2 ? 298 : r.pick([298, 310, 350, 400, 500]);
    const ask = L(level, ["sign", "dG", "dG", "K", r.pick(["K", "dG"])]);
    if (ask === "sign") {
      const K = r.pick([0.0002, 0.05, 0.5, 3, 45, 2000, 1]);
      const correct = K > 1 ? "negative" : K < 1 ? "positive" : "zero";
      return mcProblem(r, { q: `At 298 K a reaction has K = ${fmt(K)}. What is the sign of ΔG°?`, correct, wrongs: ["negative", "positive", "zero"], n: 3, order: ["negative", "zero", "positive"], eliminate: false,
        hints: ["ΔG° = −RT ln K", "ln K is positive when K > 1."], steps: [`ln ${fmt(K)} is ${K > 1 ? "positive" : K < 1 ? "negative" : "zero"}, so ΔG° is **${correct}**.`, `**Answer:** ${correct}`], data: { ask, K } });
    }
    if (ask === "dG") { const mant = r.int(11, 99) / 10, e = r.int(-6, 8); const K = mant * 10 ** e; const dG = (-8.314 * T * Math.log(K)) / 1000; return calc(r, { q: `A reaction has ${m("K = " + sci(mant, e))} at ${T} K. What is ΔG°, in kJ/mol? Use R = 8.314 J/(mol·K).`, exact: dG, dp: 1, unit: "kJ/mol", hints: ["ΔG° = −RT ln K", "Divide by 1000 for kJ."], steps: [`ln K = ${fmt(roundTo(Math.log(K), 4))}`, `ΔG° = −8.314 × ${T} × ${fmt(roundTo(Math.log(K), 4))} ÷ 1000 = ${fmt(roundTo(dG, 2))}`], data: { ask, mant, e, T } }); }
    const dG = r.nz(-8, 8) * r.pick([0.5, 1]);
    const K = Math.exp((-dG * 1000) / (8.314 * T));
    return calc(r, { q: `A reaction has ΔG° = ${fmt(dG)} kJ/mol at ${T} K. What is K? Use R = 8.314 J/(mol·K).`, exact: K, sf: 3, hints: ["K = e^(−ΔG°/RT)", "Convert ΔG° to J/mol."], steps: [`−ΔG°/RT = −(${fmt(dG * 1000)}) ÷ (8.314 × ${T}) = ${fmt(roundTo((-dG * 1000) / (8.314 * T), 4))}`, `K = e^${fmt(roundTo((-dG * 1000) / (8.314 * T), 4))} = ${fmt(Number(K.toPrecision(4)))}`], data: { ask, dG, T } });
  },
};

/* =================================================================== COLLEGE: E & M */
const KE = 8.99e9;
G["sc2.eField"] = {
  lesson: "# Electric field of point charges\n\nA point charge $q$ creates an electric field $E = \\dfrac{k|q|}{r^2}$ with $k = 8.99 \\times 10^9$ N·m²/C². The field points **away from positive** charges and **toward negative** charges.\n\nWith several charges, add the fields as **vectors** (superposition). On a line, give each field a sign by direction (+x or −x) and add.\n\nExample: a +2.0 μC charge at the origin, field at x = 0.50 m: $E = 8.99 \\times 10^9 \\times 2.0 \\times 10^{-6} / 0.25 = 7.19 \\times 10^4$ N/C = 71.9 kN/C pointing in +x. Try the *Circuit builder* lab for charges in motion.",
  gen(r, level) {
    const nq = level <= 2 ? 1 : 2;
    const qs = [];
    const xs = [0, r.pick([0.4, 0.5, 0.6, 0.8, 1.0])];
    for (let i = 0; i < nq; i++) qs.push(r.nz(-9, 9) * (level >= 4 ? 1 : 1));
    // point P: for 2 charges, between them or outside
    let P;
    if (nq === 1) P = r.pick([0.1, 0.2, 0.25, 0.3, 0.4, 0.5]);
    else P = level === 3 ? roundTo(xs[1] / 2, 2) : r.pick([roundTo(xs[1] * 0.25, 3), roundTo(xs[1] * 0.75, 3), roundTo(xs[1] + 0.2, 3), -0.2]);
    let Ex = 0;
    const parts = [];
    for (let i = 0; i < nq; i++) {
      const d = P - xs[i], rr = Math.abs(d);
      const mag = (KE * Math.abs(qs[i]) * 1e-6) / (rr * rr);
      const dir = Math.sign(d) * Math.sign(qs[i]); // away from + : along d
      Ex += dir * mag;
      parts.push(`q${sub(String(i + 1))}: ${fmt(roundTo(mag / 1000, 3))} kN/C toward ${dir > 0 ? "+x" : "−x"}`);
    }
    const desc = qs.map((q, i) => `${q > 0 ? "+" : "−"}${Math.abs(q)} μC at x = ${fmt(xs[i])} m`).join(" and ");
    return calc(r, { q: `A charge of ${desc}. What is the x-component of the electric field at x = ${fmt(P)} m, in kN/C? (Positive means +x. Use k = 8.99 × 10⁹ N·m²/C².)`, exact: Ex / 1000, dp: 1, unit: "kN/C",
      hints: ["E = k|q| ÷ r² for each charge.", "Away from +, toward −; then add with signs."], steps: [...parts, `Sum = ${fmt(roundTo(Ex / 1000, 2))} kN/C`], data: { qs, xs: xs.slice(0, nq), P } });
  },
};

G["sc2.potential"] = {
  lesson: "# Electric potential and potential energy\n\nThe **electric potential** (voltage) at distance $r$ from a point charge is $V = \\dfrac{kq}{r}$, a **scalar**: potentials from several charges simply add, with signs. Units: volts (J/C).\n\nThe **potential energy** of two charges is $U = \\dfrac{kq_1q_2}{r}$: positive for like charges (they want to fly apart), negative for opposite charges. A charge $q$ moved through a potential difference $\\Delta V$ gains or loses energy $q\\Delta V$; the work needed to bring it in from far away equals $qV$.\n\nThis is how an old CRT television or an X-ray tube accelerates electrons: thousands of volts give each electron thousands of electron-volts of energy. Use k = 8.99 × 10⁹ N·m²/C².",
  gen(r, level) {
    const ask = L(level, ["V1", "V1", "V2", "U", r.pick(["U", "work"])]);
    const q1 = r.nz(-9, 9), q2 = r.nz(-9, 9);
    if (ask === "V1") { const d = r.pick([0.1, 0.2, 0.25, 0.3, 0.5, 1]); const V = (KE * q1 * 1e-6) / d; return calc(r, { q: `What is the electric potential ${fmt(d)} m from a ${q1 > 0 ? "+" : "−"}${Math.abs(q1)} μC point charge, in kV? (k = 8.99 × 10⁹ N·m²/C²)`, exact: V / 1000, dp: 1, unit: "kV", hints: ["V = kq ÷ r (keep the sign)."], steps: [`V = 8.99×10⁹ × ${q1}×10⁻⁶ ÷ ${fmt(d)} = ${fmt(roundTo(V, 0))} V`], data: { ask, q1, d } }); }
    if (ask === "V2") { const x2 = r.pick([0.4, 0.6, 0.8, 1.0]); const P = roundTo(x2 / 2, 2); const V = KE * 1e-6 * (q1 / P + q2 / (x2 - P)); return calc(r, { q: `Charges ${q1 > 0 ? "+" : "−"}${Math.abs(q1)} μC at x = 0 and ${q2 > 0 ? "+" : "−"}${Math.abs(q2)} μC at x = ${fmt(x2)} m. What is the electric potential at the midpoint, in kV? (k = 8.99 × 10⁹ N·m²/C²)`, exact: V / 1000, dp: 1, unit: "kV", hints: ["Potential is a scalar: add kq/r for each charge."], steps: [`V = k(${q1}×10⁻⁶ ÷ ${fmt(P)} + ${q2}×10⁻⁶ ÷ ${fmt(P)}) = ${fmt(roundTo(V, 0))} V`], data: { ask, q1, q2, x2 } }); }
    const d = r.pick([0.05, 0.1, 0.2, 0.3, 0.5]);
    const U = (KE * q1 * q2 * 1e-12) / d;
    if (ask === "U") return calc(r, { q: `What is the electric potential energy of a ${q1 > 0 ? "+" : "−"}${Math.abs(q1)} μC charge and a ${q2 > 0 ? "+" : "−"}${Math.abs(q2)} μC charge ${fmt(d)} m apart, in joules? (k = 8.99 × 10⁹ N·m²/C²)`, exact: U, dp: 3, unit: "J", hints: ["U = kq₁q₂ ÷ r, keeping signs."], steps: [`U = 8.99×10⁹ × (${q1}×10⁻⁶)(${q2}×10⁻⁶) ÷ ${fmt(d)} = ${fmt(roundTo(U, 4))}`], data: { ask, q1, q2, d } });
    return calc(r, { q: `How much work must be done to bring a ${q2 > 0 ? "+" : "−"}${Math.abs(q2)} μC charge from very far away to ${fmt(d)} m from a fixed ${q1 > 0 ? "+" : "−"}${Math.abs(q1)} μC charge, in joules? (Negative means the field does the work. k = 8.99 × 10⁹ N·m²/C²)`, exact: U, dp: 3, unit: "J", hints: ["W = change in potential energy = kq₁q₂ ÷ r − 0."], steps: [`W = ${fmt(roundTo(U, 4))} J`], data: { ask, q1, q2, d } });
  },
};

G["sc2.capacitors"] = {
  lesson: "# Capacitors in series and parallel\n\nA **capacitor** stores charge: $Q = CV$, and stores energy $U = \\tfrac{1}{2}CV^2$.\n\nCapacitors combine the **opposite** way to resistors. In **parallel**, capacitances add: $C = C_1 + C_2 + \\ldots$ (more plate area). In **series**, reciprocals add: $\\dfrac{1}{C} = \\dfrac{1}{C_1} + \\dfrac{1}{C_2} + \\ldots$, so the total is smaller than the smallest one.\n\nCamera flashes charge a capacitor slowly from a small battery and then dump the energy in a millisecond. Try the *Circuit builder* lab.",
  gen(r, level) {
    const c = [r.int(1, 12), r.int(1, 12), r.int(1, 12)];
    const ask = L(level, ["par", "ser", "mix", "Q", r.pick(["U", "Q"])]);
    const ser = (a, b) => (a * b) / (a + b);
    if (ask === "par") return calc(r, { q: `Capacitors of ${c[0]} μF, ${c[1]} μF and ${c[2]} μF are connected in **parallel**. What is the equivalent capacitance, in μF?`, exact: c[0] + c[1] + c[2], dp: 1, unit: "μF", hints: ["Parallel capacitances add."], steps: [`${c.join(" + ")} = ${sum(c)}`], data: { ask, c } });
    if (ask === "ser") return calc(r, { q: `Capacitors of ${c[0]} μF and ${c[1]} μF are connected in **series**. What is the equivalent capacitance, in μF?`, exact: ser(c[0], c[1]), dp: 2, unit: "μF", hints: ["1/C = 1/C₁ + 1/C₂", "For two: C = C₁C₂ ÷ (C₁ + C₂)"], steps: [`${c[0]} × ${c[1]} ÷ (${c[0]} + ${c[1]}) = ${fmt(roundTo(ser(c[0], c[1]), 3))}`], data: { ask, c } });
    const ceq = ser(c[0], c[1] + c[2]);
    if (ask === "mix") return calc(r, { q: `A ${c[0]} μF capacitor is in series with a parallel pair of ${c[1]} μF and ${c[2]} μF. What is the equivalent capacitance, in μF?`, exact: ceq, dp: 2, unit: "μF", hints: ["Combine the parallel pair first.", "Then combine in series."], steps: [`Parallel: ${c[1]} + ${c[2]} = ${c[1] + c[2]} μF`, `Series: ${c[0]} × ${c[1] + c[2]} ÷ (${c[0]} + ${c[1] + c[2]}) = ${fmt(roundTo(ceq, 3))}`], data: { ask, c } });
    const V = r.pick([6, 9, 12, 24, 50, 100]);
    const C2 = ser(c[0], c[1]);
    if (ask === "Q") return calc(r, { q: `Capacitors of ${c[0]} μF and ${c[1]} μF in **series** are connected to a ${V} V battery. What charge is stored on each, in μC?`, exact: C2 * V, dp: 1, unit: "μC", hints: ["Series capacitors carry the same charge.", "Q = C_eq V"], steps: [`C_eq = ${fmt(roundTo(C2, 4))} μF`, `Q = ${fmt(roundTo(C2, 4))} × ${V} = ${fmt(roundTo(C2 * V, 3))}`], data: { ask, c, V } });
    const Cp = c[0] + c[1];
    return calc(r, { q: `Capacitors of ${c[0]} μF and ${c[1]} μF in **parallel** are charged to ${V} V. How much energy do they store in total, in μJ?`, exact: 0.5 * Cp * V * V, dp: 0, unit: "μJ", hints: ["C_eq = C₁ + C₂", "U = ½CV²"], steps: [`C = ${Cp} μF`, `U = ½ × ${Cp} × ${V}² = ${fmt(0.5 * Cp * V * V)}`], data: { ask, c, V } });
  },
};

G["sc2.rc"] = {
  lesson: "# RC circuits\n\nWhen a capacitor charges or discharges through a resistor, it does so **exponentially** with **time constant** $\\tau = RC$ (ohms × farads = seconds). Handy: kΩ × μF = ms.\n\nCharging from 0 toward the battery voltage $V_0$: $V_C(t) = V_0(1 - e^{-t/\\tau})$. Discharging from $V_0$: $V_C(t) = V_0 e^{-t/\\tau}$. After one time constant a discharging capacitor keeps $e^{-1} \\approx 37\\%$ of its voltage; a charging one reaches about 63%. It takes $\\tau\\ln 2$ to fall to half.\n\nRC timing sets the blink rate of hazard lights and the delay in a camera's self-timer. Try the *Circuit builder* lab.",
  gen(r, level) {
    const R = r.pick([1, 2, 2.2, 4.7, 10, 22, 47, 100]), C = r.pick([1, 2.2, 4.7, 10, 22, 47, 100]);
    const tau = R * C; // ms
    const ask = L(level, ["tau", "tau", "dis", "chg", r.pick(["half", "chg", "dis"])]);
    if (ask === "tau") return calc(r, { q: `A ${fmt(R)} kΩ resistor is in series with a ${fmt(C)} μF capacitor. What is the time constant, in milliseconds?`, exact: tau, dp: 1, unit: "ms", hints: ["τ = RC", "kΩ × μF = ms"], steps: [`τ = ${fmt(R)} × ${fmt(C)} = ${fmt(roundTo(tau, 3))} ms`], data: { ask, R, C } });
    if (ask === "half") return calc(r, { q: `A capacitor discharges through a resistor with τ = RC, where R = ${fmt(R)} kΩ and C = ${fmt(C)} μF. How long until its voltage halves, in ms?`, exact: tau * Math.LN2, dp: 1, unit: "ms", hints: ["V = V₀ e^(−t/τ) = V₀/2", "t = τ ln 2"], steps: [`τ = ${fmt(roundTo(tau, 3))} ms`, `t = ${fmt(roundTo(tau, 3))} × 0.6931 = ${fmt(roundTo(tau * Math.LN2, 3))}`], data: { ask, R, C } });
    const V0 = r.pick([5, 9, 12, 24]), t = roundTo(tau * r.pick([0.5, 1, 1.5, 2, 3]), 2);
    if (ask === "dis") return calc(r, { q: `A capacitor charged to ${V0} V discharges through a resistor (R = ${fmt(R)} kΩ, C = ${fmt(C)} μF). What is its voltage after ${fmt(t)} ms, in volts?`, exact: V0 * Math.exp(-t / tau), dp: 2, unit: "V", hints: ["τ = RC (kΩ × μF = ms)", "V = V₀ e^(−t/τ)"], steps: [`τ = ${fmt(roundTo(tau, 3))} ms`, `V = ${V0} e^(−${fmt(t)}/${fmt(roundTo(tau, 3))}) = ${fmt(roundTo(V0 * Math.exp(-t / tau), 3))}`], data: { ask, R, C, V0, t } });
    return calc(r, { q: `An uncharged capacitor (C = ${fmt(C)} μF) is connected through a ${fmt(R)} kΩ resistor to a ${V0} V battery. What is the capacitor's voltage after ${fmt(t)} ms, in volts?`, exact: V0 * (1 - Math.exp(-t / tau)), dp: 2, unit: "V", hints: ["τ = RC", "V = V₀(1 − e^(−t/τ))"], steps: [`τ = ${fmt(roundTo(tau, 3))} ms`, `V = ${V0}(1 − e^(−${fmt(t)}/${fmt(roundTo(tau, 3))})) = ${fmt(roundTo(V0 * (1 - Math.exp(-t / tau)), 3))}`], data: { ask, R, C, V0, t } });
  },
};

G["sc2.circuitCombo"] = {
  lesson: "# Combination circuits (Ohm and Kirchhoff)\n\nTo analyse a circuit with series and parallel parts, **simplify step by step**: two parallel resistors combine to $R_p = \\dfrac{R_2R_3}{R_2+R_3}$, then series resistors add.\n\nThen work back out with **Ohm's law** $V = IR$ and **Kirchhoff's laws**: the current into a junction equals the current out (charge is conserved), and the voltage rises and drops around any closed loop add to zero (energy is conserved). Parallel branches share the same voltage; the current splits, with more going through the smaller resistance.\n\nHouse wiring is mostly parallel, so each appliance gets the full mains voltage. Try the *Circuit builder* lab.",
  gen(r, level) {
    const R1 = r.int(1, 20) * 5, R2 = r.int(2, 20) * 5, R3 = r.int(2, 20) * 5, V = r.pick([6, 9, 12, 18, 24, 36, 48]);
    const Rp = (R2 * R3) / (R2 + R3), Rt = R1 + Rp, I = V / Rt, Vp = I * Rp, I2 = Vp / R2;
    const ask = L(level, ["Rt", "I", "V1", "I2", r.pick(["I2", "Vp", "P1"])]);
    const base = `A ${V} V battery is connected to R₁ = ${R1} Ω in series with a parallel pair R₂ = ${R2} Ω and R₃ = ${R3} Ω.`;
    const s1 = [`R_parallel = ${R2} × ${R3} ÷ (${R2} + ${R3}) = ${fmt(roundTo(Rp, 4))} Ω`, `R_total = ${R1} + ${fmt(roundTo(Rp, 4))} = ${fmt(roundTo(Rt, 4))} Ω`];
    const s2 = [...s1, `I = ${V} ÷ ${fmt(roundTo(Rt, 4))} = ${fmt(roundTo(I, 5))} A`];
    const visual = { type: "sci-p-circuit", kind: "mixed", R: [R1, R2, R3], V };
    const data = { R1, R2, R3, V, ask };
    if (ask === "Rt") return calc(r, { q: `${base} What is the total resistance, in ohms?`, exact: Rt, dp: 2, unit: "Ω", hints: ["Combine R₂ and R₃ in parallel first."], steps: s1, data, visual });
    if (ask === "I") return calc(r, { q: `${base} What current flows from the battery, in amperes?`, exact: I, dp: 3, unit: "A", hints: ["Find the total resistance.", "I = V ÷ R_total"], steps: s2, data });
    if (ask === "V1") return calc(r, { q: `${base} What is the voltage across R₁, in volts?`, exact: I * R1, dp: 2, unit: "V", hints: ["Find the battery current.", "V₁ = I R₁"], steps: [...s2, `V₁ = ${fmt(roundTo(I, 5))} × ${R1} = ${fmt(roundTo(I * R1, 3))} V`], data });
    if (ask === "Vp") return calc(r, { q: `${base} What is the voltage across R₂, in volts?`, exact: Vp, dp: 2, unit: "V", hints: ["Parallel branches share a voltage.", "V_p = I × R_parallel (or V − IR₁)"], steps: [...s2, `V_p = ${fmt(roundTo(I, 5))} × ${fmt(roundTo(Rp, 4))} = ${fmt(roundTo(Vp, 3))} V`], data });
    if (ask === "P1") return calc(r, { q: `${base} What power is dissipated in R₁, in watts?`, exact: I * I * R1, dp: 2, unit: "W", hints: ["Find the battery current.", "P = I²R"], steps: [...s2, `P = ${fmt(roundTo(I, 5))}² × ${R1} = ${fmt(roundTo(I * I * R1, 3))} W`], data });
    return calc(r, { q: `${base} What current flows through R₂, in amperes?`, exact: I2, dp: 3, unit: "A", hints: ["Find the voltage across the parallel pair.", "I₂ = V_p ÷ R₂"], steps: [...s2, `V_p = ${fmt(roundTo(Vp, 4))} V`, `I₂ = ${fmt(roundTo(Vp, 4))} ÷ ${R2} = ${fmt(roundTo(I2, 4))} A`], data });
  },
};

const AX = { "+x": [1, 0, 0], "−x": [-1, 0, 0], "+y": [0, 1, 0], "−y": [0, -1, 0], "+z": [0, 0, 1], "−z": [0, 0, -1] };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const axName = (v) => Object.keys(AX).find((k) => AX[k].every((c, i) => c === v[i]));
G["sc2.magForce"] = {
  lesson: "# Magnetic force on charges and wires\n\nA charge $q$ moving with velocity $v$ through a magnetic field $B$ feels a force $F = |q|vB\\sin\\theta$, where $\\theta$ is the angle between $\\vec v$ and $\\vec B$. The direction is given by $\\vec F = q\\vec v \\times \\vec B$ (right-hand rule): point fingers along $\\vec v$, curl toward $\\vec B$, and the thumb gives $\\vec F$ for a **positive** charge; flip it for a negative charge.\n\nA wire of length $L$ carrying current $I$ feels $F = BIL\\sin\\theta$. The force is always perpendicular to the motion, so magnetic forces change direction, not speed.\n\nElectric motors, loudspeakers and particle accelerators all use this force. Try the *Magnets & electromagnets* lab.",
  gen(r, level) {
    const ask = L(level, ["wire", "charge", "dir", r.pick(["charge", "wire"]), r.pick(["dir", "charge"])]);
    if (ask === "dir") {
      const keys = Object.keys(AX);
      let vk, bk;
      do { vk = r.pick(keys); bk = r.pick(keys); } while (cross(AX[vk], AX[bk]).every((c) => c === 0));
      const sign = level >= 5 ? r.pick([1, -1]) : 1;
      const F = cross(AX[vk], AX[bk]).map((c) => c * sign);
      const ans = axName(F);
      return mcProblem(r, { q: `A ${sign > 0 ? "proton (positive)" : "electron (negative)"} moves in the ${vk} direction through a magnetic field pointing in the ${bk} direction. Which way is the magnetic force on it?`, correct: ans, wrongs: keys.filter((k) => k !== ans), n: L(level, [3, 4, 4, 5, 6]), order: keys, eliminate: false,
        hints: ["F = q v × B", "x × y = z, y × z = x, z × x = y (reverse order gives a minus)."], steps: [`v × B = ${vk} × ${bk} = ${axName(cross(AX[vk], AX[bk]))}${sign < 0 ? "; negative charge flips it" : ""}.`, `**Answer:** ${ans}`], data: { vk, bk, sign, ask } });
    }
    const th = level <= 2 ? 90 : r.pick([30, 45, 60, 90]);
    const B = r.int(1, 20) / 10;
    if (ask === "wire") { const I = r.int(1, 20), Lm = r.int(1, 20) / 10; const F = B * I * Lm * Math.sin((th * Math.PI) / 180); return calc(r, { q: `A ${fmt(Lm)} m wire carries ${I} A at ${th}° to a uniform ${fmt(B)} T magnetic field. What is the magnitude of the force on it, in newtons?`, exact: F, dp: 3, unit: "N", hints: ["F = BIL sin θ"], steps: [`F = ${fmt(B)} × ${I} × ${fmt(Lm)} × sin ${th}° = ${fmt(roundTo(F, 4))}`], data: { ask, B, I, Lm, th } }); }
    const q = r.int(1, 9), v = r.int(1, 50) * 1000;
    const F = q * 1e-6 * v * B * Math.sin((th * Math.PI) / 180) * 1000; // mN
    return calc(r, { q: `A ${q} μC charge moves at ${v.toLocaleString("en-US")} m/s at ${th}° to a ${fmt(B)} T magnetic field. What is the magnitude of the magnetic force, in millinewtons (mN)?`, exact: F, dp: 2, unit: "mN", hints: ["F = |q| v B sin θ", "Convert N to mN (× 1000)."], steps: [`F = ${q}×10⁻⁶ × ${v} × ${fmt(B)} × sin ${th}° = ${fmt(roundTo(F / 1000, 6))} N = ${fmt(roundTo(F, 3))} mN`], data: { ask, q, v, B, th } });
  },
};

G["sc2.faraday"] = {
  lesson: "# Faraday's law\n\nThe **magnetic flux** through a flat loop is $\\Phi = BA\\cos\\theta$ (θ between the field and the loop's normal), measured in webers (T·m²). Faraday's law says a coil of $N$ turns has an induced EMF\n\n$\\epsilon = -N\\dfrac{\\Delta\\Phi}{\\Delta t}$,\n\nwhere the minus sign is Lenz's law (the EMF opposes the change). For magnitudes, use $|\\epsilon| = N|\\Delta\\Phi|/\\Delta t$; if the coil has resistance $R$, the induced current is $I = |\\epsilon|/R$.\n\nThe flux can change because B changes, the area changes, or the coil turns. Wireless chargers change B thousands of times a second to induce current in your phone's coil. Try the *Magnets & electromagnets* lab.",
  gen(r, level) {
    const N = r.int(1, 50) * 10, A = r.int(1, 50) / 1000, dt = r.pick([0.01, 0.02, 0.05, 0.1, 0.2, 0.5]);
    const ask = L(level, ["dB", "dB", "rot", "I", r.pick(["I", "rot", "dB"])]);
    const B1 = r.int(0, 10) / 10; let B2 = r.int(0, 10) / 10; if (B2 === B1) B2 = roundTo(B1 + 0.3, 1);
    if (ask === "rot") { const B = r.int(1, 10) / 10; const E = (N * B * A) / dt; return calc(r, { q: `A coil of ${N} turns and area ${fmt(A)} m² starts face-on to a ${fmt(B)} T field (field along its normal) and is turned 90° (edge-on) in ${fmt(dt)} s. What is the average induced EMF, in volts?`, exact: E, dp: 2, unit: "V", hints: ["Φ goes from BA to 0.", "|ε| = N ΔΦ ÷ Δt"], steps: [`ΔΦ = ${fmt(B)} × ${fmt(A)} = ${fmt(roundTo(B * A, 6))} Wb`, `|ε| = ${N} × ${fmt(roundTo(B * A, 6))} ÷ ${fmt(dt)} = ${fmt(roundTo(E, 3))}`], data: { ask, N, A, B, dt } }); }
    const E = (N * A * Math.abs(B2 - B1)) / dt;
    if (ask === "I") { const R = r.int(2, 50); return calc(r, { q: `A ${N}-turn coil of area ${fmt(A)} m² and resistance ${R} Ω sits perpendicular to a magnetic field that changes from ${fmt(B1)} T to ${fmt(B2)} T in ${fmt(dt)} s. What is the average induced current, in amperes?`, exact: E / R, dp: 3, unit: "A", hints: ["|ε| = N A |ΔB| ÷ Δt", "I = ε ÷ R"], steps: [`|ε| = ${N} × ${fmt(A)} × ${fmt(roundTo(Math.abs(B2 - B1), 2))} ÷ ${fmt(dt)} = ${fmt(roundTo(E, 4))} V`, `I = ${fmt(roundTo(E, 4))} ÷ ${R} = ${fmt(roundTo(E / R, 4))}`], data: { ask, N, A, B1, B2, dt, R } }); }
    return calc(r, { q: `A ${N}-turn coil of area ${fmt(A)} m² sits perpendicular to a magnetic field that changes from ${fmt(B1)} T to ${fmt(B2)} T in ${fmt(dt)} s. What is the magnitude of the average induced EMF, in volts?`, exact: E, dp: 2, unit: "V", hints: ["ΔΦ = A ΔB per turn", "|ε| = N|ΔΦ| ÷ Δt"], steps: [`ΔΦ = ${fmt(A)} × ${fmt(roundTo(Math.abs(B2 - B1), 2))} = ${fmt(roundTo(A * Math.abs(B2 - B1), 6))} Wb`, `|ε| = ${N} × ${fmt(roundTo(A * Math.abs(B2 - B1), 6))} ÷ ${fmt(dt)} = ${fmt(roundTo(E, 3))}`], data: { ask, N, A, B1, B2, dt } });
  },
};

G["sc2.transformer"] = {
  lesson: "# Transformers\n\nA **transformer** has two coils wound on one iron core. An alternating current in the primary coil makes a changing magnetic flux that induces a voltage in the secondary coil.\n\nFor an ideal transformer: $\\dfrac{V_s}{V_p} = \\dfrac{N_s}{N_p}$, and power is conserved, $V_pI_p = V_sI_s$. More turns on the secondary: **step-up** (higher voltage, lower current). Fewer turns: **step-down**.\n\nPower grids step voltage up to hundreds of kilovolts for long-distance lines (lower current means much less energy lost as heat, since $P = I^2R$), then step it down for homes. A phone charger contains a small step-down transformer. Try the *Magnets & electromagnets* lab.",
  gen(r, level) {
    const Np = r.int(1, 40) * 100, ratio = r.pick([0.05, 0.1, 0.2, 0.25, 0.5, 2, 4, 5, 10, 20]);
    const Ns = Np * ratio, Vp = r.pick([12, 24, 120, 230, 240, 480, 1000]);
    const Vs = Vp * ratio;
    const ask = L(level, ["type", "Vs", "Vs", "Ns", r.pick(["Is", "Ns", "Vs"])]);
    if (ask === "type") { const correct = ratio > 1 ? "step-up" : "step-down"; return mcProblem(r, { q: `A transformer has ${Np} turns on the primary coil and ${fmt(Ns)} turns on the secondary. What kind of transformer is it?`, correct, wrongs: ["step-up", "step-down"], n: 2, order: ["step-up", "step-down"], eliminate: false, hints: ["Compare N_s with N_p."], steps: [`N_s ${ratio > 1 ? ">" : "<"} N_p, so it is **${correct}**.`, `**Answer:** ${correct}`], data: { ask, Np, Ns } }); }
    if (ask === "Vs") return calc(r, { q: `An ideal transformer has ${Np} primary turns and ${fmt(Ns)} secondary turns. The primary voltage is ${Vp} V (AC). What is the secondary voltage, in volts?`, exact: Vs, dp: 1, unit: "V", hints: ["V_s ÷ V_p = N_s ÷ N_p"], steps: [`V_s = ${Vp} × ${fmt(Ns)} ÷ ${Np} = ${fmt(Vs)}`], data: { ask, Np, Ns, Vp } });
    if (ask === "Ns") return calc(r, { q: `An ideal transformer steps ${Vp} V down/up to ${fmt(Vs)} V. The primary has ${Np} turns. How many turns does the secondary have?`.replace("down/up", ratio > 1 ? "up" : "down"), exact: Ns, dp: 0, hints: ["N_s = N_p × V_s ÷ V_p"], steps: [`N_s = ${Np} × ${fmt(Vs)} ÷ ${Vp} = ${fmt(Ns)}`], data: { ask, Np, Vp, Vs } });
    const Ip = r.int(1, 40) / 4;
    return calc(r, { q: `An ideal transformer has ${Np} primary turns and ${fmt(Ns)} secondary turns. The primary current is ${fmt(Ip)} A at ${Vp} V. What is the secondary current, in amperes?`, exact: Ip / ratio, dp: 3, unit: "A", hints: ["Power in = power out: V_pI_p = V_sI_s", "So I_s = I_p × N_p ÷ N_s"], steps: [`V_s = ${fmt(Vs)} V`, `I_s = ${Vp} × ${fmt(Ip)} ÷ ${fmt(Vs)} = ${fmt(roundTo(Ip / ratio, 4))}`], data: { ask, Np, Ns, Vp, Ip } });
  },
};

/* =================================================================== COLLEGE: MECHANICS, WAVES, MODERN */
G["sc2.collision"] = {
  lesson: "# Collisions in one dimension\n\nIn any collision without outside forces, **momentum is conserved**: $m_1v_1 + m_2v_2 = m_1v_1' + m_2v_2'$. Use signs for direction.\n\nIn a **perfectly inelastic** collision the objects stick together: $v' = \\dfrac{m_1v_1 + m_2v_2}{m_1 + m_2}$, and kinetic energy is lost (to heat, sound, deformation). In a perfectly **elastic** collision kinetic energy is also conserved, which gives\n$v_1' = \\dfrac{(m_1 - m_2)v_1 + 2m_2v_2}{m_1 + m_2}$.\n\nCar crash investigators use momentum conservation to work out speeds before a crash; pool balls are nearly elastic. Try the *Forces & motion* lab.",
  gen(r, level) {
    const m1 = r.int(1, 20), m2 = r.int(1, 20), v1 = r.int(1, 15), v2 = level <= 2 ? 0 : r.int(-10, 10);
    const ask = L(level, ["stick", "stick", "stick", "keLost", r.pick(["elastic", "keLost"])]);
    const base = `Cart 1 (${m1} kg) moves at ${v1} m/s toward cart 2 (${m2} kg), which ${v2 === 0 ? "is at rest" : `moves at ${v2} m/s`} (positive = cart 1's direction).`;
    const vf = (m1 * v1 + m2 * v2) / (m1 + m2);
    if (ask === "stick") return calc(r, { q: `${base} They stick together. What is their velocity after the collision, in m/s?`, exact: vf, dp: 2, unit: "m/s", hints: ["Total momentum before = after.", "v' = (m₁v₁ + m₂v₂) ÷ (m₁ + m₂)"], steps: [`p = ${m1}×${v1} + ${m2}×${v2} = ${m1 * v1 + m2 * v2} kg·m/s`, `v' = ${m1 * v1 + m2 * v2} ÷ ${m1 + m2} = ${fmt(roundTo(vf, 3))}`], data: { ask, m1, m2, v1, v2 } });
    if (ask === "keLost") { const ke0 = 0.5 * m1 * v1 * v1 + 0.5 * m2 * v2 * v2, ke1 = 0.5 * (m1 + m2) * vf * vf; return calc(r, { q: `${base} They stick together. How much kinetic energy is lost, in joules?`, exact: ke0 - ke1, dp: 1, unit: "J", hints: ["Find the final velocity from momentum.", "KE lost = KE before − KE after"], steps: [`v' = ${fmt(roundTo(vf, 4))} m/s`, `KE before = ${fmt(ke0)} J, after = ${fmt(roundTo(ke1, 3))} J`, `Lost = ${fmt(roundTo(ke0 - ke1, 3))}`], data: { ask, m1, m2, v1, v2 } }); }
    const v1p = ((m1 - m2) * v1 + 2 * m2 * v2) / (m1 + m2);
    return calc(r, { q: `${base} The collision is perfectly elastic. What is cart 1's velocity afterwards, in m/s?`, exact: v1p, dp: 2, unit: "m/s", hints: ["Both momentum and KE are conserved.", "v₁' = ((m₁ − m₂)v₁ + 2m₂v₂) ÷ (m₁ + m₂)"], steps: [`v₁' = ((${m1} − ${m2})×${v1} + 2×${m2}×${v2}) ÷ ${m1 + m2} = ${fmt(roundTo(v1p, 3))}`], data: { ask, m1, m2, v1, v2 } });
  },
};

G["sc2.rotKin"] = {
  lesson: "# Rotational kinematics\n\nSpinning motion has its own versions of the motion equations. Angular position $\\theta$ (radians), angular velocity $\\omega$ (rad/s) and angular acceleration $\\alpha$ (rad/s²) obey, for constant $\\alpha$:\n\n$\\omega = \\omega_0 + \\alpha t$,   $\\theta = \\omega_0 t + \\tfrac{1}{2}\\alpha t^2$,   $\\omega^2 = \\omega_0^2 + 2\\alpha\\theta$.\n\nOne revolution is $2\\pi$ rad, and rpm ÷ 60 × 2π gives rad/s. A point at radius $r$ moves with linear speed $v = \\omega r$. A washing-machine drum spinning at 1200 rpm turns at about 126 rad/s, so clothes at its 0.25 m rim move at about 31 m/s! Try the *Pendulum lab*.",
  gen(r, level) {
    const ask = L(level, ["omega", "theta", "rpm", "omega2", r.pick(["v", "omega2", "theta"])]);
    const w0 = level <= 1 ? 0 : r.int(0, 20), a = r.int(1, 10) * (level >= 4 ? r.pick([1, -1]) : 1), t = r.int(1, 10);
    if (ask === "omega") return calc(r, { q: `A wheel starts at ${w0} rad/s and has constant angular acceleration ${a} rad/s². What is its angular velocity after ${t} s, in rad/s?`, exact: w0 + a * t, dp: 1, unit: "rad/s", hints: ["ω = ω₀ + αt"], steps: [`${w0} + ${a}×${t} = ${w0 + a * t}`], data: { ask, w0, a, t } });
    if (ask === "theta") return calc(r, { q: `A wheel starts at ${w0} rad/s and has constant angular acceleration ${a} rad/s². Through what angle does it turn in ${t} s, in radians?`, exact: w0 * t + 0.5 * a * t * t, dp: 1, unit: "rad", hints: ["θ = ω₀t + ½αt²"], steps: [`${w0}×${t} + ½×${a}×${t}² = ${fmt(w0 * t + 0.5 * a * t * t)}`], data: { ask, w0, a, t } });
    if (ask === "rpm") { const rpm = r.int(1, 60) * 50; return calc(r, { q: `A drill spins at ${rpm} rpm. What is its angular velocity, in rad/s?`, exact: (rpm * 2 * Math.PI) / 60, dp: 1, unit: "rad/s", hints: ["1 rev = 2π rad, 1 min = 60 s"], steps: [`${rpm} × 2π ÷ 60 = ${fmt(roundTo((rpm * 2 * Math.PI) / 60, 3))}`], data: { ask, rpm } }); }
    if (ask === "v") { const rad = r.int(5, 50) / 100, w = r.int(2, 150); return calc(r, { q: `A point on a wheel is ${fmt(rad)} m from the axle. The wheel spins at ${w} rad/s. What is the point's linear speed, in m/s?`, exact: rad * w, dp: 2, unit: "m/s", hints: ["v = ωr"], steps: [`${w} × ${fmt(rad)} = ${fmt(roundTo(rad * w, 4))}`], data: { ask, rad, w } }); }
    const w0b = r.int(10, 40), ab = -r.int(1, 8);
    const th = r.int(5, Math.floor((w0b * w0b) / (2 * -ab)));
    const w2 = w0b * w0b + 2 * ab * th;
    return calc(r, { q: `A spinning disc slows from ${w0b} rad/s with angular acceleration ${ab} rad/s². What is its angular velocity after it turns through ${th} rad, in rad/s?`, exact: Math.sqrt(w2), dp: 2, unit: "rad/s", hints: ["ω² = ω₀² + 2αθ"], steps: [`ω² = ${w0b}² + 2(${ab})(${th}) = ${w2}`, `ω = √${w2} = ${fmt(roundTo(Math.sqrt(w2), 3))}`], data: { ask, w0: w0b, a: ab, th } });
  },
};

G["sc2.torque"] = {
  lesson: "# Torque and rotational equilibrium\n\n**Torque** is the turning effect of a force: $\\tau = rF\\sin\\theta$, where $r$ is the distance from the pivot to where the force acts and $\\theta$ is the angle between $\\vec r$ and $\\vec F$. Units: N·m.\n\nAn object is in **rotational equilibrium** when clockwise torques balance counter-clockwise torques. On a seesaw: $m_1 g d_1 = m_2 g d_2$ (g cancels), so a lighter child must sit farther out.\n\nThis is why door handles are far from the hinges, and why a long wrench loosens a stuck bolt more easily. Use g = 9.8 m/s² when forces are needed. Try the *Forces & motion* lab.",
  gen(r, level) {
    const ask = L(level, ["tau", "seesaw", "seesaw", "three", r.pick(["tauAngle", "three"])]);
    if (ask === "tau" || ask === "tauAngle") { const F = r.int(5, 200), rr = r.int(5, 100) / 100, th = ask === "tau" ? 90 : r.pick([30, 45, 60, 120]); const T = rr * F * Math.sin((th * Math.PI) / 180); return calc(r, { q: `A ${F} N force is applied ${fmt(rr)} m from a pivot at ${th}° to the lever arm. What torque does it produce, in N·m?`, exact: T, dp: 2, unit: "N·m", hints: ["τ = rF sin θ"], steps: [`τ = ${fmt(rr)} × ${F} × sin ${th}° = ${fmt(roundTo(T, 3))}`], data: { ask, F, rr, th } }); }
    const m1 = r.int(15, 60), d1 = r.int(5, 30) / 10, m2 = r.int(15, 60);
    if (ask === "seesaw") return calc(r, { q: `A ${m1} kg child sits ${fmt(d1)} m from the pivot of a seesaw. How far from the pivot, on the other side, must a ${m2} kg child sit to balance it, in metres?`, exact: (m1 * d1) / m2, dp: 2, unit: "m", hints: ["m₁d₁ = m₂d₂ (g cancels)"], steps: [`d₂ = ${m1} × ${fmt(d1)} ÷ ${m2} = ${fmt(roundTo((m1 * d1) / m2, 3))}`], data: { ask, m1, d1, m2 } });
    const m3 = r.int(5, 30), d3 = r.int(5, 20) / 10;
    return calc(r, { q: `On one side of a seesaw a ${m1} kg child sits ${fmt(d1)} m from the pivot. On the other side a ${m3} kg child sits ${fmt(d3)} m from the pivot. Where must a ${m2} kg adult sit${(m1 * d1 - m3 * d3) >= 0 ? ", on the same side as the second child," : ", on the same side as the first child,"} to balance it (distance from the pivot, in metres)?`, exact: Math.abs(m1 * d1 - m3 * d3) / m2, dp: 2, unit: "m", hints: ["Sum the torques on each side (mass × distance).", "The adult must make up the difference."], steps: [`Side 1: ${m1}×${fmt(d1)} = ${fmt(m1 * d1)}; side 2: ${m3}×${fmt(d3)} = ${fmt(m3 * d3)} (kg·m)`, `d = |${fmt(m1 * d1)} − ${fmt(m3 * d3)}| ÷ ${m2} = ${fmt(roundTo(Math.abs(m1 * d1 - m3 * d3) / m2, 3))}`], data: { ask, m1, d1, m2, m3, d3 } });
  },
};

G["sc2.shm"] = {
  lesson: "# Simple harmonic motion\n\nWhen the restoring force is proportional to displacement, an object oscillates in **simple harmonic motion** (SHM). Its period does **not** depend on the amplitude.\n\nMass on a spring: $T = 2\\pi\\sqrt{\\dfrac{m}{k}}$. Simple pendulum (small swings): $T = 2\\pi\\sqrt{\\dfrac{L}{g}}$, independent of the bob's mass. Frequency $f = 1/T$, angular frequency $\\omega = 2\\pi f$, and the maximum speed is $v_{max} = A\\omega$.\n\nA grandfather clock's pendulum is about 0.99 m long so that each swing takes one second (T = 2 s). Car suspensions are springs tuned so the car does not bounce too slowly or too fast. Try the *Pendulum lab* and the *Springs & Hooke's law* lab.",
  gen(r, level) {
    const ask = L(level, ["pend", "spring", r.pick(["pend", "spring"]), "freq", r.pick(["vmax", "len"])]);
    const g = 9.8;
    if (ask === "pend") { const Lm = r.int(10, 300) / 100; return calc(r, { q: `What is the period of a simple pendulum ${fmt(Lm)} m long, in seconds? Use g = 9.8 m/s².`, exact: 2 * Math.PI * Math.sqrt(Lm / g), dp: 2, unit: "s", hints: ["T = 2π√(L/g)"], steps: [`T = 2π√(${fmt(Lm)} ÷ 9.8) = ${fmt(roundTo(2 * Math.PI * Math.sqrt(Lm / g), 3))}`], data: { ask, Lm } }); }
    if (ask === "len") { const T = r.int(5, 40) / 10; return calc(r, { q: `How long must a simple pendulum be to have a period of ${fmt(T)} s, in metres? Use g = 9.8 m/s².`, exact: g * (T / (2 * Math.PI)) ** 2, dp: 3, unit: "m", hints: ["L = g(T/2π)²"], steps: [`L = 9.8 × (${fmt(T)} ÷ 2π)² = ${fmt(roundTo(g * (T / (2 * Math.PI)) ** 2, 4))}`], data: { ask, T } }); }
    const mass = r.int(1, 40) / 10, k = r.int(5, 400);
    const T = 2 * Math.PI * Math.sqrt(mass / k);
    if (ask === "spring") return calc(r, { q: `A ${fmt(mass)} kg mass oscillates on a spring with k = ${k} N/m. What is the period, in seconds?`, exact: T, dp: 3, unit: "s", hints: ["T = 2π√(m/k)"], steps: [`T = 2π√(${fmt(mass)} ÷ ${k}) = ${fmt(roundTo(T, 4))}`], data: { ask, mass, k } });
    if (ask === "freq") return calc(r, { q: `A ${fmt(mass)} kg mass oscillates on a spring with k = ${k} N/m. What is the frequency, in hertz?`, exact: 1 / T, dp: 2, unit: "Hz", hints: ["T = 2π√(m/k)", "f = 1/T"], steps: [`T = ${fmt(roundTo(T, 4))} s`, `f = 1 ÷ ${fmt(roundTo(T, 4))} = ${fmt(roundTo(1 / T, 3))}`], data: { ask, mass, k } });
    const A = r.int(1, 30) / 100;
    return calc(r, { q: `A ${fmt(mass)} kg mass on a spring (k = ${k} N/m) oscillates with amplitude ${fmt(A)} m. What is its maximum speed, in m/s?`, exact: A * Math.sqrt(k / mass), dp: 3, unit: "m/s", hints: ["ω = √(k/m)", "v_max = Aω"], steps: [`ω = √(${k} ÷ ${fmt(mass)}) = ${fmt(roundTo(Math.sqrt(k / mass), 4))} rad/s`, `v_max = ${fmt(A)} × ${fmt(roundTo(Math.sqrt(k / mass), 4))} = ${fmt(roundTo(A * Math.sqrt(k / mass), 4))}`], data: { ask, mass, k, A } });
  },
};

G["sc2.doppler"] = {
  lesson: "# The Doppler effect (sound)\n\nWhen a sound source and a listener move relative to each other, the heard frequency shifts. Approaching: **higher** pitch; moving apart: **lower** pitch.\n\n$f' = f\\,\\dfrac{v + v_o}{v - v_s}$, where $v$ is the speed of sound (use 343 m/s), $v_o$ is the observer's speed (**positive toward** the source) and $v_s$ is the source's speed (**positive toward** the observer). Use negative values for motion away.\n\nYou hear this when an ambulance passes: the siren drops in pitch as it goes by. Police radar and medical ultrasound use the same effect with waves to measure speeds. Try the *Waves on a string & sound* lab.",
  gen(r, level) {
    const f = r.pick([300, 400, 440, 500, 600, 800, 1000, 1200]), v = 343;
    const vs = r.int(5, 40), vo = level === 5 ? r.int(2, 20) : 0;
    const toward = level === 1 ? true : r.chance(0.5);
    const sS = toward ? vs : -vs, sO = level === 5 ? (r.chance(0.5) ? vo : -vo) : 0;
    const fp = (f * (v + sO)) / (v - sS);
    const desc = `${f === 800 ? "An" : "A"} ${f} Hz siren is on a vehicle moving at ${vs} m/s ${toward ? "toward" : "away from"} a listener` + (level === 5 ? `, who is moving at ${vo} m/s ${sO > 0 ? "toward" : "away from"} the vehicle` : " standing still");
    return calc(r, { q: `${desc}. What frequency does the listener hear, in Hz? Use 343 m/s for the speed of sound.`, exact: fp, dp: 1, unit: "Hz", hints: ["f' = f (v + v_o) ÷ (v − v_s)", "Speeds toward the other are positive; away are negative."], steps: [`f' = ${f} × (343 ${sO >= 0 ? "+" : "−"} ${Math.abs(sO)}) ÷ (343 ${sS >= 0 ? "−" : "+"} ${Math.abs(sS)}) = ${fmt(roundTo(fp, 2))}`], data: { f, vs: sS, vo: sO } });
  },
};

G["sc2.photoelectric"] = {
  lesson: "# The photoelectric effect\n\nLight shining on a metal can knock out electrons, but only if each **photon** has enough energy. A photon's energy is $E = hf = \\dfrac{hc}{\\lambda}$; with $h = 4.14 \\times 10^{-15}$ eV·s, a handy form is $E(\\text{eV}) \\approx \\dfrac{1240}{\\lambda(\\text{nm})}$.\n\nThe metal's **work function** $\\phi$ is the minimum energy needed to free an electron. The ejected electrons' maximum kinetic energy is $KE_{max} = hf - \\phi$. Below the **threshold frequency** $f_0 = \\phi / h$ no electrons come out, however bright the light. The **stopping potential** $V_s$ (in volts) equals $KE_{max}$ in eV.\n\nEinstein's explanation of this effect earned him the 1921 Nobel Prize, and it is how solar cells and light sensors begin to work. Try the *Lenses, mirrors & refraction* lab.",
  gen(r, level) {
    const metals = [["sodium", 2.28], ["potassium", 2.30], ["calcium", 2.87], ["zinc", 4.33], ["copper", 4.70], ["caesium", 2.14]];
    const [metal, phi] = r.pick(metals);
    const ask = L(level, ["energy", "ke", "f0", "emit", r.pick(["ke", "f0", "emit"])]);
    if (ask === "energy") { const lam = r.int(20, 70) * 10; return calc(r, { q: `What is the energy of a photon of wavelength ${lam} nm, in electron-volts? Use E = 1240 ÷ λ (λ in nm).`, exact: 1240 / lam, dp: 2, unit: "eV", hints: ["E (eV) = 1240 ÷ λ (nm)"], steps: [`1240 ÷ ${lam} = ${fmt(roundTo(1240 / lam, 3))}`], data: { ask, lam } }); }
    if (ask === "f0") return calc(r, { q: `The work function of ${metal} is ${phi} eV. What is its threshold frequency, in units of 10¹⁴ Hz? Use h = 4.14 × 10⁻¹⁵ eV·s.`, exact: phi / 4.14e-15 / 1e14, dp: 2, unit: "× 10¹⁴ Hz", hints: ["f₀ = φ ÷ h"], steps: [`f₀ = ${phi} ÷ (4.14 × 10⁻¹⁵) = ${fmt(roundTo(phi / 4.14e-15 / 1e14, 3))} × 10¹⁴ Hz`], data: { ask, phi } });
    let lam;
    for (let t = 0; t < 50; t++) { lam = r.int(15, 60) * 10; if (Math.abs(1240 / lam - phi) > 0.1) break; }
    const E = 1240 / lam;
    if (ask === "emit") { const correct = E > phi ? "yes" : "no"; return mcProblem(r, { q: `Light of wavelength ${lam} nm shines on ${metal} (work function ${phi} eV). Will electrons be emitted? (E = 1240 ÷ λ eV, λ in nm)`, correct, wrongs: ["yes", "no"], n: 2, order: ["yes", "no"], eliminate: false, hints: ["Compare the photon energy with the work function."], steps: [`E = 1240 ÷ ${lam} = ${fmt(roundTo(E, 3))} eV ${E > phi ? ">" : "<"} ${phi} eV.`, `**Answer:** ${correct}`], data: { ask, lam, phi } }); }
    if (E <= phi) lam = Math.floor(1240 / (phi + 0.5) / 10) * 10;
    const E2 = 1240 / lam;
    return calc(r, { q: `Light of wavelength ${lam} nm shines on ${metal} (work function ${phi} eV). What is the maximum kinetic energy of the ejected electrons, in eV? Use E = 1240 ÷ λ (λ in nm).`, exact: E2 - phi, dp: 2, unit: "eV", hints: ["Photon energy E = 1240 ÷ λ", "KE_max = E − φ"], steps: [`E = 1240 ÷ ${lam} = ${fmt(roundTo(E2, 3))} eV`, `KE = ${fmt(roundTo(E2, 3))} − ${phi} = ${fmt(roundTo(E2 - phi, 3))}`], data: { ask, lam, phi } });
  },
};

G["sc2.hubble"] = {
  lesson: "# Hubble's law\n\nAlmost all galaxies are moving away from us, and the farther away they are, the faster they recede: $v = H_0 d$. The **Hubble constant** $H_0$ is about 70 km/s per megaparsec (1 Mpc ≈ 3.26 million light-years); measurements range from roughly 67 to 73.\n\nThis pattern is evidence that **space itself is expanding**. Running the expansion backwards gives a rough age for the universe, the **Hubble time** $t \\approx 1/H_0$. In convenient units, $t(\\text{billion years}) \\approx \\dfrac{978}{H_0}$ when $H_0$ is in km/s/Mpc, about 14 billion years for $H_0 = 70$.\n\nFor nearby galaxies the redshift $z \\approx v/c$ (c = 300 000 km/s). Try the *Star life cycles & the HR diagram* lab.",
  gen(r, level) {
    const H0 = level <= 2 ? 70 : r.int(65, 75);
    const ask = L(level, ["v", "d", r.pick(["v", "d"]), "age", r.pick(["z", "age", "d"])]);
    if (ask === "v") { const d = r.int(5, 500); return calc(r, { q: `A galaxy is ${d} Mpc away. Using H₀ = ${H0} km/s/Mpc, how fast is it receding, in km/s?`, exact: H0 * d, dp: 0, unit: "km/s", hints: ["v = H₀d"], steps: [`${H0} × ${d} = ${H0 * d}`], data: { ask, H0, d } }); }
    if (ask === "d") { const v = r.int(10, 3000) * 10; return calc(r, { q: `A galaxy recedes at ${v.toLocaleString("en-US")} km/s. Using H₀ = ${H0} km/s/Mpc, how far away is it, in Mpc?`, exact: v / H0, dp: 1, unit: "Mpc", hints: ["d = v ÷ H₀"], steps: [`${v} ÷ ${H0} = ${fmt(roundTo(v / H0, 2))}`], data: { ask, H0, v } }); }
    if (ask === "age") return calc(r, { q: `Estimate the Hubble time 1/H₀ for H₀ = ${H0} km/s/Mpc, in billions of years. Use t ≈ 978 ÷ H₀.`, exact: 978 / H0, dp: 1, unit: "billion years", hints: ["t ≈ 978 ÷ H₀ (H₀ in km/s/Mpc)"], steps: [`978 ÷ ${H0} = ${fmt(roundTo(978 / H0, 2))}`], data: { ask, H0 } });
    const d = r.int(10, 300);
    return calc(r, { q: `A galaxy is ${d} Mpc away. Using H₀ = ${H0} km/s/Mpc and z ≈ v/c with c = 300 000 km/s, estimate its redshift z.`, exact: (H0 * d) / 300000, dp: 4, hints: ["v = H₀d", "z ≈ v ÷ c"], steps: [`v = ${H0 * d} km/s`, `z = ${H0 * d} ÷ 300000 = ${fmt(roundTo((H0 * d) / 300000, 5))}`], data: { ask, H0, d } });
  },
};

/* =================================================================== COLLEGE: BIOLOGY */
G["sc2.binomGen"] = {
  lesson: "# Genetics and the binomial distribution\n\nEach child of the same parents is an independent \"trial\". If the chance a child shows a trait is $p$, the probability that exactly $k$ of $n$ children show it is\n\n$P = \\binom{n}{k}p^k(1-p)^{n-k}$.\n\nFor two carriers of a recessive condition (Aa × Aa), $p = 1/4$ for an affected child. For Aa × aa, $p = 1/2$. The binomial coefficient counts the different birth orders: for 2 affected out of 3 there are $\\binom{3}{2} = 3$ orders.\n\nGenetic counsellors use exactly this to explain risks to families. Example: Aa × Aa with 2 children: P(both unaffected) = (3/4)² = 9/16. Try the *Punnett squares* lab.",
  gen(r, level) {
    const cross = r.pick([["Aa × Aa", 1, 4, "recessive (aa)"], ["Aa × aa", 1, 2, "recessive (aa)"], ["Aa × Aa", 3, 4, "dominant (A_)"]]);
    const [label, pn, pd, trait] = cross;
    const n = r.int(2, L(level, [2, 3, 3, 4, 5])), k = r.int(0, n);
    const num = nCr(n, k) * pn ** k * (pd - pn) ** (n - k), den = pd ** n;
    const g = gcd(num, den);
    return { q: `Parents ${label} have ${n} children. Each child independently has probability ${pn}/${pd} of showing the ${trait} phenotype. What is the probability that **exactly ${k}** of the ${n} children show it? Give a fraction.`, a: { kind: "frac", n: num / g, d: den / g }, keypad: "frac",
      hints: ["P = C(n,k) p^k (1−p)^(n−k)", `p = ${pn}/${pd}, 1 − p = ${pd - pn}/${pd}`], steps: [`C(${n},${k}) = ${nCr(n, k)}`, `P = ${nCr(n, k)} × (${pn}/${pd})^${k} × (${pd - pn}/${pd})^${n - k} = ${num}/${den}${g > 1 ? ` = ${num / g}/${den / g}` : ""}`, `**Answer:** ${num / g}/${den / g}`], data: { pn, pd, n, k } };
  },
};

const OSM = [["glucose", 1], ["sucrose", 1], ["NaCl", 2], ["KCl", 2], ["CaCl₂", 3]];
G["sc2.tonicity"] = {
  lesson: "# Osmosis and tonicity\n\nWater crosses a selectively permeable membrane from where the **solute concentration is lower** to where it is **higher** (osmosis). What matters is the total concentration of dissolved particles, the **osmolarity**: osmolarity = i × molarity, where i is the number of particles per formula unit (1 for glucose, 2 for NaCl, 3 for CaCl₂).\n\nCompared with a cell, a solution is **hypertonic** if its osmolarity is higher (water leaves; animal cells shrivel), **hypotonic** if lower (water enters; animal cells swell and may burst) and **isotonic** if equal (no net movement). Human cells are about 0.30 osmol/L inside.\n\nThat is why hospital IV drips use 0.9% saline (about 0.15 M NaCl ≈ 0.30 osmol/L) and never pure water. Try the *Cell explorer* lab.",
  gen(r, level) {
    const [sol, i] = level <= 1 ? r.pick(OSM.slice(0, 2)) : r.pick(OSM);
    const cell = 0.30;
    const M = roundTo(r.pick([0.05, 0.10, 0.15, 0.20, 0.30, 0.40, 0.50, 0.60, 0.075, 0.25]), 3);
    const osm = roundTo(i * M, 4);
    const ton = osm > cell + 1e-9 ? "hypertonic" : osm < cell - 1e-9 ? "hypotonic" : "isotonic";
    const askWater = level >= 3 && r.chance(0.5);
    const base = `A red blood cell (internal concentration about 0.30 osmol/L) is placed in ${fmt(M)} M ${sol}${i > 1 ? ` (dissociates into ${i} particles)` : ""}. The membrane is permeable to water but not to the solute.`;
    if (askWater) {
      const correct = ton === "hypertonic" ? "water moves out and the cell shrinks" : ton === "hypotonic" ? "water moves in and the cell swells" : "no net water movement; the cell keeps its shape";
      return mcProblem(r, { q: `${base} What happens to the cell?`, correct, wrongs: ["water moves out and the cell shrinks", "water moves in and the cell swells", "no net water movement; the cell keeps its shape", "solute moves into the cell until it bursts"], n: 4,
        hints: ["Find the solution's osmolarity: i × M.", "Water moves toward the higher osmolarity."], steps: [`Osmolarity = ${i} × ${fmt(M)} = ${fmt(osm)} osmol/L vs 0.30 inside: **${ton}**.`, `**Answer:** ${correct}`], data: { M, i, mode: "water" } });
    }
    return mcProblem(r, { q: `${base} Relative to the cell, the solution is...`, correct: ton, wrongs: ["hypertonic", "hypotonic", "isotonic"], n: 3, order: ["hypotonic", "isotonic", "hypertonic"], eliminate: false,
      hints: ["Osmolarity = i × molarity.", "Compare with 0.30 osmol/L."], steps: [`Osmolarity = ${i} × ${fmt(M)} = ${fmt(osm)} osmol/L.`, `**Answer:** ${ton}`], data: { M, i, mode: "ton" } });
  },
};

/* =================================================================== SKILLS */
const S = (id, name, grade, category, topic, std, gen, params = {}) => ({ id, name, grade, category, topic, std, gen, params });
const V = (grade) => S(`sc2-${grade === "college" ? "c" : grade}-vocab`, "Science vocabulary", grade, "method", "Vocabulary", "SCI-VOC", "sc2.vocab", { from: grade, to: grade });

export const SKILLS = [
  /* 9 */
  S("sc2-9-displacement", "Distance and displacement", "9", "physics", "Motion", "HS-PS2-1", "sc2.displacement"),
  S("sc2-9-efficiency", "Energy efficiency", "9", "physics", "Work & energy", "HS-PS3-3", "sc2.efficiency"),
  S("sc2-9-enzymes", "Enzymes", "9", "life", "Biochemistry", "HS-LS1-6", "sc2.b.9-enzymes"),
  S("sc2-9-unit-conv", "Unit conversions (dimensional analysis)", "9", "method", "Measurement & data", "HS-SEP", "sc2.unitConv"),
  S("sc2-9-covalent-names", "Naming covalent compounds", "9", "chemistry", "Bonding", "HS-PS1-1", "sc2.covalentName"),
  V("9"),
  /* 10 */
  S("sc2-10-friction", "Friction force (f = μN)", "10", "physics", "Forces & motion", "HS-PS2-1", "sc2.friction"),
  S("sc2-10-vsepr", "Molecular shapes (VSEPR)", "10", "chemistry", "Bonding", "HS-PS1-3", "sc2.b.10-vsepr"),
  S("sc2-10-incomplete", "Incomplete dominance and codominance", "10", "life", "Heredity", "HS-LS3-3", "sc2.incomplete"),
  S("sc2-10-harmonics", "Standing waves and harmonics", "10", "physics", "Waves", "HS-PS4-1", "sc2.harmonics"),
  S("sc2-10-climate-factors", "What controls climate?", "10", "earth", "Climate", "HS-ESS2-4", "sc2.b.10-climate-factors"),
  V("10"),
  /* 11 */
  S("sc2-11-gas-stoich", "Gas volumes at STP", "11", "chemistry", "Gases", "HS-PS1-7", "sc2.gasStoich"),
  S("sc2-11-rxn-heat", "Heat from a reaction (q = n·ΔH)", "11", "chemistry", "Energy in reactions", "HS-PS1-4", "sc2.rxnHeat"),
  S("sc2-11-surface-g", "Gravity on other worlds (g = GM/r²)", "11", "physics", "Gravitation", "HS-PS2-4", "sc2.surfaceG"),
  S("sc2-11-ox-num", "Oxidation numbers", "11", "chemistry", "Redox", "HS-PS1-2", "sc2.oxNum"),
  S("sc2-11-gen-prob", "Probability with several genes", "11", "life", "Heredity", "HS-LS3-3", "sc2.genProb"),
  V("11"),
  /* 12 */
  S("sc2-12-lechatelier", "Le Châtelier's principle", "12", "chemistry", "Equilibrium", "HS-PS1-6", "sc2.b.12-lechatelier"),
  S("sc2-12-acid-strength", "Strong and weak acids and bases", "12", "chemistry", "Acids & bases", "HS-PS1-2", "sc2.c.12-acid-strength"),
  S("sc2-12-work-friction", "Work, energy and friction", "12", "physics", "Work & energy", "HS-PS3-1", "sc2.workFriction"),
  S("sc2-12-induction", "Electromagnetic induction", "12", "physics", "Electricity & magnetism", "HS-PS2-5", "sc2.b.12-induction"),
  S("sc2-12-pcr", "PCR: copying DNA", "12", "life", "Biotechnology", "HS-LS3-1", "sc2.pcr"),
  V("12"),
  /* college */
  S("sc2-c-func-groups", "Identify functional groups", "college", "chemistry", "Organic chemistry", "CHEM-201", "sc2.funcGroup"),
  S("sc2-c-alkane-names", "Naming alkanes (IUPAC)", "college", "chemistry", "Organic chemistry", "CHEM-201", "sc2.alkaneName"),
  S("sc2-c-alkene-alcohol-names", "Naming alkenes and alcohols", "college", "chemistry", "Organic chemistry", "CHEM-201", "sc2.alkeneAlcohol"),
  S("sc2-c-dou", "Degrees of unsaturation", "college", "chemistry", "Organic chemistry", "CHEM-201", "sc2.dou"),
  S("sc2-c-isomers", "Structural isomers of alkanes", "college", "chemistry", "Organic chemistry", "CHEM-201", "sc2.isomers"),
  S("sc2-c-percent-yield", "Percent yield", "college", "chemistry", "Stoichiometry", "CHEM-101", "sc2.percentYield"),
  S("sc2-c-colligative", "Freezing and boiling point changes", "college", "chemistry", "Solutions", "CHEM-102", "sc2.colligative"),
  S("sc2-c-weak-acid", "pH of a weak acid (Ka)", "college", "chemistry", "Acids & bases", "CHEM-102", "sc2.weakAcid"),
  S("sc2-c-strong-ph", "pH of strong acids and bases", "college", "chemistry", "Acids & bases", "CHEM-102", "sc2.strongPH"),
  S("sc2-c-titration-ratio", "Titrations with mole ratios", "college", "chemistry", "Acids & bases", "CHEM-102", "sc2.titrationRatio"),
  S("sc2-c-hess", "Hess's law", "college", "chemistry", "Thermochemistry", "CHEM-101", "sc2.hess"),
  S("sc2-c-rate-law", "Rate laws from initial rates", "college", "chemistry", "Kinetics", "CHEM-102", "sc2.rateLaw"),
  S("sc2-c-first-order", "First-order kinetics and half-life", "college", "chemistry", "Kinetics", "CHEM-102", "sc2.firstOrder"),
  S("sc2-c-gibbs-k", "Free energy and K (ΔG° = −RT ln K)", "college", "chemistry", "Thermochemistry", "CHEM-102", "sc2.gibbsK"),
  S("sc2-c-efield", "Electric field of point charges", "college", "physics", "Electricity & magnetism", "PHYS-202", "sc2.eField"),
  S("sc2-c-potential", "Electric potential and energy", "college", "physics", "Electricity & magnetism", "PHYS-202", "sc2.potential"),
  S("sc2-c-capacitors", "Capacitors in series and parallel", "college", "physics", "Electricity & magnetism", "PHYS-202", "sc2.capacitors"),
  S("sc2-c-rc", "RC circuits", "college", "physics", "Electricity & magnetism", "PHYS-202", "sc2.rc"),
  S("sc2-c-kirchhoff", "Combination circuits (Ohm and Kirchhoff)", "college", "physics", "Electricity & magnetism", "PHYS-202", "sc2.circuitCombo"),
  S("sc2-c-mag-force", "Magnetic force on charges and wires", "college", "physics", "Electricity & magnetism", "PHYS-202", "sc2.magForce"),
  S("sc2-c-faraday", "Faraday's law", "college", "physics", "Electricity & magnetism", "PHYS-202", "sc2.faraday"),
  S("sc2-c-transformer", "Transformers", "college", "physics", "Electricity & magnetism", "PHYS-202", "sc2.transformer"),
  S("sc2-c-collisions", "Collisions in one dimension", "college", "physics", "Mechanics", "PHYS-201", "sc2.collision"),
  S("sc2-c-rot-kin", "Rotational kinematics", "college", "physics", "Mechanics", "PHYS-201", "sc2.rotKin"),
  S("sc2-c-torque", "Torque and equilibrium", "college", "physics", "Mechanics", "PHYS-201", "sc2.torque"),
  S("sc2-c-shm", "Simple harmonic motion", "college", "physics", "Mechanics", "PHYS-201", "sc2.shm"),
  S("sc2-c-doppler", "The Doppler effect", "college", "physics", "Waves", "PHYS-201", "sc2.doppler"),
  S("sc2-c-photoelectric", "The photoelectric effect", "college", "physics", "Modern physics", "PHYS-203", "sc2.photoelectric"),
  S("sc2-c-hubble", "Hubble's law", "college", "space", "Cosmology", "ASTR-101", "sc2.hubble"),
  S("sc2-c-binom-genetics", "Genetics and the binomial distribution", "college", "life", "Genetics", "BIO-201", "sc2.binomGen"),
  S("sc2-c-tonicity", "Osmosis and tonicity", "college", "life", "Cells", "BIO-101", "sc2.tonicity"),
  V("college"),
];

export const GENERATORS = G;
