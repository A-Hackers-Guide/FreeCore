// FreeArithmetic: Health & PE subject. Generator prefix "hl.", skill ids "hl-".
// Pure ES module, no DOM. See engine/contract.js (sections 2-5 and 7).
// Numeric generators are procedural; concept skills draw from original banks in ./banks.js.
import { L, clamp, sum, num, mc, nChoices, esc, fmt, roundTo, NAMES, bankGen, classifyGen, orderGen, polishGenerators } from "./util.js";
import { BANKS, SETS, ORDERS, FOODS } from "./banks.js";
import { GENERATORS as MORE_GENERATORS, SKILLS as MORE_SKILLS } from "./more.js";

export { BANKS, SETS, ORDERS, FOODS };

export const SUBJECT = {
  id: "health", name: "Health & PE", categories: [
    { id: "nutrition", name: "Nutrition" }, { id: "body", name: "Body care & hygiene" }, { id: "fitness", name: "Fitness & PE" },
    { id: "sports", name: "Sports & games rules" }, { id: "safety", name: "Safety & first aid" }, { id: "mind", name: "Feelings & mental health" },
    { id: "choices", name: "Healthy choices" }],
};

const G = {};
G["hl.mc"] = bankGen(BANKS);
G["hl.classify"] = classifyGen(SETS);
G["hl.order"] = orderGen(ORDERS);

// Avoid rounding ties: true when x is (almost) exactly halfway at dp decimals.
const nearHalf = (x, dp = 0) => { const k = x * 10 ** dp; return Math.abs(k - Math.floor(k) - 0.5) < 1e-6; };
const pick2 = (r) => r.sample(NAMES, 2);

/* ============================================================ NUTRIENTS */
export const NUTRIENTS = {
  calcium: { src: ["milk", "cheese", "yogurt", "cottage cheese"], poor: ["apple", "grapes", "rice", "pasta", "cucumber", "watermelon"], job: "Build strong bones and teeth" },
  protein: { src: ["egg", "chicken", "fish", "beef", "tofu", "peanuts", "turkey", "shrimp"], poor: ["apple", "grapes", "watermelon", "cucumber", "lettuce", "celery"], job: "Build and repair muscles and other body tissues" },
  "vitamin C": { src: ["orange", "strawberries", "kiwi", "bell pepper", "broccoli"], poor: ["bread", "rice", "pasta", "egg", "chicken", "cheese"], job: "Help heal cuts and support the immune system" },
  "vitamin A": { src: ["carrot", "sweet potato", "spinach"], poor: ["rice", "bread", "pasta", "chicken", "oatmeal", "apple"], job: "Keep eyes healthy, especially for seeing in dim light" },
  fibre: { src: ["oatmeal", "whole-wheat bread", "pear", "raspberries", "broccoli", "peas"], poor: ["milk", "cheese", "egg", "chicken", "fish", "beef"], job: "Keep digestion regular and help you feel full" },
  carbohydrates: { src: ["bread", "rice", "pasta", "oatmeal", "potato"], poor: ["egg", "chicken", "fish", "cheese", "beef"], job: "Give the body its main source of energy" },
};
G["hl.nutrient"] = {
  lesson: "Foods contain **nutrients**: the things your body uses to grow, move and stay healthy.\n\n**Carbohydrates** (bread, rice, pasta, oats) are the body's main energy source. **Protein** (eggs, fish, chicken, beans, nuts, tofu) builds and repairs muscles. **Calcium** (milk, cheese, yogurt) builds bones and teeth. **Vitamin C** (oranges, strawberries, peppers) helps heal cuts and fight germs. **Vitamin A** (carrots, sweet potatoes, leafy greens) helps your eyes. **Fibre** (whole grains, fruit, vegetables) keeps digestion running smoothly.\n\nEating a variety of foods is the easiest way to get all of them.",
  gen(r, level) {
    const keys = Object.keys(NUTRIENTS);
    const k = r.pick(keys), N = NUTRIENTS[k];
    if (level <= 3) {
      const food = r.pick(N.src);
      return mc(r, {
        q: `Which food is a good source of **${k}**?`, correct: food, wrongs: N.poor, n: nChoices(level),
        hints: ["Think about which food group is known for this nutrient.", `${k[0].toUpperCase() + k.slice(1)} helps your body: ${N.job.toLowerCase()}.`],
        steps: [`${food[0].toUpperCase() + food.slice(1)} is a good source of ${k}. The other choices have little ${k}.`, `**Answer:** ${food}`],
        data: { mode: "food", nutrient: k },
      });
    }
    if (level === 4) {
      return mc(r, {
        q: `What is the main job of **${k}** in your body?`, correct: N.job, wrongs: keys.filter((x) => x !== k).map((x) => NUTRIENTS[x].job), n: 4,
        hints: ["Think about foods rich in this nutrient and what they do for you.", `Foods like ${N.src.slice(0, 2).join(" and ")} are rich in ${k}.`],
        steps: [`${k[0].toUpperCase() + k.slice(1)}: ${N.job.toLowerCase()}.`, `**Answer:** ${N.job}`],
        data: { mode: "job", nutrient: k },
      });
    }
    return mc(r, {
      q: `Which nutrient's main job is to: **${N.job.toLowerCase()}**?`, correct: k, wrongs: keys.filter((x) => x !== k), n: 5,
      hints: ["Picture a food that does this job, then name its nutrient.", `Foods like ${N.src.slice(0, 2).join(" and ")} are rich in it.`],
      steps: [`${N.job} is the job of ${k}.`, `**Answer:** ${k}`],
      data: { mode: "name", nutrient: k },
    });
  },
};

/* ============================================================ PLATE */
const PLATE_GROUPS = ["fruits", "vegetables", "grains", "protein", "dairy"];
const GROUP_NAME = { fruits: "Fruits", vegetables: "Vegetables", grains: "Grains", protein: "Protein foods", dairy: "Dairy" };
G["hl.plate"] = {
  lesson: "A healthy **plate** has foods from different groups. Many countries use a food picture like this; the plate here follows the US **MyPlate** model (other countries group foods a little differently). Picture your plate split into parts: **fruits**, **vegetables**, **grains** and **protein foods**, with **dairy** (like a glass of milk or a yogurt) on the side.\n\nFruits and vegetables together can fill about **half** the plate. Grains and protein foods share the other half.\n\nIf your meal is missing a group, you can add it at your next snack or meal.",
  gen(r, level) {
    if (level <= 2) {
      const g = r.pick(PLATE_GROUPS);
      const res = mc(r, {
        q: "Which food group belongs in the part of the plate marked **?**", correct: GROUP_NAME[g], wrongs: PLATE_GROUPS.filter((x) => x !== g).map((x) => GROUP_NAME[x]), n: level === 1 ? 3 : 4,
        hints: ["Look at the groups that are already labelled. Which one is missing?", "The five groups are fruits, vegetables, grains, protein foods and dairy."],
        steps: [`The labelled parts show the other groups, so the **?** part is ${GROUP_NAME[g]}.`, `**Answer:** ${GROUP_NAME[g]}`],
        data: { mode: "label", group: g },
      });
      res.visual = { type: "health-plate", highlight: g, hide: g };
      return res;
    }
    const missing = r.pick(PLATE_GROUPS);
    const nItems = level === 3 ? 3 : 4;
    const present = r.sample(PLATE_GROUPS.filter((x) => x !== missing), nItems);
    const meal = present.map((g) => r.pick(FOODS.filter((f) => f[1] === g && f[2])));
    const foods = {};
    meal.forEach((f) => { foods[f[1]] = f[2]; });
    const res = mc(r, {
      q: `A lunch has ${meal.map((f) => `**${f[0]}**`).join(", ")}. Which food group from the plate is **not** in this lunch?`,
      correct: GROUP_NAME[missing], wrongs: PLATE_GROUPS.filter((x) => x !== missing).map((x) => GROUP_NAME[x]), n: level === 5 ? 5 : 4,
      hints: ["Sort each food into its group first.", meal.map((f) => `${f[0]} is ${GROUP_NAME[f[1]].toLowerCase()}`).join("; ") + "."],
      steps: [...meal.map((f) => `${f[0]}: ${GROUP_NAME[f[1]]}.`), `No food is from **${GROUP_NAME[missing]}**${nItems === 3 ? " (one other group is also missing, but it is not a choice)" : ""}.`, `**Answer:** ${GROUP_NAME[missing]}`],
      data: { mode: "missing", group: missing, present },
    });
    if (nItems === 3) {
      // Keep the question unambiguous: the other absent group must not be offered.
      const other = PLATE_GROUPS.find((g) => g !== missing && !present.includes(g));
      const idx = res.choices.indexOf(GROUP_NAME[other]);
      if (idx >= 0) {
        const pool = PLATE_GROUPS.map((g) => GROUP_NAME[g]).filter((x) => !res.choices.includes(x) && x !== GROUP_NAME[other]);
        if (pool.length) res.choices[idx] = pool[0]; else { res.choices.splice(idx, 1); res.a.index = res.choices.indexOf(GROUP_NAME[missing]); }
        res.data.opts = res.choices.slice();
      }
    }
    res.visual = { type: "health-plate", foods, labels: false };
    return res;
  },
};

/* ============================================================ NUTRITION LABELS */
export const DV = { fat: 78, satfat: 20, sodium: 2300, carbs: 275, fibre: 28, addsugar: 50, protein: 50, calcium: 1300, iron: 18, potassium: 4700 };
const DV_INFO = { fat: ["Total fat", "g"], satfat: ["Saturated fat", "g"], sodium: ["Sodium", "mg"], carbs: ["Total carbohydrate", "g"], fibre: ["Dietary fibre", "g"],
  addsugar: ["Added sugars", "g"], protein: ["Protein", "g"], calcium: ["Calcium", "mg"], iron: ["Iron", "mg"], potassium: ["Potassium", "mg"] };
const LABEL_FOODS = [
  ["granola bar", "1 bar (40 g)", 40, [3, 8], [20, 30], [2, 5]], ["trail mix", "1/4 cup (35 g)", 35, [8, 14], [12, 20], [4, 7]],
  ["tomato soup", "1 cup (245 g)", 245, [1, 5], [15, 25], [2, 5]], ["whole-grain cereal", "1 cup (40 g)", 40, [1, 3], [28, 34], [3, 6]],
  ["crackers", "8 crackers (30 g)", 30, [3, 7], [18, 23], [2, 4]], ["yogurt cup", "1 cup (170 g)", 170, [0, 5], [12, 22], [8, 16]],
  ["pasta", "2 oz dry (56 g)", 56, [1, 2], [38, 43], [6, 8]], ["veggie burger", "1 patty (70 g)", 70, [4, 9], [6, 12], [10, 15]],
  ["peanut butter", "2 tbsp (32 g)", 32, [14, 17], [6, 8], [7, 8]], ["frozen pizza slice", "1 slice (110 g)", 110, [9, 14], [30, 38], [10, 14]],
  ["oat muffin", "1 muffin (60 g)", 60, [5, 10], [26, 34], [3, 6]], ["bean burrito", "1 burrito (200 g)", 200, [7, 12], [45, 55], [10, 14]],
];
const calOf = (f, c, p) => 9 * f + 4 * c + 4 * p;
function makeFood(r) {
  const [name, serving, grams, fr, cr, pr] = r.pick(LABEL_FOODS);
  const fat = r.int(fr[0], fr[1]), carbs = r.int(cr[0], cr[1]), protein = r.int(pr[0], pr[1]);
  const fibre = r.int(0, Math.min(8, Math.floor(carbs / 4))), sugars = r.int(0, Math.max(1, Math.floor(carbs / 2)));
  const sodium = r.int(5, 60) * 10;
  return { name, serving, grams, fat, carbs, protein, fibre, sugars, sodium, cal: calOf(fat, carbs, protein) };
}
function labelVisual(food, { servings = 2, cal = true, dv = {}, show = ["fat", "sodium", "carbs", "fibre", "sugars", "protein"], extra = {} } = {}) {
  const rows = [];
  const pct = (k, amt) => (dv[k] === "?" ? "?" : dv[k] === false ? "" : `${Math.round((amt / DV[k]) * 100)}%`);
  for (const k of show) {
    if (k === "fat") rows.push(["Total fat", `${food.fat} g`, pct("fat", food.fat), 0]);
    if (k === "sodium") rows.push(["Sodium", `${food.sodium} mg`, pct("sodium", food.sodium), 0]);
    if (k === "carbs") rows.push(["Total carbohydrate", `${food.carbs} g`, pct("carbs", food.carbs), 0]);
    if (k === "fibre") rows.push(["Dietary fibre", `${food.fibre} g`, pct("fibre", food.fibre), 1]);
    if (k === "sugars") rows.push(["Total sugars", `${food.sugars} g`, "", 1]);
    if (k === "protein") rows.push(["Protein", `${food.protein} g`, dv.protein === undefined ? "" : pct("protein", food.protein), 0]);
  }
  for (const [k, amt] of Object.entries(extra)) rows.push([DV_INFO[k][0], `${amt} ${DV_INFO[k][1]}`, pct(k, amt), 0]);
  return { type: "health-label", name: food.name, serving: food.serving, servings, cal: cal === true ? food.cal : cal, rows };
}

G["hl.label"] = {
  lesson: (p = {}) => ({
    cal: "Food energy is measured in **calories**. The three macronutrients give different amounts per gram:\n\n**Carbohydrate: 4 calories per gram. Protein: 4 calories per gram. Fat: 9 calories per gram.**\n\nTo find total calories, multiply each amount in grams by its calories per gram and add: for 10 g fat, 20 g carbohydrate and 5 g protein, $9 \\times 10 + 4 \\times 20 + 4 \\times 5 = 190$ calories.\n\nAll the numbers on a label are for **one serving**. If you eat 2 servings, double them. (Real labels round their numbers, so your answer may differ slightly from a printed label.)",
    pct: "To find what **percent of a food's calories** comes from one macronutrient, first find the calories from it (fat: 9 per gram; carbohydrate and protein: 4 per gram), then divide by the total calories and multiply by 100.\n\nExample: 8 g fat gives $8 \\times 9 = 72$ calories. If the food has 240 calories, $72 \\div 240 \\times 100 = 30\\%$ of the calories come from fat.\n\nThis is a useful way to compare foods, not a rule about any single food.",
    dv: "On a US Nutrition Facts label, the **% Daily Value (%DV)** shows how much one serving gives toward a daily reference amount, based on a 2,000-calorie reference diet used for general advice (your own needs may differ).\n\n**%DV = amount in one serving ÷ Daily Value × 100.**\n\nDaily Values used here (the current US label values): total fat 78 g, saturated fat 20 g, sodium 2,300 mg, total carbohydrate 275 g, dietary fibre 28 g, added sugars 50 g, protein 50 g, calcium 1,300 mg, iron 18 mg, potassium 4,700 mg.\n\nA quick guide: about 5% DV or less is low, 20% DV or more is high.",
    servings: "Every number on a nutrition label is for **one serving**, and the top of the label says how many **servings per container** there are.\n\nIf you eat 2 servings, multiply the numbers by 2. If you eat half a serving, multiply by 0.5.\n\nTo find how many servings are in a container, divide the container's total amount by the serving size.",
    meal: "To find the total energy in a **meal**, find the calories for each food and add them.\n\nFor each food: calories = $9 \\times$ fat grams $+ 4 \\times$ carbohydrate grams $+ 4 \\times$ protein grams, then multiply by the number of servings eaten.\n\nCalorie needs vary a lot from person to person with age, size, growth and activity. Totals like these are for understanding labels, not for setting personal targets; a doctor or dietitian can help with individual needs.",
  }[p.mode] || ""),
  gen(r, level0, p = {}) {
    const mode = p.mode || "cal";
    const level = Math.min(5, level0 + (p.shift || 0));
    const food = makeFood(r);
    if (mode === "cal") {
      if (level <= 2) {
        const k = level === 1 ? r.pick(["carbs", "protein"]) : "fat";
        const per = k === "fat" ? 9 : 4, g = food[k], nm = { carbs: "carbohydrate", protein: "protein", fat: "fat" }[k];
        return {
          q: `One serving of ${food.name} has **${g} g of ${nm}**. How many calories come from the ${nm}?`, a: num(per * g), unit: "calories",
          hints: ["Carbohydrate and protein give 4 calories per gram; fat gives 9.", `Multiply ${g} by ${per}.`],
          steps: [`${nm[0].toUpperCase() + nm.slice(1)} gives ${per} calories per gram.`, `$${g} \\times ${per} = ${per * g}$ calories.`],
          data: { mode, ask: k, g }, visual: labelVisual(food, { cal: "?" }),
        };
      }
      const servings = level === 3 ? 1 : level === 4 ? r.int(2, 3) : r.pick([1.5, 2.5, 3.5]);
      const total = food.cal * servings;
      const q = level === 3 ? `Use the label. How many calories are in **one serving** of ${food.name}?`
        : `Use the label. How many calories are in **${fmt(servings)} servings** of ${food.name}?`;
      return {
        q, a: num(total), unit: "calories",
        hints: ["Fat: 9 calories per gram. Carbohydrate and protein: 4 calories per gram.", `One serving: $9 \\times ${food.fat} + 4 \\times ${food.carbs} + 4 \\times ${food.protein}$.`, ...(servings !== 1 ? [`Then multiply by ${fmt(servings)}.`] : [])],
        steps: [`Fat: $9 \\times ${food.fat} = ${9 * food.fat}$. Carbohydrate: $4 \\times ${food.carbs} = ${4 * food.carbs}$. Protein: $4 \\times ${food.protein} = ${4 * food.protein}$.`,
          `One serving: $${9 * food.fat} + ${4 * food.carbs} + ${4 * food.protein} = ${food.cal}$ calories.`, ...(servings !== 1 ? [`$${food.cal} \\times ${fmt(servings)} = ${fmt(total)}$ calories.`] : [])],
        data: { mode, fat: food.fat, carbs: food.carbs, protein: food.protein, servings }, visual: labelVisual(food, { cal: "?", servings: 4 }),
      };
    }
    if (mode === "pct") {
      let f = food;
      for (let t = 0; t < 30; t++) { f = makeFood(r); const parts = { fat: 9 * f.fat, carbs: 4 * f.carbs, protein: 4 * f.protein }; if (!Object.values(parts).some((v) => nearHalf((100 * v) / f.cal))) break; }
      const ask = level <= 2 ? "fat" : level === 3 ? "carbs" : level === 4 ? "protein" : "carbs+protein";
      const part = ask === "fat" ? 9 * f.fat : ask === "carbs" ? 4 * f.carbs : ask === "protein" ? 4 * f.protein : 4 * f.carbs + 4 * f.protein;
      const ans = Math.round((100 * part) / f.cal);
      const nm = { fat: "fat", carbs: "carbohydrate", protein: "protein", "carbs+protein": "carbohydrate and protein together" }[ask];
      const showCal = level <= 2;
      return {
        q: `Use the label for ${f.name}. What percent of its calories come from **${nm}**? Round to the nearest whole percent.`, a: num(ans), unit: "%",
        hints: [showCal ? "The label shows the total calories." : "First find total calories: 9 per gram of fat, 4 per gram of carbohydrate and protein.", `Calories from ${nm} = ${part}. Divide by the total and multiply by 100.`],
        steps: [...(showCal ? [] : [`Total: $9 \\times ${f.fat} + 4 \\times ${f.carbs} + 4 \\times ${f.protein} = ${f.cal}$ calories.`]),
          `Calories from ${nm}: ${part}.`, `$${part} \\div ${f.cal} \\times 100 \\approx ${fmt((100 * part) / f.cal, 2)}$, which rounds to **${ans}%**.`],
        data: { mode, ask, fat: f.fat, carbs: f.carbs, protein: f.protein }, visual: labelVisual(f, { cal: showCal ? true : "?" }),
      };
    }
    if (mode === "dv") {
      const keys = level <= 2 ? ["sodium", "fibre", "calcium", "iron"] : ["sodium", "fibre", "calcium", "iron", "fat", "protein", "potassium", "satfat"];
      const k = r.pick(keys);
      let amt, servings = 1;
      if (level === 1) amt = (DV[k] * r.int(1, 8) * 5) / 100; // a multiple of 5%
      else {
        for (let t = 0; t < 40; t++) {
          amt = k === "iron" ? r.int(5, 60) / 10 : k === "fibre" || k === "fat" || k === "protein" || k === "satfat" ? r.int(1, Math.round(DV[k] / 2.5)) : r.int(2, 60) * 10;
          servings = level >= 4 ? r.int(2, 3) : 1;
          if (!nearHalf((100 * amt * servings) / DV[k])) break;
        }
      }
      amt = roundTo(amt, 1);
      const [nm, unit] = DV_INFO[k];
      if (level === 5) {
        const pct = r.int(2, 18) * 5;
        const ans = roundTo((pct * DV[k]) / 100, 1);
        return {
          q: `A label shows that one serving has **${pct}%** of the Daily Value for ${nm.toLowerCase()}. The Daily Value is ${fmt(DV[k])} ${unit}. How many ${unit} of ${nm.toLowerCase()} is that? Round to the nearest tenth if needed.`,
          a: num(ans, { tol: 0.051 }), unit,
          hints: ["%DV = amount ÷ Daily Value × 100, so amount = %DV ÷ 100 × Daily Value.", `Find ${pct}% of ${fmt(DV[k])}.`],
          steps: [`$${pct} \\div 100 \\times ${fmt(DV[k])} = ${fmt(ans)}$ ${unit}.`],
          data: { mode, ask: "amount", k, pct },
        };
      }
      const total = roundTo(amt * servings, 1);
      const exact = (100 * total) / DV[k];
      const ans = Math.round(exact);
      const extra = ["calcium", "iron", "potassium", "satfat"].includes(k) ? { [k]: amt } : {};
      const f2 = { ...food };
      if (!Object.keys(extra).length) f2[k === "fibre" ? "fibre" : k] = amt;
      const vis = labelVisual(f2, { dv: { fat: false, sodium: false, carbs: false, fibre: false, [k]: "?" }, extra });
      return {
        q: servings === 1 ? `One serving has **${fmt(amt)} ${unit}** of ${nm.toLowerCase()}. What is the % Daily Value? (Daily Value: ${fmt(DV[k])} ${unit}.) Round to the nearest whole percent.`
          : `One serving has **${fmt(amt)} ${unit}** of ${nm.toLowerCase()}. You eat **${servings} servings**. What percent of the Daily Value (${fmt(DV[k])} ${unit}) is that? Round to the nearest whole percent.`,
        a: num(ans), unit: "%",
        hints: ["%DV = amount ÷ Daily Value × 100.", servings > 1 ? `First find the total: ${fmt(amt)} × ${servings}.` : `Divide ${fmt(amt)} by ${fmt(DV[k])}, then multiply by 100.`],
        steps: [...(servings > 1 ? [`Total: $${fmt(amt)} \\times ${servings} = ${fmt(total)}$ ${unit}.`] : []), `$${fmt(total)} \\div ${fmt(DV[k])} \\times 100 \\approx ${fmt(exact, 2)}$, so about **${ans}%**.`],
        data: { mode, ask: "pct", k, amt, servings }, visual: vis,
      };
    }
    if (mode === "servings") {
      const spc = level === 4 ? r.int(2, 8) : r.pick([2, 3, 4, 5, 6]);
      if (level === 1) {
        const ans = food.cal * spc;
        return {
          q: `The ${food.name} label says one serving has **${food.cal} calories** and there are **${spc} servings per container**. How many calories are in the whole container?`, a: num(ans), unit: "calories",
          hints: ["The label numbers are for one serving.", `Multiply ${food.cal} by ${spc}.`],
          steps: [`$${food.cal} \\times ${spc} = ${ans}$ calories.`], data: { mode, level, cal: food.cal, spc }, visual: labelVisual(food, { servings: spc }),
        };
      }
      if (level <= 3) {
        const eat = level === 2 ? r.int(2, 3) : r.pick([0.5, 1.5, 2.5]);
        const k = r.pick(["sugars", "sodium", "protein", "fibre"]);
        const unit = k === "sodium" ? "mg" : "g", nm = { sugars: "sugar", sodium: "sodium", protein: "protein", fibre: "fibre" }[k];
        const ans = roundTo(food[k] * eat, 1);
        return {
          q: `Use the label. If you eat **${fmt(eat)} servings** of ${food.name}, how many ${unit} of ${nm} is that?`, a: num(ans), unit,
          hints: ["Find the amount for one serving on the label.", `Multiply ${food[k]} by ${fmt(eat)}.`],
          steps: [`One serving: ${food[k]} ${unit}.`, `$${food[k]} \\times ${fmt(eat)} = ${fmt(ans)}$ ${unit}.`], data: { mode, level, k, per: food[k], eat },
          visual: labelVisual(food, { servings: spc }),
        };
      }
      if (level === 4) {
        const total = food.grams * spc;
        return {
          q: `A package of ${food.name} holds **${total} g**. The serving size is **${food.grams} g**. How many servings are in the package?`, a: num(spc), unit: "servings",
          hints: ["Servings = total amount ÷ serving size.", `Divide ${total} by ${food.grams}.`],
          steps: [`$${total} \\div ${food.grams} = ${spc}$ servings.`], data: { mode, level, total, size: food.grams },
        };
      }
      const k = r.pick(["fibre", "protein", "sugars"]);
      const mult = r.pick([0.5, 1.5, 2, 2.5, 3]);
      const ate = food.grams * mult;
      const ans = roundTo(food[k] * mult, 1);
      return {
        q: `One serving of ${food.name} is **${food.grams} g** and has **${food[k]} g** of ${k === "sugars" ? "sugar" : k}. Sam eats **${fmt(ate)} g**. How many grams of ${k === "sugars" ? "sugar" : k} is that?`, a: num(ans), unit: "g",
        hints: ["First work out how many servings Sam ate.", `Servings = ${fmt(ate)} ÷ ${food.grams}.`],
        steps: [`Servings eaten: $${fmt(ate)} \\div ${food.grams} = ${fmt(mult)}$.`, `$${food[k]} \\times ${fmt(mult)} = ${fmt(ans)}$ g.`],
        data: { mode, level, k, per: food[k], size: food.grams, ate },
      };
    }
    // meal
    const nf = L(level, [2, 2, 2, 3, 3]);
    const foods = [];
    for (let i = 0; i < nf; i++) { let f; for (let t = 0; t < 10; t++) { f = makeFood(r); if (!foods.some((x) => x.name === f.name)) break; } foods.push(f); }
    const givenCal = foods.map((_, i) => (level === 1 ? true : level === 2 ? i === 0 : false));
    const servs = foods.map(() => (level === 5 ? r.pick([1, 1.5, 2]) : 1));
    const each = foods.map((f, i) => f.cal * servs[i]);
    const total = sum(each);
    const rows = foods.map((f, i) => [f.name, fmt(servs[i]), givenCal[i] ? String(f.cal) : "?", `${f.fat} g`, `${f.carbs} g`, `${f.protein} g`]);
    return {
      q: `A meal has the foods in the table (amounts are per serving). How many calories are in the whole meal?`, a: num(total), unit: "calories",
      hints: ["For each food: 9 × fat + 4 × carbohydrate + 4 × protein (unless the calories are given).", ...(level === 5 ? ["Multiply each food's calories by the servings eaten, then add."] : ["Then add the foods together."])],
      steps: [...foods.map((f, i) => `${f.name}: ${givenCal[i] ? `${f.cal} calories (given)` : `$9 \\times ${f.fat} + 4 \\times ${f.carbs} + 4 \\times ${f.protein} = ${f.cal}$`}${servs[i] !== 1 ? `, times ${fmt(servs[i])} servings = ${fmt(each[i])}` : ""}.`),
        `Total: ${each.map((x) => fmt(x)).join(" + ")} = **${fmt(total)}** calories.`],
      data: { mode, foods: foods.map((f) => [f.fat, f.carbs, f.protein]), servs },
      visual: { type: "table", head: ["Food", "Servings", "Calories", "Fat", "Carbs", "Protein"], rows },
    };
  },
};

/* ============================================================ HYDRATION */
G["hl.water"] = {
  lesson: "About half or more of your body is **water**. You lose water when you breathe, sweat and go to the toilet, so you need to drink through the day.\n\nWater is the best everyday drink. Drink more when it is hot or when you are very active. Feeling thirsty, tired or having a headache can be signs you need a drink.\n\nHow much each person needs depends on age, size, activity and weather. These problems use US customary units: one **cup** is **8 fluid ounces**.",
  gen(r, level) {
    const [name] = pick2(r);
    if (level <= 2) {
      const parts = level === 1 ? [r.int(1, 3), r.int(1, 3)] : [r.int(1, 3), r.int(1, 3), r.int(1, 3)];
      const when = ["at breakfast", "at school", "after soccer", "at dinner"].slice(0, parts.length);
      const tot = sum(parts);
      return {
        q: `[[img:💧]]\n\n${name} drank ${parts.map((n, i) => `${n} ${n === 1 ? "cup" : "cups"} of water ${when[i]}`).join(", ")}. How many cups of water did ${name} drink?`, a: num(tot), unit: "cups",
        hints: ["Add the cups together.", `${parts.join(" + ")} = ?`], steps: [`$${parts.join(" + ")} = ${tot}$ cups.`], data: { mode: "sum", parts },
      };
    }
    if (level === 3) {
      const goal = r.int(5, 8), had = r.int(1, goal - 1);
      return {
        q: `[[img:🥤]]\n\n${name}'s water goal today is **${goal} cups**. ${name} has had **${had} cups** so far. How many more cups to reach the goal?`, a: num(goal - had), unit: "cups",
        hints: ["How far is it from what you have to the goal?", `${goal} − ${had} = ?`], steps: [`$${goal} - ${had} = ${goal - had}$ more cups.`], data: { mode: "more", goal, had },
      };
    }
    if (level === 4) {
      const cups = r.int(2, 8);
      return {
        q: `One cup is **8 ounces**. ${name} drank **${cups} cups** of water. How many ounces is that?`, a: num(cups * 8), unit: "ounces",
        hints: ["Each cup is 8 ounces.", `Multiply ${cups} by 8.`], steps: [`$${cups} \\times 8 = ${cups * 8}$ ounces.`], data: { mode: "oz", cups },
      };
    }
    const bottle = r.pick([16, 24, 32]), n = r.int(2, 4);
    return {
      q: `${name}'s water bottle holds **${bottle} ounces**. ${name} fills and finishes it **${n} times** today. One cup is 8 ounces. How many cups is that?`, a: num((bottle * n) / 8), unit: "cups",
      hints: [`First find the total ounces: ${bottle} × ${n}.`, "Then divide by 8 to change ounces to cups."],
      steps: [`$${bottle} \\times ${n} = ${bottle * n}$ ounces.`, `$${bottle * n} \\div 8 = ${(bottle * n) / 8}$ cups.`], data: { mode: "bottle", bottle, n },
    };
  },
};

/* ============================================================ SLEEP */
const clock = (mins) => { const m = ((mins % 1440) + 1440) % 1440; const h24 = Math.floor(m / 60), mm = m % 60; const h = h24 % 12 || 12; return `${h}:${String(mm).padStart(2, "0")} ${h24 < 12 ? "AM" : "PM"}`; };
const hrsText = (mins) => { const h = Math.floor(mins / 60), m = mins % 60; return m ? `${h} h ${m} min` : `${h} h`; };
G["hl.sleep"] = {
  lesson: (p = {}) => (p.mode === "teen"
    ? "Sleep is when the body repairs itself and the brain sorts memories. Teenagers' body clocks naturally shift later, but school starts early, so many teens are short of sleep.\n\nSleep experts broadly recommend about **8 to 10 hours** a night for teens (13 to 18), about **9 to 12 hours** for children 6 to 12, and **7 or more** for adults.\n\nTo find hours slept, count from bedtime to wake time. Over a week, add the nights; the **average** is the total divided by the number of nights. **Sleep debt** is how far short of a target you are.\n\nHelpful habits: a regular schedule, a dark cool room, and screens off before bed."
    : "Sleep helps your body grow, your brain learn and your mood stay steady.\n\nChildren aged about 6 to 12 usually need about **9 to 12 hours** of sleep a night. Younger children need even more.\n\nTo find how long someone slept, count the hours from bedtime to midnight, then add the hours from midnight to wake-up time. Example: 8:00 PM to 12:00 midnight is 4 hours, and midnight to 7:00 AM is 7 hours, so 11 hours in all."),
  gen(r, level, p = {}) {
    const [name] = pick2(r);
    if (p.mode === "teen") {
      const night = (step) => { const bed = 21 * 60 + r.int(0, Math.round(180 / step)) * step; const wake = 5 * 60 + 30 + r.int(0, Math.round(150 / step)) * step; return { bed, wake, dur: 1440 + wake - bed }; };
      if (level <= 2) {
        const n = night(level === 1 ? 30 : 15);
        return {
          q: `${name} fell asleep at **${clock(n.bed)}** and woke at **${clock(n.wake)}**. How many hours of sleep is that? (Use decimals: 30 minutes = 0.5 hour, 15 minutes = 0.25 hour.)`, a: num(n.dur / 60), unit: "hours",
          hints: ["Count to midnight first, then from midnight to the wake time.", `To midnight: ${hrsText(1440 - n.bed)}.`],
          steps: [`Bedtime to midnight: ${hrsText(1440 - n.bed)}. Midnight to wake: ${hrsText(n.wake)}.`, `Total: ${hrsText(n.dur)} = ${fmt(n.dur / 60)} hours.`], data: { mode: "teen", ask: "night", bed: n.bed, wake: n.wake },
        };
      }
      const nights = Array.from({ length: 7 }, () => r.int(12, 20) / 2);
      const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
      const vis = { type: "table", head: ["Night", ...days], rows: [["Hours", ...nights.map((x) => fmt(x))]] };
      if (level === 3) {
        const t = sum(nights);
        return { q: `The table shows ${name}'s sleep for one week. How many hours did ${name} sleep in total?`, a: num(t), unit: "hours", visual: vis,
          hints: ["Add all seven nights.", "Group the halves: two half-hours make one hour."], steps: [`$${nights.map(fmt).join(" + ")} = ${fmt(t)}$ hours.`], data: { mode: "teen", ask: "total", nights } };
      }
      if (level === 4) {
        let ns = nights;
        for (let t = 0; t < 30 && nearHalf(sum(ns) / 7, 1); t++) ns = Array.from({ length: 7 }, () => r.int(12, 20) / 2);
        const avg = roundTo(sum(ns) / 7, 1);
        return { q: `The table shows ${name}'s sleep for one week. What is the **average** hours per night? Round to the nearest tenth.`, a: num(avg), unit: "hours",
          visual: { ...vis, rows: [["Hours", ...ns.map((x) => fmt(x))]] },
          hints: ["Average = total ÷ number of nights.", `Total = ${fmt(sum(ns))}.`], steps: [`Total: ${fmt(sum(ns))} hours.`, `$${fmt(sum(ns))} \\div 7 \\approx ${fmt(sum(ns) / 7, 3)}$, about **${fmt(avg)}** hours.`],
          data: { mode: "teen", ask: "avg", nights: ns } };
      }
      const target = r.pick([8, 8.5, 9]);
      const school = Array.from({ length: 5 }, () => r.int(12, 16) / 2);
      const debt = 5 * target - sum(school);
      return { q: `${name}'s target is **${fmt(target)} hours** a night. On the five school nights ${name} slept ${school.map(fmt).join(", ")} hours. How many hours short of the target (the sleep debt) is ${name} for the five nights?`,
        a: num(debt), unit: "hours", hints: [`Target for 5 nights: 5 × ${fmt(target)}.`, "Subtract the hours actually slept."],
        steps: [`Target: $5 \\times ${fmt(target)} = ${fmt(5 * target)}$ hours.`, `Slept: ${fmt(sum(school))} hours.`, `Sleep debt: $${fmt(5 * target)} - ${fmt(sum(school))} = ${fmt(debt)}$ hours.`],
        data: { mode: "teen", ask: "debt", target, school } };
    }
    const step = L(level, [60, 60, 30, 15, 30]);
    const mk = () => { const bed = 19 * 60 + r.int(0, Math.round(150 / step)) * step; const wake = 6 * 60 + r.int(0, Math.round(90 / step)) * step; return { bed, wake, dur: 1440 + wake - bed }; };
    if (level <= 4) {
      const n = mk();
      return {
        q: `[[img:😴]]\n\n${name} went to bed at **${clock(n.bed)}** and woke up at **${clock(n.wake)}**. How many hours did ${name} sleep?${step < 60 ? " (Write half an hour as .5 and a quarter hour as .25.)" : ""}`, a: num(n.dur / 60), unit: "hours",
        hints: ["Count the hours to midnight, then the hours after midnight.", `From ${clock(n.bed)} to midnight is ${hrsText(1440 - n.bed)}.`],
        steps: [`${clock(n.bed)} to midnight: ${hrsText(1440 - n.bed)}.`, `Midnight to ${clock(n.wake)}: ${hrsText(n.wake)}.`, `Total: ${hrsText(n.dur)} = **${fmt(n.dur / 60)} hours**.`],
        data: { mode: "child", bed: n.bed, wake: n.wake },
      };
    }
    // Level 5: which child got a recommended amount (9-12 h)? Exactly one is in range by construction.
    const nm3 = r.sample(NAMES, 3);
    const good = { nm: nm3[0], bed: r.pick([20, 20.5, 21]) * 60, wake: r.pick([6.5, 7]) * 60 };
    const short = { nm: nm3[1], bed: r.pick([22.5, 23]) * 60, wake: r.pick([6, 6.5]) * 60 };
    const third = r.chance() ? { nm: nm3[2], bed: 22 * 60, wake: 5.5 * 60 } : { nm: nm3[2], bed: 19 * 60, wake: r.pick([7.5, 8]) * 60 };
    const kids = r.shuffle([good, short, third]).map((k) => ({ ...k, dur: 1440 + k.wake - k.bed }));
    const res = mc(r, {
      q: `Children aged 6 to 12 usually need about **9 to 12 hours** of sleep. Who slept an amount in that range?\n\n${kids.map((k) => `**${k.nm}**: ${clock(k.bed)} to ${clock(k.wake)}`).join("\n")}`,
      correct: good.nm, wrongs: [short.nm, third.nm], n: 3,
      hints: ["Work out each child's hours of sleep.", "Then check which one is between 9 and 12 hours."],
      steps: [...kids.map((k) => `${k.nm}: ${hrsText(k.dur)}.`), `Only ${good.nm} is within 9 to 12 hours.`, `**Answer:** ${good.nm}`],
      data: { mode: "range", kids: kids.map((k) => ({ nm: k.nm, bed: k.bed, wake: k.wake })) },
    });
    return res;
  },
};

/* ============================================================ HEART RATE */
G["hl.heart"] = {
  lesson: (p = {}) => ({
    pulse: "Your **pulse** is your heartbeat felt where an artery is close to the skin, such as the wrist (thumb side) or the side of the neck. Use two fingers, not your thumb.\n\nHeart rate is measured in **beats per minute (bpm)**. You don't have to count for a whole minute: count for 15 seconds and multiply by 4, or 10 seconds and multiply by 6, or 30 seconds and multiply by 2.\n\nA resting heart rate for children and teens is often somewhere around 60 to 100 bpm; it rises with exercise and comes back down with rest.",
    max: "A common **estimate** of maximum heart rate is **220 − age** beats per minute. It is only a rough guide: real maximum heart rates vary a lot between people of the same age.\n\nFor a 14-year-old: $220 - 14 = 206$ bpm.\n\nExercise intensity is often described as a percentage of this estimated maximum. To find a percentage, multiply: 60% of 206 is $0.6 \\times 206 = 123.6$, about 124 bpm.",
    zone: "A **target heart rate zone** is a range of heart rates for a type of workout, as percentages of the estimated maximum heart rate (220 − age).\n\nA common guide: **moderate** activity is about **50% to 70%** of maximum; **vigorous** activity is about **70% to 85%**.\n\nFor a 16-year-old the estimated max is 204 bpm, so the moderate zone is about $0.5 \\times 204 = 102$ to $0.7 \\times 204 \\approx 143$ bpm. These are estimates; how you feel (can you talk while moving?) matters too.",
    reserve: "The **heart rate reserve (Karvonen) method** uses your resting heart rate as well as your age.\n\n1. Estimated maximum heart rate = 220 − age. 2. **Heart rate reserve** = max − resting heart rate. 3. **Target heart rate** = resting heart rate + (intensity × reserve).\n\nExample: age 16, resting 70 bpm. Max ≈ 204; reserve = 134; at 60%: $70 + 0.6 \\times 134 = 150.4$, about 150 bpm. Like any formula, it gives an estimate.",
  }[p.mode] || ""),
  gen(r, level, p = {}) {
    const mode = p.mode || "pulse";
    const [name] = pick2(r);
    if (mode === "pulse") {
      const [sec, mult] = L(level, [[15, 4], [10, 6], [30, 2], [6, 10], [20, 3]]);
      const bpm0 = r.int(60, 160);
      const beats = Math.round((bpm0 * sec) / 60);
      return {
        q: `${name} counts **${beats} beats** in **${sec} seconds**. What is ${name}'s heart rate in beats per minute?`, a: num(beats * mult), unit: "bpm",
        hints: [`How many ${sec}-second blocks are in one minute?`, `Multiply ${beats} by ${mult}.`],
        steps: [`$60 \\div ${sec} = ${mult}$, so multiply by ${mult}.`, `$${beats} \\times ${mult} = ${beats * mult}$ bpm.`], data: { mode, beats, sec },
      };
    }
    if (mode === "max") {
      if (level <= 2) {
        const age = level === 1 ? r.int(1, 6) * 10 : r.int(11, 70);
        return { q: `Using the estimate **220 − age**, what is the estimated maximum heart rate of a ${age}-year-old?`, a: num(220 - age), unit: "bpm",
          hints: ["Subtract the age from 220.", `220 − ${age} = ?`], steps: [`$220 - ${age} = ${220 - age}$ bpm (an estimate).`], data: { mode, ask: "max", age } };
      }
      if (level === 3) {
        const age = r.int(11, 70);
        return { q: `Using 220 − age, a person's estimated maximum heart rate is **${220 - age} bpm**. How old are they?`, a: num(age), unit: "years",
          hints: ["220 − age = max, so age = 220 − max.", `220 − ${220 - age} = ?`], steps: [`$220 - ${220 - age} = ${age}$ years.`], data: { mode, ask: "age", max: 220 - age } };
      }
      const age = r.int(12, 60), pct = level === 4 ? r.pick([50, 60]) : r.pick([65, 75, 80, 85]);
      const max = 220 - age, ans = Math.round((max * pct) / 100);
      return { q: `Estimate the heart rate at **${pct}%** of maximum for a ${age}-year-old (max ≈ 220 − age). Round to the nearest whole beat.`, a: num(ans), unit: "bpm",
        hints: [`Estimated max: 220 − ${age} = ${max}.`, `Multiply ${max} by ${pct / 100}.`], steps: [`Max ≈ $220 - ${age} = ${max}$.`, `$${pct / 100} \\times ${max} = ${fmt((max * pct) / 100)}$, about **${ans}** bpm.`],
        data: { mode, ask: "pct", age, pct } };
    }
    if (mode === "zone") {
      const age = r.int(12, 18) + (level >= 4 ? r.int(0, 40) : 0);
      const max = 220 - age;
      if (level <= 4) {
        const [lo, hi] = level <= 2 ? [50, 70] : [70, 85];
        const ask = level % 2 === 1 ? "lower" : "upper";
        const pct = ask === "lower" ? lo : hi;
        const ans = Math.round((max * pct) / 100);
        return { q: `For a ${age}-year-old, the **${lo === 50 ? "moderate" : "vigorous"}** zone is about ${lo}% to ${hi}% of the estimated maximum heart rate (220 − age). What is the **${ask}** end of the zone? Round to the nearest whole beat.`,
          a: num(ans), unit: "bpm", hints: [`Max ≈ 220 − ${age} = ${max}.`, `Find ${pct}% of ${max}.`],
          steps: [`Max ≈ ${max} bpm.`, `$${pct / 100} \\times ${max} = ${fmt((max * pct) / 100)}$, about **${ans}** bpm.`], data: { mode, ask, age, pct } };
      }
      const lo = (max * 50) / 100, hi = (max * 70) / 100;
      let bpm;
      for (let t = 0; t < 40; t++) { bpm = r.int(80, 190); if (Math.abs(bpm - lo) > 2 && Math.abs(bpm - hi) > 2) break; }
      const where = bpm < lo ? "Below the zone" : bpm > hi ? "Above the zone" : "Inside the zone";
      return mc(r, { q: `A ${age}-year-old is exercising at **${bpm} bpm**. The moderate zone is 50% to 70% of the estimated maximum (220 − age). Where is ${bpm} bpm?`,
        correct: where, wrongs: ["Below the zone", "Inside the zone", "Above the zone"], n: 3,
        hints: [`Max ≈ ${max}.`, `The zone is from ${fmt(lo, 1)} to ${fmt(hi, 1)} bpm.`],
        steps: [`Max ≈ 220 − ${age} = ${max}. Zone: $0.5 \\times ${max} = ${fmt(lo, 1)}$ to $0.7 \\times ${max} = ${fmt(hi, 1)}$ bpm.`, `${bpm} bpm is ${where.toLowerCase()}.`, `**Answer:** ${where}`],
        data: { mode, ask: "where", age, bpm } });
    }
    // reserve (Karvonen)
    let age, rest, pct, max, hrr, ans, t = 0;
    do {
      age = r.int(14, 60); rest = r.int(55, 85); max = 220 - age; hrr = max - rest;
      pct = L(level, [0, 0, 50, 70, r.pick([60, 75, 85])]);
      ans = rest + (hrr * pct) / 100;
    } while (nearHalf(ans) && ++t < 30);
    if (level === 1) return { q: `A ${age}-year-old has an estimated maximum heart rate of **${max} bpm** and a resting heart rate of **${rest} bpm**. What is their **heart rate reserve**?`, a: num(hrr), unit: "bpm",
      hints: ["Heart rate reserve = max − resting.", `${max} − ${rest} = ?`], steps: [`$${max} - ${rest} = ${hrr}$ bpm.`], data: { mode, ask: "hrr", max, rest } };
    if (level === 2) return { q: `A ${age}-year-old has a resting heart rate of **${rest} bpm**. Using 220 − age for the maximum, what is their heart rate reserve?`, a: num(hrr), unit: "bpm",
      hints: [`Max ≈ 220 − ${age} = ${max}.`, `Reserve = ${max} − ${rest}.`], steps: [`Max ≈ ${max}.`, `$${max} - ${rest} = ${hrr}$ bpm.`], data: { mode, ask: "hrr2", age, rest } };
    return { q: `Use the Karvonen method. Age **${age}**, resting heart rate **${rest} bpm**, intensity **${pct}%**. What is the target heart rate? Round to the nearest whole beat.`, a: num(Math.round(ans)), unit: "bpm",
      hints: [`Max ≈ 220 − ${age} = ${max}; reserve = ${max} − ${rest} = ${hrr}.`, `Target = ${rest} + ${pct / 100} × ${hrr}.`],
      steps: [`Max ≈ ${max}. Reserve: ${hrr}.`, `$${rest} + ${pct / 100} \\times ${hrr} = ${fmt(ans)}$, about **${Math.round(ans)}** bpm.`], data: { mode, ask: "thr", age, rest, pct } };
  },
};

/* ============================================================ BMI */
G["hl.bmi"] = {
  lesson: "**Body mass index (BMI)** is a simple ratio of mass to height:\n\n**BMI = mass (kg) ÷ height (m)²**, or in US units, **BMI = 703 × weight (lb) ÷ height (in)²**.\n\nExample: an adult with mass 70 kg and height 1.75 m: $1.75^2 = 3.0625$ and $70 \\div 3.0625 \\approx 22.9$.\n\nBMI is a **screening** number. It can't tell muscle from fat, says nothing about fitness or habits, and for anyone under 20 it is read against age-and-sex growth charts. Only a health professional, looking at the whole person, should interpret it. Here we practise it as a maths formula.",
  gen(r, level, p = {}) {
    const imperial = p.units === "imperial";
    const [name] = pick2(r);
    const lv = imperial ? L(level, [4, 4, 5, 2, 3]) : level;
    const kind = imperial ? L(level, ["in2", "in", "ftin", "cm", "m"]) : L(level, ["m2", "m", "cm", "in", "ftin"]);
    let kg, h, lb, inch, val, t = 0;
    do {
      if (kind === "in2" || kind === "in" || kind === "ftin") {
        inch = r.int(60, 76); lb = r.int(105, 230) + (lv === 5 && r.chance() ? 0.5 : 0);
        val = (703 * lb) / (inch * inch);
      } else {
        h = kind === "m2" ? r.pick([1.5, 1.6, 1.7, 1.8, 1.9]) : r.int(150, 195) / 100; kg = r.int(48, 105);
        val = kg / (h * h);
      }
    } while (nearHalf(val, 1) && ++t < 40);
    const ans = roundTo(val, 1);
    const adult = `An adult named ${name}`;
    if (kind === "m2" || kind === "m" || kind === "cm") {
      const hs = kind === "cm" ? `${Math.round(h * 100)} cm` : `${fmt(h)} m`;
      return {
        q: `${adult} is **${hs}** tall with a mass of **${kg} kg**. Calculate the BMI${kind === "m2" ? ` (height squared is ${fmt(h * h)} m²)` : ""}. Round to one decimal place.`, a: num(ans, { tol: 0.051 }), unit: "kg/m²",
        hints: ["BMI = mass ÷ height², with height in metres.", kind === "cm" ? `Change ${hs} to metres first: ${fmt(h)} m.` : `Square the height: ${fmt(h)} × ${fmt(h)} = ${fmt(h * h, 4)}.`],
        steps: [...(kind === "cm" ? [`$${Math.round(h * 100)}$ cm $= ${fmt(h)}$ m.`] : []), `Height squared: $${fmt(h)}^2 = ${fmt(h * h, 4)}$.`, `$${kg} \\div ${fmt(h * h, 4)} \\approx ${fmt(val, 3)}$, so BMI ≈ **${ans.toFixed(1)}**.`],
        data: { kind, kg, h },
      };
    }
    const hs = kind === "ftin" ? `${Math.floor(inch / 12)} ft ${inch % 12} in` : `${inch} inches`;
    return {
      q: `${adult} is **${hs}** tall and weighs **${fmt(lb)} lb**. Use BMI = 703 × weight (lb) ÷ height (in)²${kind === "in2" ? ` (height squared is ${inch * inch} in²)` : ""}. Round to one decimal place.`, a: num(ans, { tol: 0.051 }), unit: "",
      hints: ["Height must be in inches.", kind === "ftin" ? `${Math.floor(inch / 12)} ft ${inch % 12} in = ${Math.floor(inch / 12)} × 12 + ${inch % 12} = ${inch} inches.` : `Square the height: ${inch} × ${inch} = ${inch * inch}.`],
      steps: [...(kind === "ftin" ? [`Height: $${Math.floor(inch / 12)} \\times 12 + ${inch % 12} = ${inch}$ inches.`] : []), `$${inch}^2 = ${inch * inch}$.`, `$703 \\times ${fmt(lb)} \\div ${inch * inch} \\approx ${fmt(val, 3)}$, so BMI ≈ **${ans.toFixed(1)}**.`],
      data: { kind, lb, inch },
    };
  },
};

/* ============================================================ ACTIVITY MINUTES */
const ACTS = ["biking", "swimming", "tag", "dancing", "soccer", "jump rope", "a brisk walk", "basketball", "hiking", "skating"];
G["hl.activity"] = {
  lesson: (p = {}) => (p.mode === "adult"
    ? "Health guidelines for adults commonly recommend at least **150 minutes of moderate** aerobic activity a week, or **75 minutes of vigorous** activity, or a mix, plus muscle-strengthening on two or more days.\n\n**Moderate** means you can talk but not sing (brisk walking, easy cycling). **Vigorous** means you can only say a few words before pausing for breath (running, fast swimming).\n\nA handy rule: **1 minute of vigorous activity counts about the same as 2 minutes of moderate activity.** So moderate-equivalent minutes = moderate + 2 × vigorous."
    : "Children and teens are encouraged to be active for about **60 minutes every day**, adding up all their active play, sports and walking.\n\nThe minutes don't have to happen all at once: 20 minutes biking to school, 15 minutes of tag at recess and 25 minutes of dancing make 60.\n\nTracking your minutes in a table helps you see which days you reached your goal."),
  gen(r, level, p = {}) {
    const [name] = pick2(r);
    if (p.mode === "adult") {
      const mod = r.int(2, 14) * 5, vig = level >= 2 ? r.int(1, 6) * 5 : 0;
      const eq = mod + 2 * vig;
      if (level <= 3) {
        const q = level === 1 ? `This week an adult did **${mod} minutes** of moderate activity. How many more moderate minutes are needed to reach 150?`
          : `This week an adult did **${mod} minutes** of moderate activity and **${vig} minutes** of vigorous activity. Counting 1 vigorous minute as 2 moderate minutes, how many moderate-equivalent minutes is that?`;
        const ans = level === 1 ? 150 - mod : eq;
        return { q, a: num(ans), unit: "minutes", hints: level === 1 ? ["Subtract from 150.", `150 − ${mod}`] : ["Double the vigorous minutes.", `${mod} + 2 × ${vig}`],
          steps: level === 1 ? [`$150 - ${mod} = ${150 - mod}$ minutes.`] : [`$${mod} + 2 \\times ${vig} = ${eq}$ moderate-equivalent minutes.`], data: { mode: "adult", ask: level === 1 ? "left" : "eq", mod, vig } };
      }
      const days = level === 4 ? 3 : 5;
      const ms = Array.from({ length: days }, () => r.int(0, 6) * 5), vs = Array.from({ length: days }, () => r.int(0, 4) * 5);
      const tot = sum(ms) + 2 * sum(vs);
      const left = Math.max(0, 150 - tot);
      return { q: `The table shows an adult's activity. Counting each vigorous minute as 2 moderate minutes, how many more moderate minutes are needed to reach 150 for the week? (Write 0 if the goal is already met.)`,
        a: num(left), unit: "minutes", visual: { type: "table", head: ["Day", "Moderate (min)", "Vigorous (min)"], rows: ms.map((m, i) => [["Mon", "Tue", "Wed", "Thu", "Fri"][i], m, vs[i]]) },
        hints: ["Add the moderate minutes, and add the vigorous minutes.", "Moderate-equivalent = moderate + 2 × vigorous; compare with 150."],
        steps: [`Moderate: ${sum(ms)}. Vigorous: ${sum(vs)}.`, `Equivalent: $${sum(ms)} + 2 \\times ${sum(vs)} = ${tot}$.`, left ? `$150 - ${tot} = ${left}$ more minutes.` : "The goal is already met: 0 more minutes."],
        data: { mode: "adult", ask: "table", ms, vs } };
    }
    if (level <= 3) {
      const n = level === 1 ? 2 : 3;
      const acts = r.sample(ACTS, n), mins = acts.map(() => r.int(1, 5) * 5);
      const tot = sum(mins);
      if (level < 3) return { q: `${name} did ${acts.map((a, i) => `**${mins[i]} minutes** of ${a}`).join(" and ")} today. How many active minutes is that?`, a: num(tot), unit: "minutes",
        hints: ["Add the minutes.", `${mins.join(" + ")} = ?`], steps: [`$${mins.join(" + ")} = ${tot}$ minutes.`], data: { mode: "kid", ask: "sum", mins } };
      let ms = mins;
      for (let t = 0; t < 20 && sum(ms) >= 60; t++) ms = acts.map(() => r.int(1, 4) * 5);
      const tt = sum(ms);
      return { q: `${name} wants **60 active minutes** today and has done ${acts.map((a, i) => `${ms[i]} minutes of ${a}`).join(", ")}. How many more minutes does ${name} need?`, a: num(Math.max(0, 60 - tt)), unit: "minutes",
        hints: ["First add the minutes so far.", "Then subtract from 60."], steps: [`So far: $${ms.join(" + ")} = ${tt}$.`, `$60 - ${tt} = ${60 - tt}$ more minutes.`], data: { mode: "kid", ask: "more", mins: ms } };
    }
    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const mins = days.map(() => r.int(6, 18) * 5);
    const vis = { type: "bars", labels: days, values: mins, title: `${name}'s active minutes`, yLabel: "minutes" };
    if (level === 4) return { q: `The graph shows ${name}'s active minutes each day for a week. What is the total for the week?`, a: num(sum(mins)), unit: "minutes", visual: vis,
      hints: ["Read each bar carefully.", "Add all seven days."], steps: [`$${mins.join(" + ")} = ${sum(mins)}$ minutes.`], data: { mode: "kid", ask: "week", mins } };
    const met = mins.filter((m) => m >= 60).length;
    return { q: `The graph shows ${name}'s active minutes each day. On how many days did ${name} reach **at least 60 minutes**?`, a: num(met), unit: "days", visual: vis,
      hints: ["Look for bars at 60 or higher.", "Count them."], steps: [`Days at 60 or more: ${days.filter((_, i) => mins[i] >= 60).join(", ") || "none"}.`, `That is **${met}** days.`], data: { mode: "kid", ask: "met", mins } };
  },
};

/* ============================================================ SCREEN TIME */
G["hl.screen"] = {
  lesson: "**Screen time** is time spent on phones, tablets, computers, games and TV. Screens can be great for learning and fun, and they work best in balance with sleep, movement, homework and time with people.\n\nMany families make a **media plan**: for example, no screens at meals or in the hour before bed, and a daily or weekly limit for games.\n\nTracking minutes helps: add the minutes for each day, convert to hours (60 minutes = 1 hour), and find the daily average (total ÷ number of days).",
  gen(r, level) {
    const [name] = pick2(r);
    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    let mins = days.map(() => r.int(3, 18) * 10);
    if (level === 3) { const tot = sum(mins); mins[6] += (60 - (tot % 60)) % 60; }
    if (level === 4) { const tot = sum(mins); const fix = (7 - ((tot / 10) % 7)) % 7; mins[5] += fix * 10; }
    const vis = { type: "table", head: ["Day", ...days], rows: [["Minutes", ...mins]] };
    if (level <= 2) {
      const n = level + 1, sel = days.slice(0, n);
      const tot = sum(mins.slice(0, n));
      return { q: `The table shows ${name}'s screen time. How many minutes did ${name} spend on screens on ${sel.join(" and ").replace(/ and (?=.* and )/g, ", ")}?`, a: num(tot), unit: "minutes", visual: vis,
        hints: ["Find those days in the table.", `Add ${mins.slice(0, n).join(" + ")}.`], steps: [`$${mins.slice(0, n).join(" + ")} = ${tot}$ minutes.`], data: { ask: "days", n, mins } };
    }
    const tot = sum(mins);
    if (level === 3) return { q: `The table shows ${name}'s screen time for a week. How many **hours** is that in total?`, a: num(tot / 60), unit: "hours", visual: vis,
      hints: ["Add all the minutes first.", "Divide the total by 60 to get hours."], steps: [`Total: ${tot} minutes.`, `$${tot} \\div 60 = ${tot / 60}$ hours.`], data: { ask: "hours", mins } };
    if (level === 4) return { q: `The table shows ${name}'s screen time for a week. What is the **average** number of minutes per day?`, a: num(tot / 7), unit: "minutes", visual: vis,
      hints: ["Average = total ÷ 7.", `The total is ${tot}.`], steps: [`Total: ${tot} minutes.`, `$${tot} \\div 7 = ${tot / 7}$ minutes per day.`], data: { ask: "avg", mins } };
    const plan = Math.max(1, Math.floor(tot / 60) - r.int(1, 3));
    return { q: `${name}'s family media plan allows **${plan} hours** of screen time a week. Using the table, how many **minutes** over the plan did ${name} go?`, a: num(tot - plan * 60), unit: "minutes", visual: vis,
      hints: [`The plan in minutes is ${plan} × 60 = ${plan * 60}.`, "Find the week's total and subtract."], steps: [`Total: ${tot} minutes. Plan: ${plan * 60} minutes.`, `$${tot} - ${plan * 60} = ${tot - plan * 60}$ minutes over.`],
      data: { ask: "over", mins, plan } };
  },
};

/* ============================================================ SPORTS SCORING */
export const POINTS = {
  basketball: { two: 2, three: 3, ft: 1 },
  football: { td: 6, pat: 1, two: 2, fg: 3, safety: 2 },
  rugby: { try: 5, con: 2, pen: 3, drop: 3 },
};
const PLABEL = {
  basketball: { two: ["2-point basket", "2-point baskets"], three: ["3-pointer", "3-pointers"], ft: ["free throw", "free throws"] },
  football: { td: ["touchdown", "touchdowns"], pat: ["extra-point kick", "extra-point kicks"], two: ["two-point conversion", "two-point conversions"], fg: ["field goal", "field goals"], safety: ["safety", "safeties"] },
  rugby: { try: ["try", "tries"], con: ["conversion", "conversions"], pen: ["penalty goal", "penalty goals"], drop: ["drop goal", "drop goals"] },
};
const tally = (sport, c) => Object.entries(c).reduce((s, [k, n]) => s + POINTS[sport][k] * n, 0);
const describe = (sport, c) => Object.entries(c).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${PLABEL[sport][k][n === 1 ? 0 : 1]}`).join(", ");
const work = (sport, c) => Object.entries(c).filter(([, n]) => n > 0).map(([k, n]) => `${n} \\times ${POINTS[sport][k]}`).join(" + ");
const TEAMS = ["Hawks", "Lions", "Comets", "Otters", "Rockets", "Wolves", "Falcons", "Tigers", "Pumas", "Sharks"];

G["hl.score"] = {
  lesson: (p = {}) => ({
    soccer: "In **soccer** (football), each goal is worth **1 point**. The team with more goals at the end wins; if the goals are equal, it's a draw (a tie).\n\nA game has two halves. To find a team's score, add the goals from both halves. To find **how much a team won by**, subtract the smaller score from the larger one.",
    basketball: "In **basketball**, a basket from inside the three-point arc is worth **2 points**, a basket from behind the arc is worth **3 points**, and each **free throw** is worth **1 point**.\n\nTo find a score, multiply each kind of basket by its points and add: 4 twos, 2 threes and 3 free throws is $4 \\times 2 + 2 \\times 3 + 3 \\times 1 = 17$ points.",
    football: "In **American football**: a **touchdown** is 6 points. After a touchdown, a team tries either an **extra-point kick** (1 point) or a **two-point conversion** (2 points). A **field goal** is 3 points, and a **safety** is 2 points for the defending team.\n\nMultiply each scoring play by its value and add. A team can only try one conversion per touchdown.",
    rugby: "In **rugby union**: a **try** (grounding the ball over the opponents' goal line) is 5 points; the kick after it, a **conversion**, is 2 points. A **penalty goal** is 3 points and a **drop goal** is 3 points.\n\nThere can't be more conversions than tries. Multiply each score type by its points and add them up.",
    baseball: "In **baseball** and softball, a team scores a **run** each time a player safely touches all four bases. A game usually has **9 innings**; each team bats once per inning.\n\nA **line score** shows each team's runs in each inning. Add across the row to get the total runs. The team with more runs wins.",
    stats: "Sports statistics turn performance into numbers.\n\n**Field goal percentage** = shots made ÷ shots attempted × 100. **Free throw percentage** works the same way. **Batting average** = hits ÷ at-bats, written as a decimal to three places (like 0.312). **Points per game** = total points ÷ games played.\n\nWhen combining games, add the made shots and the attempts first, then divide; don't average the percentages.",
  }[p.sport] || ""),
  gen(r, level, p = {}) {
    const sport = p.sport || "basketball";
    const [ta, tb] = r.sample(TEAMS, 2);
    if (sport === "soccer") {
      const a1 = r.int(0, 3), a2 = r.int(0, 3), gl = (n) => (n === 1 ? "goal" : "goals");
      if (level === 1) return { q: `[[img:⚽]]\n\nThe ${ta} scored **${a1}** ${gl(a1)} in the first half and **${a2}** ${gl(a2)} in the second half. How many goals did they score in the game?`, a: num(a1 + a2), unit: "goals",
        hints: ["Add the goals from both halves.", `${a1} + ${a2}`], steps: [`$${a1} + ${a2} = ${a1 + a2}$ goals.`], data: { sport, ask: "team", goals: [a1, a2] } };
      let b = r.int(0, 4); if (level === 2 && a1 + a2 === b) b++; // "beat" needs a winner
      let a = a1 + a2;
      if (level === 2) return { q: `[[img:⚽]]\n\nThe ${ta} beat the ${tb} **${Math.max(a, b)} to ${Math.min(a, b)}**. How many goals were scored in the game altogether?`, a: num(a + b), unit: "goals",
        hints: ["Add both teams' goals.", `${Math.max(a, b)} + ${Math.min(a, b)}`], steps: [`$${Math.max(a, b)} + ${Math.min(a, b)} = ${a + b}$ goals.`], data: { sport, ask: "both", goals: [a, b] } };
      if (level === 3) { if (a === b) a++; const hi = Math.max(a, b), lo = Math.min(a, b);
        return { q: `The final score was **${hi}–${lo}**. By how many goals did the winning team win?`, a: num(hi - lo), unit: "goals",
          hints: ["Subtract the smaller score from the larger.", `${hi} − ${lo}`], steps: [`$${hi} - ${lo} = ${hi - lo}$ goals.`], data: { sport, ask: "margin", goals: [hi, lo] } }; }
      if (level === 4) { const fin = a1 + a2 + r.int(0, 2);
        return { q: `The ${ta} had **${a1}** ${gl(a1)} at half-time and finished with **${fin}** ${gl(fin)}. How many goals did they score in the second half?`, a: num(fin - a1), unit: "goals",
          hints: ["Final goals = first half + second half.", `${fin} − ${a1}`], steps: [`$${fin} - ${a1} = ${fin - a1}$ goals.`], data: { sport, ask: "second", half: a1, fin } }; }
      const games = Array.from({ length: r.int(3, 5) }, () => r.int(0, 5));
      return { q: `In a tournament the ${ta} scored ${games.join(", ")} goals in their ${games.length} games. How many goals did they score in all?`, a: num(sum(games)), unit: "goals",
        hints: ["Add the goals from every game.", "Look for numbers that make 5 or 10."], steps: [`$${games.join(" + ")} = ${sum(games)}$ goals.`], data: { sport, ask: "season", games } };
    }
    if (sport === "baseball") {
      const inn = L(level, [3, 5, 9, 9, 9]);
      const rowA = Array.from({ length: inn }, () => r.weighted([[5, 0], [3, 1], [2, 2], [1, 3]]));
      const rowB = Array.from({ length: inn }, () => r.weighted([[5, 0], [3, 1], [2, 2], [1, 3]]));
      if (level >= 4 && sum(rowA) === sum(rowB)) rowA[inn - 1] += 1;
      const head = ["Team", ...Array.from({ length: inn }, (_, i) => String(i + 1)), "R"];
      const vis = { type: "table", head, rows: [[ta, ...rowA, "?"], [tb, ...rowB, level >= 4 ? "?" : sum(rowB)]] };
      if (level <= 3) return { q: `The line score shows runs in each inning. How many runs did the **${ta}** score?`, a: num(sum(rowA)), unit: "runs", visual: vis,
        hints: [`Add across the ${ta} row.`, "Skip the zeros and add the rest."], steps: [`$${rowA.join(" + ")} = ${sum(rowA)}$ runs.`], data: { sport, ask: "total", row: rowA } };
      const diff = Math.abs(sum(rowA) - sum(rowB));
      if (level === 4) { const win = sum(rowA) > sum(rowB) ? ta : tb;
        return mc(r, { q: "Use the line score. Which team won?", correct: win, wrongs: [win === ta ? tb : ta, "It was a tie"], n: 3, visual: vis,
          hints: ["Add each team's row.", "The team with more runs wins."], steps: [`${ta}: ${sum(rowA)} runs. ${tb}: ${sum(rowB)} runs.`, `**Answer:** ${win}`], data: { sport, ask: "winner", rows: [rowA, rowB], teams: [ta, tb] } }); }
      return { q: "Use the line score. By how many runs did the winning team win?", a: num(diff), unit: "runs", visual: vis,
        hints: ["Find both totals first.", "Subtract the smaller total from the larger."], steps: [`${ta}: ${sum(rowA)}. ${tb}: ${sum(rowB)}.`, `Difference: ${diff} runs.`], data: { sport, ask: "margin", rows: [rowA, rowB] } };
    }
    if (sport === "stats") {
      if (level <= 2) {
        let att, made, t = 0;
        do { att = level === 1 ? r.pick([10, 20, 25, 50]) : r.int(8, 30); made = r.int(1, att - 1); } while (nearHalf((100 * made) / att) && ++t < 30);
        const shot = r.pick(["field goals", "free throws"]);
        const ans = Math.round((100 * made) / att);
        return { q: `A player made **${made}** of **${att}** ${shot}. What is the ${shot === "free throws" ? "free throw" : "field goal"} percentage? Round to the nearest whole percent.`, a: num(ans), unit: "%",
          hints: ["Percentage = made ÷ attempted × 100.", `${made} ÷ ${att} × 100`], steps: [`$${made} \\div ${att} \\times 100 = ${fmt((100 * made) / att, 2)}$, about **${ans}%**.`], data: { sport, ask: "pct", made, att } };
      }
      if (level === 3) {
        let ab, h, t = 0;
        do { ab = r.int(20, 120); h = r.int(Math.floor(ab * 0.15), Math.floor(ab * 0.4)); } while (nearHalf((1000 * h) / ab) && ++t < 30);
        const ans = roundTo(h / ab, 3);
        return { q: `A batter has **${h} hits** in **${ab} at-bats**. What is the batting average? Round to three decimal places.`, a: num(ans, { tol: 0.0005 }), unit: "",
          hints: ["Batting average = hits ÷ at-bats.", `${h} ÷ ${ab}`], steps: [`$${h} \\div ${ab} \\approx ${fmt(h / ab, 5)}$, so the average is **${ans.toFixed(3)}**.`], data: { sport, ask: "avg", h, ab } };
      }
      if (level === 4) {
        let pts, games, t = 0;
        do { games = r.int(5, 12); pts = Array.from({ length: games }, () => r.int(4, 30)); } while (nearHalf(sum(pts) / games, 1) && ++t < 30);
        const ans = roundTo(sum(pts) / games, 1);
        return { q: `A player scored these points in ${games} games: ${pts.join(", ")}. What is the points-per-game average? Round to one decimal place.`, a: num(ans, { tol: 0.051 }), unit: "points",
          hints: ["Add all the points.", `Divide the total by ${games}.`], steps: [`Total: ${sum(pts)}.`, `$${sum(pts)} \\div ${games} \\approx ${fmt(sum(pts) / games, 3)}$, about **${fmt(ans)}**.`], data: { sport, ask: "ppg", pts } };
      }
      let m1, a1, m2, a2, t = 0;
      do { a1 = r.int(8, 25); m1 = r.int(2, a1 - 1); a2 = r.int(8, 25); m2 = r.int(2, a2 - 1); } while (nearHalf((100 * (m1 + m2)) / (a1 + a2)) && ++t < 30);
      const ans = Math.round((100 * (m1 + m2)) / (a1 + a2));
      return { q: `In game 1 a player made ${m1} of ${a1} shots. In game 2 they made ${m2} of ${a2}. What is the combined field goal percentage for both games? Round to the nearest whole percent.`, a: num(ans), unit: "%",
        hints: ["Add made shots together and attempts together.", `(${m1} + ${m2}) ÷ (${a1} + ${a2}) × 100`], steps: [`Made: ${m1 + m2}. Attempted: ${a1 + a2}.`, `$${m1 + m2} \\div ${a1 + a2} \\times 100 \\approx ${fmt((100 * (m1 + m2)) / (a1 + a2), 2)}$, about **${ans}%**.`],
        data: { sport, ask: "combined", m1, a1, m2, a2 } };
    }
    // basketball, football, rugby
    const counts = () => {
      if (sport === "basketball") {
        const c = { two: r.int(1, L(level, [5, 8, 10, 12, 14])) };
        if (level >= 2) c.three = r.int(0, L(level, [0, 3, 4, 5, 6]));
        if (level >= 3) c.ft = r.int(0, L(level, [0, 0, 6, 8, 10]));
        return c;
      }
      if (sport === "football") {
        const td = r.int(1, 5), c = { td };
        if (level >= 2) { c.pat = r.int(0, td); }
        if (level >= 3) c.fg = r.int(0, 4);
        if (level >= 4) { c.two = r.int(0, td - c.pat); c.safety = r.int(0, 1); }
        return c;
      }
      const tr = r.int(1, 6), c = { try: tr };
      if (level >= 2) c.con = r.int(0, tr);
      if (level >= 3) c.pen = r.int(0, 4);
      if (level >= 4) c.drop = r.int(0, 2);
      return c;
    };
    if (level <= 4) {
      if (sport === "basketball" && level === 4) {
        const players = r.sample(NAMES, 3), cs = players.map(() => ({ two: r.int(0, 6), three: r.int(0, 3), ft: r.int(0, 4) }));
        const pts = cs.map((c) => tally(sport, c));
        return { q: `These were the only players to score for the ${ta}. How many points did the team score?`, a: num(sum(pts)), unit: "points",
          visual: { type: "table", head: ["Player", "2-pointers", "3-pointers", "Free throws"], rows: players.map((pl, i) => [pl, cs[i].two, cs[i].three, cs[i].ft]) },
          hints: ["Find each player's points: 2 per 2-pointer, 3 per 3-pointer, 1 per free throw.", "Then add the three players."],
          steps: [...players.map((pl, i) => `${pl}: $${cs[i].two} \\times 2 + ${cs[i].three} \\times 3 + ${cs[i].ft} \\times 1 = ${pts[i]}$.`), `Team: ${pts.join(" + ")} = **${sum(pts)}** points.`],
          data: { sport, ask: "players", counts: cs } };
      }
      const c = counts(), tot = tally(sport, c);
      return { q: `${sport === "basketball" ? "[[img:🏀]]\n\n" : ""}The ${ta} scored ${describe(sport, c)}. How many points did they score?`, a: num(tot), unit: "points",
        hints: [sport === "basketball" ? "2-pointers are worth 2, 3-pointers 3, free throws 1." : sport === "football" ? "Touchdown 6, extra-point kick 1, two-point conversion 2, field goal 3, safety 2." : "Try 5, conversion 2, penalty goal 3, drop goal 3.",
          `Work out $${work(sport, c)}$.`],
        steps: [`$${work(sport, c)} = ${tot}$ points.`], data: { sport, ask: "team", counts: c } };
    }
    let ca, cb, t = 0;
    do { ca = counts(); cb = counts(); } while (tally(sport, ca) === tally(sport, cb) && ++t < 30);
    if (tally(sport, ca) === tally(sport, cb)) ca[Object.keys(ca)[0]] += 1;
    const A = tally(sport, ca), B = tally(sport, cb);
    return { q: `The ${ta} scored ${describe(sport, ca)}. The ${tb} scored ${describe(sport, cb)}. By how many points did the winning team win?`, a: num(Math.abs(A - B)), unit: "points",
      hints: ["Work out each team's score first.", "Subtract the smaller score from the larger."],
      steps: [`${ta}: $${work(sport, ca)} = ${A}$.`, `${tb}: $${work(sport, cb)} = ${B}$.`, `Difference: ${Math.abs(A - B)} points.`], data: { sport, ask: "margin", counts: [ca, cb] } };
  },
};

/* ============================================================ TENNIS */
const TN = ["love", "15", "30", "40"];
export function tennisCall(s, rc) {
  if (s >= 4 && s - rc >= 2) return "Game to the server";
  if (rc >= 4 && rc - s >= 2) return "Game to the receiver";
  if (s >= 3 && rc >= 3) return s === rc ? "Deuce" : s > rc ? "Advantage server" : "Advantage receiver";
  if (s === rc) return `${s === 0 ? "Love" : TN[s]}–all`;
  return `${TN[s][0].toUpperCase() + TN[s].slice(1)}–${TN[rc]}`;
}
const ALL_CALLS = ["Love–all", "15–all", "30–all", "Deuce", "Advantage server", "Advantage receiver", "Game to the server", "Game to the receiver",
  "15–love", "30–love", "40–love", "Love–15", "Love–30", "Love–40", "30–15", "15–30", "40–15", "15–40", "40–30", "30–40"];
G["hl.tennis"] = {
  lesson: "**Tennis scoring** inside a game uses special words. 0 points is **love**, then **15**, **30**, **40**. The server's score is said first: \"30–15\" means the server has 30 and the receiver 15. Equal scores are called \"15–all\" or \"30–all\".\n\nAt **40–40** the score is **deuce**. From deuce, a player must win **two points in a row**: the next point gives **advantage** to its winner; if the same player wins again, they win the game; if the other player wins, it goes back to deuce.\n\nOtherwise, a player who has 40 and wins the next point wins the **game**.",
  gen(r, level) {
    let s0, r0, len;
    if (level === 1) { s0 = r.int(0, 2); r0 = r.int(0, 2); len = 1; }
    else if (level === 2) { s0 = 0; r0 = 0; len = 2; }
    else if (level === 3) { s0 = 0; r0 = 0; len = r.int(3, 4); }
    else if (level === 4) { s0 = 3; r0 = 3; len = r.int(1, 2); }
    else { s0 = 0; r0 = 0; len = r.int(6, 9); }
    let s = s0, rc = r0;
    const pts = [];
    for (let i = 0; i < len; i++) {
      if (/Game/.test(tennisCall(s, rc))) break;
      const w = r.chance() ? "S" : "R";
      pts.push(w);
      if (w === "S") s++; else rc++;
    }
    const call = tennisCall(s, rc);
    const start = tennisCall(s0, r0);
    const words = pts.map((w, i) => `${i + 1}. ${w === "S" ? "the server" : "the receiver"} wins`).join("; ");
    return mc(r, {
      q: `[[img:🎾]]\n\nThe score in a tennis game is **${start}**${s0 === 0 && r0 === 0 ? " (the start of the game)" : ""}. Then these points are played: ${words}. What is the score now? (Server's score is said first.)`,
      correct: call, wrongs: ALL_CALLS.filter((c) => c !== call), n: nChoices(level) + (level >= 4 ? 1 : 0),
      hints: ["Go one point at a time: love → 15 → 30 → 40 → game.", "At 40–40 it's deuce; after deuce a player needs two points in a row."],
      steps: [(() => { let a = s0, b = r0; return pts.map((w) => { if (w === "S") a++; else b++; return `${w === "S" ? "Server" : "Receiver"} wins: ${tennisCall(a, b)}.`; }).join(" "); })(), `**Answer:** ${call}`],
      data: { s0, r0, pts },
    });
  },
};

/* ============================================================ EPIDEMIOLOGY */
G["hl.epi"] = {
  lesson: (p = {}) => ({
    rate: "Health departments compare places of different sizes using **rates** instead of raw counts.\n\n**Rate per 1,000 = cases ÷ population × 1,000.** For rare events, rates are often given per 100,000.\n\nExample: 90 cases in a town of 30,000 is $90 \\div 30{,}000 \\times 1{,}000 = 3$ cases per 1,000 people. A city with 300 cases among 200,000 people has a rate of only 1.5 per 1,000, so it is actually lower, even though its count is bigger.",
    prevalence: "**Prevalence** is the proportion of a population that **has** a condition at a point in time, counting both old and new cases.\n\n**Prevalence = existing cases ÷ population** (often as a percent or per 1,000).\n\nPrevalence changes as new cases appear (incidence) and as cases end (recovery or death). For a stable situation, a useful approximation is **prevalence ≈ incidence rate × average duration**: a condition with 4 new cases per 1,000 people per year lasting 5 years on average has a prevalence of about 20 per 1,000.",
    incidence: "**Incidence** measures **new** cases.\n\n**Cumulative incidence (risk)** = new cases during a period ÷ population **at risk** at the start. People who already have the condition are not at risk of becoming a new case, so subtract them first.\n\n**Incidence rate** = new cases ÷ **person-time** at risk. Person-time adds up how long each person was followed: 100 people followed for 2 years each give 200 person-years. Rates are often given per 1,000 person-years.",
    rr: "Studies often compare an **exposed** group with an **unexposed** group using a 2 × 2 table: a = exposed with disease, b = exposed without; c = unexposed with disease, d = unexposed without.\n\n**Risk** in a group = cases ÷ group total: exposed risk = a ÷ (a + b); unexposed risk = c ÷ (c + d).\n\n**Relative risk (RR)** = exposed risk ÷ unexposed risk (RR > 1 means higher risk with exposure). **Risk difference** = exposed risk − unexposed risk. **Odds ratio (OR)** = (a × d) ÷ (b × c), used especially in case-control studies.",
  }[p.mode] || ""),
  gen(r, level, p = {}) {
    const mode = p.mode || "rate";
    const place = r.pick(["Riverton", "Lakeview", "Hillcrest", "Maple Falls", "Brookside", "Oakdale", "Pine Harbor"]);
    const cond = r.pick(["influenza", "food poisoning", "measles", "asthma attacks", "sports injuries", "Lyme disease"]);
    if (mode === "rate") {
      if (level <= 2) {
        const per = level === 1 ? r.int(1, 9) : r.int(11, 99) / 10;
        const pop = r.int(2, 40) * 5000;
        const cases = Math.round((per * pop) / 1000);
        const ans = roundTo((cases / pop) * 1000, 2);
        return { q: `In ${place} (population ${pop.toLocaleString("en-US")}), there were **${cases}** cases of ${cond} this year. What is the rate per 1,000 people?`, a: num(ans, { tol: 0.006 }), unit: "per 1,000",
          hints: ["Rate per 1,000 = cases ÷ population × 1,000.", `${cases} ÷ ${pop} × 1,000`], steps: [`$${cases} \\div ${pop} \\times 1000 = ${fmt(ans)}$ per 1,000.`], data: { mode, cases, pop, per: 1000 } };
      }
      if (level === 3) {
        const pop = r.int(2, 90) * 100000, rate = r.int(1, 60);
        const cases = (rate * pop) / 100000;
        return { q: `A state of ${pop.toLocaleString("en-US")} people recorded **${fmt(cases)}** cases of ${cond}. What is the rate per 100,000 people?`, a: num(rate), unit: "per 100,000",
          hints: ["Rate per 100,000 = cases ÷ population × 100,000.", `${fmt(cases)} ÷ ${pop} × 100,000`], steps: [`$${fmt(cases)} \\div ${pop} \\times 100000 = ${rate}$ per 100,000.`], data: { mode, cases, pop, per: 100000 } };
      }
      const rateOf = (c, n) => (c / n) * 1000;
      let c1, n1, c2, n2, t = 0;
      do { n1 = r.int(8, 60) * 1000; c1 = r.int(10, 400); n2 = r.int(8, 60) * 1000; c2 = r.int(10, 400); }
      while ((nearHalf(rateOf(c1, n1), 1) || nearHalf(rateOf(c2, n2), 1) || nearHalf(Math.abs(rateOf(c1, n1) - rateOf(c2, n2)), 1) || roundTo(rateOf(c1, n1), 1) === roundTo(rateOf(c2, n2), 1)) && ++t < 50);
      if (level === 4) { const ans = roundTo(rateOf(c1, n1), 1);
        return { q: `${place} has ${n1.toLocaleString("en-US")} residents and **${c1}** cases of ${cond}. What is the rate per 1,000? Round to one decimal place.`, a: num(ans, { tol: 0.051 }), unit: "per 1,000",
          hints: ["Divide cases by population, then multiply by 1,000.", `${c1} ÷ ${n1} × 1,000`], steps: [`$${c1} \\div ${n1} \\times 1000 \\approx ${fmt(rateOf(c1, n1), 3)}$, about **${fmt(ans)}** per 1,000.`], data: { mode, cases: c1, pop: n1, per: 1000, round: 1 } }; }
      const d = Math.abs(rateOf(c1, n1) - rateOf(c2, n2));
      return { q: `Town A: ${c1} cases among ${n1.toLocaleString("en-US")} people. Town B: ${c2} cases among ${n2.toLocaleString("en-US")} people. What is the difference between their rates per 1,000 (larger minus smaller)? Round to one decimal place.`,
        a: num(roundTo(d, 1), { tol: 0.051 }), unit: "per 1,000", hints: ["Find each town's rate per 1,000 first.", "Subtract the smaller rate from the larger."],
        steps: [`A: ${fmt(rateOf(c1, n1), 3)} per 1,000. B: ${fmt(rateOf(c2, n2), 3)} per 1,000.`, `Difference ≈ **${fmt(roundTo(d, 1))}** per 1,000.`], data: { mode, ask: "diff", c1, n1, c2, n2 } };
    }
    if (mode === "prevalence") {
      if (level <= 3) {
        const pop = r.int(4, 50) * 1000;
        let cases, t = 0;
        do { cases = level === 1 ? (pop * r.int(1, 20)) / 100 : r.int(20, Math.floor(pop / 8)); } while (level === 3 && nearHalf((100 * cases) / pop, 1) && ++t < 30);
        if (level === 2) { const per = Math.max(1, Math.round((cases / pop) * 1000)); cases = (per * pop) / 1000;
          return { q: `A survey of ${pop.toLocaleString("en-US")} people found **${cases}** currently living with ${r.pick(["asthma", "diabetes", "hay fever", "high blood pressure"])}. What is the prevalence per 1,000 people?`, a: num(per), unit: "per 1,000",
            hints: ["Prevalence = existing cases ÷ population.", "Multiply by 1,000 for 'per 1,000'."], steps: [`$${cases} \\div ${pop} \\times 1000 = ${per}$ per 1,000.`], data: { mode, cases, pop, per: 1000 } }; }
        const ans = roundTo((100 * cases) / pop, 1);
        return { q: `In a community of ${pop.toLocaleString("en-US")} people, **${fmt(cases)}** currently have ${r.pick(["asthma", "diabetes", "hay fever", "a food allergy"])}. What is the prevalence as a percent?${level === 3 ? " Round to one decimal place." : ""}`, a: num(ans, { tol: 0.051 }), unit: "%",
          hints: ["Prevalence = existing cases ÷ population × 100%.", `${fmt(cases)} ÷ ${pop} × 100`], steps: [`$${fmt(cases)} \\div ${pop} \\times 100 \\approx ${fmt((100 * cases) / pop, 3)}$, so about **${fmt(ans)}%**.`], data: { mode, cases, pop, per: 100 } };
      }
      if (level === 4) {
        const pop = r.int(10, 50) * 1000, start = r.int(50, 400), nw = r.int(10, 120), rec = r.int(0, Math.min(start, 80)), died = r.int(0, 15);
        const end = start + nw - rec - died;
        const per = (end / pop) * 1000;
        const ans = roundTo(per, 1);
        return { q: `A town of ${pop.toLocaleString("en-US")} people started the year with **${start}** people living with a condition. During the year there were **${nw}** new cases, **${rec}** people recovered and **${died}** people with the condition died. What is the prevalence at the end of the year per 1,000 people? (Assume the population stays ${pop.toLocaleString("en-US")}.) Round to one decimal place.`,
          a: num(ans, { tol: 0.051 }), unit: "per 1,000", hints: ["Cases at the end = start + new − recovered − deaths.", "Then divide by the population and multiply by 1,000."],
          steps: [`End cases: $${start} + ${nw} - ${rec} - ${died} = ${end}$.`, `$${end} \\div ${pop} \\times 1000 \\approx ${fmt(per, 3)}$, about **${fmt(ans)}** per 1,000.`], data: { mode, ask: "flow", start, nw, rec, died, pop } };
      }
      const inc = r.int(1, 12), dur = r.int(2, 10);
      return { q: `A long-lasting condition has an incidence of **${inc} new cases per 1,000 people per year**, and people live with it for an average of **${dur} years**. Using prevalence ≈ incidence × duration, estimate the prevalence per 1,000.`, a: num(inc * dur), unit: "per 1,000",
        hints: ["Multiply the yearly incidence by the average duration.", `${inc} × ${dur}`], steps: [`$${inc} \\times ${dur} = ${inc * dur}$ per 1,000 (approximately).`], data: { mode, ask: "pid", inc, dur } };
    }
    if (mode === "incidence") {
      if (level <= 3) {
        let pop, existing, nw, t = 0, val;
        do {
          pop = r.int(5, 40) * 1000; existing = level === 1 ? 0 : r.int(50, 800); nw = r.int(10, 300);
          val = level === 3 ? (100 * nw) / (pop - existing) : (1000 * nw) / (pop - existing);
        } while (nearHalf(val, 1) && ++t < 40);
        const ans = roundTo(val, 1);
        const unit = level === 3 ? "%" : "per 1,000";
        return { q: `A study follows ${pop.toLocaleString("en-US")} people for one year.${existing ? ` At the start, **${existing}** already have the condition.` : " At the start, nobody has the condition."} During the year, **${nw}** new cases occur. What is the cumulative incidence ${level === 3 ? "as a percent" : "per 1,000 people at risk"}? Round to one decimal place.`,
          a: num(ans, { tol: 0.051 }), unit, hints: ["Only people without the condition at the start are at risk.", `At risk = ${pop} − ${existing} = ${pop - existing}.`],
          steps: [`At risk: ${pop - existing}.`, `$${nw} \\div ${pop - existing} \\times ${level === 3 ? 100 : 1000} \\approx ${fmt(val, 3)}$, about **${fmt(ans)}** ${unit}.`], data: { mode, ask: "ci", pop, existing, nw, per: level === 3 ? 100 : 1000 } };
      }
      let groups, nw, py, t = 0;
      do {
        groups = level === 4 ? [[r.int(2, 20) * 50, r.int(1, 5)]] : [[r.int(2, 20) * 50, r.int(1, 5)], [r.int(2, 20) * 50, r.pick([0.5, 1.5, 2.5])], [r.int(1, 10) * 20, r.int(1, 3)]];
        py = sum(groups.map(([n, y]) => n * y)); nw = r.int(3, 60);
      } while (nearHalf((1000 * nw) / py, 1) && ++t < 40);
      const ans = roundTo((1000 * nw) / py, 1);
      const desc = groups.map(([n, y]) => `${n} people followed for ${fmt(y)} year${y === 1 ? "" : "s"}`).join(", ");
      return { q: `A cohort study had ${desc}. There were **${nw}** new cases. What is the incidence rate per 1,000 person-years? Round to one decimal place.`, a: num(ans, { tol: 0.051 }), unit: "per 1,000 person-years",
        hints: ["Person-years = people × years for each group, added together.", "Rate = new cases ÷ person-years × 1,000."],
        steps: [`Person-years: ${groups.map(([n, y]) => `${n} \\times ${fmt(y)}`).map((x) => `$${x}$`).join(" + ")} = ${fmt(py)}.`, `$${nw} \\div ${fmt(py)} \\times 1000 \\approx ${fmt((1000 * nw) / py, 3)}$, about **${fmt(ans)}**.`],
        data: { mode, ask: "ir", groups, nw } };
    }
    // rr
    let a, b, c, d, t = 0, val;
    const calc = () => [a / (a + b) * 100, c / (c + d) * 100, (a / (a + b)) / (c / (c + d)), (a / (a + b) - c / (c + d)) * 1000, (a * d) / (b * c)];
    const dp = L(level, [1, 1, 2, 1, 2]);
    do { a = r.int(5, 80); b = r.int(50, 400); c = r.int(3, 60); d = r.int(50, 400); val = calc()[level - 1]; } while ((nearHalf(val, dp) || calc()[2] < 1.2) && ++t < 60);
    if (calc()[2] <= 1) { [a, b, c, d] = [c, d, a, b]; if (calc()[2] <= 1) c = Math.max(1, c - 1); val = calc()[level - 1]; }
    const ans = roundTo(val, dp);
    const names = ["the risk in the exposed group (as a percent)", "the risk in the unexposed group (as a percent)", "the relative risk", "the risk difference per 1,000 people (exposed minus unexposed)", "the odds ratio"];
    const exp = r.pick([["smokers", "non-smokers", "a cough lasting 3+ months"], ["people who skipped the vaccine", "vaccinated people", "the illness"], ["workers without ear protection", "workers with ear protection", "hearing loss"], ["people who ate the salad", "people who did not", "food poisoning"]]);
    return { q: `Use the table (exposed = ${exp[0]}, unexposed = ${exp[1]}, outcome = ${exp[2]}). In this example the exposure raises the risk. Calculate ${names[level - 1]}. Round to ${dp === 1 ? "one decimal place" : "two decimal places"}.`,
      a: num(ans, { tol: dp === 1 ? 0.051 : 0.0051 }), unit: L(level, ["%", "%", "", "per 1,000", ""]),
      visual: { type: "table", head: ["", "Outcome", "No outcome", "Total"], rows: [["Exposed", a, b, a + b], ["Unexposed", c, d, c + d]] },
      hints: [["Risk = cases ÷ group total.", "Relative risk = exposed risk ÷ unexposed risk.", "Risk difference = exposed risk − unexposed risk.", "Odds ratio = (a × d) ÷ (b × c)."][Math.min(3, Math.max(0, level - 2))], `a = ${a}, b = ${b}, c = ${c}, d = ${d}.`],
      steps: [[`$${a} \\div ${a + b} \\times 100 \\approx ${fmt(val, 3)}$`, `$${c} \\div ${c + d} \\times 100 \\approx ${fmt(val, 3)}$`, `$(${a} \\div ${a + b}) \\div (${c} \\div ${c + d}) \\approx ${fmt(val, 4)}$`,
        `$(${a} \\div ${a + b} - ${c} \\div ${c + d}) \\times 1000 \\approx ${fmt(val, 3)}$`, `$(${a} \\times ${d}) \\div (${b} \\times ${c}) \\approx ${fmt(val, 4)}$`][level - 1], `**Answer:** ${fmt(ans)}`],
      data: { mode, ask: ["re", "ru", "rr", "rd", "or"][level - 1], a, b, c, d, dp } };
  },
};

/* ============================================================ VISUALS */
const PLATE_COLORS = { fruits: "#ef4444", vegetables: "#22c55e", grains: "#f59e0b", protein: "#a855f7", dairy: "#3b82f6" };
export const VISUALS = {
  "health-plate": (v = {}) => {
    const cx = 110, cy = 110, R = 88;
    const q = {
      fruits: `M${cx} ${cy} L${cx - R} ${cy} A${R} ${R} 0 0 1 ${cx} ${cy - R} Z`,
      grains: `M${cx} ${cy} L${cx} ${cy - R} A${R} ${R} 0 0 1 ${cx + R} ${cy} Z`,
      protein: `M${cx} ${cy} L${cx + R} ${cy} A${R} ${R} 0 0 1 ${cx} ${cy + R} Z`,
      vegetables: `M${cx} ${cy} L${cx} ${cy + R} A${R} ${R} 0 0 1 ${cx - R} ${cy} Z`,
    };
    const pos = { fruits: [cx - 42, cy - 38], grains: [cx + 42, cy - 38], protein: [cx + 42, cy + 44], vegetables: [cx - 42, cy + 44], dairy: [238, 46] };
    const showLabels = v.labels !== false, foods = v.foods || null;
    const op = (g) => (v.highlight ? (g === v.highlight ? 1 : 0.35) : foods ? (foods[g] ? 1 : 0.18) : 0.9);
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 290 225" width="290" height="225" role="img" aria-label="Plate divided into food groups">`;
    s += `<circle cx="${cx}" cy="${cy}" r="${R + 10}" fill="var(--panel)" stroke="var(--line)" stroke-width="3"/>`;
    for (const g of ["fruits", "grains", "protein", "vegetables"]) {
      s += `<path d="${q[g]}" fill="${PLATE_COLORS[g]}" fill-opacity="${op(g)}" stroke="var(--panel)" stroke-width="3"${v.highlight === g ? ' style="stroke:var(--text)"' : ""}/>`;
    }
    s += `<circle cx="238" cy="46" r="30" fill="${PLATE_COLORS.dairy}" fill-opacity="${op("dairy")}" stroke="var(--line)" stroke-width="2"${v.highlight === "dairy" ? ' style="stroke:var(--text)"' : ""}/>`;
    for (const g of PLATE_GROUPS) {
      const [x, y] = pos[g];
      if (foods && foods[g]) s += `<text x="${x}" y="${y + 4}" font-size="28" text-anchor="middle">${esc(foods[g])}</text>`;
      if (showLabels) {
        const t = v.hide === g ? "?" : GROUP_NAME[g].replace(" foods", "");
        s += `<text x="${x}" y="${y + (foods ? 26 : 5)}" font-size="${v.hide === g ? 26 : 13}" font-weight="700" text-anchor="middle" fill="#ffffff" stroke="#00000055" stroke-width="0.6" font-family="sans-serif">${esc(t)}</text>`;
      }
    }
    return s + "</svg>";
  },
  "health-label": (v = {}) => {
    const line = (w) => `border-top:${w}px solid var(--text);`;
    let h = `<div class="hl-label" style="display:inline-block;box-sizing:border-box;width:260px;max-width:100%;border:2px solid var(--text);padding:6px 9px;font-family:Arial,Helvetica,sans-serif;color:var(--text);background:var(--panel);line-height:1.3">`;
    h += `<div style="font-weight:900;font-size:24px;letter-spacing:-0.5px">Nutrition Facts</div>`;
    if (v.name) h += `<div style="font-size:13px;color:var(--muted)">${esc(v.name)}</div>`;
    h += `<div style="${line(1)}font-size:13px">${esc(v.servings != null ? fmt(v.servings) : "?")} servings per container</div>`;
    h += `<div style="display:flex;justify-content:space-between;font-weight:700;font-size:14px"><span>Serving size</span><span>${esc(v.serving || "")}</span></div>`;
    h += `<div style="${line(8)}display:flex;justify-content:space-between;align-items:baseline;font-weight:900"><span style="font-size:13px">Amount per serving<br><span style="font-size:22px">Calories</span></span><span style="font-size:28px">${esc(v.cal == null ? "?" : v.cal)}</span></div>`;
    h += `<div style="${line(4)}text-align:right;font-size:11px;font-weight:700">% Daily Value*</div>`;
    for (const [lab, amt, dv, ind] of v.rows || []) {
      h += `<div style="border-top:1px solid var(--line);display:flex;justify-content:space-between;font-size:13px;${ind ? "padding-left:14px;" : ""}"><span>${ind ? "" : "<b>"}${esc(lab)}${ind ? "" : "</b>"} ${esc(amt)}</span><b>${esc(dv || "")}</b></div>`;
    }
    h += `<div style="${line(4)}font-size:10px;color:var(--muted);padding-top:2px">* The % Daily Value shows how much a nutrient in one serving adds to a daily diet; 2,000 calories a day is used as a general reference.</div>`;
    return h + "</div>";
  },
};

/* ============================================================ SKILLS */
const S = (id, name, grade, category, topic, gen, params = {}, extra = {}) => ({ id, name, grade, category, topic, gen, params, ...extra });
const B = (id, name, grade, category, topic, bank, extra) => S(id, name, grade, category, topic, "hl.mc", { bank }, extra);
const C = (id, name, grade, category, topic, set, cats, extra) => S(id, name, grade, category, topic, "hl.classify", cats ? { set, cats } : { set }, extra);
const O = (id, name, grade, category, topic, bank, extra) => S(id, name, grade, category, topic, "hl.order", { bank }, extra);

export const SKILLS = [
  /* ---- Pre-K ---- */
  C("hl-pk-fruit-veg", "Fruit or vegetable?", "prek", "nutrition", "Food groups", "foods", ["fruits", "vegetables"], { keywords: ["fruit", "vegetable", "food"] }),
  B("hl-pk-wash-hands", "When to wash hands", "prek", "body", "Germs & handwashing", "germs_young", { keywords: ["germs", "soap"] }),
  C("hl-pk-senses", "My five senses", "prek", "body", "Body & senses", "senses", null, { keywords: ["see", "hear", "smell", "taste", "touch"] }),
  C("hl-pk-feelings", "Name the feeling", "prek", "mind", "Feelings", "feelings", ["happy", "sad", "angry", "scared"], { keywords: ["emotions", "faces"] }),
  B("hl-pk-safe", "Staying safe with grown-ups", "prek", "safety", "Everyday safety", "safety_young", { keywords: ["safe", "seat belt", "hot"] }),
  B("hl-pk-move", "Moving my body", "prek", "fitness", "Active play", "move_young", { keywords: ["move", "play", "exercise"] }),

  /* ---- Kindergarten ---- */
  C("hl-k-food-groups", "Sort foods into groups", "k", "nutrition", "Food groups", "foods", null, { std: "NHES 1.2.1", keywords: ["food groups"] }),
  C("hl-k-snacks", "Everyday and sometimes foods", "k", "nutrition", "Healthy snacks", "snacks", null, { keywords: ["snack", "treat"] }),
  B("hl-k-teeth", "Caring for my teeth", "k", "body", "Dental care", "teeth", { std: "NHES 7.2.1", keywords: ["brush", "dentist"] }),
  O("hl-k-handwash-steps", "Handwashing steps in order", "k", "body", "Germs & handwashing", "handwash", { keywords: ["soap", "steps"] }),
  B("hl-k-road", "Crossing the road safely", "k", "safety", "Road safety", "road_young", { keywords: ["traffic", "crosswalk"] }),
  B("hl-k-kind", "Being kind", "k", "mind", "Kindness", "kindness", { keywords: ["share", "friends"] }),

  /* ---- Grade 1 ---- */
  S("hl-1-water", "Drinking water: count the cups", "1", "nutrition", "Hydration", "hl.water", {}, { keywords: ["water", "cups"] }),
  B("hl-1-germs", "Stopping germs from spreading", "1", "body", "Germs & handwashing", "germs", { std: "NHES 1.2.2", keywords: ["sneeze", "cough"] }),
  B("hl-1-fire", "Fire safety", "1", "safety", "Fire safety", "fire_young", { keywords: ["stop drop roll", "smoke alarm"] }),
  C("hl-1-feelings", "Feelings: what would you feel?", "1", "mind", "Feelings", "feelings", null, { keywords: ["emotions"] }),
  C("hl-1-active", "Active or quiet?", "1", "fitness", "Active play", "activity", null, { keywords: ["exercise", "rest"] }),
  S("hl-1-soccer-goals", "Soccer: count the goals", "1", "sports", "Scoring games", "hl.score", { sport: "soccer" }, { keywords: ["soccer", "football", "score"] }),

  /* ---- Grade 2 ---- */
  S("hl-2-plate", "Build a healthy plate", "2", "nutrition", "Balanced meals", "hl.plate", {}, { std: "NHES 1.2.1", keywords: ["plate", "meal"] }),
  S("hl-2-sleep", "How long did they sleep?", "2", "body", "Sleep", "hl.sleep", {}, { keywords: ["bedtime", "hours"] }),
  B("hl-2-calm", "Calming down big feelings", "2", "mind", "Coping strategies", "calm_young", { keywords: ["angry", "breathe"] }),
  B("hl-2-water-safety", "Water safety", "2", "safety", "Water safety", "water_safety", { keywords: ["swim", "pool", "life jacket"] }),
  B("hl-2-bullying", "What to do about bullying", "2", "mind", "Kindness & bullying", "bullying", { std: "NHES 8.2.1", keywords: ["bully", "upstander"] }),
  S("hl-2-basketball", "Basketball scoring", "2", "sports", "Scoring games", "hl.score", { sport: "basketball" }, { keywords: ["basketball", "points"] }),

  /* ---- Grade 3 ---- */
  C("hl-3-food-groups", "Food groups: sort and select", "3", "nutrition", "Food groups", "foods", null, { keywords: ["food groups"] }),
  C("hl-3-exercise-types", "Types of exercise", "3", "fitness", "Exercise types", "exercises", null, { keywords: ["aerobic", "strength", "flexibility"] }),
  S("hl-3-active-minutes", "60 active minutes a day", "3", "fitness", "Physical activity", "hl.activity", {}, { keywords: ["minutes", "activity"] }),
  B("hl-3-gear", "Helmets and safety gear", "3", "safety", "Sports safety", "gear", { keywords: ["helmet", "pads"] }),
  B("hl-3-sportsmanship", "Good sportsmanship", "3", "sports", "Sportsmanship", "sportsmanship", { keywords: ["fair play", "teamwork"] }),
  B("hl-3-medicine", "Medicine safety", "3", "choices", "Medicine safety", "medicine_young", { std: "NHES 1.5.4", keywords: ["medicine", "pills"] }),

  /* ---- Grade 4 ---- */
  S("hl-4-nutrients", "Nutrients and what they do", "4", "nutrition", "Nutrients", "hl.nutrient", {}, { keywords: ["vitamins", "calcium", "protein"] }),
  S("hl-4-servings", "Servings on a nutrition label", "4", "nutrition", "Nutrition labels", "hl.label", { mode: "servings" }, { keywords: ["label", "serving size"] }),
  B("hl-4-first-aid", "First aid for small injuries", "4", "safety", "First aid", "firstaid_minor", { keywords: ["cut", "nosebleed", "burn"] }),
  B("hl-4-stress", "Signs of stress", "4", "mind", "Stress", "stress_signs", { keywords: ["stress", "worry"] }),
  O("hl-4-warmup", "Warm-up and cool-down order", "4", "fitness", "Warm-up & cool-down", "warmup", { keywords: ["stretch", "warm up"] }),
  S("hl-4-screen-time", "Tracking screen time", "4", "choices", "Digital wellness", "hl.screen", {}, { keywords: ["screens", "media plan"] }),

  /* ---- Grade 5 ---- */
  S("hl-5-calories", "Calories from carbs, protein and fat", "5", "nutrition", "Nutrition labels", "hl.label", { mode: "cal" }, { keywords: ["calories", "macronutrients"] }),
  B("hl-5-growth", "Growing up: puberty basics", "5", "body", "Growth & development", "growth", { keywords: ["puberty", "hormones"] }),
  B("hl-5-tobacco", "Tobacco, vaping and alcohol facts", "5", "choices", "Substance awareness", "substances_5", { std: "NHES 1.5.1", keywords: ["smoking", "nicotine"] }),
  S("hl-5-football", "American football scoring", "5", "sports", "Scoring games", "hl.score", { sport: "football" }, { keywords: ["touchdown", "field goal"] }),
  B("hl-5-emergency", "Calling for help in an emergency", "5", "safety", "Emergencies", "emergency", { keywords: ["911", "emergency"] }),
  S("hl-5-pulse", "Take your pulse", "5", "fitness", "Heart rate", "hl.heart", { mode: "pulse" }, { keywords: ["pulse", "bpm"] }),

  /* ---- Grade 6 ---- */
  S("hl-6-daily-value", "Percent Daily Value", "6", "nutrition", "Nutrition labels", "hl.label", { mode: "dv" }, { keywords: ["%DV", "label"] }),
  B("hl-6-fitness-components", "Components of fitness", "6", "fitness", "Fitness components", "fitness_components", { keywords: ["endurance", "strength", "flexibility"] }),
  S("hl-6-tennis", "Tennis scoring", "6", "sports", "Scoring games", "hl.tennis", {}, { keywords: ["deuce", "love", "advantage"] }),
  B("hl-6-coping", "Healthy coping strategies", "6", "mind", "Coping strategies", "coping", { std: "NHES 7.8.1", keywords: ["coping", "feelings"] }),
  B("hl-6-digital", "Online safety and screen balance", "6", "choices", "Digital wellness", "digital", { keywords: ["online", "privacy", "passwords"] }),
  B("hl-6-hygiene", "Personal hygiene as you grow", "6", "body", "Hygiene", "hygiene_teen", { keywords: ["deodorant", "acne"] }),

  /* ---- Grade 7 ---- */
  S("hl-7-max-hr", "Estimated maximum heart rate", "7", "fitness", "Heart rate", "hl.heart", { mode: "max" }, { keywords: ["220 minus age"] }),
  S("hl-7-label-calories", "Calories per container", "7", "nutrition", "Nutrition labels", "hl.label", { mode: "cal", shift: 2 }, { keywords: ["calories", "servings"] }),
  B("hl-7-vaping", "Facts about vaping", "7", "choices", "Substance awareness", "vaping", { keywords: ["e-cigarettes", "nicotine"] }),
  O("hl-7-decisions", "Decision-making steps", "7", "choices", "Decision making", "decision", { std: "NHES 5.8.1", keywords: ["decide", "choices"] }),
  S("hl-7-rugby", "Rugby union scoring", "7", "sports", "Scoring games", "hl.score", { sport: "rugby" }, { keywords: ["try", "conversion"] }),
  B("hl-7-choking-cpr", "Choking and CPR basics", "7", "safety", "First aid", "choking", { keywords: ["choking", "CPR", "AED"] }),

  /* ---- Grade 8 ---- */
  S("hl-8-target-zone", "Target heart rate zones", "8", "fitness", "Heart rate", "hl.heart", { mode: "zone" }, { keywords: ["target zone", "moderate", "vigorous"] }),
  S("hl-8-percent-calories", "Percent of calories from fat, carbs, protein", "8", "nutrition", "Nutrition labels", "hl.label", { mode: "pct" }, { keywords: ["percent", "calories"] }),
  B("hl-8-alcohol", "Alcohol: effects and safety", "8", "choices", "Substance awareness", "alcohol", { keywords: ["alcohol", "depressant"] }),
  B("hl-8-mental-health", "Understanding mental health", "8", "mind", "Mental health", "mental_health", { keywords: ["anxiety", "depression", "help"] }),
  O("hl-8-cpr-steps", "Emergency response and CPR steps", "8", "safety", "First aid", "cpr", { keywords: ["CPR", "AED"] }),
  B("hl-8-smart-goals", "SMART fitness goals", "8", "fitness", "Goal setting", "smart_goals", { std: "NHES 6.8.1", keywords: ["goals"] }),

  /* ---- Grade 9 ---- */
  S("hl-9-bmi", "BMI as a formula (metric)", "9", "body", "Body measurements", "hl.bmi", {}, { keywords: ["BMI", "formula"] }),
  S("hl-9-karvonen", "Heart rate reserve (Karvonen)", "9", "fitness", "Heart rate", "hl.heart", { mode: "reserve" }, { keywords: ["Karvonen", "resting heart rate"] }),
  B("hl-9-nutrition-facts", "Nutrition facts and myths", "9", "nutrition", "Healthy eating", "nutrition_facts", { keywords: ["myths", "whole grains"] }),
  B("hl-9-relationships", "Healthy relationships", "9", "mind", "Relationships", "relationships", { keywords: ["consent", "boundaries", "respect"] }),
  S("hl-9-sports-stats", "Sports statistics", "9", "sports", "Sports statistics", "hl.score", { sport: "stats" }, { keywords: ["batting average", "percentage"] }),
  B("hl-9-first-aid", "First aid for injuries", "9", "safety", "First aid", "firstaid_adv", { keywords: ["sprain", "bleeding", "heat"] }),

  /* ---- Grade 10 ---- */
  S("hl-10-bmi-us", "BMI as a formula (US units)", "10", "body", "Body measurements", "hl.bmi", { units: "imperial" }, { keywords: ["BMI", "pounds", "inches"] }),
  S("hl-10-meal-calories", "Energy in a meal", "10", "nutrition", "Nutrition labels", "hl.label", { mode: "meal" }, { keywords: ["calories", "meal"] }),
  B("hl-10-substances", "Substances, the brain and refusal skills", "10", "choices", "Substance awareness", "substances_hs", { keywords: ["prescription", "refusal"] }),
  B("hl-10-stress-management", "Stress management", "10", "mind", "Stress", "stress_mgmt", { std: "NHES 7.12.2", keywords: ["stress", "resilience"] }),
  B("hl-10-training", "Training principles (FITT)", "10", "fitness", "Training", "training_principles", { keywords: ["FITT", "overload"] }),
  S("hl-10-baseball", "Baseball line scores", "10", "sports", "Scoring games", "hl.score", { sport: "baseball" }, { keywords: ["innings", "runs"] }),

  /* ---- Grade 11 ---- */
  S("hl-11-rates", "Disease rates per 1,000", "11", "choices", "Community health", "hl.epi", { mode: "rate" }, { keywords: ["rate", "public health"] }),
  B("hl-11-community", "Community health", "11", "choices", "Community health", "community_health", { keywords: ["social determinants"] }),
  S("hl-11-teen-sleep", "Teen sleep and sleep debt", "11", "body", "Sleep", "hl.sleep", { mode: "teen" }, { keywords: ["sleep debt", "average"] }),
  B("hl-11-health-info", "Evaluating health information", "11", "choices", "Health literacy", "health_literacy", { std: "NHES 3.12.1", keywords: ["sources", "misinformation"] }),
  B("hl-11-crisis", "Recognising a crisis and getting help", "11", "mind", "Mental health", "crisis", { keywords: ["988", "warning signs"] }),
  S("hl-11-activity-guidelines", "Adult activity guidelines", "11", "fitness", "Physical activity", "hl.activity", { mode: "adult" }, { keywords: ["150 minutes", "vigorous"] }),

  /* ---- Grade 12 ---- */
  S("hl-12-prevalence", "Prevalence", "12", "choices", "Community health", "hl.epi", { mode: "prevalence" }, { keywords: ["prevalence", "epidemiology"] }),
  S("hl-12-daily-value", "Daily Values with several servings", "12", "nutrition", "Nutrition labels", "hl.label", { mode: "dv", shift: 2 }, { keywords: ["%DV"] }),
  B("hl-12-healthcare", "Using health care", "12", "choices", "Health care", "healthcare", { keywords: ["preventive care", "urgent care"] }),
  B("hl-12-sport-rules", "Rules of popular sports", "12", "sports", "Sports rules", "sport_rules", { keywords: ["offside", "travelling", "double fault"] }),
  B("hl-12-safety", "Safety for young adults", "12", "safety", "Injury prevention", "safety_adult", { keywords: ["driving", "carbon monoxide"] }),
  B("hl-12-bmi-limits", "What BMI can and can't tell you", "12", "body", "Body measurements", "bmi_limits", { keywords: ["BMI", "screening"] }),

  /* ---- College ---- */
  S("hl-c-incidence", "Incidence and person-time", "college", "choices", "Epidemiology", "hl.epi", { mode: "incidence" }, { keywords: ["incidence", "person-years"] }),
  S("hl-c-relative-risk", "Risk, relative risk and odds ratios", "college", "choices", "Epidemiology", "hl.epi", { mode: "rr" }, { keywords: ["relative risk", "odds ratio"] }),
  C("hl-c-prevention", "Levels of prevention", "college", "choices", "Public health", "prevention", null, { keywords: ["primary", "secondary", "tertiary"] }),
  B("hl-c-public-health", "Public health vocabulary", "college", "choices", "Public health", "public_health", { keywords: ["endemic", "pandemic", "surveillance"] }),
  B("hl-c-exercise-science", "Energy systems and training adaptations", "college", "fitness", "Exercise science", "ex_science", { keywords: ["ATP", "VO2max"] }),
  C("hl-c-vitamins", "Water- and fat-soluble vitamins", "college", "nutrition", "Nutrition science", "vitamins", null, { keywords: ["vitamins"] }),
  B("hl-c-mental-health", "Mental health science and support", "college", "mind", "Mental health", "mh_science", { keywords: ["CBT", "stigma", "resilience"] }),
];

Object.assign(G, MORE_GENERATORS);
SKILLS.push(...MORE_SKILLS);

export const GENERATORS = polishGenerators(G);
